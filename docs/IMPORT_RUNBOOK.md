# Public Archive Import Runbook

This runbook is the control boundary for the larger Open Signal Foundry push.
The objective is not merely to upload the archive. It is to create a public
history that is inspectable, reversible, and free of material that should never
cross the boundary.

## Recommended course of action

Use staged cohorts. A single flat push is faster only until the first secret,
oversized object, broken reference, or provenance dispute is discovered. A
full rewrite into a new taxonomy before import is cleaner in theory but delays
feedback and can erase useful history. Staged cohorts preserve momentum while
keeping each boundary reviewable.

## Phase 0 — Freeze and inventory

- Preserve an untouched local or encrypted backup of the source archive.
- Record source roots, file counts, byte counts, formats, and existing Git
  histories.
- Identify generated output, caches, dependencies, duplicates, and binaries.
- Mark private, personal, licensed, controlled, or uncertain material as
  excluded until reviewed.

Exit condition: every source root has an owner and an initial disposition.

## Phase 1 — Normalize the receiving structure

Create or confirm top-level boundaries before adding content:

```text
research/       Source-backed notes, papers, and investigations
systems/        Architecture, specifications, and interfaces
prototypes/     Runnable experiments and demonstrations
evaluations/    Test cases, metrics, and validation harnesses
docs/           Repository-wide guides and release records
archive/        Preserved historical material approved for public release
```

Do not create empty directories solely to imply work that has not been cleared.

## Phase 2 — Preflight each cohort

For every candidate batch:

1. Copy the cohort into a named working branch.
2. Review filenames and paths for personal or operational detail.
3. Confirm redistribution rights for every third-party source and asset.
4. Remove caches, dependencies, build output, raw exports, and duplicate files.
5. Run `npm run preflight:public` from the repository root.
6. Inspect the complete staged diff and file-size distribution.
7. Commit the cohort with its source, scope, exclusions, and known gaps.

The repository preflight refuses common credential filenames, suspected
high-confidence secret patterns, and individual files at or above 95 MiB. It
does not replace human review or dedicated secret-history scanning.

## Phase 3 — Import order

Move cohorts in this order unless a dependency requires otherwise:

1. Repository indexes, glossaries, and provenance records
2. Stable research notes and public references
3. System architecture and specifications
4. Small runnable prototypes with their tests
5. Evaluation harnesses and representative fixtures
6. Approved historical material
7. Large media or datasets through an explicitly chosen external store

Each cohort should leave the default branch understandable and usable.

## Phase 4 — Verify the public mirror

- Confirm the pushed commit hash matches the locally approved commit.
- Confirm CI completes on the public remote.
- Check links, case-sensitive paths, and rendered Markdown from GitHub.
- Sample cloned installation and build behavior from a clean directory.
- Record exclusions and unresolved items in the release notes.

## Stop conditions

Stop the push when any of the following occurs:

- A credential, private key, personal record, or controlled source is detected.
- A file's origin or redistribution rights are uncertain.
- A cohort depends on an unpublished private path or service.
- Git history contains material that deletion in the latest commit would not
  remove.
- CI or production artifact validation fails.

Resolve the condition in the working branch. Do not rewrite or force-push the
public default branch without a separately reviewed recovery plan.
