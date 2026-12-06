import { ArrowDown, ArrowUp, Check, ChevronRight, Copy, ExternalLink, GripVertical, Image as ImageIcon, Plus, Repeat2, Replace, Trash2 } from 'lucide-react';
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { pageTitle, usePages } from '../../context/PagesContext';
import { useToast } from '../../context/ToastContext';
import { uploadImage } from '../../lib/api';
import {
  caretAtEnd, caretAtStart, caretOffset, caretOnEdgeLine, caretRect, cleanHtml, deleteBeforeCaret, setCaret, splitAtCaret, textBeforeCaret,
} from '../../lib/caret';
import { cn, escapeHtml, htmlToText, modKey, safeImage, sanitize, uid } from '../../lib/utils';
import type { Block, BlockType } from '../../types';
import DatabaseView from '../database/DatabaseView';
import ImagePicker from '../ImagePicker';
import PageIcon from '../PageIcon';
import { EmojiPicker, MenuItem, Popover, type Anchor } from '../ui';
import InlineToolbar from './InlineToolbar';
import { listTypes, markdownShortcuts, matchSlash, placeholders, textTypes, turnIntoItems, type SlashItem } from './blockTypes';

type Focus = { id: string; at: number | 'start' | 'end' };

interface SlashState { blockId: string; anchor: Anchor; query: string; index: number; typed: boolean }

export const newBlock = (type: BlockType = 'p', extra: Partial<Block> = {}): Block => ({ id: uid(), type, text: '', ...extra });

/**
 * The block editor. Each text block is its own contentEditable element; the
 * list of blocks is owned by the page, which saves it.
 */
export default function Editor({ pageId, blocks, onChange, onExitTop }: {
  pageId: number;
  blocks: Block[];
  onChange: (blocks: Block[]) => void;
  /** Arrow-up from the first block goes back to the title. */
  onExitTop?: () => void;
}) {
  const { create, createDatabase, trash, pages } = usePages();
  const navigate = useNavigate();
  const elements = useRef(new Map<string, HTMLElement>());
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const focusNext = useRef<Focus | null>(null);
  const [slash, setSlash] = useState<SlashState | null>(null);
  const [menu, setMenu] = useState<{ id: string; anchor: Anchor } | null>(null);
  const [drag, setDrag] = useState<{ id: string; over?: string; where?: 'before' | 'after' } | null>(null);
  /** An image block whose picker is open (it opens by itself when the block is made). */
  const [picking, setPicking] = useState<{ id: string; anchor: Anchor } | null>(null);
  const [fileDrop, setFileDrop] = useState<{ over: string; where: 'before' | 'after' } | null>(null);
  const { toast } = useToast();

  const commit = useCallback((next: Block[], focus?: Focus) => {
    if (focus) focusNext.current = focus;
    blocksRef.current = next;
    onChange(next);
  }, [onChange]);

  useLayoutEffect(() => {
    const focus = focusNext.current;
    if (!focus) return;
    const element = elements.current.get(focus.id);
    if (element) { setCaret(element, focus.at); focusNext.current = null; }
  });

  const patch = useCallback((id: string, changes: Partial<Block>, focus?: Focus) => {
    commit(blocksRef.current.map((block) => (block.id === id ? { ...block, ...changes } : block)), focus);
  }, [commit]);

  const insertAfter = useCallback((id: string | null, block: Block, focus = true) => {
    const list = blocksRef.current;
    const index = id ? list.findIndex((b) => b.id === id) : list.length - 1;
    const next = [...list.slice(0, index + 1), block, ...list.slice(index + 1)];
    commit(next, focus ? { id: block.id, at: 'start' } : undefined);
  }, [commit]);

  const remove = useCallback((id: string, focus?: Focus) => {
    const next = blocksRef.current.filter((b) => b.id !== id);
    commit(next.length ? next : [newBlock()], focus ?? (next.length ? undefined : undefined));
  }, [commit]);

  // Which blocks are hidden under a closed toggle, and each numbered item's number.
  const layout = useMemo(() => {
    const hidden = new Set<string>();
    const numbers = new Map<string, number>();
    let closedAt: number | null = null;
    const counters: number[] = [];
    for (const block of blocks) {
      const indent = block.indent ?? 0;
      if (closedAt !== null && indent > closedAt) { hidden.add(block.id); continue; }
      closedAt = block.type === 'toggle' && !block.open ? indent : null;
      counters.length = indent + 1;
      if (block.type === 'number') { counters[indent] = (counters[indent] ?? 0) + 1; numbers.set(block.id, counters[indent]); } else counters[indent] = 0;
    }
    return { hidden, numbers };
  }, [blocks]);

  const visible = useMemo(() => blocks.filter((b) => !layout.hidden.has(b.id)), [blocks, layout]);

  const neighbour = (id: string, step: -1 | 1, textOnly = true) => {
    const list = blocksRef.current.filter((b) => !layout.hidden.has(b.id));
    let index = list.findIndex((b) => b.id === id) + step;
    while (index >= 0 && index < list.length) {
      if (!textOnly || textTypes.includes(list[index].type)) return list[index];
      index += step;
    }
    return undefined;
  };

  /** Applies a slash command or a "turn into" choice to a block. */
  const applyItem = useCallback(async (item: SlashItem, blockId: string, removeChars: number) => {
    const element = elements.current.get(blockId);
    if (element && removeChars) { deleteBeforeCaret(removeChars); }
    const html = element ? cleanHtml(element.innerHTML) : '';
    const current = blocksRef.current.find((b) => b.id === blockId);
    if (!current) return;
    const empty = !htmlToText(html).trim();
    setSlash(null);

    if (item.type === 'page' || item.type === 'database' || item.type === 'divider' || item.type === 'image') {
      let block: Block;
      if (item.type === 'image') {
        block = { id: uid(), type: 'image', text: '', width: 100 };
      } else if (item.type === 'page') {
        const page = await create({ parent_id: pageId });
        block = { id: uid(), type: 'page', pageId: page.id };
      } else if (item.type === 'database') {
        const db = await createDatabase(pageId, item.view);
        block = { id: uid(), type: 'database', pageId: db.id };
      } else block = { id: uid(), type: 'divider' };
      const list = blocksRef.current.map((b) => (b.id === blockId ? { ...b, text: html } : b));
      const index = list.findIndex((b) => b.id === blockId);
      const trailing = newBlock('p', { indent: current.indent });
      const next = empty
        ? [...list.slice(0, index), block, ...(index === list.length - 1 ? [trailing] : []), ...list.slice(index + 1)]
        : [...list.slice(0, index + 1), block, ...list.slice(index + 1)];
      commit(next, item.type === 'divider' ? { id: next[next.indexOf(block) + 1]?.id ?? block.id, at: 'start' } : undefined);
      if (item.type === 'page') navigate(`/p/${block.pageId}`);
      if (item.type === 'image') {
        (document.activeElement as HTMLElement | null)?.blur?.();
        // Opened once the new block is on screen, under it.
        window.setTimeout(() => {
          const row = document.querySelector(`[data-block-id="${block.id}"]`);
          if (row) setPicking({ id: block.id, anchor: row.getBoundingClientRect() });
        }, 0);
      }
      return;
    }
    if (empty || current.type === item.type) {
      patch(blockId, { type: item.type, text: html, checked: false, open: item.type === 'toggle' ? true : undefined, icon: item.type === 'callout' ? current.icon ?? '💡' : current.icon }, { id: blockId, at: 'end' });
    } else {
      const list = blocksRef.current.map((b) => (b.id === blockId ? { ...b, text: html } : b));
      commit(list);
      insertAfter(blockId, newBlock(item.type, { indent: current.indent, icon: item.type === 'callout' ? '💡' : undefined, open: item.type === 'toggle' ? true : undefined }));
    }
  }, [commit, create, createDatabase, insertAfter, navigate, pageId, patch]);

  const slashResults = useMemo(() => (slash ? matchSlash(slash.query) : []), [slash]);

  const onInput = useCallback((block: Block, element: HTMLElement) => {
    let html = cleanHtml(element.innerHTML);
    if (!html && element.innerHTML) element.innerHTML = '';
    // Markdown shortcuts at the very start of a plain block.
    if (block.type === 'p' || (block.type !== 'code' && textTypes.includes(block.type))) {
      const text = element.textContent ?? '';
      const match = /^(\S{1,3})[\s ]/.exec(text);
      if (match && textBeforeCaret(element).length === match[0].length) {
        const rule = markdownShortcuts.find(([pattern]) => pattern.test(match[1]));
        if (rule && (block.type === 'p' || rule[1] !== block.type)) {
          html = html.replace(/^(?:[^<\s]{1,3})(?:\s|&nbsp;)/, '');
          element.innerHTML = html;
          patch(block.id, { type: rule[1], text: html, checked: false, open: rule[1] === 'toggle' ? true : undefined }, { id: block.id, at: 'start' });
          return;
        }
      }
      if (/^---$/.test(text) && block.type === 'p') {
        const list = blocksRef.current;
        const index = list.findIndex((b) => b.id === block.id);
        const after = newBlock('p');
        commit([...list.slice(0, index), { id: block.id, type: 'divider' }, after, ...list.slice(index + 1)], { id: after.id, at: 'start' });
        return;
      }
    }
    // The slash menu follows what is typed after "/".
    const before = textBeforeCaret(element);
    const slashMatch = /(?:^|\s)\/([\w -]{0,24})$/.exec(before);
    if (slashMatch && block.type !== 'code') {
      const rect = caretRect();
      setSlash((current) => ({
        blockId: block.id, query: slashMatch[1], index: current?.blockId === block.id && current.query === slashMatch[1] ? current.index : 0, typed: true,
        anchor: current?.blockId === block.id && current.typed ? current.anchor : rect ?? element.getBoundingClientRect(),
      }));
    } else setSlash((current) => (current?.blockId === block.id && current.typed ? null : current));
    commit(blocksRef.current.map((b) => (b.id === block.id ? { ...b, text: html } : b)));
  }, [commit, patch]);

  const onKeyDown = useCallback((event: KeyboardEvent<HTMLElement>, block: Block) => {
    const element = event.currentTarget;
    const list = blocksRef.current;
    const index = list.findIndex((b) => b.id === block.id);
    const indent = block.indent ?? 0;

    if (slash && slash.blockId === block.id) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setSlash({ ...slash, index: (slash.index + step + slashResults.length) % Math.max(1, slashResults.length) });
        return;
      }
      if ((event.key === 'Enter' || event.key === 'Tab') && slashResults.length) {
        event.preventDefault();
        void applyItem(slashResults[slash.index] ?? slashResults[0], block.id, slash.typed ? slash.query.length + 1 : 0);
        return;
      }
      if (event.key === 'Escape') { event.preventDefault(); setSlash(null); return; }
    }

    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key === 'Enter') {
      event.preventDefault();
      if (block.type === 'todo') patch(block.id, { checked: !block.checked });
      if (block.type === 'toggle') patch(block.id, { open: !block.open });
      return;
    }
    if (mod && event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      const target = index + (event.key === 'ArrowUp' ? -1 : 1);
      if (target < 0 || target >= list.length) return;
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      commit(next, { id: block.id, at: caretOffset(element) });
      return;
    }
    if (mod && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      insertAfter(block.id, { ...block, id: uid(), text: cleanHtml(element.innerHTML) });
      return;
    }

    switch (event.key) {
      case 'Enter': {
        if (event.shiftKey) return;
        if (block.type === 'code') { event.preventDefault(); document.execCommand('insertText', false, '\n'); return; }
        event.preventDefault();
        const isEmpty = !(element.textContent ?? '').length;
        if (isEmpty && listTypes.includes(block.type)) {
          if (indent > 0) patch(block.id, { indent: indent - 1 }, { id: block.id, at: 'start' });
          else patch(block.id, { type: 'p', checked: false }, { id: block.id, at: 'start' });
          return;
        }
        const atStart = caretAtStart(element) && !isEmpty;
        if (atStart) {
          // Enter at the start pushes the block down, leaving an empty one above.
          const above = newBlock(listTypes.includes(block.type) ? block.type : 'p', { indent });
          commit([...list.slice(0, index), above, ...list.slice(index)], { id: block.id, at: 'start' });
          return;
        }
        const after = splitAtCaret(element);
        const before = cleanHtml(element.innerHTML);
        const childOfToggle = block.type === 'toggle' && block.open;
        const type: BlockType = childOfToggle ? 'p' : listTypes.includes(block.type) ? block.type : 'p';
        const created = newBlock(type, { text: after, indent: childOfToggle ? indent + 1 : indent, open: type === 'toggle' ? true : undefined });
        const next = list.map((b) => (b.id === block.id ? { ...b, text: before } : b));
        next.splice(index + 1, 0, created);
        commit(next, { id: created.id, at: 'start' });
        return;
      }
      case 'Backspace': {
        if (!caretAtStart(element)) return;
        event.preventDefault();
        if (block.type !== 'p') { patch(block.id, { type: 'p', checked: false }, { id: block.id, at: 'start' }); return; }
        if (indent > 0) { patch(block.id, { indent: indent - 1 }, { id: block.id, at: 'start' }); return; }
        const previous = neighbour(block.id, -1, false);
        if (!previous) return;
        const html = cleanHtml(element.innerHTML);
        if (!textTypes.includes(previous.type)) {
          if (previous.type === 'divider') commit(list.filter((b) => b.id !== previous.id), { id: block.id, at: 'start' });
          else if (!html) { const target = neighbour(previous.id, -1); remove(block.id, target ? { id: target.id, at: 'end' } : undefined); }
          return;
        }
        const join = htmlToText(previous.text).length;
        commit(
          list.filter((b) => b.id !== block.id).map((b) => (b.id === previous.id ? { ...b, text: cleanHtml((b.text ?? '') + html) } : b)),
          { id: previous.id, at: join },
        );
        return;
      }
      case 'Delete': {
        if (!caretAtEnd(element)) return;
        const next = neighbour(block.id, 1);
        if (!next || next !== list[index + 1]) return;
        event.preventDefault();
        const at = (element.textContent ?? '').length;
        commit(list.filter((b) => b.id !== next.id).map((b) => (b.id === block.id ? { ...b, text: cleanHtml(element.innerHTML + (next.text ?? '')) } : b)), { id: block.id, at });
        return;
      }
      case 'Tab': {
        event.preventDefault();
        if (event.shiftKey) { if (indent > 0) patch(block.id, { indent: indent - 1 }, { id: block.id, at: caretOffset(element) }); return; }
        const previous = list[index - 1];
        if (previous && indent <= (previous.indent ?? 0)) patch(block.id, { indent: indent + 1 }, { id: block.id, at: caretOffset(element) });
        return;
      }
      case 'ArrowUp': case 'ArrowLeft': {
        const edge = event.key === 'ArrowUp' ? caretOnEdgeLine(element, 'first') : caretAtStart(element);
        if (!edge || event.shiftKey) return;
        const previous = neighbour(block.id, -1);
        event.preventDefault();
        if (previous) { const target = elements.current.get(previous.id); if (target) setCaret(target, event.key === 'ArrowUp' ? Math.min(caretOffset(element), (target.textContent ?? '').length) : 'end'); }
        else onExitTop?.();
        return;
      }
      case 'ArrowDown': case 'ArrowRight': {
        const edge = event.key === 'ArrowDown' ? caretOnEdgeLine(element, 'last') : caretAtEnd(element);
        if (!edge || event.shiftKey) return;
        const next = neighbour(block.id, 1);
        if (!next) return;
        event.preventDefault();
        const target = elements.current.get(next.id);
        if (target) setCaret(target, event.key === 'ArrowDown' ? Math.min(caretOffset(element), (target.textContent ?? '').length) : 'start');
        return;
      }
      case 'Escape': element.blur(); return;
    }
  }, [slash, slashResults, applyItem, patch, commit, insertAfter, remove, onExitTop, layout]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Uploads image files and puts them in image blocks after the given block. */
  const insertImages = useCallback(async (files: File[], afterId: string | null | 'start') => {
    const images = files.filter((file) => file.type.startsWith('image/'));
    if (!images.length) return false;
    const placeholders = images.map(() => ({ id: uid(), type: 'image' as const, text: '', width: 100, src: '' }));
    let list = blocksRef.current;
    const index = afterId === 'start' ? -1 : afterId ? list.findIndex((b) => b.id === afterId) : list.length - 1;
    const current = index >= 0 ? list[index] : undefined;
    // An empty text line is replaced rather than left behind.
    const replace = current && textTypes.includes(current.type) && !htmlToText(current.text).trim() && current.type === 'p';
    list = [...list.slice(0, replace ? index : index + 1), ...placeholders, ...list.slice(index + 1)];
    if (!list.slice(list.indexOf(placeholders[placeholders.length - 1]) + 1).length) list.push(newBlock());
    commit(list);
    await Promise.all(images.map(async (file, i) => {
      try {
        const src = await uploadImage(file);
        commit(blocksRef.current.map((b) => (b.id === placeholders[i].id ? { ...b, src } : b)));
      } catch (error) {
        toast(error instanceof Error ? error.message : 'Upload failed', 'error');
        commit(blocksRef.current.filter((b) => b.id !== placeholders[i].id));
      }
    }));
    return true;
  }, [commit, toast]);

  const onPaste = useCallback((event: React.ClipboardEvent<HTMLElement>, block: Block) => {
    const files = Array.from(event.clipboardData.files ?? []);
    if (files.some((file) => file.type.startsWith('image/'))) {
      event.preventDefault();
      const element = elements.current.get(block.id);
      if (element) commit(blocksRef.current.map((b) => (b.id === block.id ? { ...b, text: cleanHtml(element.innerHTML) } : b)));
      void insertImages(files, block.id);
      return;
    }
    const text = event.clipboardData.getData('text/plain');
    if (!text) return;
    event.preventDefault();
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    if (lines.length === 1 || block.type === 'code') { document.execCommand('insertText', false, text); return; }
    document.execCommand('insertText', false, lines[0]);
    const element = elements.current.get(block.id);
    const html = element ? cleanHtml(element.innerHTML) : block.text;
    const created = lines.slice(1).filter((line, i, all) => line.trim() || i < all.length - 1).map((line) => {
      const match = /^(\s*)(#{1,3}|[-*+]|\d+[.)]|\[[ xX]?\]|>|")\s+(.*)$/.exec(line);
      const indent = Math.min(4, Math.floor((match?.[1] ?? /^\s*/.exec(line)![0]).length / 2));
      if (!match) return newBlock('p', { text: escapeHtml(line.trim()), indent });
      const [, , marker, rest] = match;
      const checkbox = /^\[([ xX]?)\]$/.exec(marker);
      const rule = checkbox ? 'todo' : marker.startsWith('#') ? (['h1', 'h2', 'h3'] as const)[marker.length - 1] : /^\d/.test(marker) ? 'number' : marker === '>' ? 'quote' : marker === '"' ? 'quote' : 'bullet';
      return newBlock(rule, { text: escapeHtml(rest), indent, checked: checkbox ? checkbox[1].toLowerCase() === 'x' : undefined });
    });
    const list = blocksRef.current.map((b) => (b.id === block.id ? { ...b, text: html } : b));
    const index = list.findIndex((b) => b.id === block.id);
    list.splice(index + 1, 0, ...created);
    commit(list, created.length ? { id: created[created.length - 1].id, at: 'end' } : undefined);
  }, [commit, insertImages]);

  // Drag and drop with the ⋮⋮ handle.
  const onDragOver = (event: DragEvent, id: string) => {
    if (!drag && event.dataTransfer.types.includes('Files')) {
      // Image files dragged in from outside the browser.
      event.preventDefault();
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      const where = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      setFileDrop((current) => (current?.over === id && current.where === where ? current : { over: id, where }));
      return;
    }
    if (!drag) return;
    event.preventDefault();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const where = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    if (drag.over !== id || drag.where !== where) setDrag({ ...drag, over: id, where });
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    if (!drag && event.dataTransfer.files.length) return; // Handled by dropFiles, on the editor.
    if (!drag?.over || drag.over === drag.id) { setDrag(null); return; }
    const list = blocksRef.current;
    const moving = list.find((b) => b.id === drag.id)!;
    // A block moves with whatever is nested under it.
    const start = list.indexOf(moving);
    let end = start + 1;
    while (end < list.length && (list[end].indent ?? 0) > (moving.indent ?? 0)) end++;
    const group = list.slice(start, end);
    if (group.some((b) => b.id === drag.over)) { setDrag(null); return; }
    const rest = [...list.slice(0, start), ...list.slice(end)];
    let at = rest.findIndex((b) => b.id === drag.over) + (drag.where === 'after' ? 1 : 0);
    if (drag.where === 'after') { const target = rest[at - 1]; while (at < rest.length && (rest[at].indent ?? 0) > (target.indent ?? 0)) at++; }
    const shift = (rest[at - 1]?.indent ?? 0) - (moving.indent ?? 0);
    const moved = shift < 0 ? group.map((b) => ({ ...b, indent: Math.max(0, (b.indent ?? 0) + shift) })) : group;
    commit([...rest.slice(0, at), ...moved, ...rest.slice(at)]);
    setDrag(null);
  };

  // Image files dropped anywhere on the page go after the block they were dropped on.
  const dropFiles = (event: DragEvent) => {
    if (drag || !event.dataTransfer.files.length) return;
    event.preventDefault();
    const target = fileDrop;
    setFileDrop(null);
    const list = blocksRef.current;
    const at = target ? list.findIndex((b) => b.id === target.over) - (target.where === 'before' ? 1 : 0) : list.length - 1;
    void insertImages(Array.from(event.dataTransfer.files), !target ? null : at >= 0 ? list[at].id : 'start').then((done) => {
      if (!done) toast('Only images can be dropped into a page', 'error');
    });
  };

  const menuBlock = menu ? blocks.find((b) => b.id === menu.id) : undefined;

  return (
    <div className="pb-[30vh]" onDragEnd={() => setDrag(null)}
      onDragOver={(e) => { if (!drag && e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
      onDrop={dropFiles}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFileDrop(null); }}>
      {visible.map((block) => (
        <BlockRow
          key={block.id}
          block={block}
          number={layout.numbers.get(block.id)}
          register={(element) => { if (element) elements.current.set(block.id, element); else elements.current.delete(block.id); }}
          onInput={onInput}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onPatch={patch}
          onAdd={(anchor) => {
            const created = newBlock('p', { indent: block.indent });
            insertAfter(block.id, created);
            setSlash({ blockId: created.id, anchor, query: '', index: 0, typed: false });
          }}
          onHandle={(anchor) => setMenu({ id: block.id, anchor })}
          dragState={drag?.id === block.id ? 'dragging' : drag?.over === block.id ? drag.where : fileDrop?.over === block.id ? fileDrop.where : undefined}
          onPickImage={(anchor) => setPicking({ id: block.id, anchor })}
          onDragStart={() => setDrag({ id: block.id })}
          onDragOver={(event) => onDragOver(event, block.id)}
          onDrop={onDrop}
          pageTitle={block.pageId ? pageTitle(pages[block.pageId]) : ''}
        />
      ))}
      <div
        className="h-24 cursor-text"
        onClick={() => {
          const last = blocksRef.current[blocksRef.current.length - 1];
          if (last && textTypes.includes(last.type) && !htmlToText(last.text) && !layout.hidden.has(last.id)) {
            const element = elements.current.get(last.id); if (element) setCaret(element, 'start');
          } else insertAfter(null, newBlock());
        }}
      />
      <InlineToolbar />

      {slash && (
        <Popover anchor={slash.anchor} onClose={() => setSlash(null)} className="max-h-[340px] w-[300px] overflow-y-auto scroll-thin">
          {slashResults.length ? (['Basic blocks', 'Media', 'Database'] as const).map((group) => {
            const items = slashResults.filter((item) => item.group === group);
            if (!items.length) return null;
            return (
              <div key={group}>
                <div className="menu-label">{group}</div>
                {items.map((item) => {
                  const i = slashResults.indexOf(item);
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      ref={(el) => { if (i === slash.index) el?.scrollIntoView({ block: 'nearest' }); }}
                      className={cn('menu-item h-auto py-1', i === slash.index && 'is-active')}
                      onMouseEnter={() => setSlash({ ...slash, index: i })}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => void applyItem(item, slash.blockId, slash.typed ? slash.query.length + 1 : 0)}
                    >
                      <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-md border border-line bg-paper"><Icon size={18} /></span>
                      <span className="min-w-0">
                        <span className="block text-[14px] text-ink">{item.label}</span>
                        <span className="block truncate text-[12px] text-ink-faint">{item.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          }) : <div className="px-2 py-1.5 text-[14px] text-ink-faint">No results</div>}
        </Popover>
      )}

      {picking && (
        <ImagePicker anchor={picking.anchor} onClose={() => setPicking(null)}
          onPick={(src) => patch(picking.id, { src })} />
      )}

      {menu && menuBlock && (
        <BlockMenu
          onReplaceImage={menuBlock.type === 'image' ? () => setPicking({ id: menuBlock.id, anchor: menu.anchor }) : undefined}
          anchor={menu.anchor}
          block={menuBlock}
          onClose={() => setMenu(null)}
          onDelete={() => {
            if ((menuBlock.type === 'page' || menuBlock.type === 'database') && menuBlock.pageId && pages[menuBlock.pageId]?.parent_id === pageId) void trash(menuBlock.pageId);
            remove(menuBlock.id);
          }}
          onDuplicate={() => insertAfter(menuBlock.id, { ...menuBlock, id: uid() }, false)}
          onMove={(step) => {
            const list = [...blocksRef.current];
            const i = list.findIndex((b) => b.id === menuBlock.id);
            const j = i + step;
            if (j < 0 || j >= list.length) return;
            [list[i], list[j]] = [list[j], list[i]];
            commit(list);
          }}
          onTurnInto={(type) => patch(menuBlock.id, { type, open: type === 'toggle' ? true : undefined, icon: type === 'callout' ? menuBlock.icon ?? '💡' : menuBlock.icon }, { id: menuBlock.id, at: 'end' })}
        />
      )}
    </div>
  );
}

function BlockMenu({ anchor, block, onClose, onDelete, onDuplicate, onMove, onTurnInto, onReplaceImage }: {
  anchor: Anchor; block: Block; onClose: () => void; onDelete: () => void; onDuplicate: () => void; onMove: (step: -1 | 1) => void; onTurnInto: (type: BlockType) => void;
  onReplaceImage?: () => void;
}) {
  const [turnAnchor, setTurnAnchor] = useState<Anchor | null>(null);
  const run = (action: () => void) => { action(); onClose(); };
  return (
    <Popover anchor={anchor} onClose={onClose} className="w-[240px]">
      <MenuItem icon={<Trash2 size={16} />} onClick={() => run(onDelete)} shortcut="Del">Delete</MenuItem>
      <MenuItem icon={<Copy size={16} />} onClick={() => run(onDuplicate)} shortcut={`${modKey}D`}>Duplicate</MenuItem>
      {onReplaceImage && <MenuItem icon={<Replace size={16} />} onClick={() => run(onReplaceImage)}>{block.src ? 'Replace image' : 'Add image'}</MenuItem>}
      {onReplaceImage && safeImage(block.src) && <MenuItem icon={<ExternalLink size={16} />} onClick={() => run(() => window.open(safeImage(block.src)!, '_blank', 'noopener'))}>View original</MenuItem>}
      {textTypes.includes(block.type) && (
        <button className="menu-item" onMouseEnter={(e) => setTurnAnchor(e.currentTarget.getBoundingClientRect())} onClick={(e) => setTurnAnchor(e.currentTarget.getBoundingClientRect())}>
          <Repeat2 size={16} /><span className="flex-1">Turn into</span><ChevronRight size={14} />
        </button>
      )}
      <div className="menu-sep" />
      <MenuItem icon={<ArrowUp size={16} />} onClick={() => run(() => onMove(-1))} shortcut={`${modKey}⇧↑`}>Move up</MenuItem>
      <MenuItem icon={<ArrowDown size={16} />} onClick={() => run(() => onMove(1))} shortcut={`${modKey}⇧↓`}>Move down</MenuItem>
      {turnAnchor && (
        <Popover anchor={turnAnchor} placement="right" onClose={() => setTurnAnchor(null)} className="w-[220px]">
          <div className="menu-label">Turn into</div>
          {turnIntoItems.map((item) => {
            const Icon = item.icon;
            return <MenuItem key={item.key} icon={<Icon size={16} />} onClick={() => run(() => onTurnInto(item.type))}>
              <span className="flex items-center justify-between">{item.label}{block.type === item.type && <Check size={14} />}</span>
            </MenuItem>;
          })}
        </Popover>
      )}
    </Popover>
  );
}

const typeStyles: Partial<Record<BlockType, string>> = {
  p: 'text-[16px] leading-[1.5] py-[3px]',
  h1: 'text-[30px] font-bold leading-[1.3] text-ink-strong mt-6 mb-1 py-[3px]',
  h2: 'text-[24px] font-semibold leading-[1.3] text-ink-strong mt-4 mb-px py-[3px]',
  h3: 'text-[20px] font-semibold leading-[1.3] text-ink-strong mt-3 py-[3px]',
  bullet: 'text-[16px] leading-[1.5] py-[3px]',
  number: 'text-[16px] leading-[1.5] py-[3px]',
  todo: 'text-[16px] leading-[1.5] py-[3px]',
  toggle: 'text-[16px] leading-[1.5] py-[3px]',
  quote: 'text-[18px] leading-[1.5] py-[3px]',
  callout: 'text-[16px] leading-[1.5]',
  code: 'font-mono text-[14px] leading-[1.6]',
};

const BlockRow = memo(function BlockRow({ block, number, register, onInput, onKeyDown, onPaste, onPatch, onAdd, onHandle, dragState, onDragStart, onDragOver, onDrop, pageTitle: linkedTitle, onPickImage }: {
  block: Block;
  number?: number;
  register: (element: HTMLElement | null) => void;
  onInput: (block: Block, element: HTMLElement) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>, block: Block) => void;
  onPaste: (event: React.ClipboardEvent<HTMLElement>, block: Block) => void;
  onPatch: (id: string, changes: Partial<Block>) => void;
  onAdd: (anchor: Anchor) => void;
  onHandle: (anchor: Anchor) => void;
  dragState?: 'dragging' | 'before' | 'after';
  onDragStart: () => void;
  onDragOver: (event: DragEvent) => void;
  onDrop: (event: DragEvent) => void;
  pageTitle: string;
  onPickImage: (anchor: Anchor) => void;
}) {
  const navigate = useNavigate();
  const { pages } = usePages();
  const [emoji, setEmoji] = useState<Anchor | null>(null);
  const indent = block.indent ?? 0;
  const handleTop = block.type === 'image' ? 'top-[8px]' : block.type === 'h1' ? 'top-[30px]' : block.type === 'h2' ? 'top-[20px]' : block.type === 'h3' ? 'top-[15px]' : block.type === 'callout' ? 'top-[14px]' : 'top-[3px]';
  const editable = textTypes.includes(block.type);

  const text = editable ? (
    <Editable
      html={block.text ?? ''}
      register={register}
      placeholder={placeholders[block.type] ?? ''}
      className={cn(
        'block-text flex-1 min-w-0',
        typeStyles[block.type],
        block.type === 'todo' && block.checked && 'text-ink-faint line-through decoration-ink-faint',
      )}
      onInput={(element) => onInput(block, element)}
      onKeyDown={(event) => onKeyDown(event, block)}
      onPaste={(event) => onPaste(event, block)}
      spellCheck={block.type !== 'code'}
    />
  ) : null;

  let body;
  switch (block.type) {
    case 'bullet':
      body = <div className="flex"><span className="flex h-[30px] w-6 shrink-0 items-center justify-center text-[20px] leading-none">{['•', '◦', '▪'][indent % 3]}</span>{text}</div>;
      break;
    case 'number':
      body = <div className="flex"><span className="flex h-[30px] min-w-6 shrink-0 items-center justify-center pr-1 text-[16px] tabular-nums">{number}.</span>{text}</div>;
      break;
    case 'todo':
      body = (
        <div className="flex">
          <span className="flex h-[30px] w-6 shrink-0 items-center justify-center">
            <button
              aria-label={block.checked ? 'Mark as not done' : 'Mark as done'}
              onClick={() => onPatch(block.id, { checked: !block.checked })}
              className={cn('flex h-4 w-4 items-center justify-center rounded-[3px] border-[1.5px] transition-colors', block.checked ? 'border-accent bg-accent text-white' : 'border-ink-muted/70 hover:bg-hover')}
            >{block.checked && <Check size={12} strokeWidth={3} />}</button>
          </span>
          {text}
        </div>
      );
      break;
    case 'toggle':
      body = (
        <div className="flex">
          <span className="flex h-[30px] w-6 shrink-0 items-center justify-center">
            <button className="icon-btn-sm h-6 w-6" aria-label={block.open ? 'Collapse' : 'Expand'} onClick={() => onPatch(block.id, { open: !block.open })}>
              <ChevronRight size={16} className={cn('transition-transform', block.open && 'rotate-90')} />
            </button>
          </span>
          {text}
        </div>
      );
      break;
    case 'quote':
      body = <div className="my-1 border-l-[3px] border-ink-strong pl-3.5">{text}</div>;
      break;
    case 'callout':
      body = (
        <div className="my-1 flex gap-2 rounded-md bg-[rgb(var(--hover)/.045)] px-3 py-3.5 dark:bg-[rgb(var(--hover)/.06)]">
          <button className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[18px] hover:bg-hover" onClick={(e) => setEmoji(e.currentTarget.getBoundingClientRect())} aria-label="Change callout icon">{block.icon || '💡'}</button>
          {text}
          {emoji && <EmojiPicker anchor={emoji} onClose={() => setEmoji(null)} onPick={(icon) => onPatch(block.id, { icon })} />}
        </div>
      );
      break;
    case 'code':
      body = <div className="my-1 rounded-md bg-[rgb(135_131_120/.12)] px-6 py-5">{text}</div>;
      break;
    case 'divider':
      body = <div className="flex h-[25px] items-center"><div className="h-px w-full bg-line" /></div>;
      break;
    case 'page': {
      const linked = block.pageId ? pages[block.pageId] : undefined;
      body = (
        <button
          className={cn('my-px flex w-full items-center gap-1.5 rounded px-0.5 py-[3px] text-left text-[16px] hover:bg-hover', (!linked || linked.trashed_at) && 'opacity-50')}
          onClick={() => linked && navigate(`/p/${linked.id}`)}
        >
          <PageIcon page={linked} size={20} />
          <span className="truncate border-b border-ink-faint/40 font-medium leading-[1.3]">{linked ? (linked.trashed_at ? `${linkedTitle} (in Trash)` : linkedTitle) : 'Page not found'}</span>
        </button>
      );
      break;
    }
    case 'database':
      body = block.pageId ? <DatabaseView dbId={block.pageId} inline /> : null;
      break;
    case 'image':
      body = <ImageBlock block={block} onPatch={onPatch} onPick={onPickImage} />;
      break;
    default:
      body = text;
  }

  return (
    <div
      className={cn('block-row group/block relative', dragState === 'dragging' && 'is-dragging', dragState === 'before' && 'drop-before', dragState === 'after' && 'drop-after')}
      style={{ marginLeft: indent * 26 }}
      data-block-id={block.id}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className={cn('block-handles absolute -left-[50px] flex items-center opacity-0 transition-opacity', handleTop)}>
        <button className="icon-btn-sm h-6 w-6" aria-label="Add a block below" onClick={(e) => onAdd(e.currentTarget.getBoundingClientRect())}><Plus size={17} /></button>
        <button
          className="icon-btn-sm h-6 w-[18px] cursor-grab active:cursor-grabbing"
          aria-label="Drag to move, click for options"
          draggable
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', block.id);
            const row = (event.currentTarget as HTMLElement).closest('.block-row') as HTMLElement | null;
            if (row) event.dataTransfer.setDragImage(row, 20, 12);
            onDragStart();
          }}
          onClick={(e) => onHandle(e.currentTarget.getBoundingClientRect())}
        >
          <GripVertical size={16} />
        </button>
      </div>
      {body}
    </div>
  );
});

/** A contentEditable that only rewrites its HTML when the block changes from outside. */
function Editable({ html, register, placeholder, className, onInput, onKeyDown, onPaste, spellCheck }: {
  html: string;
  register: (element: HTMLElement | null) => void;
  placeholder: string;
  className: string;
  onInput: (element: HTMLElement) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onPaste: (event: React.ClipboardEvent<HTMLElement>) => void;
  spellCheck: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element && cleanHtml(element.innerHTML) !== html) element.innerHTML = sanitize(html);
  }, [html]);
  // A ref callback (not an effect) so a new block is known before the editor moves the caret into it.
  const registerRef = useRef(register);
  registerRef.current = register;
  const attach = useCallback((element: HTMLDivElement | null) => { ref.current = element; registerRef.current(element); }, []);
  return (
    <div
      ref={attach}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      spellCheck={spellCheck}
      data-placeholder={placeholder}
      className={className}
      onInput={(event) => onInput(event.currentTarget)}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onClick={(event) => {
        const link = (event.target as HTMLElement).closest('a');
        if (link && (event.metaKey || event.ctrlKey)) window.open(link.href, '_blank', 'noopener');
      }}
    />
  );
}

/** An image with a caption. Drag either side edge to resize it. */
function ImageBlock({ block, onPatch, onPick }: { block: Block; onPatch: (id: string, changes: Partial<Block>) => void; onPick: (anchor: Anchor) => void }) {
  const src = safeImage(block.src);
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [caption, setCaption] = useState(() => htmlToText(block.text));
  useLayoutEffect(() => { setCaption(htmlToText(block.text)); }, [block.text]);
  const shown = width ?? block.width ?? 100;

  if (block.src === '') {
    // Uploading (pasted or dropped), or waiting for a choice.
    return (
      <button className="my-1 flex h-[46px] w-full items-center gap-2.5 rounded-md bg-[rgb(var(--hover)/.05)] px-3 text-left text-[14px] text-ink-faint hover:bg-hover"
        onClick={(e) => onPick(e.currentTarget.getBoundingClientRect())}>
        <ImageIcon size={18} />Uploading…
      </button>
    );
  }
  if (!src) {
    return (
      <button className="my-1 flex h-[46px] w-full items-center gap-2.5 rounded-md bg-[rgb(var(--hover)/.05)] px-3 text-left text-[14px] text-ink-faint hover:bg-hover"
        onClick={(e) => onPick(e.currentTarget.getBoundingClientRect())}>
        <ImageIcon size={18} />Add an image
      </button>
    );
  }

  const resize = (event: React.MouseEvent, side: 'left' | 'right') => {
    event.preventDefault();
    const box = frame.current?.parentElement?.getBoundingClientRect();
    const start = event.clientX;
    const initial = block.width ?? 100;
    if (!box) return;
    let latest = initial;
    const move = (e: MouseEvent) => {
      // The image stays centred, so each side moves by half the change in width.
      const delta = ((e.clientX - start) * 2 * (side === 'right' ? 1 : -1) / box.width) * 100;
      latest = Math.round(Math.min(100, Math.max(15, initial + delta)));
      setWidth(latest);
    };
    const up = () => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      setWidth(null);
      if (latest !== initial) onPatch(block.id, { width: latest });
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };

  return (
    <figure className="my-2">
      <div ref={frame} className="group/img relative mx-auto" style={{ width: `${shown}%` }}>
        <img src={src} alt={caption} className="block w-full rounded-md" loading="lazy" draggable={false} />
        {(['left', 'right'] as const).map((side) => (
          <span key={side} onMouseDown={(e) => resize(e, side)} aria-hidden
            className={cn('absolute top-1/2 hidden h-12 w-1.5 -translate-y-1/2 cursor-ew-resize rounded-full border border-white/80 bg-black/45 group-hover/img:block', side === 'left' ? 'left-2' : 'right-2')} />
        ))}
      </div>
      <input
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        onBlur={() => { if (escapeHtml(caption) !== (block.text ?? '')) onPatch(block.id, { text: escapeHtml(caption) }); }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        placeholder="Write a caption…"
        aria-label="Image caption"
        className={cn('mx-auto mt-1.5 block w-full bg-transparent text-center text-[14px] text-ink-muted outline-none placeholder:text-ink-faint', !caption && 'opacity-0 focus:opacity-100 group-hover/block:opacity-100')}
        style={{ width: `${shown}%` }}
      />
    </figure>
  );
}
