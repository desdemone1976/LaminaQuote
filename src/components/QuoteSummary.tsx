import { BookmarkCheck, FileSpreadsheet, Printer } from 'lucide-react';
import type {
  CostBreakdown,
  QuantityTierRow,
  QuoteParameters,
} from '../types/sheetMetal';
import { formatEur } from '../utils/quoteCalculator';

interface QuoteSummaryProps {
  params: QuoteParameters;
  breakdown: CostBreakdown;
  tiers: QuantityTierRow[];
  onSelectQuantity: (qty: number) => void;
  onSaveQuote: () => void;
  onPrintQuote: () => void;
  onExportCsv: () => void;
  justSaved: boolean;
}

export function QuoteSummary({
  params,
  breakdown,
  tiers,
  onSelectQuantity,
  onSaveQuote,
  onPrintQuote,
  onExportCsv,
  justSaved,
}: QuoteSummaryProps) {
  const rows: Array<{ label: string; value: number; detail?: string }> = [
    {
      label: 'Materia prima (incl. sfrido)',
      value: breakdown.materialCostTotal,
      detail: `${breakdown.grossWeightWithScrapKg.toFixed(2)} kg/pz`,
    },
    {
      label: 'Attrezzaggio taglio laser',
      value: breakdown.laserSetupCostTotal,
    },
    {
      label: 'Taglio e sfondamento',
      value: breakdown.laserCuttingCostTotal,
      detail: `${params.cutPerimeterMm} mm · ${params.holeCount} fori`,
    },
  ];

  if (params.bendCount > 0) {
    rows.push(
      {
        label: 'Attrezzaggio pressopiega',
        value: breakdown.bendingSetupCostTotal,
      },
      {
        label: 'Esecuzione pieghe CNC',
        value: breakdown.bendingExecCostTotal,
        detail: `${params.bendCount} pieghe`,
      }
    );
  }

  if (breakdown.secondaryOpsCostTotal > 0) {
    rows.push({
      label: 'Lavorazioni meccaniche',
      value: breakdown.secondaryOpsCostTotal,
    });
  }

  if (breakdown.finishCostTotal > 0) {
    rows.push({
      label: 'Trattamento superficiale',
      value: breakdown.finishCostTotal,
    });
  }

  if (breakdown.marginEur > 0) {
    rows.push({
      label: `Margine commerciale (${params.marginPercentage}%)`,
      value: breakdown.marginEur,
    });
  }

  if (breakdown.urgencySurchargeEur > 0) {
    rows.push({
      label: 'Supplemento consegna Express',
      value: breakdown.urgencySurchargeEur,
    });
  }

  return (
    <section className="pt-5 space-y-5">
      {/* Totals Header */}
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Prezzo Unitario (Lotto {params.quantity} pz)
          </div>
          <div className="text-2xl font-display font-bold text-slate-900 font-mono tabular-nums mt-0.5">
            {formatEur(breakdown.unitPriceNetEur)}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Consegna stimata: {breakdown.estimatedLeadTimeDays} giorni lavorativi
          </div>
        </div>

        <div className="text-right">
          <div className="text-xs font-medium text-slate-500">
            {params.includeVat ? 'Totale (IVA 22% incl.)' : 'Totale Imponibile'}
          </div>
          <div className="text-xl font-display font-bold text-[#1D4ED8] font-mono tabular-nums mt-0.5">
            {formatEur(params.includeVat ? breakdown.grossTotalEur : breakdown.netTotalEur)}
          </div>
          {params.includeVat && (
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              Imponibile {formatEur(breakdown.netTotalEur)}
            </div>
          )}
        </div>
      </div>

      {/* Cost Breakdown Table */}
      <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="text-left font-medium px-3 py-2">Voce di costo</th>
              <th className="text-right font-medium px-3 py-2">Totale lotto</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="px-3 py-2 text-slate-700">
                  <span>{r.label}</span>
                  {r.detail && (
                    <span className="ml-1.5 text-[11px] text-slate-400 font-mono">
                      ({r.detail})
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-slate-900">
                  {formatEur(r.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Quantity Tier Matrix */}
      <div>
        <div className="text-xs font-semibold text-slate-700 mb-2">
          Scaglioni Quantità (clicca per applicare)
        </div>
        <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="text-left font-medium px-3 py-1.5">Q.tà</th>
                <th className="text-right font-medium px-3 py-1.5">Cad. Netto</th>
                <th className="text-right font-medium px-3 py-1.5">Totale Netto</th>
                <th className="text-right font-medium px-3 py-1.5">Risparmio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tiers.map((tier) => {
                const isSelected = tier.quantity === params.quantity;
                return (
                  <tr
                    key={tier.quantity}
                    onClick={() => onSelectQuantity(tier.quantity)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#1D4ED8]/8 font-semibold' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-3 py-1.5 font-mono tabular-nums text-slate-900">
                      {tier.quantity} pz
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-900">
                      {formatEur(tier.unitPriceNetEur)}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700">
                      {formatEur(tier.totalNetEur)}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-emerald-700">
                      {tier.discountVsSinglePct > 0 ? `-${tier.discountVsSinglePct}%` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Primary Actions */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={onSaveQuote}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BookmarkCheck className="w-4 h-4" />
          <span>{justSaved ? 'Salvato in Archivio' : 'Salva Preventivo'}</span>
        </button>

        <button
          type="button"
          onClick={onPrintQuote}
          className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Stampa / PDF</span>
        </button>

        <button
          type="button"
          onClick={onExportCsv}
          className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>CSV</span>
        </button>
      </div>
    </section>
  );
}
