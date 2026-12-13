# prépare les 3 variantes web à partir de frames.npy + topologie : VAT (RGBA16UI : xyz quantifiés + normale octaédrique),
# morph targets (1 par image, float32 positions + normales), base ACP (K formes, morph targets relatifs + poids)
import numpy as np, json, sys, zlib, os
S = os.environ.get('ANIM_DIR', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'donnees')); Wd = S + '/web'
P = np.load(sys.argv[2] if len(sys.argv) > 2 else S + '/frames.npy').astype(np.float64); F, N, _ = P.shape
tri = np.fromfile(Wd + '/tri.bin', np.uint32).reshape(-1, 3)
def normals(X):
    n = np.zeros_like(X); a, b, c = X[tri[:, 0]], X[tri[:, 1]], X[tri[:, 2]]; fn = np.cross(b - a, c - a)
    for k in range(3): np.add.at(n, tri[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
NR = np.stack([normals(P[f]) for f in range(F)])
# repère Blender (x, y, z) cm -> Three.js (x, z, -y) m
def conv(X): return np.stack([X[..., 0], X[..., 2], -X[..., 1]], -1) * 0.01
P3, N3 = conv(P), np.stack([NR[..., 0], NR[..., 2], -NR[..., 1]], -1)
lo, hi = P3.reshape(-1, 3).min(0), P3.reshape(-1, 3).max(0)
# VAT v2 : 64 bits par sommet et par image = position 3 x 14 bits + normale octaédrique 11 + 11 bits (v1 : 16 + 8/8 -> grain visible)
q = np.round((P3 - lo) / (hi - lo) * 16383).astype(np.uint64)
def oct_enc(n, b=11):
    n = n / np.abs(n).sum(-1, keepdims=True); x, y = n[..., 0], n[..., 1]; neg = n[..., 2] < 0
    x2 = np.where(neg, (1 - np.abs(y)) * np.sign(x + 1e-20), x); y2 = np.where(neg, (1 - np.abs(x)) * np.sign(y + 1e-20), y)
    m = (1 << b) - 1
    return np.round((x2 * 0.5 + 0.5) * m).astype(np.uint64), np.round((y2 * 0.5 + 0.5) * m).astype(np.uint64)
ox, oy = oct_enc(N3)
v = q[..., 0] | (q[..., 1] << np.uint64(14)) | (q[..., 2] << np.uint64(28)) | (ox << np.uint64(42)) | (oy << np.uint64(53))
TW = 2048; RPF = -(-N // TW)
tex = np.zeros((F, RPF * TW, 4), np.uint16)
for c in range(4): tex[:, :N, c] = ((v >> np.uint64(16 * c)) & np.uint64(0xFFFF)).astype(np.uint16)
# contrôle : décodage et erreurs
def oct_dec(a, b, bits=11):
    m = (1 << bits) - 1; e = np.stack([a / m * 2 - 1, b / m * 2 - 1], -1); z = 1 - np.abs(e).sum(-1)
    neg = z < 0; ex = np.where(neg, (1 - np.abs(e[..., 1])) * np.sign(e[..., 0] + 1e-20), e[..., 0]); ey = np.where(neg, (1 - np.abs(e[..., 0])) * np.sign(e[..., 1] + 1e-20), e[..., 1])
    n = np.stack([ex, ey, z], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
Pd = lo + q.astype(np.float64) / 16383 * (hi - lo); Nd = oct_dec(ox.astype(np.float64), oy.astype(np.float64))
err_mm = np.linalg.norm(Pd - P3, axis=-1).max() * 1000; ang = np.degrees(np.arccos(np.clip((Nd * N3).sum(-1), -1, 1)))
print('controle VAT v2 : erreur position max %.4f mm, normale max %.3f deg (moy %.3f)' % (err_mm, ang.max(), ang.mean()))
tex.reshape(F * RPF, TW, 4).tofile(Wd + '/vat.bin')
# morph targets bruts : positions + normales float32 pour chaque image
P3.astype(np.float32).tofile(Wd + '/morph_pos.bin'); N3.astype(np.float32).tofile(Wd + '/morph_nrm.bin')
# ACP
K = int(sys.argv[1]) if len(sys.argv) > 1 else 16
M = P3.mean(0); X = (P3 - M).reshape(F, -1); U, s, Vt = np.linalg.svd(X, full_matrices=False)
B = Vt[:K].reshape(K, N, 3); Wt = U[:, :K] * s[:K]
MN = N3.mean(0); XN = (N3 - MN).reshape(F, -1); BN = (XN.T @ np.linalg.pinv(Wt).T).T.reshape(K, N, 3)   # normales sur les mêmes poids
M.astype(np.float32).tofile(Wd + '/pca_mean.bin'); MN.astype(np.float32).tofile(Wd + '/pca_mean_n.bin')
B.astype(np.float32).tofile(Wd + '/pca_basis.bin'); BN.astype(np.float32).tofile(Wd + '/pca_basis_n.bin'); Wt.astype(np.float32).tofile(Wd + '/pca_w.bin')
# position initiale (image 0) pour la géométrie de base
P3[0].astype(np.float32).tofile(Wd + '/pos0.bin'); N3[0].astype(np.float32).tofile(Wd + '/nrm0.bin')
gz = lambda f: len(zlib.compress(open(Wd + '/' + f, 'rb').read(), 6))
info = dict(F=F, N=N, TW=TW, RPF=RPF, lo=lo.tolist(), hi=hi.tolist(), K=K,
            octets=dict(vat=tex.nbytes, vat_gzip=gz('vat.bin'), morph=P3.astype(np.float32).nbytes * 2,
                        morph_gzip=gz('morph_pos.bin') + gz('morph_nrm.bin'), pca=(B.size + BN.size) * 4 + Wt.size * 4,
                        pca_gzip=gz('pca_basis.bin') + gz('pca_basis_n.bin')))
json.dump(info, open(Wd + '/info.json', 'w')); print(json.dumps(info))
