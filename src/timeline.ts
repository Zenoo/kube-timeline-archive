import type {
  CoordinateKey, Filters, Photo, Player, Session, SessionMatch,
} from './archive';

export const sessionGap = 3 * 60 * 60 * 1000;
export const coordinateKeys: CoordinateKey[] = ['xmin', 'xmax', 'ymin', 'ymax'];
export const emptyCoordinateBounds = {
  xmin: '',
  xmax: '',
  ymin: '',
  ymax: '',
};
export const defaultFilters: Filters = {
  title: '',
  user: '',
  period: '',
  location: '',
  order: 'oldest',
  ...emptyCoordinateBounds,
};
export const filterKeys = Object.keys(defaultFilters) as (keyof Filters)[];

export const groupPlayerPhotos = (user: string, photos: Photo[]) => {
  const sessions: Session[] = [];

  photos.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  let previousTime = -Infinity;

  for (const photo of photos) {
    let session = sessions.at(-1);

    if (!session || photo[1] - previousTime >= sessionGap) {
      session = {
        user,
        photos: [],
      };
      sessions.push(session);
    }

    session.photos.push(photo);
    previousTime = photo[1];
  }

  return sessions;
};

export const readFilters = (url: URL): Filters => {
  const location = url.searchParams.get('location') === 'unknown' ? 'unknown' : '';

  return {
    ...(Object.fromEntries(
      filterKeys.map((key) => [key, url.searchParams.get(key) ?? defaultFilters[key]]),
    ) as Filters),
    order: url.searchParams.get('order') === 'newest' ? 'newest' : 'oldest',
    location,
    ...(location === 'unknown' ? emptyCoordinateBounds : {}),
  };
};

export const searchText = (value: string) => {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
};

export const playerMatches = (id: string, player: Player, input: string) => {
  const query = searchText(input);
  const namespace = /^(muxxu\s*:|twinoid\s*:|m#|t#)\s*(\d+)$/.exec(query);

  if (namespace) {
    return namespace[1].startsWith('m')
      ? id === namespace[2]
      : player.twinoid.includes(namespace[2]);
  }

  if (/^\d+$/.test(query) && (id === query || player.twinoid.includes(query))) {
    return true;
  }

  return player.names.some((name) => searchText(name).includes(query));
};

export const coordinateError = (filters: Filters) => {
  for (const key of coordinateKeys) {
    if (
      filters[key] &&
      (!/^-?\d+$/.test(filters[key]) || !Number.isSafeInteger(Number(filters[key])))
    ) {
      return 'Coordinates must be whole numbers.';
    }
  }

  for (const [axis, min, max] of [
    ['X', filters.xmin, filters.xmax],
    ['Y', filters.ymin, filters.ymax],
  ]) {
    if (min && max && Number(min) > Number(max)) {
      return axis + ' minimum must be smaller than or equal to its maximum.';
    }
  }

  return '';
};

export const photoMatcher = (filters: Filters) => {
  const title = searchText(filters.title);
  const matchesTitle = (photo: Photo) => !title || searchText(photo[2]).includes(title);

  if (filters.location === 'unknown') {
    return (photo: Photo) => (photo[3] === null || photo[4] === null) && matchesTitle(photo);
  }

  const bounds = coordinateKeys
    .filter((key) => filters[key] !== '')
    .map(
      (key) =>
        ({
          index: key.startsWith('x') ? 3 : 4,
          min: key.endsWith('min'),
          bound: Number(filters[key]),
        }) as const,
    );

  return (photo: Photo) =>
    matchesTitle(photo) &&
    bounds.every(({
      index, min, bound,
    }) => {
      const position = photo[index];

      return position !== null && (min ? position >= bound : position <= bound);
    });
};

export const describeSession = (
  session: Session,
  year: number,
  photos = session.photos,
): SessionMatch => {
  return {
    user: session.user,
    id: session.photos[0][0],
    start: session.photos[0][1],
    end: session.photos.at(-1)?.[1] ?? session.photos[0][1],
    total: session.photos.length,
    year,
    photos,
  };
};

const formatters = {
  day: new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'full',
    timeZone: 'Europe/Paris',
  }),
  short: new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Europe/Paris',
  }),
  month: new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Paris',
  }),
  time: new Intl.DateTimeFormat('en-GB', {
    timeStyle: 'short',
    timeZone: 'Europe/Paris',
  }),
};

export const archiveDate = (time: number, style: keyof typeof formatters) => {
  return formatters[style].format(time);
};
