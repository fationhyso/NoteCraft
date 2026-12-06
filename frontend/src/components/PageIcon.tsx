import { FileText, NotebookPen, Sheet } from 'lucide-react';
import type { PageSummary } from '../types';
import { cn } from '../lib/utils';

/** A page's emoji, or a plain glyph for its kind: page, database, or the meetings database. */
export default function PageIcon({ page, size = 18, className }: { page?: PageSummary | null; size?: number; className?: string }) {
  if (page?.icon) {
    return <span className={cn('inline-flex shrink-0 items-center justify-center leading-none', className)} style={{ fontSize: size - 2, width: size, height: size }}>{page.icon}</span>;
  }
  const Icon = page?.database?.meetings ? NotebookPen : page?.kind === 'database' ? Sheet : FileText;
  return <Icon size={size - 2} strokeWidth={1.7} className={cn('shrink-0 text-ink-muted', className)} />;
}
