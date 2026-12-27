
1. Python-скрипт, який склеїть ваш спрайт у плавний .gif (або анімований .webp) без стрибків

Якщо у вас уже є файл bear-walk.png, цей скрипт знайде кожного ведмедя на зображенні, вирівняє їх по центру, прибере білий фон і збереже плавний bear-walk.gif (або .webp з напівпрозорими тінями):
python
from PIL import Image, ImageChops

img = Image.open("src/assets/map/bear-walk.png").convert("RGBA")
w, h = img.size

# Видаляємо білий фон
datas = img.getdata()
new_data = []
for r, g, b, a in datas:
    if r > 240 and g > 240 and b > 240:
        new_data.append((255, 255, 255, 0))
    else:
        new_data.append((r, g, b, a))
img.putdata(new_data)

# Ділимо на 4 рівні зони, знаходимо центр кожного ведмедя і вирівнюємо
frame_w = w // 4
frames = []
canvas_size = (256, 256)

for i in range(4):
    crop = img.crop((i * frame_w, 0, (i + 1) * frame_w, h))
    bbox = crop.getbbox()
    if bbox:
        bear = crop.crop(bbox)
        bear.thumbnail((210, 210), Image.Resampling.LANCZOS)
        # Віддзеркалюємо, щоб ішов вправо (вгору по схилу)
        bear = bear.transpose(Image.Transpose.FLIP_LEFT_RIGHT)

        canvas = Image.new("RGBA", canvas_size, (0, 0, 0, 0))
        x = (canvas_size[0] - bear.width) // 2
        # Вирівнюємо по нижньому краю лап, щоб не було стрибків по висоті
        y = canvas_size[1] - bear.height - 10
        canvas.paste(bear, (x, y), bear)
        frames.append(canvas)

# Зберігаємо плавний анімований WebP (ідеальна прозорість, легший за GIF)
frames[0].save(
    "src/assets/map/bear-walk.webp",
    save_all=True,
    append_images=frames[1:],
    duration=140,
    loop=0,
    disposal=2,
)
print("Готово: src/assets/map/bear-walk.webp")
Будьте обачні, використовуючи код.

2. Як підключити готовий .webp (або .gif) у BearClimbOverlay.vue

Коли є bear-walk.webp (або .gif), у BearClimbOverlay.vue не потрібні жодні steps(4) і background-position — просто вставляєте звичайний тег <img>, і браузер сам плавно програє анімацію:
html
<!-- Усередині .bear-walker замість .bear-walker__sprite -->
<img :src="bearWalkAnim" alt="Bear walking" class="bear-walker__img" />
Будьте обачні, використовуючи код.
А в <style scoped lang="scss"> залишається лише плавний рух по траєкторії:
scss
.bear-walker {
  position: absolute;
  width: 96px;
  height: 96px;
  z-index: 5;
  filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.65));
  animation: climbProgress 2.6s cubic-bezier(0.25, 0.1, 0.25, 1) forwards;

  &__img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
}

@keyframes climbProgress {
  0% {
    transform: translate3d(40px, 115px, 0);
  }
  100% {
    transform: translate3d(230px, 52px, 0);
  }
}
Будьте обачні, використовуючи код.
Зверніть увагу на заміну left / bottom у @keyframes climbProgress на transform: translate3d(...) — саме зміна left і bottom викликала мікроривки при русі по схилу, тоді як translate3d працює на відеокарті та рухається абсолютно плавно.