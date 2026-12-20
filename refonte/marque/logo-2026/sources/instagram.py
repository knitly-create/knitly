# Logo + compte Instagram dessous (pour emballages)
import sys; sys.path.insert(0,'.')
from logolib import *
import uharfbuzz as hb2
from fontTools.ttLib import TTFont as TT
INK='#16140f'; ROSE='#ed3574'; CREME='#f3f0e9'
SF='IS-500.ttf'  # Instrument Sans Medium (licence libre OFL)
stt=TT(SF); sgs=stt.getGlyphSet(); sorder=stt.getGlyphOrder()
sface=hb2.Face(hb2.Blob.from_file_path(SF)); sfont=hb2.Font(sface)
def sans_path(text, size, track_em=0.0):
    buf=hb2.Buffer(); buf.add_str(text); buf.guess_segment_properties(); hb2.shape(sfont,buf,{"kern":True})
    s=size/stt['head'].unitsPerEm; x=0; cmds=[]; minx=miny=1e9; maxx=maxy=-1e9
    for info,pos in zip(buf.glyph_infos,buf.glyph_positions):
        n=sorder[info.codepoint]
        pen=SVGPathPen(sgs); tp=TransformPen(pen,(s,0,0,-s,s*(x+pos.x_offset),-s*pos.y_offset)); sgs[n].draw(tp); cmds.append(pen.getCommands())
        bp=BoundsPen(sgs); sgs[n].draw(bp)
        if bp.bounds:
            b=bp.bounds; minx=min(minx,s*(x+b[0])); maxx=max(maxx,s*(x+b[2])); miny=min(miny,-s*b[3]); maxy=max(maxy,-s*b[1])
        x+=pos.x_advance+track_em*stt['head'].unitsPerEm
    return ' '.join(cmds),(minx,miny,maxx,maxy)
def bloc(ink, acc, handle='@studio_knitly'):
    svg,(x0,y0,x1,y1)=wordmark(1,0,0,ink,acc)
    W=x1-x0
    d,(a0,b0,a1,b1)=sans_path(handle, 100, 0.02)
    sc=(W*0.62)/(a1-a0)              # le compte fait ~62 % de la largeur du mot
    gap=(y1-y0)*0.20
    tx=(x0+x1)/2-sc*(a0+a1)/2; ty=y1+gap-sc*b0
    body=svg+f'<path fill="{ink}" transform="translate({tx:.2f} {ty:.2f}) scale({sc:.5f})" d="{d}"/>'
    Y1=ty+sc*b1; p=60
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0-p:.2f} {y0-p:.2f} {W+2*p:.2f} {Y1-y0+2*p:.2f}">{body}</svg>'
for nom,ink,acc in [('logo-knitly-instagram-creme-rose',CREME,ROSE),('logo-knitly-instagram-noir-rose',INK,ROSE)]:
    open(f'livrable/{nom}.svg','w').write(bloc(ink,acc))
print('ok')
