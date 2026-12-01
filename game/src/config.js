// VOIDFORGE — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical arena; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 340,
  fireInterval: 0.16,
  bulletSpeed: 720,
  bulletRadius: 5,
  invulnerable: 2.0,
  maxLives: 5,
};

export const LIVES = 3;

/** Wave budget: each wave may spend this many spawn points, growing with the wave. */
export const WAVE = {
  baseBudget: 6,
  budgetPerWave: 4,
  spawnInterval: 0.9,
  spawnIntervalMin: 0.32,
  clearBonus: 100,
  intermission: 3.0,
  bossEvery: 5,
};

/** Enemy kinds: cost in wave budget, health, speed, radius, score, behaviour. */
export const ENEMY = {
  drone:    { cost: 1, hp: 1, speed: 120, radius: 14, score: 50,  color: '#ff5d73' },
  weaver:   { cost: 2, hp: 2, speed: 150, radius: 15, score: 75,  color: '#ff9f43' },
  spitter:  { cost: 3, hp: 2, speed: 95,  radius: 17, score: 100, color: '#c56cf0' },
  splitter: { cost: 3, hp: 3, speed: 85,  radius: 22, score: 150, color: '#2ed573' },
  boss:     { cost: 0, hp: 60, speed: 55, radius: 52, score: 1000, color: '#ff4757' },
};

export const ENEMY_BULLET = { speed: 230, radius: 6 };

export const COMBO = {
  window: 2.5,
  max: 8,
};

export const POWERUP = {
  dropChance: 0.12,
  /** Weighted drop table: extra lives are rare, the rest keep the fight going. */
  kinds: ['spread', 'spread', 'spread', 'rapid', 'rapid', 'rapid', 'shield', 'shield', 'heart'],
  duration: 12,
  radius: 14,
  fallSpeed: 60,
};

export const PARTICLE = { max: 400 };

export const PALETTE = {
  backdrop: '#070a18',
  nebulaA: '#131a3a',
  nebulaB: '#241239',
  arenaLine: '#1d2b52',
  grid: '#121a38',
  player: '#4de3ff',
  playerCore: '#e8fbff',
  bullet: '#ffe66d',
  enemyBullet: '#ff6b81',
  panel: '#0d1330',
  panelEdge: '#2b3a6e',
  text: '#eef1ff',
  muted: '#93a0c9',
  gold: '#ffd32a',
  danger: '#ff4757',
  heal: '#2ed573',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'voidforge.best';
