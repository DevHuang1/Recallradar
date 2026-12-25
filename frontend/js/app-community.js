(() => {
  const ctx = window.RRappCtx;
  const { $, apiLang, categoryLabel, consentCounts, countryLabel, fmt, renderListSkeleton, showToast, t, topValue, voiceLang, attachVoice } = ctx;

let trendingSort = "scans";
let trendingSeq = 0;
let trendingLoading = false;
let communitySort = "foryou";
let suggestModel = null;
import("/suggest-model.mjs").then((model) => {
  suggestModel = model;
  if (communitySort === "foryou" && ctx.trendingLoaded) {
    try {
      renderTrending();
    } catch {}
  }
}).catch(() => {});

function personalised(rows) {
  const formatReason = (spec) => {
    const vars = { ...(spec.vars || {}) };
    if (vars.category) vars.category = categoryLabel(vars.category);
    return fmt(t(spec.key, spec.fallback), vars);
  };
  if (suggestModel?.rankCommunityRows) {
    return suggestModel.rankCommunityRows(
      rows,
      { scans: ctx.scans, shares: ctx.shares, nowMs: Date.now() },
      formatReason
    );
  }
  // Fallback when the model module is not loaded yet (offline first visit).
  const topCategory = topValue(ctx.scans.map((scan) => scan.category).filter(Boolean));
  const topAgency = topValue(ctx.scans.map((scan) => scan.agency).filter(Boolean));
  const own = new Set(ctx.scans.map((scan) => (scan.name || "").toLowerCase()));
  return rows
    .map((row) => {
      let score = Math.log2((row.count || 0) + 1) + 0.5 * Math.log2((row.alerts || 0) + 1);
      let reason = "";
      if (row.category && row.category === topCategory) {
        score += 2;
        reason = fmt(t("community.reasonCategory", "Because you check {category}"), {
          category: categoryLabel(row.category),
        });
      }
      if (row.agency && row.agency === topAgency) {
        score += 1;
        if (!reason) {
          reason = fmt(t("community.reasonAgency", "Because you check {agency}"), { agency: row.agency });
        }
      }
      if (row.record_id && ctx.shares[row.record_id]) {
        score += 1.5;
        if (!reason) {
          reason = t("community.reasonShared", "You alerted others about this");
        }
      }
      if (own.has((row.product_name || "").toLowerCase())) {
        score += 3;
        reason = t("community.reasonOwn", "You checked this");
      }
      return { ...row, _score: score, _reason: reason };
    })
    .sort((a, b) => b._score - a._score || b.count - a.count);
}

async function openCommunityPassport(item, trigger) {
  if (!item?.product_name || trigger.getAttribute("aria-busy") === "true") return;
  trigger.setAttribute("aria-busy", "true");
  try {
    const res = await ctx.fetchWithTimeout(
      "/api/passports",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product_name: item.product_name, lang: apiLang() }),
      },
      15000
    );
    if (!res.ok) throw new Error("passport");
    const passport = await res.json();
    if (!passport?.code) throw new Error("passport");
    location.href = `/p/${encodeURIComponent(passport.code)}`;
  } catch {
    trigger.removeAttribute("aria-busy");
    showToast(t("community.passportFailed", "Could not open the evidence passport. Try again."));
  }
}

function renderTrending() {
  const list = $("trending-list");
  if (!list) return;
  if (trendingLoading) return;
  const query = ($("community-search")?.value || "").trim().toLowerCase();
  const rows = ctx.trending.filter((item) => {
    if (!query) return true;
    return (item.product_name || "").toLowerCase().includes(query)
      || (item.agency || "").toLowerCase().includes(query);
  });

  const status = $("community-status");
  const empty = $("community-empty");
  const meta = $("community-meta");
  const isAlerts = communitySort === "alerts";
  const total = ctx.trending.reduce((sum, item) => sum + (isAlerts ? item.alerts || 0 : item.count || 0), 0);
  if (meta) {
    const countryName = countryLabel(ctx.prefs.country);
    if (!ctx.trending.length) {
      meta.textContent = isAlerts
        ? fmt(t("community.alertsEmpty", "No alerts shared yet in {country}"), { country: countryName })
        : fmt(t("community.empty", "No scans yet in {country}"), { country: countryName });
    } else if (ctx.prefs.lang === "en-SG") {
      const sharedWord = total === 1 ? "alert" : "alerts";
      const scansWord = total === 1 ? "scan" : "scans";
      const productsWord = ctx.trending.length === 1 ? "product" : "products";
      meta.textContent = isAlerts
        ? `${total} ${sharedWord} shared across ${ctx.trending.length} ${productsWord} in ${countryName}`
        : `${total} ${scansWord} across ${ctx.trending.length} ${productsWord} in ${countryName}`;
    } else {
      meta.textContent = isAlerts
        ? fmt(t("community.alertsSummary", "{n} alerts shared across {m} products in {country}"), {
          n: total,
          m: ctx.trending.length,
          country: countryName,
        })
        : fmt(t("community.summary", "{n} scans across {m} products in {country}"), {
          n: total,
          m: ctx.trending.length,
          country: countryName,
        });
    }
  }

  const hint = $("community-hint");
  const personalise = consentCounts() && ctx.scans.length > 0;
  if (hint) {
    if (!consentCounts()) {
      hint.textContent = t("community.hintCountsOff", "Anonymous counts are off. Turn them on in Settings to join community trends.");
    } else if (communitySort === "alerts") {
      hint.textContent = t("community.alertsHint", "Counted when someone shares an alert.");
    } else if (communitySort !== "foryou") {
      hint.textContent = "";
    } else if (!ctx.scans.length) {
      hint.textContent = t("community.hintNone", "Scan a product to personalise this list.");
    } else if (ctx.prefs.lang === "en-SG") {
      hint.textContent = `Personalised from your ${ctx.scans.length} check${ctx.scans.length === 1 ? "" : "s"}.`;
    } else {
      hint.textContent = fmt(t("community.hint", "Personalised from {n} checks."), { n: ctx.scans.length });
    }
  }

  const display = communitySort === "foryou" && personalise ? personalised(rows) : rows;

  list.replaceChildren();
  if (!display.length) {
    if (empty) empty.hidden = false;
    if (status) status.textContent = query ? t("community.noMatch", "Nothing matches that search.") : "";
    return;
  }
  if (empty) empty.hidden = true;
  if (status) status.textContent = "";

  display.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "saved__row";

    const rank = document.createElement("span");
    rank.className = "saved__rank";
    rank.textContent = String(index + 1);
    row.appendChild(rank);

    const body = document.createElement("div");
    body.className = "saved__body";
    const name = document.createElement("button");
    name.type = "button";
    name.className = "saved__name saved__name--link";
    name.textContent = item.product_name;
    name.setAttribute("aria-label", fmt(t("community.openPassport", "Open evidence passport for {name}"), { name: item.product_name }));
    name.addEventListener("click", () => openCommunityPassport(item, name));
    const detail = document.createElement("div");
    detail.className = "saved__meta";
    detail.textContent = [item.agency, item.category ? categoryLabel(item.category) : ""].filter(Boolean).join(" · ");
    body.append(name, detail);
    if (item._reason) {
      const reason = document.createElement("div");
      reason.className = "saved__reason";
      reason.textContent = item._reason;
      body.appendChild(reason);
    }
    row.appendChild(body);

    const count = document.createElement("span");
    count.className = "saved__count";
    const n = isAlerts ? item.alerts || 0 : item.count || 0;
    if (ctx.prefs.lang === "en-SG") {
      count.textContent = isAlerts ? `${n} alert${n === 1 ? "" : "s"}` : `${n} scan${n === 1 ? "" : "s"}`;
    } else {
      count.textContent = fmt(
        t(isAlerts ? "community.alertCount" : "community.scanCount", isAlerts ? "{n} alerts" : "{n} scans"),
        { n }
      );
    }
    row.appendChild(count);

    list.appendChild(row);
  });
}

async function loadTrending(force = false) {
  const sort = communitySort === "alerts" ? "alerts" : "scans";
  if (ctx.trendingLoaded && !force && trendingSort === sort) {
    renderTrending();
    return;
  }
  const status = $("community-status");
  const list = $("trending-list");
  const seq = ++trendingSeq;
  trendingLoading = true;
  if (status) status.textContent = t("community.loading", "Loading community scans…");
  if (list) {
    list.setAttribute("aria-busy", "true");
    renderListSkeleton?.(list, 3);
  }
  const params = new URLSearchParams();
  params.set("country", ctx.prefs.country);
  if (ctx.prefs.category) params.set("category", ctx.prefs.category);
  params.set("sort", sort);
  params.set("limit", "20");
  try {
    const res = await ctx.fetchWithTimeout(`/api/community/trending?${params}`, {}, 15000);
    if (seq !== trendingSeq) return;
    if (!res.ok) throw new Error("unavailable");
    const data = await res.json();
    if (seq !== trendingSeq) return;
    trendingLoading = false;
    ctx.trending = Array.isArray(data) ? data : [];
    trendingSort = sort;
    ctx.trendingLoaded = true;
    if (list) list.removeAttribute("aria-busy");
    renderTrending();
  } catch {
    if (seq !== trendingSeq) return;
    trendingLoading = false;
    ctx.trending = [];
    if (list) {
      list.removeAttribute("aria-busy");
      list.replaceChildren();
    }
    if (status) {
      status.textContent =
        navigator.onLine === false
          ? t("offline.community", "You're offline. Community trends are not available until you reconnect.")
          : t("community.unavailable", "Community scans are unavailable right now.");
    }
    if ($("community-empty")) $("community-empty").hidden = true;
  }
}

$("community-search")?.addEventListener("input", renderTrending);

const sortButtons = [...document.querySelectorAll(".community-sort button")];
for (const button of sortButtons) {
  button.addEventListener("click", () => {
    communitySort = button.dataset.sort;
    for (const sibling of sortButtons) sibling.setAttribute("aria-pressed", String(sibling === button));
    ctx.trendingLoaded = false;
    loadTrending(true);
  });
}

const mic = $("community-mic");
if (mic && typeof attachVoice === "function") {
  // attachVoice shows the button even without Web Speech support and falls
  // back to focusing the field for the mobile keyboard microphone.
  attachVoice(mic, $("community-search"), () => renderTrending());
}


  window.RRappModules = window.RRappModules || {};
  window.RRappModules.community = { loadTrending, renderTrending };
})();
