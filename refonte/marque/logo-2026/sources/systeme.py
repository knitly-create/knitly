import sys, math; sys.path.insert(0,'.')
from logolib import *
INK='#16140f'; ROSE='#ed3574'; CREME='#f3f0e9'
def svgdoc(vb, body, w=None):
    x,y,W,H=vb; ws=f' width="{w}" height="{w*H/W:.0f}"' if w else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x:.2f} {y:.2f} {W:.2f} {H:.2f}"{ws}>{body}</svg>'
def mot(ink, accent, larg, cx, cy):
    """mot centre sur (cx,cy) avec largeur larg"""
    svg,(x0,y0,x1,y1)=wordmark(1, 0, 0, ink, accent)
    s=larg/(x1-x0); tx=cx-s*(x0+x1)/2; ty=cy-s*(y0+y1)/2
    return f'<g transform="translate({tx:.2f} {ty:.2f}) scale({s:.5f})">{svg}</g>', s*(y1-y0)
def arc(text, cx, cy, R, size, color, bas=False, track=0):
    gl,A=shape(text, track); s=size/UPM; A*=s; out=[]
    for n,dx,dy in gl:
        adv=tt['hmtx'][n][0]*s; xm=dx*s+adv/2
        if not bas:
            th=-math.pi/2-A/2/R+xm/R; rot=math.degrees(th)+90
        else:
            th=math.pi/2+A/2/R-xm/R; rot=math.degrees(th)-90
        px=cx+R*math.cos(th); py=cy+R*math.sin(th)
        d=glyph_d(n,0,0,s,-adv/2,0)
        if d: out.append(f'<path transform="translate({px:.2f} {py:.2f}) rotate({rot:.3f})" d="{d}"/>')
    return f'<g fill="{color}">'+''.join(out)+'</g>'
# 1. logos
for nom,ink,acc in [('logo-knitly-noir-rose',INK,ROSE),('logo-knitly-creme-rose',CREME,ROSE),('logo-knitly-noir',INK,INK),('logo-knitly-blanc',"#ffffff","#ffffff")]:
    svg,(x0,y0,x1,y1)=wordmark(1,0,0,ink,acc); p=60
    open(f'livrable/{nom}.svg','w').write(svgdoc((x0-p,y0-p,x1-x0+2*p,y1-y0+2*p),svg))
# 2. monogramme k + point
def monogramme(ink, acc):
    gl,_=shape('ki'); n,dx,dy=gl[0]; b=bounds(n)
    d=glyph_d(n,0,0,1,0,0)
    ni,ix,iy=gl[1]; dot=max(contours_bounds(ni), key=lambda c:c[1]); D=dot[3]-dot[1]
    sx=ix+(dot[0]+dot[2])/2+D*0.30; sy=-((dot[1]+dot[3])/2)+D*0.55
    st=stitch(sx, sy, D*1.7, acc, lean=9)
    x0,y0,x1,y1=b[0],-b[3],max(b[2],sx+D*0.9),-b[1]
    return f'<path fill="{ink}" d="{d}"/>'+st,(x0,y0,x1,y1)
for nom,ink,acc in [('monogramme-noir-rose',INK,ROSE),('monogramme-creme-rose',CREME,ROSE)]:
    body,(x0,y0,x1,y1)=monogramme(ink,acc); p=60
    open(f'livrable/{nom}.svg','w').write(svgdoc((x0-p,y0-p,x1-x0+2*p,y1-y0+2*p),body))
# 3. stickers ronds (1000 x 1000)
TAG='porte ton téléphone comme un bijou'
def sticker(fond, ink, acc, anneau):
    b=f'<circle cx="500" cy="500" r="500" fill="{fond}"/>'
    b+=f'<circle cx="500" cy="500" r="455" fill="none" stroke="{anneau}" stroke-width="3"/>'
    b+=arc(TAG,500,500,372,58,ink,track=10)
    m,_=mot(ink,acc,560,500,505); b+=m
    b+=arc('knitly.fr',500,500,412,40,ink,bas=True,track=60)
    for a in (-35,35):
        x=500+405*math.sin(math.radians(a)); y=500+405*math.cos(math.radians(a))
        b+=stitch(x,y-12,30,acc,lean=-a)
    return svgdoc((0,0,1000,1000),b)
for nom,f,i,a,r in [('sticker-creme',CREME,INK,ROSE,INK),('sticker-rose',ROSE,INK,CREME,INK),('sticker-noir',INK,CREME,ROSE,CREME)]:
    open(f'livrable/{nom}.svg','w').write(sticker(f,i,a,r))
# 4. photo de profil (1080)
def profil(fond, ink, acc):
    body,(x0,y0,x1,y1)=monogramme(ink,acc); h=y1-y0; w=x1-x0; s=560/h
    tx=540-s*(x0+x1)/2; ty=540-s*(y0+y1)/2
    return svgdoc((0,0,1080,1080),f'<rect width="1080" height="1080" fill="{fond}"/><g transform="translate({tx:.2f} {ty:.2f}) scale({s:.5f})">{body}</g>')
open('livrable/profil-creme.svg','w').write(profil(CREME,INK,ROSE))
open('livrable/profil-noir.svg','w').write(profil(INK,CREME,ROSE))
# 5. motif maille (papier de soie, interieur de boite)
def motif(fond, acc, W=1200, H=800, pas=70):
    b=f'<rect width="{W}" height="{H}" fill="{fond}"/>'
    for r in range(int(H/(pas*0.62))+2):
        for c in range(int(W/pas)+2):
            b+=stitch(c*pas+(pas/2 if False else 0), r*pas*0.62, pas*0.95, acc, lean=0)
    return svgdoc((0,0,W,H),b)
open('livrable/motif-maille-rose.svg','w').write(motif(CREME,ROSE))
open('livrable/motif-maille-creme.svg','w').write(motif(ROSE,CREME))
print('ok')
