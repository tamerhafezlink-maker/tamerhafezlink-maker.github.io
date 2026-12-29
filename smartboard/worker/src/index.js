// SMART BOARD API - Cloudflare Worker + D1 database (خاص، غير علني)
// الواجهة الأمامية (GitHub Pages) تتصل بهذا الـ API فقط.

const ISSUE_MAX = 2000;
const REQUEST_STATUSES = ['new', 'assigned', 'in_progress', 'done'];
const REPORT_TYPES = ['installation', 'maintenance'];
const REPORT_RESULTS = ['completed', 'pending'];
const SESSION_HOURS = 12;
const PBKDF2_ITERATIONS = 100000;

function cors() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
    'access-control-allow-headers': 'content-type,authorization,x-admin-token',
    'access-control-max-age': '86400',
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...cors() },
  });
}

const err = (msg, status = 400) => json({ error: msg }, status);

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => Uint8Array.from(hex.match(/../g).map((h) => parseInt(h, 16)));
const randomHex = (n = 16) => toHex(crypto.getRandomValues(new Uint8Array(n)));
const str = (v) => (typeof v === 'string' ? v.trim() : '');

async function hashPin(pin, saltHex) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(saltHex), iterations: PBKDF2_ITERATIONS },
    key,
    256
  );
  return toHex(bits);
}

function bearer(request) {
  const h = request.headers.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
}

async function authenticate(request, env) {
  const token = bearer(request);
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.role, u.display_name, u.active, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ?`
  ).bind(token).first();
  if (!row || !row.active || row.expires_at < Date.now()) return null;
  return row;
}

async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : null;
  } catch (e) {
    return null;
  }
}

// ---------- العميل: إنشاء طلب صيانة (عام) ----------
async function createRequest(request, env) {
  const b = await readJson(request);
  if (!b) return err('بيانات غير صالحة');
  const f = {
    client_name: str(b.client_name),
    client_phone: str(b.client_phone),
    client_address: str(b.client_address),
    serial_number: str(b.serial_number),
    issue_type: str(b.issue_type),
    notes: str(b.notes),
  };
  if (!f.client_name || !f.client_phone || !f.client_address || !f.issue_type || !f.notes) {
    return err('يرجى تعبئة الحقول المطلوبة');
  }
  for (const k of Object.keys(f)) {
    if (f[k].length > ISSUE_MAX) return err('النص طويل جداً');
  }
  if (!/^[0-9+\s-]{6,20}$/.test(f.client_phone)) return err('رقم الجوال غير صالح');

  const now = Date.now();
  const r = await env.DB.prepare(
    `INSERT INTO requests (client_name, client_phone, client_address, serial_number, issue_type, notes, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'new', ?, ?)`
  ).bind(f.client_name, f.client_phone, f.client_address, f.serial_number, f.issue_type, f.notes, now, now).run();
  const id = r.meta.last_row_id;
  return json({ id, code: 'SB-' + id }, 201);
}

// ---------- تسجيل الدخول ----------
async function login(request, env) {
  const b = (await readJson(request)) || {};
  const username = str(b.username).toLowerCase();
  const pin = str(b.pin);
  if (!username || !pin) return err('invalid credentials', 401);

  const u = await env.DB.prepare('SELECT * FROM users WHERE username = ? AND active = 1').bind(username).first();
  if (!u) return err('invalid credentials', 401);
  if ((await hashPin(pin, u.salt)) !== u.pin_hash) return err('invalid credentials', 401);

  const token = randomHex(32);
  await env.DB.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(token, u.id, Date.now() + SESSION_HOURS * 3600 * 1000).run();
  return json({ token, role: u.role, display_name: u.display_name });
}

// ---------- إضافة مستخدم (المدير فقط، بالتوكن السري ADMIN_TOKEN) ----------
async function adminCreateUser(request, env) {
  if (!env.ADMIN_TOKEN || request.headers.get('x-admin-token') !== env.ADMIN_TOKEN) return err('forbidden', 403);
  const b = (await readJson(request)) || {};
  const username = str(b.username).toLowerCase();
  const pin = str(b.pin);
  const role = str(b.role);
  const displayName = str(b.display_name);
  if (!username || !displayName) return err('اسم المستخدم والاسم مطلوبان');
  if (pin.length < 4) return err('رقم الدخول يجب ألا يقل عن 4 أرقام');
  if (!['support', 'tech'].includes(role)) return err('الدور يجب أن يكون support أو tech');

  const salt = randomHex(16);
  await env.DB.prepare(
    'INSERT INTO users (username, pin_hash, salt, role, display_name, active) VALUES (?, ?, ?, ?, ?, 1)'
  ).bind(username, await hashPin(pin, salt), salt, role, displayName).run();
  return json({ ok: true, username }, 201);
}

// ---------- الطلبات (للدعم والفنيين فقط) ----------
async function listRequests(url, env, user) {
  const status = url.searchParams.get('status');
  let sql = `SELECT r.*, u.display_name AS tech_name
               FROM requests r LEFT JOIN users u ON u.id = r.assigned_to
              WHERE 1=1`;
  const binds = [];
  if (user.role === 'tech') {
    sql += ' AND r.assigned_to = ?';
    binds.push(user.id);
  }
  if (status && REQUEST_STATUSES.includes(status)) {
    sql += ' AND r.status = ?';
    binds.push(status);
  }
  sql += ' ORDER BY r.created_at DESC LIMIT 200';
  const { results } = await env.DB.prepare(sql).bind(...binds).all();
  return json({ requests: results });
}

async function updateRequest(id, request, env, user) {
  if (user.role !== 'support') return err('forbidden', 403);
  const b = (await readJson(request)) || {};
  const sets = [];
  const binds = [];

  if ('status' in b) {
    if (!REQUEST_STATUSES.includes(b.status)) return err('حالة غير صالحة');
    sets.push('status = ?');
    binds.push(b.status);
  }
  if ('assigned_to' in b) {
    if (b.assigned_to === null || b.assigned_to === '') {
      sets.push('assigned_to = NULL');
    } else {
      const tech = await env.DB.prepare("SELECT id FROM users WHERE id = ? AND role = 'tech' AND active = 1")
        .bind(Number(b.assigned_to)).first();
      if (!tech) return err('الفني غير موجود');
      sets.push('assigned_to = ?');
      binds.push(tech.id);
      if (!('status' in b)) sets.push("status = CASE WHEN status = 'new' THEN 'assigned' ELSE status END");
    }
  }
  if (!sets.length) return err('لا توجد تعديلات');
  sets.push('updated_at = ?');
  binds.push(Date.now(), id);

  const r = await env.DB.prepare(`UPDATE requests SET ${sets.join(', ')} WHERE id = ?`).bind(...binds).run();
  if (!r.meta.changes) return err('الطلب غير موجود', 404);
  return json({ ok: true });
}

async function listTechs(env) {
  const { results } = await env.DB.prepare(
    "SELECT id, display_name FROM users WHERE role = 'tech' AND active = 1 ORDER BY display_name"
  ).all();
  return json({ technicians: results });
}

// ---------- تقارير التركيب والصيانة ----------
async function createReport(request, env, user) {
  if (user.role !== 'tech') return err('forbidden', 403);
  const b = (await readJson(request)) || {};
  const requestId = Number(b.request_id);
  const reportType = str(b.report_type);
  const workDone = str(b.work_done);
  const result = str(b.result) || 'completed';
  if (!Number.isInteger(requestId)) return err('رقم الطلب غير صالح');
  if (!REPORT_TYPES.includes(reportType)) return err('نوع الزيارة غير صالح');
  if (!workDone) return err('يرجى كتابة ما تم تنفيذه');
  if (!REPORT_RESULTS.includes(result)) return err('النتيجة غير صالحة');
  if (workDone.length > ISSUE_MAX || str(b.parts_used).length > ISSUE_MAX) return err('النص طويل جداً');

  const req = await env.DB.prepare('SELECT id, assigned_to FROM requests WHERE id = ?').bind(requestId).first();
  if (!req) return err('الطلب غير موجود', 404);
  if (req.assigned_to !== user.id) return err('هذا الطلب غير معيّن لك', 403);

  const now = Date.now();
  const r = await env.DB.prepare(
    `INSERT INTO reports (request_id, technician_id, report_type, screen_serial, work_done, parts_used, result, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(requestId, user.id, reportType, str(b.screen_serial), workDone, str(b.parts_used), result, now).run();

  const newStatus = result === 'completed' ? 'done' : 'in_progress';
  await env.DB.prepare('UPDATE requests SET status = ?, updated_at = ? WHERE id = ?').bind(newStatus, now, requestId).run();
  return json({ id: r.meta.last_row_id, status: newStatus }, 201);
}

async function listReports(url, env) {
  const rid = url.searchParams.get('request_id');
  const requestId = rid && Number.isInteger(Number(rid)) ? Number(rid) : null;
  const { results } = await env.DB.prepare(
    `SELECT rp.*, u.display_name AS technician_name
       FROM reports rp JOIN users u ON u.id = rp.technician_id
      WHERE (?1 IS NULL OR rp.request_id = ?1)
      ORDER BY rp.created_at DESC LIMIT 200`
  ).bind(requestId).all();
  return json({ reports: results });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors() });
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');
    const method = request.method;

    try {
      // مسارات عامة
      if (path === '/api/health') return json({ ok: true });
      if (method === 'POST' && path === '/api/requests') return await createRequest(request, env);
      if (method === 'POST' && path === '/api/login') return await login(request, env);
      if (method === 'POST' && path === '/api/admin/users') return await adminCreateUser(request, env);

      // مسارات تتطلب تسجيل دخول
      const user = await authenticate(request, env);
      if (!user) return err('unauthorized', 401);

      if (method === 'POST' && path === '/api/logout') {
        await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(bearer(request)).run();
        return json({ ok: true });
      }
      if (method === 'GET' && path === '/api/me') {
        return json({ id: user.id, username: user.username, role: user.role, display_name: user.display_name });
      }
      if (method === 'GET' && path === '/api/requests') return await listRequests(url, env, user);
      const m = path.match(/^\/api\/requests\/(\d+)$/);
      if (m && method === 'PATCH') return await updateRequest(Number(m[1]), request, env, user);
      if (method === 'GET' && path === '/api/technicians') return await listTechs(env);
      if (method === 'POST' && path === '/api/reports') return await createReport(request, env, user);
      if (method === 'GET' && path === '/api/reports') return await listReports(url, env);

      return err('not found', 404);
    } catch (e) {
      return err('server error', 500);
    }
  },
};
