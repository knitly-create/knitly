const { chromium } = require('playwright'); const fs=require('fs');
const jobs = [
 ['logo-knitly-noir-rose',3000],['logo-knitly-creme-rose',3000],['logo-knitly-noir',3000],['logo-knitly-blanc',3000],
 ['monogramme-noir-rose',1600],['monogramme-creme-rose',1600],
 ['sticker-creme',2000],['sticker-rose',2000],['sticker-noir',2000],
 ['profil-creme',1080],['profil-noir',1080],['motif-maille-rose',2400],['motif-maille-creme',2400]];
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:3200,height:3200}});
for(const [n,w] of jobs){const svg=fs.readFileSync(n+'.svg','utf8').replace('<svg ',`<svg width="${w}" `).replace(/ height="[0-9.]+"(?=[^>]*viewBox)/,'');
await p.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
const el=await p.$('svg'); await el.screenshot({path:n+'.png',omitBackground:true});}
await b.close();})();
