import {HttpError} from './core.mjs';

const intervals = new Map(Object.entries({
  '1d': '5m', '1mo': '1d', '6mo': '1wk', '1y': '1wk', '2y': '1wk', '5y': '1wk'
}));
const unknown = () => new HttpError(422, 'The provider did not recognize this equity ticker.');
const outage = () => new HttpError(503, 'The market-data provider is temporarily unavailable.');

export function equitySymbol(value) {
  if (typeof value !== 'string' || !/^[\x20-\x7e]{1,12}$/.test(value)) throw new HttpError(422, 'Enter one equity ticker.');
  const ticker = value.trim().toUpperCase();
  if (!/^[A-Z0-9]{1,8}(?:[.-][A-Z0-9]{1,4})?$/.test(ticker)) throw new HttpError(422, 'Enter one equity ticker.');
  return ticker;
}

async function fetchChart(providerSymbol, period, request) {
  // Try Yahoo's second chart host on a network failure or temporary upstream rejection.
  for (const host of ['query1', 'query2']) {
    let response, chart;
    try {
      response = await request('https://' + host + '.finance.yahoo.com/v8/finance/chart/' +
        encodeURIComponent(providerSymbol) + '?range=' + period + '&interval=' + intervals.get(period),
        {signal: AbortSignal.timeout(4500), headers: {'User-Agent': 'Mozilla/5.0', Accept: 'application/json'}});
      if (!response.ok && response.status !== 404) continue;
      chart = (await response.json())?.chart;
    } catch { continue; }
    if (chart?.error?.code === 'Not Found') throw unknown();
    const result = chart?.result?.[0];
    const meta = result?.meta;
    if (!response.ok || chart?.error || !meta?.symbol || !meta.instrumentType) continue;
    if (meta.symbol.toUpperCase() !== providerSymbol || meta.instrumentType !== 'EQUITY') throw unknown();
    return result;
  }
  throw outage();
}

async function equityChart(ticker, period, request) {
  try { return await fetchChart(ticker, period, request); }
  catch (error) {
    if (error.code !== 422 || !/^[A-Z]+\.[AB]$/.test(ticker)) throw error;
    return fetchChart(ticker.replace('.', '-'), period, request);
  }
}

export async function validateEquity(symbol, request = fetch) {
  const chart = await equityChart(equitySymbol(symbol), '1mo', request);
  return chart.meta.symbol.toUpperCase();
}

export async function history(symbol, period = '2y', request = fetch) {
  const ticker = equitySymbol(symbol);
  if (!intervals.has(period)) throw new HttpError(422, 'Choose a supported price period.');
  const result = await equityChart(ticker, period, request);
  const prices = result.indicators?.quote?.[0]?.close;
  const dates = [], closes = [];
  let previous = 0;
  for (const [index, ts] of (result.timestamp || []).entries()) {
    const close = prices?.[index];
    if (!Number.isSafeInteger(ts) || ts <= previous || ts > 253402300799 || !Number.isFinite(close) || close <= 0) continue;
    const date = new Date(ts * 1000).toISOString();
    dates.push(period === '1d' ? date : date.slice(0, 10));
    closes.push(close);
    previous = ts;
  }
  if (!dates.length) throw new HttpError(404, 'No closing prices are available for this period.');
  return {ticker, period, currency: result.meta.currency || null, dates, closes};
}
