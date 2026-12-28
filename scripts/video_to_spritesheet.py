import os
import subprocess
import sys
import tempfile
from PIL import Image
import numpy as np


def chroma_key_frame(im: Image.Image) -> Image.Image:
    rgba = im.convert('RGBA')
    arr = np.array(rgba, dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    rb = np.maximum(r, b)
    excess = g - rb

    # Clean matte threshold for #00FF00 Veo green screen
    alpha = 1.0 - np.clip((excess - 0.10) / 0.17, 0.0, 1.0)
    # Protect dark anime lineart near edges
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    dark_mask = (lum < 0.15) & (g < 0.28)
    alpha = np.where(dark_mask, np.maximum(alpha, 1.0 - np.clip((excess - 0.16) / 0.18, 0.0, 1.0)), alpha)

    # Despill green fringe
    spill = np.clip(g - rb, 0.0, 1.0)
    g2 = np.where(g > rb, rb + spill * 0.12, g)
    r2 = np.clip(r + np.where(g > rb, spill * 0.04, 0.0), 0.0, 1.0)
    b2 = np.clip(b + np.where(g > rb, spill * 0.03, 0.0), 0.0, 1.0)

    # Kill ultra-faint alpha noise
    alpha = np.where(alpha < 0.06, 0.0, alpha)

    out = np.stack([r2, g2, b2, alpha], axis=-1)
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8), 'RGBA')


def build_spritesheet(video_path: str, out_png: str, start_sec: float = 0.35, duration_sec: float = 0.85, cols: int = 4, rows: int = 3, cell_w: int = 256, cell_h: int = 288):
    total_frames = cols * rows
    fps = total_frames / duration_sec
    with tempfile.TemporaryDirectory() as tmp:
        pattern = os.path.join(tmp, 'f_%03d.png')
        cmd = [
            'ffmpeg', '-y',
            '-ss', f'{start_sec:.3f}',
            '-t', f'{duration_sec:.3f}',
            '-i', video_path,
            '-vf', f'crop=820:720:(iw-820)/2:0,fps={fps:.4f}',
            '-frames:v', str(total_frames),
            pattern,
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        files = sorted(f for f in os.listdir(tmp) if f.endswith('.png'))
        if not files:
            raise RuntimeError(f'No frames extracted from {video_path}')

        keyed = [chroma_key_frame(Image.open(os.path.join(tmp, f))) for f in files]
        while len(keyed) < total_frames:
            keyed.append(keyed[-1])

        # Compute union bounding box across all frames so character stays anchored & uniform
        bboxes = [im.getbbox() for im in keyed if im.getbbox() is not None]
        if not bboxes:
            raise RuntimeError(f'Empty keyed frames for {video_path}')

        x0 = min(b[0] for b in bboxes)
        y0 = min(b[1] for b in bboxes)
        x1 = max(b[2] for b in bboxes)
        y1 = max(b[3] for b in bboxes)

        # Add small breathing margin
        pad = 12
        w_img, h_img = keyed[0].size
        x0 = max(0, x0 - pad)
        y0 = max(0, y0 - pad)
        x1 = min(w_img, x1 + pad)
        y1 = min(h_img, y1 + pad)

        crop_w = max(1, x1 - x0)
        crop_h = max(1, y1 - y0)

        sheet = Image.new('RGBA', (cols * cell_w, rows * cell_h), (0, 0, 0, 0))
        inner_pad = 6
        avail_w = cell_w - inner_pad * 2
        avail_h = cell_h - inner_pad * 2
        scale = min(avail_w / crop_w, avail_h / crop_h)
        target_w = max(1, int(round(crop_w * scale)))
        target_h = max(1, int(round(crop_h * scale)))

        for idx, im in enumerate(keyed[:total_frames]):
            cropped = im.crop((x0, y0, x1, y1)).resize((target_w, target_h), Image.LANCZOS)
            col = idx % cols
            row = idx // cols
            ox = col * cell_w + (cell_w - target_w) // 2
            oy = row * cell_h + (cell_h - target_h) - inner_pad  # Anchor feet cleanly to bottom!
            sheet.alpha_composite(cropped, (ox, oy))

        os.makedirs(os.path.dirname(out_png), exist_ok=True)
        sheet.save(out_png, optimize=True)
        print(f'Saved sprite sheet {out_png} ({sheet.size[0]}x{sheet.size[1]}, {os.path.getsize(out_png)} bytes)')


if __name__ == '__main__':
    if len(sys.argv) < 3:
        print('Usage: video_to_spritesheet.py <input.mp4> <output.png> [start_sec] [duration_sec]')
        sys.exit(1)
    start = float(sys.argv[3]) if len(sys.argv) > 3 else 0.35
    dur = float(sys.argv[4]) if len(sys.argv) > 4 else 0.85
    build_spritesheet(sys.argv[1], sys.argv[2], start, dur)
