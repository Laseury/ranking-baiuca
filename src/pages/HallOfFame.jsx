import { useContext, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppContext } from '../context/AppState';
import SeasonCalendar from '../components/SeasonCalendar';
import Emblem from '../components/Emblem';
import { seasonResults, careerTable, recordsFor, rivalries, championTitle } from '../utils/competition';
import './Ranking.css';
import './ClassicRanking.css';
import './HallOfFame.css';

const profile = name => '/player/' + encodeURIComponent(name);
const places = ['Campeão', 'Vice-campeão', 'Terceiro lugar'];
const sections = ['Pódios', 'Classificação geral', 'Recordes', 'Rivalidades', 'Calendário'];

function Rivalries({ history, seasons, players }) {
    const { selectSeason, currentSeason } = useContext(AppContext);
    const [scope, setScope] = useState('');
    const [name, setName] = useState('');
    const [limit, setLimit] = useState(8);
    const pairs = useMemo(() => rivalries(scope ? seasons.find(s => s.season === scope)?.games ?? [] : history),
        [scope, seasons, history]);
    const filtered = pairs.filter(p => !name || p.a === name || p.b === name);
    return <>
        <div className="rb-line">
            <select aria-label="Temporada das rivalidades" value={scope} onChange={e => { setScope(e.target.value); setLimit(8); }}>
                <option value="">Todas as temporadas</option>
                {seasons.map(s => <option key={s.season}>{s.season}</option>)}
            </select>
            <select aria-label="Jogador das rivalidades" value={name} onChange={e => { setName(e.target.value); setLimit(8); }}>
                <option value="">Todos os jogadores</option>
                {players.map(p => <option key={p.id}>{p.name}</option>)}
            </select>
        </div>
        <p className="rb-note">Somente adversários. Primeiro os duelos mais frequentes, depois os placares mais próximos. A sequência indica quem venceu os últimos cinco confrontos, do mais antigo ao mais recente.</p>
        {!filtered.length && <p className="rb-note">Nenhum duelo encontrado.</p>}
        {filtered.slice(0, limit).map(p => <div key={p.key} className="hf-duel">
            <div className="hf-score"><Link to={profile(p.a)}>A · {p.a}</Link>
                <strong>{p.left} × {p.right}</strong><Link to={profile(p.b)}>{p.b} · B</Link></div>
            <small>{p.total} confrontos</small>
            <div className="hf-form">{p.recent.map((winner, i) => <span key={i} data-left={winner === p.a} title={winner} aria-label={winner}>{winner === p.a ? 'A' : 'B'}</span>)}</div>
            <Link onClick={() => selectSeason(scope || currentSeason)} to={'/compare?' + new URLSearchParams({ a: p.a, b: p.b })}>Comparar na {scope || currentSeason} ↗</Link>
        </div>)}
        {filtered.length > limit && <button className="hf-more" onClick={() => setLimit(limit + 8)}>Ver mais duelos</button>}
    </>;
}

export default function HallOfFame() {
    const { history, players, currentSeason, selectSeason, podiums } = useContext(AppContext);
    const [view, setView] = useState(sections[0]);
    const seasons = useMemo(() => seasonResults(players, history, currentSeason, podiums), [players, history, currentSeason, podiums]);
    const career = useMemo(() => careerTable(seasons), [seasons]);
    const records = useMemo(() => recordsFor(seasons), [seasons]);
    const closed = seasons.filter(s => s.closed);
    return <main className="rb league hf">
        <header className="league-title">
            <Emblem/>
            <h1>Hall <span>da</span> Fama</h1>
            <p>Ranking competitivo · Baiuca</p>
            <div className="league-actions"><Link to="/">← Ranking</Link><span>{closed.length} temporadas encerradas · {history.length} partidas</span></div>
        </header>
        <div className="rb-tabs hf-tabs">{sections.map(section =>
            <button key={section} aria-pressed={section === view} onClick={() => setView(section)}>{section}</button>)}</div>
        {view === sections[0] && <>
            <div className="rb-panel rb-line"><b>{currentSeason} · Em andamento</b><small>O pódio será definido no encerramento</small>
                <Link to="/" onClick={() => selectSeason(currentSeason)}>Classificação atual ↗</Link>
            </div>
            {closed.map(s => <section key={s.season}>
                <div className="league-heading"><h2>{s.season}</h2><small>{s.games.length} partidas</small></div>
                <div className="hf-podium">
                    {places.map((place, i) => {
                        const player = s.podium[i];
                        return <div key={place} className="rb-panel">
                            <span aria-hidden="true">{['I','II','III'][i]}</span>
                            <h3>{place}</h3>
                            {player ? <>
                                <Link to={profile(player.name)} onClick={() => selectSeason(s.season)}>{player.name}</Link>
                                <b>{player.rating} PDL</b>
                                <small>{player.vitorias}V · {player.derrotas}D · {player.winrate.toLocaleString('pt-BR')}% de vitórias</small>
                                {player.total < 10 && <small>Provisório</small>}
                            </> : <small>Sem classificação</small>}
                        </div>;
                    })}
                </div>
                <Link className="hf-open" to="/" onClick={() => selectSeason(s.season)}>Ver classificação da {s.season} ↗</Link>
            </section>)}
        </>}
        {view === sections[1] && <section className="rb-panel">
            <div className="rb-line"><h2>Classificação geral</h2></div>
            <p className="rb-note">Soma dos saldos de PDL de todas as temporadas, inclusive a atual. Os 1.000 pontos iniciais de cada temporada ficam fora da soma. Desempate por aproveitamento e vitórias.</p>
            {!career.length && <p className="rb-note">Nenhuma partida registrada.</p>}
            {career.map((p, i) => <Link key={p.name} to={profile(p.name)} className="hf-career">
                <b>#{i + 1}</b>
                <div><b>{p.name}</b>{p.titles > 0 && <small>♛ {championTitle(p.titles)}</small>}</div>
                <span>{p.wins}V · {p.total - p.wins}D</span>
                <span>{(p.wins * 100 / p.total).toLocaleString('pt-BR', {maximumFractionDigits:1})}%</span>
                <span>{p.podiums} {p.podiums === 1 ? 'pódio' : 'pódios'}</span>
                <strong>{p.net > 0 ? '+' : ''}{p.net} PDL</strong>
            </Link>)}
        </section>}
        {view === sections[2] && <>
            <div className="league-heading"><h2>Recordes históricos</h2><small>Melhores marcas em uma temporada</small></div>
            {!records.length && <p className="rb-note">Nenhuma marca registrada.</p>}
            <div className="hf-records">{records.map(r => <section className="rb-panel" key={r.label}>
                <h2>{r.label}</h2><strong>{r.value}</strong>
                {r.holders.map(p => <Link key={JSON.stringify([p.season,p.name])} to={profile(p.name)} onClick={() => selectSeason(p.season)}>
                    {p.name} <small>· {p.season}</small>
                </Link>)}
            </section>)}</div>
        </>}
        {view === sections[3] && <section className="rb-panel"><Rivalries {...{ history, seasons, players }}/></section>}
        {view === sections[4] && <SeasonCalendar seasons={seasons}/>}
    </main>;
}
