(() => {
  if (window.__BINGO_OFFLINE_LOCAL_ROOM_BRIDGE_V3__) return;
  window.__BINGO_OFFLINE_LOCAL_ROOM_BRIDGE_V3__ = true;

  const TOTAL_FALLBACK = 150;

  const selectedCards = new Set();
  const suppressedMobileChanges = new Map();

  let roomStatus = { running: false, selectionOpen: true };
  let cardMap = new Map();
  let cardGrid = null;
  let wasGridVisible = false;
  let lastGridSignature = '';
  let lastRole = null;
  let syncTimer = null;
  let sidebarLink = null;

  function decodeRole() {
    try {
      const token = localStorage.getItem('token');
      if (!token) return null;

      const part = token.split('.')[1];
      if (!part) return null;

      const normalized = part
        .replace(/-/g, '+')
        .replace(/_/g, '/');

      const padded =
        normalized +
        '='.repeat((4 - (normalized.length % 4)) % 4);

      return JSON.parse(atob(padded)).role || null;
    } catch {
      return null;
    }
  }

  function visible(el) {
    if (!el || !el.isConnected) return false;

    const style = getComputedStyle(el);

    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      Number(style.opacity) === 0
    ) {
      return false;
    }

    const rect = el.getBoundingClientRect();
    return rect.width > 5 && rect.height > 5;
  }

  function numericId(el) {
    const text = String(el?.textContent || '').trim();

    if (!/^\d{1,3}$/.test(text)) return null;

    const id = Number(text);

    return (
      Number.isInteger(id) &&
      id >= 1 &&
      id <= 10000
    )
      ? id
      : null;
  }

  function buildMap(elements) {
    const map = new Map();

    for (const el of elements) {
      if (!visible(el)) continue;

      const id = numericId(el);

      if (!id) continue;

      if (!map.has(id)) {
        map.set(id, el);
      }
    }

    return map;
  }

  function findReactCartelaGrid() {
    // Exact Bingo Offline React structure:
    //
    // <div class="selectcard-color bingo-card">
    //   ...
    //   <div class="number-scroll-container">
    //     <div class="number selected?"><div>1</div></div>
    //     ...
    //
    // The old bridge did not include ".number", so phone selections had
    // no desktop element to click.
    const exact = Array.from(
      document.querySelectorAll(
        '.selectcard-color.bingo-card .number-scroll-container .number'
      )
    );

    const exactMap = buildMap(exact);

    if (exactMap.size >= 80) {
      return {
        grid:
          exact[0]?.closest('.number-scroll-container') ||
          exact[0]?.parentElement ||
          null,
        map: exactMap
      };
    }

    // Less-specific fallback for theme/layout variations.
    const numberContainers = Array.from(
      document.querySelectorAll('.number-scroll-container')
    );

    let bestGrid = null;
    let bestMap = new Map();

    for (const container of numberContainers) {
      if (!visible(container)) continue;

      const map = buildMap(
        Array.from(
          container.querySelectorAll(
            '.number,[data-card-id],[data-ticket-id]'
          )
        )
      );

      if (map.size > bestMap.size) {
        bestGrid = container;
        bestMap = map;
      }
    }

    if (bestMap.size >= 80) {
      return {
        grid: bestGrid,
        map: bestMap
      };
    }

    // Fast exit on pages such as Settings/Reports: the real Bingo Offline
    // cartela screen always contains .number-scroll-container.
    if (!document.querySelector('.number-scroll-container')) {
      return {
        grid: null,
        map: new Map()
      };
    }

    // Generic fallback for future builds.
    const nodes = Array.from(
      document.querySelectorAll(
        [
          '.number',
          '[data-card-id]',
          '[data-ticket-id]',
          'button',
          '[role="button"]',
          '[class*="ticket" i]',
          '[class*="card" i]',
          '[class*="cartela" i]'
        ].join(',')
      )
    );

    const items = [];

    for (const el of nodes) {
      if (!visible(el)) continue;

      const id =
        Number(el.getAttribute?.('data-card-id')) ||
        Number(el.getAttribute?.('data-ticket-id')) ||
        numericId(el);

      if (!Number.isInteger(id) || id < 1 || id > 10000) {
        continue;
      }

      const style = getComputedStyle(el);

      const likely =
        el.classList?.contains('number') ||
        el.hasAttribute?.('data-card-id') ||
        el.hasAttribute?.('data-ticket-id') ||
        el.tagName === 'BUTTON' ||
        el.getAttribute?.('role') === 'button' ||
        style.cursor === 'pointer' ||
        /ticket|card|cartela/i.test(
          String(el.className || '')
        );

      if (likely) {
        items.push({ el, id });
      }
    }

    if (items.length < 80) {
      return {
        grid: null,
        map: new Map()
      };
    }

    const scores = new Map();

    for (const item of items) {
      let parent = item.el.parentElement;
      let depth = 0;

      while (parent && depth < 7) {
        if (!scores.has(parent)) {
          scores.set(parent, new Set());
        }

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

      if (
        ids.size > bestCount ||
        (
          ids.size === bestCount &&
          area < bestArea
        )
      ) {
        best = container;
        bestCount = ids.size;
        bestArea = area;
      }
    }

    if (!best) {
      return {
        grid: null,
        map: new Map()
      };
    }

    const map = new Map();

    for (const item of items) {
      if (!best.contains(item.el)) continue;

      const current = map.get(item.id);

      if (
        !current ||
        item.el.getBoundingClientRect().width <
          current.getBoundingClientRect().width
      ) {
        map.set(item.id, item.el);
      }
    }

    return {
      grid: best,
      map
    };
  }

  function totalCards() {
    const configuredTotal = Number(
      window.__BINGO_CARTELA_DECK_STATE__?.totalCards
    );

    if (Number.isInteger(configuredTotal) && configuredTotal > 0) {
      return configuredTotal;
    }

    if (!cardMap.size) return TOTAL_FALLBACK;

    return Math.max(...cardMap.keys());
  }

  function elementSelected(el) {
    if (!el) return false;

    if (el.classList?.contains('selected')) {
      return true;
    }

    if (
      el.getAttribute?.('aria-selected') === 'true' ||
      el.getAttribute?.('aria-pressed') === 'true'
    ) {
      return true;
    }

    return false;
  }

  function syncSelectionSetFromDOM() {
    if (cardMap.size < 1) return;

    selectedCards.clear();

    for (const [id, el] of cardMap.entries()) {
      if (elementSelected(el)) {
        selectedCards.add(id);
      }
    }
  }

  function desktopState() {
    syncSelectionSetFromDOM();

    const deck =
      window.__BINGO_CARTELA_DECK_STATE__ ||
      { id: 'africa', label: 'Africa Cartela' };

    return {
      totalCards: totalCards(),
      selectedCards: [...selectedCards]
        .sort((a, b) => a - b),
      cartelaType: deck.id,
      cartelaLabel: deck.label
    };
  }

  function scheduleDesktopState(delay = 80) {
    clearTimeout(syncTimer);

    syncTimer = setTimeout(async () => {
      try {
        await window.electronAPI
          ?.mobileRoomSetDesktopState
          ?.(desktopState());
      } catch (error) {
        console.error(
          '[LocalRoom] Could not publish desktop state:',
          error
        );
      }
    }, delay);
  }

  async function setRoomCard(id, selected) {
    if (!roomStatus?.running) return;

    try {
      roomStatus =
        await window.electronAPI.mobileRoomSetCard(
          id,
          selected
        );

      paintSidebarStatus();
    } catch (error) {
      console.error(
        '[LocalRoom] Could not sync desktop cartela:',
        error
      );
    }
  }

  function findCardFromTarget(target) {
    if (!(target instanceof Element)) {
      return null;
    }

    for (const [id, el] of cardMap.entries()) {
      if (
        el === target ||
        el.contains(target) ||
        target.closest?.('.number') === el
      ) {
        return { id, el };
      }
    }

    return null;
  }

  function handleDesktopClick(event) {
    const match = findCardFromTarget(event.target);

    if (!match) return;

    const id = match.id;

    setTimeout(() => {
      const actualSelected =
        elementSelected(
          cardMap.get(id) || match.el
        );

      if (
        suppressedMobileChanges.has(id)
      ) {
        suppressedMobileChanges.delete(id);

        if (actualSelected) {
          selectedCards.add(id);
        } else {
          selectedCards.delete(id);
        }

        scheduleDesktopState();
        return;
      }

      if (actualSelected) {
        selectedCards.add(id);
      } else {
        selectedCards.delete(id);
      }

      setRoomCard(id, actualSelected);
      scheduleDesktopState();
    }, 35);
  }

  function clickDesktopCartela(
    id,
    expectedSelected
  ) {
    const el = cardMap.get(id);

    if (!el || !visible(el)) {
      return false;
    }

    const before = elementSelected(el);

    if (before === expectedSelected) {
      if (expectedSelected) {
        selectedCards.add(id);
      } else {
        selectedCards.delete(id);
      }

      return true;
    }

    suppressedMobileChanges.set(
      id,
      expectedSelected
    );

    // React's onClick handler is on this ".number" element.
    // HTMLElement.click() creates a normal bubbling click event,
    // which lets React update its actual selectedTickets state.
    el.click();

    setTimeout(() => {
      const current = cardMap.get(id);
      const after = elementSelected(current || el);

      if (after !== expectedSelected) {
        console.warn(
          `[LocalRoom] Desktop cartela ${id} did not change to ` +
          `${expectedSelected ? 'selected' : 'unselected'}.`
        );
      }
    }, 120);

    return true;
  }

  function applyMobileChange(change) {
    const id = Number(change?.cardId);
    const selected = Boolean(change?.selected);

    if (
      !Number.isInteger(id) ||
      id < 1
    ) {
      return;
    }

    const el = cardMap.get(id);

    if (el) {
      const actual = elementSelected(el);

      if (actual === selected) {
        if (selected) {
          selectedCards.add(id);
        } else {
          selectedCards.delete(id);
        }

        return;
      }
    }

    if (
      clickDesktopCartela(
        id,
        selected
      )
    ) {
      return;
    }

    // Keep room state even if the selection screen is not currently visible.
    if (selected) {
      selectedCards.add(id);
    } else {
      selectedCards.delete(id);
    }
  }

  function applyRoomStatusToDesktop(status) {
    if (
      !status?.running ||
      cardMap.size < 80
    ) {
      return;
    }

    const wanted = new Set(
      (status.selectedCards || [])
        .map(Number)
        .filter(Number.isInteger)
    );

    for (const [id, el] of cardMap.entries()) {
      const actual = elementSelected(el);
      const target = wanted.has(id);

      if (
        actual !== target &&
        !suppressedMobileChanges.has(id)
      ) {
        clickDesktopCartela(
          id,
          target
        );
      }
    }
  }

  async function openLocalRoom() {
    try {
      syncSelectionSetFromDOM();
      scheduleDesktopState(0);

      await new Promise(
        (resolve) => setTimeout(resolve, 100)
      );

      await window.electronAPI
        .mobileRoomOpenControlWindow();
    } catch (error) {
      console.error(
        '[LocalRoom] Could not open control window:',
        error
      );

      alert(
        error.message ||
        'Could not open Local Cartela Room.'
      );
    }
  }

  function createSidebarLink() {
    const link = document.createElement('a');

    link.id =
      'bingoOfflineLocalRoomSidebarLink';

    link.className = 'link';
    link.href = '#local-room';

    link.innerHTML = `
      <div class="icon" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="1em"
          height="1em"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <rect x="6" y="2" width="12" height="20" rx="2"></rect>
          <line x1="10" y1="18" x2="14" y2="18"></line>
        </svg>
      </div>
      <div class="link_text">Local Room</div>
      <span
        id="bingoOfflineLocalRoomSidebarDot"
        class="bingo-offline-local-room-sidebar-dot"
        aria-hidden="true"
      ></span>
    `;

    link.addEventListener(
      'click',
      (event) => {
        event.preventDefault();
        event.stopPropagation();
        openLocalRoom();
      }
    );

    return link;
  }

  function ensureSidebarEntry() {
    const role = decodeRole();

    // Remove the old floating launcher from v1/v2.
    document
      .getElementById(
        'bingoOfflineLocalRoomButton'
      )
      ?.remove();

    if (role !== 'retail') {
      document
        .getElementById(
          'bingoOfflineLocalRoomSidebarLink'
        )
        ?.remove();

      sidebarLink = null;

      if (
        lastRole === 'retail' &&
        roomStatus?.running
      ) {
        window.electronAPI
          ?.mobileRoomStop
          ?.()
          .catch(() => {});
      }

      lastRole = role;
      return;
    }

    lastRole = role;

    const sidebar =
      document.querySelector('.sidebar');

    if (!sidebar) {
      sidebarLink = null;
      return;
    }

    let existing =
      sidebar.querySelector(
        '#bingoOfflineLocalRoomSidebarLink'
      );

    if (!existing) {
      existing = createSidebarLink();

      const logout =
        sidebar.querySelector(
          'a[href="/logout"]'
        );

      if (
        logout &&
        logout.parentElement
      ) {
        logout.parentElement.insertBefore(
          existing,
          logout
        );
      } else {
        const linkContainer =
          Array.from(sidebar.children)
            .find(
              (child) =>
                child.querySelector?.('a.link')
            ) ||
          sidebar;

        linkContainer.appendChild(
          existing
        );
      }
    }

    sidebarLink = existing;
    paintSidebarStatus();
  }

  function paintSidebarStatus() {
    if (
      !sidebarLink ||
      !sidebarLink.isConnected
    ) {
      return;
    }

    const running =
      Boolean(roomStatus?.running);

    sidebarLink.classList.toggle(
      'bingo-local-room-running',
      running
    );

    sidebarLink.title = running
      ? `Local Cartela Room running · Game ${
          roomStatus.roundNumber || 1
        }`
      : 'Open Local Cartela Room';

    const dot =
      sidebarLink.querySelector(
        '#bingoOfflineLocalRoomSidebarDot'
      );

    if (dot) {
      dot.classList.toggle(
        'running',
        running
      );
    }
  }


  // Keep the Local Room entry attached to React's sidebar.
  // React removes/recreates the sidebar when entering/leaving Play.
  // Reattach immediately instead of waiting for the slow lifecycle poll.
  let sidebarRefreshTimer = null;

  function scheduleSidebarRefresh() {
    if (
      sidebarLink &&
      sidebarLink.isConnected &&
      document.getElementById(
        'bingoOfflineLocalRoomSidebarLink'
      )
    ) {
      return;
    }

    clearTimeout(sidebarRefreshTimer);

    sidebarRefreshTimer = setTimeout(() => {
      sidebarRefreshTimer = null;
      ensureSidebarEntry();
    }, 24);
  }

  function startSidebarObserver() {
    const root =
      document.getElementById('root') ||
      document.body;

    if (!root) return;

    const observer = new MutationObserver(
      (mutations) => {
        if (
          sidebarLink &&
          sidebarLink.isConnected &&
          document.getElementById(
            'bingoOfflineLocalRoomSidebarLink'
          )
        ) {
          return;
        }

        for (const mutation of mutations) {
          if (
            mutation.type === 'childList' &&
            (
              mutation.addedNodes.length ||
              mutation.removedNodes.length
            )
          ) {
            scheduleSidebarRefresh();
            break;
          }
        }
      }
    );

    observer.observe(root, {
      childList: true,
      subtree: true
    });

    // Initial immediate attachment.
    ensureSidebarEntry();
  }

  async function inspectLifecycle() {
    const found = findReactCartelaGrid();

    cardGrid = found.grid;
    cardMap = found.map;

    const gridVisible =
      Boolean(
        cardGrid &&
        visible(cardGrid) &&
        cardMap.size >= 80
      );

    const signature =
      gridVisible
        ? `${cardMap.size}:${
            [...cardMap.keys()]
              .slice(0, 5)
              .join(',')
          }`
        : '';

    if (
      gridVisible &&
      signature !== lastGridSignature
    ) {
      lastGridSignature = signature;

      syncSelectionSetFromDOM();
      scheduleDesktopState(0);

      if (roomStatus?.running) {
        setTimeout(
          () =>
            applyRoomStatusToDesktop(
              roomStatus
            ),
          80
        );
      }

      console.log(
        `[LocalRoom] Cartela grid connected: ${cardMap.size} cards.`
      );
    }

    if (
      gridVisible &&
      !wasGridVisible
    ) {
      if (
        roomStatus?.running &&
        roomStatus?.selectionOpen === false
      ) {
        selectedCards.clear();

        try {
          roomStatus =
            await window.electronAPI
              .mobileRoomNewRound();
        } catch (error) {
          console.error(
            '[LocalRoom] Could not open next round:',
            error
          );
        }
      }

      syncSelectionSetFromDOM();
      scheduleDesktopState(0);
    }

    if (
      !gridVisible &&
      wasGridVisible
    ) {
      if (
        roomStatus?.running &&
        roomStatus?.selectionOpen !== false &&
        selectedCards.size > 0
      ) {
        try {
          roomStatus =
            await window.electronAPI
              .mobileRoomLockSelection();
        } catch (error) {
          console.error(
            '[LocalRoom] Could not lock cartela selection:',
            error
          );
        }
      }
    }

    wasGridVisible = gridVisible;

    if (!gridVisible) {
      lastGridSignature = '';
    }

    ensureSidebarEntry();
  }

  function addStyles() {
    document
      .getElementById(
        'bingoOfflineLocalRoomV3Styles'
      )
      ?.remove();

    const style =
      document.createElement('style');

    style.id =
      'bingoOfflineLocalRoomV3Styles';

    style.textContent = `
      #bingoOfflineLocalRoomSidebarLink {
        position: relative;
        cursor: pointer;
      }

      #bingoOfflineLocalRoomSidebarLink
      .bingo-offline-local-room-sidebar-dot {
        width: 9px;
        height: 9px;
        min-width: 9px;
        border-radius: 999px;
        margin-left: auto;
        margin-right: 4px;
        background: #d1d5db;
        box-shadow:
          0 0 0 2px
          rgba(255,255,255,.15);
      }

      #bingoOfflineLocalRoomSidebarLink
      .bingo-offline-local-room-sidebar-dot.running {
        background: #86efac;
        box-shadow:
          0 0 0 2px
          rgba(134,239,172,.18),
          0 0 8px
          rgba(134,239,172,.65);
      }

      #bingoOfflineLocalRoomSidebarLink.bingo-local-room-running {
        background:
          rgba(22,163,74,.24);
      }
    `;

    document.head.appendChild(style);
  }

  async function init() {
    if (
      !window.electronAPI
        ?.mobileRoomGetStatus
    ) {
      console.warn(
        '[LocalRoom] Electron bridge is not available.'
      );
      return;
    }

    // Disable the older bridge if it was loaded previously during hot reload.
    window.__BINGO_OFFLINE_LOCAL_ROOM_BRIDGE__ = true;

    addStyles();

    // Sidebar attachment is event-driven and immediate.
    startSidebarObserver();

    document.addEventListener(
      'click',
      handleDesktopClick,
      true
    );

    window.addEventListener(
      'bingo-cartela-deck-change',
      () => scheduleDesktopState(0)
    );

    try {
      roomStatus =
        await window.electronAPI
          .mobileRoomGetStatus();
    } catch (error) {
      console.error(
        '[LocalRoom] Could not read room status:',
        error
      );
    }

    window.electronAPI
      .onMobileRoomStatus
      ?.((status) => {
        roomStatus =
          status ||
          {
            running: false,
            selectionOpen: true
          };

        paintSidebarStatus();

        setTimeout(
          () =>
            applyRoomStatusToDesktop(
              roomStatus
            ),
          30
        );
      });

    window.electronAPI
      .onMobileRoomCardChange
      ?.((change) => {
        applyMobileChange(change);
      });

    await inspectLifecycle();

    setInterval(() => { if (!document.hidden) inspectLifecycle(); }, 3000);
  }

  if (
    document.readyState === 'loading'
  ) {
    document.addEventListener(
      'DOMContentLoaded',
      init,
      { once: true }
    );
  } else {
    init();
  }
})();
