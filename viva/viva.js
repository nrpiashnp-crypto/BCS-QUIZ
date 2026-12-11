/* ভাইভা অভিজ্ঞতার তালিকা (/viva/<ভাগ>/)। ডেটা viva/data/ থেকে, tools/viva_build.py বানায়। */
(function(){
  var root=document.getElementById('vv'); if(!root) return;
  var sel=document.getElementById('vv-g'), qin=document.getElementById('vv-q'), cad=document.getElementById('vv-c'),
      list=document.getElementById('vv-l'), more=document.getElementById('vv-m'), info=document.getElementById('vv-i');
  var G=JSON.parse(root.getAttribute('data-groups')), cache={}, shown=0, cur=null, items=[], STEP=15;
  var bn=function(n){return String(n).replace(/\d/g,function(d){return '০১২৩৪৫৬৭৮৯'[d]})};
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function chunk(g,i){var k=g.id+'-'+i; if(!cache[k]) cache[k]=fetch('/viva/data/g/'+k+'.json').then(function(r){return r.json()}); return cache[k]}
  function card(e,n){
    var bits=[];
    if(e.e)bits.push(e.e+' বিসিএস');
    if(e.s)bits.push('বিষয় '+esc(e.s));
    if(e.c)bits.push('পছন্দ '+e.c.join(', '));
    if(e.t)bits.push('কারিগরি/পেশাগত');
    if(e.m)bits.push('বোর্ড '+e.m);
    var q=e.q.map(function(r){
      var m='';
      if(r.s===0)m=' <span class="vv-no">পারেননি</span>'; else if(r.s===2)m=' <span class="vv-no">আংশিক</span>';
      var ans='';
      if(r.u)ans+='<div class="vv-u"><b>প্রার্থী:</b> '+esc(r.u)+'</div>';
      if(r.a)ans+='<div class="vv-a"><b>সম্ভাব্য উত্তর:</b> '+esc(r.a)+'</div>';
      return '<li>'+(r.c?'<span class="vv-ch">চেয়ারম্যান:</span> ':'')+esc(r.t)+m+ans+'</li>'}).join('');
    return '<details class="vv-e"><summary><b>অভিজ্ঞতা '+bn(n)+'</b><span>'+(bits.length?bits.join('; ')+'। ':'')+bn(e.q.length)+'টা প্রশ্ন</span></summary><ol>'+q+'</ol></details>';
  }
  function match(e){
    var c=cad&&cad.value;
    if(c==='t'){if(!e.t)return false}else if(c&&!(e.c&&e.c.indexOf(c)>-1))return false;
    var s=qin.value.trim(); if(!s)return true;
    return e.q.some(function(r){return r.t.indexOf(s)>-1||(r.a&&r.a.indexOf(s)>-1)||(r.u&&r.u.indexOf(s)>-1)})||(e.s&&e.s.indexOf(s)>-1);
  }
  var data=[],next=1,gen=0;
  function filtering(){return !!(qin.value.trim()||(cad&&cad.value))}
  function fill(n){ // দরকার হলে পরের ভাগ নামায়; n=Infinity হলে সব
    var g=cur,my=gen;
    if(next>g.k||items.length>=n)return Promise.resolve();
    return chunk(g,next).then(function(a){if(my!==gen)return;a.forEach(function(e){data.push(e);if(match(e))items.push([e,data.length])});next++;return fill(n)});
  }
  function paint(){
    var part=items.slice(shown,shown+STEP);
    list.insertAdjacentHTML('beforeend',part.map(function(x){return card(x[0],x[1])}).join(''));
    shown+=part.length;
    more.hidden=shown>=items.length&&next>cur.k;
    var tot=filtering()?items.length:cur.n;
    info.textContent=tot?bn(tot)+'টা অভিজ্ঞতা'+(filtering()?' মিলেছে':''):'কিছু পাওয়া যায়নি। অন্য শব্দে খুঁজে দেখুন।';
    var s=qin.value.trim();
    if(s)list.querySelectorAll('details:not(.seen)').forEach(function(d){d.classList.add('seen');if(d.querySelector('ol').textContent.indexOf(s)>-1)d.open=true});
  }
  function load(){
    cur=G[sel.value];gen++;data=[];items=[];next=1;shown=0;list.innerHTML='';info.textContent='আসছে…';more.hidden=true;
    var my=gen;
    fill(filtering()?Infinity:STEP).then(function(){if(my===gen)paint()}).catch(function(){info.textContent='লোড হয়নি। নেট দেখে আবার চেষ্টা করুন।'});
  }
  function showMore(){var my=gen;more.disabled=true;fill(shown+STEP).then(function(){more.disabled=false;if(my===gen)paint()})}
  var h=location.hash.slice(1); G.forEach(function(g,i){if(g.id===h)sel.value=i});
  sel.addEventListener('change',function(){history.replaceState(null,'','#'+G[sel.value].id);load()});
  var t;qin.addEventListener('input',function(){clearTimeout(t);t=setTimeout(load,300)});
  if(cad)cad.addEventListener('change',load);
  more.addEventListener('click',showMore);
  load();
})();
