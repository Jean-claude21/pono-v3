import * as m from '@/paraglide/messages.js';
import { CopyLine } from '@/shell/CopyLine.tsx';

/** A project without a phase: the words that make the assistant frame it (spec 061). */
export function FrameFirst({ slug }: Readonly<{ slug: string }>) {
  return (
    <>
      <p className="rm-note">{m.roadmap_frame_note()}</p>
      <CopyLine text={m.roadmap_frame_say({ project: slug })} label={m.roadmap_frame_label()} />
    </>
  );
}
