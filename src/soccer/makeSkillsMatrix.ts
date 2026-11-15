import {
  AdaptiveSkill,
  AdaptiveSkillId,
  PlayerAttributes,
  PlayerMakeId,
  SpecificPosition,
} from '../types';

export const ALL_SKILL_IDS: AdaptiveSkillId[] = [
  'ONE_TOUCH_PASS',
  'CLINICAL_FINISHER',
  'DOUBLE_TOUCH',
  'PINPOINT_CROSS',
  'INTERCEPTION',
  'KNUCKLE_SHOT',
  'PHYSICAL_SHIELD',
  'AERIAL_DOMINANCE',
  'SWEEPER_KEEPER',
];

export const ALL_MAKE_IDS: PlayerMakeId[] = [
  'SWEEPER_SHOTSTOPPER',
  'BALL_PLAYING_STOPPER',
  'INVERTED_WINGBACK',
  'DEEP_LYING_PLAYMAKER',
  'BOX_TO_BOX_ENGINE',
  'CREATIVE_NO10',
  'INVERTED_WINGER',
  'POACHER_FINISHER',
  'FALSE_NINE_LINK',
];

export interface MakeMeta {
  id: PlayerMakeId;
  label: string;
  shortLabel: string;
  summary: string;
}

export const MAKE_CATALOG: Record<PlayerMakeId, MakeMeta> = {
  SWEEPER_SHOTSTOPPER: {
    id: 'SWEEPER_SHOTSTOPPER',
    label: 'Sweeper Shotstopper',
    shortLabel: 'SW-GK',
    summary: 'Commands the penalty box with rapid dive reflexes and long distribution passes.',
  },
  BALL_PLAYING_STOPPER: {
    id: 'BALL_PLAYING_STOPPER',
    label: 'Ball-Playing Stopper',
    shortLabel: 'BP-CB',
    summary: 'Aerial fortress on crosses who breaks the first press line cleanly.',
  },
  INVERTED_WINGBACK: {
    id: 'INVERTED_WINGBACK',
    label: 'Inverted Wingback',
    shortLabel: 'IWB',
    summary: 'High-pace flank defender with whipped curlers and intercept awareness.',
  },
  DEEP_LYING_PLAYMAKER: {
    id: 'DEEP_LYING_PLAYMAKER',
    label: 'Deep-Lying Playmaker',
    shortLabel: 'DLP',
    summary: 'Dictates midfield tempo through one-touch distribution and lane interceptions.',
  },
  BOX_TO_BOX_ENGINE: {
    id: 'BOX_TO_BOX_ENGINE',
    label: 'Box-to-Box Engine',
    shortLabel: 'B2B',
    summary: 'Relentless two-way transition runner excelling at shielding and late runs.',
  },
  CREATIVE_NO10: {
    id: 'CREATIVE_NO10',
    label: 'Creative Maestro #10',
    shortLabel: 'AM-10',
    summary: 'Unlocks compact blocks with disguised through balls, double touches, and dip shots.',
  },
  INVERTED_WINGER: {
    id: 'INVERTED_WINGER',
    label: 'Inverted Winger',
    shortLabel: 'IW',
    summary: 'Cuts inside at pace with step-over bursts and bending far-post strikes.',
  },
  POACHER_FINISHER: {
    id: 'POACHER_FINISHER',
    label: 'Clinical Poacher',
    shortLabel: 'CF-P',
    summary: 'Lethal box predator built for first-time finishes, headers, and knuckle strikes.',
  },
  FALSE_NINE_LINK: {
    id: 'FALSE_NINE_LINK',
    label: 'False Nine Linker',
    shortLabel: 'F9',
    summary: 'Drops between lines to shield possession, combine quickly, and bend shots.',
  },
};

/**
 * 9 × 9 Canonical Make-to-Skills Affinity Matrix (0.10 to 0.98 base weight).
 * Defines how strongly each athlete Make maps onto every footballing skill.
 */
export const MAKE_TO_SKILLS_MATRIX: Record<PlayerMakeId, Record<AdaptiveSkillId, number>> = {
  SWEEPER_SHOTSTOPPER: {
    ONE_TOUCH_PASS: 0.62,
    CLINICAL_FINISHER: 0.12,
    DOUBLE_TOUCH: 0.18,
    PINPOINT_CROSS: 0.44,
    INTERCEPTION: 0.72,
    KNUCKLE_SHOT: 0.25,
    PHYSICAL_SHIELD: 0.68,
    AERIAL_DOMINANCE: 0.84,
    SWEEPER_KEEPER: 0.98,
  },
  BALL_PLAYING_STOPPER: {
    ONE_TOUCH_PASS: 0.70,
    CLINICAL_FINISHER: 0.22,
    DOUBLE_TOUCH: 0.24,
    PINPOINT_CROSS: 0.42,
    INTERCEPTION: 0.91,
    KNUCKLE_SHOT: 0.34,
    PHYSICAL_SHIELD: 0.90,
    AERIAL_DOMINANCE: 0.96,
    SWEEPER_KEEPER: 0.10,
  },
  INVERTED_WINGBACK: {
    ONE_TOUCH_PASS: 0.78,
    CLINICAL_FINISHER: 0.44,
    DOUBLE_TOUCH: 0.72,
    PINPOINT_CROSS: 0.94,
    INTERCEPTION: 0.86,
    KNUCKLE_SHOT: 0.52,
    PHYSICAL_SHIELD: 0.66,
    AERIAL_DOMINANCE: 0.54,
    SWEEPER_KEEPER: 0.10,
  },
  DEEP_LYING_PLAYMAKER: {
    ONE_TOUCH_PASS: 0.96,
    CLINICAL_FINISHER: 0.48,
    DOUBLE_TOUCH: 0.64,
    PINPOINT_CROSS: 0.78,
    INTERCEPTION: 0.92,
    KNUCKLE_SHOT: 0.66,
    PHYSICAL_SHIELD: 0.78,
    AERIAL_DOMINANCE: 0.58,
    SWEEPER_KEEPER: 0.10,
  },
  BOX_TO_BOX_ENGINE: {
    ONE_TOUCH_PASS: 0.84,
    CLINICAL_FINISHER: 0.68,
    DOUBLE_TOUCH: 0.70,
    PINPOINT_CROSS: 0.72,
    INTERCEPTION: 0.85,
    KNUCKLE_SHOT: 0.74,
    PHYSICAL_SHIELD: 0.92,
    AERIAL_DOMINANCE: 0.76,
    SWEEPER_KEEPER: 0.10,
  },
  CREATIVE_NO10: {
    ONE_TOUCH_PASS: 0.95,
    CLINICAL_FINISHER: 0.82,
    DOUBLE_TOUCH: 0.93,
    PINPOINT_CROSS: 0.84,
    INTERCEPTION: 0.46,
    KNUCKLE_SHOT: 0.86,
    PHYSICAL_SHIELD: 0.62,
    AERIAL_DOMINANCE: 0.38,
    SWEEPER_KEEPER: 0.10,
  },
  INVERTED_WINGER: {
    ONE_TOUCH_PASS: 0.76,
    CLINICAL_FINISHER: 0.88,
    DOUBLE_TOUCH: 0.96,
    PINPOINT_CROSS: 0.91,
    INTERCEPTION: 0.42,
    KNUCKLE_SHOT: 0.84,
    PHYSICAL_SHIELD: 0.64,
    AERIAL_DOMINANCE: 0.44,
    SWEEPER_KEEPER: 0.10,
  },
  POACHER_FINISHER: {
    ONE_TOUCH_PASS: 0.66,
    CLINICAL_FINISHER: 0.98,
    DOUBLE_TOUCH: 0.76,
    PINPOINT_CROSS: 0.48,
    INTERCEPTION: 0.34,
    KNUCKLE_SHOT: 0.94,
    PHYSICAL_SHIELD: 0.86,
    AERIAL_DOMINANCE: 0.89,
    SWEEPER_KEEPER: 0.10,
  },
  FALSE_NINE_LINK: {
    ONE_TOUCH_PASS: 0.92,
    CLINICAL_FINISHER: 0.89,
    DOUBLE_TOUCH: 0.90,
    PINPOINT_CROSS: 0.74,
    INTERCEPTION: 0.48,
    KNUCKLE_SHOT: 0.82,
    PHYSICAL_SHIELD: 0.84,
    AERIAL_DOMINANCE: 0.56,
    SWEEPER_KEEPER: 0.10,
  },
};

export function derivePlayerMake(
  pos: SpecificPosition,
  attrs: PlayerAttributes,
  idx: number
): PlayerMakeId {
  switch (pos) {
    case 'GK':
      return 'SWEEPER_SHOTSTOPPER';
    case 'CB':
      return 'BALL_PLAYING_STOPPER';
    case 'LB':
    case 'RB':
      return 'INVERTED_WINGBACK';
    case 'DMF':
      return 'DEEP_LYING_PLAYMAKER';
    case 'CMF':
      return attrs.dribbling >= 88 && attrs.passing >= 89
        ? 'DEEP_LYING_PLAYMAKER'
        : 'BOX_TO_BOX_ENGINE';
    case 'AMF':
      return attrs.physical >= 82 && idx % 2 === 1 ? 'BOX_TO_BOX_ENGINE' : 'CREATIVE_NO10';
    case 'LWF':
    case 'RWF':
      return 'INVERTED_WINGER';
    case 'CF':
      return attrs.passing >= 82 || attrs.dribbling >= 89
        ? 'FALSE_NINE_LINK'
        : 'POACHER_FINISHER';
  }
}

/**
 * Computes a personalized 9-skill integer matrix (10..99) by multiplying the Make row
 * against each player's physical/technical attribute vector.
 */
export function computePlayerSkillMatrix(
  make: PlayerMakeId,
  attrs: PlayerAttributes
): Record<AdaptiveSkillId, number> {
  const row = MAKE_TO_SKILLS_MATRIX[make];
  const statDrive: Record<AdaptiveSkillId, number> = {
    ONE_TOUCH_PASS: (attrs.passing * 0.72 + attrs.dribbling * 0.28) / 99,
    CLINICAL_FINISHER: (attrs.shooting * 0.78 + attrs.pace * 0.22) / 99,
    DOUBLE_TOUCH: (attrs.dribbling * 0.68 + attrs.pace * 0.32) / 99,
    PINPOINT_CROSS: (attrs.passing * 0.65 + attrs.pace * 0.35) / 99,
    INTERCEPTION: (attrs.defending * 0.74 + attrs.pace * 0.26) / 99,
    KNUCKLE_SHOT: (attrs.shooting * 0.74 + attrs.physical * 0.26) / 99,
    PHYSICAL_SHIELD: (attrs.physical * 0.72 + attrs.dribbling * 0.28) / 99,
    AERIAL_DOMINANCE: (attrs.physical * 0.62 + attrs.defending * 0.38) / 99,
    SWEEPER_KEEPER: (attrs.defending * 0.65 + attrs.passing * 0.35) / 99,
  };

  const out = {} as Record<AdaptiveSkillId, number>;
  for (const id of ALL_SKILL_IDS) {
    const raw = row[id] * (0.58 + 0.48 * statDrive[id]) * 100;
    out[id] = Math.max(10, Math.min(99, Math.round(raw)));
  }
  return out;
}

/**
 * Assigns active Adaptive Skills to a player directly from their highest Make-to-Skills Matrix entries.
 */
export function assignSkillsFromMatrix(
  matrix: Record<AdaptiveSkillId, number>,
  ovr: number,
  catalog: Record<AdaptiveSkillId, Omit<AdaptiveSkill, 'tier'>>
): AdaptiveSkill[] {
  const sorted = [...ALL_SKILL_IDS].sort((a, b) => matrix[b] - matrix[a]);
  const primaryId = sorted[0];
  const secondaryId = sorted[1];

  const assigned: AdaptiveSkill[] = [
    {
      ...catalog[primaryId],
      tier: ovr >= 91 ? 2 : 1,
    },
  ];
  if (matrix[secondaryId] >= 70) {
    assigned.push({
      ...catalog[secondaryId],
      tier: 1,
    });
  }
  return assigned;
}

/**
 * Runtime gameplay multiplier pulled from the player's Skill Matrix affinity (1.00 .. 1.24).
 */
export function getMatrixSkillBoost(
  skills: AdaptiveSkillId[],
  skillMatrix: Record<AdaptiveSkillId, number> | undefined,
  skillId: AdaptiveSkillId
): number {
  const affinity = skillMatrix ? skillMatrix[skillId] ?? 50 : 50;
  const activeBonus = skills.includes(skillId) ? 0.12 : 0;
  const matrixSlope = Math.max(0, (affinity - 50) / 50) * 0.12;
  return 1 + activeBonus + matrixSlope;
}
