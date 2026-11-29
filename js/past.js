/* বিগত বছরের প্রশ্ন (/exams/, খ-১১-এর আগে /exams/v2/; কাজ খ-৩, নকশা FinalPast)।
   তালিকা শুধু পড়া: /bcs/data/catalog.json আর /jobs/data/catalog.json। দলের সংখ্যা সেখান থেকে গোনা, হাতে লেখা নয়।
   দল (?g=): bcs; bank = gb+pb; primary = teacher/dpe; other = gov, psc, bar, teacher/ntrca। */
(function(){
'use strict';
var d=document,$=function(i){return d.getElementById(i)};
var bn=function(n){return String(n).replace(/[0-9]/g,function(x){return '০১২৩৪৫৬৭৮৯'[x]})};
var en=function(s){return String(s).replace(/[০-৯]/g,function(x){return '০১২৩৪৫৬৭৮৯'.indexOf(x)})};
var esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var STEP=7,MORE=20;
var G={
 bcs:{ph:'পরীক্ষা খুঁজুন, যেমন ‘৪৫তম’'},
 bank:{ph:'পরীক্ষা খুঁজুন, যেমন ‘সোনালী ব্যাংক’'},
 primary:{ph:'পরীক্ষা খুঁজুন, যেমন ‘২০২৪’'},
 other:{ph:'পরীক্ষা খুঁজুন, যেমন ‘রেলওয়ে’'}
};
/* X-05 (বিসিএস) আর X-06 = R-06 (বাকি তিন দল), copy-final.md থেকে হুবহু */
var NOTE_BCS='বিসিএসের রুটিন আছে। রোজ কী পড়বেন, সেটা ঠিক করে নিতে চাইলে <a href="/plan/bcsf/">রুটিন দেখুন</a>';
var NOTE_R06='এই পরীক্ষার রুটিন এখনো তৈরি হয়নি। আগে বিগত বছরের প্রশ্নগুলো দেখুন। প্রশ্নব্যাংক পড়লে আপনি নিজেই বুঝবেন হাতে কী আছে।';
var L={bcs:[],bank:[],primary:[],other:[]},cur='bcs',shown=STEP,ready=0;

function done(k){try{var h=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(h)&&h.length>0}catch(e){return false}}
function grpOf(e){if(e.cat==='gb'||e.cat==='pb')return 'bank';if(e.cat==='teacher')return e.org==='dpe'?'primary':'other';return 'other'}
function key(e){return (e.year==='misc'?'0000':e.year)+'|'+(e.date||'')}

function fromBcs(e){
 return {t:e.title,y:e.year,n:e.n,m:e.time,part:false,
  read:'/bcs/'+e.no+'/',go:'/bcs/#/x/'+e.id,done:done('bcs-'+e.id),
  s:(e.title+' '+e.no+' '+e.year).toLowerCase(),o:-e.no};
}
function fromJob(e,i){
 var t=e.orgbn+': '+e.postbn+(e.title&&e.title!==e.postbn?' ('+e.title+')':'');
 return {t:t,y:e.year,n:e.n,m:e.time,part:!e.full,
  read:e.n>=10?'/jobs/'+e.id+'/':'/jobs/#/x/'+e.id,go:'/jobs/#/x/'+e.id,done:done('job-'+e.id),
  s:(t+' '+e.year+' '+e.id).toLowerCase(),k:key(e),i:i};
}
function meta(r){
 var a=[r.y==='misc'?'বিবিধ':bn(r.y),bn(r.n)+'টি প্রশ্ন'+(r.part?' · আংশিক':'')];
 if(r.m)a.push(bn(r.m)+' মিনিট');
 return a.join(' · ');
}
function row(r){
 return '<li><div class="px-hd"><b>'+esc(r.t)+'</b>'+(r.done?'<span class="px-dn">শেষ</span>':'')+'</div>'+
  '<div class="px-mt">'+meta(r)+'</div>'+
  '<div class="px-bt"><a href="'+r.read+'">উত্তরসহ পড়ুন</a><a href="'+r.go+'">পরীক্ষা দিন</a></div></li>';
}
function render(){
 var q=en($('q').value.trim().toLowerCase()),all=L[cur],list=all;
 if(q){var w=q.split(/\s+/);list=all.filter(function(r){var s=en(r.s);return w.every(function(x){return s.indexOf(x)>=0})})}
 var n=q?list.length:Math.min(shown,list.length);
 $('ls').innerHTML=list.slice(0,n).map(row).join('');
 $('none').hidden=!(ready&&q&&!list.length);
 var rest=list.length-n,m=$('more');
 m.hidden=!(rest>0);if(rest>0)m.textContent='আরও '+bn(rest)+'টি পরীক্ষা দেখুন';
}
function pick(g,keepQ){
 if(!G[g])g='bcs';cur=g;shown=STEP;
 [].forEach.call($('grp').querySelectorAll('button'),function(b){b.setAttribute('aria-pressed',b.getAttribute('data-g')===g?'true':'false')});
 $('q').placeholder=G[g].ph;if(!keepQ)$('q').value='';
 $('nt').innerHTML=g==='bcs'?NOTE_BCS:NOTE_R06;
 try{var u=new URL(location.href);if(g==='bcs')u.searchParams.delete('g');else u.searchParams.set('g',g);history.replaceState(null,'',u.pathname+u.search+u.hash)}catch(e){}
 render();
}
function counts(){
 [].forEach.call($('grp').querySelectorAll('button'),function(b){var k=b.getAttribute('data-g');b.querySelector('small').textContent=bn(L[k].length)+'টি পরীক্ষা'});
}
function get(u){return fetch(u).then(function(r){if(!r.ok)throw new Error(u);return r.json()})}

function init(){
 var g=(location.search.match(/[?&]g=(\w+)/)||[])[1]||'bcs';
 $('grp').addEventListener('click',function(ev){var b=ev.target.closest('button[data-g]');if(b)pick(b.getAttribute('data-g'))});
 $('q').addEventListener('input',render);
 $('more').addEventListener('click',function(){shown+=MORE;render()});
 pick(g,true);
 Promise.all([get('/bcs/data/catalog.json'),get('/jobs/data/catalog.json')]).then(function(x){
  L.bcs=x[0].exams.map(fromBcs).sort(function(a,b){return a.o-b.o});
  x[1].exams.forEach(function(e,i){L[grpOf(e)].push(fromJob(e,i))});
  ['bank','primary','other'].forEach(function(k){L[k].sort(function(a,b){return a.k<b.k?1:a.k>b.k?-1:a.i-b.i})});
  ready=1;counts();render();
 }).catch(function(){
  $('ls').innerHTML='';$('none').hidden=false;$('none').textContent='তালিকা আনা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।';
 });
}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',init);else init();
})();
