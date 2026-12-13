// capture headless (Chromium logiciel) : sert le dossier 3d/ ; usage : node capture.cjs 'recherche/animation/banc_anim.html?m=vat&f=0.57' sortie.png
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const p = await b.newPage({viewport:{width:+(process.env.VW||640),height:+(process.env.VH||400)}});
  const srv = require('http').createServer((q,s)=>{const f=require('path').join(__dirname, '..', '..', decodeURIComponent(q.url.split('?')[0])); try{const d=require('fs').readFileSync(f); s.writeHead(200,{'Content-Type': f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'application/octet-stream'}); s.end(d);}catch(e){s.writeHead(404);s.end();}}).listen(8765);
  p.on('console', m=>console.log('console:', m.text()));
  await p.goto('http://localhost:8765/' + (process.argv[2]||'test.html'));
  await p.waitForFunction(()=>window.RESULT, null, {timeout:120000});
  console.log(JSON.stringify(await p.evaluate(()=>window.RESULT)));
  await p.screenshot({path: process.argv[3]||'test.png'}); await b.close(); srv.close();
})();
