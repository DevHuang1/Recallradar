const statusNode = document.getElementById("passport-status");
const content = document.getElementById("passport-content");
const t = (key, vars) => window.siteI18n?.t(key, vars) ?? "";
let lastPassport = null;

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

function verdictCode(passport) {
  const raw = String(passport.verdict || "").toUpperCase();
  if (raw === "RED" || raw === "AMBER") return raw;
  const label = String(passport.verdict_label || "").toLowerCase();
  if (label.includes("official recall")) return "RED";
  if (label.includes("possible match")) return "AMBER";
  return "";
}

function verdictText(passport) {
  const code = verdictCode(passport);
  if (code === "RED") return t("passport_verdict_red");
  if (code === "AMBER") return t("passport_verdict_amber");
  if (passport.verdict_label || passport.verdict) return t("passport_verdict_none");
  return t("passport_unknown");
}

function uncertaintyText(passport) {
  const code = verdictCode(passport);
  if (code === "RED") return t("passport_uncertainty_red");
  if (code === "AMBER") return t("passport_uncertainty_amber");
  return t("passport_uncertainty_none");
}

function render(passport) {
  lastPassport = passport;
  statusNode.hidden = true;
  content.hidden = false;
  setText("passport-code", passport.code);
  setText("passport-verdict", verdictText(passport));
  setText(
    "passport-title",
    passport.matched_record?.product_name || verdictText(passport)
  );
  setText("passport-uncertainty", uncertaintyText(passport));
  setText(
    "passport-created",
    passport.created_at_unix
      ? new Date(passport.created_at_unix * 1000).toLocaleString(window.siteI18n?.locale() || "en-US")
      : t("passport_unknown")
  );
  setText("passport-manifest", passport.manifest_id || t("passport_legacy_registry"));
  setText("passport-manifest-status", passport.manifest_status || t("passport_unknown"));
  setText("passport-input-hash", passport.input_hash);
  setText("passport-output-hash", passport.output_hash);
  setText(
    "passport-records",
    passport.evidence_record_ids?.length ? passport.evidence_record_ids.join(", ") : t("passport_none")
  );
  setText("passport-agency", passport.agencies?.length ? passport.agencies.join(", ") : t("passport_none"));
  setText("passport-rule", passport.rule_version || t("passport_unknown"));
  setText(
    "passport-review",
    !passport.signoff_status || passport.signoff_status === "not_reviewed"
      ? t("passport_not_reviewed")
      : passport.signoff_status
  );

  const record = passport.matched_record;
  if (record) {
    const section = document.getElementById("passport-record");
    section.hidden = false;
    setText("passport-record-title", record.product_name || t("passport_matched_record"));
    setText(
      "passport-record-summary",
      [
        record.agency,
        record.category,
        record.recall_date,
        record.hazard_substance,
        record.registration_no ? `${t("passport_reg_prefix")} ${record.registration_no}` : "",
        record.batch_no ? `${t("passport_batch_prefix")} ${record.batch_no}` : "",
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
      link.textContent = t("passport_open_notice");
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
    statusNode.textContent = t("passport_code_missing");
    return;
  }
  try {
    const response = await fetch(`/api/passports/${encodeURIComponent(code)}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || t("passport_not_found"));
    render(data);
  } catch (error) {
    statusNode.textContent = error.message || t("passport_load_error");
  }
}

document.addEventListener("sitelangchange", () => {
  if (lastPassport) render(lastPassport);
});
main();
