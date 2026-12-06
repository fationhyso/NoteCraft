import { Plus } from 'lucide-react';
import { pageTitle } from '../../context/PagesContext';
import { valueOf } from '../../lib/database';
import { dotColors, safeImage } from '../../lib/utils';
import type { PageSummary, Property } from '../../types';
import PageIcon from '../PageIcon';
import type { ViewProps } from './DatabaseView';
import { ValueView } from './PropertyValue';

const filled = (row: PageSummary, prop: Property) => {
  const value = valueOf(row, prop);
  return value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && !value.length);
};

/** Cards (gallery) or compact rows (list). A Select hidden from the view still colours the dot. */
export default function GalleryView({ def, view, rows, onOpen, onAdd }: ViewProps) {
  const shown = def.properties.filter((p) => p.type !== 'title' && !view.hidden?.includes(p.id));
  const colorProp = def.properties.find((p) => p.type === 'select' || p.type === 'status');
  const dot = (row: PageSummary) => {
    const color = colorProp?.options?.find((o) => o.id === valueOf(row, colorProp))?.color;
    return color ? <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: dotColors[color] }} /> : null;
  };

  if (view.type === 'list') {
    return (
      <div className="flex flex-col">
        {rows.map((row) => (
          <button key={row.id} onClick={() => onOpen(row)} className="flex min-h-[34px] items-center gap-2 rounded-md px-1.5 text-left hover:bg-hover">
            {row.icon ? <PageIcon page={row} size={18} /> : dot(row) ?? <PageIcon page={row} size={18} />}
            <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{pageTitle(row)}</span>
            <span className="flex min-w-0 shrink items-center gap-3 text-[13px]">
              {shown.filter((p) => filled(row, p)).slice(0, 3).map((prop) => <ValueView key={prop.id} row={row} prop={prop} compact />)}
            </span>
          </button>
        ))}
        <button className="flex h-8 items-center gap-1.5 rounded-md px-1.5 text-[14px] text-ink-faint hover:bg-hover" onClick={() => void onAdd({}, true)}><Plus size={15} />New</button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3 py-2">
      {rows.map((row) => (
        <button key={row.id} onClick={() => onOpen(row)} className="flex flex-col gap-1.5 overflow-hidden rounded-lg bg-paper p-3.5 text-left shadow-card transition hover:bg-[rgb(var(--hover)/.03)] dark:bg-float">
          {safeImage(row.cover) && <img src={safeImage(row.cover)!} alt="" loading="lazy" className="-mx-3.5 -mt-3.5 mb-1 h-[130px] w-[calc(100%+1.75rem)] max-w-none object-cover" />}
          <span className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            {row.icon ? <PageIcon page={row} size={18} /> : dot(row)}
            <span className="min-w-0 truncate">{pageTitle(row)}</span>
          </span>
          {shown.filter((p) => filled(row, p)).map((prop) => (
            <span key={prop.id} className="flex min-w-0 text-[13px] leading-5 text-ink-muted">{prop.type === 'text' ? <span className="line-clamp-3">{String(valueOf(row, prop))}</span> : <ValueView row={row} prop={prop} compact />}</span>
          ))}
        </button>
      ))}
      <button onClick={() => void onAdd({}, true)} className="flex min-h-[90px] items-center justify-center gap-1.5 rounded-lg border border-dashed border-line text-[14px] text-ink-faint hover:bg-hover">
        <Plus size={15} />New
      </button>
    </div>
  );
}
