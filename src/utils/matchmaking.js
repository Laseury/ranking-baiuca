export const meanRating = team => team.reduce((sum, p) => sum + p.rating, 0) / team.length;

export function outcome(team, other) {
    const chance = 1 / (1 + Math.pow(10, (meanRating(other) - meanRating(team)) / 800));
    return { chance, points: Math.round(18 + (1 - chance) * 9) };
}

export function allows([a, b], rules) {
    const side = id => a.includes(id) ? 0 : b.includes(id) ? 1 : -1;
    return rules.every(({ first, second, together }) =>
        side(first) >= 0 && side(second) >= 0 && (side(first) === side(second)) === together);
}

// Com 10 jogadores há no máximo 252 divisões, incluindo as duas orientações do draft.
export function divisions(ids, rules) {
    if (![6, 8, 10].includes(ids.length) || new Set(ids).size !== ids.length) return [];
    const result = [];
    const half = ids.length / 2;
    function visit(a, b) {
        const index = a.length + b.length;
        if (index === ids.length) {
            if (allows([a, b], rules)) result.push([a, b]);
            return;
        }
        if (a.length < half) visit([...a, ids[index]], b);
        if (b.length < half) visit(a, [...b, ids[index]]);
    }
    visit([], []);
    return result;
}

export function draftOptions(choices, picks) {
    const turn = picks.length % 2;
    return new Set(choices
        .filter(split => picks.every((id, i) => split[i % 2].includes(id)))
        .flatMap(split => split[turn]).filter(id => !picks.includes(id)));
}

export function swap(teams, first, second) {
    return teams.map(team => team.map(id => id === first ? second : id === second ? first : id));
}

// Ajustes limitados ao sorteio. A prévia e o resultado usam o PDL real.
export function teamStrength(players, history) {
    const recent = [...history].sort((a, b) => b.timestamp - a.timestamp);
    const form = new Map();
    const pairs = new Map();
    for (const p of players) {
        const games = recent.filter(m => m.winners.includes(p.name) || m.losers.includes(p.name)).slice(0, 10);
        const net = games.reduce((sum, m) => sum + (m.winners.includes(p.name) ? 1 : -1), 0);
        form.set(p.id, p.rating + 4 * net);
        const row = new Map();
        pairs.set(p.id, row);
        for (const q of players) {
            if (q.id === p.id) continue;
            let wins = 0, losses = 0;
            for (const m of recent) {
                if (m.winners.includes(p.name) && m.winners.includes(q.name)) wins++;
                if (m.losers.includes(p.name) && m.losers.includes(q.name)) losses++;
            }
            const total = wins + losses;
            row.set(q.id, total < 3 ? 0 : 30 * (wins - losses) / (total + 3));
        }
    }
    return ids => {
        const individual = ids.reduce((sum, id) => sum + form.get(id), 0) / ids.length;
        let synergy = 0;
        for (let i = 0; i < ids.length; i++) {
            for (let j = i + 1; j < ids.length; j++) synergy += pairs.get(ids[i]).get(ids[j]);
        }
        return individual + synergy / (ids.length * (ids.length - 1) / 2);
    };
}

export function draw(choices, strength) {
    if (!choices.length) return null;
    let pool = choices;
    if (strength) {
        const gaps = choices.map(([a, b]) => Math.abs(strength(a) - strength(b)));
        const min = Math.min(...gaps);
        pool = choices.filter((_, i) => gaps[i] - min < 1e-8);
    }
    return pool[Math.floor(Math.random() * pool.length)];
}
