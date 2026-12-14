import { useState } from 'react';
import { FileDown, FileSpreadsheet, Search, Trash2 } from 'lucide-react';
import { getMaterialById } from '../data/materials';
import type { SavedQuoteRecord } from '../types/sheetMetal';
import { formatEur } from '../utils/quoteCalculator';

interface QuoteArchiveViewProps {
  quotes: SavedQuoteRecord[];
  onDeleteQuote: (id: string) => void;
  onExportQuoteCsv: (quote: SavedQuoteRecord) => void;
  onExportQuotePdf: (quote: SavedQuoteRecord) => void;
  onGoToWorkbench: () => void;
}

export function QuoteArchiveView({
  quotes,
  onDeleteQuote,
  onExportQuoteCsv,
  onExportQuotePdf,
  onGoToWorkbench,
}: QuoteArchiveViewProps) {
  const [search, setSearch] = useState('');

  const filtered = quotes.filter((q) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return (
      q.quoteNumber.toLowerCase().includes(term) ||
      q.params.partCode.toLowerCase().includes(term) ||
      q.params.customerName.toLowerCase().includes(term) ||
      q.fileName.toLowerCase().includes(term)
    );
  });

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900">
            Archivio Preventivi
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Storico dei preventivi salvati localmente con dettagli di materiale, lavorazioni e prezzi.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca codice, cliente o file…"
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      {quotes.length === 0 ? (
        <div className="mt-10 bg-white border border-slate-200 rounded-xl p-10 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            Nessun preventivo salvato
          </h2>
          <p className="text-xs text-slate-500 mt-1.5 max-w-md mx-auto">
            Carica un modello 3D STEP nel preventivatore, imposta materiale e lavorazioni, quindi
            premi &ldquo;Salva Preventivo&rdquo; per conservarlo qui.
          </p>
          <button
            type="button"
            onClick={onGoToWorkbench}
            className="mt-5 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium transition-colors cursor-pointer"
          >
            Torna al Preventivatore 3D
          </button>
        </div>
      ) : (
        <div className="mt-6 bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="text-left font-medium px-4 py-3">Offerta</th>
                <th className="text-left font-medium px-4 py-3">Particolare / File STEP</th>
                <th className="text-left font-medium px-4 py-3">Cliente</th>
                <th className="text-left font-medium px-4 py-3">Materiale</th>
                <th className="text-right font-medium px-4 py-3">Q.tà</th>
                <th className="text-right font-medium px-4 py-3">Cad. Netto</th>
                <th className="text-right font-medium px-4 py-3">Totale Netto</th>
                <th className="text-right font-medium px-4 py-3">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((q) => {
                const mat = getMaterialById(q.params.materialId);
                return (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-900">
                        {q.quoteNumber}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(q.createdAt).toLocaleDateString('it-IT')}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{q.params.partCode}</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate max-w-[200px]">
                        {q.fileName}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {q.params.customerName || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {mat.code} · {q.params.thicknessMm} mm
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                      {q.params.quantity}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                      {formatEur(q.breakdown.unitPriceNetEur)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#1D4ED8]">
                      {formatEur(q.breakdown.netTotalEur)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onExportQuotePdf(q)}
                          className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:text-[#1D4ED8] hover:border-[#1D4ED8]/40 hover:bg-slate-100 transition-colors cursor-pointer"
                          title="Scarica PDF"
                          aria-label="Scarica PDF"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onExportQuoteCsv(q)}
                          className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                          title="Esporta CSV"
                          aria-label="Esporta CSV"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteQuote(q.id)}
                          className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:text-red-700 hover:border-red-200 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Elimina preventivo"
                          aria-label="Elimina preventivo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Nessun risultato corrispondente alla ricerca.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
