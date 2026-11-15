import React, { useState } from 'react';
import { ArrowLeftRight, Move, Shield, Sparkles, X } from 'lucide-react';
import { CLUBS } from '../soccer/clubs';
import { applyFormationToSquad, moveCardAnchor, swapSquadCards } from '../soccer/squadProgression';
import { ClubId, FormationId, Mentality, PlayerCard } from '../types';
import { ClubCrest } from './ClubCrest';

interface GamePlanModalProps {
  clubId: ClubId;
  cards: PlayerCard[];
  formation: FormationId;
  mentality: Mentality;
  onUpdateCards: (clubId: ClubId, nextCards: PlayerCard[]) => void;
  onSetFormation: (f: FormationId) => void;
  onSetMentality: (m: Mentality) => void;
  onClose: () => void;
}

const RARITY_STYLES: Record<PlayerCard['rarity'], string> = {
  STANDARD: 'border-slate-400/70 bg-slate-900',
  FEATURED: 'border-sky-400 bg-sky-950/90',
  EPIC: 'border-emerald-400 bg-emerald-950/90',
  LEGENDARY: 'border-amber-400 bg-amber-950/90',
};

export const GamePlanModal: React.FC<GamePlanModalProps> = ({
  clubId,
  cards,
  formation,
  mentality,
  onUpdateCards,
  onSetFormation,
  onSetMentality,
  onClose,
}) => {
  const club = CLUBS[clubId];
  const [selectedIdx, setSelectedIdx] = useState<number>(9);
  const [swapMode, setSwapMode] = useState<boolean>(false);

  const selectedCard = cards[selectedIdx] || cards[0];
  const teamAvgOvr = Math.round(
    cards.reduce((sum, c) => sum + c.ovr, 0) / Math.max(1, cards.length)
  );

  const handleCardClick = (idx: number) => {
    if (swapMode && selectedIdx !== idx) {
      const next = swapSquadCards(cards, selectedIdx, idx);
      onUpdateCards(clubId, next);
      setSelectedIdx(idx);
      setSwapMode(false);
    } else {
      setSelectedIdx(idx);
    }
  };

  const handlePitchMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (swapMode || selectedIdx === 0) return; // Don't move GK out of box on quick click unless deliberate
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = (e.clientX - rect.left) / rect.width;
    const clickY = (e.clientY - rect.top) / rect.height;
    // Vertical pitch: bottom = own goal (nx=-1), top = opp goal (nx=+1)
    const nx = Number((1 - clickY * 2).toFixed(2));
    const nz = Number((clickX * 2 - 1).toFixed(2));
    const next = moveCardAnchor(cards, selectedIdx, nx, nz);
    onUpdateCards(clubId, next);
  };

  const nudgeCard = (dnx: number, dnz: number) => {
    const next = moveCardAnchor(
      cards,
      selectedIdx,
      selectedCard.nx + dnx,
      selectedCard.nz + dnz
    );
    onUpdateCards(clubId, next);
  };

  const handleFormationChange = (f: FormationId) => {
    onSetFormation(f);
    onUpdateCards(clubId, applyFormationToSquad(cards, f));
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#060911]/92 p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-2xl border border-white/15 bg-[#0b101b] p-4 sm:p-5 shadow-2xl flex flex-col gap-4 max-h-[94vh] overflow-y-auto">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <ClubCrest clubId={clubId} size={38} />
            <div>
              <h2 className="font-display text-2xl tracking-wide text-white uppercase">
                {club.name} Game Plan &amp; Squad Evolution
              </h2>
              <p className="text-xs text-slate-400">
                Tap a card to inspect skills, Swap positions, or click/nudge on pitch to reposition tactical anchor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-center">
              <div className="text-[10px] font-bold text-amber-300 uppercase">Team Strength</div>
              <div className="font-mono text-lg font-extrabold text-white">{teamAvgOvr} OVR</div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Game Plan"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Formation & Mentality Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/75 p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase mr-1">Formation:</span>
            {(['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '5-3-2'] as FormationId[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => handleFormationChange(f)}
                className={`min-h-[38px] rounded-lg px-2.5 py-1 text-xs font-mono font-bold transition-colors cursor-pointer ${
                  formation === f
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {(['LOW_BLOCK', 'BALANCED', 'HIGH_PRESS'] as Mentality[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSetMentality(m)}
                className={`min-h-[38px] rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  mentality === m
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {m === 'LOW_BLOCK' ? 'Low Block' : m === 'BALANCED' ? 'Balanced' : 'High Press'}
              </button>
            ))}
          </div>
        </div>

        {/* Main Split: Left 11-Card Tactical Pitch | Right Selected Player Card Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Interactive Vertical Tactical Pitch with 11 Glowing Player Cards */}
          <div className="lg:col-span-7 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-semibold">
                {swapMode
                  ? `Select a teammate to swap with #${selectedCard.jersey} ${selectedCard.name}`
                  : 'Tap pitch anywhere to move selected card anchor'}
              </span>
              <button
                type="button"
                onClick={() => setSwapMode((v) => !v)}
                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  swapMode
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-sky-300 hover:bg-slate-700'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                {swapMode ? 'Cancel Swap' : 'Swap Player'}
              </button>
            </div>

            <div
              onClick={handlePitchMove}
              className="relative w-full h-[460px] sm:h-[500px] rounded-xl border-2 border-white/25 overflow-hidden select-none cursor-crosshair"
              style={{
                background:
                  'repeating-linear-gradient(0deg, #16542c 0px, #16542c 36px, #1b6535 36px, #1b6535 72px)',
              }}
            >
              {/* Pitch Chalk Markings */}
              <div className="pointer-events-none absolute inset-3 border border-white/40 rounded-sm">
                <div className="absolute left-0 right-0 top-1/2 h-px bg-white/40" />
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border border-white/40" />
                <div className="absolute left-1/2 top-0 -translate-x-1/2 w-44 h-16 border-x border-b border-white/40" />
                <div className="absolute left-1/2 bottom-0 -translate-x-1/2 w-44 h-16 border-x border-t border-white/40" />
              </div>

              {/* 11 Individual Player Cards */}
              {cards.map((card, idx) => {
                const leftPct = Math.max(8, Math.min(92, ((card.nz + 1) / 2) * 100));
                const topPct = Math.max(7, Math.min(93, ((1 - card.nx) / 2) * 100));
                const isSel = idx === selectedIdx;
                return (
                  <button
                    key={card.uid}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCardClick(idx);
                    }}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-[70px] sm:w-[76px] rounded-lg border-2 p-1 shadow-lg transition-transform cursor-pointer text-left ${
                      RARITY_STYLES[card.rarity]
                    } ${
                      isSel
                        ? 'ring-2 ring-white scale-110 z-20'
                        : 'hover:scale-105 z-10'
                    }`}
                  >
                    <div className="flex items-start justify-between leading-none">
                      <div>
                        <div className="font-mono text-sm font-extrabold text-amber-300 leading-none">
                          {card.ovr}
                        </div>
                        <div className="text-[9px] font-extrabold text-sky-300 uppercase mt-0.5">
                          {card.position}
                        </div>
                      </div>
                      <ClubCrest clubId={clubId} size={15} />
                    </div>
                    <div className="mt-1 flex items-center justify-between border-t border-white/15 pt-0.5">
                      <span className="truncate text-[10px] font-bold text-white max-w-[46px]">
                        {card.name}
                      </span>
                      <span className="font-mono text-[9px] text-slate-300">
                        #{card.jersey}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Card Details, Tactical Anchor Nudger & Adaptive Skills */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className={`rounded-xl border-2 p-4 ${RARITY_STYLES[selectedCard.rarity]}`}>
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-3xl font-extrabold text-amber-300">
                      {selectedCard.ovr}
                    </span>
                    <div>
                      <div className="text-xs font-extrabold text-sky-300 uppercase">
                        {selectedCard.position} · #{selectedCard.jersey} · LV {selectedCard.level}
                      </div>
                      <div className="font-display text-2xl text-white uppercase tracking-wide">
                        {selectedCard.name}
                      </div>
                    </div>
                  </div>
                </div>
                <ClubCrest clubId={clubId} size={36} />
              </div>

              {/* XP Progression Bar */}
              <div className="mt-3">
                <div className="flex justify-between text-[11px] font-mono text-slate-300 mb-1">
                  <span>Match Growth XP</span>
                  <span>
                    {selectedCard.xp} / {selectedCard.xpToNext}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-950 overflow-hidden">
                  <div
                    className="h-full bg-amber-400"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((selectedCard.xp / Math.max(1, selectedCard.xpToNext)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* 6 Key Attributes */}
              <div className="mt-3.5 grid grid-cols-3 gap-2">
                {(
                  [
                    ['PAC', selectedCard.attributes.pace],
                    ['SHO', selectedCard.attributes.shooting],
                    ['PAS', selectedCard.attributes.passing],
                    ['DRI', selectedCard.attributes.dribbling],
                    ['DEF', selectedCard.attributes.defending],
                    ['PHY', selectedCard.attributes.physical],
                  ] as const
                ).map(([label, val]) => (
                  <div
                    key={label}
                    className="rounded-lg bg-slate-950/70 px-2.5 py-1.5 flex items-center justify-between border border-white/10"
                  >
                    <span className="text-[11px] font-bold text-slate-400">{label}</span>
                    <span
                      className={`font-mono text-sm font-extrabold ${
                        val >= 90 ? 'text-emerald-400' : val >= 80 ? 'text-sky-300' : 'text-white'
                      }`}
                    >
                      {val}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Fine Anchor Position Controls */}
            <div className="rounded-xl border border-white/10 bg-slate-900/80 p-3 flex items-center justify-between">
              <div className="text-xs text-slate-300 flex items-center gap-1.5">
                <Move className="w-4 h-4 text-sky-400" />
                <span>Anchor ({selectedCard.nx.toFixed(2)}, {selectedCard.nz.toFixed(2)})</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => nudgeCard(0.08, 0)}
                  className="min-h-[36px] rounded bg-slate-800 px-2.5 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer"
                >
                  Push Up
                </button>
                <button
                  type="button"
                  onClick={() => nudgeCard(-0.08, 0)}
                  className="min-h-[36px] rounded bg-slate-800 px-2.5 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer"
                >
                  Drop
                </button>
              </div>
            </div>

            {/* Adaptive Skills Panel */}
            <div className="rounded-xl border border-white/10 bg-slate-900/80 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Adaptive Matchday Skills
                </span>
                <span className="text-[10px] text-slate-400">Upgrades Post-Match</span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {selectedCard.skills.map((sk) => (
                  <div
                    key={sk.id}
                    className="rounded-lg border border-sky-400/25 bg-slate-950/75 px-3 py-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-amber-400" />
                        {sk.name}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-amber-300">
                        TIER {sk.tier}/3
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{sk.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-auto min-h-[44px] rounded-xl bg-sky-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer"
            >
              Confirm Game Plan &amp; Return
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
