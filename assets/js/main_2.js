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
console.log('✅ main_2.js cargado y conectado a main.js');

let xrPauseCooldown = 0;

// Manejo seguro de visibilidad al ponerse/quitarse el visor Meta Quest 3S
renderer.xr.addEventListener('sessionstart', () => {
  xrPauseCooldown = 2.5;
  const session = renderer.xr.getSession();
  if (session) {
    session.addEventListener('visibilitychange', (e) => {
      if (e.session.visibilityState === 'visible-blurred' && xrPauseCooldown <= 0) {
        const st = GameCore.getState();
        if (st.playing && !st.paused && !st.caughtPending) {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        }
      }
    });
  }
});

const modClock = new THREE.Clock();

function updateExpansion() {
  const dt = Math.min(modClock.getDelta(), 0.05);
  const t = modClock.elapsedTime;
  const state = GameCore.getState();

  if (xrPauseCooldown > 0) xrPauseCooldown -= dt;

  if (state.playing && !state.paused && !state.caughtPending) {
    // Aquí iremos agregando las nuevas mecánicas y modificaciones del juego
  }

  requestAnimationFrame(updateExpansion);
}

updateExpansion();