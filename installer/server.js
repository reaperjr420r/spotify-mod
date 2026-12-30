// Local-only installer backend. No dependencies beyond adm-zip (via lib/core).
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile, spawn } = require("child_process");
const core = require("../lib/core");

const VERSION = (() => {
  try { return String(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version || ""); }
  catch (_) { return ""; }
})();
const SRC = path.join(__dirname, "..");
const APPDATA = process.env.APPDATA || path.join(require("os").homedir(), ".config");
const HOME = core.modHome();
const STARTUP = path.join(APPDATA, "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "SpotifyMod.vbs");
const MAX_BODY = 1e4;

// Desktop and Start menu shortcuts that update before opening Spotify.
const SHORTCUTS = `$s=New-Object -ComObject WScript.Shell; foreach($d in 'Desktop','Programs'){$p=Join-Path ([Environment]::GetFolderPath($d)) 'Bleaktify.lnk';
if($env:BL_REMOVE){Remove-Item $p -ErrorAction SilentlyContinue}else{$l=$s.CreateShortcut($p); $l.TargetPath=$env:BL_NODE; $l.Arguments='"'+$env:BL_SCRIPT+'"'; $l.IconLocation=$env:BL_ICON; $l.Save()}}`;
const shortcuts = (dir, remove) => new Promise((done) => {
  if (process.platform !== "win32") return done();
  execFile("powershell", ["-NoProfile", "-Command", SHORTCUTS], { windowsHide: true, env: { ...process.env,
    BL_NODE: process.execPath, BL_SCRIPT: path.join(HOME, "launch.js"), BL_ICON: path.join(dir, "Spotify.exe"), BL_REMOVE: remove ? "1" : "" } }, () => done());
});

const readConfig = () => {
  try { return JSON.parse(fs.readFileSync(path.join(HOME, "config.json"), "utf8")); }
  catch (_) { return null; }
};

function findInstall(custom) {
  const spaPath = core.findXpuiSpa(typeof custom === "string" && custom.trim() ? custom.trim() : undefined);
  return path.dirname(path.dirname(spaPath));
}

const isPatched = (dir) => core.isPatched(path.join(dir, "Apps", "xpui.spa"));

const patch = (args) => new Promise((resolve, reject) => {
  execFile(process.execPath, [path.join(HOME, "patch-spotify.js"), ...args], (err, out, errOut) =>
    err ? reject(new Error(errOut.trim() || err.message)) : resolve(out.trim()));
});

async function install(o) {
  const dir = findInstall(o.path);
  core.copyRuntime(HOME, SRC);
  // Updates are delivered by the watcher, so it must run when auto-update is on.
  o.watch = true; // hosting a jam also runs in the watcher
  // Removing the config tells any older watcher to quit before we patch.
  fs.rmSync(path.join(HOME, "config.json"), { force: true });

  const args = ["--path", dir];
  if (!o.perf) args.push("--no-perf");
  const log = await patch(args);

  fs.rmSync(STARTUP, { force: true });
  const token = crypto.randomBytes(8).toString("hex");
  fs.writeFileSync(path.join(HOME, "config.json"), JSON.stringify({ dir, token, watch: !!o.watch, perf: !!o.perf }));
  await shortcuts(dir);

  if (o.watch) {
    const watch = [path.join(HOME, "watch-and-repatch.js"), ...args, "--token", token];
    spawn(process.execPath, watch, { detached: true, stdio: "ignore", windowsHide: true }).unref();
    if (process.platform === "win32") {
      // VBScript's doubled quotes: "" becomes one literal " in the Run command string,
      // so each argument ends up quoted for CreateObject("WScript.Shell").Run.
      const cmd = [process.execPath, ...watch].map((a) => `""${a}""`).join(" ");
      fs.mkdirSync(path.dirname(STARTUP), { recursive: true });
      fs.writeFileSync(STARTUP, "\ufeff" + `CreateObject("WScript.Shell").Run "${cmd}", 0, False\r\n`, "utf16le");
    }
  }
  return { log, dir, token };
}

async function restore(o) {
  const dir = findInstall(o.path || readConfig()?.dir);
  fs.rmSync(path.join(HOME, "config.json"), { force: true }); // stops the watcher
  fs.rmSync(STARTUP, { force: true });
  await shortcuts(dir, true);
  // Already stock (e.g. Spotify updated): copying the backup would downgrade it.
  if (!isPatched(dir)) return { log: "Spotify is already stock.", dir };
  core.copyRuntime(HOME, SRC);
  return { log: await patch(["--path", dir, "--restore"]), dir };
}

function createServer() {
  const KEY = crypto.randomBytes(16).toString("hex");
  let lastSeen = Date.now();
  let queue = Promise.resolve();
  // Serialize mutating requests so two clicks can't patch/restore at once.
  const serialize = (fn) => {
    const next = queue.then(fn, fn);
    queue = next.catch(() => {});
    return next;
  };

  const server = http.createServer(async (req, res) => {
    const send = (code, body, type = "application/json") => {
      res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
      res.end(type === "application/json" ? JSON.stringify(body) : body);
    };
    let url;
    try {
      url = new URL(req.url, "http://127.0.0.1");
    } catch (_) {
      return send(400, { error: "Bad request." });
    }
    // Host check protects local browsers from being tricked into hitting us.
    if (req.headers.host !== `127.0.0.1:${server.address().port}`) return send(403, {});

    if (req.method === "GET" && url.pathname === "/")
      return send(200, fs.readFileSync(path.join(__dirname, "ui.html")), "text/html; charset=utf-8");

    if (req.headers["x-key"] !== KEY) return send(403, { error: "Reopen the installer from Install.bat." });
    lastSeen = Date.now();

    try {
      if (url.pathname === "/api/status" && req.method === "GET") {
        const custom = url.searchParams.get("path") || undefined;
        let dir = null;
        try { dir = findInstall(custom); } catch (_) {}
        const patched = !!dir && isPatched(dir);
        return send(200, {
          dir,
          patched,
          watching: patched && !!readConfig()?.watch,
          windows: process.platform === "win32",
          version: VERSION,
        });
      }
      if (req.method !== "POST") return send(404, {});

      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY) throw new Error("Request too large.");
        chunks.push(chunk);
      }
      const raw = Buffer.concat(chunks).toString("utf8");
      const body = raw ? JSON.parse(raw) : {};
      if (body.path !== undefined && (typeof body.path !== "string" || body.path.length > 1000)) {
        return send(400, { error: "Invalid Spotify path." });
      }
      if (url.pathname === "/api/install") return send(200, await serialize(() => install(body)));
      if (url.pathname === "/api/restore") return send(200, await serialize(() => restore(body)));
      return send(404, {});
    } catch (e) {
      send(500, { error: e.message });
    }
  });

  // Exit a few minutes after the tab stops talking to us.
  const idleTimer = setInterval(() => { if (Date.now() - lastSeen > 180000) process.exit(0); }, 10000);
  const close = () => { clearInterval(idleTimer); return new Promise((r) => server.close(r)); };
  return { KEY, server, close };
}

if (require.main === module) {
  const { KEY, server } = createServer();
  server.listen(+process.env.PORT || 0, "127.0.0.1", () => {
    const url = `http://127.0.0.1:${server.address().port}/#${KEY}`;
    console.log(`Installer: ${url}`);
    if (process.platform === "win32") spawn("cmd", ["/c", "start", "", url], { stdio: "ignore" });
    else if (!process.env.NO_OPEN) spawn(process.platform === "darwin" ? "open" : "xdg-open", [url], { stdio: "ignore" }).on("error", () => {});
  });
}

module.exports = { createServer, install, restore, findInstall, isPatched };
