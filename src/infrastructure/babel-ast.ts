import type { Node } from "@babel/types";
import { Type } from "typebox";
import { Check } from "typebox/schema";

const AstNode = Type.Object({ type: Type.String() });

function isAstNode(value: unknown): value is Node {
  return Check(AstNode, value);
}

/** Yields a syntax tree's nodes, starting with the root. */
export function* astNodes(root: Node): Generator<Node> {
  const pending = [root];

  while (pending.length) {
    const node = pending.pop()!;
    yield node;

    for (const value of Object.values(node)) {
      for (const child of Array.isArray(value) ? value : [value]) {
        if (isAstNode(child)) pending.push(child);
      }
    }
  }
}
