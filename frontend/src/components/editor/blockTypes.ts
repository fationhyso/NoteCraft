import {
  Calendar, CheckSquare, ChevronRight, Code2, FileText, GalleryVerticalEnd, GanttChart, Heading1, Heading2, Heading3, Image,
  KanbanSquare, List, ListOrdered, Minus, MessageSquareQuote, Quote, Rows3, Table2, Type, type LucideIcon,
} from 'lucide-react';
import type { BlockType, ViewType } from '../../types';

export interface SlashItem {
  key: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  group: 'Basic blocks' | 'Media' | 'Database';
  type: BlockType;
  view?: ViewType;
  aliases?: string;
}

export const slashItems: SlashItem[] = [
  { key: 'p', label: 'Text', hint: 'Just start writing with plain text.', icon: Type, group: 'Basic blocks', type: 'p', aliases: 'paragraph plain' },
  { key: 'h1', label: 'Heading 1', hint: 'Big section heading.', icon: Heading1, group: 'Basic blocks', type: 'h1', aliases: 'title #' },
  { key: 'h2', label: 'Heading 2', hint: 'Medium section heading.', icon: Heading2, group: 'Basic blocks', type: 'h2', aliases: 'subtitle ##' },
  { key: 'h3', label: 'Heading 3', hint: 'Small section heading.', icon: Heading3, group: 'Basic blocks', type: 'h3', aliases: '###' },
  { key: 'bullet', label: 'Bulleted list', hint: 'Create a simple bulleted list.', icon: List, group: 'Basic blocks', type: 'bullet', aliases: 'ul unordered -' },
  { key: 'number', label: 'Numbered list', hint: 'Create a list with numbering.', icon: ListOrdered, group: 'Basic blocks', type: 'number', aliases: 'ol ordered 1.' },
  { key: 'todo', label: 'To-do list', hint: 'Track tasks with a to-do list.', icon: CheckSquare, group: 'Basic blocks', type: 'todo', aliases: 'checkbox task []' },
  { key: 'toggle', label: 'Toggle list', hint: 'Toggles can hide and show content inside.', icon: ChevronRight, group: 'Basic blocks', type: 'toggle', aliases: 'collapse >' },
  { key: 'page', label: 'Page', hint: 'Embed a sub-page inside this page.', icon: FileText, group: 'Basic blocks', type: 'page', aliases: 'subpage link' },
  { key: 'callout', label: 'Callout', hint: 'Make writing stand out.', icon: MessageSquareQuote, group: 'Basic blocks', type: 'callout', aliases: 'note info' },
  { key: 'quote', label: 'Quote', hint: 'Capture a quote.', icon: Quote, group: 'Basic blocks', type: 'quote', aliases: 'blockquote "' },
  { key: 'divider', label: 'Divider', hint: 'Visually divide blocks.', icon: Minus, group: 'Basic blocks', type: 'divider', aliases: 'hr line ---' },
  { key: 'code', label: 'Code', hint: 'Capture a code snippet.', icon: Code2, group: 'Basic blocks', type: 'code', aliases: 'snippet ```' },
  { key: 'image', label: 'Image', hint: 'Upload an image or embed one with a link.', icon: Image, group: 'Media', type: 'image', aliases: 'picture photo img upload' },
  { key: 'db-table', label: 'Table view', hint: 'Add an inline table database.', icon: Table2, group: 'Database', type: 'database', view: 'table', aliases: 'database spreadsheet' },
  { key: 'db-board', label: 'Board view', hint: 'Add an inline kanban board.', icon: KanbanSquare, group: 'Database', type: 'database', view: 'board', aliases: 'database kanban' },
  { key: 'db-calendar', label: 'Calendar view', hint: 'Add an inline calendar.', icon: Calendar, group: 'Database', type: 'database', view: 'calendar', aliases: 'database month' },
  { key: 'db-timeline', label: 'Timeline view', hint: 'Add an inline timeline.', icon: GanttChart, group: 'Database', type: 'database', view: 'timeline', aliases: 'database gantt' },
  { key: 'db-gallery', label: 'Gallery view', hint: 'Add an inline gallery of cards.', icon: GalleryVerticalEnd, group: 'Database', type: 'database', view: 'gallery', aliases: 'database cards' },
  { key: 'db-list', label: 'List view', hint: 'Add an inline list database.', icon: Rows3, group: 'Database', type: 'database', view: 'list', aliases: 'database' },
];

export const textTypes: BlockType[] = ['p', 'h1', 'h2', 'h3', 'bullet', 'number', 'todo', 'toggle', 'quote', 'callout', 'code'];
export const listTypes: BlockType[] = ['bullet', 'number', 'todo', 'toggle'];
export const turnIntoItems = slashItems.filter((item) => textTypes.includes(item.type));

export const placeholders: Partial<Record<BlockType, string>> = {
  p: "Write something, or press '/' for commands…",
  h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3',
  bullet: 'List', number: 'List', todo: 'To-do', toggle: 'Toggle', quote: 'Empty quote', callout: 'Type something…', code: 'Code',
};

/** Markdown typed at the start of a block, and the block it becomes. */
export const markdownShortcuts: [RegExp, BlockType][] = [
  [/^###$/, 'h3'], [/^##$/, 'h2'], [/^#$/, 'h1'], [/^[-*+]$/, 'bullet'], [/^1[.)]$/, 'number'],
  [/^\[ ?\]$/, 'todo'], [/^>$/, 'toggle'], [/^"$/, 'quote'], [/^```$/, 'code'],
];

export function matchSlash(query: string) {
  const term = query.trim().toLowerCase();
  if (!term) return slashItems;
  return slashItems.filter((item) => `${item.label} ${item.aliases ?? ''}`.toLowerCase().includes(term));
}
