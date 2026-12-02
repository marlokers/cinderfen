import { DAY_PHASES, WORLD_CONFIG } from './config.js';

export function createWeatherState(startTime = 0.22, startDay = 1) {
  return {
    day: startDay,
    timeOfDay: startTime,
    phase: getPhaseForTime(startTime),
    mode: 'clear',
    modeLabel: 'CLEAR',
    modeTimer: 36,
    windX: 24,
    rainIntensity: 0,
    fogIntensity: 0.12,
    skyTint: 'rgba(0, 0, 0, 0)',
    darkness: 0,
    shadowDx: 0.7,
    shadowDy: 0.45,
    ambientParticles: [],
  };
}

export function getPhaseForTime(t) {
  for (let i = 0; i < DAY_PHASES.length; i += 1) {
    if (t >= DAY_PHASES[i].start && t < DAY_PHASES[i].end) {
      return DAY_PHASES[i];
    }
  }
  return DAY_PHASES[DAY_PHASES.length - 1];
}

export function updateWeather(world, dt) {
  const w = world.weather;
  const prevPhase = w.phase.id;

  w.timeOfDay += dt / WORLD_CONFIG.dayDurationSec;
  if (w.timeOfDay >= 1) {
    w.timeOfDay -= 1;
    w.day += 1;
    world.score += 200;
    world.addBanner(`DAWN OF DAY ${w.day} — +200 SURVIVAL BONUS`, '#f5d27b');
    world.audio.playDawnChime();
  }

  w.phase = getPhaseForTime(w.timeOfDay);

  if (prevPhase !== 'dusk' && w.phase.id === 'dusk') {
    world.addBanner('DUSK FALLS — KINDLE A FIRE BEFORE STALKERS HUNT', '#f39c57');
    world.audio.playDuskHorn();
  } else if (prevPhase !== 'night' && w.phase.id === 'night') {
    world.addBanner('NIGHTFALL — STAY IN FIRELIGHT', '#7fb9ff');
  }

  w.modeTimer -= dt;
  if (w.modeTimer <= 0) {
    const roll = world.rng.next();
    if (w.phase.id === 'night' || w.phase.id === 'dusk') {
      w.mode = roll < 0.42 ? 'mist' : roll < 0.68 ? 'drizzle' : 'clear';
    } else {
      w.mode = roll < 0.25 ? 'drizzle' : roll < 0.48 ? 'mist' : 'clear';
    }
    w.modeTimer = world.rng.range(26, 48);
  }

  const targetRain = w.mode === 'drizzle' ? 1 : 0;
  const targetFog = w.mode === 'mist' ? 0.68 : w.phase.id === 'night' ? 0.44 : w.phase.id === 'dusk' ? 0.28 : 0.08;
  w.rainIntensity += (targetRain - w.rainIntensity) * Math.min(1, dt * 1.6);
  w.fogIntensity += (targetFog - w.fogIntensity) * Math.min(1, dt * 1.2);
  w.modeLabel = w.mode === 'drizzle' ? 'DRIZZLE' : w.mode === 'mist' ? 'FEN MIST' : 'CLEAR';

  // Smooth darkness & sun shadow vector across the 24-hour cycle.
  const t = w.timeOfDay;
  if (t < 0.14) {
    const k = t / 0.14;
    w.darkness = 0.58 * (1 - k);
    w.skyTint = `rgba(218, 124, 98, ${(0.22 * (1 - Math.abs(k - 0.5) * 1.6)).toFixed(3)})`;
  } else if (t < 0.56) {
    w.darkness = 0.02;
    w.skyTint = 'rgba(255, 240, 195, 0.04)';
  } else if (t < 0.72) {
    const k = (t - 0.56) / 0.16;
    w.darkness = 0.04 + k * 0.72;
    w.skyTint = `rgba(176, 78, 62, ${(0.28 * Math.sin(k * Math.PI)).toFixed(3)})`;
  } else {
    const k = (t - 0.72) / 0.28;
    const midnightCurve = Math.sin(k * Math.PI);
    w.darkness = 0.74 + midnightCurve * 0.12;
    w.skyTint = 'rgba(20, 42, 68, 0.22)';
  }

  const sunAngle = (t - 0.1) * Math.PI * 1.45;
  w.shadowDx = Math.cos(sunAngle) * 1.15;
  w.shadowDy = 0.42 + Math.abs(Math.sin(sunAngle)) * 0.35;
  w.windX = 22 + Math.sin(world.elapsed * 0.4) * 16 + w.rainIntensity * 28;
}
