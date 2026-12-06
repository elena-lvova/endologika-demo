window.BRAND_SVG = '<svg viewBox="0 0 32 32" aria-label="Эндологика" role="img" fill="none">' +
  '<path d="M7 8.2 A11 11 0 1 1 7 23.8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>' +
  '<path d="M12 16 H26" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>' +
  '<circle cx="7" cy="8.2" r="2.6" fill="#c6e05a"/>' +
  '<circle cx="7" cy="23.8" r="2.6" fill="currentColor"/>' +
  '<circle cx="12" cy="16" r="2.6" fill="#b79cff"/>' +
  '</svg>';
window.brandHTML = function (sub) {
  return '<span class="brand">' + window.BRAND_SVG + '<span>Эндологика' + (sub ? '<small>' + sub + '</small>' : '') + '</span></span>';
};
