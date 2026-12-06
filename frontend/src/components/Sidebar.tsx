import { format, isToday, isTomorrow, parseISO } from 'date-fns';
import {
  CalendarDays, ChevronDown, ChevronRight, ChevronsLeft, Home, Library, LogOut, Moon, MoreHorizontal, NotebookPen, Plus, Search, Settings, SquarePen, Sun, Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState, type DragEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { pageTitle, usePages } from '../context/PagesContext';
import { useTheme } from '../context/ThemeContext';
import { dateOf } from '../lib/database';
import { cn, initials, localDateString, modKey } from '../lib/utils';
import type { PageSummary } from '../types';
import PageIcon from './PageIcon';
import PageMenu from './PageMenu';
import TeamSettings, { NewTeam, TeamIcon } from './TeamSettings';
import { MenuItem, Popover, type Anchor } from './ui';

const EXPANDED = 'notecraft.expanded';

export function useUpcoming(limit = 4) {
  const { pages, alive } = usePages();
  return useMemo(() => {
    const today = localDateString();
    const events: { row: PageSummary; db: PageSummary; start: string }[] = [];
    for (const db of Object.values(pages)) {
      if (db.kind !== 'database' || !db.database || !alive(db)) continue;
      const prop = db.database.properties.find((p) => p.type === 'date');
      if (!prop) continue;
      for (const row of Object.values(pages)) {
        if (row.parent_id !== db.id || row.trashed_at) continue;
        const date = dateOf(row.props[prop.id]);
        if (date && (date.end ?? date.start).slice(0, 10) >= today) events.push({ row, db, start: date.start });
      }
    }
    return events.sort((a, b) => a.start.localeCompare(b.start)).slice(0, limit);
  }, [pages, alive, limit]);
}

export const eventDay = (start: string) => {
  const date = parseISO(start);
  const day = isToday(date) ? 'Today' : isTomorrow(date) ? 'Tomorrow' : format(date, 'EEE, MMM d');
  return start.length > 10 ? `${day} · ${format(date, 'h:mm a')}` : day;
};

export default function Sidebar({ onCollapse, mobile, onNavigate }: { onCollapse: () => void; mobile: boolean; onNavigate: () => void }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { childrenOf, pages, create, setSearchOpen, setPeek, meetingsDb, alive, teams, update } = usePages();
  const [dropSpace, setDropSpace] = useState<number | null | undefined>(undefined);
  // Dropping a page on a teamspace's name, or on "Private", moves it to the top level there.
  const spaceDrop = (teamId: number | null) => ({
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes('application/x-notecraft-page')) return;
      event.preventDefault();
      setDropSpace(teamId);
    },
    onDragLeave: () => setDropSpace(undefined),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setDropSpace(undefined);
      const id = Number(event.dataTransfer.getData('application/x-notecraft-page'));
      const page = pages[id];
      if (!page || (page.parent_id === null && (page.team_id ?? null) === teamId)) return;
      void update(id, { parent_id: null, team_id: teamId });
      if (teamId) toggle(-teamId, true);
    },
  });
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [account, setAccount] = useState<Anchor | null>(null);
  const [teamSettings, setTeamSettings] = useState<number | null>(null);
  const [newTeam, setNewTeam] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(() => { try { return new Set(JSON.parse(localStorage.getItem(EXPANDED) ?? '[]')); } catch { return new Set(); } });
  const upcoming = useUpcoming(3);

  useEffect(() => { localStorage.setItem(EXPANDED, JSON.stringify([...expanded])); }, [expanded]);
  const toggle = (id: number, open?: boolean) => setExpanded((current) => {
    const next = new Set(current);
    if (open ?? !next.has(id)) next.add(id); else next.delete(id);
    return next;
  });

  // Keep the open page's parents expanded.
  const openId = Number(/^\/p\/(\d+)/.exec(pathname)?.[1] ?? 0);
  useEffect(() => {
    if (!openId) return;
    const chain: number[] = [];
    for (let p = pages[openId]?.parent_id ? pages[pages[openId].parent_id!] : undefined; p; p = p.parent_id ? pages[p.parent_id] : undefined) chain.push(p.id);
    if (chain.some((id) => !expanded.has(id))) setExpanded((current) => new Set([...current, ...chain]));
  }, [openId, pages]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (to: string) => { navigate(to); onNavigate(); };
  const newPage = async (parentId: number | null = null, teamId: number | null = null) => {
    const page = await create({ parent_id: parentId, team_id: parentId ? undefined : teamId });
    if (parentId) toggle(parentId, true);
    if (teamId && !parentId) toggle(-teamId, true);
    go(`/p/${page.id}`);
  };

  const roots = childrenOf(null, null);
  const favorites = Object.values(pages).filter((p) => p.is_favorite && alive(p)).sort((a, b) => a.title.localeCompare(b.title));
  const workspace = `${user?.name?.split(' ')[0] ?? 'My'}'s Notecraft`;

  return (
    <nav aria-label="Sidebar" className="flex h-full w-full flex-col bg-side">
      <div className="flex h-11 shrink-0 items-center gap-1 px-2">
        <button className="side-item h-8 min-w-0 flex-1 gap-2 px-1.5 text-ink" onClick={(e) => setAccount(e.currentTarget.getBoundingClientRect())}>
          <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded bg-ink-faint/25 text-[12px] font-semibold text-ink-muted">{initials(user?.name ?? '?').slice(0, 1)}</span>
          <span className="truncate">{workspace}</span><ChevronDown size={14} className="shrink-0 text-ink-faint" />
        </button>
        <button className="icon-btn" aria-label="Close sidebar" title={`Close sidebar (${modKey}\\)`} onClick={onCollapse}><ChevronsLeft size={18} /></button>
        <button className="icon-btn" aria-label="New page" title="New page" onClick={() => void newPage()}><SquarePen size={16} /></button>
      </div>

      <div className="px-2 pb-1">
        <button className="flex h-[30px] w-full items-center gap-2 rounded-md border border-line bg-paper/60 px-2 text-[14px] text-ink-faint hover:bg-hover" onClick={() => setSearchOpen(true)}>
          <Search size={15} /><span className="flex-1 text-left">Search</span><span className="rounded border border-line px-1 text-[11px]">{modKey}K</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3 scroll-thin">
        <div className="flex items-center gap-1 py-1">
          <Link to="/" onClick={onNavigate} className={cn('side-item w-auto', pathname === '/' && 'is-current')}><Home size={16} />Home</Link>
          <Link to="/calendar" onClick={onNavigate} className={cn('icon-btn', pathname === '/calendar' && 'bg-hover text-ink')} aria-label="Calendar" title="Calendar"><CalendarDays size={16} /></Link>
        </div>
        <button className="side-item" onClick={() => void newPage()}><SquarePen size={16} />New page</button>
        <Link to="/library" onClick={onNavigate} className={cn('side-item', pathname === '/library' && 'is-current')}><Library size={16} />Library</Link>

        <div className="mt-4">
          <div className="side-title mb-0.5">Upcoming events</div>
          {upcoming.length ? upcoming.map(({ row, start }) => (
            <button key={row.id} className="side-item h-auto py-1" onClick={() => { setPeek(row.id); onNavigate(); }}>
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#eb5757]/15 text-[10px] font-bold text-[#eb5757]">{parseISO(start).getDate()}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-ink">{pageTitle(row)}</span>
                <span className="block truncate text-[12px] font-normal text-ink-faint">{eventDay(start)}</span>
              </span>
            </button>
          )) : (
            <Link to="/calendar" onClick={onNavigate} className="side-item text-ink-faint"><CalendarDays size={16} className="text-[#eb5757]" />Nothing scheduled</Link>
          )}
        </div>

        {favorites.length > 0 && (
          <div className="mt-4">
            <div className="side-title mb-0.5">Favorites</div>
            {favorites.map((page) => <TreeItem key={`fav-${page.id}`} page={page} depth={0} expanded={expanded} toggle={toggle} onNavigate={onNavigate} onAddChild={newPage} draggableItem={false} />)}
          </div>
        )}

        <div className="group/teams mt-4">
          <div className="mb-0.5 flex items-center pr-1">
            <span className="side-title flex-1">Teamspaces</span>
            <button className="icon-btn-sm opacity-0 group-hover/teams:opacity-100" aria-label="Create a teamspace" title="Create a teamspace" onClick={() => setNewTeam(true)}><Plus size={14} /></button>
          </div>
          {teams.map((team) => {
            const open = expanded.has(-team.id);
            const teamRoots = childrenOf(null, team.id);
            return (
              <div key={team.id}>
                <div className={cn('group/team side-item cursor-pointer pr-1', dropSpace === team.id && 'bg-accent/15 ring-1 ring-accent/40')} onClick={() => toggle(-team.id)} role="treeitem" aria-expanded={open}
                  {...spaceDrop(team.id)}
                  onContextMenu={(e) => { e.preventDefault(); setTeamSettings(team.id); }}>
                  <span className="relative flex h-[22px] w-[22px] shrink-0 items-center justify-center">
                    <span className="group-hover/team:invisible"><TeamIcon team={team} size={18} /></span>
                    <ChevronRight size={14} className={cn('invisible absolute text-ink-faint transition-transform group-hover/team:visible', open && 'rotate-90')} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{team.name}</span>
                  <span className="flex shrink-0 items-center opacity-0 group-hover/team:opacity-100">
                    <button className="icon-btn-sm h-[22px] w-[22px]" aria-label={`${team.name} settings`} title="Members and settings" onClick={(e) => { e.stopPropagation(); setTeamSettings(team.id); }}><MoreHorizontal size={14} /></button>
                    <button className="icon-btn-sm h-[22px] w-[22px]" aria-label={`Add a page to ${team.name}`} onClick={(e) => { e.stopPropagation(); void newPage(null, team.id); }}><Plus size={14} /></button>
                  </span>
                </div>
                {open && (teamRoots.length
                  ? teamRoots.map((page) => <TreeItem key={page.id} page={page} depth={1} expanded={expanded} toggle={toggle} onNavigate={onNavigate} onAddChild={newPage} />)
                  : <button className="side-item pl-[30px] font-normal text-ink-faint" onClick={() => void newPage(null, team.id)}><Plus size={14} />Add a page</button>)}
              </div>
            );
          })}
          {!teams.length && <button className="side-item font-normal text-ink-faint" onClick={() => setNewTeam(true)}><Plus size={16} />Create a teamspace</button>}
        </div>

        <div className="group/private mt-4">
          <div className={cn('mb-0.5 flex items-center rounded-md pr-1', dropSpace === null && 'bg-accent/15 ring-1 ring-accent/40')} {...spaceDrop(null)}>
            <span className="side-title flex-1">Private</span>
            <button className="icon-btn-sm opacity-0 group-hover/private:opacity-100" aria-label="Add a page" onClick={() => void newPage()}><Plus size={14} /></button>
          </div>
          {roots.map((page) => <TreeItem key={page.id} page={page} depth={0} expanded={expanded} toggle={toggle} onNavigate={onNavigate} onAddChild={newPage} />)}
          {!roots.length && <div className="px-2 py-1 text-[13px] text-ink-faint">No pages yet</div>}
        </div>

        {meetingsDb === undefined && (
          <button className="side-item mt-1 text-ink-faint" onClick={() => go('/library?tab=meetings')}><NotebookPen size={16} />Meeting notes</button>
        )}
      </div>

      <div className="shrink-0 border-t border-line px-2 py-1.5">
        <Link to="/trash" onClick={onNavigate} className={cn('side-item', pathname === '/trash' && 'is-current')}><Trash2 size={16} />Trash</Link>
        <Link to="/settings" onClick={onNavigate} className={cn('side-item', pathname === '/settings' && 'is-current')}><Settings size={16} />Settings</Link>
      </div>

      {account && (
        <Popover anchor={account} onClose={() => setAccount(null)} className="w-[260px]">
          <div className="px-2 py-1.5">
            <div className="truncate text-[14px] font-medium text-ink">{user?.name}</div>
            <div className="truncate text-[12px] text-ink-faint">{user?.email}</div>
          </div>
          <div className="menu-sep" />
          <button className="menu-item" onClick={() => { toggleTheme(); setAccount(null); }}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
          <button className="menu-item" onClick={() => { setAccount(null); go('/settings'); }}><Settings size={16} />Settings</button>
          <MenuItem icon={<Plus size={16} />} onClick={() => { setAccount(null); setNewTeam(true); }}>Create a teamspace</MenuItem>
          <button className="menu-item" onClick={() => { logout(); navigate('/login'); }}><LogOut size={16} />Log out</button>
        </Popover>
      )}
      {mobile && null}
      {newTeam && <NewTeam onClose={() => setNewTeam(false)} onCreated={(team) => { setNewTeam(false); toggle(-team.id, true); setTeamSettings(team.id); }} />}
      {teamSettings !== null && <TeamSettings teamId={teamSettings} onClose={() => setTeamSettings(null)} />}
    </nav>
  );
}

function TreeItem({ page, depth, expanded, toggle, onNavigate, onAddChild, draggableItem = true }: {
  page: PageSummary;
  depth: number;
  expanded: Set<number>;
  toggle: (id: number, open?: boolean) => void;
  onNavigate: () => void;
  onAddChild: (parentId: number) => Promise<void>;
  draggableItem?: boolean;
}) {
  const { childrenOf, setPeek, update, pages } = usePages();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState<Anchor | null>(null);
  const [rename, setRename] = useState<Anchor | null>(null);
  const [drop, setDrop] = useState<'before' | 'inside' | 'after' | null>(null);
  const open = expanded.has(page.id);
  const isDb = page.kind === 'database';
  const kids = isDb ? [] : childrenOf(page.id);
  const current = pathname === `/p/${page.id}`;

  const click = (event: ReactMouseEvent) => {
    if (event.altKey) { setPeek(page.id); return; }
    if (event.metaKey || event.ctrlKey) { window.open(`/p/${page.id}`, '_blank', 'noopener'); return; }
    navigate(`/p/${page.id}`);
    onNavigate();
  };

  const onDragOver = (event: DragEvent) => {
    if (!draggableItem || !event.dataTransfer.types.includes('application/x-notecraft-page')) return;
    event.preventDefault();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const y = event.clientY - rect.top;
    setDrop(y < rect.height * 0.28 ? 'before' : y > rect.height * 0.72 ? 'after' : isDb ? 'after' : 'inside');
  };
  const onDrop = async (event: DragEvent) => {
    event.preventDefault();
    const where = drop;
    setDrop(null);
    const draggedId = Number(event.dataTransfer.getData('application/x-notecraft-page'));
    if (!draggedId || draggedId === page.id || !where) return;
    for (let p: PageSummary | undefined = page; p; p = p.parent_id ? pages[p.parent_id] : undefined) if (p.id === draggedId) return;
    if (where === 'inside') { await update(draggedId, { parent_id: page.id }); toggle(page.id, true); return; }
    // Reorder among this page's siblings.
    const siblings = childrenOf(page.parent_id, page.team_id).filter((p) => p.id !== draggedId);
    const index = siblings.findIndex((p) => p.id === page.id) + (where === 'after' ? 1 : 0);
    const order = [...siblings.slice(0, index), pages[draggedId], ...siblings.slice(index)];
    await Promise.all(order.map((p, i) => (p.id === draggedId
      ? update(p.id, page.parent_id ? { parent_id: page.parent_id, position: i } : { parent_id: null, team_id: page.team_id, position: i })
      : p.position !== i ? update(p.id, { position: i }) : null)));
  };

  return (
    <div>
      <div
        className={cn('group/tree side-item relative cursor-pointer pr-1', current && 'is-current', drop === 'inside' && 'bg-accent/15 ring-1 ring-accent/40')}
        style={{ paddingLeft: 8 + depth * 14 }}
        onClick={click}
        onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}
        draggable={draggableItem}
        onDragStart={(e) => { e.dataTransfer.setData('application/x-notecraft-page', String(page.id)); e.dataTransfer.effectAllowed = 'move'; }}
        onDragOver={onDragOver}
        onDragLeave={() => setDrop(null)}
        onDrop={(e) => void onDrop(e)}
        role="treeitem"
        aria-expanded={isDb ? undefined : open}
        aria-current={current ? 'page' : undefined}
      >
        {drop === 'before' && <span className="pointer-events-none absolute inset-x-1 top-0 h-0.5 bg-accent/70" />}
        {drop === 'after' && <span className="pointer-events-none absolute inset-x-1 bottom-0 h-0.5 bg-accent/70" />}
        <span className="relative flex h-[22px] w-[22px] shrink-0 items-center justify-center">
          <span className={cn(!isDb && 'group-hover/tree:invisible')}><PageIcon page={page} size={18} /></span>
          {!isDb && (
            <button className="icon-btn-sm invisible absolute inset-0 h-[22px] w-[22px] group-hover/tree:visible" aria-label={open ? 'Collapse' : 'Expand'}
              onClick={(e) => { e.stopPropagation(); toggle(page.id); }}>
              <ChevronRight size={14} className={cn('transition-transform', open && 'rotate-90')} />
            </button>
          )}
        </span>
        <span className="min-w-0 flex-1 truncate">{pageTitle(page)}</span>
        <span className="flex shrink-0 items-center opacity-0 group-hover/tree:opacity-100">
          <button className="icon-btn-sm h-[22px] w-[22px]" aria-label="Page options" onClick={(e) => { e.stopPropagation(); setMenu(e.currentTarget.getBoundingClientRect()); }}><MoreHorizontal size={14} /></button>
          {!isDb && <button className="icon-btn-sm h-[22px] w-[22px]" aria-label="Add a page inside" onClick={(e) => { e.stopPropagation(); void onAddChild(page.id); }}><Plus size={14} /></button>}
        </span>
      </div>
      {open && !isDb && (
        kids.length
          ? kids.map((kid) => <TreeItem key={kid.id} page={kid} depth={depth + 1} expanded={expanded} toggle={toggle} onNavigate={onNavigate} onAddChild={onAddChild} draggableItem={draggableItem} />)
          : <div className="py-1 text-[13px] text-ink-faint" style={{ paddingLeft: 30 + depth * 14 }}>No pages inside</div>
      )}
      {menu && <PageMenu page={page} anchor={menu} onClose={() => setMenu(null)} onRename={() => setRename(menu)} />}
      {rename && <RenamePopover page={page} anchor={rename} onClose={() => setRename(null)} />}
    </div>
  );
}

function RenamePopover({ page, anchor, onClose }: { page: PageSummary; anchor: Anchor; onClose: () => void }) {
  const { update } = usePages();
  const [value, setValue] = useState(page.title);
  const save = () => { if (value !== page.title) void update(page.id, { title: value }); onClose(); };
  return (
    <Popover anchor={anchor} onClose={save} className="w-[300px] p-1.5">
      <div className="flex items-center gap-1.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-md border border-line"><PageIcon page={page} size={18} /></span>
        <input className="field h-7" autoFocus value={value} onFocus={(e) => e.target.select()} onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') save(); }} aria-label="Page name" />
      </div>
    </Popover>
  );
}
