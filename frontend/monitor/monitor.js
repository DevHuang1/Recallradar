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
  const regional = country.value !== "Malaysia";
  byId("settings").hidden = regional || !data;
  byId("regional").hidden = !regional;
  byId("malaysia").hidden = regional;
  if (regional) {
    const catalog = byId("catalog");
    catalog.href = "https://microdata.worldbank.org/index.php/catalog/study/" + catalogCodes[country.value] + "_2021_RTFP_v02_M";
    catalog.textContent = "Explore " + country.value + " market data";
  }
  byId("region-title").textContent = country.value + " coverage";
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
