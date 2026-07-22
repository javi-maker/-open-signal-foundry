# Contributing

Open Signal Foundry treats provenance and reviewability as part of the work,
not as cleanup after it.

## Before opening a change

1. State the decision, question, or failure mode the change addresses.
2. Preserve citations and source context for factual claims.
3. Separate observed evidence from interpretation.
4. Remove credentials, private data, controlled material, and generated output
   that cannot be redistributed.
5. Run `npm run preflight:public`.

## Change shape

- Keep commits coherent and explain why the change exists.
- Prefer a staged import over a single unreviewable archive dump.
- Place durable documentation under `docs/` and link it from the nearest index.
- Keep large binary artifacts outside Git unless there is an explicit storage
  and licensing decision for them.
- Do not weaken build, validation, access, or secret-handling controls to make a
  check pass.

## Pull requests

Summaries should identify the scope, provenance implications, checks performed,
and any material excluded from the public release. Draft pull requests are
appropriate for early review; they are not a substitute for a clean preflight.
