# Workspace guide

## Open and close a project

Mauxi opens one local project at a time. **Open Project** statically inspects manifests, lockfiles, workspace declarations, scripts, and Git status without evaluating project configuration. The folder picker starts at the last successfully inspected project folder, remembered across restarts. It falls back to your home folder when no location is saved or the saved folder is no longer accessible. Cancelling leaves the saved location unchanged.

1. The setup screen names the project, its folder, framework and exact command. Use **Configure** to see the package manager and preview address, and choose the intended app/script when discovery finds several candidates. **Application and script** is an inline command-only selector; the menu shows each full command without project-name prefixes. Folder paths remain available in option tooltips and accessible labels to distinguish identical commands. Arrow keys, Home/End and typing navigate; Enter selects, Escape dismisses the menu first, and Tab moves on. Technical details fade out in 90ms while the menu is open and fade/rise back in 160ms when it closes, without a layout shift. Keyboard and reduced-motion changes are instant. A single available command remains visible but cannot be changed.
2. Use **Review** under **Changes to your project** to inspect the proposed file changes. Opening a file focuses its diff; additions are green, removals red. Escape returns to the file list, then to the setup overview.
3. Install missing project dependencies yourself; Mauxi does not install them during setup.
4. Choose **Start project**. Direct Vite/Next scripts receive a session-only port argument; if their usual port is occupied, Mauxi chooses a free port and leaves the existing server alone. Mauxi waits for Vite to serve the instrumented HTML after configuration reload. If the server fails to start, the setup screen shows the end of its output.
5. Wait for both preview bridges, not just HTTP readiness.
6. Click the Mauxi logo in the top-left corner → **Close project**, or quit to stop the process group Mauxi started and remove its unchanged temporary integration.

Configure and Review keep their action icons visible and reveal their labels on row hover or keyboard focus, without a filled background. Labels stay visible while expanded and on touch devices; keyboard reveals are instant, and reduced motion removes the small horizontal movement.

**Choose another project** reopens Electron’s native folder dialog. Cancelling preserves the current project and selected script. There is no browser upload or prototype picker. Configure, Review and file disclosures expand inline with reversible motion; keyboard activation is immediate and reduced motion uses a short fade. Each new setup view enters with a subtle 280ms sequence (logo first, then heading, options, actions; 200ms fade-and-rise with 20ms staggering), without replaying on plan changes or cancelled selection. Reduced motion uses a simultaneous 120ms fade.

Saved setup only preselects a later confirmation; it does not automatically rerun commands. Temporary integration is journaled before mutation. Cleanup preserves changed files, unrelated dirty/untracked work, and the Git index. Unfinished setup/cleanup is retried on next launch, and conflicting artifacts are surfaced rather than overwritten. Unfinished journals are never automatically evicted; 64 unfinished valid journals block new setup. A journal that cannot be read is named in the startup warning and blocks new setup until you repair or remove it; other projects are still recovered.

Previews opened through the app start at `/`. Previously saved routes or `mauxi.startPath` metadata do not change the starting route selected by the setup screen.

For an owned Next.js session, a temporary config wrapper adds the local development origin and redirects build output and TypeScript configuration into `.mauxi/runtime/`. Vite's dependency cache is isolated there too. The original config expression stays editable and its production behavior is unchanged. On close, Mauxi stops the owned process group before removing the wrapper, hooks and private cache; existing `.next` and dependency caches are preserved.

Next.js attachment is disabled because an external server's cache cannot be isolated reliably after it has started. A detected Next development server in the same project must be closed before import; Mauxi will not stop it or delete its cache. Unsupported compound scripts cannot automatically change ports.

Next-generated `next-env.d.ts` changes are reconciled against the pre-session content and the installed Next generator's expected output. Independent user edits survive. Overlapping edits, moved files and changed ownership remain explicit recovery conflicts; Mauxi never resets the repository. Next's own block in `AGENTS.md` stays as the project has it: Mauxi turns `agentRules` off for the session only when the file has no such block, so Next does not add one. A durable launcher receipt records the Linux process identity before starting the dev command, allowing restart recovery to stop that exact group before cleaning its private cache. Unknown surviving descendants are reported, not killed by port. The `.mauxi/runtime/` directory is reserved for disposable session output; application source and user assets must stay outside it.

### Supported setup

- React + Vite with one unambiguous static `plugins` array in `vite.config.ts`, `.mts`, `.js`, or `.mjs`.
- Next.js 15.3+ using `instrumentation-client`, including Webpack and Turbopack. Mauxi adds a marked development-only import or an owned temporary client file and a reversible wrapper around a single default export or `module.exports` assignment in `next.config`. Ambiguous exports are rejected.
- npm, pnpm, and Yarn scripts with dependencies already installed. The packaged app looks in `PATH` and common Linux user installation locations without executing shell profiles.
- Loopback HTTP origins. Unsupported or ambiguous setups are rejected before mutation; occupied ports are not taken over.

The preview bridge is development-only. Project pages receive no Node, Electron preload, filesystem, or provider-credential API. Only embedding response headers are adapted for the two authorized previews, as described below; other CSP restrictions, third-party cookies and external OAuth flows can still prevent integration. Desktop and mobile share browser storage within a workspace; separate workspaces have separate persistent partitions.

## Appearance

Mauxi opens in dark mode. Switch with the sun/moon button in the top-right corner of the launch screen, or **Light mode** / **Dark mode** in the Mauxi logo menu. The choice is remembered across restarts. Previews always show the page as the project renders it; the theme only changes Mauxi's own chrome.

## Canvas and previews

- **Move:** drag an artboard header, or use its keyboard move handle with arrows (Shift for larger steps).
- **Pan:** drag empty canvas or a passive preview; hold **Space** to pan temporarily over an active preview. Wheel on the canvas pans; Ctrl+wheel zooms around the pointer. Click a preview to interact, Escape to return to canvas navigation. Ordinary page scrolling remains independent.
- **One column:** the top bar, the chat dock, the floating bars (snapshots offer, peek bar, notices) and every automatic camera fit share the same left and right edges, 1.25 rem from the window and, with the audit panel open, from the panel (0.75 rem at phone widths, up to 640 px); the audit panel keeps the same 1.25 rem from the window's edges; on screens wider than 70 rem the column stays centred. Every automatic fit (opening, focus, **Show at**, handoff, the audit overview) fills the column below the top bar and above the chat, keeping at least 40 px from each (24 px on phones), so no preview header ever sits under them. The vertical rhythm is even: the space the content leaves is split equally above and below it, and while the **Snapshots ready** offer is up, the previews glide down so the top bar, the offer, the previews and the chat sit equally apart (they glide back when you dismiss it, unless you moved the camera). With the snapshots shown, the sheet sits as far below the live previews as the whole sits from the top bar and the chat. Previews that fill the column's width line up edge to edge (their frames' left side included) with the top bar above them and the chat below; content limited by the height is centred on the same axis, and content that cannot fit even at the smallest automatic zoom hangs from the top.
- **Top bar:** every control (the logo, the width scope once there are audit results, **Responsive audit**, the zoom and **Fit everything in view**) is a 3 rem pill on one centre line, 1 rem from its neighbours (0.75 rem on phones); the logo sits in a round pill like the fit button.
- **Live previews** are closed frames: header, page, and a 10 px border on the left and below (the chin) whose corners round like the header's top ones; the header widens over the left side. The frame carries the elevation and the teal ring.
- **Zoom:** 10–200% via the floating zoom control or Ctrl+wheel. Fresh workspaces fit both boards automatically; agent handoff refits both without discarding positions or viewport settings. There are no separate Fit/Reset buttons.
- **Viewports:** initially desktop 1440×900 and mobile 390×844 CSS pixels. **Actions → Viewport** changes iframe dimensions, within 240–3840 wide and 240–2160 high. Camera zoom does not change responsive breakpoints.
- **Focus:** fits one board and hides, rather than remounts, the other. Unfocus restores the previous camera and positions. Page state survives.
- **Chat:** stays anchored over the canvas and grows with the draft/latest response up to its height cap. Clicking the canvas minimizes the exchange; clicking chat restores it. There is no manual resize separator.
- **Actions:** select/focus, reload, viewport, screenshot, route copy, and **Link preview routes**. They open in a menu beside the preview's **…** button; Escape or a click elsewhere closes it, and an agent approval request opens above it. No diagnostic panel. Screenshot capture requires Electron and the entire preview to be visible; it captures presentation-space pixels, not a zoom-independent native-size export. Capture paths are temporary (24-hour expiry, possibly earlier under capacity pressure); copy files elsewhere for permanent exports. Element-selection PNGs are discarded after accepted submission/removal, while submitted images remain in conversation history. See [capture retention](usage.md#automatic-screenshot-cleanup).

Layout, viewport sizes, focus restore state, and route-link preference are saved with the workspace. Live element handles and preview generations are not persisted.

## Responsive audit panel

The **Responsive audit** button at the top right opens the audit panel, docked on the right (it shows the bug count after a run). In a window at least 1100 px wide the panel also opens whenever an audit report arrives, including runs started by the agent. **Hide audit panel** collapses it, and it collapses automatically when the window becomes narrower than that; the topbar button opens it again. While open, the topbar and chat sit beside it. The canvas audits the Desktop preview's route as soon as it is ready, which opens the panel if there is room. That first audit runs in the panel only: the canvas keeps showing just the two live previews, settled into the space beside the panel. When it finishes, a small **Snapshots ready** card drops in under the top bar with the number of snapshots and bugs; **Show snapshots** puts the audit sheet below the previews and pulls the camera back to fit them all, and **×** dismisses it (see [the audit matrix](audit.md#the-audit-matrix-on-the-canvas)). Selecting a finding, a **Seen at** chip, **Re-run**, a run the agent starts, opening a site page or **Fit everything in view** also show the snapshots; once shown they stay for the rest of the session, and later runs form their tiles on the canvas as they are measured. The canvas zooms out as far as 5% for this overview, while automatic fits of the live previews stop at 25%. See [responsive audit](audit.md) for what is measured.

**Audit site** beside **Re-run** finds the pages linked from the Desktop preview's route, lists them with checkboxes, and audits the checked ones one after another; Stop ends the batch. The panel then shows an **All pages** summary with each page's bugs, the widths where they were measured, and what is left to review. Opening a page replaces the snapshot row with that page's snapshots and shows its findings; **All pages** returns to the summary, and **Re-run** re-audits the open page. Discovery follows the same route policy as [route linking](#routes): authentication, API, action and callback links are never opened. See [audit several pages](audit.md#audit-several-pages).

## Routes

Linked routes mirror a supported same-origin **URL navigation**, not clicks, submissions, scrolling, or `history.state`. Authentication/API/action/callback paths and sensitive query/hash keys are conservatively excluded. Form-originated navigation is excluded too. Turn off **Actions → Link preview routes** in either preview to stop synchronization; **Actions → Copy route** remains available for supported routes.

A mirrored navigation can reset the peer's page state and issue a GET request. Mauxi cannot infer arbitrary custom side-effectful GET endpoints: unlink for those flows. External navigation is restricted to approved project origins, and a page without a responding bridge cannot be selected.

For the two previews of an approved local project, Mauxi adapts response headers that prevent embedding: it replaces CSP `frame-ancestors` with the Mauxi shell origin and removes `X-Frame-Options`. Other CSP directives remain enforced. This applies only inside the active workspace window; nested frames, other windows, subresources and other origins keep their original headers. Closing the workspace ends the exception. Project configuration and production responses are unchanged. A project's other restrictions, such as blocking the bridge script, can still prevent integration.

## Select elements

**Select** enables hit testing without activating the page beneath it. **Up/Down** moves to the DOM parent/child; **[ / ]** cycles overlapping targets; **Enter** attaches the target; **Escape** exits. DOM ancestry and React ownership are shown separately.

Desktop/mobile picks accumulate as distinct removable attachments, with bounded/redacted DOM, styles, route, viewport, source hints, and clipped screenshot context. Source hints are verified against canonical project paths, an unambiguous parsed JSX match inside the selected test-ID anchor, and a file fingerprint; ambiguous or dependency-only locations are not presented as verified application source.

Selections retain rendered-instance identity through safe reorders, but remounts, navigation, document replacement, and source changes can make them stale. Every send revalidates the attachments; failed preflight preserves the draft. Historical crops remain inspectable but never authorize a replacement element. Text-only models reject captured image context rather than silently ignoring it.

Canvas/WebGL pixels and cross-origin child-frame contents are unsupported; pseudo-elements resolve to their owning DOM element. Form values are redacted from textual context, but **screenshots can still contain private information**.

## Give the agent preview control

1. Choose **Give agent control** (the scan icon beside Send in chat). Mauxi fits both existing previews without remounting them and blocks human pointer/keyboard input into the frames; chat remains reachable.
2. Inspection and capture operate on those same visible frames. Every interaction, including hover, typing, scroll, and navigation, needs an exact **Approve once** decision within 60 seconds; after that the action fails and control returns to you. Browser approvals appear at the top right without a backdrop or focus trap, so chat and the previews stay visible while you decide; command approvals remain modal. Target identity, label, and geometry are checked again at dispatch.
3. **Take back control** (the hand icon in chat, or **Take back** in the small **Agent has control** pill under the top bar) cancels pending approvals and queued actions. Already-dispatched bounded work drains before input is returned. **Stop** also aborts the agent, not the project's unrelated dev server.
4. The agent reports actual checks and remaining desktop/mobile limitations in its response. Observations and PNG tool results remain in native session history; there is no separate Checks popover. A dispatched action is not proof of a successful user journey.

Route linking is paused on handoff and stays paused after return; no notice says so (the **Agent has control** pill's tooltip does). Approve each preview's navigation separately; navigation invalidates control and requires a new handoff. You can explicitly re-enable ordinary route linking afterward with **Actions → Link preview routes**. Sent HTTP effects cannot be rolled back.

### Verification limits

- Use development/test accounts: localhost projects can call production backends.
- Browser operations use bounded host-authored capabilities, not arbitrary agent JavaScript, selectors, cookie/storage reads, or nested-frame automation.
- Captures reject hidden, clipped, overlay-obscured, or changing geometry instead of substituting an offscreen browser.
- Click/type/hover use synthetic events; native trusted-event and OS input fidelity are not guaranteed. Password, file, and hidden-field typing are unsupported.
- Console observations include at most 40 entries of 1,200 characters from the connected document. An empty log does not prove an error-free page.
- Each run permits 24 browser calls, 4 screenshots, 4 `responsive_audit` runs, 40 model turns, and a five-minute deadline, including any provider retries (at most one per failed model call). Images are capped at 5 MiB/1,600 pixels wide; DOM inspection visits at most 2,000 elements and returns 80 entries. These are execution bounds, not an exact spending cap.
- Stale documents, replaced nodes, foreign identities, denied actions, errors, Stop, and disconnect revoke control. Loss of the shell heartbeat also stops an active agent.
- Harmless model mistakes do not end verification: when the model sends malformed arguments to a non-browser tool (for example a misspelled `workspace_edit` field or an empty `workspace_search` query), nothing runs, the model receives the validation error and can retry, and preview control is kept. Malformed `browser_action` calls, failed browser actions, commands, and checkpointed writes still revoke control.
- A streaming model call that sends no data for 90 seconds (bare keep-alives do not count) is cut off as a timed-out provider error. Like other transient provider errors (HTTP 5xx, rate limits, dropped connections), it gets one automatic retry; control is kept and the failed attempt is hidden while the retry runs. Only a failure that remains after the retry ends the run, with the provider's reason (for example "The model stopped sending data for 90 seconds (timed out).").
- When the turn limit or deadline stops a run, chat shows the reason instead of a raw abort, for example "Stopped: the request reached its 40-turn limit; partial changes were kept for review."

Desktop emulation does not establish real-device behavior, general internet automation, third-party frame support, or real-model fix quality. Review the result yourself, including accessibility and any remote effects.

For live edits and disk recovery, see [Changes, approvals, and recovery](changes-and-recovery.md).
