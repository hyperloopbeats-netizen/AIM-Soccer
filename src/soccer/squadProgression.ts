import { FORMATIONS } from './constants';
import {
  assignSkillsFromMatrix,
  computePlayerSkillMatrix,
  derivePlayerMake,
  MAKE_CATALOG,
} from './makeSkillsMatrix';
import {
  AdaptiveSkill,
  AdaptiveSkillId,
  ClubId,
  ClubInfo,
  FormationId,
  PlayerAttributes,
  PlayerCard,
  PlayerMatchTelemetry,
  PlayerUpgradeSummary,
  SpecificPosition,
} from '../types';

const SQUADS_STORAGE_KEY = 'aim_kick_squads_v2';

export const ADAPTIVE_SKILL_CATALOG: Record<AdaptiveSkillId, Omit<AdaptiveSkill, 'tier'>> = {
  ONE_TOUCH_PASS: {
    id: 'ONE_TOUCH_PASS',
    name: 'One-Touch Pass',
    description: 'Boosts first-time pass accuracy and tempo under pressure.',
  },
  CLINICAL_FINISHER: {
    id: 'CLINICAL_FINISHER',
    name: 'Clinical Finisher',
    description: 'Increases shot precision toward far corners inside the box.',
  },
  DOUBLE_TOUCH: {
    id: 'DOUBLE_TOUCH',
    name: 'Double Touch',
    description: 'Faster step-over burst with wider defender stun radius.',
  },
  PINPOINT_CROSS: {
    id: 'PINPOINT_CROSS',
    name: 'Pinpoint Crossing',
    description: 'Whipped curling crosses find strikers cleanly in the box.',
  },
  INTERCEPTION: {
    id: 'INTERCEPTION',
    name: 'Interception',
    description: 'Extends jockey reach to cut off opposition passing lanes.',
  },
  KNUCKLE_SHOT: {
    id: 'KNUCKLE_SHOT',
    name: 'Knuckle Strike',
    description: 'High-power flick shots dip violently past goalkeepers.',
  },
  PHYSICAL_SHIELD: {
    id: 'PHYSICAL_SHIELD',
    name: 'Physical Shield',
    description: 'Dominates shoulder-to-shoulder duels and ball protection.',
  },
  AERIAL_DOMINANCE: {
    id: 'AERIAL_DOMINANCE',
    name: 'Aerial Fortress',
    description: 'Higher vertical leap on headers and defensive clearances.',
  },
  SWEEPER_KEEPER: {
    id: 'SWEEPER_KEEPER',
    name: 'Sweeper Keeper',
    description: 'Rapid diving reflexes and longer distribution throws.',
  },
};

function defaultAttributesForPos(
  pos: SpecificPosition,
  idx: number,
  worldRank: number
): PlayerAttributes {
  const rankBonus = Math.max(0, 6 - worldRank);
  const boost = (idx % 3) * 2 + Math.floor(rankBonus * 0.6);
  switch (pos) {
    case 'GK':
      return { pace: 66, shooting: 48, passing: 78 + rankBonus, dribbling: 62, defending: 86 + Math.min(8, boost), physical: 85 };
    case 'CB':
      return { pace: 78 + boost, shooting: 58, passing: 77, dribbling: 71, defending: 88 + Math.min(9, boost), physical: 88 };
    case 'LB':
    case 'RB':
      return { pace: 87 + Math.min(9, boost), shooting: 69, passing: 82, dribbling: 83, defending: 82 + Math.floor(rankBonus * 0.5), physical: 80 };
    case 'DMF':
      return { pace: 79, shooting: 74, passing: 87 + Math.min(8, boost), dribbling: 82, defending: 86, physical: 86 };
    case 'CMF':
      return { pace: 82, shooting: 78, passing: 88 + Math.min(8, boost), dribbling: 86, defending: 78, physical: 80 };
    case 'AMF':
      return { pace: 85, shooting: 84, passing: 89 + Math.min(8, boost), dribbling: 90, defending: 62, physical: 74 };
    case 'LWF':
    case 'RWF':
      return { pace: 90 + Math.min(8, boost), shooting: 84, passing: 83, dribbling: 90, defending: 56, physical: 74 };
    case 'CF':
      return { pace: 88 + Math.min(8, boost), shooting: 89 + Math.min(8, boost), passing: 79, dribbling: 86, defending: 54, physical: 85 };
  }
}

export function createSquadForClub(club: ClubInfo): PlayerCard[] {
  const slots = FORMATIONS[club.defaultFormation];
  return club.roster.map((bio, idx) => {
    const slot = slots[idx] || slots[1];
    const attrs = defaultAttributesForPos(bio.position, idx, club.worldRank);
    const make = derivePlayerMake(bio.position, attrs, idx);
    const makeMeta = MAKE_CATALOG[make];
    const skillMatrix = computePlayerSkillMatrix(make, attrs);
    const rankLift = club.worldRank <= 3 ? 2 : club.worldRank <= 6 ? 1 : 0;
    const ovr = Math.min(96, 85 + rankLift + ((idx * 3 + bio.jersey) % 7));
    const rarity: PlayerCard['rarity'] =
      ovr >= 91 ? 'LEGENDARY' : ovr >= 88 ? 'EPIC' : ovr >= 86 ? 'FEATURED' : 'STANDARD';

    return {
      uid: `${club.id}_${bio.jersey}_${idx}`,
      clubId: club.id,
      jersey: bio.jersey,
      name: bio.name,
      role: slot.role,
      position: bio.position,
      make,
      makeLabel: makeMeta.label,
      skillMatrix,
      ovr,
      baseOvr: ovr,
      level: 1,
      xp: 0,
      xpToNext: 100,
      rarity,
      nx: slot.nx,
      nz: slot.nz,
      attributes: attrs,
      skills: assignSkillsFromMatrix(skillMatrix, ovr, ADAPTIVE_SKILL_CATALOG),
    };
  });
}

export function loadAllSquads(clubs: Record<ClubId, ClubInfo>): Record<ClubId, PlayerCard[]> {
  const allKeys = Object.keys(clubs) as ClubId[];
  const defaults = {} as Record<ClubId, PlayerCard[]>;
  for (const cId of allKeys) {
    defaults[cId] = createSquadForClub(clubs[cId]);
  }
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(SQUADS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<ClubId, PlayerCard[]>>;
    allKeys.forEach((cId) => {
      const saved = parsed[cId];
      if (Array.isArray(saved) && saved.length === 11 && saved[0]?.skillMatrix) {
        defaults[cId] = saved;
      }
    });
  } catch {
    // Fallback cleanly
  }
  return defaults;
}

export function saveAllSquads(squads: Record<ClubId, PlayerCard[]>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SQUADS_STORAGE_KEY, JSON.stringify(squads));
  } catch {
    // Ignore storage limits
  }
}

export function applyFormationToSquad(cards: PlayerCard[], formation: FormationId): PlayerCard[] {
  const slots = FORMATIONS[formation];
  return cards.map((card, idx) => {
    const slot = slots[idx] || slots[1];
    return {
      ...card,
      role: slot.role,
      position: slot.position,
      nx: slot.nx,
      nz: slot.nz,
    };
  });
}

export function swapSquadCards(cards: PlayerCard[], idxA: number, idxB: number): PlayerCard[] {
  if (idxA === idxB || idxA < 0 || idxB < 0 || idxA >= cards.length || idxB >= cards.length) {
    return cards;
  }
  const next = [...cards];
  const a = next[idxA];
  const b = next[idxB];
  // Swap player identity/stats while preserving slot tactical anchor coordinates!
  next[idxA] = {
    ...b,
    role: a.role,
    position: a.position,
    nx: a.nx,
    nz: a.nz,
  };
  next[idxB] = {
    ...a,
    role: b.role,
    position: b.position,
    nx: b.nx,
    nz: b.nz,
  };
  return next;
}

export function moveCardAnchor(
  cards: PlayerCard[],
  idx: number,
  nx: number,
  nz: number
): PlayerCard[] {
  return cards.map((card, i) =>
    i === idx
      ? {
          ...card,
          nx: Math.max(-0.96, Math.min(0.86, nx)),
          nz: Math.max(-0.88, Math.min(0.88, nz)),
        }
      : card
  );
}

/**
 * Post-Match Organic Growth Loop:
 * Evaluates match telemetry, assigns Ratings (5.0-9.9), awards XP, levels up OVR/attributes,
 * and evolves adaptive skills when players hit gameplay milestones!
 */
export function applyPostMatchEvolution(
  cards: PlayerCard[],
  telemetry: Record<string, PlayerMatchTelemetry>,
  teamWon: boolean
): { updatedCards: PlayerCard[]; report: PlayerUpgradeSummary[] } {
  const report: PlayerUpgradeSummary[] = [];

  const updatedCards = cards.map((card) => {
    const t = telemetry[card.uid];
    const goals = t?.goals ?? 0;
    const assists = t?.assists ?? 0;
    const passes = t?.passesCompleted ?? 0;
    const tackles = (t?.tacklesWon ?? 0) + (t?.interceptions ?? 0);
    const saves = t?.saves ?? 0;
    const skills = t?.skillBeats ?? 0;
    const duels = (t?.duelsWon ?? 0) + (t?.headersWon ?? 0);

    const rawRating =
      6.1 +
      (teamWon ? 0.45 : 0) +
      goals * 1.15 +
      assists * 0.75 +
      Math.min(1.1, passes * 0.08) +
      Math.min(1.0, tackles * 0.25) +
      Math.min(1.2, saves * 0.4) +
      Math.min(0.8, skills * 0.35) +
      Math.min(0.6, duels * 0.18);
    const matchRating = Number(Math.min(9.9, Math.max(5.2, rawRating)).toFixed(1));

    const xpEarned = Math.round(
      28 +
        (teamWon ? 24 : 8) +
        goals * 42 +
        assists * 26 +
        passes * 4 +
        tackles * 11 +
        saves * 16 +
        skills * 15
    );

    const oldOvr = card.ovr;
    const oldLevel = card.level;
    let xp = card.xp + xpEarned;
    let xpToNext = card.xpToNext;
    let level = card.level;
    let ovr = card.ovr;
    const attrs = { ...card.attributes };
    let upgradedStatLabel = 'Match Sharpness';

    while (xp >= xpToNext && level < 25) {
      xp -= xpToNext;
      level += 1;
      xpToNext = Math.round(xpToNext * 1.18);
      if (ovr < 99) ovr += 1;
      if (goals > 0 || card.role === 'FWD') {
        attrs.shooting = Math.min(99, attrs.shooting + 2);
        attrs.pace = Math.min(99, attrs.pace + 1);
        upgradedStatLabel = '+2 SHO / +1 PAC';
      } else if (tackles > 0 || card.role === 'DEF' || card.role === 'GK') {
        attrs.defending = Math.min(99, attrs.defending + 2);
        attrs.physical = Math.min(99, attrs.physical + 1);
        upgradedStatLabel = '+2 DEF / +1 PHY';
      } else {
        attrs.passing = Math.min(99, attrs.passing + 2);
        attrs.dribbling = Math.min(99, attrs.dribbling + 1);
        upgradedStatLabel = '+2 PAS / +1 DRI';
      }
    }

    // Adaptive Skill Evolution based on in-match actions!
    const nextSkills = card.skills.map((s) => ({ ...s }));
    let unlockedSkill: AdaptiveSkill | null = null;
    const tryUnlockOrUpgrade = (skillId: AdaptiveSkillId) => {
      const existing = nextSkills.find((s) => s.id === skillId);
      if (existing) {
        if (existing.tier < 3) {
          existing.tier = (existing.tier + 1) as 1 | 2 | 3;
          unlockedSkill = existing;
        }
      } else if (nextSkills.length < 4) {
        const added: AdaptiveSkill = { ...ADAPTIVE_SKILL_CATALOG[skillId], tier: 1 };
        nextSkills.push(added);
        unlockedSkill = added;
      }
    };

    if (goals >= 2 || (goals >= 1 && (t?.shotsOnTarget ?? 0) >= 2)) {
      tryUnlockOrUpgrade('KNUCKLE_SHOT');
    } else if (passes >= 6) {
      tryUnlockOrUpgrade('ONE_TOUCH_PASS');
    } else if (tackles >= 2) {
      tryUnlockOrUpgrade('INTERCEPTION');
    } else if (skills >= 2) {
      tryUnlockOrUpgrade('DOUBLE_TOUCH');
    } else if (duels >= 2) {
      tryUnlockOrUpgrade('PHYSICAL_SHIELD');
    } else if (saves >= 2) {
      tryUnlockOrUpgrade('SWEEPER_KEEPER');
    }

    const rarity: PlayerCard['rarity'] =
      ovr >= 94 ? 'LEGENDARY' : ovr >= 90 ? 'EPIC' : ovr >= 87 ? 'FEATURED' : card.rarity;

    report.push({
      uid: card.uid,
      name: card.name,
      jersey: card.jersey,
      position: card.position,
      matchRating,
      xpEarned,
      oldOvr,
      newOvr: ovr,
      oldLevel,
      newLevel: level,
      unlockedSkill,
      upgradedStatLabel,
    });

    return {
      ...card,
      ovr,
      level,
      xp,
      xpToNext,
      rarity,
      attributes: attrs,
      skills: nextSkills,
    };
  });

  // Sort report highlights by highest match rating first
  report.sort((a, b) => b.matchRating - a.matchRating);
  return { updatedCards, report };
}
