export type MaterialId =
  | 's235'
  | 'dx51d'
  | 'aisi304'
  | 'aisi316'
  | 'al5754'
  | 'al6061'
  | 'cuzn37'
  | 'cuetp';

export type FinishId =
  | 'none'
  | 'powder_ral'
  | 'galv_electro'
  | 'anodize_clear'
  | 'brushing'
  | 'sandblasting';

export type CuttingTechId = 'laser_fiber' | 'laser_n2' | 'waterjet';

export interface SheetMaterial {
  id: MaterialId;
  name: string;
  code: string;
  category: 'Acciaio' | 'Inox' | 'Alluminio' | 'Rame/Ottone';
  densityKgDm3: number;
  pricePerKg: number;
  cuttingFactor: number; // multiplier on laser cutting speed/cost
  bendingFactor: number; // multiplier on press-brake tooling/force
  availableThicknesses: number[];
  previewColor: string;
  metalness: number;
  roughness: number;
}

export interface SurfaceFinish {
  id: FinishId;
  name: string;
  description: string;
  costPerSqm: number;
  setupCost: number;
  compatibleCategories: SheetMaterial['category'][];
}

export interface ShopRateCard {
  laserSetupEur: number;
  laserHourlyRateEur: number;
  laserPierceEur: number;
  bendSetupPerStationEur: number;
  bendExecutionEur: number;
  tappingPerHoleEur: number;
  countersinkPerHoleEur: number;
  weldingPerCmEur: number;
  deburringBasePerPartEur: number;
  scrapPercentage: number; // sfrido di nesting %
  defaultMarginPercentage: number;
}

export interface AnalyzedMeshPart {
  name: string;
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  brepFaceCount: number;
  triangleCount: number;
}

export interface SheetGeometryAnalysis {
  fileName: string;
  fileSizeBytes: number;
  meshCount: number;
  partNames: string[];
  unitScale: 'mm' | 'inch';
  bboxMm: {
    x: number;
    y: number;
    z: number;
  };
  volumeCm3: number;
  surfaceAreaCm2: number;
  detectedThicknessMm: number;
  thicknessConfidence: 'alta' | 'media' | 'stimata';
  detectedBendCount: number;
  detectedBendLengthMm: number;
  estimatedCutPerimeterMm: number;
  estimatedHoleCount: number;
  flatBlankMm: {
    length: number;
    width: number;
  };
  meshes: AnalyzedMeshPart[];
}

export interface QuoteParameters {
  partCode: string;
  customerName: string;
  materialId: MaterialId;
  thicknessMm: number;
  quantity: number;
  cuttingTech: CuttingTechId;
  bendCount: number;
  bendLengthMm: number;
  cutPerimeterMm: number;
  holeCount: number;
  tappedHolesCount: number;
  countersinkHolesCount: number;
  weldingLengthCm: number;
  deburring: boolean;
  finishId: FinishId;
  ralCode: string;
  marginPercentage: number;
  urgency: 'standard' | 'express';
  includeVat: boolean;
  notes: string;
}

export interface CostBreakdown {
  partWeightKg: number;
  grossWeightWithScrapKg: number;
  materialCostTotal: number;
  laserSetupCostTotal: number;
  laserCuttingCostTotal: number;
  bendingSetupCostTotal: number;
  bendingExecCostTotal: number;
  secondaryOpsCostTotal: number;
  finishCostTotal: number;
  subtotalManufacturing: number;
  marginEur: number;
  urgencySurchargeEur: number;
  netTotalEur: number;
  unitPriceNetEur: number;
  vatEur: number;
  grossTotalEur: number;
  estimatedLeadTimeDays: number;
}

export interface QuantityTierRow {
  quantity: number;
  unitPriceNetEur: number;
  totalNetEur: number;
  discountVsSinglePct: number;
}

export interface SavedQuoteRecord {
  id: string;
  quoteNumber: string;
  createdAt: string;
  fileName: string;
  analysisSummary: Omit<SheetGeometryAnalysis, 'meshes'>;
  params: QuoteParameters;
  breakdown: CostBreakdown;
}
