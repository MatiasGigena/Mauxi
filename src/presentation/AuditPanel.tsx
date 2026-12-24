import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Bot, Check, ChevronDown, Compass, Eye, EyeOff, Keyboard, LoaderCircle, PanelRightClose, Play, RotateCcw, Square, Undo2 } from "lucide-react";
import { AUDIT_PROFILES, formatRanges, type AuditFinding, type AuditProgress, type AuditReport, type FindingClassification } from "../application/audit-contract";
import { profileTag, seenOn } from "../application/audit-layout";

const GROUPS: Array<{ id: FindingClassification; label: string; hint: string }> = [
  { id: "bug", label: "Bugs", hint: "Measured failures to fix" },
  { id: "review", label: "Needs review", hint: "Probably accidental; you decide" },
  { id: "intentional", label: "Missing accessibility", hint: "Deliberate patterns missing accessibility" },
];

const CHECKS = "Checks reflow, zoom, text spacing, target size, keyboard focus, menus, tooltips, contrast, names and labels";

/** What a run is doing, for the panel and the canvas matrix title. */
export function progressText(progress: AuditProgress | null): string {
  const profile = progress?.profile && AUDIT_PROFILES.find((item) => item.id === progress.profile);

  if (!progress || progress.phase === "loading") return "Loading the page…";

  if (progress.phase === "sweep") return `Sweeping widths at ${progress.width}px`;

  if (progress.phase === "profiles") return profile ? `Checking ${profile.label} at ${profile.width} × ${profile.height}` : `Checking profiles at ${progress.width}px`;

  if (progress.phase === "interactions") return `Checking keyboard focus and menus at ${progress.width}px`;

  return "Building report…";
}

/** Whole-run completion, across the pages of a site audit. */
export function progressPercent(progress: AuditProgress | null): number {
  const site = progress?.site;
  const fraction = progress ? progress.done / Math.max(1, progress.total) : 0;

  return Math.round((site ? (site.index + fraction) / Math.max(1, site.total) : fraction) * 100);
}

function sourceLabel(finding: AuditFinding): string | null {
  const source = finding.element?.source;

  if (!source?.file) return source?.component ?? null;
  const file = source.file.split("/").slice(-2).join("/");

  return `${file}${source.line ? `:${source.line}` : ""}`;
}

/** seen: the snapshot boards the finding was seen on, in report order; onLocate brings one into view on the canvas. */
function FindingCard({ finding, index, selected, attached, ignored, seen, onSelect, onShow, onFix, onIgnore, onHover, onLocate }: {
  finding: AuditFinding; index: number; selected: boolean; attached: boolean; ignored: boolean; seen: Array<{ id: string; label: string; width: number }>;
  onSelect: () => void; onShow: () => void; onFix: () => void; onIgnore: () => void; onHover: (hovered: boolean) => void; onLocate: (profileId: string) => void;
}) {
  const card = useRef<HTMLElement>(null);
  const source = sourceLabel(finding);
  const [helpError, setHelpError] = useState(false);
  const help = finding.rule?.url;

  useEffect(() => { if (selected) card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [selected]);

  return <article ref={card} className="finding-card" data-severity={finding.severity} data-selected={selected || undefined} data-finding-id={finding.id} aria-label={`Finding ${index}: ${finding.title}`}
    onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)} onFocus={() => onHover(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) onHover(false); }}>
    <button type="button" className="finding-summary" aria-expanded={selected} onClick={onSelect}>
      <span className="finding-index" aria-hidden="true">{index}</span>
      <span className="finding-heading">
        <strong>{finding.title}</strong>
        {selected && <span className="finding-meta">
          <span className="finding-severity">{finding.severity}</span>
          {finding.criterion ? <span className="finding-criterion">WCAG {finding.criterion.id} {finding.criterion.name}</span> : <span className="finding-criterion muted">{finding.rule ? "Best practice" : "Responsive layout"}</span>}
        </span>}
        <span className="sr-only">Measured at {formatRanges(finding.ranges)}</span>
      </span>
      <ChevronDown className="finding-chevron" size={14} aria-hidden="true" />
    </button>
    {selected && <div className="finding-body">
      <p>{finding.detail}</p>
      <div className="finding-fix"><Compass size={15} aria-hidden="true" /><p><strong>How to fix</strong>{finding.fixHint}</p></div>
      {(finding.element || finding.rule) && <div className="finding-facts">
        {finding.element && <p className="finding-element"><code>{finding.element.selector}</code>{source && <span title={`${finding.element.source?.component ? `${finding.element.source.component}: ` : ""}${finding.element.source?.verified ? "source file found in your project" : "unconfirmed hint from the React development build"}`}>{source}{finding.element.source?.verified && <Check size={12} aria-label="verified" />}</span>}</p>}
        {finding.rule && <span className="finding-rule" title={finding.rule.help}>axe rule {finding.rule.id}</span>}
      </div>}
      {seen.length > 0 && <div className="finding-seen" role="group" aria-label="Seen at">
        <span>Seen at</span>
        {seen.map((board) => <button key={board.id} type="button" title={`Show the ${board.label} snapshot on the canvas`} aria-label={`Show on the ${board.label} snapshot`} onClick={() => onLocate(board.id)}>
          <code>{board.width}</code>{profileTag(board.id) && <span>{profileTag(board.id)}</span>}
        </button>)}
      </div>}
      <div className="finding-actions">
        <button type="button" className="finding-fix-action" disabled={attached} onClick={onFix}><Bot size={14} aria-hidden="true" /><span>{attached ? "Attached to chat" : "Fix with agent"}</span></button>
        <button type="button" onClick={onShow}><Eye size={14} aria-hidden="true" /><span>Show at {finding.worst.width}px</span></button>
      </div>
      {(finding.classification !== "bug" || help) && <div className="finding-actions" data-secondary="">
        {finding.classification !== "bug" && <button type="button" className="finding-ignore" onClick={onIgnore}>{ignored ? <Undo2 size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}<span>{ignored ? "Restore" : "Ignore"}</span></button>}
        {help && <button type="button" className="finding-help" title="Opens Deque's rule page in your browser" onClick={() => { setHelpError(false); void window.mauxi?.openAxeHelp(help).catch(() => setHelpError(true)); }}><span>Learn more</span><ArrowUpRight size={13} aria-hidden="true" /></button>}
      </div>}
      {helpError && <p className="finding-help-error" role="alert">Could not open your default browser.</p>}
    </div>}
  </article>;
}

/**
 * siteView replaces the report body (site setup or summary); pageBar sits above a site page's report. onSite starts a site
 * audit; leave it out while its pages are being chosen, where the panel offers no second action.
 */
export function AuditPanel({ report, progress, running, error, selected, attached, ignored, onRun, onCancel, onSelect, onShow, onFix, onIgnore, onHover, onLocate, onClose, onSite, siteView, pageBar }: {
  report: AuditReport | null; progress: AuditProgress | null; running: boolean; error: string; selected: string | null;
  attached: ReadonlySet<string>; ignored: ReadonlySet<string>;
  onRun: () => void; onCancel: () => void; onSelect: (finding: AuditFinding) => void; onShow: (finding: AuditFinding) => void;
  onFix: (finding: AuditFinding) => void; onIgnore: (finding: AuditFinding) => void; onClose: () => void;
  /** The finding under the pointer or keyboard focus in the list, or null when it leaves; the canvas spotlights it. */
  onHover: (finding: AuditFinding | null) => void;
  /** Brings the finding's snapshot board for a profile into view on the canvas. */
  onLocate: (finding: AuditFinding, profileId: string) => void;
  onSite?: () => void; siteView?: ReactNode; pageBar?: ReactNode;
}) {
  const [showResolved, setShowResolved] = useState(true);
  const [showUnverified, setShowUnverified] = useState(false);
  const [showInteractions, setShowInteractions] = useState(false);
  const [showScrollers, setShowScrollers] = useState(false);
  const visible = report?.findings.filter((finding) => !ignored.has(finding.id)) ?? [];
  const hidden = report?.findings.filter((finding) => ignored.has(finding.id)) ?? [];
  const site = progress?.site;
  const percent = progressPercent(progress);
  const empty = !report && !running && !siteView;
  const skipped = report?.interactions?.notes ?? [];

  const card = (finding: AuditFinding) => <FindingCard key={finding.id} finding={finding} index={report!.findings.indexOf(finding) + 1} selected={selected === finding.id} attached={attached.has(finding.id)} ignored={ignored.has(finding.id)}
    seen={report!.snapshots.filter((snapshot) => seenOn(finding, snapshot.profileId)).map((snapshot) => ({ id: snapshot.profileId, label: snapshot.label, width: snapshot.width }))}
    onSelect={() => onSelect(finding)} onShow={() => onShow(finding)} onFix={() => onFix(finding)} onIgnore={() => onIgnore(finding)} onHover={(hovered) => onHover(hovered ? finding : null)} onLocate={(profileId) => onLocate(finding, profileId)} />;

  return <aside className="audit-panel" aria-label="Responsive audit">
    <header className="audit-panel-header">
      <div>
        <h2>Responsive audit</h2>
        {report && <p title={`Scanned in ${(report.durationMs / 1000).toFixed(1)}s`}><code>{report.route}</code></p>}
      </div>
      <div className="audit-panel-actions">
        {!running && !empty && onSite && <button type="button" className="audit-site" onClick={onSite} title="Find the pages linked from this one and audit them together">Audit site</button>}
        {running
          ? <button type="button" className="audit-run" data-running="" aria-label="Stop audit" title="Stop audit" onClick={onCancel}><Square size={13} aria-hidden="true" /><span>Stop</span></button>
          : !siteView && <button type="button" className="audit-run" data-quiet={report ? "" : undefined} title={report ? undefined : CHECKS} onClick={onRun}>{!report && <Play size={14} aria-hidden="true" />}<span>{report ? "Re-run" : "Run audit"}</span></button>}
        <button type="button" className="audit-close" aria-label="Hide audit panel" title="Hide audit panel" onClick={onClose}><PanelRightClose size={16} aria-hidden="true" /></button>
      </div>
    </header>

    {running && (progress || !siteView) && <div className="audit-progress" role="status" aria-live="polite">
      <div className="audit-progress-label"><LoaderCircle size={14} className="spin" aria-hidden="true" />
        <span>{site && `Page ${site.index + 1} of ${site.total}: `}{progressText(progress)}</span>
        <span className="audit-progress-count">{percent}%</span>
      </div>
      <div className="audit-progress-bar"><span style={{ width: `${percent}%` }} /></div>
    </div>}

    {error && <p className="audit-error" role="alert">{error}</p>}
    {report?.axe?.note && !running && <p className="audit-note" role="note">{report.axe.note} Layout checks are complete.</p>}

    {siteView}

    {report && pageBar}

    {empty && <div className="audit-empty">
      <p>Finds what breaks on this page between 320 and 1920px, with the width, the element and how to fix it.</p>
      {onSite && <button type="button" onClick={onSite}>Audit the whole site</button>}
    </div>}

    {report && <div className="audit-findings">
      {report.resolved.length > 0 && <section className="finding-group resolved-group">
        <button type="button" className="finding-group-title" aria-expanded={showResolved} onClick={() => setShowResolved((open) => !open)}><Check size={14} aria-hidden="true" />Resolved since last run<span>{report.resolved.length}</span><ChevronDown className="finding-chevron" size={14} aria-hidden="true" /></button>
        {showResolved && <ul>{report.resolved.map((finding) => <li key={finding.id} data-finding-id={finding.id} onPointerEnter={() => onHover(finding)} onPointerLeave={() => onHover(null)}><Check size={12} aria-hidden="true" /><span>{finding.title}</span></li>)}</ul>}
      </section>}
      {(report.unverified?.length ?? 0) > 0 && <section className="finding-group unverified-group">
        <button type="button" className="finding-group-title" aria-expanded={showUnverified} onClick={() => setShowUnverified((open) => !open)}><RotateCcw size={14} aria-hidden="true" />Not re-checked this run<span>{report.unverified!.length}</span><ChevronDown className="finding-chevron" size={14} aria-hidden="true" /></button>
        {showUnverified && <ul>{report.unverified!.map((finding) => <li key={finding.id}><span>{finding.title}</span></li>)}</ul>}
      </section>}
      {GROUPS.map((group) => {
        const items = visible.filter((finding) => finding.classification === group.id);

        return items.length > 0 && <section key={group.id} className="finding-group" data-group={group.id} aria-label={group.label}>
          <h3 className="finding-group-title" title={group.hint}>{group.label}<span>{items.length}</span></h3>
          {items.map(card)}
        </section>;
      })}
      {!visible.length && <p className="audit-clean"><Check size={16} aria-hidden="true" />No responsive findings at any measured width.</p>}
      {skipped.length > 0 && <section className="finding-group" aria-label="Interaction checks">
        <button type="button" className="finding-group-title" title="Keyboard, menu and tooltip checks that could not finish" aria-expanded={showInteractions} onClick={() => setShowInteractions((open) => !open)}><Keyboard size={14} aria-hidden="true" />Interaction checks<span>{skipped.length}</span><ChevronDown className="finding-chevron" size={14} aria-hidden="true" /></button>
        {showInteractions && <ul aria-label="Interaction notes">{skipped.map((note) => <li key={note}>{note}</li>)}</ul>}
      </section>}
      {report.scrollers.length > 0 && <section className="finding-group scroller-group" aria-label="Allowed scrolling areas">
        <button type="button" className="finding-group-title" title="Kept scrolling on purpose" aria-expanded={showScrollers} onClick={() => setShowScrollers((open) => !open)}>Allowed scrolling areas<span>{report.scrollers.length}</span><ChevronDown className="finding-chevron" size={14} aria-hidden="true" /></button>
        {showScrollers && <ul>{report.scrollers.map((scroller) => <li key={scroller.key}><code>{scroller.element.selector}</code><span>{scroller.signals.join(", ")}</span></li>)}</ul>}
      </section>}
      {hidden.length > 0 && <section className="finding-group" data-group="ignored" aria-label="Ignored">
        <h3 className="finding-group-title">Ignored<span>{hidden.length}</span></h3>
        {hidden.map(card)}
      </section>}
    </div>}
  </aside>;
}
