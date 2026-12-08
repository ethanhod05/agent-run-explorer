const { test, expect } = require('@playwright/test');

async function mount(page) {
  await page.goto('/');
  await page.addStyleTag({url: '/price-chart.css'});
  await page.evaluate(async () => {
    const {mountPriceChart} = await import('./price-chart.js');
    const host = document.createElement('div');
    document.body.append(host);
    window.removeTestChart = mountPriceChart(host, 'FPS', '2026-05-01');
  });
}

const prices = {ticker: 'FPS', currency: 'USD', dates: ['2026-06-01','2026-06-02'], closes: [20,25]};

test('range, selection, resize and cleanup respect the active window', async ({page}) => {
  let release, started;
  const pending = new Promise(resolve => { release = resolve; });
  const arrived = new Promise(resolve => { started = resolve; });
  await page.route('**/market/history?**', async route => {
    const period = new URL(route.request().url()).searchParams.get('period');
    if (period === '1mo') { started(); await pending; }
    const body = period === '1d' ? {...prices, closes: [30,24]} : prices;
    await route.fulfill({json: body});
  });
  await mount(page);
  const chart = page.locator('.market-chart');
  await expect(chart).toContainText('+25.0%');
  await expect(chart).toContainText('Analysis date · 2026-05-01');
  await chart.getByRole('button', {name:'1MO'}).click();
  await arrived;
  await chart.getByRole('button', {name:'1D',exact:true}).click();
  await expect(chart).toContainText('-20.0%');
  release();
  const slider = chart.getByRole('slider');
  await slider.focus();
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuetext', '2026-06-01 · 30.00 · USD');
  await slider.press('ArrowRight');
  await expect(chart.locator('output')).toHaveText('2026-06-02 · 24.00 · USD');
  await page.setViewportSize({width:400,height:700});
  await slider.hover({position:{x:47,y:40}});
  await expect(chart.locator('output')).toHaveText('2026-06-01 · 30.00 · USD');
  await page.evaluate(() => window.removeTestChart());
  await expect(chart).toHaveCount(0);
});

test('missing or malformed prices leave an explicit unavailable state', async ({page}) => {
  for (const closes of [[], [null, 12]]) {
    await page.route('**/market/history?**', route => route.fulfill({json:{...prices, closes}}));
    await mount(page);
    await expect(page.locator('.market-chart')).toContainText('Closing prices unavailable');
    await expect(page.locator('.market-chart canvas')).toBeHidden();
    await page.unroute('**/market/history?**');
  }
});
