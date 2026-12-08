// Floodlight Derby II — Tactics Night. An original 11-v-11 arcade soccer
// match: you manage AND control Neon Vale vs Ember City over two halves
// (sides swap at half-time), with formations, pressing tactics, skill moves,
// crosses, fouls, cards, offside, substitutions and a live xG model.
export const W = 1280;
export const H = 720;
export const STEP = 1 / 60;
// Pitch rectangle in canvas coordinates; goals sit on the left/right lines.
export const PITCH = { x: 74, y: 118, w: 1132, h: 452 };
export const GOAL_HALF = 58;
export const MATCH_MINUTES = 90;
export const DEFAULT_MATCH_SECONDS = 240; // 4 real minutes = 90 match minutes
export const BEST_KEY = 'floodlight-derby2-best';

// Formation homes are [fx, fy]: fx = fraction from your OWN goal toward the
// goal you attack, fy = fraction across the pitch. Mirroring fx handles the
// half-time side swap for both teams.
export const FORMATIONS = {
  '4-3-3': [[.04,.5],[.17,.13],[.13,.38],[.13,.62],[.17,.87],[.31,.5],[.42,.3],[.5,.58],[.6,.14],[.64,.5],[.6,.86]],
  '4-4-2': [[.04,.5],[.17,.13],[.13,.38],[.13,.62],[.17,.87],[.38,.14],[.34,.4],[.34,.6],[.38,.86],[.62,.38],[.62,.62]],
  '3-5-2': [[.04,.5],[.15,.25],[.12,.5],[.15,.75],[.34,.1],[.3,.35],[.42,.5],[.3,.65],[.34,.9],[.62,.4],[.62,.6]],
  '5-3-2': [[.04,.5],[.2,.09],[.13,.3],[.11,.5],[.13,.7],[.2,.91],[.36,.3],[.32,.52],[.36,.74],[.6,.4],[.6,.6]],
};
export const FORMATION_ORDER = ['4-3-3', '4-4-2', '3-5-2', '5-3-2'];
export const TACTICS = ['Balanced', 'High Press', 'Counter', 'Park the Bus'];
export const WEATHERS = ['Rain', 'Clear', 'Fog', 'Sleet'];

function squad(rows) {
  // [name, role, number, pace, shoot, pass, tackle] — ratings 55..95
  return rows.map(([name, role, num, pace, shoot, pass, tackle]) =>
    ({ name, role, num, pace, shoot, pass, tackle }));
}

export const TEAMS = [
  {
    id: 0, name: 'Neon Vale', short: 'VALE', formation: '4-3-3',
    kit: '#17c9ec', kitDark: '#0a6d94', trim: '#eaffff', shorts: '#0a2e4a',
    skin: ['#f2c79b', '#c98a5a', '#8a5a34', '#f7d7ae'],
    players: squad([
      ['Milo Hart', 'GK', 1, 62, 40, 78, 70], ['Jonas Pyke', 'LB', 3, 84, 58, 76, 80],
      ['Ruben Sol', 'CB', 4, 70, 55, 72, 88], ['Tomas Rey', 'CB', 5, 68, 60, 74, 90],
      ['Kian Frost', 'RB', 2, 88, 62, 78, 79], ['Elio Marchetti', 'DM', 6, 74, 66, 88, 85],
      ['Noah Quill', 'CM', 8, 80, 74, 90, 76], ['Santi Verde', 'AM', 10, 90, 84, 92, 64],
      ['Luca Brine', 'LW', 11, 94, 82, 85, 58], ['Andre Voss', 'ST', 9, 86, 93, 76, 62],
      ['Felix Marlowe', 'RW', 7, 92, 85, 84, 60],
    ]),
    bench: squad([
      ['Ivo Strand', 'GK', 13, 60, 38, 74, 68], ['Dario Penn', 'CB', 15, 72, 52, 70, 86],
      ['Milo Kade', 'CM', 16, 82, 72, 86, 74], ['Theo Lark', 'LW', 17, 95, 80, 82, 55],
      ['Rune Halden', 'ST', 19, 84, 89, 72, 60],
    ]),
  },
  {
    id: 1, name: 'Ember City', short: 'EMBER', formation: '4-4-2',
    kit: '#e83a4a', kitDark: '#8f1626', trim: '#ffe9c9', shorts: '#2a0a12',
    skin: ['#c98a5a', '#f2c79b', '#6e4525', '#e8b98a'],
    players: squad([
      ['Oskar Lindt', 'GK', 1, 64, 42, 76, 72], ['Petr Havel', 'LB', 3, 82, 60, 74, 82],
      ['Dario Kovac', 'CB', 4, 69, 58, 70, 91], ['Emil Brandt', 'CB', 5, 71, 62, 73, 89],
      ['Yusuf Ade', 'RB', 2, 90, 64, 77, 80], ['Marco Ilves', 'LM', 11, 89, 78, 83, 66],
      ['Henrik Dahl', 'CM', 6, 76, 70, 86, 86], ['Ilya Sorin', 'CM', 8, 81, 80, 88, 78],
      ['Bruno Serra', 'RM', 7, 91, 81, 82, 63], ['Viktor Ash', 'ST', 9, 87, 92, 74, 65],
      ['Rafael Orso', 'ST', 10, 85, 90, 82, 61],
    ]),
    bench: squad([
      ['Nils Ferro', 'GK', 12, 61, 40, 72, 69], ['Cato Lind', 'CB', 14, 70, 54, 71, 87],
      ['Sven Okafor', 'CM', 18, 83, 74, 85, 77], ['Pavel Rurik', 'RW', 20, 93, 79, 80, 57],
      ['Jonas Vale', 'ST', 21, 83, 88, 73, 59],
    ]),
  },
];

export const DIFFICULTIES = [
  { name: 'Amateur', oppSpeed: 0.85, oppPress: 0.65, oppShot: 0.72, gk: 0.78, react: 0.55 },
  { name: 'Pro', oppSpeed: 0.97, oppPress: 1.0, oppShot: 1.0, gk: 1.0, react: 0.8 },
  { name: 'Legend', oppSpeed: 1.09, oppPress: 1.4, oppShot: 1.28, gk: 1.22, react: 1.05 },
];

export const COMMENTARY = {
  kickoff: ['Under the floodlights, the derby is alive!', 'A wall of noise greets the first whistle.'],
  pass: ['Neat triangles in midfield.', 'Vale keep it moving, one touch at a time.', 'Ember shift across as one.'],
  through: ['Threaded through the eye of a needle!', 'The pass splits the back line open!'],
  cross: ['Whipped in from the flank!', 'The cross hangs in the floodlights…'],
  skill: ['He drops a shoulder and he is GONE!', 'Filthy footwork — the crowd loved that!'],
  shot: ['He lets fly!', 'Struck with real venom!', 'The crowd rises as one!'],
  save: ['What a stop! The keeper spreads himself huge.', 'Denied! Fingertips round the post.'],
  tackle: ['Crunching challenge, and the ball breaks loose!', 'Won back with a perfectly timed tackle.'],
  foul: ['The referee reaches for a card…', 'That one was late — free kick.'],
  offside: ['Flag up! He went a fraction early.', 'Offside — the line held its nerve.'],
  goal: ['GOAL! The away end is bouncing!', 'Buried into the corner — no chance for the keeper!'],
  wide: ['Whistles past the post.', 'Dragged just wide of the upright.'],
  out: ['Out for a throw, both benches barking orders.', 'The linesman flags — reset and go again.'],
  sub: ['Fresh legs coming on.', 'The board goes up — a change is made.'],
  half: ['Half-time in the derby.', 'They swap ends and go again.'],
};
