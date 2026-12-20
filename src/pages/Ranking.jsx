import Emblem from '../components/Emblem';
import SeasonSelector from '../components/SeasonSelector';
import { useContext, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AppContext } from '../context/AppState';
import './Ranking.css';
import PlayerAvatar from '../components/PlayerAvatar';
import './ClassicRanking.css';
import Sparkline from '../components/Sparkline';
import { getPlayersForSeason, calculateRankingTrend, calculateAchievements } from '../utils/season';
import { seasonResults, championTitle, titlesFor } from '../utils/competition';

import Swal from 'sweetalert2';

const allAchievementsList = [
    { id: 'sovereign', icon: '👑', name: 'Soberano', desc: 'Líder atual do ranking oficial (Rank #1).' },
    { id: 'invincible', icon: '⚡', name: 'Imbatível', desc: 'Sequência incrível de 5 ou mais vitórias seguidas!' },
    { id: 'on-fire', icon: '🔥', name: 'On Fire', desc: 'Sequência de 3 ou 4 vitórias seguidas!' },
    { id: 'ascendant', icon: '🚀', name: 'Ascendente', desc: 'Ganhou as últimas duas partidas!' },
    { id: 'punching-bag', icon: '🤕', name: 'Saco de Pancadas', desc: 'Sequência de 3 ou mais derrotas seguidas. Dias melhores virão!' },
    { id: 'unstoppable', icon: '🛡️', name: 'Inabalável', desc: 'Taxa de vitória de 60% ou mais com pelo menos 10 partidas!' },
    { id: 'marathoner', icon: '⚔️', name: 'Maratonista', desc: 'O guerreiro com mais partidas disputadas na temporada!' },
    { id: 'veteran', icon: '🧙‍♂️', name: 'Veterano', desc: 'Disputou 20 ou mais partidas na temporada!' },
    { id: 'mvp-slayer', icon: '🎯', name: 'Algoz do Líder', desc: 'Venceu o líder do ranking mais vezes na temporada (mínimo 2 vitórias).' },
    { id: 'promise', icon: '🌱', name: 'Promessa', desc: 'Jogador provisório (menos de 10 jogos) com Winrate de 60% a 79% (mínimo 3 partidas).' },
    { id: 'cold-foot', icon: '❄️', name: 'Pé Frio', desc: 'Jogador oficial (10+ jogos) com Winrate abaixo de 35%.' },
    { id: 'carrasco', icon: '🩸', name: 'Carrasco', desc: 'Taxa de vitória implacável de 70% ou mais na temporada (mínimo 5 partidas).' },
    { id: 'wall', icon: '🧱', name: 'Muralha', desc: 'Defesa impenetrável: mais de 10 jogos disputados e no máximo 4 derrotas no total.' },
    { id: 'joker', icon: '🃏', name: 'Curinga', desc: 'Disputou partidas com pelo menos 5 parceiros de equipe diferentes nesta temporada!' },
    { id: 'smurf', icon: '⚡🌱', name: 'Smurf', desc: 'Desempenho avassalador de 80% ou mais com menos de 10 jogos (mínimo 3 partidas).' },
    { id: 'divine', icon: '🌌', name: 'Divino', desc: 'Alcançou o patamar celestial de 1200 ou mais PDL!' },
    { id: 'carry', icon: '🎒', name: 'Carregador', desc: 'Carregou o piano! Winrate de 65% ou mais com 15+ jogos na temporada.' },
    { id: 'void-child', icon: '👾', name: 'Filho do Vazio', desc: 'Sequência terrível de 5 ou mais derrotas seguidas!' },
    { id: 'unbreakable', icon: '🛡️', name: 'Espírito Inquebrável', desc: 'Disputou pelo menos 30 partidas na temporada.' },
    { id: 'gladiator', icon: '⚔️', name: 'Gladiador', desc: 'Venceu pelo menos 12 partidas na temporada.' },
    { id: 'destroyer', icon: '💥', name: 'Destruidor', desc: 'Venceu pelo menos 15 partidas na temporada.' },
    { id: 'lantern', icon: '🏮', name: 'Lanterna Vermelha', desc: 'Jogador oficial (10+ jogos) na última colocação em PDL da temporada.' },
    { id: 'legendary-summoner', icon: '🐉', name: 'Invocador Lendário', desc: 'Atingiu o prestigiado Elo Mestre ou superior na temporada (1800+ PDL).' },
    { id: 'perfect-balance', icon: '☯️', name: 'Equilíbrio Perfeito', desc: 'Jogador oficial com exatamente 50% de Winrate (equilíbrio total).' },
    { id: 'general', icon: '🎖️', name: 'General da Baiuca', desc: 'Recordista absoluto de vitórias da temporada!' },
    { id: 'collector', icon: '💎', name: 'Colecionador', desc: 'Detentor de 4 ou mais medalhas/títulos ativos simultaneamente!' }
];

const profile = name => '/player/' + encodeURIComponent(name);
const byPoints = (a, b) => b.pontos - a.pontos || b.winrate - a.winrate;
const percent = p => p.winrate.toLocaleString('pt-BR') + '%';

function Crest({ place }) {
    return (
        <svg className="rb-crest" viewBox="0 0 84 72" aria-hidden="true">
            <g stroke="currentColor" fill="none" strokeWidth="1.6">
                <path d="M19 17 42 5l23 12-4 31-19 18-19-18Z" fill="currentColor" fillOpacity=".1"/>
                <path d="M24 20 42 11l18 9-3 26-15 14-15-14Z"/>
                <path d="m19 25-16-7 8 14 9 4M65 25l16-7-8 14-9 4M21 41l-9-4 11 13M63 41l9-4-11 13"/>
            </g>
            <text x="42" y="44" textAnchor="middle" fill="currentColor" fontFamily="Georgia" fontSize="26" fontWeight="bold">{place}</text>
        </svg>
    );
}

function Award({ type }) {
    return (
        <svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
            {type === 'MVP' ? <>
                <path fill="currentColor" fillOpacity=".19" d="m7 16 14 13 11-19 11 19 14-13-6 29H13Z"/>
                <path d="M14 51h36M18 55h28M32 26l5 7-5 7-5-7Z"/>
                {[7,32,57].map(x => <circle key={x} cx={x} cy={x === 32 ? 7 : 13} r="2"/>)}
            </> : type === 'Taxa' ? <>
                <path d="M38 9A24 24 0 1 0 54 25M36 19a14 14 0 1 0 8 8M31 33l18-18m-6 6V12l10-9v9h9l-10 9Z"/>
                <circle cx="31" cy="33" r="4"/>
            </> : <>
                <path d="M17 42Q6 39 10 24C16 0 48 0 54 24q4 15-7 18l-3 11-12 5-12-5Z"/>
                <path fill="currentColor" d="M17 26q0 14 10 6Zm30 0q0 14-10 6ZM32 36l-2 5h4Z"/>
                <path d="M26 47v7m6-6v8m6-9v7"/>
            </>}
        </svg>
    );
}

function Standings({ official, provisional, trends, badges, seasons }) {
    const [query, setQuery] = useState('');
    const [tier, setTier] = useState('');
    const [cards, setCards] = useState(false);
    const tiers = new Map([...official, ...provisional].map(p => [p.elo.name, p.elo.icon]));
    const groups = [
        { title: 'Ranking Oficial', list: official, hint: '10 ou mais partidas' },
        { title: 'Ranking Provisório', list: provisional, hint: 'Menos de 10 partidas' },
    ];

    return <>
        <div className="league-filters">
            <input type="search" aria-label="Buscar jogador" placeholder="Buscar jogador..." value={query} onChange={e => setQuery(e.target.value)}/>
            <div className="league-tiers" role="group" aria-label="Filtrar por elo">
                <button aria-pressed={!tier} onClick={() => setTier('')}>Todos</button>
                {[...tiers].map(([name, icon]) => <button key={name} aria-pressed={tier === name}
                    onClick={() => setTier(tier === name ? '' : name)}>{icon} {name}</button>)}
            </div>
            <button onClick={() => setCards(!cards)} aria-pressed={cards}>{cards ? 'Ver tabela' : 'Ver cartões'}</button>
        </div>
        {groups.map(({ title, list, hint }, i) => {
            const visible = list.filter(p => (!tier || tier === p.elo.name) &&
                p.name.toLowerCase().includes(query.trim().toLowerCase()));
            return <section key={title} className="league-board" aria-label={title}>
                <div className="league-heading"><h2>{title}</h2><small>{hint}</small></div>
                <div className="rb-panel">
                    <div className={cards ? 'rb-cards' : 'rb-list'}>
                        <div className="rb-row rb-columns" aria-hidden="true">
                            <span>Pos.</span><span>Jogador</span><span>Jogos</span><span>Vitórias / Derrotas</span>
                            <span>Winrate</span><span>Pontos</span><span>Últimas 5</span>
                        </div>
                        {visible.map(p => {
                            const delta = trends[p.name];
                            const medals = badges.get(p.id);
                            const titles = titlesFor(seasons, p.name);
                            return <Link className="rb-row" data-place={i ? undefined : p.position} key={p.id} to={profile(p.name)}>
                                <span className="rb-place">#{p.position}
                                    {!!delta && <small className={delta > 0 ? 'rb-win' : 'rb-loss'}>{delta > 0 ? '▲' : '▼'}{Math.abs(delta)}</small>}
                                </span>
                                <span className="rb-person">
                                    <PlayerAvatar name={p.name} elo={p.elo}/>
                                    <span className="league-nick"><b>{p.name}</b><small>{p.elo.icon} {p.elo.name}</small>
                                        {!!titles.length && <small className="hf-title" title={titles.join(', ')}>♛ {championTitle(titles.length)}</small>}
                                    </span>
                                    <span className="league-badges" title={medals.map(m => m.name).join(', ')}>
                                        {medals.slice(0, 3).map(m => m.icon).join(' ')}{medals.length > 3 && ' +' + (medals.length - 3)}
                                    </span>
                                </span>
                                <span className="rb-games">{p.total}</span>
                                <span className="rb-record"><b className="rb-win">{p.vitorias}V</b> / <b className="rb-loss">{p.derrotas}D</b></span>
                                <span className="rb-rate">{p.total ? percent(p) : '—'}
                                    {p.total > 0 && <i style={{ width: p.winrate + '%' }}/>}</span>
                                <strong>{p.pontos}<small> PDL</small></strong>
                                <span className="rb-form">{p.streak.map((v, j) =>
                                    <i key={j} className={v === 'W' ? 'rb-win' : 'rb-loss'}>{v === 'W' ? 'V' : 'D'}</i>
                                )}{!p.total && '—'}</span>
                            </Link>;
                        })}
                    </div>
                    {!visible.length && <p className="rb-note">{list.length ? 'Nenhum jogador corresponde aos filtros.' :
                        i ? 'Nenhum jogador provisório.' : 'A classificação oficial começa com 10 partidas por jogador.'}</p>}
                </div>
            </section>;
        })}
    </>;
}

export default function Ranking() {
    const { players, history, currentSeason, selectedSeason, changeSeason, podiums } = useContext(AppContext);
    const [showAchievementsLibrary, setShowAchievementsLibrary] = useState(false);
    const matches = useMemo(() => history.filter(m => (m.season || 'Season 1') === selectedSeason), [history, selectedSeason]);
    const ranked = useMemo(() => getPlayersForSeason(players, matches, selectedSeason, currentSeason).sort(byPoints),
        [players, matches, selectedSeason, currentSeason]);
    const positions = list => list.map((p, index) => ({ ...p, position: index + 1 }));
    const official = positions(ranked.filter(p => p.total >= 10));
    const provisional = positions(ranked.filter(p => p.total < 10));
    const seasons = useMemo(() => seasonResults(players, history, currentSeason, podiums), [players, history, currentSeason, podiums]);
    const podium = seasons.find(s => s.season === selectedSeason)?.podium ?? [];
    const bestRate = official.length ? Math.max(...official.map(p => p.winrate)) : null;
    const maxLosses = Math.max(0, ...ranked.map(p => p.derrotas));
    const awards = [
        { type: 'MVP', title: selectedSeason === currentSeason ? 'MVP atual' : 'MVP da temporada',
            leaders: podium.slice(0, 1), value: podium.length ? podium[0].pontos + ' PDL' + (official.length ? '' : ' · Provisório') : 'Aguardando partida' },
        { type: 'Taxa', title: 'Maior winrate', leaders: official.filter(p => p.winrate === bestRate),
            value: bestRate === null ? 'Mínimo de 10 partidas' : bestRate.toLocaleString('pt-BR') + '% de vitórias' },
        { type: 'Derrotas', title: 'Mais derrotas', leaders: ranked.filter(p => maxLosses && p.derrotas === maxLosses),
            value: maxLosses + (maxLosses === 1 ? ' derrota' : ' derrotas') },
    ];
    const trends = useMemo(() => calculateRankingTrend(players, matches, selectedSeason, ranked),
        [players, matches, selectedSeason, ranked]);
    const badges = useMemo(() => new Map(ranked.map(p => [p.id, calculateAchievements(p, ranked, matches, selectedSeason)])),
        [ranked, matches, selectedSeason]);
    const distribution = new Map();
    for (const p of ranked) distribution.set(p.elo.name, (distribution.get(p.elo.name) || 0) + 1);
    const champions = seasons.filter(s => s.closed && s.podium.length).map(s => ({ ...s.podium[0], season: s.season }));

    const handleNextSeason = async () => {
        const { value: code } = await Swal.fire({
            title: 'Iniciar Nova Temporada?',
            text: 'Isso irá arquivar o ranking atual e começar um novo. Digite o código de confirmação:',
            input: 'password',
            inputPlaceholder: 'Código baiuca',
            showCancelButton: true,
            background: '#0a0e14',
            color: '#f0e6d2',
            confirmButtonColor: '#c89b3c'
        });

        if (code === 'baiuca') {
            const nextSeasonNum = parseInt(currentSeason.split(' ')[1]) || 1;
            const newSeasonName = `Season ${nextSeasonNum + 1}`;
            try {
                await changeSeason(newSeasonName);
            } catch (error) {
                Swal.fire('Erro', error.code ? 'Não foi possível iniciar a nova temporada.' : error.message, 'error');
                return;
            }
            Swal.fire('Sucesso!', `Iniciada a ${newSeasonName}`, 'success');
        } else if (code) {
            Swal.fire('Erro', 'Código incorreto!', 'error');
        }
    };


    return (
        <main className="rb league">
            <header className="league-title">
                <Emblem/>
                <h1>League <span>of</span> Legends</h1>
                <p>Ranking competitivo · Baiuca</p>
                <div className="league-actions">
                    <SeasonSelector/>
                    <span>{matches.length} partidas · {ranked.filter(p => p.total).length} ativos</span>
                    <Link to="/matchmaker">Organizar partida ↗</Link>
                </div>
            </header>
            <section className="league-awards" aria-label="Destaques da temporada">
                {awards.map(({ type, title, leaders, value }) => (
                    <div key={type} className="league-award">
                        <Award type={type}/>
                        <div><h2>{title}</h2>
                            <b>{leaders.length ? leaders.map(p => <Link key={p.id} to={profile(p.name)}>{p.name}</Link>) : '—'}</b>
                            <small>{value}</small>
                        </div>
                    </div>
                ))}
            </section>
            <Standings key={selectedSeason} {...{ official, provisional, trends, badges, seasons }}/>
            <div className="league-heading"><h2>Pódio dos melhores</h2><small>Top 3 da temporada</small></div>
            <section className="rb-podium" aria-label="Pódio da temporada">
                {podium.map((p, i) => (
                    <Link to={profile(p.name)} key={p.id}>
                        <PlayerAvatar name={p.name} elo={p.elo}/>
                        <Crest place={i + 1}/>
                        <div><small>{p.elo.name} · {p.total < 10 ? 'Provisório' : 'Oficial'}</small>
                            <b>{p.name}</b><span>{percent(p)} de vitórias</span></div>
                        <div><strong>{p.pontos} PDL</strong><Sparkline history={p.ratingHistory}/></div>
                    </Link>
                ))}
                {!podium.length && <p className="rb-note">Pódio em aberto · A primeira partida define as posições iniciais.</p>}
            </section>
            <aside className="league-extra">
                    <section className="rb-panel">
                        <div className="rb-line"><h2>Últimas partidas</h2><Link to="/history">Histórico ↗</Link></div>
                        {!matches.length && <p className="rb-note">Nenhuma partida nesta temporada.</p>}
                        {matches.slice(0, 3).map(m => (
                            <article key={m.id}>
                                <div className="rb-line"><time>{m.date}</time><strong>+{m.pontosGanhos ?? 20} PDL</strong></div>
                                <p><b className="rb-win">V</b>{m.winners.join(' · ')}</p>
                                <p><b className="rb-loss">D</b>{m.losers.join(' · ')}</p>
                            </article>
                        ))}
                    </section>
                    <section className="rb-panel">
                        <div className="rb-line"><h2>Distribuição de elos</h2><small>{ranked.length} jogadores</small></div>
                        {[...distribution].map(([name, count]) => (
                            <div key={name} className="rb-bar">{name}<meter min="0" max={ranked.length} value={count} aria-label={name}/>{count}</div>
                        ))}
                    </section>
            </aside>
            {champions.length > 0 && <section className="rb-panel">
                <div className="rb-line"><h2>Galeria de campeões</h2><Link to="/hall-da-fama">Hall da Fama ↗</Link></div>
                {champions.map(p => <div className="rb-line" key={p.season}>
                    <span>{p.season}</span><b>{p.name}</b><span>{p.elo.name} · {percent(p)} · {p.pontos} PDL</span>
                </div>)}
            </section>}
            <section className="rb-panel">
                <div className="rb-line"><h2>Biblioteca de medalhas</h2>
                    <button aria-expanded={showAchievementsLibrary} onClick={() => setShowAchievementsLibrary(!showAchievementsLibrary)}>
                        {showAchievementsLibrary ? 'Ocultar' : 'Ver medalhas'}
                    </button>
                </div>
                {showAchievementsLibrary && <div className="rb-medals">
                    {allAchievementsList.map(ach => {
                        const holders = ranked.filter(p => badges.get(p.id).some(m => m.id === ach.id));
                        return <article key={ach.id}>
                            <b>{ach.icon} {ach.name}</b><p>{ach.desc}</p>
                            {holders.map(p => <Link key={p.id} to={profile(p.name)}>{p.name} </Link>)}
                            {!holders.length && <small>Ninguém desbloqueou ainda.</small>}
                        </article>;
                    })}
                </div>}
            </section>
            {selectedSeason === currentSeason && <button className="rb-next" onClick={handleNextSeason}>Iniciar nova temporada</button>}
        </main>
    );
}
