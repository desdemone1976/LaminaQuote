import { RotateCcw } from 'lucide-react';
import { DEFAULT_RATE_CARD, SHEET_MATERIALS } from '../data/materials';
import type { ShopRateCard } from '../types/sheetMetal';

interface RateCardViewProps {
  rateCard: ShopRateCard;
  onChange: (next: ShopRateCard) => void;
}

const FIELDS: Array<{ key: keyof ShopRateCard; label: string; unit: string; step?: string }> = [
  { key: 'laserSetupEur', label: 'Avviamento / Setup Taglio Laser', unit: '€/lotto', step: '1' },
  { key: 'laserHourlyRateEur', label: 'Costo Orario Impianto Laser Fibra', unit: '€/ora', step: '1' },
  { key: 'laserPierceEur', label: 'Costo Base Sfondamento (Piercing)', unit: '€/foro', step: '0.01' },
  { key: 'bendSetupPerStationEur', label: 'Attrezzaggio Stazione Pressopiega', unit: '€/staz.', step: '1' },
  { key: 'bendExecutionEur', label: 'Costo Base Esecuzione Piega', unit: '€/piega', step: '0.05' },
  { key: 'tappingPerHoleEur', label: 'Filettatura Meccanica', unit: '€/foro', step: '0.05' },
  { key: 'countersinkPerHoleEur', label: 'Svasatura Fori', unit: '€/foro', step: '0.05' },
  { key: 'weldingPerCmEur', label: 'Saldatura TIG / MIG', unit: '€/cm', step: '0.05' },
  { key: 'deburringBasePerPartEur', label: 'Sbavatura Base Meccanica', unit: '€/pz', step: '0.05' },
  { key: 'scrapPercentage', label: 'Sfrido Medio di Nesting', unit: '%', step: '1' },
  { key: 'defaultMarginPercentage', label: 'Margine Commerciale Predefinito', unit: '%', step: '1' },
];

export function RateCardView({ rateCard, onChange }: RateCardViewProps) {
  return (
    <div className="max-w-5xl mx-auto px-6 py-8 w-full space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Listino Officina e Parametri Macchina
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Personalizza le tariffe orarie di taglio, piegatura e lavorazioni. Le modifiche si
            applicano in tempo reale a tutti i preventivi.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onChange(DEFAULT_RATE_CARD)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Ripristina predefiniti</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {FIELDS.map((field) => (
          <div
            key={field.key}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between"
          >
            <label className="text-xs font-medium text-slate-700 mb-2">
              {field.label}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                step={field.step || '0.1'}
                value={rateCard[field.key]}
                onChange={(e) =>
                  onChange({
                    ...rateCard,
                    [field.key]: Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono tabular-nums font-medium focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
              <span className="text-xs text-slate-500 font-mono whitespace-nowrap shrink-0">
                {field.unit}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="pt-4">
        <h2 className="text-base font-display font-semibold text-slate-900 mb-3">
          Riferimento Leghe e Prezzi Materia Prima
        </h2>
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="text-left font-medium px-4 py-2.5">Materiale</th>
                <th className="text-left font-medium px-4 py-2.5">Sigla</th>
                <th className="text-right font-medium px-4 py-2.5">Densità (kg/dm³)</th>
                <th className="text-right font-medium px-4 py-2.5">Prezzo Base</th>
                <th className="text-right font-medium px-4 py-2.5">Fattore Taglio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {SHEET_MATERIALS.map((mat) => (
                <tr key={mat.id}>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{mat.name}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">{mat.code}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {mat.densityKgDm3.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-900">
                    {mat.pricePerKg.toFixed(2)} €/kg
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {mat.cuttingFactor.toFixed(2)}×
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
