(() => {
  const ctx = window.RRappCtx;
  const { $, apiLang, copyText, fmt, icon, openSheet, prepareImage, safeHttps, showToast, t } = ctx;


function renderWarningResult(container, data, hadImage) {
  container.replaceChildren();
  const verdict = String(data.verdict || "UNVERIFIED").toUpperCase();
  const copy = {
    VERIFIED: { cls: "red", label: t("warning.verified", "Verified official recall"), symbol: "✗" },
    PARTIAL: { cls: "amber", label: t("warning.partial", "Possible match — check details"), symbol: "?" },
    UNVERIFIED: { cls: "neutral", label: t("warning.unverified", "No official match found") },
    NOT_A_RECALL_CLAIM: { cls: "neutral", label: t("warning.notClaim", "Not a recall claim") },
  }[verdict] || { cls: "neutral", label: t("warning.unverified", "No official match found") };

  const card = document.createElement("div");
  card.className = `verdict verdict--${copy.cls}`;
  const seal = document.createElement("div");
  seal.className = "verdict__seal";
  seal.setAttribute("aria-hidden", "true");
  if (copy.symbol) {
    seal.textContent = copy.symbol;
  } else {
    seal.classList.add("verdict__seal--icon");
    seal.appendChild(icon("/assets/icons.svg#i-unverified", "verdict__mark"));
  }
  const body = document.createElement("div");
  body.className = "verdict__body";
  const label = document.createElement("p");
  label.className = "verdict__label";
  label.textContent = copy.label;
  const title = document.createElement("h2");
  title.className = "verdict__title";
  title.textContent = data.title || "";
  const text = document.createElement("p");
  text.className = "verdict__text";
  text.textContent = data.explanation || "";
  body.append(label, title, text);

  const record = data.matched_record;
  const zh = ctx.prefs.lang === "zh";
  const fil = ctx.prefs.lang === "fil";
  if (record) {
    const recBox = document.createElement("div");
    recBox.className = "result__record";
    const recTitle = document.createElement("strong");
    recTitle.textContent = record.product_name || "";
    const details = [
      record.agency,
      record.recall_date,
      record.hazard_substance ? `${zh ? "危害" : fil ? "Panganib" : "Hazard"}: ${record.hazard_substance}` : "",
      record.registration_no ? `Reg. ${record.registration_no}` : "",
      record.batch_no ? `Batch ${record.batch_no}` : "",
    ].filter(Boolean);
    const line = document.createElement("div");
    line.textContent = details.join(" · ");
    recBox.append(recTitle, line);
    body.appendChild(recBox);
  }
  card.append(seal, body);
  container.appendChild(card);

  const noticeUrl = safeHttps(record?.official_source_url || "");
  if (noticeUrl) {
    const actions = document.createElement("div");
    actions.className = "result__actions";
    const link = document.createElement("a");
    link.className = "btn btn--secondary";
    link.href = noticeUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.append(document.createTextNode(t("passport.official", "Official notice")), icon("/assets/icons.svg#i-external"));
    actions.appendChild(link);
    container.appendChild(actions);
  }

  if (hadImage && data.extracted_text) {
    const block = document.createElement("div");
    block.className = "warning-block";
    const heading = document.createElement("h3");
    heading.textContent = t("warning.extracted", "Extracted message");
    const paragraph = document.createElement("p");
    paragraph.textContent = data.extracted_text;
    block.append(heading, paragraph);
    container.appendChild(block);
  }

  if (data.share_correction) {
    const block = document.createElement("div");
    block.className = "warning-block";
    const heading = document.createElement("h3");
    heading.textContent = t("warning.correction", "Correction to share");
    const paragraph = document.createElement("p");
    paragraph.textContent = data.share_correction;
    const actions = document.createElement("div");
    actions.className = "result__actions";
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn btn--secondary";
    copyBtn.append(icon("/assets/icons.svg#i-copy"), document.createTextNode(t("warning.copy", "Copy correction")));
    copyBtn.addEventListener("click", async () => {
      const ok = await copyText(data.share_correction);
      showToast(ok ? t("share.copied", "Copied the alert and link") : t("share.copyFailed", "Could not copy."));
    });
    actions.appendChild(copyBtn);
    if (navigator.share) {
      const shareBtn = document.createElement("button");
      shareBtn.type = "button";
      shareBtn.className = "btn btn--secondary";
      shareBtn.append(icon("/assets/icons.svg#i-share"), document.createTextNode(t("warning.share", "Share correction")));
      shareBtn.addEventListener("click", async () => {
        try {
          await navigator.share({ title: "RecallRadar", text: data.share_correction });
        } catch (error) {
          if (error?.name !== "AbortError") showToast(t("share.copyFailed", "Could not copy."));
        }
      });
      actions.appendChild(shareBtn);
    }
    block.append(heading, paragraph, actions);
    container.appendChild(block);
  }

  const provenance = document.createElement("p");
  provenance.className = "ai-provenance";
  const rawSource = String(data.source || "");
  const sourceText = rawSource.startsWith("groq:")
    ? fmt(t("warning.aiSource", "AI-assisted check · {source}"), { source: rawSource })
    : t("warning.fallbackSource", "Deterministic check (AI unavailable)");
  const confidence = Number(data.confidence);
  const confidenceText = Number.isFinite(confidence) && confidence > 0
    ? fmt(t("warning.confidence", "Confidence {n}%"), { n: Math.round(confidence * 100) })
    : "";
  provenance.textContent = [
    sourceText,
    confidenceText,
    t("warning.review", "Official lists decide. Check the official notice before acting."),
  ].filter(Boolean).join(" · ");
  container.appendChild(provenance);
}

function buildWarningCheck(body) {
  const intro = document.createElement("p");
  intro.className = "settings-note";
  intro.textContent = t(
    "warning.intro",
    "Paste a message or upload a screenshot. AI extracts the claim; official recall lists decide the verdict."
  );
  body.appendChild(intro);

  const field = document.createElement("div");
  field.className = "field";
  const label = document.createElement("label");
  label.className = "field__label";
  label.htmlFor = "warning-text";
  label.textContent = t("warning.messageLabel", "Forwarded message");
  const textarea = document.createElement("textarea");
  textarea.id = "warning-text";
  textarea.className = "warning-textarea";
  textarea.rows = 4;
  textarea.placeholder = t("warning.messagePlaceholder", "Paste the warning message here");
  field.append(label, textarea);
  body.appendChild(field);

  const uploadRow = document.createElement("div");
  uploadRow.className = "warning-upload";
  const uploadLabel = document.createElement("label");
  uploadLabel.className = "btn btn--secondary";
  uploadLabel.htmlFor = "warning-image";
  uploadLabel.append(icon("/assets/icons.svg#i-image"), document.createTextNode(t("warning.upload", "Upload screenshot")));
  const fileInput = document.createElement("input");
  fileInput.id = "warning-image";
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.hidden = true;
  let imageDataUrl = "";
  let imageMime = "image/jpeg";
  const fileNote = document.createElement("span");
  fileNote.className = "settings-note";
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("read failed"));
      reader.readAsDataURL(file);
    }).catch(() => null);
    if (dataUrl) {
      const prepared = await prepareImage(String(dataUrl), file.type || "image/jpeg");
      imageDataUrl = prepared.dataUrl;
      imageMime = prepared.mimeType;
      fileNote.textContent = t("warning.screenshotSelected", "Screenshot selected");
    }
  });
  uploadRow.append(uploadLabel, fileInput, fileNote);
  body.appendChild(uploadRow);

  if (ctx.prefs.demo) {
    const sampleRow = document.createElement("div");
    sampleRow.className = "warning-upload";
    const sample = document.createElement("button");
    sample.type = "button";
    sample.className = "btn btn--quiet";
    sample.textContent = t("warning.sample", "Use a sample warning");
    sample.addEventListener("click", () => {
      textarea.value = "Forwarded: Malaysia NPRA recalled La Bliss Skin Brightening Cream because it contains Tretinoin. Stop using it right now!";
      textarea.focus();
    });
    sampleRow.appendChild(sample);
    body.appendChild(sampleRow);
  }

  const submit = document.createElement("button");
  submit.type = "button";
  submit.className = "btn btn--primary btn--block";
  submit.textContent = t("warning.check", "Check message");
  const status = document.createElement("p");
  status.className = "status-msg";
  status.setAttribute("role", "status");
  const result = document.createElement("div");
  result.id = "warning-result";
  result.className = "warning-result";
  result.hidden = true;
  body.append(submit, status, result);

  submit.addEventListener("click", async () => {
    const message = textarea.value.trim();
    if (!message && !imageDataUrl) {
      status.classList.add("is-error");
      status.textContent = t("warning.needInput", "Paste a message or upload a screenshot first.");
      return;
    }
    const hadImage = Boolean(imageDataUrl);
    status.classList.remove("is-error");
    status.textContent = t("warning.checking", "Checking message…");
    result.hidden = true;
    result.replaceChildren();
    submit.disabled = true;
    try {
      const res = await fetch("/api/verify-claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: message || null,
          image_base64: imageDataUrl || null,
          mime_type: hadImage ? imageMime : null,
          lang: apiLang(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("warning.unavailable", "Could not check the message. Try again."));
      status.textContent = "";
      renderWarningResult(result, data, hadImage);
      result.hidden = false;
    } catch (error) {
      status.classList.add("is-error");
      status.textContent = error?.message || t("warning.unavailable", "Could not check the message. Try again.");
    } finally {
      submit.disabled = false;
    }
  });
}


  window.RRappModules = window.RRappModules || {};
  window.RRappModules.warning = { openWarning: (returnEl) => openSheet(t("warning.title", "Check a forwarded warning"), buildWarningCheck, returnEl) };
})();
