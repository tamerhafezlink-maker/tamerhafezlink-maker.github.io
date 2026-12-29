// أدوات مشتركة لصفحات الفنيين والدعم (تتصل بـ Google Apps Script)
(function () {
  const KEY = 'sb_session';
  const STATUS = {
    new: ['جديد', 'bg-warning text-dark'],
    assigned: ['تم التعيين', 'bg-info text-dark'],
    in_progress: ['جاري العمل', 'bg-primary'],
    done: ['مكتمل', 'bg-success'],
  };

  // تحويل مسارات REST القديمة إلى إجراءات (action) ترسل إلى Apps Script
  function route(path, method, body) {
    const parts = path.split('?');
    const p = parts[0];
    const qs = new URLSearchParams(parts[1] || '');
    let m;
    if (method === 'GET' && p === '/api/requests') return ['listRequests', { status: qs.get('status') || '' }];
    if (method === 'PATCH' && (m = p.match(/^\/api\/requests\/(\d+)$/))) return ['updateRequest', Object.assign({ id: Number(m[1]) }, body || {})];
    if (method === 'GET' && p === '/api/technicians') return ['listTechs', {}];
    if (method === 'POST' && p === '/api/reports') return ['createReport', body || {}];
    if (method === 'GET' && p === '/api/reports') return ['listReports', { request_id: qs.get('request_id') || '' }];
    if (method === 'POST' && p === '/api/logout') return ['logout', {}];
    throw new Error('إجراء غير مدعوم');
  }

  const SB = {
    STATUS,

    base() {
      return String((window.SB_CONFIG && window.SB_CONFIG.API_BASE) || '');
    },

    session() {
      try { return JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { return null; }
    },
    save(s) { sessionStorage.setItem(KEY, JSON.stringify(s)); },
    clear() { sessionStorage.removeItem(KEY); },

    // نرسل POST بنص عادي (text/plain) لتجنب مشكلة CORS المسبقة مع Apps Script
    async call(action, payload = {}) {
      const s = SB.session();
      const res = await fetch(SB.base(), {
        method: 'POST',
        headers: { 'content-type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action: action, token: s ? s.token : '' }, payload)),
      });
      let data;
      try { data = await res.json(); } catch (e) { throw new Error('تعذر الاتصال بالخادم'); }
      if (data.error === 'unauthorized' && s) {
        SB.clear();
        location.reload();
        throw new Error('انتهت الجلسة، يرجى تسجيل الدخول مجدداً');
      }
      if (data.error) throw new Error(data.error);
      return data;
    },

    api(path, opts = {}) {
      const [action, payload] = route(path, opts.method || 'GET', opts.body);
      return SB.call(action, payload);
    },

    // إنشاء عناصر DOM بأمان (بدون innerHTML) لتجنب حقن الكود
    el(tag, attrs = {}, kids = []) {
      const n = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null) continue;
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v);
      }
      for (const c of [].concat(kids)) {
        if (c == null) continue;
        n.append(c.nodeType ? c : document.createTextNode(String(c)));
      }
      return n;
    },

    select(options, value) {
      const s = SB.el('select', { class: 'form-select' });
      for (const [v, t] of options) {
        const o = SB.el('option', { text: t });
        o.value = v;
        s.append(o);
      }
      s.value = value == null ? '' : String(value);
      return s;
    },

    badge(status) {
      const [t, c] = STATUS[status] || [status, 'bg-secondary'];
      return SB.el('span', { class: 'badge ' + c, text: t });
    },

    date(ts) { return new Date(ts).toLocaleString('ar-EG'); },

    alert(text, kind = 'danger') {
      return SB.el('div', { class: 'alert alert-' + kind + ' small', text });
    },

    // شاشة تسجيل الدخول لدور محدد
    renderLogin(root, role, onOk) {
      const msg = SB.el('div', { class: 'alert alert-danger small d-none' });
      const user = SB.el('input', { class: 'form-control', autocomplete: 'username', required: '', placeholder: 'اسم المستخدم' });
      const pin = SB.el('input', { class: 'form-control', type: 'password', inputmode: 'numeric', autocomplete: 'current-password', required: '', placeholder: 'رقم الدخول' });
      const btn = SB.el('button', { class: 'btn btn-primary w-100 py-2 fw-bold', type: 'submit', text: 'دخول' });
      const form = SB.el('form', { class: 'vstack gap-3' }, [
        SB.el('div', {}, [SB.el('label', { class: 'form-label fw-bold small text-secondary', text: 'اسم المستخدم' }), user]),
        SB.el('div', {}, [SB.el('label', { class: 'form-label fw-bold small text-secondary', text: 'رقم الدخول' }), pin]),
        msg,
        btn,
      ]);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        msg.classList.add('d-none');
        btn.disabled = true;
        try {
          const data = await SB.call('login', { username: user.value, pin: pin.value });
          if (data.role !== role) throw new Error('هذا الحساب ليس لديه صلاحية لهذه الصفحة');
          SB.save({ token: data.token, role: data.role, name: data.display_name });
          onOk();
        } catch (x) {
          msg.textContent = x.message === 'invalid credentials'
            ? 'اسم المستخدم أو رقم الدخول غير صحيح'
            : x.message;
          msg.classList.remove('d-none');
        } finally {
          btn.disabled = false;
        }
      });

      root.replaceChildren(
        SB.el('div', { class: 'container py-5', style: 'max-width:420px' }, [
          SB.el('div', { class: 'app-header mb-4' }, [
            SB.el('h5', { class: 'fw-bold mb-1', text: 'SMART BOARD EGYPT' }),
            SB.el('small', { text: role === 'tech' ? 'بوابة الفنيين' : 'لوحة الدعم الفني' }),
          ]),
          SB.el('div', { class: 'card card-req p-4' }, [form]),
        ])
      );
      user.focus();
    },

    header(title, sub, onLogout) {
      return SB.el('div', { class: 'app-header d-flex justify-content-between align-items-center' }, [
        SB.el('div', {}, [
          SB.el('h5', { class: 'fw-bold mb-0', text: title }),
          SB.el('small', { text: sub }),
        ]),
        SB.el('button', { class: 'btn btn-light btn-sm', text: 'خروج', onclick: onLogout }),
      ]);
    },
  };

  window.SB = SB;
})();
