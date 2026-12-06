// iOS integration (native side: ios/App/App/DeezNativePlugin.swift):
// - PDFs opened from Files, Mail, Safari or the share sheet are added to the library and opened.
// - Open requests from the Continue Reading widget, Siri/Shortcuts and the Home Screen quick action.
// - A small snapshot of recent reading positions goes to iOS so those features can show it.
// Everything is a no-op on the web and on Android, where the plugin doesn't exist.

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import {
  addPdfBlobToLibrary,
  getAllPdfs,
  getPdfMeta,
  onLibraryChange,
  type LibraryChange,
} from './library';
import { logger } from './logger';
import { isIOS } from './platform';
import {
  buildReadingItems,
  continueTarget,
  encodeFilePath,
  importSummary,
  latestNativeAction,
  removeReadingItem,
  renameReadingItem,
  toReadingItem,
  upsertReadingItem,
  type ReadingItem,
} from './native-actions';

type StagedImport = { id: string; name: string; size: number; path: string };

interface DeezNativePlugin {
  getPendingImports(): Promise<{ imports: StagedImport[]; rejected: string[] }>;
  finishImport(options: { id: string }): Promise<void>;
  takePendingActions(): Promise<{ actions: unknown[] }>;
  setReadingState(options: { items: ReadingItem[] }): Promise<{ changed: boolean; appGroup: boolean }>;
  addListener(event: 'importsAvailable' | 'actionsAvailable', listener: () => void): Promise<PluginListenerHandle>;
}

const DeezNative = registerPlugin<DeezNativePlugin>('DeezNative');

export type NativeBridgeHandlers = {
  /** Open a PDF that is in the library. */
  openPdf: (id: string) => void;
  /** Show the library, optionally with a toast. */
  showLibrary: (toast?: string) => void;
};

const PUBLISH_DELAY_MS = 600;

let readingItems: ReadingItem[] = [];
let publishTimer: ReturnType<typeof setTimeout> | null = null;
let work: Promise<void> = Promise.resolve();

export function nativeBridgeAvailable(): boolean {
  return isIOS() && Capacitor.isPluginAvailable('DeezNative');
}

/** Imports and open requests run one at a time, in arrival order. */
function serial(task: () => Promise<void>): Promise<void> {
  work = work.then(task).catch((err) => logger.logError('Native bridge task failed', err));
  return work;
}

export async function initNativeBridge(handlers: NativeBridgeHandlers): Promise<void> {
  if (!nativeBridgeAvailable()) return;
  try {
    // Listen first so nothing that arrives during start-up is missed; the drains below
    // pick up anything queued before the web UI loaded (cold launch from a file or widget).
    await DeezNative.addListener('importsAvailable', () => void serial(() => importPending(handlers)));
    await DeezNative.addListener('actionsAvailable', () => void serial(() => runPendingAction(handlers)));
    onLibraryChange((change) => void applyChange(change));

    void seedReadingState();
    await serial(() => importPending(handlers));
    await serial(() => runPendingAction(handlers));
    logger.info('Native bridge ready');
  } catch (err) {
    logger.logError('Native bridge init failed', err);
  }
}

// MARK: Incoming PDFs

async function importPending(handlers: NativeBridgeHandlers): Promise<void> {
  const { imports, rejected } = await DeezNative.getPendingImports();
  if (!imports.length && !rejected.length) return;

  const startedAt = Date.now();
  const failed = [...rejected];
  const openedIds: string[] = [];
  let added = 0;
  let alreadyInLibrary = 0;

  for (const item of imports) {
    try {
      const response = await fetch(Capacitor.convertFileSrc(encodeFilePath(item.path)));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const meta = await addPdfBlobToLibrary(blob, item.name);
      if (meta.dateAdded >= startedAt) added++;
      else alreadyInLibrary++;
      openedIds.push(meta.id);
      logger.info(`Imported from another app: ${item.name}`);
    } catch (err) {
      logger.logError(`Could not import ${item.name}`, err);
      failed.push(item.name);
    }
    // Drop the staged copy either way, so a broken file isn't retried on every launch.
    await DeezNative.finishImport({ id: item.id }).catch((err) =>
      logger.logError(`Could not clear staged ${item.name}`, err),
    );
  }

  if (openedIds.length === 1 && failed.length === 0) {
    handlers.openPdf(openedIds[0]);
    return;
  }
  handlers.showLibrary(importSummary({ added, alreadyInLibrary, failed }));
}

// MARK: Open requests (widget, Siri, quick action, deezpdf:// links)

async function runPendingAction(handlers: NativeBridgeHandlers): Promise<void> {
  const { actions } = await DeezNative.takePendingActions();
  const action = latestNativeAction(actions);
  if (!action) return;

  switch (action.type) {
    case 'open': {
      if (await getPdfMeta(action.id)) handlers.openPdf(action.id);
      else handlers.showLibrary('That PDF is no longer in your library');
      return;
    }
    case 'continue': {
      const id = readingItems.length ? continueTarget(itemsAsSources(readingItems)) : continueTarget(await getAllPdfs());
      if (id && (await getPdfMeta(id))) handlers.openPdf(id);
      else handlers.showLibrary('Open a PDF and it’s ready to continue here');
      return;
    }
    case 'library':
      handlers.showLibrary();
      return;
  }
}

function itemsAsSources(items: readonly ReadingItem[]) {
  return items.map((i) => ({ id: i.id, name: i.name, currentPage: i.page, totalPages: i.total, lastOpened: i.lastOpened }));
}

// MARK: Reading snapshot for the widget, Siri and the quick action

async function seedReadingState(): Promise<void> {
  try {
    readingItems = buildReadingItems(await getAllPdfs());
    await publishNow();
  } catch (err) {
    logger.logError('Could not build reading snapshot', err);
  }
}

async function applyChange(change: LibraryChange): Promise<void> {
  switch (change.type) {
    case 'progress': {
      const known = readingItems.find((i) => i.id === change.id);
      const name = known?.name ?? (await getPdfMeta(change.id))?.name;
      if (!name) return;
      readingItems = upsertReadingItem(
        readingItems,
        toReadingItem({ id: change.id, name, currentPage: change.currentPage, totalPages: change.totalPages, lastOpened: change.lastOpened }),
      );
      break;
    }
    case 'rename':
      readingItems = renameReadingItem(readingItems, change.id, change.name);
      break;
    case 'remove':
      readingItems = removeReadingItem(readingItems, change.id);
      break;
  }
  schedulePublish();
}

function schedulePublish() {
  if (publishTimer) clearTimeout(publishTimer);
  publishTimer = setTimeout(() => {
    publishTimer = null;
    void publishNow();
  }, PUBLISH_DELAY_MS);
}

async function publishNow(): Promise<void> {
  try {
    const { changed, appGroup } = await DeezNative.setReadingState({ items: readingItems });
    if (changed && !appGroup) logger.warn('App Group unavailable: widget cannot see reading progress');
  } catch (err) {
    logger.logError('Could not update reading snapshot', err);
  }
}
