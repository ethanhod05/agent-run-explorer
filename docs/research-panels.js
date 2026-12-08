import {mountEvidence} from './evidence.js';
import {mountPriceChart} from './price-chart.js';

export function mountResearchPanels(container, record, chartHost, selectEvent) {
  const panel = document.createElement('section');
  container.append(panel);
  const claims = document.createElement('section');
  panel.append(claims);
  const disposeEvidence = mountEvidence(claims, record, selectEvent);
  const heading = claims.querySelector('h2');
  heading.tabIndex = -1;
  const shortcut = document.createElement('button');
  shortcut.type = 'button';
  shortcut.className = 'claim-shortcut';
  shortcut.textContent = 'Jump to claim evidence';
  shortcut.addEventListener('click', () => heading.focus());
  container.prepend(shortcut);
  const tickers = record.tickers || [record.ticker].filter(Boolean);
  const cleanups = [];
  const charts = chartHost ? document.createElement('section') : panel;
  if (chartHost) {
    const chartHeading = document.createElement('h2');
    chartHeading.textContent = '> PRICE HISTORY';
    charts.append(chartHeading);
    chartHost.append(charts);
  }
  for (const ticker of new Set(tickers)) {
    const chart = document.createElement('div');
    charts.append(chart);
    cleanups.push(mountPriceChart(chart, ticker, record.date));
  }
  cleanups.push(disposeEvidence);
  return () => {
    for (const dispose of cleanups) if (typeof dispose === 'function') dispose();
    if (chartHost) charts.remove();
    shortcut.remove();
    panel.remove();
  };
}
