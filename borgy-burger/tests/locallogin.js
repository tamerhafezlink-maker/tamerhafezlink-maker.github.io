const {JSDOM,VirtualConsole}=require('/tmp/jsd/node_modules/jsdom');
const BASE='http://127.0.0.1:8080';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let pass=0,fail=0;const ok=(n,c,x)=>{c?(pass++,console.log('  PASS  '+n)):(fail++,console.log('  FAIL  '+n+(x!==undefined?' -> '+x:'')));};
(async()=>{
 const bytes=Buffer.from(await (await fetch(BASE+'/borgy.html')).arrayBuffer());
 const html=new TextDecoder('utf-8').decode(bytes);
 const errs=[];const vc=new VirtualConsole();
 vc.on('jsdomError',e=>{const m=String((e.detail&&(e.detail.stack||e.detail.message))||e.message||e);if(!/Could not load|resource|not implemented|Network|fetch|Failed to parse URL|IndexedDB/i.test(m))errs.push(m.slice(0,150));});
 const dom=new JSDOM(html,{url:BASE+'/borgy.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w){w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){},dispatchEvent(){return false}});w.print=()=>{};w.scrollTo=()=>{};}});
 const w=dom.window; await sleep(1500);
 const RH=w.RH;
 const body=w.document.body.textContent;
 ok('صفحة الدخول ظاهرة', /Welcome back/.test(body)||/تسجيل|دخول/i.test(body));
 console.log('   نص تحت:', body.replace(/\s+/g,' ').match(/الإصدار[^·]{0,20}/)?.[0]);
 // user list from pack
 const users=(RH.db.users||[]).map(u=>u.name+'/'+u.role+'/pass='+(u.pass?String(u.pass).slice(0,14):'?'));
 console.log('   المستخدمين:',users.join(' | '));
 let res=false;
 try{ res=RH.login('owner','12345'); }catch(e){ res='threw:'+e.message; }
 await sleep(400);
 console.log('   RH.login(owner,12345) =',res, '| session:',RH.session&&RH.session.role);
 ok('الدخول بكلمة السر الحقيقية شغال', RH.session && RH.session.role==='owner', JSON.stringify(RH.session&&RH.session.role));
 // wrong password must fail
 RH.session=null; let r2=false;
 try{ r2=RH.login('owner','wrong'); }catch(e){ r2='threw'; }
 await sleep(200);
 ok('كلمة سر غلط مش بتفتح', !RH.session, 'login()='+r2);
 console.log('   أخطاء JS:',errs.length, errs.slice(0,2).join(' | '));
 console.log('\n=== RESULT: '+pass+' pass, '+fail+' fail ===');
 process.exit(fail?1:0);
})().catch(e=>{console.log('CRASH',e.message);process.exit(1)});
