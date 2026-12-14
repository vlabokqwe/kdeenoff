"""
Build 16:9 blog card artwork for the KDeenOff x 500 Casino partnership using
strictly official repository brand assets (zero AI-warped logos, zero legacy
emerald/gold/flag-stripe assets).

Renders 4K (3840x2160) supersampled masters for:
  1. v2_blog_partner_500_1       -> Pure dual-brand split stage (KDeenOff x 500 Casino)
  2. v2_blog_partner_500_cards_1 -> Dual glass squircle brand tiles
  3. v2_blog_partner_500_studio_1-> Official 500 Casino studio arena + hoodie mascot

Also exports 1920x1080 PNGs and separate transparent RGBA logo lockups into
art-raw/partner-500-blog/exports/.
"""
import os
import re

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BRAND_DIR = os.path.join(ROOT, "frontend", "public", "img", "brand")
PARTNERS_DIR = os.path.join(ROOT, "frontend", "public", "img", "partners")

RAW_DIR = os.path.join(ROOT, "art-raw", "partner-500-blog")
UP_DIR = os.path.join(RAW_DIR, "up")
EXP_DIR = os.path.join(RAW_DIR, "exports")

W4, H4 = 3840, 2160
W1, H1 = 1920, 1080


def tight_crop_rgba(img: Image.Image, pad: int = 0) -> Image.Image:
    """Crop RGBA image tightly to non-transparent pixels."""
    arr = np.asarray(img.convert("RGBA"))
    ys, xs = np.where(arr[..., 3] > 6)
    if len(xs) == 0 or len(ys) == 0:
        return img
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(img.width, int(xs.max()) + pad + 1)
    y1 = min(img.height, int(ys.max()) + pad + 1)
    return img.crop((x0, y0, x1, y1))


def tint_rgba(img: Image.Image, rgb: tuple[int, int, int], alpha_scale: float = 1.0) -> Image.Image:
    """Recolor an RGBA image uniformly while preserving alpha anti-aliasing."""
    arr = np.asarray(img.convert("RGBA"), dtype=np.float32)
    out = np.zeros_like(arr)
    out[..., 0] = rgb[0]
    out[..., 1] = rgb[1]
    out[..., 2] = rgb[2]
    out[..., 3] = np.clip(arr[..., 3] * alpha_scale, 0.0, 255.0)
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def add_drop_shadow(
    img: Image.Image,
    offset: tuple[int, int] = (0, 20),
    blur: int = 34,
    opacity: float = 0.55,
    color: tuple[int, int, int] = (0, 0, 0),
) -> tuple[Image.Image, tuple[int, int]]:
    """Return (shadowed RGBA image, margin (mx, my) to subtract when pasting)."""
    margin = blur * 2 + max(abs(offset[0]), abs(offset[1])) + 8
    cw, ch = img.width + margin * 2, img.height + margin * 2
    alpha = img.split()[3]
    sh_alpha = alpha.point(lambda v: int(v * opacity))
    sh = Image.new("RGBA", (cw, ch), (*color, 0))
    sh.paste((*color, 255), (margin + offset[0], margin + offset[1]), sh_alpha)
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    sh.alpha_composite(img, (margin, margin))
    return sh, (margin, margin)


def fit_to_box(img: Image.Image, max_w: int, max_h: int) -> Image.Image:
    """Resize preserving aspect ratio with Lanczos."""
    scale = min(max_w / img.width, max_h / img.height)
    nw = max(1, round(img.width * scale))
    nh = max(1, round(img.height * scale))
    return img.resize((nw, nh), Image.LANCZOS)


def rasterize_500_wordmark(two_tone: bool = True) -> Image.Image:
    """
    Rasterize official 500-wordmark.svg at 4x supersampling (5568x3832 -> tight crop)
    with exact evenodd XOR subpath masking so A/O counter-holes stay open.
    """
    svg_path = os.path.join(PARTNERS_DIR, "500-wordmark.svg")
    with open(svg_path, encoding="utf-8") as f:
        svg = f.read()
    d = svg.split('d="')[1].split('"')[0]

    scale = 4
    sw, sh = 1392 * scale, 958 * scale
    mask_500 = np.zeros((sh, sw), dtype=np.uint8)
    mask_casino = np.zeros((sh, sw), dtype=np.uint8)

    for sp in d.split("M"):
        sp = sp.strip()
        if not sp:
            continue
        nums = list(map(float, re.findall(r"-?\d+(?:\.\d+)?", sp)))
        if len(nums) < 6:
            continue
        xs, ys = nums[0::2], nums[1::2]
        pts = np.round(np.column_stack([xs, ys]) * scale).astype(np.int32).reshape((-1, 1, 2))
        tmp = np.zeros((sh, sw), dtype=np.uint8)
        cv2.fillPoly(tmp, [pts], 255)
        if min(ys) < 380 or min(ys) > 580:
            mask_500 ^= tmp
        else:
            mask_casino ^= tmp

    union = mask_500 | mask_casino
    ys, xs = np.where(union > 0)
    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
    m5 = mask_500[y0:y1, x0:x1]
    mc = mask_casino[y0:y1, x0:x1]
    cw, ch = x1 - x0, y1 - y0

    rgba = np.zeros((ch, cw, 4), dtype=np.uint8)
    if two_tone:
        # Signature 500 Casino coral-crimson gradient (#FF647E -> #E63552) + crisp #FFFFFF CASINO
        t = np.linspace(0.0, 1.0, ch, dtype=np.float32)[:, None]
        top_c = np.array([255.0, 100.0, 126.0], dtype=np.float32)
        bot_c = np.array([230.0, 53.0, 82.0], dtype=np.float32)
        grad = top_c[None, None, :] * (1.0 - t[..., None]) + bot_c[None, None, :] * t[..., None]
        idx5 = m5 > 0
        rgba[idx5, :3] = np.round(grad * np.ones((ch, cw, 1), dtype=np.float32))[idx5].astype(np.uint8)
        rgba[idx5, 3] = 255
        idxc = mc > 0
        rgba[idxc, :3] = 255
        rgba[idxc, 3] = 255
    else:
        idx = (m5 | mc) > 0
        rgba[idx, :3] = 255
        rgba[idx, 3] = 255

    # Downsample 2x for crisp anti-aliased edges (~2780x1910)
    out = Image.fromarray(rgba, "RGBA").resize((cw // 2, ch // 2), Image.LANCZOS)
    return tight_crop_rgba(out, pad=8)


def build_kdeenoff_stacked_lockup() -> Image.Image:
    """
    Build an optically balanced stacked KDeenOff lockup using ONLY the official
    mark-white.png and the official KDEENOFF wordmark cropped from logo-white.png.
    """
    logo_full = Image.open(os.path.join(BRAND_DIR, "logo-white.png")).convert("RGBA")
    mark = tight_crop_rgba(Image.open(os.path.join(BRAND_DIR, "mark-white.png")).convert("RGBA"))
    # Wordmark starts after the 206px gap at x=950 in logo-white.png
    word = tight_crop_rgba(logo_full.crop((950, 0, logo_full.width, logo_full.height)))

    target_w = 1800
    word_r = word.resize((target_w, round(word.height * (target_w / word.width))), Image.LANCZOS)
    mark_w = round(target_w * 0.56)
    mark_r = mark.resize((mark_w, round(mark.height * (mark_w / mark.width))), Image.LANCZOS)
    gap = round(word_r.height * 0.34)

    canvas = Image.new("RGBA", (target_w, mark_r.height + gap + word_r.height), (0, 0, 0, 0))
    canvas.alpha_composite(mark_r, ((target_w - mark_r.width) // 2, 0))
    canvas.alpha_composite(word_r, (0, mark_r.height + gap))
    return tight_crop_rgba(canvas, pad=8)


def make_radial_glow(w: int, h: int, cx: float, cy: float, radius: float, rgb: tuple[int, int, int], alpha: float) -> Image.Image:
    """Create a smooth radial glow RGBA layer."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / max(radius, 1.0)
    falloff = np.clip(1.0 - dist, 0.0, 1.0)
    falloff = falloff * falloff * (3.0 - 2.0 * falloff)
    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[..., 0] = rgb[0]
    out[..., 1] = rgb[1]
    out[..., 2] = rgb[2]
    out[..., 3] = np.round(falloff * alpha * 255.0).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def build_collab_badge(size: int = 232, border_mix: bool = True) -> Image.Image:
    """Create a sleek circular dark-glass collaboration 'X' medallion."""
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    r = size // 2 - 4

    # Soft outer rim glow
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((10, 10, size - 10, size - 10), outline=(254, 97, 124, 90), width=14)
    glow = glow.filter(ImageFilter.GaussianBlur(10))
    im.alpha_composite(glow)

    # Dark medallion body
    draw.ellipse((6, 6, size - 6, size - 6), fill=(18, 21, 32, 246))

    # Crisp split-tone specular ring (cool silver-white left, coral-crimson right)
    ring = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    rd.ellipse((6, 6, size - 6, size - 6), outline=(255, 255, 255, 255), width=5)
    ring_arr = np.asarray(ring, dtype=np.float32)
    xs = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]
    if border_mix:
        left_c = np.array([215.0, 224.0, 245.0], dtype=np.float32)
        right_c = np.array([254.0, 97.0, 124.0], dtype=np.float32)
        col = left_c * (1.0 - xs[..., None]) + right_c * xs[..., None]
        ring_arr[..., :3] = col
        ring_arr[..., 3] *= 0.72
    else:
        ring_arr[..., 3] *= 0.45
    im.alpha_composite(Image.fromarray(np.clip(ring_arr, 0, 255).astype(np.uint8), "RGBA"))

    # Crisp geometric 'X' cross
    cx, cy = size / 2.0, size / 2.0
    arm = size * 0.175
    lw = max(8, round(size * 0.056))
    draw.line((cx - arm, cy - arm, cx + arm, cy + arm), fill=(255, 255, 255, 242), width=lw)
    draw.line((cx - arm, cy + arm, cx + arm, cy - arm), fill=(255, 255, 255, 242), width=lw)
    # Round caps at endpoints
    cap_r = lw / 2.0
    for px, py in [
        (cx - arm, cy - arm),
        (cx + arm, cy + arm),
        (cx - arm, cy + arm),
        (cx + arm, cy - arm),
    ]:
        draw.ellipse((px - cap_r, py - cap_r, px + cap_r, py + cap_r), fill=(255, 255, 255, 242))
    return im


def build_partnership_lockup(
    kd_logo: Image.Image,
    c500_logo: Image.Image,
    target_w: int = 2760,
    max_h: int = 860,
) -> tuple[Image.Image, int, int]:
    """
    Compose horizontal KDeenOff x 500 CASINO lockup on transparent RGBA.
    Returns (lockup_rgba, x_offset_badge_center, y_offset_badge_center).
    """
    # Balance optical area: KDeenOff ~ 41% width, badge, 500 CASINO ~ 41% width
    slot_w = round(target_w * 0.395)
    kd = fit_to_box(kd_logo, slot_w, max_h)
    c500 = fit_to_box(c500_logo, slot_w, round(max_h * 0.96))

    badge_sz = round(max(kd.height, c500.height) * 0.28)
    badge = build_collab_badge(badge_sz, border_mix=True)
    gap = round(target_w * 0.048)

    total_w = kd.width + gap + badge.width + gap + c500.width
    total_h = max(kd.height, c500.height, badge.height) + 20
    canvas = Image.new("RGBA", (total_w, total_h), (0, 0, 0, 0))

    y_kd = (total_h - kd.height) // 2
    x_badge = kd.width + gap
    y_badge = (total_h - badge.height) // 2
    x_500 = x_badge + badge.width + gap
    y_500 = (total_h - c500.height) // 2

    canvas.alpha_composite(kd, (0, y_kd))
    canvas.alpha_composite(badge, (x_badge, y_badge))
    canvas.alpha_composite(c500, (x_500, y_500))
    return canvas, x_badge + badge.width // 2, y_badge + badge.height // 2


def render_variant_1_split_bg(kd_raw_mark: Image.Image, c500_white: Image.Image) -> Image.Image:
    """Clean dual-brand architectural background (KDeenOff slate left -> 500 Casino crimson right)."""
    yy, xx = np.mgrid[0:H4, 0:W4].astype(np.float32)
    # Subtle diagonal blend from left KDeenOff slate (#0d121d) to right 500 Casino obsidian-crimson (#24111a)
    u = xx / W4
    v = yy / H4
    seam = u + (v - 0.5) * 0.22
    t = np.clip((seam - 0.32) / 0.36, 0.0, 1.0)
    t = t * t * (3.0 - 2.0 * t)

    left_base = np.array([13.0, 18.0, 29.0], dtype=np.float32)
    right_base = np.array([34.0, 16.0, 25.0], dtype=np.float32)
    bg = left_base[None, None, :] * (1.0 - t[..., None]) + right_base[None, None, :] * t[..., None]

    # Subtle architectural grid lines
    gx = (np.mod(xx, 160.0) < 2.0).astype(np.float32)
    gy = (np.mod(yy, 160.0) < 2.0).astype(np.float32)
    grid = np.maximum(gx, gy)[..., None] * 5.0
    bg = np.clip(bg + grid, 0.0, 255.0)

    # Corner vignette
    dx = (u - 0.5) * 2.0
    dy = (v - 0.5) * 2.0
    vig = 1.0 - 0.34 * np.clip((dx * dx + dy * dy) * 0.72, 0.0, 1.0)
    bg *= vig[..., None]

    base = Image.fromarray(np.round(bg).astype(np.uint8), "RGB").convert("RGBA")

    # Ambient brand glows
    base.alpha_composite(make_radial_glow(W4, H4, W4 * 0.26, H4 * 0.48, 1280, (130, 165, 255), 0.14))
    base.alpha_composite(make_radial_glow(W4, H4, W4 * 0.74, H4 * 0.50, 1340, (254, 97, 124), 0.24))
    base.alpha_composite(make_radial_glow(W4, H4, W4 * 0.50, H4 * 0.50, 620, (255, 255, 255), 0.05))

    # Ultra-subtle oversized official watermarks on far flanks (3.5% opacity)
    wm_kd = tint_rgba(fit_to_box(kd_raw_mark, 1500, 1100), (255, 255, 255), 0.035)
    base.alpha_composite(wm_kd, (-260, H4 - wm_kd.height + 160))

    wm_500 = tint_rgba(fit_to_box(c500_white, 1500, 1100), (254, 97, 124), 0.042)
    base.alpha_composite(wm_500, (W4 - wm_500.width + 240, -140))

    # Crisp subtle diagonal center accent beam
    beam = Image.new("RGBA", (W4, H4), (0, 0, 0, 0))
    bd = ImageDraw.Draw(beam)
    bd.line((W4 * 0.56, 0, W4 * 0.44, H4), fill=(254, 97, 124, 34), width=4)
    beam = beam.filter(ImageFilter.GaussianBlur(3))
    base.alpha_composite(beam)

    return base


def render_variant_1(
    bg_clean: Image.Image,
    lockup: Image.Image,
) -> Image.Image:
    """Variant 1: Pure Official Brand Split Stage."""
    canvas = bg_clean.copy()
    sh_lockup, (mx, my) = add_drop_shadow(lockup, offset=(0, 24), blur=36, opacity=0.62)
    lx = (W4 - lockup.width) // 2 - mx
    ly = (H4 - lockup.height) // 2 - my
    canvas.alpha_composite(sh_lockup, (lx, ly))
    return canvas.convert("RGB")


def draw_squircle_tile(
    w: int,
    h: int,
    radius: int,
    top_rgb: tuple[int, int, int],
    bot_rgb: tuple[int, int, int],
    border_rgb: tuple[int, int, int],
    border_alpha: int,
) -> Image.Image:
    """Create an elevated rounded-squircle glass brand card tile."""
    tile = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    t = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    grad = np.array(top_rgb, dtype=np.float32)[None, None, :] * (1.0 - t[..., None]) + np.array(
        bot_rgb, dtype=np.float32
    )[None, None, :] * t[..., None]
    grad_im = Image.fromarray(np.broadcast_to(np.round(grad).astype(np.uint8), (h, w, 3)), "RGB").convert("RGBA")

    mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=255)
    tile.paste(grad_im, (0, 0), mask)

    # Top specular sheen inside card
    sheen = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sheen)
    sd.ellipse((-w * 0.2, -h * 0.55, w * 1.2, h * 0.42), fill=(255, 255, 255, 16))
    sheen_masked = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sheen_masked.paste(sheen, (0, 0), mask)
    tile.alpha_composite(sheen_masked)

    # Crisp specular border
    bd = ImageDraw.Draw(tile)
    bd.rounded_rectangle((2, 2, w - 3, h - 3), radius=radius - 2, outline=(*border_rgb, border_alpha), width=5)
    return tile


def render_variant_2_cards(kd_stacked: Image.Image, c500_two_tone: Image.Image) -> Image.Image:
    """Variant 2: Symmetrical Dual Glass Squircle Brand Tiles bridged by an 'X' medallion."""
    yy, xx = np.mgrid[0:H4, 0:W4].astype(np.float32)
    u = (xx / W4 - 0.5) * 2.0
    v = (yy / H4 - 0.5) * 2.0
    radial = 1.0 - 0.35 * np.clip(u * u + v * v, 0.0, 1.0)
    bg = np.zeros((H4, W4, 3), dtype=np.float32)
    bg[..., 0] = 14.0 * radial
    bg[..., 1] = 16.0 * radial
    bg[..., 2] = 24.0 * radial
    canvas = Image.fromarray(np.round(bg).astype(np.uint8), "RGB").convert("RGBA")

    canvas.alpha_composite(make_radial_glow(W4, H4, W4 * 0.30, H4 * 0.50, 1250, (125, 165, 255), 0.16))
    canvas.alpha_composite(make_radial_glow(W4, H4, W4 * 0.70, H4 * 0.50, 1250, (254, 97, 124), 0.28))

    tile_w, tile_h = 1320, 1140
    gap = 128
    radius = 156

    left_tile = draw_squircle_tile(
        tile_w, tile_h, radius,
        top_rgb=(25, 32, 48), bot_rgb=(15, 19, 29),
        border_rgb=(210, 224, 255), border_alpha=95,
    )
    right_tile = draw_squircle_tile(
        tile_w, tile_h, radius,
        top_rgb=(48, 22, 34), bot_rgb=(24, 13, 20),
        border_rgb=(254, 97, 124), border_alpha=155,
    )

    # Fit logos cleanly inside each squircle card
    kd_fit = fit_to_box(kd_stacked, round(tile_w * 0.68), round(tile_h * 0.58))
    kd_sh, (kmx, kmy) = add_drop_shadow(kd_fit, offset=(0, 16), blur=22, opacity=0.45)
    left_tile.alpha_composite(kd_sh, ((tile_w - kd_fit.width) // 2 - kmx, (tile_h - kd_fit.height) // 2 - kmy))

    c500_fit = fit_to_box(c500_two_tone, round(tile_w * 0.68), round(tile_h * 0.58))
    c500_sh, (cmx, cmy) = add_drop_shadow(c500_fit, offset=(0, 16), blur=22, opacity=0.48)
    right_tile.alpha_composite(c500_sh, ((tile_w - c500_fit.width) // 2 - cmx, (tile_h - c500_fit.height) // 2 - cmy))

    total_w = tile_w * 2 + gap
    x_left = (W4 - total_w) // 2
    y_tile = (H4 - tile_h) // 2
    x_right = x_left + tile_w + gap

    l_sh, (lmx, lmy) = add_drop_shadow(left_tile, offset=(0, 32), blur=46, opacity=0.68)
    r_sh, (rmx, rmy) = add_drop_shadow(right_tile, offset=(0, 32), blur=46, opacity=0.68)
    canvas.alpha_composite(l_sh, (x_left - lmx, y_tile - lmy))
    canvas.alpha_composite(r_sh, (x_right - rmx, y_tile - rmy))

    # Overlapping center collaboration badge bridging the two cards
    badge = build_collab_badge(284, border_mix=True)
    b_sh, (bmx, bmy) = add_drop_shadow(badge, offset=(0, 18), blur=28, opacity=0.72)
    canvas.alpha_composite(b_sh, ((W4 - badge.width) // 2 - bmx, (H4 - badge.height) // 2 - bmy))

    return canvas.convert("RGB")


def render_variant_3_studio(kd_stacked: Image.Image) -> Image.Image:
    """Variant 3: Official 500 Casino studio arena (stake-slot-bg.webp) + hoodie mascot (stake-raccoon.webp)."""
    scene = Image.open(os.path.join(PARTNERS_DIR, "stake-slot-bg.webp")).convert("RGB")
    # Crop/fit 16:9 cleanly to 4K
    scale = max(W4 / scene.width, H4 / scene.height)
    sw, sh = round(scene.width * scale), round(scene.height * scale)
    scene = scene.resize((sw, sh), Image.LANCZOS)
    cx0 = (sw - W4) // 2
    cy0 = (sh - H4) // 2
    scene = scene.crop((cx0, cy0, cx0 + W4, cy0 + H4)).convert("RGBA")

    # Left-side studio contrast veil so the KDeenOff x 500 Casino lockup pops cleanly
    yy, xx = np.mgrid[0:H4, 0:W4].astype(np.float32)
    u = xx / W4
    veil_alpha = np.clip(0.84 - u * 0.58, 0.24, 0.84)
    veil = np.zeros((H4, W4, 4), dtype=np.uint8)
    veil[..., 0] = 16
    veil[..., 1] = 12
    veil[..., 2] = 22
    veil[..., 3] = np.round(veil_alpha * 255.0).astype(np.uint8)
    scene.alpha_composite(Image.fromarray(veil, "RGBA"))

    # Subtle crimson studio rim light behind the mascot
    scene.alpha_composite(make_radial_glow(W4, H4, W4 * 0.77, H4 * 0.52, 1180, (254, 97, 124), 0.28))

    # Official 500 Casino hoodie mascot on the right
    mascot = tight_crop_rgba(Image.open(os.path.join(PARTNERS_DIR, "stake-raccoon.webp")).convert("RGBA"))
    m_fit = fit_to_box(mascot, 1520, 1940)
    m_sh, (mmx, mmy) = add_drop_shadow(m_fit, offset=(-16, 20), blur=36, opacity=0.65)
    mx = round(W4 * 0.595)
    my = H4 - m_fit.height + 24
    scene.alpha_composite(m_sh, (mx - mmx, my - mmy))

    # Official KDeenOff x 500 Casino stacked/paired lockup on the left stage
    c500_vamp = tight_crop_rgba(Image.open(os.path.join(PARTNERS_DIR, "500-wordmark-vampire.webp")).convert("RGBA"))
    lockup, _, _ = build_partnership_lockup(kd_stacked, c500_vamp, target_w=2040, max_h=720)
    l_sh, (lmx, lmy) = add_drop_shadow(lockup, offset=(0, 22), blur=34, opacity=0.72)
    lx = 220
    ly = (H4 - lockup.height) // 2 - 20
    scene.alpha_composite(l_sh, (lx - lmx, ly - lmy))

    return scene.convert("RGB")


def save_master_and_raw(img_4k: Image.Image, stem: str, export_name: str) -> None:
    """Write 4K vector master into up/ cache and 1920x1080 raw PNG + export PNG."""
    up_path = os.path.join(UP_DIR, f"{stem}_x4.png")
    raw_path = os.path.join(RAW_DIR, f"{stem}.png")
    exp_path = os.path.join(EXP_DIR, export_name)

    img_4k.save(up_path, "PNG", optimize=True)
    img_1k = img_4k.resize((W1, H1), Image.LANCZOS)
    img_1k.save(raw_path, "PNG", optimize=True)
    img_1k.save(exp_path, "PNG", optimize=True)
    print(f"Saved {stem}: 4K={img_4k.size}, 1x={img_1k.size}")


def main() -> None:
    os.makedirs(UP_DIR, exist_ok=True)
    os.makedirs(EXP_DIR, exist_ok=True)

    kd_mark = tight_crop_rgba(Image.open(os.path.join(BRAND_DIR, "mark-white.png")).convert("RGBA"))
    kd_stacked = build_kdeenoff_stacked_lockup()
    c500_two_tone = rasterize_500_wordmark(two_tone=True)
    c500_white = rasterize_500_wordmark(two_tone=False)

    # Build clean background + transparent lockup layers
    bg_clean_4k = render_variant_1_split_bg(kd_mark, c500_white)
    lockup_4k, _, _ = build_partnership_lockup(kd_stacked, c500_two_tone, target_w=2760, max_h=860)

    # Export separate transparent layers (at crisp 2x/1x sizes)
    bg_clean_4k.convert("RGB").resize((W1, H1), Image.LANCZOS).save(
        os.path.join(EXP_DIR, "partner-500-bg-clean.png"), "PNG", optimize=True
    )
    tight_crop_rgba(lockup_4k, pad=12).resize((2000, round(lockup_4k.height * (2000 / lockup_4k.width))), Image.LANCZOS).save(
        os.path.join(EXP_DIR, "partner-500-lockup.png"), "PNG", optimize=True
    )
    kd_stacked.save(os.path.join(EXP_DIR, "kdeenoff-official-logo.png"), "PNG", optimize=True)
    c500_two_tone.save(os.path.join(EXP_DIR, "500-casino-official-logo.png"), "PNG", optimize=True)

    # Render 3 distinct 4K card variants
    v1_4k = render_variant_1(bg_clean_4k, lockup_4k)
    v2_4k = render_variant_2_cards(kd_stacked, c500_two_tone)
    v3_4k = render_variant_3_studio(kd_stacked)

    save_master_and_raw(v1_4k, "v2_blog_partner_500_1", "partner-500.png")
    save_master_and_raw(v2_4k, "v2_blog_partner_500_cards_1", "partner-500-cards.png")
    save_master_and_raw(v3_4k, "v2_blog_partner_500_studio_1", "partner-500-studio.png")


if __name__ == "__main__":
    main()
