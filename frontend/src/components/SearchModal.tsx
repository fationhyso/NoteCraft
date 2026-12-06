import { differenceInCalendarDays, parseISO } from 'date-fns';
import { ArrowUpRight, Check, ChevronDown, FileText, Link2, PanelRight, Search, Type, UserRound, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { pageTitle, usePages } from '../context/PagesContext';
import { api } from '../lib/api';
import { cn, htmlToText, modKey } from '../lib/utils';
import type { Page, PageSummary, SearchHit } from '../types';
import { covers } from './PageView';
import PageIcon from './PageIcon';
import { MenuItem, Popover, Spinner, type Anchor } from './ui';

const groupOf = (updated: string) => {
  const days = differenceInCalendarDays(new Date(), parseISO(updated));
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days <= 7 ? 'Past week' : days <= 30 ? 'Past 30 days' : 'Older';
};

/** ⌘K: search titles and text, filter by where a page lives, and preview the highlighted result. */
export default function SearchModal({ onClose }: { onClose: () => void }) {
  const { pages, alive, recents, setPeek, teams, personName } = usePages();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [titleOnly, setTitleOnly] = useState(false);
  const [within, setWithin] = useState<number | null>(null);
  const [author, setAuthor] = useState<number | null>(null);
  const [kind, setKind] = useState<'all' | 'page' | 'database'>('all');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [showPreview, setShowPreview] = useState(() => localStorage.getItem('notecraft.searchPreview') !== 'off');
  const [showFilters, setShowFilters] = useState(true);
  const [menu, setMenu] = useState<{ kind: 'in' | 'type' | 'by'; anchor: Anchor } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => { localStorage.setItem('notecraft.searchPreview', showPreview ? 'on' : 'off'); }, [showPreview]);

  useEffect(() => {
    const term = query.trim();
    if (!term) { setHits(null); return; }
    setLoading(true);
    const timer = window.setTimeout(() => {
      api<SearchHit[]>(`/pages/search?q=${encodeURIComponent(term)}&title_only=${titleOnly}`)
        .then(setHits).catch(() => setHits([])).finally(() => setLoading(false));
    }, 140);
    return () => window.clearTimeout(timer);
  }, [query, titleOnly]);

  const inside = (page: PageSummary, root: number) => {
    for (let p: PageSummary | undefined = page; p; p = p.parent_id ? pages[p.parent_id] : undefined) if (p.id === root) return true;
    return false;
  };

  const results = useMemo(() => {
    let list: { page: PageSummary; snippet: string }[];
    if (hits) {
      list = hits.map((hit) => ({ page: pages[hit.id], snippet: hit.snippet })).filter((r) => r.page);
    } else {
      const seen = new Set<number>();
      const ordered = [...recents.map((id) => pages[id]).filter(Boolean), ...Object.values(pages).sort((a, b) => b.updated_at.localeCompare(a.updated_at))];
      list = ordered.filter((p) => !seen.has(p.id) && seen.add(p.id)).map((page) => ({ page, snippet: '' }));
    }
    return list
      .filter(({ page }) => alive(page))
      .filter(({ page }) => kind === 'all' || page.kind === kind)
      .filter(({ page }) => within === null || inside(page, within))
      .filter(({ page }) => author === null || page.user_id === author)
      .slice(0, 50);
  }, [hits, pages, recents, alive, kind, within, author]); // eslint-disable-line react-hooks/exhaustive-deps

  const grouped = useMemo(() => {
    if (!hits) {
      // With no query: recently visited first, then by when they were edited.
      const visited = results.filter(({ page }) => recents.includes(page.id)).slice(0, 8);
      const rest = results.filter((r) => !visited.includes(r));
      const groups: [string, typeof results][] = visited.length ? [['Recent', visited]] : [];
      for (const r of rest) {
        const name = groupOf(r.page.updated_at);
        const group = groups.find(([g]) => g === name);
        if (group) group[1].push(r); else groups.push([name, [r]]);
      }
      return groups;
    }
    return results.length ? [['Best matches', results]] as [string, typeof results][] : [];
  }, [results, hits, recents]);

  const flat = grouped.flatMap(([, items]) => items);
  const current = flat[Math.min(active, flat.length - 1)];
  useEffect(() => { setActive(0); }, [query, titleOnly, within, kind, author]);
  useEffect(() => { listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' }); }, [active]);

  const open = (page: PageSummary, how: 'here' | 'tab' | 'peek' = 'here') => {
    onClose();
    if (how === 'tab') window.open(`/p/${page.id}`, '_blank', 'noopener');
    else if (how === 'peek') setPeek(page.id);
    else navigate(`/p/${page.id}`);
  };

  const roots = Object.values(pages).filter((p) => !p.parent_id && alive(p)).sort((a, b) => a.position - b.position);
  const workspace = `${user?.name?.split(' ')[0] ?? 'your'}'s Notecraft`;

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-start justify-center bg-black/30 px-3 pt-[9vh] animate-fade-in" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Search" className="flex h-[min(680px,80vh)] w-full max-w-[1000px] flex-col overflow-hidden rounded-xl bg-float shadow-dialog animate-pop-in">
        <div className="flex h-[52px] shrink-0 items-center gap-2.5 px-4">
          {loading ? <Spinner size={18} /> : <Search size={18} className="text-ink-faint" />}
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(flat.length - 1, a + 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              if (e.key === 'Enter' && current) { e.preventDefault(); open(current.page, e.metaKey || e.ctrlKey ? 'tab' : e.altKey ? 'peek' : 'here'); }
              if (e.key === 'Escape') { if (!document.querySelector('[data-popover]')) onClose(); }
            }}
            placeholder={`Search in ${workspace}…`}
            className="h-full flex-1 bg-transparent text-[17px] text-ink outline-none"
          />
          {query && <button className="icon-btn" aria-label="Clear search" onClick={() => setQuery('')}><X size={15} /></button>}
          <button className={cn('icon-btn', showPreview && 'text-accent')} aria-label="Toggle preview" title="Preview" onClick={() => setShowPreview(!showPreview)}><PanelRight size={17} /></button>
          <button className={cn('icon-btn', showFilters && 'text-accent')} aria-label="Toggle filters" title="Filters" onClick={() => setShowFilters(!showFilters)}><FilterGlyph /></button>
        </div>

        {showFilters && (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 px-4 pb-2">
            <button className={cn('flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[13px]', titleOnly ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line text-ink-muted hover:bg-hover')} onClick={() => setTitleOnly(!titleOnly)}>
              <Type size={14} />Title only
            </button>
            {teams.length > 0 && (
              <button className={cn('flex h-7 items-center gap-1 rounded-full border px-2.5 text-[13px]', author ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line text-ink-muted hover:bg-hover')} onClick={(e) => setMenu({ kind: 'by', anchor: e.currentTarget.getBoundingClientRect() })}>
                <UserRound size={14} />{author ? `Created by: ${author === user?.id ? 'Me' : personName(author)}` : 'Created by'}<ChevronDown size={13} />
              </button>
            )}
            <button className={cn('flex h-7 items-center gap-1 rounded-full border px-2.5 text-[13px]', within ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line text-ink-muted hover:bg-hover')} onClick={(e) => setMenu({ kind: 'in', anchor: e.currentTarget.getBoundingClientRect() })}>
              <FileText size={14} />{within ? `In: ${pageTitle(pages[within])}` : 'In'}<ChevronDown size={13} />
            </button>
            <button className={cn('flex h-7 items-center gap-1 rounded-full border px-2.5 text-[13px]', kind !== 'all' ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line text-ink-muted hover:bg-hover')} onClick={(e) => setMenu({ kind: 'type', anchor: e.currentTarget.getBoundingClientRect() })}>
              {kind === 'all' ? 'Type' : kind === 'page' ? 'Pages' : 'Databases'}<ChevronDown size={13} />
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1 gap-3 px-2 pb-2">
          <div ref={listRef} className="min-w-0 flex-1 overflow-y-auto scroll-thin">
            {grouped.map(([name, items]) => (
              <div key={name} className="mb-2">
                <div className="px-2.5 pb-1 pt-2 text-[12px] font-medium text-ink-faint">{name}</div>
                {items.map(({ page, snippet }) => {
                  const index = flat.indexOf(flat.find((r) => r.page.id === page.id)!);
                  const parent = page.parent_id ? pages[page.parent_id] : undefined;
                  return (
                    <button
                      key={page.id}
                      data-active={index === active}
                      onMouseMove={() => index !== active && setActive(index)}
                      onClick={(e) => open(page, e.metaKey || e.ctrlKey ? 'tab' : e.altKey ? 'peek' : 'here')}
                      className={cn('flex min-h-[36px] w-full items-center gap-2.5 rounded-md px-2.5 py-1 text-left', index === active && 'bg-hover')}
                    >
                      <PageIcon page={page} size={18} />
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-baseline gap-1">
                          <span className="truncate text-[14px] font-medium text-ink">{pageTitle(page)}</span>
                          {parent && <span className="shrink-0 truncate text-[12px] text-ink-faint">— {pageTitle(parent)}</span>}
                        </span>
                        {snippet && <span className="block truncate text-[12px] text-ink-muted"><Highlight text={snippet} term={query} /></span>}
                      </span>
                      {index === active && <span className="text-[12px] text-ink-faint">↵</span>}
                    </button>
                  );
                })}
              </div>
            ))}
            {!flat.length && !loading && (
              <div className="flex h-full flex-col items-center justify-center gap-1 text-center text-ink-faint">
                <Search size={22} />
                <p className="text-[14px]">{query ? 'No results' : 'Nothing here yet'}</p>
                {query && titleOnly && <button className="text-[13px] text-accent" onClick={() => setTitleOnly(false)}>Search page text too</button>}
              </div>
            )}
          </div>
          {showPreview && current && <Preview page={current.page} onOpen={() => open(current.page)} />}
        </div>

        <div className="flex h-9 shrink-0 items-center gap-4 border-t border-line px-4 text-[12px] text-ink-faint">
          <span>↑↓ Select</span><span>↵ Open</span><span>{modKey}↵ Open in new tab</span><span>⌥↵ Side peek</span>
        </div>
      </div>

      {menu?.kind === 'in' && (
        <Popover anchor={menu.anchor} onClose={() => setMenu(null)} className="max-h-[320px] w-[260px] overflow-y-auto scroll-thin">
          <div className="menu-label">Search inside</div>
          <MenuItem active={within === null} onClick={() => { setWithin(null); setMenu(null); }}>Everywhere{within === null && <Check size={14} className="ml-auto" />}</MenuItem>
          {roots.map((p) => (
            <MenuItem key={p.id} icon={<PageIcon page={p} size={16} />} active={within === p.id} onClick={() => { setWithin(p.id); setMenu(null); }}>{pageTitle(p)}</MenuItem>
          ))}
        </Popover>
      )}
      {menu?.kind === 'by' && (
        <Popover anchor={menu.anchor} onClose={() => setMenu(null)} className="max-h-[320px] w-[240px] overflow-y-auto scroll-thin">
          <div className="menu-label">Created by</div>
          <MenuItem active={author === null} onClick={() => { setAuthor(null); setMenu(null); }}>Anyone</MenuItem>
          {[...new Map(teams.flatMap((t) => t.members).map((m) => [m.id, m])).values()]
            .sort((a, b) => (a.id === user?.id ? -1 : b.id === user?.id ? 1 : a.name.localeCompare(b.name)))
            .map((m) => (
              <MenuItem key={m.id} icon={<UserRound size={16} />} active={author === m.id} onClick={() => { setAuthor(m.id); setMenu(null); }}>{m.id === user?.id ? `${m.name} (me)` : m.name}</MenuItem>
            ))}
        </Popover>
      )}
      {menu?.kind === 'type' && (
        <Popover anchor={menu.anchor} onClose={() => setMenu(null)} className="w-[200px]">
          {(['all', 'page', 'database'] as const).map((k) => (
            <MenuItem key={k} active={kind === k} onClick={() => { setKind(k); setMenu(null); }}>{k === 'all' ? 'Everything' : k === 'page' ? 'Pages' : 'Databases'}</MenuItem>
          ))}
        </Popover>
      )}
    </div>,
    document.body,
  );
}

function FilterGlyph() {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M8 10h8M9.5 13.5h5M11 17h2" /></svg>;
}

function Highlight({ text, term }: { text: string; term: string }) {
  const t = term.trim();
  if (!t) return <>{text}</>;
  const at = text.toLowerCase().indexOf(t.toLowerCase());
  if (at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<mark className="rounded-sm bg-[#fdecc8] text-inherit dark:bg-[#835e33]">{text.slice(at, at + t.length)}</mark>{text.slice(at + t.length)}</>;
}

function Preview({ page, onOpen }: { page: PageSummary; onOpen: () => void }) {
  const [full, setFull] = useState<Page | null>(null);
  const { pages } = usePages();
  useEffect(() => {
    let cancelled = false;
    setFull(null);
    const timer = window.setTimeout(() => api<Page>(`/pages/${page.id}`).then((p) => !cancelled && setFull(p)).catch(() => undefined), 80);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [page.id]);
  const rows = page.kind === 'database' ? Object.values(pages).filter((p) => p.parent_id === page.id && !p.trashed_at).slice(0, 8) : [];
  return (
    <div className="relative hidden w-[46%] shrink-0 overflow-hidden rounded-lg border border-line bg-paper md:block">
      <div className="absolute right-2 top-2 z-10 flex gap-0.5 rounded-md bg-paper shadow-card">
        <button className="icon-btn" aria-label="Copy link" onClick={() => void navigator.clipboard?.writeText(`${window.location.origin}/p/${page.id}`)}><Link2 size={14} /></button>
        <button className="icon-btn" aria-label="Open" onClick={onOpen}><ArrowUpRight size={14} /></button>
      </div>
      <div className="h-20 bg-[rgb(var(--hover)/.04)]" style={page.cover ? { background: covers[page.cover] } : undefined} />
      <div className="h-[calc(100%-80px)] overflow-hidden px-6 pb-6">
        {page.icon && <div className="-mt-6 text-[40px] leading-none">{page.icon}</div>}
        <h2 className={cn('mb-3 text-[22px] font-bold', page.title ? 'text-ink-strong' : 'text-ink-faint', !page.icon && 'mt-4')}>{pageTitle(page)}</h2>
        <div className="pointer-events-none space-y-1 text-[13px] leading-5 text-ink">
          {page.kind === 'database'
            ? rows.map((row) => <div key={row.id} className="flex items-center gap-2 border-b border-line py-1"><PageIcon page={row} size={14} />{pageTitle(row)}</div>)
            : full?.content.slice(0, 30).map((block) => {
              const text = htmlToText(block.text);
              if (block.type === 'divider') return <hr key={block.id} className="my-2 border-line" />;
              if (block.type === 'page' || block.type === 'database') return <div key={block.id} className="flex items-center gap-1.5 font-medium underline decoration-ink-faint/40"><PageIcon page={pages[block.pageId!]} size={14} />{pageTitle(pages[block.pageId!])}</div>;
              const cls = block.type === 'h1' ? 'text-[18px] font-bold pt-2' : block.type === 'h2' ? 'text-[16px] font-semibold pt-1.5' : block.type === 'h3' ? 'text-[14px] font-semibold pt-1' : '';
              const prefix = block.type === 'bullet' ? '• ' : block.type === 'todo' ? (block.checked ? '☑ ' : '☐ ') : block.type === 'toggle' ? '▸ ' : '';
              return text ? <div key={block.id} className={cls} style={{ paddingLeft: (block.indent ?? 0) * 14 }}>{prefix}{text}</div> : null;
            })}
          {!full && page.kind !== 'database' && <Spinner />}
        </div>
      </div>
    </div>
  );
}
