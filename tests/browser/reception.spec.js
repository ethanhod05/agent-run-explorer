const { test, expect } = require('@playwright/test');

for (const [name, hash, heading] of [
  ['Research a ticker', 'research', 'Research a ticker'],
  ['Read a research brief', 'brief/FPS', 'FPS research brief'],
  ['Investigate a failed run', 'incident/HROW', 'HROW incident file'],
]) {
  test(`${name} opens its destination and Back returns to reception`, async ({page}) => {
    // Exercise the fully offline configuration regardless of the deployed API origin.
    await page.route('**/', async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace(/(<meta name="research-api" content=")[^"]*/, '$1');
      await route.fulfill({response, body});
    });
    const posts = [];
    page.on('request', r => { if (r.method() === 'POST') posts.push(r.url()); });
    await page.goto('/');
    const choice = page.getByRole('link', {name, exact: true});
    await expect(choice).toHaveAttribute('href', `#${hash}`);
    await choice.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', {name: heading, exact:true})).toBeFocused();
    if (hash === 'research') {
      await expect(page.getByRole('button', {name:'Start research'})).toBeDisabled();
      await expect(page.getByRole('status')).toContainText('offline');
    }
    await page.goBack();
    await expect(choice).toBeVisible();
    expect(posts).toEqual([]);
  });
}

test('narrow reduced-motion desk supports touch and direct navigation', async ({page}) => {
  await page.setViewportSize({width: 360, height: 740});
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.goto('/#brief/FPS');
  await expect(page.getByRole('heading', {name:'FPS research brief'})).toBeVisible();
  await page.getByRole('link', {name:'Front desk', exact:true}).first().click();
  await expect(page.getByRole('link', {name:'Investigate a failed run'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

for (const width of [390,1280]) {
  test(`the three illustrated desk objects are clickable at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:800});
    await page.emulateMedia({reducedMotion:'reduce'});
    for (const [x,hash] of [[76,'research'],[240,'brief/FPS'],[403,'incident/HROW']]) {
      await page.goto('/');
      const canvas = page.locator('#room');
      const box = await canvas.boundingBox();
      await page.mouse.click(box.x + x*box.width/480, box.y + 91*box.height/142);
      await expect(page).toHaveURL(new RegExp('#' + hash + '$'));
    }
  });
}

test('existing public archive links retain their saved case', async ({page}) => {
  await page.goto('/#historical-20261112-114027');
  await expect(page.getByRole('heading',{name:'FPS research brief'})).toBeVisible();
  await expect(page.getByText('128.3%',{exact:false}).first()).toBeVisible();
});
