import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readYaml } from '@pono/plan';
import type { z } from 'zod';
import { ModelsFile, StepFile, type StepModel } from './domain.ts';

function read<T extends z.ZodType>(schema: T, path: string): z.infer<T> {
  const yaml = readYaml(readFileSync(join(import.meta.dirname, path), 'utf8'));
  if (!yaml.ok) throw new Error(`${path} cannot be read`);
  return schema.parse(yaml.value);
}

/** The steps, in the order of their files. */
export const STEPS: readonly StepFile[] = readdirSync(join(import.meta.dirname, 'catalog'))
  .filter((name) => name.endsWith('.yaml'))
  .sort()
  .map((name) => read(StepFile, `catalog/${name}`));

export const MODELS: readonly StepModel[] = read(ModelsFile, 'models.yaml');

if (!MODELS.some((m) => m.usual)) throw new Error('no usual model');
for (const model of MODELS)
  for (const { id } of STEPS)
    if (!model.levels[id]) throw new Error(`model ${model.id}: no level for ${id}`);
