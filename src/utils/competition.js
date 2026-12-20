import { getPlayersForSeason, getSeasonOptions } from './season.js';
import { getElo } from './elo.js';

const order = (a, b) => b.pontos - a.pontos || b.winrate - a.winrate;

export function dateError(season, start, end, calendar) {
    if (start && end && start > end) return 'O encerramento deve ser no dia do início ou depois.';
    const index = Number(season.split(' ')[1]);
    for (const [key, dates] of Object.entries(calendar)) {
        const other = Number(key.split(' ')[1]);
        if (other === index) continue;
        const earlier = other < index ? dates : { start, end };
        const later = other < index ? { start, end } : dates;
        if ((earlier.end || earlier.start) && (later.start || later.end) &&
            (earlier.end || earlier.start) > (later.start || later.end)) {
            return 'Confira a ordem das datas em relação à ' + key + '.';
        }
    }
    return '';
}

export function snapshotPodium(players, history, currentSeason) {
    return seasonResults(players, history, currentSeason)[0].podium.map(
        ({ name, rating, total, vitorias, derrotas, winrate }) => ({ name, rating, total, vitorias, derrotas, winrate })
    );
}

export function seasonResults(players, history, currentSeason, podiums = {}) {
    return getSeasonOptions(currentSeason).map(season => {
        const games = history.filter(m => (m.season || 'Season 1') === season);
        const list = getPlayersForSeason(players, games, season, currentSeason)
            .filter(p => p.total > 0).sort(order);
        const saved = podiums[season];
        const podium = season !== currentSeason && Array.isArray(saved) && saved.length > 0 && saved.length <= 3 &&
            new Set(saved.map(p => p?.name)).size === saved.length && saved.every(p =>
            typeof p?.name === 'string' && p.name.trim() && Number.isFinite(p.rating) && Number.isFinite(p.winrate))
            ? saved.map(p => ({ id: p.name, ...list.find(row => row.name === p.name), ...p, elo: getElo(p.rating), pontos: p.rating }))
            : [...list.filter(p => p.total >= 10), ...list.filter(p => p.total < 10)].slice(0, 3);
        // Premiação oficial da Season 2. A classificação por PDL permanece intacta.
        if (season === 'Season 2' && podium[0]?.name === 'Ministro' && podium[1]?.name === 'Roisfe') {
            [podium[0], podium[1]] = [podium[1], podium[0]];
        }
        return { season, games, list, podium, closed: season !== currentSeason };
    });
}

export function titlesFor(seasons, name) {
    return seasons.filter(s => s.closed && s.podium[0]?.name === name).map(s => s.season);
}

export function championTitle(count) {
    return ['', 'Campeão', 'Bicampeão', 'Tricampeão', 'Tetracampeão', 'Pentacampeão'][count]
        ?? `Campeão ${count}×`;
}

export function careerTable(seasons) {
    const rows = new Map();
    for (const { list, closed, podium } of seasons) {
        for (const p of list) {
            const row = rows.get(p.name) ?? { name: p.name, wins: 0, total: 0, net: 0, titles: 0, podiums: 0 };
            row.wins += p.vitorias;
            row.total += p.total;
            row.net += p.rating - 1000;
            if (closed && podium.some(place => place.name === p.name)) row.podiums++;
            if (closed && podium[0]?.name === p.name) row.titles++;
            rows.set(p.name, row);
        }
    }
    return [...rows.values()].sort((a, b) => b.net - a.net || b.wins / b.total - a.wins / a.total ||
        b.wins - a.wins || a.name.localeCompare(b.name, 'pt-BR'));
}

export function recordsFor(seasons) {
    const entries = [];
    for (const { season, list, games } of seasons) {
        const streaks = new Map();
        const peaks = new Map();
        for (const game of [...games].sort((a, b) => a.timestamp - b.timestamp)) {
            for (const name of game.winners) {
                const streak = (streaks.get(name) || 0) + 1;
                peaks.set(name, Math.max(streak, peaks.get(name) || 0));
                streaks.set(name, streak);
            }
            for (const name of game.losers) streaks.set(name, 0);
        }
        for (const p of list) entries.push({
            name: p.name, season, peak: Math.max(...p.ratingHistory), wins: p.vitorias,
            streak: peaks.get(p.name) || 0, games: p.total, rate: p.total >= 10 ? p.winrate : null,
        });
    }
    return [
        ['peak', 'Pico de PDL'], ['streak', 'Vitórias seguidas'], ['wins', 'Vitórias'],
        ['games', 'Partidas'], ['rate', 'Winrate oficial'],
    ].flatMap(([key, label]) => {
        const valid = entries.filter(p => p[key] !== null);
        if (!valid.length) return [];
        const best = Math.max(...valid.map(p => p[key]));
        return [{ label, value: best.toLocaleString('pt-BR') + (key === 'rate' ? '%' : ''),
            holders: valid.filter(p => p[key] === best) }];
    });
}

export function rivalries(history) {
    const pairs = new Map();
    for (const game of [...history].sort((a, b) => a.timestamp - b.timestamp)) {
        for (const winner of game.winners) {
            for (const loser of game.losers) {
                if (winner === loser) continue;
                const [a, b] = [winner, loser].sort();
                const key = JSON.stringify([a, b]);
                const pair = pairs.get(key) ?? { key, a, b, left: 0, right: 0, total: 0, recent: [] };
                pair[winner === a ? 'left' : 'right']++;
                pair.total++;
                pair.recent = [...pair.recent.slice(-4), winner];
                pairs.set(key, pair);
            }
        }
    }
    return [...pairs.values()].sort((a, b) => b.total - a.total ||
        Math.abs(a.left - a.right) - Math.abs(b.left - b.right) || a.key.localeCompare(b.key, 'pt-BR'));
}
