// Matches with friends. Leave both as null for a game against the computer only.
//   MATCH   one shared match for the whole site, no server needed: the first player's browser runs it and the others connect to it.
//           Give every copy of the game its own name here, or two sites would share one match.
//   SERVER  many matches at once on a Cloudflare server: '' = same address as the game, or 'https://hadudu.YOUR-NAME.workers.dev'
export const MATCH = 'hadudu-6f62a39258';
export const SERVER = null;
