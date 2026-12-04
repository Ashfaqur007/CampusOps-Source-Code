const paths = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  tools: '<path d="M14 6a5 5 0 0 0-6.3 6.3L3 17l4 4 4.7-4.7A5 5 0 0 0 18 10l-3 3-3-3 2-4Z"/>',
  box: '<path d="M3 7 12 3l9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10M7.5 5 17 9.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  map: '<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  ticket: '<path d="M4 5h16v14H4zM8 10h8m-8 4h5"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>',
  laptop: '<path d="M6 5h12a1 1 0 0 1 1 1v11H5V6a1 1 0 0 1 1-1Zm-4 12h20l-1 2H3l-1-2Z"/>',
  camera: '<path d="M4 7h4l2-2h4l2 2h4a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3"/>',
  water: '<path d="M12 3c-3 4-6 7-6 11a6 6 0 0 0 12 0c0-4-3-7-6-11Z"/>',
  building: '<path d="M4 20h16M6 20V8l6-4 6 4v12M9 11h1m4 0h1m-6 3h1m4 0h1m-4 6v-3h2v3"/>',
  search: '<circle cx="10.7" cy="10.7" r="5.7"/><path d="m15 15 4 4"/>',
  check: '<path d="m5 12 5 5L19 8"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  qr: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zm7 0v4m0 3h-4m-3 0h.01"/>',
  download: '<path d="M12 3v11m-4-4 4 4 4-4M5 17v3h14v-3"/>',
  exit: '<path d="M11 5H5v14h6m-1-7h10m-4-4 4 4-4 4"/>',
  user: '<circle cx="12" cy="8" r="3"/><path d="M5 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/>',
  calendar: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 3v5m8-5v5M4 10h16"/>',
  refresh: '<path d="M4 11a8 8 0 1 1 2 6m-2-11v5h5"/>',
};

export function icon(name, extra = "") {
  return `<svg class="icon ${extra}" viewBox="0 0 24 24" aria-hidden="true">${paths[name] ?? paths.box}</svg>`;
}

export function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[character]));
}

export const screens = {
  overview: "Overview",
  maintenance: "Maintenance",
  catalog: "LabLedger",
};

export const issueCategories = ["Electrical", "Facilities", "IT & AV", "Plumbing", "Other"];
export const itemCategories = ["Electronics", "Computing", "Media", "Tools"];

const flagNames = {
  open: "Open", in_progress: "In progress", resolved: "Resolved",
  ready: "Available", routine: "Routine", high: "High", urgent: "Urgent",
  available: "Available", reserved: "Reserved", checked_out: "Checked out",
  maintenance: "Maintenance", returned: "Returned", cancelled: "Cancelled", overdue: "Overdue",
};

export const initials = name => name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
export const issueNumber = id => `MT-${String(1000 + Number(id)).padStart(4, "0")}`;
const day = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const moment = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const dateLabel = value => value ? day.format(value) : "—";
export const timeLabel = value => value ? moment.format(value) : "—";
export const dueStatus = loan => loan.status === "checked_out" && loan.due_at < Date.now() ? "overdue" : loan.status;
export const isActive = loan => ["reserved", "checked_out"].includes(loan.status);
export const itemAppearance = category => ({
  Electronics: ["bolt", "tone-green"], Computing: ["laptop", "tone-blue"],
  Media: ["camera", "tone-violet"], Tools: ["tools", "tone-amber"],
}[category] ?? ["box", "tone-green"]);

export function issueAppearance(category) {
  return ({
    Electrical: ["bolt", "tone-amber"], Facilities: ["building", "tone-green"],
    "IT & AV": ["laptop", "tone-violet"], Plumbing: ["water", "tone-blue"],
  })[category] ?? ["ticket", "tone-green"];
}

export function button(label, action, options = {}) {
  const { kind = "", image = "", id = "", extra = "" } = options;
  return `<button type="button" class="button ${kind}" data-action="${action}" data-id="${safe(id)}" ${extra}>
    ${image ? icon(image) : ""}${safe(label)}</button>`;
}

export function flag(type) {
  return `<span class="flag ${safe(type)}"><i></i>${safe(flagNames[type] ?? type)}</span>`;
}

export function empty(title, detail, action = "") {
  return `<div class="empty"><strong>${safe(title)}</strong>${safe(detail)}${action}</div>`;
}

export function options(values, selected = "") {
  return values.map(value => {
    const id = typeof value === "string" ? value : value.id;
    const name = typeof value === "string" ? value : value.name;
    return `<option value="${safe(id)}" ${id === selected ? "selected" : ""}>${safe(name)}</option>`;
  }).join("");
}

export function tabs(group, values, selected) {
  return `<div class="segments" role="group" aria-label="${group === "issueStatus" ? "Report status" : "Equipment view"}">
    ${values.map(([id, label]) => `<button type="button" data-filter="${group}" data-value="${id}" aria-pressed="${selected === id}">${label}</button>`).join("")}
  </div>`;
}

export function search(filter, value, placeholder) {
  return `<label class="search">${icon("search", "small-icon")}<span class="sr-only">${placeholder}</span>
    <input type="search" data-filter="${filter}" value="${safe(value)}" placeholder="${placeholder}"></label>`;
}

export function shell(screen, data, content) {
  const actor = data.actor;
  const roleName = actor.role === "staff" ? "Staff" : "Student";
  const links = [["overview", "grid"], ["maintenance", "tools"], ["catalog", "box"]];
  const demoChoices = [
    { id: "staff", name: "Maya · Staff" },
    { id: "student", name: "Ashfaqur · Student" },
    { id: "classmate", name: "Nadia · Student" },
  ];
  return `<div class="shell">
    <aside class="sidebar">
      <a class="brand" href="#overview" aria-label="CampusOps overview"><img src="/assets/mark.svg" width="39" height="39" alt=""><span>CampusOps</span></a>
      <div class="nav-label">Workspace</div>
      <nav class="nav" aria-label="CampusOps">
        ${links.map(([id, glyph]) => `<a class="nav-link" href="#${id}" ${screen === id ? 'aria-current="page"' : ""}>${icon(glyph)}${screens[id]}</a>`).join("")}
      </nav>
      <div class="sidebar-footer"><div class="workspace-chip">
        <span class="avatar" aria-hidden="true">${safe(initials(actor.name))}</span>
        <div><strong>${safe(actor.name)}</strong><span>${roleName}${actor.isDemo ? " · Demo workspace" : ""}</span></div>
      </div></div>
    </aside>
    <div class="main-shell">
      <header class="topbar">
        <span class="breadcrumb">${icon(links.find(link => link[0] === screen)?.[1] ?? "grid", "small-icon")} <strong>${screens[screen]}</strong></span>
        <div class="top-actions">
          ${actor.isDemo && data.demoEnabled ? `<label class="demo-select"><span>Demo role</span><select id="role-switch" aria-label="Demo account">${options(demoChoices, actor.demoKey)}</select></label>` :
            button("Sign out", "logout", { image: "exit" })}
          <span class="avatar" aria-hidden="true">${safe(initials(actor.name))}</span>
        </div>
      </header>
      <main class="content" id="main-content">${content}</main>
    </div>
  </div>`;
}

function issueRow(issue, compact = false) {
  const [glyph, tone] = issueAppearance(issue.category);
  return `<button type="button" class="report-row" data-action="issue" data-id="${issue.id}">
    <span class="row-icon ${tone}">${icon(glyph)}</span>
    <span class="row-body"><span class="row-title">${safe(issue.title)}</span>
      <span class="row-meta">${compact ? "" : `<span class="id-tag">${issueNumber(issue.id)}</span>`}<span>${safe(issue.location)}</span><span>${compact ? dateLabel(issue.updated_at) : safe(issue.assignee ?? "Unassigned")}</span></span>
    </span>
    <span class="status-row">${!compact && issue.priority !== "routine" ? flag(issue.priority) : ""}${flag(issue.status)}</span>
    <span class="row-arrow">${icon("chevron")}</span>
  </button>`;
}

function itemRow(item) {
  const [glyph, tone] = itemAppearance(item.category);
  return `<button type="button" class="item-row" data-action="item" data-id="${safe(item.id)}">
    <span class="row-icon ${tone}">${icon(glyph)}</span>
    <span class="row-body"><span class="row-title">${safe(item.name)}</span>
    <span class="row-meta"><span>${safe(item.code)}</span><span>${safe(item.location)}</span></span></span>
    ${flag(item.availability)}<span class="row-arrow">${icon("chevron")}</span>
  </button>`;
}

function metric(name, count, glyph, tone, id, action) {
  return `<button class="metric" data-action="${action}" data-id="${id}" type="button">
    <span class="metric-top"><span class="metric-icon ${tone}">${icon(glyph)}</span><span class="metric-number">${count}</span></span>
    <span class="metric-label">${name}</span>
  </button>`;
}

export function overview(data) {
  const counts = {
    open: data.issues.filter(issue => issue.status === "open").length,
    active: data.issues.filter(issue => issue.status === "in_progress").length,
    stock: data.equipment.filter(item => item.availability === "available").length,
    loans: data.loans.filter(isActive).length,
  };
  const featured = [...data.equipment].sort((a, b) => Number(b.availability === "available") - Number(a.availability === "available")).slice(0, 4);
  return `<section class="hero" aria-labelledby="hero-title">
    <div class="hero-copy">
      <span class="hero-tag">${icon("building")} Campus services</span>
      <h1 id="hero-title">Campus operations</h1>
      <p>Report a problem, follow a repair, or borrow equipment for your next lab.</p>
      <div class="hero-actions">
        ${button("Report an issue", "report", { kind: "lime", image: "plus" })}
        <a class="button ghost-light" href="#catalog">${icon("box")} Browse equipment</a>
      </div>
    </div>
  </section>
  <section class="metric-grid" aria-label="Workspace totals">
    ${metric("Open reports", counts.open, "ticket", "tone-blue", "open", "go-issues")}
    ${metric("In progress", counts.active, "clock", "tone-amber", "in_progress", "go-issues")}
    ${metric("Available equipment", counts.stock, "box", "tone-green", "available", "go-catalog")}
    ${metric("Active loans", counts.loans, "check", "tone-violet", "active", "go-loans")}
  </section>
  <div class="overview-grid">
    <section class="panel" aria-labelledby="reports-heading">
      <header class="panel-header"><div><h2 id="reports-heading">Recent reports</h2><p>${data.actor.role === "staff" ? "Latest maintenance activity across campus" : "Maintenance reports you submitted"}</p></div>
        <a class="button quiet" href="#maintenance">View reports ${icon("arrow")}</a>
      </header>
      ${data.issues.slice(0, 5).map(issue => issueRow(issue, true)).join("") || empty("No reports yet", "Report an issue to start tracking its progress.")}
    </section>
    <section class="panel" aria-labelledby="equipment-heading">
      <header class="panel-header"><div><h2 id="equipment-heading">Lab equipment</h2><p>Shared gear and current availability</p></div>
        <a class="button quiet" href="#catalog">View catalog ${icon("arrow")}</a>
      </header>
      ${featured.map(itemRow).join("") || empty("No equipment yet", "Equipment appears here when staff add it to LabLedger.")}
    </section>
  </div>`;
}

export function maintenance(data, filters) {
  return `<section class="page-heading"><div><h1>Maintenance</h1><p>Report campus issues and follow them through repair.</p></div>
    ${button("Report an issue", "report", { kind: "primary", image: "plus" })}
  </section>
  <div class="toolbar">
    ${tabs("issueStatus", [["all", "All"], ["open", "Open"], ["in_progress", "In progress"], ["resolved", "Resolved"]], filters.issueStatus)}
    <div class="filters">
      ${search("issueQuery", filters.issueQuery, "Search reports")}
      <select data-filter="issueLocation" aria-label="Filter by location">${options([{ id: "", name: "All locations" }, ...data.locations], filters.issueLocation)}</select>
    </div>
  </div><section id="results" aria-label="Maintenance reports">${issueResults(data, filters)}</section>`;
}

export function issueResults(data, filters) {
  const needle = filters.issueQuery.trim().toLowerCase();
  const selected = data.issues.filter(issue =>
    (filters.issueStatus === "all" || issue.status === filters.issueStatus) &&
    (!filters.issueLocation || issue.location_id === filters.issueLocation) &&
    (!needle || [issue.title, issue.location, issue.category, issueNumber(issue.id)].some(value => value.toLowerCase().includes(needle))),
  );
  if (selected.length === 0) return `<div class="panel">${empty("No matching reports", "Try a different search or status filter.", button("Clear filters", "clear-issues", { kind: "quiet" }))}</div>`;
  return `<p class="results-count">${selected.length} ${selected.length === 1 ? "report" : "reports"}</p>
    <div class="report-stack">${selected.map(issue => issueRow(issue)).join("")}</div>`;
}

function equipmentCard(item, staff) {
  const [glyph, tone] = itemAppearance(item.category);
  return `<article class="panel equipment-card" aria-label="${safe(item.name)}">
    <div class="equipment-illustration ${tone}">${icon(glyph)}</div>
    <div class="equipment-tags"><span class="id-tag">${safe(item.code)}</span>${flag(item.availability)}</div>
    <h2>${safe(item.name)}</h2><p>${safe(item.description)}</p>
    <div class="equipment-footer"><span>${icon("map")}${safe(item.location)}</span>
    ${!staff && item.availability === "available" ?
      button("Reserve", "reserve", { kind: "primary", id: item.id }) :
      button("Details", "item", { id: item.id })}
    </div>
  </article>`;
}

function loanRow(loan, staff) {
  const [glyph, tone] = itemAppearance(loan.category);
  return `<button class="item-row" type="button" data-action="loan" data-id="${safe(loan.id)}">
    <span class="row-icon ${tone}">${icon(glyph)}</span>
    <span class="row-body"><span class="row-title">${safe(loan.name)}</span>
    <span class="row-meta"><span>${safe(loan.code)}</span>
    ${staff ? `<span>${safe(loan.borrower)}</span>` : ""}
    ${loan.due_at && loan.status === "checked_out" ? `<span>Due ${dateLabel(loan.due_at)}</span>` : `<span>${dateLabel(loan.created_at)}</span>`}</span></span>
    ${flag(dueStatus(loan))}<span class="row-arrow">${icon("chevron")}</span>
  </button>`;
}

export function catalog(data, filters) {
  const staff = data.actor.role === "staff";
  return `<section class="page-heading"><div><h1>LabLedger</h1><p>Reserve, check out, and return shared lab equipment.</p></div>
    ${staff ? `<div class="heading-buttons">${button("Scan asset", "scan", { image: "qr" })}${button("Add equipment", "add-item", { kind: "primary", image: "plus" })}</div>` : ""}
  </section>
  <div class="toolbar">
    ${tabs("labTab", [["catalog", "Equipment catalog"], ["loans", staff ? "All loans" : "My loans"]], filters.labTab)}
    <div class="filters">
      ${search("labQuery", filters.labQuery, filters.labTab === "loans" ? "Search loans" : "Search equipment")}
      ${filters.labTab === "catalog" ?
        `<select data-filter="labCategory" aria-label="Filter equipment category">${options([{ id: "", name: "All categories" }, ...itemCategories], filters.labCategory)}</select>
        <select data-filter="labAvailability" aria-label="Filter availability">${options([{ id: "", name: "Any availability" }, { id: "available", name: "Available" }, { id: "maintenance", name: "Maintenance" }], filters.labAvailability)}</select>` :
        `<select data-filter="loanState" aria-label="Filter loan status">${options([{ id: "all", name: "All statuses" }, { id: "active", name: "Active" }, { id: "overdue", name: "Overdue" }, { id: "finished", name: "Closed" }], filters.loanState)}</select>`}
    </div>
  </div><section id="results" aria-label="LabLedger results">${labResults(data, filters)}</section>`;
}

export function labResults(data, filters) {
  const staff = data.actor.role === "staff";
  const needle = filters.labQuery.trim().toLowerCase();
  if (filters.labTab === "loans") {
    const rows = data.loans.filter(loan =>
      (!needle || [loan.name, loan.code, ...(staff ? [loan.borrower] : [])].some(value => value.toLowerCase().includes(needle))) &&
      (filters.loanState === "all" || (filters.loanState === "active" && isActive(loan)) ||
       (filters.loanState === "finished" && !isActive(loan)) ||
       (filters.loanState === "overdue" && dueStatus(loan) === "overdue")),
    );
    return `<p class="results-count">${rows.length} ${rows.length === 1 ? "loan" : "loans"}</p><div class="panel">
      ${rows.map(loan => loanRow(loan, staff)).join("") || empty("No matching loans", "Reservations, checkouts, and returns appear here.")}</div>`;
  }
  const matches = data.equipment.filter(item =>
    (!needle || [item.name, item.code, item.location].some(value => value.toLowerCase().includes(needle))) &&
    (!filters.labCategory || item.category === filters.labCategory) &&
    (!filters.labAvailability || item.availability === filters.labAvailability),
  );
  if (!matches.length) return `<div class="panel">${empty("No matching equipment", "Try another search or change the filters.", button("Clear filters", "clear-lab", { kind: "quiet" }))}</div>`;
  return `<p class="results-count">${matches.length} ${matches.length === 1 ? "item" : "items"}</p>
    <div class="catalog">${matches.map(item => equipmentCard(item, staff)).join("")}</div>`;
}
