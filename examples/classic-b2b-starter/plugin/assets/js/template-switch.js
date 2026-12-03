/* global document, window, HTMLSelectElement */
(() => {
  'use strict';
  const initialize = () => {
    const control = document.getElementById('page_template');
    if (!(control instanceof HTMLSelectElement)) return;
    let previous = control.value;
    control.addEventListener('change', event => {
      if (control.value === previous) return;
      const message = window.starterTemplateSwitch?.warning;
      const dirty = window.acf?.unload?.changed || document.getElementById('_acf_changed')?.value === '1';
      if (dirty && typeof message === 'string' && !window.confirm(message)) {
        control.value = previous;
        event.preventDefault();
        event.stopImmediatePropagation(); // Keep ACF's delegated group refresh from discarding the active inputs.
        return;
      }
      previous = control.value;
    }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, {once: true});
  else initialize();
})();
