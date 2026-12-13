'use strict';

const byId = id => document.getElementById(id);
const filters = byId('filters');
const views = document.querySelector('.views');
const cards = byId('cards');
const more = byId('more');
const DAY = 86400000;
const PAGE_SIZE = 9;
const { sources, icons, validItem, validIssue, dateOnly, shift, calendar } = NewsEditions;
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

function cleanRecords(records) {
  const valid = [];
  for (const item of records) {
    if (!validItem(item)) continue;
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

  link.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') show();
  });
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
  if (item.featured) {
    const topic = TOPIC_META[item.subject];
    const icon = document.createElement('img');
    icon.src = 'assets/reading/' + topic.id + '.webp';
    icon.alt = '';
    tag.replaceChildren(icon, topic.label);
    tag.classList.add('topic');
    addDiscussion(card, item);
  } else {
    const icon = icons[item.category];
    tag.classList.add(icon);
    tag.querySelector('use').setAttribute('href', 'assets/news/icons.svg#' + icon);
    tag.querySelector('span').textContent = item.category;
  }
  const date = card.querySelector('.date');
  date.append(item.organization + ' · ');
  if (item.featured) date.append(item.type + ' · ');
  if (item.date) {
    const time = document.createElement('time');
    time.dateTime = item.date;
    time.textContent = formatDate(item.date);
    date.append(item.date === item.published ? 'Published ' : 'Updated ', time);
  } else {
    date.append('Date unavailable');
  }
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

function filterItems() {
  const query = byId('query').value.trim().toLowerCase();
  const category = byId('category').value;
  const source = byId('source').value;
  const days = Number(byId('period').value);
  const searching = !!(query || category || source || days);
  const active = searching ? 'search' : mode;

  if (searching) {
    matches = items.filter(item =>
      (!category || item.category === category) && (!source || item.source === source) &&
      (!days || within(days, item)) &&
      [item.title, item.excerpt, item.organization, item.category, item.type, item.summary,
        item.featured && TOPIC_META[item.subject].label].filter(Boolean).join(' ').toLowerCase().includes(query)
    );
  } else {
    matches = active === 'weekly' ? weekly : active === 'recent' ? recent : items;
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
    heading.textContent = searching ? n + (n === 1 ? ' result' : ' results') + ' in the full collection' :
      'All updates · ' + n;
  }

  for (const id of ['weekly', 'recent']) {
    byId(id).setAttribute('aria-pressed', String(id === active));
  }
  byId('reset').hidden = !searching;
  byId('archive').hidden = active === 'archive' || searching;
  byId('notice').textContent = n ? '' : active === 'recent' ?
    'No updates in the last 14 days. Search the full collection for earlier articles.' :
    'No updates match these filters. Try a different search or clear the filters.';
  dismissDiscussion?.();
  cards.replaceChildren();
  nextPage();
}

function populateFilter(id, options) {
  const field = byId(id);
  const previous = field.value;
  field.length = 1;
  for (const [value, label] of options) field.add(new Option(label, value));
  if (options.some(([value]) => value === previous)) field.value = previous;
}

function prepare(data, now) {
  const editions = (Array.isArray(data.briefings) ? data.briefings : [])
    .filter(issue => validIssue(issue, TOPIC_META) && issue.date <= now.monday)
    .sort((a, b) => b.date.localeCompare(a.date));

  // Keep past questions with the exact source version they were written for.
  const picks = issue => issue.picks.map(item => ({ ...item, featured: true }));
  const features = editions.flatMap(picks);
  const other = [...editions.flatMap(issue => issue.related), ...data.items];
  const collection = cleanRecords([...features, ...other.map(item => ({ ...item, featured: false }))]);
  if (!collection.length) return false;

  clock = now;
  items = collection;
  edition = editions[0]?.date || '';
  weekly = edition ? cleanRecords(picks(editions[0])) : [];
  if (!edition && mode === 'weekly') mode = 'archive';
  recent = items.filter(item => within(14, item));
  byId('count').textContent = recent.length;
  byId('recent').setAttribute('aria-label', 'Latest updates, ' + recent.length + ' in the last 14 days');
  byId('weekly').hidden = !edition;
  byId('archive').textContent = 'Browse all ' + items.length + ' updates';
  byId('query').placeholder = 'Search all ' + items.length + ' updates…';
  populateFilter('category', [...new Set(items.map(item => item.category))].sort().map(c => [c, c]));
  populateFilter('source', Object.keys(sources).filter(id => items.some(i => i.source === id))
    .map(id => [id, sources[id][0]]));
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
byId('refine').addEventListener('click', () => {
  const options = byId('options');
  options.hidden = !options.hidden;
  byId('refine').setAttribute('aria-expanded', String(!options.hidden));
});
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
