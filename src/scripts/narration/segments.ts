// 深掘り記事の読み上げの単位（文）を、ページの DOM から取り出す。
// ページ（ハイライト・クリックで頭出し）と scripts/deep-dive-audio（音声づくり）が同じこの関数を使い、
// 両者の文の並びが一致していることを text で突き合わせる。
// 音声づくりの側は node の stripTypeScriptTypes で型を外してブラウザに流し込むので、
// ここには import を書かない・型を外せば動く書き方だけにする。

export type NarrationPause = 'sentence' | 'block' | 'heading';

export interface NarrationPiece {
  node: Text;
  start: number;
  end: number;
}

export interface NarrationSegment {
  // 画面の文字（空白を詰めたもの）。タイミング JSON の text と一字ずつ比べる
  text: string;
  // エンジンに渡す文字。かっこ書き（（）と ()）と実測/引用の印は読まない。インラインの <code> は記号を間引き、長いものは読まない
  spoken: string;
  // この文のあとに置く間
  pause: NarrationPause;
  pieces: NarrationPiece[];
}

// 読む要素。ブロックの中の文字だけを読み、ブロックの外（図の箱など）は読まない
export const NARRATION_BLOCK = 'h1, h2, h3, h4, p, li';
const BLOCK = NARRATION_BLOCK;
// 読まないもの: 図（キャプション込み）、コードやログ、畳んだ全文、表
const SKIP = 'figure, pre, details, table, style, script, svg, [data-narration-skip]';
const TAG = '.dd-tag';
// この見出しから後ろ（出典のリスト）は読まない
const SOURCES = /^出典/;
const SENTENCE_END = /[。！？]+[」』）)]*/g;
const CODE_MAX = 48;

// 読む範囲。雑誌の特集（.mg-feature）は特集の中を頭から、data-narration-skip の付いた所（クレジット・出典・図鑑の札など）を飛ばして読む。
// 特集でない記事（.dd-article）は本文の最初の h2（「これはどういうものか」）から「出典」の見出しの前まで
export function narrationRoots(doc: Document): Element[] {
  const article = doc.querySelector('.mg-feature') ?? doc.querySelector('.dd-article');
  return article ? [article] : [];
}

type PieceKind = 'text' | 'code' | 'tag';

function speak(text: string, kind: PieceKind): string {
  if (kind === 'tag') return '';
  if (kind === 'text') return text;
  // JSON や長いコマンドは読まない（記号だらけで聞いても分からない）
  if (text.trim().length > CODE_MAX || /[{}]/.test(text)) return '';
  return text.replace(/[{}"'`<>=;()[\]/_:]+/g, ' ');
}

// かっこ書きを中身ごと落とす。入れ子は内側から。文をまたいで閉じていないかっこは、開きから文の終わりまで落とす
function dropParens(text: string): string {
  let out = text;
  for (let prev = ''; prev !== out; ) {
    prev = out;
    out = out.replace(/[（(][^（()）]*[）)]/g, ' ');
  }
  return out.replace(/[（(].*$/, ' ').replace(/^[^（(]*[）)]/, ' ');
}

function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

interface Run {
  block: Element;
  pieces: { node: Text; kind: PieceKind }[];
}

function runsOf(root: Element): Run[] {
  const feature = root.classList.contains('mg-feature');
  const headings = feature ? [] : [...root.querySelectorAll('h2')];
  const first = headings[0];
  const sources = headings.find((h) => SOURCES.test(squash(h.textContent ?? '')));
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const runs: Run[] = [];
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement;
    if (!parent || parent.closest(SKIP)) continue;
    if (first && first.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING) continue;
    if (sources && (sources === parent.closest('h2') || sources.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) {
      continue;
    }
    const block = parent.closest(BLOCK);
    if (!block || !root.contains(block)) continue;
    const last = runs.at(-1);
    const kind: PieceKind = parent.closest(TAG) ? 'tag' : parent.closest('code') ? 'code' : 'text';
    const piece = { node, kind };
    if (last && last.block === block) last.pieces.push(piece);
    else runs.push({ block, pieces: [piece] });
  }
  return runs;
}

// 1つのブロックの文字を文に切る。文の境目は 。！？（閉じ括弧ごと）の直後
function sentencesOf(run: Run): NarrationSegment[] {
  const full = run.pieces.map(({ node }) => node.data).join('');
  const cuts = [0, ...[...full.matchAll(SENTENCE_END)].map((m) => (m.index ?? 0) + m[0].length), full.length];
  const segments: NarrationSegment[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [from, to] = [cuts[i], cuts[i + 1]];
    if (!squash(full.slice(from, to))) continue;
    const pieces: NarrationPiece[] = [];
    let spoken = '';
    let offset = 0;
    // 印の説明の文（「実測 は自分で…」）は、印を読まないので文ごと読まない
    let legend = false;
    let afterTag = false;
    for (const { node, kind } of run.pieces) {
      const start = Math.max(from - offset, 0);
      const end = Math.min(to - offset, node.data.length);
      if (start < end) {
        pieces.push({ node, start, end });
        const part = node.data.slice(start, end);
        if (afterTag && kind === 'text' && /^\s*は/.test(part)) legend = true;
        if (kind !== 'tag' || part.trim()) afterTag = kind === 'tag';
        spoken += speak(part, kind);
      }
      offset += node.data.length;
    }
    if (legend) spoken = '';
    segments.push({ text: squash(full.slice(from, to)), spoken: squash(dropParens(spoken)), pause: 'sentence', pieces });
  }
  const last = segments.at(-1);
  if (last) last.pause = /^H\d$/.test(run.block.tagName) ? 'heading' : 'block';
  return segments;
}

export function narrationSegments(roots: Element[]): NarrationSegment[] {
  return roots.flatMap((root) => runsOf(root).flatMap(sentencesOf)).filter((s) => s.spoken !== '');
}
