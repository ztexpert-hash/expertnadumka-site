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
