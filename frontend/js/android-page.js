(() => {
  const $ = (sel) => document.querySelector(sel);
  const APK_URL = "/downloads/recallradar-latest.apk";
  const RATING_KEY = "rr-android-rating";

  const state = {
    version: "0.3.3",
    sizeBytes: 12669719,
    downloads: null,
  };

  const mb = () => (state.sizeBytes / (1024 * 1024)).toFixed(1);

  function fmtDownloads(n) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "—";
    return n.toLocaleString("en-US");
  }

  function paint() {
    const sizeText = `${mb()} MB`;
    const sizeEl = $("#apk-size");
    if (sizeEl) sizeEl.textContent = sizeText;
    const verEl = $("#apk-version");
    if (verEl) verEl.textContent = `v${state.version}`;
    const dlEl = $("#apk-downloads");
    if (dlEl) dlEl.textContent = fmtDownloads(state.downloads);
    const statSize = $("#stat-size");
    if (statSize) statSize.textContent = sizeText;
    const statVer = $("#stat-version");
    if (statVer) statVer.textContent = `v${state.version}`;
    const metaEl = $("#apk-meta");
    if (metaEl) metaEl.textContent = `Version ${state.version} · ${sizeText} · Android 8.0+`;
    const dlgMeta = $("#dl-meta");
    if (dlgMeta) dlgMeta.textContent = `RecallRadar v${state.version} · ${sizeText} · Free`;
    const dlgBtn = $("#dl-confirm");
    if (dlgBtn) dlgBtn.textContent = `Download APK (${sizeText})`;
  }

  async function loadStats() {
    try {
      const res = await fetch("/api/android/stats", { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error("bad status");
      const data = await res.json();
      if (typeof data.size_bytes === "number" && data.size_bytes > 0) state.sizeBytes = data.size_bytes;
      if (typeof data.version === "string" && data.version) state.version = data.version;
      if (typeof data.downloads === "number") state.downloads = data.downloads;
      paint();
    } catch {
      paint();
    }
  }

  /* Confirmation dialog before downloading */
  const dialog = $("#download-dialog");
  const openBtn = $("#android-download");
  const toast = $("#dl-toast");
  let toastTimer = null;

  function showToast(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-on"), 4200);
  }

  function openDialog() {
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }
  function closeDialog() {
    if (!dialog) return;
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  openBtn?.addEventListener("click", openDialog);
  dialog?.addEventListener("click", (event) => {
    if (event.target === dialog) closeDialog();
  });
  dialog?.querySelectorAll("[data-dl-close]").forEach((btn) => btn.addEventListener("click", closeDialog));

  $("#dl-confirm")?.addEventListener("click", () => {
    closeDialog();
    const a = document.createElement("a");
    a.href = APK_URL;
    a.download = "recallradar-latest.apk";
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast(`Downloading RecallRadar v${state.version} (${mb()} MB)…`);
    setTimeout(loadStats, 2500);
  });

  /* Screenshot carousel */
  const track = $("#shots-track");
  const dots = [...document.querySelectorAll(".shots-dot")];
  const shots = [...document.querySelectorAll(".shot")];

  function activeIndex() {
    if (!track || !shots.length) return 0;
    const mid = track.scrollLeft + track.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    shots.forEach((shot, i) => {
      const center = shot.offsetLeft + shot.offsetWidth / 2;
      const dist = Math.abs(center - mid);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    return best;
  }

  function paintDots() {
    const idx = activeIndex();
    dots.forEach((dot, i) => {
      dot.classList.toggle("is-active", i === idx);
      dot.setAttribute("aria-current", i === idx ? "true" : "false");
    });
  }

  function goTo(index) {
    if (!track || !shots.length) return;
    const clamped = Math.max(0, Math.min(shots.length - 1, index));
    const shot = shots[clamped];
    track.scrollTo({ left: shot.offsetLeft - (track.clientWidth - shot.offsetWidth) / 2, behavior: "smooth" });
  }

  $("#shots-prev")?.addEventListener("click", () => goTo(activeIndex() - 1));
  $("#shots-next")?.addEventListener("click", () => goTo(activeIndex() + 1));
  dots.forEach((dot, i) => dot.addEventListener("click", () => goTo(i)));
  track?.addEventListener("scroll", () => {
    clearTimeout(track._t);
    track._t = setTimeout(paintDots, 60);
  }, { passive: true });
  paintDots();

  /* Star rating (stored only on this device) */
  const stars = [...document.querySelectorAll(".star")];
  const rateStatus = $("#rate-status");

  function paintRating(value) {
    const statRating = $("#stat-rating");
    if (statRating) statRating.textContent = value ? `${value}/5 ★` : "—";
    stars.forEach((star, i) => {
      const on = i < value;
      star.classList.toggle("is-on", on);
      star.setAttribute("aria-checked", i + 1 === value ? "true" : "false");
      star.textContent = on ? "★" : "☆";
    });
    if (rateStatus) {
      rateStatus.textContent = value
        ? `Your rating: ${value} out of 5 — saved on this device.`
        : "No rating yet. Tap a star — saved on this device only.";
    }
  }

  let savedRating = 0;
  try {
    const n = Number(localStorage.getItem(RATING_KEY));
    if (Number.isInteger(n) && n >= 1 && n <= 5) savedRating = n;
  } catch {}
  paintRating(savedRating);

  stars.forEach((star, i) => {
    star.addEventListener("click", () => {
      savedRating = i + 1;
      try { localStorage.setItem(RATING_KEY, String(savedRating)); } catch {}
      paintRating(savedRating);
    });
  });

  paint();
  loadStats();
})();
