(() => {
  if (window.__BINGO_OFFLINE_LOCAL_ROOM_BRIDGE__) return;
  window.__BINGO_OFFLINE_LOCAL_ROOM_BRIDGE__ = true;

  const TOTAL_FALLBACK = 150;
  const selectedCards = new Set();
  const suppressedMobileChanges = new Map();
  let roomStatus = { running: false, selectionOpen: true };
  let cardMap = new Map();
  let cardGrid = null;
  let wasGridVisible = false;
  let lastRole = null;
  let syncTimer = null;
  let localRoomButton = null;

  function decodeRole() {
    try {
      const token = localStorage.getItem('token');
      if (!token) return null;
      const part = token.split('.')[1];
      if (!part) return null;
      const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
      return JSON.parse(atob(padded)).role || null;
    } catch {
      return null;
    }
  }

  function visible(el) {
    if (!el || !el.isConnected) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 5 && rect.height > 5;
  }

  function numericId(el) {
    const text = String(el?.textContent || '').trim();
    if (!/^\d{1,3}$/.test(text)) return null;
    const id = Number(text);
    return Number.isInteger(id) && id >= 1 && id <= 10000 ? id : null;
  }

  function clickableNumberElements() {
    const nodes = document.querySelectorAll(
      'button,[role="button"],[class*="ticket" i],[class*="card" i],[class*="cartela" i]'
    );
    const results = [];
    for (const el of nodes) {
      if (!visible(el)) continue;
      const id = numericId(el);
      if (!id) continue;
      const style = getComputedStyle(el);
      const likely =
        el.tagName === 'BUTTON' ||
        el.getAttribute('role') === 'button' ||
        style.cursor === 'pointer' ||
        /ticket|card|cartela/i.test(String(el.className || ''));
      if (likely) results.push({ el, id });
    }
    return results;
  }

  function findGrid() {
    const items = clickableNumberElements();
    if (items.length < 80) return { grid: null, map: new Map() };

    const scores = new Map();
    for (const item of items) {
      let parent = item.el.parentElement;
      let depth = 0;
      while (parent && depth < 6) {
        if (!scores.has(parent)) scores.set(parent, new Set());
        scores.get(parent).add(item.id);
        parent = parent.parentElement;
        depth += 1;
      }
    }

    let best = null;
    let bestCount = 0;
    let bestArea = Infinity;
    for (const [container, ids] of scores.entries()) {
      if (ids.size < 80 || !visible(container)) continue;
      const rect = container.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (ids.size > bestCount || (ids.size === bestCount && area < bestArea)) {
        best = container;
        bestCount = ids.size;
        bestArea = area;
      }
    }

    if (!best) return { grid: null, map: new Map() };

    const map = new Map();
    for (const item of items) {
      if (!best.contains(item.el)) continue;
      const current = map.get(item.id);
      if (!current || item.el.getBoundingClientRect().width < current.getBoundingClientRect().width) {
        map.set(item.id, item.el);
      }
    }

    return { grid: best, map };
  }

  function totalCards() {
    if (cardMap.size) {
      return Math.max(TOTAL_FALLBACK, ...cardMap.keys());
    }
    return TOTAL_FALLBACK;
  }

  function desktopState() {
    return {
      totalCards: totalCards(),
      selectedCards: [...selectedCards].sort((a, b) => a - b),
      cartelaType: 'default',
      cartelaLabel: 'Cartela'
    };
  }

  function scheduleDesktopState(delay = 80) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
      try {
        await window.electronAPI?.mobileRoomSetDesktopState?.(desktopState());
      } catch (error) {
        console.error('[LocalRoom] Could not publish desktop state:', error);
      }
    }, delay);
  }

  async function setDesktopCard(id, selected) {
    if (!roomStatus?.running) return;
    try {
      roomStatus = await window.electronAPI.mobileRoomSetCard(id, selected);
      paintButton();
    } catch (error) {
      console.error('[LocalRoom] Could not sync desktop cartela:', error);
    }
  }

  function findCardFromTarget(target) {
    if (!(target instanceof Element)) return null;
    for (const [id, el] of cardMap.entries()) {
      if (el === target || el.contains(target)) return { id, el };
    }
    return null;
  }

  function handleDesktopClick(event) {
    const match = findCardFromTarget(event.target);
    if (!match) return;

    const id = match.id;
    const suppressTarget = suppressedMobileChanges.get(id);

    setTimeout(() => {
      if (suppressTarget !== undefined) {
        suppressedMobileChanges.delete(id);
        if (suppressTarget) selectedCards.add(id);
        else selectedCards.delete(id);
        scheduleDesktopState();
        return;
      }

      const selected = !selectedCards.has(id);
      if (selected) selectedCards.add(id);
      else selectedCards.delete(id);

      setDesktopCard(id, selected);
      scheduleDesktopState();
    }, 0);
  }

  function applyMobileChange(change) {
    const id = Number(change?.cardId);
    const selected = Boolean(change?.selected);
    if (!Number.isInteger(id) || id < 1) return;
    if (selectedCards.has(id) === selected) return;

    suppressedMobileChanges.set(id, selected);
    const el = cardMap.get(id);

    if (el && visible(el)) {
      el.click();
    } else {
      if (selected) selectedCards.add(id);
      else selectedCards.delete(id);
      suppressedMobileChanges.delete(id);
      scheduleDesktopState();
    }
  }

  function ensureButton() {
    const role = decodeRole();

    if (role !== 'retail') {
      if (localRoomButton) localRoomButton.style.display = 'none';
      if (lastRole === 'retail' && roomStatus?.running) {
        window.electronAPI?.mobileRoomStop?.().catch(() => {});
      }
      lastRole = role;
      return;
    }

    lastRole = role;

    if (!localRoomButton) {
      localRoomButton = document.createElement('button');
      localRoomButton.id = 'bingoOfflineLocalRoomButton';
      localRoomButton.type = 'button';
      localRoomButton.innerHTML = '<span class="lr-phone">▣</span><span>Local Room</span><i></i>';
      localRoomButton.title = 'Open Local Cartela Room';
      localRoomButton.addEventListener('click', async () => {
        try {
          scheduleDesktopState(0);
          await new Promise((resolve) => setTimeout(resolve, 100));
          await window.electronAPI.mobileRoomOpenControlWindow();
        } catch (error) {
          console.error('[LocalRoom] Could not open control window:', error);
          alert(error.message || 'Could not open Local Cartela Room.');
        }
      });
      document.body.appendChild(localRoomButton);
    }

    localRoomButton.style.display = cardGrid && visible(cardGrid) ? 'flex' : 'none';
    paintButton();
  }

  function paintButton() {
    if (!localRoomButton) return;
    localRoomButton.classList.toggle('running', Boolean(roomStatus?.running));
    const dot = localRoomButton.querySelector('i');
    if (dot) dot.title = roomStatus?.running ? 'Room running' : 'Room off';
    localRoomButton.title = roomStatus?.running
      ? `Local Cartela Room running · Game ${roomStatus.roundNumber || 1}`
      : 'Open Local Cartela Room';
  }

  async function inspectLifecycle() {
    const found = findGrid();
    cardGrid = found.grid;
    cardMap = found.map;
    const gridVisible = Boolean(cardGrid && visible(cardGrid));

    if (gridVisible && !wasGridVisible) {
      if (roomStatus?.running && roomStatus?.selectionOpen === false) {
        selectedCards.clear();
        try {
          roomStatus = await window.electronAPI.mobileRoomNewRound();
        } catch (error) {
          console.error('[LocalRoom] Could not open next round:', error);
        }
      }
      scheduleDesktopState(0);
    }

    if (!gridVisible && wasGridVisible) {
      if (roomStatus?.running && roomStatus?.selectionOpen !== false && selectedCards.size > 0) {
        try {
          roomStatus = await window.electronAPI.mobileRoomLockSelection();
        } catch (error) {
          console.error('[LocalRoom] Could not lock cartela selection:', error);
        }
      }
    }

    wasGridVisible = gridVisible;
    ensureButton();
  }

  function addStyles() {
    const style = document.createElement('style');
    style.textContent = `
      #bingoOfflineLocalRoomButton {
        position: fixed;
        top: 14px;
        right: 78px;
        z-index: 2147483000;
        min-height: 40px;
        display: none;
        align-items: center;
        gap: 8px;
        border: 0;
        border-radius: 11px;
        padding: 9px 13px;
        color: #fff;
        background: #4f46e5;
        box-shadow: 0 8px 24px rgba(0,0,0,.18);
        font: 700 13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;
        cursor: pointer;
      }
      #bingoOfflineLocalRoomButton:hover { background: #4338ca; }
      #bingoOfflineLocalRoomButton.running { background: #16a34a; }
      #bingoOfflineLocalRoomButton.running:hover { background: #15803d; }
      #bingoOfflineLocalRoomButton i {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #d1d5db;
      }
      #bingoOfflineLocalRoomButton.running i { background: #dcfce7; }
      #bingoOfflineLocalRoomButton .lr-phone { font-size: 15px; }
    `;
    document.head.appendChild(style);
  }

  async function init() {
    if (!window.electronAPI?.mobileRoomGetStatus) {
      console.warn('[LocalRoom] Electron bridge is not available.');
      return;
    }

    addStyles();
    document.addEventListener('click', handleDesktopClick, true);

    try {
      roomStatus = await window.electronAPI.mobileRoomGetStatus();
    } catch (error) {
      console.error('[LocalRoom] Could not read room status:', error);
    }

    window.electronAPI.onMobileRoomStatus?.((status) => {
      roomStatus = status || { running: false };
      paintButton();
    });

    window.electronAPI.onMobileRoomCardChange?.((change) => {
      applyMobileChange(change);
    });

    await inspectLifecycle();
    setInterval(inspectLifecycle, 700);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
