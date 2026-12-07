import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

assert.equal(process.env.KOPETRO_DISPOSABLE_TEST_DB, "1", "Use a fresh disposable database.");
const db = new PrismaClient();
const base = process.env.VENUE_TEST_APP ?? "http://127.0.0.1:13000";
const origin = process.env.APP_ORIGIN ?? "https://localhost";
const hall = "192.0.2.10";
const outside = "192.0.2.11";

async function post(path, body, cookie = "", ip = hall, accept = "") {
  const headers = { Origin: origin, Cookie: cookie, "x-kopetro-client-ip": ip, Accept: accept };
  if (typeof body === "string") headers["Content-Type"] = "application/json";
  return fetch(base + path, { method: "POST", body, headers, redirect: "manual", signal: AbortSignal.timeout(45000) });
}

function cookie(response, name) {
  const found = response.headers.getSetCookie().find(value => value.startsWith(name + "="));
  assert(found, `Missing ${name}`);
  return found.split(";")[0];
}

try {
  const election = await db.election.findFirstOrThrow();
  assert.equal(election.status, "DRAFT");
  assert.equal(await db.voter.count(), 0, "Use SEED_DEMO=false.");
  const login = await post("/admin/session", new URLSearchParams({
    email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD,
  }));
  assert.equal(login.headers.get("location"), "/admin");
  const admin = cookie(login, "__Host-kopetro-admin");
  async function manage(action, input = {}) {
    const data = new FormData();
    data.set("electionId", election.id);
    data.set("action", action);
    for (const [key, value] of Object.entries(input)) data.set(key, value);
    return post("/admin/manage", data, admin);
  }
  const csv = new File(["nama,emel\n", ...Array.from({ length: 500 }, (_, i) => `Pengundi Ujian ${i + 1},\n`)], "venue.csv");
  const preview = await manage("import-preview", { file: csv });
  assert.equal(preview.status, 200);
  assert.equal((await preview.json()).rows.length, 500);
  const imported = await manage("import-commit", { file: csv });
  assert.equal(imported.status, 200);
  const { keys } = await imported.json();
  assert.equal(keys.length, 500);
  assert.equal((await post("/admin/venue", new URLSearchParams({ action: "settings", ips: hall }), admin))
    .headers.get("location"), "/admin/launch?dewan=ok");
  assert.equal((await manage("election-open")).status, 400);

  const devices = [];
  for (let number = 1; number <= 10; number++) {
    const issued = await manage("venue-pair-code", { number: String(number) });
    assert.equal(issued.status, 200);
    const { message: code } = await issued.json();
    const pair = ip => post("/vote/station/pair", new URLSearchParams({ code }), "", ip);
    if (number === 1) assert.equal((await pair(outside)).headers.get("location"), "/vote/station?ralat=1");
    const paired = await pair(hall);
    assert.equal(paired.headers.get("location"), "/vote");
    devices.push(cookie(paired, "__Host-kopetro-station"));
    if (number === 1) assert.equal((await pair(hall)).headers.get("location"), "/vote/station?ralat=1");
  }
  function malaysia(value) {
    return new Date(value + 8 * 3600_000).toISOString().slice(0, 19);
  }
  const now = Date.now();
  assert.equal((await manage("election-schedule", { startsAt: malaysia(now + 3600_000), endsAt: malaysia(now + 7200_000) })).status, 200);
  assert.equal((await manage("election-open")).status, 200);
  const voterLogin = (key, device = "", ip = hall) =>
    post("/vote/login", new URLSearchParams({ code: key.code, key: key.key }), device, ip, "application/json");
  assert.equal((await voterLogin(keys[0])).status, 403);
  assert.equal((await voterLogin(keys[0], devices[0], outside)).status, 403);
  const firstLogin = await voterLogin(keys[0], devices[0]);
  assert.equal(firstLogin.status, 200);
  const firstSession = cookie(firstLogin, "__Host-kopetro-voter");
  assert.equal((await post("/vote/submit", "[]", `${devices[0]}; ${firstSession}`, outside)).status, 403);
  assert.equal((await post("/vote/submit", "[]", firstSession)).status, 403);
  assert.equal((await post("/vote/logout", new URLSearchParams(), `${devices[0]}; ${firstSession}`)).status, 303);

  await Promise.all(devices.map(async (device, index) => {
    for (const key of keys.slice(index * 50, (index + 1) * 50)) {
      const response = await voterLogin(key, device);
      assert.equal(response.status, 200, `Login ${key.code}`);
      const session = cookie(response, "__Host-kopetro-voter");
      await response.arrayBuffer();
      const cookies = `${device}; ${session}`;
      const vote = await post("/vote/submit", "[]", cookies);
      assert.equal(vote.status, 200, `Submit ${key.code}`);
      if (key === keys[0]) {
        assert.equal((await post("/vote/submit", "[]", cookies)).status, 409);
        const receipt = await fetch(base + "/vote", { headers: { Cookie: cookies, "x-kopetro-client-ip": hall } });
        assert.match(await receipt.text(), /Pengundi seterusnya/);
      }
      assert.equal((await post("/vote/logout", new URLSearchParams(), cookies)).status, 303);
    }
  }));
  assert.equal(await db.ballot.count({ where: { electionId: election.id } }), 500);
  assert.equal(await db.voter.count({ where: { electionId: election.id, hasVoted: true } }), 500);
  assert.equal((await post("/admin/venue", new URLSearchParams({ action: "revoke", number: "1" }), admin))
    .headers.get("location"), "/admin/launch?dewan=ok");
  const revoked = await voterLogin(keys[0], devices[0]);
  assert.match((await revoked.json()).error, /Undian dalam dewan sahaja/);
  console.log("500 voters imported and voted across 10 stations; off-site and unpaired requests rejected.");
} finally {
  await db.$disconnect();
}
