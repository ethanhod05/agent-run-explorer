import {mountHrowComparison} from './hrow-comparison.js';
import {mountResearchPanels} from './research-panels.js';
import {newsSources} from './news.js';
import { mountDesk } from './office-art.js';

const main = document.querySelector('#main');
let catalogRequest, cleanup, generation = 0;
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
async function readJSON(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Record unavailable');
  return response.json();
}
function catalog() {
  return catalogRequest ||= readJSON('data/catalog.json').catch(error => {
    catalogRequest = null;
    throw error;
  });
}
function heading(section, title, detail) {
  main.replaceChildren(document.querySelector('#route').content.cloneNode(true));
  main.querySelector('.eyebrow span').textContent = section;
  const h1 = main.querySelector('h1');
  h1.textContent = title;
  main.querySelector('.route-heading p').textContent = detail || '';
  document.title = title + ' · Agent Run Explorer';
  h1.focus({preventScroll:true});
  return main.querySelector('.route-body');
}
function link(label, href, className) {
  const node = el('a',label,className);
  node.href = href;
  return node;
}
function evidence(label, text, open=false) {
  const block = el('details',null,'evidence');
  block.open = open;
  block.append(el('summary',label), el('pre',text));
  return block;
}
function renderRecords(container, rows) {
  const list = el('ul',null,'records-list');
  for (const row of rows) {
    const path = row.status === 'completed' ? 'brief' : 'incident';
    const a = link(null,'#' + path + '/' + encodeURIComponent(row.id));
    const li = el('li');
    const arrow = el('b','↗');
    arrow.setAttribute('aria-hidden','true');
    a.append(el('strong',row.title),el('small',[row.source,row.date].filter(Boolean).join(' · ')),arrow);
    li.append(a); list.append(li);
  }
  container.append(list);
}
function fpsBrief(report) {
  const intro = el('section',null,'case-intro');
  intro.append(el('h2','Forgent Power Solutions, Inc.'));
  const call = report.match(/\*\*Investment Call:\*\*\s*(\S+)\s*\n([^\n]+)/);
  const metrics = el('dl',null,'report-metrics');
  function metric(name,value) {
    const entry = el('div');
    entry.append(el('dt',name),el('dd',value)); metrics.append(entry);
  }
  if (call) metric('Recorded call',call[1]);
  for (const name of ['Current Price','P/E Ratio (TTM)','Revenue Growth']) {
    const line = report.split('\n').find(line => line.startsWith('- '+name+':'));
    if (line) metric(name === 'Current Price' ? 'Price at analysis' : name,line.slice(name.length+3).trim());
  }
  intro.append(metrics);
  if (call) intro.append(el('p',call[2]));
  return intro;
}
function renderCase(container,record,mountInspector) {
  const view = el('div',null,'case-view');
  const stage = el('section',null,'saved-inspector');
  if (record.id === 'FPS' && record.report) {
    view.classList.add('with-brief');view.append(fpsBrief(record.report));
  }
  view.append(stage);
  container.append(view);
  const inspector = mountInspector(stage,record);
  if (record.id === "HROW") mountHrowComparison(container, inspector, record);
  container.append(newsSources(record));
  if (record.report) container.append(evidence('Full recorded report',record.report));
  container.append(evidence('Saved workflow output',record.output,!record.events.length));
  container.append(link('Browse all saved records →','#records','archive-link'));
  const clearPanels = record.report ? mountResearchPanels(container, record, null, eventId => inspector.selectEvent(eventId)) : null;
  return () => { inspector.destroy(); clearPanels?.(); };
}
async function render() {
  const current = ++generation;
  if (typeof cleanup === 'function') cleanup();
  else cleanup?.destroy?.();
  cleanup = null;
  // The original public archive used each example directory as its fragment.
  const oldNames = {'historical-20261112-114027':'FPS','hrow-infinite-loop':'HROW','smlr-live':'SMLR'};
  const fragment = location.hash.slice(1);
  const oldArchive = /^(historical-\d{8}-\d{6}|alpha-analyst-memory-search-violation|hrow-infinite-loop|smlr-live)$/.test(fragment);
  const path = oldArchive ? 'record/' + (oldNames[fragment] || fragment) : fragment;
  const [route,id,...extra] = path.split('/');
  const atDesk = !route || route === 'desk';
  for (const a of document.querySelectorAll('.masthead nav a')) {
    const selected = a.hash === (atDesk ? '#desk' : location.hash);
    if (selected) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  }
  window.scrollTo(0,0);
  try {
    if (atDesk) {
      main.replaceChildren(document.querySelector('#reception').content.cloneNode(true));
      document.title = 'Front desk · Agent Run Explorer';
      cleanup = mountDesk(main.querySelector('#room'),main.querySelectorAll('.choice'));
      if (current > 1) main.querySelector('h1').focus({preventScroll:true});
      return;
    }
    if (route==='research' && !extra.length) {
      const container = heading('Desk terminal','Research a ticker','Enter a stock symbol to request a research run from the team.');
      const {mountLive} = await import('./live.js');
      if (current === generation) cleanup = mountLive(container,id);
      return;
    }
    if (route==='records' && !id) {
      const container = heading('File archive','Saved records','Open a run to inspect its recorded events and evidence.');
      const rows = await catalog();
      if (current === generation) renderRecords(container,rows);
      return;
    }
    if (['brief','incident','record'].includes(route) && id && !extra.length) {
      const row = (await catalog()).find(item=>item.id===id);
      if (current !== generation) return;
      if (row) {
        const incident = row.status !== 'completed';
        const title = id==='FPS' ? 'FPS research brief' : id==='HROW' ? 'HROW incident file' : row.title;
        const container = heading(incident?'Incident file':'Report folder',title,[row.source,row.date,row.execution_id].filter(Boolean).join(' · '));
        const [record,{mountInspector}] = await Promise.all([readJSON('data/'+encodeURIComponent(row.id)+'.json'),import('./inspector.js')]);
        if (current === generation) cleanup = renderCase(container,record,mountInspector);
        return;
      }
    }
    heading('Office directory','Page unavailable','Choose a record from the archive.').append(link('Browse saved records','#records'));
  } catch {
    if (current === generation) {
      const container = main.querySelector('.route-body') || heading('File archive','Record unavailable');
      container.append(el('p','The office could not load this view. Reload the page to try again.'),link('Front desk','#desk'));
    }
  }
}
window.addEventListener('hashchange',render);
render();
