import {
  ArrowUpDown, Calendar, Copy, Eye, EyeOff, GalleryVerticalEnd, GanttChart, KanbanSquare, ListFilter, Maximize2, Pencil, Plus, Rows3, Search, Table2, Trash2, X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePages } from '../../context/PagesContext';
import { applyView, newView, opsFor, viewTypes } from '../../lib/database';
import { cn, uid } from '../../lib/utils';
import type { DatabaseDef, PageSummary, PropValue, View, ViewType } from '../../types';
import { MenuItem, Popover, type Anchor } from '../ui';
import BoardView from './BoardView';
import CalendarView from './CalendarView';
import GalleryView from './GalleryView';
import { PropertyIcon } from './PropertyMenu';
import TableView from './TableView';
import TimelineView from './TimelineView';

export const viewIcons: Record<ViewType, LucideIcon> = {
  table: Table2, board: KanbanSquare, calendar: Calendar, gallery: GalleryVerticalEnd, list: Rows3, timeline: GanttChart,
};

export interface ViewProps {
  db: PageSummary;
  def: DatabaseDef;
  view: View;
  rows: PageSummary[];
  onOpen: (row: PageSummary) => void;
  onAdd: (props?: Record<string, PropValue>, open?: boolean) => Promise<PageSummary>;
  onChangeDef: (def: DatabaseDef) => void;
}

const VIEW_KEY = 'notecraft.view.';

/** A database: its views as tabs, a toolbar, and the chosen view. Used inline in pages and as a full page. */
export default function DatabaseView({ dbId, inline = false }: { dbId: number; inline?: boolean }) {
  const { pages, update, create, setPeek, alive } = usePages();
  const navigate = useNavigate();
  const db = pages[dbId];
  const def = db?.database;
  const [viewId, setViewId] = useState(() => localStorage.getItem(VIEW_KEY + dbId) ?? '');
  const [search, setSearch] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ kind: 'filter' | 'sort' | 'props' | 'add' | 'view'; anchor: Anchor } | null>(null);

  const view = def?.views.find((v) => v.id === viewId) ?? def?.views[0];
  useEffect(() => { if (view) localStorage.setItem(VIEW_KEY + dbId, view.id); }, [view, dbId]);

  const allRows = useMemo(() => Object.values(pages).filter((p) => p.parent_id === dbId && !p.trashed_at), [pages, dbId]);
  const rows = useMemo(() => (def && view ? applyView(allRows, def, view, search ?? '') : []), [allRows, def, view, search]);

  if (!db || !alive(db)) {
    return <div className="my-2 rounded-md border border-dashed border-line px-3 py-4 text-[14px] text-ink-faint">This database was moved to the Trash.</div>;
  }
  if (!def || !view) return null;

  const changeDef = (next: DatabaseDef) => void update(db.id, { database: next });
  const changeView = (changes: Partial<View>) => changeDef({ ...def, views: def.views.map((v) => (v.id === view.id ? { ...v, ...changes } : v)) });

  const onAdd = async (props: Record<string, PropValue> = {}, open = false) => {
    // New rows inherit what the view filters on, so they stay visible.
    const inherited: Record<string, PropValue> = {};
    for (const filter of view.filters ?? []) {
      const prop = def.properties.find((p) => p.id === filter.prop);
      if (!prop || filter.op !== 'is' || !filter.value) continue;
      const option = prop.options?.find((o) => o.name.toLowerCase() === filter.value!.toLowerCase());
      if (option) inherited[prop.id] = prop.type === 'multi_select' ? [option.id] : option.id;
    }
    if (view.filters?.some((f) => f.op === 'checked')) for (const f of view.filters) if (f.op === 'checked') inherited[f.prop] = true;
    const row = await create({ parent_id: db.id, props: { ...inherited, ...props } });
    if (open) setPeek(row.id);
    return row;
  };

  const shared: ViewProps = { db, def, view, rows, onOpen: (row) => setPeek(row.id), onAdd, onChangeDef: changeDef };
  const activeFilters = view.filters?.length ?? 0;
  const activeSorts = view.sorts?.length ?? 0;

  return (
    <div className={cn('relative my-1', inline && 'my-3')} contentEditable={false}>
      {inline && (
        <input
          className="mb-1 w-full bg-transparent text-[20px] font-bold text-ink-strong outline-none placeholder:text-ink-faint"
          defaultValue={db.title}
          key={db.title}
          placeholder="Untitled database"
          onBlur={(e) => e.target.value !== db.title && void update(db.id, { title: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        />
      )}
      <div className="flex min-h-[40px] items-center gap-1 border-b border-line pb-1">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto scroll-thin">
          {def.views.map((v) => {
            const Icon = viewIcons[v.type];
            return (
              <button
                key={v.id}
                className={cn('tab-pill', v.id === view.id && 'is-current')}
                onClick={(e) => (v.id === view.id ? setMenu({ kind: 'view', anchor: e.currentTarget.getBoundingClientRect() }) : setViewId(v.id))}
              >
                <Icon size={15} />{v.name}
              </button>
            );
          })}
          <button className="icon-btn" aria-label="Add a view" onClick={(e) => setMenu({ kind: 'add', anchor: e.currentTarget.getBoundingClientRect() })}><Plus size={16} /></button>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button className={cn('icon-btn', activeFilters > 0 && 'text-accent')} aria-label="Filter" title="Filter" onClick={(e) => setMenu({ kind: 'filter', anchor: e.currentTarget.getBoundingClientRect() })}><ListFilter size={16} /></button>
          <button className={cn('icon-btn', activeSorts > 0 && 'text-accent')} aria-label="Sort" title="Sort" onClick={(e) => setMenu({ kind: 'sort', anchor: e.currentTarget.getBoundingClientRect() })}><ArrowUpDown size={16} /></button>
          {search === null
            ? <button className="icon-btn" aria-label="Search" title="Search" onClick={() => setSearch('')}><Search size={16} /></button>
            : (
              <div className="flex h-7 items-center gap-1 rounded-md px-1.5 ring-1 ring-line">
                <Search size={14} className="text-ink-faint" />
                <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Type to search…" className="w-28 bg-transparent text-[14px] outline-none"
                  onKeyDown={(e) => { if (e.key === 'Escape') setSearch(null); }} onBlur={() => { if (!search) setSearch(null); }} />
                <button className="icon-btn-sm" onClick={() => setSearch(null)} aria-label="Clear search"><X size={12} /></button>
              </div>
            )}
          <button className="icon-btn" aria-label="Properties" title="Properties" onClick={(e) => setMenu({ kind: 'props', anchor: e.currentTarget.getBoundingClientRect() })}><Eye size={16} /></button>
          {inline && <button className="icon-btn" aria-label="Open as full page" title="Open as full page" onClick={() => navigate(`/p/${db.id}`)}><Maximize2 size={15} /></button>}
          <button className="btn btn-primary ml-1 h-7 px-2.5" onClick={() => void onAdd({}, true)}>New</button>
        </div>
      </div>

      {(activeFilters > 0 || activeSorts > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line py-1.5">
          {view.sorts?.map((sort) => {
            const prop = def.properties.find((p) => p.id === sort.prop);
            return prop && (
              <button key={sort.prop} className="chip h-6 gap-1 rounded-full border border-accent/30 bg-accent/10 px-2 text-accent" onClick={(e) => setMenu({ kind: 'sort', anchor: e.currentTarget.getBoundingClientRect() })}>
                <ArrowUpDown size={12} />{prop.name}: {sort.dir === 'asc' ? 'Ascending' : 'Descending'}
              </button>
            );
          })}
          {view.filters?.map((filter) => {
            const prop = def.properties.find((p) => p.id === filter.prop);
            const op = prop && opsFor(prop.type).find((o) => o.op === filter.op)?.label;
            return prop && (
              <button key={filter.id} className="chip h-6 gap-1 rounded-full border border-accent/30 bg-accent/10 px-2 text-accent" onClick={(e) => setMenu({ kind: 'filter', anchor: e.currentTarget.getBoundingClientRect() })}>
                <ListFilter size={12} />{prop.name}: {op?.toLowerCase()} {filter.value}
              </button>
            );
          })}
        </div>
      )}

      <div className="pt-1">
        {view.type === 'table' && <TableView {...shared} />}
        {view.type === 'board' && <BoardView {...shared} />}
        {view.type === 'calendar' && <CalendarView {...shared} />}
        {view.type === 'timeline' && <TimelineView {...shared} />}
        {(view.type === 'gallery' || view.type === 'list') && <GalleryView {...shared} />}
      </div>

      {menu?.kind === 'add' && (
        <Popover anchor={menu.anchor} onClose={() => setMenu(null)} className="w-[220px]">
          <div className="menu-label">Add a view</div>
          {viewTypes.map(({ type, label }) => {
            const Icon = viewIcons[type];
            return <MenuItem key={type} icon={<Icon size={16} />} onClick={() => {
              const created = newView(type, def);
              changeDef({ ...def, views: [...def.views, created] });
              setViewId(created.id);
              setMenu(null);
            }}>{label}</MenuItem>;
          })}
        </Popover>
      )}
      {menu?.kind === 'view' && <ViewMenu anchor={menu.anchor} def={def} view={view} onChangeDef={changeDef} onClose={() => setMenu(null)} onSelect={setViewId} />}
      {menu?.kind === 'filter' && <FilterMenu anchor={menu.anchor} def={def} view={view} onChange={changeView} onClose={() => setMenu(null)} />}
      {menu?.kind === 'sort' && <SortMenu anchor={menu.anchor} def={def} view={view} onChange={changeView} onClose={() => setMenu(null)} />}
      {menu?.kind === 'props' && (
        <Popover anchor={menu.anchor} align="end" onClose={() => setMenu(null)} className="w-[250px]">
          <div className="menu-label">Shown in this view</div>
          {def.properties.map((prop) => {
            const hidden = view.hidden?.includes(prop.id);
            return (
              <button key={prop.id} className="menu-item" disabled={prop.type === 'title'}
                onClick={() => changeView({ hidden: hidden ? (view.hidden ?? []).filter((id) => id !== prop.id) : [...(view.hidden ?? []), prop.id] })}>
                <PropertyIcon type={prop.type} size={16} /><span className="flex-1 truncate">{prop.name}</span>
                {prop.type !== 'title' && (hidden ? <EyeOff size={15} className="text-ink-faint" /> : <Eye size={15} />)}
              </button>
            );
          })}
        </Popover>
      )}
    </div>
  );
}

function ViewMenu({ anchor, def, view, onChangeDef, onClose, onSelect }: {
  anchor: Anchor; def: DatabaseDef; view: View; onChangeDef: (def: DatabaseDef) => void; onClose: () => void; onSelect: (id: string) => void;
}) {
  const [name, setName] = useState(view.name);
  const save = (changes: Partial<View>) => onChangeDef({ ...def, views: def.views.map((v) => (v.id === view.id ? { ...v, ...changes } : v)) });
  const dateProps = def.properties.filter((p) => p.type === 'date');
  const groupProps = def.properties.filter((p) => p.type === 'select' || p.type === 'status');
  return (
    <Popover anchor={anchor} onClose={() => { if (name.trim() && name !== view.name) save({ name: name.trim() }); onClose(); }} className="w-[260px]">
      <div className="flex items-center gap-1 px-1 pb-1">
        <Pencil size={14} className="shrink-0 text-ink-faint" />
        <input className="field h-7" value={name} autoFocus onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { save({ name: name.trim() || view.name }); onClose(); } }} aria-label="View name" />
      </div>
      <div className="menu-label">Layout</div>
      <div className="grid grid-cols-3 gap-1 px-1">
        {viewTypes.map(({ type, label }) => {
          const Icon = viewIcons[type];
          return (
            <button key={type} onClick={() => save({ ...newView(type, def), id: view.id, name: view.name === viewTypes.find((t) => t.type === view.type)?.label ? label : view.name, filters: view.filters, sorts: view.sorts, hidden: view.hidden })}
              className={cn('flex flex-col items-center gap-1 rounded-md border px-1 py-2 text-[12px] hover:bg-hover', type === view.type ? 'border-accent text-accent' : 'border-line text-ink-muted')}>
              <Icon size={16} />{label}
            </button>
          );
        })}
      </div>
      {view.type === 'board' && (
        <>
          <div className="menu-label">Group by</div>
          {groupProps.length ? groupProps.map((p) => <MenuItem key={p.id} active={view.groupBy === p.id} icon={<PropertyIcon type={p.type} size={16} />} onClick={() => save({ groupBy: p.id })}>{p.name}</MenuItem>)
            : <div className="px-2 py-1 text-[13px] text-ink-faint">Add a Select or Status property to group by.</div>}
        </>
      )}
      {(view.type === 'calendar' || view.type === 'timeline') && (
        <>
          <div className="menu-label">Show by</div>
          {dateProps.length ? dateProps.map((p) => <MenuItem key={p.id} active={view.dateProp === p.id} icon={<PropertyIcon type="date" size={16} />} onClick={() => save({ dateProp: p.id })}>{p.name}</MenuItem>)
            : <div className="px-2 py-1 text-[13px] text-ink-faint">Add a Date property to place rows.</div>}
        </>
      )}
      <div className="menu-sep" />
      <MenuItem icon={<Copy size={16} />} onClick={() => {
        const copy = { ...view, id: uid(), name: `${view.name} (copy)` };
        onChangeDef({ ...def, views: [...def.views, copy] });
        onSelect(copy.id);
        onClose();
      }}>Duplicate view</MenuItem>
      {def.views.length > 1 && <MenuItem icon={<Trash2 size={16} />} danger onClick={() => { onChangeDef({ ...def, views: def.views.filter((v) => v.id !== view.id) }); onClose(); }}>Delete view</MenuItem>}
    </Popover>
  );
}

function FilterMenu({ anchor, def, view, onChange, onClose }: { anchor: Anchor; def: DatabaseDef; view: View; onChange: (changes: Partial<View>) => void; onClose: () => void }) {
  const filters = view.filters ?? [];
  const set = (next: typeof filters) => onChange({ filters: next });
  return (
    <Popover anchor={anchor} align="end" onClose={onClose} className="w-[440px] max-w-[calc(100vw-16px)] p-2">
      {filters.length === 0 && <div className="px-1 pb-2 text-[14px] text-ink-faint">No filters applied to this view.</div>}
      {filters.map((filter) => {
        const prop = def.properties.find((p) => p.id === filter.prop) ?? def.properties[0];
        const ops = opsFor(prop.type);
        const needsValue = !['empty', 'not_empty', 'checked', 'unchecked'].includes(filter.op);
        const update = (changes: Partial<typeof filter>) => set(filters.map((f) => (f.id === filter.id ? { ...f, ...changes } : f)));
        return (
          <div key={filter.id} className="mb-1.5 flex items-center gap-1.5">
            <select className="field h-7 w-[130px] px-1.5" value={filter.prop} onChange={(e) => {
              const next = def.properties.find((p) => p.id === e.target.value)!;
              update({ prop: next.id, op: opsFor(next.type)[0].op, value: '' });
            }}>
              {def.properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select className="field h-7 w-[130px] px-1.5" value={filter.op} onChange={(e) => update({ op: e.target.value as typeof filter.op })}>
              {ops.map((o) => <option key={o.op} value={o.op}>{o.label}</option>)}
            </select>
            {needsValue && (prop.options
              ? <select className="field h-7 flex-1 px-1.5" value={filter.value ?? ''} onChange={(e) => update({ value: e.target.value })}>
                  <option value="">Choose…</option>{prop.options.map((o) => <option key={o.id} value={o.name}>{o.name}</option>)}
                </select>
              : <input className="field h-7 flex-1" value={filter.value ?? ''} placeholder="Value" onChange={(e) => update({ value: e.target.value })} />)}
            {!needsValue && <span className="flex-1" />}
            <button className="icon-btn" aria-label="Remove filter" onClick={() => set(filters.filter((f) => f.id !== filter.id))}><X size={14} /></button>
          </div>
        );
      })}
      <button className="menu-item text-ink-muted" onClick={() => {
        const prop = def.properties[0];
        set([...filters, { id: uid(), prop: prop.id, op: opsFor(prop.type)[0].op, value: '' }]);
      }}><Plus size={15} />Add a filter</button>
    </Popover>
  );
}

function SortMenu({ anchor, def, view, onChange, onClose }: { anchor: Anchor; def: DatabaseDef; view: View; onChange: (changes: Partial<View>) => void; onClose: () => void }) {
  const sorts = view.sorts ?? [];
  const set = (next: typeof sorts) => onChange({ sorts: next });
  const unused = def.properties.filter((p) => !sorts.some((s) => s.prop === p.id));
  return (
    <Popover anchor={anchor} align="end" onClose={onClose} className="w-[340px] p-2">
      {sorts.length === 0 && <div className="px-1 pb-2 text-[14px] text-ink-faint">No sorts applied to this view.</div>}
      {sorts.map((sort, i) => (
        <div key={sort.prop} className="mb-1.5 flex items-center gap-1.5">
          <select className="field h-7 flex-1 px-1.5" value={sort.prop} onChange={(e) => set(sorts.map((s, j) => (j === i ? { ...s, prop: e.target.value } : s)))}>
            {def.properties.filter((p) => p.id === sort.prop || !sorts.some((s) => s.prop === p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select className="field h-7 w-[120px] px-1.5" value={sort.dir} onChange={(e) => set(sorts.map((s, j) => (j === i ? { ...s, dir: e.target.value as 'asc' | 'desc' } : s)))}>
            <option value="asc">Ascending</option><option value="desc">Descending</option>
          </select>
          <button className="icon-btn" aria-label="Remove sort" onClick={() => set(sorts.filter((_, j) => j !== i))}><X size={14} /></button>
        </div>
      ))}
      {unused.length > 0 && <button className="menu-item text-ink-muted" onClick={() => set([...sorts, { prop: unused[0].id, dir: 'asc' }])}><Plus size={15} />Add a sort</button>}
    </Popover>
  );
}

