"use strict";
/**
 * Shared core for the patcher, watcher and installer backend.
 * Everything here is plain Node.js + adm-zip so it can run from either the
 * source folder or the copy installed in %APPDATA%\SpotifyMod.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const AdmZip = require("adm-zip");

const MARKER_BEGIN = "<!-- SPOTIFY-MOD:BEGIN -->";
const MARKER_END = "<!-- SPOTIFY-MOD:END -->";
const INDEX_ENTRY = "index.html";
const MOD_ASSET = "spotify-mod.js";
const MOD_FILE = path.join(__dirname, "..", "mod.js");

// Documented user-facing prefs (the same kind of keys the Settings screen writes).
const PREF_DEFAULTS = {
  "ui.hardware_acceleration": "1",
  "ui.track_rendering_mode": "1", // smoother list virtualization
  "storage.size": "0",            // no local cache limit
};

function modHome() {
  return process.env.SPOTIFY_MOD_HOME ||
    path.join(process.env.APPDATA || path.join(os.homedir(), ".config"), "SpotifyMod");
}

/**
 * Parse CLI flags from a spec of { name: { type, default, min, max } }.
 * Supports both "--flag value" and "--flag=value".
 */
function parseArgs(argv, spec) {
  const out = {};
  for (const [name, def] of Object.entries(spec)) {
    if ("default" in def) out[name] = def.default;
  }
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    if (raw === "--help" || raw === "-h") {
      out.help = true;
      continue;
    }
    if (!raw.startsWith("--")) throw new Error(`Unexpected argument: ${raw} (try --help)`);
    const eq = raw.indexOf("=");
    const name = eq === -1 ? raw.slice(2) : raw.slice(2, eq);
    const def = spec[name];
    if (!def) throw new Error(`Unknown option: --${name} (try --help)`);

    if (def.type === "boolean") {
      if (eq !== -1) throw new Error(`--${name} doesn't take a value`);
      out[name] = true;
      continue;
    }
    const value = eq !== -1 ? raw.slice(eq + 1) : argv[++i];
    if (value === undefined || value === "" || (eq === -1 && value.startsWith("--"))) {
      throw new Error(`--${name} needs a value`);
    }
    if (def.type === "number") {
      const num = Number(value);
      if (!Number.isFinite(num)) throw new Error(`--${name} needs a number, got "${value}"`);
      out[name] = Math.min(def.max ?? Infinity, Math.max(def.min ?? -Infinity, num));
    } else {
      out[name] = value;
    }
  }
  return out;
}

function candidateInstallDirs() {
  const dirs = [];
  if (process.platform === "win32") {
    if (process.env.APPDATA) dirs.push(path.join(process.env.APPDATA, "Spotify"));
    if (process.env.LOCALAPPDATA) dirs.push(path.join(process.env.LOCALAPPDATA, "Spotify"));
  } else if (process.platform === "darwin") {
    dirs.push("/Applications/Spotify.app/Contents/Resources");
    if (os.homedir()) dirs.push(path.join(os.homedir(), "Library/Application Support/Spotify"));
  } else {
    dirs.push("/usr/share/spotify", "/opt/spotify");
    if (os.homedir()) dirs.push(path.join(os.homedir(), ".config/spotify"));
  }
  return [...new Set(dirs)];
}

const NOT_FOUND_HINT =
  "Couldn't auto-detect your Spotify install. Re-run with --path \"<folder containing Apps>\".\n" +
  "Typical Windows location: %APPDATA%\\Spotify\n" +
  "(Microsoft Store installs are sandboxed/code-signed and can't be patched this way.)";

/** Find Apps\xpui.spa from an explicit install dir, a direct .spa path, or auto-detect. */
function findXpuiSpa(explicitPath) {
  if (explicitPath) {
    const p = path.resolve(explicitPath);
    if (path.basename(p).toLowerCase() === "xpui.spa") {
      if (fs.existsSync(p)) return p;
      throw new Error(`No bundle found at ${p}`);
    }
    const direct = path.join(p, "Apps", "xpui.spa");
    if (fs.existsSync(direct)) return direct;
    throw new Error(`No Apps\\xpui.spa found under ${p}`);
  }
  for (const dir of candidateInstallDirs()) {
    const candidate = path.join(dir, "Apps", "xpui.spa");
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(NOT_FOUND_HINT);
}

function killSpotify() {
  try {
    if (process.platform === "win32") {
      execFileSync("taskkill", ["/IM", "Spotify.exe", "/F"], { stdio: "ignore", windowsHide: true });
    } else {
      execFileSync("pkill", ["-x", process.platform === "darwin" ? "Spotify" : "spotify"], { stdio: "ignore" });
    }
    return true;
  } catch (_) {
    return false; // not running — fine
  }
}

/** Write via a sibling temp file so a crash or disk-full never truncates the target. */
function atomicWriteFile(dest, data) {
  const tmp = `${dest}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  try {
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, dest);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

function atomicCopy(src, dest) {
  atomicWriteFile(dest, fs.readFileSync(src));
}

function writeZipAtomic(zip, spaPath) {
  const tmp = `${spaPath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  try {
    zip.writeZip(tmp);
    fs.renameSync(tmp, spaPath);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

function readIndexHtml(zip) {
  const entry = zip.getEntry(INDEX_ENTRY);
  if (!entry) return null;
  return zip.readAsText(entry);
}

function isPatched(spaPath) {
  try {
    const html = readIndexHtml(new AdmZip(spaPath));
    return !!html && html.includes(MARKER_BEGIN);
  } catch (_) {
    return false; // mid-write or locked — treat as unconfirmed, caller retries
  }
}

/** Remove our injected <style>/<script> block, including half-written injections. */
function stripInjection(html) {
  const begin = html.indexOf(MARKER_BEGIN);
  if (begin === -1) return html.replace(MARKER_END, "");
  const end = html.indexOf(MARKER_END, begin);
  if (end !== -1) return html.slice(0, begin) + html.slice(end + MARKER_END.length);
  const headEnd = html.indexOf("</head>", begin);
  return headEnd !== -1 ? html.slice(0, begin) + "</head>" + html.slice(headEnd + 7) : html.slice(0, begin);
}

/** MIME type for a data URI, covering common wallpaper formats. */
function imageMime(ext) {
  const map = { jpg: "jpeg", jpeg: "jpeg", png: "png", webp: "webp", gif: "gif", avif: "avif", svg: "svg+xml" };
  return map[ext] || "jpeg";
}

function buildInjectedCss({ cssPath, bgPath, dim = 0.55 } = {}) {
  if (!Number.isFinite(dim) || dim < 0 || dim > 1) {
    throw new Error("--dim must be a number between 0 and 1");
  }
  let css = `
:root {
  --mod-radius: 14px;
}
/* Rounded cards/art */
.main-card-card, .main-entityHeader-backgroundColor, .main-trackList-trackListRow {
  border-radius: var(--mod-radius) !important;
}
/* Custom background */
.Root__main-view, .Root__top-container {
  background-size: cover !important;
  background-position: center !important;
  background-attachment: fixed !important;
}
`;

  if (bgPath) {
    const resolved = path.resolve(bgPath);
    if (!fs.existsSync(resolved)) throw new Error(`Background image not found: ${resolved}`);
    const ext = (path.extname(resolved).slice(1) || "jpg").toLowerCase();
    const data = fs.readFileSync(resolved);
    css += `
.Root__main-view, .Root__top-container {
  background-image: linear-gradient(rgba(0,0,0,${dim}), rgba(0,0,0,${dim})), url("data:image/${imageMime(ext)};base64,${data.toString("base64")}") !important;
}
`;
  }

  if (cssPath) {
    const resolved = path.resolve(cssPath);
    if (!fs.existsSync(resolved)) throw new Error(`CSS file not found: ${resolved}`);
    css += "\n/* --- user custom.css --- */\n" + fs.readFileSync(resolved, "utf8");
  }
  return css;
}

/** Strip any prior injection and add our CSS + mod.js to index.html inside the zip. */
function injectIntoIndexHtml(zip, injectedCss, modPath = MOD_FILE) {
  const html = readIndexHtml(zip);
  if (html === null) {
    throw new Error("index.html not found inside xpui.spa — Spotify may have changed its bundle layout.");
  }
  const clean = stripInjection(html);
  if (!/<\/head>/i.test(clean)) {
    throw new Error("No </head> tag found in index.html — unexpected bundle format.");
  }
  const block =
    `${MARKER_BEGIN}\n<style id="spotify-mod-style">\n${injectedCss}\n</style>` +
    `\n<script defer src="${MOD_ASSET}"></script>\n${MARKER_END}\n</head>`;
  const updated = clean.replace(/<\/head>/i, () => block);
  zip.updateFile(zip.getEntry(INDEX_ENTRY), Buffer.from(updated, "utf8"));

  const mod = fs.readFileSync(modPath);
  if (zip.getEntry(MOD_ASSET)) zip.updateFile(MOD_ASSET, mod);
  else zip.addFile(MOD_ASSET, mod);
  return updated;
}

/**
 * Always keep an untouched stock backup at <spa>.bak.
 * If Spotify updated (current bundle is stock), refresh the backup so --restore
 * won't downgrade; if a patched bundle has no backup, rebuild stock from it.
 */
function backupOnce(spaPath) {
  const bak = spaPath + ".bak";
  const patched = isPatched(spaPath);
  if (!patched || !fs.existsSync(bak)) {
    if (!patched) {
      atomicCopy(spaPath, bak);
      return { path: bak, created: true, reason: "stock copy" };
    }
    const zip = new AdmZip(spaPath);
    const html = readIndexHtml(zip);
    if (html !== null) zip.updateFile(zip.getEntry(INDEX_ENTRY), Buffer.from(stripInjection(html), "utf8"));
    if (zip.getEntry(MOD_ASSET)) zip.deleteFile(MOD_ASSET);
    writeZipAtomic(zip, bak);
    return { path: bak, created: true, reason: "reconstructed stock copy" };
  }
  return { path: bak, created: false, reason: "kept existing backup" };
}

function restore(spaPath) {
  const bak = spaPath + ".bak";
  if (!fs.existsSync(bak)) throw new Error(`No backup found at ${bak} — nothing to restore.`);
  if (!isPatched(spaPath)) return { changed: false, message: "Spotify is already stock." };
  atomicCopy(bak, spaPath);
  return { changed: true, message: "Restored stock xpui.spa from backup." };
}

function tweakPrefs(installDir) {
  const prefsPath = path.join(installDir, "prefs");
  if (!fs.existsSync(prefsPath)) return { ok: false, message: `No prefs file at ${prefsPath}` };

  const lines = fs.readFileSync(prefsPath, "utf8").split(/\r?\n/).filter(Boolean);
  const map = new Map();
  for (const line of lines) {
    const i = line.indexOf("=");
    if (i > 0) map.set(line.slice(0, i), line.slice(i + 1));
  }
  let added = 0;
  for (const [k, v] of Object.entries(PREF_DEFAULTS)) {
    if (!map.has(k)) { map.set(k, v); added++; }
  }
  atomicWriteFile(prefsPath, [...map].map(([k, v]) => `${k}=${v}`).join("\n") + "\n");
  return { ok: true, path: prefsPath, added };
}

/** Full patch pipeline. Options: spaPath, cssPath, bgPath, dim, noPerf, kill, modPath, log. */
function patch(options) {
  const { spaPath, cssPath, bgPath, dim = 0.55, noPerf = false, kill = true, modPath = MOD_FILE, log = () => {} } = options;
  const installDir = path.dirname(path.dirname(spaPath));
  if (kill && killSpotify()) log("Closed running Spotify process.");

  const backup = backupOnce(spaPath);
  log(`Backup: ${backup.path} (${backup.reason})`);

  const zip = new AdmZip(spaPath);
  const css = buildInjectedCss({ cssPath, bgPath, dim });
  injectIntoIndexHtml(zip, css, modPath);
  writeZipAtomic(zip, spaPath);
  log("Patched xpui.spa with your theme.");

  if (!noPerf) {
    try {
      const prefs = tweakPrefs(installDir);
      log(prefs.ok ? `Updated prefs file: ${prefs.path}` : `Skipped prefs tweak (${prefs.message})`);
    } catch (e) {
      log(`Skipped prefs tweak (${e.message})`);
    }
  }
  return { spaPath, backup: backup.path };
}

/** Copy the runtime files the installer needs into HOME so it works standalone. */
function copyRuntime(destHome = modHome(), srcRoot = path.join(__dirname, "..")) {
  if (path.resolve(destHome) === path.resolve(srcRoot)) return; // already running from the installed copy
  fs.mkdirSync(path.join(destHome, "node_modules"), { recursive: true });
  for (const f of ["jam", "installer", "Install.bat", "MiniPlayer.bat", "MiniPlayer.ps1"]) {
    const from = path.join(srcRoot, f);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(destHome, f), { recursive: true });
  }
  for (const f of ["patch-spotify.js", "watch-and-repatch.js", "launch.js", "mod.js", "package.json"]) {
    fs.copyFileSync(path.join(srcRoot, f), path.join(destHome, f));
  }
  fs.cpSync(path.join(srcRoot, "lib"), path.join(destHome, "lib"), { recursive: true });
  fs.cpSync(path.dirname(require.resolve("adm-zip/package.json")),
    path.join(destHome, "node_modules", "adm-zip"), { recursive: true });
}

module.exports = {
  MARKER_BEGIN,
  MARKER_END,
  INDEX_ENTRY,
  MOD_ASSET,
  MOD_FILE,
  PREF_DEFAULTS,
  NOT_FOUND_HINT,
  modHome,
  parseArgs,
  candidateInstallDirs,
  findXpuiSpa,
  killSpotify,
  atomicWriteFile,
  atomicCopy,
  writeZipAtomic,
  readIndexHtml,
  isPatched,
  stripInjection,
  imageMime,
  buildInjectedCss,
  injectIntoIndexHtml,
  backupOnce,
  restore,
  tweakPrefs,
  patch,
  copyRuntime,
};
