// 「調査依頼」のダイアログの動き（src/components/DeepDiveRequest.astro）。
// ClientRouter で body ごと差し替わるので、ボタンやフォームには直接付けず document で受ける
import { forgetKey, saveKey, savedKey, sendDeepDiveRequest } from './deep-dive-request';

// 届いたあと、表示を読めるだけ待ってから閉じる
const CLOSE_AFTER_SENT_MS = 1600;

type Status = { kind: 'sending' | 'sent' | 'failed' } | { kind: 'key'; text: string };

const STATUS_TEXT = {
  sending: '送っている…',
  sent: '送ったで。調べ始めたら Orca に出る',
  failed: '送れなかった。少し待ってもう一度「送信」を押して',
} as const;

function parts(form: HTMLFormElement) {
  return {
    status: form.querySelector<HTMLElement>('.dd-request-status')!,
    send: form.querySelector<HTMLButtonElement>('.dd-request-send')!,
    keyRow: form.querySelector<HTMLElement>('.dd-request-key')!,
    keyInput: form.querySelector<HTMLInputElement>('.dd-request-key-input')!,
    forget: form.querySelector<HTMLButtonElement>('.dd-request-forget')!,
    text: form.querySelector<HTMLTextAreaElement>('.dd-request-text')!,
  };
}

function showStatus(form: HTMLFormElement, status: Status | null) {
  const { status: el, send } = parts(form);
  send.disabled = status?.kind === 'sending' || status?.kind === 'sent';
  send.textContent = status?.kind === 'sending' ? '送信中…' : '送信';
  el.hidden = status === null;
  el.dataset.kind = status?.kind ?? '';
  if (status === null) return el.replaceChildren();
  el.replaceChildren(status.kind === 'key' ? status.text : STATUS_TEXT[status.kind]);
}

// 合言葉を持っていれば欄を隠して「忘れる」を出す。持っていなければ逆
function syncKey(form: HTMLFormElement) {
  const { keyRow, keyInput, forget } = parts(form);
  const hasKey = savedKey() !== null;
  keyRow.hidden = hasKey;
  keyInput.required = !hasKey;
  forget.hidden = !hasKey;
  if (hasKey) keyInput.value = '';
}

document.addEventListener('click', (event) => {
  const target = event.target as Element;
  const open = target.closest?.('.dd-request-open');
  if (open) {
    const dialog = open.nextElementSibling;
    const form = dialog?.querySelector('form');
    if (dialog instanceof HTMLDialogElement && !dialog.open && form) {
      showStatus(form, null);
      syncKey(form);
      dialog.showModal();
    }
    return;
  }
  const forget = target.closest?.('.dd-request-forget');
  if (forget) {
    const form = forget.closest('form');
    forgetKey();
    if (form) {
      syncKey(form);
      showStatus(form, { kind: 'key', text: 'この端末の合言葉を忘れた。次に送るときにまた聞く' });
    }
    return;
  }
  // ::backdrop への click は <dialog> 自身が受け取る
  if (target instanceof HTMLDialogElement && target.classList.contains('dd-request')) target.close();
});

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.classList.contains('dd-request-form')) return;
  const submitter = (event as SubmitEvent).submitter as HTMLButtonElement | null;
  // やめる・× は method="dialog" のまま閉じるだけ
  if (submitter?.value !== 'send') return;
  event.preventDefault();
  const dialog = form.closest('dialog');
  const { text, keyInput } = parts(form);
  const request = text.value.trim();
  const stored = savedKey();
  const key = stored ?? keyInput.value;
  if (!dialog || !request || !key) return;

  showStatus(form, { kind: 'sending' });
  const result = await sendDeepDiveRequest(
    {
      request,
      // ローカルの dev サーバーで開いていても、依頼には本番の URL を書く（Base.astro が site から作る）
      page: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? location.href,
      title: document.title,
    },
    key,
  );
  if (result === 'forbidden') {
    // 合言葉が違う、または変わった。覚えていたものは捨てて聞き直す。依頼文は残す
    forgetKey();
    syncKey(form);
    keyInput.value = '';
    keyInput.focus();
    return showStatus(form, {
      kind: 'key',
      text: stored ? '合言葉が変わったみたい。入れ直して「送信」を押して' : '合言葉が違う',
    });
  }
  if (result === 'failed') return showStatus(form, { kind: 'failed' });
  if (!stored) saveKey(key);
  syncKey(form);
  showStatus(form, { kind: 'sent' });
  text.value = '';
  setTimeout(() => dialog.close(), CLOSE_AFTER_SENT_MS);
});

// Ctrl/Cmd + Enter でも送る（依頼文では Enter だけは改行）。合言葉の欄の Enter も送信にする
// （ふつうの Enter 送信だとフォームの先頭の × が押された扱いになり、閉じてしまう）
document.addEventListener('keydown', (event) => {
  const target = event.target as Element;
  if (event.key !== 'Enter' || !target.closest?.('.dd-request-form')) return;
  if (!(event.metaKey || event.ctrlKey) && !target.matches('.dd-request-key-input')) return;
  event.preventDefault();
  target.closest('form')?.querySelector<HTMLButtonElement>('.dd-request-send')?.click();
});
