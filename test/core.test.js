"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const AdmZip = require("adm-zip");
const core = require("../lib/core");
const { fixture, htmlOf } = require("./helpers");

test("parseArgs supports --flag value, --flag=value, booleans, clamping and errors", () => {
  const spec = {
    path: { type: "string" },
    dim: { type: "number", min: 0, max: 1, default: 0.55 },
    restore: { type: "boolean", default: false },
  };
  const a = core.parseArgs(["--path", "C:\\Spotify", "--dim=0.2", "--restore"], spec);
  assert.deepEqual(a, { path: "C:\\Spotify", dim: 0.2, restore: true });
  assert.equal(core.parseArgs(["--dim", "9"], spec).dim, 1);
  assert.equal(core.parseArgs(["--dim", "-3"], spec).dim, 0);
  assert.equal(core.parseArgs(["--help"], spec).help, true);
  assert.throws(() => core.parseArgs(["--unknown"], spec), /Unknown option/);
  assert.throws(() => core.parseArgs(["--path"], spec), /needs a value/);
  assert.throws(() => core.parseArgs(["--dim", "abc"], spec), /needs a number/);
  assert.throws(() => core.parseArgs(["--restore=true"], spec), /doesn't take a value/);
});

test("findXpuiSpa accepts an install dir or a direct .spa path", () => {
  const f = fixture();
  try {
    assert.equal(core.findXpuiSpa(f.install), f.spaPath);
    assert.equal(core.findXpuiSpa(f.spaPath), f.spaPath);
    assert.throws(() => core.findXpuiSpa(path.join(f.root, "nope")), /No Apps/);
  } finally { f.cleanup(); }
});

test("buildInjectedCss handles dim, MIME types and missing files", () => {
  const f = fixture();
  try {
    const bg = path.join(f.root, "bg.jpg");
    fs.writeFileSync(bg, Buffer.from("fake-jpeg"));
    const css = core.buildInjectedCss({ bgPath: bg, dim: 0.3 });
    assert.match(css, /rgba\(0,0,0,0\.3\)/);
    assert.match(css, /data:image\/jpeg;base64,/);
    assert.equal(core.imageMime("svg"), "svg+xml");
    assert.throws(() => core.buildInjectedCss({ dim: 2 }), /between 0 and 1/);
    assert.throws(() => core.buildInjectedCss({ bgPath: path.join(f.root, "missing.jpg") }), /not found/);
    assert.throws(() => core.buildInjectedCss({ cssPath: path.join(f.root, "missing.css") }), /not found/);
  } finally { f.cleanup(); }
});

test("injectIntoIndexHtml is idempotent and preserves other zip entries", () => {
  const f = fixture();
  try {
    const zip = new AdmZip(f.spaPath);
    core.injectIntoIndexHtml(zip, "body { color: red }");
    core.injectIntoIndexHtml(zip, "body { color: blue }");
    core.writeZipAtomic(zip, f.spaPath);

    const html = htmlOf(f.spaPath);
    assert.equal(html.split(core.MARKER_BEGIN).length - 1, 1);
    assert.match(html, /body \{ color: blue \}/);
    assert.doesNotMatch(html, /color: red/);
    const check = new AdmZip(f.spaPath);
    assert.ok(check.getEntry(core.MOD_ASSET));
    assert.equal(check.readAsText("other.txt"), "keep me");
    assert.equal(core.isPatched(f.spaPath), true);
  } finally { f.cleanup(); }
});

test("stripInjection removes half-written injections", () => {
  const raw = `<head>${core.MARKER_BEGIN}<style>oops</head><body>ok</body>`;
  assert.equal(core.stripInjection(raw), "<head></head><body>ok</body>");
  assert.equal(core.stripInjection(`<head>${core.MARKER_END}</head>`), "<head></head>");
});

test("backupOnce, patch, restore and stock-refresh work end to end", () => {
  const f = fixture();
  try {
    const stock = fs.readFileSync(f.spaPath);
    assert.equal(core.backupOnce(f.spaPath).created, true);
    assert.deepEqual(fs.readFileSync(f.spaPath + ".bak"), stock);

    core.patch({ spaPath: f.spaPath, kill: false });
    assert.ok(htmlOf(f.spaPath).includes(core.MARKER_BEGIN));
    assert.equal(core.backupOnce(f.spaPath).created, false);
    assert.equal(fs.readFileSync(f.prefsPath, "utf8"), "existing=1\nui.hardware_acceleration=1\nui.track_rendering_mode=1\nstorage.size=0\n");

    const res = core.restore(f.spaPath);
    assert.equal(res.changed, true);
    assert.deepEqual(fs.readFileSync(f.spaPath), stock);
    assert.equal(core.restore(f.spaPath).changed, false); // already stock, no downgrade

    // Re-patch, then delete the backup: reconstruct stock instead of keeping a patched .bak.
    core.patch({ spaPath: f.spaPath, noPerf: true, kill: false });
    fs.rmSync(f.spaPath + ".bak");
    assert.equal(core.backupOnce(f.spaPath).reason, "reconstructed stock copy");
    assert.equal(core.isPatched(f.spaPath + ".bak"), false);
    assert.equal(new AdmZip(f.spaPath + ".bak").readAsText("other.txt"), "keep me");

    // Spotify updated to a fresh stock bundle: backup should be refreshed to match.
    fs.writeFileSync(f.spaPath, stock);
    core.backupOnce(f.spaPath);
    assert.equal(core.isPatched(f.spaPath + ".bak"), false);
    assert.equal(core.isPatched(f.spaPath), false);
  } finally { f.cleanup(); }
});

test("tweakPrefs reports a missing prefs file without throwing", () => {
  const f = fixture();
  try {
    fs.rmSync(f.prefsPath);
    assert.equal(core.tweakPrefs(f.install).ok, false);
  } finally { f.cleanup(); }
});
