/** An image as bytes, with its format and size. */
export interface ImageBytes {
  bytes: Buffer;
  mime: string;
  width: number;
  height: number;
}

/** One image of the free library, as found. */
export interface LibraryImage {
  id: string;
  title: string;
  creator: string | null;
  /** One of `LIBRARY_LICENCES`. */
  licence: string;
  licenceVersion: string | null;
  licenceUrl: string | null;
  pageUrl: string | null;
  width: number;
  height: number;
}

/** A free library of photos with open licences. */
export interface ImageLibrary {
  search(query: string, count: number): Promise<LibraryImage[]>;
  /** The full image, or its small preview. `null` when the library no longer has it. */
  fetch(
    id: string,
    size: 'full' | 'preview',
  ): Promise<{ image: LibraryImage; bytes: Buffer } | null>;
}

/** Makes an image from a description; costs are the administration's. */
export interface ImageGenerator {
  /** The model's name, written in the credits. */
  readonly model: string;
  generate(prompt: string, shape: 'landscape' | 'portrait' | 'square'): Promise<Buffer>;
}

/** Reduces an image (its longest side to `maxWidth`) and drops its metadata (place included). Refuses what is not an image. */
export interface ImageCodec {
  reduce(bytes: Buffer, options: { maxWidth: number; mime: string }): Promise<ImageBytes>;
}

/** Fetches an image a person points to, only at a public HTTPS address, within a size. */
export interface ImageFetcher {
  fetch(url: string, maxBytes: number): Promise<Buffer>;
}
