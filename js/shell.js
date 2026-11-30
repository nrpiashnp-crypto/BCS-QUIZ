/* নতুন খোলস: মাথা (সকল সেবা + লিয়ানা বুকস), পথের চিহ্ন, সকল সেবা মেনু, নিচের পটি।
   সবার জন্য চালু (খ-১০; js/omr.js ডাকে); পুরোনো মাথা চাইলে ?shell=0 (ফোনে মনে থাকে), আবার ?shell=1। js/omr.js ডাকে।
   প্রশ্ন বা পরীক্ষা চলার সময় পটি থাকে না (#exam, #prac, #run দেখা গেলে, বা /subject/q/, /game/play/)।
   পাতা নিজে চাইলে: LS.tab(false) পটি লুকায়, LS.tab(true) দেখায়, LS.tab(null) আবার নিজে ঠিক করে। LS.open()/LS.close() মেনু।
   লেখা: copy-final.md (M-01, M-01ক, M-02, M-03, M-04, M-05, N-01, N-02, H-21…H-31, H-37)। */
(function(){
if(window.LS)return;
var d=document,H=d.documentElement,B=d.body;if(!B)return;
H.classList.add('ly-shell');
var bn=function(n){return String(n).replace(/[0-9]/g,function(x){return '০১২৩৪৫৬৭৮৯'[x]})};
var esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var P=location.pathname;
/* [নাম, ছোট লেখা, [[লেখা, ঠিকানা, চলছে?]…]] */
var G=[
 ['রুটিন','প্রতিদিনের পড়া ঠিক করে দেওয়া',[['বিসিএস প্রিলি (৫০, ১০০ বা ১৫০ দিন)','/plan/bcsf/'],['নিজের মতো প্রস্তুতি (যেকোনো পরীক্ষা বা বিষয়)','/custom/'],['পেট্রোবাংলা','/petrobangla/',1],['সাব-রেজিস্ট্রার','/running/sub-registrar/',1],['প্রস্তুতি যাচাই: আমি কোথায় আছি?','/plan/']]],
 ['বিষয়ভিত্তিক প্রস্তুতি','১৩ বিষয়, অধ্যায় আর টপিক ধরে প্রশ্ন',[['সব বিষয় একসাথে','/subject/'],['সাম্প্রতিক বিষয়াবলি','/subject/samprotik/'],['বাংলা','/subject/bangla/'],['ইংরেজি','/subject/english/'],['বাংলাদেশ বিষয়াবলি','/subject/bangladesh/'],['আন্তর্জাতিক বিষয়াবলি','/subject/international/'],['ভূগোল ও পরিবেশ','/subject/geography/'],['সাধারণ বিজ্ঞান','/subject/science/'],['কম্পিউটার ও তথ্যপ্রযুক্তি','/subject/ict/'],['গাণিতিক যুক্তি','/subject/math/'],['মানসিক দক্ষতা','/subject/mental/'],['নৈতিকতা ও সুশাসন','/subject/ethics/'],['আইন','/subject/law/'],['অর্থনীতি','/subject/economics/'],['চাকরির বিজ্ঞান','/job-science/'],['আইটি প্রস্তুতি','/it/'],['ভিডিও ক্লাস (ফ্রি, YouTube-এ)','/videos/']]],
 ['বিগত বছরের প্রশ্ন','পুরো প্রশ্নপত্র, জব সলিউশন',[['বিসিএস (১০ম–৫০তম)','/bcs/'],['ব্যাংক','/exams/?g=bank'],['প্রাথমিক শিক্ষক','/exams/?g=primary'],['অন্য সরকারি চাকরি','/exams/?g=other']]],
 ['অনুশীলন ও খেলা','রোজের প্রশ্ন, বন্ধুর সঙ্গে পরীক্ষা',[['আজকের প্রশ্ন','/today/'],['মুখোমুখি: বন্ধুর সঙ্গে পরীক্ষা','/challenge/'],['দলের পরীক্ষা','/group/'],['চাকরির গেম','/game/'],['ভুলের খাতা','/account/mistakes/']]],
 ['লিখিত ও ভাইবা','প্রিলির পরের ধাপ',[['লিখিত পরীক্ষার প্রস্তুতি','/written/'],['ভাইবার প্রস্তুতি','/viva/']]],
 ['সাম্প্রতিক সংবাদ','পরীক্ষার জন্য দিনের খবর',[['আজকের গুরুত্বপূর্ণ সংবাদ','/news/'],['ই-পেপার পড়ুন','/epaper/'],['ফ্যাক্ট চেক','/fact/']]],
 ['নিয়োগ বিজ্ঞপ্তি','চলমান চাকরির খবর',[['চলমান নিয়োগ বিজ্ঞপ্তি','/circular/'],['আমার চাকরি','/myjobs/']]],
 ['লিয়ানা বই ও লেখক','বই, ফ্রি অধ্যায়, লেখককে প্রশ্ন',[['লিয়ানা বিজ্ঞান','/book/'],['লিয়ানা আন্তর্জাতিক বিষয়াবলি','/sample/international/'],['ফ্রি অধ্যায়','/sample/sound/'],['লেখক পরিচিতি','/home-old/#author'],['লেখককে প্রশ্ন করুন','/home-old/#author']]]
];
var FOOT=[['সাধারণ জিজ্ঞাসা','/home-old/#faq'],['যোগাযোগ','/home-old/#contact'],['অ্যাপ বসান','/app/'],['গোপনীয়তা','/privacy/']];
/* পথের চিহ্নের দরজা: ঠিকানার শুরু → [দরজা, দরজার ঠিকানা] */
var SCI='sound light heat electricity magnet matter acid air water earth food plants biology genetics human-body disease measure metals modern polymer make science'.split(' ');
var DOOR=[
 [/^\/(plan|running|petrobangla|prep|pilot|custom)\//,'রুটিন','/plan/bcsf/'],
 [/^\/(subject|topic|job-science|it|videos)\//,'বিষয়ভিত্তিক প্রস্তুতি','/subject/'],
 [new RegExp('^/('+SCI.join('|')+')/'),'বিষয়ভিত্তিক প্রস্তুতি','/subject/'],
 [/^\/(exams|bcs|jobs|questions)\//,'বিগত বছরের প্রশ্ন','/exams/'],
 [/^\/(today|group|challenge|c|game)\//,'অনুশীলন ও খেলা','/today/'],
 [/^\/(written|viva)\//,'লিখিত ও ভাইবা','/written/'],
 [/^\/(news|epaper|fact)\//,'সাম্প্রতিক সংবাদ','/news/'],
 [/^\/(circular|myjobs)\//,'নিয়োগ বিজ্ঞপ্তি','/circular/'],
 [/^\/(book|sample)\//,'লিয়ানা বই ও লেখক','/book/'],
 [/^\/account\//,'আমার পাতা','/account/']
];
var TAB=[['হোম','/','<path d="M4 11l8-7 8 7v9h-5v-6h-6v6H4z"/>'],
 ['বিষয়ভিত্তিক','/subject/','<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M9 9h6M9 13h6"/>'],
 ['বিগত প্রশ্ন','/exams/','<rect x="5" y="3" width="14" height="18" rx="1.5"/><circle cx="9.5" cy="9" r="1.4"/><circle cx="14.5" cy="9" r="1.4" fill="currentColor"/><circle cx="9.5" cy="14.5" r="1.4" fill="currentColor"/><circle cx="14.5" cy="14.5" r="1.4"/>'],
 ['আমার পাতা','/account/','<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5"/>']];
var QK=[['রুটিন','/plan/bcsf/','<rect x="4" y="5" width="16" height="15" rx="1.5"/><path d="M4 10h16M9 3v4M15 3v4"/><path d="M8.5 14.5l2 2 4-4"/>'],
 ['বিষয়ভিত্তিক','/subject/','<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M9 9h6M9 13h6"/>'],
 ['বিগত প্রশ্ন','/exams/','<rect x="5" y="3" width="14" height="18" rx="1.5"/><circle cx="9.5" cy="9" r="1.4"/><circle cx="14.5" cy="9" r="1.4"/><path d="M8.5 15h7"/>'],
 ['ভুলের খাতা','/account/mistakes/','<path d="M6 3h9l4 4v14H6z"/><path d="M10 11l4 4M14 11l-4 4"/>'],
 ['সাম্প্রতিক সংবাদ','/news/','<rect x="3" y="5" width="15" height="15" rx="1.5"/><path d="M18 9h3v9a2 2 0 01-2 2"/><path d="M7 9h7M7 13h7M7 16h4"/>'],
 ['নিয়োগ বিজ্ঞপ্তি','/circular/','<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16.5 9a4 4 0 010 6M19 6.5a7.5 7.5 0 010 11"/>'],
 ['লিখিত','/written/','<path d="M15.5 4.5l4 4L9 19H5v-4z"/><path d="M13 7l4 4"/>'],
 ['ভাইবা','/viva/','<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>']];
var ICO=function(p,w,c,sw){return '<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="'+c+'" stroke-width="'+(sw||2)+'" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>'};
var door=null;for(var i=0;i<DOOR.length;i++)if(DOOR[i][0].test(P)){door=DOOR[i];break}

/* মাথা */
var h=d.createElement('header');h.className='lys-h';
h.innerHTML='<button type="button" class="lys-mb" aria-haspopup="dialog" aria-expanded="false" aria-controls="lys-ov" aria-label="সকল সেবার মেনু খুলুন">'+ICO('<path d="M4 7h16M4 12h16M4 17h10"/>',18,'#e0b45c',2.2)+'সকল সেবা</button><a class="lys-nm" href="/" aria-label="লিয়ানা বুকস, হোমে যান">লিয়ানা বুকস</a>';
/* হোমে নামের নিচে এক লাইন (H-00): <body data-shell-sub="…"> */
var sub=B.getAttribute('data-shell-sub');if(sub){h.classList.add('lys-hs');h.lastChild.innerHTML='<span>লিয়ানা বুকস</span><small>'+esc(sub)+'</small>'}
/* বড় পর্দায় (৯০০+) মাথায় সরাসরি পথ; ফোনে লুকানো (css) */
var DN=[['বিষয়ভিত্তিক','/subject/'],['বিগত প্রশ্ন','/exams/'],['রুটিন','/plan/bcsf/'],['নিজের মতো প্রস্তুতি','/custom/'],['সাম্প্রতিক সংবাদ','/news/'],['নিয়োগ বিজ্ঞপ্তি','/circular/']];
var dn=d.createElement('nav');dn.className='lys-dn';dn.setAttribute('aria-label','প্রধান পথ');
dn.innerHTML=DN.map(function(x){return '<a href="'+x[1]+'"'+(P.indexOf(x[1])===0?' aria-current="page"':'')+'>'+x[0]+'</a>'}).join('')+
 '<a class="lys-dme" href="/account/">'+ICO('<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5"/>',18,'currentColor')+'আমার পাতা</a>';
h.appendChild(dn);
B.insertBefore(h,B.firstChild);
var bc=null;
function crumb(){if(!door||d.querySelector('nav[data-crumb],nav.crumb'))return;var t=(d.title||'').split(/\s[·|]\s/)[0].trim();
 /* দরজার নিজের পাতায় পথের চিহ্ন নয় (মাথার নিচে একই নাম দুবার না দেখাতে) */
 if(!t||t===door[1]||P===door[2]){if(bc)bc.hidden=true;return}
 if(!bc){bc=d.createElement('nav');bc.className='lys-bc';bc.setAttribute('aria-label','আপনি কোথায়');h.insertAdjacentElement('afterend',bc)}
 bc.hidden=false;
 var x='<a href="'+door[2]+'">'+esc(door[1])+'</a><span aria-hidden="true">›</span><span>'+esc(t)+'</span>';if(bc.innerHTML!==x)bc.innerHTML=x}
crumb();

/* মেনু */
var ov=d.createElement('div');ov.className='lys-ov';ov.id='lys-ov';ov.hidden=true;
var GI=['<rect x="4" y="5" width="16" height="15" rx="1.5"/><path d="M4 10h16M9 3v4M15 3v4"/><path d="M8.5 14.5l2 2 4-4"/>',
 '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M9 9h6M9 13h6"/>',
 '<rect x="5" y="3" width="14" height="18" rx="1.5"/><circle cx="9.5" cy="9" r="1.4"/><circle cx="14.5" cy="9" r="1.4"/><path d="M8.5 15h7"/>',
 '<rect x="3" y="8" width="18" height="11" rx="3"/><path d="M8 11v5M5.5 13.5h5"/><circle cx="15.5" cy="12.5" r=".9"/><circle cx="17.5" cy="15" r=".9"/>',
 '<path d="M15.5 4.5l4 4L9 19H5v-4z"/><path d="M13 7l4 4"/>',
 '<rect x="3" y="5" width="15" height="15" rx="1.5"/><path d="M18 9h3v9a2 2 0 01-2 2"/><path d="M7 9h7M7 13h7M7 16h4"/>',
 '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16.5 9a4 4 0 010 6M19 6.5a7.5 7.5 0 010 11"/>',
 '<path d="M3 5.5c3-1.3 6-1.3 9 .5 3-1.8 6-1.8 9-.5V19c-3-1.3-6-1.3-9 .5-3-1.8-6-1.8-9-.5z"/><path d="M12 6v13.5"/>'];
var gs='';G.forEach(function(g,k){var id='lys-g'+k;
 gs+='<div class="lys-g"><button type="button" aria-expanded="false" aria-controls="'+id+'"><span class="lys-n" aria-hidden="true">'+ICO(GI[k]||GI[0],20,'currentColor',1.9)+'</span><span><b>'+g[0]+'</b><small>'+g[1]+'</small></span>'+ICO('<path d="M6 9l6 6 6-6"/>',18,'#13294b',2.2)+'</button><ul id="'+id+'" hidden>'+
 g[2].map(function(it){return '<li><a href="'+it[1]+'"><span>'+it[0]+'</span>'+(it[2]?'<span class="lys-live">চলছে</span>':'')+'</a></li>'}).join('')+'</ul></div>'});
ov.innerHTML='<button type="button" class="lys-dim" tabindex="-1" aria-label="মেনু বন্ধ করুন"></button><nav class="lys-m" role="dialog" aria-modal="true" aria-label="সকল সেবা">'+
 '<div class="lys-mh"><h2>সকল সেবা</h2><button type="button" class="lys-x" aria-label="মেনু বন্ধ করুন">'+ICO('<path d="M6 6l12 12M18 6L6 18"/>',20,'#e0b45c',2.4)+'</button></div>'+
 '<label class="lys-s">'+ICO('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',18,'#5b5f66')+'<input type="search" aria-label="খুঁজুন" placeholder="পরীক্ষা, বিষয় বা টপিক খুঁজুন" autocomplete="off"></label>'+
 '<a class="lys-me" href="/account/"><span class="lys-mt"><span class="lys-av" aria-hidden="true">'+ICO('<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5"/>',24,'#fff')+'</span><span><b>আমার পাতা</b><small class="lys-mw">অগ্রগতি, ভুলের খাতা, লগইন</small></span>'+ICO('<path d="M9 6l6 6-6 6"/>',18,'#8a8f98')+'</span><span class="lys-ms"></span></a>'+
 '<a class="lys-cp" href="/custom/">'+ICO('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',22,'#fff')+'<span><b>নিজের মতো প্রস্তুতি</b><small>পরীক্ষা বা বিষয়, দিন আর সময় বেছে নিন</small></span></a>'+
 '<div class="lys-sr" hidden></div>'+'<h3 class="lys-gh">সব সেবা</h3><div class="lys-gs">'+gs+'</div><p class="lys-none" hidden>মেনুতে এই নামে কিছু পাইনি।</p>'+
 '<div class="lys-f">'+FOOT.map(function(f){return '<a href="'+f[1]+'">'+f[0]+'</a>'}).join('')+'</div></nav>';
B.appendChild(ov);
var mb=h.querySelector('.lys-mb'),nav=ov.querySelector('.lys-m'),inp=ov.querySelector('input'),none=ov.querySelector('.lys-none'),groups=[].slice.call(ov.querySelectorAll('.lys-g'));
function setG(g,on){g.firstChild.setAttribute('aria-expanded',on?'true':'false');g.lastChild.hidden=!on}
/* যে দলে এখনকার পাতা, সেটা খোলা; নইলে প্রথমটা */
var cur=-1;groups.forEach(function(g,k){[].forEach.call(g.querySelectorAll('a'),function(a){var u=a.getAttribute('href').split('#')[0];if(u!=='/'&&P.indexOf(u)===0&&cur<0)cur=k})});
groups.forEach(function(g,k){setG(g,k===(cur<0?0:cur));g.firstChild.addEventListener('click',function(){var on=g.firstChild.getAttribute('aria-expanded')!=='true';groups.forEach(function(x){setG(x,false)});setG(g,on)})});
function norm(s){return s.toLowerCase().replace(/\s+/g,' ').trim()}
inp.addEventListener('input',function(){var q=norm(inp.value),any=0;[].forEach.call(ov.querySelectorAll('.lys-cp,.lys-q,.lys-gh'),function(e){e.hidden=!!q});
 groups.forEach(function(g,k){var hit=0,gm=q&&norm(g.querySelector('b').textContent).indexOf(q)>=0;
  [].forEach.call(g.querySelectorAll('li'),function(li){var m=!q||gm||norm(li.textContent).indexOf(q)>=0;li.hidden=!m;if(m)hit++});
  g.hidden=q&&!hit;if(q&&hit){setG(g,true);any=1}});
 if(!q){groups.forEach(function(g,k){g.hidden=false;[].forEach.call(g.querySelectorAll('li'),function(li){li.hidden=false});setG(g,k===(cur<0?0:cur))});any=1}
 none.hidden=!!any;srch(inp.value)});
/* টপিক আর পরীক্ষার খোঁজা (খ-৪): প্রথম লেখায় /js/search-norm.js আর /search/idx.json একবার নামে; Enter চাপলে /search/ পাতা */
var sr=ov.querySelector('.lys-sr'),SP=null,SL=0,st=0;
function srLoad(){if(SL)return;SL=1;try{var sc=d.createElement('script');sc.src='/js/search-norm.js';sc.onload=function(){fetch('/search/idx.json').then(function(r){return r.json()}).then(function(j){SP=window.LQ.prep(j);srch(inp.value)}).catch(function(){})};d.head.appendChild(sc)}catch(e){}}
function srch(v){try{v=String(v||'').trim();if(v.length<2){sr.hidden=true;return}srLoad();if(!SP)return;clearTimeout(st);st=setTimeout(function(){
 var r=window.LQ.find(SP,v,5),h='';r.forEach(function(x){var t=x.k==='t'?SP.idx.t[x.i]:SP.idx.x[x.i];
  h+=x.k==='t'?'<li><a href="/topic/?t='+encodeURIComponent(t[0])+'"><span>'+esc(t[1])+'</span><small>'+esc((SP.idx.s[t[2]]||[])[1])+'</small></a></li>':'<li><a href="'+esc(t[1])+'"><span>'+esc(t[0])+'</span><small>পরীক্ষা</small></a></li>'});
 sr.innerHTML='<ul>'+h+'<li class="lys-all"><a href="/search/?q='+encodeURIComponent(v)+'"><span>“'+esc(v)+'” পুরো সাইটে খুঁজুন</span></a></li></ul>';sr.hidden=false;if(r.length)none.hidden=true},120)}catch(e){}}
inp.addEventListener('focus',srLoad);
inp.addEventListener('keydown',function(e){if(e.key==='Enter'&&inp.value.trim()){e.preventDefault();location.href='/search/?q='+encodeURIComponent(inp.value.trim())}});
var last=null;
function focusables(){return [].filter.call(nav.querySelectorAll('a[href],button,input'),function(e){return e.offsetParent!==null})}
function meFill(){try{var me=ov.querySelector('.lys-me'),g=function(k,v){try{return JSON.parse(localStorage.getItem(k)||'null')||v}catch(e){return v}};
 var u=g('lb:u',null),W=g('subj:w',{}),T=(g('subj:v2',{}).t)||{},L=g('subj:wl',{n:0}),ks=Object.keys(W),td=new Date(),ty=td.getFullYear()+'-'+('0'+(td.getMonth()+1)).slice(-2)+'-'+('0'+td.getDate()).slice(-2),due=0,GP=[1,3,7];
 ks.forEach(function(k){var q=W[k]||{},n=q.nd;if(!n){if(!q.wd)n=ty;else{var p=q.wd.split('-'),x=new Date(+p[0],+p[1]-1,+p[2]+GP[Math.min(q.lv||0,2)]);n=x.getFullYear()+'-'+('0'+(x.getMonth()+1)).slice(-2)+'-'+('0'+x.getDate()).slice(-2)}}if(n<=ty)due++});
 var tp=Object.keys(T).filter(function(k){var t=T[k]||{};return (t.ds&&t.ds.length)||t.n||t.at}).length;
 var nm=u&&u.name?String(u.name).trim():'',av=me.querySelector('.lys-av');
 if(nm){av.textContent=nm.charAt(0);me.querySelector('.lys-mw').textContent=nm}else{me.querySelector('.lys-mw').textContent='লগইন করলে অগ্রগতি সব ফোনে মিলবে'}
 var st=[[bn(tp),'টপিক শুরু'],[bn(ks.length),'ভুলের খাতায়'],[bn(due),'আজ রিভিশন'],[bn(L.n||0),'শিখে ফেলেছেন']];
 me.querySelector('.lys-ms').innerHTML=st.map(function(a){return '<i><b>'+a[0]+'</b>'+a[1]+'</i>'}).join('');
}catch(e){}}
function open(){if(!ov.hidden)return;meFill();last=d.activeElement;ov.hidden=false;H.classList.add('lys-lock');mb.setAttribute('aria-expanded','true');ov.querySelector('.lys-x').focus()}
function close(){if(ov.hidden)return;ov.hidden=true;H.classList.remove('lys-lock');mb.setAttribute('aria-expanded','false');(last&&last.focus?last:mb).focus()}
mb.addEventListener('click',open);
ov.querySelector('.lys-x').addEventListener('click',close);ov.querySelector('.lys-dim').addEventListener('click',close);
ov.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(a)setTimeout(close,0)});
d.addEventListener('keydown',function(e){if(ov.hidden)return;
 if(e.key==='Escape'){e.preventDefault();close();return}
 if(e.key==='Tab'){var f=focusables();if(!f.length)return;var a=f[0],z=f[f.length-1];
  if(e.shiftKey&&d.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&d.activeElement===z){e.preventDefault();a.focus()}}});

/* নিচের পটি */
var t=d.createElement('nav');t.className='lys-t';t.setAttribute('aria-label','নিচের বোতাম-পটি');
var on=-1;TAB.forEach(function(x,k){if(x[1]==='/'?P==='/'||P==='/index.html':P.indexOf(x[1])===0)on=k});
if(on<0&&door){if(door[2]==='/subject/')on=1;else if(door[2]==='/exams/')on=2;else if(door[2]==='/account/')on=3}
t.innerHTML=TAB.map(function(x,k){return '<a href="'+x[1]+'"'+(k===on?' aria-current="page"':'')+'>'+ICO(x[2],22,'currentColor')+x[0]+'</a>'}).join('');
B.appendChild(t);
var force=null,NOTAB=/^\/(subject\/q|game\/play)\//;
function vis(id){var e=d.getElementById(id);return !!(e&&!e.hidden&&e.offsetParent!==null)}
function tabCheck(){var show=force!==null?force:!(NOTAB.test(P)||vis('exam')||vis('prac')||vis('run'));
 if(t.hidden!==!show)t.hidden=!show;B.classList.toggle('lys-tab',show)}
var q=0;function later(){if(!q){q=1;requestAnimationFrame(function(){q=0;tabCheck();crumb()})}}
tabCheck();
if('MutationObserver' in window)new MutationObserver(later).observe(B,{subtree:true,attributes:true,attributeFilter:['hidden','class','style']});
addEventListener('hashchange',later);
var tt=d.querySelector('title');if(tt&&'MutationObserver' in window)new MutationObserver(later).observe(tt,{childList:true,characterData:true,subtree:true});
window.LS={open:open,close:close,tab:function(v){force=(v===true||v===false)?v:null;tabCheck()}};
})();
