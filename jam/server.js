// Bleaktify Jam relay: friends, presence and host playback state. No audio passes through.
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");

function createServer(file) {
  let users = {};
  try { users = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const live = {}; // id -> { seen, now, at, hosting, jam }
  const save = () => file && fs.writeFileSync(file, JSON.stringify(users));
  const online = (id) => !!live[id] && Date.now() - live[id].seen < 8000;
  const state = (id) => (live[id] ||= { seen: 0, now: null, at: 0, hosting: false, jam: "" });
  const clean = (n) => n && /^[A-Za-z0-9]{22}$/.test(n.track) ? {
    track: n.track, title: String(n.title || "").slice(0, 120), artist: String(n.artist || "").slice(0, 120),
    pos: Math.max(0, +n.pos || 0), playing: !!n.playing } : null;

  function handle(b) {
    if (b.op === "register") {
      const name = String(b.name || "").trim().slice(0, 24);
      if (!name || Object.keys(users).length >= 500) return { error: "Can't register that name." };
      const id = crypto.randomBytes(4).toString("hex"), token = crypto.randomBytes(24).toString("hex");
      users[id] = { name, token, invite: crypto.randomBytes(12).toString("hex"), friends: [], requests: [] };
      save();
      return { id, token };
    }
    const id = Object.keys(users).find((k) => users[k].token === b.token);
    if (!id) return { error: "Unknown account.", signout: true };
    const me = users[id], my = state(id), other = String(b.id || "").toLowerCase();
    const them = Object.hasOwn(users, other) ? users[other] : null;
    my.seen = Date.now();

    if (b.op === "add") {
      if (!them || other === id) return { error: "No one has that friend code." };
      if (!me.friends.includes(other) && !them.requests.includes(id)) them.requests.push(id);
      save();
    } else if (b.op === "accept" || b.op === "decline") {
      if (!them || !me.requests.includes(other)) return { error: "No such request." };
      me.requests = me.requests.filter((x) => x !== other);
      them.requests = them.requests.filter((x) => x !== id);
      if (b.op === "accept") { me.friends.push(other); them.friends.push(id); }
      save();
    } else if (b.op === "remove" && them) {
      me.friends = me.friends.filter((x) => x !== other);
      them.friends = them.friends.filter((x) => x !== id);
      if (my.jam === other) my.jam = "";
      if (state(other).jam === id) state(other).jam = "";
      save();
    } else if (b.op === "invite") {
      const host = Object.keys(users).find((k) => users[k].invite === b.invite);
      if (!host || host === id) return { error: "That invite doesn't work." };
      if (!me.friends.includes(host)) { me.friends.push(host); users[host].friends.push(id); save(); }
      if (state(host).hosting) { my.jam = host; my.hosting = false; }
    } else if (b.op === "host") {
      my.hosting = true; my.jam = "";
    } else if (b.op === "join") {
      if (!me.friends.includes(other) || !online(other) || !state(other).hosting) return { error: "That jam isn't open." };
      my.jam = other; my.hosting = false;
    } else if (b.op === "leave") {
      my.jam = ""; my.hosting = false;
    } else if (b.op === "sync") {
      my.now = clean(b.now); my.at = Date.now();
    }

    if (my.jam && (!online(my.jam) || !state(my.jam).hosting)) my.jam = "";
    const room = my.hosting ? id : my.jam;
    return {
      id, name: me.name, invite: me.invite,
      requests: me.requests.map((x) => ({ id: x, name: users[x].name })),
      friends: me.friends.map((x) => ({ id: x, name: users[x].name, online: online(x),
        hosting: online(x) && state(x).hosting, now: online(x) ? state(x).now : null })),
      jam: room ? {
        host: room, isHost: room === id, hostName: users[room].name,
        now: state(room).now, age: (Date.now() - state(room).at) / 1000,
        members: Object.keys(users).filter((x) => x === room || (online(x) && state(x).jam === room)).map((x) => users[x].name),
      } : null,
    };
  }

  return http.createServer((req, res) => {
    const reply = (code, body) => {
      res.writeHead(code, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Private-Network": "true" });
      res.end(JSON.stringify(body));
    };
    if (req.method === "OPTIONS") return reply(204, {});
    if (req.method !== "POST") return reply(200, { ok: "Bleaktify Jam server" });
    let text = "";
    req.on("data", (c) => { text += c; if (text.length > 4096) req.destroy(); });
    req.on("end", () => {
      try { reply(200, handle(JSON.parse(text))); } catch (_) { reply(400, { error: "Bad request." }); }
    });
  });
}

module.exports = { createServer };
if (require.main === module) {
  const port = +process.env.PORT || 8787;
  createServer(path.join(__dirname, "jam-data.json")).listen(port, () => console.log(`Jam server on http://127.0.0.1:${port}`));
}
