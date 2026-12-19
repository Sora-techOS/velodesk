#!/usr/bin/env python3
"""
Process raw chroma-key (#00FF00) 2D Chibi Sora sprites into frame-aligned
512x512 transparent RGBA PNGs (foot baseline y=480) + copy cozy room backdrop
+ render a visual verification contact sheet.
"""

from pathlib import Path
from PIL import Image, ImageDraw
import sys


REPO_ROOT = Path(__file__).resolve().parent.parent
ARTIFACT_DIR = Path(r"C:\Users\Gia Kiet\.gemini\antigravity\brain\207ed1dc-e49f-4870-a429-8f4d3a16c7dc")

RAW_ROOM = ARTIFACT_DIR / "sora_room_night_1797691593294.jpg"
RAW_SPRITES = {
    "idle": ARTIFACT_DIR / "sora_chibi_idle_1797691725863.jpg",
    "blink": ARTIFACT_DIR / "sora_chibi_blink_1797693724434.jpg",
    "smile": ARTIFACT_DIR / "sora_chibi_smile_1797693804429.jpg",
    "walk1": ARTIFACT_DIR / "sora_chibi_walk1_1797695327658.jpg",
    "walk2": ARTIFACT_DIR / "sora_chibi_walk2_1797697683845.jpg",
}

OUT_ROOM = REPO_ROOT / "ui" / "images" / "lobby" / "sora-room-night.jpg"
OUT_CHIBI_DIR = REPO_ROOT / "ui" / "images" / "chibi"
PREVIEW_SHEET = ARTIFACT_DIR / "scratch" / "v28-lobby-assets-preview.png"

CANVAS_SIZE = 512
FOOT_BASELINE_Y = 480
TARGET_HEIGHT = 448


def key_green_chroma(img: Image.Image) -> Image.Image:
    """Remove solid #00FF00 chroma background with smooth edge feathering & green despill."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    src = list(rgba.getdata())

    # Pass 1: initial transparency mask from green dominance
    alpha = [255] * (w * h)
    for i, (r, g, b, _a) in enumerate(src):
        mx = r if r > b else b
        g_excess = g - mx
        if g >= 90 and g_excess >= 32:
            alpha[i] = 0
        elif g >= 65 and g_excess >= 20:
            # Soft ramp for anti-aliased outline edge pixels
            t = (g_excess - 20) / 12.0
            alpha[i] = max(0, min(255, int(round(255 * (1.0 - t)))))

    # Pass 2: mark pixels within 2px of any transparent pixel for gentle despill & feathering
    near_bg = [False] * (w * h)
    for y in range(h):
        row_off = y * w
        for x in range(w):
            if alpha[row_off + x] < 220:
                y0 = max(0, y - 2)
                y1 = min(h - 1, y + 2)
                x0 = max(0, x - 2)
                x1 = min(w - 1, x + 2)
                for ny in range(y0, y1 + 1):
                    noff = ny * w
                    for nx in range(x0, x1 + 1):
                        near_bg[noff + nx] = True

    out_pixels = []
    for i, (r, g, b, _a) in enumerate(src):
        a = alpha[i]
        if a == 0:
            out_pixels.append((0, 0, 0, 0))
            continue
        mx = r if r > b else b
        g_excess = g - mx
        if near_bg[i] and g_excess > 0:
            # Despill residual green tint on dark anime outlines & hair tips
            new_g = mx
            # Further soften very green semi-edge pixels
            if g_excess >= 10:
                extra_fade = max(0.0, min(1.0, 1.0 - (g_excess - 10) / 16.0))
                a = min(a, int(round(255 * extra_fade)))
            out_pixels.append((r, new_g, b, a))
        elif g_excess > 12:
            # Mild global despill safety net (Sora has zero saturated green in outfit/hair/eyes)
            out_pixels.append((r, mx + 6, b, a))
        else:
            out_pixels.append((r, g, b, a))

    result = Image.new("RGBA", (w, h))
    result.putdata(out_pixels)
    return result


def opaque_bbox(img: Image.Image, threshold: int = 24):
    alpha_band = img.getchannel("A")
    mask = alpha_band.point(lambda p: 255 if p >= threshold else 0)
    return mask.getbbox()


def place_on_canvas(img: Image.Image, crop_box) -> Image.Image:
    cropped = img.crop(crop_box)
    cw, ch = cropped.size
    scale = min(TARGET_HEIGHT / ch, (CANVAS_SIZE - 40) / cw)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
    paste_x = (CANVAS_SIZE - nw) // 2
    paste_y = FOOT_BASELINE_Y - nh
    canvas.paste(resized, (paste_x, paste_y), resized)
    return canvas


def build_checkerboard(w: int, h: int, cell: int = 16) -> Image.Image:
    bg = Image.new("RGB", (w, h), (22, 28, 44))
    draw = ImageDraw.Draw(bg)
    for y in range(0, h, cell):
        for x in range(0, w, cell):
            if ((x // cell) + (y // cell)) % 2 == 1:
                draw.rectangle([x, y, x + cell - 1, y + cell - 1], fill=(32, 41, 64))
    return bg


def main():
    OUT_ROOM.parent.mkdir(parents=True, exist_ok=True)
    OUT_CHIBI_DIR.mkdir(parents=True, exist_ok=True)
    PREVIEW_SHEET.parent.mkdir(parents=True, exist_ok=True)

    # 1. Optimize and save cozy room backdrop (16:9 JPG, max 1600px wide for crisp fast WebView load)
    room_img = Image.open(RAW_ROOM).convert("RGB")
    if room_img.width > 1600:
        nh = int(round(room_img.height * (1600 / room_img.width)))
        room_img = room_img.resize((1600, nh), Image.Resampling.LANCZOS)
    room_img.save(OUT_ROOM, "JPEG", quality=88, optimize=True)
    print(f"Saved room backdrop: {OUT_ROOM} ({room_img.size}, {OUT_ROOM.stat().st_size // 1024} KB)")

    # 2. Key all 5 sprites
    keyed = {}
    boxes = {}
    for name, path in RAW_SPRITES.items():
        if not path.exists():
            print(f"ERROR: missing raw sprite {path}", file=sys.stderr)
            sys.exit(1)
        im = key_green_chroma(Image.open(path))
        box = opaque_bbox(im)
        if not box:
            print(f"ERROR: empty alpha bbox for {name}", file=sys.stderr)
            sys.exit(1)
        keyed[name] = im
        boxes[name] = box

    # Keep standing triplet (idle, blink, smile) on identical union bbox so eye/blush swaps never shift 1px
    standing_box = (
        min(boxes[k][0] for k in ("idle", "blink", "smile")),
        min(boxes[k][1] for k in ("idle", "blink", "smile")),
        max(boxes[k][2] for k in ("idle", "blink", "smile")),
        max(boxes[k][3] for k in ("idle", "blink", "smile")),
    )

    final_sprites = {}
    for name in ("idle", "blink", "smile", "walk1", "walk2"):
        crop_box = standing_box if name in ("idle", "blink", "smile") else boxes[name]
        final = place_on_canvas(keyed[name], crop_box)
        out_path = OUT_CHIBI_DIR / f"sora-chibi-{name}.png"
        final.save(out_path, "PNG", optimize=True)
        final_sprites[name] = final

        # Assertions from Task 4 spec
        assert final.mode == "RGBA", f"{name} must be RGBA"
        assert final.size == (CANVAS_SIZE, CANVAS_SIZE), f"{name} size mismatch: {final.size}"
        for cx, cy in ((0, 0), (CANVAS_SIZE - 1, 0), (0, CANVAS_SIZE - 1), (CANVAS_SIZE - 1, CANVAS_SIZE - 1)):
            assert final.getpixel((cx, cy))[3] == 0, f"{name} corner ({cx},{cy}) not transparent"
        fb = opaque_bbox(final, threshold=24)
        assert fb is not None, f"{name} final bbox empty"
        assert abs(fb[3] - FOOT_BASELINE_Y) <= 2, f"{name} foot baseline {fb[3]} != {FOOT_BASELINE_Y}"
        print(f"Saved sprite {out_path.name}: bbox={fb}, size={out_path.stat().st_size // 1024} KB")

    # 3. Assemble preview contact sheet (Room composite on top + 5 sprites on bottom)
    sheet_w = 1280
    room_h = 540
    strip_h = 280
    sheet = Image.new("RGB", (sheet_w, room_h + strip_h), (12, 16, 28))

    room_preview = room_img.resize((sheet_w, room_h), Image.Resampling.LANCZOS)
    sheet.paste(room_preview, (0, 0))
    # Composite Chibi Sora idle on the room floor to verify lighting & edges
    chibi_demo = final_sprites["idle"].resize((210, 210), Image.Resampling.LANCZOS)
    sheet.paste(chibi_demo, (535, room_h - 230), chibi_demo)

    # Bottom strip: 5 sprites over dark checkerboard with baseline guide
    tile_w = sheet_w // 5
    checker = build_checkerboard(sheet_w, strip_h, 16)
    sheet.paste(checker, (0, room_h))
    draw = ImageDraw.Draw(sheet)
    baseline_preview_y = room_h + int(round((FOOT_BASELINE_Y / CANVAS_SIZE) * 240)) + 20
    draw.line([(0, baseline_preview_y), (sheet_w, baseline_preview_y)], fill=(244, 114, 182), width=1)
    for idx, name in enumerate(("idle", "blink", "smile", "walk1", "walk2")):
        sp = final_sprites[name].resize((240, 240), Image.Resampling.LANCZOS)
        tx = idx * tile_w + (tile_w - 240) // 2
        sheet.paste(sp, (tx, room_h + 20), sp)
        draw.text((idx * tile_w + 12, room_h + 6), name.upper(), fill=(244, 248, 255))

    sheet.save(PREVIEW_SHEET, "PNG", optimize=True)
    print(f"Saved preview contact sheet: {PREVIEW_SHEET}")


if __name__ == "__main__":
    main()
