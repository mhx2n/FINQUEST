/* ================================================================
   FINQUEST v3 — theme (dark/light), levels guide, reset data
   ================================================================ */
(() => {
  'use strict';
  const FQ = window.FQ;
  if (!FQ) return;
  const { state, api, toast, openModal, openConfirm, ico, esc, fmtMoney, bn, pl, u, LEVELS, XP_PER_LEVEL, handleAward } = FQ;
  const $ = (s, r = document) => r.querySelector(s);
  const THEME_KEY = 'fq_theme';

  /* ---------------- dark / light theme ---------------- */
  function applyTheme(theme) {
    const t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (_) { /* ignore */ }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#f2f6fc' : '#05070f');
    const btn = $('#themeBtn');
    if (btn) {
      const sun = '<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5m14 0h2.5M5.2 5.2l1.8 1.8m10 10 1.8 1.8m0-13.6-1.8 1.8m-10 10-1.8 1.8"/></svg>';
      const moon = '<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z"/><path d="M17 4v3m-1.5-1.5h3"/></svg>';
      btn.innerHTML = t === 'light' ? moon : sun;
      btn.setAttribute('title', t === 'light' ? 'ডার্ক মোড চালু করো' : 'লাইট মোড চালু করো');
      btn.setAttribute('aria-label', t === 'light' ? 'ডার্ক মোড চালু করো' : 'লাইট মোড চালু করো');
      btn.setAttribute('aria-pressed', t === 'light' ? 'true' : 'false');
      btn.classList.toggle('is-light', t === 'light');
    }
  }
  let savedTheme = 'dark';
  try { savedTheme = localStorage.getItem(THEME_KEY) || 'dark'; } catch (_) { /* ignore */ }
  applyTheme(savedTheme);
  document.addEventListener('click', (ev) => {
    if (ev.target.closest('#themeBtn')) {
      const cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      applyTheme(cur === 'light' ? 'dark' : 'light');
    }
  });

  /* ---------------- levels guide ---------------- */
  function levelFromXp(xp) { return Math.floor(Math.max(0, xp || 0) / XP_PER_LEVEL) + 1; }
  function openLevels() {
    const user = u();
    const xp = user.xp || 0;
    const cur = levelFromXp(xp);
    const prog = xp % XP_PER_LEVEL;
    const nextXp = (cur) * XP_PER_LEVEL;
    const rows = LEVELS.map((L) => {
      const min = (L.lv - 1) * XP_PER_LEVEL;
      const max = L.lv * XP_PER_LEVEL - 1;
      const isCur = L.lv === cur;
      const done = L.lv < cur;
      const locked = L.lv > cur;
      return `<div class="lv-row ${isCur ? 'current' : ''} ${done ? 'done' : ''} ${locked ? 'locked' : ''}">
        <div class="lv-badge">${done ? ico('check') : isCur ? ico('trophy') : ico('lock')}<b>${bn(L.lv)}</b></div>
        <div class="lv-main">
          <b>${esc(L.title)}${isCur ? ' <em class="you-tag">এখন এখানে</em>' : ''}</b>
          <small>${esc(L.perk)}</small>
          <span class="lv-xp">${bn(min)} – ${bn(max)} XP${isCur ? ` · পরের লেভেলে ${bn(Math.max(0, nextXp - xp))} XP বাকি` : ''}</span>
        </div>
      </div>`;
    }).join('');
    openModal({
      title: 'লেভেল গাইড',
      hideSubmit: true,
      body: `
        <div class="lv-hero">
          <div><small>তোমার বর্তমান লেভেল</small><b>লেভেল ${bn(cur)} · ${esc(FQ.levelTitle(cur))}</b><span>${bn(xp)} XP · পরের লেভেলে ${bn(Math.max(0, nextXp - xp))} XP বাকি</span></div>
          <div class="lv-hero-num">${bn(cur)}</div>
        </div>
        <div class="xp-bar lv-bar"><div class="xp-fill" style="width:${Math.max(2, Math.round((prog / XP_PER_LEVEL) * 100))}%"></div></div>
        <p class="lead lv-lead">প্রতি ${bn(XP_PER_LEVEL)} XP-এ এক ধাপ ওপরের লেভেল। লেভেল যত বাড়বে, তত নতুন সুবিধা আর খেতাব।</p>
        <div class="lv-list">${rows}</div>`,
    });
  }

  /* ---------------- reset everything ---------------- */
  function openReset() {
    openConfirm({
      title: 'সব তথ্য রিসেট করবে?',
      text: 'তোমার সব আয়, খরচ, সঞ্চয়, লক্ষ্য, ধার-দেনা, স্ট্রিক আর XP মুছে যাবে। তুমি যে গ্রুপ চালাও সেগুলোও মুছে যাবে এবং অন্য গ্রুপ থেকে বেরিয়ে যাবে। এই কাজ ফেরত আনা যাবে না।',
      label: 'হ্যাঁ, নতুন করে শুরু করো',
      onYes: async () => {
        const res = await api('/api/reset', { method: 'POST' });
        if (res.data) state.user = res.data;
        state.group = null;
        try { localStorage.removeItem('fq_group_v1'); } catch (_) { /* ignore */ }
        FQ.applyTabUI(state.tab);
        FQ.renderAll();
        if (typeof window.__fqLoadGroups === 'function') window.__fqLoadGroups();
        handleAward(res.award);
        toast('সব তথ্য রিসেট হয়েছে — নতুন করে শুরু করো!', 'success', 3200);
      },
    });
  }

  FQ.onClick((ev) => {
    const act = ev.target.closest('[data-action]');
    if (!act) return false;
    if (act.dataset.action === 'open-levels') { openLevels(); return true; }
    if (act.dataset.action === 'open-reset') { openReset(); return true; }
    return false;
  });
})();
