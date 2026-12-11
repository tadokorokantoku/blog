（事実確認のサブエージェントに渡す依頼文。{{...}} を埋める。本文を書いていないエージェントに渡すこと）

Fact-check a Japanese technical article (an HTML fragment) against a research memo, raw logs and primary sources. Do NOT edit any files; report only, in Japanese, under 900 words.

- Article: {{リポジトリ}}/src/content/deep-dive/{{slug}}/article.html
- List-page metadata: {{リポジトリ}}/src/content/deep-dive/{{slug}}/meta.json（title と summary 3行も見る）
- Research memo (the only material the writer may use): {{メモのパス}}
- Raw logs: {{ログのフォルダ}}
- Primary sources: {{出典の URL と、取り方（`curl -sL <docs>.md`、`gh release view ...` など）}}。Open them yourself, including the ones used in the comparison section.
- 2回目以降は前の版も渡す: Previous version: {{前の HTML}}（diff で変わった行を重点的に）、Fix requests given to the writer: {{prompt-fix の「直してほしいこと」}}（各項目が直ったか 済/未 で）

Use the checklist in {{リポジトリ}}/.claude/skills/deep-dive-article/references/checklist.md. In particular:
1. Every number, version, date, count, header/env var name, quoted log line and error message matches the memo, raw logs and sources. <pre> blocks match the logs exactly.
2. No claims beyond the memo (invented facts, speculation about internals, future predictions). No overstatement (「完全に」, examples written as an exhaustive list).
3. 未確認 items are not presented as confirmed; 実測 and ドキュメント are not mixed up.
4. In the comparison, check the competitors' primary docs: is a feature described as unique actually shared?
5. Diagrams: read the CSS (keyframes, animation-delay, widths, left positions) and compute whether axis positions are proportional, colors mean the right thing (failure = --dd-ng), bar position and highlighted step line up in time, captions describe the actual animation, and the layout at 390px still matches the caption.
6. Source links are all in the memo's source list.

Output: a numbered list, each with a short quote (or element class), what is wrong, the correct fact and its basis (memo section / log file / URL), and a suggested direction for the fix. Then one line of areas checked and found correct. If there are no problems, say so plainly.
