/* ================================================================
   FINQUEST — Group collection PDF export (client-side, no libs)
   Renders a clean report on canvas (Bengali font supported), then
   wraps JPEG pages into a real PDF file.
   ================================================================ */
(() => {
  'use strict';
  const FQ = window.FQ;
  if (!FQ) return;
  const { fmtMoney, bn, pl, dateLabel, monthLabel, esc, dateISO, DHAKA_TZ } = FQ;
  const tr = (v) => (window.FQ_I18N && window.FQ_I18N.isEn() ? window.FQ_I18N.t(v == null ? '' : String(v)) : (v == null ? '' : String(v)));

  function jpegBytes(canvas) {
    const b64 = canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function pdfFromJpegs(imgs) {
    const enc = new TextEncoder();
    const chunks = [];
    let len = 0;
    const offs = [];
    const put = (u8) => { chunks.push(u8); len += u8.length; };
    const puts = (s) => put(enc.encode(s));
    puts('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const n = imgs.length;
    const PW = 595.28, PH = 841.89;
    const total = 2 + n * 3;
    const addObj = (id, body) => { offs[id] = len; puts(`${id} 0 obj\n${body}\nendobj\n`); };
    const kids = [];
    for (let i = 0; i < n; i++) kids.push(`${3 + i * 3} 0 R`);
    addObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    addObj(2, `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${n} >>`);
    for (let i = 0; i < n; i++) {
      const img = imgs[i];
      const pid = 3 + i * 3, cid = pid + 1, iid = pid + 2;
      const content = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
      addObj(pid, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${iid} 0 R >> >> /Contents ${cid} 0 R >>`);
      addObj(cid, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
      offs[iid] = len;
      puts(`${iid} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`);
      put(img.bytes);
      puts('\nendstream\nendobj\n');
    }
    const xref = len;
    puts(`xref\n0 ${total + 1}\n0000000000 65535 f \n`);
    for (let id = 1; id <= total; id++) puts(`${String(offs[id]).padStart(10, '0')} 00000 n \n`);
    puts(`trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    const out = new Uint8Array(len);
    let p = 0;
    for (const c of chunks) { out.set(c, p); p += c.length; }
    return out;
  }

  async function downloadGroupPdf(g) {
    if (!g) return;
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (_) { /* ignore */ }
    const W = 1240, H = 1754, M = 84;
    const pages = [];
    let cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    let ctx = cv.getContext('2d');
    let y = 0;
    const FONT = '"Hind Siliguri","Noto Sans Bengali",sans-serif';
    const bg = () => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); };
    const newPage = () => { pages.push(cv); cv = document.createElement('canvas'); cv.width = W; cv.height = H; ctx = cv.getContext('2d'); bg(); y = M; };
    const txt = (t, x, yy, size = 24, weight = 500, color = '#12203a', align = 'left') => {
      ctx.font = `${weight} ${size}px ${FONT}`;
      ctx.fillStyle = color; ctx.textAlign = align;
      ctx.fillText(tr(t), x, yy);
      ctx.textAlign = 'left';
    };
    const box = (x, yy, w, h, r, fill, stroke) => {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, yy, w, h, r);
      else ctx.rect(x, yy, w, h);
      ctx.fillStyle = fill; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
    };
    const line = (x1, y1, x2, y2, color, w = 1.5) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); };

    /* ---------- page 1 header ---------- */
    bg();
    const grad = ctx.createLinearGradient(0, 0, W, 250);
    grad.addColorStop(0, '#07101f'); grad.addColorStop(1, '#13223f');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, 250);
    ctx.fillStyle = '#b9ff3f'; ctx.fillRect(0, 246, W, 6);
    txt('FINQUEST', M, 92, 36, 700, '#b9ff3f');
    txt('গ্রুপ কালেকশন রিপোর্ট', M, 158, 54, 700, '#ffffff');
    txt(`${g.name} · ${g.type} · কোড ${g.code}`, M, 206, 28, 500, '#c7d6f5');
    let stamp = '';
    try { stamp = new Intl.DateTimeFormat(window.FQ_I18N && window.FQ_I18N.isEn() ? 'en-GB' : 'bn-BD', { timeZone: DHAKA_TZ, dateStyle: 'long', timeStyle: 'short' }).format(new Date()); } catch (_) { stamp = new Date().toISOString().slice(0, 16); }
    txt(`তৈরি: ${stamp}`, W - M, 100, 22, 500, '#9fb2d6', 'right');
    y = 310;

    /* ---------- summary tiles ---------- */
    const tiles = [
      ['মোট সংগ্রহ', fmtMoney(g.collected), '#2c7a12'],
      ['এই সময়ের আদায়', fmtMoney(g.thisPeriod), '#0a6a86'],
      ['সদস্য সংখ্যা', `${pl(g.members.length)} জন`, '#12203a'],
      ['বাকি আছে', `${pl(g.members.filter((m) => m.due > 0).length)} জন`, '#b45309'],
    ];
    const tw = (W - 2 * M - 3 * 18) / 4;
    tiles.forEach((t, i) => {
      const x = M + i * (tw + 18);
      box(x, y, tw, 128, 18, '#f4f8f0', '#dbe6d3');
      txt(t[0], x + 20, y + 44, 22, 500, '#5b6b82');
      txt(t[1], x + 20, y + 94, 34, 700, t[2]);
    });
    y += 170;

    txt('গ্রুপের তথ্য', M, y + 8, 30, 700, '#12203a');
    y += 44;
    const leaders = g.coLeaders.length ? g.coLeaders.map((c) => c.name).join(', ') : 'নেই';
    txt(`লিডার: ${g.leader.name}`, M, y, 24, 500, '#33465f');
    txt(`কো-লিডার: ${leaders}`, M + 430, y, 24, 500, '#33465f');
    txt(`চাঁদার ধরন: ${g.cycleLabel}${g.amount > 0 ? ' · ' + fmtMoney(g.amount) + ' প্রতি সদস্য' : ''}`, M + 800, y, 24, 500, '#33465f');
    y += 34;
    if (g.desc) { txt(`বিবরণ: ${g.desc}`, M, y, 23, 500, '#5b6b82'); y += 32; }
    txt(`লক্ষ্যের ফান্ড: বরাদ্দ ${fmtMoney(g.allocated)} · খালি ${fmtMoney(g.free)}`, M, y, 23, 500, '#5b6b82');
    y += 46;

    /* ---------- members table ---------- */
    const drawTableHead = () => {
      box(M, y, W - 2 * M, 54, 10, '#12203a');
      txt('#', M + 16, y + 36, 22, 600, '#ffffff');
      txt('সদস্যের নাম', M + 72, y + 36, 22, 600, '#ffffff');
      txt('ভূমিকা', M + 400, y + 36, 22, 600, '#ffffff');
      txt('এই সময়ের হিসাব', M + 590, y + 36, 22, 600, '#ffffff');
      txt('মোট জমা', M + 750, y + 36, 22, 600, '#ffffff');
      txt('বাকি', M + 930, y + 36, 22, 600, '#ffffff');
      y += 62;
    };
    txt('সদস্য তালিকা ও বকেয়া', M, y, 30, 700, '#12203a');
    y += 26;
    drawTableHead();
    const members = g.members.slice().sort((a, b) => {
      const order = { leader: 0, 'co-leader': 1, member: 2 };
      return order[a.role] - order[b.role] || b.totalPaid - a.totalPaid;
    });
    members.forEach((m, i) => {
      const rh = m.reason ? 84 : 62;
      if (y + rh > H - 110) { newPage(); drawTableHead(); }
      if (i % 2 === 0) box(M, y, W - 2 * M, rh, 0, '#f6f9f4');
      const role = m.role === 'leader' ? 'লিডার' : m.role === 'co-leader' ? 'কো-লিডার' : 'সদস্য';
      txt(bn(i + 1), M + 20, y + 40, 22, 500, '#5b6b82');
      txt(m.name, M + 72, y + 40, 23, 600, '#12203a');
      if (m.reason) txt(`কারণ: ${m.reason}`, M + 72, y + 70, 19, 500, '#b45309');
      txt(role, M + 400, y + 40, 22, 500, m.role === 'leader' ? '#2c7a12' : m.role === 'co-leader' ? '#0a6a86' : '#5b6b82');
      txt(fmtMoney(m.paidThis), M + 590, y + 40, 22, 500, '#12203a');
      txt(fmtMoney(m.totalPaid), M + 750, y + 40, 22, 600, '#12203a');
      txt(m.due > 0 ? fmtMoney(m.due) : 'সম্পন্ন', M + 930, y + 40, 22, 600, m.due > 0 ? '#c2410c' : '#2c7a12');
      line(M, y + rh, W - M, y + rh, '#e3ebdf', 1);
      y += rh;
    });
    y += 34;

    /* ---------- collections log + goals (new page) ---------- */
    newPage();
    txt('সংগ্রহের বিস্তারিত তালিকা', M, y + 4, 30, 700, '#12203a');
    y += 30;
    if (!g.contributions.length) {
      txt('এখনো কোনো টাকা জমা হয়নি।', M, y + 34, 24, 500, '#5b6b82');
      y += 70;
    } else {
      g.contributions.forEach((c, i) => {
        const rh = 76;
        if (y + rh > H - 110) { newPage(); txt('সংগ্রহের বিস্তারিত তালিকা (চলমান)', M, y + 4, 28, 700, '#12203a'); y += 34; }
        if (i % 2 === 0) box(M, y, W - 2 * M, rh, 0, '#f6f9f4');
        txt(bn(i + 1), M + 20, y + 34, 21, 500, '#5b6b82');
        txt(c.name, M + 72, y + 34, 23, 600, '#12203a');
        txt(`+${fmtMoney(c.amount)}`, W - M - 20, y + 34, 24, 700, '#2c7a12', 'right');
        txt(`${dateLabel(c.date)} · ${c.method}${c.note ? ' · ' + c.note : ''}`, M + 72, y + 64, 19, 500, '#5b6b82');
        const by = c.recordedBy !== c.userId ? `লিখেছেন: ${c.recordedByName}` : '';
        txt(by, W - M - 20, y + 64, 18, 500, '#7a8aa0', 'right');
        line(M, y + rh, W - M, y + rh, '#e3ebdf', 1);
        y += rh;
      });
    }
    y += 40;

    txt('গ্রুপের লক্ষ্য', M, y + 4, 30, 700, '#12203a');
    y += 30;
    if (!g.goals.length) {
      txt('গ্রুপের কোনো লক্ষ্য তৈরি করা হয়নি।', M, y + 34, 24, 500, '#5b6b82');
      y += 70;
    } else {
      g.goals.forEach((goal) => {
        if (y + 120 > H - 110) { newPage(); txt('গ্রুপের লক্ষ্য (চলমান)', M, y + 4, 28, 700, '#12203a'); y += 34; }
        const pct = Math.max(0, Math.min(100, Math.round((goal.saved / Math.max(1, goal.target)) * 100)));
        txt(goal.title, M, y + 30, 25, 600, '#12203a');
        txt(`${fmtMoney(goal.saved)} / ${fmtMoney(goal.target)} (${pl(pct)}%)${goal.deadline ? ' · ' + monthLabel(goal.deadline) : ''}`, M, y + 60, 21, 500, '#5b6b82');
        box(M, y + 74, W - 2 * M, 16, 8, '#e6eee1');
        if (pct > 0) box(M, y + 74, Math.max(16, (W - 2 * M) * pct / 100), 16, 8, '#3e9a1a');
        y += 122;
      });
    }

    /* ---------- footers ---------- */
    const totalPages = pages.length + 1;
    pages.push(cv);
    pages.forEach((p, idx) => {
      const c2 = p.getContext('2d');
      c2.font = `500 19px ${FONT}`;
      c2.fillStyle = '#8b9ab0';
      c2.textAlign = 'left';
      c2.fillText(tr(`FINQUEST · ${g.name} · গ্রুপ কালেকশন রিপোর্ট`), M, H - 44);
      c2.textAlign = 'right';
      c2.fillText(tr(`পৃষ্ঠা ${pl(idx + 1)} / ${pl(totalPages)}`), W - M, H - 44);
      c2.textAlign = 'left';
      c2.strokeStyle = '#e3ebdf'; c2.lineWidth = 1.5;
      c2.beginPath(); c2.moveTo(M, H - 70); c2.lineTo(W - M, H - 70); c2.stroke();
    });

    const imgs = pages.map((p) => ({ bytes: jpegBytes(p), w: p.width, h: p.height }));
    const pdf = pdfFromJpegs(imgs);
    const blob = new Blob([pdf], { type: 'application/pdf' });
    const safeName = String(g.name || 'group').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 40);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `FINQUEST-${safeName}-report.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    FQ.toast('PDF ডাউনলোড শুরু হয়েছে!', 'success', 2400);
  }

  /* ================================================================
     MONTHLY SUMMARY PDF (income, expense, saving, corrections)
     ================================================================ */
  async function downloadMonthPdf(month) {
    if (!/^\d{4}-\d{2}$/.test(month || '')) return;
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (_) { /* ignore */ }
    const user = FQ.u();
    const ms = FQ.monthStats(month);
    const label = monthLabel(month);
    const incs = FQ.incomeEntries(month).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const exps = (ms.expList || []).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    const corrs = (user.corrections || []).filter((c) => c.month === month);
    const rate = ms.income > 0 ? Math.round((ms.netSaving / ms.income) * 100) : 0;

    const W = 1240, H = 1754, M = 84;
    const pages = [];
    let cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    let ctx = cv.getContext('2d');
    let y = 0;
    const FONT = '"Hind Siliguri","Noto Sans Bengali",sans-serif';
    const bg = () => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); };
    const newPage = () => { pages.push(cv); cv = document.createElement('canvas'); cv.width = W; cv.height = H; ctx = cv.getContext('2d'); bg(); y = M; };
    const txt = (t, x, yy, size = 24, weight = 500, color = '#12203a', align = 'left') => {
      ctx.font = `${weight} ${size}px ${FONT}`;
      ctx.fillStyle = color; ctx.textAlign = align;
      ctx.fillText(tr(t), x, yy);
      ctx.textAlign = 'left';
    };
    const box = (x, yy, w, h, r, fill, stroke) => {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, yy, w, h, r);
      else ctx.rect(x, yy, w, h);
      ctx.fillStyle = fill; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
    };
    const line = (x1, y1, x2, y2, color, w = 1.5) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); };
    const wrap = (text, maxW, size, weight = 500) => {
      ctx.font = `${weight} ${size}px ${FONT}`;
      const words = tr(text).split(/\s+/).filter(Boolean);
      const lines = [];
      let cur = '';
      words.forEach((wd) => {
        const probe = cur ? cur + ' ' + wd : wd;
        if (ctx.measureText(probe).width > maxW && cur) { lines.push(cur); cur = wd; } else { cur = probe; }
      });
      if (cur) lines.push(cur);
      return lines.length ? lines : [''];
    };
    const ensure = (h, contTitle) => { if (y + h > H - 110) { newPage(); if (contTitle) { txt(contTitle + ' (চলমান)', M, y + 4, 28, 700, '#12203a'); y += 38; } } };

    const KIND = { expense: 'খরচের ভুল', income: 'আয়ের ভুল', saving: 'সঞ্চয়ের ভুল', note: 'অন্য নোট' };
    const catTotals = {};
    exps.forEach((e) => { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount; });
    const catSorted = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
    const catSum = catSorted.reduce((s, [, v]) => s + v, 0);

    /* header */
    bg();
    const grad = ctx.createLinearGradient(0, 0, W, 250);
    grad.addColorStop(0, '#07101f'); grad.addColorStop(1, '#13223f');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, 250);
    ctx.fillStyle = '#b9ff3f'; ctx.fillRect(0, 246, W, 6);
    txt('FINQUEST', M, 92, 36, 700, '#b9ff3f');
    txt('মাসিক সামারি', M, 158, 54, 700, '#ffffff');
    txt(`${label} · ${user.name || ''}`, M, 206, 28, 500, '#c7d6f5');
    let stamp = '';
    try { stamp = new Intl.DateTimeFormat(window.FQ_I18N && window.FQ_I18N.isEn() ? 'en-GB' : 'bn-BD', { timeZone: DHAKA_TZ, dateStyle: 'long', timeStyle: 'short' }).format(new Date()); } catch (_) { stamp = new Date().toISOString().slice(0, 16); }
    txt(`তৈরি: ${stamp}`, W - M, 100, 22, 500, '#9fb2d6', 'right');
    y = 310;

    /* tiles */
    const tiles = [
      ['মোট আয়', fmtMoney(ms.income), '#2c7a12'],
      ['মোট খরচ', fmtMoney(ms.expense), '#c2223f'],
      ['নিট সঞ্চয়', fmtMoney(ms.netSaving), '#0a6a86'],
      ['হাতে আছে', fmtMoney(ms.remaining), ms.remaining < 0 ? '#c2223f' : '#12203a'],
      ['সঞ্চয়ের হার', `${pl(Math.max(0, rate))}%`, rate >= 20 ? '#2c7a12' : '#b45309'],
    ];
    const tw = (W - 2 * M - 4 * 16) / 5;
    tiles.forEach((t, i) => {
      const x = M + i * (tw + 16);
      box(x, y, tw, 122, 18, '#f4f8f0', '#dbe6d3');
      txt(t[0], x + 16, y + 42, 20, 500, '#5b6b82');
      txt(t[1], x + 16, y + 90, 30, 700, t[2]);
    });
    y += 164;

    /* category breakdown */
    txt('খরচের বিভাজন', M, y + 4, 30, 700, '#12203a');
    y += 44;
    if (!catSorted.length) {
      txt('এই মাসে কোনো খরচ যোগ করা হয়নি।', M, y + 26, 24, 500, '#5b6b82');
      y += 62;
    } else {
      catSorted.forEach(([cat, val], i) => {
        ensure(58, 'খরচের বিভাজন');
        if (i % 2 === 0) box(M, y - 22, W - 2 * M, 48, 8, '#f6f9f4');
        txt(cat, M + 14, y + 10, 23, 600, '#12203a');
        const pct = Math.round((val / Math.max(1, catSum)) * 100);
        const barW = 420;
        box(M + 300, y - 8, barW, 14, 7, '#e6eee1');
        if (pct > 0) box(M + 300, y - 8, Math.max(14, (barW * pct) / 100), 14, 7, '#3e9a1a');
        txt(`${pl(pct)}%`, M + 745, y + 10, 22, 500, '#5b6b82');
        txt(fmtMoney(val), W - M - 14, y + 10, 23, 700, '#12203a', 'right');
        y += 54;
      });
    }
    y += 26;

    /* income sources */
    ensure(120, 'আয়ের উৎস');
    txt('আয়ের উৎস', M, y + 4, 30, 700, '#12203a');
    y += 44;
    if (!incs.length) {
      txt('এই মাসে কোনো আয় যোগ করা হয়নি।', M, y + 26, 24, 500, '#5b6b82');
      y += 62;
    } else {
      incs.forEach((it) => {
        const noteLines = wrap(`${dateLabel(it.date || (it.month + '-01'))}${it.method ? ' · ' + it.method : ''}${it.note ? ' · ' + it.note : ''}`, W - 2 * M - 300, 19, 500);
        const rh = 40 + Math.min(2, noteLines.length) * 26;
        ensure(rh + 10, 'আয়ের উৎস');
        txt(it.source || 'আয়', M + 14, y + 10, 23, 600, '#12203a');
        txt(`+${fmtMoney(it.amount)}`, W - M - 14, y + 10, 24, 700, '#2c7a12', 'right');
        noteLines.slice(0, 2).forEach((ln, k) => txt(ln, M + 14, y + 38 + k * 25, 19, 500, '#5b6b82'));
        line(M, y + rh - 12, W - M, y + rh - 12, '#e3ebdf', 1);
        y += rh;
      });
      txt(`মোট আয়: ${fmtMoney(ms.income)}`, W - M, y + 6, 23, 700, '#2c7a12', 'right');
      y += 44;
    }
    y += 22;

    /* corrections */
    ensure(110, 'সংশোধন নোট');
    txt('সংশোধন নোট (আগের মাসের ভুলের সংশোধন)', M, y + 4, 28, 700, '#12203a');
    y += 44;
    if (!corrs.length) {
      txt('এই মাসের জন্য কোনো সংশোধন নোট নেই।', M, y + 26, 23, 500, '#5b6b82');
      y += 58;
    } else {
      corrs.forEach((c) => {
        const lines = wrap(c.note, W - 2 * M - 60, 21, 500);
        const rh = 50 + Math.min(3, lines.length) * 27;
        ensure(rh + 10, 'সংশোধন নোট');
        box(M, y - 20, W - 2 * M, rh - 10, 12, '#fff7e8', '#f0d9ae');
        txt(`${KIND[c.kind] || 'সংশোধন'}${c.amount ? ' · ' + fmtMoney(c.amount) : ''}`, M + 18, y + 10, 23, 700, '#8a5600');
        txt(dateLabel((c.createdAt || '').slice(0, 10)), W - M - 18, y + 10, 19, 500, '#7a8aa0', 'right');
        lines.slice(0, 3).forEach((ln, k) => txt(ln, M + 18, y + 40 + k * 26, 21, 500, '#33465f'));
        y += rh;
      });
    }
    y += 22;

    /* expense list */
    ensure(120, 'খরচের তালিকা');
    txt(`খরচের তালিকা (${pl(exps.length)}টি)`, M, y + 4, 30, 700, '#12203a');
    y += 46;
    if (!exps.length) {
      txt('এই মাসে কোনো খরচ নেই।', M, y + 26, 24, 500, '#5b6b82');
      y += 60;
    } else {
      exps.forEach((e, i) => {
        const sub = `${dateLabel(e.date)} · ${e.category}${e.note ? ' · ' + e.note : ''}`;
        const subLines = wrap(sub, W - 2 * M - 240, 19, 500);
        const rh = 34 + Math.min(2, subLines.length) * 25;
        ensure(rh + 10, 'খরচের তালিকা');
        if (i % 2 === 0) box(M, y - 22, W - 2 * M, rh, 0, '#f6f9f4');
        txt(e.note || e.category, M + 14, y + 8, 23, 600, '#12203a');
        txt(`−${fmtMoney(e.amount)}`, W - M - 14, y + 8, 24, 700, '#c2223f', 'right');
        subLines.slice(0, 2).forEach((ln, k) => txt(ln, M + 14, y + 34 + k * 24, 19, 500, '#5b6b82'));
        y += rh;
      });
      txt(`মোট খরচ: ${fmtMoney(ms.expense)}`, W - M, y + 10, 23, 700, '#c2223f', 'right');
      y += 46;
    }

    /* footers */
    const totalPages = pages.length + 1;
    pages.push(cv);
    pages.forEach((p, idx) => {
      const c2 = p.getContext('2d');
      c2.font = `500 19px ${FONT}`;
      c2.fillStyle = '#8b9ab0';
      c2.textAlign = 'left';
      c2.fillText(tr(`FINQUEST · ${label} · মাসিক সামারি`), M, H - 44);
      c2.textAlign = 'right';
      c2.fillText(tr(`পৃষ্ঠা ${pl(idx + 1)} / ${pl(totalPages)}`), W - M, H - 44);
      c2.textAlign = 'left';
      c2.strokeStyle = '#e3ebdf'; c2.lineWidth = 1.5;
      c2.beginPath(); c2.moveTo(M, H - 70); c2.lineTo(W - M, H - 70); c2.stroke();
    });

    const imgs = pages.map((p) => ({ bytes: jpegBytes(p), w: p.width, h: p.height }));
    const pdf = pdfFromJpegs(imgs);
    const blob = new Blob([pdf], { type: 'application/pdf' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `FINQUEST-monthly-${month}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    FQ.toast('মাসিক সামারি PDF ডাউনলোড শুরু হয়েছে!', 'success', 2400);
  }

  window.__fqDownloadPdf = downloadGroupPdf;
  window.__fqMonthlyPdf = downloadMonthPdf;
})();
