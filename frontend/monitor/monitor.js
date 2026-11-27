const byId = id => document.getElementById(id);
const country = byId("country");
const market = byId("market");
const compare = byId("compare");
const reports = {
  4: "malaysia-flooding-and-winds-in-perak-kedah-johor-and-kuala-lumpur-20251004",
  23: "malaysia-flooding-in-perak-kedah-pulau-pinang-and-sabah-20251023",
};
const catalogCodes = {
  Cambodia: "KHM", Indonesia: "IDN", "Lao PDR": "LAO",
  Myanmar: "MMR", Philippines: "PHL", "Timor-Leste": "TLS"
};
let data;
let requestId = 0;
let mmData;
let mmPromise;

function clearAnswer() {
  requestId++;
  byId("ask-answer").textContent = "";
  byId("ask-submit").disabled = false;
}

byId("ask-form").addEventListener("submit", async event => {
  event.preventDefault();
  const id = ++requestId;
  const answer = byId("ask-answer");
  const submit = byId("ask-submit");
  const current = Object.fromEntries(["event", "item", "market", "compare"].map(key => [key, byId(key).value]));
  submit.disabled = true;
  answer.textContent = "Finding the matching observations…";
  try {
    const response = await fetch("/api/monitor/query", {
      method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({question:byId("ask").value, current}),
      signal: AbortSignal.timeout(25000)
    });
    const plan = await response.json();
    if (id !== requestId) return;
    if (!response.ok) throw new Error(plan.error || "AI search is unavailable.");
    if (plan.unsupported) {
      answer.textContent = "This snapshot covers chicken and onions at four Kedah markets around the 4 and 23 October 2025 reports. Ask about changes, missing prices or days above baseline.";
      return;
    }
    byId("event").value = plan.event;
    byId("item").value = plan.item;
    market.value = plan.market;
    refreshComparisonOptions();
    compare.value = plan.compare;
    const findings = render();
    answer.textContent = findings[plan.metric] + " · AI selection by " + plan.model;
  } catch (error) {
    if (id === requestId) answer.textContent = error instanceof TypeError || error instanceof SyntaxError || error.name === "TimeoutError"
      ? "AI search is unavailable. Use the filters to explore the saved observations." : error.message;
  } finally {
    if (id === requestId) submit.disabled = false;
  }
});
byId("ask").addEventListener("input", clearAnswer);
for (const key of ["country","event","item","market","compare"]) byId(key).addEventListener("change", clearAnswer);


function showCountry() {
  const isMalaysia = country.value === "Malaysia";
  const isMyanmar = country.value === "Myanmar";
  const regional = !isMalaysia && !isMyanmar;
  byId("settings").hidden = !isMalaysia || !data;
  byId("regional").hidden = !regional;
  byId("myanmar").hidden = !isMyanmar;
  byId("malaysia").hidden = !isMalaysia;
  if (regional) {
    const catalog = byId("catalog");
    catalog.href = "https://microdata.worldbank.org/index.php/catalog/study/" + catalogCodes[country.value] + "_2021_RTFP_v02_M";
    catalog.textContent = "Explore " + country.value + " market data";
    byId("region-title").textContent = country.value + " coverage";
  }
  if (isMyanmar) loadMyanmar().then(renderMyanmar).catch(showMyanmarError);
}
country.addEventListener("change", showCountry);
showCountry();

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
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: Math.abs(value) < 100 ? 2 : 0 }).format(value);
}

function monthDate(month, yearFormat) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1, 1)).toLocaleString("en", {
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
    shape("text", { x: width / 2, y: height / 2, "text-anchor": "middle" }, "No estimate in this window");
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
  values.forEach((value, i) => {
    if (Number.isFinite(value)) shape("circle", { cx: x(i), cy: y(value), r: 3, fill: "#183c36" });
  });
  shape("text", { x: left, y: 16 }, unit);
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

  const marketSelect = byId("mm-market");
  marketSelect.replaceChildren();
  const groups = new Map();
  for (const [id, entry] of Object.entries(snapshot.markets)) {
    const region = entry.region || "Other";
    if (!groups.has(region)) groups.set(region, []);
    groups.get(region).push([id, entry]);
  }
  for (const [region, entries] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    const group = document.createElement("optgroup");
    group.label = region;
    entries.sort((a, b) => a[1].name.localeCompare(b[1].name) || (a[1].district || "").localeCompare(b[1].district || ""));
    for (const [id, entry] of entries) {
      group.append(new Option([entry.name, entry.district].filter(Boolean).join(" · "), id));
    }
    marketSelect.append(group);
  }
  marketSelect.value = snapshot.default_market;
  marketSelect.onchange = renderMyanmar;
  itemSelect.onchange = renderMyanmar;

  byId("mm-catalog").href = meta.catalog;
  byId("mm-note").textContent = "Modeled monthly estimates based on WFP and FAO market data, published as open data (version " +
    meta.version + "). They are not observed retail quotes and cannot establish flood exposure or causation. Gaps mean no estimate for that month.";
  byId("mm-load").hidden = true;
  byId("mm-work").hidden = false;

  let previousWidth;
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width && entry.contentRect.width !== previousWidth) {
      previousWidth = entry.contentRect.width;
      renderMyanmar();
    }
  }).observe(byId("mm-chart").parentElement);
}

function loadMyanmar() {
  if (mmData) return Promise.resolve(mmData);
  if (!mmPromise) {
    mmPromise = fetch("/monitor/myanmar.json")
      .then(response => {
        if (!response.ok) throw new Error("Myanmar snapshot unavailable");
        return response.json();
      })
      .then(snapshot => {
        mmData = snapshot;
        populateMyanmar(snapshot);
        return snapshot;
      })
      .catch(error => {
        mmPromise = null;
        throw error;
      });
  }
  return mmPromise;
}

function showMyanmarError() {
  const status = byId("mm-load");
  byId("mm-work").hidden = true;
  status.hidden = false;
  status.textContent = "Myanmar estimates could not be loaded. ";
  const retry = document.createElement("button");
  retry.textContent = "Try again";
  retry.onclick = () => {
    mmPromise = null;
    status.textContent = "Opening Myanmar market estimates…";
    loadMyanmar().then(renderMyanmar).catch(showMyanmarError);
  };
  status.append(retry);
}

function renderMyanmar() {
  if (!mmData) return;
  const snapshot = mmData;
  const marketId = byId("mm-market").value;
  const commodityKey = byId("mm-item").value;
  const selected = snapshot.markets[marketId];
  const commodity = snapshot.commodities[commodityKey];
  if (!selected || !commodity) return;
  const series = (snapshot.series[marketId] || {})[commodityKey] || [];
  const national = snapshot.national[commodityKey] || [];
  drawMonthlyChart(series, national, snapshot.months, commodity.unit);
  byId("mm-key1").textContent = "━ " + selected.name;
  byId("mm-key2").textContent = "┄ Myanmar median";

  const latest = lastFinite(series);
  if (latest < 0) {
    byId("mm-finding").textContent = "No " + commodity.label.toLowerCase() + " estimate for " +
      selected.name + " in this " + snapshot.months.length + "-month window. Try another market or staple.";
  } else {
    const prior = latest - 12;
    let change = "no 12-month comparison";
    if (prior >= 0 && Number.isFinite(series[prior])) {
      const pct = (series[latest] / series[prior] - 1) * 100;
      change = pct === 0
        ? "unchanged from " + monthLabel(snapshot.months[prior])
        : (pct > 0 ? "up " : "down ") + Math.abs(pct).toFixed(1) + "% from " + monthLabel(snapshot.months[prior]);
    }
    const median = national[latest];
    const medianText = Number.isFinite(median)
      ? " The Myanmar median across markets with an estimate was " + formatPrice(median) + " " + commodity.unit + "."
      : "";
    byId("mm-finding").textContent = commodity.label + " at " + selected.name + " (" +
      [selected.district, selected.region].filter(Boolean).join(", ") + "): " +
      formatPrice(series[latest]) + " " + commodity.unit + " in " + monthLabel(snapshot.months[latest]) +
      ", " + change + "." + medianText;
  }

  byId("mm-caption").textContent = "Modeled monthly estimates · " + snapshot.meta.currency + " per listed unit";
  const rows = Object.entries(snapshot.commodities).map(([key, item]) => {
    const values = (snapshot.series[marketId] || {})[key] || [];
    const i = lastFinite(values);
    if (i < 0) return [item.label, "—", "—", "—"];
    const prior = i - 12;
    const change = prior >= 0 && Number.isFinite(values[prior]) ? formatChange(values[i], values[prior]) : "—";
    return [item.label, monthLabel(snapshot.months[i]), formatPrice(values[i]) + " " + item.unit, change];
  });
  byId("mm-table").replaceChildren(...rows.map(cells => {
    const row = document.createElement("tr");
    for (const cell of cells) row.insertCell().textContent = cell;
    return row;
  }));
}

async function start() {
  const status = byId("load");
  status.textContent = "Opening Malaysian market observations…";
  try {
    const response = await fetch("/monitor/prices.json");
    if (!response.ok) throw new Error("Price snapshot unavailable");
    data = await response.json();
    for (const [id, item] of Object.entries(data.items)) byId("item").add(new Option(item.label + " · " + item.unit,id));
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
    status.textContent = "The price snapshot could not be loaded. ";
    const retry = document.createElement("button");
    retry.textContent = "Try again";
    retry.onclick = () => location.reload();
    status.append(retry);
  }
}
start();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
