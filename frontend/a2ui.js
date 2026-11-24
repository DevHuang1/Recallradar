/**
 * Lightweight A2UI v0.8 Declarative Surface Renderer (zero dependencies, zero innerHTML).
 * Processes `beginRendering`, `dataModelUpdate`, and `surfaceUpdate` messages
 * using a flat component adjacency list and a strict pre-approved native catalog.
 */

function resolveText(valueObj, dataModel) {
  if (!valueObj) return "";
  if (typeof valueObj === "string") return valueObj;
  if (typeof valueObj.literalString === "string") return valueObj.literalString;
  if (typeof valueObj.path === "string") {
    const key = valueObj.path.replace(/^\//, "");
    const found = dataModel.get(key);
    return found !== undefined ? String(found) : "";
  }
  return "";
}

export function renderA2uiSurface(messages, onAction) {
  let rootId = "root";
  const dataModel = new Map();
  const components = new Map();

  for (const msg of messages || []) {
    if (msg.beginRendering) {
      rootId = msg.beginRendering.root || "root";
    }
    if (msg.dataModelUpdate && Array.isArray(msg.dataModelUpdate.contents)) {
      for (const entry of msg.dataModelUpdate.contents) {
        if (!entry || !entry.key) continue;
        if (entry.valueString !== undefined) {
          dataModel.set(entry.key, entry.valueString);
        } else if (entry.valueNumber !== undefined) {
          dataModel.set(entry.key, entry.valueNumber);
        } else if (entry.valueBoolean !== undefined) {
          dataModel.set(entry.key, entry.valueBoolean);
        }
      }
    }
    if (msg.surfaceUpdate && Array.isArray(msg.surfaceUpdate.components)) {
      for (const item of msg.surfaceUpdate.components) {
        if (item && item.id && item.component) {
          components.set(item.id, item.component);
        }
      }
    }
  }

  function renderNode(id, depth = 0) {
    if (depth > 20) return document.createTextNode("");
    const comp = components.get(id);
    if (!comp) return document.createTextNode("");

    if (comp.Column) {
      const div = document.createElement("div");
      div.className = "a2ui-col";
      const ids = comp.Column.children?.explicitList || [];
      for (const childId of ids) div.appendChild(renderNode(childId, depth + 1));
      return div;
    }

    if (comp.Row) {
      const div = document.createElement("div");
      div.className = "a2ui-row";
      const ids = comp.Row.children?.explicitList || [];
      for (const childId of ids) div.appendChild(renderNode(childId, depth + 1));
      return div;
    }

    if (comp.Card) {
      const card = document.createElement("div");
      const tone = comp.Card.tone || "neutral";
      card.className = `a2ui-card a2ui-tone-${tone}`;
      if (comp.Card.child) {
        card.appendChild(renderNode(comp.Card.child, depth + 1));
      }
      return card;
    }

    if (comp.Text) {
      const hint = comp.Text.usageHint || "body";
      const tag = hint === "h2" ? "h2" : hint === "h3" ? "h3" : "p";
      const el = document.createElement(tag);
      el.className = `a2ui-text a2ui-text-${hint}`;
      el.textContent = resolveText(comp.Text.text, dataModel);
      return el;
    }

    if (comp.Badge) {
      const span = document.createElement("span");
      const tone = comp.Badge.tone || "neutral";
      span.className = `a2ui-badge a2ui-badge-${tone}`;
      span.textContent = resolveText(comp.Badge.label, dataModel);
      return span;
    }

    if (comp.Divider) {
      const hr = document.createElement("hr");
      hr.className = "a2ui-divider";
      return hr;
    }

    if (comp.Button) {
      const btn = document.createElement("button");
      btn.type = "button";
      const variant = comp.Button.variant === "primary" ? "btn-primary" : "btn-secondary";
      btn.className = `a2ui-btn ${variant}`;
      btn.textContent = resolveText(comp.Button.label, dataModel);
      if (comp.Button.action) {
        btn.addEventListener("click", () => {
          if (typeof onAction === "function") {
            onAction(comp.Button.action);
          }
        });
      }
      return btn;
    }

    return document.createTextNode("");
  }

  const wrapper = document.createElement("div");
  wrapper.className = "a2ui-surface";
  wrapper.appendChild(renderNode(rootId, 0));
  return wrapper;
}
