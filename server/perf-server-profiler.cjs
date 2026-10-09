// server/perf-server-profiler.cjs
const fs = require('fs');
const path = require('path');
const os = require('os');

const enabled = process.env.BINGO_PERF_TRACE === '1';

let tracePath = null;

if (enabled) {
  const traceDir = path.join(os.homedir(), 'Desktop', 'Bingo-Offline-Perf-Traces');
  fs.mkdirSync(traceDir, { recursive: true });

  const sessionId = process.env.BINGO_PERF_SESSION || String(Date.now());
  tracePath = path.join(traceDir, `server-${sessionId}.jsonl`);
}

function write(type, data = {}) {
  if (!enabled || !tracePath) return;

  try {
    fs.appendFileSync(
      tracePath,
      JSON.stringify({
        ts: Date.now(),
        pid: process.pid,
        type,
        ...data
      }) + '\n'
    );
  } catch {}
}

function middleware(req, res, next) {
  if (!enabled) return next();

  const start = process.hrtime.bigint();
  const memBefore = process.memoryUsage();

  res.on('finish', () => {
    const end = process.hrtime.bigint();
    const durationMs = Number(end - start) / 1e6;
    const memAfter = process.memoryUsage();

    write('api_request', {
      method: req.method,
      path: req.path || req.url.split('?')[0],
      status: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      heapDeltaKB: Number(((memAfter.heapUsed - memBefore.heapUsed) / 1024).toFixed(2))
    });
  });

  next();
}

async function measure(label, fn, meta = {}) {
  if (!enabled) {
    return await fn();
  }

  const start = process.hrtime.bigint();

  try {
    const result = await fn();
    const end = process.hrtime.bigint();

    write('db_measure', {
      label,
      durationMs: Number((Number(end - start) / 1e6).toFixed(2)),
      ...meta
    });

    return result;
  } catch (error) {
    const end = process.hrtime.bigint();

    write('db_measure_error', {
      label,
      durationMs: Number((Number(end - start) / 1e6).toFixed(2)),
      message: error.message,
      ...meta
    });

    throw error;
  }
}

function mark(label, data = {}) {
  write('mark', { label, ...data });
}

module.exports = {
  enabled,
  middleware,
  measure,
  mark,
  write
};
