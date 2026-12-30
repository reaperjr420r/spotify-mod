"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const AdmZip = require("adm-zip");

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "spotify-mod-test-"));
  const install = path.join(root, "Spotify");
  fs.mkdirSync(path.join(install, "Apps"), { recursive: true });
  const spaPath = path.join(install, "Apps", "xpui.spa");
  const zip = new AdmZip();
  zip.addFile("index.html", Buffer.from("<!doctype html><html><head><title>Spotify</title></head><body>stock</body></html>", "utf8"));
  zip.addFile("other.txt", Buffer.from("keep me", "utf8"));
  zip.writeZip(spaPath);
  fs.writeFileSync(path.join(install, "prefs"), "existing=1\n", "utf8");
  return {
    root,
    install,
    spaPath,
    prefsPath: path.join(install, "prefs"),
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

const htmlOf = (spaPath) => {
  const zip = new AdmZip(spaPath);
  return zip.readAsText("index.html");
};

module.exports = { fixture, htmlOf };
