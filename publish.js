"use strict";
// Run through Publish.bat: sets up GitHub, picks the version number and pushes.
const fs = require("fs");
const { execFileSync } = require("child_process");
const readline = require("readline/promises");

const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: "inherit" });
const read = (cmd, ...args) => {
  try { return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); }
  catch (_) { return null; }
};
const ask = async (question) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return answer.trim().toLowerCase() === "y";
};

async function main() {
  if (read("gh", "auth", "status") === null) run("gh", "auth", "login", "--web", "--git-protocol", "https", "--scopes", "workflow");
  else run("gh", "auth", "refresh", "--hostname", "github.com", "--scopes", "workflow");
  run("gh", "auth", "setup-git");
  const user = read("gh", "api", "user", "--jq", ".login");
  if (!user) throw new Error("Couldn't read your GitHub username.");

  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  pkg.updateRepo ||= `${user}/spotify-mod`;
  const repo = pkg.updateRepo;

  const exists = read("gh", "repo", "view", repo) !== null;
  if (!exists) {
    if (!(await ask(`Create a PUBLIC repository ${repo}? Anyone can see these files. (y/n) `))) return;
    run("gh", "repo", "create", repo, "--public");
  }
  const before = pkg.version;
  // Keep raising the version until it is one that hasn't been released.
  while (exists && read("gh", "release", "view", `v${pkg.version}`, "--repo", repo) !== null) {
    const [a, b, c] = pkg.version.split(".").map(Number);
    pkg.version = `${a}.${b}.${c + 1}`;
  }
  fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");

  if (!fs.existsSync(".git")) run("git", "init");
  run("git", "checkout", "-B", "main");
  if (!read("git", "config", "user.name")) run("git", "config", "user.name", user);
  if (!read("git", "config", "user.email")) run("git", "config", "user.email", `${user}@users.noreply.github.com`);
  const url = `https://github.com/${repo}.git`;
  run("git", "remote", read("git", "remote", "get-url", "origin") ? "set-url" : "add", "origin", url);
  // A freshly unzipped folder has no history: build on what is already on GitHub.
  if (read("git", "rev-parse", "--verify", "HEAD") === null && read("git", "fetch", "origin", "main") !== null) {
    run("git", "reset", "origin/main");
  }

  run("git", "add", "-A");
  if (exists && pkg.version !== before && read("git", "diff", "--cached", "--name-only") === "package.json") {
    pkg.version = before;
    fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
    run("git", "reset", "-q");
    console.log(`\nNothing to publish: the files in ${process.cwd()} match GitHub.\nCopy your new files into this folder (or run Publish.bat from the new one).`);
    return;
  }
  console.log("\nChanges to upload:\n" + (read("git", "status", "--short") || "(none)"));
  if (!(await ask(`\nPublish version ${pkg.version} to everyone? (y/n) `))) return;
  run("git", "commit", "--allow-empty", "-m", `Version ${pkg.version}`);
  run("git", "push", "-u", "origin", "main");
  console.log(`\nSent. Check it here in a few minutes: https://github.com/${repo}/actions\nThen share this download: https://github.com/${repo}/releases/latest/download/Bleaktify-Setup.exe`);
}

main().catch((e) => { console.error(`\nStopped: ${e.message}`); process.exitCode = 1; });
