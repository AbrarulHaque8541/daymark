'use strict';

const test = require('node:test');
const assert = require('node:assert');

let logic;
if (typeof require === 'function') {
  logic = require('../trivia-logic.js');
}
if (!logic) logic = globalThis.DaymarkTrivia;

function streamOf(chunks) {
  return {
    getReader() {
      let index = 0;
      return {
        read: async () => {
          if (index < chunks.length) {
            const value = chunks[index];
            index += 1;
            const bytes = new Uint8Array(value.length);
            for (let i = 0; i < value.length; i += 1) bytes[i] = value.charCodeAt(i) & 0xff;
            return { done: false, value: bytes };
          }
          return { done: true, value: undefined };
        },
        cancel: async () => {},
        releaseLock: () => {}
      };
    }
  };
}

const okResponse = (bodyText) => ({
  ok: true,
  status: 200,
  headers: { get: () => null },
  body: streamOf([bodyText]),
  text: async () => bodyText
});

const b64 = (text) => Buffer.from(text, 'utf8').toString('base64');

const samplePayload = () => ({
  response_code: 0,
  results: [
    {
      category: b64('Science: Computers'),
      type: b64('multiple'),
      difficulty: b64('medium'),
      question: b64('Which city is the capital of France?'),
      correct_answer: b64('Paris'),
      incorrect_answers: [b64('London'), b64('Rome'), b64('Madrid')]
    }
  ]
});

test('decodeBase64 decodes standard base64 and rejects junk', () => {
  assert.strictEqual(logic.decodesBase64('R2VuZXJhbCBLbm93bGVkZ2U='), 'General Knowledge');
  assert.strictEqual(logic.decodesBase64('UGFyaXM='), 'Paris');
  assert.strictEqual(logic.decodesBase64('VHJ1ZSBvciBGYWxzZTogVGhlIFN1biBpcyBhIHN0YXIu'), 'True or False: The Sun is a star.');
  assert.strictEqual(logic.decodesBase64(''), null);
  assert.strictEqual(logic.decodesBase64('abc'), null);
  assert.strictEqual(logic.decodesBase64('!!!='), null);
  assert.strictEqual(logic.decodesBase64(42), null);
  assert.strictEqual(logic.decodesBase64(null), null);
});

test('the category table is fixed, offline and defaults to General Knowledge', () => {
  const categories = logic.categories();
  assert.ok(Array.isArray(categories) && categories.length >= 8);
  assert.strictEqual(categories[0].name, 'General Knowledge');
  assert.strictEqual(categories[0].id, 9);
  for (const category of categories) {
    assert.ok(typeof category.id === 'number' && Number.isFinite(category.id));
    assert.ok(typeof category.name === 'string' && category.name.length > 0);
  }
  const resolved = logic.normalizesCategory(' computers ');
  assert.strictEqual(resolved.id, 18);
  assert.strictEqual(logic.normalizesCategory('History').name, 'History');
  assert.strictEqual(logic.normalizesCategory('23').name, 'History');
  assert.strictEqual(logic.normalizesCategory(null).name, 'General Knowledge');
  assert.strictEqual(logic.normalizesCategory('').name, 'General Knowledge');
  assert.strictEqual(logic.normalizesCategory('Atlantis'), null);
  assert.strictEqual(logic.normalizesCategory(999), null);
  assert.strictEqual(logic.normalizesCategory(42), null);
});

test('difficulty is normalized fail-closed', () => {
  assert.strictEqual(logic.normalizesDifficulty(' EASY '), 'easy');
  assert.strictEqual(logic.normalizesDifficulty('Medium'), 'medium');
  assert.strictEqual(logic.normalizesDifficulty('hard'), 'hard');
  assert.strictEqual(logic.normalizesDifficulty(null), null);
  assert.strictEqual(logic.normalizesDifficulty(''), null);
  assert.strictEqual(logic.normalizesDifficulty('any'), null);
  assert.strictEqual(logic.normalizesDifficulty('mixed'), null);
  assert.strictEqual(logic.normalizesDifficulty('impossible'), null);
  assert.strictEqual(logic.normalizesDifficulty(3), null);
});

test('buildTriviaUrl pins the keyless Open Trivia DB endpoint', () => {
  assert.strictEqual(
    logic.buildsTriviaUrl('Computers', 'medium'),
    'https://opentdb.com/api.php?amount=1&encode=base64&category=18&difficulty=medium'
  );
  assert.strictEqual(
    logic.buildsTriviaUrl(null, null),
    'https://opentdb.com/api.php?amount=1&encode=base64&category=9'
  );
  let thrown = null;
  try { logic.buildsTriviaUrl('Atlantis', null); } catch (error) { thrown = error; }
  assert.ok(thrown && thrown.message.includes('category'));
  thrown = null;
  try { logic.buildsTriviaUrl(9, 'impossible'); } catch (error) { thrown = error; }
  assert.ok(thrown && thrown.message.includes('difficulty'));
  assert.strictEqual(
    logic.buildsTriviaUrl(9, 'any'),
    'https://opentdb.com/api.php?amount=1&encode=base64&category=9'
  );
});

test('parsesTrivia reads the Open Trivia DB response into an honest record', () => {
  const record = logic.parsesTrivia(samplePayload());
  assert.strictEqual(record.category, 'Science: Computers');
  assert.strictEqual(record.difficulty, 'medium');
  assert.strictEqual(record.type, 'multiple');
  assert.strictEqual(record.question, 'Which city is the capital of France?');
  assert.strictEqual(record.questionTruncated, false);
  assert.strictEqual(record.answer, 'Paris');
  assert.strictEqual(record.answerTruncated, false);
  assert.deepStrictEqual(record.wrongAnswers, ['London', 'Rome', 'Madrid']);
  assert.strictEqual(record.wrongTruncated, false);
});

test('parsesTrivia accepts a boolean question without wrong options', () => {
  const payload = {
    response_code: 0,
    results: [
      {
        category: b64('General Knowledge'),
        type: b64('boolean'),
        difficulty: b64('easy'),
        question: b64('True or False: The Sun is a star.'),
        correct_answer: b64('True'),
        incorrect_answers: [b64('False')]
      }
    ]
  };
  const record = logic.parsesTrivia(payload);
  assert.strictEqual(record.answer, 'True');
  assert.deepStrictEqual(record.wrongAnswers, ['False']);
});

test('parsesTrivia throws on malformed payloads', () => {
  assert.throws(() => logic.parsesTrivia(null), /malformed/);
  assert.throws(() => logic.parsesTrivia('nope'), /malformed/);
  assert.throws(() => logic.parsesTrivia([]), /malformed/);
  assert.throws(() => logic.parsesTrivia({}), /malformed/);
  assert.throws(() => logic.parsesTrivia({ response_code: 1, results: [] }), /no question/);
  assert.throws(() => logic.parsesTrivia({ response_code: 0, results: [] }), /no question/);
  assert.throws(() => logic.parsesTrivia({ response_code: 0, results: [{}] }), /malformed/);
  assert.throws(() => logic.parsesTrivia({ response_code: 0, results: [{ question: 'plain text' }] }), /malformed/);
  const badQuestion = samplePayload();
  badQuestion.results[0].question = 'not-base64!';
  assert.throws(() => logic.parsesTrivia(badQuestion), /malformed/);
  const badDifficulty = samplePayload();
  badDifficulty.results[0].difficulty = b64('impossible');
  assert.throws(() => logic.parsesTrivia(badDifficulty), /malformed/);
  const badWrong = samplePayload();
  badWrong.results[0].incorrect_answers = [b64('London'), 'oops', b64('Rome')];
  assert.throws(() => logic.parsesTrivia(badWrong), /malformed/);
  const tooManyWrong = samplePayload();
  tooManyWrong.results[0].incorrect_answers = [b64('a'), b64('b'), b64('c'), b64('d'), b64('e')];
  assert.throws(() => logic.parsesTrivia(tooManyWrong), /malformed/);
});

test('parsesTrivia flags honest truncation on oversized fields', () => {
  const payload = samplePayload();
  payload.results[0].question = b64('Q'.repeat(500));
  const record = logic.parsesTrivia(payload);
  assert.strictEqual(record.questionTruncated, true);
  assert.ok(record.question.endsWith('...'));
  assert.strictEqual(record.answerTruncated, false);
});

test('classifyError explains limits, misses and outages in plain words', () => {
  assert.ok(logic.classifiesError(new Error('HTTP 403')).includes('limited this request'));
  assert.ok(logic.classifiesError(new Error('HTTP 404')).includes('was not found'));
  assert.ok(logic.classifiesError(new Error('HTTP 400')).includes('rejected'));
  assert.ok(logic.classifiesError(new Error('HTTP 502')).includes('server problem'));
  assert.ok(logic.classifiesError(new Error('The trivia request timed out.')).includes('timed out'));
  assert.ok(logic.classifiesError(new Error('The trivia response was malformed.')).includes('could not be read'));
  assert.ok(logic.classifiesError(new Error('The trivia response was too large to read safely. Try again later.')).includes('too large'));
  assert.strictEqual(logic.classifiesError(new Error('something odd')), null);
});

test('fetchesTrivia calls the public keyless endpoint with the given category', async () => {
  let requested = null;
  let initSeen = null;
  const fetchImpl = async (url, init) => { requested = url; initSeen = init; return okResponse(JSON.stringify(samplePayload())); };
  const record = await logic.fetchesTrivia(fetchImpl, 'Computers', 'medium');
  assert.strictEqual(requested, 'https://opentdb.com/api.php?amount=1&encode=base64&category=18&difficulty=medium');
  assert.strictEqual(initSeen.cache, 'no-store');
  assert.strictEqual(record.url, requested);
  assert.strictEqual(record.answer, 'Paris');
  let thrown = null;
  try { await logic.fetchesTrivia(fetchImpl, 'Atlantis', null); } catch (error) { thrown = error; }
  assert.ok(thrown && thrown.message.includes('category'));
});

test('HTTP failures surface friendly messages', async () => {
  const failing = async () => ({ ok: false, status: 403, headers: { get: () => null }, body: streamOf(['{}']) });
  let message = '';
  try { await logic.fetchesTrivia(failing, null, null); } catch (error) { message = error.message; }
  assert.strictEqual(message, 'The public Open Trivia DB limited this request. Try again in a moment.');
  const notFound = async () => ({ ok: false, status: 404, headers: { get: () => null }, body: streamOf(['{}']) });
  message = '';
  try { await logic.fetchesTrivia(notFound, null, null); } catch (error) { message = error.message; }
  assert.ok(message.includes('was not found'));
});

test('a non-JSON payload is rejected as malformed', async () => {
  let message = '';
  try {
    await logic.fetchesTrivia(async () => okResponse('<html>blocked</html>'), null, null);
  } catch (error) { message = error.message; }
  assert.ok(message.includes('could not be read'));
});

test('an oversized payload is rejected with an honest limit message', async () => {
  const big = samplePayload();
  big.results[0].padding = 'x'.repeat(300 * 1024);
  let message = '';
  try {
    await logic.fetchesTrivia(async () => okResponse(JSON.stringify(big)), null, null);
  } catch (error) { message = error.message; }
  assert.ok(message.includes('too large'));
});

test('missing fetch degrades honestly', async () => {
  let message = '';
  try { await logic.fetchesTrivia(null, null, null); } catch (error) { message = error.message; }
  assert.ok(message.includes('fetch is unavailable'));
});
