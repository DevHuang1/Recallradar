const TOKEN_KEY = "recallradar_admin_token";
const THEME_KEY = "recallradar_admin_dark";

const state = {
  token: sessionStorage.getItem(TOKEN_KEY) || "",
  data: null,
  search: "",
  filter: "all",
  loading: false,
};

const el = (id) => document.getElementById(id);

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function showToast(message) {
  const toast = el("admin-toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.add("hidden"), 3200);
}

function relativeTime(unixSeconds) {
  if (!unixSeconds) return "unknown";
  const seconds = Math.max(0, Math.floor(Date.now() / 1000 - unixSeconds));
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function showLogin(message = "") {
  el("admin-login")?.classList.remove("hidden");
  el("admin-dashboard")?.classList.add("hidden");
  const error = el("admin-login-error");
  if (error) {
    error.textContent = message;
    error.classList.toggle("hidden", !message);
  }
}

function showDashboard() {
  el("admin-login")?.classList.add("hidden");
  el("admin-dashboard")?.classList.remove("hidden");
}

async function adminFetch(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-admin-token": state.token,
      ...(options.headers || {}),
    },
  });
  if (response.status === 401) {
    throw new Error("Invalid admin token.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

async function loadAdmin() {
  if (!state.token) {
    showLogin();
    return;
  }
  try {
    const [dashboard, outcomes] = await Promise.all([
      adminFetch("/api/admin/state"),
      adminFetch("/api/admin/outcome-reports"),
    ]);
    state.data = { ...dashboard, outcomes };
    sessionStorage.setItem(TOKEN_KEY, state.token);
    showDashboard();
    renderMeta();
    renderSync();
    renderQuality();
    renderReports();
    renderOutcomeReports();
    renderRecords();
  } catch (error) {
    state.token = "";
    sessionStorage.removeItem(TOKEN_KEY);
    showLogin(error.message || "Could not load the console.");
  }
}

function renderMeta() {
  const meta = state.data?.meta || {};
  const stateUpdated = state.data?.state_updated_unix;
  const cards = [
    ["Records active", meta.record_count ?? "–"],
    ["Data mode", meta.data_mode || "unknown"],
    ["Source label", meta.source_label || "–"],
    ["Source file", meta.source_path || "–"],
    ["Last file sync", relativeTime(meta.last_synced_unix)],
    ["Delisted", (state.data?.delisted_ids || []).length],
    ["Ops state updated", stateUpdated ? relativeTime(stateUpdated) : "never"],
  ];
  const container = el("admin-meta");
  if (!container) return;
  container.innerHTML = cards
    .map(
      ([label, value]) =>
        `<div class="admin-meta-card"><div class="admin-meta-label">${escapeHtml(
          label
        )}</div><div class="admin-meta-value">${escapeHtml(value)}</div></div>`
    )
    .join("");
}

function renderSync() {
  const sync = state.data?.sync || {};
  const errors = Array.isArray(sync.errors) ? sync.errors : [];
  const container = el("admin-sync");
  if (!container) return;
  const status = sync.status || "not_configured";
  const lastRun = sync.last_run_unix ? relativeTime(sync.last_run_unix) : "never";
  const globalBox = `<div class="admin-sync-box ${errors.length ? "has-errors" : ""}">
    <strong>Scraper sync:</strong> ${escapeHtml(status)} · last run ${escapeHtml(lastRun)}
    ${
      errors.length
        ? `<ul>${errors.map((error) => `<li>${escapeHtml(error)}</li>`).join("")}</ul>`
        : `<div>${escapeHtml(
            sync.note || "No scraper errors recorded. Add data/sync_status.json to report jobs."
          )}</div>`
    }
  </div>`;
  const sources = state.data?.meta?.source_coverage || [];
  const sourceCards = sources.length
    ? `<div class="admin-source-grid">${sources.map((source) => `
        <article class="admin-source-card ${escapeHtml(source.status || "unknown")}">
          <strong>${escapeHtml(source.agency)} · ${escapeHtml(source.country_code)}</strong>
          <span>${escapeHtml(String(source.record_count ?? 0))} loaded · ${escapeHtml(source.status || "unknown")}</span>
          <small>Last successful update: ${escapeHtml(relativeTime(source.last_success_unix))}</small>
          ${Array.isArray(source.errors) && source.errors.length ? `<ul>${source.errors.map((error) => `<li>${escapeHtml(error)}</li>`).join("")}</ul>` : ""}
        </article>`).join("")}</div>`
    : "";
  container.innerHTML = globalBox + sourceCards;
}

function renderQuality() {
  const container = el("admin-quality");
  if (!container) return;
  const dimensions = state.data?.quality?.dimensions || {};
  const freshness = dimensions.freshness || {};
  const completeness = dimensions.completeness || {};
  const validity = dimensions.validity || {};
  const cards = [
    ["Freshness", `${freshness.sources_with_success_timestamp ?? 0}/${freshness.sources_total ?? 0} sources have a success timestamp`],
    ["Completeness", `${completeness.records_with_required_fields ?? 0}/${completeness.records_total ?? 0} records have required fields`],
    ["Validity", `${validity.records_with_https_source_url ?? 0}/${validity.records_total ?? 0} records have HTTPS source URLs`],
  ];
  container.innerHTML = cards
    .map(([label, value]) => `<div class="admin-meta-card"><div class="admin-meta-label">${escapeHtml(label)}</div><div class="admin-meta-value">${escapeHtml(value)}</div></div>`)
    .join("") + `<p class="muted-note admin-quality-note">Separate operational signals only; not a composite quality score or a safety/completeness guarantee.</p>`;
}

function renderReports() {
  const container = el("admin-reports");
  if (!container) return;
  const reports = [...(state.data?.reports || [])].sort(
    (a, b) => Number(b.created_at_unix || 0) - Number(a.created_at_unix || 0)
  );
  const openCount = reports.filter((report) => !["resolved", "dismissed"].includes(report.status)).length;
  if (el("admin-report-count")) el("admin-report-count").textContent = `${openCount} open · ${reports.length} total`;
  if (!reports.length) {
    container.innerHTML = `<p class="muted-note">No citizen reports yet.</p>`;
    return;
  }
  container.innerHTML = reports.map((report) => {
    const category = String(report.category || "other").replaceAll("_", " ");
    const statuses = ["new", "reviewing", "resolved", "dismissed"];
    return `<article class="admin-report">
      <div class="admin-report-head">
        <div><strong>${escapeHtml(category)}</strong><div class="admin-record-sub">Record ${escapeHtml(report.record_id)} · ${escapeHtml(relativeTime(report.created_at_unix))}</div></div>
        <span class="admin-status ${escapeHtml(report.status || "new")}">${escapeHtml(report.status || "new")}</span>
      </div>
      <p class="admin-report-message">${escapeHtml(report.message)}</p>
      <div class="admin-report-actions">${statuses.map((status) => `<button type="button" data-report-status="${escapeHtml(status)}" data-report-id="${escapeHtml(report.id)}" ${report.status === status ? "disabled" : ""}>${escapeHtml(status)}</button>`).join("")}</div>
    </article>`;
  }).join("");
  container.querySelectorAll("[data-report-status]").forEach((button) => {
    button.addEventListener("click", () => updateReportStatus(button.dataset.reportId, button.dataset.reportStatus));
  });
}

function renderOutcomeReports() {
  const container = el("admin-outcome-reports");
  const summary = el("admin-outcome-summary");
  if (!container) return;
  const outcomes = state.data?.outcomes || {};
  const reports = [...(outcomes.reports || [])].sort((a, b) => Number(b.received_at_unix || 0) - Number(a.received_at_unix || 0));
  const open = reports.filter((report) => report.status === "new" || report.status === "needs_followup").length;
  if (el("admin-outcome-count")) el("admin-outcome-count").textContent = `${open} open · ${reports.length} total`;
  const fields = ["total", "by_context", "by_outcome", "by_action", "by_usefulness", "by_status"];
  if (summary) summary.innerHTML = fields.map((field) => {
    const value = outcomes.summary?.[field];
    const display = typeof value === "object" ? Object.entries(value || {}).map(([key, item]) => `${key}: ${item}`).join(" · ") : value ?? "–";
    return `<div class="admin-meta-card"><div class="admin-meta-label">${escapeHtml(field.replaceAll("_", " "))}</div><div class="admin-meta-value">${escapeHtml(display)}</div></div>`;
  }).join("");
  if (!reports.length) { container.innerHTML = `<p class="muted-note">No community outcome reports yet.</p>`; return; }
  const statuses = ["new", "reviewed", "accepted", "duplicate", "needs_followup", "rejected"];
  container.innerHTML = reports.map((report) => `<article class="admin-report">
    <div class="admin-report-head"><div><strong>${escapeHtml(report.context)} · ${escapeHtml(report.action)}</strong><div class="admin-record-sub">${escapeHtml(report.outcome)} · ${escapeHtml(report.language)} · ${escapeHtml(report.mode)} · ${escapeHtml(relativeTime(report.received_at_unix))}</div></div><span class="admin-status ${escapeHtml(report.status || "new")}">${escapeHtml(report.status || "new")}</span></div>
    <p class="admin-report-message">Usefulness: ${escapeHtml(report.usefulness || "not rated")} · Country: ${escapeHtml(report.country_code || "not provided")}</p>
    <div class="admin-report-actions">${statuses.map((status) => `<button type="button" data-outcome-status="${escapeHtml(status)}" data-outcome-id="${escapeHtml(report.id)}" ${report.status === status ? "disabled" : ""}>${escapeHtml(status)}</button>`).join("")}</div>
  </article>`).join("");
  container.querySelectorAll("[data-outcome-status]").forEach((button) => button.addEventListener("click", () => updateOutcomeStatus(button.dataset.outcomeId, button.dataset.outcomeStatus)));
}

function filteredRecords() {
  const records = state.data?.records || [];
  return records.filter((item) => {
    const record = item.record || {};
    if (state.filter === "active" && item.delisted) return false;
    if (state.filter === "delisted" && !item.delisted) return false;
    if (!state.search) return true;
    const haystack = [
      record.product_name,
      record.brand,
      record.agency,
      record.hazard_substance,
      record.registration_no,
      record.batch_no,
      record.category,
      record.id,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(state.search);
  });
}

function renderRecords() {
  const container = el("admin-records");
  if (!container) return;
  const records = filteredRecords();
  const total = state.data?.records?.length || 0;
  if (!records.length) {
    container.innerHTML = `<p class="muted-note">No records match this filter.</p>`;
    return;
  }
  container.innerHTML =
    `<p class="admin-count">Showing ${records.length} of ${total} records</p>` +
    records
      .map((item) => {
        const record = item.record;
        const delisted = Boolean(item.delisted);
        return `<article class="admin-record ${delisted ? "is-delisted" : ""}">
          <div class="admin-record-head">
            <div>
              <h2 class="admin-record-name">${escapeHtml(record.product_name)}</h2>
              <div class="admin-record-sub">${escapeHtml(record.agency)} · ${escapeHtml(
          record.category
        )} · ${escapeHtml(record.recall_date)}</div>
            </div>
            <span class="admin-status ${delisted ? "delisted" : ""}">${
          delisted ? "Delisted" : "Active"
        }</span>
          </div>
          <div class="admin-record-grid">
            <div><strong>Hazard</strong>${escapeHtml(record.hazard_substance)}</div>
            <div><strong>Registration</strong>${escapeHtml(record.registration_no)}</div>
            <div><strong>Batch</strong>${escapeHtml(record.batch_no)}</div>
            <div><strong>Record ID</strong>${escapeHtml(record.id)}</div>
            <div><strong>Country</strong>${escapeHtml(record.country_code)}</div>
            <div><strong>Warning</strong>${escapeHtml(record.warning_level)}</div>
          </div>
          <div class="admin-record-actions">
            ${
              record.official_source_url
                ? `<a href="${escapeHtml(
                    record.official_source_url
                  )}" target="_blank" rel="noopener noreferrer">Open source</a>`
                : ""
            }
            ${
              delisted
                ? `<button class="approve" type="button" data-approve="${escapeHtml(record.id)}">Approve again</button>`
                : `<button class="danger" type="button" data-delist="${escapeHtml(record.id)}">Delist record</button>`
            }
          </div>
        </article>`;
      })
      .join("");

  container.querySelectorAll("[data-delist]").forEach((button) => {
    button.addEventListener("click", () => changeDelisted(button.dataset.delist, true));
  });
  container.querySelectorAll("[data-approve]").forEach((button) => {
    button.addEventListener("click", () => changeDelisted(button.dataset.approve, false));
  });
}

async function changeDelisted(id, delist) {
  if (state.loading) return;
  state.loading = true;
  try {
    await adminFetch(`/api/admin/records/${encodeURIComponent(id)}/${delist ? "delist" : "approve"}`, {
      method: "POST",
    });
    showToast(delist ? "Record delisted from matching." : "Record approved and active again.");
    await loadAdmin();
  } catch (error) {
    showToast(error.message || "Could not update the record.");
  } finally {
    state.loading = false;
  }
}

async function updateReportStatus(id, status) {
  if (state.loading) return;
  state.loading = true;
  try {
    await adminFetch(`/api/admin/reports/${encodeURIComponent(id)}/status`, {
      method: "POST",
      body: JSON.stringify({ status }),
    });
    showToast(`Report marked ${status}.`);
    await loadAdmin();
  } catch (error) {
    showToast(error.message || "Could not update report.");
  } finally {
    state.loading = false;
  }
}

async function updateOutcomeStatus(id, status) {
  if (state.loading) return;
  state.loading = true;
  try {
    await adminFetch(`/api/admin/outcome-reports/${encodeURIComponent(id)}/status`, { method: "POST", body: JSON.stringify({ status }) });
    showToast(`Outcome report marked ${status}.`);
    await loadAdmin();
  } catch (error) {
    showToast(error.message || "Could not update outcome report.");
  } finally { state.loading = false; }
}

async function reloadData() {
  if (state.loading) return;
  state.loading = true;
  try {
    await adminFetch("/api/admin/reload", { method: "POST" });
    showToast("Registry reloaded from data/asean_recalls.json.");
    await loadAdmin();
  } catch (error) {
    showToast(error.message || "Could not reload the registry.");
  } finally {
    state.loading = false;
  }
}

el("admin-login-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const token = (el("admin-token")?.value || "").trim();
  if (!token) {
    showToast("Enter the admin token.");
    return;
  }
  state.token = token;
  loadAdmin();
});

el("admin-search")?.addEventListener("input", (event) => {
  state.search = event.target.value.trim().toLowerCase();
  renderRecords();
});

el("admin-filter")?.addEventListener("change", (event) => {
  state.filter = event.target.value;
  renderRecords();
});

el("admin-reload")?.addEventListener("click", reloadData);

el("admin-lock")?.addEventListener("click", () => {
  state.token = "";
  state.data = null;
  sessionStorage.removeItem(TOKEN_KEY);
  showLogin("Console locked.");
});

el("admin-theme")?.addEventListener("click", () => {
  const dark = document.body.classList.toggle("dark-mode");
  localStorage.setItem(THEME_KEY, String(dark));
  el("admin-theme").textContent = dark ? "Light" : "Dark";
});

if (localStorage.getItem(THEME_KEY) === "true") {
  document.body.classList.add("dark-mode");
  if (el("admin-theme")) el("admin-theme").textContent = "Light";
}

loadAdmin();
