import occtimportjs, { type OcctImportResult, type OcctModule } from 'occt-import-js';

let occtPromise: Promise<OcctModule> | null = null;

export function getOcctModule(): Promise<OcctModule> {
  if (!occtPromise) {
    occtPromise = occtimportjs({
      locateFile(path: string) {
        if (path.endsWith('.wasm')) {
          return `${import.meta.env.BASE_URL}occt-import-js/occt-import-js.wasm`;
        }
        return path;
      },
    }).catch((err) => {
      occtPromise = null;
      throw err;
    });
  }
  return occtPromise;
}

export async function parseStepBuffer(
  buffer: Uint8Array,
  linearUnit: 'millimeter' | 'inch' = 'millimeter'
): Promise<OcctImportResult> {
  const occt = await getOcctModule();
  const result = occt.ReadStepFile(buffer, {
    linearUnit,
    linearDeflectionType: 'bounding_box_ratio',
    linearDeflection: 0.0025,
    angularDeflection: 0.35,
  });

  if (!result || !result.success || !result.meshes || result.meshes.length === 0) {
    throw new Error(
      'Impossibile leggere la geometria dal file STEP. Verifica che il file contenga un solido 3D valido (AP203/AP214/AP242).'
    );
  }

  return result;
}
