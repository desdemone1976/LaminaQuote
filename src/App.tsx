import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { GeometryInspector } from './components/GeometryInspector';
import { PrintQuoteView } from './components/PrintQuoteView';
import { QuoteArchiveView } from './components/QuoteArchiveView';
import { QuoteConfigurator } from './components/QuoteConfigurator';
import { QuoteSummary } from './components/QuoteSummary';
import { RateCardView } from './components/RateCardView';
import {
  StepViewport3D,
  type StepViewport3DHandle,
} from './components/StepViewport3D';
import { DEFAULT_RATE_CARD, getMaterialById } from './data/materials';
import type {
  QuoteParameters,
  SavedQuoteRecord,
  SheetGeometryAnalysis,
  ShopRateCard,
} from './types/sheetMetal';
import { generateQuotePdf } from './utils/pdfQuoteGenerator';
import {
  calculateQuantityTiers,
  calculateSheetMetalQuote,
} from './utils/quoteCalculator';
import { SAMPLE_STEP_MODELS } from './utils/sampleStepGenerator';
import { analyzeStepGeometry } from './utils/sheetMetalAnalyzer';
import { parseStepBuffer } from './utils/stepLoader';

type WorkspaceTab = 'workbench' | 'archive' | 'rates';

const ARCHIVE_STORAGE_KEY = 'laminaquote_archive_v1';
const RATES_STORAGE_KEY = 'laminaquote_ratecard_v1';

function buildDefaultQuoteParams(
  analysis: SheetGeometryAnalysis,
  defaultMargin: number
): QuoteParameters {
  const baseName = analysis.fileName.replace(/\.(step|stp)$/i, '').toUpperCase();
  return {
    partCode: baseName.slice(0, 24) || 'PRT-001',
    customerName: '',
    materialId: 's235',
    thicknessMm: analysis.detectedThicknessMm,
    quantity: 10,
    cuttingTech: 'laser_fiber',
    bendCount: analysis.detectedBendCount,
    bendLengthMm: analysis.detectedBendLengthMm,
    cutPerimeterMm: analysis.estimatedCutPerimeterMm,
    holeCount: analysis.estimatedHoleCount,
    tappedHolesCount: 0,
    countersinkHolesCount: 0,
    weldingLengthCm: 0,
    deburring: true,
    finishId: 'none',
    ralCode: 'RAL 7016 (Antracite)',
    marginPercentage: defaultMargin,
    urgency: 'standard',
    includeVat: false,
    notes: '',
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('workbench');
  const [unitScale, setUnitScale] = useState<'mm' | 'inch'>('mm');
  const [rawBuffer, setRawBuffer] = useState<{
    bytes: Uint8Array;
    fileName: string;
    sampleId?: string;
  } | null>(null);
  const [analysis, setAnalysis] = useState<SheetGeometryAnalysis | null>(null);
  const [isLoadingStep, setIsLoadingStep] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  const [rateCard, setRateCard] = useState<ShopRateCard>(() => {
    try {
      const saved = localStorage.getItem(RATES_STORAGE_KEY);
      if (saved) return { ...DEFAULT_RATE_CARD, ...JSON.parse(saved) };
    } catch {
      // ignore invalid storage
    }
    return DEFAULT_RATE_CARD;
  });

  const [savedQuotes, setSavedQuotes] = useState<SavedQuoteRecord[]>(() => {
    try {
      const saved = localStorage.getItem(ARCHIVE_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore invalid storage
    }
    return [];
  });

  const [params, setParams] = useState<QuoteParameters>({
    partCode: 'PRT-001',
    customerName: '',
    materialId: 's235',
    thicknessMm: 3,
    quantity: 10,
    cuttingTech: 'laser_fiber',
    bendCount: 0,
    bendLengthMm: 0,
    cutPerimeterMm: 800,
    holeCount: 4,
    tappedHolesCount: 0,
    countersinkHolesCount: 0,
    weldingLengthCm: 0,
    deburring: true,
    finishId: 'none',
    ralCode: 'RAL 7016 (Antracite)',
    marginPercentage: DEFAULT_RATE_CARD.defaultMarginPercentage,
    urgency: 'standard',
    includeVat: false,
    notes: '',
  });

  const [justSaved, setJustSaved] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [snapshotDataUrl, setSnapshotDataUrl] = useState<string | null>(null);
  const [activeQuoteNumber, setActiveQuoteNumber] = useState<string>(() => {
    const now = new Date();
    return `PRV-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}-01`;
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<StepViewport3DHandle | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(rateCard));
    } catch {
      // ignore storage quota errors
    }
  }, [rateCard]);

  useEffect(() => {
    try {
      localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(savedQuotes));
    } catch {
      // ignore storage quota errors
    }
  }, [savedQuotes]);

  const loadStepBytes = useCallback(
    async (
      bytes: Uint8Array,
      fileName: string,
      targetUnit: 'mm' | 'inch',
      sampleId?: string
    ) => {
      setIsLoadingStep(true);
      setStepError(null);
      setActiveTab('workbench');

      try {
        const result = await parseStepBuffer(
          bytes,
          targetUnit === 'inch' ? 'inch' : 'millimeter'
        );
        const geo = analyzeStepGeometry(result, fileName, bytes.length, targetUnit);
        setRawBuffer({ bytes, fileName, sampleId });
        setAnalysis(geo);
        setParams(buildDefaultQuoteParams(geo, rateCard.defaultMarginPercentage));
        setJustSaved(false);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Errore imprevisto durante la lettura del file STEP.';
        setStepError(msg);
      } finally {
        setIsLoadingStep(false);
      }
    },
    [rateCard.defaultMarginPercentage]
  );

  const handleFileSelected = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.step') && !lower.endsWith('.stp')) {
        setStepError(
          `Formato non supportato ("${file.name}"). Carica un modello CAD 3D in formato .step o .stp.`
        );
        return;
      }
      const arrBuf = await file.arrayBuffer();
      await loadStepBytes(new Uint8Array(arrBuf), file.name, unitScale);
    },
    [loadStepBytes, unitScale]
  );

  const handleSelectSample = useCallback(
    async (sampleId: string) => {
      const sample = SAMPLE_STEP_MODELS.find((s) => s.id === sampleId);
      if (!sample) return;
      const stepText = sample.buildStepText();
      const bytes = new TextEncoder().encode(stepText);
      setUnitScale('mm');
      await loadStepBytes(bytes, sample.fileName, 'mm', sample.id);
    },
    [loadStepBytes]
  );

  const handleChangeUnitScale = useCallback(
    async (nextUnit: 'mm' | 'inch') => {
      setUnitScale(nextUnit);
      if (rawBuffer) {
        await loadStepBytes(
          rawBuffer.bytes,
          rawBuffer.fileName,
          nextUnit,
          rawBuffer.sampleId
        );
      }
    },
    [loadStepBytes, rawBuffer]
  );

  const handleDownloadSampleStep = useCallback(() => {
    if (!rawBuffer) return;
    const copy = new Uint8Array(rawBuffer.bytes);
    const blob = new Blob([copy.buffer], { type: 'application/step' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = rawBuffer.fileName;
    a.click();
    URL.revokeObjectURL(url);
  }, [rawBuffer]);

  const selectedMaterial = useMemo(
    () => getMaterialById(params.materialId),
    [params.materialId]
  );

  const breakdown = useMemo(() => {
    if (!analysis) return null;
    return calculateSheetMetalQuote(analysis, params, rateCard);
  }, [analysis, params, rateCard]);

  const tiers = useMemo(() => {
    if (!analysis) return [];
    return calculateQuantityTiers(analysis, params, rateCard);
  }, [analysis, params, rateCard]);

  const handleResetGeometricOverrides = useCallback(() => {
    if (!analysis) return;
    setParams((prev) => ({
      ...prev,
      thicknessMm: analysis.detectedThicknessMm,
      bendCount: analysis.detectedBendCount,
      bendLengthMm: analysis.detectedBendLengthMm,
      cutPerimeterMm: analysis.estimatedCutPerimeterMm,
      holeCount: analysis.estimatedHoleCount,
    }));
  }, [analysis]);

  const handleSaveQuote = useCallback(() => {
    if (!analysis || !breakdown) return;
    const { meshes: _omitMeshes, ...summaryOnly } = analysis;
    const nextIdx = savedQuotes.length + 1;
    const now = new Date();
    const quoteNumber = `PRV-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}${String(now.getDate()).padStart(2, '0')}-${String(nextIdx).padStart(2, '0')}`;

    const record: SavedQuoteRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      quoteNumber,
      createdAt: now.toISOString(),
      fileName: analysis.fileName,
      analysisSummary: summaryOnly,
      params: { ...params },
      breakdown: { ...breakdown },
    };

    setActiveQuoteNumber(quoteNumber);
    setSavedQuotes((prev) => [record, ...prev]);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2600);
  }, [analysis, breakdown, params, savedQuotes.length]);

  const exportCsvRecord = useCallback(
    (
      quoteNum: string,
      fileName: string,
      qParams: QuoteParameters,
      qBreakdown: NonNullable<typeof breakdown>
    ) => {
      const mat = getMaterialById(qParams.materialId);
      const headers = [
        'Numero Offerta',
        'Codice Particolare',
        'Cliente',
        'File STEP',
        'Materiale',
        'Spessore (mm)',
        'Quantita',
        'Peso Unitario (kg)',
        'Perimetro Taglio (mm)',
        'Fori',
        'Pieghe',
        'Prezzo Unitario Netto (EUR)',
        'Totale Netto (EUR)',
        'Consegna (gg)',
      ];
      const values = [
        quoteNum,
        qParams.partCode,
        qParams.customerName || 'N/D',
        fileName,
        mat.code,
        qParams.thicknessMm,
        qParams.quantity,
        qBreakdown.partWeightKg,
        qParams.cutPerimeterMm,
        qParams.holeCount,
        qParams.bendCount,
        qBreakdown.unitPriceNetEur.toFixed(2),
        qBreakdown.netTotalEur.toFixed(2),
        qBreakdown.estimatedLeadTimeDays,
      ];
      const csv = [
        headers.join(';'),
        values.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'),
      ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${quoteNum}_${qParams.partCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleOpenPrintPreview = useCallback(() => {
    const snap = viewportRef.current?.captureSnapshot() ?? null;
    setSnapshotDataUrl(snap);
    setIsPrintModalOpen(true);
  }, []);

  const handleDownloadActivePdf = useCallback(() => {
    if (!analysis || !breakdown) return;
    const { meshes: _omitMeshes, ...summaryOnly } = analysis;
    const snap = snapshotDataUrl ?? viewportRef.current?.captureSnapshot() ?? null;
    generateQuotePdf({
      quoteNumber: activeQuoteNumber,
      analysis: summaryOnly,
      params,
      breakdown,
      tiers,
      snapshotDataUrl: snap,
    });
  }, [activeQuoteNumber, analysis, breakdown, params, snapshotDataUrl, tiers]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#111827]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".step,.stp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileSelected(f);
          e.target.value = '';
        }}
      />

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="no-print h-14 px-6 bg-white border-b border-slate-200 flex items-center justify-between gap-8 shrink-0">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('workbench')}
          className="text-lg font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          LaminaQuote
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="flex items-center gap-6 text-sm font-medium overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('workbench')}
            className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'workbench'
                ? 'border-[#1D4ED8] text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Preventivatore 3D
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('archive')}
            className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'archive'
                ? 'border-[#1D4ED8] text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Archivio ({savedQuotes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rates')}
            className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'rates'
                ? 'border-[#1D4ED8] text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Listino Officina
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Carica STEP</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {activeTab === 'workbench' && (
        <main className="no-print flex-1 flex flex-col lg:flex-row lg:h-[calc(100vh-3.5rem)] lg:overflow-hidden">
          {/* Left/Center 3D Viewport */}
          <div className="relative flex-1 min-h-[460px] lg:h-full border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
            <StepViewport3D
              ref={viewportRef}
              analysis={analysis}
              material={selectedMaterial}
              finishId={params.finishId}
              ralCode={params.ralCode}
              isLoading={isLoadingStep}
              errorMessage={stepError}
              onFileDrop={handleFileSelected}
              onSelectSample={handleSelectSample}
              onTriggerUpload={() => fileInputRef.current?.click()}
            />
          </div>

          {/* Right Engineering & Quoting Inspector Panel */}
          <aside className="w-full lg:w-[460px] xl:w-[500px] bg-white lg:h-full lg:overflow-y-auto px-6 py-5 shrink-0">
            {!analysis || !breakdown ? (
              <div className="space-y-6">
                <div className="pb-5 border-b border-slate-200">
                  <h1 className="text-lg font-display font-bold text-slate-900 text-balance">
                    Preventivazione Lamiera da Modello 3D
                  </h1>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    Carica un file CAD in formato <span className="font-mono">.step</span> o{' '}
                    <span className="font-mono">.stp</span> per estrarre automaticamente ingombro,
                    spessore, sviluppo, fori e pieghe, oppure prova subito un modello di esempio.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-semibold text-slate-700">
                    Modelli STEP di Esempio
                  </div>
                  {SAMPLE_STEP_MODELS.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => handleSelectSample(sample.id)}
                      className="w-full text-left p-3.5 rounded-lg border border-slate-200 hover:border-[#1D4ED8] hover:bg-slate-50/70 transition-colors cursor-pointer flex items-center justify-between gap-4"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          {sample.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          {sample.subtitle}
                        </div>
                      </div>
                      <span className="text-xs font-medium text-[#1D4ED8] whitespace-nowrap shrink-0">
                        Carica
                      </span>
                    </button>
                  ))}
                </div>

                <div className="pt-4 border-t border-slate-200 text-xs text-slate-500 space-y-2">
                  <div className="font-semibold text-slate-700">Come viene calcolato il costo</div>
                  <p className="leading-relaxed">
                    Il preventivo combina peso netto con sfrido di nesting, tempo macchina di taglio
                    laser fibra (perimetro e sfondamenti), attrezzaggio ed esecuzione su pressopiega
                    CNC, lavorazioni meccaniche e finiture superficiali.
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <div className="pb-4 border-b border-slate-200 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-500 font-mono">
                      Offerta {activeQuoteNumber}
                    </div>
                    <h1 className="text-base font-display font-bold text-slate-900 truncate max-w-[290px]">
                      {params.partCode || analysis.fileName}
                    </h1>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Cambia file
                  </button>
                </div>

                <GeometryInspector
                  analysis={analysis}
                  unitScale={unitScale}
                  onChangeUnitScale={handleChangeUnitScale}
                  partWeightKg={breakdown.partWeightKg}
                  canDownloadSample={Boolean(rawBuffer)}
                  onDownloadSample={handleDownloadSampleStep}
                />

                <QuoteConfigurator
                  analysis={analysis}
                  params={params}
                  onChange={setParams}
                  onResetGeometricOverrides={handleResetGeometricOverrides}
                />

                <QuoteSummary
                  params={params}
                  breakdown={breakdown}
                  tiers={tiers}
                  onSelectQuantity={(q) =>
                    setParams((prev) => ({ ...prev, quantity: q }))
                  }
                  onSaveQuote={handleSaveQuote}
                  onPrintQuote={handleOpenPrintPreview}
                  onExportCsv={() =>
                    exportCsvRecord(
                      activeQuoteNumber,
                      analysis.fileName,
                      params,
                      breakdown
                    )
                  }
                  justSaved={justSaved}
                />
              </div>
            )}
          </aside>
        </main>
      )}

      {activeTab === 'archive' && (
        <main className="no-print flex-1">
          <QuoteArchiveView
            quotes={savedQuotes}
            onDeleteQuote={(id) =>
              setSavedQuotes((prev) => prev.filter((q) => q.id !== id))
            }
            onExportQuoteCsv={(q) =>
              exportCsvRecord(q.quoteNumber, q.fileName, q.params, q.breakdown)
            }
            onExportQuotePdf={(q) =>
              generateQuotePdf({
                quoteNumber: q.quoteNumber,
                analysis: q.analysisSummary,
                params: q.params,
                breakdown: q.breakdown,
                tiers: calculateQuantityTiers(q.analysisSummary, q.params, rateCard),
              })
            }
            onGoToWorkbench={() => setActiveTab('workbench')}
          />
        </main>
      )}

      {activeTab === 'rates' && (
        <main className="no-print flex-1">
          <RateCardView rateCard={rateCard} onChange={setRateCard} />
        </main>
      )}

      {/* Print-only & Interactive Preview Modal Quote View */}
      {analysis && breakdown && (
        <PrintQuoteView
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          onDownloadPdf={handleDownloadActivePdf}
          snapshotDataUrl={snapshotDataUrl}
          quoteNumber={activeQuoteNumber}
          analysis={analysis}
          params={params}
          breakdown={breakdown}
        />
      )}
    </div>
  );
}
