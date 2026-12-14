import { unzlibSync } from 'fflate';
// Chargement des données de l'insertion validée (exporter_insertion.py).
// Les .png sont de vrais PNG qui transportent des octets : on les décode ici (inflate), sans canevas,
// pour restituer les octets exactement (pas de gestion des couleurs, pas de limite de taille de canevas).

export async function telecharger(url, surOctets) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  if (!r.body || !r.body.getReader) { const b = new Uint8Array(await r.arrayBuffer()); surOctets(b.length); return b; }
  const lecteur = r.body.getReader(), parts = []; let n = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    parts.push(value); n += value.length; surOctets(value.length);
  }
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// DecompressionStream (natif, rapide) : Chrome 80, Firefox 113, Safari 16.4 ; avant, fflate (inclus dans app.js, ~8 Ko)
async function inflate(z) {
  if (typeof DecompressionStream === 'undefined') return unzlibSync(z);
  const flux = new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(flux).arrayBuffer());
}

const TYPES = { '|u1': Uint8Array, '<u2': Uint16Array, '<f4': Float32Array, '<i4': Int32Array, '<u4': Uint32Array };

export async function conteneur(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 8, W = 0, H = 0; const idat = [];
  while (p < u8.length) {
    const len = dv.getUint32(p), t = String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]);
    if (t === 'IHDR') { W = dv.getUint32(p + 8); H = dv.getUint32(p + 12); }
    else if (t === 'IDAT') idat.push(u8.subarray(p + 8, p + 8 + len));
    else if (t === 'IEND') break;
    p += 12 + len;
  }
  let z = idat[0];
  if (idat.length > 1) { z = new Uint8Array(idat.reduce((s, a) => s + a.length, 0)); let o = 0; for (const a of idat) { z.set(a, o); o += a.length; } }
  const brut = await inflate(z), ligne = W * 3, data = new Uint8Array(ligne * H);
  for (let y = 0; y < H; y++) {
    const d = y * (ligne + 1);
    if (brut[d] !== 0) throw new Error('filtre PNG inattendu');
    data.set(brut.subarray(d + 1, d + 1 + ligne), y * ligne);
  }
  if (String.fromCharCode(data[0], data[1], data[2], data[3]) !== 'KNT1') throw new Error('conteneur inconnu');
  const hl = data[4] | (data[5] << 8) | (data[6] << 16) | (data[7] << 24);
  const tete = JSON.parse(new TextDecoder().decode(data.subarray(8, 8 + hl)));
  const base = 8 + hl, out = {}; let somme = 0;
  for (const b of tete.blocs) {
    const a = base + b.debut, octets = data.slice(a, a + b.octets);
    for (let i = 0; i < octets.length; i++) somme = (somme + octets[i]) >>> 0;
    const T = TYPES[b.type]; if (!T) throw new Error('type ' + b.type);
    out[b.nom] = new T(octets.buffer, 0, b.octets / T.BYTES_PER_ELEMENT);
    out[b.nom].forme = b.forme;
  }
  if (somme !== (tete.somme >>> 0)) throw new Error('somme de contrôle fausse');
  return out;
}

// positions : résidus d'une prédiction d'ordre 2 (zigzag, 16 bits), en plans d'octets (bas puis hauts), par morceau d'images
export function decoderMorceau(Q, plans, a, b, NV) {
  const nfc = b - a, plan = 3 * nfc * NV, pas = NV * 3;
  for (let f = a; f < b; f++) {
    const fl = f - a;
    for (let ax = 0; ax < 3; ax++) {
      const base = (ax * nfc + fl) * NV;
      for (let v = 0; v < NV; v++) {
        const zz = plans[base + v] | (plans[plan + base + v] << 8);
        const r = (zz >>> 1) ^ -(zz & 1);
        const i = (f * NV + v) * 3 + ax;
        const pred = f === 0 ? 0 : f === 1 ? Q[i - pas] : 2 * Q[i - pas] - Q[i - 2 * pas];
        Q[i] = r + pred;
      }
    }
  }
}
