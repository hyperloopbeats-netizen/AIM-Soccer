import React, { useRef, useState } from 'react';
import { RefreshCw, Zap } from 'lucide-react';
import { ContextualKickKind } from '../types';

interface DualThumbsticksProps {
  hasBall: boolean;
  contextualAction: ContextualKickKind;
  hyperStrikeReady: boolean;
  skillCooldown: number;
  onLeftStick: (x: number, y: number) => void;
  onRightPull: (pullX: number, pullY: number, dirX: number, dirY: number) => void;
  onRightRelease: (
    flickVx: number,
    flickVy: number,
    lastPullX: number,
    lastPullY: number,
    maintainedDirX: number,
    maintainedDirY: number
  ) => void;
  onSkillMove: () => void;
  onSwitchOrCall: () => void;
}

interface VelocitySample {
  x: number;
  y: number;
  t: number;
}

export const DualThumbsticks: React.FC<DualThumbsticksProps> = ({
  hasBall,
  contextualAction,
  hyperStrikeReady,
  skillCooldown,
  onLeftStick,
  onRightPull,
  onRightRelease,
  onSkillMove,
  onSwitchOrCall,
}) => {
  const [compactLandscape, setCompactLandscape] = useState(
    typeof window !== 'undefined' ? window.innerHeight < 500 : false
  );

  React.useEffect(() => {
    const onResize = () => setCompactLandscape(window.innerHeight < 500);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const maxRadius = compactLandscape ? 38 : 46;

  // Left Stick State
  const leftPadRef = useRef<HTMLDivElement>(null);
  const leftPointerId = useRef<number | null>(null);
  const [leftKnob, setLeftKnob] = useState({ x: 0, y: 0, active: false });

  // Right Flick & Maintained Directional Vector Stick State
  const rightPadRef = useRef<HTMLDivElement>(null);
  const rightPointerId = useRef<number | null>(null);
  const rightOrigin = useRef({ cx: 0, cy: 0 });
  const rightSamples = useRef<VelocitySample[]>([]);
  const lastPull = useRef({ x: 0, y: 0 });
  const maintainedDir = useRef({ x: 0, y: -1 });
  const [rightKnob, setRightKnob] = useState({
    x: 0,
    y: 0,
    dirX: 0,
    dirY: -1,
    active: false,
  });

  const updateLeftFromClient = (clientX: number, clientY: number) => {
    const el = leftPadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setLeftKnob({ x: dx, y: dy, active: true });
    onLeftStick(dx / maxRadius, dy / maxRadius);
  };

  const handleLeftDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (leftPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    leftPointerId.current = e.pointerId;
    updateLeftFromClient(e.clientX, e.clientY);
  };

  const handleLeftMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (leftPointerId.current !== e.pointerId) return;
    updateLeftFromClient(e.clientX, e.clientY);
  };

  const handleLeftUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (leftPointerId.current !== e.pointerId) return;
    leftPointerId.current = null;
    setLeftKnob({ x: 0, y: 0, active: false });
    onLeftStick(0, 0);
  };

  const updateRightFromClient = (clientX: number, clientY: number) => {
    const now = performance.now();
    let dx = clientX - rightOrigin.current.cx;
    let dy = clientY - rightOrigin.current.cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    const nx = dx / maxRadius;
    const ny = dy / maxRadius;
    lastPull.current = { x: nx, y: ny };

    rightSamples.current.push({ x: clientX, y: clientY, t: now });
    rightSamples.current = rightSamples.current.filter((s) => now - s.t <= 95);

    const pullMag = Math.hypot(nx, ny);
    let targetDirX = maintainedDir.current.x;
    let targetDirY = maintainedDir.current.y;

    if (pullMag > 0.12) {
      // Opposite of slingshot pull sets the forward kick/body vector
      targetDirX = -nx / pullMag;
      targetDirY = -ny / pullMag;
    }

    // If thumb flicks fast, blend active motion tangent with maintained slingshot vector
    if (rightSamples.current.length >= 2) {
      const first = rightSamples.current[0];
      const last = rightSamples.current[rightSamples.current.length - 1];
      const fvx = last.x - first.x;
      const fvy = last.y - first.y;
      const fSpeed = Math.hypot(fvx, fvy);
      if (fSpeed > 18) {
        const fx = fvx / fSpeed;
        const fy = fvy / fSpeed;
        // Blend toward sharp snap vector while preserving smooth angular continuity
        targetDirX = targetDirX * 0.35 + fx * 0.65;
        targetDirY = targetDirY * 0.35 + fy * 0.65;
      }
    }

    // Smoothly maintain directional vector to eliminate jitter while tracking every turn
    const prevX = maintainedDir.current.x;
    const prevY = maintainedDir.current.y;
    const bx = prevX * 0.25 + targetDirX * 0.75;
    const by = prevY * 0.25 + targetDirY * 0.75;
    const bn = Math.max(0.001, Math.hypot(bx, by));
    maintainedDir.current = { x: bx / bn, y: by / bn };

    setRightKnob({
      x: dx,
      y: dy,
      dirX: maintainedDir.current.x,
      dirY: maintainedDir.current.y,
      active: true,
    });
    onRightPull(nx, ny, maintainedDir.current.x, maintainedDir.current.y);
  };

  const handleRightDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (rightPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    rightPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    rightOrigin.current = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
    };
    rightSamples.current = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
    updateRightFromClient(e.clientX, e.clientY);
  };

  const handleRightMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (rightPointerId.current !== e.pointerId) return;
    updateRightFromClient(e.clientX, e.clientY);
  };

  const handleRightUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (rightPointerId.current !== e.pointerId) return;
    rightPointerId.current = null;

    const samples = rightSamples.current;
    let flickVx = 0;
    let flickVy = 0;
    if (samples.length >= 2) {
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dtSec = Math.max(0.012, (last.t - first.t) / 1000);
      flickVx = (last.x - first.x) / dtSec;
      flickVy = (last.y - first.y) / dtSec;
    }

    const pullX = lastPull.current.x;
    const pullY = lastPull.current.y;

    // Final vector lock: prioritize sharp release flick tangent if deliberate, else maintained vector
    const flickMag = Math.hypot(flickVx, flickVy);
    let finalDirX = maintainedDir.current.x;
    let finalDirY = maintainedDir.current.y;
    if (flickMag > 260) {
      finalDirX = flickVx / flickMag;
      finalDirY = flickVy / flickMag;
      maintainedDir.current = { x: finalDirX, y: finalDirY };
    }

    lastPull.current = { x: 0, y: 0 };
    rightSamples.current = [];
    setRightKnob({ x: 0, y: 0, dirX: finalDirX, dirY: finalDirY, active: false });

    onRightRelease(flickVx, flickVy, pullX, pullY, finalDirX, finalDirY);
  };

  const leftMag = Math.min(1, Math.hypot(leftKnob.x, leftKnob.y) / maxRadius);
  const rightMag = Math.min(1, Math.hypot(rightKnob.x, rightKnob.y) / maxRadius);
  const inLobPullZone =
    hasBall && rightKnob.active && (contextualAction === 'LOB' || rightMag >= 0.62);

  const actionColor =
    contextualAction === 'SHOT'
      ? hyperStrikeReady
        ? 'border-rose-400 text-rose-300'
        : 'border-amber-400 text-amber-300'
      : contextualAction === 'LOB'
      ? 'border-cyan-400 text-cyan-200'
      : contextualAction === 'CROSS'
      ? 'border-purple-400 text-purple-300'
      : contextualAction === 'THROUGH'
      ? 'border-emerald-400 text-emerald-300'
      : contextualAction === 'TACKLE'
      ? 'border-orange-400 text-orange-300'
      : 'border-sky-400/60 text-sky-200';

  const actionLabel =
    contextualAction !== 'NONE'
      ? contextualAction === 'SHOT' && hyperStrikeReady
        ? 'HYPER'
        : contextualAction === 'LOB'
        ? 'LOB ARC'
        : contextualAction
      : hasBall
      ? 'FLICK'
      : 'PRESS';

  const padSizeClass = compactLandscape ? 'h-24 w-24' : 'h-28 w-28 sm:h-32 sm:w-32';
  const knobSizeClass = compactLandscape ? 'h-10 w-10' : 'h-12 w-12';

  // Maintained vector arrow geometry in -64..64 SVG space
  const vecTipX = rightKnob.dirX * 50;
  const vecTipY = rightKnob.dirY * 50;
  const perpX = -rightKnob.dirY;
  const perpY = rightKnob.dirX;
  const headBaseX = rightKnob.dirX * 37;
  const headBaseY = rightKnob.dirY * 37;
  const vectorDeg = Math.round(
    ((Math.atan2(rightKnob.dirX, -rightKnob.dirY) * 180) / Math.PI + 360) % 360
  );

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 z-20 flex items-end justify-between px-3 sm:px-7 ${
        compactLandscape ? 'bottom-2' : 'bottom-3 sm:bottom-4'
      }`}
    >
      {/* LEFT THUMBSTICK: Analog Tilt (Steer + Speed + Kick Power/Curl Modifier) */}
      <div className="pointer-events-auto flex flex-col items-center gap-1">
        <div
          ref={leftPadRef}
          onPointerDown={handleLeftDown}
          onPointerMove={handleLeftMove}
          onPointerUp={handleLeftUp}
          onPointerCancel={handleLeftUp}
          style={{ touchAction: 'none' }}
          aria-label="Left analog movement and kick angle stick"
          className={`relative flex ${padSizeClass} items-center justify-center rounded-full border border-white/25 bg-[#090d16]/65 shadow-lg cursor-grab active:cursor-grabbing`}
        >
          <div className="pointer-events-none absolute h-[80%] w-[80%] rounded-full border border-dashed border-sky-400/45" />
          <div className="pointer-events-none absolute h-full w-px bg-white/15" />
          <div className="pointer-events-none absolute h-px w-full bg-white/15" />

          <div
            style={{
              transform: `translate3d(${leftKnob.x}px, ${leftKnob.y}px, 0)`,
            }}
            className={`pointer-events-none flex ${knobSizeClass} items-center justify-center rounded-full border-2 shadow-md transition-colors duration-100 ${
              leftMag >= 0.8
                ? 'border-sky-300 bg-sky-400 text-slate-950'
                : leftKnob.active
                ? 'border-white bg-sky-500 text-white'
                : 'border-white/45 bg-slate-900/95 text-slate-100'
            }`}
          >
            <span className="font-mono text-[10px] font-bold tabular-nums">
              {leftMag >= 0.8 ? 'RUN' : leftKnob.active ? `${Math.round(leftMag * 100)}` : 'AIM'}
            </span>
          </div>
        </div>
        <span className="text-[10px] font-bold tracking-wide text-slate-100 drop-shadow">
          TILT STEER / PACE
        </span>
      </div>

      {/* RIGHT THUMB ZONE: Quick/Skill + Vector-Maintained Pull & Flick Stick */}
      <div className="pointer-events-auto flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-2 pr-0.5">
          <button
            type="button"
            onClick={onSwitchOrCall}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full border border-white/25 bg-[#090d16]/90 px-3 text-xs font-bold text-white shadow-md active:scale-95 transition-transform cursor-pointer"
            title={hasBall ? 'Quick Pass' : 'Switch Player'}
          >
            <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
            <span>{hasBall ? 'Quick' : 'Switch'}</span>
          </button>

          <button
            type="button"
            onClick={onSkillMove}
            disabled={skillCooldown > 0}
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full border px-3 text-xs font-bold shadow-md active:scale-95 transition-transform cursor-pointer ${
              skillCooldown > 0
                ? 'border-white/15 bg-[#090d16]/80 text-slate-400 cursor-not-allowed'
                : 'border-amber-400/80 bg-[#090d16]/90 text-amber-300 hover:bg-slate-900'
            }`}
            title="Step-Over Skill Burst (C)"
          >
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span className="tabular-nums">
              {skillCooldown > 0 ? `${skillCooldown.toFixed(1)}s` : 'Skill'}
            </span>
          </button>
        </div>

        <div className="flex flex-col items-center gap-1">
          <div
            ref={rightPadRef}
            onPointerDown={handleRightDown}
            onPointerMove={handleRightMove}
            onPointerUp={handleRightUp}
            onPointerCancel={handleRightUp}
            style={{ touchAction: 'none' }}
            aria-label="Right directional vector pull, flick kick, and lob pass thumbstick"
            className={`relative flex ${padSizeClass} items-center justify-center rounded-full border-2 bg-[#090d16]/65 shadow-lg cursor-grab active:cursor-grabbing transition-colors ${actionColor}`}
          >
            {hasBall && (
              <div
                className={`pointer-events-none absolute h-[64%] w-[64%] rounded-full border border-dashed transition-colors ${
                  contextualAction === 'LOB'
                    ? 'border-cyan-300 bg-cyan-400/10'
                    : 'border-cyan-400/35'
                }`}
              />
            )}

            {/* Maintained Directional Vector & Pull Tension Overlay */}
            {(rightKnob.active || rightMag > 0.05) && (
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox="-64 -64 128 128"
              >
                {/* Maintained Directional Vector Flow Arrow */}
                <line
                  x1="0"
                  y1="0"
                  x2={vecTipX}
                  y2={vecTipY}
                  stroke={inLobPullZone ? '#22d3ee' : '#38bdf8'}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeDasharray="5 3"
                />
                <polygon
                  points={`${vecTipX},${vecTipY} ${headBaseX + perpX * 6},${headBaseY + perpY * 6} ${
                    headBaseX - perpX * 6
                  },${headBaseY - perpY * 6}`}
                  fill={inLobPullZone ? '#22d3ee' : '#38bdf8'}
                />

                {/* Pullback Tension Line */}
                <line
                  x1="0"
                  y1="0"
                  x2={rightKnob.x}
                  y2={rightKnob.y}
                  stroke={
                    contextualAction === 'LOB'
                      ? '#22d3ee'
                      : hyperStrikeReady && contextualAction === 'SHOT'
                      ? '#fb7185'
                      : '#facc15'
                  }
                  strokeWidth="3"
                  strokeLinecap="round"
                />

                {inLobPullZone && (
                  <path
                    d={`M 0 0 Q ${vecTipX * 0.5} ${vecTipY * 0.5 - 22} ${vecTipX} ${vecTipY}`}
                    fill="none"
                    stroke="rgba(34, 211, 238, 0.8)"
                    strokeWidth="2.2"
                    strokeDasharray="4 3"
                  />
                )}

                <circle
                  cx="0"
                  cy="0"
                  r={Math.max(8, rightMag * 52)}
                  fill="none"
                  stroke={
                    contextualAction === 'LOB'
                      ? 'rgba(34, 211, 238, 0.45)'
                      : 'rgba(250, 204, 21, 0.35)'
                  }
                  strokeWidth="2"
                />
              </svg>
            )}

            <div
              style={{
                transform: `translate3d(${rightKnob.x}px, ${rightKnob.y}px, 0)`,
              }}
              className={`pointer-events-none flex ${knobSizeClass} items-center justify-center rounded-full border-2 shadow-md transition-colors duration-75 ${
                rightKnob.active
                  ? contextualAction === 'LOB'
                    ? 'border-white bg-cyan-400 text-slate-950'
                    : hyperStrikeReady && contextualAction === 'SHOT'
                    ? 'border-white bg-rose-500 text-white'
                    : 'border-white bg-amber-400 text-slate-950'
                  : 'border-white/45 bg-slate-900/95 text-slate-100'
              }`}
            >
              <span className="font-mono text-[9.5px] font-extrabold tracking-tight text-center leading-tight">
                {actionLabel}
              </span>
            </div>
          </div>
          <span className="text-[10px] font-bold tracking-wide text-slate-100 drop-shadow tabular-nums">
            {rightKnob.active
              ? `VECTOR ${vectorDeg}° · BODY FLOW`
              : hasBall
              ? 'VECTOR FLICK · DEEP = LOB'
              : 'FLICK TACKLE / PRESS'}
          </span>
        </div>
      </div>
    </div>
  );
};
