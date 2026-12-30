"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("../mod.js");

test("sanitizeSettings falls back to defaults on corrupted input", () => {
  assert.deepEqual(mod.sanitizeSettings(null), mod.DEF);
  assert.deepEqual(mod.sanitizeSettings("garbage"), mod.DEF);
  assert.deepEqual(mod.sanitizeSettings([]), mod.DEF);
});

test("sanitizeSettings validates colors, numbers, enums, wallpaper and skips", () => {
  const s = mod.sanitizeSettings({
    accent: "RED; } body { display:none",
    accent2: "#abc",
    dim: 999,
    blur: "abc",
    radius: -5,
    speed: 999,
    visHeight: 1,
    previewSkip: 500,
    font: "comic-sans",
    visStyle: "lasers",
    songFormat: "nope",
    wall: 'url("javascript:alert(1)")',
    skips: "x".repeat(9000),
    customCss: "y".repeat(50000),
    on: 0,
  });
  assert.equal(s.accent, mod.DEF.accent);
  assert.equal(s.accent2, mod.DEF.accent2);
  assert.equal(s.dim, 95);
  assert.equal(s.blur, mod.DEF.blur);
  assert.equal(s.radius, 0);
  assert.equal(s.speed, 200);
  assert.equal(s.visHeight, 12);
  assert.equal(s.previewSkip, 60);
  assert.equal(s.font, mod.DEF.font);
  assert.equal(s.visStyle, mod.DEF.visStyle);
  assert.equal(s.songFormat, mod.DEF.songFormat);
  assert.equal(s.wall, "");
  assert.equal(s.skips.length, 8000);
  assert.equal(s.customCss.length, 20000);
  assert.equal(s.on, false);

  const ok = mod.sanitizeSettings({
    accent: "#AABBCC",
    accent2: "#112233",
    grad: false,
    font: "serif",
    visStyle: "wave",
    songFormat: "artist-title",
    wall: "data:image/png;base64,iVBORw0KGgo=",
    dim: 42,
    previewSkip: 15,
  });
  assert.equal(ok.accent, "#aabbcc");
  assert.equal(ok.accent2, "#112233");
  assert.equal(ok.grad, false);
  assert.equal(ok.font, "serif");
  assert.equal(ok.visStyle, "wave");
  assert.equal(ok.songFormat, "artist-title");
  assert.equal(ok.wall, "data:image/png;base64,iVBORw0KGgo=");
  assert.equal(ok.dim, 42);
  assert.equal(ok.previewSkip, 15);
});

test("buildThemeCss respects on/off and only emits validated values", () => {
  assert.equal(mod.buildThemeCss(mod.sanitizeSettings({ on: false })), "");
  const s = mod.sanitizeSettings({ accent: "#123456", accent2: "#654321", dim: 40, radius: 10, anim: false });
  const css = mod.buildThemeCss(s);
  assert.match(css, /--text-bright-accent: #123456/);
  assert.match(css, /rgba\(14,13,20,0\.4\)/);
  assert.doesNotMatch(css, /smod-spin/);
});

test("buildThemeCss handles gradient, font, oled, slim, dense, speed, spin and custom css", () => {
  const s = mod.sanitizeSettings({
    accent: "#111111", accent2: "#222222", grad: true, font: "serif", oled: true,
    slim: true, dense: true, speed: 200, spin: false, anim: true, customCss: ".x{color:red}",
  });
  const css = mod.buildThemeCss(s);
  assert.match(css, /linear-gradient\(105deg, #111111, #222222\)/);
  assert.match(css, /font-family: Georgia/);
  assert.match(css, /background: #000 !important; \}/);
  assert.match(css, /border-radius: 18px/);
  assert.match(css, /height: 44px !important/);
  assert.match(css, /\.x\{color:red\}/);
  assert.doesNotMatch(css, /smod-spin/);
  assert.match(css, /transition: transform 0\.23s/);
  assert.match(mod.buildThemeCss(mod.sanitizeSettings({ grad: false, accent: "#abcdef" })), /background: #abcdef !important/);
});

test("mods and looks have valid defaults", () => {
  const keys = new Set(mod.MODS.map(([k]) => k));
  assert.equal(keys.size, mod.MODS.length);
  assert.ok(mod.MODS.length >= 20, "expected a rich mod list");
  for (const k of keys) assert.equal(typeof mod.DEF[k], "boolean", `missing default for ${k}`);
  assert.ok(Object.keys(mod.LOOKS).length >= 11);
  for (const [name, look] of Object.entries(mod.LOOKS)) {
    assert.match(look.accent, /^#[0-9a-f]{6}$/i, `bad accent in ${name}`);
    assert.match(look.accent2, /^#[0-9a-f]{6}$/i, `bad second accent in ${name}`);
    assert.deepEqual(mod.sanitizeSettings(look), { ...mod.DEF, ...look }, `invalid look ${name}`);
  }
});

test("buildModCss enables optional overlays only when theme is on", () => {
  const off = mod.buildModCss(mod.sanitizeSettings({ on: false, focus: true, quiet: true }));
  assert.doesNotMatch(off, /opacity: \.15|whats-new-feed-button/);
  const on = mod.buildModCss(mod.sanitizeSettings({ on: true, focus: true, quiet: true, grad: false, accent: "#00ff00" }));
  assert.match(on, /opacity: \.15/);
  assert.match(on, /whats-new-feed-button/);
  assert.match(on, /#00ff00/);
});

test("parseClock handles m:ss and h:mm:ss", () => {
  assert.equal(mod.parseClock("0:00"), 0);
  assert.equal(mod.parseClock("1:23"), 83);
  assert.equal(mod.parseClock("1:02:03"), 3723);
  assert.equal(mod.parseClock(""), -1);
  assert.equal(mod.parseClock("abc"), -1);
});

test("formatSong supports each format", () => {
  assert.equal(mod.formatSong("Song", "Artist", "title"), "Song");
  assert.equal(mod.formatSong("Song", "Artist", "title-artist"), "Song — Artist");
  assert.equal(mod.formatSong("Song", "Artist", "artist-title"), "Artist — Song");
  assert.equal(mod.formatSong("Song", "", "title-artist"), "Song");
  assert.equal(mod.formatSong("", "Artist", "title"), "");
});

test("hslToHex returns valid hex colors", () => {
  assert.equal(mod.hslToHex(0, 100, 50), "#ff0000");
  assert.equal(mod.hslToHex(120, 100, 50), "#00ff00");
  assert.equal(mod.hslToHex(240, 100, 50), "#0000ff");
  assert.match(mod.hslToHex(370, 80, 60), /^#[0-9a-f]{6}$/);
});

test("pickAccentFromPixels ignores greys and picks a vivid color", () => {
  const grey = new Uint8ClampedArray(64).fill(120);
  for (let i = 3; i < grey.length; i += 4) grey[i] = 255;
  assert.equal(mod.pickAccentFromPixels(grey), "");
  assert.equal(mod.pickAccentFromPixels(new Uint8ClampedArray()), "");
  const red = new Uint8ClampedArray([220, 30, 40, 255, 220, 30, 40, 255]);
  assert.equal(mod.pickAccentFromPixels(red), "#d01030");
});

test("pushHistory dedupes repeats and caps length", () => {
  let h = mod.pushHistory([], { title: "A", artist: "X" }, 1000);
  assert.equal(h.length, 1);
  const same = mod.pushHistory(h, { title: "A", artist: "X" }, 2000);
  assert.equal(same, h, "same song within 30 minutes should not duplicate");
  h = mod.pushHistory(h, { title: "B", artist: "Y" }, 3000);
  assert.deepEqual(h.map((x) => x.title), ["B", "A"]);
  h = mod.pushHistory(h, { title: "A", artist: "X" }, 1000 + 31 * 60000);
  assert.deepEqual(h.map((x) => x.title), ["A", "B", "A"]);
  let big = [];
  for (let i = 0; i < 150; i++) big = mod.pushHistory(big, { title: `T${i}`, artist: "Z" }, i * 1000000);
  assert.equal(big.length, 100);
  assert.equal(big[0].title, "T149");
});

test("sanitizeSettings validates the new lyrics, font, sorting and accessibility fields", () => {
  const bad = mod.sanitizeSettings({
    customFont: "Arial; } body { display:none }",
    lyricsSize: 999, lyricsOffset: -99999, lyricsAlign: "right", lyricLang: "xx",
    savedSort: "bogus", lyricsTranslate: 0, lite: "truthy", hc: 0,
    materialYou: 1, artPulse: 1, incognito: 0,
  });
  assert.equal(bad.customFont, "");
  assert.equal(bad.lyricsSize, 44);
  assert.equal(bad.lyricsOffset, -5000);
  assert.equal(bad.lyricsAlign, "center");
  assert.equal(bad.lyricLang, "es");
  assert.equal(bad.savedSort, "recent");
  assert.equal(bad.lyricsTranslate, false);
  assert.equal(bad.lite, true);
  assert.equal(bad.hc, false);
  assert.equal(bad.materialYou, true);
  assert.equal(bad.artPulse, true);
  assert.equal(bad.incognito, false);

  const ok = mod.sanitizeSettings({
    customFont: '  "Comic Sans MS", cursive  ', lyricsSize: 30, lyricsOffset: 250,
    lyricsAlign: "left", lyricLang: "ja", savedSort: "artist", lyricsTranslate: true,
  });
  assert.equal(ok.customFont, '"Comic Sans MS", cursive');
  assert.equal(ok.lyricsSize, 30);
  assert.equal(ok.lyricsOffset, 250);
  assert.equal(ok.lyricsAlign, "left");
  assert.equal(ok.lyricLang, "ja");
  assert.equal(ok.savedSort, "artist");
  assert.equal(ok.lyricsTranslate, true);
  assert.equal(mod.sanitizeSettings({ customFont: 123 }).customFont, "");
  assert.equal(mod.LANG_NAMES[ok.lyricLang], "Japanese");
});

test("buildThemeCss supports custom font, high contrast and art pulse", () => {
  const font = mod.buildThemeCss(mod.sanitizeSettings({ customFont: "Comic Sans MS" }));
  assert.match(font, /font-family: Comic Sans MS, /);
  assert.doesNotMatch(mod.buildThemeCss(mod.sanitizeSettings({})), /--text-base: #ffffff/);

  const hc = mod.buildThemeCss(mod.sanitizeSettings({ hc: true, accent: "#ffcc00" }));
  assert.match(hc, /--text-base: #ffffff !important/);
  assert.match(hc, /outline: 3px solid #ffcc00 !important/);

  const pulseOn = mod.buildModCss(mod.sanitizeSettings({ on: true, artPulse: true }));
  assert.match(pulseOn, /@keyframes smod-pulse/);
  assert.match(pulseOn, /prefers-reduced-motion: no-preference/);
  assert.doesNotMatch(mod.buildModCss(mod.sanitizeSettings({ on: true, artPulse: false })), /smod-pulse/);
  assert.doesNotMatch(mod.buildModCss(mod.sanitizeSettings({ on: false, artPulse: true })), /smod-pulse/);
});

test("looks include the colorblind-safe and high-contrast options", () => {
  assert.equal(mod.LOOKS.Okabe.accent, "#0072b2");
  assert.equal(mod.LOOKS.Okabe.accent2, "#e69f00");
  assert.equal(mod.LOOKS.Contrast.oled, true);
  assert.deepEqual(mod.sanitizeSettings(mod.LOOKS.Contrast), { ...mod.DEF, ...mod.LOOKS.Contrast });
  assert.equal(mod.MODS.find(([k]) => k === "lite")[0], "lite");
  assert.equal(mod.MODS.find(([k]) => k === "incognito")[0], "incognito");
});

test("parseLrc reads timestamps, multiple stamps, word tags and offset", () => {
  const lrc = [
    "[ar:Some Artist]", "[ti:Some Title]", "[offset:+500]",
    "[00:01.00][00:10.5] Chorus <00:02.00>line",
    "[00:05.234] Second",
    "[00:05.234] Same time",
    "[00:20] Last",
    "[00:30.00]",
    "not a lyric line",
  ].join("\r\n");
  const lines = mod.parseLrc(lrc);
  assert.deepEqual(lines, [
    { t: 0.5, text: "Chorus line" },
    { t: 4.734, text: "Second Same time" },
    { t: 10, text: "Chorus line" },
    { t: 19.5, text: "Last" },
  ]);
});

test("parseLrc honours negative offsets and clamps at zero, and handles empty input", () => {
  const lines = mod.parseLrc("[offset:-1000]\n[00:00.20] Opening\n[00:05.00] Later");
  assert.deepEqual(lines, [{ t: 1.2, text: "Opening" }, { t: 6, text: "Later" }]);
  assert.deepEqual(mod.parseLrc("[offset:5000]\n[00:01.00] Early"), [{ t: 0, text: "Early" }]);
  assert.deepEqual(mod.parseLrc(""), []);
  assert.deepEqual(mod.parseLrc(null), []);
  assert.deepEqual(mod.parsePlainLyrics("  First \r\n\r\nSecond\n "), [{ t: -1, text: "First" }, { t: -1, text: "Second" }]);
});

test("lyricIndexAt finds the active line by binary search", () => {
  const lines = [{ t: 1, text: "a" }, { t: 3, text: "b" }, { t: 5, text: "c" }];
  assert.equal(mod.lyricIndexAt(lines, -1), -1);
  assert.equal(mod.lyricIndexAt(lines, 0.99), -1);
  assert.equal(mod.lyricIndexAt(lines, 1), 0);
  assert.equal(mod.lyricIndexAt(lines, 2.99), 0);
  assert.equal(mod.lyricIndexAt(lines, 3), 1);
  assert.equal(mod.lyricIndexAt(lines, 5), 2);
  assert.equal(mod.lyricIndexAt(lines, 999), 2);
  assert.equal(mod.lyricIndexAt([], 2), -1);
  assert.equal(mod.lyricIndexAt(lines, NaN), -1);
});

test("pickPaletteFromPixels returns a dominant and a contrasting color", () => {
  const px = [];
  for (let i = 0; i < 10; i++) px.push(220, 30, 40, 255);
  for (let i = 0; i < 3; i++) px.push(30, 60, 220, 255);
  const pal = mod.pickPaletteFromPixels(new Uint8ClampedArray(px));
  assert.equal(pal.accent, "#d01030");
  assert.equal(pal.accent2, "#1030d0");

  const single = mod.pickPaletteFromPixels(new Uint8ClampedArray([220, 30, 40, 255, 220, 30, 40, 255]));
  assert.equal(single.accent, "#d01030");
  assert.equal(single.accent2, single.accent);

  const grey = new Uint8ClampedArray(32);
  for (let i = 3; i < grey.length; i += 4) grey[i] = 255;
  assert.deepEqual(mod.pickPaletteFromPixels(grey), { accent: "", accent2: "" });
  assert.deepEqual(mod.pickPaletteFromPixels(new Uint8ClampedArray()), { accent: "", accent2: "" });
});

test("decodeEntities decodes the common HTML entities and leaves unknown ones", () => {
  assert.equal(
    mod.decodeEntities("Tom &amp; Jerry &lt;3 &quot;hi&quot; &#65; &#x42; &nbsp; &bogus;"),
    'Tom & Jerry <3 "hi" A B   &bogus;',
  );
  assert.equal(mod.decodeEntities(null), "");
});

test("daily goal setting is clamped and new looks are valid", () => {
  assert.equal(mod.sanitizeSettings({ goalMin: -20 }).goalMin, 0);
  assert.equal(mod.sanitizeSettings({ goalMin: 9999 }).goalMin, 600);
  assert.equal(mod.sanitizeSettings({ goalMin: "75.6" }).goalMin, 76);
  assert.equal(mod.sanitizeSettings({ goalMin: "abc" }).goalMin, 0);
  assert.equal(mod.DEF.goalMin, 0);
  assert.equal(mod.LOOKS.Nord.accent, "#88c0d0");
  assert.equal(mod.LOOKS.Spotify.accent, "#1ed760");
  for (const name of ["Nord", "Spotify"]) {
    assert.deepEqual(mod.sanitizeSettings(mod.LOOKS[name]), { ...mod.DEF, ...mod.LOOKS[name] }, `invalid look ${name}`);
  }
});

test("isoDay formats local dates and streakFromDays counts consecutive days", () => {
  assert.equal(mod.isoDay(new Date(2026, 11, 30)), "2026-12-30");
  assert.equal(mod.isoDay(new Date(2026, 0, 5)), "2026-01-05");
  // today already listened
  assert.equal(mod.streakFromDays(["2026-12-28", "2026-12-29", "2026-12-30"], "2026-12-30"), 3);
  // today not listened yet: yesterday's streak still counts
  assert.equal(mod.streakFromDays(["2026-12-28", "2026-12-29"], "2026-12-30"), 2);
  assert.equal(mod.streakFromDays(["2026-12-30"], "2026-12-30"), 1);
  // gap breaks the streak
  assert.equal(mod.streakFromDays(["2026-12-27", "2026-12-28"], "2026-12-30"), 0);
  // future days don't count; month and year boundaries do
  assert.equal(mod.streakFromDays(["2026-12-31", "2026-12-30"], "2026-12-30"), 1);
  assert.equal(mod.streakFromDays(["2026-11-30", "2026-12-01"], "2026-12-01"), 2);
  assert.equal(mod.streakFromDays(["2025-12-31", "2026-01-01"], "2026-01-01"), 2);
  assert.equal(mod.streakFromDays([], "2026-12-30"), 0);
  assert.equal(mod.streakFromDays(null, "2026-12-30"), 0);
  assert.equal(mod.streakFromDays(["2026-12-30"], "not-a-date"), 0);
});

test("goalProgress returns a clamped percentage and 0 without a goal", () => {
  assert.equal(mod.goalProgress(30, 60), 50);
  assert.equal(mod.goalProgress(0, 60), 0);
  assert.equal(mod.goalProgress(90, 60), 100);
  assert.equal(mod.goalProgress(30, 0), 0);
  assert.equal(mod.goalProgress(30, -5), 0);
  assert.equal(mod.goalProgress(-10, 60), 0);
  assert.equal(mod.goalProgress("abc", 60), 0);
  assert.equal(mod.goalProgress(20, 30), 67);
});

test("buildBackup, parseBackup and cleanBackup validate full backups", () => {
  const text = mod.buildBackup({
    settings: { accent: "#112233", wall: "data:image/png;base64,iVBORw0KGgo=", on: true },
    saved: [{ title: "Alpha", artist: "Zed", at: 5 }, { title: "  " }, { nope: 1 }],
    hidden: [{ title: "Hidden One", artist: "" }],
    history: [{ title: "Played", artist: "Someone", at: 123 }],
    stats: { Played: 3, Bad: -1, Nope: "x", Zero: 0 },
    minutes: { "2026-12-29": 12.4, "2026-12-30": 99999, "bad-key": 5, "2026-12-28": -3 },
  }, 1700000000000);
  const parsed = mod.parseBackup(text);
  assert.ok(parsed);
  assert.equal(parsed.bleaktify, 1);
  assert.equal(parsed.saved.length, 1);
  assert.deepEqual(parsed.saved[0], { title: "Alpha", artist: "Zed", at: 5 });
  assert.deepEqual(parsed.hidden, [{ title: "Hidden One", artist: "", at: 0 }]);
  assert.deepEqual(parsed.stats, { Played: 3 });
  assert.deepEqual(parsed.minutes, { "2026-12-29": 12, "2026-12-30": 1440 });
  assert.equal("wall" in parsed.settings, false, "wallpaper is stripped from backups");
  assert.equal(parsed.settings.accent, "#112233");

  assert.equal(mod.parseBackup("not json"), null);
  assert.equal(mod.parseBackup("[]"), null);
  assert.equal(mod.parseBackup(JSON.stringify({ accent: "#112233" })), null, "plain settings backups aren't full backups");
  assert.equal(mod.cleanBackup({ bleaktify: 2 }), null);
  assert.equal(mod.cleanBackup(null), null);
  const minimal = mod.cleanBackup({ bleaktify: 1 });
  assert.ok(minimal);
  assert.equal("settings" in minimal, false);
  assert.deepEqual(minimal.saved, []);
  assert.deepEqual(minimal.minutes, {});
  // list lengths are capped
  const many = Array.from({ length: 600 }, (_, i) => ({ title: `Song ${i}`, artist: "A" }));
  assert.equal(mod.cleanBackup({ bleaktify: 1, saved: many }).saved.length, 500);
});

test("parseSongList reads Title — Artist lines and plain titles", () => {
  const list = mod.parseSongList("Alpha — Zed\nBeta - Two\nGamma\n\n  Delta – Four  \nTwenty-one Pilots - Band");
  assert.deepEqual(list, [
    { title: "Alpha", artist: "Zed" },
    { title: "Beta", artist: "Two" },
    { title: "Gamma", artist: "" },
    { title: "Delta", artist: "Four" },
    { title: "Twenty-one Pilots", artist: "Band" },
  ]);
  assert.equal(mod.parseSongList(Array.from({ length: 600 }, (_, i) => `Song ${i} - Artist`).join("\n")).length, 500);
  assert.deepEqual(mod.parseSongList(""), []);
  assert.deepEqual(mod.parseSongList(undefined), []);
});
