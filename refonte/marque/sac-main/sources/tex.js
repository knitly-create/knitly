// Texture de la face avant du sac (200 x 250 mm -> 2000 x 2500 px), logo officiel centré, fond transparent
const { chromium } = require('playwright'); const fs = require('fs');
const L = '/home/user/knitly/refonte/marque/logo-2026/';
const jobs = [['logo-knitly-creme-rose', 'tex_noir.png'], ['logo-knitly-noir', 'tex_rose.png'], ['logo-knitly-noir-rose', 'tex_blanc.png']];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 2000, height: 2500 } });
  for (const [n, out] of jobs) {
    const svg = fs.readFileSync(L + n + '.svg', 'utf8');
    const uri = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
    await p.setContent(`<html><body style="margin:0;background:transparent"><div id="f" style="position:relative;width:2000px;height:2500px">
      <img src="${uri}" style="position:absolute;left:50%;top:44%;width:1220px;transform:translate(-50%,-50%)"></div></body></html>`);
    await p.waitForTimeout(200);
    await (await p.$('#f')).screenshot({ path: out, omitBackground: true });
  }
  await b.close();
})();
