'use strict';
const $ = (id) => document.getElementById(id);
const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const key = 'career-nav-v1';
const today = () => new Date().toLocaleDateString('sv-SE');
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const regions = {
  1: 'Москва',
  2: 'Санкт-Петербург',
  3: 'Екатеринбург',
  4: 'Новосибирск',
  88: 'Казань',
  66: 'Нижний Новгород',
  113: '',
};
const groups = { core: 'Основной поиск', adjacent: 'Смежная роль', explore: 'Новая специализация' };
const platforms = [
  ['SuperJob', 'superjob.ru/vakansii'],
  ['Хабр', 'career.habr.com/vacancies'],
  ['Работа.ру', 'rabota.ru/vacancy'],
  ['Работа России', 'trudvsem.ru'],
  ['Авито', 'avito.ru'],
];
function hh(q) {
  let u = new URL('https://hh.ru/search/vacancy');
  u.searchParams.set('area', $('region').value);
  u.searchParams.set('text', q);
  u.searchParams.set('order_by', 'publication_time');
  for (const f of $('format').value.split(',').filter(Boolean)) u.searchParams.append('work_format', f);
  if (Number($('salary').value) > 0) u.searchParams.set('salary', $('salary').value);
  return u.href;
}
function external(q, site) {
  return (
    'https://yandex.ru/search/?text=' +
    encodeURIComponent('site:' + site + ' ' + q + ' ' + regions[$('region').value] + ' вакансии')
  );
}
function link(q, name, site) {
  return `<a ${site ? '' : 'class="hh"'} href="${esc(site ? external(q, site) : hh(q))}" target="_blank" rel="noopener noreferrer" title="${site ? 'Поиск по сайту через Яндекс' : 'Поиск на hh.ru'}">${esc(name)} ↗</a>`;
}
function allRoles() {
  return [...state.custom, ...defaults];
}
function cleanActivity(raw) {
  const out = {};
  for (const [k, v] of Object.entries(raw || {})) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v === 'object')
      out[k] = {
        viewed: Math.max(0, Math.min(999, Math.floor(Number(v.viewed) || 0))),
        companies: Math.max(0, Math.min(999, Math.floor(Number(v.companies) || 0))),
      };
  }
  return out;
}

function activity(date) {
  return state.activity[date] || { viewed: 0, companies: 0 };
}
function sentCount(date) {
  return state.apps.filter((a) => a.sent === date).length;
}

const statuses = [
  'К рассмотрению',
  'Отклик отправлен',
  'Ответ HR',
  'Собеседование',
  'Оффер',
  'Отказ',
  'Закрыта',
];
const prefs = { region: '1', format: 'ON_SITE,HYBRID', salary: '100000', priority: 'all', onlyfav: false };
const form = $('form'),
  fields = form.elements;
const blank = () => ({ apps: [], favs: [], custom: [], prefs: { ...prefs }, activity: {} });
let state = blank(),
  scope = 'all',
  editing = null,
  timer,
  blocked = false;
function normalize(s) {
  if (
    !s ||
    !['apps', 'favs', 'custom'].every((k) => Array.isArray(s[k])) ||
    !s.apps.every(
      (a) =>
        a &&
        typeof a.id === 'string' &&
        typeof a.role === 'string' &&
        typeof a.company === 'string' &&
        statuses.includes(a.status) &&
        ['url', 'salary', 'sent', 'note'].every((k) => a[k] == null || typeof a[k] === 'string'),
    ) ||
    !s.custom.every(
      (r) =>
        r &&
        typeof r.id === 'string' &&
        typeof r.name === 'string' &&
        typeof r.q === 'string' &&
        Object.hasOwn(groups, r.group),
    ) ||
    !s.favs.every((f) => typeof f === 'string') ||
    new Set(s.apps.map((a) => a.id)).size !== s.apps.length
  )
    throw Error('Invalid data');
  const configured = { ...prefs };
  for (const k in prefs) {
    const v = s.prefs?.[k];
    if (k === 'onlyfav') configured[k] = v === true;
    else if (k === 'salary') {
      if (/^\d{0,9}$/.test(String(v))) configured[k] = String(v);
    } else if (Array.from($(k).options).some((o) => o.value === v)) configured[k] = v;
  }
  return {
    apps: s.apps.map((a) => ({ ...a, sent: a.status === statuses[0] ? '' : a.sent || '' })),
    custom: s.custom,
    favs: [...new Set(s.favs)],
    prefs: configured,
    activity: cleanActivity(s.activity),
  };
}
function warning(message) {
  $('warning').hidden = false;
  $('warning').textContent = message;
}
try {
  const raw = localStorage.getItem(key);
  if (raw) state = normalize(JSON.parse(raw));
} catch {
  blocked = true;
  warning('Не удалось прочитать данные. Хранилище не будет перезаписано. Сохрани изменения в JSON.');
}
function save() {
  if (blocked) return;
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    warning('Браузер не сохранил изменения. Сделай резервную копию JSON.');
  }
}
function toast(message) {
  clearTimeout(timer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  timer = setTimeout(() => ($('toast').hidden = true), 2600);
}

const norm = (s) =>
  String(s || '')
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ');
function canonical(raw) {
  try {
    const u = new URL(raw);
    if (!['http:', 'https:'].includes(u.protocol)) return '';
    const hhId = /(^|\.)hh\.ru$/i.test(u.hostname) && u.pathname.match(/^\/vacancy\/(\d+)/);
    if (hhId) return 'hh/' + hhId[1];
    const mirror =
      /(^|\.)dreamjob\.ru$/i.test(u.hostname) && u.pathname.match(/^\/employers\/\d+\/vakansii\/(\d+)/);
    if (mirror) return 'hh/' + mirror[1];
    for (const p of [...u.searchParams.keys()]) if (/^utm_|^hhtm/i.test(p)) u.searchParams.delete(p);
    u.hash = '';
    return u.href.replace(/\/$/, '');
  } catch {
    return '';
  }
}
function findExisting(item, ignore) {
  return state.apps.find(
    (a) =>
      a.id !== ignore &&
      ((canonical(item.url) &&
        [canonical(item.url), canonical(item.alt)].includes(canonical(a.url)) &&
        canonical(a.url)) ||
        ((!item.url || !a.url) &&
          norm(a.role) === norm(item.role) &&
          norm(a.company) === norm(item.company))),
  );
}
function applyPrefs() {
  for (const k in prefs)
    if (k === 'onlyfav') $(k).checked = state.prefs[k];
    else $(k).value = state.prefs[k];
}
function summary() {
  return ['region', 'format']
    .map((k) => $(k).selectedOptions[0].textContent)
    .concat(
      Number($('salary').value) > 0
        ? 'от ' + Number($('salary').value).toLocaleString('ru-RU') + ' ₽'
        : 'Любая зарплата',
    )
    .join(' · ');
}
function externalLink(url, label) {
  return canonical(url)
    ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + ' ↗</a>'
    : '';
}
function row(title, right) {
  return '<div class="row"><span>' + title + '</span>' + right + '</div>';
}
function renderDay() {
  const d = today(),
    v = activity(d);
  $('date').textContent = new Date().toLocaleDateString('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  $('tasks').innerHTML = [
    ['viewed', 'Просмотреть вакансии', v.viewed, 10],
    ['sent', 'Отправить отклики', sentCount(d), 3],
    ['companies', 'Изучить компанию', v.companies, 1],
  ]
    .map(
      ([k, title, n, goal]) =>
        '<div class="task"><div><div class="line"><span>' +
        title +
        '</span><b>' +
        n +
        ' / ' +
        goal +
        '</b></div><progress aria-label="' +
        title +
        '" max="' +
        goal +
        '" value="' +
        Math.min(n, goal) +
        '"></progress></div>' +
        (k === 'sent'
          ? '<button data-sent>Записать</button>'
          : '<div class="counter"><button data-minus="' +
            k +
            '" aria-label="' +
            title +
            ' минус один" ' +
            (!n ? 'disabled' : '') +
            '>−</button><button data-plus="' +
            k +
            '" aria-label="' +
            title +
            ' плюс один">+</button></div>') +
        '</div>',
    )
    .join('');
  renderSummary();
  const active = state.apps.filter((a) => !['Закрыта', 'Отказ', 'Оффер'].includes(a.status));
  const todo = active.filter((a) => a.note?.trim() || a.status === statuses[0]).slice(0, 4);
  $('next').innerHTML =
    todo
      .map((a) =>
        row(
          '<b>' + esc(a.company) + '</b><small>' + esc(a.note || a.role) + '</small>',
          '<button class="text" data-edit="' + esc(a.id) + '">Открыть</button>',
        ),
      )
      .join('') ||
    '<div class="empty"><b>Пока нет запланированных шагов</b><p>Сохрани интересную вакансию или добавь заметку в трекере.</p><a class="btn" href="#travel">Выбрать вакансию →</a></div>';
  $('prefsummary').textContent = 'hh.ru · ' + summary();
  const favs = allRoles().filter((r) => state.favs.includes(r.id));
  const quick = [...new Set([...favs, ...[0, 1, 4, 26, 27].map((i) => defaults[i])])].slice(0, 5);
  $('quick').innerHTML = quick.map((r) => row(esc(r.name), link(r.q, 'hh.ru'))).join('');
  $('pipeline').innerHTML = statuses
    .map(
      (st, i) =>
        '<button class="row text" data-stage="' +
        i +
        '">' +
        st +
        '<b>' +
        state.apps.filter((x) => x.status === st).length +
        '</b></button>',
    )
    .join('');
  $('week').innerHTML =
    '<div class="row"><b>День</b><span>Просмотры</span><span>Отклики</span></div>' +
    Array.from({ length: 7 }, (_, i) => {
      const day = new Date();
      day.setDate(day.getDate() - i);
      const date = day.toLocaleDateString('sv-SE');
      return (
        '<div class="row"><span>' +
        day.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) +
        '</span><span>' +
        activity(date).viewed +
        '</span><b>' +
        sentCount(date) +
        '</b></div>'
      );
    }).join('');
}
// Public feed and private tracker share no storage or credentials.
const feedKey = 'career-open-positions-v1';
const buckets = { urgent: 'Срочно', profile: 'По профилю', growth: 'На вырост' };
const roleNames = new Map(defaults.map((r) => [r.id, r.name]));
roleNames.set('extra', 'Технические и другие роли');
let feed = null,
  feedError = false,
  refreshing = false,
  lastFetch = 0,
  groupFilter = 'all';
const mskDate = (at = new Date()) => new Date(at).toLocaleDateString('sv-SE', { timeZone: 'Europe/Moscow' });
const shortDate = (iso) => iso.split('-').reverse().join('.');
function parseFeed(raw) {
  const https = (s) =>
    typeof s === 'string' &&
    /^https:\/\//.test(s) &&
    !!canonical(s) &&
    !new URL(s).username &&
    !new URL(s).password;
  const date = (s) =>
    typeof s === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
  if (
    !raw ||
    typeof raw.updatedAt !== 'string' ||
    !Number.isFinite(Date.parse(raw.updatedAt)) ||
    !Array.isArray(raw.checkedRoleIds) ||
    !Array.isArray(raw.jobs) ||
    raw.jobs.length > 50
  )
    throw Error('Invalid feed');
  const keys = new Set(),
    jobs = [];
  for (const j of raw.jobs) {
    if (
      !j ||
      !['role', 'company', 'area', 'mode', 'note', 'fit', 'roleId'].every(
        (k) => typeof j[k] === 'string' && j[k].trim(),
      ) ||
      !Object.hasOwn(buckets, j.group) ||
      !https(j.url) ||
      (j.alt && !https(j.alt)) ||
      !date(j.checked) ||
      (j.published && !date(j.published)) ||
      (j.salary != null && typeof j.salary !== 'string')
    )
      throw Error('Invalid vacancy');
    const urls = [canonical(j.url), canonical(j.alt)].filter(Boolean);
    if (urls.some((k) => keys.has(k))) continue;
    urls.forEach((k) => keys.add(k));
    jobs.push(j);
  }
  return {
    updatedAt: raw.updatedAt,
    checkedRoleIds: [...new Set(raw.checkedRoleIds.filter((k) => roleNames.has(k) && k !== 'extra'))],
    jobs,
  };
}
function validJobs() {
  return feed?.jobs.filter((j) => Date.parse(mskDate()) - Date.parse(j.checked) <= 7 * 86400000) || [];
}
function travelJob(j) {
  return j.travel === true || j.roleId.startsWith('travel-');
}
function stamp() {
  if (!feed) return feedError ? 'Лента недоступна. Попробуй обновить позже.' : 'Загружаю вакансии…';
  const when = new Date(feed.updatedAt);
  const date = when.toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Moscow',
  });
  const age = Date.now() - when.getTime();
  return (
    (feedError ? 'Сохранённая копия · ' : age > 25 * 3600000 ? 'Обновление задерживается · ' : 'Обновлено ') +
    date +
    ' мск'
  );
}
function renderSummary() {
  $('fresh').textContent = stamp();
  $('feedCount').textContent = feed
    ? validJobs().filter((j) => !findExisting(j)).length + ' вне трекера →'
    : 'Открыть →';
  $('explore').textContent =
    'Смотреть вакансии' + (feed ? ' (' + validJobs().filter(travelJob).length + ')' : '') + ' →';
}
function vacancyCard(j) {
  const a = findExisting(j),
    url = new URL(j.url);
  const idx = feed.jobs.indexOf(j);
  const source = url.hostname.replace(/^www\./, '');
  const label = j.published ? 'Опубликовано ' + shortDate(j.published) : 'Проверено ' + shortDate(j.checked);
  return `<article class="panel offer"><div class="line"><span class="tag ${j.group === 'growth' ? 'explore' : j.group === 'urgent' ? 'adjacent' : ''}">${buckets[j.group]}</span><small>${label}</small></div>
 <h2>${esc(j.role)}</h2><strong>${esc(j.company)}</strong>
 <p class="meta">${esc(j.area)} · ${esc(j.mode)}<br>${esc(j.salary || 'Зарплата не указана')}</p>
 <p>${esc(j.fit)}</p><p class="risk"><b>До отклика</b> ${esc(j.note)}</p>
 <div class="line source">${externalLink(j.url, source)}${j.alt ? externalLink(j.alt, 'Ещё источник') : ''}</div>
 ${a ? '<button data-edit="' + esc(a.id) + '">В трекере · ' + esc(a.status) + '</button>' : '<button data-save="' + idx + '" class="primary">＋ Сохранить в трекер</button>'}</article>`;
}
function chipCounts(container, filter, selected) {
  for (const b of $(container).children) {
    const k = b.dataset.scope || b.dataset.bucket;
    b.setAttribute('aria-pressed', selected === k);
    b.dataset.label ||= b.textContent;
    b.textContent = b.dataset.label + ' · ' + filter(k).length;
  }
}
function emptyList() {
  return (
    '<p class="panel">' +
    (!feed
      ? stamp()
      : !validJobs().length
        ? 'Нет актуальных вакансий. Можно продолжить поиск в каталоге.'
        : 'Сейчас нет совпадений. Попробуй другие фильтры.') +
    ' <a href="#roles">К профессиям →</a></p>'
  );
}
function office(j) {
  return !/не указан|уточнить|только удал/i.test(j.mode) && /офис|гибрид|на месте/i.test(j.mode);
}
function renderTravel() {
  $('asof').textContent = stamp();
  const list = validJobs().filter(travelJob);
  const filtered = (k) =>
    list.filter(
      (j) =>
        ({
          all: true,
          new: !findExisting(j),
          moscow: office(j) && /^Москва(?:$|[ ,·])/i.test(j.area),
          now: j.group !== 'growth',
          growth: j.group === 'growth',
        })[k],
    );
  chipCounts('chips', filtered, scope);
  $('offers').innerHTML = filtered(scope).map(vacancyCard).join('') || emptyList();
  $('more').innerHTML = travelRoles.map((r) => link(r.q, r.name)).join('');
}
function renderFeed() {
  $('feedStamp').textContent = stamp();
  $('coverage').textContent = feed
    ? 'В день обновления проверено направлений: ' +
      feed.checkedRoleIds.length +
      ' из ' +
      defaults.length +
      '.'
    : '';
  const q = norm($('feedSearch').value);
  const list = validJobs().filter(
    (j) =>
      (!$('unseen').checked || !findExisting(j)) &&
      (!$('onsite').checked || office(j)) &&
      (!$('direction').value || $('direction').value === j.roleId) &&
      (!q || norm([j.company, j.role, j.area, j.fit, j.note, roleNames.get(j.roleId)].join(' ')).includes(q)),
  );
  const filtered = (k) => list.filter((j) => k === 'all' || j.group === k);
  chipCounts('buckets', filtered, groupFilter);
  $('feedCards').innerHTML = filtered(groupFilter).map(vacancyCard).join('') || emptyList();
}
function updateVisibleFeed() {
  if (current() === 'dashboard') renderSummary();
  if (current() === 'travel') renderTravel();
  if (current() === 'feed') renderFeed();
}
async function refreshFeed() {
  if (refreshing) return;
  refreshing = true;
  lastFetch = Date.now();
  const button = $('refresh');
  button.disabled = true;
  button.textContent = 'Проверяю…';
  const ctl = new AbortController(),
    timeout = setTimeout(() => ctl.abort(), 12000);
  try {
    const response = await fetch('./vacancies.json', {
      cache: 'no-store',
      credentials: 'omit',
      signal: ctl.signal,
    });
    if (!response.ok) throw Error('Network');
    const next = parseFeed(await response.json());
    if (feed && Date.parse(next.updatedAt) < Date.parse(feed.updatedAt)) throw Error('Old response');
    feed = next;
    feedError = false;
    try {
      localStorage.setItem(feedKey, JSON.stringify(feed));
    } catch {}
  } catch {
    feedError = true;
  } finally {
    clearTimeout(timeout);
    refreshing = false;
    button.disabled = false;
    button.textContent = 'Обновить ленту';
    updateVisibleFeed();
  }
}
function setupFeed() {
  try {
    feed = parseFeed(JSON.parse(localStorage.getItem(feedKey)));
  } catch {}
  for (const [k, name] of roleNames) $('direction').add(new Option(name, k));
  for (const k of ['feedSearch', 'direction', 'onsite', 'unseen']) $(k).oninput = renderFeed;
  $('refresh').onclick = refreshFeed;
  $('feedReset').onclick = () => {
    $('feedSearch').value = '';
    $('direction').value = '';
    $('onsite').checked = false;
    $('unseen').checked = false;
    groupFilter = 'all';
    renderFeed();
  };
  const check = () => {
    if (!document.hidden && Date.now() - lastFetch >= 300000) refreshFeed();
  };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', refreshFeed);
  setInterval(check, 300000);
  refreshFeed();
}

function renderRoles() {
  const query = norm($('query').value),
    all = allRoles();
  const roles = all.filter(
    (r) =>
      (!query || norm([r.name, r.sector, r.desc, r.q].join(' ')).includes(query)) &&
      ($('priority').value === 'all' || r.group === $('priority').value) &&
      (!$('onlyfav').checked || state.favs.includes(r.id)),
  );
  $('summary').textContent = 'Фильтры hh.ru · ' + summary();
  $('count').textContent = 'Показано ' + roles.length + ' из ' + all.length;
  $('rolegrid').innerHTML =
    roles
      .map((r) => {
        const fav = state.favs.includes(r.id);
        return `<article class="panel card"><div class="line"><span class="tag ${r.group}">${groups[r.group]}</span><button class="star text" data-fav="${esc(r.id)}" aria-label="Избранное, ${esc(r.name)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button></div>
 <h2>${esc(r.name)}</h2><small>${esc(r.sector)}</small><p>${esc(r.desc)}</p>
 <div class="bottom">${link(r.q, 'Найти на hh.ru')}<details><summary>Другие сайты</summary><div class="actions">${platforms.map(([name, site]) => link(r.q, name, site)).join('')}</div></details></div>
 ${state.custom.includes(r) ? '<button class="text danger" data-remove="' + esc(r.id) + '">Удалить запрос</button>' : ''}</article>`;
      })
      .join('') || '<p>Ничего не найдено. Измени запрос или сбрось фильтры.</p>';
}
function renderSectors() {
  $('sectorgrid').innerHTML = sectors
    .map(
      ([title, group, desc, companies, queries], i) =>
        `<article class="panel card"><div><span class="tag">${group}</span></div><h2>${title}</h2><p>${desc}</p>
 <div class="actions">${
   i
     ? queries
         .split('|')
         .map((q) => link(q, q))
         .join('')
     : '<a class="btn primary" href="#travel">Вакансии в туризме →</a>'
 }</div>
 <details><summary>Работодатели на hh.ru</summary><div class="actions">${companies
   .split('|')
   .map((q) => link(q, q))
   .join('')}</div></details></article>`,
    )
    .join('');
}
function options(selected) {
  return statuses
    .map((s) => '<option ' + (selected === s ? 'selected' : '') + '>' + s + '</option>')
    .join('');
}
function renderApps() {
  const q = norm($('search').value),
    stage = $('stage').value;
  const filtered = state.apps.filter(
    (a) => (!stage || a.status === stage) && norm([a.company, a.role, a.note, a.url].join(' ')).includes(q),
  );
  $('daily').textContent = 'Отклики сегодня · ' + sentCount(today()) + ' / 3';
  $('found').textContent = 'Показано ' + filtered.length + ' из ' + state.apps.length;
  $('apps').innerHTML =
    filtered
      .map(
        (a) => `<article class="panel app">
 <div><h2>${esc(a.role)}</h2><strong>${esc(a.company)}</strong><small>${esc(a.salary) || 'Зарплата не указана'}</small></div>
 <div><span class="tag">${a.status}</span><small>${a.sent ? 'Отклик ' + esc(a.sent.split('-').reverse().join('.')) : 'Без даты отклика'}</small></div>
 <p>${esc(a.note) || 'Добавь следующий шаг'}</p><div class="actions">${externalLink(a.url, 'Вакансия')}
 <button data-edit="${esc(a.id)}">Изменить</button>${a.status === statuses[0] ? '<button class="primary" data-applied="' + esc(a.id) + '">Я откликнулся</button>' : ''}</div></article>`,
      )
      .join('') ||
    '<div class="panel empty">' +
      (state.apps.length
        ? 'Совпадений нет. <button data-clear>Показать все</button>'
        : '<b>Здесь будут сохранённые вакансии и отклики</b><p>Добавь вакансию по ссылке или выбери из подборки.</p><a class="btn" href="#travel">К подборке →</a>') +
      '</div>';
}
const pages = {
  dashboard: renderDay,
  feed: renderFeed,
  roles: renderRoles,
  sectors: renderSectors,
  tracker: renderApps,
  travel: renderTravel,
};
function current() {
  return Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';
}
function render() {
  const p = current();
  document.querySelectorAll('main>section').forEach((el) => (el.hidden = el.id !== p));
  document.querySelectorAll('nav a').forEach((el) => {
    if (el.hash === '#' + p) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
  $('total').textContent = state.apps.length;
  document.title = $(p).querySelector('h1').textContent + ' · Career Workspace';
  pages[p]();
}
function resetTracker(stage = '') {
  $('search').value = '';
  $('stage').value = stage;
}
function commit(message) {
  save();
  render();
  if (message) toast(message);
}
function updateDate() {
  const status = fields.status.value;
  fields.sent.disabled = status === statuses[0];
  fields.sent.required = status === statuses[1];
  if (fields.sent.disabled) fields.sent.value = '';
  if (fields.sent.required && !fields.sent.value) fields.sent.value = today();
}
function edit(a = {}, sent = false) {
  editing = a.id || null;
  form.reset();
  $('error').textContent = '';
  $('heading').textContent = editing ? 'Изменить вакансию' : sent ? 'Записать отклик' : 'Новая вакансия';
  $('delete').hidden = !editing;
  for (const k of ['role', 'company', 'salary', 'url', 'note', 'sent']) fields[k].value = a[k] || '';
  fields.status.value = sent ? statuses[1] : a.status || statuses[0];
  fields.sent.max = today();
  updateDate();
  $('editor').showModal();
}
fields.status.innerHTML = options();
fields.status.onchange = updateDate;
form.onsubmit = (e) => {
  e.preventDefault();
  const a = Object.fromEntries(new FormData(form));
  for (const k in a) a[k] = a[k].trim();
  if (!a.role || !a.company) {
    $('error').textContent = 'Укажи должность и компанию.';
    return;
  }
  if (a.url && !canonical(a.url)) {
    $('error').textContent = 'Нужна ссылка с https:// или http://';
    return;
  }
  const duplicate = findExisting(a, editing);
  if (duplicate) {
    $('error').textContent =
      'Уже в трекере · ' + duplicate.company + ' · ' + duplicate.role + ' · ' + duplicate.status;
    return;
  }
  a.sent = a.sent || '';
  if (editing && !state.apps.some((x) => x.id === editing)) {
    $('error').textContent = 'Запись удалена в другой вкладке.';
    return;
  }
  if (editing)
    Object.assign(
      state.apps.find((x) => x.id === editing),
      a,
    );
  else state.apps.unshift({ ...a, id: id() });
  $('editor').close();
  resetTracker();
  if (current() !== 'tracker' && !editing) location.hash = 'tracker';
  commit('Вакансия сохранена');
};
$('delete').onclick = () => {
  if (editing && confirm('Удалить эту вакансию из трекера?')) {
    state.apps = state.apps.filter((x) => x.id !== editing);
    $('editor').close();
    commit('Вакансия удалена');
  }
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if ('add' in d) edit();
  if ('close' in d) $('editor').close();
  if ('sent' in d) edit({}, true);
  if ('edit' in d) edit(state.apps.find((a) => a.id === d.edit));
  if ('applied' in d)
    edit(
      state.apps.find((a) => a.id === d.applied),
      true,
    );
  if ('bucket' in d) {
    groupFilter = d.bucket;
    renderFeed();
  }
  if ('scope' in d) {
    scope = d.scope;
    renderTravel();
  }
  if ('stage' in d) {
    resetTracker(statuses[d.stage]);
    location.hash = 'tracker';
  }
  if ('clear' in d) {
    resetTracker();
    renderApps();
  }
  if ('save' in d) {
    const j = feed?.jobs[d.save];
    if (!j) return;
    if (findExisting(j)) return;
    const { role, company, url, salary = '', note } = j;
    state.apps.unshift({ role, company, url, salary, note, id: id(), status: statuses[0], sent: '' });
    resetTracker();
    commit('В трекере · К рассмотрению');
  }
  if (d.plus || d.minus) {
    const k = d.plus || d.minus,
      date = today(),
      v = activity(date);
    v[k] = Math.max(0, Math.min(999, v[k] + (d.plus ? 1 : -1)));
    state.activity[date] = v;
    commit();
  }
  if (d.fav) {
    const k = d.fav;
    state.favs = state.favs.includes(k) ? state.favs.filter((x) => x !== k) : [...state.favs, k];
    commit();
  }
  if (d.remove && confirm('Удалить свой запрос?')) {
    state.custom = state.custom.filter((r) => r.id !== d.remove);
    state.favs = state.favs.filter((k) => k !== d.remove);
    commit();
  }
  if ('custom' in d) {
    const q = prompt('Своя поисковая фраза')?.trim();
    if (!q) return;
    if (allRoles().some((r) => norm(r.q) === norm(q))) {
      toast('Этот запрос уже есть');
      return;
    }
    state.custom.unshift({
      id: 'c' + id(),
      name: q,
      q,
      sector: 'Мой запрос',
      desc: 'Сохранённая поисковая фраза',
      group: 'explore',
    });
    Object.assign(state.prefs, { onlyfav: false, priority: 'all' });
    applyPrefs();
    $('query').value = '';
    commit('Запрос добавлен');
  }
});
$('stage').innerHTML = '<option value="">Все статусы</option>' + options();
$('stage').onchange = $('search').oninput = renderApps;
$('clear').onclick = () => {
  resetTracker();
  renderApps();
};
$('query').oninput = renderRoles;
$('reset').onclick = () => {
  state.prefs = { ...prefs };
  applyPrefs();
  $('query').value = '';
  commit();
};
for (const k in prefs)
  $(k).oninput = () => {
    state.prefs[k] = k === 'onlyfav' ? $(k).checked : $(k).value;
    save();
    renderRoles();
  };
function download(name, content, type) {
  const u = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
$('export').onclick = () => {
  const quote = (s) =>
    '"' +
    String(s ?? '')
      .replace(/^[=+\-@]/, "'$&")
      .replace(/"/g, '""') +
    '"';
  download(
    'job_applications.csv',
    '\ufeff' +
      [
        ['Должность', 'Компания', 'Ссылка', 'Зарплата', 'Статус', 'Следующий шаг', 'Дата отклика'],
        ...state.apps.map((a) => [a.role, a.company, a.url, a.salary, a.status, a.note, a.sent]),
      ]
        .map((r) => r.map(quote).join(';'))
        .join('\r\n'),
    'text/csv;charset=utf-8',
  );
};
$('backup').onclick = () =>
  download('career_backup.json', JSON.stringify(state, null, 2), 'application/json');
$('restore').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const restored = normalize(JSON.parse(await file.text()));
    if (confirm('Заменить текущие данные копией? В ней вакансий: ' + restored.apps.length + '.')) {
      state = restored;
      blocked = false;
      applyPrefs();
      resetTracker();
      $('query').value = '';
      $('warning').hidden = true;
      commit('Копия загружена');
    }
  } catch {
    alert('Не удалось прочитать копию. Данные не изменены.');
  } finally {
    e.target.value = '';
  }
};
window.addEventListener('hashchange', () => {
  if ($('editor').open) $('editor').close();
  render();
  window.scrollTo(0, 0);
});
window.addEventListener('storage', (e) => {
  if (e.key !== key || !e.newValue) return;
  try {
    const updated = normalize(JSON.parse(e.newValue));
    if ($('editor').open) {
      $('error').textContent = 'Данные изменились в другой вкладке. Проверь запись перед сохранением.';
    }
    state = updated;
    applyPrefs();
    render();
  } catch {
    blocked = true;
    warning('Не удалось прочитать изменения из другой вкладки. Сохрани копию JSON.');
  }
});
let lastDay = today();
setInterval(() => {
  if (lastDay !== today()) {
    lastDay = today();
    render();
  }
}, 30000);
applyPrefs();
setupFeed();
render();
