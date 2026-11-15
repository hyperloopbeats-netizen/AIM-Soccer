import React from 'react';
import { CLUBS } from '../soccer/clubs';
import { ClubId } from '../types';

interface ClubCrestProps {
  clubId: ClubId;
  size?: number;
  className?: string;
}

export const ClubCrest: React.FC<ClubCrestProps> = ({
  clubId,
  size = 28,
  className = '',
}) => {
  const club = CLUBS[clubId];
  const isIntl = club.tier === 'INTERNATIONAL';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      className={className}
      aria-label={club.name}
    >
      <path
        d="M18 2L31 7V17C31 25.2 25.3 31.6 18 34C10.7 31.6 5 25.2 5 17V7L18 2Z"
        fill={club.primaryHex}
        stroke="#f8fafc"
        strokeWidth="2"
      />
      {isIntl && (
        <>
          <rect x="8" y="8" width="20" height="3.2" rx="1" fill={club.flagColors[0]} />
          <rect x="8" y="11.4" width="20" height="3.2" rx="1" fill={club.flagColors[1]} />
          <rect x="8" y="14.8" width="20" height="3.2" rx="1" fill={club.flagColors[2]} />
          <circle
            cx="18"
            cy="24"
            r="5.5"
            fill="rgba(9,13,22,0.72)"
            stroke={club.secondaryHex}
            strokeWidth="1.4"
          />
          <text
            x="18"
            y="26.4"
            textAnchor="middle"
            fontSize="7"
            fontWeight="800"
            fontFamily="Antonio, sans-serif"
            fill="#ffffff"
          >
            {club.shortName}
          </text>
        </>
      )}
      {clubId === 'AZURE' && (
        <>
          <path d="M18 7L24 14L21 25H15L12 14L18 7Z" fill={club.secondaryHex} opacity="0.9" />
          <circle cx="18" cy="16" r="3" fill="#ffffff" />
        </>
      )}
      {clubId === 'CRIMSON' && (
        <>
          <path d="M11 12H25L22 25H14L11 12Z" fill={club.secondaryHex} opacity="0.22" />
          <path d="M18 8L22 18L18 27L14 18L18 8Z" fill="#facc15" />
        </>
      )}
      {clubId === 'EMERALD' && (
        <>
          <circle cx="18" cy="17" r="7" fill="none" stroke={club.secondaryHex} strokeWidth="2.5" />
          <path d="M14 17H22M18 13V21" stroke="#ffffff" strokeWidth="2.2" />
        </>
      )}
      {clubId === 'OBSIDIAN' && (
        <>
          <polygon points="18,7 26,18 18,28 10,18" fill="none" stroke={club.secondaryHex} strokeWidth="2.4" />
          <circle cx="18" cy="18" r="3.2" fill={club.secondaryHex} />
        </>
      )}
    </svg>
  );
};
