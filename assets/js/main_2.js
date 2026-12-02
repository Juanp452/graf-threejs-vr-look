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
console.log('✅ main_2.js cargado: Fix Pausa Quest 3S + Giro Fluido + Audio Lluvia/Pasos');

let manualPauseAllowed = false;

// 1. Interceptar tecla Escape: solo permitir pausa si fue presionada en teclado real
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && e.isTrusted) {
    manualPauseAllowed = true;
  }
}, true);

// 2. Desbloqueo y refuerzo de Audio (Lluvia + Pasos) en PC y Meta Quest 3S
let modAudioCtx = null;
let modRainNode = null;
let modRainGain = null;
let modRainBuffer = null;
let modStepBuffer = null;

async function ensureExpansionAudio() {
  if (!modAudioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    modAudioCtx = new Ctx();

    // Crear ruido de lluvia continuo de respaldo inmediato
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

    // Intentar cargar los MP3 reales del proyecto
    try {
      const [rainRes, stepRes] = await Promise.all([
        fetch('./assets/audio/lluvia.mp3'),
        fetch('./assets/audio/pasos.mp3')
      ]);
      if (rainRes.ok) {
        const ab = await rainRes.arrayBuffer();
        modRainBuffer = await modAudioCtx.decodeAudioData(ab);
        if (modRainNode) {
          try { modRainNode.stop(); modRainNode.disconnect(); } catch {}
          modRainNode = null;
        }
      }
      if (stepRes.ok) {
        const ab = await stepRes.arrayBuffer();
        modStepBuffer = await modAudioCtx.decodeAudioData(ab);
      }
    } catch (err) {
      console.warn('Usando audio ambiental de respaldo en main_2.js');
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

  // Pisada sobre tierra/hojarasca sintetizada si pasos.mp3 no está disponible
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

// 4. Detección de desplazamiento real del jugador para disparar pasos sincronizados
const prevPlayerPos = new THREE.Vector3();
const currPlayerPos = new THREE.Vector3();
let hasPrevPos = false;
let stepDistanceAccum = 0;

const modClock = new THREE.Clock();

function updateExpansion() {
  const dt = Math.min(modClock.getDelta(), 0.05);
  const state = GameCore.getState();
  const inVR = renderer.xr.isPresenting;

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

    // Calcular distancia recorrida en este frame para sincronizar pasos
    camera.getWorldPosition(currPlayerPos);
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

  requestAnimationFrame(updateExpansion);
}

updateExpansion();