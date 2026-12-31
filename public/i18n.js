/* ================================================================
   FINQUEST — bilingual engine (Bangla / English)
   - Keeps the app source in Bangla. In English mode every text node,
     attribute (placeholder/title/aria-label/alt) and dynamic PDF text
     is translated through the dictionary in i18n-en-*.js.
   - Language is saved in localStorage (key: fq_lang) and applied
     instantly without a page reload.
   ================================================================ */
(function () {
  'use strict';

  var LS_KEY = 'fq_lang';
  var BN_RE = /[\u0980-\u09FF]/;
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

  var dict = window.FQ_EN || (window.FQ_EN = {});
  var lang = 'bn';
  try { lang = localStorage.getItem(LS_KEY) === 'en' ? 'en' : 'bn'; } catch (_) { /* ignore */ }

  var templates = null;      // compiled template patterns
  var fragments = null;      // [{ k, en, re }] longest first
  var tmplCount = -1;

  function isEn() { return lang === 'en'; }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }

  function build() {
    if (templates && tmplCount === Object.keys(dict).length) return;
    tmplCount = Object.keys(dict).length;
    templates = [];
    fragments = [];
    var keys = Object.keys(dict);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var en = dict[k];
      if (typeof en !== 'string' || k === en) continue;
      if (k.indexOf('{') >= 0) {
        var parts = k.split(/\{(\d+)\}/);
        if (parts.length < 3) continue;
        var reSrc = '^';
        var litLen = 0;
        var litOnly = true;
        for (var j = 0; j < parts.length; j++) {
          if (j % 2 === 0) {
            reSrc += escRe(parts[j]);
            litLen += parts[j].length;
          } else {
            reSrc += '([\\s\\S]+?)';
            if (parts[j].length) litOnly = false;
          }
        }
        reSrc += '$';
        try {
          templates.push({ re: new RegExp(reSrc), en: en, litLen: litLen });
        } catch (_) { /* ignore bad pattern */ }
      } else if (k.length >= 2) {
        try {
          fragments.push({ k: k, en: en, re: new RegExp('(?<![\\u0980-\\u09FF])' + escRe(k) + '(?![\\u0980-\\u09FF])', 'g'), len: k.length });
        } catch (_) {
          fragments.push({ k: k, en: en, re: new RegExp(escRe(k), 'g'), len: k.length });
        }
      }
    }
    templates.sort(function (a, b) { return b.litLen - a.litLen; });
    fragments.sort(function (a, b) { return b.len - a.len; });
  }

  function finalize(s) {
    s = String(s);
    s = s.replace(/[০-৯]/g, function (ch) { return String(ch.charCodeAt(0) - 0x09E6); });
    s = s.replace(/(\d)\s*৳/g, '$1 Tk').replace(/৳\s*(\d)/g, 'Tk $1').replace(/৳/g, 'Tk');
    s = s.replace(/।/g, '.');
    return s;
  }

  function trCore(core, depth) {
    if (has(dict, core)) return dict[core];

    // pure numeric counters: "3টি", "3 জন", "3 দিন"
    var nm = /^(\d+)\s*(টি|জন|দিন)$/.exec(core);
    if (nm) return nm[1] + (nm[2] === 'দিন' ? ' days' : '');

    build();
    for (var i = 0; i < templates.length; i++) {
      var t = templates[i];
      var m = t.re.exec(core);
      if (!m) continue;
      var ok = true;
      // Guard: pure counter templates like "{0}টি" must only take a number
      if (t.litLen <= 3 && t.en === '{0}') {
        if (!/^[\d০-৯,]+$/.test(m[1] || '')) continue;
      }
      if (!ok) continue;
      var res = t.en.replace(/\{(\d+)\}/g, function (_, n) {
        var cap = m[Number(n) + 1];
        return cap == null ? '' : tr(cap, depth + 1);
      });
      return finalize(res);
    }

    // fallback: translate known phrases inside the string
    var out = core;
    var changed = false;
    for (var f = 0; f < fragments.length; f++) {
      var fr = fragments[f];
      if (out.indexOf(fr.k) < 0) continue;
      fr.re.lastIndex = 0;
      var before = out;
      out = out.replace(fr.re, function () { return fr.en; });
      if (out !== before) changed = true;
    }
    return finalize(out);
  }

  function tr(input, depth) {
    if (input == null) return '';
    var s = String(input);
    if (!BN_RE.test(s)) return s;
    depth = depth || 0;
    if (depth > 5) return finalize(s);
    var lead = (s.match(/^\s*/) || [''])[0];
    var trail = (s.match(/\s*$/) || [''])[0];
    var core = s.slice(lead.length, s.length - trail.length);
    if (!core) return s;
    var res = trCore(core, depth);
    if (res === core && !has(dict, core)) res = finalize(res);
    return lead + res + trail;
  }

  function t(s) { return lang === 'en' ? tr(s, 0) : String(s == null ? '' : s); }

  /* ---------------- DOM translation layer ---------------- */
  function isSkipped(el) {
    if (!el || el.nodeType !== 1) return false;
    var cur = el;
    while (cur && cur.nodeType === 1) {
      if (cur.hasAttribute && cur.hasAttribute('data-fq-i18n-skip')) return true;
      var tag = cur.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return true;
      cur = cur.parentNode;
    }
    return false;
  }

  function applyText(node) {
    if (!node || node.nodeType !== 3) return;
    var parent = node.parentNode;
    if (!parent || isSkipped(parent)) return;
    if (parent.tagName === 'TEXTAREA') return;
    var cur = node.nodeValue || '';
    if (lang === 'bn') {
      if (node._fqO != null && cur === node._fqL) node.nodeValue = node._fqO;
      return;
    }
    var orig = node._fqO;
    if (orig == null || cur !== node._fqL) { orig = cur; node._fqO = orig; }
    var out = BN_RE.test(orig) ? tr(orig, 0) : orig;
    node._fqL = out;
    if (out !== cur) node.nodeValue = out;
  }

  function applyAttr(el, name) {
    if (!el || el.nodeType !== 1 || isSkipped(el)) return;
    var cur = el.getAttribute(name);
    if (cur == null) return;
    var store = el._fqA || (el._fqA = {});
    var rec = store[name];
    if (lang === 'bn') {
      if (rec && cur === rec.l && rec.o !== cur) el.setAttribute(name, rec.o);
      return;
    }
    if (!rec || cur !== rec.l) rec = store[name] = { o: cur, l: cur };
    var out = BN_RE.test(rec.o) ? tr(rec.o, 0) : rec.o;
    rec.l = out;
    if (out !== cur) el.setAttribute(name, out);
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { applyText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    if (root.nodeType === 1) {
      if (isSkipped(root)) return;
      for (var a = 0; a < ATTRS.length; a++) applyAttr(root, ATTRS[a]);
    }
    var stack = [root];
    while (stack.length) {
      var el = stack.pop();
      var kids = el.childNodes;
      for (var i = kids.length - 1; i >= 0; i--) {
        var n = kids[i];
        if (n.nodeType === 3) applyText(n);
        else if (n.nodeType === 1) {
          if (isSkipped(n)) continue;
          for (var b = 0; b < ATTRS.length; b++) applyAttr(n, ATTRS[b]);
          stack.push(n);
        }
      }
    }
  }

  var observer = null;
  function observe() {
    if (observer || typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver(function (muts) {
      if (lang !== 'en') return;
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            if (n.nodeType === 1) walk(n);
            else if (n.nodeType === 3) applyText(n);
          }
        } else if (m.type === 'characterData') {
          applyText(m.target);
        } else if (m.type === 'attributes') {
          applyAttr(m.target, m.attributeName);
        }
      }
    });
    observer.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATTRS,
    });
  }

  function syncButtons() {
    var btns = document.querySelectorAll('.js-lang-toggle');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      b.textContent = lang === 'en' ? 'BN' : 'EN';
      var tip = lang === 'en' ? 'Switch language to Bangla' : 'Switch language to English';
      b.setAttribute('title', tip);
      b.setAttribute('aria-label', tip);
      b.setAttribute('aria-pressed', lang === 'en' ? 'true' : 'false');
      b.classList.toggle('is-en', lang === 'en');
    }
  }

  function refresh() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'bn';
    document.documentElement.setAttribute('data-lang', lang);
    var meta = document.querySelector('meta[name="description"]');
    if (meta) applyAttr(meta, 'content');
    walk(document.documentElement);
    syncButtons();
  }

  function setLang(next) {
    lang = next === 'en' ? 'en' : 'bn';
    try { localStorage.setItem(LS_KEY, lang); } catch (_) { /* ignore */ }
    refresh();
    try {
      if (window.FQ && typeof window.FQ.renderAll === 'function' && window.FQ.state && window.FQ.state.user) {
        window.FQ.renderAll();
        if (typeof window.FQ.loadAnnouncement === 'function') window.FQ.loadAnnouncement();
        if (typeof window.__fqLoadGroups === 'function') window.__fqLoadGroups();
        if (typeof window.__fqLoadLeaderboard === 'function') window.__fqLoadLeaderboard();
      }
    } catch (_) { /* ignore */ }
    try {
      window.dispatchEvent(new CustomEvent('fq:lang', { detail: lang }));
    } catch (_) { /* ignore */ }
  }

  function toggle() { setLang(lang === 'en' ? 'bn' : 'en'); }

  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('.js-lang-toggle') : null;
    if (!b) return;
    ev.preventDefault();
    toggle();
  });

  document.documentElement.lang = lang === 'en' ? 'en' : 'bn';
  document.documentElement.setAttribute('data-lang', lang);
  observe();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { refresh(); });
  } else {
    refresh();
  }

  window.FQ_I18N = {
    get lang() { return lang; },
    isEn: isEn,
    t: t,
    setLang: setLang,
    toggle: toggle,
    refresh: refresh,
    applyText: applyText,
    applyAttr: applyAttr,
  };
})();
