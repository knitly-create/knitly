// ============================================================
//  KNITLY — Calcul du total (navigateur). Mêmes règles que le serveur
//  (netlify/functions/create-payment-intent.js) — vérifié par les tests.
//  Montants en centimes.
//  Codes partenaires : seule une empreinte du code est écrite ici (le dépôt est
//  public) ; le serveur vérifie le code exact, sa date de fin et l'usage unique.
// ============================================================
(function(g){
  var PRICES = { court: 1990, grand: 2790 };
  var COLORS = ['ember', 'klein', 'aura', 'cognac', 'shadow', 'volt', 'glacial', 'neon_rose'];
  var SHIPPING_FLAT = 499;
  // h : empreinte du code ; remise : par pochette, en centimes ; fin : date et heure de fin (UTC)
  var CODES_STUDIO = [
    { h: '45564d1d', remise: 800, fin: '2027-02-15T23:00:00Z' },   // studio partenaire, jusqu'au 15/02/2027 inclus (heure de Paris)
  ];
  function empreinte(code){
    var s = 'knitly-studio:' + code, h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  // Code partenaire : { remise, fin, expire } ou null
  function codeStudio(promo, maintenant){
    var code = String(promo || '').toUpperCase().slice(0, 20);
    if (!/^[A-Z0-9]{4,20}$/.test(code)) return null;
    var h = empreinte(code);
    for (var i = 0; i < CODES_STUDIO.length; i++){
      var c = CODES_STUDIO[i];
      if (c.h === h) return { remise: c.remise, fin: c.fin, expire: (maintenant == null ? Date.now() : maintenant) >= Date.parse(c.fin) };
    }
    return null;
  }
  function parse(id){
    var m = String(id).match(/^([a-z_]+)_(court|grand)$/);
    if (!m) return null;
    var color = String(id).slice(0, String(id).length - m[2].length - 1);
    return (PRICES[m[2]] && COLORS.indexOf(color) !== -1) ? { color: color, format: m[2] } : null;
  }
  function knitlyTotals(items, promo, duo, maintenant){
    var subtotal = 0, units = 0, cheapest = Infinity, distinct = 0, vus = {};
    (Array.isArray(items) ? items.slice(0, 20) : []).forEach(function(it){
      var p = parse(it && it.id);
      var q = Math.max(1, Math.min(20, parseInt(it && it.qty, 10) || 1));
      if (!p) return;
      var u = PRICES[p.format];
      subtotal += u * q; units += q; cheapest = Math.min(cheapest, u);
      if (!vus[it.id]) { vus[it.id] = 1; distinct += 1; } // pochettes différentes
    });
    if (subtotal <= 0) return { subtotal: 0, discount: 0, shipping: 0, amount: 0, isDuo: false, studio: false };
    var code = String(promo || '').toUpperCase().slice(0, 20);
    // Code partenaire valide : il passe avant le duo (plus avantageux) ; jamais cumulé.
    var st = codeStudio(code, maintenant);
    var studio = !!(st && !st.expire);
    var isDuo = !studio && duo === true && distinct === 2 && units === 2;
    var discount = 0;
    if (studio) discount = st.remise * units;   // usage unique vérifié côté serveur
    else if (isDuo) discount = Math.round(cheapest * 0.20);
    else if (/^KNITLY5-[2-9A-HJKMNP-Z]{12}$/.test(code) && subtotal >= 1990) discount = 500; // signature vérifiée côté serveur
    var shipping = (isDuo || studio) ? 0 : SHIPPING_FLAT;
    return { subtotal: subtotal, discount: discount, shipping: shipping, amount: Math.max(50, subtotal - discount + shipping), isDuo: isDuo, studio: studio };
  }
  g.knitlyTotals = knitlyTotals;
  g.knitlyCodeStudio = codeStudio;
  if (typeof module !== 'undefined' && module && module.exports) module.exports = { knitlyTotals: knitlyTotals, knitlyCodeStudio: codeStudio, empreinteCode: empreinte, CODES_STUDIO: CODES_STUDIO };
})(typeof window !== 'undefined' ? window : globalThis);
