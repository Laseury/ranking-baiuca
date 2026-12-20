export default function Emblem() {
    return (
        <svg className="league-emblem" aria-hidden="true" viewBox="0 0 240 76">
            <defs>
                <linearGradient id="league-gold" x2="0" y2="1">
                    <stop stopColor="#fff1b7"/><stop offset=".48" stopColor="#e7b353"/><stop offset="1" stopColor="#815220"/>
                </linearGradient>
            </defs>
            {[false, true].map(flip => (
                <g key={String(flip)} transform={flip ? 'translate(240 0) scale(-1 1)' : undefined} fill="url(#league-gold)">
                    <path d="M98 23 3 9 20 23 96 32ZM96 36 28 27 45 39 99 44ZM101 48 54 43 72 53 108 57Z"/>
                    <path d="M101 19 85 5l9 16 4 27 22 24V58Z"/>
                </g>
            ))}
            <path fill="#071525" stroke="url(#league-gold)" strokeWidth="3" d="M120 3 99 30l21 34 21-34Z"/>
            <path fill="#6de5ff" d="m120 13-14 17 14 23 14-23Z"/>
            <path fill="#1982a0" d="m106 30 14 23 14-23-14 5Z"/>
            <path fill="#dcffff" d="m120 13-14 17 14 5Z"/>
        </svg>
    );
}
