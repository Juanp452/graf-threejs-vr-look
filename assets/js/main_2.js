import * as THREE from 'three';
import { GameCore } from './main.js?v=10';

const {
  scene,
  camera,
  renderer,
  dolly,
  slender,
  tentacles,
  flashlight,
  flashRig,
  colliders,
  hidingSpots,
  pages,
  batteries,
  sfx,
  tone,
  musicTone,
  pannedNoise,
  drawPanel,
  teleportSlender,
  triggerScreamer,
  beginCaughtSequence,
  finishGame,
  resetGame
} = GameCore;

/* ================= MÓDULO DE EXPANSIÓN (main_2.js) ================= */
console.log('✅ main_2.js cargado: Screamer Completo + Audio VR + Giro Fluido');

let manualPauseAllowed = false;

// 1. Interceptar tecla Escape: solo permitir pausa si fue presionada en teclado real
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && e.isTrusted) {
    manualPauseAllowed = true;
  }
}, true);

// 2. Desbloqueo y refuerzo de Audio (Lluvia + Pasos + Screamer) en PC y Meta Quest 3S
let modAudioCtx = null;
let modRainNode = null;
let modRainGain = null;
let modRainBuffer = null;
let modStepBuffer = null;
let modScreamerBuffer = null;
let modScreamerOffset = 0;
let modScreamerSource = null;
let modScreamerActive = false;
let modScreamerCooldown = 0;

function detectAudioStart(buffer) {
  if (!buffer) return 0;
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 8) {
    if (Math.abs(data[i]) > 0.01) return Math.max(0, (i / buffer.sampleRate) - 0.005);
  }
  return 0;
}

async function ensureExpansionAudio() {
  if (!modAudioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    modAudioCtx = new Ctx();

    // Ruido de lluvia de respaldo inmediato
    const sr = modAudioCtx.sampleRate;
    const buf = modAudioCtx.createBuffer(1, sr * 3, sr);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < ch.length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.04 * w) / 1.04;
      ch[i] = last * 2.4;
    }
    modRainBuffer = buf;

    // Cargar los MP3 reales (lluvia, pasos y screamer)
    try {
      const [rainRes, stepRes, screamRes] = await Promise.all([
        fetch('./assets/audio/lluvia.mp3'),
        fetch('./assets/audio/pasos.mp3'),
        fetch('./assets/audio/screamer.mp3')
      ]);

      if (rainRes.ok) {
        modRainBuffer = await modAudioCtx.decodeAudioData(await rainRes.arrayBuffer());
        if (modRainNode) {
          try { modRainNode.stop(); modRainNode.disconnect(); } catch {}
          modRainNode = null;
        }
      }
      if (stepRes.ok) {
        modStepBuffer = await modAudioCtx.decodeAudioData(await stepRes.arrayBuffer());
      }
      if (screamRes.ok) {
        modScreamerBuffer = await modAudioCtx.decodeAudioData(await screamRes.arrayBuffer());
        modScreamerOffset = detectAudioStart(modScreamerBuffer);
      }
    } catch (err) {
      console.warn('Usando audio sintetizado de respaldo en main_2.js');
    }
  }

  if (modAudioCtx.state === 'suspended') {
    await modAudioCtx.resume().catch(() => {});
  }
}

function updateExpansionRain(shouldPlay) {
  if (!modAudioCtx || !modRainBuffer) return;

  if (shouldPlay && !modRainNode) {
    const src = modAudioCtx.createBufferSource();
    src.buffer = modRainBuffer;
    src.loop = true;

    const filter = modAudioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 0.55;

    modRainGain = modAudioCtx.createGain();
    modRainGain.gain.value = 0.36;

    src.connect(filter).connect(modRainGain).connect(modAudioCtx.destination);
    src.start(0);
    modRainNode = src;
  } else if (modRainGain) {
    const now = modAudioCtx.currentTime;
    modRainGain.gain.setTargetAtTime(shouldPlay ? 0.36 : 0.0, now, 0.15);
  }
}

function playExpansionStep(isSprinting) {
  if (!modAudioCtx || modAudioCtx.state !== 'running') return;
  const now = modAudioCtx.currentTime;

  if (modStepBuffer) {
    const src = modAudioCtx.createBufferSource();
    src.buffer = modStepBuffer;
    src.playbackRate.value = isSprinting ? 1.2 : 0.98;
    const offset = Math.random() * Math.max(0, modStepBuffer.duration - 0.5);
    const g = modAudioCtx.createGain();
    g.gain.value = isSprinting ? 0.48 : 0.34;
    src.connect(g).connect(modAudioCtx.destination);
    src.start(now, offset, 0.32);
    return;
  }

  const dur = 0.09;
  const buf = modAudioCtx.createBuffer(1, Math.floor(modAudioCtx.sampleRate * dur), modAudioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.35));
  }
  const src = modAudioCtx.createBufferSource();
  src.buffer = buf;
  const flt = modAudioCtx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.value = isSprinting ? 620 : 440;
  const g = modAudioCtx.createGain();
  g.gain.value = isSprinting ? 0.28 : 0.18;
  src.connect(flt).connect(g).connect(modAudioCtx.destination);
  src.start(now);
}

function playExpansionScreamer() {
  if (!modAudioCtx || modScreamerActive || modScreamerCooldown > 0) return;
  if (modAudioCtx.state === 'suspended') modAudioCtx.resume().catch(() => {});

  const now = modAudioCtx.currentTime;

  // Reproducir screamer.mp3 COMPLETO de principio a fin sin interrupciones
  if (modScreamerBuffer) {
    const fullDuration = Math.max(0.5, modScreamerBuffer.duration - modScreamerOffset);
    modScreamerActive = true;
    modScreamerCooldown = fullDuration + 0.3;

    const src = modAudioCtx.createBufferSource();
    src.buffer = modScreamerBuffer;
    const g = modAudioCtx.createGain();
    g.gain.setValueAtTime(1.0, now);
    src.connect(g).connect(modAudioCtx.destination);

    src.onended = () => {
      modScreamerActive = false;
      modScreamerSource = null;
    };

    src.start(now, modScreamerOffset);
    modScreamerSource = src;
    return;
  }

  // Respaldo sintetizado si screamer.mp3 aún no cargó
  modScreamerActive = true;
  modScreamerCooldown = 2.0;
  const dur = 1.8;
  const buf = modAudioCtx.createBuffer(1, Math.floor(modAudioCtx.sampleRate * dur), modAudioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.85));
  }
  const noise = modAudioCtx.createBufferSource();
  noise.buffer = buf;
  const nGain = modAudioCtx.createGain();
  nGain.gain.setValueAtTime(0.45, now);
  nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  noise.connect(nGain).connect(modAudioCtx.destination);
  noise.onended = () => { modScreamerActive = false; };
  noise.start(now);

  [55, 61.7, 110, 233.08, 466.16].forEach((freq) => {
    const osc = modAudioCtx.createOscillator();
    const g = modAudioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 1.6);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    osc.connect(g).connect(modAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 1.65);
  });
}

// Al pulsar "Reintentar" o "Volver al menú", permitir que futuros screamers vuelvan a sonar
['btn-end-restart', 'btn-retry', 'btn-start-pc', 'btn-pause-restart', 'btn-pause-menu'].forEach((id) => {
  document.getElementById(id)?.addEventListener('click', () => {
    if (modScreamerSource) {
      try { modScreamerSource.stop(); modScreamerSource.disconnect(); } catch {}
      modScreamerSource = null;
    }
    modScreamerActive = false;
    modScreamerCooldown = 0;
  });
});

// Activar audio en cualquier clic, tecla o inicio de sesión VR
['pointerdown', 'keydown'].forEach((ev) => {
  window.addEventListener(ev, () => { ensureExpansionAudio(); }, { passive: true });
});

renderer.xr.addEventListener('sessionstart', () => {
  ensureExpansionAudio();
  const session = renderer.xr.getSession();
  if (session) {
    session.addEventListener('selectstart', () => ensureExpansionAudio());
  }
});

// 3. Giro continuo fluido con el joystick derecho en Meta Quest 3S
const tmpHead = new THREE.Vector3();
const tmpHeadAfter = new THREE.Vector3();

function applySmoothVRTurn(dt) {
  const session = renderer.xr.getSession?.();
  if (!session) return;

  for (const src of session.inputSources) {
    if (src.handedness !== 'right' || !src.gamepad) continue;
    const gp = src.gamepad;
    const stickX = Math.abs(gp.axes[2] ?? 0) > 0.05 ? gp.axes[2] : (gp.axes[0] ?? 0);

    if (Math.abs(stickX) > 0.18) {
      camera.getWorldPosition(tmpHead);
      const px = tmpHead.x;
      const pz = tmpHead.z;

      dolly.rotation.y -= stickX * 2.1 * dt;

      camera.getWorldPosition(tmpHeadAfter);
      dolly.position.x += px - tmpHeadAfter.x;
      dolly.position.z += pz - tmpHeadAfter.z;
    }
  }
}

// 4. Detección de desplazamiento real y disparadores de Screamer
const prevPlayerPos = new THREE.Vector3();
const currPlayerPos = new THREE.Vector3();
const playerFwd = new THREE.Vector3();
const toSlender = new THREE.Vector3();
let hasPrevPos = false;
let stepDistanceAccum = 0;
let prevSanity = 100;
let wasCaught = false;

const modClock = new THREE.Clock();

function updateExpansion() {
  const dt = Math.min(modClock.getDelta(), 0.05);
  const state = GameCore.getState();
  const inVR = renderer.xr.isPresenting;

  if (modScreamerCooldown > 0) modScreamerCooldown -= dt;

  // Disparar screamer completo al ser atrapado (no se detiene aunque aparezca el panel final)
  if (state.caughtPending && !wasCaught) {
    playExpansionScreamer();
  }
  wasCaught = state.caughtPending;

  // Evitar pausa fantasma en Quest 3S
  if (inVR && state.playing && state.paused && !state.gameOverActive && !state.caughtPending) {
    if (!manualPauseAllowed) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
    }
  } else if (!state.paused) {
    manualPauseAllowed = false;
  }

  const activeGameplay = state.playing && !state.paused && !state.caughtPending;
  updateExpansionRain(activeGameplay);

  if (activeGameplay) {
    if (inVR) {
      applySmoothVRTurn(dt);
    }

    camera.getWorldPosition(currPlayerPos);

    // Detectar si Slenderman acaba de aplicar el susto repentino (-36 * diffMultiplier de cordura)
    if (prevSanity - state.sanity > 25) {
      playExpansionScreamer();
    }

    // Respaldo: si Slenderman se te aparece justo enfrente a menos de 2.25m
    camera.getWorldDirection(playerFwd);
    playerFwd.y = 0;
    playerFwd.normalize();
    toSlender.subVectors(slender.position, currPlayerPos);
    const distSlender = Math.hypot(toSlender.x, toSlender.z);
    toSlender.y = 0;
    toSlender.normalize();
    if (distSlender < 2.25 && playerFwd.dot(toSlender) > 0.55) {
      playExpansionScreamer();
    }

    // Calcular distancia recorrida para sincronizar pasos
    if (hasPrevPos) {
      const moved = Math.hypot(currPlayerPos.x - prevPlayerPos.x, currPlayerPos.z - prevPlayerPos.z);
      if (moved > 0.001 && moved < 1.5) {
        stepDistanceAccum += moved;
        const speed = moved / Math.max(dt, 0.001);
        const isSprinting = speed > 4.1;
        const strideLength = isSprinting ? 1.15 : 0.85;

        if (stepDistanceAccum >= strideLength) {
          stepDistanceAccum = 0;
          playExpansionStep(isSprinting);
        }
      }
    }
    prevPlayerPos.copy(currPlayerPos);
    hasPrevPos = true;
  } else {
    hasPrevPos = false;
    stepDistanceAccum = 0;
  }

  prevSanity = state.sanity;
  requestAnimationFrame(updateExpansion);
}

updateExpansion();