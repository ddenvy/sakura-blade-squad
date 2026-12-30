import os
import sys
from collections import deque
import numpy as np
from PIL import Image


def chroma_key_rgba(img: Image.Image, key: str = "green") -> Image.Image:
    rgba = img.convert("RGBA")
    arr = np.array(rgba, dtype=np.int16)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    if key == "blue":
        is_bg = (b > 110) & (b > r * 1.18 + 20) & (b > g * 1.18 + 20)
        strong_pocket = (b > 145) & (b - np.maximum(r, g) > 55)
    else:
        is_bg = (g > 110) & (g > r * 1.18 + 20) & (g > b * 1.18 + 20)
        strong_pocket = (g > 145) & (g - np.maximum(r, b) > 55)

    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        for y in (0, h - 1):
            if is_bg[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((x, y))

    while q:
        x, y = q.popleft()
        if x > 0 and is_bg[y, x - 1] and not visited[y, x - 1]:
            visited[y, x - 1] = True
            q.append((x - 1, y))
        if x + 1 < w and is_bg[y, x + 1] and not visited[y, x + 1]:
            visited[y, x + 1] = True
            q.append((x + 1, y))
        if y > 0 and is_bg[y - 1, x] and not visited[y - 1, x]:
            visited[y - 1, x] = True
            q.append((x, y - 1))
        if y + 1 < h and is_bg[y + 1, x] and not visited[y + 1, x]:
            visited[y + 1, x] = True
            q.append((x, y + 1))

    transparent = visited | strong_pocket
    out = arr.copy()
    out[transparent] = 0

    # Despill and edge alpha feathering
    if key == "blue":
        other_max = np.maximum(out[:, :, 0], out[:, :, 1])
        excess = out[:, :, 2] - other_max
        spill = (~transparent) & (excess > 16)
        out[spill, 2] = other_max[spill] + (excess[spill] * 0.14).astype(np.int16)
    else:
        other_max = np.maximum(out[:, :, 0], out[:, :, 2])
        excess = out[:, :, 1] - other_max
        spill = (~transparent) & (excess > 16)
        out[spill, 1] = other_max[spill] + (excess[spill] * 0.14).astype(np.int16)

    # Feather pixels adjacent to transparent mask
    pad_t = np.pad(transparent, 1, mode="constant", constant_values=True)
    adj_trans = pad_t[:-2, 1:-1] | pad_t[2:, 1:-1] | pad_t[1:-1, :-2] | pad_t[1:-1, 2:]
    edge_spill = spill & adj_trans
    out[edge_spill, 3] = np.clip(255 - (excess[edge_spill] * 2.2).astype(np.int16), 0, 255)

    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")


def fit_cell(frame: Image.Image, cell_size: int = 480, pad: int = 12) -> Image.Image:
    bbox = frame.getbbox()
    cell = Image.new("RGBA", (cell_size, cell_size), (0, 0, 0, 0))
    if not bbox:
        return cell
    cropped = frame.crop(bbox)
    cw, ch = cropped.size
    max_dim = cell_size - pad * 2
    scale = min(max_dim / cw, max_dim / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    # Anchor horizontally centered and aligned near the bottom baseline
    ox = (cell_size - nw) // 2
    oy = cell_size - pad - nh
    cell.paste(resized, (ox, oy), resized)
    return cell


def process_sheet(raw_path: str, dst_webp: str, key: str = "green", cell_size: int = 480, idle_ref: str | None = None) -> None:
    raw = Image.open(raw_path).convert("RGBA")
    w, h = raw.size
    hw, hh = w // 2, h // 2
    # Trim a few pixels on internal seam to avoid any neighbor bleed
    seam = max(2, int(min(w, h) * 0.006))
    quads = [
        raw.crop((0, 0, hw - seam, hh - seam)),
        raw.crop((hw + seam, 0, w, hh - seam)),
        raw.crop((0, hh + seam, hw - seam, h)),
        raw.crop((hw + seam, hh + seam, w, h)),
    ]

    sheet = Image.new("RGBA", (cell_size * 2, cell_size * 2), (0, 0, 0, 0))
    coords = [(0, 0), (cell_size, 0), (0, cell_size), (cell_size, cell_size)]

    for idx, (quad, (cx, cy)) in enumerate(zip(quads, coords)):
        if idx == 0 and idle_ref and os.path.exists(idle_ref):
            frame = Image.open(idle_ref).convert("RGBA")
        else:
            frame = chroma_key_rgba(quad, key=key)
        cell = fit_cell(frame, cell_size=cell_size)
        sheet.paste(cell, (cx, cy), cell)

    os.makedirs(os.path.dirname(dst_webp), exist_ok=True)
    sheet.save(dst_webp, "WEBP", quality=86, method=5)
    print(f"OK boss sheet: {dst_webp} ({sheet.size[0]}x{sheet.size[1]}, {os.path.getsize(dst_webp)//1024} KB)")


if __name__ == "__main__":
    raw_path = sys.argv[1]
    dst_webp = sys.argv[2]
    key = sys.argv[3] if len(sys.argv) > 3 else "green"
    idle_ref = sys.argv[4] if len(sys.argv) > 4 else None
    process_sheet(raw_path, dst_webp, key=key, idle_ref=idle_ref)
