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

const RU_TO_EN_KEY = {
  'й':'q','ц':'w','у':'e','к':'r','е':'t','н':'y','г':'u','ш':'i','щ':'o','з':'p',
  'ф':'a','ы':'s','в':'d','а':'f','п':'g','р':'h','о':'j','л':'k','д':'l',
  'я':'z','ч':'x','с':'c','м':'v','и':'b','т':'n','ь':'m'
};
const EN_TO_RU_KEY = Object.fromEntries(Object.entries(RU_TO_EN_KEY).map(([r, l]) => [l, r]));
const LOOKALIKE_TO_RU = { a:'а', e:'е', o:'о', p:'р', c:'с', x:'х', k:'к', m:'м', t:'т', h:'н', y:'у', b:'в' };
const LOOKALIKE_TO_EN = { 'а':'a','е':'e','о':'o','р':'p','с':'c','х':'x','к':'k','м':'m','т':'t','н':'h','у':'y','в':'b' };

const SYSTEM_ALIASES = {
  osstem: ['osstem','ос','остем','астем','остэм','астэм','остемм','осстем','осстэм','ostem','ostemm'],
  dentium: ['dentium','дентиум','дентум','дэнтиум','суперлайн','superline','имплантиум','implantium','sl'],
  straumann: ['straumann','штрауман','штрауманн','штравман','страуман','страуманн','штраум','strauman','iti','bl','blx','tl','nc','rc','бл','блх','тл','нц','рц'],
  'nobel-biocare': ['nobel','biocare','нобель','нобел','нобелбиокеар','нобельбиокеар','актив','active','реплейс','replace','коннекал','conical','трилоб','trilobe','нп','рп','вп','np','rp','wp'],
  megagen: ['megagen','мегаген','мегаджен','мегажен','эниридж','anyridge','эниван','anyone'],
  astra: ['astra','astratech','астра','астратек','астратэк','ev','tx'],
  bego: ['bego','бего','бэго','semados','семадос'],
  adin: ['adin','адин','адын','touareg','туарег'],
  neo: ['neo','neobiotech','нео','необиотек','необайотек'],
  mis: ['mis','мис','мисс','seven','севен','c1','с1','m4','м4'],
  'alpha-bio': ['alphabio','alpha','альфа','альфабио','abt','абт'],
  dio: ['dio','дио','uf','уф'],
  'b-b': ['bb','b&b','биэндби','бэндб','бб'],
  anthogyr: ['anthogyr','антожир','антогир','axiom','аксиом'],
  cortex: ['cortex','кортекс','кортэкс'],
  icx: ['icx','ицх','айсикс','исикс','айсиэкс'],
  sic: ['sic','сик','сиц'],
  neodent: ['neodent','неодент','неодэнт','gm','гм','грандморс'],
  ankylos: ['ankylos','анкилос','анкилоз'],
  snucone: ['snucone','снукон','снюкон','снуконе'],
  riellens: ['riellens','риелленс','риленс'],
  sg: ['sg','сг'],
  universal: ['universal','юниверсал','универсал','универсальный']
};

const TYPE_GROUPS = [
  { id: 'mu', label: 'Мультиюниты', types: ['straight-multiunits','angled-multiunits'], muBoost: true,
    aliases: ['мю','мульти','мультик','мультики','мультиюнит','мультиюниты','мультиюнита','multiunit','multiunits','multi','mu'] },
  { id: 'healing', label: 'Формирователи десны', types: ['healing'],
    aliases: ['фдм','формик','формики','формирователь','формирователи','формировательдесны','healing','хилинг','десны'] },
  { id: 'tibase', label: 'Титановые основы', types: ['ti-bases','ti-bases-mu','ti-bases-level-unconfirmed'],
    aliases: ['тибейз','тибейс','тибаза','тибазы','тиоснова','титановаяоснова','основа','основы','основание','основания','tibase','tibases','base','база'] },
  { id: 'blank', label: 'Титановые заготовки', types: ['ti-blanks'],
    aliases: ['премилл','премил','премилы','премиллы','заготовка','заготовки','тизаготовка','premill','premilled','blank','blanks','бланк','бланки'] },
  { id: 'scanbody', label: 'Сканбоди', types: ['scanbodies','scanbodies-mu'],
    aliases: ['сканбоди','скан','сканмаркер','сканмаркеры','маркер','scanbody','scanbodies','scan'] },
  { id: 'transfer', label: 'Трансферы', types: ['open-transfers','closed-transfers','disposable-transfers','transfers-generic','open-transfers-mu','closed-transfers-mu','transfers-generic-mu','closed-transfers-level-unconfirmed'],
    aliases: ['трансфер','трансферы','оттискной','оттискные','оттиск','копинг','ложка','transfer','transfers','coping','pickup'] },
  { id: 'analog', label: 'Аналоги', types: ['analogs','analogs-mu'],
    aliases: ['аналог','аналоги','лабораторный','реплика','реплики','analog','analogs','replica','гипсовый'] },
  { id: 'cap', label: 'Защитные колпачки', types: ['caps','caps-mu'],
    aliases: ['колпачок','колпачки','колпак','колпаки','защитный','заживляющий','cap','caps','protective'] },
  { id: 'temp', label: 'Временные абатменты', types: ['temporary-abutments','temporary-abutments-mu'],
    aliases: ['временный','временные','времянка','цилиндр','temporary','temp'] },
  { id: 'abutment', label: 'Абатменты', types: ['straight-abutments','angled-abutments','ball-abutments','temporary-abutments','temporary-abutments-mu'],
    aliases: ['абатмент','абатменты','абатмант','abutment','abutments'] },
  { id: 'locator', label: 'Локаторы', types: ['locators'],
    aliases: ['локатор','локаторы','locator','locators'] },
  { id: 'ball', label: 'Шаровидные абатменты', types: ['ball-abutments'],
    aliases: ['шаровидный','шаровидные','шарик','ball'] },
  { id: 'screw', label: 'Винты', types: ['screws','screws-mu','screws-level-unconfirmed','transfer-screws-mu'],
    aliases: ['винт','винты','винтик','screw','screws'] },
  { id: 'cover', label: 'Винты-заглушки', types: ['cover-screws'],
    aliases: ['заглушка','заглушки','винтзаглушка','coverscrew','cover'] },
  { id: 'driver', label: 'Отвёртки', types: ['drivers','drivers-mu'],
    aliases: ['отвертка','отвертки','ключ','ключи','драйвер','driver','drivers','screwdriver'] },
  { id: 'holder', label: 'Оттискодержатели', types: ['impression-holders','impression-holders-mu'],
    aliases: ['оттискодержатель','оттискодержатели','держатель','holder'] },
  { id: 'pos', label: 'Позиционеры', types: ['positioning-aids'],
    aliases: ['позиционер','позиционеры','positioner'] },
  { id: 'ring', label: 'Направляющие кольца', types: ['guide-rings'],
    aliases: ['кольцо','кольца','направляющее','ring'] },
  { id: 'box', label: 'Боксы для инструментов', types: ['instrument-boxes'],
    aliases: ['бокс','боксы','кассета','box'] }
];

const MODIFIER_ALIASES = [
  { id: 'angled', label: 'угловой', aliases: ['угловой','угловые','угловых','угл','angled','angle'], test: e => e.isAngled },
  { id: 'straight', label: 'прямой', aliases: ['прямой','прямые','прямых','прям','straight'], test: e => e.isStraight },
  { id: 'open', label: 'открытая ложка', aliases: ['открытая','открытый','открытые','откр','open','pickup'], test: e => e.type.includes('open-transfers') },
  { id: 'closed', label: 'закрытая ложка', aliases: ['закрытая','закрытый','закрытые','закр','closed'], test: e => e.type.includes('closed-transfers') },
  { id: 'mini', label: 'Mini', aliases: ['mini','мини'], test: e => e.rawText.includes('mini') },
  { id: 'regular', label: 'Regular', aliases: ['regular','регуляр','рег'], test: e => e.rawText.includes('regular') },
  { id: 'hex', label: 'Hex', aliases: ['hex','гекс','шестигранник'], test: e => e.rawText.includes('шестигранник') && !e.rawText.includes('без шестигранника') },
  { id: 'nonhex', label: 'Non-Hex', aliases: ['nonhex','нонгекс'], test: e => e.rawText.includes('без шестигранника') },
  { id: 'd3', label: '3D', aliases: ['3d','3д'], test: e => /\b3d\b/i.test(e.rawText) }
];

const PHRASE_JOINS = [
  [/скан[\s-]+боди/g, 'сканбоди'], [/ти[\s-]+бейз/g, 'тибейз'], [/ти[\s-]+бейс/g, 'тибейс'],
  [/ти[\s-]+баз[аы]?/g, 'тибаза'], [/титанов[а-я]+\s+основ[а-я]+/g, 'титановаяоснова'],
  [/альфа[\s-]+био/g, 'альфабио'], [/alpha[\s-]+bio/g, 'alphabio'],
  [/астра[\s-]+т[еэ]к/g, 'астратек'], [/astra[\s-]+tech/g, 'astratech'],
  [/нобел[ья]?\s+биокеар/g, 'нобельбиокеар'], [/nobel\s+biocare/g, 'nobel'],
  [/би\s+энд\s+би/g, 'биэндби'], [/б\s*&\s*б/g, 'бб'],
  [/винт[\s-]+заглушк[аи]?/g, 'винтзаглушка'], [/non[\s-]+hex/g, 'nonhex'],
  [/pre[\s-]*mill(?:ed)?/g, 'premill'], [/ti[\s-]+base/g, 'tibase'],
  [/формировател[ьяи]+\s+десны/g, 'формировательдесны'],
  [/без\s+шестигранник[а]?/g, 'nonhex']
];

const QUICK_EXAMPLES = [
  'Osstem мю 17', 'Дентиум формик 4,5', 'Штрауман тибаза',
  'Нобель сканбоди', 'TSMA 5030', 'Мегаген аналог'
];

function flipLayout(word, map) {
  let out = '';
  let changed = false;
  for (const ch of word) {
    if (map[ch]) { out += map[ch]; changed = true; } else { out += ch; }
  }
  return changed ? out : '';
}

function fixMixedScript(word) {
  const hasCyr = /[а-я]/.test(word);
  const hasLat = /[a-z]/.test(word);
  if (!(hasCyr && hasLat)) return word;
  const cyrCount = (word.match(/[а-я]/g) || []).length;
  const latCount = (word.match(/[a-z]/g) || []).length;
  const map = cyrCount >= latCount ? LOOKALIKE_TO_RU : LOOKALIKE_TO_EN;
  return word.replace(/[a-zа-я]/g, ch => map[ch] || ch);
}

function dlDist(a, b, maxD) {
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > maxD) return maxD + 1;
  const d = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) d[i][0] = i;
  for (let j = 0; j <= lb; j++) d[0][j] = j;
  for (let i = 1; i <= la; i++) {
    let rowMin = maxD + 1;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, d[i - 2][j - 2] + 1);
      }
      d[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxD) return maxD + 1;
  }
  return d[la][lb];
}

function canonNum(str) {
  const n = parseFloat(String(str).replace(',', '.'));
  return Number.isFinite(n) ? String(n) : '';
}

function extractNumbers(text) {
  const set = new Set();
  const matches = String(text).match(/\d+(?:[.,]\d+)?/g) || [];
  for (const m of matches) {
    const c = canonNum(m);
    if (c) set.add(c);
  }
  return set;
}

const searchIndex = allItems.map(item => {
  const groupTitle = (db.groups[item.group] && db.groups[item.group].title) || '';
  const rawJoined = [item.system, item.title, item.name, item.type_ru, groupTitle,
    item.dimensions, item.size_label, item.line, item.platform, item.direction,
    item.article, item.oem].filter(Boolean).join(' ').toLowerCase().replace(/ё/g, 'е');
  const codes = [item.article, item.oem].filter(Boolean).map(normalize);
  const words = (rawJoined.match(/[a-zа-я0-9]+/g) || []);
  const nums = extractNumbers([item.dimensions, item.size_label, item.name].filter(Boolean).join(' '));
  const angles = new Set();
  for (const m of rawJoined.matchAll(/(\d+(?:[.,]\d+)?)\s*°/g)) {
    const c = canonNum(m[1]);
    if (c) angles.add(c);
  }
  return {
    item,
    sysSlug: item.system_slug,
    type: item.type,
    codes,
    rawText: rawJoined,
    normText: normalize(rawJoined),
    words,
    nums,
    angles,
    isMU: item.level === 'МЮ' || item.type.includes('multiunit') || item.type.endsWith('-mu'),
    isAngled: item.direction === 'Угловой' || item.type.includes('angled'),
    isStraight: item.direction === 'Прямой' || item.type.includes('straight')
  };
});

function matchAliasList(token, aliases) {
  const variants = [token];
  const toEn = flipLayout(token, RU_TO_EN_KEY);
  const toRu = flipLayout(token, EN_TO_RU_KEY);
  if (toEn) variants.push(toEn);
  if (toRu) variants.push(toRu);

  for (const v of variants) {
    if (aliases.includes(v)) return { kind: v === token ? 'exact' : 'layout', alias: v };
  }
  for (const v of variants) {
    if (v.length >= 2) {
      const pref = aliases.find(a => a.startsWith(v) && (v.length >= 3 || a === v || a.length <= 6));
      if (pref) return { kind: 'prefix', alias: pref };
    }
  }
  for (const v of variants) {
    if (v.length >= 4) {
      const maxD = v.length >= 7 ? 2 : 1;
      for (const a of aliases) {
        if (a.length >= 4 && dlDist(v, a, maxD) <= maxD) {
          return { kind: 'fuzzy', alias: a };
        }
      }
    }
  }
  return null;
}

function parseQuery(raw) {
  let clean = String(raw).toLowerCase().replace(/ё/g, 'е').trim();
  const fullCode = normalize(clean);
  for (const [re, rep] of PHRASE_JOINS) clean = clean.replace(re, rep);
  const rawTokens = clean.split(/[\s/;]+/).filter(Boolean).map(t => fixMixedScript(t.replace(/^[øØ]/, '')));

  const parsed = [];
  const hints = [];
  let hadCorrection = false;
  let detectedSystem = '';
  const detectedTypes = [];

  for (const rawTok of rawTokens) {
    const tok = rawTok.replace(/^[.,-]+|[.,-]+$/g, '');
    if (!tok) continue;

    // 1. Numeric / size token (e.g. 4,5 / 3мм / 17° / h3 / gh4.5 / d4.5)
    const numMatch = tok.match(/^(?:gh|g\/h|ah|a\/h|h|d|l|ø)?(\d+(?:[.,]\d+)?)(?:мм|mm|°|гр)?$/i);
    if (numMatch && !/^[a-zа-я]{2,}\d{3,}/.test(tok)) {
      const num = canonNum(numMatch[1]);
      parsed.push({ kind: 'num', raw: tok, num, isAngle: /°|гр/.test(tok) || ['15','17','25','30'].includes(num) });
      hints.push(/°|гр/.test(tok) ? num + '°' : num);
      continue;
    }

    // 2. System alias / fuzzy / layout
    let sysHit = null;
    for (const [slug, aliases] of Object.entries(SYSTEM_ALIASES)) {
      if (!db.systems[slug]) continue;
      const m = matchAliasList(tok, aliases);
      if (m && (!sysHit || (m.kind === 'exact' && sysHit.kind !== 'exact'))) {
        sysHit = { slug, ...m };
        if (m.kind === 'exact') break;
      }
    }
    // 3. Type alias / fuzzy / layout
    let typeHit = null;
    for (const grp of TYPE_GROUPS) {
      const m = matchAliasList(tok, grp.aliases);
      if (m && (!typeHit || (m.kind === 'exact' && typeHit.kind !== 'exact'))) {
        typeHit = { grp, ...m };
        if (m.kind === 'exact') break;
      }
    }
    // 4. Modifier alias
    let modHit = null;
    for (const mod of MODIFIER_ALIASES) {
      const m = matchAliasList(tok, mod.aliases);
      if (m && (m.kind === 'exact' || m.kind === 'layout' || (m.kind === 'fuzzy' && tok.length >= 5))) {
        modHit = { mod, ...m };
        break;
      }
    }

    // Prefer exact match if both system and type matched (e.g. 'ос' -> Osstem)
    if (sysHit && (!typeHit || sysHit.kind === 'exact' || (sysHit.kind === 'prefix' && typeHit.kind === 'fuzzy'))) {
      const sysLabel = db.systems[sysHit.slug].label;
      if (!detectedSystem) detectedSystem = sysHit.slug;
      parsed.push({ kind: 'system', raw: tok, slug: sysHit.slug, matchKind: sysHit.kind,
        lineHint: ['bl','blx','tl','nc','rc','ev','tx','gm','c1','m4','sl','np','rp','wp','uf',
          'бл','блх','тл','нц','рц','нп','рп','вп','гм','с1','м4','уф',
          'эниридж','anyridge','эниван','anyone','актив','active','реплейс','replace','суперлайн','superline'].includes(sysHit.alias) ? sysHit.alias : '' });
      if (sysHit.kind !== 'exact' || normalize(tok) !== normalize(sysLabel)) hadCorrection = true;
      if (!hints.includes(sysLabel)) hints.push(sysLabel);
      continue;
    }
    if (typeHit) {
      detectedTypes.push(typeHit.grp);
      parsed.push({ kind: 'type', raw: tok, grp: typeHit.grp, matchKind: typeHit.kind });
      if (typeHit.kind !== 'exact' || tok !== typeHit.grp.label.toLowerCase()) hadCorrection = true;
      if (!hints.includes(typeHit.grp.label)) hints.push(typeHit.grp.label);
      continue;
    }
    if (modHit) {
      parsed.push({ kind: 'mod', raw: tok, mod: modHit.mod, matchKind: modHit.kind });
      if (modHit.kind !== 'exact') hadCorrection = true;
      if (!hints.includes(modHit.mod.label)) hints.push(modHit.mod.label);
      continue;
    }

    // 5. Fallback general text / article token (with layout variants)
    const variants = [normalize(tok)];
    const flEn = flipLayout(tok, RU_TO_EN_KEY);
    const flRu = flipLayout(tok, EN_TO_RU_KEY);
    if (flEn) variants.push(normalize(flEn));
    if (flRu) variants.push(normalize(flRu));
    parsed.push({ kind: 'text', raw: tok, norm: normalize(tok), variants: variants.filter(Boolean) });
  }
  return { fullCode, parsed, hints, hadCorrection, detectedSystem, detectedTypes };
}

function smartSearch(raw) {
  const q = String(raw || '').trim();
  if (!q) return { hits: [], hints: [], hadCorrection: false, detectedSystem: '' };
  const { fullCode, parsed, hints, hadCorrection, detectedSystem, detectedTypes } = parseQuery(q);
  const hasMuOnly = detectedTypes.length === 1 && detectedTypes[0].id === 'mu';
  const hasMuAndOther = detectedTypes.length > 1 && detectedTypes.some(g => g.id === 'mu');

  const scored = [];
  for (const entry of searchIndex) {
    let score = 0;
    let matchedCount = 0;

    // Direct article / OEM match (highest priority)
    if (fullCode.length >= 3) {
      if (entry.codes.includes(fullCode)) {
        score += 1200;
        matchedCount = parsed.length;
      } else if (entry.codes.some(c => c.startsWith(fullCode))) {
        score += 650;
        matchedCount = parsed.length;
      } else if (fullCode.length >= 4 && entry.codes.some(c => c.includes(fullCode))) {
        score += 420;
        matchedCount = parsed.length;
      }
    }

    if (score === 0) {
      for (const tok of parsed) {
        if (tok.kind === 'system') {
          if (entry.sysSlug === tok.slug) {
            score += tok.matchKind === 'exact' ? 220 : tok.matchKind === 'prefix' ? 180 : 150;
            if (tok.lineHint) {
              const lh = tok.lineHint.replace('блх','blx').replace('бл','bl').replace('тл','tl')
                .replace('нц','nc').replace('рц','rc').replace('нп','np').replace('рп','rp').replace('вп','wp')
                .replace('гм','gm').replace('с1','c1').replace('м4','m4').replace('уф','uf')
                .replace('эниридж','anyridge').replace('эниван','anyone').replace('актив','active')
                .replace('реплейс','replace').replace('суперлайн','superline');
              if (entry.words.includes(lh) || entry.rawText.includes(lh)) score += 90;
            }
            matchedCount++;
          }
        } else if (tok.kind === 'type') {
          if (tok.grp.types.includes(entry.type)) {
            score += 210;
            if (hasMuOnly && (entry.type === 'straight-multiunits' || entry.type === 'angled-multiunits')) score += 60;
            matchedCount++;
          } else if (tok.grp.muBoost && entry.isMU) {
            score += hasMuAndOther ? 180 : 95;
            matchedCount++;
          }
        } else if (tok.kind === 'mod') {
          if (tok.mod.test(entry)) {
            score += 130;
            matchedCount++;
          }
        } else if (tok.kind === 'num') {
          if (entry.angles.has(tok.num) && tok.isAngle) {
            score += 160;
            matchedCount++;
          } else if (entry.nums.has(tok.num)) {
            score += 135;
            matchedCount++;
          } else if (entry.codes.some(c => c.includes(tok.num.replace('.', '')))) {
            score += 75;
            matchedCount++;
          }
        } else if (tok.kind === 'text') {
          if (tok.variants.some(v => v && entry.codes.some(c => c.includes(v)))) {
            score += 240;
            matchedCount++;
          } else if (tok.variants.some(v => v && entry.normText.includes(v))) {
            score += 120;
            matchedCount++;
          } else if (tok.norm.length >= 4) {
            const maxD = tok.norm.length >= 7 ? 2 : 1;
            if (entry.words.some(w => w.length >= 4 && dlDist(tok.norm, w, maxD) <= maxD)) {
              score += 70;
              matchedCount++;
            }
          }
        }
      }
    }

    if (score > 0) {
      // Tie-breaker: популярные ключевые типы и карточки с фото и артикулом выше при равном счёте.
      if (entry.type === 'straight-multiunits' || entry.type === 'angled-multiunits') score += 12;
      else if (entry.type === 'healing' || entry.type.startsWith('ti-bases')) score += 9;
      else if (entry.type.includes('transfers') || entry.type.startsWith('scanbodies')) score += 7;
      if (entry.codes.length) score += 4;
      if (entry.item.image) score += 3;
      scored.push({ score, matchedCount, item: entry.item });
    }
  }

  const totalTokens = Math.max(1, parsed.length);
  let hits = scored.filter(h => h.matchedCount >= totalTokens);
  if (!hits.length && totalTokens >= 2) {
    hits = scored.filter(h => h.matchedCount >= totalTokens - 1);
  }
  hits.sort((a, b) => b.matchedCount - a.matchedCount || b.score - a.score);
  return { hits, hints, hadCorrection, detectedSystem };
}

function find() {
  const node = document.getElementById('search-results');
  const q = searchTerm.trim();
  if (!q) {
    const chips = QUICK_EXAMPLES.map(ex =>
      '<button type="button" class="search-chip" data-action="quick-search" data-query="' + e(ex) + '">' + e(ex) + '</button>'
    ).join('');
    node.innerHTML = '<p class="empty">Ищите по артикулу, системе, сленгу или размеру:</p>' +
      '<div class="search-chips">' + chips + '</div>';
    return;
  }
  const { hits, hints, hadCorrection, detectedSystem } = smartSearch(q);
  const sysObj = detectedSystem && db.systems[detectedSystem];
  const sysJump = sysObj ? ' <a class="search-sys-jump" href="#' + e(detectedSystem) + '">Открыть ' + e(sysObj.label) + ' →</a>' : '';
  const hintBar = hits.length && (hadCorrection || sysObj) && hints.length ?
    '<div class="search-hint"' + (sysObj ? ' style="--sys-accent:' + e(sysObj.color) + ';--sys-tint:' + e(sysObj.tint) + '"' : '') +
    '>Показано: <b>' + e(hints.join(' · ')) + '</b>' + sysJump + '</div>' : '';
  const shown = hits.slice(0, 60);
  const countLabel = hits.length > shown.length ?
    countText(hits.length) + ' (показаны первые ' + shown.length + ')' : countText(hits.length);
  node.innerHTML = hits.length ? hintBar + '<p class="empty">' + countLabel + '</p>' +
    shown.map(({ item }) => '<a class="hit" href="#p/' + item.id + '">' + e(item.title) +
      (itemCode(item) ? '<span class="code">' + e(itemCode(item)) +
        (item.article && item.oem && item.article !== item.oem ? ' · OEM ' + e(item.oem) : '') + '</span>' : '') +
      '<small>' + e([item.system, item.dimensions].filter(Boolean).join(' · ')) + '</small></a>').join('') :
    '<p class="empty">Ничего не найдено. Попробуйте систему, тип детали или артикул (например: «остем мю 17» или «TSMA5030»).</p>';
}

function openSearch() {
  showModal('search', 'Поиск по каталогу',
    '<input class="search-input" type="search" aria-label="Артикул, система, сленг или размер" ' +
    'placeholder="Например: остем мю 17, формик 4,5, TSMA5030" autocapitalize="off" value="' + e(searchTerm) +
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
  if (action === 'quick-search') {
    searchTerm = button.dataset.query || '';
    const input = sheetBody.querySelector('.search-input');
    if (input) { input.value = searchTerm; input.focus(); }
    find();
  }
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
