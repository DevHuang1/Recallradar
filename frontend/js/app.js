(() => {
  const $ = (id) => document.getElementById(id);

  const views = {
    scan: $("view-scan"),
    community: $("view-community"),
    profile: $("view-profile"),
  };
  const navItems = [...document.querySelectorAll(".app-nav__item")];

  /* ---------- Routing ---------- */

  function route() {
    const requested = location.hash.replace("#", "") || "scan";
    const active = views[requested] ? requested : "scan";
    for (const [name, view] of Object.entries(views)) view.hidden = name !== active;
    for (const item of navItems) {
      if (item.dataset.tab === active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    }
    if (active !== "scan") stopCamera();
  }

  addEventListener("hashchange", route);

  /* ---------- Freshness + app meta ---------- */

  async function loadMeta() {
    try {
      const res = await fetch("/api/meta");
      if (!res.ok) return;
      const meta = await res.json();
      const badge = document.querySelector("[data-meta-freshness]");
      if (badge) {
        const now = Math.floor(Date.now() / 1000);
        const age = Math.max(0, now - (meta.last_synced_unix || now));
        const state = meta.data_mode === "demo" ? "demo" : age < 86400 ? "fresh" : age < 604800 ? "aging" : "stale";
        const when = !meta.last_synced_unix ? "unknown" : age < 60 ? "just now" : age < 3600 ? `${Math.floor(age / 60)}m ago` : age < 86400 ? `${Math.floor(age / 3600)}h ago` : `${Math.floor(age / 86400)}d ago`;
        badge.classList.remove("freshness-fresh", "freshness-aging", "freshness-stale", "freshness-demo", "freshness-unknown", "freshness-unavailable");
        badge.classList.add(`freshness-${state}`);
        badge.textContent = `${meta.data_mode === "demo" ? "Demo data" : "Official data"} · ${state} · ${meta.record_count} records · ${when}`;
      }
      const appMeta = $("app-meta");
      if (appMeta) {
        appMeta.textContent = `${meta.record_count.toLocaleString()} official records from ${meta.agencies?.length || 0} agencies. English (Singapore).`;
      }
    } catch {
      /* Header keeps its neutral default. */
    }
  }

  /* ---------- Saved scans ---------- */

  const SCANS_KEY = "recallradar_scans_v1";
  let scans = [];

  function loadScans() {
    try {
      const raw = JSON.parse(localStorage.getItem(SCANS_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function persistScans() {
    try {
      localStorage.setItem(SCANS_KEY, JSON.stringify(scans.slice(0, 30)));
    } catch {
      /* Storage can be unavailable in private mode. */
    }
    renderScans();
  }

  function addScan(entry) {
    const key = `${entry.name}|${entry.verdict}`;
    scans = scans.filter((scan) => scan.key !== key);
    scans.unshift({ ...entry, key, at: Date.now() });
    persistScans();
  }

  function markFor(verdict) {
    const mark = document.createElement("span");
    if (verdict === "RED") {
      mark.className = "saved__mark saved__mark--red";
      mark.textContent = "✗";
    } else if (verdict === "AMBER") {
      mark.className = "saved__mark saved__mark--amber";
      mark.textContent = "?";
    } else {
      mark.className = "saved__mark";
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "icon");
      svg.setAttribute("aria-hidden", "true");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", "/assets/icons.svg#i-unverified");
      svg.appendChild(use);
      mark.appendChild(svg);
    }
    return mark;
  }

  function renderScans() {
    const list = $("saved-list");
    const empty = $("saved-empty");
    if (!list) return;
    list.replaceChildren();
    if (!scans.length) {
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;
    for (const scan of scans) {
      const row = document.createElement("div");
      row.className = "saved__row";
      row.appendChild(markFor(scan.verdict));

      const body = document.createElement("div");
      body.className = "saved__body";
      const name = document.createElement("div");
      name.className = "saved__name";
      name.textContent = scan.name;
      const meta = document.createElement("div");
      meta.className = "saved__meta";
      meta.textContent = [scan.agency, scan.date].filter(Boolean).join(" · ") || "Checked on this device";
      body.append(name, meta);
      row.appendChild(body);

      const time = document.createElement("span");
      time.className = "saved__meta";
      time.textContent = new Date(scan.at).toLocaleDateString();
      row.appendChild(time);

      list.appendChild(row);
    }
  }

  /* ---------- Camera ---------- */

  const viewfinder = $("viewfinder");
  const video = $("vf-video");
  const camBtn = $("cam-btn");
  const camBtnLabel = $("cam-btn-label");
  let stream = null;
  let live = false;

  function stopCamera() {
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
    if (video) {
      video.srcObject = null;
      video.hidden = true;
    }
    viewfinder?.classList.remove("is-live");
    live = false;
    if (camBtnLabel) camBtnLabel.textContent = "Start camera";
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("Camera is not available in this browser. Choose a photo or type the name instead.", true);
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      video.hidden = false;
      viewfinder.classList.add("is-live");
      if (camBtnLabel) camBtnLabel.textContent = "Take photo";
      live = true;
      setStatus("Keep the product name and batch inside the frame.");
    } catch {
      stopCamera();
      setStatus("Camera permission was not given. Choose a photo or type the name instead.", true);
    }
  }

  function captureFrame() {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return null;
    const scale = Math.min(1, 1280 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  }

  camBtn?.addEventListener("click", () => {
    if (!live) {
      startCamera();
      return;
    }
    const frame = captureFrame();
    stopCamera();
    if (frame) handleImage(frame, "image/jpeg");
  });

  $("photo")?.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("read failed"));
      reader.readAsDataURL(file);
    }).catch(() => null);
    if (dataUrl) handleImage(dataUrl, file.type || "image/jpeg");
  });

  /* ---------- Status + form ---------- */

  const statusEl = $("scan-status");
  const form = $("check-form");
  const typeToggle = $("type-toggle");

  function setStatus(message, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = message || "";
    statusEl.classList.toggle("is-error", Boolean(isError));
  }

  function showForm(show) {
    if (!form || !typeToggle) return;
    form.hidden = !show;
    typeToggle.textContent = show ? "Hide the fields" : "Type the name instead";
  }

  typeToggle?.addEventListener("click", () => {
    showForm(form.hidden);
    if (!form.hidden) $("input-name")?.focus();
  });

  /* ---------- Reading + matching ---------- */

  const safeHttps = (value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  };

  async function handleImage(dataUrl, mimeType) {
    setStatus("Reading the label…");
    try {
      const res = await fetch("/api/label-fields", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_base64: dataUrl, mime_type: mimeType, lang: "en" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not read the label.");

      $("input-name").value = data.product_name || "";
      $("input-reg").value = data.registration_no || "";
      $("input-batch").value = data.batch_no || "";

      const hasAny = data.product_name || data.registration_no || data.batch_no;
      if (!hasAny) {
        showForm(true);
        setStatus("Could not read the label. Type the details instead.", true);
        return;
      }
      setStatus("Label read. Checking official lists…");
      await runMatch({
        product_name: data.product_name || "",
        registration_no: data.registration_no || "",
        batch_no: data.batch_no || "",
      });
    } catch (error) {
      showForm(true);
      setStatus(error.message || "Could not read the label. Type the details instead.", true);
    }
  }

  function renderResult(data, payload) {
    const verdict = data.verdict || "SLATE_GRAY";
    const copy = {
      RED: { cls: "red", label: "Official notice", title: "On the official list", symbol: "✗" },
      AMBER: { cls: "amber", label: "Check the pack", title: "Possible match", symbol: "?" },
      SLATE_GRAY: { cls: "neutral", label: "Not on synced lists", title: "No match found" },
    }[verdict] || { cls: "neutral", label: "Not on synced lists", title: "No match found" };

    const card = $("verdict-card");
    card.className = `verdict verdict--${copy.cls}`;

    const seal = $("v-seal");
    seal.className = "verdict__seal";
    seal.replaceChildren();
    if (verdict === "SLATE_GRAY") {
      seal.classList.add("verdict__seal--icon");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "verdict__mark");
      svg.setAttribute("aria-hidden", "true");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", "/assets/icons.svg#i-unverified");
      svg.appendChild(use);
      seal.appendChild(svg);
    } else {
      seal.textContent = copy.symbol;
    }

    $("v-label").textContent = copy.label;
    $("v-title").textContent = copy.title;
    $("v-text").textContent = data.plain_language_summary || data.guardrail_notice || "";

    const record = $("v-record");
    const matched = data.matched_record;
    record.replaceChildren();
    if (matched) {
      const title = document.createElement("strong");
      title.textContent = matched.product_name || "";
      const details = [
        matched.agency,
        matched.recall_date,
        matched.hazard_substance ? `Hazard: ${matched.hazard_substance}` : "",
        matched.registration_no ? `Reg. ${matched.registration_no}` : "",
        matched.batch_no ? `Batch ${matched.batch_no}` : "",
      ].filter(Boolean);
      const line = document.createElement("div");
      line.textContent = details.join(" · ");
      record.append(title, line);
      record.hidden = false;
    } else {
      record.hidden = true;
    }

    const notice = $("v-notice");
    const url = safeHttps(matched?.official_source_url || "");
    if (url) {
      notice.href = url;
      notice.hidden = false;
    } else {
      notice.hidden = true;
      notice.removeAttribute("href");
    }

    $("v-meta").textContent = data.manifest_id ? `Evidence manifest: ${data.manifest_id}` : "";

    const result = $("result");
    result.hidden = false;
    result.scrollIntoView({ behavior: "smooth", block: "nearest" });

    addScan({
      name: matched?.product_name || payload.product_name || "Unnamed product",
      verdict,
      agency: matched?.agency || "",
      date: matched?.recall_date || "",
      url,
    });
  }

  async function runMatch(payload) {
    setStatus("Checking official lists…");
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, lang: "en" }),
      });
      if (!res.ok) throw new Error("Match failed");
      const data = await res.json();
      setStatus("");
      renderResult(data, payload);
    } catch {
      setStatus("The recall list is unavailable right now. Try again when connected.", true);
    }
  }

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const payload = {
      product_name: $("input-name").value.trim(),
      registration_no: $("input-reg").value.trim(),
      batch_no: $("input-batch").value.trim(),
    };
    if (!payload.product_name && !payload.registration_no && !payload.batch_no) {
      setStatus("Enter a product name, registration number, or batch first.", true);
      $("input-name").focus();
      return;
    }
    runMatch(payload);
  });

  $("v-again")?.addEventListener("click", () => {
    $("result").hidden = true;
    showForm(false);
    setStatus("");
    for (const id of ["input-name", "input-reg", "input-batch"]) $(id).value = "";
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  /* ---------- Data controls ---------- */

  let clearArmed = false;
  let clearTimer = null;
  $("clear-data")?.addEventListener("click", (event) => {
    const button = event.currentTarget;
    if (!clearArmed) {
      clearArmed = true;
      button.textContent = "Tap again to clear";
      clearTimer = setTimeout(() => {
        clearArmed = false;
        button.textContent = "Clear all my data";
      }, 4000);
      return;
    }
    clearTimeout(clearTimer);
    clearArmed = false;
    button.textContent = "Clear all my data";
    scans = [];
    try {
      localStorage.removeItem(SCANS_KEY);
    } catch {}
    renderScans();
    setStatus("Your saved scans were removed from this device.");
  });

  /* ---------- Boot ---------- */

  scans = loadScans();
  renderScans();
  route();
  loadMeta();

  addEventListener("pagehide", stopCamera);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopCamera();
  });
})();
