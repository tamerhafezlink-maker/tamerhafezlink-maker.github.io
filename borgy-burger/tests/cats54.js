const {JSDOM,VirtualConsole}=require('/tmp/jsd/node_modules/jsdom');
const fs=require('fs');
const html=fs.readFileSync('borgy-burger/index.html','utf8');
const errs=[];const vc=new VirtualConsole();
vc.on('jsdomError',e=>errs.push(String((e.detail&&(e.detail.stack||e.detail.message))||e.message||e).slice(0,200)));
vc.on('error',(...a)=>errs.push('CONSOLE.ERROR '+a.map(String).join(' ').slice(0,200)));
const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://b.test/',pretendToBeVisual:true,virtualConsole:vc,
 beforeParse(w){w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){},dispatchEvent(){return false}});
   w.print=()=>{};w.scrollTo=()=>{};}});
const w=dom.window;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let pass=0,fail=0;const ok=(n,c,x)=>{c?(pass++,console.log('  PASS  '+n)):(fail++,console.log('  FAIL  '+n+(x?' -> '+x:'')));};
(async()=>{
  await sleep(1200);
  const RH=w.RH,D=RH.db;
  ok('النسخة v16.14.54',RH.BUILD==='v16.14.54',RH.BUILD);
  RH.session=D.users.find(u=>u.role==='owner');
  w.location.hash='#/pos'; await sleep(200); RH.renderPage(); await sleep(400);

  const chips=[...w.document.querySelectorAll('#pos-cats .pos-cat')].map(b=>b.textContent.trim());
  console.log('   الأقسام:',chips.join(' | '));
  ok('شريط الأقسام فيه أكتر من 6',chips.length>6,chips.length);
  ok('فيه قسم «برجر» للفئة burgers',chips.some(c=>c.includes('برجر')&&!c.includes('بيف')&&!c.includes('تشيكن')));
  ok('فيه قسم «وجبات» للفئة combos',chips.some(c=>c.includes('وجبات')));

  // click the burgers-combined tab and count tiles
  const btn=[...w.document.querySelectorAll('#pos-cats .pos-cat')].find(b=>b.textContent.includes('وجبات'));
  ok('زر «وجبات» موجود',!!btn);
  if(btn){ btn.click(); await sleep(300); const n=w.document.querySelectorAll('#pos-grid .pos-prod').length; console.log('   أصناف تحت وجبات:',n); ok('عرض «وجبات» مش فاضي',n>0,n); }

  // every product reachable in some category
  const cats=[...w.document.querySelectorAll('#pos-cats .pos-cat')].map(b=>b.getAttribute('onclick'));
  let reachable=new Set();
  for(const on of cats){
    const m=/posCat\('(.*)'\)/.exec(on); if(!m) continue;
    w.RHActs.posCat(m[1]); await sleep(60);
    [...w.document.querySelectorAll('#pos-grid .pos-prod')].forEach(t=>reachable.add(t.getAttribute('onclick')));
  }
  const active=D.products.filter(p=>p.active!==false).length;
  console.log('   أصناف نشطة:',active,'| يمكن الوصول لها من قسم:',reachable.size);
  ok('كل الأصناف النشطة ليها قسم',reachable.size>=active,reachable.size+'/'+active);

  // tables reset
  ok('الطاولات مش Available؟',D.tables.every(t=>t.status==='Available'),JSON.stringify(D.tables.map(t=>t.status)));
  ok('مفيش orderId معلق',D.tables.every(t=>!t.orderId));

  // VAT label in order modal
  const o=D.orders[0];
  console.log('   settings.tax =',D.settings.tax,'| orders in db:',D.orders.length);

  // menu-management dropdown includes 'burgers'
  const burg=D.products.find(p=>p.cat==='burgers');
  ok('فيه صنف بفئة burgers',!!burg,burg&&burg.name);

  console.log('errors:',errs.length); errs.slice(0,4).forEach(e=>console.log('   ',e));
  console.log('\n=== RESULT: '+pass+' pass, '+fail+' fail ===');
  process.exit(fail?1:0);
})();
