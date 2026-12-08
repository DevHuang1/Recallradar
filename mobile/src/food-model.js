export const PRICE_EVENTS = [
  { value: "23", label: "23 Oct 2025" },
  { value: "4", label: "4 Oct 2025" },
];

export const PRICE_ITEMS = [
  { value: "1440", label: "Imported onions" },
  { value: "1", label: "Chicken" },
];

export const PRICE_MARKET_IDS = ["354", "1164", "1170", "2678"];

export function dayList(event) {
  const start = Number(event) - 3;
  return Array.from({ length: 11 }, (_, index) => start + index);
}

export function mean(values) {
  const finite = values.filter(Number.isFinite);
  return finite.length ? finite.reduce((sum, value) => sum + value, 0) / finite.length : NaN;
}

export function buildComparison(data, { event, item, market, compare }) {
  if (!data) return null;
  const days = dayList(event);
  const ids = [market, compare];
  const series = ids.map((id) =>
    days.map((day) => data.series[id]?.[item]?.[`2025-10-${String(day).padStart(2, "0")}`])
  );
  const before = series.map((values) => mean(values.slice(0, 3)));
  const after = series.map((values) => mean(values.slice(4)));
  const post = series[0].slice(4).filter(Number.isFinite);
  const above = post.filter((value) => value - before[0] > 0.00001).length;
  return {
    days,
    series,
    before,
    after,
    missing: series.map((values) => values.filter((value) => !Number.isFinite(value)).length),
    above,
    observed: post.length,
    postMissing: 7 - post.length,
  };
}
