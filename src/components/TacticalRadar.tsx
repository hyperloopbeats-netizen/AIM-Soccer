import React from 'react';
import { CLUBS } from '../soccer/clubs';
import { PITCH_HALF_X, PITCH_HALF_Z } from '../soccer/constants';
import { GameFormat, RadarPlayerDot } from '../types';

interface TacticalRadarProps {
  players: RadarPlayerDot[];
  ballX: number;
  ballZ: number;
  format: GameFormat;
}

export const TacticalRadar: React.FC<TacticalRadarProps> = ({
  players,
  ballX,
  ballZ,
  format,
}) => {
  const width = 280;
  const height = 178;
  const pad = 10;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  const toSvgX = (wx: number) =>
    pad + ((wx + PITCH_HALF_X) / (PITCH_HALF_X * 2)) * innerW;
  const toSvgY = (wz: number) =>
    pad + ((wz + PITCH_HALF_Z) / (PITCH_HALF_Z * 2)) * innerH;

  return (
    <div className="rounded-lg border border-white/10 bg-[#0d2d18] p-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        aria-label="Live tactical pitch radar"
      >
        <rect
          x={pad}
          y={pad}
          width={innerW}
          height={innerH}
          fill="#164e28"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.2"
        />
        <line
          x1={width / 2}
          y1={pad}
          x2={width / 2}
          y2={height - pad}
          stroke="rgba(255,255,255,0.4)"
          strokeWidth="1"
        />
        <circle
          cx={width / 2}
          cy={height / 2}
          r={22}
          fill="none"
          stroke="rgba(255,255,255,0.4)"
          strokeWidth="1"
        />
        <rect
          x={pad}
          y={height / 2 - 36}
          width={38}
          height={72}
          fill="none"
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="1"
        />
        <rect
          x={width - pad - 38}
          y={height / 2 - 36}
          width={38}
          height={72}
          fill="none"
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="1"
        />

        {/* Extra North & South Goals highlighted on radar when in 4-Team Quad Arena */}
        {format === 'QUAD_4WAY' && (
          <>
            <rect
              x={width / 2 - 22}
              y={pad - 4}
              width={44}
              height={6}
              fill="rgba(255,255,255,0.8)"
            />
            <rect
              x={width / 2 - 22}
              y={height - pad - 2}
              width={44}
              height={6}
              fill="rgba(255,255,255,0.8)"
            />
          </>
        )}

        {players.map((p) => {
          const cx = toSvgX(p.x);
          const cy = toSvgY(p.z);
          const club = CLUBS[p.clubId];
          const fill = p.role === 'GK' ? club.gkHex : club.primaryHex;
          return (
            <g key={p.id}>
              {p.isControlled && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={6.8}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.4"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={4.2}
                fill={fill}
                stroke={p.hasBall ? '#facc15' : '#ffffff'}
                strokeWidth={p.hasBall ? '1.6' : '0.8'}
              />
            </g>
          );
        })}

        <circle
          cx={toSvgX(ballX)}
          cy={toSvgY(ballZ)}
          r={3.2}
          fill="#ffffff"
          stroke="#0f172a"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
};
