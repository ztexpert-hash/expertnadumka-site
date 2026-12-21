/* Розділ «Підготуйтесь до угоди». Перенесено з прототипу demo.html (v4, 29.11.2026).
   Дані: logic.json. Сторінка нічого не надсилає: відповіді лише в адресі сторінки (#deal=...). */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ref=ls=>ls&&ls.length?ls.map(l=>l.act+', '+l.art).join('; '):'';
const LV={stop:'Перешкода',warn:'Увага',info:'До відома'};
const smooth=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
let D=null,deal=null,ans={},opener=null;
let done=new Set(); /* відмічені документи: не губляться, коли змінюєте відповіді */
const dlg=$('#dlg');

fetch('logic.json').then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(init).catch(()=>{
  $('#deals').innerHTML='<p>Не вдалося завантажити дані майстра. Оновіть сторінку або зателефонуйте: <a href="tel:+380979213772">+380 97 921 37 72</a>.</p>';
});

function placeHtml(ids){const PL=D.meta.places;return `<ul class="places">${ids.map(p=>{const x=PL[p];return `<li><b>${esc(x.name)}</b><br>${esc(x.addr)} · ${esc(x.hours)} · <a href="tel:+38${x.tel.replace(/\D/g,'').slice(-10)}">${esc(x.tel.split(',')[0])}</a><br><span class="note">${esc(x.what)}</span></li>`}).join('')}</ul>`}

function init(data){
  D=data;
  const LN=D.meta.lease_note;
  $('#lease').innerHTML=`<summary>${esc(LN.title)}</summary><p>${esc(LN.intro)}</p><ul>${LN.items.map(([t,x,l])=>`<li><b>${esc(t)}.</b> ${esc(x)}<span class="ref">${esc(ref(l))}</span></li>`).join('')}</ul><p class="note">${esc(LN.foot)}</p>`;
  $('#deals').innerHTML=D.deals.map(d=>`<button class="deal" type="button" data-id="${esc(d.id)}"><b>${esc(d.title)}</b><span>${esc(d.short)}</span></button>`).join('');
  $('#deals').addEventListener('click',e=>{const b=e.target.closest('.deal');if(b)pick(b.dataset.id)});
  $('#showres').addEventListener('click',()=>{compute();$('#result').scrollIntoView({behavior:smooth})});
  $('#other').addEventListener('click',reset);
  $('#qform').addEventListener('submit',e=>e.preventDefault());
  $('#result').addEventListener('change',e=>{const c=e.target;if(c.type!=='checkbox'||!c.dataset.doc)return;
    document.querySelectorAll('#result .doclist input[data-doc="'+CSS.escape(c.dataset.doc)+'"]').forEach(x=>x.checked=c.checked);
    if(c.checked)done.add(c.dataset.doc);else done.delete(c.dataset.doc);countDone()});
  $('#qform').addEventListener('change',e=>{const i=e.target;if(i.type!=='radio')return;ans[i.name]=i.value;cleanHidden();renderQ();save();if(!$('#result').hidden)compute()});
  $('#result').addEventListener('click',e=>{
    const d=e.target.closest('.docbtn');if(d){openDoc(d.dataset.doc,d);return}
    const a=e.target.closest('[data-act]');if(!a)return;
    if(a.dataset.act==='print')window.print();
    if(a.dataset.act==='back')backQ();
  });
  load();window.addEventListener('hashchange',load);
}

function steps(n){[1,2,3].forEach(i=>{const e=$('#s'+i);e.classList.toggle('on',i===n);if(i===n)e.setAttribute('aria-current','step');else e.removeAttribute('aria-current')})}
function qsFor(id){return Object.entries(D.questions).filter(([k,q])=>q.deals.includes(id))}
function visible(q){if(!q.show_if)return true;return Object.entries(q.show_if).every(([k,v])=>v.includes(ans[k]))}
function pick(id){deal=D.deals.find(d=>d.id===id);ans={};done=new Set();$('#step1').hidden=true;$('#step2').hidden=false;$('#result').hidden=true;$('#qtitle').textContent=deal.title;renderQ();steps(2);save();$('#step2').scrollIntoView({behavior:smooth})}
function renderQ(){
  const f=$('#qform');
  f.innerHTML=qsFor(deal.id).map(([k,q])=>visible(q)?`<div class="q"><fieldset><legend>${esc(q.text)}</legend>${q.help?`<p class="help">${esc(q.help)}</p>`:''}<div class="opts">${q.options.map(([v,l])=>`<label><input type="radio" name="${esc(k)}" value="${esc(v)}" ${ans[k]===v?'checked':''}><span>${esc(l)}</span></label>`).join('')}</div></fieldset></div>`:'').join('');
}
function cleanHidden(){qsFor(deal.id).forEach(([k,q])=>{if(!visible(q))delete ans[k]})}
function match(r){if(r.deals&&!r.deals.includes(deal.id))return false;return Object.entries(r.when).every(([k,v])=>v.includes(ans[k]))}

function compute(){
  const docs={};
  const add=(s,id)=>{if(deal.id==='inheritance'&&(s==='seller'||s==='buyer'))s='heir';if(deal.id!=='inheritance'&&s==='heir')return;(docs[s]=docs[s]||[]);if(!docs[s].includes(id))docs[s].push(id)};
  Object.entries(deal.docs).forEach(([s,ids])=>ids.forEach(i=>add(s,i)));
  const ws=[...deal.warnings];
  D.rules.filter(match).forEach(r=>{Object.entries(r.docs||{}).forEach(([s,ids])=>ids.forEach(i=>add(s,i)));(r.warnings||[]).forEach(w=>{if(!ws.includes(w))ws.push(w)})});
  const order={stop:0,warn:1,info:2};ws.sort((a,b)=>order[D.warnings[a].level]-order[D.warnings[b].level]);
  const unanswered=qsFor(deal.id).filter(([k,q])=>visible(q)&&!ans[k]).length;
  const today=new Date().toLocaleDateString('uk-UA');
  let h=`<div class="printhead"><b>ТОВ «Експертна Думка»</b> · ${esc(D.meta.phone)} · ${esc(deal.title)} · сформовано ${today}</div><h2>Ваш перелік: ${esc(deal.title)}</h2>`;
  if(unanswered)h+=`<p class="note">Без відповіді запитань: ${unanswered}. Перелік може бути неповним.</p>`;
  h+=`<p class="donecount" id="donecount" aria-live="polite"></p><div class="bar"><button class="btn" type="button" data-act="print">Друк або PDF</button><button class="btn ghost" type="button" data-act="back">Змінити відповіді</button></div>`;
  const stops=ws.filter(w=>D.warnings[w].level==='stop');
  if(stops.length)h+=`<p><b>Спершу усуньте перешкоди:</b> ${stops.map(w=>esc(D.warnings[w].title)).join('; ')}.</p>`;
  ['seller','buyer','heir','appraiser'].forEach(s=>{if(!docs[s])return;h+=`<h3>${esc(D.sides[s])}</h3><ul class="doclist">${docs[s].map(i=>{const x=D.documents[i];return `<li><input type="checkbox" data-doc="${esc(i)}" aria-label="Готово: ${esc(x.title)}"${done.has(i)?' checked':''}><div><button type="button" class="docbtn" data-doc="${esc(i)}" aria-haspopup="dialog">${esc(x.title)}</button>${x.flag?' <span class="ask">уточніть у нотаріуса</span>':''}<span class="ref">${esc(ref(x.legal))}</span></div></li>`}).join('')}</ul>`});
  h+=`<h3>Застереження</h3>`+ws.map(w=>{const x=D.warnings[w];return `<div class="w ${x.level}"><span class="lvl">${LV[x.level]}</span><b>${esc(x.title)}</b>${esc(x.text)}${x.calc?` <a href="${esc(D.meta.calc_url)}">Порахувати в калькуляторі</a>`:''}${x.flag?' <span class="ask">Уточніть у нотаріуса.</span>':''}<span class="ref">${esc(ref(x.legal))}</span></div>`}).join('');
  h+=`<h3>Оцінка</h3><p>${esc(deal.appraisal)}</p><p class="offer">${esc(D.meta.appraisal_offer)}</p><h3>Податки коротко</h3><p>${esc(deal.tax)} <a href="${esc(D.meta.calc_url)}">Калькулятор податків</a></p>`;
  const pls=[...new Set(Object.values(docs).flat().flatMap(i=>D.documents[i].places||[]))];
  if(pls.length)h+=`<details class="note"><summary>Куди звертатися в Житомирі</summary>${placeHtml(pls)}<p class="note">${esc(D.meta.places_note)}</p></details>`;
  const used=new Set();ws.forEach(w=>D.warnings[w].legal.forEach(l=>used.add(l.act)));Object.values(docs).flat().forEach(i=>D.documents[i].legal.forEach(l=>used.add(l.act)));
  h+=`<details class="note"><summary>Скорочення в посиланнях</summary><ul>${[...used].map(a=>`<li><b>${esc(a)}</b>: <a href="${esc(D.acts[a].url)}" target="_blank" rel="noopener">${esc(D.acts[a].name)}</a>, ${esc(D.acts[a].no)}</li>`).join('')}</ul></details>`;
  h+=`<div class="dp-cta"><span><b>Потрібна оцінка для нотаріуса чи банку?</b><br>Звіт реєструємо в базі ФДМУ, нотаріус бачить його в системі.</span><a class="btn" href="${esc(D.meta.phone_href)}" aria-label="Зателефонувати в «Експертну Думку» ${esc(D.meta.phone)}">Зателефонувати в «Експертну Думку»</a></div><p class="note">${esc(D.meta.disclaimer)}</p>`;
  const r=$('#result');r.innerHTML=h;r.hidden=false;steps(3);countDone();
}

function countDone(){
  const cb=[...document.querySelectorAll('#result .doclist input[type=checkbox]')],n=cb.filter(c=>c.checked).length;
  $('#donecount').textContent=cb.length?(n===cb.length?'Усі документи зібрано: '+n+' з '+n:'Зібрано документів: '+n+' з '+cb.length):'';
}
function openDoc(i,btn){
  const x=D.documents[i];if(!x)return;opener=btn||null;
  $('#dlgbody').innerHTML=`<h3 id="dlgtitle">${esc(x.title)}</h3><dl><dt>Що це</dt><dd>${esc(x.what)}</dd><dt>Де взяти</dt><dd>${esc(x.where)}</dd>${x.legal.length?`<dt>Підстава</dt><dd>${esc(ref(x.legal))}</dd>`:''}${x.flag?`<dt>Важливо</dt><dd>На практиці вимоги можуть відрізнятися. Уточніть у нотаріуса (а для кредиту в банку).</dd>`:''}${x.places?`<dt>У Житомирі</dt><dd>${placeHtml(x.places)}<span class="note">${esc(D.meta.places_note)}</span></dd>`:''}</dl>`;
  dlg.showModal();
}
$('#dlgx').addEventListener('click',()=>dlg.close());
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
dlg.addEventListener('close',()=>{if(opener&&document.contains(opener))opener.focus();opener=null});

function backQ(){$('#step2').scrollIntoView({behavior:smooth});steps(2)}
function reset(){deal=null;ans={};$('#step1').hidden=false;$('#step2').hidden=true;$('#result').hidden=true;steps(1);history.replaceState(null,'',location.pathname+location.search);$('#step1').scrollIntoView({behavior:smooth})}
function save(){const p=new URLSearchParams(ans);p.set('deal',deal.id);history.replaceState(null,'','#'+p.toString())}
function load(){
  if(!location.hash)return;
  const p=new URLSearchParams(location.hash.slice(1));const id=p.get('deal');
  if(!D.deals.find(d=>d.id===id))return;
  const show=p.get('show');
  pick(id);
  p.forEach((v,k)=>{if(k!=='deal'&&Object.hasOwn(D.questions,k))ans[k]=v});
  cleanHidden();renderQ();save();
  if(show!=='0')compute();
}
})();
