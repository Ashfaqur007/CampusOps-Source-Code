const encoder = new TextEncoder();
export const SESSION_AGE = 12 * 60 * 60 * 1000;
const PASSWORD_ITERATIONS = 100_000;

function hex(bytes) {
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function tokenHash(value) {
  return hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

export async function passwordHash(password, salt = hex(crypto.getRandomValues(new Uint8Array(16)))) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const hash = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: PASSWORD_ITERATIONS },
    key,
    256,
  );
  return `${salt}:${hex(hash)}`;
}

export async function checkPassword(password, stored) {
  const candidate = await passwordHash(password, stored?.split(":")[0] ?? "00000000000000000000000000000000");
  const expected = stored ?? "0".repeat(candidate.length);
  let difference = candidate.length ^ expected.length;
  for (let i = 0; i < candidate.length; i++) {
    difference |= candidate.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return Boolean(stored) && difference === 0;
}

export function readCookie(request, name) {
  const prefix = `${name}=`;
  return (request.headers.get("cookie") ?? "")
    .split(";")
    .map(value => value.trim())
    .find(value => value.startsWith(prefix))?.slice(prefix.length) ?? "";
}

export function makeCookie(request, name, token, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export async function newSession(db, personId) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  await db.prepare("INSERT INTO sessions (token_hash, person_id, expires_at) VALUES (?, ?, ?)")
    .bind(await tokenHash(token), personId, Date.now() + SESSION_AGE).run();
  return token;
}

export async function currentActor(db, request) {
  const token = readCookie(request, "campus_session");
  if (!/^[0-9a-f-]{72}$/.test(token)) return null;
  return db.prepare(`
    SELECT people.id, people.name, people.role, people.workspace_id, people.demo_key, workspaces.is_demo
    FROM sessions JOIN people ON people.id = sessions.person_id
    JOIN workspaces ON workspaces.id = people.workspace_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).bind(await tokenHash(token), Date.now()).first();
}

export function publicActor(actor) {
  return actor ? {
    id: actor.id,
    name: actor.name,
    role: actor.role,
    isDemo: Boolean(actor.is_demo),
    demoKey: actor.demo_key,
  } : null;
}
