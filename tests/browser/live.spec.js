const {test, expect} = require('@playwright/test');

async function enableTestService(page) {
  await page.route('**/index.html', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('</head>', '<meta name="research-api" content="/demo-api"></head>');
    await route.fulfill({response, body});
  });
}

test('starts once and presents the saved report after polling', async ({page}) => {
  await enableTestService(page);
  let starts = 0;
  await page.route('**/demo-api/runs', route => {
    starts++;
    expect(route.request().postDataJSON()).toEqual({ticker:'FPS'});
    return route.fulfill({json:{id:'demo1',ticker:'FPS',status:'running'}});
  });
  await page.route('**/demo-api/runs/demo1/events?after=*', route => route.fulfill({json:{status:'completed',events:[]}}));
  await page.route('**/demo-api/runs/demo1', route => route.fulfill({json:{id:'demo1',ticker:'FPS',status:'completed',report:'Saved investment brief for FPS.',events:[],findings:[]}}));
  await page.goto('/index.html#research');
  await page.getByLabel('Ticker symbol').fill('fps');
  await page.getByRole('button',{name:'Start research'}).click();
  await expect(page.getByText('Saved investment brief for FPS.')).toBeVisible();
  expect(starts).toBe(1);
});

test('exhausted allowance keeps saved research accessible', async ({page}) => {
  await enableTestService(page);
  await page.route('**/demo-api/runs', route => route.fulfill({status:429,json:{detail:'Daily allowance reached'}}));
  await page.goto('/index.html#research');
  await page.getByLabel('Ticker symbol').fill('FPS');
  await page.getByRole('button',{name:'Start research'}).click();
  await expect(page.getByText(/daily allowance/i)).toBeVisible();
  await page.getByRole('link',{name:'Open the FPS brief'}).click();
  await expect(page).toHaveURL(/#brief\/FPS$/);
});
