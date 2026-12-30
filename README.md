# blog

Astro で作った個人ブログ。静的ビルドして Cloudflare Workers（Static Assets）で配信する。

書けるものは2種類ある。

| | 置き場所 | URL | 用途 |
| --- | --- | --- | --- |
| 記事 | `src/content/posts/<slug>/index.md` | `/posts/<slug>/` | 長文。タイトルと説明文が必須 |
| ひとこと | `src/content/notes/<slug>/index.md` | `/notes/<slug>/` | 短文。タイトルは任意 |

どっちもタグを持つが、一覧ページは持たない。個別の URL からだけ辿れる。トップ `/` はプロフィールだけを置いている。

これとは別に、AI が集めたニュースが `/news` に並ぶ（自分では書かない。[ニュース](#ニュース)）。

- `/` … プロフィール。中身は `src/consts.ts` の `PROFILE` に書く
- `/posts/<slug>/`, `/notes/<slug>/` … 個別ページ
- `/news/<category>/` … ニュースのカテゴリ別（`/news` は X トレンドにリダイレクトする）
- `/news/weekly/` … ニュースの週のまとめ（試作。タブの「週まとめ」から入る）

### スタイル

スタイルは素の CSS が主体で、daisyUI（Tailwind CSS 4）も読み込んでいる。Tailwind の preflight は読み込んでいない（既存の見た目とマークダウン本文を壊さないため）。daisyUI の色は `src/styles/global.css` でこのサイトの配色に差し替えている。

## 記事を書く

`src/content/posts/<slug>/index.md` を作る。URL は `/posts/<slug>/`。

```md
---
title: Hello World        # 必須
date: 2026-09-24          # 必須（公開日）
description: はじめまして  # 必須（meta description に使う）
tags: [astro, diary]      # 任意
updated: 2026-09-30       # 任意
draft: true               # 任意。true だと本番ビルドから除外（dev では表示）
---
```

画像は記事と同じフォルダに置いて、ファイル名で参照する（`![](photo.png)`、`cover: photo.png`）。

## ひとことを書く

`src/content/notes/<slug>/index.md` を作る。URL は `/notes/<slug>/`。slug は日時から作る（`2026-10-31-1430`）。

```md
---
date: 2026-10-31T14:30   # 必須。時刻まで入れる
title: タイトル           # 任意。無いと日付が見出しになる
tags: [music]            # 任意
draft: false             # 任意。既定は公開
---
```

`date` に時刻を持たせているので、同じ日に何本書いても slug が衝突せず、同日内の並び順も時刻で決まる。画像は記事と同じくフォルダに置いてファイル名で参照する。

## ニュース

AI が定期的に集めたニュースを `/news` に出す。収集するのは別の仕組みで、このリポジトリは**置かれた JSON を読んで並べるだけ**。

### 収集側が書くファイル

`src/content/news/<category>/<YYYY-MM-DD>.json` に、**1カテゴリ1日ぶんで1ファイル**。1ファイルの中に、その日の記事を `items` として何件でも入れる。

カテゴリは5つで、これ以外の値はビルドで弾かれる。

| `category` | 表示名 | 中身 |
| --- | --- | --- |
| `xtrend` | X トレンド | X で伸びているもの（Grokbot の出力を手で貼る） |
| `githubtrend` | GitHub トレンド | GitHub のトレンドリポジトリ |
| `coding-agent` | CodingAgent | Claude Code や Codex などコーディングエージェントまわり。記事ごとに `tag` を付ける |
| `ade` | ADE | Orca などエージェント開発環境（ADE）まわり。記事ごとに `tag` を付ける |
| `hackernews` | Hacker News | Hacker News のトップ20件。見出しは日本語訳、要約はリンク先を読んで書く |

```jsonc
{
  "category": "githubtrend",      // 必須。上の5つのどれか。フォルダ名と揃える
  "collectedAt": "2026-11-03T09:00", // 必須。収集した日時（分まで）
  "items": [
    {
      "title": "記事のタイトル",     // 必須
      "url": "https://...",        // 必須。絶対 URL
      "source": "GitHub",          // 必須。行に `from: GitHub` として出る
      "tag": "claude-code",        // 任意。カテゴリの中の分類。src/consts.ts の NEWS_TAGS のどれか
      "summary": "2〜3行の要約",     // 任意。カードに3行で切られて出る
      "detail": "## 見出し\n- 箇条書き", // 任意。Markdown。書くとカードを押してモーダルが開く
      "image": "https://...",      // 任意。絶対 URL。無ければサムネ無しの行になる
      "publishedAt": "2026-11-02", // 任意。無ければ collectedAt の日時で並ぶ
      "rank": 1,                   // 任意。githubtrend と hackernews。1位からの順位
      "stars": 1284,               // 任意。githubtrend だけ。その日に獲得した star 数
      "originalTitle": "...",      // 任意。hackernews だけ。HN に出ている英語の見出し
      "points": 349,               // 任意。hackernews だけ。収集時点のポイント数
      "comments": 163,             // 任意。hackernews だけ。収集時点のコメント数
      "commentsUrl": "https://news.ycombinator.com/item?id=50607261" // 任意。hackernews だけ
    }
  ]
}
```

画像は外部 URL をそのまま読む（ビルド時に落としてこない）。ホットリンクを弾くドメインの URL を入れると画像が割れるので、OGP 画像のように外から読める URL を入れる。

並び順は `publishedAt ?? collectedAt` の降順。カテゴリ一覧と日本語の表示名、カテゴリごとの表示（`layout`）は `src/consts.ts` の `NEWS_CATEGORIES` が持っていて、Zod のスキーマ・タブ・ページ生成・表示の出し分けが全部そこを読む。レイアウトは3種で、`list`（`xtrend`）が行のリスト、`ranking`（`githubtrend`）が順位の表、`summary`（`coding-agent`・`ade`・`hackernews`）がカードを押すとモーダルが開く形。カテゴリを増やすときはここと `public/admin/config.yml` の select を直す。

### GitHub トレンドだけランキングの表になる

`githubtrend` は `layout: 'ranking'` なので、`/news/githubtrend/` が行のリストではなく**順位 / 変動 / リポジトリ / 獲得スターの表**になる。出るのは**最新の収集日の上位10件**だけ。他のカテゴリは `layout: 'list'` のままで行形式。

このカテゴリのファイルには `rank` と `stars` を入れる。`rank` の無いエントリは表に出ない。

**前日比は書かなくていい。** 収集側はその日の順位だけ書けばよくて、変動（`NEW` / 何位上昇 / 何位下降 / 変化なし）はビルド時に計算する。比べる相手は日付の引き算ではなく**そのカテゴリで今日より前にある最も新しい収集日**なので、収集が1日飛んでも動く。同じ `url` のエントリ同士を突き合わせるので、URL は日をまたいで同じものを書くこと。前の収集日がまだ無いときは全件が変化なしになる。

### CodingAgent と ADE は押すと詳しく読める

`coding-agent` と `ade` は `layout: 'summary'` なので、カードを押すと元記事に飛ぶ代わりに**モーダルが開いて `detail` の中身が出る**。`detail` を書かなかった記事のカードは、押すとそのまま元記事を開く外部リンクのままになる。

`detail` には**その記事の中で特筆すべき内容を Markdown で**書く。見出しと箇条書きが使える。カードに出るのは `summary`（3行で切られる）だけで、`detail` はモーダルの中にしか出ないので、`summary` を言い換えるのではなく一段詳しい話を書く。設定キーやコマンド名はインラインコードで囲む。

### Hacker News は毎日その日のトップ20件

`hackernews` も `layout: 'summary'` だが、`NEWS_CATEGORIES` で `snapshot: true` にしてあるので、日をまたいで混ぜず、**最新の収集日のファイルの分だけを `rank` の順に全部**出す（ほかの summary カテゴリは新しい順に15件）。`/news/hackernews/` が最新の収集日で、データのある日ごとに `/news/hackernews/<YYYY-MM-DD>/`（日付はファイル名から取る）も作る。一覧の上に日付と「← 前の日 / 次の日 →」が出て、データの無い日は飛ばして前後の収集日へつながる。カードは日本語の見出しの下に英語の見出しを小さく出し、メタ行はポイント・コメント数・ドメインになる。モーダルには「元記事を開く」と「HN のコメント」の2つのリンクが出る（リンク先が無い投稿は後者だけ）。

```jsonc
{
  "title": "XNU Linux：OS X の GUI ユーザーランドを丸ごと Linux 上で動かす", // 日本語訳。意訳しすぎず、固有名詞はそのまま
  "originalTitle": "XNU Linux: Full OS X GUI Userspace on Linux",           // HN の見出しをそのまま
  "url": "https://github.com/AFK-surf/xnulinux",   // リンク先。Ask HN などリンク先が無い投稿は commentsUrl と同じにする
  "source": "github.com",                          // リンク先のドメイン（先頭の www. は外す）。メタ行に出る
  "summary": "1〜2文の要約",
  "detail": "リンク先を読んで書いた数段落の要約（Markdown）",
  "publishedAt": "2026-11-23",                     // HN の投稿時刻（time）の日本時間の日付
  "rank": 1,
  "points": 349,
  "comments": 163,
  "commentsUrl": "https://news.ycombinator.com/item?id=50607261"
}
```

取り方：

1. `https://hacker-news.firebaseio.com/v0/topstories.json` の先頭20個の ID について、`https://hacker-news.firebaseio.com/v0/item/<id>.json` を取る。`score` が `points`、`descendants` が `comments`（求人の投稿には無いので 0）、`text` が Ask HN などの本文
2. `url` のある投稿はリンク先を実際に読んで `detail` を書く。最初の段落はモーダルでリードの箱に入るので、記事の要点を1段落で書く。そのあとに `##` の見出しで中身を分け、最後に「## HN の反応」としてコメント上位（`kids` の先頭数件）の論点を短く足す
3. `url` の無い投稿（Ask HN / Show HN の一部）は、`text` とコメント上位から書く
4. ペイウォールや取得失敗、JavaScript でしか描画されないページで本文が読めないときは、`detail` の冒頭にその旨を太字で書き、サイトの説明文（meta description）と HN のコメントから分かることだけを書く。推測で埋めない

### tag でカードに色が付き、絞り込める

記事に `tag` を書くと、カードの左端とラベルがそのタグの色になり、一覧の上に「すべて」とタグのチップが並んで絞り込めるようになる。`coding-agent` と `ade` の記事には必ず付ける（Claude Code の話なら `claude-code`、Codex の話なら `codex`、Orca の話なら `orca`）。使える値と表示名・色は `src/consts.ts` の `NEWS_TAGS` が持っていて、増やすときはここと `public/admin/config.yml` の select を直す。

モーダルの中の Markdown はビルド時に HTML にする。記事本文と違って Shiki は通らないので、フェンスコードブロックに色は付かない。

### GitHub トレンドの推移（試作）

`/news/githubtrend/` の上に「今日のランキング / 推移」の切り替えがあり、推移（`#trend`）は順位の推移を曲線でつないだバンプチャートになる。横が日付、縦が順位（1位が上）で、1リポジトリが1本の線。期間は直近7日 / 30日 / 全期間。

- 選んだ期間に1日でもランク入りしたリポジトリを全部描く。ランク外の日は線が切れ、途中で消えたものは最後に居た点で終わる
- しっかりした色は最終日の上位8件だけ。残りはリポジトリごとに彩度と明度を落とした控えめな色（色相は URL から決まる）で、触れたときだけしっかりした色・太線になる。どちらも期間を変えても同じリポジトリは同じ色
- 右の名前の列は全リポジトリの一覧。最終日の順位順、そのあとに途中で消えたものを最高順位順に並べる。列はグラフと同じ高さで、はみ出す分はその中でスクロールする。最終日の印（NEW・前日より3位以上上がった ↑n）は名前の横にだけ出す
- 線か名前に触れるとその1本だけ強調し、離れると元に戻る。線から触れたときは、名前の列がその名前の見える位置までスクロールする。スマホはタップで強調を固定し、もう一度タップするか外側をタップすると外れる
- 集計は `src/lib/trend.ts`（astro:content を読まない純粋関数）、描画は `src/components/TrendChart.astro`（ビルド時に SVG を出す）、操作は `src/scripts/trend-chart.ts`。週のまとめのページも同じ部品を1週間ぶんで使う

### 週のまとめ（試作）

`/news/weekly/` が動画のある一番新しい週（動画が1本も無ければ記事のある一番新しい週）、`/news/weekly/<YYYY-Www>/` が各週。週は ISO 週（月曜始まり・日本時間）で、記事が1件でもある週にページができる。

ページの中身は週のまとめ動画だけ。動画とポスター画像は R2 の `blog-media` バケットに `weekly/<YYYY-Www>.mp4` / `weekly/<YYYY-Www>.jpg` のキーで置き、`https://media.inok.dev/weekly/<YYYY-Www>.mp4` で配信する（R2 のカスタムドメインなので Range に対応し、シークできる）。どの週に動画があるかは `src/content/weekly-videos.json`（週の ID の配列）で決め、ビルドは R2 を見に行かない。動画が無い週は「まだありません」と各カテゴリへのリンクだけになる。前の週 / 次の週は動画の有無に関係なく辿れる。

#### 来週以降の動画の足し方

週のまとめ動画を作る bot（VideoMaker）が、このリポジトリのルートで次の4つを順にやれば出る。wrangler がこのアカウント（`blog-media` に書ける権限）でログイン済みであること。

```sh
WEEK=2026-W48

# 1. 動画とポスター（2秒目の1コマ）を作る。scripts/weekly-video/out/$WEEK.mp4 と .jpg に出る。
#    台本の書き方は scripts/weekly-video/README.md
pnpm weekly-video "$WEEK"
VIDEO=scripts/weekly-video/out/$WEEK.mp4
POSTER=scripts/weekly-video/out/$WEEK.jpg

# 2. R2 にアップロード。Content-Type を必ず付ける
pnpm exec wrangler r2 object put "blog-media/weekly/$WEEK.mp4" --file "$VIDEO" --content-type video/mp4 --cache-control "public, max-age=86400" --remote
pnpm exec wrangler r2 object put "blog-media/weekly/$WEEK.jpg" --file "$POSTER" --content-type image/jpeg --cache-control "public, max-age=86400" --remote

# 3. 一覧に足す（重複は入れない・並びは自由）
node -e 'const f="src/content/weekly-videos.json",fs=require("fs"),w=process.argv[1],a=JSON.parse(fs.readFileSync(f));if(!a.includes(w))a.push(w);fs.writeFileSync(f,JSON.stringify(a.sort())+"\n")' "$WEEK"

# 4. コミットして main に push すると Workers Builds が出し直す
git add src/content/weekly-videos.json && git commit -m "$WEEK の週のまとめ動画を足す" && git push origin HEAD:main
```

- 一覧に載せるのはアップロードが済んでから。先に載せると、その週のページが壊れた動画を出す
- 同じ週の動画を差し替えるときは同じキーで上書きする。キャッシュが1日残るので、すぐ反映したいときは Cloudflare のダッシュボードで media.inok.dev のキャッシュを消す
- その週に記事が1件も無いとページ自体ができないので、動画を置いても出ない

以前の中身（件数・タグごとの出来事・GitHub トレンドの週の動き・下の JSON の文章）は `src/components/WeeklyDigest.astro` と `getWeeklyDigest` に残してあるが、今はどのページからも使っていない。文章の部分（今週の要点と注目トピック）は `src/content/news-weekly/<YYYY-Www>.json` に書く。

```jsonc
{
  "week": "2026-W47",            // 必須。ファイル名と揃える
  "highlights": [                // 必須。今週の要点を1行1文で3〜5行。`code` などインラインの Markdown が使える
    "Claude Code は ..."
  ],
  "topics": [                    // 任意。注目トピックの短い解説
    {
      "title": "見出し",
      "body": "Markdown の本文",
      "links": ["https://..."]   // 任意。根拠にした記事の URL
    }
  ]
}
```

週1で書くときは、その週（月〜日）の `coding-agent` と `ade` の記事、`githubtrend` の順位を読んで、要点を3〜5行、トピックを2〜3個にまとめる。記事に無いことは書かない。

### 赤ペン（試作）

`/news` の各カテゴリと週のまとめで、記事の文字を選ぶと、選んだ範囲のすぐ下に吹き出しが出る。質問を書いて Enter で送ると（空なら「これは何？」）、選んだところに赤い線が残り、答えとその後のやりとりは横のパネルに出る（続けて質問・削除ができる）。吹き出しの「赤ペンだけ残す」なら質問せずに線だけ残る。Esc か外を押すと閉じる。赤い線を押すとそのやりとりがまた開く。このページの赤ペンの一覧は、画面右端の取っ手から開く（閉じている間は右端に細いつまみがのぞき、触れるとせり出して件数が見える。開いている間はパネルの左の縁の「閉じる」取っ手になる。狭い画面では右下の小さなタブで、一覧は下から出る）。スレッドを開いているときは、パネルのヘッダーの「← このページの赤ペン」でも一覧に切り替えられる。

- 保存はブラウザの localStorage だけ（端末をまたがない）。位置は「記事 URL＋選んだ文字＋前後32文字」で持ち、開くたびに探し直す。本文が変わって見つからないものは一覧に「見つからない」として残る
- AI の口は `pnpm dev` のときだけある（`src/integrations/dev-ask-ai.ts`）。`ANTHROPIC_API_KEY` があれば Anthropic API（`claude-sonnet-5-5`、サーバーツールの web_search / web_fetch 付き）、無ければ手元の `claude -p`（使えるツールは WebFetch と WebSearch だけ）を呼ぶ。本番ビルドでは質問欄そのものを出さず、吹き出しは「赤ペンを残す」だけになる
- AI には選んだ文字・記事のタイトル・要約・URL に加えて、記事の本文（`detail`）があればそれも渡す。本文は HTML に載せず、dev の口が URL からニュースの JSON を引いて足す。記事で足りなければリンク先と Web を調べて答え、最後に出典の URL を付ける。1回20秒〜1分ほどかかる
- 本番で AI を使うには、`src/integrations/ask-ai.ts` の `askAI` を Workers などのサーバー側に移し、同じ `POST /__redpen/ask`（JSON で `selection` / `article` / `question` / `history` を受けて `{ answer }` を返す）を生やす。API キーは Workers の secret に置き、レート制限か認証を付ける

### 深掘り記事（試作）

`/news` のページのヘッダー（テーマ切り替えの左）に「調査依頼」ボタンがある。押すとダイアログが開き、調べてほしいことを書いて「送信」（Ctrl/Cmd+Enter でも可、Esc で閉じる）すると、Worker の `POST /api/deep-dive-request`（`src/worker.ts` → `src/server/deep-dive-request.ts`）が Orca の webhook に `{"kind":"deep-dive-request","request":<依頼文>,"memo":"","page":<ページの本番 URL>,"title":<ページのタイトル>}` を渡す。受けるのは Orca の automation「深掘り依頼を受け取る（拡張から）」で、issue は作らない。

- 鍵は合言葉。ブラウザは `X-Deep-Dive-Key` ヘッダーで付け、Worker が secret の `DEEP_DIVE_PASSPHRASE` と定数時間で比べる。違う・secret が未設定なら 403、`request` が空か 2000 字超えなら 400、webhook に渡せなければ 502
- 合言葉はその端末の localStorage にだけ持つ。無い端末ではダイアログに合言葉の欄が出て、送信が通ったら保存する。403 が返ったら保存していた合言葉を消して聞き直す。ダイアログの左下の「この端末で忘れる」で消せる
- Worker の secret は2つ。`ORCA_DEEP_DIVE_WEBHOOK_URL`（Orca の automation の Copy URL）と `DEEP_DIVE_PASSPHRASE`（合言葉）。`npx wrangler secret put <名前>` か、Cloudflare のダッシュボードの Workers & Pages → blog → Settings → Variables and Secrets で入れる。どちらの値もコードやログに出さない
- `pnpm dev` では同じ口を dev サーバーが受ける（`src/integrations/dev-deep-dive-request.ts`）。設定は依頼のたびに env、無ければ `.dev.vars`（git に入れない）から読む。`ORCA_DEEP_DIVE_WEBHOOK_URL` に値があれば本番と同じ処理でその webhook に送り（ローカルからも本当に依頼できる）、無ければ受け取った body をログに出すだけ。合言葉は `DEEP_DIVE_PASSPHRASE`、無いか空なら `dev-deep-dive`。ログに URL は出さず、送れたかと HTTP 状態だけ出す

- 記事は `src/content/deep-dive/<slug>/` に2ファイル。`meta.json`（メタデータ）と `article.html`（本文）。本棚は `/news/deep-dive/`、記事は `/news/deep-dive/<slug>/`
- 深掘りは雑誌「DEEG」（ディーグ。dig と deep から）として組む（試作）。`/news/deep-dive/` が本棚、`/news/deep-dive/<号の id>/` が1冊の表紙・目次・奥付、記事は今までどおり `/news/deep-dive/<slug>/`（誌面は `src/styles/magazine*.css`、誌名の帯は `src/components/MagazineBar.astro`、号と記事のページは `src/components/MagazineIssue.astro` と `MagazineArticle.astro` を `[slug].astro` が出し分ける）
- 号は `src/content/deep-dive-issues/<id>.json` に1冊1ファイル（形は `src/content.config.ts` の `deep-dive-issues`）。`kind` が `month`（id は `2026-12` の形）か `category`（id は英小文字とハイフン、`category` に分野の名前）、`title`（「2026年12月号」）、`cover`（表紙を飾る記事の `article`・`kicker`・`headline`・`deck`・`image`・目次に出す `thumb`）、`articles`（目次の順の slug）。記事は何冊に入ってもよいが、どれか1冊には必ず入れる。号の id と記事の slug の衝突、無い記事の参照、どの号にも入っていない記事は、`src/lib/deep-dive-issues.ts` がビルドを止める。記事ページの最後に、載っている号の表紙と目次へのリンクが出る
- `meta.json` の `feature` が `true` の記事は特集で、`article.html` が扉からクレジットまでを全部持つ（`.mg-feature` の中に `mg-` のクラスで組む。扉の後ろの `<!--narration-->` の位置に「聴く」帯が入る。画像は `public/deep-dive/<slug>/`）。特集でない記事は、ページが扉（語・題・3行まとめ）を組み、本文をその下に置く
- `meta.json` の形は `src/content.config.ts` の `deep-dive` が正。`title`・`term`（深掘りした語）・`summary`（3行まとめ、ちょうど3つ）・`publishedAt`・`source`（`category`・`date`・`url`。`url` は元のニュースの項目の `url`）・`issue`（任意）・`verification`（`tried` / `partial` / `sources-only`）・`sources`（`title` と `url`）
- `article.html` は図解中心の HTML 断片で、ページが `<div class="dd-article">` の中にそのまま入れる（サニタイズしない）。見出しは「これはどういうものか / これが解決する問題 / 詳細な仕組み / 似た仕組みとの違い / 注意点と今後の展望 / 出典」。CSS は先頭の `<style>` に `.dd-article` で始まるセレクタだけ、色は `--fg`・`--muted`・`--bg`・`--code-bg`・`--border`・`--accent`・`--dd-ok`・`--dd-ng`・`--dd-warn` だけ（ライト/ダークはページ側が切り替える）。`<script>` と外部の CSS・画像・スクリプトは使わない。動きは CSS アニメーションか `:checked` の切り替えで、`prefers-reduced-motion` では止める
- 調べものと検証は Claude、本文の執筆は Gemini（`agy`）が受け持つ。手順は `.claude/skills/deep-dive-article/SKILL.md`。3行まとめはページの頭に `meta.json` から出す
- `source.url` が一致するニュースの項目には、下に「深掘り: <term> →」の点線リンクが出る（一覧から押し出された古い項目では見えない）
- 依頼を拾って書くのは Orca の automation（このリポジトリの外）。拾う目印のラベル `deep-dive` は GitHub のリポジトリに先に作っておく

#### 読み上げ（試作）

`<slug>/narration.json` がある記事は、扉の下に「聴く」帯（再生/一時停止・位置・速度 0.75〜2x、スペースキーで再生・停止）が出る。声は週まとめ動画と同じ AivisSpeech の morioki / ノーマル（速度 0.92）。再生を始めると帯は画面の上に貼り付き、読んでいる文をその下の字幕の帯に出す。読んでいる段落には左の余白に朱の点を打つ（`data-reading`。本文の文字は書き換えない）。手でスクロールしていなければ追従し、文を押すとそこから読む。

- 特集（`.mg-feature`）は頭から、`data-narration-skip` の付いた所（扉の題・番号・図鑑の札・クレジットなど）を飛ばして読む。特集でない記事は、本文の最初の h2（「これはどういうものか」）から後ろの見出し・段落・箇条書き。それより前（タイトル・3行まとめ・導入文・印の説明）は読まない。図（figcaption 込み）・`<pre>`・`<details>`・表・「出典」の見出しから後ろは読まない。かっこ書き（`（）` と `()` の中身）と実測/引用/未確認の印も読まず、印の説明の文（「実測 は自分で…」）は文ごと飛ばす。インラインの `<code>` は記号を間引いて読み、48字を超えるものと JSON は読まない。切り方は `src/scripts/narration/segments.ts` が決め、ページと音声づくりの両方が使う
- `narration.json` は `audio`（R2 のキー）・`duration`・`voice`・`segments`（文ごとの `text`・`start`・`end` 秒）。ページは切り出した文と `text` を一字ずつ比べ、ずれていたら音声だけ鳴らしてハイライトしない（本文を直したら作り直す）
- 音声は dev では `scripts/deep-dive-audio/out/` を `/media-local/` で、本番では `https://media.inok.dev/<audio>` で配る

```sh
SLUG=ael-agentic-engineering-language
# 1. 読ませる文字を見る（読み間違える語は scripts/deep-dive-audio/readings/<slug>.json か common.json に言い換えを書く）
PLAYWRIGHT=<playwright のパス> pnpm deep-dive-audio "$SLUG" --dry
# 2. 音声と narration.json を作る（AivisSpeech は自動で起動・終了。1文ずつ合成するので時刻は実測）
PLAYWRIGHT=<playwright のパス> pnpm deep-dive-audio "$SLUG"
# 3. 最後に出るコマンドで R2 に上げる（キーに中身のハッシュが入るので、作り直しても古いキャッシュに当たらない）
pnpm exec wrangler r2 object put "blog-media/deep-dive/$SLUG/narration-<hash>.m4a" --file scripts/deep-dive-audio/out/deep-dive/$SLUG/narration-<hash>.m4a --content-type audio/mp4 --cache-control "public, max-age=31536000, immutable" --remote
# 4. narration.json をコミットする（上げる前にコミットすると、本番のプレーヤーが鳴らない）
```

## エディタ画面（/admin）で書く

Sveltia CMS を置いていて、**記事・ひとこと・ニュースのどれもここから書ける**。左の一覧が「記事」「ひとこと」「ニュース」に分かれる。

ニュースは1エントリが1カテゴリの1日ぶんで、カテゴリと収集日時を選んでから「記事」のリストに1件ずつ足す。保存先は `src/content/news/<category>/<YYYY-MM-DD>.json` になる。X トレンドは Grokbot の出力をここに手で貼る。

**普段はこっち（サーバー不要）**

```
pnpm editor            # 公開中の /admin を単独ウィンドウで開く
pnpm editor --install  # Dock から開ける .app を ~/Applications に作る（最初の1回だけ）
```

Chrome のアプリモードで開くのでタブもアドレスバーも付かない。`--install` で作った `blog エディタ.app` を Dock に入れておけば、ターミナルも dev サーバーも無しで1クリックで開く。中身は Chrome をアプリモードで起動するだけのシェルスクリプトなので、消すときは `~/Applications/blog エディタ.app` をフォルダごと削除する。

ログインは「アクセストークンを使用してログイン」。トークンは GitHub の fine-grained PAT で、対象リポは `tadokorokantoku/blog` だけ、権限は Contents の Read and write。**保存するとそのまま main に commit され、Workers Builds が公開する。**

**「GitHub にログイン」ボタンは押しても 404 になる。** Sveltia は `backend.base_url` が無いと OAuth の仲介を Netlify のサービスに投げるが、あれは廃止済みなので 404 が返る。使いたいなら `sveltia-cms-auth` のような認証サーバーを別に立てて `base_url` を設定する。立てていないので、ログインは必ずアクセストークンの方を使う。

トークンはブラウザに保存されるので毎回は要らないが、**サイトのオリジンが変わると消える**（保存先がオリジンごとに分かれるため）。ドメインを変えた直後は入れ直しになる。

**手元のファイルを直接いじりたいとき**

```
pnpm editor --local
```

dev サーバーを立てて localhost の `/admin` を開く。「ローカルリポジトリで作業」を選んで blog フォルダを指定すると、トークン無しで `src/content/` のファイルを直接書き換えられる。commit と push は自分でやる。閉じるときは起動したターミナルで Ctrl+C。

ローカルリポジトリのモードは File System Access API を使うので Chrome か Edge でしか出ない。公開中のサイトの `/admin/` には出ない（localhost 限定）。

### 挙動のメモ

- 新規は「記事」が `draft: true`、「ひとこと」が `draft: false` で始まる（ひとことは書いたら公開、が既定）
- 記事の slug は右の slug 欄に自分で入れる（`{{fields._slug}}`）。ひとことの slug は `date` から自動で作られる
- slug の日付は `date` フィールドの値から作られる。Sveltia は既定でこれを UTC で読むので、`config.yml` で `slug.timezone: local` にしてある（しないと朝に書いたひとことの slug が前日になる）
- slug が既存のものとぶつかると Sveltia が末尾に連番を付ける。同じ分に2本書いても壊れない
- ニュースの slug は `collectedAt` の日付、置き場所は `category` の値（`path: '{{category}}/{{slug}}'`）。同じカテゴリの同じ日を2回作ると連番が付くので、その日の分は1エントリにまとめて追記する
- Sveltia のバージョンは `public/admin/index.html` の URL で固定している

## コマンド

| コマンド | 内容 |
| --- | --- |
| `pnpm dev` | 開発サーバー（draft も表示） |
| `pnpm editor` | エディタ（公開中の /admin）を単独ウィンドウで開く |
| `pnpm editor --local` | dev サーバーを立てて手元のリポジトリを直接編集する |
| `pnpm build` | `dist/` に静的ビルド |
| `pnpm preview` | ビルド結果を wrangler でローカル配信 |
| `pnpm check` | 型チェック |

## デプロイ

公開先は <https://inok.dev>。Workers Builds（Cloudflare ダッシュボードの Git 連携）で `main` への push ごとに自動デプロイする。

- Build command: `pnpm run build`
- Deploy command: `npx wrangler deploy`

ドメインは Cloudflare Registrar で取っている。`wrangler.jsonc` の `routes` に `custom_domain: true` で書いてあるので、deploy のたびに Workers のカスタムドメインとして登録される。DNS と証明書は Cloudflare 側が勝手にやるのでダッシュボードを触る必要はない。

`.dev` は TLD ごと HSTS preload なので `http://` は存在しない。サイトの URL は `astro.config.mjs` の `site` が持っていて、各ページの canonical がそこから作られる。
