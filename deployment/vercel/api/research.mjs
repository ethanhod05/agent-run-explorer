import {createHmac, timingSafeEqual} from 'node:crypto';
import sdk from '../generated/sandbox.cjs';
const {Sandbox} = sdk;
import {HttpError, research, runtimeMs} from '../core.mjs';
import {storage} from '../storage.mjs';

const symbol = /^[A-Z]{1,5}(?:[.-][A-Z])?$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const env = process.env;
const denied = () => new HttpError(503, 'Live research is temporarily unavailable.');
function origin(value) {
  try { const u = new URL(value); return u.protocol === 'https:' && u.origin === value ? value : null; }
  catch { return null; }
}
function callbackToken(id) {
  if (!env.LIVE_CALLBACK_SECRET || env.LIVE_CALLBACK_SECRET.length < 32) throw denied();
  return createHmac('sha256', env.LIVE_CALLBACK_SECRET).update(id).digest('hex');
}
async function launch(run) {
  const box = await Sandbox.create({name: 'research-' + run.id, source: {type: 'snapshot', snapshotId: env.LIVE_SNAPSHOT_ID},
    timeout: runtimeMs, region: 'iad1', persistent: false});
  // A delayed VM creation must not start after the global lease can be reclaimed.
  if (Date.now() + runtimeMs >= run.expires) { await box.stop(); throw denied(); }
  const cwd = '/vercel/research-office';
  await box.runCommand({cmd: cwd + '/venv/bin/python', args: ['worker.py', run.ticker, run.date],
    detached: true, cwd, env: {
      PYTHONPATH: cwd + '/src', PYTHON_DOTENV_DISABLED: '1', OTEL_SDK_DISABLED: 'true',
      CREWAI_DISABLE_TELEMETRY: 'true', TZ: 'UTC', WORKER_TOKEN: callbackToken(run.id),
      WORKER_CALLBACK: env.LIVE_API_ORIGIN + '/worker/' + run.id, OPENAI_API_KEY: env.OPENAI_API_KEY,
      ...(env.OPENAI_MODEL && {OPENAI_MODEL: env.OPENAI_MODEL}),
      ...(env.FINNHUB_API_KEY && {FINNHUB_API_KEY: env.FINNHUB_API_KEY})
    }});
}

const runs = research({store: storage, launch});
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Origin');
  const allowed = origin(env.LIVE_FRONTEND_ORIGIN);
  try {
    const caller = req.headers.origin;
    if (caller && caller !== allowed) throw new HttpError(403, 'Origin is unavailable for live research.');
    if (caller) {
      res.setHeader('Access-Control-Allow-Origin', caller);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    const {runId, action, after = '0'} = req.query;
    if (runId && (typeof runId !== 'string' || !uuid.test(runId))) throw new HttpError(404, 'Unknown research run.');
    if (req.method === 'POST' && action === 'update' && runId) {
      const expected = Buffer.from('Bearer ' + callbackToken(runId));
      const given = Buffer.from(req.headers.authorization || '');
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new HttpError(403, 'Invalid worker token.');
      const status = await runs.update(runId, req.body);
      if (req.body.status && ['completed', 'evaluation_failed', 'failed'].includes(status)) {
        // The crew has returned and its final evidence is durable before this stops its own VM.
        const box = await Sandbox.get({name: 'research-' + runId, resume: false});
        await box.stop({signal: AbortSignal.timeout(15_000)});
      }
      return res.status(204).end();
    }
    if (req.method === 'POST' && !runId && !action) {
      const raw = req.body?.ticker;
      const ticker = typeof raw === 'string' && raw.trim().toUpperCase();
      if (!ticker || !/^[\x20-\x7e]{1,12}$/.test(raw) || !symbol.test(ticker) || Object.keys(req.body).length !== 1) {
        throw new HttpError(422, 'Enter one supported ticker symbol.');
      }
      const tickers = (env.LIVE_TICKERS || '').split(',').map(s => s.trim().toUpperCase());
      if (env.LIVE_ENABLED !== '1' || !env.OPENAI_API_KEY || !env.LIVE_SNAPSHOT_ID || !allowed ||
          !origin(env.LIVE_API_ORIGIN) || !tickers.every(t => symbol.test(t))) throw denied();
      callbackToken('ready');
      if (!tickers.includes(ticker)) throw new HttpError(422, 'This ticker is outside the supported research universe.');
      const {run} = await runs.reserve(ticker);
      const {id, date, status} = run;
      return res.status(200).json({id, ticker, date, status, cached: ['completed', 'evaluation_failed'].includes(status)});
    }
    if (req.method === 'GET' && runId && (!action || action === 'events')) {
      if (typeof after !== 'string' || !/^\d{1,12}$/.test(after)) throw new HttpError(422, 'Invalid event cursor.');
      const {expires, ...run} = await runs.inspect(runId);
      return res.status(200).json(action ? {status: run.status, events: run.events.filter(e => e.id > Number(after))} : run);
    }
    throw new HttpError(404, 'Unknown endpoint.');
  } catch (error) {
    return res.status(error instanceof HttpError ? error.code : 503)
      .json({detail: error instanceof HttpError ? error.message : 'Live research is temporarily unavailable.'});
  }
}
