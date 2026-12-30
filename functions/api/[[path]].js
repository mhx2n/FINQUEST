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

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const enc = new TextEncoder();
const te = new TextDecoder();

function defaultDb() {
  return { users: [], sessions: {}, adminSessions: {}, announcement: { text: '', active: false, updatedAt: null } };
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
    incomes: user.incomes || [],
    expenses: user.expenses || [],
    savings: user.savings || [],
    debts: user.debts || [],
    goals: user.goals || [],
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

  const method = request.method;
  const now = () => new Date().toISOString();

  if (method === 'GET' && pathname === '/api/me') {
    return json({ user: publicUser(user) });
  }

  // Income for a month (upsert)
  if (method === 'POST' && pathname === '/api/income') {
    const body = await readBody(request);
    const month = body.month;
    const amount = amountOf(body.amount, { allowZero: true });
    if (!isMonth(month)) return json({ error: 'সঠিক মাস দাও।' }, 400);
    if (amount === null) return json({ error: 'সঠিক টাকার পরিমাণ দাও।' }, 400);
    const note = safeText(body.note, 80);
    const entry = user.incomes.find((i) => i.month === month);
    let xpGain = 0;
    if (amount === 0) {
      user.incomes = user.incomes.filter((i) => i.month !== month);
    } else if (entry) {
      entry.amount = amount;
      entry.note = note;
      entry.updatedAt = now();
    } else {
      user.incomes.push({ id: uid('inc'), month, amount, note, createdAt: now() });
      xpGain = 10;
    }
    const a = award(user, xpGain);
    store.dirty = true;
    return json({ data: publicUser(user), award: a });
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
    const entry = { id: uid('dbt'), type, person, amount, paid: 0, dueDate, note, createdAt: now() };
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
    const icon = GOAL_ICONS.includes(body.icon) ? body.icon : '🎯';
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

  // Profile
  if (method === 'PUT' && pathname === '/api/me') {
    const body = await readBody(request);
    const name = safeText(body.name, 40);
    if (name.length < 2) return json({ error: 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।' }, 400);
    user.name = name;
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
