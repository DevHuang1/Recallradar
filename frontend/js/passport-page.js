// Extracted from frontend/passport.html to satisfy CSP script-src 'self'.
(() => {
      const KEY = "recallradar_app_v1";
      let prefs = {};
      try { prefs = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {}
      const lang = ["ms", "zh", "th", "fil"].includes(prefs.lang) ? prefs.lang : "en-SG";
      const select = document.getElementById("page-lang");
      if (select) {
        select.value = lang;
        select.addEventListener("change", async () => {
          const previous = select.dataset.active || "en-SG";
          const ok = window.RRi18n ? await window.RRi18n.setLang(select.value) : true;
          if (!ok) {
            select.value = previous;
            select.focus();
            return;
          }
          select.dataset.active = select.value;
          prefs.lang = select.value;
          try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {}
        });
        select.dataset.active = lang;
        const syncSelectLabel = () => {
          select.setAttribute("aria-label", window.RRi18n?.t("settings.language", "Language") ?? "Language");
        };
        syncSelectLabel();
        document.addEventListener("rri18n:change", syncSelectLabel);
      }
      if (window.RRi18n) {
        window.RRi18n.setLang(lang).then((ok) => {
          if (!ok && select) {
            select.value = "en-SG";
            window.RRi18n.setLang("en-SG");
          }
        });
      }
    })();

(async () => {
      const t = (key, fallback) => window.RRi18n?.t(key, fallback) ?? fallback;
      const fmt = (template, vars) => template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? "");
      const localeTag = () => ({ ms: "ms-MY", zh: "zh-CN", fil: "fil-PH" }[window.RRi18n?.current()] || "en-SG");
      let pageProduct = "";
      const syncTitle = () => {
        document.title = pageProduct
          ? `${t("passport.docTitle", "Evidence Passport")} · ${pageProduct}`
          : `${t("passport.docTitle", "Evidence Passport")} · RecallRadar`;
      };
      syncTitle();
      document.addEventListener("rri18n:change", syncTitle);
      const status = document.getElementById("status");
      const setLoading = (message) => {
        status.replaceChildren();
        const spinner = document.createElement("span");
        spinner.className = "spinner spinner--ink";
        spinner.setAttribute("aria-hidden", "true");
        status.append(spinner, document.createTextNode(message));
        status.classList.add("is-loading");
      };
      const setStatusText = (message) => {
        status.classList.remove("is-loading");
        status.textContent = message;
      };
      const rawCode = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
      const directPage = !rawCode || rawCode === "passport.html" || rawCode.endsWith(".html");
      const code = directPage ? "" : rawCode;
      const safe = (value) => typeof value === "string" && value.startsWith("https://");
      let payload = null;
      let missing = false;
      let loading = false;
      if (directPage) {
        missing = true;
        setStatusText(t(
          "passport.direct",
          "Open a product result and tap “View evidence passport” to see its Evidence Passport here."
        ));
      } else {
        loading = true;
        setLoading(t("passport.loading", "Loading…"));
      }
      const render = (p) => {
        loading = false;
        setStatusText("");
        document.getElementById("content").hidden = false;

        const verdict = String(p.verdict || "").toUpperCase();
        const cls = verdict === "RED" ? "red" : verdict === "AMBER" ? "amber" : "neutral";
        const card = document.getElementById("verdict-card");
        card.className = `verdict verdict--${cls}`;
        const seal = document.getElementById("seal");
        seal.replaceChildren();
        seal.classList.remove("verdict__seal--icon");
        if (verdict === "RED" || verdict === "AMBER") {
          seal.textContent = verdict === "RED" ? "✗" : "?";
        } else {
          seal.classList.add("verdict__seal--icon");
          const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          svg.setAttribute("class", "verdict__mark");
          const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
          use.setAttribute("href", "/assets/icons.svg#i-unverified");
          svg.appendChild(use);
          seal.appendChild(svg);
        }
        document.getElementById("label").textContent =
          verdict === "RED" ? t("passport.official", "Official notice")
            : verdict === "AMBER" ? t("passport.possible", "Possible match")
              : t("passport.none", "Not on synced lists");
        document.getElementById("title").textContent = p.matched_record?.product_name || p.verdict_label || "Evidence Passport";
        document.getElementById("text").textContent =
          p.signoff_status && p.signoff_status !== "not_reviewed"
            ? fmt(t("passport.review", "Regulator review: {status}"), { status: p.signoff_status })
            : t("passport.noReview", "No regulator review has been recorded for this check.");

        const facts = document.getElementById("facts");
        facts.replaceChildren();
        const add = (label, value) => {
          if (value === undefined || value === null || value === "") return;
          const dt = document.createElement("dt");
          dt.textContent = label;
          const dd = document.createElement("dd");
          dd.textContent = Array.isArray(value) ? value.join(", ") : String(value);
          facts.append(dt, dd);
        };
        add(t("passport.code", "Code"), p.code);
        add(t("passport.created", "Created"), p.created_at_unix ? new Date(p.created_at_unix * 1000).toLocaleString(localeTag()) : "");
        add(t("passport.manifest", "Manifest"), p.manifest_id);
        add(t("passport.manifestStatus", "Manifest status"), p.manifest_status);
        add(t("passport.agencies", "Agencies"), p.agencies);
        add(t("passport.rule", "Rule version"), p.rule_version);
        add(t("passport.inputHash", "Input hash"), p.input_hash);
        add(t("passport.resultHash", "Result hash"), p.output_hash);

        const record = p.matched_record;
        pageProduct = record?.product_name || "";
        syncTitle();
        const box = document.getElementById("record");
        box.replaceChildren();
        if (record) {
          const h = document.createElement("h2");
          h.textContent = t("passport.matched", "Matched record");
          const line = document.createElement("p");
          line.textContent = [
            record.product_name,
            record.agency,
            record.recall_date,
            record.hazard_substance ? `${t("result.hazard", "Hazard")}: ${record.hazard_substance}` : "",
            record.registration_no ? `${t("result.reg", "Reg.")} ${record.registration_no}` : "",
            record.batch_no ? `${t("result.batch", "Batch")} ${record.batch_no}` : "",
          ].filter(Boolean).join(" · ");
          box.append(h, line);
          if (safe(record.official_source_url)) {
            const link = document.createElement("a");
            link.href = record.official_source_url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = t("passport.official", "Official notice");
            box.appendChild(link);
          }
        }
      };
      document.addEventListener("rri18n:change", () => {
        if (payload) render(payload);
        else if (missing) {
          setStatusText(directPage
            ? t(
                "passport.direct",
                "Open a product result and tap “View evidence passport” to see its Evidence Passport here."
              )
            : t("passport.notFound", "Evidence passport not found."));
        } else if (loading) setLoading(t("passport.loading", "Loading…"));
      });
      if (!directPage) {
        try {
          const res = await fetch(`/api/passports/${encodeURIComponent(code)}`);
          if (!res.ok) throw new Error("not found");
          payload = await res.json();
          render(payload);
        } catch {
          loading = false;
          missing = true;
          setStatusText(t("passport.notFound", "Evidence passport not found."));
        }
      }
    })();
