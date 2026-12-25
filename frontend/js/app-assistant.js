(() => {
  const ctx = window.RRappCtx;
  const { $, CATEGORY_LABELS, appendChat, attachVoice, categoryLabel, clearChat, closeSheet, consentChat, consentCounts, fmt, icon, maybeAutoAreaHelp, noteMemory, openSheet, renderCatTiles, renderChips, savePrefs, showToast, t, topValue, views } = ctx;

let suggestModel = null;
import("/suggest-model.mjs").then((model) => { suggestModel = model; }).catch(() => {});

let assistantThread = null;
let assistantInput = null;
function assistantContext() {
  return {
    lang: ctx.prefs.lang,
    country: ctx.prefs.country,
    category: ctx.prefs.category,
    scans: consentCounts()
      ? ctx.scans.slice(0, 8).map((scan) => ({
        name: scan.name,
        verdict: scan.verdict,
        agency: scan.agency,
        category: scan.category,
        registration_no: scan.registration_no || "",
        batch_no: scan.batch_no || "",
      }))
      : [],
    memory: consentChat()
      ? { topics: ctx.memory.topics, lastCategory: ctx.memory.lastCategory }
      : null,
  };
}

function assistantReplyText(blocks) {
  return (blocks || [])
    .map((block) => {
      if (!block || typeof block !== "object") return "";
      if (block.type === "text") return block.text || "";
      if (block.type === "card") return [block.title, block.body].filter(Boolean).join(" — ");
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

function assistantPrompts() {
  const consent = consentCounts();
  const category = consent ? topValue(ctx.scans.map((scan) => scan.category).filter(Boolean)) : "";
  const textFor = (id) => {
    switch (id) {
      case "official":
        return t("assistant.chipOfficial", "Open the official notice for my last scan");
      case "alertFamily":
        return t("assistant.chipAlertFamily", "Help me alert my family about my last scan");
      case "batch":
        return t("assistant.chipBatch", "Compare the batch on my last scan with the recall");
      case "last":
        return t("assistant.chipLast", "What should I do about my last scan?");
      case "category":
        return category
          ? fmt(t("assistant.chipCategory", "Alert me about {category}"), { category: categoryLabel(category) })
          : "";
      case "how":
        return t("assistant.chipHow", "How do I scan a label?");
      case "noMatch":
        return t("assistant.chipNoMatch", "What does no match mean?");
      case "trending":
        return t("assistant.chipTrending", "Which recalls are trending?");
      default:
        return "";
    }
  };
  if (suggestModel?.selectAssistantPromptIds) {
    return suggestModel
      .selectAssistantPromptIds({ scans: ctx.scans, trending: ctx.trending, consent })
      .map(textFor)
      .filter(Boolean)
      .slice(0, 3);
  }
  const prompts = [];
  if (consent && ctx.scans.length) {
    const last = ctx.scans[0];
    if (last.verdict === "RED") {
      prompts.push(t("assistant.chipOfficial", "Open the official notice for my last scan"));
      prompts.push(t("assistant.chipAlertFamily", "Help me alert my family about my last scan"));
    } else if (last.verdict === "AMBER") {
      prompts.push(t("assistant.chipBatch", "Compare the batch on my last scan with the recall"));
    } else {
      prompts.push(t("assistant.chipLast", "What should I do about my last scan?"));
    }
  }
  if (category) {
    prompts.push(fmt(t("assistant.chipCategory", "Alert me about {category}"), { category: categoryLabel(category) }));
  }
  if (!ctx.scans.length) prompts.push(t("assistant.chipHow", "How do I scan a label?"));
  prompts.push(t("assistant.chipNoMatch", "What does no match mean?"));
  if (ctx.trending.length) prompts.push(t("assistant.chipTrending", "Which recalls are trending?"));
  return [...new Set(prompts)].slice(0, 3);
}

function assistantNode(block) {
  if (!block || typeof block !== "object") return null;
  if (block.type === "text") {
    const node = document.createElement("p");
    node.className = "assistant-msg assistant-msg--bot";
    node.textContent = block.text || "";
    return node;
  }
  if (block.type === "card") {
    const node = document.createElement("div");
    node.className = `assistant-card assistant-card--${block.tone || "neutral"}`;
    if (block.title) {
      const title = document.createElement("h3");
      title.textContent = block.title;
      node.appendChild(title);
    }
    if (block.body) {
      const body = document.createElement("p");
      body.textContent = block.body;
      node.appendChild(body);
    }
    return node;
  }
  if (block.type === "actions" && Array.isArray(block.actions)) {
    const node = document.createElement("div");
    node.className = "assistant-actions";
    for (const action of block.actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn--secondary";
      button.textContent = action.label || "";
      button.addEventListener("click", () => applyAssistantAction(action));
      node.appendChild(button);
    }
    return node;
  }
  return null;
}

function appendAssistantBlocks(container, blocks) {
  for (const block of blocks || []) {
    const node = assistantNode(block);
    if (node) container.appendChild(node);
  }
  container.scrollTop = container.scrollHeight;
}

function applyAssistantAction(action) {
  if (action.kind === "set_category") {
    ctx.prefs.category = action.value;
    savePrefs();
    renderCatTiles();
    renderChips();
    ctx.trendingLoaded = false;
    showToast(fmt(t("assistant.watching", "Watching {category}"), { category: categoryLabel(action.value) || action.value }));
  } else if (action.kind === "set_country") {
    ctx.prefs.country = action.value;
    savePrefs();
    showToast(t("assistant.countryUpdated", "Country updated"));
    if (views.community && !views.community.hidden) ctx.loadTrending?.(true);
  }
  closeSheet();
}

function buildAssistant(body) {
  const total = ctx.scans.length;
  const red = ctx.scans.filter((scan) => scan.verdict === "RED").length;
  const intro = document.createElement("p");
  intro.className = "settings-note";
  intro.textContent = !total
    ? t("assistant.introEmpty", "Ask about a product, a category, or what a result means.")
    : total === 1
      ? fmt(t("assistant.introOne", "You have checked 1 product. {red} on official recall lists."), { red })
      : fmt(t("assistant.introMany", "You have checked {n} products. {red} are on official recall lists."), { n: total, red });
  body.appendChild(intro);

  const scope = document.createElement("p");
  scope.className = "settings-note";
  scope.textContent = t("assistant.scope", "RecallRadar only. No personal questions.");
  body.appendChild(scope);

  const suggestions = document.createElement("div");
  suggestions.className = "assistant-suggestions";
  for (const prompt of assistantPrompts()) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = prompt;
    chip.addEventListener("click", () => sendAssistant(prompt));
    suggestions.appendChild(chip);
  }
  body.appendChild(suggestions);

  const thread = document.createElement("div");
  thread.className = "assistant-thread";
  thread.setAttribute("aria-live", "polite");
  assistantThread = thread;
  body.appendChild(thread);

  if (consentChat() && ctx.chat.length) {
    const recent = document.createElement("p");
    recent.className = "settings-note";
    recent.dataset.history = "label";
    recent.textContent = t("assistant.recent", "Recent conversation");
    thread.appendChild(recent);
    for (const message of ctx.chat.slice(-8)) {
      const node = document.createElement("p");
      node.className = `assistant-msg assistant-msg--${message.role === "user" ? "user" : "bot"}`;
      node.textContent = message.text;
      node.dataset.history = "1";
      thread.appendChild(node);
    }
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "btn btn--quiet";
    clear.textContent = t("assistant.clearChat", "Clear chat");
    clear.addEventListener("click", () => {
      clearChat();
      thread.querySelectorAll("[data-history]").forEach((node) => node.remove());
      clear.remove();
      showToast(t("assistant.chatCleared", "Chat cleared from this device."));
    });
    body.appendChild(clear);
  } else if (!consentChat()) {
    const note = document.createElement("p");
    note.className = "settings-note";
    note.textContent = t("assistant.memoryOff", "Assistant memory is off. Turn it on in Settings to keep a transcript on this device.");
    body.appendChild(note);
  }

  if (consentCounts() && ctx.scans.length) {
    const last = ctx.scans[0];
    const card = assistantNode({
      type: "card",
      title: fmt(t("assistant.lastCheck", "Last check: {name}"), { name: last.name }),
      body: [
        last.agency,
        categoryLabel(last.category),
        last.verdict === "RED"
          ? t("assistant.status.recalled", "Recalled")
          : last.verdict === "AMBER"
            ? t("assistant.status.possible", "Possible match")
            : t("assistant.status.notOnList", "Not on synced lists"),
      ]
        .filter(Boolean)
        .join(" · "),
      tone: last.verdict === "RED" ? "danger" : last.verdict === "AMBER" ? "warn" : "neutral",
    });
    if (card) thread.appendChild(card);
  }

  const row = document.createElement("div");
  row.className = "assistant-input";
  const input = document.createElement("input");
  input.type = "text";
  input.id = "assistant-input";
  input.placeholder = t("assistant.inputPlaceholder", "Ask RecallRadar");
  input.setAttribute("aria-label", t("assistant.inputAria", "Ask RecallRadar"));
  assistantInput = input;
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      sendAssistant(input.value);
    }
  });
  const mic = document.createElement("button");
  mic.type = "button";
  mic.className = "icon-btn";
  mic.setAttribute("aria-label", t("assistant.voiceAria", "Ask by voice"));
  mic.appendChild(icon("/assets/icons.svg#i-mic"));
  attachVoice(mic, input, () => {});
  const send = document.createElement("button");
  send.type = "button";
  send.className = "assistant-send";
  send.setAttribute("aria-label", t("assistant.sendAria", "Send"));
  send.appendChild(icon("/assets/icons.svg#i-chevron-right"));
  send.addEventListener("click", () => sendAssistant(input.value));
  row.append(input, mic, send);
  body.appendChild(row);
  setTimeout(() => input.focus(), 60);
}

async function sendAssistant(text) {
  const message = String(text || "").trim();
  if (!message || !assistantThread) return;
  if (assistantInput) assistantInput.value = "";

  const user = document.createElement("p");
  user.className = "assistant-msg assistant-msg--user";
  user.textContent = message;
  assistantThread.appendChild(user);
  appendChat("user", message);
  noteMemory(message);

  const thinking = document.createElement("p");
  thinking.className = "assistant-msg assistant-msg--bot";
  thinking.textContent = t("assistant.thinking", "Thinking…");
  assistantThread.appendChild(thinking);
  assistantThread.scrollTop = assistantThread.scrollHeight;

  try {
    const res = await ctx.fetchWithTimeout(
      "/api/assistant",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          context: assistantContext(),
        }),
      },
      30000
    );
    const data = await res.json().catch(() => ({}));
    thinking.remove();
    if (!res.ok) throw new Error("unavailable");
    const blocks = Array.isArray(data.blocks) ? data.blocks : [];
    appendAssistantBlocks(assistantThread, blocks);
    appendChat("bot", assistantReplyText(blocks));
  } catch {
    thinking.remove();
    const error = document.createElement("p");
    error.className = "assistant-msg assistant-msg--bot";
    error.textContent =
      navigator.onLine === false
        ? t("offline.assistant", "You're offline. The assistant needs a connection; scan checks still work offline.")
        : t("assistant.unavailable", "The assistant is unavailable right now. Try again in a moment.");
    assistantThread.appendChild(error);
  }
  assistantThread.scrollTop = assistantThread.scrollHeight;
}

  window.RRappModules = window.RRappModules || {};
  window.RRappModules.assistant = {
    openAssistant: (returnEl) => {
      if (maybeAutoAreaHelp?.("assistant", returnEl)) return;
      openSheet(t("assistant.title", "Ask RecallRadar"), buildAssistant, returnEl, "assistant");
    },
  };
})();
