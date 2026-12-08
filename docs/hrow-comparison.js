// The comparison uses the archived incident and the public, completed Dec 8 run.
export function mountHrowComparison(container, inspector, record) {
  const panel = document.createElement('section');
  panel.className = 'hrow-comparison';
  const heading = document.createElement('h2');
  heading.textContent = 'Same ticker, two outcomes';
  const controls = document.createElement('div');
  const table = document.createElement('div');
  table.className = 'comparison-columns';
  const columns = ['Historical failure', 'Completed run · Dec 8, 2026'].map(title => {
    const article = document.createElement('article');
    const label = document.createElement('h3');
    label.textContent = title;
    const text = document.createElement('p');
    article.append(label, text);
    table.append(article);
    return text;
  });
  const calls = record.events.filter(event => event.type === 'tool_call' && event.input?.ticker === 'HROW');
  const steps = [
    ['First lookup', 'The fundamental lookup returned data.', 'The quantitative analyst fetched HROW fundamentals.', calls[0]],
    ['Next action', 'The analyst requested the same fundamental data again.', 'The quantitative analyst completed the task, then the news analyst retrieved headlines.', calls[1]],
    ['Outcome', 'The trace ends after 36 identical HROW lookup requests. The trajectory evaluation flagged the incomplete task.', 'The portfolio manager completed the report and the trajectory check passed.', calls.at(-1)]
  ];
  function show(index, inspect) {
    const [, before, after, event] = steps[index];
    columns[0].textContent = before;
    columns[1].textContent = after;
    [...controls.children].forEach((button,i) => button.setAttribute('aria-pressed',String(index === i)));
    if (inspect && event) inspector.selectEvent(event.id, {focus:false});
  }
  steps.forEach(([label],index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label === 'First lookup' ? 'Compare first lookup' : label;
    button.addEventListener('click', () => show(index,true));
    controls.append(button);
  });
  const completed = document.createElement('a');
  completed.href = '#research/b82ee421-0be8-4a15-bcc1-62c325bb98b5';
  completed.textContent = 'Inspect the completed HROW run';
  panel.append(heading, controls, table, completed);
  container.prepend(panel);
  show(0,false);
}
