(() => {
  'use strict';

  const styleId = 'mistral-requests-styles';
  if (document.getElementById(styleId)) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = '__MISTRAL_REQUESTS_STYLES__';
  document.head.append(style);
})();
