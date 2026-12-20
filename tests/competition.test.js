import test from 'node:test';
import assert from 'node:assert/strict';
import { seasonResults, careerTable, titlesFor, championTitle, recordsFor, rivalries, dateError, snapshotPodium } from '../src/utils/competition.js';

const roster = ['A','B','C','D','E'].map(name => ({ name, id: name }));
const game = (timestamp, season, winners = ['A','B'], losers = ['C','D']) =>
    ({ timestamp, season, winners, losers, pontosGanhos: 23, pontosPerdidos: 23 });
const games = [
    ...Array.from({length: 10}, (_, i) => game(i, undefined)),
    ...Array.from({length: 11}, (_, i) => game(20 + i, 'Season 2')),
    game(33, 'Season 3', ['C','D'], ['A','B']),
];
const seasons = seasonResults(roster, games, 'Season 3');

test('ao encerrar, preserva as colocações mesmo se a ordem do cadastro mudar', () => {
    const saved = snapshotPodium(roster, games, 'Season 3');
    const next = seasonResults([...roster].reverse(), games, 'Season 4', { 'Season 3': saved });
    assert.deepEqual(next[1].podium.map(p => p.name), ['C','D','A']);
    assert.equal(careerTable(next).find(p => p.name === 'C').titles,1);
    assert.deepEqual(titlesFor(next,'C'),['Season 3']);
});

test('pódios encerrados, títulos e partidas sem marcação de temporada', () => {
    assert.deepEqual(seasons[2].podium.map(p => p.name), ['A','B','C']);
    assert.deepEqual(titlesFor(seasons,'A'), ['Season 2','Season 1']);
    assert.equal(championTitle(titlesFor(seasons,'A').length),'Bicampeão');
    assert.deepEqual(titlesFor(seasons,'C'), []);
    assert.equal(championTitle(0),'');
    assert.equal(seasonResults(roster,[], 'Season 3').every(s => s.podium.length === 0),true);
});

test('geral soma o saldo de cada temporada uma única vez', () => {
    const rows = careerTable(seasons);
    assert.equal(rows.length,4);
    assert.deepEqual(rows[0],{name:'A',wins:21,total:22,net:460,titles:2,podiums:2});
    assert.equal(rows[2].net,-460);
});

test('recordes preservam empates e reiniciam sequências a cada temporada', () => {
    const records = recordsFor(seasons);
    const streak = records.find(r => r.label === 'Vitórias seguidas');
    assert.equal(streak.value,'11');
    assert.deepEqual(streak.holders.map(p=>p.name),['A','B']);
    assert.equal(records.find(r => r.label === 'Pico de PDL').value,(1253).toLocaleString('pt-BR'));
});

test('rivalidades só incluem adversários e mostram as últimas cinco em ordem', () => {
    const pairs = rivalries([...games].reverse());
    assert.equal(pairs.length,4);
    assert.ok(!pairs.some(p => p.a === 'A' && p.b === 'B'));
    const duel = pairs.find(p => p.a === 'A' && p.b === 'C');
    assert.deepEqual([duel.left,duel.right,duel.total],[21,1,22]);
    assert.deepEqual(duel.recent,['A','A','A','A','C']);
});

test('datas opcionais, encerramento anterior e temporadas sobrepostas', () => {
    const calendar = {'Season 1': { start: '', end: '2026-01-31' }};
    assert.equal(dateError('Season 2','','',calendar),'');
    assert.ok(dateError('Season 2','2026-01-29','',calendar));
    assert.ok(dateError('Season 2','2026-03-02','2026-03-01',calendar));
    assert.equal(dateError('Season 2','2026-02-01','',calendar),'');
});
