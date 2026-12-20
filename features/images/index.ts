import { join } from 'node:path';
import type { MigrationSource } from '@pono/platform';
export {
  CREDITS_FILE,
  creditLine,
  GENERATE_PER_DAY,
  imagePath,
  imagesNote,
  LIBRARY_LICENCES,
  licenceName,
  needsVisibleCredit,
  PHOTO_LIMIT,
  withCredit,
  type ImageCandidate,
} from './domain.ts';
export {
  addPhoto,
  describePhoto,
  findImages,
  generateImage,
  listPhotos,
  photoFile,
  photosOfProject,
  recordImageUse,
  removePhoto,
  takeImage,
  type AgentScope,
  type Found,
  type ImagesDeps,
  type Taken,
} from './application.ts';
export type {
  ImageBytes,
  ImageCodec,
  ImageFetcher,
  ImageGenerator,
  ImageLibrary,
  LibraryImage,
} from './ports.ts';
export { imagesRoutes, type ImagesRoutesOptions } from './server.ts';
export const IMAGES_MIGRATIONS: MigrationSource = {
  scope: 'images',
  dir: join(import.meta.dirname, 'migrations'),
};
