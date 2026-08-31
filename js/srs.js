/*
 * srs.js — spaced-repetition scheduler.
 *
 * A pragmatic blend of Anki-style learning steps and the SuperMemo-2 (SM-2)
 * algorithm, adapted to four self-rating buttons:
 *   1 = Again   2 = Hard   3 = Good   4 = Easy
 *
 * New/again cards run through short intraday learning steps so they resurface
 * within the same session; graduated cards grow in day-based intervals scaled
 * by an easiness factor (EF).
 */
const SRS = (() => {
  const MIN = 60000;
  const DAY = 86400000;
  const LEARN_STEPS = [1 * MIN, 10 * MIN]; // learning / relearning steps
  const GRAD_DAYS = 1; // interval after graduating with "Good"
  const EASY_DAYS = 4; // interval after graduating with "Easy"
  const MIN_EF = 1.3;
  const MASTER_DAYS = 21; // interval at which a card counts as "mastered"
  const INTRADAY = 20 * MIN; // cards due within this window return this session

  function fresh() {
    return {
      status: "new", // new | learning | review
      ef: 2.5,
      interval: 0, // days
      reps: 0,
      lapses: 0,
      step: 0,
      due: 0,
      firstSeen: 0,
      lastReviewed: 0,
      seen: false,
    };
  }

  function graduate(p, days, now) {
    p.status = "review";
    p.reps = 1;
    p.interval = days;
    p.step = 0;
    p.due = now + days * DAY;
  }

  function review(prev, rating, now) {
    now = now || Date.now();
    const p = Object.assign(fresh(), prev || {});
    if (!p.seen) p.firstSeen = now;
    p.seen = true;
    p.lastReviewed = now;

    // Learning / relearning phase.
    if (p.status === "new" || p.status === "learning") {
      if (rating === 1) {
        p.status = "learning";
        p.step = 0;
        p.due = now + LEARN_STEPS[0];
      } else if (rating === 2) {
        p.status = "learning";
        p.due = now + LEARN_STEPS[Math.min(p.step, LEARN_STEPS.length - 1)];
      } else if (rating === 3) {
        if (p.step + 1 < LEARN_STEPS.length) {
          p.status = "learning";
          p.step += 1;
          p.due = now + LEARN_STEPS[p.step];
        } else {
          graduate(p, GRAD_DAYS, now);
        }
      } else {
        graduate(p, EASY_DAYS, now);
      }
      return p;
    }

    // Review phase.
    if (rating === 1) {
      // Lapse -> relearn.
      p.lapses += 1;
      p.ef = Math.max(MIN_EF, p.ef - 0.2);
      p.reps = 0;
      p.status = "learning";
      p.step = 0;
      p.interval = Math.max(1, Math.round(p.interval * 0.5));
      p.due = now + LEARN_STEPS[0];
      return p;
    }

    // Hard / Good / Easy -> update EF (SM-2) and grow interval.
    const Q = rating === 2 ? 3 : rating === 3 ? 4 : 5;
    p.ef = Math.max(MIN_EF, p.ef + (0.1 - (5 - Q) * (0.08 + (5 - Q) * 0.02)));
    p.reps += 1;
    const factor = rating === 2 ? 1.2 : rating === 3 ? p.ef : p.ef * 1.3;
    p.interval = Math.max(1, Math.round((p.interval || 1) * factor));
    p.status = "review";
    p.due = now + p.interval * DAY;
    return p;
  }

  const isNew = (p) => !p || !p.seen;
  const isDue = (p, now) => !!p && p.seen && p.due <= (now || Date.now());
  const isLearning = (p) => !!p && p.status === "learning";
  const isReview = (p) => !!p && p.status === "review";
  const isMastered = (p) => !!p && p.status === "review" && p.interval >= MASTER_DAYS;
  const comesBackThisSession = (p, now) => !!p && p.due - (now || Date.now()) <= INTRADAY;

  function status(p) {
    if (isNew(p)) return "new";
    if (isMastered(p)) return "mastered";
    return p.status; // learning | review
  }

  function humanize(ms) {
    if (ms <= 0) return "now";
    if (ms < MIN) return "<1 min";
    if (ms < 3600000) return Math.round(ms / MIN) + " min";
    if (ms < DAY) return Math.round(ms / 3600000) + " h";
    const d = Math.round(ms / DAY);
    if (d < 30) return d + (d === 1 ? " day" : " days");
    if (d < 365) return Math.round(d / 30) + " mo";
    return (d / 365).toFixed(1) + " yr";
  }

  // Interval hints for the four rating buttons.
  function preview(prev, now) {
    now = now || Date.now();
    const out = {};
    for (let r = 1; r <= 4; r++) out[r] = humanize(review(prev, r, now).due - now);
    return out;
  }

  return {
    review, fresh, preview, humanize, status,
    isNew, isDue, isLearning, isReview, isMastered, comesBackThisSession,
    MASTER_DAYS,
  };
})();
