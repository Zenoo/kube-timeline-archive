import assert from 'node:assert/strict';
import test from 'node:test';
import type { Photo } from './archive.ts';
import {
  coordinateError,
  defaultFilters,
  groupPlayerPhotos,
  photoMatcher,
  playerMatches,
  readFilters,
  sessionGap,
} from './timeline.ts';

test('groups by adjacent gaps and starts a new session at exactly three hours', () => {
  const photo = (id: number, time: number): Photo => [id, time, 'Sans titre', 0, 0];

  const sessions = groupPlayerPhotos('1', [
    photo(4, sessionGap * 3 - 2),
    photo(3, sessionGap * 2 - 2),
    photo(1, 0),
    photo(2, sessionGap - 1),
  ]);

  assert.deepEqual(
    sessions.map(({ photos }) => photos.map(([id]) => id)),
    [[1, 2, 3], [4]],
  );
});

test('combines inclusive signed coordinate ranges with accent-insensitive title search', () => {
  const matches = photoMatcher({
    ...defaultFilters,
    title: 'deja',
    xmin: '-7',
    xmax: '-7',
    ymax: '4',
  });

  assert.equal(matches([1, 0, 'Déjà coincé', -7, 4]), true);
  assert.equal(matches([2, 0, 'Déjà coincé', null, null]), false);
  assert.equal(matches([3, 0, 'Déjà coincé', -7, 5]), false);
  assert.equal(matches([4, 0, 'Bienvenue', -7, 4]), false);
  assert.ok(coordinateError({
    ...defaultFilters,
    xmin: '2',
    xmax: '-2',
  }));
});

test('matches archived names and both account ID types', () => {
  const player = {
    names: ['Mogweed', 'Autre nom'],
    twinoid: ['18928'],
  };

  for (const query of ['mog', 'Autre Nom', '25', '18928', 'Muxxu:25', 'Twinoid:18928', 'M#25', 'T#18928']) {
    assert.equal(playerMatches('25', player, query), true);
  }

  assert.equal(playerMatches('25', player, 'Muxxu:18928'), false);
  assert.equal(playerMatches('25', player, 'T#25'), false);
});

test('filters for missing coordinates and clears bounds from conflicting links', () => {
  const filters = readFilters(new URL('https://example.test/?location=unknown&xmin=1&title=deja'));
  const matches = photoMatcher(filters);

  assert.equal(filters.xmin, '');
  assert.equal(matches([1, 0, 'Déjà coincé', null, null]), true);
  assert.equal(matches([2, 0, 'Déjà coincé', 0, null]), true);
  assert.equal(matches([3, 0, 'Déjà coincé', 0, 0]), false);
  assert.equal(matches([4, 0, 'Bienvenue', null, null]), false);
});
