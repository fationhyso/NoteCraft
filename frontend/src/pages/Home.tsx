import { CalendarDays, Clock, FileText, NotebookPen, Plus, Sheet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import TopBar from '../components/TopBar';
import { CoverFill } from '../components/PageView';
import PageIcon from '../components/PageIcon';
import { eventDay, useUpcoming } from '../components/Sidebar';
import { useAuth } from '../context/AuthContext';
import { pageTitle, usePages } from '../context/PagesContext';
import { ago, greeting } from '../lib/utils';

export default function Home() {
  const { user } = useAuth();
  const { pages, recents, alive, create, createDatabase, newMeeting, setPeek } = usePages();
  const navigate = useNavigate();
  const upcoming = useUpcoming(6);
  const seen = new Set<number>();
  const isRow = (id: number) => { const parent = pages[id]?.parent_id; return !!parent && pages[parent]?.kind === 'database'; };
  const recent = [...recents.map((id) => pages[id]), ...Object.values(pages).filter((p) => !isRow(p.id)).sort((a, b) => b.updated_at.localeCompare(a.updated_at))]
    .filter((p) => p && alive(p) && !seen.has(p.id) && seen.add(p.id))
    .slice(0, 8);

  const quick = [
    { label: 'New page', icon: FileText, run: async () => navigate(`/p/${(await create()).id}`) },
    { label: 'New database', icon: Sheet, run: async () => navigate(`/p/${(await createDatabase(null, 'table')).id}`) },
    { label: 'New meeting note', icon: NotebookPen, run: async () => navigate(`/p/${(await newMeeting()).id}`) },
    { label: 'Calendar', icon: CalendarDays, run: async () => navigate('/calendar') },
  ];

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Home" />
      <div className="flex-1 overflow-y-auto scroll-thin">
        <div className="mx-auto max-w-[900px] px-6 pb-20 pt-10 sm:px-12">
          <h1 className="mb-10 text-center text-[30px] font-bold text-ink-strong">{greeting()}{user?.name ? `, ${user.name.split(' ')[0]}` : ''}</h1>

          <section className="mb-10">
            <h2 className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-ink-faint"><Clock size={13} />Recently visited</h2>
            <div className="flex gap-3 overflow-x-auto pb-2 scroll-thin">
              {recent.map((page) => (
                <button key={page.id} onClick={() => navigate(`/p/${page.id}`)} className="flex h-[148px] w-[144px] shrink-0 flex-col overflow-hidden rounded-xl bg-paper text-left shadow-card transition hover:shadow-menu dark:bg-float">
                  <div className="h-11 shrink-0 overflow-hidden bg-[rgb(var(--hover)/.05)]">{page.cover && <CoverFill cover={page.cover} />}</div>
                  <div className="-mt-3 px-3"><span className="flex h-7 w-7 items-center justify-center rounded bg-paper dark:bg-float"><PageIcon page={page} size={24} /></span></div>
                  <div className="flex min-h-0 flex-1 flex-col justify-between px-3 pb-2.5 pt-1.5">
                    <span className="line-clamp-2 text-[14px] font-semibold leading-tight text-ink">{pageTitle(page)}</span>
                    <span className="text-[12px] text-ink-faint">{ago(page.updated_at)}</span>
                  </div>
                </button>
              ))}
              <button onClick={() => void quick[0].run()} className="flex h-[148px] w-[144px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-[14px] text-ink-faint hover:bg-hover">
                <Plus size={18} />New page
              </button>
            </div>
          </section>

          <div className="grid gap-6 md:grid-cols-2">
            <section>
              <h2 className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-ink-faint"><CalendarDays size={13} />Upcoming events</h2>
              <div className="rounded-xl p-1 shadow-card">
                {upcoming.length ? upcoming.map(({ row, db, start }) => (
                  <button key={row.id} onClick={() => setPeek(row.id)} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-hover">
                    <span className="h-8 w-[3px] shrink-0 rounded-full bg-[#eb5757]" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-ink">{pageTitle(row)}</span>
                      <span className="block truncate text-[12px] text-ink-faint">{eventDay(start)} · {pageTitle(db)}</span>
                    </span>
                  </button>
                )) : <p className="px-3 py-6 text-center text-[13px] text-ink-faint">Nothing coming up. Rows with a date in any database show here.</p>}
              </div>
            </section>
            <section>
              <h2 className="mb-2 text-[12px] font-medium text-ink-faint">Quick start</h2>
              <div className="grid grid-cols-2 gap-2">
                {quick.map(({ label, icon: Icon, run }) => (
                  <button key={label} onClick={() => void run()} className="flex h-[68px] flex-col justify-between rounded-xl p-3 text-left text-[14px] font-medium text-ink shadow-card hover:bg-hover">
                    <Icon size={18} className="text-ink-muted" />{label}
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
