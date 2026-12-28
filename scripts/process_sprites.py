import os
import sys
from collections import deque
from PIL import Image


def chroma_key_green(src_path: str, dst_path: str, max_size: int = 512) -> None:
    img = Image.open(src_path).convert("RGBA")
    w, h = img.size
    px = img.load()

    # Flood-fill from borders for any green-dominant background pixels so internal highlights stay safe
    def is_green_bg(r: int, g: int, b: int) -> bool:
        return g > 110 and g > r * 1.18 + 20 and g > b * 1.18 + 20

    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_green_bg(r, g, b):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                r, g, b, _ = px[x, y]
                if is_green_bg(r, g, b):
                    visited[y][x] = True
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_green_bg(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Second pass: catch isolated green pockets (e.g., between legs/arms) and despill edge halo
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Strong pure green pocket inside silhouette
            if g > 145 and g - max(r, b) > 55:
                px[x, y] = (0, 0, 0, 0)
                continue
            # Green spill suppression on semi-green edges
            excess = g - max(r, b)
            if excess > 18:
                new_g = max(r, b) + int(excess * 0.15)
                # Feather alpha slightly if adjacent to transparent pixel
                adj_trans = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        adj_trans = True
                        break
                new_a = max(0, min(255, int(255 - excess * 2.1))) if adj_trans else a
                px[x, y] = (r, new_g, b, new_a)

    # Tight crop to non-transparent bounding box with small padding
    bbox = img.getbbox()
    if bbox:
        pad = 8
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(w, bbox[2] + pad)
        y1 = min(h, bbox[3] + pad)
        img = img.crop((x0, y0, x1, y1))

    # Resize cleanly to max_size keeping aspect ratio
    img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    os.makedirs(os.path.dirname(dst_path), exist_ok=True)
    img.save(dst_path, "PNG", optimize=True)
    print(f"OK sprite: {dst_path} ({img.size[0]}x{img.size[1]})")


def copy_backdrop(src_path: str, dst_path: str, max_w: int = 1280) -> None:
    img = Image.open(src_path).convert("RGB")
    if img.width > max_w:
        nh = int(img.height * (max_w / img.width))
        img = img.resize((max_w, nh), Image.Resampling.LANCZOS)
    os.makedirs(os.path.dirname(dst_path), exist_ok=True)
    img.save(dst_path, "JPEG", quality=88, optimize=True)
    print(f"OK backdrop: {dst_path} ({img.size[0]}x{img.size[1]})")


if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "sprite":
        chroma_key_green(sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 512)
    elif mode == "backdrop":
        copy_backdrop(sys.argv[2], sys.argv[3])
