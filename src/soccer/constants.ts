import { DifficultyLevel, FormationId, PlayerRole, SpecificPosition } from '../types';

// Full FIFA Regulation Pitch Dimensions (105m x 68m)
export const PITCH_LENGTH = 105;
export const PITCH_WIDTH = 68;
export const PITCH_HALF_X = PITCH_LENGTH / 2; // 52.5
export const PITCH_HALF_Z = PITCH_WIDTH / 2;  // 34.0

// FIFA Goal & Box Dimensions
export const GOAL_HALF_WIDTH = 3.66; // 7.32m full goal mouth
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.4;
export const POST_RADIUS = 0.085;

export const PENALTY_BOX_DEPTH = 16.5;
export const PENALTY_BOX_HALF_WIDTH = 20.16;
export const SIX_YARD_DEPTH = 5.5;
export const SIX_YARD_HALF_WIDTH = 9.16;
export const PENALTY_SPOT_DIST = 11.0;
export const CENTER_CIRCLE_RADIUS = 9.15;

export const BALL_RADIUS = 0.23;
export const PLAYER_RADIUS = 0.50;
export const GRAVITY = -15.8;

// Real-soccer pacing across a 105m x 68m pitch
export const JOG_SPEED = 5.8;
export const SPRINT_SPEED = 8.7;
export const DRIBBLE_SPEED_FACTOR = 0.90;
export const GK_SPEED = 6.7;

export interface FormationSlot {
  role: PlayerRole;
  position: SpecificPosition;
  nx: number; // -1 (own goal line) to +1 (opponent goal line)
  nz: number; // -1 (left touchline) to +1 (right touchline)
}

// Authentic 11-player tactical formations
export const FORMATIONS: Record<FormationId, FormationSlot[]> = {
  '4-3-3': [
    { role: 'GK', position: 'GK', nx: -0.95, nz: 0 },
    { role: 'DEF', position: 'LB', nx: -0.64, nz: -0.72 },
    { role: 'DEF', position: 'CB', nx: -0.70, nz: -0.26 },
    { role: 'DEF', position: 'CB', nx: -0.70, nz: 0.26 },
    { role: 'DEF', position: 'RB', nx: -0.64, nz: 0.72 },
    { role: 'MID', position: 'DMF', nx: -0.32, nz: 0 },
    { role: 'MID', position: 'CMF', nx: -0.08, nz: -0.42 },
    { role: 'MID', position: 'AMF', nx: 0.08, nz: 0.42 },
    { role: 'FWD', position: 'LWF', nx: 0.42, nz: -0.68 },
    { role: 'FWD', position: 'CF', nx: 0.54, nz: 0 },
    { role: 'FWD', position: 'RWF', nx: 0.42, nz: 0.68 },
  ],
  '4-2-3-1': [
    { role: 'GK', position: 'GK', nx: -0.95, nz: 0 },
    { role: 'DEF', position: 'LB', nx: -0.64, nz: -0.72 },
    { role: 'DEF', position: 'CB', nx: -0.72, nz: -0.26 },
    { role: 'DEF', position: 'CB', nx: -0.72, nz: 0.26 },
    { role: 'DEF', position: 'RB', nx: -0.64, nz: 0.72 },
    { role: 'MID', position: 'DMF', nx: -0.32, nz: -0.28 },
    { role: 'MID', position: 'DMF', nx: -0.32, nz: 0.28 },
    { role: 'MID', position: 'LWF', nx: 0.16, nz: -0.66 },
    { role: 'MID', position: 'AMF', nx: 0.20, nz: 0 },
    { role: 'MID', position: 'RWF', nx: 0.16, nz: 0.66 },
    { role: 'FWD', position: 'CF', nx: 0.56, nz: 0 },
  ],
  '3-5-2': [
    { role: 'GK', position: 'GK', nx: -0.95, nz: 0 },
    { role: 'DEF', position: 'CB', nx: -0.72, nz: -0.50 },
    { role: 'DEF', position: 'CB', nx: -0.74, nz: 0 },
    { role: 'DEF', position: 'CB', nx: -0.72, nz: 0.50 },
    { role: 'MID', position: 'DMF', nx: -0.34, nz: 0 },
    { role: 'MID', position: 'LB', nx: -0.05, nz: -0.74 },
    { role: 'MID', position: 'AMF', nx: 0.08, nz: -0.28 },
    { role: 'MID', position: 'AMF', nx: 0.08, nz: 0.28 },
    { role: 'MID', position: 'RB', nx: -0.05, nz: 0.74 },
    { role: 'FWD', position: 'CF', nx: 0.52, nz: -0.26 },
    { role: 'FWD', position: 'CF', nx: 0.52, nz: 0.26 },
  ],
  '4-4-2': [
    { role: 'GK', position: 'GK', nx: -0.95, nz: 0 },
    { role: 'DEF', position: 'LB', nx: -0.64, nz: -0.72 },
    { role: 'DEF', position: 'CB', nx: -0.70, nz: -0.26 },
    { role: 'DEF', position: 'CB', nx: -0.70, nz: 0.26 },
    { role: 'DEF', position: 'RB', nx: -0.64, nz: 0.72 },
    { role: 'MID', position: 'LWF', nx: -0.04, nz: -0.70 },
    { role: 'MID', position: 'CMF', nx: -0.14, nz: -0.24 },
    { role: 'MID', position: 'CMF', nx: -0.14, nz: 0.24 },
    { role: 'MID', position: 'RWF', nx: -0.04, nz: 0.70 },
    { role: 'FWD', position: 'CF', nx: 0.48, nz: -0.26 },
    { role: 'FWD', position: 'CF', nx: 0.48, nz: 0.26 },
  ],
  '5-3-2': [
    { role: 'GK', position: 'GK', nx: -0.95, nz: 0 },
    { role: 'DEF', position: 'LB', nx: -0.58, nz: -0.78 },
    { role: 'DEF', position: 'CB', nx: -0.74, nz: -0.44 },
    { role: 'DEF', position: 'CB', nx: -0.76, nz: 0 },
    { role: 'DEF', position: 'CB', nx: -0.74, nz: 0.44 },
    { role: 'DEF', position: 'RB', nx: -0.58, nz: 0.78 },
    { role: 'MID', position: 'CMF', nx: -0.20, nz: -0.38 },
    { role: 'MID', position: 'DMF', nx: -0.28, nz: 0 },
    { role: 'MID', position: 'AMF', nx: -0.04, nz: 0.36 },
    { role: 'FWD', position: 'CF', nx: 0.48, nz: -0.25 },
    { role: 'FWD', position: 'CF', nx: 0.48, nz: 0.25 },
  ],
};

export interface QuadGoalDef {
  teamIndex: number;
  x: number;
  z: number;
  inwardX: number;
  inwardZ: number;
}

export const QUAD_GOALS: QuadGoalDef[] = [
  { teamIndex: 0, x: -PITCH_HALF_X, z: 0, inwardX: 1, inwardZ: 0 },
  { teamIndex: 1, x: PITCH_HALF_X, z: 0, inwardX: -1, inwardZ: 0 },
  { teamIndex: 2, x: 0, z: -PITCH_HALF_Z, inwardX: 0, inwardZ: 1 },
  { teamIndex: 3, x: 0, z: PITCH_HALF_Z, inwardX: 0, inwardZ: -1 },
];

export interface DifficultyTuning {
  reactionInterval: number;
  passAccuracy: number;
  shotAccuracy: number;
  gkReactionSpeed: number;
  pressAggression: number;
  aiSpeedScale: number;
}

export const DIFFICULTY_TUNING: Record<DifficultyLevel, DifficultyTuning> = {
  AMATEUR: {
    reactionInterval: 0.38,
    passAccuracy: 0.80,
    shotAccuracy: 0.72,
    gkReactionSpeed: 0.78,
    pressAggression: 0.65,
    aiSpeedScale: 0.88,
  },
  PRO: {
    reactionInterval: 0.24,
    passAccuracy: 0.89,
    shotAccuracy: 0.84,
    gkReactionSpeed: 0.92,
    pressAggression: 0.88,
    aiSpeedScale: 0.96,
  },
  WORLD_CLASS: {
    reactionInterval: 0.14,
    passAccuracy: 0.96,
    shotAccuracy: 0.93,
    gkReactionSpeed: 1.06,
    pressAggression: 1.04,
    aiSpeedScale: 1.02,
  },
};
