// Extracted from frontend/lab.html to satisfy CSP script-src 'self'.
(() => {
      const replay = (el, cls) => {
        if (!el) return;
        el.classList.remove(cls);
        void el.offsetWidth;
        el.classList.add(cls);
      };

      document.getElementById("motion-replay")?.addEventListener("click", () => {
        replay(document.getElementById("motion-verdict"), "is-animated");
      });

      document.getElementById("sheet-replay")?.addEventListener("click", () => {
        const stage = document.getElementById("sheet-stage");
        stage.classList.add("is-closed");
        requestAnimationFrame(() => {
          requestAnimationFrame(() => stage.classList.remove("is-closed"));
        });
      });
    })();
