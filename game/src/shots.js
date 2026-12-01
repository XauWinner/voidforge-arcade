// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by an autopilot, so the frame is
// what a short game really looks like and the same seed always gives the same frame.
// The play pilot aims at the nearest enemy and keeps its distance from threats; the end
// pilot fires wildly and walks into the swarm, so it scores a little and then dies, as a
// careless player does.

import { FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 60;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;

/** The nearest live enemy to the player, or null when the arena is empty. */
function nearestEnemy(state) {
  let best = null;
  let bestDist = Infinity;
  for (const enemy of state.enemies) {
    if (!enemy.active) continue;
    const dist = Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = enemy;
    }
  }
  return best;
}

/** The nearest hostile bullet to the player, or null when none is close. */
function nearestThreat(state) {
  let best = null;
  let bestDist = Infinity;
  for (const bullet of state.bullets) {
    if (!bullet.active || bullet.friendly) continue;
    const dist = Math.hypot(bullet.x - state.player.x, bullet.y - state.player.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = bullet;
    }
  }
  return { bullet: best, dist: bestDist };
}

/** A good pilot: aim at the nearest enemy with a little lead, flee what is close. */
export function goodPilot(state) {
  const player = state.player;
  const enemy = nearestEnemy(state);
  let aimX = player.x;
  let aimY = player.y - 100;
  if (enemy !== null) {
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    const lead = dist / PLAYER.bulletSpeed;
    aimX = enemy.x + enemy.vx * lead;
    aimY = enemy.y + enemy.vy * lead;
  }
  let mx = 0;
  let my = 0;
  // Flee the nearest enemy or bullet when it is too close.
  const threat = nearestThreat(state);
  if (threat.bullet !== null && threat.dist < 140) {
    mx += (player.x - threat.bullet.x) / threat.dist;
    my += (player.y - threat.bullet.y) / threat.dist;
  }
  if (enemy !== null) {
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    if (dist < 170) {
      mx += (player.x - enemy.x) / dist;
      my += (player.y - enemy.y) / dist;
    }
  }
  // Drift back toward the centre so the pilot never camps a corner.
  const cx = FIELD.width / 2 - player.x;
  const cy = FIELD.height / 2 - player.y;
  const centreDist = Math.hypot(cx, cy);
  if (centreDist > 320) {
    mx += (cx / centreDist) * 0.6;
    my += (cy / centreDist) * 0.6;
  }
  // Chase a nearby power-up.
  for (const item of state.powerups) {
    if (!item.active) continue;
    const dist = Math.hypot(item.x - player.x, item.y - player.y);
    if (dist < 240) {
      mx += ((item.x - player.x) / dist) * 0.8;
      my += ((item.y - player.y) / dist) * 0.8;
    }
  }
  const length = Math.hypot(mx, my);
  if (length > 1) {
    mx /= length;
    my /= length;
  }
  return { mx, my, aimX, aimY, firing: enemy !== null };
}

/** A careless pilot: fires with a wild aim error and walks straight at the nearest
 * enemy, so it scores a few kills before the swarm catches it. */
export function carelessPilot(state, stepIndex) {
  const player = state.player;
  const enemy = nearestEnemy(state);
  const t = stepIndex * SAMPLE;
  const aimError = 220 * Math.sin(t * 1.7);
  let aimX = player.x;
  let aimY = player.y - 100;
  let mx = Math.cos(t * 0.5) * 0.25;
  let my = Math.sin(t * 0.5) * 0.25;
  if (enemy !== null) {
    aimX = enemy.x + aimError;
    aimY = enemy.y + aimError * 0.6;
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    mx = ((enemy.x - player.x) / dist) * 0.5;
    my = ((enemy.y - player.y) / dist) * 0.5;
  }
  return { mx, my, aimX, aimY, firing: enemy !== null };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { mx: 0, my: 0, aimX: null, aimY: null, firing: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const pilot = name === 'end' ? carelessPilot : goodPilot;
  for (let index = 0; index < limit / STEP; index += 1) {
    const input = pilot(world.state, index);
    if (world.step(STEP, input, false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
