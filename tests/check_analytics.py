"""Checks the site's optional analytics and its privacy wording:

    python3 tests/check_analytics.py

Standard library only; reads the files in this folder and makes no network request. The behaviour of the
client itself (nothing before "許可する", privacy signals, withdrawal) is in tests/consent.test.mjs.
This folder is not part of the published site.
"""
import hashlib
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ORIGIN = 'https://kurashimainte.ohm.software'
GA_ID = 'G-4R1SRFNZGB'
# The reviewed Ohm Software client, with reviewed referrer and cookie lifetime safeguards (../_analytics/shared, 24 November 2026).
PINNED = {'ohm-analytics.js': '66fcba6f4e', 'ohm-measure.css': '758761f1f2'}
failures = []


def check(ok, message):
    if not ok:
        failures.append(message)


class Page(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.tags, self.text, self._skip = [], [], 0
        self.feed(text)
        self.text = ' '.join(''.join(self.text).split())

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))
        self._skip += tag in ('script', 'style')

    def handle_endtag(self, tag):
        self._skip -= tag in ('script', 'style')

    def handle_data(self, data):
        if not self._skip:
            self.text.append(data)

    def find(self, tag, **attrs):
        return [a for t, a in self.tags if t == tag and all(a.get(k.replace('_', '-')) == v for k, v in attrs.items())]


for name, digest in PINNED.items():
    actual = hashlib.sha256((ROOT / name).read_bytes()).hexdigest()
    check(actual.startswith(digest), f'{name} is not the reviewed client ({actual[:10]})')

# The client: the Google tag may only be requested from start(), which needs "許可する".
client = (ROOT / 'ohm-analytics.js').read_text()
start = client[client.index('var start = function'):client.index('var stop = function')]
check(client.count('googletagmanager.com') == 1 and 'googletagmanager.com' in start, 'the Google tag is requested outside start()')
for needle in ("ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied'",
               'send_page_view: false', 'allow_google_signals: false', 'allow_ad_personalization_signals: false',
               "cookie_domain: 'none'", "cookie_prefix: 'ohm'", 'navigator.globalPrivacyControl === true',
               "navigator.doNotTrack === '1'", 'PAGE = page.origin + page.pathname', "REFERRER = from.origin + '/'"):
    check(needle in client, f'client no longer contains: {needle}')

# Every page of the site: the three top-level pages and the guides under guide/.
pages = {str(path.relative_to(ROOT)): path.read_text() for path in sorted(ROOT.rglob('*.html')) if '.wrangler' not in path.parts}
check({'index.html', 'privacy.html', '404.html'} <= set(pages), 'a top-level page is missing')
for name, raw in pages.items():
    page = Page(raw)
    # As shipped, a page asks no other host for a script, image, style or frame, and has no inline Google tag.
    check(not re.search(r'googletagmanager|google-analytics|gtag\(|dataLayer', raw), f'{name}: inline Google tag')
    for tag, attrs in page.tags:
        if tag in ('script', 'img', 'iframe', 'source'):
            source = attrs.get('src') or attrs.get('srcset') or ''
        elif tag == 'link' and attrs.get('rel') in ('stylesheet', 'preload', 'preconnect', 'dns-prefetch'):
            source = attrs.get('href') or ''
        else:
            continue
        check(not re.match(r'(https?:)?//', source), f'{name}: loads {source} from another host')
    if name != 'index.html':
        check('ohm-analytics' not in raw and 'data-ga-id' not in raw and 'data-ohm-consent' not in raw and 'ohm-measure' not in raw,
              f'{name}: analytics outside the home page')

home = Page(pages['index.html'])
tags = [a for a in home.find('script') if 'data-ga-id' in a or 'ohm-analytics' in a.get('src', '')]
check(len(tags) == 1, 'index.html: expected exactly one analytics tag')
if tags:
    tag = tags[0]
    check(tag.get('data-ga-id') == GA_ID and tag.get('data-page') == ORIGIN + '/' and tag.get('data-group') == 'Kurashi Mente'
          and tag.get('data-role') == 'product_site' and tag.get('data-choice-days') == '180' and 'defer' in tag
          and tag.get('src') == '/ohm-analytics.js?v=' + PINNED['ohm-analytics.js'], 'index.html: tag attributes')
check(home.find('link', rel='canonical')[0]['href'] == ORIGIN + '/' and tags and tags[0].get('data-page') == home.find('link', rel='canonical')[0]['href'],
      'index.html: the measured address must be the canonical one')
check(home.find('link', rel='stylesheet', href='/ohm-measure.css?v=' + PINNED['ohm-measure.css']) != [], 'index.html: control stylesheet')
blocks = home.find('details', **{'class': 'ohm-measure'})
check(len(blocks) == 1 and blocks[0].get('lang') == 'ja' and 'open' not in blocks[0], 'index.html: one closed control in the footer')
status = home.find('p', data_ohm_consent='status')
check(len(status) == 1 and status[0].get('data-off') == 'アクセス解析はオフです。' and status[0].get('data-on') and status[0].get('data-signal'),
      'index.html: status texts')
controls = home.find('p', data_ohm_consent='controls')
check(len(controls) == 1 and 'hidden' in controls[0], 'index.html: buttons must stay hidden until the script runs')
check(len(home.find('button', data_ohm_consent='allow')) == 1 and len(home.find('button', data_ohm_consent='deny')) == 1, 'index.html: allow and turn-off buttons')
footer = pages['index.html'][pages['index.html'].index('<footer'):]
for needle in ('このサイトのアクセス解析（任意）', 'kurashimainte.ohm.software', '初期設定はオフです', 'Google LLC', 'ohm_ga', '180日',
               'Global Privacy Control', 'Do Not Track', '広告向けの機能と Google シグナルは無効', 'partner-sites?hl=ja', '>許可する<', '>オフにする<'):
    check(needle in footer, f'index.html: footer control lacks "{needle}"')

privacy = pages['privacy.html']
legal = privacy[privacy.index('<!--legal-->'):privacy.index('<!--/legal-->')]
# The app's policy is unchanged: it still says the app has no analytics, and never mentions Google.
check(hashlib.sha256(legal.encode()).hexdigest().startswith('55566d2883fc9c3d'), 'privacy.html: the app policy between the legal markers changed')
check('Google' not in legal and '広告、アクセス解析、ユーザー追跡、会員登録はありません' in legal, 'privacy.html: app policy wording')
section = Page(privacy[privacy.index('<section id="website-analytics">'):privacy.index('サポートページへ戻る')]).text
for needle in ('このウェブサイトのアクセス解析（任意）', 'アプリ「くらしメンテ」についてのもので、変更はありません', 'トップページに限り', 'Google LLC',
               '初期設定はオフ', '「許可する」', 'Global Privacy Control', 'Do Not Track', 'ohm_ga', '180日', 'Ohm Software',
               '広告向けの機能と Google シグナルは無効', 'いつでもオフにできます', 'Cookie を削除'):
    check(needle in section, f'privacy.html: website analytics section lacks "{needle}"')
check('partner-sites?hl=ja' in privacy, 'privacy.html: Google policy link')
check(Page(privacy).find('link', rel='canonical')[0]['href'] == ORIGIN + '/privacy', 'privacy.html: canonical changed')

sitemap = (ROOT / 'sitemap.xml').read_text()
listed = re.findall(r'<loc>([^<]+)</loc><lastmod>\d{4}-\d\d-\d\d</lastmod>', sitemap)
# The sitemap lists the home page, the privacy policy and every guide page, and nothing else.
guides = sorted(ORIGIN + '/' + name[:-len('index.html')] for name in pages if name.startswith('guide/'))
check(listed[0] == ORIGIN + '/' and listed[-1] == ORIGIN + '/privacy' and sorted(listed[1:-1]) == guides and len(listed) == sitemap.count('<url>'),
      'sitemap.xml: URLs do not match the pages')
for name, raw in pages.items():
    if name.startswith('guide/'):
        check(f'<link rel="canonical" href="{ORIGIN}/{name[:-len("index.html")]}">' in raw, f'{name}: canonical')
check((ROOT / 'robots.txt').read_text() == f'User-agent: *\nAllow: /\n\nSitemap: {ORIGIN}/sitemap.xml\n', 'robots.txt changed')

if failures:
    print('\n'.join(failures))
    sys.exit(f'{len(failures)} check(s) failed')
print(f'analytics checks passed: {len(pages)} pages')
