const TOKEN_KEY = "recallradar_admin_token";

const state = {
  token: sessionStorage.getItem(TOKEN_KEY) || "",
  data: null,
  search: "",
  filter: "all",
  loading: false,
};

const el = (id) => document.getElementById(id);
const at = (key, fallback, vars) => {
  const text = window.siteI18n?.t(key, vars) || fallback;
  return text.replace(/\{(\w+)\}/g, (match, name) => (vars && name in vars ? String(vars[name]) : match));
};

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
  if (!unixSeconds) return at("ad_unknown", "unknown");
  const seconds = Math.max(0, Math.floor(Date.now() / 1000 - unixSeconds));
  if (seconds < 60) return at("ad_just_now", "just now");
  if (seconds < 3600) return at("ad_minutes_ago", "{n}m ago", { n: Math.floor(seconds / 60) });
  if (seconds < 86400) return at("ad_hours_ago", "{n}h ago", { n: Math.floor(seconds / 3600) });
  return at("ad_days_ago", "{n}d ago", { n: Math.floor(seconds / 86400) });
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
    throw new Error(at("ad_invalid_token", "Invalid admin token."));
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || at("ad_request_failed", "Request failed ({status})", { status: response.status }));
  }
  return data;
}

async function loadAdmin() {
  if (!state.token) {
    showLogin();
    return;
  }
  try {
    const [dashboard, outcomes, communityFlags] = await Promise.all([
      adminFetch("/api/admin/state"),
      adminFetch("/api/admin/outcome-reports"),
      adminFetch("/api/admin/community-flags").catch(() => ({ flags: [] })),
    ]);
    state.data = { ...dashboard, outcomes, communityFlags };
    sessionStorage.setItem(TOKEN_KEY, state.token);
    showDashboard();
    renderMeta();
    renderSync();
    renderQuality();
    renderReports();
    renderOutcomeReports();
    renderCommunityFlagsAdmin();
    renderCorrections();
    renderSignoffs();
    renderRecords();
  } catch (error) {
    state.token = "";
    sessionStorage.removeItem(TOKEN_KEY);
    showLogin(error.message || at("ad_load_failed", "Could not load the console."));
  }
}

function renderMeta() {
  const meta = state.data?.meta || {};
  const stateUpdated = state.data?.state_updated_unix;
  const cards = [
    [at("ad_records_active", "Records active"), meta.record_count ?? "–"],
    [at("ad_active_manifest", "Active manifest"), meta.manifest_id || at("ad_legacy", "Legacy registry")],
    [at("ad_manifest_status", "Manifest status"), meta.manifest_status || "legacy"],
    [at("ad_data_mode", "Data mode"), meta.data_mode || at("ad_unknown", "unknown")],
    [at("ad_source_label", "Source label"), meta.source_label || "–"],
    [at("ad_source_file", "Source file"), meta.source_path || "–"],
    [at("ad_audit_log", "Audit log"), meta.audit_events_path || "–"],
    [at("ad_last_file_sync", "Last file sync"), relativeTime(meta.last_synced_unix)],
    [at("ad_delisted", "Delisted"), (state.data?.delisted_ids || []).length],
    [at("ad_ops_updated", "Ops state updated"), stateUpdated ? relativeTime(stateUpdated) : at("ad_never", "never")],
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
  const lastRun = sync.last_run_unix ? relativeTime(sync.last_run_unix) : at("ad_never", "never");
  const globalBox = `<div class="admin-sync-box ${errors.length ? "has-errors" : ""}">
    <strong>${escapeHtml(at("ad_scraper_sync", "Scraper sync:"))}</strong> ${escapeHtml(status)} · ${escapeHtml(at("ad_last_run", "last run"))} ${escapeHtml(lastRun)}
    ${
      errors.length
        ? `<ul>${errors.map((error) => `<li>${escapeHtml(error)}</li>`).join("")}</ul>`
        : `<div>${escapeHtml(
                         sync.note || at("ad_no_scraper_errors", "No scraper errors recorded. Add data/sync_status.json to report jobs.")
          )}</div>`
    }
  </div>`;
  const sources = state.data?.meta?.source_coverage || [];
  const sourceCards = sources.length
    ? `<div class="admin-source-grid">${sources.map((source) => `
        <article class="admin-source-card ${escapeHtml(source.status || "unknown")}">
          <strong>${escapeHtml(source.agency)} · ${escapeHtml(source.country_code)}</strong>
          <span>${escapeHtml(String(source.record_count ?? 0))} ${escapeHtml(at("ad_loaded", "loaded"))} · ${escapeHtml(source.status || at("ad_unknown", "unknown"))}</span>
          <small>${escapeHtml(at("ad_last_success", "Last successful update:"))} ${escapeHtml(relativeTime(source.last_success_unix))}</small>
          ${Array.isArray(source.errors) && source.errors.length ? `<ul>${source.errors.map((error) => `<li>${escapeHtml(error)}</li>`).join("")}</ul>` : ""}
        </article>`).join("")}</div>`
    : "";
  container.innerHTML = globalBox + sourceCards;
}

function records_with_required(dimension) { return dimension.records_with_required_fields ?? 0; }
function https_records(dimension) { return dimension.records_with_https_source_url ?? 0; }

function renderQuality() {
  const container = el("admin-quality");
  if (!container) return;
  const dimensions = state.data?.quality?.dimensions || {};
  const freshness = dimensions.freshness || {};
  const completeness = dimensions.completeness || {};
  const validity = dimensions.validity || {};
  const cards = [
    [at("ad_freshness", "Freshness"), at("ad_freshness_value", "{a}/{b} sources have a success timestamp", { a: freshness.sources_with_success_timestamp ?? 0, b: freshness.sources_total ?? 0 })],
    [at("ad_completeness", "Completeness"), at("ad_completeness_value", "{a}/{b} records have required fields", { a: records_with_required(completeness), b: completeness.records_total ?? 0 })],
    [at("ad_validity", "Validity"), at("ad_validity_value", "{a}/{b} records have HTTPS source URLs", { a: https_records(validity), b: validity.records_total ?? 0 })],
  ];
  container.innerHTML = cards
    .map(([label, value]) => `<div class="admin-meta-card"><div class="admin-meta-label">${escapeHtml(label)}</div><div class="admin-meta-value">${escapeHtml(value)}</div></div>`)
    .join("") + `<p class="muted-note admin-quality-note">${escapeHtml(at("ad_quality_note", "Separate operational signals only; not a composite quality score or a safety/completeness guarantee."))}</p>`;
}

function renderReports() {
  const container = el("admin-reports");
  if (!container) return;
  const reports = [...(state.data?.reports || [])].sort(
    (a, b) => Number(b.created_at_unix || 0) - Number(a.created_at_unix || 0)
  );
  const openCount = reports.filter((report) => !["resolved", "dismissed"].includes(report.status)).length;
  if (el("admin-report-count")) el("admin-report-count").textContent = at("ad_open_total", "{open} open · {total} total", { open: openCount, total: reports.length });
  if (!reports.length) {
    container.innerHTML = `<p class="muted-note">${escapeHtml(at("ad_no_reports", "No citizen reports yet."))}</p>`;
    return;
  }
  container.innerHTML = reports.map((report) => {
    const category = String(report.category || "other").replaceAll("_", " ");
    const statuses = ["new", "reviewing", "resolved", "dismissed"];
    return `<article class="admin-report">
      <div class="admin-report-head">
        <div><strong>${escapeHtml(category)}</strong><div class="admin-record-sub">${escapeHtml(at("ad_record_id", "Record ID"))} ${escapeHtml(report.record_id)} · ${escapeHtml(relativeTime(report.created_at_unix))}</div></div>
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
  if (el("admin-outcome-count")) el("admin-outcome-count").textContent = at("ad_open_total", "{open} open · {total} total", { open, total: reports.length });
  const fields = ["total", "by_context", "by_outcome", "by_action", "by_usefulness", "by_status"];
  if (summary) summary.innerHTML = fields.map((field) => {
    const value = outcomes.summary?.[field];
    const display = typeof value === "object" ? Object.entries(value || {}).map(([key, item]) => `${key}: ${item}`).join(" · ") : value ?? "–";
    return `<div class="admin-meta-card"><div class="admin-meta-label">${escapeHtml(field.replaceAll("_", " "))}</div><div class="admin-meta-value">${escapeHtml(display)}</div></div>`;
  }).join("");
  if (!reports.length) { container.innerHTML = `<p class="muted-note">${escapeHtml(at("ad_no_outcomes", "No community outcome reports yet."))}</p>`; return; }
  const statuses = ["new", "reviewed", "accepted", "duplicate", "needs_followup", "rejected"];
  container.innerHTML = reports.map((report) => `<article class="admin-report">
    <div class="admin-report-head"><div><strong>${escapeHtml(report.context)} · ${escapeHtml(report.action)}</strong><div class="admin-record-sub">${escapeHtml(report.outcome)} · ${escapeHtml(report.language)} · ${escapeHtml(report.mode)} · ${escapeHtml(relativeTime(report.received_at_unix))}</div></div><span class="admin-status ${escapeHtml(report.status || "new")}">${escapeHtml(report.status || "new")}</span></div>
    <p class="admin-report-message">${escapeHtml(at("ad_usefulness", "Usefulness:"))} ${escapeHtml(report.usefulness || at("ad_not_rated", "not rated"))} · ${escapeHtml(at("ad_country", "Country:"))} ${escapeHtml(report.country_code || at("ad_not_provided", "not provided"))}</p>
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
    el("admin-correction-count").textContent = `${corrections.length} ${at("ad_total", "total")}`;
  }
  if (!corrections.length) {
    container.innerHTML = `<p class="muted-note">${escapeHtml(at("ad_no_corrections", "No correction proposals yet."))}</p>`;
    return;
  }
  const actionsFor = (correction) => {
    const status = correction.status;
    if (status === "approved") {
      return `<button type="button" data-correction-publish="${escapeHtml(
        correction.id
      )}">${escapeHtml(at("ad_publish_correction", "Publish correction"))}</button>`;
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
        <ul class="muted-note">${changes || `<li>${escapeHtml(at("ad_no_field_changes", "No field changes recorded."))}</li>`}</ul>
        <p class="admin-report-message">${escapeHtml(correction.reason)}</p>
        ${url ? `<p><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(at("ad_supporting_source", "Supporting official source"))}</a></p>` : ""}
        ${
          correction.resulting_manifest_id
            ? `<p class="admin-record-sub">${escapeHtml(at("ad_published_manifest", "Published manifest:"))} ${escapeHtml(
                correction.resulting_manifest_id
              )}</p>`
            : ""
        }
        <details class="quiet-details">
          <summary>${escapeHtml(at("ad_resolution_history", "Resolution history"))}</summary>
          <ul class="muted-note">${history || `<li>${escapeHtml(at("ad_no_resolutions", "No resolutions recorded."))}</li>`}</ul>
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
      error.textContent = at("ad_fill_correction", "Fill the proposed value, a reason of at least 10 characters, an official URL, and the submitting reviewer.");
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
    showToast(at("ad_correction_recorded", "Correction proposal recorded; the active snapshot is unchanged."));
    await loadAdmin();
  } catch (requestError) {
    if (error) {
      error.textContent = requestError.message || at("ad_correction_record_failed", "Could not record the proposal.");
      error.classList.remove("hidden");
    }
  }
}

async function resolveCorrection(id, status) {
  if (state.loading) return;
  const reviewer = window.prompt(at("ad_reviewer_identity", "Reviewer identity:"), at("ad_reviewer_default", "ASEAN regulator"))?.trim();
  if (!reviewer) return;
  const note = window.prompt(at("ad_resolution_note", "Resolution note:"), at("ad_resolution_default", "Evidence reviewed."))?.trim();
  if (!note || note.length < 4) {
    showToast(at("ad_add_resolution_note", "Add a resolution note first."));
    return;
  }
  state.loading = true;
  try {
    await adminFetch(`/api/admin/corrections/${encodeURIComponent(id)}/resolve`, {
      method: "POST",
      body: JSON.stringify({ status, note, reviewer }),
    });
    showToast(at("ad_correction_marked", "Correction marked {status}; still not published.", { status: status.replaceAll("_", " ") }));
    await loadAdmin();
  } catch (requestError) {
    showToast(requestError.message || at("ad_correction_resolve_failed", "Could not resolve the correction."));
  } finally {
    state.loading = false;
  }
}

async function publishCorrection(id) {
  if (state.loading) return;
  const confirmed = window.confirm(
    at("ad_publish_confirm", "Publish this approved correction as a new immutable snapshot? The previous record, snapshot, and manifests will remain replayable.")
  );
  if (!confirmed) return;
  const reviewer = window.prompt(at("ad_reviewer_identity", "Reviewer identity:"), at("ad_reviewer_default", "ASEAN regulator"))?.trim();
  if (!reviewer) return;
  const note = window.prompt(
    at("ad_publication_note", "Publication note (confirm the official source was checked):"),
    at("ad_publication_default", "Official source checked; publication approved.")
  )?.trim();
  if (!note || note.length < 4) {
    showToast(at("ad_add_publication_note", "Add a publication note first."));
    return;
  }
  state.loading = true;
  try {
    const result = await adminFetch(`/api/admin/corrections/${encodeURIComponent(id)}/publish`, {
      method: "POST",
      body: JSON.stringify({ reviewer, note, official_source_checked: true }),
    });
    showToast(
      at("ad_published_as", "Correction published as {manifest}.", { manifest: result.publication?.manifest_id || "a new manifest" })
    );
    await loadAdmin();
  } catch (requestError) {
    showToast(requestError.message || at("ad_publish_failed", "Could not publish the correction."));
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
  if (el("admin-signoff-count")) el("admin-signoff-count").textContent = `${signoffs.length} ${at("ad_total", "total")}`;
  if (!signoffs.length) {
    container.innerHTML = `<p class="muted-note">${escapeHtml(at("ad_no_signoffs", "No regulator sign-offs recorded yet."))}</p>`;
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
    container.innerHTML = `<p class="muted-note">${escapeHtml(at("ad_no_records_match", "No records match this filter."))}</p>`;
    return;
  }
  container.innerHTML =
    `<p class="admin-count">${escapeHtml(at("ad_showing", "Showing {shown} of {total} records", { shown: records.length, total }))}</p>` +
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
          delisted ? escapeHtml(at("ad_delisted", "Delisted")) : escapeHtml(at("ad_active", "Active"))
        }</span>
          </div>
          <div class="admin-record-grid">
            <div><strong>${escapeHtml(at("ad_hazard", "Hazard"))}</strong>${escapeHtml(record.hazard_substance)}</div>
            <div><strong>${escapeHtml(at("ad_registration", "Registration"))}</strong>${escapeHtml(record.registration_no)}</div>
            <div><strong>${escapeHtml(at("ad_batch", "Batch"))}</strong>${escapeHtml(record.batch_no)}</div>
            <div><strong>${escapeHtml(at("ad_record_id", "Record ID"))}</strong>${escapeHtml(record.id)}</div>
            <div><strong>${escapeHtml(at("ad_country", "Country:"))}</strong>${escapeHtml(record.country_code)}</div>
            <div><strong>${escapeHtml(at("ad_warning", "Warning"))}</strong>${escapeHtml(record.warning_level)}</div>
          </div>
          <div class="admin-record-actions">
            ${
              sourceUrl
                ? `<a href="${escapeHtml(
                    sourceUrl
                  )}" target="_blank" rel="noopener noreferrer">${escapeHtml(at("ad_open_source", "Open source"))}</a>`
                : ""
            }
            ${
              delisted
                ? `<button class="approve" type="button" data-approve="${escapeHtml(record.id)}">${escapeHtml(at("ad_approve_again", "Approve again"))}</button>`
                : `<button class="danger" type="button" data-delist="${escapeHtml(record.id)}">${escapeHtml(at("ad_delist_record", "Delist record"))}</button>`
            }
            <button type="button" data-signoff="${escapeHtml(record.id)}">${escapeHtml(at("ad_signoff", "Regulator sign-off"))}</button>
            ${
              delisted
                ? ""
                : `<button type="button" data-correction="${escapeHtml(record.id)}">${escapeHtml(at("ad_propose_correction", "Propose correction"))}</button>`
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
  const reviewer = window.prompt(at("ad_reviewer_identity", "Reviewer identity:"), at("ad_reviewer_default", "ASEAN regulator"))?.trim();
  if (!reviewer) return;
  const decision = window.prompt(at("ad_signoff_decision", "Decision: verified, needs_correction, or rejected"), "verified")?.trim();
  if (!decision) return;
  const note = window.prompt(at("ad_evidence_note", "Evidence note:"), at("ad_signoff_note_default", "Active manifest and official source evidence reviewed."))?.trim();
  if (!note) return;
  try {
    await adminFetch(`/api/admin/records/${encodeURIComponent(id)}/signoff`, {
      method: "POST",
      body: JSON.stringify({ reviewer, decision, note }),
    });
    showToast(at("ad_signoff_recorded", "Regulator sign-off recorded against the active manifest."));
    await loadAdmin();
  } catch (error) {
    showToast(error.message || at("ad_signoff_failed", "Could not record regulator sign-off."));
  }
}

async function changeDelisted(id, delist) {
  if (state.loading) return;
  state.loading = true;
  try {
    await adminFetch(`/api/admin/records/${encodeURIComponent(id)}/${delist ? "delist" : "approve"}`, {
      method: "POST",
    });
    showToast(delist ? at("ad_delisted_toast", "Record delisted from matching.") : at("ad_approved_toast", "Record approved and active again."));
    await loadAdmin();
  } catch (error) {
    showToast(error.message || at("ad_record_update_failed", "Could not update the record."));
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
    showToast(at("ad_report_marked", "Report marked {status}.", { status }));
    await loadAdmin();
  } catch (error) {
    showToast(error.message || at("ad_report_update_failed", "Could not update report."));
  } finally {
    state.loading = false;
  }
}

function renderCommunityFlagsAdmin() {
  const container = el("admin-community-flags");
  if (!container) return;
  const flags = [...(state.data?.communityFlags?.flags || [])].sort(
    (a, b) => Number(b.created_at_unix || 0) - Number(a.created_at_unix || 0)
  );
  if (el("admin-community-count")) {
    el("admin-community-count").textContent = at("ad_open_total", "{open} open · {total} total", {
      open: flags.filter((flag) => flag.status === "active").length,
      total: flags.length,
    });
  }
  if (!flags.length) {
    container.innerHTML = `<p class="muted-note">${escapeHtml(at("ad_no_community_flags", "No community flags yet."))}</p>`;
    return;
  }
  const statuses = ["active", "reviewed", "hidden"];
  container.innerHTML = flags.map((flag) => {
    const votes = flag.votes || {};
    const official = flag.official?.on_official_list
      ? at("ad_community_official_on", "On official list")
      : at("ad_community_official_off", "Not on official list");
    return `<article class="admin-report">
      <div class="admin-report-head">
        <div>
          <strong>${escapeHtml(flag.product_name || flag.registration_no)}</strong>
          <div class="admin-record-sub">${escapeHtml(flag.flag_type)} · ${escapeHtml(flag.registration_no || "–")} · ${escapeHtml(flag.batch_no || "–")} · ${escapeHtml(relativeTime(flag.created_at_unix))}</div>
        </div>
        <span class="admin-status ${escapeHtml(flag.status || "active")}">${escapeHtml(flag.status || "active")}</span>
      </div>
      <p class="admin-report-message">${escapeHtml(at("ad_usefulness", "Usefulness:"))} ${escapeHtml(String(votes.counterfeit ?? 0))} · ${escapeHtml(official)}</p>
      <div class="admin-report-actions">${statuses.map((status) => `<button type="button" data-community-status="${escapeHtml(status)}" data-community-id="${escapeHtml(flag.id)}" ${flag.status === status ? "disabled" : ""}>${escapeHtml(status)}</button>`).join("")}</div>
    </article>`;
  }).join("");
  container.querySelectorAll("[data-community-status]").forEach((button) =>
    button.addEventListener("click", () => updateCommunityFlagStatus(button.dataset.communityId, button.dataset.communityStatus))
  );
}

async function exportCommunityFlags() {
  if (state.loading) return;
  state.loading = true;
  try {
    const response = await fetch("/api/admin/community-flags/export", {
      headers: { "x-admin-token": state.token },
    });
    if (response.status === 401) {
      throw new Error(at("ad_invalid_token", "Invalid admin token."));
    }
    if (!response.ok) {
      throw new Error(at("ad_request_failed", "Request failed ({status})", { status: response.status }));
    }
    const text = await response.text();
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "community-flags-export.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(at("ad_community_exported", "Community flags exported as CSV."));
  } catch (error) {
    showToast(error.message || at("ad_community_export_failed", "Could not export community flags."));
  } finally {
    state.loading = false;
  }
}
el("admin-export-flags")?.addEventListener("click", exportCommunityFlags);

async function updateCommunityFlagStatus(id, status) {
  if (state.loading) return;
  state.loading = true;
  try {
    await adminFetch(`/api/admin/community-flags/${encodeURIComponent(id)}/status`, { method: "POST", body: JSON.stringify({ status }) });
    showToast(at("ad_community_updated", "Flag marked {status}.", { status }));
    await loadAdmin();
  } catch (error) {
    showToast(error.message || at("ad_community_update_failed", "Could not update the community flag."));
  } finally { state.loading = false; }
}

async function updateOutcomeStatus(id, status) {
  if (state.loading) return;
  state.loading = true;
  try {
    await adminFetch(`/api/admin/outcome-reports/${encodeURIComponent(id)}/status`, { method: "POST", body: JSON.stringify({ status }) });
    showToast(at("ad_outcome_marked", "Outcome report marked {status}.", { status }));
    await loadAdmin();
  } catch (error) {
    showToast(error.message || at("ad_outcome_update_failed", "Could not update outcome report."));
  } finally { state.loading = false; }
}

async function reloadData() {
  if (state.loading) return;
  state.loading = true;
  try {
    await adminFetch("/api/admin/reload", { method: "POST" });
    showToast(at("ad_reloaded", "Registry reloaded from the active manifest or legacy file."));
    await loadAdmin();
  } catch (error) {
    showToast(error.message || at("ad_reload_failed", "Could not reload the registry."));
  } finally {
    state.loading = false;
  }
}

el("admin-login-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const token = (el("admin-token")?.value || "").trim();
  if (!token) {
    showToast(at("ad_enter_token", "Enter the admin token."));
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
  showLogin(at("ad_locked", "Console locked."));
});

loadAdmin();
