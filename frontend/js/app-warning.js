(() => {
  const ctx = window.RRappCtx;
  const { $, apiLang, copyText, fmt, icon, openSheet, prepareImage, safeHttps, showToast, t } = ctx;

function ocrFailureNotice(status, retryAfter) {
  if (!status || status === "not_provided" || status === "succeeded") return "";
  if (status === "busy") {
    return retryAfter
      ? fmt(t("warning.ocrBusyWait", "The screenshot reader was busy (about {n}s). Only the pasted text was checked."), { n: retryAfter })
      : t("warning.ocrBusy", "The screenshot reader was busy. Only the pasted text was checked.");
  }
  if (status === "unreadable") {
    return t("warning.ocrUnreadable", "The screenshot could not be read. Only the pasted text was checked.");
  }
  return t("warning.ocrUnavailable", "Screenshot reading was unavailable. Only the pasted text was checked.");
}

function renderWarningResult(container, data, hadImage) {
  container.replaceChildren();
  const verdict = String(data.verdict || "UNVERIFIED").toUpperCase();
  const copy = {
    VERIFIED: { cls: "red", label: t("warning.verified", "Verified official recall"), symbol: "✗" },
    PARTIAL: { cls: "amber", label: t("warning.partial", "Official recall found — check details"), symbol: "?" },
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
  if (record) {
    const recBox = document.createElement("div");
    recBox.className = "result__record";
    const recTitle = document.createElement("strong");
    recTitle.textContent = record.product_name || "";
    const details = [
      record.agency,
      record.recall_date,
      record.hazard_substance ? `${t("result.hazard", "Hazard")}: ${record.hazard_substance}` : "",
      record.registration_no ? `${t("result.reg", "Reg.")} ${record.registration_no}` : "",
      record.batch_no ? `${t("result.batch", "Batch")} ${record.batch_no}` : "",
    ].filter(Boolean);
    const line = document.createElement("div");
    line.textContent = details.join(" · ");
    recBox.append(recTitle, line);
    body.appendChild(recBox);
  }
  card.append(seal, body);
  container.appendChild(card);

  const ocrStatus = String(data.ocr_status || (hadImage ? "" : "not_provided"));
  const ocrNoticeText = hadImage ? ocrFailureNotice(ocrStatus, data.ocr_retry_after) : "";
  if (ocrNoticeText) {
    const note = document.createElement("p");
    note.className = "warning-ocr-note";
    note.setAttribute("role", "status");
    note.textContent = ocrNoticeText;
    container.appendChild(note);
  }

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
    heading.textContent = ocrNoticeText
      ? t("warning.checkedText", "Checked text (screenshot not read)")
      : t("warning.extracted", "Extracted message");
    const paragraph = document.createElement("p");
    paragraph.textContent = data.extracted_text;
    block.append(heading, paragraph);
    container.appendChild(block);
  }

  if (data.manifest_id || record?.id || (Array.isArray(data.evidence_record_ids) && data.evidence_record_ids.length)) {
    const meta = document.createElement("p");
    meta.className = "result__meta";
    const evidenceId = record?.id || (Array.isArray(data.evidence_record_ids) ? data.evidence_record_ids[0] : "");
    meta.textContent = [
      data.manifest_id ? `${t("result.manifest", "Evidence manifest")}: ${data.manifest_id}` : "",
      evidenceId ? `${t("warning.evidenceRecord", "Evidence record")}: ${evidenceId}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    container.appendChild(meta);
    if (record) {
      const passportLink = document.createElement("a");
      passportLink.className = "result__passport";
      passportLink.target = "_blank";
      passportLink.rel = "noopener noreferrer";
      passportLink.hidden = true;
      container.appendChild(passportLink);
      ctx
        .fetchWithTimeout(
          "/api/passports",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              product_name: record.product_name || "",
              registration_no: record.registration_no || "",
              batch_no: record.batch_no || "",
              lang: "en",
            }),
          },
          15000
        )
        .then((res) => (res.ok ? res.json() : null))
        .then((passport) => {
          if (!passport?.code || !passportLink.isConnected) return;
          passportLink.href = `/p/${encodeURIComponent(passport.code)}`;
          passportLink.textContent = t("passport.view", "View evidence passport");
          passportLink.hidden = false;
        })
        .catch(() => {});
    }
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
          await navigator.share({
            title: t("warning.shareTitle", "RecallRadar correction"),
            text: data.share_correction,
          });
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
  const isGroq = rawSource.startsWith("groq:");
  let sourceText;
  if (isGroq) sourceText = t("warning.aiSourceFriendly", "AI-assisted check");
  else if (rawSource === "deterministic-guard") sourceText = t("warning.guardSource", "Rule-based safety check (AI wording rejected for safety)");
  else sourceText = t("warning.fallbackSource", "Rule-based check (AI unavailable)");
  const confidence = Number(data.confidence);
  const confidenceText =
    isGroq && Number.isFinite(confidence) && confidence > 0
      ? fmt(t("warning.confidence", "Confidence {n}%"), { n: Math.round(confidence * 100) })
      : "";
  provenance.textContent = [
    sourceText,
    confidenceText,
    t("warning.review", "Official lists decide. Check the official notice before acting."),
  ]
    .filter(Boolean)
    .join(" · ");
  container.appendChild(provenance);
}

function warningErrorMessage(data, retryHeader) {
  if (!data) return "";
  if (data.code === "ocr_busy") {
    const wait = Number(data.retry_after) || Number(retryHeader) || 0;
    return wait
      ? fmt(t("warning.ocrBusyWaitRetry", "The screenshot reader is busy. Try again in {n} seconds, or paste the message text instead."), { n: wait })
      : t("warning.ocrBusyRetry", "The screenshot reader is busy. Try again shortly, or paste the message text instead.");
  }
  if (data.code === "ocr_unreadable") {
    return t("warning.ocrUnreadableInput", "We couldn't read that screenshot. Try a clearer image, or paste the message text instead.");
  }
  if (data.code === "ocr_unavailable" || data.code === "ocr_unconfigured") {
    return t("warning.ocrUnavailableInput", "Screenshot reading is unavailable right now. Paste the message text instead.");
  }
  if (data.code === "message_too_long") {
    return t("warning.tooLong", "This message is longer than 8,000 characters. Paste only the warning you want checked.");
  }
  if (["invalid_image", "unsupported_image_type", "image_type_mismatch", "image_too_large", "payload_too_large"].includes(data.code)) {
    return t("warning.invalidImage", "That screenshot could not be used. Choose a JPG, PNG or WebP image, or paste the message text.");
  }
  return typeof data.error === "string" && data.error ? data.error : "";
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
  const uploadBtn = document.createElement("button");
  uploadBtn.type = "button";
  uploadBtn.className = "btn btn--secondary";
  uploadBtn.id = "warning-upload-btn";
  uploadBtn.append(icon("/assets/icons.svg#i-image"), document.createTextNode(t("warning.upload", "Upload screenshot")));
  const fileInput = document.createElement("input");
  fileInput.id = "warning-image";
  fileInput.type = "file";
  fileInput.accept = "image/jpeg,image/png,image/webp,image/*";
  fileInput.hidden = true;
  let imageDataUrl = "";
  let imageMime = "image/jpeg";
  const fileNote = document.createElement("span");
  fileNote.className = "settings-note";
  fileNote.hidden = true;
  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "btn btn--quiet";
  removeBtn.textContent = t("warning.removeScreenshot", "Remove screenshot");
  removeBtn.hidden = true;
  uploadBtn.addEventListener("click", () => {
    fileInput.value = "";
    fileInput.click();
  });
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) {
      showToast(t("warning.invalidImage", "That screenshot could not be used. Choose a JPG, PNG or WebP image, or paste the message text."));
      return;
    }
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
    if (!dataUrl) {
      showToast(t("warning.invalidImage", "That screenshot could not be used. Choose a JPG, PNG or WebP image, or paste the message text."));
      return;
    }
    const prepared = await prepareImage(String(dataUrl), file.type || "image/jpeg");
    imageDataUrl = prepared.dataUrl;
    imageMime = prepared.mimeType;
    fileNote.textContent = t("warning.screenshotSelected", "Screenshot selected");
    fileNote.hidden = false;
    removeBtn.hidden = false;
  });
  removeBtn.addEventListener("click", () => {
    imageDataUrl = "";
    imageMime = "image/jpeg";
    fileInput.value = "";
    fileNote.textContent = "";
    fileNote.hidden = true;
    removeBtn.hidden = true;
    uploadBtn.focus();
  });
  uploadRow.append(uploadBtn, fileInput, fileNote, removeBtn);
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
  status.setAttribute("aria-live", "polite");
  const result = document.createElement("div");
  result.id = "warning-result";
  result.className = "warning-result";
  result.setAttribute("aria-live", "polite");
  result.hidden = true;
  body.append(submit, status, result);

  submit.addEventListener("click", async () => {
    const message = textarea.value.trim();
    if (!message && !imageDataUrl) {
      status.classList.add("is-error");
      status.textContent = t("warning.needInput", "Paste a message or upload a screenshot first.");
      textarea.focus();
      return;
    }
    if (message.length > 8000) {
      status.classList.add("is-error");
      status.textContent = t("warning.tooLong", "This message is longer than 8,000 characters. Paste only the warning you want checked.");
      textarea.focus();
      return;
    }
    const hadImage = Boolean(imageDataUrl);
    status.classList.remove("is-error");
    status.textContent = t("warning.checking", "Checking message…");
    result.hidden = true;
    result.replaceChildren();
    submit.disabled = true;
    let active = true;
    const progressTimer = setTimeout(() => {
      if (active && hadImage) status.textContent = t("warning.checkingImage", "Reading the screenshot and checking the official lists…");
    }, 2200);
    const slowTimer = setTimeout(() => {
      if (active) status.textContent = t("warning.checkingStill", "Still checking — this can take a few seconds. You can wait or try again.");
    }, 8000);
    try {
      const res = await ctx.fetchWithTimeout(
        "/api/verify-claim",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: message || null,
            image_base64: imageDataUrl || null,
            mime_type: hadImage ? imageMime : null,
            lang: apiLang(),
          }),
        },
        45000
      );
      active = false;
      clearTimeout(progressTimer);
      clearTimeout(slowTimer);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const error = new Error("verify");
        error.data = data;
        error.status = res.status;
        error.retryAfter = res.headers.get("Retry-After");
        throw error;
      }
      status.textContent = "";
      status.classList.remove("is-error");
      renderWarningResult(result, data, hadImage);
      result.hidden = false;
      result.scrollIntoView({ block: "nearest", behavior: "auto" });
    } catch (error) {
      active = false;
      clearTimeout(progressTimer);
      clearTimeout(slowTimer);
      status.classList.add("is-error");
      if (error?.code === "timeout") {
        status.textContent = t("warning.timeout", "Checking took too long. Try again, or paste a shorter message.");
      } else if (error?.status === 429 && !error?.data?.code) {
        status.textContent = fmt(t("status.rateLimited", "Too many checks. Please wait {n} seconds and try again."), {
          n: error.retryAfter || 5,
        });
      } else if (error?.data) {
        status.textContent =
          warningErrorMessage(error.data, error.retryAfter) ||
          t("warning.unavailable", "Could not check the message. Try again.");
      } else if (navigator.onLine === false) {
        status.textContent = t("offline.warning", "You're offline. Reconnect to check a forwarded message.");
      } else {
        status.textContent = t("warning.unavailable", "Could not check the message. Try again.");
      }
    } finally {
      submit.disabled = false;
    }
  });
}

  window.RRappModules = window.RRappModules || {};
  window.RRappModules.warning = {
    openWarning: (returnEl) =>
      openSheet(t("warning.title", "Check a forwarded warning"), buildWarningCheck, returnEl, "warning"),
  };
})();
