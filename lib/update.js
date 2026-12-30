"use strict";
// Opt-in auto-update from GitHub Releases. Off until package.json has "updateRepo": "owner/name".
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const AdmZip = require("adm-zip");

// custom.css is left out on purpose so people keep their own edits.
const ALLOWED = /^(mod\.js|patch-spotify\.js|watch-and-repatch\.js|launch\.js|package\.json|Install\.bat|MiniPlayer\.(bat|ps1)|(lib|installer|jam|node_modules\/adm-zip)\/[\w./-]+)$/;
const newer = (a, b) => {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

/** Returns the new version if one was installed into dir, otherwise null. */
async function update(dir, get = fetch) {
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
  if (!/^[\w.-]+\/[\w.-]+$/.test(pkg.updateRepo || "")) return null;
  const request = async (url) => {
    const res = await get(url, { headers: { "User-Agent": "spotify-mod" }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`Update request failed (${res.status})`);
    return res;
  };
  const release = await (await request(`https://api.github.com/repos/${pkg.updateRepo}/releases/latest`)).json();
  const version = String(release.tag_name || "").replace(/^v/, "");
  if (!/^\d+\.\d+\.\d+$/.test(version) || !newer(version, pkg.version)) return null;
  const asset = (release.assets || []).find((a) => a.name === "spotify-mod.zip");
  if (!asset) throw new Error("Release has no spotify-mod.zip");
  const data = Buffer.from(await (await request(asset.browser_download_url)).arrayBuffer());
  if (asset.digest !== `sha256:${crypto.createHash("sha256").update(data).digest("hex")}`) {
    throw new Error("Update checksum mismatch");
  }

  const files = new Map();
  for (const entry of new AdmZip(data).getEntries()) {
    const name = entry.entryName.replace(/^spotify-mod\//, "");
    if (!entry.isDirectory && ALLOWED.test(name) && !name.split("/").includes("..")) files.set(name, entry.getData());
  }
  for (const need of ["mod.js", "package.json", "lib/core.js", "lib/update.js"]) {
    if (!files.has(need)) throw new Error(`Update is missing ${need}`);
  }
  // A release with a syntax error would break the updater itself, so refuse it.
  for (const [name, body] of files) if (name.endsWith(".js")) new vm.Script(body.toString("utf8"), { filename: name });
  const next = JSON.parse(files.get("package.json"));
  if (next.version !== version) throw new Error("Release tag and package.json version differ");
  files.set("package.json", Buffer.from(JSON.stringify({ ...next, updateRepo: pkg.updateRepo }, null, 2)));

  // package.json goes last, so an interrupted update is retried.
  const order = [...files.keys()].sort((a, b) => (a === "package.json") - (b === "package.json"));
  for (const name of order) {
    const target = path.join(dir, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(`${target}.tmp`, files.get(name));
    fs.renameSync(`${target}.tmp`, target);
  }
  return version;
}

module.exports = { update, newer };
