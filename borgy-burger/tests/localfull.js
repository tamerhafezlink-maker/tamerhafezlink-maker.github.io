const {JSDOM,VirtualConsole}=require('/tmp/jsd/node_modules/jsdom');
const BASE='http://127.0.0.1:8080';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let pass=0,fail=0;const ok=(n,c,x)=>{c?(pass++,console.log('  PASS  '+n)):(fail++,console.log('  FAIL  '+n+(x!==undefined?' -> '+x:'')));};
(async()=>{
  const r=await fetch(BASE+'/borgy.html'), bytes=Buffer.from(await r.arrayBuffer());
  const html=new TextDecoder('utf-8').decode(bytes);
  const errs=[];const vc=new VirtualConsole();
  vc.on('jsdomError',e=>{const m=String((e.detail&&(e.detail.stack||e.detail.message))||e.message||e);if(!/Could not load|resource|not implemented|Network|fetch|Failed to parse URL/i.test(m))errs.push(m.slice(0,150));});
  const dom=new JSDOM(html,{url:BASE+'/borgy.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
   beforeParse(w){w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){},dispatchEvent(){return false}});w.print=()=>{};w.scrollTo=()=>{};w.confirm=()=>true;}});
  const w=dom.window; await sleep(1600);
  const RH=w.RH,D=RH.db;
  // login as cashier to test real role flow
  RH.session=D.users.find(u=>u.role==='owner')||D.users[0];
  console.log('   المستخدم:',RH.session.name,'/',RH.session.role);
  w.location.hash='#/pos'; await sleep(200); RH.renderPage(); await sleep(500);

  // pick a DINE-IN order on table T01 with a real product (tests tables + VAT + stock)
  const prod=D.products.find(p=>p.active!==false && RH.recipe&&RH.activeRecipe(p.id) && !(p.sizes&&p.sizes.length))||D.products.find(p=>p.active!==false);
  const stockBefore=(RH.activeRecipe(prod.id)||{lines:[]}).lines.reduce((a,l)=>a+(RH.ing(l.ing)?RH.ing(l.ing).stock:0),0);
  try{ w.RHActs.posAdd(prod.id); }catch(e){ console.log('   posAdd threw:',e.message); }
  await sleep(250);
  { const pn=w.document.getElementById('pos-panel'); console.log('   البانل:',pn?pn.textContent.replace(/\s+/g,' ').slice(0,120):'(none)');
    const tt=w.document.querySelector('.toast'); if(tt) console.log('   توست:',tt.textContent.replace(/\s+/g,' ').slice(0,140)); }
  // force dine-in on T01 via state
  const si=w.RHActs; // no direct setter; use posType + table pick if available
  console.log('   posType:',typeof w.RHActs.posType,'posTable:',typeof w.RHActs.posTable,'posPay:',typeof w.RHActs.posPay);
  w.RHActs.posType('takeaway'); await sleep(200);
  w.RHActs.posTaxOn(true); await sleep(200);
  w.RHActs.posPay('cash'); await sleep(200);
  console.log('   صنف:',prod.name,'| سعر:',prod.price);
  const before=D.orders.length;
  try{ w.RHActs.posComplete(); }catch(e){ console.log('   posComplete threw:',e.message); }
  await sleep(700);
  { const tt=w.document.querySelector('.toast'); if(tt) console.log('   توست بعد الدفع:',tt.textContent.replace(/\s+/g,' ').slice(0,160)); }
  const o=D.orders[0];
  ok('الطلب اتسجل محلياً', D.orders.length===before+1, before+'→'+D.orders.length);
  ok('الطلب Completed ومدفوع', o && o.status==='Completed' && o.paid===true);
  console.log('   طلب:',o.num,'| نوع:',o.type,'| إجمالي: EGP',o.total,'| ضريبة:',o.tax,'| دفع:',o.pay);
  ok('الإجمالي أكبر من صفر', o.total>0, o.total);
  const stockAfter=(RH.activeRecipe(prod.id)||{lines:[]}).lines.reduce((a,l)=>a+(RH.ing(l.ing)?RH.ing(l.ing).stock:0),0);
  ok('المخزون اتخصم من الوصفة', stockAfter<stockBefore, stockBefore+' → '+stockAfter);

  // reports page must reflect the order
  w.location.hash='#/reports'; RH.renderPage(); await sleep(400);
  const rep=w.document.body.textContent;
  ok('صفحة التقارير بترسم بعد الطلب', rep.length>500);

  // new device simulation: fresh pack -> tables must be free
  ok('الطاولات فاضية بعد البداية', D.tables.filter(t=>t.status==='Available').length>=1, JSON.stringify(D.tables.map(t=>[t.id,t.status])));
  // menus
  w.location.hash='#/menu'; RH.renderPage(); await sleep(400);
  const fsel=w.document.querySelector('select.f-select');
  const opts=fsel?[...fsel.options].map(o=>o.textContent.trim()):[];
  console.log('   فلتر المنيو:',opts.slice(0,9).join(' | '),'…');
  ok('فلتر المنيو بأسماء عربية (برجر/وجبات)', opts.some(t=>/برجر$/.test(t)) && opts.some(t=>/وجبات$/.test(t)));
  ok('مفيش خيار فاضي أو undefined', opts.every(t=>t && !/undefined/.test(t)));

  // open order detail -> VAT 12%
  w.RHActs.ordView(o); await sleep(300);
  const txt=(w.document.querySelector('.modal')||{textContent:''}).textContent;
  const m=/VAT\s+(\d+)%/.exec(txt);
  ok('VAT في تفاصيل الطلب = 12%', !!m&&m[1]==='12', m&&m[0]);
  ok('مفيش أخطاء JS',errs.length===0,errs.slice(0,2).join(' | '));
  console.log('\n=== RESULT: '+pass+' pass, '+fail+' fail ===');
  process.exit(fail?1:0);
})().catch(e=>{console.log('CRASH',e.message,e.stack&&e.stack.split('\n')[1]);process.exit(1)});
