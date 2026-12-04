PRAGMA foreign_keys = ON;

CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  is_demo INTEGER NOT NULL CHECK (is_demo IN (0, 1)),
  created_at INTEGER NOT NULL
);

CREATE TABLE people (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  name TEXT NOT NULL,
  email TEXT,
  password_hash TEXT,
  role TEXT NOT NULL CHECK (role IN ('student', 'staff')),
  demo_key TEXT,
  UNIQUE (workspace_id, demo_key)
);

CREATE UNIQUE INDEX people_unique_email ON people(email) WHERE email IS NOT NULL;

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES people(id),
  expires_at INTEGER NOT NULL
);

CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE locations (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  name TEXT NOT NULL,
  UNIQUE (workspace_id, name)
);

CREATE TABLE issues (
  id INTEGER PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  reporter_id TEXT NOT NULL REFERENCES people(id),
  location_id TEXT NOT NULL REFERENCES locations(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Electrical', 'Facilities', 'IT & AV', 'Plumbing', 'Other')),
  priority TEXT NOT NULL CHECK (priority IN ('routine', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  assignee_id TEXT REFERENCES people(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  changed_by TEXT NOT NULL REFERENCES people(id),
  change_note TEXT NOT NULL DEFAULT ''
);

CREATE INDEX issues_workspace ON issues(workspace_id, updated_at DESC);

CREATE TABLE issue_events (
  id INTEGER PRIMARY KEY,
  issue_id INTEGER NOT NULL REFERENCES issues(id),
  actor_id TEXT NOT NULL REFERENCES people(id),
  kind TEXT NOT NULL CHECK (kind IN ('reported', 'assigned', 'in_progress', 'resolved', 'open', 'comment')),
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX issue_events_timeline ON issue_events(issue_id, created_at, id);

CREATE TRIGGER issue_reported AFTER INSERT ON issues BEGIN
  INSERT INTO issue_events (issue_id, actor_id, kind, created_at)
  VALUES (NEW.id, NEW.reporter_id, 'reported', NEW.created_at);
END;

CREATE TRIGGER issue_assignment AFTER UPDATE OF assignee_id ON issues
WHEN OLD.assignee_id IS NOT NEW.assignee_id
BEGIN
  INSERT INTO issue_events (issue_id, actor_id, kind, note, created_at)
  VALUES (NEW.id, NEW.changed_by, 'assigned',
          COALESCE((SELECT name FROM people WHERE id = NEW.assignee_id), ''),
          NEW.updated_at);
END;

CREATE TRIGGER issue_status AFTER UPDATE OF status ON issues
WHEN OLD.status <> NEW.status
BEGIN
  INSERT INTO issue_events (issue_id, actor_id, kind, note, created_at)
  VALUES (NEW.id, NEW.changed_by, NEW.status, NEW.change_note, NEW.updated_at);
END;

CREATE TABLE equipment (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  location_id TEXT NOT NULL REFERENCES locations(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Electronics', 'Computing', 'Media', 'Tools')),
  description TEXT NOT NULL,
  condition TEXT NOT NULL DEFAULT 'ready' CHECK (condition IN ('ready', 'maintenance')),
  UNIQUE (workspace_id, code)
);

CREATE TABLE loans (
  id TEXT PRIMARY KEY,
  equipment_id TEXT NOT NULL REFERENCES equipment(id),
  borrower_id TEXT NOT NULL REFERENCES people(id),
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'checked_out', 'returned', 'cancelled')),
  days INTEGER NOT NULL CHECK (days IN (1, 3, 7)),
  created_at INTEGER NOT NULL,
  checked_out_at INTEGER,
  due_at INTEGER,
  ended_at INTEGER,
  return_condition TEXT CHECK (return_condition IN ('good', 'damaged')),
  note TEXT NOT NULL DEFAULT ''
);

CREATE UNIQUE INDEX loans_one_active_per_item
ON loans(equipment_id) WHERE status IN ('reserved', 'checked_out');

CREATE INDEX loans_borrower ON loans(borrower_id, created_at DESC);

CREATE TRIGGER loan_damaged_return AFTER UPDATE OF status ON loans
WHEN OLD.status = 'checked_out' AND NEW.status = 'returned' AND NEW.return_condition = 'damaged'
BEGIN
  UPDATE equipment SET condition = 'maintenance' WHERE id = NEW.equipment_id;
END;
