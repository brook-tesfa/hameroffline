// electron/perf-renderer-profiler.cjs
// Loaded from preload.cjs only when BINGO_PERF_TRACE=1.
// Writes renderer timing/memory/interaction metrics to a JSONL trace file.

const fs = require('fs');
const path = require('path');
const os = require('os');

if (process.env.BINGO_PERF_TRACE === '1') {
  const traceDir = path.join(os.homedir(), 'Desktop', 'Bingo-Offline-Perf-Traces');
  fs.mkdirSync(traceDir, { recursive: true });

  const sessionId = process.env.BINGO_PERF_SESSION || String(Date.now());
  const tracePath = path.join(traceDir, `renderer-${sessionId}.jsonl`);

  const write = (type, data = {}) => {
    try {
      fs.appendFileSync(
        tracePath,
        JSON.stringify({
          ts: Date.now(),
          perfNow: typeof performance !== 'undefined' ? performance.now() : null,
          pid: process.pid,
          type,
          ...data
        }) + '\n'
      );
    } catch {}
  };

  let mutationCountWindow = 0;
  let mutationNodeWindow = 0;
  let lastMutationAt = 0;
  let settingsStart = null;
  let settingsMutationCount = 0;
  let settingsNodeCount = 0;
  let settingsSettleTimer = null;
  let lastIntervalAt = performance.now();

  write('renderer_start', {
    url: location.href,
    userAgent: navigator.userAgent
  });

  // Long main-thread tasks (>50 ms in Chromium).
  try {
    const longTaskObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        write('long_task', {
          durationMs: Number(entry.duration.toFixed(2)),
          startMs: Number(entry.startTime.toFixed(2))
        });
      }
    });
    longTaskObserver.observe({ entryTypes: ['longtask'] });
  } catch (error) {
    write('profiler_warning', { area: 'longtask', message: error.message });
  }

  // Track DOM mutation churn as a proxy for large React commits/re-renders.
  const mutationObserver = new MutationObserver((mutations) => {
    const now = performance.now();
    lastMutationAt = now;

    let nodes = 0;
    for (const m of mutations) {
      nodes += (m.addedNodes?.length || 0) + (m.removedNodes?.length || 0);
    }

    mutationCountWindow += mutations.length;
    mutationNodeWindow += nodes;

    if (settingsStart !== null) {
      settingsMutationCount += mutations.length;
      settingsNodeCount += nodes;

      clearTimeout(settingsSettleTimer);
      settingsSettleTimer = setTimeout(() => {
        if (settingsStart === null) return;

        const elapsed = performance.now() - settingsStart;
        write('settings_open_settled', {
          durationMs: Number(elapsed.toFixed(2)),
          mutationRecords: settingsMutationCount,
          changedNodes: settingsNodeCount
        });

        settingsStart = null;
        settingsMutationCount = 0;
        settingsNodeCount = 0;
      }, 220);
    }
  });

  window.addEventListener('DOMContentLoaded', () => {
    try {
      mutationObserver.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'aria-hidden', 'aria-expanded']
      });
    } catch (error) {
      write('profiler_warning', { area: 'mutation', message: error.message });
    }

    document.addEventListener('click', (event) => {
      try {
        const target = event.target instanceof Element
          ? event.target.closest('button,a,[role="button"]')
          : null;

        if (!target) return;

        const text = String(target.textContent || '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 120);

        const title = String(target.getAttribute('title') || '');
        const aria = String(target.getAttribute('aria-label') || '');
        const combined = `${text} ${title} ${aria}`.toLowerCase();

        if (combined.includes('settings')) {
          settingsStart = performance.now();
          settingsMutationCount = 0;
          settingsNodeCount = 0;
          write('settings_click', {
            label: text || title || aria || 'Settings'
          });
        }

        if (
          combined.includes('next') ||
          combined.includes('call') ||
          combined.includes('number')
        ) {
          write('game_control_click', {
            label: text || title || aria
          });
        }
      } catch {}
    }, true);

    write('dom_ready', {
      nodeCount: document.getElementsByTagName('*').length
    });
  }, { once: true });

  // One-second renderer health samples.
  setInterval(async () => {
    const now = performance.now();
    const intervalLagMs = Math.max(0, now - lastIntervalAt - 1000);
    lastIntervalAt = now;

    const payload = {
      intervalLagMs: Number(intervalLagMs.toFixed(2)),
      mutationRecords: mutationCountWindow,
      changedNodes: mutationNodeWindow,
      documentHidden: document.hidden
    };

    mutationCountWindow = 0;
    mutationNodeWindow = 0;

    try {
      if (performance.memory) {
        payload.jsHeapUsedMB = Number(
          (performance.memory.usedJSHeapSize / 1024 / 1024).toFixed(2)
        );
        payload.jsHeapTotalMB = Number(
          (performance.memory.totalJSHeapSize / 1024 / 1024).toFixed(2)
        );
      }
    } catch {}

    try {
      if (typeof process.getProcessMemoryInfo === 'function') {
        const info = await process.getProcessMemoryInfo();
        payload.privateMB = Number((info.private / 1024).toFixed(2));
        payload.residentSetMB = Number((info.residentSet / 1024).toFixed(2));
      }
    } catch {}

    write('renderer_sample', payload);
  }, 1000);

  // Five-second DOM size sample.
  setInterval(() => {
    try {
      write('dom_sample', {
        nodeCount: document.getElementsByTagName('*').length
      });
    } catch {}
  }, 5000);

  process.on?.('exit', () => {
    write('renderer_exit');
  });

  console.log(`[PerfTrace] Renderer trace -> ${tracePath}`);
}
