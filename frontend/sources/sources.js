const statusNode = document.getElementById("sources-status");
const list = document.getElementById("sources-list");
const meta = document.getElementById("sources-meta");

function setText(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = value == null || value === "" ? "—" : String(value);
}

function relativeAge(hours) {
  if (hours == null) return "no successful retrieval recorded";
  if (hours < 1) return "less than an hour ago";
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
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
  badge.textContent = source.status || "unknown";
  head.append(title, badge);

  const facts = document.createElement("dl");
  const rows = [
    ["Country", source.country_code],
    ["Dataset", source.dataset_kind],
    ["Records", source.record_count],
    ["Snapshot", source.snapshot_id || "No active snapshot"],
    ["Parser", source.parser_version || "unknown"],
    ["Last success", relativeAge(source.freshness_age_hours)],
    ["Freshness SLA", source.freshness_sla_hours ? `${source.freshness_sla_hours}h` : "unknown"],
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
  limitation.textContent = source.limitation || "Coverage limitations are not recorded.";
  article.append(limitation);

  const href = safeExternalUrl(source.source_url);
  if (href) {
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Open official source";
    article.append(link);
  }
  return article;
}

async function main() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  try {
    const response = await fetch("/api/sources");
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Could not load source health.");
    statusNode.hidden = true;
    meta.hidden = false;
    setText("sources-manifest", `Manifest: ${data.manifest_id || "legacy"}`);
    setText("sources-mode", `Mode: ${data.mode || data.data_mode || "unknown"}`);
    setText(
      "sources-generated",
      data.generated_at_unix
        ? `Generated: ${new Date(data.generated_at_unix * 1000).toISOString()}`
        : "Generated: unknown"
    );
    list.replaceChildren();
    for (const source of data.sources || []) {
      list.append(sourceCard(source));
    }
    if (!list.children.length) {
      statusNode.hidden = false;
      statusNode.textContent = "No configured sources were found.";
    }
  } catch (error) {
    statusNode.textContent = error.message || "Could not load source health.";
  }
}

main();
