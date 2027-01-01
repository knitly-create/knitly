# Sac d'envoi Knitly par défaut (choisi par Last le 01/01/2027) : face avant 250 x 340 mm, en vectoriel.
# Lancer depuis ce dossier : python3 face.py
# Il faut fraunces-logo.ttf dans refonte/marque/logo-2026/sources (voir A-propos.txt de ce dossier).
import os, sys
ICI = os.path.dirname(os.path.abspath(__file__)); SORTIE = os.path.dirname(ICI)
LOGO = os.path.join(ICI, '..', '..', 'logo-2026', 'sources'); os.chdir(LOGO); sys.path.insert(0, LOGO)
from logolib import wordmark
import uharfbuzz as hb2
from fontTools.ttLib import TTFont as TT
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
W, H = 250, 340                                   # mm
BORDEAUX, ROSE, CREME = '#641a2e', '#ed3574', '#f3f0e9'
PHRASE = ['Quelque chose', 'de doux', 't’attend.']
def police(f): return TT(f), hb2.Font(hb2.Face(hb2.Blob.from_file_path(f)))
SANS, SERIF = police('IS-500.ttf'), police('fraunces-logo.ttf')
def texte(pol, txt, taille, track_em=0.0):
    t, f = pol; gs = t.getGlyphSet(); order = t.getGlyphOrder(); upm = t['head'].unitsPerEm
    buf = hb2.Buffer(); buf.add_str(txt); buf.guess_segment_properties(); hb2.shape(f, buf, {"kern": True, "liga": True})
    s = taille/upm; x = 0; cmds = []; x0 = x1 = None
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        n = order[info.codepoint]
        pen = SVGPathPen(gs); gs[n].draw(TransformPen(pen, (s, 0, 0, -s, s*(x+pos.x_offset), -s*pos.y_offset))); cmds.append(pen.getCommands())
        bp = BoundsPen(gs); gs[n].draw(bp)
        if bp.bounds:
            a, b = s*(x+bp.bounds[0]), s*(x+bp.bounds[2]); x0 = a if x0 is None else min(x0, a); x1 = b if x1 is None else max(x1, b)
        x += pos.x_advance + track_em*upm
    return ' '.join(cmds), x0, x1
def mot(ink, accent, larg, cx, cy):               # logo officiel, centré sur (cx, cy)
    svg, (x0, y0, x1, y1) = wordmark(1, 0, 0, ink, accent)
    s = larg/(x1-x0); return f'<g transform="translate({cx-s*(x0+x1)/2:.3f} {cy-s*(y0+y1)/2:.3f}) scale({s:.6f})">{svg}</g>'
def insta(x, y, t, c):                            # pictogramme Instagram, une couleur
    e = t*0.095
    return (f'<g fill="none" stroke="{c}" stroke-width="{e:.3f}"><rect x="{x+e/2:.3f}" y="{y+e/2:.3f}" width="{t-e:.3f}" height="{t-e:.3f}" rx="{t*0.28:.3f}"/>'
            f'<circle cx="{x+t/2:.3f}" cy="{y+t/2:.3f}" r="{t*0.22:.3f}"/></g><circle cx="{x+t*0.765:.3f}" cy="{y+t*0.235:.3f}" r="{t*0.062:.3f}" fill="{c}"/>')
def globe(x, y, t, c):                            # pictogramme site internet
    e = t*0.085; r = t/2-e/2; cx = x+t/2; cy = y+t/2
    return (f'<g fill="none" stroke="{c}" stroke-width="{e:.3f}"><circle cx="{cx:.3f}" cy="{cy:.3f}" r="{r:.3f}"/>'
            f'<ellipse cx="{cx:.3f}" cy="{cy:.3f}" rx="{r*0.45:.3f}" ry="{r:.3f}"/>'
            f'<path d="M{cx-r:.3f} {cy:.3f}H{cx+r:.3f}M{cx-r*0.86:.3f} {cy-r*0.5:.3f}H{cx+r*0.86:.3f}M{cx-r*0.86:.3f} {cy+r*0.5:.3f}H{cx+r*0.86:.3f}"/></g>')
def face(fond):
    b = []
    for i, l in enumerate(PHRASE):                # la phrase, Fraunces italique 33 mm, marge 15 mm
        d, a0, _ = texte(SERIF, l, 33, 0.004)
        b.append(f'<path fill="{ROSE}" transform="translate({15-a0:.3f} {64+i*35:.3f})" d="{d}"/>')
    b.append(mot(CREME, ROSE, 74, W-16-37, H-31))  # logo 74 mm, coin bas droit
    T, X = 4.8, 16                                # coin bas gauche : Instagram + site
    for i, (pic, txt) in enumerate([(insta, '@studio_knitly'), (globe, 'knitly.fr')]):
        base = H-33+i*10.5; d, _, _ = texte(SANS, txt, 4.9, 0.01)
        b.append(pic(X, base-T*0.86, T, CREME)); b.append(f'<path fill="{CREME}" transform="translate({X+T+2.6:.3f} {base:.3f})" d="{d}"/>')
    f = f'<rect width="{W}" height="{H}" fill="{fond}"/>' if fond else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}mm" height="{H}mm" viewBox="0 0 {W} {H}">{f}{"".join(b)}</svg>'
open(os.path.join(SORTIE, 'sac-envoi-face.svg'), 'w').write(face(BORDEAUX))
open(os.path.join(SORTIE, 'sac-envoi-face-encres.svg'), 'w').write(face(None))
print('ok')
