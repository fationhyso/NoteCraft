import { ImagePlus, Lock, Maximize2, MoreHorizontal, Plus, SmilePlus, Star, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { pageTitle, usePages } from '../context/PagesContext';
import { api, json } from '../lib/api';
import { setCaret } from '../lib/caret';
import { ago, cn, safeImage, uid } from '../lib/utils';
import type { Block, Page, Property } from '../types';
import DatabaseView from './database/DatabaseView';
import PropertyMenu, { PropertyIcon } from './database/PropertyMenu';
import { ValueEditor } from './database/PropertyValue';
import Editor, { newBlock } from './editor/Editor';
import PageIcon from './PageIcon';
import ImagePicker from './ImagePicker';
import PageMenu from './PageMenu';
import { TeamIcon } from './TeamSettings';
import { EmojiPicker, Spinner, type Anchor } from './ui';

export const covers: Record<string, string> = {
  sunrise: 'linear-gradient(120deg, #f6d365 0%, #fda085 100%)',
  ocean: 'linear-gradient(120deg, #89f7fe 0%, #66a6ff 100%)',
  meadow: 'linear-gradient(120deg, #d4fc79 0%, #96e6a1 100%)',
  dusk: 'linear-gradient(120deg, #a18cd1 0%, #fbc2eb 100%)',
  slate: 'linear-gradient(120deg, #cfd9df 0%, #e2ebf0 100%)',
  ember: 'linear-gradient(120deg, #f093fb 0%, #f5576c 100%)',
  night: 'linear-gradient(120deg, #30cfd0 0%, #330867 100%)',
  sand: 'linear-gradient(120deg, #fdfcfb 0%, #e2d1c3 100%)',
  red: '#e16259', yellow: '#dfab01', green: '#0f7b6c', blue: '#0b6e99', gray: '#9b9a97',
};

/** The gradients offered in the Gallery tab of a cover or background picker. */
export function CoverGallery({ value, onPick }: { value?: string | null; onPick: (key: string) => void }) {
  return (
    <>
      <div className="menu-label">Gradients and colours</div>
      <div className="grid grid-cols-4 gap-1.5 p-1">
        {Object.entries(covers).map(([key, background]) => (
          <button key={key} className={cn('h-12 rounded-md ring-offset-2 hover:opacity-90', value === key && 'ring-2 ring-accent')} style={{ background }} aria-label={key}
            onClick={() => onPick(key)} />
        ))}
      </div>
    </>
  );
}

/** Fills its box with a cover: an image, or one of the gradients. */
export function CoverFill({ cover, className }: { cover: string; className?: string }) {
  const image = safeImage(cover);
  if (image) return <img src={image} alt="" className={cn('h-full w-full object-cover', className)} draggable={false} />;
  return <div className={cn('h-full w-full', className)} style={{ background: covers[cover] ?? '#9b9a97' }} />;
}

/** One page: a document of blocks, a full-page database, or a database row with its properties. */
export default function PageView({ id, mode = 'full' }: { id: number; mode?: 'full' | 'peek' }) {
  const { pages, absorb, update, visit, setPeek, ancestors, alive, restore, teams, personName } = usePages();
  const { user } = useAuth();
  const navigate = useNavigate();
  const summary = pages[id];
  const [page, setPage] = useState<Page | null>(null);
  const [missing, setMissing] = useState(false);
  const pending = useRef<{ id: number; blocks: Block[] } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [menu, setMenu] = useState<Anchor | null>(null);
  const [emoji, setEmoji] = useState<Anchor | null>(null);
  const [coverMenu, setCoverMenu] = useState<Anchor | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const focusTitle = useRef(false);
  const editorWrap = useRef<HTMLDivElement>(null);

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const work = pending.current;
    if (!work) return;
    pending.current = null;
    try {
      const saved = await api<Page>(`/pages/${work.id}`, json('PATCH', { content: work.blocks }));
      absorb(saved);
      setPage((current) => (current && current.id === saved.id ? { ...current, updated_at: saved.updated_at } : current));
    } catch {
      pending.current = pending.current ?? work;
    }
  }, [absorb]);

  useEffect(() => {
    let cancelled = false;
    setPage(null);
    setMissing(false);
    api<Page>(`/pages/${id}`)
      .then((loaded) => {
        if (cancelled) return;
        setPage({ ...loaded, content: loaded.content?.length ? loaded.content : [newBlock()] });
        visit(id);
        // A brand-new page starts with the caret in its title.
        focusTitle.current = !loaded.title && !loaded.content?.some((block) => block.text || block.type !== 'p');
      })
      .catch(() => { if (!cancelled) setMissing(true); });
    return () => { cancelled = true; void flush(); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => { if (pending.current) { void flush(); event.preventDefault(); } };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [flush]);

  const onBlocks = useCallback((blocks: Block[]) => {
    setPage((current) => (current ? { ...current, content: blocks } : current));
    pending.current = { id, blocks };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 500);
  }, [id, flush]);

  useEffect(() => {
    if (page && focusTitle.current && titleRef.current) { focusTitle.current = false; titleRef.current.focus(); }
  }, [page]);

  // A teammate changed this page: show their version, unless you are in the middle of typing.
  useEffect(() => {
    if (!page || !summary || summary.updated_at === page.updated_at || !summary.edited_by_id || summary.edited_by_id === user?.id) return;
    if (pending.current || editorWrap.current?.contains(document.activeElement)) return;
    let cancelled = false;
    api<Page>(`/pages/${id}`).then((fresh) => {
      if (cancelled || pending.current) return;
      setPage({ ...fresh, content: fresh.content?.length ? fresh.content : [newBlock()] });
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [summary?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  // Title: saved shortly after typing stops.
  const [title, setTitle] = useState('');
  const titleTimer = useRef<number | undefined>(undefined);
  useEffect(() => { setTitle(summary?.title ?? ''); }, [id, summary?.title === undefined]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (document.activeElement !== titleRef.current && summary) setTitle(summary.title); }, [summary?.title]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = titleRef.current;
    if (el) { el.style.height = '0px'; el.style.height = `${el.scrollHeight}px`; }
  }, [title, page]);
  const changeTitle = (value: string) => {
    setTitle(value);
    window.clearTimeout(titleTimer.current);
    titleTimer.current = window.setTimeout(() => void update(id, { title: value }), 350);
  };
  useEffect(() => () => window.clearTimeout(titleTimer.current), []);

  if (missing) {
    return <div className="flex h-full flex-col items-center justify-center gap-2 text-ink-muted"><p className="text-[15px]">This page doesn’t exist, or you can’t open it.</p><Link to="/" className="text-accent">Go home</Link></div>;
  }
  if (!summary || !page) return <div className="flex h-full items-center justify-center"><Spinner /></div>;

  const parent = summary.parent_id ? pages[summary.parent_id] : undefined;
  const isRow = parent?.kind === 'database';
  const isDatabase = summary.kind === 'database';
  const full = summary.full_width || isDatabase;
  const trail = ancestors(id);
  const inTrash = !alive(summary);

  const focusFirstBlock = () => {
    const first = editorWrap.current?.querySelector<HTMLElement>('.block-text');
    if (first) setCaret(first, 'start');
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Top bar */}
      <div className="flex h-11 shrink-0 items-center gap-1 pr-3" style={{ paddingLeft: mode === 'peek' ? 12 : 'var(--topbar-pad, 12px)' }}>
        {mode === 'peek' ? (
          <>
            <button className="icon-btn" aria-label="Close preview" onClick={() => setPeek(null)}><X size={16} /></button>
            <button className="icon-btn" aria-label="Open as full page" title="Open as full page" onClick={() => { setPeek(null); navigate(`/p/${id}`); }}><Maximize2 size={15} /></button>
          </>
        ) : (
          <nav className="flex min-w-0 items-center gap-0.5 text-[14px]" aria-label="Breadcrumb">
            {trail.slice(-3).map((crumb) => (
              <Fragment key={crumb.id}>
                <Link to={`/p/${crumb.id}`} className="flex min-w-0 items-center gap-1.5 rounded px-1.5 py-0.5 text-ink-muted hover:bg-hover">
                  <PageIcon page={crumb} size={16} /><span className="max-w-[160px] truncate">{pageTitle(crumb)}</span>
                </Link>
                <span className="text-ink-faint">/</span>
              </Fragment>
            ))}
            <span className="flex min-w-0 items-center gap-1.5 px-1.5 py-0.5 text-ink">
              <PageIcon page={summary} size={16} /><span className="max-w-[240px] truncate">{pageTitle(summary)}</span>
            </span>
            {summary.team_id ? (
              <span className="ml-1 hidden items-center gap-1 text-[13px] text-ink-faint sm:flex"><TeamIcon team={teams.find((t) => t.id === summary.team_id)} size={14} />{teams.find((t) => t.id === summary.team_id)?.name ?? 'Teamspace'}</span>
            ) : <span className="ml-1 hidden items-center gap-1 text-[13px] text-ink-faint sm:flex"><Lock size={12} />Private</span>}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          <span className="mr-2 hidden text-[13px] text-ink-faint md:inline">
            Edited {summary.team_id && summary.edited_by_id && summary.edited_by_id !== user?.id ? `by ${personName(summary.edited_by_id)} ` : ''}{ago(summary.updated_at)}
          </span>
          <button className="icon-btn" aria-label={summary.is_favorite ? 'Remove from Favorites' : 'Add to Favorites'} onClick={() => void update(id, { is_favorite: !summary.is_favorite })}>
            <Star size={16} className={cn(summary.is_favorite && 'fill-[#f5c518] text-[#f5c518]')} />
          </button>
          <button className="icon-btn" aria-label="Page options" onClick={(e) => setMenu(e.currentTarget.getBoundingClientRect())}><MoreHorizontal size={17} /></button>
        </div>
      </div>

      {inTrash && (
        <div className="flex shrink-0 items-center justify-center gap-3 bg-danger px-4 py-2 text-[14px] text-white">
          This page is in the Trash.
          <button className="rounded border border-white/60 px-2 py-0.5 hover:bg-white/10" onClick={() => void restore(id)}>Restore page</button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto scroll-thin">
        {summary.cover && (
          <div className="group/cover relative h-[30vh] max-h-[280px] min-h-[140px] overflow-hidden" style={safeImage(summary.cover) ? undefined : { background: covers[summary.cover] ?? '#9b9a97' }}>
            {safeImage(summary.cover) && <img src={safeImage(summary.cover)!} alt="" className="h-full w-full object-cover" draggable={false} />}
            <div className="absolute bottom-3 right-4 z-10 flex gap-1 opacity-0 transition-opacity group-hover/cover:opacity-100">
              <button className="rounded-md bg-paper/90 px-2 py-1 text-[12px] text-ink-muted shadow-card hover:bg-paper" onClick={(e) => setCoverMenu(e.currentTarget.getBoundingClientRect())}>Change cover</button>
              <button className="rounded-md bg-paper/90 px-2 py-1 text-[12px] text-ink-muted shadow-card hover:bg-paper" onClick={() => void update(id, { cover: '' })}>Remove</button>
            </div>
          </div>
        )}

        <div className={cn('page-width', full && 'is-full', mode === 'peek' && '!px-12')}>
          <div className={cn('group/head relative', summary.cover ? (summary.icon ? '-mt-[42px]' : 'pt-6') : summary.icon ? 'pt-12' : 'pt-16')}>
            {summary.icon && (
              <button className="mb-1 flex h-[78px] w-[78px] items-center justify-center rounded-lg text-[64px] leading-none hover:bg-hover" onClick={(e) => setEmoji(e.currentTarget.getBoundingClientRect())} aria-label="Change icon">
                {summary.icon}
              </button>
            )}
            <div className="flex h-7 items-center gap-1 opacity-0 transition-opacity group-hover/head:opacity-100 focus-within:opacity-100">
              {!summary.icon && <button className="btn btn-ghost h-7 px-1.5 text-[14px] text-ink-faint" onClick={(e) => setEmoji(e.currentTarget.getBoundingClientRect())}><SmilePlus size={15} />Add icon</button>}
              {!summary.cover && <button className="btn btn-ghost h-7 px-1.5 text-[14px] text-ink-faint" onClick={() => void update(id, { cover: Object.keys(covers)[Math.floor(Math.random() * 8)] })}><ImagePlus size={15} />Add cover</button>}
            </div>
            <textarea
              ref={titleRef}
              rows={1}
              value={title}
              onChange={(e) => changeTitle(e.target.value.replace(/\n/g, ''))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || (e.key === 'ArrowDown' && !isDatabase)) { e.preventDefault(); if (!isDatabase) focusFirstBlock(); }
              }}
              onBlur={() => { window.clearTimeout(titleTimer.current); if (title !== summary.title) void update(id, { title }); }}
              placeholder={isDatabase ? 'Untitled database' : 'New page'}
              className="block w-full resize-none overflow-hidden bg-transparent pb-1 text-[40px] font-bold leading-[1.2] text-ink-strong outline-none placeholder:text-ink-faint/60"
              aria-label="Page title"
            />
          </div>

          {isRow && parent?.database && <RowProperties dbId={parent.id} rowId={id} />}

          {isDatabase ? (
            <div className="pb-16 pt-2"><DatabaseView dbId={id} /></div>
          ) : (
            <div ref={editorWrap} className={cn('pt-1', isRow && 'mt-2 border-t border-line pt-4')}>
              <Editor key={id} pageId={id} blocks={page.content} onChange={onBlocks} onExitTop={() => titleRef.current?.focus()} />
            </div>
          )}
        </div>
      </div>

      {menu && <PageMenu page={summary} anchor={menu} onClose={() => setMenu(null)} inHeader />}
      {emoji && <EmojiPicker anchor={emoji} onClose={() => setEmoji(null)} onPick={(icon) => void update(id, { icon })} onRemove={summary.icon ? () => void update(id, { icon: '' }) : undefined} />}
      {coverMenu && (
        <ImagePicker anchor={coverMenu} onClose={() => setCoverMenu(null)} align="end"
          gallery={<CoverGallery value={summary.cover} onPick={(key) => { void update(id, { cover: key }); setCoverMenu(null); }} />}
          onPick={(src) => void update(id, { cover: src })} />
      )}
    </div>
  );
}

function RowProperties({ dbId, rowId }: { dbId: number; rowId: number }) {
  const { pages, update } = usePages();
  const db = pages[dbId];
  const row = pages[rowId];
  const [menu, setMenu] = useState<{ prop: Property; anchor: Anchor } | null>(null);
  if (!db?.database || !row) return null;
  const def = db.database;
  return (
    <div className="pb-1 pt-1">
      {def.properties.filter((p) => p.type !== 'title').map((prop) => (
        <div key={prop.id} className="flex min-h-[34px] items-start">
          <button className="flex h-[34px] w-[160px] shrink-0 items-center gap-1.5 rounded-md px-1.5 text-left text-[14px] text-ink-muted hover:bg-hover"
            onClick={(e) => setMenu({ prop, anchor: e.currentTarget.getBoundingClientRect() })}>
            <PropertyIcon type={prop.type} size={16} /><span className="truncate">{prop.name}</span>
          </button>
          <div className="min-w-0 flex-1 rounded-md hover:bg-hover"><ValueEditor db={db} row={row} prop={prop} className="min-h-[34px]" /></div>
        </div>
      ))}
      <button className="flex h-[34px] items-center gap-1.5 rounded-md px-1.5 text-[14px] text-ink-faint hover:bg-hover"
        onClick={(e) => {
          const prop: Property = { id: uid(), name: 'Text', type: 'text' };
          void update(db.id, { database: { ...def, properties: [...def.properties, prop] } });
          setMenu({ prop, anchor: e.currentTarget.getBoundingClientRect() });
        }}>
        <Plus size={15} />Add a property
      </button>
      {menu && (
        <PropertyMenu anchor={menu.anchor} def={def} prop={def.properties.find((p) => p.id === menu.prop.id) ?? menu.prop}
          onChange={(next) => void update(db.id, { database: next })} onClose={() => setMenu(null)} />
      )}
    </div>
  );
}
