import { STARTING_RATING } from './data.js';

/** Regra atual do site (AppContext.jsx): P = 18 + (1 − E) × 9, divisor 800. */
export const SITE_RULE = {
    id: 'site',
    divisor: 800,
    points: (e) => Math.round(18 + (1 - e) * 9),
};

/** Regra alternativa (Elo K = 32). Não está em uso; partidas antigas podem citá-la. */
export const ELO_K32_RULE = {
    id: 'elo-k32',
    divisor: 400,
    points: (e) => Math.round(32 * (1 - e)),
};

const RULES = { [SITE_RULE.id]: SITE_RULE, [ELO_K32_RULE.id]: ELO_K32_RULE };
export const ACTIVE_RULE = SITE_RULE;
export const ruleById = (id) => RULES[id] ?? SITE_RULE;

export function average(values) {
    if (values.length === 0) return STARTING_RATING;
    return values.reduce((s, v) => s + v, 0) / values.length;
}

/** Chance do time A vencer o time B. */
export function winChance(avgA, avgB, rule = ACTIVE_RULE) {
    return 1 / (1 + Math.pow(10, (avgB - avgA) / rule.divisor));
}

export const formatPercent = (chance) => `${(chance * 100).toFixed(1).replace('.', ',')}%`;
