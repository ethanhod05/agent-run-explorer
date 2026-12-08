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

test('a cached run survives a dropped final read without resubmission', async ({page}) => {
  await enableTestService(page);
  let posts = 0;
  let reads = 0;
  const raw = {id:'cache1',ticker:'HROW',status:'evaluation_failed',cached:true};
  await page.route('**/demo-api/runs', route => { posts++; return route.fulfill({json:raw}); });
  await page.route('**/demo-api/runs/cache1', route => ++reads === 1 ? route.abort() : route.fulfill({
    json:{...raw,report:'Recorded report with a failed trajectory.',events:[],findings:[]}
  }));
  await page.goto('/index.html#research');
  await page.getByLabel('Ticker symbol').fill('HROW');
  await page.getByRole('button',{name:'Start research'}).click();
  await expect(page.getByRole('status',{name:'Research status'})).toContainText('Reopened today’s saved run.', {timeout:8000});
  await expect(page.getByText('Recorded report with a failed trajectory.')).toBeVisible();
  expect(posts).toBe(1);
});

test('a shared interrupted run loads without a POST or an empty research brief', async ({page}) => {
  await enableTestService(page);
  let starts = 0;
  await page.route('**/demo-api/runs', route => { starts++; return route.abort(); });
  await page.route('**/demo-api/runs/old1', route => route.fulfill({json:{id:'old1',ticker:'FPS',status:'interrupted',error:'Research interrupted.',output:'Research interrupted.',events:[]}}));
  await page.goto('/index.html#research/old1');
  await expect(page.getByRole('status',{name:'Research status'})).toHaveText('Research interrupted.');
  await expect(page.getByRole('heading',{name:'Research brief'})).toHaveCount(0);
  expect(starts).toBe(0);
});

test('paused inspection survives reconnect and can return to the latest event', async ({page}) => {
  await enableTestService(page);
  const events = require('../../docs/data/FPS.json').events;
  let attempts=0;
  await page.route('**/demo-api/runs/watch1', route=>route.fulfill({json:{id:'watch1',ticker:'FPS',status:'running',events:events.slice(0,1)}}));
  await page.route('**/demo-api/runs/watch1/events?after=*', route=>{
    const after=Number(new URL(route.request().url()).searchParams.get('after'));
    if (++attempts === 1) return route.abort();
    return route.fulfill({json:{status:'running',events:events.filter(e=>e.id>after)}});
  });
  await page.goto('/index.html#research/watch1');
  await page.getByRole('button',{name:'Pause'}).click();
  await expect(page.getByText('Event 1 of 5')).toBeVisible({timeout:9000});
  await page.getByRole('button',{name:'Return to latest'}).click();
  await expect(page.getByText('Event 5 of 5')).toBeVisible();
});
