import {mountEvidence} from './evidence.js';
import {mountPriceChart} from './price-chart.js';

export function mountResearchPanels(container, record) {
  const panel = document.createElement('section');
  container.append(panel);
  const tickers = record.tickers || [record.ticker].filter(Boolean);
  const cleanups = [];
  for (const ticker of new Set(tickers)) {
    const chart = document.createElement('div');
    panel.append(chart);
    cleanups.push(mountPriceChart(chart, ticker, record.date));
  }
  const evidence = document.createElement('section');
  panel.append(evidence);
  cleanups.push(mountEvidence(evidence, record));
  return () => {
    for (const dispose of cleanups) if (typeof dispose === 'function') dispose();
    panel.remove();
  };
}
