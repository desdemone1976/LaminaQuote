import { Download } from 'lucide-react';
import type { SheetGeometryAnalysis } from '../types/sheetMetal';

interface GeometryInspectorProps {
  analysis: SheetGeometryAnalysis;
  unitScale: 'mm' | 'inch';
  onChangeUnitScale: (unit: 'mm' | 'inch') => void;
  partWeightKg: number;
  canDownloadSample: boolean;
  onDownloadSample: () => void;
}

export function GeometryInspector({
  analysis,
  unitScale,
  onChangeUnitScale,
  partWeightKg,
  canDownloadSample,
  onDownloadSample,
}: GeometryInspectorProps) {
  const confidenceText =
    analysis.thicknessConfidence === 'alta'
      ? 'Rilevamento B-Rep ad alta confidenza'
      : analysis.thicknessConfidence === 'media'
        ? 'Rilevamento B-Rep medio'
        : 'Stima da rapporto volume/superficie';

  return (
    <section className="py-5 border-b border-slate-200">
      <div className="flex items-center justify-between gap-4 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Analisi Geometrica STEP</h3>
          <p className="text-xs text-slate-500 mt-0.5">{confidenceText}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canDownloadSample && (
            <button
              type="button"
              onClick={onDownloadSample}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              title="Scarica il file STEP per testarlo in altri CAD"
            >
              <Download className="w-3.5 h-3.5" />
              <span>STEP</span>
            </button>
          )}
          <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200">
            <button
              type="button"
              onClick={() => onChangeUnitScale('mm')}
              className={`px-2 py-0.5 text-xs font-mono rounded transition-colors cursor-pointer ${
                unitScale === 'mm'
                  ? 'bg-white text-slate-900 font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              mm
            </button>
            <button
              type="button"
              onClick={() => onChangeUnitScale('inch')}
              className={`px-2 py-0.5 text-xs font-mono rounded transition-colors cursor-pointer ${
                unitScale === 'inch'
                  ? 'bg-white text-slate-900 font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              in
            </button>
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
        <div className="flex items-baseline justify-between py-1 border-b border-slate-100">
          <dt className="text-slate-500">Ingombro X×Y×Z</dt>
          <dd className="font-mono tabular-nums font-medium text-slate-900">
            {analysis.bboxMm.x} × {analysis.bboxMm.y} × {analysis.bboxMm.z} mm
          </dd>
        </div>

        <div className="flex items-baseline justify-between py-1 border-b border-slate-100">
          <dt className="text-slate-500">Spessore rilevato</dt>
          <dd className="font-mono tabular-nums font-semibold text-[#1D4ED8]">
            {analysis.detectedThicknessMm} mm
          </dd>
        </div>

        <div className="flex items-baseline justify-between py-1 border-b border-slate-100">
          <dt className="text-slate-500">Sviluppo stimato</dt>
          <dd className="font-mono tabular-nums font-medium text-slate-900">
            {analysis.flatBlankMm.length} × {analysis.flatBlankMm.width} mm
          </dd>
        </div>

        <div className="flex items-baseline justify-between py-1 border-b border-slate-100">
          <dt className="text-slate-500">Peso netto pezzo</dt>
          <dd className="font-mono tabular-nums font-medium text-slate-900">
            {partWeightKg.toFixed(3)} kg
          </dd>
        </div>

        <div className="flex items-baseline justify-between py-1 border-b border-slate-100">
          <dt className="text-slate-500">Perimetro taglio</dt>
          <dd className="font-mono tabular-nums font-medium text-slate-900">
            {analysis.estimatedCutPerimeterMm} mm
          </dd>
        </div>

        <div className="flex items-baseline justify-between py-1 border-b border-slate-100">
          <dt className="text-slate-500">Fori / Cava interne</dt>
          <dd className="font-mono tabular-nums font-medium text-slate-900">
            {analysis.estimatedHoleCount}
          </dd>
        </div>

        <div className="flex items-baseline justify-between py-1">
          <dt className="text-slate-500">Pieghe rilevate</dt>
          <dd className="font-mono tabular-nums font-medium text-slate-900">
            {analysis.detectedBendCount}{' '}
            {analysis.detectedBendLengthMm > 0 ? `(${analysis.detectedBendLengthMm} mm)` : ''}
          </dd>
        </div>

        <div className="flex items-baseline justify-between py-1">
          <dt className="text-slate-500">Superficie / Volume</dt>
          <dd className="font-mono tabular-nums font-medium text-slate-900">
            {analysis.surfaceAreaCm2} cm² · {analysis.volumeCm3} cm³
          </dd>
        </div>
      </dl>
    </section>
  );
}
