import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReadingItems,
  continueTarget,
  encodeFilePath,
  importSummary,
  latestNativeAction,
  parseNativeAction,
  removeReadingItem,
  renameReadingItem,
  toReadingItem,
  upsertReadingItem,
  type ReadingSource,
} from '../src/lib/native-actions.ts';

const pdf = (id: string, lastOpened: number, currentPage = 1, totalPages = 100): ReadingSource => ({
  id,
  name: `${id}.pdf`,
  currentPage,
  totalPages,
  lastOpened,
});

test('reading items: opened PDFs only, most recent first, capped', () => {
  const items = buildReadingItems([pdf('a', 10), pdf('never', 0), pdf('b', 30), pdf('c', 20)], 2);
  assert.deepEqual(items.map((i) => i.id), ['b', 'c']);
  assert.deepEqual(items[0], { id: 'b', name: 'b.pdf', page: 1, total: 100, lastOpened: 30 });
});

test('reading items: page and total are sane integers', () => {
  assert.deepEqual(toReadingItem(pdf('x', 1, 0, -3)), { id: 'x', name: 'x.pdf', page: 1, total: 0, lastOpened: 1 });
  assert.equal(toReadingItem(pdf('x', 1, 4.7, 9.2)).page, 4);
  assert.equal(toReadingItem(pdf('x', 1, Number.NaN, 9)).page, 1);
});

test('upsert moves the updated PDF to the front and keeps the cap', () => {
  const start = buildReadingItems([pdf('a', 30), pdf('b', 20), pdf('c', 10)]);
  const next = upsertReadingItem(start, toReadingItem(pdf('c', 40, 7)), 3);
  assert.deepEqual(next.map((i) => i.id), ['c', 'a', 'b']);
  assert.equal(next[0].page, 7);

  const capped = upsertReadingItem(start, toReadingItem(pdf('d', 50)), 3);
  assert.deepEqual(capped.map((i) => i.id), ['d', 'a', 'b']);

  // Never-opened records don't belong in the snapshot.
  assert.deepEqual(upsertReadingItem(start, toReadingItem(pdf('a', 0))).map((i) => i.id), ['b', 'c']);
});

test('rename and remove', () => {
  const start = buildReadingItems([pdf('a', 2), pdf('b', 1)]);
  assert.equal(renameReadingItem(start, 'b', 'New.pdf')[1].name, 'New.pdf');
  assert.deepEqual(renameReadingItem(start, 'zz', 'New.pdf'), start);
  assert.deepEqual(removeReadingItem(start, 'a').map((i) => i.id), ['b']);
});

test('continue target: latest unfinished, else latest, else none', () => {
  assert.equal(continueTarget([pdf('done', 30, 100, 100), pdf('mid', 20, 5), pdf('old', 10, 3)]), 'mid');
  assert.equal(continueTarget([pdf('done', 30, 100, 100), pdf('done2', 40, 9, 9)]), 'done2');
  // Unknown page count (0) counts as not finished.
  assert.equal(continueTarget([pdf('done', 30, 100, 100), pdf('unknown', 20, 1, 0)]), 'unknown');
  assert.equal(continueTarget([pdf('never', 0)]), null);
  assert.equal(continueTarget([]), null);
});

test('native actions are validated', () => {
  assert.deepEqual(parseNativeAction({ type: 'open', id: ' abc ' }), { type: 'open', id: 'abc' });
  assert.equal(parseNativeAction({ type: 'open', id: '' }), null);
  assert.equal(parseNativeAction({ type: 'open' }), null);
  assert.deepEqual(parseNativeAction({ type: 'continue' }), { type: 'continue' });
  assert.deepEqual(parseNativeAction({ type: 'library' }), { type: 'library' });
  assert.equal(parseNativeAction({ type: 'delete', id: 'x' }), null);
  assert.equal(parseNativeAction(null), null);
  assert.equal(parseNativeAction('continue'), null);
});

test('latest valid action wins', () => {
  assert.deepEqual(latestNativeAction([{ type: 'continue' }, { type: 'open', id: 'b' }, { type: 'bogus' }]), { type: 'open', id: 'b' });
  assert.equal(latestNativeAction([]), null);
});

test('staged file paths are URL-encoded per segment', () => {
  assert.equal(
    encodeFilePath('/var/mobile/Containers/Data/IncomingPDFs/1234/My #1 report?.pdf'),
    '/var/mobile/Containers/Data/IncomingPDFs/1234/My%20%231%20report%3F.pdf',
  );
  assert.equal(encodeFilePath('/a/100%.pdf'), '/a/100%25.pdf');
});

test('import summary wording', () => {
  assert.equal(importSummary({ added: 0, alreadyInLibrary: 0, failed: [] }), undefined);
  assert.equal(importSummary({ added: 1, alreadyInLibrary: 0, failed: [] }), 'Added 1 PDF to your library');
  assert.equal(importSummary({ added: 3, alreadyInLibrary: 0, failed: [] }), 'Added 3 PDFs to your library');
  assert.equal(importSummary({ added: 0, alreadyInLibrary: 1, failed: [] }), 'That PDF is already in your library');
  assert.equal(
    importSummary({ added: 2, alreadyInLibrary: 1, failed: ['x.pdf'] }),
    'Added 2 PDFs to your library · 1 PDF already in your library · Couldn’t open “x.pdf”',
  );
  assert.equal(importSummary({ added: 0, alreadyInLibrary: 0, failed: ['a', 'b'] }), 'Couldn’t open 2 files');
});
