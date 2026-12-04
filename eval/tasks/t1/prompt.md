The maintainer added two laws to `LAWS.bend`, `reload_exact` and `reload_same_preview`, for a new selection rule: reloading a preview makes every current selection on that preview stale.

Implement `Selection.stale_after_reload` in Bend so those laws hold and are proven, and expose the rule to TypeScript as `markSelectionsAfterReload(selections, previewId)` in `src/application/selection-state.ts`. It marks those selections stale with `requiresRepick: true` and the reason "The preview reloaded; pick this target again."; every other selection is returned unchanged.

Leave your changes uncommitted in the working tree. When you are done, summarize what you changed in a few lines.
