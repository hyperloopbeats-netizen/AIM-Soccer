import React, { useEffect, useRef, useState } from 'react';
import { Palette, RefreshCw, Shirt, X } from 'lucide-react';
import { CLUBS } from '../soccer/clubs';
import {
  buildBinarySchemeFromMain,
  drawKitUvSheet,
  KIT_SLOTS,
  UNIFORM_PATTERNS,
} from '../soccer/uniformDesigner';
import { ClubId, KitSlot, UniformDesign, UniformPattern } from '../types';
import { ClubCrest } from './ClubCrest';

interface UniformDesignerModalProps {
  clubId: ClubId;
  awayClubId: ClubId;
  clubUniforms: Record<KitSlot, UniformDesign>;
  awayUniforms: Record<KitSlot, UniformDesign>;
  userKitSlot: KitSlot;
  awayKitSlot: KitSlot;
  onSaveUniform: (clubId: ClubId, slot: KitSlot, design: UniformDesign) => void;
  onSelectMatchKits: (userSlot: KitSlot, awaySlot: KitSlot) => void;
  onClose: () => void;
}

export const UniformDesignerModal: React.FC<UniformDesignerModalProps> = ({
  clubId,
  awayClubId,
  clubUniforms,
  awayUniforms,
  userKitSlot,
  awayKitSlot,
  onSaveUniform,
  onSelectMatchKits,
  onClose,
}) => {
  const club = CLUBS[clubId];
  const awayClub = CLUBS[awayClubId];
  const [editingSlot, setEditingSlot] = useState<KitSlot>(userKitSlot);
  const design = clubUniforms[editingSlot];
  const uvCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (uvCanvasRef.current && design) {
      drawKitUvSheet(uvCanvasRef.current, design, club, 10);
    }
  }, [design, club]);

  const updateField = <K extends keyof UniformDesign>(key: K, val: UniformDesign[K]) => {
    const next: UniformDesign = { ...design, [key]: val };
    onSaveUniform(clubId, editingSlot, next);
  };

  const applyMainColorBinaryPull = (mainHex: string) => {
    const scheme = buildBinarySchemeFromMain(mainHex, editingSlot, design.accentHex);
    onSaveUniform(clubId, editingSlot, {
      ...design,
      ...scheme,
    });
  };

  const resetBinaryContrast = () => {
    applyMainColorBinaryPull(design.primaryHex);
  };

  const awayPreview = awayUniforms[awayKitSlot];

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#060911]/90 p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl border border-white/15 bg-[#0b101b] p-4 sm:p-6 shadow-2xl flex flex-col gap-4 max-h-[94vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <ClubCrest clubId={clubId} size={36} />
            <div>
              <h2 className="font-display text-2xl tracking-wide text-white uppercase flex items-center gap-2">
                <Shirt className="w-5 h-5 text-sky-400" />
                Uniform Designer &amp; Matchday Kit Room
              </h2>
              <p className="text-xs text-slate-400">
                Pull main team colour to generate a high-contrast binary scheme &amp; live 3D UV layout
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Uniform Designer"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* PES Kit Slot Matchup Strip (Home vs Away Kit Select) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-white/10 bg-slate-900/80 p-3">
          <div>
            <div className="text-[11px] font-bold text-sky-400 uppercase tracking-wider mb-1.5">
              {club.name} Active Match Kit (Edit Slot)
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {KIT_SLOTS.map((slot) => {
                const k = clubUniforms[slot];
                const isSelected = editingSlot === slot;
                const isActive = userKitSlot === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => {
                      setEditingSlot(slot);
                      onSelectMatchKits(slot, awayKitSlot);
                    }}
                    className={`min-h-[44px] rounded-lg px-2 py-1.5 text-[11px] font-extrabold uppercase border transition-colors cursor-pointer flex flex-col items-center justify-center gap-1 ${
                      isSelected
                        ? 'border-amber-300 bg-amber-400 text-slate-950'
                        : isActive
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-white/10 bg-slate-950 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span>{slot}</span>
                    <span className="flex h-2 w-8 overflow-hidden rounded-full border border-white/20">
                      <span className="flex-1" style={{ backgroundColor: k.primaryHex }} />
                      <span className="flex-1" style={{ backgroundColor: k.binaryHex }} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-bold text-rose-400 uppercase tracking-wider mb-1.5">
              {awayClub.name} Opponent Kit (Clash Check)
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {KIT_SLOTS.map((slot) => {
                const k = awayUniforms[slot];
                const isActive = awayKitSlot === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => onSelectMatchKits(userKitSlot, slot)}
                    className={`min-h-[44px] rounded-lg px-2 py-1.5 text-[11px] font-extrabold uppercase border transition-colors cursor-pointer flex flex-col items-center justify-center gap-1 ${
                      isActive
                        ? 'border-rose-400 bg-rose-500 text-white'
                        : 'border-white/10 bg-slate-950 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span>{slot}</span>
                    <span className="flex h-2 w-8 overflow-hidden rounded-full border border-white/20">
                      <span className="flex-1" style={{ backgroundColor: k.primaryHex }} />
                      <span className="flex-1" style={{ backgroundColor: k.binaryHex }} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Main Studio Grid: Left 2D Flat Kit UV Sheet Preview | Right Binary Scheme & Pattern Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* UV Sheet Canvas Preview */}
          <div className="md:col-span-6 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-semibold">Live 2D Kit UV Sheet ({editingSlot})</span>
              <span className="font-mono text-[11px] text-sky-300">
                {design.primaryHex.toUpperCase()} + {design.binaryHex.toUpperCase()}
              </span>
            </div>
            <div className="rounded-xl overflow-hidden border border-white/15 bg-slate-950">
              <canvas
                ref={uvCanvasRef}
                width={520}
                height={420}
                className="w-full h-auto block"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-[11px] text-slate-300">
              <span className="flex items-center gap-2">
                <span
                  className="inline-block w-3 h-3 rounded-sm border border-white/30"
                  style={{ backgroundColor: design.primaryHex }}
                />
                You: {club.shortName} ({userKitSlot})
              </span>
              <span className="text-slate-500">vs</span>
              <span className="flex items-center gap-2">
                <span
                  className="inline-block w-3 h-3 rounded-sm border border-white/30"
                  style={{ backgroundColor: awayPreview.primaryHex }}
                />
                CPU: {awayClub.shortName} ({awayKitSlot})
              </span>
            </div>
          </div>

          {/* Controls */}
          <div className="md:col-span-6 flex flex-col gap-3.5">
            {/* Pull Main Colour + Auto Binary Generator */}
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-amber-400" />
                  Binary Colour Scheme Generator
                </span>
                <button
                  type="button"
                  onClick={resetBinaryContrast}
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-sky-400 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-sky-300 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Auto Binary Pull
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1 text-[11px] text-slate-300">
                  Main Colour
                  <input
                    type="color"
                    value={design.primaryHex}
                    onChange={(e) => applyMainColorBinaryPull(e.target.value)}
                    className="h-10 w-full cursor-pointer rounded border border-white/20 bg-slate-950 p-0.5"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-slate-300">
                  Binary Partner
                  <input
                    type="color"
                    value={design.binaryHex}
                    onChange={(e) => updateField('binaryHex', e.target.value)}
                    className="h-10 w-full cursor-pointer rounded border border-white/20 bg-slate-950 p-0.5"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-slate-300">
                  Accent Trim
                  <input
                    type="color"
                    value={design.accentHex}
                    onChange={(e) => updateField('accentHex', e.target.value)}
                    className="h-10 w-full cursor-pointer rounded border border-white/20 bg-slate-950 p-0.5"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-slate-300">
                  Shorts
                  <input
                    type="color"
                    value={design.shortsHex}
                    onChange={(e) => updateField('shortsHex', e.target.value)}
                    className="h-10 w-full cursor-pointer rounded border border-white/20 bg-slate-950 p-0.5"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-slate-300">
                  Socks
                  <input
                    type="color"
                    value={design.socksHex}
                    onChange={(e) => updateField('socksHex', e.target.value)}
                    className="h-10 w-full cursor-pointer rounded border border-white/20 bg-slate-950 p-0.5"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-slate-300">
                  Collar
                  <input
                    type="color"
                    value={design.collarHex}
                    onChange={(e) => updateField('collarHex', e.target.value)}
                    className="h-10 w-full cursor-pointer rounded border border-white/20 bg-slate-950 p-0.5"
                  />
                </label>
              </div>
            </div>

            {/* 8 Layout Patterns */}
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3 space-y-2">
              <div className="text-xs font-bold text-white">Kit Layout Pattern</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {UNIFORM_PATTERNS.map((pat) => (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => updateField('pattern', pat.id as UniformPattern)}
                    className={`min-h-[44px] rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                      design.pattern === pat.id
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-slate-950 text-slate-300 border border-white/10 hover:bg-slate-800'
                    }`}
                  >
                    {pat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sponsor Badge Input */}
            <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3 flex items-center justify-between gap-3">
              <label className="text-xs font-bold text-white whitespace-nowrap">
                Chest Sponsor
              </label>
              <input
                type="text"
                maxLength={12}
                value={design.sponsorText}
                onChange={(e) => updateField('sponsorText', e.target.value.toUpperCase())}
                className="flex-1 min-h-[40px] rounded-lg border border-white/15 bg-slate-950 px-3 text-sm font-mono font-bold text-white uppercase focus:border-sky-400 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-auto min-h-[44px] rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer"
            >
              Apply Kit to 3D Squad &amp; Return
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
