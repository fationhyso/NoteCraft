import { Lock, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { pageTitle, usePages } from '../context/PagesContext';
import { useToast } from '../context/ToastContext';
import { cn } from '../lib/utils';
import PageIcon from './PageIcon';
import { TeamIcon } from './TeamSettings';
import { Modal } from './ui';

/** Where a page can go: under another page, or the top level of Private or of a teamspace. */
type Target = { page: number } | { team: number | null };

/** "Move to": pick a new parent page (or the top level) for a page. */
export default function MovePicker() {
  const { pages, movingId, setMovingId, update, alive, ancestors, teams } = usePages();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const moving = movingId ? pages[movingId] : undefined;

  const targets = useMemo(() => {
    if (!moving) return [];
    const inside = (id: number) => { for (let p: typeof moving | undefined = pages[id]; p; p = p.parent_id ? pages[p.parent_id] : undefined) if (p.id === moving.id) return true; return false; };
    const term = query.trim().toLowerCase();
    return Object.values(pages)
      .filter((p) => alive(p) && !inside(p.id) && !(p.parent_id && pages[p.parent_id]?.kind === 'database'))
      .filter((p) => !term || pageTitle(p).toLowerCase().includes(term))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, 40);
  }, [moving, pages, query, alive]);

  if (!moving) return null;
  const close = () => { setMovingId(null); setQuery(''); };
  const term = query.trim().toLowerCase();
  const spaces: Target[] = [{ team: null }, ...teams.map((t) => ({ team: t.id }))]
    .filter((t) => !term || (t.team === null ? 'private' : teams.find((x) => x.id === t.team)!.name.toLowerCase()).includes(term));
  const options: Target[] = [...spaces, ...targets.map((t) => ({ page: t.id }))];
  const move = async (target: Target) => {
    close();
    if ('page' in target) {
      if (target.page === moving.parent_id) return;
      const result = await update(moving.id, { parent_id: target.page });
      if (result) toast(`Moved to ${pageTitle(pages[target.page])}`);
      return;
    }
    if (moving.parent_id === null && (moving.team_id ?? null) === target.team) return;
    const result = await update(moving.id, { parent_id: null, team_id: target.team });
    if (result) toast(`Moved to ${target.team ? teams.find((t) => t.id === target.team)?.name : 'Private'}`);
  };

  return (
    <Modal onClose={close} label="Move page" className="max-w-[460px]">
      <div className="flex items-center gap-2 border-b border-line px-3">
        <Search size={16} className="text-ink-faint" />
        <input
          autoFocus
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(options.length - 1, a + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            if (e.key === 'Enter') { e.preventDefault(); void move(options[active]); }
          }}
          placeholder={`Move “${pageTitle(moving)}” to…`}
          className="h-11 flex-1 bg-transparent text-[14px] outline-none"
        />
      </div>
      <div className="max-h-[360px] overflow-y-auto p-1 scroll-thin">
        {options.map((option, i) => {
          const header = i === 0 ? 'Top level' : i === spaces.length ? 'Pages' : null;
          let row;
          if ('page' in option) {
            const target = pages[option.page];
            const path = ancestors(option.page).map(pageTitle).join(' / ');
            row = <><PageIcon page={target} size={18} /><span className="min-w-0 flex-1 truncate">{pageTitle(target)}</span>{path && <span className="max-w-[45%] truncate text-[12px] text-ink-faint">{path}</span>}</>;
          } else {
            const team = teams.find((t) => t.id === option.team);
            row = team
              ? <><TeamIcon team={team} size={18} /><span className="min-w-0 flex-1 truncate">{team.name}</span><span className="text-[12px] text-ink-faint">Teamspace</span></>
              : <><Lock size={16} /><span className="min-w-0 flex-1 truncate">Private</span></>;
          }
          return (
            <div key={'page' in option ? option.page : `team-${option.team}`}>
              {header && <div className="menu-label">{header}</div>}
              <button className={cn('menu-item h-auto min-h-[32px] py-1', i === active && 'is-active')} onMouseEnter={() => setActive(i)} onClick={() => void move(option)}>{row}</button>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
