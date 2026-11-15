import { ClubId, MultiplayerRoomState, PlayerAnimAction, WeatherPreset } from '../types';

export interface NetInputMessage {
  type: 'player:input';
  leftX: number;
  leftY: number;
  pullX: number;
  pullY: number;
  dirX: number;
  dirY: number;
  release?: {
    flickVx: number;
    flickVy: number;
    lastPullX: number;
    lastPullY: number;
    dirX: number;
    dirY: number;
  };
  action?: 'SKILL' | 'SWITCH_OR_PASS';
}

export interface NetPlayerSample {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  aimYawDelta: number;
  aimFlowStrength: number;
  stamina: number;
  animPhase: number;
  animAction: PlayerAnimAction;
  kickTimer: number;
  kickWindup: number;
  skillTimer: number;
  tackleTimer: number;
  stunTimer: number;
  diveDir: number;
  diveTimer: number;
  callingForPass: boolean;
}

export interface NetMatchStateMessage {
  type: 'match:state';
  phase: string;
  half: 1 | 2;
  clockSeconds: number;
  scores: [number, number, number, number];
  ballX: number;
  ballY: number;
  ballZ: number;
  ballVx: number;
  ballVy: number;
  ballVz: number;
  ballSpinX: number;
  ballSpinY: number;
  ballOwnerId: number | null;
  ballOwnerTeamIndex: number | null;
  lastTouchTeamIndex: number | null;
  guestControlledPlayerId: number;
  momentumHome: number;
  players: NetPlayerSample[];
}

export interface NetMatchStartPayload {
  roomCode: string;
  homeClub: ClubId;
  awayClub: ClubId;
  halfDurationSeconds: number;
  weather: WeatherPreset;
}

export interface OpenRoomListing {
  code: string;
  hostClub: ClubId;
  halfDurationSeconds: number;
  createdAt: number;
}

export const INITIAL_MULTIPLAYER_STATE: MultiplayerRoomState = {
  roomCode: null,
  role: null,
  connected: false,
  peerConnected: false,
  myClub: 'AZURE',
  peerClub: 'BRAZIL',
  myReady: false,
  peerReady: false,
  latencyMs: 0,
  statusMessage: 'Create a Match Room or enter a 6-character code to play P1 vs P2.',
  error: null,
};

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private state: MultiplayerRoomState = { ...INITIAL_MULTIPLAYER_STATE };
  private pingTimer: number | null = null;
  private onRoomChange: (state: MultiplayerRoomState) => void;
  private onMatchBegin: (payload: NetMatchStartPayload) => void;
  private onRemoteInput: (input: NetInputMessage) => void;
  private onNetState: (netState: NetMatchStateMessage) => void;

  constructor(callbacks: {
    onRoomChange: (state: MultiplayerRoomState) => void;
    onMatchBegin: (payload: NetMatchStartPayload) => void;
    onRemoteInput: (input: NetInputMessage) => void;
    onNetState: (netState: NetMatchStateMessage) => void;
  }) {
    this.onRoomChange = callbacks.onRoomChange;
    this.onMatchBegin = callbacks.onMatchBegin;
    this.onRemoteInput = callbacks.onRemoteInput;
    this.onNetState = callbacks.onNetState;
  }

  public getState(): MultiplayerRoomState {
    return this.state;
  }

  private emitState(patch: Partial<MultiplayerRoomState>) {
    this.state = { ...this.state, ...patch };
    this.onRoomChange(this.state);
  }

  public ensureConnected(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const url = `${proto}://${window.location.host}/ws`;
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        this.emitState({ connected: true, error: null });
        if (this.pingTimer) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          this.send({ type: 'ping', ts: performance.now() });
        }, 4000);
        resolve();
      };

      socket.onerror = () => {
        this.emitState({
          connected: false,
          error: 'Unable to reach WebSocket match server.',
        });
        reject(new Error('WebSocket connection error'));
      };

      socket.onclose = () => {
        if (this.pingTimer) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        this.emitState({
          connected: false,
          peerConnected: false,
          roomCode: null,
          role: null,
          statusMessage: 'Disconnected from match server.',
        });
      };

      socket.onmessage = (evt) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(evt.data));
        } catch {
          return;
        }
        const type = String(msg.type || '');

        if (type === 'pong') {
          const rtt = Math.max(1, Math.round(performance.now() - Number(msg.ts || 0)));
          this.emitState({ latencyMs: rtt });
          return;
        }

        if (type === 'room:error') {
          this.emitState({ error: String(msg.message || 'Room error') });
          return;
        }

        if (type === 'room:closed') {
          this.emitState({
            roomCode: null,
            role: null,
            peerConnected: false,
            myReady: false,
            peerReady: false,
            error: String(msg.reason || 'Match room closed.'),
            statusMessage: 'Room closed. Create or join another room.',
          });
          return;
        }

        if (type === 'room:update') {
          const yourRole = (msg.yourRole as 'HOST' | 'GUEST') || 'HOST';
          const isHost = yourRole === 'HOST';
          const guestConnected = Boolean(msg.guestConnected);
          const myClub = (isHost ? msg.hostClub : msg.guestClub) as ClubId;
          const peerClub = (isHost ? msg.guestClub : msg.hostClub) as ClubId;
          const myReady = Boolean(isHost ? msg.hostReady : msg.guestReady);
          const peerReady = Boolean(isHost ? msg.guestReady : msg.hostReady);

          this.emitState({
            roomCode: String(msg.roomCode || ''),
            role: yourRole,
            peerConnected: isHost ? guestConnected : true,
            myClub,
            peerClub,
            myReady,
            peerReady,
            error: null,
            statusMessage: !guestConnected
              ? 'Room open — share code with your opponent to join.'
              : myReady && peerReady
              ? 'Both managers ready for Kick Off.'
              : 'Opponent connected — pick clubs and Ready Up.',
          });
          return;
        }

        if (type === 'match:begin') {
          this.onMatchBegin({
            roomCode: String(msg.roomCode || ''),
            homeClub: (msg.homeClub as ClubId) || 'AZURE',
            awayClub: (msg.awayClub as ClubId) || 'CRIMSON',
            halfDurationSeconds: Number(msg.halfDurationSeconds || 300),
            weather: (msg.weather as WeatherPreset) || 'NIGHT_FLOODLIT',
          });
          return;
        }

        if (type === 'player:input') {
          this.onRemoteInput(msg as unknown as NetInputMessage);
          return;
        }

        if (type === 'match:state') {
          this.onNetState(msg as unknown as NetMatchStateMessage);
        }
      };
    });
  }

  private send(payload: unknown) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(payload));
  }

  public async createRoom(clubId: ClubId, halfDurationSeconds: number, weather: WeatherPreset) {
    await this.ensureConnected();
    this.send({
      type: 'room:create',
      clubId,
      halfDurationSeconds,
      weather,
    });
  }

  public async joinRoom(roomCode: string, clubId: ClubId) {
    await this.ensureConnected();
    this.send({
      type: 'room:join',
      roomCode: roomCode.trim().toUpperCase(),
      clubId,
    });
  }

  public leaveRoom() {
    this.send({ type: 'room:leave' });
    this.emitState({
      roomCode: null,
      role: null,
      peerConnected: false,
      myReady: false,
      peerReady: false,
      error: null,
      statusMessage: 'Left match room.',
    });
  }

  public selectClub(clubId: ClubId) {
    this.send({ type: 'room:select_club', clubId });
  }

  public setReady(ready: boolean) {
    this.send({ type: 'room:ready', ready });
  }

  public updateHostSettings(halfDurationSeconds: number, weather: WeatherPreset) {
    if (this.state.role === 'HOST') {
      this.send({ type: 'room:settings', halfDurationSeconds, weather });
    }
  }

  public startRoomMatch() {
    if (this.state.role === 'HOST' && this.state.peerConnected) {
      this.send({ type: 'room:start' });
    }
  }

  public sendGuestInput(input: Omit<NetInputMessage, 'type'>) {
    if (this.state.role === 'GUEST') {
      this.send({ type: 'player:input', ...input });
    }
  }

  public sendHostMatchState(state: Omit<NetMatchStateMessage, 'type'>) {
    if (this.state.role === 'HOST' && this.state.peerConnected) {
      this.send({ type: 'match:state', ...state });
    }
  }

  public dispose() {
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}
