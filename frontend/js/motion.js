(() => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduce.matches) return;

  document.documentElement.classList.add("motion-on");

  /* Parallax: [data-parallax="0.18"] drifts against the scroll. */
  const layers = [...document.querySelectorAll("[data-parallax]")].map((el) => ({
    el,
    speed: Number.parseFloat(el.dataset.parallax) || 0.15,
  }));
  let ticking = false;

  const paint = () => {
    ticking = false;
    const vh = window.innerHeight;
    const moves = [];
    // Read every rect first, then write styles in one pass (no interleaved
    // layout reads and writes).
    for (const layer of layers) {
      const rect = layer.el.getBoundingClientRect();
      if (rect.bottom < -240 || rect.top > vh + 240) continue;
      const center = rect.top + rect.height / 2 - vh / 2;
      const shift = Math.max(-140, Math.min(140, -center * layer.speed));
      moves.push([layer.el, shift]);
    }
    for (const [el, shift] of moves) {
      el.style.setProperty("--parallax-y", `${shift.toFixed(1)}px`);
    }
  };

  const request = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(paint);
  };

  if (layers.length) {
    addEventListener("scroll", request, { passive: true });
    addEventListener("resize", request, { passive: true });
    paint();
  }

  /* Reveal: [data-reveal] enters, then leaves as it passes the top. */
  const items = [...document.querySelectorAll("[data-reveal]")];
  if (!items.length || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          entry.target.classList.remove("is-past");
        } else if (entry.boundingClientRect.top < window.innerHeight * 0.5) {
          entry.target.classList.add("is-past");
        }
      }
    },
    { rootMargin: "-10% 0px -10% 0px", threshold: 0 }
  );

  for (const item of items) observer.observe(item);
})();
