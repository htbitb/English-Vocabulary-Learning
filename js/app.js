/*
 * app.js — UI controller: routing, views, study/quiz sessions and events.
 *
 * Depends on globals from: data.js (Data), storage.js (Store), srs.js (SRS).
 * All dynamic text is escaped with esc() before entering the DOM.
 */
(() => {
  "use strict";

  /* ---------- small utilities ---------- */
  const view = () => document.getElementById("view");
  const $ = (sel, root) => (root || document).querySelector(sel);

  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );

  function dateKey(ts) {
    const d = new Date(ts);
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  }
  const todayKey = () => dateKey(Date.now());

  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function interleave(primary, secondary) {
    if (!secondary.length) return primary.slice();
    if (!primary.length) return secondary.slice();
    const out = [];
    const ratio = primary.length / secondary.length;
    let si = 0;
    for (let i = 0; i < primary.length; i++) {
      out.push(primary[i]);
      while (si < secondary.length && (i + 1) / ratio >= si + 1) out.push(secondary[si++]);
    }
    while (si < secondary.length) out.push(secondary[si++]);
    return out;
  }

  function speak(text) {
    if (!("speechSynthesis" in window) || !Store.settings().tts || !text) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-GB";
    u.rate = 0.92;
    const voices = speechSynthesis.getVoices();
    const v = voices.find((x) => /en[-_]GB/i.test(x.lang)) || voices.find((x) => /^en/i.test(x.lang));
    if (v) u.voice = v;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }

  function toast(msg) {
    let t = document.getElementById("toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "toast";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 2200);
  }

  function download(filename, text, type) {
    const blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- icons ---------- */
  const ICON = {
    home: '<svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/></svg>',
    study: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 9h18"/></svg>',
    quiz: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .8-1 1.7"/><path d="M12 17h.01"/></svg>',
    browse: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg>',
    stats: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.5-2.4 1a7 7 0 0 0-1.7-1L14.5 3h-5l-.3 2.5a7 7 0 0 0-1.7 1l-2.4-1-2 3.5L3.1 11a7 7 0 0 0 0 2l-2 1.5 2 3.5 2.4-1a7 7 0 0 0 1.7 1l.3 2.5h5l.3-2.5a7 7 0 0 0 1.7-1l2.4 1 2-3.5-2-1.5c.07-.33.1-.66.1-1z"/></svg>',
    speaker: '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12"/></svg>',
    flame: '<svg viewBox="0 0 24 24"><path d="M12 2s5 4 5 9a5 5 0 0 1-10 0c0-1.5.5-2.5.5-2.5S6 11 6 13a6 6 0 0 0 12 0c0-4-3-7-6-11z"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  };

  const NAV = [
    { route: "#/home", label: "Home", icon: ICON.home },
    { route: "#/study", label: "Study", icon: ICON.study },
    { route: "#/quiz", label: "Quiz", icon: ICON.quiz },
    { route: "#/browse", label: "Browse", icon: ICON.browse },
    { route: "#/stats", label: "Progress", icon: ICON.stats },
    { route: "#/settings", label: "Settings", icon: ICON.settings },
  ];

  /* ---------- theme & chrome ---------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme === "light" ? "light" : "dark");
    const btn = document.getElementById("themeBtn");
    if (btn) btn.innerHTML = theme === "light" ? ICON.moon : ICON.sun;
  }

  function renderChrome() {
    document.getElementById("nav").innerHTML = NAV.map(
      (n) =>
        `<a class="nav-link" href="${n.route}" data-route="${n.route}"><span class="ic">${n.icon}</span><span class="lbl">${n.label}</span></a>`
    ).join("");
  }

  function setActiveNav(route) {
    document.querySelectorAll(".nav-link").forEach((a) => {
      a.classList.toggle("active", a.getAttribute("data-route") === route);
    });
  }

  function updateProfileChip() {
    const name = Store.currentName();
    const chip = document.getElementById("profileChip");
    if (!name || !chip) return;
    const meta = Store.getProfileMeta(name) || { color: "#6366f1" };
    const st = Store.user().stats;
    const level = Math.floor(st.xp / 100) + 1;
    chip.innerHTML = `<span class="avatar" style="background:${esc(meta.color)}">${esc(name[0].toUpperCase())}</span>
      <span class="pmeta"><span class="pname">${esc(name)}</span><span class="plvl">Level ${level}</span></span>`;
  }

  /* ---------- overview metrics ---------- */
  function newIntroducedToday() {
    return Store.user().stats.newByDate[todayKey()] || 0;
  }

  function computeOverview(topic) {
    const now = Date.now();
    let pool = Data.all();
    if (topic) pool = pool.filter((c) => c.topic === topic);
    let due = 0, newUnseen = 0, learning = 0, review = 0, mastered = 0, seen = 0;
    for (const c of pool) {
      const p = Store.getProgress(c.id);
      if (SRS.isNew(p)) { newUnseen++; continue; }
      seen++;
      if (SRS.isDue(p, now)) due++;
      const s = SRS.status(p);
      if (s === "learning") learning++;
      else if (s === "mastered") mastered++;
      else review++;
    }
    const s = Store.settings();
    const newAvail = Math.max(0, Math.min(s.newPerDay - newIntroducedToday(), newUnseen));
    return { total: pool.length, due, newUnseen, newAvail, learning, review, mastered, seen };
  }

  /* ================= LOGIN ================= */
  function renderLogin() {
    document.body.classList.add("no-profile");
    const profiles = Store.profiles();
    const list = profiles.length
      ? `<div class="profile-picker">${profiles
          .map(
            (p) =>
              `<button class="profile-btn" data-action="select-profile" data-name="${esc(p.name)}">
                 <span class="avatar lg" style="background:${esc(p.color)}">${esc(p.name[0].toUpperCase())}</span>
                 <span>${esc(p.name)}</span>
               </button>`
          )
          .join("")}</div>
         <div class="divider"><span>or create a new one</span></div>`
      : "";

    view().innerHTML = `
      <div class="login">
        <div class="login-card">
          <div class="brand-lg"><span class="logo">L</span><div><h1>Lexio</h1><p>Spaced-repetition English vocabulary</p></div></div>
          ${list}
          <form id="createForm" class="create-form" autocomplete="off">
            <input id="nameInput" type="text" maxlength="24" placeholder="Your name (e.g. Alex)" aria-label="Profile name" />
            <button type="submit" class="btn primary">Start learning</button>
          </form>
          <p class="fineprint">Your profile and progress are stored only in this browser (no account, no server). Use <strong>Settings → Export</strong> to back up or move devices.</p>
          <p class="fineprint">900+ words from <em>English Vocabulary in Use</em> — Upper-intermediate &amp; Advanced (McCarthy &amp; O'Dell, Cambridge) and the Academic Word List.</p>
        </div>
      </div>`;
    const input = document.getElementById("nameInput");
    if (input) input.focus();
  }

  /* ================= HOME ================= */
  function ring(frac, label, sub) {
    const r = 46, C = 2 * Math.PI * r;
    const off = C * (1 - Math.max(0, Math.min(1, frac)));
    return `<div class="ring">
      <svg viewBox="0 0 110 110">
        <circle class="ring-bg" cx="55" cy="55" r="${r}"></circle>
        <circle class="ring-fg" cx="55" cy="55" r="${r}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"></circle>
      </svg>
      <div class="ring-txt"><span class="ring-num">${label}</span><span class="ring-sub">${sub}</span></div>
    </div>`;
  }

  function miniBars(days) {
    const st = Store.user().stats;
    const today = new Date();
    let max = 1;
    const vals = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const v = st.reviewsByDate[dateKey(d.getTime())] || 0;
      vals.push({ v, label: d.toLocaleDateString(undefined, { weekday: "narrow" }) });
      max = Math.max(max, v);
    }
    return `<div class="bars">${vals
      .map(
        (x) =>
          `<div class="bar-col"><div class="bar" style="height:${Math.round((x.v / max) * 100)}%" title="${x.v} reviews"></div><span>${esc(x.label)}</span></div>`
      )
      .join("")}</div>`;
  }

  function renderHome() {
    const o = computeOverview();
    const u = Store.user();
    const name = Store.currentName();
    const goal = u.settings.dailyGoal || 20;
    const doneToday = u.stats.reviewsByDate[todayKey()] || 0;
    const goalFrac = goal ? doneToday / goal : 0;
    const streak = u.streak.current || 0;
    const level = Math.floor(u.stats.xp / 100) + 1;
    const intoLevel = u.stats.xp % 100;
    const hour = new Date().getHours();
    const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    const actionable = o.due + o.newAvail;

    const topicCards = Data.topics()
      .map((t) => {
        const to = computeOverview(t.topic);
        const pct = to.total ? Math.round((to.mastered / to.total) * 100) : 0;
        return `<button class="topic-row" data-action="study-topic" data-topic="${esc(t.topic)}">
          <div class="topic-main">
            <span class="topic-name">${esc(t.topic)}</span>
            <span class="topic-sub">${t.unit ? "Unit " + t.unit + " · " : ""}${to.total} words${to.due ? ' · <b class="due">' + to.due + " due</b>" : ""}</span>
          </div>
          <div class="topic-prog"><div class="topic-bar"><i style="width:${pct}%"></i></div><span>${pct}%</span></div>
        </button>`;
      })
      .join("");

    view().innerHTML = `
      <section class="page">
        <header class="page-head">
          <div><h1>${esc(greet)}, ${esc(name)}</h1><p class="muted">Let's keep your streak alive.</p></div>
          <div class="streak-pill" title="Day streak">${ICON.flame}<span>${streak}</span></div>
        </header>

        <div class="hero">
          <div class="hero-goal">
            ${ring(goalFrac, doneToday + "/" + goal, "today")}
            <div class="hero-goal-txt">
              <h3>Daily goal</h3>
              <p class="muted">${doneToday >= goal ? "Goal reached — brilliant!" : Math.max(0, goal - doneToday) + " reviews to go"}</p>
              <div class="xpbar" title="Level ${level}"><i style="width:${intoLevel}%"></i></div>
              <span class="muted small">Level ${level} · ${u.stats.xp} XP</span>
            </div>
          </div>
          <div class="hero-cta">
            <div class="cta-nums"><span class="big">${actionable}</span><span class="muted">cards ready now</span></div>
            <div class="cta-btns">
              <button class="btn primary lg" data-action="go" data-route="#/study">${o.due + o.newAvail > 0 ? "Start studying" : "Study ahead"}</button>
              <button class="btn ghost" data-action="go" data-route="#/quiz">Quiz me</button>
            </div>
          </div>
        </div>

        <div class="stat-grid">
          ${statCard(o.due, "Due now", "due")}
          ${statCard(o.newAvail, "New today", "new")}
          ${statCard(o.learning, "Learning", "learning")}
          ${statCard(o.mastered, "Mastered", "mastered")}
        </div>

        <div class="cols">
          <div class="card">
            <div class="card-head"><h3>Last 7 days</h3><span class="muted small">${u.stats.totalReviews} reviews all-time</span></div>
            ${miniBars(7)}
          </div>
          <div class="card">
            <div class="card-head"><h3>Overall mastery</h3><span class="muted small">${o.seen}/${o.total} started</span></div>
            ${masteryBar(o)}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Topics</h3><span class="muted small">tap to study a set</span></div>
          <div class="topic-list">${topicCards}</div>
        </div>
      </section>`;
  }

  function statCard(n, label, kind) {
    return `<div class="stat ${kind}"><span class="stat-n">${n}</span><span class="stat-l">${esc(label)}</span></div>`;
  }

  function masteryBar(o) {
    const seg = (n, cls, title) =>
      n ? `<i class="${cls}" style="flex:${n}" title="${title}: ${n}"></i>` : "";
    const notStarted = o.total - o.seen;
    return `<div class="mastery">
        ${seg(o.mastered, "m-mastered", "Mastered")}
        ${seg(o.review, "m-review", "Reviewing")}
        ${seg(o.learning, "m-learning", "Learning")}
        ${seg(notStarted, "m-new", "Not started")}
      </div>
      <div class="legend">
        <span><i class="d m-mastered"></i>Mastered ${o.mastered}</span>
        <span><i class="d m-review"></i>Reviewing ${o.review}</span>
        <span><i class="d m-learning"></i>Learning ${o.learning}</span>
        <span><i class="d m-new"></i>Not started ${notStarted}</span>
      </div>`;
  }

  /* ================= STUDY / QUIZ START ================= */
  function renderStudyStart(mode) {
    const isQuiz = mode === "quiz";
    const o = computeOverview();
    const topics = Data.topics();
    const canGo = o.due + o.newAvail > 0;
    view().innerHTML = `
      <section class="page narrow">
        <header class="page-head"><div><h1>${isQuiz ? "Quiz" : "Study"}</h1>
          <p class="muted">${isQuiz ? "Multiple-choice practice — answers still update your review schedule." : "Flashcards with spaced repetition."}</p></div></header>

        <div class="card start-card">
          <div class="start-nums">
            <div><span class="big due">${o.due}</span><span class="muted">due reviews</span></div>
            <div><span class="big new">${o.newAvail}</span><span class="muted">new words</span></div>
          </div>

          <label class="field">
            <span>Focus on a topic</span>
            <select id="topicFilter">
              <option value="">All topics</option>
              ${topics.map((t) => `<option value="${esc(t.topic)}">${esc(t.topic)} (${t.cards.length})</option>`).join("")}
            </select>
          </label>

          ${
            canGo
              ? `<button class="btn primary lg full" data-action="start-session" data-mode="${mode}">Start ${isQuiz ? "quiz" : "session"}</button>`
              : `<div class="empty">
                   <p><strong>All caught up!</strong> No reviews are due and you've hit today's new-word limit.</p>
                   <button class="btn primary" data-action="start-ahead" data-mode="${mode}">Learn 20 new words anyway</button>
                 </div>`
          }
          <p class="muted small">New words per day and other limits can be changed in <a href="#/settings">Settings</a>.</p>
        </div>
      </section>`;
  }

  /* ================= SESSION ENGINE ================= */
  let session = null;

  function buildQueue(topic, opts) {
    opts = opts || {};
    const now = Date.now();
    const s = Store.settings();
    let pool = Data.all();
    if (topic) pool = pool.filter((c) => c.topic === topic);
    const due = [], unseen = [];
    for (const c of pool) {
      const p = Store.getProgress(c.id);
      if (SRS.isNew(p)) unseen.push(c);
      else if (p.due <= now) due.push({ c, d: p.due });
    }
    due.sort((a, b) => a.d - b.d);
    let dueCards = opts.newOnly ? [] : due.map((x) => x.c).slice(0, s.maxReviews);
    const allowance = opts.ignoreLimit
      ? opts.newCount || 20
      : Math.max(0, s.newPerDay - newIntroducedToday());
    const newCards = (opts.newOnly ? shuffle(unseen) : unseen).slice(0, allowance);
    return interleave(dueCards, newCards).map((c) => c.id);
  }

  function pickDir() {
    const d = Store.settings().direction;
    if (d === "mixed") return Math.random() < 0.5 ? "recognition" : "production";
    return d;
  }

  function startSession(mode, topic, opts) {
    const queue = buildQueue(topic, opts);
    session = {
      mode, topic: topic || null, queue, index: 0, done: 0, correct: 0,
      ratings: { 1: 0, 2: 0, 3: 0, 4: 0 }, flipped: false, curDir: null,
      finished: false, xpStart: Store.user().stats.xp, qFor: -1,
    };
    renderSession();
  }

  const currentId = () => session.queue[session.index];

  function renderSession() {
    if (!session) return;
    if (session.index >= session.queue.length) session.finished = true;
    if (session.finished) return renderSummary();
    if (session.curDir === null) session.curDir = session.mode === "quiz" ? "recognition" : pickDir();
    if (session.mode === "quiz") renderQuiz();
    else renderFlashcard();
  }

  function sessionHeader() {
    const remaining = session.queue.length - session.index;
    const frac = session.done + remaining ? session.done / (session.done + remaining) : 0;
    const acc = session.done ? Math.round((session.correct / session.done) * 100) : 100;
    return `<div class="session-top">
        <button class="icon-btn" data-action="end-session" title="End session">${ICON.close}</button>
        <div class="sprogress"><i style="width:${Math.round(frac * 100)}%"></i></div>
        <div class="sstat"><span>${remaining} left</span><span class="dot">·</span><span>${acc}%</span></div>
      </div>`;
  }

  function renderFlashcard() {
    const card = Data.byId(currentId());
    if (!card) { session.index++; return renderSession(); }
    const dir = session.curDir;
    const p = Store.getProgress(card.id);
    const tag = SRS.isNew(p) ? '<span class="badge new">New</span>' : `<span class="badge ${SRS.status(p)}">${SRS.status(p)}</span>`;
    const frontIsWord = dir === "recognition";

    const front = frontIsWord
      ? `<div class="c-word">${esc(card.word)}</div>${card.ipa ? `<div class="c-ipa">${esc(card.ipa)}</div>` : ""}
         <button class="icon-btn speak" data-action="speak" data-text="${esc(card.word)}" title="Pronounce">${ICON.speaker}</button>`
      : `<div class="c-def">${esc(card.definition)}</div><div class="c-hint muted">What word is this?</div>`;

    const back = `
      <div class="c-word">${esc(card.word)}
        <button class="icon-btn speak inline" data-action="speak" data-text="${esc(card.word)}" title="Pronounce">${ICON.speaker}</button>
      </div>
      ${card.ipa ? `<div class="c-ipa">${esc(card.ipa)} · <span class="pos">${esc(card.pos)}</span></div>` : `<div class="c-ipa"><span class="pos">${esc(card.pos)}</span></div>`}
      <div class="c-def">${esc(card.definition)}</div>
      ${card.example ? `<div class="c-ex">“${esc(card.example)}”</div>` : ""}
      <div class="c-topic">${esc(card.topic)}</div>`;

    const hints = SRS.preview(p);
    const rateBar = `
      <div class="rate-bar">
        <button class="rate again" data-action="rate" data-rating="1"><b>Again</b><span>${esc(hints[1])}</span></button>
        <button class="rate hard" data-action="rate" data-rating="2"><b>Hard</b><span>${esc(hints[2])}</span></button>
        <button class="rate good" data-action="rate" data-rating="3"><b>Good</b><span>${esc(hints[3])}</span></button>
        <button class="rate easy" data-action="rate" data-rating="4"><b>Easy</b><span>${esc(hints[4])}</span></button>
      </div>`;

    view().innerHTML = `
      <section class="session">
        ${sessionHeader()}
        <div class="flash ${session.flipped ? "flipped" : ""}" data-action="${session.flipped ? "" : "flip"}">
          <div class="flash-inner">
            <div class="flash-face front">${tag}${front}${!session.flipped ? '<div class="tap-hint muted">tap to reveal</div>' : ""}</div>
            <div class="flash-face back">${tag}${back}</div>
          </div>
        </div>
        ${session.flipped ? rateBar : `<button class="btn primary lg full" data-action="flip">Show answer</button>`}
      </section>`;

    if (session.flipped && frontIsWord === false) speak(card.word);
  }

  function pickDistractors(card, n) {
    const pool = Data.all().filter((c) => c.id !== card.id && c.definition !== card.definition);
    const same = shuffle(pool.filter((c) => c.category === card.category));
    const rest = shuffle(pool.filter((c) => c.category !== card.category));
    return [...same, ...rest].slice(0, n);
  }

  function renderQuiz() {
    const card = Data.byId(currentId());
    if (!card) { session.index++; return renderSession(); }
    if (session.qFor !== session.index) {
      session.qFor = session.index;
      session.qChosen = null;
      const opts = shuffle([card, ...pickDistractors(card, 3)]);
      session.qOptions = opts;
      session.qCorrect = opts.findIndex((o) => o.id === card.id);
    }
    const chosen = session.qChosen;
    const options = session.qOptions
      .map((o, i) => {
        let cls = "quiz-opt";
        if (chosen != null) {
          if (i === session.qCorrect) cls += " correct";
          else if (i === chosen) cls += " wrong";
          else cls += " dim";
        }
        return `<button class="${cls}" data-action="quiz-option" data-idx="${i}" ${chosen != null ? "disabled" : ""}>${esc(o.definition)}</button>`;
      })
      .join("");

    view().innerHTML = `
      <section class="session">
        ${sessionHeader()}
        <div class="quiz-q">
          <span class="muted small">Choose the correct meaning</span>
          <div class="quiz-word">${esc(card.word)}
            <button class="icon-btn speak inline" data-action="speak" data-text="${esc(card.word)}" title="Pronounce">${ICON.speaker}</button>
          </div>
          ${card.ipa ? `<div class="c-ipa">${esc(card.ipa)}</div>` : ""}
        </div>
        <div class="quiz-opts">${options}</div>
        ${
          chosen != null
            ? `<div class="quiz-fb ${chosen === session.qCorrect ? "ok" : "no"}">
                 ${chosen === session.qCorrect ? "Correct!" : "Not quite — see the highlighted answer."}
                 ${card.example ? `<div class="c-ex">“${esc(card.example)}”</div>` : ""}
               </div>
               <button class="btn primary lg full" data-action="quiz-continue">Continue</button>`
            : ""
        }
      </section>`;
  }

  /* ---- answering ---- */
  function recordReview(rating, wasNew) {
    const u = Store.user();
    const today = todayKey();
    u.stats.reviewsByDate[today] = (u.stats.reviewsByDate[today] || 0) + 1;
    u.stats.totalReviews++;
    if (rating >= 3) u.stats.correct++;
    u.stats.xp += rating >= 3 ? 10 : 3;
    if (wasNew) u.stats.newByDate[today] = (u.stats.newByDate[today] || 0) + 1;
    // streak
    const st = u.streak;
    if (st.lastStudyDate !== today) {
      const yesterday = dateKey(Date.now() - 86400000);
      st.current = st.lastStudyDate === yesterday ? st.current + 1 : 1;
      st.lastStudyDate = today;
      st.longest = Math.max(st.longest || 0, st.current);
    }
  }

  function rate(rating) {
    const id = currentId();
    const prev = Store.getProgress(id);
    const wasNew = SRS.isNew(prev);
    const p = SRS.review(prev, rating);
    Store.setProgress(id, p);
    recordReview(rating, wasNew);
    session.done++;
    session.ratings[rating]++;
    if (rating >= 3) session.correct++;
    if (SRS.comesBackThisSession(p)) session.queue.push(id);
    session.index++;
    session.flipped = false;
    session.curDir = null;
    Store.save();
    updateProfileChip();
    renderSession();
  }

  function renderSummary() {
    const u = Store.user();
    const xpGained = u.stats.xp - session.xpStart;
    const acc = session.done ? Math.round((session.correct / session.done) * 100) : 0;
    const o = computeOverview();
    const r = session.ratings;
    view().innerHTML = `
      <section class="page narrow">
        <div class="card summary">
          <div class="summary-badge">${acc >= 80 ? "🎉" : acc >= 50 ? "👍" : "💪"}</div>
          <h1>Session complete</h1>
          <p class="muted">${session.done} cards reviewed${session.topic ? " · " + esc(session.topic) : ""}</p>
          <div class="summary-grid">
            <div><span class="big">${session.done}</span><span class="muted">reviews</span></div>
            <div><span class="big">${acc}%</span><span class="muted">accuracy</span></div>
            <div><span class="big">+${xpGained}</span><span class="muted">XP</span></div>
            <div><span class="big">${u.streak.current}</span><span class="muted">day streak</span></div>
          </div>
          <div class="rate-summary">
            <span class="again">Again ${r[1]}</span><span class="hard">Hard ${r[2]}</span>
            <span class="good">Good ${r[3]}</span><span class="easy">Easy ${r[4]}</span>
          </div>
          <div class="summary-actions">
            ${o.due + o.newAvail > 0 ? `<button class="btn primary" data-action="start-session" data-mode="${session.mode}">Keep going (${o.due + o.newAvail})</button>` : ""}
            <button class="btn ghost" data-action="go" data-route="#/home">Back to home</button>
          </div>
        </div>
      </section>`;
    session.finished = true;
  }

  /* ================= BROWSE ================= */
  const browse = { q: "", status: "all", category: "all" };

  function renderBrowse() {
    const cats = ["all", ...Data.categories()];
    const statuses = [
      ["all", "All"], ["new", "New"], ["learning", "Learning"], ["review", "Reviewing"], ["mastered", "Mastered"], ["due", "Due"],
    ];
    const q = browse.q.toLowerCase();
    const now = Date.now();
    let items = Data.all().filter((c) => {
      if (browse.category !== "all" && c.category !== browse.category) return false;
      const p = Store.getProgress(c.id);
      if (browse.status !== "all") {
        if (browse.status === "due") { if (!SRS.isDue(p, now)) return false; }
        else if (SRS.status(p) !== browse.status) return false;
      }
      if (q) {
        const hay = (c.word + " " + c.definition + " " + c.topic + " " + c.example).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const rows = items
      .map((c) => {
        const p = Store.getProgress(c.id);
        const st = SRS.status(p);
        const sub = p && p.seen ? `next in ${SRS.humanize(p.due - now)}` : "not started";
        return `<div class="v-item">
          <div class="v-main">
            <div class="v-word">${esc(c.word)} <span class="pos">${esc(c.pos)}</span>
              <button class="icon-btn speak" data-action="speak" data-text="${esc(c.word)}" title="Pronounce">${ICON.speaker}</button>
            </div>
            ${c.ipa ? `<div class="c-ipa">${esc(c.ipa)}</div>` : ""}
            <div class="v-def">${esc(c.definition)}</div>
            ${c.example ? `<div class="c-ex">“${esc(c.example)}”</div>` : ""}
            <div class="v-tags"><span class="chip ghost">${esc(c.topic)}</span></div>
          </div>
          <div class="v-side"><span class="badge ${st}">${st}</span><span class="muted small">${sub}</span></div>
        </div>`;
      })
      .join("");

    view().innerHTML = `
      <section class="page">
        <header class="page-head"><div><h1>Browse</h1><p class="muted">${items.length} of ${Data.count()} words</p></div></header>
        <div class="filters">
          <input id="searchBox" class="search" type="search" placeholder="Search words, meanings, examples…" value="${esc(browse.q)}" />
          <div class="chips">
            ${statuses.map(([v, l]) => `<button class="chip ${browse.status === v ? "on" : ""}" data-action="filter-status" data-val="${v}">${l}</button>`).join("")}
          </div>
          <div class="chips">
            ${cats.map((c) => `<button class="chip ${browse.category === c ? "on" : ""}" data-action="filter-cat" data-val="${esc(c)}">${c === "all" ? "All types" : esc(c)}</button>`).join("")}
          </div>
        </div>
        <div class="v-list">${rows || '<p class="muted pad">No words match your filters.</p>'}</div>
      </section>`;
    const sb = document.getElementById("searchBox");
    if (sb) { sb.focus(); sb.setSelectionRange(sb.value.length, sb.value.length); }
  }

  /* ================= STATS ================= */
  function renderStats() {
    const u = Store.user();
    const o = computeOverview();
    const acc = u.stats.totalReviews ? Math.round((u.stats.correct / u.stats.totalReviews) * 100) : 0;
    const daysStudied = Object.keys(u.stats.reviewsByDate).length;
    const level = Math.floor(u.stats.xp / 100) + 1;

    // 30-day chart
    const today = new Date();
    let max = 1;
    const vals = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const v = u.stats.reviewsByDate[dateKey(d.getTime())] || 0;
      vals.push({ v, d });
      max = Math.max(max, v);
    }
    const chart = `<div class="bars tall">${vals
      .map(
        (x) =>
          `<div class="bar-col"><div class="bar" style="height:${Math.round((x.v / max) * 100)}%" title="${x.d.toLocaleDateString()} · ${x.v}"></div></div>`
      )
      .join("")}</div>`;

    const catRows = Data.categories()
      .map((cat) => {
        const cards = Data.all().filter((c) => c.category === cat);
        let mastered = 0, seen = 0;
        for (const c of cards) {
          const p = Store.getProgress(c.id);
          if (!SRS.isNew(p)) seen++;
          if (SRS.isMastered(p)) mastered++;
        }
        const pct = cards.length ? Math.round((mastered / cards.length) * 100) : 0;
        return `<div class="cat-row"><span>${esc(cat)}</span>
          <div class="topic-bar"><i style="width:${pct}%"></i></div><span class="muted small">${mastered}/${cards.length}</span></div>`;
      })
      .join("");

    view().innerHTML = `
      <section class="page">
        <header class="page-head"><div><h1>Progress</h1><p class="muted">Level ${level} · ${u.stats.xp} XP</p></div></header>
        <div class="stat-grid">
          ${statCard(u.streak.current || 0, "Current streak", "due")}
          ${statCard(u.streak.longest || 0, "Longest streak", "mastered")}
          ${statCard(u.stats.totalReviews, "Total reviews", "learning")}
          ${statCard(acc + "%", "Accuracy", "new")}
        </div>
        <div class="card">
          <div class="card-head"><h3>Reviews · last 30 days</h3><span class="muted small">${daysStudied} active days</span></div>
          ${chart}
        </div>
        <div class="cols">
          <div class="card">
            <div class="card-head"><h3>Mastery</h3><span class="muted small">${o.mastered}/${o.total} mastered</span></div>
            ${masteryBar(o)}
          </div>
          <div class="card">
            <div class="card-head"><h3>By category</h3></div>
            <div class="cat-list">${catRows}</div>
          </div>
        </div>
      </section>`;
  }

  /* ================= SETTINGS ================= */
  function renderSettings() {
    const s = Store.settings();
    const name = Store.currentName();
    const profiles = Store.profiles();
    view().innerHTML = `
      <section class="page narrow">
        <header class="page-head"><div><h1>Settings</h1><p class="muted">Signed in as ${esc(name)}</p></div></header>

        <div class="card">
          <h3>Study</h3>
          <label class="field"><span>New words per day</span>
            <input type="number" min="0" max="100" data-setting="newPerDay" value="${s.newPerDay}"></label>
          <label class="field"><span>Maximum reviews per session</span>
            <input type="number" min="10" max="999" data-setting="maxReviews" value="${s.maxReviews}"></label>
          <label class="field"><span>Daily goal (reviews)</span>
            <input type="number" min="0" max="500" data-setting="dailyGoal" value="${s.dailyGoal}"></label>
          <label class="field"><span>Flashcard direction</span>
            <select data-setting="direction">
              <option value="recognition" ${s.direction === "recognition" ? "selected" : ""}>Word → meaning</option>
              <option value="production" ${s.direction === "production" ? "selected" : ""}>Meaning → word</option>
              <option value="mixed" ${s.direction === "mixed" ? "selected" : ""}>Mixed</option>
            </select></label>
        </div>

        <div class="card">
          <h3>Appearance &amp; audio</h3>
          <label class="field row"><span>Theme</span>
            <select data-setting="theme">
              <option value="dark" ${s.theme === "dark" ? "selected" : ""}>Dark</option>
              <option value="light" ${s.theme === "light" ? "selected" : ""}>Light</option>
            </select></label>
          <label class="field row"><span>Pronunciation (text-to-speech)</span>
            <input type="checkbox" data-setting="tts" ${s.tts ? "checked" : ""}></label>
        </div>

        <div class="card">
          <h3>Data</h3>
          <p class="muted small">Vocabulary is loaded from <code>data/vocabulary.csv</code>. Edit it in Excel and import it here.</p>
          <div class="btn-row">
            <label class="btn ghost file">Import vocabulary (CSV)<input type="file" id="importCsv" accept=".csv,text/csv" hidden></label>
            <button class="btn ghost" data-action="export-csv">Download vocabulary CSV</button>
          </div>
          <div class="btn-row">
            <button class="btn ghost" data-action="export-progress">Export my progress</button>
            <label class="btn ghost file">Import progress<input type="file" id="importProgress" accept=".json,application/json" hidden></label>
          </div>
          <div class="btn-row">
            <button class="btn danger" data-action="reset-progress">Reset my progress</button>
          </div>
        </div>

        <div class="card">
          <h3>Profiles</h3>
          <div class="profile-list">
            ${profiles
              .map(
                (p) =>
                  `<div class="profile-item">
                     <span class="avatar" style="background:${esc(p.color)}">${esc(p.name[0].toUpperCase())}</span>
                     <span class="grow">${esc(p.name)}${p.name === name ? ' <span class="chip ghost">current</span>' : ""}</span>
                     ${p.name === name ? "" : `<button class="btn ghost sm" data-action="select-profile" data-name="${esc(p.name)}">Switch</button>`}
                     <button class="icon-btn danger" data-action="delete-profile" data-name="${esc(p.name)}" title="Delete profile">${ICON.close}</button>
                   </div>`
              )
              .join("")}
          </div>
          <div class="btn-row"><button class="btn ghost" data-action="logout">Switch / add profile</button></div>
        </div>
      </section>`;
  }

  /* ================= EVENTS ================= */
  function go(route) {
    location.hash = route;
  }

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const a = el.getAttribute("data-action");
    switch (a) {
      case "toggle-theme": {
        const next = Store.settings().theme === "light" ? "dark" : "light";
        Store.updateSettings({ theme: next });
        applyTheme(next);
        break;
      }
      case "go": go(el.dataset.route); break;
      case "select-profile": Store.setCurrent(el.dataset.name); go("#/home"); route(); break;
      case "logout": Store.logout(); location.hash = ""; route(); break;
      case "study-topic": startSession("study", el.dataset.topic); break;
      case "start-session": startSession(el.dataset.mode || "study", currentTopicFilter()); break;
      case "start-ahead": startSession(el.dataset.mode || "study", currentTopicFilter(), { newOnly: true, ignoreLimit: true, newCount: 20 }); break;
      case "flip": if (session && !session.flipped) { session.flipped = true; renderSession(); } break;
      case "rate": if (session && session.flipped) rate(Number(el.dataset.rating)); break;
      case "end-session": session = null; go("#/home"); route(); break;
      case "speak": e.stopPropagation(); speak(el.dataset.text); break;
      case "quiz-option": quizChoose(Number(el.dataset.idx)); break;
      case "quiz-continue": quizContinue(); break;
      case "filter-status": browse.status = el.dataset.val; renderBrowse(); break;
      case "filter-cat": browse.category = el.dataset.val; renderBrowse(); break;
      case "export-csv": download("vocabulary.csv", Data.toCSV(), "text/csv;charset=utf-8"); break;
      case "export-progress": download(`lexio-${Store.currentName()}-backup.json`, Store.exportUser(), "application/json"); break;
      case "reset-progress":
        if (confirm("Reset all your progress for this profile? This cannot be undone.")) {
          Store.resetProgress(); toast("Progress reset"); route();
        }
        break;
      case "delete-profile": {
        const n = el.dataset.name;
        if (confirm(`Delete profile "${n}" and all its progress?`)) {
          Store.deleteProfile(n);
          if (!Store.currentName()) { location.hash = ""; route(); } else renderSettings();
        }
        break;
      }
    }
  });

  function currentTopicFilter() {
    const sel = document.getElementById("topicFilter");
    return sel && sel.value ? sel.value : null;
  }

  function quizChoose(idx) {
    if (!session || session.qChosen != null) return;
    session.qChosen = idx;
    renderSession();
  }
  function quizContinue() {
    if (!session || session.qChosen == null) return;
    rate(session.qChosen === session.qCorrect ? 3 : 1);
  }

  // form submit (create profile)
  document.addEventListener("submit", (e) => {
    if (e.target.id === "createForm") {
      e.preventDefault();
      const input = document.getElementById("nameInput");
      try {
        Store.createProfile(input.value);
        go("#/home");
        route();
      } catch (err) {
        toast(err.message);
      }
    }
  });

  // settings + search inputs
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.setting) {
      const key = t.dataset.setting;
      let val;
      if (t.type === "checkbox") val = t.checked;
      else if (t.type === "number") val = Math.max(0, Number(t.value) || 0);
      else val = t.value;
      Store.updateSettings({ [key]: val });
      if (key === "theme") applyTheme(val);
      toast("Saved");
    }
    if (t.id === "importCsv" && t.files && t.files[0]) importCsvFile(t.files[0]);
    if (t.id === "importProgress" && t.files && t.files[0]) importProgressFile(t.files[0]);
  });

  document.addEventListener("input", (e) => {
    if (e.target.id === "searchBox") {
      browse.q = e.target.value;
      renderBrowse();
    }
  });

  function importCsvFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const cards = Data.loadFromCSVText(reader.result);
        if (!cards.length) throw new Error("No valid rows found");
        toast(`Imported ${cards.length} words`);
        route();
      } catch (err) {
        toast("Import failed: " + err.message);
      }
    };
    reader.readAsText(file);
  }

  function importProgressFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        Store.importUser(reader.result);
        toast("Progress imported");
        updateProfileChip();
        route();
      } catch (err) {
        toast("Import failed: " + err.message);
      }
    };
    reader.readAsText(file);
  }

  // keyboard shortcuts during a session
  document.addEventListener("keydown", (e) => {
    if (!session || session.finished) return;
    if (!document.querySelector(".session")) return;
    if (["INPUT", "SELECT", "TEXTAREA"].includes((e.target.tagName || "").toUpperCase())) return;
    if (session.mode === "quiz") {
      if (session.qChosen == null && ["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < session.qOptions.length) quizChoose(idx);
      } else if ((e.key === "Enter" || e.key === " ") && session.qChosen != null) {
        e.preventDefault();
        quizContinue();
      }
      return;
    }
    // flashcards
    if (!session.flipped && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      session.flipped = true;
      renderSession();
    } else if (session.flipped && ["1", "2", "3", "4"].includes(e.key)) {
      rate(Number(e.key));
    } else if (e.key.toLowerCase() === "p") {
      const c = Data.byId(currentId());
      if (c) speak(c.word);
    }
  });

  /* ================= ROUTER ================= */
  function route() {
    const name = Store.currentName();
    document.body.classList.toggle("no-profile", !name);
    if (!name) { renderLogin(); return; }
    applyTheme(Store.settings().theme);
    updateProfileChip();
    const path = (location.hash || "#/home").replace(/^#\/?/, "").split("?")[0] || "home";
    setActiveNav("#/" + path);
    if (path !== "study" && path !== "quiz") session = null;
    switch (path) {
      case "home": renderHome(); break;
      case "study": renderStudyStart("study"); break;
      case "quiz": renderStudyStart("quiz"); break;
      case "browse": renderBrowse(); break;
      case "stats": renderStats(); break;
      case "settings": renderSettings(); break;
      default: renderHome();
    }
  }

  window.addEventListener("hashchange", route);

  /* ================= INIT ================= */
  async function init() {
    renderChrome();
    // ensure voices are loaded for TTS
    if ("speechSynthesis" in window) speechSynthesis.getVoices();
    view().innerHTML = '<div class="loading">Loading vocabulary…</div>';
    await Data.load();
    if (!Data.count()) {
      view().innerHTML = '<div class="loading">Could not load the vocabulary dataset. Check that <code>data/vocab-data.js</code> is present.</div>';
      return;
    }
    route();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
