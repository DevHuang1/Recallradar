// Shared first-visit guided tour for secondary pages (about, sources, passport).
// The page sets <body data-tour="..."> and loads this script; styles live in css/app.css.
(() => {
  const PAGES = {
    about: {
      steps: [
        { selectors: ["#page-lang"], key: "tour.pageLang", fallback: "Choose your language here." },
        {
          selectors: [".doc .back a", "header a.btn--quiet"],
          key: "tour.pageReturn",
          fallback: "Use this link to return to the product checker.",
        },
      ],
    },
    sources: {
      steps: [
        { selectors: ["#page-lang"], key: "tour.pageLang", fallback: "Choose your language here." },
        {
          selectors: ["#list .saved__row", "#list", ".doc h1"],
          key: "tour.sourcesList",
          fallback: "See each official agency and whether its list is fresh or stale.",
        },
        { selectors: ["header a.btn--quiet"], key: "tour.pageBack", fallback: "Tap Back to return to RecallRadar." },
      ],
    },
    passport: {
      steps: [
        { selectors: ["#page-lang"], key: "tour.pageLang", fallback: "Choose your language here." },
        {
          selectors: ["#content:not([hidden]) .verdict", ".doc > p"],
          key: "tour.passportRecord",
          fallback: "Here is the recorded evidence for that product check.",
        },
        { selectors: ["header a.btn--quiet"], key: "tour.pageBack", fallback: "Tap Back to return to RecallRadar." },
      ],
    },
  };

  const pageId = document.body?.dataset?.tour;
  const config = pageId ? PAGES[pageId] : null;
  if (!config) return;
  const seenKey = `recallradar_tour_${pageId}_v1`;
  try {
    if (localStorage.getItem(seenKey) === "1") return;
  } catch {
    return;
  }

  const t = (key, fallback) => window.RRi18n?.t(key, fallback) ?? fallback;
  const fmt = (template, vars) => template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? "");

  let state = null;

  function resolveTarget(step) {
    for (const selector of step.selectors) {
      const el = document.querySelector(selector);
      if (el && el.offsetWidth > 0 && el.offsetHeight > 0) return el;
    }
    return null;
  }

  function markSeen() {
    try {
      localStorage.setItem(seenKey, "1");
    } catch {}
  }

  function endTour({ restoreFocus = true } = {}) {
    if (!state) return;
    const current = state;
    state = null;
    if (current.onTargetClick) {
      document.removeEventListener("click", current.onTargetClick, true);
    }
    if (positionFrame) cancelAnimationFrame(positionFrame);
    positionFrame = 0;
    positionQueued = false;
    document.removeEventListener("visibilitychange", current.onVisibility);
    window.removeEventListener("resize", current.onResize);
    window.removeEventListener("scroll", current.reposition, true);
    document.removeEventListener("keydown", current.onKeydown, true);
    document.removeEventListener("rri18n:change", current.onI18n);
    if (current.onWheel) current.root.removeEventListener("wheel", current.onWheel);
    current.root.remove();
    markSeen();
    if (restoreFocus) {
      const landing = document.querySelector("#page-lang, header a.btn--quiet, .brand");
      landing?.focus?.({ preventScroll: true });
    }
  }

  function tourFocusableList() {
    if (!state) return [];
    const list = [];
    const target = state.target;
    const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    if (target && target.matches?.(selector)) list.push(target);
    list.push(state.skip, state.next);
    return list;
  }

  let positionQueued = false;
  let positionFrame = 0;
  function queueTourPosition() {
    if (positionQueued) return;
    positionQueued = true;
    positionFrame = requestAnimationFrame(() => {
      positionQueued = false;
      positionFrame = 0;
      positionTour();
    });
  }

  function positionTour() {
    if (!state) return;
    const { target, blocks, ring, tip } = state;
    const rect = target.getBoundingClientRect();
    const pad = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const top = Math.max(0, rect.top - pad);
    const bottom = Math.min(vh, rect.bottom + pad);
    const left = Math.max(0, rect.left - pad);
    const right = Math.min(vw, rect.right + pad);
    const setBox = (el, x, y, w, h) => {
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.width = `${Math.max(0, w)}px`;
      el.style.height = `${Math.max(0, h)}px`;
    };
    setBox(blocks.top, 0, 0, vw, top);
    setBox(blocks.bottom, 0, bottom, vw, Math.max(0, vh - bottom));
    setBox(blocks.left, 0, top, left, bottom - top);
    setBox(blocks.right, right, top, Math.max(0, vw - right), bottom - top);
    ring.style.left = `${left}px`;
    ring.style.top = `${top}px`;
    ring.style.width = `${Math.max(0, right - left)}px`;
    ring.style.height = `${Math.max(0, bottom - top)}px`;
    const margin = 12;
    const tipW = Math.min(340, vw - margin * 2);
    if (state.tipWidth !== tipW) {
      state.tipWidth = tipW;
      state.tipHeight = 0;
    }
    tip.style.width = `${tipW}px`;
    if (!state.tipHeight) state.tipHeight = tip.offsetHeight || 140;
    const tipH = state.tipHeight;
    const tipLeft = Math.min(Math.max(margin, left + (right - left) / 2 - tipW / 2), vw - tipW - margin);
    let tipTop = bottom + 14;
    if (tipTop + tipH > vh - margin) tipTop = Math.max(margin, top - tipH - 14);
    tip.style.left = `${tipLeft}px`;
    tip.style.top = `${tipTop}px`;
  }

  function renderStepText(step) {
    if (!state) return;
    state.tipHeight = 0;
    const count = config.steps.length;
    state.title.textContent = fmt(t("tour.stepOf", "Step {n} of {total}"), { n: state.index + 1, total: count });
    state.body.textContent = t(step.key, step.fallback);
    state.hint.textContent = t("tour.hint", "Tap the highlighted button or press Next.");
    state.next.textContent = state.index + 1 >= count ? t("tour.done", "Done") : t("tour.next", "Next");
    state.dots.textContent = config.steps.map((_, i) => (i === state.index ? "●" : "○")).join(" ");
  }

  function showStep(index) {
    if (!state) return;
    if (state.onTargetClick) {
      document.removeEventListener("click", state.onTargetClick, true);
      state.target = null;
      state.onTargetClick = null;
    }
    let stepIndex = index;
    let target = null;
    let step = null;
    while (stepIndex < config.steps.length) {
      step = config.steps[stepIndex];
      target = resolveTarget(step);
      if (target) break;
      stepIndex += 1;
    }
    if (!target || !step) {
      endTour();
      return;
    }
    target.scrollIntoView({ block: "center", behavior: "auto" });
    state.index = stepIndex;
    state.target = target;
    const isLast = stepIndex + 1 >= config.steps.length;
    const onTargetClick = (event) => {
      if (event.target !== target && !target.contains(event.target)) return;
      if (isLast) {
        // Let the last highlighted link/control do its real action after closing.
        endTour({ restoreFocus: false });
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (event.stopImmediatePropagation) event.stopImmediatePropagation();
      showStep(state ? state.index + 1 : stepIndex + 1);
    };
    state.onTargetClick = onTargetClick;
    document.addEventListener("click", onTargetClick, true);
    renderStepText(step);
    positionTour();
    requestAnimationFrame(() => {
      if (state && state.index === stepIndex) positionTour();
    });
    state.next.focus({ preventScroll: true });
  }

  function startTour() {
    if (state) return;
    let attempts = 0;
    const root = document.createElement("div");
    root.className = "tour-root";
    root.id = "first-run-tour";
    const blocks = {};
    for (const name of ["top", "bottom", "left", "right"]) {
      const block = document.createElement("div");
      block.className = `tour-block tour-block--${name}`;
      block.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
      });
      root.appendChild(block);
      blocks[name] = block;
    }
    const ring = document.createElement("div");
    ring.className = "tour-ring";
    ring.setAttribute("aria-hidden", "true");
    root.appendChild(ring);

    const tip = document.createElement("div");
    tip.className = "tour-tip";
    tip.setAttribute("role", "dialog");
    tip.setAttribute("aria-modal", "true");
    tip.setAttribute("aria-labelledby", "tour-title");
    tip.setAttribute("aria-describedby", "tour-body");
    const title = document.createElement("p");
    title.className = "tour-title";
    title.id = "tour-title";
    const body = document.createElement("p");
    body.className = "tour-body";
    body.id = "tour-body";
    body.setAttribute("aria-live", "polite");
    body.setAttribute("aria-atomic", "true");
    const hint = document.createElement("p");
    hint.className = "tour-hint";
    const dots = document.createElement("span");
    dots.className = "tour-dots";
    dots.setAttribute("aria-hidden", "true");
    const actions = document.createElement("div");
    actions.className = "tour-actions";
    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "btn btn--quiet";
    skip.id = "tour-skip";
    skip.textContent = t("tour.skip", "Skip");
    skip.addEventListener("click", () => endTour());
    const next = document.createElement("button");
    next.type = "button";
    next.className = "btn btn--primary";
    next.id = "tour-next";
    next.addEventListener("click", () => {
      if (!state) return;
      const nextIndex = state.index + 1;
      if (nextIndex >= config.steps.length) endTour();
      else showStep(nextIndex);
    });
    actions.append(skip, next);
    tip.append(title, body, hint, dots, actions);
    root.appendChild(tip);
    document.body.appendChild(root);

    const onKeydown = (event) => {
      if (!state) return;
      if (event.key === "Escape") {
        event.preventDefault();
        endTour();
      } else if (event.key === "Tab") {
        const focusables = tourFocusableList();
        if (!focusables.length) return;
        const current = focusables.indexOf(document.activeElement);
        const nextIndex = event.shiftKey
          ? current <= 0
            ? focusables.length - 1
            : current - 1
          : current === -1
            ? 0
            : (current + 1) % focusables.length;
        event.preventDefault();
        focusables[nextIndex].focus();
      }
    };
    const onWheel = (event) => event.preventDefault();
    root.addEventListener("wheel", onWheel, { passive: false });
    const onI18n = () => {
      if (!state) return;
      const step = config.steps[state.index];
      if (step) renderStepText(step);
      state.skip.textContent = t("tour.skip", "Skip");
      queueTourPosition();
    };
    state = {
      root, blocks, ring, tip, title, body, hint, dots, skip, next,
      index: -1, target: null, onTargetClick: null,
      onWheel, onI18n,
      reposition: () => queueTourPosition(),
      onResize: () => { state.tipHeight = 0; queueTourPosition(); },
      onVisibility: () => {
        if (document.hidden) {
          if (positionFrame) cancelAnimationFrame(positionFrame);
          positionFrame = 0;
          positionQueued = false;
        } else {
          queueTourPosition();
        }
      },
      onKeydown,
    };
    window.addEventListener("resize", state.onResize);
    window.addEventListener("scroll", state.reposition, true);
    document.addEventListener("visibilitychange", state.onVisibility);
    document.addEventListener("keydown", onKeydown, true);
    document.addEventListener("rri18n:change", onI18n);

    // Dynamic pages (sources list, passport content) may still be loading; retry briefly.
    const tryStart = () => {
      if (!state) return;
      const step = config.steps[0];
      const ready = step.selectors.some((selector) => {
        const el = document.querySelector(selector);
        return el && el.offsetWidth > 0 && el.offsetHeight > 0;
      });
      if (ready || attempts >= 12) {
        showStep(0);
        return;
      }
      attempts += 1;
      setTimeout(tryStart, 200);
    };
    tryStart();
  }

  const boot = () => {
    // Give page scripts and language setup a moment to finish.
    setTimeout(startTour, 500);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
