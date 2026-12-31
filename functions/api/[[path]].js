/*
 * FINQUEST — Cloudflare Pages Function (all /api/* routes).
 * Same API as server.js, but data lives in the FINQUEST_KV namespace.
 * Passwords are hashed with PBKDF2-SHA256 via Web Crypto.
 */

const KV_KEY = 'db';
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
const ADMIN_TTL = 12 * 60 * 60 * 1000;

const CATEGORIES = ['খাবার', 'যাতায়াত', 'বাসা/ভাড়া', 'বিল', 'শিক্ষা', 'স্বাস্থ্য', 'বিনোদন', 'কেনাকাটা', 'পরিবার', 'অন্যান্য'];
const GOAL_COLORS = ['#b8ff3d', '#4de8ff', '#8f7bff', '#ffc857', '#ff6b81', '#35e0a1'];
const GOAL_ICONS = ['🎯', '🏠', '🚗', '✈️', '🎓', '💻', '📱', '💍', '🏥', '🛡️', '🌴', '🎮'];
const GOAL_ICON_KEYS = ['target', 'home', 'car', 'plane', 'grad', 'laptop', 'phone', 'ring', 'health', 'shield', 'palm', 'game'];
const GROUP_TYPES = ['ক্লাব', 'ক্লাস', 'সংগঠন', 'ব্যবসা', 'চ্যারিটি', 'মাহফিল', 'অন্যান্য'];
const PAY_METHODS = ['হাতে নগদ', 'বিকাশ', 'নগদ', 'রকেট', 'ব্যাংক', 'অন্যান্য'];
const PENALTY_XP = 25;
const CHECKIN_XP = 25;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const enc = new TextEncoder();
const te = new TextDecoder();

function defaultDb() {
  return { users: [], groups: [], sessions: {}, adminSessions: {}, announcement: { text: '', active: false, updatedAt: null } };
}

function toHex(buf) {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function uid(prefix) {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return prefix + '_' + toHex(bytes);
}

const isId = (v) => typeof v === 'string' && /^[a-z]+_[a-f0-9]{16}$/.test(v);
const round2 = (n) => Math.round(n * 100) / 100;

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' },
    key,
    256
  );
  return toHex(bits);
}

function safeEqual(a, b) {
  const x = enc.encode(a);
  const y = enc.encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

async function makePassword(password) {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = toHex(saltBytes);
  return { salt, hash: await hashPassword(password, salt) };
}

async function checkPassword(password, salt, hash) {
  if (typeof salt !== 'string' || typeof hash !== 'string') return false;
  return safeEqual(await hashPassword(password, salt), hash);
}

function dhakaDay(offsetDays = 0) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(Date.now() + offsetDays * 86400000));
}

function safeText(v, max = 80) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function amountOf(v, { allowZero = false } = {}) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  if (n < 0) return null;
  if (!allowZero && n <= 0) return null;
  if (n > 1e12) return null;
  return round2(n);
}

function isMonth(v) {
  return typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

function isDate(v) {
  if (v === '' || v === null || v === undefined) return true;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

function levelFor(xp) {
  return Math.floor(Math.max(0, xp) / 250) + 1;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
    xp: user.xp || 0,
    level: levelFor(user.xp || 0),
    streak: user.streak || { count: 0, lastDay: null },
    incomes: (user.incomes || []).map((i) => Object.assign({}, i, {
      date: i.date || (isMonth(i.month) ? i.month + '-01' : ''),
      source: i.source || i.note || 'আয়',
      method: i.method || '',
    })),
    expenses: user.expenses || [],
    savings: user.savings || [],
    debts: user.debts || [],
    goals: user.goals || [],
    checkins: user.checkins || [],
    penalties: user.penalties || [],
    mascot: user.mascot || '',
    avatar: user.avatar || '',
    corrections: user.corrections || [],
    quests: (user.quests && user.quests.date) ? user.quests : { date: '', done: {} },
    dayNotes: user.dayNotes || {},
  };
}

async function newUser(name, email, password) {
  const pw = await makePassword(password);
  const now = new Date().toISOString();
  return {
    id: uid('usr'),
    name,
    email,
    passSalt: pw.salt,
    passHash: pw.hash,
    createdAt: now,
    lastLoginAt: now,
    xp: 20,
    streak: { count: 1, lastDay: dhakaDay() },
    incomes: [],
    expenses: [],
    savings: [],
    debts: [],
    goals: [],
    checkins: [],
    penalties: [],
    mascot: '',
    avatar: '',
    corrections: [],
    quests: { date: '', done: {} },
    dayNotes: {},
  };
}

function touchStreak(user) {
  const today = dhakaDay();
  const s = user.streak || (user.streak = { count: 0, lastDay: null });
  if (s.lastDay === today) return;
  s.count = s.lastDay === dhakaDay(-1) ? (s.count || 0) + 1 : 1;
  s.lastDay = today;
}

/* ------------------------------------------------------------------ */
/* Monthly check-in (1–7) + penalties (all dates in Asia/Dhaka)        */
/* ------------------------------------------------------------------ */

function nextMonthStr(ym) {
  let [y, m] = ym.split('-').map(Number);
  m += 1;
  if (m > 12) { m = 1; y += 1; }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function applyPenalties(user) {
  if (!Array.isArray(user.checkins)) user.checkins = [];
  if (!Array.isArray(user.penalties)) user.penalties = [];
  const today = dhakaDay();
  const curM = today.slice(0, 7);
  const curD = Number(today.slice(8, 10));
  const cutoff = curD >= 8 ? curM : (() => {
    let [y, m] = curM.split('-').map(Number);
    m -= 1; if (m < 1) { m = 12; y -= 1; }
    return `${y}-${String(m).padStart(2, '0')}`;
  })();
  const created = user.createdAt ? new Date(user.createdAt) : new Date();
  const joinDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(created);
  const joinM = joinDay.slice(0, 7);
  const has = new Set(user.checkins.map((c) => c && c.month));
  const penalized = new Set(user.penalties);
  let month = Number(joinDay.slice(8, 10)) <= 7 ? joinM : nextMonthStr(joinM);
  let changed = 0;
  let guard = 0;
  while (month <= cutoff && guard++ < 120) {
    if (!has.has(month) && !penalized.has(month)) {
      user.penalties.push(month);
      user.xp = Math.max(0, (user.xp || 0) - PENALTY_XP);
      changed++;
    }
    month = nextMonthStr(month);
  }
  return changed;
}

/* ------------------------------------------------------------------ */
/* Groups (community collections)                                      */
/* ------------------------------------------------------------------ */

function groupCode(db) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let tries = 0; tries < 40; tries++) {
    let code = '';
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 6; i++) code += alphabet[bytes[i] % alphabet.length];
    if (!(db.groups || []).some((g) => g.code === code)) return code;
  }
  return 'G' + uid('x').slice(2, 8).toUpperCase();
}

function weekStartStr(dateStr) {
  const d = new Date(dateStr + 'T00:00:00Z');
  const off = (d.getUTCDay() + 1) % 7;
  d.setUTCDate(d.getUTCDate() - off);
  return d.toISOString().slice(0, 10);
}

function periodKeyFor(cycle, dateStr) {
  return cycle === 'weekly' ? weekStartStr(dateStr) : dateStr.slice(0, 7);
}

function memberName(db, id) {
  const u = db.users.find((x) => x.id === id);
  return u ? u.name : 'সদস্য';
}

function memberAvatar(db, id) {
  const u = db.users.find((x) => x.id === id);
  return u ? (u.avatar || '') : '';
}

function normalizeAvatar(v) {
  if (v === '' || v === null) return '';
  if (typeof v !== 'string') return null;
  if (/^emj:[\s\S]{1,24}$/u.test(v)) return v;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= 240000) return v;
  return null;
}

function groupSummary(db, g, me) {
  const collected = round2(g.contributions.reduce((s, c) => s + c.amount, 0));
  return {
    id: g.id, name: g.name, type: g.type, desc: g.desc || '', logo: g.logo || '', code: g.code,
    cycle: g.cycle, amount: g.amount || 0, members: g.members.length,
    collected, goals: g.goals.length,
    myRole: g.leaderId === me.id ? 'leader' : (g.coLeaders || []).includes(me.id) ? 'co-leader' : 'member',
    leaderName: memberName(db, g.leaderId), createdAt: g.createdAt, updatedAt: g.updatedAt,
  };
}

function groupDetail(db, g, me) {
  const today = dhakaDay();
  const periodKey = periodKeyFor(g.cycle, today);
  const isLeader = g.leaderId === me.id;
  const isStaff = isLeader || (g.coLeaders || []).includes(me.id);
  const roleOf = (uid) => (g.leaderId === uid ? 'leader' : (g.coLeaders || []).includes(uid) ? 'co-leader' : 'member');
  const contribs = g.contributions.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const totalPaidOf = (uid) => round2(g.contributions.filter((c) => c.userId === uid).reduce((s, c) => s + c.amount, 0));
  const paidThisOf = (uid) => round2(g.contributions.filter((c) => c.userId === uid && periodKeyFor(g.cycle, c.date) === periodKey).reduce((s, c) => s + c.amount, 0));
  const noteOf = (uid) => { const n = (g.dueNotes || []).find((x) => x.userId === uid && x.periodKey === periodKey); return n ? n.text : ''; };
  const members = g.members.map((m) => {
    const paidThis = paidThisOf(m.userId);
    return {
      id: m.userId, name: memberName(db, m.userId), avatar: memberAvatar(db, m.userId), role: roleOf(m.userId), joinedAt: m.joinedAt,
      paidThis, totalPaid: totalPaidOf(m.userId), due: round2(Math.max(0, (g.amount || 0) - paidThis)), reason: noteOf(m.userId),
    };
  });
  const collected = round2(g.contributions.reduce((s, c) => s + c.amount, 0));
  const allocated = round2(g.goals.reduce((s, x) => s + (x.saved || 0), 0));
  const thisPeriod = round2(g.contributions.filter((c) => periodKeyFor(g.cycle, c.date) === periodKey).reduce((s, c) => s + c.amount, 0));
  const ranking = members.slice().sort((a, b) => b.totalPaid - a.totalPaid || a.name.localeCompare(b.name)).map((m, i) => ({ userId: m.id, name: m.name, avatar: m.avatar || '', total: m.totalPaid, rank: i + 1 }));
  return {
    id: g.id, name: g.name, type: g.type, desc: g.desc || '', logo: g.logo || '', code: g.code, cycle: g.cycle, amount: g.amount || 0,
    leaderId: g.leaderId, isLeader, isStaff, myRole: isLeader ? 'leader' : isStaff ? 'co-leader' : 'member',
    cycleLabel: g.cycle === 'weekly' ? 'সাপ্তাহিক' : 'মাসিক', periodKey,
    createdAt: g.createdAt, updatedAt: g.updatedAt,
    leader: { id: g.leaderId, name: memberName(db, g.leaderId), avatar: memberAvatar(db, g.leaderId) },
    coLeaders: (g.coLeaders || []).map((id) => ({ id, name: memberName(db, id), avatar: memberAvatar(db, id) })),
    members,
    contributions: contribs.slice(0, 300).map((c) => ({
      id: c.id, userId: c.userId, name: memberName(db, c.userId), avatar: memberAvatar(db, c.userId), amount: c.amount, date: c.date, note: c.note || '',
      method: c.method || 'হাতে নগদ', recordedBy: c.recordedBy, recordedByName: memberName(db, c.recordedBy), createdAt: c.createdAt,
    })),
    contributionTotal: g.contributions.length,
    ranking,
    goals: g.goals.map((x) => ({ id: x.id, title: x.title, target: x.target, saved: x.saved || 0, deadline: x.deadline || '', createdAt: x.createdAt })),
    collected, thisPeriod, allocated, free: round2(Math.max(0, collected - allocated)),
    invites: g.members.length,
  };
}

/* ------------------------------------------------------------------ */
/* HTTP helpers                                                        */
/* ------------------------------------------------------------------ */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parseCookies(request) {
  const out = {};
  const raw = request.headers.get('cookie');
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (!k) continue;
    try { out[k] = decodeURIComponent(v); } catch (_) { out[k] = v; }
  }
  return out;
}

function makeCookie(name, value, maxAgeMs) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${Math.floor(maxAgeMs / 1000)}`;
}

function clearCookie(name) {
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`;
}

function json(payload, status = 200, cookies = []) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(JSON.stringify(payload), { status, headers });
}

async function readBody(request) {
  let raw = '';
  try {
    const buf = await request.arrayBuffer();
    if (buf.byteLength > 256 * 1024) throw new HttpError(413, 'Body too large');
    raw = te.decode(buf);
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'Invalid body');
  }
  if (!raw) return {};
  let parsed;
  try { parsed = JSON.parse(raw); } catch (_) { throw new HttpError(400, 'Invalid JSON'); }
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
}

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

async function loadDb(env) {
  if (!env.FINQUEST_KV) return defaultDb();
  try {
    const raw = await env.FINQUEST_KV.get(KV_KEY, 'json');
    if (raw && typeof raw === 'object') {
      const db = Object.assign(defaultDb(), raw);
      if (!Array.isArray(db.users)) db.users = [];
      if (!Array.isArray(db.groups)) db.groups = [];
      if (!db.sessions || typeof db.sessions !== 'object') db.sessions = {};
      if (!db.adminSessions || typeof db.adminSessions !== 'object') db.adminSessions = {};
      return db;
    }
  } catch (err) {
    console.error('Database load failed:', err && err.message);
  }
  return defaultDb();
}

async function saveDb(env, db) {
  if (!env.FINQUEST_KV) return;
  try {
    await env.FINQUEST_KV.put(KV_KEY, JSON.stringify(db));
  } catch (err) {
    console.error('Database save failed:', err && err.message);
  }
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

function createSession(store, ttl) {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const token = toHex(bytes);
  store[token] = { createdAt: Date.now(), expiresAt: Date.now() + ttl };
  for (const [k, v] of Object.entries(store)) {
    if (!v || v.expiresAt < Date.now()) delete store[k];
  }
  return token;
}

function authUser(request, db) {
  const token = parseCookies(request).fq_sid;
  if (!token) return null;
  const sess = db.sessions[token];
  if (!sess || sess.expiresAt < Date.now()) return null;
  return db.users.find((u) => u.id === sess.userId) || null;
}

function isAdmin(request, db) {
  const token = parseCookies(request).fq_vault;
  if (!token) return false;
  const sess = db.adminSessions[token];
  return !!(sess && sess.expiresAt >= Date.now());
}

/* ------------------------------------------------------------------ */
/* API: auth                                                           */
/* ------------------------------------------------------------------ */

async function apiAuth(request, pathname, db, store) {
  const method = request.method;

  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await readBody(request);
    const name = safeText(body.name, 40);
    const email = safeText(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';

    if (name.length < 2) return json({ error: 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।' }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: 'সঠিক ইমেইল দাও।' }, 400);
    if (password.length < 6 || password.length > 200) return json({ error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' }, 400);
    if (db.users.some((u) => u.email === email)) return json({ error: 'এই ইমেইলে অ্যাকাউন্ট আছে। লগইন করো।' }, 409);
    if (db.users.length >= 5000) return json({ error: 'এই মুহূর্তে নতুন অ্যাকাউন্ট বন্ধ।' }, 503);

    const user = await newUser(name, email, password);
    db.users.push(user);
    const token = createSession(db.sessions, SESSION_TTL);
    db.sessions[token].userId = user.id;
    store.dirty = true;
    return json({ user: publicUser(user), award: { xp: 20, leveledUp: false, level: 1 } }, 201, [makeCookie('fq_sid', token, SESSION_TTL)]);
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readBody(request);
    const email = safeText(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const user = db.users.find((u) => u.email === email);
    const ok = user && password && (await checkPassword(password, user.passSalt, user.passHash));
    if (!ok) return json({ error: 'ইমেইল বা পাসওয়ার্ড ঠিক নেই।' }, 401);
    user.lastLoginAt = new Date().toISOString();
    touchStreak(user);
    applyPenalties(user);
    const token = createSession(db.sessions, SESSION_TTL);
    db.sessions[token].userId = user.id;
    store.dirty = true;
    return json({ user: publicUser(user), award: null }, 200, [makeCookie('fq_sid', token, SESSION_TTL)]);
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    const token = parseCookies(request).fq_sid;
    if (token && db.sessions[token]) {
      delete db.sessions[token];
      store.dirty = true;
    }
    return json({ ok: true }, 200, [clearCookie('fq_sid')]);
  }

  return json({ error: 'Not found' }, 404);
}

/* ------------------------------------------------------------------ */
/* API: user data                                                      */
/* ------------------------------------------------------------------ */

function award(user, xp) {
  const before = levelFor(user.xp || 0);
  user.xp = Math.max(0, (user.xp || 0) + xp);
  const after = levelFor(user.xp);
  touchStreak(user);
  return { xp, leveledUp: after > before, level: after };
}

async function apiUser(request, pathname, db, store) {
  const user = authUser(request, db);
  if (!user) return json({ error: 'আগে লগইন করো।' }, 401);

  if (applyPenalties(user)) store.dirty = true;

  const method = request.method;
  const now = () => new Date().toISOString();

  if (method === 'GET' && pathname === '/api/me') {
    return json({ user: publicUser(user) });
  }

  // Monthly check-in: how much money I have (days 1–7, Dhaka time)
  if (method === 'POST' && pathname === '/api/checkin') {
    const body = await readBody(request);
    const today = dhakaDay();
    const month = today.slice(0, 7);
    const day = Number(today.slice(8, 10));
    const amount = amountOf(body.amount, { allowZero: true });
    if (day > 7) return json({ error: 'চেক-ইন শুধু মাসের ১–৭ তারিখে করা যায়।' }, 400);
    if (amount === null) return json({ error: 'সঠিক টাকার পরিমাণ লেখো।' }, 400);
    if (!Array.isArray(user.checkins)) user.checkins = [];
    let entry = user.checkins.find((c) => c.month === month);
    let xpGain = 0;
    if (entry) {
      entry.amount = amount; entry.updatedAt = now();
    } else {
      entry = { month, amount, day, createdAt: now() };
      user.checkins.push(entry);
      xpGain = CHECKIN_XP;
    }
    const a = award(user, xpGain);
    store.dirty = true;
    return json({ data: publicUser(user), award: a, checkin: entry });
  }

  // Global ranking by points
  if (method === 'GET' && pathname === '/api/leaderboard') {
    let changed = false;
    for (const usr of db.users) if (applyPenalties(usr)) changed = true;
    if (changed) store.dirty = true;
    const sorted = db.users.slice().sort((a, b) => (b.xp || 0) - (a.xp || 0) || ((b.streak && b.streak.count) || 0) - ((a.streak && a.streak.count) || 0) || String(a.createdAt).localeCompare(String(b.createdAt)));
    const leaders = sorted.slice(0, 60).map((usr, i) => ({
      rank: i + 1, id: usr.id, name: usr.name, avatar: usr.avatar || '', xp: usr.xp || 0, level: levelFor(usr.xp || 0),
      streak: (usr.streak && usr.streak.count) || 0, isMe: usr.id === user.id,
    }));
    const myIndex = sorted.findIndex((usr) => usr.id === user.id);
    const me = myIndex === -1 ? null : {
      rank: myIndex + 1, id: user.id, name: user.name, avatar: user.avatar || '', xp: user.xp || 0, level: levelFor(user.xp || 0),
      streak: (user.streak && user.streak.count) || 0, total: sorted.length, isMe: true,
    };
    return json({ leaders, me, total: sorted.length });
  }

  // ---------- Groups ----------
  if (method === 'GET' && pathname === '/api/groups') {
    const mine = (db.groups || []).filter((g) => g.members.some((m) => m.userId === user.id));
    mine.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return json({ groups: mine.map((g) => groupSummary(db, g, user)), limit: 20 });
  }

  if (method === 'POST' && pathname === '/api/groups') {
    const body = await readBody(request);
    const name = safeText(body.name, 60);
    const type = GROUP_TYPES.includes(body.type) ? body.type : 'অন্যান্য';
    const desc = safeText(body.desc, 160);
    const cycle = body.cycle === 'weekly' ? 'weekly' : 'monthly';
    const amount = body.amount === '' || body.amount === undefined || body.amount === null ? 0 : amountOf(body.amount, { allowZero: true });
    if (name.length < 2) return json({ error: 'গ্রুপের নাম লেখো (কমপক্ষে ২ অক্ষর)।' }, 400);
    if (amount === null) return json({ error: 'সঠিক টাকার পরিমাণ লেখো।' }, 400);
    const mineCount = (db.groups || []).filter((g) => g.leaderId === user.id).length;
    if (mineCount >= 10) return json({ error: 'সর্বোচ্চ ১০টি গ্রুপের লিডার হওয়া যায়।' }, 400);
    if ((db.groups || []).length >= 500) return json({ error: 'এই মুহূর্তে নতুন গ্রুপ তৈরি বন্ধ।' }, 503);
    const nowIso = now();
    const g = {
      id: uid('grp'), name, type, desc, code: groupCode(db), cycle, amount, leaderId: user.id,
      coLeaders: [], members: [{ userId: user.id, joinedAt: nowIso }], contributions: [], goals: [], dueNotes: [], logo: '',
      createdAt: nowIso, updatedAt: nowIso,
    };
    db.groups.push(g);
    const a = award(user, 15);
    store.dirty = true;
    return json({ group: groupDetail(db, g, user), award: a }, 201);
  }

  if (method === 'POST' && pathname === '/api/groups/join') {
    const body = await readBody(request);
    const code = safeText(body.code, 12).toUpperCase();
    const g = (db.groups || []).find((x) => x.code === code);
    if (!g) return json({ error: 'এই কোডে কোনো গ্রুপ পাওয়া যায়নি।' }, 404);
    if (!g.members.some((m) => m.userId === user.id)) {
      if (g.members.length >= 300) return json({ error: 'গ্রুপে সদস্য সংখ্যা পূর্ণ হয়ে গেছে।' }, 400);
      g.members.push({ userId: user.id, joinedAt: now() });
      g.updatedAt = now();
      store.dirty = true;
    }
    return json({ group: groupSummary(db, g, user), joined: true });
  }

  if (pathname.startsWith('/api/groups/')) {
    const parts = pathname.split('/');
    const gid = parts[3];
    const action = parts[4] || '';
    if (!isId(gid)) return json({ error: 'ভুল গ্রুপ আইডি।' }, 400);
    const g = (db.groups || []).find((x) => x.id === gid);
    if (!g) return json({ error: 'গ্রুপ পাওয়া যায়নি।' }, 404);
    if (!g.members.some((m) => m.userId === user.id)) return json({ error: 'এই গ্রুপের সদস্য নয়, তাই তথ্য দেখা যাবে না।' }, 403);
    const isLeader = g.leaderId === user.id;
    const isStaff = isLeader || (g.coLeaders || []).includes(user.id);
    const touchGroup = () => { g.updatedAt = now(); store.dirty = true; };

    if (method === 'GET' && action === '') return json({ group: groupDetail(db, g, user) });

    if (method === 'POST' && action === 'logo') {
      if (!isStaff) return json({ error: 'গ্রুপের লোগো শুধু লিডার বা কো-লিডার বদলাতে পারেন।' }, 403);
      const body = await readBody(request);
      const raw = body.logo;
      let logo = '';
      if (raw !== '' && raw !== null && raw !== undefined) {
        if (typeof raw !== 'string' || !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw) || raw.length > 240000) {
          return json({ error: 'লোগো ছবি সঠিক নয়। ছোট একটি ছবি বাছো।' }, 400);
        }
        logo = raw;
      }
      g.logo = logo;
      touchGroup();
      return json({ group: groupDetail(db, g, user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
    }

    if (method === 'POST' && action === 'contribution') {
      const body = await readBody(request);
      const targetId = body.userId && isId(body.userId) ? body.userId : user.id;
      if (targetId !== user.id && !isStaff) return json({ error: 'অন্যের জন্য টাকা শুধু লিডার বা কো-লিডার যোগ করতে পারবেন।' }, 403);
      if (!g.members.some((m) => m.userId === targetId)) return json({ error: 'এই সদস্য গ্রুপে নেই।' }, 400);
      const amount = amountOf(body.amount);
      if (amount === null) return json({ error: 'সঠিক টাকার পরিমাণ লেখো।' }, 400);
      const date = isDate(body.date) && body.date ? body.date : dhakaDay();
      const note = safeText(body.note, 80);
      const methodName = PAY_METHODS.includes(body.method) ? body.method : PAY_METHODS[0];
      if (g.contributions.length >= 5000) return json({ error: 'সংগ্রহের সীমা পূর্ণ।' }, 400);
      const entry = { id: uid('con'), userId: targetId, amount, date, note, method: methodName, recordedBy: user.id, createdAt: now() };
      g.contributions.push(entry);
      touchGroup();
      const a = award(user, 5);
      return json({ group: groupDetail(db, g, user), award: a, entry });
    }

    if (method === 'POST' && action === 'co-leader') {
      if (!isLeader) return json({ error: 'শুধু লিডার কো-লিডার বানাতে পারেন।' }, 403);
      const body = await readBody(request);
      const targetId = isId(body.userId) ? body.userId : '';
      if (!targetId || targetId === g.leaderId || !g.members.some((m) => m.userId === targetId)) return json({ error: 'সঠিক সদস্য বাছো।' }, 400);
      g.coLeaders = g.coLeaders || [];
      const on = body.on !== false;
      if (on && !g.coLeaders.includes(targetId)) g.coLeaders.push(targetId);
      if (!on) g.coLeaders = g.coLeaders.filter((x) => x !== targetId);
      touchGroup();
      return json({ group: groupDetail(db, g, user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
    }

    if (method === 'POST' && action === 'goal') {
      if (!isStaff) return json({ error: 'লক্ষ্য শুধু লিডার বা কো-লিডার তৈরি করতে পারেন।' }, 403);
      const body = await readBody(request);
      const title = safeText(body.title, 60);
      const target = amountOf(body.target);
      const deadline = isMonth(body.deadline) ? body.deadline : '';
      if (title.length < 2) return json({ error: 'লক্ষ্যের নাম লেখো।' }, 400);
      if (target === null) return json({ error: 'সঠিক লক্ষ্যমাত্রা লেখো।' }, 400);
      if (g.goals.length >= 20) return json({ error: 'সর্বোচ্চ ২০টি গ্রুপ লক্ষ্য রাখা যায়।' }, 400);
      g.goals.push({ id: uid('ggo'), title, target, saved: 0, deadline, createdBy: user.id, createdAt: now() });
      touchGroup();
      const a = award(user, 15);
      return json({ group: groupDetail(db, g, user), award: a });
    }

    if (method === 'POST' && action === 'goal-fund') {
      if (!isStaff) return json({ error: 'ফান্ড থেকে টাকা শুধু লিডার বা কো-লিডার যোগ করতে পারেন।' }, 403);
      const body = await readBody(request);
      const goal = g.goals.find((x) => x.id === (isId(body.goalId) ? body.goalId : ''));
      if (!goal) return json({ error: 'লক্ষ্য পাওয়া যায়নি।' }, 404);
      const amount = amountOf(body.amount, { allowZero: true });
      if (amount === null) return json({ error: 'সঠিক পরিমাণ লেখো।' }, 400);
      const collected = round2(g.contributions.reduce((s, c) => s + c.amount, 0));
      const allocated = round2(g.goals.reduce((s, x) => s + (x.saved || 0), 0));
      const free = round2(collected - allocated);
      if (amount > free + 1e-9) return json({ error: 'গ্রুপ ফান্ডে এত টাকা খালি নেই।' }, 400);
      goal.saved = round2(Math.min(goal.target, (goal.saved || 0) + amount));
      touchGroup();
      return json({ group: groupDetail(db, g, user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
    }

    if (method === 'POST' && action === 'reason') {
      const body = await readBody(request);
      const targetId = isId(body.userId) ? body.userId : user.id;
      if (targetId !== user.id && !isStaff) return json({ error: 'অন্যের কারণ শুধু লিডার বা কো-লিডার লিখতে পারেন।' }, 403);
      if (!g.members.some((m) => m.userId === targetId)) return json({ error: 'এই সদস্য গ্রুপে নেই।' }, 400);
      const text = safeText(body.text, 120);
      const periodKey = periodKeyFor(g.cycle, dhakaDay());
      g.dueNotes = g.dueNotes || [];
      g.dueNotes = g.dueNotes.filter((x) => !(x.userId === targetId && x.periodKey === periodKey));
      if (text) g.dueNotes.push({ userId: targetId, periodKey, text, updatedBy: user.id, updatedAt: now() });
      touchGroup();
      return json({ group: groupDetail(db, g, user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
    }

    if (method === 'POST' && action === 'leave') {
      if (isLeader) return json({ error: 'লিডার গ্রুপ ছাড়তে পারেন না।' }, 400);
      g.members = g.members.filter((m) => m.userId !== user.id);
      g.coLeaders = (g.coLeaders || []).filter((x) => x !== user.id);
      touchGroup();
      return json({ ok: true, award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
    }

    return json({ error: 'Not found' }, 404);
  }

  // Income entry: every time money comes in, add where it came from
  if (method === 'POST' && pathname === '/api/income') {
    const body = await readBody(request);
    const amount = amountOf(body.amount);
    const date = isDate(body.date) && body.date ? body.date : dhakaDay();
    const month = isMonth(body.month) ? body.month : date.slice(0, 7);
    if (amount === null) return json({ error: 'সঠিক টাকার পরিমাণ দাও।' }, 400);
    const source = safeText(body.source, 80);
    const note = safeText(body.note, 120);
    const method = PAY_METHODS.includes(body.method) ? body.method : '';
    if (!source) return json({ error: 'টাকা কোথা থেকে বা কার কাছ থেকে এলো, লেখো।' }, 400);
    const existing = user.incomes.filter((i) => i.month === month).length;
    const entry = { id: uid('inc'), month, date, amount, source, method, note, createdAt: now() };
    user.incomes.push(entry);
    if (user.incomes.length > 4000) user.incomes = user.incomes.slice(-4000);
    const a = award(user, existing === 0 ? 10 : 4);
    store.dirty = true;
    return json({ data: publicUser(user), award: a, entry }, 201);
  }

  if (method === 'DELETE' && pathname.startsWith('/api/income/')) {
    const id = pathname.slice('/api/income/'.length);
    if (!isId(id)) return json({ error: 'ভুল আইডি।' }, 400);
    const before = user.incomes.length;
    user.incomes = user.incomes.filter((i) => i.id !== id);
    if (user.incomes.length === before) return json({ error: 'আয়ের এন্ট্রি পাওয়া যায়নি।' }, 404);
    store.dirty = true;
    return json({ data: publicUser(user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
  }

  // Expenses
  if (method === 'POST' && pathname === '/api/expense') {
    const body = await readBody(request);
    const amount = amountOf(body.amount);
    const month = isMonth(body.month) ? body.month : dhakaDay().slice(0, 7);
    if (amount === null) return json({ error: 'সঠিক টাকার পরিমাণ দাও।' }, 400);
    const category = CATEGORIES.includes(body.category) ? body.category : 'অন্যান্য';
    const date = isDate(body.date) && body.date ? body.date : dhakaDay();
    const note = safeText(body.note, 80);
    const entry = { id: uid('exp'), month, amount, category, note, date, createdAt: now() };
    user.expenses.push(entry);
    if (user.expenses.length > 4000) user.expenses = user.expenses.slice(-4000);
    const a = award(user, 5);
    store.dirty = true;
    return json({ data: publicUser(user), award: a, entry }, 201);
  }

  if (method === 'DELETE' && pathname.startsWith('/api/expense/')) {
    const id = pathname.slice('/api/expense/'.length);
    if (!isId(id)) return json({ error: 'ভুল আইডি।' }, 400);
    const before = user.expenses.length;
    user.expenses = user.expenses.filter((e) => e.id !== id);
    if (user.expenses.length === before) return json({ error: 'খরচ পাওয়া যায়নি।' }, 404);
    store.dirty = true;
    return json({ data: publicUser(user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
  }

  // Savings (deposit / withdraw, optional goal link)
  if (method === 'POST' && pathname === '/api/saving') {
    const body = await readBody(request);
    const amount = amountOf(body.amount);
    const rawType = body.type === 'withdraw' ? 'withdraw' : 'deposit';
    const month = isMonth(body.month) ? body.month : dhakaDay().slice(0, 7);
    const note = safeText(body.note, 80);
    const goalId = isId(body.goalId) ? body.goalId : null;
    if (amount === null) return json({ error: 'সঠিক টাকার পরিমাণ দাও।' }, 400);

    let goal = null;
    if (goalId) {
      goal = user.goals.find((g) => g.id === goalId);
      if (!goal) return json({ error: 'লক্ষ্য পাওয়া যায়নি।' }, 404);
    }

    if (rawType === 'withdraw') {
      if (goal) {
        if (amount > goal.saved + 1e-9) return json({ error: 'লক্ষ্যে এত টাকা জমা নেই।' }, 400);
        goal.saved = round2(goal.saved - amount);
      } else {
        const total = user.savings.reduce((s, x) => s + (x.type === 'withdraw' ? -x.amount : x.amount), 0);
        if (amount > total + 1e-9) return json({ error: 'মোট সঞ্চয়ে এত টাকা নেই।' }, 400);
      }
    } else if (goal) {
      goal.saved = round2((goal.saved || 0) + amount);
    }

    const entry = { id: uid('sav'), month, amount, type: rawType, note, goalId, createdAt: now() };
    user.savings.push(entry);
    if (user.savings.length > 4000) user.savings = user.savings.slice(-4000);
    const xpGain = rawType === 'deposit' ? Math.max(1, Math.floor(amount / 100)) : 0;
    const a = award(user, xpGain);
    store.dirty = true;
    return json({ data: publicUser(user), award: a }, 201);
  }

  if (method === 'DELETE' && pathname.startsWith('/api/saving/')) {
    const id = pathname.slice('/api/saving/'.length);
    if (!isId(id)) return json({ error: 'ভুল আইডি।' }, 400);
    const entry = user.savings.find((s) => s.id === id);
    if (!entry) return json({ error: 'লেনদেন পাওয়া যায়নি।' }, 404);
    if (entry.goalId) {
      const goal = user.goals.find((g) => g.id === entry.goalId);
      if (goal) {
        goal.saved = round2(Math.max(0, goal.saved + (entry.type === 'withdraw' ? entry.amount : -entry.amount)));
      }
    }
    user.savings = user.savings.filter((s) => s.id !== id);
    store.dirty = true;
    return json({ data: publicUser(user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
  }

  // Debts / loans
  if (method === 'POST' && pathname === '/api/debt') {
    const body = await readBody(request);
    const amount = amountOf(body.amount);
    const type = body.type === 'borrowed' ? 'borrowed' : 'lent';
    const person = safeText(body.person, 50);
    const note = safeText(body.note, 80);
    const dueDate = isDate(body.dueDate) && body.dueDate ? body.dueDate : '';
    if (amount === null) return json({ error: 'সঠিক টাকার পরিমাণ দাও।' }, 400);
    if (person.length < 1) return json({ error: 'কার সাথে লেনদেন, নাম লিখো।' }, 400);
    const entry = { id: uid('dbt'), type, person, amount, paid: 0, dueDate, note, payments: [], createdAt: now() };
    user.debts.push(entry);
    const a = award(user, 10);
    store.dirty = true;
    return json({ data: publicUser(user), award: a }, 201);
  }

  if (method === 'POST' && pathname.startsWith('/api/debt/') && pathname.endsWith('/pay')) {
    const parts = pathname.split('/');
    const id = parts[3];
    if (!isId(id)) return json({ error: 'ভুল আইডি।' }, 400);
    const debt = user.debts.find((d) => d.id === id);
    if (!debt) return json({ error: 'ধার-দেনা পাওয়া যায়নি।' }, 404);
    const body = await readBody(request);
    const amount = amountOf(body.amount);
    if (amount === null) return json({ error: 'সঠিক টাকার পরিমাণ দাও।' }, 400);
    const remaining = round2(debt.amount - (debt.paid || 0));
    if (remaining <= 0) return json({ error: 'এটি আগেই শোধ হয়েছে।' }, 400);
    const applied = Math.min(amount, remaining);
    debt.paid = round2((debt.paid || 0) + applied);
    const cleared = debt.paid >= debt.amount - 1e-9;
    if (cleared) debt.paid = debt.amount;
    debt.updatedAt = now();
    if (!Array.isArray(debt.payments)) debt.payments = [];
    debt.payments.push({ id: uid('pay'), amount: applied, date: dhakaDay(), createdAt: debt.updatedAt });
    const a = award(user, 10 + (cleared ? 60 : 0));
    store.dirty = true;
    return json({ data: publicUser(user), award: a, cleared });
  }

  if (method === 'DELETE' && pathname.startsWith('/api/debt/')) {
    const id = pathname.slice('/api/debt/'.length);
    if (!isId(id)) return json({ error: 'ভুল আইডি।' }, 400);
    const before = user.debts.length;
    user.debts = user.debts.filter((d) => d.id !== id);
    if (user.debts.length === before) return json({ error: 'ধার-দেনা পাওয়া যায়নি।' }, 404);
    store.dirty = true;
    return json({ data: publicUser(user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
  }

  // Goals
  if (method === 'POST' && pathname === '/api/goal') {
    const body = await readBody(request);
    const title = safeText(body.title, 50);
    const target = amountOf(body.target);
    const deadline = isMonth(body.deadline) ? body.deadline : '';
    const icon = (GOAL_ICON_KEYS.includes(body.icon) || GOAL_ICONS.includes(body.icon)) ? body.icon : 'target';
    const color = GOAL_COLORS.includes(body.color) ? body.color : GOAL_COLORS[0];
    if (title.length < 2) return json({ error: 'লক্ষ্যের নাম লিখো।' }, 400);
    if (target === null) return json({ error: 'সঠিক লক্ষ্যমাত্রা দাও।' }, 400);
    if (user.goals.length >= 40) return json({ error: 'সর্বোচ্চ ৪০টি লক্ষ্য রাখা যায়।' }, 400);
    const goal = { id: uid('gol'), title, target, saved: 0, deadline, icon, color, createdAt: now() };
    user.goals.push(goal);
    const a = award(user, 25);
    store.dirty = true;
    return json({ data: publicUser(user), award: a }, 201);
  }

  if (method === 'DELETE' && pathname.startsWith('/api/goal/')) {
    const id = pathname.slice('/api/goal/'.length);
    if (!isId(id)) return json({ error: 'ভুল আইডি।' }, 400);
    const before = user.goals.length;
    user.goals = user.goals.filter((g) => g.id !== id);
    if (user.goals.length === before) return json({ error: 'লক্ষ্য পাওয়া যায়নি।' }, 404);
    // Keep the savings history but unlink it from the deleted goal.
    user.savings.forEach((s) => { if (s.goalId === id) s.goalId = null; });
    store.dirty = true;
    return json({ data: publicUser(user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
  }

  // Daily quests — server-verified, once per day each
  if (method === 'POST' && pathname === '/api/quest') {
    const body = await readBody(request);
    const today = dhakaDay();
    if (!user.quests || user.quests.date !== today || !user.quests.done || typeof user.quests.done !== 'object') {
      user.quests = { date: today, done: {} };
    }
    const done = user.quests.done;
    const id = safeText(body.id, 20);
    const QUESTS = { expense_today: 10, income_today: 10, note_today: 6, save_today: 10, review_today: 8 };
    if (!Object.prototype.hasOwnProperty.call(QUESTS, id)) return json({ error: 'ভুল টাস্ক।' }, 400);
    if (done[id]) return json({ error: 'এই টাস্ক আজ আগেই সম্পন্ন করেছ।' }, 400);
    const dhakaOf = (iso) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)); } catch (_) { return ''; } };
    const expToday = (user.expenses || []).filter((e) => e.date === today);
    const incToday = (user.incomes || []).filter((i) => (i.date || (isMonth(i.month) ? i.month + '-01' : '')) === today);
    const savToday = (user.savings || []).filter((s) => s.type === 'deposit' && dhakaOf(s.createdAt) === today);
    if (id === 'expense_today' && !expToday.length) return json({ error: 'আজকের অন্তত একটি খরচ যোগ করলে এই টাস্ক সম্পন্ন হবে।' }, 400);
    if (id === 'income_today' && !incToday.length) return json({ error: 'আজকের তারিখে একটি আয়ের এন্ট্রি দিলে এই টাস্ক সম্পন্ন হবে।' }, 400);
    if (id === 'note_today' && !expToday.some((e) => (e.note || '').trim().length > 0)) return json({ error: 'আজকের কোনো খরচে নোট বা কারণ লিখলে এই টাস্ক সম্পন্ন হবে।' }, 400);
    if (id === 'save_today' && !savToday.length) return json({ error: 'আজ সঞ্চয়ে কিছু জমা দিলে এই টাস্ক সম্পন্ন হবে।' }, 400);
    if (id === 'review_today') {
      const note = safeText(body.note, 200);
      if (note.length < 4) return json({ error: 'আজকের রিভিউতে অন্তত এক লাইন লেখো।' }, 400);
      if (!user.dayNotes || typeof user.dayNotes !== 'object') user.dayNotes = {};
      user.dayNotes[today] = note;
    }
    done[id] = now();
    const a = award(user, QUESTS[id]);
    store.dirty = true;
    return json({ data: publicUser(user), award: a, quest: id });
  }

  // Correction of an earlier month — earns points even when fixed next month
  if (method === 'POST' && pathname === '/api/correction') {
    const body = await readBody(request);
    const today = dhakaDay();
    const month = isMonth(body.month) ? body.month : '';
    const kind = ['expense', 'income', 'saving', 'note'].includes(body.kind) ? body.kind : 'note';
    const note = safeText(body.note, 160);
    let amount = 0;
    if (body.amount !== '' && body.amount !== undefined && body.amount !== null) {
      const n = amountOf(body.amount, { allowZero: true });
      if (n === null) return json({ error: 'সঠিক টাকার পরিমাণ লেখো।' }, 400);
      amount = n;
    }
    if (!month) return json({ error: 'কোন মাসের সংশোধন, সেটি বাছো।' }, 400);
    if (month >= today.slice(0, 7)) return json({ error: 'সংশোধন শুধু আগের মাসের জন্য করা যায়। এই মাসের ভুল এখনই এন্ট্রি মুছে ঠিক করো।' }, 400);
    if (note.length < 2) return json({ error: 'কী ভুল ছিল বা কী সংশোধন করলে, লেখো।' }, 400);
    if (!Array.isArray(user.corrections)) user.corrections = [];
    const count = user.corrections.filter((c) => c.month === month).length;
    if (count >= 8) return json({ error: 'এই মাসের জন্য সর্বোচ্চ ৮টি সংশোধন রাখা যায়।' }, 400);
    const entry = { id: uid('cor'), month, kind, amount, note, createdAt: now() };
    user.corrections.push(entry);
    if (user.corrections.length > 400) user.corrections = user.corrections.slice(-400);
    const a = award(user, count === 0 ? 20 : 8);
    store.dirty = true;
    return json({ data: publicUser(user), award: a, entry }, 201);
  }

  // Reset all data — start fresh
  if (method === 'POST' && pathname === '/api/reset') {
    user.incomes = [];
    user.expenses = [];
    user.savings = [];
    user.debts = [];
    user.goals = [];
    user.checkins = [];
    user.penalties = [];
    user.corrections = [];
    user.quests = { date: '', done: {} };
    user.dayNotes = {};
    db.groups = (db.groups || []).filter((g) => g.leaderId !== user.id);
    db.groups.forEach((g) => {
      g.members = g.members.filter((m) => m.userId !== user.id);
      g.coLeaders = (g.coLeaders || []).filter((x) => x !== user.id);
    });
    user.xp = 20;
    user.createdAt = now();
    user.streak = { count: 1, lastDay: dhakaDay() };
    store.dirty = true;
    return json({ data: publicUser(user), award: { xp: 0, leveledUp: false, level: 1 } });
  }

  // Profile (name and/or mascot style)
  if (method === 'PUT' && pathname === '/api/me') {
    const body = await readBody(request);
    let changed = false;
    if (typeof body.mascot === 'string' && /^[a-z0-9-]{1,24}$/.test(body.mascot)) { user.mascot = body.mascot; changed = true; }
    if (body.avatar !== undefined) {
      const av = normalizeAvatar(body.avatar);
      if (av === null) return json({ error: 'অ্যাভাটার সঠিক নয়। ছোট একটি ছবি বা ইমোজি বাছো।' }, 400);
      user.avatar = av; changed = true;
    }
    if (body.name !== undefined) {
      const name = safeText(body.name, 40);
      if (name.length < 2) return json({ error: 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।' }, 400);
      user.name = name; changed = true;
    }
    if (!changed) return json({ error: 'কিছু বদলাওনি।' }, 400);
    store.dirty = true;
    return json({ data: publicUser(user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
  }

  return json({ error: 'Not found' }, 404);
}

/* ------------------------------------------------------------------ */
/* API: admin vault                                                    */
/* ------------------------------------------------------------------ */

function summarizeUser(u) {
  const income = (u.incomes || []).reduce((s, x) => s + x.amount, 0);
  const expense = (u.expenses || []).reduce((s, x) => s + x.amount, 0);
  const savings = (u.savings || []).reduce((s, x) => s + (x.type === 'withdraw' ? -x.amount : x.amount), 0);
  const lent = (u.debts || []).filter((d) => d.type === 'lent').reduce((s, d) => s + Math.max(0, d.amount - (d.paid || 0)), 0);
  const borrowed = (u.debts || []).filter((d) => d.type === 'borrowed').reduce((s, d) => s + Math.max(0, d.amount - (d.paid || 0)), 0);
  const goalTarget = (u.goals || []).reduce((s, g) => s + g.target, 0);
  const goalSaved = (u.goals || []).reduce((s, g) => s + (g.saved || 0), 0);
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt || null,
    xp: u.xp || 0,
    level: levelFor(u.xp || 0),
    streak: (u.streak && u.streak.count) || 0,
    counts: {
      expenses: (u.expenses || []).length,
      goals: (u.goals || []).length,
      debts: (u.debts || []).length,
      savings: (u.savings || []).length,
    },
    totals: {
      income: round2(income),
      expense: round2(expense),
      savings: round2(savings),
      lent: round2(lent),
      borrowed: round2(borrowed),
      goalTarget: round2(goalTarget),
      goalSaved: round2(goalSaved),
    },
  };
}

async function apiAdmin(request, pathname, env, db, store) {
  const method = request.method;
  const adminKey = env.FINQUEST_ADMIN_KEY || 'finquest-5142';

  if (method === 'POST' && pathname === '/api/admin/login') {
    const body = await readBody(request);
    const key = typeof body.key === 'string' ? body.key : '';
    if (!safeEqual(key, adminKey)) {
      await new Promise((r) => setTimeout(r, 350));
      return json({ error: 'গোপন কোড ঠিক নেই।' }, 401);
    }
    const token = createSession(db.adminSessions, ADMIN_TTL);
    store.dirty = true;
    return json({ ok: true }, 200, [makeCookie('fq_vault', token, ADMIN_TTL)]);
  }

  if (method === 'POST' && pathname === '/api/admin/logout') {
    const token = parseCookies(request).fq_vault;
    if (token && db.adminSessions[token]) {
      delete db.adminSessions[token];
      store.dirty = true;
    }
    return json({ ok: true }, 200, [clearCookie('fq_vault')]);
  }

  if (method === 'GET' && pathname === '/api/admin/session') {
    return json({ admin: isAdmin(request, db) });
  }

  if (!isAdmin(request, db)) return json({ error: 'অ্যাডমিন প্রবেশ প্রয়োজন।' }, 401);

  if (method === 'GET' && pathname === '/api/admin/overview') {
    const users = db.users.map(summarizeUser);
    const today = dhakaDay();
    const stats = {
      users: users.length,
      totalSavings: round2(users.reduce((s, u) => s + u.totals.savings, 0)),
      totalExpense: round2(users.reduce((s, u) => s + u.totals.expense, 0)),
      totalIncome: round2(users.reduce((s, u) => s + u.totals.income, 0)),
      goals: users.reduce((s, u) => s + u.counts.goals, 0),
      groups: (db.groups || []).length,
      activeToday: db.users.filter((u) => u.streak && u.streak.lastDay === today).length,
    };
    users.sort((a, b) => (b.lastLoginAt || '').localeCompare(a.lastLoginAt || ''));
    return json({ stats, users, announcement: db.announcement });
  }

  if (method === 'GET' && pathname.startsWith('/api/admin/user/')) {
    const id = pathname.slice('/api/admin/user/'.length);
    if (!isId(id)) return json({ error: 'ভুল আইডি।' }, 400);
    const user = db.users.find((u) => u.id === id);
    if (!user) return json({ error: 'ইউজার পাওয়া যায়নি।' }, 404);
    return json({ user: Object.assign(publicUser(user), { summary: summarizeUser(user) }) });
  }

  if (method === 'DELETE' && pathname.startsWith('/api/admin/user/')) {
    const id = pathname.slice('/api/admin/user/'.length);
    if (!isId(id)) return json({ error: 'ভুল আইডি।' }, 400);
    const before = db.users.length;
    db.users = db.users.filter((u) => u.id !== id);
    if (db.users.length === before) return json({ error: 'ইউজার পাওয়া যায়নি।' }, 404);
    for (const [token, sess] of Object.entries(db.sessions)) {
      if (sess.userId === id) delete db.sessions[token];
    }
    store.dirty = true;
    return json({ ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/announcement') {
    const body = await readBody(request);
    const text = safeText(body.text, 240);
    const active = body.active === true;
    if (active && text.length < 2) return json({ error: 'ঘোষণার লেখা দাও।' }, 400);
    db.announcement = { text, active, updatedAt: new Date().toISOString() };
    store.dirty = true;
    return json({ announcement: db.announcement });
  }

  return json({ error: 'Not found' }, 404);
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

export async function onRequest(context) {
  const { request, env } = context;
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url).pathname);
  } catch (_) {
    return new Response('Bad request', { status: 400 });
  }

  const store = { dirty: false };
  const db = await loadDb(env);

  try {
    let res;
    if (pathname === '/api/announcement' && request.method === 'GET') {
      res = json({ announcement: db.announcement && db.announcement.active ? { text: db.announcement.text } : null });
    } else if (pathname.startsWith('/api/auth/')) {
      res = await apiAuth(request, pathname, db, store);
    } else if (pathname.startsWith('/api/admin/')) {
      res = await apiAdmin(request, pathname, env, db, store);
    } else {
      res = await apiUser(request, pathname, db, store);
    }
    if (store.dirty) await saveDb(env, db);
    return res;
  } catch (err) {
    const status = err && err.status ? err.status : 500;
    if (status >= 500) console.error('Request error:', err && err.stack);
    return json({ error: status === 500 ? 'সার্ভারে সমস্যা হয়েছে। আবার চেষ্টা করো।' : err.message }, status);
  }
}
