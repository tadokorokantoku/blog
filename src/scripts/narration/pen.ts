// 読んでいる文の下半分に、黄色いマーカーで帯を引く。本文の DOM は書き換えず、記事の上に重ねた層（.dd-pen）に
// 行ごとの線を置き、左から右へ・上の行から順に伸ばす。prefers-reduced-motion では最初から引き終わった線を出す
const MIN_MS = 180;
const MAX_MS = 900;
// 文を読む時間のうち、線を引くのに使う割合（速度を上げて文が短くなっても、読み終わる前に引き終わる）
const SHARE = 0.5;

interface Line {
  left: number;
  right: number;
  bottom: number;
  height: number;
}

// Range の矩形を行ごとにまとめる（インラインの code などで1行が何個にも割れるため）
function linesOf(range: Range): Line[] {
  const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0).sort((a, b) => a.top - b.top);
  const lines: Line[] = [];
  for (const r of rects) {
    const line = lines.find((l) => Math.min(l.bottom, r.bottom) - Math.max(l.bottom - l.height, r.top) > Math.min(l.height, r.height) / 2);
    if (line) {
      line.left = Math.min(line.left, r.left);
      line.right = Math.max(line.right, r.right);
    } else {
      lines.push({ left: r.left, right: r.right, bottom: r.bottom, height: r.height });
    }
  }
  return lines;
}

export interface Pen {
  // seconds はこの文を読み上げる実時間（再生速度で割ったもの）
  draw(range: Range, seconds: number): void;
  destroy(): void;
}

export function createPen(host: HTMLElement): Pen {
  const layer = document.createElement('div');
  layer.className = 'dd-pen';
  layer.setAttribute('aria-hidden', 'true');
  host.append(layer);
  let range: Range | undefined;

  const render = (animate: boolean, seconds = 0) => {
    layer.replaceChildren();
    if (!range) return;
    const origin = host.getBoundingClientRect();
    const lines = linesOf(range);
    const total = Math.min(MAX_MS, Math.max(MIN_MS, seconds * 1000 * SHARE));
    const width = lines.reduce((sum, l) => sum + l.right - l.left, 0) || 1;
    let delay = 0;
    for (const l of lines) {
      const el = document.createElement('span');
      el.className = 'dd-pen-line';
      el.style.left = `${l.left - origin.left - 2}px`;
      // 文字の下から 4 割ほどに重ねる（矩形は字の上下の余白も含むので、下端から少し上げる）
      el.style.top = `${l.bottom - origin.top - l.height * 0.5}px`;
      el.style.height = `${l.height * 0.45}px`;
      el.style.width = `${l.right - l.left + 4}px`;
      layer.append(el);
      if (!animate) continue;
      const duration = (total * (l.right - l.left)) / width;
      el.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration, delay, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'backwards' });
      delay += duration;
    }
  };

  // 幅が変わって行の折り返しが変わったら、引き終わった線を引き直す
  const observer = new ResizeObserver(() => render(false));
  observer.observe(host);

  return {
    draw(next, seconds) {
      range = next;
      render(!matchMedia('(prefers-reduced-motion: reduce)').matches, seconds);
    },
    destroy() {
      observer.disconnect();
      layer.remove();
    },
  };
}
