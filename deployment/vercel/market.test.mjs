import test from 'node:test';
import assert from 'node:assert/strict';
import {history, validateEquity} from './market.mjs';

function response(symbol, kind = 'EQUITY') {
  return Response.json({chart: {result: [{
    meta: {symbol, instrumentType: kind, currency: 'USD'},
    timestamp: [1700000000, 1700000300, 1700000600, 1700000600],
    indicators: {quote: [{close: [12, null, 13.01, 100]}]}
  }]}});
}
const missing = () => Response.json({chart: {error: {code: 'Not Found'}}}, {status: 404});

test('bounded input and provider-specific interval mapping', async () => {
  for (const ticker of ['', undefined, ['MSFT'], '../x', 'MSFT QQQ', 'ＦＰＳ', 'a\nb']) {
    await assert.rejects(history(ticker, '1d', assert.fail), {code: 422});
  }
  await assert.rejects(history('FPS', 'max', assert.fail), {code: 422});
  for (const [period, interval] of Object.entries({'1d':'5m','1mo':'1d','6mo':'1wk','1y':'1wk','2y':'1wk','5y':'1wk'})) {
    const result = await history(' msft ', period, async (url, {signal}) => {
      assert.ok(signal instanceof AbortSignal);
      assert.equal(new URL(url).searchParams.get('interval'), interval);
      assert.equal(new URL(url).searchParams.get('range'), period);
      return response('MSFT');
    });
    assert.equal(result.ticker, 'MSFT');
    assert.equal(result.currency, 'USD');
    assert.equal(result.dates.length, 2);
    assert.deepEqual(result.closes, [12, 13.01]);
  }
});

test('equity identity, international symbols, and share-class alias lookup', async () => {
  for (const ticker of ['7203.T', 'VOD.L']) {
    assert.equal(await validateEquity(ticker, async url => {
      assert.ok(new URL(url).pathname.endsWith('/' + ticker));
      return response(ticker);
    }), ticker);
  }
  assert.equal(await validateEquity('BRK.B', async url => url.includes('/BRK.B?') ? missing() : response('BRK-B')), 'BRK-B');
  await assert.rejects(validateEquity('FPS', async () => response('FPS', 'ETF')), {code: 422});
  await assert.rejects(validateEquity('FPS', async () => response('MSFT')), {code: 422});
  await assert.rejects(validateEquity('ZZZZZZ', missing), {code: 422});
  await assert.rejects(history('MSFT', '1mo', async () => new Response(null, {status: 429})), {code: 503});
  await assert.rejects(history('MSFT', '1mo', async () => Response.json({chart: {result: [{
    meta: {symbol: 'MSFT', instrumentType: 'EQUITY'}, timestamp: [1,2], indicators: {quote:[{close:[null,-1]}]}
  }]}})), {code: 404});
});
