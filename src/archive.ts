export const archiveCommit = '351baca7456b597bff64a4c3a4266927755634db';
export const archiveRepo = 'https://github.com/TheToto/kube-photos-archive';
export const imageBase =
  'https://raw.githubusercontent.com/TheToto/kube-photos-archive/' +
  archiveCommit +
  '/photos/';

export type Photo = [
  id: number,
  time: number,
  title: string,
  x: number | null,
  y: number | null,
  missing?: 1,
];
export type Session = { user: string; photos: Photo[] };
export type Player = { names: string[]; twinoid: string[] };
export type Month = { month: number; start: number; sessions: number; photos: number };
export type Year = { year: number; sessions: number; photos: number; months: Month[] };
export type FeaturedPhoto = { photo: Photo; year: number };
export type Manifest = {
  players: Record<string, Player>;
  years: Year[];
  photos: number;
  sessions: number;
  images: number;
  featured: FeaturedPhoto[];
};
export type SessionMatch = {
  user: string;
  id: number;
  start: number;
  end: number;
  year: number;
  total: number;
  photos: Photo[];
};
export type CoordinateKey = 'xmin' | 'xmax' | 'ymin' | 'ymax';
export type Filters = Record<CoordinateKey, string> & {
  title: string;
  user: string;
  period: string;
  location: '' | 'unknown';
  order: 'oldest' | 'newest';
};
export type Results = { sessions: SessionMatch[]; total: number; photos: number };
export type TimelineRequest = { id: number } & (
  | { type: 'search'; filters: Filters; offset: number; limit: number }
  | { type: 'photo'; year: number; photo: number }
);
export type TimelineResponse = { id: number } & (
  | { type: 'results'; results: Results }
  | { type: 'photo'; session: SessionMatch | null }
  | { type: 'error' }
);
