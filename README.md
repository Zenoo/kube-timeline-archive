# Kube Photo Archive

Browse the original Kube photos by play session and jump to a year or month. Search by title, player name, Muxxu ID, Twinoid ID, or inclusive X and Y boundaries. The site runs entirely on GitHub Pages.

The archive groups consecutive photos from the same Muxxu account when their timestamps are less than three hours apart. It calculates sessions before filtering and assigns each session to its starting year. Times use Europe/Paris. For ambiguous local times when the clocks move back, the build uses the earlier occurrence.

Use the coordinate map to draw a rectangle or filter to the visible area. The map uses the original
world tiles from [TheToto’s Kube photo heatmap](https://thetoto.github.io/kube-photos-heatmap/).
The coordinate fields also accept exact bounds, including coordinates beyond the mapped terrain.

[TheToto’s original archive](https://github.com/TheToto/kube-photos-archive) provides the photo metadata and WebP files. The index includes records with no archived image and records with unknown coordinates.

## Run locally

Requires Node.js 24 and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm archive
pnpm dev
```

Run `pnpm lint` to check the LaBrute ESLint conventions or `pnpm lint:fix` to apply automatic fixes.

`pnpm archive` reads a pinned Git tree and downloads its metadata without checking out the photo files. It writes the generated index to `public/data`. `pnpm build` produces the static site in `dist`. The GitHub Actions workflow rebuilds and publishes it to GitHub Pages on pushes to `main`.
