import { useContext, useMemo } from 'react';
import { AppContext } from '../context/AppContext';
import MatchMaker from '../components/MatchMaker';
import { getPlayersForSeason } from '../utils/season';
import './Ranking.css';
import './MatchMakerPage.css';

export default function MatchMakerPage() {
    const { players, history, currentSeason, handleMatchResult } = useContext(AppContext);
    const matches = useMemo(() => history.filter(m => (m.season || 'Season 1') === currentSeason), [history, currentSeason]);
    const roster = useMemo(() => getPlayersForSeason(players, matches, currentSeason, currentSeason)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), [players, matches, currentSeason]);

    return (
        <main className="rb mm">
            <section className="rb-hero">
                <div className="rb-kicker">{currentSeason} · Temporada ativa</div>
                <h1>Organizar partida</h1>
                <p><b>{roster.length}</b> jogadores <em>◆</em> <b>{matches.length}</b> partidas na temporada</p>
            </section>
            <MatchMaker key={currentSeason} players={roster} history={matches} onMatchResult={handleMatchResult}/>
        </main>
    );
}
