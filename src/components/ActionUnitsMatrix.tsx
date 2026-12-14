import { ActionUnitScore } from '../types/emotion';

interface ActionUnitsMatrixProps {
  actionUnits: ActionUnitScore[];
}

const DEFAULT_AUS: ActionUnitScore[] = [
  { code: 'AU1+2', name: 'Brow Raiser', value: 0, region: 'Upper Face' },
  { code: 'AU4', name: 'Brow Lowerer', value: 0, region: 'Upper Face' },
  { code: 'AU5', name: 'Upper Lid Raiser', value: 0, region: 'Upper Face' },
  { code: 'AU6', name: 'Cheek Raiser', value: 0, region: 'Upper Face' },
  { code: 'AU9', name: 'Nose Wrinkler', value: 0, region: 'Lower Face' },
  { code: 'AU12', name: 'Lip Corner Puller', value: 0, region: 'Lower Face' },
  { code: 'AU15', name: 'Lip Corner Depressor', value: 0, region: 'Lower Face' },
  { code: 'AU26', name: 'Jaw Drop', value: 0, region: 'Lower Face' },
  { code: 'AU45', name: 'Eye Closure', value: 0, region: 'Upper Face' },
];

export function ActionUnitsMatrix({ actionUnits }: ActionUnitsMatrixProps) {
  const units = actionUnits.length > 0 ? actionUnits : DEFAULT_AUS;

  return (
    <section
      id="action-units"
      className="border border-slate-800 bg-[#0b0f17] p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            FACS Action Unit Telemetry
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Facial Action Coding System muscle activation intensities derived from 52 blendshapes
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500">9 Active Channels</span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-px bg-slate-800 sm:grid-cols-2 lg:grid-cols-3 border border-slate-800">
        {units.map((au) => {
          const pct = Math.round(au.value * 100);
          const isElevated = pct >= 35;
          return (
            <div key={au.code} className="bg-[#07090e] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-cyan-400">
                    {au.code}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-slate-300 truncate">{au.name}</span>
                </div>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isElevated ? 'font-semibold text-slate-100' : 'text-slate-400'
                  }`}
                >
                  {pct.toString().padStart(2, '0')}%
                </span>
              </div>

              <div className="mt-2.5 h-1.5 w-full bg-slate-800/90">
                <div
                  className="h-full transition-[width] duration-150 ease-out"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: isElevated ? '#06b6d4' : '#475569',
                  }}
                />
              </div>

              <div className="mt-2 text-[11px] text-slate-500">{au.region}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
