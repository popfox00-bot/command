// A league's badge for a Sports card's top right corner: its short name on a small shield in its colours. Drawn here in
// CSS (league.css), not the leagues' own logos.
import { css, el } from './dom.js';

css(new URL('./league.css', import.meta.url));

/** Each league's short name and colours: [label, background, text]. */
export const BADGES = {
  nfl: ['NFL', '#013369', '#fff'], nba: ['NBA', '#1d428a', '#fff'], nhl: ['NHL', '#111', '#fff'], mlb: ['MLB', '#041e42', '#fff'],
  mls: ['MLS', '#2a2a5a', '#fff'], wnba: ['WNBA', '#ff6f20', '#fff'], ncaaf: ['NCAA', '#2a6ebb', '#fff'], ncaab: ['NCAA', '#2a6ebb', '#fff'],
  epl: ['EPL', '#3d195b', '#fff'],
};
/** The league a Sports cache key or game belongs to ('nfl:den' → 'nfl'). */
export const leagueOf = (keyOrGame) => (typeof keyOrGame === 'string' ? keyOrGame.split(':')[0] : keyOrGame?.league ?? '');
/** The badge for `league` (a key of BADGES), or null for one it doesn't know. */
export function leagueBadge(league, { small = false } = {}) {
  const b = BADGES[String(league ?? '').toLowerCase()]; if (!b) return null;
  return el('span', { class: `league-badge league-${league}${small ? ' small' : ''}`, style: { background: b[1], color: b[2] }, title: b[0], 'aria-label': b[0], text: b[0] });
}
