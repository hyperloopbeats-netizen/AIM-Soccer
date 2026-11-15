import {
  DIFFICULTY_TUNING,
  FORMATIONS,
  GOAL_HALF_WIDTH,
  PITCH_HALF_X,
  PITCH_HALF_Z,
  QUAD_GOALS,
  QuadGoalDef,
} from './constants';
import {
  DifficultyLevel,
  FormationId,
  GameFormat,
  Mentality,
  PlayerCard,
  SoccerPlayerState,
} from '../types';
import { getMatrixSkillBoost } from './makeSkillsMatrix';

export type AiBallAction =
  | {
      type: 'SHOOT';
      targetX: number;
      targetZ: number;
      power: number;
      loft: number;
      curl: number;
    }
  | {
      type: 'PASS';
      targetPlayerId: number;
      targetX: number;
      targetZ: number;
      power: number;
      loft: number;
    }
  | {
      type: 'CROSS';
      targetX: number;
      targetZ: number;
      power: number;
      loft: number;
      curl: number;
    }
  | {
      type: 'DRIBBLE';
      moveX: number;
      moveZ: number;
      sprint: boolean;
    };

export interface AiTacticalContext {
  format: GameFormat;
  players: SoccerPlayerState[];
  squadCardsByClub: Record<string, PlayerCard[]>;
  ballX: number;
  ballY: number;
  ballZ: number;
  ballVx: number;
  ballVz: number;
  ballOwnerId: number | null;
  ballOwnerTeamIndex: number | null;
  sideFlip: 1 | -1;
  formationHome: FormationId;
  formationAway: FormationId;
  mentalityHome: Mentality;
  mentalityAway: Mentality;
  difficulty: DifficultyLevel;
  controlledPlayerId: number;
  controlMode: 'PLAYER' | 'AI_VS_AI';
  callForPassActive: boolean;
}

export function getAttackDirection(teamIndex: number, sideFlip: 1 | -1): 1 | -1 {
  const base = teamIndex === 0 ? 1 : -1;
  return (base * sideFlip) as 1 | -1;
}

export function getOwnGoalForTeam(
  teamIndex: number,
  format: GameFormat,
  sideFlip: 1 | -1
): QuadGoalDef {
  if (format === 'QUAD_4WAY') {
    return QUAD_GOALS[teamIndex % 4];
  }
  const atkDir = getAttackDirection(teamIndex, sideFlip);
  return {
    teamIndex,
    x: -atkDir * PITCH_HALF_X,
    z: 0,
    inwardX: atkDir,
    inwardZ: 0,
  };
}

export function getTargetGoalsForTeam(
  teamIndex: number,
  format: GameFormat,
  sideFlip: 1 | -1
): QuadGoalDef[] {
  if (format === 'QUAD_4WAY') {
    return QUAD_GOALS.filter((g) => g.teamIndex !== teamIndex);
  }
  const atkDir = getAttackDirection(teamIndex, sideFlip);
  return [
    {
      teamIndex: 1 - teamIndex,
      x: atkDir * PITCH_HALF_X,
      z: 0,
      inwardX: -atkDir,
      inwardZ: 0,
    },
  ];
}

function pointToSegmentDist(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 0.0001) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const cx = ax + t * abx;
  const cz = az + t * abz;
  return Math.hypot(px - cx, pz - cz);
}

export function computeFormationAnchor(
  player: SoccerPlayerState,
  ctx: AiTacticalContext
): { x: number; z: number } {
  const inPossession = ctx.ballOwnerTeamIndex === player.teamIndex;
  const defending =
    ctx.ballOwnerTeamIndex !== null && ctx.ballOwnerTeamIndex !== player.teamIndex;

  if (ctx.format === 'QUAD_4WAY') {
    const ownGoal = getOwnGoalForTeam(player.teamIndex, 'QUAD_4WAY', ctx.sideFlip);
    const isHoriz = Math.abs(ownGoal.inwardX) > 0.5;

    if (player.role === 'GK') {
      const distToBall = Math.hypot(ctx.ballX - ownGoal.x, ctx.ballZ - ownGoal.z);
      const stepOut = Math.max(1.8, Math.min(4.8, distToBall * 0.12));
      if (isHoriz) {
        return {
          x: ownGoal.x + ownGoal.inwardX * stepOut,
          z: Math.max(-GOAL_HALF_WIDTH * 0.85, Math.min(GOAL_HALF_WIDTH * 0.85, ctx.ballZ * 0.25)),
        };
      }
      return {
        x: Math.max(-GOAL_HALF_WIDTH * 0.85, Math.min(GOAL_HALF_WIDTH * 0.85, ctx.ballX * 0.25)),
        z: ownGoal.z + ownGoal.inwardZ * stepOut,
      };
    }

    const depthFactor =
      player.role === 'DEF' ? 0.62 : player.role === 'MID' ? 0.36 : 0.14;
    const lateralOffset = (player.slotIndex % 2 === 0 ? 1 : -1) * 6.2;

    let tx = ownGoal.x * depthFactor + ctx.ballX * (inPossession ? 0.30 : 0.20) + ownGoal.inwardZ * lateralOffset;
    let tz = ownGoal.z * depthFactor + ctx.ballZ * (inPossession ? 0.30 : 0.20) - ownGoal.inwardX * lateralOffset;

    if (inPossession && player.role === 'FWD') {
      tx += ownGoal.inwardX * 11;
      tz += ownGoal.inwardZ * 8;
    }

    tx = Math.max(-PITCH_HALF_X + 3.0, Math.min(PITCH_HALF_X - 3.0, tx));
    tz = Math.max(-PITCH_HALF_Z + 2.5, Math.min(PITCH_HALF_Z - 2.5, tz));
    return { x: tx, z: tz };
  }

  // Full 11v11 Tactical Formation Anchor (respecting custom card nx/nz from Game Plan!)
  const atkDir = getAttackDirection(player.teamIndex, ctx.sideFlip);
  const formation = player.teamIndex === 0 ? ctx.formationHome : ctx.formationAway;
  const mentality = player.teamIndex === 0 ? ctx.mentalityHome : ctx.mentalityAway;
  const clubCards = ctx.squadCardsByClub[player.clubId];
  const card = clubCards?.[player.slotIndex];
  const fallbackSlot = FORMATIONS[formation][player.slotIndex] || FORMATIONS[formation][1];

  let nx = card ? card.nx : fallbackSlot.nx;
  let nz = card ? card.nz : fallbackSlot.nz;

  if (player.role === 'GK') {
    const goalX = -atkDir * PITCH_HALF_X;
    const distFromGoal = Math.hypot(ctx.ballX - goalX, ctx.ballZ);
    const stepOut = Math.max(1.8, Math.min(7.5, distFromGoal * 0.13));
    const angle = Math.atan2(ctx.ballZ, ctx.ballX - goalX);
    const targetX = goalX + Math.cos(angle) * stepOut;
    const targetZ = Math.max(
      -GOAL_HALF_WIDTH * 0.88,
      Math.min(GOAL_HALF_WIDTH * 0.88, Math.sin(angle) * stepOut * 1.15)
    );
    return { x: targetX, z: targetZ };
  }

  if (inPossession) {
    // Fullbacks & wingers stretch width, forwards push onto shoulder of defense
    nx += player.role === 'DEF' ? 0.14 : player.role === 'MID' ? 0.18 : 0.22;
    if (player.position === 'LB' || player.position === 'RB' || player.position === 'LWF' || player.position === 'RWF') {
      nz *= 1.12;
    }
  } else if (defending) {
    if (mentality === 'LOW_BLOCK') {
      nx -= 0.18;
      nz *= 0.82;
    } else if (mentality === 'HIGH_PRESS') {
      nx += 0.15;
      nz *= 0.94;
    } else {
      nx -= 0.08;
      nz *= 0.88;
    }
  }

  // Whole-team block shifts dynamically with ball on 105m pitch
  const ballNormX = (ctx.ballX / PITCH_HALF_X) * atkDir;
  nx = Math.max(-0.84, Math.min(0.86, nx + ballNormX * 0.24));

  const ballShiftZ = (ctx.ballZ / PITCH_HALF_Z) * 7.8;
  let worldX = nx * atkDir * (PITCH_HALF_X - 4.0);
  let worldZ = nz * (PITCH_HALF_Z - 4.5) + ballShiftZ;

  // Dynamic Forward Runs & Support Triangles when teammate has ball
  if (inPossession && ctx.ballOwnerId !== player.id) {
    const owner = ctx.players.find((p) => p.id === ctx.ballOwnerId);
    if (owner) {
      const distToOwner = Math.hypot(worldX - owner.x, worldZ - owner.z);
      if (distToOwner < 8.5) {
        worldX += atkDir * 6.5;
        worldZ += worldZ >= owner.z ? 5.5 : -5.5;
      }
      if (player.role === 'FWD') {
        worldX = Math.max(
          -PITCH_HALF_X + 6,
          Math.min(PITCH_HALF_X - 6, Math.max(worldX * atkDir, owner.x * atkDir + 13) * atkDir)
        );
      }
    }
  }

  worldX = Math.max(-PITCH_HALF_X + 2.8, Math.min(PITCH_HALF_X - 2.8, worldX));
  worldZ = Math.max(-PITCH_HALF_Z + 2.2, Math.min(PITCH_HALF_Z - 2.2, worldZ));
  return { x: worldX, z: worldZ };
}

export function decideAiBallCarrierAction(
  carrier: SoccerPlayerState,
  ctx: AiTacticalContext
): AiBallAction {
  const tuning = DIFFICULTY_TUNING[ctx.difficulty];
  const opponents = ctx.players.filter((p) => p.teamIndex !== carrier.teamIndex);
  const teammates = ctx.players.filter(
    (p) => p.teamIndex === carrier.teamIndex && p.id !== carrier.id
  );
  const targetGoals = getTargetGoalsForTeam(carrier.teamIndex, ctx.format, ctx.sideFlip);

  let bestGoal = targetGoals[0];
  let bestGoalDist = Math.hypot(bestGoal.x - carrier.x, bestGoal.z - carrier.z);
  for (const g of targetGoals) {
    const d = Math.hypot(g.x - carrier.x, g.z - carrier.z);
    if (d < bestGoalDist) {
      bestGoalDist = d;
      bestGoal = g;
    }
  }

  const oppGk = opponents.find(
    (p) => p.teamIndex === bestGoal.teamIndex && p.role === 'GK'
  );

  // 1. Goalkeeper distribution
  if (carrier.role === 'GK') {
    const ownGoal = getOwnGoalForTeam(carrier.teamIndex, ctx.format, ctx.sideFlip);
    let bestMate: SoccerPlayerState | null = null;
    let bestScore = -Infinity;
    for (const mate of teammates) {
      const dist = Math.hypot(mate.x - carrier.x, mate.z - carrier.z);
      if (dist > 48) continue;
      const safety = opponents.reduce(
        (minD, opp) =>
          Math.min(
            minD,
            pointToSegmentDist(opp.x, opp.z, carrier.x, carrier.z, mate.x, mate.z)
          ),
        Infinity
      );
      const space = opponents.reduce(
        (minD, opp) => Math.min(minD, Math.hypot(opp.x - mate.x, opp.z - mate.z)),
        Infinity
      );
      const forward =
        (mate.x - carrier.x) * ownGoal.inwardX + (mate.z - carrier.z) * ownGoal.inwardZ;
      const score = safety * 2.1 + space * 1.0 + forward * 0.22;
      if (score > bestScore) {
        bestScore = score;
        bestMate = mate;
      }
    }
    if (bestMate) {
      const dist = Math.hypot(bestMate.x - carrier.x, bestMate.z - carrier.z);
      const power = Math.max(15, Math.min(28, 12 + dist * 0.45));
      return {
        type: 'PASS',
        targetPlayerId: bestMate.id,
        targetX: bestMate.x + bestMate.vx * 0.3,
        targetZ: bestMate.z + bestMate.vz * 0.3,
        power,
        loft: dist > 22 ? 5.2 : 0.7,
      };
    }
  }

  // 2. Shot Evaluation (realistic shooting zone < 27m on 105m pitch)
  const isHorizGoal = Math.abs(bestGoal.inwardX) > 0.5;
  const distAlongNormal = isHorizGoal
    ? (bestGoal.x - carrier.x) * -bestGoal.inwardX
    : (bestGoal.z - carrier.z) * -bestGoal.inwardZ;
  const lateralOffset = isHorizGoal ? Math.abs(carrier.z) : Math.abs(carrier.x);
  const anglePenalty = lateralOffset / Math.max(5, Math.abs(distAlongNormal));
  const finMatrixBoost = getMatrixSkillBoost(carrier.skills, carrier.skillMatrix, 'CLINICAL_FINISHER', 4.5);
  const knuckleBoost = getMatrixSkillBoost(carrier.skills, carrier.skillMatrix, 'KNUCKLE_SHOT', 3.0);

  if (bestGoalDist < 27.5 && distAlongNormal > 2.0 && anglePenalty < 1.35) {
    let aimX = bestGoal.x;
    let aimZ = bestGoal.z;
    if (isHorizGoal) {
      const gkZ = oppGk ? oppGk.z : 0;
      const cornerZ = gkZ >= 0 ? -GOAL_HALF_WIDTH * 0.76 : GOAL_HALF_WIDTH * 0.76;
      aimZ = cornerZ + (Math.random() - 0.5) * (1 - tuning.shotAccuracy) * 2.1;
    } else {
      const gkX = oppGk ? oppGk.x : 0;
      const cornerX = gkX >= 0 ? -GOAL_HALF_WIDTH * 0.76 : GOAL_HALF_WIDTH * 0.76;
      aimX = cornerX + (Math.random() - 0.5) * (1 - tuning.shotAccuracy) * 2.1;
    }

    const laneClearance = opponents.reduce((minD, opp) => {
      if (opp.role === 'GK') return minD;
      return Math.min(
        minD,
        pointToSegmentDist(opp.x, opp.z, carrier.x, carrier.z, aimX, aimZ)
      );
    }, Infinity);

    const shotScore =
      (27.5 - bestGoalDist) * 1.35 +
      (laneClearance > 1.2 ? 9 : -4) -
      anglePenalty * 6.0 +
      finMatrixBoost * 2.2;

    if (shotScore > 13.0) {
      const shotSpeed = Math.min(34.5, (23.0 + bestGoalDist * 0.36) * (1 + knuckleBoost * 0.04));
      const loft = Math.min(6.4, 2.0 + bestGoalDist * 0.14);
      const curl = isHorizGoal
        ? Math.sign(-aimZ || 1) * 1.75
        : Math.sign(-aimX || 1) * 1.5;
      return {
        type: 'SHOOT',
        targetX: aimX,
        targetZ: aimZ,
        power: shotSpeed,
        loft,
        curl,
      };
    }
  }

  // 3. Wide Cross Evaluation in 11v11
  if (
    thisWayIsWingCross(carrier, bestGoal, isHorizGoal, ctx.format) &&
    teammates.some((m) => m.role === 'FWD' && Math.abs(m.z) < 11)
  ) {
    const targetBoxX = bestGoal.x + bestGoal.inwardX * 9.5;
    const striker = teammates.find((m) => m.role === 'FWD' && Math.abs(m.z) < 10);
    const targetZ = striker ? striker.z : 0;
    const dist = Math.hypot(targetBoxX - carrier.x, targetZ - carrier.z);
    if (dist > 10 && dist < 34) {
      return {
        type: 'CROSS',
        targetX: targetBoxX,
        targetZ,
        power: Math.min(26, 15 + dist * 0.35),
        loft: 5.8,
        curl: -Math.sign(carrier.z || 1) * 2.2,
      };
    }
  }

  // 4. Nearest opponent pressure check
  let nearestOppDist = Infinity;
  let nearestOpp: SoccerPlayerState | null = null;
  for (const opp of opponents) {
    const d = Math.hypot(opp.x - carrier.x, opp.z - carrier.z);
    if (d < nearestOppDist) {
      nearestOppDist = d;
      nearestOpp = opp;
    }
  }

  // 5. Evaluate Pass & Switch Options across 105m pitch
  const toGoalDx = (bestGoal.x - carrier.x) / Math.max(0.1, bestGoalDist);
  const toGoalDz = (bestGoal.z - carrier.z) / Math.max(0.1, bestGoalDist);

  let bestPassMate: SoccerPlayerState | null = null;
  let bestPassScore = -Infinity;
  let bestPassLeadX = 0;
  let bestPassLeadZ = 0;

  for (const mate of teammates) {
    if (mate.role === 'GK' && nearestOppDist > 6.5) continue;

    const dist = Math.hypot(mate.x - carrier.x, mate.z - carrier.z);
    if (dist < 4.5 || dist > 45) continue;

    const leadTime = Math.min(0.55, dist / 26);
    const leadX = Math.max(
      -PITCH_HALF_X + 2.5,
      Math.min(PITCH_HALF_X - 2.5, mate.x + mate.vx * leadTime)
    );
    const leadZ = Math.max(
      -PITCH_HALF_Z + 2.0,
      Math.min(PITCH_HALF_Z - 2.0, mate.z + mate.vz * leadTime)
    );

    const laneSafety = opponents.reduce(
      (minD, opp) =>
        Math.min(minD, pointToSegmentDist(opp.x, opp.z, carrier.x, carrier.z, leadX, leadZ)),
      Infinity
    );

    if (laneSafety < 1.0) continue;

    const receiverSpace = opponents.reduce(
      (minD, opp) => Math.min(minD, Math.hypot(opp.x - leadX, opp.z - leadZ)),
      Infinity
    );

    const forwardGain = (leadX - carrier.x) * toGoalDx + (leadZ - carrier.z) * toGoalDz;
    let score =
      forwardGain * 0.85 +
      Math.min(7, laneSafety) * 2.3 +
      Math.min(7, receiverSpace) * 1.4 -
      dist * 0.09;

    if (
      ctx.controlMode === 'PLAYER' &&
      ctx.callForPassActive &&
      mate.id === ctx.controlledPlayerId
    ) {
      score += 26;
    }

    if (score > bestPassScore) {
      bestPassScore = score;
      bestPassMate = mate;
      bestPassLeadX = leadX;
      bestPassLeadZ = leadZ;
    }
  }

  const underHeavyPressure = nearestOppDist < 3.6;
  const passThreshold = underHeavyPressure ? 2.5 : 10.2;

  if (bestPassMate && bestPassScore > passThreshold) {
    const passDist = Math.hypot(bestPassLeadX - carrier.x, bestPassLeadZ - carrier.z);
    const passMatrixBoost = getMatrixSkillBoost(
      carrier.skills,
      carrier.skillMatrix,
      'ONE_TOUCH_PASS',
      1.0
    );
    const skillAcc = Math.max(0.35, 1.0 - passMatrixBoost * 0.48);
    const missSpread = (1 - tuning.passAccuracy) * 1.7 * skillAcc;
    const targetX = bestPassLeadX + (Math.random() - 0.5) * missSpread;
    const targetZ = bestPassLeadZ + (Math.random() - 0.5) * missSpread;
    const speed = Math.max(14.5, Math.min(28.0, 11.0 + passDist * 0.45));
    const loft = passDist > 26 ? 4.4 : 0.35;
    return {
      type: 'PASS',
      targetPlayerId: bestPassMate.id,
      targetX,
      targetZ,
      power: speed,
      loft,
    };
  }

  // 6. Dribble toward bestGoal with defender evasion
  let dirX = toGoalDx;
  let dirZ = toGoalDz;

  if (carrier.z > PITCH_HALF_Z - 4.0) dirZ -= 0.7;
  if (carrier.z < -PITCH_HALF_Z + 4.0) dirZ += 0.7;
  if (carrier.x > PITCH_HALF_X - 4.0) dirX -= 0.7;
  if (carrier.x < -PITCH_HALF_X + 4.0) dirX += 0.7;

  if (nearestOpp && nearestOppDist < 5.5) {
    const awayX = carrier.x - nearestOpp.x;
    const awayZ = carrier.z - nearestOpp.z;
    const mag = Math.max(0.1, Math.hypot(awayX, awayZ));
    dirX += (awayX / mag) * 0.7;
    dirZ += (awayZ / mag) * 1.05;
  }

  const len = Math.max(0.01, Math.hypot(dirX, dirZ));
  return {
    type: 'DRIBBLE',
    moveX: dirX / len,
    moveZ: dirZ / len,
    sprint: nearestOppDist > 4.2 && carrier.stamina > 0.25,
  };
}

function thisWayIsWingCross(
  carrier: SoccerPlayerState,
  bestGoal: QuadGoalDef,
  isHoriz: boolean,
  format: GameFormat
): boolean {
  if (format !== 'CUP_2V2' || !isHoriz) return false;
  const distToGoalX = Math.abs(bestGoal.x - carrier.x);
  return distToGoalX < 22 && Math.abs(carrier.z) > 16;
}

export function assignDefensiveRoles(
  teamIndex: number,
  ctx: AiTacticalContext
): { presserId: number | null; shadowId: number | null; secondCoverId: number | null } {
  const defenders = ctx.players.filter(
    (p) => p.teamIndex === teamIndex && p.role !== 'GK'
  );
  if (defenders.length === 0) {
    return { presserId: null, shadowId: null, secondCoverId: null };
  }

  const sorted = [...defenders].sort(
    (a, b) =>
      Math.hypot(a.x - ctx.ballX, a.z - ctx.ballZ) -
      Math.hypot(b.x - ctx.ballX, b.z - ctx.ballZ)
  );

  let presserId: number | null = sorted[0]?.id ?? null;
  if (ctx.controlMode === 'PLAYER' && presserId === ctx.controlledPlayerId) {
    const user = sorted[0];
    if (user && Math.hypot(user.x - ctx.ballX, user.z - ctx.ballZ) < 10.5) {
      presserId = sorted[1]?.id ?? null;
    }
  }

  const shadowCandidate = sorted.find(
    (p) => p.id !== presserId && (ctx.controlMode !== 'PLAYER' || p.id !== ctx.controlledPlayerId)
  );
  const secondCover = sorted.find(
    (p) =>
      p.id !== presserId &&
      p.id !== shadowCandidate?.id &&
      (ctx.controlMode !== 'PLAYER' || p.id !== ctx.controlledPlayerId)
  );

  return {
    presserId,
    shadowId: shadowCandidate?.id ?? null,
    secondCoverId: secondCover?.id ?? null,
  };
}
