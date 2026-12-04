import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createCampusServer } from "../server/node.mjs";
import { openDatabase } from "../server/sqlite.mjs";
import { passwordHash } from "../server/auth.mjs";

function client(origin, initial = {}) {
  const cookies = { ...initial };
  return {
    cookies,
    async request(route, method = "GET", data, headers = {}) {
      const response = await fetch(`${origin}/api/${route}`, {
        method,
        headers: {
          Cookie: Object.entries(cookies).map(([key, value]) => `${key}=${value}`).join("; "),
          ...(data === undefined ? {} : { "Content-Type": "application/json" }),
          ...headers,
        },
        body: data === undefined ? undefined : JSON.stringify(data),
      });
      for (const cookie of response.headers.getSetCookie()) {
        const [key, value] = cookie.split(";")[0].split("=");
        if (value) cookies[key] = value;
        else delete cookies[key];
      }
      return { status: response.status, body: await response.json() };
    },
  };
}

async function withServer(run, options = { filename: ":memory:" }) {
  const server = await createCampusServer(options);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    await run(origin);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

async function demo(origin, role, other) {
  const account = client(origin, other ? { campus_demo: other.cookies.campus_demo } : {});
  assert.equal((await account.request("demo", "POST", { role })).status, 200);
  return account;
}

async function snapshot(account) {
  const { status, body } = await account.request("bootstrap");
  assert.equal(status, 200);
  return body;
}

async function kit(account) {
  return (await snapshot(account)).equipment.find(item => item.code === "KIT-101");
}

async function report(account, overrides = {}) {
  const { locations } = await snapshot(account);
  return account.request("issues", "POST", {
    title: "Broken projector in Room 201",
    description: "The projector goes black about five minutes into class.",
    category: "IT & AV",
    priority: "high",
    locationId: locations[0].id,
    ...overrides,
  });
}

test("a demo account can switch roles without changing campus records", async () => {
  await withServer(async origin => {
    const student = await demo(origin, "student");
    const created = await report(student);
    assert.equal(created.status, 201);
    const oldToken = student.cookies.campus_session;
    assert.equal((await student.request("demo", "POST", { role: "staff" })).status, 200);
    const staffView = await snapshot(student);
    assert.equal(staffView.actor.role, "staff");
    assert.ok(staffView.issues.some(issue => issue.id === created.body.id));
    assert.notEqual(student.cookies.campus_session, oldToken);
  });
});

test("two students competing for one kit get exactly one reservation", async () => {
  await withServer(async origin => {
    const student = await demo(origin, "student");
    const classmate = await demo(origin, "classmate", student);
    const equipment = await kit(student);
    assert.equal(equipment.availability, "available");
    const attempts = await Promise.all([student, classmate].map(account =>
      account.request("loans", "POST", { equipmentId: equipment.id, days: 3 }),
    ));
    assert.deepEqual(attempts.map(result => result.status).sort(), [201, 409]);
    const staff = await demo(origin, "staff", student);
    const data = await snapshot(staff);
    assert.equal(data.loans.filter(loan => loan.equipment_id === equipment.id).length, 1);
    assert.equal((await kit(classmate)).availability, "reserved");
  });
});

test("staff can check out a reservation, quarantine a damaged return, and repair it", async () => {
  await withServer(async origin => {
    const student = await demo(origin, "student");
    const staff = await demo(origin, "staff", student);
    const equipment = await kit(student);
    const reservation = await student.request("loans", "POST", { equipmentId: equipment.id, days: 3 });
    const path = `loans/${reservation.body.id}`;
    assert.equal((await student.request(path, "PATCH", { action: "pickup" })).status, 403);
    assert.equal((await staff.request(path, "PATCH", { action: "pickup" })).status, 200);
    assert.equal((await staff.request(path, "PATCH", { action: "pickup" })).status, 409);
    const loan = (await snapshot(student)).loans.find(item => item.id === reservation.body.id);
    assert.equal(loan.due_at - loan.checked_out_at, 3 * 86400000);
    assert.equal((await staff.request(path, "PATCH", { action: "return", condition: "damaged" })).status, 400);
    assert.equal((await staff.request(path, "PATCH", {
      action: "return", condition: "damaged", note: "Power connector damaged.",
    })).status, 200);
    assert.equal((await kit(student)).availability, "maintenance");
    assert.equal((await student.request("loans", "POST", { equipmentId: equipment.id, days: 1 })).status, 409);
    assert.equal((await staff.request(`equipment/${equipment.id}`, "PATCH", { condition: "ready" })).status, 200);
    assert.equal((await student.request("loans", "POST", { equipmentId: equipment.id, days: 1 })).status, 201);
  });
});

test("a good return frees the item and a second return is rejected", async () => {
  await withServer(async origin => {
    const staff = await demo(origin, "staff");
    const outstanding = (await snapshot(staff)).loans.find(loan => loan.status === "checked_out");
    const path = `loans/${outstanding.id}`;
    assert.equal((await staff.request(path, "PATCH", { action: "return", condition: "good" })).status, 200);
    assert.equal((await staff.request(path, "PATCH", { action: "return", condition: "good" })).status, 409);
    assert.equal((await snapshot(staff)).equipment.find(item => item.id === outstanding.equipment_id).availability, "available");
  });
});

test("a report moves through assignment, work, resolution, and reopening with history", async () => {
  await withServer(async origin => {
    const student = await demo(origin, "student");
    const staff = await demo(origin, "staff", student);
    const created = await report(student);
    const path = `issues/${created.body.id}`;
    const staffData = await snapshot(staff);
    assert.equal((await student.request(path, "PATCH", { action: "start" })).status, 403);
    assert.equal((await staff.request(path, "PATCH", { action: "assign", assigneeId: staffData.actor.id })).status, 200);
    assert.equal((await staff.request(path, "PATCH", { action: "start" })).status, 200);
    assert.equal((await student.request(`${path}/comments`, "POST", { note: "The spare cable has the same issue." })).status, 201);
    assert.equal((await staff.request(path, "PATCH", { action: "resolve" })).status, 400);
    assert.equal((await staff.request(path, "PATCH", { action: "resolve", note: "Replaced the adapter." })).status, 200);
    assert.equal((await staff.request(path, "PATCH", { action: "reopen" })).status, 200);
    const { body } = await student.request(path);
    assert.equal(body.issue.status, "open");
    assert.deepEqual(body.events.map(event => event.kind), ["reported", "assigned", "in_progress", "comment", "resolved", "open"]);
  });
});

test("other students and unrelated workspaces cannot access private reports or loans", async () => {
  await withServer(async origin => {
    const student = await demo(origin, "student");
    const classmate = await demo(origin, "classmate", student);
    const unrelatedStaff = await demo(origin, "staff");
    const issue = await report(student);
    assert.equal((await classmate.request(`issues/${issue.body.id}`)).status, 404);
    assert.equal((await unrelatedStaff.request(`issues/${issue.body.id}`)).status, 404);
    const equipment = await kit(student);
    const loan = await student.request("loans", "POST", { equipmentId: equipment.id, days: 1 });
    assert.equal((await classmate.request(`loans/${loan.body.id}`, "PATCH", { action: "cancel" })).status, 404);
    assert.equal((await unrelatedStaff.request(`loans/${loan.body.id}`, "PATCH", { action: "pickup" })).status, 404);
    assert.equal((await student.request(`loans/${loan.body.id}`, "PATCH", { action: "cancel" })).status, 200);
    assert.equal((await kit(classmate)).availability, "available");
  });
});

test("report validation and same-origin checks prevent incomplete submissions", async () => {
  await withServer(async origin => {
    const student = await demo(origin, "student");
    assert.equal((await report(student, { title: "xx" })).status, 400);
    assert.equal((await report(student, { locationId: "wrong-campus" })).status, 400);
    assert.equal((await student.request("issues", "POST", {}, { Origin: "https://other.example" })).status, 403);
    assert.equal((await student.request("issues", "POST", undefined)).status, 415);
    assert.equal((await student.request("bootstrap")).status, 200);
  });
});

test("staff can add equipment with a unique asset code", async () => {
  await withServer(async origin => {
    const staff = await demo(origin, "staff");
    const student = await demo(origin, "student", staff);
    const { locations } = await snapshot(staff);
    const item = { name: "Bench power supply", code: "PWR-102", category: "Electronics", locationId: locations[0].id, description: "Supply with leads." };
    assert.equal((await student.request("equipment", "POST", item)).status, 403);
    assert.equal((await staff.request("equipment", "POST", item)).status, 201);
    assert.equal((await staff.request("equipment", "POST", item)).status, 409);
    assert.ok((await snapshot(student)).equipment.some(asset => asset.code === "PWR-102"));
  });
});

test("an account can sign in to a persistent workspace with demo mode disabled", async () => {
  const directory = await mkdtemp(join(tmpdir(), "campus-ops-test-"));
  const filename = join(directory, "test.sqlite");
  try {
    const db = openDatabase(filename);
    await db.batch([
      db.prepare("INSERT INTO workspaces VALUES ('campus', 0, ?)").bind(Date.now()),
      db.prepare("INSERT INTO people (id, workspace_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)").bind(
        "staff", "campus", "Dina Patel", "dina@example.edu", await passwordHash("Test password 321!"), "staff",
      ),
    ]);
    db.close();
    let savedCookies;
    const options = { filename, enableDemo: "0" };
    await withServer(async origin => {
      const account = client(origin);
      assert.equal((await snapshot(account)).demoEnabled, false);
      assert.equal((await account.request("demo", "POST", { role: "staff" })).status, 401);
      assert.equal((await account.request("login", "POST", { email: "dina@example.edu", password: "incorrect" })).status, 401);
      assert.equal((await account.request("login", "POST", { email: "dina@example.edu", password: "Test password 321!" })).status, 200);
      savedCookies = account.cookies;
    }, options);
    await withServer(async origin => {
      const account = client(origin, savedCookies);
      assert.equal((await snapshot(account)).actor.name, "Dina Patel");
      await account.request("logout", "POST");
      assert.equal((await snapshot(account)).actor, null);
    }, options);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
