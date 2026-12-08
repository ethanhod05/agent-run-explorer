// Chart geometry and drawing adapted from the framework at 65dc474.
const PERIODS = ['1d', '1mo', '6mo', '1y', '2y'];

function layoutChart(canvas, closes) {
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || 280;
  const cssH = canvas.clientHeight || 140;
  canvas.width = cssW * dpr;
  canvas.height = cssH * dpr;

  const marginLeft = 46, marginRight = 8, marginTop = 8, marginBottom = 8;
  const plotW = cssW - marginLeft - marginRight;
  const plotH = cssH - marginTop - marginBottom;

  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const pad = (max - min) * 0.1 || Math.max(1, min * 0.05);
  const yMin = min - pad, yMax = max + pad;

  const x = i => marginLeft + (closes.length === 1 ? 0 : (i / (closes.length - 1)) * plotW);
  const y = v => marginTop + plotH - ((v - yMin) / (yMax - yMin)) * plotH;

  return { ctx: canvas.getContext('2d'), dpr, cssW, cssH, marginLeft, marginTop, plotW, plotH, x, y, yMin, yMax };
}

function drawChart(canvas, closes, color, selected) {
  const L = layoutChart(canvas, closes);
  const { ctx, dpr, cssW, cssH, marginLeft, x, y, yMin, yMax } = L;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  // Recessive gridlines, one step off the surface color - hairline, solid.
  ctx.strokeStyle = '#2a2650';
  ctx.lineWidth = 1;
  ctx.font = '11px VT323, monospace';
  ctx.fillStyle = '#6f699a';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const steps = 3;
  for (let s = 0; s <= steps; s++) {
    const v = yMin + (s / steps) * (yMax - yMin);
    const yy = Math.round(y(v)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(marginLeft, yy);
    ctx.lineTo(cssW - 8, yy);
    ctx.stroke();
    ctx.fillText(Number(v.toPrecision(4)).toString(), marginLeft - 6, yy);
  }

  // Area wash under the line at ~10% opacity.
  ctx.beginPath();
  ctx.moveTo(x(0), y(closes[0]));
  closes.forEach((c, i) => ctx.lineTo(x(i), y(c)));
  ctx.lineTo(x(closes.length - 1), y(yMin));
  ctx.lineTo(x(0), y(yMin));
  ctx.closePath();
  ctx.fillStyle = color + '1a';
  ctx.fill();

  // The line itself - the only loud element on the card.
  ctx.beginPath();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = color;
  closes.forEach((c, i) => (i === 0 ? ctx.moveTo(x(i), y(c)) : ctx.lineTo(x(i), y(c))));
  ctx.stroke();

  // End marker: a filled dot with a surface-color ring so it reads where it
  // crosses the line, per the mark spec (>= 8px, 2px ring).
  const lastX = x(closes.length - 1), lastY = y(closes[closes.length - 1]);
  ctx.beginPath();
  ctx.arc(lastX, lastY, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#0d0b1a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(lastX, lastY, 4, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (selected !== null) {
    const cx = x(selected), cy = y(closes[selected]);
    ctx.beginPath();
    ctx.strokeStyle = '#827aa6';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.moveTo(cx, L.marginTop);
    ctx.lineTo(cx, L.marginTop + L.plotH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
  }
  return L;
}

export function mountPriceChart(container, ticker, analysisDate) {
  const card = document.createElement('section');
  card.className = 'market-chart';
  card.innerHTML = `
    <header><h3></h3><strong class="market-change"></strong></header>
    <p class="market-analysis"></p>
    <div class="market-periods" role="group" aria-label="Market window"></div>
    <p class="market-status" role="status"></p>
    <div class="market-plot" hidden>
      <canvas tabindex="0" role="slider" aria-label="Closing price by date" aria-valuemin="1"></canvas>
      <output aria-live="off" hidden></output>
    </div>`;
  container.append(card);
  const canvas = card.querySelector('canvas');
  const plot = canvas.parentElement;
  const output = card.querySelector('output');
  const periods = card.querySelector('.market-periods');
  const change = card.querySelector('strong');
  const status = card.querySelector('.market-status');
  card.querySelector('h3').textContent = ticker + ' closing prices';
  card.querySelector('.market-analysis').textContent = 'Analysis date · ' + (analysisDate || 'Unavailable');
  const endpoint = [...document.querySelectorAll('meta[name="research-api"]')]
    .map(meta => meta.content.trim()).filter(Boolean).pop();
  let request, series, geometry, color, selected;

  function paint() {
    if (!series) return;
    geometry = drawChart(canvas, series.closes, color, selected);
    output.hidden = selected === null;
    const index = selected ?? series.closes.length - 1;
    const value = series.closes[index].toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 6});
    const label = [series.dates[index], value, series.currency].filter(Boolean).join(' · ');
    canvas.setAttribute('aria-valuenow', index + 1);
    canvas.setAttribute('aria-valuetext', label);
    if (selected === null) return;
    output.textContent = label;
    output.style.left = Math.max(0, Math.min(canvas.clientWidth - output.offsetWidth, geometry.x(index) - output.offsetWidth / 2)) + 'px';
    output.style.top = Math.max(0, geometry.y(series.closes[index]) - output.offsetHeight - 8) + 'px';
  }

  async function load(period) {
    request?.abort();
    request = new AbortController();
    const {signal} = request;
    for (const button of periods.children) button.setAttribute('aria-pressed', button.dataset.period === period);
    series = null;
    selected = null;
    plot.hidden = true;
    output.hidden = true;
    change.textContent = '';
    status.textContent = 'Loading closing prices…';
    try {
      if (!endpoint) throw new Error();
      const url = new URL(endpoint.replace(/\/$/, '') + '/market/history');
      url.search = new URLSearchParams({ticker, period});
      const response = await fetch(url, {signal});
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (data.ticker !== ticker || !Array.isArray(data.closes) || !data.closes.length ||
          !Array.isArray(data.dates) || data.dates.length !== data.closes.length ||
          !data.closes.every(value => Number.isFinite(value) && value > 0) ||
          !data.dates.every(value => typeof value === 'string' && Number.isFinite(Date.parse(value)))) throw new Error();
      if (signal.aborted) return;
      series = data;
      const pct = (data.closes.at(-1) - data.closes[0]) / data.closes[0] * 100;
      color = pct >= 0 ? '#5ce87a' : '#ff5c5c';
      change.textContent = (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%';
      change.style.color = color;
      status.textContent = 'Market window · ' + data.dates[0] + ' – ' + data.dates.at(-1) + (data.currency ? ' · ' + data.currency : '');
      canvas.setAttribute('aria-valuemax', data.closes.length);
      plot.hidden = false;
      paint();
    } catch {
      if (!signal.aborted) status.textContent = 'Closing prices unavailable for this market window.';
    }
  }

  for (const period of PERIODS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.period = period;
    button.textContent = period.toUpperCase();
    button.onclick = () => load(period);
    periods.append(button);
  }
  canvas.onpointermove = event => {
    if (!series) return;
    const relative = (event.clientX - canvas.getBoundingClientRect().left - geometry.marginLeft) / geometry.plotW;
    selected = Math.max(0, Math.min(series.closes.length - 1, Math.round(relative * (series.closes.length - 1))));
    paint();
  };
  canvas.onfocus = () => { if (series) { selected = series.closes.length - 1; paint(); } };
  canvas.onblur = () => { selected = null; paint(); };
  canvas.onpointerleave = () => { if (document.activeElement !== canvas) canvas.onblur(); };
  canvas.onkeydown = event => {
    if (!series) return;
    const last = series.closes.length - 1;
    const current = selected ?? last;
    const options = {ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: last};
    if (!Object.hasOwn(options, event.key)) return;
    event.preventDefault();
    selected = Math.max(0, Math.min(last, options[event.key]));
    paint();
  };
  const observer = new ResizeObserver(paint);
  observer.observe(plot);
  load('2y');
  return () => { request.abort(); observer.disconnect(); card.remove(); };
}
