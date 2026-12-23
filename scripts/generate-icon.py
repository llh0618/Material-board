import math
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD_DIR = os.path.join(ROOT, "build")
os.makedirs(BUILD_DIR, exist_ok=True)

SIZE = 1024


def make_gradient_bg(size: int) -> Image.Image:
    # Smooth diagonal indigo-violet gradient (#6366F1 -> #4F46E5 -> #3730A3)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = img.load()
    c1 = (99, 102, 241)   # #6366F1
    c2 = (79, 70, 229)    # #4F46E5
    c3 = (55, 48, 163)    # #3730A3
    inv = 1.0 / (2 * (size - 1))
    for y in range(size):
        for x in range(size):
            t = (x + y) * inv
            if t < 0.55:
                k = t / 0.55
                r = int(c1[0] + (c2[0] - c1[0]) * k)
                g = int(c1[1] + (c2[1] - c1[1]) * k)
                b = int(c1[2] + (c2[2] - c1[2]) * k)
            else:
                k = (t - 0.55) / 0.45
                r = int(c2[0] + (c3[0] - c2[0]) * k)
                g = int(c2[1] + (c3[1] - c2[1]) * k)
                b = int(c2[2] + (c3[2] - c2[2]) * k)
            px[x, y] = (r, g, b, 255)
    return img


def make_rounded_mask(size: int, pad: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle([pad, pad, size - pad, size - pad], radius=radius, fill=255)
    return mask


def make_card(w: int, h: int, radius: int, fill, outline=None, outline_w: int = 0, lines=None) -> Image.Image:
    # Draw card on transparent canvas with padding for clean rotation
    pad = 40
    img = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([pad, pad, pad + w, pad + h], radius=radius, fill=fill, outline=outline, width=outline_w)
    if lines:
        for (lx, ly, lw, lh, lcolor) in lines:
            draw.rounded_rectangle([pad + lx, pad + ly, pad + lx + lw, pad + ly + lh], radius=lh // 2, fill=lcolor)
    return img


def draw_spark(size: int, cx: float, cy: float, outer_r: float, inner_r: float, fill) -> Image.Image:
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    pts = []
    for i in range(8):
        angle = -math.pi / 2 + i * (math.pi / 4)
        rad = outer_r if i % 2 == 0 else inner_r
        pts.append((cx + math.cos(angle) * rad, cy + math.sin(angle) * rad))
    draw.polygon(pts, fill=fill)
    return layer


def build_icon() -> Image.Image:
    pad = 44
    radius = 230
    base = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))

    # Subtle outer drop shadow behind squircle
    shadow_mask = make_rounded_mask(SIZE, pad, radius)
    shadow = Image.new("RGBA", (SIZE, SIZE), (30, 22, 85, 85))
    shadow_layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    shadow_layer.paste(shadow, (0, 14), shadow_mask)
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(radius=22))
    base = Image.alpha_composite(base, shadow_layer)

    # Main gradient squircle
    grad = make_gradient_bg(SIZE)
    mask = make_rounded_mask(SIZE, pad, radius)
    squircle = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    squircle.paste(grad, (0, 0), mask)

    # Soft top-left specular glow clipped to squircle
    glow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([90, -80, 740, 480], fill=(255, 255, 255, 68))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=85))
    glow_clipped = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    glow_clipped.paste(glow, (0, 0), mask)
    squircle = Image.alpha_composite(squircle, glow_clipped)

    # Soft bottom-right ambient bounce glow
    bounce = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bounce)
    bd.ellipse([360, 580, 1020, 1120], fill=(167, 139, 250, 70))
    bounce = bounce.filter(ImageFilter.GaussianBlur(radius=90))
    bounce_clipped = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    bounce_clipped.paste(bounce, (0, 0), mask)
    squircle = Image.alpha_composite(squircle, bounce_clipped)

    # Delicate inner glass rim
    rim = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rim)
    rd.rounded_rectangle(
        [pad + 3, pad + 3, SIZE - pad - 3, SIZE - pad - 3],
        radius=radius - 3,
        outline=(255, 255, 255, 92),
        width=6,
    )
    squircle = Image.alpha_composite(squircle, rim)

    base = Image.alpha_composite(base, squircle)

    # Back frosted card (tilted slightly clockwise)
    back_card = make_card(
        w=395,
        h=315,
        radius=58,
        fill=(224, 231, 255, 168),
        outline=(255, 255, 255, 185),
        outline_w=6,
    )
    back_rot = back_card.rotate(-10, resample=Image.BICUBIC, expand=True)
    bx = int(SIZE * 0.56 - back_rot.width / 2)
    by = int(SIZE * 0.43 - back_rot.height / 2)
    base.alpha_composite(back_rot, (bx, by))

    # Front crisp card shadow
    front_card_shadow = make_card(w=420, h=340, radius=62, fill=(28, 20, 92, 95))
    front_shadow_rot = front_card_shadow.rotate(6, resample=Image.BICUBIC, expand=True)
    front_shadow_rot = front_shadow_rot.filter(ImageFilter.GaussianBlur(radius=22))
    fx = int(SIZE * 0.44 - front_shadow_rot.width / 2)
    fy = int(SIZE * 0.56 - front_shadow_rot.height / 2) + 22
    base.alpha_composite(front_shadow_rot, (fx, fy))

    # Front crisp white card with two minimal indigo lines
    front_card = make_card(
        w=420,
        h=340,
        radius=62,
        fill=(255, 255, 255, 255),
        lines=[
            (66, 98, 255, 36, (92, 84, 232, 255)),
            (66, 166, 178, 34, (148, 146, 242, 255)),
            (66, 230, 120, 30, (192, 194, 248, 255)),
        ],
    )
    front_rot = front_card.rotate(6, resample=Image.BICUBIC, expand=True)
    fx = int(SIZE * 0.44 - front_rot.width / 2)
    fy = int(SIZE * 0.56 - front_rot.height / 2)
    base.alpha_composite(front_rot, (fx, fy))

    # Warm golden-white capture spark (with subtle glow)
    spark_glow = draw_spark(SIZE, cx=738, cy=274, outer_r=102, inner_r=30, fill=(254, 243, 199, 155))
    spark_glow = spark_glow.filter(ImageFilter.GaussianBlur(radius=20))
    base = Image.alpha_composite(base, spark_glow)

    spark = draw_spark(SIZE, cx=738, cy=274, outer_r=82, inner_r=22, fill=(255, 248, 214, 255))
    base = Image.alpha_composite(base, spark)

    return base


def main() -> None:
    master = build_icon()
    png_512 = master.resize((512, 512), Image.LANCZOS)
    png_path = os.path.join(BUILD_DIR, "icon.png")
    ico_path = os.path.join(BUILD_DIR, "icon.ico")
    png_512.save(png_path, format="PNG")
    master.save(
        ico_path,
        format="ICO",
        sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)],
    )
    print("Generated:", png_path, os.path.getsize(png_path), "bytes")
    print("Generated:", ico_path, os.path.getsize(ico_path), "bytes")


if __name__ == "__main__":
    main()
