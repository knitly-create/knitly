# Emballe le GLB web du téléphone dans le conteneur PNG du prototype (insertion/telephone.png), sans Blender :
#   python3 web/telephone_png.py   (même format que exporter_insertion.py : 'KNT1', en-tête JSON, octets dans les pixels)
import os, json, zlib, struct
import numpy as np
D = os.path.dirname(os.path.abspath(__file__))
GLB = os.path.join(D, 'iphone18pro_geom2_bleu.web.glb'); OUT = os.path.join(D, 'insertion', 'telephone.png')

def png(path, blobs, W=2048):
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

png(OUT, [('glb', np.frombuffer(open(GLB, 'rb').read(), np.uint8))])
print(OUT, os.path.getsize(OUT), 'octets')
