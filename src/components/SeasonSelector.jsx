import { useContext } from 'react';
import { AppContext } from '../context/AppContext';
import { getSeasonOptions } from '../utils/season';

export default function SeasonSelector() {
    const { currentSeason, selectedSeason, selectSeason } = useContext(AppContext);
    return (
        <select aria-label="Temporada exibida" value={selectedSeason}
            onChange={event => selectSeason(event.target.value)}
            style={{ color: 'var(--primary-color)', background: '#0a0e14', border: '1px solid currentColor', borderRadius: '6px', padding: '0.5rem' }}>
            {getSeasonOptions(currentSeason).map(season => (
                <option key={season} value={season}>
                    {season}{season === currentSeason ? ' (Atual)' : ''}
                </option>
            ))}
        </select>
    );
}