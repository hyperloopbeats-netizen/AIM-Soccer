import React from 'react';
import { Sparkles, TrendingUp, X } from 'lucide-react';
import { PlayerUpgradeSummary } from '../types';

interface PostMatchGrowthModalProps {
  clubName: string;
  report: PlayerUpgradeSummary[];
  onClose: () => void;
}

export const PostMatchGrowthModal: React.FC<PostMatchGrowthModalProps> = ({
  clubName,
  report,
  onClose,
}) => {
  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#060911]/90 p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-emerald-400/30 bg-[#0b101b] p-5 shadow-2xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <div className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" />
              Post-Match Organic Growth Loop
            </div>
            <h2 className="font-display text-2xl text-white uppercase tracking-wide">
              {clubName} Card Ratings &amp; Evolutions
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Growth Summary"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
          {report.map((row, idx) => {
            const leveledUp = row.newOvr > row.oldOvr || row.newLevel > row.oldLevel;
            return (
              <div
                key={row.uid}
                className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
                  idx === 0
                    ? 'border-amber-400/50 bg-amber-500/10'
                    : leveledUp
                    ? 'border-emerald-400/40 bg-emerald-500/10'
                    : 'border-white/10 bg-slate-900/75'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center font-mono text-sm font-extrabold ${
                      row.matchRating >= 8.0
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                    }`}
                  >
                    {row.matchRating.toFixed(1)}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <span>
                        #{row.jersey} {row.name}
                      </span>
                      <span className="text-[10px] font-mono text-sky-300 bg-sky-500/15 px-1.5 py-0.5 rounded">
                        {row.position}
                      </span>
                      {idx === 0 && (
                        <span className="text-[10px] font-extrabold text-amber-300 uppercase">
                          MOTM
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                      <span className="font-mono text-emerald-300">+{row.xpEarned} XP</span>
                      <span>· {row.upgradedStatLabel}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {row.unlockedSkill && (
                    <div className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      {row.unlockedSkill.name} T{row.unlockedSkill.tier}
                    </div>
                  )}
                  <div className="text-right font-mono">
                    {leveledUp ? (
                      <div className="text-sm font-extrabold text-emerald-400">
                        {row.oldOvr} → {row.newOvr} OVR
                      </div>
                    ) : (
                      <div className="text-sm font-bold text-slate-300">{row.newOvr} OVR</div>
                    )}
                    <div className="text-[10px] text-slate-400">LV {row.newLevel}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] rounded-xl bg-sky-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer"
        >
          Save Upgrades &amp; Continue
        </button>
      </div>
    </div>
  );
};
