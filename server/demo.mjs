const HOUR = 3_600_000;
export const LOCATIONS = [
  "Engineering Building",
  "Science Center",
  "Main Library",
  "Student Center",
  "Media Lab",
];

export const DEMO_PEOPLE = {
  staff: { name: "Maya Torres", role: "staff" },
  technician: { name: "Jordan Kim", role: "staff" },
  student: { name: "Ashfaqur Sayeef", role: "student" },
  classmate: { name: "Nadia Rahman", role: "student" },
};

const equipmentSeed = [
  ["KIT-101", "Arduino Starter Kit", "Electronics", 0, "Uno board, breadboard, sensors, and jumper wires."],
  ["LPT-202", "Dell Latitude 5420", "Computing", 0, "14-inch laptop with power adapter and carrying sleeve."],
  ["CAM-104", "Canon EOS M50", "Media", 4, "Mirrorless camera with kit lens, battery, and SD card."],
  ["MTR-107", "Digital Multimeter", "Tools", 0, "Handheld multimeter with leads and protective case."],
  ["AUD-203", "Zoom H1n Recorder", "Media", 4, "Portable stereo recorder for interviews and field audio."],
  ["KIT-102", "Raspberry Pi 4 Kit", "Computing", 0, "4 GB board, power supply, microSD card, and case."],
  ["SOL-301", "Soldering Station", "Tools", 1, "Temperature-controlled iron with stand and cleaning sponge.", "maintenance"],
  ["SEN-108", "Environmental Sensor Kit", "Electronics", 1, "Portable temperature, humidity, and light sensors."],
];

const issuesSeed = [
  ["Projector flickering in Room 204", "The projector cuts in and out after it warms up. The HDMI cable was checked.", "IT & AV", "high", 0, "student", "open", null, 1],
  ["Leaking tap on Level 2", "The tap beside the study rooms keeps dripping and the counter is wet.", "Plumbing", "high", 2, "classmate", "in_progress", "technician", 4],
  ["Loose power outlet near lab bench", "The wall plate next to bench 6 is loose. The outlet has been left unused.", "Electrical", "urgent", 1, "student", "open", null, 8],
  ["Door closer needs adjustment", "The east entrance door closes too quickly and catches on the frame.", "Facilities", "routine", 3, "classmate", "open", null, 25],
  ["Replace light near the stairwell", "The ceiling light above the first-floor landing is out.", "Electrical", "routine", 0, "student", "resolved", "staff", 50],
];

export async function createDemoWorkspace(db) {
  const workspace = crypto.randomUUID();
  const at = Date.now();
  const insert = (sql, ...params) => db.prepare(sql).bind(...params);
  const user = key => `${workspace}:${key}`;
  const location = index => `${workspace}:place:${index}`;
  const item = code => `${workspace}:item:${code}`;

  await db.batch([
    insert("INSERT INTO workspaces (id, is_demo, created_at) VALUES (?, 1, ?)", workspace, at),
    ...Object.entries(DEMO_PEOPLE).map(([key, person]) => insert(
      "INSERT INTO people (id, workspace_id, name, role, demo_key) VALUES (?, ?, ?, ?, ?)",
      user(key), workspace, person.name, person.role, key,
    )),
    ...LOCATIONS.map((name, i) => insert(
      "INSERT INTO locations (id, workspace_id, name) VALUES (?, ?, ?)", location(i), workspace, name,
    )),
    ...equipmentSeed.map(([code, name, category, place, description, condition = "ready"]) => insert(
      "INSERT INTO equipment (id, workspace_id, location_id, code, name, category, description, condition) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      item(code), workspace, location(place), code, name, category, description, condition,
    )),
    ...issuesSeed.map(([title, description, category, priority, place, reporter, status, assignee, hours]) => insert(
      `INSERT INTO issues
       (workspace_id, reporter_id, location_id, title, description, category, priority, status, assignee_id,
        created_at, updated_at, changed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      workspace, user(reporter), location(place), title, description, category, priority, status,
      assignee ? user(assignee) : null, at - hours * HOUR, at - hours * HOUR, user(reporter),
    )),
    insert(`INSERT INTO loans (id, equipment_id, borrower_id, status, days, created_at)
            VALUES (?, ?, ?, 'reserved', 3, ?)`,
           crypto.randomUUID(), item("CAM-104"), user("student"), at - 2 * HOUR),
    insert(`INSERT INTO loans (id, equipment_id, borrower_id, status, days, created_at, checked_out_at, due_at)
            VALUES (?, ?, ?, 'checked_out', 1, ?, ?, ?)`,
           crypto.randomUUID(), item("AUD-203"), user("classmate"), at - 30 * HOUR, at - 27 * HOUR, at - 3 * HOUR),
  ]);
  return workspace;
}
