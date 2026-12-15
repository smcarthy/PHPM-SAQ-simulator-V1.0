'use strict';

const byId = id => document.getElementById(id);
const topics = Object.values(TOPIC_META);
const levels = Array.from(byId('level').options).slice(1).map(option => option.value);
const list = byId('readings');
const drawer = byId('browse');
const savedFilter = byId('saved');
const modeButtons = Array.from(byId('modes').children);
const pageSize = 9;
// Use the script's cache key for the matching guide data, even under a GitHub Pages subpath.
const collectionUrl = 'content/reading.json' + new URL(document.currentScript.src).search;
const storageKey = 'phpm.reading.saved.v1';

// 'all' is the first Applied subject, distinct from browsing the entire collection.
let selected = 'entire';
let mode = 'any';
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
  if (typeof url !== 'string' || !/^https:\/\/[^\s/]\S*$/.test(url)) return false;
  try {
    const source = new URL(url);
    return !source.username && !source.password;
  } catch {
    return false;
  }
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

const hasText = value => typeof value === 'string' && value.trim().length > 0;

function validExercise(task) {
  return task && ['name', 'intro', 'question', 'source', 'feedback'].every(key => hasText(task[key])) &&
    Array.isArray(task.choices) && task.choices.length > 1 && task.choices.every(hasText) &&
    Array.isArray(task.answer) && task.answer.length && new Set(task.answer).size === task.answer.length &&
    task.answer.every(index => Number.isInteger(index) && index >= 0 && index < task.choices.length);
}

// Keep the original one-element subjects array readable by cached versions of the page.
// Cross-subject connections belong only to the expanded guide.
function isReading(book) {
  return book && ['id', 'title', 'publisher', 'focus', 'quick', 'saq', 'oral', 'connection'].every(
    key => hasText(book[key])
  ) && book.saq !== book.oral && /^[a-z0-9-]+$/.test(book.id) && isSource(book.url) &&
    (book.quickUrl === undefined || isSource(book.quickUrl)) &&
    (book.links === undefined || (Array.isArray(book.links) &&
      book.links.every(link => link && hasText(link.name) && isSource(link.url)))) &&
    (book.exercise === undefined || validExercise(book.exercise)) &&
    (book.modes === undefined || (Array.isArray(book.modes) &&
      book.modes.every(key => ['tool', 'media', 'series'].includes(key)))) &&
    ['PDF', 'Website'].includes(book.format) && (Number.isInteger(book.year) || hasText(book.dateLabel)) &&
    (book.rotation === undefined || Object.hasOwn(TOPIC_META, book.rotation)) &&
    levels.includes(book.level) && Array.isArray(book.subjects) && book.subjects.length === 1 &&
    Object.hasOwn(TOPIC_META, book.subjects[0]) &&
    Object.hasOwn(TOPIC_META, book.related) && book.related !== book.subjects[0];
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function sourceLink(url, text) {
  const link = element('a', text);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function addExercise(book, actions, supplements, showGuide) {
  const task = book.exercise;
  const activity = byId('exercise').content.firstElementChild.cloneNode(true);
  const summary = activity.querySelector('summary');
  summary.textContent = task.name;
  activity.querySelector('.scenario').textContent = task.intro;
  const source = activity.querySelector('a');
  source.href = book.quickUrl || book.url;
  source.textContent = task.source;
  const field = activity.querySelector('fieldset');
  field.querySelector('legend').textContent = task.question;
  const status = activity.querySelector('.score');
  const inputs = task.choices.map(choice => {
    const label = element('label');
    const input = element('input');
    input.type = task.answer.length > 1 ? 'checkbox' : 'radio';
    input.name = 'choice-' + book.id;
    label.append(input, choice);
    field.append(label);
    return input;
  });
  field.addEventListener('change', () => { status.hidden = true; });
  activity.querySelector('.check').addEventListener('click', () => {
    status.hidden = false;
    if (!inputs.some(input => input.checked)) {
      status.textContent = 'Select an option to check your reasoning.';
      return;
    }
    const correct = inputs.every((input, index) => input.checked === task.answer.includes(index));
    const result = correct ? 'That fits the scenario. ' : 'Revisit your selection. ';
    status.replaceChildren(element('strong', result), task.feedback);
  });
  activity.querySelector('.reset').addEventListener('click', () => {
    for (const input of inputs) input.checked = false;
    status.hidden = true;
    inputs[0].focus();
  });
  supplements.append(activity);
  const jump = element('button', task.name, 'jump');
  jump.type = 'button';
  jump.addEventListener('click', () => {
    showGuide(true);
    activity.open = true;
    summary.focus({ preventScroll: true });
    activity.scrollIntoView({ block: 'start' });
  });
  actions.append(jump);
}

function card(book) {
  const node = byId('reading').content.firstElementChild.cloneNode(true);
  const get = selector => node.querySelector(selector);
  const topic = TOPIC_META[book.subjects[0]];
  node.style.setProperty('--subject', topic.color);
  node.dataset.subject = topic.id;
  node.dataset.key = book.id;
  get('.book use').setAttribute('href', 'assets/reading/covers.svg#' + topic.id);
  get('.level').textContent = book.level;
  get('.level').dataset.priority = levels.indexOf(book.level);
  get('.topic').textContent = topic.label;
  get('.title').textContent = book.title;
  get('.title').href = get('.open').href = book.url;
  get('.open').setAttribute('aria-label', 'Open resource in a new tab — ' + book.title);
  const year = book.endYear ? book.year + '–' + book.endYear : book.year;
  const date = book.dateLabel || [book.yearType, year].filter(Boolean).join(' ');
  get('.citation').textContent = [book.publisher, book.format, book.kind, date, book.edition].filter(Boolean).join(' · ');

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
  get('.also h4').textContent = 'Connection · ' + TOPIC_META[book.related].label;
  get('.also p').textContent = book.connection;

  const expand = get('.expand');
  expand.setAttribute('aria-label', 'Study guide for ' + book.title);
  expand.setAttribute('aria-controls', notes.id);
  function showGuide(open) {
    notes.hidden = !open;
    expand.setAttribute('aria-expanded', open);
  }
  expand.addEventListener('click', () => showGuide(notes.hidden));

  const actions = get('.actions');
  const supplements = get('.supplements');
  if (book.timing) actions.before(element('p', book.timing, 'late'));
  if (book.notice) notes.prepend(element('p', book.notice, 'priority'));
  if (book.quickAction) actions.append(sourceLink(quick.href, book.quickAction));
  if (book.links?.length) {
    const companions = element('div', '', 'companions');
    for (const link of book.links) {
      companions.append(sourceLink(link.url, link.name));
      if (link.action) actions.append(sourceLink(link.url, link.action));
    }
    supplements.append(element('h4', book.linksHeading || 'Companion resources'), companions);
  }
  if (book.exercise) addExercise(book, actions, supplements, showGuide);
  return node;
}

function addReadings(amount) {
  const start = list.childElementCount;
  const batch = matches.slice(start, start + amount).map(card);
  list.append(...batch);
  byId('more').hidden = list.childElementCount >= matches.length;
  if (start && batch.length) batch[0].querySelector('.title').focus();
}

function normalize(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[-–]/g, ' ');
}

function showMatches(amount = pageSize) {
  const level = byId('level').value;
  const query = normalize(byId('query').value.trim());
  const words = query.split(/\s+/);
  const savedOnly = savedFilter.getAttribute('aria-pressed') === 'true';
  const filtered = selected !== 'entire' || mode !== 'any' || savedOnly || level || query;
  const base = readings.filter(book =>
    (selected === 'entire' || book.subjects[0] === selected) &&
    (!level || book.level === level) && (!savedOnly || saved.has(book.id)) &&
    words.every(word => word.length === 2 ? book.searchText.split(/\W+/).includes(word) : book.searchText.includes(word))
  );
  // Format counts show what each button would return under the other active filters.
  for (const button of modeButtons) {
    const key = button.dataset.mode;
    const result = key === 'any' ? base : base.filter(book => book.modes?.includes(key));
    button.setAttribute('aria-pressed', key === mode);
    button.querySelector('small').textContent = result.length;
    if (key === mode) matches = result;
  }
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
  drawer.querySelector('span').textContent = id === 'entire' ? 'Browse by subject' : TOPIC_META[id].label;
  drawer.setAttribute('aria-expanded', 'false');
  if (drawer.offsetWidth && byId('subjects').contains(document.activeElement)) drawer.focus();
}

function buildSubjects() {
  const entire = byId('subjects').firstElementChild;
  entire.querySelector('small').textContent = readings.length;
  entire.addEventListener('click', () => {
    chooseSubject('entire');
    showMatches();
  });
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
    const count = readings.filter(book => book.subjects[0] === topic.id).length;
    button.append(image, label, element('small', String(count)));
    button.addEventListener('click', () => {
      chooseSubject(topic.id);
      showMatches();
    });
    byId('subjects').append(button);
  });
  chooseSubject('entire');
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
      book.searchText = normalize([book.title, book.publisher, book.format, book.kind, book.year, book.edition,
        rotationTopic(book).rotation, book.focus, book.quick, book.saq, book.oral,
        book.keywords, TOPIC_META[book.subjects[0]].label, book.links?.map(link => link.name).join(' '),
        book.exercise?.name, book.notice,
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
  document.querySelector('aside').hidden = byId('filters').hidden = byId('modes').hidden = savedFilter.hidden = false;
  showMatches();
}

byId('help').hidden = false;
byId('help').addEventListener('click', () => byId('guide').showModal());
byId('query').addEventListener('input', () => showMatches());
byId('level').addEventListener('change', () => showMatches());
for (const button of modeButtons) {
  button.addEventListener('click', () => {
    mode = button.dataset.mode;
    showMatches();
  });
}
savedFilter.addEventListener('click', () => {
  savedFilter.setAttribute('aria-pressed', savedFilter.getAttribute('aria-pressed') !== 'true');
  updateSavedCount();
  showMatches();
});
byId('clear').addEventListener('click', () => {
  byId('level').value = byId('query').value = '';
  mode = 'any';
  savedFilter.setAttribute('aria-pressed', 'false');
  updateSavedCount();
  chooseSubject('entire');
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
