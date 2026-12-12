'use strict';

const byId = id => document.getElementById(id);
const filters = byId('filters');
const views = document.querySelector('.views');
const cards = byId('cards');
const more = byId('more');
const DAY = 86400000;
const PAGE_SIZE = 9;
const sources = {
  phac: ['Public Health Agency of Canada', /^https:\/\/www\.canada\.ca\/en\/public-health\/news\//],
  hc: ['Health Canada', /^https:\/\/www\.canada\.ca\/en\/health-canada\/news\//],
  statcan: ['Statistics Canada', /^https:\/\/www(?:150)?\.statcan\.gc\.ca\/(?:n1\/)?daily-quotidien\//]
};
const icons = {
  'Surveillance': 'chart', 'Emerging issues': 'alert', 'Guidance': 'book',
  'Reports': 'file', 'Policy & programs': 'building', 'Announcements': 'megaphone'
};
let items = [];
let matches = [];

function dateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : '';
}

function formatDate(value, time = false) {
  return new Date(value).toLocaleDateString('en-CA', {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
    ...(time ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' } : {})
  });
}

function cleanRecords(records) {
  const valid = [];
  for (const item of records) {
    if (!item || typeof item.title !== 'string' || !item.title.trim() ||
        typeof item.source !== 'string' || !Object.hasOwn(sources, item.source) ||
        typeof item.url !== 'string' || !sources[item.source][1].test(item.url) ||
        typeof item.category !== 'string' || !Object.hasOwn(icons, item.category)) continue;

    const published = dateOnly(item.published);
    const updated = dateOnly(item.updated);
    const date = updated || published;
    valid.push({
      ...item, date, published,
      organization: sources[item.source][0],
      jurisdiction: typeof item.jurisdiction === 'string' ? item.jurisdiction : '',
      excerpt: typeof item.excerpt === 'string' ? item.excerpt : ''
    });
  }

  // A malformed or duplicated entry must never hide the rest of the snapshot.
  const seen = new Set();
  return valid.sort((a, b) => b.date.localeCompare(a.date)).filter(item => {
    const keys = [
      item.url.split(/[?#]/)[0].replace(/\/$/, ''),
      item.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), item.id
    ].filter(Boolean);
    const duplicate = keys.some(key => seen.has(key));
    keys.forEach(key => seen.add(key));
    return !duplicate;
  });
}

function describeRefresh(data) {
  const status = byId('freshness');
  const warning = byId('source-warning');
  const unavailable = Object.keys(sources).filter(id => data.sources?.[id]?.available === false);
  const timestamp = data.lastSuccessfulRefresh;
  const age = Date.now() - Date.parse(timestamp);
  const known = typeof timestamp === 'string' && dateOnly(timestamp.slice(0, 10)) &&
    Number.isFinite(age) && age >= 0;
  const stale = known && age >= 2 * DAY;
  status.hidden = !known && !data.items.length;
  status.classList.toggle('caution', !known || stale || unavailable.length > 0);
  status.textContent = known
    ? (stale ? 'Refresh overdue' : unavailable.length ? 'Saved feed' : 'Up to date') +
      '  ·  Last refreshed ' + formatDate(timestamp, true)
    : 'Last refresh unknown';
  warning.hidden = !unavailable.length;
  if (unavailable.length) {
    warning.textContent = unavailable.map(id => {
      const last = data.sources[id].lastSuccess;
      const saved = typeof last === 'string' && dateOnly(last.slice(0, 10)) && Number.isFinite(Date.parse(last));
      return sources[id][0] + ' could not be refreshed. ' +
        (saved ? 'Showing records saved ' + formatDate(last, true) + '.' : 'No saved records available.');
    }).join(' ');
  }
}

function makeCard(item) {
  const card = byId('card').content.firstElementChild.cloneNode(true);
  const icon = icons[item.category];
  const tag = card.querySelector('.tag');
  tag.classList.add(icon);
  tag.querySelector('use').setAttribute('href', 'assets/news/icons.svg#' + icon);
  tag.querySelector('span').textContent = item.category;
  const date = card.querySelector('.date');
  if (item.date) {
    const time = document.createElement('time');
    time.dateTime = item.date;
    time.textContent = formatDate(item.date);
    date.append(item.date === item.published ? 'Published ' : 'Updated ', time);
  } else {
    date.textContent = 'Date unavailable';
  }
  const link = card.querySelector('a');
  link.textContent = item.title;
  link.href = item.url;
  link.setAttribute('aria-label', item.title + ' (opens in a new tab)');
  card.querySelector('.excerpt').textContent = item.excerpt;
  card.querySelector('strong').textContent = item.organization;
  card.querySelector('.byline span').textContent = item.jurisdiction || 'Canada';
  return card;
}

function nextPage() {
  const start = cards.childElementCount;
  const batch = matches.slice(start, start + PAGE_SIZE).map(makeCard);
  cards.append(...batch);
  more.hidden = cards.childElementCount === matches.length;
  if (start) batch[0].querySelector('a').focus();
}

function filterItems() {
  const query = byId('query').value.trim().toLowerCase();
  const category = byId('category').value;
  const source = byId('source').value;
  const days = Number(byId('period').value);
  const cutoff = new Date(Date.now() - (days - 1) * DAY).toISOString().slice(0, 10);
  matches = items.filter(item =>
    (!category || item.category === category) && (!source || item.source === source) &&
    (!days || item.date >= cutoff) &&
    [item.title, item.excerpt, item.organization, item.category].join(' ').toLowerCase().includes(query)
  );
  byId('reset').hidden = !(query || category || source || days);
  byId('count').textContent = matches.length;
  byId('notice').textContent = matches.length ? '' : 'No updates match these filters. Try a different search or clear the filters.';
  cards.replaceChildren();
  nextPage();
}

async function loadNews() {
  const notice = byId('notice');
  byId('retry').hidden = true;
  notice.textContent = 'Loading updates…';
  try {
    const response = await fetch('content/news.json', { cache: 'no-cache', signal: AbortSignal.timeout?.(12000) });
    if (!response.ok) throw new Error('Feed unavailable');
    const feed = await response.json();
    if (!Array.isArray(feed?.items)) throw new Error('Invalid snapshot');
    items = cleanRecords(feed.items);
    describeRefresh(feed);
  } catch {
    notice.textContent = 'Updates could not be loaded. Try again or visit the official sources below.';
    byId('retry').hidden = false;
    return;
  }
  if (!items.length) {
    notice.textContent = 'No updates are available yet. Check back later or visit the official sources below.';
    byId('retry').hidden = false;
    return;
  }
  for (const category of [...new Set(items.map(i => i.category))].sort()) {
    byId('category').add(new Option(category, category));
  }
  for (const id of Object.keys(sources)) {
    if (items.some(i => i.source === id)) byId('source').add(new Option(sources[id][0], id));
  }
  filters.hidden = views.hidden = false;
  filterItems();
}

filters.addEventListener('submit', event => event.preventDefault());
filters.addEventListener('input', filterItems);
byId('reset').addEventListener('click', () => {
  filters.reset();
  filterItems();
  byId('query').focus();
});
views.addEventListener('click', event => {
  const selected = event.target.closest('button');
  if (!selected) return;
  for (const button of views.children) button.setAttribute('aria-pressed', button === selected);
  cards.classList.toggle('list', selected === views.lastElementChild);
});
byId('retry').addEventListener('click', loadNews);
more.addEventListener('click', nextPage);
loadNews();
