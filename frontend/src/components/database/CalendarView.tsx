import { parseISO, format } from 'date-fns';
import { pageTitle, usePages } from '../../context/PagesContext';
import { dateOf, valueOf } from '../../lib/database';
import { dotColors } from '../../lib/utils';
import PageIcon from '../PageIcon';
import type { ViewProps } from './DatabaseView';
import MonthCalendar, { moveDate } from './MonthCalendar';

export default function CalendarView({ def, view, rows, onOpen, onAdd }: ViewProps) {
  const { update } = usePages();
  const dateProp = def.properties.find((p) => p.id === view.dateProp && p.type === 'date') ?? def.properties.find((p) => p.type === 'date');
  if (!dateProp) return <div className="py-8 text-center text-[14px] text-ink-faint">Add a Date property to show rows on a calendar.</div>;
  const colorProp = def.properties.find((p) => (p.type === 'select' || p.type === 'status') && !view.hidden?.includes(p.id));

  const items = rows.flatMap((row) => {
    const date = dateOf(valueOf(row, dateProp));
    if (!date) return [];
    const color = colorProp ? colorProp.options?.find((o) => o.id === valueOf(row, colorProp))?.color : undefined;
    return [{
      id: row.id,
      day: date.start.slice(0, 10),
      node: (
        <button onClick={() => onOpen(row)} className="flex w-full items-center gap-1.5 rounded-[4px] bg-paper px-1.5 py-1 text-left text-[12px] font-medium shadow-card hover:bg-[rgb(var(--hover)/.03)] dark:bg-float">
          {color ? <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dotColors[color] }} /> : row.icon ? <PageIcon page={row} size={14} /> : null}
          <span className="min-w-0 flex-1 truncate">{pageTitle(row)}</span>
          {date.start.length > 10 && <span className="shrink-0 text-[11px] font-normal text-ink-faint">{format(parseISO(date.start), 'HH:mm')}</span>}
        </button>
      ),
    }];
  });

  return (
    <MonthCalendar
      items={items}
      onAdd={(day) => void onAdd({ [dateProp.id]: { start: day } }, true)}
      onMove={(id, day) => {
        const row = rows.find((r) => r.id === id);
        const date = row && dateOf(valueOf(row, dateProp));
        if (row && date) void update(row.id, { props: { ...row.props, [dateProp.id]: moveDate(date, day) } });
      }}
    />
  );
}
