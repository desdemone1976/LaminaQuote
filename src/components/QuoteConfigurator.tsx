import { RotateCcw } from 'lucide-react';
import {
  CUTTING_TECHS,
  SHEET_MATERIALS,
  SURFACE_FINISHES,
  getMaterialById,
} from '../data/materials';
import type {
  CuttingTechId,
  FinishId,
  MaterialId,
  QuoteParameters,
  SheetGeometryAnalysis,
} from '../types/sheetMetal';

interface QuoteConfiguratorProps {
  analysis: SheetGeometryAnalysis;
  params: QuoteParameters;
  onChange: (updater: (prev: QuoteParameters) => QuoteParameters) => void;
  onResetGeometricOverrides: () => void;
}

const RAL_OPTIONS = [
  'RAL 7016 (Antracite)',
  'RAL 9005 (Nero)',
  'RAL 9010 (Bianco)',
  'RAL 3020 (Rosso)',
  'RAL 5015 (Blu)',
  'RAL 6005 (Verde)',
];

export function QuoteConfigurator({
  analysis,
  params,
  onChange,
  onResetGeometricOverrides,
}: QuoteConfiguratorProps) {
  const selectedMaterial = getMaterialById(params.materialId);
  const compatibleFinishes = SURFACE_FINISHES.filter((f) =>
    f.compatibleCategories.includes(selectedMaterial.category)
  );

  const handleMaterialChange = (materialId: MaterialId) => {
    const nextMat = getMaterialById(materialId);
    const nextFinishValid = SURFACE_FINISHES.some(
      (f) => f.id === params.finishId && f.compatibleCategories.includes(nextMat.category)
    );
    // Pick closest available commercial thickness for the material
    const closestThickness = nextMat.availableThicknesses.reduce((best, curr) =>
      Math.abs(curr - params.thicknessMm) < Math.abs(best - params.thicknessMm) ? curr : best
    );

    onChange((prev) => ({
      ...prev,
      materialId,
      thicknessMm: closestThickness,
      finishId: nextFinishValid ? prev.finishId : 'none',
    }));
  };

  return (
    <section className="py-5 border-b border-slate-200 space-y-5">
      {/* Identificativi Offerta */}
      <div>
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Configurazione Materiale e Lavorazioni
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Codice Particolare
            </label>
            <input
              type="text"
              value={params.partCode}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, partCode: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8] font-mono"
              placeholder="es. PRT-2026-01"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Cliente / Commessa
            </label>
            <input
              type="text"
              value={params.customerName}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, customerName: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              placeholder="es. Officina Meccanica Rossi Srl"
            />
          </div>
        </div>
      </div>

      {/* Materiale e Spessore */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Lega / Materiale Lamiera
          </label>
          <select
            value={params.materialId}
            onChange={(e) => handleMaterialChange(e.target.value as MaterialId)}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
          >
            {SHEET_MATERIALS.map((mat) => (
              <option key={mat.id} value={mat.id}>
                {mat.name} ({mat.pricePerKg.toFixed(2)} €/kg)
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Spessore (mm)
          </label>
          <select
            value={params.thicknessMm}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                thicknessMm: Number(e.target.value),
              }))
            }
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8] font-mono tabular-nums"
          >
            {Array.from(
              new Set([
                ...selectedMaterial.availableThicknesses,
                analysis.detectedThicknessMm,
                params.thicknessMm,
              ])
            )
              .sort((a, b) => a - b)
              .map((t) => (
                <option key={t} value={t}>
                  {t} mm{t === analysis.detectedThicknessMm ? ' (CAD)' : ''}
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* Quantità e Tecnologia Taglio */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Quantità Lotto (pz)
          </label>
          <input
            type="number"
            min={1}
            max={100000}
            value={params.quantity}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                quantity: Math.max(1, parseInt(e.target.value || '1', 10)),
              }))
            }
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8] font-mono tabular-nums font-semibold"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Tecnologia di Taglio
          </label>
          <select
            value={params.cuttingTech}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                cuttingTech: e.target.value as CuttingTechId,
              }))
            }
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
          >
            {CUTTING_TECHS.map((tech) => (
              <option key={tech.id} value={tech.id}>
                {tech.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Parametri Geometrici di Lavorazione (Taglio & Piegatura) */}
      <div className="pt-2 border-t border-slate-100">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-semibold text-slate-700">
            Parametri Taglio & Piegatura CNC
          </span>
          <button
            type="button"
            onClick={onResetGeometricOverrides}
            className="flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Ripristina valori STEP</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Taglio (mm)
            </label>
            <input
              type="number"
              min={10}
              value={params.cutPerimeterMm}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  cutPerimeterMm: Math.max(0, Number(e.target.value)),
                }))
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Sfondamenti / Fori
            </label>
            <input
              type="number"
              min={0}
              value={params.holeCount}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  holeCount: Math.max(0, parseInt(e.target.value || '0', 10)),
                }))
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              N. Pieghe
            </label>
            <input
              type="number"
              min={0}
              value={params.bendCount}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  bendCount: Math.max(0, parseInt(e.target.value || '0', 10)),
                }))
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Lungh. Pieghe (mm)
            </label>
            <input
              type="number"
              min={0}
              value={params.bendLengthMm}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  bendLengthMm: Math.max(0, Number(e.target.value)),
                }))
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Lavorazioni Secondarie */}
      <div className="pt-2 border-t border-slate-100">
        <span className="block text-xs font-semibold text-slate-700 mb-2.5">
          Lavorazioni Aggiuntive
        </span>
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Fori filettati
            </label>
            <input
              type="number"
              min={0}
              value={params.tappedHolesCount}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  tappedHolesCount: Math.max(0, parseInt(e.target.value || '0', 10)),
                }))
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Svasature
            </label>
            <input
              type="number"
              min={0}
              value={params.countersinkHolesCount}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  countersinkHolesCount: Math.max(0, parseInt(e.target.value || '0', 10)),
                }))
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Saldatura (cm)
            </label>
            <input
              type="number"
              min={0}
              value={params.weldingLengthCm}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  weldingLengthCm: Math.max(0, Number(e.target.value)),
                }))
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono tabular-nums"
            />
          </div>
        </div>

        <label className="mt-3 flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={params.deburring}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, deburring: e.target.checked }))
            }
            className="w-4 h-4 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
          />
          <span>Sbavatura meccanica e arrotondamento bordi</span>
        </label>
      </div>

      {/* Trattamenti Superficiali & Condizioni Commerciali */}
      <div className="pt-2 border-t border-slate-100 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Trattamento Superficiale
            </label>
            <select
              value={params.finishId}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  finishId: e.target.value as FinishId,
                }))
              }
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
            >
              {compatibleFinishes.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          {params.finishId === 'powder_ral' ? (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Tinta RAL
              </label>
              <select
                value={params.ralCode}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, ralCode: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              >
                {RAL_OPTIONS.map((ral) => (
                  <option key={ral} value={ral}>
                    {ral}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Urgenza Consegna
              </label>
              <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() =>
                    onChange((prev) => ({ ...prev, urgency: 'standard' }))
                  }
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    params.urgency === 'standard'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange((prev) => ({ ...prev, urgency: 'express' }))
                  }
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    params.urgency === 'express'
                      ? 'bg-white text-[#D97706] shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Express (+18%)
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 items-center">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Margine Commerciale (%)
            </label>
            <input
              type="number"
              min={0}
              max={200}
              value={params.marginPercentage}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  marginPercentage: Math.max(0, Number(e.target.value)),
                }))
              }
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 mt-4 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={params.includeVat}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, includeVat: e.target.checked }))
              }
              className="w-4 h-4 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
            />
            <span>Includi IVA 22% nel totale</span>
          </label>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Note tecniche per l&apos;offerta
          </label>
          <textarea
            rows={2}
            value={params.notes}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, notes: e.target.value }))
            }
            placeholder="Tolleranze ISO 2768-mK, imballo su pallet, certificato 3.1…"
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8] resize-none"
          />
        </div>
      </div>
    </section>
  );
}
