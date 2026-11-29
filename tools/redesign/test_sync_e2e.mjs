import {DatabaseSync} from 'node:sqlite';
import {handle} from '../../functions/api/me/progress.js';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
// খ-৫খ: ফোন ↔ সার্ভার মেলানো, হেডলেস ব্রাউজারে চার ফোন দিয়ে (/api/me/* Playwright-এ নকল D1-এ চলে)।
// চালানো: রিপোর গোড়ায় `python3 -m http.server 8765` চালু রেখে `node tools/redesign/test_sync_e2e.mjs` (Node ২২+, playwright)। SHOT=<ফোল্ডার/> দিলে ছবি।
import assert from 'node:assert/strict';
const SHOT=process.env.SHOT||'';
const db0=new DatabaseSync(':memory:');
const stmt=(sql,args=[])=>({bind:(...a)=>stmt(sql,a),all:async()=>({results:db0.prepare(sql).all(...args)}),first:async()=>db0.prepare(sql).get(...args)||null,run:async()=>{db0.prepare(sql).run(...args);return {}}});
const D={prepare:s=>stmt(s),batch:async l=>{for(const s of l)await s.run()}};
const sha=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('');
db0.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT, email TEXT, pic TEXT); CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER, exp INTEGER); INSERT INTO users(id) VALUES(7)');
db0.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await sha('tok7'),7,Date.now()+1e10);
let hits=0;
async function mk(b,login,init){const c=await b.newContext({viewport:{width:390,height:844}});
 await c.route('**/api/me/**',async rt=>{hits++;const r=rt.request();const q=new Request(r.url(),{method:r.method(),headers:{Cookie:'lb_s=tok7','Content-Type':'application/json'},body:r.method()==='POST'?r.postData():undefined});const res=await handle(q,D);rt.fulfill({status:res.status,contentType:'application/json',body:await res.text()})});
 await c.addInitScript(([login,init])=>{if(sessionStorage.getItem('x'))return;sessionStorage.setItem('x',1);localStorage.clear();if(login)localStorage.setItem('lb:u',JSON.stringify({name:'পরীক্ষা'}));for(const k in init)localStorage.setItem(k,JSON.stringify(init[k]))},[login,init]);
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!/TUNNEL|net::|Failed to load resource/.test(m.text()))errs.push(m.text())});return {c,p,errs}}
const W={'bda-q1':{id:'bda-q1',q:'বাংলাদেশের সংবিধান কবে কার্যকর হয়?',o:['১৬ ডিসেম্বর ১৯৭২','৪ নভেম্বর ১৯৭২','২৬ মার্চ ১৯৭১','১০ এপ্রিল ১৯৭১'],a:0,tp:'bda-constitution-amendments',wd:'2026-11-28',lv:0,u:1,wn:1},
 'bda-q2':{id:'bda-q2',q:'সংবিধানের প্রথম সংশোধনী কোন সালে?',o:['১৯৭৩','১৯৭৪','১৯৭৫','১৯৭৬'],a:0,tp:'bda-constitution-amendments',wd:'2026-11-27',lv:1,u:2,wn:1}};
const V2={v:2,mig:1,t:{'bda-constitution-amendments':{ds:['b1'],c:{all:['x1',3]},ok:12,no:8,at:Date.now()-60000}}};
const b=await chromium.launch(); const out={};
// ফোন ক: লগইন, তথ্য আছে
let A=await mk(b,true,{'subj:v2':V2,'subj:w':W});
await A.p.goto('http://localhost:8765/topic/?t=bda-constitution-amendments');await A.p.waitForTimeout(2500);
out.A_rows=[db0.prepare('select count(*) n from uprog').get().n,db0.prepare('select count(*) n from umiss').get().n];
out.A_sync=await A.p.evaluate(()=>!!window.LYS&&!!document.getElementById('ly-sync'));
// ফোন খ: লগইন, খালি
let B=await mk(b,true,{});
let ev=0;await B.p.exposeFunction('evd',()=>ev++);await B.p.addInitScript(()=>addEventListener('ly:sync',()=>window.evd()));
await B.p.goto('http://localhost:8765/account/mistakes/');await B.p.waitForTimeout(2500);
out.B=await B.p.evaluate(()=>({w:Object.keys(JSON.parse(localStorage.getItem('subj:w')||'{}')),ok:(JSON.parse(localStorage.getItem('subj:v2')||'{}').t||{})['bda-constitution-amendments']?.ok}));out.B_ev=ev;
await B.p.reload();await B.p.waitForTimeout(2200);if(SHOT)await B.p.screenshot({path:SHOT+'sync_B.png'});
// ফোন ক-তে একটা ভুল শিখে ফেলা (খাতা থেকে বাদ) আর অগ্রগতি বাড়া
await A.p.evaluate(()=>{const w=JSON.parse(localStorage.getItem('subj:w'));delete w['bda-q1'];localStorage.setItem('subj:w',JSON.stringify(w));const v=JSON.parse(localStorage.getItem('subj:v2'));v.t['bda-constitution-amendments'].ok=15;localStorage.setItem('subj:v2',JSON.stringify(v))});
await A.p.evaluate(()=>LYS.push());
out.gone=db0.prepare("select gone from umiss where qid='bda-q1'").get().gone;
await B.p.evaluate(()=>LYS.sync());
out.B2=await B.p.evaluate(()=>({w:Object.keys(JSON.parse(localStorage.getItem('subj:w')||'{}')),ok:JSON.parse(localStorage.getItem('subj:v2')).t['bda-constitution-amendments'].ok}));
// নতুন ফোন গ: কম অগ্রগতি নিয়ে প্রথম লগইন — বেশিটা থাকে
let C=await mk(b,true,{'subj:v2':{v:2,mig:1,t:{'bda-constitution-amendments':{ok:1,no:0,at:Date.now()}}}});
await C.p.goto('http://localhost:8765/topic/?t=bda-constitution-amendments');await C.p.waitForTimeout(2500);
out.C_ok=await C.p.evaluate(()=>JSON.parse(localStorage.getItem('subj:v2')).t['bda-constitution-amendments'].ok);
out.srv_ok=JSON.parse(db0.prepare("select d from uprog").get().d).ok;
// লগইন ছাড়া: কোনো অনুরোধ নয়
const h0=hits;let N=await mk(b,false,{'subj:v2':V2,'subj:w':W});
await N.p.goto('http://localhost:8765/topic/?t=bda-constitution-amendments');await N.p.waitForTimeout(2000);
out.N=[hits-h0,await N.p.evaluate(()=>!!document.getElementById('ly-sync'))];
out.errs=[...A.errs,...B.errs,...C.errs,...N.errs];
console.log(JSON.stringify(out));await b.close();
assert.deepEqual(out.A_rows,[1,2]);assert.ok(out.A_sync);assert.deepEqual(out.B,{w:['bda-q1','bda-q2'],ok:12});assert.equal(out.B_ev,1);
assert.equal(out.gone,1);assert.deepEqual(out.B2,{w:['bda-q2'],ok:15});assert.equal(out.C_ok,15);assert.equal(out.srv_ok,15);
assert.deepEqual(out.N,[0,false]);assert.deepEqual(out.errs,[]);console.log('সব পাশ: ফোন ক পাঠায়, ফোন খ আনে, শেখা ভুল সবখানে বাদ, নতুন ফোনে বেশি অগ্রগতি থাকে, লগইন ছাড়া কোনো অনুরোধ নেই');
