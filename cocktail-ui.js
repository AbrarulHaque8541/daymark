(function (root) {
  'use strict';

  // Cocktail spotlight glance UI wiring for the web prototype, powered by
  // the keyless public TheCocktailDB API (thecocktaildb.com). A
  // deliberately stateless card: nothing is saved on this device, so there
  // is no storage key, no boot-time storage reads, and Clear only empties
  // the view. The card markup is injected here instead of being
  // hand-placed in index.html. Mirrors the openalex-ui.js lifecycle:
  // attachCocktailUi(env) is fully injectable for unit tests, with an
  // internal busy-guard for concurrency. There is NO user text input at
  // all: the request URL is a single pinned constant. The thumbnail is
  // rendered only from the pinned same-host media prefix, lazy and
  // no-referrer, and degrades to a text line when the API serves none.

  const CARD_ID = 'cocktail-card';

  function ensureCard(doc) {
    const existing = typeof doc.getElementById === 'function' ? doc.getElementById(CARD_ID) : null;
    if (existing) return existing;

    if (typeof doc.createElement !== 'function') throw new Error('Cocktail card host is unavailable.');

    const aside = doc.createElement('aside');
    aside.id = CARD_ID;
    aside.className = 'briefing-card';
    aside.setAttribute('aria-labelledby', 'cocktail-heading');
    aside.setAttribute('aria-describedby', 'cocktail-description');

    const heading = doc.createElement('h2');
    heading.id = 'cocktail-heading';
    heading.textContent = 'Cocktail spotlight';
    aside.appendChild(heading);

    const description = doc.createElement('p');
    description.className = 'briefing-description';
    description.id = 'cocktail-description';
    description.textContent = 'Pull one random drink recipe from the free public TheCocktailDB API (no account, no API key). The lookup runs on demand, directly over HTTPS, and nothing is saved on this device, online or offline.';
    aside.appendChild(description);

    const form = doc.createElement('form');
    form.id = 'cocktail-form';
    form.setAttribute('novalidate', 'novalidate');
    form.setAttribute('aria-label', 'Load a random cocktail recipe');

    const refreshButton = doc.createElement('button');
    refreshButton.id = 'cocktail-refresh';
    refreshButton.className = 'button button-primary';
    refreshButton.setAttribute('type', 'submit');
    refreshButton.setAttribute('title', 'Load a random cocktail recipe');
    refreshButton.textContent = 'Load recipe';
    form.appendChild(refreshButton);

    const clearButton = doc.createElement('button');
    clearButton.id = 'cocktail-clear';
    clearButton.className = 'button button-quiet';
    clearButton.setAttribute('type', 'button');
    clearButton.setAttribute('title', 'Clear the current recipe from the card');
    clearButton.textContent = 'Clear';
    form.appendChild(clearButton);

    aside.appendChild(form);

    const status = doc.createElement('p');
    status.id = 'cocktail-status';
    status.className = 'feed-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('tabindex', '-1');
    status.textContent = 'Tap Load recipe to pull from the public TheCocktailDB API. Nothing is saved on this device.';
    aside.appendChild(status);

    const result = doc.createElement('div');
    result.id = 'cocktail-result';
    result.className = 'feed-list is-empty';
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('role', 'region');
    result.setAttribute('aria-label', 'Cocktail recipe result');
    aside.appendChild(result);

    const body = doc.body;
    if (body && typeof body.appendChild === 'function') {
      const anchor = typeof doc.getElementById === 'function' ? doc.getElementById('openalex-card') : null;
      if (anchor && anchor.parentNode === body && typeof body.insertBefore === 'function') {
        body.insertBefore(aside, anchor.nextSibling || null);
      } else {
        body.appendChild(aside);
      }
    }
    return aside;
  }

  function ingredientLines(ingredients) {
    if (!Array.isArray(ingredients) || ingredients.length < 1) return [];
    const lines = [];
    for (let i = 0; i < ingredients.length; i += 1) {
      const pair = ingredients[i];
      if (!pair || typeof pair !== 'object') continue;
      lines.push(pair.measure ? pair.name + ' \u2014 ' + pair.measure : pair.name + ' (amount not reported by the API)');
    }
    return lines;
  }

  function attachCocktailUi(env) {
    env = env || {};
    const doc = env.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { onRefresh() {}, onClear() {}, detach() {} };

    const win = env.window || (typeof window !== 'undefined' ? window : null);
    const api = env.cocktailApi || (typeof root.DaymarkCocktail !== 'undefined' ? root.DaymarkCocktail : null);
    const now = typeof env.now === 'function' ? env.now : () => new Date().toISOString();
    const fetchImpl = env.fetch
      || (win && typeof win.fetch === 'function' ? (input, init) => win.fetch(input, init) : null);

    ensureCard(doc);

    function element(id) {
      return typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
    }

    const refreshEl = element('cocktail-refresh');
    const clearEl = element('cocktail-clear');
    const formEl = element('cocktail-form');
    const statusEl = element('cocktail-status');
    const resultEl = element('cocktail-result');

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

    function setStatus(message, isError) {
      if (!statusEl) return;
      statusEl.textContent = message;
      if (statusEl.classList && typeof statusEl.classList.toggle === 'function') {
        statusEl.classList.toggle('is-error', !!isError);
      }
    }

    function clearResults() {
      if (resultEl) {
        resultEl.textContent = '';
        if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
          resultEl.classList.add('is-empty');
        }
      }
      setStatus('Cleared. Nothing was saved on this device.', false);
    }

    function metaLine(cocktail) {
      const parts = [];
      if (cocktail.category) parts.push(cocktail.category);
      if (cocktail.alcoholClass) parts.push(cocktail.alcoholClass);
      if (cocktail.glass) parts.push('serve in ' + cocktail.glass);
      if (parts.length < 1) return 'Details not reported by the API';
      return parts.join(' \u00b7 ');
    }

    function renderCocktail(cocktail) {
      if (!resultEl) return;
      resultEl.textContent = '';
      if (resultEl.classList && typeof resultEl.classList.toggle === 'function') {
        resultEl.classList.remove('is-empty');
      }

      const item = doc.createElement('article');
      item.className = 'feed-item cocktail-item';

      const title = doc.createElement('h3');
      title.className = 'cocktail-title';
      title.textContent = cocktail.name;
      item.appendChild(title);

      const meta = doc.createElement('p');
      meta.className = 'cocktail-meta';
      meta.textContent = metaLine(cocktail);
      item.appendChild(meta);

      if (cocktail.ibaBadge) {
        const badge = doc.createElement('p');
        badge.className = 'cocktail-badge';
        badge.textContent = 'IBA: ' + cocktail.ibaBadge;
        item.appendChild(badge);
      }

      if (cocktail.thumbUrl && cocktail.thumbUrl.lastIndexOf('https://www.thecocktaildb.com/images/media/drink/', 0) === 0) {
        const image = doc.createElement('img');
        image.className = 'cocktail-thumb';
        image.src = cocktail.thumbUrl;
        image.alt = 'Photo of ' + cocktail.name;
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        item.appendChild(image);
      } else {
        const noImage = doc.createElement('p');
        noImage.className = 'cocktail-no-image';
        noImage.textContent = 'Photo not reported by the API';
        item.appendChild(noImage);
      }

      const lines = ingredientLines(cocktail.ingredients);
      if (lines.length > 0) {
        const headingEl = doc.createElement('h4');
        headingEl.textContent = 'Ingredients';
        item.appendChild(headingEl);
        const list = doc.createElement('ul');
        list.className = 'cocktail-ingredients';
        for (let i = 0; i < lines.length; i += 1) {
          const entry = doc.createElement('li');
          entry.textContent = lines[i];
          list.appendChild(entry);
        }
        item.appendChild(list);
      } else {
        const none = doc.createElement('p');
        none.textContent = 'Ingredient list not reported by the API';
        item.appendChild(none);
      }

      if (cocktail.instructions) {
        const steps = doc.createElement('p');
        steps.className = 'cocktail-instructions';
        steps.textContent = cocktail.instructions;
        item.appendChild(steps);
      } else {
        const noSteps = doc.createElement('p');
        noSteps.textContent = 'Instructions not reported by the API';
        item.appendChild(noSteps);
      }

      const source = doc.createElement('p');
      source.className = 'cocktail-source';
      const link = doc.createElement('a');
      link.href = 'https://www.thecocktaildb.com';
      link.textContent = 'Source: TheCocktailDB (free public API)';
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('target', '_blank');
      link.setAttribute('aria-label', 'Open the TheCocktailDB website in a new tab');
      source.appendChild(link);
      item.appendChild(source);

      resultEl.appendChild(item);
    }

    async function onRefresh() {
      if (busy) return;
      if (!api || typeof api.fetchesRandomCocktail !== 'function') {
        setStatus('The cocktail card is unavailable in this environment.', true);
        return;
      }
      setBusy(true);
      setStatus('Loading a random recipe from TheCocktailDB...', false);
      try {
        const cocktail = await api.fetchesRandomCocktail(fetchImpl);
        renderCocktail(cocktail);
        setStatus('Loaded ' + cocktail.name + ' at ' + now() + '. Nothing is saved on this device.', false);
      } catch (error) {
        const friendly = typeof api.classifiesError === 'function' ? api.classifiesError(error) : null;
        const typed = error && typeof error.originalMessage === 'string' && error.originalMessage.length > 0
          ? String(error.message || '')
          : '';
        setStatus(friendly || typed || 'The cocktail card could not load. Check your connection and try again.', true);
      } finally {
        setBusy(false);
      }
    }

    if (formEl && typeof formEl.addEventListener === 'function') {
      formEl.addEventListener('submit', function (event) {
        event.preventDefault();
        onRefresh();
      });
    }
    if (clearEl && typeof clearEl.addEventListener === 'function') {
      clearEl.addEventListener('click', function () { clearResults(); });
    }

    return {
      onRefresh: onRefresh,
      onClear: clearResults,
      detach() {
        if (formEl && typeof formEl.removeEventListener === 'function') {
          formEl.removeEventListener('submit', onRefresh);
        }
      }
    };
  }

  const ui = { CARD_ID: CARD_ID, attachCocktailUi: attachCocktailUi };
  if (typeof module !== 'undefined' && module.exports) module.exports = ui;
  root.DaymarkCocktailUi = ui;
})(typeof globalThis !== 'undefined' ? globalThis : this);
