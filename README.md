# KurashiMente-Support
くらしメンテのサイト（https://kurashimainte.ohm.software/）。製品の紹介・記録の見本・頻度の目安・よくある質問・サポートと、プライバシーポリシー。

- 置いてあるファイルをそのまま出す（Cloudflare Pages `kurashimente-support`、Direct Upload。`.git`・`README.md`・`tests/` は上げない）。
- `guide/` はガイド（2026-12-11）。一覧 `/guide/` と、頻度の目安一覧・エアコンフィルター・火災警報器・洗濯槽・月別カレンダー・大掃除・退去前の7ページ。
  - 数字と時期は、各ページの「出典」に並べたメーカー・公的機関のページにあるものだけを書く（2026-12-11に確認）。直すときは出典のページを見直し、「出典のページは…に確認しました」と「最終更新」、構造化データの `dateModified`、sitemap.xml の `lastmod` をそろえる。
  - 表は、狭い画面では1行ずつ積んで見せる（style.css の最後）。そのため、表のセルには `data-label`（列の見出し）と `role` を付けてある。
  - アプリの機能は、トップページとApp Storeの説明にあることだけを書く。
  - ページを足したら、一覧（guide/index.html の本文と構造化データ）、各ページの「ほかのガイド」、sitemap.xml、llms.txt、llms-full.txt にも足す。
  - 最初の書き出しに使ったスクリプトは `../_tools/ohm-seo/kurashi_guides.py`（リポジトリの外）。書き出したHTMLが正で、直接直してよい。
- `67515833fd1196d71f688ff274230532.txt` は IndexNow の鍵（Bing などへ更新を知らせるためのもの）。消さない。
- `/`（index.html）と `/privacy`（privacy.html）はApp Storeに登録したURLなので変えない。
- よくある質問を直すときは、index.html の本文と、`<head>` の構造化データ（FAQPage）の両方を同じ文にする。
- style.css・demo.js を変えたら、HTMLの `?v=` も変える。
- アプリにアクセス解析はない。ウェブサイトは、トップページ（index.html）だけに任意（初期設定オフ）のGoogle アナリティクスがある（2026-11-29、Ohm Software のポートフォリオ用 G-4R1SRFNZGB、content_group「Kurashi Mente」）。
  - `ohm-analytics.js`・`ohm-measure.css` は `../_analytics/shared/` の写し。このサイトでは参照元の空値とCookie有効期限の固定を検証済み。変えたら index.html の `?v=` も変える。フッターの `<details class="ohm-measure">` は `../_analytics/tool/render.py` の出力。
  - 「許可する」を押すまでGoogleへは何も送らない。GPC／Do Not Track のときは常にオフ。privacy.html と 404.html にはタグを入れない。
  - 文言を変えるときは、index.html のフッターと privacy.html の「このウェブサイトのアクセス解析（任意）」をそろえる。privacy.html の `<!--legal-->` の中（アプリのポリシー）は変えない。
  - 確認：`python3 tests/check_analytics.py` と `node tests/consent.test.mjs ohm-analytics.js https://kurashimainte.ohm.software/`。`tests/` は上げない。
- 「頻度の目安」の出典は2026-11-24に確認したもの。直すときは出典のページを見直す。
