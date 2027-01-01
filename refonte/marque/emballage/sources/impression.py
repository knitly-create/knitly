# Fichier d'impression du sac d'envoi Knitly : PDF vectoriel, taille réelle, couleurs en tons directs.
# Usage : python3 impression.py <sac-envoi-face.svg> <sortie.pdf> <dossier des polices Instrument Sans>
import sys
from reportlab.pdfgen import canvas
from reportlab.lib.units import mm
from reportlab.lib.colors import CMYKColorSep, CMYKColor
from reportlab.graphics import renderPDF
from reportlab.graphics.shapes import Group
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from svglib.svglib import svg2rlg

SRC, OUT, FONTS = sys.argv[1:4]
pdfmetrics.registerFont(TTFont('IS', FONTS + '/IS-500.ttf'))
pdfmetrics.registerFont(TTFont('ISB', FONTS + '/is-700.ttf'))

# Tons directs. Les valeurs CMJN ne servent qu'à l'affichage à l'écran.
BORDEAUX = CMYKColorSep(0, .74, .54, .61, spotName='Knitly Bordeaux PMS 7421 C')
ROSE = CMYKColorSep(0, .78, .51, .07, spotName='Knitly Rose PMS 205 C')
CREME = CMYKColorSep(0, .012, .041, .047, spotName='Knitly Creme')
COTES = CMYKColorSep(0, 1, 0, 0, spotName='Cotes - ne pas imprimer')
REG = CMYKColor(1, 1, 1, 1)
NOIR = CMYKColor(0, 0, 0, 1)
NOM = {'641a2e': 'bordeaux', 'ed3574': 'rose', 'f3f0e9': 'creme'}

W, H, BL = 250 * mm, 340 * mm, 3 * mm
SX, SY = 15 * mm, 24 * mm
PW, PH = W + 2 * SX, H + 2 * SY


def formes(n):
    for c in getattr(n, 'contents', []):
        if isinstance(c, Group):
            yield from formes(c)
        else:
            yield c


def dessin(couleurs):
    d = svg2rlg(SRC)
    vus = set()
    for s in formes(d):
        for attr in ('fillColor', 'strokeColor'):
            c = getattr(s, attr, None)
            if c is None:
                continue
            nom = NOM[c.hexval()[2:].lower()]
            vus.add(nom)
            setattr(s, attr, couleurs.get(nom))
    assert vus == {'bordeaux', 'rose', 'creme'}, vus
    return d


def reperes(c):
    c.setStrokeColor(REG)
    c.setLineWidth(0.25)
    for x, dx in ((SX, -1), (SX + W, 1)):
        for y, dy in ((SY, -1), (SY + H, 1)):
            c.line(x + dx * (BL + 2 * mm), y, x + dx * (BL + 8 * mm), y)
            c.line(x, y + dy * (BL + 2 * mm), x, y + dy * (BL + 8 * mm))


def pastille(c, x, y, couleur, texte):
    c.setFillColor(couleur)
    c.setStrokeColor(NOIR)
    c.setLineWidth(0.2)
    c.rect(x, y, 5 * mm, 5 * mm, stroke=1, fill=1)
    c.setFillColor(NOIR)
    c.setFont('IS', 6.5)
    c.drawString(x + 6.5 * mm, y + 1.6 * mm, texte)


def cartouche(c, titre, detail, encres):
    c.setFillColor(NOIR)
    c.setFont('ISB', 9)
    c.drawString(SX, PH - 9 * mm, 'KNITLY — SAC D\'ENVOI / MAILER BAG — 250 × 340 mm — ' + titre)
    c.setFont('IS', 6.5)
    c.drawString(SX, PH - 14 * mm, detail)
    c.drawString(SX, PH - 18 * mm, 'Échelle 1:1 / Scale 1:1 — fond perdu 3 mm / bleed 3 mm — v1, 01/01/2027')
    x = SX
    for couleur, texte in encres:
        pastille(c, x, 8 * mm, couleur, texte)
        x += 62 * mm


c = canvas.Canvas(OUT, pagesize=(PW, PH))
c.setTitle('Knitly — sac d\'envoi — fichier d\'impression v1')
c.setAuthor('Knitly')
c.setSubject('Sac d\'envoi 250 x 340 mm, recto 2 couleurs sur film bordeaux')

# 1. Recto
c.setFillColor(BORDEAUX)
c.rect(SX - BL, SY - BL, W + 2 * BL, H + 2 * BL, stroke=0, fill=1)
renderPDF.draw(dessin({'rose': ROSE, 'creme': CREME}), c, SX, SY)
reperes(c)
cartouche(c, 'RECTO / FRONT',
          'Fond bordeaux = couleur du film, non imprimé. 2 encres : rose + crème. '
          'Background = film colour, not printed. 2 inks: pink + cream.',
          [(BORDEAUX, 'Film bordeaux, PMS 7421 C approx. (#641A2E)'), (ROSE, 'Encre 1 rose, PMS 205 C approx. (#ED3574)'),
           (CREME, 'Encre 2 crème, sur mesure (#F3F0E9)')])
c.showPage()

# 2. Verso
c.setFillColor(BORDEAUX)
c.rect(SX - BL, SY - BL, W + 2 * BL, H + 2 * BL, stroke=0, fill=1)
c.setStrokeOverprint(True)
c.setFillOverprint(True)
c.setStrokeColor(COTES)
c.setFillColor(COTES)
c.setLineWidth(0.5)
c.setDash(3 * mm, 2 * mm)
c.line(SX, SY + H - 50 * mm, SX + W, SY + H - 50 * mm)
c.setDash()
c.setFont('ISB', 14)
c.drawCentredString(SX + W / 2, SY + H / 2 + 4 * mm, 'AUCUNE IMPRESSION AU VERSO')
c.drawCentredString(SX + W / 2, SY + H / 2 - 4 * mm, 'NO PRINT ON THE BACK')
c.setFont('IS', 9)
c.drawCentredString(SX + W / 2, SY + H - 22 * mm, 'Rabat replié ici (50 mm), collé par la bande adhésive')
c.drawCentredString(SX + W / 2, SY + H - 28 * mm, 'Flap folds over here (50 mm), sealed by the adhesive strip')
c.setStrokeOverprint(False)
c.setFillOverprint(False)
reperes(c)
cartouche(c, 'VERSO / BACK',
          'Film bordeaux uni, sans impression. Les textes magenta sont des indications, à ne pas imprimer. '
          'Plain film, no print. Magenta notes are guides only, do not print.',
          [(BORDEAUX, 'Film bordeaux, PMS 7421 C approx. (#641A2E)'), (COTES, 'Indications, ne pas imprimer / guides')])
c.showPage()

# 3 et 4. Séparations, affichées en noir
for nom, titre, texte in (('rose', 'ENCRE 1 ROSE / INK 1 PINK', 'Encre rose, PMS 205 C approx. (#ED3574), affichée en noir'),
                          ('creme', 'ENCRE 2 CRÈME / INK 2 CREAM', 'Encre crème sur mesure (#F3F0E9), affichée en noir')):
    renderPDF.draw(dessin({nom: NOIR}), c, SX, SY)
    c.setStrokeColor(NOIR)
    c.setLineWidth(0.2)
    c.rect(SX, SY, W, H, stroke=1, fill=0)
    reperes(c)
    cartouche(c, titre, texte + ' / shown in black. Cadre fin = bord du sac / thin frame = bag edge.',
              [(NOIR, 'Séparation / separation')])
    c.showPage()
c.save()
print('ok', OUT)
