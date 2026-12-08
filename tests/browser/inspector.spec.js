const {test, expect} = require('@playwright/test');
const fps = require('../../docs/data/FPS.json');
const hrow = require('../../docs/data/HROW.json');

test('completion folders and transport preserve the selected source evidence', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/#brief/FPS');
  const next = page.getByRole('button',{name:'Step forward'});
  await next.click();
  const folder = page.getByRole('button',{name:'Open delivery folder'});
  await folder.focus();
  await folder.press('Enter');
  await expect(folder).toBeFocused();
  const result = page.locator('.inspection-result');
  expect(await result.textContent()).toBe(fps.events[1].result);
  await next.click();
  await page.getByRole('button',{name:'Step back'}).click();
  expect(await result.textContent()).toBe(fps.events[1].result);
  await expect(page.locator('.inspection-position')).toHaveText('Event 2 of 5');
});

test('incident shortcuts and scrubbing restore individual repeated calls', async ({page}) => {
  await page.goto('/#incident/HROW');
  const calls = hrow.events.filter(e=>e.input?.ticker === 'HROW');
  await expect(page.locator('.inspection-count')).toHaveText('HROW lookup 1 of 36');
  await page.getByRole('button',{name:'First repeat'}).click();
  await expect(page.locator('.inspection-count')).toHaveText('HROW lookup 2 of 36');
  expect(await page.locator('.inspection-result').textContent()).toBe(calls[1].result);
  const slider = page.getByRole('slider',{name:'Selected event'});
  await slider.focus();
  await slider.press('End');
  await expect(page.locator('.inspection-count')).toHaveText('HROW lookup 36 of 36');
  await slider.press('ArrowLeft');
  await expect(page.locator('.inspection-count')).toHaveText('HROW lookup 35 of 36');
  await page.getByRole('button',{name:'Trajectory finding'}).click();
  await expect(page.locator('.inspection-finding')).toContainText('called the same input 36 times');
  await page.getByRole('button',{name:'First lookup'}).click();
  expect(await page.locator('.inspection-result').textContent()).toBe(calls[0].result);
});

test('startup failure has no fabricated events', async ({page}) => {
  await page.goto('/#brief/SMLR');
  await expect(page.getByText('No events were recorded.',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Play',exact:true})).toHaveCount(0);
});
