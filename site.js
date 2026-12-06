{
/* мобільне меню */
const b=document.querySelector('.burger'),m=document.getElementById('menu');
if(b&&m){b.addEventListener('click',()=>{const o=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',o);m.classList.toggle('open',o)});
m.addEventListener('click',e=>{if(e.target.closest('a')){b.setAttribute('aria-expanded','false');m.classList.remove('open')}})}
/* форма «Передзвоніть мені»: заявка йде в Telegram через Google Apps Script */
const CALLBACK_URL='https://script.google.com/macros/s/AKfycbws84SkUbq8AWyJyGP-h0ClH9Lqvs7Exm-j7yxhpPrA_g_etzPAaQl_eGy2FnaXG-8s/exec';
/* Cloudflare Web Analytics (знеособлено, без cookies). Порожній токен = лічильник вимкнено. */
const CF_TOKEN='16a54c9a18514e8aa84966524aa03f14';
if(CF_TOKEN){const c=document.createElement('script');c.defer=true;c.src='https://static.cloudflareinsights.com/beacon.min.js';c.setAttribute('data-cf-beacon',JSON.stringify({token:CF_TOKEN}));document.head.appendChild(c)}
/* джерело візиту: зовнішній сайт, мітки utm і сторінка входу. Лише в цій вкладці (sessionStorage), cookies немає.
   Іде на сервер тільки разом із заявкою або натисканням на телефон/месенджер. Відповіді майстра (#...) не передаються. */
const SRC=(()=>{const clean=t=>String(t).replace(/[^\w\-.\/:;, а-яіїєґА-ЯІЇЄҐ]/g,'').slice(0,100);
 try{const old=sessionStorage.getItem('ed_src');if(old)return old}catch(_){}
 let r='';try{const h=new URL(document.referrer).hostname;if(h&&h!==location.hostname)r=h.replace(/^www\./,'')}catch(_){}
 const q=new URLSearchParams(location.search),u=['utm_source','utm_campaign'].map(k=>q.get(k)).filter(Boolean).join('/');
 const s=clean((r||'пряме')+(u?', мітка '+u:'')+'; вхід '+location.pathname);
 try{sessionStorage.setItem('ed_src',s)}catch(_){}return s})();
/* лічильник натискань на телефон і месенджери: тип, сторінка, джерело. Без імен і номерів відвідувачів. */
document.addEventListener('click',e=>{
  const a=e.target.closest&&e.target.closest('a[href^="tel:"],a[href^="viber:"],a[href^="https://t.me/"]');
  if(!a||!CALLBACK_URL||!navigator.sendBeacon)return;
  const h=a.getAttribute('href'),ev=h.startsWith('tel:')?'tel':h.startsWith('viber:')?'viber':'telegram';
  try{navigator.sendBeacon(CALLBACK_URL,new URLSearchParams({event:ev,page:location.pathname,src:SRC}))}catch(_){}
},true);
document.querySelectorAll('form.callback').forEach(f=>{
  const msg=f.querySelector('.cb-msg');
  f.addEventListener('submit',async e=>{
    e.preventDefault();
    if(f.website.value)return;
    const name=f.name.value.trim(), phone=f.phone.value.trim();
    if(!/^[+\d\s()-]{9,20}$/.test(phone)){msg.textContent='Перевірте номер телефону.';f.phone.focus();return}
    const btn=f.querySelector('button');btn.disabled=true;msg.textContent='Надсилаємо…';
    if(!CALLBACK_URL){msg.innerHTML='Форма тимчасово не працює. Напишіть нам у <a href="https://t.me/+380979213772">Telegram</a> або подзвоніть: +380 97 921 37 72.';btn.disabled=false;return}
    try{
      await fetch(CALLBACK_URL,{method:'POST',mode:'no-cors',body:new URLSearchParams({name,phone,page:location.pathname,src:SRC})});
      f.reset();msg.textContent='Дякуємо! Передзвонимо в робочий час (пн-пт, 9:00-17:00).';
    }catch(_){msg.innerHTML='Не вдалося надіслати. Подзвоніть нам: <a href="tel:+380979213772">+380 97 921 37 72</a>.'}
    btn.disabled=false;
  });
});
}
