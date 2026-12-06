import { ArrowUpRight, Copy, CornerUpRight, Download, Link, MoveHorizontal, PanelRight, PenLine, Star, StarOff, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { pageTitle, usePages } from '../context/PagesContext';
import { useToast } from '../context/ToastContext';
import { api, downloadText } from '../lib/api';
import { blocksToMarkdown, shortDate } from '../lib/utils';
import type { Page, PageSummary } from '../types';
import { MenuItem, Popover, type Anchor } from './ui';

export const pageUrl = (id: number) => `${window.location.origin}/p/${id}`;

/** The "…" menu of a page, from the sidebar or the page's own header. */
export default function PageMenu({ page, anchor, onClose, onRename, inHeader = false }: {
  page: PageSummary;
  anchor: Anchor;
  onClose: () => void;
  onRename?: () => void;
  inHeader?: boolean;
}) {
  const { update, duplicate, trash, setMovingId, setPeek, pages, personName } = usePages();
  const { user } = useAuth();
  const editor = page.edited_by_id && page.edited_by_id !== user?.id ? personName(page.edited_by_id) : user?.name ?? 'you';
  const { toast } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const run = (action: () => void) => { action(); onClose(); };

  const exportMarkdown = async () => {
    setBusy(true);
    try {
      const full = await api<Page>(`/pages/${page.id}`);
      const name = pageTitle(page).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 100);
      downloadText(`${name}.md`, blocksToMarkdown(page.title, full.content ?? [], (id) => pageTitle(id ? pages[id] : undefined)));
    } finally { setBusy(false); onClose(); }
  };

  return (
    <Popover anchor={anchor} onClose={onClose} className="w-[260px]" align={inHeader ? 'end' : 'start'}>
      <div className="menu-label">{page.kind === 'database' ? 'Database' : 'Page'}</div>
      <MenuItem icon={page.is_favorite ? <StarOff size={16} /> : <Star size={16} />} onClick={() => run(() => void update(page.id, { is_favorite: !page.is_favorite }))}>
        {page.is_favorite ? 'Remove from Favorites' : 'Add to Favorites'}
      </MenuItem>
      <div className="menu-sep" />
      <MenuItem icon={<Link size={16} />} onClick={() => run(() => { void navigator.clipboard?.writeText(pageUrl(page.id)); toast('Link copied'); })}>Copy link</MenuItem>
      <MenuItem icon={<Copy size={16} />} onClick={() => run(() => void duplicate(page.id))}>Duplicate</MenuItem>
      {onRename && <MenuItem icon={<PenLine size={16} />} onClick={() => run(onRename)}>Rename</MenuItem>}
      <MenuItem icon={<CornerUpRight size={16} />} onClick={() => run(() => setMovingId(page.id))}>Move to</MenuItem>
      <MenuItem icon={<Trash2 size={16} />} onClick={() => run(() => { void trash(page.id); if (inHeader) navigate('/'); })}>Move to Trash</MenuItem>
      <div className="menu-sep" />
      {inHeader && page.kind === 'page' && (
        <MenuItem icon={<MoveHorizontal size={16} />} onClick={() => run(() => void update(page.id, { full_width: !page.full_width }))}>
          <span className="flex items-center justify-between">Full width<span className={`ml-2 h-3.5 w-6 rounded-full p-0.5 transition ${page.full_width ? 'bg-accent' : 'bg-ink-faint/40'}`}><span className={`block h-2.5 w-2.5 rounded-full bg-white transition ${page.full_width ? 'translate-x-2.5' : ''}`} /></span></span>
        </MenuItem>
      )}
      {page.kind === 'page' && <MenuItem icon={<Download size={16} />} onClick={() => void exportMarkdown()}>{busy ? 'Exporting…' : 'Export as Markdown'}</MenuItem>}
      <MenuItem icon={<ArrowUpRight size={16} />} onClick={() => run(() => window.open(`/p/${page.id}`, '_blank', 'noopener'))}>Open in new tab</MenuItem>
      {!inHeader && <MenuItem icon={<PanelRight size={16} />} shortcut="⌥Click" onClick={() => run(() => setPeek(page.id))}>Open in side peek</MenuItem>}
      <div className="menu-sep" />
      <div className="px-2 pb-1 pt-0.5 text-[12px] leading-5 text-ink-faint">
        <div>Last edited by {editor}</div>
        <div>{shortDate(page.updated_at)}</div>
      </div>
    </Popover>
  );
}
