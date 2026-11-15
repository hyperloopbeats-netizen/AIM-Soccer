import * as THREE from 'three';
import { ClubId, ClubInfo, KitSlot, UniformDesign, UniformPattern } from '../types';

export const UNIFORM_PATTERNS: Array<{ id: UniformPattern; label: string }> = [
  { id: 'VERTICAL_STRIPES', label: 'Vertical Stripes' },
  { id: 'HORIZONTAL_HOOPS', label: 'Hoops' },
  { id: 'CHEST_BAND', label: 'Chest Band' },
  { id: 'CENTER_PANEL', label: 'Center Panel' },
  { id: 'CHEVRON_WAVE', label: 'Chevron Wave' },
  { id: 'HALF_AND_HALF', label: 'Half & Half' },
  { id: 'SHOULDER_YOKE', label: 'Shoulder Yoke' },
  { id: 'PINSTRIPES', label: 'Pinstripes' },
];

export const KIT_SLOTS: KitSlot[] = ['HOME', 'AWAY', 'THIRD', 'FOURTH'];

const STORAGE_KEY = 'aim_kick_uniforms_v1';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16) || 0;
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/**
 * Pulls the main team colour and computes a clean high-contrast binary partner colour scheme.
 */
export function buildBinarySchemeFromMain(
  mainHex: string,
  slot: KitSlot,
  accentHint = '#38bdf8'
): {
  primaryHex: string;
  binaryHex: string;
  accentHex: string;
  shortsHex: string;
  socksHex: string;
  collarHex: string;
} {
  const lum = getRelativeLuminance(mainHex);
  const isDarkMain = lum < 0.52;

  if (slot === 'HOME') {
    const binaryHex = isDarkMain ? '#f8fafc' : '#0f172a';
    return {
      primaryHex: mainHex,
      binaryHex,
      accentHex: accentHint,
      shortsHex: binaryHex === '#f8fafc' ? '#f8fafc' : '#0f172a',
      socksHex: mainHex,
      collarHex: binaryHex,
    };
  }

  if (slot === 'AWAY') {
    // Invert the binary pairing so Away never clashes with Home
    const primaryHex = isDarkMain ? '#f8fafc' : '#0f172a';
    const binaryHex = mainHex;
    return {
      primaryHex,
      binaryHex,
      accentHex: accentHint,
      shortsHex: mainHex,
      socksHex: primaryHex,
      collarHex: mainHex,
    };
  }

  if (slot === 'THIRD') {
    const primaryHex = isDarkMain ? '#0ea5e9' : '#1e293b';
    const binaryHex = isDarkMain ? '#0f172a' : '#38bdf8';
    return {
      primaryHex,
      binaryHex,
      accentHex: mainHex,
      shortsHex: binaryHex,
      socksHex: primaryHex,
      collarHex: '#f8fafc',
    };
  }

  // FOURTH: bold dark-graphite / electric contrast scheme
  return {
    primaryHex: '#111827',
    binaryHex: mainHex,
    accentHex: '#facc15',
    shortsHex: '#111827',
    socksHex: mainHex,
    collarHex: mainHex,
  };
}

export function createDefaultUniformsForClub(club: ClubInfo): Record<KitSlot, UniformDesign> {
  const homeBin = buildBinarySchemeFromMain(club.primaryHex, 'HOME', club.secondaryHex);
  const awayBin = buildBinarySchemeFromMain(club.primaryHex, 'AWAY', club.secondaryHex);
  const thirdBin = buildBinarySchemeFromMain(club.primaryHex, 'THIRD', club.secondaryHex);
  const fourthBin = buildBinarySchemeFromMain(club.primaryHex, 'FOURTH', club.secondaryHex);

  const patternMap: Partial<Record<ClubId, UniformPattern>> = {
    AZURE: 'SHOULDER_YOKE',
    CRIMSON: 'CENTER_PANEL',
    EMERALD: 'HORIZONTAL_HOOPS',
    OBSIDIAN: 'VERTICAL_STRIPES',
    BRAZIL: 'SHOULDER_YOKE',
    ARGENTINA: 'VERTICAL_STRIPES',
    FRANCE: 'CHEST_BAND',
    ENGLAND: 'CENTER_PANEL',
    SPAIN: 'CHEVRON_WAVE',
    JAPAN: 'PINSTRIPES',
    CANADA: 'HALF_AND_HALF',
    GERMANY: 'CHEST_BAND',
  };

  return {
    HOME: {
      slot: 'HOME',
      pattern: patternMap[club.id] || 'VERTICAL_STRIPES',
      ...homeBin,
      sponsorText: club.tier === 'INTERNATIONAL' ? club.shortName : 'AIM SPORTS',
    },
    AWAY: {
      slot: 'AWAY',
      pattern: 'CHEST_BAND',
      ...awayBin,
      sponsorText: club.tier === 'INTERNATIONAL' ? club.shortName : 'AIM SPORTS',
    },
    THIRD: {
      slot: 'THIRD',
      pattern: 'CHEVRON_WAVE',
      ...thirdBin,
      sponsorText: club.tier === 'INTERNATIONAL' ? club.shortName : 'AIM SPORTS',
    },
    FOURTH: {
      slot: 'FOURTH',
      pattern: 'PINSTRIPES',
      ...fourthBin,
      sponsorText: club.tier === 'INTERNATIONAL' ? club.shortName : 'AIM SPORTS',
    },
  };
}

export function loadAllUniforms(
  clubs: Record<ClubId, ClubInfo>
): Record<ClubId, Record<KitSlot, UniformDesign>> {
  const allKeys = Object.keys(clubs) as ClubId[];
  const defaults = {} as Record<ClubId, Record<KitSlot, UniformDesign>>;
  for (const cId of allKeys) {
    defaults[cId] = createDefaultUniformsForClub(clubs[cId]);
  }

  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<ClubId, Partial<Record<KitSlot, UniformDesign>>>>;
    allKeys.forEach((cId) => {
      if (parsed[cId]) {
        KIT_SLOTS.forEach((slot) => {
          if (parsed[cId]?.[slot]) {
            defaults[cId][slot] = { ...defaults[cId][slot], ...parsed[cId]![slot]! };
          }
        });
      }
    });
  } catch {
    // Fallback cleanly to defaults
  }
  return defaults;
}

export function saveAllUniforms(data: Record<ClubId, Record<KitSlot, UniformDesign>>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota warnings
  }
}

export function paintPatternRegion(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  design: UniformDesign
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  ctx.fillStyle = design.primaryHex;
  ctx.fillRect(x, y, w, h);

  switch (design.pattern) {
    case 'VERTICAL_STRIPES': {
      const cols = 7;
      const cw = w / cols;
      ctx.fillStyle = design.binaryHex;
      for (let i = 1; i < cols; i += 2) {
        ctx.fillRect(x + i * cw, y, cw, h);
      }
      break;
    }
    case 'HORIZONTAL_HOOPS': {
      const rows = 8;
      const rh = h / rows;
      ctx.fillStyle = design.binaryHex;
      for (let i = 1; i < rows; i += 2) {
        ctx.fillRect(x, y + i * rh, w, rh);
      }
      break;
    }
    case 'CHEST_BAND': {
      ctx.fillStyle = design.binaryHex;
      ctx.fillRect(x, y + h * 0.28, w, h * 0.24);
      ctx.fillStyle = design.accentHex;
      ctx.fillRect(x, y + h * 0.26, w, h * 0.025);
      ctx.fillRect(x, y + h * 0.52, w, h * 0.025);
      break;
    }
    case 'CENTER_PANEL': {
      ctx.fillStyle = design.binaryHex;
      ctx.fillRect(x + w * 0.16, y, w * 0.68, h);
      ctx.fillStyle = design.accentHex;
      ctx.fillRect(x + w * 0.15, y, w * 0.02, h);
      ctx.fillRect(x + w * 0.83, y, w * 0.02, h);
      break;
    }
    case 'CHEVRON_WAVE': {
      ctx.fillStyle = design.binaryHex;
      for (let i = 0; i < 6; i++) {
        const py = y + i * (h * 0.17);
        ctx.beginPath();
        ctx.moveTo(x, py);
        ctx.lineTo(x + w * 0.5, py + h * 0.14);
        ctx.lineTo(x + w, py);
        ctx.lineTo(x + w, py + h * 0.08);
        ctx.lineTo(x + w * 0.5, py + h * 0.22);
        ctx.lineTo(x, py + h * 0.08);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'HALF_AND_HALF': {
      ctx.fillStyle = design.binaryHex;
      ctx.fillRect(x + w * 0.5, y, w * 0.5, h);
      break;
    }
    case 'SHOULDER_YOKE': {
      ctx.fillStyle = design.binaryHex;
      ctx.fillRect(x, y, w, h * 0.26);
      ctx.fillStyle = design.accentHex;
      ctx.fillRect(x, y + h * 0.26, w, h * 0.04);
      break;
    }
    case 'PINSTRIPES': {
      ctx.fillStyle = design.binaryHex;
      const step = Math.max(8, w / 16);
      for (let px = x + step * 0.5; px < x + w; px += step) {
        ctx.fillRect(px, y, Math.max(2, step * 0.16), h);
      }
      break;
    }
  }

  ctx.restore();
}

/**
 * Generates a Three.js CanvasTexture wrapped on the 3D player torso cylinder + socks.
 */
export function createDesignedJerseyTexture(
  jersey: number,
  design: UniformDesign,
  clubShortName: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Back center sits around u = 0.5 (x=256); Front sits around u = 0 & 1 (edges)
  paintPatternRegion(ctx, 0, 0, 512, 256, design);

  // Collar trim along top
  ctx.fillStyle = design.collarHex;
  ctx.fillRect(0, 0, 512, 18);

  // High-contrast legibility halo/stroke for back number
  const numColor =
    getRelativeLuminance(design.primaryHex) > 0.65 &&
    getRelativeLuminance(design.binaryHex) > 0.65
      ? '#0f172a'
      : '#ffffff';
  const outlineColor = numColor === '#ffffff' ? '#090d16' : '#f8fafc';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 108px "Antonio", sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = outlineColor;
  ctx.strokeText(String(jersey), 256, 138);
  ctx.fillStyle = numColor;
  ctx.fillText(String(jersey), 256, 138);

  // Front Sponsor + Club Badge on cylinder front seam edges
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = numColor;
  ctx.fillText(clubShortName, 44, 62);
  ctx.fillText(clubShortName, 468, 62);

  ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(design.sponsorText.slice(0, 8), 44, 120);
  ctx.fillText(design.sponsorText.slice(0, 8), 468, 120);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws a full PES/eFootball-style 2D Flat Kit UV Sheet (Front, Back, Sleeves, Shorts, Captain Armband)
 * onto a preview canvas inside the Uniform Designer module.
 */
export function drawKitUvSheet(
  canvas: HTMLCanvasElement,
  design: UniformDesign,
  club: ClubInfo,
  sampleJersey = 10
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, H);

  // Subtle checkerboard technical grid
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let gx = 0; gx < W; gx += 24) {
    for (let gy = 0; gy < H; gy += 24) {
      if (((gx + gy) / 24) % 2 === 0) ctx.fillRect(gx, gy, 24, 24);
    }
  }

  // 1. Captain Armband Strip (top-left)
  ctx.fillStyle = design.accentHex;
  ctx.fillRect(14, 12, 118, 26);
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CAPTAIN', 73, 25);

  // 2. Back Panel (Top Center)
  const backX = W * 0.34;
  const backY = 18;
  const backW = W * 0.32;
  const backH = H * 0.44;
  paintPatternRegion(ctx, backX, backY, backW, backH, design);
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(backX, backY, backW, backH);

  const numColor =
    getRelativeLuminance(design.primaryHex) > 0.65 &&
    getRelativeLuminance(design.binaryHex) > 0.65
      ? '#0f172a'
      : '#ffffff';
  ctx.fillStyle = numColor;
  ctx.font = `700 ${Math.round(H * 0.16)}px "Antonio", sans-serif`;
  ctx.strokeStyle = numColor === '#ffffff' ? '#090d16' : '#f8fafc';
  ctx.lineWidth = 4;
  ctx.strokeText(String(sampleJersey), backX + backW / 2, backY + backH * 0.56);
  ctx.fillText(String(sampleJersey), backX + backW / 2, backY + backH * 0.56);

  // 3. Left & Right Sleeves
  const drawSleeve = (sx: number, sy: number, sw: number, sh: number) => {
    paintPatternRegion(ctx, sx, sy, sw, sh, design);
    ctx.fillStyle = design.collarHex;
    ctx.fillRect(sx, sy + sh * 0.43, sw, sh * 0.14);
    ctx.fillStyle = design.accentHex;
    ctx.fillRect(sx, sy + sh - 10, sw, 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.strokeRect(sx, sy, sw, sh);
  };
  drawSleeve(W * 0.04, H * 0.16, W * 0.24, H * 0.26);
  drawSleeve(W * 0.72, H * 0.16, W * 0.24, H * 0.26);

  // 4. Front Chest Panel (Bottom Center)
  const frontX = W * 0.34;
  const frontY = H * 0.50;
  const frontW = W * 0.32;
  const frontH = H * 0.44;
  paintPatternRegion(ctx, frontX, frontY, frontW, frontH, design);
  // Collar arch
  ctx.fillStyle = design.collarHex;
  ctx.beginPath();
  ctx.arc(frontX + frontW / 2, frontY, frontW * 0.16, 0, Math.PI);
  ctx.fill();

  // Club badge + Sponsor on Front
  ctx.fillStyle = design.accentHex;
  ctx.beginPath();
  ctx.arc(frontX + frontW * 0.72, frontY + frontH * 0.24, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = numColor;
  ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(club.shortName, frontX + frontW * 0.28, frontY + frontH * 0.24);
  ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(design.sponsorText.slice(0, 10), frontX + frontW / 2, frontY + frontH * 0.48);
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.strokeRect(frontX, frontY, frontW, frontH);

  // 5. Left & Right Shorts Panels
  const drawShorts = (sx: number, sy: number, sw: number, sh: number) => {
    ctx.fillStyle = design.shortsHex;
    ctx.fillRect(sx, sy, sw, sh);
    ctx.fillStyle = design.accentHex;
    ctx.fillRect(sx, sy + sh * 0.44, sw, 6);
    ctx.fillStyle = design.binaryHex;
    ctx.fillRect(sx, sy + sh - 8, sw, 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.strokeRect(sx, sy, sw, sh);
  };
  drawShorts(W * 0.04, H * 0.56, W * 0.24, H * 0.34);
  drawShorts(W * 0.72, H * 0.56, W * 0.24, H * 0.34);

  // Metadata Legend Strip (bottom-left)
  ctx.fillStyle = '#090d16';
  ctx.fillRect(14, H - 30, 180, 22);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${design.slot} · ${design.primaryHex} / ${design.binaryHex}`, 20, H - 19);
}
