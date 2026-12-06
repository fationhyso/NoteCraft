import { Plus } from 'lucide-react';
import { useState } from 'react';
import { pageTitle, usePages } from '../../context/PagesContext';
import { valueOf } from '../../lib/database';
import { cn, dotColors } from '../../lib/utils';
import type { PageSummary } from '../../types';
import PageIcon from '../PageIcon';
import type { ViewProps } from './DatabaseView';
import { OptionChip, ValueView } from './PropertyValue';

/** Cards in columns, one per option of a Select or Status property. Drag a card to move it. */
export default function BoardView({ def, view, rows, onOpen, onAdd }: ViewProps) {
  const { update } = usePages();
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const group = def.properties.find((p) => p.id === view.groupBy && (p.type === 'select' || p.type === 'status'));

  if (!group) {
    return <div className="py-8 text-center text-[14px] text-ink-faint">Choose a Select or Status property to group this board by: click the view's tab, then “Group by”.</div>;
  }

  const shown = def.properties.filter((p) => p.type !== 'title' && p.id !== group.id && !view.hidden?.includes(p.id));
  const columns = [{ id: '', name: `No ${group.name}`, color: 'default' as const }, ...(group.options ?? [])];
  const inColumn = (id: string) => rows.filter((row) => (valueOf(row, group) ?? '') === id || (!id && !group.options?.some((o) => o.id === valueOf(row, group))));

  const drop = (columnId: string) => {
    const row = rows.find((r) => r.id === dragging);
    if (row && (valueOf(row, group) ?? '') !== columnId) void update(row.id, { props: { ...row.props, [group.id]: columnId || null } });
    setDragging(null);
    setOver(null);
  };

  return (
    <div className="flex gap-3 overflow-x-auto pb-3 pt-1 scroll-thin">
      {columns.map((column) => {
        const items = inColumn(column.id);
        if (!column.id && !items.length) return null;
        return (
          <div
            key={column.id || 'none'}
            className={cn('flex w-[260px] shrink-0 flex-col rounded-lg p-1.5 transition-colors', over === column.id && 'ring-2 ring-accent/40')}
            style={{ background: column.id ? `${dotColors[column.color]}12` : 'rgb(var(--hover) / .03)' }}
            onDragOver={(e) => { e.preventDefault(); setOver(column.id); }}
            onDragLeave={() => setOver(null)}
            onDrop={() => drop(column.id)}
          >
            <div className="flex h-8 items-center gap-2 px-1">
              {column.id ? <OptionChip option={column} /> : <span className="chip text-ink-muted">{column.name}</span>}
              <span className="text-[13px] text-ink-faint">{items.length}</span>
            </div>
            <div className="flex flex-col gap-1.5">
              {items.map((row) => <Card key={row.id} row={row} shown={shown} def={def} onOpen={onOpen} dragging={dragging === row.id} onDragStart={() => setDragging(row.id)} />)}
            </div>
            <button className="mt-1 flex h-8 items-center gap-1.5 rounded-md px-1.5 text-[14px] text-ink-faint hover:bg-hover" onClick={() => void onAdd(column.id ? { [group.id]: column.id } : {}, true)}>
              <Plus size={15} />New
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Card({ row, shown, onOpen, dragging, onDragStart }: { row: PageSummary; shown: ViewProps['def']['properties']; def: ViewProps['def']; onOpen: (row: PageSummary) => void; dragging: boolean; onDragStart: () => void }) {
  const values = shown.filter((p) => { const v = valueOf(row, p); return v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length); });
  return (
    <button
      draggable
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart(); }}
      onClick={() => onOpen(row)}
      className={cn('flex w-full flex-col gap-1.5 rounded-md bg-paper px-2.5 py-2 text-left shadow-card transition hover:bg-[rgb(var(--hover)/.03)] dark:bg-float', dragging && 'opacity-50')}
    >
      <span className="flex items-center gap-1.5 text-[14px] font-medium text-ink">
        {row.icon && <PageIcon page={row} size={16} />}<span className="min-w-0 break-words">{pageTitle(row)}</span>
      </span>
      {values.map((prop) => <span key={prop.id} className="flex min-w-0 text-[12px]"><ValueView row={row} prop={prop} compact /></span>)}
    </button>
  );
}

