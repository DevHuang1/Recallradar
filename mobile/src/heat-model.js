export const HEAT_CATEGORIES = [
  { key: "low", label: "Low", min: -Infinity, max: 26.99, tone: "good" },
  { key: "caution", label: "Caution", min: 27, max: 31.99, tone: "watch" },
  { key: "extreme_caution", label: "Extreme caution", min: 32, max: 40.99, tone: "warn" },
  { key: "danger", label: "Danger", min: 41, max: 53.99, tone: "danger" },
  { key: "extreme_danger", label: "Extreme danger", min: 54, max: Infinity, tone: "danger" },
];

export const PM25_CATEGORIES = [
  { key: "good", label: "Good", min: 0, max: 15, tone: "good" },
  { key: "moderate", label: "Moderate", min: 15.01, max: 35, tone: "watch" },
  { key: "sensitive", label: "Unhealthy for sensitive groups", min: 35.01, max: 55, tone: "warn" },
  { key: "unhealthy", label: "Unhealthy", min: 55.01, max: 150, tone: "danger" },
  { key: "very_unhealthy", label: "Very unhealthy", min: 150.01, max: Infinity, tone: "danger" },
];

export const PROFILES = [
  { key: "general", label: "General adult" },
  { key: "child", label: "Child" },
  { key: "older_adult", label: "Older adult" },
  { key: "pregnant", label: "Pregnant" },
  { key: "outdoor_worker", label: "Outdoor worker" },
];

function round1(value) {
  return Math.round(value * 10) / 10;
}

export function heatIndexCelsius(temperatureC, humidity) {
  const t = Number(temperatureC);
  const rh = Number(humidity);
  if (!Number.isFinite(t) || !Number.isFinite(rh) || t < 10 || t > 55 || rh < 10 || rh > 100) {
    return null;
  }
  const f = (t * 9) / 5 + 32;
  if (f < 80) return round1(t);
  let hi =
    -42.379 +
    2.04901523 * f +
    10.14333127 * rh -
    0.22475541 * f * rh -
    0.00683783 * f * f -
    0.05481717 * rh * rh +
    0.00122874 * f * f * rh +
    0.00085282 * f * rh * rh -
    0.00000199 * f * f * rh * rh;
  if (rh < 13 && f >= 80 && f <= 112) {
    hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(f - 95)) / 17);
  }
  if (rh > 85 && f >= 80 && f <= 87) {
    hi += ((rh - 85) / 10) * ((87 - f) / 5);
  }
  return round1(((hi - 32) * 5) / 9);
}

export function categoryFor(value, categories) {
  if (!Number.isFinite(Number(value))) return null;
  const numeric = Number(value);
  return categories.find((category) => numeric >= category.min && numeric <= category.max) || null;
}

export function heatCategory(heatIndex) {
  return categoryFor(heatIndex, HEAT_CATEGORIES);
}

export function pm25Category(pm25) {
  return categoryFor(pm25, PM25_CATEGORIES);
}

export function buildActionPlan({ profile = "general", heat = null, haze = null } = {}) {
  const actions = [];
  const heatKey = heat?.key;
  const hazeKey = haze?.key;
  const append = (base, extra) => (base ? `${base} ${extra}` : extra);

  let primary = "";
  if (heatKey === "low") {
    primary = "Drink water regularly.";
  } else if (heatKey === "caution") {
    primary = "Drink water before you feel thirsty and take breaks in the shade.";
  } else if (heatKey === "extreme_caution") {
    primary = "Limit outdoor work and exercise; move strenuous activity to cooler hours.";
  } else if (heatKey === "danger") {
    primary = "Avoid outdoor activity and move to the coolest room available.";
  } else if (heatKey === "extreme_danger") {
    primary = "Treat the heat as an emergency: stay in a cool space and call local emergency services.";
  }

  if (hazeKey === "moderate" || hazeKey === "sensitive") {
    primary = append(primary, "Keep outdoor time short while the air is hazy.");
  } else if (hazeKey === "unhealthy") {
    primary = append(
      primary,
      "Avoid outdoor exertion; close windows and use a clean-air room or purifier if available."
    );
  } else if (hazeKey === "very_unhealthy") {
    primary = append(primary, "Stay indoors and seek urgent care for severe breathing difficulty.");
  }

  if (!primary) {
    primary = "Outdoor activity is generally acceptable; keep following local advice.";
  }
  actions.push(primary);

  const profileAction = {
    child:
      "Never leave a child in a parked vehicle; offer water often and watch for unusual sleepiness or fussiness.",
    older_adult:
      "Check on neighbours who live alone; ask a pharmacist about medicines that affect hydration or heat tolerance.",
    pregnant: "Stay cool and hydrated; seek advice if you feel dizzy, very thirsty, or unwell.",
    outdoor_worker:
      "Use work-rest cycles, shade, and electrolytes; use a buddy system and stop if someone becomes confused.",
    general: "Drink water regularly and check on anyone who lives alone.",
  }[profile];
  if (profileAction && !primary.toLowerCase().includes("drink water")) {
    actions.push(profileAction);
  }

  const needsEmergency =
    ["caution", "extreme_caution", "danger", "extreme_danger"].includes(heatKey) ||
    ["moderate", "sensitive", "unhealthy", "very_unhealthy"].includes(hazeKey);
  const emergency =
    "Seek urgent care for confusion, fainting, very high body temperature, or severe breathing difficulty.";
  if (needsEmergency && !actions.some((action) => action.includes("urgent care"))) {
    actions.push(emergency);
  }

  return actions.slice(0, 3);
}

export function actionCardText({ temperatureC, humidity, pm25, profile = "general" }) {
  const heatIndex = heatIndexCelsius(temperatureC, humidity);
  const heat = heatCategory(heatIndex);
  const haze = pm25Category(pm25);
  const profileLabel = PROFILES.find((item) => item.key === profile)?.label || "General adult";
  const lines = [
    "Heat & Haze action card",
    `Profile: ${profileLabel}`,
    `Inputs: ${temperatureC}°C, ${humidity}% humidity, PM2.5 ${pm25} µg/m³`,
    `Estimated heat index: ${heatIndex == null ? "not available" : `${heatIndex}°C`} (${heat?.label || "unknown"})`,
    `PM2.5 screening band: ${haze?.label || "unknown"}`,
    "",
    "What to do now:",
    ...buildActionPlan({ profile, heat, haze }).map((action) => `- ${action}`),
    "",
    "This is screening guidance, not an official warning. National agencies may use different thresholds.",
  ];
  return lines.join("\n");
}
