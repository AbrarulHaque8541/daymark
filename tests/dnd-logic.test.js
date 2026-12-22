'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let logic;
if (typeof require === 'function') {
  logic = require('../dnd-logic.js');
}
if (!logic) logic = globalThis.DaymarkDnd;

const CATALOGUE_ENVELOPE = {
  count: 2,
  results: [
    { index: 'fireball', name: 'Fireball', level: 3, url: '/api/2014/spells/fireball' },
    { index: 'acid-arrow', name: 'Acid Arrow', level: 2, url: '/api/2014/spells/acid-arrow' }
  ]
};

const DETAIL_ENVELOPE = {
  index: 'fireball',
  name: 'Fireball',
  desc: [
    'A bright streak flashes from your pointing finger to a point you choose within range and then blossoms with a low roar into an explosion of flame.',
    'The fire spreads around corners. It ignites flammable objects in the area that are not being worn or carried.'
  ],
  higher_level: ['When you cast this spell using a spell slot of 4th level or higher, the damage increases by 1d6 for each slot level above 3rd.'],
  range: '150 feet',
  components: ['V', 'S', 'M'],
  material: 'A tiny ball of bat guano and sulfur.',
  ritual: false,
  duration: 'Instantaneous',
  concentration: false,
  casting_time: '1 action',
  level: 3,
  school: { index: 'evocation', name: 'Evocation', url: '/api/2014/magic-schools/evocation' }
};

const SPARSE_ENVELOPE = {
  index: 'fireball',
  name: 'Fireball',
  desc: ['A bright streak flashes from your pointing finger.'],
  level: 3
};

function makeTextResponse(text, status, ok) {
  const bytes = new TextEncoder().encode(text);
  return {
    ok: ok === undefined ? true : !!ok,
    status: status === undefined ? 200 : status,
    body: {
      getReader() {
        let served = false;
        return {
          read() {
            if (served) return Promise.resolve({ done: true, value: undefined });
            served = true;
            return Promise.resolve({ done: false, value: bytes });
          }
        };
      },
      cancel() { return Promise.resolve(); }
    }
  };
}

function stubFetch(responses) {
  const seenUrls = [];
  const queue = responses.slice();
  const fetchImpl = (url) => {
    seenUrls.push(url);
    const next = queue.shift();
    if (!next) return Promise.resolve(makeTextResponse('[]', 404, false));
    if (next instanceof Error) return Promise.reject(next);
    return Promise.resolve(next);
  };
  fetchImpl.seenUrls = seenUrls;
  return fetchImpl;
}

test('parsesCatalogue: accepts the real D&D 5e catalogue envelope shape', () => {
  const clean = logic.parsesCatalogue(CATALOGUE_ENVELOPE);
  assert.equal(clean.length, 2);
  assert.equal(clean[0].index, 'fireball');
  assert.equal(clean[1].name, 'Acid Arrow');
  assert.equal(clean[1].level, 2);
});

test('parsesCatalogue: drops dirty entries but keeps clean survivors', () => {
  const envelope = {
    count: 3,
    results: [
      { index: 'fireball', name: 'Fireball', level: 3, url: '/api/2014/spells/fireball' },
      { index: 'BAD INDEX', name: 'Dirty', level: 1, url: '/api/2014/spells/x' },
      { index: 'acid-arrow', name: 'Acid Arrow', level: 2, url: '/api/2014/spells/acid-arrow' }
    ]
  };
  const clean = logic.parsesCatalogue(envelope);
  assert.equal(clean.length, 2);
  assert.equal(clean[0].index, 'fireball');
});

test('parsesCatalogue: rejects count mismatches, dirty counts and foreign shapes', () => {
  assert.throws(() => logic.parsesCatalogue(null), /malformed/);
  assert.throws(() => logic.parsesCatalogue([]), /malformed/);
  assert.throws(() => logic.parsesCatalogue({ count: 5, results: CATALOGUE_ENVELOPE.results }), /malformed/);
  assert.throws(() => logic.parsesCatalogue({ count: 0, results: [] }), /malformed/);
  assert.throws(() => logic.parsesCatalogue({ count: 2, results: [{ index: 'fireball', name: 'Fireball', level: 3, url: '//evil.example/fireball' }] }), /malformed/);
  assert.throws(() => logic.parsesCatalogue({ count: 1, results: [{ index: 'fireball', name: 'Fireball', level: 3, url: '/api/2014/spells/wrong-tail' }] }), /malformed/);
});

test('picksSpellIndex: the draw is deterministic under an injectable rng', () => {
  const clean = logic.parsesCatalogue(CATALOGUE_ENVELOPE);
  assert.equal(logic.picksSpellIndex(clean, () => 0).index, 'fireball');
  assert.equal(logic.picksSpellIndex(clean, () => 0.999).index, 'acid-arrow');
  assert.throws(() => logic.picksSpellIndex([], () => 0), /malformed/);
  assert.throws(() => logic.picksSpellIndex('nope', null), /malformed/);
});

test('parsesSpell: accepts the real D&D 5e detail envelope shape', () => {
  const spell = logic.parsesSpell(DETAIL_ENVELOPE, 'fireball');
  assert.equal(spell.index, 'fireball');
  assert.equal(spell.name, 'Fireball');
  assert.equal(spell.level, 3);
  assert.equal(spell.school, 'Evocation');
  assert.equal(spell.range, '150 feet');
  assert.equal(spell.castingTime, '1 action');
  assert.equal(spell.duration, 'Instantaneous');
  assert.deepEqual(spell.components, ['V', 'S', 'M']);
  assert.equal(spell.material, 'A tiny ball of bat guano and sulfur.');
  assert.equal(spell.ritual, false);
  assert.equal(spell.concentration, false);
  assert.equal(spell.description.length, 2);
  assert.equal(spell.higherLevel.length, 1);
  assert.equal(spell.sourceUrl, 'https://www.dnd5eapi.co/');
});

test('parsesSpell: the detail index must echo the requested catalogue index', () => {
  assert.throws(() => logic.parsesSpell(DETAIL_ENVELOPE, 'acid-arrow'), /malformed/);
  assert.throws(() => logic.parsesSpell(null, 'fireball'), /malformed/);
  assert.throws(() => logic.parsesSpell([], 'fireball'), /malformed/);
});

test('parsesSpell: the spell core is fail-closed', () => {
  assert.throws(() => logic.parsesSpell({ index: 'fireball', level: 3 }, 'fireball'), /malformed/);
  assert.throws(() => logic.parsesSpell({ index: 'fireball', name: 'x'.repeat(121), level: 3 }, 'fireball'), /malformed/);
  assert.throws(() => logic.parsesSpell({ index: 'fireball', name: 'Fireball', level: 10 }, 'fireball'), /malformed/);
  assert.throws(() => logic.parsesSpell({ index: 'fireball', name: 'Fireball', level: -1 }, 'fireball'), /malformed/);
  assert.throws(() => logic.parsesSpell({ index: 'fireball', name: 'Fireball', level: 2.5 }, 'fireball'), /malformed/);
});

test('parsesSpell: dirty optional fields degrade to null instead of rejecting', () => {
  const dirty = {
    index: 'fireball',
    name: 'Fireball',
    level: 3,
    school: { name: 42 },
    range: 'range with\nnewline',
    casting_time: 7,
    duration: null,
    components: ['V', 'X'],
    material: 12,
    ritual: 'yes',
    concentration: 1,
    higher_level: 'not an array'
  };
  const spell = logic.parsesSpell(dirty, 'fireball');
  assert.equal(spell.school, null);
  assert.equal(spell.range, null);
  assert.equal(spell.castingTime, null);
  assert.equal(spell.duration, null);
  assert.equal(spell.components, null);
  assert.equal(spell.material, null);
  assert.equal(spell.ritual, null);
  assert.equal(spell.concentration, null);
  assert.equal(spell.higherLevel, null);
});

test('parsesSpell: dirty description paragraphs are dropped honestly', () => {
  const mixed = {
    index: 'fireball',
    name: 'Fireball',
    level: 3,
    desc: ['A clean paragraph.', 'bad\nparagraph', 42, 'Another clean paragraph.']
  };
  const spell = logic.parsesSpell(mixed, 'fireball');
  assert.equal(spell.description.length, 2);
  const allDirty = { index: 'fireball', name: 'Fireball', level: 3, desc: ['bad\nparagraph'] };
  assert.equal(logic.parsesSpell(allDirty, 'fireball').description, null);
  assert.equal(logic.parsesSpell(SPARSE_ENVELOPE, 'fireball').higherLevel, null);
});

test('classifiesError: maps real failure classes to honest friendly messages', () => {
  assert.match(logic.classifiesError(new Error('HTTP 429')), /limited this request/);
  assert.match(logic.classifiesError(new Error('HTTP 403')), /limited this request/);
  assert.match(logic.classifiesError(new Error('HTTP 404')), /rejected the request/);
  assert.match(logic.classifiesError(new Error('HTTP 503')), /server problem/);
  assert.match(logic.classifiesError(new Error('The spell request timed out.'), ), /timed out/);
  assert.match(logic.classifiesError(new Error('The spell data was too large to read safely. Try again later.')), /too large/);
  assert.match(logic.classifiesError(new Error('The spell response was malformed.')), /could not be read/);
  assert.match(logic.classifiesError(new Error('fetch is unavailable in this environment.')), /unavailable in this environment/);
  assert.equal(logic.classifiesError(new Error('something custom')), null);
});

test('fetchesSpell: hits only the two pinned keyless dnd5e endpoints, in order', async () => {
  const fetchImpl = stubFetch([
    makeTextResponse(JSON.stringify(CATALOGUE_ENVELOPE)),
    makeTextResponse(JSON.stringify(DETAIL_ENVELOPE))
  ]);
  const spell = await logic.fetchesSpell(fetchImpl, () => 0);
  assert.deepEqual(fetchImpl.seenUrls, [
    'https://www.dnd5eapi.co/api/spells',
    'https://www.dnd5eapi.co/api/spells/fireball'
  ]);
  assert.equal(spell.name, 'Fireball');
  assert.equal(spell.index, 'fireball');
});

test('fetchesSpell: the local rng draw selects the catalogue entry', async () => {
  const fetchImpl = stubFetch([
    makeTextResponse(JSON.stringify(CATALOGUE_ENVELOPE)),
    makeTextResponse(JSON.stringify({ index: 'acid-arrow', name: 'Acid Arrow', level: 2 }))
  ]);
  const spell = await logic.fetchesSpell(fetchImpl, () => 0.999);
  assert.equal(spell.index, 'acid-arrow');
});

test('fetchesSpell: surfaces a server problem with the friendly message', async () => {
  const fetchImpl = stubFetch([makeTextResponse('nope', 503, false)]);
  await assert.rejects(() => logic.fetchesSpell(fetchImpl, () => 0), /server problem/);
});

test('fetchesSpell: refuses a detail payload that does not echo the pick', async () => {
  const fetchImpl = stubFetch([
    makeTextResponse(JSON.stringify(CATALOGUE_ENVELOPE)),
    makeTextResponse(JSON.stringify({ index: 'wish', name: 'Wish', level: 9 }))
  ]);
  await assert.rejects(() => logic.fetchesSpell(fetchImpl, () => 0), /could not be read/);
});

test('fetchesSpell: malformed JSON and missing fetch degrade honestly', async () => {
  const fetchImpl = stubFetch([
    makeTextResponse('this is not json'),
    makeTextResponse('{}')
  ]);
  await assert.rejects(() => logic.fetchesSpell(fetchImpl, () => 0), /malformed|could not be read/);
  await assert.rejects(() => logic.fetchesSpell(null, () => 0), /unavailable/);
  await assert.rejects(() => logic.fetchesSpell('not a function', () => 0), /unavailable/);
});

test('module surface: the logic module exports the documented pure surface', () => {
  for (const name of ['parsesCatalogue', 'picksSpellIndex', 'parsesSpell', 'classifiesError', 'fetchesSpell']) {
    assert.equal(typeof logic[name], 'function', name + ' must be a function');
  }
  assert.equal(logic.endpoint, 'https://www.dnd5eapi.co/api/spells');
  assert.equal(logic.detailPrefix, 'https://www.dnd5eapi.co/api/spells/');
  assert.equal(logic.maxPayloadBytes, 256 * 1024);
  assert.equal(logic.defaultTimeoutMs, 10000);
});
