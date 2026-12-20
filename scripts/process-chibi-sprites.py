#!/usr/bin/env python3
"""
Process raw chroma-key (#00FF00) 2D Chibi Sora sprites into frame-aligned
512x512 transparent RGBA PNGs (foot baseline y=480), extract the pixel-exact
2.5D chair backrest occlusion cutout from sora-room-night.jpg, and render a
visual verification contact sheet.
"""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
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
    "pat-bliss": ARTIFACT_DIR / "sora_chibi_pat_bliss_1797736430862.jpg",
    "flustered": ARTIFACT_DIR / "sora_chibi_flustered_1797736428510.jpg",
    "sit-study": ARTIFACT_DIR / "sora_chibi_sit_study_v2_1797737396765.jpg",
}

STANDING_GROUP = ("idle", "blink", "smile", "pat-bliss", "flustered")

OUT_ROOM = REPO_ROOT / "ui" / "images" / "lobby" / "sora-room-night.jpg"
OUT_CHAIR_CUTOUT = REPO_ROOT / "ui" / "images" / "lobby" / "chair-back-cutout.png"
OUT_CHIBI_DIR = REPO_ROOT / "ui" / "images" / "chibi"
PREVIEW_SHEET = ARTIFACT_DIR / "scratch" / "v29-diegetic-dorm-preview.png"

CANVAS_SIZE = 512
FOOT_BASELINE_Y = 480
TARGET_HEIGHT = 448

# Exact pixel crop on 1344x756 sora-room-night.jpg for the foreground chair backrest & uprights
CHAIR_CROP_BOX = (746, 436, 844, 628)


def key_green_chroma(img: Image.Image) -> Image.Image:
    """Remove solid #00FF00 chroma background with smooth edge feathering & green despill."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    src = list(rgba.get_flattened_data() if hasattr(rgba, "get_flattened_data") else rgba.getdata())

    alpha = [255] * (w * h)
    for i, (r, g, b, _a) in enumerate(src):
        mx = r if r > b else b
        g_excess = g - mx
        if g >= 90 and g_excess >= 32:
            alpha[i] = 0
        elif g >= 65 and g_excess >= 20:
            t = (g_excess - 20) / 12.0
            alpha[i] = max(0, min(255, int(round(255 * (1.0 - t)))))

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
            new_g = mx
            if g_excess >= 10:
                extra_fade = max(0.0, min(1.0, 1.0 - (g_excess - 10) / 16.0))
                a = min(a, int(round(255 * extra_fade)))
            out_pixels.append((r, new_g, b, a))
        elif g_excess > 12:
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


def extract_chair_back_cutout(room_img: Image.Image) -> Image.Image:
    """Extract the chair backrest horizontal slat and both front-facing side uprights."""
    x0, y0, x1, y1 = CHAIR_CROP_BOX
    crop = room_img.crop(CHAIR_CROP_BOX).convert("RGBA")
    cw, ch = crop.size

    # Draw crisp polygons in local crop coords (offset by x0, y0)
    mask = Image.new("L", (cw, ch), 0)
    draw = ImageDraw.Draw(mask)

    def pt(gx, gy):
        return (gx - x0, gy - y0)

    # Left upright post (slight perspective taper from top to floor)
    draw.polygon([pt(752, 441), pt(761, 441), pt(758, 623), pt(749, 623)], fill=255)
    # Right upright post
    draw.polygon([pt(829, 439), pt(838, 439), pt(837, 620), pt(828, 620)], fill=255)
    # Horizontal curved backrest panel
    draw.polygon([
        pt(759, 442), pt(795, 444), pt(831, 441),
        pt(831, 476), pt(795, 479), pt(759, 477),
    ], fill=255)
    # Front bottom lip of seat frame (occludes lower thighs/knees slightly for realistic seating)
    draw.polygon([
        pt(756, 526), pt(831, 526), pt(831, 540), pt(756, 540),
    ], fill=255)

    # Very subtle 0.6px anti-alias feather so edges melt naturally over Chibi Sora
    mask = mask.filter(ImageFilter.GaussianBlur(radius=0.6))
    crop.putalpha(mask)
    return crop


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

    # 1. Load or save room backdrop (keep existing 1344x756 sora-room-night.jpg exact)
    if OUT_ROOM.exists():
        room_img = Image.open(OUT_ROOM).convert("RGB")
    else:
        room_img = Image.open(RAW_ROOM).convert("RGB")
        if room_img.width > 1600:
            nh = int(round(room_img.height * (1600 / room_img.width)))
            room_img = room_img.resize((1600, nh), Image.Resampling.LANCZOS)
        room_img.save(OUT_ROOM, "JPEG", quality=88, optimize=True)

    rw, rh = room_img.size
    assert (rw, rh) == (1344, 756), f"Unexpected room size {(rw, rh)}"

    # 2. Extract 2.5D chair backrest occluder cutout
    chair_cutout = extract_chair_back_cutout(room_img)
    chair_cutout.save(OUT_CHAIR_CUTOUT, "PNG", optimize=True)
    x0, y0, x1, y1 = CHAIR_CROP_BOX
    print(
        f"Saved chair cutout: {OUT_CHAIR_CUTOUT.name} ({chair_cutout.size}, "
        f"{OUT_CHAIR_CUTOUT.stat().st_size // 1024} KB) "
        f"CSS: left={x0/rw*100:.3f}%, top={y0/rh*100:.3f}%, "
        f"width={(x1-x0)/rw*100:.3f}%, height={(y1-y0)/rh*100:.3f}%"
    )

    # 3. Key all 8 sprites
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

    standing_box = (
        min(boxes[k][0] for k in STANDING_GROUP),
        min(boxes[k][1] for k in STANDING_GROUP),
        max(boxes[k][2] for k in STANDING_GROUP),
        max(boxes[k][3] for k in STANDING_GROUP),
    )

    final_sprites = {}
    for name in RAW_SPRITES:
        crop_box = standing_box if name in STANDING_GROUP else boxes[name]
        final = place_on_canvas(keyed[name], crop_box)
        out_path = OUT_CHIBI_DIR / f"sora-chibi-{name}.png"
        final.save(out_path, "PNG", optimize=True)
        final_sprites[name] = final

        assert final.mode == "RGBA", f"{name} must be RGBA"
        assert final.size == (CANVAS_SIZE, CANVAS_SIZE), f"{name} size mismatch: {final.size}"
        for cx, cy in ((0, 0), (CANVAS_SIZE - 1, 0), (0, CANVAS_SIZE - 1), (CANVAS_SIZE - 1, CANVAS_SIZE - 1)):
            assert final.getpixel((cx, cy))[3] == 0, f"{name} corner ({cx},{cy}) not transparent"
        fb = opaque_bbox(final, threshold=24)
        assert fb is not None, f"{name} final bbox empty"
        assert abs(fb[3] - FOOT_BASELINE_Y) <= 2, f"{name} foot baseline {fb[3]} != {FOOT_BASELINE_Y}"
        print(f"Saved sprite {out_path.name}: bbox={fb}, size={out_path.stat().st_size // 1024} KB")

    # 4. Build v2.9 preview sheet showing 2.5D chair occlusion + 3 new sprites
    room_comp = room_img.convert("RGBA")
    # Place Sora seated at desk (scale ~190px tall, feet around y=585, centered at x=792)
    sit_demo = final_sprites["sit-study"].resize((196, 196), Image.Resampling.LANCZOS)
    room_comp.alpha_composite(sit_demo, (792 - 98, 592 - 184))
    # Composite chair backrest cutout ON TOP of seated Sora!
    room_comp.alpha_composite(chair_cutout, (x0, y0))

    sheet_w = 1344
    strip_h = 280
    sheet = Image.new("RGB", (sheet_w, rh + strip_h), (12, 16, 28))
    sheet.paste(room_comp.convert("RGB"), (0, 0))

    checker = build_checkerboard(sheet_w, strip_h, 16)
    sheet.paste(checker, (0, rh))
    draw = ImageDraw.Draw(sheet)
    new_names = ("pat-bliss", "flustered", "sit-study")
    tile_w = sheet_w // 4
    for idx, name in enumerate(new_names):
        sp = final_sprites[name].resize((240, 240), Image.Resampling.LANCZOS)
        tx = idx * tile_w + (tile_w - 240) // 2
        sheet.paste(sp, (tx, rh + 24), sp)
        draw.text((idx * tile_w + 16, rh + 8), name.upper(), fill=(244, 248, 255))
    # Tile 4: show extracted chair cutout
    ch_demo = chair_cutout.resize((int(chair_cutout.width * 1.15), int(chair_cutout.height * 1.15)), Image.Resampling.LANCZOS)
    sheet.paste(ch_demo, (3 * tile_w + (tile_w - ch_demo.width) // 2, rh + 32), ch_demo)
    draw.text((3 * tile_w + 16, rh + 8), "CHAIR-BACK-CUTOUT", fill=(246, 178, 107))

    sheet.save(PREVIEW_SHEET, "PNG", optimize=True)
    print(f"Saved v2.9 preview: {PREVIEW_SHEET}")


if __name__ == "__main__":
    main()
