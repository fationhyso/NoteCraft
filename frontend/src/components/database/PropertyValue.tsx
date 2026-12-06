import { format, parseISO } from 'date-fns';
import { Check, ExternalLink, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePages } from '../../context/PagesContext';
import { dateOf, optionById, valueOf } from '../../lib/database';
import { cn, colorClasses, randomColor, shortDate, uid } from '../../lib/utils';
import type { DateValue, PageSummary, Property, PropValue, SelectOption } from '../../types';
import { Popover, type Anchor } from '../ui';

export function OptionChip({ option, onRemove }: { option?: SelectOption; onRemove?: () => void }) {
  if (!option) return null;
  return (
    <span className={cn('chip gap-1', colorClasses[option.color])}>
      <span className="truncate">{option.name}</span>
      {onRemove && <button className="opacity-60 hover:opacity-100" onClick={(e) => { e.stopPropagation(); onRemove(); }} aria-label={`Remove ${option.name}`}><X size={12} /></button>}
    </span>
  );
}

export function formatDate(value: PropValue) {
  const date = dateOf(value);
  if (!date) return '';
  const one = (text: string) => {
    const parsed = parseISO(text);
    return text.length > 10 ? format(parsed, 'MMM d, yyyy h:mm a') : format(parsed, 'MMMM d, yyyy');
  };
  return date.end ? `${one(date.start)} → ${one(date.end)}` : one(date.start);
}

/** Read-only rendering of a value, for cards, calendar chips and the like. */
export function ValueView({ row, prop, compact = false }: { row: PageSummary; prop: Property; compact?: boolean }) {
  const value = valueOf(row, prop);
  switch (prop.type) {
    case 'select': case 'status': return <OptionChip option={optionById(prop, value)} />;
    case 'multi_select': return <span className="flex flex-wrap gap-1">{(Array.isArray(value) ? value : []).map((id) => <OptionChip key={id} option={optionById(prop, id)} />)}</span>;
    case 'checkbox': return <Checkbox checked={!!value} />;
    case 'date': return <span className={cn('text-ink-muted', compact && 'text-[12px]')}>{formatDate(value)}</span>;
    case 'created_time': case 'edited_time': return <span className="text-ink-muted">{value ? shortDate(String(value)) : ''}</span>;
    case 'url': return value ? <a href={String(value)} target="_blank" rel="noopener noreferrer" className="truncate underline decoration-ink-faint underline-offset-2" onClick={(e) => e.stopPropagation()}>{String(value)}</a> : null;
    default: return value === null || value === undefined || value === '' ? null : <span className="truncate">{String(value)}</span>;
  }
}

export function Checkbox({ checked, onToggle }: { checked: boolean; onToggle?: () => void }) {
  return (
    <button
      type="button"
      disabled={!onToggle}
      aria-pressed={checked}
      aria-label={checked ? 'Checked' : 'Not checked'}
      onClick={(e) => { e.stopPropagation(); onToggle?.(); }}
      className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] transition-colors disabled:cursor-default',
        checked ? 'border-accent bg-accent text-white' : 'border-ink-muted/60 hover:bg-hover')}
    >{checked && <Check size={12} strokeWidth={3} />}</button>
  );
}

/**
 * An editable value. Text-like values edit in place; selects and dates open a
 * small popover, the way a cell in a table does.
 */
export function ValueEditor({ db, row, prop, className, placeholder = 'Empty' }: { db: PageSummary; row: PageSummary; prop: Property; className?: string; placeholder?: string }) {
  const { update } = usePages();
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const value = valueOf(row, prop);
  const set = (next: PropValue) => update(row.id, { props: { ...row.props, [prop.id]: next } });
  const box = cn('flex min-h-[32px] w-full min-w-0 items-center px-2 text-left text-[14px]', className);

  switch (prop.type) {
    case 'title':
      return <TextInput className={box} value={row.title} placeholder="Untitled" onCommit={(title) => update(row.id, { title })} bold />;
    case 'text': case 'number': case 'url':
      return (
        <div className={cn(box, 'group/url relative')}>
          <TextInput className="w-full" value={value === null || value === undefined ? '' : String(value)} placeholder={placeholder} numeric={prop.type === 'number'}
            onCommit={(text) => set(prop.type === 'number' ? (text.trim() === '' || Number.isNaN(Number(text)) ? null : Number(text)) : text)} />
          {prop.type === 'url' && value ? (
            <a href={String(value)} target="_blank" rel="noopener noreferrer" className="icon-btn-sm absolute right-1 bg-paper opacity-0 shadow-card group-hover/url:opacity-100" aria-label="Open link"><ExternalLink size={12} /></a>
          ) : null}
        </div>
      );
    case 'checkbox':
      return <div className={box}><Checkbox checked={!!value} onToggle={() => set(!value)} /></div>;
    case 'created_time': case 'edited_time':
      return <div className={cn(box, 'text-ink-muted')}>{shortDate(String(value))}</div>;
    case 'select': case 'status': case 'multi_select':
      return (
        <>
          <button className={cn(box, 'flex-wrap gap-1 py-1 hover:bg-hover')} onClick={(e) => setAnchor(e.currentTarget.getBoundingClientRect())}>
            {prop.type === 'multi_select'
              ? (Array.isArray(value) && value.length ? value.map((id) => <OptionChip key={id} option={optionById(prop, id)} />) : <span className="text-ink-faint">{placeholder}</span>)
              : (optionById(prop, value) ? <OptionChip option={optionById(prop, value)} /> : <span className="text-ink-faint">{placeholder}</span>)}
          </button>
          {anchor && <SelectPopover anchor={anchor} db={db} row={row} prop={prop} onClose={() => setAnchor(null)} />}
        </>
      );
    case 'date':
      return (
        <>
          <button className={cn(box, 'hover:bg-hover')} onClick={(e) => setAnchor(e.currentTarget.getBoundingClientRect())}>
            {dateOf(value) ? <span className="truncate">{formatDate(value)}</span> : <span className="text-ink-faint">{placeholder}</span>}
          </button>
          {anchor && <DatePopover anchor={anchor} value={dateOf(value)} onChange={set} onClose={() => setAnchor(null)} />}
        </>
      );
  }
}

/** A borderless input that saves on blur or Enter. */
export function TextInput({ value, onCommit, placeholder, className, bold, numeric, autoFocus }: {
  value: string; onCommit: (value: string) => void; placeholder?: string; className?: string; bold?: boolean; numeric?: boolean; autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  useEffect(() => { if (!editing.current) setDraft(value); }, [value]);
  return (
    <input
      value={draft}
      autoFocus={autoFocus}
      inputMode={numeric ? 'decimal' : undefined}
      placeholder={placeholder}
      onFocus={() => { editing.current = true; }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { editing.current = false; if (draft !== value) onCommit(draft); }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(value); editing.current = false; (e.target as HTMLInputElement).blur(); } }}
      className={cn('min-w-0 bg-transparent outline-none placeholder:text-ink-faint', bold && 'font-medium', numeric && 'tabular-nums', className)}
    />
  );
}

function SelectPopover({ anchor, db, row, prop, onClose }: { anchor: Anchor; db: PageSummary; row: PageSummary; prop: Property; onClose: () => void }) {
  const { update } = usePages();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const multi = prop.type === 'multi_select';
  const current = valueOf(row, prop);
  const selected: string[] = multi ? (Array.isArray(current) ? current : []) : current ? [String(current)] : [];
  const options = (prop.options ?? []).filter((o) => o.name.toLowerCase().includes(query.trim().toLowerCase()));
  const exact = (prop.options ?? []).some((o) => o.name.toLowerCase() === query.trim().toLowerCase());
  const canCreate = query.trim() && !exact;

  const choose = (id: string) => {
    const next = multi ? (selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]) : selected[0] === id ? null : id;
    void update(row.id, { props: { ...row.props, [prop.id]: next } });
    setQuery('');
    if (!multi) onClose();
  };
  const createOption = async () => {
    const option: SelectOption = { id: uid(), name: query.trim(), color: randomColor() };
    const def = db.database!;
    const properties = def.properties.map((p) => (p.id === prop.id ? { ...p, options: [...(p.options ?? []), option] } : p));
    await update(db.id, { database: { ...def, properties } });
    choose(option.id);
  };
  const removeOption = (id: string) => {
    const def = db.database!;
    void update(db.id, { database: { ...def, properties: def.properties.map((p) => (p.id === prop.id ? { ...p, options: (p.options ?? []).filter((o) => o.id !== id) } : p)) } });
  };

  const items: { key: string; node: ReactNode; run: () => void }[] = options.map((option) => ({
    key: option.id, run: () => choose(option.id),
    node: <><OptionChip option={option} />{selected.includes(option.id) && <Check size={14} className="ml-auto" />}</>,
  }));
  if (canCreate) items.push({ key: 'create', run: () => void createOption(), node: <><span className="text-ink-muted">Create</span><OptionChip option={{ id: 'new', name: query.trim(), color: 'gray' }} /></> });

  return (
    <Popover anchor={anchor} onClose={onClose} className="w-[280px] p-0">
      <div className="flex flex-wrap items-center gap-1 border-b border-line bg-[rgb(var(--hover)/.03)] px-2 py-1.5">
        {selected.map((id) => <OptionChip key={id} option={optionById(prop, id)} onRemove={() => choose(id)} />)}
        <input
          autoFocus
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            if (e.key === 'Enter') { e.preventDefault(); items[active]?.run(); }
            if (e.key === 'Backspace' && !query && selected.length) choose(selected[selected.length - 1]);
          }}
          placeholder={selected.length ? '' : 'Search for an option…'}
          className="h-6 min-w-[80px] flex-1 bg-transparent text-[14px] outline-none"
        />
      </div>
      <div className="max-h-[260px] overflow-y-auto p-1 scroll-thin">
        <div className="menu-label">Select an option or create one</div>
        {items.map((item, i) => (
          <div key={item.key} className={cn('menu-item group/opt cursor-pointer', i === active && 'is-active')} onMouseEnter={() => setActive(i)} onClick={item.run}>
            {item.node}
            {item.key !== 'create' && (
              <button className="icon-btn-sm ml-1 opacity-0 group-hover/opt:opacity-100" aria-label="Delete option" onClick={(e) => { e.stopPropagation(); removeOption(item.key); }}><Trash2 size={12} /></button>
            )}
          </div>
        ))}
        {!items.length && <div className="px-2 py-1 text-ink-faint">Type to create an option</div>}
      </div>
    </Popover>
  );
}

export function DatePopover({ anchor, value, onChange, onClose }: { anchor: Anchor; value: DateValue | null; onChange: (value: DateValue | null) => void; onClose: () => void }) {
  const [hasTime, setHasTime] = useState(!!value && value.start.length > 10);
  const [hasEnd, setHasEnd] = useState(!!value?.end);
  const [start, setStart] = useState(value?.start ?? '');
  const [end, setEnd] = useState(value?.end ?? '');
  const toTime = (text: string, time: boolean) => (!text ? '' : time ? (text.length > 10 ? text.slice(0, 16) : `${text}T09:00`) : text.slice(0, 10));
  const save = (next: { start: string; end: string; time: boolean; range: boolean }) => {
    if (!next.start) { onChange(null); return; }
    onChange({ start: toTime(next.start, next.time), ...(next.range && next.end ? { end: toTime(next.end, next.time) } : {}) });
  };
  const inputType = hasTime ? 'datetime-local' : 'date';
  return (
    <Popover anchor={anchor} onClose={onClose} className="w-[260px] p-2">
      <label className="label">{hasEnd ? 'Start' : 'Date'}</label>
      <input type={inputType} className="field" value={toTime(start, hasTime)} autoFocus
        onChange={(e) => { setStart(e.target.value); save({ start: e.target.value, end, time: hasTime, range: hasEnd }); }} />
      {hasEnd && <>
        <label className="label mt-2">End</label>
        <input type={inputType} className="field" value={toTime(end, hasTime)}
          onChange={(e) => { setEnd(e.target.value); save({ start, end: e.target.value, time: hasTime, range: hasEnd }); }} />
      </>}
      <div className="menu-sep" />
      <label className="menu-item cursor-pointer justify-between">End date
        <input type="checkbox" checked={hasEnd} onChange={(e) => { setHasEnd(e.target.checked); const nextEnd = e.target.checked ? end || start : ''; setEnd(nextEnd); save({ start, end: nextEnd, time: hasTime, range: e.target.checked }); }} />
      </label>
      <label className="menu-item cursor-pointer justify-between">Include time
        <input type="checkbox" checked={hasTime} onChange={(e) => { setHasTime(e.target.checked); save({ start, end, time: e.target.checked, range: hasEnd }); }} />
      </label>
      <button className="menu-item" onClick={() => { setStart(''); setEnd(''); onChange(null); onClose(); }}><Trash2 size={15} />Clear</button>
    </Popover>
  );
}
