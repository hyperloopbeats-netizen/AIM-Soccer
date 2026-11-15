import React, { useState } from 'react';
import {
  Camera,
  FastForward,
  Film,
  LayoutGrid,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Shirt,
  SlidersHorizontal,
  Star,
  TrendingUp,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ALL_CLUB_IDS, CLUBS } from '../soccer/clubs';
import { getRelativeLuminance } from '../soccer/uniformDesigner';
import {
  CameraMode,
  ClubId,
  DifficultyLevel,
  FormationId,
  GameFormat,
  GameSnapshot,
  KitSlot,
  Mentality,
  UniformDesign,
  WeatherPreset,
} from '../types';
import { ClubCrest } from './ClubCrest';
import { DualThumbsticks } from './DualThumbsticks';
import { TacticalRadar } from './TacticalRadar';

interface MatchHUDProps {
  snap: GameSnapshot;
  uniforms: Record<ClubId, Record<KitSlot, UniformDesign>>;
  onOpenUniformDesigner: () => void;
  onOpenGamePlan: () => void;
  onOpenGrowthReport: () => void;
  onSetFormat: (format: GameFormat) => void;
  onSetUserClub: (club: ClubId) => void;
  onStartMatch: () => void;
  onSkipIntro: () => void;
  onStartSecondHalf: () => void;
  onAdvanceCupMatch: () => void;
  onTriggerReplay: () => void;
  onSkipReplay: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onSetControlMode: (mode: 'PLAYER' | 'AI_VS_AI') => void;
  onSetCameraMode: (mode: CameraMode) => void;
  onSetDifficulty: (diff: DifficultyLevel) => void;
  onSetWeather: (weather: WeatherPreset) => void;
  onSetFormation: (team: 'HOME' | 'AWAY', f: FormationId) => void;
  onSetMentality: (team: 'HOME' | 'AWAY', m: Mentality) => void;
  onSetHalfDuration: (sec: number) => void;
  onLeftStick: (x: number, y: number) => void;
  onRightPull: (pullX: number, pullY: number) => void;
  onRightRelease: (
    flickVx: number,
    flickVy: number,
    lastPullX: number,
    lastPullY: number
  ) => void;
  onSkillMove: () => void;
  onPassOrSwitch: () => void;
}

const HALF_PRESETS = [
  { sec: 180, label: '3m' },
  { sec: 300, label: '5m' },
  { sec: 600, label: '10m' },
  { sec: 2700, label: '45m Real' },
];

export const MatchHUD: React.FC<MatchHUDProps> = ({
  snap,
  uniforms,
  onOpenUniformDesigner,
  onOpenGamePlan,
  onOpenGrowthReport,
  onSetFormat,
  onSetUserClub,
  onStartMatch,
  onSkipIntro,
  onStartSecondHalf,
  onAdvanceCupMatch,
  onTriggerReplay,
  onSkipReplay,
  onTogglePause,
  onToggleMute,
  onToggleVoice,
  onSetControlMode,
  onSetCameraMode,
  onSetDifficulty,
  onSetWeather,
  onSetFormation,
  onSetMentality,
  onSetHalfDuration,
  onLeftStick,
  onRightPull,
  onRightRelease,
  onSkillMove,
  onPassOrSwitch,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const homeClub = CLUBS[snap.activeClubs[0] || 'AZURE'];
  const awayClub = CLUBS[snap.activeClubs[1] || 'CRIMSON'];
  const homeKit = uniforms[homeClub.id]?.[snap.userKitSlot] || uniforms.AZURE.HOME;
  const awayKit = uniforms[awayClub.id]?.[snap.awayKitSlot] || uniforms.CRIMSON.AWAY;

  const homeTextClass =
    getRelativeLuminance(homeKit.primaryHex) > 0.58 ? 'text-slate-950' : 'text-white';
  const awayTextClass =
    getRelativeLuminance(awayKit.primaryHex) > 0.58 ? 'text-slate-950' : 'text-white';

  const totalPoss = Math.max(
    1,
    snap.stats.possessionTicks.reduce((sum, v) => sum + v, 0)
  );
  const possHomePct = Math.round((snap.stats.possessionTicks[0] / totalPoss) * 100);
  const possAwayPct = 100 - possHomePct;

  const hasBall =
    snap.controlMode === 'PLAYER' && snap.ballOwnerId === snap.controlledPlayerId;

  const cameraOrder: CameraMode[] = ['BROADCAST', 'TELE', 'END_TO_END', 'TACTICAL'];
  const cameraLabels: Record<CameraMode, string> = {
    BROADCAST: 'Broadcast',
    TELE: 'Tele Zoom',
    END_TO_END: 'End-to-End',
    TACTICAL: 'Tactical Top',
  };
  const nextCamera = () => {
    const idx = cameraOrder.indexOf(snap.cameraMode);
    onSetCameraMode(cameraOrder[(idx + 1) % cameraOrder.length]);
  };

  const weatherOrder: WeatherPreset[] = ['SUNLIT_DAY', 'NIGHT_FLOODLIT', 'GOLDEN_DUSK'];
  const nextWeather = () => {
    const idx = weatherOrder.indexOf(snap.weather);
    onSetWeather(weatherOrder[(idx + 1) % weatherOrder.length]);
  };

  const goalDiff = snap.scores[0] - snap.scores[1];
  const stars =
    goalDiff >= 2 ? 3 : goalDiff >= 1 ? 2 : goalDiff === 0 && snap.stats.shotsOnTarget[0] >= 2 ? 1 : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* PES 2026 OVERHEAD PROJECTED PLAYER NAMEPLATE & TRIANGLE CURSOR */}
      {snap.overheadMarker.visible && (
        <div
          style={{
            left: `${snap.overheadMarker.xPct}%`,
            top: `${snap.overheadMarker.yPct}%`,
          }}
          className="pointer-events-none fixed -translate-x-1/2 -translate-y-full flex flex-col items-center z-0"
        >
          <span className="rounded bg-[#090d16]/85 px-1.5 py-0.5 font-sans text-[11px] font-bold text-white shadow-sm whitespace-nowrap border border-white/15">
            {snap.overheadMarker.name}
          </span>
          <div
            className={`mt-0.5 h-0 w-0 border-x-[6px] border-x-transparent border-t-[9px] ${
              snap.overheadMarker.hasBall ? 'border-t-amber-300' : 'border-t-cyan-400'
            }`}
          />
        </div>
      )}

      {/* TOP TV BROADCAST BAR: PES SCOREBUG + TV WATERMARK & CONTROLS */}
      <div className="flex flex-wrap items-start justify-between gap-1.5 sm:gap-2">
        {/* Left: Full TV Scorebug + Kit Colour Strips + Stoppage + Player Bar */}
        <div className="pointer-events-auto flex flex-col gap-1 max-w-full">
          {snap.format === 'CUP_2V2' ? (
            <div className="flex flex-col items-start">
              <div className="flex items-stretch overflow-hidden rounded-lg border border-white/25 bg-[#090d16]/95 shadow-lg">
                {/* Home Binary Kit Strip */}
                <div className="flex flex-col w-1.5 sm:w-2">
                  <div className="flex-1" style={{ backgroundColor: homeKit.primaryHex }} />
                  <div className="flex-1" style={{ backgroundColor: homeKit.binaryHex }} />
                </div>
                <div
                  className="flex items-center gap-1.5 sm:gap-2 px-1.5 sm:px-2.5 py-1 sm:py-1.5"
                  style={{ backgroundColor: homeKit.primaryHex }}
                >
                  <ClubCrest clubId={homeClub.id} size={20} />
                  <span
                    className={`font-display text-xs sm:text-base tracking-wide uppercase whitespace-nowrap ${homeTextClass}`}
                  >
                    {homeClub.shortName}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 bg-[#f8fafc] text-slate-950">
                  <span className="font-mono text-base sm:text-xl font-extrabold tabular-nums">
                    {snap.scores[0]}
                  </span>
                  <div className="flex flex-col items-center leading-none px-0.5 sm:px-1">
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-[10px] sm:text-[11px] font-extrabold text-slate-900 tabular-nums">
                        {snap.tvClockDisplay}
                      </span>
                      {snap.stoppageMinutes > 0 && (
                        <span className="rounded bg-emerald-600 px-1 text-[9px] font-extrabold text-white">
                          +{snap.stoppageMinutes}
                        </span>
                      )}
                    </div>
                    <span className="text-[8.5px] sm:text-[9px] font-extrabold text-sky-700 uppercase">
                      {snap.half === 1 ? '1ST HALF' : '2ND HALF'}
                    </span>
                  </div>
                  <span className="font-mono text-base sm:text-xl font-extrabold tabular-nums">
                    {snap.scores[1]}
                  </span>
                </div>

                <div
                  className="flex items-center gap-1.5 sm:gap-2 px-1.5 sm:px-2.5 py-1 sm:py-1.5"
                  style={{ backgroundColor: awayKit.primaryHex }}
                >
                  <span
                    className={`font-display text-xs sm:text-base tracking-wide uppercase whitespace-nowrap ${awayTextClass}`}
                  >
                    {awayClub.shortName}
                  </span>
                  <ClubCrest clubId={awayClub.id} size={20} />
                </div>
                {/* Away Binary Kit Strip */}
                <div className="flex flex-col w-1.5 sm:w-2">
                  <div className="flex-1" style={{ backgroundColor: awayKit.primaryHex }} />
                  <div className="flex-1" style={{ backgroundColor: awayKit.binaryHex }} />
                </div>
              </div>

              <div className="ml-2 hidden sm:flex items-center gap-2 rounded-b bg-[#0f172a]/95 px-2.5 py-0.5 text-[9px] font-bold tracking-widest text-white uppercase border-x border-b border-white/15">
                <span>
                  {snap.phase === 'REPLAY'
                    ? 'HD REPLAY 0.38x'
                    : snap.phase === 'INTRO'
                    ? 'MATCHDAY INTRO'
                    : snap.cupBracket.stage === 'FINAL'
                    ? 'CUP FINAL · LIVE'
                    : 'LIVE 11V11 · VANCOUVER'}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-sky-300">
                  {snap.halfDurationSeconds === 2700 ? '45M REAL-TIME' : `${Math.round(snap.halfDurationSeconds / 60)}M HALF`}
                </span>
              </div>
            </div>
          ) : (
            /* 4-TEAM QUAD ARENA LIVE SCORE STRIP */
            <div className="flex flex-col items-start">
              <div className="flex items-stretch overflow-hidden rounded-lg border border-white/20 bg-[#090d16]/95 shadow-lg">
                {snap.activeClubs.map((cId, idx) => {
                  const club = CLUBS[cId];
                  const quadText =
                    getRelativeLuminance(club.primaryHex) > 0.58 ? 'text-slate-950' : 'text-white';
                  return (
                    <div
                      key={cId}
                      className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-1 sm:py-1.5 border-r border-white/10 last:border-r-0"
                      style={{ backgroundColor: club.primaryHex }}
                    >
                      <ClubCrest clubId={cId} size={18} />
                      <span className={`hidden sm:inline font-display text-xs tracking-wide uppercase ${quadText}`}>
                        {club.shortName}
                      </span>
                      <span className={`font-mono text-sm sm:text-base font-extrabold tabular-nums ${quadText}`}>
                        {snap.scores[idx]}
                      </span>
                    </div>
                  );
                })}
                <div className="flex items-center gap-1 bg-[#0f172a] px-2 sm:px-2.5 py-1 text-amber-300 font-mono text-xs font-bold tabular-nums">
                  {snap.tvClockDisplay}
                </div>
              </div>
              <div className="ml-2 hidden sm:block rounded-b bg-[#0f172a]/95 px-2.5 py-0.5 text-[9px] font-bold tracking-widest text-sky-300 uppercase border-x border-b border-white/15">
                {snap.phase === 'REPLAY' ? 'HD REPLAY 0.38x' : '4-TEAM QUAD ARENA · 20 PLAYERS'}
              </div>
            </div>
          )}

          {/* Compact Active Player OVR + Stamina + Action + Hyper Momentum Bar */}
          {snap.controlMode === 'PLAYER' && snap.phase !== 'PRE_MATCH' && (
            <div className="flex items-center gap-2.5 rounded-md border border-white/15 bg-[#090d16]/92 px-2.5 py-1 text-[11px]">
              <span className="font-mono font-extrabold text-amber-300">
                {snap.controlledPlayerOvr}
              </span>
              <span className="font-mono font-bold text-sky-400">
                #{snap.controlledPlayerJersey} {snap.controlledPlayerName}
              </span>
              <div className="flex items-center gap-1" title="Stamina">
                <div className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-100"
                    style={{ width: `${Math.round(snap.controlledPlayerStamina * 100)}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-1" title="Hyper Strike Momentum">
                <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all duration-150 ${
                      snap.hyperStrikeReady ? 'bg-rose-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${Math.round(snap.momentumHome)}%` }}
                  />
                </div>
                <span
                  className={`font-mono text-[10px] font-bold ${
                    snap.hyperStrikeReady ? 'text-rose-400' : 'text-amber-300'
                  }`}
                >
                  {snap.hyperStrikeReady ? 'HYPER' : `${Math.round(snap.momentumHome)}%`}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right: TV Broadcast Bug + Non-Clipping Responsive Controls */}
        <div className="pointer-events-auto flex flex-col items-end gap-1 ml-auto">
          <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-1.5">
            <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#090d16]/92 px-2.5 py-2 text-[10px] font-extrabold tracking-widest text-white uppercase">
              <Tv className="w-3.5 h-3.5 text-amber-400" />
              <span>AIM SPORTS</span>
              <span className="rounded bg-amber-400 px-1 py-0.2 text-[9px] text-slate-950">HD</span>
            </div>

            <div className="hidden lg:flex items-center rounded-lg border border-white/15 bg-[#090d16]/92 p-0.5">
              <button
                type="button"
                onClick={() => onSetControlMode('PLAYER')}
                className={`min-h-[38px] px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  snap.controlMode === 'PLAYER'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Play
              </button>
              <button
                type="button"
                onClick={() => onSetControlMode('AI_VS_AI')}
                className={`min-h-[38px] px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  snap.controlMode === 'AI_VS_AI'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                AI vs AI
              </button>
            </div>

            {snap.replayAvailable && snap.phase === 'LIVE' && (
              <button
                type="button"
                onClick={onTriggerReplay}
                className="flex min-h-[40px] sm:min-h-[44px] items-center gap-1 rounded-lg border border-amber-400/45 bg-[#090d16]/92 px-2 sm:px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Watch HD Slow-Motion Replay"
              >
                <Film className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Replay</span>
              </button>
            )}

            <button
              type="button"
              onClick={nextCamera}
              className="flex min-h-[40px] sm:min-h-[44px] items-center gap-1 rounded-lg border border-white/15 bg-[#090d16]/92 px-2 sm:px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Switch Camera"
            >
              <Camera className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden md:inline">{cameraLabels[snap.cameraMode]}</span>
            </button>

            <button
              type="button"
              onClick={onToggleVoice}
              aria-label={snap.voiceEnabled ? 'Disable voice announcer' : 'Enable voice announcer'}
              title="Toggle Live Voice Announcer"
              className="hidden sm:flex min-h-[40px] sm:min-h-[44px] min-w-[40px] sm:min-w-[44px] items-center justify-center rounded-lg border border-white/15 bg-[#090d16]/92 p-1.5 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {snap.voiceEnabled ? (
                <Mic className="w-4 h-4 text-emerald-400" />
              ) : (
                <MicOff className="w-4 h-4 text-slate-400" />
              )}
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              aria-label={snap.paused ? 'Resume match' : 'Pause match'}
              className="flex min-h-[40px] sm:min-h-[44px] min-w-[40px] sm:min-w-[44px] items-center justify-center rounded-lg border border-white/15 bg-[#090d16]/92 p-1.5 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {snap.paused ? (
                <Play className="w-4 h-4 text-emerald-400" />
              ) : (
                <Pause className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={snap.muted ? 'Unmute audio' : 'Mute audio'}
              className="flex min-h-[40px] sm:min-h-[44px] min-w-[40px] sm:min-w-[44px] items-center justify-center rounded-lg border border-white/15 bg-[#090d16]/92 p-1.5 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {snap.muted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-sky-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="flex min-h-[40px] sm:min-h-[44px] items-center gap-1 rounded-lg border border-white/15 bg-[#090d16]/92 px-2.5 sm:px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          </div>
        </div>
      </div>

      {/* CENTER-STAGE DYNAMIC INTRO, HD REPLAY, ANNOUNCEMENTS & ADAPTIVE PRE-MATCH HUB */}
      <div className="flex flex-col items-center justify-center my-auto gap-3">
        {/* Dynamic Intro Overlay */}
        {snap.phase === 'INTRO' && (
          <div className="pointer-events-auto max-w-lg rounded-2xl border border-white/20 bg-[#090d16]/92 px-7 py-5 text-center shadow-2xl">
            <div className="text-[11px] font-bold tracking-widest text-amber-300 uppercase">
              {snap.format === 'QUAD_4WAY'
                ? '4-Team Quad Arena Showcase'
                : snap.cupBracket.stage === 'FINAL'
                ? '4-Club Knockout Grand Final'
                : '11v11 Matchday Broadcast'}
            </div>
            <div className="mt-1 text-xs text-slate-300">{homeClub.stadiumName}</div>
            <div className="mt-3 flex items-center justify-center gap-4">
              {snap.activeClubs.map((cId) => (
                <div key={cId} className="flex flex-col items-center gap-1">
                  <ClubCrest clubId={cId} size={40} />
                  <span className="font-display text-xs tracking-wider text-white uppercase">
                    {CLUBS[cId].shortName}
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={onSkipIntro}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-sky-400 px-5 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer"
            >
              <FastForward className="w-4 h-4" />
              Skip Intro to Kickoff
            </button>
          </div>
        )}

        {/* Smooth HD Slow-Motion Replay Overlay */}
        {snap.phase === 'REPLAY' && (
          <div className="pointer-events-auto flex flex-col items-center gap-2 rounded-xl border border-amber-400/40 bg-[#090d16]/92 px-5 py-2.5 shadow-2xl">
            <div className="flex items-center gap-3">
              <Film className="w-4 h-4 text-amber-400" />
              <span className="font-display text-lg tracking-wider text-white uppercase">
                HD Slow-Motion Replay · 0.38x
              </span>
              <button
                type="button"
                onClick={onSkipReplay}
                className="min-h-[36px] rounded-md bg-white/15 px-3 py-1 text-xs font-bold text-white hover:bg-white/25 transition-colors cursor-pointer"
              >
                Skip
              </button>
            </div>
            <div className="h-1.5 w-56 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-amber-400 transition-all duration-75"
                style={{ width: `${Math.round(snap.replayProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Gameplay Highlight / Referee Card Announcement Banner */}
        {snap.announcement &&
          snap.phase !== 'PRE_MATCH' &&
          snap.phase !== 'INTRO' &&
          snap.phase !== 'REPLAY' &&
          snap.phase !== 'HALFTIME' &&
          snap.phase !== 'FULLTIME' && (
            <div
              className={`rounded-xl border px-4 sm:px-6 py-2 sm:py-3 text-center shadow-2xl ${
                snap.announcement.kind === 'CARD'
                  ? 'border-amber-400 bg-amber-950/95'
                  : 'border-white/20 bg-[#090d16]/92'
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                {snap.announcement.clubId && (
                  <ClubCrest clubId={snap.announcement.clubId} size={24} />
                )}
                <div className="font-display text-2xl sm:text-3xl tracking-wider text-white uppercase">
                  {snap.announcement.title}
                </div>
              </div>
              <div className="mt-0.5 text-xs font-medium text-slate-300">
                {snap.announcement.subtitle}
              </div>
            </div>
          )}

        {/* ADAPTIVE PES/eFOOTBALL PRE-MATCH LAUNCH HUB */}
        {snap.phase === 'PRE_MATCH' && (
          <div className="pointer-events-auto w-full max-w-2xl max-h-[82vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#090d16]/95 p-4 sm:p-5 text-center shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5 text-xs text-slate-300">
              <span className="font-bold text-sky-400 uppercase tracking-wider">
                {homeClub.stadiumName}
              </span>
              <div className="flex items-center gap-1">
                {HALF_PRESETS.map((p) => (
                  <button
                    key={p.sec}
                    type="button"
                    onClick={() => onSetHalfDuration(p.sec)}
                    className={`min-h-[34px] rounded-md px-2 py-1 font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                      snap.halfDurationSeconds === p.sec
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 flex items-center justify-center gap-5">
              <div className="flex items-center gap-2">
                <ClubCrest clubId={homeClub.id} size={34} />
                <div className="text-left">
                  <div className="text-[10px] font-bold text-sky-400 uppercase">Home XI</div>
                  <div className="font-display text-xl text-white uppercase">{homeClub.name}</div>
                </div>
              </div>
              <div className="rounded-full border border-amber-400/50 bg-slate-900 px-3 py-1 font-display text-sm font-bold text-amber-300">
                VS
              </div>
              <div className="flex items-center gap-2">
                <div className="text-right">
                  <div className="text-[10px] font-bold text-rose-400 uppercase">Away XI</div>
                  <div className="font-display text-xl text-white uppercase">{awayClub.name}</div>
                </div>
                <ClubCrest clubId={awayClub.id} size={34} />
              </div>
            </div>

            {/* Mode Switcher */}
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => onSetFormat('CUP_2V2')}
                className={`min-h-[42px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  snap.format === 'CUP_2V2'
                    ? 'bg-sky-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Full 11v11 Match (105m × 68m)
              </button>
              <button
                type="button"
                onClick={() => onSetFormat('QUAD_4WAY')}
                className={`min-h-[42px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  snap.format === 'QUAD_4WAY'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                4-Team Quad Arena (20 Players)
              </button>
            </div>

            {/* 4 Club Selector */}
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ALL_CLUB_IDS.map((cId) => {
                const club = CLUBS[cId];
                const selected = snap.cupBracket.userClub === cId;
                return (
                  <button
                    key={cId}
                    type="button"
                    onClick={() => onSetUserClub(cId)}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition-colors cursor-pointer ${
                      selected
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-white/10 bg-slate-900/80 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <ClubCrest clubId={cId} size={26} />
                    <span className="font-display text-sm tracking-wide uppercase">
                      {club.name}
                    </span>
                    <span className="text-[10px] text-slate-400">{club.defaultFormation} · {club.styleTag}</span>
                  </button>
                );
              })}
            </div>

            {/* PES Bottom Adaptive Menu Strip */}
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={onStartMatch}
                className="col-span-2 sm:col-span-1 min-h-[46px] rounded-lg bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 transition-colors uppercase cursor-pointer"
              >
                Kick Off
              </button>
              <button
                type="button"
                onClick={onOpenGamePlan}
                className="min-h-[46px] rounded-lg border border-white/15 bg-slate-900 px-2.5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition-colors uppercase flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-sky-400" />
                Game Plan
              </button>
              <button
                type="button"
                onClick={onOpenUniformDesigner}
                className="min-h-[46px] rounded-lg border border-white/15 bg-slate-900 px-2.5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition-colors uppercase flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Shirt className="w-3.5 h-3.5 text-emerald-400" />
                Uniform
              </button>
              <button
                type="button"
                onClick={nextWeather}
                className="min-h-[46px] rounded-lg border border-white/15 bg-slate-900 px-2.5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition-colors uppercase cursor-pointer"
              >
                {snap.weather === 'SUNLIT_DAY'
                  ? 'Sunlit Day'
                  : snap.weather === 'NIGHT_FLOODLIT'
                  ? 'Night Flood'
                  : 'Golden Dusk'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetControlMode('AI_VS_AI');
                  onStartMatch();
                }}
                className="min-h-[46px] rounded-lg border border-white/15 bg-slate-900 px-2.5 py-2 text-xs font-bold text-amber-300 hover:bg-slate-800 transition-colors uppercase cursor-pointer"
              >
                Watch AI
              </button>
            </div>
          </div>
        )}

        {/* HALFTIME BREAK CARD */}
        {snap.phase === 'HALFTIME' && (
          <div className="pointer-events-auto max-w-md rounded-2xl border border-white/15 bg-[#090d16]/95 p-6 text-center shadow-2xl">
            <div className="text-xs font-bold tracking-wider text-amber-400 uppercase">
              Halftime Break · {snap.tvClockDisplay}
            </div>
            {snap.format === 'CUP_2V2' ? (
              <div className="mt-2 font-display text-3xl text-white">
                {homeClub.shortName} {snap.scores[0]} — {snap.scores[1]} {awayClub.shortName}
              </div>
            ) : (
              <div className="mt-2 flex items-center justify-center gap-3">
                {snap.activeClubs.map((cId, idx) => (
                  <div key={cId} className="flex items-center gap-1 font-mono text-lg text-white">
                    <ClubCrest clubId={cId} size={22} />
                    <span>{snap.scores[idx]}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 flex justify-center gap-5 text-xs text-slate-300 font-mono">
              <span>Possession {possHomePct}% / {possAwayPct}%</span>
              <span>Shots {snap.stats.shots[0]} / {snap.stats.shots[1]}</span>
              <span>Fouls {snap.stats.fouls[0]} / {snap.stats.fouls[1]}</span>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onStartSecondHalf}
                className="min-h-[44px] rounded-lg bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-300 transition-colors whitespace-nowrap cursor-pointer"
              >
                Start 2nd Half
              </button>
              <button
                type="button"
                onClick={onOpenGamePlan}
                className="min-h-[44px] rounded-lg border border-white/20 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                Game Plan
              </button>
            </div>
          </div>
        )}

        {/* FULL TIME & ORGANIC GROWTH SUMMARY CARD */}
        {snap.phase === 'FULLTIME' && (
          <div className="pointer-events-auto max-w-md rounded-2xl border border-white/15 bg-[#090d16]/95 p-6 text-center shadow-2xl">
            <div className="flex items-center justify-center gap-1.5 mb-2">
              {snap.format === 'CUP_2V2' && snap.cupBracket.champion ? (
                <Trophy className="w-7 h-7 text-amber-400" />
              ) : (
                [1, 2, 3].map((idx) => (
                  <Star
                    key={idx}
                    className={`w-6 h-6 ${
                      idx <= stars ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
                    }`}
                  />
                ))
              )}
            </div>
            <div className="text-xs font-bold tracking-wider text-emerald-400 uppercase">
              {snap.format === 'CUP_2V2' && snap.cupBracket.champion
                ? `${CLUBS[snap.cupBracket.champion].name} Wins the AIM Cup!`
                : 'Full Time Broadcast Summary'}
            </div>

            {snap.format === 'CUP_2V2' ? (
              <div className="mt-1 font-display text-3xl text-white">
                {homeClub.name} {snap.scores[0]} — {snap.scores[1]} {awayClub.name}
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                {snap.activeClubs.map((cId, idx) => (
                  <div
                    key={cId}
                    className="flex items-center justify-between rounded-lg bg-slate-900 px-3 py-1.5"
                  >
                    <span className="flex items-center gap-1.5 font-semibold text-white">
                      <ClubCrest clubId={cId} size={18} />
                      {CLUBS[cId].shortName}
                    </span>
                    <span className="font-mono text-base font-bold text-amber-300">
                      {snap.scores[idx]}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 grid grid-cols-3 gap-1.5 text-xs text-slate-300 border-y border-white/10 py-3 font-mono">
              <div>Possession</div>
              <div className="text-sky-400">{possHomePct}%</div>
              <div className="text-rose-400">{possAwayPct}%</div>
              <div>Shots (On)</div>
              <div className="text-sky-400">
                {snap.stats.shots[0]} ({snap.stats.shotsOnTarget[0]})
              </div>
              <div className="text-rose-400">
                {snap.stats.shots[1]} ({snap.stats.shotsOnTarget[1]})
              </div>
              <div>Fouls (YC)</div>
              <div className="text-sky-400">
                {snap.stats.fouls[0]} ({snap.stats.yellowCards[0]})
              </div>
              <div className="text-rose-400">
                {snap.stats.fouls[1]} ({snap.stats.yellowCards[1]})
              </div>
              <div>Corners</div>
              <div className="text-sky-400">{snap.stats.corners[0]}</div>
              <div className="text-rose-400">{snap.stats.corners[1]}</div>
              <div>xG</div>
              <div className="text-sky-400">{snap.stats.xg[0].toFixed(2)}</div>
              <div className="text-rose-400">{snap.stats.xg[1].toFixed(2)}</div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {snap.upgradeReport.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenGrowthReport}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-300 transition-colors cursor-pointer"
                >
                  <TrendingUp className="w-4 h-4" />
                  Card Upgrades
                </button>
              )}
              {snap.format === 'CUP_2V2' && snap.cupBracket.stage === 'SF1' && (
                <button
                  type="button"
                  onClick={onAdvanceCupMatch}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
                >
                  <Trophy className="w-4 h-4" />
                  Grand Final
                </button>
              )}
              <button
                type="button"
                onClick={onStartMatch}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-sky-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {snap.format === 'CUP_2V2' && snap.cupBracket.stage === 'CHAMPION'
                  ? 'New Cup'
                  : 'Rematch'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM LIVE BROADCAST ANNOUNCEMENT TICKER */}
      <div className="flex flex-col items-center">
        {snap.commentaryFeed[0] && snap.phase !== 'PRE_MATCH' && (
          <div className="hidden md:block max-w-xl rounded-md bg-[#090d16]/85 px-3.5 py-1 text-center text-[11px] text-slate-200 truncate border border-white/10">
            {snap.commentaryFeed[0]}
          </div>
        )}
      </div>

      {/* ERGONOMIC DUAL THUMBSTICKS */}
      {snap.controlMode === 'PLAYER' &&
        (snap.phase === 'LIVE' || snap.phase === 'KICKOFF' || snap.phase === 'OUT_OF_BOUNDS') && (
          <DualThumbsticks
            hasBall={hasBall}
            contextualAction={snap.contextualAction}
            hyperStrikeReady={snap.hyperStrikeReady}
            skillCooldown={snap.controlledSkillCooldown}
            onLeftStick={onLeftStick}
            onRightPull={onRightPull}
            onRightRelease={onRightRelease}
            onSkillMove={onSkillMove}
            onSwitchOrCall={onPassOrSwitch}
          />
        )}

      {/* SLIDE-OVER TACTICS, KIT DESIGNER, GAME PLAN & RADAR DRAWER */}
      {drawerOpen && (
        <div className="pointer-events-auto fixed inset-y-0 right-0 z-30 w-full max-w-sm border-l border-white/15 bg-[#0b101b]/98 p-5 overflow-y-auto shadow-2xl flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display text-2xl tracking-wide text-white uppercase">
                AIM Kick Adaptive Menu
              </h2>
              <p className="text-xs text-slate-400">
                11v11 tactics, kit room, half length &amp; broadcast camera
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close drawer"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Direct Triggers for Game Plan & Uniform Designer */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onOpenGamePlan();
              }}
              className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4" />
              Game Plan XI
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onOpenUniformDesigner();
              }}
              className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
            >
              <Shirt className="w-4 h-4" />
              Uniform Designer
            </button>
          </div>

          <div className="flex lg:hidden items-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => onSetControlMode('PLAYER')}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                snap.controlMode === 'PLAYER'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300'
              }`}
            >
              Play Match
            </button>
            <button
              type="button"
              onClick={() => onSetControlMode('AI_VS_AI')}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                snap.controlMode === 'AI_VS_AI'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300'
              }`}
            >
              AI vs AI
            </button>
            <button
              type="button"
              onClick={onToggleVoice}
              className="px-2.5 py-2 text-xs font-semibold rounded-md bg-slate-800 text-slate-200 cursor-pointer"
              title="Voice Announcer"
            >
              {snap.voiceEnabled ? 'Mic On' : 'Mic Off'}
            </button>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-300">
              <span>Live Pitch Radar (105m × 68m)</span>
              <span className="text-slate-400">Ball {snap.ballSpeedKmh} km/h</span>
            </div>
            <TacticalRadar
              players={snap.radarPlayers}
              ballX={snap.ballX}
              ballZ={snap.ballZ}
              format={snap.format}
            />
          </div>

          {snap.format === 'CUP_2V2' && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-300">
                {homeClub.name} Formation &amp; Mentality
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '5-3-2'] as FormationId[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onSetFormation('HOME', f)}
                    className={`rounded-md px-2 py-1.5 text-xs font-mono font-semibold transition-colors cursor-pointer ${
                      snap.formationHome === f
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['LOW_BLOCK', 'BALANCED', 'HIGH_PRESS'] as Mentality[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSetMentality('HOME', m)}
                    className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                      snap.mentalityHome === m
                        ? 'bg-sky-500/25 border border-sky-400 text-sky-200'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {m === 'LOW_BLOCK' ? 'Low Block' : m === 'BALANCED' ? 'Balanced' : 'High Press'}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3 border-t border-white/10 pt-3">
            <div className="text-xs font-semibold text-slate-300">AI Difficulty</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['AMATEUR', 'PRO', 'WORLD_CLASS'] as DifficultyLevel[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onSetDifficulty(d)}
                  className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                    snap.difficulty === d
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {d === 'AMATEUR' ? 'Amateur' : d === 'PRO' ? 'Pro' : 'World Class'}
                </button>
              ))}
            </div>

            <div className="text-xs font-semibold text-slate-300 pt-1">Half Length Option</div>
            <div className="grid grid-cols-2 gap-1.5">
              {HALF_PRESETS.map((p) => (
                <button
                  key={p.sec}
                  type="button"
                  onClick={() => onSetHalfDuration(p.sec)}
                  className={`rounded-md px-2 py-1.5 text-xs font-mono font-semibold transition-colors cursor-pointer ${
                    snap.halfDurationSeconds === p.sec
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {p.sec === 2700 ? '45m Real-Time' : `${p.label} Half`}
                </button>
              ))}
            </div>

            <div className="text-xs font-semibold text-slate-300 pt-1">Stadium Atmosphere</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['SUNLIT_DAY', 'NIGHT_FLOODLIT', 'GOLDEN_DUSK'] as WeatherPreset[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onSetWeather(w)}
                  className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                    snap.weather === w
                      ? 'bg-slate-200 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {w === 'SUNLIT_DAY' ? 'Sunlit' : w === 'NIGHT_FLOODLIT' ? 'Floodlit' : 'Dusk'}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onStartMatch();
              setDrawerOpen(false);
            }}
            className="mt-auto inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-sky-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-300 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Restart Match
          </button>
        </div>
      )}
    </div>
  );
};
