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
  ShopRateCard,
} from '../types/sheetMetal';

/**
 * Estimates fiber laser cutting speed (mm/min) as a realistic function of thickness & material factor.
 */
function estimateCuttingSpeedMmPerMin(
  thicknessMm: number,
  materialCuttingFactor: number,
  techSpeedMultiplier: number
): number {
  const baseSpeedAt1mm = 11500;
  const speed =
    (baseSpeedAt1mm / Math.pow(Math.max(0.5, thicknessMm), 1.18)) /
    materialCuttingFactor;
  return Math.max(220, speed * techSpeedMultiplier);
}

export function calculateSheetMetalQuote(
  analysis: Pick<
    SheetGeometryAnalysis,
    'volumeCm3' | 'surfaceAreaCm2' | 'detectedThicknessMm'
  >,
  params: QuoteParameters,
  rateCard: ShopRateCard
): CostBreakdown {
  const material = getMaterialById(params.materialId);
  const finish = getFinishById(params.finishId);
  const tech =
    CUTTING_TECHS.find((t) => t.id === params.cuttingTech) || CUTTING_TECHS[0];

  const qty = Math.max(1, Math.round(params.quantity));
  const thicknessRatio =
    analysis.detectedThicknessMm > 0
      ? params.thicknessMm / analysis.detectedThicknessMm
      : 1;

  // Adjust volume when user overrides commercial sheet thickness
  const adjustedVolumeCm3 = analysis.volumeCm3 * thicknessRatio;
  const partWeightKg = (adjustedVolumeCm3 / 1000) * material.densityKgDm3;
  const scrapFactor = 1 + Math.max(0, rateCard.scrapPercentage) / 100;
  const grossWeightWithScrapKg = partWeightKg * scrapFactor;

  const materialCostTotal = grossWeightWithScrapKg * material.pricePerKg * qty;

  // Laser cutting setup & execution
  const laserSetupCostTotal = rateCard.laserSetupEur * tech.rateMultiplier;
  const speedMmMin = estimateCuttingSpeedMmPerMin(
    params.thicknessMm,
    material.cuttingFactor,
    tech.speedMultiplier
  );

  // Cutting time per part in hours
  const cutTimeHoursPerPart = params.cutPerimeterMm / speedMmMin / 60;
  const rapidMoveOverheadHoursPerPart = (params.holeCount + 1) * (0.6 / 3600);
  const cuttingTimeCostPerPart =
    (cutTimeHoursPerPart + rapidMoveOverheadHoursPerPart) *
    rateCard.laserHourlyRateEur *
    tech.rateMultiplier;

  const piercingCostPerPart =
    (params.holeCount + 1) *
    rateCard.laserPierceEur *
    (1 + params.thicknessMm * 0.14);

  const laserCuttingCostTotal =
    (cuttingTimeCostPerPart + piercingCostPerPart) * qty;

  // Press-brake CNC bending
  const hasBends = params.bendCount > 0;
  const bendStations = hasBends ? Math.min(params.bendCount, 3) : 0;
  const bendingSetupCostTotal = hasBends
    ? rateCard.bendSetupPerStationEur * bendStations
    : 0;

  const weightHandlingFactor = 1 + Math.min(partWeightKg * 0.08, 1.2);
  const lengthFactor = 1 + Math.min(params.bendLengthMm / 1200, 0.9);
  const perBendUnitCost =
    rateCard.bendExecutionEur *
    material.bendingFactor *
    weightHandlingFactor *
    lengthFactor;

  const bendingExecCostTotal = hasBends
    ? params.bendCount * perBendUnitCost * qty
    : 0;

  // Secondary mechanical operations (tapping, countersinking, welding, deburring)
  const tappingTotal =
    params.tappedHolesCount * rateCard.tappingPerHoleEur * qty +
    (params.tappedHolesCount > 0 ? 12 : 0);
  const countersinkTotal =
    params.countersinkHolesCount * rateCard.countersinkPerHoleEur * qty +
    (params.countersinkHolesCount > 0 ? 8 : 0);
  const weldingTotal =
    params.weldingLengthCm > 0
      ? 24 + params.weldingLengthCm * rateCard.weldingPerCmEur * qty
      : 0;
  const deburringTotal = params.deburring
    ? rateCard.deburringBasePerPartEur *
      (1 + params.cutPerimeterMm / 1500) *
      qty
    : 0;

  const secondaryOpsCostTotal =
    tappingTotal + countersinkTotal + weldingTotal + deburringTotal;

  // Surface finishes
  const surfaceAreaSqm = analysis.surfaceAreaCm2 / 10000;
  const finishCostTotal =
    finish.id !== 'none'
      ? finish.setupCost + surfaceAreaSqm * finish.costPerSqm * qty
      : 0;

  const subtotalManufacturing =
    materialCostTotal +
    laserSetupCostTotal +
    laserCuttingCostTotal +
    bendingSetupCostTotal +
    bendingExecCostTotal +
    secondaryOpsCostTotal +
    finishCostTotal;

  const marginEur = subtotalManufacturing * (params.marginPercentage / 100);
  const urgencySurchargeEur =
    params.urgency === 'express'
      ? (subtotalManufacturing + marginEur) * 0.18
      : 0;

  const netTotalEur = subtotalManufacturing + marginEur + urgencySurchargeEur;
  const unitPriceNetEur = netTotalEur / qty;
  const vatEur = params.includeVat ? netTotalEur * 0.22 : 0;
  const grossTotalEur = netTotalEur + vatEur;

  // Lead time estimation
  let leadDays = 5;
  if (hasBends) leadDays += 2;
  if (params.weldingLengthCm > 0) leadDays += 2;
  if (finish.id !== 'none') leadDays += 4;
  if (qty >= 50) leadDays += 2;
  if (params.urgency === 'express') leadDays = Math.max(2, Math.ceil(leadDays * 0.55));

  return {
    partWeightKg: round2(partWeightKg),
    grossWeightWithScrapKg: round2(grossWeightWithScrapKg),
    materialCostTotal: round2(materialCostTotal),
    laserSetupCostTotal: round2(laserSetupCostTotal),
    laserCuttingCostTotal: round2(laserCuttingCostTotal),
    bendingSetupCostTotal: round2(bendingSetupCostTotal),
    bendingExecCostTotal: round2(bendingExecCostTotal),
    secondaryOpsCostTotal: round2(secondaryOpsCostTotal),
    finishCostTotal: round2(finishCostTotal),
    subtotalManufacturing: round2(subtotalManufacturing),
    marginEur: round2(marginEur),
    urgencySurchargeEur: round2(urgencySurchargeEur),
    netTotalEur: round2(netTotalEur),
    unitPriceNetEur: round2(unitPriceNetEur),
    vatEur: round2(vatEur),
    grossTotalEur: round2(grossTotalEur),
    estimatedLeadTimeDays: leadDays,
  };
}

export function calculateQuantityTiers(
  analysis: Pick<
    SheetGeometryAnalysis,
    'volumeCm3' | 'surfaceAreaCm2' | 'detectedThicknessMm'
  >,
  params: QuoteParameters,
  rateCard: ShopRateCard
): QuantityTierRow[] {
  const tiers = [1, 5, 10, 25, 50, 100];
  const singleUnitPrice = calculateSheetMetalQuote(
    analysis,
    { ...params, quantity: 1 },
    rateCard
  ).unitPriceNetEur;

  return tiers.map((q) => {
    const bd = calculateSheetMetalQuote(
      analysis,
      { ...params, quantity: q },
      rateCard
    );
    const discountPct =
      singleUnitPrice > 0
        ? Math.max(0, Math.round((1 - bd.unitPriceNetEur / singleUnitPrice) * 100))
        : 0;
    return {
      quantity: q,
      unitPriceNetEur: bd.unitPriceNetEur,
      totalNetEur: bd.netTotalEur,
      discountVsSinglePct: discountPct,
    };
  });
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatEur(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}
