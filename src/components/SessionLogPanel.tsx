import { Download, Trash2 } from 'lucide-react';
import { EMOTION_LIST, EMOTION_META_MAP, SessionSnapshot } from '../types/emotion';

interface SessionLogPanelProps {
  snapshots: SessionSnapshot[];
  onDeleteSnapshot: (id: string) => void;
  onClearAll: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
}

export function SessionLogPanel({
  snapshots,
  onDeleteSnapshot,
  onClearAll,
  onExportCsv,
  onExportJson,
}: SessionLogPanelProps) {
  return (
    <section
      id="session-log"
      className="border border-slate-800 bg-[#0b0f17] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Session Snapshots & Export
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Captured emotional states saved locally with full probability distributions
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportCsv}
            disabled={snapshots.length === 0}
            className="inline-flex items-center gap-1.5 border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onExportJson}
            disabled={snapshots.length === 0}
            className="inline-flex items-center gap-1.5 border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          {snapshots.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 border border-slate-800 px-3 py-1.5 text-xs text-slate-400 hover:border-rose-900/60 hover:text-rose-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear All</span>
            </button>
          )}
        </div>
      </div>

      {snapshots.length === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-center border border-slate-800/80 bg-[#07090e] px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-300">No snapshots recorded yet</p>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Use Capture Snapshot in the toolbar above the viewport while tracking live video, a sample portrait, or an uploaded image to log its full affect reading.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {snapshots.map((snap) => {
            const meta = EMOTION_META_MAP[snap.dominant];
            const timeStr = new Date(snap.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            });
            const topSecondary = [...EMOTION_LIST]
              .filter((e) => e.key !== snap.dominant)
              .sort((a, b) => snap.scores[b.key] - snap.scores[a.key])[0];

            return (
              <article
                key={snap.id}
                className="flex flex-col border border-slate-800 bg-[#07090e]"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-950">
                  {snap.thumbnailDataUrl ? (
                    <img
                      src={snap.thumbnailDataUrl}
                      alt={`${meta.label} expression snapshot`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-slate-600">
                      No frame preview
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 py-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-50">
                        {meta.label}
                      </span>
                      <span className="font-mono text-xs font-medium tabular-nums text-cyan-300">
                        {(snap.confidence * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                      <span className="truncate">{snap.sourceLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums shrink-0">{timeStr}</span>
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-slate-400">
                      V {snap.valence >= 0 ? '+' : ''}
                      {snap.valence.toFixed(2)} · A {snap.arousal.toFixed(2)} · 2nd:{' '}
                      {topSecondary.label} {(snap.scores[topSecondary.key] * 100).toFixed(0)}%
                    </div>
                  </div>

                  <div className="mt-3 flex justify-end border-t border-slate-800/80 pt-2.5">
                    <button
                      type="button"
                      onClick={() => onDeleteSnapshot(snap.id)}
                      className="text-xs text-slate-500 hover:text-rose-400 transition-colors"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
