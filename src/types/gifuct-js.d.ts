declare module 'gifuct-js' {
  export interface ParsedFrame {
    dims: {
      width: number;
      height: number;
      left: number;
      top: number;
    };
    delay: number;
    disposalType: number;
    patch: Uint8ClampedArray;
    transparentIndex?: number;
  }

  export interface ParsedGif {
    lsd: {
      width: number;
      height: number;
    };
    frames: unknown[];
  }

  export function parseGIF(arrayBuffer: ArrayBufferLike): ParsedGif;
  export function decompressFrames(gif: ParsedGif, buildImagePatch?: boolean): ParsedFrame[];
}
