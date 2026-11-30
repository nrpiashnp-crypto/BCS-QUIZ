/* অ্যাপ: অফলাইনের জন্য /sw.js চালু করে। Android/Chrome-এ ইনস্টল করা গেলে পাতার [data-install] বোতামগুলো দেখায়। */
(function(){
  if('serviceWorker' in navigator)addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){})});
  var ask=null;
  function btns(show){document.querySelectorAll('[data-install]').forEach(function(b){b.hidden=!show})}
  addEventListener('beforeinstallprompt',function(e){e.preventDefault();ask=e;btns(true)});
  addEventListener('appinstalled',function(){ask=null;btns(false)});
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-install]');if(!b||!ask)return;
    ask.prompt();ask.userChoice.then(function(){ask=null;btns(false)});
  });
})();
/* অঙ্ক ($…$, \frac) দেখানো: যে পাতা app.js নেয় অথচ math.js নেয় না, সেখানেও math.js নিজে থেকে (৩০/১১/২০২৬)।
   আগে কিছু পাতায় (চাকরির বিজ্ঞান, নিজের পরীক্ষা বানানো ইত্যাদি) প্রশ্নের \frac কাঁচা লেখা দেখাত।
   math.js হালকা: পাতায় অঙ্ক থাকলে তবেই KaTeX নামায়। */
(function(){if(document.querySelector('script[src^="/js/math.js"]'))return;var m=document.createElement('script');m.src='/js/math.js';m.defer=true;document.head.appendChild(m)})();
