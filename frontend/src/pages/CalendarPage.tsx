import { format, parseISO } from 'date-fns';
import { CalendarDays } from 'lucide-react';
import { useMemo, useState } from 'react';
import MonthCalendar, { moveDate } from '../components/database/MonthCalendar';
import PageIcon from '../components/PageIcon';
import TopBar from '../components/TopBar';
import { pageTitle, usePages } from '../context/PagesContext';
import { dateOf } from '../lib/database';
import { cn, dotColors } from '../lib/utils';
import type { Color } from '../types';

const palette: Color[] = ['red', 'blue', 'green', 'purple', 'orange', 'pink', 'brown', 'yellow'];

/** Every dated row from every database, on one calendar. */
export default function CalendarPage() {
  const { pages, alive, setPeek, update, newMeeting, meetingsDb } = usePages();
  const [hidden, setHidden] = useState<Set<number>>(new Set());

  const sources = useMemo(() => Object.values(pages)
    .filter((db) => db.kind === 'database' && alive(db) && db.database?.properties.some((p) => p.type === 'date'))
    .sort((a, b) => a.id - b.id), [pages, alive]);

  const items = useMemo(() => sources.flatMap((db, i) => {
    if (hidden.has(db.id)) return [];
    const prop = db.database!.properties.find((p) => p.type === 'date')!;
    const color = dotColors[palette[i % palette.length]];
    return Object.values(pages).filter((row) => row.parent_id === db.id && !row.trashed_at).flatMap((row) => {
      const date = dateOf(row.props[prop.id]);
      if (!date) return [];
      return [{
        id: row.id,
        day: date.start.slice(0, 10),
        node: (
          <button onClick={() => setPeek(row.id)} className="flex w-full items-center gap-1.5 rounded-[4px] px-1.5 py-1 text-left text-[12px] font-medium hover:brightness-95" style={{ background: `${color}1f` }}>
            <span className="h-full w-[3px] self-stretch rounded-full" style={{ background: color }} />
            <span className="min-w-0 flex-1 truncate">{pageTitle(row)}</span>
            {date.start.length > 10 && <span className="shrink-0 text-[11px] font-normal text-ink-faint">{format(parseISO(date.start), 'HH:mm')}</span>}
          </button>
        ),
      }];
    });
  }), [sources, pages, hidden, setPeek]);

  const owner = (rowId: number) => {
    const row = pages[rowId];
    const db = row?.parent_id ? pages[row.parent_id] : undefined;
    return { row, prop: db?.database?.properties.find((p) => p.type === 'date') };
  };

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Calendar" icon={<CalendarDays size={16} />} />
      <div className="flex-1 overflow-y-auto scroll-thin">
        <div className="mx-auto max-w-[1200px] px-6 pb-16 pt-6 sm:px-10">
          <MonthCalendar
            items={items}
            onMove={(id, day) => {
              const { row, prop } = owner(id);
              const date = row && prop && dateOf(row.props[prop.id]);
              if (row && prop && date) void update(row.id, { props: { ...row.props, [prop.id]: moveDate(date, day) } });
            }}
            onAdd={async (day) => {
              const page = await newMeeting();
              const prop = (meetingsDb ?? pages[page.parent_id!])?.database?.properties.find((p) => p.type === 'date');
              if (prop) await update(page.id, { props: { ...page.props, [prop.id]: { start: `${day}T09:00` } } });
              setPeek(page.id);
            }}
            toolbar={
              <div className="mr-2 flex flex-wrap items-center gap-1">
                {sources.map((db, i) => (
                  <button key={db.id} onClick={() => setHidden((h) => { const n = new Set(h); if (n.has(db.id)) n.delete(db.id); else n.add(db.id); return n; })}
                    className={cn('flex h-7 items-center gap-1.5 rounded-full border border-line px-2 text-[12px]', hidden.has(db.id) ? 'text-ink-faint line-through' : 'text-ink-muted')}>
                    <span className="h-2 w-2 rounded-full" style={{ background: dotColors[palette[i % palette.length]] }} />
                    <PageIcon page={db} size={14} />{pageTitle(db)}
                  </button>
                ))}
              </div>
            }
          />
          <p className="mt-3 text-[12px] text-ink-faint">Shows every row with a date from all your databases. Click “+” on a day to add a meeting note.</p>
        </div>
      </div>
    </div>
  );
}
