import {mountResearchPanels} from './research-panels.js';
import {newsSources} from './news.js';
import { mountInspector } from './inspector.js';

const resumeKey = 'research-office-active-run';
const ongoing = new Set(['running', 'queued']);

function activeRun(value) {
  try {
    if (value === undefined) return sessionStorage.getItem(resumeKey);
    if (value) sessionStorage.setItem(resumeKey, value);
    else sessionStorage.removeItem(resumeKey);
  } catch { /* Navigation still works when session storage is unavailable. */ }
  return null;
}

export function mountLive(container, runId) {
  const endpoint = [...document.querySelectorAll('meta[name="research-api"]')]
    .map(meta => meta.content.trim()).filter(Boolean).pop()?.replace(/\/$/, '');
  container.closest("main").classList.add("research-terminal");
  container.innerHTML = `
    <section class="quest-controls"><h2>&gt; NEW QUEST</h2>
    <form class="ticker-form"><label for="research-ticker">Ticker symbol</label>
      <input id="research-ticker" name="ticker" placeholder="Enter a ticker" required maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false">
      <div class="ticker-ideas" aria-label="Common ticker examples"><span>Try</span>
        <button type="button" data-symbol="AAPL">AAPL</button><button type="button" data-symbol="MSFT">MSFT</button>
        <button type="button" data-symbol="NVDA">NVDA</button><button type="button" data-symbol="AMZN">AMZN</button>
        <button type="button" data-symbol="TSLA">TSLA</button>
      </div>
      <button type="submit" aria-label="Start research">ANALYZE!</button>
    </form>
    <p class="live-status" role="status" aria-label="Research status"></p>
    <p><a href="#brief/FPS">Open the FPS brief</a> · <a href="#incident/HROW">Inspect the HROW incident</a></p>
    </section><div class="live-market" hidden></div><div class="live-inspector"></div><section class="live-report" hidden><h2>&gt; QUEST REPORT</h2><div class="report-body"></div></section><section class="live-findings" hidden><h2>Evaluation findings</h2><ul></ul></section>`;
  const form = container.querySelector('form');
  const ticker = form.elements.ticker;
  const start = form.querySelector('[type=submit]');
  const examples = [...form.querySelectorAll('[data-symbol]')];
  for (const button of examples) button.addEventListener('click', () => {
    ticker.value = button.dataset.symbol;
    ticker.focus();
  });
  const market = container.querySelector('.live-market');
  const status = container.querySelector('[role=status]');
  const stage = container.querySelector('.live-inspector');
  const report = container.querySelector('.live-report');
  const abort = new AbortController();
  let inspector, record, timer, clearPanels;
  let cached = false;
  const message = text => { status.textContent = text; };
  const lock = enabled => { start.disabled = enabled; ticker.disabled = enabled; examples.forEach(button => { button.disabled = enabled; }); };
  async function request(path, options) {
    const response = await fetch(endpoint + path, {...options, signal:abort.signal, cache:'no-store'});
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      const error = new Error(typeof detail.detail === 'string' ? detail.detail : ({
        409:'Another analysis is running. Try again shortly.',
        429:'The daily allowance has been reached.',
        503:'Live research is temporarily unavailable.'
      }[response.status] || 'The service could not complete this request.'));
      error.status = response.status;
      throw error;
    }
    return response.json();
  }
  function showRun(raw) {
    record = {...raw, live:true, source:'Live run', title:raw.ticker || 'Live research', events:raw.events || [], findings:raw.findings || []};
    inspector?.destroy();
    stage.replaceChildren();
    inspector = mountInspector(stage, record);
    if (record.ticker) ticker.value = record.ticker;
  }
  function finish(raw) {
    record = {...record,...raw,live:true};
    inspector.update(record);
    activeRun(null);
    lock(false);
    const prefix = cached ? 'Reopened today’s saved run. ' : '';
    const outcome = record.status === 'evaluation_failed' ? 'The report is ready, but an evaluation failed.'
      : record.status === 'completed' ? 'Research complete.' : (record.error || 'The analysis ended before completion.');
    message(prefix + outcome);
    const text = record.report;
    report.hidden = !text;
    market.hidden = !text;
    report.querySelector("details.evidence")?.remove();
    clearPanels?.();
    if (text) {report.append(newsSources(record)); clearPanels = mountResearchPanels(report, record, market); }
    const body = report.querySelector('.report-body');
    body.replaceChildren();
    for (const line of (text || '').split(/\r?\n/)) {
      if (!line.trim()) continue;
      const heading = /^#{1,6}\s+/.test(line);
      const row = document.createElement(heading ? 'h3' : 'p');
      const clean = line.replace(/^#{1,6}\s+/, '').replace(/^-\s+/, '• ');
      for (const part of clean.split(/(\*\*.+?\*\*)/)) {
        if (part.startsWith('**') && part.endsWith('**')) {
          const strong = document.createElement('strong');
          strong.textContent = part.slice(2,-2); row.append(strong);
        } else row.append(document.createTextNode(part));
      }
      body.append(row);
    }
    const section = container.querySelector('.live-findings');
    const rows = (record.findings || []).map(finding => {
      const row = document.createElement('li');
      row.textContent = finding.evaluation + ' · ' + finding.text;
      return row;
    });
    section.querySelector('ul').replaceChildren(...rows);
    section.hidden = !rows.length;
  }
  async function poll() {
    const id = encodeURIComponent(record.id);
    try {
      const last = record.events.at(-1)?.id || 0;
      const page = await request('/runs/' + id + '/events?after=' + last);
      record = {...record, events:record.events.concat(page.events.filter(event => event.id > last))};
      inspector.update(record);
      if (!ongoing.has(page.status)) {
        finish(await request('/runs/' + id));
        return;
      }
      message('Research in progress · ' + record.events.length + ' recorded events');
      timer = setTimeout(poll, 1250);
    } catch (error) {
      if (abort.signal.aborted) return;
      if (error.status === 404) {
        activeRun(null); lock(false); message('This run is no longer available.'); return;
      }
      message('Connection interrupted. Reconnecting to the same run…');
      timer = setTimeout(poll, 3500);
    }
  }
  async function resume(id) {
    try {
      lock(true);
      const raw = await request('/runs/' + encodeURIComponent(id));
      showRun(raw);
      if (ongoing.has(raw.status)) await poll();
      else finish(raw);
    } catch (error) {
      if (abort.signal.aborted) return;
      if (error.status === 404) { activeRun(null); lock(false); message(error.message); }
      else { message('Reconnecting to your previous run…'); timer = setTimeout(() => resume(id), 3500); }
    }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (start.disabled || !endpoint) return;
    const symbol = ticker.value.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(symbol)) { message('Enter a valid ticker symbol.'); ticker.focus(); return; }
    container.querySelector('.live-findings').hidden = true;
    lock(true); message('Requesting research for ' + symbol + '…'); report.hidden = true; market.hidden = true;
    try {
      const raw = await request('/runs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticker:symbol})});
      activeRun(raw.id);
      history.replaceState(null, '', '#research/' + encodeURIComponent(raw.id));
      cached = raw.cached === true;
      showRun(raw);
      if (ongoing.has(raw.status)) await poll();
      else await resume(raw.id);
    } catch (error) {
      if (!abort.signal.aborted) { lock(false); message(error.message); }
    }
  });
  inspector = mountInspector(stage, {live:true,status:"idle",events:[]});
  if (!endpoint) { lock(true); message('Live research is offline. Both saved cases are available below.'); }
  else {
    const prior = runId || activeRun();
    if (prior) void resume(prior);
    else message('Request one ticker. Completed research for today is reused.');
  }
  return () => { container.closest("main")?.classList.remove("research-terminal"); abort.abort(); clearPanels?.(); clearTimeout(timer); inspector?.destroy(); };
}
