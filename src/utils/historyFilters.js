export const defaults = {
    from: '', to: '', startTime: '', endTime: '', player: '', result: '',
    partner: '', relation: '', author: '', format: '', order: 'new',
};

export const formatOf = m => m.winners.length + ' × ' + m.losers.length;
export const authorOf = m => m.createdBy || 'Sistema';

export function bounds(filters) {
    // Horário de Brasília nas temporadas da Baiuca. O segundo final inclui os milissegundos.
    const timestamp = (date, time) => Date.parse(date + 'T' + time + '-03:00');
    const start = filters.from ? timestamp(filters.from, filters.startTime || '00:00:00') : -Infinity;
    const end = filters.to ? timestamp(filters.to, filters.endTime || '23:59:59') + 999 : Infinity;
    return { start, end };
}

export function selectMatches(matches, filters) {
    const { start, end } = bounds(filters);
    const { player, result, partner, relation, author, format, order } = filters;
    return matches.filter(m => {
        if (m.timestamp < start || m.timestamp > end) return false;
        if (author && authorOf(m) !== author) return false;
        if (format && formatOf(m) !== format) return false;
        if (!player) return true;
        const win = m.winners.includes(player);
        if (!win && !m.losers.includes(player)) return false;
        if (result && win !== (result === 'win')) return false;
        if (!partner) return true;
        const together = (win ? m.winners : m.losers).includes(partner);
        const against = (win ? m.losers : m.winners).includes(partner);
        return relation === 'ally' ? together : relation === 'enemy' ? against : together || against;
    }).sort((a, b) => {
        if (order === 'points') return (b.pontosGanhos ?? 20) - (a.pontosGanhos ?? 20) || b.timestamp - a.timestamp;
        return order === 'old' ? a.timestamp - b.timestamp : b.timestamp - a.timestamp;
    });
}
