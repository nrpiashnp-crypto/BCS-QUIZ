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
 if(full(A))go(4,false);
});
})();
