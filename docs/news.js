// Field order follows parse_news_articles in the pinned framework's webapp.py.
export function recordedArticles(events) {
  const articles = [];
  for (const event of events || []) {
    if (event.type !== 'tool_call' || event.input?.query_type !== 'news' || typeof event.result !== 'string') continue;
    const pattern = /^\d+\.\s+([^\n]+)\n\s*Publisher:\s*([^\n]+)\n\s*Date:\s*([^\n]+)\n\s*Sentiment:\s*([^\n]+)\n\s*Link:\s*(\S+)/gm;
    for (const [,title,publisher,date,sentiment,link] of event.result.matchAll(pattern)) {
      let url;
      try { url = new URL(link); } catch { continue; }
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) continue;
      articles.push({title,publisher,date,sentiment,link:url.href,ticker:event.input.ticker,
        fallback:event.result.split('\n').some(line=>line.includes('FINNHUB FALLBACK'))});
    }
  }
  return articles;
}

export function newsSources(record) {
  const section = document.createElement('details');
  section.className = 'evidence';
  const heading = document.createElement('summary');
  heading.textContent = 'News sources used in this run';
  section.append(heading);
  const list = document.createElement('ul');
  for (const article of recordedArticles(record.events)) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = article.link;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = article.title;
    item.append(link, document.createElement('br'), [article.ticker,article.publisher,article.date,article.sentiment,
      article.fallback && 'Finnhub fallback'].filter(Boolean).join(' · '));
    list.append(item);
  }
  if (list.children.length) section.append(list);
  else section.append('No linked articles were recorded for this run.');
  return section;
}
