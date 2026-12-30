"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync, spawn } = require("child_process");
const AdmZip = require("adm-zip");
const core = require("../lib/core");
const { fixture, htmlOf } = require("./helpers");

const ROOT = path.join(__dirname, "..");
const cli = (file, args, env = {}) =>
  execFileSync(process.execPath, [path.join(ROOT, file), ...args], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });

test("patch-spotify.js CLI patches, re-patches cleanly and restores", () => {
  const f = fixture();
  try {
    const args = ["--path", f.install, "--css", path.join(ROOT, "custom.css"), "--no-perf", "--quiet"];
    cli("patch-spotify.js", args);
    assert.equal(core.isPatched(f.spaPath), true);
    assert.equal(fs.existsSync(f.spaPath + ".bak"), true);
    assert.equal(fs.readFileSync(f.prefsPath, "utf8"), "existing=1\n");
    assert.match(htmlOf(f.spaPath), /--mod-accent/);

    cli("patch-spotify.js", args);
    assert.equal(htmlOf(f.spaPath).split(core.MARKER_BEGIN).length - 1, 1);

    cli("patch-spotify.js", ["--path", f.install, "--restore", "--quiet"]);
    assert.equal(core.isPatched(f.spaPath), false);
  } finally { f.cleanup(); }
});

test("watch-and-repatch.js re-applies the patch after a simulated Spotify update", async () => {
  const f = fixture();
  const home = path.join(f.root, "SpotifyMod");
  const configPath = path.join(home, "config.json");
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify({ token: "testtoken" }));
  const stock = fs.readFileSync(f.spaPath);
  const child = spawn(process.execPath, [
    path.join(ROOT, "watch-and-repatch.js"),
    "--path", f.install, "--token", "testtoken", "--interval", "1", "--no-perf", "--quiet",
  ], { env: { ...process.env, SPOTIFY_MOD_HOME: home }, stdio: "ignore" });

  try {
    const waitFor = async (predicate, ms = 8000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (predicate()) return true;
        await new Promise((r) => setTimeout(r, 150));
      }
      return false;
    };
    assert.equal(await waitFor(() => core.isPatched(f.spaPath)), true, "initial patch");

    // Simulate Spotify's updater replacing Apps\xpui.spa with a stock bundle.
    const zip = new AdmZip();
    zip.addFile("index.html", Buffer.from("<!doctype html><html><head></head><body>fresh</body></html>", "utf8"));
    zip.writeZip(f.spaPath);
    fs.utimesSync(f.spaPath, new Date(Date.now() - 10000), new Date(Date.now() - 10000));
    assert.equal(core.isPatched(f.spaPath), false);

    assert.equal(await waitFor(() => core.isPatched(f.spaPath)), true, "re-patch after update");
  } finally {
    fs.rmSync(configPath, { force: true }); // watcher exits on its next tick
    await Promise.race([
      new Promise((r) => child.once("exit", r)),
      new Promise((r) => { child.kill(); r(); }),
    ]);
    f.cleanup();
  }
});
