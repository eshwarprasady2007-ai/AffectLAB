import { TimelinePoint } from '../types/emotion';

interface CircumplexRadarProps {
  valence: number;
  arousal: number;
  hasFace: boolean;
  history: TimelinePoint[];
}

export function CircumplexRadar({
  valence,
  arousal,
  hasFace,
  history,
}: CircumplexRadarProps) {
  const size = 240;
  const pad = 26;
  const plotSize = size - pad * 2;

  // Map valence [-1, 1] -> [pad, pad + plotSize]
  // Map arousal [0, 1] -> [pad + plotSize, pad]
  const mapX = (v: number) => pad + ((v + 1) * 0.5) * plotSize;
  const mapY = (a: number) => pad + (1 - a) * plotSize;

  const cx = mapX(valence);
  const cy = mapY(arousal);
  const center = pad + plotSize * 0.5;
  const trail = history.slice(-20);

  return (
    <section
      id="circumplex"
      className="flex flex-col border border-slate-800 bg-[#0b0f17] p-5"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Valence–Arousal Circumplex
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            2D affective state projection across hedonic tone and activation
          </p>
        </div>
        <div className="font-mono text-xs tabular-nums text-slate-300">
          V {hasFace ? `${valence >= 0 ? '+' : ''}${valence.toFixed(2)}` : '0.00'} / A{' '}
          {hasFace ? arousal.toFixed(2) : '0.00'}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-center">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="h-[220px] w-[220px] select-none"
          role="img"
          aria-label="Valence and Arousal Circumplex Coordinate Plot"
        >
          {/* Outer frame & concentric circles */}
          <rect
            x={pad}
            y={pad}
            width={plotSize}
            height={plotSize}
            fill="#07090e"
            stroke="#1e293b"
            strokeWidth={1}
          />
          <circle
            cx={center}
            cy={center}
            r={plotSize * 0.45}
            fill="none"
            stroke="#1e293b"
            strokeWidth={0.75}
            strokeDasharray="3 3"
          />
          <circle
            cx={center}
            cy={center}
            r={plotSize * 0.225}
            fill="none"
            stroke="#1e293b"
            strokeWidth={0.75}
          />

          {/* Axes */}
          <line
            x1={pad}
            y1={center}
            x2={pad + plotSize}
            y2={center}
            stroke="#334155"
            strokeWidth={1}
          />
          <line
            x1={center}
            y1={pad}
            x2={center}
            y2={pad + plotSize}
            stroke="#334155"
            strokeWidth={1}
          />

          {/* Axis Labels */}
          <text
            x={center}
            y={15}
            textAnchor="middle"
            className="fill-slate-400 font-mono text-[9px]"
          >
            HIGH AROUSAL
          </text>
          <text
            x={center}
            y={size - 9}
            textAnchor="middle"
            className="fill-slate-400 font-mono text-[9px]"
          >
            LOW AROUSAL
          </text>
          <text
            x={pad + 4}
            y={center - 5}
            textAnchor="start"
            className="fill-slate-500 font-mono text-[8px]"
          >
            -VALENCE
          </text>
          <text
            x={pad + plotSize - 4}
            y={center - 5}
            textAnchor="end"
            className="fill-slate-500 font-mono text-[8px]"
          >
            +VALENCE
          </text>

          {/* Quadrant Hints */}
          <text
            x={pad + 8}
            y={pad + 14}
            className="fill-slate-600 text-[9px]"
          >
            Tense / Alert
          </text>
          <text
            x={pad + plotSize - 8}
            y={pad + 14}
            textAnchor="end"
            className="fill-slate-600 text-[9px]"
          >
            Elated / Excited
          </text>
          <text
            x={pad + 8}
            y={pad + plotSize - 8}
            className="fill-slate-600 text-[9px]"
          >
            Sad / Fatigued
          </text>
          <text
            x={pad + plotSize - 8}
            y={pad + plotSize - 8}
            textAnchor="end"
            className="fill-slate-600 text-[9px]"
          >
            Calm / Content
          </text>

          {/* Recent trajectory trail */}
          {trail.length > 1 && (
            <polyline
              fill="none"
              stroke="#06b6d4"
              strokeWidth={1.25}
              strokeOpacity={0.35}
              points={trail.map((pt) => `${mapX(pt.valence)},${mapY(pt.arousal)}`).join(' ')}
            />
          )}
          {trail.map((pt, idx) => (
            <circle
              key={pt.t}
              cx={mapX(pt.valence)}
              cy={mapY(pt.arousal)}
              r={2}
              fill="#06b6d4"
              fillOpacity={0.1 + (idx / trail.length) * 0.4}
            />
          ))}

          {/* Active Position Marker */}
          {hasFace && (
            <g>
              <line
                x1={cx}
                y1={pad}
                x2={cx}
                y2={pad + plotSize}
                stroke="#06b6d4"
                strokeOpacity={0.25}
                strokeWidth={0.75}
                strokeDasharray="2 2"
              />
              <line
                x1={pad}
                y1={cy}
                x2={pad + plotSize}
                y2={cy}
                stroke="#06b6d4"
                strokeOpacity={0.25}
                strokeWidth={0.75}
                strokeDasharray="2 2"
              />
              <circle
                cx={cx}
                cy={cy}
                r={7}
                fill="#06b6d4"
                fillOpacity={0.2}
              />
              <circle
                cx={cx}
                cy={cy}
                r={3.5}
                fill="#22d3ee"
                stroke="#07090e"
                strokeWidth={1.25}
              />
            </g>
          )}
        </svg>
      </div>
    </section>
  );
}
