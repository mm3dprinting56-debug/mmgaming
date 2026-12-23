import { GameCentreStore, StationId } from '../types/models';

/**
 * Presentation-only metadata. Names, descriptions, stations and prices
 * always come from the store; this file only adds visuals per game id.
 */
export type SceneId =
  | 'sunset-city'
  | 'urban-traffic'
  | 'olympus-fire'
  | 'skyline-web'
  | 'arena-lights'
  | 'sunset-drift'
  | 'euro-highway'
  | 'circuit-smoke'
  | 'quarry-sand';

export interface GameMedia {
  video: string;
  poster: string;
  scene: SceneId;
  drift: 'a' | 'b' | 'c';
  atmosphere: string;
  highlights: string[];
  glow: string;
}

const base = '/media/games';

export const GAME_MEDIA: Record<string, GameMedia> = {
  'gta-6': {
    video: `${base}/gta-6.mp4`, poster: `${base}/gta-6.jpg`, scene: 'sunset-city', drift: 'a',
    atmosphere: 'Sunset city, palm-lined avenues and neon at dusk.',
    highlights: ['Flagship PS5 screen', '4K HDR display', 'Open-world city'],
    glow: 'rgba(236,36,143,0.55)',
  },
  'gta-5': {
    video: `${base}/gta-5.mp4`, poster: `${base}/gta-5.jpg`, scene: 'urban-traffic', drift: 'b',
    atmosphere: 'Bright Los Santos streets, highway traffic and coastal heat.',
    highlights: ['Story mode and freeroam', 'Open-world action', 'Shared PS4 station'],
    glow: 'rgba(34,197,94,0.45)',
  },
  'god-of-war-3': {
    video: `${base}/god-of-war-3.mp4`, poster: `${base}/god-of-war-3.jpg`, scene: 'olympus-fire', drift: 'c',
    atmosphere: 'Storm clouds, burning temples and ancient Greek ruins.',
    highlights: ['Remastered edition', 'Mythic combat', 'Shared PS4 station'],
    glow: 'rgba(255,90,40,0.55)',
  },
  'spider-man-3': {
    video: `${base}/spider-man-3.mp4`, poster: `${base}/spider-man-3.jpg`, scene: 'skyline-web', drift: 'c',
    atmosphere: 'Glass towers, rooftops and long web-swinging arcs.',
    highlights: ['Web-swinging traversal', 'City skyline action', 'Shared PS4 station'],
    glow: 'rgba(59,130,246,0.55)',
  },
  'wwe-2025': {
    video: `${base}/wwe-2025.mp4`, poster: `${base}/wwe-2025.jpg`, scene: 'arena-lights', drift: 'a',
    atmosphere: 'A packed arena, moving spotlights and the ring lit up.',
    highlights: ['Multiplayer wrestling', 'Championship arena', 'Shared PS4 station'],
    glow: 'rgba(245,158,11,0.5)',
  },
  'forza-horizon': {
    video: `${base}/forza-horizon.mp4`, poster: `${base}/forza-horizon.jpg`, scene: 'sunset-drift', drift: 'b',
    atmosphere: 'Coastal sunset roads, fast tracking shots and drift smoke.',
    highlights: ['Steering wheel and pedals', 'Force-feedback racing', 'PC racing rig'],
    glow: 'rgba(255,106,43,0.55)',
  },
  'euro-truck-simulator-2': {
    video: `${base}/euro-truck-simulator-2.mp4`, poster: `${base}/euro-truck-simulator-2.jpg`, scene: 'euro-highway', drift: 'b',
    atmosphere: 'Mountain roads, bridges and long European freight runs.',
    highlights: ['Wheel and pedal setup', 'Long-haul driving', 'PC racing rig'],
    glow: 'rgba(14,165,233,0.5)',
  },
  'assetto-corsa': {
    video: `${base}/assetto-corsa.mp4`, poster: `${base}/assetto-corsa.jpg`, scene: 'circuit-smoke', drift: 'a',
    atmosphere: 'A real circuit, GT cars and hard cornering.',
    highlights: ['Force-feedback wheel', 'Motorsport track sim', 'PC racing rig'],
    glow: 'rgba(225,29,72,0.55)',
  },
  'jcb-sand-game': {
    video: `${base}/jcb-sand-game.mp4`, poster: `${base}/jcb-sand-game.jpg`, scene: 'quarry-sand', drift: 'a',
    atmosphere: 'A sand quarry, a yellow excavator and falling sand.',
    highlights: ['Excavation and loading', 'Heavy-equipment controls', 'Dedicated JCB station'],
    glow: 'rgba(245,158,11,0.55)',
  },
};

export function getGameMedia(gameId: string): GameMedia | null {
  return GAME_MEDIA[gameId] ?? null;
}

export function getPosterUrl(store: GameCentreStore, gameId: string): string {
  const poster = store.posters
    .filter((p) => p.gameId === gameId && p.enabled)
    .sort((a, b) => a.order - b.order)[0];
  return poster?.imagePath || GAME_MEDIA[gameId]?.poster || '';
}

export interface StationTheme {
  title: string;
  tagline: string;
  /** Contrast-safe accents for labels over light customer surfaces. */
  accent: string;
  /** Brighter accents for cinematic dark image and video layers. */
  cinemaAccent: string;
  glow: string;
}

export const STATION_THEME: Record<StationId, StationTheme> = {
  ps5: { title: 'PS5 Gaming Zone', tagline: '4K open-world on the flagship screen.', accent: '#a91562', cinemaAccent: '#ff74bb', glow: 'rgba(224,51,143,0.55)' },
  ps4: { title: 'PS4 Gaming Zone', tagline: 'Four blockbuster games, one PS4.', accent: '#254db5', cinemaAccent: '#8fb0ff', glow: 'rgba(59,107,255,0.55)' },
  system: { title: 'PC Racing Simulator', tagline: 'Wheel, pedals and three driving sims.', accent: '#9a3d14', cinemaAccent: '#ff9a66', glow: 'rgba(255,106,43,0.55)' },
  'jcb-sand': { title: 'JCB Sand Simulator', tagline: 'Dig, load and haul in a sand quarry.', accent: '#805500', cinemaAccent: '#ffd166', glow: 'rgba(245,165,36,0.55)' },
};
