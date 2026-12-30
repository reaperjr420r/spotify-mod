const test = require("node:test"), assert = require("node:assert");
const { createServer } = require("../jam/server");

test("friends can join a jam and see the host's song", async () => {
  const server = createServer("");
  await new Promise((r) => server.listen(0, r));
  const call = async (body) => (await fetch(`http://127.0.0.1:${server.address().port}`, { method: "POST", body: JSON.stringify(body) })).json();
  const a = await call({ op: "register", name: "a" }), b = await call({ op: "register", name: "b" });
  assert.ok((await call({ op: "host", token: a.token })).jam.isHost);
  assert.ok((await call({ op: "join", token: b.token, id: a.id })).error, "strangers can't join");
  await call({ op: "add", token: b.token, id: a.id });
  await call({ op: "accept", token: a.token, id: b.id });
  await call({ op: "sync", token: a.token, now: { track: "4uLU6hMCjMI75M1A2tKUQC", pos: 12, playing: true } });
  const joined = await call({ op: "join", token: b.token, id: a.id });
  assert.equal(joined.jam.now.pos, 12);
  assert.deepEqual(joined.jam.members.sort(), ["a", "b"]);
  const c = await call({ op: "register", name: "c" });
  const invited = await call({ op: "invite", token: c.token, invite: a.id && (await call({ op: "sync", token: a.token })).invite });
  assert.equal(invited.jam.host, a.id, "an invite link befriends and joins");
  server.close();
});
