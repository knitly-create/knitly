import math, uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.boundsPen import BoundsPen
FONT='fraunces-logo.ttf'
tt=TTFont(FONT); gs=tt.getGlyphSet(); UPM=tt['head'].unitsPerEm
ITAL=tt['post'].italicAngle
blob=hb.Blob.from_file_path(FONT); face=hb.Face(blob); hbf=hb.Font(face)
order=tt.getGlyphOrder()
def shape(text, track=0):
    buf=hb.Buffer(); buf.add_str(text); buf.guess_segment_properties()
    hb.shape(hbf, buf, {"kern":True,"liga":True})
    x=0; out=[]
    for info,pos in zip(buf.glyph_infos, buf.glyph_positions):
        out.append((order[info.codepoint], x+pos.x_offset, pos.y_offset)); x+=pos.x_advance+track
    return out, x-track
def glyph_d(name, dx, dy, s=1.0, ox=0, oy=0):
    # font units -> svg coords: X=ox+s*(dx+x), Y=oy - s*(dy+y)
    pen=SVGPathPen(gs); tp=TransformPen(pen,(s,0,0,-s,ox+s*dx,oy-s*dy)); gs[name].draw(tp); return pen.getCommands()
def bounds(name):
    bp=BoundsPen(gs); gs[name].draw(bp); return bp.bounds
def contours_bounds(name):
    rp=RecordingPen(); gs[name].draw(rp); res=[]; cur=[]
    for op,args in rp.value:
        cur.append((op,args))
        if op in ('closePath','endPath'):
            bp=BoundsPen(gs); 
            for o,a in cur: getattr(bp,o)(*a)
            res.append(bp.bounds); cur=[]
    return res
def stitch(cx, cy, H, color, lean=0.0):
    # point de tricot : deux gouttes inclinees qui se rejoignent en bas (un V de maille)
    h=H*0.86; r=H*0.19; ang=24
    d=(f"M0,{h/2:.2f} C{-r*0.75:.2f},{h/2-h*0.30:.2f} {-r:.2f},{-h/2+r*1.7:.2f} {-r:.2f},{-h/2+r:.2f} "
       f"A{r:.2f},{r:.2f} 0 0 1 {r:.2f},{-h/2+r:.2f} C{r:.2f},{-h/2+r*1.7:.2f} {r*0.75:.2f},{h/2-h*0.30:.2f} 0,{h/2:.2f} Z")
    parts=''.join(f'<path transform="rotate({sgn*ang} 0 {h/2:.2f})" d="{d}"/>' for sgn in (-1,1))
    return f'<g fill="{color}" transform="translate({cx:.2f} {cy:.2f}) rotate({lean:.2f})">'+parts+'</g>'
def wordmark(s, ox, oy, ink, accent, text="knitly"):
    """dessine le mot ; oy = ligne de base ; renvoie (svg, largeur, bornes)"""
    g1,w=shape(text); g2,_=shape(text.replace('i','ı'))
    ds=[]; minx=miny=1e9; maxx=maxy=-1e9
    for (n,dx,dy) in g2:
        ds.append(glyph_d(n,dx,dy,s,ox,oy)); b=bounds(n)
        if b: minx=min(minx,ox+s*(dx+b[0])); maxx=max(maxx,ox+s*(dx+b[2])); miny=min(miny,oy-s*(dy+b[3])); maxy=max(maxy,oy-s*(dy+b[1]))
    # position du point du i d'origine
    idx=text.index('i'); n,dx,dy=g1[idx]
    dot=max(contours_bounds(n), key=lambda b:b[1])
    dcx=ox+s*(dx+(dot[0]+dot[2])/2); dcy=oy-s*(dy+(dot[1]+dot[3])/2); D=s*(dot[3]-dot[1])
    st=stitch(dcx, dcy-D*0.02, D*1.7, accent, lean=-ITAL*0.55 if ITAL else 0)
    miny=min(miny, dcy-D*1.2)
    svg=f'<path fill="{ink}" d="{" ".join(ds)}"/>'+st
    return svg, (minx,miny,maxx,maxy)
