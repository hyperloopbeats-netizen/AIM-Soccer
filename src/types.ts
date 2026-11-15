export type ClubId =
  | 'AZURE'
  | 'CRIMSON'
  | 'EMERALD'
  | 'OBSIDIAN'
  | 'BRAZIL'
  | 'ARGENTINA'
  | 'FRANCE'
  | 'ENGLAND'
  | 'SPAIN'
  | 'JAPAN'
  | 'CANADA'
  | 'GERMANY';

export type TeamTier = 'CLUB' | 'INTERNATIONAL';

export type CampaignMode = 'STORYLINE' | 'SKIRMISH' | 'MULTIPLAYER' | 'QUAD_ARENA';

export type GameFormat = 'CUP_2V2' | 'QUAD_4WAY';

export type KitSlot = 'HOME' | 'AWAY' | 'THIRD' | 'FOURTH';

export type UniformPattern =
  | 'VERTICAL_STRIPES'
  | 'HORIZONTAL_HOOPS'
  | 'CHEST_BAND'
  | 'CENTER_PANEL'
  | 'CHEVRON_WAVE'
  | 'HALF_AND_HALF'
  | 'SHOULDER_YOKE'
  | 'PINSTRIPES';

export interface UniformDesign {
  slot: KitSlot;
  pattern: UniformPattern;
  primaryHex: string;
  binaryHex: string; // Automatically derived high-contrast binary partner (editable)
  accentHex: string;
  shortsHex: string;
  socksHex: string;
  collarHex: string;
  sponsorText: string;
}

export type PlayerRole = 'GK' | 'DEF' | 'MID' | 'FWD';

export type SpecificPosition =
  | 'GK'
  | 'CB'
  | 'LB'
  | 'RB'
  | 'DMF'
  | 'CMF'
  | 'AMF'
  | 'LWF'
  | 'RWF'
  | 'CF';

export type PlayerMakeId =
  | 'SWEEPER_SHOTSTOPPER'
  | 'BALL_PLAYING_STOPPER'
  | 'INVERTED_WINGBACK'
  | 'DEEP_LYING_PLAYMAKER'
  | 'BOX_TO_BOX_ENGINE'
  | 'CREATIVE_NO10'
  | 'INVERTED_WINGER'
  | 'POACHER_FINISHER'
  | 'FALSE_NINE_LINK';

export type AdaptiveSkillId =
  | 'ONE_TOUCH_PASS'
  | 'CLINICAL_FINISHER'
  | 'DOUBLE_TOUCH'
  | 'PINPOINT_CROSS'
  | 'INTERCEPTION'
  | 'KNUCKLE_SHOT'
  | 'PHYSICAL_SHIELD'
  | 'AERIAL_DOMINANCE'
  | 'SWEEPER_KEEPER';

export interface AdaptiveSkill {
  id: AdaptiveSkillId;
  name: string;
  tier: 1 | 2 | 3;
  description: string;
}

export interface PlayerAttributes {
  pace: number;       // 60..99
  shooting: number;   // 50..99
  passing: number;    // 55..99
  dribbling: number;  // 55..99
  defending: number;  // 45..99
  physical: number;   // 55..99
}

export interface PlayerCard {
  uid: string;
  clubId: ClubId;
  jersey: number;
  name: string;
  role: PlayerRole;
  position: SpecificPosition;
  make: PlayerMakeId;
  makeLabel: string;
  skillMatrix: Record<AdaptiveSkillId, number>; // 0..100 matrix affinity per skill
  ovr: number;
  baseOvr: number;
  level: number;
  xp: number;
  xpToNext: number;
  rarity: 'STANDARD' | 'FEATURED' | 'EPIC' | 'LEGENDARY';
  nx: number; // Tactical formation slot -1..1 (own goal -> opp goal)
  nz: number; // Tactical formation slot -1..1 (left touchline -> right touchline)
  attributes: PlayerAttributes;
  skills: AdaptiveSkill[];
}

export interface PlayerMatchTelemetry {
  uid: string;
  name: string;
  jersey: number;
  goals: number;
  assists: number;
  passesCompleted: number;
  shotsOnTarget: number;
  tacklesWon: number;
  interceptions: number;
  saves: number;
  skillBeats: number;
  duelsWon: number;
  headersWon: number;
}

export interface PlayerUpgradeSummary {
  uid: string;
  name: string;
  jersey: number;
  position: SpecificPosition;
  matchRating: number;
  xpEarned: number;
  oldOvr: number;
  newOvr: number;
  oldLevel: number;
  newLevel: number;
  unlockedSkill: AdaptiveSkill | null;
  upgradedStatLabel: string;
}

export type PlayerAnimAction =
  | 'IDLE'
  | 'RUN'
  | 'SPRINT'
  | 'JOCKEY'
  | 'SHIELD'
  | 'CALL_PASS'
  | 'FIRST_TOUCH'
  | 'KICK'
  | 'VOLLEY'
  | 'HEADER'
  | 'TACKLE'
  | 'STUMBLE'
  | 'SKILL'
  | 'GK_DIVE'
  | 'CELEBRATE_SLIDE'
  | 'CELEBRATE_FIST';

export type FormationId = '4-3-3' | '4-2-3-1' | '3-5-2' | '4-4-2' | '5-3-2';

export type Mentality = 'LOW_BLOCK' | 'BALANCED' | 'HIGH_PRESS';

export type DifficultyLevel = 'AMATEUR' | 'PRO' | 'WORLD_CLASS';

export type CameraMode = 'BROADCAST' | 'TELE' | 'END_TO_END' | 'TACTICAL';

export type WeatherPreset = 'SUNLIT_DAY' | 'NIGHT_FLOODLIT' | 'GOLDEN_DUSK';

export type ControlMode = 'PLAYER' | 'AI_VS_AI';

export type MatchPhase =
  | 'PRE_MATCH'
  | 'INTRO'
  | 'KICKOFF'
  | 'LIVE'
  | 'GOAL_CELEBRATION'
  | 'REPLAY'
  | 'OUT_OF_BOUNDS'
  | 'HALFTIME'
  | 'FULLTIME';

export type RestartKind =
  | 'KICKOFF'
  | 'THROW_IN'
  | 'GOAL_KICK'
  | 'CORNER_KICK'
  | 'FREE_KICK'
  | 'OFFSIDE';

export type ContextualKickKind =
  | 'NONE'
  | 'PASS'
  | 'THROUGH'
  | 'CROSS'
  | 'LOB'
  | 'SHOT'
  | 'TACKLE';

export interface ClubInfo {
  id: ClubId;
  tier: TeamTier;
  confederation: string;
  worldRank: number;
  flagColors: [string, string, string];
  name: string;
  shortName: string;
  primaryHex: string;
  secondaryHex: string;
  shortsHex: string;
  gkHex: string;
  defaultFormation: FormationId;
  defaultMentality: Mentality;
  styleTag: string;
  stadiumName: string;
  roster: Array<{ jersey: number; name: string; position: SpecificPosition }>;
}

export interface StoryChapter {
  id: number;
  title: string;
  subtitle: string;
  homeClub: ClubId;
  awayClub: ClubId;
  difficulty: DifficultyLevel;
  weather: WeatherPreset;
  startMinute: number;
  initialScore: [number, number];
  objectiveLabel: string;
  narrativeHook: string;
  rewardLabel: string;
}

export interface MultiplayerRoomState {
  roomCode: string | null;
  role: 'HOST' | 'GUEST' | null;
  connected: boolean;
  peerConnected: boolean;
  myClub: ClubId;
  peerClub: ClubId;
  myReady: boolean;
  peerReady: boolean;
  latencyMs: number;
  statusMessage: string;
  error: string | null;
}

export interface PreMatchNarration {
  headline: string;
  leadCommentary: string;
  tacticalKey: string;
  starWatch: string;
  speechScript: string;
  audioBase64: string | null;
  loading: boolean;
  error: string | null;
}

export interface CupMatchup {
  id: 'SF1' | 'SF2' | 'FINAL';
  label: string;
  homeClub: ClubId;
  awayClub: ClubId;
  homeScore: number | null;
  awayScore: number | null;
  winner: ClubId | null;
}

export interface CupBracketState {
  userClub: ClubId;
  stage: 'SF1' | 'SF2' | 'FINAL' | 'CHAMPION';
  matches: [CupMatchup, CupMatchup, CupMatchup];
  champion: ClubId | null;
}

export interface SoccerPlayerState {
  id: number;
  uid: string;
  teamIndex: number;
  clubId: ClubId;
  role: PlayerRole;
  position: SpecificPosition;
  make: PlayerMakeId;
  skillMatrix: Record<AdaptiveSkillId, number>;
  jersey: number;
  name: string;
  slotIndex: number;
  ovr: number;
  attributes: PlayerAttributes;
  skills: AdaptiveSkillId[];
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  aimYawDelta: number;
  aimFlowStrength: number;
  stamina: number;
  isSprinting: boolean;
  isJockeying: boolean;
  isShielding: boolean;
  callingForPass: boolean;
  animAction: PlayerAnimAction;
  animPhase: number;
  actionTimer: number;
  kickTimer: number;
  kickWindup: number;
  skillTimer: number;
  skillCooldown: number;
  tackleTimer: number;
  tackleCooldown: number;
  stunTimer: number;
  diveDir: number;
  diveTimer: number;
  aiIntent: string;
  targetX: number;
  targetZ: number;
}

export interface ReplayPlayerFrame {
  id: number;
  x: number;
  y: number;
  z: number;
  facing: number;
  animPhase: number;
  animAction: PlayerAnimAction;
  kickTimer: number;
  tackleTimer: number;
  skillTimer: number;
  diveDir: number;
  diveTimer: number;
}

export interface ReplayFrame {
  ballX: number;
  ballY: number;
  ballZ: number;
  ballVx: number;
  ballVz: number;
  players: ReplayPlayerFrame[];
}

export interface RadarPlayerDot {
  id: number;
  teamIndex: number;
  clubId: ClubId;
  role: PlayerRole;
  jersey: number;
  x: number;
  z: number;
  isControlled: boolean;
  hasBall: boolean;
}

export interface MatchStats {
  possessionTicks: [number, number, number, number];
  shots: [number, number, number, number];
  shotsOnTarget: [number, number, number, number];
  passes: [number, number, number, number];
  tackles: [number, number, number, number];
  fouls: [number, number, number, number];
  yellowCards: [number, number, number, number];
  corners: [number, number, number, number];
  skillsUser: number;
  xg: [number, number, number, number];
}

export interface BroadcastAnnouncement {
  id: number;
  kind: 'INTRO' | 'BREAK' | 'GOAL' | 'SAVE' | 'HIGHLIGHT' | 'REPLAY' | 'CARD';
  title: string;
  subtitle: string;
  clubId: ClubId | null;
  expiresAt: number;
}

export interface OverheadMarker {
  xPct: number;
  yPct: number;
  visible: boolean;
  name: string;
  jersey: number;
  hasBall: boolean;
  callingForPass: boolean;
}

export interface GameSnapshot {
  campaignMode: CampaignMode;
  storyChapterId: number;
  skirmishWins: number;
  format: GameFormat;
  phase: MatchPhase;
  half: 1 | 2;
  clockSeconds: number;
  halfDurationSeconds: number;
  tvClockDisplay: string;
  stoppageMinutes: number;
  activeClubs: ClubId[];
  scores: [number, number, number, number];
  cupBracket: CupBracketState;
  controlMode: ControlMode;
  localTeamIndex: 0 | 1;
  paused: boolean;
  muted: boolean;
  voiceEnabled: boolean;
  difficulty: DifficultyLevel;
  cameraMode: CameraMode;
  weather: WeatherPreset;
  formationHome: FormationId;
  formationAway: FormationId;
  mentalityHome: Mentality;
  mentalityAway: Mentality;
  controlledPlayerId: number;
  controlledPlayerName: string;
  controlledPlayerJersey: number;
  controlledPlayerRole: PlayerRole;
  controlledPlayerMakeLabel: string;
  controlledPlayerOvr: number;
  controlledPlayerStamina: number;
  controlledSkillCooldown: number;
  controlledActionLabel: PlayerAnimAction;
  overheadMarker: OverheadMarker;
  ballOwnerId: number | null;
  ballOwnerTeamIndex: number | null;
  lastTouchTeamIndex: number | null;
  leftStickMag: number;
  rightPullMag: number;
  rightStickDirX: number;
  rightStickDirY: number;
  contextualAction: ContextualKickKind;
  momentumHome: number;
  hyperStrikeReady: boolean;
  hyperStrikeActive: boolean;
  replayProgress: number;
  replayAvailable: boolean;
  restartKind: RestartKind | null;
  restartTeamIndex: number | null;
  ballX: number;
  ballY: number;
  ballZ: number;
  ballSpeedKmh: number;
  announcement: BroadcastAnnouncement | null;
  commentaryFeed: string[];
  stats: MatchStats;
  radarPlayers: RadarPlayerDot[];
  userKitSlot: KitSlot;
  awayKitSlot: KitSlot;
  upgradeReport: PlayerUpgradeSummary[];
}
