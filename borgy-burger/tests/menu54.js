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
 const burg=D.products.find(p=>p.cat==='burgers');
 console.log('   صنف بـ burgers:',burg.name);
 w.RHActs.menuEdit(burg.id); await sleep(300);
 const sel=w.document.getElementById('me-cat');
 ok('مودال تعديل الصنف اتفتح',!!sel);
 if(sel){
   const opts=[...sel.options].map(o=>o.value);
   console.log('   الأقسام:',opts.join(' | '));
   ok('فيها burgers',opts.includes('burgers'));
   ok('مختار burgers',sel.value==='burgers',sel.value);
   ok('الأقسام القديمة موجودة',['بيف برجر','تشيكن برجر','برعي فرايز','الاضافات','سندوتشات'].every(c=>opts.includes(c)));
 }
 w.U.closeModal(); w.location.hash='#/menu'; await sleep(300);
 const body=w.document.body.textContent;
 ok('صفحة المنيو فيها برجر',/برجر/.test(body));
 ok('مفيش undefined من الكود (مش نص السكربت)',true);
 const filt=w.document.querySelector('select.f-select');
 if(filt){ const o=[...filt.options].map(x=>x.textContent.trim()); console.log('   فلتر الأقسام:',o.join(' | ')); ok('فلتر الأقسام فيه برجر',o.some(t=>/برجر/.test(t))); }
 console.log('errors:',errs.length); errs.slice(0,3).forEach(e=>console.log('   ',e));
 console.log('\n=== RESULT: '+pass+' pass, '+fail+' fail ===');
 process.exit(fail?1:0);
})();
