import test from 'node:test';
import assert from 'node:assert/strict';
import handler from './api/research.mjs';
import {research} from './core.mjs';
import {ledgerKey, storage} from './storage.mjs';

function fixture(validateEquity = async ticker => ticker) {
  let time = Date.parse('2026-12-07T23:58:00Z');
  const calls = [];
  const records = new Map([[ledgerKey, {tag: 1, data: {version: 1, day: '', rows: [], active: null}}]]);
  const store = {
    async read(key) { return structuredClone(records.get(key)); },
    async create(key, data) { assert(!records.has(key)); records.set(key, {tag: 1, data: structuredClone(data)}); },
    async replace(key, tag, data) {
      if (records.get(key)?.tag !== tag) return false;
      records.set(key, {tag: tag + 1, data: structuredClone(data)});
      return true;
    }
  };
  const api = research({store, validateEquity, now: () => time, launch: async run => calls.push(run.id)});
  return {api, calls, store, advance: ms => {time += ms;}};
}

test('concurrent admissions across independent requests start only one crew; duplicate attaches', async () => {
  const {api, calls} = fixture();
  const [one,two] = await Promise.all([api.reserve('ABC'), api.reserve('ABC')]);
  assert.equal(one.run.id, two.run.id);
  assert.equal(calls.length, 1);
  await assert.rejects(api.reserve('DEF'), {code: 409});
});

test('reconnection replays evidence, handles callback retries and reuses a finished brief', async () => {
  const {api, calls} = fixture();
  const {run} = await api.reserve('ABC');
  const msg = {event: {id: 1, type: 'tool_call'}};
  await Promise.all([api.update(run.id, msg), api.update(run.id, msg)]);
  await assert.rejects(api.update(run.id, {event: {id: 3}}), {code: 409});
  assert.deepEqual((await api.inspect(run.id)).events, [msg.event]);
  const findings = [{evaluation: 'trajectory', passed: false}];
  await api.update(run.id, {status: 'evaluation_failed', report: 'Brief', execution_id: 'exec', findings});
  const cached = await api.reserve('ABC');
  assert.equal(cached.run.status, 'evaluation_failed');
  assert.equal(cached.run.report, 'Brief');
  assert.deepEqual(cached.run.findings, findings);
  assert.equal(calls.length, 1);
});

test('failed starts count against the daily budget; midnight preserves global exclusion', async () => {
  const {api, advance} = fixture();
  for (let n = 0; n < 10; n++) {
    const {run} = await api.reserve('ABC');
    await api.update(run.id, {status: 'failed'});
  }
  await assert.rejects(api.reserve('ABC'), {code: 429});
  advance(121_000);
  const {run} = await api.reserve('DEF');
  advance(86_400_000 - 122_000);
  assert.equal((await api.inspect(run.id)).status, 'interrupted');
  const next = await api.reserve('DEF');
  advance(122_000);
  await assert.rejects(api.reserve('GHI'), {code: 409});
  await api.update(next.run.id, {status: 'completed', report: 'done'});
  assert.equal((await api.reserve('GHI')).fresh, true);
});

test('an unconfirmed dispatch holds its slot until sandbox expiry and never relaunches on reconnect', async () => {
  const {store, api} = fixture();
  const time = Date.parse('2026-12-07T23:58:00Z');
  const uncertain = research({store, validateEquity: async ticker => ticker, now: () => time, launch: async () => { throw Error('lost response'); }});
  await assert.rejects(uncertain.reserve('ABC'), {code: 503});
  assert.equal((await api.reserve('ABC')).fresh, false);
  await assert.rejects(api.reserve('DEF'), {code: 409});
});

test('missing ledger fails closed before dispatch', async () => {
  const api = research({store: {read: async () => null}, launch: assert.fail});
  await assert.rejects(api.reserve('ABC'), {code: 503});
});

test('HTTP admission rejects unsafe origins, malformed submissions and unknown callback tokens', async () => {
  const old = process.env.LIVE_CALLBACK_SECRET;
  process.env.LIVE_CALLBACK_SECRET = '0'.repeat(32);
  async function status(req) {
    const res = {setHeader(){}, status(code){this.code = code; return this;}, json(){}, end(){}};
    await handler({headers: {}, query: {}, method: 'POST', ...req}, res);
    return res.code;
  }
  try {
    assert.equal(await status({headers: {origin:'https://other.test'}}), 403);
    assert.equal(await status({body: {ticker: 'Ａ'}}), 422);
    assert.equal(await status({body: {ticker: 'ABC', urls: ['url']}}), 422);
    assert.equal(await status({query: {action: 'update', runId:'00000000-0000-0000-0000-000000000000'}, body:{status:'failed'}}),403);
  } finally {
    if (old === undefined) delete process.env.LIVE_CALLBACK_SECRET;
    else process.env.LIVE_CALLBACK_SECRET = old;
  }
});

test('a missing run record is archived on expiry before the global slot changes hands', async () => {
  const {store, api, advance} = fixture();
  const create = store.create;
  store.create = async () => { throw Error('interrupted write'); };
  await assert.rejects(api.reserve('ABC'), /interrupted write/);
  const {data: {active}} = await store.read(ledgerKey);
  store.create = create;
  advance(28 * 60_000);
  assert.equal((await api.reserve('DEF')).fresh, true);
  assert.equal((await api.inspect(active.id)).status, 'interrupted');
});

test('a weak or missing ETag can never turn a conditional write into an unconditional overwrite', async () => {
  for (const tag of [undefined, null, '', '  ', 'W/"compressed-tag"']) {
    await assert.rejects(storage.replace(ledgerKey, tag, {}), /no strong ETag/);
  }
});

test('provider failure spends no slot and cached aliases reopen during an outage', async () => {
  let offline = true;
  const {api, calls, store} = fixture(async ticker => {
    if (offline) throw Object.assign(Error('offline'), {code: 503});
    return ticker.replace('.', '-');
  });
  await assert.rejects(api.reserve('BRK.B'), {code: 503});
  assert.equal((await store.read(ledgerKey)).data.rows.length, 0);
  offline = false;
  const {run} = await api.reserve('BRK.B');
  assert.equal(run.ticker, 'BRK-B');
  await api.update(run.id, {status: 'completed', report: 'brief'});
  offline = true;
  for (const ticker of ['BRK.B', 'BRK-B']) assert.equal((await api.reserve(ticker)).run.id, run.id);
  assert.equal(calls.length, 1);
});
