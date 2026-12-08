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
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeExternalUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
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
    renderCorrections();
    renderSignoffs();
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
    ["Active manifest", meta.manifest_id || "Legacy registry"],
    ["Manifest status", meta.manifest_status || "legacy"],
    ["Data mode", meta.data_mode || "unknown"],
    ["Source label", meta.source_label || "–"],
    ["Source file", meta.source_path || "–"],
    ["Audit log", meta.audit_events_path || "–"],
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

let correctionRecordId = "";

function renderCorrections() {
  const container = el("admin-corrections");
  if (!container) return;
  const corrections = [...(state.data?.corrections || [])].sort(
    (a, b) => Number(b.created_at_unix || 0) - Number(a.created_at_unix || 0)
  );
  if (el("admin-correction-count")) {
    el("admin-correction-count").textContent = `${corrections.length} total`;
  }
  if (!corrections.length) {
    container.innerHTML = `<p class="muted-note">No correction proposals yet.</p>`;
    return;
  }
  const actionsFor = (correction) => {
    const status = correction.status;
    if (status === "approved") {
      return `<button type="button" data-correction-publish="${escapeHtml(
        correction.id
      )}">Publish correction</button>`;
    }
    if (status === "rejected" || status === "published") return "";
    return ["under_review", "needs_changes", "approved", "rejected"]
      .filter((next) => next !== status)
      .map(
        (next) =>
          `<button type="button" data-correction-resolve="${escapeHtml(
            next
          )}" data-correction-id="${escapeHtml(correction.id)}">${escapeHtml(
            next.replaceAll("_", " ")
          )}</button>`
      )
      .join("");
  };
  container.innerHTML = corrections
    .map((correction) => {
      const changes = (correction.proposed_changes || [])
        .map(
          (change) =>
            `<li><strong>${escapeHtml(change.field)}</strong> → ${escapeHtml(
              change.proposed_value
            )}</li>`
        )
        .join("");
      const url = safeExternalUrl(correction.supporting_url || "");
      const history = (correction.history || [])
        .map(
          (entry) =>
            `<li>${escapeHtml(entry.status)} · ${escapeHtml(
              relativeTime(entry.created_at_unix)
            )} · ${escapeHtml(entry.publication_state || "not_published")}</li>`
        )
        .join("");
      return `<article class="admin-report">
        <div class="admin-report-head">
          <div>
            <strong>${escapeHtml(correction.status)}</strong>
            <div class="admin-record-sub">Record ${escapeHtml(
              correction.record_id
            )} · ${escapeHtml(relativeTime(correction.created_at_unix))} · ${escapeHtml(
              correction.publication_state || "not_published"
            )}</div>
          </div>
          <span class="admin-status">${escapeHtml(correction.status)}</span>
        </div>
        <ul class="muted-note">${changes || "<li>No field changes recorded.</li>"}</ul>
        <p class="admin-report-message">${escapeHtml(correction.reason)}</p>
        ${url ? `<p><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Supporting official source</a></p>` : ""}
        ${
          correction.resulting_manifest_id
            ? `<p class="admin-record-sub">Published manifest: ${escapeHtml(
                correction.resulting_manifest_id
              )}</p>`
            : ""
        }
        <details class="quiet-details">
          <summary>Resolution history</summary>
          <ul class="muted-note">${history || "<li>No resolutions recorded.</li>"}</ul>
        </details>
        <div class="admin-report-actions">${actionsFor(correction)}</div>
      </article>`;
    })
    .join("");
  container.querySelectorAll("[data-correction-resolve]").forEach((button) => {
    button.addEventListener("click", () =>
      resolveCorrection(button.dataset.correctionId, button.dataset.correctionResolve)
    );
  });
  container.querySelectorAll("[data-correction-publish]").forEach((button) => {
    button.addEventListener("click", () => publishCorrection(button.dataset.correctionPublish));
  });
}

function openCorrectionDialog(record) {
  correctionRecordId = record.id;
  const dialog = el("correction-dialog");
  const label = el("correction-record-label");
  if (label) {
    label.textContent = `${record.product_name} · ${record.agency} · ${record.id}`;
  }
  for (const id of ["correction-value", "correction-reason", "correction-url", "correction-submitted-by"]) {
    const input = el(id);
    if (input) input.value = "";
  }
  const error = el("correction-form-error");
  if (error) {
    error.textContent = "";
    error.classList.add("hidden");
  }
  if (dialog?.showModal) dialog.showModal();
}

async function submitCorrection(event) {
  event.preventDefault();
  const error = el("correction-form-error");
  if (!correctionRecordId) return;
  const proposedValue = (el("correction-value")?.value || "").trim();
  const reason = (el("correction-reason")?.value || "").trim();
  const supportingUrl = (el("correction-url")?.value || "").trim();
  const submittedBy = (el("correction-submitted-by")?.value || "").trim();
  if (!proposedValue || reason.length < 10 || !supportingUrl || submittedBy.length < 2) {
    if (error) {
      error.textContent = "Fill the proposed value, a reason of at least 10 characters, an official URL, and the submitting reviewer.";
      error.classList.remove("hidden");
    }
    return;
  }
  try {
    await adminFetch(
      `/api/admin/records/${encodeURIComponent(correctionRecordId)}/corrections`,
      {
        method: "POST",
        body: JSON.stringify({
          proposed_changes: [
            {
              field: el("correction-field")?.value || "product_name",
              proposed_value: proposedValue,
            },
          ],
          reason,
          supporting_url: supportingUrl,
          submitted_by: submittedBy,
        }),
      }
    );
    el("correction-dialog")?.close();
    showToast("Correction proposal recorded; the active snapshot is unchanged.");
    await loadAdmin();
  } catch (requestError) {
    if (error) {
      error.textContent = requestError.message || "Could not record the proposal.";
      error.classList.remove("hidden");
    }
  }
}

async function resolveCorrection(id, status) {
  if (state.loading) return;
  const reviewer = window.prompt("Reviewer identity:", "ASEAN regulator")?.trim();
  if (!reviewer) return;
  const note = window.prompt("Resolution note:", "Evidence reviewed.")?.trim();
  if (!note || note.length < 4) {
    showToast("Add a resolution note first.");
    return;
  }
  state.loading = true;
  try {
    await adminFetch(`/api/admin/corrections/${encodeURIComponent(id)}/resolve`, {
      method: "POST",
      body: JSON.stringify({ status, note, reviewer }),
    });
    showToast(`Correction marked ${status.replaceAll("_", " ")}; still not published.`);
    await loadAdmin();
  } catch (requestError) {
    showToast(requestError.message || "Could not resolve the correction.");
  } finally {
    state.loading = false;
  }
}

async function publishCorrection(id) {
  if (state.loading) return;
  const confirmed = window.confirm(
    "Publish this approved correction as a new immutable snapshot? The previous record, snapshot, and manifests will remain replayable."
  );
  if (!confirmed) return;
  const reviewer = window.prompt("Reviewer identity:", "ASEAN regulator")?.trim();
  if (!reviewer) return;
  const note = window.prompt(
    "Publication note (confirm the official source was checked):",
    "Official source checked; publication approved."
  )?.trim();
  if (!note || note.length < 4) {
    showToast("Add a publication note first.");
    return;
  }
  state.loading = true;
  try {
    const result = await adminFetch(`/api/admin/corrections/${encodeURIComponent(id)}/publish`, {
      method: "POST",
      body: JSON.stringify({ reviewer, note, official_source_checked: true }),
    });
    showToast(
      `Correction published as ${result.publication?.manifest_id || "a new manifest"}.`
    );
    await loadAdmin();
  } catch (requestError) {
    showToast(requestError.message || "Could not publish the correction.");
  } finally {
    state.loading = false;
  }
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

function renderSignoffs() {
  const container = el("admin-signoffs");
  if (!container) return;
  const signoffs = [...(state.data?.signoffs || [])].sort(
    (a, b) => Number(b.created_at_unix || 0) - Number(a.created_at_unix || 0)
  );
  if (el("admin-signoff-count")) el("admin-signoff-count").textContent = `${signoffs.length} total`;
  if (!signoffs.length) {
    container.innerHTML = `<p class="muted-note">No regulator sign-offs recorded yet.</p>`;
    return;
  }
  container.innerHTML = signoffs.map((signoff) => `<article class="admin-report">
    <div class="admin-report-head">
      <div><strong>${escapeHtml(signoff.decision)}</strong><div class="admin-record-sub">${escapeHtml(signoff.record_id)} · ${escapeHtml(signoff.reviewer)} · ${escapeHtml(relativeTime(signoff.created_at_unix))}</div></div>
      <span class="admin-status">${escapeHtml(signoff.manifest_id || "legacy")}</span>
    </div>
    <p class="admin-report-message">${escapeHtml(signoff.note)}</p>
  </article>`).join("");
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
        const sourceUrl = safeExternalUrl(record.official_source_url || "");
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
              sourceUrl
                ? `<a href="${escapeHtml(
                    sourceUrl
                  )}" target="_blank" rel="noopener noreferrer">Open source</a>`
                : ""
            }
            ${
              delisted
                ? `<button class="approve" type="button" data-approve="${escapeHtml(record.id)}">Approve again</button>`
                : `<button class="danger" type="button" data-delist="${escapeHtml(record.id)}">Delist record</button>`
            }
            <button type="button" data-signoff="${escapeHtml(record.id)}">Regulator sign-off</button>
            ${
              delisted
                ? ""
                : `<button type="button" data-correction="${escapeHtml(record.id)}">Propose correction</button>`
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
  container.querySelectorAll("[data-signoff]").forEach((button) => {
    button.addEventListener("click", () => createSignoff(button.dataset.signoff));
  });
  container.querySelectorAll("[data-correction]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = (state.data?.records || []).find(
        (entry) => entry.record?.id === button.dataset.correction
      );
      if (item) openCorrectionDialog(item.record);
    });
  });
}

async function createSignoff(id) {
  const reviewer = window.prompt("Reviewer identity:", "ASEAN regulator")?.trim();
  if (!reviewer) return;
  const decision = window.prompt("Decision: verified, needs_correction, or rejected", "verified")?.trim();
  if (!decision) return;
  const note = window.prompt("Evidence note:", "Active manifest and official source evidence reviewed.")?.trim();
  if (!note) return;
  try {
    await adminFetch(`/api/admin/records/${encodeURIComponent(id)}/signoff`, {
      method: "POST",
      body: JSON.stringify({ reviewer, decision, note }),
    });
    showToast("Regulator sign-off recorded against the active manifest.");
    await loadAdmin();
  } catch (error) {
    showToast(error.message || "Could not record regulator sign-off.");
  }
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
    showToast("Registry reloaded from the active manifest or legacy file.");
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

el("correction-form")?.addEventListener("submit", submitCorrection);
el("correction-cancel")?.addEventListener("click", () => el("correction-dialog")?.close());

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
