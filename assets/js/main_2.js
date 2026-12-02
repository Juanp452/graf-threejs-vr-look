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

const modClock = new THREE.Clock();

function updateExpansion() {
  const dt = Math.min(modClock.getDelta(), 0.05);
  const t = modClock.elapsedTime;
  const state = GameCore.getState();

  if (state.playing && !state.paused && !state.caughtPending) {
    // Aquí iremos agregando las nuevas mecánicas y modificaciones del juego
  }

  requestAnimationFrame(updateExpansion);
}

updateExpansion();