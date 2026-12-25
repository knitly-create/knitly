// ============================================================
//  KNITLY — Calcul du total (navigateur). Mêmes règles que le serveur
//  (netlify/functions/create-payment-intent.js) — vérifié par les tests.
//  Montants en centimes.
// ============================================================
(function(g){
  var PRICES = { court: 1990, grand: 2790 };
  var COLORS = ['ember', 'klein', 'aura', 'cognac', 'shadow', 'volt', 'glacial', 'neon_rose'];
  var SHIPPING_FLAT = 499;
  function parse(id){
    var m = String(id).match(/^([a-z_]+)_(court|grand)$/);
    if (!m) return null;
    var color = String(id).slice(0, String(id).length - m[2].length - 1);
    return (PRICES[m[2]] && COLORS.indexOf(color) !== -1) ? { color: color, format: m[2] } : null;
  }
  function knitlyTotals(items, promo, duo){
    var subtotal = 0, units = 0, cheapest = Infinity, distinct = 0, vus = {};
    (Array.isArray(items) ? items.slice(0, 20) : []).forEach(function(it){
      var p = parse(it && it.id);
      var q = Math.max(1, Math.min(20, parseInt(it && it.qty, 10) || 1));
      if (!p) return;
      var u = PRICES[p.format];
      subtotal += u * q; units += q; cheapest = Math.min(cheapest, u);
      if (!vus[it.id]) { vus[it.id] = 1; distinct += 1; } // pochettes différentes
    });
    if (subtotal <= 0) return { subtotal: 0, discount: 0, shipping: 0, amount: 0, isDuo: false };
    var isDuo = duo === true && distinct === 2 && units === 2;
    var code = String(promo || '').toUpperCase().slice(0, 20);
    var discount = 0;
    if (isDuo) discount = Math.round(cheapest * 0.20);
    else if (/^KNITLY5-[2-9A-HJKMNP-Z]{12}$/.test(code) && subtotal >= 1990) discount = 500; // signature vérifiée côté serveur
    var shipping = isDuo ? 0 : SHIPPING_FLAT;
    return { subtotal: subtotal, discount: discount, shipping: shipping, amount: Math.max(50, subtotal - discount + shipping), isDuo: isDuo };
  }
  g.knitlyTotals = knitlyTotals;
  if (typeof module !== 'undefined' && module && module.exports) module.exports = { knitlyTotals: knitlyTotals };
})(typeof window !== 'undefined' ? window : globalThis);
