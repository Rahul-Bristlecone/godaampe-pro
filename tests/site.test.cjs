const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const pages = ['/', '/about/', '/downloads/', '/support/', '/privacy/'];
const origin = 'https://' + read('CNAME').trim();
const downloads = read('downloads/index.html');

test('Crawlers can discover every public page and skip the legacy redirect', () => {
  const robots = read('robots.txt').replace(/\r/g, '');
  assert.match(robots, /^User-agent: \*\nAllow: \/$/m);
  assert.doesNotMatch(robots, /^Disallow:\s*\//im);
  assert.ok(robots.split('\n').includes('Sitemap: ' + origin + '/sitemap.xml'));
  const urls = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  assert.deepEqual(urls.sort(), pages.map(page => origin + page).sort());
  const legacy = read('privacy-policy/index.html');
  assert.match(legacy, /http-equiv="refresh" content="0; url=\/privacy\/"/);
  assert.ok(legacy.includes('rel="canonical" href="' + origin + '/privacy/"'));
});

test('Home identifies the website and the company using visible brand details', () => {
  const home = read('index.html');
  const json = home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(json);
  const data = JSON.parse(json[1]);
  assert.equal(data['@context'], 'https://schema.org');
  const site = data['@graph'].find(item => item['@type'] === 'WebSite');
  const company = data['@graph'].find(item => item['@type'] === 'Organization');
  assert.equal(site.name, 'GodaamPe');
  assert.equal(site.url, origin + '/');
  assert.equal(site.publisher['@id'], company['@id']);
  assert.equal(company.url, site.url);
  assert.equal(company.name, site.name);
  assert.ok(fs.existsSync(path.join(root, new URL(company.logo).pathname)));
  const body = home.split('<body>')[1];
  for (const detail of [company.legalName, company.email, ...company.sameAs]) {
    assert.ok(body.includes(detail), detail);
  }
});

test('Home introduces business growth and trade partners before product details', () => {
  const home = read('index.html');
  const intro = home.match(/<section class="home-intro"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(intro);
  const lead = intro.split('<h2')[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(intro, /<p class="eyebrow">For MSMEs and Enterprises<\/p>/);
  for (const term of ['warehouses', '3PLs', 'distributors',
    'suppliers', 'trade partners', 'list products', 'track order status', 'manage inventory',
    'view statements', 'track payments', 'access', 'issue invoices', 'automate', 'transparent',
    'grow your network', 'expand your business', 'new markets']) {
    assert.ok(lead.toLowerCase().includes(term.toLowerCase()), term);
  }
  assert.match(intro, /href="\/downloads\/"/);
  assert.match(intro, /href="\/about\/#portals"/);
  assert.match(home, /<title>[^<]*MSMEs and Enterprises/i);
});

test('The fixed trade heading precedes 15 distinct business benefits', () => {
  const home = read('index.html');
  const panel = home.match(/<div class="trade-checks">([\s\S]*?)<\/ol>/)[1];
  assert.match(panel, /<h2 class="card-title" id="checks-title">How GodaamPe facilitates trade partnerships<\/h2>\s*<ol [^>]*aria-labelledby="checks-title"/);
  const cards = [...panel.matchAll(/<li style="--slot: (\d+)">([\s\S]*?)<\/li>/g)];
  assert.equal(cards.length, 15);
  const headings = new Set();
  cards.forEach(([, slot, card], index) => {
    assert.equal(Number(slot), index + 1);
    const heading = card.match(/<h3 class="card-heading">([^<]+)<\/h3>/)?.[1];
    assert.ok(heading);
    headings.add(heading);
    assert.match(card, /<p class="secondary">[^<]+<\/p>/);
  });
  assert.equal(headings.size, cards.length);
  assert.equal(home.match(/aria-controls="trade-examples"/g)?.length, 2);
});

test('The first three cards cover partnerships, shared catalogues and order processing', () => {
  const list = read('index.html').match(/<ol class="check-list"[^>]*>([\s\S]*?)<\/ol>/)[1];
  const answers = [...list.matchAll(/<p class="secondary">([^<]+)<\/p>/g)].map(match => match[1]);
  assert.match(answers[0], /supplier.*one-time code.*retailer.*enters.*trade partners/i);
  assert.match(answers[1], /catalogue.*every connected retailer.*prices/i);
  assert.match(answers[2], /retailers order.*catalogue.*suppliers.*invoice.*packing/i);
});

test('Each MSME scenario groups one heading and three cards in rotation order', () => {
  const stories = [...read('index.html').matchAll(/<section class="scenario" aria-labelledby="([^"]+)" style="--story: (\d+)">([\s\S]*?)<\/section>/g)];
  assert.deepEqual(stories.map(match => match[1]), ['supply-chain', 'food-distribution', 'textile-pricing', 'gift-packs']);
  stories.forEach(([, id, order, content], i) => {
    assert.equal(Number(order), i);
    assert.ok(content.includes('id="' + id + '"'));
    assert.equal(content.match(/<article class="card">/g)?.length, 3);
  });
});

test('The MSME example reconciles the order, shortfall, payment and balance', () => {
  const section = read('index.html').match(/<section class="scenario" aria-labelledby="supply-chain"[^>]*>([\s\S]*?)<\/section>/)[1];
  const cards = [...section.matchAll(/<article class="card">([\s\S]*?)<\/article>/g)].map(match => match[1]);
  assert.equal(cards.length, 3);
  assert.match(cards[0], /one-time code.*catalogue.*100 sets/);
  assert.match(cards[1], /four damaged sets.*96 sets.*shortfall/);
  const amount = (text, pattern) => Number(text.match(pattern)[1].replaceAll(',', ''));
  const invoice = amount(cards[1], /for ₹([\d,]+)/);
  const payment = amount(cards[2], /pays ₹([\d,]+)/);
  const balance = amount(cards[2], /₹([\d,]+) outstanding/);
  assert.equal(invoice - payment, balance);
  assert.equal(amount(cards[2], /₹([\d,]+) balance/), balance);
});

test('Each sitemap page has distinct metadata and its own indexable URL', () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const route of pages) {
    const html = read(route + 'index.html');
    assert.doesNotMatch(html, /noindex|http-equiv="refresh"|name="keywords"/i);
    assert.equal(html.match(/<h1\b/g)?.length, 1);
    assert.equal(html.match(/rel="canonical"/g)?.length, 1);
    assert.ok(html.includes('rel="canonical" href="' + origin + route + '"'));
    assert.ok(html.includes('property="og:url" content="' + origin + route + '"'));
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    const description = html.match(/name="description" content="([^"]+)"/)?.[1];
    assert.match(title, /GodaamPe/);
    assert.ok(description);
    titles.add(title);
    descriptions.add(description);
  }
  assert.equal(titles.size, pages.length);
  assert.equal(descriptions.size, pages.length);
});

test('Store buttons point to the Windows listing and a safe Android destination', () => {
  assert.match(downloads, /href="https:\/\/apps\.microsoft\.com\/detail\/9n1v76mk1cr8"/i);
  const android = downloads.match(/<section [^>]*aria-labelledby="android-app">([\s\S]*?)<\/section>/)?.[1];
  assert.match(android, /Google Play/);
  assert.doesNotMatch(android, /Sales Hub/);
  const href = android.match(/<a [^>]*href="([^"]+)"/)?.[1];
  if (href === '#google-play') {
    assert.match(android, /Coming soon/);
    assert.match(downloads, /id="google-play"/);
    assert.match(read('assets/site.css'), /#google-play:not\(:target\)\s*\{\s*display: none/);
  } else {
    assert.match(href, /^https:\/\/play\.google\.com\/store\/apps\/details\?id=[\w.]+/);
  }
});

test('The web preview opens an existing popover', () => {
  assert.match(downloads, /popovertarget="web-app-soon"/);
  assert.match(downloads, /id="web-app-soon" popover/);
});

for (const page of pages) {
  test(page + ' has working local links, assets and unique anchors', () => {
    const html = read(page + 'index.html');
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(ids.length, new Set(ids).size);
    assert.match(html, /href="\/downloads\/"/);
    assert.match(html, /class="pill" href="\/"/);
    assert.doesNotMatch(html, /<script\b(?! type="application\/ld\+json">)|Windows and web apps|\w\?s\b/i);
    for (const [, url] of html.matchAll(/(?:href|src)="([/#][^"]*)"/g)) {
      const [route, fragment] = url.split('#');
      const file = route.endsWith('/') ? route + 'index.html' : route;
      if (file) assert.ok(fs.existsSync(path.join(root, file)), url);
      if (fragment) assert.ok((file ? read(file) : html).includes('id="' + fragment + '"'), url);
    }
  });
}
