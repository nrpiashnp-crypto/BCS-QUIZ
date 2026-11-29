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
return o+'<g class="lya-e"><circle cx="'+(cx-6)+'" cy="'+(cy+1)+'" r="1.9" fill="'+NV+'"/><circle cx="'+(cx+6)+'" cy="'+(cy+1)+'" r="1.9" fill="'+NV+'"/></g>'+
'<path d="M'+(cx-4.5)+' '+(cy+8)+' Q'+cx+' '+(cy+11.5)+' '+(cx+4.5)+' '+(cy+8)+'" stroke="'+NV+'" stroke-width="1.6" stroke-linecap="round" fill="none"/>'+
'<circle cx="'+(cx-10.5)+'" cy="'+(cy+6)+'" r="2.4" fill="#f0a9a0" opacity=".7"/><circle cx="'+(cx+10.5)+'" cy="'+(cy+6)+'" r="2.4" fill="#f0a9a0" opacity=".7"/>'}
function body(s){
if(s===0)return '<path d="M20 112 Q14 84 30 74 Q42 68 54 74 Q70 84 64 112 Z" fill="'+PK+'"/><path d="M26 86 Q42 96 58 86" stroke="#fffdf8" stroke-width="2" fill="none" opacity=".6"/>'+
'<circle cx="30" cy="84" r="4" fill="'+SK+'"/><circle cx="54" cy="84" r="4" fill="'+SK+'"/>'+face(42,58,17,1);
var g='',tall=s>1,ly=tall?90:92,lh=tall?24:22;
if(s===3)g+='<rect x="45" y="64" width="20" height="26" rx="4" fill="'+NV+'"/><rect x="45" y="64" width="20" height="9" rx="3" fill="'+GD+'"/>';
g+='<rect x="34" y="'+ly+'" width="6" height="'+lh+'" rx="3" fill="'+SK+'"/><rect x="44" y="'+ly+'" width="6" height="'+lh+'" rx="3" fill="'+SK+'"/>'+
'<rect x="32" y="110" width="10" height="5" rx="2.5" fill="'+PK+'"/><rect x="42" y="110" width="10" height="5" rx="2.5" fill="'+PK+'"/>'+
'<path d="M27 '+(tall?98:96)+' Q42 58 57 '+(tall?98:96)+' Z" fill="'+PK+'"/>'+
'<path d="M30 70 Q22 82 24 90" stroke="'+SK+'" stroke-width="5" stroke-linecap="round" fill="none"/>'+
'<path d="M54 70 Q62 82 60 90" stroke="'+SK+'" stroke-width="5" stroke-linecap="round" fill="none"/>';
if(s===3)g+='<path d="M36 64 L48 90" stroke="'+NV+'" stroke-width="3" stroke-linecap="round"/>';
if(tall)g+='<circle cx="23" cy="52" r="6" fill="'+HR+'"/><circle cx="61" cy="52" r="6" fill="'+HR+'"/>';
g+=face(42,50,17,s===1);
if(tall)g+='<path d="M50 34 L44 30 L44 38 Z M50 34 L56 30 L56 38 Z" fill="'+GD+'"/>';
return g}
function draw(el,now){
var m=months(now||new Date()),s=stage(m),sc=scale(m,s),t='translate('+(42-42*sc).toFixed(2)+' '+(116-116*sc).toFixed(2)+') scale('+sc+')';
var sv=el.querySelector('[data-lya-pic]'),a=el.querySelector('[data-lya-age]'),w=el.querySelector('[data-lya-t]');
if(a)a.textContent=ageText(m);if(w)w.hidden=false;
if(sv){sv.setAttribute('aria-label','লিয়ানার ছবি: '+ST[s][4]);sv.setAttribute('data-stage',s);
sv.innerHTML='<ellipse cx="42" cy="116" rx="26" ry="3" fill="#e7dfcf"/><g transform="'+t+'"><g class="lya-g">'+body(s)+'</g></g>'}
return {m:m,s:s,sc:sc}}
function css(){if(document.getElementById('lya-css'))return;var st=document.createElement('style');st.id='lya-css';
st.textContent='.lya-g{transform-box:view-box;transform-origin:42px 116px}.lya-on .lya-g{animation:lyaG .9s ease-out both}.lya-on .lya-e{animation:lyaB 5s 1.2s infinite;transform-box:fill-box;transform-origin:center}'+
'@keyframes lyaG{from{transform:scale(.9)}to{transform:none}}@keyframes lyaB{0%,94%,100%{transform:none}97%{transform:scaleY(.1)}}'+
'@media (prefers-reduced-motion:reduce){.lya-on .lya-g,.lya-on .lya-e{animation:none}}';document.head.appendChild(st)}
function go(el){draw(el);css();requestAnimationFrame(function(){el.classList.add('lya-on')})}
function init(){var els=document.querySelectorAll('[data-lya]');
for(var i=0;i<els.length;i++){(function(el){
if(!('IntersectionObserver' in window))return go(el);
var io=new IntersectionObserver(function(es){if(es[0].isIntersecting){io.disconnect();go(el)}},{rootMargin:'120px'});io.observe(el)})(els[i])}}
window.LYA={months:months,age:ageText,stage:stage,scale:scale,draw:draw};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
