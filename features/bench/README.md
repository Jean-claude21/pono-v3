# bench

The quality bench (spec 024, D-039): proves that a change to the skills does not make the
agent's applications worse.

- `references/*.yaml`: the reference applications, as data checked by `Reference`: an id, a
  name, the request given to the agent, its criteria and the pages to photograph.
- A pass makes one entry per reference: the administrator's bench project `bench-<id>` (the
  application starter) is created or resumed and the request launched as a spec.
- The verifier's captures are kept; a blind judge (a separate session, no tools) scores them on
  design, clarity, fidelity and phone, beside the last judged pass under letters A/B drawn at
  random. Pono gives the letters back, keeps the scores and says « going down » when the new
  version loses a point or more, or when the judge prefers the previous one.
- Only the last judged pass of a reference keeps its captures. The bench spec is abandoned after
  judgement, so each pass starts from the starter again.
- The skills' fingerprint is SHA-256 of their files. With `PONO_BENCH=auto`, a server starting
  on a fingerprint no pass was made on starts one by itself; never on a timer.
- Routes, administrator only: `GET /v1/admin/bench`, `POST /v1/admin/bench`,
  `GET /v1/admin/bench/captures/:entry/:position`.
