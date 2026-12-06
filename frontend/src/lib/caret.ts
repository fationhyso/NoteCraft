/** Caret helpers for the contentEditable blocks. */

function caretRange(): Range | null {
  const selection = window.getSelection();
  return selection && selection.rangeCount ? selection.getRangeAt(0) : null;
}

export function textBeforeCaret(element: HTMLElement) {
  const range = caretRange();
  if (!range || !element.contains(range.startContainer)) return '';
  const before = document.createRange();
  before.selectNodeContents(element);
  before.setEnd(range.startContainer, range.startOffset);
  return before.toString();
}

export function caretOffset(element: HTMLElement) {
  return textBeforeCaret(element).length;
}

export function selectionCollapsed() {
  return caretRange()?.collapsed ?? true;
}

export function caretAtStart(element: HTMLElement) {
  return selectionCollapsed() && textBeforeCaret(element).length === 0;
}

export function caretAtEnd(element: HTMLElement) {
  const range = caretRange();
  if (!range || !range.collapsed || !element.contains(range.endContainer)) return false;
  const after = document.createRange();
  after.selectNodeContents(element);
  after.setStart(range.endContainer, range.endOffset);
  return after.toString().length === 0;
}

/** Puts the caret at a character offset (or the start or end) of an element. */
export function setCaret(element: HTMLElement, at: number | 'start' | 'end') {
  element.focus({ preventScroll: true });
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  if (at === 'start' || at === 'end') {
    range.selectNodeContents(element);
    range.collapse(at === 'start');
  } else {
    let remaining = at;
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node: Node | null = walker.nextNode();
    let placed = false;
    while (node) {
      const length = node.textContent?.length ?? 0;
      if (remaining <= length) { range.setStart(node, remaining); placed = true; break; }
      remaining -= length;
      node = walker.nextNode();
    }
    if (!placed) { range.selectNodeContents(element); range.collapse(false); } else range.collapse(true);
  }
  selection.removeAllRanges();
  selection.addRange(range);
  const rect = element.getBoundingClientRect();
  if (rect.bottom > window.innerHeight || rect.top < 0) element.scrollIntoView({ block: 'nearest' });
}

/** Splits an element at the caret: it keeps what is before, and the HTML after is returned. */
export function splitAtCaret(element: HTMLElement): string {
  const range = caretRange();
  if (!range || !element.contains(range.startContainer)) return '';
  range.deleteContents();
  const after = document.createRange();
  after.selectNodeContents(element);
  after.setStart(range.endContainer, range.endOffset);
  const holder = document.createElement('div');
  holder.appendChild(after.extractContents());
  return cleanHtml(holder.innerHTML);
}

export const cleanHtml = (html: string) => (html === '<br>' || html.replace(/<(\w+)><\/\1>/g, '') === '' ? '' : html);

export function caretRect(): DOMRect | null {
  const range = caretRange();
  if (!range) return null;
  const rects = range.getClientRects();
  if (rects.length) return rects[rects.length - 1];
  const node = range.startContainer instanceof HTMLElement ? range.startContainer : range.startContainer.parentElement;
  return node?.getBoundingClientRect() ?? null;
}

/** Whether the caret is on the first (or last) visual line of an element. */
export function caretOnEdgeLine(element: HTMLElement, edge: 'first' | 'last') {
  const rect = caretRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) return true;
  const box = element.getBoundingClientRect();
  const line = parseFloat(getComputedStyle(element).lineHeight) || 22;
  return edge === 'first' ? rect.top - box.top < line * 0.8 : box.bottom - rect.bottom < line * 0.8;
}

/** Removes the `count` characters just before the caret (the typed "/query"). */
export function deleteBeforeCaret(count: number) {
  const range = caretRange();
  if (!range || count <= 0) return;
  const node = range.startContainer;
  if (node.nodeType === Node.TEXT_NODE && range.startOffset >= count) {
    const remove = document.createRange();
    remove.setStart(node, range.startOffset - count);
    remove.setEnd(node, range.startOffset);
    remove.deleteContents();
  }
}
