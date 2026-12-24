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
  const onScrollHooks = [];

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
    onScrollHooks.forEach((fn) => fn());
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
  function openCase(id, trigger) {
    const dialog = document.getElementById(id);
    if (!dialog || typeof dialog.showModal !== 'function') return;
    caseTrigger = trigger || null;
    dialog.showModal(); // native modal: traps Tab, closes on Escape
    dialog.scrollTop = 0;
    root.classList.add('dialog-open');
  }
  $$('[data-open-case]').forEach((button) => {
    button.addEventListener('click', () => openCase(button.dataset.openCase, button));
  });
  $$('.case-dialog').forEach((dialog) => {
    // A click that lands on the dialog element itself is a click on the backdrop.
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    $$('[data-close-dialog]', dialog).forEach((b) => b.addEventListener('click', () => dialog.close()));
    dialog.addEventListener('close', () => {
      root.classList.remove('dialog-open');
      if (caseTrigger && document.contains(caseTrigger)) caseTrigger.focus({ preventScroll: true });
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

  /* ---------- helpers the page bot uses to point at things on the page ---------- */
  function inFullSiteOnly(el) {
    return root.dataset.mode === 'recruiter' && !!el.closest('[data-view="full"]');
  }
  function showSection(id) {
    const section = document.getElementById(id);
    if (!section) return;
    if (inFullSiteOnly(section)) setView('full'); // work and projects exist only in the full site
    section.scrollIntoView();
    focusQuietly($('h2', section) || section);
  }
  function showElement(el) {
    if (inFullSiteOnly(el)) setView('full');
    if (el.hidden) {
      // a project card hidden by a filter: go back to "All"
      const all = $('.filter[data-filter="all"]');
      if (all) all.click();
    }
    el.scrollIntoView({ block: 'center' });
    focusQuietly(el);
    el.classList.add('flash');
    window.setTimeout(() => el.classList.remove('flash'), 2200);
  }

  /* ---------- hero network: a slowly turning graph, with signals moving from node to node ---------- */
  const net = $('#heroNet');
  if (net && typeof net.getContext === 'function') {
    const ctx = net.getContext('2d');
    const COUNT = 46;
    // A fixed layout (a golden-angle spiral on a squashed sphere), so the picture is the same on every visit.
    const points = Array.from({ length: COUNT }, (_, i) => {
      const y = 1 - ((i + 0.5) * 2) / COUNT;
      const ring = Math.sqrt(1 - y * y);
      const turn = i * 2.399963;
      const reach = 0.7 + 0.3 * (((i * 7919) % 13) / 12);
      return [Math.cos(turn) * ring * reach, y * reach * 0.88, Math.sin(turn) * ring * reach];
    });
    // Each node is joined to its three nearest neighbours.
    const edges = [];
    const links = points.map(() => []);
    points.forEach((p, i) => {
      points
        .map((q, j) => [(p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2, j])
        .filter((pair) => pair[1] !== i)
        .sort((a, b) => a[0] - b[0])
        .slice(0, 3)
        .forEach((pair) => {
          const j = pair[1];
          if (links[i].includes(j)) return;
          links[i].push(j);
          links[j].push(i);
          edges.push([i, j]);
        });
    });
    const signals = Array.from({ length: 6 }, (_, k) => {
      const from = (k * 8) % COUNT;
      return { from, to: links[from][0], t: k / 6 };
    });
    let colors = ['#0f766e', '#0e7490', '#1d4ed8'];
    let dpr = 1;
    let angle = 0.6;
    let tilt = 0;
    let tiltTarget = 0;
    let yaw = 0;
    let yawTarget = 0;
    let last = 0;
    let frameId = 0;
    let onScreen = false;

    const readColors = () => {
      const style = window.getComputedStyle(root);
      colors = ['--t1', '--t2', '--t3'].map((name, i) => style.getPropertyValue(name).trim() || colors[i]);
    };
    const resize = () => {
      const box = net.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      net.width = Math.max(1, Math.round(box.width * dpr));
      net.height = Math.max(1, Math.round(box.height * dpr));
    };
    const draw = () => {
      const w = net.width;
      const h = net.height;
      ctx.clearRect(0, 0, w, h);
      if (w < 8 || h < 8) return;
      const radius = Math.min(w, h) * 0.45;
      const sinY = Math.sin(angle + yaw);
      const cosY = Math.cos(angle + yaw);
      const sinX = Math.sin(0.34 + tilt);
      const cosX = Math.cos(0.34 + tilt);
      // turn each point, then project it; the third value is nearness (0 far, 1 near)
      const placed = points.map((p) => {
        const x1 = p[0] * cosY + p[2] * sinY;
        const z1 = p[2] * cosY - p[0] * sinY;
        const y1 = p[1] * cosX - z1 * sinX;
        const z2 = z1 * cosX + p[1] * sinX;
        const scale = 2.8 / (2.8 - z2);
        return [w / 2 + x1 * radius * scale, h / 2 + y1 * radius * scale, (z2 + 1) / 2, scale];
      });
      ctx.lineWidth = dpr;
      ctx.strokeStyle = colors[1];
      edges.forEach((edge) => {
        const a = placed[edge[0]];
        const b = placed[edge[1]];
        ctx.globalAlpha = 0.08 + 0.26 * ((a[2] + b[2]) / 2);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      });
      placed.forEach((p, i) => {
        ctx.globalAlpha = 0.25 + 0.65 * p[2];
        ctx.fillStyle = colors[i % 3];
        ctx.beginPath();
        ctx.arc(p[0], p[1], (1.2 + 2.6 * p[2]) * dpr * p[3] * 0.85, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = colors[2];
      signals.forEach((s) => {
        const a = placed[s.from];
        const b = placed[s.to];
        const x = a[0] + (b[0] - a[0]) * s.t;
        const y = a[1] + (b[1] - a[1]) * s.t;
        const near = a[2] + (b[2] - a[2]) * s.t;
        ctx.globalAlpha = 0.14 + 0.12 * near;
        ctx.beginPath();
        ctx.arc(x, y, 7 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.55 + 0.45 * near;
        ctx.beginPath();
        ctx.arc(x, y, 2.4 * dpr, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    };
    const step = (now) => {
      const dt = Math.min(50, now - (last || now));
      last = now;
      angle += dt * 0.00011;
      tilt += (tiltTarget - tilt) * 0.04;
      yaw += (yawTarget - yaw) * 0.04;
      signals.forEach((s) => {
        s.t += dt / 1500;
        if (s.t < 1) return;
        const onward = links[s.to].filter((n) => n !== s.from);
        const next = onward.length ? onward[Math.floor(Math.random() * onward.length)] : s.from;
        s.from = s.to;
        s.to = next;
        s.t = 0;
      });
      draw();
      frameId = window.requestAnimationFrame(step);
    };
    // Runs only while the hero is on screen, the tab is visible and motion is allowed. Otherwise it is a still picture.
    const sync = () => {
      const run = onScreen && !document.hidden && !reduceMotion.matches;
      if (run && !frameId) {
        last = 0;
        frameId = window.requestAnimationFrame(step);
      }
      if (!run && frameId) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }
      if (!run) draw();
    };
    const redraw = () => {
      resize();
      if (!frameId) draw();
    };
    readColors();
    resize();
    if ('ResizeObserver' in window) new ResizeObserver(redraw).observe(net);
    else window.addEventListener('resize', redraw);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        onScreen = entries[0].isIntersecting;
        sync();
      }).observe(net);
    } else {
      onScreen = true;
    }
    document.addEventListener('visibilitychange', sync);
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', sync);
    new MutationObserver(() => {
      readColors();
      if (!frameId) draw();
    }).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });
    window.addEventListener('pointermove', (e) => {
      yawTarget = (e.clientX / window.innerWidth - 0.5) * 0.5;
      tiltTarget = (e.clientY / window.innerHeight - 0.5) * 0.3;
    }, { passive: true });
    sync();
  }

  /* ---------- numbers count up the first time they come into view ---------- */
  if (!reduceMotion.matches && 'IntersectionObserver' in window) {
    const PLAIN_NUMBER = /^(\d+(?:\.\d+)?)(%?)$/;
    const countUp = (el) => {
      const final = el.textContent.trim();
      const m = PLAIN_NUMBER.exec(final);
      if (!m) return;
      const target = parseFloat(m[1]);
      const decimals = (m[1].split('.')[1] || '').length;
      // Screen readers get the real value throughout; only the visible copy counts.
      const shown = document.createElement('span');
      const spoken = document.createElement('span');
      shown.setAttribute('aria-hidden', 'true');
      shown.className = 'counting';
      spoken.className = 'sr';
      spoken.textContent = final;
      el.dataset.final = final;
      el.textContent = '';
      el.append(shown, spoken);
      const start = window.performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / 1100);
        shown.textContent = (target * (1 - Math.pow(1 - t, 3))).toFixed(decimals) + m[2];
        if (t < 1) {
          window.requestAnimationFrame(tick);
        } else {
          el.textContent = final;
          delete el.dataset.final;
        }
      };
      tick(start);
    };
    const watcher = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        watcher.unobserve(entry.target);
        // the hero numbers wait for the hero to finish fading in
        window.setTimeout(() => countUp(entry.target), entry.target.closest('.stats') ? 650 : 120);
      });
    }, { threshold: 0.6 });
    $$('.stats strong, .metric strong').forEach((el) => {
      if (PLAIN_NUMBER.test(el.textContent.trim())) watcher.observe(el);
    });
  }

  /* ---------- page bot (Ardy): answers questions from what is written on this page ---------- */
  const bot = $('#bot');
  const botPanel = $('#botPanel');
  const botLaunch = $('#botLaunch');
  const botLog = $('#botLog');
  const botForm = $('#botForm');
  const botInput = $('#botInput');
  if (bot && botPanel && botLaunch && botLog && botForm && botInput) {
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const mailLink = $('#emailLink');

    // ----- reading the page. Every fact the bot gives is text taken from the page at the moment it is asked.
    const textOf = (el) => {
      if (!el) return '';
      if (el.dataset && el.dataset.final) return el.dataset.final; // a number that is still counting up
      const copy = el.cloneNode(true);
      $$('.sr, svg, [aria-hidden="true"]', copy).forEach((n) => n.remove());
      return copy.textContent.replace(/\s+/g, ' ').trim();
    };
    const textNodes = (el) => {
      const out = [];
      if (!el) return out;
      el.childNodes.forEach((n) => {
        const t = n.textContent.replace(/\s+/g, ' ').trim();
        if (t) out.push(t);
      });
      return out;
    };

    // ----- words
    const STOP = new Set(('a an and are as at be been but by can could did do does for from had has have he her him his how i if in into is it its ' +
      'me my of on or our she so than that the their them then there these they this to was we were what when where which who whom why will with would you your ' +
      'about tell show give know any some much many more most please also just use used uses using got get ritwik dalmia ritwiks ' +
      'explain describe mean means want need like think say look find see there here now today well lot lots bit').split(' '));
    const IRREGULAR = {
      built: 'build', led: 'lead', wrote: 'write', written: 'write', ran: 'run', won: 'win', llms: 'llm', apis: 'api', db: 'database', dbs: 'database',
      eval: 'evaluation', evals: 'evaluation', evaluate: 'evaluation', evaluated: 'evaluation', evaluating: 'evaluation', agentic: 'agent',
    };
    const fold = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2019']/g, '');
    const stem = (word) => {
      let w = IRREGULAR[word] || word;
      if (/\d/.test(w) || w.length < 4) return w;
      let cut = false;
      if (w.endsWith('ies')) {
        w = `${w.slice(0, -3)}y`;
      } else if (w.endsWith('ing') && w.length > 5) {
        w = w.slice(0, -3);
        cut = true;
      } else if (w.endsWith('ed') && w.length > 4) {
        w = w.slice(0, -2);
        cut = true;
      } else if (w.endsWith('s') && !/(ss|us|is)$/.test(w)) {
        w = w.slice(0, -1);
      }
      if (cut && /([^aeioulszdf])\1$/.test(w)) w = w.slice(0, -1); // shipped -> ship
      if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1); // close, closed -> clos
      return w;
    };
    const rawWords = (s) => (fold(s).match(/[a-z0-9]+/g) || []).filter((w) => !STOP.has(w));
    const tokens = (s) => rawWords(s).map(stem);
    // Words that say what kind of answer is wanted, without making the question specific.
    const GENERIC = new Set(('experience career work job role position skill stack tool toolbox tech technical technology language framework project hackathon ' +
      'competition education degree study university college school qualification certification certified certificate cert credential badge article blog post ' +
      'writing explainer impact metric number result kpi stat statistic award recognition prize achievement win winner runner list all main top best key recent ' +
      'latest current kind type thing detail info information background summary overview introduction profile company employer year system solution product ' +
      'case side open source portfolio ai build make made ship good great strong really very').split(' ').map(stem));

    // ----- the index: one entry per sentence-sized piece of the page
    let docs = null;
    let vocab = null; // stem -> number of entries that contain it
    let surface = null; // stem -> a word from the page that has that stem, for showing to people
    let averageLength = 1;
    function buildIndex() {
      docs = [];
      vocab = new Map();
      surface = new Map();
      const add = (label, text, act, extra) => {
        if (!text || text.length < 6) return;
        const counts = new Map();
        const words = rawWords(`${label} ${text} ${extra || ''}`);
        words.forEach((w) => {
          const t = stem(w);
          counts.set(t, (counts.get(t) || 0) + 1);
          if (!surface.has(t)) surface.set(t, w);
        });
        docs.push({ label, text, act, counts, length: words.length });
      };

      $$('.timeline .job').forEach((job) => {
        const where = `${textOf($('h3', job))} · ${textOf($('.job-role', job))}`;
        add(where, textOf($('.job-desc', job)), { el: job });
        $$('.impact li', job).forEach((li) => add(where, textOf(li), { el: job }));
        $$('.solutions li', job).forEach((li) => {
          const button = $('[data-open-case]', li);
          if (button) add(`AI solution · ${textOf(button)}`, textOf($(':scope > span', li)), { open: button.dataset.openCase, name: textOf(button) });
        });
      });
      $$('.case-dialog').forEach((dialog) => {
        const title = textOf($('h3', dialog));
        const label = `Case study · ${title}`;
        const act = { open: dialog.id, name: title };
        const where = textOf($('.case-where', dialog));
        add(label, textOf($('.case-sum', dialog)), act, where);
        $$('.case-points li', dialog).forEach((li) => add(label, textOf(li), act, where));
        const chips = $('.chips', dialog);
        if (chips) add(label, `${chips.getAttribute('aria-label') || 'Stack'}: ${$$('li', chips).map(textOf).join(', ')}`, act);
      });
      $$('#projectList .project').forEach((card) => {
        const parts = $$(':scope > p:not(.project-tag)', card).map(textOf).filter(Boolean);
        add(`Project · ${textOf($('h3', card))}`, parts.join(' '), { el: card }, textOf($('.project-tag', card)));
      });
      $$('#skills .tool-group').forEach((group) => {
        add(`Skills · ${textOf($('h3', group))}`, $$('.chips li', group).map(textOf).join(', '), { go: 'skills' });
      });
      $$('#education .cred').forEach((group) => {
        const heading = textOf($('h3', group));
        $$('li', group).forEach((li) => add(heading, `${textOf($('strong', li))} · ${textOf($(':scope > span', li))}`, { go: 'education' }));
      });
      $$('#impact .metric').forEach((m) => {
        add('Impact', `${textOf($('strong', m))} ${textOf($('.metric-label', m))} (${textOf($('.metric-note', m))})`, { go: 'impact' });
      });
      $$('#impact .chart').forEach((chart) => {
        const label = `Impact · ${textOf($('figcaption strong', chart))}`;
        const total = textOf($('figcaption span', chart));
        const rows = $$('li', chart)
          .map((li) => [textOf($('.vlbl, .hlbl', li)), textOf($('.vval, .hval', li))])
          .filter((row) => row[0] && row[1])
          .map((row) => `${row[0]}: ${row[1]}`);
        const notes = textNodes($('.chart-note', chart));
        if (rows.length) add(label, `${total}. ${rows.join('; ')}`, { el: chart });
        else if (notes.length) add(label, `${total}. ${notes.join(', ')}`, { el: chart });
        notes.filter((n) => n.length > 60).forEach((n) => add(label, n.replace(/^[a-z]+\.\s+/, ''), { el: chart }));
      });
      $$('#writing .post').forEach((post) => {
        const link = $('h3 a', post);
        const title = textOf($('h3', post));
        const where = textOf($('.post-where', post)) || textOf($('.posts-label', post.closest('.posts-more') || post));
        const text = [textOf($('.post-desc', post)), textOf($('.post-meta', post))].filter(Boolean).join(' · ') || where;
        add(`Article · ${title}`, text, link ? { href: link.href, label: 'read the article' } : { go: 'writing' }, where);
      });
      add('Summary', textOf($('.rsum-summary')), { go: 'experience' });
      add('Introduction', textOf($('.lede')), { go: 'experience' });

      docs.forEach((d) => d.counts.forEach((count, t) => vocab.set(t, (vocab.get(t) || 0) + 1)));
      averageLength = docs.reduce((sum, d) => sum + d.length, 0) / Math.max(1, docs.length);
    }

    // BM25 over the entries. "must" holds the words that make the question specific: an entry needs at least one.
    function search(queryTokens, must) {
      const unique = Array.from(new Set(queryTokens)).filter((t) => vocab.has(t));
      const total = docs.length;
      const scored = [];
      docs.forEach((d) => {
        if (must.length && !must.some((t) => d.counts.has(t))) return;
        let score = 0;
        unique.forEach((t) => {
          const f = d.counts.get(t);
          if (!f) return;
          const idf = Math.log(1 + (total - vocab.get(t) + 0.5) / (vocab.get(t) + 0.5));
          score += (idf * f * 2.4) / (f + 1.4 * (0.25 + (0.75 * d.length) / averageLength));
        });
        if (score > 0) scored.push({ d, score });
      });
      scored.sort((a, b) => b.score - a.score);
      const picked = [];
      const perLabel = new Map();
      for (let i = 0; i < scored.length && picked.length < 3; i++) {
        const entry = scored[i];
        if (entry.score < scored[0].score * 0.6) break;
        const seen = perLabel.get(entry.d.label) || 0;
        const sameThing = picked.some((p) => p.act.open && p.act.open === entry.d.act.open);
        if (seen >= 1 || sameThing) continue;
        perLabel.set(entry.d.label, seen + 1);
        picked.push(entry.d);
      }
      return picked;
    }

    // A word the page does not have may be a typo for one it does.
    function editDistance(a, b) {
      const row = Array.from({ length: b.length + 1 }, (_, i) => i);
      for (let i = 1; i <= a.length; i++) {
        let diagonal = row[0];
        row[0] = i;
        for (let j = 1; j <= b.length; j++) {
          const above = row[j];
          row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
          diagonal = above;
        }
      }
      return row[b.length];
    }
    function closestKnown(t) {
      if (t.length < 5 || /\d/.test(t)) return null;
      const limit = t.length >= 8 ? 2 : 1;
      let best = null;
      let bestDistance = limit + 1;
      vocab.forEach((count, known) => {
        if (known[0] !== t[0] || Math.abs(known.length - t.length) > limit) return;
        const d = editDistance(t, known);
        if (d < bestDistance) {
          best = known;
          bestDistance = d;
        }
      });
      return best;
    }

    // ----- answers that are put together from named parts of the page
    const emailAct = () => (mailLink ? [{ href: mailLink.href, label: textOf(mailLink) }] : []);
    const ANSWERS = {
      hello: () => ({ text: 'Hi! Ask me about Ritwik’s work, skills or experience, or pick a question below.' }),
      thanks: () => ({ text: 'Any time. I’ll be down here in the corner.' }),
      bot: () => ({
        text: 'I’m Ardy, a small bot that lives on this page. I search what is written here and point you to it. There is no LLM behind me, and nothing you type leaves your browser. The real agents are in the work section.',
        acts: [{ go: 'work', label: 'see the real agents' }],
      }),
      hire: () => ({ text: 'That’s one for Ritwik himself. I only know what is written on this page.', acts: emailAct() }),
      resume: () => {
        const pdf = $('.rsum-actions a[href]');
        return {
          text: 'Two ways to get the short version:',
          acts: [].concat(pdf ? [{ href: pdf.href, label: textOf(pdf) }] : [], [{ view: 'recruiter', label: 'open the recruiter view' }]),
        };
      },
      contact: () => ({
        text: 'Email is the direct line. The rest of his profiles are here too:',
        acts: emailAct().concat($$('.contact-links a').map((a) => ({ href: a.href, label: textOf(a) }))),
      }),
      location: () => ({ text: 'From the top of the page:', quote: textOf($('.status')), acts: [{ go: 'contact' }] }),
      about: () => ({ text: 'In his own words, from the top of the page:', quote: textOf($('.lede')), acts: [{ go: 'experience' }, { view: 'recruiter', label: 'open the recruiter view' }] }),
      solutions: () => {
        const buttons = $$('.solutions [data-open-case]');
        const job = buttons.length ? buttons[0].closest('.job') : null;
        return {
          text: `${buttons.length} AI solutions are listed under ${textOf($('h3', job))}. Pick one to see how it works:`,
          acts: buttons.map((b) => ({ open: b.dataset.openCase, label: textOf(b) })),
        };
      },
      stack: () => ({
        text: 'From the skills section:',
        items: $$('#skills .tool-group').map((g) => ({ term: textOf($('h3', g)), text: $$('.chips li', g).map(textOf).join(', ') })),
        acts: [{ go: 'skills' }],
      }),
      experience: () => {
        const jobs = $$('.timeline .job');
        return {
          text: `${jobs.length} roles, newest first:`,
          items: jobs.map((job) => {
            const when = textNodes($('.job-when', job));
            return { term: textOf($('h3', job)), text: [textOf($('.job-role', job))].concat(when).join(' · ') };
          }),
          acts: [{ go: 'experience' }],
        };
      },
      certs: () => {
        const rows = $$('#education .cred-full li');
        return {
          text: `${rows.length} certifications, newest first:`,
          items: rows.map((li) => ({ term: textOf($('strong', li)), text: textOf($(':scope > span', li)) })),
          acts: [{ go: 'education' }],
        };
      },
      education: () => ({
        text: 'From the education section:',
        items: $$('#education .cred:not(.cred-wide):not(.cred-full) li').map((li) => ({ term: textOf($('strong', li)), text: textOf($(':scope > span', li)) })),
        acts: [{ go: 'education' }],
      }),
      awards: () => ({
        text: 'From the recognition list:',
        items: $$('#education .cred-wide li').map((li) => ({ term: textOf($('strong', li)), text: textOf($(':scope > span', li)) })),
        acts: [{ go: 'education' }],
      }),
      impact: () => ({
        text: textOf($('#impact .sec-head h2')),
        items: $$('#impact .metric').map((m) => ({ term: textOf($('strong', m)), text: `${textOf($('.metric-label', m))} (${textOf($('.metric-note', m))})` })),
        acts: [{ go: 'impact' }],
      }),
      projects: () => ({
        text: 'Projects on the page, by kind:',
        items: $$('.filter[data-filter]').map((b) => ({ term: textOf($('.count', b)), text: textNodes(b)[0] })),
        more: 'Name a topic and I’ll look for it.',
        acts: [{ go: 'projects' }],
      }),
      writing: () => {
        const medium = $$('#writing .posts-more .post').length;
        return {
          text: textOf($('#writing .sec-sub')),
          more: medium ? `Plus ${medium} earlier posts on Medium (titles listed on the full site).` : '',
          acts: $$('#writing .post h3 a').map((a) => ({ href: a.href, label: textOf(a) })).concat([{ go: 'writing' }]),
        };
      },
    };
    // These win whatever else the question says.
    const HARD = [
      ['hello', /^(hi|hey|hello|hola|namaste|yo|good (morning|afternoon|evening))\b[\s!.,]*$/],
      ['thanks', /^(thanks|thank you|thx|ty|great|cool|nice|ok|okay|bye|goodbye)\b[\s!.,]*$/],
      ['bot', /\b(who|what) are you\b|\byour name\b|\bare you (a|an|the|real|human|ai)\b|\bhow do you work\b|\bwhat can you\b|\bwhich (model|llm)\b|\bardy\b|^help\b/],
      ['hire', /\b(hire|hiring|available|availability|open to|notice period|salary|ctc|compensation|relocat\w*|visa|joining|looking for (a )?(job|role|work))\b/],
      ['resume', /\b(resume|cv|curriculum)\b/],
      ['contact', /\b(contact|reach|e-?mail|mail id|linkedin|github|phone|mobile|whatsapp|get in touch|connect with|socials?)\b/],
      ['location', /\bwhere\b.*\b(based|live|lives|located|from)\b|\b(location|city|country|timezone)\b/],
    ];
    // These answer a general question. A specific one ("experience with FastAPI") goes to the search instead.
    const SOFT = [
      ['about', /\bwho is\b|\bwhat does (he|ritwik) do\b|\babout (him|ritwik)\b|\b(introduce|introduction|summary|summarise|summarize|overview|background|profile|tldr)\b/],
      ['solutions', /\b(ai|llm|agent)\w*\b.*\b(solutions?|systems?|projects?|products?|work|built|build|made|shipped)\b|\bwhat (has|did) (he|ritwik) (built|build|made|make|ship)|\bcase stud/],
      ['stack', /\b(tech|technical|stack|skills?|tools?|toolbox|technolog\w*|languages?|frameworks?)\b/],
      ['certs', /\b(certif\w*|certs?|credentials?|badges?)\b/],
      ['education', /\b(education|degrees?|stud(y|ied|ies)|universit\w*|college|school|qualifications?|graduat\w*)\b/],
      ['awards', /\b(awards?|recognition|won|win|wins|winner|runner|prizes?|achievements?)\b/],
      ['experience', /\b(experience|career|work history|employers?|companies|company|jobs?|roles?|years)\b|\bwhere (has|did|does) (he|ritwik) work/],
      ['impact', /\b(impact|metrics?|numbers?|results?|kpis?|stats|statistics)\b/],
      ['projects', /\b(projects?|hackathons?|competitions?|open source|portfolio)\b/],
      ['writing', /\b(blogs?|articles?|writing|writes?|posts?|explainers?)\b/],
    ];

    function answerFor(question) {
      if (!docs) buildIndex();
      const q = fold(question);
      const hard = HARD.find((pair) => pair[1].test(q));
      if (hard) return ANSWERS[hard[0]]();
      const soft = SOFT.find((pair) => pair[1].test(q));

      // the words that make this question about something in particular
      const corrected = [];
      const specific = [];
      const unknown = [];
      rawWords(question).forEach((w) => {
        const t = stem(w);
        if (GENERIC.has(t)) return;
        if (vocab.has(t)) {
          specific.push(t);
          return;
        }
        const near = closestKnown(t);
        if (near) {
          specific.push(near);
          corrected.push([w, surface.get(near) || near]);
        } else {
          unknown.push(w);
        }
      });

      if (soft && soft[0] === 'solutions' && !unknown.length && specific.every((t) => t === 'agent' || t === 'llm')) {
        return ANSWERS.solutions();
      }
      const missing = unknown.slice(0, 3).map((w) => `“${w}”`).join(' or ');
      if (specific.length) {
        const found = search(tokens(question).concat(specific), specific);
        if (found.length) {
          let lead = 'Here is what the page says:';
          if (corrected.length) lead = `I couldn’t find “${corrected[0][0]}” on this page, so I looked for “${corrected[0][1]}”:`;
          else if (unknown.length) lead = `I couldn’t find ${missing} on this page. Here is what it says about the rest:`;
          return { text: lead, snips: found };
        }
      }
      if (soft && !unknown.length) return ANSWERS[soft[0]]();
      if (unknown.length) {
        return { text: `I couldn’t find ${missing} on this page. That only means it isn’t written here. Ritwik can tell you more:`, acts: emailAct() };
      }
      const loose = tokens(question);
      const found = loose.length ? search(loose, []) : [];
      if (found.length) return { text: 'Here is what the page says:', snips: found };
      return { text: 'I couldn’t find that on this page, and the page is all I know. Try one of the questions below, or ask Ritwik directly:', acts: emailAct() };
    }

    // ----- drawing the conversation. Text always goes in as text, never as HTML.
    const make = (tag, className, text) => {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text) el.textContent = text;
      return el;
    };
    const short = (text) => (text.length > 300 ? `${text.slice(0, text.lastIndexOf(' ', 290))} …` : text);
    function actionNode(act) {
      if (act.href) {
        const a = make('a', 'bot-act', act.label);
        a.href = act.href;
        if (!/^mailto:/.test(act.href)) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.append(make('span', 'sr', ' (opens in a new tab)'));
        }
        return a;
      }
      const b = make('button', 'bot-act');
      b.type = 'button';
      const leaveOnPhones = () => {
        if (window.innerWidth < 720) setOpen(false, false); // the chat would cover what it points at
      };
      if (act.open) {
        b.textContent = act.label || 'how it works';
        if (!act.label && act.name) b.append(make('span', 'sr', `: ${act.name}`));
        b.setAttribute('aria-haspopup', 'dialog');
        b.addEventListener('click', () => openCase(act.open, b));
      } else if (act.el) {
        b.textContent = act.label || 'show it on the page';
        b.addEventListener('click', () => {
          leaveOnPhones();
          showElement(act.el);
        });
      } else if (act.go) {
        b.textContent = act.label || `go to ${act.go}`;
        b.addEventListener('click', () => {
          leaveOnPhones();
          showSection(act.go);
        });
      } else if (act.view) {
        b.textContent = act.label;
        b.addEventListener('click', () => {
          leaveOnPhones();
          setView(act.view, b);
        });
      }
      return b;
    }
    function messageNode(answer) {
      const box = make('div', 'bot-msg from-bot');
      box.append(make('span', 'sr', 'Ardy: '));
      if (answer.text) box.append(make('p', '', answer.text));
      if (answer.quote) box.append(make('blockquote', 'bot-quote', answer.quote));
      if (answer.items && answer.items.length) {
        const list = make('ul', 'bot-list');
        answer.items.forEach((item) => {
          const li = make('li');
          li.append(make('strong', '', item.term), document.createTextNode(` ${item.text}`));
          list.append(li);
        });
        box.append(list);
      }
      (answer.snips || []).forEach((d) => {
        const snip = make('div', 'bot-snip');
        snip.append(make('p', 'bot-src mono', d.label), make('p', '', short(d.text)));
        const acts = make('div', 'bot-acts');
        acts.append(actionNode(d.act));
        snip.append(acts);
        box.append(snip);
      });
      if (answer.more) box.append(make('p', '', answer.more));
      if (answer.acts && answer.acts.length) {
        const acts = make('div', 'bot-acts');
        answer.acts.forEach((act) => acts.append(actionNode(act)));
        box.append(acts);
      }
      return box;
    }
    function scrollLogTo(node) {
      const top = Math.max(0, node.offsetTop - 10);
      if (typeof botLog.scrollTo === 'function') botLog.scrollTo({ top, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      else botLog.scrollTop = top;
    }
    function ask(question, intent) {
      const text = question.replace(/\s+/g, ' ').trim().slice(0, 160);
      if (!text) return;
      const mine = make('div', 'bot-msg from-user');
      mine.append(make('span', 'sr', 'You: '), make('p', '', text));
      botLog.append(mine);
      const finish = () => {
        let answer;
        try {
          answer = intent && ANSWERS[intent] ? ANSWERS[intent]() : answerFor(text);
        } catch (e) {
          answer = { text: 'Something went wrong on my side. The page itself has everything, or ask Ritwik directly:', acts: emailAct() };
        }
        botLog.append(messageNode(answer));
        while (botLog.children.length > 40) botLog.firstElementChild.remove();
        scrollLogTo(mine);
        delete bot.dataset.state;
      };
      if (reduceMotion.matches) {
        finish();
        return;
      }
      const typing = make('div', 'bot-msg from-bot bot-typing');
      typing.setAttribute('aria-hidden', 'true');
      typing.append(make('i'), make('i'), make('i'));
      botLog.append(typing);
      scrollLogTo(mine);
      bot.dataset.state = 'thinking';
      window.setTimeout(() => {
        typing.remove();
        finish();
      }, 420);
    }

    // ----- opening and closing
    let welcomed = false;
    const syncSize = () => {
      bot.dataset.big = String(window.scrollY < 140 && botPanel.hidden);
    };
    function setOpen(open, returnFocus) {
      botPanel.hidden = !open;
      botLaunch.setAttribute('aria-expanded', String(open));
      bot.dataset.greet = 'false';
      syncSize();
      if (open) {
        if (!welcomed) {
          welcomed = true;
          botLog.append(messageNode({
            text: 'Hi, I’m Ardy. I know this page by heart, so ask me about Ritwik’s work, skills or experience. I search the page and point you to the answer. No LLM, and nothing you type leaves your browser.',
          }));
        }
        // On a phone, focusing the box would pop the keyboard over the chat, so focus the panel instead.
        (finePointer ? botInput : botPanel).focus({ preventScroll: true });
      } else if (returnFocus) {
        botLaunch.focus({ preventScroll: true });
      }
    }
    botLaunch.addEventListener('click', () => setOpen(botPanel.hidden, true));
    const closeButton = $('#botClose');
    if (closeButton) closeButton.addEventListener('click', () => setOpen(false, true));
    bot.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !botPanel.hidden) {
        e.stopPropagation();
        setOpen(false, true);
      }
    });
    botForm.addEventListener('submit', (e) => {
      e.preventDefault();
      ask(botInput.value);
      botInput.value = '';
    });
    $$('#botChips [data-ask]').forEach((chip) => chip.addEventListener('click', () => ask(chip.textContent, chip.dataset.ask)));

    // ----- small touches: the hello bubble, a bigger bot at the top of the page, eyes that follow the pointer
    onScrollHooks.push(syncSize);
    let greeted = false;
    try { greeted = window.sessionStorage.getItem('rd-bot') === '1'; } catch (e) { /* storage blocked */ }
    if (!greeted) {
      window.setTimeout(() => { if (botPanel.hidden) bot.dataset.greet = 'true'; }, 1800);
      window.setTimeout(() => { bot.dataset.greet = 'false'; }, 9500);
      try { window.sessionStorage.setItem('rd-bot', '1'); } catch (e) { /* storage blocked */ }
    }
    if (finePointer && !reduceMotion.matches) {
      let pointerX = 0;
      let pointerY = 0;
      let lookQueued = false;
      window.addEventListener('pointermove', (e) => {
        pointerX = e.clientX;
        pointerY = e.clientY;
        if (lookQueued) return;
        lookQueued = true;
        window.requestAnimationFrame(() => {
          lookQueued = false;
          const box = botLaunch.getBoundingClientRect();
          const dx = pointerX - (box.left + box.width / 2);
          const dy = pointerY - (box.top + box.height / 2);
          const far = Math.hypot(dx, dy) || 1;
          const pull = Math.min(1, far / 260);
          botLaunch.style.setProperty('--bx', ((dx / far) * pull).toFixed(3));
          botLaunch.style.setProperty('--by', ((dy / far) * pull).toFixed(3));
        });
      }, { passive: true });
    }
    // When a phone keyboard covers the bottom of the screen, lift the chat above it.
    if (window.visualViewport) {
      const lift = () => {
        const view = window.visualViewport;
        const covered = document.activeElement === botInput ? Math.max(0, window.innerHeight - view.height - view.offsetTop) : 0;
        bot.style.setProperty('--kb', `${Math.round(covered)}px`);
      };
      window.visualViewport.addEventListener('resize', lift);
      window.visualViewport.addEventListener('scroll', lift);
      botInput.addEventListener('blur', lift);
    }
    bot.hidden = false;
    syncSize();
  }

  /* ---------- footer year ---------- */
  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
