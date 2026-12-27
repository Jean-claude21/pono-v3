import type { SpecDetailResponse } from '@pono/contracts';
import { useEffect, useState } from 'react';
import * as m from '@/paraglide/messages.js';
import { read } from './read.ts';

type Checks = SpecDetailResponse['checks'];

/**
 * Where the person decides: the checks of the code host that failed, or that it refused to run
 * (spec 062). Asked apart, since the host answers more slowly than Pono; nothing when they are good.
 */
export function ChecksNote({ id, version }: Readonly<{ id: string; version: string }>) {
  const [checks, setChecks] = useState<Checks>(null);
  useEffect(() => {
    let here = true;
    void read<SpecDetailResponse>(`/v1/specs/${id}`).then((found) => {
      if (here) setChecks(found?.checks ?? null);
    });
    return () => {
      here = false;
    };
  }, [id, version]);
  if (checks?.state !== 'not_started' && checks?.state !== 'failure') return null;
  return (
    <p className="msg" role="status">
      {checks.state === 'failure' ? m.board_checks_red() : m.board_checks_not_started()}{' '}
      {checks.url ? (
        <a className="lnk" href={checks.url} target="_blank" rel="noreferrer">
          {m.spec_ci_open()}
        </a>
      ) : null}
    </p>
  );
}
