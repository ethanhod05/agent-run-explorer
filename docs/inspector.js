import { mountOffice } from './replay-art.js';

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function showValue(value) {
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function action(label, handler) {
  const el = node('button', label);
  el.type = 'button';
  el.addEventListener('click', () => {
    if (el.getAttribute('aria-disabled') !== 'true') handler();
  });
  return el;
}

export function mountInspector(container, record) {
  const root = node('section', null, 'run-inspector');
  container.replaceChildren(root);
  const live = record.live === true || record.source === 'Live run' || record.status === 'running';
  const incident = record.id === 'HROW';
  let follow = live;
  let events = record.events || [];
  const hrowIndices = events.flatMap((e,i) => e.type === 'tool_call' && e.input?.ticker === 'HROW' ? [i] : []);
  let index = live ? events.length - 1 : incident ? hrowIndices[0] ?? 0 : 0;
  let timer = null;
  let disposed = false;

  const source = node('p', null, 'inspection-source');
  const position = node('strong', null, 'inspection-position');
  const counter = node('span', null, 'inspection-count');
  const scene = node('div', null, 'inspection-office');
  const controls = node('div', null, 'inspection-controls');
  const empty = node('p');
  const announcement = node('div', null, 'inspection-announcement');
  announcement.setAttribute('aria-live','polite');
  announcement.setAttribute('aria-atomic','true');
  const transport = node('div', null, 'inspection-transport');
  const play = action('Play', togglePlay);
  const back = action('Step back', () => select(index-1));
  const next = action('Step forward', () => select(index+1));
  const latest = action('Return to latest', () => {
    follow = true;
    index = events.length-1;
    stopPlayback();
    render(true);
    announceSelection();
  });
  const scrub = node('input');
  scrub.type = 'range';
  scrub.min = 1;
  scrub.setAttribute('aria-label','Selected event');
  scrub.addEventListener('input',()=>select(Number(scrub.value)-1));
  transport.append(back, play, next);
  if (live) transport.append(latest);
  controls.append(position,counter,scrub,transport);
  const shortcuts = node('div',null,'inspection-shortcuts');
  const finding = node('div',null,'inspection-finding');
  finding.hidden = true;
  if (incident && hrowIndices.length) {
    for (const f of (record.findings || []).filter(f=>f.evaluation === 'trajectory')) {
      finding.append(node('p',f.text));
    }
    shortcuts.append(action('First lookup',()=>select(hrowIndices[0])),
      action('First repeat',()=>select(hrowIndices[1] ?? hrowIndices[0])),
      action('Trajectory finding',()=>{
        select(hrowIndices.at(-1),true,'Trajectory finding. ' + [...finding.children].map(p=>p.textContent).join(' '));
        finding.hidden = false;
      }));
  }

  const browse = node('details',null,'inspection-list');
  browse.append(node('summary','Agent activity log'));
  const rows = node('div',null,'inspection-rows');
  browse.append(rows);
  let rowButtons = [];
  let group;
  function appendRows() {
    for (let i = rowButtons.length; i < events.length; i++) {
      const event = events[i];
      const grouped = event.type === 'tool_call' &&
        (event.repeat_count > 1 || events[i+1]?.repeat_count > 1);
      if (grouped && event.repeat_count <= 1) {
        group = node('details',null,'inspection-group');
        group.append(node('summary','Repeated '+ (event.input?.ticker || '') +' calls · '+event.tool));
        rows.append(group);
      } else if (!grouped) group = null;
      const title = event.type === 'task_complete' ? 'Task complete' : event.tool || event.description || event.type;
      const row = action((i+1) + ' · ' + title,()=>select(i));
      (group || rows).append(row);
      rowButtons.push(row);
    }
  }

  const detail = node('section',null,'inspection-evidence');
  const title = node('h3');
  const byline = node('p',null,'inspection-byline');
  const inputTitle = node('h4');
  const input = node('pre');
  const resultTitle = node('h4','Recorded result');
  const result = node('pre',null,'inspection-result');
  detail.append(title,byline,inputTitle,input,resultTitle,result);
  function openDelivery() {
    select(index,false);
    detail.scrollIntoView({block:'nearest'});
  }
  const office = mountOffice(scene,openDelivery);
  const delivery = action('Inspect delivered task',openDelivery);
  transport.append(delivery);
  root.append(node('h2',live ? 'THE OFFICE' : 'Office replay'),source,scene,empty,announcement,controls,shortcuts,finding,browse,detail);

  function stopPlayback() {
    clearInterval(timer);
    timer = null;
  }
  function announceSelection(note) {
    const event = events[index];
    if (!event) return;
    const summary = event.type === 'task_complete' ? 'Task complete' : event.tool || event.description || event.type;
    announcement.textContent = ['Selected '+(index+1)+' of '+events.length,summary,counter.textContent,note].filter(Boolean).join('. ');
  }
  function select(i, animate=true, note) {
    stopPlayback();
    follow = false;
    finding.hidden = true;
    index = Math.max(0,Math.min(events.length-1,i));
    render(animate);
    announceSelection(note);
  }
  function togglePlay() {
    if (live) {
      follow = !follow;
      if (follow) index = events.length-1;
    } else if (timer) {
      stopPlayback();
    } else {
      if (index >= events.length-1) index = 0;
      finding.hidden = true;
      timer = setInterval(()=>{
        index++;
        if (index >= events.length-1) stopPlayback();
        render(true);
      },1800);
    }
    render(false);
    announceSelection();
  }
  function render(animate, redrawEvidence=true) {
    const event = events[index];
    source.textContent = [record.source || (live ? 'Live run' : 'Recorded run'),record.date,record.execution_id || record.id].filter(Boolean).join(' · ');
    empty.hidden = Boolean(event);
    empty.textContent = live && record.status === 'running' ? 'Waiting for the first event.' : record.status === 'idle' ? 'Enter a ticker to send the team on a quest.' : 'No events were recorded.';
    controls.hidden = browse.hidden = detail.hidden = !event;
    if (redrawEvidence) office.draw(event,animate);
    office.setLiveWork(live && follow && record.status === 'running' ? event : null);
    if (!event) return;
    appendRows();
    rowButtons.forEach((b,i) => {
      if (i === index) b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
    });
    position.textContent = 'Event ' + (index+1) + ' of ' + events.length;
    const lookup = incident ? hrowIndices.filter(i=>i<=index).length : 0;
    counter.textContent = incident ? 'HROW lookup ' + lookup + ' of ' + hrowIndices.length : '';
    scrub.max = events.length;
    scrub.value = index+1;
    scrub.setAttribute('aria-valuetext',position.textContent);
    back.setAttribute('aria-disabled',String(index === 0));
    next.setAttribute('aria-disabled',String(index === events.length-1));
    play.textContent = live ? (follow ? 'Pause' : 'Resume following') : timer ? 'Pause' : 'Play';
    latest.setAttribute('aria-disabled',String(follow));
    if (!redrawEvidence) return;
    const task = event.type === 'task_complete';
    delivery.hidden = !task;
    title.textContent = task ? 'Task completion' : event.tool || event.description || event.type;
    byline.textContent = [event.agent && event.agent + (event.agent_inferred ? ' (inferred)' : ''), event.timestamp].filter(Boolean).join(' · ');
    inputTitle.textContent = task ? 'Recorded task' : 'Tool input';
    const payload = task ? event.description : event.input;
    inputTitle.hidden = input.hidden = payload == null;
    input.textContent = payload == null ? '' : showValue(payload);
    result.textContent = event.result == null ? 'No result was recorded.' : showValue(event.result);
  }
  render(false);
  return {
    selectEvent(id, {focus = true} = {}) {
      const index = events.findIndex(event => event.id === id);
      if (index < 0 || disposed) return;
      select(index);
      if (focus) {
        title.tabIndex = -1;
        title.focus();
      }
    },
    update(nextRecord) {
      if (disposed) return;
      const selectedId = events[index]?.id;
      const previousIndex = index;
      record = nextRecord;
      events = record.events || [];
      const previous = events.findIndex(e=>e.id === selectedId);
      index = follow ? events.length-1 : previous >= 0 ? previous : Math.max(0,Math.min(previousIndex,events.length-1));
      const changed = events[index]?.id !== selectedId;
      render(follow && changed,changed);
    },
    destroy() {
      disposed = true;
      stopPlayback();
      office.destroy();
      root.remove();
    }
  };
}
