// Consent regression for the optional website analytics client (ohm-analytics.js).
// Runs the real file against a small stand-in for the browser: no network, no browser, nothing reaches Google.
//   node tests/consent.test.mjs <path/to/ohm-analytics.js> <canonical home URL>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const [file, HOME] = process.argv.slice(2);
assert.ok(file && HOME, 'usage: consent.test.mjs <ohm-analytics.js> <canonical home URL>');
const source = fs.readFileSync(file, 'utf8');
const ID = 'G-4R1SRFNZGB';
const KEY = 'ohm-analytics-choice';
const DAY = 864e5;

function visit({ url = HOME, stored = null, gpc = false, dnt = null, referrer = '', cookies = [] } = {}) {
  const at = new URL(url);
  const attrs = { 'data-ga-id': ID, 'data-page': HOME, 'data-group': 'Test', 'data-role': 'product_site', 'data-choice-days': '180' };
  const state = { requests: [], cookieWrites: [], store: new Map(), jar: cookies.slice(), listeners: {} };
  if (stored) state.store.set(KEY, JSON.stringify(stored));
  const document = {
    currentScript: { getAttribute: (name) => attrs[name] ?? null },
    referrer,
    title: 'Home',
    readyState: 'complete',
    head: { appendChild: (node) => state.requests.push(node.src) },
    createElement: () => ({}),
    querySelectorAll: () => [],
    addEventListener: (type, handler) => { state.listeners[type] = handler; },
    get cookie() { return state.jar.join('; '); },
    set cookie(value) {
      state.cookieWrites.push(value);
      const name = value.split('=')[0];
      if (/Max-Age=0/.test(value)) state.jar = state.jar.filter((entry) => entry.split('=')[0] !== name);
    },
  };
  const context = {
    document,
    URL,
    location: { protocol: at.protocol, hostname: at.hostname, pathname: at.pathname, search: at.search, hash: at.hash },
    navigator: { globalPrivacyControl: gpc, doNotTrack: dnt },
    localStorage: { getItem: (key) => state.store.get(key) ?? null, setItem: (key, value) => state.store.set(key, value) },
  };
  context.window = context;
  vm.runInContext(source, vm.createContext(context));
  return {
    ...state,
    get jar() { return state.jar; },
    window: context,
    click: (kind) => state.listeners.click?.({ target: { closest: (selector) => (selector === 'button[data-ohm-consent]' ? { getAttribute: () => kind } : null) } }),
    // Through JSON, so the values compare as plain objects of this realm.
    sent: () => JSON.parse(JSON.stringify((context.dataLayer || []).map((entry) => Array.from(entry)))),
    choice: () => JSON.parse(state.store.get(KEY) || 'null')?.choice ?? null,
  };
}
const untouched = (page, label) => {
  assert.deepEqual(page.requests, [], `${label}: no request to Google`);
  assert.equal(page.window.dataLayer, undefined, `${label}: nothing queued for Google`);
};

// 1. First visit: nothing is requested, queued or stored before a choice.
let page = visit({ cookies: ['theme=dark'] });
untouched(page, 'first visit');
assert.deepEqual(page.cookieWrites, []);
assert.equal(page.store.size, 0);

// 2. "Allow": the tag loads once, with advertising denied, signals off, host-only cookies and one hand-sent page view.
page = visit({ url: HOME + '?email=someone%40example.com&utm_source=x#private', referrer: 'https://mail.example.com/inbox/thread-123?q=private#frag' });
page.click('allow');
assert.deepEqual(page.requests, [`https://www.googletagmanager.com/gtag/js?id=${ID}`]);
assert.equal(page.choice(), 'granted');
let sent = page.sent();
assert.deepEqual(sent[0], ['consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' }]);
assert.deepEqual(sent[1], ['consent', 'update', { analytics_storage: 'granted' }]);
const settings = sent.find((entry) => entry[0] === 'set')[1];
assert.equal(settings.send_page_view, false);
assert.equal(settings.allow_google_signals, false);
assert.equal(settings.allow_ad_personalization_signals, false);
assert.equal(settings.cookie_domain, 'none');
assert.equal(settings.cookie_prefix, 'ohm');
assert.equal(settings.cookie_expires, 180 * 86400);
assert.equal(settings.cookie_update, false);
assert.deepEqual(sent.find((entry) => entry[0] === 'config').slice(1), [ID, settings]);
const views = sent.filter((entry) => entry[0] === 'event');
assert.equal(views.length, 1);
assert.equal(views[0][1], 'page_view');
assert.equal(views[0][2].page_location, HOME);
assert.equal(views[0][2].page_referrer, 'https://mail.example.com/');
assert.equal(views[0][2].send_to, ID);
// No query string, fragment or referrer path anywhere in what is handed to Google.
assert.doesNotMatch(JSON.stringify(sent), /someone|utm_source|private|inbox|thread-123/);
page.click('allow');
assert.equal(page.requests.length, 1, 'the tag is loaded once');
assert.equal(page.sent().filter((entry) => entry[0] === 'event').length, 1, 'one page view per page load');

// 3. Withdrawal: collection is disabled, consent goes back to denied and only the ohm_ga cookies are deleted, host-only.
page = visit({ stored: { choice: 'granted', at: Date.now() }, cookies: ['ohm_ga=GA1.1.1.1', 'ohm_ga_4R1SRFNZGB=GS1.1.1', 'theme=dark'] });
assert.equal(page.requests.length, 1, 'a remembered "allow" is honoured');
page.click('deny');
assert.equal(page.window[`ga-disable-${ID}`], true);
assert.deepEqual(page.sent().at(-1), ['consent', 'update', { analytics_storage: 'denied' }]);
assert.equal(page.choice(), 'denied');
assert.deepEqual(page.jar, ['theme=dark']);
assert.ok(page.cookieWrites.length === 2 && page.cookieWrites.every((write) => !/domain=/i.test(write)));
page = visit({ stored: { choice: 'denied', at: Date.now() } });
untouched(page, 'remembered "off"');

// 4. Global Privacy Control or Do Not Track wins, even over a remembered or a fresh "allow".
for (const signal of [{ gpc: true }, { dnt: '1' }]) {
  page = visit({ ...signal, stored: { choice: 'granted', at: Date.now() }, cookies: ['ohm_ga=GA1.1.1.1'] });
  untouched(page, 'privacy signal');
  assert.deepEqual(page.jar, [], 'cookies from an earlier visit are deleted');
  page.click('allow');
  untouched(page, 'privacy signal after "allow"');
}

// 5. A choice older than 180 days is forgotten.
page = visit({ stored: { choice: 'granted', at: Date.now() - 181 * DAY } });
untouched(page, 'expired choice');

// 6. Only the canonical home page is measured: never another page, another host or plain http.
const home = new URL(HOME);
for (const url of [home.origin + home.pathname + 'support/', home.origin + home.pathname + 'privacy/', 'https://preview.example.dev' + home.pathname, 'http://' + home.host + home.pathname]) {
  page = visit({ url, stored: { choice: 'granted', at: Date.now() } });
  untouched(page, url);
  page.click('allow');
  untouched(page, url + ' after "allow"');
}

console.log('consent checks passed:', file);

page = visit(); page.click('allow');
assert.equal(page.sent().find(e => e[0] === 'set')[1].page_referrer, '', 'an absent referrer is explicitly empty');
