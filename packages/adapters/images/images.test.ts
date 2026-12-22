import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { sharpCodec } from './codec.ts';
import { privateAddress } from '@pono/platform';
import { publicFetch } from './fetch.ts';

describe('the images adapters (018b)', () => {
  it('reduces a photo, turns it upright and drops its metadata, GPS included (C2)', async () => {
    const original = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: '#c08040' },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .withExifMerge({ IFD0: { Make: 'Phone' }, IFD3: { GPSLatitudeRef: 'N' } })
      .toBuffer();
    expect((await sharp(original).metadata()).exif).toBeDefined();
    const reduced = await sharpCodec().reduce(original, { maxWidth: 2000, mime: 'image/jpeg' });
    const meta = await sharp(reduced.bytes).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.format).toBe('jpeg');
    // Orientation 6 (turned a quarter): upright, then at most 2000 px wide.
    expect([reduced.width, reduced.height]).toEqual([1333, 2000]);
    const webp = await sharpCodec().reduce(original, { maxWidth: 320, mime: 'image/webp' });
    expect(webp).toMatchObject({ mime: 'image/webp', width: 213, height: 320 });
    await expect(
      sharpCodec().reduce(Buffer.from('<html>'), { maxWidth: 10, mime: 'image/jpeg' }),
    ).rejects.toThrow();
  });

  it('never fetches a private, local or reserved address (C2)', async () => {
    for (const ip of [
      '127.0.0.1',
      '10.1.2.3',
      '172.20.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      'fd00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
    ])
      expect(privateAddress(ip), ip).toBe(true);
    for (const ip of ['93.184.216.34', '2606:4700::1111'])
      expect(privateAddress(ip), ip).toBe(false);
    for (const url of [
      'http://example.org/a.jpg',
      'https://127.0.0.1/a.jpg',
      'https://localhost/a.jpg',
      'https://user:pass@example.org/a.jpg',
      'https://[::1]/a.jpg',
    ])
      await expect(publicFetch(url, 1000), url).rejects.toThrow('address_refused');
  });
});
