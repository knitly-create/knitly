// ============================================================
//  KNITLY — page panier
//  Dépend de : pricing.js, js/boutique.js
// ============================================================
(function () {
  const K = window.KNITLY, $ = (s, p = document) => p.querySelector(s);
  const contenu = $('#contenu'), resume = $('#resume');
  let ouvert = null;          // article dont le panneau « Modifier » est ouvert
  let annonce = '';           // message lu par les lecteurs d'écran après un changement
  let retires = K.nettoyer();
  const e = K.echapper;

  function article(x) {
    const a = K.lireArticle(x.id), c = a.coloris, f = K.FORMATS[a.format];
    const coloris = K.COLORIS.filter((k) => K.dispo(k, a.format));
    const modif = ouvert === x.id ? `
      <div class="modif" id="modif-${x.id}">
        <p>Coloris</p>
        <div class="options" role="group" aria-label="Coloris">${coloris.map((k) => `<button type="button" class="rond" data-remplacer="${K.idArticle(k.id, a.format)}" aria-pressed="${k.id === c.id}" aria-label="${e(k.nom)}" style="--c:${k.hex}"></button>`).join('')}</div>
        <p>Longueur</p>
        <div class="options" role="group" aria-label="Longueur">${Object.entries(K.FORMATS).map(([fk, fv]) => {
          const ok = K.dispo(c, fk);
          return `<button type="button" class="seg" data-remplacer="${K.idArticle(c.id, fk)}" aria-pressed="${fk === a.format}" ${ok ? '' : 'disabled'}>${fv.mot}, ${fv.nom}<span>${K.euros(fv.prix)}${ok ? '' : ' · en commande'}</span></button>`;
        }).join('')}</div>
        <button type="button" class="lien" data-fermer>Terminé</button>
      </div>` : '';
    return `
      <li class="article" data-id="${x.id}">
        <img class="vignette" src="img/vignette-${K.fichier(c)}.webp" width="640" height="480" alt="La pochette Knitly ${e(c.nom)}">
        <div>
          <div class="nom"><h2>La pochette</h2><span class="ligne-prix">${K.euros(a.prix * x.qty)}</span></div>
          <p class="detail" style="--c:${c.hex}"><i aria-hidden="true"></i>${e(c.nom)} · ${f.mot}, ${f.nom}${x.qty > 1 ? ' · ' + K.euros(a.prix) + ' l\'unité' : ''}</p>
          <div class="bas">
            <div class="qte" role="group" aria-label="Quantité, ${e(c.nom)} ${f.nom}">
              <button type="button" data-moins aria-label="Retirer une pochette" ${x.qty <= 1 ? 'disabled' : ''}>−</button>
              <output aria-live="polite">${x.qty}</output>
              <button type="button" data-plus aria-label="Ajouter une pochette" ${x.qty >= a.stock ? 'disabled' : ''}>+</button>
            </div>
            <div class="actions-art">
              <button type="button" class="lien" data-modifier aria-expanded="${ouvert === x.id}" aria-controls="modif-${x.id}">Modifier</button>
              <button type="button" class="lien" data-retirer>Retirer</button>
            </div>
            ${x.qty >= a.stock ? `<p class="max">${a.stock > 1 ? 'Les ' + a.stock + ' pièces disponibles sont dans votre panier.' : 'La dernière pièce disponible est dans votre panier.'}</p>` : ''}
          </div>
        </div>
        ${modif}
      </li>`;
  }

  function suggestion(l, t) {
    const p = K.codePartenaire();
    if (t.partenaire && p) return '<div class="suggestion"><span class="duo-ronds" aria-hidden="true">' + l.map((x) => `<i style="--c:${K.lireArticle(x.id).coloris.hex}"></i>`).join('') + '</span><p><strong>Code ' + e(K.code()) + ' appliqué :</strong> −' + K.montantRond(p.remise) + ' sur chaque pochette et livraison offerte, jusqu\'au ' + K.finPartenaire(p) + '.</p></div>';
    if (t.duo) return '<div class="suggestion"><span class="duo-ronds" aria-hidden="true">' + l.map((x) => `<i style="--c:${K.lireArticle(x.id).coloris.hex}"></i>`).join('') + '</span><p><strong>Offre duo appliquée :</strong> −20 % sur la moins chère et livraison offerte.</p></div>';
    if (l.length === 1 && l[0].qty === 1) {
      const a = K.lireArticle(l[0].id);
      const autre = K.COLORIS.find((k) => k.id !== a.coloris.id && K.libre(k));
      if (!autre) return '';
      return `<div class="suggestion"><span class="duo-ronds" aria-hidden="true"><i style="--c:${a.coloris.hex}"></i><i style="--c:${autre.hex}"></i></span><p>Ajoutez une deuxième pochette, différente : <strong>−20 % sur la moins chère et livraison offerte.</strong> <a class="lien" href="index.html#acheter">Choisir la deuxième</a></p></div>`;
    }
    return '';
  }

  function recap(t) {
    const code = K.code();
    const lignesRecap = [
      ['Sous-total, ' + t.unites + ' pochette' + (t.unites > 1 ? 's' : ''), K.euros(t.subtotal), ''],
      t.duo ? ['Offre duo, −20 % sur la moins chère', '−' + K.euros(t.discount), 'remise'] : null,
      !t.duo && t.discount ? [t.partenaire ? 'Code ' + e(code) : 'Code promo', '−' + K.euros(t.discount), 'remise'] : null,
      ['Livraison suivie, 5 à 6 jours ouvrés', t.shipping ? K.euros(t.shipping) : 'Offerte', t.shipping ? '' : 'remise'],
    ].filter(Boolean);
    const inscription = !code && !K.inscrit() ? `
      <div class="inscription" id="bloc-inscription">
        Pas encore de code ? Inscrivez-vous : <strong>5 € offerts</strong> sur votre première commande, code envoyé par e-mail.
        <form id="form-inscription" novalidate>
          <label class="vh" for="email-inscription">Votre e-mail</label>
          <input id="email-inscription" type="email" placeholder="Votre e-mail" autocomplete="email" required>
          <span class="piege" aria-hidden="true"><input type="text" id="piege-inscription" tabindex="-1" autocomplete="off"></span>
          <button class="bouton clair" type="submit">Recevoir mon code</button>
        </form>
        <p class="petit" style="margin:8px 0 0">Désinscription en un clic. <a href="confidentialite.html">Confidentialité</a></p>
        <p class="message" id="msg-inscription" aria-live="polite"></p>
      </div>` : '';
    return `
      <aside class="recap" aria-labelledby="t-recap">
        <h2 id="t-recap">Récapitulatif</h2>
        <dl>${lignesRecap.map(([a, b, cl]) => `<dt>${a}</dt><dd class="${cl}">${b}</dd>`).join('')}</dl>
        <div class="code" id="bloc-code">
          <p class="code-titre" aria-hidden="true">Code promo</p>
          <div class="applique" id="code-applique" ${code ? '' : 'hidden'}>
            <span>${code ? '<strong>' + e(code) + '</strong> · ' + K.effetCode(t) + (t.duo ? '' : ', vérifié au paiement') : ''}</span>
            <button type="button" class="lien" id="retirer-code">Retirer</button>
          </div>
          <form id="form-code" novalidate ${code ? 'hidden' : ''}>
            <label class="vh" for="champ-code">Code promo</label>
            <input id="champ-code" placeholder="Votre code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24">
            <button class="bouton" type="submit">Appliquer</button>
          </form>
          <p class="message" id="msg-code" aria-live="polite"></p>
        </div>
        <div class="total"><span>Total</span><b id="total">${K.euros(t.amount)}</b></div>
        <p class="tva">TVA non applicable, article 293 B du CGI. Livraison en France, Belgique, Suisse, Luxembourg et Monaco.</p>
        <a class="bouton plein" id="commander" href="commande.html">Passer commande</a>
        ${inscription}
        <ul class="confiance">
          <li>Paiement sécurisé par Stripe : carte bancaire, Apple Pay, Google Pay.</li>
          <li>Expédiée depuis la France, numéro de suivi par e-mail.</li>
          <li>Retours acceptés sous 14 jours.</li>
        </ul>
      </aside>`;
  }

  function rendre() {
    const l = K.lignes(), t = K.totaux(l);
    const nb = t.unites;
    resume.textContent = (annonce ? annonce + ' ' : '') + (nb ? nb + ' pochette' + (nb > 1 ? 's' : '') + ', ' + K.euros(t.amount) + ' livraison comprise.' : '');
    annonce = '';
    const msgRetires = retires.length ? `<p class="retires" role="status">${retires.length > 1 ? 'Ces articles ne sont plus disponibles et ont été retirés' : 'Cet article n\'est plus disponible et a été retiré'} : ${retires.map(e).join(', ')}.</p>` : '';
    if (!l.length) {
      // Ce qui peut être commandé tout de suite, lu dans le stock (jamais un article en commande).
      const dispos = [];
      K.COLORIS.forEach((c) => Object.keys(K.FORMATS).forEach((f) => { if (K.dispo(c, f)) dispos.push({ c, f }); }));
      const ligneDispo = ({ c, f }) => {
        const F = K.FORMATS[f], id = K.idArticle(c.id, f);
        return `
            <li class="article">
              <img class="vignette" src="img/vignette-${K.fichier(c)}.webp" width="640" height="480" loading="lazy" alt="La pochette Knitly ${e(c.nom)}">
              <div>
                <div class="nom"><h3>${e(c.nom)}</h3><span class="ligne-prix">${K.euros(F.prix)}</span></div>
                <p class="detail" style="--c:${c.hex}"><i aria-hidden="true"></i>${F.mot}, ${F.nom} · en stock</p>
                <div class="bas"><button type="button" class="bouton" data-ajouter="${id}" aria-label="Ajouter au panier : ${e(c.nom)}, ${F.nom}">Ajouter au panier</button></div>
              </div>
            </li>`;
      };
      contenu.innerHTML = msgRetires + `
        <div class="vide">
          <img src="img/pochette-rose.webp" width="1080" height="1350" alt="La pochette Knitly Neon Rose, un téléphone glissé dans sa fente">
          <div>
            <h2 style="font-size:clamp(34px,4vw,52px);margin-bottom:14px">Votre panier est vide.</h2>
            <p>Une bande de maille en double épaisseur, une fente au milieu : le téléphone glisse à l'intérieur.</p>
            ${dispos.length ? `<h3 class="vide-titre">Disponibles maintenant</h3>
            <ul class="articles vide-liste">${dispos.map(ligneDispo).join('')}</ul>` : ''}
            ${dispos.length > 1 ? `<div class="suggestion"><span class="duo-ronds" aria-hidden="true">${dispos.slice(0, 2).map((x) => `<i style="--c:${x.c.hex}"></i>`).join('')}</span><p>Deux pochettes différentes : <strong>−20 % sur la moins chère et livraison offerte.</strong></p></div>` : ''}
            <p class="vide-suite"><a class="${dispos.length ? 'lien' : 'bouton'}" href="index.html#coloris">Voir tous les coloris et les deux longueurs</a></p>
            <ul class="confiance">
              <li>Livraison suivie depuis la France, 5 à 6 jours ouvrés : 4,99 €, offerte avec l'offre Duo.</li>
              <li>Retours acceptés sous 14 jours.</li>
              <li>Paiement sécurisé par Stripe.</li>
            </ul>
          </div>
        </div>`;
      // l'observateur du récapitulatif disparu se déclencherait encore et réafficherait la barre
      if (io) { io.disconnect(); io = null; }
      $('#collant').classList.add('cache');
      return;
    }
    contenu.innerHTML = `<div class="panier-grille"><div>${msgRetires}<ul class="articles">${l.map(article).join('')}</ul>${suggestion(l, t)}</div>${recap(t)}</div>`;
    $('#collant-total').textContent = K.euros(t.amount);
    $('#collant-detail').textContent = nb + ' pochette' + (nb > 1 ? 's' : '') + ', livraison ' + (t.shipping ? 'comprise' : 'offerte');
    observer();
  }

  // ---- interactions
  contenu.addEventListener('click', (ev) => {
    const li = ev.target.closest('.article'), id = li && li.dataset.id;
    const b = ev.target.closest('button'); if (!b) return;
    if (id && b.hasAttribute('data-plus')) { K.changerQuantite(id, K.quantite(id) + 1); annonce = 'Quantité augmentée.'; garderFocus(id, '[data-plus]'); }
    else if (id && b.hasAttribute('data-moins')) { K.changerQuantite(id, K.quantite(id) - 1); annonce = 'Quantité diminuée.'; garderFocus(id, '[data-moins]'); }
    else if (id && b.hasAttribute('data-retirer')) { K.retirer(id); retires = []; annonce = 'Article retiré.'; rendre(); const s = $('.article [data-modifier]') || $('#contenu a'); if (s) s.focus(); }
    else if (id && b.hasAttribute('data-modifier')) { ouvert = ouvert === id ? null : id; rendre(); const p = $(`#modif-${id} button`); if (p) p.focus(); else garderFocus(id, '[data-modifier]'); }
    else if (id && b.hasAttribute('data-fermer')) { ouvert = null; rendre(); garderFocus(id, '[data-modifier]'); }
    else if (id && b.dataset.remplacer && b.dataset.remplacer !== id) {
      const neuf = b.dataset.remplacer;
      if (K.remplacer(id, neuf)) { ouvert = neuf; annonce = 'Article modifié.'; rendre(); const n = $(`#modif-${neuf} [data-remplacer="${neuf}"]`); if (n) n.focus(); }
    }
    else if (b.dataset.ajouter) {
      const r = K.ajouter(b.dataset.ajouter);
      annonce = r.ok ? 'Pochette ajoutée au panier.' : 'Cette pochette n\'est plus disponible.';
      rendre(); const c = $('#commander') || $('#contenu a'); if (c) c.focus({ preventScroll: true });
    }
    else if (b.id === 'retirer-code') { K.poserCode(''); rendre(); const c = $('#champ-code'); if (c) c.focus(); }
  });
  function garderFocus(id, sel) { rendre(); const n = $(`.article[data-id="${id}"] ${sel}`); if (n && !n.disabled) n.focus(); else { const o = $(`.article[data-id="${id}"] .qte button:not(:disabled)`); if (o) o.focus(); } }

  contenu.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (ev.target.id === 'form-code') {
      const champ = $('#champ-code'), msg = $('#msg-code');
      const v = champ.value.trim().toUpperCase().replace(/\s+/g, '');
      msg.className = 'message err';
      if (!v) { msg.textContent = 'Saisissez votre code.'; champ.focus(); return; }
      const p = K.partenaire(v);
      if (p && p.expire) { msg.textContent = 'Ce code n\'est plus valable : l\'offre s\'est terminée le ' + K.finPartenaire(p) + '.'; champ.focus(); return; }
      if (p) {
        K.poserCode(v); annonce = 'Code ajouté.'; rendre();
        const m = $('#msg-code'); m.className = 'message ok';
        m.textContent = 'Code ajouté : −' + K.montantRond(p.remise) + ' sur chaque pochette et livraison offerte, jusqu\'au ' + K.finPartenaire(p) + '. Une seule utilisation par personne, vérifiée au paiement.';
        return;
      }
      if (v === 'KNITLY5') { msg.textContent = 'Saisissez le code personnel reçu par e-mail : il commence par KNITLY5- et compte 12 caractères de plus.'; champ.focus(); return; }
      if (!K.CODE_RE.test(v)) { msg.textContent = /^KNITLY5/.test(v) ? 'Ce code n\'a pas le bon format. Vérifiez-le dans l\'e-mail de bienvenue (KNITLY5- suivi de 12 caractères).' : 'Ce code n\'est pas reconnu. Vérifiez qu\'il est bien écrit.'; champ.focus(); return; }
      K.poserCode(v); annonce = 'Code ajouté.'; rendre();
      const m = $('#msg-code');
      if (K.estDuo()) { m.className = 'message info'; m.textContent = 'Code non appliqué : il ne se cumule pas avec l\'offre duo, déjà plus avantageuse ici. Il n\'est valable que sur une première commande.'; }
      else { m.className = 'message ok'; m.textContent = 'Code ajouté : −5 €. Il est vérifié au moment du paiement.'; }
    }
    if (ev.target.id === 'form-inscription') {
      const champ = $('#email-inscription'), msg = $('#msg-inscription'), bt = ev.target.querySelector('button');
      bt.disabled = true; bt.textContent = 'Envoi…';
      const r = await K.inscrire(champ.value, $('#piege-inscription').value, 'panier');
      bt.disabled = false; bt.textContent = 'Recevoir mon code';
      msg.className = 'message ' + (r.ok ? 'ok' : 'err'); msg.textContent = r.message;
      if (r.ok) { ev.target.hidden = true; const c = $('#champ-code'); if (c) c.focus({ preventScroll: true }); }
      else champ.focus();
    }
  });

  // ---- barre collante (téléphone) : visible tant que le récapitulatif n'est pas à l'écran
  let io = null;
  function observer() {
    if (io) io.disconnect();
    const cible = $('.recap'); if (!cible || !('IntersectionObserver' in window)) return;
    io = new IntersectionObserver((es) => { for (const en of es) $('#collant').classList.toggle('cache', en.isIntersecting || en.boundingClientRect.top < 0); }, { threshold: 0 });
    io.observe(cible);
  }

  window.addEventListener('knitly:panier', () => { if (!document.activeElement || !contenu.contains(document.activeElement)) rendre(); });
  window.addEventListener('pageshow', (ev) => { if (ev.persisted) { retires = K.nettoyer(); rendre(); } });
  // stock en direct arrivé après l'affichage : articles épuisés retirés, suggestions à jour
  window.addEventListener('knitly:stock', (ev) => { const r = (ev.detail && ev.detail.retires) || []; if (r.length) retires = r; rendre(); });
  rendre();
})();
