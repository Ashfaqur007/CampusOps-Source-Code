import { passwordHash } from "../server/auth.mjs";
import { LOCATIONS } from "../server/demo.mjs";
import { defaultDatabase, openDatabase } from "../server/sqlite.mjs";

const [role, name, email] = process.argv.slice(2);
const password = process.env.CAMPUS_ACCOUNT_PASSWORD;
if (!["staff", "student"].includes(role) || !name?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email ?? "") ||
    !password || password.length < 12 || password.length > 160 || password !== password.trim()) {
  console.error("Usage: CAMPUS_ACCOUNT_PASSWORD (12–160 characters), then npm run account -- staff \"Full Name\" name@campus.edu");
  process.exit(1);
}

const db = openDatabase(process.env.CAMPUS_DATABASE ?? defaultDatabase);
const workspace = "campus";
try {
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO workspaces (id, is_demo, created_at) VALUES (?, 0, ?)")
      .bind(workspace, Date.now()),
    ...LOCATIONS.map((location, i) => db.prepare(
      "INSERT OR IGNORE INTO locations (id, workspace_id, name) VALUES (?, ?, ?)",
    ).bind(`campus:place:${i}`, workspace, location)),
    db.prepare("INSERT INTO people (id, workspace_id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), workspace, name.trim(), email.toLowerCase(), await passwordHash(password), role),
  ]);
  console.log(`Created ${role} account for ${email.toLowerCase()}.`);
} finally {
  db.close();
}
