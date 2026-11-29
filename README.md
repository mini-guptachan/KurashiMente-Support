# KurashiMente-Support
くらしメンテのサイト（https://kurashimainte.ohm.software/）。製品の紹介・記録の見本・頻度の目安・よくある質問・サポートと、プライバシーポリシー。

- 置いてあるファイルをそのまま出す（Cloudflare Pages `kurashimente-support`、Direct Upload。`.git`・`README.md`・`tests/` は上げない）。
- `/`（index.html）と `/privacy`（privacy.html）はApp Storeに登録したURLなので変えない。
- よくある質問を直すときは、index.html の本文と、`<head>` の構造化データ（FAQPage）の両方を同じ文にする。
- style.css・demo.js を変えたら、HTMLの `?v=` も変える。
- アプリにアクセス解析はない。ウェブサイトは、トップページ（index.html）だけに任意（初期設定オフ）のGoogle アナリティクスがある（2026-11-29、Ohm Software のポートフォリオ用 G-4R1SRFNZGB、content_group「Kurashi Mente」）。
  - `ohm-analytics.js`・`ohm-measure.css` は `../_analytics/shared/` の写し。このサイトでは参照元の空値とCookie有効期限の固定を検証済み。変えたら index.html の `?v=` も変える。フッターの `<details class="ohm-measure">` は `../_analytics/tool/render.py` の出力。
  - 「許可する」を押すまでGoogleへは何も送らない。GPC／Do Not Track のときは常にオフ。privacy.html と 404.html にはタグを入れない。
  - 文言を変えるときは、index.html のフッターと privacy.html の「このウェブサイトのアクセス解析（任意）」をそろえる。privacy.html の `<!--legal-->` の中（アプリのポリシー）は変えない。
  - 確認：`python3 tests/check_analytics.py` と `node tests/consent.test.mjs ohm-analytics.js https://kurashimainte.ohm.software/`。`tests/` は上げない。
- 「頻度の目安」の出典は2026-11-24に確認したもの。直すときは出典のページを見直す。
