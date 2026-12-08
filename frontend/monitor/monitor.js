import { createOutcomeReporter, startOutcomeReportingSync } from "/outcome-reporting.js?v=web-1";

startOutcomeReportingSync();

const byId = id => document.getElementById(id);
const mt = key => window.siteI18n?.t(key) || key;
const monitorLocale = () => window.siteI18n?.locale() || "en-US";

function showMonitorOutcome(mountId, sourceRecordId) {
  const mount = byId(mountId);
  if (!mount) return;
  const reporter = createOutcomeReporter({
    mount,
    context: "PriceMonitor",
    language: "en",
    mode: "online",
    sourceRecordId,
  });
  reporter.show();
}
const country = byId("country");
const market = byId("market");
const compare = byId("compare");
const reports = {
  4: "malaysia-flooding-and-winds-in-perak-kedah-johor-and-kuala-lumpur-20251004",
  23: "malaysia-flooding-in-perak-kedah-pulau-pinang-and-sabah-20251023",
};
const rtfpFiles = {
  Cambodia: "/monitor/cambodia.json",
  Indonesia: "/monitor/indonesia.json",
  "Lao PDR": "/monitor/lao-pdr.json",
  Myanmar: "/monitor/myanmar.json",
  Philippines: "/monitor/philippines.json",
  "Timor-Leste": "/monitor/timor-leste.json",
};
let data;
let requestId = 0;
let mmData;
const rtfpCache = new Map();
const rtfpPromises = new Map();
let mmObserverAttached = false;

function clearAnswer() {
  requestId++;
  byId("ask-answer").textContent = "";
  const planBox = byId("ai-plan");
  if (planBox) planBox.replaceChildren();
  byId("ask-submit").disabled = false;
}

function renderPlanChips(plan) {
  const box = byId("ai-plan");
  if (!box) return;
  const eventLabel = plan.event === "23" ? "23 Oct 2025 report" : "4 Oct 2025 report";
  const itemLabel = plan.item === "1440" ? "Imported onions" : "Chicken";
  const metricLabels = {
    change: "Before/after change",
    gaps: "Missing quotes",
    duration: "Days above baseline",
  };
  const marketText = market.options[market.selectedIndex]?.text || plan.market;
  const compareText = compare.options[compare.selectedIndex]?.text || plan.compare;
  const label = document.createElement("span");
  label.className = "plan-label";
  label.textContent = "Selected filters";
  box.replaceChildren(
    label,
    ...[
      eventLabel,
      itemLabel,
      marketText,
      `vs ${compareText}`,
      metricLabels[plan.metric] || plan.metric,
    ].map((text) => {
      const chip = document.createElement("span");
      chip.className = "trust-chip";
      chip.textContent = text;
      return chip;
    })
  );
}

byId("ask-form").addEventListener("submit", async event => {
  event.preventDefault();
  const id = ++requestId;
  const answer = byId("ask-answer");
  const submit = byId("ask-submit");
  const current = Object.fromEntries(["event", "item", "market", "compare"].map(key => [key, byId(key).value]));
  submit.disabled = true;
  answer.textContent = mt("finding");
  try {
    const response = await fetch("/api/monitor/query", {
      method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({question:byId("ask").value, current}),
      signal: AbortSignal.timeout(25000)
    });
    const plan = await response.json();
    if (id !== requestId) return;
    if (!response.ok) throw new Error(plan.error || "Automatic selection is unavailable.");
    if (plan.unsupported) {
      byId("ai-plan").replaceChildren();
      answer.textContent = mt("unsupported");
      return;
    }
    byId("event").value = plan.event;
    byId("item").value = plan.item;
    market.value = plan.market;
    refreshComparisonOptions();
    compare.value = plan.compare;
    const findings = render();
    renderPlanChips(plan);
    answer.textContent = findings[plan.metric];
  } catch (error) {
    if (id === requestId) answer.textContent = error instanceof TypeError || error instanceof SyntaxError || error.name === "TimeoutError"
      ? mt("unavailable") : error.message;
  } finally {
    if (id === requestId) submit.disabled = false;
  }
});
byId("ask").addEventListener("input", clearAnswer);
for (const key of ["country","event","item","market","compare"]) byId(key).addEventListener("change", clearAnswer);


function applyCountryState() {
  const isMalaysia = country.value === "Malaysia";
  const isRtfp = Boolean(rtfpFiles[country.value]);
  byId("settings").hidden = !isMalaysia || !data;
  byId("myanmar").hidden = !isRtfp;
  byId("malaysia").hidden = !isMalaysia;
  if (isRtfp) {
    const selectedCountry = country.value;
    byId("mm-title").textContent = selectedCountry + " " + mt("modeledMonthly");
    byId("mm-load").textContent = selectedCountry + " " + mt("modeledMonthly") + "…";
    loadRtfp(selectedCountry).then(snapshot => {
      if (country.value !== selectedCountry) return;
      mmData = snapshot;
      populateMyanmar(snapshot);
      renderMyanmar();
    }).catch(() => {
      if (country.value === selectedCountry) showMyanmarError(selectedCountry);
    });
  }
}

function showCountry() {
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    applyCountryState();
    return;
  }
  document.startViewTransition(() => applyCountryState());
}
country.addEventListener("change", showCountry);
applyCountryState();

function drawChart(days, series, eventDay) {
  const chart = byId("chart");
  chart.replaceChildren();
  function shape(tag, attrs, text) {
    const node = document.createElementNS(chart.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    chart.append(node);
  }
  const values = series.flat().filter(Number.isFinite);
  const low = Math.floor(Math.min(...values) * 2) / 2;
  const high = Math.max(low + 1, Math.ceil(Math.max(...values) * 2) / 2);
  const width = Math.max(275, Math.round(chart.parentElement.clientWidth));
  chart.setAttribute("viewBox", "0 0 " + width + " 215");
  const x = i => 38 + i * (width - 63) / 10;
  const y = value => 169 - (value - low) / (high - low) * 130;
  for (const tick of [low, (low + high) / 2, high]) {
    shape("line", {x1:x(0),x2:x(10),y1:y(tick),y2:y(tick),stroke:"#d1d8cf"});
    shape("text", {x:3,y:y(tick)+4}, tick.toFixed(2));
  }
  const reportX = x(days.indexOf(eventDay));
  shape("line", {x1:reportX,x2:reportX,y1:26,y2:174,stroke:"#65756e","stroke-dasharray":"4 4"});
  shape("text", {x:reportX,y:19,"text-anchor":"middle"}, "Flood report");
  for (const i of [0,3,7,10]) shape("text",{x:x(i),y:195,"text-anchor":"middle"}, days[i] + " Oct");
  series.forEach((quotes, index) => {
    const color = index ? "#90442b" : "#183c36";
    quotes.forEach((value, i) => {
      if (!Number.isFinite(value)) return;
      if (Number.isFinite(quotes[i-1])) shape("line", {
        x1:x(i-1), y1:y(quotes[i-1]), x2:x(i), y2:y(value), stroke:color,
        "stroke-width":2, "stroke-dasharray":index ? "5 3" : "none"
      });
      shape("circle",{cx:x(i),cy:y(value),r:index ? 2.5 : 4,fill:color});
    });
  });
}

function refreshComparisonOptions() {
  const previous = compare.value;
  compare.replaceChildren();
  for (const opt of market.options) {
    if (opt.value !== market.value) compare.add(new Option(opt.text, opt.value));
  }
  if ([...compare.options].some(opt => opt.value === previous)) compare.value = previous;
}

function render() {
  const item = byId("item").value;
  const eventDay = Number(byId("event").value);
  const days = Array.from({length:11}, (_, i) => eventDay - 3 + i);
  const ids = [market.value, compare.value];
  const series = ids.map(id => days.map(day => data.series[id][item]["2025-10-" + String(day).padStart(2,"0")]));
  const names = ids.map(id => data.markets[id].name);
  const means = series.map(quotes => {
    const mean = values => values.reduce((sum,n) => sum+n,0) / values.length;
    return [mean(quotes.slice(0,3).filter(Number.isFinite)), mean(quotes.slice(4).filter(Number.isFinite))];
  });
  byId("averages").replaceChildren(...means.map(([before, after], i) => {
    const row = document.createElement("tr");
    for (const label of [names[i], before.toFixed(2), after.toFixed(2)]) row.insertCell().textContent = label;
    return row;
  }));
  const post = series[0].slice(4).filter(Number.isFinite);
  const above = post.filter(value => value - means[0][0] > 0.00001).length;
  byId("duration").textContent = names[0] + " reported prices above its baseline on " + above + " of " + post.length +
    " observed days in the following week (" + (7 - post.length) + " missing).";
  byId("key1").textContent = "━ " + names[0];
  byId("key2").textContent = "┄ " + names[1];
  byId("col1").textContent = names[0];
  byId("col2").textContent = names[1];
  byId("report").href = "https://adinet.ahacentre.org/report/" + reports[eventDay];
  byId("days").replaceChildren(...days.map((day,i) => {
    const row = document.createElement("tr");
    for (const value of [day + " Oct", ...series.map(quotes => quotes[i]?.toFixed(2) ?? "Missing")]) {
      row.insertCell().textContent = value;
    }
    return row;
  }));
  drawChart(days,series,eventDay);
  showMonitorOutcome("my-outcome-report-slot", `${eventDay}_${item}_${market.value}_${compare.value}`);
  return {
    change: means.map(([before, after], i) => names[i] + " averaged RM" + before.toFixed(2) +
      "/kg before and RM" + after.toFixed(2) + "/kg after the report.").join(" "),
    gaps: series.map((quotes,i) => names[i] + " has " + quotes.filter(value => !Number.isFinite(value)).length +
      " missing daily quotes in the 11-day window.").join(" "),
    duration: byId("duration").textContent
  };
}

function lastFinite(values) {
  for (let i = values.length - 1; i >= 0; i--) if (Number.isFinite(values[i])) return i;
  return -1;
}

function formatPrice(value) {
  return new Intl.NumberFormat(monitorLocale(), { maximumFractionDigits: Math.abs(value) < 100 ? 2 : 0 }).format(value);
}

function monthDate(month, yearFormat) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1, 1)).toLocaleString(monitorLocale(), {
    month: "short", ...(yearFormat ? { year: yearFormat } : {}), timeZone: "UTC"
  });
}

function monthLabel(month) { return monthDate(month, "numeric"); }
function monthShort(month) { return monthDate(month, "2-digit"); }

function formatChange(value, previous) {
  if (!Number.isFinite(previous) || previous === 0) return "—";
  const pct = (value / previous - 1) * 100;
  if (pct === 0) return "0.0%";
  return (pct > 0 ? "+" : "") + pct.toFixed(1) + "%";
}

function drawMonthlyChart(values, national, months, unit) {
  const chart = byId("mm-chart");
  chart.replaceChildren();
  const width = Math.max(300, Math.round(chart.parentElement.clientWidth || 620));
  const height = 250;
  chart.setAttribute("viewBox", "0 0 " + width + " " + height);
  function shape(tag, attrs, text) {
    const node = document.createElementNS(chart.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    chart.append(node);
  }
  const all = [...values, ...national].filter(Number.isFinite);
  if (!all.length) {
    shape("text", { x: width / 2, y: height / 2, "text-anchor": "middle" }, mt("noEstimate"));
    return;
  }
  const low = Math.min(...all);
  const high = Math.max(...all);
  const spread = high - low || Math.abs(high) * 0.2 || 1;
  const yMin = Math.max(0, low - spread * 0.12);
  const yMax = high + spread * 0.12;
  const left = 66, right = 18, top = 24, bottom = 40;
  const x = i => left + i * (width - left - right) / Math.max(1, months.length - 1);
  const y = value => height - bottom - (value - yMin) / (yMax - yMin) * (height - top - bottom);
  for (const tick of [yMin, (yMin + yMax) / 2, yMax]) {
    shape("line", { x1: left, x2: width - right, y1: y(tick), y2: y(tick), stroke: "#d1d8cf" });
    shape("text", { x: 4, y: y(tick) + 4 }, formatPrice(tick));
  }
  const labelIndexes = [0, Math.floor((months.length - 1) / 2), months.length - 1];
  labelIndexes.forEach((i, index) => {
    const anchor = index === 0 ? "start" : index === labelIndexes.length - 1 ? "end" : "middle";
    shape("text", { x: x(i), y: height - 14, "text-anchor": anchor }, monthShort(months[i]));
  });
  function line(series, color, dash, strokeWidth) {
    for (let i = 1; i < series.length; i++) {
      if (!Number.isFinite(series[i]) || !Number.isFinite(series[i - 1])) continue;
      shape("line", {
        x1: x(i - 1), y1: y(series[i - 1]), x2: x(i), y2: y(series[i]),
        stroke: color, "stroke-width": strokeWidth, "stroke-dasharray": dash
      });
    }
  }
  line(national, "#90442b", "5 3", 1.8);
  line(values, "#183c36", "none", 2.4);
  const readout = byId("mm-hover");
  if (readout) readout.textContent = mt("inspectMonthly");
  values.forEach((value, i) => {
    if (!Number.isFinite(value)) return;
    const dot = document.createElementNS(chart.namespaceURI, "circle");
    dot.setAttribute("cx", x(i));
    dot.setAttribute("cy", y(value));
    dot.setAttribute("r", 3.5);
    dot.setAttribute("fill", "#183c36");
    dot.setAttribute("tabindex", "0");
    const med = national[i];
    const medPart = Number.isFinite(med) ? " · " + mt("nationalMedian") + ": " + formatPrice(med) + " " + unit : "";
    const labelText = monthLabel(months[i]) + ": " + formatPrice(value) + " " + unit + medPart;
    const tip = document.createElementNS(chart.namespaceURI, "title");
    tip.textContent = labelText;
    dot.append(tip);
    const showPoint = () => { if (readout) readout.textContent = labelText; };
    dot.addEventListener("mouseenter", showPoint);
    dot.addEventListener("focus", showPoint);
    dot.addEventListener("click", showPoint);
    chart.append(dot);
  });
  shape("text", { x: left, y: 16 }, unit);
}

function populateMyanmarMarkets(snapshot, regionFilter) {
  const marketSelect = byId("mm-market");
  const previous = marketSelect.value;
  marketSelect.replaceChildren();
  const groups = new Map();
  for (const [id, entry] of Object.entries(snapshot.markets)) {
    const region = entry.region || "Other";
    if (regionFilter && region !== regionFilter) continue;
    if (!groups.has(region)) groups.set(region, []);
    groups.get(region).push([id, entry]);
  }
  for (const [region, entries] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    const group = document.createElement("optgroup");
    group.label = region + " (" + entries.length + ")";
    entries.sort((a, b) => a[1].name.localeCompare(b[1].name) || (a[1].district || "").localeCompare(b[1].district || ""));
    for (const [id, entry] of entries) {
      group.append(new Option([entry.name, entry.district].filter(Boolean).join(" · "), id));
    }
    marketSelect.append(group);
  }
  const hasPrev = [...marketSelect.options].some(opt => opt.value === previous);
  if (hasPrev) marketSelect.value = previous;
  else if (!regionFilter && snapshot.default_market) marketSelect.value = snapshot.default_market;
}

function populateMyanmar(snapshot) {
  const meta = snapshot.meta;
  byId("mm-meta").textContent = meta.source_markets + " markets in the source; " +
    meta.markets_with_estimates + " have estimates in the last " + meta.window_months +
    " months (" + monthLabel(meta.window_start) + " – " + monthLabel(meta.window_end) +
    "). Latest value: " + monthLabel(meta.latest_value_month) + ".";

  const itemSelect = byId("mm-item");
  itemSelect.replaceChildren(...Object.entries(snapshot.commodities).map(([key, item]) =>
    new Option(item.label + " · " + item.unit, key)));
  itemSelect.value = snapshot.default_commodity;

  const regionCounts = new Map();
  for (const entry of Object.values(snapshot.markets)) {
    const region = entry.region || "Other";
    regionCounts.set(region, (regionCounts.get(region) || 0) + 1);
  }
  const regionSelect = byId("mm-region");
  regionSelect.replaceChildren(new Option(mt("allRegions") + " (" + Object.keys(snapshot.markets).length + ")", ""));
  for (const [region, count] of [...regionCounts].sort((a, b) => a[0].localeCompare(b[0]))) {
    regionSelect.append(new Option(region + " (" + count + ")", region));
  }

  populateMyanmarMarkets(snapshot, "");
  regionSelect.onchange = () => {
    populateMyanmarMarkets(snapshot, regionSelect.value);
    renderMyanmar();
  };
  byId("mm-market").onchange = renderMyanmar;
  itemSelect.onchange = renderMyanmar;

  byId("mm-catalog").href = meta.catalog;
  byId("mm-catalog").textContent = mt("source") + ": World Bank Microdata Library · " + meta.study_id;
  byId("mm-note").textContent = "Modeled monthly estimates based on WFP and FAO market data, published as open data (version " +
    meta.version + "). They are not observed retail quotes and cannot establish flood exposure or causation. Gaps mean no estimate for that month.";
  byId("mm-load").hidden = true;
  byId("mm-work").hidden = false;

  if (!mmObserverAttached) {
    mmObserverAttached = true;
    let previousWidth;
    new ResizeObserver(([entry]) => {
      if (entry.contentRect.width && entry.contentRect.width !== previousWidth) {
        previousWidth = entry.contentRect.width;
        renderMyanmar();
      }
    }).observe(byId("mm-chart").parentElement);
  }
}

function loadRtfp(countryName) {
  if (rtfpCache.has(countryName)) return Promise.resolve(rtfpCache.get(countryName));
  if (!rtfpPromises.has(countryName)) {
    rtfpPromises.set(
      countryName,
      fetch(rtfpFiles[countryName])
        .then(response => {
          if (!response.ok) throw new Error(countryName + " snapshot unavailable");
          return response.json();
        })
        .then(snapshot => {
          rtfpCache.set(countryName, snapshot);
          return snapshot;
        })
        .catch(error => {
          rtfpPromises.delete(countryName);
          throw error;
        })
    );
  }
  return rtfpPromises.get(countryName);
}

function showMyanmarError(countryName) {
  const status = byId("mm-load");
  byId("mm-work").hidden = true;
  status.hidden = false;
  status.textContent = countryName + " estimates could not be loaded. ";
  const retry = document.createElement("button");
  retry.textContent = mt("tryAgain");
  retry.onclick = () => {
    rtfpPromises.delete(countryName);
    showCountry();
  };
  status.append(retry);
}

function priorEstimateIndex(values, latest) {
  const yearAgo = latest - 12;
  if (yearAgo >= 0 && Number.isFinite(values[yearAgo])) return { index: yearAgo, label: "12m" };
  for (let i = 0; i < latest; i++) {
    if (Number.isFinite(values[i])) return { index: i, label: "earliest" };
  }
  return null;
}

function renderKpis(snapshot, selected, commodity, series, national, latest, prior) {
  const container = byId("mm-kpis");
  if (!container) return;
  const cards = [];
  if (latest >= 0) {
    cards.push([mt("latestEstimate"), formatPrice(series[latest]) + " " + commodity.unit, monthLabel(snapshot.months[latest])]);
    if (prior) {
      const chg = formatChange(series[latest], series[prior.index]);
      const baseLabel = (prior.label === "12m" ? mt("twelveMonth") + " " : mt("since") + " ") + monthShort(snapshot.months[prior.index]);
      cards.push([mt("priceTrend"), chg, baseLabel]);
    } else {
      cards.push([mt("priceTrend"), "—", mt("singleObservation")]);
    }
    const med = national[latest];
    const diff = Number.isFinite(med) ? formatChange(series[latest], med) : "—";
    const confLabel = Number.isFinite(selected.confidence) ? mt("confidence") + " " + selected.confidence.toFixed(2) : mt("modelConfidence") + " n/a";
    cards.push(["vs. " + (snapshot.meta.country || "National") + " median", diff, confLabel]);
  }
  container.replaceChildren(...cards.map(([label, val, sub]) => {
    const card = document.createElement("div");
    card.className = "kpi-card";
    const k = document.createElement("div");
    k.className = "kpi-label";
    k.textContent = label;
    const v = document.createElement("div");
    v.className = "kpi-value";
    v.textContent = val;
    const s = document.createElement("span");
    s.className = "kpi-sub";
    s.textContent = sub;
    v.append(s);
    card.append(k, v);
    return card;
  }));
}

function renderShocks(snapshot, commodityKey, regionFilter) {
  const box = byId("mm-shocks");
  const list = byId("mm-shock-list");
  const national = snapshot.national[commodityKey] || [];
  const commodity = snapshot.commodities[commodityKey];
  const entries = [];
  for (const [id, mkt] of Object.entries(snapshot.markets)) {
    if (regionFilter && (mkt.region || "Other") !== regionFilter) continue;
    const vals = (snapshot.series[id] || {})[commodityKey] || [];
    const idx = lastFinite(vals);
    if (idx < 0 || !Number.isFinite(national[idx]) || national[idx] <= 0) continue;
    const ratio = (vals[idx] / national[idx] - 1) * 100;
    if (ratio > 0) entries.push({ id, mkt, val: vals[idx], month: snapshot.months[idx], ratio });
  }
  entries.sort((a, b) => b.ratio - a.ratio);
  const top = entries.slice(0, 5);
  box.hidden = !top.length;
  list.replaceChildren(...top.map(item => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    const left = document.createElement("span");
    left.textContent = item.mkt.name + " (" + (item.mkt.region || "Other") + ")";
    const right = document.createElement("strong");
    right.textContent = formatPrice(item.val) + " " + commodity.unit + " (+" + item.ratio.toFixed(1) + "% · " + monthShort(item.month) + ")";
    btn.append(left, right);
    btn.onclick = () => {
      byId("mm-market").value = item.id;
      renderMyanmar();
    };
    li.append(btn);
    return li;
  }));
}

function renderMyanmar() {
  if (!mmData) return;
  const snapshot = mmData;
  const countryLabel = snapshot.meta.country || country.value;
  const marketId = byId("mm-market").value;
  const commodityKey = byId("mm-item").value;
  const selected = snapshot.markets[marketId];
  const commodity = snapshot.commodities[commodityKey];
  if (!selected || !commodity) return;
  const series = (snapshot.series[marketId] || {})[commodityKey] || [];
  const national = snapshot.national[commodityKey] || [];
  drawMonthlyChart(series, national, snapshot.months, commodity.unit);
  byId("mm-key1").textContent = "━ " + selected.name;
  byId("mm-key2").textContent = "┄ " + countryLabel + " " + mt("nationalMedian");

  const cov = Number.isFinite(selected.coverage) ? selected.coverage.toFixed(1) + "%" : "n/a";
  const conf = Number.isFinite(selected.confidence)
    ? selected.confidence.toFixed(2) + (selected.confidence < 0.6 ? " (low confidence)" : " (high confidence)")
    : "n/a";
  const countInWindow = series.filter(Number.isFinite).length;
  byId("mm-trust").textContent = mt("recentCoverage") + ": " + cov + " · " + mt("modelConfidence") + ": " + conf +
    " · " + countInWindow + "/" + snapshot.months.length + " " + mt("monthsPopulated") + ".";

  const latest = lastFinite(series);
  const prior = latest >= 0 ? priorEstimateIndex(series, latest) : null;
  renderKpis(snapshot, selected, commodity, series, national, latest, prior);
  if (latest < 0) {
    byId("mm-finding").textContent = mt("noEstimate") + ": " + commodity.label.toLowerCase() + " · " +
      selected.name + " · " + snapshot.months.length + " " + mt("monthsPopulated") + ". " + mt("tryAnother");
  } else {
    let change = "no earlier estimate in window";
    if (prior) {
      const pct = (series[latest] / series[prior.index] - 1) * 100;
      const prefix = prior.label === "12m" ? "from " : "since earliest estimate in ";
      change = pct === 0
        ? "unchanged " + prefix + monthLabel(snapshot.months[prior.index])
        : (pct > 0 ? "up " : "down ") + Math.abs(pct).toFixed(1) + "% " + prefix + monthLabel(snapshot.months[prior.index]);
    }
    const median = national[latest];
    const medianText = Number.isFinite(median)
      ? " The " + countryLabel + " median across markets with an estimate was " + formatPrice(median) + " " + commodity.unit + "."
      : "";
    byId("mm-finding").textContent = commodity.label + " at " + selected.name + " (" +
      [selected.district, selected.region].filter(Boolean).join(", ") + "): " +
      formatPrice(series[latest]) + " " + commodity.unit + " in " + monthLabel(snapshot.months[latest]) +
      ", " + change + "." + medianText;
  }

  renderShocks(snapshot, commodityKey, byId("mm-region").value);

  byId("mm-caption").textContent = mt("modeledMonthly") + " · " + snapshot.meta.currency + " per listed unit";
  const rows = Object.entries(snapshot.commodities).map(([key, item]) => {
    const values = (snapshot.series[marketId] || {})[key] || [];
    const i = lastFinite(values);
    if (i < 0) return [item.label, "—", "—", "—"];
    const prior = priorEstimateIndex(values, i);
    const change = prior
      ? formatChange(values[i], values[prior.index]) + " vs " + monthShort(snapshot.months[prior.index])
      : "—";
    return [item.label, monthLabel(snapshot.months[i]), formatPrice(values[i]) + " " + item.unit, change];
  });
  byId("mm-table").replaceChildren(...rows.map(cells => {
    const row = document.createElement("tr");
    for (const cell of cells) row.insertCell().textContent = cell;
    return row;
  }));

  byId("mm-col1").textContent = selected.name + " (" + commodity.unit + ")";
  byId("mm-months").replaceChildren(...snapshot.months.map((month, idx) => {
    const val = series[idx];
    const med = national[idx];
    const diff = Number.isFinite(val) && Number.isFinite(med) ? formatChange(val, med) : "—";
    const row = document.createElement("tr");
    for (const cell of [
      monthLabel(month),
      Number.isFinite(val) ? formatPrice(val) : "—",
      Number.isFinite(med) ? formatPrice(med) : "—",
      diff,
    ]) row.insertCell().textContent = cell;
    return row;
  }));
  showMonitorOutcome("mm-outcome-report-slot", `${countryLabel}_${marketId}_${commodityKey}`);
}

async function start() {
  const status = byId("load");
  status.textContent = mt("openingMalaysia");
  try {
    const response = await fetch("/monitor/prices.json");
    if (!response.ok) throw new Error("Price snapshot unavailable");
    data = await response.json();
    for (const [id, item] of Object.entries(data.items)) byId("item").add(new Option(item.label + " · " + item.unit,id));
    const onion = [...byId("item").options].find(option => option.text.toLowerCase().includes("onion"));
    if (onion) byId("item").value = onion.value;
    for (const [id, site] of Object.entries(data.markets)) market.add(new Option(site.name + " · " + site.district,id));
    refreshComparisonOptions();
    compare.value = "2678";
    market.onchange = () => { refreshComparisonOptions(); render(); };
    for (const field of [compare,byId("item"),byId("event")]) field.onchange = render;
    showCountry();
    render();
    status.hidden = true;
    byId("work").hidden = false;
    let previousWidth;
    new ResizeObserver(([entry]) => {
      if (entry.contentRect.width && entry.contentRect.width !== previousWidth) {
        previousWidth = entry.contentRect.width;
        render();
      }
    }).observe(byId("chart").parentElement);
  } catch {
    status.textContent = mt("loadFailed") + " ";
    const retry = document.createElement("button");
    retry.textContent = mt("tryAgain");
    retry.onclick = () => location.reload();
    status.append(retry);
  }
}
start();

function copyBrief(button, text) {
  if (!text) return;
  const original = button.textContent;
  navigator.clipboard?.writeText(text).then(() => {
    button.textContent = mt("copied");
    setTimeout(() => { button.textContent = original; }, 1800);
  }).catch(() => {});
}

byId("mm-copy").addEventListener("click", () => {
  if (!mmData) return;
  const brief = [
    byId("mm-finding").textContent,
    byId("mm-trust").textContent,
    mt("source") + ": " + mmData.meta.source + " (" + mmData.meta.study_id + ", v" + mmData.meta.version + ")",
    mmData.meta.catalog,
  ].filter(Boolean).join("\n");
  copyBrief(byId("mm-copy"), brief);
});

byId("my-copy").addEventListener("click", () => {
  if (!data) return;
  const rows = [...byId("averages").rows].map(r => r.cells[0].textContent + ": before RM" + r.cells[1].textContent + ", after RM" + r.cells[2].textContent);
  const brief = [
    "Malaysia Flood-Market Brief · " + byId("event").selectedOptions[0].text + " · " + byId("item").selectedOptions[0].text,
    ...rows,
    byId("duration").textContent,
    "Sources: PriceCatcher (data.gov.my) & ADINet (" + byId("report").href + ")",
  ].join("\n");
  copyBrief(byId("my-copy"), brief);
});

const presets = {
  MY: () => {
    country.value = "Malaysia";
    showCountry();
    if (!data) return;
    byId("event").value = "23";
    byId("item").value = [...byId("item").options].find(o => o.text.toLowerCase().includes("onion"))?.value || byId("item").value;
    render();
  },
  ID: () => { country.value = "Indonesia"; showCountry(); },
  PH: () => { country.value = "Philippines"; showCountry(); },
  MM: () => {
    country.value = "Myanmar";
    showCountry();
    loadRtfp("Myanmar").then(snapshot => {
      if (country.value !== "Myanmar") return;
      byId("mm-region").value = "Chin";
      populateMyanmarMarkets(snapshot, "Chin");
      renderMyanmar();
    }).catch(() => {});
  },
};
for (const btn of document.querySelectorAll("[data-preset]")) {
  btn.addEventListener("click", () => presets[btn.dataset.preset]?.());
}

const speakBtn = byId("mm-speak");
if (speakBtn && "speechSynthesis" in window) {
  speakBtn.hidden = false;
  speakBtn.addEventListener("click", () => {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(byId("mm-finding").textContent);
    utterance.lang = monitorLocale();
    window.speechSynthesis.speak(utterance);
  });
}

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
