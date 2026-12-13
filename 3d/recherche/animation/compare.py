# comparaison chiffrée des méthodes d'animation web sur une vraie simulation de tissu (positions par image)
import numpy as np, zlib, sys, time
P = np.load(sys.argv[1]).astype(np.float64)          # (F, N, 3) en cm
F, N, _ = P.shape
print(f'images {F}, sommets {N}')
mb = lambda b: f'{b / 1e6:.1f} Mo'
ext = P.reshape(-1, 3).max(0) - P.reshape(-1, 3).min(0); print('étendue (cm)', ext.round(2))
# 1) cibles de forme brutes (une par image) : positions + normales, float32 ; Three.js les met dans une texture float32 RGBA
raw = F * N * 6 * 4; gpu_morph = F * N * 2 * 4 * 4
print('morph targets 1/image : fichier float32', mb(raw), '| mémoire GPU Three.js (texture RGBA32F pos+normale)', mb(gpu_morph))
# 2) VAT : positions quantifiées 16 bits dans la boîte englobante + normales octaédriques 8 bits ; compression (zlib ~ gzip/brotli du serveur)
lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
q = np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16)
err_q = np.abs(q / 65535 * (hi - lo) + lo - P).max() * 10
d = np.diff(q.astype(np.int32), axis=0, prepend=0).astype(np.int16)        # delta temporel : se compresse bien mieux
vat_pos = q.nbytes; vat_z = len(zlib.compress(d.tobytes(), 9))
print(f'VAT positions 16 bits : brut {mb(vat_pos)}, compressé (delta + zlib) {mb(vat_z)}, erreur de quantification {err_q:.3f} mm,'
      f' mémoire GPU RGBA16F pos + RG8 normales {mb(F * N * 8 + F * N * 2)}')
# 3) ACP (base de formes) : moyenne + K formes propres ; poids par image -> glTF morph targets standard, K influences actives
X = (P - P.mean(0)).reshape(F, -1)
t = time.time(); U, s, Vt = np.linalg.svd(X, full_matrices=False); print(f'(SVD {time.time() - t:.1f} s)')
for K in (4, 8, 16, 24, 32, 48):
    if K > F: break
    R = (U[:, :K] * s[:K]) @ Vt[:K] - X; e = np.linalg.norm(R.reshape(F, N, 3), axis=2) * 10
    size = (K * N * 3 * 2) * 2 + K * F * 4    # pos + normales en 16 bits, poids float
    print(f'ACP K={K:2d} : erreur moyenne {e.mean():.3f} mm, 99e centile {np.percentile(e, 99):.2f} mm, max {e.max():.2f} mm ; données {mb(size)} (avant gzip)')
# 4) squelette : grappes rigides (borne haute de l'erreur d'un skinning à B os, le mélange LBS adoucit un peu)
rng = np.random.default_rng(0); R0 = P[-1]
def kmeans(X, k, it=20):
    C = X[rng.choice(len(X), k, replace=False)]
    for _ in range(it):
        lab = np.argmin(((X[:, None, :] - C[None]) ** 2).sum(2), 1)
        for j in range(k):
            m = lab == j
            if m.any(): C[j] = X[m].mean(0)
    return lab
for B in (32, 64, 128, 256):
    lab = kmeans(R0, B); err = np.zeros((F, N))
    for j in range(B):
        idx = np.where(lab == j)[0]
        if len(idx) < 3: continue
        A0 = R0[idx]; ca = A0.mean(0)
        for f in range(F):
            A1 = P[f, idx]; cb = A1.mean(0); H = (A0 - ca).T @ (A1 - cb); u, _, vt = np.linalg.svd(H)
            dd = np.sign(np.linalg.det(vt.T @ u.T)); Rm = vt.T @ np.diag([1, 1, dd]) @ u.T
            err[f, idx] = np.linalg.norm((A0 - ca) @ Rm.T + cb - A1, axis=1) * 10
    print(f'os rigides B={B:3d} : erreur moyenne {err.mean():.2f} mm, 99e centile {np.percentile(err, 99):.2f} mm ; données {mb(B * F * 7 * 4)}')
