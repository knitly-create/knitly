# Relaxation PBD d'une rangée de côte 2x1, périodique en x (Px) et y (C).
# Réglage retenu (photo à plat : côtes de 6,8 mm, ~6 colonnes endroit) :
#   NW=7 PX=6.6 ZP=0.9 KX=0.01 python3 relax_rib.py 0.32
import numpy as np, sys, os
D = os.path.dirname(os.path.abspath(__file__))
from scipy.spatial import cKDTree
W=1.0; d=float(sys.argv[1]) if len(sys.argv)>1 else 0.30
import os
C=float(os.environ.get("CC","0.80")); NW=int(os.environ.get("NW","7")); Px=float(os.environ.get("PX","2.55")); ZP=float(os.environ.get("ZP","0.55"))  # recul de la côte envers
KNIT=[1]*(NW-1)+[0]   # côte (NW-1) x 1 : larges côtes endroit + 1 colonne envers en creux
def keypoints(j, s, xc, z0):
    zl, zh, zs = 0.24*s, -0.24*s, -0.20*s
    k=[(-0.50,-0.62,zs),(-0.20,-0.50,0),(-0.30,0.15,zl),(-0.38,0.72,0),(-0.20,1.00,zh),(0,1.06,zh),(0.20,1.00,zh),(0.38,0.72,0),(0.30,0.15,zl),(0.20,-0.50,0)]
    return [(xc+a*KS, b*C, z0+c) for a,b,c in k]
KS=float(os.environ.get('KS','1.0')); PG=float(os.environ.get('PG','0.8'))
xs=[j*KS for j in range(NW-1)]+[(NW-2)*KS+PG]; SCX=1.0  # Px = (NW-2)*KS + 2*PG
pts=[]
for j in range(NW):
    pts+=keypoints(j, 1 if KNIT[j] else -1, xs[j]*SCX, 0 if KNIT[j] else -ZP)
P=np.array(pts)
def crspline(P, n, period):
    m=len(P); out=[]
    for i in range(m):
        q=[P[(i+o)%m].copy() for o in (-1,0,1,2)]
        for o,qq in zip((-1,0,1,2),q):
            if i+o<0: qq[0]-=period
            if i+o>=m: qq[0]+=period
        p0,p1,p2,p3=q
        for t in np.linspace(0,1,n,endpoint=False):
            out.append(0.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t**3))
    return np.array(out)
X=crspline(P,12,Px); n=len(X); Z0=X[:,2].copy(); X0=X.copy(); KZ=float(os.environ.get('KZ','0.03')); KX=float(os.environ.get('KX','0.02')); d_final=d
shift=np.array([Px,0,0])
def nxt(X): Y=np.roll(X,-1,axis=0); Y[-1]+=shift; return Y
seg=np.linalg.norm(nxt(X)-X,axis=1); L0=seg.sum()
lrest=np.full(n, L0/n)
offs=[(dx,dy) for dy in (-2,-1,0,1,2) for dx in (-1,0,1)]
smin=int(np.ceil(1.5*d/(L0/n)))
ITERS=int(os.environ.get('ITERS','1500'))
for it in range(ITERS):
    a=min(1,it/600); d=d_final*(0.6+0.4*min(1,it/700)); lr=lrest*(1-float(os.environ.get('SHRINK','0.07'))*a)  # tension progressive
    # longueur
    for _ in range(2):
        Y=nxt(X); v=Y-X; l=np.linalg.norm(v,axis=1,keepdims=True); c=0.5*(1-lr[:,None]/l)*v
        X+=c; X-=np.roll(c,1,axis=0)
    # flexion
    Y=nxt(X); Z=np.roll(X,1,axis=0); Z[0]-=shift
    X+=0.08*(0.5*(Y+Z)-X)
    # collisions
    allp=[];ids=[];sh=[]
    for dx,dy in offs:
        allp.append(X+np.array([dx*Px,dy*C,0])); ids.append(np.arange(n)); sh.append(np.full(n,dx if dy==0 else 99))
    allp=np.concatenate(allp); ids=np.concatenate(ids); sh=np.concatenate(sh)
    t=cKDTree(allp); pairs=t.query_ball_point(X, d*0.999)
    corr=np.zeros_like(X); cnt=np.zeros(n)
    for i,lst in enumerate(pairs):
        for k in lst:
            j=ids[k]; s=sh[k]
            if s!=99:
                sep=abs(i-(j+s*n))
                if sep<smin: continue
            v=X[i]-allp[k]; dist=np.linalg.norm(v)+1e-9
            dlt=0.5*(d-dist)*v/dist
            corr[i]+=dlt; cnt[i]+=1; corr[j]-=dlt; cnt[j]+=1
    m=cnt>0; X[m]+=corr[m]/cnt[m,None]*0.9
    X[:,2]+=KZ*(Z0-X[:,2])
    X[:,0]+=KX*(X0[:,0]-X[:,0]); X[:,1]+=KX*(X0[:,1]-X[:,1])
    if it%300==0 or it==ITERS-1:
        print(it,'pénétrations',int(m.sum()),'long/maille',round(np.linalg.norm(nxt(X)-X,axis=1).sum()/NW,3),flush=True)
SORTIE=os.environ.get('SORTIE','rib61')
np.save(os.path.join(D,SORTIE+'_course.npy'),X)
open(os.path.join(D,SORTIE+'_params.txt'),'w').write(f'{d_final} {C} {Px} {NW}\n')
