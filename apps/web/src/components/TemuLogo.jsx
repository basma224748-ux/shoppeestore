import React from 'react';

const ORANGE = '#F7700A';
const INK = '#FFFFFF';

/**
 * TEMU brand mark — orange squircle, the four product icons
 * (dress, rocking horse, high heel, handbag) and the rounded TEMU wordmark.
 * Pure SVG so it stays crisp from 16px favicon up to hero size.
 */
const TemuLogo = ({ size = 28, className = '' }) => (
    <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Temu"
    >
        <rect x="0" y="0" width="100" height="100" rx="23" fill={ORANGE} />

        {/* dress */}
        <path d="M25.6 26.8 L28.6 30.4 L31.6 26.8 L30.6 34 L35.8 43.6 L21.4 43.6 L26.6 34 Z" fill={INK} />

        {/* rocking horse */}
        <path d="M37.8 32.2 L34.9 34.4 L37.6 35.4 Z" fill={INK} />
        <rect x="37.4" y="31.6" width="11.6" height="6.8" rx="3.4" fill={INK} />
        <path d="M46.2 31.6 L49.8 27.8 L51.8 29.9 L48.6 34.2 Z" fill={INK} />
        <rect x="39.2" y="37.2" width="2.7" height="5.6" rx="1.35" fill={INK} />
        <rect x="44.6" y="37.2" width="2.7" height="5.6" rx="1.35" fill={INK} />
        <path d="M35.4 43.2 Q42.6 47 49.8 43.2" stroke={INK} strokeWidth="1.9" strokeLinecap="round" fill="none" />

        {/* high heel */}
        <path d="M49.8 43.4 L50.6 38.6 L52.4 39 L52.1 43.4 Z" fill={INK} />
        <path d="M53.6 43.4 C53.8 39.2 55.8 35.6 58.8 33.6 L60.2 32.6 C62 35 63 37.8 63.2 40.6 L63.4 43.4 Z" fill={INK} />

        {/* handbag with a smile */}
        <rect x="64.4" y="33.2" width="13.2" height="9.6" rx="2.8" fill={INK} />
        <path d="M67.6 33.2 C67.6 28.8 74.4 28.8 74.4 33.2" stroke={INK} strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <circle cx="68.8" cy="37" r="0.95" fill={ORANGE} />
        <circle cx="73.2" cy="37" r="0.95" fill={ORANGE} />
        <path d="M69 39.2 C70.3 40.6 71.7 40.6 73 39.2" stroke={ORANGE} strokeWidth="1.15" strokeLinecap="round" fill="none" />

        {/* TEMU wordmark */}
        <g fill={INK}>
            <rect x="19.5" y="50" width="13" height="6" rx="3" />
            <rect x="23" y="50" width="6" height="20" rx="3" />
            <rect x="35" y="50" width="6" height="20" rx="3" />
            <rect x="35" y="50" width="12" height="6" rx="3" />
            <rect x="35" y="57" width="9" height="5" rx="2.5" />
            <rect x="35" y="64" width="12" height="6" rx="3" />
            <rect x="49.5" y="50" width="6" height="20" rx="3" />
            <rect x="60" y="50" width="6" height="20" rx="3" />
        </g>
        <g stroke={INK} strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M52.6 53.4 L57.7 61 L62.9 53.4" />
        </g>
        <g stroke={INK} strokeWidth="6" strokeLinecap="round" fill="none">
            <path d="M67.5 50 V59.4 A5.5 5.5 0 0 0 78.5 59.4 V50" />
        </g>
    </svg>
);

export default TemuLogo;
