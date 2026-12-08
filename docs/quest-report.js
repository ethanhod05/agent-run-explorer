import {recordedArticles} from './news.js';

export function renderQuestReport(body, record) {
  body.replaceChildren();
  const articles = recordedArticles(record.events);
  const normalize = text => text.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();
  let section = body;
  let ticker = record.ticker;
  let news = false;
  let newsBlock;
  const linked = new Set();
  function articleLink(article, text) {
    const link = document.createElement('a');
    link.href = article.link;
    link.rel = 'noopener noreferrer';
    link.target = '_blank';
    link.textContent = text;
    return link;
  }
  function finishNews() {
    if (!newsBlock) return;
    const remaining = articles.filter(article => article.ticker === ticker && !linked.has(article.link));
    if (remaining.length) {
      const caption = document.createElement('p');
      caption.textContent = 'Other headlines reviewed for ' + ticker;
      const list = document.createElement('ul');
      for (const article of remaining) {
        const row = document.createElement('li');
        row.append(articleLink(article, article.title), ' · ' + article.publisher + ' · ' + article.date);
        list.append(row);
      }
      newsBlock.append(caption,list);
    }
    newsBlock = null;
  }
  for (const raw of String(record.report || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^-+$/.test(line)) continue;
    const heading = line.match(/^#{1,6}\s+(.+)/);
    const label = line.match(/^\*\*([^*]+?):?\*\*\s*:?[ \t]*$/);
    if (heading || label) {
      finishNews();
      const title = (heading || label)[1].replace(/:$/, '');
      const symbol = heading && title.match(/^([A-Z0-9.-]+):/)?.[1];
      if (symbol) ticker = symbol;
      section = document.createElement('section');
      section.className = 'quest-chapter';
      const name = document.createElement(heading ? 'h3' : 'h4');
      name.textContent = title;
      section.append(name);
      body.append(section);
      news = /news|sentiment/i.test(title);
      if (news) newsBlock = section;
      continue;
    }
    const row = document.createElement('p');
    const clean = line.replace(/^-\s+/, '• ');
    const headline = clean.replace(/^\d+[.)]\s*/, '').replace(/\s+[-–—]\s+(positive|neutral|negative).*$/i, '');
    const matches = news ? articles.filter(article => article.ticker === ticker && normalize(article.title) === normalize(headline)) : [];
    if (matches.length && new Set(matches.map(article => article.link)).size === 1) {
      row.append(articleLink(matches[0], headline), clean.slice(clean.indexOf(headline)+headline.length));
      linked.add(matches[0].link);
    } else {
      for (const part of clean.split(/(\*\*.+?\*\*)/)) {
        if (part.startsWith('**') && part.endsWith('**')) {
          const strong = document.createElement('strong');
          strong.textContent = part.slice(2,-2);
          row.append(strong);
        } else row.append(part);
      }
    }
    section.append(row);
  }
  finishNews();
}

const evaluations = {
  grounding: ['Grounding', 'Checks whether reported tickers and numbers appear in the recorded evidence.', 'Numeric metrics'],
  thesis: ['Thesis consistency', 'Checks whether the investment call agrees with the fundamental signals.', 'Investment call'],
  trajectory: ['Trajectory', 'Checks how the agents worked, including repeated or skipped tool calls.', 'Agent activity log'],
  data_health: ['Data source health', 'Shows whether the run had working primary or fallback data sources.', 'News sentiment']
};

export function renderEvaluationCards(section, record, scope) {
  const cards = section.querySelector('.evaluation-cards');
  cards.replaceChildren();
  for (const finding of record.findings || []) {
    const meta = evaluations[finding.evaluation];
    if (!meta) continue;
    const [label, purpose, target] = meta;
    const row = document.createElement('article');
    const headline = document.createElement('h3');
    headline.textContent = label;
    const description = document.createElement('p');
    description.textContent = purpose;
    const result = document.createElement('p');
    result.textContent = finding.text;
    const details = finding.details || {};
    const rate = finding.evaluation === 'grounding' ? details.numeric_grounding_rate : details.thesis_consistency_rate;
    row.dataset.state = details.overall === 'degraded' ? 'warning' : finding.passed === false ? 'failed' : finding.passed === true ? 'passed' : 'unknown';
    row.append(headline, description, result);
    if (Number.isFinite(rate) && rate >= 0 && rate <= 1) {
      const meter = document.createElement('meter');
      meter.min = 0;
      meter.max = 1;
      meter.value = rate;
      meter.setAttribute('aria-label', label + ' rate');
      row.append(meter, ' ' + Math.round(rate * 100) + '%');
    }
    const destination = [...scope.querySelectorAll('summary')].find(el =>
      target === 'Investment call' ? el.textContent.startsWith(target) : el.textContent === target);
    if (destination) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Inspect ' + target.toLowerCase();
      button.addEventListener('click', () => {
        destination.parentElement.open = true;
        destination.focus();
      });
      row.append(button);
    }
    cards.append(row);
  }
  section.hidden = !cards.children.length;
}
