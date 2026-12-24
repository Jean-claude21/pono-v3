import type { SkillFile } from '@pono/contracts';

/** What the API keeps for one picture, and the longest side an agent makes use of. */
const PICTURE_MAX = 1_000_000;
const SIDE_MAX = 2000;

export const base64Of = (blob: Blob): Promise<string> =>
  new Promise((done, wrong) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => wrong(reader.error);
    reader.readAsDataURL(blob);
  });

/** The picture as a file of the skill, made smaller when it is too heavy; null when it is not one. */
export async function pictureFile(chosen: File, folder: string): Promise<SkillFile | null> {
  // One the browser cannot open is not a picture, whatever its name.
  const image = await createImageBitmap(chosen).catch(() => null);
  if (!image) return null;
  const known = /\.(png|jpe?g|webp)$/i.exec(chosen.name);
  const name = chosen.name
    .normalize('NFC')
    .replace(/\.[^.]*$/, '')
    .replace(/[^\p{L}\p{N}._ @+()-]/gu, '-')
    .trim();
  let blob: Blob | null = chosen;
  let end = known?.[1]?.toLowerCase() ?? '';
  if (!known || chosen.size > PICTURE_MAX) {
    end = 'webp';
    blob = null;
    for (const share of [1, 0.7, 0.45]) {
      const scale = Math.min(1, SIDE_MAX / Math.max(image.width, image.height)) * share;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      const made = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, 'image/webp', 0.85),
      );
      // A browser that cannot write WebP answers with another kind.
      if (made?.type === 'image/webp' && made.size <= PICTURE_MAX) {
        blob = made;
        break;
      }
    }
  }
  image.close();
  if (!blob) return null;
  return {
    path: `${folder}${name || 'image'}.${end}`,
    content: await base64Of(blob),
    encoding: 'base64',
  };
}
