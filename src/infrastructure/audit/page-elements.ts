import type { AuditElement } from "../../application/audit-contract";

/**
 * Describes elements the same way for every in-page check, so their findings group under the same selectors.
 *
 * It runs inside the audited page and is serialized with Function.prototype.toString, so it must stay
 * self-contained: no imports, no module-level values, no helpers declared outside this function.
 */
export function elementTools() {
  const clip = (value: string, limit: number) => value.length <= limit ? value : value.slice(0, limit - 1) + "…";
  const round = (value: number) => Math.round(value * 10) / 10;
  const sensitive = "input,textarea,select,[contenteditable]";

  const labelOf = (element: Element) => {
    const aria = element.getAttribute("aria-label") ?? element.getAttribute("title") ?? element.getAttribute("alt");

    if (aria) return clip(aria.trim(), 160);

    if (element.matches(sensitive)) return `[${element.tagName.toLowerCase()}]`;
    const value = (element.textContent ?? "").replace(/\s+/g, " ").trim();

    return clip(value || element.tagName.toLowerCase(), 160);
  };

  /** A readable selector that resolves to this element first: same-class siblings get :nth-of-type, and longer paths are tried when the short one is ambiguous. */
  const selectorOf = (element: Element) => {
    const resolves = (selector: string) => { try { return selector.length <= 1_024 && document.querySelector(selector) === element; } catch { return false; } };
    const testId = element.getAttribute("data-testid");
    const byTestId = testId && testId.length <= 200 ? `[data-testid=${JSON.stringify(testId)}]` : "";

    if (byTestId && resolves(byTestId)) return byTestId;
    // readable stops at the nearest usable id; exact numbers every step up to body.
    const readable: string[] = [];
    const exact: string[] = [];
    let anchored = false;

    for (let current: Element | null = element; current && current !== document.documentElement; current = current.parentElement) {
      if (!anchored && current.id && /^[A-Za-z][\w-]{0,80}$/.test(current.id)) { readable.unshift(`#${current.id}`); anchored = true; }

      const tag = current.tagName.toLowerCase();
      const classes = [...current.classList].filter((name) => /^[A-Za-z_][\w-]{0,40}$/.test(name) && !/^(?:css|sc|jsx|svelte|astro)-/.test(name)).slice(0, 2);
      const peers = current.parentElement ? [...current.parentElement.children].filter((peer) => peer.tagName === current!.tagName) : [];
      const nth = peers.length > 1 ? `:nth-of-type(${peers.indexOf(current) + 1})` : "";
      const twins = !classes.length || peers.some((peer) => peer !== current && classes.every((name) => peer.classList.contains(name)));

      if (!anchored) readable.unshift(tag + classes.map((name) => `.${name}`).join("") + (twins ? nth : ""));
      exact.unshift(tag + nth);

      if (current === document.body) break;
    }

    for (const candidate of [readable.slice(-5).join(" > "), readable.join(" > "), exact.join(" > ")]) if (resolves(candidate)) return candidate;

    return clip(byTestId || readable.slice(-5).join(" > "), 1_024);
  };

  /**
   * React development builds keep the JSX call stack and the owner (the component that wrote the JSX) on each fiber; use them
   * as an unverified source hint. Server Component owners (Next.js App Router) are plain objects with a name and a stack.
   */
  const sourceOf = (element: Element): AuditElement["source"] => {
    interface Named { name?: string; displayName?: string }

    interface DebugNode { type?: (Named & { render?: Named }) | string | null; name?: unknown; _debugStack?: { stack?: string }; debugStack?: { stack?: string }; _debugOwner?: DebugNode | null; owner?: DebugNode | null }

    const fileOf = (stack: string) => {
      for (const frame of stack.split("\n").slice(1, 12)) {
        // Server Component frames are replayed as about://React/Server/<url>, and webpack URLs contain "(layer)" parentheses.
        const match = /((?:(?:about|rsc):\/\/React\/[\w-]+\/)?(?:https?|file|webpack-internal):\/\/\/?.+?|\[project\].+?):(\d+):\d+\)?\s*$/.exec(frame);

        if (!match) continue;
        let path = match[1].replace(/^(?:about|rsc):\/\/React\/[\w-]+\//, "");

        // Bundled chunks (Next's _next/static and .next/server, Turbopack's hashed chunk names) do not name a project file.
        if (/node_modules|react[-_]dom|react_jsx|jsx-dev-runtime|\/@vite\/|\/\.vite\/|next\/dist|\/_next\/|\/\.next\//.test(path)) continue;
        path = path.replace(/^\[project\]\//, "").replace(/^webpack-internal:\/\/\/(?:\([^)]*\)\/)?\.?\/?/, "").replace(/^file:\/\//, "").replace(/^https?:\/\/[^/]+\//, "").replace(/\?.*$/, "");

        // Dev-server stack lines refer to transformed code, so only the file is kept as a hint.
        if (!/\.(?:[jt]sx?|mdx?)$/.test(path)) continue;

        // webpack does not escape a literal "%" in a file name.
        try { return clip(decodeURIComponent(path), 1_024); } catch { return clip(path, 1_024); }
      }

      return null;
    };

    const nameOf = (owner: DebugNode | null | undefined) => {
      if (!owner) return null;
      const type: Named | undefined = owner.type instanceof Function ? owner.type : owner.type instanceof Object ? owner.type.render : undefined;

      return clip(String(type?.displayName || type?.name || owner.name || ""), 256) || null;
    };

    let node: DebugNode | null | undefined = Object.entries(element).find(([name]) => name.startsWith("__reactFiber$"))?.[1];

    if (!node) return null;
    let component: string | null = null;

    // Follow owners: each node's stack is its JSX call site inside its owner, so file and component stay paired.
    for (let depth = 0; node && depth < 30; depth++) {
      const owner: DebugNode | null | undefined = node._debugOwner ?? node.owner;
      const name = nameOf(owner);
      component ??= name;
      const file = fileOf(String(node._debugStack?.stack ?? node.debugStack?.stack ?? ""));

      if (file) return { component: name ?? component, file, line: null };
      node = owner;
    }

    return component ? { component, file: null, line: null } : null;
  };

  return { clip, round, sensitive, labelOf, selectorOf, sourceOf };
}

export type ElementTools = ReturnType<typeof elementTools>;
