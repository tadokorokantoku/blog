// タグの絞り込みの状態は一覧（.news-list）の data-tag-filter に置く。
// チップ（NewsTagFilter）が書き、無限スクロール（NewsFeedList）が読み足した項目にも同じ絞り込みをかける

// 絞り込みを変えたら一覧に投げる。NewsFeedList が先頭から出し直す
export const FILTER_EVENT = 'news:filter';
// 一覧の末尾に項目を足したら document に投げる。NEW バッジや赤ペンが足された分にも付け直す
export const ITEMS_ADDED_EVENT = 'news:items-added';

export function setTagFilter(list: HTMLElement, tag: string | undefined, label: string | undefined) {
  if (tag === undefined) {
    delete list.dataset.tagFilter;
    delete list.dataset.tagLabel;
  } else {
    list.dataset.tagFilter = tag;
    list.dataset.tagLabel = label;
  }
  applyTagFilter(list, list.querySelectorAll<HTMLElement>(':scope > .news-item'));
  list.dispatchEvent(new CustomEvent(FILTER_EVENT));
}

export function applyTagFilter(list: HTMLElement, items: Iterable<HTMLElement>) {
  const tag = list.dataset.tagFilter;
  for (const item of items) item.hidden = tag !== undefined && item.dataset.tag !== tag;
}
