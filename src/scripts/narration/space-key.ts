// 読み上げをスペースキーで再生・停止する（player.ts から使う）。
// 文字を打つ場所・開いているダイアログ・ボタンやチェックボックスなど、スペースに元から役目がある場所では手を出さない。
// 再生ボタンにフォーカスがあるときも、ボタン自身のクリックで一回だけ切り替わる

const NATIVE_SPACE = 'button, summary, select, textarea, [role="button"], [role="checkbox"], [role="radio"], [role="switch"], [role="menuitem"], [role="tab"], [role="option"]';

function spaceBelongsToTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  if (target.closest('dialog[open], [role="dialog"], [role="alertdialog"]')) return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  // range（再生位置のつまみなど）は、スペースに役目がないので切り替えに使ってよい
  if (target instanceof HTMLInputElement) return target.type !== 'range';
  return !!target.closest(NATIVE_SPACE);
}

// 外すための関数を返す
export function bindSpaceToggle(toggle: () => void) {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== ' ' || event.defaultPrevented || event.isComposing) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (spaceBelongsToTarget(event.target)) return;
    // ページスクロール（リンクや本文にフォーカスがあるとき）を止める。押しっぱなしでは切り替え続けない
    event.preventDefault();
    if (!event.repeat) toggle();
  };
  document.addEventListener('keydown', onKeyDown);
  return () => document.removeEventListener('keydown', onKeyDown);
}
