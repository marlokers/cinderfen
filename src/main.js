import { SoundEngine } from './audio.js';
import { WORLD_CONFIG } from './config.js';
import { FenHud } from './hud.js';
import { createInputController } from './input.js';
import { createRng } from './random.js';
import { WorldRenderer } from './render.js';
import { createStructure, updateStructures } from './structures.js';
import {
  craftItem,
  createPlayerState,
  eatFood,
  fuelNearbyFire,
  performPlayerAction,
  spawnDrop,
  updatePlayerSurvival,
} from './survival.js';
import { generateFenland, updateResourceRegrowth } from './terrain.js';
import { createThreat, seedInitialWildlife, updateThreats } from './threats.js';
import { createWeatherState, updateWeather } from './weather.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('sr-status');

const renderer = new WorldRenderer();
const hud = new FenHud();
const audio = new SoundEngine();

let viewW = window.innerWidth;
let viewH = window.innerHeight;

const WORLD_ZOOM = 1.18;

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

resizeCanvas();
window.addEventListener('resize', resizeCanvas);

function createGameWorld(seed = 2026) {
  const terrain = generateFenland(seed);
  const player = createPlayerState();
  const world = {
    seed,
    config: WORLD_CONFIG,
    rng: createRng(seed + 77),
    audio,
    terrain,
    player,
    structures: [],
    threats: [],
    bolts: [],
    drops: [],
    particles: [],
    floatingTexts: [],
    weather: createWeatherState(0.18, 1),
    screen: 'title',
    score: 0,
    elapsed: 0,
    shake: 0,
    spawnTimer: 4,
    gatheredCount: 0,
    builtCount: 0,
    defeatedCount: 0,
    craftDrawerOpen: false,
    banner: null,
    pointerWorld: { x: player.x + 80, y: player.y },
    camera: {
      x: player.x - viewW / 2,
      y: player.y - viewH / 2,
    },
    spawnParticle(spec) {
      if (this.particles.length > 260) return;
      this.particles.push({ ...spec, maxLife: spec.life });
    },
    addFloatingText(x, y, text, color) {
      let adjY = y;
      for (const existing of this.floatingTexts) {
        if (Math.hypot(existing.x - x, existing.y - adjY) < 28) {
          adjY -= 19;
        }
      }
      this.floatingTexts.push({ x, y: adjY, text, color, life: 1.05, maxLife: 1.05 });
    },
    addBanner(text, color) {
      this.banner = { text, color, timer: 4.5 };
      if (statusEl) statusEl.textContent = text;
    },
  };

  // Place a small dying hearth near spawn on title so the world immediately feels alive
  world.structures.push(createStructure('campfire', WORLD_CONFIG.centerX - 68, WORLD_CONFIG.centerY - 26, { fuel: 68 }));
  seedInitialWildlife(world);
  return world;
}

let world = createGameWorld(2026);

function dispatchHudAction(action) {
  audio.unlock();
  if (!action) return;

  if (action.type === 'startGame' || action.type === 'restartGame') {
    world = createGameWorld(action.type === 'restartGame' ? Math.floor(Date.now() % 100000) : 2026);
    world.screen = 'play';
    world.addBanner('DAY 1 · GATHER TIMBER & FLINT BEFORE DUSK', '#f5d996');
    return;
  }
  if (world.screen !== 'play') return;

  const p = world.player;
  if (action.type === 'equipWeapon') {
    p.buildMode = null;
    p.holdingTorch = false;
    p.activeTool = 'weapon';
  } else if (action.type === 'toggleTorch') {
    p.buildMode = null;
    if (p.torchFuel > 0) {
      p.holdingTorch = !p.holdingTorch;
      p.activeTool = p.holdingTorch ? 'torch' : 'weapon';
    } else {
      craftItem(world, 'torch');
    }
  } else if (action.type === 'eat') {
    eatFood(world);
  } else if (action.type === 'build') {
    p.buildMode = p.buildMode === action.kind ? null : action.kind;
  } else if (action.type === 'craft') {
    craftItem(world, action.kind);
  } else if (action.type === 'stoke') {
    fuelNearbyFire(world);
  } else if (action.type === 'toggleCraft') {
    world.craftDrawerOpen = !world.craftDrawerOpen;
  } else if (action.type === 'toggleMute') {
    audio.toggleMute();
  }
}

const input = createInputController(canvas, (cmd) => {
  audio.unlock();

  if (cmd.type === 'pointerDown') {
    const hudAction = hud.handleClick(cmd.x, cmd.y);
    if (hudAction) {
      dispatchHudAction(hudAction);
      return;
    }
    if (world.screen === 'title') {
      dispatchHudAction({ type: 'startGame' });
      return;
    }
    if (world.screen === 'play') {
      const wx = cmd.x / WORLD_ZOOM + world.camera.x;
      const wy = cmd.y / WORLD_ZOOM + world.camera.y;
      performPlayerAction(world, wx, wy);
    }
    return;
  }

  if (cmd.type === 'cancelBuild') {
    world.player.buildMode = null;
    return;
  }

  if (cmd.type === 'keydown') {
    if (world.screen === 'title' && (cmd.code === 'Enter' || cmd.code === 'Space')) {
      dispatchHudAction({ type: 'startGame' });
      return;
    }
    if (world.screen === 'gameover' && (cmd.code === 'Enter' || cmd.code === 'Space')) {
      dispatchHudAction({ type: 'restartGame' });
      return;
    }
    if (world.screen !== 'play') return;

    const map = {
      Digit1: { type: 'equipWeapon' },
      Digit2: { type: 'toggleTorch' },
      Digit3: { type: 'eat' },
      Digit4: { type: 'build', kind: 'campfire' },
      Digit5: { type: 'build', kind: 'barricade' },
      Digit6: { type: 'build', kind: 'snare' },
      Digit7: { type: 'build', kind: 'lantern' },
      Digit8: { type: 'build', kind: 'shelter' },
      KeyF: { type: 'craft', kind: 'spear' },
      KeyT: { type: 'craft', kind: 'torch' },
      KeyR: { type: 'craft', kind: 'ration' },
      KeyE: { type: 'stoke' },
      KeyC: { type: 'toggleCraft' },
      KeyM: { type: 'toggleMute' },
    };
    if (cmd.code === 'Escape') {
      world.player.buildMode = null;
      world.craftDrawerOpen = false;
      return;
    }
    if (cmd.code === 'Space') {
      performPlayerAction(world, world.pointerWorld.x, world.pointerWorld.y);
      return;
    }
    if (map[cmd.code]) {
      dispatchHudAction(map[cmd.code]);
    }
  }
});

function stepWorld(dt) {
  world.elapsed += dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 18);
  if (world.banner && world.banner.timer > 0) {
    world.banner.timer = Math.max(0, world.banner.timer - dt);
  }

  // Update pointer world position & subtle look-ahead camera so danger shows early
  const worldViewW = viewW / WORLD_ZOOM;
  const worldViewH = viewH / WORLD_ZOOM;
  const aimOffsetX = (input.mouseX / Math.max(1, viewW) - 0.5) * 2;
  const aimOffsetY = (input.mouseY / Math.max(1, viewH) - 0.5) * 2;
  const targetCamX = Math.max(
    0,
    Math.min(world.terrain.width - worldViewW, world.player.x - worldViewW / 2 + aimOffsetX * WORLD_CONFIG.cameraLead),
  );
  const targetCamY = Math.max(
    0,
    Math.min(world.terrain.height - worldViewH, world.player.y - worldViewH / 2 + aimOffsetY * WORLD_CONFIG.cameraLead),
  );
  world.camera.x += (targetCamX - world.camera.x) * Math.min(1, dt * WORLD_CONFIG.cameraSmoothing);
  world.camera.y += (targetCamY - world.camera.y) * Math.min(1, dt * WORLD_CONFIG.cameraSmoothing);

  world.pointerWorld.x = input.mouseX / WORLD_ZOOM + world.camera.x;
  world.pointerWorld.y = input.mouseY / WORLD_ZOOM + world.camera.y;

  if (world.screen === 'play') {
    world.player.facing = Math.atan2(world.pointerWorld.y - world.player.y, world.pointerWorld.x - world.player.x);
    if (input.mouseDown && !world.player.buildMode && world.player.attackCooldown <= 0) {
      performPlayerAction(world, world.pointerWorld.x, world.pointerWorld.y);
    }
    updateWeather(world, dt);
    updateResourceRegrowth(world.terrain, dt);
    updateStructures(world, dt);
    updatePlayerSurvival(world, input, dt);
    updateThreats(world, dt);

    if (world.player.health <= 0) {
      world.screen = 'gameover';
      world.addBanner('THE HEARTH HAS GONE COLD', '#f07c6b');
    }
  } else {
    updateStructures(world, dt);
  }

  // Update particles & floating combat/pickup text
  const keptParticles = [];
  for (const pt of world.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= Math.max(0, 1 - dt * 2.5);
    pt.vy *= Math.max(0, 1 - dt * 2.5);
    if (pt.life > 0) keptParticles.push(pt);
  }
  world.particles = keptParticles;

  const keptTexts = [];
  for (const ft of world.floatingTexts) {
    ft.life -= dt;
    ft.y -= 28 * dt;
    if (ft.life > 0) keptTexts.push(ft);
  }
  world.floatingTexts = keptTexts;
}

// Optional showcase scenes (?scene=twilight|day|night|storm) using real simulation objects
function applySceneFromQuery() {
  const params = new URLSearchParams(window.location.search);
  const scene = params.get('scene');
  if (!scene) return;

  world = createGameWorld(2026);
  world.screen = 'play';
  const cx = WORLD_CONFIG.centerX;
  const cy = WORLD_CONFIG.centerY;
  const p = world.player;

  if (scene === 'twilight') {
    world.weather = createWeatherState(0.65, 2);
    world.weather.mode = 'mist';
    world.weather.fogIntensity = 0.28;
    world.score = 640;
    p.x = cx + 10;
    p.y = cy + 8;
    p.facing = -0.18;
    p.health = 84;
    p.hunger = 71;
    p.warmth = 92;
    p.hasSpear = true;
    p.inventory = { timber: 7, flint: 5, berries: 4, resin: 3, meat: 2, ration: 2 };
    p.swingTimer = 0.13;
    p.swingAngle = -0.18;
    world.structures = [
      createStructure('campfire', cx - 68, cy - 16, { fuel: 90 }),
      createStructure('shelter', cx - 178, cy - 72, { hp: 240 }),
      createStructure('lantern', cx + 92, cy - 118, { fuel: 150 }),
      createStructure('barricade', cx + 78, cy - 28, { hp: 136 }),
      createStructure('barricade', cx + 78, cy + 36, { hp: 124 }),
      createStructure('snare', cx + 152, cy + 4),
    ];
    world.terrain.nodes[0].depleted = true;
    world.terrain.nodes[2].depleted = true;
    world.terrain.nodes[3].depleted = true;
    spawnDrop(world, 'timber', 2, cx - 164, cy + 84);
    spawnDrop(world, 'flint', 2, cx - 22, cy + 88);
    const stalker = createThreat('stalker', cx + 158, cy + 2);
    stalker.state = 'windup';
    stalker.stateTimer = 0.24;
    stalker.facing = Math.PI;
    stalker.hp = 44;
    const wisp = createThreat('wisp', cx + 265, cy + 86);
    wisp.facing = Math.PI;
    world.threats = [stalker, wisp];
    world.bolts = [{ x: cx + 235, y: cy + 78, vx: -72, vy: -10, life: 2.2 }];
    world.addFloatingText(cx - 172, cy + 56, '+2 Timber', '#ffe0a3');
    world.addFloatingText(cx + 158, cy - 64, 'SNARED -24!', '#ffbe55');
    world.banner = { text: 'DUSK FALLS — DEFEND THE HEARTH', color: '#f5b864', timer: 3.5 };
  } else if (scene === 'day') {
    world.weather = createWeatherState(0.32, 1);
    world.weather.mode = 'clear';
    world.score = 240;
    p.x = cx + 88;
    p.y = cy - 42;
    p.facing = 0.22;
    p.health = 94;
    p.hunger = 78;
    p.warmth = 96;
    p.inventory = { timber: 6, flint: 4, berries: 5, resin: 2, meat: 1, ration: 1 };
    p.swingTimer = 0.13;
    p.swingAngle = 0.22;
    world.structures = [
      createStructure('campfire', cx - 64, cy - 18, { fuel: 74 }),
      createStructure('barricade', cx - 12, cy + 52, { hp: 145 }),
    ];
    world.terrain.nodes[5].depleted = true;
    spawnDrop(world, 'berries', 3, cx + 132, cy - 102);
    spawnDrop(world, 'flint', 2, cx + 148, cy + 44);
    const boar = createThreat('boar', cx + 216, cy - 12);
    boar.provoked = true;
    boar.facing = Math.PI;
    boar.hp = 54;
    boar.state = 'windup';
    boar.stateTimer = 0.28;
    world.threats = [boar];
    world.addFloatingText(cx + 132, cy - 126, '+3 Berries', '#ffa8be');
    world.craftDrawerOpen = true;
  } else if (scene === 'night') {
    world.weather = createWeatherState(0.84, 2);
    world.weather.mode = 'mist';
    world.weather.fogIntensity = 0.44;
    world.score = 920;
    p.x = cx - 4;
    p.y = cy + 6;
    p.facing = 0.16;
    p.health = 74;
    p.hunger = 63;
    p.warmth = 86;
    p.hasSpear = true;
    p.holdingTorch = true;
    p.torchFuel = 76;
    p.inventory = { timber: 5, flint: 3, berries: 2, resin: 4, meat: 2, ration: 3 };
    world.structures = [
      createStructure('campfire', cx - 72, cy - 22, { fuel: 92 }),
      createStructure('lantern', cx + 92, cy - 116, { fuel: 150 }),
      createStructure('shelter', cx - 178, cy - 76, { hp: 230 }),
      createStructure('barricade', cx + 82, cy + 28, { hp: 112 }),
      createStructure('snare', cx + 148, cy - 12),
    ];
    const s1 = createThreat('stalker', cx + 150, cy - 14);
    s1.hp = 38;
    s1.slowTimer = 2.5;
    s1.facing = Math.PI;
    const s2 = createThreat('stalker', cx - 188, cy + 112);
    s2.state = 'windup';
    s2.stateTimer = 0.28;
    s2.facing = -0.45;
    const wisp = createThreat('wisp', cx + 265, cy + 88);
    wisp.facing = Math.PI;
    world.threats = [s1, s2, wisp];
    world.bolts = [{ x: cx + 235, y: cy + 78, vx: -72, vy: -10, life: 2.2 }];
    world.addFloatingText(cx + 150, cy - 68, 'SNARED -24!', '#ffbe55');
    world.banner = { text: 'NIGHT 2 · STAY IN FIRELIGHT', color: '#8ac7ff', timer: 3.5 };
  } else if (scene === 'storm') {
    world.weather = createWeatherState(0.08, 3);
    world.weather.mode = 'drizzle';
    world.weather.rainIntensity = 0.95;
    world.weather.fogIntensity = 0.34;
    world.score = 1280;
    p.x = cx - 32;
    p.y = cy + 24;
    p.facing = -0.18;
    p.health = 91;
    p.hunger = 84;
    p.warmth = 84;
    p.hasSpear = true;
    p.buildMode = 'lantern';
    p.inventory = { timber: 9, flint: 6, berries: 4, resin: 5, meat: 3, ration: 3 };
    world.structures = [
      createStructure('campfire', cx - 72, cy - 22, { fuel: 82 }),
      createStructure('shelter', cx - 178, cy - 76, { hp: 240 }),
      createStructure('lantern', cx + 92, cy - 116, { fuel: 140 }),
      createStructure('barricade', cx + 78, cy - 22, { hp: 145 }),
      createStructure('barricade', cx + 78, cy + 32, { hp: 145 }),
      createStructure('snare', cx + 148, cy + 8),
    ];
    const boar = createThreat('boar', cx + 224, cy + 86);
    boar.facing = Math.PI;
    boar.provoked = true;
    const stalker = createThreat('stalker', cx + 215, cy - 78);
    stalker.facing = 2.6;
    world.threats = [boar, stalker];
    input.mouseX = viewW / 2 + 78;
    input.mouseY = viewH / 2 + 64;
    world.banner = { text: 'DAWN OF DAY 3 — +200 SURVIVAL BONUS', color: '#f5d27b', timer: 3.5 };
  }

  // Advance a short burst so embers, rain, scarf, camera, and weather tint settle organically
  const worldViewW = viewW / WORLD_ZOOM;
  const worldViewH = viewH / WORLD_ZOOM;
  world.camera.x = p.x - worldViewW / 2;
  world.camera.y = p.y - worldViewH / 2;
  for (let i = 0; i < 18; i += 1) {
    updateWeather(world, 1 / 60);
    updateStructures(world, 1 / 60);
  }
}

applySceneFromQuery();

let lastTime = performance.now();
let accumulator = 0;

function frame(now) {
  const delta = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  accumulator += delta;
  while (accumulator >= WORLD_CONFIG.fixedStep) {
    stepWorld(WORLD_CONFIG.fixedStep);
    accumulator -= WORLD_CONFIG.fixedStep;
  }

  ctx.save();
  ctx.scale(WORLD_ZOOM, WORLD_ZOOM);
  renderer.renderWorld(ctx, world, world.camera, viewW / WORLD_ZOOM, viewH / WORLD_ZOOM);
  ctx.restore();

  hud.render(ctx, world, world.camera, viewW, viewH);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
