import {
  actionCardText,
  buildActionPlan,
  heatCategory,
  heatIndexCelsius,
  pm25Category,
} from "./heat-model.mjs";

const form = document.getElementById("heat-form");
const temperature = document.getElementById("temperature");
const humidity = document.getElementById("humidity");
const pm25 = document.getElementById("pm25");
const profile = document.getElementById("profile");
const summary = document.getElementById("heat-summary");
const headline = document.getElementById("heat-headline");
const plan = document.getElementById("heat-plan");
const copyButton = document.getElementById("heat-copy");
const resetButton = document.getElementById("heat-reset");
const copyStatus = document.getElementById("heat-copy-status");
const countrySelect = document.getElementById("heat-country");
const officialLinks = document.getElementById("official-links");
const HEAT_COUNTRY_KEY = "recallradar_heat_country";
let officialRegistry = null;

function officialSafeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function renderOfficialLinks() {
  if (!officialLinks) return;
  const code = countrySelect?.value || "MY";
  const country = officialRegistry?.countries?.find((item) => item.code === code);
  officialLinks.replaceChildren();
  if (!country) {
    officialLinks.textContent =
      "Official agency links are unavailable. Reconnect to load the national alert routes.";
    return;
  }
  for (const link of country.links || []) {
    const href = officialSafeUrl(link.url);
    if (!href) continue;
    const anchor = document.createElement("a");
    anchor.className = "official-link";
    anchor.href = href;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    const agency = document.createElement("strong");
    agency.textContent = link.agency || country.name;
    const label = document.createElement("span");
    label.textContent = link.label || "Official alert";
    anchor.append(agency, label);
    officialLinks.append(anchor);
  }
}

async function loadOfficialLinks() {
  try {
    const response = await fetch("/heat/official-alerts.json");
    if (!response.ok) throw new Error("official link registry unavailable");
    officialRegistry = await response.json();
    renderOfficialLinks();
  } catch {
    officialLinks.textContent =
      "Official agency links are unavailable offline. Reconnect to load the national alert routes.";
  }
}

function metric(label, value, detail, tone) {
  const card = document.createElement("div");
  card.className = `heat-metric tone-${tone || "watch"}`;
  const labelNode = document.createElement("span");
  labelNode.textContent = label;
  const valueNode = document.createElement("strong");
  valueNode.textContent = value;
  const detailNode = document.createElement("small");
  detailNode.textContent = detail;
  card.append(labelNode, valueNode, detailNode);
  return card;
}

function currentInputs() {
  return {
    temperatureC: Number(temperature.value),
    humidity: Number(humidity.value),
    pm25: Number(pm25.value),
    profile: profile.value,
  };
}

function render() {
  const inputs = currentInputs();
  const heatIndex = heatIndexCelsius(inputs.temperatureC, inputs.humidity);
  const heat = heatCategory(heatIndex);
  const haze = pm25Category(inputs.pm25);

  summary.replaceChildren();
  if (heatIndex == null) {
    summary.append(metric("Heat index", "Check inputs", "Temperature 10–55°C; humidity 10–100%.", "danger"));
    headline.textContent = "Enter a temperature and humidity to estimate heat stress.";
    plan.replaceChildren();
    return;
  }

  summary.append(
    metric("Estimated heat index", `${heatIndex.toFixed(1)}°C`, `${heat?.label || "Unknown"} heat band`, heat?.tone),
    metric("Heat category", heat?.label || "Unknown", "Based on estimated heat index", heat?.tone),
    metric("PM2.5 screening", `${Number.isFinite(inputs.pm25) ? inputs.pm25 : "—"} µg/m³`, haze?.label || "Unknown", haze?.tone)
  );

  const profileLabel =
    profile.options[profile.selectedIndex]?.textContent || "General adult";
  headline.textContent = `${profileLabel}: ${heat?.label || "heat unknown"} heat and ${haze?.label || "unknown"} PM2.5. Check the official alert before acting.`;

  const actions = buildActionPlan({ profile: inputs.profile, heat, haze });
  plan.replaceChildren(
    ...actions.map((action) => {
      const item = document.createElement("li");
      item.textContent = action;
      return item;
    })
  );
}

async function copyActionCard() {
  const inputs = currentInputs();
  const text = actionCardText(inputs);
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.append(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    copyStatus.textContent = "Action card copied.";
  } catch {
    copyStatus.textContent = "Could not copy automatically. Select the action list and copy it manually.";
  }
  clearTimeout(copyActionCard.timer);
  copyActionCard.timer = setTimeout(() => {
    copyStatus.textContent = "";
  }, 3200);
}

form?.addEventListener("input", render);
form?.addEventListener("change", render);
if (countrySelect) {
  const savedCountry = localStorage.getItem(HEAT_COUNTRY_KEY);
  if (savedCountry && [...countrySelect.options].some((option) => option.value === savedCountry)) {
    countrySelect.value = savedCountry;
  }
  countrySelect.addEventListener("change", () => {
    localStorage.setItem(HEAT_COUNTRY_KEY, countrySelect.value);
    renderOfficialLinks();
  });
}
copyButton?.addEventListener("click", copyActionCard);
resetButton?.addEventListener("click", () => {
  temperature.value = "32";
  humidity.value = "70";
  pm25.value = "35";
  profile.value = "general";
  copyStatus.textContent = "";
  render();
});

loadOfficialLinks();
render();
