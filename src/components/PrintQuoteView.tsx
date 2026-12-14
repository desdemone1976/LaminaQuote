import { useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import {
  CUTTING_TECHS,
  getFinishById,
  getMaterialById,
} from '../data/materials';
import type {
  CostBreakdown,
  QuoteParameters,
  SheetGeometryAnalysis,
} from '../types/sheetMetal';
import { formatEur } from '../utils/quoteCalculator';

interface PrintQuoteViewProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloadPdf: () => void;
  snapshotDataUrl: string | null;
  quoteNumber: string;
  analysis: Omit<SheetGeometryAnalysis, 'meshes'>;
  params: QuoteParameters;
  breakdown: CostBreakdown;
}

export function PrintQuoteView({
  isOpen,
  onClose,
  onDownloadPdf,
  snapshotDataUrl,
  quoteNumber,
  analysis,
  params,
  breakdown,
}: PrintQuoteViewProps) {
  const [printBlockedHint, setPrintBlockedHint] = useState(false);

  const mat = getMaterialById(params.materialId);
  const finish = getFinishById(params.finishId);
  const tech =
    CUTTING_TECHS.find((t) => t.id === params.cuttingTech) || CUTTING_TECHS[0];
  const today = new Date().toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const handleNativePrint = () => {
    setPrintBlockedHint(false);
    try {
      window.print();
      // If running inside a sandboxed iframe, window.print() may silently be ignored
      if (window.self !== window.top) {
        setPrintBlockedHint(true);
      }
    } catch {
      setPrintBlockedHint(true);
    }
  };

  const offerContent = (
    <div className="p-8 sm:p-10 bg-white text-slate-900 max-w-4xl mx-auto">
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-6 gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight">LaminaQuote</h1>
          <p className="text-xs text-slate-600 mt-1">
            Preventivo Tecnico Carpenteria Lamiera · Analisi 3D STEP
          </p>
        </div>
        <div className="text-right">
          <div className="text-sm font-mono font-semibold">Offerta {quoteNumber}</div>
          <div className="text-xs text-slate-600 mt-0.5">Data: {today}</div>
          <div className="text-xs text-slate-600">Validità: 30 giorni</div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 py-6 border-b border-slate-200 text-xs">
        <div>
          <div className="font-semibold text-slate-500 uppercase tracking-wider text-[10px] mb-1.5">
            Destinatario / Commessa
          </div>
          <div className="text-sm font-semibold text-slate-900">
            {params.customerName || 'Cliente da definire'}
          </div>
          <div className="text-slate-600 mt-1">
            Codice particolare:{' '}
            <span className="font-mono font-medium">{params.partCode}</span>
          </div>
          <div className="text-slate-600 break-all">
            Modello CAD: <span className="font-mono">{analysis.fileName}</span>
          </div>
        </div>

        <div>
          <div className="font-semibold text-slate-500 uppercase tracking-wider text-[10px] mb-1.5">
            Specifiche Tecniche Lamiera
          </div>
          <div className="text-slate-800">Materiale: {mat.name}</div>
          <div className="text-slate-800">
            Spessore commerciale: {params.thicknessMm} mm
          </div>
          <div className="text-slate-800">
            Ingombro pezzo: {analysis.bboxMm.x} × {analysis.bboxMm.y} ×{' '}
            {analysis.bboxMm.z} mm
          </div>
          <div className="text-slate-800">
            Taglio: {tech.name} · Pieghe: {params.bendCount}
          </div>
          <div className="text-slate-800">
            Finitura: {finish.name}
            {params.finishId === 'powder_ral' ? ` (${params.ralCode})` : ''}
          </div>
        </div>

        {snapshotDataUrl && (
          <div className="flex sm:justify-end">
            <div className="border border-slate-200 rounded-lg overflow-hidden bg-[#EEF1F5] w-40 h-28 shrink-0">
              <img
                src={snapshotDataUrl}
                alt={`Anteprima 3D ${params.partCode}`}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        )}
      </div>

      <div className="py-6">
        <table className="w-full text-xs border border-slate-300">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300">
              <th className="text-left px-4 py-2.5 font-semibold">
                Descrizione fornitura
              </th>
              <th className="text-right px-4 py-2.5 font-semibold">Quantità</th>
              <th className="text-right px-4 py-2.5 font-semibold">Prezzo Cad.</th>
              <th className="text-right px-4 py-2.5 font-semibold">Importo Netto</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-200">
              <td className="px-4 py-3">
                <div className="font-semibold text-slate-900">
                  {params.partCode} — Particolare in lamiera {mat.code} sp.{' '}
                  {params.thicknessMm} mm
                </div>
                <div className="text-slate-600 mt-1">
                  Sviluppo stimato {analysis.flatBlankMm.length} ×{' '}
                  {analysis.flatBlankMm.width} mm · Peso unitario{' '}
                  {breakdown.partWeightKg.toFixed(3)} kg · Perimetro taglio{' '}
                  {params.cutPerimeterMm} mm · {params.holeCount} sfondamenti ·{' '}
                  {params.bendCount} pieghe CNC
                </div>
              </td>
              <td className="px-4 py-3 text-right font-mono tabular-nums">
                {params.quantity} pz
              </td>
              <td className="px-4 py-3 text-right font-mono tabular-nums">
                {formatEur(breakdown.unitPriceNetEur)}
              </td>
              <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                {formatEur(breakdown.netTotalEur)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="flex justify-end pt-2">
        <div className="w-72 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-600">Imponibile Netto</span>
            <span className="font-mono tabular-nums font-medium">
              {formatEur(breakdown.netTotalEur)}
            </span>
          </div>
          {params.includeVat && (
            <div className="flex justify-between">
              <span className="text-slate-600">IVA 22%</span>
              <span className="font-mono tabular-nums font-medium">
                {formatEur(breakdown.vatEur)}
              </span>
            </div>
          )}
          <div className="flex justify-between pt-2 border-t border-slate-900 text-sm font-bold">
            <span>{params.includeVat ? 'Totale Offerta' : 'Totale Imponibile'}</span>
            <span className="font-mono tabular-nums">
              {formatEur(
                params.includeVat ? breakdown.grossTotalEur : breakdown.netTotalEur
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-8 pt-6 border-t border-slate-200 text-xs text-slate-600 space-y-1">
        <div>
          Consegna stimata:{' '}
          <strong>{breakdown.estimatedLeadTimeDays} giorni lavorativi</strong> dalla
          conferma d&apos;ordine (
          {params.urgency === 'express' ? 'Urgenza Express' : 'Standard'}).
        </div>
        {params.notes && <div>Note tecniche: {params.notes}</div>}
      </div>
    </div>
  );

  return (
    <>
      {/* Interactive Preview & Download Modal (works reliably inside iframes too) */}
      {isOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 sm:p-6">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div>
                <h2 className="text-sm font-display font-bold text-slate-900">
                  Anteprima Offerta Tecnica · {quoteNumber}
                </h2>
                <p className="text-xs text-slate-500">
                  Esporta il documento PDF oppure avvia la stampa diretta dal browser
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onDownloadPdf}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Scarica PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleNativePrint}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Stampa</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
                  aria-label="Chiudi anteprima"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {printBlockedHint && (
              <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
                Se il dialogo di stampa non si apre nell&apos;anteprima incorporata, usa{' '}
                <strong>Scarica PDF</strong> qui sopra per salvare e stampare il file
                PDF completo.
              </div>
            )}

            <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6">
              <div className="border border-slate-200 shadow-sm">{offerContent}</div>
            </div>
          </div>
        </div>
      )}

      {/* Print-only DOM container for standalone browser print */}
      <div className="hidden print-only">{offerContent}</div>
    </>
  );
}
