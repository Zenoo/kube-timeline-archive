import type { CoordinateKey, Filters, Photo, Player, Session, SessionMatch } from './archive.ts';

export const sessionGap = 3 * 60 * 60 * 1000;
export const coordinateKeys: CoordinateKey[] = ['xmin', 'xmax', 'ymin', 'ymax'];
export const defaultFilters: Filters = { title: '', user: '', period: '', order: 'oldest', xmin: '', xmax: '', ymin: '', ymax: '' };
export const filterKeys = Object.keys(defaultFilters) as (keyof Filters)[];

export function groupPlayerPhotos(user: string, photos: Photo[]) {
  const sessions: Session[] = [];
  photos.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  for (const photo of photos) {
    let session = sessions.at(-1);
    if (!session || photo[1] - session.photos.at(-1)![1] >= sessionGap) {
      session = { user, photos: [] };
      sessions.push(session);
    }
    session.photos.push(photo);
  }
  return sessions;
}

export function readFilters(url: URL): Filters {
  return {
    ...Object.fromEntries(filterKeys.map((key) => [key, url.searchParams.get(key) ?? defaultFilters[key]])) as Filters,
    order: url.searchParams.get('order') === 'newest' ? 'newest' : 'oldest',
  };
}

export function searchText(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

export function playerMatches(id: string, player: Player, input: string) {
  const query = searchText(input);
  const namespace = /^(muxxu|twinoid)\s*:\s*(\d+)$/.exec(query);
  if (namespace) return namespace[1] === 'muxxu' ? id === namespace[2] : player.twinoid.includes(namespace[2]);
  if (/^\d+$/.test(query) && (id === query || player.twinoid.includes(query))) return true;
  return player.names.some((name) => searchText(name).includes(query));
}

export function coordinateError(filters: Filters) {
  for (const key of coordinateKeys) {
    if (filters[key] && (!/^-?\d+$/.test(filters[key]) || !Number.isSafeInteger(Number(filters[key])))) {
      return 'Coordinates must be whole numbers.';
    }
  }
  for (const [axis, min, max] of [['X', filters.xmin, filters.xmax], ['Y', filters.ymin, filters.ymax]]) {
    if (min && max && Number(min) > Number(max)) return axis + ' minimum must be smaller than or equal to its maximum.';
  }
  return '';
}

export function photoMatcher(filters: Filters) {
  const title = searchText(filters.title);
  const bounds = coordinateKeys.filter((key) => filters[key] !== '').map((key) => ({
    index: key.startsWith('x') ? 3 : 4,
    min: key.endsWith('min'),
    bound: Number(filters[key]),
  } as const));
  return (photo: Photo) => (!title || searchText(photo[2]).includes(title)) && bounds.every(({ index, min, bound }) => {
    const position = photo[index];
    return position !== null && (min ? position >= bound : position <= bound);
  });
}

export function describeSession(session: Session, year: number, photos = session.photos): SessionMatch {
  return {
    user: session.user,
    id: session.photos[0][0],
    start: session.photos[0][1],
    end: session.photos.at(-1)![1],
    total: session.photos.length,
    year,
    photos,
  };
}

const formatters = {
  day: new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'Europe/Paris' }),
  short: new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Paris' }),
  month: new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }),
  time: new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: 'Europe/Paris' }),
};

export function archiveDate(time: number, style: keyof typeof formatters) {
  return formatters[style].format(time);
}
