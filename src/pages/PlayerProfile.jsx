import { useContext, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppContext } from '../context/AppState';
import SeasonSelector from '../components/SeasonSelector';
import { getPlayersForSeason, getSeasonOptions, calculateAchievements, calculateTeamSynergies } from '../utils/season';
import { profileStats } from '../utils/profileStats';
import { seasonResults, championTitle, titlesFor } from '../utils/competition';
import { getElo } from '../utils/elo';
import './Ranking.css';
import './PlayerProfile.css';

const signed = value => (value > 0 ? '+' : '') + value;
const tone = value => value > 0 ? 'rb-win' : value < 0 ? 'rb-loss' : '';
const pct = (wins, total) => total ? (100 * wins / total).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '—';
const wins = games => games.filter(g => g.won).length;
const days = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const thresholds = [0, 200, 400, 600, 751, 851, 951, 1051, 1151, 1251, 1351, 1451, 1551, 1651, 1751, 1901, 2101, 2301, 2501];
const path = name => '/player/' + encodeURIComponent(name);

function Metric({ label, value, sub, color }) {
    return <div className="rb-panel pp-metric">
        <small>{label}</small><strong className={color}>{value}</strong><small>{sub}</small>
    </div>;
}

function Evolution({ games }) {
    const [limit, setLimit] = useState(0);
    const [cursor, setCursor] = useState(null);
    const start = limit ? Math.max(0, games.length - limit) : 0;
    const points = [games[start - 1]?.rating ?? 1000, ...games.slice(start).map(g => g.rating)];
    const min = Math.min(...points) - 10;
    const max = Math.max(...points) + 10;
    const x = i => 100 * i / (points.length - 1);
    const y = p => 100 * (max - p) / (max - min);
    const line = points.map((p, i) => [x(i), y(p)].join(',')).join(' ');
    const index = Math.min(cursor ?? points.length - 1, points.length - 1);
    const game = games[start + index - 1];
    return <section className="rb-panel pp-evolution">
        <div className="rb-line"><h2>Evolução de PDL</h2>
            <select aria-label="Intervalo do gráfico" value={limit} onChange={e => { setLimit(Number(e.target.value)); setCursor(null); }}>
                <option value={0}>Temporada</option><option value={10}>Últimas 10</option>
            </select>
        </div>
        {!games.length ? <p className="rb-note">A evolução aparece após a primeira partida.</p> : <>
            <div className="pp-readout" aria-live="polite">
                <b>{points[index]} PDL</b>
                {game ? <><strong className={tone(game.delta)}>{signed(game.delta)}</strong><small>Jogo {start + index} · {game.match.date}</small></> : <small>Início da temporada</small>}
            </div>
            <div className="pp-graph">
                {[0, 0.5, 1].map(t => <span key={t} style={{ top: 100 * t + '%' }}>{Math.round(max - t * (max - min))}</span>)}
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    <defs><linearGradient id="pp-fill" x2="0" y2="1">
                        <stop stopColor="currentColor" stopOpacity=".35"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
                    </linearGradient></defs>
                    <polygon points={'0,100 ' + line + ' 100,100'} fill="url(#pp-fill)"/>
                    <polyline points={line} vectorEffect="non-scaling-stroke" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinejoin="round"/>
                </svg>
                <i style={{ left: x(index) + '%', top: y(points[index]) + '%' }}/>
                <input aria-label="Explorar partidas do gráfico" type="range" min="0" max={points.length - 1} value={index}
                    aria-valuetext={`Jogo ${start + index}, ${points[index]} PDL`} onChange={e => setCursor(Number(e.target.value))}/>
            </div>
            <div className="pp-axis"><small>{start ? 'Jogo ' + start : 'Início'}</small><small>Jogo {games.length}</small></div>
        </>}
    </section>;
}

function Relations({ stats }) {
    const [opponents, setOpponents] = useState(false);
    const list = opponents ? stats.rivals : stats.partners;
    return <section className="rb-panel">
        <div className="rb-line"><h2>Duplas e rivalidades</h2><small>Duplas com 3 ou mais partidas</small></div>
        <div className="pp-relations">
            {[
                ['Melhor dupla', stats.best], ['Pior dupla', stats.worst],
                ['Carrasco', stats.nemesis], ['Freguês', stats.favorite],
            ].map(([label, rows]) => <div key={label}>
                <small>{label}</small>
                {!rows.length && <p>{label === 'Pior dupla' && stats.best.length ? 'Sem diferença entre duplas' : 'Sem dados suficientes'}</p>}
                {rows.map(row => <Link to={path(row.name)} key={row.name}>
                    <b>{row.name}</b>
                    <small>{label === 'Carrasco' ? row.losses + ' derrotas' : label === 'Freguês' ? row.wins + ' vitórias' : pct(row.wins, row.total) + ' de vitórias'} · {row.total} jogos</small>
                </Link>)}
            </div>)}
        </div>
        <details><summary>Ver todos os confrontos</summary>
            <div className="rb-tabs">{['Aliados', 'Adversários'].map((t, i) =>
                <button key={t} aria-pressed={opponents === !!i} onClick={() => setOpponents(!!i)}>{t}</button>)}</div>
            {list.map(p => <Link className="pp-versus" to={path(p.name)} key={p.name}>
                <b>{p.name}</b><span>{p.wins}V · {p.losses}D</span><strong>{pct(p.wins, p.total)}</strong>
            </Link>)}
            {!list.length && <p className="rb-note">Sem confrontos nesta temporada.</p>}
        </details>
    </section>;
}

function MatchHistory({ games, history, season }) {
    const [count, setCount] = useState(5);
    const [filter, setFilter] = useState('all');
    const filtered = games.filter(g => filter === 'all' || (filter === 'upsets' ? g.underdog : g.won === (filter === 'win')));
    return <section className="rb-panel">
        <div className="rb-line"><h2>Histórico pessoal</h2>
            <select aria-label="Filtrar resultados" value={filter} onChange={e => { setFilter(e.target.value); setCount(5); }}>
                <option value="all">Todas as partidas</option><option value="win">Vitórias</option>
                <option value="loss">Derrotas</option><option value="upsets">Como azarão</option>
            </select>
        </div>
        {!filtered.length && <p className="rb-note">Nenhuma partida encontrada.</p>}
        {filtered.slice(-count).reverse().map(({ match, won, partners, rivals, delta, rating, underdog }) =>
            <article key={match.id} className="pp-match">
                <div><b className={won ? 'rb-win' : 'rb-loss'}>{won ? 'Vitória' : 'Derrota'}</b>
                    <small>{match.date}</small>{underdog && <small>Como azarão</small>}</div>
                <div><p><small>Aliados</small>{partners.join(' · ') || '—'}</p><p><small>Rivais</small>{rivals.join(' · ')}</p>
                    {calculateTeamSynergies(history, won ? match.winners : match.losers, season).map(s =>
                        <small className="pp-pair" key={JSON.stringify([s.p1, s.p2])}>{s.p1} + {s.p2} · {Math.round(s.wr)}%</small>)}
                </div>
                <div><b className={tone(delta)}>{signed(delta)} PDL</b><small>{rating} PDL</small></div>
            </article>)}
        {count < filtered.length && <button className="pp-more" onClick={() => setCount(count + 5)}>Ver mais partidas</button>}
    </section>;
}

export default function PlayerProfile() {
    const { name } = useParams();
    const { players, history, selectedSeason, currentSeason, podiums } = useContext(AppContext);
    const roster = useMemo(() => getPlayersForSeason(players, history, selectedSeason, currentSeason)
        .sort((a, b) => b.pontos - a.pontos || b.winrate - a.winrate), [players, history, selectedSeason, currentSeason]);
    const stats = useMemo(() => profileStats(history, name, selectedSeason), [history, name, selectedSeason]);
    const seasons = useMemo(() => getSeasonOptions(currentSeason).map(season => ({
        season, player: getPlayersForSeason(players, history, season, currentSeason).find(p => p.name === name),
    })), [players, history, currentSeason, name]);
    const titles = useMemo(() => titlesFor(seasonResults(players, history, currentSeason, podiums), name),
        [players, history, currentSeason, podiums, name]);
    const player = roster.find(p => p.name === name);
    if (!player) return <main className="rb"><Link to="/">← Ranking</Link>Jogador não encontrado.</main>;

    const { rating, elo, total, vitorias, derrotas } = player;
    const { games, upsets, recent, activity } = stats;
    const badges = calculateAchievements(player, roster, history, selectedSeason);
    const official = total >= 10;
    const rank = roster.filter(p => (p.total >= 10) === official).indexOf(player) + 1;
    const next = thresholds.find(n => n > rating);
    const base = thresholds.filter(n => n <= rating).at(-1);
    const recentWins = wins(recent);
    const dayMax = Math.max(1, ...activity.map(d => d.total));
    return <main className="rb pp" key={JSON.stringify([name, selectedSeason])}>
        <div className="pp-tools"><Link to="/">← Voltar ao ranking</Link><SeasonSelector/></div>
        <section className="rb-hero pp-banner">
            <div className="pp-shield" aria-hidden="true"><b>{name.slice(0, 1).toUpperCase()}</b></div>
            <div className="pp-identity">
                <div className="rb-kicker">{total ? '#' + rank + (official ? ' Oficial' : ' Provisório') : 'Ainda sem partidas'}</div>
                <h1>{name}</h1>
                {!!titles.length && <Link className="hf-title" to="/hall-da-fama">♛ {championTitle(titles.length)} · {titles.join(' · ')}</Link>}
                <p><b>{elo.name}</b> · {rating} PDL</p>
                <progress aria-label="Progresso no elo" value={next ? rating - base : 1} max={next ? next - base : 1}/>
                <small>{next ? `Faltam ${next - rating} PDL para ${getElo(next).name}` : 'Elo máximo alcançado'}</small>
            </div>
        </section>
        <div className="pp-metrics">
            <Metric label="Aproveitamento" value={pct(vitorias, total)} sub={`${vitorias}V · ${derrotas}D em ${total} jogos`}/>
            <Metric label="Saldo da temporada" value={signed(rating - 1000) + ' PDL'} color={tone(rating - 1000)} sub={`Pico ${stats.peak} · Mínimo ${stats.bottom}`}/>
            <Metric label="Últimos 7 dias" value={signed(stats.weekly) + ' PDL'} color={tone(stats.weekly)} sub="Na temporada selecionada"/>
            <Metric label="Melhor sequência" value={stats.bestWins + 'V'} sub={`Pior sequência · ${stats.worstLosses}D`}/>
        </div>
        <div className="pp-split">
            <Evolution games={games}/>
            <section className="rb-panel pp-form">
                <div className="rb-line"><h2>Forma recente</h2><small>Últimas 10</small></div>
                <div className="pp-form-data">
                    <b>{pct(recentWins, recent.length)}</b> {recentWins}V · {recent.length - recentWins}D
                    <div className="rb-form">{recent.map(g => <i key={g.match.id} className={g.won ? 'rb-win' : 'rb-loss'}>{g.won ? 'V' : 'D'}</i>)}</div>
                    <h3>Como azarão</h3>
                    <b>{pct(wins(upsets), upsets.length)}</b> {wins(upsets)}V · {upsets.length - wins(upsets)}D
                    <small>Estimativa para jogos em que seu time tinha PDL médio menor. Calculada pelo histórico da temporada.</small>
                </div>
            </section>
        </div>
        <Relations stats={stats}/>
        <div className="pp-split">
            <section className="rb-panel">
                <div className="rb-line"><h2>Retrospectiva</h2><small>Vitórias e derrotas por temporada</small></div>
                {seasons.map(({ season, player: p }) => <div className="pp-season" key={season} aria-current={season === selectedSeason}>
                    <b>{season}</b><span>{p.vitorias}V · {p.derrotas}D</span><span>{pct(p.vitorias, p.total)}</span>
                    <strong>{p.total ? p.rating + ' PDL' : '—'}</strong>
                </div>)}
            </section>
            <section className="rb-panel">
                <div className="rb-line"><h2>Jogos por dia</h2><small>Horário de Brasília</small></div>
                <div className="pp-days">{activity.map((d, i) => <div key={days[i]}>
                    <b>{d.total}</b><div style={{ height: 50 * d.total / dayMax + 'px' }}/>
                    <small>{days[i]}</small><small>{pct(d.wins, d.total)}</small>
                </div>)}</div>
            </section>
        </div>
        <section className="rb-panel">
            <div className="rb-line"><h2>Medalhas</h2><small>{badges.length} desbloqueadas</small></div>
            <div className="rb-medals">{badges.map(m => <article key={m.id}><b>{m.icon} {m.name}</b><p>{m.desc}</p></article>)}</div>
            {!badges.length && <p className="rb-note">Nenhuma medalha nesta temporada.</p>}
        </section>
        <MatchHistory games={games} history={history} season={selectedSeason}/>
    </main>;
}
