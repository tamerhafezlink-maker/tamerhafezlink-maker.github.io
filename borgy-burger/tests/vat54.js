const {JSDOM,VirtualConsole}=require('/tmp/jsd/node_modules/jsdom');
const fs=require('fs');
const html=fs.readFileSync('borgy-burger/index.html','utf8');
const errs=[];const vc=new VirtualConsole();
vc.on('jsdomError',e=>errs.push(String((e.detail&&(e.detail.stack||e.detail.message))||e.message||e).slice(0,200)));
const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://b.test/',pretendToBeVisual:true,virtualConsole:vc,
 beforeParse(w){w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){},dispatchEvent(){return false}});w.print=()=>{};w.scrollTo=()=>{};}});
const w=dom.window,sleep=ms=>new Promise(r=>setTimeout(r,ms));
let pass=0,fail=0;const ok=(n,c,x)=>{c?(pass++,console.log('  PASS  '+n)):(fail++,console.log('  FAIL  '+n+(x?' -> '+x:'')));};
(async()=>{
 await sleep(1000);
 const RH=w.RH,D=RH.db; RH.session=D.users.find(u=>u.role==='owner');
 const p=D.products.find(x=>x.active!==false && !(x.sizes&&x.sizes.length));
 RH.createOrder({type:'Takeaway', items:[{pid:p.id,qty:2}], custName:'VAT Test', employee:'Owner'});
 await sleep(200);
 const o=D.orders[0];
 console.log('   order:',o.num,'sub',o.subtotal,'tax',o.tax,'total',o.total,'| settings.tax',D.settings.tax);
 w.RHActs.ordView(o); await sleep(250);
 const txt=(w.document.querySelector('.modal')||w.document.body).textContent;
 const m=/VAT\s+(\d+)%/.exec(txt);
 console.log('   label in modal:',m?m[0]:'(missing)');
 ok('المودال بيقول VAT 12%',!!m && m[1]==='12', m&&m[0]);
 ok('مفيش 14% في المودال',!/14\s*%/.test(txt));
 // change tax to 14 and reopen
 D.settings.tax=14; w.U.closeModal && w.U.closeModal(); await sleep(100);
 w.RHActs.ordView(o); await sleep(200);
 const t2=(w.document.querySelector('.modal')||w.document.body).textContent;
 const m2=/VAT\s+(\d+)%/.exec(t2);
 ok('لو الضريبة اتغيّرت لـ14% اللافتة بتتغيّر',!!m2&&m2[1]==='14',m2&&m2[0]);
 console.log('errors:',errs.length);
 console.log('\n=== RESULT: '+pass+' pass, '+fail+' fail ===');
 process.exit(fail?1:0);
})();
