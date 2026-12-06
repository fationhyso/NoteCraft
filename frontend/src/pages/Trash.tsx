import { RotateCcw, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import PageIcon from '../components/PageIcon';
import TopBar from '../components/TopBar';
import { Button, Confirm } from '../components/ui';
import { pageTitle, usePages } from '../context/PagesContext';
import { ago } from '../lib/utils';
import type { PageSummary } from '../types';

export default function Trash() {
  const { pages, restore, destroy, emptyTrash } = usePages();
  const [query, setQuery] = useState('');
  const [confirm, setConfirm] = useState<PageSummary | 'all' | null>(null);

  // Only the pages that were trashed themselves, not everything under them.
  const items = useMemo(() => Object.values(pages)
    .filter((p) => p.trashed_at && !(p.parent_id && pages[p.parent_id]?.trashed_at))
    .filter((p) => pageTitle(p).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (b.trashed_at ?? '').localeCompare(a.trashed_at ?? '')), [pages, query]);

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Trash" icon={<Trash2 size={15} />} />
      <div className="flex-1 overflow-y-auto scroll-thin">
        <div className="mx-auto max-w-[760px] px-6 pb-16 pt-8 sm:px-12">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h1 className="text-[32px] font-bold text-ink-strong">Trash</h1>
            {items.length > 0 && <Button variant="outline" onClick={() => setConfirm('all')}>Empty trash</Button>}
          </div>
          <div className="mb-3 flex h-9 items-center gap-2 rounded-md border border-line px-2.5">
            <Search size={15} className="text-ink-faint" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search pages in Trash" className="flex-1 bg-transparent text-[14px] outline-none" />
          </div>
          {items.map((page) => {
            const parent = page.parent_id ? pages[page.parent_id] : undefined;
            return (
              <div key={page.id} className="group flex h-11 items-center gap-2.5 rounded-md px-2 hover:bg-hover">
                <PageIcon page={page} size={18} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium">{pageTitle(page)}</span>
                  <span className="block truncate text-[12px] text-ink-faint">{parent ? `${pageTitle(parent)} · ` : ''}Deleted {ago(page.trashed_at!)}</span>
                </span>
                <button className="icon-btn" aria-label="Restore" title="Restore" onClick={() => void restore(page.id)}><RotateCcw size={15} /></button>
                <button className="icon-btn" aria-label="Delete permanently" title="Delete permanently" onClick={() => setConfirm(page)}><Trash2 size={15} /></button>
              </div>
            );
          })}
          {!items.length && <p className="py-16 text-center text-[14px] text-ink-faint">{query ? 'No matches.' : 'Trash is empty.'}</p>}
        </div>
      </div>
      {confirm && (
        <Confirm
          title={confirm === 'all' ? 'Empty the trash?' : `Delete “${pageTitle(confirm)}” permanently?`}
          body={confirm === 'all' ? 'Every page in the Trash, and everything inside them, will be deleted for good. This cannot be undone.' : 'This page and everything inside it will be deleted for good. This cannot be undone.'}
          confirm={confirm === 'all' ? 'Empty trash' : 'Delete permanently'}
          onConfirm={() => void (confirm === 'all' ? emptyTrash() : destroy(confirm.id))}
          onClose={() => setConfirm(null)}
        />
      )}
    </div>
  );
}
