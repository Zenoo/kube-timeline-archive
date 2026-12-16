import type {
  Filters,
  Manifest,
  Results,
  Session,
  SessionMatch,
  TimelineRequest,
  TimelineResponse,
} from './archive';
import {
  coordinateKeys, describeSession, photoMatcher, playerMatches,
} from './timeline';

let manifest: Promise<Manifest> | undefined;
const years = new Map<number, Promise<Session[]>>();
let lastSearch: { key: string; results: Promise<Results> } | undefined;

const getJson = async <T>(base: string, filename: string): Promise<T> => {
  const response = await fetch(new URL(filename + '.json', base));

  if (!response.ok) {
    throw new Error('Archive request failed');
  }

  return response.json();
};

const loadYear = (base: string, year: number) => {
  let load = years.get(year);

  if (!load) {
    load = getJson<Session[]>(base, String(year)).catch((error: unknown) => {
      years.delete(year);
      throw error;
    });
    years.set(year, load);
  }

  return load;
};

const search = async (
  base: string,
  index: Manifest,
  filters: Filters,
  offset: number,
  limit: number,
): Promise<Results> => {
  const [selectedYear, selectedMonth] = filters.period.split('-');

  const orderedYears = index.years
    .filter(({ year }) => !selectedYear || String(year) === selectedYear)
    .flatMap(({
      year, sessions, photos, months,
    }) =>
      selectedMonth
        ? months
          .filter(({ month }) => month === Number(selectedMonth))
          .map((month) => ({
            year,
            ...month,
          }))
        : [{
          year,
          sessions,
          photos,
          start: 0,
        }],
    );

  const newest = filters.order === 'newest';

  if (newest) {
    orderedYears.reverse();
  }

  if (
    !filters.user.trim() &&
    !filters.title.trim() &&
    !filters.location &&
    coordinateKeys.every((key) => !filters[key])
  ) {
    const total = orderedYears.reduce((count, year) => count + year.sessions, 0);
    const photos = orderedYears.reduce((count, year) => count + year.photos, 0);
    const sessions: SessionMatch[] = [];
    let start = 0;

    for (const year of orderedYears) {
      const end = start + year.sessions;

      if (end > offset && start < offset + limit) {
        const source = await loadYear(base, year.year);
        const first = Math.max(0, offset - start);
        const last = Math.min(year.sessions, offset + limit - start);

        const page = newest
          ? source
            .slice(year.start + year.sessions - last, year.start + year.sessions - first)
            .reverse()
          : source.slice(year.start + first, year.start + last);

        sessions.push(...page.map((session) => describeSession(session, year.year)));
      }

      start = end;
    }

    return {
      sessions,
      total,
      photos,
    };
  }

  const key = JSON.stringify(filters);

  if (lastSearch?.key !== key) {
    const matchingPlayers = filters.user.trim()
      ? new Set(
        Object.entries(index.players)
          .filter(([id, player]) => playerMatches(id, player, filters.user))
          .map(([id]) => id),
      )
      : null;

    const matchesPhoto = photoMatcher(filters);

    const results =
      matchingPlayers?.size === 0
        ? Promise.resolve({
          sessions: [],
          total: 0,
          photos: 0,
        })
        : Promise.all(
          orderedYears.map(async ({
            year, start, sessions,
          }) => {
            const source = await loadYear(base, year);
            const matches: SessionMatch[] = [];

            for (let sessionIndex = start; sessionIndex < start + sessions; sessionIndex++) {
              const session = source[sessionIndex];

              if (matchingPlayers && !matchingPlayers.has(session.user)) {
                continue;
              }

              const photos = session.photos.filter(matchesPhoto);

              if (photos.length) {
                matches.push(describeSession(session, year, photos));
              }
            }

            if (newest) {
              matches.reverse();
            }

            return matches;
          }),
        ).then((groups) => {
          const sessions = groups.flat();

          return {
            sessions,
            total: sessions.length,
            photos: sessions.reduce((count, session) => count + session.photos.length, 0),
          };
        });

    lastSearch = {
      key,
      results,
    };
  }

  const result = await lastSearch.results;

  return {
    ...result,
    sessions: result.sessions.slice(offset, offset + limit),
  };
};

self.onmessage = async ({ data }: MessageEvent<TimelineRequest & { base: string }>) => {
  const post = (message: TimelineResponse) => self.postMessage(message);

  try {
    manifest ??= getJson<Manifest>(data.base, 'index');
    const index = await manifest;

    if (data.type === 'search') {
      post({
        id: data.id,
        type: 'results',
        results: await search(data.base, index, data.filters, data.offset, data.limit),
      });
    } else {
      const sessions = index.years.some(({ year }) => year === data.year)
        ? await loadYear(data.base, data.year)
        : [];

      const session = sessions.find(({ photos }) => photos.some(([id]) => id === data.photo));

      post({
        id: data.id,
        type: 'photo',
        session: session ? describeSession(session, data.year) : null,
      });
    }
  } catch {
    manifest = undefined;
    lastSearch = undefined;
    post({
      id: data.id,
      type: 'error',
    });
  }
};
