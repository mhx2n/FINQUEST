/* ================================================================
   FINQUEST — client app (vanilla JS, zero dependencies)
   ================================================================ */
(() => {
  'use strict';

  /* ---------------- tiny DOM helpers ---------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- formatting ---------------- */
  const BN_MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
  const BN_MONTHS_SHORT = ['জানু', 'ফেব', 'মার্চ', 'এপ্রি', 'মে', 'জুন', 'জুল', 'আগ', 'সেপ', 'অক্টো', 'নভে', 'ডিসে'];
  const BN_DAYS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
  const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const EN_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const isEN = () => !!(window.FQ_I18N && window.FQ_I18N.isEn && window.FQ_I18N.isEn());
  const bn = (v) => (isEN() ? String(v) : String(v).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]));
  const round2 = (n) => Math.round(n * 100) / 100;
  const fmtMoney = (n, opts = {}) => {
    const num = Number(n) || 0;
    const neg = num < 0;
    const abs = Math.abs(num);
    const frac = Math.abs(abs - Math.round(abs)) > 0.004;
    const s = abs.toLocaleString('en-IN', { maximumFractionDigits: frac ? 2 : 0, minimumFractionDigits: 0 });
    return (neg ? '−' : '') + (isEN() ? 'Tk ' : '৳') + s;
  };
  const compact = (n) => {
    const a = Math.abs(Number(n) || 0);
    if (a >= 1e7) return (n / 1e7).toFixed(a >= 1e8 ? 0 : 1).replace(/\.0$/, '') + (isEN() ? ' Cr' : ' কোটি');
    if (a >= 1e5) return (n / 1e5).toFixed(a >= 1e6 ? 0 : 1).replace(/\.0$/, '') + (isEN() ? ' L' : ' লাখ');
    return fmtMoney(n);
  };
  const monthLabel = (m) => {
    if (!/^\d{4}-\d{2}$/.test(m || '')) return '';
    const [y, mo] = m.split('-');
    if (isEN()) return EN_MONTHS[Number(mo) - 1] + ' ' + y;
    return BN_MONTHS[Number(mo) - 1] + ' ' + bn(y);
  };
  /* Bangladesh time (Asia/Dhaka) for every date/month decision */
  const DHAKA_TZ = 'Asia/Dhaka';
  function dhakaISO(d = new Date()) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: DHAKA_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    } catch (_) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
  }
  const dateISO = (d = new Date()) => dhakaISO(d);
  const thisMonth = () => dhakaISO().slice(0, 7);
  const thisYear = () => Number(dhakaISO().slice(0, 4));
  const dhakaHour = () => {
    try { return Number(new Intl.DateTimeFormat('en-GB', { timeZone: DHAKA_TZ, hour: '2-digit', hour12: false }).format(new Date())); } catch (_) { return new Date().getHours(); }
  };
  const dhakaDayNum = () => Number(dhakaISO().slice(8, 10));
  const tsToDhakaDate = (iso) => { if (!iso) return ''; const d = new Date(iso); return Number.isNaN(d.getTime()) ? String(iso).slice(0, 10) : dhakaISO(d); };
  const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const weekStartOf = (iso) => { const d = new Date(iso + 'T00:00:00Z'); return addDays(iso, -((d.getUTCDay() + 1) % 7)); };

  /* ---------------- premium icon set (inline SVG) ---------------- */
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18m-5 4.5h3"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    debt: '<path d="M4 8h15m0 0-3.5-3.5M19 8l-3.5 3.5M20 16H5m0 0 3.5-3.5M5 16l3.5 3.5"/>',
    chart: '<path d="M5 20V11M12 20V4m7 16v-6"/>',
    group: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3 2.6-5 6-5s6 2 6 5M16 5.6a2.6 2.6 0 0 1 0 5M17 14.3c2.5.4 4 2.1 4 4.7"/>',
    trophy: '<path d="M7 4h10v4a5 5 0 0 1-10 0Z"/><path d="M7 5H4a3 3 0 0 0 3 4m10-4h3a3 3 0 0 1-3 4M12 13v4m-3 3h6m-5-3h4v3h-4Z"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2Z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    piggy: '<path d="M4 13c0-3.3 3.2-6 7.5-6S19 9.7 19 13c0 1.5-.6 2.8-1.7 3.8V19a1 1 0 0 1-1 1h-1.6a1 1 0 0 1-1-1v-1h-3v1a1 1 0 0 1-1 1H6.7a1 1 0 0 1-1-1v-1.8C4.6 16.2 4 14.7 4 13Z"/><path d="M19 12h2M8 7.5V5M7 12.5h.01"/>',
    handshake: '<path d="m3 12 5-5 4 3 4-3 5 5-5 7-4-1-4 1Z"/><path d="m8 7 4 4 4-4"/>',
    pin: '<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
    food: '<path d="M4 11h16a8 8 0 0 1-16 0Z"/><path d="M8 7c0-1.5 1-2 1-3.5M12 7c0-1.5 1-2 1-3.5M16 7c0-1.5 1-2 1-3.5M3 19h18"/>',
    bus: '<rect x="4" y="4" width="16" height="14" rx="3"/><path d="M4 11h16M8 18v2m8-2v2M8 14.5h.01M16 14.5h.01"/>',
    house: '<path d="M4 20V9l8-6 8 6v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"/><path d="M9 20v-6h6v6"/>',
    bill: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12Z"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5"/>',
    health: '<path d="M12 21s-8-4.7-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.3-8 11-8 11Z"/><path d="M12 9v6m-3-3h6"/>',
    film: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M8 5v14M16 5v14M3 10h5m8 0h5M3 15h5m8 0h5"/>',
    bag: '<path d="M5 8h14l1 12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    family: '<circle cx="8" cy="8" r="2.6"/><circle cx="16" cy="8" r="2.6"/><path d="M3 19c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5m-1 0c0-2.3 1.6-3.7 4-3.7s4 1.4 4 3.7"/>',
    sparkles: '<path d="m12 3 1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8Z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10.5" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
    trash: '<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12M10 11v6M14 11v6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrow: '<path d="M5 12h14m0 0-5-5m5 5-5 5"/>',
    download: '<path d="M12 4v11m0 0-4-4m4 4 4-4M4 19h16"/>',
    share: '<circle cx="6" cy="12" r="2.5"/><circle cx="17" cy="6" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="m8.2 10.8 6.6-3.6m0 9.6-6.6-3.6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    crown: '<path d="M4 18h16M5 8l4 4 3-6 3 6 4-4-1.5 8h-11Z"/>',
    shield: '<path d="M12 3 5 6v5c0 4.4 3 8 7 10 4-2 7-5.6 7-10V6Z"/><path d="m9 12 2 2 4-4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3.5v4M16 3.5v4"/>',
    flame: '<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.3 2-4.2.2 1.6 1 2.4 2 2.8C11 8.7 10.4 5.5 12 3Z"/>',
    logout: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h10"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    send: '<path d="M21 3 3 10.5l7 2.5 2.5 7Z"/><path d="m10 13 5.5-5.5"/>',
    alert: '<path d="M12 4 3 20h18Z"/><path d="M12 10v4m0 3h.01"/>',
    car: '<path d="M5 16V9l2-4h10l2 4v7"/><rect x="3" y="15" width="18" height="4" rx="2"/><circle cx="7.5" cy="19" r="1.5"/><circle cx="16.5" cy="19" r="1.5"/>',
    plane: '<path d="M10 4h4l1 7 6 3v2l-6-1-1 5-2-1v-5l-6 1v-2l6-3Z"/>',
    grad: '<path d="m2 9 10-5 10 5-10 5Z"/><path d="M6 11.5V16c3 2.5 9 2.5 12 0v-4.5M22 9v6"/>',
    laptop: '<rect x="4" y="5" width="16" height="11" rx="2"/><path d="M2 19h20M9 19h6"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    ring: '<circle cx="12" cy="14" r="5"/><path d="m9 9.5 3-5 3 5"/>',
    palm: '<path d="M12 21c-4-3-7-5.5-7-9a4 4 0 0 1 7-2.5A4 4 0 0 1 19 12c0 3.5-3 6-7 9Z"/>',
    game: '<rect x="2.5" y="7" width="19" height="11" rx="4"/><path d="M7 10v4m-2-2h4m6-1h.01M17 13h.01"/>',
    edit: '<path d="M4 20h4l11-11-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/>',
    copyLink: '<path d="M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1"/>',
    flag: '<path d="M5 21V4m0 0h11l-2 3.5L16 11H5"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3 2.6-5 6-5s6 2 6 5M16 5.6a2.6 2.6 0 0 1 0 5M17 14.3c2.5.4 4 2.1 4 4.7"/>',
    coins: '<ellipse cx="12" cy="6.5" rx="7.5" ry="3"/><path d="M4.5 6.5v5c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-5M4.5 11.5v5c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="m4 17 5-5 4 4 2-2 5 5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6"/>',
  };
  const ico = (name, cls = '') => `<svg viewBox="0 0 24 24" class="ico ${cls}" aria-hidden="true">${ICONS[name] || ICONS.sparkles}</svg>`;
  const dateLabel = (iso) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    const [y, m, d] = iso.split('-').map(Number);
    if (isEN()) return `${d} ${EN_MONTHS_SHORT[m - 1]}`;
    return `${bn(d)} ${BN_MONTHS_SHORT[m - 1]}`;
  };
  const pl = (n) => bn(n); // Bengali numerals for small counts

  /* ---------------- static maps ---------------- */
  const CATEGORIES = ['খাবার', 'যাতায়াত', 'বাসা/ভাড়া', 'বিল', 'শিক্ষা', 'স্বাস্থ্য', 'বিনোদন', 'কেনাকাটা', 'পরিবার', 'অন্যান্য'];
  const CAT = {
    'খাবার': { icon: 'food', color: '#ffc857', tone: 'food' },
    'যাতায়াত': { icon: 'bus', color: '#4fe7ff', tone: 'bill' },
    'বাসা/ভাড়া': { icon: 'house', color: '#9381ff', tone: 'home' },
    'বিল': { icon: 'bill', color: '#4fe7ff', tone: 'bill' },
    'শিক্ষা': { icon: 'book', color: '#b9ff3f', tone: 'save' },
    'স্বাস্থ্য': { icon: 'health', color: '#39e3ad', tone: 'income' },
    'বিনোদন': { icon: 'film', color: '#ff6f86', tone: 'debt' },
    'কেনাকাটা': { icon: 'bag', color: '#ffc857', tone: 'food' },
    'পরিবার': { icon: 'family', color: '#9381ff', tone: 'home' },
    'অন্যান্য': { icon: 'sparkles', color: '#8e9bbb', tone: '' },
  };
  const catIco = (cat) => ico(CAT[cat]?.icon || 'sparkles');
  const GOAL_ICONS = ['target', 'home', 'car', 'plane', 'grad', 'laptop', 'phone', 'ring', 'health', 'shield', 'palm', 'game'];
  const GOAL_OLD_EMOJI = { '🎯': 'target', '🏠': 'home', '🚗': 'car', '✈️': 'plane', '🎓': 'grad', '💻': 'laptop', '📱': 'phone', '💍': 'ring', '🏥': 'health', '🛡️': 'shield', '🌴': 'palm', '🎮': 'game' };
  const goalIcon = (g) => ico(GOAL_OLD_EMOJI[g.icon] || (GOAL_ICONS.includes(g.icon) ? g.icon : 'target'));
  const GOAL_COLORS = ['#b9ff3f', '#4fe7ff', '#9381ff', '#ffc857', '#ff6f86', '#39e3ad'];
  const GROUP_TYPES = ['ক্লাব', 'ক্লাস', 'সংগঠন', 'ব্যবসা', 'চ্যারিটি', 'মাহফিল', 'অন্যান্য'];
  const PAY_METHODS = ['হাতে নগদ', 'বিকাশ', 'নগদ', 'রকেট', 'ব্যাংক', 'অন্যান্য'];
  const BN_WEEKDAYS = ['শনি', 'রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র'];
  const TIPS = [
    'আয়ের ২০% সঞ্চয় — এটাই সোনালি নিয়ম।',
    'ছোট ছোট খরচ লিখে রাখলে বড় ফাঁদ ধরা পড়ে।',
    'লক্ষ্য যত স্পষ্ট, জমানো তত সহজ।',
    'ঋণ শোধের আগে খরচের তালিকা করে নাও।',
    'প্রতি মাসের শুরুতে বাজেট, শেষে হিসাব মিলাও।',
    'জরুরি তহবিলে অন্তত ৩ মাসের খরচ রাখো।',
  ];
  const LEVEL_TITLES = ['নবীন যাত্রী', 'সঞ্চয়ী স্কাউট', 'বাজেট নাইট', 'হিসাব রক্ষক', 'বিনিয়োগ রেঞ্জার', 'টাকার জাদুকর', 'সঞ্চয় সম্রাট', 'ফাইন্যান্স গুরু', 'অর্থনীতির ওস্তাদ', 'ফাইন্যান্স লেজেন্ড'];
  const LEVELS = [
    { lv: 1, title: 'নবীন যাত্রী', perk: 'অ্যাকাউন্ট, XP আর স্ট্রিক ট্র্যাকিং শুরু' },
    { lv: 2, title: 'সঞ্চয়ী স্কাউট', perk: 'প্রতিদিনের খরচ ও সাপ্তাহিক রিপোর্টে অভ্যস্ত হও' },
    { lv: 3, title: 'বাজেট নাইট', perk: 'মাসের চেক-ইন আর মিশন পুরোপুরি ব্যবহার করো' },
    { lv: 4, title: 'হিসাব রক্ষক', perk: 'বছরের হিসাব আর খরচের বিভাজন বিশ্লেষণ করো' },
    { lv: 5, title: 'বিনিয়োগ রেঞ্জার', perk: 'একাধিক লক্ষ্য আর ধার-দেনার পূর্ণ হিসাব রাখো' },
    { lv: 6, title: 'টাকার জাদুকর', perk: 'গ্রুপ কালেকশন ও র‍্যাঙ্কিংয়ে এগিয়ে থাকো' },
    { lv: 7, title: 'সঞ্চয় সম্রাট', perk: 'টানা স্ট্রিক আর সবুজ অ্যাক্টিভিটি ম্যাপে রাজত্ব' },
    { lv: 8, title: 'ফাইন্যান্স গুরু', perk: 'আয়ের ২০%+ নিয়ম ধরে রেখে অভ্যাস গড়ো' },
    { lv: 9, title: 'অর্থনীতির ওস্তাদ', perk: 'সব মিশন সম্পন্ন করে মাস শেষ করো' },
    { lv: 10, title: 'ফাইন্যান্স লেজেন্ড', perk: 'সর্বোচ্চ স্তর — সবার জন্য আদর্শ' },
  ];
  const XP_PER_LEVEL = 250;
  const levelTitle = (lv) => LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, Math.max(0, (Number(lv) || 1) - 1))];

  /* ---------------- app state ---------------- */
  const state = {
    user: null,
    tab: 'dashboard',
    month: thisMonth(),
    year: new Date().getFullYear(),
    expenseCat: 'খাবার',
    expenseFilter: 'সব',
    debtFilter: 'lent',
    savingType: 'deposit',
    announcement: null,
    loadedMonth: '',
    heatView: 'week',
    groups: [],
    group: null,
    groupTab: 'members',
    leaderboard: null,
    pendingJoin: null,
  };

  /* ---------------- API ---------------- */
  async function api(path, { method = 'GET', body } = {}) {
    let res;
    try {
      res = await fetch(path, {
        method,
        credentials: 'same-origin',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (_) {
      throw new Error('নেটওয়ার্কে সমস্যা। ইন্টারনেট দেখে আবার চেষ্টা করো।');
    }
    let data = {};
    try { data = await res.json(); } catch (_) { /* ignore */ }
    if (!res.ok) {
      if (res.status === 401 && state.user && !path.startsWith('/api/admin')) {
        // session expired
        setTimeout(() => location.reload(), 1200);
      }
      throw new Error(data.error || 'কিছু একটা ভুল হয়েছে। আবার চেষ্টা করো।');
    }
    return data;
  }

  /* ---------------- toast ---------------- */
  function toast(msg, type = 'info', ms = 2600) {
    const root = $('#toastRoot');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
  const mark = type === 'success' ? '✓' : type === 'error' ? '!' : '✦';
    el.innerHTML = `<span>${mark}</span><span>${esc(msg)}</span>`;
    root.appendChild(el);
    while (root.children.length > 3) root.removeChild(root.firstElementChild);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 280);
    }, ms);
  }

  /* ---------------- level up ---------------- */
  function showLevelUp(level) {
    const overlay = $('#levelUp');
    $('#levelUpNum').textContent = pl(level);
    $('#levelUpTitle').textContent = levelTitle(level);
    overlay.classList.remove('hidden');
    requestAnimationFrame(() => overlay.classList.add('show'));
    runConfetti($('#confettiCanvas'));
    clearTimeout(showLevelUp._t);
    showLevelUp._t = setTimeout(() => {
      overlay.classList.remove('show');
      setTimeout(() => overlay.classList.add('hidden'), 380);
    }, 2800);
  }

  function runConfetti(canvas) {
    if (reduceMotion) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = ['#b9ff3f', '#4fe7ff', '#9381ff', '#ffc857', '#ff6f86', '#ffffff'];
    const parts = [];
    for (let i = 0; i < 130; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 10;
      parts.push({
        x: w / 2, y: h * 0.46,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 5,
        size: 4 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
        color: colors[i % colors.length], life: 70 + Math.random() * 40, age: 0,
        round: Math.random() < 0.35,
      });
    }
    let raf;
    function tick() {
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      for (const p of parts) {
        p.age++;
        if (p.age > p.life) continue;
        alive = true;
        p.vy += 0.22; p.vx *= 0.992; p.vy *= 0.992;
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2); ctx.fill(); }
        else ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.62);
        ctx.restore();
      }
      if (alive) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
      runConfetti._raf = raf;
    }
    if (runConfetti._raf) cancelAnimationFrame(runConfetti._raf);
    tick();
  }

  function handleAward(award) {
    if (!award) return;
    if (award.xp > 0) toast(`+${bn(award.xp)} XP অর্জিত`, 'success', 2000);
    if (award.leveledUp) {
      setTimeout(() => showLevelUp(award.level), 260);
    }
  }

  /* ---------------- count-up numbers ---------------- */
  function runCountUps(root) {
    if (reduceMotion) return;
    $$('[data-cu]', root).forEach((el) => {
      const to = Number(el.dataset.cu);
      if (!Number.isFinite(to) || to === 0) return;
      const dur = 650;
      const start = performance.now();
      function step(now) {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = fmtMoney(to * eased);
        if (t < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  /* ---------------- modal system ---------------- */
  let modalCloser = null;
  function closeModal() {
    const root = $('#modalRoot');
    root.innerHTML = '';
    document.removeEventListener('keydown', modalKeydown);
    if (modalCloser) { modalCloser(); modalCloser = null; }
  }
  function modalKeydown(e) { if (e.key === 'Escape') closeModal(); }

  function openModal({ title, body, submitLabel = 'সেভ করো', onSubmit, hideSubmit = false, danger = false }) {
    closeModal();
    const root = $('#modalRoot');
    root.innerHTML = `
      <div class="modal-backdrop" data-modal-backdrop>
        <form class="modal" id="modalForm" novalidate>
          <div class="modal-head">
            <h3>${esc(title)}</h3>
            <button type="button" class="modal-x" data-modal-close aria-label="বন্ধ করো">✕</button>
          </div>
          <div class="modal-body">${body}</div>
          <p class="form-error" id="modalError" role="alert"></p>
          ${hideSubmit ? '' : `<div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-modal-close>বাতিল</button>
            <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="modalSubmit">${esc(submitLabel)}</button>
          </div>`}
        </form>
      </div>`;
    const form = $('#modalForm');
    root.querySelectorAll('[data-modal-close]').forEach((b) => b.addEventListener('click', closeModal));
    root.querySelector('[data-modal-backdrop]').addEventListener('mousedown', (e) => { if (e.target === e.currentTarget) closeModal(); });
    document.addEventListener('keydown', modalKeydown);
    setTimeout(() => {
      const first = form.querySelector('input:not([type=hidden]):not([disabled]), select, textarea');
      if (first && window.matchMedia('(min-width: 561px)').matches) first.focus({ preventScroll: true });
    }, 60);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!onSubmit) return closeModal();
      const btn = $('#modalSubmit');
      const err = $('#modalError');
      err.textContent = '';
      if (btn) { btn.disabled = true; btn.dataset.label = btn.innerHTML; btn.innerHTML = 'একটু অপেক্ষা…'; }
      try {
        const keepOpen = await onSubmit(form);
        if (keepOpen !== true) closeModal();
      } catch (ex) {
        err.textContent = ex.message || 'কিছু একটা ভুল হয়েছে।';
      } finally {
        if (btn) { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
      }
    });
    modalCloser = null;
    return form;
  }

  function openConfirm({ title, text, label = 'হ্যাঁ, নিশ্চিত', onYes }) {
    openModal({
      title, hideSubmit: true,
      body: `<p class="lead">${esc(text)}</p>
        <div class="modal-actions" style="margin-top:4px">
          <button type="button" class="btn btn-ghost" data-modal-close>থাক</button>
          <button type="button" class="btn btn-danger" id="confirmYes" style="flex:1;padding:11px 18px;font-size:15px">${esc(label)}</button>
        </div>`,
    });
    $('#confirmYes').addEventListener('click', async () => {
      const b = $('#confirmYes');
      b.disabled = true; b.textContent = 'একটু অপেক্ষা…';
      try { await onYes(); closeModal(); }
      catch (ex) { b.disabled = false; b.textContent = label; $('#modalError').textContent = ex.message; }
    });
  }

  /* ---------------- auth view ---------------- */
  function switchAuthTab(name) {
    $$('.auth-tab').forEach((t) => t.classList.toggle('active', t.dataset.authTab === name));
    $('#authTabPill').classList.toggle('right', name === 'register');
    $('#loginForm').classList.toggle('hidden', name !== 'login');
    $('#registerForm').classList.toggle('hidden', name !== 'register');
  }

  function showAuth() {
    $('#bootSplash').classList.add('done');
    $('#authView').classList.remove('hidden');
    $('#appView').classList.add('hidden');
  }

  function bindAuth() {
    $$('.auth-tab').forEach((t) => t.addEventListener('click', () => switchAuthTab(t.dataset.authTab)));

    const loginForm = $('#loginForm');
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#loginError');
      err.textContent = '';
      const email = loginForm.email.value.trim();
      const password = loginForm.password.value;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'সঠিক ইমেইল লেখো।'; return; }
      if (!password) { err.textContent = 'পাসওয়ার্ড লেখো।'; return; }
      const btn = $('#loginBtn');
      btn.disabled = true; btn.textContent = 'ঢুকছি…';
      try {
        const res = await api('/api/auth/login', { method: 'POST', body: { email, password } });
        state.user = res.user;
        enterApp(true);
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false; btn.innerHTML = 'কোয়েস্টে ঢুকো <span aria-hidden="true">→</span>';
      }
    });

    const regForm = $('#registerForm');
    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#registerError');
      err.textContent = '';
      const name = regForm.name.value.trim();
      const email = regForm.email.value.trim();
      const password = regForm.password.value;
      if (name.length < 2) { err.textContent = 'তোমার নাম লেখো (কমপক্ষে ২ অক্ষর)।'; return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'সঠিক ইমেইল লেখো।'; return; }
      if (password.length < 6) { err.textContent = 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'; return; }
      const btn = $('#registerBtn');
      btn.disabled = true; btn.textContent = 'অ্যাকাউন্ট বানাচ্ছি…';
      try {
        const res = await api('/api/auth/register', { method: 'POST', body: { name, email, password } });
        state.user = res.user;
        enterApp(true);
        setTimeout(() => handleAward(res.award), 600);
        toast('স্বাগতম! প্রথম মিশন: এই মাসের আয় যোগ করো।', 'success', 4200);
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false; btn.textContent = 'অ্যাকাউন্ট খুলো ✨';
      }
    });
  }

  async function logout() {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch (_) { /* ignore */ }
    state.user = null;
    location.reload();
  }

  /* ---------------- shell / navigation ---------------- */
  function enterApp(fresh = false) {
    $('#bootSplash').classList.add('done');
    $('#authView').classList.add('hidden');
    $('#appView').classList.remove('hidden');
    if (fresh) {
      state.month = thisMonth();
      state.year = new Date().getFullYear();
    }
    state.loadedMonth = '';
    renderAll();
    if (window.FQ && window.FQ.enterHooks) window.FQ.enterHooks.forEach((fn) => { try { fn(fresh); } catch (e) { console.error(e); } });
    applyTabUI(state.tab);
    window.scrollTo({ top: 0 });
  }

  function applyTabUI(tab) {
    $$('.tab-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === tab));
    $$('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  }

  function setTab(tab) {
    if (!['dashboard', 'expenses', 'goals', 'debts', 'groups', 'rank', 'year'].includes(tab)) return;
    state.tab = tab;
    saveNav();
    applyTabUI(tab);
    renderAll();
    if (window.FQ && window.FQ.tabHooks && window.FQ.tabHooks[tab]) window.FQ.tabHooks[tab].forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  function setMonth(month) {
    if (!/^\d{4}-\d{2}$/.test(month || '')) return;
    state.month = month;
    saveNav();
    renderAll();
  }

  /* ---------------- mascot ---------------- */
  function mascotSVG() {
    return `<svg class="mascot-svg" viewBox="0 0 140 150" role="img" aria-label="ফিনি — তোমার মানি বাডি">
      <defs>
        <linearGradient id="mg1" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d6ff70"/><stop offset=".55" stop-color="#7df0c0"/><stop offset="1" stop-color="#4fe7ff"/></linearGradient>
        <linearGradient id="mg2" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#131f3d"/><stop offset="1" stop-color="#0a1226"/></linearGradient>
      </defs>
      <ellipse cx="70" cy="140" rx="38" ry="6" fill="rgba(0,0,0,.35)"/>
      <path class="m-antenna" d="M70 20V34" stroke="#b9ff3f" stroke-width="3" stroke-linecap="round"/>
      <circle cx="70" cy="15" r="6" fill="#b9ff3f"/>
      <rect x="26" y="33" width="88" height="88" rx="30" fill="url(#mg2)" stroke="url(#mg1)" stroke-width="3.5"/>
      <path d="M70 41 97 70 70 99 43 70Z" fill="none" stroke="rgba(185,255,63,.25)" stroke-width="1.5"/>
      <ellipse cx="70" cy="86" rx="27" ry="19" fill="rgba(185,255,63,.1)"/>
      <rect class="m-eye" x="47" y="59" width="19" height="21" rx="9" fill="url(#mg1)"/>
      <rect class="m-eye" x="74" y="59" width="19" height="21" rx="9" fill="url(#mg1)"/>
      <circle cx="57" cy="66" r="3.2" fill="#07110a"/><circle cx="84" cy="66" r="3.2" fill="#07110a"/>
      <circle cx="51" cy="63" r="1.6" fill="#fff"/><circle cx="78" cy="63" r="1.6" fill="#fff"/>
      <path d="M59 91q11 9 22 0" fill="none" stroke="#b9ff3f" stroke-width="3" stroke-linecap="round"/>
      <circle cx="41" cy="82" r="4.5" fill="rgba(79,231,255,.4)"/><circle cx="99" cy="82" r="4.5" fill="rgba(79,231,255,.4)"/>
      <path d="M40 121h16v9a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6Z" fill="#0d1730" stroke="rgba(160,200,255,.3)" stroke-width="2"/>
      <path d="M84 121h16v9a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6Z" fill="#0d1730" stroke="rgba(160,200,255,.3)" stroke-width="2"/>
    </svg>`;
  }

  /* ================================================================
     AGGREGATES
     ================================================================ */
  const sum = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
  const u = () => state.user;
  const incomeEntries = (m) => u().incomes.filter((x) => x.month === m);
  const incomeOf = (m) => round2(incomeEntries(m).reduce((s, x) => s + (Number(x.amount) || 0), 0));
  const incomeEntry = (m) => u().incomes.find((x) => x.month === m) || null;
  const NAV_KEY = 'fq_nav_v1';
  function saveNav() {
    try { localStorage.setItem(NAV_KEY, JSON.stringify({ tab: state.tab, month: state.month, year: state.year })); } catch (_) { /* ignore */ }
  }
  function loadNav() {
    try {
      const saved = JSON.parse(localStorage.getItem(NAV_KEY) || 'null');
      if (!saved) return;
      if (['dashboard', 'expenses', 'goals', 'debts', 'groups', 'rank', 'year'].includes(saved.tab)) state.tab = saved.tab;
      if (/^\d{4}-\d{2}$/.test(saved.month || '')) state.month = saved.month;
      if (Number.isFinite(Number(saved.year))) state.year = Number(saved.year);
    } catch (_) { /* ignore */ }
  }
  const expensesOf = (m) => u().expenses.filter((e) => e.month === m);
  const savingsOf = (m) => u().savings.filter((s) => s.month === m);
  const netOf = (list) => round2(sum(list, (s) => (s.type === 'withdraw' ? -s.amount : s.amount)));
  const savingBalance = () => netOf(u().savings);
  const goalTotalTarget = () => sum(u().goals, (g) => g.target);
  const goalTotalSaved = () => sum(u().goals, (g) => g.saved);
  const debtRemaining = (d) => Math.max(0, round2(d.amount - (d.paid || 0)));
  const debtsOf = (type) => u().debts.filter((d) => d.type === type);
  const debtRemainSum = (type) => round2(debtsOf(type).reduce((s, d) => s + debtRemaining(d), 0));
  const activeDebtCount = () => u().debts.filter((d) => debtRemaining(d) > 0).length;

  /* ================================================================
     MUTATION WRAPPER
     ================================================================ */
  async function mutate(path, { method = 'POST', body, btn, success, errorPrefix } = {}) {
    if (btn) btn.disabled = true;
    try {
      const res = await api(path, { method, body });
      if (res.data) state.user = res.data;
      if (res.award) handleAward(res.award);
      if (success) toast(success, 'success', 2200);
      renderAll();
      if (window.FQ && window.FQ.mutateHooks) window.FQ.mutateHooks.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
      return res;
    } catch (ex) {
      toast((errorPrefix ? errorPrefix + ' ' : '') + ex.message, 'error', 3200);
      return null;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ================================================================
     TOPBAR
     ================================================================ */
  function renderTopbar() {
    const user = u();
    $('#streakChip').innerHTML = `🔥 <b>${pl(user.streak?.count || 0)}</b>`;
    const avaInner = window.__fqAvatarInner ? window.__fqAvatarInner(user) : esc((user.name || 'F').trim().charAt(0).toUpperCase());
    const avaEl = $('#avatarInitial');
    if (avaEl) avaEl.innerHTML = avaInner;
    const avaBtn = $('#profileBtn');
    if (avaBtn) {
      const has = !!(user.avatar);
      avaBtn.classList.toggle('has-custom', has);
      avaBtn.classList.toggle('has-emj', has && String(user.avatar).startsWith('emj:'));
      avaBtn.title = 'প্রোফাইল — ' + (user.name || '');
    }
    $('#monthPicker').value = state.month;
    const yearSel = $('#yearPicker');
    const years = new Set([thisYear(), state.year]);
    for (let y = thisYear() - 3; y <= thisYear() + 2; y++) years.add(y);
    u().incomes.forEach((i) => years.add(Number(i.month.slice(0, 4))));
    u().goals.forEach((g) => { if (g.deadline) years.add(Number(g.deadline.slice(0, 4))); });
    const sorted = Array.from(years).filter((n) => Number.isFinite(n)).sort((a, b) => b - a);
    yearSel.innerHTML = sorted.map((y) => `<option value="${y}" ${y === state.year ? 'selected' : ''}>${bn(y)}</option>`).join('');
  }

  function renderAnnouncement() {
    const box = $('#announceBar');
    const a = state.announcement;
    box.innerHTML = a && a.text
      ? `<div class="announce"><svg viewBox="0 0 24 24" class="ico"><path d="M4 10v4a1 1 0 0 0 1 1h3l5 4V5L8 9H5a1 1 0 0 0-1 1Zm12.5-2.5a6 6 0 0 1 0 9"/></svg><span>${esc(a.text)}</span></div>`
      : '';
  }

  /* ================================================================
     DASHBOARD
     ================================================================ */
  /* Greeting follows Bangladesh (Asia/Dhaka) time, all day parts */
  function greetingPeriod(h) {
    const hr = ((Number(h) % 24) + 24) % 24;
    if (hr >= 4 && hr < 6) return 'শুভ ভোর';
    if (hr >= 6 && hr < 12) return 'শুভ সকাল';
    if (hr >= 12 && hr < 16) return 'শুভ দুপুর';
    if (hr >= 16 && hr < 18) return 'শুভ বিকাল';
    if (hr >= 18 && hr < 20) return 'শুভ সন্ধ্যা';
    if (hr >= 20 && hr < 24) return 'শুভ রাত';
    return 'শুভ গভীর রাত';
  }
  function greetingText() {
    const part = greetingPeriod(dhakaHour());
    const first = (u().name || '').trim().split(/\s+/)[0] || 'বন্ধু';
    return `${part}, ${first}!`;
  }
  function refreshGreeting() {
    if (!state.user) return;
    const g = $('#greeting');
    if (g) g.textContent = greetingText();
    const d = $('#dashDate');
    if (d) {
      try { d.textContent = new Intl.DateTimeFormat(isEN() ? 'en-GB' : 'bn-BD', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: DHAKA_TZ }).format(new Date()); } catch (_) { /* ignore */ }
    }
  }

  function monthStats(m) {
    const income = incomeOf(m);
    const expList = expensesOf(m);
    const expense = round2(sum(expList, (e) => e.amount));
    const savList = savingsOf(m);
    const netSaving = netOf(savList);
    const remaining = round2(income - expense - netSaving);
    const deposits = round2(sum(savList.filter((s) => s.type === 'deposit'), (s) => s.amount));
    return { income, expense, netSaving, remaining, deposits, expList, savList };
  }

  function missionsFor(m) {
    const ms = monthStats(m);
    const goalDeposits = round2(sum(ms.savList.filter((s) => s.goalId && s.type === 'deposit'), (s) => s.amount));
    // 1. Save at least 10% of income (or 500 if no income yet)
    const saveTarget = ms.income > 0 ? Math.max(100, Math.round(ms.income * 0.1)) : 500;
    const saveP = ms.deposits / saveTarget;
    // 2. Keep expenses under 70% of income
    const expenseP = ms.income > 0 ? Math.max(0, Math.min(1, 1 - ms.expense / (ms.income * 0.7))) : 0;
    // 3. Put money into a goal
    const goalP = goalDeposits > 0 ? 1 : 0;
    // 4. No pending debts
    const pending = activeDebtCount();
    const clearedCount = u().debts.filter((d) => debtRemaining(d) <= 0).length;
    const debtP = pending === 0 ? 1 : Math.max(0, 1 - pending / Math.max(1, u().debts.length));
    return [
      { icon: '🌱', title: 'সঞ্চয়ের বীজ', desc: `এই মাসে ${fmtMoney(saveTarget)} জমাও`, p: Math.min(1, saveP), done: saveP >= 1, xp: 30, tab: 'goals' },
      { icon: '🛡️', title: 'খরচের লাগাম', desc: ms.income > 0 ? 'আয়ের ৭০%-এর নিচে খরচ রাখো' : 'আগে এই মাসের আয় যোগ করো', p: ms.income > 0 ? expenseP : 0, done: ms.income > 0 && ms.expense <= ms.income * 0.7, xp: 25, tab: 'expenses' },
      { icon: '🎯', title: 'লক্ষ্যে প্রথম ধাপ', desc: 'এই মাসে কোনো লক্ষ্যে টাকা জমাও', p: goalP, done: goalP >= 1, xp: 20, tab: 'goals' },
      { icon: '🕊️', title: 'ঋণমুক্তির পথ', desc: pending === 0 ? (clearedCount ? 'সব ধার শোধ — দুর্দান্ত!' : 'কোনো বকেয়া ধার নেই') : `${pl(pending)}টি ধার এখনো বকেয়া`, p: debtP, done: pending === 0, xp: 40, tab: 'debts' },
    ];
  }

  function renderDashboard() {
    const user = u();
    const m = state.month;
    const ms = monthStats(m);
    const lv = Math.floor((user.xp || 0) / XP_PER_LEVEL) + 1;
    const progress = (user.xp || 0) % XP_PER_LEVEL;
    const xpToNext = XP_PER_LEVEL - progress;
    const missions = missionsFor(m);
    const doneCount = missions.filter((x) => x.done).length;

    refreshGreeting();

    $('#dashHero').innerHTML = `
      <div class="hero-card">
        <div class="hero-mascot">
          <span class="mascot-glow"></span>
          <span class="mascot-orbit"></span>
          <span class="mascot-orbit two"></span>
          ${mascotSVG()}
        </div>
        <div class="hero-info">
          <div class="hero-kicker">
            <span class="pill lime">লেভেল ${pl(lv)}</span>
            <span class="chip chip-streak">🔥 ${pl(user.streak?.count || 1)} দিনের স্ট্রিক</span>
          </div>
          <div class="hero-name">${esc(user.name)}
            <small>তুমি এখন <b>${esc(levelTitle(lv))}</b> · মোট ${bn(user.xp || 0)} XP</small>
          </div>
          <div class="xp-row"><span>পরের লেভেল পর্যন্ত</span><b>${pl(xpToNext)} XP বাকি</b></div>
          <div class="xp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${XP_PER_LEVEL}" aria-valuenow="${progress}"><div class="xp-fill" style="width:${Math.max(2, Math.round((progress / XP_PER_LEVEL) * 100))}%"></div></div>
          <div class="hero-chips">
            <span class="chip chip-lime">🎯 মিশন <b>${pl(doneCount)}/${pl(missions.length)}</b></span>
            <span class="chip">📅 ${esc(monthLabel(m))}</span>
            <button type="button" class="chip chip-btn" data-action="open-levels">${ico('trophy')} লেভেল গাইড</button>
          </div>
        </div>
      </div>`;

    const cards = [
      { label: 'এ মাসের আয়', value: ms.income, icon: 'coins', tone: 'mint', tab: 'expenses', goto: 'আয় ও খরচ পাতায় যাও', meta: incomeEntries(m).length ? `${pl(incomeEntries(m).length)}টি উৎস থেকে` : esc(monthLabel(m)) },
      { label: 'এ মাসের খরচ', value: ms.expense, icon: 'receipt', tone: 'coral', tab: 'expenses', goto: 'আয় ও খরচ পাতায় যাও', meta: ms.income > 0 ? `আয়ের ${pl(Math.round((ms.expense / ms.income) * 100))}%` : `${pl(ms.expList.length)}টি খরচ` },
      { label: 'হাতে আছে', value: Math.max(0, ms.remaining), icon: 'wallet', tone: 'lime', tab: 'expenses', goto: 'আয় ও খরচ পাতায় যাও', meta: ms.remaining < 0 ? 'খরচ আয় ছাড়িয়ে গেছে!' : 'আয় − খরচ − সঞ্চয়' },
      { label: 'মোট সঞ্চয়', value: savingBalance(), icon: 'piggy', tone: 'cyan', tab: 'goals', goto: 'সঞ্চয় ও লক্ষ্য পাতায় যাও', meta: `এ মাসে ${fmtMoney(ms.deposits)} জমা` },
      { label: 'পাবে', value: debtRemainSum('lent'), icon: 'handshake', tone: 'violet', tab: 'debts', goto: 'ধার-দেনা পাতায় যাও', meta: `${pl(debtsOf('lent').length)}টি ধারের হিসাব` },
      { label: 'দিতে হবে', value: debtRemainSum('borrowed'), icon: 'pin', tone: 'amber', tab: 'debts', goto: 'ধার-দেনা পাতায় যাও', meta: `${pl(debtsOf('borrowed').length)}টি ধারের হিসাব` },
    ];
    $('#dashStats').innerHTML = cards.map((c, i) => `
      <button type="button" class="stat-card tone-${c.tone}" data-tab="${c.tab}" title="${c.goto}" style="animation-delay:${i * 45}ms">
        <div class="stat-top"><span class="stat-ico">${ico(c.icon)}</span><span class="stat-label">${c.label}</span></div>
        <div class="stat-value" data-cu="${c.value}">${fmtMoney(c.value)}</div>
        <div class="stat-meta">${c.meta}</div>
        <span class="stat-go" aria-hidden="true">${ico('arrow')}</span>
      </button>`).join('');

    // month story
    const maxVal = Math.max(ms.income, ms.expense, Math.max(0, ms.netSaving), 1);
    const pct = (v) => Math.round((Math.max(0, v) / maxVal) * 100);
    const outcomeText = ms.income === 0 && ms.expense === 0
      ? 'এই মাসের হিসাব শুরু করতে আগে আয় আর খরচ যোগ করো।'
      : ms.remaining >= 0 ? `ভালো খবর! ${esc(monthLabel(m))}-এ এখনো ${fmtMoney(ms.remaining)} হাতে আছে।` : `সাবধান! খরচ আয়ের চেয়ে ${fmtMoney(Math.abs(ms.remaining))} বেশি হয়ে গেছে।`;
    $('#monthStory').innerHTML = `
      <div class="card-head">
        <h3><span class="dot lime"></span> এ মাসের গল্প</h3>
        <span class="pill cyan">${esc(monthLabel(m))}</span>
      </div>
      <div class="story-rows">
        <div class="story-row">
          <div class="story-top"><span>আয়</span><b>${fmtMoney(ms.income)}</b></div>
          <div class="bar"><div class="bar-fill lime" style="width:${pct(ms.income)}%"></div></div>
        </div>
        <div class="story-row">
          <div class="story-top"><span>খরচ</span><b>${fmtMoney(ms.expense)}</b></div>
          <div class="bar"><div class="bar-fill coral" style="width:${pct(ms.expense)}%"></div></div>
        </div>
        <div class="story-row">
          <div class="story-top"><span>নেট সঞ্চয়</span><b>${fmtMoney(ms.netSaving)}</b></div>
          <div class="bar"><div class="bar-fill cyan" style="width:${pct(ms.netSaving)}"></div></div>
        </div>
      </div>
      <div class="story-foot">
        <div class="remain ${ms.remaining < 0 ? 'neg' : ''}"><span>${outcomeText}</span><b>${fmtMoney(ms.remaining)} বাকি</b></div>
        <button type="button" class="btn btn-ghost" data-tab="expenses">হিসাব দেখো →</button>
      </div>`;

    // missions
    $('#missionsCard').innerHTML = `
      <div class="card-head">
        <h3><span class="dot violet"></span> এ মাসের মিশন</h3>
        <span class="pill ${doneCount === missions.length ? 'lime' : ''}">${pl(doneCount)}/${pl(missions.length)} সম্পন্ন</span>
      </div>
      ${missions.map((x) => `
        <button type="button" class="mission ${x.done ? 'done' : ''}" data-tab="${x.tab || 'goals'}">
          <span class="mission-ico">${x.done ? '✓' : x.icon}</span>
          <div class="mission-body">
            <b>${x.title}</b>
            <small>${x.desc}</small>
            ${!x.done && x.p > 0 ? `<div class="mini-bar"><i style="width:${Math.round(x.p * 100)}%"></i></div>` : ''}
          </div>
          <span class="mission-xp">${x.done ? 'সম্পন্ন' : '+' + pl(x.xp) + ' XP'}</span>
          <span class="mission-go" aria-hidden="true">${ico('arrow')}</span>
        </button>`).join('')}`;

    // recent transactions
    const tx = [];
    ms.expList.forEach((e) => tx.push({ at: e.createdAt || e.date, icon: CAT[e.category]?.icon || 'sparkles', tone: CAT[e.category]?.tone || '', title: e.note || e.category, sub: `${e.category} · ${dateLabel(e.date)}`, amt: -e.amount, cls: 'minus' }));
    u().savings.forEach((s) => {
      const goal = s.goalId ? u().goals.find((g) => g.id === s.goalId) : null;
      tx.push({ at: s.createdAt, icon: s.type === 'deposit' ? 'piggy' : 'send', tone: 'save', title: s.note || (goal ? goal.title : 'সাধারণ সঞ্চয়'), sub: `${s.type === 'deposit' ? 'সঞ্চয়ে জমা' : 'সঞ্চয় থেকে তোলা'} · ${dateLabel(tsToDhakaDate(s.createdAt)) || monthLabel(s.month)}`, amt: s.type === 'deposit' ? -s.amount : s.amount, cls: s.type === 'deposit' ? 'neutral' : 'plus' });
    });
    u().incomes.forEach((i) => tx.push({ at: i.createdAt, icon: 'coins', tone: 'income', title: i.source || i.note || 'আয়', sub: `${i.method ? esc(i.method) + ' · ' : ''}${dateLabel(i.date || (i.month + '-01')) || monthLabel(i.month)}`, amt: i.amount, cls: 'plus' }));
    tx.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    const recent = tx.slice(0, 6);
    $('#recentCard').innerHTML = `
      <div class="card-head">
        <h3><span class="dot cyan"></span> সাম্প্রতিক লেনদেন</h3>
        <button type="button" class="link-btn" data-tab="expenses">সব দেখো</button>
      </div>
      ${recent.length ? `<div class="tx-list">${recent.map((t) => `
        <div class="tx-row">
          <span class="tx-ico tone-${t.tone}">${ico(t.icon)}</span>
          <div class="tx-main"><b>${esc(t.title)}</b><small>${esc(t.sub)}</small></div>
          <span class="tx-amt ${t.cls}">${t.amt < 0 ? '−' : '+'}${fmtMoney(Math.abs(t.amt))}</span>
        </div>`).join('')}</div>`
        : `<div class="empty"><span class="empty-ico">${ico('receipt')}</span><b>এখনো কোনো লেনদেন নেই</b><small>প্রথম খরচ যোগ করলেই এখানে দেখা যাবে।</small><button type="button" class="btn btn-soft" data-tab="expenses">খরচ যোগ করো</button></div>`}`;

    // goals preview
    const goals = u().goals.slice().sort((a, b) => (b.saved / Math.max(1, b.target)) - (a.saved / Math.max(1, a.target))).slice(0, 3);
    $('#goalsPreview').innerHTML = `
      <div class="card-head">
        <h3><span class="dot amber"></span> স্বপ্নের মানচিত্র</h3>
        <button type="button" class="link-btn" data-tab="goals">সব দেখো</button>
      </div>
      ${goals.length ? `<div class="mini-goals">${goals.map((g) => {
        const p = Math.min(100, Math.round((g.saved / Math.max(1, g.target)) * 100));
        return `<div class="mini-goal">
          <span class="goal-emoji" style="border-color:${esc(g.color)}55;background:${esc(g.color)}18"><span class="goal-svg">${goalIcon(g)}</span></span>
          <div class="mini-goal-info"><b>${esc(g.title)}</b><small>${fmtMoney(g.saved)} / ${fmtMoney(g.target)}</small><div class="mini-bar"><i style="width:${p}%;background:linear-gradient(90deg,${esc(g.color)},#4fe7ff)"></i></div></div>
          <span class="pct">${pl(p)}%</span>
        </div>`;
      }).join('')}</div>`
        : `<div class="empty"><span class="empty-ico">${ico('target')}</span><b>প্রথম স্বপ্নের লক্ষ্য বসাও</b><small>নতুন ফোন, ঘুরতে যাওয়া বা জরুরি তহবিল — যেকোনো কিছু।</small><button type="button" class="btn btn-soft" data-action="open-goal-form">＋ নতুন লক্ষ্য</button></div>`}`;

    runCountUps($('#dashStats'));
  }

  /* ================================================================
     EXPENSES & INCOME
     ================================================================ */
  let lastFormMonth = null;
  function syncMonthForm() {
    if (lastFormMonth === state.month) return;
    lastFormMonth = state.month;
    state.expenseFilter = 'সব';
    const d = state.month === thisMonth() ? dateISO() : state.month + '-01';
    if ($('#expenseDate')) $('#expenseDate').value = d;
    if ($('#incomeDate')) $('#incomeDate').value = d;
  }

  function renderExpenses() {
    syncMonthForm();
    const m = state.month;
    const ms = monthStats(m);
    $('#expMonthLabel').textContent = `${monthLabel(m)} · মোট খরচ ${fmtMoney(ms.expense)} · আয় ${fmtMoney(ms.income)}`;

    const incs = incomeEntries(m).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    $('#incomeXpTag').textContent = incs.length ? '+৪ XP / নতুন' : '+10 XP';
    $('#incomeListCard').innerHTML = `
      <div class="card-head" style="flex-wrap:wrap">
        <h3><span class="dot mint"></span> ${esc(monthLabel(m))}-এর আয়ের উৎস</h3>
        <span class="pill lime">মোট ${fmtMoney(ms.income)} · ${pl(incs.length)}টি</span>
      </div>
      ${incs.length ? `<div class="tx-list">${incs.map((i) => `
        <div class="tx-row income-row">
          <span class="tx-ico tone-income">${ico('coins')}</span>
          <div class="tx-main">
            <b>${esc(i.source || i.note || 'আয়')}</b>
            <small>${esc(dateLabel(i.date || (i.month + '-01')))}${i.method ? ' · ' + esc(i.method) : ''}${i.note ? ' · ' + esc(i.note) : ''}</small>
          </div>
          <span class="tx-amt plus">+${fmtMoney(i.amount)}</span>
          <button type="button" class="icon-btn danger" data-action="del-income" data-id="${i.id}" aria-label="আয়ের এন্ট্রি মুছে ফেলো" title="মুছে ফেলো">${ico('trash')}</button>
        </div>`).join('')}</div>`
        : `<div class="empty"><span class="empty-ico">${ico('coins')}</span><b>${esc(monthLabel(m))}-এ এখনো কোনো আয় যোগ হয়নি</b><small>টাকা যেদিন পাবে সেদিনই উপরের ফর্মে উৎসসহ যোগ করো — মাসের মোট আয় নিজে থেকেই যোগ হবে।</small></div>`}`;

    $('#catChips').innerHTML = CATEGORIES.map((c) => `<button type="button" class="cat-chip ${state.expenseCat === c ? 'active' : ''}" data-cat="${esc(c)}" role="radio" aria-checked="${state.expenseCat === c}">${ico(CAT[c].icon)}<span>${esc(c)}</span></button>`).join('');

    const all = ms.expList.slice().sort((a, b) => (String(b.date) + String(b.createdAt)).localeCompare(String(a.date) + String(a.createdAt)));
    const present = Array.from(new Set(all.map((e) => e.category)));
    if (state.expenseFilter !== 'সব' && !present.includes(state.expenseFilter)) state.expenseFilter = 'সব';
    const filtered = state.expenseFilter === 'সব' ? all : all.filter((e) => e.category === state.expenseFilter);

    $('#expenseListCard').innerHTML = `
      <div class="card-head">
        <h3><span class="dot coral"></span> ${esc(monthLabel(m))}-এর খরচ</h3>
        <span class="pill coral">${fmtMoney(ms.expense)}</span>
      </div>
      ${all.length ? `
        <div class="filter-chips">
          <button type="button" class="fchip ${state.expenseFilter === 'সব' ? 'active' : ''}" data-exp-filter="সব">সব (${pl(all.length)})</button>
          ${present.map((c) => `<button type="button" class="fchip ${state.expenseFilter === c ? 'active' : ''}" data-exp-filter="${esc(c)}">${ico(CAT[c]?.icon || 'sparkles')} ${esc(c)}</button>`).join('')}
        </div>
        <div class="tx-list">${filtered.map((e) => `
          <div class="tx-row">
            <span class="tx-ico tone-${CAT[e.category]?.tone || ''}">${ico(CAT[e.category]?.icon || 'sparkles')}</span>
            <div class="tx-main"><b>${esc(e.note || e.category)}</b><small>${esc(e.category)} · ${esc(dateLabel(e.date))}</small></div>
            <span class="tx-amt minus">−${fmtMoney(e.amount)}</span>
            <button type="button" class="icon-btn danger" data-action="del-expense" data-id="${e.id}" aria-label="খরচ মুছে ফেলো" title="মুছে ফেলো">
              <svg viewBox="0 0 24 24" class="ico" style="width:17px;height:17px"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12M10 11v6M14 11v6"/></svg>
            </button>
          </div>`).join('')}</div>`
        : `<div class="empty"><span class="empty-ico">${ico('receipt')}</span><b>${esc(monthLabel(m))}-এ এখনো কোনো খরচ নেই</b><small>উপরের ফর্ম দিয়ে প্রথম খরচ যোগ করো। প্রতিটি এন্ট্রিতে পাবে +৫ XP।</small></div>`}`;
  }

  function bindForms() {
    // income (each entry = one time money came in)
    $('#incomeForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const amountRaw = $('#incomeAmount').value.trim();
      const amount = Number(amountRaw);
      if (amountRaw === '' || !Number.isFinite(amount) || amount <= 0) { toast('সঠিক আয়ের পরিমাণ লেখো।', 'error'); $('#incomeAmount').focus(); return; }
      const source = $('#incomeSource').value.trim();
      if (source.length < 2) { toast('টাকা কোথা থেকে বা কার কাছ থেকে এলো, লেখো।', 'error'); $('#incomeSource').focus(); return; }
      const date = $('#incomeDate').value || (state.month === thisMonth() ? dateISO() : state.month + '-01');
      const btn = e.submitter || $('#incomeForm button[type=submit]');
      const res = await mutate('/api/income', { body: { date, month: date.slice(0, 7), amount, source, method: $('#incomeMethod').value, note: $('#incomeNote').value.trim() }, btn, success: 'আয় যোগ হয়েছে!' });
      if (res) {
        if (date.slice(0, 7) !== state.month) { state.month = date.slice(0, 7); saveNav(); renderAll(); }
        $('#incomeAmount').value = ''; $('#incomeNote').value = ''; $('#incomeSource').value = '';
        $('#incomeAmount').focus();
      }
    });

    // expense
    $('#expenseForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const amountRaw = $('#expenseAmount').value.trim();
      const amount = Number(amountRaw);
      if (amountRaw === '' || !Number.isFinite(amount) || amount <= 0) { toast('সঠিক খরচের পরিমাণ লেখো।', 'error'); $('#expenseAmount').focus(); return; }
      const date = $('#expenseDate').value || (state.month === thisMonth() ? dateISO() : state.month + '-01');
      const btn = e.submitter || $('#expenseForm button[type=submit]');
      const res = await mutate('/api/expense', { body: { month: date.slice(0, 7) === state.month ? state.month : state.month, amount, category: state.expenseCat, date, note: $('#expenseNote').value.trim() }, btn, success: 'খরচ যোগ হয়েছে! +৫ XP' });
      if (res) {
        $('#expenseAmount').value = ''; $('#expenseNote').value = '';
        $('#expenseAmount').focus();
      }
    });

    // saving
    $('#savingForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const amountRaw = $('#savingAmount').value.trim();
      const amount = Number(amountRaw);
      if (amountRaw === '' || !Number.isFinite(amount) || amount <= 0) { toast('সঠিক পরিমাণ লেখো।', 'error'); $('#savingAmount').focus(); return; }
      const btn = e.submitter || $('#savingForm button[type=submit]');
      const res = await mutate('/api/saving', { body: { month: state.month, amount, type: state.savingType, note: $('#savingNote').value.trim(), goalId: null }, btn, success: state.savingType === 'deposit' ? 'সঞ্চয়ে জমা হয়েছে!' : 'সঞ্চয় থেকে তোলা হয়েছে!' });
      if (res) { $('#savingAmount').value = ''; $('#savingNote').value = ''; }
    });

    // debt
    $('#debtForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const person = $('#debtPerson').value.trim();
      const amount = Number($('#debtAmount').value.trim());
      if (person.length < 1) { toast('কার সাথে লেনদেন, নাম লেখো।', 'error'); $('#debtPerson').focus(); return; }
      if (!Number.isFinite(amount) || amount <= 0) { toast('সঠিক টাকার পরিমাণ লেখো।', 'error'); $('#debtAmount').focus(); return; }
      const body = { type: state.debtFilter, person, amount, dueDate: $('#debtDue').value || '', note: $('#debtNote').value.trim() };
      const btn = e.submitter || $('#debtForm button[type=submit]');
      const res = await mutate('/api/debt', { body, btn, success: 'ধার-দেনার এন্ট্রি সেভ হয়েছে! +১০ XP' });
      if (res) { $('#debtPerson').value = ''; $('#debtAmount').value = ''; $('#debtDue').value = ''; $('#debtNote').value = ''; }
    });

    // segmented controls
    $('[data-saving-type]') && $$('[data-saving-type]').forEach((b, _, all) => b.addEventListener('click', () => {
      state.savingType = b.dataset.savingType;
      $('#savingType').value = state.savingType;
      all.forEach((x) => x.classList.toggle('active', x === b));
    }));
    $$('[data-debt-type]').forEach((b, _, all) => b.addEventListener('click', () => {
      state.debtFilter = b.dataset.debtType;
      $('#debtType').value = state.debtFilter;
      all.forEach((x) => x.classList.toggle('active', x === b));
      renderDebts();
    }));
  }

  /* ================================================================
     GOALS & SAVINGS
     ================================================================ */
  function goalDeadlineInfo(g) {
    if (!g.deadline) return { txt: 'সময়সীমা নেই', need: '', passed: false };
    const remaining = Math.max(0, g.target - g.saved);
    const [cy, cm] = thisMonth().split('-').map(Number);
    const [y, mo] = g.deadline.split('-').map(Number);
    const months = Math.max(1, (y - cy) * 12 + (mo - cm) + 1);
    const passed = g.deadline < thisMonth() && g.saved < g.target;
    const txt = passed ? 'সময় পেরিয়ে গেছে' : monthLabel(g.deadline) + ' পর্যন্ত';
    const need = remaining > 0 && !passed ? `মাসে ${fmtMoney(Math.ceil(remaining / months))} জমালে হবে` : '';
    return { txt, need, passed };
  }

  function renderGoals() {
    const m = state.month;
    const ms = monthStats(m);
    $('#goalsSummary').innerHTML = `
      <div class="summary-strip">
        <div class="summary-tile"><small>মোট সঞ্চয়</small><b class="cyan">${fmtMoney(savingBalance())}</b><span class="sub">সব জমা − তোলা</span></div>
        <div class="summary-tile"><small>এ মাসে জমা</small><b class="lime">${fmtMoney(ms.deposits)}</b><span class="sub">${esc(monthLabel(m))}</span></div>
        <div class="summary-tile"><small>লক্ষ্যে জমা</small><b class="violet">${fmtMoney(goalTotalSaved())}</b><span class="sub">${pl(u().goals.length)}টি লক্ষ্যে</span></div>
        <div class="summary-tile"><small>মোট লক্ষ্যমাত্রা</small><b class="amber">${fmtMoney(goalTotalTarget())}</b><span class="sub">সব স্বপ্নের যোগফল</span></div>
      </div>`;

    const goals = u().goals;
    const grid = $('#goalsGrid');
    if (!goals.length) {
      grid.innerHTML = `<div class="card" style="grid-column:1/-1"><div class="empty"><span class="empty-ico">🗺️</span><b>স্বপ্নের মানচিত্র এখনো ফাঁকা</b><small>একটা লক্ষ্য বানাও — যেমন “নতুন ল্যাপটপ” বা “জরুরি তহবিল”। প্রথম লক্ষ্য বানালেই +২৫ XP।</small><button type="button" class="btn btn-primary btn-sm" data-action="open-goal-form">＋ প্রথম লক্ষ্য বানাও</button></div></div>`;
    } else {
      const R = 42, C = 2 * Math.PI * R;
      grid.innerHTML = goals.map((g) => {
        const pct = Math.max(0, Math.min(100, (g.saved / Math.max(1, g.target)) * 100));
        const done = g.saved >= g.target;
        const dl = goalDeadlineInfo(g);
        const remaining = Math.max(0, g.target - g.saved);
        return `
        <div class="goal-card">
          <div class="goal-top">
            <span class="goal-emoji" style="border-color:${esc(g.color)}55;background:${esc(g.color)}18"><span class="goal-svg">${goalIcon(g)}</span></span>
            <div class="goal-title"><b>${esc(g.title)}</b><small>${done ? '🎉 লক্ষ্য পূরণ হয়েছে!' : esc(dl.txt)}</small></div>
            <button type="button" class="icon-btn danger" data-action="del-goal" data-id="${g.id}" aria-label="লক্ষ্য মুছে ফেলো" title="মুছে ফেলো">
              <svg viewBox="0 0 24 24" class="ico" style="width:16px;height:16px"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12"/></svg>
            </button>
          </div>
          <div class="goal-ring-row">
            <div class="ring-wrap">
              <svg viewBox="0 0 100 100"><circle class="ring-track" cx="50" cy="50" r="${R}"/><circle class="ring-val" cx="50" cy="50" r="${R}" stroke="${esc(g.color)}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - pct / 100)).toFixed(2)}"/></svg>
              <div class="ring-center"><b>${pl(Math.round(pct))}%</b><small>${done ? 'সম্পন্ন' : 'পূর্ণ'}</small></div>
            </div>
            <div class="goal-figures">
              <b>${fmtMoney(g.saved)}</b>
              <span>লক্ষ্য ${fmtMoney(g.target)}</span>
              ${done ? `<span class="need" style="color:#b9ff3f">অভিনন্দন! স্বপ্ন সত্যি হলো ✨</span>` : `<span class="need">আরও ${fmtMoney(remaining)} বাকি${dl.need ? ' · ' + esc(dl.need) : ''}</span>`}
            </div>
          </div>
          <div class="goal-actions">
            ${done ? `<span class="goal-done-badge">✓ পূর্ণ হয়েছে</span><span class="spacer"></span>` : `<button type="button" class="btn btn-soft" data-action="goal-add" data-id="${g.id}">＋ টাকা জমাও</button><button type="button" class="btn btn-ghost btn-sm" data-action="goal-withdraw" data-id="${g.id}">তোলো</button><span class="spacer"></span>`}
          </div>
        </div>`;
      }).join('');
    }

    const recent = u().savings.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 8);
    $('#savingsHistory').innerHTML = `
      <div class="card-head">
        <h3><span class="dot cyan"></span> সঞ্চয়ের খাতা</h3>
        <span class="pill cyan">${fmtMoney(savingBalance())}</span>
      </div>
      ${recent.length ? `<div class="tx-list">${recent.map((s) => {
        const goal = s.goalId ? u().goals.find((g) => g.id === s.goalId) : null;
        const dep = s.type === 'deposit';
        return `<div class="tx-row">
          <span class="tx-ico tone-save">${dep ? '🐖' : '💸'}</span>
          <div class="tx-main"><b>${esc(s.note || (goal ? goal.title : 'সাধারণ সঞ্চয়'))}</b><small>${dep ? 'জমা' : 'তোলা'} · ${esc(monthLabel(s.month))}${goal ? ' · ' + esc(goal.title) : ''}</small></div>
          <span class="tx-amt ${dep ? 'plus' : 'minus'}">${dep ? '+' : '−'}${fmtMoney(s.amount)}</span>
          <button type="button" class="icon-btn danger" data-action="del-saving" data-id="${s.id}" aria-label="লেনদেন মুছে ফেলো" title="মুছে ফেলো">
            <svg viewBox="0 0 24 24" class="ico" style="width:16px;height:16px"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12"/></svg>
          </button>
        </div>`;
      }).join('')}</div>` : `<div class="empty"><span class="empty-ico">🐖</span><b>সঞ্চয়ের খাতা ফাঁকা</b><small>সাধারণ সঞ্চয় বা কোনো লক্ষ্যে টাকা জমালে এখানে দেখা যাবে।</small></div>`}`;
  }

  /* ================================================================
     DEBTS
     ================================================================ */
  function renderDebts() {
    const lent = debtRemainSum('lent');
    const borrowed = debtRemainSum('borrowed');
    const net = round2(lent - borrowed);
    $('#debtsSummary').innerHTML = `
      <div class="summary-strip">
        <div class="summary-tile"><small>আমি পাব</small><b class="violet">${fmtMoney(lent)}</b><span class="sub">${pl(debtsOf('lent').length)}টি এন্ট্রি</span></div>
        <div class="summary-tile"><small>আমি দেব</small><b class="amber">${fmtMoney(borrowed)}</b><span class="sub">${pl(debtsOf('borrowed').length)}টি এন্ট্রি</span></div>
        <div class="summary-tile"><small>নিট অবস্থান</small><b class="${net >= 0 ? 'lime' : 'coral'}">${fmtMoney(net)}</b><span class="sub">${net >= 0 ? 'আপনার অনুকূলে' : 'আপনাকে দিতে হবে বেশি'}</span></div>
        <div class="summary-tile"><small>বকেয়া আছে</small><b>${pl(activeDebtCount())}</b><span class="sub">মোট ${pl(u().debts.length)}টির মধ্যে</span></div>
      </div>`;

    const type = state.debtFilter;
    const list = debtsOf(type).slice().sort((a, b) => {
      const ra = debtRemaining(a) > 0 ? 0 : 1, rb = debtRemaining(b) > 0 ? 0 : 1;
      if (ra !== rb) return ra - rb;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    const today = dateISO();
    const color = type === 'lent' ? '#9381ff' : '#ffc857';

    $('#debtsListCard').innerHTML = `
      <div class="card-head" style="flex-wrap:wrap">
        <h3><span class="dot ${type === 'lent' ? 'violet' : 'amber'}"></span> ${type === 'lent' ? 'যাদের কাছে পাব' : 'যাদের দিতে হবে'}</h3>
        <div class="seg" role="group" aria-label="তালিকা বাছো">
          <button type="button" class="seg-btn ${type === 'lent' ? 'active' : ''}" data-debt-filter="lent">পাব (${pl(debtsOf('lent').length)})</button>
          <button type="button" class="seg-btn ${type === 'borrowed' ? 'active' : ''}" data-debt-filter="borrowed">দেব (${pl(debtsOf('borrowed').length)})</button>
        </div>
      </div>
      ${list.length ? list.map((d) => {
        const remaining = debtRemaining(d);
        const cleared = remaining <= 0;
        const overdue = !cleared && d.dueDate && d.dueDate < today;
        const paidPct = Math.min(100, Math.round(((d.paid || 0) / Math.max(1, d.amount)) * 100));
        return `
        <div class="debt-card ${cleared ? 'cleared' : ''} ${overdue ? 'overdue' : ''}">
          <div class="debt-top">
            <span class="debt-avatar" style="color:${color}">${esc((d.person || '?').trim().charAt(0).toUpperCase())}</span>
            <div class="debt-person"><b>${esc(d.person)}</b><small>${d.dueDate ? (overdue ? '⚠️ সময় পেরিয়ে গেছে · ' : 'ফেরত: ') + esc(dateLabel(d.dueDate)) : 'ফেরতের তারিখ নেই'}${d.note ? ' · ' + esc(d.note) : ''}</small></div>
            <div class="debt-amt" style="color:${cleared ? '#8ff5d6' : color}">${cleared ? 'শোধ সম্পূর্ণ' : fmtMoney(remaining)}<small>${cleared ? '✓ ' + fmtMoney(d.amount) : 'মোট ' + fmtMoney(d.amount)}</small></div>
          </div>
          <div class="bar"><div class="bar-fill" style="width:${paidPct}%;background:linear-gradient(90deg,${color},#ffffff88)"></div></div>
          <div class="debt-foot">
            <span class="paid-info">শোধ হয়েছে <b>${fmtMoney(d.paid || 0)}</b> / ${fmtMoney(d.amount)}</span>
            <div class="debt-actions">
              ${cleared ? `<span class="pill lime">সম্পন্ন</span>` : `<button type="button" class="btn btn-soft" data-action="pay-debt" data-id="${d.id}">শোধ করো</button>`}
              <button type="button" class="icon-btn danger" data-action="del-debt" data-id="${d.id}" aria-label="এন্ট্রি মুছে ফেলো" title="মুছে ফেলো">
                <svg viewBox="0 0 24 24" class="ico" style="width:16px;height:16px"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12"/></svg>
              </button>
            </div>
          </div>
        </div>`;
      }).join('') : `<div class="empty"><span class="empty-ico">${type === 'lent' ? '🫱' : '📭'}</span><b>${type === 'lent' ? 'কাউকে ধার দিলে এখানে রাখো' : 'কেউ ধার দিলে এখানে রাখো'}</b><small>বাম দিকের ফর্ম দিয়ে এন্ট্রি যোগ করো — কে, কত টাকা, কখন ফেরত।</small></div>`}`;
  }

  function syncDebtFormSeg() {
    $$('[data-debt-type]').forEach((x) => x.classList.toggle('active', x.dataset.debtType === state.debtFilter));
    $('#debtType').value = state.debtFilter;
  }

  /* ================================================================
     YEAR VIEW
     ================================================================ */
  function renderYear() {
    const y = state.year;
    const months = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);
    const cur = thisMonth();
    let totalIncome = 0, totalExpense = 0, totalSaving = 0;
    const rows = months.map((m, idx) => {
      const inc = incomeOf(m);
      const exp = round2(sum(expensesOf(m), (e) => e.amount));
      const sav = netOf(savingsOf(m));
      totalIncome += inc; totalExpense += exp; totalSaving += sav;
      return { m, idx, inc, exp, sav };
    });
    const maxVal = Math.max(1, ...rows.map((r) => Math.max(r.inc, r.exp, Math.max(0, r.sav))));
    const hasAny = rows.some((r) => r.inc || r.exp || r.sav);
    const saveRate = totalIncome > 0 ? Math.round((totalSaving / totalIncome) * 100) : 0;
    $('#yearSub').textContent = `১ জানুয়ারি – ৩১ ডিসেম্বর ${bn(y)} · এক নজরে পুরো বছরের আয়, খরচ ও সঞ্চয়`;

    // category totals for the year
    const catTotals = {};
    const yearExpenses = u().expenses.filter((e) => String(e.month).slice(0, 4) === String(y));
    yearExpenses.forEach((e) => { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount; });
    const catSorted = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
    const catSum = catSorted.reduce((s, [, v]) => s + v, 0);

    const R = 40, C = 2 * Math.PI * R;
    let offset = 0;
    const segments = catSorted.map(([cat, val]) => {
      const frac = val / Math.max(1, catSum);
      const len = frac * C;
      const seg = `<circle cx="50" cy="50" r="${R}" stroke="${CAT[cat]?.color || '#8e9bbb'}" stroke-dasharray="${len.toFixed(2)} ${(C - len - 1).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="butt"/>`;
      offset += len;
      return seg;
    }).join('');

    const bestSaving = rows.slice().sort((a, b) => b.sav - a.sav)[0];
    const activeMonths = rows.filter((r) => r.inc || r.exp).length;
    const avgExpense = activeMonths ? Math.round(totalExpense / activeMonths) : 0;
    const insights = [];
    if (hasAny) {
      if (bestSaving && bestSaving.sav > 0) insights.push({ ico: 'trophy', html: `সবচেয়ে বেশি সঞ্চয় <b>${esc(BN_MONTHS[bestSaving.idx])}</b> মাসে — <b>${fmtMoney(bestSaving.sav)}</b>` });
      else insights.push({ ico: 'piggy', html: 'এ বছর এখনো নিট সঞ্চয় ধনাত্মক হয়নি। ছোট করে হলেও প্রতি মাসে জমানো শুরু করো।' });
      if (catSorted.length) insights.push({ ico: CAT[catSorted[0][0]]?.icon || 'receipt', html: `সবচেয়ে বেশি খরচ <b>${esc(catSorted[0][0])}</b>-এ — <b>${fmtMoney(catSorted[0][1])}</b> (${pl(Math.round((catSorted[0][1] / Math.max(1, catSum)) * 100))}%)` });
      if (avgExpense > 0) insights.push({ ico: 'chart', html: `সক্রিয় মাসগুলোতে গড় খরচ <b>${fmtMoney(avgExpense)}</b>` });
      insights.push({ ico: saveRate >= 20 ? 'sparkles' : 'chart', html: saveRate >= 20 ? `দুর্দান্ত! সঞ্চয়ের হার <b>${pl(saveRate)}%</b> — সোনালি ২০% ছাড়িয়ে গেছ।` : `সঞ্চয়ের হার <b>${pl(Math.max(0, saveRate))}%</b>। লক্ষ্য হোক অন্তত ২০%।` });
    }

    $('#yearView').innerHTML = `
      <div class="year-stats">
        <div class="summary-tile"><small>মোট আয়</small><b class="lime" data-cu="${totalIncome}">${fmtMoney(totalIncome)}</b><span class="sub">${bn(y)} সালে</span></div>
        <div class="summary-tile"><small>মোট খরচ</small><b class="coral" data-cu="${totalExpense}">${fmtMoney(totalExpense)}</b><span class="sub">${pl(yearExpenses.length)}টি লেনদেন</span></div>
        <div class="summary-tile"><small>নিট সঞ্চয়</small><b class="cyan" data-cu="${totalSaving}">${fmtMoney(totalSaving)}</b><span class="sub">জমা − তোলা</span></div>
        <div class="summary-tile"><small>সঞ্চয়ের হার</small><b class="${saveRate >= 20 ? 'mint' : 'amber'}">${pl(Math.max(0, saveRate))}%</b><span class="sub">আয়ের তুলনায়</span></div>
      </div>

      <div class="card chart-card">
        <div class="card-head" style="flex-wrap:wrap">
          <h3><span class="dot lime"></span> মাসভিত্তিক আয়, খরচ ও সঞ্চয়</h3>
          <div class="chart-legend">
            <span class="lg-item"><i class="lg-dot" style="background:#b9ff3f"></i>আয়</span>
            <span class="lg-item"><i class="lg-dot" style="background:#ff6f86"></i>খরচ</span>
            <span class="lg-item"><i class="lg-dot" style="background:#4fe7ff"></i>সঞ্চয়</span>
          </div>
        </div>
        ${hasAny ? `<div class="year-chart">${rows.map((r, i) => {
          const h = (v) => (v > 0 ? Math.max(4, Math.round((v / maxVal) * 100)) : 0);
          return `<div class="yc-col ${r.m === cur ? 'current' : ''}">
            <div class="yc-bars">
              <div class="yc-bar income ${r.inc > 0 ? '' : 'zero'}" style="height:${h(r.inc)}%;animation-delay:${i * 25}ms"></div>
              <div class="yc-bar expense ${r.exp > 0 ? '' : 'zero'}" style="height:${h(r.exp)}%;animation-delay:${i * 25 + 60}ms"></div>
              <div class="yc-bar savings ${r.sav > 0 ? '' : 'zero'}" style="height:${h(Math.max(0, r.sav))}%;animation-delay:${i * 25 + 120}ms"></div>
              <div class="yc-tip"><b>${esc(BN_MONTHS[i])} ${bn(y)}</b><div><i style="background:#b9ff3f"></i>আয় ${fmtMoney(r.inc)}</div><div><i style="background:#ff6f86"></i>খরচ ${fmtMoney(r.exp)}</div><div><i style="background:#4fe7ff"></i>সঞ্চয় ${fmtMoney(r.sav)}</div></div>
            </div>
            <span class="yc-label">${esc(BN_MONTHS_SHORT[i])}</span>
          </div>`;
        }).join('')}</div>` : `<div class="empty"><span class="empty-ico">${ico('chart')}</span><b>${bn(y)} সালের কোনো তথ্য নেই</b><small>এই বছরের জন্য আয় বা খরচ যোগ করলেই চার্ট তৈরি হবে।</small></div>`}
      </div>

      <div class="year-grid">
        <div class="card">
          <div class="card-head"><h3><span class="dot coral"></span> খরচের বিভাজন</h3><span class="pill coral">${fmtMoney(catSum)}</span></div>
          ${catSorted.length ? `<div class="donut-flex">
            <div class="donut-wrap">
              <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${R}" stroke="rgba(148,180,255,.1)" stroke-width="15" fill="none"/>${segments}</svg>
              <div class="donut-center"><b>${compact(catSum)}</b><small>মোট খরচ</small></div>
            </div>
            <div class="legend">${catSorted.slice(0, 6).map(([cat, val]) => `<div class="legend-row"><i class="lg-dot" style="background:${CAT[cat]?.color || '#8e9bbb'}"></i><span>${ico(CAT[cat]?.icon || 'sparkles')} ${esc(cat)}</span><b>${pl(Math.round((val / Math.max(1, catSum)) * 100))}% · ${compact(val)}</b></div>`).join('')}</div>
          </div>` : `<div class="empty"><span class="empty-ico">${ico('chart')}</span><b>খরচের বিভাজন এখনো ফাঁকা</b><small>${bn(y)} সালে খরচ যোগ করলে ক্যাটাগরি অনুযায়ী ভাগ দেখাবে।</small></div>`}
        </div>
        <div class="card">
          <div class="card-head"><h3><span class="dot cyan"></span> স্মার্ট অন্তর্দৃষ্টি</h3><span class="pill cyan">${bn(y)}</span></div>
          ${insights.length ? `<div class="insight-list">${insights.map((x) => `<div class="insight"><span class="ins-ico">${ico(x.ico)}</span><span>${x.html}</span></div>`).join('')}</div>` : `<div class="empty"><span class="empty-ico">${ico('sparkles')}</span><b>অন্তর্দৃষ্টি দরকার তথ্য</b><small>আয়, খরচ আর সঞ্চয় যোগ করলে এখানে তোমার বছরের গল্প দেখা যাবে।</small></div>`}
        </div>
      </div>`;

    runCountUps($('#yearView'));
  }

  /* ================================================================
     RENDER ALL
     ================================================================ */
  function renderAll() {
    if (!state.user) return;
    renderTopbar();
    renderAnnouncement();
    renderDashboard();
    renderExpenses();
    renderGoals();
    renderDebts();
    renderYear();
    syncDebtFormSeg();
    if (window.FQ && window.FQ.renderers) window.FQ.renderers.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  }

  /* ================================================================
     MODAL MUTATIONS
     ================================================================ */
  async function modalMutate(path, { method = 'POST', body, success } = {}) {
    const res = await api(path, { method, body });
    if (res.data) state.user = res.data;
    renderAll();
    if (window.FQ && window.FQ.mutateHooks) window.FQ.mutateHooks.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    if (success) toast(success, 'success', 2400);
    if (res.award) setTimeout(() => handleAward(res.award), 240);
    return res;
  }

  function nextMonths(n) {
    const [y, m] = thisMonth().split('-').map(Number);
    const total = y * 12 + (m - 1) + n;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  }

  function openGoalForm() {
    const form = openModal({
      title: 'নতুন স্বপ্নের লক্ষ্য',
      submitLabel: 'লক্ষ্য বানাও ✨',
      body: `
        <label class="field"><span>লক্ষ্যের নাম</span><input type="text" name="title" maxlength="50" placeholder="যেমন: নতুন ল্যাপটপ" required></label>
        <div class="field-row">
          <label class="field"><span>মোট টাকার পরিমাণ (৳)</span><input type="number" name="target" inputmode="decimal" min="1" step="1" placeholder="যেমন: 50000" required></label>
          <label class="field"><span>শেষ করতে চাও কখন?</span><input type="month" name="deadline" value="${nextMonths(6)}"></label>
        </div>
        <div class="field"><span>আইকন বাছো</span>
          <div class="icon-grid">${GOAL_ICONS.map((ic, i) => `<button type="button" class="icon-opt ${i === 0 ? 'active' : ''}" data-icon="${ic}" aria-label="আইকন ${ic}">${ico(ic)}</button>`).join('')}</div>
        </div>
        <div class="field"><span>রঙ বাছো</span>
          <div class="color-row">${GOAL_COLORS.map((c, i) => `<button type="button" class="color-opt ${i === 0 ? 'active' : ''}" data-color="${c}" style="background:${c}" aria-label="রঙ ${c}"></button>`).join('')}</div>
        </div>`,
      onSubmit: async (f) => {
        const title = f.elements.title.value.trim();
        const target = Number(f.elements.target.value);
        const deadline = f.elements.deadline.value || '';
        if (title.length < 2) throw new Error('লক্ষ্যের নাম লেখো (কমপক্ষে ২ অক্ষর)।');
        if (!Number.isFinite(target) || target <= 0) throw new Error('সঠিক লক্ষ্যমাত্রা লেখো।');
        const icon = f.querySelector('.icon-opt.active')?.dataset.icon || 'target';
        const color = f.querySelector('.color-opt.active')?.dataset.color || GOAL_COLORS[0];
        await modalMutate('/api/goal', { body: { title, target, deadline, icon, color }, success: 'নতুন লক্ষ্য তৈরি! +২৫ XP' });
        return false;
      },
    });
    form.addEventListener('click', (ev) => {
      const io = ev.target.closest('.icon-opt');
      if (io) { $$('.icon-opt', form).forEach((x) => x.classList.toggle('active', x === io)); return; }
      const co = ev.target.closest('.color-opt');
      if (co) $$('.color-opt', form).forEach((x) => x.classList.toggle('active', x === co));
    });
  }

  function openGoalMoney(goalId, mode = 'deposit') {
    const goal = u().goals.find((g) => g.id === goalId);
    if (!goal) return;
    const isDep = mode === 'deposit';
    const remaining = Math.max(0, goal.target - goal.saved);
    const quick = isDep
      ? [500, 1000, 2000, Math.max(100, Math.ceil(remaining / 100) * 100)].filter((v, i, a) => v > 0 && a.indexOf(v) === i).slice(0, 4)
      : [Math.round(goal.saved * 0.25), Math.round(goal.saved * 0.5), Math.round(goal.saved)].filter((v) => v > 0).filter((v, i, a) => a.indexOf(v) === i);
    openModal({
      title: (isDep ? 'টাকা জমাও — ' : 'টাকা তোলো — ') + goal.title,
      submitLabel: isDep ? 'জমা করো 🐖' : 'তুলে নাও',
      body: `
        <div class="modal-amount-preview"><span>${isDep ? 'লক্ষ্যে এখন আছে' : 'তোলা যাবে সর্বোচ্চ'}</span><b>${fmtMoney(isDep ? goal.saved : goal.saved)}</b></div>
        <div class="input-money"><span>৳</span><input type="number" name="amount" id="goalMoneyInput" inputmode="decimal" min="1" step="0.01" placeholder="0" required></div>
        <div class="quick-amts">${quick.map((q) => `<button type="button" data-quick="${q}">${isDep ? '+' : '−'}${fmtMoney(q).replace('৳', '৳')}</button>`).join('')}</div>
        <label class="field"><span>নোট <small>(ঐচ্ছিক)</small></span><input type="text" name="note" maxlength="80" placeholder="${isDep ? 'যেমন: বেতন পেয়ে জমা' : 'কেন তুলছ?'}"></label>`,
      onSubmit: async (f) => {
        const amount = Number(f.elements.amount.value);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error('সঠিক পরিমাণ লেখো।');
        if (!isDep && amount > goal.saved) throw new Error('লক্ষ্যে এত টাকা জমা নেই।');
        await modalMutate('/api/saving', { body: { goalId, month: state.month, amount, type: mode, note: f.elements.note.value.trim() }, success: isDep ? 'লক্ষ্যে জমা হয়েছে!' : 'লক্ষ্য থেকে তোলা হয়েছে!' });
        return false;
      },
    });
    const form = $('#modalForm');
    const input = $('#goalMoneyInput');
    if (form) form.addEventListener('click', (ev) => {
      const q = ev.target.closest('[data-quick]');
      if (q) { input.value = q.dataset.quick; input.focus(); }
    });
  }

  function openPayDebt(debtId) {
    const debt = u().debts.find((d) => d.id === debtId);
    if (!debt) return;
    const remaining = debtRemaining(debt);
    openModal({
      title: 'শোধ করো — ' + debt.person,
      submitLabel: 'শোধ নিশ্চিত করো',
      body: `
        <div class="modal-amount-preview"><span>বাকি আছে</span><b>${fmtMoney(remaining)}</b></div>
        <div class="input-money"><span>৳</span><input type="number" name="amount" id="payAmountInput" inputmode="decimal" min="1" step="0.01" value="${remaining}" required></div>
        <div class="quick-amts"><button type="button" data-quick="${remaining}">পুরো ${fmtMoney(remaining)}</button>${remaining > 1000 ? `<button type="button" data-quick="${Math.round(remaining / 2)}">অর্ধেক</button>` : ''}</div>
        <p class="lead" style="font-size:12.5px">সম্পূর্ণ শোধ হলে পাবে +৬০ XP বোনাস!</p>`,
      onSubmit: async (f) => {
        const amount = Number(f.elements.amount.value);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error('সঠিক পরিমাণ লেখো।');
        const res = await modalMutate(`/api/debt/${debt.id}/pay`, { body: { amount }, success: 'শোধ আপডেট হয়েছে!' });
        if (res.cleared) setTimeout(() => toast('🎉 ঋণ সম্পূর্ণ শোধ — +৬০ XP বোনাস!', 'success', 3200), 700);
        return false;
      },
    });
    const form = $('#modalForm');
    const input = $('#payAmountInput');
    if (form) form.addEventListener('click', (ev) => {
      const q = ev.target.closest('[data-quick]');
      if (q) { input.value = q.dataset.quick; input.focus(); }
    });
  }

  function openProfile() {
    if (typeof window.__fqOpenProfileV4 === 'function') { window.__fqOpenProfileV4(); return; }
    const user = u();
    const lv = Math.floor((user.xp || 0) / XP_PER_LEVEL) + 1;
    openModal({
      title: 'তোমার প্রোফাইল ও অ্যাকাউন্ট',
      submitLabel: 'নাম সেভ করো',
      body: `
        <div class="modal-amount-preview"><span>লেভেল ${pl(lv)} · ${esc(levelTitle(lv))}</span><b>${bn(user.xp || 0)} XP</b></div>
        <label class="field"><span>নাম</span><input type="text" name="name" maxlength="40" value="${esc(user.name)}" required></label>
        <label class="field"><span>ইমেইল</span><input type="email" value="${esc(user.email)}" disabled></label>
        <p class="lead" style="font-size:12.5px">সদস্য হয়েছ ${esc(dateLabel((user.createdAt || '').slice(0, 10)))} · 🔥 স্ট্রিক ${pl(user.streak?.count || 0)} দিন</p>
        <div class="profile-actions">
          <button type="button" class="btn btn-ghost" data-action="open-levels">${ico('trophy')} সব লেভেল দেখো</button>
          <button type="button" class="btn btn-ghost" data-action="logout">${ico('logout')} লগআউট</button>
          <button type="button" class="btn btn-danger" data-action="open-reset">${ico('trash')} সব তথ্য রিসেট করো</button>
        </div>`,
      onSubmit: async (f) => {
        const name = f.elements.name.value.trim();
        if (name.length < 2) throw new Error('নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
        await modalMutate('/api/me', { method: 'PUT', body: { name }, success: 'প্রোফাইল আপডেট হয়েছে!' });
        return false;
      },
    });
  }

  async function deleteEntry(path, successMsg) {
    const res = await api(path, { method: 'DELETE' });
    if (res.data) state.user = res.data;
    renderAll();
    toast(successMsg, 'success', 2200);
  }

  /* ================================================================
     GLOBAL EVENTS
     ================================================================ */
  function bindGlobal() {
    document.addEventListener('click', (ev) => {
      if (window.FQ && window.FQ.clickHooks) {
        for (const h of window.FQ.clickHooks) { try { if (h(ev)) return; } catch (e) { console.error(e); } }
      }
      const tabBtn = ev.target.closest('[data-tab]');
      if (tabBtn) { setTab(tabBtn.dataset.tab); return; }

      const catBtn = ev.target.closest('.cat-chip');
      if (catBtn) {
        state.expenseCat = catBtn.dataset.cat;
        $('#expenseCategory').value = state.expenseCat;
        $$('.cat-chip').forEach((x) => { const on = x === catBtn; x.classList.toggle('active', on); x.setAttribute('aria-checked', on); });
        return;
      }

      const fchip = ev.target.closest('[data-exp-filter]');
      if (fchip) { state.expenseFilter = fchip.dataset.expFilter; renderExpenses(); return; }

      const debtFilterBtn = ev.target.closest('[data-debt-filter]');
      if (debtFilterBtn) { state.debtFilter = debtFilterBtn.dataset.debtFilter; syncDebtFormSeg(); renderDebts(); return; }

      const act = ev.target.closest('[data-action]');
      if (!act) return;
      const action = act.dataset.action;
      const id = act.dataset.id;

      if (action === 'logout') { logout(); return; }
      if (action === 'open-goal-form') { openGoalForm(); return; }
      if (action === 'open-profile') { openProfile(); return; }
      if (action === 'goal-add') { openGoalMoney(id, 'deposit'); return; }
      if (action === 'goal-withdraw') { openGoalMoney(id, 'withdraw'); return; }
      if (action === 'pay-debt') { openPayDebt(id); return; }

      if (action === 'del-income') {
        const i = u().incomes.find((x) => x.id === id);
        if (!i) return;
        openConfirm({
          title: 'আয়ের এন্ট্রি মুছে ফেলবে?',
          text: `“${i.source || i.note || 'আয়'}” — ${fmtMoney(i.amount)} মুছে গেলে মাসের মোট আয় কমে যাবে।`,
          label: 'হ্যাঁ, মুছে ফেলো',
          onYes: async () => { await deleteEntry('/api/income/' + id, 'আয়ের এন্ট্রি মুছে ফেলা হয়েছে।'); },
        });
        return;
      }
      if (action === 'del-expense') {
        const e = u().expenses.find((x) => x.id === id);
        if (!e) return;
        openConfirm({
          title: 'খরচ মুছে ফেলবে?',
          text: `“${e.note || e.category}” — ${fmtMoney(e.amount)} মুছে গেলে আর ফেরত আসবে না।`,
          label: 'হ্যাঁ, মুছে ফেলো',
          onYes: async () => { await deleteEntry('/api/expense/' + id, 'খরচ মুছে ফেলা হয়েছে।'); },
        });
        return;
      }
      if (action === 'del-saving') {
        const s = u().savings.find((x) => x.id === id);
        if (!s) return;
        openConfirm({
          title: 'সঞ্চয়ের এন্ট্রি মুছে ফেলবে?',
          text: `${s.type === 'deposit' ? 'জমা' : 'তোলা'} ${fmtMoney(s.amount)} মুছে গেলে মোট সঞ্চয় ও সম্পর্কিত লক্ষ্য আপডেট হবে।`,
          label: 'হ্যাঁ, মুছে ফেলো',
          onYes: async () => { await deleteEntry('/api/saving/' + id, 'সঞ্চয়ের এন্ট্রি মুছে ফেলা হয়েছে।'); },
        });
        return;
      }
      if (action === 'del-goal') {
        const g = u().goals.find((x) => x.id === id);
        if (!g) return;
        openConfirm({
          title: 'লক্ষ্য মুছে ফেলবে?',
          text: `“${g.title}” লক্ষ্যটি মুছে যাবে। এর জমাগুলো সাধারণ সঞ্চয় হিসেবে থেকে যাবে।`,
          label: 'হ্যাঁ, মুছে ফেলো',
          onYes: async () => { await deleteEntry('/api/goal/' + id, 'লক্ষ্য মুছে ফেলা হয়েছে।'); },
        });
        return;
      }
      if (action === 'del-debt') {
        const d = u().debts.find((x) => x.id === id);
        if (!d) return;
        openConfirm({
          title: 'ধার-দেনার এন্ট্রি মুছে ফেলবে?',
          text: `${d.person} — ${fmtMoney(d.amount)} (${d.type === 'lent' ? 'আমি দিয়েছি' : 'আমি নিয়েছি'}) মুছে যাবে।`,
          label: 'হ্যাঁ, মুছে ফেলো',
          onYes: async () => { await deleteEntry('/api/debt/' + id, 'এন্ট্রি মুছে ফেলা হয়েছে।'); },
        });
      }
    });

    $('#monthPicker').addEventListener('change', (e) => setMonth(e.target.value));
    $('#yearPicker').addEventListener('change', (e) => { state.year = Number(e.target.value) || thisYear(); saveNav(); renderAll(); });
    $('#profileBtn').addEventListener('click', openProfile);
    $('#dashStats').addEventListener('animationend', () => {}, { once: true });
  }

  /* ================================================================
     BACKGROUND PARTICLE CANVAS (2D)
     ================================================================ */
  function initBg() {
    const canvas = $('#bgCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, dpr = 1, parts = [], raf = null, visible = true;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = reduceMotion ? 0 : Math.max(24, Math.min(64, Math.round((w * h) / 30000)));
      parts = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.22, vy: (Math.random() - 0.5) * 0.22,
        r: Math.random() * 1.7 + 0.5,
        hue: i % 3 === 0 ? '79,231,255' : '185,255,63',
        a: Math.random() * 0.45 + 0.15,
        ring: i % 9 === 0,
        ph: Math.random() * Math.PI * 2,
      }));
    }

    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < -20) p.x = w + 20; if (p.x > w + 20) p.x = -20;
        if (p.y < -20) p.y = h + 20; if (p.y > h + 20) p.y = -20;
      }
      // floating rounded diamonds, each with a soft halo (no scratchy lines)
      for (const p of parts) {
        const px = p.x + pointer.x * (p.ring ? 18 : 8);
        const py = p.y + pointer.y * (p.ring ? 18 : 8);
        const pulse = 0.7 + Math.sin(t / 1500 + p.ph) * 0.3;
        const size = (p.ring ? 7 : p.r * 2.2) * pulse;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.PI / 4 + Math.sin(t / 4000 + p.ph) * 0.35);
        ctx.fillStyle = `rgba(${p.hue},${p.a * 0.75})`;
        const r = Math.max(1.2, size * 0.42);
        const s = size;
        ctx.beginPath();
        ctx.moveTo(-s / 2 + r, -s / 2); ctx.lineTo(s / 2 - r, -s / 2); ctx.quadraticCurveTo(s / 2, -s / 2, s / 2, -s / 2 + r);
        ctx.lineTo(s / 2, s / 2 - r); ctx.quadraticCurveTo(s / 2, s / 2, s / 2 - r, s / 2);
        ctx.lineTo(-s / 2 + r, s / 2); ctx.quadraticCurveTo(-s / 2, s / 2, -s / 2, s / 2 - r);
        ctx.lineTo(-s / 2, -s / 2 + r); ctx.quadraticCurveTo(-s / 2, -s / 2, -s / 2 + r, -s / 2);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      raf = visible ? requestAnimationFrame(draw) : null;
    }

    function start() { if (!raf && visible && !reduceMotion) raf = requestAnimationFrame(draw); }

    resize();
    window.addEventListener('resize', () => { resize(); draw(performance.now()); });
    window.addEventListener('pointermove', (e) => {
      pointer.tx = (e.clientX / Math.max(1, w) - 0.5) * 2;
      pointer.ty = (e.clientY / Math.max(1, h) - 0.5) * 2;
    }, { passive: true });
    document.addEventListener('visibilitychange', () => {
      visible = !document.hidden;
      if (visible) start();
    });
    if (reduceMotion) { draw(0); return; }
    start();
  }

  /* ================================================================
     BOOT
     ================================================================ */
  async function boot() {
    bindAuth();
    bindForms();
    bindGlobal();
    initBg();
    $('#sideTip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];

    try {
      const res = await api('/api/me');
      state.user = res.user;
    } catch (_) { state.user = null; }
    setInterval(refreshGreeting, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshGreeting(); });
    try {
      const res = await api('/api/announcement');
      state.announcement = res.announcement;
    } catch (_) { state.announcement = null; }

    if (state.user) {
      lastFormMonth = null;
      loadNav();
      enterApp(false);
    } else {
      showAuth();
    }
  }

  /* ================================================================
     EXTENSION BRIDGE — features.js hooks into these
     ================================================================ */
  window.FQ = {
    state, api, toast, handleAward, openModal, openConfirm, renderAll, ico, ICONS,
    fmtMoney, compact, bn, pl, esc, dateLabel, monthLabel, BN_MONTHS, BN_MONTHS_SHORT,
    dhakaISO, dateISO, thisMonth, thisYear, dhakaHour, dhakaDayNum, tsToDhakaDate, addDays, weekStartOf, DHAKA_TZ,
    u, mutate, modalMutate, deleteEntry, openGoalMoney, openProfile, renderGoals, renderDebts, renderDashboard,
    sum, round2, monthStats, levelTitle, XP_PER_LEVEL, reduceMotion, LEVELS, incomeOf, incomeEntries, saveNav, applyTabUI, renderExpenses,
    renderers: [], tabHooks: {}, clickHooks: [], enterHooks: [], mutateHooks: [],
    onRender(fn) { this.renderers.push(fn); },
    onTab(tab, fn) { (this.tabHooks[tab] = this.tabHooks[tab] || []).push(fn); },
    onClick(fn) { this.clickHooks.push(fn); },
    onEnter(fn) { this.enterHooks.push(fn); },
    onMutate(fn) { this.mutateHooks.push(fn); },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})();
