"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");

// Isolate the installer's HOME and auto-detection directories before requiring it.
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "spotify-mod-server-"));
process.env.SPOTIFY_MOD_HOME = path.join(sandbox, "SpotifyMod");
process.env.APPDATA = path.join(sandbox, "AppData");
process.env.LOCALAPPDATA = path.join(sandbox, "LocalAppData");
const { createServer } = require("../installer/server");
const core = require("../lib/core");
const { fixture, htmlOf } = require("./helpers");

const get = (url, headers = {}) => fetch(url, { headers });
const post = (url, key, body) => fetch(url, {
  method: "POST",
  headers: { "x-key": key, "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

test("local installer serves UI, guards key/host and rejects bad paths", async () => {
  const { KEY, server, close } = createServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const ui = await get(base + "/");
    assert.equal(ui.status, 200);
    const page = await ui.text();
    assert.match(page, /<title>Bleaktify setup<\/title>/);
    assert.doesNotMatch(page, /https?:\/\//, "installer UI must be self-contained (no external assets)");
    for (const id of ["state", "detail", "watch", "perf", "path", "pathform", "install", "restore", "open", "prog", "msg", "badge", "version"]) {
      assert.match(page, new RegExp(`id="${id}"`), `installer UI is missing #${id}`);
    }

    assert.equal((await get(base + "/api/status")).status, 403);
    // fetch() refuses to override Host, so send a raw request to test DNS-rebinding protection.
    const hostile = await new Promise((resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port: server.address().port, path: "/api/status",
        headers: { host: "evil.example", "x-key": KEY } }, (res) => { res.resume(); resolve(res.statusCode); });
      req.on("error", reject);
      req.end();
    });
    assert.equal(hostile, 403);

    const status = await get(base + "/api/status", { "x-key": KEY });
    assert.equal(status.status, 200);
    const data = await status.json();
    assert.equal(data.dir, null);
    assert.equal(data.patched, false);
    assert.equal(typeof data.windows, "boolean");
    assert.match(data.version, /^\d+\.\d+\.\d+$/);

    const bad = await fetch(base + "/api/install", {
      method: "POST",
      headers: { "x-key": KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ path: 123 }),
    });
    assert.equal(bad.status, 400);

    const missing = await fetch(base + "/api/install", {
      method: "POST",
      headers: { "x-key": KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ path: path.join(sandbox, "does-not-exist") }),
    });
    assert.equal(missing.status, 500);
    assert.match((await missing.json()).error, /No Apps/);

    assert.equal((await get(base + "/api/nope", { "x-key": KEY })).status, 404);
  } finally {
    await close();
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
});

test("installer installs the runtime, patches and restores stock Spotify", async () => {
  const f = fixture();
  const home = process.env.SPOTIFY_MOD_HOME;
  const appData = process.env.APPDATA;
  const target = path.join(appData, "Spotify");
  fs.mkdirSync(appData, { recursive: true });
  fs.cpSync(f.install, target, { recursive: true });
  const spaPath = path.join(target, "Apps", "xpui.spa");
  const stock = fs.readFileSync(spaPath);
  const { KEY, server, close } = createServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const installed = await post(base + "/api/install", KEY, { watch: false, perf: true, path: target });
    assert.equal(installed.status, 200);
    assert.equal(core.isPatched(spaPath), true);
    assert.equal((await installed.json()).dir, target);
    for (const rel of ["patch-spotify.js", "watch-and-repatch.js", "mod.js", "lib/core.js", "node_modules/adm-zip/package.json"]) {
      assert.equal(fs.existsSync(path.join(home, rel)), true, `missing runtime file ${rel}`);
    }
    const config = JSON.parse(fs.readFileSync(path.join(home, "config.json"), "utf8"));
    assert.equal(config.dir, target);
    assert.ok(config.token);

    const restored = await post(base + "/api/restore", KEY, {});
    assert.equal(restored.status, 200);
    assert.deepEqual(fs.readFileSync(spaPath), stock);
    assert.equal(fs.existsSync(path.join(home, "config.json")), false);
  } finally {
    await close();
    f.cleanup();
  }
});
