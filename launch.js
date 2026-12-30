// The Bleaktify shortcut: check for updates, install them, then open Spotify.
"use strict";
const fs = require("fs"), path = require("path"), { spawn } = require("child_process");

(async () => {
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(path.join(__dirname, "config.json"), "utf8")); }
  catch (_) { throw new Error("Bleaktify isn't installed. Run Install.bat first."); }
  try {
    console.log("Checking for updates...");
    let version = null;
    try { version = await require("./lib/update").update(__dirname); }
    catch (e) { console.log(`Couldn't check for updates (${e.message}).`); }
    // Loaded after updating, so the new code is what runs.
    const installer = require("./installer/server");
    if (version || !installer.isPatched(cfg.dir)) {
      console.log(version ? `Installing version ${version}...` : "Spotify changed, reapplying Bleaktify...");
      await installer.install({ path: cfg.dir, perf: cfg.perf });
    }
  } catch (e) {
    console.log(`Update failed: ${e.message}`);
    await new Promise((r) => setTimeout(r, 6000));
  }
  console.log("Opening Spotify...");
  spawn(path.join(cfg.dir, "Spotify.exe"), [], { detached: true, stdio: "ignore" })
    .on("error", (e) => { console.log(e.message); process.exitCode = 1; }).unref();
})().catch((e) => { console.log(e.message); setTimeout(() => {}, 8000); });
