/* লিয়ানা বড় হচ্ছে (কাজ খ-৫ক, নকশা FinalHome)। হোমের <section data-lya> খোঁজে; পর্দায় এলে তবেই আঁকে।
   জন্ম ২৮ মার্চ ২০২৫। ধাপ: <১২ মাস কোলের শিশু, ১-৩ বছর হাঁটতে শেখা, ৩-৬ বছর বড় হওয়া মেয়ে, ৬+ স্কুলব্যাগসহ;
   ধাপের ভেতরেও মাস ধরে একটু বড়। "কম নড়াচড়া" চালু থাকলে স্থির ছবি। শুধু SVG, ছবি-ফাইল নয়। */
(function(){
var B=new Date(2025,2,28),SK='#f2c9a6',HR='#3a2418',NV='#13294b',PK='#c8326a',GD='#e0b45c';
function bn(n){return String(n).replace(/[0-9]/g,function(d){return '০১২৩৪৫৬৭৮৯'[d]})}
function months(now){var m=(now.getFullYear()-B.getFullYear())*12+(now.getMonth()-B.getMonth());if(now.getDate()<B.getDate())m--;return Math.max(0,m)}
function ageText(m){var y=Math.floor(m/12),mo=m%12;return (y?bn(y)+' বছর':'')+(y&&mo?' ':'')+(mo||!y?bn(mo)+' মাস':'')}
var ST=[[0,12,.56,.66,'কোলের শিশু'],[12,36,.68,.84,'হাঁটতে শেখা ছোট্ট মেয়ে'],[36,72,.85,.95,'বড় হওয়া মেয়ে'],[72,120,.95,1,'স্কুলব্যাগ কাঁধে মেয়ে']];
function stage(m){for(var i=0;i<3;i++)if(m<ST[i][1])return i;return 3}
function scale(m,s){var t=ST[s],p=Math.min(1,(m-t[0])/(t[1]-t[0]));return +(t[2]+(t[3]-t[2])*p).toFixed(3)}
function face(cx,cy,r,tuft){var o='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+SK+'"/>'+
'<path d="M'+(cx-r)+' '+(cy-2)+' Q'+(cx-r+2)+' '+(cy-r-2)+' '+cx+' '+(cy-r-1)+' Q'+(cx+r-2)+' '+(cy-r-2)+' '+(cx+r)+' '+(cy-2)+' Q'+(cx+10)+' '+(cy-12)+' '+cx+' '+(cy-10)+' Q'+(cx-9)+' '+(cy-12)+' '+(cx-r)+' '+(cy-2)+' Z" fill="'+HR+'"/>';
if(tuft)o+='<path d="M'+(cx-1)+' '+(cy-r-1)+' Q'+(cx+2)+' '+(cy-r-10)+' '+(cx+7)+' '+(cy-r-6)+'" stroke="'+HR+'" stroke-width="3" stroke-linecap="round" fill="none"/>';
o+='<g class="lya-h" stroke="'+NV+'" stroke-width="1.8" stroke-linecap="round" fill="none"><path d="M'+(cx-8.5)+' '+(cy+2)+' Q'+(cx-6)+' '+(cy-2)+' '+(cx-3.5)+' '+(cy+2)+'"/><path d="M'+(cx+3.5)+' '+(cy+2)+' Q'+(cx+6)+' '+(cy-2)+' '+(cx+8.5)+' '+(cy+2)+'"/></g>';
return o+'<g class="lya-e"><circle cx="'+(cx-6)+'" cy="'+(cy+1)+'" r="1.9" fill="'+NV+'"/><circle cx="'+(cx+6)+'" cy="'+(cy+1)+'" r="1.9" fill="'+NV+'"/></g>'+
'<path d="M'+(cx-4.5)+' '+(cy+8)+' Q'+cx+' '+(cy+11.5)+' '+(cx+4.5)+' '+(cy+8)+'" stroke="'+NV+'" stroke-width="1.6" stroke-linecap="round" fill="none"/>'+
'<circle class="lya-ck" cx="'+(cx-10.5)+'" cy="'+(cy+6)+'" r="2.4" fill="#f0a9a0" opacity=".7"/><circle class="lya-ck" cx="'+(cx+10.5)+'" cy="'+(cy+6)+'" r="2.4" fill="#f0a9a0" opacity=".7"/>'}
function body(s){
if(s===0)return '<path d="M20 112 Q14 84 30 74 Q42 68 54 74 Q70 84 64 112 Z" fill="'+PK+'"/><path d="M26 86 Q42 96 58 86" stroke="#fffdf8" stroke-width="2" fill="none" opacity=".6"/>'+
'<circle class="lya-bl" cx="30" cy="84" r="4" fill="'+SK+'"/><circle class="lya-br" cx="54" cy="84" r="4" fill="'+SK+'"/>'+face(42,58,17,1);
var g='',tall=s>1,ly=tall?90:92,lh=tall?24:22;
if(s===3)g+='<rect x="45" y="64" width="20" height="26" rx="4" fill="'+NV+'"/><rect x="45" y="64" width="20" height="9" rx="3" fill="'+GD+'"/>';
g+='<g class="lya-ll"><rect x="34" y="'+ly+'" width="6" height="'+lh+'" rx="3" fill="'+SK+'"/><rect x="32" y="110" width="10" height="5" rx="2.5" fill="'+PK+'"/></g>'+
'<g class="lya-lr"><rect x="44" y="'+ly+'" width="6" height="'+lh+'" rx="3" fill="'+SK+'"/><rect x="42" y="110" width="10" height="5" rx="2.5" fill="'+PK+'"/></g>'+
'<path d="M27 '+(tall?98:96)+' Q42 58 57 '+(tall?98:96)+' Z" fill="'+PK+'"/>'+
'<path class="lya-al" d="M30 70 Q22 82 24 90" stroke="'+SK+'" stroke-width="5" stroke-linecap="round" fill="none"/>'+
'<path class="lya-ar" d="M54 70 Q62 82 60 90" stroke="'+SK+'" stroke-width="5" stroke-linecap="round" fill="none"/>';
if(s===3)g+='<path d="M36 64 L48 90" stroke="'+NV+'" stroke-width="3" stroke-linecap="round"/>';
if(tall)g+='<circle cx="23" cy="52" r="6" fill="'+HR+'"/><circle cx="61" cy="52" r="6" fill="'+HR+'"/>';
g+=face(42,50,17,s===1);
if(tall)g+='<path d="M50 34 L44 30 L44 38 Z M50 34 L56 30 L56 38 Z" fill="'+GD+'"/>';
return g}
/* খেলনা: শুধু ভঙ্গির সময় দেখা যায়। t1 বল, t2 বেলুন, t3 টেডি, t4 তিনটা ব্লক। */
function toys(){var BR='#a0703c';
return '<g class="lya-t lya-t1"><g class="lya-ball"><circle cx="61" cy="107" r="4" fill="'+GD+'"/><path d="M57 107 Q61 104 65 107" stroke="'+PK+'" stroke-width="1.4" fill="none"/></g></g>'+
'<g class="lya-t lya-t2"><g class="lya-bal"><path d="M60 84 Q63 66 64 50" stroke="#8a8f98" stroke-width=".8" fill="none"/><ellipse cx="64" cy="43" rx="6" ry="7.5" fill="#e0574f"/><path d="M62 51 L66 51 L64 49 Z" fill="#e0574f"/><ellipse cx="62" cy="40" rx="1.6" ry="2.6" fill="#fff" opacity=".5"/></g></g>'+
'<g class="lya-t lya-t3"><circle cx="37.5" cy="72" r="2.4" fill="'+BR+'"/><circle cx="46.5" cy="72" r="2.4" fill="'+BR+'"/><ellipse cx="42" cy="86" rx="6.5" ry="7" fill="'+BR+'"/><circle cx="42" cy="76" r="5.2" fill="'+BR+'"/><ellipse cx="42" cy="78" rx="2.4" ry="1.7" fill="#e8c9a0"/><circle cx="40" cy="75" r=".8" fill="'+NV+'"/><circle cx="44" cy="75" r=".8" fill="'+NV+'"/></g>'+
'<g class="lya-t lya-t4"><rect class="lya-b1" x="16" y="105" width="8" height="8" rx="1" fill="'+PK+'"/><rect class="lya-b2" x="16.5" y="97" width="7" height="8" rx="1" fill="'+NV+'"/><rect class="lya-b3" x="17" y="90" width="6" height="7" rx="1" fill="'+GD+'"/></g>'}
function grp(n){var x=String(n),r=x.length>3?x.slice(0,-3).replace(/\B(?=(\d{2})+(?!\d))/g,',')+','+x.slice(-3):x;return bn(r)}
function tick(el,now){var ms=(now||new Date())-B,d=el.querySelector('[data-lya-d]'),h=el.querySelector('[data-lya-h]');
if(d)d.textContent=grp(Math.floor(ms/864e5));if(h)h.textContent=grp(Math.floor(ms/36e5))}
/* চাপ দিলে, আর পর্দায় থাকলে মাঝে মাঝে নিজে থেকেই: ছোট ছোট ভঙ্গি, কোনো কথা নয় (PIASH, ৩০/১১)।
   g1 হাত তুলে লাফ, g2 হাত নেড়ে টা টা, g3 এদিক-ওদিক দৌড়, g4 ঘুরে দাঁড়ানো, g5 হাততালি, g6 নাচ;
   খেলনা নিয়ে: g7 বল লাফানো, g8 বেলুন হাতে লাফ, g9 টেডি কোলে দোলা, g10 ব্লক সাজিয়ে হাততালি। চুমু বা কথা নয়। */
var GS=['g1','g7','g2','g9','g3','g8','g5','g10','g4','g6'],GT={g1:900,g2:1800,g3:1700,g4:1000,g5:1400,g6:1600,g7:2000,g8:2200,g9:1800,g10:2200},gi=0,ALL=['lya-love','g1','g2','g3','g4','g5','g6','g7','g8','g9','g10'];
function play(el,k){var w=el.querySelector('[data-lya-tap]');if(!w)return;
var g=typeof k==='string'?k:GS[k==null?gi++%GS.length:k];w.classList.remove.apply(w.classList,ALL);void w.offsetWidth;
w.classList.add('lya-love',g);clearTimeout(w._t);w._t=setTimeout(function(){w.classList.remove('lya-love',g)},GT[g]+200);return g}
function love(el){if(navigator.vibrate)try{navigator.vibrate(15)}catch(e){}return play(el)}
function draw(el,now){
var m=months(now||new Date()),s=stage(m),sc=scale(m,s),t='translate('+(42-42*sc).toFixed(2)+' '+(116-116*sc).toFixed(2)+') scale('+sc+')';
var sv=el.querySelector('[data-lya-pic]'),a=el.querySelector('[data-lya-age]'),w=el.querySelector('[data-lya-t]');
if(a)a.textContent=ageText(m);tick(el,now);if(w)w.hidden=false;
if(sv){sv.setAttribute('aria-label','লিয়ানার ছবি: '+ST[s][4]);sv.setAttribute('data-stage',s);
sv.innerHTML='<ellipse cx="42" cy="116" rx="26" ry="3" fill="#e7dfcf"/><g transform="'+t+'"><g class="lya-g">'+body(s)+'</g>'+toys()+'</g>'}
return {m:m,s:s,sc:sc}}
function css(){if(document.getElementById('lya-css'))return;var st=document.createElement('style');st.id='lya-css';
st.textContent='.lya-g{transform-box:view-box;transform-origin:42px 116px}.lya-on .lya-g{animation:lyaG .9s ease-out both}.lya-on .lya-e{animation:lyaB 5s 1.2s infinite;transform-box:fill-box;transform-origin:center}'+
'@keyframes lyaG{from{transform:scale(.9)}to{transform:none}}@keyframes lyaB{0%,94%,100%{transform:none}97%{transform:scaleY(.1)}}'+
'.lya-h{opacity:0}.lya-ck{transform-box:fill-box;transform-origin:center;transition:transform .3s,opacity .3s}.lya-e{transition:opacity .15s}'+
'[data-lya-tap]{position:relative;overflow:visible;flex:none;padding:0;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent;border-radius:50%}'+
'[data-lya-tap]:focus:not(:focus-visible){outline:none}[data-lya-tap]:focus-visible{outline:2px solid #13294b;outline-offset:2px}'+
'.lya-love .lya-e{opacity:0}.lya-love .lya-h{opacity:1}.lya-love .lya-ck{opacity:1;transform:scale(2.1)}'+
'.lya-al,.lya-ar,.lya-bl,.lya-br{transform-box:fill-box;transition:transform .35s cubic-bezier(.3,1.5,.5,1)}.lya-al{transform-origin:100% 0}.lya-ar{transform-origin:0 0}.lya-bl,.lya-br{transform-origin:center}'+
'.g1 .lya-g{animation:lyaJ .9s ease-out}.g1 .lya-al{transform:rotate(150deg)}.g1 .lya-ar{transform:rotate(-150deg)}.g1 .lya-bl{transform:translate(-3px,-14px)}.g1 .lya-br{transform:translate(3px,-14px)}'+
'.g2 .lya-g{animation:lyaW .8s ease-in-out}.g2 .lya-ar{animation:lyaV .45s ease-in-out 4 alternate}.g2 .lya-br{animation:lyaVb .45s ease-in-out 4 alternate}'+
'@keyframes lyaJ{0%,100%{transform:none}30%{transform:translateY(-7px)}55%{transform:none}75%{transform:translateY(-3px)}}'+
'@keyframes lyaV{from{transform:rotate(-125deg)}to{transform:rotate(-165deg)}}@keyframes lyaVb{from{transform:translate(4px,-14px)}to{transform:translate(8px,-12px)}}'+
'.lya-ll,.lya-lr{transform-box:fill-box;transform-origin:50% 0}'+
'.lya-t{display:none}.g7 .lya-t1,.g8 .lya-t2,.g9 .lya-t3,.g10 .lya-t4{display:inline}.lya-ball,.lya-bal,.lya-b1,.lya-b2,.lya-b3{transform-box:fill-box}'+
'.g7 .lya-ball{transform-origin:50% 100%;animation:lyaBo .5s ease-in 4}.g7 .lya-ar{animation:lyaTp .5s ease-in-out 4}.g7 .lya-g{animation:lyaN 2s ease-in-out}'+
'.g8 .lya-bal{transform-origin:20% 100%;animation:lyaBl 2.2s ease-in-out}.g8 .lya-ar{transform:rotate(-20deg)}.g8 .lya-g{animation:lyaJ 1.1s ease-out 2}'+
'.g9 .lya-al{transform:rotate(-62deg)}.g9 .lya-ar{transform:rotate(62deg)}.g9 .lya-g{animation:lyaHg 1.8s ease-in-out}.g9 .lya-t3{animation:lyaHg 1.8s ease-in-out;transform-box:view-box;transform-origin:42px 116px}'+
'.g10 .lya-b1{animation:lyaDr .35s ease-out both}.g10 .lya-b2{animation:lyaDr .35s .4s ease-out both}.g10 .lya-b3{animation:lyaDr .35s .8s ease-out both}.g10 .lya-al{animation:lyaC .3s 1.2s ease-in-out 3 alternate}.g10 .lya-ar{animation:lyaC2 .3s 1.2s ease-in-out 3 alternate}'+
'@keyframes lyaBo{0%{transform:translateY(0) scale(1.15,.8)}15%{transform:translateY(0) scale(1)}50%{transform:translateY(-16px)}100%{transform:translateY(0)}}'+
'@keyframes lyaTp{0%,100%{transform:none}40%{transform:rotate(-25deg)}}'+
'@keyframes lyaBl{0%{transform:translateY(4px) rotate(0)}30%{transform:translateY(-3px) rotate(6deg)}60%{transform:translateY(-1px) rotate(-5deg)}100%{transform:translateY(0) rotate(0)}}'+
'@keyframes lyaHg{0%,100%{transform:none}25%{transform:rotate(-6deg)}50%{transform:rotate(5deg)}75%{transform:rotate(-3deg)}}'+
'@keyframes lyaDr{from{opacity:0;transform:translateY(-14px)}to{opacity:1;transform:none}}'+

'.g3 .lya-g{animation:lyaR 1.7s ease-in-out}.g3 .lya-al{animation:lyaSw .21s ease-in-out 8 alternate}.g3 .lya-ar{animation:lyaSw2 .21s ease-in-out 8 alternate}.g3 .lya-ll{animation:lyaK .21s ease-in-out 8 alternate}.g3 .lya-lr{animation:lyaK2 .21s ease-in-out 8 alternate}.g3 .lya-bl{transform:translate(-2px,-6px)}.g3 .lya-br{transform:translate(2px,-6px)}'+
'.g4 .lya-g{animation:lyaT 1s ease-in-out}.g4 .lya-al{transform:rotate(60deg)}.g4 .lya-ar{transform:rotate(-60deg)}'+
'.g5 .lya-al{animation:lyaC .35s ease-in-out 4 alternate}.g5 .lya-ar{animation:lyaC2 .35s ease-in-out 4 alternate}.g5 .lya-bl{animation:lyaCb .35s ease-in-out 4 alternate}.g5 .lya-br{animation:lyaCb2 .35s ease-in-out 4 alternate}.g5 .lya-g{animation:lyaN 1.4s ease-in-out}'+
'.g6 .lya-g{animation:lyaD 1.6s ease-in-out}.g6 .lya-al{transform:rotate(120deg)}.g6 .lya-ar{animation:lyaV .4s ease-in-out 4 alternate}.g6 .lya-br{transform:translate(3px,-12px)}'+
'@keyframes lyaR{0%,100%{transform:none}12%{transform:translate(-7px,-3px)}25%{transform:translate(-14px,0)}37%{transform:translate(-7px,-3px)}50%{transform:none}62%{transform:translate(7px,-3px)}75%{transform:translate(14px,0)}87%{transform:translate(7px,-3px)}}'+
'@keyframes lyaSw{from{transform:rotate(5deg)}to{transform:rotate(60deg)}}@keyframes lyaSw2{from{transform:rotate(-60deg)}to{transform:rotate(-5deg)}}'+
'@keyframes lyaK{from{transform:none}to{transform:translateY(-5px)}}@keyframes lyaK2{from{transform:translateY(-5px)}to{transform:none}}'+
'@keyframes lyaT{0%,100%{transform:none}25%{transform:translateY(-5px) scaleX(.2)}50%{transform:translateY(-6px) scaleX(-1)}75%{transform:translateY(-3px) scaleX(-.2)}}'+
'@keyframes lyaC{from{transform:rotate(-40deg)}to{transform:rotate(-75deg)}}@keyframes lyaC2{from{transform:rotate(40deg)}to{transform:rotate(75deg)}}'+
'@keyframes lyaCb{from{transform:translate(2px,-6px)}to{transform:translate(9px,-8px)}}@keyframes lyaCb2{from{transform:translate(-2px,-6px)}to{transform:translate(-9px,-8px)}}'+
'@keyframes lyaN{0%,100%{transform:none}25%,75%{transform:translateY(-2px)}50%{transform:none}}'+
'@keyframes lyaD{0%,100%{transform:none}20%{transform:rotate(-8deg) translateY(-3px)}40%{transform:rotate(8deg)}60%{transform:rotate(-8deg) translateY(-3px)}80%{transform:rotate(6deg)}}'+
'@keyframes lyaW{0%,100%{transform:none}25%{transform:rotate(-4deg)}50%{transform:rotate(4deg) scale(1.03)}75%{transform:rotate(-2deg)}}'+
'@media (prefers-reduced-motion:reduce){.lya-on .lya-g,.lya-on .lya-e,.lya-love .lya-g,.lya-love .lya-al,.lya-love .lya-ar,.lya-love .lya-bl,.lya-love .lya-br,.lya-love .lya-ll,.lya-love .lya-lr,.lya-love .lya-t,.lya-love .lya-t *{animation:none}}';document.head.appendChild(st)}
function go(el){draw(el);css();requestAnimationFrame(function(){el.classList.add('lya-on')});
var w=el.querySelector('[data-lya-tap]');if(w&&!w._b){w._b=1;w.addEventListener('click',function(){love(el);idle(el)})}
setInterval(function(){tick(el)},60000);idle(el)}
function idle(el){var rm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;if(rm)return;
clearTimeout(el._i);el._i=setTimeout(function(){if(!document.hidden)play(el);idle(el)},6500)}
function init(){var els=document.querySelectorAll('[data-lya]');
for(var i=0;i<els.length;i++){(function(el){
if(!('IntersectionObserver' in window))return go(el);
var io=new IntersectionObserver(function(es){if(es[0].isIntersecting){io.disconnect();go(el)}},{rootMargin:'120px'});io.observe(el)})(els[i])}}
window.LYA={love:love,play:play,tick:tick,months:months,age:ageText,stage:stage,scale:scale,draw:draw};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
