# Aperçu simple d'une casquette noire : le « k » devant, « knitly » au-dessus de l'ouverture derrière
import base64, pathlib, sys

L = pathlib.Path('/home/user/knitly/refonte/marque/logo-2026')
def uri(n):
    return 'data:image/svg+xml;base64,' + base64.b64encode((L / n).read_bytes()).decode()

K, NOM = uri('monogramme-creme-rose.svg'), uri('logo-knitly-creme-rose.svg')

DEFS = '''
<defs>
  <radialGradient id="couronne" cx="50%" cy="34%" r="72%">
    <stop offset="0" stop-color="#3b3a37"/><stop offset=".55" stop-color="#1e1d1b"/><stop offset="1" stop-color="#0a0a09"/>
  </radialGradient>
  <linearGradient id="cotes" x1="0" x2="1">
    <stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".3" stop-color="#000" stop-opacity="0"/>
    <stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/>
  </linearGradient>
  <linearGradient id="visiere" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#262523"/><stop offset="1" stop-color="#080808"/>
  </linearGradient>
  <radialGradient id="ouverture" cx="50%" cy="20%" r="80%">
    <stop offset="0" stop-color="#2c2b28"/><stop offset="1" stop-color="#121211"/>
  </radialGradient>
  <filter id="brode" x="-10%" y="-10%" width="120%" height="130%">
    <feDropShadow dx="0" dy="1.6" stdDeviation="1.1" flood-color="#000" flood-opacity=".7"/>
  </filter>
</defs>'''

COURONNE = 'M92,388 C88,248 150,128 300,124 C450,128 512,248 508,388 C420,404 180,404 92,388 Z'
COURONNE_AV = 'M92,388 C88,248 150,128 300,124 C450,128 512,248 508,388 C420,436 180,436 92,388 Z'
COUTURES = '''
  <g fill="none" stroke-linecap="round">
    <path d="M300,130 C226,162 188,268 178,398" stroke="#000" stroke-opacity=".55" stroke-width="2.4"/>
    <path d="M300,130 C374,162 412,268 422,398" stroke="#000" stroke-opacity=".55" stroke-width="2.4"/>
    <path d="M292,136 C220,170 184,270 172,398" stroke="#4a4945" stroke-width="1.2" stroke-dasharray="3 4"/>
    <path d="M308,136 C380,170 416,270 428,398" stroke="#4a4945" stroke-width="1.2" stroke-dasharray="3 4"/>
  </g>
  <g fill="#060606" stroke="#3c3b37" stroke-width="2.2"><circle cx="206" cy="206" r="5.5"/><circle cx="394" cy="206" r="5.5"/></g>
  <ellipse cx="300" cy="127" rx="17" ry="7.5" fill="#161615" stroke="#000" stroke-width="1.5"/>
  <ellipse cx="300" cy="125" rx="9" ry="2.8" fill="#3d3c38"/>'''

DEVANT = f'''
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 520" width="600" height="520">{DEFS}
  <path d="{COURONNE_AV}" fill="url(#couronne)"/>
  <path d="{COURONNE_AV}" fill="url(#cotes)"/>
  {COUTURES}
  <image href="{K}" x="236" y="214" width="128" height="111" filter="url(#brode)"/>
  <path d="M60,384 C150,420 450,420 540,384 C548,412 520,470 300,478 C80,470 52,412 60,384 Z" fill="url(#visiere)"/>
  <path d="M60,384 C150,420 450,420 540,384" fill="none" stroke="#3a3935" stroke-width="2"/>
  <g fill="none" stroke="#45443f" stroke-width="1.3" stroke-dasharray="4 5">
    <path d="M86,404 C170,437 430,437 514,404"/><path d="M104,422 C188,452 412,452 496,422"/><path d="M126,440 C206,465 394,465 474,440"/>
  </g>
</svg>'''

DERRIERE = f'''
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 520" width="600" height="520">{DEFS}
  <path d="{COURONNE}" fill="url(#couronne)"/>
  <path d="{COURONNE}" fill="url(#cotes)"/>
  <path d="M300,130 L300,318" stroke="#000" stroke-opacity=".6" stroke-width="2.4"/>
  <path d="M294,134 L294,316 M306,134 L306,316" stroke="#4a4945" stroke-width="1.1" stroke-dasharray="3 4"/>
  {COUTURES}
  <path d="M236,400 L236,352 C236,310 364,310 364,352 L364,400" fill="url(#ouverture)" stroke="#050505" stroke-width="7" stroke-linejoin="round"/>
  <rect x="218" y="366" width="164" height="24" rx="5" fill="#141413" stroke="#000" stroke-width="1.5"/>
  <rect x="282" y="362" width="100" height="32" rx="5" fill="#1a1a18" stroke="#000" stroke-width="1.5"/>
  <g fill="#262522" stroke="#47463f" stroke-width="1.4"><circle cx="234" cy="378" r="4.6"/><circle cx="251" cy="378" r="4.6"/><circle cx="268" cy="378" r="4.6"/></g>
  <g fill="#050505"><circle cx="300" cy="378" r="3.6"/><circle cx="315" cy="378" r="3.6"/><circle cx="330" cy="378" r="3.6"/><circle cx="345" cy="378" r="3.6"/><circle cx="360" cy="378" r="3.6"/></g>
  <image href="{NOM}" x="236" y="246" width="128" height="60" filter="url(#brode)"/>
</svg>'''

page = f'''<!doctype html><meta charset="utf-8"><style>
body{{margin:0;background:#ece9e3;font:600 22px/1.2 system-ui,sans-serif;color:#3b3a35}}
.planche{{display:flex;gap:20px;padding:20px 20px 10px}}
figure{{margin:0;text-align:center}} figcaption{{margin-top:-6px;padding-bottom:14px}}
</style><div class="planche"><figure>{DEVANT}<figcaption>Devant</figcaption></figure><figure>{DERRIERE}<figcaption>Derrière</figcaption></figure></div>'''
pathlib.Path(sys.argv[1]).write_text(page, encoding='utf-8')
