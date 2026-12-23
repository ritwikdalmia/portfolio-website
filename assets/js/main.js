/* Ritwik Dalmia · portfolio behaviour. No dependencies, no build step. */
(() => {
  'use strict';

  const root = document.documentElement;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const ACCENTS = ['teal', 'indigo', 'coral', 'rose'];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- saved preferences ---------- */
  const prefs = {
    read() {
      try { return JSON.parse(localStorage.getItem('rd-prefs') || '{}') || {}; } catch (e) { return {}; }
    },
    write(patch) {
      try { localStorage.setItem('rd-prefs', JSON.stringify(Object.assign(this.read(), patch))); } catch (e) { /* storage blocked */ }
    },
  };

  /* ---------- screen-reader status messages ---------- */
  const live = $('#liveStatus');
  function announce(message) {
    if (!live) return;
    live.textContent = '';
    window.setTimeout(() => { live.textContent = message; }, 50);
  }

  /* ---------- mobile menu ---------- */
  const header = $('#siteHeader');
  const menuBtn = $('#menuBtn');
  function setMenu(open) {
    if (!header || !menuBtn) return;
    header.dataset.open = String(open);
    menuBtn.setAttribute('aria-expanded', String(open));
  }
  if (header && menuBtn) {
    menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
    $$('#headerMenu a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        menuBtn.focus();
      }
    });
    document.addEventListener('click', (e) => {
      if (header.dataset.open === 'true' && !header.contains(e.target)) setMenu(false);
    });
  }

  /* ---------- in-page links: go to the section without putting #section in the address ---------- */
  function clearHash() {
    if (!window.location.hash) return;
    try {
      const url = new URL(window.location.href);
      url.hash = '';
      window.history.replaceState(null, '', url);
    } catch (e) { /* file:// pages cannot rewrite the URL */ }
  }
  function focusQuietly(el) {
    if (!el) return;
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  }
  document.addEventListener('click', (e) => {
    // Leave modified clicks alone, so "open in a new tab" keeps working.
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
    if (!link) return;
    const id = link.getAttribute('href').slice(1);
    const target = id === 'top' ? document.body : document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    if (id === 'top') {
      window.scrollTo({ top: 0 }); // smooth or instant, as the stylesheet's scroll-behavior says
      const logo = $('.logo');
      if (logo && link !== logo) logo.focus({ preventScroll: true });
    } else {
      target.scrollIntoView(); // lands below the sticky header because of scroll-padding-top
      // Keyboard and screen-reader users carry on from where they landed, as with a plain anchor.
      focusQuietly(target.matches('main') ? target : ($('h1, h2', target) || target));
    }
    clearHash();
  });
  // An address opened with #section still lands on that section; the # is then taken out of the address bar.
  window.addEventListener('load', () => window.setTimeout(clearHash, 0));

  /* ---------- full site vs recruiter view ---------- */
  const switchButtons = $$('.view-switch [data-set-view]');
  function syncViewButtons() {
    const mode = root.dataset.mode === 'recruiter' ? 'recruiter' : 'full';
    switchButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setView === mode)));
  }
  function setView(view, trigger) {
    const recruiter = view === 'recruiter';
    if (recruiter) root.dataset.mode = 'recruiter'; else delete root.dataset.mode;
    syncViewButtons();
    try {
      const url = new URL(window.location.href);
      if (recruiter) url.searchParams.set('view', 'recruiter'); else url.searchParams.delete('view');
      url.hash = '';
      window.history.replaceState(null, '', url);
    } catch (e) { /* file:// pages cannot rewrite the URL */ }
    window.scrollTo({ top: 0, behavior: 'instant' });
    setMenu(false);
    updateOnScroll();
    // A trigger outside the header disappears with its section, so move focus to the new heading.
    if (trigger && !trigger.closest('.view-switch')) {
      const heading = recruiter ? $('#rsum-name') : $('#hero-title');
      if (heading) heading.focus({ preventScroll: true });
    }
    announce(recruiter ? 'Recruiter view: summary, experience, metrics, skills, education and writing.' : 'Full site view.');
  }
  $$('[data-set-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.setView, b)));
  syncViewButtons();

  /* ---------- theme and accent ---------- */
  const themeBtn = $('#themeToggle');
  const themeMeta = $('meta[name="theme-color"]');
  function setTheme(theme, save) {
    root.dataset.theme = theme;
    if (themeBtn) themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
    if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#0d1014' : '#f7f5ef');
    if (save) prefs.write({ theme });
  }
  if (themeBtn) themeBtn.addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true));
  setTheme(root.dataset.theme === 'dark' ? 'dark' : 'light', false);

  const swatches = $$('[data-accent-set]');
  function setAccent(accent, save) {
    if (!ACCENTS.includes(accent)) return;
    root.dataset.accent = accent;
    swatches.forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.accentSet === accent)));
    if (save) prefs.write({ accent });
  }
  swatches.forEach((s) => s.addEventListener('click', () => setAccent(s.dataset.accentSet, true)));
  setAccent(ACCENTS.includes(root.dataset.accent) ? root.dataset.accent : 'teal', false);

  /* ---------- on scroll: reveal content and mark the current nav link ---------- */
  const sections = $$('main > section');
  const navLinks = new Map($$('.site-nav a[href^="#"]').map((a) => [a.getAttribute('href').slice(1), a]));
  const isShown = (el) => el.offsetParent !== null;
  let pendingReveals = $$('.reveal');

  if (reduceMotion.matches) {
    pendingReveals.forEach((el) => el.classList.add('in'));
    pendingReveals = [];
  } else {
    // From here on, CSS hides .reveal elements until they get the "in" class.
    root.classList.add('js');
  }

  function updateOnScroll() {
    // Reveal everything that has reached the viewport, including content already scrolled past.
    if (pendingReveals.length) {
      const limit = window.innerHeight * 0.94;
      const ready = pendingReveals.filter((el) => isShown(el) && el.getBoundingClientRect().top <= limit);
      if (ready.length) {
        ready.forEach((el) => el.classList.add('in'));
        pendingReveals = pendingReveals.filter((el) => !ready.includes(el));
      }
    }
    // The current section is the one crossing a line 38% of the way down the viewport.
    const line = window.innerHeight * 0.38;
    const current = sections.find((section) => {
      if (!isShown(section)) return false;
      const box = section.getBoundingClientRect();
      return box.top <= line && box.bottom > line;
    });
    navLinks.forEach((link, id) => {
      if (current && current.id === id) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    // Reading progress for the line under the header.
    const scrollable = root.scrollHeight - window.innerHeight;
    const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
    root.style.setProperty('--progress', progress.toFixed(4));
  }
  let scrollQueued = false;
  function queueScrollUpdate() {
    if (scrollQueued) return;
    scrollQueued = true;
    window.requestAnimationFrame(() => {
      scrollQueued = false;
      updateOnScroll();
    });
  }
  window.addEventListener('scroll', queueScrollUpdate, { passive: true });
  window.addEventListener('resize', queueScrollUpdate);
  document.addEventListener('visibilitychange', queueScrollUpdate);
  updateOnScroll();

  /* ---------- hero demo: question → SQL → chart (illustrative data) ---------- */
  const DEMOS = [
    {
      q: 'Which teams closed the most issues last month?',
      unit: 'issues closed',
      sql: [
        'SELECT team, COUNT(*) AS closed',
        'FROM issues',
        "WHERE status = 'CLOSED'",
        '  AND closed_date >= DATE_SUB(',
        '        CURRENT_DATE(), INTERVAL 1 MONTH)',
        'GROUP BY team',
        'ORDER BY closed DESC',
        'LIMIT 4;',
      ],
      rows: [['Platform', 42], ['Search', 31], ['Mobile', 24], ['Infra', 17]],
    },
    {
      q: 'How many P1 bugs are still open, by component?',
      unit: 'open P1 bugs',
      sql: [
        'SELECT component,',
        '       COUNT(*) AS open_p1',
        'FROM issues',
        "WHERE priority = 'P1'",
        "  AND status = 'OPEN'",
        'GROUP BY component',
        'ORDER BY open_p1 DESC',
        'LIMIT 4;',
      ],
      rows: [['Checkout', 9], ['Login', 6], ['Sync', 4], ['Billing', 2]],
    },
    {
      q: 'How long do issues take to resolve, by priority?',
      unit: 'average days to resolve',
      sql: [
        'SELECT priority,',
        '  ROUND(AVG(DATE_DIFF(',
        '    closed_date, created_date, DAY)), 1)',
        '    AS avg_days',
        'FROM issues',
        "WHERE status = 'CLOSED'",
        'GROUP BY priority',
        'ORDER BY priority;',
      ],
      rows: [['P0', 1.4], ['P1', 3.2], ['P2', 8.5], ['P3', 14.1]],
    },
  ];
  const KEYWORDS = /\b(SELECT|FROM|WHERE|AND|GROUP BY|ORDER BY|DESC|LIMIT|AS|INTERVAL|COUNT|AVG|ROUND|DATE_SUB|DATE_DIFF|CURRENT_DATE|MONTH|DAY)\b/g;
  const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // Input is the constant SQL above, escaped first, so innerHTML is safe here.
  const highlight = (sql) => escapeHtml(sql)
    .replace(/'[^']*'/g, (m) => `<span class="str">${m}</span>`)
    .replace(KEYWORDS, '<span class="kw">$1</span>');

  const demoQ = $('#demoQ');
  const demoSql = $('#demoSql');
  const demoUnit = $('#demoUnit');
  const demoChart = $('#demoChart');
  const demoNext = $('#demoNext');
  let demoIndex = 0;

  function renderDemo(index) {
    const demo = DEMOS[index];
    const animate = !reduceMotion.matches;
    const max = Math.max(...demo.rows.map((row) => row[1]));
    demoQ.textContent = demo.q;
    demoSql.innerHTML = highlight(demo.sql.join('\n'));
    demoUnit.textContent = `result · ${demo.unit}`;
    demoChart.textContent = '';
    demo.rows.forEach(([label, value]) => {
      const li = document.createElement('li');
      const lbl = document.createElement('span');
      const track = document.createElement('span');
      const fill = document.createElement('span');
      const val = document.createElement('span');
      lbl.className = 'lbl';
      track.className = 'track';
      fill.className = 'fill';
      val.className = 'val';
      lbl.textContent = label;
      val.textContent = String(value);
      const width = `${Math.round((value / max) * 100)}%`;
      fill.style.setProperty('--v', animate ? '0%' : width);
      track.appendChild(fill);
      li.append(lbl, track, val);
      demoChart.appendChild(li);
      if (animate) window.setTimeout(() => fill.style.setProperty('--v', width), 40);
    });
  }
  if (demoQ && demoSql && demoUnit && demoChart && demoNext) {
    renderDemo(demoIndex);
    demoNext.addEventListener('click', () => {
      demoIndex = (demoIndex + 1) % DEMOS.length;
      renderDemo(demoIndex);
      announce(`Example ${demoIndex + 1} of ${DEMOS.length}: ${DEMOS[demoIndex].q}`);
    });
  }

  /* ---------- case studies: the work cards and the solution names in the PwC entry open a dialog ---------- */
  let caseTrigger = null;
  $$('[data-open-case]').forEach((button) => {
    button.addEventListener('click', () => {
      const dialog = document.getElementById(button.dataset.openCase);
      if (!dialog || typeof dialog.showModal !== 'function') return;
      caseTrigger = button;
      dialog.showModal(); // native modal: traps Tab, closes on Escape
      dialog.scrollTop = 0;
      root.classList.add('dialog-open');
    });
  });
  $$('.case-dialog').forEach((dialog) => {
    // A click that lands on the dialog element itself is a click on the backdrop.
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    $$('[data-close-dialog]', dialog).forEach((b) => b.addEventListener('click', () => dialog.close()));
    dialog.addEventListener('close', () => {
      root.classList.remove('dialog-open');
      if (caseTrigger && document.contains(caseTrigger)) caseTrigger.focus();
      caseTrigger = null;
    });
  });

  /* ---------- project filters ---------- */
  const filterButtons = $$('.filter[data-filter]');
  const projectCards = $$('#projectList .project');
  if (filterButtons.length && projectCards.length) {
    // data-cat can list several categories, e.g. data-cat="comp ml"
    const inCategory = (card, category) => category === 'all' || (card.dataset.cat || '').split(/\s+/).includes(category);
    filterButtons.forEach((button) => {
      const category = button.dataset.filter;
      const count = $('.count', button);
      if (count) count.textContent = String(projectCards.filter((card) => inCategory(card, category)).length);
      button.addEventListener('click', () => {
        filterButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
        let shown = 0;
        projectCards.forEach((card) => {
          const show = inCategory(card, category);
          card.hidden = !show;
          if (show) {
            shown += 1;
            card.classList.add('in'); // a card revealed by a filter may never have scrolled into view
          }
        });
        announce(`${shown} ${shown === 1 ? 'project' : 'projects'} shown.`);
      });
    });
  }

  /* ---------- copy email ---------- */
  const copyBtn = $('#copyEmail');
  const copyLabel = $('#copyLabel');
  const emailLink = $('#emailLink');
  if (copyBtn && copyLabel) {
    const idle = copyLabel.textContent;
    let resetTimer = 0;
    const flash = (text) => {
      copyLabel.textContent = text;
      announce(text);
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => { copyLabel.textContent = idle; }, 2400);
    };
    // Some browsers leave the clipboard promise pending (for example behind a permission prompt),
    // so give up after a moment and fall back to selecting the address.
    const writeWithTimeout = (text) => Promise.race([
      navigator.clipboard.writeText(text),
      new Promise((resolve, reject) => { window.setTimeout(() => reject(new Error('clipboard timed out')), 900); }),
    ]);
    copyBtn.addEventListener('click', async () => {
      try {
        await writeWithTimeout(copyBtn.dataset.email);
        flash('copied');
      } catch (e) {
        // Clipboard unavailable or denied (for example on file://): select the address instead.
        if (emailLink) {
          const range = document.createRange();
          range.selectNodeContents(emailLink);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        }
        flash('address selected');
      }
    });
  }

  /* ---------- footer year ---------- */
  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
