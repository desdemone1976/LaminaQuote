import type {
  CuttingTechId,
  SheetMaterial,
  ShopRateCard,
  SurfaceFinish,
} from '../types/sheetMetal';

export const SHEET_MATERIALS: SheetMaterial[] = [
  {
    id: 's235',
    name: 'Acciaio al carbonio S235JR (Fe 360)',
    code: 'S235JR',
    category: 'Acciaio',
    densityKgDm3: 7.85,
    pricePerKg: 1.65,
    cuttingFactor: 1.0,
    bendingFactor: 1.0,
    availableThicknesses: [1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0, 8.0, 10.0, 12.0, 15.0],
    previewColor: '#6E7785',
    metalness: 0.72,
    roughness: 0.42,
  },
  {
    id: 'dx51d',
    name: 'Acciaio Zincato DX51D+Z',
    code: 'DX51D',
    category: 'Acciaio',
    densityKgDm3: 7.85,
    pricePerKg: 1.95,
    cuttingFactor: 1.08,
    bendingFactor: 1.0,
    availableThicknesses: [0.8, 1.0, 1.2, 1.5, 2.0, 2.5, 3.0],
    previewColor: '#A7B1BE',
    metalness: 0.78,
    roughness: 0.34,
  },
  {
    id: 'aisi304',
    name: 'Acciaio Inox AISI 304 (1.4301)',
    code: 'AISI 304',
    category: 'Inox',
    densityKgDm3: 7.9,
    pricePerKg: 4.35,
    cuttingFactor: 1.38,
    bendingFactor: 1.28,
    availableThicknesses: [0.8, 1.0, 1.2, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0, 8.0, 10.0],
    previewColor: '#C9D1DA',
    metalness: 0.88,
    roughness: 0.24,
  },
  {
    id: 'aisi316',
    name: 'Acciaio Inox AISI 316L (1.4404)',
    code: 'AISI 316L',
    category: 'Inox',
    densityKgDm3: 7.98,
    pricePerKg: 5.65,
    cuttingFactor: 1.48,
    bendingFactor: 1.35,
    availableThicknesses: [1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0, 8.0],
    previewColor: '#BFC8D4',
    metalness: 0.9,
    roughness: 0.22,
  },
  {
    id: 'al5754',
    name: 'Alluminio EN AW-5754 H111 (Peraluman)',
    code: 'AW-5754',
    category: 'Alluminio',
    densityKgDm3: 2.67,
    pricePerKg: 5.2,
    cuttingFactor: 1.25,
    bendingFactor: 0.92,
    availableThicknesses: [1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0, 8.0, 10.0],
    previewColor: '#DCE2E9',
    metalness: 0.84,
    roughness: 0.28,
  },
  {
    id: 'al6061',
    name: 'Alluminio EN AW-6061 T6 / 1050',
    code: 'AW-6061',
    category: 'Alluminio',
    densityKgDm3: 2.7,
    pricePerKg: 5.85,
    cuttingFactor: 1.28,
    bendingFactor: 1.05,
    availableThicknesses: [1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0, 10.0, 12.0],
    previewColor: '#D3DBE4',
    metalness: 0.85,
    roughness: 0.26,
  },
  {
    id: 'cuzn37',
    name: 'Ottone CuZn37 (CW508L)',
    code: 'CuZn37',
    category: 'Rame/Ottone',
    densityKgDm3: 8.44,
    pricePerKg: 9.8,
    cuttingFactor: 1.65,
    bendingFactor: 1.1,
    availableThicknesses: [0.8, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0],
    previewColor: '#D4AF5A',
    metalness: 0.9,
    roughness: 0.25,
  },
  {
    id: 'cuetp',
    name: 'Rame Elettrolitico Cu-ETP',
    code: 'Cu-ETP',
    category: 'Rame/Ottone',
    densityKgDm3: 8.96,
    pricePerKg: 12.4,
    cuttingFactor: 1.85,
    bendingFactor: 1.05,
    availableThicknesses: [1.0, 1.5, 2.0, 3.0, 4.0, 5.0],
    previewColor: '#C8754B',
    metalness: 0.9,
    roughness: 0.26,
  },
];

export const SURFACE_FINISHES: SurfaceFinish[] = [
  {
    id: 'none',
    name: 'Nessun trattamento (Grezzo da taglio)',
    description: 'Fornitura allo stato naturale di taglio e piega',
    costPerSqm: 0,
    setupCost: 0,
    compatibleCategories: ['Acciaio', 'Inox', 'Alluminio', 'Rame/Ottone'],
  },
  {
    id: 'powder_ral',
    name: 'Verniciatura a polvere epossipoliestere (RAL)',
    description: 'Pre-trattamento sgrassaggio + verniciatura a forno RAL',
    costPerSqm: 26,
    setupCost: 48,
    compatibleCategories: ['Acciaio', 'Inox', 'Alluminio'],
  },
  {
    id: 'galv_electro',
    name: 'Zincatura elettrolitica bianca/gialla',
    description: 'Protezione anticorrosiva spessore 8–12 µm',
    costPerSqm: 18,
    setupCost: 35,
    compatibleCategories: ['Acciaio'],
  },
  {
    id: 'anodize_clear',
    name: 'Anodizzazione naturale / argento',
    description: 'Ossidazione anodica protettiva 12–15 µm',
    costPerSqm: 32,
    setupCost: 55,
    compatibleCategories: ['Alluminio'],
  },
  {
    id: 'brushing',
    name: 'Satinatura / Spazzolatura Scotch-Brite',
    description: 'Finitura estetica uniforme lato a vista',
    costPerSqm: 22,
    setupCost: 20,
    compatibleCategories: ['Inox', 'Alluminio', 'Rame/Ottone'],
  },
  {
    id: 'sandblasting',
    name: 'Sabbiatura / Micro-pallinatura ceramica',
    description: 'Uniformazione superficiale opaca pre-finitura',
    costPerSqm: 24,
    setupCost: 30,
    compatibleCategories: ['Acciaio', 'Inox', 'Alluminio'],
  },
];

export const CUTTING_TECHS: Array<{
  id: CuttingTechId;
  name: string;
  speedMultiplier: number;
  rateMultiplier: number;
  note: string;
}> = [
  {
    id: 'laser_fiber',
    name: 'Laser Fibra (O₂ / Aria)',
    speedMultiplier: 1.0,
    rateMultiplier: 1.0,
    note: 'Standard alta produttività per lamiere fino a 15 mm',
  },
  {
    id: 'laser_n2',
    name: 'Laser Fibra Alta Pressione (Azoto N₂)',
    speedMultiplier: 0.92,
    rateMultiplier: 1.24,
    note: 'Bordo lucido privo di ossido su Inox e Alluminio',
  },
  {
    id: 'waterjet',
    name: 'Taglio Waterjet (Idrogetto)',
    speedMultiplier: 0.35,
    rateMultiplier: 1.55,
    note: 'Taglio a freddo senza alterazione termica su spessori alti',
  },
];

export const DEFAULT_RATE_CARD: ShopRateCard = {
  laserSetupEur: 28,
  laserHourlyRateEur: 95,
  laserPierceEur: 0.09,
  bendSetupPerStationEur: 18,
  bendExecutionEur: 0.42,
  tappingPerHoleEur: 0.95,
  countersinkPerHoleEur: 0.55,
  weldingPerCmEur: 0.48,
  deburringBasePerPartEur: 1.35,
  scrapPercentage: 16,
  defaultMarginPercentage: 22,
};

export function getMaterialById(id: string): SheetMaterial {
  return SHEET_MATERIALS.find((m) => m.id === id) || SHEET_MATERIALS[0];
}

export function getFinishById(id: string): SurfaceFinish {
  return SURFACE_FINISHES.find((f) => f.id === id) || SURFACE_FINISHES[0];
}
