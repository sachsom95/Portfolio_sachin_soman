/* Caretaker course site: theme, progress, resume, search, copy, TOC, keyboard. No dependencies. */
(function () {
  'use strict';
  var KEY = 'shc-progress-v1';
  var body = document.body;
  var rel = body.getAttribute('data-rel') || '';
  var lessonId = body.getAttribute('data-lesson-id');
  var index = window.SEARCH_INDEX || { lessons: [], docs: [] };

  // ---------- storage (always guarded) ----------
  function load() {
    try { var v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
  }
  function save(state) { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } }
  var state = load();
  state.done = state.done || {};

  // ---------- theme ----------
  var themeBtn = document.querySelector('.theme-toggle');
  function currentTheme() { return document.documentElement.dataset.theme || 'system'; }
  function setTheme(t) {
    if (t === 'system') { delete document.documentElement.dataset.theme; } else { document.documentElement.dataset.theme = t; }
    try { localStorage.setItem('shc-theme', t); } catch (e) {}
    if (themeBtn) { themeBtn.title = 'Theme: ' + t; themeBtn.setAttribute('aria-label', 'Colour theme: ' + t + '. Activate to change.'); }
  }
  function cycleTheme() {
    var order = ['system', 'light', 'dark'];
    setTheme(order[(order.indexOf(currentTheme()) + 1) % order.length]);
  }
  if (themeBtn) { setTheme(currentTheme()); themeBtn.addEventListener('click', cycleTheme); }

  // ---------- mobile nav ----------
  var navToggle = document.querySelector('.nav-toggle');
  function setNav(open) { body.classList.toggle('nav-open', open); if (navToggle) navToggle.setAttribute('aria-expanded', String(open)); }
  if (navToggle) navToggle.addEventListener('click', function () { setNav(!body.classList.contains('nav-open')); });
  document.addEventListener('click', function (e) {
    if (body.classList.contains('nav-open') && !e.target.closest('.sidebar') && !e.target.closest('.nav-toggle')) setNav(false);
  });
  document.querySelectorAll('.nav-module-toggle').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var sec = btn.parentElement;
      var open = !sec.classList.contains('open');
      sec.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
  });
  var currentLink = document.querySelector('.nav-lessons a[aria-current="page"]');
  if (currentLink) { try { currentLink.scrollIntoView({ block: 'center' }); } catch (e) {} }

  // ---------- progress ----------
  function renderProgress() {
    var total = index.lessons.length || document.querySelectorAll('.nav-lessons a').length;
    var doneCount = 0;
    document.querySelectorAll('.nav-lessons a[data-lesson-id]').forEach(function (a) {
      var d = !!state.done[a.dataset.lessonId];
      a.classList.toggle('done', d);
      if (d) doneCount++;
    });
    var bar = document.querySelector('.sidebar-progress .bar span');
    var label = document.querySelector('.sidebar-progress .label');
    if (bar) bar.style.width = (total ? Math.round(doneCount / total * 100) : 0) + '%';
    if (label) label.textContent = doneCount + ' of ' + total + ' lessons complete';
    document.querySelectorAll('[data-module]').forEach(function (el) {
      var mod = el.getAttribute('data-module');
      var ls = index.lessons.filter(function (l) { return l.m === mod; });
      var n = ls.filter(function (l) { return state.done[l.id]; }).length;
      el.textContent = n ? n + '/' + ls.length : '';
    });
    document.querySelectorAll('[data-lesson-row]').forEach(function (li) { li.classList.toggle('done', !!state.done[li.dataset.lessonRow]); });
    document.querySelectorAll('[data-mark-complete]').forEach(function (b) {
      var d = !!state.done[lessonId];
      b.setAttribute('aria-pressed', String(d));
      b.textContent = d ? (b.classList.contains('btn') ? 'Completed ✓ (click to undo)' : 'Completed ✓') : (b.classList.contains('btn') ? 'Mark lesson complete' : 'Mark complete');
    });
  }
  function toggleComplete() {
    if (!lessonId) return;
    if (state.done[lessonId]) delete state.done[lessonId]; else state.done[lessonId] = Date.now();
    save(state); renderProgress();
  }
  document.querySelectorAll('[data-mark-complete]').forEach(function (b) { b.addEventListener('click', toggleComplete); });
  if (lessonId) { state.last = lessonId; save(state); }
  renderProgress();

  // Resume (landing page): last visited lesson, saved scroll position.
  var resume = document.querySelector('[data-resume-link]');
  if (resume && state.last) {
    var l = index.lessons.filter(function (x) { return x.id === state.last; })[0];
    if (l) { resume.hidden = false; resume.href = rel + 'lessons/' + l.id + '.html'; resume.textContent = 'Resume lesson ' + l.n + ': ' + l.t; }
  }
  if (lessonId) {
    var scrollKey = 'shc-scroll-' + lessonId;
    try {
      var y = Number(sessionStorage.getItem(scrollKey) || localStorage.getItem(scrollKey));
      if (y && !location.hash) window.scrollTo(0, y);
    } catch (e) {}
    var t;
    window.addEventListener('scroll', function () {
      clearTimeout(t);
      t = setTimeout(function () { try { localStorage.setItem(scrollKey, String(Math.round(window.scrollY))); } catch (e) {} }, 250);
    }, { passive: true });
  }

  // Predictions are stored locally so the learner can compare later.
  document.querySelectorAll('textarea[data-predict-key]').forEach(function (ta) {
    var k = 'shc-predict-' + ta.dataset.predictKey;
    try { ta.value = localStorage.getItem(k) || ''; } catch (e) {}
    ta.addEventListener('input', function () { try { localStorage.setItem(k, ta.value); } catch (e) {} });
  });

  // ---------- copy buttons ----------
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('copy failed')); } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.copy-btn');
    if (!btn) return;
    var tpl = btn.nextElementSibling;
    var text = tpl && tpl.tagName === 'TEMPLATE' ? tpl.content.textContent : '';
    var label = btn.querySelector('span');
    copyText(text).then(function () {
      btn.classList.add('copied'); if (label) label.textContent = 'Copied';
      setTimeout(function () { btn.classList.remove('copied'); if (label) label.textContent = btn.dataset.label || 'Copy'; }, 1600);
    }, function () { if (label) label.textContent = 'Press Ctrl+C'; });
  });

  // ---------- TOC scroll spy ----------
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.toc a'));
  if (tocLinks.length && 'IntersectionObserver' in window) {
    var heads = tocLinks.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); }).filter(Boolean);
    var visible = {};
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { visible[en.target.id] = en.isIntersecting; });
      var active = null;
      for (var i = 0; i < heads.length; i++) { if (heads[i].getBoundingClientRect().top < 140) active = heads[i].id; }
      if (!active && heads[0]) active = heads[0].id;
      tocLinks.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + active); });
    }, { rootMargin: '-60px 0px -60% 0px' });
    heads.forEach(function (h) { obs.observe(h); });
  }

  // ---------- search ----------
  var dialog = document.querySelector('.search-dialog');
  var input = dialog && dialog.querySelector('input');
  var results = dialog && dialog.querySelector('.search-results');
  var selected = 0;
  var lastFocus = null;
  function escHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function highlight(text, terms) {
    var out = escHtml(text);
    terms.forEach(function (t) { if (t.length > 1) out = out.replace(new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); });
    return out;
  }
  function search(q) {
    var terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    var scored = [];
    index.docs.forEach(function (d) {
      var hay = (d.t + ' ' + d.h + ' ' + d.x).toLowerCase();
      var score = 0;
      for (var i = 0; i < terms.length; i++) {
        var term = terms[i];
        if (hay.indexOf(term) === -1) return;
        if (d.h.toLowerCase().indexOf(term) !== -1) score += 6;
        if (d.t.toLowerCase().indexOf(term) !== -1) score += 4;
        score += Math.min(5, hay.split(term).length - 1);
      }
      scored.push({ d: d, s: score });
    });
    scored.sort(function (a, b) { return b.s - a.s; });
    return scored.slice(0, 30).map(function (r) { return r.d; });
  }
  function snippet(x, terms) {
    var low = x.toLowerCase();
    var pos = low.indexOf(terms[0] || '');
    var start = Math.max(0, pos - 50);
    return (start ? '…' : '') + x.slice(start, start + 180);
  }
  function renderResults() {
    var q = input.value.trim();
    var terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    var res = search(q);
    selected = 0;
    if (!q) { results.innerHTML = '<li class="empty">Type to search ' + index.lessons.length + ' lessons. Try “parameterized”, “forbid” or “session”.</li>'; return; }
    if (!res.length) { results.innerHTML = '<li class="empty">No results for “' + escHtml(q) + '”.</li>'; return; }
    results.innerHTML = res.map(function (d, i) {
      var href = rel + 'lessons/' + d.l + '.html' + (d.a ? '#' + d.a : '');
      return '<li role="option" aria-selected="' + (i === 0) + '"><a href="' + href + '"><span class="sr-where">Lesson ' + escHtml(d.n) + ' · ' + escHtml(d.t) + '</span><span class="sr-head">' + highlight(d.h, terms) + '</span><span class="sr-snip">' + highlight(snippet(d.x, terms), terms) + '</span></a></li>';
    }).join('');
  }
  function moveSel(delta) {
    var items = results.querySelectorAll('li[role="option"]');
    if (!items.length) return;
    selected = (selected + delta + items.length) % items.length;
    items.forEach(function (li, i) { li.setAttribute('aria-selected', String(i === selected)); });
    items[selected].scrollIntoView({ block: 'nearest' });
  }
  function openSearch() { if (!dialog) return; lastFocus = document.activeElement; dialog.hidden = false; input.value = ''; renderResults(); input.focus(); }
  function closeSearch() { if (!dialog || dialog.hidden) return; dialog.hidden = true; if (lastFocus) lastFocus.focus(); }
  document.querySelectorAll('[data-open-search]').forEach(function (b) { b.addEventListener('click', openSearch); });
  if (dialog) {
    dialog.querySelector('[data-close-search]').addEventListener('click', closeSearch);
    dialog.addEventListener('click', function (e) { if (e.target === dialog) closeSearch(); });
    input.addEventListener('input', renderResults);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); moveSel(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); moveSel(-1); }
      else if (e.key === 'Enter') { var a = results.querySelector('li[aria-selected="true"] a'); if (a) { e.preventDefault(); location.href = a.href; } }
    });
  }

  // ---------- keyboard help & shortcuts ----------
  var help = document.querySelector('.kbd-help');
  function openHelp() { if (help) { help.hidden = false; help.querySelector('button').focus(); } }
  function closeHelp() { if (help && !help.hidden) help.hidden = true; }
  if (help) {
    help.querySelector('[data-close-help]').addEventListener('click', closeHelp);
    help.addEventListener('click', function (e) { if (e.target === help) closeHelp(); });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeSearch(); closeHelp(); setNav(false); return; }
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
      return;
    }
    if (e.target.closest && e.target.closest('.explorer')) return;
    if (e.key === '/') { e.preventDefault(); openSearch(); }
    else if (e.key === '?') { e.preventDefault(); openHelp(); }
    else if (e.key === '[') { var p = document.querySelector('a[rel="prev"]'); if (p) location.href = p.href; }
    else if (e.key === ']') { var n = document.querySelector('a[rel="next"]'); if (n) location.href = n.href; }
    else if (e.key === 'm') { toggleComplete(); }
    else if (e.key === 't') { cycleTheme(); }
  });
})();
