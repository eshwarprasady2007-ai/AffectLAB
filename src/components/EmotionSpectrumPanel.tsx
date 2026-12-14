import { AffectFrame, EMOTION_LIST, EMOTION_META_MAP } from '../types/emotion';

interface EmotionSpectrumPanelProps {
  affect: AffectFrame | null;
  status: 'standby' | 'loading' | 'tracking' | 'no-face' | 'analyzed' | 'error';
  fps: number;
}

export function EmotionSpectrumPanel({
  affect,
  status,
  fps,
}: EmotionSpectrumPanelProps) {
  const dominantMeta = affect ? EMOTION_META_MAP[affect.dominant] : null;

  const statusDisplay = (() => {
    switch (status) {
      case 'tracking':
        return { glyph: '●', text: 'Live Tracking', colorClass: 'text-emerald-400' };
      case 'analyzed':
        return { glyph: '●', text: 'Frame Analyzed', colorClass: 'text-cyan-400' };
      case 'no-face':
        return { glyph: '▲', text: 'No Face Detected', colorClass: 'text-amber-400' };
      case 'loading':
        return { glyph: '◌', text: 'Initializing Model', colorClass: 'text-cyan-400' };
      case 'error':
        return { glyph: '✖', text: 'Camera Unavailable', colorClass: 'text-rose-400' };
      default:
        return { glyph: '○', text: 'Standby', colorClass: 'text-slate-400' };
    }
  })();

  const sortedEmotions = [...EMOTION_LIST].sort((a, b) => {
    if (!affect) return 0;
    return affect.scores[b.key] - affect.scores[a.key];
  });

  return (
    <div className="flex flex-col border border-slate-800 bg-[#0b0f17]">
      {/* Dominant Readout Header */}
      <div className="border-b border-slate-800 p-5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-xs font-medium text-slate-400">Dominant Expression</span>
          <span className={`text-xs font-mono font-medium ${statusDisplay.colorClass}`}>
            {statusDisplay.glyph} {statusDisplay.text}
          </span>
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-4">
          <h2 className="text-3xl font-semibold tracking-tight text-slate-50">
            {dominantMeta ? dominantMeta.label : 'Awaiting Input'}
          </h2>
          <div className="flex items-baseline">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-50">
              {affect ? (affect.confidence * 100).toFixed(1) : '0.0'}
            </span>
            <span className="ml-1 font-mono text-xs text-slate-400">%</span>
          </div>
        </div>

        <p className="mt-2 text-xs text-slate-400">
          {dominantMeta
            ? dominantMeta.description
            : 'Start the webcam, upload media, or select a sample portrait to measure facial affect.'}
        </p>

        {/* Clean Unboxed Metadata */}
        <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-slate-400">
          <span>
            Valence{' '}
            <span className="text-slate-200">
              {affect ? `${affect.valence >= 0 ? '+' : ''}${affect.valence.toFixed(2)}` : '0.00'}
            </span>
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>
            Arousal{' '}
            <span className="text-slate-200">
              {affect ? affect.arousal.toFixed(2) : '0.00'}
            </span>
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>
            Faces <span className="text-slate-200">{affect ? affect.faceCount : 0}</span>
          </span>
          {fps > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                Rate <span className="text-slate-200">{fps} fps</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* 7-Class Emotion Distribution */}
      <div className="border-b border-slate-800 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-medium text-slate-300">Probability Distribution</h3>
          <span className="font-mono text-xs text-slate-500">7 Classes</span>
        </div>

        <div className="space-y-3">
          {sortedEmotions.map((emotion) => {
            const pct = affect ? affect.scores[emotion.key] * 100 : 0;
            const isDominant = affect?.dominant === emotion.key;
            return (
              <div key={emotion.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span
                    className={
                      isDominant ? 'font-semibold text-slate-100' : 'font-medium text-slate-400'
                    }
                  >
                    {emotion.label}
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      isDominant ? 'font-semibold text-slate-100' : 'text-slate-400'
                    }`}
                  >
                    {pct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden bg-slate-800/90">
                  <div
                    className="h-full transition-[width] duration-150 ease-out"
                    style={{
                      width: `${Math.max(0, Math.min(100, pct))}%`,
                      backgroundColor: emotion.color,
                      opacity: isDominant ? 1 : 0.65,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Head Pose Kinematics */}
      <div className="grid grid-cols-3 divide-x divide-slate-800">
        <div className="p-3.5">
          <div className="text-xs text-slate-400">Pitch</div>
          <div className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-100">
            {affect ? `${affect.headPose.pitch >= 0 ? '+' : ''}${affect.headPose.pitch.toFixed(1)}°` : '0.0°'}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-xs text-slate-400">Yaw</div>
          <div className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-100">
            {affect ? `${affect.headPose.yaw >= 0 ? '+' : ''}${affect.headPose.yaw.toFixed(1)}°` : '0.0°'}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-xs text-slate-400">Roll</div>
          <div className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-100">
            {affect ? `${affect.headPose.roll >= 0 ? '+' : ''}${affect.headPose.roll.toFixed(1)}°` : '0.0°'}
          </div>
        </div>
      </div>
    </div>
  );
}
