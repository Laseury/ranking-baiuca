import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { allows, divisions, draftOptions, draw, meanRating, outcome, swap, teamStrength } from '../utils/matchmaking';

const labels = ['Time A', 'Time B'];
const modes = {
    smart: ['Equilibrado', 'PDL, forma recente e sinergia'],
    random: ['Aleatório', 'Sorteio puro entre divisões válidas'],
    draft: ['Draft alternado', 'Uma escolha por vez, A e B'],
};
const percent = n => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
const pickedTeams = picks => labels.map((_, side) => picks.filter((_, i) => i % 2 === side));

function Player({ player }) {
    return <>
        <span className="mm-icon">{player.name.slice(0, 1).toUpperCase()}</span>
        <span className="mm-name"><b>{player.name}</b><small>{player.elo.name} · {player.rating} PDL</small></span>
    </>;
}

function Rules({ roster, rules, setRules }) {
    const [first, setFirst] = useState('');
    const [second, setSecond] = useState('');
    const [kind, setKind] = useState('same');
    const name = id => roster.find(p => p.id === id)?.name;
    const exists = rules.some(r => [r.first, r.second].includes(first) && [r.first, r.second].includes(second));
    return <div className="mm-rules">
        <h3>Restrições de dupla</h3>
        {roster.length < 2 ? <small>Selecione pelo menos dois jogadores para criar uma regra.</small> : <>
            <div className="mm-pair">
                {[first, second].map((id, i) => <select key={i} aria-label={'Jogador ' + (i + 1)} value={id}
                    onChange={e => (i ? setSecond : setFirst)(e.target.value)}>
                    <option value="">Jogador {i + 1}</option>
                    {roster.map(p => <option key={p.id} value={p.id} disabled={p.id === (i ? first : second)}>{p.name}</option>)}
                </select>)}
                <select aria-label="Tipo de regra" value={kind} onChange={e => setKind(e.target.value)}>
                    <option value="same">Mesmo time</option><option value="apart">Times opostos</option>
                </select>
                <button disabled={!first || !second || exists} onClick={() => {
                    setRules([...rules, { first, second, together: kind === 'same' }]);
                    setFirst(''); setSecond('');
                }}>Adicionar regra</button>
            </div>
            {first && second && exists && <small>Remova a regra existente para mudar esta dupla.</small>}
        </>}
        {rules.map((r, i) => <div className="mm-rule" key={i}>
            <span>{name(r.first)} {r.together ? '+' : '×'} {name(r.second)}
                <small>{r.together ? 'Mesmo time' : 'Times opostos'}</small></span>
            <button onClick={() => setRules(rules.filter(item => item !== r))}>Remover</button>
        </div>)}
    </div>;
}

function Manual({ players, onBack, onReview }) {
    const [teams, setTeams] = useState([[], []]);
    function assign(id, side) {
        setTeams(teams.map((ids, i) => i === side && !ids.includes(id) ? [...ids, id] : ids.filter(n => n !== id)));
    }
    return <section className="rb-panel">
        <div className="rb-line"><h2>Registro manual</h2><button onClick={onBack}>Voltar ao sorteio</button></div>
        <p className="rb-note">Monte os dois times. Na próxima etapa, confira os pontos e indique o vencedor.</p>
        <div className="mm-players">
            {players.map(p => <div key={p.id} className="mm-player">
                <Player player={p}/>
                {labels.map((label, i) => <button key={label} aria-label={p.name + ' no ' + label}
                    aria-pressed={teams[i].includes(p.id)} onClick={() => assign(p.id, i)}>{i ? 'B' : 'A'}</button>)}
            </div>)}
        </div>
        <div className="rb-line"><b>Time A · {teams[0].length} &nbsp; × &nbsp; Time B · {teams[1].length}</b>
            <button className="mm-gold" disabled={teams.some(t => !t.length)} onClick={() => onReview(teams)}>Conferir times</button>
        </div>
    </section>;
}

function Draft({ selected, choices, onBack, onReview }) {
    const [picks, setPicks] = useState([]);
    const allowed = draftOptions(choices, picks);
    const turn = picks.length % 2;
    const teams = pickedTeams(picks);
    const done = picks.length === selected.length;
    return <section className="rb-panel">
        <div className="rb-line">
            <h2 aria-live="polite">{done ? 'Draft concluído' : 'Vez do ' + labels[turn]}</h2>
            <button onClick={onBack}>Voltar à seleção</button>
        </div>
        <div className="mm-sides">
            {teams.map((ids, i) => <div className={'mm-side side-' + i} key={i}>
                <h3>{labels[i]} · {ids.length}/{selected.length / 2}</h3>
                {ids.map(id => <div className="mm-player" key={id}><Player player={selected.find(p => p.id === id)}/></div>)}
            </div>)}
        </div>
        {!done && <>
            <p className="rb-note">As escolhas incompatíveis com as regras ficam desativadas.</p>
            <div className="mm-players">{selected.filter(p => !picks.includes(p.id)).map(p =>
                <button className="mm-player" key={p.id} disabled={!allowed.has(p.id)} onClick={() => setPicks([...picks, p.id])}>
                    <Player player={p}/>
                </button>)}</div>
        </>}
        <div className="rb-line">
            <button disabled={!picks.length} onClick={() => setPicks(picks.slice(0, -1))}>Desfazer escolha</button>
            {done && <button className="mm-gold" onClick={() => onReview(teams)}>Conferir times</button>}
        </div>
    </section>;
}

function Review({ teams, roster, rules, mode, onChange, onBack, onSave, onRedraw }) {
    const [chosen, setChosen] = useState(null);
    const [winner, setWinner] = useState(null);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const lock = useRef(false);
    const confirmation = useRef(null);
    useEffect(() => {
        if (winner !== null) confirmation.current?.scrollIntoView({ block: 'nearest' });
    }, [winner]);
    const sides = teams.map(ids => ids.map(id => roster.get(id)));
    const odds = sides.map((team, i) => outcome(team, sides[1 - i]));
    const chance = odds[0].chance * 100;
    const gap = Math.abs(chance - 50);
    const level = gap <= 5 ? 'Muito equilibrada' : gap <= 10 ? 'Equilibrada' : 'Com favorito';
    const locked = winner !== null;
    function change(next) {
        setChosen(null);
        setError('');
        onChange(next);
    }
    function pick(id, side) {
        if (chosen === null || teams[side].includes(chosen)) {
            setChosen(chosen === id ? null : id);
            setError('');
            return;
        }
        const next = swap(teams, chosen, id);
        if (!allows(next, rules)) return setError('Essa troca viola uma regra de dupla. Escolha outro jogador.');
        change(next);
    }
    async function save() {
        if (lock.current) return;
        lock.current = true;
        setSaving(true);
        try {
            await onSave(sides, winner);
        } catch (err) {
            setError(err.code ? 'Não foi possível registrar a partida. Confira a conexão e tente novamente.' : err.message);
            lock.current = false;
            setSaving(false);
        }
    }
    return <section className="rb-panel mm-review">
        <div className="rb-line">
            <h2>{mode === 'manual' ? 'Registro manual' : modes[mode][0]}</h2>
            <button disabled={saving} onClick={onBack}>Cancelar partida</button>
        </div>
        <div className="mm-balance">
            <div><b>{percent(chance)}</b><strong>{level}</strong><b>{percent(100 - chance)}</b></div>
            <div className="mm-track"><span style={{ width: chance + '%' }}/></div>
            <small>Chances pelo PDL médio · Diferença de {Math.abs(meanRating(sides[0]) - meanRating(sides[1])).toLocaleString('pt-BR', {maximumFractionDigits: 1})} PDL</small>
        </div>
        {!locked && <p role="status" className="mm-hint">{chosen === null
            ? 'Para trocar jogadores, selecione um de cada time.'
            : roster.get(chosen).name + ' selecionado. Escolha alguém do outro time para trocar.'}</p>}
        <div className="mm-sides">
            {sides.map((team, i) => <div key={i} className={'mm-side side-' + i}>
                <div className="rb-line"><h3>{labels[i]}</h3><small>Média · {meanRating(team).toLocaleString('pt-BR', {maximumFractionDigits: 1})} PDL</small></div>
                <p className="mm-pay"><b className="rb-win">Vitória +{odds[i].points}</b><b className="rb-loss">Derrota −{odds[1 - i].points}</b> PDL por jogador</p>
                {team.map(p => <button className="mm-player" key={p.id} aria-pressed={chosen === p.id}
                    disabled={locked} onClick={() => pick(p.id, i)}>
                    <Player player={p}/><small>+{odds[i].points} / −{Math.min(p.rating, odds[1 - i].points)}</small>
                </button>)}
                {!locked && <button className="mm-winner" disabled={chosen !== null} onClick={() => { setWinner(i); setError(''); }}>{labels[i]} venceu</button>}
            </div>)}
        </div>
        {error && <p className="rb-note rb-loss" role="alert">{error}</p>}
        <div className="rb-line" ref={confirmation}>
            {locked ? <>
                <b>Confirmar vitória do {labels[winner]} por +{odds[winner].points} PDL?</b>
                <button disabled={saving} onClick={() => { setWinner(null); setError(''); }}>Voltar</button>
                <button disabled={saving} className="mm-gold" onClick={save}>{saving ? 'Salvando…' : 'Confirmar resultado'}</button>
            </> : <>
                <button onClick={() => change([...teams].reverse())}>Inverter times</button>
                {chosen !== null && <button onClick={() => { setChosen(null); setError(''); }}>Cancelar troca</button>}
                {onRedraw && <button onClick={() => change(onRedraw())}>Sortear novamente</button>}
            </>}
        </div>
    </section>;
}

export default function MatchMaker({ players, history, onMatchResult }) {
    const [ids, setIds] = useState([]);
    const [rules, setRules] = useState([]);
    const [query, setQuery] = useState('');
    const [mode, setMode] = useState('smart');
    const [stage, setStage] = useState('select');
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [stage]);
    const [teams, setTeams] = useState(null);
    const [last, setLast] = useState(null);
    const [result, setResult] = useState(null);
    const [manual, setManual] = useState(false);
    const roster = useMemo(() => new Map(players.map(p => [p.id, p])), [players]);
    const selected = useMemo(() => ids.map(id => roster.get(id)).filter(Boolean), [ids, roster]);
    const choices = useMemo(() => divisions(ids, rules), [ids, rules]);
    const missing = selected.length !== ids.length;
    const ready = !missing && choices.length > 0;
    const repeat = last && last.teams.flat().every(id => roster.has(id)) && allows(last.teams, rules);
    const filtered = players.filter(p => p.name.toLowerCase().includes(query.trim().toLowerCase()));
    function toggle(id) {
        if (ids.includes(id)) {
            setIds(ids.filter(x => x !== id));
            setRules(rules.filter(r => r.first !== id && r.second !== id));
        } else if (ids.length < 10) setIds([...ids, id]);
    }
    function randomize() {
        return draw(choices, mode === 'smart' ? teamStrength(selected, history) : null);
    }
    function review(next, isManual = false) {
        setManual(isManual);
        setTeams(next);
        setStage('review');
    }
    function back() {
        setStage('select');
        setQuery('');
    }
    async function save(sides, winner) {
        const points = await onMatchResult(sides[winner], sides[1 - winner]);
        if (!manual) setLast({ teams, mode });
        setResult({ sides, winner, points });
        setStage('result');
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            confetti({ particleCount: 95, spread: 70, colors: ['#c89b3c', '#f0e6d2', '#649dd9'] });
        }
    }
    if (stage === 'result') return <section className="rb-panel mm-result">
        <div className="rb-kicker">Resultado registrado</div>
        <h2>Vitória do {labels[result.winner]}</h2>
        {result.sides.map((team, i) => <p key={i}>
            <b className={i === result.winner ? 'rb-win' : 'rb-loss'}>{labels[i]}</b>{' · '}
            {team.map(p => p.name + ' (' + (i === result.winner ? '+' + result.points : '−' + Math.min(p.rating, result.points)) + ')').join(' · ')}
        </p>)}
        <button className="mm-gold" onClick={back}>Nova partida</button>
    </section>;
    if (stage === 'manual') return <Manual players={players} onBack={back} onReview={next => review(next, true)}/>;
    if ((stage === 'review' && teams.flat().some(id => !roster.has(id))) || (stage === 'draft' && missing)) {
        return <section className="rb-panel rb-line">Um jogador saiu do ranking. Revise a seleção.<button onClick={back}>Voltar</button></section>;
    }
    if (stage === 'draft') return <Draft selected={selected} choices={choices} onBack={back} onReview={review}/>;
    if (stage === 'review') return <Review teams={teams} roster={roster} rules={manual ? [] : rules}
        mode={manual ? 'manual' : mode} onChange={setTeams} onBack={back} onSave={save}
        onRedraw={!manual && mode !== 'draft' ? randomize : null}/>;

    return <div className="rb-grid">
        <section className="rb-panel">
            <div className="rb-line"><h2>Jogadores <small>{ids.length}/10</small></h2>
                <input type="search" aria-label="Buscar jogador" placeholder="Buscar jogador" value={query} onChange={e => setQuery(e.target.value)}/>
                <button disabled={!ids.length} onClick={() => { setIds([]); setRules([]); setQuery(''); }}>Limpar</button>
            </div>
            <div className="mm-players">
                {filtered.map(p => <button key={p.id} className="mm-player" aria-pressed={ids.includes(p.id)}
                    disabled={ids.length === 10 && !ids.includes(p.id)} onClick={() => toggle(p.id)}>
                    <Player player={p}/><span className="mm-check" aria-hidden="true">{ids.includes(p.id) ? '✓' : '+'}</span>
                </button>)}
                {!filtered.length && <p>Nenhum jogador encontrado.</p>}
            </div>
            <div className="rb-line mm-secondary"><Link to="/new-player">Cadastrar jogador ↗</Link>
                <button onClick={() => setStage('manual')}>Registro manual</button>
            </div>
        </section>
        <section className="rb-panel mm-settings">
            <div className="rb-line"><h2>Montar times</h2><small>{ready ? ids.length / 2 + ' × ' + ids.length / 2 : '3×3 · 4×4 · 5×5'}</small></div>
            <div className="mm-modes">{Object.entries(modes).map(([id, [title, desc]], index) =>
                <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                        <path d={['M12 3v17M6 21h12M3 6h18M6 6l-4 9q4 4 8 0L6 6m12 0-4 9q4 4 8 0l-4-9',
                            'M2 6h4c6 0 6 12 12 12h4m-4-4 4 4-4 4M2 18h4q2 0 4-3m4-6q2-3 4-3h4m-4-4 4 4-4 4',
                            'M3 7h17m-5-5 5 5-5 5M21 17H4m5-5-5 5 5 5'][index]}/>
                    </svg>
                    <span><b>{title}</b><small>{desc}</small></span>
                </button>)}</div>
            {mode === 'smart' && <details><summary>Como funciona o equilíbrio?</summary>
                O sorteio minimiza a diferença de força entre os times. Cada vitória nas últimas 10 vale +4 e cada derrota −4 no cálculo.
                A sinergia média de duplas com 3 ou mais jogos ajusta até 30 pontos. Esses ajustes não alteram o PDL.
            </details>}
            <Rules key={JSON.stringify(ids)} roster={selected} rules={rules} setRules={setRules}/>
            <div className="mm-launch">
                <p role="status" className={!ready && ids.length >= 6 ? 'rb-loss' : ''}>
                    {missing ? 'Limpe a seleção para remover jogadores indisponíveis.' : ids.length < 6 ? 'Selecione de 6 a 10 jogadores.'
                        : ids.length % 2 ? 'Selecione um número par de jogadores.' : !ready ? 'Não há divisão possível. Remova uma das regras.'
                        : 'Tudo pronto para formar os times.'}
                </p>
                <button className="mm-gold" disabled={!ready} onClick={() => mode === 'draft' ? setStage('draft') : review(randomize())}>
                    {mode === 'draft' ? 'Iniciar draft' : 'Sortear times'}
                </button>
                {last && <button disabled={!repeat} onClick={() => {
                    setIds(last.teams.flat()); setMode(last.mode); review(last.teams);
                }}>Repetir última partida</button>}
                {last && !repeat && <small>Confira os jogadores e as regras antes de repetir.</small>}
            </div>
        </section>
    </div>;
}
