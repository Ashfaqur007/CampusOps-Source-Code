import {
  button, dueStatus, flag, icon, isActive, issueCategories, issueNumber, itemCategories,
  options, safe, timeLabel,
} from "./ui.mjs";

const formError = '<p class="form-error" data-form-error role="alert" hidden></p>';

function submit(label) {
  return `<div class="form-actions">${button("Cancel", "close")}<button class="button primary" type="submit">${label}</button></div>`;
}

function form(name, fields, label, id = "") {
  return `<form class="form" data-form="${name}" data-id="${safe(id)}">
    ${fields}${formError}${submit(label)}
  </form>`;
}

function textField(name, label, placeholder, min, max) {
  return `<label>${label}<input name="${name}" minlength="${min}" maxlength="${max}" placeholder="${placeholder}" required></label>`;
}

function commentField(label, placeholder, min = 0, max = 500) {
  return `<label>${label}<textarea name="note" minlength="${min}" maxlength="${max}" placeholder="${placeholder}" ${min ? "required" : ""}></textarea></label>`;
}

function locationField(locations) {
  return `<label>Location<select name="locationId" required><option value="">Choose a location</option>${options(locations)}</select></label>`;
}

function categoryField(categories) {
  return `<label>Category<select name="category">${options(categories)}</select></label>`;
}

export function reportForm(locations) {
  return form("report", `
    ${textField("title", "Issue title", "e.g. Projector won’t turn on in Room 204", 5, 100)}
    <div class="form-grid">${locationField(locations)}${categoryField(issueCategories)}</div>
    <label>Priority<select name="priority">
      <option value="routine">Routine</option><option value="high">High</option><option value="urgent">Urgent</option>
    </select></label>
    <label>Description<textarea name="description" required minlength="10" maxlength="1000" placeholder="Describe what happened and where staff can find it."></textarea></label>
  `, "Submit report");
}

const eventNames = {
  reported: "Reported", assigned: "Assigned", in_progress: "Work started",
  resolved: "Resolved", open: "Reopened", comment: "Commented",
};

export function issueDetail(issue, events, data) {
  const showActions = data.actor.role === "staff";
  const eventList = events.map(event => `
    <li><div><strong>${safe(eventNames[event.kind] ?? event.kind)} · ${safe(event.actor)}</strong>
      <time datetime="${new Date(event.created_at).toISOString()}">${timeLabel(event.created_at)}</time>
      ${event.note ? `<p>${safe(event.note)}</p>` : ""}</div></li>`
  ).join("");
  return `
  <section class="modal-section">
    <div class="detail-tags">${flag(issue.status)}${flag(issue.priority)}</div>
    <p class="detail-copy">${safe(issue.description)}</p>
    <p class="meta-line"><span>${safe(issue.location)}</span><span>·</span><span>${safe(issue.category)}</span><span>·</span><span>Reported by ${safe(issue.reporter)}</span></p>
    <p class="meta-line">Assigned to ${safe(issue.assignee ?? "no one")}</p>
  </section>
  ${showActions ? `<section class="modal-section">
    ${issue.status !== "resolved" ? `
      <form class="form" data-form="assign" data-id="${issue.id}">
        <div class="inline-form"><label>Assign to<select name="assigneeId" aria-label="Staff assignee" required><option value="">Choose staff</option>${options(data.staff, issue.assignee_id)}</select></label>
        <button class="button" type="submit">Save assignment</button></div>${formError}
      </form>` : ""}
    <div class="detail-actions">
      ${issue.status === "open" ? button("Start work", "start-issue", { id: issue.id }) : ""}
      ${issue.status !== "resolved" ? button("Resolve report", "resolve-issue", { kind: "primary", image: "check", id: issue.id }) :
        button("Reopen report", "reopen-issue", { id: issue.id })}
    </div></section>` : ""}
  <section class="modal-section" aria-labelledby="history-heading">
    <h3 id="history-heading">Activity</h3><ol class="timeline">${eventList}</ol>
    <form class="form comment-form" data-form="comment" data-id="${issue.id}">
      ${commentField("Add a comment", "Add an update or request more information.", 1)}
      ${formError}<div class="form-actions"><button class="button" type="submit">Post comment</button></div>
    </form>
  </section>`;
}

export function resolveForm(issueId) {
  return form("resolve", commentField("Resolution note", "e.g. Replaced the HDMI adapter and tested the projector.", 3), "Resolve report", issueId);
}

export function reserveForm(item) {
  return form("reserve", `<p>${safe(item.description)}</p>
    <p class="meta-line">Pick up at ${safe(item.location)} · ${safe(item.code)}</p>
    <label>Loan duration<select name="days"><option value="1">1 day</option><option value="3" selected>3 days</option><option value="7">7 days</option></select></label>
    <p class="meta-line">The loan starts when staff check out the item.</p>`, "Confirm reservation", item.id);
}

export function itemDetail(item, data) {
  const staff = data.actor.role === "staff";
  const loan = data.loans.find(entry => entry.equipment_id === item.id && isActive(entry));
  return `<section class="modal-section">
    <div class="detail-tags">${flag(item.availability)}<span class="id-tag">${safe(item.code)}</span></div>
    <p class="detail-copy">${safe(item.description)}</p>
    <p class="meta-line">${safe(item.location)} · ${safe(item.category)}</p>
  </section>
  ${staff ? `<section class="modal-section">
    <div class="qr-box"><canvas id="asset-qr" aria-label="QR code for ${safe(item.code)}"></canvas><span>${safe(item.code)}</span></div>
    <div class="detail-actions">
      ${button("Download QR label", "download-qr", { image: "download", id: item.id })}
      ${loan ? button("View active loan", "loan", { id: loan.id }) :
        item.condition === "maintenance" ? button("Return to service", "ready-item", { kind: "primary", id: item.id }) :
          button("Mark for maintenance", "hold-item", { id: item.id })}
    </div>
  </section>` : item.availability === "available" ?
    `<section class="modal-section">${button("Reserve this item", "reserve", { kind: "primary", id: item.id })}</section>` :
    loan ? `<section class="modal-section">${button("View my loan", "loan", { id: loan.id })}</section>` : ""}`;
}

export function itemForm(locations) {
  return form("item", `
    ${textField("name", "Equipment name", "e.g. Digital Oscilloscope", 3, 80)}
    <div class="form-grid">${textField("code", "Asset code", "e.g. KIT-104", 5, 21)}${categoryField(itemCategories)}</div>
    ${locationField(locations)}
    <label>Description<textarea name="description" maxlength="250" placeholder="Include what comes with the item."></textarea></label>
  `, "Add equipment");
}

export function loanDetail(loan, data) {
  const staff = data.actor.role === "staff";
  return `<div class="detail-tags">${flag(dueStatus(loan))}<span class="id-tag">${safe(loan.code)}</span></div>
    <p class="detail-copy">${staff ? `${safe(loan.borrower)} · ` : ""}${safe(loan.location)}</p>
    <div class="meta-line">Reserved ${timeLabel(loan.created_at)} · ${loan.days} ${loan.days === 1 ? "day" : "days"}</div>
    ${loan.checked_out_at ? `<div class="meta-line">Picked up ${timeLabel(loan.checked_out_at)} · Due ${timeLabel(loan.due_at)}</div>` : ""}
    ${loan.ended_at ? `<div class="meta-line">Closed ${timeLabel(loan.ended_at)}${loan.return_condition ? ` · Condition ${safe(loan.return_condition)}` : ""}</div>` : ""}
    ${loan.note ? `<p class="detail-copy">${safe(loan.note)}</p>` : ""}
    <div class="detail-actions">
    ${loan.status === "reserved" ? `${staff ? button("Check out equipment", "pickup", { kind: "primary", id: loan.id }) : ""}
      ${button("Cancel reservation", "cancel-loan", { kind: "danger", id: loan.id })}` : ""}
    ${loan.status === "checked_out" && staff ? button("Record return", "return-form", { kind: "primary", id: loan.id }) : ""}
    </div>`;
}

export function returnForm(loan) {
  return form("return", `
    <p class="meta-line">${safe(loan.code)} · ${safe(loan.borrower)}</p>
    <label>Return condition<select name="condition">
      <option value="good">Good condition</option><option value="damaged">Damaged · send to maintenance</option>
    </select></label>
    ${commentField("Return note", "Describe any damage or missing parts.")}
  `, "Complete return", loan.id);
}

export function scanForm() {
  return `<form class="form" data-form="scan">
    <div class="inline-form"><label>Asset code<input name="assetCode" placeholder="e.g. KIT-101" required maxlength="28" autocomplete="off"></label>
      <button type="submit" class="button primary">Find item</button></div>
  </form>
  <div class="scan-tools">${button("Use camera", "camera", { image: "camera" })}${button("Scan an image", "scan-image", { image: "qr" })}</div>
  <input type="file" id="scan-file" accept="image/*" hidden>
  <video class="scan-video" id="scan-video" playsinline muted hidden></video>
  <p class="meta-line" id="scan-message" role="status">Scan a CampusOps asset label or enter its printed code.</p>
  <div class="scan-result" id="scan-result" hidden></div>`;
}

export function scanMatch(item, loan) {
  return `<strong>${safe(item.name)}</strong><p class="meta-line">${safe(item.code)} · ${safe(item.location)}</p>
    <div class="detail-tags">${flag(item.availability)}${loan ? `<span>${safe(loan.borrower)}</span>` : ""}</div>
    <div class="detail-actions">
    ${loan?.status === "reserved" ? button("Check out equipment", "pickup", { kind: "primary", id: loan.id }) :
      loan?.status === "checked_out" ? button("Record return", "return-form", { kind: "primary", id: loan.id }) :
        button("View equipment", "item", { id: item.id })}
    </div>`;
}

export function issueDialogTitle(issue) {
  return { title: issue.title, subtitle: `${issueNumber(issue.id)} · ${issue.location}` };
}
