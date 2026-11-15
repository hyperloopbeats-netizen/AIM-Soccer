import * as THREE from 'three';
import { ClubInfo, PlayerAnimAction, PlayerAttributes, PlayerRole, UniformDesign } from '../types';
import { getRelativeLuminance, paintPatternRegion } from './uniformDesigner';

export interface PlayerBodyDna {
  seed: number;
  heightScale: number;
  shoulderScale: number;
  skinHex: string;
  hairHex: string;
  hairStyle: 'FADE' | 'FLOW' | 'CURL_CROWN' | 'CREST';
  facialHair: boolean;
  cleatHex: string;
}

export interface SyntheticBodyRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  chestGroup: THREE.Group;
  jerseySkirt: THREE.Mesh;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  head: THREE.Group;
  shadowMesh: THREE.Mesh;
}

export interface SharedSyntheticBodyGeometries {
  chestLatheGeo: THREE.LatheGeometry;
  jerseySkirtGeo: THREE.CylinderGeometry;
  collarGeo: THREE.TorusGeometry;
  neckGeo: THREE.CylinderGeometry;
  pelvisGeo: THREE.CylinderGeometry;
  headGeo: THREE.SphereGeometry;
  hairCapGeo: THREE.SphereGeometry;
  hairFlowGeo: THREE.BoxGeometry;
  hairAfroGeo: THREE.SphereGeometry;
  hairCrestGeo: THREE.BoxGeometry;
  thighLatheGeo: THREE.LatheGeometry;
  shortsLegGeo: THREE.CylinderGeometry;
  calfLatheGeo: THREE.LatheGeometry;
  cleatUpperGeo: THREE.BoxGeometry;
  cleatSoleGeo: THREE.BoxGeometry;
  deltoidGeo: THREE.SphereGeometry;
  sleeveGeo: THREE.CylinderGeometry;
  upperArmGeo: THREE.CylinderGeometry;
  forearmGeo: THREE.CylinderGeometry;
  handGeo: THREE.SphereGeometry;
  gkHandGeo: THREE.BoxGeometry;
  armbandGeo: THREE.CylinderGeometry;
  shadowGeo: THREE.PlaneGeometry;
  flagStickGeo: THREE.CylinderGeometry;
  flagClothGeo: THREE.PlaneGeometry;
  dispose: () => void;
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

/**
 * Stage 1 (Smart AI DNA Profiler):
 * Derives realistic anthropometric proportions, skin/hair phenotype, and kit boot DNA.
 */
export function synthesizePlayerDNA(
  name: string,
  jersey: number,
  role: PlayerRole,
  attributes: PlayerAttributes | undefined,
  clubAccentHex: string
): PlayerBodyDna {
  const seed = hashString(`${name}_${jersey}_${role}`);
  const phys = attributes?.physical ?? 76;
  const pace = attributes?.pace ?? 78;

  const baseHeight =
    role === 'GK' ? 1.04 : role === 'DEF' ? 1.01 : role === 'FWD' ? 0.99 : 0.98;
  const heightScale = Math.max(0.93, Math.min(1.08, baseHeight + ((seed % 9) - 4) * 0.012));
  const shoulderScale =
    0.94 + Math.max(0, phys - 65) * 0.0045 - Math.max(0, pace - 88) * 0.002;

  const skinPalette = ['#f3c6a5', '#e0ac84', '#c68652', '#9b643b', '#6d4022', '#ffdbbc'];
  const hairPalette = ['#0f172a', '#291d14', '#4a3222', '#78350f', '#b45309', '#1e293b'];
  const hairStyles: PlayerBodyDna['hairStyle'][] = ['FADE', 'FLOW', 'CURL_CROWN', 'CREST'];
  const cleatPalette = [clubAccentHex, '#38bdf8', '#facc15', '#f8fafc', '#fb7185', '#10b981'];

  return {
    seed,
    heightScale,
    shoulderScale,
    skinHex: skinPalette[seed % skinPalette.length],
    hairHex: hairPalette[(seed >> 3) % hairPalette.length],
    hairStyle: hairStyles[(seed >> 6) % hairStyles.length],
    facialHair: (seed >> 9) % 3 === 0,
    cleatHex: cleatPalette[(seed >> 11) % cleatPalette.length],
  };
}

/**
 * Shared sculptural Lathe & anatomical segment geometries for 12-part synthetic rigs.
 */
export function createSharedSyntheticBodyGeometries(): SharedSyntheticBodyGeometries {
  // Sculpted Athletic Ribcage -> Chest -> Tapered Waist -> Hem Flare
  const chestPts = [
    new THREE.Vector2(0.01, -0.27),
    new THREE.Vector2(0.185, -0.26),
    new THREE.Vector2(0.175, -0.14),
    new THREE.Vector2(0.205, 0.0),
    new THREE.Vector2(0.242, 0.14),
    new THREE.Vector2(0.232, 0.24),
    new THREE.Vector2(0.125, 0.275),
    new THREE.Vector2(0.01, 0.28),
  ];
  const chestLatheGeo = new THREE.LatheGeometry(chestPts, 16);

  // Subtle loose jersey hem skirt for cloth secondary motion
  const jerseySkirtGeo = new THREE.CylinderGeometry(0.19, 0.215, 0.14, 14, 1, true);
  const collarGeo = new THREE.TorusGeometry(0.105, 0.024, 8, 16);
  const neckGeo = new THREE.CylinderGeometry(0.062, 0.074, 0.11, 10);
  const pelvisGeo = new THREE.CylinderGeometry(0.195, 0.205, 0.21, 14);

  const headGeo = new THREE.SphereGeometry(0.148, 16, 14);
  const hairCapGeo = new THREE.SphereGeometry(0.156, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const hairFlowGeo = new THREE.BoxGeometry(0.19, 0.085, 0.22);
  const hairAfroGeo = new THREE.SphereGeometry(0.188, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.68);
  const hairCrestGeo = new THREE.BoxGeometry(0.075, 0.095, 0.20);

  // Sculpted Quadriceps Thigh
  const thighPts = [
    new THREE.Vector2(0.01, -0.16),
    new THREE.Vector2(0.066, -0.155),
    new THREE.Vector2(0.084, -0.02),
    new THREE.Vector2(0.090, 0.09),
    new THREE.Vector2(0.076, 0.15),
    new THREE.Vector2(0.01, 0.155),
  ];
  const thighLatheGeo = new THREE.LatheGeometry(thighPts, 12);
  const shortsLegGeo = new THREE.CylinderGeometry(0.098, 0.108, 0.18, 10);

  // Sculpted Calf with Shin Guard Contour
  const calfPts = [
    new THREE.Vector2(0.01, -0.15),
    new THREE.Vector2(0.044, -0.145),
    new THREE.Vector2(0.056, -0.04),
    new THREE.Vector2(0.070, 0.06),
    new THREE.Vector2(0.062, 0.145),
    new THREE.Vector2(0.01, 0.15),
  ];
  const calfLatheGeo = new THREE.LatheGeometry(calfPts, 12);

  // Split Pro Cleat Upper + Studded Sole Plate
  const cleatUpperGeo = new THREE.BoxGeometry(0.115, 0.072, 0.235);
  const cleatSoleGeo = new THREE.BoxGeometry(0.122, 0.022, 0.245);

  const deltoidGeo = new THREE.SphereGeometry(0.078, 10, 8);
  const sleeveGeo = new THREE.CylinderGeometry(0.068, 0.062, 0.15, 10);
  const upperArmGeo = new THREE.CylinderGeometry(0.052, 0.044, 0.22, 8);
  const forearmGeo = new THREE.CylinderGeometry(0.044, 0.034, 0.22, 8);
  const handGeo = new THREE.SphereGeometry(0.046, 8, 8);
  const gkHandGeo = new THREE.BoxGeometry(0.095, 0.115, 0.045);
  const armbandGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.055, 10);

  const shadowGeo = new THREE.PlaneGeometry(1.12, 1.12);
  const flagStickGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.48, 6);
  const flagClothGeo = new THREE.PlaneGeometry(0.30, 0.22);

  return {
    chestLatheGeo,
    jerseySkirtGeo,
    collarGeo,
    neckGeo,
    pelvisGeo,
    headGeo,
    hairCapGeo,
    hairFlowGeo,
    hairAfroGeo,
    hairCrestGeo,
    thighLatheGeo,
    shortsLegGeo,
    calfLatheGeo,
    cleatUpperGeo,
    cleatSoleGeo,
    deltoidGeo,
    sleeveGeo,
    upperArmGeo,
    forearmGeo,
    handGeo,
    gkHandGeo,
    armbandGeo,
    shadowGeo,
    flagStickGeo,
    flagClothGeo,
    dispose: () => {
      chestLatheGeo.dispose();
      jerseySkirtGeo.dispose();
      collarGeo.dispose();
      neckGeo.dispose();
      pelvisGeo.dispose();
      headGeo.dispose();
      hairCapGeo.dispose();
      hairFlowGeo.dispose();
      hairAfroGeo.dispose();
      hairCrestGeo.dispose();
      thighLatheGeo.dispose();
      shortsLegGeo.dispose();
      calfLatheGeo.dispose();
      cleatUpperGeo.dispose();
      cleatSoleGeo.dispose();
      deltoidGeo.dispose();
      sleeveGeo.dispose();
      upperArmGeo.dispose();
      forearmGeo.dispose();
      handGeo.dispose();
      gkHandGeo.dispose();
      armbandGeo.dispose();
      shadowGeo.dispose();
      flagStickGeo.dispose();
      flagClothGeo.dispose();
    },
  };
}

/**
 * Stage 2a (Smart AI 2D Cloth & Kit Sprite Generator):
 * Synthesizes woven garment shading, anatomical fabric folds, sponsor graphics, collar seams, and squad number.
 */
function generateAiGarmentSpriteTexture(
  jersey: number,
  playerName: string,
  design: UniformDesign,
  clubShortName: string
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base uniform pattern across cylinder unwrap
  paintPatternRegion(ctx, 0, 0, w, h, design);

  // Breathable mesh micro-weave & anatomical torso crease shading
  for (let y = 0; y < h; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(0, y, w, 2);
  }

  // Side seam ribs & waist fabric compression folds
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(118, 16, 12, h - 24);
  ctx.fillRect(382, 16, 12, h - 24);

  const foldGrad = ctx.createLinearGradient(0, h * 0.58, 0, h);
  foldGrad.addColorStop(0, 'rgba(0,0,0,0)');
  foldGrad.addColorStop(0.55, 'rgba(0,0,0,0.09)');
  foldGrad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(0, h * 0.58, w, h * 0.42);

  // Collar piping & hem border
  ctx.fillStyle = design.collarHex;
  ctx.fillRect(0, 0, w, 18);
  ctx.fillStyle = design.accentHex;
  ctx.fillRect(0, h - 8, w, 8);

  const numColor =
    getRelativeLuminance(design.primaryHex) > 0.62 &&
    getRelativeLuminance(design.binaryHex) > 0.62
      ? '#0f172a'
      : '#ffffff';
  const outlineColor = numColor === '#ffffff' ? '#090d16' : '#f8fafc';

  // LatheGeometry U=0/1 wraps back/front cleanly; back sits around U=0.5 (x=256)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Surname above back squad number
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.lineWidth = 4;
  ctx.strokeStyle = outlineColor;
  const surname = playerName.toUpperCase().slice(0, 10);
  ctx.strokeText(surname, 256, 48);
  ctx.fillStyle = numColor;
  ctx.fillText(surname, 256, 48);

  ctx.font = '700 104px "Antonio", sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeText(String(jersey), 256, 146);
  ctx.fillText(String(jersey), 256, 146);

  // Front crest & sponsor on cylinder seams (edges x ~42 and x ~470)
  ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(clubShortName, 44, 58);
  ctx.fillText(clubShortName, 468, 58);

  ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(design.sponsorText.slice(0, 8), 44, 118);
  ctx.fillText(design.sponsorText.slice(0, 8), 468, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Stage 2b (Smart AI Lower-Body Shorts/Socks Sprite Generator):
 * Creates compression sock rings + tailored shorts trim sprite texture.
 */
function generateAiSocksSpriteTexture(design: UniformDesign): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = design.socksHex;
  ctx.fillRect(0, 0, 128, 128);

  // Top turnover band in binary color + accent stripe
  ctx.fillStyle = design.binaryHex;
  ctx.fillRect(0, 0, 128, 26);
  ctx.fillStyle = design.accentHex;
  ctx.fillRect(0, 26, 128, 8);

  // Compression rib lines & ankle tape
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  for (let y = 40; y < 96; y += 8) {
    ctx.fillRect(0, y, 128, 2);
  }
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 108, 128, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Stage 2c (Smart AI Facial/Head Sprite Atlas Generator):
 * Generates realistic stylized athletic face + hairline shading aligned to front (+Z) sphere UVs.
 */
function generateAiFaceSpriteTexture(dna: PlayerBodyDna): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = dna.skinHex;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle cheekbone & jawline gradient
  const jawGrad = ctx.createLinearGradient(0, 68, 0, 128);
  jawGrad.addColorStop(0, 'rgba(0,0,0,0)');
  jawGrad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = jawGrad;
  ctx.fillRect(0, 68, 256, 60);

  // Back of head / nape hair fade (Cylinder/Sphere U=0.25 sits at +Z front in Three.js SphereGeometry!)
  // Wait: Three.js SphereGeometry places +Z at phi = PI/2 -> u = 0.25 (x = 64) or u = 0.75 depending on convention.
  // Let's paint front features symmetrically at u=0.25 (x=64) AND back hair at u=0.75 (x=192) -> wait:
  // Actually in Three.js SphereGeometry, theta/phi starts at -X (u=0), sweeps -X -> +Z (u=0.25) -> +X (u=0.5) -> -Z (u=0.75).
  // So +Z (character forward) is centered cleanly at u = 0.25 => x = 64! Let's verify: x=R*sin(theta)*cos(phi)? No: Three.js SphereGeometry:
  // x = -r * cos(phiStart + u*2pi) * sin(theta)
  // z =  r * sin(phiStart + u*2pi) * sin(theta)
  // At u=0.25 -> phi=PI/2 -> cos=0, sin=1 -> +Z! Exact!
  const fx = 64;

  // Eyebrows
  ctx.fillStyle = dna.hairHex;
  ctx.fillRect(fx - 16, 48, 10, 3);
  ctx.fillRect(fx + 6, 48, 10, 3);

  // Eyes
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(fx - 14, 54, 7, 5);
  ctx.fillRect(fx + 7, 54, 7, 5);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(fx - 12, 55, 4, 4);
  ctx.fillRect(fx + 8, 55, 4, 4);

  // Nose bridge shadow + mouth
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(fx - 2, 58, 4, 13);
  ctx.fillStyle = 'rgba(95, 38, 32, 0.65)';
  ctx.fillRect(fx - 6, 80, 12, 3);

  // Optional stubble / beard
  if (dna.facialHair) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.arc(fx, 80, 16, 0.15, Math.PI - 0.15);
    ctx.fill();
  }

  // Hairline crown & nape fade
  ctx.fillStyle = dna.hairHex;
  ctx.fillRect(0, 0, 256, 34);
  ctx.fillRect(110, 28, 146, 54); // back/sides hairline taper

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Stage 3 (Synthetic Body-Part 3D Converter):
 * Assembles the multi-part articulated skeleton & mapped garment sprites into a cohesive humanoid athlete.
 */
export function convertSpritesToSyntheticBodyParts(
  geos: SharedSyntheticBodyGeometries,
  dna: PlayerBodyDna,
  jersey: number,
  playerName: string,
  design: UniformDesign,
  clubShortName: string,
  isGk: boolean,
  hasLinesmanFlag: boolean,
  shadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean
): { rig: SyntheticBodyRig; dispose: () => void } {
  const effectiveDesign: UniformDesign = isGk
    ? {
        ...design,
        pattern: 'CENTER_PANEL',
        shortsHex: '#0f172a',
        socksHex: design.primaryHex,
      }
    : design;

  const jerseyTex = generateAiGarmentSpriteTexture(jersey, playerName, effectiveDesign, clubShortName);
  const socksTex = generateAiSocksSpriteTexture(effectiveDesign);
  const faceTex = generateAiFaceSpriteTexture(dna);

  const root = new THREE.Group();
  root.scale.set(dna.shoulderScale, dna.heightScale, 1.0);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const jerseyMat = new THREE.MeshStandardMaterial({
    map: jerseyTex,
    roughness: 0.64,
    metalness: 0.05,
  });
  const skirtMat = new THREE.MeshStandardMaterial({
    color: effectiveDesign.primaryHex,
    roughness: 0.66,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: effectiveDesign.pattern === 'SHOULDER_YOKE' ? effectiveDesign.binaryHex : effectiveDesign.primaryHex,
    roughness: 0.62,
    metalness: 0.05,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: effectiveDesign.collarHex,
    roughness: 0.45,
    metalness: 0.14,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: effectiveDesign.shortsHex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const socksMat = new THREE.MeshStandardMaterial({
    map: socksTex,
    roughness: 0.70,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: dna.skinHex,
    roughness: 0.54,
    metalness: 0.02,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.54,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: dna.hairHex,
    roughness: 0.85,
  });
  const cleatMat = new THREE.MeshStandardMaterial({
    color: dna.cleatHex,
    roughness: 0.24,
    metalness: 0.35,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.45,
    metalness: 0.5,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.38,
    metalness: 0.12,
  });

  // 1. Pelvis / Shorts Waist Core
  const pelvis = new THREE.Mesh(geos.pelvisGeo, shortsMat);
  pelvis.position.y = 0.73;
  pelvis.scale.set(1.04, 1, 0.78);
  pelvis.castShadow = !isSoftwareGl;
  bodyPivot.add(pelvis);

  // 2. Articulated Upper Chest Group (allows genuine waist-to-shoulder torsion & breathing)
  const chestGroup = new THREE.Group();
  chestGroup.position.y = 0.82;
  bodyPivot.add(chestGroup);

  const chestMesh = new THREE.Mesh(geos.chestLatheGeo, jerseyMat);
  chestMesh.position.y = 0.26;
  chestMesh.scale.set(1.06, 1.0, 0.74);
  chestMesh.castShadow = !isSoftwareGl;
  chestGroup.add(chestMesh);

  // Cloth Jersey Hem Skirt (subtle velocity-reactive cloth flare)
  const jerseySkirt = new THREE.Mesh(geos.jerseySkirtGeo, skirtMat);
  jerseySkirt.position.y = -0.01;
  jerseySkirt.scale.set(1.05, 1.0, 0.76);
  chestGroup.add(jerseySkirt);

  const collar = new THREE.Mesh(geos.collarGeo, trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.535;
  chestGroup.add(collar);

  const neck = new THREE.Mesh(geos.neckGeo, skinMat);
  neck.position.y = 0.57;
  chestGroup.add(neck);

  // 3. Head + Facial Sprite Atlas + DNA Hair Sculpture
  const head = new THREE.Group();
  head.position.y = 0.72;
  const headMesh = new THREE.Mesh(geos.headGeo, faceMat);
  headMesh.castShadow = !isSoftwareGl;
  head.add(headMesh);

  const hairCap = new THREE.Mesh(geos.hairCapGeo, hairMat);
  hairCap.position.y = 0.015;
  hairCap.rotation.x = -0.22;
  head.add(hairCap);

  if (dna.hairStyle === 'FLOW') {
    const flow = new THREE.Mesh(geos.hairFlowGeo, hairMat);
    flow.position.set(0, 0.125, -0.02);
    flow.rotation.x = -0.18;
    head.add(flow);
  } else if (dna.hairStyle === 'CURL_CROWN') {
    const afro = new THREE.Mesh(geos.hairAfroGeo, hairMat);
    afro.position.set(0, 0.045, -0.015);
    head.add(afro);
  } else if (dna.hairStyle === 'CREST') {
    const crest = new THREE.Mesh(geos.hairCrestGeo, hairMat);
    crest.position.set(0, 0.145, 0.01);
    head.add(crest);
  }
  chestGroup.add(head);

  // 4. Articulated 2-Segment Arms (Deltoid -> Upper Arm -> Elbow -> Forearm -> Hand/Glove)
  let linesmanFlagMat: THREE.MeshStandardMaterial | null = null;
  const buildArm = (offsetX: number, isCaptainArm: boolean, carryFlag: boolean) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(offsetX, 0.46, 0);

    const deltoid = new THREE.Mesh(geos.deltoidGeo, sleeveMat);
    const sleeve = new THREE.Mesh(geos.sleeveGeo, sleeveMat);
    sleeve.position.y = -0.065;
    const upperArm = new THREE.Mesh(geos.upperArmGeo, isGk ? sleeveMat : skinMat);
    upperArm.position.y = -0.12;
    shoulder.add(deltoid, sleeve, upperArm);

    if (isCaptainArm) {
      const band = new THREE.Mesh(geos.armbandGeo, cleatMat);
      band.position.y = -0.145;
      shoulder.add(band);
    }

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.23, 0);
    const forearm = new THREE.Mesh(geos.forearmGeo, isGk ? sleeveMat : skinMat);
    forearm.position.y = -0.105;
    const hand = new THREE.Mesh(isGk ? geos.gkHandGeo : geos.handGeo, isGk ? gloveMat : skinMat);
    hand.position.y = -0.22;
    elbow.add(forearm, hand);

    if (carryFlag) {
      const stick = new THREE.Mesh(geos.flagStickGeo, gloveMat);
      stick.rotation.x = Math.PI / 2;
      stick.position.set(0, -0.22, 0.22);
      linesmanFlagMat = new THREE.MeshStandardMaterial({ color: 0xf97316, side: THREE.DoubleSide });
      const cloth = new THREE.Mesh(geos.flagClothGeo, linesmanFlagMat);
      cloth.position.set(0, -0.22, 0.34);
      cloth.rotation.y = Math.PI / 2;
      elbow.add(stick, cloth);
    }

    shoulder.add(elbow);
    chestGroup.add(shoulder);
    return { shoulder, elbow };
  };

  const isCaptain = jersey === 8 || jersey === 10;
  const leftArm = buildArm(-0.29, isCaptain, false);
  const rightArm = buildArm(0.29, false, hasLinesmanFlag);

  // 5. Articulated 2-Segment Legs + Ankle/Cleat Joints
  const buildLeg = (offsetX: number) => {
    const hip = new THREE.Group();
    hip.position.set(offsetX, 0.65, 0);

    const shortsLeg = new THREE.Mesh(geos.shortsLegGeo, shortsMat);
    shortsLeg.position.y = -0.095;
    hip.add(shortsLeg);

    const thigh = new THREE.Mesh(geos.thighLatheGeo, skinMat);
    thigh.position.y = -0.165;
    thigh.castShadow = !isSoftwareGl;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.32, 0);
    const calf = new THREE.Mesh(geos.calfLatheGeo, socksMat);
    calf.position.y = -0.15;
    calf.castShadow = !isSoftwareGl;
    knee.add(calf);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.30, 0);
    const cleatUpper = new THREE.Mesh(geos.cleatUpperGeo, cleatMat);
    cleatUpper.position.set(0, 0.01, 0.048);
    const cleatSole = new THREE.Mesh(geos.cleatSoleGeo, soleMat);
    cleatSole.position.set(0, -0.025, 0.048);
    ankle.add(cleatUpper, cleatSole);
    knee.add(ankle);

    hip.add(knee);
    bodyPivot.add(hip);
    return { hip, knee, ankle };
  };

  const leftLeg = buildLeg(-0.115);
  const rightLeg = buildLeg(0.115);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadowMesh = new THREE.Mesh(geos.shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.015;
  root.add(shadowMesh);

  return {
    rig: {
      root,
      bodyPivot,
      chestGroup,
      jerseySkirt,
      leftHip: leftLeg.hip,
      leftKnee: leftLeg.knee,
      leftAnkle: leftLeg.ankle,
      rightHip: rightLeg.hip,
      rightKnee: rightLeg.knee,
      rightAnkle: rightLeg.ankle,
      leftShoulder: leftArm.shoulder,
      leftElbow: leftArm.elbow,
      rightShoulder: rightArm.shoulder,
      rightElbow: rightArm.elbow,
      head,
      shadowMesh,
    },
    dispose: () => {
      jerseyTex.dispose();
      socksTex.dispose();
      faceTex.dispose();
      jerseyMat.dispose();
      skirtMat.dispose();
      sleeveMat.dispose();
      trimMat.dispose();
      shortsMat.dispose();
      socksMat.dispose();
      skinMat.dispose();
      faceMat.dispose();
      hairMat.dispose();
      cleatMat.dispose();
      soleMat.dispose();
      gloveMat.dispose();
      linesmanFlagMat?.dispose();
      shadowMat.dispose();
    },
  };
}

/**
 * Stage 4 (Smart AI Biomechanical Movement Solver):
 * Drives full multi-joint athletic movement cycles, torso counter-twist, elbow pump,
 * recovery heel flick, cloth jersey hem lag, and football skill poses.
 */
export function stepSyntheticMovement(
  rig: SyntheticBodyRig,
  state: {
    x: number;
    y?: number;
    z: number;
    vx: number;
    vz: number;
    facing: number;
    animPhase: number;
    animAction?: PlayerAnimAction;
    aimYawDelta?: number;
    aimFlowStrength?: number;
    diveTimer?: number;
    diveDir?: number;
    tackleTimer?: number;
    skillTimer?: number;
    kickWindup?: number;
    kickTimer?: number;
    stunTimer?: number;
    isShielding?: boolean;
    callingForPass?: boolean;
    flagUpTimer?: number;
  },
  isCelebratingGoal: boolean,
  elapsedSec: number
) {
  rig.root.position.set(state.x, state.y ?? 0, state.z);
  rig.root.rotation.y = state.facing;

  const speed = Math.hypot(state.vx, state.vz);
  const strideAmp = Math.min(0.96, speed * 0.105);

  rig.head.rotation.x = 0;
  rig.head.rotation.y = 0;
  rig.head.rotation.z = 0;
  rig.chestGroup.rotation.set(0, 0, 0);
  rig.jerseySkirt.rotation.set(0, 0, 0);
  rig.leftAnkle.rotation.x = 0;
  rig.rightAnkle.rotation.x = 0;

  if ((state.diveTimer ?? 0) > 0) {
    rig.bodyPivot.position.y = 0.65;
    rig.bodyPivot.rotation.set(0, 0, -(state.diveDir ?? 1) * 1.28);
    rig.leftShoulder.rotation.set(-Math.PI * 0.85, 0, 0.7);
    rig.rightShoulder.rotation.set(-Math.PI * 0.85, 0, -0.7);
    rig.leftElbow.rotation.x = -0.2;
    rig.rightElbow.rotation.x = -0.2;
    rig.leftHip.rotation.x = 0.15;
    rig.rightHip.rotation.x = -0.15;
    rig.leftKnee.rotation.x = 0.22;
    rig.rightKnee.rotation.x = 0.22;
    rig.jerseySkirt.rotation.x = -0.15;
    return;
  }

  if (state.animAction === 'CELEBRATE_SLIDE') {
    rig.bodyPivot.position.y = -0.22;
    rig.bodyPivot.rotation.set(-0.24, 0, 0);
    rig.chestGroup.rotation.x = -0.18;
    rig.leftHip.rotation.x = 0.18;
    rig.rightHip.rotation.x = 0.18;
    rig.leftKnee.rotation.x = 1.42;
    rig.rightKnee.rotation.x = 1.42;
    rig.leftShoulder.rotation.set(-2.3, 0, 0.48);
    rig.rightShoulder.rotation.set(-2.3, 0, -0.48);
    rig.leftElbow.rotation.x = -0.25;
    rig.rightElbow.rotation.x = -0.25;
    return;
  }

  if ((state.tackleTimer ?? 0) > 0) {
    rig.bodyPivot.position.y = 0.14;
    rig.bodyPivot.rotation.set(-0.58, 0, 0);
    rig.chestGroup.rotation.x = 0.12;
    rig.rightHip.rotation.x = -1.08;
    rig.rightKnee.rotation.x = 0.14;
    rig.rightAnkle.rotation.x = 0.35;
    rig.leftHip.rotation.x = 0.58;
    rig.leftKnee.rotation.x = 0.92;
    rig.leftShoulder.rotation.set(0.65, 0, 0.22);
    rig.rightShoulder.rotation.set(-0.42, 0, -0.25);
    rig.leftElbow.rotation.x = -0.45;
    rig.rightElbow.rotation.x = -0.35;
    return;
  }

  if ((state.skillTimer ?? 0) > 0) {
    const st = state.skillTimer ?? 0;
    const progress = (0.38 - st) / 0.38;
    rig.bodyPivot.position.y = 0.05 + Math.sin(progress * Math.PI) * 0.08;
    rig.bodyPivot.rotation.set(0.16, progress * Math.PI * 2, Math.sin(progress * Math.PI) * 0.15);
    rig.chestGroup.rotation.y = -0.25;
    rig.leftHip.rotation.x = 0.55;
    rig.rightHip.rotation.x = -0.55;
    rig.leftKnee.rotation.x = 0.72;
    rig.rightKnee.rotation.x = 0.72;
    rig.leftElbow.rotation.x = -0.85;
    rig.rightElbow.rotation.x = -0.85;
    return;
  }

  if ((state.stunTimer ?? 0) > 0) {
    rig.bodyPivot.position.y = 0;
    rig.bodyPivot.rotation.set(0.32, 0, 0.18);
    rig.chestGroup.rotation.z = 0.12;
    rig.leftShoulder.rotation.set(0.4, 0, 0.25);
    rig.rightShoulder.rotation.set(-0.4, 0, -0.25);
    rig.leftElbow.rotation.x = -0.55;
    rig.rightElbow.rotation.x = -0.55;
    rig.leftHip.rotation.x = -0.24;
    rig.rightHip.rotation.x = 0.24;
    rig.leftKnee.rotation.x = 0.45;
    rig.rightKnee.rotation.x = 0.45;
    return;
  }

  // Athletic Running, Jogging, Idle Breathing & Right-Stick Directional Body Flow
  const cycleSin = Math.sin(state.animPhase);
  const cycleCos = Math.cos(state.animPhase);
  const isIdle = speed < 0.35;
  const breath = Math.sin(elapsedSec * 2.4 + state.x * 0.3) * 0.018;
  const hop = isIdle ? 0 : Math.abs(cycleCos) * Math.min(0.055, speed * 0.0065);
  const aimYaw = state.aimYawDelta ?? 0;
  const aimFlow = state.aimFlowStrength ?? 0;

  rig.bodyPivot.position.y = hop - aimFlow * 0.04; // athletic knee-bend weight shift when aiming
  rig.bodyPivot.rotation.set(
    Math.min(0.24, speed * 0.026) + (isIdle ? breath : 0) + aimFlow * 0.09,
    state.isShielding ? 0.34 : aimYaw * 0.28,
    state.isShielding
      ? 0.14
      : -cycleSin * Math.min(0.05, speed * 0.005) - Math.sin(aimYaw) * aimFlow * 0.16
  );

  // Chest counter-rotates against hip stride AND aligns smoothly with right-stick aim vector
  rig.chestGroup.rotation.y =
    (isIdle ? 0 : -cycleSin * Math.min(0.18, speed * 0.02)) + aimYaw * 0.52;
  rig.chestGroup.rotation.x =
    Math.min(0.10, speed * 0.011) + (state.animAction === 'HEADER' ? 0.18 : 0);

  // Cloth skirt hem trails velocity vector slightly and flutters with stride
  rig.jerseySkirt.rotation.x = -Math.min(0.24, speed * 0.028) + cycleCos * 0.04;
  rig.jerseySkirt.rotation.z = cycleSin * 0.035;

  if (state.animAction === 'HEADER') {
    rig.head.rotation.x = 0.42;
  } else {
    rig.head.rotation.x = -rig.bodyPivot.rotation.x * 0.45;
    rig.head.rotation.y = aimYaw * 0.35; // Athlete gazes toward directional aim vector
  }

  // Asymmetric 2-Bone Leg Cycle (heel flick on backswing, plantar ankle flexion on push-off)
  const leftSwing = cycleSin * strideAmp;
  const rightSwing = -leftSwing;
  rig.leftHip.rotation.x = leftSwing;
  rig.leftKnee.rotation.x = leftSwing < 0 ? Math.min(1.22, -leftSwing * 1.12) : Math.max(0.06, -leftSwing * 0.25);
  rig.leftAnkle.rotation.x = leftSwing > 0 ? 0.28 : -0.18;

  if ((state.kickWindup ?? 0) > 0.1) {
    const kw = state.kickWindup ?? 0;
    rig.chestGroup.rotation.y = -kw * 0.42 + aimYaw * 0.58; // torso coil + directional alignment!
    rig.rightHip.rotation.x = kw * 1.05;
    rig.rightKnee.rotation.x = kw * 1.25;
    rig.rightAnkle.rotation.x = 0.35;
  } else if ((state.kickTimer ?? 0) > 0) {
    rig.chestGroup.rotation.y = 0.42; // torso follow-through whip!
    rig.rightHip.rotation.x = -1.05;
    rig.rightKnee.rotation.x = 0.10;
    rig.rightAnkle.rotation.x = 0.42;
  } else {
    rig.rightHip.rotation.x = rightSwing;
    rig.rightKnee.rotation.x =
      rightSwing < 0 ? Math.min(1.22, -rightSwing * 1.12) : Math.max(0.06, -rightSwing * 0.25);
    rig.rightAnkle.rotation.x = rightSwing > 0 ? 0.28 : -0.18;
  }

  // 2-Bone Arm Pump + Elbow Hinge + Official/Celebration Arm Poses
  const baseElbowBend = isIdle ? -0.22 : -Math.min(1.18, 0.35 + speed * 0.09);

  if ((state.flagUpTimer ?? 0) > 0) {
    rig.leftShoulder.rotation.set(-leftSwing * 0.7, 0, 0.12);
    rig.rightShoulder.rotation.set(-2.45, 0, -0.18);
    rig.leftElbow.rotation.x = baseElbowBend;
    rig.rightElbow.rotation.x = -0.12;
  } else if (isCelebratingGoal || state.animAction === 'CELEBRATE_FIST') {
    rig.leftShoulder.rotation.set(-2.42, 0, 0.18);
    rig.rightShoulder.rotation.set(-2.42, 0, -0.18);
    rig.leftElbow.rotation.x = -0.35;
    rig.rightElbow.rotation.x = -0.35;
  } else if (state.callingForPass || state.animAction === 'CALL_PASS') {
    rig.leftShoulder.rotation.set(-leftSwing * 0.7, 0, 0.12);
    rig.rightShoulder.rotation.set(-2.25, 0, -0.22);
    rig.leftElbow.rotation.x = baseElbowBend;
    rig.rightElbow.rotation.x = -0.18;
  } else if (state.isShielding || state.animAction === 'SHIELD') {
    rig.leftShoulder.rotation.set(-0.5, 0, 0.68);
    rig.rightShoulder.rotation.set(-0.5, 0, -0.68);
    rig.leftElbow.rotation.x = -0.95;
    rig.rightElbow.rotation.x = -0.95;
  } else {
    rig.leftShoulder.rotation.set(-leftSwing * 0.88, 0, 0.12 + (isIdle ? 0 : 0.06));
    rig.rightShoulder.rotation.set(-rightSwing * 0.88, 0, -0.12 - (isIdle ? 0 : 0.06));
    rig.leftElbow.rotation.x = baseElbowBend;
    rig.rightElbow.rotation.x = baseElbowBend;
  }
}
