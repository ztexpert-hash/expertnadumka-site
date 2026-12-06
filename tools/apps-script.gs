/**
 * Google Apps Script для сайту expertnadumka.com.ua (версія 30.11.2026).
 * 1) Заявка «Передзвоніть мені» -> повідомлення в Telegram + рядок у таблиці (аркуш «Заявки»).
 * 2) Натискання на телефон / Viber / Telegram на сайті -> рядок у таблиці (аркуш «Кліки»).
 *
 * Властивості скрипта (Project Settings -> Script Properties), не в коді і не на сайті:
 *   TG_TOKEN  - токен бота
 *   TG_CHAT   - ваш chat_id
 *   SHEET_ID  - id Google-таблиці (частина адреси між /d/ і /edit). Якщо не задано, таблиця не ведеться.
 */

function doPost(e) {
  var p = (e && e.parameter) || {};
  if (p.website) return ok_();                          // пастка для ботів
  if (p.event) return logClick_(p);

  var name  = String(p.name  || '').slice(0, 80).trim();
  var phone = String(p.phone || '').slice(0, 20).trim();
  var page  = String(p.page  || '').slice(0, 100);
  var src   = String(p.src   || '').slice(0, 100);
  if (!/^[+\d\s()-]{9,20}$/.test(phone)) return ok_();

  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TG_TOKEN');
  var chat  = props.getProperty('TG_CHAT');
  if (token && chat) {
    var text = 'Заявка з сайту: передзвоніть\n' +
               'Ім\'я: ' + (name || '-') + '\n' +
               'Телефон: ' + phone + '\n' +
               'Сторінка: ' + page + '\n' +
               'Звідки: ' + (src || '-');
    UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'post',
      payload: { chat_id: chat, text: text },
      muteHttpExceptions: true
    });
  }
  row_('Заявки', ['Дата', 'Ім\'я', 'Телефон', 'Сторінка', 'Звідки'], [new Date(), name, phone, page, src]);
  return ok_();
}

function logClick_(p) {
  var ev = String(p.event || '');
  if (['tel', 'viber', 'telegram'].indexOf(ev) < 0) return ok_();
  var names = { tel: 'Телефон', viber: 'Viber', telegram: 'Telegram' };
  row_('Кліки', ['Дата', 'Що натиснули', 'Сторінка', 'Звідки'],
       [new Date(), names[ev], String(p.page || '').slice(0, 100), String(p.src || '').slice(0, 100)]);
  return ok_();
}

function row_(sheetName, header, values) {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    var ss = SpreadsheetApp.openById(id);
    var sh = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);
    if (sh.getLastRow() === 0) { sh.appendRow(header); sh.setFrozenRows(1); }
    sh.appendRow(values.map(safe_));
  } finally {
    lock.releaseLock();
  }
}

// Текст, що починається з = + - @, таблиця могла б прийняти за формулу.
function safe_(v) {
  return (typeof v === 'string' && /^[=+\-@]/.test(v)) ? '\'' + v : v;
}

function ok_() {
  return ContentService.createTextOutput('ok');
}

/** Запустити один раз вручну після того, як ви написали боту /start: покаже chat_id у журналі. */
function showChatId() {
  var token = PropertiesService.getScriptProperties().getProperty('TG_TOKEN');
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getUpdates');
  var upd = JSON.parse(res.getContentText()).result || [];
  upd.forEach(function (u) {
    var m = u.message || {};
    if (m.chat) Logger.log('chat_id = ' + m.chat.id + ' (' + (m.chat.first_name || m.chat.title || '') + ')');
  });
  if (!upd.length) Logger.log('Порожньо: спершу напишіть боту /start у Telegram.');
}

/** Тест: пробна заявка (Telegram + таблиця) і пробне натискання (таблиця). */
function testMessage() {
  doPost({ parameter: { name: 'Тест', phone: '+380 00 000 00 00', page: '/test', src: 'пряме; вхід /test' } });
  doPost({ parameter: { event: 'tel', page: '/test', src: 'пряме; вхід /test' } });
}

/* ================================================================
 * 3) Щоденна статистика відвідувань з Cloudflare Web Analytics (додано 06.12.2026).
 *    Щодня ~07:00 (Київ) бере дані за вчора і пише в таблицю:
 *      аркуш «Відвідування по днях» - один рядок на день (накопичується);
 *      аркуш «Відвідування вчора»   - розбивки за вчора (перезаписується щодня).
 *    Властивість скрипта (Script Properties), не в коді:
 *      CF_API_TOKEN - API-токен Cloudflare з правом Account > Account Analytics > Read.
 *    Запуск один раз вручну: testCloudflare (перевірка), потім setupDailyTrigger.
 * ================================================================ */

var CF_ACCOUNT = '3560f2ca04976209de31ce33f6cc3d66';
var CF_SITE    = '9a85eea04c31469e9363e43d0c6c0be4';
var TZ         = 'Europe/Kiev';

function pullCloudflare() { pullCloudflareFor_(1); }

/** daysAgo=1 - вчора (за київським часом). */
function pullCloudflareFor_(daysAgo) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('CF_API_TOKEN');
  var id    = props.getProperty('SHEET_ID');
  if (!token || !id) throw new Error('Немає CF_API_TOKEN або SHEET_ID у властивостях скрипта');

  var b = kyivDayBounds_(daysAgo);
  var dims = { 'Сторінка': 'requestPath', 'Звідки': 'refererHost', 'Країна': 'countryName',
               'Пристрій': 'deviceType', 'Година (UTC)': 'datetimeHour' };
  var q = 'query($a:string!,$s:string!,$from:Time!,$to:Time!){viewer{accounts(filter:{accountTag:$a}){' +
          'total:rumPageloadEventsAdaptiveGroups(limit:1,filter:{siteTag:$s,bot:0,datetime_geq:$from,datetime_lt:$to}){count sum{visits}}';
  Object.keys(dims).forEach(function (k, i) {
    q += ' d' + i + ':rumPageloadEventsAdaptiveGroups(limit:100,orderBy:[count_DESC],filter:{siteTag:$s,bot:0,datetime_geq:$from,datetime_lt:$to})' +
         '{count sum{visits} dimensions{' + dims[k] + '}}';
  });
  q += '}}}';

  var res = UrlFetchApp.fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify({ query: q, variables: { a: CF_ACCOUNT, s: CF_SITE, from: b.from, to: b.to } })
  });
  var json = JSON.parse(res.getContentText());
  if (json.errors && json.errors.length) throw new Error('Cloudflare: ' + JSON.stringify(json.errors).slice(0, 500));
  var acc = json.data.viewer.accounts[0];
  var t = (acc.total && acc.total[0]) || { count: 0, sum: { visits: 0 } };

  var ss = SpreadsheetApp.openById(id);
  var days = ss.getSheetByName('Відвідування по днях') || ss.insertSheet('Відвідування по днях');
  if (days.getLastRow() === 0) { days.appendRow(['Дата', 'Перегляди', 'Візити']); days.setFrozenRows(1); }
  var last = days.getLastRow() > 1 ? days.getRange(days.getLastRow(), 1).getDisplayValue() : '';
  if (last !== b.label) days.appendRow([b.label, t.count, t.sum.visits]);

  var y = ss.getSheetByName('Відвідування вчора') || ss.insertSheet('Відвідування вчора');
  y.clearContents();
  var rows = [['Дата', 'Розріз', 'Значення', 'Перегляди', 'Візити'],
              [b.label, 'Усього', '', t.count, t.sum.visits]];
  Object.keys(dims).forEach(function (k, i) {
    (acc['d' + i] || []).forEach(function (r) {
      var f = dims[k], name = k, v = r.dimensions[f];
      if (f === 'refererHost' && !v) v = '(пряме / месенджер)';
      if (f === 'datetimeHour') { name = 'Година (Київ)'; v = Utilities.formatDate(new Date(v), TZ, 'HH:00'); }
      rows.push([b.label, name, safe_(String(v)), r.count, r.sum.visits]);
    });
  });
  y.getRange(1, 1, rows.length, 5).setValues(rows);
  return rows.length;
}

/** Межі доби за київським часом у UTC (враховує літній/зимовий час). */
function kyivDayBounds_(daysAgo) {
  var label = Utilities.formatDate(new Date(Date.now() - daysAgo * 864e5), TZ, 'yyyy-MM-dd');
  var next  = Utilities.formatDate(new Date(Date.now() - (daysAgo - 1) * 864e5), TZ, 'yyyy-MM-dd');
  return { label: label, from: kyivMidnightUtc_(label), to: kyivMidnightUtc_(next) };
}
function kyivMidnightUtc_(ymd) {
  var guess = new Date(ymd + 'T00:00:00Z');
  var off = Utilities.formatDate(guess, TZ, 'XXX');            // +02:00 або +03:00
  return new Date(ymd + 'T00:00:00' + off).toISOString();
}

/** Перевірка: записати статистику за вчора і показати кількість рядків у журналі. */
function testCloudflare() { Logger.log('Записано рядків: ' + pullCloudflareFor_(1)); }

/** Запустити один раз: щоденний запуск pullCloudflare о 07:00 за Києвом. */
function setupDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (tr.getHandlerFunction() === 'pullCloudflare') ScriptApp.deleteTrigger(tr);
  });
  ScriptApp.newTrigger('pullCloudflare').timeBased().atHour(7).everyDays(1).inTimezone(TZ).create();
  Logger.log('Готово: pullCloudflare щодня о 07:00 (Київ)');
}
