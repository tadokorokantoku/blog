// 深掘り記事の目次（src/components/DeepDiveToc.astro）。
// PC 幅では開いたまま右の列に貼り付け、いま読んでいる節（画面の上端を過ぎた最後の見出し）を強調する。
// スマホ幅では畳んでおき、項目を押したら閉じる
const WIDE = '(min-width: 64rem)';

let cleanup: (() => void) | undefined;

export function mountToc() {
  cleanup?.();
  cleanup = undefined;
  const nav = document.querySelector<HTMLElement>('.dd-toc');
  if (!nav) return;
  const box = nav.querySelector('details')!;
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('a[data-toc-id]')];
  const headings = links
    .map((a) => document.getElementById(a.dataset.tocId!))
    .filter((h): h is HTMLElement => h !== null);
  const wide = matchMedia(WIDE);

  // 見出しへ飛んだとき、固定エリア（タブ）と貼り付いた読み上げプレーヤーの下に出す
  const offset = () => {
    const masthead = document.querySelector('.site-masthead.is-sticky')?.getBoundingClientRect().height ?? 0;
    const player = document.querySelector('.dd-narration:not([data-state="idle"])')?.getBoundingClientRect().height ?? 0;
    return masthead + player + 16;
  };

  const layout = () => {
    box.open = wide.matches;
    const masthead = document.querySelector('.site-masthead.is-sticky')?.getBoundingClientRect().height ?? 0;
    document.documentElement.style.setProperty('--dd-toc-top', `${masthead + 24}px`);
    document.documentElement.style.setProperty('--dd-toc-offset', `${offset()}px`);
  };

  let frame = 0;
  const mark = () => {
    frame = 0;
    const line = offset() + 8;
    let active = 0;
    headings.forEach((h, i) => {
      if (h.getBoundingClientRect().top <= line) active = i;
    });
    links.forEach((a, i) => a.toggleAttribute('aria-current', i === active));
  };
  const onScroll = () => {
    frame ||= requestAnimationFrame(mark);
  };

  const onClick = (event: MouseEvent) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-toc-id]');
    if (!link) return;
    document.documentElement.style.setProperty('--dd-toc-offset', `${offset()}px`);
    if (!wide.matches) box.open = false;
  };

  layout();
  mark();
  wide.addEventListener('change', layout);
  window.addEventListener('scroll', onScroll, { passive: true });
  nav.addEventListener('click', onClick);
  cleanup = () => {
    wide.removeEventListener('change', layout);
    window.removeEventListener('scroll', onScroll);
    if (frame) cancelAnimationFrame(frame);
  };
}
