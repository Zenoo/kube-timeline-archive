import {
  mkdir, readFile, writeFile,
} from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { DateTime } from 'luxon';
import { decode } from 'he';
import {
  archiveCommit,
  archiveRepo,
  type FeaturedPhoto,
  type Manifest,
  type Month,
  type Photo,
  type Session,
  type Year,
} from '../src/archive.ts';
import { groupPlayerPhotos } from '../src/timeline.ts';

type SourcePhoto = {
  id: number;
  name: string;
  pos: [number | null, number | null];
  date: string;
  muxxuId: string;
  twinoidId?: string;
  userName: string;
};

const checkout = '.archive-source';
const [metadataPath, imageListPath] = process.argv.slice(2);
let source: string;
let filenames: string;

if (metadataPath && imageListPath) {
  source = await readFile(metadataPath, 'utf8');
  filenames = await readFile(imageListPath, 'utf8');
} else {
  try {
    await readFile(checkout + '/.git/HEAD');
  } catch {
    execFileSync('git', ['init', checkout], { stdio: 'inherit' });
    execFileSync('git', ['-C', checkout, 'remote', 'add', 'origin', archiveRepo + '.git']);
    execFileSync('git', ['-C', checkout, 'config', 'remote.origin.promisor', 'true']);
  }

  try {
    execFileSync('git', ['-C', checkout, 'cat-file', '-e', archiveCommit + '^{tree}'], {
      stdio: 'ignore',
    });
  } catch {
    execFileSync(
      'git',
      ['-C', checkout, 'fetch', '--depth=1', '--filter=blob:none', 'origin', archiveCommit],
      { stdio: 'inherit' },
    );
  }

  filenames = execFileSync(
    'git',
    ['-C', checkout, 'ls-tree', '--name-only', archiveCommit + ':photos'],
    {
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    },
  );

  const result = await fetch(
    'https://raw.githubusercontent.com/TheToto/kube-photos-archive/' +
      archiveCommit +
      '/photos.json',
  );

  if (!result.ok) {
    throw new Error('Archive download failed with HTTP ' + result.status);
  }

  source = await result.text();
}

const files = new Set(
  filenames
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/),
);

const entries = (JSON.parse(source) as (SourcePhoto | null)[]).filter(
  (entry) => entry !== null,
);

const players: Manifest['players'] = {};
const byPlayer = new Map<string, Photo[]>();
const seen = new Set<number>();
let images = 0;

const dateOptions = {
  locale: 'fr-FR',
  zone: 'Europe/Paris',
};

const dateParser = DateTime.buildFormatParser("d MMMM yyyy 'à' HH:mm", dateOptions);

for (const entry of entries) {
  const date = DateTime.fromFormatParser(
    entry.date.replace(/^\S+ /, ''),
    dateParser,
    dateOptions,
  );

  if (!date.isValid) {
    throw new Error('Unrecognized date for photo ' + entry.id + ': ' + entry.date);
  }

  if (seen.has(entry.id)) {
    throw new Error('Duplicate photo ID ' + entry.id);
  }

  seen.add(entry.id);

  const id = entry.muxxuId;

  const player = (players[id] ??= {
    names: [],
    twinoid: [],
  });

  if (!player.names.includes(entry.userName)) {
    player.names.push(entry.userName);
  }

  if (entry.twinoidId && !player.twinoid.includes(entry.twinoidId)) {
    player.twinoid.push(entry.twinoidId);
  }

  const title =
    decode(entry.name.replace(/<\/?(?:em|p|span)\b[^>]*>/gi, '')).trim() || 'Sans titre';

  // The source omits UTC offsets. Pick the first occurrence of an autumn clock change time.
  const time =
    date.month === 10 && date.hour === 2
      ? Math.min(...date.getPossibleOffsets().map((offset) => offset.toMillis()))
      : date.toMillis();

  const picture: Photo = [entry.id, time, title, ...entry.pos];

  if (files.has(entry.id + '.webp')) {
    images++;
  } else {
    picture.push(1);
  }

  const photos = byPlayer.get(id) ?? [];

  photos.push(picture);
  byPlayer.set(id, photos);
}

const byYear = new Map<number, Session[]>();

for (const [user, photos] of byPlayer) {
  for (const session of groupPlayerPhotos(user, photos)) {
    const year = DateTime.fromMillis(session.photos[0][1], { zone: dateOptions.zone }).year;
    const sessions = byYear.get(year) ?? [];

    sessions.push(session);
    byYear.set(year, sessions);
  }
}

await mkdir('public/data', { recursive: true });
const years: Year[] = [];
const featured: FeaturedPhoto[] = [];

for (const [year, sessions] of [...byYear].sort(([a], [b]) => a - b)) {
  sessions.sort((a, b) => a.photos[0][1] - b.photos[0][1] || a.photos[0][0] - b.photos[0][0]);
  const months: Month[] = [];

  for (const [index, session] of sessions.entries()) {
    const month = DateTime.fromMillis(session.photos[0][1], { zone: dateOptions.zone }).month;
    let counts = months.at(-1);

    if (!counts || counts.month !== month) {
      counts = {
        month,
        start: index,
        sessions: 0,
        photos: 0,
      };
      months.push(counts);
    }

    counts.sessions++;
    counts.photos += session.photos.length;
  }

  years.push({
    year,
    sessions: sessions.length,
    photos: months.reduce((sum, month) => sum + month.photos, 0),
    months,
  });

  // Keep the header index small while including photos from every year.
  const available = sessions.flatMap(({ photos }) => photos.filter((photo) => !photo[5]));
  const featuredCount = Math.min(available.length, 48);

  for (let index = 0; index < featuredCount; index++) {
    const position = Math.floor(((index + 0.5) * available.length) / featuredCount);

    featured.push({
      photo: available[position],
      year,
    });
  }

  await writeFile('public/data/' + year + '.json', JSON.stringify(sessions));
}

const manifest: Manifest = {
  years,
  players,
  photos: entries.length,
  images,
  featured,
  sessions: years.reduce((sum, year) => sum + year.sessions, 0),
};

await writeFile('public/data/index.json', JSON.stringify(manifest));
process.stdout.write(
  `Indexed ${manifest.photos} photos (${images} images), ${manifest.sessions} sessions, ${byPlayer.size} players\n`,
);
