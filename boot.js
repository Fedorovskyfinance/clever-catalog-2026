'use strict';

(function () {
  let loading = false;
  function script(src) {
    return new Promise((resolve, reject) => {
      const element = document.createElement('script');
      element.src = src;
      element.onload = resolve;
      element.onerror = reject;
      document.head.appendChild(element);
    });
  }
  function initialize() {
    if (loading) return;
    loading = true;
    script('data.js').then(() => script('app.js')).then(() => {
      window.removeEventListener('hashchange', initialize);
      document.removeEventListener('click', requestSearch);
    }).catch(() => {
      loading = false;
      const page = document.querySelector('.page');
      if (!page.querySelector('.load-error')) {
        const error = document.createElement('p');
        error.className = 'note load-error';
        error.textContent = 'Каталог не загрузился. Проверьте папку с файлами и откройте страницу снова.';
        page.appendChild(error);
      }
    });
  }
  function requestSearch(event) {
    if (!event.target.closest('[data-action="search"]')) return;
    window.catalogSearchRequested = true;
    initialize();
  }
  window.addEventListener('hashchange', initialize);
  document.addEventListener('click', requestSearch);
  if (location.hash.length > 1) initialize();
}());
