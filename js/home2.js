/* নতুন হোম, প্রথমবার (কাজ খ-১, নকশা FinalHome): বিসিএস → ৩ প্রশ্ন → ফল।
   বাকি তিন পরীক্ষা সাধারণ লিংক (বিগত বছরের প্রশ্নের দল), এখানে কিছু করার নেই।
   উত্তর এই ফোনে: localStorage['ly:home'] = {q1,q2,q3} (বিকল্পের সূচক, ০ থেকে); topic/index.html q3 পড়ে।
   তিন উত্তর আগে থেকে থাকলে পাতা খুললেই ফল। লেখা copy-final.md: Q-01…Q-04, R-00…R-03গ। */
(function(){
var d=document,$=function(i){return d.getElementById(i)};
var bn=function(n){return String(n).replace(/[0-9]/g,function(x){return '০১২৩৪৫৬৭৮৯'[x]})};
var K=['ক','খ','গ','ঘ'];
var QS=[
 ['পরীক্ষার আগে হাতে কত দিন আছে?',['৫০ দিনের মতো','১০০ দিনের মতো','১৫০ দিন বা তার বেশি','এখনো জানি না']],
 ['রোজ কতক্ষণ পড়তে পারবেন?',['এক ঘণ্টার কম','এক থেকে দুই ঘণ্টা','তিন ঘণ্টা বা তার বেশি']],
 ['বিগত বছরের প্রশ্ন আগে পড়েছেন?',['এখনো পড়িনি','কিছুটা পড়েছি','পুরোটা একবার শেষ করেছি']]];
/* "এখনো জানি না" হলে ১০০ দিন (নকশার মতো) */
var DAYS=[50,100,150,100];
var L1=['আগে বিগত বছরের প্রশ্নগুলো দেখা দরকার। ওগুলো পড়লেই বোঝা যায় কোথা থেকে কতটা আসে। রুটিনের প্রতিদিনের কাজে তাই প্রশ্ন আগে রেখেছি।',
 'কিছুটা পড়েছেন, ভালো। যেটুকু বাকি, রুটিন সেটা প্রতিদিনের কাজে ভাগ করে দেবে।',
 'প্রশ্নব্যাংক একবার শেষ করেছেন, এখন দরকার রিভিশন। রুটিনে আগের ভুলগুলো ১, ৩ আর ৭ দিন পরে আবার আসবে।'];
var L2=['রোজ এক ঘণ্টার কম সময় পেলে দিনে একটা টপিকই যথেষ্ট। সময় কম পড়লে পরে দিন বাড়িয়ে নিতে পারবেন।',
 'রোজ এক-দুই ঘণ্টায় দিনের কাজ শেষ হয়ে যাবে। একদিন বাদ গেলে রুটিন নিজে এক দিন পিছিয়ে নেবে।',
 'রোজ তিন ঘণ্টা পেলে দিনের কাজের পরে আগের ভুলগুলোও দেখে নিতে পারবেন।'];
function get(){try{var v=JSON.parse(localStorage.getItem('ly:home'));return v&&typeof v==='object'?v:{}}catch(e){return {}}}
function put(v){try{localStorage.setItem('ly:home',JSON.stringify(v))}catch(e){}}
var A=get(),step=0;
function ok(v,n){return typeof v==='number'&&v>=0&&v<n}
function full(a){return ok(a.q1,4)&&ok(a.q2,3)&&ok(a.q3,3)}
function show(id){['pick','ask','res'].forEach(function(x){$(x).hidden=x!==id})}
function go(s,focus){step=s;
 if(s===0){show('pick');if(focus)$('exBcs').focus();return}
 if(s===4){show('res');
  $('rT').textContent=bn(DAYS[A.q1])+' দিনের রুটিন দিয়ে শুরু করুন';
  $('r1').textContent=L1[A.q3];$('r2').textContent=L2[A.q2];
  if(focus)$('rT').focus();return}
 show('ask');var q=QS[s-1];
 $('stT').textContent='প্রশ্ন '+bn(s)+' / ৩';
 [].forEach.call($('pip').children,function(p,k){p.className=k+1<s?'d':k+1===s?'c':''});
 $('qT').textContent=q[0];
 var cur=A['q'+s];
 $('opts').innerHTML=q[1].map(function(t,k){return '<button type="button" data-k="'+k+'"'+(cur===k?' aria-pressed="true"':'')+'><span class="hm-k" aria-hidden="true">'+K[k]+'</span><span class="hm-t"><b>'+t+'</b></span></button>'}).join('');
 if(focus)$('qT').focus()}
d.addEventListener('DOMContentLoaded',function(){
 if(!$('pick'))return;
 $('exBcs').addEventListener('click',function(e){e.preventDefault();go(1,true)});
 $('opts').addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button[data-k]');if(!b)return;
  A['q'+step]=+b.getAttribute('data-k');
  /* পরের ধাপের পুরোনো উত্তর মুছে নয়, রেখে দিই; শেষ ধাপে তিনটাই আছে */
  put({q1:A.q1,q2:A.q2,q3:A.q3});
  go(step<3?step+1:4,true)});
 $('back').addEventListener('click',function(){go(step-1,true)});
 $('again').addEventListener('click',function(){go(1,true)});
 $('bGoal').addEventListener('click',function(){d.body.classList.remove('hb-on');$('bk').hidden=true;go(1,true)});
 $('bCu').addEventListener('click',function(){var on=this.getAttribute('aria-pressed')!=='true';
  try{localStorage.setItem('ly:hb',JSON.stringify(on?{cu:ymd(Date.now())}:{}))}catch(e){}
  BK&&BK()});
 if(full(A))go(4,false);
 if(had())need(function(){BK=backHome;BK()});
 courseLine();
});
/* চালু সাজানো কোর্স থাকলে হোমের ওপরে এক লাইন (কাজ ক-৫): lc_course = {st, rs, on} (course/index.html)।
   js/course.js আনা হয় না; দেখা শেষ = নতুন দেখা (st.dn-এর যোগ) / st.tot। কিছু ভাঙলে চুপচাপ বাদ। */
function courseLine(){try{
 var c=JSON.parse(localStorage.getItem('lc_course')||'null'),st=c&&c.on&&c.st;if(!st||!st.tot||!st.dn)return;
 var seen=0;st.dn.forEach(function(x){seen+=x||0});
 var a=d.createElement('a');a.href='/course/';a.className='hb-crs';
 a.style.cssText='display:flex;align-items:center;min-height:48px;margin:0 0 8px;padding:6px 12px;border-left:3px solid #c8326a;background:#fffdf7;color:#13294b;text-decoration:none';
 a.innerHTML='<span>আপনার কোর্স: দেখা শেষ <b>'+bn(Math.floor(seen*100/st.tot))+'%</b>। আজকের কাজ দেখুন →</span>';
 var m=d.querySelector('main');if(m)m.insertBefore(a,m.firstChild);
}catch(e){}}

/* ---- ফিরে এলে (কাজ খ-২, নকশা FinalHomeBack; লেখা copy-final.md: B-01…B-12, P-10…P-13) ----
   ফোনের স্মৃতি: রুটিন 'lb:bcsf' = {d, start} (plan/bcsf/flex.js); টপিকের অগ্রগতি 'subj:v2' (js/topic.js, t.at = শেষ উত্তরের সময়);
   ভুলের খাতা 'subj:w' (js/rev.js); লগইন 'lb:u' (js/account.js)। কিছুই না থাকলে প্রথমবারের হোম, js/topic.js আর js/rev.js আনাই হয় না।
   অবস্থা: (১) রুটিনে আছেন (২) রুটিনে, দিন বাদ গেছে (৩) তার ওপর "আজ দুই দিনের কাজ" বাছা ('ly:hb' = {cu:<আজ>}) (৪) শুধু অনুশীলন (৫) লগইন করা (B-09)।
   দিন বাদ যাওয়ার নিয়ম: রুটিনের রোজের কাজের হিসাব এখনো কোথাও জমা হয় না, তাই শেষ উত্তরের দিন (t.at) ধরা হয় —
   রুটিন শুরুর পরে গতকাল বা আজ কোনো উত্তর না থাকলে যত দিন ফাঁকা, তত দিন পিছিয়েছে। কোনো উত্তরই না থাকলে "বাদ" ধরা হয় না।
   আজকের কাজের মিনিট: প্রতিটা প্রশ্ন আধা মিনিট (T-05: ১০টি প্রশ্ন প্রায় ৫ মিনিট)। */
var BK=null;
var MON=['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'];
function ymd(t){var x=new Date(t);return x.getFullYear()+'-'+('0'+(x.getMonth()+1)).slice(-2)+'-'+('0'+x.getDate()).slice(-2)}
function pd(s){var p=String(s).split('-');return new Date(+p[0],+p[1]-1,+p[2],12).getTime()}
function diff(a,b){return Math.round((pd(b)-pd(a))/864e5)}
function add(s,n){return ymd(pd(s)+n*864e5)}
function dd(s){var p=String(s).split('-');return bn(+p[2])+' '+MON[+p[1]-1]+' '+bn(p[0])}
function js(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function routine(){var r=js('lb:bcsf');return r&&r.d&&r.start?r:null}
function had(){try{return !!(routine()||localStorage.getItem('subj:v2')||localStorage.getItem('subj:v1')||localStorage.getItem('subj:w'))}catch(e){return false}}
function need(cb){var n=0,L=[['LT','/js/topic.js'],['LR','/js/rev.js']];
 L.forEach(function(x){if(window[x[0]]){if(++n===2)cb();return}
  var e=d.createElement('script');e.src=x[1];e.onload=function(){if(++n===2)cb()};d.head.appendChild(e)})}
var IDX={};
function idx(s){if(!IDX[s])IDX[s]=fetch('/subject/idx/'+s+'.json').then(function(r){if(!r.ok)throw 0;return r.json()});return IDX[s]}
/* শেষ ছোঁয়া টপিক: t.at সবচেয়ে বড়, শেষ না হওয়া আগে (শেষ হওয়াটা কাজে দেখানোর মানে নেই) */
function lastTopic(){var P=LT.state(),best=null;
 Object.keys(P.t||{}).forEach(function(k){var t=P.t[k];if(t&&t.at&&LT.subjectOf(k)&&(!best||t.at>best.at))best={id:k,at:t.at}});
 return best}
function backHome(){
 var R=routine(),lt=lastTopic(),due=LR.counts().today,today=ymd(Date.now());
 if(!R&&!lt){return}
 var b=d.body;b.classList.add('hb-on');$('bk').hidden=false;
 ['pick','ask','res'].forEach(function(x){$(x).hidden=true});
 $('bDt').textContent=dd(today);
 var u=js('lb:u'),nm=u&&(u.name||u.n);
 $('bLi').hidden=!!u;$('bLo').hidden=!u;
 if(u)$('bLo').textContent=(nm?nm+', ':'')+'আপনার অগ্রগতি সব ফোনে থাকছে।';
 $('bPr').hidden=!!R;$('bTs').hidden=!R;$('bBub').hidden=!!R;$('bMs').hidden=true;
 var rv=due?'আগে পুরোনো '+bn(due)+'টা ভুল দেখে নিন, তারপর নতুন পড়া।':'';
 if(R){
  var day=Math.max(1,diff(R.start,today)+1),late=0;
  if(lt&&day>=2){var la=ymd(lt.at),from=diff(R.start,la)>=0?la:add(R.start,-1);late=Math.max(0,diff(from,today)-1)}
  var rd=Math.max(1,day-late),cuOn=false,cu=js('ly:hb');
  if(late)cuOn=!!(cu&&cu.cu===today);
  $('bHi').textContent=late?'এক দিন বাদ গেছে, ক্ষতি নেই। আজকের কাজটা করুন। সময় পেলে দুই দিনের কাজ এক দিনে করে পুষিয়ে নিন।'
   :('আজ আপনার রুটিনের '+bn(rd)+' নম্বর দিন।'+(rv?' '+rv:''));
  var T=[],m=0;
  if(due){T.push('রিভিশন: পুরোনো '+bn(due)+'টি ভুল');m+=due/2}
  $('bTs').innerHTML='';
  $('bT').textContent='দিন '+bn(rd)+', '+bn(R.d)+' দিনের রুটিন';
  $('bSub').textContent='বিসিএস প্রিলি';
  $('bGo').textContent='আজকের কাজ শুরু করুন';$('bGo').href='/plan/bcsf/';
  if(late){$('bMs').hidden=false;
   $('bMsT').textContent='আপনার প্রস্তুতি '+bn(late)+' দিন পিছিয়েছে, শেষ হবে '+dd(add(R.start,R.d-1+late))+'।';
   $('bCu').setAttribute('aria-pressed',cuOn?'true':'false');
   $('bCu').textContent=cuOn?'ঠিক আছে, আজ দুই দিনের কাজ':'আজ দুই দিনের কাজ করব'}
  var draw=function(name){
   var L=T.slice();if(name){L.push(name+': ১০টি করে প্রশ্ন');m+=5}
   if(cuOn)L.push(['দিন '+bn(rd+1)+'-এর কাজ','ওপরের তিনটা শেষ হলে খুলবে']);
   $('bLb').textContent='আজকের কাজ'+(m?' · প্রায় '+bn(Math.ceil(m))+' মিনিট':'');
   $('bTs').hidden=!L.length;
   $('bTs').innerHTML=L.map(function(x){return '<li><i aria-hidden="true"></i><span>'+(typeof x==='string'?x:x[0]+'<small>'+x[1]+'</small>')+'</span></li>'}).join('')};
  draw('');
  if(lt)idx(LT.subjectOf(lt.id)).then(function(S){var t=S.t.filter(function(x){return x.id===lt.id})[0];
   if(t&&LT.progress(t).done<t.n)draw(t.name)}).catch(function(){});
  return}
 /* শুধু অনুশীলন */
 $('bLb').textContent='যেখানে থেমেছিলেন';
 $('bT').textContent='';$('bSub').textContent='';$('bBub').innerHTML='';
 $('bGo').href='/topic/?t='+encodeURIComponent(lt.id)+'#round';$('bGo').textContent='চালিয়ে যান';
 $('bRv').hidden=!due;$('bRvT').textContent='রিভিশন বাকি: পুরোনো '+bn(due)+'টি ভুল';
 $('bHi').textContent='';
 idx(LT.subjectOf(lt.id)).then(function(S){var t=S.t.filter(function(x){return x.id===lt.id})[0];if(!t)throw 0;
  var g=LT.progress(t);
  $('bHi').textContent='গতবার '+t.name+'-এ থেমেছিলেন।'+(due?' আগে পুরোনো '+bn(due)+'টা ভুল দেখে নিলে ভালো হয়।':'');
  $('bT').textContent=t.name;
  $('bSub').textContent=S.name+' · '+bn(g.done)+'টি প্রশ্ন হয়েছে';
  $('bBub').setAttribute('aria-label','দশ ভাগের '+bn(g.bubbles)+' ভাগ হয়েছে');
  $('bBub').innerHTML=Array.from({length:10},function(_,k){return '<i'+(k<g.bubbles?' class="d"':'')+'></i>'}).join('');
  if(g.done<t.n)$('bGo').textContent='চালিয়ে যান, '+bn(g.done+1)+' নম্বর থেকে'}).catch(function(){
  $('bHi').textContent=due?'আগে পুরোনো '+bn(due)+'টা ভুল দেখে নিলে ভালো হয়।':'';$('bT').textContent='টপিকের পাতায় ফিরুন'})
}
})();
