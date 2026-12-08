import {randomUUID} from 'node:crypto';
import {ledgerKey, runKey} from './storage.mjs';

export const runtimeMs = 25 * 60_000;
const launchWindow = 60_000;
const unavailable = 'Live research is temporarily unavailable.';
export class HttpError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const busy = () => new HttpError(503, unavailable);
const blank = run => ({
  id: run.id, ticker: run.ticker, date: run.date, status: 'running', expires: run.expires,
  events: [], findings: [], report: null, execution_id: null
});

export function research({store, launch, validateEquity, now = Date.now}) {
  async function inspect(id, fallback) {
    const saved = await store.read(runKey(id));
    if (!saved && !fallback) {
      const ledger = await store.read(ledgerKey);
      fallback = ledger?.data.active?.id === id ? ledger.data.active : null;
    }
    const run = saved?.data || (fallback && blank(fallback));
    if (!run) throw new HttpError(404, 'Unknown research run.');
    if (run.status === 'running' && now() >= run.expires) {
      const ended = {...run, status: 'interrupted', error: 'The research worker stopped before completion.'};
      if (!saved) {
        // The original Function may have stopped between admission and initial record creation.
        // Preserve the ID before any later admission can retire the ledger's active pointer.
        try { await store.create(runKey(id), ended); }
        catch (error) {
          if (!await store.read(runKey(id))) throw error;
          return inspect(id, fallback);
        }
      }
      return ended;
    }
    return run;
  }

  async function reserve(ticker) {
    const requested = ticker;
    let validated = false;
    for (let attempt = 0; attempt < 12; attempt++) {
      const saved = await store.read(ledgerKey);
      if (!saved || saved.data.version !== 1) throw busy();
      const day = new Date(now()).toISOString().slice(0, 10);
      const {active} = saved.data;
      const rows = saved.data.day === day ? saved.data.rows : [];
      for (const item of rows.filter(r => r.ticker === ticker || r.requested === requested).reverse()) {
        const run = await inspect(item.id, item);
        if (['running', 'completed', 'evaluation_failed'].includes(run.status)) return {run, fresh: false};
      }
      if (active && (await inspect(active.id, active)).status === 'running') {
        throw new HttpError(409, 'The team is busy with another analysis.');
      }
      if (rows.length >= 10) throw new HttpError(429, 'The daily allowance renews at 00:00 UTC.');
      if (!validated) {
        ticker = await validateEquity(ticker);
        validated = true;
        continue; // Re-read the ledger and UTC day after the network round trip.
      }
      const run = {id: randomUUID(), ticker, requested, date: day, expires: now() + runtimeMs + 2 * launchWindow};
      if (await store.replace(ledgerKey, saved.tag, {version: 1, day, rows: [...rows, run], active: run})) {
        const initial = blank(run);
        await store.create(runKey(run.id), initial);
        // Only the CAS winner launches. Uncertain dispatch keeps the reservation until expiry.
        if (now() < run.expires - runtimeMs - launchWindow) {
          try { await launch(run); } catch { throw busy(); }
        }
        return {run: initial, fresh: true};
      }
    }
    throw busy();
  }

  async function update(id, msg) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const key = runKey(id);
      const saved = await store.read(key);
      if (!saved) throw new HttpError(404, 'Unknown research run.');
      const run = saved.data;
      if (run.status !== 'running') return run.status;
      if (now() >= run.expires) return 'interrupted';
      if (msg.event) {
        if (msg.event.id <= run.events.length) return;
        if (msg.event.id !== run.events.length + 1) throw new HttpError(409, 'Missing preceding event.');
        run.events.push(msg.event);
      } else if (['completed', 'evaluation_failed'].includes(msg.status) && typeof msg.report === 'string' && msg.report.trim()) {
        Object.assign(run, {status: msg.status, report: msg.report, execution_id: msg.execution_id, findings: msg.findings || []});
      } else if (msg.status === 'failed') {
        Object.assign(run, {status: 'failed', error: 'Research failed before a complete brief was available.'});
      } else {
        throw new HttpError(422, 'Invalid worker update.');
      }
      // Leave space below the Functions response limit for escaped text and metadata.
      if (Buffer.byteLength(JSON.stringify(run)) > 3_500_000) throw new HttpError(413, 'Run evidence is too large.');
      if (await store.replace(key, saved.tag, run)) return run.status;
    }
    throw busy();
  }
  return {reserve, inspect, update};
}
