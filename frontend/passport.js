const statusNode = document.getElementById("passport-status");
const content = document.getElementById("passport-content");

function setText(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = value == null || value === "" ? "—" : String(value);
}

function safeExternalUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function passportCode() {
  const parts = window.location.pathname.split("/").filter(Boolean);
  if (parts[0] === "p" && parts[1]) return decodeURIComponent(parts[1]);
  return new URLSearchParams(window.location.search).get("code") || "";
}

function render(passport) {
  statusNode.hidden = true;
  content.hidden = false;
  setText("passport-code", passport.code);
  setText("passport-verdict", passport.verdict_label || passport.verdict);
  setText(
    "passport-title",
    passport.matched_record?.product_name || passport.verdict_label || passport.verdict
  );
  setText("passport-uncertainty", passport.uncertainty);
  setText(
    "passport-created",
    passport.created_at_unix
      ? new Date(passport.created_at_unix * 1000).toISOString()
      : "unknown"
  );
  setText("passport-manifest", passport.manifest_id || "Legacy registry (no active manifest)");
  setText("passport-manifest-status", passport.manifest_status || "unknown");
  setText("passport-input-hash", passport.input_hash);
  setText("passport-output-hash", passport.output_hash);
  setText(
    "passport-records",
    passport.evidence_record_ids?.length ? passport.evidence_record_ids.join(", ") : "None"
  );
  setText("passport-agency", passport.agencies?.length ? passport.agencies.join(", ") : "None");
  setText("passport-rule", passport.rule_version || "unknown");
  setText("passport-review", passport.signoff_status || "not_reviewed");

  const record = passport.matched_record;
  if (record) {
    const section = document.getElementById("passport-record");
    section.hidden = false;
    setText("passport-record-title", record.product_name || "Matched record");
    setText(
      "passport-record-summary",
      [
        record.agency,
        record.category,
        record.recall_date,
        record.hazard_substance,
        record.registration_no ? `Reg ${record.registration_no}` : "",
        record.batch_no ? `Batch ${record.batch_no}` : "",
      ]
        .filter(Boolean)
        .join(" · ")
    );
    const links = document.getElementById("passport-links");
    links.replaceChildren();
    for (const raw of passport.source_urls || []) {
      const href = safeExternalUrl(raw);
      if (!href) continue;
      const link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Open official notice";
      links.append(link);
    }
  }
}

async function main() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  const code = passportCode();
  if (!code) {
    statusNode.textContent = "No passport code was supplied.";
    return;
  }
  try {
    const response = await fetch(`/api/passports/${encodeURIComponent(code)}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Passport not found.");
    render(data);
  } catch (error) {
    statusNode.textContent = error.message || "Could not load this passport.";
  }
}

main();
