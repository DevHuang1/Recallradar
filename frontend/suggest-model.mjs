// Pure adaptive-suggestion model shared by the web UI and Node tests.
// All inputs stay on-device; nothing here talks to the network or storage.

export function normalizeSuggestionText(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function recencyWeight(at, nowMs = Date.now(), halfLifeDays = 21) {
  const timestamp = Number(at);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return 0.6;
  const ageDays = Math.max(0, (Number(nowMs) - timestamp) / 86400000);
  return Math.max(0.15, Math.pow(0.5, ageDays / halfLifeDays));
}

/**
 * Rank community rows against the user's recent checks and shares.
 * `formatReason(spec)` receives `{ key, fallback, vars }` and returns a
 * localized string; tests may pass a plain formatter.
 */
export function rankCommunityRows(rows, signals = {}, formatReason = null) {
  const scans = Array.isArray(signals.scans) ? signals.scans : [];
  const shares = signals.shares && typeof signals.shares === "object" ? signals.shares : {};
  const nowMs = Number.isFinite(Number(signals.nowMs)) ? Number(signals.nowMs) : Date.now();

  const categoryWeights = Object.create(null);
  const agencyWeights = Object.create(null);
  const ownWeights = new Map();
  let totalWeight = 0;
  for (const scan of scans) {
    if (!scan) continue;
    const weight = recencyWeight(scan.at, nowMs);
    totalWeight += weight;
    if (scan.category) {
      categoryWeights[scan.category] = (categoryWeights[scan.category] || 0) + weight;
    }
    if (scan.agency) {
      agencyWeights[scan.agency] = (agencyWeights[scan.agency] || 0) + weight;
    }
    const nameKey = normalizeSuggestionText(scan.name);
    if (nameKey) {
      ownWeights.set(nameKey, Math.max(ownWeights.get(nameKey) || 0, weight));
    }
  }

  const format = (spec) => (typeof formatReason === "function" ? formatReason(spec) : spec);

  return (Array.isArray(rows) ? rows : [])
    .map((row) => {
      let score = Math.log2((row.count || 0) + 1) + 0.5 * Math.log2((row.alerts || 0) + 1);
      let reason = null;

      const catShare = totalWeight && row.category ? (categoryWeights[row.category] || 0) / totalWeight : 0;
      if (catShare > 0) {
        score += catShare * 4.5;
        reason = {
          key: "community.reasonCategory",
          fallback: "Because you check {category}",
          vars: { category: row.category },
        };
      }
      const agencyShare = totalWeight && row.agency ? (agencyWeights[row.agency] || 0) / totalWeight : 0;
      if (agencyShare > 0) {
        score += agencyShare * 2.0;
        if (!reason) {
          reason = {
            key: "community.reasonAgency",
            fallback: "Because you check {agency}",
            vars: { agency: row.agency },
          };
        }
      }
      const share = row.record_id ? shares[row.record_id] : null;
      const shareCount = Number(share?.count || 0);
      if (share && (shareCount > 0 || share === true)) {
        score += Math.min(3, 0.75 + 0.75 * Math.log2(shareCount + 1));
        if (!reason) {
          reason = {
            key: "community.reasonShared",
            fallback: "You alerted others about this",
            vars: {},
          };
        }
      }
      const ownWeight = ownWeights.get(normalizeSuggestionText(row.product_name));
      if (ownWeight) {
        score += 3.5 * (0.5 + 0.5 * ownWeight);
        reason = {
          key: "community.reasonOwn",
          fallback: "You checked this",
          vars: {},
        };
      }
      return {
        ...row,
        _score: Math.round(score * 1000) / 1000,
        _reason: reason ? format(reason) : "",
      };
    })
    .sort((a, b) => {
      if (b._score !== a._score) return b._score - a._score;
      if ((b.count || 0) !== (a.count || 0)) return (b.count || 0) - (a.count || 0);
      return String(a.product_name || "").localeCompare(String(b.product_name || ""));
    });
}

function editDistance(a, b) {
  const left = [...a];
  const right = [...b];
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 0; i < left.length; i++) {
    const current = [i + 1];
    for (let j = 0; j < right.length; j++) {
      const cost = left[i] === right[j] ? 0 : 1;
      current.push(Math.min(previous[j + 1] + 1, current[j] + 1, previous[j] + cost));
    }
    previous = current;
  }
  return previous[right.length];
}

function scoreSuggestion(name, normalizedQuery) {
  if (!normalizedQuery) return 0;
  if (name === normalizedQuery) return 100;
  if (name.startsWith(normalizedQuery)) return 90;
  if (name.includes(normalizedQuery)) return 70;
  const tokens = normalizedQuery.split(" ").filter(Boolean);
  if (tokens.length && tokens.every((token) => name.includes(token))) return 60;
  if (normalizedQuery.length >= 4) {
    const words = name.split(" ").filter(Boolean);
    let best = Number.POSITIVE_INFINITY;
    for (const word of words) best = Math.min(best, editDistance(normalizedQuery, word));
    best = Math.min(best, editDistance(normalizedQuery, name));
    const max = normalizedQuery.length >= 7 ? 2 : 1;
    if (best <= max) return 50 - best * 5;
    if (tokens.length > 1) {
      let matched = 0;
      for (const token of tokens) {
        if (token.length < 4) {
          if (name.includes(token)) matched += 1;
          continue;
        }
        const tokenMax = token.length >= 7 ? 2 : 1;
        if (words.some((word) => editDistance(token, word) <= tokenMax) || name.includes(token)) {
          matched += 1;
        }
      }
      if (matched === tokens.length) return 40;
    }
  }
  return -1;
}

/**
 * Rank local (recent) and trending search suggestions. Prefix > substring >
 * token coverage > typo tolerance; ties keep source order.
 */
export function rankSearchSuggestions({ query = "", local = [], remote = [], limit = 6 } = {}) {
  const normalizedQuery = normalizeSuggestionText(query);
  const rank = (names, exclude) => {
    const seen = new Set(exclude || []);
    const scored = [];
    (Array.isArray(names) ? names : []).forEach((raw, index) => {
      const name = String(raw || "").trim();
      if (!name) return;
      const key = normalizeSuggestionText(name);
      if (!key || seen.has(key)) return;
      const score = scoreSuggestion(key, normalizedQuery);
      if (normalizedQuery && score < 0) return;
      seen.add(key);
      scored.push({ name, index, score });
    });
    scored.sort((a, b) => b.score - a.score || a.index - b.index);
    return scored.slice(0, limit).map((item) => item.name);
  };
  const localRanked = rank(local, []);
  const localKeys = new Set(localRanked.map((name) => normalizeSuggestionText(name)));
  const remoteRanked = rank(remote, localKeys);
  return { local: localRanked, remote: remoteRanked };
}

/**
 * Select assistant suggestion chips from the current on-device state.
 * Returns stable ids; the caller maps them to localized prompt text.
 */
export function selectAssistantPromptIds({ scans = [], trending = [], consent = false } = {}) {
  const list = Array.isArray(scans) ? scans : [];
  const ids = [];
  if (consent && list.length) {
    const last = list[0] || {};
    if (last.verdict === "RED") ids.push("official", "alertFamily");
    else if (last.verdict === "AMBER") ids.push("batch");
    else ids.push("last");
    if (list.some((scan) => scan && scan.category)) ids.push("category");
  }
  if (!list.length) ids.push("how");
  ids.push("noMatch");
  if (Array.isArray(trending) && trending.length) ids.push("trending");
  return [...new Set(ids)].slice(0, 3);
}
