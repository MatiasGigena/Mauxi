# Agent instructions

`npm run check` enforces the mechanical rules (layering, Bend proofs, the laws lock, the generated module, docs links); its failure messages say what to do. What follows is judgment it cannot check.

## Testing

- Never write unit tests after you write code.
- Highly prefer E2E tests as the sole testing mechanism. Use them to verify complex features work. At the end of E2E tests, produce a verifiable and repeatable artifact.
- If you must test a system in isolation, first write down all the ways it could fail, then write the code.

## Bend

- Run `node_modules/.cache/bend/2.0.39/bend/bin/bend guide` before writing Bend (`npm run bend:check` installs it), and `bend base <Name>` to look up the Base library.
- Propose new laws to the user for any rule that must not break.
- Checker pitfalls: a def may only call defs written above it (no mutual recursion), `match` only takes parameters or pattern variables, never a computed value (pass it to a helper), and values are affine, so mark a `Data` parameter `+` to use it twice. In a proof, `?name` prints the current goal.
