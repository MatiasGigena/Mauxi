# Agent-facing text inventory

Taken at `9c87d1f`, before this audit. No skills, `.cursor/` rules or `.claude/` settings exist in the repository.

| File | Bytes | Audience | Verdict |
| --- | --- | --- | --- |
| `CLAUDE.md` | 11 | Agents (`@AGENTS.md`) | Keep: the only entry point Claude Code loads |
| `AGENTS.md` | 1588 | Agents | Classified claim by claim below |
| `CONTRIBUTING.md` | 1897 | Contributors and agents | Classified below |
| `docs/bend.md` | 3213 | Architecture | Classified below |
| `docs/development.md` | 8727 | Contributors | Commands, suites, ports and output handling for people; its `npm run` references are now checked |
| `fixtures/next/AGENTS.md`, `fixtures/next/CLAUDE.md` | 679, 11 | Agents in the fixture | Out of scope: `next dev` writes and re-adds them |
| `tools/oxlint/anti-slop/UPSTREAM.md`, `…/vendor/eslint-stylistic/UPSTREAM.md` | 548, 3401 | Provenance | Keep: license records; `docs:check` now requires a `LICENSE` beside each |
| `README.md`, `SECURITY.md`, `docs/{audit,workspace,agent,changes-and-recovery,usage,acceptance,real-project-acceptance}.md` | 5406, 1859, 38237, 19239, 5807, 18298, 14744, 12088, 5609 | Users and release reviewers | Out of scope: product documentation, not instructions. Links and anchors are now checked (one dead anchor found and fixed) |

## Claims

R = restates code, types or tool behavior (delete). E = mechanically enforceable (convert, then delete). J = judgment (keep only if the ablation says it earns its place).

### `AGENTS.md`

| Claim | Class | Now |
| --- | --- | --- |
| Never write unit tests after you write code | J | Ablation (A only) |
| Highly prefer E2E tests; end with a verifiable, repeatable artifact | J | Ablation (A only) |
| First write down the ways an isolated system could fail, then write the code | J | Ablation (A only) |
| Selection rules live in `bend/selection.bend`; `LAWS.bend` states them, `PROOF.bend` proves them | R | Each file's header says so |
| `law x` is proven by `def Laws.x` | R | `PROOF.bend` follows it; Bend fails a law without a proof (exit 1, "TODO found") |
| Install Bend with `curl … \| sh` into `~/.bend/bin` | E | `scripts/bend.ts` downloads a checksum-pinned 2.0.39; the installer now ships 2.0.40, which builds a different module |
| Run `bend guide`; look things up with `bend base <Name>` | J | Ablation (A, B). `bend --help` also says to read the guide |
| After editing `.bend`, run `bend:proof` (must print ALL PROOFS CHECK) and `bend:build` | E | `npm run bend:check` in `npm run check` and CI |
| Never hand-edit the generated module | E | `bend:check` rebuilds and compares |
| `LAWS.bend` is human-owned; never edit, weaken or delete a law | E | `bend/LAWS.sha256` lock in `bend:check`, and CODEOWNERS |
| Propose new laws for rules that must not break | J | Ablation (A, B) |
| Only pure defs are callable from TypeScript | R | The generator exports only non-IO defs; `bend:check` fails on a declared-but-missing export |
| Lists, `Bool`, strings and `Nat` cross as … | R | `selection.d.mts` types every call |
| Checker pitfalls: defs above callers, `match` on parameters only, affine values and `+`, `?name` | J | Ablation (A, B). The checker rejects each; the text only saves time |

### `CONTRIBUTING.md`

| Claim | Class | Now |
| --- | --- | --- |
| `npm ci`, `npm run dev`, Linux and Node 22 | J (onboarding) | Kept |
| Run `npm run check` before a pull request | E | CI runs it |
| Run touched E2E suites one at a time (shared ports) | J | Kept |
| Prefer E2E to unit tests | J | Kept for people; the agent copy is in the ablation |
| Do not commit generated output | E | `.gitignore` already covers every listed path; deleted |
| Do not commit content you may not redistribute | J | Kept |
| Keep the layering presentation → application → infrastructure | E | Lint (`no-restricted-imports`), deleted |
| Conventional Commits | E | `scripts/check-commits.ts` in CI; one line kept so people know before pushing |
| Bend paragraph (duplicate of `AGENTS.md`) | E/R | Replaced by one pointer to `bend:check` |
| Vendored code keeps a license and `UPSTREAM.md` | E/J | LICENSE checked; recording deviations stays J |

### `docs/bend.md`

| Claim | Class | Now |
| --- | --- | --- |
| Bend 2.0.39, install with curl | E | Pinned script; text updated |
| What lives in Bend and why | J (architecture) | Kept |
| The list of eight laws | R | Restated `LAWS.bend`'s comments; deleted |
| Planted bugs fail the proof | R | Kept as one sentence (re-verified for over-marking) |
| `-o` exports, value representations, bundling | R | Deleted; `.d.mts` and `bend:check` cover it |
| JS recursion depth grows with list length | J | Kept |
| Why the rest stays TypeScript; where else Bend fits | J | Kept |
| Commands | R | Kept, with `bend:check` added |
