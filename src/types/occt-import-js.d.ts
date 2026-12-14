declare module 'occt-import-js' {
  export interface OcctImportParams {
    linearUnit?: 'millimeter' | 'centimeter' | 'meter' | 'inch' | 'foot';
    linearDeflectionType?: 'bounding_box_ratio' | 'absolute_value';
    linearDeflection?: number;
    angularDeflection?: number;
  }

  export interface OcctBrepFace {
    first: number;
    last: number;
    color: [number, number, number] | null;
  }

  export interface OcctMesh {
    name: string;
    color?: [number, number, number];
    brep_faces?: OcctBrepFace[];
    attributes: {
      position: {
        array: number[] | Float32Array;
      };
      normal?: {
        array: number[] | Float32Array;
      };
    };
    index?: {
      array: number[] | Uint32Array | Uint16Array;
    };
  }

  export interface OcctNode {
    name: string;
    meshes: number[];
    children: OcctNode[];
  }

  export interface OcctImportResult {
    success: boolean;
    root: OcctNode;
    meshes: OcctMesh[];
  }

  export interface OcctModule {
    ReadStepFile(content: Uint8Array, params: OcctImportParams | null): OcctImportResult;
    ReadIgesFile(content: Uint8Array, params: OcctImportParams | null): OcctImportResult;
    ReadBrepFile(content: Uint8Array, params: OcctImportParams | null): OcctImportResult;
  }

  export interface OcctInitOptions {
    locateFile?: (path: string, prefix?: string) => string;
  }

  export default function occtimportjs(options?: OcctInitOptions): Promise<OcctModule>;
}
