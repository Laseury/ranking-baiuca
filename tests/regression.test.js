import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { seasonResults } from '../src/utils/competition.js';
import { profileStats } from '../src/utils/profileStats.js';

const season = 'Season 3';
const roster = ['A','B','C','D','E','F'].map(name => ({ id: name, name, rating: 1000 }));
const game = (points, timestamp) => ({
    season, timestamp, winners: ['A'], losers: ['B'], pontosGanhos: points, pontosPerdidos: points
});

test('perfil e classificação concordam para zero, texto numérico e valor ausente', () => {
    const history = [game(0, 1), game('23', 2), game(undefined, 3)];
    const [current] = seasonResults(roster, history, season);
    for (const [name, expected] of [['A', 1043], ['B', 957]]) {
        assert.equal(current.list.find(p => p.name === name).rating, expected);
        assert.equal(profileStats(history, name, season).games.at(-1).rating, expected);
    }
});

test('pódio vazio ou repetido é reconstruído sem alterar o registro original', () => {
    const row = { name: 'B', rating: 980, winrate: 0 };
    for (const saved of [[], [row, row]]) {
        const [, closed] = seasonResults(roster, [game(20, 1)], 'Season 4', { [season]: saved });
        assert.deepEqual(closed.podium.map(p => p.name), ['A','B']);
    }
});

// Intercepta apenas o adaptador local. Não inicializa o SDK nem acessa a rede.
const adapter = new URL('../server/discord/firebase.js', import.meta.url).href;
const hook = registerHooks({
    load(url, context, next) {
        if (url !== adapter) return next(url, context);
        return { shortCircuit: true, format: 'module', source: 'export const db = {}, col = {};' };
    }
});
const { db, col } = await import(adapter);
const { castVote, createMatch } = await import('../server/discord/match.js');
hook.deregister();

function simulation() {
    const match = {
        id: 1, season, status: 'pending', participantIds: ['1','2'], votes: {},
        teamRedChance: 0.5, players: [{ playerId: 'A', team: 'red' }, { playerId: 'B', team: 'blue' }]
    };
    const docs = new Map([['botMatches/1', match], ['config/season_settings', { currentSeason: season }]]);
    for (const p of roster) docs.set('players/' + p.id, { ...p, vitorias: 12, derrotas: 7, total: 19 });
    for (const key of ['players','config','history','botMatches']) col[key] = { doc: id => key + '/' + id };
    const snapshot = key => ({ id: key.split('/')[1], exists: docs.has(key), data: () => docs.get(key) });
    const writes = [];
    const tx = {
        get: key => key === col.history ? { docs: [] } : snapshot(key),
        getAll: (...keys) => keys.map(snapshot),
        update: (key, fields) => writes.push([key, fields]),
        create: (key, fields) => writes.push([key, fields])
    };
    db.runTransaction = run => run(tx);
    return { match, docs, writes };
}

test('bot fecha apenas com maioria e zera contadores da temporada anterior', async () => {
    const { match, writes } = simulation();
    assert.equal((await castVote(1,'1','red')).closedAs, 'pending');
    assert.equal(writes.length, 1);
    match.votes = { 1: 'red' };
    assert.equal((await castVote(1,'2','red')).closedAs, 'finished');
    for (const [id, wins] of [['A',1], ['B',0]]) {
        const [, p] = writes.find(([key]) => key === 'players/' + id);
        assert.deepEqual([p.total, p.vitorias, p.derrotas], [1, wins, 1 - wins]);
    }
    match.status = 'finished';
    assert.equal((await castVote(1,'2','red')).kind, 'closed');
    assert.equal(writes.filter(([key]) => key.startsWith('history/')).length, 1);
});

test('bot não pontua com jogador ausente ou temporada já encerrada', async () => {
    const { match, docs, writes } = simulation();
    match.votes = { 1: 'red' };
    docs.delete('players/B');
    assert.equal((await castVote(1,'2','red')).kind, 'invalid_roster');
    match.season = 'Season 2';
    assert.equal((await castVote(1,'2','red')).kind, 'old_season');
    assert.deepEqual(writes, []);
});

test('sorteio sem maioria possível retorna apenas uma prévia', async () => {
    const entries = roster.map(player => ({ player, discordId: 'unlinked_' + player.id }));
    const match = await createMatch('guild', 'balanced', season, entries, '1');
    assert.equal(match.status, 'preview');
    assert.equal(match.id, null);
    assert.equal(match.players.length, 6);
});
