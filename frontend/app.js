(() => {
  const $ = (id) => document.getElementById(id);
  const safeUrl = (value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  };
  const PAGE_SIZE = 25;
  let registryOffset = 0;
  let registryBusy = false;
  let searchTimer = null;
  let activeCategory = "";

  const setStatus = (id, message) => { $(id).textContent = message || ""; };

  async function loadAgencies() {
    try {
      const res = await fetch("/api/meta");
      if (!res.ok) return;
      const meta = await res.json();
      const select = $("agency");
      for (const src of meta.source_coverage || []) {
        const option = document.createElement("option");
        option.value = src.agency;
        option.textContent = src.agency;
        select.appendChild(option);
      }
    } catch {}
  }

  function recordRow(record) {
    const row = document.createElement("div");
    row.className = "row";
    const title = document.createElement("strong");
    title.textContent = record.product_name || "Unnamed product";
    row.appendChild(title);
    if (record.category) {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = record.category;
      row.appendChild(tag);
    }
    const sub = document.createElement("div");
    sub.className = "sub";
    sub.textContent = [record.agency, record.recall_date].filter(Boolean).join(" · ");
    row.appendChild(sub);
    const url = safeUrl(record.official_source_url || "");
    if (url) {
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Official notice";
      row.appendChild(link);
    }
    return row;
  }

  async function loadRegistry(append) {
    if (registryBusy) return;
    registryBusy = true;
    $("more").classList.add("hidden");
    setStatus("reg-status", append ? "" : "Loading recalls…");
    const params = new URLSearchParams();
    const q = $("q").value.trim();
    const agency = $("agency").value;
    if (q) params.set("q", q);
    if (agency) params.set("agency", agency);
    if (activeCategory) params.set("category", activeCategory);
    params.set("limit", String(PAGE_SIZE));
    if (append && registryOffset) params.set("offset", String(registryOffset));
    try {
      const res = await fetch(`/api/recalls?${params.toString()}`);
      if (!res.ok) throw new Error("Registry unavailable");
      const page = await res.json();
      if (!Array.isArray(page)) throw new Error("Invalid registry response");
      const rows = $("rows");
      if (!append) rows.replaceChildren();
      for (const record of page) rows.appendChild(recordRow(record));
      registryOffset = append ? registryOffset + page.length : page.length;
      $("more").classList.toggle("hidden", page.length < PAGE_SIZE);
      setStatus("reg-status", page.length ? "" : "No recalls match this search.");
    } catch {
      setStatus("reg-status", "The recall list could not be loaded. Check your connection and try again.");
    } finally {
      registryBusy = false;
    }
  }

  function showVerdict(data) {
    const box = $("verdict");
    box.className = `card verdict ${data.verdict || ""}`;
    box.classList.remove("hidden");
    const symbols = { RED: "✗", AMBER: "?", SLATE_GRAY: "✓" };
    $("v-symbol").textContent = symbols[data.verdict] || "?";
    $("v-title").textContent = data.verdict_label || "Result";
    $("v-summary").textContent = data.plain_language_summary || "";
    $("v-guardrail").textContent = data.guardrail_notice || "";

    const recordBox = $("v-record");
    recordBox.replaceChildren();
    const record = data.matched_record;
    if (record) {
      const line = document.createElement("p");
      const title = document.createElement("strong");
      title.textContent = record.product_name || "";
      line.appendChild(title);
      const details = [record.agency, record.recall_date, record.hazard_substance ? `Hazard: ${record.hazard_substance}` : "", record.registration_no ? `Reg. ${record.registration_no}` : "", record.batch_no ? `Batch ${record.batch_no}` : ""].filter(Boolean).join(" · ");
      if (details) {
        const sub = document.createElement("span");
        sub.className = "muted";
        sub.textContent = ` — ${details}`;
        line.appendChild(sub);
      }
      recordBox.appendChild(line);
      const url = safeUrl(record.official_source_url || "");
      if (url) {
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Read the official notice";
        recordBox.appendChild(link);
      }
    }
    $("v-manifest").textContent = data.manifest_id ? `Evidence manifest: ${data.manifest_id}` : "";
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  $("check-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      product_name: $("input-name").value.trim(),
      registration_no: $("input-reg").value.trim(),
      batch_no: $("input-batch").value.trim(),
      lang: "en",
    };
    if (!payload.product_name && !payload.registration_no && !payload.batch_no) {
      setStatus("check-status", "Enter a product name, registration number, or batch number first.");
      $("input-name").focus();
      return;
    }
    const button = $("check-btn");
    button.disabled = true;
    setStatus("check-status", "Checking recall records…");
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Match failed");
      const data = await res.json();
      setStatus("check-status", "");
      showVerdict(data);
    } catch {
      setStatus("check-status", "The recall registry is unavailable right now. Try again when connected.");
    } finally {
      button.disabled = false;
    }
  });

  $("photo").addEventListener("change", async () => {
    const file = $("photo").files?.[0];
    if (!file) return;
    setStatus("photo-status", "Reading the label…");
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("read failed"));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/label-fields", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_base64: dataUrl, mime_type: file.type || "image/png", lang: "en" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not read the label.");
      $("input-name").value = data.product_name || "";
      $("input-reg").value = data.registration_no || "";
      $("input-batch").value = data.batch_no || "";
      setStatus("photo-status", "Label read. Check the details, then press Check.");
    } catch (error) {
      setStatus("photo-status", error.message || "Could not read the label. Type the details instead.");
    }
  });

  document.querySelectorAll(".cat").forEach((tile) => {
    tile.addEventListener("click", () => {
      const category = tile.dataset.cat || "";
      activeCategory = activeCategory === category ? "" : category;
      document.querySelectorAll(".cat").forEach((t) => t.classList.toggle("active", t === tile && !!activeCategory));
      loadRegistry(false);
    });
  });
  $("top-filter")?.addEventListener("click", () => {
    $("agency").scrollIntoView({ behavior: "smooth", block: "center" });
    $("agency").focus();
  });
  $("q").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadRegistry(false), 300);
  });
  $("agency").addEventListener("change", () => loadRegistry(false));
  $("more").addEventListener("click", () => loadRegistry(true));

  loadAgencies();
  loadRegistry(false);
})();
