import sharp from 'sharp';
import type { ImageBytes } from './types.ts';

/**
 * Reduces an image with sharp: turned upright, never enlarged, metadata (place included) dropped,
 * written as JPEG, WebP or PNG.
 */
export function sharpCodec() {
  return {
    async reduce(
      bytes: Buffer,
      { maxWidth, mime }: { maxWidth: number; mime: string },
    ): Promise<ImageBytes> {
      let image = sharp(bytes, { limitInputPixels: 80_000_000 })
        .rotate()
        .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true });
      image =
        mime === 'image/webp'
          ? image.webp({ quality: 80 })
          : mime === 'image/png'
            ? image.png({ compressionLevel: 9 })
            : image.jpeg({ quality: 82, mozjpeg: true });
      const { data, info } = await image.toBuffer({ resolveWithObject: true });
      const out = mime === 'image/webp' || mime === 'image/png' ? mime : 'image/jpeg';
      return { bytes: data, mime: out, width: info.width, height: info.height };
    },
  };
}
