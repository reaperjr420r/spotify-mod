// Runs inside Spotify. Theme settings panel: palette button bottom-right, or Ctrl+Shift+M.

// WHAT'S NEW: edit these lines before publishing. Users see the popup once each time they change.
const WHATS_NEW = [
  "Jam: add friends and listen together (Mods page > Friends, or Ctrl+Shift+J).",
  "New mods: Hide library, Bigger text, Retro screen and Rainbow bar.",
  "Lighter background updater.",
  "Check for updates button in the library panel.",
];
// Command palette: Ctrl+K. Mods page: the Mods button beside the search bar.
(function () {
  "use strict";

  const KEY = "spotify-mod-settings";
  const STATS = "bleaktify-stats";
  const HISTORY = "bleaktify-history";
  const SAVED = "bleaktify-saved";
  const SEEN = "bleaktify-seen";
  const HIDDEN = "bleaktify-hidden";
  const LYRIC_CACHE = "bleaktify-lyrics-cache";
  const LYRIC_TR = "bleaktify-lyrics-translations";
  const GOAL_HIT = "bleaktify-goalhit";
  const BACKUP_VERSION = 1;
  const HEX = /^#[0-9a-f]{6}$/i;
  const WALL = /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i;
  const FONT_RE = /^[\w \-,"']{1,60}$/;
  const LANG_NAMES = { es: "Spanish", fr: "French", de: "German", pt: "Portuguese", it: "Italian", ja: "Japanese", ko: "Korean", zh: "Chinese", hi: "Hindi", ar: "Arabic", ru: "Russian", en: "English" };

  const NUM_RANGES = {
    dim: [0, 95], blur: [0, 30], radius: [0, 24],
    speed: [50, 200], visHeight: [12, 60], previewSkip: [0, 60],
    lyricsSize: [14, 44], lyricsOffset: [-5000, 5000], goalMin: [0, 600],
  };
  const HEX_KEYS = ["accent", "accent2"];
  const TEXT_KEYS = { skips: 8000, customCss: 20000, customFont: 60 };
  const ENUMS = {
    font: ["system", "rounded", "serif", "mono", "condensed"],
    visStyle: ["bars", "mirror", "wave", "off"],
    songFormat: ["title", "title-artist", "artist-title"],
    lyricsAlign: ["center", "left"],
    lyricLang: Object.keys(LANG_NAMES),
    savedSort: ["recent", "title", "artist"],
  };
  const FORMAT_NAMES = { title: "Title", "title-artist": "Title — Artist", "artist-title": "Artist — Title" };
  const FONTS = {
    system: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
    rounded: '"Segoe UI Variable Display", "Arial Rounded MT Bold", "Segoe UI", system-ui, sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
    mono: '"Cascadia Code", Consolas, ui-monospace, monospace',
    condensed: 'Bahnschrift, "Arial Narrow", sans-serif',
  };

  const DEF = {
    on: true, accent: "#a78bfa", accent2: "#f0a6c8", grad: true,
    anim: true, splash: true, art: true, fx: true,
    dim: 55, blur: 12, radius: 14, speed: 100,
    wall: "", skips: "", customCss: "",
    font: "system", visStyle: "bars", visHeight: 26, songFormat: "title-artist",
    previewSkip: 0,
    focus: false, privacy: false, bleak: false, snow: false, clock: false, starry: false, dribbble: false, mini: false, nutter: false, peek: false, bigText: false, crt: false, rainbow: false,
    quiet: false, stats: false, spin: true, slim: false, oled: false, dense: false,
    glow: true, parallax: false, trail: false, confetti: false, reactive: false,
    pauseHidden: false, awake: false, autoNight: false,
    materialYou: false, artPulse: false, hc: false, lite: false, incognito: false,
    customFont: "", lyricsSize: 24, lyricsAlign: "center", lyricsOffset: 0,
    lyricsTranslate: false, lyricLang: "es", savedSort: "recent", goalMin: 0,
  };

  const clamp = (v, lo, hi, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback;
  };

  /** Never let corrupted or hand-edited settings inject arbitrary CSS. */
  function sanitizeSettings(raw) {
    const out = { ...DEF };
    if (!raw || typeof raw !== "object") return out;
    for (const [k, dv] of Object.entries(DEF)) {
      if (!(k in raw)) continue;
      const v = raw[k];
      if (typeof dv === "boolean") out[k] = !!v;
      else if (HEX_KEYS.includes(k)) out[k] = typeof v === "string" && HEX.test(v.trim()) ? v.trim().toLowerCase() : dv;
      else if (k === "wall") out[k] = typeof v === "string" && v.length < 2e6 && WALL.test(v) ? v : "";
      else if (k === "customFont") out[k] = typeof v === "string" && FONT_RE.test(v.trim()) ? v.trim() : "";
      else if (ENUMS[k]) out[k] = ENUMS[k].includes(v) ? v : dv;
      else if (TEXT_KEYS[k]) out[k] = typeof v === "string" ? v.slice(0, TEXT_KEYS[k]) : "";
      else if (typeof dv === "number") out[k] = clamp(v, ...NUM_RANGES[k], dv);
    }
    return out;
  }

  /** "1:23" / "1:02:03" -> seconds, or -1 if unparseable. */
  function parseClock(text) {
    const raw = String(text ?? "").trim();
    if (!raw) return -1;
    const parts = raw.split(":").map((n) => Number(n));
    if (!parts.length || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) return -1;
    return parts.reduce((acc, n) => acc * 60 + n, 0);
  }

  function formatSong(title, artist, format) {
    if (!title) return "";
    if (format === "title") return title;
    if (format === "artist-title") return artist ? `${artist} — ${title}` : title;
    return artist ? `${title} — ${artist}` : title;
  }

  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360; s = Math.min(100, Math.max(0, s)) / 100; l = Math.min(100, Math.max(0, l)) / 100;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => {
      const k = (n + h / 30) % 12;
      const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(255 * c).toString(16).padStart(2, "0");
    };
    return `#${f(0)}${f(8)}${f(4)}`;
  }

  /** Pick a vivid, readable accent from RGBA pixel data (e.g. downsized album art). */
  function pickAccentFromPixels(data) {
    if (!data || !data.length) return "";
    const buckets = new Map();
    for (let i = 0; i + 3 < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      if (a < 128) continue;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (max + min) / 510;
      if (sat < 0.22 || lum < 0.14 || lum > 0.9) continue;
      const key = `${r >> 5},${g >> 5},${b >> 5}`;
      buckets.set(key, (buckets.get(key) || 0) + sat);
    }
    let best = null, bestScore = 0;
    for (const [key, score] of buckets) if (score > bestScore) { bestScore = score; best = key; }
    if (!best) return "";
    const [r, g, b] = best.split(",").map((n) => Math.min(255, (Number(n) << 5) + 16));
    return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  }

  function hueOf(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (!d) return 0;
    let h;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }

  /** Two vivid colors from RGBA pixels (e.g. wallpaper or album art): the strongest hue plus a clearly different second hue. */
  function pickPaletteFromPixels(data) {
    if (!data || !data.length) return { accent: "", accent2: "" };
    const buckets = new Map();
    for (let i = 0; i + 3 < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      if (a < 128) continue;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (max + min) / 510;
      if (sat < 0.22 || lum < 0.14 || lum > 0.9) continue;
      const key = `${r >> 5},${g >> 5},${b >> 5}`;
      buckets.set(key, (buckets.get(key) || 0) + sat);
    }
    const ranked = [...buckets.entries()].map(([key, score]) => {
      const [r, g, b] = key.split(",").map((n) => Math.min(255, (Number(n) << 5) + 16));
      return { hex: `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`, score, hue: hueOf(r, g, b) };
    }).sort((x, y) => y.score - x.score);
    if (!ranked.length) return { accent: "", accent2: "" };
    const dist = (h1, h2) => { const d = Math.abs(h1 - h2) % 360; return d > 180 ? 360 - d : d; };
    const second = ranked.find((c) => dist(c.hue, ranked[0].hue) >= 70);
    return { accent: ranked[0].hex, accent2: second ? second.hex : ranked[0].hex };
  }

  function decodeEntities(text) {
    return String(text ?? "").replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
      const k = e.toLowerCase();
      if (k === "amp") return "&";
      if (k === "lt") return "<";
      if (k === "gt") return ">";
      if (k === "quot") return '"';
      if (k === "apos") return "'";
      if (k === "nbsp") return " ";
      const code = k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    });
  }

  /** Parse LRC ("[01:02.34] line") into [{ t, text }] sorted by time; "[offset:ms]" is honoured. */
  function parseLrc(text) {
    const raw = String(text || "");
    let offset = 0;
    const off = /^\[offset:\s*([+-]?\d+)\s*\]\s*$/im.exec(raw);
    if (off) offset = Number(off[1]) / 1000;
    const tag = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
    const found = [];
    for (const row of raw.split(/\r?\n/)) {
      tag.lastIndex = 0;
      if (!tag.test(row)) continue;
      tag.lastIndex = 0;
      const times = [];
      let m;
      while ((m = tag.exec(row))) {
        const frac = m[3] ? Number(`0.${m[3]}`) : 0;
        times.push(Number(m[1]) * 60 + Number(m[2]) + frac);
      }
      const body = row.replace(tag, "").replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, "").trim();
      for (const t of times) found.push({ t: Math.max(0, +(t - offset).toFixed(3)), text: body });
    }
    const out = [];
    for (const ln of found.filter((l) => l.text).sort((a, b) => a.t - b.t)) {
      const prev = out[out.length - 1];
      if (prev && prev.t === ln.t) prev.text += ` ${ln.text}`;
      else out.push({ ...ln });
    }
    return out;
  }

  /** Unsynchronised lyrics: each line kept in order with t = -1. */
  function parsePlainLyrics(text) {
    return String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => ({ t: -1, text: line }));
  }

  /** Index of the last timed line at or before `time` (binary search), or -1. */
  function lyricIndexAt(lines, time) {
    if (!Array.isArray(lines) || !lines.length || !Number.isFinite(time)) return -1;
    let lo = 0, hi = lines.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].t <= time) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  /** "Title — Artist" / "Title - Artist" per line (or just a title) -> [{ title, artist }]. */
  function parseSongList(text) {
    return String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 500).map((line) => {
      const m = /^(.+?)\s+[—–-]\s+(.+)$/.exec(line);
      return m ? { title: m[1].trim().slice(0, 200), artist: m[2].trim().slice(0, 200) } : { title: line.slice(0, 200), artist: "" };
    });
  }

  function pushHistory(list, entry, now = Date.now(), cap = 100) {
    const arr = Array.isArray(list) ? list : [];
    if (!entry || !entry.title) return arr;
    const last = arr[0];
    if (last && last.title === entry.title && last.artist === entry.artist && now - last.at < 30 * 60000) return arr;
    return [{ title: entry.title, artist: entry.artist || "", at: now }, ...arr].slice(0, cap);
  }

  /** Local calendar day as "YYYY-MM-DD". */
  function isoDay(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  /** Consecutive listening days ending today (or yesterday while today has no listening yet). */
  function streakFromDays(days, today = "") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return 0;
    const set = new Set(Array.isArray(days) ? days : []);
    const step = (iso, n) => {
      const [y, m, d] = iso.split("-").map(Number);
      return new Date(Date.UTC(y, m - 1, d) + n * 86400000).toISOString().slice(0, 10);
    };
    let cur = set.has(today) ? today : step(today, -1);
    let n = 0;
    while (set.has(cur) && n < 10000) { n++; cur = step(cur, -1); }
    return n;
  }

  /** Percent of a daily listening goal (0-100); 0 when no goal is set. */
  function goalProgress(minutes, goal) {
    const g = Number(goal), m = Number(minutes);
    if (!Number.isFinite(g) || g <= 0 || !Number.isFinite(m) || m <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round((m / g) * 100)));
  }

  /** Validate a "full backup" object (everything this mod stores in localStorage). */
  function cleanBackup(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.bleaktify !== BACKUP_VERSION) return null;
    const list = (v) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === "object" && typeof x.title === "string" && x.title.trim()).slice(0, 500)
      .map((x) => ({
        title: x.title.trim().slice(0, 300),
        artist: typeof x.artist === "string" ? x.artist.trim().slice(0, 300) : "",
        at: Number.isFinite(+x.at) ? +x.at : 0,
      }));
    const stats = {};
    if (raw.stats && typeof raw.stats === "object" && !Array.isArray(raw.stats)) {
      for (const [k, v] of Object.entries(raw.stats).slice(0, 200)) {
        const n = Math.round(+v);
        if (Number.isFinite(n) && n > 0) stats[String(k).slice(0, 300)] = Math.min(n, 1e9);
      }
    }
    const minutes = {};
    if (raw.minutes && typeof raw.minutes === "object" && !Array.isArray(raw.minutes)) {
      for (const [k, v] of Object.entries(raw.minutes).slice(0, 400)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
        const n = Math.round(+v);
        if (Number.isFinite(n) && n > 0) minutes[k] = Math.min(1440, n);
      }
    }
    const out = { bleaktify: BACKUP_VERSION, saved: list(raw.saved), hidden: list(raw.hidden), history: list(raw.history), stats, minutes };
    if (raw.settings && typeof raw.settings === "object" && !Array.isArray(raw.settings) && Object.keys(raw.settings).length) out.settings = raw.settings;
    return out;
  }

  /** Parse text into a validated full backup, or null if it isn't one. */
  function parseBackup(text) {
    try { return cleanBackup(JSON.parse(String(text || ""))); } catch (_) { return null; }
  }

  /** Serialise settings + lists + stats as a portable JSON string (wallpaper excluded). */
  function buildBackup(data, now = Date.now()) {
    const d = data && typeof data === "object" ? data : {};
    const clean = cleanBackup({ bleaktify: BACKUP_VERSION, settings: d.settings, saved: d.saved, hidden: d.hidden, history: d.history, stats: d.stats, minutes: d.minutes });
    const settings = { ...(clean.settings || {}) };
    delete settings.wall;
    return JSON.stringify({ bleaktify: BACKUP_VERSION, version: BACKUP_VERSION, at: now, settings, saved: clean.saved, hidden: clean.hidden, history: clean.history, stats: clean.stats, minutes: clean.minutes });
  }

  // Selectors come from a layout report of Spotify 1.3.14. data-testid and :has()
  // are used instead of Spotify's scrambled class names, which change on updates.
  function starryCss(s) {
    const sky = (seed) => Array.from({ length: 70 }, (_, i) =>
      `${(i * 37 + seed * 13) % 100}vw ${(i * 61 + i * i * 7 + seed * 29) % 100}vh ${i % 9 ? 0 : 1}px #fff${"69c"[i % 3]}`).join(",");
    const move = s.anim && !s.lite;
    return `
body::before, body::after { content: ""; position: fixed; top: 0; left: 0; width: 2px; height: 2px; border-radius: 50%; z-index: -1; pointer-events: none; }
body::before { box-shadow: ${sky(1)}; }
body::after { box-shadow: ${sky(2)}; }
${move ? `@media (prefers-reduced-motion: no-preference) {
body::before { animation: smod-twinkle 3s ease-in-out infinite alternate; }
body::after { animation: smod-twinkle 5s 1.5s ease-in-out infinite alternate; }
html::before, html::after { content: ""; position: fixed; top: 8%; left: 75%; width: 130px; height: 2px; z-index: -1; pointer-events: none; opacity: 0;
  background: linear-gradient(90deg, #fff, transparent); animation: smod-shoot 7s linear infinite; }
html::after { top: 30%; left: 95%; animation-delay: 3.5s; animation-duration: 11s; } }
@keyframes smod-twinkle { from { opacity: .25; } to { opacity: 1; } }
@keyframes smod-shoot { 0% { opacity: 1; transform: rotate(-35deg) translateX(0); } 14%, 100% { opacity: 0; transform: rotate(-35deg) translateX(-60vw); } }` : ""}`;
  }

  function dribbbleCss(s, BAR, LIB, MAIN) {
    const cover = `${BAR} [data-testid="cover-art-button"]`;
    const bg = s.starry ? "#0b102680" : s.oled ? "#000" : "#1b1a24e6";
    return `
${LIB} { background: ${bg} !important; border: 0 !important; border-radius: 0 !important; }
${MAIN} { border-radius: 40px 0 0 40px !important; border: 0 !important; box-shadow: -8px 0 30px #0007; }
nav [role="row"]:hover, nav [role="listitem"]:hover { background: ${s.accent}30 !important; border-radius: 99px; }
${BAR} { width: 100% !important; margin: 0 !important; padding: 0 16px !important; border: 0 !important; border-radius: 0 !important; background: ${bg} !important; box-shadow: none !important; }
${BAR}, ${BAR} > div, ${BAR} > div > div { overflow: visible !important; }
${cover} { transform: scale(1.5) translateY(-8px) !important; transform-origin: left bottom; margin-right: 30px !important; }
${cover}, ${cover} img { border-radius: 12px !important; box-shadow: 0 8px 22px #000a; }
[data-testid="playback-progressbar"], [data-testid="volume-bar"] { --progress-bar-height: 4px; }
[data-testid="control-button-playpause"] > span { border-radius: 12px !important; }`;
  }

  function nutterCss(s, BAR) {
    const tile = encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" fill="#ff2fa0" font-size="24"><text x="18" y="40">\u2665</text><text x="98" y="118">\u271d</text><text x="112" y="34" font-size="12">\u2726</text><text x="36" y="132" font-size="14">\u2665</text></svg>');
    const move = s.anim && !s.lite;
    return `
body::before { content: ""; position: fixed; inset: 0; z-index: -1; pointer-events: none; opacity: .28; background: url("data:image/svg+xml,${tile}"); }
h1, h2, [data-testid="entity-title"] { font-family: "Old English Text MT", "UnifrakturMaguntia", Georgia, serif !important; color: #ff7ac6 !important; text-shadow: 0 0 12px #ff2fa0, 3px 3px 0 #000; }
[data-testid="card-click-handler"], [data-testid="playlist-image"], ${BAR} { border: 2px dashed #ff2fa0 !important; box-shadow: 0 0 18px #ff2fa088 !important; }
[data-testid="tracklist-row"]:hover { background: repeating-linear-gradient(135deg, #ff2fa040 0 10px, #000 10px 20px) !important; }
${move ? `@media (prefers-reduced-motion: no-preference) {
body::before { animation: smod-hearts 12s linear infinite; }
[data-testid="playlist-image"], [data-testid="control-button-playpause"] { animation: smod-beat 1.2s ease-in-out infinite; }
[data-testid="card-click-handler"]:hover { animation: smod-shake .4s linear infinite; } }
@keyframes smod-hearts { to { background-position: 160px 320px; } }
@keyframes smod-beat { 50% { scale: 1.05; } }
@keyframes smod-shake { 25% { rotate: -2deg; } 75% { rotate: 2deg; } }` : ""}`;
  }

  function buildThemeCss(s) {
    if (!s.on) return "";
    const a = s.accent, a2 = s.accent2;
    const grad = s.grad ? `linear-gradient(105deg, ${a}, ${a2})` : a;
    const custom = typeof s.customFont === "string" && FONT_RE.test(s.customFont) ? s.customFont : "";
    const font = custom ? `${custom}, ${FONTS[s.font] || FONTS.system}` : (FONTS[s.font] || FONTS.system);
    const sp = (sec) => `${(sec * 100 / s.speed).toFixed(2)}s`;
    const solidBg = s.oled ? "#000" : "#13121a";
    const shade = s.starry ? "rgba(10,14,34,.5)" : s.wall || s.art
      ? `rgba(${s.oled ? "0,0,0" : "14,13,20"},${s.dim / 100})`
      : solidBg;
    const bodyBg = s.starry ? "linear-gradient(#050716, #111a3d 70%, #232a5c) fixed" : s.wall
      ? `url("${s.wall}") center / cover fixed`
      : s.oled ? "#000" : `radial-gradient(ellipse at 50% -10%, ${a}40, transparent 55%), #07070b`;
    const ROOT = '[data-testid="root"]', BAR = '[data-testid="now-playing-bar"]';
    const LIB = `${ROOT} div:has(> nav)`, MAIN = `${ROOT} div:has(> .main-view-container)`;
    const SIDE = `${ROOT} div:has(> .LayoutResizer__inline-start)`;
    let out = `
:root, .encore-dark-theme, .encore-dark-theme .encore-base-set {
  --text-bright-accent: ${a} !important; --essential-bright-accent: ${a} !important; --background-bright-accent: ${a} !important;
  --background-base: ${s.starry || s.wall || s.art ? "transparent" : solidBg} !important; }
body { font-family: ${font} !important;
  background: ${bodyBg} !important; }
${ROOT}, [data-testid="global-nav-bar"], div:has(> ${BAR}) { background: transparent !important; }
${LIB}, ${MAIN}, ${SIDE} { background: ${shade} !important; border: 1px solid #ffffff14; border-radius: ${s.radius + 6}px !important; overflow: hidden; }
nav, .YourLibraryX, nav header, ${SIDE} aside { background: transparent !important; }

[data-testid="global-nav-bar"] [data-testid="home-button"], [data-testid="search-input"] { background: ${shade} !important; border: 1px solid #ffffff1a !important; }
[data-testid="search-input"] { border-radius: 999px !important; }
[data-testid="search-input"]:focus { border-color: ${a} !important; box-shadow: 0 0 0 4px ${a}33 !important; }

${BAR} { width: min(1240px, calc(100% - 36px)); margin: 4px auto 12px !important; padding: 0 22px; border-radius: 999px; border: 1px solid ${a}55;
  background: linear-gradient(100deg, ${a}30, transparent 40%), #15141df2 !important; box-shadow: 0 14px 44px ${a}33; backdrop-filter: blur(${s.blur}px); }
${BAR} [data-testid="cover-art-button"], ${BAR} [data-testid="cover-art-button"] img { border-radius: 50% !important; overflow: hidden; }
[data-testid="control-button-playpause"] > span, [data-testid="play-button"] > span { background: ${grad} !important; box-shadow: 0 6px 20px ${a}66; }
[data-testid="playback-progressbar"], [data-testid="volume-bar"] { --fg-color: ${a}; --is-active-fg-color: ${a}; --progress-bar-height: 6px; }

[data-testid="playlist-image"], [data-testid="playlist-image"] img { border-radius: ${s.radius + 10}px !important; }
[data-testid="playlist-image"] { box-shadow: 0 24px 60px #000a; }
[data-testid="entity-header"] h1 { letter-spacing: -.05em; }
[data-testid="tracklist-row"] { border-radius: 14px !important; }
[data-testid="tracklist-row"]:hover { background: linear-gradient(90deg, ${a}30, #ffffff0a) !important; }
nav [role="row"], nav [role="listitem"] { border-radius: ${s.radius}px; }
[data-testid="card-click-handler"], [data-testid="cover-art-image"], main img { border-radius: ${s.radius}px !important; }
[data-testid="upgrade-button"] { display: none !important; }
.os-scrollbar-handle { background: ${a}77 !important; border-radius: 99px; }`;
    if (s.slim) out += `
${BAR} { margin: 2px auto 6px !important; padding: 0 14px; border-radius: 18px; }
${BAR} [data-testid="cover-art-button"] { transform: scale(.86); }`;
    if (s.dense) out += `
[data-testid="tracklist-row"] { height: 44px !important; min-height: 0 !important; }
nav [role="row"] { padding-top: 2px !important; padding-bottom: 2px !important; }`;
    if (s.anim) out += `
@media (prefers-reduced-motion: no-preference) {
  button, [data-testid="tracklist-row"], [data-testid="search-input"], [data-testid="playlist-image"], [role="group"]:has([data-testid="card-click-handler"]) {
    transition: transform ${sp(0.45)} cubic-bezier(.22,1.5,.36,1), box-shadow ${sp(0.35)}, filter ${sp(0.25)}, border-color ${sp(0.25)}; }
  [data-testid="tracklist-row"]:hover { transform: translateX(8px); }
  [data-testid="playlist-image"]:hover { transform: scale(1.04) rotate(-2deg); }
  [role="group"]:has([data-testid="card-click-handler"]):hover { transform: translateY(-10px) scale(1.03); box-shadow: 0 20px 44px ${a}40; }
  [data-testid="global-nav-bar"] button:hover, ${BAR} button:hover { transform: translateY(-3px) scale(1.15); filter: drop-shadow(0 4px 8px ${a}); }
  button:active { transform: scale(.88) !important; transition-duration: .08s; }
  ${s.spin ? `${BAR} [data-testid="cover-art-button"] img { animation: smod-spin ${sp(9)} linear infinite; }` : ""}
  ${BAR} { animation: smod-up ${sp(0.9)} ${sp(2.2)} cubic-bezier(.22,1.3,.36,1) backwards; }
}
${s.spin ? "@keyframes smod-spin { to { rotate: 360deg; } }" : ""}
@keyframes smod-up { from { opacity: 0; transform: translateY(120%) scale(.9); } }`;
    if (s.starry) out += starryCss(s);
    if (s.dribbble) out += dribbbleCss(s, BAR, LIB, MAIN);
    if (s.lite || s.dribbble) out += `\n${BAR} { backdrop-filter: none !important; }`;
    if (s.nutter) out += nutterCss(s, BAR);
    if (s.hc) out += `
:root, .encore-dark-theme, .encore-dark-theme .encore-base-set { --text-base: #ffffff !important; --text-subdued: #d7d7e0 !important; --text-muted: #c4c4d0 !important; }
${LIB}, ${MAIN}, ${SIDE}, ${BAR} { border-color: #ffffff59 !important; }
${BAR} { border-width: 2px; }
button:focus-visible, a:focus-visible, input:focus-visible, [tabindex]:focus-visible { outline: 3px solid ${a} !important; outline-offset: 2px; }`;
    if (s.customCss) out += `\n/* --- custom css --- */\n${s.customCss}`;
    return out;
  }

  const MODS = [
    ["art", "Album art background", "The current cover, blurred behind everything."],
    ["fx", "Effects", "Visualizer bars, cursor glow, 3D tilt and song flashes."],
    ["anim", "Animations", "Page transitions, reveals and springy buttons."],
    ["splash", "Startup screen", "The Bleaktify intro."],
    ["reactive", "Album art colors", "Match the accent to the current cover art."],
    ["glow", "Cursor glow", "A soft spotlight that follows your pointer."],
    ["parallax", "Parallax wallpaper", "The wallpaper shifts gently as you move the pointer."],
    ["trail", "Sparkle trail", "Glittering dots that follow your cursor."],
    ["confetti", "Song confetti", "Celebrate every track change with a burst."],
    ["spin", "Spinning cover", "Rotate the cover art in the player bar."],
    ["oled", "OLED black", "True black backgrounds for dark rooms."],
    ["dense", "Compact layout", "Tighter track rows and lists."],
    ["slim", "Slim player bar", "A thinner, lower-profile now-playing bar."],
    ["focus", "Focus mode", "Fades the side panels until you point at them."],
    ["privacy", "Privacy blur", "Blurs your library and queue until you point at them."],
    ["bleak", "Bleak mode", "Turns every cover black and white."],
    ["nutter", "Nutter mode", "Pink goth chaos. Overrides your colors and wallpaper."],
    ["peek", "Hide library", "Tucks the library away until you point at it."],
    ["bigText", "Bigger text", "Larger song and library text."],
    ["crt", "Retro screen", "Old-TV scanlines over the app."],
    ["rainbow", "Rainbow bar", "A rainbow song progress bar."],
    ["mini", "Mini disc", "Spinning record with skip buttons, top right."],
    ["snow", "Snowfall", "Slow snow over the whole app."],
    ["starry", "Starry night", "Night sky with twinkling and shooting stars. Replaces the wallpaper."],
    ["dribbble", "Dribbblish layout", "Flat sidebar, rounded main view and a raised cover in the player."],
    ["clock", "Clock", "The time, next to the Mods button."],
    ["quiet", "Hide social buttons", "Removes What's New and Friend Activity."],
    ["stats", "Listening stats", "Counts plays on this computer only."],
    ["pauseHidden", "Pause when minimized", "Pauses playback when Spotify is hidden."],
    ["awake", "Keep screen awake", "Stops your display sleeping while Spotify is open."],
    ["autoNight", "Auto night theme", "Cooler, dimmer look from 21:00 to 07:00."],
    ["materialYou", "Dynamic wallpaper colors", "Tint the whole theme from your wallpaper."],
    ["artPulse", "Glowing artwork", "The cover art breathes with a soft light while you listen."],
    ["hc", "High contrast", "Brighter text, stronger borders and visible focus rings."],
    ["lite", "Performance mode", "Skips the splash and heavy effects to save battery and RAM."],
    ["incognito", "Private session", "Stops saving history, stats and minutes on this computer."],
  ];

  const LOOKS = {
    Midnight: { accent: "#a78bfa", accent2: "#f0a6c8", grad: true, art: false, dim: 55, radius: 14 },
    Vapor: { accent: "#ff6ad5", accent2: "#ffb86b", grad: true, art: true, dim: 45, radius: 22 },
    Ocean: { accent: "#38c6f4", accent2: "#60a5fa", grad: true, art: false, dim: 55, radius: 18 },
    Ember: { accent: "#ff7a45", accent2: "#ffd166", grad: true, art: true, dim: 65, radius: 8 },
    Classic: { accent: "#1ed760", accent2: "#1ed760", grad: false, art: false, dim: 55, radius: 8 },
    Sakura: { accent: "#ff8fb3", accent2: "#ffd1dc", grad: true, art: true, dim: 45, radius: 22 },
    Forest: { accent: "#34d399", accent2: "#a3e635", grad: true, art: false, dim: 55, radius: 18 },
    Sunset: { accent: "#ff7e5f", accent2: "#feb47b", grad: true, art: true, dim: 50, radius: 16 },
    Neon: { accent: "#00f5d4", accent2: "#f15bb5", grad: true, art: false, dim: 65, radius: 6, oled: true },
    Mono: { accent: "#e5e5e5", accent2: "#9ca3af", grad: false, art: false, dim: 60, radius: 4, oled: true },
    Candy: { accent: "#f472b6", accent2: "#60a5fa", grad: true, art: true, dim: 40, radius: 24 },
    Okabe: { accent: "#0072b2", accent2: "#e69f00", grad: true, art: false, dim: 55, radius: 12 },
    Contrast: { accent: "#ffe14d", accent2: "#7fe7ff", grad: false, art: false, dim: 70, radius: 6, oled: true },
    Nord: { accent: "#88c0d0", accent2: "#81a1c1", grad: true, art: false, dim: 52, radius: 14 },
    Spotify: { accent: "#1ed760", accent2: "#0d72ea", grad: true, art: false, dim: 55, radius: 16 },
  };

  function buildModCss(s) {
    const on = (k) => s.on && s[k];
    const side = 'div:has(> nav), div:has(> .LayoutResizer__inline-start)';
    const paint = s.grad ? `linear-gradient(105deg, ${s.accent}, ${s.accent2})` : s.accent;
    let out = `#smod-nav { background: ${paint} !important; color: #0b0a10; } #smod-mods input { accent-color: ${s.accent}; }`;
    if (on("peek")) out += `div:has(> nav) { max-width: 72px !important; min-width: 72px !important; overflow: hidden; transition: max-width .2s, min-width .2s; } div:has(> nav):is(:hover, :focus-within) { max-width: 340px !important; min-width: 340px !important; }`;
    if (on("bigText")) out += `[data-testid="tracklist-row"], nav [role="row"], [data-testid="now-playing-widget-v2"] { font-size: 1.12em !important; } [data-testid="tracklist-row"] div, nav [role="row"] span { font-size: inherit !important; }`;
    if (on("crt")) out += `#root::after, [data-testid="root"]::after { content: ""; position: fixed; inset: 0; pointer-events: none; z-index: 99985; background: repeating-linear-gradient(#0000 0 2px, #0004 2px 4px); }`;
    if (on("rainbow")) out += `[data-testid="playback-progressbar"] { filter: none; --fg-color: #ff4d9d; --is-active-fg-color: #ff4d9d; } [data-testid="playback-progressbar"] [style*="--progress-bar-transform"], [data-testid="progress-bar"] > div > div > div { background: linear-gradient(90deg, #ff4d4d, #ffd93d, #4dff88, #4dc3ff, #c04dff) !important; }`;
    if (on("focus")) out += `:is(${side}) { opacity: .15; transition: opacity .3s; } :is(${side}):hover { opacity: 1; }`;
    if (on("privacy")) out += `:is(${side}) > * { filter: blur(9px); } :is(${side}):hover > * { filter: none; }`;
    if (on("bleak")) out += `main img, nav img, [data-testid="now-playing-bar"] img, #smod-back, #smod-zen .art, #smod-zen .bg { filter: grayscale(1) !important; }`;
    if (on("quiet")) out += `[data-testid="whats-new-feed-button"], [data-testid="friend-activity-button"] { display: none !important; }`;
    if (on("oled")) out += `body { background-color: #000 !important; }`;
    if (on("artPulse")) out += `
@media (prefers-reduced-motion: no-preference) {
  @keyframes smod-pulse { 0%, 100% { box-shadow: 0 0 0 0 ${s.accent}00, 0 10px 30px ${s.accent}40; } 50% { box-shadow: 0 0 0 9px ${s.accent}1f, 0 14px 46px ${s.accent}aa; } }
  [data-testid="now-playing-bar"] [data-testid="cover-art-button"] { border-radius: 50%; animation: smod-pulse 2.8s ease-in-out infinite; }
}`;
    return out;
  }

  // Pure helpers are exported when required in Node for tests; in Spotify this
  // file is a plain <script> and `module` is undefined, so the app boots below.
  if (typeof module === "object" && module.exports) {
    module.exports = {
      DEF, MODS, LOOKS, NUM_RANGES, ENUMS, FONTS, FORMAT_NAMES, LANG_NAMES,
      sanitizeSettings, buildThemeCss, buildModCss,
      parseClock, formatSong, hslToHex, pickAccentFromPixels, pickPaletteFromPixels, pushHistory,
      parseLrc, parsePlainLyrics, lyricIndexAt, decodeEntities, parseSongList,
      isoDay, streakFromDays, goalProgress, cleanBackup, parseBackup, buildBackup,
    };
    return;
  }
  if (typeof document === "undefined") return;

  // ---------------------------------------------------------------------------
  // Runtime state
  // ---------------------------------------------------------------------------
  let s = { ...DEF };
  try { s = sanitizeSettings(JSON.parse(localStorage.getItem(KEY))); } catch (_) {}
  let autoAccent = "", autoAccent2 = "", wallAccent = "", wallAccent2 = "";
  let nightOn = false, bossOff = false, booted = false;
  let lastSnapshot = "";
  const highContrastOS = typeof matchMedia === "function" && !!matchMedia("(prefers-contrast: more)")?.matches;

  /** The settings as they should look right now (auto colors, night mode, boss mode, performance mode applied). */
  const view = () => {
    const live = s.on && !s.lite;
    const artOn = live && s.reactive && !!autoAccent;
    const wallOn = live && s.materialYou && !!wallAccent;
    const accent = artOn ? autoAccent : wallOn ? wallAccent : s.accent;
    const accent2 = artOn ? (autoAccent2 || autoAccent) : wallOn ? (wallAccent2 || wallAccent) : s.accent2;
    let v = { ...s, accent, accent2 };
    if (highContrastOS) v.hc = true;
    if (nightOn) v = { ...v, accent: artOn || wallOn ? accent : "#8b95ff", accent2: "#5b6cff", art: false, dim: Math.max(v.dim, 70), oled: true };
    if (bossOff) v = { ...v, on: false };
    if (v.on && v.starry) v = { ...v, art: false, parallax: false };
    if (v.on && v.dribbble) v = { ...v, spin: false };
    if (v.on && v.nutter) v = { ...v, accent: "#ff2fa0", accent2: "#b0136b", grad: true, oled: true, wall: "",
      art: false, starry: false, reactive: false, materialYou: false, parallax: false };
    if (v.on && v.lite) v = {
      ...v, anim: false, fx: false, splash: false, art: false, glow: false, parallax: false,
      trail: false, confetti: false, snow: false, spin: false, artPulse: false, reactive: false, materialYou: false,
    };
    return v;
  };

  const readJson = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (_) { return fallback; } };
  const writeJson = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; } };

  const theme = document.createElement("style");
  const ui = document.createElement("div");
  ui.id = "smod";

  // ---------------------------------------------------------------------------
  // Splash
  // ---------------------------------------------------------------------------
  function splash() {
    const el = document.createElement("div");
    el.id = "smod-splash";
    // Unicode blackletter, so no font has to be downloaded.
    const letters = [..."𝔅𝔩𝔢𝔞𝔨𝔱𝔦𝔣𝔶"].map((c, i) => `<i style="--i:${i}">${c}</i>`).join("");
    const bat = "M32 14l-3-6-1 7c-6-9-16-11-28-7 8 2 11 7 11 13 4-3 8-3 11 1 3-2 6 0 10 8 4-8 7-10 10-8 3-4 7-4 11-1 0-6 3-11 11-13-12-4-22-2-28 7l-1-7z";
    const bats = Array.from({ length: 18 }, (_, i) => [(i * 41 + 7) % 92, 20 + ((i * 29) % 62), (i % 9) * .17])
      .map(([x, y, d]) => `<svg viewBox="0 0 64 32" style="left:${x}%;top:${y}%;--d:${d}s;--x:${x < 50 ? -30 : 30}vw"><path d="${bat}"/></svg>`).join("");
    const embers = Array.from({ length: 36 }, (_, i) => `<b style="left:${(i * 37) % 100}%;--d:${(i % 12) * .22}s;--t:${2 + (i % 5) * .4}s"></b>`).join("");
    // Spires with pointed tips and lit windows.
    const spires = [[0, 120], [90, 70], [150, 150], [250, 90], [330, 60], [610, 60], [690, 95], [790, 155], [880, 75], [940, 125]]
      .map(([x, h]) => `<path fill="#000" d="M${x} 200V${200 - h * .6}L${x + 30} ${200 - h}L${x + 60} ${200 - h * .6}V200z"/><path fill="#d3263a" d="M${x + 25} ${215 - h * .6}q5-12 10 0v16h-10z"/>`).join("");
    const skyline = `<svg class="city" viewBox="0 0 1000 200" preserveAspectRatio="none">${spires}<rect y="185" width="1000" height="15"/></svg>`;
    // Startup screen removes itself on a timer, so it can't trap the app.
    el.innerHTML = `<style>
#smod-splash { position: fixed; inset: 0; z-index: 100000; display: grid; place-content: center; justify-items: center; gap: 10px; overflow: hidden; background: radial-gradient(circle at 50% 42%, #3a0610, #0b0306 45%, #000 80%); -webkit-app-region: no-drag; cursor: pointer; animation: smod-gone .8s 3.9s forwards cubic-bezier(.7,0,.3,1); }
#smod-splash .moon { position: absolute; left: 50%; top: 42%; width: min(46vh, 60vw); aspect-ratio: 1; translate: -50% -50%; border-radius: 50%; background: radial-gradient(circle at 38% 35%, #d3263a, #6d0715 55%, #2a0208); box-shadow: 0 0 90px #a3001c88; animation: smod-moon 2s both ease-out; }
#smod-splash .name { position: relative; font: clamp(56px, 11vw, 132px)/1.1 "Cambria Math", "Segoe UI Symbol", serif; color: #eee6e6; text-shadow: 0 0 18px #000, 0 4px 0 #4a000c; white-space: nowrap; animation: smod-shake .4s 1.45s; }
#smod-splash i { display: inline-block; font-style: normal; animation: smod-rise .9s calc(.4s + var(--i) * 90ms) both, smod-flicker 1.7s calc(1.5s + var(--i) * -310ms) infinite; }
#smod-splash .line { position: relative; width: min(60vw, 520px); height: 2px; background: linear-gradient(90deg, transparent, #b3001b, transparent); animation: smod-draw 1s .9s both; }
#smod-splash .line::after { content: ""; position: absolute; left: 50%; top: 0; width: 5px; height: 12px; border-radius: 0 0 9px 9px; background: #b3001b; animation: smod-drip 1.3s 1.7s both ease-in; }
#smod-splash .city { left: 0; bottom: 0; width: 100%; height: 30%; filter: drop-shadow(0 -2px 8px #b3001b66); animation: smod-moon 1.6s .2s both ease-out; transform-origin: bottom; }
#smod-splash .flash { position: absolute; inset: 0; background: #e9dcff; opacity: 0; pointer-events: none; animation: smod-bolt 3.6s both; }
#smod-splash b { position: absolute; bottom: -8px; width: 3px; height: 3px; border-radius: 50%; background: #ff5a3c; box-shadow: 0 0 8px 2px #c4001f; opacity: 0; animation: smod-ember var(--t) var(--d) both ease-out; }
#smod-splash svg:not(.city) { position: absolute; width: clamp(40px, 7vw, 90px); fill: #000; filter: drop-shadow(0 0 6px #b3001b); animation: smod-fly 2.4s var(--d) both ease-in; }
#smod-splash .fog { position: absolute; inset: auto -30% -12% -30%; height: 45%; background: radial-gradient(ellipse at 30% 70%, #b9a8b533, transparent 60%), radial-gradient(ellipse at 72% 80%, #b9a8b52a, transparent 60%); filter: blur(24px); animation: smod-roll 3.6s both linear; }
@keyframes smod-bolt { 0%, 38%, 44%, 49%, 100% { opacity: 0; } 40% { opacity: .85; } 46% { opacity: .5; } }
@keyframes smod-ember { 15% { opacity: 1; } to { opacity: 0; transform: translate(30px, -70vh); } }
@keyframes smod-shake { 25% { translate: -9px 4px; } 50% { translate: 7px -5px; } 75% { translate: -4px 2px; } }
@keyframes smod-moon { from { opacity: 0; transform: translateY(30vh) scale(.7); } }
@keyframes smod-rise { from { opacity: 0; filter: blur(16px); transform: translateY(40px) scale(1.4); } }
@keyframes smod-flicker { 45% { opacity: 1; } 48% { opacity: .35; } 51% { opacity: 1; } }
@keyframes smod-draw { from { transform: scaleX(0); } }
@keyframes smod-drip { from { opacity: 0; transform: scaleY(0); } 30% { opacity: 1; } to { opacity: 0; transform: translateY(70px); } }
@keyframes smod-fly { 0% { opacity: 0; transform: scale(.3); } 25% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--x), -45vh) scale(1.8) rotate(12deg); } }
@keyframes smod-roll { from { transform: translateX(-12%); } to { transform: translateX(12%); } }
@keyframes smod-gone { from { clip-path: inset(0 0 0 0); } to { clip-path: inset(50% 0 50% 0); visibility: hidden; } }
@media (prefers-reduced-motion: reduce) { #smod-splash :is(.moon, .fog, .line, .line::after, .name, .city, i) { animation: none; } #smod-splash :is(svg:not(.city), b, .flash) { display: none; } }
</style><span class="moon"></span>${skyline}${embers}${bats}<div class="name" aria-label="Bleaktify">${letters}</div><div class="line"></div><span class="fog"></span><span class="flash"></span>`;
    el.onclick = () => el.remove();
    document.body.append(el);
    setTimeout(() => el.remove(), 4800);
  }

  // ---------------------------------------------------------------------------
  // Settings panel
  // ---------------------------------------------------------------------------
  const slider = (k, label, min, max, step = 1) => `<label>${label}<input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}"></label>`;
  ui.innerHTML = `
<div class="panel" hidden role="dialog" aria-label="Theme settings">
  <header><h2>Bleaktify</h2><span class="pill" data-t="panelbadge">0 on</span><button type="button" class="x" data-act="closepanel" aria-label="Close">&#10005;</button></header>
  <label class="row">Theme on<input type="checkbox" data-k="on"></label>
  <div class="quick">
    <button type="button" data-act="random">Surprise me</button>
    <button type="button" data-act="zen">Zen</button>
    <button type="button" data-act="palette">Commands <kbd>Ctrl K</kbd></button>
  </div>
  <details open><summary>Appearance</summary>
    <label class="row">Accent color<input type="color" data-k="accent"></label>
    <label class="row">Second color<input type="color" data-k="accent2"></label>
    <label class="row">Gradient accents<input type="checkbox" data-k="grad"></label>
    <label class="row">Font<select data-k="font">${Object.keys(FONTS).map((f) => `<option value="${f}">${f[0].toUpperCase() + f.slice(1)}</option>`).join("")}</select></label>
    <label class="row">Album art background<input type="checkbox" data-k="art"></label>
    <label class="row">Album art colors<input type="checkbox" data-k="reactive"></label>
    <label class="row">Spin album art<input type="checkbox" data-k="spin"></label>
    <label class="row">OLED black<input type="checkbox" data-k="oled"></label>
    <label class="row">Compact density<input type="checkbox" data-k="dense"></label>
    <label class="row">Slim player bar<input type="checkbox" data-k="slim"></label>
    <label>Wallpaper<input type="file" accept="image/*"></label>
    <button type="button" data-act="nowall">Remove wallpaper</button>
    ${slider("dim", "Wallpaper dimming", 0, 95)}${slider("blur", "Glass blur", 0, 30)}${slider("radius", "Corner rounding", 0, 24)}
  </details>
  <details open><summary>Motion &amp; effects</summary>
    <label class="row">Extra effects<input type="checkbox" data-k="fx"></label>
    <label class="row">Cursor glow<input type="checkbox" data-k="glow"></label>
    <label class="row">Animations<input type="checkbox" data-k="anim"></label>
    <label class="row">Parallax wallpaper<input type="checkbox" data-k="parallax"></label>
    <label class="row">Sparkle trail<input type="checkbox" data-k="trail"></label>
    <label class="row">Song confetti<input type="checkbox" data-k="confetti"></label>
    <label class="row">Startup screen<input type="checkbox" data-k="splash"></label>
    ${slider("speed", "Animation speed", 50, 200)}
    <label class="row">Visualizer<select data-k="visStyle">${ENUMS.visStyle.map((v) => `<option value="${v}">${v[0].toUpperCase() + v.slice(1)}</option>`).join("")}</select></label>
    ${slider("visHeight", "Visualizer height", 12, 60)}
  </details>
  <details><summary>Tools</summary>
    <label class="row">Pause when minimized<input type="checkbox" data-k="pauseHidden"></label>
    <label class="row">Keep screen awake<input type="checkbox" data-k="awake"></label>
    <label class="row">Auto night theme<input type="checkbox" data-k="autoNight"></label>
    <div class="quick">
      <button type="button" data-act="savesong">Save song</button>
      <button type="button" data-act="copysong">Copy song</button>
      <button type="button" data-act="boss">Boss mode <kbd>Ctrl B</kbd></button>
      <button type="button" data-act="shortcuts">Shortcuts <kbd>?</kbd></button>
    </div>
  </details>
  <details><summary>Lyrics &amp; accessibility</summary>
    <div class="quick">
      <button type="button" data-act="lyrics">Open lyrics <kbd>Ctrl Shift Y</kbd></button>
    </div>
    <label class="row">Translate lyrics<input type="checkbox" data-k="lyricsTranslate"></label>
    <label class="row">Translation language<select data-k="lyricLang">${Object.entries(LANG_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
    ${slider("lyricsSize", "Lyrics text size", 14, 44)}${slider("lyricsOffset", "Lyrics sync offset (ms)", -5000, 5000, 100)}
    <label class="row">Lyrics align<select data-k="lyricsAlign">${ENUMS.lyricsAlign.map((v) => `<option value="${v}">${v[0].toUpperCase() + v.slice(1)}</option>`).join("")}</select></label>
    <label class="row">Custom font family<input type="text" data-k="customFont" placeholder="e.g. Comic Sans MS" maxlength="60" spellcheck="false" aria-label="Custom font family"></label>
    <label class="row">High contrast<input type="checkbox" data-k="hc"></label>
    <p class="tiny">Lyrics come from lrclib.net; translations from Google Translate. Both need internet.</p>
  </details>
  <details><summary>Custom CSS</summary>
    <textarea data-k="customCss" rows="4" spellcheck="false" placeholder=".selector { color: #fff }"></textarea>
    <p class="tiny">Applied live. Saved with your settings on this computer.</p>
  </details>
  <details><summary>Advanced</summary>
    <div class="quick">
      <button type="button" data-act="report">Layout report</button>
      <button type="button" data-act="copysettings">Copy settings</button>
      <button type="button" data-act="undo">Undo</button>
      <button type="button" data-act="reset">Reset defaults</button>
    </div>
    <textarea class="report-box" hidden readonly rows="5" aria-label="Layout report"></textarea>
  </details>
  <small></small>
</div>
<button class="open" type="button" aria-label="Theme settings" title="Theme settings (Ctrl+Shift+M)">&#127912;</button>`;

  const base = document.createElement("style");
  base.textContent = `
#smod { position: fixed; right: 16px; bottom: 100px; z-index: 99999; font: 14px/1.4 system-ui, sans-serif; color: #fff; -webkit-app-region: no-drag; }
#smod .open { float: right; width: 42px; height: 42px; border-radius: 50%; border: 0; background: #1d1b2bf0; border: 1px solid #ffffff26; box-shadow: 0 4px 16px #0008; cursor: pointer; font-size: 19px; }
#smod .panel { width: 320px; max-height: 72vh; overflow: auto; margin-bottom: 10px; padding: 16px; border-radius: 18px; background: #1d1b2bf5; border: 1px solid #ffffff1a; box-shadow: 0 18px 50px #000c; backdrop-filter: blur(18px); }
#smod .panel[hidden] { display: none; }
#smod .panel header { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
#smod h2 { margin: 0; font-size: 20px; }
#smod .pill { margin-left: auto; padding: 2px 9px; border-radius: 99px; background: #ffffff14; font-size: 11px; font-weight: 700; opacity: .85; }
#smod .x { width: 26px; height: 26px; border: 0; border-radius: 50%; background: #ffffff12; color: #fff; cursor: pointer; }
#smod input, #smod select, #smod textarea { accent-color: #a78bfa; font: inherit; }
#smod label { display: block; margin-bottom: 11px; }
#smod label.row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
#smod input[type=range], #smod input[type=file], #smod textarea { display: block; width: 100%; margin-top: 6px; }
#smod select, #smod textarea, #smod input[type=text] { background: #0006; color: #fff; border: 1px solid #ffffff2b; border-radius: 10px; padding: 6px 8px; }
#smod select { max-width: 150px; }
#smod input[type=text] { width: 140px; max-width: 55%; font: inherit; }
#smod textarea { resize: vertical; font: 12px/1.4 ui-monospace, monospace; }
#smod .tiny { margin: 0 0 8px; font-size: 11px; color: #aaa4c6; }
#smod details { border-top: 1px solid #ffffff14; padding: 10px 0 2px; margin-top: 4px; }
#smod summary { cursor: pointer; font-weight: 700; font-size: 13px; margin-bottom: 10px; user-select: none; }
#smod .quick { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 6px; }
#smod .panel button:not(.x) { background: #ffffff10; border: 1px solid #ffffff26; border-radius: 99px; color: #fff; padding: 5px 12px; cursor: pointer; font-size: 13px; }
#smod .panel button:not(.x):hover { background: #ffffff1e; }
#smod .quick button { display: inline-flex; gap: 6px; align-items: center; }
#smod .panel kbd { padding: 1px 6px; border-radius: 6px; background: #ffffff1c; border: 1px solid #ffffff2b; font: 700 10px ui-monospace, monospace; }
#smod .panel > small { display: block; margin-top: 8px; color: #ffa3a3; font-size: 12px; }`;

  const panel = ui.querySelector(".panel");
  const small = ui.querySelector("small");
  const fileInput = ui.querySelector("[type=file]");
  const reportBox = ui.querySelector(".report-box");
  const panelBadge = ui.querySelector('[data-t="panelbadge"]');
  const note = (msg) => { small.textContent = msg; };
  let saveTimer = 0;

  const css = () => buildThemeCss(view());

  // Re-assigning a stylesheet forces a full restyle, so skip identical CSS.
  let lastThemeCss = null;
  function paintTheme() {
    const next = css();
    if (next !== lastThemeCss) { lastThemeCss = next; theme.textContent = next; }
  }

  function save(immediate = true) {
    paintTheme();
    const commit = () => {
      if (writeJson(KEY, s)) { if (small.textContent.startsWith("Couldn't save")) note(""); }
      else note("Couldn't save. This will reset when Spotify restarts.");
    };
    clearTimeout(saveTimer);
    if (immediate) commit();
    else saveTimer = setTimeout(commit, 150);
  }

  function sync() {
    ui.querySelectorAll("[data-k]").forEach((el) => {
      if (el.type === "checkbox") el.checked = !!s[el.dataset.k];
      else el.value = s[el.dataset.k];
    });
  }

  function remember() { lastSnapshot = JSON.stringify(s); }

  // ---------------------------------------------------------------------------
  // Overlays: toasts, command palette, shortcuts sheet
  // ---------------------------------------------------------------------------
  const layer = (id, parent = document.body) => {
    const el = document.createElement("div"); el.id = id; parent.append(el); return el;
  };
  const toasts = layer("smod-toasts");

  function showWhatsNew() {
    const KEY_NEWS = "smod-news", stamp = JSON.stringify(WHATS_NEW);
    try { if (!WHATS_NEW.length || localStorage.getItem(KEY_NEWS) === stamp) return; } catch (_) { return; }
    const box = layer("smod-news");
    box.innerHTML = `<style>#smod-news { position: fixed; inset: 0; z-index: 100000; display: grid; place-items: center; background: #000a; }
#smod-news > div { width: min(420px, 90vw); max-height: 80vh; overflow: auto; padding: 24px; border-radius: 18px; background: #181721; color: #fff; border: 1px solid #ffffff30; }
#smod-news li { margin: 8px 0; } #smod-news button { margin-top: 12px; padding: 9px 22px; border: 0; border-radius: 99px; background: #fff; color: #000; font-weight: 700; cursor: pointer; }</style>
<div role="dialog" aria-modal="true" aria-label="What\u2019s new"><h2>What\u2019s new</h2><ul></ul><button type="button">Got it</button></div>`;
    for (const line of WHATS_NEW) {
      const li = document.createElement("li"); li.textContent = line; box.querySelector("ul").append(li);
    }
    const ok = box.querySelector("button");
    ok.addEventListener("click", () => {
      try { localStorage.setItem(KEY_NEWS, stamp); } catch (_) {}
      box.remove();
    });
    ok.focus();
  }
  setTimeout(showWhatsNew, 4000); // after the startup screen

  // "Check for updates" in the library panel; the background watcher does the work.
  const updateBtn = document.createElement("button");
  updateBtn.id = "smod-update";
  updateBtn.type = "button";
  updateBtn.textContent = "Check for updates";
  updateBtn.style.cssText = "margin:8px;padding:8px 12px;border:1px solid #ffffff40;border-radius:99px;background:#0006;color:#fff;cursor:pointer;font-size:12px;flex:none";
  updateBtn.addEventListener("click", async () => {
    updateBtn.disabled = true;
    updateBtn.textContent = "Checking\u2026";
    let message;
    try {
      const reply = await (await fetch("http://127.0.0.1:47831/update", { method: "POST" })).json();
      message = reply.error ? "Update check failed" : reply.version ? `Installing ${reply.version}, restarting\u2026` : "You\u2019re up to date";
      if (reply.error) toast(reply.error, { error: true });
    } catch (_) {
      message = "Updater isn\u2019t running";
    }
    updateBtn.textContent = message;
    setTimeout(() => { updateBtn.disabled = false; updateBtn.textContent = "Check for updates"; }, 8000);
  });
  setInterval(() => {
    if (updateBtn.isConnected) return;
    const panel = document.querySelector('[data-testid="root"] nav');
    if (panel) panel.append(updateBtn);
  }, 1000);
  function toast(msg, opts = {}) {
    const el = document.createElement("div");
    el.className = "toast" + (opts.error ? " bad" : "");
    const span = document.createElement("span"); span.textContent = msg; el.append(span);
    if (opts.action) {
      const btn = document.createElement("button"); btn.type = "button"; btn.textContent = opts.label || "Undo";
      btn.addEventListener("click", () => { el.remove(); opts.action(); });
      el.append(btn);
    }
    toasts.append(el);
    while (toasts.children.length > 3) toasts.firstElementChild.remove();
    setTimeout(() => el.remove(), opts.ms || 2800);
  }

  const copyText = (text, ok, fail = "Spotify blocked copying.") => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(ok), () => toast(fail, { error: true }));
    } else toast(fail, { error: true });
  };

  const palette = layer("smod-palette");
  palette.hidden = true;
  palette.innerHTML = `<div class="box" role="dialog" aria-label="Command palette"><input type="text" data-x="palinput" placeholder="Type a command… (mods, looks, tools)" aria-label="Search commands" autocomplete="off"><ul role="listbox"></ul><p class="hint">↑↓ move · Enter run · Esc close</p></div>`;
  const palInput = palette.querySelector("input");
  const palList = palette.querySelector("ul");

  const help = layer("smod-help");
  help.hidden = true;
  help.innerHTML = `<div class="box" role="dialog" aria-label="Keyboard shortcuts"><h2>Keyboard &amp; shortcuts</h2><ul class="keys">
<li><span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>M</kbd></span><span>Theme settings panel</span></li>
<li><span><kbd>Ctrl</kbd> <kbd>K</kbd></span><span>Command palette</span></li>
<li><span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>F</kbd> or <kbd>Z</kbd></span><span>Zen mode</span></li>
<li><span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>B</kbd></span><span>Boss mode (hide the theme instantly)</span></li>
<li><span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>L</kbd></span><span>Cycle to the next look</span></li>
<li><span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>S</kbd></span><span>Save the current song</span></li>
<li><span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>H</kbd></span><span>Open the Mods page</span></li>
<li><span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Y</kbd></span><span>Lyrics (and full-screen lyrics)</span></li>
<li><span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Space</kbd></span><span>Play or pause</span></li>
<li><span><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>&larr;</kbd> / <kbd>&rarr;</kbd></span><span>Previous / next track</span></li>
<li><span><kbd>?</kbd></span><span>This shortcut sheet</span></li>
<li><span><kbd>Esc</kbd></span><span>Close anything that's open</span></li>
</ul><p class="hint">Tip: <b>Ctrl K</b> toggles any mod, applies a look, or runs a tool without leaving the keyboard.</p><button type="button" class="x" data-act="closehelp" aria-label="Close">&#10005;</button></div>`;
  help.addEventListener("click", (e) => { if (e.target === help || e.target.dataset.act === "closehelp") help.hidden = true; });

  const overlayStyle = document.createElement("style");
  overlayStyle.textContent = `
#smod-toasts { position: fixed; left: 50%; bottom: 104px; transform: translateX(-50%); z-index: 100001; display: flex; flex-direction: column; gap: 8px; align-items: center; pointer-events: none; -webkit-app-region: no-drag; max-width: 90vw; }
#smod-toasts .toast { pointer-events: auto; display: flex; gap: 12px; align-items: center; padding: 10px 16px; border-radius: 99px; background: #1d1b2bf5; border: 1px solid #ffffff26; color: #fff; font: 600 13px system-ui, sans-serif; box-shadow: 0 14px 36px #000c; animation: smod-toast .28s cubic-bezier(.2,1.4,.4,1); }
#smod-toasts .toast.bad { border-color: #ff8f8f66; color: #ffd6d6; }
#smod-toasts .toast button { background: #ffffff18; border: 0; color: #fff; border-radius: 99px; padding: 3px 10px; font: 700 12px system-ui, sans-serif; cursor: pointer; }
@keyframes smod-toast { from { opacity: 0; transform: translateY(14px) scale(.95); } }
#smod-palette, #smod-help { position: fixed; inset: 0; z-index: 100002; display: grid; place-items: start center; padding: 12vh 20px 20px; background: #05040acc; backdrop-filter: blur(10px); -webkit-app-region: no-drag; animation: smod-fade .18s; }
#smod-palette[hidden], #smod-help[hidden] { display: none; }
#smod-palette .box { width: min(620px, 100%); max-height: 70vh; display: flex; flex-direction: column; background: #171523; border: 1px solid #ffffff26; border-radius: 20px; box-shadow: 0 30px 80px #000d; overflow: hidden; }
#smod-palette input { width: 100%; padding: 18px 20px; border: 0; border-bottom: 1px solid #ffffff17; background: none; color: #fff; font: 600 17px system-ui, sans-serif; outline: 0; }
#smod-palette ul { margin: 0; padding: 8px; list-style: none; overflow: auto; }
#smod-palette li { display: flex; flex-direction: column; gap: 2px; padding: 10px 14px; border-radius: 12px; cursor: pointer; }
#smod-palette li b { font-size: 14px; font-weight: 600; }
#smod-palette li small { opacity: .6; font-size: 12px; }
#smod-palette li.is-on, #smod-palette li:hover { background: #ffffff1a; }
#smod-palette li.empty { opacity: .6; cursor: default; }
#smod-palette .hint, #smod-help .hint { margin: 0; padding: 10px 16px; font-size: 12px; color: #aaa4c6; border-top: 1px solid #ffffff14; }
#smod-help .box { position: relative; width: min(520px, 100%); max-height: 74vh; overflow: auto; padding: 24px; background: #171523; border: 1px solid #ffffff26; border-radius: 22px; box-shadow: 0 30px 80px #000d; }
#smod-help h2 { margin: 0 0 14px; font-size: 22px; }
#smod-help ul { margin: 0 0 14px; padding: 0; list-style: none; display: grid; gap: 10px; }
#smod-help li { display: flex; justify-content: space-between; gap: 16px; align-items: center; font-size: 14px; color: #d9d5ee; }
#smod-help kbd, #smod-palette kbd { padding: 2px 7px; border-radius: 6px; background: #ffffff1c; border: 1px solid #ffffff2b; font: 700 11px ui-monospace, monospace; color: #fff; white-space: nowrap; }
#smod-help .x { position: absolute; top: 14px; right: 14px; width: 30px; height: 30px; border: 0; border-radius: 50%; background: #ffffff14; color: #fff; cursor: pointer; }
#smod-confetti { position: fixed; inset: 0; pointer-events: none; z-index: 100000; overflow: hidden; }
#smod-confetti i { position: absolute; border-radius: 2px; }
@keyframes smod-fade { from { opacity: 0; } }
#smod-lyrics { position: fixed; inset: 0; z-index: 100003; display: grid; place-items: center; padding: 6vh 16px; background: #05040ad9; backdrop-filter: blur(14px); -webkit-app-region: no-drag; animation: smod-fade .18s; }
#smod-lyrics[hidden] { display: none !important; }
#smod-lyrics .box { width: min(780px, 100%); height: min(80vh, 780px); display: flex; flex-direction: column; background: #14121fee; border: 1px solid #ffffff26; border-radius: 22px; box-shadow: 0 30px 90px #000e; overflow: hidden; }
#smod-lyrics header { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; padding: 14px 18px; border-bottom: 1px solid #ffffff17; }
#smod-lyrics .meta { min-width: 0; display: flex; flex-direction: column; }
#smod-lyrics .meta b { font: 700 15px system-ui, sans-serif; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 46vw; }
#smod-lyrics .meta span { font-size: 12px; color: #aaa4c6; }
#smod-lyrics .ctl { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
#smod-lyrics .ctl button, #smod-lyrics .ctl select { background: #ffffff10; border: 1px solid #ffffff26; color: #fff; border-radius: 99px; padding: 5px 10px; font: 600 12px system-ui, sans-serif; cursor: pointer; }
#smod-lyrics .ctl button:hover { background: #ffffff1e; }
#smod-lyrics .ctl button[aria-pressed="true"] { background: var(--la, #a78bfa); color: #0b0a10; border-color: transparent; }
#smod-lyrics .ctl .x { width: 28px; height: 28px; padding: 0; }
#smod-lyrics .off { font-size: 11px; color: #ffd28a; font-variant-numeric: tabular-nums; }
#smod-lyrics .lines { flex: 1; overflow-y: auto; padding: 20px 28px 42vh; font: 700 24px/1.45 system-ui, sans-serif; color: #8f8aa8; scrollbar-width: thin; }
#smod-lyrics .lines .ln { margin: 0 0 12px; padding: 5px 12px; border-radius: 12px; transition: color .25s, opacity .25s; }
#smod-lyrics .lines .ln.past { opacity: .55; }
#smod-lyrics .lines .ln.on { color: #fff; text-shadow: 0 0 26px var(--la, #a78bfa); opacity: 1; }
#smod-lyrics .lines.plain .ln { color: #d9d5ee; }
#smod-lyrics .ln .tr { display: block; margin-top: 4px; font-size: .62em; font-weight: 500; color: #b9b3d8; opacity: .85; }
#smod-lyrics .ln.on .tr { color: #e7e2ff; opacity: .95; }
#smod-lyrics .hint { margin: 0; padding: 10px 18px 12px; font-size: 12px; color: #aaa4c6; border-top: 1px solid #ffffff14; min-height: 38px; }
#smod-lyrics.full { padding: 0; background: #07060be6; backdrop-filter: blur(34px); }
#smod-lyrics.full .box { width: 100%; height: 100%; max-height: none; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
#smod-lyrics.full header { position: absolute; top: 0; left: 0; right: 0; z-index: 2; border: 0; background: linear-gradient(#07060bcc, transparent); }
#smod-lyrics.full .lines { padding: 18vh 10vw 55vh; }
#smod-lyrics.full .hint { position: absolute; bottom: 0; left: 0; right: 0; border: 0; background: linear-gradient(transparent, #07060bcc); }
@media (prefers-reduced-motion: reduce) { #smod-lyrics { animation: none; } }`;

  // ---------------------------------------------------------------------------
  // Effects layer: backdrop, glow, visualizer, Zen mode
  // ---------------------------------------------------------------------------
  const NP = '[data-testid="now-playing-bar"]';
  const q = (selector) => document.querySelector(selector);
  const back = layer("smod-back"), glow = layer("smod-glow"), eq = layer("smod-eq"), zen = layer("smod-zen");
  eq.innerHTML = Array.from({ length: 48 }, (_, i) => `<i style="--d:${((i * 37) % 11) / 10}s;--h:${30 + ((i * 53) % 70)}%"></i>`).join("");
  const eqBars = eq.querySelectorAll("i");
  zen.hidden = true;
  zen.innerHTML = `<div class="bg"></div><button type="button" data-z="close" aria-label="Close Zen mode">&#10005;</button>
<div class="art"></div><h1></h1><p></p><nav><button type="button" data-z="skip-back" aria-label="Previous">&#9198;</button><button type="button" data-z="playpause" aria-label="Play or pause">&#9199;</button><button type="button" data-z="skip-forward" aria-label="Next">&#9197;</button></nav>`;
  const zenBg = zen.querySelector(".bg"), zenArt = zen.querySelector(".art");
  const zenTitle = zen.querySelector("h1"), zenArtist = zen.querySelector("p");

  const fxStyle = document.createElement("style");
  fxStyle.textContent = `
#smod-back { position: fixed; inset: -80px; z-index: -1; background: center / cover; filter: blur(70px) saturate(1.8) brightness(.75); transition: background-image 1.2s; pointer-events: none; }
#smod-glow { position: fixed; left: -200px; top: -200px; width: 400px; height: 400px; border-radius: 50%; pointer-events: none; z-index: 99990; mix-blend-mode: screen; }
#smod-eq { position: fixed; left: 10%; right: 10%; bottom: 0; height: 26px; display: flex; gap: 4px; align-items: flex-end; pointer-events: none; z-index: 99991; opacity: 0; transition: opacity .5s; }
#smod-eq i { flex: 1; height: var(--h); border-radius: 4px 4px 0 0; transform-origin: bottom; transform: scaleY(.1); }
#smod-eq.on { opacity: .55; }
#smod-eq[data-style="mirror"] { align-items: center; }
#smod-eq[data-style="mirror"] i { transform-origin: center; border-radius: 99px; }
#smod-eq[data-style="wave"] { gap: 2px; }
#smod-eq[data-style="wave"] i { border-radius: 99px; animation-direction: alternate-reverse; }
#smod-eq[data-style="off"] { display: none; }
#smod-zen { position: fixed; inset: 0; z-index: 99999; display: grid; place-content: center; justify-items: center; gap: 18px; background: #07070b; color: #fff; overflow: hidden; text-align: center; -webkit-app-region: no-drag; }
#smod-zen[hidden] { display: none; }
#smod-zen .bg { position: absolute; inset: -80px; background: center / cover; filter: blur(60px) brightness(.45) saturate(1.6); }
#smod-zen > :not(.bg, button) { position: relative; }
#smod-zen .art { width: min(46vh, 70vw); aspect-ratio: 1; border-radius: 50%; background: #222 center / cover; box-shadow: 0 30px 90px #000c, 0 0 0 14px #0006; }
#smod-zen h1 { margin: 14px 0 0; font-size: clamp(28px, 5vw, 56px); letter-spacing: -.04em; max-width: 90vw; }
#smod-zen p { margin: 0; opacity: .7; font-size: 18px; }
#smod-zen nav { display: flex; gap: 22px; background: none; }
#smod-zen button { width: 60px; height: 60px; border-radius: 50%; border: 1px solid #fff3; background: #ffffff14; color: #fff; font-size: 22px; cursor: pointer; }
#smod-zen > button { position: absolute; top: 40px; right: 30px; }
#smod-zen.in { animation: smod-zoom .6s cubic-bezier(.2,.9,.25,1); }
@media (prefers-reduced-motion: no-preference) {
  #smod-back { animation: smod-drift 24s ease-in-out infinite alternate; }
  #smod-eq.on i { animation: smod-bounce .55s var(--d) infinite alternate ease-in-out; }
  #smod-zen.playing .art { animation: smod-turn 14s linear infinite; }
}
@keyframes smod-drift { to { transform: scale(1.25) rotate(8deg); } }
@keyframes smod-bounce { to { transform: scaleY(1); } }
@keyframes smod-turn { to { rotate: 360deg; } }
@keyframes smod-zoom { from { opacity: 0; transform: scale(1.12); } }`;
  document.head.append(fxStyle);

  function coverUrl() {
    const box = q(`${NP} [data-testid="cover-art-button"]`) || q(`${NP} [data-testid="cover-art-container"]`);
    if (!box) return "";
    const img = box.querySelector("img");
    if (img) return img.currentSrc || img.src;
    for (const el of box.querySelectorAll("*")) {
      const m = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^)]+))\s*\)/.exec(getComputedStyle(el).backgroundImage);
      const found = m && (m[1] || m[2] || m[3] || "").trim();
      if (found) return found;
    }
    return "";
  }

  function sampleAccent() {
    const img = q(`${NP} [data-testid="cover-art-button"] img`) || q(`${NP} img`);
    if (!img || !img.complete || !img.naturalWidth) return false;
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 24;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return true;
      ctx.drawImage(img, 0, 0, 24, 24);
      const pal = pickPaletteFromPixels(ctx.getImageData(0, 0, 24, 24).data);
      if (pal.accent && (pal.accent !== autoAccent || pal.accent2 !== autoAccent2)) {
        autoAccent = pal.accent; autoAccent2 = pal.accent2 || pal.accent; refreshTheme();
      }
    } catch (_) { /* cross-origin tainted canvas: keep the manual accent */ }
    return true;
  }

  // "Playing" means the clock in the player moved recently (works in any language).
  let lastPos = "", movedAt = 0, song = "";
  let lastBack = null, lastZenImage = null, lastAccent = "", lastGlow = "", lastEq = null, lastCover = "";

  function tick() {
    if (!booted || document.hidden) return;
    const v = view();
    const pos = q('[data-testid="playback-position"]')?.textContent || "";
    if (pos !== lastPos) { if (lastPos) movedAt = Date.now(); lastPos = pos; }
    const playing = Date.now() - movedAt < 1800;
    const url = coverUrl(), image = url ? `url("${url.replace(/"/g, "%22")}")` : "";
    if (v.reactive && url && url !== lastCover && sampleAccent()) lastCover = url;

    const backImage = v.on && v.art && !v.wall ? image : "";
    if (backImage !== lastBack) { lastBack = backImage; back.style.backgroundImage = backImage; }
    if (image !== lastZenImage) {
      lastZenImage = image;
      zenBg.style.backgroundImage = image;
      zenArt.style.backgroundImage = image;
    }
    if (v.accent !== lastAccent) {
      lastAccent = v.accent;
      for (const bar of eqBars) bar.style.background = v.accent;
    }
    const wantEq = v.on && v.fx && v.visStyle !== "off" && playing;
    if (wantEq !== lastEq) { lastEq = wantEq; eq.classList.toggle("on", wantEq); }
    const glowBg = v.on && v.fx && v.glow ? `radial-gradient(circle, ${v.accent}26, transparent 65%)` : "none";
    if (glowBg !== lastGlow) { lastGlow = glowBg; glow.style.background = glowBg; }
    zen.classList.toggle("playing", playing);

    const [title = "Nothing playing", artist = ""] = (q(`${NP} [data-testid="now-playing-widget-v2"]`)?.innerText || "").split("\n").filter(Boolean);
    if (!zen.hidden) { zenTitle.textContent = title; zenArtist.textContent = artist; }
    if (!mini.hidden) {
      mini.classList.toggle("playing", playing);
      if (miniDisc.style.backgroundImage !== image) miniDisc.style.backgroundImage = image;
      if (miniTitle.textContent !== title) miniTitle.textContent = title;
    }
    if (lyr.open && (title === "Nothing playing" ? "" : title) !== lyr.track) ensureLyrics();
    if (title !== song && song) {
      if (moving() && v.fx) q(NP)?.animate([{ filter: "brightness(2.2)", scale: 1.025 }, { filter: "brightness(1)", scale: 1 }], { duration: 800, easing: ease });
      if (v.on && v.confetti) confetti();
    }
    song = title;
  }

  function toggleZen() {
    zen.hidden = !zen.hidden;
    zen.classList.toggle("in", !zen.hidden && moving());
    panel.hidden = true;
    tick();
  }
  zen.addEventListener("click", (e) => {
    const action = e.target.dataset.z;
    if (action === "close") toggleZen();
    else if (action) q(`[data-testid="control-button-${action}"]`)?.click();
  });
  ui.querySelector('[data-act="zen"]').addEventListener("click", toggleZen);

  // ---------------------------------------------------------------------------
  // Motion helpers: tilt, glow, parallax, trail, confetti
  // ---------------------------------------------------------------------------
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const moving = () => { const v = view(); return v.on && v.anim && !still.matches; };
  const ease = "cubic-bezier(.2,.9,.25,1)";
  const CARDS = '[data-testid="card-click-handler"], [data-testid="component-shelf"], [data-testid="entity-header"], [data-testid="action-bar"], [data-testid="recommended-track"], nav [role="row"]';
  let page = location.pathname;
  new MutationObserver((changes) => {
    if (!moving()) return;
    if (location.pathname !== page) {
      page = location.pathname;
      document.querySelector(".main-view-container main")?.animate(
        [{ opacity: 0, transform: "translateY(24px) scale(.985)", filter: "blur(8px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }],
        { duration: 550 * 100 / s.speed, easing: ease });
    }
    let n = 0;
    for (const change of changes) for (const node of change.addedNodes) {
      if (n >= 40) break;
      if (node.nodeType !== 1 || !node.isConnected) continue;
      const found = node.matches(CARDS) ? [node] : node.querySelectorAll(CARDS);
      for (const el of found) {
        if (!el.isConnected || n >= 40) break;
        el.animate(
          [{ opacity: 0, transform: "translateY(28px) scale(.95)" }, { opacity: 1, transform: "none" }],
          { duration: 600 * 100 / s.speed, delay: Math.min(n++, 14) * 45, easing: ease, fill: "backwards" });
      }
    }
  }).observe(document.body, { childList: true, subtree: true });

  document.addEventListener("pointerdown", (e) => {
    if (!moving() || !e.target.closest?.("button")) return;
    const dot = document.createElement("div");
    dot.style.cssText = `position:fixed;left:${e.clientX - 20}px;top:${e.clientY - 20}px;width:40px;height:40px;border-radius:50%;border:2px solid ${view().accent};pointer-events:none;z-index:99998`;
    document.body.append(dot);
    dot.animate([{ transform: "scale(.2)", opacity: 1 }, { transform: "scale(2)", opacity: 0 }], { duration: 500 * 100 / s.speed, easing: ease })
      .finished.then(() => dot.remove(), () => dot.remove());
  }, true);

  function confetti() {
    if (!moving()) return;
    const v = view();
    const host = document.createElement("div"); host.id = "smod-confetti";
    document.body.append(host);
    const colors = [v.accent, v.accent2, "#ffffff"];
    for (let i = 0; i < 28; i++) {
      const p = document.createElement("i");
      const angle = Math.random() * Math.PI * 2, dist = 90 + Math.random() * 260;
      p.style.cssText = `left:50%;top:42%;background:${colors[i % colors.length]};width:${5 + Math.random() * 6}px;height:${8 + Math.random() * 8}px;rotate:${Math.random() * 360}deg`;
      host.append(p);
      p.animate([
        { transform: "translate(-50%, -50%) scale(.4)", opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(angle) * dist}px), calc(-50% + ${Math.sin(angle) * dist + 140}px)) rotate(${Math.random() * 540}deg) scale(1)`, opacity: 0 },
      ], { duration: 1200 + Math.random() * 600, easing: "cubic-bezier(.2,.8,.3,1)", fill: "forwards" });
    }
    setTimeout(() => host.remove(), 2000);
  }

  let tilted = null, lastTrail = 0;
  let pointerEvent = null;
  function onPointerFrame() {
    const e = pointerEvent;
    pointerEvent = null;
    const v = view();
    glow.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    if (moving() && v.parallax && v.wall) {
      const nx = e.clientX / Math.max(1, innerWidth) - 0.5, ny = e.clientY / Math.max(1, innerHeight) - 0.5;
      document.body.style.backgroundPosition = `${50 + nx * 6}% ${50 + ny * 6}%`;
    }
    if (moving() && v.trail && Date.now() - lastTrail > 45) {
      lastTrail = Date.now();
      const dot = document.createElement("i");
      dot.style.cssText = `position:fixed;left:${e.clientX + (Math.random() * 10 - 5)}px;top:${e.clientY + (Math.random() * 10 - 5)}px;width:${3 + Math.random() * 5}px;height:${3 + Math.random() * 5}px;border-radius:50%;background:${v.accent};pointer-events:none;z-index:99995`;
      document.body.append(dot);
      dot.animate([{ transform: "scale(1)", opacity: .9 }, { transform: "translateY(14px) scale(0)", opacity: 0 }], { duration: 650, easing: "ease-out" })
        .finished.then(() => dot.remove(), () => dot.remove());
    }
    const el = moving() && v.fx ? e.target.closest?.('[data-testid="playlist-image"], [role="group"]:has([data-testid="card-click-handler"])') : null;
    if (tilted && tilted !== el) tilted.style.transform = "";
    tilted = el;
    if (!el) return;
    const b = el.getBoundingClientRect();
    const x = (e.clientX - b.left) / Math.max(1, b.width) - 0.5, y = (e.clientY - b.top) / Math.max(1, b.height) - 0.5;
    el.style.transform = `perspective(600px) rotateX(${-y * 18}deg) rotateY(${x * 18}deg) scale(1.06)`;
  }
  document.addEventListener("pointermove", (e) => {
    if (!booted) return;
    if (!pointerEvent) requestAnimationFrame(onPointerFrame);
    pointerEvent = e;
  }, { passive: true });

  // ---------------------------------------------------------------------------
  // Mods page
  // ---------------------------------------------------------------------------
  const readStats = () => { const v = readJson(STATS, {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
  const page_ = layer("smod-mods"), snow = layer("smod-snow");
  const mini = layer("smod-mini");
  mini.hidden = true;
  mini.innerHTML = `<style>#smod-mini { position: fixed; top: 64px; right: 16px; z-index: 99980; display: flex; align-items: center; gap: 10px; padding: 8px 14px 8px 8px; border-radius: 99px; background: #15141df2; color: #fff; box-shadow: 0 8px 24px #000a; }
#smod-mini[hidden] { display: none; }
#smod-mini .disc { width: 56px; height: 56px; border-radius: 50%; background: #222 center / cover; border: 3px solid #000; animation: smod-mini 4s linear infinite paused; display: grid; place-items: center; }
#smod-mini .disc::after { content: ""; width: 10px; height: 10px; border-radius: 50%; background: #000; }
#smod-mini.playing .disc { animation-play-state: running; }
#smod-mini b { display: block; max-width: 150px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 12px; }
#smod-mini button { background: none; border: 0; color: inherit; cursor: pointer; font-size: 16px; }
@keyframes smod-mini { to { rotate: 360deg; } }</style>
<div class="disc"></div><div><b></b><button type="button" data-c="skip-back" aria-label="Previous">&#9198;</button><button type="button" data-c="playpause" aria-label="Play or pause">&#9199;</button><button type="button" data-c="skip-forward" aria-label="Next">&#9197;</button></div>`;
  const miniDisc = mini.querySelector(".disc"), miniTitle = mini.querySelector("b");
  mini.addEventListener("click", (e) => {
    const c = e.target.dataset?.c;
    if (c) q(`[data-testid="control-button-${c}"]`)?.click();
  });
  page_.hidden = true;
  page_.innerHTML = `<div class="wrap">
<header>
  <div class="brand"><h1>Mods</h1><span class="pill" data-t="badge"></span></div>
  <div class="head-tools">
    <button type="button" data-m="palette">Commands <kbd>Ctrl K</kbd></button>
    <button type="button" data-m="shortcuts">Shortcuts <kbd>?</kbd></button>
    <button type="button" class="x" data-m="close" aria-label="Close">&#10005;</button>
  </div>
</header>
<nav class="tabs" role="tablist" aria-label="Sections">
  <button type="button" class="tab is-on" data-tab="mods" role="tab">Mods</button>
  <button type="button" class="tab" data-tab="looks" role="tab">Looks</button>
  <button type="button" class="tab" data-tab="tools" role="tab">Tools</button>
  <button type="button" class="tab" data-tab="stats" role="tab">Stats</button>
  <button type="button" class="tab" data-tab="friends" role="tab">Friends</button>
</nav>
<p class="note" role="status"></p>
<section class="pane" data-pane="mods">
  <label class="search-wrap"><span aria-hidden="true">&#128269;</span><input type="search" data-x="modsearch" placeholder="Search mods and features…" aria-label="Search mods"></label>
  <div class="grid">${MODS.map(([k, name, text], i) => `<label style="--i:${i}"><span><b>${name}</b><small>${text}</small></span><input type="checkbox" data-mod="${k}"></label>`).join("")}</div>
  <p class="empty" data-x="noresults" hidden>No features match that search.</p>
</section>
<section class="pane" data-pane="looks" hidden>
  <div class="look-grid">${Object.entries(LOOKS).map(([n, l], i) => `<button type="button" class="look-card" data-look="${n}" style="--i:${i};--a:${l.accent};--b:${l.accent2}"><span class="swatch" aria-hidden="true"></span><b>${n}</b><small>${l.art ? "Album art" : "Solid"} &middot; ${l.radius}px radius</small></button>`).join("")}</div>
  <div class="tools"><button type="button" data-x="random">Surprise me</button></div>
</section>
<section class="pane" data-pane="tools" hidden>
  <div class="cards">
    <div class="card"><h3>Zen mode</h3><p>Big art, big title, zero clutter.</p><button type="button" data-x="zen">Open Zen</button></div>
    <div class="card"><h3>Sleep timer</h3><p data-x="sleeptext">Off</p><div class="tools"><select data-x="sleepsel" aria-label="Sleep after"><option value="15">15 min</option><option value="30" selected>30 min</option><option value="45">45 min</option><option value="60">1 hour</option><option value="90">1.5 hours</option></select><input type="number" data-x="sleepcustom" min="1" max="600" placeholder="custom" aria-label="Custom minutes"><button type="button" data-x="sleepstart">Start</button><button type="button" data-x="sleepcancel">Cancel</button></div></div>
    <div class="card"><h3>Copy song</h3><p>Grab what's playing in your format.</p><div class="tools"><select data-x="songformat" aria-label="Copy format">${ENUMS.songFormat.map((f) => `<option value="${f}">${FORMAT_NAMES[f]}</option>`).join("")}</select><button type="button" data-x="copy">Copy</button></div></div>
    <div class="card"><h3>Playback</h3><p>Quick buttons for Spotify's own player controls.</p><div class="tools"><button type="button" data-x="pp">Play / Pause</button><button type="button" data-x="prev">Previous</button><button type="button" data-x="next">Next</button><button type="button" data-x="shuffle">Shuffle</button><button type="button" data-x="repeat">Repeat</button></div></div>
    <div class="card"><h3>Lyrics</h3><p>Synced lyrics from LRCLIB, with translation and a full-screen mode. <kbd>Ctrl Shift Y</kbd></p><div class="tools"><button type="button" data-x="lyrics">Open lyrics</button><button type="button" data-x="lyricsfull">Full screen</button></div></div>
    <div class="card"><h3>Hidden songs</h3><p>Hide any song so it is skipped automatically from now on.</p><div class="tools"><button type="button" data-x="hide">Hide current song</button></div><ul class="mini" data-x="hiddenlist"></ul></div>
    <div class="card"><h3>Saved songs</h3><p>Keep a local list of favorites.</p><div class="tools"><button type="button" data-x="save">Save current</button><button type="button" data-x="savedcopy">Copy list</button><button type="button" data-x="savedclear">Clear</button><select data-x="savedsort" aria-label="Sort saved songs"><option value="recent">Newest first</option><option value="title">Title A–Z</option><option value="artist">Artist A–Z</option></select></div><ul class="mini" data-x="savedlist"></ul></div>
    <div class="card"><h3>Preview skipper</h3><p>Skip every track after <b data-x="previewlabel">off</b>. Great for skimming new albums.</p><input type="range" data-x="preview" min="0" max="60" step="5" aria-label="Preview seconds"></div>
    <div class="card"><h3>Daily goal</h3><p data-x="goaltarget">Off</p><p>Get a nudge when you reach your listening target for the day.</p><input type="range" data-x="goal" min="0" max="480" step="15" aria-label="Daily listening goal in minutes"></div>
    <div class="card wide"><h3>Auto-skip</h3><p>One song title or artist name per line. Matches are skipped. For artists, use the full artist line shown in the player.</p><textarea data-x="skips" rows="3" aria-label="Songs and artists to skip"></textarea><div class="tools"><button type="button" data-x="block">Skip this song from now on</button><button type="button" data-x="stop">Stop after this song</button></div></div>
    <div class="card wide"><h3>Recent history</h3><p>Every track that played on this computer, newest first. Saved locally only.</p><div class="tools"><button type="button" data-x="histcopy">Copy history</button><button type="button" data-x="histclear">Clear history</button></div><ul class="mini" data-x="histlist"></ul></div>
    <div class="card wide"><h3>Backup &amp; data</h3><p><b>Copy settings</b> saves your look and options. <b>Export everything</b> adds saved songs, hidden songs, history, stats and listening minutes in one JSON backup (wallpaper isn't included). Song lists use one <b>Title — Artist</b> per line in the box below.</p><div class="tools"><button type="button" data-x="export">Copy settings</button><button type="button" data-x="exportall">Export everything</button><button type="button" data-x="import">Apply pasted backup</button><button type="button" data-x="songsout">Export songs</button><button type="button" data-x="songsin">Import songs</button><button type="button" data-x="undo">Undo</button><button type="button" data-x="wipe">Clear local data</button></div><textarea data-x="backup" rows="3" aria-label="Backup or song list"></textarea></div>
  </div>
</section>
<section class="pane" data-pane="friends" hidden></section>
<section class="pane" data-pane="stats" hidden>
  <div class="stats-grid">
    <div class="stat"><b data-x="statmin">0</b><span>minutes today</span></div>
    <div class="stat"><b data-x="statplays">0</b><span>plays counted</span></div>
    <div class="stat"><b data-x="statartists">0</b><span>artists heard</span></div>
    <div class="stat"><b data-x="statdays">0</b><span>days tracked</span></div>
  </div>
  <div class="card wide goal"><div class="goal-top"><h3>Daily goal</h3><b data-x="statgoal">Off</b></div><div class="goal-track" data-x="statgoaltrack" role="progressbar" aria-label="Daily goal progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i data-x="statgoalbar"></i></div><p data-x="statgoalsub"></p></div>
  <div class="card wide"><h3>Last 7 days</h3><div class="chart" data-x="chart"></div></div>
  <div class="cols">
    <div class="card"><h3>Top songs</h3><ol class="mini" data-x="topsongs"></ol></div>
    <div class="card"><h3>Top artists</h3><ol class="mini" data-x="topartists"></ol></div>
  </div>
  <div class="tools"><button type="button" data-x="statsreset">Reset listening stats</button></div>
</section>
</div>`;
  snow.innerHTML = Array.from({ length: 50 }, (_, i) => `<i style="left:${(i * 41) % 100}%;--t:${7 + (i % 9)}s;--w:${2 + (i % 4)}px;animation-delay:-${(i * 13) % 11}s"></i>`).join("");

  const open_ = document.createElement("button");
  open_.id = "smod-nav"; open_.type = "button"; open_.textContent = "Mods";
  const clock = document.createElement("span"); clock.id = "smod-clock";

  const modStyle = document.createElement("style"), pageStyle = document.createElement("style");
  pageStyle.textContent = `
#smod-nav { flex: none; margin-left: 8px; height: 46px; padding: 0 22px; border: 0; border-radius: 99px; color: #0b0a10; font: 700 14px system-ui, sans-serif; cursor: pointer; -webkit-app-region: no-drag; }
#smod-clock { margin-left: 12px; align-self: center; font-weight: 600; font-variant-numeric: tabular-nums; }
#smod-mods { --smod-a: #a78bfa; position: fixed; inset: 0; z-index: 99998; overflow: auto; padding: 36px 24px 90px; background: radial-gradient(ellipse at 50% -10%, #a78bfa22, transparent 55%), #09080ef7; color: #fff; -webkit-app-region: no-drag; animation: smod-zoom .4s cubic-bezier(.2,.9,.25,1); }
#smod-mods[hidden], #smod-mods [hidden] { display: none !important; }
#smod-mods .wrap { max-width: 1020px; margin: auto; }
#smod-mods header { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 18px; flex-wrap: wrap; }
#smod-mods .brand { display: flex; align-items: center; gap: 14px; }
#smod-mods h1 { font-size: clamp(40px, 6vw, 64px); letter-spacing: -.05em; margin: 0; }
#smod-mods .pill { padding: 4px 11px; border-radius: 99px; background: #ffffff14; border: 1px solid #ffffff1c; font-size: 12px; font-weight: 700; color: #d9d5ee; }
#smod-mods .head-tools { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: flex-end; }
#smod-mods .head-tools button, #smod-mods button, #smod-mods select { background: #1d1b28; color: #fff; border: 1px solid #ffffff2e; border-radius: 99px; padding: 8px 15px; cursor: pointer; font: inherit; font-size: 13px; }
#smod-mods button:hover { background: #2a2740; }
#smod-mods .head-tools button { display: inline-flex; gap: 7px; align-items: center; }
#smod-mods .x { width: 36px; height: 36px; padding: 0 !important; border-radius: 50% !important; }
#smod-mods kbd { padding: 1px 6px; border-radius: 6px; background: #ffffff1c; border: 1px solid #ffffff2b; font: 700 10px ui-monospace, monospace; color: #d9d5ee; }
#smod-mods .tabs { display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; }
#smod-mods .tab { background: #ffffff0d !important; border: 1px solid #ffffff14 !important; color: #cfcbe6 !important; padding: 9px 20px !important; font-weight: 700 !important; }
#smod-mods .tab.is-on { background: var(--smod-a) !important; color: #0b0a10 !important; border-color: transparent !important; }
#smod-mods .search-wrap { display: flex; align-items: center; gap: 8px; max-width: 440px; margin-bottom: 14px; padding: 0 14px; border-radius: 99px; background: #ffffff0d; border: 1px solid #ffffff1c; }
#smod-mods .search-wrap input { flex: 1; background: none; border: 0; outline: 0; color: #fff; padding: 11px 0; font: inherit; }
#smod-mods .search-wrap:focus-within { border-color: var(--smod-a); box-shadow: 0 0 0 3px #ffffff14; }
#smod-mods .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
#smod-mods .grid label { display: flex; gap: 14px; align-items: center; justify-content: space-between; padding: 16px 18px; border-radius: 16px; background: #ffffff0d; border: 1px solid #ffffff14; cursor: pointer; transition: background .2s, border-color .2s, transform .2s; }
#smod-mods .grid label:hover { background: #ffffff16; border-color: #ffffff2e; transform: translateY(-2px); }
#smod-mods b { font-weight: 650; }
#smod-mods small { display: block; opacity: .65; margin-top: 3px; font-size: 12px; line-height: 1.35; }
#smod-mods input { accent-color: var(--smod-a); }
#smod-mods .grid input { width: 20px; height: 20px; flex: none; }
#smod-mods .look-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; margin-bottom: 14px; }
#smod-mods .look-card { display: grid; grid-template-columns: 46px 1fr; gap: 4px 12px; align-items: center; text-align: left; padding: 12px 14px !important; border-radius: 18px !important; background: #ffffff0d !important; border: 1px solid #ffffff14 !important; transition: transform .2s, border-color .2s; }
#smod-mods .look-card:hover { transform: translateY(-3px); border-color: #ffffff40 !important; }
#smod-mods .look-card.is-on { border-color: var(--a) !important; box-shadow: 0 0 0 2px #ffffff14, 0 8px 26px #0008; }
#smod-mods .look-card .swatch { grid-row: span 2; width: 46px; height: 46px; border-radius: 14px; background: linear-gradient(135deg, var(--a), var(--b)); box-shadow: 0 6px 16px #0007; }
#smod-mods .look-card b { font-size: 15px; }
#smod-mods .look-card small { margin: 0; }
#smod-mods .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 12px; margin-bottom: 16px; }
#smod-mods .card { padding: 16px 18px; border-radius: 18px; background: #ffffff0d; border: 1px solid #ffffff14; }
#smod-mods .card.wide { grid-column: 1 / -1; }
#smod-mods .card h3 { margin: 0 0 6px; font-size: 15px; }
#smod-mods .card p { margin: 0 0 10px; color: #c9c4e0; font-size: 13px; }
#smod-mods .tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
#smod-mods input[type=number] { width: 92px; padding: 7px 11px; border-radius: 99px; background: #0006; color: #fff; border: 1px solid #ffffff2b; font: inherit; }
#smod-mods input[type=range] { width: 100%; accent-color: var(--smod-a); }
#smod-mods textarea { width: 100%; margin: 0 0 10px; padding: 10px 12px; border-radius: 12px; background: #0006; color: #fff; border: 1px solid #ffffff2b; font: inherit; resize: vertical; }
#smod-mods .mini { margin: 8px 0 0; padding: 0; list-style: none; display: grid; gap: 4px; max-height: 210px; overflow: auto; }
#smod-mods .mini li { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 6px 10px; border-radius: 10px; background: #ffffff08; font-size: 13px; }
#smod-mods .mini li span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#smod-mods .mini-x { padding: 2px 8px !important; background: #ffffff12 !important; font-size: 12px !important; }
#smod-mods .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 12px; }
#smod-mods .stat { padding: 16px; border-radius: 18px; background: #ffffff0d; border: 1px solid #ffffff14; display: grid; gap: 2px; }
#smod-mods .stat b { font-size: 30px; letter-spacing: -.03em; }
#smod-mods .stat span { color: #aaa4c6; font-size: 12px; }
#smod-mods .goal { margin-bottom: 12px; }
#smod-mods .goal-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 10px; }
#smod-mods .goal-top h3 { margin: 0; }
#smod-mods .goal-top b { font-size: 14px; font-variant-numeric: tabular-nums; }
#smod-mods .goal-track { height: 10px; border-radius: 99px; background: #ffffff14; overflow: hidden; }
#smod-mods .goal-track i { display: block; height: 100%; width: 0; border-radius: inherit; background: linear-gradient(90deg, var(--smod-a), #ffffffb0); transition: width .4s; }
#smod-mods .goal p { margin: 8px 0 0; }
#smod-mods .chart { display: flex; align-items: flex-end; gap: 10px; height: 140px; margin-top: 10px; }
#smod-mods .bar { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 6px; height: 100%; font-size: 11px; color: #aaa4c6; }
#smod-mods .bar i { display: block; width: 100%; max-width: 44px; border-radius: 8px 8px 3px 3px; background: linear-gradient(180deg, var(--smod-a), #6d4fe0); min-height: 3px; }
#smod-mods .bar b { color: #fff; font-size: 11px; }
#smod-mods .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; margin-bottom: 12px; }
#smod-mods .note { min-height: 20px; margin: 0 0 10px; color: #b9b3d8; font-size: 13px; }
#smod-mods .empty { color: #aaa4c6; padding: 20px 0; }
#smod-snow { position: fixed; inset: 0; pointer-events: none; z-index: 99989; overflow: hidden; }
#smod-snow i { position: absolute; top: -10px; width: var(--w); height: var(--w); border-radius: 50%; background: #fff9; animation: smod-fall var(--t) linear infinite; }
@keyframes smod-fall { to { transform: translate(40px, 105vh); } }
@keyframes smod-rise { from { opacity: 0; transform: translateY(20px); } }
@media (prefers-reduced-motion: reduce) {
  #smod-snow, #smod-eq { display: none; }
  #smod-mods, #smod-mods .grid label, #smod-mods .look-card, #smod-toasts .toast, #smod-palette, #smod-help { animation: none !important; transition: none !important; }
}`;

  const box = (name) => page_.querySelector(`[data-x="${name}"]`);
  const tabs = [...page_.querySelectorAll("[data-tab]")];
  const panes = [...page_.querySelectorAll("[data-pane]")];
  const modBadge = page_.querySelector('[data-t="badge"]');
  let currentTab = "mods";

  function selectTab(name) {
    if (!panes.some((p) => p.dataset.pane === name)) return;
    currentTab = name;
    tabs.forEach((t) => t.classList.toggle("is-on", t.dataset.tab === name));
    panes.forEach((p) => { p.hidden = p.dataset.pane !== name; });
    if (name === "stats") renderStats();
    if (name === "tools") { renderTools(); renderLists(); }
    if (name === "looks") renderLooksActive();
  }

  function renderTools() {
    box("preview").value = s.previewSkip;
    box("previewlabel").textContent = s.previewSkip > 0 ? `${s.previewSkip} seconds` : "off";
    box("songformat").value = s.songFormat;
    box("savedsort").value = s.savedSort;
    box("goal").value = s.goalMin;
    checkGoalLabel();
    box("skips").value = s.skips || "";
    updateSleepUi();
  }

  function checkGoalLabel() {
    box("goaltarget").textContent = s.goalMin > 0 ? `${s.goalMin} minute${s.goalMin === 1 ? "" : "s"} a day` : "Off";
  }

  const savedSort = (list, mode) => {
    const arr = [...list];
    if (mode === "title") arr.sort((a, b) => String(a.title).localeCompare(String(b.title)));
    else if (mode === "artist") arr.sort((a, b) => String(a.artist || "").localeCompare(String(b.artist || "")) || String(a.title).localeCompare(String(b.title)));
    else arr.sort((a, b) => (b.at || 0) - (a.at || 0));
    return arr;
  };
  const readSaved = () => {
    const v = readJson(SAVED, []);
    return Array.isArray(v) ? v.filter((x) => x && typeof x.title === "string").slice(0, 500) : [];
  };
  const readHidden = () => {
    const v = readJson(HIDDEN, []);
    return Array.isArray(v) ? v.filter((x) => x && typeof x.title === "string").slice(0, 500) : [];
  };

  function hideCurrent() {
    const [title, artist = ""] = playerText();
    if (!title) return toast("Play a song first.", { error: true });
    const list = readHidden();
    if (list.some((x) => x.title.toLowerCase() === title.toLowerCase())) return toast("That song is already hidden.");
    const entry = { title, artist, at: Date.now() };
    writeJson(HIDDEN, [entry, ...list].slice(0, 500));
    renderHidden(); renderLists();
    toast(`Hidden: ${formatSong(title, artist, "title-artist")}`, {
      action: () => { writeJson(HIDDEN, readHidden().filter((x) => x.title !== title)); renderHidden(); renderLists(); toast("Unhidden."); },
      ms: 4000,
    });
  }

  function renderHidden() {
    const list = readHidden();
    fillList(box("hiddenlist"), list, (x) => formatSong(x.title, x.artist, "title-artist"), (i) => {
      const next = readHidden();
      const [gone] = next.splice(i, 1);
      writeJson(HIDDEN, next);
      renderHidden(); renderLists();
      if (gone) toast(`Unhidden: ${gone.title}`, { action: () => { writeJson(HIDDEN, [gone, ...readHidden()].slice(0, 500)); renderHidden(); renderLists(); toast("Hidden again."); } });
    });
  }

  function emptyLi(text) {
    const li = document.createElement("li");
    li.style.opacity = ".6";
    li.textContent = text;
    return li;
  }

  function fillList(host, items, line, onRemove, emptyText = "Nothing here yet.") {
    if (!items.length) { host.replaceChildren(emptyLi(emptyText)); return; }
    host.replaceChildren(...items.map((item, i) => {
      const li = document.createElement("li");
      const span = document.createElement("span"); span.textContent = line(item);
      li.append(span);
      if (onRemove) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "mini-x"; b.textContent = "\u2715"; b.setAttribute("aria-label", "Remove");
        b.addEventListener("click", () => onRemove(i));
        li.append(b);
      }
      return li;
    }));
  }

  const ago = (ts) => {
    const mins = Math.floor((Date.now() - ts) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  function renderLists() {
    const saved = savedSort(readSaved(), s.savedSort);
    fillList(box("savedlist"), saved, (x) => formatSong(x.title, x.artist, "title-artist"), (i) => {
      const list = savedSort(readSaved(), s.savedSort); list.splice(i, 1); writeJson(SAVED, list); renderLists();
    }, "Saved songs appear here.");
    const histRaw = readJson(HISTORY, []);
    const hist = (Array.isArray(histRaw) ? histRaw : []).slice(0, 20);
    fillList(box("histlist"), hist, (x) => `${formatSong(x.title, x.artist, "title-artist")} \u00b7 ${ago(x.at)}`, undefined, "No history yet.");
    renderHidden();
  }

  function minutesKey(date = new Date()) { return `bleaktify-minutes-${date.toDateString()}`; }
  /** Days ("YYYY-MM-DD") that have at least one counted minute. */
  function listeningDays() {
    const days = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith("bleaktify-minutes-") || !(+stored(k) > 0)) continue;
        const d = new Date(k.slice("bleaktify-minutes-".length));
        if (!Number.isNaN(d.getTime())) days.push(isoDay(d));
      }
    } catch (_) {}
    return days;
  }
  const stored = (key) => { try { return +localStorage.getItem(key) || 0; } catch (_) { return 0; } };

  function renderStats() {
    const stats = readStats();
    const todayMin = Math.floor(stored(minutesKey()) / 60);
    box("statmin").textContent = todayMin;
    box("statplays").textContent = Object.values(stats).reduce((acc, n) => acc + (+n || 0), 0);
    const history = Array.isArray(readJson(HISTORY, [])) ? readJson(HISTORY, []) : [];
    const artists = new Map();
    for (const h of history) if (h && h.artist) artists.set(h.artist, (artists.get(h.artist) || 0) + 1);
    box("statartists").textContent = artists.size;
    let days = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("bleaktify-minutes-") && +localStorage.getItem(k) > 0) days++;
      }
    } catch (_) {}
    box("statdays").textContent = days;

    const goal = s.goalMin > 0 ? s.goalMin : 0;
    const pct = goalProgress(todayMin, goal);
    const streak = streakFromDays(listeningDays(), isoDay());
    box("statgoal").textContent = goal ? `${todayMin} / ${goal} min` : "Off";
    box("statgoalbar").style.width = `${goal ? Math.max(2, pct) : 0}%`;
    box("statgoaltrack").setAttribute("aria-valuenow", String(pct));
    box("statgoalsub").textContent = goal
      ? (todayMin >= goal ? `Goal reached! You're on a ${streak}-day listening streak.` : `${goal - todayMin} min to go. Current streak: ${streak} day${streak === 1 ? "" : "s"}.`)
      : (streak ? `No goal set. Current streak: ${streak} day${streak === 1 ? "" : "s"} — set one in Tools.` : "Set a daily goal in Tools and build a listening streak.");

    const week = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      week.push({ label: d.toLocaleDateString([], { weekday: "short" }), mins: Math.floor(stored(minutesKey(d)) / 60) });
    }
    const max = Math.max(1, ...week.map((d) => d.mins));
    box("chart").replaceChildren(...week.map((d) => {
      const col = document.createElement("div"); col.className = "bar";
      const n = document.createElement("b"); n.textContent = d.mins;
      const fill = document.createElement("i"); fill.style.height = `${Math.max(3, (d.mins / max) * 100)}%`; fill.title = `${d.mins} min`;
      const lab = document.createElement("span"); lab.textContent = d.label;
      col.append(n, fill, lab);
      return col;
    }));

    const top = Object.entries(stats).sort((x, y) => y[1] - x[1]).slice(0, 8);
    fillList(box("topsongs"), top, ([name, count]) => `${name} \u2014 ${count}`);
    if (!top.length) box("topsongs").replaceChildren(emptyLi("Turn on Listening stats and play something."));
    const topA = [...artists.entries()].sort((x, y) => y[1] - x[1]).slice(0, 8);
    fillList(box("topartists"), topA, ([name, count]) => `${name} \u2014 ${count}`);
    if (!topA.length) box("topartists").replaceChildren(emptyLi("Artists appear as you listen."));
  }

  function renderLooksActive() {
    page_.querySelectorAll(".look-card").forEach((el) => {
      const l = LOOKS[el.dataset.look];
      el.classList.toggle("is-on", !!l && l.accent === s.accent && l.accent2 === s.accent2);
    });
  }

  function show(tab) {
    page_.querySelectorAll("[data-mod]").forEach((el) => (el.checked = !!s[el.dataset.mod]));
    renderTools(); renderLists(); renderStats(); renderLooksActive();
    applyLyricStyle();
    if (tab) selectTab(tab);
    say(""); page_.hidden = false;
  }
  open_.addEventListener("click", () => show());
  document.addEventListener("smod-friends", () => show("friends"));

  const say = (text) => (page_.querySelector(".note").textContent = text);

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------
  const playerText = () => (q(`${NP} [data-testid="now-playing-widget-v2"]`)?.innerText || "").split("\n").map((t) => t.trim()).filter(Boolean);

  function saveCurrent() {
    const [title, artist = ""] = playerText();
    if (!title) return toast("Play a song first.", { error: true });
    const list = readJson(SAVED, []);
    if (Array.isArray(list) && list.some((x) => x && x.title === title && x.artist === artist)) return toast("Already in your saved songs.");
    if (!writeJson(SAVED, [{ title, artist, at: Date.now() }, ...(Array.isArray(list) ? list : [])].slice(0, 100))) return toast("Couldn't save: local storage is full.", { error: true });
    renderLists();
    toast(`Saved: ${formatSong(title, artist, "title-artist")}`);
  }

  function copyCurrent() {
    const [title, artist = ""] = playerText();
    if (!title) return toast("Play a song first.", { error: true });
    copyText(formatSong(title, artist, s.songFormat), "Song copied to clipboard.");
  }

  function copySaved() {
    const list = savedSort(readSaved(), s.savedSort);
    if (!list.length) return toast("No saved songs yet.", { error: true });
    copyText(list.map((x) => formatSong(x.title, x.artist, s.songFormat)).join("\n"), `Copied ${list.length} saved songs.`);
  }

  function applyLook(name) {
    const look = LOOKS[name];
    if (!look) return;
    remember();
    s = sanitizeSettings({ ...s, ...look, on: true }); // keep the user's wallpaper
    sync(); save(); applyMods(); tick(); renderTools(); renderLooksActive();
    toast(`Look applied: ${name}`);
  }

  function randomLook() {
    remember();
    const h = Math.floor(Math.random() * 360);
    const accent = hslToHex(h, 75 + Math.random() * 15, 58 + Math.random() * 8);
    const accent2 = hslToHex(h + 50 + Math.random() * 70, 70 + Math.random() * 20, 60 + Math.random() * 10);
    const radii = [8, 12, 16, 20, 24];
    s = sanitizeSettings({ ...s, on: true, accent, accent2, grad: true, radius: radii[Math.floor(Math.random() * radii.length)], art: Math.random() > 0.4 });
    if (Math.random() > 0.6) s.oled = Math.random() > 0.5;
    sync(); save(); applyMods(); tick(); renderTools(); renderLooksActive();
    toast("Surprise! New colors applied.", { action: undoLast, label: "Undo" });
  }

  function cycleLook() {
    const names = Object.keys(LOOKS);
    const i = names.findIndex((n) => LOOKS[n].accent === s.accent && LOOKS[n].accent2 === s.accent2);
    applyLook(names[(i + 1) % names.length]);
  }

  function toggleBoss() {
    bossOff = !bossOff;
    refreshTheme(); tick();
    toast(bossOff ? "Theme hidden — press Ctrl+Shift+B to restore" : "Theme restored");
  }

  function undoLast() {
    if (!lastSnapshot) return toast("Nothing to undo.");
    try { s = sanitizeSettings(JSON.parse(lastSnapshot)); } catch (_) { return toast("Couldn't undo.", { error: true }); }
    lastSnapshot = "";
    autoAccent = ""; autoAccent2 = ""; lastCover = "";
    applyWallPalette();
    sync(); save(); applyMods(); tick(); if (!page_.hidden) show();
    toast("Undone.");
  }

  function resetAll() {
    remember();
    s = { ...DEF };
    autoAccent = ""; autoAccent2 = ""; wallAccent = ""; wallAccent2 = ""; nightOn = false; lastCover = "";
    sync(); save(); applyMods(); tick(); if (!page_.hidden) show();
    toast("Reset to defaults.", { action: undoLast, label: "Undo" });
  }

  function report() {
    const lines = [navigator.userAgent];
    const seen = new Set();
    const walk = (el, depth) => {
      if (el === ui || depth > 14 || lines.length > 350) return;
      const id = el.getAttribute("data-testid");
      const line = el.tagName.toLowerCase() + (id ? `[${id}]` : "") + [...el.classList].map((c) => "." + c).join("");
      const key = depth + line;
      if (!seen.has(key)) { seen.add(key); lines.push("  ".repeat(depth) + line); }
      [...el.children].forEach((child) => !/^(svg|script|style)$/i.test(child.tagName) && walk(child, depth + 1));
    };
    walk(document.body, 0);
    reportBox.value = lines.join("\n"); reportBox.hidden = false; reportBox.select();
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(reportBox.value)
        .then(() => note("Layout report copied."), () => note("Press Ctrl+C to copy the selected text."));
    } else note("Press Ctrl+C to copy the selected text.");
    toast("Layout report ready.");
  }

  function copySettings() {
    copyText(JSON.stringify({ ...s, wall: "" }), "Settings copied to clipboard.");
  }

  // ---- Dynamic colors from the wallpaper (Material You style) ----
  function applyWallPalette() {
    const want = !!(s.materialYou && s.wall && !s.lite);
    if (!want) {
      if (wallAccent || wallAccent2) { wallAccent = ""; wallAccent2 = ""; refreshTheme(); tick(); }
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement("canvas"); c.width = c.height = 48;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 48, 48);
        const pal = pickPaletteFromPixels(ctx.getImageData(0, 0, 48, 48).data);
        if (pal.accent) { wallAccent = pal.accent; wallAccent2 = pal.accent2 || pal.accent; refreshTheme(); tick(); }
      } catch (_) { /* unreadable image: keep manual colors */ }
    };
    img.src = s.wall;
  }

  // ---- Playback controls (clicks Spotify's own player buttons) ----
  function clickCtl(name) {
    const btn = q(`[data-testid="control-button-${name}"]`);
    if (!btn) return toast(`Can't find the ${name} control in this Spotify version.`, { error: true });
    btn.click();
    if (name === "repeat" || name === "shuffle") {
      setTimeout(() => {
        const state = (btn.getAttribute("aria-label") || btn.getAttribute("title") || "").trim();
        if (state) toast(state, { ms: 1600 });
      }, 150);
    }
  }

  // ---- Privacy: wipe every local key this mod owns (Undo restores the snapshot) ----
  function wipeAll() {
    const snapshot = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith("bleaktify-") || k === KEY)) snapshot[k] = localStorage.getItem(k);
      }
      Object.keys(snapshot).forEach((k) => localStorage.removeItem(k));
    } catch (_) { return toast("Couldn't clear local storage.", { error: true }); }
    remember();
    s = { ...DEF };
    autoAccent = ""; autoAccent2 = ""; wallAccent = ""; wallAccent2 = ""; nightOn = false; lastCover = ""; sleepEnd = 0; stopAfter = "";
    sync(); save(); applyMods(); tick();
    if (!page_.hidden) show("tools");
    toast("All local data cleared.", {
      ms: 6000,
      label: "Undo",
      action: () => {
        try { for (const [k, v] of Object.entries(snapshot)) localStorage.setItem(k, v); } catch (_) {}
        try { s = sanitizeSettings(JSON.parse(snapshot[KEY] || "null")); } catch (_) {}
        sync(); save(); applyMods(); tick();
        if (!page_.hidden) show();
        toast("Local data restored.");
      },
    });
  }

  // ---- Full backup: settings + saved/hidden songs + history + stats + minutes ----
  function snapshotMinutes() {
    const m = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("bleaktify-minutes-")) m[k] = localStorage.getItem(k);
      }
    } catch (_) {}
    return m;
  }
  function backupMinutes() {
    const out = {};
    for (const [k, v] of Object.entries(snapshotMinutes())) {
      const d = new Date(k.slice("bleaktify-minutes-".length));
      const n = Math.floor((+v || 0) / 60);
      if (!Number.isNaN(d.getTime()) && n > 0) out[isoDay(d)] = n;
    }
    return out;
  }
  function applyBackupMinutes(minutes) {
    try {
      for (const k of Object.keys(snapshotMinutes())) localStorage.removeItem(k);
      for (const [day, n] of Object.entries(minutes || {})) {
        const [y, m, d] = day.split("-").map(Number);
        const date = new Date(y, m - 1, d);
        if (!Number.isNaN(date.getTime()) && n > 0) localStorage.setItem(minutesKey(date), String(Math.round(n) * 60));
      }
    } catch (_) {}
  }
  function fullSnapshot() {
    return {
      settings: JSON.stringify(s), saved: readSaved(), hidden: readHidden(),
      history: readJson(HISTORY, []), stats: readJson(STATS, {}), minutes: snapshotMinutes(),
    };
  }
  function restoreFullSnapshot(prev) {
    if (!prev) return;
    try { s = sanitizeSettings(JSON.parse(prev.settings)); } catch (_) {}
    writeJson(SAVED, prev.saved); writeJson(HIDDEN, prev.hidden);
    writeJson(HISTORY, prev.history); writeJson(STATS, prev.stats);
    try {
      for (const k of Object.keys(snapshotMinutes())) localStorage.removeItem(k);
      for (const [k, v] of Object.entries(prev.minutes || {})) localStorage.setItem(k, v);
    } catch (_) {}
    autoAccent = ""; autoAccent2 = ""; lastCover = "";
    sync(); save(); applyMods(); tick(); applyWallPalette();
    if (!page_.hidden) show();
    renderLists(); renderStats();
    toast("Backup undone.");
  }
  function exportAll() {
    const text = buildBackup({
      settings: { ...s, wall: "" }, saved: readSaved(), hidden: readHidden(),
      history: Array.isArray(readJson(HISTORY, [])) ? readJson(HISTORY, []) : [],
      stats: readStats(), minutes: backupMinutes(),
    });
    box("backup").value = text;
    box("backup").select();
    say("Full backup ready: settings, saved + hidden songs, history, stats and minutes.");
    return copyText(text, "Full backup copied to clipboard.");
  }

  // ---- Sleep timer ----
  let sleepEnd = 0;
  function updateSleepUi() {
    const el = box("sleeptext");
    if (!el) return;
    if (!sleepEnd) { el.textContent = "Off"; return; }
    const left = Math.max(0, Math.ceil((sleepEnd - Date.now()) / 1000));
    el.textContent = `Pausing in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  }
  function startSleep(minutes) {
    if (!Number.isFinite(minutes) || minutes <= 0) return say("Enter a sleep timer longer than zero minutes.");
    sleepEnd = Date.now() + minutes * 60000;
    say(`Music will pause in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
    updateSleepUi();
    toast(`Sleep timer: ${minutes} min`);
  }
  function cancelSleep() {
    sleepEnd = 0; updateSleepUi(); say("Sleep timer cancelled.");
  }

  // ---- Auto-skip / preview skipper / history ----
  let stopAfter = "", skipped = "", lastSongKey = "", counted = "", recent = [], lastPosSec = -1;

  function checkPreviewLabel() {
    box("previewlabel").textContent = s.previewSkip > 0 ? `${s.previewSkip} seconds` : "off";
  }

  box("modsearch").addEventListener("input", (e) => {
    const ql = e.target.value.trim().toLowerCase();
    let shown = 0;
    page_.querySelectorAll(".grid label").forEach((el) => {
      const hit = !ql || el.textContent.toLowerCase().includes(ql);
      el.hidden = !hit;
      if (hit) shown++;
    });
    box("noresults").hidden = shown > 0;
  });
  box("skips").addEventListener("input", (e) => { s.skips = e.target.value; save(false); });
  box("preview").addEventListener("input", (e) => { s.previewSkip = +e.target.value; checkPreviewLabel(); save(false); });
  box("goal").addEventListener("input", (e) => {
    s.goalMin = Math.min(600, Math.max(0, Math.round(+e.target.value) || 0));
    checkGoalLabel(); save(false);
    if (!page_.hidden && currentTab === "stats") renderStats();
  });
  box("songformat").addEventListener("change", (e) => { s.songFormat = e.target.value; save(); });
  box("savedsort").addEventListener("change", (e) => {
    s.savedSort = ENUMS.savedSort.includes(e.target.value) ? e.target.value : "recent";
    save(); renderLists();
  });
  box("sleepstart").addEventListener("click", () => {
    const custom = +box("sleepcustom").value;
    startSleep(custom > 0 ? custom : +box("sleepsel").value);
    box("sleepcustom").value = "";
  });
  box("sleepcancel").addEventListener("click", cancelSleep);

  page_.addEventListener("change", (e) => {
    const k = e.target.dataset.mod;
    if (!k) return;
    s[k] = e.target.checked;
    if (s[k]) s.on = true;
    sync(); save(); applyMods(); tick();
    if (k === "reactive") { autoAccent = ""; autoAccent2 = ""; lastCover = ""; refreshTheme(); if (s.reactive) sampleAccent(); }
    if (k === "materialYou") applyWallPalette();
    if (k === "awake") applyWakeLock();
    if (k === "autoNight") checkNight();
    if (k === "incognito" && s.incognito) say("Private session on — new plays won't be saved to history or stats.");
    if (s[k]) toast(`${MODS.find(([m]) => m === k)?.[1] || k} on`);
  });

  page_.addEventListener("click", (e) => {
    const tabBtn = e.target.closest("[data-tab]");
    if (tabBtn) return selectTab(tabBtn.dataset.tab);
    const m = e.target.closest("[data-m]")?.dataset.m;
    if (m === "close") { page_.hidden = true; return; }
    if (m === "palette") { page_.hidden = true; openPalette(); return; }
    if (m === "shortcuts") { help.hidden = false; return; }
    const lookName = e.target.closest("[data-look]")?.dataset.look;
    if (lookName) return applyLook(lookName);
    const btn = e.target.closest("[data-x]");
    if (!btn) return;
    const act = btn.dataset.x, [title, artist = ""] = playerText();
    switch (act) {
      case "random": return randomLook();
      case "zen": page_.hidden = true; return toggleZen();
      case "copy": return copyCurrent();
      case "save": return saveCurrent();
      case "savedcopy": return copySaved();
      case "savedclear": {
        const prev = readJson(SAVED, []);
        if (!Array.isArray(prev) || !prev.length) return say("No saved songs to clear.");
        writeJson(SAVED, []); renderLists();
        return toast("Saved songs cleared.", { action: () => { writeJson(SAVED, prev); renderLists(); toast("Saved songs restored."); } });
      }
      case "pp": return clickCtl("playpause");
      case "prev": return clickCtl("skip-back");
      case "next": return clickCtl("skip-forward");
      case "shuffle": return clickCtl("shuffle");
      case "repeat": return clickCtl("repeat");
      case "lyrics": return openLyrics(false);
      case "lyricsfull": return openLyrics(true);
      case "hide": return hideCurrent();
      case "songsout": {
        const list = savedSort(readSaved(), s.savedSort);
        if (!list.length) return toast("No saved songs yet.", { error: true });
        const text = list.map((x) => formatSong(x.title, x.artist, "title-artist")).join("\n");
        box("backup").value = text; box("backup").select();
        return copyText(text, `Exported ${list.length} saved songs.`);
      }
      case "songsin": {
        const incoming = parseSongList(box("backup").value);
        if (!incoming.length) return say("Paste a song list into the box first: one Title — Artist per line.");
        const prev = readSaved();
        const seen = new Set(prev.map((x) => `${x.title.toLowerCase()}|${(x.artist || "").toLowerCase()}`));
        const added = [];
        for (const x of incoming) {
          const key = `${x.title.toLowerCase()}|${x.artist.toLowerCase()}`;
          if (seen.has(key)) continue;
          seen.add(key);
          added.push({ ...x, at: Date.now() });
        }
        writeJson(SAVED, [...added, ...prev].slice(0, 500));
        renderLists();
        if (!added.length) return toast("Those songs are already saved.");
        return toast(`Imported ${added.length} song${added.length === 1 ? "" : "s"}.`, {
          action: () => { writeJson(SAVED, prev); renderLists(); toast("Import undone."); },
        });
      }
      case "wipe": return wipeAll();
      case "histcopy": {
        const hist = readJson(HISTORY, []);
        if (!Array.isArray(hist) || !hist.length) return toast("No history yet.", { error: true });
        return copyText(hist.map((x) => `${formatSong(x.title, x.artist, s.songFormat)} (${new Date(x.at).toLocaleDateString()})`).join("\n"), `Copied ${hist.length} history entries.`);
      }
      case "histclear": {
        const prev = readJson(HISTORY, []);
        writeJson(HISTORY, []); renderLists(); renderStats();
        return toast("History cleared.", { action: () => { writeJson(HISTORY, prev); renderLists(); renderStats(); toast("History restored."); } });
      }
      case "block": {
        if (!title) return say("Play a song first.");
        const lines = box("skips").value.split("\n").map((t) => t.trim()).filter(Boolean);
        if (!lines.some((t) => t.toLowerCase() === title.toLowerCase())) lines.push(title);
        s.skips = box("skips").value = lines.join("\n");
        save(); say(`${title} will be skipped.`); return toast(`Auto-skip added: ${title}`);
      }
      case "stop":
        if (!title) return say("Play a song first.");
        stopAfter = title; say(`Playback will stop after ${title}.`);
        return toast("Will stop when this song ends.", { ms: 5000 });
      case "export":
        box("backup").value = JSON.stringify({ ...s, wall: "" });
        box("backup").select(); say("Settings ready. They're also on your clipboard.");
        return copyText(box("backup").value, "Settings copied to clipboard.");
      case "exportall": return exportAll();
      case "import": {
        const raw = box("backup").value.trim();
        if (!raw) return say("Paste a backup into the box first.");
        const full = parseBackup(raw);
        if (full) {
          const prev = fullSnapshot();
          remember();
          if (full.settings) {
            s = { ...sanitizeSettings(full.settings), wall: s.wall };
            autoAccent = ""; autoAccent2 = ""; lastCover = "";
          }
          writeJson(SAVED, full.saved); writeJson(HIDDEN, full.hidden);
          writeJson(HISTORY, full.history); writeJson(STATS, full.stats);
          applyBackupMinutes(full.minutes);
          sync(); save(); applyMods(); tick(); applyWallPalette(); show();
          renderLists(); renderStats();
          return toast("Full backup restored.", { label: "Undo", action: () => restoreFullSnapshot(prev), ms: 5000 });
        }
        try {
          const data = JSON.parse(raw);
          if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid backup");
          remember();
          s = { ...sanitizeSettings(data), wall: s.wall };
          autoAccent = ""; autoAccent2 = ""; lastCover = "";
          sync(); save(); applyMods(); tick(); applyWallPalette(); show();
          return toast("Settings applied.", { action: undoLast, label: "Undo" });
        } catch (_) { return say("That isn't a settings or full backup."); }
      }
      case "undo": return undoLast();
      case "statsreset": return resetStats();
    }
  });

  function statsSnapshot() {
    return { stats: readJson(STATS, {}), history: readJson(HISTORY, []), minutes: snapshotMinutes() };
  }
  function clearStats() {
    try {
      localStorage.removeItem(STATS); localStorage.removeItem(HISTORY);
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("bleaktify-minutes-")) keys.push(k); }
      keys.forEach((k) => localStorage.removeItem(k));
    } catch (_) {}
  }
  function restoreStats(snap) {
    if (!snap) return;
    writeJson(STATS, snap.stats || {}); writeJson(HISTORY, snap.history || []);
    try { for (const [k, v] of Object.entries(snap.minutes || {})) localStorage.setItem(k, v); } catch (_) {}
  }
  function resetStats() {
    const prev = statsSnapshot();
    clearStats(); renderStats(); renderLists();
    toast("Listening stats reset.", { action: () => { restoreStats(prev); renderStats(); renderLists(); toast("Stats restored."); } });
  }

  // ---------------------------------------------------------------------------
  // Lyrics: LRCLIB synced/plain lyrics, translation, full-screen mode
  // ---------------------------------------------------------------------------
  const lyrEl = layer("smod-lyrics");
  lyrEl.hidden = true;
  lyrEl.innerHTML = `<div class="box" role="dialog" aria-label="Lyrics">
  <header>
    <div class="meta"><b data-l="ltitle"></b><span data-l="lartist"></span></div>
    <div class="ctl">
      <span class="off" data-l="loffset" title="Lyrics sync offset"></span>
      <button type="button" data-l="lminus" aria-label="Lyrics earlier by half a second">&minus;0.5s</button>
      <button type="button" data-l="lplus" aria-label="Lyrics later by half a second">+0.5s</button>
      <button type="button" data-l="ltranslate" aria-pressed="false">Translate</button>
      <select data-l="llang" aria-label="Translate lyrics to">${Object.entries(LANG_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
      <button type="button" data-l="lcopy">Copy</button>
      <button type="button" data-l="lfull">Full screen</button>
      <button type="button" class="x" data-l="lclose" aria-label="Close lyrics">&#10005;</button>
    </div>
  </header>
  <div class="lines" data-l="llines" tabindex="0"></div>
  <p class="hint" data-l="lhint"></p>
</div>`;

  const lyrLinesEl = lyrEl.querySelector('[data-l="llines"]');
  const lyrHintEl = lyrEl.querySelector('[data-l="lhint"]');
  const lyrTitleEl = lyrEl.querySelector('[data-l="ltitle"]');
  const lyrArtistEl = lyrEl.querySelector('[data-l="lartist"]');
  const lyrOffsetEl = lyrEl.querySelector('[data-l="loffset"]');
  const lyrLangEl = lyrEl.querySelector('[data-l="llang"]');
  const lyrTrBtn = lyrEl.querySelector('[data-l="ltranslate"]');
  const lyrFullBtn = lyrEl.querySelector('[data-l="lfull"]');
  const lyr = {
    open: false, full: false, key: "", track: "", loading: false, data: null, lines: [], nodes: [], active: -2,
    tr: {}, trKey: "", trBusy: false, trReq: 0, req: 0, userScrollAt: 0, baseHint: "",
  };

  function setLyricHint(msg) { lyrHintEl.textContent = msg || ""; }

  function lyricObj(key) {
    const c = readJson(key, {});
    return c && typeof c === "object" && !Array.isArray(c) ? c : {};
  }
  function cacheLyrics(key, data) {
    const c = lyricObj(LYRIC_CACHE);
    c[key] = { at: Date.now(), data };
    const keys = Object.keys(c).sort((a, b) => (c[b].at || 0) - (c[a].at || 0));
    for (const k of keys.slice(20)) delete c[k];
    writeJson(LYRIC_CACHE, c);
  }

  /** Look up a track on LRCLIB: exact match first, then the closest search result (synced lyrics preferred). */
  async function fetchLyrics(title, artist) {
    const base = "https://lrclib.net/api";
    const dur = parseClock(q('[data-testid="playback-duration"]')?.textContent || "");
    const get = async (url) => {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Lyrics service returned ${res.status}`);
      return res.json();
    };
    const exact = new URLSearchParams({ track_name: title, artist_name: artist });
    if (dur > 0) exact.set("duration", String(Math.round(dur)));
    const choose = (list) => {
      const cands = (Array.isArray(list) ? list : []).filter((c) => c && (c.syncedLyrics || c.plainLyrics || c.instrumental));
      cands.sort((x, y) => (Number(!!y.syncedLyrics) - Number(!!x.syncedLyrics)) || (Math.abs((x.duration || 0) - dur) - Math.abs((y.duration || 0) - dur)));
      return cands[0] || null;
    };
    let hit = await get(`${base}/get?${exact}`);
    if (!hit && dur > 0) { exact.delete("duration"); hit = await get(`${base}/get?${exact}`); }
    if (!hit) hit = choose(await get(`${base}/search?${new URLSearchParams({ track_name: title, artist_name: artist })}`));
    // Artist names on Spotify ("Artist A, Artist B") often don't match LRCLIB: retry with the title alone.
    if (!hit && artist) hit = choose(await get(`${base}/search?${new URLSearchParams({ track_name: title })}`));
    if (!hit) return null;
    const pick = hit.syncedLyrics || hit.plainLyrics || "";
    return { id: hit.id || 0, synced: !!hit.syncedLyrics, instrumental: !!hit.instrumental, text: decodeEntities(pick), duration: hit.duration || 0 };
  }

  async function translateLine(text, lang) {
    try {
      const body = new URLSearchParams({ client: "gtx", sl: "auto", tl: lang, dt: "t", q: text });
      const res = await fetch("https://translate.googleapis.com/translate_a/single", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" }, body,
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && Array.isArray(data[0])) return data[0].map((seg) => (Array.isArray(seg) ? String(seg[0] || "") : "")).join("");
      }
    } catch (_) { /* fall through to the backup service */ }
    const res = await fetch(`https://api.mymemory.translated.net/get?${new URLSearchParams({ q: text, langpair: `autodetect|${lang}` })}`);
    if (!res.ok) throw new Error(`translate failed: ${res.status}`);
    const data = await res.json();
    const out = data && data.responseData && typeof data.responseData.translatedText === "string" ? decodeEntities(data.responseData.translatedText) : "";
    if (!out || /MYMEMORY WARNING|INVALID SOURCE LANGUAGE/i.test(out)) throw new Error("translate failed");
    return out;
  }

  function applyLyricStyle() {
    lyrLinesEl.style.fontSize = `${Math.round(s.lyricsSize * (lyr.full ? 1.65 : 1))}px`;
    lyrLinesEl.style.textAlign = s.lyricsAlign;
    lyrLinesEl.classList.toggle("plain", lyr.lines.length > 0 && !lyr.lines.some((l) => l.t >= 0));
    lyrEl.style.setProperty("--la", view().accent);
    if (lyrLangEl.value !== s.lyricLang) lyrLangEl.value = s.lyricLang;
    lyrTrBtn.setAttribute("aria-pressed", String(!!s.lyricsTranslate));
    lyrOffsetEl.textContent = s.lyricsOffset ? `${s.lyricsOffset > 0 ? "+" : ""}${s.lyricsOffset} ms` : "";
    lyrFullBtn.textContent = lyr.full ? "Exit full screen" : "Full screen";
  }

  function renderLyrics() {
    applyLyricStyle();
    if (!lyr.lines.length) {
      if (lyr.nodes.length || lyrLinesEl.childElementCount) { lyrLinesEl.replaceChildren(); lyr.nodes = []; }
      lyr.active = -2;
      return;
    }
    if (lyr.nodes.length !== lyr.lines.length) {
      lyr.nodes = lyr.lines.map((ln) => {
        const p = document.createElement("p");
        p.className = "ln";
        const tx = document.createElement("span"); tx.className = "tx"; tx.textContent = ln.text;
        p.append(tx);
        return p;
      });
      lyrLinesEl.replaceChildren(...lyr.nodes);
      lyr.active = -2;
      lyrLinesEl.scrollTop = 0;
    }
    lyr.nodes.forEach((p, i) => {
      p.classList.toggle("on", i === lyr.active);
      p.classList.toggle("past", lyr.active >= 0 && i < lyr.active);
      const text = lyr.tr[i];
      const old = p.querySelector(".tr");
      if (text) {
        if (old) old.textContent = text;
        else { const tr = document.createElement("span"); tr.className = "tr"; tr.textContent = text; p.append(tr); }
      } else if (old) old.remove();
    });
  }

  async function ensureLyrics(force = false) {
    const [title = "", artist = ""] = playerText();
    lyr.track = title;
    lyrTitleEl.textContent = title || "Lyrics";
    lyrArtistEl.textContent = artist;
    if (!title) {
      lyr.req++; lyr.key = ""; lyr.loading = false; lyr.data = null; lyr.lines = []; lyr.nodes = []; lyr.active = -2;
      lyr.tr = {}; lyr.trKey = "";
      lyr.baseHint = "Play a song to see its lyrics.";
      renderLyrics(); setLyricHint(lyr.baseHint);
      return;
    }
    const key = `${title}|${artist}`;
    if (!force && lyr.key === key && (lyr.loading || lyr.data)) { if (lyr.data) renderLyrics(); return; }
    lyr.key = key; lyr.data = null; lyr.loading = true; lyr.lines = []; lyr.nodes = []; lyr.active = -2;
    lyr.tr = {}; lyr.trKey = ""; lyr.trBusy = false; lyr.trReq++;
    const req = ++lyr.req;
    lyr.baseHint = "";
    renderLyrics(); setLyricHint("Searching for lyrics…");
    const cached = lyricObj(LYRIC_CACHE)[key];
    let data = !force && cached && Date.now() - (cached.at || 0) < 30 * 86400000 ? (cached.data || null) : null;
    if (data && !data.instrumental && !data.text) data = null; // don't trust cached misses
    if (!data) {
      try { data = await fetchLyrics(title, artist); }
      catch (_) {
        if (req !== lyr.req) return;
        lyr.loading = false; lyr.data = { error: true };
        lyr.baseHint = "Couldn't reach the lyrics service. Check your connection and try again.";
        renderLyrics(); setLyricHint(lyr.baseHint);
        return;
      }
      if (req !== lyr.req) return;
      if (data && (data.instrumental || data.text)) cacheLyrics(key, data);
    }
    lyr.loading = false;
    lyr.data = data || { missing: true };
    const d = lyr.data;
    if (d.error) { lyr.baseHint = "Couldn't reach the lyrics service. Check your connection and try again."; renderLyrics(); setLyricHint(lyr.baseHint); return; }
    let lines = [];
    if (!d.instrumental && d.text) {
      lines = parseLrc(d.text);
      if (!lines.length) lines = parsePlainLyrics(d.text);
    }
    lyr.lines = lines;
    lyr.baseHint = d.instrumental ? "Instrumental track — no lyrics to show."
      : lines.length ? (lines.some((l) => l.t >= 0) ? "Synced lyrics from LRCLIB" : "Lyrics from LRCLIB (not synced)")
      : "No lyrics found for this track.";
    renderLyrics(); setLyricHint(lyr.baseHint);
    syncLyrics();
    if (s.lyricsTranslate && lines.length) translateLyrics();
  }

  function clearLyricTranslations() {
    lyr.trReq++; lyr.trBusy = false; lyr.tr = {}; lyr.trKey = "";
    lyr.nodes.forEach((p) => p.querySelector(".tr")?.remove());
    setLyricHint(lyr.baseHint);
  }

  async function translateLyrics() {
    if (!lyr.lines.length) return;
    const lang = s.lyricLang;
    const tkey = `${lyr.key}|${lang}`;
    if (lyr.trKey !== tkey) {
      lyr.trKey = tkey; lyr.tr = {};
      lyr.nodes.forEach((p) => p.querySelector(".tr")?.remove());
      const hit = lyricObj(LYRIC_TR)[tkey];
      if (hit && Array.isArray(hit.lines) && hit.lines.length === lyr.lines.length) hit.lines.forEach((text, i) => { if (text) lyr.tr[i] = text; });
    }
    const req = ++lyr.trReq;
    if (Object.keys(lyr.tr).length) {
      renderLyrics();
      setLyricHint(`Translated to ${LANG_NAMES[lang] || lang} (cached)`);
      return;
    }
    lyr.trBusy = true;
    setLyricHint(`Translating to ${LANG_NAMES[lang] || lang}…`);
    const lines = lyr.lines;
    let next = 0;
    const worker = async () => {
      while (next < lines.length) {
        if (req !== lyr.trReq) return;
        const i = next++;
        try {
          const out = (await translateLine(lines[i].text, lang)).trim();
          if (req !== lyr.trReq) return;
          if (out && out.toLowerCase() !== lines[i].text.toLowerCase()) {
            lyr.tr[i] = out;
            const p = lyr.nodes[i];
            if (p) {
              let tr = p.querySelector(".tr");
              if (!tr) { tr = document.createElement("span"); tr.className = "tr"; p.append(tr); }
              tr.textContent = out;
            }
          }
        } catch (_) { /* one failed line shouldn't stop the rest */ }
      }
    };
    await Promise.all(Array.from({ length: Math.min(5, lines.length) }, worker));
    if (req !== lyr.trReq) return;
    lyr.trBusy = false;
    const done = Object.keys(lyr.tr).length;
    if (!done) { setLyricHint("Translation failed. Check your connection and try again."); return; }
    const c = lyricObj(LYRIC_TR);
    c[tkey] = { at: Date.now(), lines: lines.map((_, i) => lyr.tr[i] || "") };
    const keys = Object.keys(c).sort((a, b) => (c[b].at || 0) - (c[a].at || 0));
    for (const k of keys.slice(12)) delete c[k];
    writeJson(LYRIC_TR, c);
    setLyricHint(done === lines.length ? `Translated to ${LANG_NAMES[lang] || lang}` : `Partly translated (${done}/${lines.length} lines)`);
  }

  function syncLyrics() {
    if (!lyr.lines.length || !lyr.lines.some((l) => l.t >= 0)) return;
    const pos = parseClock(q('[data-testid="playback-position"]')?.textContent || "");
    if (pos < 0) return;
    const idx = lyricIndexAt(lyr.lines, pos + s.lyricsOffset / 1000);
    if (idx === lyr.active) return;
    lyr.active = idx;
    lyr.nodes.forEach((p, i) => { p.classList.toggle("on", i === idx); p.classList.toggle("past", idx >= 0 && i < idx); });
    const node = lyr.nodes[Math.max(0, idx)];
    if (node && Date.now() - lyr.userScrollAt > 2500) {
      try { node.scrollIntoView({ block: "center", behavior: still.matches ? "auto" : "smooth" }); } catch (_) {}
    }
  }

  function setLyricsFull(on) {
    lyr.full = !!on;
    lyrEl.classList.toggle("full", lyr.full);
    applyLyricStyle();
    lyr.active = -2; syncLyrics();
  }

  function openLyrics(full = false) {
    lyr.open = true; lyr.full = !!full;
    panel.hidden = true; palette.hidden = true; help.hidden = true;
    lyrEl.hidden = false; lyrEl.classList.toggle("full", lyr.full);
    applyLyricStyle(); renderLyrics();
    ensureLyrics(!!(lyr.data && (lyr.data.error || lyr.data.missing)));
    if (s.lyricsTranslate && lyr.lines.length && !Object.keys(lyr.tr).length) translateLyrics();
    setTimeout(() => { if (lyr.open) { lyr.active = -2; syncLyrics(); } }, 30);
  }

  function closeLyrics() {
    lyr.open = false; lyr.full = false;
    lyrEl.hidden = true; lyrEl.classList.remove("full");
  }

  function toggleTranslate() {
    s.lyricsTranslate = !s.lyricsTranslate;
    save(); sync();
    if (s.lyricsTranslate) translateLyrics();
    else clearLyricTranslations();
    applyLyricStyle();
  }

  function copyLyrics() {
    if (!lyr.lines.length) return toast("No lyrics to copy yet.", { error: true });
    const text = lyr.lines.map((ln, i) => (lyr.tr[i] ? `${ln.text}\n${lyr.tr[i]}` : ln.text)).join("\n");
    copyText(text, `Copied lyrics for ${lyr.track || "this song"}.`);
  }

  lyrEl.addEventListener("click", (e) => {
    const act = e.target.closest("[data-l]")?.dataset.l;
    if (!act) { if (e.target === lyrEl) closeLyrics(); return; }
    if (act === "lclose") return closeLyrics();
    if (act === "lfull") return setLyricsFull(!lyr.full);
    if (act === "ltranslate") return toggleTranslate();
    if (act === "lcopy") return copyLyrics();
    if (act === "lminus" || act === "lplus") {
      s.lyricsOffset = Math.min(5000, Math.max(-5000, (Number(s.lyricsOffset) || 0) + (act === "lplus" ? 500 : -500)));
      save(); sync(); applyLyricStyle();
      lyr.active = -2; syncLyrics();
      return toast(`Lyrics offset ${s.lyricsOffset > 0 ? "+" : ""}${s.lyricsOffset} ms`, { ms: 1200 });
    }
  });
  lyrEl.addEventListener("change", (e) => {
    if (e.target.dataset.l !== "llang") return;
    s.lyricLang = ENUMS.lyricLang.includes(e.target.value) ? e.target.value : "es";
    save(); sync(); clearLyricTranslations();
    if (s.lyricsTranslate) translateLyrics();
  });
  lyrLinesEl.addEventListener("wheel", () => { lyr.userScrollAt = Date.now(); }, { passive: true });
  lyrLinesEl.addEventListener("pointerdown", () => { lyr.userScrollAt = Date.now(); }, { passive: true });

  // ---------------------------------------------------------------------------
  // Command palette
  // ---------------------------------------------------------------------------
  let palItems = [], palIdx = 0, palCommands = [];

  function getCommands() {
    const cmds = [];
    for (const [k, name, text] of MODS) {
      cmds.push({ group: "Mod", label: `${s[k] ? "Turn off" : "Turn on"} ${name}`, hint: text, run: () => {
        const input = page_.querySelector(`[data-mod="${k}"]`);
        if (input) { input.checked = !input.checked; input.dispatchEvent(new Event("change", { bubbles: true })); }
      } });
    }
    for (const name of Object.keys(LOOKS)) {
      cmds.push({ group: "Look", label: `Apply look: ${name}`, hint: "One-click palette", run: () => applyLook(name) });
    }
    cmds.push(
      { group: "Action", label: "Open Zen mode", run: () => toggleZen() },
      { group: "Action", label: "Save current song", run: () => saveCurrent() },
      { group: "Action", label: "Copy current song", run: () => copyCurrent() },
      { group: "Action", label: "Surprise me (random colors)", run: () => randomLook() },
      { group: "Action", label: "Toggle boss mode (hide theme)", run: () => toggleBoss() },
      { group: "Action", label: "Copy layout report", run: () => report() },
      { group: "Action", label: "Copy settings", run: () => copySettings() },
      { group: "Action", label: "Open Mods page", run: () => show() },
      { group: "Action", label: "Open Tools", run: () => show("tools") },
      { group: "Action", label: "Open Stats", run: () => show("stats") },
      { group: "Action", label: "Show keyboard shortcuts", run: () => { help.hidden = false; } },
      { group: "Action", label: "Undo last settings change", run: () => undoLast() },
      { group: "Action", label: "Reset to defaults", run: () => resetAll() },
      { group: "Playback", label: "Play or pause", run: () => clickCtl("playpause") },
      { group: "Playback", label: "Next track", run: () => clickCtl("skip-forward") },
      { group: "Playback", label: "Previous track", run: () => clickCtl("skip-back") },
      { group: "Playback", label: "Shuffle", run: () => clickCtl("shuffle") },
      { group: "Playback", label: "Repeat (cycle off, all, one)", run: () => clickCtl("repeat") },
      { group: "Lyrics", label: "Open lyrics", run: () => openLyrics(false) },
      { group: "Lyrics", label: "Full-screen lyrics", run: () => openLyrics(true) },
      { group: "Lyrics", label: "Translate lyrics", run: () => { if (!s.lyricsTranslate) { s.lyricsTranslate = true; save(); sync(); } openLyrics(false); translateLyrics(); } },
      { group: "Action", label: "Hide the current song", run: () => hideCurrent() },
      { group: "Action", label: "Export saved songs to the box", run: () => { box("backup").value = savedSort(readSaved(), s.savedSort).map((x) => formatSong(x.title, x.artist, "title-artist")).join("\n"); show("tools"); } },
      { group: "Action", label: "Export a full backup (everything)", run: () => exportAll() },
    );
    return cmds;
  }

  function renderPalette(query) {
    const ql = query.trim().toLowerCase();
    palItems = palCommands.filter((c) => !ql || `${c.group} ${c.label} ${c.hint || ""}`.toLowerCase().includes(ql));
    if (palIdx >= palItems.length) palIdx = 0;
    palList.replaceChildren(...palItems.map((c, i) => {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      if (i === palIdx) li.className = "is-on";
      const b = document.createElement("b"); b.textContent = c.label;
      const sm = document.createElement("small"); sm.textContent = c.group + (c.hint ? ` \u00b7 ${c.hint}` : "");
      li.append(b, sm);
      li.addEventListener("mousedown", (e) => { e.preventDefault(); runPalette(c); });
      return li;
    }));
    if (!palItems.length) {
      const li = document.createElement("li"); li.className = "empty"; li.textContent = "No matching commands";
      palList.append(li);
    }
    palList.children[palIdx]?.scrollIntoView?.({ block: "nearest" });
  }

  function openPalette() {
    palCommands = getCommands();
    palIdx = 0; palInput.value = "";
    renderPalette("");
    palette.hidden = false;
    setTimeout(() => palInput.focus(), 20);
  }
  function closePalette() { palette.hidden = true; }
  function togglePalette() { palette.hidden ? openPalette() : closePalette(); }
  function runPalette(cmd) {
    closePalette();
    try { cmd.run(); } catch (e) { toast(e.message || "Command failed.", { error: true }); }
  }
  palInput.addEventListener("input", () => { palIdx = 0; renderPalette(palInput.value); });
  palInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); palIdx = Math.min(palItems.length - 1, palIdx + 1); renderPalette(palInput.value); }
    else if (e.key === "ArrowUp") { e.preventDefault(); palIdx = Math.max(0, palIdx - 1); renderPalette(palInput.value); }
    else if (e.key === "Enter") { e.preventDefault(); if (palItems[palIdx]) runPalette(palItems[palIdx]); }
    else if (e.key === "Escape") { e.stopPropagation(); closePalette(); }
  });
  palette.addEventListener("mousedown", (e) => { if (e.target === palette) closePalette(); });

  // ---------------------------------------------------------------------------
  // Panel events
  // ---------------------------------------------------------------------------
  function afterChange(k, immediate = true) {
    if (k === "reactive") { autoAccent = ""; autoAccent2 = ""; lastCover = ""; refreshTheme(); if (s.reactive) sampleAccent(); }
    if (k === "materialYou") applyWallPalette();
    if (k === "awake") applyWakeLock();
    if (k === "autoNight") checkNight();
    if (k === "lyricsSize" || k === "lyricsAlign" || k === "lyricsOffset") { applyLyricStyle(); lyr.active = -2; syncLyrics(); }
    if (k === "lyricsTranslate" || k === "lyricLang") {
      if (k === "lyricLang") clearLyricTranslations();
      if (s.lyricsTranslate) translateLyrics(); else clearLyricTranslations();
    }
    save(immediate);
    applyMods();
    tick();
  }

  ui.addEventListener("input", (e) => {
    const el = e.target, k = el.dataset.k;
    if (!k || el.tagName === "SELECT") return; // selects are handled on "change"
    if (el.type === "checkbox") s[k] = el.checked;
    else if (el.type === "range" || el.type === "number") s[k] = +el.value;
    else if (k === "customFont") {
      s[k] = el.value.replace(/[^\w \-,"']/g, "").slice(0, TEXT_KEYS.customFont);
      if (el.value !== s[k]) el.value = s[k];
    } else s[k] = el.value;
    if (HEX_KEYS.includes(k) && !HEX.test(s[k])) return;
    if (k === "customCss") s[k] = s[k].slice(0, TEXT_KEYS.customCss);
    afterChange(k, el.type === "range" || el.type === "color" || k === "customCss" || k === "customFont" ? false : true);
  });

  ui.addEventListener("change", (e) => {
    const el = e.target, k = el.dataset.k;
    if (k && el.tagName === "SELECT") { s[k] = el.value; afterChange(k, true); }
  });

  function loadPicture(file) {
    if (typeof createImageBitmap === "function") return createImageBitmap(file);
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file couldn't be read as a picture.")); };
      img.src = url;
    });
  }

  fileInput.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const img = await loadPicture(file);
      if (!img.width || !img.height) throw new Error("empty image");
      const scale = Math.min(1, 1920 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL("image/jpeg", 0.82);
      if (!WALL.test(dataUrl)) throw new Error("bad encoding");
      s.wall = dataUrl;
      fileInput.value = ""; // allow picking the same file again later
      note("");
      save(); applyMods(); tick(); applyWallPalette();
      toast("Wallpaper set.");
    } catch (_) { fileInput.value = ""; note("That file couldn't be read as a picture."); }
  });

  ui.addEventListener("click", (e) => {
    if (e.target.closest(".open")) panel.hidden = !panel.hidden;
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (!act) return;
    switch (act) {
      case "closepanel": panel.hidden = true; return;
      case "random": return randomLook();
      case "palette": panel.hidden = true; return openPalette();
      case "savesong": return saveCurrent();
      case "copysong": return copyCurrent();
      case "boss": return toggleBoss();
      case "shortcuts": return (help.hidden = false);
      case "report": return report();
      case "copysettings": return copySettings();
      case "undo": return undoLast();
      case "nowall": s.wall = ""; fileInput.value = ""; save(); applyMods(); tick(); applyWallPalette(); return;
      case "lyrics": panel.hidden = true; return openLyrics(false);
      case "reset": return resetAll();
    }
  });

  // ---------------------------------------------------------------------------
  // Night mode, wake lock, visibility, hotkeys
  // ---------------------------------------------------------------------------
  function refreshTheme() {
    paintTheme();
    lastAccent = ""; lastGlow = "";
    applyMods();
  }

  function checkNight() {
    const hour = new Date().getHours();
    const night = !!(s.on && s.autoNight && (hour >= 21 || hour < 7));
    if (night === nightOn) return;
    nightOn = night;
    refreshTheme(); tick();
    if (night) toast("Night theme on — cooler and dimmer until 07:00");
    else if (s.autoNight) toast("Day theme restored");
  }

  let wakeLock = null;
  async function applyWakeLock() {
    const want = !!(s.on && s.awake);
    try {
      if (want && !wakeLock && navigator.wakeLock?.request) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => { wakeLock = null; }, { once: true });
      } else if (!want && wakeLock) {
        const lock = wakeLock; wakeLock = null; await lock.release();
      }
    } catch (_) { wakeLock = null; }
  }

  document.addEventListener("visibilitychange", () => {
    if (!booted) return;
    if (!document.hidden) { applyWakeLock(); tick(); }
    else if (s.on && s.pauseHidden && Date.now() - movedAt < 3000) q('[data-testid="control-button-playpause"]')?.click();
  });

  const typing = (e) => {
    const t = e.target;
    return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
  };

  document.addEventListener("keydown", (e) => {
    if (!booted) return;
    if (e.ctrlKey && e.shiftKey && e.code === "KeyM") { e.preventDefault(); panel.hidden = !panel.hidden; return; }
    if (e.ctrlKey && !e.shiftKey && e.code === "KeyK") { e.preventDefault(); togglePalette(); return; }
    if (e.ctrlKey && e.shiftKey && (e.code === "KeyF" || e.code === "KeyZ")) { e.preventDefault(); toggleZen(); return; }
    if (e.ctrlKey && e.shiftKey && e.code === "KeyB") { e.preventDefault(); toggleBoss(); return; }
    if (e.ctrlKey && e.shiftKey && e.code === "KeyL") { e.preventDefault(); cycleLook(); return; }
    if (e.ctrlKey && e.shiftKey && e.code === "KeyS") { e.preventDefault(); saveCurrent(); return; }
    if (e.ctrlKey && e.shiftKey && e.code === "KeyH") { e.preventDefault(); show(); return; }
    if (e.ctrlKey && e.shiftKey && e.code === "KeyY") { e.preventDefault(); if (lyr.open) closeLyrics(); else openLyrics(false); return; }
    if (e.ctrlKey && e.shiftKey && e.code === "Space" && !typing(e)) { e.preventDefault(); clickCtl("playpause"); return; }
    if (e.ctrlKey && e.shiftKey && e.code === "ArrowRight" && !typing(e)) { e.preventDefault(); clickCtl("skip-forward"); return; }
    if (e.ctrlKey && e.shiftKey && e.code === "ArrowLeft" && !typing(e)) { e.preventDefault(); clickCtl("skip-back"); return; }
    if (e.key === "?" && !typing(e)) { e.preventDefault(); help.hidden = !help.hidden; return; }
    if (e.key === "Escape") {
      if (!palette.hidden) return closePalette();
      if (!help.hidden) { help.hidden = true; return; }
      if (!lyrEl.hidden) { if (lyr.full) setLyricsFull(false); else closeLyrics(); return; }
      panel.hidden = true;
      if (!zen.hidden) toggleZen();
      page_.hidden = true;
    }
  });

  // ---------------------------------------------------------------------------
  // Loops
  // ---------------------------------------------------------------------------
  function applyMods() {
    const v = view();
    const out = buildModCss(v);
    if (out !== lastModCss) { lastModCss = out; modStyle.textContent = out; }
    snow.hidden = !(v.on && v.snow);
    mini.hidden = !(v.on && v.mini);
    clock.hidden = !(v.on && v.clock);
    if (!(v.on && v.parallax && v.wall)) document.body.style.backgroundPosition = "";
    eq.style.height = `${v.visHeight}px`;
    eq.dataset.style = v.visStyle;
    page_.style.setProperty("--smod-a", v.accent);
    const n = MODS.filter(([k]) => s[k]).length;
    panelBadge.textContent = `${n} on`;
    modBadge.textContent = `${n} of ${MODS.length} active`;
  }
  let lastModCss = "";

  setInterval(() => {
    if (!booted) return;
    const host = q('[data-testid="search-input"]')?.closest("form")?.parentElement
      || q('[data-testid="global-nav-bar"]');
    if (host && mountedAt !== host) {
      open_.style.cssText = "";
      if (host.matches?.('[data-testid="global-nav-bar"]')) host.append(open_, clock);
      else host.after(open_, clock);
      mountedAt = host;
    } else if (!host) {
      mountedAt = null;
      if (!open_.isConnected) {
        open_.style.cssText = "position:fixed;top:8px;right:24px;z-index:99990";
        document.body.append(open_, clock);
      }
    }
    clock.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    checkNight();
    // Nothing visual while the window is hidden: saves battery and RAM.
    if (!document.hidden) { tick(); applyMods(); }
    if (!s.incognito) {
      const posSec = parseClock(q('[data-testid="playback-position"]')?.textContent || "");
      // Repeat-one keeps the title unchanged; a position jumping back means a new play.
      if (posSec >= 0 && lastPosSec > 10 && posSec + 2 < lastPosSec) counted = "";
      if (posSec >= 0) lastPosSec = posSec;
      if (s.on && s.stats && song && song !== counted && Date.now() - movedAt < 1800) {
        counted = song;
        const all = readStats(); all[song] = (all[song] || 0) + 1;
        const keys = Object.keys(all);
        if (keys.length > 50) for (const k of keys.sort((a, b) => all[a] - all[b]).slice(0, keys.length - 50)) delete all[k];
        writeJson(STATS, all);
      }
    }
    if (!document.hidden && !page_.hidden && currentTab === "stats") renderStats();
    if (sleepEnd) {
      if (Date.now() >= sleepEnd) {
        const wasPlaying = Date.now() - movedAt < 3000;
        sleepEnd = 0; updateSleepUi();
        if (wasPlaying) q('[data-testid="control-button-playpause"]')?.click();
        say("Sleep timer finished — playback paused.");
        toast("Sleep timer finished.");
      } else updateSleepUi();
    }
  }, 1000);

  let mountedAt = null;

  // Lyrics highlight updates 4x per second, but only while the lyrics panel is open.
  setInterval(() => { if (booted && lyr.open && !document.hidden) syncLyrics(); }, 250);

  setInterval(() => {
    if (!booted) return;
    const [title, artist] = playerText();
    if (!title) return;
    const playing = Date.now() - movedAt < 1800;
    if (playing && !s.incognito) {
      const mins = stored(minutesKey()) + 1;
      try { localStorage.setItem(minutesKey(), mins); } catch (_) {}
      if (s.goalMin > 0 && mins >= s.goalMin * 60) {
        let hit = "";
        try { hit = localStorage.getItem(GOAL_HIT) || ""; } catch (_) {}
        if (hit !== isoDay()) {
          try { localStorage.setItem(GOAL_HIT, isoDay()); } catch (_) {}
          toast(`Daily listening goal reached (${s.goalMin} min).`, { ms: 5000 });
        }
      }
      const prev = readJson(HISTORY, []);
      const next = pushHistory(Array.isArray(prev) ? prev : [], { title, artist });
      if (next !== prev) writeJson(HISTORY, next);
    }
    if (stopAfter && title !== stopAfter) {
      stopAfter = "";
      if (playing) q('[data-testid="control-button-playpause"]')?.click();
      return;
    }
    const key = `${title}|${artist}`;
    if (key !== lastSongKey) { lastSongKey = key; skipped = ""; }
    if (key === skipped) return;
    const list = (s.skips || "").toLowerCase().split("\n").map((t) => t.trim()).filter(Boolean);
    const listHit = [title, artist].some((t) => t && list.includes(t.toLowerCase()));
    const hiddenHit = readHidden().some((x) => x.title.toLowerCase() === title.toLowerCase());
    const pos = parseClock(q('[data-testid="playback-position"]')?.textContent || "");
    const previewHit = s.on && s.previewSkip > 0 && playing && pos >= s.previewSkip;
    if (!listHit && !hiddenHit && !previewHit) return;
    // Never skip more than 6 songs in 30 seconds, so a bad list can't run away.
    recent = recent.filter((t) => Date.now() - t < 30000);
    if (recent.length >= 6) return;
    skipped = key; recent.push(Date.now());
    q('[data-testid="control-button-skip-forward"]')?.click();
    if (previewHit) toast(`Preview skipped: ${title}`, { ms: 1400 });
  }, 1000);

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  document.head.append(base, theme, pageStyle, modStyle, overlayStyle);
  document.body.append(ui);
  booted = true;
  sync(); save(); applyMods(); tick();
  checkNight(); applyWakeLock(); applyWallPalette();
  if (s.on && s.splash && !s.lite) splash();
  if (!readJson(SEEN, false)) {
    writeJson(SEEN, true);
    setTimeout(() => toast("Tip: Ctrl+K runs commands, Ctrl+Shift+M opens settings", { ms: 6000 }), 3200);
  }
})();

// ---------------------------------------------------------------------------
// Friends tab: friends list and listen-together (the host's PC runs jam/host.js). Ctrl+Shift+J.
// ---------------------------------------------------------------------------
(function () {
  "use strict";
  if (typeof document === "undefined" || (typeof module === "object" && module.exports)) return;
  const STORE = "bleaktify-jam", NP = '[data-testid="now-playing-bar"]';
  const q = (sel) => document.querySelector(sel);
  let me = {};
  try { me = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (_) {}
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(me)); } catch (_) {} };

  const root = q('[data-pane="friends"]');
  if (!root) return;
  root.innerHTML = `<style>
[data-pane="friends"] :is(.row, .add) { display: flex; align-items: center; gap: 8px; margin: 6px 0; }
[data-pane="friends"] .row { padding: 8px 12px; border-radius: 10px; background: #ffffff10; }
[data-pane="friends"] .who { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
[data-pane="friends"] .who small { display: block; opacity: .65; }
[data-pane="friends"] :is(button, input) { font: inherit; color: inherit; background: #ffffff18; border: 1px solid #fff3; border-radius: 8px; padding: 6px 10px; }
[data-pane="friends"] button { cursor: pointer; }
</style><div data-j="body"></div><p data-j="msg" role="status"></p>`;
  const body = root.querySelector('[data-j="body"]');
  const msg = (t) => { root.querySelector('[data-j="msg"]').textContent = t || ""; };
  const tabBtn = q('[data-tab="friends"]');
  const el = (tag, text, parent = body) => { const n = document.createElement(tag); n.textContent = text; parent.append(n); return n; };
  const button = (text, fn, parent) => { const b = el("button", text, parent); b.type = "button"; b.onclick = fn; return b; };
  const input = (placeholder, value = "") => { const i = el("input", ""); i.placeholder = placeholder; i.value = value; i.onkeydown = (e) => e.stopPropagation(); return i; };

  // ---- Song ID: links first, then any attribute, then the data React keeps on the player bar ----
  const TRACK = /(?:spotify:track:|\/track\/)([A-Za-z0-9]{22})/;
  function trackIn(value, depth, seen) {
    if (typeof value === "string") {
      let text = value;
      try { text = decodeURIComponent(value); } catch (_) {}
      return TRACK.exec(text)?.[1] || "";
    }
    if (!value || typeof value !== "object" || depth < 1 || value.nodeType || seen.has(value)) return "";
    seen.add(value);
    for (const key of Object.keys(value).slice(0, 40)) {
      if (key.startsWith("_") || key === "children") continue;
      const found = trackIn(value[key], depth - 1, seen);
      if (found) return found;
    }
    return "";
  }
  function findTrack() {
    const widget = q(`${NP} [data-testid="now-playing-widget-v2"]`) || q(`${NP} [data-testid="now-playing-widget"]`) || q(NP);
    if (!widget) return "";
    const nodes = [widget, ...widget.querySelectorAll("*")];
    for (const node of nodes) {
      for (const attr of node.attributes || []) {
        const found = trackIn(attr.value, 0, new Set());
        if (found) return found;
      }
    }
    for (const node of nodes) {
      const key = Object.keys(node).find((k) => k.startsWith("__reactFiber$"));
      for (let fiber = key && node[key], up = 0; fiber && up < 25; fiber = fiber.return, up++) {
        const found = trackIn(fiber.memoizedProps, 4, new Set());
        if (found) return found;
      }
    }
    return "";
  }

  // ---- Player ----
  let lastText = "", changedAt = 0;
  function readPlayer() {
    const text = q('[data-testid="playback-position"]')?.textContent || "";
    if (text !== lastText) { if (lastText) changedAt = Date.now(); lastText = text; }
    const secs = text.split(":").reduce((a, p) => a * 60 + Number(p), 0) || 0;
    const playing = Date.now() - changedAt < 1500;
    const track = findTrack();
    const [title = "", artist = ""] = (q(`${NP} [data-testid="now-playing-widget-v2"]`)?.innerText || "").split("\n").filter(Boolean);
    return { track, title, artist, playing, pos: secs + (playing ? Math.min(1, (Date.now() - changedAt) / 1000) : 0) };
  }
  setInterval(readPlayer, 100);

  const toggle = () => q('[data-testid="control-button-playpause"]')?.click();
  function playTrack(id) {
    history.pushState({}, "", `/track/${id}`);
    dispatchEvent(new PopStateEvent("popstate", { state: {} }));
    let tries = 0;
    const wait = setInterval(() => {
      const btn = q('[data-testid="action-bar-row"] [data-testid="play-button"]');
      if (btn && tries > 3) { btn.click(); clearInterval(wait); holdUntil = Date.now() + 1800; }
      else if (++tries > 20) { clearInterval(wait); msg("Couldn't start the host's song."); }
    }, 250);
  }
  function seek(seconds) {
    const range = q('[data-testid="playback-progressbar"] input[type="range"]');
    if (range) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(range, String(Math.round(seconds * 1000)));
      for (const type of ["input", "change"]) range.dispatchEvent(new Event(type, { bubbles: true }));
      return;
    }
    const bar = q('[data-testid="playback-progressbar"] [data-testid="progress-bar"]');
    const total = (q('[data-testid="playback-duration"]')?.textContent || "").replace("-", "").split(":").reduce((a, p) => a * 60 + Number(p), 0);
    if (!bar || !total) return;
    const r = bar.getBoundingClientRect();
    const at = { bubbles: true, button: 0, clientX: r.left + r.width * Math.min(1, seconds / total), clientY: r.top + r.height / 2 };
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
      bar.dispatchEvent(new (type[0] === "p" ? PointerEvent : MouseEvent)(type, at));
    }
  }

  let holdUntil = 0, lag = 0; // lag: one-way network delay in seconds
  function follow(jam) {
    const host = jam.now, mine = readPlayer();
    if (!host || Date.now() < holdUntil) return;
    const target = host.pos + (host.playing ? jam.age + lag : 0);
    if (host.track !== mine.track) {
      if (!host.playing) return;
      playTrack(host.track); holdUntil = Date.now() + 7000;
    } else if (host.playing !== mine.playing) {
      toggle(); holdUntil = Date.now() + 3000;
    } else if (Math.abs(mine.pos - target) > 1.2) {
      seek(target + 0.3); // covers the time a seek takes holdUntil = Date.now() + 4000;
    }
  }

  // ---- Server ----
  // me = { name, tokens: { host: token }, host: "me" or a friend's invite key, server }
  const LOCAL = "http://127.0.0.1:8787";
  me.tokens ||= {};
  let link = "", note = "";
  async function call(op, extra = {}) {
    try {
      const res = await fetch(me.server, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op, token: me.tokens[me.host], ...extra }), signal: AbortSignal.timeout(5000) });
      const data = await res.json();
      if (data.signout) { delete me.tokens[me.host]; keep(); }
      msg(data.error || note);
      return data.error ? null : data;
    } catch (_) { msg(me.host === "me" ? "Press Start a jam to start your server." : "The host is offline. Ask for a new invite link."); return null; }
  }
  const act = async (op, extra) => { const d = await call(op, extra); if (d) draw(d); return d; };
  async function connect(host, server) {
    me.host = host; me.server = server; keep();
    if (!me.tokens[host]) {
      const d = await call("register", { name: me.name });
      if (!d) return false;
      me.tokens[host] = d.token; keep();
    }
    drawn = "";
    return true;
  }
  async function startJam() {
    note = ""; msg("Starting your jam. The first time can take a minute...");
    try {
      const res = await fetch("http://127.0.0.1:47831/jam", { method: "POST", signal: AbortSignal.timeout(120000) });
      const data = await res.json();
      if (!data.link) throw new Error(data.error);
      link = data.link;
    } catch (e) { return msg(`Couldn't start the server. Run Install.bat again, then retry. (${e.message})`); }
    if (await connect("me", LOCAL)) await act("host");
  }
  async function joinInvite(text) {
    const m = /^(https:\/\/[a-z0-9-]+\.trycloudflare\.com)\/?#([0-9a-f]{24})$/.exec(text.trim());
    if (!m) return msg("Paste the whole invite link.");
    if (await connect(m[2], m[1])) await act("invite", { invite: m[2] });
  }

  let drawn = "";
  function draw(d) {
    // Only rebuild when something visible changed, so typing isn't interrupted.
    const key = JSON.stringify([link, me.host, d && { ...d, jam: d.jam && { ...d.jam, age: 0, now: d.jam.now?.track }, friends: d.friends.map((f) => ({ ...f, now: f.now?.track })) }]);
    if (key === drawn) return;
    drawn = key;
    const typed = [...body.querySelectorAll("input")].map((i) => i.value);
    body.textContent = "";
    if (!me.name) {
      el("b", "Pick a name to start");
      const name = input("Your name");
      button("Save", () => { me.name = name.value.trim().slice(0, 24); keep(); drawn = ""; draw(null); });
      return;
    }
    const invite = input("Paste a friend's invite link", typed[0]);
    button("Join", () => joinInvite(invite.value));
    if (!d?.jam) button("Start a jam", startJam);
    if (!d) return;
    if (d.jam?.isHost && link) button("Copy invite link", () => navigator.clipboard.writeText(`${link}#${d.invite}`).then(() => msg("Copied. Send it to your friends."), () => msg(`${link}#${d.invite}`)));
    el("p", `Your friend code here: ${d.id}`);
    const code = input("Friend's code", typed[1]);
    button("Add friend", async () => { const d2 = await call("add", { id: code.value.trim() }); if (d2) { code.value = ""; msg("Request sent."); } });
    const person = (name, status) => {
      const row = el("div", ""); row.className = "row";
      const badge = el("span", [...name.replace(/^[●○] /, "")][0] || "?", row); badge.className = "avatar";
      const who = el("div", name, row); who.className = "who";
      el("small", status, who);
      return row;
    };
    for (const r of d.requests) {
      const row = person(r.name, "Wants to be friends");
      button("Accept", () => act("accept", { id: r.id }), row);
      button("Decline", () => act("decline", { id: r.id }), row);
    }
    if (d.jam) {
      const row = person(d.jam.isHost ? "Your jam" : `${d.jam.hostName}'s jam`, d.jam.members.join(", "));
      button(d.jam.isHost ? "End jam" : "Leave jam", () => act("leave"), row);
    }
    el("h3", `Friends (${d.friends.length})`);
    if (!d.friends.length) el("p", "No friends yet. Share your friend code or add theirs.");
    for (const f of [...d.friends].sort((x, y) => y.online - x.online || x.name.localeCompare(y.name))) {
      const status = !f.online ? "Offline" : f.now?.playing ? `${f.now.title} · ${f.now.artist}` : "Online";
      const row = person(`${f.online ? "●" : "○"} ${f.name}`, f.hosting ? `Jamming: ${status}` : status);
      if (f.hosting && d.jam?.host !== f.id) button("Join", () => act("join", { id: f.id }), row);
      button("Remove", () => act("remove", { id: f.id }), row);
    }
  }

  async function loop() {
    if (me.tokens[me.host]) {
      let now = readPlayer(), secret = false;
      try { secret = !!JSON.parse(localStorage.getItem("spotify-mod-settings")).incognito; } catch (_) {}
      const sent = Date.now();
      const d = await call("sync", { now: secret ? null : now });
      lag = Math.min(1.5, (Date.now() - sent) / 2000);
      if (d) {
        draw(d);
        tabBtn.textContent = d.requests.length ? `Friends (${d.requests.length})` : "Friends";
        if (d.jam && !d.jam.isHost) follow(d.jam);
        else if (d.jam && !now.track && now.title) msg("Can't read this song's ID, so guests can't follow it.");
        if (d.jam?.isHost && secret) msg("Private session is on, so guests can't follow you.");
      }
    }
    setTimeout(loop, 700);
  }
  draw(null);
  loop();
})();

// ---------------------------------------------------------------------------
// Gothic interface: one visual system over every Bleaktify screen.
// ---------------------------------------------------------------------------
(function () {
  "use strict";
  if (typeof document === "undefined" || (typeof module === "object" && module.exports)) return;
  const css = document.createElement("style");
  css.id = "smod-goth";
  css.textContent = `
:root { --g-ink: #0a0608; --g-panel: #140c10; --g-raise: #1e1218; --g-line: #5a1f2c; --g-red: #c8102e; --g-bone: #eee6e6; --g-dim: #a8949a; --g-serif: "Palatino Linotype", "Book Antiqua", Georgia, serif; }
body #smod-mods { --smod-a: var(--g-red); background: radial-gradient(ellipse at 50% -20%, #5c0a1a88, transparent 60%), linear-gradient(#0c0709fa, #050304fc); color: var(--g-bone); }
body #smod-mods .wrap { max-width: 1120px; display: grid; grid-template-columns: 190px minmax(0, 1fr); column-gap: 28px; align-content: start; }
body #smod-mods .wrap > header { grid-column: 1 / -1; border-bottom: 1px solid var(--g-line); padding-bottom: 16px; }
body #smod-mods .wrap > .tabs { grid-column: 1; grid-row: 2 / span 12; display: flex; flex-direction: column; align-items: stretch; align-self: start; position: sticky; top: 0; gap: 4px; margin: 0; padding: 0; background: none; border: 0; }
body #smod-mods .wrap > :not(header, .tabs) { grid-column: 2; }
body #smod-mods h1 { font-size: 0; } body #smod-mods h1::after { content: "𝔅𝔩𝔢𝔞𝔨𝔱𝔦𝔣𝔶"; font: 46px/1.1 "Cambria Math", "Segoe UI Symbol", serif; text-shadow: 0 3px 0 #4a000c, 0 0 24px #c8102e77; }
body #smod-mods .tab { text-align: left; padding: 12px 16px; border: 0; border-left: 3px solid transparent; border-radius: 0 8px 8px 0; background: none; color: var(--g-dim); font: 600 16px var(--g-serif); }
body #smod-mods .tab:hover { background: #ffffff0a; color: var(--g-bone); }
body #smod-mods .tab.is-on { border-left-color: var(--g-red); background: linear-gradient(90deg, #c8102e3d, transparent); color: #fff; }
body :is(#smod-mods .grid label, #smod-mods .card, #smod-mods .stat, #smod-mods .look-card, [data-pane="friends"] .row) { background: linear-gradient(160deg, var(--g-raise), var(--g-panel)) !important; border: 1px solid #ffffff12 !important; border-radius: 8px !important; box-shadow: inset 0 1px #ffffff0a, 0 8px 22px #0007; }
body :is(#smod-mods .grid label, #smod-mods .look-card):hover, body #smod-mods .grid label:has(input:checked), body #smod-mods .look-card.is-on { border-color: var(--g-red) !important; box-shadow: 0 0 18px #c8102e40; }
body #smod-mods .grid input[type=checkbox] { appearance: none; width: 38px; height: 22px; border-radius: 99px; border: 1px solid var(--g-line); background: radial-gradient(circle at 11px 50%, var(--g-dim) 7px, #000 8px); cursor: pointer; }
body #smod-mods .grid input[type=checkbox]:checked { background: radial-gradient(circle at 27px 50%, #fff 7px, var(--g-red) 8px); border-color: var(--g-red); }
body :is(#smod .panel, #smod-palette .box, #smod-help .box, #smod-lyrics .box, #smod-news, #smod-update, #smod-toasts .toast, #smod-mini) { background: linear-gradient(170deg, var(--g-raise), var(--g-ink)); color: var(--g-bone); border: 1px solid var(--g-line); border-radius: 10px; box-shadow: 0 0 0 4px #0008, 0 20px 60px #000d, 0 0 30px #c8102e26; }
body :is(#smod, #smod-mods, #smod-palette, #smod-help, #smod-lyrics, #smod-news, #smod-update) :is(h1, h2, h3, summary), body #smod-zen h1 { font-family: var(--g-serif); letter-spacing: .01em; }
body :is(#smod-mods, #smod .panel, #smod-help, #smod-news, #smod-update) :is(button:not(.tab, .look-card), select, textarea, input[type=text], input[type=number], input:not([type])) { background: #000a; color: var(--g-bone); border: 1px solid var(--g-line); border-radius: 6px; }
body :is(#smod-mods, #smod .panel, #smod-lyrics, #smod-news, #smod-update) button:not(.tab):hover { border-color: var(--g-red); box-shadow: 0 0 12px #c8102e55; }
body :is(#smod, #smod-mods, #smod-palette, #smod-help, #smod-lyrics, #smod-mini, #smod-zen) :focus-visible { outline: 2px solid #ff4d68; outline-offset: 2px; }
body #smod .open { background: radial-gradient(circle at 35% 30%, #d3263a, #3a0610); border-color: var(--g-red); }
body #smod-nav { background: linear-gradient(#d3263a, #7a0a1c) !important; color: #fff; font-family: var(--g-serif); }
body #smod-palette li.is-on { background: linear-gradient(90deg, #c8102e66, transparent); }
body #smod-lyrics .ln { font-family: var(--g-serif); } body #smod-lyrics .ln.on { color: #fff; text-shadow: 0 0 22px var(--g-red); }
body #smod-zen { background: #050203; } body #smod-zen .bg { filter: blur(60px) brightness(.3) saturate(.8) sepia(.4) hue-rotate(-40deg); }
body #smod-zen .art { box-shadow: 0 0 0 10px #000a, 0 0 0 12px var(--g-red), 0 0 90px #c8102e88; }
[data-pane="friends"] .avatar { flex: none; width: 36px; height: 36px; display: grid; place-content: center; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #d3263a, #2a0208); font: 700 16px var(--g-serif); }
@media (max-width: 720px) { body #smod-mods .wrap { display: block; } body #smod-mods .wrap > .tabs { flex-direction: row; overflow-x: auto; position: static; } }`;
  document.head.append(css);
})();

// Buttons for things that used to mean opening a file.
(function () {
  "use strict";
  if (typeof document === "undefined" || (typeof module === "object" && module.exports)) return;
  const pane = document.querySelector('#smod-mods [data-pane="tools"]');
  if (!pane) return;
  const row = document.createElement("p"), status = document.createElement("small");
  for (const [label, route] of [["Open floating player", "mini"], ["Repair or uninstall", "setup"]]) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.onclick = () => fetch(`http://127.0.0.1:47831/${route}`, { method: "POST" }).then((r) => { status.textContent = r.ok ? "Opening..." : "Run Install.bat once to enable this."; },
      () => { status.textContent = "Run Install.bat once to enable this."; });
    row.append(b, " ");
  }
  row.append(status);
  pane.prepend(row);
})();
