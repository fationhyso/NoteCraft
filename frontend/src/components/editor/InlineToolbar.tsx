import { Bold, Code, Highlighter, Italic, Link2, Strikethrough, Underline } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { escapeHtml } from '../../lib/utils';

/** The small formatting bar that appears over selected text inside the editor. */
export default function InlineToolbar() {
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    const update = () => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || !selection.rangeCount) { setRect(null); return; }
      const range = selection.getRangeAt(0);
      const host = (range.commonAncestorContainer instanceof HTMLElement ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement)?.closest('.block-text');
      if (!host || host.closest('.font-mono')) { setRect(null); return; }
      setRect(range.getBoundingClientRect());
    };
    document.addEventListener('selectionchange', update);
    return () => document.removeEventListener('selectionchange', update);
  }, []);

  if (!rect || rect.width === 0) return null;

  const run = (command: string, value?: string) => document.execCommand(command, false, value);
  const wrap = (tag: 'code' | 'mark') => {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const text = selection.toString();
    const parent = selection.getRangeAt(0).commonAncestorContainer.parentElement;
    if (parent?.tagName.toLowerCase() === tag) run('insertText', text); // toggle off
    else run('insertHTML', `<${tag}>${escapeHtml(text)}</${tag}>`);
  };
  const link = () => {
    const url = window.prompt('Link address', 'https://');
    if (url && /^(https?:|mailto:|\/)/i.test(url)) run('createLink', url);
  };

  const buttons = [
    { label: 'Bold', icon: Bold, action: () => run('bold') },
    { label: 'Italic', icon: Italic, action: () => run('italic') },
    { label: 'Underline', icon: Underline, action: () => run('underline') },
    { label: 'Strikethrough', icon: Strikethrough, action: () => run('strikeThrough') },
    { label: 'Inline code', icon: Code, action: () => wrap('code') },
    { label: 'Highlight', icon: Highlighter, action: () => wrap('mark') },
    { label: 'Link', icon: Link2, action: link },
  ];

  const top = Math.max(8, rect.top - 44);
  const left = Math.min(window.innerWidth - 270, Math.max(8, rect.left + rect.width / 2 - 130));

  return createPortal(
    <div className="fixed z-50 flex items-center gap-0.5 rounded-lg bg-float p-1 shadow-menu animate-fade-in" style={{ top, left }} onMouseDown={(event) => event.preventDefault()}>
      {buttons.map(({ label, icon: Icon, action }) => (
        <button key={label} className="icon-btn h-7 w-8" title={label} aria-label={label} onClick={action}><Icon size={15} /></button>
      ))}
    </div>,
    document.body,
  );
}
