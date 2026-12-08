import {recordedArticles} from './news.js';

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function sections(text, tickers) {
  const result = new Map();
  let ticker = tickers.length === 1 ? tickers[0] : null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/\*\*/g, '').trim();
    const heading = line.match(/^#{1,3}\s+([A-Z][\w.-]*):/);
    if (heading) {
      ticker = tickers.includes(heading[1]) ? heading[1] : null;
    } else if (ticker && line && line !== '---') {
      if (!result.has(ticker)) result.set(ticker, []);
      result.get(ticker).push(line);
    }
  }
  return result;
}

function readClaims(lines = []) {
  const metrics = [], news = [], rationale = [];
  let mode = 'metrics', call;
  for (const line of lines) {
    const text = line.replace(/^(?:[-*]|\d+[.)]|#{1,4})\s+/, '');
    const decision = text.match(/^(?:investment\s+)?call\s*:\s*(buy|hold|sell)\b(.*)/i);
    if (decision) {
      mode = 'call';
      call = decision[1].toUpperCase();
      if (decision[2].trim()) rationale.push(decision[2].trim());
      continue;
    }
    if (mode === 'call') { rationale.push(text.replace(/^rationale:\s*/i, '')); continue; }
    const heading = text.match(/^(?:recent\s+)?news(?:\s+sentiment)?\s*:\s*(.*)/i);
    if (heading || /^no recent news/i.test(text)) {
      mode = 'news';
      if (!heading || heading[1]) news.push(heading ? heading[1] : text);
    } else if (mode === 'news') news.push(text);
    else {
      const metric = readMetric(text);
      if (metric) metrics.push(metric);
    }
  }
  return {metrics, news, call, rationale: rationale.join(' ')};
}

function readMetric(line) {
  const match = line.trim().match(/^([^:\n]+):\s*([$€£]?)([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(%?)$/);
  if (match) return {label:match[1].trim(), value:match[2]+match[3]+match[4],
    number:Number(match[3].replaceAll(',', '')), unit:match[2]+match[4]};
}

function storedEvaluations(record) {
  const json = record.output?.match(/## Summary\s+```json\s+([\s\S]*?)\s+```/);
  if (json) {
    try { return JSON.parse(json[1]).evaluations || {}; } catch {}
  }
  return {};
}

function normalize(event) {
  let input = event.input ?? event.tool_input;
  if (typeof input === 'string') {
    try { input = JSON.parse(input); } catch { input = null; }
  }
  return {...event, input, agent:event.agent_role || event.agent,
    result:event.raw_output || event.result || ''};
}

function paragraph(parent, text) { parent.append(element('p',text)); }
function byline(parent, events) {
  const names = [...new Set(events.map(e => e.agent && (e.agent + (e.agent_inferred ? ' (inferred)' : ''))).filter(Boolean))];
  if (names.length) parent.append(element('p',names.join(' · '),'claim-agent'));
}

function traceButtons(panel, events, selectEvent) {
  if (!selectEvent) return;
  for (const id of new Set(events.map(event => event.id).filter(Number.isInteger))) {
    const button = element('button', 'View office event ' + id);
    button.type = 'button';
    button.addEventListener('click', () => selectEvent(id));
    panel.append(button);
  }
}

function showMetric(panel, metric, events, grounding, runFinding, selectEvent) {
  const matches = [];
  for (const event of events.filter(e => e.input.query_type === 'fundamental')) {
    for (const line of String(event.result).split('\n')) {
      const observed = readMetric(line);
      if (observed?.label.toLowerCase() === metric.label.toLowerCase()) matches.push({event, observed});
    }
  }
  byline(panel, matches.map(m => m.event));
  if (!matches.length) paragraph(panel, 'No recorded tool value for this metric.');
  else {
    const agrees = matches.every(({observed}) => observed.unit === metric.unit && observed.number === metric.number);
    paragraph(panel, agrees ? 'Matches the recorded tool value.' : 'The report and recorded tool values differ.');
    panel.append(element('mark', [...new Set(matches.map(({observed:m}) => m.label + ': ' + m.value))].join(' · ')));
    traceButtons(panel, matches.map(match => match.event), selectEvent);
  }
  panel.append(element('strong', 'Numeric grounding'));
  if (grounding?.unverified_numbers?.includes(metric.number)) paragraph(panel,'The evaluator flagged this number as unverified.');
  else if (grounding?.in_trace === true && grounding.claimed_numbers?.includes(metric.number) && Array.isArray(grounding.unverified_numbers))
    paragraph(panel,'The evaluator checked this number and did not flag it.');
  else paragraph(panel, 'No number-level evaluation was recorded.' + (runFinding ? ' Run-wide result: ' + runFinding : ''));
}

function showNews(panel, claim, events, selectEvent) {
  const newsEvents = events.filter(e => e.input.query_type === 'news');
  byline(panel,newsEvents);
  const articles = recordedArticles(newsEvents);
  const headline = claim.replace(/\s+[-–—]\s+(positive|neutral|negative)(?:\s*\([^)]*\))?\s*$/i,'').trim();
  const exact = articles.filter(a => a.title.trim() === headline);
  const uniqueExact = new Set(exact.map(a => a.link)).size === 1;
  paragraph(panel, uniqueExact ? 'Exact headline match' : articles.length ? 'Related sources recorded for this ticker and run. No unique headline match.' : 'No linked articles were recorded for this ticker.');
  if (newsEvents.some(e => /FINNHUB FALLBACK/.test(e.result))) panel.append(element('small','Finnhub fallback','claim-provider'));
  const list = element('ul');
  for (const article of uniqueExact ? exact.slice(0,1) : articles) {
    const li = element('li'), link = element('a',article.title);
    link.href = article.link; link.target = '_blank'; link.rel = 'noopener noreferrer';
    li.append(link, element('small',[article.publisher,article.date,article.sentiment].join(' · ')));
    list.append(li);
  }
  if (list.children.length) panel.append(list);
  traceButtons(panel, newsEvents, selectEvent);
}

function picker(group, title, labels, render) {
  const box = element('details', null, 'claim-group');
  box.append(element('summary', title));
  if (!labels.length) paragraph(box,'No claim of this kind was identified in the recorded report.');
  else {
    const label = element('label', 'Report claim');
    const select = element('select');
    labels.forEach((s,i) => select.add(new Option(s,String(i))));
    label.append(select);
    const panel = element('div',null,'claim-result');
    panel.setAttribute('aria-live','polite');
    const update = () => { panel.replaceChildren(); render(panel,select.selectedIndex); };
    select.addEventListener('change',update);
    box.append(label,panel);
    update();
  }
  group.append(box);
}

export function mountEvidence(container, record, selectEvent) {
  const tickers = record.tickers?.length ? record.tickers : record.ticker ? [record.ticker] : [];
  const reported = sections(record.report,tickers);
  const events = (record.events || []).map(normalize);
  const evaluation = storedEvaluations(record);
  const finding = kind => (record.findings || []).filter(f => f.evaluation === kind).map(f => f.text).filter(Boolean).join(' ');
  const root = element('section',null,'claim-evidence');
  root.append(element('h2','Inspect report claims'));
  for (const [ticker,lines] of reported) {
    const group = element('section',null,'claim-ticker');
    group.append(element('h3',ticker));
    const claims = readClaims(lines);
    const tools = events.filter(e => e.type === 'tool_call' && e.input?.ticker === ticker);
    const grounding = evaluation.grounding?.per_ticker?.find(g => g.ticker === ticker);
    picker(group,'Numeric metrics',claims.metrics.map(m => m.label + ': ' + m.value),
      (panel,i) => showMetric(panel,claims.metrics[i],tools,grounding,finding('grounding'),selectEvent));
    picker(group,'News sentiment',claims.news,(panel,i) => showNews(panel,claims.news[i],tools,selectEvent));
    const call = element('details',null,'claim-group');
    call.append(element('summary','Investment call' + (claims.call ? ' · ' + claims.call : '')));
    const manager = events.filter(e => e.type === 'task_complete' && /portfolio manager/i.test(e.agent)).at(-1);
    const synthesis = readClaims(sections(manager?.result,tickers).get(ticker));
    byline(call,manager ? [manager] : []);
    if (synthesis.call) {
      traceButtons(call,[manager],selectEvent);
      paragraph(call,'Recorded synthesis · ' + synthesis.call);
      if (synthesis.rationale) call.append(element('blockquote',synthesis.rationale));
      if (claims.call && claims.call !== synthesis.call) paragraph(call,'The report differs from the recorded synthesis.');
    } else paragraph(call,'No portfolio manager synthesis for this ticker was identified in the trace.');
    call.append(element('strong','Thesis consistency'));
    const thesis = evaluation.thesis?.per_ticker?.find(t => t.ticker === ticker && t.call === claims.call);
    if (thesis?.applicable === true && typeof thesis.consistent === 'boolean')
      paragraph(call,(thesis.consistent ? 'Consistent' : 'Inconsistent') + ' with the evaluated fundamental signals.' + (thesis.reason ? ' ' + thesis.reason : ''));
    else paragraph(call,'No applicable ticker-level result was recorded.' + (finding('thesis') ? ' Run-wide result: ' + finding('thesis') : ''));
    group.append(call); root.append(group);
  }
  if (!reported.size) paragraph(root,'No ticker-specific report claims are available for this run.');
  container.replaceChildren(root);
}
