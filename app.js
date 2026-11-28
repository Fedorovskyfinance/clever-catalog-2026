'use strict';

const db = window.catalog;
const view = document.getElementById('view');
const overlay = document.getElementById('overlay');
const sheet = overlay.querySelector('.sheet');
const sheetTitle = document.getElementById('sheet-title');
const sheetBody = document.getElementById('sheet-body');
const status = document.getElementById('status');
const cover = view.innerHTML;
const allItems = Object.values(db.items);
const topSystems = new Set(['osstem', 'straumann', 'dentium', 'nobel-biocare', 'megagen',
  'astra', 'bego', 'adin', 'neo', 'mis']);
const cartKey = 'clever-catalog-v1-' + db.slug;
const legacyCartKey = 'clever-catalog-v1-osstem';
const filters = new Map();
const listScroll = new Map();
const priceFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const arrow = '<span class="next" aria-hidden="true">→</span>';
const typicalLabel = 'Внешний вид типовой';
let cart = readCart();
let activeModal = '';
let previousFocus = null;
let lastRoute = '';
let activeItem = null;
let currentGroup = '';
let fromListing = '';
let searchTerm = '';
let orderDraft = '';

function e(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function amount(value) {
  return Math.max(1, Math.min(999, Math.trunc(Number(value)) || 1));
}

function readCart() {
  try {
    const loaded = JSON.parse(localStorage.getItem(cartKey) ||
      (db.all && localStorage.getItem(legacyCartKey)) || '{}');
    return Object.fromEntries(Object.entries(loaded).filter(([id]) => db.items[id])
      .map(([id, value]) => [id, amount(value)]));
  } catch (error) {
    return {};
  }
}

function saveCart() {
  try {
    localStorage.setItem(cartKey, JSON.stringify(cart));
  } catch (error) {
    status.textContent = 'Браузер ограничил сохранение списка. Он доступен до закрытия страницы.';
  }
  syncCart();
}

function syncCart() {
  const count = Object.keys(cart).length;
  view.querySelectorAll('.bag').forEach(button => {
    button.innerHTML = 'Список' + (count ? '<b>' + count + '</b>' : '');
    button.setAttribute('aria-label', count ? 'Список, позиций: ' + count : 'Список заказа');
  });
}

function quantityPhrase(count, forms) {
  const mod = count % 10;
  const form = count % 100 >= 11 && count % 100 <= 14 ? 2 :
    mod === 1 ? 0 : [2, 3, 4].includes(mod) ? 1 : 2;
  return count + ' ' + forms[form];
}

function countText(count) {
  return quantityPhrase(count, ['позиция', 'позиции', 'позиций']);
}

function itemCode(item) {
  return item.article || item.oem || '';
}

function codeSpan(item) {
  return itemCode(item) ? '<span class="code">' + e(itemCode(item)) + '</span>' : '';
}

function shortImage(key, alt, opts = {}) {
  if (!key) {
    return '<div class="placeholder"><span aria-hidden="true" class="photo-icon"></span>Фото по запросу</div>';
  }
  const name = 'assets/' + key;
  const selected = opts.large ? name + '.webp' : name + '-small.webp';
  const [width, height] = db.image_sizes[key][opts.large ? 'large' : 'small'];
  return '<img src="' + selected + '" width="' + width + '" height="' + height + '" alt="' + e(alt) +
    '" decoding="async"' + (opts.lazy === false ? '' : ' loading="lazy"') + '>';
}

function bar(back, label) {
  return '<header class="bar"><a class="back" href="#' + back + '">' + e(label) +
    '</a><div class="right"><button class="bag" data-action="cart">Список</button>' +
    '<button class="loupe" data-action="search" aria-label="Поиск по каталогу"></button></div></header>';
}

function sysStyle(sys = {}) {
  return ' style="--sys-accent:' + e(sys.color || '#5A6152') +
    ';--sys-tint:' + e(sys.tint || '#EEEFEE') + ';--sys-border:' + e(sys.border || '#DFDFE6') + '"';
}

function sysRail(activeSlug) {
  if (!db.all) return '';
  const pills = '<a class="sys-pill all-pill" href="#systems"' +
    (activeSlug === 'systems' ? ' aria-current="page"' : '') + '>Все ' +
    Object.keys(db.systems).length + '</a>' +
    Object.entries(db.systems).map(([key, sys]) =>
      '<a class="sys-pill" href="#' + key + '" style="--pill-accent:' + e(sys.color || '#5A6152') +
      ';--pill-border:' + e(sys.border || '#DFDFE6') + '"' +
      (key === activeSlug ? ' aria-current="page"' : '') + '>' + e(sys.label) + '</a>'
    ).join('');
  return '<nav class="sys-rail" aria-label="Быстрый переход по системам">' + pills + '</nav>';
}

function systemsView() {
  const systemCards = Object.entries(db.systems).map(([key, system]) =>
    '<a class="system-card' + (topSystems.has(key) ? ' top-system' : '') +
    '" href="#' + key + '"' + sysStyle(system) + '><div class="object">' +
    shortImage(system.image, '') + '</div><h2>' + e(system.label) + '</h2><p>' +
    countText(system.count) + ' <span>→</span></p></a>').join('');
  return '<section class="page systems">' + bar('', 'Каталог') +
    '<div class="systemtitle"><h1>Системы</h1><p>Нажмите на систему — ' + countText(allItems.length) +
    '</p></div><nav class="grid" aria-label="Системы">' + systemCards + '</nav></section>';
}

function systemView(system) {
  const sysSlug = Object.keys(db.systems).find(k => db.systems[k] === system) || '';
  const tiles = system.featured.map((key, index) => {
    const group = db.groups[key];
    const title = '<div class="tilecopy"><small>' + countText(group.count) + '</small><h2>' +
      e(group.title) + '</h2>' + (group.description ? '<p>' + e(group.description) + '</p>' : '') + '</div>';
    const photo = shortImage(group.image, '', { lazy: false });
    const feature = index === 0;
    return '<a class="tile' + (feature ? ' tile-angle' : '') + '" href="#t/' + key + '">' +
      (feature ? title + photo + arrow : photo + title) + '</a>';
  }).join('');
  const groups = system.types.map(key => {
    const group = db.groups[key];
    return '<a class="type-link" href="#t/' + key + '"><span>' + e(group.title) + '</span><small>' +
      group.count + '</small>' + arrow + '</a>';
  }).join('');
  const back = db.all ? ['systems', 'Системы'] : ['', 'Каталог'];
  return '<section class="page system themed"' + sysStyle(system) + '>' + bar(...back) + sysRail(sysSlug) +
    '<div class="systemtitle"><h1>' + e(system.label) + '</h1><p>' + countText(system.count) +
    ' · ' + quantityPhrase(system.types.length, ['тип изделий', 'типа изделий', 'типов изделий']) +
    '</p></div><div class="tilegroup">' + tiles +
    '</div><nav class="types-nav" aria-label="Типы изделий"><h2>Все типы изделий</h2>' +
    groups + '</nav><button class="subaction" data-action="share">Скопировать ссылку на систему</button>' +
    '<footer class="bookfoot">CLEVER DENTAL · <a href="' + db.tel + '">' +
    e(db.phone) + '</a></footer></section>';
}

function displaySize(text) {
  return e(text.replace(/(\d) мм/g, '$1\u00a0мм'));
}

function cards(items) {
  if (!items.length) return '<p class="empty">Нет позиций с такими фильтрами.</p>';
  return items.map(item => {
    const size = [...item.params, ...item.sizes].join(' · ') || item.size_label;
    return '<article class="entry" data-item="' + item.id + '"><a class="entrylink" href="#p/' + item.id +
      '"><div class="object">' + shortImage(item.image, '') + '</div><div class="cardcopy"><h2>' +
      e(item.title) + '</h2>' + (size ? '<p>' + displaySize(size) + '</p>' : '') + codeSpan(item) + (item.typical ? '<span class="caption">' + typicalLabel + '</span>' : '') +
      '</div></a></article>';
  }).join('');
}

function filterRow(label, dimension, values) {
  return '<div class="filter" role="group" aria-label="' + label + '">' +
    [['', 'Все'], ...values.map(value => [value, value])].map(([value, text]) =>
      '<button data-action="filter" data-filter="' + dimension + '" data-value="' +
      e(value) + '" aria-pressed="false">' + e(text) + '</button>').join('') + '</div>';
}

function listing(group) {
  const items = allItems.filter(item => item.system_slug === group.system && group.types.includes(item.type));
  const platforms = ['Mini', 'Regular'].filter(platform => items.some(item => item.platform === platform));
  const directions = ['Прямой', 'Угловой'].filter(direction => items.some(item => item.direction === direction));
  const controls = (platforms.length ? filterRow('Платформа', 'platform', platforms) : '') +
    (directions.length > 1 ? filterRow('Исполнение', 'direction', directions) : '');
  const titleClass = group.title.split(/\s+/).some(word => word.length >= 13) ? ' class="long-word"' : '';
  return '<section class="page listing themed"' + sysStyle(db.systems[group.system]) + '>' + bar(group.system, db.systems[group.system].label) + sysRail(group.system) + '<div class="typehead' +
    (group.image ? ' has-photo' : '') + '"><div><h1' + titleClass + '>' + e(group.title) + '</h1>' +
    (group.description ? '<p>' + e(group.description) + '</p>' : '') + '</div>' +
    (group.image ? shortImage(group.image, '', { lazy: false }) : '') + '</div>' +
    (controls ? '<div class="filters">' + controls + '</div>' : '') +
    '<div class="listmeta"><span id="match-count" role="status"></span>' +
    '<button class="subaction" data-action="share">Скопировать ссылку</button></div>' +
    '<div class="grid" id="items"></div></section>';
}

function renderListing() {
  const group = db.groups[currentGroup];
  const filter = filters.get(currentGroup) || {};
  view.querySelectorAll('[data-filter]').forEach(button => {
    button.setAttribute('aria-pressed', (filter[button.dataset.filter] || '') === button.dataset.value);
  });
  const items = allItems.filter(item => item.system_slug === group.system && group.types.includes(item.type) &&
    (!filter.platform || item.platform === filter.platform) &&
    (!filter.direction || item.direction === filter.direction));
  document.getElementById('match-count').textContent = countText(items.length);
  document.getElementById('items').innerHTML = cards(items);
}

function qty(label, quantity, id = '') {
  return '<div class="qty" data-qty="' + id +
    '"><button type="button" aria-label="Уменьшить количество" data-action="minus">−</button>' +
    '<input type="number" inputmode="numeric" min="1" max="999" step="1" value="' + quantity +
    '" aria-label="' + e(label) + '">' +
    '<button type="button" aria-label="Увеличить количество" data-action="plus">+</button></div>';
}

function price(item) {
  return item.price ? priceFormat.format(item.price / 100) + ' ₽ за шт.' : 'Цена по запросу';
}

function articleRows(item) {
  if (item.article && item.article === item.oem) {
    return '<p><span class="spec-label">CLEVER / OEM</span><span class="code">' + e(item.article) + '</span></p>';
  }
  const row = (label, value) =>
    '<p><span class="spec-label">' + label + '</span><span class="code">' + e(value) + '</span></p>';
  return row('CLEVER', item.article || 'по запросу') + row('OEM', item.oem || 'по запросу');
}

function productView(item) {
  const group = db.groups[item.group];
  const previous = db.groups[fromListing];
  const returnGroup = previous && previous.system === item.system_slug && previous.types.includes(item.type)
    ? previous : group;
  const article = itemCode(item);
  const series = item.series.map(id => {
    const row = db.items[id];
    const code = row.article && row.oem && row.article !== row.oem ?
      e(row.article) + '<br><span class="spec-label">OEM ' + e(row.oem) + '</span>' : e(itemCode(row));
    return '<a class="sizerow" data-series="' + row.id + '" href="#p/' + row.id + '" aria-current="' +
      (row.id === item.id) + '"><span>' + displaySize(row.size_label || row.dimensions || 'По спецификации') +
      '</span><span' + (code ? ' class="code">' + code : '>' + e(row.title)) + '</span></a>';
  }).join('');
  const pendingPrice = item.price && db.price_date
    ? '<p class="note">Цена на ' + e(db.price_date.split('-').reverse().join('.')) + '. Наличие уточнит менеджер.</p>' : '';
  return '<section class="page product themed"' + sysStyle(db.systems[item.system_slug]) + ' data-product="' + item.id + '">' + bar('t/' + returnGroup.route, returnGroup.title) + sysRail(item.system_slug) +
    '<div class="prodtitle"><h1>' + e(item.title) + '</h1><p class="spec">' +
    displaySize([item.system, item.dimensions].filter(Boolean).join(' · ')) + '</p></div>' +
    '<figure class="prodphoto' + (item.image ? '' : ' is-placeholder') +
    '"><div class="whole">' + shortImage(item.image, item.title, { large: true, lazy: false }) +
    '</div>' + (item.typical ? '<figcaption>' + typicalLabel + '</figcaption>' : '') + '</figure>' +
    (article ? '<div class="codes" aria-label="Артикулы">' + articleRows(item) + '</div>' : '') +
    '<div class="buy"><div class="buy-title"><p class="price">' + price(item) + '</p>' + qty('Количество', 1) +
    '</div><button class="order" data-action="order">Заказать ' +
    (article ? '<small class="code">' + e(article) + '</small>' : '') +
    arrow + '</button><div class="buy-sub"><button class="subaction" data-action="add">В список</button>' +
    '<button class="subaction" data-action="share">Скопировать ссылку</button></div></div>' +
    '<section class="sizes"><h2>Размерный ряд</h2>' +
    (item.sizes.some(value => value.startsWith('G/H')) ? '<p class="hint">G/H — высота десны</p>' : '') +
    series + '</section>' + pendingPrice + '</section>';
}

function route() {
  const incoming = location.hash.slice(1);
  const hash = db.routeAliases?.[incoming] || incoming;
  const previous = lastRoute;
  if (previous.startsWith('t/') && previous !== hash) {
    listScroll.set(previous, window.scrollY);
  }
  if (activeModal) closeModal(false);
  activeItem = null;
  currentGroup = '';
  if (hash === 'systems' && db.all) {
    fromListing = '';
    view.innerHTML = systemsView();
  } else if (db.systems[hash] && db.systems[hash].label) {
    fromListing = '';
    view.innerHTML = systemView(db.systems[hash]);
  } else if (hash.startsWith('t/') && db.groups[hash.slice(2)]) {
    currentGroup = hash.slice(2);
    fromListing = currentGroup;
    view.innerHTML = listing(db.groups[currentGroup]);
    renderListing();
  } else if (hash.startsWith('p/') && db.items[hash.slice(2)]) {
    activeItem = db.items[hash.slice(2)];
    view.innerHTML = productView(activeItem);
  } else {
    fromListing = '';
    view.innerHTML = cover;
  }
  lastRoute = hash;
  syncCart();
  window.scrollTo(0, currentGroup && previous.startsWith('p/') ? listScroll.get(hash) || 0 : 0);
  const heading = view.querySelector('h1');
  document.title = (hash ? heading.textContent + ' · ' : 'Каталог · ') + 'CLEVER DENTAL';
  if (previous && previous !== hash) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

function showModal(name, heading, html) {
  if (!activeModal) previousFocus = document.activeElement;
  activeModal = name;
  sheetTitle.textContent = heading;
  sheetBody.innerHTML = html;
  overlay.hidden = false;
  document.body.style.overflow = 'hidden';
  sheet.scrollTop = 0;
  (sheetBody.querySelector('.search-input') || sheet.querySelector('.close')).focus();
}

function closeModal(restore = true) {
  if (!activeModal) return;
  overlay.hidden = true;
  document.body.style.overflow = '';
  activeModal = '';
  if (restore && previousFocus) previousFocus.focus();
}

function normalize(text) {
  return String(text).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '');
}

function find() {
  const node = document.getElementById('search-results');
  const q = searchTerm.trim();
  if (!q) {
    node.innerHTML = '<p class="empty">Введите артикул, название или тип изделия.</p>';
    return;
  }
  const terms = q.split(/\s+/).map(normalize).filter(Boolean);
  const hits = allItems.map(item => {
    const codes = [item.article, item.oem].filter(Boolean).map(normalize);
    const text = normalize([item.title, item.name, item.type_ru, db.groups[item.group].title,
      item.dimensions, item.article, item.oem, item.system].join(' '));
    const score = codes.includes(normalize(q)) ? 2 : terms.every(term => text.includes(term)) ? 1 : 0;
    return { score: terms.length ? score : 0, item };
  }).filter(hit => hit.score).sort((a, b) => b.score - a.score);
  node.innerHTML = hits.length ? '<p class="empty">' + countText(hits.length) + '</p>' +
    hits.map(({ item }) => '<a class="hit" href="#p/' + item.id + '">' + e(item.title) +
      (itemCode(item) ? '<span class="code">' + e(itemCode(item)) +
        (item.article && item.oem && item.article !== item.oem ? ' · OEM ' + e(item.oem) : '') + '</span>' : '') +
      '<small>' + e([item.system, item.dimensions].filter(Boolean).join(' · ')) + '</small></a>').join('') :
    '<p class="empty">Ничего не найдено. Проверьте артикул или введите название.</p>';
}

function openSearch() {
  showModal('search', 'Поиск по каталогу',
    '<input class="search-input" type="search" aria-label="Артикул, название или тип" ' +
    'placeholder="Артикул, название или тип" autocapitalize="off" value="' + e(searchTerm) +
    '"><div id="search-results" aria-live="polite"></div>');
  find();
}

function cartHtml() {
  const entries = Object.entries(cart);
  if (!entries.length) return '<p class="empty">Список пуст. Добавьте изделия из каталога.</p>';
  return entries.map(([id, value]) => {
    const item = db.items[id];
    return '<article class="cart-line"><a href="#p/' + id + '">' + e(item.title) +
      ' ' + codeSpan(item) + '</a>' +
      '<p class="caption">' + e([item.system, item.dimensions].filter(Boolean).join(' · ')) + '</p><div class="control">' +
      qty('Количество ' + (itemCode(item) || item.title), value, id) +
      '<button class="subaction" data-action="remove" data-id="' + id + '">Убрать</button></div></article>';
  }).join('') + '<button class="order" data-action="order-cart">Заказать список' + arrow + '</button>';
}

function order(entries) {
  const lines = entries.map(([id, count], index) => {
    const i = db.items[id];
    const codes = i.article && i.article === i.oem ? 'CLEVER/OEM ' + i.oem :
      [i.article && 'CLEVER ' + i.article, i.oem && 'OEM ' + i.oem].filter(Boolean).join(', ') ||
      '№ по каталогу ' + i.number;
    const dim = [i.dimensions, !i.sizes.length && i.size_label && i.size_label !== i.dimensions ? i.size_label : '']
      .filter(Boolean).join(' · ');
    return (index + 1) + '. ' + i.title + ' · ' + i.system +
      (dim ? ' · ' + dim : '') + ' · ' + codes + ' · ' + amount(count) + ' шт.';
  });
  orderDraft = 'Здравствуйте! Хочу заказать:\n\n' + lines.join('\n');
  const link = (name, url) =>
    '<a class="channel" href="' + e(url) + '" target="_blank" rel="noopener noreferrer">' + name + arrow + '</a>';
  const encoded = encodeURIComponent(orderDraft);
  const canPrefill = encoded.length < 16000;
  const suffix = canPrefill ? '?text=' + encoded : '';
  showModal('order', 'Заказать', '<label for="draft" class="spec-label">Текст заявки</label>' +
    '<textarea id="draft" class="draft" rows="5" readonly>' + e(orderDraft) + '</textarea>' +
    link('Telegram', db.telegram + suffix) + link('MAX', db.max) + link('WhatsApp', db.whatsapp + suffix) +
    '<button class="channel" data-action="copy-order">Скопировать заявку' + arrow + '</button>' +
    '<p class="note">' + (canPrefill ? 'Для MAX скопируйте текст и вставьте в чат.' :
      'Скопируйте список и вставьте в чат.') + ' <a href="' + db.tel + '">' + e(db.phone) +
    '</a></p><p id="feedback" class="feedback" role="status"></p>');
}

async function copyText(value) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try { await navigator.clipboard.writeText(value); return true; } catch (error) { /* Fallback for file: and older Safari. */ }
  }
  const element = document.createElement('textarea');
  element.value = value;
  element.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  element.readOnly = true;
  document.body.appendChild(element);
  element.select();
  element.setSelectionRange(0, value.length);
  let copied = false;
  try { copied = document.execCommand('copy'); } catch (error) { /* Handled by the calling view. */ }
  element.remove();
  return copied;
}

document.addEventListener('click', async event => {
  if (event.target === overlay) {
    closeModal();
    return;
  }
  const link = event.target.closest('a[href^="#"]');
  if (link && activeModal) closeModal();
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action } = button.dataset;
  if (action === 'search') openSearch();
  if (action === 'close') closeModal();
  if (action === 'cart') showModal('cart', 'Список заказа', cartHtml());
  if (action === 'filter') {
    const filter = filters.get(currentGroup) || {};
    filter[button.dataset.filter] = button.dataset.value;
    filters.set(currentGroup, filter);
    renderListing();
  }
  if (action === 'minus' || action === 'plus') {
    const control = button.closest('[data-qty]');
    const input = control.querySelector('input');
    input.value = amount(amount(input.value) + (action === 'plus' ? 1 : -1));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  if (action === 'add' && activeItem) {
    const id = activeItem.id;
    const value = amount(view.querySelector('[data-qty] input').value);
    cart[id] = amount((cart[id] || 0) + value);
    saveCart();
    status.textContent = 'Добавлено в список';
    button.textContent = 'Добавлено в список';
  }
  if (action === 'remove') {
    delete cart[button.dataset.id];
    saveCart();
    showModal('cart', 'Список заказа', cartHtml());
  }
  if (action === 'order' && activeItem) {
    order([[activeItem.id, view.querySelector('[data-qty] input').value]]);
  }
  if (action === 'order-cart' && Object.keys(cart).length) order(Object.entries(cart));
  if (action === 'copy-order') {
    const copied = await copyText(orderDraft);
    document.getElementById('feedback').textContent = copied ? 'Заявка скопирована.' : 'Выделите и скопируйте текст заявки.';
    if (!copied) document.getElementById('draft').select();
  }
  if (action === 'share') {
    const copied = await copyText(new URL(lastRoute + '.html', location.href).href);
    button.textContent = copied ? 'Ссылка скопирована' : 'Скопируйте адрес страницы';
    status.textContent = button.textContent;
  }
});

document.addEventListener('input', event => {
  if (event.target.matches('.search-input')) {
    searchTerm = event.target.value;
    find();
  }
});

document.addEventListener('change', event => {
  const control = event.target.closest('[data-qty]');
  if (control && event.target.matches('input')) {
    event.target.value = amount(event.target.value);
    if (control.dataset.qty) {
      cart[control.dataset.qty] = Number(event.target.value);
      saveCart();
    }
  }
});

document.addEventListener('keydown', event => {
  if (!activeModal) return;
  if (event.key === 'Escape') closeModal();
  if (event.key === 'Tab') {
    const controls = sheet.querySelectorAll('a[href], button, input, textarea');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if ((event.shiftKey && document.activeElement === first) ||
        (!event.shiftKey && document.activeElement === last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }
});

window.addEventListener('hashchange', route);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
route();
if (window.catalogSearchRequested) openSearch();
