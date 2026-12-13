'use strict';

// Check the published collection, or append a single Monday issue after validation.
// No network requests, commits or publication are performed by this helper.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { classified, dateOnly, hasDiscussion, validIssue, calendar, shift } = require('../news-editions');
const books = require('../content/reading.json');
const topics = Object.fromEntries(books.flatMap(book => book.subjects).map(id => [id, true]));
const target = path.resolve(__dirname, '../content/news.json');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const data = read(target);
const candidate = process.argv[2];

assert(Array.isArray(data.briefings), 'Expected a collection of dated briefings');
// Source versions already featured in an issue keep that issue's pair.
const version = item => item.url + '|' + (dateOnly(item.updated) || dateOnly(item.published));
const featured = new Set(data.briefings.flatMap(issue => issue.picks.map(version)));
const firstDay = shift(calendar().today, -89);
const prompts = { saq: new Map(), oral: new Map() };
function checkDiscussion(item) {
  assert(hasDiscussion(item), 'Check the numbered list SAQ and oral stem for ' + item.title);
  for (const [kind, seen] of Object.entries(prompts)) {
    const key = item[kind].trim().toLowerCase().replace(/\s+/g, ' ');
    assert(!seen.has(key) || seen.get(key) === item.url, 'Reused ' + kind + ' for ' + item.title);
    seen.set(key, item.url);
  }
}

for (const item of data.items) {
  assert(classified(item, topics), 'Check the publisher, subject and knowledge product for ' + item?.title);
  const date = dateOnly(item.updated) || dateOnly(item.published);
  assert(date, 'Missing archive date for ' + item.title);
  if (date >= firstDay && !featured.has(version(item))) checkDiscussion(item);
}
if (candidate) data.briefings.push(read(candidate));
const dates = new Set();
for (const issue of data.briefings) {
  assert(validIssue(issue, topics), 'Check the issue date, previous-week dates, number of picks, source URLs, subjects, knowledge products and prompts for ' + issue?.date);
  assert(!dates.has(issue.date), 'An issue already exists for ' + issue.date);
  dates.add(issue.date);
  const summaries = issue.picks.map(item => item.summary.trim().toLowerCase());
  assert.equal(new Set(summaries).size, summaries.length, 'Repeated summary in ' + issue.date);
  for (const item of [...issue.picks, ...issue.related]) checkDiscussion(item);
  for (const entry of issue.related) {
    assert(typeof entry.excerpt === 'string' && entry.excerpt.trim(), 'Include a short description for ' + entry.title);
  }
}
if (candidate) {
  const temp = target + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
  fs.renameSync(temp, target);
  console.log('Staged ' + data.briefings.at(-1).date + ' in content/news.json');
}
console.log('Validated ' + dates.size + ' briefing(s)');
