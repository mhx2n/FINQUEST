/* ================================================================
   FINQUEST — Groups & community collections
   Leader, co-leaders, invite code/link, members, dues + reasons,
   contributions, member ranking, group goals, PDF export.
   ================================================================ */
(() => {
  'use strict';
  const FQ = window.FQ;
  const ext = window.__fqExt;
  if (!FQ || !ext) return;
  const { state, api, toast, handleAward, openModal, openConfirm, ico, esc, fmtMoney, bn, pl, dateLabel, monthLabel, addDays, dateISO } = FQ;
  const { $, $$, raceSVG, placeRacers, iconify } = ext;
  const GROUP_TYPES = ['ক্লাব', 'ক্লাস', 'সংগঠন', 'ব্যবসা', 'চ্যারিটি', 'মাহফিল', 'অন্যান্য'];
  const PAY_METHODS = ['হাতে নগদ', 'বিকাশ', 'নগদ', 'রকেট', 'ব্যাংক', 'অন্যান্য'];
  const ROLE_LABEL = { leader: 'লিডার', 'co-leader': 'কো-লিডার', member: 'সদস্য' };
  const cycleWord = (g) => (g.cycle === 'weekly' ? 'সপ্তাহ' : 'মাস');
  const GROUP_KEY = 'fq_group_v1';

  /* ---------------- logo helpers ---------------- */
  function groupAvatarHTML(g, cls = '') {
    const hasLogo = !!(g && g.logo);
    return `<span class="group-avatar ${cls} ${hasLogo ? 'has-logo' : ''}">${hasLogo ? `<img class="group-logo-img" src="${esc(g.logo)}" alt="${esc((g && g.name) || 'গ্রুপের লোগো')}">` : ico('group')}</span>`;
  }
  function compressGroupLogo(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type || '')) { reject(new Error('ছবি ফাইল বাছো।')); return; }
      if (file.size > 8 * 1024 * 1024) { reject(new Error('ছবিটি ৮ MB-এর ছোট হতে হবে।')); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const S = 256;
          const c = document.createElement('canvas');
          c.width = S; c.height = S;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, S, S);
          const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          const side = Math.min(w, h);
          ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, S, S);
          const out = c.toDataURL('image/jpeg', 0.84);
          URL.revokeObjectURL(url);
          resolve(out);
        } catch (e) { URL.revokeObjectURL(url); reject(new Error('ছবিটি প্রসেস করা যায়নি।')); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ছবিটি খোলা যায়নি। অন্য ছবি চেষ্টা করো।')); };
      img.src = url;
    });
  }

  /* ---------------- data ---------------- */
  async function loadGroups() {
    if (!state.user) return;
    try {
      const res = await api('/api/groups');
      state.groups = res.groups || [];
      renderGroups();
    } catch (_) { /* ignore */ }
  }
  async function openGroup(id, tab) {
    try {
      const res = await api('/api/groups/' + id);
      state.group = res.group;
      state.groupTab = tab || 'members';
      try { localStorage.setItem(GROUP_KEY, JSON.stringify({ id: state.group.id, tab: state.groupTab })); } catch (_) { /* ignore */ }
      renderGroups();
      FQ.applyTabUI(state.tab);
      FQ.renderAll();
      FQ.applyTabUI(state.tab);
    } catch (ex) { toast(ex.message, 'error', 3000); }
  }
  async function groupPost(path, body, success, btn) {
    if (btn) btn.disabled = true;
    try {
      const res = await api(path, { method: 'POST', body });
      if (res.data) state.user = res.data;
      if (res.award) handleAward(res.award);
      if (res.group) state.group = res.group;
      if (success) toast(success, 'success', 2400);
      await loadGroups();
      if (state.group) { try { const fresh = await api('/api/groups/' + state.group.id); state.group = fresh.group; } catch (_) { /* keep */ } }
      FQ.renderAll();
      return res;
    } catch (ex) {
      toast(ex.message, 'error', 3200);
      return null;
    } finally { if (btn) btn.disabled = false; }
  }
  async function refreshGroupsQuiet() {
    try { state.groups = (await api('/api/groups')).groups || []; } catch (_) { /* ignore */ }
    renderGroups();
  }

  /* ---------------- list view ---------------- */
  function groupCard(g) {
    const role = g.myRole === 'leader' ? 'লিডার' : g.myRole === 'co-leader' ? 'কো-লিডার' : 'সদস্য';
    return `<div class="group-card">
      <div class="group-card-top">
        ${groupAvatarHTML(g, 'sm')}
        <div class="group-card-title"><b>${esc(g.name)}</b><small>${esc(g.type)} · লিডার ${esc(g.leaderName)}</small></div>
        <span class="role-pill ${g.myRole === 'leader' ? 'leader' : g.myRole === 'co-leader' ? 'co' : ''}">${ico(g.myRole === 'leader' ? 'crown' : g.myRole === 'co-leader' ? 'shield' : 'users')} ${role}</span>
      </div>
      ${g.desc ? `<p class="group-card-desc">${esc(g.desc)}</p>` : ''}
      <div class="group-card-stats">
        <div><small>মোট সংগ্রহ</small><b class="lime">${fmtMoney(g.collected)}</b></div>
        <div><small>সদস্য</small><b>${pl(g.members)} জন</b></div>
        <div><small>লক্ষ্য</small><b>${pl(g.goals)}টি</b></div>
        <div><small>কোড</small><b class="code">${esc(g.code)}</b></div>
      </div>
      <div class="group-card-foot">
        <span class="pill ${g.cycle === 'weekly' ? 'cyan' : ''}">${g.cycle === 'weekly' ? 'সাপ্তাহিক' : 'মাসিক'}${g.amount > 0 ? ' · ' + fmtMoney(g.amount) + ' / সদস্য' : ''}</span>
        <button type="button" class="btn btn-primary btn-sm" data-gact="open" data-gid="${g.id}">গ্রুপ খোলো ${ico('arrow')}</button>
      </div>
    </div>`;
  }
  function groupsListHTML() {
    const list = state.groups || [];
    return `
      <div class="group-intro card">
        <div class="gi-copy">
          <span class="gi-ico">${ico('users')}</span>
          <div><b>একসাথে টাকা তোলা, স্বচ্ছ হিসাব</b>
          <small>গ্রুপ বানিয়ে লিডার হও, কোড বা লিংক শেয়ার করে সদস্য যোগ করাও। কে কত দিয়েছে, কে বাকি — সব এক জায়গায়। শুধু গ্রুপের সদস্যরাই গ্রুপের তথ্য দেখতে পাবে।</small></div>
        </div>
        <div class="gi-actions">
          <button type="button" class="btn btn-primary" data-action="open-create-group">${ico('plus')} নতুন গ্রুপ বানাও</button>
          <button type="button" class="btn btn-ghost" data-action="open-join-group">${ico('copyLink')} কোড দিয়ে যোগ হও</button>
        </div>
      </div>
      ${list.length ? `<div class="groups-grid">${list.map(groupCard).join('')}</div>`
        : `<div class="card"><div class="empty"><span class="empty-ico">${ico('users')}</span><b>তুমি এখনো কোনো গ্রুপে নেই</b><small>ক্লাব, ক্লাস, চ্যারিটি বা মাহফিলের জন্য একটি গ্রুপ বানাও — অথবা বন্ধুর কোড দিয়ে যোগ হও।</small><div class="empty-actions"><button type="button" class="btn btn-primary btn-sm" data-action="open-create-group">${ico('plus')} নতুন গ্রুপ</button><button type="button" class="btn btn-ghost btn-sm" data-action="open-join-group">কোড দিয়ে যোগ হও</button></div></div></div>`}`;
  }

  /* ---------------- detail view ---------------- */
  function inviteLink(code) {
    const base = location.origin + '/';
    return base + '?group=' + encodeURIComponent(code);
  }
  function rolePill(role) {
    return `<span class="role-pill ${role === 'leader' ? 'leader' : role === 'co-leader' ? 'co' : ''}">${ico(role === 'leader' ? 'crown' : role === 'co-leader' ? 'shield' : 'users')} ${ROLE_LABEL[role] || 'সদস্য'}</span>`;
  }
  function membersTab(g) {
    const meId = FQ.u().id;
    const dueMembers = g.members.filter((m) => m.due > 0);
    return `
      ${g.amount > 0 && dueMembers.length ? `<div class="group-due-banner">${ico('alert')} এই ${cycleWord(g)}ে <b>${pl(dueMembers.length)} জন</b> বাকি আছে — ${esc(dueMembers.map((m) => m.name).join(', '))}</div>` : ''}
      <div class="gm-list">${g.members.slice().sort((a, b) => {
        const order = { leader: 0, 'co-leader': 1, member: 2 };
        return order[a.role] - order[b.role] || b.totalPaid - a.totalPaid;
      }).map((m) => `
        <div class="gm-row ${m.id === meId ? 'me' : ''}">
          <span class="gm-avatar">${window.__fqAvatarInner ? window.__fqAvatarInner(m) : esc((m.name || '?').trim().charAt(0).toUpperCase())}</span>
          <div class="gm-main">
            <b>${esc(m.name)} ${m.id === meId ? '<em class="you-tag">তুমি</em>' : ''} ${rolePill(m.role)}</b>
            <small>এই ${cycleWord(g)}ে ${fmtMoney(m.paidThis)} · মোট জমা ${fmtMoney(m.totalPaid)}${m.due > 0 ? ` · <span class="due-txt">বাকি ${fmtMoney(m.due)}</span>` : (g.amount > 0 ? ' · <span class="ok-txt">✓ পরিশোধ</span>' : '')}</small>
            ${m.due > 0 && m.reason ? `<span class="gm-reason">${ico('alert')} কারণ: ${esc(m.reason)}</span>` : ''}
          </div>
          <div class="gm-actions">
            ${g.isLeader && m.role !== 'leader' ? `<button type="button" class="icon-btn ${m.role === 'co-leader' ? 'on' : ''}" data-gact="coleader" data-uid="${m.id}" data-on="${m.role === 'co-leader' ? '0' : '1'}" title="${m.role === 'co-leader' ? 'কো-লিডার থেকে সরাও' : 'কো-লিডার বানাও'}">${ico('crown')}</button>` : ''}
            ${(g.isStaff || m.id === meId) ? `<button type="button" class="btn btn-soft btn-sm" data-gact="contribute" data-uid="${m.id}">${ico('plus')} জমা</button>` : ''}
            ${(g.isStaff || m.id === meId) ? `<button type="button" class="icon-btn" data-gact="reason" data-uid="${m.id}" title="কেন দেয়নি / কারণ লেখো">${ico('edit')}</button>` : ''}
          </div>
        </div>`).join('')}
      </div>`;
  }
  function collectionsTab(g) {
    if (!g.contributions.length) return `<div class="empty"><span class="empty-ico">${ico('receipt')}</span><b>এখনো কোনো টাকা জমা হয়নি</b><small>সদস্যরা টাকা দিলে “জমা” বাটনে চাপ দিয়ে এখানে যোগ করো — কে কত দিয়েছে তার হিসাব থাকবে।</small></div>`;
    return `<div class="gc-list">${g.contributions.map((c) => `
      <div class="gc-row">
        <span class="gm-avatar">${window.__fqAvatarInner ? window.__fqAvatarInner(c) : esc((c.name || '?').trim().charAt(0).toUpperCase())}</span>
        <div class="gc-main">
          <b>${esc(c.name)} <span class="gc-amt">+${fmtMoney(c.amount)}</span></b>
          <small>${esc(dateLabel(c.date))} · ${esc(c.method)}${c.note ? ' · ' + esc(c.note) : ''}</small>
          ${c.recordedBy !== c.userId ? `<small class="gc-by">${ico('shield')} লিখেছেন ${esc(c.recordedByName)}</small>` : ''}
        </div>
      </div>`).join('')}</div>`;
  }
  function goalsTab(g) {
    return `
      ${g.isStaff ? `<div class="group-tab-actions"><button type="button" class="btn btn-primary btn-sm" data-gact="goal">${ico('plus')} নতুন গ্রুপ লক্ষ্য</button><span class="group-free">ফান্ডে খালি আছে ${fmtMoney(g.free)}</span></div>` : ''}
      ${g.goals.length ? `<div class="group-goals">${g.goals.map((goal) => {
        const pct = Math.max(0, Math.min(100, Math.round((goal.saved / Math.max(1, goal.target)) * 100)));
        const done = goal.saved >= goal.target;
        return `<div class="group-goal ${done ? 'done' : ''}">
          <div class="gg-head">
            <span class="goal-emoji"><span class="goal-svg">${ico('target')}</span></span>
            <div class="gg-title"><b>${esc(goal.title)}</b><small>${done ? '🎉 লক্ষ্য পূরণ হয়েছে!' : (goal.deadline ? monthLabel(goal.deadline) + ' পর্যন্ত' : 'সময়সীমা নেই')} · ${fmtMoney(goal.saved)} / ${fmtMoney(goal.target)}</small></div>
            <span class="pct">${pl(pct)}%</span>
          </div>
          ${raceSVG({ id: goal.id, deadline: goal.deadline }, pct)}
          ${!done && g.isStaff ? `<div class="gg-actions"><button type="button" class="btn btn-soft btn-sm" data-gact="fund" data-gid="${goal.id}">${ico('coins')} ফান্ড থেকে যোগ করো</button><span class="gg-free">খালি ফান্ড ${fmtMoney(g.free)}</span></div>` : ''}
        </div>`;
      }).join('')}</div>` : `<div class="empty"><span class="empty-ico">${ico('target')}</span><b>গ্রুপের কোনো লক্ষ্য নেই</b><small>${g.isStaff ? 'গ্রুপ মিলে একটা লক্ষ্য ঠিক করো — যেমন মাহফিলের খরচ, ক্লাসের ফান্ড বা চ্যারিটির সামগ্রী।' : 'লিডার বা কো-লিডার লক্ষ্য তৈরি করলে এখানে দেখা যাবে।'}</small>${g.isStaff ? `<button type="button" class="btn btn-primary btn-sm" data-gact="goal">${ico('plus')} নতুন গ্রুপ লক্ষ্য</button>` : ''}</div>`}`;
  }
  function rankingTab(g) {
    const top = Math.max(1, ...g.ranking.map((r) => r.total));
    if (!g.ranking.length) return `<div class="empty"><span class="empty-ico">${ico('trophy')}</span><b>র‍্যাঙ্কিং এখনো ফাঁকা</b><small>সদস্যরা জমা দিলেই এখানে তাদের নাম ওঠবে।</small></div>`;
    return `<div class="gr-list">${g.ranking.map((r) => `
      <div class="gr-row ${r.rank <= 3 ? 'top' + r.rank : ''} ${r.userId === FQ.u().id ? 'me' : ''}">
        <span class="rank-num r${r.rank <= 3 ? r.rank : ''}">${r.rank <= 3 ? ico(r.rank === 1 ? 'crown' : 'trophy') : ''}${bn(r.rank)}</span>
        <span class="gm-avatar">${window.__fqAvatarInner ? window.__fqAvatarInner(r) : esc((r.name || '?').trim().charAt(0).toUpperCase())}</span>
        <div class="gr-main"><b>${esc(r.name)}${r.userId === FQ.u().id ? ' <em class="you-tag">তুমি</em>' : ''}</b><div class="bar"><div class="bar-fill lime" style="width:${Math.max(3, Math.round((r.total / top) * 100))}%"></div></div></div>
        <span class="gr-amt">${fmtMoney(r.total)}</span>
      </div>`).join('')}</div>`;
  }
  function groupDetailHTML(g) {
    const tab = state.groupTab || 'members';
    const tabs = [['members', 'সদস্য', 'users'], ['collections', 'সংগ্রহ', 'receipt'], ['goals', 'লক্ষ্য', 'target'], ['ranking', 'র‍্যাঙ্কিং', 'trophy']];
    const count = { members: g.members.length, collections: g.contributions.length, goals: g.goals.length, ranking: g.members.length };
    const body = tab === 'collections' ? collectionsTab(g) : tab === 'goals' ? goalsTab(g) : tab === 'ranking' ? rankingTab(g) : membersTab(g);
    return `
      <div class="card group-hero">
        <div class="group-top">
          <button type="button" class="icon-btn" data-gact="back" title="সব গ্রুপ" aria-label="সব গ্রুপ">${ico('arrow', 'flip')}</button>
          <span class="group-avatar-wrap">
            ${groupAvatarHTML(g)}
            ${g.isStaff ? `<button type="button" class="group-logo-edit" data-gact="logo" title="${g.logo ? 'গ্রুপের লোগো বদলাও' : 'গ্রুপের লোগো যোগ করো'}" aria-label="${g.logo ? 'গ্রুপের লোগো বদলাও' : 'গ্রুপের লোগো যোগ করো'}">${ico('image')}</button>` : ''}
          </span>
          <div class="group-title">
            <h2>${esc(g.name)}</h2>
            <p>${esc(g.type)} · লিডার ${esc(g.leader.name)}${g.coLeaders.length ? ' · কো-লিডার ' + esc(g.coLeaders.map((c) => c.name).join(', ')) : ''}</p>
          </div>
          ${rolePill(g.myRole)}
        </div>
        ${g.desc ? `<p class="group-desc">${esc(g.desc)}</p>` : ''}
        <div class="group-stats">
          <div class="gs-tile"><small>মোট সংগ্রহ</small><b class="lime">${fmtMoney(g.collected)}</b><span>${pl(g.contributions.length)}টি জমা</span></div>
          <div class="gs-tile"><small>এই ${cycleWord(g)}ের সংগ্রহ</small><b class="cyan">${fmtMoney(g.thisPeriod)}</b><span>${g.amount > 0 ? 'প্রতি সদস্য ' + fmtMoney(g.amount) : 'নির্দিষ্ট চাঁদা নেই'}</span></div>
          <div class="gs-tile"><small>সদস্য</small><b>${pl(g.members.length)} জন</b><span>${pl(g.coLeaders.length)} জন কো-লিডার</span></div>
          <div class="gs-tile"><small>লক্ষ্যের ফান্ড</small><b class="amber">${fmtMoney(g.allocated)}</b><span>খালি আছে ${fmtMoney(g.free)}</span></div>
        </div>
        <div class="group-invite">
          <div class="gi-code"><small>ইনভাইট কোড</small><b class="code">${esc(g.code)}</b></div>
          <div class="gi-code-link"><small>ইনভাইট লিংক</small><code>${esc(inviteLink(g.code))}</code></div>
          <div class="gi-btns">
            <button type="button" class="btn btn-ghost btn-sm" data-gact="copy-link">${ico('copyLink')} লিংক কপি</button>
            <button type="button" class="btn btn-ghost btn-sm" data-gact="copy-code">${ico('copy')} কোড কপি</button>
          </div>
        </div>
        <div class="group-actions">
          <button type="button" class="btn btn-primary" data-gact="contribute" data-uid="${FQ.u().id}">${ico('plus')} নিজের জমা যোগ করো</button>
          ${g.isStaff ? `<button type="button" class="btn btn-soft" data-gact="logo">${ico('image')} ${g.logo ? 'লোগো বদলাও' : 'লোগো যোগ করো'}</button>` : ''}
          ${g.isStaff ? `<button type="button" class="btn btn-soft" data-gact="contribute">${ico('users')} সদস্যের হয়ে জমা</button>` : ''}
          ${g.isStaff ? `<button type="button" class="btn btn-ghost" data-gact="goal">${ico('target')} নতুন লক্ষ্য</button>` : ''}
          ${g.isLeader ? `<button type="button" class="btn btn-ghost" data-gact="pdf">${ico('download')} PDF ডাউনলোড</button>` : ''}
          ${!g.isLeader ? `<button type="button" class="btn btn-danger btn-sm" data-gact="leave">গ্রুপ ছাড়ো</button>` : ''}
        </div>
      </div>
      <div class="card group-body">
        <div class="group-tabs">${tabs.map(([k, lbl, ic]) => `<button type="button" class="gtab ${tab === k ? 'active' : ''}" data-gtab="${k}">${ico(ic)} <span>${lbl}</span><i>${pl(count[k])}</i></button>`).join('')}</div>
        <div class="group-tab-body">${body}</div>
      </div>`;
  }
  function renderGroups() {
    const list = $('#groupsList');
    const detail = $('#groupDetail');
    if (!list || !detail) return;
    const panel = document.querySelector('.tab-panel[data-panel="groups"]');
    if (panel) panel.classList.toggle('group-open', !!state.group);
    if (state.group) { try { localStorage.setItem(GROUP_KEY, JSON.stringify({ id: state.group.id, tab: state.groupTab || 'members' })); } catch (_) { /* ignore */ } }
    if (state.group) {
      list.classList.add('hidden');
      detail.classList.remove('hidden');
      detail.innerHTML = groupDetailHTML(state.group);
      placeRacers(detail);
      if (!state.group.privacyNote) detail.insertAdjacentHTML('beforeend', '<p class="group-privacy">এই গ্রুপের তথ্য শুধু সদস্যরাই দেখতে পায়।</p>');
    } else {
      detail.classList.add('hidden');
      detail.innerHTML = '';
      list.classList.remove('hidden');
      list.innerHTML = groupsListHTML();
    }
    iconify(document);
  }

  /* ---------------- modals ---------------- */
  function openCreateGroup() {
    openModal({
      title: 'নতুন গ্রুপ বানাও',
      submitLabel: 'গ্রুপ তৈরি করো',
      body: `
        <p class="lead">গ্রুপের নাম দিলেই তুমি লিডার হবে। একটি ইনভাইট কোড ও লিংক পাবে — সেটা শেয়ার করে সদস্য যোগ করাও।</p>
        <label class="field"><span>গ্রুপের নাম</span><input type="text" name="gname" maxlength="60" placeholder="যেমন: আদর্শ ক্লাস ২০২৬" required></label>
        <div class="field-row">
          <label class="field"><span>ধরন</span><select name="gtype">${GROUP_TYPES.map((t) => `<option>${t}</option>`).join('')}</select></label>
          <label class="field"><span>চাঁদার সময়</span><select name="cycle"><option value="monthly">মাসিক</option><option value="weekly">সাপ্তাহিক</option></select></label>
        </div>
        <div class="field-row">
          <label class="field"><span>প্রতি সদস্যের চাঁদা (৳) <small>ঐচ্ছিক</small></span><input type="number" name="amount" inputmode="decimal" min="0" step="1" placeholder="যেমন: 200"></label>
          <label class="field"><span>বর্ণনা <small>ঐচ্ছিক</small></span><input type="text" name="desc" maxlength="160" placeholder="যেমন: মাহফিলের খরচ"></label>
        </div>`,
      onSubmit: async (f) => {
        const gname = f.elements.gname.value.trim();
        const amount = f.elements.amount.value.trim();
        const body = { name: gname, type: f.elements.gtype.value, cycle: f.elements.cycle.value, amount: amount === '' ? 0 : Number(amount), desc: f.elements.desc.value.trim() };
        if (gname.length < 2) throw new Error('গ্রুপের নাম লেখো (কমপক্ষে ২ অক্ষর)।');
        if (amount !== '' && (!Number.isFinite(Number(amount)) || Number(amount) < 0)) throw new Error('সঠিক চাঁদার পরিমাণ লেখো।');
        const res = await api('/api/groups', { method: 'POST', body });
        if (res.award) handleAward(res.award);
        state.group = res.group;
        state.groupTab = 'members';
        await loadGroups();
        FQ.renderAll();
        toast(`গ্রুপ তৈরি! ইনভাইট কোড: ${res.group.code}`, 'success', 3600);
        return false;
      },
    });
  }
  function openJoinGroup(prefill) {
    openModal({
      title: 'কোড দিয়ে গ্রুপে যোগ হও',
      submitLabel: 'যোগ হও',
      body: `
        <p class="lead">লিডারের কাছ থেকে পাওয়া ৬ অক্ষরের ইনভাইট কোড লেখো, অথবা ইনভাইট লিংক খুলে সরাসরি যোগ হও।</p>
        <label class="field"><span>ইনভাইট কোড</span><input type="text" name="code" id="joinCodeInput" maxlength="12" placeholder="যেমন: K7M2QX" value="${esc(prefill || '')}" autocomplete="off" required></label>`,
      onSubmit: async (f) => {
        const code = f.elements.code.value.trim().toUpperCase();
        if (code.length < 4) throw new Error('সঠিক ইনভাইট কোড লেখো।');
        const res = await api('/api/groups/join', { method: 'POST', body: { code } });
        await loadGroups();
        await openGroup(res.group.id);
        toast(`“${res.group.name}” গ্রুপে যোগ হয়েছ!`, 'success', 2800);
        return false;
      },
    });
  }
  function openContribute(presetUid) {
    const g = state.group;
    if (!g) return;
    const meId = FQ.u().id;
    const staff = g.isStaff;
    const defaultUid = presetUid || (staff ? ((g.members.find((m) => m.id !== meId) || g.members[0] || {}).id || meId) : meId);
    const quick = Array.from(new Set([g.amount || 0, 500, 1000, 2000].filter((v) => v > 0))).slice(0, 4);
    const formEl = openModal({
      title: staff ? 'সংগ্রহে জমা যোগ করো' : 'নিজের জমা যোগ করো',
      submitLabel: 'জমা নিশ্চিত করো',
      body: `
        <div class="modal-amount-preview"><span>গ্রুপ</span><b>${esc(g.name)}</b></div>
        ${staff
          ? `<label class="field"><span>কোন সদস্যের জমা?</span><select name="uid" id="contribUid">${g.members.map((m) => `<option value="${m.id}">${esc(m.name)}${m.role === 'leader' ? ' (লিডার)' : m.role === 'co-leader' ? ' (কো-লিডার)' : ''} · বাকি ${fmtMoney(m.due)}</option>`).join('')}</select></label>`
          : `<p class="lead">টাকা লিডার বা কো-লিডারের হাতে দিয়ে এখানে লিখে রাখো — হিসাবে তোমার জমা হিসেবে থাকবে।</p>`}
        <div class="input-money"><span>৳</span><input type="number" name="amount" id="contribAmount" inputmode="decimal" min="1" step="1" placeholder="0" required></div>
        ${quick.length ? `<div class="quick-amts">${quick.map((q) => `<button type="button" data-quick="${q}">${fmtMoney(q)}</button>`).join('')}</div>` : ''}
        <div class="field-row">
          <label class="field"><span>মাধ্যম</span><select name="method">${PAY_METHODS.map((m) => `<option>${m}</option>`).join('')}</select></label>
          <label class="field"><span>তারিখ</span><input type="date" name="date" value="${dateISO()}" max="${dateISO()}"></label>
        </div>
        <label class="field"><span>নোট <small>(ঐচ্ছিক)</small></span><input type="text" name="note" maxlength="80" placeholder="যেমন: এ মাসের চাঁদা"></label>`,
      onSubmit: async (f) => {
        const uidSel = $('#contribUid');
        const targetId = uidSel ? uidSel.value : meId;
        const amount = Number(f.elements.amount.value);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error('সঠিক টাকার পরিমাণ লেখো।');
        const body = { userId: targetId, amount, method: f.elements.method.value, date: f.elements.date.value || dateISO(), note: f.elements.note.value.trim() };
        const res = await groupPost(`/api/groups/${g.id}/contribution`, body, targetId !== meId ? 'সদস্যের জমা যোগ হয়েছে!' : 'তোমার জমা যোগ হয়েছে!');
        if (res) { state.groupTab = state.groupTab || 'members'; return false; }
        throw new Error('জমা যোগ করা যায়নি, আবার চেষ্টা করো।');
      },
    });
    if (formEl) {
      const sel = $('#contribUid');
      if (sel && defaultUid) sel.value = defaultUid;
      formEl.addEventListener('click', (ev) => {
        const q = ev.target.closest('[data-quick]');
        if (q) { const inp = $('#contribAmount'); if (inp) { inp.value = q.dataset.quick; inp.focus(); } }
      });
    }
  }
  function openReason(uid) {
    const g = state.group;
    if (!g) return;
    const m = g.members.find((x) => x.id === (uid || FQ.u().id));
    if (!m) return;
    openModal({
      title: 'কারণ লেখো — ' + m.name,
      submitLabel: 'কারণ সেভ করো',
      body: `<p class="lead">এই ${cycleWord(g)}ে টাকা না দেওয়ার কারণ লিখে রাখো, যাতে সবাই বুঝতে পারে। খালি রেখে সেভ করলে কারণ মুছে যাবে।</p>
        <label class="field"><span>কারণ <small>(ঐচ্ছিক)</small></span><input type="text" name="reason" maxlength="120" value="${esc(m.reason || '')}" placeholder="যেমন: অসুস্থ ছিলাম, পরের সপ্তাহে দেব"></label>`,
      onSubmit: async (f) => {
        const res = await groupPost(`/api/groups/${g.id}/reason`, { userId: m.id, text: f.elements.reason.value.trim() }, 'কারণ সেভ হয়েছে!');
        if (res) return false;
        throw new Error('সেভ করা যায়নি।');
      },
    });
  }
  function nextMonths(n) {
    const [y, m] = FQ.thisMonth().split('-').map(Number);
    const total = y * 12 + (m - 1) + n;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  }
  function openGroupGoal() {
    const g = state.group;
    if (!g) return;
    openModal({
      title: 'গ্রুপের নতুন লক্ষ্য',
      submitLabel: 'লক্ষ্য বানাও',
      body: `
        <p class="lead">গ্রুপ মিলে কী কিনবে বা করবে ঠিক করো। সংগ্রহ করা টাকা ফান্ড থেকে এই লক্ষ্যে যোগ করা যাবে।</p>
        <label class="field"><span>লক্ষ্যের নাম</span><input type="text" name="title" maxlength="60" placeholder="যেমন: মাহফিলের খরচ" required></label>
        <div class="field-row">
          <label class="field"><span>মোট টাকার পরিমাণ (৳)</span><input type="number" name="target" inputmode="decimal" min="1" step="1" placeholder="যেমন: 30000" required></label>
          <label class="field"><span>গন্তব্য (মাস)</span><input type="month" name="deadline" value="${nextMonths(3)}"></label>
        </div>`,
      onSubmit: async (f) => {
        const title = f.elements.title.value.trim();
        const target = Number(f.elements.target.value);
        if (title.length < 2) throw new Error('লক্ষ্যের নাম লেখো।');
        if (!Number.isFinite(target) || target <= 0) throw new Error('সঠিক লক্ষ্যমাত্রা লেখো।');
        const res = await groupPost(`/api/groups/${g.id}/goal`, { title, target, deadline: f.elements.deadline.value || '' }, 'গ্রুপ লক্ষ্য তৈরি হয়েছে!');
        if (res) { state.groupTab = 'goals'; FQ.renderAll(); return false; }
        throw new Error('লক্ষ্য তৈরি করা যায়নি।');
      },
    });
  }
  function openFundGoal(goalId) {
    const g = state.group;
    if (!g) return;
    const goal = g.goals.find((x) => x.id === goalId);
    if (!goal) return;
    const remaining = Math.max(0, goal.target - goal.saved);
    const maxAdd = Math.min(remaining, g.free);
    openModal({
      title: 'ফান্ড থেকে যোগ করো — ' + goal.title,
      submitLabel: 'যোগ করো',
      body: `
        <div class="modal-amount-preview"><span>খালি ফান্ড / বাকি লক্ষ্য</span><b>${fmtMoney(g.free)} / ${fmtMoney(remaining)}</b></div>
        <div class="input-money"><span>৳</span><input type="number" name="amount" id="fundAmount" inputmode="decimal" min="1" step="1" value="${Math.max(1, Math.round(maxAdd))}" required></div>
        <div class="quick-amts">${[Math.round(maxAdd), Math.round(maxAdd / 2)].filter((v, i, a) => v > 0 && a.indexOf(v) === i).map((v) => `<button type="button" data-quick="${v}">${fmtMoney(v)}</button>`).join('')}</div>
        <p class="lead" style="font-size:12.5px">শুধু সংগ্রহ করা টাকা থেকেই লক্ষ্যে যোগ করা যায়।</p>`,
      onSubmit: async (f) => {
        const amount = Number(f.elements.amount.value);
        if (!Number.isFinite(amount) || amount <= 0) throw new Error('সঠিক পরিমাণ লেখো।');
        const res = await groupPost(`/api/groups/${g.id}/goal-fund`, { goalId, amount }, 'লক্ষ্যে টাকা যোগ হয়েছে!');
        if (res) return false;
        throw new Error('যোগ করা যায়নি।');
      },
    });
    const form = $('#modalForm');
    if (form) form.addEventListener('click', (ev) => {
      const q = ev.target.closest('[data-quick]');
      if (q) { const inp = $('#fundAmount'); if (inp) { inp.value = q.dataset.quick; inp.focus(); } }
    });
  }

  function openGroupLogo() {
    const g = state.group;
    if (!g) return;
    if (!g.isStaff) { toast('গ্রুপের লোগো শুধু লিডার বা কো-লিডার বদলাতে পারেন।', 'error', 3000); return; }
    let logo = g.logo || '';
    const form = openModal({
      title: logo ? 'গ্রুপের লোগো বদলাও' : 'গ্রুপের লোগো যোগ করো',
      submitLabel: 'সেভ করো',
      body: `
        <p class="lead">গ্রুপের ছবি বা লোগো আপলোড করো। গ্রুপ কার্ড ও গ্রুপ পাতায় সব সদস্য এই ছবি দেখতে পাবে।</p>
        <div class="group-logo-pick">
          <span class="group-logo-preview" id="groupLogoPreview"></span>
          <div class="group-logo-actions">
            <label class="btn btn-soft btn-sm group-logo-upload">${ico('image')} ছবি বাছো<input type="file" id="groupLogoFile" accept="image/png,image/jpeg,image/webp" hidden></label>
            <button type="button" class="btn btn-ghost btn-sm" data-glogo="clear">${ico('trash')} লোগো মুছে ফেলো</button>
            <small class="group-logo-hint">বর্গাকার ছবি সবচেয়ে ভালো দেখায় · সর্বোচ্চ ৮ MB</small>
          </div>
        </div>`,
      onSubmit: async (f) => {
        const res = await groupPost(`/api/groups/${g.id}/logo`, { logo }, logo ? 'গ্রুপের লোগো সেভ হয়েছে!' : 'গ্রুপের লোগো মুছে ফেলা হয়েছে!', f.querySelector('#modalSubmit'));
        if (res) return false;
        return true;
      },
    });
    if (!form) return;
    const preview = $('#groupLogoPreview', form);
    const drawPreview = () => {
      preview.innerHTML = logo ? `<img src="${esc(logo)}" alt="">` : ico('group');
      preview.classList.toggle('has-logo', !!logo);
    };
    drawPreview();
    form.addEventListener('click', (ev) => {
      const clr = ev.target.closest('[data-glogo="clear"]');
      if (clr) { logo = ''; drawPreview(); toast('লোগো মুছে ফেলা হয়েছে — সেভ করো।', 'info', 2200); }
    });
    const file = $('#groupLogoFile', form);
    if (file) file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      try {
        logo = await compressGroupLogo(f);
        drawPreview();
        toast('নতুন লোগো তৈরি — এখন “সেভ করো” চাপো।', 'success', 2200);
      } catch (ex) {
        toast(ex.message || 'ছবি আপলোড হয়নি।', 'error', 3000);
      }
      file.value = '';
    });
  }

  /* ---------------- clipboard ---------------- */
  async function copyText(text, okMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); toast(okMsg, 'success', 2000); return; }
      throw new Error('no clipboard');
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(okMsg, 'success', 2000); } catch (e) { toast('কপি করা যায়নি: ' + text, 'info', 4000); }
      ta.remove();
    }
  }

  /* ---------------- auto join from invite link ---------------- */
  let autoJoinBusy = false;
  async function autoJoin(code) {
    if (autoJoinBusy || !code) return;
    autoJoinBusy = true;
    try {
      const clean = String(code).trim().toUpperCase();
      const res = await api('/api/groups/join', { method: 'POST', body: { code: clean } });
      await loadGroups();
      await openGroup(res.group.id);
      toast(`“${res.group.name}” গ্রুপে যোগ হয়েছ!`, 'success', 3000);
    } catch (ex) { toast(ex.message, 'error', 3200); }
    finally {
      autoJoinBusy = false;
      try { const u = new URL(location.href); u.searchParams.delete('group'); history.replaceState(null, '', u.pathname + u.search); } catch (_) { /* ignore */ }
    }
  }

  /* ---------------- click handling ---------------- */
  FQ.onClick((ev) => {
    const actBtn = ev.target.closest('[data-action]');
    if (actBtn) {
      const a = actBtn.dataset.action;
      if (a === 'open-create-group') { openCreateGroup(); return true; }
      if (a === 'open-join-group') { openJoinGroup(); return true; }
    }
    const tabBtn = ev.target.closest('[data-gtab]');
    if (tabBtn) {
      state.groupTab = tabBtn.dataset.gtab;
      if (state.group) { try { localStorage.setItem(GROUP_KEY, JSON.stringify({ id: state.group.id, tab: state.groupTab })); } catch (_) { /* ignore */ } }
      renderGroups(); return true;
    }
    const gb = ev.target.closest('[data-gact]');
    if (!gb) return false;
    const a = gb.dataset.gact;
    const g = state.group;
    if (a === 'open') { openGroup(gb.dataset.gid); return true; }
    if (a === 'back') { state.group = null; try { localStorage.removeItem(GROUP_KEY); } catch (_) { /* ignore */ } refreshGroupsQuiet(); FQ.renderAll(); FQ.applyTabUI(state.tab); return true; }
    if (a === 'copy-code' && g) { copyText(g.code, 'কোড কপি হয়েছে: ' + g.code); return true; }
    if (a === 'copy-link' && g) { copyText(inviteLink(g.code), 'ইনভাইট লিংক কপি হয়েছে!'); return true; }
    if (!g) return true;
    if (a === 'contribute') { openContribute(gb.dataset.uid || null); return true; }
    if (a === 'logo') { openGroupLogo(); return true; }
    if (a === 'reason') { openReason(gb.dataset.uid || null); return true; }
    if (a === 'goal') { openGroupGoal(); return true; }
    if (a === 'fund') { openFundGoal(gb.dataset.gid); return true; }
    if (a === 'pdf') { if (window.__fqDownloadPdf) window.__fqDownloadPdf(g); return true; }
    if (a === 'coleader') {
      const on = gb.dataset.on === '1';
      const m = g.members.find((x) => x.id === gb.dataset.uid);
      if (!m) return true;
      openConfirm({
        title: on ? 'কো-লিডার বানাবে?' : 'কো-লিডার থেকে সরাবে?',
        text: on ? `${m.name}-কে কো-লিডার বানালে সে নিজে জমা যোগ করতে পারবে এবং অন্য সদস্যের জন্যও জমা লিখতে পারবে।` : `${m.name}-এর কো-লিডার ক্ষমতা চলে যাবে।`,
        label: on ? 'হ্যাঁ, কো-লিডার বানাও' : 'হ্যাঁ, সরাও',
        onYes: async () => {
          const res = await api(`/api/groups/${g.id}/co-leader`, { method: 'POST', body: { userId: m.id, on } });
          if (res.group) state.group = res.group;
          await loadGroups(); FQ.renderAll();
          toast(on ? `${m.name} এখন কো-লিডার!` : `${m.name} আর কো-লিডার নেই।`, 'success', 2400);
        },
      });
      return true;
    }
    if (a === 'leave') {
      openConfirm({
        title: 'গ্রুপ ছাড়বে?',
        text: `“${g.name}” থেকে বেরিয়ে গেলে গ্রুপের তথ্য আর দেখতে পাবে না।`,
        label: 'হ্যাঁ, ছাড়ো',
        onYes: async () => {
          await api(`/api/groups/${g.id}/leave`, { method: 'POST' });
          state.group = null;
          try { localStorage.removeItem(GROUP_KEY); } catch (_) { /* ignore */ }
          await loadGroups(); FQ.renderAll(); FQ.applyTabUI(state.tab);
          toast('গ্রুপ থেকে বেরিয়ে এসেছ।', 'success', 2200);
        },
      });
      return true;
    }
    return true;
  });

  /* ---------------- expose to features.js hooks ---------------- */
  window.__fqLoadGroups = loadGroups;
  window.__fqRenderGroups = renderGroups;
  window.__fqAutoJoin = autoJoin;
  window.__fqGroups = { openCreateGroup, openJoinGroup, openGroup, loadGroups, renderGroups };
  FQ.onEnter(() => {
    if (state.group) return;
    try {
      const saved = JSON.parse(localStorage.getItem(GROUP_KEY) || 'null');
      if (saved && saved.id) openGroup(saved.id, saved.tab || 'members');
    } catch (_) { /* ignore */ }
  });
})();
