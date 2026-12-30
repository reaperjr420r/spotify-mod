#!/usr/bin/env node
"use strict";
/**
 * patch-spotify.js — CLI for injecting your theme + mod.js into Spotify's
 * Apps\xpui.spa bundle. Re-runnable: detects existing injections and always
 * keeps an untouched stock backup at xpui.spa.bak.
 *
 *   node patch-spotify.js                     -> auto-detect + patch
 *   node patch-spotify.js --path "C:\..."      -> patch a specific install
 *   node patch-spotify.js --css custom.css --bg "C:\...\bg.jpg" --dim 0.55
 *   node patch-spotify.js --restore            -> restore stock xpui.spa
 */

const core = require("./lib/core");

const SPEC = {
  path: { type: "string" },
  css: { type: "string" },
  bg: { type: "string" },
  dim: { type: "number", min: 0, max: 1, default: 0.55 },
  "no-perf": { type: "boolean", default: false },
  restore: { type: "boolean", default: false },
  quiet: { type: "boolean", default: false },
};

const HELP = `Usage: node patch-spotify.js [options]

  --path <dir|file>   Spotify folder containing Apps (or xpui.spa directly)
  --css <file>        Extra CSS file to inject
  --bg <file>         Background image embedded into the bundle
  --dim <0..1>        Dark overlay over --bg (default 0.55)
  --no-perf           Don't touch Spotify's prefs file
  --restore           Restore stock xpui.spa from xpui.spa.bak
  --quiet             Only print errors
  -h, --help          Show this help
`;

function main(argv = process.argv.slice(2)) {
  const args = core.parseArgs(argv, SPEC);
  if (args.help) { process.stdout.write(HELP); return; }
  const log = args.quiet ? () => {} : (msg) => console.log(msg);
  const spaPath = core.findXpuiSpa(args.path);

  if (args.restore) {
    core.killSpotify();
    const res = core.restore(spaPath);
    log(res.message);
    return;
  }

  log(`Target bundle: ${spaPath}`);
  core.patch({
    spaPath,
    cssPath: args.css,
    bgPath: args.bg,
    dim: args.dim,
    noPerf: args["no-perf"],
    log,
  });
  log("\nDone. Launch Spotify normally — your theme should be live.");
  log("If a Spotify auto-update wipes this out, re-run this script or leave watch-and-repatch.js running.");
}

if (require.main === module) {
  try {
    main();
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = { main, SPEC, HELP };
