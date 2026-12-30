"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const AdmZip = require("adm-zip");
const { update } = require("../lib/update");

test("auto-update installs a verified newer release and rejects a bad checksum", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "smod-up-"));
  fs.mkdirSync(path.join(dir, "lib"));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ version: "1.0.0", updateRepo: "a/b" }));
  const zip = new AdmZip();
  for (const f of ["mod.js", "lib/core.js", "lib/update.js"]) zip.addFile(f, Buffer.from("// new"));
  zip.addFile("package.json", Buffer.from('{"version":"1.1.0"}'));
  const data = zip.toBuffer();
  const good = "sha256:" + crypto.createHash("sha256").update(data).digest("hex");
  const get = (digest) => async (url) => ({
    ok: true,
    json: async () => ({ tag_name: "v1.1.0", assets: [{ name: "spotify-mod.zip", browser_download_url: "zip", digest }] }),
    arrayBuffer: async () => data,
  });
  await assert.rejects(update(dir, get("sha256:bad")), /checksum/);
  assert.equal(fs.existsSync(path.join(dir, "mod.js")), false);
  assert.equal(await update(dir, get(good)), "1.1.0");
  assert.equal(fs.readFileSync(path.join(dir, "mod.js"), "utf8"), "// new");
  assert.equal(await update(dir, get(good)), null);
});
