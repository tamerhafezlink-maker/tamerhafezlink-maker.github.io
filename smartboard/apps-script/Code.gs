/**
 * SMART BOARD - الخادم على Google Sheets (Google Apps Script)
 * يعمل من داخل ملف Google Sheet (Extensions > Apps Script). انظر README.md
 */

const SHEETS = {
  users: ['id', 'username', 'pin_hash', 'salt', 'role', 'display_name', 'active'],
  sessions: ['token', 'user_id', 'expires_at'],
  requests: ['id', 'created_at', 'updated_at', 'client_name', 'client_phone', 'client_address', 'serial_number', 'issue_type', 'notes', 'status', 'assigned_to'],
  reports: ['id', 'request_id', 'technician_id', 'technician_name', 'report_type', 'screen_serial', 'work_done', 'parts_used', 'result', 'created_at'],
  field_reports: ['id', 'created_at', 'report_date', 'technician_id', 'technician_name', 'report_type', 'customer_name', 'customer_phone', 'customer_address', 'serial_number', 'work_done', 'parts_used', 'result', 'notes'],
};
const ISSUE_MAX = 2000;
const REQUEST_STATUSES = ['new', 'assigned', 'in_progress', 'done'];
const REPORT_TYPES = ['installation', 'maintenance'];
const REPORT_RESULTS = ['completed', 'pending'];
const SESSION_HOURS = 12;
const HASH_ROUNDS = 5000;

// ---------- أدوات عامة ----------
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function fail_(msg) { throw new Error(msg); }
function str_(v) { return v == null ? '' : String(v).trim(); }
function sheet_(name) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); }

// يمنع Sheets من تحويل الأرقام (مثل +20 أو 0100) أو تنفيذ الصيغ
function text_(v) {
  const s = String(v);
  return /^[=+\-@0-9']/.test(s) ? "'" + s : s;
}

function rows_(name) {
  const values = sheet_(name).getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0];
  return values.slice(1)
    .map((r, i) => {
      const o = { _row: i + 2 };
      headers.forEach((k, j) => { o[k] = r[j]; });
      return o;
    })
    .filter((o) => o[headers[0]] !== '');
}

function append_(name, obj) {
  sheet_(name).appendRow(SHEETS[name].map((k) => {
    const v = obj[k];
    if (v == null) return '';
    return typeof v === 'string' ? text_(v) : v;
  }));
}

function update_(name, rowNum, changes) {
  const sh = sheet_(name);
  const headers = SHEETS[name];
  Object.keys(changes).forEach((k) => {
    const v = changes[k];
    const value = v == null ? '' : (typeof v === 'string' ? text_(v) : v);
    sh.getRange(rowNum, headers.indexOf(k) + 1).setValue(value);
  });
}

function nextId_(name) {
  return rows_(name).reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
}

function hashPin_(pin, salt) {
  let h = salt + ':' + pin;
  for (let i = 0; i < HASH_ROUNDS; i++) {
    h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h)
      .map((b) => ('0' + (b & 0xff).toString(16)).slice(-2))
      .join('');
  }
  return h;
}

function randomHex_() {
  return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
}

function isActive_(v) {
  return v === 1 || v === true || String(v) === '1' || String(v).toUpperCase() === 'TRUE';
}

function techNames_() {
  const map = {};
  rows_('users').forEach((u) => { map[String(u.id)] = String(u.display_name); });
  return map;
}

function currentUser_(token) {
  if (!token) return null;
  const s = rows_('sessions').find((x) => String(x.token) === String(token));
  if (!s || Number(s.expires_at) < Date.now()) return null;
  const u = rows_('users').find((x) => String(x.id) === String(s.user_id));
  if (!u || !isActive_(u.active)) return null;
  return { id: Number(u.id), username: String(u.username), role: String(u.role), display_name: String(u.display_name) };
}

// ---------- العميل: إنشاء طلب (عام) ----------
function createRequest_(b) {
  const f = {
    client_name: str_(b.client_name),
    client_phone: str_(b.client_phone),
    client_address: str_(b.client_address),
    serial_number: str_(b.serial_number),
    issue_type: str_(b.issue_type),
    notes: str_(b.notes),
  };
  if (!f.client_name || !f.client_phone || !f.client_address || !f.issue_type || !f.notes) {
    fail_('يرجى تعبئة الحقول المطلوبة');
  }
  Object.keys(f).forEach((k) => { if (f[k].length > ISSUE_MAX) fail_('النص طويل جداً'); });
  if (!/^[0-9+\s-]{6,20}$/.test(f.client_phone)) fail_('رقم الجوال غير صالح');

  const now = Date.now();
  const id = nextId_('requests');
  append_('requests', Object.assign({ id: id, created_at: now, updated_at: now, status: 'new', assigned_to: '' }, f));
  return { id: id, code: 'SB-' + id };
}

// ---------- تسجيل الدخول ----------
function login_(b) {
  const username = str_(b.username).toLowerCase();
  const pin = str_(b.pin);
  const u = username && pin
    ? rows_('users').find((x) => String(x.username).toLowerCase() === username && isActive_(x.active))
    : null;
  if (!u || hashPin_(pin, String(u.salt)) !== String(u.pin_hash)) fail_('invalid credentials');

  const token = randomHex_();
  append_('sessions', { token: token, user_id: Number(u.id), expires_at: Date.now() + SESSION_HOURS * 3600 * 1000 });
  return { token: token, role: String(u.role), display_name: String(u.display_name) };
}

function logout_(token) {
  const s = rows_('sessions').find((x) => String(x.token) === String(token));
  if (s) sheet_('sessions').deleteRow(s._row);
  return { ok: true };
}

// ---------- الطلبات (دعم وفنيون) ----------
function publicRequest_(r, names) {
  return {
    id: Number(r.id),
    created_at: Number(r.created_at),
    updated_at: Number(r.updated_at),
    client_name: str_(r.client_name),
    client_phone: str_(r.client_phone),
    client_address: str_(r.client_address),
    serial_number: str_(r.serial_number),
    issue_type: str_(r.issue_type),
    notes: str_(r.notes),
    status: str_(r.status),
    assigned_to: r.assigned_to === '' ? null : Number(r.assigned_to),
    tech_name: names[String(r.assigned_to)] || null,
  };
}

function listRequests_(user, b) {
  let list = rows_('requests');
  if (user.role === 'tech') return { requests: [] }; // الفني لا يرى طلبات العملاء
  if (b.status && REQUEST_STATUSES.indexOf(b.status) !== -1) list = list.filter((r) => r.status === b.status);
  list.sort((a, c) => Number(c.created_at) - Number(a.created_at));
  const names = techNames_();
  return { requests: list.slice(0, 200).map((r) => publicRequest_(r, names)) };
}

function updateRequest_(user, b) {
  if (user.role !== 'support') fail_('forbidden');
  const id = Number(b.id);
  const r = rows_('requests').find((x) => Number(x.id) === id);
  if (!r) fail_('الطلب غير موجود');

  const changes = { updated_at: Date.now() };
  if ('status' in b) {
    if (REQUEST_STATUSES.indexOf(b.status) === -1) fail_('حالة غير صالحة');
    changes.status = b.status;
  }
  if ('assigned_to' in b) {
    if (b.assigned_to === null || b.assigned_to === '') {
      changes.assigned_to = '';
    } else {
      const t = rows_('users').find((x) => Number(x.id) === Number(b.assigned_to) && x.role === 'tech' && isActive_(x.active));
      if (!t) fail_('الفني غير موجود');
      changes.assigned_to = Number(t.id);
      if (!('status' in b) && r.status === 'new') changes.status = 'assigned';
    }
  }
  update_('requests', r._row, changes);
  return { ok: true };
}

function listTechs_() {
  const techs = rows_('users')
    .filter((u) => u.role === 'tech' && isActive_(u.active))
    .map((u) => ({ id: Number(u.id), display_name: String(u.display_name) }));
  techs.sort((a, c) => (a.display_name < c.display_name ? -1 : 1));
  return { technicians: techs };
}

// ---------- تقارير التركيب والصيانة ----------
function createReport_(user, b) {
  fail_('forbidden'); // تم فصل تقارير الفنيين عن طلبات العملاء
  const requestId = Number(b.request_id);
  const reportType = str_(b.report_type);
  const workDone = str_(b.work_done);
  const result = str_(b.result) || 'completed';
  if (!requestId) fail_('رقم الطلب غير صالح');
  if (REPORT_TYPES.indexOf(reportType) === -1) fail_('نوع الزيارة غير صالح');
  if (!workDone) fail_('يرجى كتابة ما تم تنفيذه');
  if (REPORT_RESULTS.indexOf(result) === -1) fail_('النتيجة غير صالحة');
  if (workDone.length > ISSUE_MAX || str_(b.parts_used).length > ISSUE_MAX) fail_('النص طويل جداً');

  const r = rows_('requests').find((x) => Number(x.id) === requestId);
  if (!r) fail_('الطلب غير موجود');
  if (String(r.assigned_to) !== String(user.id)) fail_('هذا الطلب غير معيّن لك');

  const now = Date.now();
  const id = nextId_('reports');
  append_('reports', {
    id: id,
    request_id: requestId,
    technician_id: user.id,
    technician_name: user.display_name,
    report_type: reportType,
    screen_serial: str_(b.screen_serial),
    work_done: workDone,
    parts_used: str_(b.parts_used),
    result: result,
    created_at: now,
  });
  const status = result === 'completed' ? 'done' : 'in_progress';
  update_('requests', r._row, { status: status, updated_at: now });
  return { id: id, status: status };
}

function listReports_(b) {
  const rid = b.request_id ? Number(b.request_id) : null;
  let list = rows_('reports');
  if (rid) list = list.filter((x) => Number(x.request_id) === rid);
  list.sort((a, c) => Number(c.created_at) - Number(a.created_at));
  return {
    reports: list.slice(0, 200).map((x) => ({
      id: Number(x.id),
      request_id: Number(x.request_id),
      technician_name: str_(x.technician_name),
      report_type: str_(x.report_type),
      screen_serial: str_(x.screen_serial),
      work_done: str_(x.work_done),
      parts_used: str_(x.parts_used),
      result: str_(x.result),
      created_at: Number(x.created_at),
    })),
  };
}

// ---------- تقارير التركيب والصيانة الخارجية (للفنيين فقط) ----------
function createFieldReport_(user, b) {
  if (user.role !== 'tech') fail_('forbidden');
  const reportType = str_(b.report_type);
  const workDone = str_(b.work_done);
  const result = str_(b.result) || 'completed';
  if (['installation', 'maintenance'].indexOf(reportType) === -1) fail_('نوع الزيارة غير صالح');
  if (!workDone) fail_('يرجى كتابة ما تم تنفيذه');
  if (REPORT_RESULTS.indexOf(result) === -1) fail_('النتيجة غير صالحة');

  const f = {
    customer_name: str_(b.customer_name),
    customer_phone: str_(b.customer_phone),
    customer_address: str_(b.customer_address),
    serial_number: str_(b.serial_number),
    parts_used: str_(b.parts_used),
    notes: str_(b.notes),
  };
  if (!f.customer_name) fail_('يرجى كتابة اسم العميل');
  Object.keys(f).forEach((k) => { if (f[k].length > ISSUE_MAX) fail_('النص طويل جداً'); });
  if (workDone.length > ISSUE_MAX) fail_('النص طويل جداً');

  const id = nextId_('field_reports');
  append_('field_reports', Object.assign({
    id: id,
    created_at: Date.now(),
    report_date: str_(b.report_date),
    technician_id: user.id,
    technician_name: user.display_name,
    report_type: reportType,
    work_done: workDone,
    result: result,
  }, f));
  return { id: id, code: 'FR-' + id };
}

// ---------- نقطة الدخول ----------
function doGet() {
  return json_({ ok: true, service: 'smartboard' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = str_(b.action);

    if (action === 'createRequest') return json_(createRequest_(b));
    if (action === 'login') return json_(login_(b));

    const user = currentUser_(str_(b.token));
    if (!user) return json_({ error: 'unauthorized' });

    switch (action) {
      case 'logout': return json_(logout_(str_(b.token)));
      case 'me': return json_(user);
      case 'listRequests': return json_(listRequests_(user, b));
      case 'updateRequest': return json_(updateRequest_(user, b));
      case 'listTechs': return json_(listTechs_());
      case 'createReport': return json_(createReport_(user, b));
      case 'createFieldReport': return json_(createFieldReport_(user, b));
      case 'listReports': return json_(listReports_(b));
      default: fail_('إجراء غير معروف');
    }
  } catch (err) {
    return json_({ error: err.message });
  } finally {
    try { lock.releaseLock(); } catch (e) { /* لا شيء */ }
  }
}

// ---------- أدوات الإعداد (تُشغَّل يدوياً من المحرر) ----------

// 1) شغّل setup مرة واحدة لإنشاء الجداول
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEETS).forEach((name) => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) sh.appendRow(SHEETS[name]);
    sh.setFrozenRows(1);
  });
}

// 2) لإضافة حساب: عدّل القيم داخل الدالة ثم شغّلها من المحرر (Run)
function addUser() {
  const username = 'tech1';          // اسم المستخدم (إنجليزي بدون مسافات)
  const pin = '123456';              // رقم الدخول (4 أرقام على الأقل)
  const role = 'tech';               // tech للفنيين، support لفريق الدعم
  const displayName = 'أحمد الفني';  // الاسم الذي يظهر في التطبيق

  if (!username || pin.length < 4) throw new Error('بيانات غير صالحة');
  if (['tech', 'support'].indexOf(role) === -1) throw new Error('الدور غير صالح');
  if (rows_('users').some((u) => String(u.username).toLowerCase() === username.toLowerCase())) {
    throw new Error('اسم المستخدم موجود مسبقاً');
  }
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 32);
  append_('users', {
    id: nextId_('users'),
    username: username.toLowerCase(),
    pin_hash: hashPin_(pin, salt),
    salt: salt,
    role: role,
    display_name: displayName,
    active: 1,
  });
  Logger.log('تمت إضافة المستخدم: ' + username);
}
