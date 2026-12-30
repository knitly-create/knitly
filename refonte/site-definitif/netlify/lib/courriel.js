// ============================================================
//  KNITLY — Gabarit commun des e-mails (commande, expédition, boutique, contact)
// ============================================================
//  Même allure que le site et que l'e-mail de bienvenue : fond gris clair,
//  carte blanche arrondie, police système Apple, encre #1d1d1f, gris #6e6e73,
//  rose action #c8155a, vert #1f8a4c pour les remises et la livraison offerte
//  (comme le récapitulatif du panier). Tableaux et styles en ligne, pour que
//  Gmail, Apple Mail et Outlook affichent la même chose.
// ============================================================

const F = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter','Helvetica Neue',Arial,sans-serif";
const C = { encre: '#1d1d1f', gris: '#6e6e73', carte: '#f5f5f7', action: '#c8155a', ok: '#1f8a4c', trait: '#d2d2d7', erreur: '#b42318' };
const LOGO = 'https://raw.githubusercontent.com/knitly-create/knitly/59dae7c0485b59ade188d51202cb47cde1209f18/refonte/newsletter/logo-knitly-noir-rose.png';
const PRIX = { court: 1990, grand: 2790 };
const COULEURS = { ember: 'Ember', klein: 'Klein', aura: 'Aura', cognac: 'Cognac', shadow: 'Shadow', volt: 'Volt', glacial: 'Glacial', neon_rose: 'Neon Rose' };
const PHOTO = { ember: 'ember', klein: 'klein', aura: 'aura', cognac: 'cognac', shadow: 'shadow', volt: 'jaune', glacial: 'glacial', neon_rose: 'rose' };
const PAYS = { FR: 'France', BE: 'Belgique', CH: 'Suisse', LU: 'Luxembourg', MC: 'Monaco' };

function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function eur(c){ return (c / 100).toFixed(2).replace('.', ',') + '\u00a0€'; }
function site(){
  const u = String(process.env.URL || '').trim();
  return /^https:\/\/[a-z0-9.-]+$/i.test(u) ? u : 'https://knitly.fr';
}
// « neon_rose_courtx1+volt_courtx1 » → [{ color, format, qty }]
function articles(ref){
  return String(ref || '').split('+').map(p => {
    const m = p.match(/^([a-z_]+)_(court|grand)x(\d{1,2})$/);
    return m && COULEURS[m[1]] ? { color: m[1], format: m[2], qty: parseInt(m[3], 10) } : null;
  }).filter(Boolean);
}

// Page complète : logo, titre centré, contenu, pied de page.
function page({ surtitre, titre, intro, corps, pied, resume }){
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Knitly</title></head>
<body style="margin:0;padding:0;background:${C.carte};">
${resume ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.carte};">${esc(resume)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.carte};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:22px;overflow:hidden;font-family:${F};color:${C.encre};">
  <tr><td align="center" style="padding:28px 24px 6px;">
    <a href="${site()}" style="text-decoration:none;color:${C.encre};font-size:22px;font-weight:700;"><img src="${LOGO}" width="96" height="42" alt="Knitly" style="display:block;width:96px;height:auto;border:0;"></a>
  </td></tr>
  <tr><td align="center" style="padding:26px 28px 0;">
    <p style="font-size:15px;line-height:1.4;color:${C.gris};margin:0 0 10px;font-weight:600;">${surtitre}</p>
    <h1 style="font-size:30px;line-height:1.12;letter-spacing:-0.7px;margin:0 0 14px;font-weight:700;color:${C.encre};">${titre}</h1>
    ${intro ? `<p style="font-size:17px;line-height:1.5;letter-spacing:-0.2px;color:${C.encre};margin:0 0 26px;">${intro}</p>` : ''}
  </td></tr>
  <tr><td style="padding:0 16px 34px;">${corps}</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:${F};"><tr>
  <td align="center" style="padding:20px 24px 8px;font-size:12px;line-height:1.6;color:${C.gris};">${pied}</td></tr></table>
</td></tr></table>
</body></html>`;
}
const piedClient = `Knitly · Paris · <a href="https://www.instagram.com/studio_knitly/" style="color:${C.gris};">Instagram @studio_knitly</a><br>Une question sur votre commande ? Répondez simplement à cet e-mail.`;

// Bloc gris arrondi, comme les cartes du site.
function carte(inner, marge){ return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.carte};border-radius:18px;${marge || ''}"><tr><td style="padding:18px 18px;">${inner}</td></tr></table>`; }
function intertitre(t){ return `<p style="font-size:15px;line-height:1.3;font-weight:600;color:${C.encre};margin:26px 4px 10px;">${t}</p>`; }
function texte(t){ return `<p style="font-size:14px;line-height:1.55;color:${C.gris};margin:16px 6px 0;">${t}</p>`; }
function bouton(href, label){
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:26px auto 0;"><tr><td style="background:${C.action};border-radius:999px;">
    <a href="${esc(href)}" style="display:inline-block;padding:15px 30px;color:#ffffff;text-decoration:none;font-size:17px;font-weight:600;letter-spacing:-0.2px;border-radius:999px;">${label}</a></td></tr></table>`;
}

// Une ligne d'article : photo, « La pochette », coloris et longueur, prix.
function ligneArticle(it, avecPrix){
  const nom = `${esc(COULEURS[it.color])} · ${it.format === 'court' ? 'Court, 40\u00a0cm' : 'Long, 80\u00a0cm'}${it.qty > 1 ? ' · ×' + it.qty : ''}`;
  return `<tr>
    <td width="64" style="padding:6px 0;vertical-align:middle;"><img src="${site()}/img/email/pochette-${PHOTO[it.color]}.jpg" width="64" height="64" alt="" style="display:block;width:64px;height:64px;border-radius:12px;border:0;"></td>
    <td style="padding:6px 0 6px 14px;vertical-align:middle;font-size:15px;line-height:1.35;"><strong style="font-weight:600;color:${C.encre};">La pochette</strong><br><span style="color:${C.gris};">${nom}</span></td>
    ${avecPrix ? `<td align="right" style="padding:6px 0 6px 10px;vertical-align:middle;font-size:15px;white-space:nowrap;color:${C.encre};">${eur(PRIX[it.format] * it.qty)}</td>` : ''}
  </tr>`;
}
function listeArticles(items, avecPrix){
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items.map(it => ligneArticle(it, avecPrix)).join('')}</table>`;
}

// Récapitulatif comme sur la page panier : articles, sous-total, remise, livraison, total.
function recapitulatif(items, md, montant){
  const nb = items.reduce((s, it) => s + it.qty, 0);
  const sous = items.reduce((s, it) => s + PRIX[it.format] * it.qty, 0);
  const remise = parseInt(md.discount || '0', 10), envoi = parseInt(md.shipping || '0', 10);
  const nomRemise = md.promo === 'DUO' ? 'Offre duo' : 'Code ' + esc(md.promo);
  const ligne = (g, d, style) => `<tr><td style="padding:5px 0;font-size:15px;color:${C.gris};">${g}</td><td align="right" style="padding:5px 0;font-size:15px;white-space:nowrap;${style || 'color:' + C.encre + ';'}">${d}</td></tr>`;
  return carte(`${listeArticles(items, true)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;">
      ${ligne('Sous-total, ' + nb + (nb > 1 ? ' pochettes' : ' pochette'), eur(sous))}
      ${remise > 0 ? ligne(nomRemise, '−' + eur(remise), 'color:' + C.ok + ';') : ''}
      ${ligne('Livraison suivie', envoi === 0 ? 'Offerte' : eur(envoi), envoi === 0 ? 'color:' + C.ok + ';' : '')}
      <tr><td colspan="2" style="padding:10px 0 0;"><div style="height:1px;background:${C.trait};line-height:1px;font-size:0;">&nbsp;</div></td></tr>
      <tr><td style="padding:12px 0 0;font-size:17px;font-weight:600;color:${C.encre};">Total payé</td><td align="right" style="padding:12px 0 0;font-size:22px;font-weight:700;letter-spacing:-0.4px;white-space:nowrap;color:${C.encre};">${eur(montant)}</td></tr>
    </table>`);
}

function adresse(sh){
  if (!sh || !sh.address) return carte(`<p style="font-size:15px;margin:0;color:${C.erreur};">Adresse de livraison manquante : vérifier dans Stripe.</p>`);
  const a = sh.address;
  return carte(`<p style="font-size:15px;line-height:1.55;margin:0;color:${C.encre};">${esc(sh.name)}<br>${esc(a.line1)}${a.line2 ? '<br>' + esc(a.line2) : ''}<br>${esc(a.postal_code)} ${esc(a.city)}<br>${esc(PAYS[a.country] || a.country)}${sh.phone ? `<br><span style="color:${C.gris};">Tél. ${esc(sh.phone)}</span>` : ''}</p>`);
}

module.exports = { C, F, esc, eur, site, articles, page, piedClient, carte, intertitre, texte, bouton, listeArticles, recapitulatif, adresse, COULEURS };
