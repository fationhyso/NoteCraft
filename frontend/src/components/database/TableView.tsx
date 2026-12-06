import { Copy, GripVertical, Maximize2, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { usePages } from '../../context/PagesContext';
import { uid } from '../../lib/utils';
import type { PageSummary, Property } from '../../types';
import { MenuItem, Popover, type Anchor } from '../ui';
import type { ViewProps } from './DatabaseView';
import PropertyMenu, { PropertyIcon } from './PropertyMenu';
import { ValueEditor } from './PropertyValue';

const defaultWidth = (prop: Property) => (prop.type === 'title' ? 260 : prop.type === 'checkbox' ? 90 : prop.type === 'date' ? 200 : 170);

export default function TableView({ db, def, view, rows, onOpen, onAdd, onChangeDef }: ViewProps) {
  const { trash, duplicate } = usePages();
  const [propMenu, setPropMenu] = useState<{ prop: Property; anchor: Anchor } | null>(null);
  const [rowMenu, setRowMenu] = useState<{ row: PageSummary; anchor: Anchor } | null>(null);
  const [widths, setWidths] = useState<Record<string, number>>({});
  const resizing = useRef<{ id: string; x: number; width: number } | null>(null);
  const visible = [...def.properties.filter((p) => p.type === 'title'), ...def.properties.filter((p) => p.type !== 'title' && !view.hidden?.includes(p.id))];
  const widthOf = (prop: Property) => widths[prop.id] ?? view.widths?.[prop.id] ?? defaultWidth(prop);

  const startResize = (event: React.MouseEvent, prop: Property) => {
    event.preventDefault();
    event.stopPropagation();
    resizing.current = { id: prop.id, x: event.clientX, width: widthOf(prop) };
    const move = (e: MouseEvent) => {
      const r = resizing.current;
      if (r) setWidths((w) => ({ ...w, [r.id]: Math.max(70, r.width + e.clientX - r.x) }));
    };
    const up = (e: MouseEvent) => {
      const r = resizing.current;
      resizing.current = null;
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      if (r) onChangeDef({ ...def, views: def.views.map((v) => (v.id === view.id ? { ...v, widths: { ...v.widths, [r.id]: Math.max(70, r.width + e.clientX - r.x) } } : v)) });
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };

  const addProperty = (anchor: Anchor) => {
    const prop: Property = { id: uid(), name: 'Text', type: 'text' };
    onChangeDef({ ...def, properties: [...def.properties, prop] });
    setPropMenu({ prop, anchor });
  };

  return (
    <div className="-ml-7 overflow-x-auto pl-7 scroll-thin">
      <table className="db-table w-max min-w-full table-fixed text-[14px]">
        <colgroup>
          {visible.map((prop) => <col key={prop.id} style={{ width: widthOf(prop) }} />)}
          <col style={{ width: 40 }} />
        </colgroup>
        <thead>
          <tr>
            {visible.map((prop) => (
              <th key={prop.id} className="relative h-[33px] p-0 text-left font-normal text-ink-muted">
                <button className="flex h-full w-full items-center gap-1.5 px-2 hover:bg-hover" onClick={(e) => setPropMenu({ prop, anchor: e.currentTarget.getBoundingClientRect() })}>
                  <PropertyIcon type={prop.type} /><span className="truncate">{prop.name}</span>
                </button>
                <span className="absolute -right-[3px] top-0 z-10 h-full w-[6px] cursor-col-resize hover:bg-accent/40" onMouseDown={(e) => startResize(e, prop)} />
              </th>
            ))}
            <th className="p-0">
              <button className="flex h-[33px] w-full items-center justify-center text-ink-faint hover:bg-hover" aria-label="Add a property" onClick={(e) => addProperty(e.currentTarget.getBoundingClientRect())}><Plus size={16} /></button>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="group/row">
              {visible.map((prop, i) => (
                <td key={prop.id} className="relative h-[33px] p-0 align-top">
                  {i === 0 && (
                    <button className="icon-btn-sm absolute -left-6 top-[7px] h-5 w-5 opacity-0 group-hover/row:opacity-100" aria-label="Row options"
                      onClick={(e) => setRowMenu({ row, anchor: e.currentTarget.getBoundingClientRect() })}><GripVertical size={14} /></button>
                  )}
                  <div className="flex items-center">
                    <ValueEditor db={db} row={row} prop={prop} />
                    {prop.type === 'title' && (
                      <button className="mr-1.5 flex h-6 shrink-0 items-center gap-1 rounded border border-line bg-paper px-1.5 text-[12px] font-medium text-ink-muted opacity-0 shadow-sm hover:bg-hover group-hover/row:opacity-100"
                        onClick={() => onOpen(row)}><Maximize2 size={11} />OPEN</button>
                    )}
                  </div>
                </td>
              ))}
              <td />
            </tr>
          ))}
        </tbody>
      </table>
      <button className="flex h-[33px] w-full items-center gap-1.5 border-b border-line px-2 text-[14px] text-ink-faint hover:bg-hover" onClick={() => void onAdd()}>
        <Plus size={15} />New
      </button>
      {rows.length > 0 && <div className="px-2 pt-1.5 text-[12px] text-ink-faint">{rows.length} {rows.length === 1 ? 'row' : 'rows'}</div>}

      {propMenu && (
        <PropertyMenu
          anchor={propMenu.anchor}
          def={def}
          prop={def.properties.find((p) => p.id === propMenu.prop.id) ?? propMenu.prop}
          view={view}
          onChange={onChangeDef}
          onClose={() => setPropMenu(null)}
        />
      )}
      {rowMenu && (
        <Popover anchor={rowMenu.anchor} onClose={() => setRowMenu(null)}>
          <MenuItem icon={<Maximize2 size={16} />} onClick={() => { onOpen(rowMenu.row); setRowMenu(null); }}>Open</MenuItem>
          <MenuItem icon={<Copy size={16} />} onClick={() => { void duplicate(rowMenu.row.id); setRowMenu(null); }}>Duplicate</MenuItem>
          <MenuItem icon={<Trash2 size={16} />} danger onClick={() => { void trash(rowMenu.row.id); setRowMenu(null); }}>Delete</MenuItem>
        </Popover>
      )}
    </div>
  );
}
