import { useContext, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SeasonSelector from '../components/SeasonSelector';
import Emblem from '../components/Emblem';
import { AppContext } from '../context/AppState';
import { calculateTeamSynergies } from '../utils/season';
import { defaults, selectMatches, bounds, authorOf, formatOf } from '../utils/historyFilters';
import './Ranking.css';
import './ClassicRanking.css';
import './History.css';

const dateFormat = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium',
});
const unique = values => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'pt-BR'));
const options = values => values.map(v => <option key={v}>{v}</option>);
const pageSize = 10;

function Filters({ matches, filters, update, reset }) {
    const names = useMemo(() => unique(matches.flatMap(m => [...m.winners, ...m.losers])), [matches]);
    const authors = unique(matches.map(authorOf));
    const formats = unique(matches.map(formatOf));
    const field = key => ({ value: filters[key], onChange: e => update({ [key]: e.target.value }) });
    return <section className="rb-panel archive-controls">
        <div className="rb-line">
            <h2>Filtros de partida</h2>
            <small>Horário de Brasília</small>
            <button onClick={reset}>Limpar filtros</button>
        </div>
        <div className="archive-fields">
            <label>Data inicial<input type="date" value={filters.from} onChange={e => update({ from: e.target.value, startTime: '' })}/></label>
            <label>Hora inicial<input type="time" step="1" disabled={!filters.from} {...field('startTime')}/></label>
            <label>Data final<input type="date" value={filters.to} onChange={e => update({ to: e.target.value, endTime: '' })}/></label>
            <label>Hora final<input type="time" step="1" disabled={!filters.to} {...field('endTime')}/></label>
            <label>Jogador<select value={filters.player} onChange={e => update({ player: e.target.value, result: '', partner: '', relation: '' })}>
                <option value="">Todos os jogadores</option>{options(names)}
            </select></label>
            <label>Resultado<select disabled={!filters.player} {...field('result')}>
                <option value="">Todos</option><option value="win">Vitórias</option><option value="loss">Derrotas</option>
            </select></label>
            <label>Segundo jogador<select disabled={!filters.player} value={filters.partner} onChange={e => update({ partner: e.target.value, relation: '' })}>
                <option value="">Qualquer jogador</option>{options(names.filter(n => n !== filters.player))}
            </select></label>
            <label>Confronto<select disabled={!filters.partner} {...field('relation')}>
                <option value="">Qualquer lado</option><option value="ally">Mesmo time</option><option value="enemy">Adversários</option>
            </select></label>
            <label>Registrado por<select {...field('author')}><option value="">Todos</option>{options(authors)}</select></label>
            <label>Formato<select {...field('format')}><option value="">Todos os formatos</option>{options(formats)}</select></label>
            <label>Ordenar por<select {...field('order')}>
                <option value="new">Mais recentes</option><option value="old">Mais antigas</option><option value="points">Maior ganho de PDL</option>
            </select></label>
        </div>
    </section>;
}

function Synergies({ match, matches }) {
    const [open, setOpen] = useState(false);
    return <details onToggle={e => setOpen(e.currentTarget.open)}>
        <summary>Sinergias da temporada</summary>
        {open && [match.winners, match.losers].map((team, index) => {
            const pairs = calculateTeamSynergies(matches, team, match.season || 'Season 1');
            return <div className="archive-pairs" key={index}>
                <b>{index ? 'Perdedores' : 'Vencedores'}</b>
                {pairs.length ? pairs.map(s => <span key={JSON.stringify([s.p1, s.p2])} className={s.type === 'good' ? 'rb-win' : 'rb-loss'}>
                    {s.p1} + {s.p2} · {Math.round(s.wr)}%
                </span>) : <small>Nenhuma dupla em destaque</small>}
            </div>;
        })}
    </details>;
}

function MatchList({ matches, selectedSeason, canDelete, deleteMatch }) {
    const [filters, setFilters] = useState(defaults);
    const [page, setPage] = useState(1);
    const [deletingId, setDeletingId] = useState(null);
    const update = patch => { setFilters({ ...filters, ...patch }); setPage(1); };
    const { start, end } = bounds(filters);
    const invalid = start > end;
    const filtered = useMemo(() => selectMatches(matches, filters), [matches, filters]);
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const current = Math.min(page, pages);
    const visible = filtered.slice((current - 1) * pageSize, current * pageSize);
    const wins = filtered.filter(m => m.winners.includes(filters.player)).length;
    const participants = new Set(filtered.flatMap(m => [...m.winners, ...m.losers]));
    const remove = async match => {
        if (!window.confirm([
            'Excluir a partida de ' + dateFormat.format(match.timestamp) + '?',
            'Vencedores: ' + match.winners.join(', '),
            'Perdedores: ' + match.losers.join(', '),
            'Os pontos serão recalculados. Esta ação não pode ser desfeita.',
        ].join('\\n'))) return;
        setDeletingId(match.id);
        try {
            await deleteMatch(match);
        } catch (error) {
            window.alert(error.code ? 'Não foi possível excluir a partida. Confira a conexão e tente novamente.' : error.message);
        } finally {
            setDeletingId(null);
        }
    };
    return <>
        <Filters {...{ filters, matches, update }} reset={() => update(defaults)}/>
        <div className="league-heading" aria-live="polite">
            <h2>{filtered.length} {filtered.length === 1 ? 'partida' : 'partidas'}</h2>
            <small>{filters.player ? filters.player + ' · ' + wins + 'V · ' + (filtered.length - wins) + 'D' : participants.size + ' jogadores'} · {selectedSeason}</small>
        </div>
        {invalid ? <p role="alert" className="rb-panel rb-note rb-loss">O início do intervalo deve ser anterior ou igual ao fim.</p>
            : !filtered.length && <p className="rb-panel rb-note">{matches.length ? 'Nenhuma partida encontrada com estes filtros.' : 'Ainda não há partidas nesta temporada.'}</p>}
        {visible.map(m => <section className="rb-panel archive-game" key={m.id}>
            <div className="rb-line">
                <time dateTime={new Date(m.timestamp).toISOString()}>{dateFormat.format(m.timestamp)}</time>
                <small>{formatOf(m)}</small>
                <small>Registro · {authorOf(m)}</small>
            </div>
            <div className="archive-teams">
                {[m.winners, m.losers].map((team, i) => <div key={i}>
                    <div className={i ? 'rb-loss' : 'rb-win'}>
                        <b>{i ? 'Derrota' : 'Vitória'}</b>
                        <strong>{i ? '−' + (m.pontosPerdidos ?? 20) : '+' + (m.pontosGanhos ?? 20)} PDL</strong>
                    </div>
                    <div>{team.map(name => <Link key={name} to={'/player/' + encodeURIComponent(name)}
                        className={name === filters.player || name === filters.partner ? 'archive-selected' : undefined}>
                        {name}
                    </Link>)}</div>
                </div>)}
            </div>
            <div className="archive-foot">
                <Synergies match={m} matches={matches}/>
                {canDelete && <button disabled={deletingId !== null} onClick={() => remove(m)}
                    aria-label={'Excluir partida de ' + dateFormat.format(m.timestamp)}>{deletingId === m.id ? 'Excluindo…' : 'Excluir'}</button>}
            </div>
        </section>)}
        {pages > 1 && <div className="archive-pages">
            <button disabled={current === 1} onClick={() => setPage(current - 1)}>Anterior</button>
            <span>{current} / {pages}</span>
            <button disabled={current === pages} onClick={() => setPage(current + 1)}>Próxima</button>
        </div>}
    </>;
}

export default function History() {
    const { history, selectedSeason, currentSeason, deleteMatch } = useContext(AppContext);
    const matches = useMemo(() => history.filter(m => (m.season || 'Season 1') === selectedSeason), [history, selectedSeason]);
    return <main className="rb league archive">
        <header className="league-title">
            <Emblem/>
            <h1>Histórico <span>de</span> partidas</h1>
            <p>Ranking competitivo · Baiuca</p>
            <div className="league-actions"><SeasonSelector/><Link to="/matchmaker">Nova partida ↗</Link></div>
        </header>
        <MatchList key={selectedSeason} {...{ matches, selectedSeason, deleteMatch }} canDelete={selectedSeason === currentSeason}/>
    </main>;
}
