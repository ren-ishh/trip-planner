// Safari keeps the layout viewport tall while the on-screen keyboard covers
// the visual viewport. Size our scrollable app shell to the visible area.
(() => {
  const viewport = window.visualViewport;
  const root = document.documentElement;
  let frame = 0;
  function update() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      // Preserve browser pinch zoom (including accessibility zoom).
      if (viewport && Math.abs(viewport.scale - 1) > 0.01) return;
      root.style.setProperty('--wf-height', Math.round(viewport?.height ?? window.innerHeight) + 'px');
      root.style.setProperty('--wf-top', Math.round(viewport?.offsetTop ?? 0) + 'px');
      const field = document.activeElement;
      if (!(field instanceof HTMLElement) || !field.matches('input,textarea,[contenteditable="true"]')) return;
      requestAnimationFrame(() => {
        if (document.activeElement !== field) return;
        const rect = field.getBoundingClientRect();
        const top = viewport?.offsetTop ?? 0;
        const bottom = top + (viewport?.height ?? window.innerHeight);
        if (rect.top < top + 12 || rect.bottom > bottom - 12)
          field.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
      });
    });
  }
  viewport?.addEventListener('resize', update);
  viewport?.addEventListener('scroll', update);
  window.addEventListener('resize', update);
  document.addEventListener('focusin', update);
  document.addEventListener('focusout', update);
  update();
})();
