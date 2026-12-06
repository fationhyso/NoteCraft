import { addDays, addMonths, differenceInCalendarDays, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn, localDateString } from '../../lib/utils';
import type { DateValue } from '../../types';

export interface CalendarItem {
  id: number;
  day: string;
  node: ReactNode;
}

/** Moves a date value so it starts on `day`, keeping its time and its length. */
export function moveDate(value: DateValue, day: string): DateValue {
  const time = value.start.length > 10 ? value.start.slice(10) : '';
  const shift = differenceInCalendarDays(parseISO(day), parseISO(value.start.slice(0, 10)));
  const moved: DateValue = { start: day + time };
  if (value.end) moved.end = localDateString(addDays(parseISO(value.end.slice(0, 10)), shift)) + (value.end.length > 10 ? value.end.slice(10) : '');
  return moved;
}

/** A month grid starting on Sunday, with draggable items and a "+" on each day. */
export default function MonthCalendar({ items, onMove, onAdd, toolbar }: {
  items: CalendarItem[];
  onMove?: (id: number, day: string) => void;
  onAdd?: (day: string) => void;
  toolbar?: ReactNode;
}) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const first = startOfWeek(startOfMonth(month));
  const last = endOfWeek(endOfMonth(month));
  const days: Date[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);
  const today = localDateString();
  const byDay = new Map<string, CalendarItem[]>();
  for (const item of items) byDay.set(item.day, [...(byDay.get(item.day) ?? []), item]);

  return (
    <div>
      <div className="flex h-10 items-center gap-2">
        <h3 className="text-[14px] font-semibold text-ink-strong">{format(month, 'MMMM yyyy')}</h3>
        <div className="ml-auto flex items-center gap-1">
          {toolbar}
          <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={16} /></button>
          <button className="btn btn-ghost h-7 px-2" onClick={() => setMonth(startOfMonth(new Date()))}>Today</button>
          <button className="icon-btn" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={16} /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-[12px] text-ink-faint">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name) => <div key={name} className="pb-1">{name}</div>)}
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-md border-l border-t border-line">
        {days.map((date) => {
          const key = localDateString(date);
          const weekend = date.getDay() === 0 || date.getDay() === 6;
          const outside = !isSameMonth(date, month);
          return (
            <div
              key={key}
              className={cn('group/day relative min-h-[118px] border-b border-r border-line p-1', (weekend || outside) && 'bg-[rgb(var(--hover)/.025)]', over === key && 'bg-accent/10')}
              onDragOver={(e) => { if (dragging !== null) { e.preventDefault(); setOver(key); } }}
              onDragLeave={() => setOver((o) => (o === key ? null : o))}
              onDrop={() => { if (dragging !== null) onMove?.(dragging, key); setDragging(null); setOver(null); }}
            >
              <div className="flex h-6 items-center justify-between px-0.5">
                {onAdd ? <button className="icon-btn-sm opacity-0 group-hover/day:opacity-100" aria-label={`Add on ${key}`} onClick={() => onAdd(key)}><Plus size={14} /></button> : <span />}
                <span className={cn('flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[13px]',
                  key === today ? 'bg-[#eb5757] font-semibold text-white' : outside ? 'text-ink-faint' : 'text-ink-muted')}>
                  {date.getDate() === 1 ? format(date, 'MMM d') : date.getDate()}
                </span>
              </div>
              <div className="mt-0.5 flex flex-col gap-1">
                {(byDay.get(key) ?? []).map((item) => (
                  <div key={item.id} draggable={!!onMove} onDragStart={() => setDragging(item.id)} onDragEnd={() => setDragging(null)} className={cn(dragging === item.id && 'opacity-50')}>
                    {item.node}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
