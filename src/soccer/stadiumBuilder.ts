import * as THREE from 'three';
import {
  BALL_RADIUS,
  CENTER_CIRCLE_RADIUS,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  PENALTY_BOX_DEPTH,
  PENALTY_BOX_HALF_WIDTH,
  PENALTY_SPOT_DIST,
  PITCH_HALF_X,
  PITCH_HALF_Z,
  PITCH_LENGTH,
  PITCH_WIDTH,
  POST_RADIUS,
  SIX_YARD_DEPTH,
  SIX_YARD_HALF_WIDTH,
} from './constants';
import { CrowdSeatData } from './crowdAi';
import {
  convertSpritesToSyntheticBodyParts,
  createSharedSyntheticBodyGeometries,
  SharedSyntheticBodyGeometries,
  SyntheticBodyRig,
  synthesizePlayerDNA,
} from './spriteBodyGenerator';
import { buildDowntownVancouver } from './vancouverSkyline';
import { ClubInfo, PlayerAttributes, PlayerRole, UniformDesign } from '../types';

export type PlayerRig = SyntheticBodyRig;
export type SharedRigGeometries = SharedSyntheticBodyGeometries;

export function createSharedRigGeometries(): SharedRigGeometries {
  return createSharedSyntheticBodyGeometries();
}

export interface GoalAssembly {
  group: THREE.Group;
  netMesh: THREE.Mesh;
  netBasePos: Float32Array;
  netVel: Float32Array;
  side: -1 | 1;
  axis: 'X' | 'Z';
  goalLineCoord: number;
  rippleTimer: number;
  rippleImpactY: number;
  rippleImpactZ: number;
}

interface TurfPatch {
  x: number;
  y: number;
  angle: number;
  size: number;
  seed: number;
  age: number;
  isMud: boolean;
}

export interface StadiumResources {
  stadiumGroup: THREE.Group;
  goalLeft: GoalAssembly;
  goalRight: GoalAssembly;
  goalNorth: GoalAssembly;
  goalSouth: GoalAssembly;
  crowdMesh: THREE.InstancedMesh;
  crowdHeadMesh: THREE.InstancedMesh;
  crowdSeats: CrowdSeatData;
  crowdBasePositions: Float32Array;
  crowdCount: number;
  flagPennants: THREE.Mesh[];
  floodlightBeams: THREE.Mesh[];
  stampSlideTackleMark: (fromX: number, fromZ: number, toX: number, toZ: number) => void;
  stampTurfDivot: (x: number, z: number, scale?: number, angle?: number) => void;
  updateTurfMarks: (dt: number) => void;
  clearTurfMarks: () => void;
  dispose: () => void;
}

function createPitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 2048;
  const height = 1360;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Sunlit stadium apron turf
  ctx.fillStyle = '#1f5b2d';
  ctx.fillRect(0, 0, width, height);

  const padX = 92;
  const padY = 74;
  const fieldW = width - padX * 2;
  const fieldH = height - padY * 2;

  // Authentic 18-stripe FIFA Broadcast Checkered Cross-Mow Turf
  const stripesX = 18;
  const stripesZ = 10;
  const cellW = fieldW / stripesX;
  const cellH = fieldH / stripesZ;

  for (let ix = 0; ix < stripesX; ix++) {
    for (let iz = 0; iz < stripesZ; iz++) {
      const evenX = ix % 2 === 0;
      const evenZ = iz % 2 === 0;
      if (evenX && evenZ) ctx.fillStyle = '#339447';
      else if (evenX) ctx.fillStyle = '#2e8840';
      else if (evenZ) ctx.fillStyle = '#257234';
      else ctx.fillStyle = '#226930';
      ctx.fillRect(padX + ix * cellW, padY + iz * cellH, cellW + 1, cellH + 1);
    }
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.038)';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 165, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  for (let i = 0; i < 11000; i++) {
    const gx = Math.random() * width;
    const gy = Math.random() * height;
    ctx.fillStyle = Math.random() > 0.45 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  const sx = fieldW / PITCH_LENGTH;
  const sz = fieldH / PITCH_WIDTH;
  const toX = (wx: number) => padX + (wx + PITCH_HALF_X) * sx;
  const toY = (wz: number) => padY + (wz + PITCH_HALF_Z) * sz;

  for (const dir of [-1, 1]) {
    const grad = ctx.createRadialGradient(
      toX(dir * (PITCH_HALF_X - 1.5)),
      toY(0),
      8,
      toX(dir * (PITCH_HALF_X - 1.5)),
      toY(0),
      96
    );
    grad.addColorStop(0, 'rgba(110, 92, 54, 0.22)');
    grad.addColorStop(1, 'rgba(110, 92, 54, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(padX - 20, padY, fieldW + 40, fieldH);
  }

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 5]);
  ctx.strokeRect(toX(-16), toY(-PITCH_HALF_Z) - 32, 10 * sx, 22);
  ctx.strokeRect(toX(6), toY(-PITCH_HALF_Z) - 32, 10 * sx, 22);
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = 4.2;

  ctx.strokeRect(toX(-PITCH_HALF_X), toY(-PITCH_HALF_Z), fieldW, fieldH);

  ctx.beginPath();
  ctx.moveTo(toX(0), toY(-PITCH_HALF_Z));
  ctx.lineTo(toX(0), toY(PITCH_HALF_Z));
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(toX(0), toY(0), CENTER_CIRCLE_RADIUS * sx, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(toX(0), toY(0), 5.5, 0, Math.PI * 2);
  ctx.fill();

  for (const dir of [-1, 1]) {
    const gx = dir * PITCH_HALF_X;
    const boxLeft = dir === -1 ? gx : gx - PENALTY_BOX_DEPTH;
    ctx.strokeRect(
      toX(boxLeft),
      toY(-PENALTY_BOX_HALF_WIDTH),
      PENALTY_BOX_DEPTH * sx,
      PENALTY_BOX_HALF_WIDTH * 2 * sz
    );

    const sixLeft = dir === -1 ? gx : gx - SIX_YARD_DEPTH;
    ctx.strokeRect(
      toX(sixLeft),
      toY(-SIX_YARD_HALF_WIDTH),
      SIX_YARD_DEPTH * sx,
      SIX_YARD_HALF_WIDTH * 2 * sz
    );

    const spotX = gx - dir * PENALTY_SPOT_DIST;
    ctx.beginPath();
    ctx.arc(toX(spotX), toY(0), 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    const arcRadius = 9.15 * sx;
    if (dir === -1) {
      ctx.arc(toX(spotX), toY(0), arcRadius, -0.92, 0.92);
    } else {
      ctx.arc(toX(spotX), toY(0), arcRadius, Math.PI - 0.92, Math.PI + 0.92);
    }
    ctx.stroke();

    for (const cz of [-PITCH_HALF_Z, PITCH_HALF_Z]) {
      ctx.beginPath();
      const startA =
        dir === -1 ? (cz < 0 ? 0 : -Math.PI / 2) : cz < 0 ? Math.PI / 2 : Math.PI;
      ctx.arc(toX(gx), toY(cz), 1.3 * sx, startA, startA + Math.PI / 2);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural braided diamond cord net alpha texture (replaces crude wireframe diagonal triangles).
 */
function createGoalNetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(241, 245, 249, 0.92)';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  for (let i = -size; i <= size * 2; i += 32) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.moveTo(i, size);
    ctx.lineTo(i + size, 0);
  }
  ctx.stroke();

  // Knot intersections
  ctx.fillStyle = '#ffffff';
  for (let x = 0; x <= size; x += 32) {
    for (let y = 0; y <= size; y += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 6);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createSoccerBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const drawPanel = (cx: number, cy: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };

  for (let col = 0; col < 6; col++) {
    drawPanel(col * 90 + 45, 72, 23, '#0f172a');
    drawPanel(col * 90 + 45, 72, 11, '#38bdf8');
    drawPanel(col * 90 + 90, 184, 23, '#0f172a');
    drawPanel(col * 90 + 90, 184, 11, '#facc15');
  }
  drawPanel(256, 22, 20, '#0f172a');
  drawPanel(256, 234, 20, '#0f172a');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createSponsorBoardTexture(label: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);

  ctx.fillStyle = fg;
  ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildGoalAssembly(
  side: -1 | 1,
  axis: 'X' | 'Z',
  distFromCenter: number,
  postMat: THREE.Material,
  netMat: THREE.Material
): GoalAssembly {
  const group = new THREE.Group();
  const gx = side * distFromCenter;
  const backX = gx + side * GOAL_DEPTH;

  const postGeo = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_HEIGHT, 14);
  const postL = new THREE.Mesh(postGeo, postMat);
  postL.position.set(gx, GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH);
  postL.castShadow = true;

  const postR = new THREE.Mesh(postGeo, postMat);
  postR.position.set(gx, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH);
  postR.castShadow = true;

  const crossbarGeo = new THREE.CylinderGeometry(
    POST_RADIUS,
    POST_RADIUS,
    GOAL_HALF_WIDTH * 2 + POST_RADIUS * 2,
    14
  );
  const crossbar = new THREE.Mesh(crossbarGeo, postMat);
  crossbar.rotation.x = Math.PI / 2;
  crossbar.position.set(gx, GOAL_HEIGHT, 0);
  crossbar.castShadow = true;

  const sideBarGeo = new THREE.CylinderGeometry(0.045, 0.045, GOAL_DEPTH, 10);
  const groundL = new THREE.Mesh(sideBarGeo, postMat);
  groundL.rotation.z = Math.PI / 2;
  groundL.position.set(gx + side * (GOAL_DEPTH / 2), 0.045, -GOAL_HALF_WIDTH);

  const groundR = new THREE.Mesh(sideBarGeo, postMat);
  groundR.rotation.z = Math.PI / 2;
  groundR.position.set(gx + side * (GOAL_DEPTH / 2), 0.045, GOAL_HALF_WIDTH);

  const topL = new THREE.Mesh(sideBarGeo, postMat);
  topL.rotation.z = Math.PI / 2;
  topL.position.set(gx + side * (GOAL_DEPTH / 2), GOAL_HEIGHT - 0.04, -GOAL_HALF_WIDTH);

  const topR = new THREE.Mesh(sideBarGeo, postMat);
  topR.rotation.z = Math.PI / 2;
  topR.position.set(gx + side * (GOAL_DEPTH / 2), GOAL_HEIGHT - 0.04, GOAL_HALF_WIDTH);

  const backBarGeo = new THREE.CylinderGeometry(0.045, 0.045, GOAL_HALF_WIDTH * 2, 10);
  const backGround = new THREE.Mesh(backBarGeo, postMat);
  backGround.rotation.x = Math.PI / 2;
  backGround.position.set(backX, 0.045, 0);

  const backTop = new THREE.Mesh(backBarGeo, postMat);
  backTop.rotation.x = Math.PI / 2;
  backTop.position.set(backX, GOAL_HEIGHT - 0.04, 0);

  const rearVertGeo = new THREE.CylinderGeometry(0.045, 0.045, GOAL_HEIGHT, 10);
  const rearL = new THREE.Mesh(rearVertGeo, postMat);
  rearL.position.set(backX, GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH);
  const rearR = new THREE.Mesh(rearVertGeo, postMat);
  rearR.position.set(backX, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH);

  // Subdivided Smart Net Mesh (12 x 10 x 18 vertices for smooth physical pockets)
  const netGeo = new THREE.BoxGeometry(
    GOAL_DEPTH,
    GOAL_HEIGHT - 0.04,
    GOAL_HALF_WIDTH * 2,
    12,
    10,
    18
  );
  const posAttr = netGeo.attributes.position;
  const idxAttr = netGeo.index;
  if (idxAttr) {
    const kept: number[] = [];
    const frontFaceSign = -side;
    for (let i = 0; i < idxAttr.count; i += 3) {
      const a = idxAttr.getX(i);
      const b = idxAttr.getX(i + 1);
      const c = idxAttr.getX(i + 2);
      const ax = posAttr.getX(a);
      const bx = posAttr.getX(b);
      const cx = posAttr.getX(c);
      const ay = posAttr.getY(a);
      const by = posAttr.getY(b);
      const cy = posAttr.getY(c);
      const halfD = GOAL_DEPTH * 0.5 - 0.02;
      const halfH = (GOAL_HEIGHT - 0.04) * 0.5 - 0.02;
      const isFront =
        ax * frontFaceSign > halfD &&
        bx * frontFaceSign > halfD &&
        cx * frontFaceSign > halfD;
      const isBottom = ay < -halfH && by < -halfH && cy < -halfH;
      if (!isFront && !isBottom) {
        kept.push(a, b, c);
      }
    }
    netGeo.setIndex(kept);
  }

  const netMesh = new THREE.Mesh(netGeo, netMat);
  netMesh.position.set(gx + side * (GOAL_DEPTH / 2), (GOAL_HEIGHT - 0.04) / 2 + 0.02, 0);
  const netBasePos = new Float32Array(netGeo.attributes.position.array);
  const netVel = new Float32Array(netBasePos.length);

  group.add(
    postL,
    postR,
    crossbar,
    groundL,
    groundR,
    topL,
    topR,
    backGround,
    backTop,
    rearL,
    rearR,
    netMesh
  );

  return {
    group,
    netMesh,
    netBasePos,
    netVel,
    side,
    axis,
    goalLineCoord: side * distFromCenter,
    rippleTimer: 0,
    rippleImpactY: 1.0,
    rippleImpactZ: 0,
  };
}

export interface NetCollisionFeedback {
  hit: boolean;
  dampVx: number;
  dampVy: number;
  dampVz: number;
}

/**
 * Smart Deformable Goal Net Physics:
 * Reacts continuously to ball impacts anywhere on back, roof, or side netting via spring-damper mesh PDE.
 */
export function updateSmartGoalNet(
  goal: GoalAssembly,
  dt: number,
  ballX: number,
  ballY: number,
  ballZ: number,
  ballVx: number,
  ballVy: number,
  ballVz: number
): NetCollisionFeedback {
  const feedback: NetCollisionFeedback = { hit: false, dampVx: ballVx, dampVy: ballVy, dampVz: ballVz };
  if (!goal.group.visible) return feedback;

  const posAttr = goal.netMesh.geometry.attributes.position as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;
  const base = goal.netBasePos;
  const vel = goal.netVel;

  // Map world ball pos/vel into netMesh local coordinate space
  let localBx = ballX;
  let localBz = ballZ;
  let localVx = ballVx;
  let localVz = ballVz;

  if (goal.axis === 'Z') {
    const rot = goal.group.rotation.y; // +PI/2 or -PI/2
    const cos = Math.cos(-rot);
    const sin = Math.sin(-rot);
    localBx = ballX * cos - ballZ * sin;
    localBz = ballX * sin + ballZ * cos;
    localVx = ballVx * cos - ballVz * sin;
    localVz = ballVx * sin + ballVz * cos;
  }

  localBx -= goal.netMesh.position.x;
  const localBy = ballY - goal.netMesh.position.y;
  localBz -= goal.netMesh.position.z;

  const halfD = GOAL_DEPTH * 0.5;
  const halfH = (GOAL_HEIGHT - 0.04) * 0.5;
  const halfW = GOAL_HALF_WIDTH;

  const nearGoalEnvelope =
    Math.abs(localBx) < halfD + BALL_RADIUS + 0.55 &&
    localBy > -halfH - 0.25 &&
    localBy < halfH + BALL_RADIUS + 0.55 &&
    Math.abs(localBz) < halfW + BALL_RADIUS + 0.55;

  let hitBack = false;
  let hitTop = false;
  let hitSide = 0;

  if (nearGoalEnvelope) {
    const ballSpeed = Math.hypot(localVx, ballVy, localVz);
    // Check back face contact
    const backWallX = goal.side * halfD;
    if (
      Math.abs(localBx - backWallX) < BALL_RADIUS + 0.14 &&
      localBy <= halfH + BALL_RADIUS &&
      Math.abs(localBz) <= halfW + BALL_RADIUS &&
      ballSpeed > 0.35
    ) {
      hitBack = true;
    }
    // Check top roof face contact
    if (
      Math.abs(localBy - halfH) < BALL_RADIUS + 0.12 &&
      localBx * goal.side > -halfD &&
      localBx * goal.side < halfD + BALL_RADIUS &&
      Math.abs(localBz) <= halfW + BALL_RADIUS &&
      ballSpeed > 0.35
    ) {
      hitTop = true;
    }
    // Check left/right side netting contact (inside or outside hit!)
    if (
      Math.abs(Math.abs(localBz) - halfW) < BALL_RADIUS + 0.12 &&
      localBx * goal.side > -halfD + 0.12 &&
      localBx * goal.side < halfD + BALL_RADIUS &&
      localBy <= halfH + BALL_RADIUS &&
      ballSpeed > 0.35
    ) {
      hitSide = Math.sign(localBz);
    }
  }

  const anyCollision = hitBack || hitTop || hitSide !== 0;
  let moved = anyCollision || goal.rippleTimer > 0;

  if (goal.rippleTimer > 0) {
    goal.rippleTimer = Math.max(0, goal.rippleTimer - dt);
  }

  const stiffness = 68.0;
  const damping = 5.4;

  for (let i = 0; i < posAttr.count; i++) {
    const idx = i * 3;
    const bx = base[idx];
    const by = base[idx + 1];
    const bz = base[idx + 2];

    // Anchor vertices pinned to goalposts, ground frame, and crossbar
    const pinnedFront = bx * -goal.side > halfD - 0.06;
    const pinnedBottom = by < -halfH + 0.06;
    const pinnedCrossbarCorners =
      pinnedFront && (by > halfH - 0.08 || Math.abs(bz) > halfW - 0.08);
    if (pinnedBottom || pinnedCrossbarCorners) {
      arr[idx] = bx;
      arr[idx + 1] = by;
      arr[idx + 2] = bz;
      continue;
    }

    if (anyCollision) {
      const dist = Math.hypot(bx - localBx, by - localBy, bz - localBz);
      if (dist < 1.35) {
        const pushWeight = Math.exp(-dist * dist * 2.4);
        vel[idx] += localVx * pushWeight * 0.42;
        vel[idx + 1] += ballVy * pushWeight * 0.35;
        vel[idx + 2] += localVz * pushWeight * 0.42;
      }
    }

    // Spring-damper PDE returning displaced cord mesh smoothly to rest
    for (let axisIdx = 0; axisIdx < 3; axisIdx++) {
      const disp = arr[idx + axisIdx] - base[idx + axisIdx];
      const v = vel[idx + axisIdx];
      if (Math.abs(disp) > 0.0005 || Math.abs(v) > 0.0005) {
        moved = true;
        const accel = -stiffness * disp - damping * v;
        vel[idx + axisIdx] = v + accel * dt;
        arr[idx + axisIdx] =
          base[idx + axisIdx] +
          THREE.MathUtils.clamp(disp + vel[idx + axisIdx] * dt, -0.78, 0.78);
      }
    }
  }

  if (moved) {
    posAttr.needsUpdate = true;
  }

  if (anyCollision) {
    feedback.hit = true;
    let outVx = localVx;
    let outVy = ballVy;
    let outVz = localVz;
    if (hitBack) outVx = -localVx * 0.28;
    if (hitTop) outVy = -ballVy * 0.34;
    if (hitSide !== 0) outVz = -localVz * 0.36;

    if (goal.axis === 'Z') {
      const rot = goal.group.rotation.y;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      feedback.dampVx = outVx * cos - outVz * sin;
      feedback.dampVz = outVx * sin + outVz * cos;
    } else {
      feedback.dampVx = outVx;
      feedback.dampVz = outVz;
    }
    feedback.dampVy = outVy;
  }

  return feedback;
}

export function buildStadium(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): StadiumResources {
  const stadiumGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Full FIFA 105m x 68m Pitch + Apron
  const apronW = PITCH_LENGTH + 14.0;
  const apronH = PITCH_WIDTH + 11.0;
  const pitchTex = createPitchTexture(maxAnisotropy);
  disposables.push(pitchTex);

  const turfGeo = new THREE.PlaneGeometry(apronW, apronH);
  const turfMat = new THREE.MeshStandardMaterial({
    map: pitchTex,
    roughness: 0.85,
    metalness: 0.0,
  });
  const turfMesh = new THREE.Mesh(turfGeo, turfMat);
  turfMesh.rotation.x = -Math.PI / 2;
  turfMesh.receiveShadow = !isSoftwareGl;
  stadiumGroup.add(turfMesh);
  disposables.push(turfGeo, turfMat);

  // 1b. Managed 10x Smaller Random-Drop Grass Patches (Fade Away Over 10 Seconds)
  const stainW = 1024;
  const stainH = 664;
  const stainCanvas = document.createElement('canvas');
  stainCanvas.width = stainW;
  stainCanvas.height = stainH;
  const stainCtx = stainCanvas.getContext('2d')!;
  const stainTex = new THREE.CanvasTexture(stainCanvas);
  stainTex.colorSpace = THREE.SRGBColorSpace;
  stainTex.anisotropy = maxAnisotropy;

  const stainGeo = new THREE.PlaneGeometry(PITCH_LENGTH + 4, PITCH_WIDTH + 4);
  const stainMat = new THREE.MeshBasicMaterial({
    map: stainTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const stainMesh = new THREE.Mesh(stainGeo, stainMat);
  stainMesh.rotation.x = -Math.PI / 2;
  stainMesh.position.y = 0.009;
  stadiumGroup.add(stainMesh);
  disposables.push(stainTex, stainGeo, stainMat);

  const worldToStainX = (wx: number) =>
    ((wx + (PITCH_HALF_X + 2)) / (PITCH_LENGTH + 4)) * stainW;
  const worldToStainY = (wz: number) =>
    ((wz + (PITCH_HALF_Z + 2)) / (PITCH_WIDTH + 4)) * stainH;

  const patches: TurfPatch[] = [];
  const MAX_PATCHES = 180;
  let lastRedrawTimer = 0;
  let dirtyPatches = false;

  const pushPatch = (p: TurfPatch) => {
    if (patches.length >= MAX_PATCHES) patches.shift();
    patches.push(p);
    dirtyPatches = true;
  };

  const stampSlideTackleMark = (fromX: number, fromZ: number, toX: number, toZ: number) => {
    const x1 = worldToStainX(fromX);
    const y1 = worldToStainY(fromZ);
    const x2 = worldToStainX(toX);
    const y2 = worldToStainY(toZ);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.25) return;

    const angle = Math.atan2(dy, dx);
    // Drop a couple of tiny random organic drops (~10x smaller than before: ~1.1px size)
    const steps = Math.min(3, Math.max(1, Math.floor(dist / 2.2)));
    for (let s = 0; s < steps; s++) {
      const t = (s + Math.random() * 0.7) / steps;
      const jitterPerp = (Math.random() - 0.5) * 2.2;
      pushPatch({
        x: x1 + dx * t - Math.sin(angle) * jitterPerp,
        y: y1 + dy * t + Math.cos(angle) * jitterPerp,
        angle: angle + (Math.random() - 0.5) * 0.55,
        size: 0.75 + Math.random() * 0.75,
        seed: Math.random() * 100,
        age: 0,
        isMud: true,
      });
    }
  };

  const stampTurfDivot = (x: number, z: number, scale = 1, angle = 0) => {
    pushPatch({
      x: worldToStainX(x) + (Math.random() - 0.5) * 1.4,
      y: worldToStainY(z) + (Math.random() - 0.5) * 1.4,
      angle: angle + (Math.random() - 0.5) * 0.9,
      size: Math.max(0.55, 0.65 * scale * (0.8 + Math.random() * 0.45)),
      seed: Math.random() * 100,
      age: 0,
      isMud: false,
    });
  };

  const renderPatchesToCanvas = () => {
    stainCtx.clearRect(0, 0, stainW, stainH);
    for (const p of patches) {
      const lifeRatio = Math.max(0, 1 - p.age / 10.0);
      if (lifeRatio <= 0.01) continue;

      const alpha = lifeRatio * lifeRatio * (p.isMud ? 0.62 : 0.48);
      stainCtx.save();
      stainCtx.translate(p.x, p.y);
      stainCtx.rotate(p.angle);

      // Randomized asymmetric droplet / splatter silhouette (~10x smaller)
      const r = p.size;
      const tail = r * (1.8 + (p.seed % 1.1));
      const wobble = ((Math.sin(p.seed * 7.3) * 0.35 + 1.0) * r);

      stainCtx.fillStyle = p.isMud
        ? `rgba(48, 36, 18, ${alpha.toFixed(3)})`
        : `rgba(24, 54, 22, ${alpha.toFixed(3)})`;

      stainCtx.beginPath();
      stainCtx.moveTo(-tail, 0);
      stainCtx.bezierCurveTo(-tail * 0.35, -wobble, r * 0.9, -r * 0.95, r * 1.15, 0);
      stainCtx.bezierCurveTo(r * 0.9, r * 0.95, -tail * 0.35, wobble * 0.85, -tail, 0);
      stainCtx.fill();

      // Tiny satellite micro-droplet splash
      const satX = -tail * (0.9 + (p.seed % 0.6));
      const satY = Math.cos(p.seed * 3.7) * r * 1.1;
      stainCtx.beginPath();
      stainCtx.arc(satX, satY, r * 0.36, 0, Math.PI * 2);
      stainCtx.fill();

      stainCtx.restore();
    }
    stainTex.needsUpdate = true;
  };

  const updateTurfMarks = (dt: number) => {
    if (patches.length === 0) {
      if (dirtyPatches) {
        dirtyPatches = false;
        stainCtx.clearRect(0, 0, stainW, stainH);
        stainTex.needsUpdate = true;
      }
      return;
    }

    for (let i = patches.length - 1; i >= 0; i--) {
      patches[i].age += dt;
      if (patches[i].age >= 10.0) {
        patches.splice(i, 1);
        dirtyPatches = true;
      }
    }

    lastRedrawTimer += dt;
    if (dirtyPatches || lastRedrawTimer >= 0.09) {
      lastRedrawTimer = 0;
      dirtyPatches = false;
      renderPatchesToCanvas();
    }
  };

  const clearTurfMarks = () => {
    patches.length = 0;
    dirtyPatches = false;
    stainCtx.clearRect(0, 0, stainW, stainH);
    stainTex.needsUpdate = true;
  };

  // Outer Stadium Concrete Apron
  const outerGeo = new THREE.PlaneGeometry(244, 196);
  const outerMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.88,
    metalness: 0.08,
  });
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.rotation.x = -Math.PI / 2;
  outerMesh.position.y = -0.025;
  outerMesh.receiveShadow = !isSoftwareGl;
  stadiumGroup.add(outerMesh);
  disposables.push(outerGeo, outerMat);

  // 2. Goals with Smart Deformable Diamond-Cord Nets
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.24,
    metalness: 0.42,
  });
  const netTex = createGoalNetTexture(maxAnisotropy);
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    alphaMap: netTex,
    alphaTest: 0.16,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    roughness: 0.6,
    metalness: 0.05,
  });
  disposables.push(postMat, netTex, netMat);

  const goalLeft = buildGoalAssembly(-1, 'X', PITCH_HALF_X, postMat, netMat);
  const goalRight = buildGoalAssembly(1, 'X', PITCH_HALF_X, postMat, netMat);
  const goalNorth = buildGoalAssembly(1, 'Z', PITCH_HALF_Z, postMat, netMat);
  goalNorth.group.rotation.y = Math.PI / 2;
  goalNorth.group.visible = false;

  const goalSouth = buildGoalAssembly(1, 'Z', PITCH_HALF_Z, postMat, netMat);
  goalSouth.group.rotation.y = -Math.PI / 2;
  goalSouth.group.visible = false;

  stadiumGroup.add(goalLeft.group, goalRight.group, goalNorth.group, goalSouth.group);

  // 3. Corner Flags
  const flagPennants: THREE.Mesh[] = [];
  const basePadGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.08, 10);
  const poleGeo = new THREE.CylinderGeometry(0.028, 0.028, 1.38, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.35 });
  const flagGeo = new THREE.PlaneGeometry(0.48, 0.30, 5, 2);
  flagGeo.translate(0.24, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  disposables.push(basePadGeo, poleGeo, poleMat, flagGeo, flagMat);

  for (const cx of [-PITCH_HALF_X, PITCH_HALF_X]) {
    for (const cz of [-PITCH_HALF_Z, PITCH_HALF_Z]) {
      const flagGroup = new THREE.Group();
      flagGroup.position.set(cx, 0, cz);
      const pad = new THREE.Mesh(basePadGeo, postMat);
      pad.position.y = 0.04;
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 0.69;
      const pennant = new THREE.Mesh(flagGeo, flagMat);
      pennant.position.y = 1.21;
      flagGroup.add(pad, pole, pennant);
      stadiumGroup.add(flagGroup);
      flagPennants.push(pennant);
    }
  }

  // 4. Dugouts + Players Entrance Tunnel Arch + Pitchside Broadcast Cameras
  const shelterFrameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.55,
  });
  const shelterGlassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.32,
  });
  const seatHomeMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.6 });
  const seatAwayMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
  const shelterBackGeo = new THREE.BoxGeometry(8.4, 1.85, 0.12);
  const shelterRoofGeo = new THREE.BoxGeometry(8.4, 0.10, 1.4);
  const seatGeo = new THREE.BoxGeometry(0.65, 0.55, 0.5);
  const tunnelArchGeo = new THREE.BoxGeometry(4.4, 2.7, 3.4);
  const tunnelDarkGeo = new THREE.BoxGeometry(3.5, 2.35, 3.6);
  const tunnelDarkMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.9 });
  disposables.push(
    shelterFrameMat,
    shelterGlassMat,
    seatHomeMat,
    seatAwayMat,
    shelterBackGeo,
    shelterRoofGeo,
    seatGeo,
    tunnelArchGeo,
    tunnelDarkGeo,
    tunnelDarkMat
  );

  for (const side of [-1, 1]) {
    const dugout = new THREE.Group();
    dugout.position.set(side * 14.0, 0, -PITCH_HALF_Z - 4.4);
    const back = new THREE.Mesh(shelterBackGeo, shelterGlassMat);
    back.position.set(0, 0.925, -0.55);
    const roof = new THREE.Mesh(shelterRoofGeo, shelterFrameMat);
    roof.position.set(0, 1.85, 0);
    dugout.add(back, roof);

    for (let s = -3; s <= 3; s++) {
      const seat = new THREE.Mesh(seatGeo, side < 0 ? seatHomeMat : seatAwayMat);
      seat.position.set(s * 1.1, 0.32, -0.15);
      dugout.add(seat);
    }
    stadiumGroup.add(dugout);
  }

  // North Center Player Entrance Tunnel
  const tunnelArch = new THREE.Mesh(tunnelArchGeo, shelterFrameMat);
  tunnelArch.position.set(0, 1.35, -PITCH_HALF_Z - 6.8);
  const tunnelVoid = new THREE.Mesh(tunnelDarkGeo, tunnelDarkMat);
  tunnelVoid.position.set(0, 1.175, -PITCH_HALF_Z - 6.7);
  stadiumGroup.add(tunnelArch, tunnelVoid);

  // 5. LED Perimeter Broadcast Boards
  const boards = [
    createSponsorBoardTexture('AIM SPORTS HD', '#0c2340', '#38bdf8'),
    createSponsorBoardTexture('AIM KICK 2026', '#1e3a8a', '#facc15'),
    createSponsorBoardTexture('VANCOUVER WATERFRONT', '#172554', '#f8fafc'),
  ];
  disposables.push(...boards);
  const boardGeo = new THREE.BoxGeometry(9.6, 1.05, 0.18);
  disposables.push(boardGeo);
  const boardMats = boards.map(
    (tex) =>
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.42,
        metalness: 0.18,
        emissive: 0x0f172a,
        emissiveIntensity: 0.38,
      })
  );
  disposables.push(...boardMats);

  for (let i = 0; i < 11; i++) {
    const bx = -50 + i * 10;
    const mat = boardMats[i % boardMats.length];
    if (Math.abs(bx) > 19.0) {
      const north = new THREE.Mesh(boardGeo, mat);
      north.position.set(bx, 0.525, -PITCH_HALF_Z - 4.0);
      stadiumGroup.add(north);
    }
    if (Math.abs(bx) > 5.5) {
      const south = new THREE.Mesh(boardGeo, mat);
      south.position.set(bx, 0.525, PITCH_HALF_Z + 4.0);
      stadiumGroup.add(south);
    }
  }
  for (const gx of [-PITCH_HALF_X - 5.2, PITCH_HALF_X + 5.2]) {
    for (let j = -3; j <= 3; j++) {
      if (j === 0) continue;
      const b = new THREE.Mesh(boardGeo, boardMats[Math.abs(j) % boardMats.length]);
      b.rotation.y = Math.PI / 2;
      b.position.set(gx, 0.525, j * 10.2);
      stadiumGroup.add(b);
    }
  }

  // 6. Architectural Stadium Grandstands, Vomitory Stair Aisles, Tension Roof & Corner Jumbotrons
  const standMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.82,
    metalness: 0.14,
  });
  const tierMat = new THREE.MeshStandardMaterial({
    color: 0x2b394e,
    roughness: 0.78,
    metalness: 0.16,
  });
  const stairAccentMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.72,
    metalness: 0.08,
  });
  const handrailMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.72,
  });
  const roofTrussMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.35,
    metalness: 0.65,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.42,
    metalness: 0.12,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
  });
  const fasciaTex = createSponsorBoardTexture(
    'VANCOUVER WATERFRONT ARENA · AIM SPORTS 4K',
    '#091a38',
    '#38bdf8'
  );
  const fasciaMat = new THREE.MeshStandardMaterial({
    map: fasciaTex,
    roughness: 0.4,
    emissive: 0x0c2340,
    emissiveIntensity: 0.44,
  });
  const jumbotronTex = createSponsorBoardTexture('AIM KICK LIVE · VANCOUVER BC', '#0c192c', '#facc15');
  const jumbotronMat = new THREE.MeshStandardMaterial({
    map: jumbotronTex,
    emissive: 0x1e3a8a,
    emissiveMap: jumbotronTex,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  disposables.push(
    standMat,
    tierMat,
    stairAccentMat,
    handrailMat,
    roofTrussMat,
    canopyMat,
    fasciaTex,
    fasciaMat,
    jumbotronTex,
    jumbotronMat
  );

  const tierCount = 6;
  const createStandWall = (
    length: number,
    rotY: number,
    baseDistX: number,
    baseDistZ: number,
    addCanopy = true
  ) => {
    const g = new THREE.Group();
    for (let t = 0; t < tierCount; t++) {
      const tierGeo = new THREE.BoxGeometry(length, 1.55, 2.35);
      disposables.push(tierGeo);
      const tier = new THREE.Mesh(tierGeo, t % 2 === 0 ? standMat : tierMat);
      tier.position.set(0, 0.8 + t * 1.48, t * 2.15);
      g.add(tier);
    }

    // Stepped Concrete & Safety-Yellow Vomitory Stair Aisles
    const stairGeo = new THREE.BoxGeometry(1.15, 0.18, 1.9);
    disposables.push(stairGeo);
    for (let sx = -length * 0.42; sx <= length * 0.42; sx += 16) {
      for (let t = 0; t < tierCount; t++) {
        const stair = new THREE.Mesh(stairGeo, stairAccentMat);
        stair.position.set(sx, 1.62 + t * 1.48, t * 2.15);
        g.add(stair);
      }
    }

    // Front Pitchside Concourse Wall & Metallic Handrail
    const frontWallGeo = new THREE.BoxGeometry(length, 1.1, 0.35);
    const railGeo = new THREE.BoxGeometry(length, 0.08, 0.08);
    disposables.push(frontWallGeo, railGeo);
    const frontWall = new THREE.Mesh(frontWallGeo, standMat);
    frontWall.position.set(0, 0.55, -1.25);
    const frontRail = new THREE.Mesh(railGeo, handrailMat);
    frontRail.position.set(0, 1.25, -1.25);
    g.add(frontWall, frontRail);

    // Illuminated Mid-Tier Club Level Fascia Ribbon
    const fasciaGeo = new THREE.BoxGeometry(length, 0.72, 0.35);
    disposables.push(fasciaGeo);
    const fascia = new THREE.Mesh(fasciaGeo, fasciaMat);
    fascia.position.set(0, 5.2, 5.2);
    g.add(fascia);

    // Exterior Structural Architectural Columns along back facade
    const extColGeo = new THREE.CylinderGeometry(0.36, 0.44, 13.8, 8);
    disposables.push(extColGeo);
    for (let cx = -length * 0.46; cx <= length * 0.46; cx += 14) {
      const col = new THREE.Mesh(extColGeo, handrailMat);
      col.position.set(cx, 6.9, 12.2);
      g.add(col);
    }

    // Cantilevered Stadium Roof Rim + Radial Trusses
    if (addCanopy) {
      const topH = 0.8 + tierCount * 1.48 + 3.4;
      const canopyGeo = new THREE.BoxGeometry(length + 4, 0.45, 13.5);
      disposables.push(canopyGeo);
      const canopy = new THREE.Mesh(canopyGeo, canopyMat);
      canopy.position.set(0, topH, 7.6);
      canopy.rotation.x = 0.14;
      g.add(canopy);

      const ribGeo = new THREE.BoxGeometry(0.55, 0.75, 14.5);
      disposables.push(ribGeo);
      const ribStep = 14;
      for (let rx = -length * 0.46; rx <= length * 0.46; rx += ribStep) {
        const rib = new THREE.Mesh(ribGeo, roofTrussMat);
        rib.position.set(rx, topH + 0.4, 7.6);
        rib.rotation.x = 0.14;
        g.add(rib);
      }
    }

    g.rotation.y = rotY;
    g.position.set(baseDistX, 0, baseDistZ);
    stadiumGroup.add(g);
  };

  createStandWall(118, Math.PI, 0, -PITCH_HALF_Z - 7.8, true);
  createStandWall(118, 0, 0, PITCH_HALF_Z + 7.8, false); // Open south foreground roof for clean broadcast angle
  createStandWall(78, -Math.PI / 2, -PITCH_HALF_X - 8.6, 0, true);
  createStandWall(78, Math.PI / 2, PITCH_HALF_X + 8.6, 0, true);

  // Enclosed Corner Bowls + Corner Jumbotrons
  const cornerGeo = new THREE.BoxGeometry(20, 9.6, 13.5);
  const screenGeo = new THREE.BoxGeometry(13.5, 5.6, 0.65);
  const frameGeo = new THREE.BoxGeometry(14.5, 6.4, 0.9);
  disposables.push(cornerGeo, screenGeo, frameGeo);

  const cornerSpecs: Array<[number, number, number, boolean]> = [
    [-PITCH_HALF_X - 11.5, -PITCH_HALF_Z - 10.5, Math.PI * 0.75, true],
    [PITCH_HALF_X + 11.5, -PITCH_HALF_Z - 10.5, -Math.PI * 0.75, true],
    [-PITCH_HALF_X - 11.5, PITCH_HALF_Z + 10.5, Math.PI * 0.25, false],
    [PITCH_HALF_X + 11.5, PITCH_HALF_Z + 10.5, -Math.PI * 0.25, false],
  ];
  for (const [cx, cz, ry, hasJumbotron] of cornerSpecs) {
    const cg = new THREE.Group();
    cg.position.set(cx, 0, cz);
    cg.rotation.y = ry;
    const bowl = new THREE.Mesh(cornerGeo, standMat);
    bowl.position.y = 4.8;
    cg.add(bowl);

    if (hasJumbotron) {
      const frame = new THREE.Mesh(frameGeo, roofTrussMat);
      frame.position.set(0, 14.5, -2.5);
      const screen = new THREE.Mesh(screenGeo, jumbotronMat);
      screen.position.set(0, 14.5, -2.0);
      cg.add(frame, screen);
    }
    stadiumGroup.add(cg);
  }

  // Floodlight Towers & Overhead Sky-Cam Tension Cables
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.4,
    metalness: 0.65,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef3c7,
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });
  const pylonGeo = new THREE.CylinderGeometry(0.45, 0.72, 30, 10);
  const headGeo = new THREE.BoxGeometry(5.6, 2.8, 0.75);
  const lampPanelGeo = new THREE.PlaneGeometry(5.2, 2.4);
  disposables.push(pylonMat, lampMat, pylonGeo, headGeo, lampPanelGeo);

  const floodlightBeams: THREE.Mesh[] = [];
  const beamGeo = new THREE.ConeGeometry(16.5, 42, 16, 1, true);
  beamGeo.translate(0, -21, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(beamGeo, beamMat);

  for (const px of [-PITCH_HALF_X - 14.5, PITCH_HALF_X + 14.5]) {
    for (const pz of [-PITCH_HALF_Z - 14.5, PITCH_HALF_Z + 14.5]) {
      const tower = new THREE.Group();
      tower.position.set(px, 0, pz);
      const mast = new THREE.Mesh(pylonGeo, pylonMat);
      mast.position.y = 15;
      const head = new THREE.Mesh(headGeo, pylonMat);
      head.position.y = 30.2;
      head.lookAt(0, 0, 0);
      const glow = new THREE.Mesh(lampPanelGeo, lampMat);
      glow.position.z = 0.42;
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.z = 0.45;
      beam.visible = false;
      floodlightBeams.push(beam);
      head.add(glow, beam);
      tower.add(mast, head);
      stadiumGroup.add(tower);
    }
  }

  // Diagonal Overhead Spidercam Gantry Cables (Subtle broadcast realism)
  const cableMat = new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.28 });
  disposables.push(cableMat);
  for (const diag of [
    [
      new THREE.Vector3(-PITCH_HALF_X - 14.5, 29.8, -PITCH_HALF_Z - 14.5),
      new THREE.Vector3(PITCH_HALF_X + 14.5, 29.8, PITCH_HALF_Z + 14.5),
    ],
    [
      new THREE.Vector3(PITCH_HALF_X + 14.5, 29.8, -PITCH_HALF_Z - 14.5),
      new THREE.Vector3(-PITCH_HALF_X - 14.5, 29.8, PITCH_HALF_Z + 14.5),
    ],
  ]) {
    const cg = new THREE.BufferGeometry().setFromPoints(diag);
    disposables.push(cg);
    stadiumGroup.add(new THREE.Line(cg, cableMat));
  }

  // 7. Dense Audience AI Spectators (Jersey Torso + Head InstancedMeshes with Section Allegiance)
  const crowdBodyGeo = new THREE.CylinderGeometry(0.22, 0.25, 0.52, 7);
  const crowdHeadGeo = new THREE.SphereGeometry(0.145, 7, 6);
  const crowdBodyMat = new THREE.MeshStandardMaterial({
    roughness: 0.72,
    metalness: 0.05,
  });
  const crowdHeadMat = new THREE.MeshStandardMaterial({
    roughness: 0.62,
    metalness: 0.02,
  });
  disposables.push(crowdBodyGeo, crowdHeadGeo, crowdBodyMat, crowdHeadMat);

  const crowdPositions: number[] = [];
  const crowdColors: THREE.Color[] = [];
  const crowdHeadColors: THREE.Color[] = [];
  const crowdAllegiancesList: number[] = [];

  const homePalette = [new THREE.Color(0x1d4ed8), new THREE.Color(0x2563eb), new THREE.Color(0x38bdf8), new THREE.Color(0xf8fafc)];
  const awayPalette = [new THREE.Color(0xdc2626), new THREE.Color(0xf8fafc), new THREE.Color(0x991b1b), new THREE.Color(0xfacc15)];
  const mixPalette = [
    new THREE.Color(0x1d4ed8),
    new THREE.Color(0xdc2626),
    new THREE.Color(0xf8fafc),
    new THREE.Color(0x059669),
    new THREE.Color(0xfacc15),
    new THREE.Color(0x0f172a),
  ];
  const skinPalette = [
    new THREE.Color(0xf1c27d),
    new THREE.Color(0xd29b70),
    new THREE.Color(0x8d5524),
    new THREE.Color(0xffdbac),
  ];

  const addFan = (px: number, py: number, pz: number, allegiance: number) => {
    crowdPositions.push(px, py, pz);
    crowdAllegiancesList.push(allegiance);
    const pal = allegiance === 0 ? homePalette : allegiance === 1 ? awayPalette : mixPalette;
    crowdColors.push(pal[Math.floor(Math.random() * pal.length)]);
    crowdHeadColors.push(skinPalette[Math.floor(Math.random() * skinPalette.length)]);
  };

  for (let tier = 0; tier < tierCount; tier++) {
    const y = 1.82 + tier * 1.48;
    for (let x = -56; x <= 56; x += 1.05) {
      if ((Math.abs(Math.round(x * 7)) + tier) % 11 === 0) continue;
      const alg = x < -14 ? 0 : x > 14 ? 1 : -1;
      addFan(x + (Math.random() - 0.5) * 0.24, y, -PITCH_HALF_Z - 7.8 - tier * 2.15, alg);

      if ((Math.abs(Math.round(x * 5)) + tier) % 9 !== 0) {
        addFan(x + (Math.random() - 0.5) * 0.24, y, PITCH_HALF_Z + 7.8 + tier * 2.15, alg);
      }
    }
    for (let z = -35; z <= 35; z += 1.1) {
      if ((Math.abs(Math.round(z * 6)) + tier) % 10 === 0) continue;
      // West End (behind Home GK) = Home Ultras; East End = Away Ultras
      addFan(-PITCH_HALF_X - 8.6 - tier * 2.15, y, z + (Math.random() - 0.5) * 0.24, 0);
      addFan(PITCH_HALF_X + 8.6 + tier * 2.15, y, z + (Math.random() - 0.5) * 0.24, 1);
    }
  }

  const crowdCount = crowdPositions.length / 3;
  const crowdMesh = new THREE.InstancedMesh(crowdBodyGeo, crowdBodyMat, crowdCount);
  const crowdHeadMesh = new THREE.InstancedMesh(crowdHeadGeo, crowdHeadMat, crowdCount);
  const crowdBasePositions = new Float32Array(crowdPositions);
  const azimuths = new Float32Array(crowdCount);
  const allegiances = new Int8Array(crowdAllegiancesList);
  const scales = new Float32Array(crowdCount);
  const seeds = new Float32Array(crowdCount);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < crowdCount; i++) {
    const px = crowdBasePositions[i * 3];
    const py = crowdBasePositions[i * 3 + 1];
    const pz = crowdBasePositions[i * 3 + 2];
    const s = 0.88 + (i % 5) * 0.05;
    scales[i] = s;
    azimuths[i] = Math.atan2(pz, px);
    seeds[i] = Math.random();

    dummy.position.set(px, py, pz);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, dummy.matrix);
    crowdMesh.setColorAt(i, crowdColors[i]);

    dummy.position.set(px, py + 0.39 * s, pz);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    crowdHeadMesh.setMatrixAt(i, dummy.matrix);
    crowdHeadMesh.setColorAt(i, crowdHeadColors[i]);
  }
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();

  crowdHeadMesh.instanceMatrix.needsUpdate = true;
  if (crowdHeadMesh.instanceColor) crowdHeadMesh.instanceColor.needsUpdate = true;
  crowdHeadMesh.computeBoundingSphere();

  stadiumGroup.add(crowdMesh, crowdHeadMesh);

  // 8. Downtown Vancouver Waterfront Skyline, Harbour Centre, Canada Place & North Shore Mountains
  buildDowntownVancouver(stadiumGroup, disposables);

  scene.add(stadiumGroup);

  const crowdSeats: CrowdSeatData = {
    count: crowdCount,
    basePositions: crowdBasePositions,
    azimuths,
    allegiances,
    scales,
    seeds,
  };

  return {
    stadiumGroup,
    goalLeft,
    goalRight,
    goalNorth,
    goalSouth,
    crowdMesh,
    crowdHeadMesh,
    crowdSeats,
    crowdBasePositions,
    crowdCount,
    flagPennants,
    floodlightBeams,
    stampSlideTackleMark,
    stampTurfDivot,
    updateTurfMarks,
    clearTurfMarks,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      goalLeft.netMesh.geometry.dispose();
      goalRight.netMesh.geometry.dispose();
      goalNorth.netMesh.geometry.dispose();
      goalSouth.netMesh.geometry.dispose();
    },
  };
}

export function buildSoccerPlayerRig(
  geos: SharedRigGeometries,
  club: ClubInfo,
  design: UniformDesign,
  isGk: boolean,
  jersey: number,
  shadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
  playerName = club.shortName,
  role: PlayerRole = isGk ? 'GK' : 'MID',
  attributes?: PlayerAttributes
): { rig: PlayerRig; dispose: () => void } {
  const effectiveDesign: UniformDesign = isGk
    ? {
        ...design,
        pattern: 'CENTER_PANEL',
        primaryHex: club.gkHex,
        binaryHex: '#0f172a',
        shortsHex: '#0f172a',
        socksHex: club.gkHex,
      }
    : design;

  const dna = synthesizePlayerDNA(
    playerName,
    jersey,
    role,
    attributes,
    effectiveDesign.accentHex
  );

  return convertSpritesToSyntheticBodyParts(
    geos,
    dna,
    jersey,
    playerName,
    effectiveDesign,
    club.shortName,
    isGk,
    false,
    shadowTex,
    isSoftwareGl
  );
}

export function buildRefereeRig(
  geos: SharedRigGeometries,
  shadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
  isLinesman = false
): { rig: PlayerRig; dispose: () => void } {
  const refDesign: UniformDesign = {
    slot: 'HOME',
    pattern: 'CENTER_PANEL',
    primaryHex: '#facc15',
    binaryHex: '#eab308',
    accentHex: '#0f172a',
    shortsHex: '#0f172a',
    socksHex: '#0f172a',
    collarHex: '#0f172a',
    sponsorText: 'FIFA',
  };
  const dna = synthesizePlayerDNA(
    isLinesman ? 'Linesman' : 'Referee',
    0,
    'MID',
    undefined,
    '#0f172a'
  );
  return convertSpritesToSyntheticBodyParts(
    geos,
    dna,
    0,
    isLinesman ? 'AR' : 'REF',
    refDesign,
    'REF',
    false,
    isLinesman,
    shadowTex,
    isSoftwareGl
  );
}

export function createBallMesh(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): { mesh: THREE.Mesh; shadow: THREE.Mesh; dispose: () => void } {
  const tex = createSoccerBallTexture(maxAnisotropy);
  const geo = new THREE.SphereGeometry(BALL_RADIUS, 20, 16);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.35,
    metalness: 0.08,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = !isSoftwareGl;

  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(BALL_RADIUS * 3.1, BALL_RADIUS * 3.1);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;

  return {
    mesh,
    shadow,
    dispose: () => {
      tex.dispose();
      geo.dispose();
      mat.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
    },
  };
}
