import sharp from 'sharp';

const MODEL = '@cf/black-forest-labs/flux-1-schnell';

/**
 * Cloudflare Workers AI (spec 018b): FLUX.1 [schnell], with Pono's own token limited to Workers AI.
 * The model makes a square image; landscape and portrait are cut from its centre.
 */
export function workersAiGenerator(config: { accountId: string; token: string }) {
  return {
    model: 'FLUX.1 schnell',
    async generate(prompt: string, shape: 'landscape' | 'portrait' | 'square'): Promise<Buffer> {
      const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/ai/run/${MODEL}`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${config.token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ prompt, steps: 6 }),
          signal: AbortSignal.timeout(90_000),
        },
      );
      if (!response.ok) throw new Error(`generation: ${response.status}`);
      const body = (await response.json()) as { result?: { image?: string } };
      if (!body.result?.image) throw new Error('generation: no image');
      const square = Buffer.from(body.result.image, 'base64');
      if (shape === 'square') return square;
      const size =
        shape === 'landscape' ? { width: 1024, height: 640 } : { width: 768, height: 1024 };
      return sharp(square)
        .resize({ ...size, fit: 'cover', position: 'centre' })
        .jpeg({ quality: 90 })
        .toBuffer();
    },
  };
}
