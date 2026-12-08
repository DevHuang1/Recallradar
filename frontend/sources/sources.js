const statusNode = document.getElementById("sources-status");
const list = document.getElementById("sources-list");
const meta = document.getElementById("sources-meta");
const t = (key, vars) => window.siteI18n?.t(key, vars) ?? "";
let lastData = null;

const STATUS_KEYS = {
  ok: "sources_status_healthy",
  healthy: "sources_status_healthy",
  stale: "sources_status_stale",
  partial: "sources_status_degraded",
  degraded: "sources_status_degraded",
  error: "sources_status_failed",
  failed: "sources_status_failed",
  not_configured: "sources_status_not_configured",
  unconfigured: "sources_status_not_configured",
};

function setText(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = value == null || value === "" ? "—" : String(value);
}

function relativeAge(hours) {
  if (hours == null) return t("sources_age_none");
  if (hours < 1) return t("sources_age_under_hour");
  if (hours < 24) return t("sources_age_hours", { hours });
  return t("sources_age_days", { days: Math.floor(hours / 24) });
}

function statusLabel(status) {
  const key = STATUS_KEYS[status];
  return key ? t(key) : status || t("sources_unknown");
}

function safeExternalUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function sourceCard(source) {
  const article = document.createElement("article");
  article.className = `source-card status-${source.status || "unknown"}`;

  const head = document.createElement("div");
  head.className = "source-head";
  const title = document.createElement("h2");
  title.textContent = source.agency || source.source_id;
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.textContent = statusLabel(source.status);
  head.append(title, badge);

  const facts = document.createElement("dl");
  const rows = [
    [t("sources_country"), source.country_code],
    [t("sources_dataset"), source.dataset_kind],
    [t("sources_records"), source.record_count],
    [t("sources_snapshot"), source.snapshot_id || t("sources_no_snapshot")],
    [t("sources_parser"), source.parser_version || t("sources_unknown")],
    [t("sources_last_success"), relativeAge(source.freshness_age_hours)],
    [t("sources_freshness_sla"), source.freshness_sla_hours ? `${source.freshness_sla_hours}h` : t("sources_unknown")],
  ];
  for (const [label, value] of rows) {
    const wrapper = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = value == null || value === "" ? "—" : String(value);
    wrapper.append(dt, dd);
    facts.append(wrapper);
  }

  article.append(head, facts);

  if (source.errors?.length) {
    const errors = document.createElement("ul");
    errors.className = "errors";
    for (const error of source.errors) {
      const item = document.createElement("li");
      item.textContent = error;
      errors.append(item);
    }
    article.append(errors);
  }

  const limitation = document.createElement("p");
  limitation.className = "limitation";
  limitation.textContent = source.limitation || t("sources_limitation_none");
  article.append(limitation);

  const href = safeExternalUrl(source.source_url);
  if (href) {
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = t("sources_open_official");
    article.append(link);
  }
  return article;
}

function render(data) {
  lastData = data;
  if (!data) return;
  statusNode.hidden = true;
  meta.hidden = false;
  setText("sources-manifest", `${t("sources_manifest_label")}: ${data.manifest_id || t("sources_legacy")}`);
  setText("sources-mode", `${t("sources_mode_label")}: ${data.mode || data.data_mode || t("sources_unknown")}`);
  setText(
    "sources-generated",
    data.generated_at_unix
      ? `${t("sources_generated_label")}: ${new Date(data.generated_at_unix * 1000).toLocaleString(window.siteI18n?.locale() || "en-US")}`
      : `${t("sources_generated_label")}: ${t("sources_unknown")}`
  );
  list.replaceChildren();
  for (const source of data.sources || []) {
    list.append(sourceCard(source));
  }
  if (!list.children.length) {
    statusNode.hidden = false;
    statusNode.textContent = t("sources_empty");
  }
}

async function main() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  try {
    const response = await fetch("/api/sources");
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || t("sources_load_error"));
    render(data);
  } catch (error) {
    statusNode.hidden = false;
    statusNode.textContent = error.message || t("sources_load_error");
  }
}

document.addEventListener("sitelangchange", () => render(lastData));
main();
