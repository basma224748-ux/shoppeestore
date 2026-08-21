import React from 'react';

const ShopeeLogo = ({ size = 28, className = '' }) => (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} xmlns="http://www.w3.org/2000/svg">
        <circle cx="50" cy="50" r="50" fill="#EE4D2D" />
        <path
            d="M30 38 C30 32 36 26 50 26 C64 26 70 32 70 38 L72 72 C72 76 68 80 50 80 C32 80 28 76 28 72 Z"
            fill="#fff"
            fillOpacity="0.95"
        />
        <path
            d="M30 38 C30 32 36 26 50 26 C64 26 70 32 70 38"
            fill="none"
            stroke="#EE4D2D"
            strokeWidth="4"
            strokeLinecap="round"
        />
        <path
            d="M38 26 C38 20 44 16 50 16 C56 16 62 20 62 26"
            fill="none"
            stroke="#EE4D2D"
            strokeWidth="5"
            strokeLinecap="round"
        />
        <text x="50" y="62" textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize="30" fill="#EE4D2D">S</text>
    </svg>
);

export default ShopeeLogo;
