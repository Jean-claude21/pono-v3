import { unzipSync } from 'fflate';

/** The largest text of one entry, whatever the caller asks: an archive may lie about its content. */
const ENTRY_MAX = 5_000_000;

/**
 * The entries of a zip the caller wants, by path. Sizes are read before anything is unpacked, so a
 * small archive that unpacks to gigabytes costs nothing.
 */
export function readZip(
  archive: Uint8Array,
  wanted: (path: string, bytes: number) => boolean,
): Map<string, Uint8Array> {
  const found = unzipSync(archive, {
    filter: (entry) =>
      !entry.name.endsWith('/') &&
      entry.originalSize <= ENTRY_MAX &&
      wanted(entry.name, entry.originalSize),
  });
  return new Map(Object.entries(found));
}
