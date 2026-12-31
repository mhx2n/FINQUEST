/* ================================================================
   FINQUEST v4 — daily quests, monthly summary + PDF, corrections,
   customizable mascot (120 styles) with pointer/touch eye tracking
   ================================================================ */
(() => {
  'use strict';
  const FQ = window.FQ;
  if (!FQ) return;
  const { state, api, toast, handleAward, openModal, openConfirm, renderAll, ico, esc, fmtMoney, bn, pl, dateLabel, monthLabel, BN_MONTHS, dateISO, thisMonth, tsToDhakaDate, u, round2, monthStats, incomeEntries, modalMutate } = FQ;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const MS_KEY = 'fq_msum_month';

  /* ================================================================
     MASCOT — 12 palettes × 10 looks = 120 styles
     ================================================================ */
  const PALETTES = [
    { n: 'নিয়ন', body1: '#131f3d', body2: '#0a1226', g1: '#d6ff70', g2: '#7df0c0', g3: '#4fe7ff', accent: '#b9ff3f', glow: 'rgba(185,255,63,.30)' },
    { n: 'সাগর', body1: '#0d2a3f', body2: '#07182a', g1: '#7ff0ff', g2: '#4fd0ff', g3: '#5f8bff', accent: '#4fe7ff', glow: 'rgba(79,231,255,.32)' },
    { n: 'সূর্য', body1: '#3a2408', body2: '#1c1104', g1: '#ffe27a', g2: '#ffb347', g3: '#ff7a5c', accent: '#ffc857', glow: 'rgba(255,200,87,.32)' },
    { n: 'গোলাপি', body1: '#3a1230', body2: '#1d0a1a', g1: '#ffc2e2', g2: '#ff8ac4', g3: '#b48cff', accent: '#ff9ed2', glow: 'rgba(255,138,196,.32)' },
    { n: 'বেগুনি', body1: '#211545', body2: '#100a26', g1: '#d7c6ff', g2: '#a88cff', g3: '#6f7bff', accent: '#9381ff', glow: 'rgba(147,129,255,.34)' },
    { n: 'মিন্ট', body1: '#0c3028', body2: '#061a16', g1: '#b8ffe0', g2: '#5ff0c0', g3: '#4fd0ff', accent: '#39e3ad', glow: 'rgba(57,227,173,.32)' },
    { n: 'আগুন', body1: '#3d1414', body2: '#1e0909', g1: '#ffd08a', g2: '#ff8a5c', g3: '#ff5c7a', accent: '#ff7a5c', glow: 'rgba(255,111,134,.32)' },
    { n: 'আকাশ', body1: '#102447', body2: '#081630', g1: '#bfe0ff', g2: '#8ec5ff', g3: '#6f9bff', accent: '#8ec5ff', glow: 'rgba(142,197,255,.32)' },
    { n: 'জঙ্গল', body1: '#162e12', body2: '#0a1808', g1: '#d4f08a', g2: '#9be05c', g3: '#4fc98a', accent: '#9be05c', glow: 'rgba(155,224,92,.32)' },
    { n: 'শিশির', body1: '#0f2c3a', body2: '#081822', g1: '#e6fff8', g2: '#a5f1e6', g3: '#6fd0e6', accent: '#a5f1e6', glow: 'rgba(165,241,230,.32)' },
    { n: 'লাভা', body1: '#2b0f26', body2: '#150713', g1: '#ffb3c8', g2: '#ff6fa5', g3: '#ff9a5c', accent: '#ff6fa5', glow: 'rgba(255,111,165,.32)' },
    { n: 'সোনালি', body1: '#33280a', body2: '#191204', g1: '#fff0b8', g2: '#ffd76a', g3: '#ffb84d', accent: '#ffd76a', glow: 'rgba(255,215,106,.34)' },
  ];
  const LOOKS = [
    { id: 'none', n: 'ক্লাসিক' }, { id: 'crown', n: 'রাজা' }, { id: 'glasses', n: 'চশমা' },
    { id: 'cap', n: 'ক্যাপ' }, { id: 'headphones', n: 'হেডফোন' }, { id: 'bow', n: 'বো টাই' },
    { id: 'flower', n: 'ফুল' }, { id: 'star', n: 'স্টার' }, { id: 'halo', n: 'হ্যালো' }, { id: 'tie', n: 'মাফলার' },
    { id: 'party', n: 'পার্টি হ্যাট' }, { id: 'sprout', n: 'স্প্রাউট' }, { id: 'wizard', n: 'জাদুকর' }, { id: 'medal', n: 'মেডেল' },
  ];
  const MASCOT_TOTAL = PALETTES.length * LOOKS.length;

  function parseMascot(raw) {
    const m = /^p(\d{1,2})l(\d{1,2})$/.exec(String(raw || ''));
    if (!m) return { p: 0, l: 0 };
    return { p: clamp(Number(m[1]), 0, PALETTES.length - 1), l: clamp(Number(m[2]), 0, LOOKS.length - 1) };
  }
  const styleOf = (user) => parseMascot(user && user.mascot);
  const styleCode = (s) => `p${s.p}l${s.l}`;

  function lookSVG(id, P) {
    const gold = '#ffd76a';
    switch (id) {
      case 'crown':
        return `<path d="M48 33 44 16l10 8 16-12 16 12 10-8-4 17Z" fill="${gold}" stroke="#8a5600" stroke-width="2" stroke-linejoin="round"/><circle cx="44" cy="14" r="3" fill="#ff8a5c"/><circle cx="70" cy="10" r="3" fill="#ff8a5c"/><circle cx="96" cy="14" r="3" fill="#ff8a5c"/>`;
      case 'glasses':
        return `<g fill="rgba(255,255,255,.10)" stroke="#e6f0ff" stroke-width="2.6"><circle cx="56.5" cy="69.5" r="13.5"/><circle cx="83.5" cy="69.5" r="13.5"/></g><path d="M70 69.5h-0.2M43 68l-8-2M97 68l8-2" stroke="#e6f0ff" stroke-width="2.6" stroke-linecap="round"/>`;
      case 'cap':
        return `<path d="M30 46c0-18 18-30 40-30s40 12 40 30v3H30Z" fill="${P.g3}" stroke="#0a1226" stroke-opacity=".3" stroke-width="2"/><path d="M26 48h52c14 0 24 3 30 10H34c-5 0-8-3-8-10Z" fill="${P.g2}" stroke="#0a1226" stroke-opacity=".25" stroke-width="2"/><circle cx="70" cy="19" r="4.5" fill="${P.accent}"/>`;
      case 'headphones':
        return `<path d="M24 72c0-30 20-46 46-46s46 16 46 46" fill="none" stroke="${P.g3}" stroke-width="7" stroke-linecap="round"/><rect x="12" y="62" width="18" height="30" rx="8" fill="${P.g2}" stroke="#0a1226" stroke-opacity=".3" stroke-width="2"/><rect x="110" y="62" width="18" height="30" rx="8" fill="${P.g2}" stroke="#0a1226" stroke-opacity=".3" stroke-width="2"/>`;
      case 'bow':
        return `<g transform="translate(70 104)"><path d="M0 0 -18-9v18Z" fill="${P.accent}"/><path d="M0 0 18-9v18Z" fill="${P.accent}"/><circle r="5.5" fill="#0a1226" fill-opacity=".45"/></g>`;
      case 'flower':
        return `<g transform="translate(36 36)"><circle cx="0" cy="-7" r="5.5" fill="#ff9ed2"/><circle cx="7" cy="-2" r="5.5" fill="#ff9ed2"/><circle cx="4" cy="6" r="5.5" fill="#ff9ed2"/><circle cx="-4" cy="6" r="5.5" fill="#ff9ed2"/><circle cx="-7" cy="-2" r="5.5" fill="#ff9ed2"/><circle r="4" fill="${gold}"/></g>`;
      case 'star':
        return `<path d="M70 2 73.6 11.6 84 12l-8 6.6L78.6 29 70 23.4 61.4 29 64 18.6 56 12l10.4-.4Z" fill="${gold}" stroke="#8a5600" stroke-width="1.6" stroke-linejoin="round"/>`;
      case 'halo':
        return `<ellipse cx="70" cy="10" rx="25" ry="6.5" fill="none" stroke="${gold}" stroke-width="4.5" opacity=".95"/>`;
      case 'tie':
        return `<path d="M44 98c6 10 14 14 26 14s20-4 26-14c2 12-6 20-26 20s-28-8-26-20Z" fill="${P.g2}" stroke="#0a1226" stroke-opacity=".25" stroke-width="2"/><path d="M60 116l-4 16 10 6 10-6-4-16Z" fill="${P.g3}" stroke="#0a1226" stroke-opacity=".25" stroke-width="2"/>`;
      case 'party':
        return `<g transform="rotate(14 70 36)"><path d="M70 2 50 38h40Z" fill="${P.g3}" stroke="#0a1226" stroke-opacity=".3" stroke-width="2" stroke-linejoin="round"/><path d="M61 22h18M56 30h28" stroke="#fff" stroke-opacity=".75" stroke-width="2.4" stroke-linecap="round"/><circle cx="70" cy="3" r="5" fill="${gold}" stroke="#8a5600" stroke-width="1.4"/></g>`;
      case 'sprout':
        return `<g class="fq-sprout"><path d="M70 36V20" stroke="#3fae4a" stroke-width="3.4" stroke-linecap="round"/><path d="M70 24c-2-10-12-13-18-11 1 9 8 14 18 11Z" fill="#5fd36a" stroke="#1c6a2c" stroke-opacity=".4" stroke-width="1.6"/><path d="M70 20c2-9 11-11 17-9-1 8-8 12-17 9Z" fill="#8ee66a" stroke="#1c6a2c" stroke-opacity=".4" stroke-width="1.6"/></g>`;
      case 'wizard':
        return `<g><path d="M42 38 70 4l28 34Z" fill="${P.g3}" stroke="#0a1226" stroke-opacity=".3" stroke-width="2" stroke-linejoin="round"/><path d="M36 40c10-6 58-6 68 0-4 4-10 5-16 5H52c-6 0-12-1-16-5Z" fill="${P.g2}" stroke="#0a1226" stroke-opacity=".25" stroke-width="2"/><path d="m70 12 1.6 4.2 4.4.4-3.4 2.8 1 4.4L70 21.4l-3.6 2.4 1-4.4-3.4-2.8 4.4-.4Z" fill="${gold}"/><circle cx="58" cy="27" r="2" fill="#fff" fill-opacity=".75"/><circle cx="82" cy="31" r="1.6" fill="#fff" fill-opacity=".75"/></g>`;
      case 'medal':
        return `<g class="fq-medal"><path d="M56 36 50 62M84 36l6 26" stroke="#ff7a5c" stroke-width="5" stroke-linecap="round"/><circle cx="70" cy="112" r="10" fill="${gold}" stroke="#8a5600" stroke-width="2"/><path d="m70 106 1.8 3.8 4.2.6-3 3 .7 4.2-3.7-2-3.7 2 .7-4.2-3-3 4.2-.6Z" fill="#8a5600"/></g>`;
      default:
        return '';
    }
  }

  function mascotSVG(style, prefix = 'm') {
    const { p, l } = parseMascot(style);
    const P = PALETTES[p];
    const look = LOOKS[l].id;
    const g1 = prefix + 'g1', bd = prefix + 'bd';
    return `<svg class="mascot-svg fq-mascot" data-style="${style}" viewBox="0 0 140 160" role="img" aria-label="ফিনি — তোমার মানি বাডি">
      <defs>
        <linearGradient id="${g1}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${P.g1}"/><stop offset=".55" stop-color="${P.g2}"/><stop offset="1" stop-color="${P.g3}"/></linearGradient>
        <linearGradient id="${bd}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${P.body1}"/><stop offset="1" stop-color="${P.body2}"/></linearGradient>
      </defs>
      <ellipse cx="70" cy="151" rx="38" ry="6" fill="rgba(0,0,0,.32)"/>
      <path d="M40 130h16v9a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6Z" fill="${P.body2}" stroke="${P.g2}" stroke-opacity=".4" stroke-width="2"/>
      <path d="M84 130h16v9a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6Z" fill="${P.body2}" stroke="${P.g2}" stroke-opacity=".4" stroke-width="2"/>
      <g class="fq-arm fq-arm-l">
        <path d="M30 94C16 98 11 108 15 118" fill="none" stroke="url(#${g1})" stroke-width="6.5" stroke-linecap="round"/>
        <circle cx="16" cy="121" r="7.5" fill="url(#${g1})" stroke="#0a1226" stroke-opacity=".22" stroke-width="1.6"/>
        <circle cx="14" cy="119" r="2.2" fill="#fff" fill-opacity=".7"/>
      </g>
      <g class="fq-arm fq-arm-r">
        <path d="M110 92C126 88 133 76 130 62" fill="none" stroke="url(#${g1})" stroke-width="6.5" stroke-linecap="round"/>
        <circle cx="129" cy="56" r="8" fill="url(#${g1})" stroke="#0a1226" stroke-opacity=".22" stroke-width="1.6"/>
        <circle cx="126.5" cy="53.5" r="2.4" fill="#fff" fill-opacity=".75"/>
        <path d="M124 59c2 1.6 5 1.6 7 0" fill="none" stroke="#0a1226" stroke-opacity=".4" stroke-width="1.4" stroke-linecap="round"/>
      </g>
      <g class="fq-head">
        ${look === 'halo' ? lookSVG('halo', P) : ''}
        ${look === 'star' ? lookSVG('star', P) : ['sprout', 'wizard', 'party'].includes(look) ? '' : `<path d="M70 26V38" stroke="${P.accent}" stroke-width="3" stroke-linecap="round"/><circle cx="70" cy="21" r="6" fill="${P.accent}"/>`}
        ${look === 'sprout' ? lookSVG('sprout', P) : ''}
        ${look === 'party' ? lookSVG('party', P) : ''}
        ${look === 'wizard' ? lookSVG('wizard', P) : ''}
        ${look === 'crown' ? lookSVG('crown', P) : ''}
        <rect x="26" y="36" width="88" height="88" rx="30" fill="url(#${bd})" stroke="url(#${g1})" stroke-width="3.5"/>
        <path d="M70 44 97 73 70 102 43 73Z" fill="none" stroke="${P.accent}" stroke-opacity=".22" stroke-width="1.5"/>
        <ellipse cx="70" cy="89" rx="27" ry="19" fill="${P.accent}" fill-opacity=".1"/>
        <rect class="m-eye" x="47" y="62" width="19" height="21" rx="9" fill="url(#${g1})"/>
        <rect class="m-eye" x="74" y="62" width="19" height="21" rx="9" fill="url(#${g1})"/>
        <circle class="fq-pupil" cx="56.5" cy="69" r="3.4" fill="#07110a"/>
        <circle class="fq-pupil" cx="83.5" cy="69" r="3.4" fill="#07110a"/>
        <circle cx="51" cy="66" r="1.6" fill="#fff"/><circle cx="78" cy="66" r="1.6" fill="#fff"/>
        <path class="fq-mouth" d="M59 94q11 9 22 0" fill="none" stroke="${P.accent}" stroke-width="3" stroke-linecap="round"/>
        <circle cx="41" cy="85" r="4.5" fill="${P.g3}" fill-opacity=".4"/><circle cx="99" cy="85" r="4.5" fill="${P.g3}" fill-opacity=".4"/>
        ${look === 'glasses' ? lookSVG('glasses', P) : ''}
        ${look === 'cap' ? lookSVG('cap', P) : ''}
        ${look === 'headphones' ? lookSVG('headphones', P) : ''}
        ${look === 'flower' ? lookSVG('flower', P) : ''}
        ${look === 'bow' ? lookSVG('bow', P) : ''}
        ${look === 'tie' ? lookSVG('tie', P) : ''}
        ${look === 'medal' ? lookSVG('medal', P) : ''}
      </g>
    </svg>`;
  }

  /* pointer / touch tracking for every visible mascot */
  const ptr = { x: 0, y: 0, has: false, last: 0 };
  function setPtr(x, y) { ptr.x = x; ptr.y = y; ptr.has = true; ptr.last = performance.now(); }
  window.addEventListener('pointermove', (e) => setPtr(e.clientX, e.clientY), { passive: true });
  window.addEventListener('pointerdown', (e) => setPtr(e.clientX, e.clientY), { passive: true });
  window.addEventListener('touchstart', (e) => { const t = e.touches && e.touches[0]; if (t) setPtr(t.clientX, t.clientY); }, { passive: true });
  window.addEventListener('touchmove', (e) => { const t = e.touches && e.touches[0]; if (t) setPtr(t.clientX, t.clientY); }, { passive: true });
  window.addEventListener('scroll', () => { ptr.last = 0; }, { passive: true });

  function mascotLoop(now) {
    const svgs = $$('svg.fq-mascot');
    for (const svg of svgs) {
      const r = svg.getBoundingClientRect();
      if (!r.width || r.bottom < -80 || r.top > window.innerHeight + 80) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height * 0.44;
      let tx, ty;
      if (ptr.has && now - ptr.last < 4500) {
        tx = clamp((ptr.x - cx) / Math.max(80, r.width * 1.5), -1, 1);
        ty = clamp((ptr.y - cy) / Math.max(80, r.height * 1.3), -1, 1);
      } else {
        tx = Math.sin(now / 1900) * 0.55;
        ty = Math.sin(now / 2700) * 0.3;
      }
      const s = svg._fqLook || (svg._fqLook = { x: 0, y: 0 });
      s.x += (tx - s.x) * 0.16;
      s.y += (ty - s.y) * 0.16;
      const px = (s.x * 4.4).toFixed(2), py = (s.y * 3.6).toFixed(2);
      svg.querySelectorAll('.fq-pupil').forEach((el) => el.setAttribute('transform', `translate(${px} ${py})`));
      const head = svg.querySelector('.fq-head');
      if (head) head.setAttribute('transform', `rotate(${(s.x * 2.6).toFixed(2)} 70 80) translate(${(s.x * 1.8).toFixed(2)} ${(s.y * 1.2).toFixed(2)})`);
      const mouth = svg.querySelector('.fq-mouth');
      if (mouth) mouth.setAttribute('d', `M59 ${(94 - s.y * 1.2).toFixed(1)}q11 ${(9 + Math.max(0, s.y) * 2).toFixed(1)} 22 0`);
    }
    requestAnimationFrame(mascotLoop);
  }
  if (!FQ.reduceMotion) requestAnimationFrame(mascotLoop);

  function ensureHeroMascot() {
    const host = $('#dashHero .hero-mascot');
    if (!host) return;
    const style = styleCode(styleOf(u()));
    const cur = host.querySelector('svg.fq-mascot');
    if (!cur || cur.dataset.style !== style) {
      const old = host.querySelector('.mascot-svg');
      if (old) old.remove();
      host.insertAdjacentHTML('beforeend', mascotSVG(style, 'm'));
      host.style.setProperty('--fq-glow', PALETTES[styleOf(u()).p].glow);
      const glow = host.querySelector('.mascot-glow');
      if (glow) glow.style.background = `radial-gradient(circle,${PALETTES[styleOf(u()).p].glow},transparent 72%)`;
    }
    const chips = $('#dashHero .hero-chips');
    if (chips && !chips.querySelector('[data-action="open-mascot"]')) {
      chips.insertAdjacentHTML('beforeend', `<button type="button" class="chip chip-btn chip-mascot" data-action="open-mascot">${ico('sparkles')} ফিনি সাজাও</button>`);
    }
  }

  function openMascot() {
    let sel = styleOf(u());
    const form = openModal({
      title: `ফিনিকে সাজাও (${bn(MASCOT_TOTAL)} স্টাইল)`,
      submitLabel: 'সেভ করো',
      body: `
        <div class="mascot-preview" id="mascotPreview"></div>
        <div class="mascot-pick">
          <div class="mp-label"><span>রঙের প্যালেট</span><small>${bn(PALETTES.length)}টি</small></div>
          <div class="mascot-palettes">${PALETTES.map((p, i) => `<button type="button" class="pal-opt ${i === sel.p ? 'active' : ''}" data-pal="${i}" style="background:linear-gradient(135deg,${p.g1},${p.g3})" title="${esc(p.n)}" aria-label="${esc(p.n)}"></button>`).join('')}</div>
          <div class="mp-label"><span>লুক ও এক্সেসরিজ</span><small>${bn(LOOKS.length)}টি</small></div>
          <div class="mascot-looks">${LOOKS.map((l, i) => `<button type="button" class="look-opt ${i === sel.l ? 'active' : ''}" data-look="${i}">${esc(l.n)}</button>`).join('')}</div>
        </div>`,
      onSubmit: async () => {
        await modalMutate('/api/me', { method: 'PUT', body: { mascot: styleCode(sel) }, success: 'ফিনি নতুন সাজে সেজেছে!' });
        return false;
      },
    });
    const preview = $('#mascotPreview', form);
    const drawPreview = () => {
      const P = PALETTES[sel.p];
      preview.innerHTML = `${mascotSVG(styleCode(sel), 'mp')}
        <div class="mascot-info"><b>${esc(P.n)} · ${esc(LOOKS[sel.l].n)}</b><small>স্টাইল ${bn(sel.p * LOOKS.length + sel.l + 1)} / ${bn(MASCOT_TOTAL)}</small></div>`;
      preview.style.setProperty('--fq-glow', P.glow);
    };
    drawPreview();
    form.addEventListener('click', (ev) => {
      const pal = ev.target.closest('[data-pal]');
      if (pal) {
        sel = { p: Number(pal.dataset.pal), l: sel.l };
        $$('.pal-opt', form).forEach((x) => x.classList.toggle('active', x === pal));
        drawPreview();
        return;
      }
      const lk = ev.target.closest('[data-look]');
      if (lk) {
        sel = { p: sel.p, l: Number(lk.dataset.look) };
        $$('.look-opt', form).forEach((x) => x.classList.toggle('active', x === lk));
        drawPreview();
      }
    });
  }

  /* ================================================================
     DAILY QUESTS — push for a daily entry
     ================================================================ */
  const QUEST_DEFS = [
    { id: 'expense_today', title: 'আজকের খরচ লেখো', desc: 'আজকের অন্তত একটি খরচ যোগ করো', xp: 10, icon: 'receipt', check: (c) => c.expToday.length > 0 },
    { id: 'note_today', title: 'খরচের কারণ লেখো', desc: 'আজকের খরচে নোট দাও — কোথায়, কেন', xp: 6, icon: 'edit', check: (c) => c.expToday.some((e) => (e.note || '').trim().length > 0) },
    { id: 'income_today', title: 'আজ টাকা এলে লেখো', desc: 'আজকের তারিখে আয়ের এন্ট্রি দাও', xp: 10, icon: 'coins', check: (c) => c.incToday.length > 0 },
    { id: 'save_today', title: 'আজ একটু জমাও', desc: 'আজ সঞ্চয়ে কিছু টাকা জমা দাও', xp: 10, icon: 'piggy', check: (c) => c.savToday.length > 0 },
    { id: 'review_today', title: 'দিনের রিভিউ লেখো', desc: 'আজ কী খরচ হলো, কী শিখলে — এক লাইন লেখো', xp: 8, icon: 'sparkles', manual: true },
  ];

  function questCtx() {
    const today = dateISO();
    const user = u();
    const expToday = (user.expenses || []).filter((e) => e.date === today);
    const incToday = (user.incomes || []).filter((i) => (i.date || ((i.month || '') + '-01')) === today);
    const savToday = (user.savings || []).filter((s) => s.type === 'deposit' && tsToDhakaDate(s.createdAt) === today);
    const q = user.quests && user.quests.date === today ? user.quests : { date: today, done: {} };
    return { today, user, expToday, incToday, savToday, done: q.done || {}, note: (user.dayNotes || {})[today] || '' };
  }

  function renderQuests() {
    const box = $('#dailyQuestCard');
    if (!box) return;
    const c = questCtx();
    const dayNote = c.note ? `<div class="dq-saved">${ico('check')} <span>আজকের রিভিউ: ${esc(c.note)}</span></div>` : '';
    box.innerHTML = `
      <div class="card quest-card">
        <div class="card-head">
          <h3><span class="dot lime"></span> আজকের ডেইলি টাস্ক</h3>
          <span class="pill lime">${pl(QUEST_DEFS.filter((q) => c.done[q.id]).length)}/${pl(QUEST_DEFS.length)} সম্পন্ন</span>
        </div>
        <p class="form-hint">প্রতিদিন হিসাব এন্ট্রি করলে এই টাস্কগুলো নিজে থেকেই পূর্ণ হয়। প্রতিটি টাস্কের জন্য আলাদা XP — দিনশেষে সব হারিয়ে যায়, তাই আজই করে নাও।</p>
        <div class="dq-list">
          ${QUEST_DEFS.map((q) => {
            const done = !!c.done[q.id];
            const ready = done || q.manual || q.check(c);
            const cls = done ? 'done' : ready ? 'ready' : 'locked';
            return `<div class="dq-row ${cls}">
              <span class="dq-ico">${ico(done ? 'check' : q.icon)}</span>
              <div class="dq-main">
                <b>${esc(q.title)}</b>
                <small>${esc(q.desc)}</small>
                ${q.manual && !done ? `<div class="dq-review">
                  <input type="text" id="dqReviewInput" maxlength="160" placeholder="যেমন: আজ ৩৫০৳ খরচ, ১০০৳ জমা — কাল বাজার করব">
                  <button type="button" class="btn btn-soft btn-sm" data-action="claim-review">জমা দাও · +${pl(q.xp)} XP</button>
                </div>` : ''}
              </div>
              <div class="dq-end">
                ${done ? '<span class="pill lime">সম্পন্ন</span>'
                  : q.manual ? ''
                  : ready ? `<button type="button" class="btn btn-soft btn-sm" data-action="claim-quest" data-id="${q.id}">নাও · +${pl(q.xp)} XP</button>`
                  : `<span class="dq-xp">+${pl(q.xp)} XP</span>`}
              </div>
            </div>`;
          }).join('')}
        </div>
        ${dayNote}
      </div>`;
  }

  async function claimQuest(id, btn) {
    if (btn) btn.disabled = true;
    try {
      const res = await api('/api/quest', { method: 'POST', body: { id } });
      if (res.data) state.user = res.data;
      handleAward(res.award);
      toast('ডেইলি টাস্ক সম্পন্ন! XP যোগ হয়েছে।', 'success', 2400);
      renderAll();
    } catch (ex) {
      toast(ex.message || 'টাস্ক সম্পন্ন হয়নি।', 'error', 3200);
      if (btn) btn.disabled = false;
    }
  }

  async function claimReview(btn) {
    const input = $('#dqReviewInput');
    const note = input ? input.value.trim() : '';
    if (note.length < 4) { toast('রিভিউতে অন্তত এক লাইন লেখো।', 'error'); if (input) input.focus(); return; }
    if (btn) btn.disabled = true;
    try {
      const res = await api('/api/quest', { method: 'POST', body: { id: 'review_today', note } });
      if (res.data) state.user = res.data;
      handleAward(res.award);
      toast('দিনের রিভিউ সেভ হয়েছে! XP যোগ হয়েছে।', 'success', 2400);
      renderAll();
    } catch (ex) {
      toast(ex.message || 'রিভিউ সেভ হয়নি।', 'error', 3200);
      if (btn) btn.disabled = false;
    }
  }

  /* ================================================================
     MONTHLY SUMMARY + PDF + CORRECTIONS
     ================================================================ */
  let msumMonth = '';
  try { const saved = localStorage.getItem(MS_KEY); if (/^\d{4}-\d{2}$/.test(saved || '')) msumMonth = saved; } catch (_) { /* ignore */ }
  if (!msumMonth) msumMonth = state.month || thisMonth();

  function monthsBack(n) {
    const [y, m] = thisMonth().split('-').map(Number);
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = y * 12 + (m - 1) - i;
      out.push(`${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`);
    }
    return out;
  }
  const KIND_LABEL = { expense: 'খরচের ভুল', income: 'আয়ের ভুল', saving: 'সঞ্চয়ের ভুল', note: 'অন্য নোট' };
  const CAT_ICON = { 'খাবার': 'food', 'যাতায়াত': 'bus', 'বাসা/ভাড়া': 'house', 'বিল': 'bill', 'শিক্ষা': 'book', 'স্বাস্থ্য': 'health', 'বিনোদন': 'film', 'কেনাকাটা': 'bag', 'পরিবার': 'family', 'অন্যান্য': 'sparkles' };

  function renderMonthSummary() {
    const box = $('#monthSummaryCard');
    if (!box) return;
    const m = msumMonth;
    const ms = monthStats(m);
    const incs = incomeEntries(m);
    const rate = ms.income > 0 ? Math.round((ms.netSaving / ms.income) * 100) : 0;
    const catTotals = {};
    (ms.expList || []).forEach((e) => { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount; });
    const cats = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
    const catSum = cats.reduce((s, [, v]) => s + v, 0);
    const corrs = (u().corrections || []).filter((c) => c.month === m);
    const isPast = m < thisMonth();
    const opts = monthsBack(12);
    if (!opts.includes(m)) opts.push(m);
    const topExps = (ms.expList || []).slice().sort((a, b) => b.amount - a.amount).slice(0, 5);

    box.innerHTML = `
      <div class="card msum-card">
        <div class="card-head msum-head">
          <h3><span class="dot cyan"></span> মাসিক সামারি</h3>
          <div class="msum-tools">
            <label class="month-pick" title="মাস বাছো">
              ${ico('calendar')}
              <select id="msumMonth" aria-label="সামারি মাস বাছো">${opts.map((mm) => `<option value="${mm}" ${mm === m ? 'selected' : ''}>${esc(monthLabel(mm))}</option>`).join('')}</select>
            </label>
            <button type="button" class="btn btn-soft btn-sm" data-action="msum-pdf">${ico('download')} PDF ডাউনলোড</button>
          </div>
        </div>
        <p class="form-hint">যেকোনো মাসের আয়, খরচ, সঞ্চয় আর সংশোধন এক জায়গায় দেখো — চাইলে PDF করে রাখো।</p>
        <div class="year-stats msum-stats">
          <div class="summary-tile"><small>মোট আয়</small><b class="lime">${fmtMoney(ms.income)}</b><span class="sub">${pl(incs.length)}টি উৎস</span></div>
          <div class="summary-tile"><small>মোট খরচ</small><b class="coral">${fmtMoney(ms.expense)}</b><span class="sub">${pl((ms.expList || []).length)}টি খরচ</span></div>
          <div class="summary-tile"><small>নিট সঞ্চয়</small><b class="cyan">${fmtMoney(ms.netSaving)}</b><span class="sub">জমা − তোলা</span></div>
          <div class="summary-tile"><small>হাতে আছে</small><b class="${ms.remaining < 0 ? 'coral' : 'lime'}">${fmtMoney(ms.remaining)}</b><span class="sub">আয় − খরচ − সঞ্চয়</span></div>
          <div class="summary-tile"><small>সঞ্চয়ের হার</small><b class="${rate >= 20 ? 'mint' : 'amber'}">${pl(Math.max(0, rate))}%</b><span class="sub">আয়ের তুলনায়</span></div>
        </div>
        <div class="msum-grid">
          <div class="msum-block">
            <b class="msum-title">${ico('chart')} খরচের বিভাজন</b>
            ${cats.length ? cats.slice(0, 6).map(([c, v]) => `<div class="msum-cat">
              <span class="msum-cat-name">${ico(CAT_ICON[c] || 'receipt')} ${esc(c)}</span>
              <span class="msum-bar"><i style="width:${Math.max(3, Math.round((v / Math.max(1, catSum)) * 100))}%"></i></span>
              <b>${fmtMoney(v)}</b>
            </div>`).join('') : '<p class="msum-empty">এই মাসে কোনো খরচ নেই।</p>'}
          </div>
          <div class="msum-block">
            <b class="msum-title">${ico('coins')} আয়ের উৎস</b>
            ${incs.length ? incs.slice().sort((a, b) => b.amount - a.amount).slice(0, 6).map((i) => `<div class="msum-line"><span>${esc(i.source || 'আয়')}<small>${esc(dateLabel(i.date || (i.month + '-01')))}${i.method ? ' · ' + esc(i.method) : ''}</small></span><b class="plus">+${fmtMoney(i.amount)}</b></div>`).join('') : '<p class="msum-empty">এই মাসে কোনো আয় নেই।</p>'}
          </div>
          ${topExps.length ? `<div class="msum-block">
            <b class="msum-title">${ico('receipt')} সবচেয়ে বড় খরচ</b>
            ${topExps.map((e) => `<div class="msum-line"><span>${esc(e.note || e.category)}<small>${esc(e.category)} · ${esc(dateLabel(e.date))}</small></span><b class="minus">−${fmtMoney(e.amount)}</b></div>`).join('')}
          </div>` : ''}
        </div>
        <div class="msum-corr">
          <div class="msum-corr-head">
            <b class="msum-title">${ico('edit')} সংশোধন নোট ${corrs.length ? `<span class="pill amber">${pl(corrs.length)}টি</span>` : ''}</b>
            ${isPast ? `<button type="button" class="btn btn-soft btn-sm" data-action="open-correction" data-month="${m}">${ico('plus')} ভুল সংশোধন করো</button>` : ''}
          </div>
          <p class="form-hint">${isPast ? 'আগের মাসে কী ভুল হয়েছিল, এখন সংশোধন নোট লিখে রাখো — প্রথম সংশোধনে +২০ XP, পরেরগুলোতে +৮ XP।' : 'চলতি মাসের ভুল এখনই এন্ট্রি মুছে ঠিক করো। আগের মাসের ভুল পরের মাসে সংশোধন করে XP পাওয়া যায়।'}</p>
          ${corrs.length ? `<div class="msum-corr-list">${corrs.slice().reverse().map((c) => `<div class="msum-corr-row">
            <span class="msum-corr-ico">${ico('check')}</span>
            <div class="msum-corr-main"><b>${esc(KIND_LABEL[c.kind] || 'সংশোধন')}${c.amount ? ' · ' + fmtMoney(c.amount) : ''}</b><small>${esc(c.note)}</small></div>
            <span class="msum-corr-date">${esc(dateLabel((c.createdAt || '').slice(0, 10)))}</span>
          </div>`).join('')}</div>` : ''}
        </div>
      </div>`;
  }

  function openCorrection(month) {
    const prev = monthsBack(13).filter((m) => m < thisMonth());
    if (!prev.length) { toast('সংশোধনের জন্য আগের কোনো মাস নেই।', 'info'); return; }
    const pick = prev.includes(month) ? month : prev[0];
    openModal({
      title: 'আগের মাসের ভুল সংশোধন করো',
      submitLabel: 'সংশোধন সেভ করো',
      body: `
        <p class="lead">গত মাসে কোনো খরচ, আয় বা সঞ্চয় ভুলভাবে লেখা হয়েছিল? এখানে সংশোধন নোট রেখে দাও — ভবিষ্যতের হিসাবে এটা মনে থাকবে আর তুমি XP পাবে।</p>
        <div class="field-row">
          <label class="field"><span>কোন মাসের?</span>
            <select name="month">${prev.map((m) => `<option value="${m}" ${m === pick ? 'selected' : ''}>${esc(monthLabel(m))}</option>`).join('')}</select>
          </label>
          <label class="field"><span>কী ধরনের ভুল?</span>
            <select name="kind">
              <option value="expense">খরচের ভুল</option>
              <option value="income">আয়ের ভুল</option>
              <option value="saving">সঞ্চয়ের ভুল</option>
              <option value="note">অন্য নোট</option>
            </select>
          </label>
        </div>
        <label class="field"><span>টাকার পরিমাণ <small>(ঐচ্ছিক)</small></span>
          <input type="number" name="amount" inputmode="decimal" min="0" step="0.01" placeholder="যেমন: 250">
        </label>
        <label class="field"><span>কী ভুল ছিল, কীভাবে সংশোধন করলে?</span>
          <input type="text" name="note" maxlength="160" placeholder="যেমন: ১২ তারিখে ২৫০৳ বাজারের খরচ লেখা হয়নি, এখন যোগ করলাম" required>
        </label>`,
      onSubmit: async (f) => {
        const body = {
          month: f.elements.month.value,
          kind: f.elements.kind.value,
          amount: f.elements.amount.value.trim(),
          note: f.elements.note.value.trim(),
        };
        if (body.note.length < 2) throw new Error('কী ভুল ছিল বা কী সংশোধন করলে, লেখো।');
        const res = await modalMutate('/api/correction', { body, success: 'সংশোধন সেভ হয়েছে! XP যোগ হয়েছে।' });
        if (res && body.month) {
          msumMonth = body.month;
          try { localStorage.setItem(MS_KEY, msumMonth); } catch (_) { /* ignore */ }
          renderAll();
        }
        return false;
      },
    });
  }

  /* ================================================================
     CUSTOM AVATAR + PROFILE EDITOR
     ================================================================ */
  const AVATAR_EMOJIS = [
    '🦊', '🐼', '🐨', '🐯', '🦁', '🐸', '🐰', '🐹', '🐧', '🦉', '🐙', '🦄',
    '🐝', '🦋', '🐳', '🐢', '🦖', '🐬', '🦩', '🤖', '👾', '🎃', '🦸', '🧙',
    '🌻', '🌵', '🍀', '🌈', '🌙', '⭐', '🌟', '🔥', '💎', '⚡', '🌊', '🍁',
    '🚀', '🎯', '🏆', '👑', '🎓', '💼', '💡', '📚', '✏️', '🎨', '🎸', '🎧',
    '☕', '🍩', '🧁', '🎁', '🍉', '🪄', '🧠', '🛡️', '🧭', '🔮', '🎲', '🃏',
    '📷', '💚', '🫶', '🪐',
  ];

  function avatarInner(obj) {
    const av = typeof obj === 'string' ? obj : (obj && obj.avatar) || '';
    const name = typeof obj === 'string' ? '' : (obj && obj.name) || '';
    if (av && av.startsWith('emj:')) return `<span class="fq-ava-emj">${esc(av.slice(4))}</span>`;
    if (av && av.startsWith('data:image/')) return `<img class="fq-ava-img" src="${esc(av)}" alt="">`;
    return esc((name || 'F').trim().charAt(0).toUpperCase() || 'F');
  }
  window.__fqAvatarInner = avatarInner;

  function syncTopbarAvatar() {
    const user = u();
    const el = $('#avatarInitial');
    if (el) el.innerHTML = avatarInner(user);
    const btn = $('#profileBtn');
    if (btn) {
      const has = !!(user && user.avatar);
      btn.classList.toggle('has-custom', has);
      btn.classList.toggle('has-emj', has && String(user.avatar).startsWith('emj:'));
    }
  }

  function compressAvatar(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type || '')) { reject(new Error('ছবি ফাইল বাছো।')); return; }
      if (file.size > 8 * 1024 * 1024) { reject(new Error('ছবিটি ৮ MB-এর ছোট হতে হবে।')); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const S = 192;
          const c = document.createElement('canvas');
          c.width = S; c.height = S;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, S, S);
          const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
          ctx.drawImage(img, ((img.naturalWidth || img.width) - side) / 2, ((img.naturalHeight || img.height) - side) / 2, side, side, 0, 0, S, S);
          const out = c.toDataURL('image/jpeg', 0.84);
          URL.revokeObjectURL(url);
          resolve(out);
        } catch (e) { URL.revokeObjectURL(url); reject(new Error('ছবিটি প্রসেস করা যায়নি।')); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ছবিটি খোলা যায়নি। অন্য ছবি চেষ্টা করো।')); };
      img.src = url;
    });
  }

  function openProfileV4() {
    const user = u();
    const lv = Math.floor((user.xp || 0) / FQ.XP_PER_LEVEL) + 1;
    let avatar = user.avatar || '';
    const form = openModal({
      title: 'তোমার প্রোফাইল',
      submitLabel: 'সেভ করো',
      body: `
        <div class="pf-head">
          <span class="pf-ava" id="pfAvaPreview"></span>
          <div class="pf-head-info">
            <b>${esc(user.name)}</b>
            <small>লেভেল ${pl(lv)} · ${esc(FQ.levelTitle(lv))} · ${bn(user.xp || 0)} XP</small>
            <small>🔥 স্ট্রিক ${pl(user.streak?.count || 0)} দিন · সদস্য ${esc(dateLabel((user.createdAt || '').slice(0, 10)))}</small>
          </div>
        </div>
        <label class="field"><span>নাম</span><input type="text" name="name" maxlength="40" value="${esc(user.name)}" required></label>
        <label class="field"><span>ইমেইল</span><input type="email" value="${esc(user.email)}" disabled></label>
        <div class="ava-sec">
          <div class="ava-sec-head"><b>তোমার অ্যাভাটার</b><small>সব জায়গায় এই ছবি বা ইমোজি দেখা যাবে</small></div>
          <div class="ava-actions">
            <label class="btn btn-soft btn-sm ava-upload">${ico('image')} ছবি আপলোড করো<input type="file" id="pfAvaFile" accept="image/png,image/jpeg,image/webp" hidden></label>
            <button type="button" class="btn btn-ghost btn-sm" data-ava="init">${ico('user')} নামের অক্ষর</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="open-mascot">${ico('sparkles')} ফিনি সাজাও</button>
          </div>
          <div class="emote-label"><span>ইমোজি বাছো</span><small>${bn(AVATAR_EMOJIS.length)}টি — ছোঁয়া দিলেই নড়ে উঠবে</small></div>
          <div class="emote-grid" role="group" aria-label="ইমোজি অ্যাভাটার">
            ${AVATAR_EMOJIS.map((e, i) => `<button type="button" class="emote-opt ${('emj:' + e) === avatar ? 'active' : ''}" data-emj="${e}" style="animation-delay:${((i % 9) * 0.14).toFixed(2)}s" title="ইমোজি বাছো"><span>${e}</span></button>`).join('')}
          </div>
        </div>
        <div class="profile-actions">
          <button type="button" class="btn btn-ghost" data-action="open-levels">${ico('trophy')} সব লেভেল দেখো</button>
          <button type="button" class="btn btn-ghost" data-action="logout">${ico('logout')} লগআউট</button>
          <button type="button" class="btn btn-danger" data-action="open-reset">${ico('trash')} সব তথ্য রিসেট করো</button>
        </div>`,
      onSubmit: async (f) => {
        const name = f.elements.name.value.trim();
        if (name.length < 2) throw new Error('নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
        await modalMutate('/api/me', { method: 'PUT', body: { name, avatar }, success: 'প্রোফাইল আপডেট হয়েছে!' });
        return false;
      },
    });
    const preview = $('#pfAvaPreview', form);
    const drawPreview = () => {
      const nameInput = form.querySelector('input[name="name"]');
      const nm = nameInput ? nameInput.value : user.name;
      preview.innerHTML = avatarInner({ avatar, name: nm });
      preview.classList.toggle('has-img', avatar.startsWith('data:image/'));
      preview.classList.toggle('has-emj', avatar.startsWith('emj:'));
    };
    drawPreview();
    const nameInput = form.querySelector('input[name="name"]');
    if (nameInput) nameInput.addEventListener('input', drawPreview);
    form.addEventListener('click', (ev) => {
      const em = ev.target.closest('[data-emj]');
      if (em) {
        avatar = 'emj:' + em.dataset.emj;
        $$('.emote-opt', form).forEach((x) => x.classList.toggle('active', x === em));
        drawPreview();
        return;
      }
      const init = ev.target.closest('[data-ava="init"]');
      if (init) {
        avatar = '';
        $$('.emote-opt', form).forEach((x) => x.classList.remove('active'));
        drawPreview();
      }
    });
    const file = $('#pfAvaFile', form);
    if (file) file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      try {
        avatar = await compressAvatar(f);
        $$('.emote-opt', form).forEach((x) => x.classList.remove('active'));
        drawPreview();
        toast('ছবি তৈরি — এখন “সেভ করো” চাপো।', 'success', 2200);
      } catch (ex) {
        toast(ex.message || 'ছবি আপলোড হয়নি।', 'error', 3000);
      }
      file.value = '';
    });
  }
  window.__fqOpenProfileV4 = openProfileV4;

  /* ================================================================
     HOSTS + HOOKS
     ================================================================ */
  function ensureHosts() {
    const stats = $('#dashStats');
    if (stats && !$('#dailyQuestCard') && stats.parentElement) {
      stats.insertAdjacentHTML('beforebegin', '<div id="dailyQuestCard"></div>');
    }
    const yv = $('#yearView');
    if (yv && !$('#monthSummaryCard') && yv.parentElement) {
      yv.insertAdjacentHTML('beforebegin', '<div id="monthSummaryCard"></div>');
    }
  }

  FQ.onRender(() => {
    ensureHosts();
    ensureHeroMascot();
    syncTopbarAvatar();
    renderQuests();
    renderMonthSummary();
  });
  FQ.onEnter(() => {
    ensureHosts();
    renderQuests();
    renderMonthSummary();
  });

  document.addEventListener('change', (ev) => {
    if (ev.target && ev.target.id === 'msumMonth') {
      msumMonth = ev.target.value;
      try { localStorage.setItem(MS_KEY, msumMonth); } catch (_) { /* ignore */ }
      renderMonthSummary();
    }
  });

  FQ.onClick((ev) => {
    const act = ev.target.closest('[data-action]');
    if (!act) return false;
    const a = act.dataset.action;
    if (a === 'open-mascot') { openMascot(); return true; }
    if (a === 'claim-quest') { claimQuest(act.dataset.id, act); return true; }
    if (a === 'claim-review') { claimReview(act); return true; }
    if (a === 'open-correction') { openCorrection(act.dataset.month || msumMonth); return true; }
    if (a === 'msum-pdf') {
      if (typeof window.__fqMonthlyPdf === 'function') window.__fqMonthlyPdf(msumMonth);
      else toast('PDF তৈরি করা যাচ্ছে না। পাতাটি একবার রিফ্রেশ করো।', 'error');
      return true;
    }
    return false;
  });
})();
