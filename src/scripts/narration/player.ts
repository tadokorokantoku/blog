// 深掘り記事の読み上げ（src/components/DeepDiveNarration.astro）。
// <audio> を鳴らし、いま読んでいる段落の余白に印を付け（data-reading。見た目は magazine.css）、
// 読んでいる文をプレーヤーの字幕の帯に出す。本文の文字は書き換えない。
// 文の切り方は音声づくりと同じ segments.ts。並びと文字が narration.json と食い違うときは、音声だけ鳴らして印も字幕も出さない
import { bindSpaceToggle } from './space-key';
import { NARRATION_BLOCK, narrationRoots, narrationSegments, type NarrationSegment } from './segments';

type Timing = [text: string, start: number, end: number];

const RATE_KEY = 'dd-narration-rate';
// 手でスクロールしたら、しばらくは追従スクロールしない
const HANDS_OFF_MS = 4000;

let teardown: (() => void) | undefined;

export function stopNarration() {
  teardown?.();
  teardown = undefined;
}

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

function rangeOf({ pieces }: NarrationSegment): Range {
  const range = document.createRange();
  const first = pieces[0];
  const last = pieces[pieces.length - 1];
  range.setStart(first.node, first.start);
  range.setEnd(last.node, last.end);
  return range;
}

// 時刻 t に読んでいる文。文と文のあいだの間は、前の文のまま
function indexAt(timings: Timing[], t: number) {
  let lo = 0;
  let hi = timings.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (timings[mid][1] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function segmentAtPoint(segments: NarrationSegment[], x: number, y: number) {
  // caretPositionFromPoint の無い古い Safari は caretRangeFromPoint で
  const caret = document.caretPositionFromPoint?.(x, y);
  const fallback = caret ? null : document.caretRangeFromPoint?.(x, y);
  const node = caret ? caret.offsetNode : fallback?.startContainer;
  const offset = caret ? caret.offset : (fallback?.startOffset ?? 0);
  if (!(node instanceof Text)) return -1;
  return segments.findIndex(({ pieces }) => pieces.some((p) => p.node === node && p.start <= offset && offset <= p.end));
}

function readRate() {
  try {
    return Number(localStorage.getItem(RATE_KEY)) || 1;
  } catch {
    return 1;
  }
}

function saveRate(rate: number) {
  try {
    localStorage.setItem(RATE_KEY, String(rate));
  } catch {
    // 保存できなくても再生には困らない
  }
}

export function mountNarration() {
  const root = document.querySelector<HTMLElement>('.dd-narration');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = 'true';
  stopNarration();

  const audio = root.querySelector<HTMLAudioElement>('.dd-narration-audio')!;
  const play = root.querySelector<HTMLButtonElement>('.dd-narration-play')!;
  const seek = root.querySelector<HTMLInputElement>('.dd-narration-seek')!;
  const now = root.querySelector<HTMLElement>('.dd-narration-now')!;
  const rate = root.querySelector<HTMLSelectElement>('.dd-narration-rate')!;
  const line = root.querySelector<HTMLElement>('.dd-narration-line');
  const timings: Timing[] = JSON.parse(root.querySelector('.dd-narration-data')?.textContent ?? '[]');
  const segments = narrationSegments(narrationRoots(document));
  const synced =
    segments.length === timings.length &&
    segments.every((segment, i) => segment.text === timings[i][0]);
  if (!synced) {
    const at = segments.findIndex((segment, i) => segment.text !== timings[i]?.[0]);
    console.warn(`読み上げ: 本文と narration.json がずれている（${at} 文目）。ハイライトなしで再生する`);
  }

  let current = -1;
  let marked: Element | null = null;
  let handsOffUntil = 0;
  let seeking = false;
  // 上に貼り付いている固定エリアの高さ。雑誌のページは貼り付けないので 0
  const mastheadHeight = () => {
    const masthead = document.querySelector<HTMLElement>('.site-masthead.is-sticky');
    return masthead && getComputedStyle(masthead).position === 'sticky' ? masthead.getBoundingClientRect().height : 0;
  };

  const follow = (range: Range) => {
    if (Date.now() < handsOffUntil) return;
    const rect = range.getBoundingClientRect();
    const top = mastheadHeight() + root.offsetHeight;
    if (rect.top >= top + 8 && rect.bottom <= window.innerHeight * 0.8) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollBy({ top: rect.top - top - window.innerHeight * 0.15, behavior: reduce ? 'auto' : 'smooth' });
  };

  const paint = (index: number) => {
    if (!synced || index === current) return;
    current = index;
    const range = rangeOf(segments[index]);
    const block = segments[index].pieces[0].node.parentElement?.closest(NARRATION_BLOCK) ?? null;
    if (block !== marked) {
      marked?.removeAttribute('data-reading');
      block?.setAttribute('data-reading', '');
      marked = block;
    }
    if (line) line.textContent = segments[index].text;
    if (!audio.paused) follow(range);
  };

  const sync = () => {
    const t = audio.currentTime;
    now.textContent = clock(t);
    if (!seeking) seek.value = String(t);
    if (root.dataset.state !== 'idle') paint(indexAt(timings, t));
  };

  const setState = () => {
    root.dataset.state = audio.paused ? (audio.currentTime > 0 ? 'paused' : 'idle') : 'playing';
    play.setAttribute('aria-label', audio.paused ? '読み上げを再生' : '読み上げを一時停止');
    root.style.setProperty('--dd-narration-top', `${mastheadHeight()}px`);
  };

  const playFrom = (t: number) => {
    audio.currentTime = t;
    void audio.play();
  };

  const onClick = (event: MouseEvent) => {
    if (!synced || root.dataset.state === 'idle') return;
    const target = event.target as Element;
    if (target.closest('a, button, input, select, summary, label, .dd-narration')) return;
    if (!document.getSelection()?.isCollapsed) return;
    const index = segmentAtPoint(segments, event.clientX, event.clientY);
    if (index >= 0) playFrom(timings[index][1]);
  };

  const onHandScroll = () => {
    handsOffUntil = Date.now() + HANDS_OFF_MS;
  };

  const initialRate = readRate();
  if ([...rate.options].some((o) => Number(o.value) === initialRate)) rate.value = String(initialRate);
  audio.defaultPlaybackRate = audio.playbackRate = Number(rate.value);
  audio.preservesPitch = true;

  const toggle = () => (audio.paused ? void audio.play() : audio.pause());
  play.addEventListener('click', toggle);
  const unbindSpace = bindSpaceToggle(toggle);
  rate.addEventListener('change', () => {
    audio.defaultPlaybackRate = audio.playbackRate = Number(rate.value);
    saveRate(audio.playbackRate);
  });
  seek.addEventListener('input', () => {
    seeking = true;
    now.textContent = clock(Number(seek.value));
  });
  seek.addEventListener('change', () => {
    seeking = false;
    audio.currentTime = Number(seek.value);
  });
  audio.addEventListener('timeupdate', sync);
  audio.addEventListener('seeked', sync);
  for (const type of ['play', 'pause', 'ended']) audio.addEventListener(type, setState);
  audio.addEventListener('play', sync);
  document.addEventListener('click', onClick);
  window.addEventListener('wheel', onHandScroll, { passive: true });
  window.addEventListener('touchmove', onHandScroll, { passive: true });

  teardown = () => {
    audio.pause();
    marked?.removeAttribute('data-reading');
    unbindSpace();
    document.removeEventListener('click', onClick);
    window.removeEventListener('wheel', onHandScroll);
    window.removeEventListener('touchmove', onHandScroll);
  };
}
