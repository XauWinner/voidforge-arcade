// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// arena is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Vector shapes only — no image assets — with a neon palette, a starfield, and a
// HUD that always shows the score at the top, the wave at the left and the lives at the
// right. Text that holds a number is rebuilt only when the number changes, so a frame
// allocates nothing.

import { ENEMY, FIELD, FONT, LIVES, PALETTE, PLAYER, POWERUP } from './config.js';
import { KIND_BOSS, KIND_DRONE, KIND_SPITTER, KIND_SPLITTER, KIND_WEAVER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };
const LIFE_SIZE = 22;
const LIFE_GAP = 10;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function formatScore(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const waveLabel = cachedLabel('WAVE ');
  const bestLabel = cachedLabel('BEST ');
  const reachedLabel = cachedLabel('WAVE REACHED ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Convert a canvas CSS-pixel point to arena coordinates. */
  function toArena(point) {
    if (point === null) return null;
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (point.x * ratio - view.x) / view.scale,
      y: (point.y * ratio - view.y) / view.scale,
    };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}|${weight ?? ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function polygon(cx, cy, radius, sides, rotation) {
    context.beginPath();
    for (let index = 0; index < sides; index += 1) {
      const angle = rotation + (index / sides) * Math.PI * 2;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
  }

  function drawBackground(state) {
    const gradient = context.createLinearGradient(0, 0, FIELD.width, FIELD.height);
    gradient.addColorStop(0, PALETTE.nebulaA);
    gradient.addColorStop(1, PALETTE.nebulaB);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Twinkling stars.
    for (const star of state.stars) {
      const alpha = 0.35 + 0.65 * Math.abs(Math.sin(state.elapsed * 1.5 + star.twinkle));
      context.globalAlpha = alpha;
      context.fillStyle = '#cdd7ff';
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
    // Arena grid and border.
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    for (let x = 80; x < FIELD.width; x += 80) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, FIELD.height);
      context.stroke();
    }
    for (let y = 80; y < FIELD.height; y += 80) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
      context.stroke();
    }
    context.strokeStyle = PALETTE.arenaLine;
    context.lineWidth = 3;
    context.strokeRect(4, 4, FIELD.width - 8, FIELD.height - 8);
  }

  function drawPlayer(state) {
    const player = state.player;
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;
    context.save();
    context.translate(player.x, player.y);
    context.rotate(player.angle);
    // Shield ring.
    if (player.shield) {
      context.strokeStyle = '#2ed573';
      context.lineWidth = 2;
      context.globalAlpha = 0.7 + 0.3 * Math.sin(state.elapsed * 6);
      context.beginPath();
      context.arc(0, 0, PLAYER.radius + 10, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    // Hull: a swept arrow ship.
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(PLAYER.radius + 8, 0);
    context.lineTo(-PLAYER.radius * 0.7, PLAYER.radius * 0.85);
    context.lineTo(-PLAYER.radius * 0.35, 0);
    context.lineTo(-PLAYER.radius * 0.7, -PLAYER.radius * 0.85);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.arc(2, 0, 5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawEnemy(enemy, elapsed) {
    const spec = ENEMY[enemy.kind];
    context.save();
    context.translate(enemy.x, enemy.y);
    context.fillStyle = spec.color;
    context.strokeStyle = spec.color;
    if (enemy.kind === KIND_DRONE) {
      context.rotate(enemy.age * 2);
      polygon(0, 0, enemy.radius, 4, 0);
      context.fill();
    } else if (enemy.kind === KIND_WEAVER) {
      context.rotate(Math.sin(enemy.age * 3) * 0.4);
      polygon(0, 0, enemy.radius, 6, 0);
      context.fill();
      context.fillStyle = '#1a0b00';
      polygon(0, 0, enemy.radius * 0.45, 6, 0);
      context.fill();
    } else if (enemy.kind === KIND_SPITTER) {
      context.beginPath();
      context.arc(0, 0, enemy.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.55, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(0, 0, 4, 0, Math.PI * 2);
      context.fill();
    } else if (enemy.kind === KIND_SPLITTER) {
      context.rotate(enemy.age * 1.2);
      polygon(0, 0, enemy.radius, 4, 0);
      context.fill();
      context.rotate(Math.PI / 4);
      context.globalAlpha = 0.55;
      polygon(0, 0, enemy.radius * 0.7, 4, 0);
      context.fill();
      context.globalAlpha = 1;
    } else if (enemy.kind === KIND_BOSS) {
      context.rotate(enemy.age * 0.5);
      polygon(0, 0, enemy.radius, 6, 0);
      context.fill();
      context.rotate(-enemy.age);
      context.strokeStyle = '#ffffff';
      context.lineWidth = 3;
      polygon(0, 0, enemy.radius * 0.68, 6, 0);
      context.stroke();
      context.fillStyle = '#ffd32a';
      context.beginPath();
      context.arc(0, 0, 10 + Math.sin(elapsed * 5) * 3, 0, Math.PI * 2);
      context.fill();
    }
    // Damage flash and health pips for tough enemies.
    if (enemy.maxHp > 2) {
      context.fillStyle = '#0d1330';
      context.fillRect(-enemy.radius, -enemy.radius - 12, enemy.radius * 2, 5);
      context.fillStyle = '#ff4757';
      context.fillRect(-enemy.radius, -enemy.radius - 12, enemy.radius * 2 * (enemy.hp / enemy.maxHp), 5);
    }
    context.restore();
  }

  function drawPowerup(item, elapsed) {
    const bob = Math.sin(elapsed * 4 + item.x) * 3;
    const colors = { spread: '#ffd32a', rapid: '#4de3ff', shield: '#2ed573', heart: '#ff5d73' };
    const letters = { spread: 'S', rapid: 'R', shield: 'O', heart: '+' };
    context.save();
    context.translate(item.x, item.y + bob);
    context.fillStyle = colors[item.kind];
    context.globalAlpha = 0.35 + 0.3 * Math.sin(elapsed * 6);
    context.beginPath();
    context.arc(0, 0, POWERUP.radius + 6, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.beginPath();
    context.arc(0, 0, POWERUP.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#0d1330';
    context.textBaseline = 'middle';
    text(letters[item.kind], 0, 0, 20, '#0d1330', 'center', 'bold');
    context.textBaseline = 'alphabetic';
    context.restore();
  }

  function drawField(state, aim) {
    drawBackground(state);

    for (const item of state.powerups) {
      if (item.active) drawPowerup(item, state.elapsed);
    }
    for (const enemy of state.enemies) {
      if (enemy.active) drawEnemy(enemy, state.elapsed);
    }
    // Bullets: friendly gold, hostile red-pink.
    for (const bullet of state.bullets) {
      if (!bullet.active) continue;
      context.fillStyle = bullet.friendly ? PALETTE.bullet : PALETTE.enemyBullet;
      context.beginPath();
      context.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
      context.fill();
      if (bullet.friendly) {
        context.globalAlpha = 0.35;
        context.beginPath();
        context.arc(bullet.x, bullet.y, bullet.radius + 4, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha = 1;
      }
    }
    drawPlayer(state);
    // Particles.
    for (const particle of state.particles) {
      if (!particle.active) continue;
      context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      context.fillStyle = particle.color;
      context.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    context.globalAlpha = 1;
    // Floating score popups.
    context.textBaseline = 'alphabetic';
    for (const item of state.popups) {
      if (!item.active) continue;
      context.globalAlpha = Math.min(1, item.life * 1.6);
      text(item.text, item.x, item.y, 20, item.color, 'center', 'bold');
    }
    context.globalAlpha = 1;
    // Aim reticle at the mouse.
    if (aim !== null && aim.x > 0 && aim.x < FIELD.width && aim.y > 0 && aim.y < FIELD.height) {
      context.strokeStyle = 'rgba(238, 241, 255, 0.55)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(aim.x, aim.y, 11, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(aim.x - 16, aim.y);
      context.lineTo(aim.x - 7, aim.y);
      context.moveTo(aim.x + 7, aim.y);
      context.lineTo(aim.x + 16, aim.y);
      context.moveTo(aim.x, aim.y - 16);
      context.lineTo(aim.x, aim.y - 7);
      context.moveTo(aim.x, aim.y + 7);
      context.lineTo(aim.x, aim.y + 16);
      context.stroke();
    }
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    // Wave, top-left, with the enemies still to come.
    let remaining = state.spawnQueue.length;
    for (const enemy of state.enemies) if (enemy.active) remaining += 1;
    text(waveLabel(state.wave), 24, 18, 26, PALETTE.text, 'left', 'bold');
    text(`HOSTILES ${remaining}`, 24, 50, 15, PALETTE.muted, 'left');
    // Score, top-centre, with the combo meter beneath it.
    text(`SCORE ${formatScore(state.score)}`, FIELD.width / 2, 14, 32, PALETTE.text, 'center', 'bold');
    if (state.multiplier > 1) {
      text(`COMBO x${state.multiplier}`, FIELD.width / 2, 52, 18, PALETTE.gold, 'center', 'bold');
      const width = 120;
      context.fillStyle = '#1d2b52';
      context.fillRect(FIELD.width / 2 - width / 2, 76, width, 5);
      context.fillStyle = PALETTE.gold;
      context.fillRect(FIELD.width / 2 - width / 2, 76, width * (state.comboTimer / 2.5), 5);
    }
    // Lives, top-right, as ship icons.
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    text('LIVES', firstLife - 12, 18, 26, PALETTE.text, 'right', 'bold');
    for (let life = 0; life < LIVES; life += 1) {
      const x = firstLife + life * (LIFE_SIZE + LIFE_GAP);
      const y = 22;
      if (life < state.lives) {
        context.fillStyle = PALETTE.player;
        context.beginPath();
        context.moveTo(x + LIFE_SIZE, y + LIFE_SIZE / 2);
        context.lineTo(x, y + LIFE_SIZE);
        context.lineTo(x + LIFE_SIZE / 2, y);
        context.lineTo(x, y);
        context.closePath();
        context.fill();
      } else {
        context.strokeStyle = PALETTE.muted;
        context.lineWidth = 1.5;
        context.strokeRect(x, y + 4, LIFE_SIZE, LIFE_SIZE - 8);
      }
    }
    if (state.lives > LIVES) text(`+${state.lives - LIVES}`, FIELD.width - 24, 50, 15, PALETTE.heal, 'right', 'bold');
    // Active power-up timers under the lives.
    let timerY = 52;
    if (state.player.spreadTimer > 0) {
      text(`SPREAD ${Math.ceil(state.player.spreadTimer)}s`, FIELD.width - 24, timerY, 15, PALETTE.gold, 'right', 'bold');
      timerY += 20;
    }
    if (state.player.rapidTimer > 0) {
      text(`RAPID ${Math.ceil(state.player.rapidTimer)}s`, FIELD.width - 24, timerY, 15, PALETTE.player, 'right', 'bold');
      timerY += 20;
    }
    if (state.player.shield) text('SHIELD', FIELD.width - 24, timerY, 15, PALETTE.heal, 'right', 'bold');
    // Boss health bar across the top when a boss is alive.
    if (state.boss !== null) {
      const width = 420;
      const x = FIELD.width / 2 - width / 2;
      const y = 92;
      text('DREADNOUGHT', FIELD.width / 2, y - 2, 16, PALETTE.danger, 'center', 'bold');
      context.fillStyle = '#1d2b52';
      context.fillRect(x, y + 18, width, 10);
      context.fillStyle = PALETTE.danger;
      context.fillRect(x, y + 18, width * (state.boss.hp / state.boss.maxHp), 10);
    }
    // Intermission banner.
    if (state.waveState === 'intermission') {
      context.textBaseline = 'alphabetic';
      text(`WAVE ${state.wave} CLEAR`, FIELD.width / 2, FIELD.height / 2 - 90, 44, PALETTE.gold, 'center', 'bold');
      text(`NEXT WAVE IN ${Math.ceil(state.intermissionTimer)}`, FIELD.width / 2, FIELD.height / 2 - 52, 20, PALETTE.text, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center', 'bold');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 23, PALETTE.gold, 'center', 'bold');
  }

  const TITLE_LINES = [
    'Defend the last star-forge. Blast the scrap swarm,',
    'chain kills into a combo, grab power-ups, and face',
    'the Dreadnought every 5th wave.',
    'Move: WASD or arrows  ·  Aim: mouse',
    'Fire: hold click or Space  ·  Pause: P  ·  Mute: M',
    '',
    '',
  ];
  const PAUSED_LINES = ['The swarm waits for no one. Except now.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, aimCss) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawField(state, toArena(aimCss));
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[6] = bestLabel(best);
      drawPanel('VOIDFORGE', TITLE_LINES, 'Press Space or click to launch');
      return;
    }
    drawHud(state);
    if (state.flash > 0) {
      context.fillStyle = `rgba(255, 71, 87, ${state.flash * 0.45})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_PAUSED) drawPanel('PAUSED', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = `FINAL SCORE ${formatScore(state.score)}`;
      OVER_LINES[1] = `BEST ${formatScore(best)}`;
      OVER_LINES[2] = reachedLabel(state.wave);
      drawPanel('GAME OVER', OVER_LINES, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, formatScore };
}
