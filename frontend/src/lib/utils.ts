import { format, formatDistanceToNowStrict, isToday, isValid, isYesterday, parseISO } from 'date-fns';
import type { Block, Color } from '../types';

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '?';
}

export function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function localDateString(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "Edited 1h ago" style. */
export function ago(value: string) {
  const date = parseISO(value ?? '');
  if (!isValid(date)) return '';
  if (Date.now() - date.getTime() < 60_000) return 'just now';
  return formatDistanceToNowStrict(date, { addSuffix: true })
    .replace(/ minutes?/, 'm').replace(/ hours?/, 'h').replace(/ days?/, 'd').replace(/ months?/, 'mo').replace(/ years?/, 'y');
}

export function shortDate(value: string) {
  const date = parseISO(value ?? '');
  if (!isValid(date)) return '';
  if (isToday(date)) return `Today at ${format(date, 'h:mm a')}`;
  if (isYesterday(date)) return `Yesterday at ${format(date, 'h:mm a')}`;
  return format(date, 'MMM d, yyyy');
}

/** Option chip colours, close to the familiar soft palette. Light / dark pairs. */
export const colorClasses: Record<Color, string> = {
  default: 'bg-[#e3e2e080] text-[#32302c] dark:bg-[#ffffff20] dark:text-[#e6e6e4]',
  gray: 'bg-[#e3e2e0] text-[#32302c] dark:bg-[#5a5a5a] dark:text-[#e6e6e4]',
  brown: 'bg-[#eee0da] text-[#442a1e] dark:bg-[#603b2c] dark:text-[#e6e6e4]',
  orange: 'bg-[#fadec9] text-[#49290e] dark:bg-[#854c1d] dark:text-[#e6e6e4]',
  yellow: 'bg-[#fdecc8] text-[#402c1b] dark:bg-[#835e33] dark:text-[#e6e6e4]',
  green: 'bg-[#dbeddb] text-[#1c3829] dark:bg-[#2b593f] dark:text-[#e6e6e4]',
  blue: 'bg-[#d3e5ef] text-[#183347] dark:bg-[#28456c] dark:text-[#e6e6e4]',
  purple: 'bg-[#e8deee] text-[#412454] dark:bg-[#492f64] dark:text-[#e6e6e4]',
  pink: 'bg-[#f5e0e9] text-[#4c2337] dark:bg-[#69314c] dark:text-[#e6e6e4]',
  red: 'bg-[#ffe2dd] text-[#5d1715] dark:bg-[#6e3630] dark:text-[#e6e6e4]',
};

/** The solid dot used in cards and calendar chips. */
export const dotColors: Record<Color, string> = {
  default: '#9b9a97', gray: '#9b9a97', brown: '#93624a', orange: '#d9730d', yellow: '#cb912f',
  green: '#448361', blue: '#337ea9', purple: '#9065b0', pink: '#c14c8a', red: '#d44c47',
};

export const colorNames = Object.keys(colorClasses) as Color[];

export const randomColor = (): Color => colorNames[1 + Math.floor(Math.random() * (colorNames.length - 1))];

const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'CODE', 'A', 'BR', 'SPAN', 'MARK']);

/**
 * Keeps only simple inline formatting. Block text is HTML typed into the
 * editor, so it is cleaned every time it is put back on the page.
 */
export function sanitize(html: string): string {
  if (!html) return '';
  if (!/[<&]/.test(html)) return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  const walk = (node: Node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const element = child as HTMLElement;
        if (!ALLOWED.has(element.tagName)) {
          walk(element);
          element.replaceWith(...Array.from(element.childNodes));
          continue;
        }
        for (const attribute of Array.from(element.attributes)) {
          const keep = element.tagName === 'A' && attribute.name === 'href' && /^(https?:|mailto:|\/)/i.test(attribute.value);
          if (!keep) element.removeAttribute(attribute.name);
        }
        if (element.tagName === 'A') { element.setAttribute('target', '_blank'); element.setAttribute('rel', 'noopener noreferrer'); }
        walk(element);
      } else if (child.nodeType !== Node.TEXT_NODE) {
        child.remove();
      }
    }
  };
  walk(template.content);
  return template.innerHTML;
}

export function htmlToText(html = '') {
  if (!/[<&]/.test(html)) return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content.textContent ?? '';
}

export const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function blocksToMarkdown(title: string, blocks: Block[], titleOf: (id?: number) => string) {
  const lines = [`# ${title || 'Untitled'}`, ''];
  let number = 0;
  for (const block of blocks) {
    const text = htmlToText(block.text);
    const indent = '  '.repeat(block.indent ?? 0);
    number = block.type === 'number' ? number + 1 : 0;
    switch (block.type) {
      case 'h1': lines.push(`# ${text}`); break;
      case 'h2': lines.push(`## ${text}`); break;
      case 'h3': lines.push(`### ${text}`); break;
      case 'bullet': case 'toggle': lines.push(`${indent}- ${text}`); break;
      case 'number': lines.push(`${indent}${number}. ${text}`); break;
      case 'todo': lines.push(`${indent}- [${block.checked ? 'x' : ' '}] ${text}`); break;
      case 'quote': case 'callout': lines.push(`> ${text}`); break;
      case 'code': lines.push('```', text, '```'); break;
      case 'divider': lines.push('---'); break;
      case 'image': if (block.src) lines.push(`${indent}![${text}](${block.src.startsWith('/') ? window.location.origin + block.src : block.src})`); break;
      case 'page': case 'database': lines.push(`${indent}[${titleOf(block.pageId)}]`); break;
      default: lines.push(indent + text);
    }
  }
  return lines.join('\n') + '\n';
}

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const modKey = isMac ? '⌘' : 'Ctrl+';

/** Image addresses Notecraft will show: its own uploads, web images, and the preview's inline images. */
export function safeImage(src?: string | null) {
  if (!src) return null;
  if (src.startsWith('/api/uploads/') || /^https?:\/\//i.test(src) || /^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(src)) return src;
  return null;
}
