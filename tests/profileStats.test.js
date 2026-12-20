import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profileStats } from '../src/utils/profileStats.js';

const now = Date.UTC(2026, 11, 19, 12);
const day = 86400000;
const game = (winners, losers, ago = 1, points = 23) => ({
    winners, losers, timestamp: now - ago * day, season: 'Season 3',
    pontosGanhos: points, pontosPerdidos: points,
});
const stats = matches => profileStats(matches, 'A', 'Season 3', now);

test('reconstrói o favoritismo antes do jogo, inclusive com jogos de terceiros', () => {
    const result = stats([game(['A'], ['B']), game(['B'], ['C'], 8), game(['A'], ['C'], 10), game(['B'], ['D'], 7)]);
    assert.equal(result.upsets.length, 1);
    assert.equal(result.upsets[0].won, true);
    assert.equal(result.weekly, 23);
    assert.equal(result.peak, 1046);
    assert.equal(result.bestWins, 2);
});

test('exclui temporadas anteriores e usa o piso real no saldo semanal', () => {
    const result = stats([{ ...game(['A'], ['B']), season: undefined }, game(['B'], ['A'], 9, 990), game(['B'], ['A'])]);
    assert.equal(result.games.length, 2);
    assert.equal(result.bottom, 0);
    assert.equal(result.weekly, -10);
    assert.equal(result.worstLosses, 2);
    assert.equal(result.nemesis[0].losses, 2);
    assert.equal(result.favorite.length, 0);
});

test('considera empates, mínimo de jogos e os dez resultados mais recentes', () => {
    const result = stats([
        ...Array(8).fill(game(['A','B','C'], ['D'], 4)),
        ...Array(3).fill(game(['D'], ['A','E'], 2)),
        game(['A','F'], ['D']),
    ]);
    assert.deepEqual(result.best.map(p => p.name), ['B', 'C']);
    assert.deepEqual(result.worst.map(p => p.name), ['E']);
    assert.equal(result.recent.length, 10);
    assert.equal(result.recent.filter(g => g.won).length, 7);
    assert.equal(result.favorite[0].wins, 9);
    assert.equal(result.bestWins, 8);
});

test('sem jogos, não inventa resultados ou duplas', () => {
    const result = stats([]);
    assert.equal(result.peak, 1000);
    assert.equal(result.upsets.length, 0);
    assert.equal(result.best.length, 0);
    assert.equal(result.weekly, 0);
});
