/*
 * storage.js — local profiles, settings and per-user progress (localStorage).
 *
 * There is no server, so "login" means picking a local profile. All data is
 * stored in the browser under keys prefixed with "lexio.". Users can export /
 * import their progress as JSON from Settings to move between devices.
 */
const Store = (() => {
  const K_PROFILES = "lexio.profiles";
  const K_CURRENT = "lexio.current";
  const uKey = (name) => "lexio.user." + name;

  const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#14b8a6"];

  function read(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (_) {
      return fallback;
    }
  }
  function write(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
  }

  function defaultSettings() {
    return {
      newPerDay: 12,
      maxReviews: 100,
      direction: "recognition", // recognition | production | mixed
      theme: "dark", // dark | light
      tts: true,
      dailyGoal: 20,
    };
  }

  function defaultUser() {
    return {
      settings: defaultSettings(),
      progress: {}, // cardId -> SRS state
      stats: { reviewsByDate: {}, newByDate: {}, totalReviews: 0, correct: 0, xp: 0 },
      streak: { current: 0, longest: 0, lastStudyDate: null },
      createdAt: Date.now(),
    };
  }

  const profiles = () => read(K_PROFILES, []);
  const currentName = () => localStorage.getItem(K_CURRENT) || null;
  const getProfileMeta = (name) => profiles().find((p) => p.name === name) || null;

  function createProfile(name) {
    name = String(name || "").trim();
    if (!name) throw new Error("Please enter a name.");
    if (name.length > 24) throw new Error("Name must be 24 characters or fewer.");
    const list = profiles();
    if (list.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      throw new Error("A profile with that name already exists.");
    }
    list.push({ name, color: COLORS[list.length % COLORS.length], createdAt: Date.now() });
    write(K_PROFILES, list);
    write(uKey(name), defaultUser());
    setCurrent(name);
    return name;
  }

  function setCurrent(name) {
    localStorage.setItem(K_CURRENT, name);
    cache = null;
  }
  function logout() {
    localStorage.removeItem(K_CURRENT);
    cache = null;
  }
  function deleteProfile(name) {
    localStorage.removeItem(uKey(name));
    write(K_PROFILES, profiles().filter((p) => p.name !== name));
    if (currentName() === name) logout();
    cache = null;
  }

  // Cached current user (write-through via save()).
  let cache = null;
  function user() {
    const n = currentName();
    if (!n) return null;
    if (!cache || cache.__name !== n) {
      const data = read(uKey(n), null) || defaultUser();
      // Merge in any newly added default settings.
      data.settings = Object.assign(defaultSettings(), data.settings || {});
      cache = data;
      cache.__name = n;
    }
    return cache;
  }
  function save() {
    const n = currentName();
    if (!n || !cache) return;
    const clone = Object.assign({}, cache);
    delete clone.__name;
    write(uKey(n), clone);
  }

  const settings = () => user().settings;
  function updateSettings(patch) {
    Object.assign(user().settings, patch);
    save();
  }

  const getProgress = (id) => {
    const u = user();
    return u && u.progress[id] ? u.progress[id] : null;
  };
  function setProgress(id, p) {
    user().progress[id] = p;
  }

  function exportUser() {
    const u = user();
    const clone = Object.assign({}, u);
    delete clone.__name;
    return JSON.stringify({ name: currentName(), data: clone, exportedAt: Date.now() }, null, 2);
  }
  function importUser(json) {
    const parsed = JSON.parse(json);
    const data = parsed.data || parsed;
    if (!data || typeof data !== "object" || !data.progress) throw new Error("Not a valid Lexio backup file.");
    const u = user();
    u.settings = Object.assign(defaultSettings(), data.settings || {});
    u.progress = data.progress || {};
    u.stats = Object.assign({ reviewsByDate: {}, newByDate: {}, totalReviews: 0, correct: 0, xp: 0 }, data.stats || {});
    u.streak = Object.assign({ current: 0, longest: 0, lastStudyDate: null }, data.streak || {});
    save();
  }
  function resetProgress() {
    const u = user();
    u.progress = {};
    u.stats = { reviewsByDate: {}, newByDate: {}, totalReviews: 0, correct: 0, xp: 0 };
    u.streak = { current: 0, longest: 0, lastStudyDate: null };
    save();
  }

  return {
    profiles, currentName, getProfileMeta, createProfile, setCurrent, logout, deleteProfile,
    user, save, settings, updateSettings, getProgress, setProgress,
    exportUser, importUser, resetProgress, defaultSettings,
  };
})();
