import {
  SESSION_AGE, checkPassword, currentActor, makeCookie, newSession, publicActor, readCookie, tokenHash,
} from "./auth.mjs";
import { createDemoWorkspace } from "./demo.mjs";

const DAY = 86_400_000;
const ISSUE_CATEGORIES = ["Electrical", "Facilities", "IT & AV", "Plumbing", "Other"];
const ITEM_CATEGORIES = ["Electronics", "Computing", "Media", "Tools"];
const DEMO_ROLES = ["staff", "student", "classmate"];
const ASSET_CODE = /^[A-Z]{2,8}-[A-Z0-9]{2,12}$/;
const ACTIVE = "('reserved', 'checked_out')";

export function json(data, status = 200, headers) {
  const all = new Headers(headers);
  all.set("Content-Type", "application/json; charset=utf-8");
  all.set("Cache-Control", "no-store");
  all.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(data), { status, headers: all });
}

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function fail(status, message) {
  throw new ApiError(status, message);
}

function requireStaff(actor) {
  if (actor.role !== "staff") fail(403, "This action is available to staff.");
}

function field(body, key, label, min, max) {
  const value = body[key];
  if (value == null && min === 0) return "";
  if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) {
    fail(400, `${label} must have ${min === 0 ? `at most ${max}` : `${min}–${max}`} characters.`);
  }
  return value.trim();
}

function choice(body, key, allowed, label) {
  if (!allowed.includes(body[key])) fail(400, `Choose a valid ${label}.`);
  return body[key];
}

async function requestBody(request) {
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) fail(415, "Send JSON for this action.");
  if (Number(request.headers.get("content-length")) > 16_384) fail(413, "This request is too large.");
  const text = await request.text();
  if (text.length > 16_384) fail(413, "This request is too large.");
  let body;
  try { body = JSON.parse(text); } catch { fail(400, "The request contains invalid JSON."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) fail(400, "Send a JSON object.");
  return body;
}

function checkMutationOrigin(request) {
  const origin = request.headers.get("origin");
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") {
    fail(403, "This action must come from CampusOps.");
  }
}

const issueProjection = `
  SELECT i.id, i.title, i.description, i.category, i.priority, i.status, i.created_at, i.updated_at,
         i.location_id, l.name AS location, p.name AS reporter, a.name AS assignee, i.assignee_id
  FROM issues i JOIN locations l ON l.id = i.location_id
  JOIN people p ON p.id = i.reporter_id LEFT JOIN people a ON a.id = i.assignee_id`;

const loanProjection = `
  SELECT n.id, n.status, n.days, n.created_at, n.checked_out_at, n.due_at, n.ended_at,
         n.return_condition, n.note, e.id AS equipment_id, e.code, e.name, e.category,
         l.name AS location, p.name AS borrower, n.borrower_id
  FROM loans n JOIN equipment e ON e.id = n.equipment_id
  JOIN locations l ON l.id = e.location_id JOIN people p ON p.id = n.borrower_id`;

function issueScope(actor) {
  return actor.role === "staff" ? "i.workspace_id = ?" : "i.workspace_id = ? AND i.reporter_id = ?";
}

function loanScope(actor) {
  return actor.role === "staff" ? "e.workspace_id = ?" : "e.workspace_id = ? AND n.borrower_id = ?";
}

function scopeParams(actor) {
  return actor.role === "staff" ? [actor.workspace_id] : [actor.workspace_id, actor.id];
}

async function bootstrap(db, actor, demoEnabled) {
  if (!actor) return { actor: null, demoEnabled };
  const workspace = actor.workspace_id;
  const args = scopeParams(actor);
  const queries = [
    db.prepare("SELECT id, name FROM locations WHERE workspace_id = ? ORDER BY name").bind(workspace),
    db.prepare("SELECT id, name FROM people WHERE workspace_id = ? AND role = 'staff' ORDER BY name")
      .bind(workspace),
    db.prepare(`${issueProjection} WHERE ${issueScope(actor)} ORDER BY i.updated_at DESC, i.id DESC`).bind(...args),
    db.prepare(`
      SELECT e.id, e.code, e.name, e.category, e.description, e.condition, e.location_id, l.name AS location,
             CASE WHEN e.condition = 'maintenance' THEN 'maintenance'
                  WHEN n.status IS NOT NULL THEN n.status ELSE 'available' END AS availability
      FROM equipment e JOIN locations l ON l.id = e.location_id
      LEFT JOIN loans n ON n.equipment_id = e.id AND n.status IN ${ACTIVE}
      WHERE e.workspace_id = ? ORDER BY e.code
    `).bind(workspace),
    db.prepare(`${loanProjection} WHERE ${loanScope(actor)} ORDER BY n.created_at DESC, n.id`).bind(...args),
  ];
  const [locations, staff, issues, equipment, loans] = (await db.batch(queries)).map(query => query.results);
  return { actor: publicActor(actor), demoEnabled, locations, staff, issues, equipment, loans };
}

async function startDemo(db, request, body) {
  const role = choice(body, "role", DEMO_ROLES, "demo account");
  let workspace = readCookie(request, "campus_demo");
  let person = /^[\da-f-]{36}$/.test(workspace) ? await db.prepare(`
    SELECT p.id FROM people p JOIN workspaces w ON w.id = p.workspace_id
    WHERE w.id = ? AND w.is_demo = 1 AND p.demo_key = ?
  `).bind(workspace, role).first() : null;
  if (!person) {
    workspace = await createDemoWorkspace(db);
    person = await db.prepare("SELECT id FROM people WHERE workspace_id = ? AND demo_key = ?")
      .bind(workspace, role).first();
  }
  const token = await newSession(db, person.id);
  const headers = new Headers();
  headers.append("Set-Cookie", makeCookie(request, "campus_demo", workspace, 30 * 86400));
  headers.append("Set-Cookie", makeCookie(request, "campus_session", token, SESSION_AGE / 1000));
  return json({ ready: true }, 200, headers);
}

async function login(db, request, body) {
  const email = field(body, "email", "Email", 3, 160).toLowerCase();
  const password = field(body, "password", "Password", 1, 160);
  const person = await db.prepare("SELECT id, password_hash FROM people WHERE email = ?").bind(email).first();
  if (!await checkPassword(password, person?.password_hash)) fail(401, "The email or password is incorrect.");
  const token = await newSession(db, person.id);
  return json({ ready: true }, 200, { "Set-Cookie": makeCookie(request, "campus_session", token, SESSION_AGE / 1000) });
}

async function logout(db, request) {
  const token = readCookie(request, "campus_session");
  if (token) await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await tokenHash(token)).run();
  return json({ ready: true }, 200, { "Set-Cookie": makeCookie(request, "campus_session", "", 0) });
}

async function locationInWorkspace(db, actor, body) {
  const id = field(body, "locationId", "Location", 1, 120);
  const match = await db.prepare("SELECT id FROM locations WHERE id = ? AND workspace_id = ?")
    .bind(id, actor.workspace_id).first();
  if (!match) fail(400, "Choose a location in this workspace.");
  return id;
}

async function createIssue(db, actor, body) {
  const title = field(body, "title", "Title", 5, 100);
  const description = field(body, "description", "Description", 10, 1000);
  const category = choice(body, "category", ISSUE_CATEGORIES, "category");
  const priority = choice(body, "priority", ["routine", "high", "urgent"], "priority");
  const location = await locationInWorkspace(db, actor, body);
  const now = Date.now();
  const result = await db.prepare(`
    INSERT INTO issues (workspace_id, reporter_id, location_id, title, description, category, priority,
                        created_at, updated_at, changed_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(actor.workspace_id, actor.id, location, title, description, category, priority, now, now, actor.id).run();
  return { id: result.meta.last_row_id };
}

async function issueRecord(db, actor, id) {
  const issue = await db.prepare(`${issueProjection} WHERE i.id = ? AND ${issueScope(actor)}`)
    .bind(id, ...scopeParams(actor)).first();
  if (!issue) fail(404, "This report could not be found.");
  return issue;
}

async function issueDetails(db, actor, id) {
  const issue = await issueRecord(db, actor, id);
  const { results: events } = await db.prepare(`
    SELECT v.kind, v.note, v.created_at, p.name AS actor
    FROM issue_events v JOIN people p ON p.id = v.actor_id
    WHERE v.issue_id = ? ORDER BY v.created_at, v.id
  `).bind(id).all();
  return { issue, events };
}

async function addComment(db, actor, id, body) {
  await issueRecord(db, actor, id);
  const note = field(body, "note", "Comment", 1, 500);
  await db.prepare("INSERT INTO issue_events (issue_id, actor_id, kind, note, created_at) VALUES (?, ?, 'comment', ?, ?)")
    .bind(id, actor.id, note, Date.now()).run();
  return { id };
}

async function changeIssue(db, actor, id, body) {
  requireStaff(actor);
  const issue = await issueRecord(db, actor, id);
  const action = choice(body, "action", ["assign", "start", "resolve", "reopen"], "report action");
  const now = Date.now();
  let result;
  if (action === "assign") {
    const assignee = field(body, "assigneeId", "Assignee", 1, 120);
    const staff = await db.prepare("SELECT id FROM people WHERE id = ? AND workspace_id = ? AND role = 'staff'")
      .bind(assignee, actor.workspace_id).first();
    if (!staff) fail(400, "Choose a staff member in this workspace.");
    result = await db.prepare(`
      UPDATE issues SET assignee_id = ?, updated_at = ?, changed_by = ?
      WHERE id = ? AND workspace_id = ? AND status <> 'resolved' AND assignee_id IS NOT ?
    `).bind(assignee, now, actor.id, id, actor.workspace_id, assignee).run();
  } else {
    const transitions = {
      start: { from: ["open"], to: "in_progress" },
      resolve: { from: ["open", "in_progress"], to: "resolved" },
      reopen: { from: ["resolved"], to: "open" },
    };
    const { from, to } = transitions[action];
    if (!from.includes(issue.status)) fail(409, "This action no longer matches the report status.");
    const note = field(body, "note", action === "resolve" ? "Resolution note" : "Note", action === "resolve" ? 3 : 0, 500);
    result = await db.prepare(`
      UPDATE issues SET status = ?, updated_at = ?, changed_by = ?, change_note = ?,
                       assignee_id = CASE WHEN ? = 'open' THEN assignee_id ELSE COALESCE(assignee_id, ?) END
      WHERE id = ? AND workspace_id = ? AND status = ?
    `).bind(to, now, actor.id, note, to, actor.id, id, actor.workspace_id, issue.status).run();
  }
  if (result.meta.changes !== 1) fail(409, "The report has already changed. Refresh it and try again.");
  return { id };
}

async function reserve(db, actor, body) {
  const id = crypto.randomUUID();
  const equipmentId = field(body, "equipmentId", "Equipment", 1, 120);
  const days = choice(body, "days", [1, 3, 7], "loan duration");
  try {
    const result = await db.prepare(`
      INSERT INTO loans (id, equipment_id, borrower_id, days, created_at)
      SELECT ?, e.id, ?, ?, ? FROM equipment e
      WHERE e.id = ? AND e.workspace_id = ? AND e.condition = 'ready'
        AND NOT EXISTS (SELECT 1 FROM loans WHERE equipment_id = e.id AND status IN ${ACTIVE})
    `).bind(id, actor.id, days, Date.now(), equipmentId, actor.workspace_id).run();
    if (result.meta.changes !== 1) fail(409, "This item is no longer available.");
  } catch (error) {
    if (String(error.message).includes("UNIQUE constraint failed: loans.equipment_id")) {
      fail(409, "Someone else just reserved this item.");
    }
    throw error;
  }
  return { id };
}

async function changeLoan(db, actor, id, body) {
  const action = choice(body, "action", ["pickup", "return", "cancel"], "loan action");
  if (action !== "cancel") requireStaff(actor);
  const loan = await db.prepare(`${loanProjection} WHERE n.id = ? AND ${loanScope(actor)}`)
    .bind(id, ...scopeParams(actor)).first();
  if (!loan) fail(404, "This loan could not be found.");
  const now = Date.now();
  let result;
  if (action === "pickup") {
    result = await db.prepare(`
      UPDATE loans SET status = 'checked_out', checked_out_at = ?, due_at = ?
      WHERE id = ? AND status = 'reserved'
    `).bind(now, now + loan.days * DAY, id).run();
  } else if (action === "return") {
    const condition = choice(body, "condition", ["good", "damaged"], "return condition");
    const note = field(body, "note", "Return note", condition === "damaged" ? 3 : 0, 500);
    result = await db.prepare(`
      UPDATE loans SET status = 'returned', ended_at = ?, return_condition = ?, note = ?
      WHERE id = ? AND status = 'checked_out'
    `).bind(now, condition, note, id).run();
  } else {
    result = await db.prepare("UPDATE loans SET status = 'cancelled', ended_at = ? WHERE id = ? AND status = 'reserved'")
      .bind(now, id).run();
  }
  if (result.meta.changes !== 1) fail(409, "The loan has already changed. Refresh it and try again.");
  return { id };
}

async function createEquipment(db, actor, body) {
  requireStaff(actor);
  const name = field(body, "name", "Item name", 3, 80);
  const code = field(body, "code", "Asset code", 5, 21).toUpperCase();
  if (!ASSET_CODE.test(code)) fail(400, "Use an asset code such as KIT-104.");
  const category = choice(body, "category", ITEM_CATEGORIES, "category");
  const description = field(body, "description", "Description", 0, 250);
  const location = await locationInWorkspace(db, actor, body);
  const id = crypto.randomUUID();
  try {
    await db.prepare(`
      INSERT INTO equipment (id, workspace_id, location_id, code, name, category, description)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(id, actor.workspace_id, location, code, name, category, description).run();
  } catch (error) {
    if (String(error.message).includes("UNIQUE constraint failed: equipment.workspace_id, equipment.code")) {
      fail(409, "That asset code is already in use.");
    }
    throw error;
  }
  return { id };
}

async function changeEquipment(db, actor, id, body) {
  requireStaff(actor);
  const condition = choice(body, "condition", ["ready", "maintenance"], "equipment condition");
  const result = await db.prepare(`
    UPDATE equipment SET condition = ?
    WHERE id = ? AND workspace_id = ?
      AND NOT EXISTS (SELECT 1 FROM loans WHERE equipment_id = equipment.id AND status IN ${ACTIVE})
  `).bind(condition, id, actor.workspace_id).run();
  if (result.meta.changes !== 1) fail(409, "Equipment in use cannot change condition until its loan closes.");
  return { id };
}

export async function handleApi(request, env) {
  try {
    const db = env.DB;
    const demoEnabled = env.ENABLE_DEMO !== "0";
    const route = new URL(request.url).pathname.slice(5);
    const method = request.method;

    if (method === "GET" && route === "bootstrap") {
      const actor = await currentActor(db, request);
      return json(await bootstrap(db, !demoEnabled && actor?.is_demo ? null : actor, demoEnabled));
    }
    if (method !== "GET") checkMutationOrigin(request);
    if (method === "POST" && route === "demo" && demoEnabled) return await startDemo(db, request, await requestBody(request));
    if (method === "POST" && route === "login") return await login(db, request, await requestBody(request));
    if (method === "POST" && route === "logout") return await logout(db, request);

    const actor = await currentActor(db, request);
    if (!actor || (!demoEnabled && actor.is_demo)) fail(401, "Sign in to continue.");
    const [area, id, subresource, extra] = route.split("/");
    if (extra !== undefined) fail(404, "This action could not be found.");

    if (area === "issues") {
      if (method === "POST" && id === undefined) return json(await createIssue(db, actor, await requestBody(request)), 201);
      if (/^[1-9]\d{0,10}$/.test(id ?? "")) {
        if (method === "GET" && !subresource) return json(await issueDetails(db, actor, Number(id)));
        if (method === "PATCH" && !subresource) return json(await changeIssue(db, actor, Number(id), await requestBody(request)));
        if (method === "POST" && subresource === "comments") return json(await addComment(db, actor, Number(id), await requestBody(request)), 201);
      }
    }
    if (area === "loans" && !subresource) {
      if (method === "POST" && id === undefined) return json(await reserve(db, actor, await requestBody(request)), 201);
      if (method === "PATCH" && id) return json(await changeLoan(db, actor, id, await requestBody(request)));
    }
    if (area === "equipment" && !subresource) {
      if (method === "POST" && id === undefined) return json(await createEquipment(db, actor, await requestBody(request)), 201);
      if (method === "PATCH" && id) return json(await changeEquipment(db, actor, id, await requestBody(request)));
    }
    fail(404, "This action could not be found.");
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    console.error("CampusOps request failed", error);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
