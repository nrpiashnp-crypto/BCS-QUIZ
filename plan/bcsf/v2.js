/* বিসিএস প্রিলির রুটিনের নতুন পাতা (কাজ খ-৪, নকশা claude/site-redesign/design/FinalRoutine)। চলে শুধু /plan/bcsf/?v=2-এ;
   ?v=2 ছাড়া পাতা আগের মতো (plan.js + flex.js)। index.html-এর ছোট স্ক্রিপ্ট ?v=2 দেখলে এটা আর js/shell.js, js/topic.js, js/rev.js আনে।
   লেখা copy-final.md: P-00…P-20। লগইন লাগে না; সব এই ফোনে।
   ফোনের চাবি: 'lb:bcsf' = {d,start,at,…} (flex.js-এর সঙ্গে এক; এখানে মেয়াদ ৫০/১০০/১৫০, শুরু আজ থেকে);
   'ly:hb' = {cu:<আজ>} "আজ দুই দিনের কাজ" (home2-এর সঙ্গে এক); 'ly:rt' = {day,tid,base} আজকের টপিক আর দিনের শুরুতে কয়টা প্রশ্ন হয়েছিল।
   রুটিনের রোজের বিষয়বস্তু (LY Course) এখনো নেই, তাই আপাতত (বোর্ডে লেখা):
   - আজকের টপিক = শেষ ছোঁয়া অসম্পূর্ণ টপিক; না থাকলে subject/idx/exams.json-এর বিসিএস দলের টপিক, রুটিনে গড় অবস্থানের ক্রমে, প্রথম অসম্পূর্ণটা। দিনভর একই।
   - প্রশ্নের কাজ = ১০টি করে যত বার বাকি, সর্বোচ্চ ৩ বার; দিনের শুরুর পরে তত প্রশ্ন হলে নিজে থেকে ভরাট।
   - রিভিশনের কাজ = আজ ফিরে আসা ভুল (LR.counts().today); শূন্য হলে ভরাট। শিট শুধু window.LY_TSHEET-এ থাকলে।
   - দিন বাদ যাওয়া home2-এর নিয়মে: রুটিন শুরুর পরে গতকাল বা আজ কোনো উত্তর না থাকলে যত দিন ফাঁকা, তত দিন পিছিয়েছে।
   - মিনিট: প্রতিটা প্রশ্ন আধা মিনিট (T-05)। */
(function(){
var d=document,$=function(i){return d.getElementById(i)},B=d.body;
var bn=function(n){return String(n).replace(/[0-9]/g,function(x){return '০১২৩৪৫৬৭৮৯'[x]})};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var MON=['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'];
function ymd(t){var x=new Date(t);return x.getFullYear()+'-'+('0'+(x.getMonth()+1)).slice(-2)+'-'+('0'+x.getDate()).slice(-2)}
function pd(s){var p=String(s).split('-');return new Date(+p[0],+p[1]-1,+p[2],12).getTime()}
function diff(a,b){return Math.round((pd(b)-pd(a))/864e5)}
function add(s,n){return ymd(pd(s)+n*864e5)}
function dd(s){var p=String(s).split('-');return bn(+p[2])+' '+MON[+p[1]-1]+' '+bn(p[0])}
function js(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function put(k,v){try{if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
var K=['ক','খ','গ'];
var LEN=[[50,'হাতে সময় কম, রোজ বেশি পড়তে পারবেন'],[100,'রোজ এক-দুই ঘণ্টা পড়তে পারবেন'],[150,'চাকরি বা ক্লাসের পাশে অল্প অল্প করে']];
var PH=[['আমি কোথায় আছি?','প্রস্তুতি যাচাই, [২৫] মিনিট। দিতে না চাইলে বাদ দিয়ে শুরু করা যায়।'],['প্রতিদিনের রিভিশন, প্রশ্ন আর শিট','১০টি বিষয় পালা করে আসে।'],['সাপ্তাহিক পরীক্ষা','ওই সপ্তাহে পড়া সব টপিক নিয়ে।'],['শেষ রিভিশন','পূর্ণাঙ্গ মডেল টেস্ট আর ভুলের খাতা।']];
var IDX={};
function idx(s){if(!IDX[s])IDX[s]=fetch('/subject/idx/'+s+'.json').then(function(r){if(!r.ok)throw 0;return r.json()});return IDX[s]}
function routine(){var r=js('lb:bcsf');return r&&r.d&&r.start?r:null}
function row(S,id){return (S.t||[]).filter(function(x){return x.id===id})[0]}
function lastTopic(){var P=LT.state(),best=null;
 Object.keys(P.t||{}).forEach(function(k){var t=P.t[k];if(t&&t.at&&LT.subjectOf(k)&&(!best||t.at>best.at))best={id:k,at:t.at}});
 return best}

/* পাতার কাঠামো: পুরোনো #view লুকানো, নতুন পথের চিহ্ন আর main তার আগে */
B.classList.add('tp','rvp');
var old=$('view');if(old)old.hidden=true;
var st=d.createElement('style');st.textContent=[
'.rv-bc button{min-height:44px;min-width:44px;padding:0;border:0;background:none;color:#13294b;font:inherit;font-size:13.5px;text-decoration:underline;cursor:pointer}',
'.rv h1{margin:0}.rv-p1{margin:6px 0 0;font-size:14.5px;color:#1d1f21;line-height:1.65}',
'.rv h2{font-family:inherit;font-weight:700;font-size:17px;color:#13294b;margin:0}',
'.rv h2.rv-q{margin:18px 0 0;font-family:"Tiro Bangla",serif;font-weight:400;font-size:22px}',
'.rv-qs{margin:2px 0 0;font-size:13.5px;color:#5b5f66}',
'.rv-op{margin-top:8px;border-top:1px solid #d9d2c3}',
'.rv-op button{width:100%;min-height:56px;padding:6px 0;border:0;border-bottom:1px solid #d9d2c3;background:none;display:flex;align-items:center;gap:12px;text-align:left;cursor:pointer;color:#1d1f21}',
'.rv-op b{display:block;font-size:16px;color:#13294b}.rv-op small{display:block;font-size:13px;color:#5b5f66}',
'.rv-dot{flex:none;width:30px;height:30px;border-radius:50%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:14px;border:1.6px solid #c8326a;color:#c8326a}',
'.rv-op button[aria-pressed=true] .rv-dot,.rv-ts .on .rv-dot{background:#13294b;color:#fff;border-color:#13294b}',
'.rv-op button:focus-visible,.rv-ts a:focus-visible,.rv-cu:focus-visible{outline:2px solid #13294b;outline-offset:2px}',
'#rvGo{margin-top:14px;width:100%;min-height:52px;flex:none;font-size:16.5px}',
'.rv-li{margin:8px 0 0;font-size:13.5px;color:#5b5f66}',
'.rv-ln{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:14px;color:#3d4148}',
'.rv-ln a{flex:none;min-height:44px;display:flex;align-items:center;font-size:14px}',
'.rv h1.rv-h{font-size:26px}',
'.rv-ms{margin:4px 0 0;padding:12px 14px;background:#fffdf8;border:1px solid #8a6116;border-radius:3px}',
'.rv-ms b{display:block;font-size:15.5px;color:#13294b;line-height:1.5}.rv-ms p{margin:6px 0 0;font-size:14.5px;line-height:1.65;color:#1d1f21}',
'.rv-cu{margin-top:10px;min-height:46px;padding:0 14px;border-radius:3px;font-size:15px;font-weight:700;cursor:pointer;background:#fff;color:#13294b;border:1px solid #13294b}',
'.rv-cu[aria-pressed=true]{background:#13294b;color:#fff}',
'.rv-card{margin:10px 0 0;background:#fff;border:1.5px solid #13294b;border-radius:3px;padding:14px}',
'.rv-ch{display:flex;align-items:baseline;justify-content:space-between;gap:8px}',
'.rv .rv-ch h2{font-family:"Tiro Bangla",serif;font-weight:400;font-size:22px}.rv-ch span{font-size:13.5px;color:#3d4148}',
'.rv-tp{margin:2px 0 8px;min-height:21px;font-size:14px;color:#8a6116;font-weight:600}',
'.rv-ts{list-style:none;margin:0;padding:0;border-top:1px solid #d9d2c3}.rv-ts li{border-bottom:1px solid #d9d2c3}',
'.rv-ts a,.rv-ts .rv-lk{min-height:62px;padding:6px 0;display:flex;align-items:center;gap:12px;text-decoration:none;color:#1d1f21}',
'.rv-ts span.rv-x{flex:1;min-width:0}.rv-ts b{display:block;font-size:16px;color:#13294b}.rv-ts .on b{color:#5b5f66;text-decoration:line-through}',
'.rv-ts small{display:block;font-size:13px;color:#5b5f66;line-height:1.5}',
'.rv-sec{margin:18px 0 0}.rv-sh{display:flex;align-items:baseline;justify-content:space-between}.rv-sh span{font-size:13.5px;color:#3d4148}',
'.rv-days{margin-top:10px;display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:6px 4px;justify-items:center}',
'.rv-days i{font-style:normal;width:30px;height:30px;border-radius:50%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:13px;border:1.5px solid #b9b2a2;color:#3d4148}',
'.rv-days i.d{background:#13294b;color:#fff;border-color:#13294b}.rv-days i.n{border:3px solid #c8326a;color:#13294b;font-weight:700}',
'.rv-nt{margin:10px 0 0;font-size:13px;color:#5b5f66}',
'.rv-why{margin:18px 0 0;padding:12px 14px;border-left:4px solid #e0b45c;background:#fffdf8}',
'.rv .rv-why h2{font-size:15.5px}.rv-why p{margin:4px 0 0;font-size:14.5px;line-height:1.7;color:#1d1f21}',
'.rv-ph{margin:22px 0 0}.rv .rv-ph h2{margin:0 0 8px}.rv-ph ol{list-style:none;margin:0;padding:0;border-top:1px solid #d9d2c3}',
'.rv-ph li{border-bottom:1px solid #d9d2c3;padding:10px 0;display:flex;gap:12px}',
'.rv-ph i{flex:none;width:24px;font-style:normal;font-family:"Tiro Bangla",serif;font-size:20px;color:#8a6116;text-align:right}',
'.rv-ph b{display:block;font-size:15.5px;color:#13294b}.rv-ph small{display:block;font-size:13.5px;color:#5b5f66;line-height:1.55}'
].join('\n');d.head.appendChild(st);
var nav=d.createElement('nav');nav.className='tp-bc rv-bc';nav.setAttribute('data-crumb','');nav.setAttribute('aria-label','আপনি কোথায়');
nav.innerHTML='<button type="button" id="rvMn">রুটিন</button><span aria-hidden="true">›</span><span>বিসিএস প্রিলি</span>';
var M=d.createElement('main');M.className='tp-w rv';M.id='rv';
if(old){old.parentNode.insertBefore(nav,old);old.parentNode.insertBefore(M,old)}else{B.appendChild(nav);B.appendChild(M)}
$('rvMn').onclick=function(){if(window.LS)LS.open()};

var phases='<section class="rv-ph" aria-label="পুরো রুটিন"><h2>পুরো রুটিন এক নজরে</h2><ol>'+PH.map(function(p,k){
 return '<li><i aria-hidden="true">'+bn(k+1)+'</i><span><b>'+p[0]+'</b><small>'+p[1]+'</small></span></li>'}).join('')+'</ol></section>';

/* শুরুর আগে: মেয়াদ বাছাই (P-00, P-01, P-16, P-17, P-18) */
function pre(cur){
 var k=0;
 if(cur){LEN.forEach(function(x,i){if(x[0]===cur.d)k=i})}
 else{var h=js('ly:home'),q=h&&h.q1,m=/[?&]d=(50|100|150)(&|$)/.exec(location.search);
  if(m)k=[50,100,150].indexOf(+m[1]);else if(q===1)k=1;else if(q===2)k=2;else if(q===3)k=1}
 M.innerHTML='<h1>বিসিএস প্রিলির রুটিন</h1>'+
 '<p class="rv-p1">প্রতিদিন তিনটা কাজ: আগের ভুলের রিভিশন, একটা টপিকের প্রশ্ন, আর সেই টপিকের শিট। হাতে বেশি সময় থাকলে বেশি দিনের রুটিন নিন।</p>'+
 '<h2 class="rv-q">কত দিনের রুটিন নেবেন?</h2><p class="rv-qs">পরীক্ষার আগে হাতে কত দিন আছে, সেটা ধরে বাছুন। পরে বদলানো যাবে।</p>'+
 '<div class="rv-op" role="group" aria-label="রুটিনের মেয়াদ">'+LEN.map(function(x,i){
  return '<button type="button" data-k="'+i+'" aria-pressed="'+(i===k)+'"><span class="rv-dot" aria-hidden="true">'+K[i]+'</span><span><b>'+bn(x[0])+' দিন</b><small>'+x[1]+'</small></span></button>'}).join('')+'</div>'+
 '<button type="button" class="tp-big" id="rvGo"></button><p class="rv-li">লগইন লাগে না। রুটিন এই ফোনে মনে থাকবে।</p>'+phases;
 var go=$('rvGo'),set=function(i){k=i;go.textContent=bn(LEN[k][0])+' দিনের রুটিন আজ থেকে শুরু করুন';
  [].forEach.call(M.querySelectorAll('.rv-op button'),function(b){b.setAttribute('aria-pressed',String(+b.dataset.k===k))})};
 set(k);
 [].forEach.call(M.querySelectorAll('.rv-op button'),function(b){b.onclick=function(){set(+b.dataset.k)}});
 go.onclick=function(){var r=js('lb:bcsf')||{},t=ymd(Date.now());r.d=LEN[k][0];r.at=t;r.start=t;put('lb:bcsf',r);put('ly:rt',null);window.scrollTo(0,0);run()};
}

/* রুটিন চলছে (P-00, P-15, P-10…P-14, P-03…P-05, P-20, P-02, P-19, P-06…P-09) */
function run(){
 var R=routine(),today=ymd(Date.now()),lt=lastTopic(),due=LR.counts().today;
 var day=Math.max(1,diff(R.start,today)+1),late=0;
 if(lt&&day>=2){var la=ymd(lt.at),from=diff(R.start,la)>=0?la:add(R.start,-1);late=Math.max(0,diff(from,today)-1)}
 var rd=Math.min(R.d,Math.max(1,day-late)),cu=js('ly:hb'),cuOn=!!(late&&cu&&cu.cu===today);
 var end=dd(add(R.start,R.d-1+late));
 M.innerHTML='<h1 class="rv-h">বিসিএস প্রিলির রুটিন</h1>'+
 '<div class="rv-ln"><span>'+bn(R.d)+' দিনের রুটিন · শেষ হবে '+end+'</span><a href="#" id="rvCh">রুটিন বদলান</a></div>'+
 (late?'<section class="rv-ms" aria-label="এক দিন বাদ গেছে"><b>আপনার প্রস্তুতি '+bn(late)+' দিন পিছিয়েছে, শেষ হবে '+end+'।</b>'+
  '<p>এক দিন বাদ গেছে, ক্ষতি নেই। আজকের কাজটা করুন। সময় পেলে দুই দিনের কাজ এক দিনে করে পুষিয়ে নিন।</p>'+
  '<button type="button" class="rv-cu" id="rvCu" aria-pressed="'+cuOn+'">'+(cuOn?'ঠিক আছে, আজ দুই দিনের কাজ':'আজ দুই দিনের কাজ করব')+'</button></section>':'')+
 '<section class="rv-card" aria-label="আজকের কাজ"><div class="rv-ch"><h2>আজকের কাজ</h2><span id="rvMi"></span></div>'+
 '<p class="rv-tp" id="rvTp"></p><ol class="rv-ts" id="rvTs"></ol></section>'+
 '<section class="rv-sec" aria-label="দিনের হিসাব"><div class="rv-sh"><h2>দিনের হিসাব</h2><span>দিন '+bn(rd)+' / '+bn(R.d)+'</span></div>'+
 '<div class="rv-days" role="img" aria-label="'+bn(R.d)+' দিনের মধ্যে '+bn(rd-1)+' দিন শেষ, আজ '+bn(rd)+' নম্বর দিন">'+
 Array.from({length:R.d},function(_,i){var n=i+1;return '<i'+(n<rd?' class="d"':n===rd?' class="n"':'')+'>'+bn(n)+'</i>'}).join('')+'</div>'+
 '<p class="rv-nt">ভরাট: শেষ হয়েছে। গোলাপি বৃত্ত: আজ। খালি: সামনে।</p></section>'+
 '<section class="rv-why" aria-label="রিভিশন কেন"><h2>রিভিশন কেন সবার আগে</h2><p>আমার সবচেয়ে বড় ভুল ছিল রিভিশন না দেওয়া। পড়তাম, কিন্তু ফিরে দেখতাম না, তাই মনে থাকত না। এই রুটিনে তাই প্রতিটা ভুল ১, ৩ আর ৭ দিন পরে আবার আসে।</p></section>'+phases;
 $('rvCh').onclick=function(e){e.preventDefault();window.scrollTo(0,0);pre(R)};
 if($('rvCu'))$('rvCu').onclick=function(){put('ly:hb',cuOn?null:{cu:today});run()};
 var draw=function(S,t){
  var L=[],m=due/2;
  L.push({on:!due,u:'/account/mistakes/',t:'রিভিশন: পুরোনো ভুল',s:bn(due)+'টি প্রশ্ন; ১, ৩ আর ৭ দিন আগের ভুল'});
  if(t){var rt=js('ly:rt')||{},g=LT.progress(t),base=Math.min(rt.base||0,g.done),left=Math.max(0,t.n-base),n=Math.min(3,Math.ceil(left/10)),made=g.done-base;
   var ok=g.done>=t.n||made>=n*10;m+=Math.max(0,Math.min(n*10,left)-made)/2;
   L.push({on:ok,u:'/topic/?t='+encodeURIComponent(t.id)+'#round',t:'আজকের টপিকের প্রশ্ন',s:'১০টি করে '+bn(n||1)+' বার; একবার দাগালে উত্তর বদলায় না'});
   var sh=window.LY_TSHEET&&LY_TSHEET[t.id];
   if(sh){m+=sh.min||0;L.push({on:false,u:sh.u,t:'শিট পড়ুন',s:bn(sh.min||0)+' মিনিট; যে অংশে ভুল হয়েছে সেটা আগে'})}
   $('rvTp').textContent=S.name+': '+t.name}
  if(cuOn)L.push({lock:1,t:'দিন '+bn(rd+1)+'-এর কাজ',s:'ওপরের তিনটা শেষ হলে খুলবে; শেষ হলে শেষের তারিখ এক দিন এগিয়ে আসবে'});
  $('rvMi').textContent='দিন '+bn(rd)+' · প্রায় '+bn(Math.max(1,Math.ceil(m)))+' মিনিট';
  $('rvTs').innerHTML=L.map(function(x,i){var inn='<span class="rv-dot" aria-hidden="true">'+bn(i+1)+'</span><span class="rv-x"><b>'+esc(x.t)+'</b><small>'+esc(x.s)+'</small></span>';
   return '<li>'+(x.lock?'<div class="rv-lk">'+inn+'</div>':'<a href="'+esc(x.u)+'"'+(x.on?' class="on"':'')+'>'+inn+'</a>')+'</li>'}).join('')};
 draw(null,null);
 pick(lt,today).then(function(a){if(a)draw(a[0],a[1])}).catch(function(){});
}

/* আজকের টপিক: দিনে একবার ঠিক হয় ('ly:rt'), তারপর দিনভর একই */
function pick(lt,today){
 var rt=js('ly:rt');
 var keep=function(S,t){if(!rt||rt.day!==today||rt.tid!==t.id){rt={day:today,tid:t.id,base:LT.progress(t).done};put('ly:rt',rt)}return [S,t]};
 if(rt&&rt.day===today&&LT.subjectOf(rt.tid))return idx(LT.subjectOf(rt.tid)).then(function(S){var t=row(S,rt.tid);return t?[S,t]:null});
 var fromLast=lt?idx(LT.subjectOf(lt.id)).then(function(S){var t=row(S,lt.id);return t&&LT.progress(t).done<t.n?keep(S,t):null}).catch(function(){return null}):Promise.resolve(null);
 return fromLast.then(function(a){if(a)return a;
  return fetch('/subject/idx/exams.json').then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(E){
   var X=(E.exams||[]).filter(function(x){return x.id==='bcs'})[0];if(!X)return null;
   var ids=(X.t||[]).slice().sort(function(a,b){return a[2]-b[2]||b[1]-a[1]||a[0]-b[0]}).map(function(r){return E.topics[r[0]]});
   var step=function(i){if(i>=ids.length)return null;var s=LT.subjectOf(ids[i]);if(!s)return step(i+1);
    return idx(s).then(function(S){var t=row(S,ids[i]);return t&&LT.progress(t).done<t.n?keep(S,t):step(i+1)})};
   return step(0)})})
}

if(routine())run();else pre(null);
})();
