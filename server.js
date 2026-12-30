'use strict';

/*
 * FINQUEST server — zero dependencies.
 * Serves the app, a JSON API, and a secret admin vault route.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 3002);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const ADMIN_SECRET_PATH = '/' + (process.env.FINQUEST_ADMIN_PATH || 'fx-vault-7q2').replace(/^\/+/, '');
const ADMIN_KEY = process.env.FINQUEST_ADMIN_KEY || 'finquest-5142';
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;

const CATEGORIES = ['খাবার', 'যাতায়াত', 'বাসা/ভাড়া', 'বিল', 'শিক্ষা', 'স্বাস্থ্য', 'বিনোদন', 'কেনাকাটা', 'পরিবার', 'অন্যান্য'];
const GOAL_COLORS = ['#b8ff3d', '#4de8ff', '#8f7bff', '#ffc857', '#ff6b81', '#35e0a1'];
const GOAL_ICONS = ['🎯', '🏠', '🚗', '✈️', '🎓', '💻', '📱', '💍', '🏥', '🛡️', '🌴', '🎮'];

/* ------------------------------------------------------------------ */
/* Database                                                            */
/* ------------------------------------------------------------------ */

function defaultDb() {
  return { users: [], sessions: {}, adminSessions: {}, announcement: { text: '', active: false, updatedAt: null } };
}

let db = defaultDb();
let saveTimer = null;

function loadDb() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      db = Object.assign(defaultDb(), raw);
      if (!Array.isArray(db.users)) db.users = [];
    } else {
      saveDb();
    }
  } catch (err) {
    console.error('Database load failed, starting fresh:', err.message);
    db = defaultDb();
  }
}

function saveDb() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  } catch (err) {
    console.error('Database save failed:', err.message);
  }
}

function queueSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveDb();
  }, 120);
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const uid = (prefix) => prefix + '_' + crypto.randomBytes(8).toString('hex');
const isId = (v) => typeof v === 'string' && /^[a-z]+_[a-f0-9]{16}$/.test(v);
const round2 = (n) => Math.round(n * 100) / 100;

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function makePassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashPassword(password, salt) };
}

function checkPassword(password, salt, hash) {
  const a = Buffer.from(hashPassword(password, salt), 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function serverDay() {
  // Business day in Bangladesh time.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function todayDhaka() {
  return serverDay();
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

function newUser(name, email, password) {
  const pw = makePassword(password);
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
    streak: { count: 1, lastDay: serverDay() },
    incomes: [],
    expenses: [],
    savings: [],
    debts: [],
    goals: [],
  };
}

function touchStreak(user) {
  const today = serverDay();
  const s = user.streak || (user.streak = { count: 0, lastDay: null });
  if (s.lastDay === today) return;
  const yesterday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(Date.now() - 86400000));
  s.count = s.lastDay === yesterday ? (s.count || 0) + 1 : 1;
  s.lastDay = today;
}

/* ------------------------------------------------------------------ */
/* HTTP helpers                                                        */
/* ------------------------------------------------------------------ */

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie;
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

function setCookie(res, name, value, maxAgeMs) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
  ];
  if (process.env.NODE_ENV === 'production' && process.env.FINQUEST_SECURE === '1') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearCookie(res, name) {
  res.setHeader('Set-Cookie', `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 256 * 1024) {
        reject(Object.assign(new Error('Body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {});
      } catch (_) {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    req.on('error', (e) => reject(e));
  });
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

function createSession(store, ttl) {
  const token = crypto.randomBytes(32).toString('hex');
  store[token] = { createdAt: Date.now(), expiresAt: Date.now() + ttl };
  // prune expired
  for (const [k, v] of Object.entries(store)) {
    if (!v || v.expiresAt < Date.now()) delete store[k];
  }
  return token;
}

function authUser(req) {
  const token = parseCookies(req).fq_sid;
  if (!token) return null;
  const sess = db.sessions[token];
  if (!sess || sess.expiresAt < Date.now()) return null;
  const user = db.users.find((u) => u.id === sess.userId);
  return user || null;
}

function isAdmin(req) {
  const token = parseCookies(req).fq_vault;
  if (!token) return false;
  const sess = db.adminSessions[token];
  if (!sess || sess.expiresAt < Date.now()) return false;
  return true;
}

/* ------------------------------------------------------------------ */
/* API: auth                                                           */
/* ------------------------------------------------------------------ */

async function apiAuth(req, res, pathname) {
  if (req.method === 'POST' && pathname === '/api/auth/register') {
    const body = await readBody(req);
    const name = safeText(body.name, 40);
    const email = safeText(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';

    if (name.length < 2) return json(res, 400, { error: 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(res, 400, { error: 'সঠিক ইমেইল দাও।' });
    if (password.length < 6 || password.length > 200) return json(res, 400, { error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    if (db.users.some((u) => u.email === email)) return json(res, 409, { error: 'এই ইমেইলে অ্যাকাউন্ট আছে। লগইন করো।' });
    if (db.users.length >= 5000) return json(res, 503, { error: 'এই মুহূর্তে নতুন অ্যাকাউন্ট বন্ধ।' });

    const user = newUser(name, email, password);
    db.users.push(user);
    const token = createSession(db.sessions, SESSION_TTL);
    db.sessions[token].userId = user.id;
    setCookie(res, 'fq_sid', token, SESSION_TTL);
    queueSave();
    return json(res, 201, { user: publicUser(user), award: { xp: 20, leveledUp: false, level: 1 } });
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const body = await readBody(req);
    const email = safeText(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const user = db.users.find((u) => u.email === email);
    if (!user || !password || !checkPassword(password, user.passSalt, user.passHash)) {
      return json(res, 401, { error: 'ইমেইল বা পাসওয়ার্ড ঠিক নেই।' });
    }
    user.lastLoginAt = new Date().toISOString();
    touchStreak(user);
    const token = createSession(db.sessions, SESSION_TTL);
    db.sessions[token].userId = user.id;
    setCookie(res, 'fq_sid', token, SESSION_TTL);
    queueSave();
    return json(res, 200, { user: publicUser(user), award: null });
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const token = parseCookies(req).fq_sid;
    if (token) delete db.sessions[token];
    clearCookie(res, 'fq_sid');
    queueSave();
    return json(res, 200, { ok: true });
  }

  return json(res, 404, { error: 'Not found' });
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

async function apiUser(req, res, pathname) {
  const user = authUser(req);
  if (!user) return json(res, 401, { error: 'আগে লগইন করো।' });

  const method = req.method;

  if (method === 'GET' && pathname === '/api/me') {
    return json(res, 200, { user: publicUser(user) });
  }

  // Income for a month (upsert)
  if (method === 'POST' && pathname === '/api/income') {
    const body = await readBody(req);
    const month = body.month;
    const amount = amountOf(body.amount, { allowZero: true });
    if (!isMonth(month)) return json(res, 400, { error: 'সঠিক মাস দাও।' });
    if (amount === null) return json(res, 400, { error: 'সঠিক টাকার পরিমাণ দাও।' });
    const note = safeText(body.note, 80);
    let entry = user.incomes.find((i) => i.month === month);
    let xpGain = 0;
    if (amount === 0) {
      user.incomes = user.incomes.filter((i) => i.month !== month);
    } else if (entry) {
      entry.amount = amount;
      entry.note = note;
      entry.updatedAt = new Date().toISOString();
    } else {
      user.incomes.push({ id: uid('inc'), month, amount, note, createdAt: new Date().toISOString() });
      xpGain = 10;
    }
    const a = award(user, xpGain);
    queueSave();
    return json(res, 200, { data: publicUser(user), award: a });
  }

  // Expenses
  if (method === 'POST' && pathname === '/api/expense') {
    const body = await readBody(req);
    const amount = amountOf(body.amount);
    const month = isMonth(body.month) ? body.month : todayDhaka().slice(0, 7);
    if (amount === null) return json(res, 400, { error: 'সঠিক টাকার পরিমাণ দাও।' });
    const category = CATEGORIES.includes(body.category) ? body.category : 'অন্যান্য';
    const date = isDate(body.date) && body.date ? body.date : todayDhaka();
    const note = safeText(body.note, 80);
    const entry = { id: uid('exp'), month, amount, category, note, date, createdAt: new Date().toISOString() };
    user.expenses.push(entry);
    if (user.expenses.length > 4000) user.expenses = user.expenses.slice(-4000);
    const a = award(user, 5);
    queueSave();
    return json(res, 201, { data: publicUser(user), award: a, entry });
  }

  if (method === 'DELETE' && pathname.startsWith('/api/expense/')) {
    const id = pathname.slice('/api/expense/'.length);
    if (!isId(id)) return json(res, 400, { error: 'ভুল আইডি।' });
    const before = user.expenses.length;
    user.expenses = user.expenses.filter((e) => e.id !== id);
    if (user.expenses.length === before) return json(res, 404, { error: 'খরচ পাওয়া যায়নি।' });
    queueSave();
    return json(res, 200, { data: publicUser(user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
  }

  // Savings (deposit / withdraw, optional goal link)
  if (method === 'POST' && pathname === '/api/saving') {
    const body = await readBody(req);
    const amount = amountOf(body.amount);
    const rawType = body.type === 'withdraw' ? 'withdraw' : 'deposit';
    const month = isMonth(body.month) ? body.month : todayDhaka().slice(0, 7);
    const note = safeText(body.note, 80);
    const goalId = isId(body.goalId) ? body.goalId : null;
    if (amount === null) return json(res, 400, { error: 'সঠিক টাকার পরিমাণ দাও।' });

    let goal = null;
    if (goalId) {
      goal = user.goals.find((g) => g.id === goalId);
      if (!goal) return json(res, 404, { error: 'লক্ষ্য পাওয়া যায়নি।' });
    }

    if (rawType === 'withdraw') {
      if (goal) {
        if (amount > goal.saved + 1e-9) return json(res, 400, { error: 'লক্ষ্যে এত টাকা জমা নেই।' });
        goal.saved = round2(goal.saved - amount);
      } else {
        const total = user.savings.reduce((s, x) => s + (x.type === 'withdraw' ? -x.amount : x.amount), 0);
        if (amount > total + 1e-9) return json(res, 400, { error: 'মোট সঞ্চয়ে এত টাকা নেই।' });
      }
    } else if (goal) {
      goal.saved = round2((goal.saved || 0) + amount);
    }

    const entry = { id: uid('sav'), month, amount, type: rawType, note, goalId, createdAt: new Date().toISOString() };
    user.savings.push(entry);
    if (user.savings.length > 4000) user.savings = user.savings.slice(-4000);
    const xpGain = rawType === 'deposit' ? Math.max(1, Math.floor(amount / 100)) : 0;
    const a = award(user, xpGain);
    queueSave();
    return json(res, 201, { data: publicUser(user), award: a });
  }

  if (method === 'DELETE' && pathname.startsWith('/api/saving/')) {
    const id = pathname.slice('/api/saving/'.length);
    if (!isId(id)) return json(res, 400, { error: 'ভুল আইডি।' });
    const entry = user.savings.find((s) => s.id === id);
    if (!entry) return json(res, 404, { error: 'লেনদেন পাওয়া যায়নি।' });
    if (entry.goalId) {
      const goal = user.goals.find((g) => g.id === entry.goalId);
      if (goal) {
        goal.saved = round2(Math.max(0, goal.saved + (entry.type === 'withdraw' ? entry.amount : -entry.amount)));
      }
    }
    user.savings = user.savings.filter((s) => s.id !== id);
    queueSave();
    return json(res, 200, { data: publicUser(user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
  }

  // Debts / loans
  if (method === 'POST' && pathname === '/api/debt') {
    const body = await readBody(req);
    const amount = amountOf(body.amount);
    const type = body.type === 'borrowed' ? 'borrowed' : 'lent';
    const person = safeText(body.person, 50);
    const note = safeText(body.note, 80);
    const dueDate = isDate(body.dueDate) && body.dueDate ? body.dueDate : '';
    if (amount === null) return json(res, 400, { error: 'সঠিক টাকার পরিমাণ দাও।' });
    if (person.length < 1) return json(res, 400, { error: 'কার সাথে লেনদেন, নাম লিখো।' });
    const entry = { id: uid('dbt'), type, person, amount, paid: 0, dueDate, note, createdAt: new Date().toISOString() };
    user.debts.push(entry);
    const a = award(user, 10);
    queueSave();
    return json(res, 201, { data: publicUser(user), award: a });
  }

  if (method === 'POST' && pathname.startsWith('/api/debt/') && pathname.endsWith('/pay')) {
    const parts = pathname.split('/');
    const id = parts[3];
    if (!isId(id)) return json(res, 400, { error: 'ভুল আইডি।' });
    const debt = user.debts.find((d) => d.id === id);
    if (!debt) return json(res, 404, { error: 'ধার-দেনা পাওয়া যায়নি।' });
    const body = await readBody(req);
    const amount = amountOf(body.amount);
    if (amount === null) return json(res, 400, { error: 'সঠিক টাকার পরিমাণ দাও।' });
    const remaining = round2(debt.amount - (debt.paid || 0));
    if (remaining <= 0) return json(res, 400, { error: 'এটি আগেই শোধ হয়েছে।' });
    const applied = Math.min(amount, remaining);
    debt.paid = round2((debt.paid || 0) + applied);
    const cleared = debt.paid >= debt.amount - 1e-9;
    if (cleared) debt.paid = debt.amount;
    debt.updatedAt = new Date().toISOString();
    const a = award(user, 10 + (cleared ? 60 : 0));
    queueSave();
    return json(res, 200, { data: publicUser(user), award: a, cleared });
  }

  if (method === 'DELETE' && pathname.startsWith('/api/debt/')) {
    const id = pathname.slice('/api/debt/'.length);
    if (!isId(id)) return json(res, 400, { error: 'ভুল আইডি।' });
    const before = user.debts.length;
    user.debts = user.debts.filter((d) => d.id !== id);
    if (user.debts.length === before) return json(res, 404, { error: 'ধার-দেনা পাওয়া যায়নি।' });
    queueSave();
    return json(res, 200, { data: publicUser(user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
  }

  // Goals
  if (method === 'POST' && pathname === '/api/goal') {
    const body = await readBody(req);
    const title = safeText(body.title, 50);
    const target = amountOf(body.target);
    const deadline = isMonth(body.deadline) ? body.deadline : '';
    const icon = GOAL_ICONS.includes(body.icon) ? body.icon : '🎯';
    const color = GOAL_COLORS.includes(body.color) ? body.color : GOAL_COLORS[0];
    if (title.length < 2) return json(res, 400, { error: 'লক্ষ্যের নাম লিখো।' });
    if (target === null) return json(res, 400, { error: 'সঠিক লক্ষ্যমাত্রা দাও।' });
    if (user.goals.length >= 40) return json(res, 400, { error: 'সর্বোচ্চ ৪০টি লক্ষ্য রাখা যায়।' });
    const goal = { id: uid('gol'), title, target, saved: 0, deadline, icon, color, createdAt: new Date().toISOString() };
    user.goals.push(goal);
    const a = award(user, 25);
    queueSave();
    return json(res, 201, { data: publicUser(user), award: a });
  }

  if (method === 'DELETE' && pathname.startsWith('/api/goal/')) {
    const id = pathname.slice('/api/goal/'.length);
    if (!isId(id)) return json(res, 400, { error: 'ভুল আইডি।' });
    const before = user.goals.length;
    user.goals = user.goals.filter((g) => g.id !== id);
    if (user.goals.length === before) return json(res, 404, { error: 'লক্ষ্য পাওয়া যায়নি।' });
    // Keep the savings history but unlink it from the deleted goal.
    user.savings.forEach((s) => { if (s.goalId === id) s.goalId = null; });
    queueSave();
    return json(res, 200, { data: publicUser(user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
  }

  // Profile
  if (method === 'PUT' && pathname === '/api/me') {
    const body = await readBody(req);
    const name = safeText(body.name, 40);
    if (name.length < 2) return json(res, 400, { error: 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।' });
    user.name = name;
    queueSave();
    return json(res, 200, { data: publicUser(user), award: { xp: 0, leveledUp: false, level: levelFor(user.xp) } });
  }

  return json(res, 404, { error: 'Not found' });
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

async function apiAdmin(req, res, pathname) {
  const method = req.method;

  if (method === 'POST' && pathname === '/api/admin/login') {
    const body = await readBody(req);
    const key = typeof body.key === 'string' ? body.key : '';
    const a = Buffer.from(key);
    const b = Buffer.from(ADMIN_KEY);
    const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!ok) {
      await new Promise((r) => setTimeout(r, 350));
      return json(res, 401, { error: 'গোপন কোড ঠিক নেই।' });
    }
    const token = createSession(db.adminSessions, 12 * 60 * 60 * 1000);
    setCookie(res, 'fq_vault', token, 12 * 60 * 60 * 1000);
    queueSave();
    return json(res, 200, { ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/logout') {
    const token = parseCookies(req).fq_vault;
    if (token) delete db.adminSessions[token];
    clearCookie(res, 'fq_vault');
    queueSave();
    return json(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/admin/session') {
    return json(res, 200, { admin: isAdmin(req) });
  }

  if (!isAdmin(req)) return json(res, 401, { error: 'অ্যাডমিন প্রবেশ প্রয়োজন।' });

  if (method === 'GET' && pathname === '/api/admin/overview') {
    const users = db.users.map(summarizeUser);
    const stats = {
      users: users.length,
      totalSavings: round2(users.reduce((s, u) => s + u.totals.savings, 0)),
      totalExpense: round2(users.reduce((s, u) => s + u.totals.expense, 0)),
      totalIncome: round2(users.reduce((s, u) => s + u.totals.income, 0)),
      goals: users.reduce((s, u) => s + u.counts.goals, 0),
      activeToday: 0,
    };
    const today = serverDay();
    stats.activeToday = db.users.filter((u) => u.streak && u.streak.lastDay === today).length;
    users.sort((a, b) => (b.lastLoginAt || '').localeCompare(a.lastLoginAt || ''));
    return json(res, 200, { stats, users, announcement: db.announcement });
  }

  if (method === 'GET' && pathname.startsWith('/api/admin/user/')) {
    const id = pathname.slice('/api/admin/user/'.length);
    if (!isId(id)) return json(res, 400, { error: 'ভুল আইডি।' });
    const user = db.users.find((u) => u.id === id);
    if (!user) return json(res, 404, { error: 'ইউজার পাওয়া যায়নি।' });
    return json(res, 200, { user: Object.assign(publicUser(user), { summary: summarizeUser(user) }) });
  }

  if (method === 'DELETE' && pathname.startsWith('/api/admin/user/')) {
    const id = pathname.slice('/api/admin/user/'.length);
    if (!isId(id)) return json(res, 400, { error: 'ভুল আইডি।' });
    const before = db.users.length;
    db.users = db.users.filter((u) => u.id !== id);
    if (db.users.length === before) return json(res, 404, { error: 'ইউজার পাওয়া যায়নি।' });
    for (const [token, sess] of Object.entries(db.sessions)) {
      if (sess.userId === id) delete db.sessions[token];
    }
    queueSave();
    return json(res, 200, { ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/announcement') {
    const body = await readBody(req);
    const text = safeText(body.text, 240);
    const active = body.active === true;
    if (active && text.length < 2) return json(res, 400, { error: 'ঘোষণার লেখা দাও।' });
    db.announcement = { text, active, updatedAt: new Date().toISOString() };
    queueSave();
    return json(res, 200, { announcement: db.announcement });
  }

  return json(res, 404, { error: 'Not found' });
}

/* ------------------------------------------------------------------ */
/* Static files                                                        */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function sendFile(req, res, filePath, cache) {
  fs.readFile(filePath, (err, buf) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const etag = '"' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16) + '"';
    if (!cache && req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-cache' });
      return res.end();
    }
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': buf.length,
      'Cache-Control': 'no-cache',
      ETag: etag,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
    });
    res.end(buf);
  });
}

function serveStatic(req, res, pathname) {
  if (pathname === ADMIN_SECRET_PATH || pathname === ADMIN_SECRET_PATH + '/') {
    return sendFile(req, res, path.join(PUBLIC_DIR, 'admin.html'), false);
  }
  if (pathname === '/' || pathname === '/index.html') {
    return sendFile(req, res, path.join(PUBLIC_DIR, 'index.html'), false);
  }
  // Known asset names only — no directory traversal.
  if (!/^\/[a-zA-Z0-9._-]+\.(css|js|svg|png|ico|woff2)$/.test(pathname)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404');
  }
  const filePath = path.join(PUBLIC_DIR, path.basename(pathname));
  return sendFile(req, res, filePath, false);
}

/* ------------------------------------------------------------------ */
/* Server                                                              */
/* ------------------------------------------------------------------ */

loadDb();

const server = http.createServer(async (req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (_) {
    res.writeHead(400);
    return res.end('Bad request');
  }

  try {
    if (pathname.startsWith('/api/')) {
      if (pathname === '/api/announcement' && req.method === 'GET') {
        return json(res, 200, { announcement: db.announcement && db.announcement.active ? { text: db.announcement.text } : null });
      }
      if (pathname.startsWith('/api/auth/')) return await apiAuth(req, res, pathname);
      if (pathname.startsWith('/api/admin/')) return await apiAdmin(req, res, pathname);
      return await apiUser(req, res, pathname);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return json(res, 405, { error: 'Method not allowed' });
    }
    return serveStatic(req, res, pathname);
  } catch (err) {
    const status = err && err.status ? err.status : 500;
    if (status >= 500) console.error('Request error:', err);
    if (!res.headersSent) json(res, status, { error: status === 500 ? 'সার্ভারে সমস্যা হয়েছে। আবার চেষ্টা করো।' : err.message });
    else res.end();
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`FINQUEST running on http://0.0.0.0:${PORT}`);
  console.log(`Admin vault path: ${ADMIN_SECRET_PATH}`);
});
