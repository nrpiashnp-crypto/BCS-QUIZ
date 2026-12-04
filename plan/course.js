/* নিজের মেয়াদের কোর্স: /plan/sr/, /plan/bb/, /plan/nsi/ (LY Office, ২০২৬-১২-০৪; সিদ্ধান্ত: পিয়াস ৩-৪/১২)।
   পাতায় <main id="view" data-course="sr" data-name="সাব-রেজিস্ট্রার" data-setpre="csr-w">; ?w=<সপ্তাহ> থাকলে এই ফাইল নয়, plan.js চলে (পরীক্ষা দেওয়া সেখানে)।
   তথ্য: course.json (Lyanna_data pilot/combined-dec-2026/make_prep_course.py বানায়, হাতে বদলানো নয়): ৬১ পরীক্ষার ক্রম (সপ্তাহ w, ভাগ p) আর ৩০/৪৫/৬০/৭৫ দিনের তালিকা।
   ছাত্র মেয়াদ আর শুরুর দিন বাছেন; ফোনে 'lb:c:<কোর্স>' = {d, start}। মেয়াদ পরে বদলানো যায়, অগ্রগতি পরীক্ষা ধরে (সার্ভারে), তাই হারায় না।
   অবস্থা: GET /api/diag/me?s=csr-w1…w9 (লগইন না থাকলেও চলে, শুধু অবস্থা দেখায় না)। সার্ভার শুধু ক্রম মানায়: আগের ভাগ শেষ না হলে পরেরটা বন্ধ। */
(function(){
const V=document.getElementById('view'),ID=V.dataset.course,NAME=V.dataset.name,PRE=V.dataset.setpre,BASE=location.pathname.replace(/[^/]*$/,''),KEY='lb:c:'+ID;
const bn=n=>String(n).replace(/\d/g,d=>'০১২৩৪৫৬৭৮৯'[d]);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const MON=['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'],WD=['রবি','সোম','মঙ্গল','বুধ','বৃহস্পতি','শুক্র','শনি'];
const DUR=[30,45,60,75];
const get=()=>{try{const o=JSON.parse(localStorage.getItem(KEY)||'null');return o&&DUR.includes(o.d)&&/^\d{4}-\d{2}-\d{2}$/.test(o.start||'')?o:null}catch(e){return null}};
const put=o=>{try{localStorage.setItem(KEY,JSON.stringify(o))}catch(e){}};
const today=()=>new Date(Date.now()+6*36e5).toISOString().slice(0,10);
const utc=s=>Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10));
const addDays=(s,n)=>new Date(utc(s)+n*864e5).toISOString().slice(0,10);
const dfmt=s=>{const d=new Date(utc(s));return WD[d.getUTCDay()]+', '+bn(d.getUTCDate())+' '+MON[d.getUTCMonth()]};
let C=null,ST=new Map(),SH={},USER=null,PICK=false;

async function load(){
  const r=await fetch(BASE+'course.json',{cache:'no-cache'});C=await r.json();
  const all=await Promise.all([1,2,3,4,5,6,7,8,9].map(w=>fetch('/api/diag/me?s='+PRE+w,{credentials:'same-origin',cache:'no-store'}).then(x=>x.ok?x.json():null).catch(()=>null)));
  all.forEach((j,i)=>{if(!j)return;if(j.user)USER=j.user;if(j.sheets&&!Object.keys(SH).length)SH=j.sheets;(j.parts||[]).forEach(p=>ST.set((i+1)+':'+p.no,p.st))});
}
const st=e=>ST.get(e.w+':'+e.p)||'';
const done=e=>st(e)==='done';
const link=e=>BASE+'?w='+e.w+'&p='+e.p;

function pick(cur){
  const tot=C.exams.reduce((a,e)=>a+e.m,0),N=C.exams.length,s0=cur?cur.start:today();
  V.innerHTML=`<h1>${esc(NAME)} · নিজের মেয়াদে কোর্স</h1>
  <p class="sub">${bn(N)}টি পরীক্ষা: পড়ার দিনের পরীক্ষা, সাপ্তাহিক রিভিশন, মডেল টেস্ট আর শেষে পুরো যাচাই। প্রতিটির পরে উত্তর আর ব্যাখ্যা। ভুলে −০.৫ নম্বর, আসল পরীক্ষার মতো।</p>
  <h2>কত দিনে শেষ করবেন?</h2>
  ${DUR.map(d=>{const per=N/d,m=Math.round(tot/d);return `<label class="card ex" style="cursor:pointer"><div><b>${bn(d)} দিন</b><small>${d>N?'দিনে একটা পরীক্ষা, মাঝে '+bn(d-N)+'টি আবার-পড়ার দিন':'দিনে '+(per>1.05?'গড়ে '+bn(per.toFixed(1))+'টি':'একটা')+' পরীক্ষা, প্রায় '+bn(m)+' মিনিট'}</small></div><input type="radio" name="d" value="${d}" ${cur?cur.d===d:d===60?'checked':''} style="width:20px;height:20px"></label>`}).join('')}
  <h2>কবে শুরু?</h2>
  <div class="card"><input id="st" type="date" value="${s0}" min="${today()}" style="font:inherit;font-size:16px;padding:8px;border:1px solid var(--rule);border-radius:3px;max-width:100%"><small class="dim" style="display:block;margin-top:6px">আজই শুরু করতে এটাই রাখুন। পরে পিছিয়ে পড়লে সমস্যা নেই, পরীক্ষাগুলো ক্রমে থাকে।</small></div>
  <button class="btn big" id="go">${cur?'বদলে রাখুন':'কোর্স শুরু করুন'}</button>
  ${cur?'<p class="skip"><a href="#" id="back">← ফিরে যান</a></p>':''}`;
  document.getElementById('go').onclick=()=>{
    const d=+(V.querySelector('input[name=d]:checked')||{}).value,s=document.getElementById('st').value;
    if(!DUR.includes(d))return;
    put({d,start:/^\d{4}-\d{2}-\d{2}$/.test(s)?(s<today()&&!cur?today():s):today()});PICK=false;render()};
  const b=document.getElementById('back');if(b)b.onclick=ev=>{ev.preventDefault();PICK=false;render()};
}
function exRow(e,i){
  const s=st(e),sh=e.sh&&C.sheets[e.sh]?`<small class="dim" style="display:block">শিট: ${esc(C.sheets[e.sh])}${SH[e.sh]?` · <a href="${esc(SH[e.sh])}" target="_blank" rel="noopener">খুলুন ↗</a>`:''}</small>`:'';
  const right=s==='done'?`<a class="btn ghost" href="${BASE}?w=${e.w}">ফল</a>`:s==='going'?`<a class="btn" href="${link(e)}">চালিয়ে যান</a>`:`<a class="btn" href="${link(e)}">শুরু করুন</a>`;
  return `<div class="card ex"><div><b>${esc(e.t)}</b><small>${esc(C.kinds[e.k]||'')} · ${bn(e.n)} প্রশ্ন, ${bn(e.m)} মিনিট${s==='done'?' · <span class="st ok">শেষ ✓</span>':''}</small>${sh}</div>${right}</div>`;
}
function render(){
  const cur=get();
  if(!cur||PICK)return pick(cur);
  const days=C.days[cur.d],N=C.exams.length,T=today(),n0=utc(T)-utc(cur.start),idx=Math.max(0,Math.min(cur.d-1,Math.round(n0/864e5)));
  const nDone=C.exams.filter(done).length,nextI=C.exams.findIndex(e=>!done(e));
  const dayOf=i=>days.findIndex(d=>(d.e||[]).includes(i));
  const behind=nextI>=0&&USER?idx-dayOf(nextI):0;
  let h=`<h1>${esc(NAME)}</h1><p class="sub">${bn(cur.d)} দিনের কোর্স · শুরু ${dfmt(cur.start)}</p>`;
  if(!USER)h+=`<div class="card"><b>ফল জমা রাখতে লগইন করুন</b><small class="dim" style="display:block">প্রথম পরীক্ষা খুললেই Google দিয়ে লগইনের বোতাম আসবে। পাসওয়ার্ড লাগে না।</small></div>`;
  else h+=`<div class="card"><b>${bn(nDone)}টি পরীক্ষা শেষ, ${bn(N)}-এর মধ্যে</b><div class="prog"><i style="width:${Math.round(nDone/N*100)}%"></i></div></div>`;
  if(n0<0){h+=`<div class="card">কোর্স শুরু হবে ${dfmt(cur.start)}। চাইলে আজই শুরু করতে নিচে "মেয়াদ বা তারিখ বদলান" চাপুন।</div>`}
  const d0=days[idx];
  if(USER&&nextI<0)h+=`<div class="card note"><b>সব পরীক্ষা শেষ। অভিনন্দন!</b><small class="dim" style="display:block">ভুলের খাতা থেকে দুর্বল জায়গা আবার দেখে নিন।</small></div><a class="card" href="/account/mistakes/" style="display:block;text-decoration:none;color:var(--ink)"><b style="color:var(--navy)">ভুলের খাতা →</b></a>`;
  else{
    h+=`<h2>আজ · দিন ${bn(idx+1)}/${bn(cur.d)}</h2>`;
    if(behind>0)h+=`<div class="card note"><b>আপনি ${bn(behind)} দিনের পরীক্ষা পিছিয়ে</b><small class="dim" style="display:block">আগে এটা দিন, পরেরগুলো এর পরে খোলে। চাপ বেশি লাগলে নিচে মেয়াদ বাড়িয়ে নিতে পারেন।</small></div>${exRow(C.exams[nextI],nextI)}`;
    else if(d0.r)h+=`<div class="card"><b>আবার পড়ার দিন</b><small class="dim" style="display:block">আজ নতুন পরীক্ষা নেই। নিজের ভুলের খাতা আর আগের শিটগুলো আবার দেখুন।</small></div><a class="card" href="/account/mistakes/" style="display:block;text-decoration:none;color:var(--ink)"><b style="color:var(--navy)">ভুলের খাতা →</b></a>`;
    else h+=d0.e.map(i=>exRow(C.exams[i],i)).join('')+(d0.e.length>1?`<small class="dim">আজ ${bn(d0.e.length)}টি পরীক্ষা: একটার পরে অন্যটা খোলে।</small>`:'');
  }
  h+=`<h2>পুরো তালিকা</h2><details class="card"><summary>${bn(cur.d)} দিনের সূচি দেখুন</summary>`+days.map((d,i)=>{
    const t=d.r?'আবার পড়ার দিন (ভুলের খাতা)':d.e.map(k=>esc(C.exams[k].t)+(done(C.exams[k])?' ✓':'')).join(' + ');
    return `<div class="day${i===idx?' today':''}"><div><b>দিন ${bn(i+1)}</b> · ${dfmt(addDays(cur.start,i))}<small>${t}</small></div></div>`}).join('')+`</details>`;
  h+=`<p class="skip"><a href="#" id="chg">মেয়াদ বা তারিখ বদলান</a></p>`;
  V.innerHTML=h;
  document.getElementById('chg').onclick=ev=>{ev.preventDefault();PICK=true;render()};
  scrollTo(0,0);
}
load().then(render).catch(()=>{V.innerHTML='<div class="card">পাতা খোলা যায়নি। নেট দেখে আবার চেষ্টা করুন।</div>'});
})();
