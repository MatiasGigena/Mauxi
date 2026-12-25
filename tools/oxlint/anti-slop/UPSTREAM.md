# anti-slop provenance

- Source: https://github.com/dmmulroy/anti-slop
- Commit: 13909c9e07590f5a85d93c62712259fe14a883f7 (2026-10-13)
- Copied from: `skills/install-anti-slop/assets/anti-slop/` (upstream `src/` minus `*.test.ts`)
- Installed at: `tools/oxlint/anti-slop/` (generic plugin `index.ts`)
- Oxlint: `oxlint` and `@oxlint/plugins` pinned to 1.88.0
- License: MIT, kept verbatim in `LICENSE` beside this file
- Local deviations:
  - `effect/` (the opt-in Effect plugin) is left out: Mauxi does not use Effect.
  - `shared/dictionary-types.ts` keeps each type argument with the scope it was written in, as `shared/type-alias-resolution.ts` does. Upstream overflows the stack on `Box<T | null>` inside an alias with its own `T`, and misreads swapped type arguments.
  - `rules/require-safety-comment-for-type-assertion.ts` also stops at conditions, loops, `switch` and function declarations. Upstream accepts an unrelated comment above the enclosing function for an assertion in an `if` condition.
