{
/* мобільне меню */
const b=document.querySelector('.burger'),m=document.getElementById('menu');
if(b&&m){b.addEventListener('click',()=>{const o=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',o);m.classList.toggle('open',o)});
m.addEventListener('click',e=>{if(e.target.closest('a')){b.setAttribute('aria-expanded','false');m.classList.remove('open')}})}
/* форма «Передзвоніть мені»: заявка йде в Telegram через Google Apps Script */
const CALLBACK_URL='https://script.google.com/macros/s/AKfycbws84SkUbq8AWyJyGP-h0ClH9Lqvs7Exm-j7yxhpPrA_g_etzPAaQl_eGy2FnaXG-8s/exec';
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
      await fetch(CALLBACK_URL,{method:'POST',mode:'no-cors',body:new URLSearchParams({name,phone,page:location.pathname})});
      f.reset();msg.textContent='Дякуємо! Передзвонимо в робочий час (пн-пт, 9:00-17:00).';
    }catch(_){msg.innerHTML='Не вдалося надіслати. Подзвоніть нам: <a href="tel:+380979213772">+380 97 921 37 72</a>.'}
    btn.disabled=false;
  });
});
}
