import { jsPDF } from 'jspdf';
import {
  CUTTING_TECHS,
  getFinishById,
  getMaterialById,
} from '../data/materials';
import type {
  CostBreakdown,
  QuantityTierRow,
  QuoteParameters,
  SheetGeometryAnalysis,
} from '../types/sheetMetal';
import { formatEur } from './quoteCalculator';

export interface GenerateQuotePdfInput {
  quoteNumber: string;
  analysis: Omit<SheetGeometryAnalysis, 'meshes'>;
  params: QuoteParameters;
  breakdown: CostBreakdown;
  tiers?: QuantityTierRow[];
  snapshotDataUrl?: string | null;
}

export function generateQuotePdf({
  quoteNumber,
  analysis,
  params,
  breakdown,
  tiers = [],
  snapshotDataUrl,
}: GenerateQuotePdfInput): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const mat = getMaterialById(params.materialId);
  const finish = getFinishById(params.finishId);
  const tech =
    CUTTING_TECHS.find((t) => t.id === params.cuttingTech) || CUTTING_TECHS[0];

  const today = new Date().toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const pageWidth = 210;
  const margin = 16;
  const contentW = pageWidth - margin * 2;
  let y = 18;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(17, 24, 39);
  doc.text('LaminaQuote', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(91, 101, 119);
  doc.text('Preventivo Tecnico Carpenteria Lamiera · Modello 3D STEP', margin, y + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(29, 78, 216);
  doc.text(`Offerta ${quoteNumber}`, pageWidth - margin, y, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Data: ${today}`, pageWidth - margin, y + 5, { align: 'right' });
  doc.text('Validità offerta: 30 giorni', pageWidth - margin, y + 9.5, { align: 'right' });

  y += 14;
  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Two-column metadata + optional 3D snapshot
  const colGap = 8;
  const leftW = snapshotDataUrl ? 62 : (contentW - colGap) / 2;
  const midX = margin + leftW + colGap;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('DESTINATARIO / COMMESSA', margin, y);
  doc.text('SPECIFICHE LAMIERA', midX, y);

  let yLeft = y + 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(17, 24, 39);
  doc.text(params.customerName || 'Cliente da definire', margin, yLeft);
  yLeft += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Codice pezzo: ${params.partCode}`, margin, yLeft);
  yLeft += 4.5;
  const fileLines = doc.splitTextToSize(`File STEP: ${analysis.fileName}`, leftW);
  doc.text(fileLines, margin, yLeft);
  yLeft += fileLines.length * 4;

  let yMid = y + 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  const specLines = [
    `Materiale: ${mat.name}`,
    `Spessore commerciale: ${params.thicknessMm} mm`,
    `Ingombro XYZ: ${analysis.bboxMm.x} × ${analysis.bboxMm.y} × ${analysis.bboxMm.z} mm`,
    `Sviluppo stimato: ${analysis.flatBlankMm.length} × ${analysis.flatBlankMm.width} mm`,
    `Taglio: ${tech.name}`,
    `Pieghe CNC: ${params.bendCount} (${params.bendLengthMm} mm)`,
    `Finitura: ${finish.name}${params.finishId === 'powder_ral' ? ` (${params.ralCode})` : ''}`,
  ];
  for (const line of specLines) {
    const wrapped = doc.splitTextToSize(line, snapshotDataUrl ? 66 : leftW);
    doc.text(wrapped, midX, yMid);
    yMid += wrapped.length * 4.2;
  }

  if (snapshotDataUrl) {
    try {
      const imgW = 42;
      const imgH = 30;
      const imgX = pageWidth - margin - imgW;
      const imgY = y + 1;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.rect(imgX, imgY, imgW, imgH);
      doc.addImage(snapshotDataUrl, 'PNG', imgX + 0.5, imgY + 0.5, imgW - 1, imgH - 1);
    } catch {
      // Ignore snapshot embedding errors if WebGL canvas wasn't available
    }
  }

  y = Math.max(yLeft, yMid, snapshotDataUrl ? y + 34 : 0) + 6;

  // Main Quote Table Header
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.rect(margin, y, contentW, 8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Descrizione fornitura', margin + 3, y + 5.3);
  doc.text('Q.tà', margin + 108, y + 5.3, { align: 'right' });
  doc.text('Cad. Netto', margin + 140, y + 5.3, { align: 'right' });
  doc.text('Importo Netto', pageWidth - margin - 3, y + 5.3, { align: 'right' });
  y += 8;

  // Main Item Row
  const descTitle = `${params.partCode} — Particolare in lamiera ${mat.code} sp. ${params.thicknessMm} mm`;
  const descSub = `Peso netto ${breakdown.partWeightKg.toFixed(3)} kg/pz · Taglio ${params.cutPerimeterMm} mm · ${params.holeCount} fori/sfondamenti · ${params.bendCount} pieghe CNC`;
  const wrappedTitle = doc.splitTextToSize(descTitle, 92);
  const wrappedSub = doc.splitTextToSize(descSub, 92);
  const rowH = Math.max(14, wrappedTitle.length * 4.2 + wrappedSub.length * 3.8 + 5);

  doc.rect(margin, y, contentW, rowH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(17, 24, 39);
  doc.text(wrappedTitle, margin + 3, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(wrappedSub, margin + 3, y + 5 + wrappedTitle.length * 4.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(17, 24, 39);
  doc.text(`${params.quantity} pz`, margin + 108, y + 6, { align: 'right' });
  doc.text(formatEur(breakdown.unitPriceNetEur), margin + 140, y + 6, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.text(formatEur(breakdown.netTotalEur), pageWidth - margin - 3, y + 6, { align: 'right' });

  y += rowH + 8;

  // Detailed Cost Breakdown + Totals side-by-side
  const breakdownItems: Array<[string, number]> = [
    ['Materia prima (incl. sfrido)', breakdown.materialCostTotal],
    ['Attrezzaggio taglio laser', breakdown.laserSetupCostTotal],
    ['Taglio e sfondamento', breakdown.laserCuttingCostTotal],
  ];
  if (params.bendCount > 0) {
    breakdownItems.push(['Attrezzaggio pressopiega', breakdown.bendingSetupCostTotal]);
    breakdownItems.push(['Esecuzione pieghe CNC', breakdown.bendingExecCostTotal]);
  }
  if (breakdown.secondaryOpsCostTotal > 0) {
    breakdownItems.push(['Lavorazioni meccaniche', breakdown.secondaryOpsCostTotal]);
  }
  if (breakdown.finishCostTotal > 0) {
    breakdownItems.push(['Trattamento superficiale', breakdown.finishCostTotal]);
  }
  if (breakdown.marginEur > 0) {
    breakdownItems.push([`Margine commerciale (${params.marginPercentage}%)`, breakdown.marginEur]);
  }
  if (breakdown.urgencySurchargeEur > 0) {
    breakdownItems.push(['Supplemento Express', breakdown.urgencySurchargeEur]);
  }

  const leftColW = 96;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Dettaglio Voci di Costo', margin, y);

  let yCost = y + 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  for (const [label, val] of breakdownItems) {
    doc.setTextColor(71, 85, 105);
    doc.text(label, margin, yCost);
    doc.setTextColor(17, 24, 39);
    doc.text(formatEur(val), margin + leftColW, yCost, { align: 'right' });
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, yCost + 1.5, margin + leftColW, yCost + 1.5);
    yCost += 5.2;
  }

  // Right Totals Box
  const totBoxX = margin + leftColW + 12;
  const totBoxW = contentW - leftColW - 12;
  let yTot = y + 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Imponibile Netto', totBoxX, yTot);
  doc.setTextColor(17, 24, 39);
  doc.text(formatEur(breakdown.netTotalEur), totBoxX + totBoxW, yTot, { align: 'right' });
  yTot += 5.5;

  if (params.includeVat) {
    doc.setTextColor(71, 85, 105);
    doc.text('IVA 22%', totBoxX, yTot);
    doc.setTextColor(17, 24, 39);
    doc.text(formatEur(breakdown.vatEur), totBoxX + totBoxW, yTot, { align: 'right' });
    yTot += 5.5;
  }

  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.4);
  doc.line(totBoxX, yTot - 1.5, totBoxX + totBoxW, yTot - 1.5);
  yTot += 3.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(29, 78, 216);
  doc.text(params.includeVat ? 'Totale Offerta' : 'Totale Imponibile', totBoxX, yTot);
  doc.text(
    formatEur(params.includeVat ? breakdown.grossTotalEur : breakdown.netTotalEur),
    totBoxX + totBoxW,
    yTot,
    { align: 'right' }
  );

  y = Math.max(yCost, yTot + 6) + 8;

  // Quantity Tiers Table (if provided)
  if (tiers.length > 0 && y < 230) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('Scaglioni Quantità Riferimento', margin, y);
    y += 4;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, contentW, 6.5, 'FD');

    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Quantità', margin + 3, y + 4.4);
    doc.text('Prezzo Cad. Netto', margin + 62, y + 4.4, { align: 'right' });
    doc.text('Totale Netto', margin + 120, y + 4.4, { align: 'right' });
    doc.text('Risparmio vs 1 pz', pageWidth - margin - 3, y + 4.4, { align: 'right' });
    y += 6.5;

    doc.setFont('helvetica', 'normal');
    for (const tier of tiers) {
      doc.setDrawColor(241, 245, 249);
      doc.rect(margin, y, contentW, 5.8);
      doc.setTextColor(17, 24, 39);
      doc.text(`${tier.quantity} pz`, margin + 3, y + 4.1);
      doc.text(formatEur(tier.unitPriceNetEur), margin + 62, y + 4.1, { align: 'right' });
      doc.text(formatEur(tier.totalNetEur), margin + 120, y + 4.1, { align: 'right' });
      doc.setTextColor(21, 128, 61);
      doc.text(
        tier.discountVsSinglePct > 0 ? `-${tier.discountVsSinglePct}%` : '—',
        pageWidth - margin - 3,
        y + 4.1,
        { align: 'right' }
      );
      y += 5.8;
    }
    y += 6;
  }

  // Delivery & Notes Footer
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(margin, y, pageWidth - margin, y);
  y += 5.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Consegna stimata: ${breakdown.estimatedLeadTimeDays} giorni lavorativi dalla conferma d'ordine (${
      params.urgency === 'express' ? 'Urgenza Express' : 'Standard'
    }).`,
    margin,
    y
  );

  if (params.notes.trim()) {
    y += 5;
    const notesWrapped = doc.splitTextToSize(`Note tecniche: ${params.notes.trim()}`, contentW);
    doc.text(notesWrapped, margin, y);
  }

  const safeCode = (params.partCode || 'particolare').replace(/[^a-zA-Z0-9_-]/g, '_');
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${quoteNumber}_${safeCode}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
