import type { ReactNode } from 'react';

/** The thin bar along the top of the screens that are not pages (Home, Library, Calendar…). */
export default function TopBar({ title, icon, children }: { title: string; icon?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex h-11 shrink-0 items-center gap-1.5 pr-3 text-[14px]" style={{ paddingLeft: 'var(--topbar-pad, 12px)' }}>
      <span className="flex items-center gap-1.5 px-1.5 text-ink">{icon}{title}</span>
      <div className="ml-auto flex items-center gap-1">{children}</div>
    </div>
  );
}
