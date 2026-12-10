// Home screen folders (web/lib/home-folders.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tidy, folderOf, drop, takeOut, rename, plan, pages } from '../web/lib/home-folders.js';

test('a folder made, added to, renamed, emptied', () => {
  let { folders, id } = drop({}, { target: 'notes', dragged: 'files', name: 'Productivity' });
  assert.deepEqual(folders[id], { name: 'Productivity', apps: ['notes', 'files'] });
  ({ folders } = drop(folders, { target: id, dragged: 'draw' })); assert.deepEqual(folders[id].apps, ['notes', 'files', 'draw'], 'onto the folder');
  ({ folders } = drop(folders, { target: 'files', dragged: 'clock' })); assert.deepEqual(folders[id].apps, ['notes', 'files', 'draw', 'clock'], 'onto an app in a folder');
  ({ folders } = drop(folders, { target: 'units', dragged: 'clock' })); assert.equal(folderOf(folders, 'clock'), Object.keys(folders).find((k) => k !== id), 'moved to a new folder, not in two');
  assert.equal(rename(folders, id, '  Work  ')[id].name, 'Work'); assert.equal(rename(folders, id, '')[id].name, 'Folder');
  let f = takeOut(folders, 'files'); f = takeOut(f, 'draw'); assert.equal(f[id], undefined, 'one app left: no folder');
});

test('tidy: unknown apps, duplicates and one-app folders gone', () => {
  assert.deepEqual(tidy({ a: { name: 'A', apps: ['x', 'y', 'gone'] }, b: { name: 'B', apps: ['y', 'z'] }, c: { apps: ['q'] } }, new Set(['x', 'y', 'z', 'q'])), { a: { name: 'A', apps: ['x', 'y'] } });
});

test('plan: a folder where its first app is (in home order), the rest in the folder\'s order; pages of four', () => {
  const apps = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  const p = plan(apps, { f: { name: 'F', apps: ['d', 'b'] } });
  assert.deepEqual(p.map((x) => x.folder ? `[${x.apps.map((a) => a.id).join('')}]` : x.app.id), ['a', '[db]', 'c', 'e']);
  assert.deepEqual(plan([{ id: 'a' }, { id: 'b' }], { f: { name: 'F', apps: ['b', 'hidden'] } }).map((x) => x.app?.id), ['a', 'b'], 'a folder with one shown app shows the app');
  assert.deepEqual(pages([1, 2, 3, 4, 5]), [[1, 2, 3, 4], [5]]); assert.deepEqual(pages([]), [[]]);
});
