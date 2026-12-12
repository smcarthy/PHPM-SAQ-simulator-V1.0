'use strict';

const byId = id => document.getElementById(id);
const topics = Object.values(TOPIC_META);
const levels = Array.from(byId('level').options).slice(1).map(option => option.value);
const list = byId('readings');
const drawer = byId('browse');
const savedFilter = byId('saved');
const pageSize = 9;
// Use the script's cache key for the matching guide data, even under a GitHub Pages subpath.
const collectionUrl = 'content/reading.json' + new URL(document.currentScript.src).search;
const storageKey = 'phpm.reading.saved.v1';

let selected = 'all';
let readings = [];
let matches = [];
let saved = new Set();
let canStore = true;

function readBookmarks() {
  try {
    const ids = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(ids)) saved = new Set(ids.filter(id => readings.some(book => book.id === id)));
  } catch {
    canStore = false;
  }
}

function updateSavedCount() {
  byId('saved-count').textContent = saved.size;
  byId('saved-tip').hidden = canStore && savedFilter.getAttribute('aria-pressed') !== 'true';
  if (!canStore) byId('saved-tip').textContent = 'Browser storage unavailable. Bookmarks last until you leave this page.';
}

function toggleBookmark(book, button) {
  if (saved.has(book.id)) saved.delete(book.id);
  else saved.add(book.id);
  if (canStore) {
    try {
      localStorage.setItem(storageKey, JSON.stringify([...saved]));
    } catch {
      canStore = false;
    }
  }
  updateSavedCount();
  if (savedFilter.getAttribute('aria-pressed') === 'true') {
    const index = matches.indexOf(book);
    showMatches(list.childElementCount);
    const next = list.children[index] || list.lastElementChild;
    (next?.querySelector('.save') || savedFilter).focus();
  } else {
    button.setAttribute('aria-pressed', saved.has(book.id));
  }
}

function isSource(url) {
  return typeof url === 'string' && /^https:\/\/[^\s/]+\//.test(url);
}

function rotationTopic(book) {
  return TOPIC_META[book.rotation || book.subjects[0]];
}

function practiceLink(topic) {
  const link = document.createElement('a');
  link.href = 'applied-exam.html#practice-' + topic.id;
  link.textContent = topic.rotation;
  link.setAttribute('aria-label', topic.rotation + ' — Start Practising, ' + topic.label);
  return link;
}

// Ignore incomplete records and never interpolate resource data into HTML.
function isReading(book) {
  return book && ['id', 'title', 'publisher', 'focus', 'quick', 'saq', 'oral'].every(
    key => typeof book[key] === 'string' && book[key].trim()
  ) && /^[a-z0-9-]+$/.test(book.id) && isSource(book.url) &&
    (book.quickUrl === undefined || isSource(book.quickUrl)) &&
    ['PDF', 'Website'].includes(book.format) && Number.isInteger(book.year) &&
    (book.rotation === undefined || Object.hasOwn(TOPIC_META, book.rotation)) &&
    levels.includes(book.level) && Array.isArray(book.subjects) && book.subjects.length &&
    book.subjects.every(id => Object.hasOwn(TOPIC_META, id));
}

function card(book) {
  const node = byId('reading').content.firstElementChild.cloneNode(true);
  const get = selector => node.querySelector(selector);
  const topic = TOPIC_META[book.subjects[0]];
  node.style.setProperty('--subject', topic.color);
  node.dataset.subject = topic.id;
  get('.book use').setAttribute('href', 'assets/reading/covers.svg#' + topic.id);
  get('.level').textContent = book.level;
  get('.level').dataset.priority = levels.indexOf(book.level);
  get('.topic').textContent = topic.label;
  get('.title').textContent = book.title;
  get('.title').href = get('.open').href = book.url;
  get('.open').setAttribute('aria-label', 'Open resource in a new tab — ' + book.title);
  const year = book.yearType ? book.yearType + ' ' + book.year : book.year;
  get('.citation').textContent = [book.publisher, book.format, year, book.edition].filter(Boolean).join(' · ');

  const bookmark = get('.save');
  bookmark.setAttribute('aria-label', 'Save ' + book.title);
  bookmark.setAttribute('aria-pressed', saved.has(book.id));
  bookmark.addEventListener('click', () => toggleBookmark(book, bookmark));

  const notes = get('.notes');
  notes.id = 'guide-' + book.id;
  const rotation = rotationTopic(book);
  const when = get('.when');
  when.append(practiceLink(rotation));
  if (rotation.id !== topic.id) when.append(' · ', practiceLink(topic));
  const quick = get('.quick');
  quick.href = book.quickUrl || book.url;
  for (const field of ['focus', 'quick', 'saq', 'oral']) get('.' + field).textContent = book[field];
  const related = book.subjects.slice(1);
  if (related.length) get('.also').textContent = 'Also relevant to ' + related.map(id => TOPIC_META[id].label).join(' · ');

  const expand = get('.expand');
  expand.setAttribute('aria-label', 'Study guide for ' + book.title);
  expand.setAttribute('aria-controls', notes.id);
  expand.addEventListener('click', () => {
    notes.hidden = !notes.hidden;
    expand.setAttribute('aria-expanded', !notes.hidden);
  });
  return node;
}

function addReadings(amount) {
  const start = list.childElementCount;
  const batch = matches.slice(start, start + amount).map(card);
  list.append(...batch);
  byId('more').hidden = list.childElementCount >= matches.length;
  if (start) batch[0].querySelector('.title').focus();
}

function normalize(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[-–]/g, ' ');
}

function showMatches(amount = pageSize) {
  const level = byId('level').value;
  const query = normalize(byId('query').value.trim());
  const words = query.split(/\s+/);
  const savedOnly = savedFilter.getAttribute('aria-pressed') === 'true';
  const filtered = selected !== 'all' || level || query;
  matches = readings.filter(book =>
    (selected === 'all' || book.subjects.includes(selected)) &&
    (!level || book.level === level) && (!savedOnly || saved.has(book.id)) &&
    words.every(word => word.length === 2 ? book.searchText.split(/\W+/).includes(word) : book.searchText.includes(word))
  );
  byId('clear').hidden = !filtered;
  byId('count').textContent = matches.length;
  byId('count').setAttribute('aria-label', matches.length + (matches.length === 1 ? ' reading' : ' readings'));
  byId('notice').textContent = '';
  if (!matches.length) {
    byId('notice').textContent = savedOnly && !saved.size
      ? 'Your saved list is empty. Turn off Saved and use a bookmark to add a reading.'
      : 'No readings match. Try another keyword or clear the filters.';
  }
  list.replaceChildren();
  addReadings(amount);
}

function chooseSubject(id) {
  selected = id;
  for (const button of byId('subjects').children) {
    button.setAttribute('aria-pressed', button.dataset.id === id);
  }
  drawer.querySelector('span').textContent = id === 'all' ? 'Browse by subject' : TOPIC_META[id].label;
  drawer.setAttribute('aria-expanded', 'false');
  if (drawer.offsetWidth) drawer.focus();
}

function buildSubjects() {
  topics.forEach((topic, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.id = topic.id;
    button.style.setProperty('--subject', topic.color);
    const image = document.createElement('img');
    image.src = 'assets/reading/' + topic.id + '.webp';
    image.width = image.height = 42;
    image.alt = '';
    const label = document.createElement('span');
    label.textContent = (index + 1) + '. ' + topic.label;
    button.append(image, label);
    button.addEventListener('click', () => {
      chooseSubject(topic.id);
      showMatches();
    });
    byId('subjects').append(button);
  });
  chooseSubject('all');
}

async function loadCollection() {
  const notice = byId('notice');
  byId('retry').hidden = true;
  notice.textContent = 'Loading the reading collection…';
  try {
    const response = await fetch(collectionUrl, { signal: AbortSignal.timeout?.(12000) });
    if (!response.ok) throw new Error('Collection unavailable');
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error('Invalid collection');
    const seen = new Set();
    for (const book of data) {
      if (!isReading(book) || seen.has(book.id)) continue;
      seen.add(book.id);
      book.searchText = normalize([book.title, book.publisher, book.format, book.year, book.edition,
        rotationTopic(book).rotation, book.focus, book.quick, book.saq, book.oral,
        book.keywords, ...book.subjects.map(id => TOPIC_META[id].label),
        book.subjects.includes('methods') ? 'population health epidemiology' : '',
        book.subjects.includes('health-promotion') ? 'health promotion chronic diseases' : ''
      ].join(' '));
      readings.push(book);
    }
    if (!readings.length) throw new Error('Empty collection');
  } catch {
    notice.textContent = 'We couldn’t load the reading collection. Check your connection and try again.';
    byId('retry').hidden = false;
    return;
  }

  readBookmarks();
  updateSavedCount();
  buildSubjects();
  document.querySelector('aside').hidden = byId('filters').hidden = savedFilter.hidden = false;
  showMatches();
}

byId('help').hidden = false;
byId('help').addEventListener('click', () => byId('guide').showModal());
byId('query').addEventListener('input', () => showMatches());
byId('level').addEventListener('change', () => showMatches());
savedFilter.addEventListener('click', () => {
  savedFilter.setAttribute('aria-pressed', savedFilter.getAttribute('aria-pressed') !== 'true');
  updateSavedCount();
  showMatches();
});
byId('clear').addEventListener('click', () => {
  byId('level').value = byId('query').value = '';
  chooseSubject('all');
  showMatches();
  byId('query').focus();
});
drawer.addEventListener('click', () => drawer.setAttribute('aria-expanded', drawer.getAttribute('aria-expanded') !== 'true'));
document.querySelector('aside').addEventListener('keydown', event => {
  if (event.key === 'Escape' && drawer.offsetWidth) {
    drawer.setAttribute('aria-expanded', 'false');
    drawer.focus();
  }
});
byId('more').addEventListener('click', () => addReadings(pageSize));
byId('retry').addEventListener('click', loadCollection);
loadCollection();
