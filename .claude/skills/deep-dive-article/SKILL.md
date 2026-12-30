---
name: deep-dive-article
description: /news の「深掘り」記事（src/content/deep-dive/<slug>/）を書くときの手順。調査・実機での検証・事実確認は Claude、本文の執筆は Gemini（agy）。issue（label deep-dive）から書く automation の worker も、手で頼まれた worker もこれに従う。
---

# 深掘り記事の書き方

/news で読者が気になった語やトピックを、調べて・動かして・図解した記事にする。
1本は `src/content/deep-dive/<slug>/meta.json`（メタデータ）と `article.html`（本文の HTML 断片）の2ファイル。
形は `src/content.config.ts` の `deep-dive`、表示は `src/pages/news/deep-dive/[slug].astro`。

## 役割分担（必ず守る）

| 仕事 | 担当 |
| --- | --- |
| 情報集め、一次情報の読み込み、実際に動かす検証、ログ取り、調査メモ | Claude |
| 本文（article.html）と title・summary の執筆、指摘を受けての書き直し | Gemini（`agy`） |
| 事実確認 | Claude（本文を書いていない別のサブエージェント） |
| meta.json / article.html への配置、Playwright、build/check、コミット | Claude |

- Claude は本文を書かない・書き換えない。誤りを見つけたら、指摘を agy に渡して直させる
- Claude が手を入れてよいのは2つだけ。agy が最後に付ける `<!-- meta: {...} -->` を外して meta.json に移すこと、ページに組み込めない壊れた構造（閉じていないタグ、`<script>`、外部読み込み）を直すこと。触ったら報告に書く
- agy が使えない（エラー、上限、認証切れ）ときは Claude で代筆しない。そこで止めて報告する
- agy は有料プラン。呼ぶ回数は気にせず、事実確認で指摘が出なくなるまで回す（目安: 下書き1回＋直し2〜4回）

### agy の呼び方

```sh
cd <使い捨ての空フォルダ>   # agy がファイルを触ってもリポジトリに影響しないように
/Users/katsuki/.local/bin/agy --print-timeout 600s -p "$(cat prompt.md)" > draft-N.html 2> draft-N.err
```

- `-p` は必ずオプションの最後。プロンプトはファイルに書いて `$(cat ...)` で渡す
- 出力はそのまま HTML。前置きやコードフェンスが混じっていたら、それも指摘として差し戻す

## 記事の構成（用語・単語の記事）

見出しは `<h2>` でこの6つ、この順。

1. これはどういうものか（概要）
2. これが解決する問題（これがないと困ること）
3. 詳細な仕組み
4. 似た仕組みとの違い（競合・似た技術）
5. 注意点と今後の展望
6. 出典

- 3行まとめ（meta.json の summary。ページ側で出す）のすぐ後が「これはどういうものか」になる。最初の `<h2>` より前には何も書かない（導入文・要約の段落・印の凡例の段落を置かない）
- 文の頭の印は「実測」「引用」「未確認」の3つ（`<span class="dd-tag dd-tag-obs|dd-tag-doc|dd-tag-un">`）。印の意味を説明する凡例の段落は書かない
- 2 と 3 は、実際に動かして起きたこと（コマンド・出力・ログ）をもとに書く。想像で書かない。「ないと困る」も、可能ならないときを実際に動かして見せる（例: 固定ヘッダーでは途中で 401 が続いて落ちる）
- 4 は比較の図か表。違いは一次情報で確かめたものだけ
- 5 の「展望」は事実だけ（リリースノート、公開ロードマップ、直近の修正）。予想は書かない
- 企業の発表や論文など、ツールでない語は構成を少し変えてよい（references/research.md）

## 記事ページが自動で出すもの（記事 HTML に書かせない）

`[slug].astro` と `src/components/` / `src/scripts/narration/` が出す。agy に書かせない・Claude も article.html に足さない。

- タイトル、3行まとめ、検証の度合いなどのメタ情報（meta.json から）
- 読み上げの「聴く」帯（narration.json があるとき。再生中は画面の上に貼り付き、読んでいる文を字幕の帯に出す。読んでいる段落の左の余白に朱の点を打つ）
- 深掘りは雑誌「DEEG」として組み直している途中（試作。README の「深掘り」）。記事は号（`src/content/deep-dive-issues/<id>.json`）に綴じて本棚（/news/deep-dive/）に並ぶ。記事ページの最後の「この記事が載っている号」はページが出す。特集として組む記事（meta.json の `"feature": true`）の書き方はまだ決めていない。Lyren（src/content/deep-dive/lyren/）が最初の例
- インライン `<code>` の赤い文字色（global.css の `--code-fg`）。記事の CSS でインライン code の `color` を指定しない

## 形式と長さ

- HTML 断片。図が主役で、文章は図の説明と判断の根拠
- 本文は 3,000〜5,000 字（コード・ログ除く）。図は 4〜6 個、うち 1〜2 個は動きのある図
- ログは要点だけ 5〜12 行を抜粋して `<pre><code>` で見せ、全文は `<details><summary>ログ全文</summary>...</details>` に畳む。同じ趣旨のログを何本も並べない
- HTML のルールは templates/prompt-draft.md に書いてある（agy にそのまま渡す）。要点:
  - `<script>`・外部リソースなし。インライン SVG と CSS。CSS は先頭の `<style>` 1つで、セレクタは `.dd-article` から、クラスは `dd-` 始まり
  - 色は CSS 変数だけ（`--fg` `--muted` `--bg` `--code-bg` `--border` `--accent` `--dd-ok` `--dd-ng` `--dd-warn`）。色の直書き・`light-dark()`・`@media (prefers-color-scheme)` は書かない。サイトの色は global.css で `light-dark()` に1組ずつ定義してあり、ヘッダーのテーマボタンが `<html data-theme>` で `color-scheme` を切り替える。記事が変数だけを使っていれば、OS の設定でもボタンでも図まで追従する（`prefers-color-scheme` で書くとボタンの切り替えに付いてこない）
  - 390px で崩れない、ページが横スクロールしない。`prefers-reduced-motion: reduce` で動きを止め、最後の状態を見せる
  - 図はそれぞれ `<figure>` と `<figcaption>`（何の図で、どこを見るか）。出典は最後に `<ol>` でリンク

## 手順

1. **依頼を読む**: issue の本文（末尾の `<!-- deep-dive: {...} -->` に `request`（依頼文）・`tab`（開いていたタブ。カテゴリ id か weekly / deep-dive）・`tabLabel`・`page`（ページの URL））か、頼まれた内容から、何を調べるかを1文にする。slug を決める（英小文字とハイフン）
2. **調べる・動かす（Claude）**: references/research.md の語の種類ごとのやり方で。動かすのはリポジトリの外の使い捨てフォルダ（`mktemp -d`）。ログはファイルに残す
3. **調査メモを書く**: templates/memo.md の形。事実には「実測」「引用」の印、出典は自分で開いた URL だけ、未確認は未確認と書く。図にしたい流れも書く
4. **下書き（agy）**: templates/prompt-draft.md の後ろに調査メモをつないで渡す
5. **事実確認（別サブエージェント）**: templates/factcheck-agent.md をそのまま渡す。references/checklist.md の項目を見させる
6. **直し（agy）**: 指摘を templates/prompt-fix.md に書いて、いまの HTML と調査メモをつないで渡す。メモ自体が間違っていたら、先にメモを一次情報で直してから渡す。5〜6 を指摘が無くなるまで繰り返す
7. **置く（Claude）**: 末尾の `<!-- meta: {...} -->` を外して article.html に、title と summary を meta.json に。`<pre>` の中身が調査メモと一字も違わないか機械で比べる
   - **号に綴じる**: `publishedAt` の月の号 `src/content/deep-dive-issues/<YYYY-MM>.json` の `articles` に slug を足す（目次の順。新しい記事は表紙の記事のすぐ後ろ）。その月の号がまだ無ければ、下の「号のファイル」の形で作る。表紙（`cover`）を差し替えるのは、頼まれたときか特集を組んだときだけ。テーマの合うカテゴリの号があれば、そちらの `articles` にも足してよい。どの号にも入っていない記事はビルドが止まる
8. **見る**: dev サーバー（`./node_modules/.bin/astro dev --port 4410 --host 127.0.0.1`）で記事ページを開き、templates/shots.cjs（`PLAYWRIGHT=<playwright のパス> node shots.cjs <slug> <出力フォルダ>`）で PC/スマホ × テーマボタンで切り替えたライト/ダーク、reduced-motion を撮る。動く図は2コマ。外部リクエスト0・script 0・横スクロール0・figure と figcaption の数を確かめる
9. **build と check**: `./node_modules/.bin/astro check` と `./node_modules/.bin/astro build`。通ったらコミット（main には push しない）
10. **読み上げを作る（Claude）**: build と check が通ったら、README の「読み上げ（試作）」の手順で `pnpm deep-dive-audio <slug> --dry` を見て、読み間違えそうな語を `scripts/deep-dive-audio/readings/<slug>.json` に足し、`pnpm deep-dive-audio <slug>` で音声と `narration.json` を作る。読むのは本文の最初の h2（「これはどういうものか」）からで、タイトル・3行まとめは読まない。文の中のかっこ書き（（）と ()、中身ごと）と印（実測・引用・未確認）、図・コード・ログ・表・出典も読まない（--dry の1行目がその見出しになっていることを見る）。R2 に上げてから `narration.json` をコミットする（上げられないときは narration.json をコミットせず、報告に書く）。記事ページで再生してハイライトが進むことを確かめる。本文を agy に直させたら作り直す
11. **報告**: 記事の URL、読み上げの長さと R2 のキー、選んだ検証のやり方と結果、agy を呼んだ回数、事実確認で直した点、Claude が触った構造、スクショのパス

## meta.json

```json
{
  "title": "40字以内、常体",
  "term": "深掘りした語",
  "summary": ["3行まとめの1行目", "2行目", "3行目"],
  "publishedAt": "YYYY-MM-DD",
  "source": { "category": "coding-agent", "date": "YYYY-MM-DD", "url": "元のニュースの項目の url（無ければ依頼のページ URL）" },
  "issue": 12,
  "verification": "tried | partial | sources-only",
  "sources": [{ "title": "ページの題", "url": "https://..." }]
}
```

- `verification`: 主張の中心を実際に動かして確かめたら `tried`、一部だけなら `partial`、資料を読んだだけなら `sources-only`
- `sources` は article.html の出典と同じもの
- `source` は依頼に一番関係する /news の項目（`src/content/news/<category>/<日付>.json` から探す）の category・日付・url。依頼は語ではなく文なので、項目は自分で探す。見つからなければ依頼の `tab` がカテゴリならそのカテゴリと依頼の日付、`url` は依頼の `page`
- `source.url` が /news の項目の `url` と一致すると、その項目の下に記事へのリンクが出る

## 号のファイル

```json
{
  "kind": "month",
  "title": "2027年1月号",
  "cover": {
    "article": "表紙を飾る記事の slug（articles にも入れる）",
    "kicker": "特集　短い肩書き",
    "headline": "表紙の大見出し。<br> で改行できる",
    "deck": "見出しの下の2〜3文",
    "image": { "src": "/deep-dive/<slug>/<画像>.webp", "alt": "絵の説明", "credit": "出どころとライセンス" },
    "thumb": { "src": "/deep-dive/<slug>/<画像>.webp", "alt": "目次に出す別の一枚の説明" }
  },
  "articles": ["slug", "slug"]
}
```

- ファイル名が号の id で、URL は /news/deep-dive/<id>/。記事の slug とぶつけない（ぶつかるとビルドが止まる）
- 月の号は id を `2027-01` の形、`kind` は `month`。カテゴリの号は id を英小文字とハイフン（例 `languages`）、`kind` は `category` で `"category": "言語"` を足す
- 表紙の絵が無い月は、その月でいちばん絵になる記事の図をスクショして `public/deep-dive/<slug>/` に置く。置けないときは報告に書いて、オーナーに決めてもらう

## ファイル

- references/research.md — 語の種類ごとの調べ方と「確かめた」と言える基準、一次情報の基準
- references/checklist.md — 事実確認のチェックリストと、前に起きた失敗の例
- templates/memo.md — 調査メモの雛形
- templates/prompt-draft.md — agy への下書きプロンプト（後ろに調査メモをつなぐ）
- templates/prompt-fix.md — agy への直しプロンプト
- templates/factcheck-agent.md — 事実確認のサブエージェントへの依頼文
- templates/shots.cjs — 記事ページのスクショと自動チェック（Playwright）
