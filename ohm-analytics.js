/* Ohm Software: optional website analytics (Google Analytics 4), off until the visitor allows it.
   One file, no dependencies. The studio site (ohm.software) and a product site that supports opt-in landing views
   (see the README, "Website analytics") load their own copy of it:

     <script src="/assets/ohm-analytics.js" defer data-ga-id="G-…" data-page="https://host/canonical/path/"
             data-group="Seeno" data-role="product_site"></script>

   Rules this file keeps:
   - Nothing is stored and nothing is requested from Google before the visitor chooses "allow".
   - Global Privacy Control or Do Not Track keeps analytics off, even over an earlier "allow".
   - One page_view per page load, sent by hand (send_page_view is off), with the page's canonical address
     (data-page: no query string, no fragment) and only the origin of the referrer.
   - Custom events are only the ones written into the markup (data-ohm-event on a link). No link addresses are sent.
   - Google Analytics may also generate its standard session and engagement events after consent.
   - Every event names its destination (send_to) and its product group (content_group).
   - Advertising storage, ad user data, ad personalisation and Google signals stay off.
   - Cookies are host-only (no Domain attribute) and prefixed "ohm", so they are never shared with another
     *.ohm.software site and never reuse a product site's own _ga cookie. */
(function () {
  'use strict';
  var script = document.currentScript;
  if (!script) return;
  var ID = script.getAttribute('data-ga-id') || '';
  var PAGE = script.getAttribute('data-page') || '';
  var GROUP = script.getAttribute('data-group') || '';
  var ROLE = script.getAttribute('data-role') || '';
  var DAYS = parseInt(script.getAttribute('data-choice-days'), 10) || 180;
  var KEY = 'ohm-analytics-choice';
  var EVENTS = { product_open: true, app_store_click: true };
  if (!/^G-[A-Z0-9]{6,14}$/.test(ID) || !GROUP || !/^(publisher|product_site)$/.test(ROLE)) return;

  // Only the page this tag was written for is measured: the address must be the canonical one (a preview on
  // another host, or an unknown path that shows the 404 page, never sends anything and never asks).
  var page;
  try { page = new URL(PAGE); } catch (error) { return; }
  var trim = function (path) { return path.replace(/(index\.html|\/)$/, '') || '/'; };
  if (page.protocol !== 'https:' || location.protocol !== 'https:' || location.hostname !== page.hostname || trim(location.pathname) !== trim(page.pathname)) return;
  PAGE = page.origin + page.pathname;

  // The referrer is reduced to its origin ("https://www.example.com/"): no path, no query, no fragment.
  var REFERRER = '';
  try {
    var from = new URL(document.referrer);
    if (/^https?:$/.test(from.protocol)) REFERRER = from.origin + '/';
  } catch (error) { /* no referrer */ }

  var signal = function () {
    return navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.msDoNotTrack === '1';
  };

  var readChoice = function () {
    try {
      var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!saved || (saved.choice !== 'granted' && saved.choice !== 'denied')) return null;
      if (typeof saved.at !== 'number' || Date.now() - saved.at > DAYS * 864e5 || saved.at > Date.now() + 864e5) return null;
      return saved.choice;
    } catch (error) { return null; }
  };
  var saveChoice = function (choice) {
    try { localStorage.setItem(KEY, JSON.stringify({ choice: choice, at: Date.now() })); return true; } catch (error) { return false; }
  };

  var clearCookies = function () {
    document.cookie.split(';').forEach(function (part) {
      var name = part.split('=')[0].trim();
      if (name.indexOf('ohm_ga') === 0) document.cookie = name + '=; Max-Age=0; Path=/; SameSite=Lax; Secure';
    });
  };

  var started = false, active = false, viewed = false;
  var gtag = function () { window.dataLayer.push(arguments); };

  var start = function () {
    window['ga-disable-' + ID] = false;
    active = true;
    if (!started) {
      started = true;
      window.dataLayer = window.dataLayer || [];
      gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });
      gtag('consent', 'update', { analytics_storage: 'granted' });
      // The settings go in `set` first, so they hold for everything sent from this page. A Google tag can be told
      // (Admin › Data streams › Configure tag settings) to ignore the parameters of an on-page `config`; with the
      // portfolio property's tag, a `config` alone left the automatic page view, the raw address and referrer, and
      // `_ga` cookies on .ohm.software in place. `set` is honoured either way; tests/live.check.mjs proves it on the
      // real tag. `config` repeats the same values for a tag that does read them.
      var settings = {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        cookie_domain: 'none',
        cookie_prefix: 'ohm',
        cookie_expires: DAYS * 86400,
        cookie_update: false,
        cookie_flags: 'SameSite=Lax;Secure',
        page_location: PAGE,
        page_title: document.title
      };
      settings.page_referrer = REFERRER;
      gtag('set', settings);
      gtag('js', new Date());
      gtag('config', ID, settings);
      var tag = document.createElement('script');
      tag.async = true;
      tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ID);
      document.head.appendChild(tag);
    } else {
      gtag('consent', 'update', { analytics_storage: 'granted' });
    }
    if (!viewed) {
      viewed = true;
      var view = { send_to: ID, page_location: PAGE, page_title: document.title, content_group: GROUP, site_role: ROLE };
      view.page_referrer = REFERRER;
      gtag('event', 'page_view', view);
    }
  };

  var stop = function () {
    window['ga-disable-' + ID] = true;
    active = false;
    if (started) gtag('consent', 'update', { analytics_storage: 'denied' });
    clearCookies();
  };

  // The hand-written events: a link carries data-ohm-event, data-ohm-group (the product label), data-ohm-product
  // and data-ohm-link. Nothing else on the page is observed.
  var onLink = function (event) {
    if (!active || (event.type === 'auxclick' && event.button !== 1)) return;
    var link = event.target && event.target.closest ? event.target.closest('a[data-ohm-event]') : null;
    if (!link) return;
    var name = link.getAttribute('data-ohm-event'), group = link.getAttribute('data-ohm-group');
    if (!EVENTS[name] || !group) return;
    gtag('event', name, {
      send_to: ID,
      page_location: PAGE,
      content_group: group,
      product_id: link.getAttribute('data-ohm-product') || '',
      link_placement: link.getAttribute('data-ohm-link') || '',
      site_role: ROLE
    });
  };

  // The choice: a banner on the first visit, and the same two buttons in the privacy section afterwards.
  var all = function (selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); };
  var render = function (state, announce) {
    all('[data-ohm-consent="status"]').forEach(function (node) {
      var text = node.getAttribute('data-' + state) || '';
      if (announce || node.textContent !== text) node.textContent = text;
    });
    all('[data-ohm-consent="controls"]').forEach(function (node) { node.hidden = state === 'signal'; });
    all('[data-ohm-consent="controls"] [data-ohm-consent="allow"]').forEach(function (node) { node.setAttribute('aria-pressed', String(state === 'on')); });
    all('[data-ohm-consent="controls"] [data-ohm-consent="deny"]').forEach(function (node) { node.setAttribute('aria-pressed', String(state === 'off' && readChoice() === 'denied')); });
  };
  var banner = function (show) {
    all('[data-ohm-consent="banner"]').forEach(function (node) { node.hidden = !show; });
  };

  var choose = function (choice) {
    if (signal()) { stop(); banner(false); render('signal', true); return; }
    saveChoice(choice);
    if (choice === 'granted') start(); else stop();
    banner(false);
    render(choice === 'granted' ? 'on' : 'off', true);
  };

  var init = function () {
    document.addEventListener('click', function (event) {
      var button = event.target && event.target.closest ? event.target.closest('button[data-ohm-consent]') : null;
      if (button) {
        var kind = button.getAttribute('data-ohm-consent');
        if (kind === 'allow') choose('granted');
        if (kind === 'deny') choose('denied');
        return;
      }
      onLink(event);
    });
    document.addEventListener('auxclick', onLink);

    if (signal()) {
      // A browser-level refusal wins over a stored "allow": nothing loads, and cookies from an earlier visit go.
      clearCookies();
      render('signal', false);
      return;
    }
    var choice = readChoice();
    if (choice === 'granted') { start(); render('on', false); return; }
    render('off', false);
    if (choice !== 'denied') banner(true);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
