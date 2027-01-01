import os
import sys
from PIL import Image


def convert_to_webp(
    input_path: str,
    output_path: str | None = None,
    quality: int = 90,
    max_height: int | None = 256,
    crop_6_to_1: bool = False,
):
    if not os.path.exists(input_path):
        print(f"❌ Файл не знайдено: {input_path}")
        return

    if output_path is None:
        base, _ = os.path.splitext(input_path)
        output_path = f"{base}.webp"

    img = Image.open(input_path).convert("RGBA")
    w, h = img.size

    # Обрізання по центру під точну пропорцію 6:1 (6 квадратних кадрів у ряд)
    if crop_6_to_1:
        target_h = round(w / 6)
        if h > target_h:
            top = (h - target_h) // 2
            img = img.crop((0, top, w, top + target_h))
            w, h = img.size

    # Масштабування по висоті для економії пам'яті на Android (зберігаючи пропорції)
    if max_height and h > max_height:
        scale = max_height / h
        new_w = round(w * scale)
        img = img.resize((new_w, max_height), Image.Resampling.LANCZOS)

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    img.save(output_path, "WEBP", quality=quality, method=6, lossless=False)

    orig_kb = os.path.getsize(input_path) / 1024
    new_kb = os.path.getsize(output_path) / 1024
    print(
        f"✅ {os.path.basename(input_path)} ({orig_kb:.1f} КБ) -> "
        f"{output_path} ({new_kb:.1f} КБ, {img.size[0]}x{img.size[1]} px)"
    )


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Використання:")
        print("  python3 tools/convert_sprites_webp.py шлях/до/спрайту.png [вихід.webp] [--crop-6x1]")
        sys.exit(1)

    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    flags = [a for a in sys.argv[1:] if a.startswith("--")]

    in_file = args[0]
    out_file = args[1] if len(args) > 1 else None
    do_crop = "--crop-6x1" in flags

    convert_to_webp(in_file, out_file, crop_6_to_1=do_crop)
