import { useState } from 'react';
import { EmotionKey, EMOTION_LIST, EMOTION_META_MAP, TimelinePoint } from '../types/emotion';

interface AffectTimelineChartProps {
  history: TimelinePoint[];
  onClearHistory: () => void;
}

const TRACKED_EMOTIONS: EmotionKey[] = ['happy', 'surprised', 'angry', 'sad', 'neutral'];

export function AffectTimelineChart({
  history,
  onClearHistory,
}: AffectTimelineChartProps) {
  const [visibleChannels, setVisibleChannels] = useState<Record<EmotionKey, boolean>>({
    happy: true,
    surprised: true,
    angry: true,
    sad: true,
    neutral: true,
    fearful: false,
    disgusted: false,
  });
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 820;
  const height = 210;
  const padLeft = 40;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 26;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const toggleChannel = (key: EmotionKey) => {
    setVisibleChannels((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const getX = (index: number, total: number) => {
    if (total <= 1) return padLeft + innerW;
    return padLeft + (index / (total - 1)) * innerW;
  };

  const getY = (val: number) => padTop + (1 - Math.max(0, Math.min(1, val))) * innerH;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (history.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padLeft, Math.min(padLeft + innerW, relX));
    const idx = Math.round(((clamped - padLeft) / innerW) * (history.length - 1));
    setHoverIdx(Math.max(0, Math.min(history.length - 1, idx)));
  };

  const hoveredPoint =
    hoverIdx !== null && history[hoverIdx] ? history[hoverIdx] : null;

  return (
    <section className="border border-slate-800 bg-[#0b0f17] p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Real-Time Affect Timeline
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Rolling 60-sample intensity waveform across primary emotional channels
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {TRACKED_EMOTIONS.map((key) => {
            const meta = EMOTION_META_MAP[key];
            const active = visibleChannels[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleChannel(key)}
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-slate-700 bg-slate-800/80 text-slate-100'
                    : 'border-slate-800 bg-transparent text-slate-500 hover:text-slate-300'
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0"
                  style={{
                    backgroundColor: meta.color,
                    opacity: active ? 1 : 0.35,
                  }}
                />
                <span>{meta.label}</span>
              </button>
            );
          })}
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="border border-slate-800 px-2.5 py-1 text-xs text-slate-400 hover:border-slate-700 hover:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="relative mt-4">
        {history.length < 2 ? (
          <div className="flex h-[210px] items-center justify-center border border-slate-800/80 bg-[#07090e] px-4 text-center">
            <p className="text-xs text-slate-400">
              Start the webcam or upload a video to stream continuous affect waveforms over time.
            </p>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-[210px] w-full cursor-crosshair select-none bg-[#07090e] border border-slate-800/80"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoverIdx(null)}
            role="img"
            aria-label="Real-time emotion intensity waveform chart"
          >
            {/* Horizontal percentage grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={padLeft + innerW}
                    y2={y}
                    stroke="#1e293b"
                    strokeWidth={0.75}
                    strokeDasharray={tick === 0 || tick === 1 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-500 font-mono text-[9px] tabular-nums"
                  >
                    {Math.round(tick * 100)}%
                  </text>
                </g>
              );
            })}

            {/* Emotion channel polylines */}
            {EMOTION_LIST.filter((e) => visibleChannels[e.key]).map((emotion) => {
              const pts = history
                .map(
                  (pt, idx) =>
                    `${getX(idx, history.length).toFixed(1)},${getY(
                      pt.scores[emotion.key],
                    ).toFixed(1)}`,
                )
                .join(' ');
              return (
                <polyline
                  key={emotion.key}
                  fill="none"
                  stroke={emotion.color}
                  strokeWidth={1.75}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={pts}
                />
              );
            })}

            {/* Time axis ticks */}
            {history.length >= 2 && (
              <>
                <text
                  x={padLeft}
                  y={height - 8}
                  className="fill-slate-500 font-mono text-[9px]"
                >
                  {history[0].timeLabel}
                </text>
                <text
                  x={padLeft + innerW}
                  y={height - 8}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[9px]"
                >
                  {history[history.length - 1].timeLabel}
                </text>
              </>
            )}

            {/* Interactive Crosshair */}
            {hoverIdx !== null && hoveredPoint && (
              <g>
                <line
                  x1={getX(hoverIdx, history.length)}
                  y1={padTop}
                  x2={getX(hoverIdx, history.length)}
                  y2={padTop + innerH}
                  stroke="#94a3b8"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                {EMOTION_LIST.filter((e) => visibleChannels[e.key]).map((emotion) => (
                  <circle
                    key={emotion.key}
                    cx={getX(hoverIdx, history.length)}
                    cy={getY(hoveredPoint.scores[emotion.key])}
                    r={3}
                    fill={emotion.color}
                    stroke="#07090e"
                    strokeWidth={1}
                  />
                ))}
              </g>
            )}
          </svg>
        )}

        {/* Crosshair Readout Strip */}
        {hoveredPoint && (
          <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums text-slate-300">
            <span className="text-slate-400">{hoveredPoint.timeLabel}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-semibold text-slate-100">
              {EMOTION_META_MAP[hoveredPoint.dominant].label}
            </span>
            {TRACKED_EMOTIONS.filter((k) => visibleChannels[k]).map((key) => (
              <span key={key} className="text-slate-400">
                {EMOTION_META_MAP[key].label}{' '}
                <span className="text-slate-200">
                  {(hoveredPoint.scores[key] * 100).toFixed(0)}%
                </span>
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
