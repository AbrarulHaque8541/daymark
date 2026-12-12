'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let hn;
if (typeof require === 'function') {
  hn = require('../hacker-news-logic.js');
}
if (!hn) hn = globalThis.DaymarkHackerNews;

function validPayload() {
  return {
    hits: [
      { objectID: '50857431', title: 'GPT-6.3 Astra', url: 'https://openai.com/index/introducing-gpt-6-3-astra/', author: 'sfkgtbor', points: 512, num_comments: 187 },
      { objectID: '50857001', title: 'Show HN: I built a tiny tide clock', url: null, author: 'tide-fan', points: 733, num_comments: 42 },
      { objectID: '50856999', title: 'The hidden cost of build pipelines', url: 'http://insecure.example.com/post', author: 'infra-bob', points: 733, num_comments: 90 }
    ]
  };
}

test('the Hacker News module pins the keyless HTTPS Algolia endpoint', () => {
  assert.equal(hn.endpoint, 'https://hn.algolia.com/api/v1/search');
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

test('the front-page URL is fully pinned with no free text', () => {
  const url = hn.buildsFrontPageUrl();
  assert.ok(url.indexOf('https://hn.algolia.com/api/v1/search?tags=front_page') === 0);
  assert.equal(url.split('?').length - 1, 1, 'exactly one query separator');
});

test('the parser accepts the live response shape and sorts by points', () => {
  const parsed = hn.parsesFrontPage(validPayload());
  assert.equal(parsed.total, 3);
  assert.equal(parsed.shown, 3);
  assert.equal(parsed.omitted, 0);
  assert.equal(parsed.items[0].id, '50857001', 'the highest points must come first');
  assert.equal(parsed.items[1].id, '50856999', 'ties keep their original order');
  assert.equal(parsed.items[2].points, 512);
});

test('the parser caps the shown stories honestly', () => {
  assert.equal(hn.maxShown, 5);
  assert.equal(hn.maxHits, 50);
  const many = { hits: [] };
  for (let i = 0; i < 50; i += 1) {
    many.hits.push({ objectID: '5085' + String(1000 + i), title: 'Story ' + i, url: null, author: 'author' + i, points: i, num_comments: 0 });
  }
  const parsed = hn.parsesFrontPage(many);
  assert.equal(parsed.total, 50);
  assert.equal(parsed.shown, 5);
  assert.equal(parsed.omitted, 45);
  assert.equal(parsed.items.length, 5);
});

test('an empty hits array is the honest empty result', () => {
  const parsed = hn.parsesFrontPage({ hits: [] });
  assert.equal(parsed.total, 0);
  assert.equal(parsed.shown, 0);
  assert.equal(parsed.omitted, 0);
  assert.deepStrictEqual(parsed.items, []);
});

test('the parser rejects dirty payloads fail-closed', () => {
  assert.throws(() => hn.parsesFrontPage(null), /malformed/);
  assert.throws(() => hn.parsesFrontPage([]), /malformed/);
  assert.throws(() => hn.parsesFrontPage({ hits: 'nope' }), /malformed/);
  assert.throws(() => hn.parsesFrontPage({ hits: new Array(51).fill(validPayload().hits[0]) }), /malformed/);
  assert.throws(() => hn.parsesFrontPage({ hits: [{ objectID: 'abc', title: 'x', author: 'a', points: 1, num_comments: 1 }] }), /malformed/);
  assert.throws(() => hn.parsesFrontPage({ hits: [{ objectID: '50857001', title: '', author: 'a', points: 1, num_comments: 1 }] }), /malformed/);
  assert.throws(() => hn.parsesFrontPage({ hits: [{ objectID: '50857001', title: 'ok', author: 'bad author!', points: 1, num_comments: 1 }] }), /malformed/);
  assert.throws(() => hn.parsesFrontPage({ hits: [{ objectID: '50857001', title: 'ok', author: 'a', points: 'many', num_comments: 1 }] }), /malformed/);
  assert.throws(() => hn.parsesFrontPage({ hits: [{ objectID: '50857001', title: 'ok', author: 'a', points: 1 }] }), /malformed/);
  assert.throws(() => hn.parsesFrontPage({ hits: [{ title: 'ok', author: 'a', points: 1, num_comments: 1 }] }), /malformed/);
});

test('a non-https or missing external url drops the link but keeps the story', () => {
  const parsed = hn.parsesFrontPage(validPayload());
  const httpStory = parsed.items.find((item) => item.id === '50856999');
  assert.ok(httpStory, 'the http-linked story must still be listed');
  assert.equal(httpStory.url, null, 'an http:// link must be dropped');
  assert.ok(httpStory.discussionUrl.indexOf('https://news.ycombinator.com/item?id=50856999') === 0);
  const ask = hn.parsesFrontPage({ hits: [{ objectID: '50857002', title: 'Ask HN: anything', url: null, author: 'asker', points: 12, num_comments: 3 }] });
  assert.equal(ask.items[0].url, null);
});

test('long titles are truncated honestly with a flag', () => {
  const long = { hits: [{ objectID: '50857003', title: 'x'.repeat(200), url: null, author: 'a', points: 1, num_comments: 1 }] };
  const parsed = hn.parsesFrontPage(long);
  assert.equal(parsed.items[0].display.text.length, hn.maxTitleDisplay);
  assert.equal(parsed.items[0].display.truncated, true);
  const short = { hits: [{ objectID: '50857004', title: 'short', url: null, author: 'a', points: 1, num_comments: 1 }] };
  const parsedShort = hn.parsesFrontPage(short);
  assert.equal(parsedShort.items[0].display.truncated, false);
});

test('titles with control characters are rejected', () => {
  const dirty = { hits: [{ objectID: '50857005', title: 'bad' + String.fromCharCode(7) + 'title', url: null, author: 'a', points: 1, num_comments: 1 }] };
  assert.throws(() => hn.parsesFrontPage(dirty), /malformed/);
});

test('the error classifier returns friendly messages for known failures', () => {
  assert.match(hn.classifiesError(new Error('HTTP 429')), /limited/);
  assert.match(hn.classifiesError(new Error('HTTP 404')), /not found/);
  assert.match(hn.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(hn.classifiesError(new Error('The Hacker News request timed out.')), /timed out/);
  assert.match(hn.classifiesError(new Error('The Hacker News response was malformed.')), /could not be read/);
  assert.equal(hn.classifiesError(new Error('something else')), null);
});

function makeStreamResponse(text) {
  const bytes = [];
  for (let i = 0; i < text.length; i += 1) bytes.push(text.charCodeAt(i));
  const chunk = new Uint8Array(bytes);
  return {
    ok: true,
    status: 200,
    body: {
      getReader() {
        let done = false;
        return {
          read() {
            if (done) return Promise.resolve({ done: true, value: undefined });
            done = true;
            return Promise.resolve({ done: false, value: chunk });
          },
          cancel() { return Promise.resolve(); }
        };
      }
    }
  };
}

test('the fetcher reads a bounded stream and parses the payload', async () => {
  let calledUrl = '';
  let calledInit = null;
  const fetchImpl = async (url, init) => {
    calledUrl = url;
    calledInit = init;
    return makeStreamResponse(JSON.stringify(validPayload()));
  };
  const parsed = await hn.fetchesFrontPage(fetchImpl);
  assert.equal(parsed.total, 3);
  assert.ok(calledUrl.indexOf('tags=front_page') !== -1);
  assert.equal(calledInit.cache, 'no-store');
  assert.equal(calledInit.credentials, 'omit');
  assert.equal(calledInit.referrerPolicy, 'no-referrer');
  assert.equal(calledInit.redirect, 'error');
  assert.equal(calledInit.headers.Accept, 'application/json');
});

test('the fetcher maps HTTP failures to friendly messages', async () => {
  const fetchImpl = async () => ({ ok: false, status: 429 });
  await assert.rejects(() => hn.fetchesFrontPage(fetchImpl), /limited/);
  const fetchImpl2 = async () => ({ ok: false, status: 404 });
  await assert.rejects(() => hn.fetchesFrontPage(fetchImpl2), /not found/);
});

test('the fetcher rejects a missing fetch implementation honestly', async () => {
  await assert.rejects(() => hn.fetchesFrontPage(null), /fetch is unavailable/);
  await assert.rejects(() => hn.fetchesFrontPage(undefined), /fetch is unavailable/);
});

test('the fetcher rejects malformed JSON with a friendly message', async () => {
  const fetchImpl = async () => makeStreamResponse('not json at all');
  await assert.rejects(() => hn.fetchesFrontPage(fetchImpl), /could not be read/);
});
