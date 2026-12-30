/* FINQUEST — admin vault client */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BN_MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
  const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const bn = (v) => String(v).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
  const fmtMoney = (n) => {
    const num = Number(n) || 0;
    const neg = num < 0;
    const abs = Math.abs(num);
    const frac = Math.abs(abs - Math.round(abs)) > 0.004;
    return (neg ? '−' : '') + '৳' + abs.toLocaleString('en-IN', { maximumFractionDigits: frac ? 2 : 0 });
  };
  const fmtDate = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return `${bn(d.getDate())} ${BN_MONTHS[d.getMonth()]} ${bn(d.getFullYear())}`;
  };
  const fmtDateTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return `${bn(d.getDate())} ${BN_MONTHS[d.getMonth()]}, ${bn(String(d.getHours()).padStart(2, '0'))}:${bn(String(d.getMinutes()).padStart(2, '0'))}`;
  };

  const state = { admin: false, overview: null, query: '', };

  async function api(path, { method = 'GET', body } = {}) {
    let res;
    try {
      res = await fetch(path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    } catch (_) { throw new Error('নেটওয়ার্ক সমস্যা। আবার চেষ্টা করো।'); }
    let data = {};
    try { data = await res.json(); } catch (_) { /* ignore */ }
    if (!res.ok) throw new Error(data.error || 'কিছু একটা ভুল হয়েছে।');
    return data;
  }

  function toast(msg, type = '') {
    const root = $('#vToastRoot');
    const el = document.createElement('div');
    el.className = 'v-toast ' + type;
    el.textContent = msg;
    root.appendChild(el);
    while (root.children.length > 3) root.removeChild(root.firstElementChild);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .25s'; setTimeout(() => el.remove(), 260); }, 2600);
  }

  /* ---------------- views ---------------- */
  function showLogin() {
    state.admin = false;
    $('#vaultApp').classList.add('hidden');
    $('#vaultLogin').classList.remove('hidden');
  }

  async function showApp() {
    state.admin = true;
    $('#vaultLogin').classList.add('hidden');
    $('#vaultApp').classList.remove('hidden');
    await loadOverview();
  }

  async function loadOverview(quiet = false) {
    try {
      const res = await api('/api/admin/overview');
      state.overview = res;
      renderStats();
      renderUsers();
      renderAnnouncement(res.announcement);
    } catch (ex) {
      if (!quiet) toast(ex.message, 'error');
      if (/প্রবেশ|401/.test(ex.message)) showLogin();
    }
  }

  function renderStats() {
    const s = state.overview?.stats;
    if (!s) return;
    const tiles = [
      { label: 'মোট ইউজার', value: bn(s.users), cls: 'gold', sub: 'নিবন্ধিত অ্যাকাউন্ট' },
      { label: 'আজ সক্রিয়', value: bn(s.activeToday), cls: 'lime', sub: 'আজ হিসাব হালনাগাদ করেছে' },
      { label: 'মোট আয়', value: fmtMoney(s.totalIncome), cls: 'mint', sub: 'সব ইউজারের যোগফল' },
      { label: 'মোট খরচ', value: fmtMoney(s.totalExpense), cls: 'coral', sub: 'সব ইউজারের যোগফল' },
      { label: 'মোট সঞ্চয়', value: fmtMoney(s.totalSavings), cls: 'cyan', sub: 'সব ইউজারের নিট সঞ্চয়' },
      { label: 'মোট লক্ষ্য', value: bn(s.goals), cls: 'violet', sub: 'সব ইউজারের মিলিয়ে' },
    ];
    $('#vStats').innerHTML = tiles.map((t, i) => `
      <div class="v-stat" style="animation-delay:${i * 40}ms">
        <small>${t.label}</small>
        <b class="${t.cls}">${esc(t.value)}</b>
        <span>${t.sub}</span>
      </div>`).join('');
  }

  function renderUsers() {
    const users = state.overview?.users || [];
    const q = state.query.trim().toLowerCase();
    const filtered = q ? users.filter((u) => (u.name + ' ' + u.email).toLowerCase().includes(q)) : users;
    if (!users.length) {
      $('#vUsers').innerHTML = `<div class="v-empty"><span>🫥</span><b>এখনো কোনো ইউজার নেই</b><small>কেউ অ্যাকাউন্ট খুললেই এখানে দেখা যাবে।</small></div>`;
      return;
    }
    if (!filtered.length) {
      $('#vUsers').innerHTML = `<div class="v-empty"><span>🔍</span><b>কিছু পাওয়া যায়নি</b><small>“${esc(state.query)}” নামে কোনো ইউজার নেই।</small></div>`;
      return;
    }
    $('#vUsers').innerHTML = `
      <div class="v-table-wrap">
        <table class="v-table">
          <thead><tr>
            <th>ইউজার</th><th>লেভেল / XP</th><th>সঞ্চয়</th><th>খরচ</th><th>লক্ষ্য</th><th>শেষ লগইন</th><th style="text-align:right">অ্যাকশন</th>
          </tr></thead>
          <tbody>
            ${filtered.map((u) => `
              <tr>
                <td>
                  <div class="v-user">
                    <span class="v-avatar">${esc((u.name || '?').trim().charAt(0).toUpperCase())}</span>
                    <span style="min-width:0"><b>${esc(u.name)}</b><small>${esc(u.email)}</small></span>
                  </div>
                </td>
                <td><span class="v-lv">Lv ${bn(u.level)} · ${bn(u.xp)} XP</span></td>
                <td><span class="v-num cyan">${fmtMoney(u.totals.savings)}</span></td>
                <td><span class="v-num coral">${fmtMoney(u.totals.expense)}</span></td>
                <td><span class="v-num muted">${bn(u.counts.goals)}টি</span></td>
                <td><span class="v-num muted" style="font-family:var(--font-bn);font-size:12.5px">${esc(fmtDateTime(u.lastLoginAt || u.createdAt))}</span></td>
                <td>
                  <div class="v-actions">
                    <button type="button" class="v-mini" data-v-view="${u.id}">বিস্তারিত</button>
                    <button type="button" class="v-mini danger" data-v-del="${u.id}" data-v-name="${esc(u.name)}">মুছো</button>
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderAnnouncement(a) {
    if (!a) return;
    $('#vAnnText').value = a.text || '';
    $('#vAnnActive').checked = !!a.active;
    const pill = $('#vAnnState');
    pill.textContent = a.active ? 'চালু আছে' : 'বন্ধ';
    pill.classList.toggle('on', !!a.active);
  }

  /* ---------------- user detail modal ---------------- */
  function closeModal() { $('#vModalRoot').innerHTML = ''; document.removeEventListener('keydown', escClose); }
  function escClose(e) { if (e.key === 'Escape') closeModal(); }

  async function viewUser(id) {
    try {
      const { user } = await api('/api/admin/user/' + id);
      const s = user.summary;
      const goals = (user.goals || []).map((g) => `<div class="row"><span>${esc(g.icon)} ${esc(g.title)}</span><b>${fmtMoney(g.saved)} / ${fmtMoney(g.target)}</b></div>`).join('');
      const recentExp = (user.expenses || []).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 5).map((e) => `<div class="row"><span>${esc(e.note || e.category)} · ${esc(e.category)}</span><b>${fmtMoney(e.amount)}</b></div>`).join('');
      const debts = (user.debts || []).slice(0, 5).map((d) => `<div class="row"><span>${esc(d.person)} · ${d.type === 'lent' ? 'পাবে' : 'দেবে'}</span><b>বাকি ${fmtMoney(Math.max(0, d.amount - (d.paid || 0)))}</b></div>`).join('');
      const root = $('#vModalRoot');
      root.innerHTML = `
        <div class="v-modal-backdrop" data-v-close>
          <div class="v-modal" role="dialog" aria-modal="true">
            <div class="v-modal-head">
              <h3>${esc(user.name)} <span class="v-tag">Lv ${bn(user.level)}</span></h3>
              <button type="button" class="v-modal-x" data-v-close aria-label="বন্ধ করো">✕</button>
            </div>
            <p class="v-lead" style="margin-bottom:14px">${esc(user.email)} · যোগ দিয়েছে ${esc(fmtDate(user.createdAt))} · স্ট্রিক ${bn(user.streak?.count || 0)} দিন</p>
            <div class="v-detail-grid">
              <div class="v-detail"><small>মোট আয়</small><b>${fmtMoney(s.totals.income)}</b></div>
              <div class="v-detail"><small>মোট খরচ</small><b>${fmtMoney(s.totals.expense)}</b></div>
              <div class="v-detail"><small>নিট সঞ্চয়</small><b>${fmtMoney(s.totals.savings)}</b></div>
              <div class="v-detail"><small>মোট XP</small><b>${bn(user.xp)} XP</b></div>
              <div class="v-detail"><small>পাবে (ধার)</small><b>${fmtMoney(s.totals.lent)}</b></div>
              <div class="v-detail"><small>দিতে হবে</small><b>${fmtMoney(s.totals.borrowed)}</b></div>
            </div>
            <div class="v-section-label">লক্ষ্য (${bn((user.goals || []).length)}টি)</div>
            <div class="v-detail-list">${goals || '<div class="v-lead" style="font-size:12.5px">কোনো লক্ষ্য নেই।</div>'}</div>
            <div class="v-section-label">সাম্প্রতিক খরচ</div>
            <div class="v-detail-list">${recentExp || '<div class="v-lead" style="font-size:12.5px">কোনো খরচ নেই।</div>'}</div>
            <div class="v-section-label">ধার-দেনা</div>
            <div class="v-detail-list">${debts || '<div class="v-lead" style="font-size:12.5px">কোনো ধার-দেনা নেই।</div>'}</div>
          </div>
        </div>`;
      root.querySelectorAll('[data-v-close]').forEach((el) => el.addEventListener('mousedown', (e) => { if (e.target === el) closeModal(); }));
      root.querySelector('.v-modal-x').addEventListener('click', closeModal);
      document.addEventListener('keydown', escClose);
    } catch (ex) { toast(ex.message, 'error'); }
  }

  function confirmDelete(id, name) {
    const root = $('#vModalRoot');
    root.innerHTML = `
      <div class="v-modal-backdrop" data-v-close>
        <div class="v-modal" style="max-width:420px" role="dialog" aria-modal="true">
          <div class="v-modal-head">
            <h3>ইউজার মুছে ফেলবে?</h3>
            <button type="button" class="v-modal-x" data-v-close aria-label="বন্ধ করো">✕</button>
          </div>
          <p class="v-lead"><b>${esc(name)}</b>-এর অ্যাকাউন্ট, সব লেনদেন, লক্ষ্য ও ধার-দেনার তথ্য স্থায়ীভাবে মুছে যাবে। এটি আর ফেরত আনা যাবে না।</p>
          <div style="display:flex;gap:9px;margin-top:18px">
            <button type="button" class="v-btn v-btn-ghost" style="flex:1" data-v-close>থাক</button>
            <button type="button" class="v-btn v-btn-gold" id="vConfirmDel" style="flex:1;background:linear-gradient(135deg,#ff8f9f,#e54865);color:#fff;box-shadow:0 10px 26px -12px rgba(255,100,120,.7)">হ্যাঁ, মুছে ফেলো</button>
          </div>
        </div>
      </div>`;
    root.querySelectorAll('[data-v-close]').forEach((el) => el.addEventListener('mousedown', (e) => { if (e.target === el) closeModal(); }));
    root.querySelector('.v-modal-x').addEventListener('click', closeModal);
    $('#vConfirmDel').addEventListener('click', async () => {
      const b = $('#vConfirmDel');
      b.disabled = true; b.textContent = 'মুছছি…';
      try {
        await api('/api/admin/user/' + id, { method: 'DELETE' });
        closeModal();
        toast('ইউজার মুছে ফেলা হয়েছে।', 'success');
        await loadOverview(true);
      } catch (ex) { toast(ex.message, 'error'); b.disabled = false; b.textContent = 'হ্যাঁ, মুছে ফেলো'; }
    });
  }

  /* ---------------- events ---------------- */
  function bind() {
    $('#vaultForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#vaultError');
      err.textContent = '';
      const key = $('#vaultKey').value;
      if (!key) { err.textContent = 'গোপন কোড লেখো।'; return; }
      const btn = $('#vaultBtn');
      btn.disabled = true; btn.textContent = 'আনলক হচ্ছে…';
      try {
        await api('/api/admin/login', { method: 'POST', body: { key } });
        $('#vaultKey').value = '';
        await showApp();
        toast('স্বাগতম, অ্যাডমিন!', 'success');
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false; btn.textContent = 'আনলক করো 🔓';
        $('#vaultKey').select();
      }
    });

    $('#vaultLogout').addEventListener('click', async () => {
      try { await api('/api/admin/logout', { method: 'POST' }); } catch (_) { /* ignore */ }
      state.overview = null;
      showLogin();
      toast('ভল্ট থেকে বেরিয়ে এলে।');
    });

    $('#vSearch').addEventListener('input', (e) => { state.query = e.target.value; renderUsers(); });

    $('#vUsers').addEventListener('click', (e) => {
      const view = e.target.closest('[data-v-view]');
      if (view) { viewUser(view.dataset.vView); return; }
      const del = e.target.closest('[data-v-del]');
      if (del) { confirmDelete(del.dataset.vDel, del.dataset.vName); }
    });

    $('#vAnnForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = $('#vAnnText').value.trim();
      const active = $('#vAnnActive').checked;
      if (active && text.length < 2) { toast('ঘোষণার লেখা দাও।', 'error'); $('#vAnnText').focus(); return; }
      const btn = $('#vAnnSave');
      btn.disabled = true;
      try {
        const res = await api('/api/admin/announcement', { method: 'POST', body: { text, active } });
        if (state.overview) state.overview.announcement = res.announcement;
        renderAnnouncement(res.announcement);
        toast(active ? 'ঘোষণা চালু হয়েছে!' : 'ঘোষণা সেভ হয়েছে (বন্ধ)।', 'success');
      } catch (ex) { toast(ex.message, 'error'); }
      finally { btn.disabled = false; }
    });

    document.addEventListener('click', (e) => {
      const x = e.target.closest('.v-modal-x');
      if (x && !e.target.closest('#vConfirmDel')) closeModal();
    });
  }

  async function boot() {
    bind();
    try {
      const res = await api('/api/admin/session');
      if (res.admin) await showApp();
      else showLogin();
    } catch (_) { showLogin(); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
