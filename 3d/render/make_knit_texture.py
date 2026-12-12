import numpy as np
from PIL import Image, ImageOps, ImageFilter
import sys
src = sys.argv[1]  # photo macro du vrai tricot
im=ImageOps.exif_transpose(Image.open(src)).convert('RGB')
print(im.size)
a=np.asarray(im).astype(np.float32)/255
# remove low-frequency lighting
lum=a.mean(2)
blur=np.asarray(Image.fromarray((lum*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(120))).astype(np.float32)/255
a=a*(lum.mean()/np.maximum(blur,0.05))[...,None]
# crop
S=1280; x0=(a.shape[1]-S)//2; y0=(a.shape[0]-S)//2
t=a[y0:y0+S,x0:x0+S]
# make seamless: blend with half-offset copy using edge mask
off=np.roll(np.roll(t,S//2,0),S//2,1)
yy,xx=np.mgrid[0:S,0:S]/S
m=np.minimum(np.minimum(xx,1-xx),np.minimum(yy,1-yy))
w=np.clip((m-0.02)/0.16,0,1)[...,None]
seam=t*w+off*(1-w)
alb=np.clip(seam,0,1)
Image.fromarray((alb*255).astype(np.uint8)).save('textures/knit_photo_albedo.png')
L=alb.mean(2)
hp=L-np.asarray(Image.fromarray((L*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(40))).astype(np.float32)/255
h=np.clip(0.5+hp*2.2,0,1)
Image.fromarray((h*65535).astype(np.uint16)).save('textures/knit_photo_height.png')
print('ok', alb.reshape(-1,3).mean(0))
