import React, { useEffect, useRef, useState } from 'react';
import { SoccerEngine } from './soccer/soccerEngine';
import { CLUBS, createCupBracket } from './soccer/clubs';
import { loadAllSquads } from './soccer/squadProgression';
import { loadAllUniforms } from './soccer/uniformDesigner';
import { GamePlanModal } from './components/GamePlanModal';
import { MatchHUD } from './components/MatchHUD';
import { PostMatchGrowthModal } from './components/PostMatchGrowthModal';
import { UniformDesignerModal } from './components/UniformDesignerModal';
import { ClubId, GameSnapshot, KitSlot, PlayerCard, UniformDesign } from './types';

const INITIAL_SNAPSHOT: GameSnapshot = {
  format: 'CUP_2V2',
  phase: 'PRE_MATCH',
  half: 1,
  clockSeconds: 0,
  halfDurationSeconds: 300,
  tvClockDisplay: '00:00',
  stoppageMinutes: 0,
  activeClubs: ['AZURE', 'CRIMSON'],
  scores: [0, 0, 0, 0],
  cupBracket: createCupBracket('AZURE'),
  controlMode: 'PLAYER',
  paused: false,
  muted: false,
  voiceEnabled: false,
  difficulty: 'PRO',
  cameraMode: 'BROADCAST',
  weather: 'SUNLIT_DAY',
  formationHome: '4-3-3',
  formationAway: '4-2-3-1',
  mentalityHome: 'BALANCED',
  mentalityAway: 'HIGH_PRESS',
  controlledPlayerId: 10,
  controlledPlayerName: 'Jackson',
  controlledPlayerJersey: 15,
  controlledPlayerRole: 'FWD',
  controlledPlayerOvr: 88,
  controlledPlayerStamina: 1,
  controlledSkillCooldown: 0,
  controlledActionLabel: 'IDLE',
  overheadMarker: {
    xPct: 50,
    yPct: 50,
    visible: false,
    name: 'Jackson',
    jersey: 15,
    hasBall: false,
    callingForPass: false,
  },
  ballOwnerId: null,
  ballOwnerTeamIndex: null,
  lastTouchTeamIndex: null,
  leftStickMag: 0,
  rightPullMag: 0,
  contextualAction: 'NONE',
  momentumHome: 25,
  hyperStrikeReady: false,
  hyperStrikeActive: false,
  replayProgress: 0,
  replayAvailable: false,
  restartKind: 'KICKOFF',
  restartTeamIndex: 0,
  ballX: 0,
  ballY: 0.23,
  ballZ: 0,
  ballSpeedKmh: 0,
  announcement: null,
  commentaryFeed: ['AIM Kick 11v11 Matchday ready on full 105m × 68m stadium pitch.'],
  stats: {
    possessionTicks: [1, 1, 0, 0],
    shots: [0, 0, 0, 0],
    shotsOnTarget: [0, 0, 0, 0],
    passes: [0, 0, 0, 0],
    tackles: [0, 0, 0, 0],
    fouls: [0, 0, 0, 0],
    yellowCards: [0, 0, 0, 0],
    corners: [0, 0, 0, 0],
    skillsUser: 0,
    xg: [0, 0, 0, 0],
  },
  radarPlayers: [],
  userKitSlot: 'HOME',
  awayKitSlot: 'AWAY',
  upgradeReport: [],
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SoccerEngine | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [webglError, setWebglError] = useState<string | null>(null);

  const [uniforms, setUniforms] = useState<Record<ClubId, Record<KitSlot, UniformDesign>>>(() =>
    loadAllUniforms(CLUBS)
  );
  const [squads, setSquads] = useState<Record<ClubId, PlayerCard[]>>(() => loadAllSquads(CLUBS));
  const [activeModal, setActiveModal] = useState<'NONE' | 'UNIFORM' | 'GAME_PLAN' | 'GROWTH'>('NONE');

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    let engine: SoccerEngine | null = null;
    try {
      engine = new SoccerEngine(mountEl, (nextSnap) => {
        setSnapshot(nextSnap);
        if (engine) {
          setSquads({ ...engine.getSquads() });
          setUniforms({ ...engine.getUniforms() });
        }
      });
      engine.start();
      engineRef.current = engine;
      setSquads({ ...engine.getSquads() });
      setUniforms({ ...engine.getUniforms() });
      setWebglError(null);
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'Unable to initialize 3D WebGL stadium.'
      );
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const userClubId = snapshot.activeClubs[0] || 'AZURE';
  const awayClubId = snapshot.activeClubs[1] || 'CRIMSON';

  const handleSaveUniform = (clubId: ClubId, slot: KitSlot, design: UniformDesign) => {
    engineRef.current?.setUniformDesign(clubId, slot, design);
    setUniforms((prev) => ({
      ...prev,
      [clubId]: {
        ...prev[clubId],
        [slot]: design,
      },
    }));
  };

  const handleSelectMatchKits = (userSlot: KitSlot, awaySlot: KitSlot) => {
    engineRef.current?.setKitSlots(userSlot, awaySlot);
  };

  const handleUpdateCards = (clubId: ClubId, nextCards: PlayerCard[]) => {
    engineRef.current?.updateClubSquad(clubId, nextCards);
    setSquads((prev) => ({
      ...prev,
      [clubId]: nextCards,
    }));
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#080c15]">
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {webglError ? (
        <div className="relative z-20 flex h-full w-full items-center justify-center p-6">
          <div className="max-w-md rounded-xl border border-white/15 bg-slate-900 p-6 text-center">
            <h1 className="font-display text-2xl text-white uppercase">
              3D Graphics Unavailable
            </h1>
            <p className="mt-2 text-sm text-slate-300">{webglError}</p>
          </div>
        </div>
      ) : (
        <>
          <MatchHUD
            snap={snapshot}
            uniforms={uniforms}
            onOpenUniformDesigner={() => setActiveModal('UNIFORM')}
            onOpenGamePlan={() => setActiveModal('GAME_PLAN')}
            onOpenGrowthReport={() => setActiveModal('GROWTH')}
            onSetFormat={(f) => engineRef.current?.setFormat(f)}
            onSetUserClub={(c) => engineRef.current?.setUserClub(c)}
            onStartMatch={() => engineRef.current?.startMatch()}
            onSkipIntro={() => engineRef.current?.skipIntro()}
            onStartSecondHalf={() => engineRef.current?.startSecondHalf()}
            onAdvanceCupMatch={() => engineRef.current?.advanceCupMatch()}
            onTriggerReplay={() => engineRef.current?.triggerManualReplay()}
            onSkipReplay={() => engineRef.current?.skipReplay()}
            onTogglePause={() => engineRef.current?.togglePause()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onToggleVoice={() => engineRef.current?.toggleVoiceAnnouncer()}
            onSetControlMode={(m) => engineRef.current?.setControlMode(m)}
            onSetCameraMode={(c) => engineRef.current?.setCameraMode(c)}
            onSetDifficulty={(d) => engineRef.current?.setDifficulty(d)}
            onSetWeather={(w) => engineRef.current?.setWeather(w)}
            onSetFormation={(t, f) => engineRef.current?.setFormation(t, f)}
            onSetMentality={(t, m) => engineRef.current?.setMentality(t, m)}
            onSetHalfDuration={(sec) => engineRef.current?.setHalfDuration(sec)}
            onLeftStick={(x, y) => engineRef.current?.setLeftStick(x, y)}
            onRightPull={(px, py) => engineRef.current?.setRightStickPull(px, py)}
            onRightRelease={(vx, vy, px, py) =>
              engineRef.current?.releaseRightStickFlick(vx, vy, px, py)
            }
            onSkillMove={() => engineRef.current?.triggerSkillMove()}
            onPassOrSwitch={() => engineRef.current?.uiPassOrSwitch()}
          />

          {activeModal === 'UNIFORM' && (
            <UniformDesignerModal
              clubId={userClubId}
              awayClubId={awayClubId}
              clubUniforms={uniforms[userClubId]}
              awayUniforms={uniforms[awayClubId]}
              userKitSlot={snapshot.userKitSlot}
              awayKitSlot={snapshot.awayKitSlot}
              onSaveUniform={handleSaveUniform}
              onSelectMatchKits={handleSelectMatchKits}
              onClose={() => setActiveModal('NONE')}
            />
          )}

          {activeModal === 'GAME_PLAN' && (
            <GamePlanModal
              clubId={userClubId}
              cards={squads[userClubId]}
              formation={snapshot.formationHome}
              mentality={snapshot.mentalityHome}
              onUpdateCards={handleUpdateCards}
              onSetFormation={(f) => engineRef.current?.setFormation('HOME', f)}
              onSetMentality={(m) => engineRef.current?.setMentality('HOME', m)}
              onClose={() => setActiveModal('NONE')}
            />
          )}

          {activeModal === 'GROWTH' && snapshot.upgradeReport.length > 0 && (
            <PostMatchGrowthModal
              clubName={CLUBS[userClubId].name}
              report={snapshot.upgradeReport}
              onClose={() => setActiveModal('NONE')}
            />
          )}
        </>
      )}
    </div>
  );
}
