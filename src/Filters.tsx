import {
  CalendarDays,
  ChevronDown,
  Crosshair,
  RotateCcw,
  Search,
  SlidersHorizontal,
  UserRound,
} from 'lucide-react';
import {
  useId, useMemo, useState,
} from 'react';
import type { Filters, Manifest } from './archive';
import {
  coordinateError, coordinateKeys, playerMatches,
} from './timeline';

const monthName = new Intl.DateTimeFormat('en', {
  month: 'long',
  timeZone: 'UTC',
});

export const ArchiveFilters = ({
  filters,
  manifest,
  setFilter,
  clear,
}: {
  filters: Filters;
  manifest: Manifest | null;
  setFilter: <K extends keyof Filters>(key: K, value: Filters[K]) => void;
  clear: () => void;
}) => {
  const [coordsOpen, setCoordsOpen] = useState(coordinateKeys.some((key) => filters[key]));
  const inputList = useId();
  const active = coordinateKeys.filter((key) => filters[key]).length;
  const error = coordinateError(filters);

  const suggestions = useMemo(() => {
    if (!manifest || filters.user.trim().length < 2) {
      return [];
    }

    return [
      ...new Set(
        Object.entries(manifest.players)
          .filter(([id, player]) => playerMatches(id, player, filters.user))
          .map(([, player]) => player.names[0]),
      ),
    ].slice(0, 8);
  }, [filters.user, manifest]);

  return (
    <section className="filters" aria-label="Timeline filters">
      <div className="filter-heading">
        <span>
          <SlidersHorizontal size={17} /> Filters
        </span>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            clear();
            setCoordsOpen(false);
          }}
        >
          <RotateCcw size={14} /> Reset filters
        </button>
      </div>
      <div className="filter-grid">
        <label className="field">
          <span>Photo title</span>
          <span className="input-shell">
            <Search size={17} />
            <input
              type="search"
              value={filters.title}
              placeholder="Search photo titles"
              onChange={(event) => setFilter('title', event.target.value)}
            />
          </span>
        </label>
        <label className="field">
          <span>Player</span>
          <span className="input-shell">
            <UserRound size={17} />
            <input
              type="search"
              list={inputList}
              value={filters.user}
              placeholder="Username, Muxxu or Twinoid ID"
              onChange={(event) => setFilter('user', event.target.value)}
            />
          </span>
          <datalist id={inputList}>
            {suggestions.map((name) => (
              <option value={name} key={name} />
            ))}
          </datalist>
        </label>
        <label className="field">
          <span id="session-date-label">Session date</span>
          <span className="input-shell">
            <CalendarDays size={17} />
            <select
              aria-labelledby="session-date-label"
              value={filters.period}
              onChange={(event) => setFilter('period', event.target.value)}
            >
              <option value="">All years</option>
              {manifest?.years.map(({ year, months }) => (
                <optgroup label={String(year)} key={year}>
                  <option value={year}>All of {year}</option>
                  {months.map(({ month }) => (
                    <option value={year + '-' + month} key={month}>
                      {monthName.format(Date.UTC(year, month - 1))} {year}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown className="select-chevron" size={15} />
          </span>
        </label>
        <button
          type="button"
          className="button coordinate-toggle"
          aria-expanded={coordsOpen}
          aria-controls="coordinate-fields"
          onClick={() => setCoordsOpen(!coordsOpen)}
        >
          <Crosshair size={17} /> Coordinates{' '}
          {active > 0 && <span className="active-count">{active}</span>}{' '}
          <ChevronDown size={15} />
        </button>
      </div>
      {coordsOpen && (
        <div className="coordinate-fields" id="coordinate-fields">
          <div className="coordinate-grid">
            {coordinateKeys.map((key) => (
              <label className="field" key={key}>
                <span>
                  {key[0].toUpperCase()} {key.endsWith('min') ? 'minimum' : 'maximum'}
                </span>
                <input
                  className="coordinate-input"
                  value={filters[key]}
                  placeholder="Any"
                  aria-invalid={Boolean(error)}
                  aria-describedby="coordinate-help"
                  onChange={(event) => setFilter(key, event.target.value.trim())}
                />
              </label>
            ))}
          </div>
          <p className={error ? 'field-error' : 'field-help'} id="coordinate-help">
            {error || 'Bounds are inclusive. Leave a field blank for an open range.'}
          </p>
        </div>
      )}
    </section>
  );
};
