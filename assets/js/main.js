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
  // Some browsers leave the clipboard promise pending (for example behind a permission prompt),
  // so give up after a moment and let the caller fall back.
  const copyText = (text) => Promise.race([
    navigator.clipboard.writeText(text),
    new Promise((resolve, reject) => { window.setTimeout(() => reject(new Error('clipboard timed out')), 900); }),
  ]);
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
    copyBtn.addEventListener('click', async () => {
      try {
        await copyText(copyBtn.dataset.email);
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
  const botChips = $('#botChips');
  const botClear = $('#botClear');
  const botForm = $('#botForm');
  const botInput = $('#botInput');
  const botAvatarSvg = $('.bot-avatar .bot-svg', bot || document);
  if (bot && botPanel && botLaunch && botLog && botChips && botForm && botInput) {
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const mailLink = $('#emailLink');

    // ----- mood: drives the header avatar and the launcher face
    let moodTimer = 0;
    function setMood(name, holdMs) {
      window.clearTimeout(moodTimer);
      bot.dataset.mood = name || 'idle';
      if (holdMs) {
        moodTimer = window.setTimeout(() => { bot.dataset.mood = 'idle'; }, holdMs);
      }
    }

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

    // ----- words, stemming and synonyms (strictly pointing to words that actually appear on the page)
    const STOP = new Set(('a an and are as at be been but by can could did do does for from had has have he her him his how i if in into is it its ' +
      'me my of on or our she so than that the their them then there these they this to was we were what when where which who whom why will with would you your ' +
      'about tell show give know any some much many more most please also just use used uses using got get ritwik dalmia ritwiks ' +
      'explain describe mean means want need like think say look find see there here now today well lot lots bit switch change turn set mode').split(' '));
    const IRREGULAR = {
      built: 'build', led: 'lead', wrote: 'write', written: 'write', ran: 'run', won: 'win', llms: 'llm', apis: 'api', db: 'database', dbs: 'database',
      eval: 'evaluation', evals: 'evaluation', evaluate: 'evaluation', evaluated: 'evaluation', evaluating: 'evaluation', agentic: 'agent',
      jewelry: 'jewellery', jewellery: 'jewellery',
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
    const SYNONYMS = {
      ml: ['machine', 'learning', 'pytorch', 'scikit'],
      dl: ['deep', 'learning', 'pytorch'],
      nlp: ['nlp', 'bert', 'roberta', 'xlnet', 'language', 'semantic'],
      rag: ['rag', 'semantic', 'retrieval', 'chunking'],
      genai: ['llm', 'agent', 'gen'],
      generative: ['llm', 'agent', 'gen'],
      ocr: ['ocr', 'tesseract', 'opencv', 'scan'],
      vision: ['vision', 'opencv', 'ocr'],
      kg: ['knowledge', 'graph', 'rdf'],
      graph: ['knowledge', 'graph', 'rdf'],
      nl2sql: ['nl2sql', 'sql', 'query'],
      text2sql: ['nl2sql', 'sql', 'query'],
      sse: ['server', 'sent', 'event', 'async'],
      streaming: ['server', 'sent', 'event', 'stream'],
      auth: ['sso', 'saml', 'oauth', 'sign', 'access', 'rbac'],
      sso: ['sso', 'saml', 'oauth', 'sign'],
      login: ['sso', 'sign', 'access'],
      signin: ['sso', 'sign', 'access'],
      security: ['sso', 'rbac', 'access', 'privacy'],
      gcp: ['google', 'cloud'],
      cloud: ['google', 'cloud', 'docker', 'storage'],
      postgres: ['postgresql', 'sql'],
      ecommerce: ['jewellery', 'store', 'laravel', 'razorpay'],
      store: ['jewellery', 'store', 'laravel'],
      shop: ['jewellery', 'store', 'laravel'],
      jewelry: ['jewellery', 'store'],
      degree: ['mca', 'amity', 'university'],
      masters: ['mca', 'amity'],
      bachelors: ['bsc', 'science', 'university'],
      cgpa: ['83', '89', 'mca'],
      marks: ['83', '89', 'mca'],
      percentage: ['83', '89', 'mca'],
      backend: ['fastapi', 'flask', 'rest', 'api', 'python'],
      api: ['rest', 'api', 'fastapi'],
      latency: ['token', 'second', 'minute', 'call', 'fast'],
      cost: ['token', 'call', '40'],
      token: ['token', 'call', '40', 'llm'],
      tokens: ['token', 'call', '40', 'llm'],
      speed: ['second', 'minute', 'latency', 'fast'],
      faster: ['second', 'minute', 'fast'],
      gfg: ['geeksforgeeks'],
      grounding: ['grounding', 'schema', 'fallback'],
      powerbi: ['power', 'bi', 'dax'],
      bi: ['power', 'bi', 'dax'],
      devops: ['docker', 'jenkins', 'ci', 'cd'],
      cicd: ['ci', 'cd', 'docker', 'jenkins'],
      rpa: ['rpa', 'sox', 'automation'],
      chatbot: ['webex', 'bot', 'chatbot'],
      bot: ['webex', 'bot', 'agent'],
      claude: ['claude', 'anthropic'],
      anthropic: ['claude', 'anthropic'],
      ihub: ['anubhuti', 'iiit', 'kurukshetra'],
      iiit: ['anubhuti', 'iiit', 'kurukshetra'],
      nit: ['anubhuti', 'kurukshetra'],
      kurukshetra: ['anubhuti', 'kurukshetra'],
      research: ['anubhuti', 'nl2sql', 'research', 'rhetorical'],
      forage: ['forage', 'switzerland'],
      switzerland: ['forage', 'switzerland'],
      legal: ['legal', 'contract', 'labeling', 'rhetorical'],
      labeling: ['labeling', 'contract', 'legal', 'clause'],
      validate: ['validate', 'legal', 'contract', 'labeling'],
      validation: ['validate', 'legal', 'contract', 'labeling'],
      contracts: ['contract', 'clause', 'labeling', 'legal', 'ocr'],
      contract: ['contract', 'clause', 'labeling', 'legal', 'ocr'],
      forecasting: ['arima', 'forecast', 'wells', 'fargo'],
      timeseries: ['arima', 'forecast'],
      fraud: ['fraud', 'wells', 'fargo'],
      police: ['rajasthan', 'police'],
      payment: ['razorpay', 'shiprocket', 'store'],
      delivery: ['shiprocket', 'store'],
      razorpay: ['razorpay', 'store'],
      shiprocket: ['shiprocket', 'store'],
      bagisto: ['bagisto', 'laravel', 'store'],
    };
    const PHRASES = [
      [/\bgen\s+ai\b/g, 'genai'],
      [/\bmachine\s+learning\b/g, 'ml'],
      [/\bdeep\s+learning\b/g, 'dl'],
      [/\bcomputer\s+vision\b/g, 'vision'],
      [/\bknowledge\s+graphs?\b/g, 'kg'],
      [/\btext\s*to\s*sql\b/g, 'nl2sql'],
      [/\bpower\s+bi\b/g, 'powerbi'],
      [/\bci\s*\/\s*cd\b/g, 'cicd'],
      [/\be[\s-]commerce\b/g, 'ecommerce'],
      [/\btime\s+series\b/g, 'timeseries'],
      [/\bsign[\s-]in\b/g, 'signin'],
    ];
    const normalizePhrases = (s) => {
      let out = fold(s);
      PHRASES.forEach(([re, rep]) => { out = out.replace(re, rep); });
      return out;
    };
    const rawWords = (s) => (normalizePhrases(s).match(/[a-z0-9]+/g) || []).filter((w) => !STOP.has(w));
    // Words that say what kind of answer is wanted, without making the question specific.
    const GENERIC = new Set(('experience career work job role position skill stack tool toolbox tech technical technology language framework project hackathon ' +
      'competition education degree study university college school qualification certification certified certificate cert credential badge article blog post ' +
      'writing explainer impact metric number result kpi stat statistic award recognition prize achievement win winner runner list all main top best key recent ' +
      'latest current kind type thing detail info information background summary overview introduction profile company employer year system solution product ' +
      'case side open source portfolio ai build make made ship good great strong really very internship intern').split(' ').map(stem));

    // ----- the index: one entry per sentence-sized piece of the page
    let docs = null;
    let vocab = null;
    let surface = null;
    let averageLength = 1;
    function buildIndex() {
      docs = [];
      vocab = new Map();
      surface = new Map();
      const add = (label, text, act, extra, boost) => {
        if (!text || text.length < 6) return;
        const counts = new Map();
        const words = (fold(`${label} ${text} ${extra || ''}`).match(/[a-z0-9]+/g) || []).filter((w) => !STOP.has(w));
        words.forEach((w) => {
          const t = stem(w);
          counts.set(t, (counts.get(t) || 0) + 1);
          if (!surface.has(t)) surface.set(t, w);
        });
        docs.push({ label, text, act, counts, length: words.length, boost: boost || 1 });
      };

      $$('.timeline .job').forEach((job) => {
        const where = `${textOf($('h3', job))} · ${textOf($('.job-role', job))}`;
        add(where, textOf($('.job-desc', job)), { el: job }, '', 1.25);
        $$('.impact li', job).forEach((li) => add(where, textOf(li), { el: job }, '', 1.15));
        $$('.solutions li', job).forEach((li) => {
          const button = $('[data-open-case]', li);
          if (button) add(`AI solution · ${textOf(button)}`, textOf($(':scope > span', li)), { open: button.dataset.openCase, name: textOf(button) }, 'PwC India', 1.25);
        });
      });
      $$('.case-dialog').forEach((dialog) => {
        const title = textOf($('h3', dialog));
        const label = `Case study · ${title}`;
        const act = { open: dialog.id, name: title };
        const where = textOf($('.case-where', dialog));
        add(label, textOf($('.case-sum', dialog)), act, where, 1.2);
        $$('.case-points li', dialog).forEach((li) => add(label, textOf(li), act, where, 1.1));
        const chips = $('.chips', dialog);
        if (chips) add(label, `${chips.getAttribute('aria-label') || 'Stack'}: ${$$('li', chips).map(textOf).join(', ')}`, act, where, 1);
      });
      $$('#projectList .project').forEach((card) => {
        const parts = $$(':scope > p:not(.project-tag)', card).map(textOf).filter(Boolean);
        add(`Project · ${textOf($('h3', card))}`, parts.join(' '), { el: card }, textOf($('.project-tag', card)), 1.05);
      });
      $$('#skills .tool-group').forEach((group) => {
        add(`Skills · ${textOf($('h3', group))}`, $$('.chips li', group).map(textOf).join(', '), { go: 'skills' }, '', 1.05);
      });
      $$('#education .cred').forEach((group) => {
        const heading = textOf($('h3', group));
        const b = /cert/i.test(heading) ? 0.85 : 1; // keep experience and case studies ahead of a single badge
        $$('li', group).forEach((li) => {
          const itemTitle = textOf($('strong', li));
          add(`${heading} · ${itemTitle}`, `${itemTitle} · ${textOf($(':scope > span', li))}`, { go: 'education' }, '', b);
        });
      });
      $$('#impact .metric').forEach((m) => {
        add('Impact', `${textOf($('strong', m))} ${textOf($('.metric-label', m))} (${textOf($('.metric-note', m))})`, { go: 'impact' }, '', 1.1);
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
        add(`Article · ${title}`, text, link ? { href: link.href, label: 'read the article' } : { go: 'writing' }, where, 1);
      });
      add('Summary', textOf($('.rsum-summary')), { go: 'experience' }, '', 0.9);
      add('Introduction', textOf($('.lede')), { go: 'experience' }, '', 0.85);

      docs.forEach((d) => d.counts.forEach((count, t) => vocab.set(t, (vocab.get(t) || 0) + 1)));
      averageLength = docs.reduce((sum, d) => sum + d.length, 0) / Math.max(1, docs.length);
    }

    function expandWord(w) {
      const list = SYNONYMS[w] || SYNONYMS[stem(w)];
      if (!list) return [];
      return list.map(stem).filter((t) => vocab.has(t));
    }

    // BM25 over the entries. "must" holds the specific terms (after synonym/typo expansion): an entry needs at least one.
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
        if (score > 0) scored.push({ d, score: score * d.boost });
      });
      scored.sort((a, b) => b.score - a.score);
      const picked = [];
      const perLabel = new Map();
      for (let i = 0; i < scored.length && picked.length < 3; i++) {
        const entry = scored[i];
        if (entry.score < scored[0].score * 0.55) break;
        const seen = perLabel.get(entry.d.label) || 0;
        const sameThing = picked.some((p) => p.act.open && p.act.open === entry.d.act.open);
        if (seen >= 1 || sameThing) continue;
        perLabel.set(entry.d.label, seen + 1);
        picked.push(entry.d);
      }
      return picked;
    }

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

    // ----- suggested-question chips (adapt to what was just asked)
    const CHIP_ABOUT = { label: 'What does Ritwik do?', ask: 'about' };
    const CHIP_SOL = { label: 'AI systems he has built', ask: 'solutions' };
    const CHIP_STACK = { label: 'Tech stack', ask: 'stack' };
    const CHIP_EXP = { label: 'Experience', ask: 'experience' };
    const CHIP_PWC = { label: 'PwC work', ask: 'pwc' };
    const CHIP_CISCO = { label: 'Cisco work', ask: 'cisco' };
    const CHIP_IMPACT = { label: '2026 impact', ask: 'impact' };
    const CHIP_CLAUDE = { label: 'Claude certifications', ask: 'claude' };
    const CHIP_WHY = { label: 'Why hire Ritwik?', ask: 'why' };
    const CHIP_CONTACT = { label: 'Contact', ask: 'contact' };
    const CHIP_RESUME = { label: 'Résumé PDF', ask: 'resume' };
    const CHIP_WRITING = { label: 'Articles', ask: 'writing' };
    const CHIP_VIEW = { toggleView: true };
    const CHIP_THEME = { toggleTheme: true };
    const DEFAULT_CHIPS = [CHIP_ABOUT, CHIP_SOL, CHIP_STACK, CHIP_EXP, CHIP_CONTACT];

    function setChips(list) {
      botChips.textContent = '';
      (list && list.length ? list : DEFAULT_CHIPS).forEach((spec) => {
        let label = spec.label;
        let intent = spec.ask;
        if (spec.toggleTheme) {
          const dark = root.dataset.theme === 'dark';
          label = dark ? 'Light mode' : 'Dark mode';
          intent = dark ? 'light' : 'dark';
        } else if (spec.toggleView) {
          const rec = root.dataset.mode === 'recruiter';
          label = rec ? 'Full site' : 'Recruiter view';
          intent = rec ? 'viewFull' : 'viewRecruiter';
        }
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.addEventListener('click', () => ask(label, intent));
        li.append(b);
        botChips.append(li);
      });
    }

    // ----- structured answers read directly from named parts of the page
    const emailAct = () => {
      if (!mailLink) return [];
      const addr = textOf(mailLink);
      return [{ href: mailLink.href, label: addr }, { copy: addr, label: 'copy email' }];
    };
    const jobByName = (re) => $$('.timeline .job').find((j) => re.test(textOf($('h3', j))));
    const casesByWhere = (re) => $$('.case-dialog').filter((d) => re.test(textOf($('.case-where', d))));
    const companyAnswer = (re, chips, extraActs, includeCases) => {
      const job = jobByName(re);
      if (!job) return null;
      const when = textNodes($('.job-when', job)).join(' · ');
      const bullets = $$('.impact li', job).map(textOf);
      const acts = [];
      if (extraActs) acts.push(...extraActs);
      if (includeCases) {
        casesByWhere(re).forEach((d) => acts.push({ open: d.id, label: textOf($('h3', d)) }));
      }
      acts.push({ el: job, label: 'show in experience' });
      return {
        text: `${textOf($('h3', job))} — ${textOf($('.job-role', job))} (${when}).`,
        more: textOf($('.job-desc', job)),
        bullets,
        acts,
        chips,
      };
    };

    const ANSWERS = {
      hello: () => ({
        mood: 'happy',
        text: 'Hi! Ask me about Ritwik’s work, skills or experience — or tell me to switch to dark mode or recruiter view.',
        chips: DEFAULT_CHIPS,
      }),
      thanks: () => ({
        mood: 'happy',
        text: 'Any time! I’ll be right here in the corner if you want to explore more.',
        chips: [CHIP_SOL, CHIP_RESUME, CHIP_CONTACT, CHIP_THEME],
      }),
      bot: () => ({
        mood: 'happy',
        text: 'I’m Ardy, a small bot that lives on this page. I search what is written here and point you to it — no LLM, and nothing you type leaves your browser. You can also ask me to switch to dark/light mode, change the accent colour (teal, indigo, coral, rose), or open recruiter view. The real AI agents are in the work section.',
        acts: [{ go: 'work', label: 'see the real agents' }],
        chips: [CHIP_SOL, CHIP_WHY, CHIP_THEME, CHIP_VIEW],
      }),
      dark: () => {
        setTheme('dark', true);
        return { mood: 'happy', text: 'Switched to dark mode.', chips: [CHIP_THEME, CHIP_VIEW, CHIP_SOL, CHIP_CONTACT] };
      },
      light: () => {
        setTheme('light', true);
        return { mood: 'happy', text: 'Switched to light mode.', chips: [CHIP_THEME, CHIP_VIEW, CHIP_SOL, CHIP_CONTACT] };
      },
      viewRecruiter: () => {
        setView('recruiter');
        return { mood: 'happy', text: 'Switched to recruiter view — summary, experience, impact, skills, education and writing.', chips: [CHIP_VIEW, CHIP_RESUME, CHIP_WHY, CHIP_SOL] };
      },
      viewFull: () => {
        setView('full');
        return { mood: 'happy', text: 'Switched back to the full site with work cards, charts and all projects.', chips: [CHIP_VIEW, CHIP_SOL, CHIP_IMPACT, CHIP_EXP] };
      },
      hire: () => ({
        mood: 'unsure',
        text: 'That’s one for Ritwik himself — I only know what is written on this page.',
        acts: emailAct(),
        chips: [CHIP_WHY, CHIP_RESUME, CHIP_EXP, CHIP_SOL],
      }),
      resume: () => {
        const pdf = $('.rsum-actions a[href]');
        return {
          text: 'Two ways to get the short version:',
          acts: [].concat(pdf ? [{ href: pdf.href, label: textOf(pdf) }] : [], [{ view: 'recruiter', label: 'open the recruiter view' }]),
          chips: [CHIP_WHY, CHIP_PWC, CHIP_CONTACT, CHIP_IMPACT],
        };
      },
      contact: () => ({
        mood: 'happy',
        text: 'Email is the direct line. The rest of his profiles are here too:',
        acts: emailAct().concat($$('.contact-links a').map((a) => ({ href: a.href, label: textOf(a) }))),
        chips: [CHIP_RESUME, CHIP_ABOUT, CHIP_SOL, CHIP_VIEW],
      }),
      location: () => ({
        text: 'From the top of the page:',
        quote: textOf($('.status')),
        acts: [{ go: 'contact' }],
        chips: [CHIP_EXP, CHIP_ABOUT, CHIP_CONTACT],
      }),
      about: () => ({
        text: 'In his own words, from the top of the page:',
        quote: textOf($('.lede')),
        acts: [{ go: 'experience' }, { view: 'recruiter', label: 'open the recruiter view' }],
        chips: [CHIP_SOL, CHIP_EXP, CHIP_IMPACT, CHIP_CLAUDE],
      }),
      why: () => {
        const metrics = $$('#impact .metric').slice(0, 4).map((m) => `${textOf($('strong', m))} — ${textOf($('.metric-label', m))}`);
        const claudeCount = $$('#education .cred-full li').filter((li) => /claude|anthropic/i.test(textOf(li))).length;
        if (claudeCount) metrics.push(`${claudeCount} Claude certifications from Anthropic (2026)`);
        const picks = ['case-platform', 'case-evals', 'case-metrics']
          .map((id) => document.getElementById(id))
          .filter(Boolean)
          .map((d) => ({ open: d.id, label: textOf($('h3', d)) }));
        return {
          mood: 'happy',
          text: 'The quick pitch, pulled straight from his résumé summary and 2026 impact:',
          quote: textOf($('.rsum-summary')),
          bullets: metrics,
          acts: picks.concat([{ view: 'recruiter', label: 'open the recruiter view' }]),
          chips: [CHIP_SOL, CHIP_CLAUDE, CHIP_RESUME, CHIP_CONTACT],
        };
      },
      pwc: () => {
        const n = $$('.solutions [data-open-case]').length;
        return companyAnswer(/pwc/i, [CHIP_SOL, CHIP_CISCO, CHIP_IMPACT, CHIP_STACK], n ? [{ ask: 'solutions', label: `see all ${n} AI solutions` }] : [], false);
      },
      cisco: () => companyAnswer(/cisco/i, [CHIP_PWC, CHIP_EXP, CHIP_IMPACT, CHIP_STACK], [], true),
      ihub: () => companyAnswer(/anubhuti/i, [CHIP_PWC, CHIP_WRITING, CHIP_STACK, CHIP_EXP], [], true),
      claude: () => {
        const rows = $$('#education .cred-full li').filter((li) => /claude|anthropic/i.test(textOf(li)));
        return {
          mood: 'happy',
          text: `${rows.length} Claude certifications, all issued by Anthropic:`,
          items: rows.map((li) => ({ term: textOf($('strong', li)), text: textOf($(':scope > span', li)) })),
          acts: rows.map((li) => $('a[href]', li)).filter(Boolean).map((a) => ({ href: a.href, label: `badge: ${textOf(a).replace(/^Claude Certified\s*/i, '')}` })).concat([{ go: 'education', label: 'all certifications' }]),
          chips: [CHIP_SOL, CHIP_STACK, CHIP_WHY, CHIP_EXP],
        };
      },
      solutions: () => {
        const buttons = $$('.solutions [data-open-case]');
        const job = buttons.length ? buttons[0].closest('.job') : null;
        return {
          text: `${buttons.length} AI solutions are listed under ${textOf($('h3', job))}. Pick one to see how it works:`,
          acts: buttons.map((b) => ({ open: b.dataset.openCase, label: textOf(b) })),
          chips: [CHIP_PWC, CHIP_IMPACT, CHIP_STACK, CHIP_VIEW],
        };
      },
      stack: () => ({
        text: 'From the skills section:',
        items: $$('#skills .tool-group').map((g) => ({ term: textOf($('h3', g)), text: $$('.chips li', g).map(textOf).join(', ') })),
        acts: [{ go: 'skills' }],
        chips: [CHIP_SOL, CHIP_CLAUDE, CHIP_EXP, CHIP_WHY],
      }),
      experience: () => {
        const jobs = $$('.timeline .job');
        return {
          text: `${jobs.length} roles, newest first:`,
          items: jobs.map((job) => {
            const when = textNodes($('.job-when', job));
            return { term: textOf($('h3', job)), text: [textOf($('.job-role', job))].concat(when).join(' · ') };
          }),
          acts: [{ ask: 'pwc', label: 'PwC details' }, { ask: 'cisco', label: 'Cisco details' }, { go: 'experience' }],
          chips: [CHIP_SOL, CHIP_IMPACT, CHIP_CLAUDE, CHIP_RESUME],
        };
      },
      certs: () => {
        const rows = $$('#education .cred-full li');
        return {
          text: `${rows.length} certifications, newest first:`,
          items: rows.map((li) => ({ term: textOf($('strong', li)), text: textOf($(':scope > span', li)) })),
          acts: [{ ask: 'claude', label: 'Claude badge links' }, { go: 'education' }],
          chips: [CHIP_STACK, CHIP_EXP, CHIP_SOL, CHIP_WHY],
        };
      },
      education: () => ({
        text: 'From the education section:',
        items: $$('#education .cred:not(.cred-wide):not(.cred-full) li').map((li) => ({ term: textOf($('strong', li)), text: textOf($(':scope > span', li)) })),
        acts: [{ go: 'education' }],
        chips: [CHIP_CLAUDE, CHIP_EXP, CHIP_STACK, CHIP_RESUME],
      }),
      awards: () => ({
        mood: 'happy',
        text: 'From the recognition list:',
        items: $$('#education .cred-wide li').map((li) => ({ term: textOf($('strong', li)), text: textOf($(':scope > span', li)) })),
        acts: [{ go: 'education' }],
        chips: [CHIP_IMPACT, CHIP_EXP, CHIP_SOL, CHIP_WHY],
      }),
      impact: () => ({
        text: textOf($('#impact .sec-head h2')),
        items: $$('#impact .metric').map((m) => ({ term: textOf($('strong', m)), text: `${textOf($('.metric-label', m))} (${textOf($('.metric-note', m))})` })),
        acts: [{ go: 'impact' }],
        chips: [CHIP_SOL, CHIP_PWC, CHIP_WHY, CHIP_VIEW],
      }),
      projects: () => ({
        text: 'Projects on the page, by kind:',
        items: $$('.filter[data-filter]').map((b) => ({ term: textOf($('.count', b)), text: textNodes(b)[0] })),
        more: 'Name a topic (for example ARIMA, jewellery store, or hackathon) and I’ll look for it.',
        acts: [{ go: 'projects' }],
        chips: [CHIP_SOL, CHIP_WRITING, CHIP_STACK, CHIP_EXP],
      }),
      writing: () => {
        const medium = $$('#writing .posts-more .post').length;
        return {
          text: textOf($('#writing .sec-sub')),
          more: medium ? `Plus ${medium} earlier posts on Medium (titles listed on the full site).` : '',
          acts: $$('#writing .post h3 a').map((a) => ({ href: a.href, label: textOf(a) })).concat([{ go: 'writing' }]),
          chips: [CHIP_SOL, CHIP_STACK, CHIP_EXP, CHIP_CONTACT],
        };
      },
    };

    const ACCENT_CMD = /^(?:(?:change|switch|set)\s+(?:the\s+)?)?(?:accent|colou?r|theme)\s+(?:to\s+)?(teal|indigo|coral|rose)$|^(teal|indigo|coral|rose)(?:\s+(?:accent|colou?r|theme))?$/;
    const HARD = [
      ['hello', /^(hi|hey|hello|hola|namaste|yo|good (morning|afternoon|evening))\b[\s!.,]*$/],
      ['thanks', /^(thanks|thank you|thx|ty|great|cool|nice|ok|okay|bye|goodbye)\b[\s!.,]*$/],
      ['dark', /\b(dark\s*(mode|theme)|turn\s*on\s*dark|turn\s*off\s*(the\s*)?lights|switch\s*to\s*dark)\b/],
      ['light', /\b(light\s*(mode|theme)|bright\s*mode|turn\s*on\s*(the\s*)?(lights|light)|switch\s*to\s*light)\b/],
      ['viewRecruiter', /\b(recruiter\s*(view|mode)|compact\s*view|switch\s*to\s*recruiter)\b/],
      ['viewFull', /\b(full\s*(site|view|mode|portfolio)|switch\s*to\s*full)\b/],
      ['bot', /\b(who|what) are you\b|\byour name\b|\bare you (a|an|the|real|human|ai|bot)\b|\bhow do you work\b|\bwhat can you\b|\bwhich (model|llm)\b|\bardy\b|^help\b/],
      ['why', /\bwhy\b.*\b(hire|pick|choose|ritwik|him)\b|\b(good fit|strong fit|strengths|elevator pitch|pitch me|stand out)\b/],
      ['hire', /\b(hire|hiring|available|availability|open to|notice period|salary|ctc|compensation|relocat\w*|visa|joining|looking for (a )?(job|role|work))\b/],
      ['resume', /\b(resume|cv|curriculum)\b/],
      ['contact', /\b(contact|reach|e-?mail|mail id|linkedin|github|phone|mobile|whatsapp|get in touch|connect with|socials?)\b/],
      ['location', /\bwhere\b.*\b(based|live|lives|located|from)\b|\b(location|city|country|timezone)\b/],
    ];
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
      const q = fold(question).trim();
      const accentMatch = ACCENT_CMD.exec(q);
      if (accentMatch) {
        const color = accentMatch[1] || accentMatch[2];
        setAccent(color, true);
        return { mood: 'happy', text: `Switched the accent colour to ${color}.`, chips: [CHIP_THEME, CHIP_SOL, CHIP_ABOUT, CHIP_CONTACT] };
      }
      const hard = HARD.find((pair) => pair[1].test(q));
      if (hard) return ANSWERS[hard[0]]();
      const soft = SOFT.find((pair) => pair[1].test(q));

      const corrected = [];
      const specific = [];
      const expanded = [];
      const unknown = [];
      const directRaw = [];
      rawWords(question).forEach((w) => {
        const t = stem(w);
        if (GENERIC.has(t)) return;
        const syn = expandWord(w);
        if (vocab.has(t)) {
          specific.push(t);
          directRaw.push(t);
          syn.forEach((s) => expanded.push(s));
          return;
        }
        if (syn.length) {
          syn.forEach((s) => { specific.push(s); expanded.push(s); });
          directRaw.push(t);
          return;
        }
        const near = closestKnown(t);
        if (near) {
          specific.push(near);
          directRaw.push(near);
          corrected.push([w, surface.get(near) || near]);
        } else {
          unknown.push(w);
        }
      });

      const only = (allowed) => !unknown.length && directRaw.length > 0 && directRaw.every((t) => allowed.includes(t));
      if (only(['pwc', 'india']) && (!soft || !['certs', 'solutions'].includes(soft[0]))) return ANSWERS.pwc();
      if (only(['cisco', 'system']) && (!soft || soft[0] !== 'certs')) return ANSWERS.cisco();
      if (only(['ihub', 'anubhuti', 'iiit', 'delhi', 'nit', 'kurukshetra'])) return ANSWERS.ihub();
      if (only(['claud', 'anthropic'])) return ANSWERS.claude();
      if (soft && soft[0] === 'solutions' && !unknown.length && directRaw.every((t) => ['agent', 'llm', 'pwc', 'genai'].includes(t))) {
        return ANSWERS.solutions();
      }

      const missing = unknown.slice(0, 3).map((w) => `“${w}”`).join(' or ');
      if (specific.length) {
        const allTerms = rawWords(question).map(stem).concat(specific, expanded);
        const found = search(allTerms, specific);
        if (found.length) {
          let lead = 'Here is what the page says:';
          if (corrected.length) lead = `I couldn’t find “${corrected[0][0]}” on this page, so I looked for “${corrected[0][1]}”:`;
          else if (unknown.length) lead = `I couldn’t find ${missing} on this page. Here is what it says about the rest:`;
          return {
            text: lead,
            snips: found,
            terms: Array.from(new Set(specific.concat(expanded))),
            chips: [CHIP_SOL, CHIP_STACK, CHIP_EXP, CHIP_CONTACT],
          };
        }
      }
      if (soft && !unknown.length) return ANSWERS[soft[0]]();
      if (unknown.length) {
        return {
          mood: 'unsure',
          text: `I couldn’t find ${missing} on this page. That only means it isn’t written here. Ritwik can tell you more:`,
          acts: emailAct(),
          chips: [CHIP_STACK, CHIP_SOL, CHIP_EXP, CHIP_RESUME],
        };
      }
      const loose = rawWords(question).map(stem);
      const found = loose.length ? search(loose, []) : [];
      if (found.length) return { text: 'Here is what the page says:', snips: found, terms: loose, chips: [CHIP_SOL, CHIP_EXP, CHIP_STACK] };
      return {
        mood: 'unsure',
        text: 'I couldn’t find that on this page, and the page is all I know. Try one of the questions below, or ask Ritwik directly:',
        acts: emailAct(),
        chips: DEFAULT_CHIPS,
      };
    }

    // ----- drawing the conversation. Text always goes in as text nodes, never as HTML.
    const make = (tag, className, text) => {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text) el.textContent = text;
      return el;
    };
    const short = (text) => (text.length > 300 ? `${text.slice(0, text.lastIndexOf(' ', 290))} …` : text);
    function appendHighlighted(parent, text, matchSet) {
      if (!matchSet || !matchSet.size) {
        parent.textContent = text;
        return;
      }
      text.split(/([A-Za-z0-9]+)/).forEach((part) => {
        if (!part) return;
        if (part.length >= 2 && /[A-Za-z0-9]/.test(part[0]) && matchSet.has(stem(fold(part)))) {
          parent.append(make('mark', 'bot-hit', part));
        } else {
          parent.append(document.createTextNode(part));
        }
      });
    }
    function miniAvatar() {
      const wrap = make('span', 'bot-mini');
      wrap.setAttribute('aria-hidden', 'true');
      if (botAvatarSvg) wrap.append(botAvatarSvg.cloneNode(true));
      return wrap;
    }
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
      if (act.copy) {
        b.textContent = act.label || 'copy email';
        b.addEventListener('click', async () => {
          const idle = act.label || 'copy email';
          try {
            await copyText(act.copy);
            b.textContent = 'copied!';
            announce('Email copied.');
            setMood('happy', 1800);
          } catch (e) {
            b.textContent = 'select email';
            leaveOnPhones();
            if (mailLink) showElement(mailLink);
          }
          window.setTimeout(() => { b.textContent = idle; }, 2200);
        });
      } else if (act.ask) {
        b.textContent = act.label;
        b.addEventListener('click', () => ask(act.label, act.ask));
      } else if (act.open) {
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
          setView(act.view);
        });
      }
      return b;
    }
    function messageNode(answer) {
      const row = make('div', 'bot-row');
      row.append(miniAvatar());
      const box = make('div', 'bot-msg from-bot');
      box.append(make('span', 'sr', 'Ardy: '));
      const matchSet = answer.terms ? new Set(answer.terms) : null;
      if (answer.text) box.append(make('p', '', answer.text));
      if (answer.quote) box.append(make('blockquote', 'bot-quote', answer.quote));
      if (answer.more && answer.bullets) box.append(make('p', '', answer.more));
      if (answer.bullets && answer.bullets.length) {
        const list = make('ul', 'bot-bullets');
        answer.bullets.forEach((line) => list.append(make('li', '', line)));
        box.append(list);
      }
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
        snip.append(make('p', 'bot-src mono', d.label));
        const body = make('p');
        appendHighlighted(body, short(d.text), matchSet);
        snip.append(body);
        const acts = make('div', 'bot-acts');
        acts.append(actionNode(d.act));
        snip.append(acts);
        box.append(snip);
      });
      if (answer.more && !answer.bullets) box.append(make('p', '', answer.more));
      if (answer.acts && answer.acts.length) {
        const acts = make('div', 'bot-acts');
        answer.acts.forEach((act) => acts.append(actionNode(act)));
        box.append(acts);
      }
      row.append(box);
      return row;
    }
    function scrollLogTo(node) {
      const top = Math.max(0, node.offsetTop - 10);
      if (typeof botLog.scrollTo === 'function') botLog.scrollTo({ top, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      else botLog.scrollTop = top;
    }
    function appendWelcome() {
      botLog.append(messageNode({
        text: 'Hi, I’m Ardy. I know this page by heart — ask me about Ritwik’s work, skills or experience, or say “dark mode” or “recruiter view”. No LLM, and nothing you type leaves your browser.',
      }));
      setChips(DEFAULT_CHIPS);
      if (botClear) botClear.hidden = true;
    }
    function clearChat(quiet) {
      botLog.textContent = '';
      appendWelcome();
      setMood('happy', 1600);
      if (!quiet) {
        announce('Conversation cleared.');
        (finePointer ? botInput : botPanel).focus({ preventScroll: true });
      }
    }
    function ask(question, intent) {
      const text = question.replace(/\s+/g, ' ').trim().slice(0, 160);
      if (!text) return;
      if (!intent && /^(clear|reset|start over|new chat)\s*$/i.test(text)) {
        clearChat(false);
        return;
      }
      if (botClear) botClear.hidden = false;
      const mineRow = make('div', 'bot-row from-user-row');
      const mine = make('div', 'bot-msg from-user');
      mine.append(make('span', 'sr', 'You: '), make('p', '', text));
      mineRow.append(mine);
      botLog.append(mineRow);
      const finish = () => {
        let answer;
        try {
          answer = (intent && ANSWERS[intent] ? ANSWERS[intent]() : null) || answerFor(text);
        } catch (e) {
          answer = { mood: 'unsure', text: 'Something went wrong on my side. The page itself has everything, or ask Ritwik directly:', acts: emailAct() };
        }
        botLog.append(messageNode(answer));
        while (botLog.children.length > 40) botLog.firstElementChild.remove();
        setChips(answer.chips || [CHIP_SOL, CHIP_EXP, CHIP_STACK, CHIP_CONTACT]);
        scrollLogTo(mineRow);
        if (answer.mood === 'happy') setMood('happy', 2200);
        else if (answer.mood === 'unsure') setMood('unsure', 2800);
        else setMood('idle');
      };
      if (reduceMotion.matches) {
        finish();
        return;
      }
      const typingRow = make('div', 'bot-row');
      typingRow.setAttribute('aria-hidden', 'true');
      typingRow.append(miniAvatar());
      const typing = make('div', 'bot-msg from-bot bot-typing');
      typing.append(make('i'), make('i'), make('i'));
      typingRow.append(typing);
      botLog.append(typingRow);
      scrollLogTo(mineRow);
      setMood('thinking');
      window.setTimeout(() => {
        typingRow.remove();
        finish();
      }, 360);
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
          appendWelcome();
        }
        setMood('happy', 1500);
        // On a phone, focusing the box would pop the keyboard over the chat, so focus the panel instead.
        (finePointer ? botInput : botPanel).focus({ preventScroll: true });
      } else {
        setMood('idle');
        if (returnFocus) botLaunch.focus({ preventScroll: true });
      }
    }
    botLaunch.addEventListener('click', () => setOpen(botPanel.hidden, true));
    const closeButton = $('#botClose');
    if (closeButton) closeButton.addEventListener('click', () => setOpen(false, true));
    if (botClear) botClear.addEventListener('click', () => clearChat(false));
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
