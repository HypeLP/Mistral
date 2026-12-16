(() => {
  const styles = '__MISTRAL_NAVIGATION_STYLES__';
  const styleId = 'mistral-navigation-styles';
  if (document.getElementById(styleId) || typeof HTMLDialogElement === 'undefined' ||
      !HTMLDialogElement.prototype.showModal) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = styles;
  document.head.append(style);

  function icon(paths, viewBox = '0 0 24 24') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('aria-hidden', 'true');
    for (const data of paths) {
      const path = document.createElementNS(svg.namespaceURI, 'path');
      path.setAttribute('d', data);
      svg.append(path);
    }
    return svg;
  }

  function button(className, label, paths) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.setAttribute('aria-label', label);
    node.title = label;
    node.append(icon(paths));
    return node;
  }

  function mount(toolbar, rail) {
    const german = /^de(?:[-_]|$)/i.test(document.documentElement.lang || navigator.language);
    const title = german ? 'Bibliotheken' : 'Libraries';
    const trigger = button('mistral-navigation__trigger', title, ['M4 7h16M4 12h16M4 17h16']);
    const close = button('mistral-navigation__close', german ? 'Schließen' : 'Close', ['m6 6 12 12M18 6 6 18']);
    const dialog = document.createElement('dialog');
    dialog.id = 'mistral-navigation-drawer';
    dialog.className = 'mistral-navigation';
    const header = document.createElement('div');
    header.className = 'mistral-navigation__header';
    const heading = document.createElement('h2');
    heading.id = 'mistral-navigation-title';
    heading.textContent = title;
    header.append(heading, close);
    const links = document.createElement('nav');
    links.setAttribute('aria-labelledby', heading.id);
    dialog.setAttribute('aria-labelledby', heading.id);
    trigger.setAttribute('aria-controls', dialog.id);
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');
    dialog.append(header, links);
    document.body.append(dialog);
    toolbar.append(trigger);
    toolbar.setAttribute('data-mistral-navigation', '');

    trigger.addEventListener('click', () => {
      const rows = [...rail.querySelectorAll(':scope > a[href^="#/"]:not([href="#/"])')].map(source => {
        const row = document.createElement('a');
        row.href = source.getAttribute('href');
        if (row.hash === location.hash || source.matches('[aria-current="page"], .MuiButton-colorPrimary')) {
          row.setAttribute('aria-current', 'page');
        }
        const glyph = source.querySelector('.MuiButton-startIcon svg');
        if (glyph) row.append(icon([...glyph.querySelectorAll('path[d]')].map(path => path.getAttribute('d')), glyph.getAttribute('viewBox')));
        const label = document.createElement('span');
        label.textContent = source.textContent.trim();
        row.append(label);
        return row;
      });
      links.replaceChildren(...rows);
      dialog.showModal();
      trigger.setAttribute('aria-expanded', 'true');
      (links.querySelector('[aria-current="page"]') || links.firstElementChild || close).focus();
    });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target.closest('nav a')) dialog.close();
      if (event.target === dialog) {
        const bounds = dialog.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
      }
    });
    dialog.addEventListener('close', () => trigger.setAttribute('aria-expanded', 'false'));
    const closeOnRoute = () => { if (dialog.open) dialog.close(); };
    window.addEventListener('hashchange', closeOnRoute);
    return () => {
      window.removeEventListener('hashchange', closeOnRoute);
      toolbar.removeAttribute('data-mistral-navigation');
      dialog.remove();
      trigger.remove();
    };
  }

  let attached;
  let frame;
  function sync() {
    const rail = document.querySelector('header.MuiAppBar-root > .MuiToolbar-root:first-child > .MuiStack-root:has(> a[href="#/"]):has(> a[href^="#/"]:not([href="#/"]))');
    if (attached?.rail === rail) return;
    if (attached) attached.dispose();
    attached = rail ? { rail, dispose: mount(rail.parentElement, rail) } : null;
  }
  const observer = new MutationObserver(() => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = undefined; sync(); });
  });
  observer.observe(document.body, { childList: true, subtree: true });
  sync();
})();
