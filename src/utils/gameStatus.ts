import { Game } from '../types/models';

export function isGameComingSoon(game: Pick<Game, 'comingSoon' | 'status'>): boolean {
  return game.comingSoon ?? (game.status === 'Coming soon');
}

export function isGameBookable(
  game: Pick<Game, 'enabled' | 'status' | 'comingSoon' | 'archived'>
): boolean {
  return (
    game.enabled &&
    !game.archived &&
    game.status !== 'Hidden' &&
    !isGameComingSoon(game)
  );
}
