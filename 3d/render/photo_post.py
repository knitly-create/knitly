# Finition photographique : halo des hautes lumières, aberration chromatique légère,
# vignettage optique, courbe douce et grain argentique. python3 photo_post.py in.png out.jpg
import sys, numpy as np
from PIL import Image, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
a = np.asarray(im).astype(np.float32) / 255.0
h, w, _ = a.shape
# halo (halation) : flou des hautes lumières, teinte chaude
hi = np.clip((a - 0.72) / 0.28, 0, 1)
hl = np.asarray(Image.fromarray((hi * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(w / 90))).astype(np.float32) / 255
a = a + hl * np.array([0.10, 0.05, 0.03])
# aberration chromatique radiale très légère
def scale_ch(ch, s):
    img = Image.fromarray(np.clip(ch * 255, 0, 255).astype(np.uint8))
    big = img.resize((int(w * s), int(h * s)), Image.BICUBIC)
    l, t = (big.width - w) // 2, (big.height - h) // 2
    return np.asarray(big.crop((l, t, l + w, t + h))).astype(np.float32) / 255
a[..., 0] = scale_ch(a[..., 0], 1.0016); a[..., 1] = scale_ch(a[..., 1], 1.0008)
# vignettage optique
yy, xx = np.mgrid[0:h, 0:w]
r = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2) / 1.414
a *= (1 - 0.22 * r ** 2.2)[..., None]
# courbe douce : noirs légèrement relevés, épaule douce, ombres un peu froides
a = 0.025 + a * 0.97
a = a / (1 + 0.08 * a)
a[..., 2] += 0.012 * (1 - a.mean(2))
# grain argentique (luminance), plus visible dans les tons moyens
rng = np.random.default_rng(7)
g = rng.normal(0, 1, (h, w)).astype(np.float32)
g = np.asarray(Image.fromarray(((g * 0.25 + 0.5).clip(0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))).astype(np.float32) / 255 - 0.5
lum = a.mean(2, keepdims=True)
a += g[..., None] * 0.045 * (0.4 + lum * (1 - lum) * 2.4)
out = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
out.save(dst, quality=95, subsampling=0)
print('ok', dst)
