(() => {
  if (window.__BINGO_CARTELA_DECK_SELECTOR__) return;
  window.__BINGO_CARTELA_DECK_SELECTOR__ = true;

  const API_BASE = 'http://localhost:5000/api';
  const DEFAULT_DECKS = [
    { id: 'africa', label: 'Africa Cartela', totalCards: 150 },
    { id: 'dallol', label: 'Dallol Cartela', totalCards: 150 },
    { id: 'addis', label: 'Addis Cartela', totalCards: 100 },
    { id: 'world', label: 'World Cartela', totalCards: 150 },
    { id: 'kiya', label: 'Kiya Cartela', totalCards: 150 }
  ];

  let selectedDeck = 'africa';
  let decks = DEFAULT_DECKS;
  let lastToken = null;
  let loading = false;
  let saving = false;
  let message = '';
  let refreshTimer = null;

  function authInfo() {
    try {
      const token = localStorage.getItem('token');
      if (!token) return { token: null, role: null };
      const encoded = token.split('.')[1];
      const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
      return { token, role: JSON.parse(atob(padded)).role || null };
    } catch {
      return { token: null, role: null };
    }
  }

  function selectedDeckDetails() {
    return decks.find((deck) => deck.id === selectedDeck) || DEFAULT_DECKS[0];
  }

  function publishSelection() {
    const deck = selectedDeckDetails();
    const detail = { id: deck.id, label: deck.label, totalCards: deck.totalCards };
    window.__BINGO_CARTELA_DECK_STATE__ = detail;
    window.dispatchEvent(new CustomEvent('bingo-cartela-deck-change', { detail }));
    updateSelectionIndicator();
    enforceCardLimit();
  }

  function findSettingsForm() {
    const drawers = Array.from(document.querySelectorAll('.drawer-side'));
    for (const drawer of drawers) {
      for (const form of drawer.querySelectorAll('form')) {
        const found = Array.from(form.querySelectorAll('h1,h2,h3'))
          .some((heading) => heading.textContent.trim() === 'General Settings');
        if (found) return form;
      }
    }
    return null;
  }

  function createSettingsControl() {
    const section = document.createElement('section');
    section.id = 'bingoCartelaDeckSettings';
    section.innerHTML = `
      <div class="bingo-cartela-settings-title">
        <div>
          <h2>Cartela deck</h2>
          <p>Choose which printed cartela set this installation uses.</p>
        </div>
        <span id="bingoCartelaDeckAvailability"></span>
      </div>
      <label for="bingoCartelaDeckSelect">Choose Cartela</label>
      <select id="bingoCartelaDeckSelect" aria-label="Choose Cartela"></select>
      <p id="bingoCartelaDeckMessage" role="status"></p>
    `;
    section.querySelector('select').addEventListener('change', (event) => {
      selectDeck(event.target.value);
    });
    return section;
  }

  function ensureSettingsControl() {
    document.getElementById('bingoCartelaDeckSection')?.remove();

    const { token, role } = authInfo();
    const existing = document.getElementById('bingoCartelaDeckSettings');
    if (role !== 'retail') {
      existing?.remove();
      return;
    }

    const form = findSettingsForm();
    if (!form) return;

    let section = existing;
    if (!section || !form.contains(section)) {
      section = createSettingsControl();
      const generalHeading = Array.from(form.querySelectorAll('h1,h2,h3'))
        .find((heading) => heading.textContent.trim() === 'General Settings');
      form.insertBefore(section, generalHeading || form.firstChild);
    }

    renderSettingsControl();
    if (token && token !== lastToken && !loading) {
      lastToken = token;
      loadDecks(token);
    }
  }

  function renderSettingsControl() {
    const section = document.getElementById('bingoCartelaDeckSettings');
    if (!section) return;

    const select = section.querySelector('#bingoCartelaDeckSelect');
    const signature = decks.map((deck) => (
      `${deck.id}:${deck.label}:${deck.totalCards}`
    )).join('|');

    if (select.dataset.optionsSignature !== signature) {
      select.dataset.optionsSignature = signature;
      select.replaceChildren(...decks.map((deck) => {
        const option = document.createElement('option');
        option.value = deck.id;
        option.textContent = `${deck.label} — ${deck.totalCards} cartelas`;
        return option;
      }));
    }

    select.value = selectedDeck;
    select.disabled = loading || saving;

    const deck = selectedDeckDetails();
    const availability = section.querySelector('#bingoCartelaDeckAvailability');
    const availabilityText = `${deck.totalCards} available`;
    if (availability.textContent !== availabilityText) {
      availability.textContent = availabilityText;
    }

    const status = section.querySelector('#bingoCartelaDeckMessage');
    const statusText = loading ? 'Loading cartela decks…' : message;
    if (status.textContent !== statusText) status.textContent = statusText;
    status.classList.toggle('error', message.startsWith('Could not'));
  }

  async function loadDecks(token) {
    loading = true;
    message = '';
    renderSettingsControl();
    try {
      const response = await fetch(`${API_BASE}/cartela-decks`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'Could not load cartela decks.');
      decks = Array.isArray(body.decks) && body.decks.length ? body.decks : DEFAULT_DECKS;
      selectedDeck = body.selectedDeck || 'africa';
      message = `${selectedDeckDetails().label} is active`;
      publishSelection();
    } catch (error) {
      console.error('[CartelaDeck] Could not load selection:', error);
      message = 'Could not load cartela decks';
    } finally {
      loading = false;
      renderSettingsControl();
    }
  }

  async function selectDeck(deckId) {
    if (!decks.some((deck) => deck.id === deckId) || deckId === selectedDeck) return;
    const { token } = authInfo();
    if (!token) return;

    saving = true;
    message = 'Saving…';
    renderSettingsControl();
    try {
      const response = await fetch(`${API_BASE}/cartela-deck`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ deckId })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'Could not change cartela deck.');
      selectedDeck = body.selectedDeck;
      message = `${selectedDeckDetails().label} is active`;
      publishSelection();
    } catch (error) {
      console.error('[CartelaDeck] Could not update selection:', error);
      message = 'Could not change cartela deck';
    } finally {
      saving = false;
      renderSettingsControl();
    }
  }

  function updateSelectionIndicator() {
    const grid = document.querySelector('.selectcard-color.bingo-card .number-scroll-container');
    const host = grid?.closest('.selectcard-color.bingo-card');
    const oldIndicator = document.getElementById('bingoCartelaDeckIndicator');
    if (!grid || !host) {
      oldIndicator?.remove();
      return;
    }

    let indicator = oldIndicator;
    if (!indicator || !host.contains(indicator)) {
      indicator = document.createElement('div');
      indicator.id = 'bingoCartelaDeckIndicator';
      indicator.setAttribute('aria-live', 'polite');
      host.insertBefore(indicator, grid);
    }

    const deck = selectedDeckDetails();
    const signature = `${deck.id}:${deck.label}:${deck.totalCards}`;
    if (indicator.dataset.deckSignature !== signature) {
      indicator.dataset.deckSignature = signature;
      indicator.innerHTML = `
        <span>Cartela set</span>
        <strong>${deck.label}</strong>
        <small>${deck.totalCards} cartelas</small>
      `;
    }
  }

  function enforceCardLimit() {
    const maxCardId = Number(selectedDeckDetails().totalCards) || 150;
    const numbers = document.querySelectorAll(
      '.selectcard-color.bingo-card .number-scroll-container .number'
    );

    for (const element of numbers) {
      const cardId = Number(String(element.textContent || '').trim());
      const unavailable = Number.isInteger(cardId) && cardId > maxCardId;
      if (unavailable && element.classList.contains('selected')) element.click();
      element.hidden = unavailable;
      element.setAttribute('aria-hidden', String(unavailable));
    }
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      ensureSettingsControl();
      updateSelectionIndicator();
      enforceCardLimit();
    }, 30);
  }

  function addStyles() {
    const style = document.createElement('style');
    style.id = 'bingoCartelaDeckStyles';
    style.textContent = `
      #bingoCartelaDeckSettings {
        width: 100%; margin: 14px 0 18px; padding: 18px;
        border: 1px solid rgba(11,95,165,.2); border-radius: 12px;
        background: rgba(255,255,255,.48);
      }
      .bingo-cartela-settings-title {
        display: flex; align-items: flex-start; justify-content: space-between;
        gap: 16px; margin-bottom: 14px;
      }
      .bingo-cartela-settings-title h2 {
        margin: 0 0 3px; color: #0f172a; font-size: 18px; font-weight: 800;
      }
      .bingo-cartela-settings-title p {
        margin: 0; color: #64748b; font-size: 12px;
      }
      #bingoCartelaDeckAvailability {
        flex: 0 0 auto; padding: 4px 8px; border-radius: 999px;
        color: #075985; background: #e0f2fe; font-size: 11px; font-weight: 800;
      }
      #bingoCartelaDeckSettings label {
        display: block; margin-bottom: 6px; color: #334155;
        font-size: 13px; font-weight: 800;
      }
      #bingoCartelaDeckSelect {
        width: 100%; height: 46px; padding: 0 38px 0 12px;
        border: 1px solid #94a3b8; border-radius: 8px;
        color: #0f172a; background: #fff; font-size: 15px; font-weight: 700;
      }
      #bingoCartelaDeckSelect:focus {
        border-color: #0b5fa5; outline: 3px solid rgba(11,95,165,.14);
      }
      #bingoCartelaDeckMessage {
        min-height: 16px; margin: 7px 0 0; color: #047857;
        font-size: 11px; font-weight: 700;
      }
      #bingoCartelaDeckMessage.error { color: #b91c1c; }
      #bingoCartelaDeckIndicator {
        display: flex; align-items: baseline; gap: 8px; margin: 0 8px 10px;
        padding: 8px 11px; border: 1px solid rgba(11,95,165,.2);
        border-radius: 8px; background: rgba(11,95,165,.08);
        color: #0b5fa5; font-size: 12px;
      }
      #bingoCartelaDeckIndicator strong { font-size: 14px; }
      #bingoCartelaDeckIndicator small { margin-left: auto; color: #64748b; }
    `;
    document.head.appendChild(style);
  }

  function init() {
    document.getElementById('bingoCartelaDeckStyles')?.remove();
    addStyles();
    publishSelection();
    const observer = new MutationObserver(scheduleRefresh);
    observer.observe(document.getElementById('root') || document.body, {
      childList: true,
      subtree: true
    });
    scheduleRefresh();
    setInterval(() => {
      if (!document.hidden) scheduleRefresh();
    }, 1500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
