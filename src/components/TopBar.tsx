import { Camera, CameraOff } from 'lucide-react';

interface TopBarProps {
  isCameraActive: boolean;
  isModelLoading: boolean;
  onToggleCamera: () => void;
}

export function TopBar({
  isCameraActive,
  isModelLoading,
  onToggleCamera,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#07090e]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Brand Wordmark (single text element) */}
        <a
          href="#monitor"
          className="text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
        >
          AffectLab
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400"
        >
          <a
            href="#monitor"
            className="py-1 hover:text-slate-100 hover:underline underline-offset-4 decoration-cyan-500/70 transition-colors whitespace-nowrap shrink-0"
          >
            Live Monitor
          </a>
          <a
            href="#circumplex"
            className="py-1 hover:text-slate-100 hover:underline underline-offset-4 decoration-cyan-500/70 transition-colors whitespace-nowrap shrink-0"
          >
            Affect Circumplex
          </a>
          <a
            href="#action-units"
            className="py-1 hover:text-slate-100 hover:underline underline-offset-4 decoration-cyan-500/70 transition-colors whitespace-nowrap shrink-0"
          >
            Action Units
          </a>
          <a
            href="#session-log"
            className="py-1 hover:text-slate-100 hover:underline underline-offset-4 decoration-cyan-500/70 transition-colors whitespace-nowrap shrink-0"
          >
            Session Log
          </a>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleCamera}
            disabled={isModelLoading}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:opacity-50 ${
              isCameraActive
                ? 'border border-slate-700 bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
            }`}
          >
            {isCameraActive ? (
              <>
                <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Stop Camera</span>
              </>
            ) : (
              <>
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isModelLoading ? 'Loading Model...' : 'Start Camera'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
