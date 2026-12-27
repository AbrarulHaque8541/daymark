(function (root) {
  'use strict';

  // Hogwarts character codex spotlight UI wiring for the web
  // prototype, powered by the keyless public HP-API
  // (hp-api.onrender.com). A deliberately stateless card: nothing is
  // saved on this device, so there is no storage key, no boot-time
  // storage reads, and Clear only empties the view. The card markup
  // is injected here instead of being hand-placed in index.html.
  // Mirrors the digimon-ui.js lifecycle: attachHogwartsUi(env) is
  // fully injectable for unit tests, with an internal busy-guard for
  // concurrency. There is NO user text input at all: the request URL
  // is a pinned endpoint constant. The card is deliberately
  // text-only: the API serves portraits from a third-party CDN, so no
  // image element is ever created, and every missing optional field
  // degrades to an honest text line.

  const CARD_ID = 'hogwarts-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Hogwarts card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'hogwarts-heading');
    aside.setAttribute('aria-describedby', 'hogwarts-description');

    const heading = doc.createElement('h2');
    heading.id = 'hogwarts-heading';
    heading.textContent = 'Hogwarts character spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'hogwarts-description';
    description.textContent = 'Pull one character profile from the free public HP-API (no account, no API key). The lookup runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'hogwarts-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Load a random Hogwarts character');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'hogwarts-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Load a random Hogwarts character');
    refreshButton.textContent = 'Load character';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'hogwarts-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current character from the spotlight');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'hogwarts-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Load character to pull from the public HP-API. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'hogwarts-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('role', 'region');
    result.setAttribute('aria-label', 'Hogwarts character result');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('digimon-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function attachHogwartsUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.hogwartsApi || (typeof root.DaymarkHogwarts !== 'undefined' ? root.DaymarkHogwarts : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('hogwarts-refresh');
    const clearEl = element('hogwarts-clear');
    const formEl = element('hogwarts-form');
    const statusEl = element('hogwarts-status');
    const resultEl = element('hogwarts-result');

    let busy = false;

    function setBusy(isBusy) {
      busy = !!isBusy;
      if (refreshEl) {
        refreshEl.disabled = busy;
        if (refreshEl.classList && typeof refreshEl.classList.toggle === 'function') refreshEl.classList.toggle('is-busy', isBusy);
      }
      if (clearEl) clearEl.disabled = busy;
      if (formEl && formEl.setAttribute) formEl.setAttribute('aria-busy', busy ? 'true' : 'false');
    }

    function setStatus(message, isError, isSuccess) {
      if (!statusEl) return;
      statusEl.textContent = message;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-error', !!isError);
        statusEl.classList.toggle('is-success', !!isSuccess && !isError);
      }
    }

    function clearResults() {
      if (resultEl) {
        resultEl.textContent = '';
        if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
          resultEl.classList.add('is-empty');
        }
      }
      setStatus('Cleared. Nothing was saved on this device.', false, false);
    }

    function textLine(className, message) {
      const line = doc.createElement('p');
      line.className = className;
      line.textContent = message;
      return line;
    }

    function renderCharacter(character) {
      if (!resultEl) return;
      resultEl.textContent = '';
      if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
        resultEl.classList.remove('is-empty');
      }

      const item = doc.createElement('article');
      item.className = 'feed-item hogwarts-item';

      const houseLabel = typeof character.house === 'string' ? character.house : 'house not reported';
      if (item.setAttribute) {
        item.setAttribute('aria-label', character.name + ', ' + houseLabel);
      }

      if (typeof character.house === 'string') {
        const houseKey = character.house.toLowerCase();
        if (item.classList && typeof item.classList.add === 'function') {
          item.classList.add('hogwarts-house-' + houseKey);
        }
      }

      const title = doc.createElement('h3');
      title.className = 'hogwarts-title';
      title.textContent = character.name;
      item.appendChild(title);

      item.appendChild(textLine('hogwarts-house', typeof character.house === 'string'
        ? 'House: ' + character.house
        : 'House not reported by the API'));

      const speciesParts = [];
      if (typeof character.species === 'string') speciesParts.push('Species: ' + character.species);
      if (typeof character.ancestry === 'string') speciesParts.push('Ancestry: ' + character.ancestry);
      if (speciesParts.length > 0) item.appendChild(textLine('hogwarts-species', speciesParts.join(' | ')));

      if (typeof character.actor === 'string') {
        item.appendChild(textLine('hogwarts-actor', 'Played by ' + character.actor));
      }

      if (typeof character.patronus === 'string') {
        item.appendChild(textLine('hogwarts-patronus', 'Patronus: ' + character.patronus));
      }

      const wandParts = [];
      if (typeof character.wandWood === 'string') wandParts.push('wood: ' + character.wandWood);
      if (typeof character.wandCore === 'string') wandParts.push('core: ' + character.wandCore);
      if (wandParts.length > 0) item.appendChild(textLine('hogwarts-wand', 'Wand ' + wandParts.join(', ')));

      if (typeof character.yearOfBirth === 'number') {
        item.appendChild(textLine('hogwarts-born', 'Born around ' + character.yearOfBirth));
      }

      if (typeof character.dropped === 'number' && character.dropped > 0) {
        item.appendChild(textLine('hogwarts-dropped',
          'Dropped ' + character.dropped + ' unreadable' + (character.dropped === 1 ? ' entry' : ' entries') + ' reported by the API.'));
      }

      const source = doc.createElement('p');
      source.className = 'hogwarts-source';
      const link = doc.createElement('a');
      link.href = 'https://hp-api.onrender.com';
      link.textContent = 'Source: HP-API (free public API)';
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('target', '_blank');
      link.setAttribute('aria-label', 'Open the HP-API website in a new tab');
      source.appendChild(link);
      item.appendChild(source);

      resultEl.appendChild(item);
    }

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesHogwarts !== 'function') {
        setStatus('The Hogwarts codex is unavailable in this environment.', true, false);
        return;
      }
      setBusy(true);
      setStatus('Loading a character from the public HP-API...', false, false);
      try {
        const character = await api.fetchesHogwarts(fetchImpl);
        renderCharacter(character);
        setStatus('Loaded ' + character.name + ' at ' + now() + '. Nothing is saved on this device.', false, true);
      } catch (error) {
        const friendly = typeof api.classifiesError === 'function' ? api.classifiesError(error) : null;
        const typed = error && typeof error.originalMessage === 'string' && error.originalMessage.length > 0
          ? String(error.message || '')
          : '';
        setStatus(friendly || typed || 'The character could not load. Check your connection and try again.', true, false);
      } finally {
        setBusy(false);
      }
    }

    const submitHandler = function (event) {
      event.preventDefault();
      onRefresh();
    };

    if (formEl && typeof formEl.addEventListener === 'function') {
      formEl.addEventListener('submit', submitHandler);
    }
    if (clearEl && typeof clearEl.addEventListener === 'function') {
      clearEl.addEventListener('click', function () { clearResults(); });
    }

    return {
      onRefresh: onRefresh,
      onClear: clearResults,
      detach() {
        if (formEl && typeof formEl.removeEventListener === 'function') {
          formEl.removeEventListener('submit', submitHandler);
        }
      }
    };
  }

  const ui = { CARD_ID: CARD_ID, attachHogwartsUi: attachHogwartsUi };
  if (typeof module !== 'undefined' && module.exports) module.exports = ui;
  root.DaymarkHogwartsUi = ui;
})(typeof globalThis !== 'undefined' ? globalThis : this);
