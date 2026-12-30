// Runs on the host's PC (inside the background updater): jam server + Cloudflare quick tunnel.
"use strict";
const fs = require("fs"), path = require("path"), { spawn } = require("child_process");
const { createServer } = require("./server");
const exe = path.join(__dirname, "cloudflared.exe");
const DOWNLOAD = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe";
let server, link;

async function open() {
  if (!server) {
    const s = createServer(path.join(__dirname, "jam-data.json"));
    await new Promise((ok, fail) => s.once("error", fail).listen(8787, "127.0.0.1", ok));
    server = s;
  }
  if (!fs.existsSync(exe)) {
    const res = await fetch(DOWNLOAD);
    if (!res.ok) throw new Error(`tunnel download failed (${res.status})`);
    fs.writeFileSync(exe + ".part", Buffer.from(await res.arrayBuffer()));
    fs.renameSync(exe + ".part", exe);
  }
  return new Promise((ok, fail) => {
    const t = spawn(exe, ["tunnel", "--url", "http://127.0.0.1:8787"], { windowsHide: true });
    const kill = () => t.kill();
    const timer = setTimeout(() => { kill(); fail(new Error("the tunnel timed out")); }, 30000);
    process.once("exit", kill);
    t.stderr.on("data", (c) => {
      const m = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/.exec(String(c));
      if (m) { clearTimeout(timer); ok(m[0]); }
    });
    t.on("error", fail);
    t.on("exit", () => { link = null; clearTimeout(timer); fail(new Error("the tunnel stopped")); });
  });
}

module.exports = () => (link ||= open().catch((e) => { link = null; throw e; }));
