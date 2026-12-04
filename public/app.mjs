import {
  button, catalog, icon, issueResults, labResults, maintenance, overview, safe, screens, shell,
} from "./ui.mjs";
import {
  issueDetail, issueDialogTitle, itemDetail, itemForm, loanDetail, reportForm, reserveForm,
  resolveForm, returnForm, scanForm, scanMatch,
} from "./dialogs.mjs";
import { assetCode, fromImage, fromVideo, paintLabel } from "./qr.mjs";

const app = document.querySelector("#app");
const dialog = document.querySelector("#dialog");
const toast = document.querySelector("#toast");
const defaults = {
  issueStatus: "all", issueQuery: "", issueLocation: "",
  labTab: "catalog", labQuery: "", labCategory: "", labAvailability: "", loanState: "all",
};
const filters = { ...defaults };
let data;
let currentDialog = "";
let camera;
let cameraFrame;
let cameraSequence = 0;
let activeToast;

async function api(path, method = "GET", payload) {
  const response = await fetch(`/api/${path}`, {
    method,
    headers: payload === undefined ? undefined : { "Content-Type": "application/json" },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "The request could not be completed.");
  return body;
}

function screen() {
  const id = location.hash.slice(1);
  return Object.hasOwn(screens, id) ? id : "overview";
}

function announce(message, error = false) {
  toast.textContent = message;
  toast.classList.toggle("error", error);
  toast.hidden = false;
  clearTimeout(activeToast);
  activeToast = setTimeout(() => { toast.hidden = true; }, 3800);
}

function navigate(id, newFilters = {}) {
  Object.assign(filters, newFilters);
  if (screen() === id) render();
  else location.hash = id;
}

function loginPage() {
  return `<main class="login">
    <div class="login-image" aria-hidden="true"></div>
    <div class="login-content"><form class="form login-form" data-form="login">
      <div class="brand"><img src="/assets/mark.svg" alt="" width="39" height="39"><span>CampusOps</span></div>
      <h1>Sign in</h1><p>Access campus maintenance and LabLedger.</p>
      <label>Email<input name="email" type="email" autocomplete="username" required maxlength="160"></label>
      <label>Password<input name="password" type="password" autocomplete="current-password" required maxlength="160"></label>
      <p class="form-error" data-form-error role="alert" hidden></p>
      <button type="submit" class="button primary block">Sign in</button>
      ${data?.demoEnabled ? button("Open demo", "open-demo", { kind: "block" }) : ""}
    </form></div>
  </main>`;
}

function render() {
  if (!data?.actor) {
    app.innerHTML = loginPage();
    return;
  }
  const id = screen();
  const page = id === "maintenance" ? maintenance(data, filters) :
    id === "catalog" ? catalog(data, filters) : overview(data);
  app.innerHTML = shell(id, data, page);
}

function updateResults() {
  const results = document.querySelector("#results");
  if (!results) return;
  const id = screen();
  results.innerHTML = id === "maintenance" ? issueResults(data, filters) : labResults(data, filters);
}

async function refresh() {
  data = await api("bootstrap");
  render();
}

async function initialize() {
  try {
    data = await api("bootstrap");
    if (!data.actor && data.demoEnabled) {
      await api("demo", "POST", { role: "staff" });
      data = await api("bootstrap");
    }
    render();
  } catch (error) {
    app.innerHTML = `<main class="content"><section class="panel empty">
      <strong>CampusOps could not load</strong><p>${safe(error.message)}</p>
      ${button("Try again", "retry", { image: "refresh", kind: "primary" })}
    </section></main>`;
  }
}

function stopCamera() {
  cameraSequence++;
  cancelAnimationFrame(cameraFrame);
  if (camera) camera.getTracks().forEach(track => track.stop());
  camera = null;
}

function showDialog(title, content, { subtitle = "", key = "" } = {}) {
  stopCamera();
  currentDialog = key;
  dialog.innerHTML = `<header class="dialog-header"><div><h2 id="dialog-title">${safe(title)}</h2>${subtitle ? `<p>${safe(subtitle)}</p>` : ""}</div>
    ${button("", "close", { kind: "icon-only", image: "close", extra: 'aria-label="Close dialog"' })}
  </header><div class="dialog-body">${content}</div>`;
  if (!dialog.open) dialog.showModal();
}

function hideDialog() {
  stopCamera();
  currentDialog = "";
  if (dialog.open) dialog.close();
}

dialog.addEventListener("close", () => {
  if (dialog.open) return;
  stopCamera();
  currentDialog = "";
});

function assetById(id) {
  return data.equipment.find(item => item.id === id);
}

function loanById(id) {
  return data.loans.find(loan => loan.id === id);
}

async function openIssue(id) {
  const key = `issue:${id}`;
  showDialog("Maintenance report", '<p role="status">Loading report…</p>', { key });
  try {
    const { issue, events } = await api(`issues/${id}`);
    if (currentDialog !== key || !dialog.open) return;
    const { title, subtitle } = issueDialogTitle(issue);
    showDialog(title, issueDetail(issue, events, data), { subtitle, key });
  } catch (error) {
    if (currentDialog === key && dialog.open) {
      showDialog("Maintenance report", `<p class="form-error" role="alert">${safe(error.message)}</p>`, { key });
    }
  }
}

function showItem(id) {
  const item = assetById(id);
  if (!item) return announce("Equipment was not found.", true);
  showDialog(item.name, itemDetail(item, data), { subtitle: item.category, key: `item:${id}` });
  const label = document.querySelector("#asset-qr");
  if (label) paintLabel(label, item.code);
}

function showLoan(id) {
  const loan = loanById(id);
  if (!loan) return announce("Loan was not found.", true);
  showDialog(loan.name, loanDetail(loan, data), { subtitle: "Equipment loan", key: `loan:${id}` });
}

function showReserve(id) {
  const item = assetById(id);
  if (!item) return announce("Equipment was not found.", true);
  showDialog("Reserve equipment", reserveForm(item), { subtitle: item.name, key: `reserve:${id}` });
}

function formMessage(form, error) {
  const field = form.querySelector("[data-form-error]");
  if (!field) return announce(error, true);
  field.textContent = error;
  field.hidden = false;
}

function scanMessage(message) {
  const field = document.querySelector("#scan-message");
  if (field) field.textContent = message;
}

function findAsset(code) {
  const result = document.querySelector("#scan-result");
  if (!result) return;
  const scanned = assetCode(code ?? "");
  const item = data.equipment.find(entry => entry.code === scanned);
  if (!item) {
    scanMessage(scanned ? `No equipment matches ${scanned} in this workspace.` : "Enter an asset code such as KIT-101.");
    result.hidden = true;
    return;
  }
  const loan = data.loans.find(entry => entry.equipment_id === item.id && ["reserved", "checked_out"].includes(entry.status));
  scanMessage(`Found ${item.code}.`);
  const codeInput = dialog.querySelector("[name=assetCode]");
  if (codeInput) codeInput.value = item.code;
  result.innerHTML = scanMatch(item, loan);
  result.hidden = false;
}

async function startCamera() {
  stopCamera();
  const sequence = cameraSequence;
  const video = document.querySelector("#scan-video");
  if (!navigator.mediaDevices?.getUserMedia) {
    scanMessage("Camera access requires a secure browser window. Scan an image or enter the asset code.");
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    if (sequence !== cameraSequence || currentDialog !== "scan") {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    camera = stream;
    video.srcObject = stream;
    video.hidden = false;
    await video.play();
    scanMessage("Point the camera at an asset QR label.");
    let previous = 0;
    function detect(now) {
      if (sequence !== cameraSequence) return;
      if (now - previous > 220) {
        previous = now;
        const value = fromVideo(video);
        if (assetCode(value ?? "")) {
          stopCamera();
          video.hidden = true;
          findAsset(value);
          return;
        }
      }
      cameraFrame = requestAnimationFrame(detect);
    }
    cameraFrame = requestAnimationFrame(detect);
  } catch {
    if (sequence === cameraSequence && currentDialog === "scan") {
      stopCamera();
      video.hidden = true;
      scanMessage("Camera unavailable. Scan an image or enter the printed asset code.");
    }
  }
}

function downloadLabel(id) {
  const item = assetById(id);
  const canvas = document.querySelector("#asset-qr");
  if (!item || !canvas) return;
  const download = document.createElement("a");
  download.href = canvas.toDataURL("image/png");
  download.download = `${item.code.toLowerCase()}-qr.png`;
  download.click();
  announce(`QR label for ${item.code} downloaded.`);
}

async function mutateIssue(id, payload, message) {
  await api(`issues/${id}`, "PATCH", payload);
  await refresh();
  await openIssue(id);
  announce(message);
}

async function mutateLoan(id, payload, message) {
  const scannerOpen = currentDialog === "scan";
  await api(`loans/${id}`, "PATCH", payload);
  await refresh();
  if (scannerOpen) {
    const loan = loanById(id);
    if (loan) findAsset(loan.code);
  } else showLoan(id);
  announce(message);
}

async function setCondition(id, condition) {
  await api(`equipment/${id}`, "PATCH", { condition });
  await refresh();
  showItem(id);
  announce(condition === "ready" ? "Equipment is available again." : "Equipment marked for maintenance.");
}

const actions = {
  retry: initialize,
  close: hideDialog,
  report: () => showDialog("Report an issue", reportForm(data.locations), { subtitle: "Tell campus staff what needs attention.", key: "report" }),
  issue: openIssue,
  item: showItem,
  loan: showLoan,
  reserve: showReserve,
  "go-issues": id => navigate("maintenance", { issueStatus: id, issueQuery: "", issueLocation: "" }),
  "go-catalog": id => navigate("catalog", { labTab: "catalog", labAvailability: id, labQuery: "", labCategory: "" }),
  "go-loans": id => navigate("catalog", { labTab: "loans", loanState: id, labQuery: "" }),
  "clear-issues": () => navigate("maintenance", { issueQuery: "", issueLocation: "", issueStatus: "all" }),
  "clear-lab": () => navigate("catalog", { labQuery: "", labAvailability: "", labCategory: "" }),
  "start-issue": id => mutateIssue(id, { action: "start" }, "Repair marked in progress."),
  "reopen-issue": id => mutateIssue(id, { action: "reopen" }, "Report reopened."),
  "resolve-issue": id => showDialog("Resolve report", resolveForm(id), { subtitle: "Record what was done to fix the issue.", key: `resolve:${id}` }),
  pickup: id => mutateLoan(id, { action: "pickup" }, "Equipment checked out."),
  "cancel-loan": id => mutateLoan(id, { action: "cancel" }, "Reservation cancelled."),
  "return-form": id => {
    const loan = loanById(id);
    if (loan) showDialog("Record return", returnForm(loan), { subtitle: loan.name, key: `return:${id}` });
  },
  "add-item": () => showDialog("Add equipment", itemForm(data.locations), { subtitle: "Create a catalog entry and QR asset label.", key: "add-item" }),
  "ready-item": id => setCondition(id, "ready"),
  "hold-item": id => setCondition(id, "maintenance"),
  "download-qr": downloadLabel,
  scan: () => showDialog("Scan asset", scanForm(), { key: "scan" }),
  camera: startCamera,
  "scan-image": () => document.querySelector("#scan-file")?.click(),
  logout: async () => {
    await api("logout", "POST");
    await refresh();
  },
  "open-demo": async () => {
    await api("demo", "POST", { role: "staff" });
    await refresh();
  },
};

const submissions = {
  async report(body) {
    const { id } = await api("issues", "POST", body);
    hideDialog();
    Object.assign(filters, { issueStatus: "all", issueLocation: "", issueQuery: "" });
    location.hash = "maintenance";
    await refresh();
    await openIssue(id);
    announce("Maintenance report submitted.");
  },
  assign: (body, id) => mutateIssue(id, { action: "assign", ...body }, "Assignment saved."),
  resolve: (body, id) => mutateIssue(id, { action: "resolve", ...body }, "Report resolved."),
  async comment(body, id) {
    await api(`issues/${id}/comments`, "POST", body);
    await openIssue(id);
    announce("Comment added.");
  },
  async reserve(body, id) {
    const result = await api("loans", "POST", { equipmentId: id, days: Number(body.days) });
    hideDialog();
    Object.assign(filters, { labTab: "loans", labQuery: "", loanState: "all" });
    location.hash = "catalog";
    await refresh();
    showLoan(result.id);
    announce("Equipment reserved.");
  },
  return: (body, id) => mutateLoan(id, { action: "return", ...body },
    body.condition === "damaged" ? "Return recorded. Equipment moved to maintenance." : "Return recorded. Equipment is available."),
  async item(body) {
    const { id } = await api("equipment", "POST", body);
    await refresh();
    showItem(id);
    announce("Equipment added to the catalog.");
  },
  scan: body => findAsset(body.assetCode),
  async login(body) {
    await api("login", "POST", body);
    await refresh();
  },
};

document.addEventListener("click", async event => {
  const filter = event.target.closest("button[data-filter]");
  if (filter) {
    filters[filter.dataset.filter] = filter.dataset.value;
    if (filter.dataset.filter === "labTab") {
      filters.labQuery = "";
      render();
      document.querySelector(`[data-filter="labTab"][aria-pressed="true"]`)?.focus();
    } else {
      for (const candidate of document.querySelectorAll(`button[data-filter="${filter.dataset.filter}"]`)) {
        candidate.setAttribute("aria-pressed", String(candidate === filter));
      }
      updateResults();
    }
    return;
  }

  const target = event.target.closest("[data-action]");
  const action = actions[target?.dataset.action];
  if (!action || target.disabled) return;
  target.disabled = true;
  try {
    await action(target.dataset.id);
  } catch (error) {
    announce(error.message, true);
  } finally {
    target.disabled = false;
  }
});

document.addEventListener("submit", async event => {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const submitButton = form.querySelector("button[type=submit]");
  const submitHandler = submissions[form.dataset.form];
  if (!submitHandler || submitButton?.disabled) return;
  if (submitButton) submitButton.disabled = true;
  const error = form.querySelector("[data-form-error]");
  if (error) error.hidden = true;
  try {
    await submitHandler(Object.fromEntries(new FormData(form)), form.dataset.id);
  } catch (failure) {
    formMessage(form, failure.message);
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
});

document.addEventListener("input", event => {
  const input = event.target;
  if (input.matches('input[type="search"][data-filter]')) {
    filters[input.dataset.filter] = input.value;
    updateResults();
  }
});

document.addEventListener("change", async event => {
  const element = event.target;
  if (element.matches("select[data-filter]")) {
    filters[element.dataset.filter] = element.value;
    updateResults();
  } else if (element.id === "role-switch") {
    element.disabled = true;
    try {
      const role = element.value;
      await api("demo", "POST", { role });
      hideDialog();
      await refresh();
      document.querySelector("#role-switch")?.focus();
      announce(`Now viewing as ${data.actor.name}.`);
    } catch (error) {
      element.value = data.actor.demoKey;
      announce(error.message, true);
    } finally {
      element.disabled = false;
    }
  } else if (element.id === "scan-file" && element.files.length) {
    try {
      const value = await fromImage(element.files[0]);
      if (currentDialog === "scan") {
        if (value) findAsset(value);
        else scanMessage("This image did not contain a readable QR code.");
      }
    } catch (error) {
      scanMessage(error.message);
    } finally {
      element.value = "";
    }
  }
});

window.addEventListener("hashchange", render);
initialize();
