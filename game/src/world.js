// VOIDFORGE rules and state, with no drawing and no browser in it: the player's ship,
// waves of enemies, bullets, collisions, combo score, lives and power-ups. step() advances
// one fixed step and returns what happened as bit flags, so the caller can react without
// the world knowing about screens or sound. Nothing here allocates after createWorld
// returns: every list is a fixed pool, reused. All randomness comes from the seeded
// generator, so the same seed always plays the same game.

import {
  COMBO, ENEMY, ENEMY_BULLET, FIELD, LIVES, PARTICLE, PLAYER, POWERUP, WAVE,
} from './config.js';
import { randomAngle, randomPick } from './random.js';

export const KIND_DRONE = 'drone';
export const KIND_WEAVER = 'weaver';
export const KIND_SPITTER = 'spitter';
export const KIND_SPLITTER = 'splitter';
export const KIND_BOSS = 'boss';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE_CLEAR = 8;
export const EVENT_POWERUP = 16;
export const EVENT_BOSS = 32;
export const EVENT_SHOOT = 64;

const POOL_BULLETS = 160;
const POOL_ENEMIES = 48;
const POOL_POWERUPS = 12;
const POOL_POPUPS = 24;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function overlaps(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  const r = ar + br;
  return dx * dx + dy * dy < r * r;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, angle: -Math.PI / 2,
    fireTimer: 0, invulnerable: 0, spreadTimer: 0, rapidTimer: 0, shield: false,
  };
  const bullets = [];
  for (let index = 0; index < POOL_BULLETS; index += 1) {
    bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 0, friendly: true });
  }
  const enemies = [];
  for (let index = 0; index < POOL_ENEMIES; index += 1) {
    enemies.push({
      active: false, kind: KIND_DRONE, x: 0, y: 0, vx: 0, vy: 0, hp: 1, maxHp: 1,
      radius: 14, score: 50, age: 0, shootTimer: 0, burstTimer: 0, wobble: 0,
    });
  }
  const powerups = [];
  for (let index = 0; index < POOL_POWERUPS; index += 1) {
    powerups.push({ active: false, kind: 'spread', x: 0, y: 0, life: 0 });
  }
  const particles = [];
  for (let index = 0; index < PARTICLE.max; index += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff' });
  }
  const popups = [];
  for (let index = 0; index < POOL_POPUPS; index += 1) {
    popups.push({ active: false, x: 0, y: 0, text: '', life: 0, color: '#ffffff' });
  }
  const stars = [];
  for (let index = 0; index < 90; index += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, size: 0.6 + random() * 1.8, twinkle: random() * Math.PI * 2 });
  }

  const state = {
    player, bullets, enemies, powerups, particles, popups, stars,
    score: 0, lives: LIVES, wave: 1, combo: 0, multiplier: 1, comboTimer: 0,
    kills: 0, elapsed: 0, waveState: 'fight', intermissionTimer: 0,
    spawnQueue: [], spawnTimer: 0, shake: 0, flash: 0, boss: null,
    shotsFired: 0, enemyShotsFired: 0, explosions: 0, powerupsTaken: 0,
  };

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.angle = -Math.PI / 2;
    player.fireTimer = 0;
    player.invulnerable = 0;
    player.spreadTimer = 0;
    player.rapidTimer = 0;
    player.shield = false;
    for (const bullet of bullets) bullet.active = false;
    for (const enemy of enemies) enemy.active = false;
    for (const powerup of powerups) powerup.active = false;
    for (const particle of particles) particle.active = false;
    for (const popup of popups) popup.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.combo = 0;
    state.multiplier = 1;
    state.comboTimer = 0;
    state.kills = 0;
    state.elapsed = 0;
    state.waveState = 'fight';
    state.intermissionTimer = 0;
    state.boss = null;
    state.shotsFired = 0;
    state.enemyShotsFired = 0;
    state.explosions = 0;
    state.powerupsTaken = 0;
    buildWaveQueue();
    state.spawnTimer = 1.0;
  }

  function freeBullet() {
    for (let index = 0; index < bullets.length; index += 1) if (!bullets[index].active) return bullets[index];
    return null;
  }

  function freeEnemy() {
    for (let index = 0; index < enemies.length; index += 1) if (!enemies[index].active) return enemies[index];
    return null;
  }

  function freePowerup() {
    for (let index = 0; index < powerups.length; index += 1) if (!powerups[index].active) return powerups[index];
    return null;
  }

  function freeParticle() {
    for (let index = 0; index < particles.length; index += 1) if (!particles[index].active) return particles[index];
    return particles[0];
  }

  function freePopup() {
    for (let index = 0; index < popups.length; index += 1) if (!popups[index].active) return popups[index];
    return popups[0];
  }

  function burst(x, y, color, count, speed) {
    for (let index = 0; index < count; index += 1) {
      const particle = freeParticle();
      const angle = randomAngle(random);
      const velocity = speed * (0.3 + random() * 0.7);
      particle.active = true;
      particle.x = x;
      particle.y = y;
      particle.vx = Math.cos(angle) * velocity;
      particle.vy = Math.sin(angle) * velocity;
      particle.maxLife = 0.4 + random() * 0.5;
      particle.life = particle.maxLife;
      particle.size = 1.5 + random() * 3;
      particle.color = color;
    }
  }

  function popup(x, y, text, color) {
    const item = freePopup();
    item.active = true;
    item.x = x;
    item.y = y;
    item.text = text;
    item.life = 1.0;
    item.color = color;
  }

  /** Which kinds may appear by this wave, weighted toward the cheap ones. */
  function waveKinds(wave) {
    const kinds = [KIND_DRONE, KIND_DRONE, KIND_DRONE];
    if (wave >= 2) kinds.push(KIND_WEAVER, KIND_WEAVER);
    if (wave >= 3) kinds.push(KIND_SPITTER);
    if (wave >= 4) kinds.push(KIND_SPLITTER);
    return kinds;
  }

  function buildWaveQueue() {
    const wave = state.wave;
    const queue = [];
    let budget = WAVE.baseBudget + WAVE.budgetPerWave * (wave - 1);
    const kinds = waveKinds(wave);
    while (budget > 0) {
      const kind = randomPick(random, kinds);
      const cost = ENEMY[kind].cost;
      if (cost > budget) break;
      queue.push(kind);
      budget -= cost;
    }
    if (wave % WAVE.bossEvery === 0) queue.push(KIND_BOSS);
    state.spawnQueue = queue;
  }

  function spawnPoint() {
    // An edge point at least 260px from the player, so nothing appears on top of them.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const edge = Math.floor(random() * 4);
      let x = 0;
      let y = 0;
      if (edge === 0) { x = random() * FIELD.width; y = -30; }
      else if (edge === 1) { x = FIELD.width + 30; y = random() * FIELD.height; }
      else if (edge === 2) { x = random() * FIELD.width; y = FIELD.height + 30; }
      else { x = -30; y = random() * FIELD.height; }
      if (distance(x, y, player.x, player.y) > 260) return { x, y };
    }
    return { x: 40, y: 40 };
  }

  function spawnEnemy(kind) {
    const enemy = freeEnemy();
    if (enemy === null) return null;
    const spec = ENEMY[kind];
    const point = spawnPoint();
    enemy.active = true;
    enemy.kind = kind;
    enemy.x = point.x;
    enemy.y = point.y;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.hp = kind === KIND_BOSS ? spec.hp + (state.wave / WAVE.bossEvery - 1) * 30 : spec.hp;
    enemy.maxHp = enemy.hp;
    enemy.radius = spec.radius;
    enemy.score = spec.score;
    enemy.age = 0;
    enemy.shootTimer = 1.2 + random() * 1.2;
    enemy.burstTimer = 2.5;
    enemy.wobble = random() * Math.PI * 2;
    if (kind === KIND_BOSS) {
      state.boss = enemy;
      enemy.x = FIELD.width / 2;
      enemy.y = -80;
    }
    return enemy;
  }

  function fireBullet(x, y, angle, speed, friendly, radius) {
    const bullet = freeBullet();
    if (bullet === null) return;
    bullet.active = true;
    bullet.x = x;
    bullet.y = y;
    bullet.vx = Math.cos(angle) * speed;
    bullet.vy = Math.sin(angle) * speed;
    bullet.radius = radius;
    bullet.friendly = friendly;
  }

  function playerFire() {
    const interval = player.rapidTimer > 0 ? PLAYER.fireInterval / 2 : PLAYER.fireInterval;
    if (player.fireTimer > 0) return 0;
    player.fireTimer = interval;
    const nose = PLAYER.radius + 6;
    const ox = player.x + Math.cos(player.angle) * nose;
    const oy = player.y + Math.sin(player.angle) * nose;
    if (player.spreadTimer > 0) {
      fireBullet(ox, oy, player.angle - 0.18, PLAYER.bulletSpeed, true, PLAYER.bulletRadius);
      fireBullet(ox, oy, player.angle, PLAYER.bulletSpeed, true, PLAYER.bulletRadius);
      fireBullet(ox, oy, player.angle + 0.18, PLAYER.bulletSpeed, true, PLAYER.bulletRadius);
    } else {
      fireBullet(ox, oy, player.angle, PLAYER.bulletSpeed, true, PLAYER.bulletRadius);
    }
    state.shotsFired += 1;
    return EVENT_SHOOT;
  }

  function dropPowerup(x, y) {
    if (random() > POWERUP.dropChance) return;
    const item = freePowerup();
    if (item === null) return;
    item.active = true;
    item.kind = randomPick(random, POWERUP.kinds);
    item.x = x;
    item.y = y;
    item.life = 9;
  }

  function applyPowerup(kind) {
    state.powerupsTaken += 1;
    if (kind === 'spread') {
      player.spreadTimer = POWERUP.duration;
      popup(player.x, player.y - 30, 'SPREAD SHOT!', '#ffd32a');
    } else if (kind === 'rapid') {
      player.rapidTimer = POWERUP.duration;
      popup(player.x, player.y - 30, 'RAPID FIRE!', '#4de3ff');
    } else if (kind === 'shield') {
      player.shield = true;
      popup(player.x, player.y - 30, 'SHIELD UP!', '#2ed573');
    } else if (kind === 'heart') {
      state.lives = Math.min(PLAYER.maxLives, state.lives + 1);
      popup(player.x, player.y - 30, '+1 LIFE!', '#ff5d73');
    }
  }

  function killEnemy(enemy, events) {
    enemy.active = false;
    state.kills += 1;
    state.combo += 1;
    state.comboTimer = COMBO.window;
    state.multiplier = Math.min(COMBO.max, state.combo);
    const gained = enemy.score * state.multiplier;
    state.score += gained;
    state.explosions += 1;
    burst(enemy.x, enemy.y, ENEMY[enemy.kind].color, enemy.kind === KIND_BOSS ? 60 : 16, 260);
    popup(enemy.x, enemy.y, `+${gained}`, state.multiplier > 1 ? '#ffd32a' : '#eef1ff');
    dropPowerup(enemy.x, enemy.y);
    if (enemy.kind === KIND_SPLITTER) {
      for (let index = 0; index < 2; index += 1) {
        const mini = spawnEnemy(KIND_DRONE);
        if (mini !== null) {
          mini.x = enemy.x + (index === 0 ? -24 : 24);
          mini.y = enemy.y;
        }
      }
    }
    if (enemy.kind === KIND_BOSS) state.boss = null;
    return events | EVENT_KILL;
  }

  function hurtPlayer(events) {
    if (player.shield) {
      player.shield = false;
      player.invulnerable = Math.max(player.invulnerable, 1.0);
      burst(player.x, player.y, '#2ed573', 20, 240);
      popup(player.x, player.y - 30, 'SHIELD DOWN', '#2ed573');
      return events | EVENT_HIT;
    }
    state.lives -= 1;
    state.combo = 0;
    state.multiplier = 1;
    state.comboTimer = 0;
    player.invulnerable = PLAYER.invulnerable;
    state.shake = 14;
    state.flash = 0.35;
    burst(player.x, player.y, '#ff4757', 30, 320);
    if (state.lives <= 0) return events | EVENT_HIT | EVENT_OVER;
    return events | EVENT_HIT;
  }

  function steerEnemy(enemy, dt) {
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const spec = ENEMY[enemy.kind];
    const speed = spec.speed * (1 + (state.wave - 1) * 0.03);
    if (enemy.kind === KIND_DRONE) {
      enemy.vx += (dx / dist) * speed * 3 * dt;
      enemy.vy += (dy / dist) * speed * 3 * dt;
    } else if (enemy.kind === KIND_WEAVER) {
      enemy.wobble += dt * 5;
      const px = -dy / dist;
      const py = dx / dist;
      const wobble = Math.sin(enemy.wobble) * 0.9;
      enemy.vx += ((dx / dist) + px * wobble) * speed * 3 * dt;
      enemy.vy += ((dy / dist) + py * wobble) * speed * 3 * dt;
    } else if (enemy.kind === KIND_SPITTER) {
      const want = 320;
      const toward = dist > want + 40 ? 1 : dist < want - 40 ? -1 : 0;
      enemy.vx += (dx / dist) * toward * speed * 2 * dt;
      enemy.vy += (dy / dist) * toward * speed * 2 * dt;
      enemy.vx += (-dy / dist) * Math.sin(enemy.age * 0.8) * speed * dt;
      enemy.vy += (dx / dist) * Math.sin(enemy.age * 0.8) * speed * dt;
    } else if (enemy.kind === KIND_SPLITTER) {
      enemy.vx += (dx / dist) * speed * 2 * dt;
      enemy.vy += (dy / dist) * speed * 2 * dt;
    } else if (enemy.kind === KIND_BOSS) {
      enemy.vx += (dx / dist) * speed * 2 * dt;
      enemy.vy += (dy / dist) * speed * 2 * dt;
    }
    const velocity = Math.hypot(enemy.vx, enemy.vy);
    if (velocity > speed) {
      enemy.vx = (enemy.vx / velocity) * speed;
      enemy.vy = (enemy.vy / velocity) * speed;
    }
    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
    // Bosses drift in from the top; the rest stay inside the arena.
    if (enemy.kind !== KIND_BOSS) {
      enemy.x = Math.min(FIELD.width + 40, Math.max(-40, enemy.x));
      enemy.y = Math.min(FIELD.height + 40, Math.max(-40, enemy.y));
    }
  }

  function enemyShoot(enemy, dt, events) {
    if (enemy.kind === KIND_SPITTER) {
      enemy.shootTimer -= dt;
      if (enemy.shootTimer <= 0 && distance(enemy.x, enemy.y, player.x, player.y) < 560) {
        enemy.shootTimer = 2.0 + random() * 0.8;
        const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
        fireBullet(enemy.x, enemy.y, angle, ENEMY_BULLET.speed, false, ENEMY_BULLET.radius);
        state.enemyShotsFired += 1;
      }
    } else if (enemy.kind === KIND_BOSS) {
      enemy.burstTimer -= dt;
      if (enemy.burstTimer <= 0) {
        enemy.burstTimer = 2.6;
        for (let index = 0; index < 10; index += 1) {
          fireBullet(enemy.x, enemy.y, (index / 10) * Math.PI * 2 + enemy.age, ENEMY_BULLET.speed * 0.8, false, ENEMY_BULLET.radius);
        }
        state.enemyShotsFired += 10;
      }
      enemy.shootTimer -= dt;
      if (enemy.shootTimer <= 0) {
        enemy.shootTimer = 1.4;
        const base = Math.atan2(player.y - enemy.y, player.x - enemy.x);
        for (const offset of [-0.22, 0, 0.22]) {
          fireBullet(enemy.x, enemy.y, base + offset, ENEMY_BULLET.speed * 1.15, false, ENEMY_BULLET.radius);
        }
        state.enemyShotsFired += 3;
      }
    }
    return events;
  }

  /**
   * One fixed step. `input` is {mx, my, aimX, aimY, firing}. With `harmless` set (the
   * title screen's backdrop) things drift but nothing shoots, scores or dies.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);

    if (player.fireTimer > 0) player.fireTimer -= dt;
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.spreadTimer > 0) player.spreadTimer -= dt;
    if (player.rapidTimer > 0) player.rapidTimer -= dt;

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }

    // --- player movement and aim ---
    const px = player.x + input.mx * PLAYER.speed * dt;
    const py = player.y + input.my * PLAYER.speed * dt;
    player.x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, px));
    player.y = Math.min(FIELD.height - PLAYER.radius, Math.max(PLAYER.radius, py));
    if (input.aimX !== null && input.aimY !== null) {
      player.angle = Math.atan2(input.aimY - player.y, input.aimX - player.x);
    }
    if ((input.mx !== 0 || input.my !== 0) && random() < 0.35) {
      const particle = freeParticle();
      particle.active = true;
      particle.x = player.x - input.mx * PLAYER.radius;
      particle.y = player.y - input.my * PLAYER.radius;
      particle.vx = -input.mx * 60 + (random() - 0.5) * 40;
      particle.vy = -input.my * 60 + (random() - 0.5) * 40;
      particle.maxLife = 0.35;
      particle.life = particle.maxLife;
      particle.size = 2;
      particle.color = '#4de3ff';
    }
    if (!harmless && input.firing) events |= playerFire();

    // --- wave flow ---
    if (!harmless && state.waveState === 'fight') {
      if (state.spawnQueue.length > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          const kind = state.spawnQueue.shift();
          const spawned = spawnEnemy(kind);
          if (spawned !== null && kind === KIND_BOSS) events |= EVENT_BOSS;
          state.spawnTimer = Math.max(WAVE.spawnIntervalMin, WAVE.spawnInterval - state.wave * 0.04);
        }
      } else {
        let anyAlive = false;
        for (const enemy of enemies) if (enemy.active) { anyAlive = true; break; }
        if (!anyAlive) {
          const bonus = WAVE.clearBonus * state.wave;
          state.score += bonus;
          popup(FIELD.width / 2, FIELD.height / 2 - 60, `WAVE ${state.wave} CLEAR  +${bonus}`, '#ffd32a');
          // A hostile bullet fired a moment before the last kill must not
          // survive the breather: it would keep flying through the
          // 3 s intermission and hit a player with nothing left to dodge.
          // Friendly bullets are harmless here (no enemies remain) and
          // may fly out on their own.
          for (const bullet of bullets) {
            if (bullet.active && !bullet.friendly) bullet.active = false;
          }
          state.waveState = 'intermission';
          state.intermissionTimer = WAVE.intermission;
          events |= EVENT_WAVE_CLEAR;
        }
      }
    } else if (!harmless && state.waveState === 'intermission') {
      state.intermissionTimer -= dt;
      if (state.intermissionTimer <= 0) {
        state.wave += 1;
        state.waveState = 'fight';
        buildWaveQueue();
        state.spawnTimer = 0.8;
      }
    }

    // --- enemies ---
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      enemy.age += dt;
      steerEnemy(enemy, dt);
      if (!harmless) events = enemyShoot(enemy, dt, events);
      // Contact with the player hurts (and destroys) the enemy.
      if (!harmless && player.invulnerable === 0 && overlaps(enemy.x, enemy.y, enemy.radius, player.x, player.y, PLAYER.radius)) {
        events = killEnemy(enemy, events);
        events = hurtPlayer(events);
        if (events & EVENT_OVER) return events;
      }
    }

    // --- bullets ---
    for (const bullet of bullets) {
      if (!bullet.active) continue;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) {
        bullet.active = false;
        continue;
      }
      if (bullet.friendly) {
        for (const enemy of enemies) {
          if (!enemy.active) continue;
          if (overlaps(bullet.x, bullet.y, bullet.radius, enemy.x, enemy.y, enemy.radius)) {
            bullet.active = false;
            enemy.hp -= 1;
            burst(bullet.x, bullet.y, '#ffe66d', 4, 160);
            if (enemy.hp <= 0) events = killEnemy(enemy, events);
            break;
          }
        }
      } else if (!harmless && player.invulnerable === 0 && overlaps(bullet.x, bullet.y, bullet.radius, player.x, player.y, PLAYER.radius)) {
        bullet.active = false;
        events = hurtPlayer(events);
        if (events & EVENT_OVER) return events;
      }
    }

    // --- power-ups ---
    for (const item of powerups) {
      if (!item.active) continue;
      item.life -= dt;
      item.y += POWERUP.fallSpeed * dt * 0.4;
      if (item.life <= 0 || item.y > FIELD.height + 20) { item.active = false; continue; }
      if (!harmless && overlaps(item.x, item.y, POWERUP.radius, player.x, player.y, PLAYER.radius)) {
        item.active = false;
        applyPowerup(item.kind);
        events |= EVENT_POWERUP;
      }
    }

    // --- particles and popups ---
    for (const particle of particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) { particle.active = false; continue; }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.98;
      particle.vy *= 0.98;
    }
    for (const item of popups) {
      if (!item.active) continue;
      item.life -= dt;
      item.y -= 34 * dt;
      if (item.life <= 0) item.active = false;
    }

    return events;
  }

  reset();
  return { state, reset, step };
}
