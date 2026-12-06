import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from 'date-fns';
import { ArrowLeftToLine, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { pageTitle, usePages } from '../../context/PagesContext';
import { dateOf, valueOf } from '../../lib/database';
import { cn, dotColors, localDateString } from '../../lib/utils';
import PageIcon from '../PageIcon';
import type { ViewProps } from './DatabaseView';
import { moveDate } from './MonthCalendar';

const DAY = 40;
const SPAN = 28;

/** Rows as bars across a strip of days. Drag a bar to move it, or its right edge to change its end. */
export default function TimelineView({ def, view, rows, onOpen, onAdd }: ViewProps) {
  const { update } = usePages();
  const [from, setFrom] = useState(() => addDays(startOfWeek(new Date()), -7));
  const drag = useRef<{ id: number; x: number; mode: 'move' | 'end' } | null>(null);
  const [shift, setShift] = useState<{ id: number; days: number; mode: 'move' | 'end' } | null>(null);
  const dateProp = def.properties.find((p) => p.id === view.dateProp && p.type === 'date') ?? def.properties.find((p) => p.type === 'date');
  if (!dateProp) return <div className="py-8 text-center text-[14px] text-ink-faint">Add a Date property to show rows on a timeline.</div>;
  const colorProp = def.properties.find((p) => (p.type === 'select' || p.type === 'status') && !view.hidden?.includes(p.id));

  const days = Array.from({ length: SPAN }, (_, i) => addDays(from, i));
  const today = localDateString();
  const todayIndex = differenceInCalendarDays(new Date(), from);

  const begin = (event: React.MouseEvent, id: number, mode: 'move' | 'end') => {
    event.preventDefault();
    event.stopPropagation();
    drag.current = { id, x: event.clientX, mode };
    const move = (e: MouseEvent) => drag.current && setShift({ id, mode, days: Math.round((e.clientX - drag.current.x) / DAY) });
    const up = (e: MouseEvent) => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      const current = drag.current;
      drag.current = null;
      setShift(null);
      if (!current) return;
      const moved = Math.round((e.clientX - current.x) / DAY);
      const row = rows.find((r) => r.id === id);
      const date = row && dateOf(valueOf(row, dateProp));
      if (!row || !date) return;
      if (moved === 0) { if (Math.abs(e.clientX - current.x) < 4 && mode === 'move') onOpen(row); return; }
      if (mode === 'move') void update(row.id, { props: { ...row.props, [dateProp.id]: moveDate(date, localDateString(addDays(parseISO(date.start.slice(0, 10)), moved))) } });
      else {
        const end = addDays(parseISO((date.end ?? date.start).slice(0, 10)), moved);
        if (differenceInCalendarDays(end, parseISO(date.start.slice(0, 10))) >= 0) void update(row.id, { props: { ...row.props, [dateProp.id]: { ...date, end: localDateString(end) } } });
      }
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };

  return (
    <div>
      <div className="flex h-10 items-center gap-1">
        <h3 className="text-[14px] font-semibold text-ink-strong">{format(from, 'MMMM yyyy')}</h3>
        <div className="ml-auto flex items-center gap-1">
          <button className="icon-btn" aria-label="Earlier" onClick={() => setFrom(addDays(from, -7))}><ChevronLeft size={16} /></button>
          <button className="btn btn-ghost h-7 px-2" onClick={() => setFrom(addDays(startOfWeek(new Date()), -7))}>Today</button>
          <button className="icon-btn" aria-label="Later" onClick={() => setFrom(addDays(from, 7))}><ChevronRight size={16} /></button>
        </div>
      </div>
      <div className="relative overflow-x-auto rounded-md border border-line scroll-thin">
        <div style={{ width: SPAN * DAY }} className="relative">
          <div className="flex border-b border-line">
            {days.map((d) => (
              <div key={d.toISOString()} style={{ width: DAY }} className="flex h-8 shrink-0 items-center justify-center text-[12px] text-ink-faint">
                <span className={cn('flex h-5 min-w-5 items-center justify-center rounded-full px-1', localDateString(d) === today && 'bg-[#eb5757] font-semibold text-white')}>
                  {d.getDate()}
                </span>
              </div>
            ))}
          </div>
          <div className="pointer-events-none absolute bottom-0 top-8 flex">
            {days.map((d) => <div key={d.toISOString()} style={{ width: DAY }} className={cn('h-full shrink-0', (d.getDay() === 0 || d.getDay() === 6) && 'bg-[rgb(var(--hover)/.035)]')} />)}
          </div>
          {todayIndex >= 0 && todayIndex < SPAN && <div className="pointer-events-none absolute bottom-0 top-8 w-px bg-[#eb5757]" style={{ left: todayIndex * DAY + DAY / 2 }} />}
          <div className="relative py-1.5">
            {rows.map((row) => {
              const date = dateOf(valueOf(row, dateProp));
              if (!date) {
                return (
                  <div key={row.id} className="flex h-9 items-center px-2">
                    <button className="flex items-center gap-1 text-[12px] text-ink-faint hover:text-ink-muted" onClick={() => onOpen(row)}><ArrowLeftToLine size={12} />{pageTitle(row)} · no date</button>
                  </div>
                );
              }
              let start = differenceInCalendarDays(parseISO(date.start.slice(0, 10)), from);
              let length = date.end ? differenceInCalendarDays(parseISO(date.end.slice(0, 10)), parseISO(date.start.slice(0, 10))) + 1 : 1;
              if (shift?.id === row.id) { if (shift.mode === 'move') start += shift.days; else length = Math.max(1, length + shift.days); }
              const color = colorProp ? colorProp.options?.find((o) => o.id === valueOf(row, colorProp))?.color : undefined;
              const visible = start + length > 0 && start < SPAN;
              const width = (Math.min(SPAN, start + length) - Math.max(0, start)) * DAY - 4;
              const narrow = width < 96;
              return (
                <div key={row.id} className="relative h-9">
                  {visible ? (
                    <>
                    <div
                      className="group/bar absolute top-1 flex h-7 cursor-grab items-center gap-1.5 overflow-hidden rounded-md bg-paper px-2 text-[13px] font-medium shadow-card active:cursor-grabbing dark:bg-float"
                      style={{ left: Math.max(0, start) * DAY + 2, width }}
                      onMouseDown={(e) => begin(e, row.id, 'move')}
                    >
                      {color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dotColors[color] }} />}
                      {row.icon && <PageIcon page={row} size={14} />}
                      {!narrow && <span className="truncate">{pageTitle(row)}</span>}
                      <span className="absolute right-0 top-0 h-full w-2 cursor-ew-resize group-hover/bar:bg-accent/30" onMouseDown={(e) => begin(e, row.id, 'end')} />
                    </div>
                    {narrow && <span className="pointer-events-none absolute top-2.5 whitespace-nowrap text-[13px] font-medium" style={{ left: Math.max(0, start) * DAY + width + 8 }}>{pageTitle(row)}</span>}
                    </>
                  ) : (
                    <span className="absolute top-2.5 px-2 text-[12px] text-ink-faint">{start < 0 ? '← ' : ''}{pageTitle(row)}{start >= SPAN ? ' →' : ''}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <button className="mt-1 flex h-8 items-center gap-1.5 rounded-md px-2 text-[14px] text-ink-faint hover:bg-hover" onClick={() => void onAdd({ [dateProp.id]: { start: today } }, true)}>
        <Plus size={15} />New
      </button>
    </div>
  );
}
