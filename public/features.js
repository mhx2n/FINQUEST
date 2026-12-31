/* ================================================================
   FINQUEST — extended features (check-in, weekly, heatmap, rank,
   premium icons, debt history, racing track, groups + PDF)
   Hooks into window.FQ exposed by app.js.
   ================================================================ */
(() => {
  'use strict';
  const FQ = window.FQ;
  if (!FQ) return;
  const { state, api, toast, handleAward, openModal, openConfirm, ico, esc, fmtMoney, bn, pl, dateLabel, monthLabel, BN_MONTHS, BN_MONTHS_SHORT, dhakaISO, dateISO, thisMonth, thisYear, tsToDhakaDate, addDays, weekStartOf, u, sum, round2 } = FQ;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const WDAY = ['শনি', 'রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র'];
  const GOAL_OLD = { '🎯': 'target', '🏠': 'home', '🚗': 'car', '✈️': 'plane', '🎓': 'grad', '💻': 'laptop', '📱': 'phone', '💍': 'ring', '🏥': 'health', '🛡️': 'shield', '🌴': 'palm', '🎮': 'game' };
  const GOAL_KEYS = ['target', 'home', 'car', 'plane', 'grad', 'laptop', 'phone', 'ring', 'health', 'shield', 'palm', 'game'];
  const goalIcoName = (g) => GOAL_OLD[g.icon] || (GOAL_KEYS.includes(g.icon) ? g.icon : 'target');

  /* ---------------- premium icon pass ---------------- */
  const EMOJI_ICO = {
    '💰': 'coins', '🧾': 'receipt', '👛': 'wallet', '🐖': 'piggy', '🤝': 'handshake', '📌': 'pin',
    '🌱': 'piggy', '🛡️': 'shield', '🎯': 'target', '🕊️': 'shield', '🪄': 'sparkles', '🗺️': 'target',
    '🐖': 'piggy', '💸': 'send', '🐷': 'piggy', '📭': 'receipt', '🫱': 'handshake', '✨': 'sparkles',
    '📈': 'chart', '🧠': 'sparkles', '🍰': 'chart', '📊': 'chart', '🏆': 'trophy', '💡': 'sparkles',
    '🌟': 'sparkles', '⚠️': 'alert', '🍜': 'food', '🚌': 'bus', '🏠': 'home', '📚': 'book', '🩺': 'health',
    '🎬': 'film', '🛍️': 'bag', '👨‍👩‍👧': 'family', '😊': 'coj', '👋': 'sparkles', '🔒': 'lock',
  };
  function iconify(root = document) {
    const statIcons = ['coins', 'receipt', 'wallet', 'piggy', 'handshake', 'pin'];
    $$('#dashStats .stat-card', root).forEach((c, i) => {
      const el = $('.stat-ico', c);
      if (el && !$('svg', el)) el.innerHTML = ico(statIcons[i] || 'sparkles');
    });
    const missionIcons = ['piggy', 'shield', 'target', 'handshake'];
    $$('#missionsCard .mission', root).forEach((m, i) => {
      const el = $('.mission-ico', m);
      if (el && !$('svg', el)) el.innerHTML = ico(m.classList.contains('done') ? 'check' : (missionIcons[i] || 'target'));
    });
    $$('.stat-ico, .tx-ico, .empty-ico, .goal-emoji, .feat-ico, .ins-ico', root).forEach((el) => {
      if ($('svg', el)) return;
      const txt = (el.textContent || '').trim();
      if (!txt) return;
      const key = Object.keys(EMOJI_ICO).find((k) => k === txt) || Object.keys(EMOJI_ICO).find((k) => txt.includes(k));
      if (key && EMOJI_ICO[key] !== 'coj' && FQ.ICONS[EMOJI_ICO[key]]) el.innerHTML = ico(EMOJI_ICO[key]);
    });
  }

  /* ================================================================
     RACING TRACK (goal destination based on deadline)
     ================================================================ */
  function raceDestLabel(deadline) {
    if (!deadline) return 'গন্তব্য';
    return monthLabel(deadline) || 'গন্তব্য';
  }
  function raceSVG(g, pct) {
    const p = clamp(Number(pct) || 0, 0, 100);
    const done = p >= 100;
    const gid = 'rg_' + String(g.id || Math.random().toString(36).slice(2)).replace(/[^a-z0-9_]/gi, '');
    const d = 'M22 60 C 74 12, 128 80, 182 44 S 286 14, 318 46';
    return `<div class="race ${done ? 'done' : ''}" data-race="${p}">
      <svg viewBox="0 0 340 86" class="race-svg" aria-hidden="true">
        <defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b9ff3f"/><stop offset="1" stop-color="#4fe7ff"/></linearGradient></defs>
        <path class="race-track" d="${d}" pathLength="100"/>
        <path class="race-fill" d="${d}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${(100 - p).toFixed(2)}" stroke="url(#${gid})"/>
        <circle class="race-start" cx="22" cy="60" r="4"/>
        <g class="race-finish" transform="translate(318 46)">
          <circle r="10" fill="rgba(185,255,63,.14)" stroke="rgba(185,255,63,.7)" stroke-width="2"/>
          <path d="M0-5v10m0-10h6l-1.5 2.5L6 0H0" fill="#b9ff3f" stroke="none"/>
        </g>
        <g class="race-marker" transform="translate(22 60)">
          <circle r="9" class="race-halo"/>
          <circle r="6" class="race-dot"/>
        </g>
      </svg>
      <div class="race-labels">
        <span>শুরু</span>
        <span class="race-dest">${ico('flag')} ${esc(raceDestLabel(g.deadline))}</span>
      </div>
    </div>`;
  }
  function placeRacers(root = document) {
    $$('.race', root).forEach((r) => {
      const pct = clamp(Number(r.dataset.race) || 0, 0, 100);
      const path = $('.race-track', r);
      const marker = $('.race-marker', r);
      if (!path || !marker) return;
      try {
        const pt = path.getPointAtLength(path.getTotalLength() * (pct / 100));
        marker.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
      } catch (_) { /* ignore */ }
    });
  }
  function decorateGoals() {
    const cards = $$('#goalsGrid .goal-card');
    const goals = u().goals || [];
    cards.forEach((card, i) => {
      const g = goals[i];
      if (!g) return;
      const em = $('.goal-emoji', card);
      if (em) em.innerHTML = `<span class="goal-svg">${ico(goalIcoName(g))}</span>`;
      if (!$('.race', card)) {
        const pct = clamp(Math.round((g.saved / Math.max(1, g.target)) * 100), 0, 100);
        const tmp = document.createElement('div');
        tmp.innerHTML = raceSVG(g, pct);
        const race = tmp.firstElementChild;
        const actions = $('.goal-actions', card);
        card.insertBefore(race, actions || null);
      }
    });
    placeRacers($('#goalsGrid'));
  }

  /* ================================================================
     MONTHLY CHECK-IN (days 1–7, Dhaka time)
     ================================================================ */
  async function saveCheckin() {
    const input = $('#checkinAmount');
    const raw = input ? input.value.trim() : '';
    const amount = Number(raw);
    if (raw === '' || !Number.isFinite(amount) || amount < 0) { toast('সঠিক টাকার পরিমাণ লেখো।', 'error'); if (input) input.focus(); return; }
    const btn = $('[data-act="save-checkin"]');
    if (btn) btn.disabled = true;
    try {
      const res = await api('/api/checkin', { method: 'POST', body: { amount } });
      if (res.data) state.user = res.data;
      handleAward(res.award);
      toast('চেক-ইন সেভ হয়েছে! এই মাসের টাকা আপডেট আছে।', 'success', 2400);
      FQ.renderAll();
    } catch (ex) {
      toast(ex.message, 'error', 3200);
      if (btn) btn.disabled = false;
    }
  }
  function openCheckinEdit() {
    const c = (u().checkins || []).find((x) => x.month === thisMonth());
    openModal({
      title: 'এই মাসের হাতে থাকা টাকা',
      submitLabel: 'আপডেট করো',
      body: `<p class="lead">মাসের ১–৭ তারিখের মধ্যে যত টাকা হাতে আছে জানাও। পরে বদলাতে পারবে।</p>
        <div class="input-money"><span>৳</span><input type="number" name="amount" id="checkinEditInput" inputmode="decimal" min="0" step="1" value="${c ? c.amount : ''}" placeholder="0" required></div>`,
      onSubmit: async (f) => {
        const amount = Number(f.elements.amount.value);
        if (!Number.isFinite(amount) || amount < 0) throw new Error('সঠিক টাকার পরিমাণ লেখো।');
        const res = await api('/api/checkin', { method: 'POST', body: { amount } });
        if (res.data) state.user = res.data;
        handleAward(res.award);
        FQ.renderAll();
        toast('চেক-ইন আপডেট হয়েছে!', 'success', 2200);
        return false;
      },
    });
  }
  function renderCheckin() {
    const box = $('#checkinCard');
    if (!box) return;
    const month = thisMonth();
    const day = FQ.dhakaDayNum();
    const done = (u().checkins || []).find((c) => c.month === month);
    if (day <= 7) {
      box.innerHTML = `<div class="card checkin-card ${done ? 'done' : ''}">
        <div class="checkin-head">
          <span class="checkin-ico">${ico(done ? 'check' : 'wallet')}</span>
          <div class="checkin-copy">
            <b>${done ? 'এ মাসের টাকা আপডেট আছে!' : 'মাসের শুরু: টাকা কত আছে জানাও'}</b>
            <small>${done
              ? `${esc(monthLabel(month))}-এর ${bn(done.day || day)} তারিখে জানিয়েছ · হাতে আছে ${fmtMoney(done.amount)}`
              : `১–৭ তারিখের মধ্যে হাতে থাকা টাকা জানালে <b>+${pl(25)} XP</b>। না জানালে ${pl(25)} XP কাটা যাবে।`}</small>
          </div>
          ${done ? '<span class="pill lime">সম্পন্ন</span>' : `<span class="pill amber">${pl(8 - day)} দিন বাকি</span>`}
        </div>
        ${done
          ? `<div class="checkin-foot"><span class="checkin-badge">${ico('check')} চেক-ইন সম্পন্ন · ${fmtMoney(done.amount)}</span><button type="button" class="link-btn" data-act="edit-checkin">পরিমাণ বদলাও</button></div>`
          : `<div class="checkin-form">
              <div class="input-money"><span>৳</span><input type="number" id="checkinAmount" inputmode="decimal" min="0" step="1" placeholder="যত টাকা হাতে আছে"></div>
              <button type="button" class="btn btn-primary" data-act="save-checkin">জানাও · +${pl(25)} XP</button>
            </div>`}
      </div>`;
    } else {
      const punished = (u().penalties || []).includes(month);
      const missedTxt = punished
        ? `১–৭ তারিখের মধ্যে জানানো হয়নি, তাই ${pl(25)} XP কাটা হয়েছে। পরের মাসের ১ তারিখ থেকে আবার সুযোগ।`
        : 'তুমি এ মাসের ৭ তারিখের পরে যোগ দিয়েছ, তাই পরের মাসের ১ তারিখ থেকে চেক-ইন শুরু হবে।';
      box.innerHTML = `<div class="card checkin-card ${done ? 'done' : 'missed'}">
        <div class="checkin-head">
          <span class="checkin-ico">${ico(done ? 'check' : 'alert')}</span>
          <div class="checkin-copy">
            <b>${done ? 'এ মাসের টাকা জানানো হয়েছে' : 'এ মাসের চেক-ইন মিস হয়েছে'}</b>
            <small>${done
              ? `${esc(monthLabel(month))}-এর ${bn(done.day || '')} তারিখে জানিয়েছ · হাতে আছে ${fmtMoney(done.amount)}`
              : missedTxt}</small>
          </div>
          ${done ? '<span class="pill lime">সম্পন্ন</span>' : (punished ? `<span class="pill coral">−${pl(25)} XP</span>` : '<span class="pill">পরের মাসে শুরু</span>')}
        </div>
      </div>`;
    }
  }

  /* ================================================================
     WEEKLY REPORT (Bangladesh week: Saturday–Friday)
     ================================================================ */
  function weekReport() {
    const today = dateISO();
    const start = weekStartOf(today);
    const end = addDays(start, 6);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    const exp = u().expenses || [];
    const sav = u().savings || [];
    const rows = days.map((d) => {
      const expSum = round2(sum(exp.filter((e) => e.date === d), (e) => e.amount));
      const dep = round2(sum(sav.filter((s) => tsToDhakaDate(s.createdAt) === d && s.type !== 'withdraw'), (s) => s.amount));
      const wd = round2(sum(sav.filter((s) => tsToDhakaDate(s.createdAt) === d && s.type === 'withdraw'), (s) => s.amount));
      return { d, expSum, dep, wd };
    });
    const totals = {
      exp: round2(sum(rows, (r) => r.expSum)),
      dep: round2(sum(rows, (r) => r.dep)),
      wd: round2(sum(rows, (r) => r.wd)),
    };
    const prevStart = addDays(start, -7);
    const prevExp = round2(sum(exp.filter((e) => e.date >= prevStart && e.date < start), (e) => e.amount));
    const cats = {};
    exp.filter((e) => e.date >= start && e.date <= end).forEach((e) => { cats[e.category] = (cats[e.category] || 0) + e.amount; });
    const topCat = Object.entries(cats).sort((a, b) => b[1] - a[1])[0] || null;
    const max = Math.max(1, ...rows.map((r) => Math.max(r.expSum, r.dep)));
    return { start, end, days, rows, totals, prevExp, topCat, max, today };
  }
  function renderWeekly() {
    const box = $('#weeklyCard');
    if (!box) return;
    const w = weekReport();
    const diff = w.prevExp > 0 ? Math.round(((w.totals.exp - w.prevExp) / w.prevExp) * 100) : null;
    const compare = w.totals.exp === 0 && w.prevExp === 0
      ? 'এ সপ্তাহে এখনো খরচ নেই'
      : diff === null ? 'গত সপ্তাহে খরচ ছিল না'
        : diff > 0 ? `গত সপ্তাহের চেয়ে ${pl(diff)}% বেশি` : diff < 0 ? `গত সপ্তাহের চেয়ে ${pl(Math.abs(diff))}% কম` : 'গত সপ্তাহের সমান';
    const hasAny = w.rows.some((r) => r.expSum || r.dep || r.wd);
    box.innerHTML = `
      <div class="card-head" style="flex-wrap:wrap">
        <h3><span class="dot mint"></span> সপ্তাহের হিসাব</h3>
        <span class="pill cyan">${esc(dateLabel(w.start))} – ${esc(dateLabel(w.end))}</span>
      </div>
      <div class="wk-tiles">
        <div class="wk-tile"><small>এ সপ্তাহের খরচ</small><b class="coral">${fmtMoney(w.totals.exp)}</b><span>${esc(compare)}</span></div>
        <div class="wk-tile"><small>সঞ্চয়ে জমা</small><b class="lime">${fmtMoney(w.totals.dep)}</b><span>${w.totals.wd > 0 ? 'তোলা ' + fmtMoney(w.totals.wd) : 'এই সপ্তাহে'}</span></div>
        <div class="wk-tile"><small>দৈনিক গড় খরচ</small><b class="amber">${fmtMoney(Math.round(w.totals.exp / 7))}</b><span>${w.topCat ? 'সবচেয়ে বেশি ' + esc(w.topCat[0]) : 'খরচের হিসাব'}</span></div>
      </div>
      <div class="wk-chart">
        ${w.rows.map((r, i) => {
          const eh = r.expSum > 0 ? Math.max(5, Math.round((r.expSum / w.max) * 100)) : 0;
          const dh = r.dep > 0 ? Math.max(5, Math.round((r.dep / w.max) * 100)) : 0;
          return `<div class="wk-col ${r.d === w.today ? 'today' : ''}" title="${esc(WDAY[i])} · খরচ ${fmtMoney(r.expSum)} · জমা ${fmtMoney(r.dep)}">
            <div class="wk-bars-wrap">
              <i class="wk-bar exp" style="height:${eh}%"></i>
              <i class="wk-bar dep" style="height:${dh}%"></i>
            </div>
            <span class="wk-day">${WDAY[i]}</span>
            <small>${bn(Number(r.d.slice(8, 10)))}</small>
          </div>`;
        }).join('')}
      </div>
      <div class="wk-legend">
        <span><i class="lg-dot" style="background:var(--coral)"></i> খরচ</span>
        <span><i class="lg-dot" style="background:var(--lime)"></i> সঞ্চয় জমা</span>
        ${hasAny ? '' : '<button type="button" class="link-btn" data-tab="expenses">＋ খরচ যোগ করো</button>'}
      </div>`;
  }

  /* ================================================================
     ACTIVITY HEATMAP (day / week / month / year — green = active)
     ================================================================ */
  function activityMap() {
    const map = {};
    const add = (iso, n = 1) => { if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return; map[iso] = (map[iso] || 0) + n; };
    (u().expenses || []).forEach((e) => add(e.date, 1));
    (u().savings || []).forEach((s) => add(tsToDhakaDate(s.createdAt), 1));
    (u().incomes || []).forEach((i) => add(tsToDhakaDate(i.updatedAt || i.createdAt), 1));
    (u().goals || []).forEach((g) => add(tsToDhakaDate(g.createdAt), 1));
    (u().debts || []).forEach((d) => {
      add(tsToDhakaDate(d.createdAt), 1);
      if (d.paid > 0) add(tsToDhakaDate(d.updatedAt), 1);
      (d.payments || []).forEach((p) => add(p.date, 1));
    });
    (u().checkins || []).forEach((c) => add(tsToDhakaDate(c.createdAt), 1));
    return map;
  }
  function streakStats(map) {
    const days = Object.keys(map).filter((d) => map[d] > 0).sort();
    const set = new Set(days);
    const today = dateISO();
    let cur = 0;
    let probe = set.has(today) ? today : addDays(today, -1);
    while (set.has(probe)) { cur++; probe = addDays(probe, -1); }
    let longest = 0, run = 0, prev = '';
    days.forEach((d) => { run = prev && addDays(prev, 1) === d ? run + 1 : 1; prev = d; if (run > longest) longest = run; });
    return { activeDays: days.length, cur, longest, total: sum(Object.values(map), (n) => n) };
  }
  const hmLevel = (n) => (n <= 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 3 : 4);
  function renderHeatmap() {
    const box = $('#heatmapCard');
    if (!box) return;
    const map = activityMap();
    const st = streakStats(map);
    const today = dateISO();
    const view = state.heatView || 'week';
    const tabs = [['day', 'দিন'], ['week', 'সপ্তাহ'], ['month', 'মাস'], ['year', 'বছর']];
    let body = '';

    if (view === 'week') {
      const start = addDays(weekStartOf(today), -11 * 7);
      let cells = '';
      for (let col = 0; col < 12; col++) {
        for (let row = 0; row < 7; row++) {
          const d = addDays(start, col * 7 + row);
          if (d > today) { cells += '<span class="hm-c future"></span>'; continue; }
          const n = map[d] || 0;
          cells += `<span class="hm-c l${hmLevel(n)}" title="${esc(dateLabel(d))} · ${bn(n)}টি কাজ${n ? '' : ' · নিষ্ক্রিয়'}"></span>`;
        }
      }
      body = `<div class="hm-scroll"><div class="hm-weeks">${cells}</div></div>
        <div class="hm-legend"><span>কম</span><i class="hm-c l0"></i><i class="hm-c l1"></i><i class="hm-c l2"></i><i class="hm-c l3"></i><i class="hm-c l4"></i><span>বেশি</span></div>`;
    } else if (view === 'day') {
      const start = addDays(today, -20);
      let cells = '';
      for (let i = 0; i < 21; i++) {
        const d = addDays(start, i);
        const n = map[d] || 0;
        cells += `<div class="hm-day ${n ? 'on' : ''} l${hmLevel(n)} ${d === today ? 'today' : ''}" title="${esc(dateLabel(d))} · ${bn(n)}টি কাজ">
          <small>${esc(WDAY[(new Date(d + 'T00:00:00Z').getUTCDay() + 1) % 7])}</small>
          <b>${bn(Number(d.slice(8, 10)))}</b>
          <i class="hm-dot l${hmLevel(n)}"></i>
        </div>`;
      }
      body = `<div class="hm-days">${cells}</div>`;
    } else if (view === 'month') {
      const y = thisYear();
      let cells = '';
      for (let m = 1; m <= 12; m++) {
        const ym = `${y}-${String(m).padStart(2, '0')}`;
        let active = 0;
        Object.keys(map).forEach((d) => { if (d.startsWith(ym) && d <= today && map[d] > 0) active++; });
        const lv = active === 0 ? 0 : active >= 15 ? 4 : active >= 10 ? 3 : active >= 5 ? 2 : 1;
        cells += `<div class="hm-period l${lv}" title="${esc(BN_MONTHS[m - 1] + ' ' + bn(y))} · ${bn(active)} দিন সক্রিয়"><b>${esc(BN_MONTHS_SHORT[m - 1])}</b><span>${bn(active)} দিন</span></div>`;
      }
      body = `<div class="hm-periods">${cells}</div>`;
    } else {
      const y = thisYear();
      let cells = '';
      for (let yy = y - 4; yy <= y; yy++) {
        let active = 0;
        Object.keys(map).forEach((d) => { if (d.startsWith(String(yy)) && map[d] > 0) active++; });
        const lv = active === 0 ? 0 : active >= 180 ? 4 : active >= 90 ? 3 : active >= 30 ? 2 : 1;
        cells += `<div class="hm-period l${lv}" title="${bn(yy)} · ${bn(active)} দিন সক্রিয়"><b>${bn(yy)}</b><span>${bn(active)} দিন</span></div>`;
      }
      body = `<div class="hm-periods">${cells}</div>`;
    }

    box.innerHTML = `
      <div class="card-head heat-head">
        <h3><span class="dot lime"></span> অ্যাক্টিভিটি ম্যাপ</h3>
        <div class="heat-tools">
          <div class="seg heat-seg" role="group" aria-label="সময়সীমা">
            ${tabs.map(([k, lbl]) => `<button type="button" class="seg-btn ${view === k ? 'active' : ''}" data-heat="${k}">${lbl}</button>`).join('')}
          </div>
          <button type="button" class="link-btn" data-tab="year">বছরের হিসাব →</button>
        </div>
      </div>
      <div class="heat-stats">
        <div class="heat-stat"><small>সক্রিয় দিন</small><b>${pl(st.activeDays)}</b></div>
        <div class="heat-stat"><small>বর্তমান স্ট্রিক</small><b class="lime">${pl(st.cur)} দিন</b></div>
        <div class="heat-stat"><small>দীর্ঘতম স্ট্রিক</small><b class="amber">${pl(st.longest)} দিন</b></div>
        <div class="heat-stat"><small>মোট কাজ</small><b class="cyan">${pl(st.total)}</b></div>
      </div>
      ${body}
      <p class="hm-note">${ico('sparkles')} প্রতিটি সবুজ ঘর মানে সেদিন তুমি হিসাব আপডেট করেছ — খরচ, সঞ্চয়, আয়, লক্ষ্য বা ধার।</p>`;
  }

  /* ================================================================
     GLOBAL RANKING
     ================================================================ */
  async function loadLeaderboard() {
    try {
      state.leaderboard = await api('/api/leaderboard');
      renderRankPreview();
      renderRank();
    } catch (_) { /* ignore */ }
  }
  function rankRow(l, extra = '') {
    const medal = l.rank === 1 ? 'gold' : l.rank === 2 ? 'silver' : l.rank === 3 ? 'bronze' : '';
    return `<div class="rank-row ${l.isMe ? 'me' : ''} ${medal}">
      <span class="rank-num r${l.rank <= 3 ? l.rank : ''}">${l.rank <= 3 ? ico(l.rank === 1 ? 'crown' : 'trophy') : ''}${bn(l.rank)}</span>
      <span class="rank-avatar">${window.__fqAvatarInner ? window.__fqAvatarInner(l) : esc((l.name || '?').trim().charAt(0).toUpperCase())}</span>
      <div class="rank-main"><b>${esc(l.name)} ${l.isMe ? '<em class="you-tag">তুমি</em>' : ''}</b><small>${esc(FQ.levelTitle(l.level))} · লেভেল ${pl(l.level)} · স্ট্রিক ${pl(l.streak || 0)} দিন</small></div>
      <span class="rank-xp">${bn(l.xp)} <small>XP</small></span>
    </div>`;
  }
  function renderRankPreview() {
    const box = $('#rankPreview');
    if (!box) return;
    const lb = state.leaderboard;
    if (!lb) {
      box.innerHTML = `<div class="card-head"><h3><span class="dot amber"></span> গ্লোবাল র‍্যাঙ্কিং</h3><button type="button" class="link-btn" data-tab="rank">সব দেখো</button></div>
        <div class="empty"><span class="empty-ico">trophy</span><b>র‍্যাঙ্কিং লোড হচ্ছে…</b><small>একটু অপেক্ষা করো।</small></div>`;
      const e = $('.empty-ico', box); if (e) e.innerHTML = ico('trophy');
      return;
    }
    const top = (lb.leaders || []).slice(0, 3);
    box.innerHTML = `
      <div class="card-head"><h3><span class="dot amber"></span> গ্লোবাল র‍্যাঙ্কিং</h3><button type="button" class="link-btn" data-tab="rank">সব দেখো →</button></div>
      ${top.length ? `<div class="rank-mini">${top.map((l) => rankRow(l)).join('')}</div>` : '<div class="empty"><span class="empty-ico">trophy</span><b>এখনো কেউ নেই</b><small>প্রথম XP অর্জনকারী এখানে দেখা যাবে।</small></div>'}
      ${lb.me && lb.me.rank > 3 ? `<div class="rank-mine"><span>তোমার অবস্থান</span><b>#${bn(lb.me.rank)} <small>/ ${bn(lb.total)} জনের মধ্যে</small></b><span class="rank-xp">${bn(lb.me.xp)} <small>XP</small></span></div>` : ''}`;
    const e = $('.empty-ico', box); if (e) e.innerHTML = ico('trophy');
  }
  function renderRank() {
    const box = $('#rankView');
    if (!box) return;
    const lb = state.leaderboard;
    if (!lb) { box.innerHTML = '<div class="card"><div class="empty"><span class="empty-ico">trophy</span><b>র‍্যাঙ্কিং লোড হচ্ছে…</b><small>একটু অপেক্ষা করো।</small></div></div>'; const e = $('.empty-ico', box); if (e) e.innerHTML = ico('trophy'); return; }
    const list = lb.leaders || [];
    const podium = list.slice(0, 3);
    const rest = list.slice(3);
    const order = [podium[1], podium[0], podium[2]];
    box.innerHTML = `
      <div class="card rank-hero">
        <div class="rank-hero-top">
          <div><p class="eyebrow">মোট প্রতিযোগী ${pl(lb.total)} জন</p><h3>সেরা ${pl(podium.length)} জন</h3></div>
          ${lb.me ? `<div class="rank-my-chip"><small>তোমার র‍্যাঙ্ক</small><b>#${bn(lb.me.rank)}</b><span>${bn(lb.me.xp)} XP</span></div>` : ''}
        </div>
        ${podium.length ? `<div class="podium">${order.filter(Boolean).map((l) => `
          <div class="podium-item p${l.rank} ${l.isMe ? 'me' : ''}" title="${esc(l.name)} · ${bn(l.xp)} XP">
            <span class="podium-crown">${l.rank === 1 ? ico('crown') : ico('trophy')}</span>
            <span class="rank-avatar big">${window.__fqAvatarInner ? window.__fqAvatarInner(l) : esc((l.name || '?').trim().charAt(0).toUpperCase())}</span>
            <b>${esc(l.name)}${l.isMe ? ' <em class="you-tag">তুমি</em>' : ''}</b>
            <small>লেভেল ${pl(l.level)}</small>
            <span class="podium-xp">${bn(l.xp)} XP</span>
            <i class="podium-bar"></i>
            <span class="podium-rank">#${bn(l.rank)}</span>
          </div>`).join('')}</div>` : '<div class="empty"><span class="empty-ico">trophy</span><b>এখনো কেউ র‍্যাঙ্কিংয়ে নেই</b><small>প্রথম XP অর্জনকারী হও!</small></div>'}
      </div>
      ${rest.length ? `<div class="card rank-list-card">
        <div class="card-head"><h3><span class="dot cyan"></span> বাকি র‍্যাঙ্কিং</h3><span class="pill cyan">${pl(list.length)} জন দেখানো হচ্ছে</span></div>
        <div class="rank-list">${rest.map((l) => rankRow(l)).join('')}</div>
      </div>` : ''}
      <p class="rank-note">${ico('flame')} XP বাড়ে হিসাব আপডেট, সঞ্চয়, লক্ষ্য পূরণ, ধার শোধ আর মাসের ১–৭ তারিখের চেক-ইন থেকে। মিস করলে XP কমে।</p>`;
    const e = $('.empty-ico', box); if (e) e.innerHTML = ico('trophy');
  }

  /* ================================================================
     DEBTS — both sections, payment history, clear repayment
     ================================================================ */
  function debtCard(d, type) {
    const color = type === 'lent' ? '#9381ff' : '#ffc857';
    const remaining = Math.max(0, round2(d.amount - (d.paid || 0)));
    const cleared = remaining <= 0;
    const today = dateISO();
    const overdue = !cleared && d.dueDate && d.dueDate < today;
    const paidPct = Math.min(100, Math.round(((d.paid || 0) / Math.max(1, d.amount)) * 100));
    const pays = (d.payments || []).slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 3);
    const isLent = type === 'lent';
    return `<div class="debt-card ${cleared ? 'cleared' : ''} ${overdue ? 'overdue' : ''}">
      <div class="debt-top">
        <span class="debt-avatar" style="color:${color}">${esc((d.person || '?').trim().charAt(0).toUpperCase())}</span>
        <div class="debt-person"><b>${esc(d.person)}</b><small>${d.dueDate ? (overdue ? '⚠️ সময় পেরিয়ে গেছে · ' : (isLent ? 'ফেরত পাওয়ার তারিখ: ' : 'ফেরত দেওয়ার তারিখ: ')) + esc(dateLabel(d.dueDate)) : 'ফেরতের তারিখ নেই'}${d.note ? ' · ' + esc(d.note) : ''}</small></div>
        <div class="debt-amt" style="color:${cleared ? '#8ff5d6' : color}">${cleared ? 'শোধ সম্পূর্ণ' : fmtMoney(remaining)}<small>${cleared ? '✓ ' + fmtMoney(d.amount) : 'মোট ' + fmtMoney(d.amount)}</small></div>
      </div>
      <div class="bar"><div class="bar-fill" style="width:${paidPct}%;background:linear-gradient(90deg,${color},#ffffff88)"></div></div>
      <div class="debt-foot">
        <span class="paid-info">${isLent ? 'আদায় হয়েছে' : 'শোধ হয়েছে'} <b>${fmtMoney(d.paid || 0)}</b> / ${fmtMoney(d.amount)}</span>
        <div class="debt-actions">
          ${cleared ? '<span class="pill lime">সম্পন্ন</span>' : `<button type="button" class="btn btn-soft" data-action="pay-debt" data-id="${d.id}">${ico(isLent ? 'handshake' : 'check')} ${isLent ? 'আদায় করো' : 'শোধ করো'}</button>`}
          <button type="button" class="icon-btn danger" data-action="del-debt" data-id="${d.id}" aria-label="এন্ট্রি মুছে ফেলো" title="মুছে ফেলো">${ico('trash')}</button>
        </div>
      </div>
      ${pays.length ? `<div class="debt-history">${pays.map((p) => `<span class="debt-pay-chip">${ico('check')} ${fmtMoney(p.amount)} · ${esc(dateLabel(p.date || tsToDhakaDate(p.createdAt)))}</span>`).join('')}${cleared ? `<span class="debt-pay-chip done">সম্পূর্ণ শোধ</span>` : ''}</div>` : ''}
    </div>`;
  }
  function sortDebts(list) {
    return list.slice().sort((a, b) => {
      const ra = Math.max(0, a.amount - (a.paid || 0)) > 0 ? 0 : 1;
      const rb = Math.max(0, b.amount - (b.paid || 0)) > 0 ? 0 : 1;
      if (ra !== rb) return ra - rb;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  }
  function renderDebtsPro() {
    const box = $('#debtsListCard');
    if (!box) return;
    const debtRemaining = (d) => Math.max(0, round2(d.amount - (d.paid || 0)));
    const lent = (u().debts || []).filter((d) => d.type === 'lent');
    const borrowed = (u().debts || []).filter((d) => d.type === 'borrowed');
    const section = (type, title, sub, icon, tone, list) => `
      <div class="debt-section ${tone}">
        <div class="debt-sec-head">
          <span class="debt-sec-ico">${ico(icon)}</span>
          <div><b>${title}</b><small>${sub}</small></div>
          <span class="pill ${type === 'lent' ? '' : 'amber'}">${pl(list.length)}টি · বকেয়া ${fmtMoney(round2(list.reduce((s, d) => s + debtRemaining(d), 0)))}</span>
        </div>
        ${list.length ? sortDebts(list).map((d) => debtCard(d, type)).join('')
          : `<div class="empty small"><span class="empty-ico">${type === 'lent' ? 'handshake' : 'receipt'}</span><b>${type === 'lent' ? 'কাউকে ধার দিলে এখানে রাখো' : 'কেউ ধার দিলে এখানে রাখো'}</b><small>উপরের ফর্মে ধরন বেছে এন্ট্রি যোগ করো।</small></div>`}
      </div>`;
    box.innerHTML = `<div class="card-head" style="flex-wrap:wrap">
        <h3><span class="dot violet"></span> ধার-দেনার খাতা</h3>
        <span class="pill">${pl(lent.length + borrowed.length)}টি এন্ট্রি</span>
      </div>
      ${section('lent', 'আমি ধার দিয়েছি', 'যাদের কাছে পাব — আদায়ের হিসাব', 'handshake', 'lent', lent)}
      ${section('borrowed', 'আমি ধার নিয়েছি', 'যাদের দিতে হবে — পরিশোধের হিসাব', 'pin', 'borrowed', borrowed)}`;
    iconify(box);
  }

  /* ================================================================
     CLICK HANDLERS (check-in, heatmap tabs, groups)
     ================================================================ */
  FQ.onClick((ev) => {
    const heat = ev.target.closest('[data-heat]');
    if (heat) { state.heatView = heat.dataset.heat; renderHeatmap(); return true; }
    const act = ev.target.closest('[data-act]');
    if (act) {
      const a = act.dataset.act;
      if (a === 'save-checkin') { saveCheckin(); return true; }
      if (a === 'edit-checkin') { openCheckinEdit(); return true; }
    }
    return false;
  });

  /* ================================================================
     RENDER + LOAD HOOKS
     ================================================================ */
  FQ.onRender(() => {
    iconify(document);
    renderCheckin();
    renderWeekly();
    renderHeatmap();
    renderRankPreview();
    renderRank();
    renderDebtsPro();
    decorateGoals();
    if (typeof window.__fqRenderGroups === 'function') window.__fqRenderGroups();
  });
  FQ.onEnter(() => {
    loadLeaderboard();
    if (typeof window.__fqLoadGroups === 'function') window.__fqLoadGroups();
    const code = new URLSearchParams(location.search).get('group');
    if (code && typeof window.__fqAutoJoin === 'function') window.__fqAutoJoin(code);
  });
  FQ.onMutate(() => {
    loadLeaderboard();
    if (typeof window.__fqLoadGroups === 'function') window.__fqLoadGroups();
  });
  FQ.onTab('rank', () => loadLeaderboard());
  FQ.onTab('groups', () => { if (typeof window.__fqLoadGroups === 'function') window.__fqLoadGroups(); });

  /* expose helpers for groups + PDF part (loaded below) */
  window.__fqExt = { $, $$, clamp, ico, esc, fmtMoney, bn, pl, dateLabel, monthLabel, BN_MONTHS, BN_MONTHS_SHORT, WDAY, raceSVG, placeRacers, iconify, renderHeatmap, loadLeaderboard, renderRankPreview, renderRank, dateISO, thisMonth, dhakaISO, addDays, weekStartOf };
})();
