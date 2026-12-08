const {test, expect} = require('@playwright/test');

async function mount(page, id, changes = {}) {
  await page.goto('/data/catalog.json');
  await page.evaluate(async ({id,changes}) => {
    const {mountEvidence} = await import('/evidence.js');
    const fixture = await (await fetch('/data/' + id + '.json')).json();
    const container = document.createElement('main');
    document.body.replaceChildren(container);
    mountEvidence(container,{...fixture,...changes});
  },{id,changes});
}

test('FPS distinguishes exact articles, related sources, grounding and thesis',async ({page}) => {
  await mount(page,'FPS');
  const group = name => page.locator('.claim-group').filter({has:page.locator('summary',{hasText:name})});
  const news = group('News sentiment');
  await news.locator('summary').click();
  await expect(news.getByText('Exact headline match')).toBeVisible();
  await expect(news.getByText('Finnhub fallback')).toBeVisible();
  await expect(news.getByRole('link')).toHaveAttribute('href',/^https:\/\/finnhub.io\/api\/news\?id=4dd/);
  await news.getByRole('combobox').selectOption('1');
  await expect(news.getByRole('link')).toHaveCount(5);
  await expect(news.getByText(/No unique headline match/)).toBeVisible();

  const metrics = group('Numeric metrics');
  await metrics.locator('summary').click();
  await expect(metrics.locator('blockquote')).toHaveText('Market Cap: $7,234,575,360');
  await expect(metrics.getByText(/evaluator checked this number/)).toBeVisible();
  const call = group('Investment call');
  await call.locator('summary').click();
  await expect(call.getByText('Senior Portfolio Manager')).toBeVisible();
  await expect(call.locator('blockquote')).toContainText('94.3%');
  await expect(call.getByText('Consistent with the evaluated fundamental signals.')).toBeVisible();
});

test('live report compares metric, unit and ticker and preserves missing evaluations',async ({page}) => {
  await mount(page,'FPS',{tickers:['AAA','BBB'],output:null,findings:[],report:
    '## AAA: Alpha\n- Net Margin: 42%\nRecent News Sentiment:\n1. Market update\nCall: BUY\n## BBB: Beta\n- Net Margin: 42%',
    events:[
      {type:'tool_call',agent_role:'Analyst',tool_input:{ticker:'AAA',query_type:'fundamental'},result:'Net Margin: 42\nOther: 42%'},
      {type:'tool_call',tool_input:{ticker:'BBB',query_type:'fundamental'},result:'Net Margin: 42%'},
      {type:'tool_call',tool_input:{ticker:'BBB',query_type:'news'},result:'1. Market update\n Publisher: News\n Date: Today\n Sentiment: Neutral\n Link: https://example.org/'},
      {type:'tool_call',tool_input:{ticker:'AAA',query_type:'news'},result:'1. Market update\n Publisher: News\n Date: Today\n Sentiment: Neutral\n Link: javascript:void(0)'}
    ]});
  const aaa = page.locator('.claim-ticker').first();
  await aaa.getByText('Numeric metrics').click();
  await expect(aaa.getByText('The report and recorded tool values differ.')).toBeVisible();
  await expect(aaa.getByText('No number-level evaluation was recorded.')).toBeVisible();
  await aaa.getByText('News sentiment',{exact:true}).click();
  await expect(aaa.getByText('No linked articles were recorded for this ticker.')).toBeVisible();
  await expect(aaa.getByRole('link')).toHaveCount(0);
  await aaa.getByText('Investment call · BUY').click();
  await expect(aaa.getByText(/No portfolio manager synthesis/)).toBeVisible();
  const bbb = page.locator('.claim-ticker').last();
  await bbb.getByText('Numeric metrics').click();
  await expect(bbb.getByText('Matches the recorded tool value.')).toBeVisible();
});
