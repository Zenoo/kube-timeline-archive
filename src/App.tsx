import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import {
  ArrowDown,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  Camera,
  ChevronDown,
  Code2,
  Image,
  SearchX,
} from 'lucide-react';
import {
  Fragment, useCallback, useEffect, useRef, useState,
} from 'react';
import {
  archiveRepo,
  type CoordinateKey,
  type FeaturedPhoto,
  type Filters,
  type Manifest,
  type Results,
  type SessionMatch,
  type TimelineRequest,
  type TimelineResponse,
} from './archive';
import { ArchiveFilters } from './Filters';
import { PhotoDialog, PhotoImage } from './Photo';
import { SessionCard } from './Session';
import {
  archiveDate,
  coordinateError,
  defaultFilters,
  emptyCoordinateBounds,
  filterKeys,
  readFilters,
} from './timeline';

const dataBase = new URL('data/', document.baseURI).href;
const pageSize = 12;
const number = new Intl.NumberFormat('en');

type Request =
  | Omit<Extract<TimelineRequest, { type: 'search' }>, 'id'>
  | Omit<Extract<TimelineRequest, { type: 'photo' }>, 'id'>;
type Selection = { session: SessionMatch; id: number };

const updateUrl = (update: (params: URLSearchParams) => void) => {
  const url = new URL(location.href);

  update(url.searchParams);
  history.replaceState(null, '', url);
};

const FeaturedPrint = ({
  entry, position, onPhoto,
}: {
  entry: FeaturedPhoto;
  position: 'front' | 'back';
  onPhoto: (id: number, year: number) => void;
}) => {
  const { photo, year } = entry;

  return (
    <button
      type="button"
      className={'hero-print hero-print-' + position}
      onClick={() => onPhoto(photo[0], year)}
    >
      <span className="hero-preview">
        <PhotoImage photo={photo} eager decorative />
      </span>
      <span className="hero-caption">
        <strong lang="fr">{photo[2]}</strong>
        <small>{archiveDate(photo[1], 'month')}</small>
        <ArrowUpRight aria-hidden="true" size={15} />
      </span>
    </button>
  );
};

const Hero = ({ manifest, onPhoto }: {
  manifest: Manifest | null;
  onPhoto: (id: number, year: number) => void;
}) => {
  const [[frontSeed, backSeed]] = useState(() => [Math.random(), Math.random()]);
  const featured = manifest?.featured ?? [];
  const frontIndex = Math.floor(frontSeed * featured.length);
  const backIndex = Math.floor(backSeed * (featured.length - 1));
  const front = featured[frontIndex];
  const back = featured[backIndex >= frontIndex ? backIndex + 1 : backIndex];

  return (
    <section className="hero" aria-labelledby="archive-title">
      <div className="hero-inner wrap">
        <div className="hero-copy">
          <p className="eyebrow">
            <span /> Original Kube · 2010–2022
          </p>
          <h1 id="archive-title">
            Kube Photo
            <br />
            <em>Archive.</em>
          </h1>
          <p className="hero-description">
            Revisit the worlds players built and explored in the original Kube, one play
            session at a time.
          </p>
          <a className="explore" href="#timeline-heading">
            Explore the timeline <ArrowDown size={17} />
          </a>
        </div>
        <div className="hero-art">
          {front && <FeaturedPrint entry={front} position="front" onPhoto={onPhoto} />}
          {back && <FeaturedPrint entry={back} position="back" onPhoto={onPhoto} />}
        </div>
        {manifest && (
          <div className="hero-stat">
            <Camera size={15} /> {number.format(manifest.photos)} photo records <span>·</span>{' '}
            {number.format(Object.keys(manifest.players).length)} players
          </div>
        )}
      </div>
    </section>
  );
};

export const App = () => {
  const [filters, setFilters] = useState(() => readFilters(new URL(location.href)));
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [result, setResult] = useState<Results | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [retry, setRetry] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);
  const client = useRef<Worker | null>(null);
  const sequence = useRef(0);
  const pending = useRef(new Map<number, (response: TimelineResponse) => void>());
  const queryVersion = useRef(0);
  const photoVersion = useRef(0);
  const invalidCoordinates = coordinateError(filters);

  const request = useCallback((message: Request) => {
    return new Promise<TimelineResponse>((resolve) => {
      const id = ++sequence.current;
      const worker = client.current;

      if (!worker) {
        resolve({
          id,
          type: 'error',
        });

        return;
      }

      pending.current.set(id, resolve);
      worker.postMessage({
        ...message,
        id,
        base: dataBase,
      });
    });
  }, []);

  const showPhoto = useCallback((session: SessionMatch, id: number) => {
    photoVersion.current++;
    setPhotoError('');
    setSelection({
      session,
      id,
    });
    updateUrl((params) => {
      params.set('photo', String(id));
      params.set('at', String(session.year));
    });
  }, []);

  const openById = useCallback(
    async (id: number, year: number) => {
      const version = ++photoVersion.current;

      setPhotoError('');

      const response = await request({
        type: 'photo',
        photo: id,
        year,
      });

      if (photoVersion.current !== version) {
        return;
      }

      if (response.type === 'photo' && response.session) {
        showPhoto(response.session, id);
      } else {
        setPhotoError(
          response.type === 'error'
            ? 'The photo could not be loaded.'
            : 'This photo was not found in the archive.',
        );
      }
    },
    [request, showPhoto],
  );

  useEffect(() => {
    const worker = new Worker(new URL('./timeline.worker.ts', import.meta.url), {
      type: 'module',
    });

    client.current = worker;
    const callbacks = pending.current;

    worker.onmessage = ({ data }: MessageEvent<TimelineResponse>) => {
      const callback = callbacks.get(data.id);

      callbacks.delete(data.id);
      callback?.(data);
    };

    worker.onerror = () => {
      for (const [id, callback] of callbacks) {
        callback({
          id,
          type: 'error',
        });
      }

      callbacks.clear();
    };

    const params = new URL(location.href).searchParams;

    if (params.get('photo') && params.get('at')) {
      void openById(Number(params.get('photo')), Number(params.get('at')));
    }

    return () => {
      worker.terminate();
      callbacks.clear();
    };
  }, [openById]);

  useEffect(() => {
    const controller = new AbortController();

    fetch(new URL('index.json', dataBase), { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error('Manifest unavailable');
        }

        return response.json() as Promise<Manifest>;
      })
      .then(setManifest)
      .catch(() => {
        if (!controller.signal.aborted) {
          setError('The archive index could not be loaded.');
        }
      });

    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    updateUrl((params) => {
      for (const key of filterKeys) {
        if (filters[key] === defaultFilters[key]) {
          params.delete(key);
        } else {
          params.set(key, filters[key]);
        }
      }
    });
    queryVersion.current++;

    setLoadingMore(false);

    if (invalidCoordinates) {
      setLoading(false);

      return;
    }

    setLoading(true);
    setError('');
    let cancelled = false;

    const timeout = window.setTimeout(
      async () => {
        const response = await request({
          type: 'search',
          filters,
          offset: 0,
          limit: pageSize,
        });

        if (cancelled) {
          return;
        }

        setLoading(false);

        if (response.type === 'results') {
          setResult(response.results);
        } else {
          setError('The timeline could not be loaded.');
        }
      },
      filters.title ||
        filters.user ||
        filters.xmin ||
        filters.xmax ||
        filters.ymin ||
        filters.ymax
        ? 240
        : 0,
    );

    return () => {
      window.clearTimeout(timeout);
      cancelled = true;
    };
  }, [filters, invalidCoordinates, request, retry]);

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((previous) => ({
      ...previous,
      ...(key === 'location' && value === 'unknown' ? emptyCoordinateBounds : {}),
      [key]: value,
    }));
  };

  const setCoordinateBounds = useCallback((bounds: Partial<Record<CoordinateKey, string>>) => {
    setFilters((previous) => ({
      ...previous,
      ...bounds,
      location: '',
    }));
  }, []);

  const closePhoto = () => {
    photoVersion.current++;
    setSelection(null);
    updateUrl((params) => {
      params.delete('photo');
      params.delete('at');
    });
  };

  const loadMore = async () => {
    if (!result || loadingMore) {
      return;
    }

    const version = queryVersion.current;

    setLoadingMore(true);

    const response = await request({
      type: 'search',
      filters,
      offset: result.sessions.length,
      limit: pageSize,
    });

    if (queryVersion.current !== version) {
      return;
    }

    setLoadingMore(false);

    if (response.type === 'results') {
      setError('');
      setResult({
        ...response.results,
        sessions: [...result.sessions, ...response.results.sessions],
      });
    } else {
      setError('More sessions could not be loaded.');
    }
  };

  const clear = () => setFilters({ ...defaultFilters });
  const ready = manifest && result && !invalidCoordinates;
  const visibleSessions = ready ? result.sessions : [];
  let resultStatus = '';

  if (invalidCoordinates) {
    resultStatus = 'Check your coordinate range';
  } else if (loading) {
    resultStatus = 'Searching the archive…';
  } else if (result) {
    const sessions =
      number.format(result.total) + (result.total === 1 ? ' session' : ' sessions');

    const photos = number.format(result.photos) + (result.photos === 1 ? ' photo' : ' photos');

    resultStatus = sessions + ' · ' + photos;
  }

  return (
    <>
      <a className="skip-link" href="#timeline-heading">
        Skip to timeline
      </a>
      <header className="site-header">
        <div className="wrap header-inner">
          <a href="./" className="brand">
            <Boxes size={25} aria-hidden="true" />
            <span>
              KUBE <b>ARCHIVE</b>
            </span>
          </a>
          <a className="header-link" href={archiveRepo} target="_blank" rel="noreferrer">
            <Code2 size={17} /> <span>Source archive</span> <ArrowUpRight size={15} />
          </a>
        </div>
      </header>
      <Hero manifest={manifest} onPhoto={(id, year) => void openById(id, year)} />
      {photoError && (
        <div className="wrap photo-error" role="alert">
          {photoError}
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setPhotoError('');
              closePhoto();
            }}
          >
            Dismiss
          </button>
        </div>
      )}
      <main className="wrap archive">
        <div className="timeline-intro">
          <div>
            <p className="section-label">
              <CalendarDays size={15} /> Play sessions
            </p>
            <h2 id="timeline-heading" tabIndex={-1}>
              Photo timeline
            </h2>
            <p>
              Photos by the same player belong to a session when each gap is under 3 hours.
            </p>
          </div>
          <TextField
            select
            size="small"
            className="timeline-sort"
            label="Timeline order"
            value={filters.order}
            onChange={(event) =>
              setFilter('order', event.target.value === 'newest' ? 'newest' : 'oldest')
            }
          >
            <MenuItem value="oldest">Oldest first</MenuItem>
            <MenuItem value="newest">Newest first</MenuItem>
          </TextField>
        </div>
        <ArchiveFilters
          filters={filters}
          manifest={manifest}
          setFilter={setFilter}
          setCoordinateBounds={setCoordinateBounds}
          clear={clear}
        />
        <div className="results-bar">
          <span role="status">{resultStatus}</span>
          <span title="Archive dates are displayed in Europe/Paris">Paris time</span>
        </div>
        {error && (
          <div className="state-panel" role="alert">
            <p>{error}</p>
            <button className="button" onClick={() => setRetry(retry + 1)}>
              Try again
            </button>
          </div>
        )}
        {loading && !ready && !error && (
          <div className="state-panel loading-state">
            <Image size={26} />
            <p>Loading photos…</p>
          </div>
        )}
        {!loading && ready && result.total === 0 && !error && (
          <div className="state-panel">
            <SearchX size={29} />
            <h3>No matching photos</h3>
            <p>Try a different title, player, year, or coordinate range.</p>
            <button className="button" onClick={clear}>
              Reset filters
            </button>
          </div>
        )}
        <div className={loading ? 'timeline searching' : 'timeline'} aria-busy={loading}>
          {manifest &&
            visibleSessions.map((session, index) => {
              const month = archiveDate(session.start, 'month');

              return (
                <Fragment key={session.id}>
                  {(index === 0 ||
                    archiveDate(visibleSessions[index - 1].start, 'month') !== month) && (
                    <h3 className="month">
                      <span />
                      {month}
                    </h3>
                  )}
                  <SessionCard
                    key={session.photos.map(([id]) => id).join(',')}
                    session={session}
                    player={manifest.players[session.user]}
                    onPlayer={() => {
                      setFilter('user', 'muxxu:' + session.user);
                      document.getElementById('timeline-heading')?.focus();
                    }}
                    onPhoto={(id) => showPhoto(session, id)}
                  />
                </Fragment>
              );
            })}
        </div>
        {ready && !loading && result.sessions.length < result.total && (
          <div className="pagination">
            <button
              type="button"
              className="button"
              disabled={loadingMore}
              onClick={() => void loadMore()}
            >
              <ChevronDown size={18} />{' '}
              {loadingMore ? 'Loading sessions…' : 'Load more sessions'}
            </button>
            <span>
              Showing {number.format(result.sessions.length)} of {number.format(result.total)}{' '}
              sessions
            </span>
          </div>
        )}
      </main>
      <footer className="site-footer">
        <div className="wrap">
          <span>
            <Boxes size={21} /> Kube Photo Archive
          </span>
          <nav className="footer-links" aria-label="Project credits">
            <a href={archiveRepo} target="_blank" rel="noreferrer">
              Photos preserved by TheToto <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <a href="https://github.com/Zenoo" target="_blank" rel="noreferrer">
              Built by Zenoo <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <a href="https://github.com/Zenoo/kube-timeline-archive" target="_blank" rel="noreferrer">
              Timeline source <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </nav>
        </div>
      </footer>
      {selection && manifest && (
        <PhotoDialog
          session={selection.session}
          player={manifest.players[selection.session.user]}
          photoId={selection.id}
          onClose={closePhoto}
          onNavigate={(id) => showPhoto(selection.session, id)}
        />
      )}
    </>
  );
};
