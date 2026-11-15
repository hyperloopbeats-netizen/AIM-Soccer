import * as THREE from 'three';

export type CrowdBehaviorPattern =
  | 'AMBIENT'
  | 'MEXICAN_WAVE'
  | 'ULTRAS_BOUNCE'
  | 'TENSE_LEAN'
  | 'NEAR_MISS_GASP'
  | 'GOAL_ERUPTION';

export interface CrowdSeatData {
  count: number;
  basePositions: Float32Array;
  azimuths: Float32Array;
  allegiances: Int8Array; // 0 = Home Ultras, 1 = Away Ultras, -1 = Neutral/Mixed
  scales: Float32Array;
  seeds: Float32Array;
}

const _dummy = new THREE.Object3D();

export class CrowdAiController {
  private pattern: CrowdBehaviorPattern = 'AMBIENT';
  private patternTimer = 0;
  private cheerTeamIndex: number = 0;
  private ambientWaveCooldown = 14.0;
  private waveAngle = -Math.PI;

  public triggerGoalEruption(scoringTeamIndex: number, duration = 3.2) {
    this.pattern = 'GOAL_ERUPTION';
    this.cheerTeamIndex = scoringTeamIndex;
    this.patternTimer = duration;
  }

  public triggerNearMissGasp(duration = 1.8) {
    if (this.pattern === 'GOAL_ERUPTION' && this.patternTimer > 0.5) return;
    this.pattern = 'NEAR_MISS_GASP';
    this.patternTimer = duration;
  }

  public triggerMexicanWave(duration = 6.2) {
    if (this.pattern === 'GOAL_ERUPTION') return;
    this.pattern = 'MEXICAN_WAVE';
    this.patternTimer = duration;
    this.waveAngle = -Math.PI;
  }

  public updateContextualState(
    dt: number,
    inBoxDanger: boolean,
    attackingTeamIndex: number | null,
    isLive: boolean
  ) {
    if (this.patternTimer > 0) {
      this.patternTimer = Math.max(0, this.patternTimer - dt);
      if (this.pattern === 'MEXICAN_WAVE') {
        this.waveAngle += dt * 1.45;
        if (this.waveAngle > Math.PI) this.waveAngle -= Math.PI * 2;
      }
      if (this.patternTimer === 0) {
        this.pattern = 'AMBIENT';
      }
      return;
    }

    if (!isLive) {
      this.pattern = 'AMBIENT';
      return;
    }

    if (inBoxDanger) {
      this.pattern = 'TENSE_LEAN';
      return;
    }

    if (attackingTeamIndex !== null && Math.random() < dt * 0.28) {
      this.pattern = 'ULTRAS_BOUNCE';
      this.cheerTeamIndex = attackingTeamIndex;
      this.patternTimer = 2.6;
      return;
    }

    this.ambientWaveCooldown -= dt;
    if (this.ambientWaveCooldown <= 0) {
      this.ambientWaveCooldown = 18 + Math.random() * 10;
      this.triggerMexicanWave(5.8);
    } else if (this.pattern !== 'ULTRAS_BOUNCE') {
      this.pattern = 'AMBIENT';
    }
  }

  public stepInstances(
    crowdMesh: THREE.InstancedMesh,
    crowdHeadMesh: THREE.InstancedMesh,
    seats: CrowdSeatData,
    elapsedSec: number
  ) {
    const { count, basePositions, azimuths, allegiances, scales, seeds } = seats;
    const pat = this.pattern;

    for (let i = 0; i < count; i++) {
      const px = basePositions[i * 3];
      const basePy = basePositions[i * 3 + 1];
      const pz = basePositions[i * 3 + 2];
      const s = scales[i];
      const seed = seeds[i];
      const alg = allegiances[i];
      const angle = azimuths[i];

      let dy = 0;
      let leanX = 0;
      let swayZ = 0;

      if (pat === 'GOAL_ERUPTION') {
        if (alg === this.cheerTeamIndex || alg === -1) {
          const bounce = Math.abs(Math.sin(elapsedSec * 10.2 + seed * 6.2));
          dy = 0.24 + bounce * 0.42;
          swayZ = Math.sin(elapsedSec * 7.5 + seed * 4) * 0.14;
        } else {
          // Away section slumps down cleanly
          dy = -0.14;
          leanX = 0.24;
        }
      } else if (pat === 'MEXICAN_WAVE') {
        let diff = angle - this.waveAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const waveEnv = Math.exp(-(diff * diff) * 6.5);
        dy = waveEnv * 0.56 + Math.sin(elapsedSec * 2.5 + seed) * 0.025;
        leanX = -waveEnv * 0.22;
      } else if (pat === 'NEAR_MISS_GASP') {
        const gaspPhase = Math.min(1, 1.8 - this.patternTimer);
        if (gaspPhase < 0.45) {
          dy = (gaspPhase / 0.45) * 0.44;
          leanX = -0.25;
        } else {
          dy = Math.max(-0.08, (1 - (gaspPhase - 0.45) / 1.35) * 0.35 - 0.08);
          leanX = 0.22;
        }
      } else if (pat === 'TENSE_LEAN') {
        dy = -0.05 + Math.sin(elapsedSec * 12 + seed * 3) * 0.02;
        leanX = 0.26;
      } else if (pat === 'ULTRAS_BOUNCE') {
        if (alg === this.cheerTeamIndex) {
          dy = Math.abs(Math.sin(elapsedSec * 7.8 + (i % 4) * 0.2)) * 0.34;
          swayZ = Math.sin(elapsedSec * 4.5) * 0.12;
        } else {
          dy = Math.sin(elapsedSec * 1.9 + seed * 11) * 0.02;
        }
      } else {
        // AMBIENT: Organic cluster chatter & staggered claps
        const clusterPulse = Math.max(0, Math.sin(elapsedSec * 1.4 + seed * 19) - 0.72) * 3.5;
        dy =
          Math.sin(elapsedSec * 1.8 + seed * 12.4) * 0.025 +
          clusterPulse * Math.abs(Math.sin(elapsedSec * 8 + seed)) * 0.18;
        swayZ = Math.cos(elapsedSec * 1.5 + seed * 8.1) * 0.06;
      }

      const py = basePy + dy;
      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(leanX, 0, swayZ);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      crowdMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(px, py + 0.39 * s, pz);
      _dummy.rotation.set(leanX * 0.85, Math.sin(elapsedSec * 1.2 + seed) * 0.18, swayZ * 0.6);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      crowdHeadMesh.setMatrixAt(i, _dummy.matrix);
    }

    crowdMesh.instanceMatrix.needsUpdate = true;
    crowdHeadMesh.instanceMatrix.needsUpdate = true;
  }
}
