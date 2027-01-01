# Fiche technique du sac d'envoi Knitly (A4, français et anglais).
# Usage : python3 fiche.py <sac-envoi-face.svg> <apercu.jpg> <rendu-3d.jpg> <sortie.pdf> <dossier des polices>
import sys
from reportlab.pdfgen import canvas
from reportlab.lib.units import mm
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import simpleSplit, ImageReader
from reportlab.graphics import renderPDF
from reportlab.graphics.shapes import Drawing, Group
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from svglib.svglib import svg2rlg

SRC, APERCU, RENDU, OUT, FONTS = sys.argv[1:6]
pdfmetrics.registerFont(TTFont('IS', FONTS + '/IS-500.ttf'))
pdfmetrics.registerFont(TTFont('ISB', FONTS + '/is-700.ttf'))
ENCRE, GRIS, FILET = HexColor('#16140F'), HexColor('#6B665E'), HexColor('#D9D4CA')
BORDEAUX, ROSE, CREME = HexColor('#641A2E'), HexColor('#ED3574'), HexColor('#F3F0E9')
PW, PH = A4
M = 16 * mm
c = canvas.Canvas(OUT, pagesize=A4)
c.setTitle('Knitly — sac d\'envoi — fiche technique v1')
c.setAuthor('Knitly')


def art(fond=True, seul_logo=False, couleurs=None):
    d = svg2rlg(SRC)
    racine = d.contents[0]
    if seul_logo:
        racine.contents = [racine.contents[4]]
    elif not fond:
        racine.contents = racine.contents[1:]
    if couleurs:
        def walk(n):
            for s in getattr(n, 'contents', []):
                if isinstance(s, Group):
                    walk(s)
                for a in ('fillColor', 'strokeColor'):
                    col = getattr(s, a, None)
                    if col is not None:
                        setattr(s, a, couleurs.get(col.hexval()[2:].lower(), col))
        walk(racine)
    return d, racine


def poser(d, racine, x, y, echelle, ox=0, oy=0):
    """Pose le dessin SVG (unités mm, y vers le bas) avec son point (ox, oy) en haut à gauche à (x, y)."""
    k = echelle * mm
    racine.transform = (k, 0, 0, -k, -ox * k, oy * k)
    d.width = d.height = 1
    renderPDF.draw(d, c, x, y)


def texte(x, y, s, police='IS', taille=8, couleur=ENCRE):
    c.setFont(police, taille)
    c.setFillColor(couleur)
    c.drawString(x, y, s)


def bloc(x, y, largeur, fr, en, taille=8, interligne=1.32):
    """Écrit le français puis l'anglais en gris. Renvoie le y sous le bloc."""
    for s, col in ((fr, ENCRE), (en, GRIS)):
        if not s:
            continue
        for ligne in simpleSplit(s, 'IS', taille, largeur):
            texte(x, y, ligne, 'IS', taille, col)
            y -= taille * interligne
    return y


def titre_section(y, fr, en):
    texte(M, y, fr, 'ISB', 10.5)
    texte(M + pdfmetrics.stringWidth(fr, 'ISB', 10.5) + 2.5 * mm, y, en, 'IS', 10.5, GRIS)
    c.setStrokeColor(FILET)
    c.setLineWidth(0.5)
    c.line(M, y - 2.6 * mm, PW - M, y - 2.6 * mm)
    return y - 8 * mm


def tableau(y, lignes, col1=44 * mm, taille=8):
    for (l_fr, l_en), (v_fr, v_en) in lignes:
        y0 = y
        texte(M, y, l_fr, 'ISB', taille)
        texte(M, y - taille * 1.32, l_en, 'IS', taille, GRIS)
        y = min(bloc(M + col1, y, PW - 2 * M - col1, v_fr, v_en, taille), y0 - 2 * taille * 1.32)
        y -= 2.2 * mm
        c.setStrokeColor(FILET)
        c.setLineWidth(0.3)
        c.line(M, y + 1.2 * mm, PW - M, y + 1.2 * mm)
        y -= 2.2 * mm
    return y


def entete(page):
    d, r = art(seul_logo=True, couleurs={'f3f0e9': BORDEAUX})
    poser(d, r, M, PH - 13 * mm, 0.36, ox=160, oy=293.4)
    texte(M + 31 * mm, PH - 20.5 * mm, 'Sac d\'envoi — fiche technique', 'ISB', 13)
    texte(M + 31 * mm, PH - 26 * mm, 'Mailer bag — specification sheet', 'IS', 10, GRIS)
    c.setFont('IS', 7.5)
    c.setFillColor(GRIS)
    c.drawRightString(PW - M, PH - 20.5 * mm, 'Version 1 · 01/01/2027')
    c.drawRightString(PW - M, PH - 26 * mm, 'knitly.fr · page %d/2' % page)


def cote(x0, y0, x1, y1, label, cote_texte='dessous'):
    """Ligne de cote avec petites barres aux bouts."""
    c.setStrokeColor(ENCRE)
    c.setLineWidth(0.35)
    c.line(x0, y0, x1, y1)
    t = 1.3 * mm
    if y0 == y1:
        c.line(x0, y0 - t, x0, y0 + t)
        c.line(x1, y1 - t, x1, y1 + t)
        c.setFont('IS', 7)
        c.setFillColor(ENCRE)
        c.drawCentredString((x0 + x1) / 2, y0 + (1.8 * mm if cote_texte == 'dessus' else -3.6 * mm), label)
    else:
        c.line(x0 - t, y0, x0 + t, y0)
        c.line(x1 - t, y1, x1 + t, y1)
        c.saveState()
        c.translate(x0 - 2.2 * mm, (y0 + y1) / 2)
        c.rotate(90)
        c.setFont('IS', 7)
        c.setFillColor(ENCRE)
        c.drawCentredString(0, 0, label)
        c.restoreState()


# ---------- Page 1 : plan et caractéristiques ----------
entete(1)
y = titre_section(PH - 40 * mm, 'Plan', 'Drawing — échelle 1:5 / scale 1:5')
E = 0.2  # 1:5
fw, fh = 250 * E * mm, 340 * E * mm
top = y - 8 * mm
# Face avant
fx = M + 10 * mm
texte(fx, top + 3 * mm, 'Face avant (imprimée)', 'ISB', 8)
texte(fx, top - 0.5 * mm, 'Front (printed)', 'IS', 8, GRIS)
d, r = art()
poser(d, r, fx, top - 4 * mm, E)
cote(fx, top - 4 * mm - fh - 5 * mm, fx + fw, top - 4 * mm - fh - 5 * mm, '250 mm')
cote(fx - 4 * mm, top - 4 * mm - fh, fx - 4 * mm, top - 4 * mm, '340 mm')
# Dos
bx = fx + fw + 12 * mm
texte(bx, top + 3 * mm, 'Dos (sans impression)', 'ISB', 8)
texte(bx, top - 0.5 * mm, 'Back (no print)', 'IS', 8, GRIS)
by = top - 4 * mm - fh
c.setFillColor(BORDEAUX)
c.rect(bx, by, fw, fh, stroke=0, fill=1)
rab = 50 * E * mm
c.setFillColor(HexColor('#561525'))
c.rect(bx, by + fh - rab, fw, rab, stroke=0, fill=1)
c.setStrokeColor(CREME)
c.setLineWidth(0.4)
c.setDash(1.2 * mm, 0.8 * mm)
c.line(bx, by + fh - rab, bx + fw, by + fh - rab)
c.setDash()
c.setFont('IS', 6.5)
c.setFillColor(CREME)
c.drawCentredString(bx + fw / 2, by + fh - rab / 2 - 1 * mm, 'rabat replié / folded flap')
c.drawCentredString(bx + fw / 2, by + fh / 2 - 6 * mm, 'étiquette d\'envoi')
c.drawCentredString(bx + fw / 2, by + fh / 2 - 9.5 * mm, 'shipping label')
cote(bx + fw + 4 * mm, by + fh - rab, bx + fw + 4 * mm, by + fh, '')
c.setFont('IS', 7)
c.setFillColor(ENCRE)
c.drawString(bx + fw + 6 * mm, by + fh - rab / 2 - 1 * mm, '50 mm')
cote(bx, by - 5 * mm, bx + fw, by - 5 * mm, '250 mm')
# Coupe de profil
sx = bx + fw + 19 * mm
texte(sx, top + 3 * mm, 'Vue de côté', 'ISB', 8)
texte(sx, top - 0.5 * mm, 'Side view', 'IS', 8, GRIS)
y0s, y1s = by, by + fh
av, ar = sx + 1 * mm, sx + 7 * mm
c.setStrokeColor(ROSE)
c.setLineWidth(1.4)
c.line(av, y0s, av, y1s)                      # face avant, imprimée
c.setStrokeColor(BORDEAUX)
c.line(ar, y0s, ar, y1s - 1.5 * mm)           # dos
c.line(av, y0s, ar, y0s)                      # soudure du fond
p = c.beginPath()                              # rabat : part de la face avant, passe par-dessus, se colle sur le dos
p.moveTo(av, y1s)
p.curveTo(av, y1s + 4 * mm, ar + 1.8 * mm, y1s + 4 * mm, ar + 1.8 * mm, y1s)
p.lineTo(ar + 1.8 * mm, y1s - rab)
c.setStrokeColor(ROSE)
c.drawPath(p, stroke=1, fill=0)
c.setFillColor(HexColor('#C9A227'))
c.rect(ar + 0.6 * mm, y1s - rab + 1 * mm, 0.7 * mm, rab * 0.55, stroke=0, fill=1)
c.setFont('IS', 6.3)
for i, (s, col) in enumerate((('rose = face avant', ROSE), ('front panel', GRIS), ('', ENCRE),
                              ('bordeaux = dos', BORDEAUX), ('back panel', GRIS), ('', ENCRE),
                              ('jaune = adhésif', HexColor('#A8861B')), ('yellow = adhesive', GRIS))):
    c.setFillColor(col)
    c.drawString(sx + 12 * mm, y1s - 12 * mm - i * 2.9 * mm, s)
y = by - 16 * mm

y = titre_section(y, 'Caractéristiques', 'Specifications')
y = tableau(y, [
    (('Format fini', 'Finished size'),
     ('250 × 340 mm (largeur × hauteur), sac fermé, rabat non compris.',
      '250 × 340 mm (width × height), closed bag, flap not included.')),
    (('Rabat', 'Flap'),
     ('50 mm. Il prolonge la face AVANT et se replie sur le DOS : il ne doit jamais couvrir la face imprimée.',
      '50 mm. It extends from the FRONT panel and folds onto the BACK: it must never cover the printed front.')),
    (('Fermeture', 'Closure'),
     ('Bande adhésive permanente sous le rabat, avec film protecteur.',
      'Permanent adhesive strip under the flap, with release liner.')),
    (('Matière', 'Material'),
     ('Film polyéthylène coextrudé, opaque, finition satinée. Épaisseur proposée : 60 microns, à confirmer.',
      'Opaque co-extruded polyethylene film, satin finish. Suggested thickness: 60 microns, to be confirmed.')),
    (('Couleur du film', 'Film colour'),
     ('Extérieur bordeaux, Pantone le plus proche : 7421 C (#641A2E). Intérieur noir ou gris opaque pour que le contenu ne se voie pas (proposition).',
      'Outside burgundy, nearest Pantone: 7421 C (#641A2E). Inside opaque black or grey so the contents cannot be seen (suggested).')),
    (('Impression', 'Print'),
     ('Recto seul, 2 tons directs : rose et crème. Verso sans impression.',
      'Front only, 2 spot colours: pink and cream. Back unprinted.')),
    (('Quantité', 'Quantity'),
     ('À préciser.', 'To be confirmed.')),
])
c.showPage()

# ---------- Page 2 : couleurs, emplacements, fichiers ----------
entete(2)
y = titre_section(PH - 40 * mm, 'Couleurs', 'Colours')
for coul, nom_fr, nom_en, hexa, rvb, pms in (
        (BORDEAUX, 'Film bordeaux', 'Burgundy film', '#641A2E', '100 · 26 · 46', 'PMS 7421 C (le plus proche / nearest)'),
        (ROSE, 'Encre 1 : rose', 'Ink 1: pink', '#ED3574', '237 · 53 · 116', 'PMS 205 C (ou / or 191 C), le plus proche / nearest'),
        (CREME, 'Encre 2 : crème', 'Ink 2: cream', '#F3F0E9', '243 · 240 · 233',
         'Pas de Pantone proche : blanc cassé sur mesure / no close Pantone: custom off-white')):
    c.setFillColor(coul)
    c.setStrokeColor(FILET)
    c.setLineWidth(0.4)
    c.rect(M, y - 5.5 * mm, 9 * mm, 9 * mm, stroke=1, fill=1)
    texte(M + 13 * mm, y, nom_fr, 'ISB', 8.5)
    texte(M + 13 * mm, y - 3.8 * mm, nom_en, 'IS', 8, GRIS)
    texte(M + 52 * mm, y, hexa, 'ISB', 8.5)
    texte(M + 52 * mm, y - 3.8 * mm, 'RVB / RGB ' + rvb, 'IS', 8, GRIS)
    bloc(M + 92 * mm, y, PW - 2 * M - 92 * mm, pms, '', 8.5)
    y -= 13 * mm
y = bloc(M, y + 1 * mm, PW - 2 * M,
         'Les Pantone sont les plus proches calculés à l\'écran : à confirmer sur nuancier physique et sur le BAT.',
         'The Pantone references are the nearest ones computed on screen: please confirm on a physical swatch and on the proof.',
         7.5) - 5 * mm

y = titre_section(y, 'Emplacements', 'Artwork positions')
y = tableau(y, [
    (('Phrase', 'Tagline'),
     ('« Quelque chose / de doux / t\'attend. » en rose. À 15 mm du bord gauche et 40 mm du haut. 180 × 94 mm.',
      'Pink. 15 mm from the left edge, 40 mm from the top. 180 × 94 mm.')),
    (('Logo', 'Logo'),
     ('knitly en crème, cœur rose. À 16 mm du bord droit et 14 mm du bas. 74 × 32 mm.',
      'Cream, pink heart. 16 mm from the right edge, 14 mm from the bottom. 74 × 32 mm.')),
    (('Réseaux et site', 'Social and website'),
     ('Picto Instagram + @studio_knitly, picto globe + knitly.fr, en crème. À 16 mm du bord gauche et 21 mm du bas. 41 × 16 mm.',
      'Instagram icon + @studio_knitly, globe icon + knitly.fr, cream. 16 mm from the left edge, 21 mm from the bottom. 41 × 16 mm.')),
    (('Finesse', 'Fine detail'),
     ('Trait le plus fin : 0,41 mm (pictos). Plus petit texte : environ 14 pt. Toutes les lettres sont vectorisées, aucune police nécessaire.',
      'Thinnest line: 0.41 mm (icons). Smallest text: about 14 pt. All text is outlined, no fonts needed.')),
])

y = titre_section(y - 1 * mm, 'Impression', 'Printing')
y = bloc(M, y, PW - 2 * M,
         'Sur film foncé, prévoir une sous-couche blanche sous le rose et le crème si elle est nécessaire pour que les couleurs restent vives. '
         'Merci d\'indiquer si elle est comprise dans votre offre. Avant la production : un BAT numérique, puis un échantillon imprimé pour valider '
         'les couleurs. Aucune modification des fichiers sans accord écrit.',
         'On dark film, please add a white underlay under the pink and cream if it is needed to keep the colours bright, and tell us whether it is '
         'included in your quote. Before production: a digital proof, then a printed sample to approve the colours. No change to the artwork without '
         'written approval.', 8) - 5 * mm

y = titre_section(y, 'Fichiers', 'Files')
y = tableau(y, [
    (('Impression', 'Print file'),
     ('Knitly_sac-envoi_impression_v1.pdf : vectoriel, taille réelle, tons directs, 4 pages (recto, verso, encre rose, encre crème).',
      'Vector, actual size, spot colours, 4 pages (front, back, pink ink, cream ink).')),
    (('Vectoriel', 'Vector'),
     ('Knitly_sac-envoi_recto.svg (avec le fond) et Knitly_sac-envoi_encres.svg (encres seules).',
      'Front with background, and inks only.')),
    (('Aperçus', 'Previews'),
     ('Knitly_sac-envoi_apercu.jpg (à plat) et Knitly_sac-envoi_rendu-3d.jpg (rendu 3D, pas une photo).',
      'Flat preview, and 3D render (not a photo).')),
], taille=7.5)

# Aperçus en bas de page
hh = min(y - 14 * mm, 62 * mm)
if hh > 30 * mm:
    ap = ImageReader(APERCU)
    aw, ah = ap.getSize()
    c.drawImage(ap, M, 12 * mm, width=hh * aw / ah, height=hh)
    rd = ImageReader(RENDU)
    rw, rh = rd.getSize()
    c.drawImage(rd, M + hh * aw / ah + 6 * mm, 12 * mm, width=hh * rw / rh, height=hh)
    texte(M + hh * aw / ah + hh * rw / rh + 12 * mm, 12 * mm + hh - 3 * mm, 'À plat, puis rendu 3D', 'IS', 7.5)
    texte(M + hh * aw / ah + hh * rw / rh + 12 * mm, 12 * mm + hh - 6.5 * mm, 'Flat, then 3D render', 'IS', 7.5, GRIS)
else:
    print('ATTENTION : pas de place pour les aperçus, y =', y / mm)
c.showPage()
c.save()
print('ok', OUT, 'reste', round(y / mm, 1), 'mm')
