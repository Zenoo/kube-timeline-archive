import Autocomplete, { type AutocompleteRenderInputParams } from '@mui/material/Autocomplete';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import {
  ChevronDown, Crosshair, RotateCcw, Search, SlidersHorizontal,
} from 'lucide-react';
import {
  lazy, Suspense, useMemo, useState,
} from 'react';
import type {
  CoordinateKey, Filters, Manifest, Player,
} from './archive';
import {
  coordinateError, coordinateKeys, emptyCoordinateBounds, playerMatches,
} from './timeline';

const CoordinateMap = lazy(() =>
  import('./CoordinateMap').then(({ CoordinateMap: Map }) => ({
    default: Map,
  })),
);

type PlayerOption = Player & { id: string };
type Period = { value: string; label: string; group: string };

const allYears = {
  value: '',
  label: 'All years',
  group: '',
};

const monthName = new Intl.DateTimeFormat('en', {
  month: 'long',
  timeZone: 'UTC',
});

const playerLabel = (player: PlayerOption | string) =>
  typeof player === 'string' ? player : player.names[0] || 'Unknown player';

const PlayerTags = ({ player }: { player: PlayerOption }) => (
  <span className="player-identity">
    <strong>{playerLabel(player)}</strong>
    {player.twinoid.map((id) => (
      <Chip
        key={id}
        size="small"
        className="player-id twin-id"
        label={'T#' + id}
        title={'Twinoid ID ' + id}
      />
    ))}
    <Chip
      size="small"
      className="player-id muxxu-id"
      label={'M#' + player.id}
      title={'Muxxu ID ' + player.id}
    />
  </span>
);

const PlayerFilter = ({
  players,
  query,
  onChange,
}: {
  players: PlayerOption[];
  query: string;
  onChange: (value: string) => void;
}) => {
  const [editing, setEditing] = useState(false);
  const selected = editing ? null : players.find((player) => 'muxxu:' + player.id === query);

  return (
    <Autocomplete
      freeSolo
      forcePopupIcon
      openOnFocus
      size="small"
      options={players}
      value={selected ?? null}
      inputValue={selected ? '' : query}
      onBlur={() => setEditing(false)}
      onInputChange={(_event, value, reason) => {
        if (reason === 'input') {
          setEditing(true);
          onChange(value);
        } else if (reason === 'clear') {
          setEditing(false);
          onChange('');
        }
      }}
      onChange={(_event, player) => {
        setEditing(false);

        if (typeof player === 'string') {
          onChange(player);
        } else {
          onChange(player ? 'muxxu:' + player.id : '');
        }
      }}
      getOptionLabel={playerLabel}
      getOptionKey={(player) => (typeof player === 'string' ? player : player.id)}
      filterOptions={(options, { inputValue }) =>
        options.filter((player) => playerMatches(player.id, player, inputValue)).slice(0, 20)
      }
      renderOption={({ key, ...optionProps }, player) => (
        <li key={key} {...optionProps}>
          <PlayerTags player={player} />
        </li>
      )}
      renderValue={(player, getItemProps) =>
        typeof player === 'string' ? (
          player
        ) : (
          <span {...getItemProps()}>
            <PlayerTags player={player} />
          </span>
        )
      }
      renderInput={(params: AutocompleteRenderInputParams) => (
        <TextField
          {...params}
          label="Player"
          placeholder={selected ? undefined : 'Name or ID'}
          slotProps={{
            ...params.slotProps,
            inputLabel: {
              ...params.slotProps.inputLabel,
              shrink: true,
            },
          }}
        />
      )}
    />
  );
};

export const ArchiveFilters = ({
  filters,
  manifest,
  setFilter,
  clear,
  setCoordinateBounds,
}: {
  filters: Filters;
  manifest: Manifest | null;
  setFilter: <K extends keyof Filters>(key: K, value: Filters[K]) => void;
  clear: () => void;
  setCoordinateBounds: (bounds: Partial<Record<CoordinateKey, string>>) => void;
}) => {
  const [coordsOpen, setCoordsOpen] = useState(coordinateKeys.some((key) => filters[key]));
  const active = coordinateKeys.filter((key) => filters[key]).length;
  const error = coordinateError(filters);

  const players = useMemo(
    () =>
      Object.entries(manifest?.players ?? {})
        .map(([id, player]) => ({
          id,
          ...player,
        }))
        .sort((a, b) => playerLabel(a).localeCompare(playerLabel(b))),
    [manifest],
  );

  const periods = useMemo(() => {
    const options: Period[] = [allYears];

    for (const { year, months } of manifest?.years ?? []) {
      const group = String(year);

      options.push({
        value: group,
        label: 'All of ' + group,
        group,
      });

      for (const { month } of months) {
        const label = monthName.format(Date.UTC(year, month - 1)) + ' ' + group;

        options.push({
          value: year + '-' + month,
          label,
          group,
        });
      }
    }

    return options;
  }, [manifest]);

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
        <TextField
          label="Photo title"
          type="search"
          placeholder="Search photo titles"
          size="small"
          value={filters.title}
          onChange={(event) => setFilter('title', event.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={16} />
                </InputAdornment>
              ),
            },
          }}
        />
        <PlayerFilter
          players={players}
          query={filters.user}
          onChange={(value) => setFilter('user', value)}
        />
        <Autocomplete
          disableClearable
          openOnFocus
          size="small"
          options={periods}
          value={periods.find(({ value }) => value === filters.period) ?? allYears}
          groupBy={({ group }) => group}
          onChange={(_event, { value }) => setFilter('period', value)}
          renderInput={(params) => <TextField {...params} label="Session date" />}
        />
        <Button
          type="button"
          variant={coordsOpen ? 'contained' : 'outlined'}
          className="coordinate-toggle"
          aria-expanded={coordsOpen}
          aria-controls="coordinate-fields"
          onClick={() => setCoordsOpen(!coordsOpen)}
          startIcon={<Crosshair size={16} />}
          endIcon={<ChevronDown size={16} />}
        >
          Map area{' '}
          {active > 0 && (
            <span className="active-count" aria-label="Area filter active">
              ✓
            </span>
          )}
        </Button>
      </div>
      <FormControlLabel
        label="Photos without coordinates"
        slotProps={{ typography: { variant: 'body2' } }}
        control={(
          <Checkbox
            size="small"
            checked={filters.location === 'unknown'}
            onChange={(event) => setFilter('location', event.target.checked ? 'unknown' : '')}
          />
        )}
      />
      {coordsOpen && (
        <div className="coordinate-fields" id="coordinate-fields">
          <Suspense
            fallback={
              <p className="map-loading" role="status">
                Loading map…
              </p>
            }
          >
            <CoordinateMap
              xmin={filters.xmin}
              xmax={filters.xmax}
              ymin={filters.ymin}
              ymax={filters.ymax}
              onSelect={setCoordinateBounds}
            />
          </Suspense>
          <div className="coordinate-grid">
            {coordinateKeys.map((key) => (
              <TextField
                key={key}
                size="small"
                error={Boolean(error)}
                label={key[0].toUpperCase() + (key.endsWith('min') ? ' minimum' : ' maximum')}
                value={filters[key]}
                slotProps={{
                  htmlInput: { 'aria-describedby': 'coordinate-help' },
                  inputLabel: { shrink: true },
                }}
                onChange={(event) => setCoordinateBounds({ [key]: event.target.value.trim() })}
              />
            ))}
          </div>
          <div className="coordinate-summary">
            <p className={error ? 'field-error' : 'field-help'} id="coordinate-help">
              {error || 'Bounds are inclusive. Exact coordinates can also be entered above.'}
            </p>
            {active > 0 && (
              <button
                type="button"
                className="text-button"
                onClick={() => setCoordinateBounds(emptyCoordinateBounds)}
              >
                Clear area
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
