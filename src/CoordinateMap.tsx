import {
  useEffect, useRef, useState,
} from 'react';
import Button from '@mui/material/Button';
import {
  CRS,
  latLngBounds,
  map,
  rectangle,
  tileLayer,
  type LatLng,
  type LatLngBounds,
  type LeafletMouseEvent,
  type Map as LeafletMap,
  type Rectangle,
} from 'leaflet';
import {
  Focus, Scan, SquareDashedMousePointer,
} from 'lucide-react';
import type { CoordinateKey } from './archive';
import 'leaflet/dist/leaflet.css';

type Bounds = Record<CoordinateKey, string>;
type MapMode = 'pan' | 'first' | 'second';

const heatmapUrl = 'https://thetoto.github.io/kube-photos-heatmap/';

const world = latLngBounds([
  [-18536, -9528],
  [11752, 18744],
]);

const crs = {
  ...CRS.Simple,
  scale: (zoom: number) => 2 ** (zoom - 6),
  zoom: (scale: number) => Math.log2(scale) + 6,
};

const selectionStyle = {
  color: '#b88afb',
  weight: 2,
  fillOpacity: 0.26,
  interactive: false,
};

const transparentTile =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const selectionBounds = (xmin: number, xmax: number, ymin: number, ymax: number) =>
  latLngBounds([
    [-ymax - 1, xmin],
    [-ymin, xmax + 1],
  ]);

const cornerBounds = (a: LatLng, b: LatLng) => {
  const x = [Math.floor(a.lng), Math.floor(b.lng)];
  const y = [Math.floor(-a.lat), Math.floor(-b.lat)];

  return selectionBounds(Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y));
};

const toFilter = (bounds: LatLngBounds): Bounds => ({
  xmin: String(Math.floor(bounds.getWest())),
  xmax: String(Math.ceil(bounds.getEast()) - 1),
  ymin: String(Math.floor(-bounds.getNorth())),
  ymax: String(Math.ceil(-bounds.getSouth()) - 1),
});

export const CoordinateMap = ({
  xmin,
  xmax,
  ymin,
  ymax,
  onSelect,
}: Bounds & { onSelect: (bounds: Bounds) => void }) => {
  const container = useRef<HTMLDivElement>(null);
  const position = useRef<HTMLSpanElement>(null);
  const instance = useRef<LeafletMap | null>(null);
  const selection = useRef<Rectangle | null>(null);
  const preview = useRef<Rectangle | null>(null);
  const firstCorner = useRef<LatLng | null>(null);
  const drawing = useRef(false);
  const firstView = useRef(true);
  const [mode, setMode] = useState<MapMode>('pan');
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    const element = container.current;
    const coordinates = position.current;

    if (!element || !coordinates) {
      return;
    }

    const leaflet = map(element, {
      crs,
      minZoom: -2,
      maxZoom: 13,
      zoomSnap: 0.25,
      maxBounds: world.pad(0.15),
      attributionControl: false,
      scrollWheelZoom: true,
      wheelPxPerZoomLevel: 100,
    });

    instance.current = leaflet;
    firstView.current = true;
    leaflet.setView([-0.5, 0.5], 2.5);

    const currentSelection = rectangle(world, selectionStyle);

    const draft = rectangle(world, {
      ...selectionStyle,
      dashArray: '5 5',
    });

    selection.current = currentSelection;
    preview.current = draft;

    const controller = new AbortController();

    fetch(new URL('kube-map-tiles.json', document.baseURI), { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Tile index unavailable');
        }

        const data = (await response.json()) as Record<string, string[]>;

        const tiles = Object.fromEntries(
          Object.entries(data).map(([zoom, keys]) => [zoom, new Set(keys)]),
        );

        const layer = tileLayer('', {
          bounds: world,
          minZoom: -2,
          maxZoom: 13,
          minNativeZoom: 0,
          maxNativeZoom: 7,
          noWrap: true,
          errorTileUrl: transparentTile,
        });

        layer.getTileUrl = ({
          x, y, z,
        }) => {
          if (!tiles[z]?.has(x + '_' + y)) {
            return transparentTile;
          }

          return (
            heatmapUrl + 'output_images/zoom_level_' + z + '/chunk_' + x + '_' + y + '.png'
          );
        };

        layer.on('tileerror', () => setTileError(true));

        if (!controller.signal.aborted) {
          layer.addTo(leaflet);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setTileError(true);
        }
      });

    leaflet.on('mousemove', ({ latlng }: LeafletMouseEvent) => {
      coordinates.textContent =
        '[' + Math.floor(latlng.lng) + '] [' + Math.floor(-latlng.lat) + ']';

      if (firstCorner.current) {
        draft.setBounds(cornerBounds(firstCorner.current, latlng)).addTo(leaflet);
      }
    });
    leaflet.on('mouseout', () => {
      coordinates.textContent = '';
    });
    leaflet.on('click', ({ latlng }: LeafletMouseEvent) => {
      if (!drawing.current) {
        return;
      }

      if (!firstCorner.current) {
        firstCorner.current = latlng;
        draft.setBounds(cornerBounds(latlng, latlng)).addTo(leaflet);
        setMode('second');

        return;
      }

      onSelect(toFilter(cornerBounds(firstCorner.current, latlng)));
      firstCorner.current = null;
      drawing.current = false;
      draft.remove();
      setMode('pan');
    });

    const resize = new ResizeObserver(() => leaflet.invalidateSize({ pan: false }));

    resize.observe(element);

    return () => {
      controller.abort();
      resize.disconnect();
      leaflet.remove();
      instance.current = null;
      firstCorner.current = null;
      drawing.current = false;
    };
  }, [onSelect]);

  useEffect(() => {
    const leaflet = instance.current;
    const area = selection.current;

    if (!leaflet || !area) {
      return;
    }

    const bounds = [xmin, xmax, ymin, ymax];
    const shouldFit = firstView.current;

    firstView.current = false;

    if (
      bounds.some((value) => !value || !Number.isSafeInteger(Number(value))) ||
      Number(xmin) > Number(xmax) ||
      Number(ymin) > Number(ymax)
    ) {
      area.remove();

      return;
    }

    const selected = selectionBounds(Number(xmin), Number(xmax), Number(ymin), Number(ymax));

    area.setBounds(selected);
    area.addTo(leaflet);

    if (shouldFit && world.intersects(selected)) {
      leaflet.fitBounds(selected, {
        padding: [20, 20],
        maxZoom: 10,
        animate: false,
      });
    }
  }, [xmin, xmax, ymin, ymax, onSelect]);

  const toggleDraw = () => {
    drawing.current = !drawing.current;
    firstCorner.current = null;
    preview.current?.remove();
    setMode(drawing.current ? 'first' : 'pan');
  };

  let instruction =
    'Pan and zoom to a region, then use the visible area or select two corners.';

  if (mode === 'first') {
    instruction = 'Select the first corner of your area on the map.';
  } else if (mode === 'second') {
    instruction = 'Select the opposite corner to apply the filter.';
  }

  return (
    <div className="coordinate-map">
      <div className="map-toolbar">
        <Button
          size="small"
          variant={mode === 'pan' ? 'outlined' : 'contained'}
          startIcon={<SquareDashedMousePointer size={16} />}
          aria-pressed={mode !== 'pan'}
          onClick={toggleDraw}
        >
          {mode === 'pan' ? 'Draw area' : 'Cancel drawing'}
        </Button>
        <Button
          size="small"
          variant="outlined"
          startIcon={<Scan size={16} />}
          onClick={() => {
            const leaflet = instance.current;

            if (leaflet) {
              if (drawing.current) {
                toggleDraw();
              }

              onSelect(toFilter(leaflet.getBounds()));
            }
          }}
        >
          Use visible area
        </Button>
        <Button
          size="small"
          startIcon={<Focus size={16} />}
          onClick={() => instance.current?.fitBounds(world, { padding: [12, 12] })}
        >
          Fit world
        </Button>
      </div>
      <div className={mode === 'pan' ? 'map-surface' : 'map-surface map-drawing'}>
        <div
          ref={container}
          className="leaflet-container"
          role="region"
          aria-label="Kube world map"
        />
        <span ref={position} className="map-position mono" aria-hidden="true" />
      </div>
      <div className="map-footer">
        <p role="status">
          {tileError
            ? 'Some terrain tiles could not load. Area selection still works.'
            : instruction}
        </p>
        <a href={heatmapUrl} target="_blank" rel="noreferrer">
          Map by TheToto · Kube world archive
        </a>
      </div>
    </div>
  );
};
