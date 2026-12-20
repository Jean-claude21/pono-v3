// The shapes the images feature expects (structural: this adapter imports no feature).

export interface ImageBytes {
  bytes: Buffer;
  mime: string;
  width: number;
  height: number;
}

export interface LibraryImage {
  id: string;
  title: string;
  creator: string | null;
  licence: string;
  licenceVersion: string | null;
  licenceUrl: string | null;
  pageUrl: string | null;
  width: number;
  height: number;
}
