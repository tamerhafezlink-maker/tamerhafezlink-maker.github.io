const {JSDOM,VirtualConsole}=require('/tmp/jsd/node_modules/jsdom');
const BASE='http://127.0.0.1:8080';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let pass=0,fail=0;const ok=(n,c,x)=>{c?(pass++,console.log('  PASS  '+n)):(fail++,console.log('  FAIL  '+n+(x!==undefined?' -> '+x:'')));};
const get=async f=>{const r=await fetch(BASE+f);const b=Buffer.from(await r.arrayBuffer());return {status:r.status,type:r.headers.get('content-type'),bytes:b.length,text:new TextDecoder('utf-8').decode(b)};};
(async()=>{
  for(const f of ['/','/borgy.html','/sw.js','/manifest.webmanifest','/icon-192.png','/icon-512.png','/_headers']){
    const r=await get(f); ok('GET '+f+' → 200', r.status===200, r.status);
    if(f==='/'||f==='/borgy.html') console.log('       content-type:',r.type,'| bytes:',r.bytes);
  }
  const sw=(await get('/sw.js')).text;
  ok('sw CACHE = rh-borgy-v16.14.54', sw.includes("rh-borgy-v16.14.54"));
  const idxR=await get('/index.html'), bgyR=await get('/borgy.html'), idx=idxR.text;
  ok('index.html فيه v16.14.54', idx.includes("RH.BUILD = 'v16.14.54'"));
  ok('borgy.html مطابق لـ index.html (بايت ببايت)', idx===bgyR.text && idxR.bytes===bgyR.bytes, idxR.bytes+' vs '+bgyR.bytes);
  ok('حجم الصفحة 1,196,762 بايت', idxR.bytes===1196762, idxR.bytes);
  ok('التاج الجديد موجود', idx.includes('BORGY-ANNUAL-v16.14.54-CATS-TABLES-VAT'));
  ok('مفيش "VAT 14%" ثابتة', !idx.includes('VAT 14%'));

  const errs=[];const vc=new VirtualConsole();
  vc.on('jsdomError',e=>{const m=String((e.detail&&(e.detail.stack||e.detail.message))||e.message||e);if(!/Could not load|resource|not implemented|Network|fetch|Failed to parse URL/i.test(m))errs.push(m.slice(0,160));});
  const dom=new JSDOM(idx,{url:BASE+'/borgy.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
    beforeParse(w){w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){},dispatchEvent(){return false}});w.print=()=>{};w.scrollTo=()=>{};}});
  const w=dom.window; await sleep(1600);
  const RH=w.RH;
  ok('التطبيق قام من بايتات السيرفر', !!RH && !!RH.db, !!RH);
  ok('شاشة الدخول بتقول v16.14.54', /v16\.14\.54/.test(w.document.body.textContent));
  const D=RH.db;
  ok('المنيو (131 صنف)', D.products.length===131, D.products.length);
  ok('الخامات (45)', D.ings.length===45, D.ings.length);
  RH.session=D.users.find(u=>u.role==='owner');
  w.location.hash='#/pos'; await sleep(200); RH.renderPage(); await sleep(500);
  const chips=[...w.document.querySelectorAll('#pos-cats .pos-cat')].map(b=>b.textContent.trim());
  console.log('   الأقسام:',chips.join(' | '));
  ok('شريط الأقسام فيه 8 أقسام',chips.length===8,chips.length);
  ok('فيه قسم «برجر» (burgers)',chips.some(c=>c.endsWith('برجر')&&!/بيف|تشيكن/.test(c)),chips.join(','));
  ok('فيه قسم «وجبات» (combos)',chips.some(c=>c.endsWith('وجبات')));
  const btn=[...w.document.querySelectorAll('#pos-cats .pos-cat')].find(b=>b.textContent.includes('وجبات'));
  btn.click(); await sleep(400);
  const tiles=[...w.document.querySelectorAll('#pos-grid .pos-prod')];
  ok('قسم «وجبات» بيعرض 3 أصناف',tiles.length===3,tiles.length);
  console.log('   أصناف وجبات:',tiles.map(t=>t.textContent.replace(/\s+/g,' ').trim().split(' ').slice(0,3).join(' ')).join(' · '));
  const cats=[...w.document.querySelectorAll('#pos-cats .pos-cat')].map(b=>/posCat\('(.*)'\)/.exec(b.getAttribute('onclick'))).filter(Boolean).map(m=>m[1]);
  const seen=new Set();
  for(const c of cats){ w.RHActs.posCat(c); await sleep(70); [...w.document.querySelectorAll('#pos-grid .pos-prod')].forEach(t=>seen.add(t.getAttribute('onclick'))); }
  const active=D.products.filter(p=>p.active!==false).length;
  ok('كل الأصناف الشغّالة ليها قسم ('+active+')',seen.size>=active,seen.size);
  ok('الطاولات متاحة', D.tables.every(t=>t.status==='Available'), JSON.stringify(D.tables.map(t=>t.status)));
  w.RHActs.posCat('all'); await sleep(100);
  const p=D.products.find(x=>x.active!==false && !(x.sizes&&x.sizes.length));
  RH.createOrder({type:'Takeaway',items:[{pid:p.id,qty:2}],custName:'Local Test',employee:'Owner'});
  await sleep(200); const o=D.orders[0];
  w.RHActs.ordView(o); await sleep(300);
  const txt=(w.document.querySelector('.modal')||{textContent:''}).textContent;
  const m=/VAT\s+(\d+)%/.exec(txt);
  ok('لافتة الضريبة في مودال الطلب = 12%', !!m && m[1]==='12', m&&m[0]);
  w.U.closeModal&&w.U.closeModal();
  let pages=0;
  for(const pg of ['pos','orders','menu','inventory','recipes','tables','kitchen','reports']){
    try{ w.location.hash='#/'+pg; RH.renderPage(); await sleep(130); if(w.document.body.textContent.length>200) pages++; }catch(e){}
  }
  ok('8 صفحات رئيسية بترسم',pages===8,pages+'/8');
  ok('مفيش أخطاء JS',errs.length===0,errs.slice(0,2).join(' | '));
  console.log('\n=== RESULT: '+pass+' pass, '+fail+' fail ===');
  process.exit(fail?1:0);
})().catch(e=>{console.log('CRASH',e.message);process.exit(1)});
