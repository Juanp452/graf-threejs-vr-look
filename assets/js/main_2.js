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
console.log('✅ main_2.js cargado: Fix Pausa Quest 3S + Giro Fluido VR');

let manualPauseAllowed = false;
let xrSessionStartTime = 0;

// 1. Interceptar tecla Escape: solo permitir pausa si fue presionada en teclado real (isTrusted)
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && e.isTrusted) {
    manualPauseAllowed = true;
  }
}, true);

// 2. Al iniciar sesión VR en Quest 3S, registrar tiempo de inicio
renderer.xr.addEventListener('sessionstart', () => {
  xrSessionStartTime = performance.now();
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
    // En Quest Touch Plus el eje X del stick derecho suele ser axes[2] (o axes[0])
    const stickX = Math.abs(gp.axes[2] ?? 0) > 0.05 ? gp.axes[2] : (gp.axes[0] ?? 0);

    // Zona muerta de 0.18 y velocidad fluida de 2.1 rad/s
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

const modClock = new THREE.Clock();

function updateExpansion() {
  const dt = Math.min(modClock.getDelta(), 0.05);
  const t = modClock.elapsedTime;
  const state = GameCore.getState();
  const inVR = renderer.xr.isPresenting;

  // Evitar pausa fantasma en VR (causada por el sensor táctil button[7] en Quest 3S)
  if (inVR && state.playing && state.paused && !state.gameOverActive && !state.caughtPending) {
    // Si no hubo pausa manual explícita, reanudar automáticamente
    if (!manualPauseAllowed) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' }));
    }
  } else if (!state.paused) {
    manualPauseAllowed = false;
  }

  if (state.playing && !state.paused && !state.caughtPending) {
    if (inVR) {
      applySmoothVRTurn(dt);
    }
    // Aquí seguiremos agregando las nuevas mecánicas del juego
  }

  requestAnimationFrame(updateExpansion);
}

updateExpansion();