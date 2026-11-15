import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BALL_RADIUS,
  DIFFICULTY_TUNING,
  DRIBBLE_SPEED_FACTOR,
  FORMATIONS,
  GK_SPEED,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  GRAVITY,
  JOG_SPEED,
  PITCH_HALF_X,
  PITCH_HALF_Z,
  PLAYER_RADIUS,
  POST_RADIUS,
  QUAD_GOALS,
  SPRINT_SPEED,
} from './constants';
import { ALL_CLUB_IDS, CLUBS, createCupBracket } from './clubs';
import { getMatrixSkillBoost, MAKE_CATALOG } from './makeSkillsMatrix';
import { NetInputMessage, NetMatchStateMessage } from './multiplayerClient';
import { AIMBrainBus } from './aimBrain';
import {
  AiTacticalContext,
  assignDefensiveRoles,
  computeFormationAnchor,
  decideAiBallCarrierAction,
  getAttackDirection,
  getOwnGoalForTeam,
  getTargetGoalsForTeam,
} from './aiTactics';
import { SoccerSoundEngine } from './soundEngine';
import {
  applyFormationToSquad,
  applyPostMatchEvolution,
  loadAllSquads,
  saveAllSquads,
} from './squadProgression';
import { loadAllUniforms, saveAllUniforms } from './uniformDesigner';
import { CrowdAiController } from './crowdAi';
import { stepSyntheticMovement } from './spriteBodyGenerator';
import {
  buildRefereeRig,
  buildSoccerPlayerRig,
  buildStadium,
  createBallMesh,
  createContactShadowTexture,
  createSharedRigGeometries,
  PlayerRig,
  SharedRigGeometries,
  StadiumResources,
  updateSmartGoalNet,
} from './stadiumBuilder';
import {
  BroadcastAnnouncement,
  CameraMode,
  CampaignMode,
  ClubId,
  ContextualKickKind,
  ControlMode,
  CupBracketState,
  DifficultyLevel,
  FormationId,
  GameFormat,
  GameSnapshot,
  KitSlot,
  MatchPhase,
  MatchStats,
  Mentality,
  OverheadMarker,
  PlayerAnimAction,
  PlayerCard,
  PlayerMatchTelemetry,
  PlayerUpgradeSummary,
  ReplayFrame,
  RestartKind,
  SoccerPlayerState,
  StoryChapter,
  UniformDesign,
  WeatherPreset,
} from '../types';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _rollAxis = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

interface ContextualDecision {
  kind: ContextualKickKind;
  targetX: number;
  targetZ: number;
  speed: number;
  loft: number;
  curl: number;
  spinX: number;
  targetTeammateId: number | null;
}

const TRAJECTORY_POINTS = 34;
const PARTICLE_COUNT = 140;
const MAX_REPLAY_FRAMES = 260;

export class SoccerEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: GameSnapshot) => void;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private viewportAspect = 1.77;
  private isSoftwareGl = false;

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  private stadium!: StadiumResources;
  private rigGeos!: SharedRigGeometries;
  private playerRigs: Map<number, { rig: PlayerRig; dispose: () => void }> = new Map();
  private refereeRig!: { rig: PlayerRig; dispose: () => void };
  private linesmanNorthRig!: { rig: PlayerRig; dispose: () => void };
  private linesmanSouthRig!: { rig: PlayerRig; dispose: () => void };

  private refereeState = {
    x: -6,
    z: -10,
    vx: 0,
    vz: 0,
    facing: 0,
    animPhase: 0,
    flagUpTimer: 0,
  };
  private linesmanNorthState = {
    x: 0,
    z: -(PITCH_HALF_Z + 1.35),
    vx: 0,
    vz: 0,
    facing: 0,
    animPhase: 0,
    flagUpTimer: 0,
  };
  private linesmanSouthState = {
    x: 0,
    z: PITCH_HALF_Z + 1.35,
    vx: 0,
    vz: 0,
    facing: Math.PI,
    animPhase: 0,
    flagUpTimer: 0,
  };

  private ballMesh!: THREE.Mesh;
  private ballShadow!: THREE.Mesh;
  private ballDispose!: () => void;

  private selectionRing!: THREE.Mesh;
  private nextSwitchRing!: THREE.Mesh;
  private tiltArrowMesh!: THREE.Mesh;
  private rightFlowArrowMesh!: THREE.Mesh;
  private passTargetRing!: THREE.Mesh;
  private trajectoryLine!: THREE.Line;
  private trajectoryPositions!: Float32Array;
  private playerShadowTex!: THREE.CanvasTexture;

  private particlePoints!: THREE.Points;
  private particlePos!: Float32Array;
  private particleCol!: Float32Array;
  private particleVel!: Float32Array;
  private particleLife!: Float32Array;
  private particleCursor = 0;

  private sound = new SoccerSoundEngine();
  private brain = new AIMBrainBus();
  private crowdAi = new CrowdAiController();

  // Progression & Kit Customization State
  private squads: Record<ClubId, PlayerCard[]> = loadAllSquads(CLUBS);
  private uniforms: Record<ClubId, Record<KitSlot, UniformDesign>> = loadAllUniforms(CLUBS);
  private userKitSlot: KitSlot = 'HOME';
  private awayKitSlot: KitSlot = 'AWAY';
  private telemetryByUid: Record<string, PlayerMatchTelemetry> = {};
  private upgradeReport: PlayerUpgradeSummary[] = [];

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private snapshotAccum = 0;
  private aiDecisionTimer = 0;
  private slowMoTimer = 0;

  // Format, Campaign, Clubs & Multiplayer State
  private campaignMode: CampaignMode = 'SKIRMISH';
  private storyChapterId = 1;
  private skirmishWins = Number(
    (typeof window !== 'undefined' && window.localStorage.getItem('aim_kick_skirmish_wins')) || '0'
  );
  private format: GameFormat = 'CUP_2V2';
  private userClub: ClubId = 'AZURE';
  private selectedAwayClub: ClubId = 'BRAZIL';
  private localTeamIndex: 0 | 1 = 0;
  private guestControlledPlayerId = 21;
  private netGuestClient = false;
  private netStateAccum = 0;
  private onNetStateOut?: (state: Omit<NetMatchStateMessage, 'type'>) => void;
  private remoteGuestInput = {
    leftX: 0,
    leftY: 0,
    pullX: 0,
    pullY: 0,
    dirX: 0,
    dirY: 0,
  };
  private cupBracket: CupBracketState = createCupBracket('AZURE');
  private activeClubs: ClubId[] = ['AZURE', 'BRAZIL'];
  private scores: [number, number, number, number] = [0, 0, 0, 0];

  // Match State
  private phase: MatchPhase = 'PRE_MATCH';
  private phaseTimer = 0;
  private introDuration = 3.2;
  private half: 1 | 2 = 1;
  private sideFlip: 1 | -1 = 1;
  private clockSeconds = 0;
  private halfDurationSeconds = 300; // Default 5m (Options: 180, 300, 600, 2700 = 45m Real-Time)
  private stoppageMinutes = 0;
  private stoppageEndSeconds = 0;
  private controlMode: ControlMode = 'PLAYER';
  private paused = false;
  private difficulty: DifficultyLevel = 'PRO';
  private cameraMode: CameraMode = 'BROADCAST';
  private weather: WeatherPreset = 'SUNLIT_DAY';
  private formationHome: FormationId = '4-3-3';
  private formationAway: FormationId = '4-2-3-1';
  private mentalityHome: Mentality = 'BALANCED';
  private mentalityAway: Mentality = 'BALANCED';

  // Ball State
  private ballX = 0;
  private ballY = BALL_RADIUS;
  private ballZ = 0;
  private ballVx = 0;
  private ballVy = 0;
  private ballVz = 0;
  private ballSpinX = 0; // +Topspin dip / -Backspin float
  private ballSpinY = 0; // +Sidespin curl left/right
  private ballSpinZ = 0; // Spiral roll
  private spinTrailAccum = 0;
  private ballOwnerId: number | null = null;
  private ballOwnerTeamIndex: number | null = null;
  private lastTouchTeamIndex: number | null = null;
  private lastTouchPlayerUid: string | null = null;
  private prevTouchPlayerUid: string | null = null;
  private prevTouchTeamIndex: number | null = null;
  private lastPasserId: number | null = null;
  private pickupCooldown = 0;
  private gkHoldTimer = 0;
  private shotInFlightTeamIndex: number | null = null;
  private hyperShotActive = false;

  // Replay Buffer (60fps smooth HD slow-mo)
  private replayBuffer: ReplayFrame[] = [];
  private replayRecordAccum = 0;
  private replayCursor = 0;
  private replayReturnAction: 'NEXT_KICKOFF' | 'RESUME_LIVE' = 'NEXT_KICKOFF';
  private replaySavedLiveState: {
    phase: MatchPhase;
    ballX: number;
    ballY: number;
    ballZ: number;
    ballVx: number;
    ballVy: number;
    ballVz: number;
  } | null = null;

  // Players & Dual-Stick Control
  private players: SoccerPlayerState[] = [];
  private controlledPlayerId = 10;
  private aimedTeammateId: number | null = null;
  private keys = new Set<string>();

  private leftStickX = 0;
  private leftStickY = 0;
  private leftStickMag = 0;
  private rightPullX = 0;
  private rightPullY = 0;
  private rightPullMag = 0;
  private rightStickDirX = 0;
  private rightStickDirY = 0;
  private contextualAction: ContextualKickKind = 'NONE';

  private isChargingShot = false;
  private shotCharge = 0;
  private isChargingPass = false;
  private passCharge = 0;
  private callForPassActive = false;
  private momentumHome = 25;

  // Real Match Flow Systems: Offside Trap, Play-On Advantage, & First-Touch Buffer
  private offsideCandidateIds = new Set<number>();
  private advantageState: {
    fouledTeam: number;
    foulX: number;
    foulZ: number;
    timer: number;
    foulerName: string;
  } | null = null;
  private bufferedFlick: {
    sx: number;
    sy: number;
    snapPower: number;
    isPullRelease: boolean;
    expiresAt: number;
  } | null = null;

  // Restart State
  private restartKind: RestartKind | null = 'KICKOFF';
  private restartTeamIndex: number | null = 0;
  private restartX = 0;
  private restartZ = 0;

  // Camera & Announcements
  private camPos = new THREE.Vector3(0, 25.5, 38.5);
  private camTarget = new THREE.Vector3(0, 0, 0);
  private currentFov = 45;
  private crowdCheerTimer = 0;
  private announcement: BroadcastAnnouncement | null = null;
  private nextAnnouncementId = 1;

  private stats: MatchStats = {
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
  };

  constructor(container: HTMLElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.initScene();
    this.syncActiveClubsFromBracket();
    this.rebuildPlayersForMatch();
    this.resetPositionsForKickoff(0);
    this.applyWeather(this.weather);
    this.attachEvents();
  }

  private detectSoftwareWebGL(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initScene() {
    this.isSoftwareGl = this.detectSoftwareWebGL();
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.viewportAspect = width / height;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, this.viewportAspect, 0.5, 520);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1b4d28, 0.92);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfffbeb, 2.65);
    this.keyLight.position.set(28, 46, 22);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 140;
    this.keyLight.shadow.camera.left = -62;
    this.keyLight.shadow.camera.right = 62;
    this.keyLight.shadow.camera.top = 42;
    this.keyLight.shadow.camera.bottom = -42;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.6);
    this.rimLight.position.set(-28, 22, -28);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.stadium = buildStadium(this.scene, maxAniso, this.isSoftwareGl);
    this.rigGeos = createSharedRigGeometries();

    const ball = createBallMesh(maxAniso, this.isSoftwareGl);
    this.ballMesh = ball.mesh;
    this.ballShadow = ball.shadow;
    this.ballDispose = ball.dispose;
    this.scene.add(this.ballMesh, this.ballShadow);

    this.playerShadowTex = createContactShadowTexture();
    this.refereeRig = buildRefereeRig(this.rigGeos, this.playerShadowTex, this.isSoftwareGl, false);
    this.linesmanNorthRig = buildRefereeRig(this.rigGeos, this.playerShadowTex, this.isSoftwareGl, true);
    this.linesmanSouthRig = buildRefereeRig(this.rigGeos, this.playerShadowTex, this.isSoftwareGl, true);
    this.scene.add(
      this.refereeRig.rig.root,
      this.linesmanNorthRig.rig.root,
      this.linesmanSouthRig.rig.root
    );

    const ringGeo = new THREE.RingGeometry(0.64, 0.84, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.025;
    this.scene.add(this.selectionRing);

    const nextGeo = new THREE.RingGeometry(0.42, 0.54, 20);
    const nextMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.nextSwitchRing = new THREE.Mesh(nextGeo, nextMat);
    this.nextSwitchRing.rotation.x = -Math.PI / 2;
    this.nextSwitchRing.position.y = 0.022;
    this.nextSwitchRing.visible = false;
    this.scene.add(this.nextSwitchRing);

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 1.44);
    arrowShape.lineTo(-0.28, 0.98);
    arrowShape.lineTo(0.28, 0.98);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.tiltArrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
    this.tiltArrowMesh.rotation.x = -Math.PI / 2;
    this.tiltArrowMesh.position.y = 0.028;
    this.tiltArrowMesh.visible = false;
    this.scene.add(this.tiltArrowMesh);

    const flowShape = new THREE.Shape();
    flowShape.moveTo(0, 1.72);
    flowShape.lineTo(-0.32, 1.18);
    flowShape.lineTo(-0.11, 1.18);
    flowShape.lineTo(-0.11, 0.56);
    flowShape.lineTo(0.11, 0.56);
    flowShape.lineTo(0.11, 1.18);
    flowShape.lineTo(0.32, 1.18);
    flowShape.closePath();
    const flowGeo = new THREE.ShapeGeometry(flowShape);
    const flowMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.rightFlowArrowMesh = new THREE.Mesh(flowGeo, flowMat);
    this.rightFlowArrowMesh.rotation.x = -Math.PI / 2;
    this.rightFlowArrowMesh.position.y = 0.032;
    this.rightFlowArrowMesh.visible = false;
    this.scene.add(this.rightFlowArrowMesh);

    const targetGeo = new THREE.RingGeometry(0.55, 0.74, 26);
    const targetMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.passTargetRing = new THREE.Mesh(targetGeo, targetMat);
    this.passTargetRing.rotation.x = -Math.PI / 2;
    this.passTargetRing.position.y = 0.026;
    this.passTargetRing.visible = false;
    this.scene.add(this.passTargetRing);

    this.trajectoryPositions = new Float32Array(TRAJECTORY_POINTS * 3);
    const trajGeo = new THREE.BufferGeometry();
    trajGeo.setAttribute('position', new THREE.BufferAttribute(this.trajectoryPositions, 3));
    const trajMat = new THREE.LineBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92,
    });
    this.trajectoryLine = new THREE.Line(trajGeo, trajMat);
    this.trajectoryLine.frustumCulled = false;
    this.trajectoryLine.visible = false;
    this.scene.add(this.trajectoryLine);

    this.particlePos = new Float32Array(PARTICLE_COUNT * 3);
    this.particleCol = new Float32Array(PARTICLE_COUNT * 3);
    this.particleVel = new Float32Array(PARTICLE_COUNT * 3);
    this.particleLife = new Float32Array(PARTICLE_COUNT);
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(this.particleCol, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.25,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.particlePoints = new THREE.Points(pGeo, pMat);
    this.particlePoints.frustumCulled = false;
    this.scene.add(this.particlePoints);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private getKitDesignForTeam(clubId: ClubId, teamIndex: number): UniformDesign {
    if (this.format === 'CUP_2V2') {
      const slot = teamIndex === 0 ? this.userKitSlot : this.awayKitSlot;
      return this.uniforms[clubId]?.[slot] ?? this.uniforms[clubId].HOME;
    }
    return this.uniforms[clubId]?.HOME ?? this.uniforms.AZURE.HOME;
  }

  private syncActiveClubsFromBracket() {
    if (this.format === 'QUAD_4WAY') {
      const others = ALL_CLUB_IDS.filter((c) => c !== this.userClub);
      this.activeClubs = [this.userClub, others[0], others[1], others[2]];
      this.stadium.goalNorth.group.visible = true;
      this.stadium.goalSouth.group.visible = true;
    } else if (
      this.campaignMode === 'SKIRMISH' ||
      this.campaignMode === 'STORYLINE' ||
      this.campaignMode === 'MULTIPLAYER'
    ) {
      const away =
        this.selectedAwayClub !== this.userClub
          ? this.selectedAwayClub
          : ALL_CLUB_IDS.find((c) => c !== this.userClub) || 'BRAZIL';
      this.activeClubs = [this.userClub, away];
      this.formationHome = CLUBS[this.userClub].defaultFormation;
      this.formationAway = CLUBS[away].defaultFormation;
      this.mentalityHome = CLUBS[this.userClub].defaultMentality;
      this.mentalityAway = CLUBS[away].defaultMentality;
      this.stadium.goalNorth.group.visible = false;
      this.stadium.goalSouth.group.visible = false;
    } else {
      const activeMatch =
        this.cupBracket.stage === 'FINAL' || this.cupBracket.stage === 'CHAMPION'
          ? this.cupBracket.matches[2]
          : this.cupBracket.matches[0];
      this.activeClubs = [activeMatch.homeClub, activeMatch.awayClub];
      this.formationHome = CLUBS[activeMatch.homeClub].defaultFormation;
      this.formationAway = CLUBS[activeMatch.awayClub].defaultFormation;
      this.mentalityHome = CLUBS[activeMatch.homeClub].defaultMentality;
      this.mentalityAway = CLUBS[activeMatch.awayClub].defaultMentality;
      this.stadium.goalNorth.group.visible = false;
      this.stadium.goalSouth.group.visible = false;
    }
  }

  private initTelemetryMap() {
    this.telemetryByUid = {};
    for (const p of this.players) {
      this.telemetryByUid[p.uid] = {
        uid: p.uid,
        name: p.name,
        jersey: p.jersey,
        goals: 0,
        assists: 0,
        passesCompleted: 0,
        shotsOnTarget: 0,
        tacklesWon: 0,
        interceptions: 0,
        saves: 0,
        skillBeats: 0,
        duelsWon: 0,
        headersWon: 0,
      };
    }
  }

  private rebuildPlayersForMatch() {
    this.playerRigs.forEach((entry) => {
      this.scene.remove(entry.rig.root);
      entry.dispose();
    });
    this.playerRigs.clear();
    this.players = [];

    let nextId = 1;
    if (this.format === 'QUAD_4WAY') {
      // 4 Teams x 5 Players each (GK, CB, DMF, LWF, CF) = 20 players simultaneously
      const quadIndices = [0, 2, 5, 8, 9];
      this.activeClubs.forEach((clubId, teamIndex) => {
        const club = CLUBS[clubId];
        const cards = this.squads[clubId];
        const design = this.getKitDesignForTeam(clubId, teamIndex);
        quadIndices.forEach((rosterIdx, slotIndex) => {
          const card = cards[rosterIdx] || cards[0];
          const id = nextId++;
          const player: SoccerPlayerState = {
            id,
            uid: card.uid,
            teamIndex,
            clubId,
            role: card.role,
            position: card.position,
            make: card.make,
            skillMatrix: { ...card.skillMatrix },
            jersey: card.jersey,
            name: card.name,
            slotIndex,
            ovr: card.ovr,
            attributes: { ...card.attributes },
            skills: card.skills.map((s) => s.id),
            x: 0,
            y: 0,
            z: 0,
            vx: 0,
            vz: 0,
            facing: 0,
            aimYawDelta: 0,
            aimFlowStrength: 0,
            stamina: 1,
            isSprinting: false,
            isJockeying: false,
            isShielding: false,
            callingForPass: false,
            animAction: 'IDLE',
            animPhase: Math.random() * Math.PI * 2,
            actionTimer: 0,
            kickTimer: 0,
            kickWindup: 0,
            skillTimer: 0,
            skillCooldown: 0,
            tackleTimer: 0,
            tackleCooldown: 0,
            stunTimer: 0,
            diveDir: 0,
            diveTimer: 0,
            aiIntent: 'HOLD',
            targetX: 0,
            targetZ: 0,
          };
          this.players.push(player);
          const built = buildSoccerPlayerRig(
            this.rigGeos,
            club,
            design,
            card.role === 'GK',
            card.jersey,
            this.playerShadowTex,
            this.isSoftwareGl,
            card.name,
            card.role,
            card.attributes
          );
          this.playerRigs.set(id, built);
          this.scene.add(built.rig.root);
        });
      });
      this.controlledPlayerId = 5; // Team 0 CF
      this.guestControlledPlayerId = 10; // Team 1 CF
    } else {
      // Full 11v11 Match (22 players + 3 officials = 25 active 3D rigs)
      this.activeClubs.forEach((clubId, teamIndex) => {
        const club = CLUBS[clubId];
        const cards = this.squads[clubId];
        const design = this.getKitDesignForTeam(clubId, teamIndex);
        cards.forEach((card, idx) => {
          const id = nextId++;
          const player: SoccerPlayerState = {
            id,
            uid: card.uid,
            teamIndex,
            clubId,
            role: card.role,
            position: card.position,
            make: card.make,
            skillMatrix: { ...card.skillMatrix },
            jersey: card.jersey,
            name: card.name,
            slotIndex: idx,
            ovr: card.ovr,
            attributes: { ...card.attributes },
            skills: card.skills.map((s) => s.id),
            x: 0,
            y: 0,
            z: 0,
            vx: 0,
            vz: 0,
            facing: teamIndex === 0 ? Math.PI / 2 : -Math.PI / 2,
            aimYawDelta: 0,
            aimFlowStrength: 0,
            stamina: 1,
            isSprinting: false,
            isJockeying: false,
            isShielding: false,
            callingForPass: false,
            animAction: 'IDLE',
            animPhase: Math.random() * Math.PI * 2,
            actionTimer: 0,
            kickTimer: 0,
            kickWindup: 0,
            skillTimer: 0,
            skillCooldown: 0,
            tackleTimer: 0,
            tackleCooldown: 0,
            stunTimer: 0,
            diveDir: 0,
            diveTimer: 0,
            aiIntent: 'HOLD',
            targetX: 0,
            targetZ: 0,
          };
          this.players.push(player);
          const built = buildSoccerPlayerRig(
            this.rigGeos,
            club,
            design,
            card.role === 'GK',
            card.jersey,
            this.playerShadowTex,
            this.isSoftwareGl,
            card.name,
            card.role,
            card.attributes
          );
          this.playerRigs.set(id, built);
          this.scene.add(built.rig.root);
        });
      });
      const striker = this.players.find((p) => p.teamIndex === 0 && p.role === 'FWD');
      this.controlledPlayerId = striker ? striker.id : 10;
      const awayStriker = this.players.find((p) => p.teamIndex === 1 && p.role === 'FWD');
      this.guestControlledPlayerId = awayStriker ? awayStriker.id : 21;
    }

    this.initTelemetryMap();
  }

  private attachEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (!this.container || this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.viewportAspect = width / height;
    this.camera.aspect = this.viewportAspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    this.sound.resume();
    if (e.repeat) return;
    this.keys.add(e.code);

    if (e.code === 'Space' && this.phase === 'PRE_MATCH') {
      e.preventDefault();
      this.startMatch();
      return;
    }
    if (e.code === 'Space' && this.phase === 'INTRO') {
      e.preventDefault();
      this.skipIntro();
      return;
    }
    if (e.code === 'Space' && this.phase === 'REPLAY') {
      e.preventDefault();
      this.skipReplay();
      return;
    }
    if (e.code === 'Space' && this.phase === 'HALFTIME') {
      e.preventDefault();
      this.startSecondHalf();
      return;
    }

    if (this.controlMode === 'AI_VS_AI' || this.paused) return;

    if (e.code === 'KeyQ') {
      e.preventDefault();
      this.switchPlayer();
    } else if (e.code === 'KeyC' || e.code === 'KeyL') {
      e.preventDefault();
      this.triggerSkillMove();
    } else if (e.code === 'Space' || e.code === 'KeyJ') {
      e.preventDefault();
      const ctrl = this.players.find((p) => p.id === this.controlledPlayerId);
      if (this.ballOwnerId === this.controlledPlayerId && ctrl) {
        this.isChargingPass = true;
        this.passCharge = 0.25;
      } else {
        this.switchPlayer();
      }
    } else if (e.code === 'KeyK' || e.code === 'KeyF') {
      e.preventDefault();
      if (this.ballOwnerId === this.controlledPlayerId) {
        this.isChargingShot = true;
        this.shotCharge = 0.15;
      } else {
        this.triggerTackle();
      }
    } else if (e.code === 'KeyE' || e.code === 'KeyU') {
      e.preventDefault();
      if (this.ballOwnerId === this.controlledPlayerId) {
        this.executePlayerPass(true, 0.72);
      } else {
        this.callForPassActive = true;
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);

    if (e.code === 'Space' || e.code === 'KeyJ') {
      if (this.isChargingPass) {
        this.isChargingPass = false;
        this.executePlayerPass(false, this.passCharge);
        this.passCharge = 0;
      }
    } else if (e.code === 'KeyK' || e.code === 'KeyF') {
      if (this.isChargingShot) {
        this.isChargingShot = false;
        this.executePlayerShot(this.shotCharge);
        this.shotCharge = 0;
      }
    } else if (e.code === 'KeyE' || e.code === 'KeyU') {
      this.callForPassActive = false;
    }
  };

  // --- UNIFORM DESIGNER & GAME PLAN PUBLIC API ---

  public getSquads(): Record<ClubId, PlayerCard[]> {
    return this.squads;
  }

  public getUniforms(): Record<ClubId, Record<KitSlot, UniformDesign>> {
    return this.uniforms;
  }

  public setUniformDesign(clubId: ClubId, slot: KitSlot, design: UniformDesign) {
    this.uniforms = {
      ...this.uniforms,
      [clubId]: {
        ...this.uniforms[clubId],
        [slot]: { ...design },
      },
    };
    saveAllUniforms(this.uniforms);
    this.rebuildPlayersForMatch();
    if (this.phase === 'PRE_MATCH') {
      this.resetPositionsForKickoff(0);
    }
    this.emitSnapshot();
  }

  public setKitSlots(userSlot: KitSlot, awaySlot: KitSlot) {
    this.userKitSlot = userSlot;
    this.awayKitSlot = awaySlot;
    this.rebuildPlayersForMatch();
    if (this.phase === 'PRE_MATCH') {
      this.resetPositionsForKickoff(0);
    }
    this.emitSnapshot();
  }

  public updateClubSquad(clubId: ClubId, cards: PlayerCard[]) {
    this.squads = {
      ...this.squads,
      [clubId]: cards,
    };
    saveAllSquads(this.squads);
    this.rebuildPlayersForMatch();
    if (this.phase === 'PRE_MATCH') {
      this.resetPositionsForKickoff(0);
    }
    this.emitSnapshot();
  }

  // --- DUAL-THUMBSTICK PUBLIC API ---

  public setLeftStick(x: number, y: number) {
    this.leftStickX = Math.max(-1, Math.min(1, x));
    this.leftStickY = Math.max(-1, Math.min(1, y));
    this.leftStickMag = Math.min(1, Math.hypot(this.leftStickX, this.leftStickY));
  }

  public setRightStickPull(pullX: number, pullY: number, dirX?: number, dirY?: number) {
    this.rightPullX = Math.max(-1, Math.min(1, pullX));
    this.rightPullY = Math.max(-1, Math.min(1, pullY));
    this.rightPullMag = Math.min(1, Math.hypot(this.rightPullX, this.rightPullY));

    if (typeof dirX === 'number' && typeof dirY === 'number' && Math.hypot(dirX, dirY) > 0.05) {
      const dMag = Math.hypot(dirX, dirY);
      this.rightStickDirX = dirX / dMag;
      this.rightStickDirY = dirY / dMag;
    } else if (this.rightPullMag > 0.08) {
      this.rightStickDirX = -this.rightPullX / this.rightPullMag;
      this.rightStickDirY = -this.rightPullY / this.rightPullMag;
    }
  }

  public releaseRightStickFlick(
    flickVx: number,
    flickVy: number,
    lastPullX: number,
    lastPullY: number,
    maintainedDirX?: number,
    maintainedDirY?: number
  ) {
    this.sound.resume();
    this.rightPullX = 0;
    this.rightPullY = 0;
    this.rightPullMag = 0;

    if (
      typeof maintainedDirX === 'number' &&
      typeof maintainedDirY === 'number' &&
      Math.hypot(maintainedDirX, maintainedDirY) > 0.05
    ) {
      const m = Math.hypot(maintainedDirX, maintainedDirY);
      this.rightStickDirX = maintainedDirX / m;
      this.rightStickDirY = maintainedDirY / m;
    }

    if (this.netGuestClient) return;

    if (this.phase === 'PRE_MATCH') {
      this.startMatch();
      return;
    }
    if (this.phase === 'INTRO') {
      this.skipIntro();
      return;
    }
    if (this.phase === 'REPLAY') {
      this.skipReplay();
      return;
    }
    if (this.phase === 'HALFTIME') {
      this.startSecondHalf();
      return;
    }
    if (this.controlMode === 'AI_VS_AI' || this.paused) return;

    const flickSpeed = Math.hypot(flickVx, flickVy);
    const pullMag = Math.min(1, Math.hypot(lastPullX, lastPullY));

    if (flickSpeed < 220 && pullMag < 0.14) {
      if (this.ballOwnerId === this.controlledPlayerId) {
        this.executePlayerPass(false, 0.38 + this.leftStickMag * 0.45);
      } else {
        this.switchPlayer();
      }
      return;
    }

    let sx: number;
    let sy: number;
    let snapPower: number;
    const isPullRelease = flickSpeed < 220;

    if (!isPullRelease) {
      sx = flickVx / flickSpeed;
      sy = flickVy / flickSpeed;
      snapPower = Math.max(pullMag, Math.min(1, flickSpeed / 920));
    } else if (
      typeof maintainedDirX === 'number' &&
      typeof maintainedDirY === 'number' &&
      Math.hypot(maintainedDirX, maintainedDirY) > 0.1
    ) {
      const dm = Math.hypot(maintainedDirX, maintainedDirY);
      sx = maintainedDirX / dm;
      sy = maintainedDirY / dm;
      snapPower = pullMag;
    } else {
      const m = Math.max(0.01, pullMag);
      sx = -lastPullX / m;
      sy = -lastPullY / m;
      snapPower = pullMag;
    }

    // Update maintained directional vector from final executed snap vector
    this.rightStickDirX = sx;
    this.rightStickDirY = sy;

    const ctrl = this.players.find((p) => p.id === this.controlledPlayerId);
    if (!ctrl) return;

    if (this.ballOwnerId !== this.controlledPlayerId) {
      const distToBall = Math.hypot(this.ballX - ctrl.x, this.ballZ - ctrl.z);
      if (this.ballOwnerId === null && distToBall < 4.2 && this.phase === 'LIVE') {
        this.bufferedFlick = {
          sx,
          sy,
          snapPower,
          isPullRelease,
          expiresAt: performance.now() + 420,
        };
        return;
      }
      const worldAim = this.screenVecToWorld(sx, sy);
      ctrl.facing = Math.atan2(worldAim.wx, worldAim.wz);
      this.performTackleLunge(ctrl, true);
      return;
    }

    this.executeRightStickDecision(ctrl, sx, sy, snapPower, isPullRelease);
  }

  private executeRightStickDecision(
    ctrl: SoccerPlayerState,
    sx: number,
    sy: number,
    snapPower: number,
    isPullRelease: boolean
  ) {
    const decision = this.classifyContextualKick(ctrl, sx, sy, snapPower, isPullRelease);
    if (decision.kind === 'SHOT') {
      const isHyper = this.momentumHome >= 100 || snapPower >= 0.90;
      if (this.momentumHome >= 100) {
        this.momentumHome = 0;
      }
      this.hyperShotActive = isHyper;
      const boost = isHyper ? 1.18 : 1.0;
      this.kickBallToward(
        ctrl,
        decision.targetX,
        decision.targetZ,
        decision.speed * boost,
        decision.loft,
        decision.curl,
        true,
        isHyper,
        undefined,
        decision.spinX
      );
    } else {
      if (decision.targetTeammateId !== null && this.controlMode === 'PLAYER') {
        const mate = this.players.find((p) => p.id === decision.targetTeammateId);
        if (mate && mate.role !== 'GK') {
          this.controlledPlayerId = mate.id;
        }
      }
      this.kickBallToward(
        ctrl,
        decision.targetX,
        decision.targetZ,
        decision.speed,
        decision.loft,
        decision.curl,
        false,
        false,
        undefined,
        decision.spinX
      );
    }
  }

  public triggerSkillMove() {
    this.sound.resume();
    if (this.controlMode === 'AI_VS_AI' || this.paused || this.phase !== 'LIVE') return;
    const ctrl = this.players.find((p) => p.id === this.controlledPlayerId);
    if (!ctrl || ctrl.skillCooldown > 0 || ctrl.stunTimer > 0) return;

    const hasDoubleTouch = ctrl.skills.includes('DOUBLE_TOUCH');
    ctrl.skillTimer = 0.38;
    ctrl.skillCooldown = hasDoubleTouch ? 1.25 : 1.6;
    ctrl.animAction = 'SKILL';
    ctrl.actionTimer = 0.38;
    this.sound.playSkillFeint();
    this.spawnParticles(ctrl.x, 0.08, ctrl.z, 12, 0x38bdf8, 3.4);

    const side = Math.random() > 0.5 ? 1 : -1;
    const fx = Math.sin(ctrl.facing);
    const fz = Math.cos(ctrl.facing);
    const rx = fz * side;
    const rz = -fx * side;
    const burst = hasDoubleTouch ? 12.6 : 11.2;
    ctrl.vx = (fx * 0.85 + rx * 0.55) * burst;
    ctrl.vz = (fz * 0.85 + rz * 0.55) * burst;

    if (this.ballOwnerId === ctrl.id) {
      this.stats.skillsUser++;
      let beatMarker = false;
      const beatRadius = hasDoubleTouch ? 3.5 : 2.9;
      for (const opp of this.players) {
        if (opp.teamIndex === ctrl.teamIndex || opp.role === 'GK') continue;
        if (Math.hypot(opp.x - ctrl.x, opp.z - ctrl.z) < beatRadius) {
          opp.stunTimer = 0.68;
          opp.animAction = 'STUMBLE';
          opp.actionTimer = 0.68;
          beatMarker = true;
        }
      }
      if (beatMarker) {
        const tel = this.telemetryByUid[ctrl.uid];
        if (tel) tel.skillBeats++;
        this.addMomentum(16);
        this.brain.publish(
          'SKILL_BEAT',
          'ANKLE BREAKER',
          `${ctrl.name} (#${ctrl.jersey}) glides past the defender with a double-touch feint!`,
          ctrl.teamIndex,
          false
        );
      }
    }
  }

  // --- MATCH, 4-TEAM CUP & REPLAY PUBLIC API ---

  public start() {
    this.lastTimestamp = performance.now();
    this.emitSnapshot();
    this.scheduleNextTick();
  }

  public setCampaignMode(mode: CampaignMode) {
    this.campaignMode = mode;
    this.localTeamIndex = 0;
    this.netGuestClient = false;
    this.onNetStateOut = undefined;
    if (mode === 'QUAD_ARENA') {
      this.format = 'QUAD_4WAY';
    } else {
      this.format = 'CUP_2V2';
    }
    this.phase = 'PRE_MATCH';
    this.syncActiveClubsFromBracket();
    this.rebuildPlayersForMatch();
    this.resetPositionsForKickoff(0);
    this.emitSnapshot();
  }

  public setFormat(nextFormat: GameFormat) {
    if (this.format === nextFormat) return;
    this.format = nextFormat;
    this.campaignMode = nextFormat === 'QUAD_4WAY' ? 'QUAD_ARENA' : 'SKIRMISH';
    this.phase = 'PRE_MATCH';
    this.scores = [0, 0, 0, 0];
    this.replayBuffer = [];
    if (nextFormat === 'CUP_2V2') {
      this.cupBracket = createCupBracket(this.userClub);
    }
    this.syncActiveClubsFromBracket();
    this.rebuildPlayersForMatch();
    this.resetPositionsForKickoff(0);
    this.emitSnapshot();
  }

  public setUserClub(clubId: ClubId) {
    this.userClub = clubId;
    if (this.selectedAwayClub === clubId) {
      this.selectedAwayClub = ALL_CLUB_IDS.find((c) => c !== clubId) || 'BRAZIL';
    }
    this.cupBracket = createCupBracket(clubId);
    this.phase = 'PRE_MATCH';
    this.scores = [0, 0, 0, 0];
    this.replayBuffer = [];
    this.syncActiveClubsFromBracket();
    this.rebuildPlayersForMatch();
    this.resetPositionsForKickoff(0);
    this.emitSnapshot();
  }

  public setMatchClubs(homeClub: ClubId, awayClub: ClubId) {
    this.userClub = homeClub;
    this.selectedAwayClub =
      awayClub === homeClub ? ALL_CLUB_IDS.find((c) => c !== homeClub) || 'BRAZIL' : awayClub;
    this.phase = 'PRE_MATCH';
    this.scores = [0, 0, 0, 0];
    this.replayBuffer = [];
    this.syncActiveClubsFromBracket();
    this.rebuildPlayersForMatch();
    this.resetPositionsForKickoff(0);
    this.emitSnapshot();
  }

  public returnToMatchHub() {
    this.sound.stopCrowdAmbience();
    this.sound.stopNarratorAudio();
    this.netGuestClient = false;
    this.localTeamIndex = 0;
    this.onNetStateOut = undefined;
    this.phase = 'PRE_MATCH';
    this.paused = false;
    this.resetPositionsForKickoff(0);
    this.emitSnapshot();
  }

  public launchStoryChapter(chapter: StoryChapter) {
    this.campaignMode = 'STORYLINE';
    this.storyChapterId = chapter.id;
    this.format = 'CUP_2V2';
    this.localTeamIndex = 0;
    this.netGuestClient = false;
    this.onNetStateOut = undefined;
    this.userClub = chapter.homeClub;
    this.selectedAwayClub = chapter.awayClub;
    this.difficulty = chapter.difficulty;
    this.setWeather(chapter.weather);
    this.startMatch();

    // Apply chapter narrative start minute & initial scoreboard
    if (chapter.startMinute > 0) {
      const halfStart = chapter.startMinute >= 45 ? 2 : 1;
      const minIntoHalf = chapter.startMinute >= 45 ? chapter.startMinute - 45 : chapter.startMinute;
      this.half = halfStart;
      this.sideFlip = halfStart === 2 ? -1 : 1;
      this.clockSeconds = Math.min(
        this.halfDurationSeconds - 8,
        (minIntoHalf / 45) * this.halfDurationSeconds
      );
    }
    this.scores = [chapter.initialScore[0], chapter.initialScore[1], 0, 0];
    this.announce(
      'INTRO',
      `CH.${chapter.id}: ${chapter.title}`,
      chapter.objectiveLabel,
      chapter.homeClub,
      3.5
    );
    this.emitSnapshot();
  }

  public startSkirmishMatch(homeClub: ClubId, awayClub: ClubId) {
    this.campaignMode = 'SKIRMISH';
    this.format = 'CUP_2V2';
    this.localTeamIndex = 0;
    this.netGuestClient = false;
    this.onNetStateOut = undefined;
    this.userClub = homeClub;
    this.selectedAwayClub = awayClub === homeClub ? 'BRAZIL' : awayClub;
    this.startMatch();
  }

  public configureMultiplayerMatch(
    homeClub: ClubId,
    awayClub: ClubId,
    localTeamIndex: 0 | 1,
    halfDurationSeconds: number,
    weather: WeatherPreset,
    onNetStateOut?: (state: Omit<NetMatchStateMessage, 'type'>) => void
  ) {
    this.campaignMode = 'MULTIPLAYER';
    this.format = 'CUP_2V2';
    this.localTeamIndex = localTeamIndex;
    this.netGuestClient = localTeamIndex === 1;
    this.onNetStateOut = localTeamIndex === 0 ? onNetStateOut : undefined;
    this.userClub = homeClub;
    this.selectedAwayClub = awayClub;
    this.halfDurationSeconds = halfDurationSeconds;
    this.setWeather(weather);
    this.controlMode = 'PLAYER';
    this.startMatch();
  }

  public applyRemoteGuestInput(input: NetInputMessage) {
    if (this.netGuestClient || this.campaignMode !== 'MULTIPLAYER') return;
    this.remoteGuestInput = {
      leftX: input.leftX,
      leftY: input.leftY,
      pullX: input.pullX,
      pullY: input.pullY,
      dirX: input.dirX,
      dirY: input.dirY,
    };

    const guest = this.players.find((p) => p.id === this.guestControlledPlayerId);
    if (!guest) return;

    if (input.action === 'SKILL' && guest.skillCooldown <= 0 && guest.stunTimer <= 0) {
      guest.skillTimer = 0.38;
      guest.skillCooldown = 1.5;
      guest.animAction = 'SKILL';
      guest.actionTimer = 0.38;
      guest.vx = Math.sin(guest.facing) * 11.5;
      guest.vz = Math.cos(guest.facing) * 11.5;
      return;
    }

    if (input.action === 'SWITCH_OR_PASS') {
      if (this.ballOwnerId === guest.id) {
        const mates = this.players.filter((m) => m.teamIndex === 1 && m.id !== guest.id);
        mates.sort(
          (a, b) =>
            Math.hypot(a.x - guest.x, a.z - guest.z) - Math.hypot(b.x - guest.x, b.z - guest.z)
        );
        const mate = mates[0];
        if (mate) {
          this.kickBallToward(guest, mate.x, mate.z, 19, 0.3, 0, false, false);
          if (mate.role !== 'GK') this.guestControlledPlayerId = mate.id;
        }
      } else {
        const cands = this.players.filter(
          (p) => p.teamIndex === 1 && p.role !== 'GK' && p.id !== guest.id
        );
        cands.sort(
          (a, b) =>
            Math.hypot(a.x - this.ballX, a.z - this.ballZ) -
            Math.hypot(b.x - this.ballX, b.z - this.ballZ)
        );
        if (cands[0]) this.guestControlledPlayerId = cands[0].id;
      }
      return;
    }

    if (input.release) {
      const r = input.release;
      const fs = Math.hypot(r.flickVx, r.flickVy);
      const pm = Math.hypot(r.lastPullX, r.lastPullY);
      if (fs < 220 && pm < 0.14) return;
      const sx =
        fs >= 220
          ? r.flickVx / fs
          : Math.hypot(r.dirX, r.dirY) > 0.1
          ? r.dirX / Math.hypot(r.dirX, r.dirY)
          : -r.lastPullX / Math.max(0.01, pm);
      const sy =
        fs >= 220
          ? r.flickVy / fs
          : Math.hypot(r.dirX, r.dirY) > 0.1
          ? r.dirY / Math.hypot(r.dirX, r.dirY)
          : -r.lastPullY / Math.max(0.01, pm);
      const sp = fs >= 220 ? Math.max(pm, Math.min(1, fs / 920)) : pm;

      if (this.ballOwnerId === guest.id) {
        const dec = this.classifyContextualKick(guest, sx, sy, sp, fs < 220);
        this.kickBallToward(
          guest,
          dec.targetX,
          dec.targetZ,
          dec.speed,
          dec.loft,
          dec.curl,
          dec.kind === 'SHOT',
          false,
          undefined,
          dec.spinX
        );
        if (dec.targetTeammateId !== null) {
          const m = this.players.find((p) => p.id === dec.targetTeammateId);
          if (m && m.role !== 'GK') this.guestControlledPlayerId = m.id;
        }
      } else {
        const worldAim = this.screenVecToWorld(sx, sy);
        guest.facing = Math.atan2(worldAim.wx, worldAim.wz);
        this.performTackleLunge(guest, true);
      }
    }
  }

  public applyNetState(netState: NetMatchStateMessage) {
    if (!this.netGuestClient) return;
    this.phase = (netState.phase as MatchPhase) || this.phase;
    this.half = netState.half;
    this.clockSeconds = netState.clockSeconds;
    this.scores = [...netState.scores] as [number, number, number, number];
    this.ballX = netState.ballX;
    this.ballY = netState.ballY;
    this.ballZ = netState.ballZ;
    this.ballVx = netState.ballVx;
    this.ballVy = netState.ballVy;
    this.ballVz = netState.ballVz;
    this.ballSpinX = netState.ballSpinX;
    this.ballSpinY = netState.ballSpinY;
    this.ballOwnerId = netState.ballOwnerId;
    this.ballOwnerTeamIndex = netState.ballOwnerTeamIndex;
    this.lastTouchTeamIndex = netState.lastTouchTeamIndex;
    this.controlledPlayerId = netState.guestControlledPlayerId || this.controlledPlayerId;
    this.momentumHome = netState.momentumHome;

    for (const sample of netState.players) {
      const p = this.players.find((pl) => pl.id === sample.id);
      if (!p) continue;
      p.x = sample.x;
      p.y = sample.y;
      p.z = sample.z;
      p.vx = sample.vx;
      p.vz = sample.vz;
      p.facing = sample.facing;
      p.aimYawDelta = sample.aimYawDelta;
      p.aimFlowStrength = sample.aimFlowStrength;
      p.stamina = sample.stamina;
      p.animPhase = sample.animPhase;
      p.animAction = sample.animAction;
      p.kickTimer = sample.kickTimer;
      p.kickWindup = sample.kickWindup;
      p.skillTimer = sample.skillTimer;
      p.tackleTimer = sample.tackleTimer;
      p.stunTimer = sample.stunTimer;
      p.diveDir = sample.diveDir;
      p.diveTimer = sample.diveTimer;
      p.callingForPass = sample.callingForPass;
    }
  }

  public startMatch() {
    this.sound.resume();
    this.sound.startCrowdAmbience(this.weather === 'NIGHT_FLOODLIT' ? 0.52 : 0.42);
    this.sound.playPreMatchAnthemSwell();
    this.syncActiveClubsFromBracket();
    this.rebuildPlayersForMatch();

    this.scores = [0, 0, 0, 0];
    this.half = 1;
    this.sideFlip = 1;
    this.clockSeconds = 0;
    this.stoppageMinutes = 0;
    this.stoppageEndSeconds = 0;
    this.momentumHome = 25;
    this.slowMoTimer = 0;
    this.paused = false;
    this.replayBuffer = [];
    this.upgradeReport = [];
    this.stadium.clearTurfMarks();
    this.offsideCandidateIds.clear();
    this.advantageState = null;
    this.bufferedFlick = null;
    this.brain.clear();
    this.stats = {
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
    };

    this.resetPositionsForKickoff(0);
    this.phase = 'INTRO';
    this.phaseTimer = this.introDuration;

    this.camPos.set(-22, 34, 50);
    this.camTarget.set(0, 2.5, -10);

    const introTitle =
      this.format === 'QUAD_4WAY'
        ? '4-TEAM QUAD ARENA'
        : this.campaignMode === 'STORYLINE'
        ? 'STORYLINE CHAPTER'
        : this.campaignMode === 'MULTIPLAYER'
        ? 'ONLINE P1 vs P2 LIVE'
        : `${CLUBS[this.activeClubs[0]].tier === 'INTERNATIONAL' || CLUBS[this.activeClubs[1]].tier === 'INTERNATIONAL' ? 'INTERNATIONAL' : '11v11'} MATCHDAY`;

    const introSub =
      this.format === 'QUAD_4WAY'
        ? `${CLUBS[this.activeClubs[0]].shortName} · ${CLUBS[this.activeClubs[1]].shortName} · ${CLUBS[this.activeClubs[2]].shortName} · ${CLUBS[this.activeClubs[3]].shortName}`
        : `${CLUBS[this.activeClubs[0]].name} vs ${CLUBS[this.activeClubs[1]].name} · ${CLUBS[this.activeClubs[0]].stadiumName}`;

    this.announce('INTRO', introTitle, introSub, this.userClub, this.introDuration);
    this.brain.publish(
      'MATCH_INTRO',
      introTitle,
      `Live from ${CLUBS[this.activeClubs[0]].stadiumName}: ${introSub}.`,
      0,
      true
    );
    this.emitSnapshot();
  }

  public skipIntro() {
    if (this.phase !== 'INTRO') return;
    this.sound.resume();
    this.phase = 'KICKOFF';
    this.phaseTimer = 0.65;
    this.sound.playWhistle('SHORT');
    this.brain.publish('KICKOFF', 'KICKOFF', 'Match underway on AIM Sports HD!', 0, true);
    this.announce('HIGHLIGHT', 'KICKOFF', '1st Half Underway', this.activeClubs[0], 1.6);
    this.emitSnapshot();
  }

  public startSecondHalf() {
    this.sound.resume();
    this.half = 2;
    this.sideFlip = this.format === 'CUP_2V2' ? -1 : 1;
    this.clockSeconds = 0;
    this.stoppageMinutes = 0;
    this.stoppageEndSeconds = 0;
    this.offsideCandidateIds.clear();
    this.advantageState = null;
    this.bufferedFlick = null;
    for (const p of this.players) {
      p.stamina = Math.min(1, p.stamina + 0.42);
    }
    this.resetPositionsForKickoff(1);
    this.phase = 'KICKOFF';
    this.phaseTimer = 0.85;
    this.sound.playWhistle('SHORT');
    const cName = CLUBS[this.activeClubs[1]].name;
    this.announce('BREAK', '2ND HALF KICKOFF', `${cName} to restart play`, this.activeClubs[1], 2.2);
    this.brain.publish(
      'KICKOFF',
      '2ND HALF',
      `Second half underway — ${cName} kicks off.`,
      1,
      true
    );
    this.emitSnapshot();
  }

  public advanceCupMatch() {
    if (this.format !== 'CUP_2V2') {
      this.startMatch();
      return;
    }
    if (this.cupBracket.stage === 'FINAL' || this.cupBracket.stage === 'CHAMPION') {
      this.cupBracket = createCupBracket(this.userClub);
    } else {
      const sf2 = this.cupBracket.matches[1];
      if (!sf2.winner) {
        const sA = Math.floor(Math.random() * 3) + 1;
        let sB = Math.floor(Math.random() * 3);
        if (sA === sB) sB = sA + 1;
        sf2.homeScore = sA;
        sf2.awayScore = sB;
        sf2.winner = sA > sB ? sf2.homeClub : sf2.awayClub;
      }
      const sf1Winner = this.cupBracket.matches[0].winner || this.userClub;
      this.cupBracket.matches[2].homeClub = sf1Winner;
      this.cupBracket.matches[2].awayClub = sf2.winner!;
      this.cupBracket.stage = 'FINAL';
    }
    this.startMatch();
  }

  public triggerManualReplay() {
    if (this.replayBuffer.length < 24 || this.phase === 'REPLAY') return;
    this.sound.resume();
    this.replaySavedLiveState = {
      phase: this.phase,
      ballX: this.ballX,
      ballY: this.ballY,
      ballZ: this.ballZ,
      ballVx: this.ballVx,
      ballVy: this.ballVy,
      ballVz: this.ballVz,
    };
    this.startReplay('RESUME_LIVE', this.lastTouchTeamIndex ?? 0);
  }

  public skipReplay() {
    if (this.phase !== 'REPLAY') return;
    this.finishReplay();
  }

  private startReplay(
    returnAction: 'NEXT_KICKOFF' | 'RESUME_LIVE',
    focusTeamIndex: number
  ) {
    if (this.replayBuffer.length < 18) {
      if (returnAction === 'NEXT_KICKOFF') {
        this.kickoffAfterGoal();
      }
      return;
    }
    this.replayReturnAction = returnAction;
    this.replayCursor = 0;
    this.phase = 'REPLAY';
    const club = CLUBS[this.activeClubs[focusTeamIndex] || this.userClub];
    this.announce('REPLAY', 'HD INSTANT REPLAY', '0.38x Slow-Motion Angle', club.id, 7.0);
    this.brain.publish(
      'REPLAY_START',
      'HD REPLAY',
      `Slow-motion action replay featuring ${club.name}.`,
      focusTeamIndex,
      false
    );
    this.emitSnapshot();
  }

  private finishReplay() {
    this.announcement = null;
    if (this.replayReturnAction === 'NEXT_KICKOFF') {
      this.kickoffAfterGoal();
    } else if (this.replaySavedLiveState) {
      const s = this.replaySavedLiveState;
      this.replaySavedLiveState = null;
      this.ballX = s.ballX;
      this.ballY = s.ballY;
      this.ballZ = s.ballZ;
      this.ballVx = s.ballVx;
      this.ballVy = s.ballVy;
      this.ballVz = s.ballVz;
      this.phase = s.phase === 'LIVE' ? 'LIVE' : 'KICKOFF';
    } else {
      this.phase = 'LIVE';
    }
    this.emitSnapshot();
  }

  private kickoffAfterGoal() {
    const kickoffTeamIndex =
      this.restartTeamIndex !== null && this.restartTeamIndex < this.activeClubs.length
        ? this.restartTeamIndex
        : 0;
    this.resetPositionsForKickoff(kickoffTeamIndex);
    this.phase = 'KICKOFF';
    this.phaseTimer = 0.75;
    this.sound.playWhistle('SHORT');
    this.emitSnapshot();
  }

  public togglePause() {
    this.paused = !this.paused;
    this.emitSnapshot();
  }

  public toggleMute() {
    this.sound.setMuted(!this.sound.isMuted());
    this.emitSnapshot();
  }

  public toggleVoiceAnnouncer() {
    this.brain.setVoiceEnabled(!this.brain.isVoiceEnabled());
    this.emitSnapshot();
  }

  public setControlMode(mode: ControlMode) {
    this.controlMode = mode;
    this.isChargingPass = false;
    this.isChargingShot = false;
    this.rightPullMag = 0;
    this.emitSnapshot();
  }

  public setDifficulty(diff: DifficultyLevel) {
    this.difficulty = diff;
    this.emitSnapshot();
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    this.emitSnapshot();
  }

  public setWeather(preset: WeatherPreset) {
    this.weather = preset;
    this.applyWeather(preset);
    this.emitSnapshot();
  }

  public setFormation(team: 'HOME' | 'AWAY', formation: FormationId) {
    if (team === 'HOME') this.formationHome = formation;
    else this.formationAway = formation;

    const targetTeam = team === 'HOME' ? 0 : 1;
    const clubId = this.activeClubs[targetTeam];
    if (clubId && this.squads[clubId]) {
      const updated = applyFormationToSquad(this.squads[clubId], formation);
      this.squads = { ...this.squads, [clubId]: updated };
      saveAllSquads(this.squads);
      if (this.format === 'CUP_2V2') {
        this.players
          .filter((p) => p.teamIndex === targetTeam)
          .forEach((p, idx) => {
            if (updated[idx]) {
              p.role = updated[idx].role;
              p.position = updated[idx].position;
            }
          });
      }
    }
    this.emitSnapshot();
  }

  public setMentality(team: 'HOME' | 'AWAY', mentality: Mentality) {
    if (team === 'HOME') this.mentalityHome = mentality;
    else this.mentalityAway = mentality;
    this.emitSnapshot();
  }

  public setHalfDuration(seconds: number) {
    this.halfDurationSeconds = seconds;
    this.emitSnapshot();
  }

  public uiPassOrSwitch() {
    this.sound.resume();
    if (this.phase === 'PRE_MATCH') {
      this.startMatch();
      return;
    }
    if (this.phase === 'INTRO') {
      this.skipIntro();
      return;
    }
    if (this.phase === 'REPLAY') {
      this.skipReplay();
      return;
    }
    if (this.phase === 'HALFTIME') {
      this.startSecondHalf();
      return;
    }
    if (this.ballOwnerId === this.controlledPlayerId) {
      this.executePlayerPass(false, 0.55);
    } else {
      this.switchPlayer();
    }
  }

  public switchPlayer() {
    const candidates = this.players.filter(
      (p) => p.teamIndex === 0 && p.role !== 'GK' && p.id !== this.controlledPlayerId
    );
    if (candidates.length === 0) return;

    const predX = this.ballX + this.ballVx * 0.25;
    const predZ = this.ballZ + this.ballVz * 0.25;
    candidates.sort(
      (a, b) =>
        Math.hypot(a.x - predX, a.z - predZ) - Math.hypot(b.x - predX, b.z - predZ)
    );
    this.controlledPlayerId = candidates[0].id;
    this.emitSnapshot();
  }

  private addMomentum(amount: number) {
    this.momentumHome = Math.max(0, Math.min(100, this.momentumHome + amount));
  }

  private applyWeather(preset: WeatherPreset) {
    if (preset === 'SUNLIT_DAY') {
      this.scene.background = new THREE.Color(0x5fa8e8);
      this.scene.fog = new THREE.FogExp2(0x7ab8eb, 0.0028);
      this.keyLight.color.setHex(0xfffbeb);
      this.keyLight.intensity = 2.75;
      this.keyLight.position.set(28, 46, 22);
      this.hemiLight.color.setHex(0xdbeafe);
      this.hemiLight.groundColor.setHex(0x1e5c2c);
      this.hemiLight.intensity = 0.96;
      this.rimLight.color.setHex(0xbae6fd);
      this.rimLight.intensity = 0.55;
      this.stadium.floodlightBeams.forEach((b) => {
        b.visible = false;
      });
    } else if (preset === 'GOLDEN_DUSK') {
      this.scene.background = new THREE.Color(0x281b2d);
      this.scene.fog = new THREE.FogExp2(0x281b2d, 0.0046);
      this.keyLight.color.setHex(0xfdba74);
      this.keyLight.intensity = 2.5;
      this.keyLight.position.set(-34, 24, 26);
      this.hemiLight.color.setHex(0xfde68a);
      this.hemiLight.groundColor.setHex(0x1e293b);
      this.hemiLight.intensity = 0.85;
      this.rimLight.color.setHex(0xc084fc);
      this.rimLight.intensity = 0.65;
      this.stadium.floodlightBeams.forEach((b) => {
        b.visible = true;
        (b.material as THREE.MeshBasicMaterial).color.setHex(0xfef3c7);
        (b.material as THREE.MeshBasicMaterial).opacity = 0.05;
      });
    } else {
      this.scene.background = new THREE.Color(0x0a101d);
      this.scene.fog = new THREE.FogExp2(0x0a101d, 0.0048);
      this.keyLight.color.setHex(0xfff7ed);
      this.keyLight.intensity = 2.35;
      this.keyLight.position.set(24, 44, 24);
      this.hemiLight.color.setHex(0x93c5fd);
      this.hemiLight.groundColor.setHex(0x163824);
      this.hemiLight.intensity = 0.78;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 0.75;
      this.stadium.floodlightBeams.forEach((b) => {
        b.visible = true;
        (b.material as THREE.MeshBasicMaterial).color.setHex(0xe0f2fe);
        (b.material as THREE.MeshBasicMaterial).opacity = 0.085;
      });
    }
  }

  private announce(
    kind: BroadcastAnnouncement['kind'],
    title: string,
    subtitle: string,
    clubId: ClubId | null,
    durationSec: number
  ) {
    this.announcement = {
      id: this.nextAnnouncementId++,
      kind,
      title,
      subtitle,
      clubId,
      expiresAt: performance.now() + durationSec * 1000,
    };
  }

  private resetPositionsForKickoff(kickoffTeamIndex: number) {
    this.ballX = 0;
    this.ballY = BALL_RADIUS;
    this.ballZ = 0;
    this.ballVx = 0;
    this.ballVy = 0;
    this.ballVz = 0;
    this.ballSpinY = 0;
    this.ballOwnerId = null;
    this.ballOwnerTeamIndex = null;
    this.lastPasserId = null;
    this.shotInFlightTeamIndex = null;
    this.hyperShotActive = false;
    this.pickupCooldown = 0;
    this.offsideCandidateIds.clear();
    this.advantageState = null;
    this.bufferedFlick = null;
    this.linesmanNorthState.flagUpTimer = 0;
    this.linesmanSouthState.flagUpTimer = 0;
    this.restartKind = 'KICKOFF';
    this.restartTeamIndex = kickoffTeamIndex;

    if (this.format === 'QUAD_4WAY') {
      for (const p of this.players) {
        const goal = QUAD_GOALS[p.teamIndex];
        let kx = 0;
        let kz = 0;
        if (p.role === 'GK') {
          kx = goal.x + goal.inwardX * 1.8;
          kz = goal.z + goal.inwardZ * 1.8;
        } else if (p.role === 'DEF') {
          kx = goal.x * 0.68;
          kz = goal.z * 0.68;
        } else if (p.role === 'MID') {
          kx = goal.x * 0.42 + goal.inwardZ * 4.5;
          kz = goal.z * 0.42 - goal.inwardX * 4.5;
        } else {
          const pushDist = p.teamIndex === kickoffTeamIndex ? 1.8 : 7.5;
          const lateral = p.slotIndex === 3 ? -4.5 : 1.0;
          kx = (goal.inwardX !== 0 ? -goal.inwardX * pushDist : 0) + goal.inwardZ * lateral;
          kz = (goal.inwardZ !== 0 ? -goal.inwardZ * pushDist : 0) - goal.inwardX * lateral;
          if (p.teamIndex === 0 && p.slotIndex === 4) this.controlledPlayerId = p.id;
        }
        p.x = kx;
        p.z = kz;
        p.y = 0;
        p.vx = 0;
        p.vz = 0;
        p.facing = Math.atan2(goal.inwardX, goal.inwardZ);
        p.kickWindup = 0;
        p.skillTimer = 0;
        p.tackleTimer = 0;
        p.stunTimer = 0;
        p.diveDir = 0;
        p.diveTimer = 0;
        p.isShielding = false;
        p.callingForPass = false;
        p.animAction = 'IDLE';
        p.actionTimer = 0;
      }
      this.refereeState.x = -7;
      this.refereeState.z = -9;
      return;
    }

    for (const p of this.players) {
      const atkDir = getAttackDirection(p.teamIndex, this.sideFlip);
      const clubCards = this.squads[p.clubId];
      const card = clubCards?.[p.slotIndex];
      const formation = p.teamIndex === 0 ? this.formationHome : this.formationAway;
      const slot = card || FORMATIONS[formation][p.slotIndex] || FORMATIONS[formation][1];

      // Confine entire 11-player team cleanly inside their own half before kickoff
      let kx = Math.min(-0.10, slot.nx * 0.85) * atkDir * (PITCH_HALF_X - 3);
      let kz = slot.nz * (PITCH_HALF_Z - 4.5);

      if (p.role === 'GK') {
        kx = -atkDir * (PITCH_HALF_X - 1.8);
        kz = 0;
      } else if (p.teamIndex === kickoffTeamIndex && p.slotIndex === 9) {
        kx = -atkDir * 0.85;
        kz = 0;
        if (p.teamIndex === 0) this.controlledPlayerId = p.id;
      } else if (p.teamIndex !== kickoffTeamIndex && p.slotIndex === 9) {
        kx = -atkDir * 10.5;
        kz = 0;
      }

      p.x = kx;
      p.z = kz;
      p.y = 0;
      p.vx = 0;
      p.vz = 0;
      p.facing = atkDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      p.kickWindup = 0;
      p.skillTimer = 0;
      p.tackleTimer = 0;
      p.stunTimer = 0;
      p.diveDir = 0;
      p.diveTimer = 0;
      p.isShielding = false;
      p.callingForPass = false;
      p.animAction = 'IDLE';
      p.actionTimer = 0;
    }

    this.refereeState.x = -6.5;
    this.refereeState.z = -10.5;
    this.linesmanNorthState.x = 0;
    this.linesmanNorthState.z = -(PITCH_HALF_Z + 1.35);
    this.linesmanSouthState.x = 0;
    this.linesmanSouthState.z = PITCH_HALF_Z + 1.35;
  }

  private screenVecToWorld(sx: number, sy: number): { wx: number; wz: number } {
    if (this.cameraMode === 'END_TO_END') {
      return { wx: -sy, wz: sx };
    }
    return { wx: sx, wz: sy };
  }

  private getCameraAlignedInput(): {
    mx: number;
    mz: number;
    mag: number;
    sprint: boolean;
  } {
    let rawRight = 0;
    let rawDown = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rawRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rawRight -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) rawDown += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) rawDown -= 1;

    const kbMag = Math.hypot(rawRight, rawDown);
    if (kbMag > 0.05) {
      rawRight /= kbMag;
      rawDown /= kbMag;
    }

    if (this.leftStickMag > 0.08) {
      rawRight = this.leftStickX;
      rawDown = this.leftStickY;
    }

    const mag = Math.min(1, Math.hypot(rawRight, rawDown));
    const sprint =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.leftStickMag >= 0.80;

    if (mag < 0.08) {
      return { mx: 0, mz: 0, mag: 0, sprint };
    }

    const { wx, wz } = this.screenVecToWorld(rawRight / mag, rawDown / mag);
    return { mx: wx, mz: wz, mag, sprint };
  }

  private classifyContextualKick(
    carrier: SoccerPlayerState,
    screenAimX: number,
    screenAimY: number,
    snapPower: number,
    isPullRelease = false
  ): ContextualDecision {
    const { wx, wz } = this.screenVecToWorld(screenAimX, screenAimY);
    const leftInput = this.getCameraAlignedInput();

    let aimX = wx;
    let aimZ = wz;
    let curl = 0;
    if (leftInput.mag > 0.12) {
      aimX = wx * 0.86 + leftInput.mx * 0.14;
      aimZ = wz * 0.86 + leftInput.mz * 0.14;
      const len = Math.max(0.01, Math.hypot(aimX, aimZ));
      aimX /= len;
      aimZ /= len;
      const cross = wx * leftInput.mz - wz * leftInput.mx;
      curl = cross * (1.8 + leftInput.mag * 1.4);
    }

    const tiltSpeedFactor =
      leftInput.mag > 0.1 ? 0.78 + leftInput.mag * 0.36 : 0.94;

    const targetGoals = getTargetGoalsForTeam(carrier.teamIndex, this.format, this.sideFlip);
    let bestGoal = targetGoals[0];
    let bestGoalDot = -Infinity;
    let bestGoalDist = 100;

    for (const g of targetGoals) {
      const gx = g.x - carrier.x;
      const gz = g.z - carrier.z;
      const d = Math.max(0.1, Math.hypot(gx, gz));
      const dot = (aimX * gx + aimZ * gz) / d;
      if (dot > bestGoalDot) {
        bestGoalDot = dot;
        bestGoal = g;
        bestGoalDist = d;
      }
    }

    const teammates = this.players.filter(
      (p) => p.teamIndex === carrier.teamIndex && p.id !== carrier.id
    );
    let bestMate: SoccerPlayerState | null = null;
    let bestMateDot = -1;
    let bestMateScore = -Infinity;

    for (const mate of teammates) {
      const dx = mate.x - carrier.x;
      const dz = mate.z - carrier.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.0) continue;
      const dot = (dx / dist) * aimX + (dz / dist) * aimZ;
      if (dot > 0.52) {
        const s = dot * 3.0 - dist * 0.016;
        if (s > bestMateScore) {
          bestMateScore = s;
          bestMate = mate;
          bestMateDot = dot;
        }
      }
    }

    const isHorizGoal = Math.abs(bestGoal.inwardX) > 0.5;
    const isCloseBoxStrike = bestGoalDot > 0.72 && bestGoalDist < 22 && !isPullRelease;

    // LOB PASS SYSTEM: Pulling back deep (>= 0.62) on the right controller arcs a high chip/lob pass!
    if (snapPower >= 0.62 && !isCloseBoxStrike && (bestMate !== null || bestGoalDist >= 21 || bestGoalDot < 0.62)) {
      const targetDist = bestMate
        ? Math.hypot(bestMate.x - carrier.x, bestMate.z - carrier.z)
        : 14 + snapPower * 22;
      const tx = bestMate
        ? THREE.MathUtils.clamp(bestMate.x + bestMate.vx * 0.45, -PITCH_HALF_X + 1.5, PITCH_HALF_X - 1.5)
        : THREE.MathUtils.clamp(carrier.x + aimX * targetDist, -PITCH_HALF_X + 1.5, PITCH_HALF_X - 1.5);
      const tz = bestMate
        ? THREE.MathUtils.clamp(bestMate.z + bestMate.vz * 0.45, -PITCH_HALF_Z + 1.5, PITCH_HALF_Z - 1.5)
        : THREE.MathUtils.clamp(carrier.z + aimZ * targetDist, -PITCH_HALF_Z + 1.5, PITCH_HALF_Z - 1.5);

      const span = Math.max(4, Math.hypot(tx - carrier.x, tz - carrier.z));
      const loft = Math.min(11.6, 7.2 + snapPower * 3.1 + Math.min(1.6, span * 0.035));
      const flightTime = Math.max(0.5, (2 * loft) / Math.abs(GRAVITY));
      const lobSpeed = THREE.MathUtils.clamp((span / flightTime) * 1.12, 8.5, 27.5);

      return {
        kind: 'LOB',
        targetX: tx,
        targetZ: tz,
        speed: lobSpeed * (leftInput.mag > 0.1 ? 0.9 + leftInput.mag * 0.16 : 1.0),
        loft,
        curl: curl * 0.55,
        spinX: -1.65, // Backspin float + soft grass check bounce!
        targetTeammateId: bestMate?.id ?? null,
      };
    }

    if (this.format === 'CUP_2V2') {
      const atkDir = getAttackDirection(carrier.teamIndex, this.sideFlip);
      const inWingZone =
        Math.abs(carrier.z) > 15.5 && (bestGoal.x - carrier.x) * atkDir < 28;
      const boxX = bestGoal.x - atkDir * 10.5;
      const toBoxDot =
        ((boxX - carrier.x) * aimX + -carrier.z * aimZ) /
        Math.max(0.1, Math.hypot(boxX - carrier.x, -carrier.z));

      if (inWingZone && toBoxDot > 0.66 && snapPower > 0.45) {
        const dist = Math.hypot(boxX - carrier.x, -carrier.z);
        const crossBoost =
          1.0 + getMatrixSkillBoost(carrier.skills, carrier.skillMatrix, 'PINPOINT_CROSS', 0.11);
        return {
          kind: 'CROSS',
          targetX: boxX,
          targetZ: bestMate && Math.abs(bestMate.z) < 10 ? bestMate.z : 0,
          speed: Math.min(28, (15 + dist * 0.42) * tiltSpeedFactor * crossBoost),
          loft: 5.1 + snapPower * 2.1,
          curl: (-Math.sign(carrier.z) * 2.5 + curl * 0.55) * crossBoost,
          spinX: 0.75, // Whipped dipping cross
          targetTeammateId: bestMate?.id ?? null,
        };
      }
    }

    const isStrongGoalAim = bestGoalDot > 0.56 && bestGoalDist < 36;
    if (isStrongGoalAim && (bestMateDot < 0.88 || bestGoalDist < 24)) {
      let targetX = bestGoal.x;
      let targetZ = bestGoal.z;

      if (isHorizGoal) {
        const denom = Math.abs(aimX) < 0.15 ? Math.sign(bestGoal.x - carrier.x || 1) * 0.15 : aimX;
        const tLine = Math.max(0.1, (bestGoal.x - carrier.x) / denom);
        const rawZ = carrier.z + aimZ * tLine;
        targetZ = Math.max(-GOAL_HALF_WIDTH * 1.15, Math.min(GOAL_HALF_WIDTH * 1.15, rawZ));
      } else {
        const denom = Math.abs(aimZ) < 0.15 ? Math.sign(bestGoal.z - carrier.z || 1) * 0.15 : aimZ;
        const tLine = Math.max(0.1, (bestGoal.z - carrier.z) / denom);
        const rawX = carrier.x + aimX * tLine;
        targetX = Math.max(-GOAL_HALF_WIDTH * 1.15, Math.min(GOAL_HALF_WIDTH * 1.15, rawX));
      }

      const finMatrix = getMatrixSkillBoost(
        carrier.skills,
        carrier.skillMatrix,
        'CLINICAL_FINISHER',
        0.09
      );
      const knuckleMatrix = getMatrixSkillBoost(
        carrier.skills,
        carrier.skillMatrix,
        'KNUCKLE_SHOT',
        0.08
      );
      const shootStatFactor = 0.92 + (carrier.attributes.shooting / 100) * 0.14 + finMatrix;
      const baseSpeed = (20.5 + snapPower * 13.8) * shootStatFactor * (1 + knuckleMatrix);
      const loft = snapPower > 0.93 ? 7.1 : 1.3 + snapPower * 4.1;
      const isKnuckle = carrier.skills.includes('KNUCKLE_SHOT') && snapPower >= 0.78;
      return {
        kind: 'SHOT',
        targetX,
        targetZ,
        speed: Math.min(36.5, baseSpeed * tiltSpeedFactor),
        loft,
        curl: isKnuckle ? curl * 0.35 : curl || -Math.sign(targetZ || targetX || 1) * 1.65,
        spinX: 1.4 + snapPower * 1.35 + knuckleMatrix * 4.0, // Topspin dip under the crossbar
        targetTeammateId: null,
      };
    }

    if (bestMate) {
      const dist = Math.hypot(bestMate.x - carrier.x, bestMate.z - carrier.z);
      const isThrough = snapPower > 0.48 || leftInput.mag > 0.82;
      const lead = isThrough ? 0.55 : 0.24;
      const tx = Math.max(
        -PITCH_HALF_X + 2.0,
        Math.min(PITCH_HALF_X - 2.0, bestMate.x + bestMate.vx * lead)
      );
      const tz = Math.max(
        -PITCH_HALF_Z + 2.0,
        Math.min(PITCH_HALF_Z - 2.0, bestMate.z + bestMate.vz * lead)
      );
      const passZip =
        1.0 + getMatrixSkillBoost(carrier.skills, carrier.skillMatrix, 'ONE_TOUCH_PASS', 0.10);
      const baseSpeed = Math.max(14.0, Math.min(31.0, 10.5 + dist * 0.42 + snapPower * 8.0));
      return {
        kind: isThrough ? 'THROUGH' : 'PASS',
        targetX: tx,
        targetZ: tz,
        speed: baseSpeed * tiltSpeedFactor * passZip,
        loft: isThrough ? Math.min(5.2, 2.0 + dist * 0.09) : dist > 26 ? 3.5 : 0.25,
        curl: curl * 0.72,
        spinX: isThrough ? 0.45 : 0.1,
        targetTeammateId: bestMate.id,
      };
    }

    const dist = 16 + snapPower * 22;
    return {
      kind: snapPower > 0.48 ? 'THROUGH' : 'PASS',
      targetX: carrier.x + aimX * dist,
      targetZ: carrier.z + aimZ * dist,
      speed: (16 + snapPower * 13) * tiltSpeedFactor,
      loft: snapPower > 0.55 ? 4.0 : 0.4,
      curl,
      spinX: 0.35,
      targetTeammateId: null,
    };
  }

  private findAimedTeammate(carrier: SoccerPlayerState): SoccerPlayerState | null {
    const teammates = this.players.filter(
      (p) => p.teamIndex === carrier.teamIndex && p.id !== carrier.id
    );
    if (teammates.length === 0) return null;

    const { mx, mz, mag } = this.getCameraAlignedInput();
    const aimAngle = mag > 0.1 ? Math.atan2(mx, mz) : carrier.facing;
    const aimX = Math.sin(aimAngle);
    const aimZ = Math.cos(aimAngle);

    let best: SoccerPlayerState | null = null;
    let bestScore = -Infinity;

    for (const mate of teammates) {
      const dx = mate.x - carrier.x;
      const dz = mate.z - carrier.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.5) continue;
      const dot = (dx / dist) * aimX + (dz / dist) * aimZ;
      const score = dot * 3.0 - dist * 0.02;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  private executePlayerPass(isThroughBall: boolean, charge01: number) {
    const carrier = this.players.find((p) => p.id === this.ballOwnerId);
    if (!carrier) return;

    const { mag } = this.getCameraAlignedInput();
    const tiltFactor = mag > 0.1 ? 0.78 + mag * 0.36 : 0.96;
    const target = this.findAimedTeammate(carrier);
    let tx: number;
    let tz: number;
    let speed: number;
    let loft = 0.25;

    if (target) {
      const dist = Math.hypot(target.x - carrier.x, target.z - carrier.z);
      const lead = isThroughBall ? 0.55 : 0.24;
      tx = target.x + target.vx * lead;
      tz = target.z + target.vz * lead;
      speed =
        Math.max(14.0, Math.min(31.0, 11.0 + dist * 0.42 + charge01 * 7.5)) *
        tiltFactor;
      loft = isThroughBall ? Math.min(5.2, 2.2 + dist * 0.09) : dist > 26 ? 3.5 : 0.25;
      if (this.controlMode === 'PLAYER' && carrier.teamIndex === 0 && target.role !== 'GK') {
        this.controlledPlayerId = target.id;
      }
    } else {
      tx = carrier.x + Math.sin(carrier.facing) * 18;
      tz = carrier.z + Math.cos(carrier.facing) * 18;
      speed = (16 + charge01 * 11) * tiltFactor;
      loft = isThroughBall ? 4.2 : 0.3;
    }

    this.kickBallToward(carrier, tx, tz, speed, loft, 0, false, false);
  }

  private executePlayerShot(charge01: number) {
    const carrier = this.players.find((p) => p.id === this.ballOwnerId);
    if (!carrier) return;

    const targetGoals = getTargetGoalsForTeam(carrier.teamIndex, this.format, this.sideFlip);
    const goal = targetGoals[0];
    const { mx, mz, mag } = this.getCameraAlignedInput();
    const tiltFactor = mag > 0.1 ? 0.82 + mag * 0.32 : 1.0;

    let aimX = goal.x;
    let aimZ = goal.z;
    if (Math.abs(goal.inwardX) > 0.5) {
      aimZ = Math.max(
        -GOAL_HALF_WIDTH * 0.88,
        Math.min(GOAL_HALF_WIDTH * 0.88, mz * GOAL_HALF_WIDTH * 0.85)
      );
    } else {
      aimX = Math.max(
        -GOAL_HALF_WIDTH * 0.88,
        Math.min(GOAL_HALF_WIDTH * 0.88, mx * GOAL_HALF_WIDTH * 0.85)
      );
    }

    const clampedCharge = Math.max(0.18, Math.min(1, charge01));
    const isHyper = this.momentumHome >= 100;
    if (isHyper) this.momentumHome = 0;
    const speed = (20.5 + clampedCharge * 14.5) * tiltFactor * (isHyper ? 1.18 : 1);
    const loft = clampedCharge > 0.93 ? 7.4 : 1.5 + clampedCharge * 4.2;
    const curl = -Math.sign(aimZ || aimX || 1) * (1.2 + clampedCharge * 1.4);

    this.kickBallToward(carrier, aimX, aimZ, speed, loft, curl, true, isHyper);
  }

  private kickBallToward(
    kicker: SoccerPlayerState,
    targetX: number,
    targetZ: number,
    speed: number,
    loftVy: number,
    spinY: number,
    isShot: boolean,
    isHyper: boolean,
    actionOverride?: PlayerAnimAction,
    spinX = 0
  ) {
    const dx = targetX - this.ballX;
    const dz = targetZ - this.ballZ;
    const dist = Math.max(0.1, Math.hypot(dx, dz));
    const nx = dx / dist;
    const nz = dz / dist;

    this.ballVx = nx * speed;
    this.ballVz = nz * speed;
    this.ballVy = loftVy;
    this.ballSpinX = spinX;
    this.ballSpinY = spinY;
    this.ballSpinZ = isShot ? spinY * 0.45 : spinY * 0.2;
    this.ballOwnerId = null;
    this.ballOwnerTeamIndex = null;

    if (this.lastTouchTeamIndex === kicker.teamIndex && this.lastTouchPlayerUid !== kicker.uid) {
      this.prevTouchPlayerUid = this.lastTouchPlayerUid;
      this.prevTouchTeamIndex = this.lastTouchTeamIndex;
    } else if (this.lastTouchTeamIndex !== kicker.teamIndex) {
      this.prevTouchPlayerUid = null;
      this.prevTouchTeamIndex = null;
    }

    this.lastTouchTeamIndex = kicker.teamIndex;
    this.lastTouchPlayerUid = kicker.uid;
    this.lastPasserId = isShot ? null : kicker.id;
    this.pickupCooldown = 0.24;
    this.hyperShotActive = isHyper;
    kicker.kickTimer = 0.30;
    kicker.kickWindup = 0;
    kicker.animAction = actionOverride || 'KICK';
    kicker.actionTimer = 0.32;
    kicker.facing = Math.atan2(nx, nz);

    // Offside Trap Check at moment of pass release (11v11 only)
    this.offsideCandidateIds.clear();
    if (!isShot && this.format === 'CUP_2V2') {
      const atkDir = getAttackDirection(kicker.teamIndex, this.sideFlip);
      const oppCoords = this.players
        .filter((op) => op.teamIndex === 1 - kicker.teamIndex)
        .map((op) => op.x * atkDir)
        .sort((a, b) => b - a);
      const secondLastDef = oppCoords[1] ?? oppCoords[0] ?? 0;
      const offsideLine = Math.max(0.25, this.ballX * atkDir, secondLastDef);
      for (const mate of this.players) {
        if (
          mate.teamIndex === kicker.teamIndex &&
          mate.id !== kicker.id &&
          mate.role !== 'GK' &&
          mate.x * atkDir > offsideLine + 0.65
        ) {
          this.offsideCandidateIds.add(mate.id);
        }
      }
    }

    // Stamp grass divot on hard strikes or deep lobs
    if (isShot || loftVy >= 6.5) {
      this.stadium.stampTurfDivot(this.ballX, this.ballZ, isShot ? 1.15 : 0.9, kicker.facing);
    }

    this.spawnParticles(
      this.ballX,
      0.08,
      this.ballZ,
      isHyper ? 24 : isShot ? 12 : 6,
      isHyper ? 0xfacc15 : 0x4ade80,
      isShot ? 5.2 : 2.6
    );

    const ti = kicker.teamIndex;
    const tel = this.telemetryByUid[kicker.uid];
    if (isShot) {
      this.shotInFlightTeamIndex = ti;
      const dGoal = Math.hypot(targetX - kicker.x, targetZ - kicker.z);
      const xg = Math.max(0.03, Math.min(0.65, 0.52 * Math.exp(-dGoal * 0.065)));
      this.stats.shots[ti]++;
      this.stats.xg[ti] = Number((this.stats.xg[ti] + xg).toFixed(2));
      if (loftVy < 6.4) {
        this.stats.shotsOnTarget[ti]++;
        if (tel) tel.shotsOnTarget++;
      }
      if (ti === 0) this.addMomentum(12);

      if (isHyper) {
        this.brain.publish(
          'HYPER_STRIKE',
          'HYPER STRIKE!',
          `${kicker.name} (#${kicker.jersey}) unleashes a ${Math.round(speed * 3.6)} km/h rocket!`,
          ti,
          true
        );
      }
    } else {
      this.shotInFlightTeamIndex = null;
      this.stats.passes[ti]++;
      if (ti === 0) this.addMomentum(6);
    }

    this.sound.playKick(Math.min(1, speed / 32), isShot, isHyper);
  }

  private triggerTackle() {
    const p = this.players.find((pl) => pl.id === this.controlledPlayerId);
    if (!p || p.tackleCooldown > 0 || p.stunTimer > 0) return;
    this.performTackleLunge(p, false);
  }

  private performTackleLunge(p: SoccerPlayerState, keepFacing: boolean) {
    if (!keepFacing) {
      const dx = this.ballX - p.x;
      const dz = this.ballZ - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 4.5 && dist > 0.05) {
        p.facing = Math.atan2(dx, dz);
      }
    }
    p.vx = Math.sin(p.facing) * 12.6;
    p.vz = Math.cos(p.facing) * 12.6;
    p.tackleTimer = 0.28;
    p.tackleCooldown = 0.90;
    p.animAction = 'TACKLE';
    p.actionTimer = 0.30;
    this.spawnParticles(p.x, 0.06, p.z, 8, 0x22c55e, 3.0);
    this.sound.playTackle();
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    hexColor: number,
    spreadSpeed: number
  ) {
    const r = ((hexColor >> 16) & 255) / 255;
    const g = ((hexColor >> 8) & 255) / 255;
    const b = (hexColor & 255) / 255;

    for (let i = 0; i < count; i++) {
      const idx = this.particleCursor;
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
      this.particlePos[idx * 3] = x + (Math.random() - 0.5) * 0.3;
      this.particlePos[idx * 3 + 1] = y + Math.random() * 0.15;
      this.particlePos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.3;

      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.75) * spreadSpeed;
      this.particleVel[idx * 3] = Math.cos(a) * sp;
      this.particleVel[idx * 3 + 1] = 1.4 + Math.random() * 2.8;
      this.particleVel[idx * 3 + 2] = Math.sin(a) * sp;

      this.particleCol[idx * 3] = r;
      this.particleCol[idx * 3 + 1] = g;
      this.particleCol[idx * 3 + 2] = b;
      this.particleLife[idx] = 0.35 + Math.random() * 0.25;
    }
  }

  private recordReplaySnapshot() {
    this.replayBuffer.push({
      ballX: this.ballX,
      ballY: this.ballY,
      ballZ: this.ballZ,
      ballVx: this.ballVx,
      ballVz: this.ballVz,
      players: this.players.map((p) => ({
        id: p.id,
        x: p.x,
        y: p.y,
        z: p.z,
        facing: p.facing,
        animPhase: p.animPhase,
        animAction: p.animAction,
        kickTimer: p.kickTimer,
        tackleTimer: p.tackleTimer,
        skillTimer: p.skillTimer,
        diveDir: p.diveDir,
        diveTimer: p.diveTimer,
      })),
    });
    if (this.replayBuffer.length > MAX_REPLAY_FRAMES) {
      this.replayBuffer.shift();
    }
  }

  private scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick() {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const baseDt = Math.min(0.05, Math.max(0.004, rawDt));

    let simDt = baseDt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - baseDt);
      simDt = baseDt * 0.42;
    }

    if (!this.paused && !this.netGuestClient) {
      if (this.phase === 'REPLAY') {
        this.stepReplay(baseDt);
      } else {
        this.stepSimulation(simDt);
      }
    }

    this.updateVisuals(simDt, now * 0.001);
    this.renderer.render(this.scene, this.camera);

    // Host authoritative multiplayer state stream (~25Hz)
    if (this.campaignMode === 'MULTIPLAYER' && !this.netGuestClient && this.onNetStateOut) {
      this.netStateAccum += baseDt;
      if (this.netStateAccum >= 0.04) {
        this.netStateAccum = 0;
        this.onNetStateOut({
          phase: this.phase,
          half: this.half,
          clockSeconds: this.clockSeconds,
          scores: [...this.scores] as [number, number, number, number],
          ballX: this.ballX,
          ballY: this.ballY,
          ballZ: this.ballZ,
          ballVx: this.ballVx,
          ballVy: this.ballVy,
          ballVz: this.ballVz,
          ballSpinX: this.ballSpinX,
          ballSpinY: this.ballSpinY,
          ballOwnerId: this.ballOwnerId,
          ballOwnerTeamIndex: this.ballOwnerTeamIndex,
          lastTouchTeamIndex: this.lastTouchTeamIndex,
          guestControlledPlayerId: this.guestControlledPlayerId,
          momentumHome: this.momentumHome,
          players: this.players.map((p) => ({
            id: p.id,
            x: p.x,
            y: p.y,
            z: p.z,
            vx: p.vx,
            vz: p.vz,
            facing: p.facing,
            aimYawDelta: p.aimYawDelta,
            aimFlowStrength: p.aimFlowStrength,
            stamina: p.stamina,
            animPhase: p.animPhase,
            animAction: p.animAction,
            kickTimer: p.kickTimer,
            kickWindup: p.kickWindup,
            skillTimer: p.skillTimer,
            tackleTimer: p.tackleTimer,
            stunTimer: p.stunTimer,
            diveDir: p.diveDir,
            diveTimer: p.diveTimer,
            callingForPass: p.callingForPass,
          })),
        });
      }
    }

    this.snapshotAccum += baseDt;
    if (this.snapshotAccum >= 0.066) {
      this.snapshotAccum = 0;
      this.emitSnapshot();
    }

    this.scheduleNextTick();
  }

  private stepReplay(dt: number) {
    if (this.replayBuffer.length < 2) {
      this.finishReplay();
      return;
    }
    this.replayCursor += dt * 60 * 0.38;
    const maxIdx = this.replayBuffer.length - 1;
    if (this.replayCursor >= maxIdx) {
      this.finishReplay();
      return;
    }

    const i0 = Math.floor(this.replayCursor);
    const i1 = Math.min(maxIdx, i0 + 1);
    const alpha = this.replayCursor - i0;
    const f0 = this.replayBuffer[i0];
    const f1 = this.replayBuffer[i1];

    this.ballX = THREE.MathUtils.lerp(f0.ballX, f1.ballX, alpha);
    this.ballY = THREE.MathUtils.lerp(f0.ballY, f1.ballY, alpha);
    this.ballZ = THREE.MathUtils.lerp(f0.ballZ, f1.ballZ, alpha);
    this.ballVx = THREE.MathUtils.lerp(f0.ballVx, f1.ballVx, alpha);
    this.ballVz = THREE.MathUtils.lerp(f0.ballVz, f1.ballVz, alpha);

    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      const p0 = f0.players[i];
      const p1 = f1.players[i];
      if (!p0 || !p1) continue;
      p.x = THREE.MathUtils.lerp(p0.x, p1.x, alpha);
      p.y = THREE.MathUtils.lerp(p0.y, p1.y, alpha);
      p.z = THREE.MathUtils.lerp(p0.z, p1.z, alpha);
      p.facing = this.lerpAngle(p0.facing, p1.facing, alpha);
      p.animPhase = THREE.MathUtils.lerp(p0.animPhase, p1.animPhase, alpha);
      p.animAction = p0.animAction;
      p.kickTimer = THREE.MathUtils.lerp(p0.kickTimer, p1.kickTimer, alpha);
      p.tackleTimer = THREE.MathUtils.lerp(p0.tackleTimer, p1.tackleTimer, alpha);
      p.skillTimer = THREE.MathUtils.lerp(p0.skillTimer, p1.skillTimer, alpha);
      p.diveDir = p0.diveDir;
      p.diveTimer = THREE.MathUtils.lerp(p0.diveTimer, p1.diveTimer, alpha);
    }
  }

  private getTvClockString(): string {
    // 2700s = 45:00 real-time 1:1; shorter presets map proportionally to 00:00 -> 45:00 / 45:00 -> 90:00
    const halfBaseSec = (this.half - 1) * 2700;
    const progress = Math.min(1, this.clockSeconds / Math.max(1, this.halfDurationSeconds));
    const displayTotalSec = halfBaseSec + Math.floor(progress * 2700);
    const mins = Math.floor(displayTotalSec / 60);
    const secs = displayTotalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  private finishHalfOrMatch() {
    if (this.half === 1) {
      this.phase = 'HALFTIME';
      this.isChargingPass = false;
      this.isChargingShot = false;
      this.rightPullMag = 0;
      this.sound.playWhistle('DOUBLE');
      const c0 = CLUBS[this.activeClubs[0]].shortName;
      const c1 = CLUBS[this.activeClubs[1]].shortName;
      const sub =
        this.format === 'QUAD_4WAY'
          ? this.activeClubs
              .map((c, idx) => `${CLUBS[c].shortName} ${this.scores[idx]}`)
              .join(' · ')
          : `${c0} ${this.scores[0]} - ${this.scores[1]} ${c1}`;
      this.announce('BREAK', 'HALFTIME BREAK', sub, null, 8.0);
      this.brain.publish('HALFTIME_BREAK', 'HALFTIME', `Halftime whistle! ${sub}.`, null, true);
      this.emitSnapshot();
    } else {
      this.phase = 'FULLTIME';
      this.isChargingPass = false;
      this.isChargingShot = false;
      this.rightPullMag = 0;
      this.sound.playWhistle('FULLTIME');

      let winnerIdx = 0;
      for (let i = 1; i < this.activeClubs.length; i++) {
        if (this.scores[i] > this.scores[winnerIdx]) winnerIdx = i;
      }
      const winnerClub = this.activeClubs[winnerIdx];
      if (this.format === 'CUP_2V2') {
        const mIdx = this.cupBracket.stage === 'FINAL' ? 2 : 0;
        const m = this.cupBracket.matches[mIdx];
        m.homeScore = this.scores[0];
        m.awayScore = this.scores[1];
        if (this.scores[0] === this.scores[1]) {
          m.winner = Math.random() > 0.4 ? m.homeClub : m.awayClub;
        } else {
          m.winner = this.scores[0] > this.scores[1] ? m.homeClub : m.awayClub;
        }
        if (this.cupBracket.stage === 'FINAL') {
          this.cupBracket.stage = 'CHAMPION';
          this.cupBracket.champion = m.winner;
        }
      }

      // Organic Post-Match Card Evolution & Adaptive Skill Loop
      const userWon =
        this.format === 'CUP_2V2'
          ? this.scores[0] >= this.scores[1]
          : this.scores[0] >= Math.max(...this.scores);

      if (this.campaignMode === 'SKIRMISH' && this.scores[0] > this.scores[1]) {
        this.skirmishWins++;
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('aim_kick_skirmish_wins', String(this.skirmishWins));
        }
      }

      const userClubId = this.activeClubs[0];
      const evolvedUser = applyPostMatchEvolution(
        this.squads[userClubId],
        this.telemetryByUid,
        userWon
      );
      this.upgradeReport = evolvedUser.report;
      const nextSquads = { ...this.squads, [userClubId]: evolvedUser.updatedCards };
      for (let ti = 1; ti < this.activeClubs.length; ti++) {
        const cId = this.activeClubs[ti];
        const res = applyPostMatchEvolution(
          this.squads[cId],
          this.telemetryByUid,
          this.scores[ti] > this.scores[0]
        );
        nextSquads[cId] = res.updatedCards;
      }
      this.squads = nextSquads;
      saveAllSquads(this.squads);

      const winName = CLUBS[winnerClub].name;
      this.announce('BREAK', 'FULL TIME', `${winName} claims the match!`, winnerClub, 12.0);
      this.brain.publish('FULLTIME', 'FULL TIME', `Full time! ${winName} takes the win!`, winnerIdx, true);
      this.emitSnapshot();
    }
  }

  private stepSimulation(dt: number) {
    if (this.announcement && performance.now() > this.announcement.expiresAt) {
      this.announcement = null;
    }

    if (this.pickupCooldown > 0) this.pickupCooldown = Math.max(0, this.pickupCooldown - dt);
    if (this.crowdCheerTimer > 0) this.crowdCheerTimer = Math.max(0, this.crowdCheerTimer - dt);
    this.stadium.updateTurfMarks(dt);

    if (this.isChargingShot) {
      this.shotCharge = Math.min(1, this.shotCharge + dt * 1.15);
    }
    if (this.isChargingPass) {
      this.passCharge = Math.min(1, this.passCharge + dt * 1.35);
    }

    if (this.phase === 'PRE_MATCH' || this.phase === 'HALFTIME' || this.phase === 'FULLTIME') {
      return;
    }

    if (this.phase === 'INTRO') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.skipIntro();
      }
      return;
    }

    if (this.phase === 'KICKOFF') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'LIVE';
        this.restartKind = null;
        this.restartTeamIndex = null;
      }
      return;
    }

    if (this.phase === 'GOAL_CELEBRATION') {
      this.phaseTimer -= dt;
      this.stepBallPhysics(dt);
      this.replayRecordAccum += dt;
      if (this.replayRecordAccum >= 1 / 60) {
        this.replayRecordAccum = 0;
        this.recordReplaySnapshot();
      }
      for (const p of this.players) {
        p.animPhase += dt * 10;
        if (p.animAction === 'CELEBRATE_SLIDE') {
          const prevX = p.x;
          const prevZ = p.z;
          p.x += p.vx * dt;
          p.z += p.vz * dt;
          p.vx *= Math.pow(0.18, dt);
          p.vz *= Math.pow(0.18, dt);
          this.stadium.stampSlideTackleMark(prevX, prevZ, p.x, p.z);
        }
      }
      if (this.phaseTimer <= 0) {
        this.startReplay('NEXT_KICKOFF', this.lastTouchTeamIndex ?? 0);
      }
      return;
    }

    if (this.phase === 'OUT_OF_BOUNDS') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.executeAutomaticRestart();
      }
      return;
    }

    // LIVE MATCH TICK + Stoppage Time Check
    this.clockSeconds += dt;
    if (this.clockSeconds >= this.halfDurationSeconds) {
      if (this.stoppageMinutes === 0) {
        const totalFouls = this.stats.fouls.reduce((s, v) => s + v, 0);
        const totalGoals = this.scores.reduce((s, v) => s + v, 0);
        this.stoppageMinutes = Math.min(4, Math.max(1, 1 + Math.floor((totalFouls + totalGoals) / 2)));
        const extraSec = (this.stoppageMinutes / 45) * this.halfDurationSeconds;
        this.stoppageEndSeconds = this.halfDurationSeconds + Math.max(3, extraSec);
        this.announce(
          'HIGHLIGHT',
          `+${this.stoppageMinutes} MIN ADDED`,
          'Stoppage Time Board Up',
          null,
          2.2
        );
      }
      const ballInNeutral = Math.abs(this.ballX) < 34;
      if (this.clockSeconds >= this.stoppageEndSeconds && ballInNeutral) {
        this.finishHalfOrMatch();
        return;
      }
      if (this.clockSeconds >= this.stoppageEndSeconds + 4.5) {
        this.finishHalfOrMatch();
        return;
      }
    }

    if (this.ballOwnerTeamIndex !== null) {
      this.stats.possessionTicks[this.ballOwnerTeamIndex]++;
    } else if (this.lastTouchTeamIndex !== null) {
      this.stats.possessionTicks[this.lastTouchTeamIndex]++;
    }

    this.aiDecisionTimer -= dt;
    const runAiDecision = this.aiDecisionTimer <= 0;
    if (runAiDecision) {
      this.aiDecisionTimer = DIFFICULTY_TUNING[this.difficulty].reactionInterval;
    }

    const aiCtx: AiTacticalContext = {
      format: this.format,
      players: this.players,
      squadCardsByClub: this.squads,
      ballX: this.ballX,
      ballY: this.ballY,
      ballZ: this.ballZ,
      ballVx: this.ballVx,
      ballVz: this.ballVz,
      ballOwnerId: this.ballOwnerId,
      ballOwnerTeamIndex: this.ballOwnerTeamIndex,
      sideFlip: this.sideFlip,
      formationHome: this.formationHome,
      formationAway: this.formationAway,
      mentalityHome: this.mentalityHome,
      mentalityAway: this.mentalityAway,
      difficulty: this.difficulty,
      controlledPlayerId: this.controlledPlayerId,
      controlMode: this.controlMode,
      callForPassActive: this.callForPassActive,
    };

    const defRolesPerTeam = this.activeClubs.map((_, idx) =>
      assignDefensiveRoles(idx, aiCtx)
    );

    const owner = this.players.find((p) => p.id === this.ballOwnerId) || null;
    if (this.controlMode === 'PLAYER' && owner && owner.id === this.controlledPlayerId) {
      const mate = this.findAimedTeammate(owner);
      this.aimedTeammateId = mate ? mate.id : null;
    } else {
      this.aimedTeammateId = null;
    }

    for (const p of this.players) {
      if (p.kickTimer > 0) p.kickTimer = Math.max(0, p.kickTimer - dt);
      if (p.skillTimer > 0) p.skillTimer = Math.max(0, p.skillTimer - dt);
      if (p.skillCooldown > 0) p.skillCooldown = Math.max(0, p.skillCooldown - dt);
      if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
      if (p.actionTimer > 0) p.actionTimer = Math.max(0, p.actionTimer - dt);
      if (p.diveTimer > 0) {
        p.diveTimer = Math.max(0, p.diveTimer - dt);
        if (p.diveTimer === 0) p.diveDir = 0;
      }

      // Jump/header arc gravity settle
      if (p.y > 0 || p.animAction === 'HEADER') {
        if (p.actionTimer > 0.16) p.y = Math.min(0.68, p.y + dt * 3.8);
        else p.y = Math.max(0, p.y - dt * 4.2);
      }

      if (p.tackleTimer > 0) {
        const prevX = p.x;
        const prevZ = p.z;
        p.tackleTimer = Math.max(0, p.tackleTimer - dt);
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= Math.pow(0.06, dt);
        p.vz *= Math.pow(0.06, dt);
        this.stadium.stampSlideTackleMark(prevX, prevZ, p.x, p.z);
        this.checkTackleDispossessAndFouls(p);
        this.clampPlayerToPitch(p);
        continue;
      }

      if (p.skillTimer > 0) {
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= Math.pow(0.28, dt);
        p.vz *= Math.pow(0.28, dt);
        p.animPhase += dt * 16;
        this.clampPlayerToPitch(p);
        continue;
      }

      if (p.stunTimer > 0) {
        p.vx *= Math.pow(0.1, dt);
        p.vz *= Math.pow(0.1, dt);
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.animAction = 'STUMBLE';
        this.clampPlayerToPitch(p);
        continue;
      }

      const isHostHuman =
        this.controlMode === 'PLAYER' &&
        p.teamIndex === 0 &&
        p.id === this.controlledPlayerId;
      const isRemoteGuestHuman =
        this.campaignMode === 'MULTIPLAYER' &&
        !this.netGuestClient &&
        p.teamIndex === 1 &&
        p.id === this.guestControlledPlayerId;

      if (isHostHuman) {
        this.stepHumanPlayer(p, dt, false);
      } else if (isRemoteGuestHuman) {
        this.stepHumanPlayer(p, dt, true);
      } else {
        p.aimYawDelta = 0;
        p.aimFlowStrength = 0;
        p.kickWindup = 0;
        p.isJockeying = false;
        this.stepAiPlayer(p, dt, runAiDecision, aiCtx, defRolesPerTeam[p.teamIndex]);
      }
    }

    // Player-to-Player Sprite Interactions: Physical Shielding Duels & Separation
    this.resolvePlayerDuelsAndSeparation(dt);

    // Officials tracking play (Center Ref + 2 Touchline Linesmen)
    this.stepOfficials(dt);

    // Ball Update with Dynamic Spring-Tethered Dribble Lock Physics
    if (this.ballOwnerId !== null) {
      const carrier = this.players.find((p) => p.id === this.ballOwnerId);
      if (carrier) {
        const carrierSpeed = Math.hypot(carrier.vx, carrier.vz);
        const speedNorm = Math.min(1, carrierSpeed / SPRINT_SPEED);
        // Stride-synced dribble lead + subtle foot-to-foot lateral touch weave
        const touchLead =
          0.48 + speedNorm * 0.24 + Math.abs(Math.sin(carrier.animPhase)) * 0.10;
        const lateralTouch =
          carrierSpeed > 0.6 ? Math.sin(carrier.animPhase) * (0.08 + speedNorm * 0.06) : 0;
        const fx = Math.sin(carrier.facing);
        const fz = Math.cos(carrier.facing);
        const desiredBx = carrier.x + fx * touchLead + fz * lateralTouch;
        const desiredBz = carrier.z + fz * touchLead - fx * lateralTouch;
        const tetherAlpha = 1 - Math.exp(-26 * dt);
        this.ballX = THREE.MathUtils.lerp(this.ballX, desiredBx, tetherAlpha);
        this.ballZ = THREE.MathUtils.lerp(this.ballZ, desiredBz, tetherAlpha);
        this.ballY = BALL_RADIUS;
        this.ballVx = carrier.vx;
        this.ballVz = carrier.vz;
        this.ballVy = 0;
        this.ballSpinX = 0;
        this.ballSpinY = 0;
        this.ballSpinZ = 0;

        if (carrier.role === 'GK') {
          this.gkHoldTimer += dt;
          if (this.gkHoldTimer > 0.55) {
            this.gkHoldTimer = 0;
            const action = decideAiBallCarrierAction(carrier, aiCtx);
            if (action.type === 'PASS') {
              this.kickBallToward(
                carrier,
                action.targetX,
                action.targetZ,
                action.power,
                action.loft,
                0,
                false,
                false
              );
            }
          }
        }
      } else {
        this.ballOwnerId = null;
        this.ballOwnerTeamIndex = null;
      }
    } else {
      this.stepBallPhysics(dt);
      this.checkBallPickupAerialAndSaves();
    }

    // Advantage Rule Resolution
    if (this.advantageState && this.phase === 'LIVE') {
      this.advantageState.timer -= dt;
      if (
        this.ballOwnerTeamIndex !== null &&
        this.ballOwnerTeamIndex !== this.advantageState.fouledTeam
      ) {
        const adv = this.advantageState;
        this.advantageState = null;
        this.callFoulFreeKick(adv.fouledTeam, adv.foulX, adv.foulZ, adv.foulerName, false);
        return;
      } else if (this.advantageState.timer <= 0) {
        this.advantageState = null;
      }
    }

    this.replayRecordAccum += dt;
    if (this.replayRecordAccum >= 1 / 60) {
      this.replayRecordAccum = 0;
      this.recordReplaySnapshot();
    }
  }

  private resolvePlayerDuelsAndSeparation(dt: number) {
    for (let i = 0; i < this.players.length; i++) {
      this.players[i].isShielding = false;
    }

    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);

        // Shoulder-to-shoulder Physical Shielding Duel when opponent gets close to ball carrier
        if (
          dist < 1.25 &&
          a.teamIndex !== b.teamIndex &&
          (this.ballOwnerId === a.id || this.ballOwnerId === b.id) &&
          a.stunTimer <= 0 &&
          b.stunTimer <= 0
        ) {
          const carrier = this.ballOwnerId === a.id ? a : b;
          const challenger = carrier === a ? b : a;
          carrier.isShielding = true;
          if (carrier.actionTimer <= 0) carrier.animAction = 'SHIELD';

          const carrierStrength =
            carrier.attributes.physical + (carrier.skills.includes('PHYSICAL_SHIELD') ? 14 : 0);
          const challengerStrength = challenger.attributes.physical;

          if (Math.random() < dt * 2.2) {
            if (carrierStrength >= challengerStrength - 4) {
              // Carrier fends off challenger cleanly
              challenger.vx += (challenger.x - carrier.x) * 3.5;
              challenger.vz += (challenger.z - carrier.z) * 3.5;
              challenger.stunTimer = 0.24;
              const tel = this.telemetryByUid[carrier.uid];
              if (tel) tel.duelsWon++;
            } else {
              // Strong defender nudges carrier off ball
              this.ballOwnerId = challenger.id;
              this.ballOwnerTeamIndex = challenger.teamIndex;
              this.lastTouchTeamIndex = challenger.teamIndex;
              this.lastTouchPlayerUid = challenger.uid;
              carrier.stunTimer = 0.35;
              this.stats.tackles[challenger.teamIndex]++;
              const tel = this.telemetryByUid[challenger.uid];
              if (tel) tel.duelsWon++;
            }
          }
        }

        const minDist = PLAYER_RADIUS * 2;
        if (dist > 0.001 && dist < minDist) {
          const push = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
        }
      }
    }
  }

  private stepOfficials(dt: number) {
    // 1. Center Referee patrolling diagonal channel
    const desiredX = THREE.MathUtils.clamp(this.ballX * 0.62 - 6.0, -PITCH_HALF_X + 4, PITCH_HALF_X - 4);
    const desiredZ = THREE.MathUtils.clamp(this.ballZ * 0.62 - 9.0, -PITCH_HALF_Z + 3, PITCH_HALF_Z - 3);
    const dx = desiredX - this.refereeState.x;
    const dz = desiredZ - this.refereeState.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.4) {
      const sp = Math.min(6.4, dist * 2.1);
      this.refereeState.vx = (dx / dist) * sp;
      this.refereeState.vz = (dz / dist) * sp;
      this.refereeState.x += this.refereeState.vx * dt;
      this.refereeState.z += this.refereeState.vz * dt;
      this.refereeState.animPhase += dt * sp * 1.4;
    } else {
      this.refereeState.vx *= 0.85;
      this.refereeState.vz *= 0.85;
    }
    this.refereeState.facing = this.lerpAngle(
      this.refereeState.facing,
      Math.atan2(this.ballX - this.refereeState.x, this.ballZ - this.refereeState.z),
      1 - Math.exp(-8 * dt)
    );

    // 2. North & South Touchline Linesmen with flags tracking offside line / ball
    if (this.linesmanNorthState.flagUpTimer > 0) {
      this.linesmanNorthState.flagUpTimer = Math.max(0, this.linesmanNorthState.flagUpTimer - dt);
    }
    if (this.linesmanSouthState.flagUpTimer > 0) {
      this.linesmanSouthState.flagUpTimer = Math.max(0, this.linesmanSouthState.flagUpTimer - dt);
    }
    const trackLinesman = (
      ls: typeof this.linesmanNorthState,
      targetX: number,
      faceZ: number
    ) => {
      const lx = THREE.MathUtils.clamp(targetX, -PITCH_HALF_X + 2, PITCH_HALF_X - 2);
      const ldx = lx - ls.x;
      if (Math.abs(ldx) > 0.25) {
        const lsp = Math.min(6.8, Math.abs(ldx) * 2.5) * Math.sign(ldx);
        ls.vx = lsp;
        ls.x += lsp * dt;
        ls.animPhase += dt * Math.abs(lsp) * 1.45;
      } else {
        ls.vx *= 0.85;
      }
      ls.facing = this.lerpAngle(ls.facing, faceZ, 1 - Math.exp(-8 * dt));
    };

    trackLinesman(this.linesmanNorthState, Math.min(PITCH_HALF_X - 3, Math.max(0, this.ballX)), 0);
    trackLinesman(this.linesmanSouthState, Math.max(-PITCH_HALF_X + 3, Math.min(0, this.ballX)), Math.PI);
  }

  private stepHumanPlayer(p: SoccerPlayerState, dt: number, isRemoteGuest = false) {
    const input = isRemoteGuest
      ? (() => {
          const lx = this.remoteGuestInput.leftX;
          const ly = this.remoteGuestInput.leftY;
          const m = Math.min(1, Math.hypot(lx, ly));
          if (m < 0.08) return { mx: 0, mz: 0, mag: 0, sprint: false };
          const w = this.screenVecToWorld(lx / m, ly / m);
          return { mx: w.wx, mz: w.wz, mag: m, sprint: m >= 0.8 };
        })()
      : this.getCameraAlignedInput();
    const { mx, mz, mag, sprint } = input;

    const pullX = isRemoteGuest ? this.remoteGuestInput.pullX : this.rightPullX;
    const pullY = isRemoteGuest ? this.remoteGuestInput.pullY : this.rightPullY;
    const pullMag = Math.min(1, Math.hypot(pullX, pullY));
    const stickDirX = isRemoteGuest ? this.remoteGuestInput.dirX : this.rightStickDirX;
    const stickDirY = isRemoteGuest ? this.remoteGuestInput.dirY : this.rightStickDirY;
    const hasRightVector = Math.hypot(stickDirX, stickDirY) > 0.1;

    const moving = mag > 0.08;
    p.isSprinting = moving && sprint && p.stamina > 0.06;
    p.isJockeying = this.ballOwnerId !== p.id && moving && mag < 0.48;
    p.callingForPass = !isRemoteGuest && this.callForPassActive && this.ballOwnerId !== p.id;

    if (p.isSprinting) {
      p.stamina = Math.max(0, p.stamina - dt * 0.22);
    } else {
      p.stamina = Math.min(1, p.stamina + dt * (moving ? 0.12 : 0.24));
    }

    const paceBonus = 0.90 + (p.attributes.pace / 100) * 0.15;
    const dribbleAgility = 0.92 + (p.attributes.dribbling / 100) * 0.14;
    const topSpeed =
      (p.isSprinting
        ? SPRINT_SPEED
        : JOG_SPEED * (0.45 + 0.55 * Math.min(1, mag / 0.8))) * paceBonus;
    const maxSpeed =
      this.ballOwnerId === p.id ? topSpeed * DRIBBLE_SPEED_FACTOR : topSpeed;

    let aimDirX = mx;
    let aimDirZ = mz;

    // Right Thumbstick Directional Vector & Body Flow Alignment:
    // Smoothly redirects athletic hip/shoulder flow & dribble tangent toward the maintained right-stick vector
    let flowStrength = 0;
    let desiredAimAngle = p.facing;
    if (hasRightVector && pullMag > 0.12) {
      const worldAim = this.screenVecToWorld(stickDirX, stickDirY);
      desiredAimAngle = Math.atan2(worldAim.wx, worldAim.wz);
      flowStrength = Math.min(1, (pullMag - 0.12) / 0.72);
      if (this.ballOwnerId === p.id && moving) {
        const flowBlend = flowStrength * 0.48;
        aimDirX = mx * (1 - flowBlend) + worldAim.wx * flowBlend;
        aimDirZ = mz * (1 - flowBlend) + worldAim.wz * flowBlend;
        const n = Math.max(0.01, Math.hypot(aimDirX, aimDirZ));
        aimDirX /= n;
        aimDirZ /= n;
      } else if (!moving && this.ballOwnerId === p.id) {
        // Slowly pivot stance around ball in the maintained right-stick direction
        aimDirX = worldAim.wx;
        aimDirZ = worldAim.wz;
      }
    }

    // Magnetic Pass Reception Lock Assist when receiving a loose ball
    if (this.ballOwnerId === null && this.phase === 'LIVE') {
      const futureBx = this.ballX + this.ballVx * 0.26;
      const futureBz = this.ballZ + this.ballVz * 0.26;
      const distToBall = Math.hypot(futureBx - p.x, futureBz - p.z);
      if (distToBall < 5.2 && distToBall > 0.15) {
        const bx = (futureBx - p.x) / distToBall;
        const bz = (futureBz - p.z) / distToBall;
        if (!moving) {
          aimDirX = bx;
          aimDirZ = bz;
        } else if (mx * bx + mz * bz > 0.42) {
          aimDirX = mx * 0.65 + bx * 0.35;
          aimDirZ = mz * 0.65 + bz * 0.35;
          const n = Math.max(0.01, Math.hypot(aimDirX, aimDirZ));
          aimDirX /= n;
          aimDirZ /= n;
        }
      }
    }

    const effectiveMove = moving || (this.ballOwnerId === null && Math.hypot(aimDirX, aimDirZ) > 0.5);
    const targetVx = effectiveMove ? aimDirX * (moving ? maxSpeed : JOG_SPEED * 0.85) : 0;
    const targetVz = effectiveMove ? aimDirZ * (moving ? maxSpeed : JOG_SPEED * 0.85) : 0;

    // Detect sharp direction cutbacks for agile pivot grip
    const curSp = Math.hypot(p.vx, p.vz);
    const isCuttingBack =
      curSp > 3.0 && effectiveMove && (p.vx * aimDirX + p.vz * aimDirZ) / curSp < -0.25;
    const accelRate = (isCuttingBack ? 18.5 : 13.0) * dribbleAgility;
    const accel = 1 - Math.exp(-accelRate * dt);
    p.vx += (targetVx - p.vx) * accel;
    p.vz += (targetVz - p.vz) * accel;

    p.x += p.vx * dt;
    p.z += p.vz * dt;
    if (effectiveMove) {
      const desiredAngle = p.isJockeying
        ? Math.atan2(this.ballX - p.x, this.ballZ - p.z)
        : flowStrength > 0.35 && this.ballOwnerId === p.id
        ? this.lerpAngle(Math.atan2(aimDirX, aimDirZ), desiredAimAngle, flowStrength * 0.65)
        : Math.atan2(aimDirX, aimDirZ);
      p.facing = this.lerpAngle(p.facing, desiredAngle, 1 - Math.exp(-15 * dt));
      p.animPhase += dt * Math.hypot(p.vx, p.vz) * 1.45;
    } else if (flowStrength > 0.15) {
      p.facing = this.lerpAngle(p.facing, desiredAimAngle, 1 - Math.exp(-10 * dt));
    }

    // Signed body torsion offset between torso facing & right-stick kick flow direction
    if (hasRightVector && flowStrength > 0.05) {
      let diff = desiredAimAngle - p.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.aimYawDelta = THREE.MathUtils.clamp(diff, -1.1, 1.1);
      p.aimFlowStrength = flowStrength;
    } else {
      p.aimYawDelta *= Math.pow(0.08, dt);
      p.aimFlowStrength *= Math.pow(0.08, dt);
    }

    if (p.actionTimer <= 0) {
      p.animAction = p.isShielding
        ? 'SHIELD'
        : p.callingForPass
        ? 'CALL_PASS'
        : p.isJockeying
        ? 'JOCKEY'
        : p.isSprinting
        ? 'SPRINT'
        : moving
        ? 'RUN'
        : 'IDLE';
    }

    p.kickWindup =
      this.ballOwnerId === p.id && pullMag > 0.14 ? pullMag : 0;
    p.aiIntent = this.ballOwnerId === p.id ? 'DRIBBLE' : p.isJockeying ? 'JOCKEY' : 'USER';
    this.clampPlayerToPitch(p);
  }

  private stepAiPlayer(
    p: SoccerPlayerState,
    dt: number,
    runDecision: boolean,
    aiCtx: AiTacticalContext,
    defRoles: { presserId: number | null; shadowId: number | null; secondCoverId: number | null }
  ) {
    const tuning = DIFFICULTY_TUNING[this.difficulty];
    const hasBall = this.ballOwnerId === p.id;
    const paceBonus = 0.90 + (p.attributes.pace / 100) * 0.14;
    p.callingForPass = false;

    if (p.role === 'GK') {
      const ownGoal = getOwnGoalForTeam(p.teamIndex, this.format, this.sideFlip);
      const isHorizGoal = Math.abs(ownGoal.inwardX) > 0.5;
      const gkReactBoost = p.skills.includes('SWEEPER_KEEPER') ? 1.12 : 1.0;

      if (this.ballOwnerId === null && p.diveTimer <= 0) {
        if (isHorizGoal && this.ballVx * -ownGoal.inwardX > 5.5) {
          const timeToLine = (ownGoal.x - this.ballX) / this.ballVx;
          if (timeToLine > 0.04 && timeToLine < 0.85) {
            const predZ = this.ballZ + this.ballVz * timeToLine;
            if (Math.abs(predZ) < GOAL_HALF_WIDTH + 1.8) {
              const dz = predZ - p.z;
              if (Math.abs(dz) > 0.45) {
                p.diveDir = Math.sign(dz);
                p.diveTimer = 0.46;
                p.animAction = 'GK_DIVE';
                p.actionTimer = 0.46;
                p.vx = 0;
                p.vz = p.diveDir * 11.4 * tuning.gkReactionSpeed * gkReactBoost;
                p.aiIntent = 'DIVE';
              }
            }
          }
        } else if (!isHorizGoal && this.ballVz * -ownGoal.inwardZ > 5.5) {
          const timeToLine = (ownGoal.z - this.ballZ) / this.ballVz;
          if (timeToLine > 0.04 && timeToLine < 0.85) {
            const predX = this.ballX + this.ballVx * timeToLine;
            if (Math.abs(predX) < GOAL_HALF_WIDTH + 1.8) {
              const dx = predX - p.x;
              if (Math.abs(dx) > 0.45) {
                p.diveDir = Math.sign(dx);
                p.diveTimer = 0.46;
                p.animAction = 'GK_DIVE';
                p.actionTimer = 0.46;
                p.vx = p.diveDir * 11.4 * tuning.gkReactionSpeed * gkReactBoost;
                p.vz = 0;
                p.aiIntent = 'DIVE';
              }
            }
          }
        }
      }

      if (p.diveTimer > 0) {
        const prevX = p.x;
        const prevZ = p.z;
        p.x = Math.max(-PITCH_HALF_X, Math.min(PITCH_HALF_X, p.x + p.vx * dt));
        p.z = Math.max(-PITCH_HALF_Z, Math.min(PITCH_HALF_Z, p.z + p.vz * dt));
        this.stadium.stampSlideTackleMark(prevX, prevZ, p.x, p.z);
        return;
      }

      const anchor = computeFormationAnchor(p, aiCtx);
      const ballDistToGoal = Math.hypot(this.ballX - ownGoal.x, this.ballZ - ownGoal.z);
      if (this.ballOwnerId === null && ballDistToGoal < 9.5) {
        p.targetX = this.ballX;
        p.targetZ = this.ballZ;
      } else {
        p.targetX = anchor.x;
        p.targetZ = anchor.z;
      }

      const dx = p.targetX - p.x;
      const dz = p.targetZ - p.z;
      const dist = Math.hypot(dx, dz);
      const speed = GK_SPEED * tuning.gkReactionSpeed * gkReactBoost;
      if (dist > 0.12) {
        p.vx = (dx / dist) * Math.min(speed, dist * 5.5);
        p.vz = (dz / dist) * Math.min(speed, dist * 5.5);
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.animPhase += dt * Math.hypot(p.vx, p.vz) * 1.4;
        if (p.actionTimer <= 0) p.animAction = 'JOCKEY';
      } else {
        p.vx = 0;
        p.vz = 0;
        if (p.actionTimer <= 0) p.animAction = 'IDLE';
      }
      p.facing = Math.atan2(this.ballX - p.x, this.ballZ - p.z);
      p.aiIntent = 'GK_ANGLE';
      return;
    }

    if (hasBall) {
      if (runDecision || p.aiIntent === 'HOLD') {
        const decision = decideAiBallCarrierAction(p, aiCtx);
        if (decision.type === 'SHOOT') {
          this.kickBallToward(
            p,
            decision.targetX,
            decision.targetZ,
            decision.power,
            decision.loft,
            decision.curl,
            true,
            false
          );
          return;
        } else if (decision.type === 'CROSS') {
          this.kickBallToward(
            p,
            decision.targetX,
            decision.targetZ,
            decision.power,
            decision.loft,
            decision.curl,
            false,
            false
          );
          return;
        } else if (decision.type === 'PASS') {
          this.kickBallToward(
            p,
            decision.targetX,
            decision.targetZ,
            decision.power,
            decision.loft,
            0,
            false,
            false
          );
          return;
        } else {
          p.targetX = p.x + decision.moveX * 5;
          p.targetZ = p.z + decision.moveZ * 5;
          p.isSprinting = decision.sprint;
          p.aiIntent = 'DRIBBLE';
        }
      }

      const dx = p.targetX - p.x;
      const dz = p.targetZ - p.z;
      const dist = Math.max(0.01, Math.hypot(dx, dz));
      const speed =
        (p.isSprinting ? SPRINT_SPEED : JOG_SPEED) *
        DRIBBLE_SPEED_FACTOR *
        tuning.aiSpeedScale *
        paceBonus;
      p.vx += ((dx / dist) * speed - p.vx) * (1 - Math.exp(-10 * dt));
      p.vz += ((dz / dist) * speed - p.vz) * (1 - Math.exp(-10 * dt));
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.facing = this.lerpAngle(p.facing, Math.atan2(p.vx, p.vz), 1 - Math.exp(-12 * dt));
      p.animPhase += dt * Math.hypot(p.vx, p.vz) * 1.45;
      if (p.actionTimer <= 0) p.animAction = p.isSprinting ? 'SPRINT' : 'RUN';
      this.clampPlayerToPitch(p);
      return;
    }

    let desireSprint = false;
    if (this.ballOwnerId === null) {
      if (defRoles.presserId === p.id) {
        p.targetX = this.ballX + this.ballVx * 0.24;
        p.targetZ = this.ballZ + this.ballVz * 0.24;
        p.aiIntent = 'CHASE';
        desireSprint = true;
      } else {
        const anchor = computeFormationAnchor(p, aiCtx);
        p.targetX = anchor.x;
        p.targetZ = anchor.z;
        p.aiIntent = 'SHAPE';
      }
    } else if (this.ballOwnerTeamIndex !== p.teamIndex) {
      if (defRoles.presserId === p.id) {
        p.targetX = this.ballX;
        p.targetZ = this.ballZ;
        p.aiIntent = 'PRESS';
        desireSprint = true;

        const distToBall = Math.hypot(this.ballX - p.x, this.ballZ - p.z);
        if (
          distToBall < 1.85 &&
          p.tackleCooldown <= 0 &&
          Math.random() < 0.08 * tuning.pressAggression
        ) {
          this.performTackleLunge(p, false);
          return;
        }
      } else if (defRoles.shadowId === p.id || defRoles.secondCoverId === p.id) {
        const ownGoal = getOwnGoalForTeam(p.teamIndex, this.format, this.sideFlip);
        const w = defRoles.shadowId === p.id ? 0.65 : 0.45;
        p.targetX = this.ballX * w + ownGoal.x * (1 - w);
        p.targetZ = this.ballZ * w + ownGoal.z * (1 - w);
        p.aiIntent = 'COVER';
        p.isJockeying = true;
        desireSprint = Math.hypot(p.targetX - p.x, p.targetZ - p.z) > 6.5;
      } else {
        const anchor = computeFormationAnchor(p, aiCtx);
        p.targetX = anchor.x;
        p.targetZ = anchor.z;
        p.aiIntent = 'LINE';
      }
    } else {
      const anchor = computeFormationAnchor(p, aiCtx);
      p.targetX = anchor.x;
      p.targetZ = anchor.z;
      p.aiIntent = 'SUPPORT';
      desireSprint = p.role === 'FWD' && Math.hypot(p.targetX - p.x, p.targetZ - p.z) > 6.0;
      if (p.role === 'FWD' && Math.hypot(this.ballX - p.x, this.ballZ - p.z) > 10) {
        p.callingForPass = true;
      }
    }

    p.isSprinting = desireSprint && p.stamina > 0.1;
    if (p.isSprinting) p.stamina = Math.max(0, p.stamina - dt * 0.20);
    else p.stamina = Math.min(1, p.stamina + dt * 0.18);

    const dx = p.targetX - p.x;
    const dz = p.targetZ - p.z;
    const dist = Math.hypot(dx, dz);
    const maxSpeed =
      (p.isSprinting ? SPRINT_SPEED : JOG_SPEED) * tuning.aiSpeedScale * paceBonus;

    if (dist > 0.25) {
      const desiredSpeed = Math.min(maxSpeed, dist * 3.8);
      const tvx = (dx / dist) * desiredSpeed;
      const tvz = (dz / dist) * desiredSpeed;
      const accel = 1 - Math.exp(-9.5 * dt);
      p.vx += (tvx - p.vx) * accel;
      p.vz += (tvz - p.vz) * accel;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (Math.hypot(p.vx, p.vz) > 0.4) {
        p.facing = this.lerpAngle(p.facing, Math.atan2(p.vx, p.vz), 1 - Math.exp(-12 * dt));
      }
      p.animPhase += dt * Math.hypot(p.vx, p.vz) * 1.45;
      if (p.actionTimer <= 0) {
        p.animAction = p.callingForPass
          ? 'CALL_PASS'
          : p.isJockeying
          ? 'JOCKEY'
          : p.isSprinting
          ? 'SPRINT'
          : 'RUN';
      }
    } else {
      p.vx *= Math.pow(0.05, dt);
      p.vz *= Math.pow(0.05, dt);
      p.facing = this.lerpAngle(
        p.facing,
        Math.atan2(this.ballX - p.x, this.ballZ - p.z),
        1 - Math.exp(-8 * dt)
      );
      if (p.actionTimer <= 0) {
        p.animAction = p.callingForPass ? 'CALL_PASS' : 'IDLE';
      }
    }

    this.clampPlayerToPitch(p);
  }

  private checkTackleDispossessAndFouls(tackler: SoccerPlayerState) {
    const ballDist = Math.hypot(this.ballX - tackler.x, this.ballZ - tackler.z);

    // 1. Clean tackle on ball
    if (ballDist < PLAYER_RADIUS + BALL_RADIUS + 0.42 && this.ballY < 1.1) {
      if (this.ballOwnerId !== null && this.ballOwnerTeamIndex !== tackler.teamIndex) {
        const victim = this.players.find((p) => p.id === this.ballOwnerId);
        if (victim) {
          victim.stunTimer = 0.65;
          victim.animAction = 'STUMBLE';
          victim.actionTimer = 0.65;
        }
        this.stats.tackles[tackler.teamIndex]++;
        const tel = this.telemetryByUid[tackler.uid];
        if (tel) tel.tacklesWon++;
        if (tackler.teamIndex === 0) this.addMomentum(14);
        this.brain.publish(
          'TACKLE',
          'WINNING CHALLENGE',
          `Crisp tackle by ${tackler.name} (#${tackler.jersey})!`,
          tackler.teamIndex,
          false
        );
      }
      this.ballOwnerId = tackler.id;
      this.ballOwnerTeamIndex = tackler.teamIndex;
      this.lastTouchTeamIndex = tackler.teamIndex;
      this.lastTouchPlayerUid = tackler.uid;
      this.shotInFlightTeamIndex = null;
      this.hyperShotActive = false;
      this.gkHoldTimer = 0;
      if (this.controlMode === 'PLAYER' && tackler.teamIndex === 0 && tackler.role !== 'GK') {
        this.controlledPlayerId = tackler.id;
      }
      return;
    }

    // 2. Late lunge foul detection + Play-On Advantage Rule
    if (this.format === 'CUP_2V2' && this.phase === 'LIVE' && ballDist > 1.25) {
      for (const victim of this.players) {
        if (victim.teamIndex === tackler.teamIndex || victim.stunTimer > 0) continue;
        const dOpp = Math.hypot(victim.x - tackler.x, victim.z - tackler.z);
        if (dOpp < 0.72) {
          victim.stunTimer = 0.78;
          victim.animAction = 'STUMBLE';
          victim.actionTimer = 0.78;
          tackler.tackleTimer = 0;
          this.stats.fouls[tackler.teamIndex]++;

          // Check Play-On Advantage: victim's teammate already possesses or is closest forward within 6m
          const mateNearBall = this.players.some(
            (m) =>
              m.teamIndex === victim.teamIndex &&
              m.id !== victim.id &&
              Math.hypot(m.x - this.ballX, m.z - this.ballZ) < 6.2
          );
          if (
            (this.ballOwnerTeamIndex === victim.teamIndex || mateNearBall) &&
            !this.advantageState
          ) {
            this.advantageState = {
              fouledTeam: victim.teamIndex,
              foulX: victim.x,
              foulZ: victim.z,
              timer: 2.6,
              foulerName: `${tackler.name} (#${tackler.jersey})`,
            };
            const club = CLUBS[this.activeClubs[victim.teamIndex]];
            this.announce(
              'HIGHLIGHT',
              'ADVANTAGE · PLAY ON',
              `Referee allows ${club.name} to continue the attack`,
              club.id,
              1.6
            );
            return;
          }

          const isBooking = Math.random() < 0.42;
          if (isBooking) this.stats.yellowCards[tackler.teamIndex]++;
          this.callFoulFreeKick(
            victim.teamIndex,
            victim.x,
            victim.z,
            `${tackler.name} (#${tackler.jersey})`,
            isBooking
          );
          return;
        }
      }
    }
  }

  private callFoulFreeKick(
    beneficiaryTeam: number,
    foulX: number,
    foulZ: number,
    foulerLabel: string,
    isBooking: boolean
  ) {
    this.phase = 'OUT_OF_BOUNDS';
    this.phaseTimer = 1.25;
    this.restartKind = 'FREE_KICK';
    this.restartTeamIndex = beneficiaryTeam;
    this.restartX = foulX;
    this.restartZ = foulZ;
    this.ballOwnerId = null;
    this.ballOwnerTeamIndex = null;
    this.ballX = foulX;
    this.ballZ = foulZ;
    this.ballY = BALL_RADIUS;
    this.ballVx = 0;
    this.ballVy = 0;
    this.ballVz = 0;

    this.sound.playWhistle('DOUBLE');
    const offenderTeam = 1 - beneficiaryTeam;
    const club = CLUBS[this.activeClubs[offenderTeam]];
    this.announce(
      isBooking ? 'CARD' : 'HIGHLIGHT',
      isBooking ? 'YELLOW CARD · FREE KICK' : 'FOUL · FREE KICK',
      `${foulerLabel} penalized by Referee`,
      club.id,
      1.8
    );
    this.brain.publish(
      'FOUL',
      isBooking ? 'YELLOW CARD' : 'FREE KICK',
      `Referee blows for a free kick after challenge by ${foulerLabel}.`,
      beneficiaryTeam,
      true
    );
    this.emitSnapshot();
  }

  private stepBallPhysics(dt: number) {
    const horizSpeed = Math.hypot(this.ballVx, this.ballVz);
    if (this.ballY > BALL_RADIUS + 0.05) {
      // 1. Sidespin Banana Curl + Spiral Cycle (ballSpinY)
      if (Math.abs(this.ballSpinY) > 0.01) {
        const curlAccel = this.ballSpinY * 0.28;
        this.ballVx += -this.ballVz * curlAccel * dt;
        this.ballVz += this.ballVx * curlAccel * dt;
        this.ballSpinY *= Math.pow(0.58, dt);
      }
      // 2. Topspin Dip / Backspin Float Magnus Lift (ballSpinX)
      if (Math.abs(this.ballSpinX) > 0.01) {
        this.ballVy -= this.ballSpinX * horizSpeed * 0.055 * dt;
        this.ballSpinX *= Math.pow(0.68, dt);
      }
      this.ballSpinZ *= Math.pow(0.65, dt);

      // Subtle aerodynamic spin-cycle trail particles on heavy curlers / topspin dips
      if (Math.hypot(this.ballSpinX, this.ballSpinY) > 1.25 && horizSpeed > 12) {
        this.spinTrailAccum += dt;
        if (this.spinTrailAccum >= 0.032) {
          this.spinTrailAccum = 0;
          this.spawnParticles(
            this.ballX,
            this.ballY,
            this.ballZ,
            1,
            this.ballSpinX < -0.5 ? 0x22d3ee : 0xfacc15,
            0.9
          );
        }
      }
    }

    this.ballVy += GRAVITY * dt;
    this.ballX += this.ballVx * dt;
    this.ballY += this.ballVy * dt;
    this.ballZ += this.ballVz * dt;

    if (this.hyperShotActive && Math.hypot(this.ballVx, this.ballVz) > 18) {
      this.spawnParticles(this.ballX, this.ballY, this.ballZ, 2, 0xfacc15, 1.4);
    }

    if (this.ballY <= BALL_RADIUS) {
      this.ballY = BALL_RADIUS;
      this.ballVy = this.ballVy < -1.1 ? -this.ballVy * 0.56 : 0;
      // Topspin skips forward fast; Backspin checks & bites into the turf!
      const spinGroundFactor =
        this.ballSpinX < -0.4 ? 0.84 : this.ballSpinX > 0.6 ? 1.04 : 1.0;
      const grassDrag = Math.pow(0.42, dt) * spinGroundFactor;
      this.ballVx *= grassDrag;
      this.ballVz *= grassDrag;
      this.ballSpinX *= 0.45;
      this.ballSpinY *= 0.72;
      this.hyperShotActive = false;
    } else {
      const airDrag = Math.pow(0.80, dt);
      this.ballVx *= airDrag;
      this.ballVz *= airDrag;
    }

    // Continuous Smart Goal Net Mesh Physics & Elastic Rebound (side netting, roof & back net)
    const activeGoals =
      this.format === 'QUAD_4WAY'
        ? [this.stadium.goalLeft, this.stadium.goalRight, this.stadium.goalNorth, this.stadium.goalSouth]
        : [this.stadium.goalLeft, this.stadium.goalRight];
    for (const g of activeGoals) {
      const fb = updateSmartGoalNet(
        g,
        dt,
        this.ballX,
        this.ballY,
        this.ballZ,
        this.ballVx,
        this.ballVy,
        this.ballVz
      );
      if (fb.hit) {
        this.ballVx = fb.dampVx;
        this.ballVy = fb.dampVy;
        this.ballVz = fb.dampVz;
      }
    }

    for (const side of [-1, 1] as const) {
      const gx = side * PITCH_HALF_X;
      for (const pz of [-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH]) {
        if (this.ballY < GOAL_HEIGHT + BALL_RADIUS) {
          const dx = this.ballX - gx;
          const dz = this.ballZ - pz;
          const d = Math.hypot(dx, dz);
          const hitDist = BALL_RADIUS + POST_RADIUS;
          if (d < hitDist && d > 0.001) {
            const nx = dx / d;
            const nz = dz / d;
            this.ballX = gx + nx * hitDist;
            this.ballZ = pz + nz * hitDist;
            const dot = this.ballVx * nx + this.ballVz * nz;
            if (dot < 0) {
              this.ballVx -= 1.8 * dot * nx;
              this.ballVz -= 1.8 * dot * nz;
              this.sound.playPostClang();
              this.sound.playCrowdReaction('NEAR_MISS');
              this.crowdAi.triggerNearMissGasp();
              this.brain.publish('WOODWORK', 'OFF THE POST', 'Inches away from a goal!', null, true);
            }
          }
        }
      }
    }

    if (this.format === 'QUAD_4WAY') {
      for (const side of [-1, 1] as const) {
        const gz = side * PITCH_HALF_Z;
        for (const px of [-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH]) {
          if (this.ballY < GOAL_HEIGHT + BALL_RADIUS) {
            const dx = this.ballX - px;
            const dz = this.ballZ - gz;
            const d = Math.hypot(dx, dz);
            const hitDist = BALL_RADIUS + POST_RADIUS;
            if (d < hitDist && d > 0.001) {
              const nx = dx / d;
              const nz = dz / d;
              this.ballX = px + nx * hitDist;
              this.ballZ = gz + nz * hitDist;
              const dot = this.ballVx * nx + this.ballVz * nz;
              if (dot < 0) {
                this.ballVx -= 1.8 * dot * nx;
                this.ballVz -= 1.8 * dot * nz;
                this.sound.playPostClang();
                this.sound.playCrowdReaction('NEAR_MISS');
                this.crowdAi.triggerNearMissGasp();
              }
            }
          }
        }
      }
    }

    if (this.phase === 'GOAL_CELEBRATION') {
      if (Math.abs(this.ballX) > PITCH_HALF_X + GOAL_DEPTH - BALL_RADIUS) {
        this.ballX = Math.sign(this.ballX) * (PITCH_HALF_X + GOAL_DEPTH - BALL_RADIUS);
        this.ballVx *= -0.25;
      }
      if (Math.abs(this.ballZ) > PITCH_HALF_Z + GOAL_DEPTH - BALL_RADIUS) {
        this.ballZ = Math.sign(this.ballZ) * (PITCH_HALF_Z + GOAL_DEPTH - BALL_RADIUS);
        this.ballVz *= -0.25;
      }
      return;
    }

    if (this.phase !== 'LIVE') return;

    if (Math.abs(this.ballX) > PITCH_HALF_X + BALL_RADIUS * 0.45) {
      const side = Math.sign(this.ballX) as -1 | 1;
      const insidePosts = Math.abs(this.ballZ) < GOAL_HALF_WIDTH - POST_RADIUS;
      const underBar = this.ballY < GOAL_HEIGHT - POST_RADIUS;

      if (insidePosts && underBar) {
        let concedingTeamIndex = 1;
        let scoringTeamIndex = 0;
        if (this.format === 'QUAD_4WAY') {
          concedingTeamIndex = side === -1 ? 0 : 1;
          scoringTeamIndex =
            this.lastTouchTeamIndex !== null && this.lastTouchTeamIndex !== concedingTeamIndex
              ? this.lastTouchTeamIndex
              : 1 - concedingTeamIndex;
        } else {
          scoringTeamIndex = side * this.sideFlip === 1 ? 0 : 1;
          concedingTeamIndex = 1 - scoringTeamIndex;
        }
        const goalObj = side === -1 ? this.stadium.goalLeft : this.stadium.goalRight;
        this.triggerGoalScored(scoringTeamIndex, concedingTeamIndex, goalObj, this.ballZ);
        return;
      }

      if (this.format === 'QUAD_4WAY') {
        this.ballX = side * (PITCH_HALF_X - BALL_RADIUS * 0.6);
        this.ballVx = -this.ballVx * 0.68;
        return;
      }

      const defendingTeamIdx = side * this.sideFlip === 1 ? 1 : 0;
      const attackingTeamIdx = 1 - defendingTeamIdx;
      this.phase = 'OUT_OF_BOUNDS';
      this.phaseTimer = 0.95;
      this.isChargingPass = false;
      this.isChargingShot = false;
      this.rightPullMag = 0;

      if (this.lastTouchTeamIndex === defendingTeamIdx) {
        this.restartKind = 'CORNER_KICK';
        this.restartTeamIndex = attackingTeamIdx;
        this.restartX = side * (PITCH_HALF_X - 0.6);
        this.restartZ = (this.ballZ >= 0 ? 1 : -1) * (PITCH_HALF_Z - 0.6);
        this.stats.corners[attackingTeamIdx]++;
        const club = CLUBS[this.activeClubs[attackingTeamIdx]];
        this.announce('HIGHLIGHT', 'CORNER KICK', `${club.name} Corner`, club.id, 1.3);
      } else {
        this.restartKind = 'GOAL_KICK';
        this.restartTeamIndex = defendingTeamIdx;
        this.restartX = side * (PITCH_HALF_X - 5.2);
        this.restartZ = Math.sign(this.ballZ || 1) * 4.0;
        const club = CLUBS[this.activeClubs[defendingTeamIdx]];
        this.announce('HIGHLIGHT', 'GOAL KICK', `${club.name} Goal Kick`, club.id, 1.3);
      }
      this.sound.playWhistle('SHORT');
      this.emitSnapshot();
      return;
    }

    if (Math.abs(this.ballZ) > PITCH_HALF_Z + BALL_RADIUS * 0.45) {
      const zSide = Math.sign(this.ballZ) as -1 | 1;
      if (this.format === 'QUAD_4WAY') {
        const insidePosts = Math.abs(this.ballX) < GOAL_HALF_WIDTH - POST_RADIUS;
        const underBar = this.ballY < GOAL_HEIGHT - POST_RADIUS;
        if (insidePosts && underBar) {
          const concedingTeamIndex = zSide === -1 ? 2 : 3;
          const scoringTeamIndex =
            this.lastTouchTeamIndex !== null && this.lastTouchTeamIndex !== concedingTeamIndex
              ? this.lastTouchTeamIndex
              : 0;
          const goalObj = zSide === -1 ? this.stadium.goalNorth : this.stadium.goalSouth;
          this.triggerGoalScored(scoringTeamIndex, concedingTeamIndex, goalObj, this.ballX);
          return;
        }
        this.ballZ = zSide * (PITCH_HALF_Z - BALL_RADIUS * 0.6);
        this.ballVz = -this.ballVz * 0.68;
        return;
      }

      const throwTeamIdx = this.lastTouchTeamIndex === 0 ? 1 : 0;
      this.phase = 'OUT_OF_BOUNDS';
      this.phaseTimer = 0.90;
      this.isChargingPass = false;
      this.isChargingShot = false;
      this.rightPullMag = 0;
      this.restartKind = 'THROW_IN';
      this.restartTeamIndex = throwTeamIdx;
      this.restartX = Math.max(-PITCH_HALF_X + 2, Math.min(PITCH_HALF_X - 2, this.ballX));
      this.restartZ = zSide * (PITCH_HALF_Z - 0.35);
      this.sound.playWhistle('SHORT');
      const club = CLUBS[this.activeClubs[throwTeamIdx]];
      this.announce('HIGHLIGHT', 'THROW-IN', `${club.name} Ball`, club.id, 1.2);
      this.emitSnapshot();
    }
  }

  private triggerGoalScored(
    scoringTeamIndex: number,
    concedingTeamIndex: number,
    goalObj: StadiumResources['goalLeft'],
    impactLateral: number
  ) {
    this.scores[scoringTeamIndex]++;
    if (scoringTeamIndex === 0) this.addMomentum(25);

    // Record Scorer & Assist telemetry
    if (this.lastTouchTeamIndex === scoringTeamIndex && this.lastTouchPlayerUid) {
      const sTel = this.telemetryByUid[this.lastTouchPlayerUid];
      if (sTel) sTel.goals++;
      if (
        this.prevTouchTeamIndex === scoringTeamIndex &&
        this.prevTouchPlayerUid &&
        this.prevTouchPlayerUid !== this.lastTouchPlayerUid
      ) {
        const aTel = this.telemetryByUid[this.prevTouchPlayerUid];
        if (aTel) aTel.assists++;
      }
    }

    // Trigger team-wide sprite celebrations!
    for (const p of this.players) {
      if (p.teamIndex === scoringTeamIndex) {
        if (p.uid === this.lastTouchPlayerUid) {
          p.animAction = 'CELEBRATE_SLIDE';
          p.vx = Math.sin(p.facing) * 6.5;
          p.vz = Math.cos(p.facing) * 6.5;
        } else {
          p.animAction = 'CELEBRATE_FIST';
        }
        p.actionTimer = 1.6;
      } else {
        p.animAction = 'IDLE';
      }
    }

    goalObj.rippleTimer = 1.4;
    goalObj.rippleImpactY = this.ballY;
    goalObj.rippleImpactZ = impactLateral;

    this.phase = 'GOAL_CELEBRATION';
    this.phaseTimer = 1.55;
    this.slowMoTimer = 0.55;
    this.restartKind = 'KICKOFF';
    this.restartTeamIndex = concedingTeamIndex;
    this.crowdCheerTimer = 2.8;
    this.isChargingPass = false;
    this.isChargingShot = false;
    this.rightPullMag = 0;

    this.sound.playWhistle('SHORT');
    this.sound.playCrowdReaction('GOAL');
    this.crowdAi.triggerGoalEruption(scoringTeamIndex, 3.4);
    this.spawnParticles(this.ballX, this.ballY, this.ballZ, 28, 0xfacc15, 6.0);

    const club = CLUBS[this.activeClubs[scoringTeamIndex]];
    const scorerName =
      this.players.find((p) => p.uid === this.lastTouchPlayerUid)?.name || club.shortName;
    const sub =
      this.format === 'QUAD_4WAY'
        ? `${scorerName} scores for ${club.shortName}! (${this.scores.slice(0, 4).join(' - ')})`
        : `${scorerName} · ${CLUBS[this.activeClubs[0]].shortName} ${this.scores[0]} - ${this.scores[1]} ${CLUBS[this.activeClubs[1]].shortName}`;

    this.announce('GOAL', 'GOAL!', sub, club.id, 2.4);
    this.brain.publish('GOAL', 'GOAL!', `GOAL! ${sub}`, scoringTeamIndex, true);
    this.emitSnapshot();
  }

  private executeAutomaticRestart() {
    const teamIdx = this.restartTeamIndex ?? 0;
    const kind = this.restartKind || 'THROW_IN';

    this.ballX = this.restartX;
    this.ballY = BALL_RADIUS;
    this.ballZ = this.restartZ;
    this.ballVx = 0;
    this.ballVy = 0;
    this.ballVz = 0;
    this.ballSpinY = 0;
    this.shotInFlightTeamIndex = null;
    this.hyperShotActive = false;

    const teamPlayers = this.players.filter((p) => p.teamIndex === teamIdx);
    let taker: SoccerPlayerState | undefined;
    if (kind === 'GOAL_KICK') {
      taker = teamPlayers.find((p) => p.role === 'GK') || teamPlayers[0];
    } else {
      taker = [...teamPlayers]
        .filter((p) => p.role !== 'GK')
        .sort(
          (a, b) =>
            Math.hypot(a.x - this.restartX, a.z - this.restartZ) -
            Math.hypot(b.x - this.restartX, b.z - this.restartZ)
        )[0];
    }

    if (taker) {
      taker.x = this.restartX;
      taker.z = this.restartZ;
      taker.vx = 0;
      taker.vz = 0;
      this.ballOwnerId = taker.id;
      this.ballOwnerTeamIndex = teamIdx;
      this.lastTouchTeamIndex = teamIdx;
      this.lastTouchPlayerUid = taker.uid;
      this.gkHoldTimer = 0.25;

      const mates = teamPlayers.filter((m) => m.id !== taker!.id && m.role !== 'GK');
      if (mates.length > 0) {
        const atkDir = getAttackDirection(teamIdx, this.sideFlip);
        const target =
          kind === 'CORNER_KICK' || kind === 'FREE_KICK' || kind === 'OFFSIDE'
            ? [...mates].sort((a, b) => b.x * atkDir - a.x * atkDir)[0]
            : [...mates].sort(
                (a, b) =>
                  Math.hypot(a.x - taker!.x, a.z - taker!.z) -
                  Math.hypot(b.x - taker!.x, b.z - taker!.z)
              )[0];
        const destX =
          kind === 'CORNER_KICK' ? atkDir * (PITCH_HALF_X - 10.5) : target.x;
        const destZ = kind === 'CORNER_KICK' ? 0 : target.z;
        const dist = Math.hypot(destX - taker.x, destZ - taker.z);
        this.kickBallToward(
          taker,
          destX,
          destZ,
          Math.max(14.0, Math.min(26, 11 + dist * 0.44)),
          kind === 'CORNER_KICK' ? 5.6 : kind === 'FREE_KICK' || kind === 'OFFSIDE' ? 3.8 : 1.4,
          kind === 'CORNER_KICK' ? -Math.sign(this.restartZ) * 1.8 : 0,
          false,
          false
        );
        if (this.controlMode === 'PLAYER' && teamIdx === 0) {
          this.controlledPlayerId = target.id;
        }
      }
    }

    this.phase = 'LIVE';
    this.restartKind = null;
    this.restartTeamIndex = null;
  }

  private checkBallPickupAerialAndSaves() {
    if (this.pickupCooldown > 0) return;

    const ballSpeed = Math.hypot(this.ballVx, this.ballVz);

    for (const p of this.players) {
      if (p.stunTimer > 0) continue;
      const dist = Math.hypot(this.ballX - p.x, this.ballZ - p.z);

      if (p.role === 'GK') {
        const gkMatrix = getMatrixSkillBoost(
          p.skills,
          p.skillMatrix,
          'SWEEPER_KEEPER',
          0.32
        );
        const reach = (p.diveTimer > 0 ? 1.55 : 1.15) + gkMatrix;
        const maxH = (p.diveTimer > 0 ? 2.35 : 2.05) + gkMatrix * 0.5;
        if (dist < reach && this.ballY < maxH) {
          if (
            this.shotInFlightTeamIndex !== null &&
            this.shotInFlightTeamIndex !== p.teamIndex &&
            ballSpeed > 14
          ) {
            const gkTel = this.telemetryByUid[p.uid];
            if (gkTel) gkTel.saves++;
            this.sound.playKick(0.7, false, false);
            this.sound.playCrowdReaction('NEAR_MISS');
            this.crowdAi.triggerNearMissGasp();
            if (ballSpeed > 22.5) {
              const ownGoal = getOwnGoalForTeam(p.teamIndex, this.format, this.sideFlip);
              this.ballVx = ownGoal.inwardX * 12.5 + (Math.random() - 0.5) * 6;
              this.ballVz = ownGoal.inwardZ * 12.5 + (Math.random() - 0.5) * 6;
              this.ballVy = 3.2;
              this.pickupCooldown = 0.25;
              this.lastTouchTeamIndex = p.teamIndex;
              this.lastTouchPlayerUid = p.uid;
              this.shotInFlightTeamIndex = null;
              this.hyperShotActive = false;
              const club = CLUBS[p.clubId];
              this.announce('SAVE', 'ACROBATIC SAVE!', `${p.name} denies the strike!`, club.id, 1.5);
              this.brain.publish('SAVE', 'SAVE!', `Fingertip stop by ${p.name}!`, p.teamIndex, true);
              return;
            }
          }
          this.ballOwnerId = p.id;
          this.ballOwnerTeamIndex = p.teamIndex;
          this.lastTouchTeamIndex = p.teamIndex;
          this.lastTouchPlayerUid = p.uid;
          this.shotInFlightTeamIndex = null;
          this.hyperShotActive = false;
          this.gkHoldTimer = 0;
          this.ballVx = 0;
          this.ballVy = 0;
          this.ballVz = 0;
          return;
        }
        continue;
      }

      // Aerial Header / Volley interaction when ball is 1.15m..2.35m high
      const aerialMatrix = getMatrixSkillBoost(p.skills, p.skillMatrix, 'AERIAL_DOMINANCE', 0.35);
      if (dist < 1.35 + aerialMatrix && this.ballY >= 1.15 && this.ballY < 2.35 + aerialMatrix) {
        const atkGoal = getTargetGoalsForTeam(p.teamIndex, this.format, this.sideFlip)[0];
        const goalDist = Math.hypot(atkGoal.x - p.x, atkGoal.z - p.z);
        p.y = 0.45;
        p.actionTimer = 0.42;
        const headerTel = this.telemetryByUid[p.uid];
        if (headerTel) headerTel.headersWon++;

        if (goalDist < 22) {
          this.kickBallToward(
            p,
            atkGoal.x,
            (Math.random() - 0.5) * GOAL_HALF_WIDTH * 1.2,
            24,
            1.4,
            0,
            true,
            false,
            'HEADER'
          );
        } else {
          const ownGoal = getOwnGoalForTeam(p.teamIndex, this.format, this.sideFlip);
          this.kickBallToward(
            p,
            p.x + ownGoal.inwardX * 16,
            p.z + (Math.random() - 0.5) * 8,
            18,
            3.5,
            0,
            false,
            false,
            'HEADER'
          );
        }
        return;
      }

      const intMatrix = getMatrixSkillBoost(p.skills, p.skillMatrix, 'INTERCEPTION', 0.42);
      const jockeyBonus = (p.isJockeying ? 0.25 : 0) + intMatrix;
      const pickupRadius = PLAYER_RADIUS + BALL_RADIUS + 0.30 + jockeyBonus;
      if (dist < pickupRadius && this.ballY < 1.25) {
        if (
          this.shotInFlightTeamIndex !== null &&
          this.shotInFlightTeamIndex !== p.teamIndex &&
          ballSpeed > 24 &&
          Math.random() < 0.35
        ) {
          this.ballVx *= -0.45;
          this.ballVz += (Math.random() - 0.5) * 6;
          this.ballVy = 2.4;
          this.pickupCooldown = 0.16;
          this.lastTouchTeamIndex = p.teamIndex;
          this.lastTouchPlayerUid = p.uid;
          this.shotInFlightTeamIndex = null;
          this.hyperShotActive = false;
          this.sound.playKick(0.45, false, false);
          return;
        }

        // Offside Detection when an offside-flagged attacker touches a forward teammate pass
        if (
          this.format === 'CUP_2V2' &&
          this.lastTouchTeamIndex === p.teamIndex &&
          this.offsideCandidateIds.has(p.id)
        ) {
          this.offsideCandidateIds.clear();
          const defendingTeam = 1 - p.teamIndex;
          if (p.z < 0) this.linesmanNorthState.flagUpTimer = 2.4;
          else this.linesmanSouthState.flagUpTimer = 2.4;

          this.phase = 'OUT_OF_BOUNDS';
          this.phaseTimer = 1.25;
          this.restartKind = 'OFFSIDE';
          this.restartTeamIndex = defendingTeam;
          this.restartX = p.x;
          this.restartZ = p.z;
          this.ballOwnerId = null;
          this.ballOwnerTeamIndex = null;
          this.ballX = p.x;
          this.ballZ = p.z;
          this.ballY = BALL_RADIUS;
          this.ballVx = 0;
          this.ballVy = 0;
          this.ballVz = 0;
          this.sound.playWhistle('DOUBLE');
          const defClub = CLUBS[this.activeClubs[defendingTeam]];
          this.announce(
            'HIGHLIGHT',
            'OFFSIDE · FLAG UP',
            `${p.name} (#${p.jersey}) caught offside`,
            defClub.id,
            1.8
          );
          this.brain.publish(
            'OFFSIDE',
            'OFFSIDE',
            `Linesman raises the flag — ${p.name} judged offside.`,
            defendingTeam,
            true
          );
          this.emitSnapshot();
          return;
        }
        this.offsideCandidateIds.clear();

        // Track pass completion vs interception telemetry
        if (this.lastPasserId && this.lastTouchTeamIndex === p.teamIndex && this.lastPasserId !== p.id) {
          const passer = this.players.find((pl) => pl.id === this.lastPasserId);
          if (passer && this.telemetryByUid[passer.uid]) {
            this.telemetryByUid[passer.uid].passesCompleted++;
          }
        } else if (this.lastTouchTeamIndex !== null && this.lastTouchTeamIndex !== p.teamIndex) {
          const intTel = this.telemetryByUid[p.uid];
          if (intTel) intTel.interceptions++;
        }

        // First-touch trap cushioning
        p.vx *= 0.72;
        p.vz *= 0.72;
        p.animAction = 'FIRST_TOUCH';
        p.actionTimer = 0.22;
        this.ballOwnerId = p.id;
        this.ballOwnerTeamIndex = p.teamIndex;
        this.lastTouchTeamIndex = p.teamIndex;
        this.lastTouchPlayerUid = p.uid;
        this.lastPasserId = null;
        this.shotInFlightTeamIndex = null;
        this.hyperShotActive = false;
        if (this.controlMode === 'PLAYER' && p.teamIndex === 0) {
          this.controlledPlayerId = p.id;
          if (this.bufferedFlick && performance.now() <= this.bufferedFlick.expiresAt) {
            const bf = this.bufferedFlick;
            this.bufferedFlick = null;
            this.executeRightStickDecision(p, bf.sx, bf.sy, bf.snapPower, bf.isPullRelease);
          } else {
            this.bufferedFlick = null;
          }
        }
        return;
      }
    }
  }

  private clampPlayerToPitch(p: SoccerPlayerState) {
    p.x = Math.max(-PITCH_HALF_X - 1.5, Math.min(PITCH_HALF_X + 1.5, p.x));
    p.z = Math.max(-PITCH_HALF_Z - 1.5, Math.min(PITCH_HALF_Z + 1.5, p.z));
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  private updateVisuals(dt: number, elapsedSec: number) {
    const isGoalParty = this.phase === 'GOAL_CELEBRATION';
    for (const p of this.players) {
      const entry = this.playerRigs.get(p.id);
      if (entry) stepSyntheticMovement(entry.rig, p, isGoalParty, elapsedSec);
    }
    stepSyntheticMovement(this.refereeRig.rig, this.refereeState, false, elapsedSec);
    stepSyntheticMovement(this.linesmanNorthRig.rig, this.linesmanNorthState, false, elapsedSec);
    stepSyntheticMovement(this.linesmanSouthRig.rig, this.linesmanSouthState, false, elapsedSec);

    const ctrl = this.players.find((p) => p.id === this.controlledPlayerId);
    const leftInput = this.getCameraAlignedInput();
    if (
      ctrl &&
      this.controlMode === 'PLAYER' &&
      this.phase !== 'INTRO' &&
      this.phase !== 'REPLAY'
    ) {
      this.selectionRing.visible = true;
      this.selectionRing.position.set(ctrl.x, 0.026, ctrl.z);

      if (leftInput.mag > 0.1) {
        this.tiltArrowMesh.visible = true;
        this.tiltArrowMesh.position.set(ctrl.x, 0.028, ctrl.z);
        this.tiltArrowMesh.rotation.z = -Math.atan2(leftInput.mx, -leftInput.mz);
        const s = 0.72 + leftInput.mag * 0.48;
        this.tiltArrowMesh.scale.set(s, s, 1);
      } else {
        this.tiltArrowMesh.visible = false;
      }

      if (this.rightPullMag > 0.12 && Math.hypot(this.rightStickDirX, this.rightStickDirY) > 0.1) {
        const flowWorld = this.screenVecToWorld(this.rightStickDirX, this.rightStickDirY);
        this.rightFlowArrowMesh.visible = true;
        this.rightFlowArrowMesh.position.set(ctrl.x, 0.032, ctrl.z);
        this.rightFlowArrowMesh.rotation.z = -Math.atan2(flowWorld.wx, -flowWorld.wz);
        const fs = 0.85 + this.rightPullMag * 0.45;
        this.rightFlowArrowMesh.scale.set(fs, fs, 1);
      } else {
        this.rightFlowArrowMesh.visible = false;
      }

      // Next-Defender Switch Preview Indicator when defending
      if (this.ballOwnerId !== ctrl.id && this.phase === 'LIVE') {
        const predX = this.ballX + this.ballVx * 0.25;
        const predZ = this.ballZ + this.ballVz * 0.25;
        let nextDefender: SoccerPlayerState | null = null;
        let bestD = Infinity;
        for (const cand of this.players) {
          if (cand.teamIndex !== this.localTeamIndex || cand.role === 'GK' || cand.id === ctrl.id) continue;
          const d = Math.hypot(cand.x - predX, cand.z - predZ);
          if (d < bestD) {
            bestD = d;
            nextDefender = cand;
          }
        }
        if (nextDefender) {
          this.nextSwitchRing.visible = true;
          this.nextSwitchRing.position.set(nextDefender.x, 0.022, nextDefender.z);
        } else {
          this.nextSwitchRing.visible = false;
        }
      } else {
        this.nextSwitchRing.visible = false;
      }
    } else {
      this.selectionRing.visible = false;
      this.tiltArrowMesh.visible = false;
      this.rightFlowArrowMesh.visible = false;
      this.nextSwitchRing.visible = false;
    }

    if (
      ctrl &&
      this.controlMode === 'PLAYER' &&
      this.rightPullMag > 0.14 &&
      this.phase === 'LIVE'
    ) {
      const m = this.rightPullMag;
      const sx =
        Math.hypot(this.rightStickDirX, this.rightStickDirY) > 0.1
          ? this.rightStickDirX
          : -this.rightPullX / m;
      const sy =
        Math.hypot(this.rightStickDirX, this.rightStickDirY) > 0.1
          ? this.rightStickDirY
          : -this.rightPullY / m;

      if (this.ballOwnerId === this.controlledPlayerId) {
        const preview = this.classifyContextualKick(ctrl, sx, sy, m, true);
        this.contextualAction = preview.kind;

        const dx = preview.targetX - this.ballX;
        const dz = preview.targetZ - this.ballZ;
        const dist = Math.max(0.1, Math.hypot(dx, dz));
        let px = this.ballX;
        let py = BALL_RADIUS;
        let pz = this.ballZ;
        let vx = (dx / dist) * preview.speed;
        let vy = preview.loft;
        let vz = (dz / dist) * preview.speed;
        let spinY = preview.curl;
        let spinX = preview.spinX;
        const stepDt = preview.kind === 'LOB' ? 0.056 : 0.042;
        const airDrag = Math.pow(0.80, stepDt);

        for (let i = 0; i < TRAJECTORY_POINTS; i++) {
          this.trajectoryPositions[i * 3] = px;
          this.trajectoryPositions[i * 3 + 1] = Math.max(0.05, py);
          this.trajectoryPositions[i * 3 + 2] = pz;

          if (py > BALL_RADIUS + 0.05) {
            if (Math.abs(spinY) > 0.01) {
              const ca = spinY * 0.28;
              vx += -vz * ca * stepDt;
              vz += vx * ca * stepDt;
              spinY *= Math.pow(0.58, stepDt);
            }
            if (Math.abs(spinX) > 0.01) {
              vy -= spinX * Math.hypot(vx, vz) * 0.055 * stepDt;
              spinX *= Math.pow(0.68, stepDt);
            }
          }
          vy += GRAVITY * stepDt;
          px += vx * stepDt;
          py += vy * stepDt;
          pz += vz * stepDt;
          if (py <= BALL_RADIUS) {
            py = BALL_RADIUS;
            vy = Math.abs(vy) * 0.45;
            const bounceCheck = spinX < -0.4 ? 0.84 : 0.92;
            vx *= bounceCheck;
            vz *= bounceCheck;
          } else {
            vx *= airDrag;
            vz *= airDrag;
          }
        }
        const attr = this.trajectoryLine.geometry.attributes.position as THREE.BufferAttribute;
        attr.needsUpdate = true;
        this.trajectoryLine.visible = true;

        const arcColor =
          preview.kind === 'LOB'
            ? 0x22d3ee
            : preview.kind === 'SHOT'
            ? this.momentumHome >= 100
              ? 0xf43f5e
              : 0xfacc15
            : preview.kind === 'CROSS'
            ? 0xa855f7
            : preview.kind === 'THROUGH'
            ? 0x34d399
            : 0x38bdf8;
        (this.trajectoryLine.material as THREE.LineBasicMaterial).color.setHex(arcColor);

        this.passTargetRing.visible = true;
        this.passTargetRing.position.set(
          preview.kind === 'LOB' ? preview.targetX : px,
          0.03,
          preview.kind === 'LOB' ? preview.targetZ : pz
        );
        (this.passTargetRing.material as THREE.MeshBasicMaterial).color.setHex(arcColor);
      } else {
        this.contextualAction = 'TACKLE';
        this.trajectoryLine.visible = false;
        const worldAim = this.screenVecToWorld(sx, sy);
        this.passTargetRing.visible = true;
        this.passTargetRing.position.set(
          ctrl.x + worldAim.wx * (1.5 + m * 2.5),
          0.03,
          ctrl.z + worldAim.wz * (1.5 + m * 2.5)
        );
        (this.passTargetRing.material as THREE.MeshBasicMaterial).color.setHex(0xf97316);
      }
    } else {
      this.trajectoryLine.visible = false;
      this.contextualAction = 'NONE';
      const aimedMate = this.aimedTeammateId
        ? this.players.find((p) => p.id === this.aimedTeammateId)
        : null;
      if (aimedMate && this.controlMode === 'PLAYER' && this.phase === 'LIVE') {
        this.passTargetRing.visible = true;
        this.passTargetRing.position.set(aimedMate.x, 0.025, aimedMate.z);
        (this.passTargetRing.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
      } else {
        this.passTargetRing.visible = false;
      }
    }

    this.ballMesh.position.set(this.ballX, this.ballY, this.ballZ);
    const ballSpeed = Math.hypot(this.ballVx, this.ballVz);
    if (ballSpeed > 0.08) {
      // Physical rolling axis perpendicular to travel direction + topspin/backspin cycle angular twist
      _rollAxis.set(this.ballVz / ballSpeed, 0, -this.ballVx / ballSpeed);
      const totalRollRad = (ballSpeed / BALL_RADIUS + this.ballSpinX * 3.8) * dt;
      this.ballMesh.rotateOnWorldAxis(_rollAxis, totalRollRad);
    }
    if (Math.abs(this.ballSpinY) > 0.05) {
      this.ballMesh.rotateOnWorldAxis(_upAxis, this.ballSpinY * dt * 5.2);
    }
    const shadowScale = Math.max(0.45, 1.0 - (this.ballY - BALL_RADIUS) * 0.14);
    this.ballShadow.position.set(this.ballX, 0.018, this.ballZ);
    this.ballShadow.scale.setScalar(shadowScale);
    (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.18,
      0.72 - (this.ballY - BALL_RADIUS) * 0.1
    );

    let pMoved = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      if (this.particleLife[i] > 0) {
        pMoved = true;
        this.particleLife[i] -= dt;
        this.particleVel[i * 3 + 1] -= 9.8 * dt;
        this.particlePos[i * 3] += this.particleVel[i * 3] * dt;
        this.particlePos[i * 3 + 1] += this.particleVel[i * 3 + 1] * dt;
        this.particlePos[i * 3 + 2] += this.particleVel[i * 3 + 2] * dt;
        if (this.particlePos[i * 3 + 1] < 0.02) {
          this.particlePos[i * 3 + 1] = 0.02;
          this.particleVel[i * 3 + 1] *= -0.35;
        }
        if (this.particleLife[i] <= 0) {
          this.particlePos[i * 3 + 1] = -20;
        }
      }
    }
    if (pMoved) {
      (this.particlePoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.particlePoints.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }

    // Settle net physics smoothly during replay/transitions when stepBallPhysics is paused
    if (
      this.ballOwnerId !== null ||
      (this.phase !== 'LIVE' && this.phase !== 'GOAL_CELEBRATION')
    ) {
      updateSmartGoalNet(this.stadium.goalLeft, dt, 999, 0, 0, 0, 0, 0);
      updateSmartGoalNet(this.stadium.goalRight, dt, 999, 0, 0, 0, 0, 0);
      if (this.format === 'QUAD_4WAY') {
        updateSmartGoalNet(this.stadium.goalNorth, dt, 999, 0, 0, 0, 0, 0);
        updateSmartGoalNet(this.stadium.goalSouth, dt, 999, 0, 0, 0, 0, 0);
      }
    }
    this.stadium.flagPennants.forEach((flag, idx) => {
      flag.rotation.y = Math.sin(elapsedSec * 4.5 + idx) * 0.25;
    });

    // Audience AI Collective Patterns (Mexican Waves, Box Tense Lean, Ultras Bounce, Gasps, Goal Eruption)
    const inBoxDanger = Math.abs(this.ballX) > 34 && Math.abs(this.ballZ) < 22;
    this.crowdAi.updateContextualState(
      dt,
      inBoxDanger,
      this.ballOwnerTeamIndex,
      this.phase === 'LIVE'
    );
    this.crowdAi.stepInstances(
      this.stadium.crowdMesh,
      this.stadium.crowdHeadMesh,
      this.stadium.crowdSeats,
      elapsedSec
    );

    // Aspect-ratio-adaptive FOV: Tighter cinematic lens in horizontal landscape, wider FOV on narrow portrait
    const isLandscape = this.viewportAspect >= 1.25;
    const isPortrait = this.viewportAspect < 0.92;
    const baseBroadcastFov = isLandscape ? 38.5 : isPortrait ? 51.0 : 44.5;
    const targetFov =
      this.phase === 'REPLAY'
        ? 36
        : this.phase === 'INTRO'
        ? isLandscape
          ? 42
          : 48
        : this.hyperShotActive
        ? baseBroadcastFov + 4.5
        : baseBroadcastFov;

    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, 1 - Math.exp(-6 * dt));
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (this.phase === 'PRE_MATCH') {
      // Slow sweeping stadium backdrop camera behind the Match Hub UI
      const orbit = elapsedSec * 0.14;
      _v1.set(Math.sin(orbit) * 34, 21.5, Math.cos(orbit) * 38);
      _v2.set(0, 2.2, 0);
      this.camPos.lerp(_v1, 1 - Math.exp(-2.5 * dt));
      this.camTarget.lerp(_v2, 1 - Math.exp(-3.0 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      return;
    }

    if (this.phase === 'INTRO') {
      const t = 1 - Math.max(0, Math.min(1, this.phaseTimer / this.introDuration));
      const angle = -0.58 + t * 0.58;
      _v1.set(
        Math.sin(angle) * 32,
        THREE.MathUtils.lerp(33, isLandscape ? 20.5 : 25.5, t),
        THREE.MathUtils.lerp(50, isLandscape ? 31.5 : 38.5, t)
      );
      _v2.set(0, THREE.MathUtils.lerp(3.5, 0.5, t), THREE.MathUtils.lerp(-14, 0, t));
      this.camPos.lerp(_v1, 1 - Math.exp(-3.2 * dt));
      this.camTarget.lerp(_v2, 1 - Math.exp(-4.0 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      return;
    }

    if (this.phase === 'REPLAY') {
      const prog = this.replayCursor / Math.max(1, this.replayBuffer.length - 1);
      const orbitAngle = prog * 1.4 - 0.7;
      _v1.set(
        THREE.MathUtils.clamp(this.ballX * 0.78 + Math.sin(orbitAngle) * 12.5, -52, 52),
        6.5,
        THREE.MathUtils.clamp(this.ballZ * 0.78 + Math.cos(orbitAngle) * 13.5, -36, 36)
      );
      _v2.set(this.ballX, Math.max(0.6, this.ballY + 0.4), this.ballZ);
      this.camPos.lerp(_v1, 1 - Math.exp(-5.0 * dt));
      this.camTarget.lerp(_v2, 1 - Math.exp(-7.0 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      return;
    }

    // Aspect-adaptive Full-Pitch Camera Framing (fills horizontal windows crisply, prevents portrait sideline clipping)
    const leadX = THREE.MathUtils.clamp(this.ballVx * 0.16, -4.5, 4.5);
    if (this.cameraMode === 'BROADCAST') {
      const camH = isLandscape ? 20.5 : isPortrait ? 25.8 : 23.5;
      const camZ = isLandscape ? 31.5 : isPortrait ? 39.0 : 35.5;
      const maxXTrack = isLandscape ? 34 : 38;
      _v1.set(
        THREE.MathUtils.clamp(this.ballX * 0.78 + leadX, -maxXTrack, maxXTrack),
        camH,
        camZ + THREE.MathUtils.clamp(this.ballZ * 0.36, -8.5, 8.5)
      );
      _v2.set(
        THREE.MathUtils.clamp(this.ballX * 0.82 + leadX, -(maxXTrack + 3), maxXTrack + 3),
        0.5,
        THREE.MathUtils.clamp(this.ballZ * 0.45, -13, 13)
      );
    } else if (this.cameraMode === 'TELE') {
      _v1.set(
        THREE.MathUtils.clamp(this.ballX * 0.86 + leadX * 0.8, -38, 38),
        isLandscape ? 15.8 : 18.2,
        (isLandscape ? 24.0 : 27.5) + THREE.MathUtils.clamp(this.ballZ * 0.42, -10, 10)
      );
      _v2.set(
        THREE.MathUtils.clamp(this.ballX * 0.92 + leadX * 0.8, -44, 44),
        0.8,
        THREE.MathUtils.clamp(this.ballZ * 0.62, -18, 18)
      );
    } else if (this.cameraMode === 'END_TO_END') {
      _v1.set(
        THREE.MathUtils.clamp(this.ballX - (isLandscape ? 24 : 28), -62, 18),
        isLandscape ? 14.5 : 16.5,
        THREE.MathUtils.clamp(this.ballZ * 0.48, -12, 12)
      );
      _v2.set(
        THREE.MathUtils.clamp(this.ballX + 12, -24, 46),
        0.8,
        THREE.MathUtils.clamp(this.ballZ * 0.48, -14, 14)
      );
    } else {
      _v1.set(this.ballX * 0.32, isLandscape ? 54.0 : 64.0, 15.0);
      _v2.set(this.ballX * 0.32, 0, 0);
    }

    const camAlpha = 1 - Math.exp(-5.8 * dt);
    this.camPos.lerp(_v1, camAlpha);
    this.camTarget.lerp(_v2, camAlpha);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  private computeOverheadMarker(ctrl: SoccerPlayerState | undefined): OverheadMarker {
    if (
      !ctrl ||
      this.controlMode !== 'PLAYER' ||
      this.phase === 'PRE_MATCH' ||
      this.phase === 'INTRO' ||
      this.phase === 'REPLAY'
    ) {
      return {
        xPct: 50,
        yPct: 50,
        visible: false,
        name: '',
        jersey: 0,
        hasBall: false,
        callingForPass: false,
      };
    }
    _projVec.set(ctrl.x, 2.08 + ctrl.y, ctrl.z).project(this.camera);
    const inFront = _projVec.z >= -1 && _projVec.z <= 1;
    const xPct = (_projVec.x * 0.5 + 0.5) * 100;
    const yPct = (-_projVec.y * 0.5 + 0.5) * 100;
    const onScreen = inFront && xPct > 2 && xPct < 98 && yPct > 4 && yPct < 94;

    return {
      xPct,
      yPct,
      visible: onScreen,
      name: ctrl.name,
      jersey: ctrl.jersey,
      hasBall: this.ballOwnerId === ctrl.id,
      callingForPass: ctrl.callingForPass,
    };
  }

  private emitSnapshot() {
    const ctrl = this.players.find((p) => p.id === this.controlledPlayerId) || this.players[0];
    const ballSpeedKmh = Math.round(Math.hypot(this.ballVx, this.ballVz) * 3.6);
    const replayProg =
      this.phase === 'REPLAY' && this.replayBuffer.length > 1
        ? Math.min(1, this.replayCursor / (this.replayBuffer.length - 1))
        : 0;
    const makeLabel = ctrl?.make ? MAKE_CATALOG[ctrl.make].label : 'Deep-Lying Playmaker';

    this.onSnapshot({
      campaignMode: this.campaignMode,
      storyChapterId: this.storyChapterId,
      skirmishWins: this.skirmishWins,
      format: this.format,
      phase: this.phase,
      half: this.half,
      clockSeconds: this.clockSeconds,
      halfDurationSeconds: this.halfDurationSeconds,
      tvClockDisplay: this.getTvClockString(),
      stoppageMinutes: this.stoppageMinutes,
      activeClubs: [...this.activeClubs],
      scores: [...this.scores] as [number, number, number, number],
      cupBracket: {
        ...this.cupBracket,
        matches: [
          { ...this.cupBracket.matches[0] },
          { ...this.cupBracket.matches[1] },
          { ...this.cupBracket.matches[2] },
        ],
      },
      controlMode: this.controlMode,
      localTeamIndex: this.localTeamIndex,
      paused: this.paused,
      muted: this.sound.isMuted(),
      voiceEnabled: this.brain.isVoiceEnabled(),
      difficulty: this.difficulty,
      cameraMode: this.cameraMode,
      weather: this.weather,
      formationHome: this.formationHome,
      formationAway: this.formationAway,
      mentalityHome: this.mentalityHome,
      mentalityAway: this.mentalityAway,
      controlledPlayerId: ctrl?.id ?? 10,
      controlledPlayerName: ctrl?.name ?? 'Jackson',
      controlledPlayerJersey: ctrl?.jersey ?? 15,
      controlledPlayerRole: ctrl?.role ?? 'FWD',
      controlledPlayerMakeLabel: makeLabel,
      controlledPlayerOvr: ctrl?.ovr ?? 88,
      controlledPlayerStamina: ctrl?.stamina ?? 1,
      controlledSkillCooldown: ctrl?.skillCooldown ?? 0,
      controlledActionLabel: ctrl?.animAction ?? 'IDLE',
      overheadMarker: this.computeOverheadMarker(ctrl),
      ballOwnerId: this.ballOwnerId,
      ballOwnerTeamIndex: this.ballOwnerTeamIndex,
      lastTouchTeamIndex: this.lastTouchTeamIndex,
      leftStickMag: this.leftStickMag,
      rightPullMag: this.rightPullMag,
      rightStickDirX: this.rightStickDirX,
      rightStickDirY: this.rightStickDirY,
      contextualAction: this.contextualAction,
      momentumHome: this.momentumHome,
      hyperStrikeReady: this.momentumHome >= 100,
      hyperStrikeActive: this.hyperShotActive,
      replayProgress: replayProg,
      replayAvailable: this.replayBuffer.length >= 24,
      restartKind: this.restartKind,
      restartTeamIndex: this.restartTeamIndex,
      ballX: this.ballX,
      ballY: this.ballY,
      ballZ: this.ballZ,
      ballSpeedKmh,
      announcement: this.announcement,
      commentaryFeed: this.brain.getFeed(3),
      stats: {
        possessionTicks: [...this.stats.possessionTicks] as [number, number, number, number],
        shots: [...this.stats.shots] as [number, number, number, number],
        shotsOnTarget: [...this.stats.shotsOnTarget] as [number, number, number, number],
        passes: [...this.stats.passes] as [number, number, number, number],
        tackles: [...this.stats.tackles] as [number, number, number, number],
        fouls: [...this.stats.fouls] as [number, number, number, number],
        yellowCards: [...this.stats.yellowCards] as [number, number, number, number],
        corners: [...this.stats.corners] as [number, number, number, number],
        skillsUser: this.stats.skillsUser,
        xg: [...this.stats.xg] as [number, number, number, number],
      },
      radarPlayers: this.players.map((p) => ({
        id: p.id,
        teamIndex: p.teamIndex,
        clubId: p.clubId,
        role: p.role,
        jersey: p.jersey,
        x: p.x,
        z: p.z,
        isControlled: p.id === this.controlledPlayerId && this.controlMode === 'PLAYER',
        hasBall: p.id === this.ballOwnerId,
      })),
      userKitSlot: this.userKitSlot,
      awayKitSlot: this.awayKitSlot,
      upgradeReport: this.upgradeReport,
    });
  }

  public resumeAudio() {
    this.sound.resume();
    if (this.phase === 'PRE_MATCH') {
      this.sound.startCrowdAmbience(0.45);
    }
  }

  public playNarratorAudio(base64Wav: string | null | undefined, fallbackText?: string) {
    this.sound.resume();
    this.sound.playGeminiNarratorAudio(base64Wav, fallbackText);
  }

  public stopNarratorAudio() {
    this.sound.stopNarratorAudio();
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.stadium.dispose();
    this.ballDispose();
    this.refereeRig.dispose();
    this.linesmanNorthRig.dispose();
    this.linesmanSouthRig.dispose();
    this.playerShadowTex.dispose();
    this.selectionRing.geometry.dispose();
    (this.selectionRing.material as THREE.Material).dispose();
    this.nextSwitchRing.geometry.dispose();
    (this.nextSwitchRing.material as THREE.Material).dispose();
    this.tiltArrowMesh.geometry.dispose();
    (this.tiltArrowMesh.material as THREE.Material).dispose();
    this.rightFlowArrowMesh.geometry.dispose();
    (this.rightFlowArrowMesh.material as THREE.Material).dispose();
    this.passTargetRing.geometry.dispose();
    (this.passTargetRing.material as THREE.Material).dispose();
    this.trajectoryLine.geometry.dispose();
    (this.trajectoryLine.material as THREE.Material).dispose();
    this.particlePoints.geometry.dispose();
    (this.particlePoints.material as THREE.Material).dispose();

    this.playerRigs.forEach((entry) => entry.dispose());
    this.playerRigs.clear();
    this.rigGeos.dispose();

    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
