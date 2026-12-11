---
title: Claude Code の customHeadersHelper は、ゲートウェイ用の「期限つきヘッダー」を差し込むコマンド
term: customHeadersHelper
summary:
  - Claude Code v2.1.341 で増えた設定で、指定したコマンドが出す JSON を HTTP ヘッダーとしてモデルへのリクエストに足す。
  - 決まった値しか書けない ANTHROPIC_CUSTOM_HEADERS と違い、短い期限のトークンを5分ごと（変えられる）や 401・403 のときに取り直せる。
  - 偽のゲートウェイで動かすと、ヘッダーが載る・期限で入れ替わる・401 で取り直して1回送り直す、をどれも確かめられた。
publishedAt: 2026-12-11
source:
  category: coding-agent
  date: '2026-12-10'
  url: https://github.com/anthropics/claude-code/releases/tag/v2.1.341
verification: tried
sources:
  - title: Claude Code v2.1.341 のリリースノート（GitHub）
    url: https://github.com/anthropics/claude-code/releases/tag/v2.1.341
  - title: All settings の customHeadersHelper（Claude Code Docs）
    url: https://code.claude.com/docs/en/settings-reference#customheadershelper
  - title: Environment variables（Claude Code Docs）
    url: https://code.claude.com/docs/en/env-vars
  - title: Connect Claude Code to an LLM gateway（Claude Code Docs）
    url: https://code.claude.com/docs/en/llm-gateway-connect
  - title: Claude Code v2.1.345 のリリースノート（GitHub）
    url: https://github.com/anthropics/claude-code/releases/tag/v2.1.345
---

## これは何か

`customHeadersHelper` は Claude Code の設定のひとつで、**自分で用意したコマンドを走らせ、その出力を HTTP ヘッダーとしてモデルへのリクエストに足す**ためのもの。リリースノートの言い方だと「短期トークンが必要なゲートウェイのために、モデルへのリクエストに HTTP ヘッダーを付けるコマンドを指定する設定」。

コマンドは文字列の値だけを持つ JSON のオブジェクトを標準出力に出す。ドキュメントの例は `{"X-Workspace-Token": "abc123"}`。設定はこう書く。

```json
{
  "customHeadersHelper": "/usr/local/bin/gateway-headers.sh"
}
```

効くのはユーザー設定（`~/.claude/settings.json`）か、会社が配る managed settings だけで、リポジトリに置く `.claude/settings.json` に書いても効かない。v2.1.341 以降が要る。

## なんで今話題なんか

元のニュースは 2026-12-10 の CodingAgent 欄、「Claude Code v2.1.341 をリリース、ゲートウェイ向けの `customHeadersHelper` を追加し…」。このリリースは破壊的変更が多く、そっちに目が行きがちだけど、会社で Claude Code を**自前の LLM ゲートウェイ越し**に使っている人には地味に大きい。

これまでゲートウェイに動的な値やヘッダーを渡す手段は2つあった。

- `ANTHROPIC_CUSTOM_HEADERS`：`Name: Value` を改行で並べる環境変数。値は固定で、変えるには設定を書き換える
- `apiKeyHelper`：コマンドで認証情報を取ってくる。ただし値が入るのは `Authorization` と `x-api-key` だけ

つまり「`Authorization` とは別のヘッダーに、数分で切れるトークンを入れてくれ」というゲートウェイには、どちらもぴったりは合わなかった。`customHeadersHelper` はそのすき間を埋める。ドキュメントにも「余分なヘッダーで短期トークンを送るなら `customHeadersHelper`、`Authorization` か `x-api-key` に入れる認証情報なら `apiKeyHelper`」と使い分けが書いてある。

ゲートウェイまわりは翌日の v2.1.345 でも「`ANTHROPIC_BASE_URL` のゲートウェイ越しで再開した会話が別のモデル ID に切り替わる」不具合が直っていて、手が入り続けている。

## 仕組み

ドキュメントに書かれている動きをまとめるとこうなる。

**どのリクエストに載るか。** モデルへのリクエストに足す。ゲートウェイ以外へ行くモデルのリクエストにも載る。MCP、WebFetch、プラグインのマーケットプレイス、テレメトリなど、ほかの通信には載らない。ただし managed settings（MDM）で設定した場合は、サインインなど Claude apps gateway へのリクエストにも載る。ヘッダーを載せたリクエストはリダイレクトを追わない。

**いつ取り直すか。** 出力はキャッシュされ、次のどれかでコマンドを走らせ直す。

1. ヘッダーが5分より古い（`CLAUDE_CODE_CUSTOM_HEADERS_HELPER_TTL_MS` でミリ秒単位に変えられる）
2. ヘッダーの中の JWT が30秒以内に切れる（出したときには30秒より長く残っていたもの）
3. リクエストが `401` か `403` で失敗した。新しいヘッダーが前と違えば、そのリクエストを1回だけ送り直す

**失敗の扱い。** たとえば 0 以外で終わる、30秒を超える、`Authorization`・`Host`・`x-api-key`・`If-*`・`anthropic-*` を出す、といった場合に失敗になる。5分（または TTL で決めた間隔）ごとの取り直しで失敗したら前のヘッダーを使い続け、最初の1回や JWT・401・403 での取り直しで失敗したらヘッダー無しで送って `/status` にエラーを出す。

## 試してみた

使い捨てのフォルダに v2.1.341 を入れ（`npm i @anthropic-ai/claude-code@2.1.341`）、届いたヘッダーを記録して決まった返事を返すだけの偽ゲートウェイを Node で立てた。`ANTHROPIC_BASE_URL` をそこに向け、設定の置き場所（`CLAUDE_CONFIG_DIR`）も使い捨てにして `claude -p` を走らせた。コマンドはこれ。呼ばれるたびに番号の違うトークンを出す。

```sh
#!/bin/sh
echo "$(date +%s)" >> helper-calls.txt
n=$(wc -l < helper-calls.txt | tr -d ' ')
printf '{"X-Gateway-Token": "tok-%s", "X-Team": "blog"}\n' "$n"
```

結果:

- **載る。** `/v1/messages` に `x-gateway-token: tok-1` と `x-team: blog` が付いた。起動時の `/api/hello` には付かなかった（ドキュメントの「モデルへのリクエストに足す」と合う）
- **古い版では無視される。** 手元の v2.1.332 で同じ設定を読ませると、ヘッダーは付かず、警告も出なかった
- **キャッシュされる。** Bash を3回呼ばせて1回の実行で6本のリクエストを出させた（約21秒）。コマンドは1回しか走らず、6本とも `tok-1`
- **期限で入れ替わる。** `CLAUDE_CODE_CUSTOM_HEADERS_HELPER_TTL_MS=3000` にすると、約4秒おきのリクエストのトークンが `tok-1, tok-1, tok-2, tok-3, tok-4, tok-5` と変わった。期限が切れた直後の1本は前の値のまま出ていて、裏で取り直しているように見える。ドキュメントの書き方（リクエストのためにコマンドを走らせ直す）からは、そのリクエストの前に取り直すようにも読めるので、中の仕組みは未確認
- **401 で取り直す。** 偽ゲートウェイが `tok-1` に 401 を返すようにすると、すぐコマンドが走り直し、同じリクエストが `tok-2` で送り直されて通った
- **形を間違えると落ちる。** `Name: Value` の行で出すと `customHeadersHelper did not return valid JSON`、`exit 1` だと `exited 1: token service down`（標準エラーの中身つき）、`Authorization` を出すと `it can't set Authorization, Host, x-api-key, If-* or anthropic-* headers`。どれも最初の1回なので、リクエストはヘッダー無しで出た

JWT の期限での取り直し、リダイレクトを追わないこと、managed settings での優先順位、`/status` の表示は試していない（未確認）。

## 注意点と限界

- **出力は JSON だけ。** `ANTHROPIC_CUSTOM_HEADERS` と同じ `Name: Value` の書き方は通らない
- **失敗しても止まらない。** 最初の取得に失敗するとヘッダー無しでリクエストが出る。ゲートウェイが 401 を返してくれればよいが、ヘッダーが無くても通してしまうゲートウェイだと気づきにくい。`claude -p` では標準エラーに1行出るだけだった
- **認証ヘッダーには使えない。** `Authorization` や `x-api-key` に入れたいなら `apiKeyHelper` を使う
- **プロジェクトの設定では効かない。** 書けるのはユーザーか managed の設定だけ。managed settings が `ANTHROPIC_CUSTOM_HEADERS` を決めている環境では、ユーザー設定の `customHeadersHelper` は無視される
- **Claude Desktop の構成や Enterprise Admin Console から接続先（プロバイダー）を受け取るセッションでは無視される**
- 今回の検証は偽ゲートウェイで、本物のゲートウェイ製品と組み合わせては試していない
