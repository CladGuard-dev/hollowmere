/*
 * The sites that may show the game (/play) in a frame of theirs. Add a portal here, and nowhere else.
 * Each is an origin: https://host, or https://*.host for all its subdomains (which does not include host itself).
 * A browser checks every page above the game, so a portal that serves uploads from a second domain needs both.
 */
export const EMBED_ORIGINS = [
  'https://gamejolt.com',
  'https://*.gamejolt.com',
  // uploaded games run from these two, inside gamejolt.com
  'https://gamejolt.net',
  'https://serve.gamejolt.net',
];
