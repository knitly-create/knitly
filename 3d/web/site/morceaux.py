# -*- coding: utf-8 -*-
"""Redécoupe l'animation validée (3d/web/insertion/anim_*.png) pour le site, sans rien changer aux positions.

    python3 morceaux.py

Le premier morceau ne garde que les 8 premières images : la 3D s'affiche dès qu'il est arrivé (≈ 140 Ko au lieu de
≈ 900 Ko), la suite arrive en arrière-plan. Les résidus (prédiction d'ordre 2 sur toute l'animation) sont recopiés
tels quels : seules les bornes des morceaux changent. Écrit 3d/web/site/animation/{anim_N.png, scene.json} ;
3d/web/insertion/ (données validées, partagées avec le prototype) n'est pas modifié.
"""
import os, json, zlib, struct
import numpy as np
ICI = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(ICI, '..', 'insertion'); OUT = os.path.join(ICI, 'animation')
BORNES = [0, 8, 40, 73, 146, 219, 292]

def lire(path):
    u = open(path, 'rb').read(); p = 8; W = H = 0; idat = b''
    while p < len(u):
        n = struct.unpack('>I', u[p:p + 4])[0]; t = u[p + 4:p + 8]
        if t == b'IHDR': W, H = struct.unpack('>II', u[p + 8:p + 16])
        elif t == b'IDAT': idat += u[p + 8:p + 8 + n]
        elif t == b'IEND': break
        p += 12 + n
    raw = zlib.decompress(idat); L = W * 3
    data = b''.join(raw[y * (L + 1) + 1:(y + 1) * (L + 1)] for y in range(H))
    hl = struct.unpack('<I', data[4:8])[0]; tete = json.loads(data[8:8 + hl]); base = 8 + hl
    b = tete['blocs'][0]
    return np.frombuffer(data[base + b['debut']:base + b['debut'] + b['octets']], np.uint8).reshape(b['forme'])

def png(path, blobs, W=2048):     # même conteneur que exporter_insertion.py
    tete, corps, off = [], b'', 0
    for nom, a in blobs:
        a = np.ascontiguousarray(a); b = a.tobytes(); pad = (-len(b)) % 4
        tete.append(dict(nom=nom, type=a.dtype.str, forme=list(a.shape), debut=off, octets=len(b)))
        corps += b + bytes(pad); off += len(b) + pad
    h = json.dumps(dict(blocs=tete, somme=int(sum(corps) & 0xffffffff)), separators=(',', ':')).encode()
    h += b' ' * ((-len(h)) % 4)
    data = b'KNT1' + struct.pack('<I', len(h)) + h + corps
    n = len(data); H = -(-n // (W * 3)); data += bytes(W * 3 * H - n)
    raw = b''.join(b'\x00' + data[y * W * 3:(y + 1) * W * 3] for y in range(H))
    ck = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    out = b'\x89PNG\r\n\x1a\n' + ck(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0)) + ck(b'IDAT', zlib.compress(raw, 9)) + ck(b'IEND', b'')
    open(path, 'wb').write(out)
    return len(out)

sc = json.load(open(os.path.join(SRC, 'scene.json'), encoding='utf-8')); NV, NF = sc['sommets'], sc['images']
assert BORNES[-1] == NF
Z = []
for m in sc['morceaux']:
    pl = lire(os.path.join(SRC, m['fichier']))                               # (octet, axe, image, sommet)
    Z.append((pl[0].astype(np.uint16) | (pl[1].astype(np.uint16) << 8)).transpose(1, 0, 2))
Z = np.concatenate(Z); assert Z.shape == (NF, 3, NV)
os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT):
    if f.startswith('anim_'): os.remove(os.path.join(OUT, f))
morceaux = []
for c, (a, b) in enumerate(zip(BORNES, BORNES[1:])):
    blk = np.ascontiguousarray(Z[a:b].transpose(1, 0, 2))
    plans = np.stack([blk & 255, blk >> 8]).astype(np.uint8)
    n = png(os.path.join(OUT, f'anim_{c}.png'), [('plans', plans)])
    assert np.array_equal(lire(os.path.join(OUT, f'anim_{c}.png')), plans)   # relu à l'identique
    morceaux.append(dict(fichier=f'anim_{c}.png', debut=a, fin=b, octets=n))
    print(f'anim_{c}.png  images {a}-{b}  {n // 1024} Ko')
sc['morceaux'] = morceaux
json.dump(sc, open(os.path.join(OUT, 'scene.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
