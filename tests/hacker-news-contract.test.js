'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let hn;
if (typeof require === 'function') {
  hn = require('../hacker-news-logic.js');
}
if (!hn) hn = globalThis.DaymarkHackerNews;

const rootDir = path.join(__dirname, '..');
const logicSource = fs.readFileSync(path.join(rootDir, 'hacker-news-logic.js'), 'utf8');
const uiSource = fs.readFileSync(path.join(rootDir, 'hacker-news-ui.js'), 'utf8');

test('the Hacker News module pins the keyless HTTPS Algolia endpoint', () => {
  assert.equal(hn.endpoint, 'https://hn.algolia.com/api/v1/search');
  assert.ok(logicSource.indexOf('http://') === -1, 'no plain-HTTP endpoint in hacker-news-logic.js');
  assert.ok(hn.docUrl.indexOf('https://hn.algolia.com/') === 0, 'the doc link must stay on the Algolia host');
  assert.ok(hn.discussionUrlPrefix.indexOf('https://news.ycombinator.com/') === 0, 'discussion links must stay on news.ycombinator.com');
});

test('the Hacker News module exports the documented pure surface', () => {
  for (const name of ['buildsFrontPageUrl', 'parsesFrontPage', 'classifiesError', 'fetchesFrontPage']) {
    assert.equal(typeof hn[name], 'function', name + ' must be a function');
  }
  assert.equal(hn.maxPayloadBytes, 256 * 1024);
  assert.equal(hn.defaultTimeoutMs, 10000);
});

test('the Hacker News modules never persist anything on the device', () => {
  for (const source of [logicSource, uiSource]) {
    assert.ok(source.indexOf('localStorage') === -1, 'no localStorage in the Hacker News modules');
    assert.ok(source.indexOf('sessionStorage') === -1, 'no sessionStorage in the Hacker News modules');
    assert.ok(source.indexOf('indexedDB') === -1, 'no indexedDB in the Hacker News modules');
  }
});

test('the card wires nothing at import time in the logic module', () => {
  assert.ok(logicSource.indexOf('document.') === -1, 'no DOM access in hacker-news-logic.js');
  assert.ok(logicSource.indexOf('window.') === -1, 'no window access in hacker-news-logic.js');
});

test('the caps stay honest and bounded', () => {
  assert.equal(hn.maxHits, 50);
  assert.equal(hn.maxShown, 5);
  assert.equal(hn.maxTitleChars, 200);
  assert.equal(hn.maxTitleDisplay, 120);
  assert.equal(hn.maxAuthorChars, 40);
  assert.equal(hn.maxUrlChars, 300);
  assert.equal(hn.maxPoints, 1000000);
});

test('the request is privacy-safe by construction', () => {
  assert.ok(logicSource.indexOf("cache: 'no-store'") !== -1, 'no-store required');
  assert.ok(logicSource.indexOf("credentials: 'omit'") !== -1, 'credentials omit required');
  assert.ok(logicSource.indexOf("referrerPolicy: 'no-referrer'") !== -1, 'no-referrer required');
  assert.ok(logicSource.indexOf("redirect: 'error'") !== -1, 'redirect error required');
  assert.ok(logicSource.indexOf("'Accept': 'application/json'") !== -1, 'JSON accept header required');
});

test('the URL builder never lets free text reach the Algolia endpoint', () => {
  const url = hn.buildsFrontPageUrl();
  assert.ok(url.indexOf('?tags=front_page') !== -1, 'the tags parameter is pinned');
  assert.equal(url.split('&').length - 1, 0, 'no extra parameters');
  assert.equal(url.length, 'https://hn.algolia.com/api/v1/search?tags=front_page'.length, 'no hidden query text');
});

test('the parser only ever renders https external links', () => {
  const parsed = hn.parsesFrontPage({
    hits: [
      { objectID: '50857010', title: 'https story', url: 'https://example.com/a', author: 'a', points: 3, num_comments: 1 },
      { objectID: '50857011', title: 'http story', url: 'http://example.com/b', author: 'a', points: 2, num_comments: 1 },
      { objectID: '50857012', title: 'no story', url: null, author: 'a', points: 1, num_comments: 1 }
    ]
  });
  for (const item of parsed.items) {
    if (item.url !== null) {
      assert.ok(item.url.indexOf('https://') === 0, 'every rendered external link must be https');
    }
    assert.ok(item.discussionUrl.indexOf('https://news.ycombinator.com/item?id=' + item.id) === 0, 'discussion links must be pinned');
  }
});

test('the tests and wiring are registered in the repo', () => {
  const required = fs.readFileSync(path.join(rootDir, 'tests', 'REQUIRED_NODE_TEST_FILES.txt'), 'utf8');
  for (const name of ['tests/hacker-news-logic.test.js', 'tests/hacker-news-ui.test.js', 'tests/hacker-news-contract.test.js']) {
    assert.ok(required.split('\n').indexOf(name) !== -1, name + ' must be registered in REQUIRED_NODE_TEST_FILES.txt');
  }
  const indexSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.equal(indexSource.split('hacker-news-logic.js').length - 1, 1, 'exactly one hacker-news-logic.js script tag');
  assert.equal(indexSource.split('hacker-news-ui.js').length - 1, 1, 'exactly one hacker-news-ui.js script tag');
});
