#!/usr/bin/env node
"use strict";
/**
 * watch-and-repatch.js — watches Apps\xpui.spa for Spotify auto-updates and
 * re-applies the patch automatically. Shares detection/patching with
 * patch-spotify.js via lib/core.js (no duplicated paths or marker strings).
 *
 *   node watch-and-repatch.js --css ./custom.css --bg ./my-background.jpg
 */

const fs = require("fs");
const path = require("path");
const core = require("./lib/core");

const SPEC = {
  path: { type: "string" },
  css: { type: "string" },
  bg: { type: "string" },
  dim: { type: "number", min: 0, max: 1, default: 0.55 },
  "no-perf": { type: "boolean", default: false },
  token: { type: "string" },
  interval: { type: "number", min: 1, max: 300, default: 5 }, // seconds
  quiet: { type: "boolean", default: false },
};

const HELP = `Usage: node watch-and-repatch.js [options]

  --path <dir|file>   Spotify folder containing Apps (or xpui.spa directly)
  --css <file>        Extra CSS file to inject
  --bg <file>         Background image embedded into the bundle
  --dim <0..1>        Dark overlay over --bg (default 0.55)
  --no-perf           Don't touch Spotify's prefs file
  --token <hex>       Exit when the installer's config.json token changes
  --interval <sec>    Poll interval, 1-300 seconds (default 5)
  --quiet             Only print errors
  -h, --help          Show this help
`;

const signature = (spaPath) => {
  const st = fs.statSync(spaPath);
  return `${st.mtimeMs}:${st.size}`;
};

function run(argv = process.argv.slice(2)) {
  const args = core.parseArgs(argv, SPEC);
  if (args.help) { process.stdout.write(HELP); return; }
  const log = args.quiet ? () => {} : (msg) => console.log(msg);
  const warn = (msg) => console.warn(msg);
  const spaPath = core.findXpuiSpa(args.path);
  const configPath = path.join(core.modHome(), "config.json");

  const stillWanted = () => {
    if (!args.token) return true;
    try {
      return JSON.parse(fs.readFileSync(configPath, "utf8")).token === args.token;
    } catch (_) {
      return false; // config removed (uninstalled or reinstalled) — stop this watcher
    }
  };

  log(`Watching: ${spaPath}`);
  log(`Checking every ${args.interval}s for Spotify updates that wipe the patch...`);

  let lastSignature = signature(spaPath);
  let changedAt = 1; // non-zero: the bundle still needs a check
  let busy = false;

  const stop = (code = 0) => {
    clearInterval(timer);
    process.exit(code);
  };
  const timer = setInterval(tick, args.interval * 1000);

  // Check for a new release at startup and every 5 minutes.
  let pending = false;
  let relaunch = false; // Spotify was open, so reopen it afterwards
  let kills = 0; // capped, so a failing patch can't close Spotify forever
  const cp = require("child_process");
  const exe = path.join(path.dirname(path.dirname(spaPath)), "Spotify.exe");
  const isRunning = () => {
    if (process.platform !== "win32") return false;
    try { return /spotify\.exe/i.test(cp.execFileSync("tasklist", ["/FI", "IMAGENAME eq Spotify.exe"], { encoding: "utf8", windowsHide: true })); }
    catch (_) { return false; }
  };
  const reopen = () => {
    if (relaunch) cp.spawn(exe, [], { detached: true, stdio: "ignore" }).on("error", (e) => warn(e.message)).unref();
    relaunch = false;
  };
  const applyUpdate = () => require("./lib/update").update(__dirname).then((version) => {
    if (!version) return null;
    log(`Updated to ${version} - re-patching...`);
    pending = true;
    kills = 0;
    changedAt = 1;
    return version;
  });
  let inflight = null; // one download at a time
  const requestUpdate = () => (inflight ||= applyUpdate().finally(() => { inflight = null; }));
  const checkUpdate = () => requestUpdate().catch((e) => warn(`Update check failed: ${e.message}`));
  checkUpdate();

  // Lets the button inside Spotify ask for a check. Local only, and only for Spotify's own page.
  const server = require("http").createServer((req, res) => {
    if (req.headers.origin !== "https://xpui.app.spotify.com" || !["/update", "/jam", "/mini", "/setup"].includes(req.url)) { res.writeHead(403); return res.end(); }
    res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    if (req.url === "/mini" || req.url === "/setup") {
      const [cmd, a] = req.url === "/mini"
        ? ["powershell", ["-NoProfile", "-STA", "-WindowStyle", "Hidden", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, "MiniPlayer.ps1")]]
        : [process.execPath, [path.join(__dirname, "installer", "server.js")]];
      cp.spawn(cmd, a, { detached: true, stdio: "ignore", windowsHide: true }).on("error", (e) => warn(e.message)).unref();
      return res.end("{}");
    }
    if (req.url === "/jam") {
      return Promise.resolve().then(() => require("./jam/host")()).then((link) => res.end(JSON.stringify({ link })),
        (e) => res.end(JSON.stringify({ error: e.message })));
    }
    requestUpdate().then((version) => res.end(JSON.stringify({ version })),
      (e) => res.end(JSON.stringify({ error: e.message })));
  });
  server.on("error", () => setTimeout(() => server.listen(47831, "127.0.0.1"), 5000));
  server.listen(47831, "127.0.0.1");
  setInterval(checkUpdate, 5 * 60 * 1000);
  process.on("SIGINT", () => stop(0));
  process.on("SIGTERM", () => stop(0));

  function tick() {
    if (!stillWanted()) return stop(0);
    if (busy) return;
    let stat;
    try {
      stat = fs.statSync(spaPath);
    } catch (_) {
      return; // mid-update, file briefly missing/locked
    }
    const sig = `${stat.mtimeMs}:${stat.size}`;
    if (sig !== lastSignature) {
      lastSignature = sig;
      changedAt = Date.now();
      return; // give the updater a moment to finish writing
    }
    if (!changedAt || Date.now() - changedAt < 1500) return; // nothing changed: skip reading the bundle
    if (!pending && core.isPatched(spaPath)) { changedAt = 0; return; }

    busy = true;
    const close = pending && kills < 3 && isRunning();
    if (close) { relaunch = true; kills++; }
    try {
      log("Detected an unpatched xpui.spa (likely a Spotify update) — re-patching...");
      core.patch({
        spaPath,
        cssPath: args.css,
        bgPath: args.bg,
        dim: args.dim,
        noPerf: args["no-perf"],
        kill: close, // only an update closes Spotify; otherwise retry if locked
        log,
      });
      lastSignature = signature(spaPath);
      changedAt = 0;
      if (pending) {
        reopen();
        // Restart so the new watcher code takes effect too.
        require("child_process").spawn(process.execPath, [__filename, ...argv],
          { detached: true, stdio: "ignore", windowsHide: true }).unref();
        stop(0);
      }
    } catch (e) {
      if (kills >= 3) reopen();
      warn(`Re-patch failed (${e.message}); will retry on the next check.`);
      changedAt = 1;
    } finally {
      busy = false;
    }
  }

  tick(); // patch right away if the bundle is currently unpatched
}

if (require.main === module) {
  try {
    run();
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = { run, SPEC, HELP };
