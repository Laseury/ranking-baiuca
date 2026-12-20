import { useContext, useEffect, useState } from 'react';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { AppContext } from '../context/AppState';
import { dateError } from '../utils/competition';

const display = value => value ? value.split('-').reverse().join('/') : 'Em aberto';

function Editor({ season, calendar, close }) {
    const [start, setStart] = useState(calendar[season]?.start || '');
    const [end, setEnd] = useState(calendar[season]?.end || '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const invalid = dateError(season, start, end, calendar);
    async function save(event) {
        event.preventDefault();
        if (busy || invalid) return;
        setBusy(true);
        try {
            await setDoc(doc(db, 'season_calendar', season), { start, end });
            close();
        } catch {
            setError('Não foi possível salvar. Confira sua conexão e as permissões.');
            setBusy(false);
        }
    }
    return <form className="hf-edit" onSubmit={save}>
        <label>Início<input type="date" value={start} onChange={e => setStart(e.target.value)}/></label>
        <label>Encerramento<input type="date" value={end} onChange={e => setEnd(e.target.value)}/></label>
        <button disabled={busy || !!invalid}>{busy ? 'Salvando…' : 'Salvar datas'}</button>
        <button type="button" disabled={busy} onClick={close}>Cancelar</button>
        {(invalid || error) && <span role="alert">{invalid || error}</span>}
    </form>;
}

export default function SeasonCalendar({ seasons }) {
    const { user } = useContext(AppContext);
    const [calendar, setCalendar] = useState(null);
    const [failed, setFailed] = useState(false);
    const [editing, setEditing] = useState(null);
    useEffect(() => {
        if (!user) return;
        return onSnapshot(collection(db, 'season_calendar'), snapshot => {
            setCalendar(Object.fromEntries(snapshot.docs.map(d => [d.id, d.data()])));
        }, () => setFailed(true));
    }, [user]);
    return <section className="rb-panel">
        <div className="rb-line"><h2>Calendário das temporadas</h2></div>
        <p className="rb-note">As datas são informativas. A troca de temporada continua manual no ranking e mantém as partidas originais.</p>
        {failed ? <p role="alert" className="rb-note">Calendário indisponível. Verifique as permissões.</p> :
            !calendar ? <p className="rb-note">Carregando datas…</p> :
            seasons.map(({ season, closed }) => <div key={season} className="hf-calendar">
                <div><b>{season}</b><small>{closed ? 'Encerrada' : 'Em andamento'}</small></div>
                {editing === season ? <Editor calendar={calendar} season={season} close={() => setEditing(null)}/> : <>
                    <div><small>Início</small>{display(calendar[season]?.start)}</div>
                    <div><small>Encerramento</small>{display(calendar[season]?.end)}</div>
                    <button disabled={!!editing} onClick={() => setEditing(season)}>Editar datas</button>
                </>}
            </div>)}
    </section>;
}
