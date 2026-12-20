import { matchPoints } from './season.js';

const week = 7 * 24 * 60 * 60 * 1000;
const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' });
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function count(map, names, won) {
    for (const name of names) {
        const row = map.get(name) ?? { name, wins: 0, losses: 0, total: 0 };
        row[won ? 'wins' : 'losses']++;
        row.total++;
        row.rate = row.wins / row.total;
        map.set(name, row);
    }
}

function leaders(rows, key, low = false) {
    if (!rows.length) return [];
    const best = (low ? Math.min : Math.max)(...rows.map(row => row[key]));
    return rows.filter(row => row[key] === best && (low || best > 0 || key === 'rate'));
}

// O histórico não armazena as probabilidades. Recrie os dois times antes de aplicar o resultado.
export function profileStats(history, name, season, now = Date.now()) {
    const matches = history.filter(m => (m.season || 'Season 1') === season)
        .sort((a, b) => a.timestamp - b.timestamp);
    const ratings = new Map();
    const rating = n => ratings.get(n) ?? 1000;
    const average = team => team.reduce((sum, n) => sum + rating(n), 0) / team.length;
    const allies = new Map();
    const opponents = new Map();
    const games = [];
    const activity = days.map(() => ({ total: 0, wins: 0 }));
    let bestWins = 0, worstLosses = 0, run = 0, weekly = 0;
    for (const m of matches) {
        const won = m.winners.includes(name);
        const played = won || m.losers.includes(name);
        const team = won ? m.winners : m.losers;
        const rivals = won ? m.losers : m.winners;
        const before = rating(name);
        const underdog = played && average(team) < average(rivals);
        for (const n of m.winners) ratings.set(n, rating(n) + matchPoints(m.pontosGanhos));
        for (const n of m.losers) ratings.set(n, Math.max(0, rating(n) - matchPoints(m.pontosPerdidos)));
        if (!played) continue;

        const partners = team.filter(n => n !== name);
        count(allies, partners, won);
        count(opponents, rivals, won);
        run = won ? Math.max(0, run) + 1 : Math.min(0, run) - 1;
        bestWins = Math.max(bestWins, run);
        worstLosses = Math.max(worstLosses, -run);
        const delta = rating(name) - before;
        if (Number.isFinite(m.timestamp) && Math.abs(m.timestamp) <= 8.64e15) {
            const day = activity[days.indexOf(weekday.format(m.timestamp))];
            day.total++;
            if (won) day.wins++;
            if (m.timestamp > now - week && m.timestamp <= now) weekly += delta;
        }
        games.push({ match: m, won, partners, rivals, underdog, delta, rating: rating(name) });
    }

    const byGames = (a, b) => b.total - a.total || b.wins - a.wins;
    const partners = [...allies.values()].sort(byGames);
    const rivals = [...opponents.values()].sort(byGames);
    const eligible = partners.filter(p => p.total >= 3);
    const best = leaders(eligible, 'rate');
    const worst = leaders(eligible, 'rate', true);
    const recent = games.slice(-10);
    const upsets = games.filter(g => g.underdog);
    const points = [1000, ...games.map(g => g.rating)];
    return {
        games, activity, weekly, bestWins, worstLosses, recent, upsets, partners, rivals,
        peak: Math.max(...points), bottom: Math.min(...points),
        best, worst: best.length === eligible.length ? [] : worst,
        nemesis: leaders(rivals, 'losses'), favorite: leaders(rivals, 'wins'),
    };
}
