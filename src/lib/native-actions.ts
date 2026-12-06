// Pure helpers for the iOS integration (native-bridge.ts): what the widget, Siri and the
// quick action show, what "continue reading" opens, and how open requests are read.
// No Capacitor or IndexedDB imports, so node:test can cover them.

/** One entry in the reading snapshot sent to iOS (mirrors `ReadingItem` in Swift). */
export type ReadingItem = {
  id: string;
  name: string;
  page: number;
  total: number;
  /** ms since 1970; 0 means never opened. */
  lastOpened: number;
};

/** The fields of a library record these helpers need. */
export type ReadingSource = {
  id: string;
  name: string;
  currentPage: number;
  totalPages: number;
  lastOpened: number;
};

export const READING_ITEMS_LIMIT = 10;

export type NativeAction = { type: 'open'; id: string } | { type: 'continue' } | { type: 'library' };

export function toReadingItem(pdf: ReadingSource): ReadingItem {
  return {
    id: pdf.id,
    name: pdf.name,
    page: Math.max(1, Math.floor(pdf.currentPage) || 1),
    total: Math.max(0, Math.floor(pdf.totalPages) || 0),
    lastOpened: pdf.lastOpened,
  };
}

/** Opened PDFs, most recent first. Unopened PDFs never appear. */
export function buildReadingItems(pdfs: readonly ReadingSource[], limit = READING_ITEMS_LIMIT): ReadingItem[] {
  return pdfs
    .filter((p) => p.lastOpened > 0)
    .sort((a, b) => b.lastOpened - a.lastOpened)
    .slice(0, limit)
    .map(toReadingItem);
}

export function upsertReadingItem(
  items: readonly ReadingItem[],
  item: ReadingItem,
  limit = READING_ITEMS_LIMIT,
): ReadingItem[] {
  if (item.lastOpened <= 0) return removeReadingItem(items, item.id);
  return [item, ...items.filter((i) => i.id !== item.id)]
    .sort((a, b) => b.lastOpened - a.lastOpened)
    .slice(0, limit);
}

export function removeReadingItem(items: readonly ReadingItem[], id: string): ReadingItem[] {
  return items.filter((i) => i.id !== id);
}

export function renameReadingItem(items: readonly ReadingItem[], id: string, name: string): ReadingItem[] {
  return items.map((i) => (i.id === id ? { ...i, name } : i));
}

export function isFinished(item: Pick<ReadingSource, 'currentPage' | 'totalPages'>): boolean {
  return item.totalPages > 0 && item.currentPage >= item.totalPages;
}

/**
 * What "continue reading" opens: the most recently opened PDF that isn't finished,
 * else the most recently opened one. Same rule as `ReadingSnapshot.continueItem` in Swift.
 */
export function continueTarget(pdfs: readonly ReadingSource[]): string | null {
  const opened = pdfs.filter((p) => p.lastOpened > 0).sort((a, b) => b.lastOpened - a.lastOpened);
  return (opened.find((p) => !isFinished(p)) ?? opened[0])?.id ?? null;
}

export function parseNativeAction(raw: unknown): NativeAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const { type, id } = raw as { type?: unknown; id?: unknown };
  if (type === 'open' && typeof id === 'string' && id.trim()) return { type: 'open', id: id.trim() };
  if (type === 'continue') return { type: 'continue' };
  if (type === 'library') return { type: 'library' };
  return null;
}

/** Only the newest request matters when several arrive before the UI is ready. */
export function latestNativeAction(raw: readonly unknown[]): NativeAction | null {
  for (let i = raw.length - 1; i >= 0; i--) {
    const action = parseNativeAction(raw[i]);
    if (action) return action;
  }
  return null;
}

/** URL path for a staged file, safe for names containing spaces, '#', '?' or '%'. */
export function encodeFilePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** Toast after PDFs arrive from another app. Undefined when nothing needs saying. */
export function importSummary(result: { added: number; alreadyInLibrary: number; failed: readonly string[] }): string | undefined {
  const parts: string[] = [];
  if (result.added > 0) parts.push(`Added ${plural(result.added, 'PDF')} to your library`);
  if (result.alreadyInLibrary > 0) {
    parts.push(
      result.alreadyInLibrary === 1 && result.added === 0
        ? 'That PDF is already in your library'
        : `${plural(result.alreadyInLibrary, 'PDF')} already in your library`,
    );
  }
  if (result.failed.length === 1) parts.push(`Couldn’t open “${result.failed[0]}”`);
  else if (result.failed.length > 1) parts.push(`Couldn’t open ${result.failed.length} files`);
  return parts.length ? parts.join(' · ') : undefined;
}
