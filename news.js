'use strict';

const byId = id => document.getElementById(id);
const filters = byId('filters');
const views = document.querySelector('.views');
const cards = byId('cards');
const more = byId('more');
const DAY = 86400000;
const PAGE_SIZE = 9;
const ARCHIVE_DAYS = 90;
const subjectKeywords = {
  'health-promotion': 'health promotion chronic disease prevention',
  methods: 'population health epidemiology biostatistics research',
  communicable: 'infectious diseases'
};
const { sources, tiers, aliases, products, icons, validItem, hasDiscussion, validIssue, dateOnly, shift, calendar } = NewsEditions;
let items = [];
let weekly = [];
let recent = [];
let matches = [];
let mode = 'weekly';
let edition = '';
let clock;
let snapshot;

function formatDate(value, time = false) {
  return new Date(value).toLocaleDateString('en-CA', {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
    ...(time ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' } : {})
  });
}

function normalize(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function cleanRecords(records) {
  const valid = [];
  for (const item of records) {
    if (!validItem(item)) continue;
    const published = dateOnly(item.published);
    const updated = dateOnly(item.updated);
    const date = updated || published;
    if (!date || date > clock.today) continue;
    const organization = sources[item.source][0];
    const topic = Object.hasOwn(TOPIC_META, item.subject) ? TOPIC_META[item.subject] : null;
    const searchText = normalize([item.title, item.excerpt, item.summary, item.type, topic?.label,
      subjectKeywords[topic?.id], organization, aliases[item.source],
      item.url.includes('/mmwr/') && 'MMWR'].filter(Boolean).join(' '));
    valid.push({
      ...item, date, published,
      organization, topic, searchText,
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
  const stale = edition ? edition < clock.monday : known && age >= 2 * DAY;
  status.hidden = !known && !data.items.length;
  status.classList.toggle('caution', !known || stale || unavailable.length > 0);
  status.textContent = known
    ? (stale ? 'Refresh overdue' : unavailable.length ? 'Saved feed' : 'Up to date') +
      '  ·  Last refreshed ' + formatDate(timestamp, true)
    : 'Last refresh unknown';
  if (edition) {
    status.classList.toggle('caution', stale || unavailable.length > 0);
    status.textContent = stale ? 'Latest briefing available · ' + formatDate(edition) :
      'Mondays at 9 a.m. Eastern';
  }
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

let dismissDiscussion;
function addDiscussion(card, item) {
  card.append(byId('discussion').content.cloneNode(true));
  const button = card.querySelector('.talk');
  const panel = card.querySelector('.study');
  const link = card.querySelector('a');
  panel.id = 'discussion-' + cards.childElementCount;
  button.setAttribute('aria-controls', panel.id);
  panel.querySelector('.saq').textContent = item.saq;
  panel.querySelector('.oral').textContent = item.oral;

  let pinned = false;
  function close() {
    pinned = false;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (dismissDiscussion === close) dismissDiscussion = null;
  }
  function show() {
    if (dismissDiscussion !== close) dismissDiscussion?.();
    dismissDiscussion = close;
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    const rect = card.getBoundingClientRect();
    panel.classList.toggle('above', rect.bottom + panel.offsetHeight > innerHeight && rect.top > panel.offsetHeight);
  }

  for (const trigger of [link, button]) {
    trigger.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') show();
    });
  }
  link.addEventListener('focus', () => {
    if (link.matches(':focus-visible')) show();
  });
  button.addEventListener('click', () => {
    if (pinned) return close();
    pinned = true;
    show();
  });
  card.addEventListener('pointerleave', () => {
    if (!pinned && !link.matches(':focus-visible')) close();
  });
  card.addEventListener('focusout', event => {
    if (!card.contains(event.relatedTarget)) close();
  });
}

function makeCard(item) {
  const card = byId('card').content.firstElementChild.cloneNode(true);
  const tag = card.querySelector('.tag');
  if (item.topic) {
    const topic = item.topic;
    const icon = document.createElement('img');
    icon.src = 'assets/reading/' + topic.id + '.webp';
    icon.alt = '';
    tag.replaceChildren(icon, topic.label);
    tag.classList.add('topic');
  } else {
    const icon = icons[item.category];
    tag.classList.add(icon);
    tag.querySelector('use').setAttribute('href', 'assets/news/icons.svg#' + icon);
    tag.querySelector('span').textContent = item.category;
  }
  if (hasDiscussion(item)) addDiscussion(card, item);

  // A pick keeps its questions when it moves from gold to pine to the plain archive.
  const date = card.querySelector('.date');
  if (item.current || within(14, item)) {
    card.classList.add(item.current ? 'current-pick' : 'recent-update');
    const flag = document.createElement('span');
    flag.className = 'pick-label';
    flag.textContent = item.current ? 'This week' : 'Last 14 days';
    date.append(flag, ' ');
  }
  date.append(item.organization + ' · ');
  if (item.type) date.append(item.type + ' · ');
  const time = document.createElement('time');
  time.dateTime = item.date;
  time.textContent = formatDate(item.date);
  date.append(item.date === item.published ? 'Published ' : 'Updated ', time);
  const link = card.querySelector('a');
  link.textContent = item.title;
  link.href = item.url;
  link.setAttribute('aria-label', item.title + ' (opens in a new tab)');
  card.querySelector('.excerpt').textContent = item.featured ? item.summary : item.excerpt;
  return card;
}

function nextPage() {
  const start = cards.childElementCount;
  for (const item of matches.slice(start, start + PAGE_SIZE)) cards.append(makeCard(item));
  more.hidden = cards.childElementCount === matches.length;
  if (start) cards.children[start].querySelector('a').focus();
}

function within(days, item) {
  return item.date >= shift(clock.today, 1 - days) && item.date <= clock.today;
}

function setupSources() {
  const field = byId('source');
  for (const [name, ids] of Object.entries(tiers)) {
    const group = document.createElement('optgroup');
    group.label = name;
    for (const id of ids) {
      const label = sources[id][0] + (aliases[id] ? ' (' + aliases[id] + ')' : '');
      const option = new Option(label, id);
      option.dataset.name = label;
      group.append(option);
    }
    field.append(group);
  }
}

function updateCounts(results) {
  const counts = new Map();
  for (const item of results) counts.set(item.source, (counts.get(item.source) || 0) + 1);
  for (const option of byId('source').options) {
    if (option.value) option.textContent = option.dataset.name + ' · ' + (counts.get(option.value) || 0);
  }
}

function filterItems() {
  const query = normalize(byId('query').value);
  const words = query.split(' ').filter(Boolean);
  // A source acronym on its own is a lookup. For example, WHO is also a common word.
  const publisher = Object.keys(sources).find(id =>
    normalize(aliases[id] || sources[id][0]) === query ||
    (['cdc', 'epa'].includes(id) && id === query));
  const subject = byId('subject').value;
  const product = byId('product').value;
  const source = byId('source').value;
  const days = Number(byId('period').value);
  const searching = !!(words.length || subject || product || source || days !== ARCHIVE_DAYS);
  const active = searching ? 'archive' : mode;
  const results = items.filter(item =>
    (!subject || item.subject === subject) && (!product || item.type === product) &&
    within(days, item) && (publisher ? item.source === publisher :
      words.every(word => (' ' + item.searchText).includes(' ' + word)))
  );
  updateCounts(results);
  if (active === 'archive') {
    matches = source ? results.filter(item => item.source === source) : results;
  } else {
    matches = active === 'weekly' ? weekly : recent;
  }

  const n = matches.length;
  const heading = byId('heading');
  if (active === 'weekly') {
    const label = new Date(edition).toLocaleDateString('en-CA', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'
    });
    heading.textContent = label + ' · ' + n + (n === 1 ? ' pick' : ' picks');
  } else if (active === 'recent') {
    heading.textContent = 'Last 14 days · ' + formatDate(shift(clock.today, -13)) + ' – ' + formatDate(clock.today);
  } else {
    heading.textContent = n + (n === 1 ? ' result' : ' results') + ' · Last ' + days + ' days';
  }

  for (const id of ['weekly', 'recent', 'archive']) {
    byId(id).setAttribute('aria-pressed', String(id === active));
  }
  byId('reset').hidden = !searching;
  byId('notice').textContent = n ? '' : active === 'recent' ?
    'No updates in the last 14 days. Select All updates to browse the last 90 days.' :
    !items.length ? 'No updates in the last 90 days. Check the original sources for more recent publications.' :
    'No updates match these filters. Try a different search or clear the filters.';
  dismissDiscussion?.();
  cards.replaceChildren();
  nextPage();
}

function populateFilter(id, options) {
  const field = byId(id);
  for (const [value, label] of options) field.add(new Option(label, value));
}

function prepare(data, now) {
  const editions = (Array.isArray(data.briefings) ? data.briefings : [])
    .filter(issue => validIssue(issue, TOPIC_META) && issue.date <= now.monday)
    .sort((a, b) => b.date.localeCompare(a.date));

  // Keep past questions with the exact source version they were written for.
  clock = now;
  const picks = issue => issue.picks.map(item => ({ ...item, featured: true, current: issue.date === now.monday }));
  const features = editions.flatMap(picks);
  const other = [...editions.flatMap(issue => issue.related), ...data.items];
  const collection = cleanRecords([...features, ...other.map(item => ({ ...item, featured: false, current: false }))]);
  if (!collection.length) return false;

  items = collection.filter(item => within(ARCHIVE_DAYS, item));
  edition = editions[0]?.date || '';
  weekly = edition ? cleanRecords(picks(editions[0])) : [];
  if (!edition && mode === 'weekly') mode = 'archive';
  recent = items.filter(item => within(14, item));
  byId('count').textContent = recent.length;
  byId('recent').setAttribute('aria-label', 'Latest updates, ' + recent.length + ' in the last 14 days');
  byId('weekly').hidden = !edition;
  byId('query').placeholder = 'Search ' + items.length + ' updates…';
  describeRefresh(data);
  filters.hidden = false;
  filterItems();
  return true;
}

async function loadNews() {
  const notice = byId('notice');
  notice.textContent = 'Loading updates…';
  byId('retry').hidden = true;
  try {
    const response = await fetch('content/news.json', { cache: 'no-cache', signal: AbortSignal.timeout?.(12000) });
    if (!response.ok) throw new Error('Feed unavailable');
    const feed = await response.json();
    if (!Array.isArray(feed?.items)) throw new Error('Invalid snapshot');
    if (prepare(feed, calendar())) {
      snapshot = feed;
      return;
    }
    notice.textContent = 'No updates are available yet. Check back later or visit the official sources below.';
  } catch {
    notice.textContent = 'Updates could not be loaded. Try again or visit the official sources below.';
  }
  byId('retry').hidden = false;
}

// An open tab can cross midnight or the Monday release even while suspended.
async function checkCalendar() {
  if (!snapshot || document.hidden) return;
  const now = calendar();
  if (now.monday !== clock.monday) {
    prepare(snapshot, now);
    if (edition !== now.monday) await loadNews();
  } else if (now.today !== clock.today) {
    prepare(snapshot, now);
  }
}

function choose(collection) {
  mode = collection;
  filters.reset();
  filterItems();
}

for (const id of ['weekly', 'recent', 'archive']) {
  byId(id).addEventListener('click', () => {
    choose(id);
    if (id === 'archive') byId('query').focus();
  });
}
populateFilter('subject', Object.values(TOPIC_META).map(({ id, label }, index) => [id, (index + 1) + '. ' + label]));
populateFilter('product', products.map(type => [type, type]));
setupSources();
filters.addEventListener('submit', event => {
  event.preventDefault();
  mode = 'archive';
  filterItems();
});
filters.addEventListener('input', event => {
  // Explicitly widening a shorter date range should keep the archive open.
  if (event.target.id === 'period' && Number(event.target.value) === ARCHIVE_DAYS) mode = 'archive';
  filterItems();
});
byId('reset').addEventListener('click', () => {
  filters.reset();
  filterItems();
  byId('query').focus();
});
views.addEventListener('click', event => {
  const selected = event.target.closest('button');
  if (!selected) return;
  for (const button of views.children) button.setAttribute('aria-pressed', button === selected);
  cards.classList.toggle('list', selected.dataset.view === 'list');
});

const guide = byId('guide');
function openGuide() {
  guide.showModal();
  guide.scrollTop = 0;
}
byId('help').hidden = false;
byId('help').addEventListener('click', openGuide);
guide.addEventListener('close', () => {
  if (location.hash === '#guide') history.replaceState(null, '', location.pathname + location.search);
});
byId('example').addEventListener('click', () => {
  guide.close();
  filters.reset();
  byId('query').value = 'oral health';
  if (snapshot) {
    filterItems();
    byId('query').focus();
    byId('updates').scrollIntoView({ block: 'start' });
  }
});
if (location.hash === '#guide') {
  byId('help').focus({ preventScroll: true });
  openGuide();
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') dismissDiscussion?.();
});
byId('retry').addEventListener('click', loadNews);
more.addEventListener('click', nextPage);
document.addEventListener('visibilitychange', checkCalendar);
// Align the first check with the next minute, including at 09:00:00.
setTimeout(() => {
  checkCalendar();
  setInterval(checkCalendar, 60000);
}, 60000 - Date.now() % 60000);
loadNews();
