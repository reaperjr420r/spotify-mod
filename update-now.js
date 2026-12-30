"use strict";
// Testing tool: update the installed copy right now and say what happened.
const fs = require("fs");
const path = require("path");
const cp = require("child_process");
const core = require("./lib/core");
const { update } = require("./lib/update");

async function main() {
  const home = core.modHome();
  const file = path.join(home, "package.json");
  if (!fs.existsSync(file)) throw new Error(`Nothing installed in ${home}. Run Install.bat first.`);
  const { version, updateRepo } = JSON.parse(fs.readFileSync(file, "utf8"));
  console.log(`Installed version: ${version}\nUpdate repo: ${updateRepo || "(blank)"}`);
  if (!updateRepo) throw new Error("This copy can never update. Run Publish.bat, then Install.bat from the same folder.");

  const res = await fetch(`https://api.github.com/repos/${updateRepo}/releases/latest`, { headers: { "User-Agent": "spotify-mod" } });
  if (res.status === 404) throw new Error("GitHub has no public release. Is the repo public, and did the Actions run get a green tick?");
  if (!res.ok) throw new Error(`GitHub said ${res.status}`);
  console.log(`Latest release: ${(await res.json()).tag_name}`);

  const next = await update(home);
  if (!next) { console.log("Nothing newer to install. Run Publish.bat and wait for the green tick."); return; }
  const spaPath = core.findXpuiSpa();
  core.patch({ spaPath, modPath: path.join(home, "mod.js"), log: console.log });
  const exe = path.join(path.dirname(path.dirname(spaPath)), "Spotify.exe");
  cp.spawn(exe, [], { detached: true, stdio: "ignore" }).on("error", () => console.log("Open Spotify yourself.")).unref();
  console.log(`Updated to ${next}.`);
}

main().catch((e) => { console.log(`\nProblem: ${e.message}`); process.exitCode = 1; });
