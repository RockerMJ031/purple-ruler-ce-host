/* Teacher Allocation — Wix Custom Element. 视觉来自 pr-design.css（shadow @import）。
 * 数据：Velo 经 pr-config/pr-result 喂；独立打开回退内置 mock。约定见 ARCHITECTURE.md / spec 2026-06-26。
 *
 * Chunk 1: CSS + layout shell ported from allocator-iframe.html → pr-design tokens.
 *   - Apple palette (#007aff etc.) → var(--pr-*) tokens
 *   - position:fixed → position:absolute inside .ta-root (position:relative)
 *   - Status colors: Unassigned=neutral, Reserved=--pr-amber, Confirmed=--pr-green, red=real errors only
 *   - Candidate table uses .pr-table + data-label responsive pattern
 *   - Spike scaffold (boot button, diag panel) removed
 */
(function () {
  if (customElements.get('teacher-allocation')) return;
  const SELF = (document.currentScript && document.currentScript.src) || '';
  const PR_CSS = SELF ? new URL('../assets/pr-design.css', SELF).href
    : 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-design.css';

  /* ─────────────────────────────────────────────────────────────
     STYLE — pr-design tokens for all color/font/radius/shadow.
     ta- prefix for regions pr-design has no class for.
     ───────────────────────────────────────────────────────────── */
  const STYLE = `@import url('${PR_CSS}');

/* ── Host & root ──────────────────────────────────────────── */
:host {
  display: block;
  height: 100vh;
  background: var(--pr-bg);
  color: var(--pr-ink);
  font-family: var(--pr-font);
  font-size: 13px;
  line-height: 1.45;
  letter-spacing: -.011em;
  -webkit-font-smoothing: antialiased;
}
.ta-root {
  position: relative;   /* contains absolute children (topbar, overlays) */
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* ── Top bar (was position:fixed; now position:absolute inside .ta-root) ── */
.ta-topbar {
  position: absolute;
  top: 0; left: 0; right: 0;
  z-index: 100;
  height: 44px;
  background: rgba(251,250,253,.82);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  backdrop-filter: blur(24px) saturate(180%);
  border-bottom: 1px solid var(--pr-line);
  display: flex;
  align-items: center;
  padding: 0 16px;
  gap: 10px;
  flex-shrink: 0;
}
.ta-topbar .ta-app-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--pr-ink);
  letter-spacing: -.02em;
  flex: 0 0 auto;
}
.ta-topbar .ta-spacer { flex: 1; }

/* Mock badge in topbar */
.ta-mock-badge {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .06em;
  text-transform: uppercase;
  background: var(--pr-amber);
  color: #fff;
  padding: 1px 7px;
  border-radius: 20px;
  display: none;
}
.ta-mock-badge.visible { display: inline-block; }

/* Topbar buttons — ghost style for reload/rebuild, primary for capacity */
.ta-topbar-btn {
  font-size: 12px;
  font-weight: 600;
  border-radius: 8px;
  padding: 4px 11px;
  cursor: pointer;
  transition: opacity .15s, transform .12s;
  flex: 0 0 auto;
  border: 1.5px solid var(--pr-line);
  background: var(--pr-card);
  color: var(--pr-ink);
}
.ta-topbar-btn:hover { opacity: .8; }
.ta-topbar-btn:disabled { opacity: .4; cursor: wait; }
.ta-topbar-btn.primary {
  background: var(--pr-p700);
  border-color: var(--pr-p700);
  color: #fff;
}
.ta-topbar-btn.warn {
  background: var(--pr-amber);
  border-color: var(--pr-amber);
  color: #fff;
}

/* ── Main layout (below topbar) ─────────────────────────────── */
.ta-layout {
  display: flex;
  flex: 1;
  margin-top: 44px;   /* push below absolute topbar */
  overflow: hidden;
  min-height: 0;
}

/* ── Sidebar ──────────────────────────────────────────────── */
.ta-sidebar {
  width: 200px;
  flex: 0 0 200px;
  background: var(--pr-p50);
  border-right: 1px solid var(--pr-line);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.ta-sidebar-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 0;
}
.ta-course-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  cursor: pointer;
  user-select: none;
  border-radius: var(--pr-radius-sm);
  margin: 0 4px;
  transition: background .12s;
}
.ta-course-row:hover { background: rgba(75,46,131,.07); }
.ta-course-row.active {
  background: var(--pr-p700);
  color: #fff;
}
.ta-course-row .ta-cid {
  flex: 1;
  font-size: 12px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ta-course-row .ta-dots {
  display: flex;
  gap: 3px;
  flex: 0 0 auto;
}
/* Sidebar scan-icon status dots */
.ta-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 7px;
}
.ta-dot-red    { background: var(--pr-red); }
.ta-dot-amber  { background: var(--pr-amber); }

/* Sidebar footer */
.ta-sidebar-footer {
  flex: 0 0 auto;
  padding: 10px 8px;
  border-top: 1px solid var(--pr-line);
}
.ta-load-btn {
  width: 100%;
  padding: 7px 12px;
  border: none;
  border-radius: var(--pr-radius-sm);
  background: var(--pr-p700);
  color: #fff;
  font: 600 13px var(--pr-font);
  cursor: pointer;
  transition: opacity .15s;
}
.ta-load-btn:hover { opacity: .85; }
.ta-load-btn:disabled { opacity: .5; cursor: wait; }

/* ── Main pane ───────────────────────────────────────────── */
.ta-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* ── Course banner ────────────────────────────────────────── */
.ta-course-banner {
  flex: 0 0 auto;
  padding: 12px 16px;
  background: var(--pr-card);
  border-bottom: 1px solid var(--pr-line);
  display: none;
}
.ta-course-banner.visible { display: block; }
.ta-banner-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ta-course-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--pr-ink);
  letter-spacing: -.02em;
}
.ta-course-meta {
  font-size: 12px;
  color: var(--pr-muted);
  margin-top: 3px;
}
.ta-course-health {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--pr-line);
  font-size: 12px;
  color: var(--pr-muted);
}
.ta-health-stat { display: inline-flex; align-items: center; gap: 3px; }
.ta-health-stat.ok   { color: var(--pr-green); }
.ta-health-stat.warn { color: var(--pr-amber); }
.ta-health-stat.err  { color: var(--pr-red); }
.ta-health-sep { color: var(--pr-line); }

/* Scan pill (status of class scan) */
.ta-scan-pill {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .05em;
  text-transform: uppercase;
  padding: 1px 7px;
  border-radius: 20px;
}
.ta-scan-pill.scanning { background: var(--pr-p50); color: var(--pr-p700); }
.ta-scan-pill.ok       { background: rgba(31,157,98,.1); color: var(--pr-green); }
.ta-scan-pill.warn     { background: rgba(194,113,10,.1); color: var(--pr-amber); }

/* Ownership strip */
.ta-banner-ownership {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 6px;
  font-size: 12px;
  color: var(--pr-muted);
}
.ta-owner-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 12px;
  font-weight: 600;
  font-size: 11px;
}
/* Ownership = progress axis, not semantic red/green */
.ta-owner-badge.mine    { background: var(--pr-p100); color: var(--pr-p700); }
.ta-owner-badge.theirs  { background: rgba(194,113,10,.1); color: var(--pr-amber); }
.ta-owner-badge.unclaimed { background: var(--pr-line2); color: var(--pr-muted); }
.ta-owner-btn {
  padding: 3px 10px;
  border-radius: 6px;
  border: 1.5px solid var(--pr-line);
  background: var(--pr-card);
  color: var(--pr-muted);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.ta-owner-btn:hover { border-color: var(--pr-p600); color: var(--pr-p700); }
.ta-owner-btn:disabled { opacity: .5; cursor: wait; }
.ta-owner-btn.claim { background: var(--pr-p700); border-color: var(--pr-p700); color: #fff; }
.ta-owner-btn.claim:hover { opacity: .85; }

/* Read-only mode dims interactive controls when another LA owns this course */
.ta-main.readonly .ta-reserve-btn,
.ta-main.readonly .ta-action-btn,
.ta-main.readonly .ta-split-toggle-btn,
.ta-main.readonly .ta-split-commit-btn { opacity: .4; pointer-events: none; cursor: not-allowed; }

/* Shortfall & system-capacity alerts — only real errors use --pr-red */
.ta-banner-shortfall:empty { display: none; }
.ta-banner-shortfall { margin-top: 8px; display: flex; flex-direction: column; gap: 5px; }
.ta-banner-sys-cap:empty { display: none; }
.ta-banner-sys-cap {
  margin-top: 6px;
  padding: 7px 11px;
  border-radius: var(--pr-radius-sm);
  font-size: 12px;
  font-weight: 500;
  background: var(--pr-p50);
  border: 1px solid var(--pr-p100);
  color: var(--pr-p700);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.ta-banner-sys-cap .ta-sc-detail { font-weight: 400; opacity: .85; }
.ta-shortfall-line {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: var(--pr-radius-sm);
  font-size: 12px;
  font-weight: 500;
}
/* blocked = genuinely cannot fill seat → real alert */
.ta-shortfall-line.blocked {
  background: rgba(207,46,37,.08);
  border: 1px solid rgba(207,46,37,.2);
  color: var(--pr-red);
}
/* low = caution but not blocked */
.ta-shortfall-line.low {
  background: rgba(194,113,10,.08);
  border: 1px solid rgba(194,113,10,.2);
  color: var(--pr-amber);
}
.ta-shortfall-detail { font-weight: 400; color: inherit; opacity: .8; margin-left: 2px; }

/* Alert flags on course banner (SEND / Behaviour) — use pr-badge + overrides */
.ta-flag-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 20px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .03em;
}
.ta-flag-badge.send { background: rgba(207,46,37,.12); color: var(--pr-red); }
.ta-flag-badge.beh  { background: rgba(194,113,10,.12); color: var(--pr-amber); }

/* Scan icon on sidebar course rows */
.ta-scan-icon { flex: 0 0 auto; font-size: 11px; color: var(--pr-faint); }
.ta-scan-icon.ok   { color: var(--pr-green); }
.ta-scan-icon.low  { color: var(--pr-amber); }
.ta-scan-icon.warn { color: var(--pr-red); }

/* ── Split body (two-pane) ────────────────────────────────── */
.ta-split-body {
  flex: 1;
  display: flex;
  overflow: hidden;
  min-height: 0;
}

/* ── Overview pane (left 45%) ─────────────────────────────── */
.ta-overview-pane {
  width: 45%;
  flex: 0 0 45%;
  border-right: 1px solid var(--pr-line);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.ta-pane-head {
  flex: 0 0 auto;
  padding: 8px 12px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .05em;
  color: var(--pr-muted);
  text-transform: uppercase;
  border-bottom: 1px solid var(--pr-line);
  background: var(--pr-card);
}
.ta-overview-list {
  flex: 1;
  overflow-y: auto;
  background: var(--pr-card);
}

/* Class rows in overview list */
.ta-class-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--pr-line2);
  cursor: pointer;
  user-select: none;
  transition: background .1s;
  position: relative;
}
.ta-class-row:last-child { border-bottom: none; }
.ta-class-row:hover { background: var(--pr-p50); }
.ta-class-row.selected { background: var(--pr-p50); box-shadow: inset 3px 0 0 var(--pr-p700); }

/* Status dots — progress axis, NOT semantic red/green */
.ta-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 7px;
}
.ta-status-dot.unassigned { background: var(--pr-line); }          /* neutral grey */
.ta-status-dot.reserved   { background: var(--pr-amber); }         /* in-progress */
.ta-status-dot.confirmed  { background: var(--pr-green); }         /* complete */
.ta-status-dot.partial    { background: linear-gradient(90deg, var(--pr-amber) 50%, var(--pr-line) 50%); }

.ta-cls-info { flex: 1; min-width: 0; }
.ta-cls-name {
  font-size: 12px;
  font-weight: 700;
  color: var(--pr-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ta-cls-sched {
  font-size: 11px;
  color: var(--pr-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ta-cls-assign {
  font-size: 11px;
  color: var(--pr-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-top: 1px;
}
.ta-cls-assign em { color: var(--pr-faint); font-style: italic; }
.ta-conflict-icon {
  flex: 0 0 auto;
  font-size: 12px;
  color: var(--pr-amber);
  visibility: hidden;
}
.ta-conflict-icon.visible { visibility: visible; }

/* Row primary action button */
.ta-row-primary-btn {
  flex: 0 0 auto;
  padding: 4px 11px;
  border-radius: var(--pr-radius-sm);
  font-size: 11px;
  font-weight: 700;
  border: 1.5px solid var(--pr-line);
  background: var(--pr-card);
  color: var(--pr-muted);
  cursor: pointer;
  white-space: nowrap;
  transition: border-color .12s, color .12s;
}
.ta-row-primary-btn:hover:not(:disabled) { border-color: var(--pr-p600); color: var(--pr-p700); }
.ta-row-primary-btn:disabled { opacity: .5; cursor: not-allowed; }
.ta-row-primary-btn.lock    { background: var(--pr-p700); border-color: var(--pr-p700); color: #fff; }
.ta-row-primary-btn.lock:hover:not(:disabled) { opacity: .85; color: #fff; }
.ta-row-primary-btn.confirm { background: var(--pr-green); border-color: var(--pr-green); color: #fff; }
.ta-row-primary-btn.confirm:hover:not(:disabled) { opacity: .85; color: #fff; }
.ta-row-primary-btn.release { color: var(--pr-red); border-color: rgba(207,46,37,.3); }
.ta-row-primary-btn.release:hover:not(:disabled) { background: rgba(207,46,37,.08); border-color: var(--pr-red); }
.ta-row-primary-btn.view    { color: var(--pr-faint); }
.ta-main.readonly .ta-row-primary-btn { opacity: .4; pointer-events: none; cursor: not-allowed; }

/* ── Candidate pane (right 55%) ──────────────────────────── */
.ta-candidate-pane {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--pr-card);
}
.ta-candidate-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
}
.ta-cand-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 120px;
  color: var(--pr-faint);
  font-size: 13px;
}

/* Candidate panel class header */
.ta-cand-class-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.ta-cand-class-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--pr-ink);
  letter-spacing: -.02em;
}

/* Status badge (in candidate panel header) — progress axis */
.ta-status-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 20px;
}
.ta-status-badge.unassigned { background: var(--pr-line2); color: var(--pr-muted); }
.ta-status-badge.reserved   { background: rgba(194,113,10,.12); color: var(--pr-amber); }
.ta-status-badge.confirmed  { background: rgba(31,157,98,.12); color: var(--pr-green); }
.ta-status-badge.partial    { background: rgba(194,113,10,.08); color: var(--pr-amber); border: 1px dashed rgba(194,113,10,.4); }

/* Partial class — per-weekday coverage list */
.ta-wcl {
  margin-top: 10px;
  border: 1px solid var(--pr-line);
  border-radius: var(--pr-radius-sm);
  background: var(--pr-p50);
  font-size: 12px;
}
.ta-wcl .ta-wcl-head {
  padding: 6px 12px;
  border-bottom: 1px solid var(--pr-line);
  font-weight: 700;
  color: var(--pr-ink);
}
.ta-wcl .ta-wcl-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-bottom: 1px solid var(--pr-line2);
}
.ta-wcl .ta-wcl-row:last-child { border-bottom: none; }
.ta-wcl .ta-wcl-wd { flex: 0 0 90px; font-weight: 700; color: var(--pr-ink); }
.ta-wcl-status-dot { width: 7px; height: 7px; border-radius: 50%; flex: 0 0 7px; }
.ta-wcl-status-dot.reserved  { background: var(--pr-amber); }
.ta-wcl-status-dot.confirmed { background: var(--pr-green); }
.ta-wcl .ta-wcl-name { flex: 1; color: var(--pr-muted); }
.ta-wcl .ta-wcl-release-btn {
  padding: 3px 9px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  border: 1.5px solid rgba(207,46,37,.3);
  background: var(--pr-card);
  color: var(--pr-red);
  cursor: pointer;
  flex: 0 0 auto;
}
.ta-wcl .ta-wcl-release-btn:hover:not(:disabled) { background: rgba(207,46,37,.08); border-color: var(--pr-red); }
.ta-wcl .ta-wcl-release-btn:disabled { opacity: .5; cursor: not-allowed; }

/* Pending coverage panel */
.ta-pending-panel {
  margin-top: 10px;
  padding: 10px 12px;
  background: rgba(194,113,10,.06);
  border: 1px solid rgba(194,113,10,.22);
  border-radius: var(--pr-radius-sm);
  font-size: 12px;
}
.ta-pending-panel .ta-pc-head { color: var(--pr-amber); font-weight: 600; }
.ta-pending-panel .ta-pc-list { margin-top: 4px; color: var(--pr-ink); font-weight: 600; }
.ta-pending-panel .ta-pc-hint { margin-top: 4px; color: var(--pr-faint); font-size: 11px; font-style: italic; }

/* Action buttons (Confirm/Release) */
.ta-action-row { display: flex; gap: 8px; margin-bottom: 10px; }
.ta-action-btn {
  padding: 5px 14px;
  border: 1.5px solid var(--pr-line);
  border-radius: var(--pr-radius-sm);
  font: 600 12px var(--pr-font);
  cursor: pointer;
  background: var(--pr-card);
  transition: background .12s, opacity .12s;
}
.ta-action-btn:hover { background: var(--pr-p50); }
.ta-action-btn:disabled { opacity: .45; cursor: wait; }
.ta-action-btn.confirm { border-color: var(--pr-green); color: var(--pr-green); }
.ta-action-btn.release { border-color: var(--pr-red);   color: var(--pr-red); }
.ta-action-btn.confirm:hover { background: rgba(31,157,98,.08); }
.ta-action-btn.release:hover { background: rgba(207,46,37,.06); }

/* Assigned teacher banner */
.ta-assigned-banner {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: var(--pr-p50);
  border: 1px solid var(--pr-p100);
  border-radius: var(--pr-radius-sm);
  margin-bottom: 10px;
  font-size: 13px;
}
.ta-assigned-banner .ta-at-label { color: var(--pr-muted); font-weight: 600; }
.ta-assigned-banner .ta-at-name  { color: var(--pr-ink);   font-weight: 700; }

/* LA-SEND notice */
.ta-send-notice {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  background: rgba(207,46,37,.07);
  border: 1px solid rgba(207,46,37,.15);
  border-radius: var(--pr-radius-sm);
  margin-bottom: 10px;
  font-size: 12px;
  color: var(--pr-red);
  font-weight: 600;
}

/* Filter stats panel (in candidate pane — near-miss shortfall info) */
.ta-filter-stats {
  margin-top: 12px;
  padding: 10px 12px;
  background: rgba(207,46,37,.05);
  border: 1px solid rgba(207,46,37,.12);
  border-radius: var(--pr-radius-sm);
  font-size: 12px;
  color: var(--pr-ink);
}
.ta-filter-stats h4 {
  font-size: 11px;
  font-weight: 700;
  color: var(--pr-muted);
  margin-bottom: 6px;
  text-transform: uppercase;
  letter-spacing: .04em;
}
.ta-filter-stats ul { list-style: none; display: flex; flex-direction: column; gap: 3px; }
.ta-filter-stats li { display: flex; justify-content: space-between; }
.ta-filter-stats .ta-fs-count { font-weight: 700; color: var(--pr-red); font-family: var(--pr-mono); }
.ta-near-miss { background: rgba(194,113,10,.05); border-color: rgba(194,113,10,.18); }

/* Candidate table — uses .pr-table + data-label for responsive cards <=820px.
   Reserve button floats right, appears on hover. */
.ta-reserve-btn {
  opacity: 0;
  padding: 3px 10px;
  border: 1.5px solid var(--pr-p600);
  border-radius: var(--pr-radius-sm);
  background: var(--pr-p50);
  color: var(--pr-p700);
  font: 700 11px var(--pr-font);
  cursor: pointer;
  transition: opacity .15s, background .12s;
  white-space: nowrap;
}
.pr-table tbody tr:hover .ta-reserve-btn { opacity: 1; }
.ta-reserve-btn:hover { background: var(--pr-p100); }
.ta-reserve-btn:disabled { opacity: .5 !important; cursor: wait; }

/* Conflict warning under a candidate row */
.ta-conflict-warn { font-size: 11px; color: var(--pr-amber); margin-top: 2px; }

/* DBS / Subject check marks */
.ta-check-ok { color: var(--pr-green); font-weight: 700; }
.ta-check-no { color: var(--pr-red);   font-weight: 700; }

/* Score bar (behind score value in candidate table) */
.ta-score-cell { position: relative; }
.ta-score-bar {
  position: absolute;
  left: 0; top: 0; bottom: 0;
  background: var(--pr-p50);
  border-radius: 2px;
  z-index: 0;
}
.ta-score-val {
  position: relative;
  z-index: 1;
  font-weight: 600;
  font-family: var(--pr-mono);
}

/* Peak-coverage score band colors */
.ta-peak-score { font-weight: 600; font-family: var(--pr-mono); }
.ta-peak-score.hi   { color: var(--pr-green); }
.ta-peak-score.mid  { color: var(--pr-ink); }
.ta-peak-score.lo   { color: var(--pr-amber); }
.ta-peak-score.red  { color: var(--pr-red); }
.ta-peak-score.na   { color: var(--pr-faint); }

/* Merged DBS+Subj Checks cell */
.ta-checks-cell { white-space: nowrap; display: flex; gap: 6px; align-items: center; }
.ta-check-pair { display: inline-flex; flex-direction: column; align-items: center; gap: 0; }
.ta-check-pair-label { font-size: 9px; color: var(--pr-faint); line-height: 1; }

/* ── Split assignment UI ──────────────────────────────────── */
.ta-split-toggle-btn {
  font-size: 11px;
  font-weight: 700;
  color: var(--pr-p700);
  background: none;
  border: 1.5px solid var(--pr-p600);
  border-radius: var(--pr-radius-sm);
  padding: 2px 9px;
  cursor: pointer;
  margin-left: 8px;
  transition: opacity .15s;
  flex: 0 0 auto;
}
.ta-split-toggle-btn:hover { opacity: .75; }
.ta-split-section {
  border: 1px solid var(--pr-line);
  border-radius: var(--pr-radius-sm);
  margin-bottom: 10px;
  overflow: hidden;
}
.ta-split-section-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  background: var(--pr-p50);
  border-bottom: 1px solid var(--pr-line);
  font-size: 12px;
  font-weight: 700;
  color: var(--pr-ink);
}
.ta-split-pick-badge {
  background: rgba(31,157,98,.12);
  color: var(--pr-green);
  padding: 1px 7px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 600;
}
.ta-split-change-btn {
  margin-left: auto;
  background: none;
  border: none;
  color: var(--pr-faint);
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  padding: 0 2px;
}
.ta-split-change-btn:hover { color: var(--pr-red); }
.ta-split-section-body { padding: 6px 10px; }
.ta-select-btn {
  font-size: 11px;
  font-weight: 700;
  color: var(--pr-p700);
  background: none;
  border: 1.5px solid var(--pr-p600);
  border-radius: var(--pr-radius-sm);
  padding: 2px 8px;
  cursor: pointer;
  white-space: nowrap;
  transition: background .12s;
}
.ta-select-btn:hover { background: var(--pr-p50); }
.ta-select-btn:disabled { opacity: .4; cursor: default; }
.ta-split-footer {
  display: flex;
  gap: 8px;
  padding: 10px 0 2px;
  border-top: 1px solid var(--pr-line);
  margin-top: 8px;
}
.ta-split-commit-btn {
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  background: var(--pr-green);
  border: none;
  border-radius: var(--pr-radius-sm);
  padding: 5px 14px;
  cursor: pointer;
  transition: opacity .15s;
}
.ta-split-commit-btn:hover { opacity: .85; }
.ta-split-commit-btn:disabled { opacity: .4; cursor: wait; }
.ta-split-cancel-btn {
  font-size: 12px;
  font-weight: 600;
  background: none;
  border: 1.5px solid var(--pr-line);
  border-radius: var(--pr-radius-sm);
  padding: 5px 14px;
  cursor: pointer;
  color: var(--pr-muted);
}
.ta-split-cancel-btn:hover { background: var(--pr-p50); }

/* ── Lock <dialog> (ADR-013: native <dialog> replaces fixed popover) ── */
/* Native <dialog> provides top-layer + ::backdrop; no manual positioning needed */
dialog.ta-lock {
  padding: 0;
  border: 1px solid var(--pr-line);
  border-radius: var(--pr-radius-sm);
  box-shadow: var(--pr-shadow);
  width: 360px;
  max-width: calc(100vw - 32px);
  font-size: 12px;
  background: var(--pr-card);
  color: var(--pr-ink);
}
dialog.ta-lock::backdrop {
  background: rgba(0,0,0,.35);
  -webkit-backdrop-filter: blur(2px);
  backdrop-filter: blur(2px);
}
/* Legacy non-dialog container kept for backward compat reference (unused after chunk 4) */
.ta-lp-container {
  background: var(--pr-card);
  border: 1px solid var(--pr-line);
  border-radius: var(--pr-radius-sm);
  box-shadow: var(--pr-shadow);
  width: 360px;
  max-width: 100%;
  font-size: 12px;
  display: none;
}
.ta-lp-container.visible { display: block; }
.ta-lp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--pr-line);
  font-weight: 700;
  color: var(--pr-ink);
}
.ta-lp-close {
  cursor: pointer;
  color: var(--pr-faint);
  font-size: 16px;
  line-height: 1;
  background: none;
  border: none;
  padding: 0;
  width: 22px;
  height: 22px;
  border-radius: 6px;
}
.ta-lp-close:hover { background: var(--pr-line2); color: var(--pr-ink); }
.ta-lp-error {
  padding: 8px 12px;
  background: rgba(207,46,37,.08);
  border-bottom: 1px solid rgba(207,46,37,.18);
  color: var(--pr-red);
  font-size: 11px;
  font-weight: 600;
  display: none;
}
.ta-lp-error.visible { display: block; }
.ta-lp-body { max-height: 360px; overflow-y: auto; }
.ta-lp-loading, .ta-lp-empty {
  padding: 20px 12px;
  text-align: center;
  color: var(--pr-faint);
  font-style: italic;
}
.ta-lp-cand-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--pr-line2);
}
.ta-lp-cand-row:last-child { border-bottom: none; }
.ta-lp-cand-row:hover { background: var(--pr-p50); }
.ta-lp-cand-rank { width: 16px; color: var(--pr-faint); font-size: 11px; flex: 0 0 16px; font-family: var(--pr-mono); }
.ta-lp-cand-info { flex: 1; min-width: 0; }
.ta-lp-cand-name {
  font-weight: 700;
  color: var(--pr-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ta-lp-cand-meta { font-size: 10.5px; color: var(--pr-muted); margin-top: 1px; }
.ta-lp-lock-btn {
  padding: 4px 10px;
  border-radius: var(--pr-radius-sm);
  font-size: 11px;
  font-weight: 700;
  background: var(--pr-p700);
  color: #fff;
  border: none;
  cursor: pointer;
  flex: 0 0 auto;
}
.ta-lp-lock-btn:hover:not(:disabled) { opacity: .85; }
.ta-lp-lock-btn:disabled { opacity: .5; cursor: wait; }

/* ── Spinner ──────────────────────────────────────────────── */
.ta-spinner {
  display: inline-block;
  width: 18px;
  height: 18px;
  border: 2px solid var(--pr-line);
  border-top-color: var(--pr-p600);
  border-radius: 50%;
  animation: ta-spin .7s linear infinite;
  vertical-align: middle;
}
@keyframes ta-spin { to { transform: rotate(360deg); } }
.ta-spinner-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px 0;
  color: var(--pr-muted);
  font-size: 13px;
}

/* ── Toast container (was position:fixed; now position:absolute inside .ta-root) ── */
.ta-toast-container {
  position: absolute;
  bottom: 20px;
  right: 20px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-end;
  pointer-events: none;
}
.ta-toast {
  background: rgba(25,19,36,.88);
  -webkit-backdrop-filter: blur(16px) saturate(180%);
  backdrop-filter: blur(16px) saturate(180%);
  color: #fff;
  padding: 10px 16px;
  border-radius: var(--pr-radius-sm);
  font-size: 13px;
  font-weight: 600;
  max-width: 320px;
  box-shadow: var(--pr-shadow);
  opacity: 0;
  transform: translateY(8px);
  transition: opacity .2s, transform .2s;
}
.ta-toast.show { opacity: 1; transform: translateY(0); }

/* ── Empty states ─────────────────────────────────────────── */
.ta-empty-msg {
  padding: 24px 12px;
  color: var(--pr-faint);
  font-size: 13px;
  text-align: center;
}

/* ── Capacity heatmap overlay (was position:fixed; now position:absolute inside .ta-root) ── */
.ta-capacity-view {
  display: none;
  position: absolute;
  top: 44px;   /* below topbar */
  left: 0; right: 0; bottom: 0;
  background: var(--pr-bg);
  flex-direction: column;
  z-index: 50;
}
.ta-capacity-view.visible { display: flex; }
.ta-capacity-header {
  flex: 0 0 auto;
  padding: 10px 16px;
  background: var(--pr-card);
  border-bottom: 1px solid var(--pr-line);
  display: flex;
  align-items: center;
  gap: 10px;
}
.ta-capacity-header h2 {
  font-size: 14px;
  font-weight: 700;
  color: var(--pr-ink);
  letter-spacing: -.02em;
  margin: 0;
}
.ta-cap-updated { font-size: 11px; color: var(--pr-faint); font-family: var(--pr-mono); }
.ta-cap-tabs { display: flex; gap: 4px; }
.ta-cap-tab {
  font-size: 11px;
  font-weight: 600;
  color: var(--pr-muted);
  background: none;
  border: 1.5px solid var(--pr-line);
  border-radius: var(--pr-radius-sm);
  padding: 2px 9px;
  cursor: pointer;
  transition: background .12s, color .12s;
}
.ta-cap-tab:hover { background: var(--pr-p50); color: var(--pr-ink); }
.ta-cap-tab.active { background: var(--pr-p700); color: #fff; border-color: var(--pr-p700); }
.ta-cap-tab:disabled { opacity: .5; cursor: wait; }
.ta-cap-from-date, .ta-cap-subject {
  font-size: 11px;
  font-family: var(--pr-font);
  border: 1.5px solid var(--pr-line);
  border-radius: var(--pr-radius-sm);
  padding: 2px 6px;
  color: var(--pr-ink);
  background: var(--pr-card);
  cursor: pointer;
  flex: 0 0 auto;
}
.ta-cap-subject { max-width: 160px; }
.ta-cap-showall {
  font-size: 11px;
  color: var(--pr-muted);
  background: none;
  border: 1.5px solid var(--pr-line);
  border-radius: var(--pr-radius-sm);
  padding: 2px 8px;
  cursor: pointer;
  flex: 0 0 auto;
}
.ta-cap-showall.active { background: var(--pr-p50); color: var(--pr-ink); border-color: var(--pr-muted); }
.ta-cap-spacer { flex: 1; }
.ta-capacity-close {
  font-size: 12px;
  font-weight: 700;
  color: var(--pr-p700);
  background: none;
  border: 1.5px solid var(--pr-p600);
  border-radius: var(--pr-radius-sm);
  padding: 3px 10px;
  cursor: pointer;
  flex: 0 0 auto;
}
.ta-capacity-body { flex: 1; overflow: auto; padding: 16px; }

/* Heatmap table */
.ta-hm-wrap { overflow: auto; }
.ta-hm-table {
  border-collapse: collapse;
  font-size: 13px;
  font-family: var(--pr-mono);
}
.ta-hm-table th, .ta-hm-table td {
  border: 1px solid var(--pr-line);
  padding: 0;
  text-align: center;
  width: 60px;
  height: 40px;
}
.ta-hm-cell { display: flex; flex-direction: column; justify-content: center; align-items: center; height: 40px; gap: 0; }
.ta-hm-cell-main { font-size: 13px; font-weight: 700; line-height: 1.3; }
.ta-hm-cell-sub  { font-size: 10px; opacity: .85; line-height: 1.2; }
.ta-hm-multiday     { background: var(--pr-p50); color: var(--pr-muted); font-size: 12px; text-align: center; vertical-align: middle; font-weight: 600; }
.ta-hm-multiday-hdr { background: var(--pr-p50); color: var(--pr-muted); font-size: 11px; font-weight: 700; white-space: nowrap; }
.ta-hm-sep { border-left: 2px solid var(--pr-line) !important; }
.ta-hm-table th {
  background: var(--pr-p50);
  font-weight: 700;
  color: var(--pr-muted);
  position: sticky;
  top: 0;
  z-index: 1;
  border-color: var(--pr-line);
  padding: 6px 0;
  height: auto;
  line-height: normal;
  font-size: 13px;
}
.ta-hm-table td.ta-hm-time {
  background: var(--pr-p50);
  font-weight: 600;
  color: var(--pr-muted);
  text-align: right;
  position: sticky;
  left: 0;
  padding: 0 8px 0 4px;
  border-color: var(--pr-line);
  min-width: 48px;
  width: auto;
  height: auto;
  line-height: 40px;
  font-size: 13px;
}
.ta-hm-empty { background: var(--pr-bg); }
.ta-hm-notice { font-size: 13px; color: var(--pr-muted); padding: 8px 0 12px; line-height: 1.6; }
.ta-hm-legend {
  margin-top: 14px;
  display: flex;
  gap: 18px;
  align-items: center;
  font-size: 12px;
  color: var(--pr-muted);
  flex-wrap: wrap;
}
.ta-hm-swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  margin-right: 4px;
  vertical-align: middle;
}
.ta-hm-grad-bar {
  display: inline-flex;
  height: 10px;
  width: 80px;
  border-radius: 2px;
  background: linear-gradient(to right, var(--pr-p50), var(--pr-p700));
  margin-right: 4px;
  vertical-align: middle;
}

/* ── Denied overlay ───────────────────────────────────────── */
.ta-denied { padding: 32px; color: var(--pr-muted); font-weight: 600; }

/* ── Responsive ───────────────────────────────────────────── */
@media (max-width: 820px) {
  .ta-sidebar { display: none; }       /* sidebar hidden on tablet/mobile; TODO: hamburger trigger */
  .ta-overview-pane { width: 100%; flex: none; border-right: none; }
  .ta-candidate-pane { display: none; }   /* shown only when a class is selected (later chunk) */
  .ta-split-body { flex-direction: column; }
}
@media (max-width: 560px) {
  .ta-topbar { padding: 0 10px; gap: 6px; }
  .ta-topbar-btn { padding: 3px 8px; font-size: 11px; }
  .ta-candidate-body { padding: 8px; }
}
`;

  /* ─────────────────────────────────────────────────────────────
     MARKUP — allocator layout shell, pr-design visual language.
     Static skeleton; data/render logic comes in later chunks.
     ───────────────────────────────────────────────────────────── */
  const MARKUP = `
<div class="ta-root">

  <!-- Top bar -->
  <div class="ta-topbar">
    <div class="ta-app-title">Allocator</div>
    <div class="ta-mock-badge" id="ta-mock-badge">Mock</div>
    <div class="ta-spacer"></div>
    <button class="ta-topbar-btn primary" id="ta-topbar-capacity" title="View capacity heatmap">📊 Capacity</button>
    <button class="ta-topbar-btn warn"    id="ta-topbar-rebuild"  title="Rebuild capacity matrix">⚡ Rebuild</button>
    <button class="ta-topbar-btn"         id="ta-topbar-reload"   title="Reload courses">↻ Reload</button>
  </div>

  <!-- Main layout -->
  <div class="ta-layout">

    <!-- Sidebar: course list -->
    <div class="ta-sidebar">
      <div class="ta-sidebar-list" id="ta-sidebar-list">
        <div class="ta-empty-msg" id="ta-sidebar-empty">No courses loaded</div>
      </div>
      <div class="ta-sidebar-footer">
        <button class="ta-load-btn" id="ta-load-courses-btn">Load courses</button>
      </div>
    </div>

    <!-- Main content area -->
    <div class="ta-main" id="ta-main">

      <!-- Course banner (hidden until a course is selected) -->
      <div class="ta-course-banner" id="ta-course-banner">
        <div class="ta-banner-top">
          <span class="ta-course-name" id="ta-banner-name"></span>
          <span class="ta-flag-badge send" id="ta-banner-send" style="display:none">⚡ LA-SEND</span>
          <span class="ta-flag-badge beh"  id="ta-banner-beh"  style="display:none">⚠ Behaviour</span>
        </div>
        <div class="ta-course-meta" id="ta-banner-meta"></div>
        <div class="ta-banner-ownership" id="ta-banner-ownership"></div>
        <div class="ta-course-health" id="ta-banner-health"></div>
        <div class="ta-banner-shortfall" id="ta-banner-shortfall"></div>
        <div class="ta-banner-sys-cap" id="ta-banner-system-capacity"></div>
      </div>

      <!-- Split body: overview pane + candidate pane -->
      <div class="ta-split-body" id="ta-split-body">

        <!-- Class overview (left 45%) -->
        <div class="ta-overview-pane" id="ta-overview-pane">
          <div class="ta-pane-head">Classes</div>
          <div class="ta-overview-list" id="ta-overview-list">
            <div class="ta-empty-msg" id="ta-overview-empty">Select a course</div>
          </div>
        </div>

        <!-- Candidate panel (right 55%) -->
        <div class="ta-candidate-pane" id="ta-candidate-pane">
          <div class="ta-pane-head">Candidates</div>
          <div class="ta-candidate-body" id="ta-candidate-body">
            <div class="ta-cand-placeholder" id="ta-cand-placeholder">Select a class to load candidates</div>

            <!-- Candidate table shell (data-label attrs for responsive card mode ≤820px) -->
            <table class="pr-table" id="ta-cand-table" style="display:none">
              <thead>
                <tr>
                  <th data-label="#">#</th>
                  <th>Teacher</th>
                  <th>Category</th>
                  <th>Checks</th>
                  <th>Score</th>
                  <th></th>
                </tr>
              </thead>
              <tbody id="ta-cand-tbody">
                <!-- rows injected by renderCandidates() -->
              </tbody>
            </table>
          </div>
        </div>

      </div><!-- /ta-split-body -->
    </div><!-- /ta-main -->
  </div><!-- /ta-layout -->

  <!-- Lock dialog (ADR-013: native <dialog> with showModal() for shadow-DOM top-layer) -->
  <dialog class="ta-lock" id="ta-lock-dialog" aria-label="Pick a teacher to lock">
    <div class="ta-lp-header">
      <span id="ta-lp-title">Lock teacher</span>
      <button class="ta-lp-close" id="ta-lp-close" aria-label="Close">&times;</button>
    </div>
    <div class="ta-lp-error" id="ta-lp-error"></div>
    <div class="ta-lp-body" id="ta-lp-body"></div>
  </dialog>

  <!-- Toast container -->
  <div class="ta-toast-container" id="ta-toast-container"></div>

  <!-- Capacity heatmap overlay -->
  <div class="ta-capacity-view" id="ta-capacity-view">
    <div class="ta-capacity-header">
      <h2>Capacity Matrix (UK time)</h2>
      <div class="ta-cap-tabs">
        <button class="ta-cap-tab active" data-weeks="4">4w</button>
        <button class="ta-cap-tab" data-weeks="8">8w</button>
        <button class="ta-cap-tab" data-weeks="12">12w</button>
      </div>
      <input type="date" class="ta-cap-from-date" id="ta-cap-from-date" title="Window start date">
      <select class="ta-cap-subject" id="ta-cap-subject" title="Filter by subject">
        <option value="">All subjects</option>
      </select>
      <button class="ta-cap-showall" id="ta-cap-showall" title="Toggle overnight rows">07–20 only</button>
      <span class="ta-cap-spacer"></span>
      <span class="ta-cap-updated" id="ta-capacity-updated"></span>
      <button class="ta-capacity-close" id="ta-capacity-close">✕ Close</button>
    </div>
    <div class="ta-capacity-body" id="ta-capacity-body">
      <div class="ta-empty-msg">Loading…</div>
    </div>
  </div>

</div><!-- /ta-root -->
`;

  /* ─────────────────────────────────────────────────────────────
     Custom Element
     ───────────────────────────────────────────────────────────── */
  class TeacherAllocation extends HTMLElement {
    static get observedAttributes() { return ['pr-result', 'pr-config', 'pr-denied']; }

    connectedCallback() {
      if (this._mounted) return; this._mounted = true;
      this.sr = this.attachShadow({ mode: 'open' });
      this.sr.innerHTML = `<style>${STYLE}</style>${MARKUP}`;

      this._pending = new Map(); this._seq = 0; this.IS_MOCK = true;

      const bridgeCall = (method, ...args) => {
        const reqId = `r${++this._seq}`;
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => { this._pending.delete(reqId); reject(new Error('Bridge timeout: ' + method)); }, 30000);
          this._pending.set(reqId, { resolve, reject, timer });
          this.dispatchEvent(new CustomEvent('pr-call', { detail: { reqId, method, args }, bubbles: true, composed: true }));
        });
      };
      this._bridgeCall = bridgeCall;
      this._test_bridgeCall = bridgeCall;   // 仅测试用

      // —— 消费 upgrade 前已设置的 attribute（生命周期：attrChanged 可能先于 connectedCallback；修 IS_MOCK 被盖回的 bug）——
      ['pr-config', 'pr-denied', 'pr-result'].forEach((n) => { const v = this.getAttribute(n); if (v != null) this._consume(n, v); });

      // Show mock badge if still in mock mode after consuming attributes
      if (this.IS_MOCK) {
        const badge = this.sr.getElementById('ta-mock-badge');
        if (badge) badge.classList.add('visible');
      }

      // ── Chunk 2: wire state + api shims + load-courses + sidebar render ──
      this._initAllocator();
    }

    /* Called once from connectedCallback — defines state, mock data, api shims,
       render helpers, and wires the "Load courses" button and topbar reload.      */
    _initAllocator() {
      const self   = this;
      const sr     = this.sr;

      /* ── MOCK DATA ──────────────────────────────────────────────── */
      const MOCK = {};

      MOCK.courses = [
        { courseId: 'ABBA-ST1-Y11-16092025', school: 'Sample Academy', yearGroup: 'Year 11', termInfo: 'Term 4', sendFlag: true,  behaviourFlag: true  },
        { courseId: 'VPS-AP1-Y8-10122025',   school: 'Demo Park',      yearGroup: 'Year 8',  termInfo: 'Term 3', sendFlag: false, behaviourFlag: false },
        { courseId: 'KSA-ST2-Y10-15012026',  school: 'Demo Academy',    yearGroup: 'Year 10', termInfo: 'Term 4', sendFlag: false, behaviourFlag: true  },
      ];

      MOCK.MY_ID = 'mock-me';
      MOCK.ownership = {
        'ABBA-ST1-Y11-16092025': { ownerWixMemberId: '', ownerName: '', claimedAt: null },
        'VPS-AP1-Y8-10122025':   { ownerWixMemberId: 'mock-me', ownerName: 'You', claimedAt: new Date(Date.now() - 3600000).toISOString() },
        'KSA-ST2-Y10-15012026':  { ownerWixMemberId: 'mock-anna', ownerName: 'Anna', claimedAt: new Date(Date.now() - 7200000).toISOString() }
      };

      function _mockOwnership(courseId) {
        const o = MOCK.ownership[courseId] || { ownerWixMemberId: '', ownerName: '', claimedAt: null };
        const claimed = !!o.ownerWixMemberId;
        const isMine  = claimed && o.ownerWixMemberId === MOCK.MY_ID;
        return { ...o, claimed, isMine, isReadOnly: claimed && !isMine };
      }

      MOCK.classes = {
        'ABBA-ST1-Y11-16092025': [
          { classId:'ABBA-ST1-Y11-ENGLISH-G1', subject:'English Language', weekday:'Wednesday', weekdays:['Wednesday'],           time:'08:15–08:45', instances:5,  assignmentStatus:'Unassigned',  assignedTeacherName:'',                  assignedTeacherLarkId:'' },
          { classId:'ABBA-ST1-Y11-ENGLISH-G2', subject:'English Language', weekday:'Wednesday', weekdays:['Wednesday'],           time:'09:00–09:30', instances:5,  assignmentStatus:'Reserved',    assignedTeacherName:'Jessica M. Clarke', assignedTeacherLarkId:'on_abc', assignedByWixMemberId:'mock-anna' },
          { classId:'ABBA-ST1-Y11-MATHS-G1',   subject:'Mathematics',      weekday:'Monday',    weekdays:['Monday','Thursday'],   time:'14:00–14:30', instances:10, assignmentStatus:'Confirmed',   assignedTeacherName:'Priya Nair',         assignedTeacherLarkId:'on_def', assignedByWixMemberId:'mock-me' },
          { classId:'ABBA-ST1-Y11-SCIENCE-G1', subject:'Physics',          weekday:'Monday',    weekdays:['Monday'],              time:'11:00–11:30', instances:5,  assignmentStatus:'Unassigned',  assignedTeacherName:'',                  assignedTeacherLarkId:'' },
          { classId:'ABBA-ST1-Y11-HISTORY-G1', subject:'History',          weekday:'Tuesday',   weekdays:['Tuesday','Wednesday'], time:'13:15–13:45', instances:8,  assignmentStatus:'Unassigned',  assignedTeacherName:'',                  assignedTeacherLarkId:'' },
          { classId:'ABBA-ST1-Y11-GEO-G1', subject:'Geography', weekday:'Monday', weekdays:['Monday','Wednesday','Friday'], time:'10:00–10:30', instances:12, assignmentStatus:'Partial', assignedTeacherName:'Sarah (Mon)', assignedTeacherLarkId:'on_part_a', assignedByWixMemberId:'mock-me',
            weekdayDetails:[
              { weekday:'Monday',    status:'Reserved',   teacherName:'Sarah Mthembu', teacherLarkId:'on_part_a', instanceCount:4 },
              { weekday:'Wednesday', status:'Unassigned', teacherName:'',              teacherLarkId:'',           instanceCount:4 },
              { weekday:'Friday',    status:'Unassigned', teacherName:'',              teacherLarkId:'',           instanceCount:4 }
            ]
          },
        ],
        'VPS-AP1-Y8-10122025': [
          { classId:'VPS-AP1-Y8-MATHS-G1',   subject:'Mathematics', weekday:'Monday',    weekdays:['Monday'],    time:'09:00–09:30', instances:6, assignmentStatus:'Unassigned', assignedTeacherName:'', assignedTeacherLarkId:'' },
          { classId:'VPS-AP1-Y8-ENGLISH-G1', subject:'English',     weekday:'Wednesday', weekdays:['Wednesday'], time:'10:00–10:30', instances:6, assignmentStatus:'Unassigned', assignedTeacherName:'', assignedTeacherLarkId:'' },
        ],
        'KSA-ST2-Y10-15012026': [
          { classId:'KSA-ST2-Y10-MATHS-G1', subject:'Mathematics', weekday:'Friday', weekdays:['Friday'], time:'09:15–09:45', instances:5, assignmentStatus:'Unassigned', assignedTeacherName:'', assignedTeacherLarkId:'' },
        ],
      };

      MOCK.candidates = {
        'ABBA-ST1-Y11-ENGLISH-G1': [
          { rank:1, name:'Taryn Sandra Bennett', larkId:'on_5bc44a32', category:'Established', dbsOk:true,  subjOk:true,  effRem:47, daysAt:4 },
          { rank:2, name:'Michael O. Pryce',     larkId:'on_p02',      category:'Established', dbsOk:true,  subjOk:true,  effRem:41, daysAt:3 },
          { rank:3, name:'Aisha Lowe-Okafor',    larkId:'on_p03',      category:'Developing',  dbsOk:true,  subjOk:true,  effRem:38, daysAt:4 },
          { rank:4, name:'George Whitfield',     larkId:'on_p04',      category:'Developing',  dbsOk:true,  subjOk:false, effRem:35, daysAt:2 },
          { rank:5, name:'Fiona A. Drummond',    larkId:'on_p05',      category:'Emerging',    dbsOk:true,  subjOk:true,  effRem:29, daysAt:3 },
        ],
        _default: [
          { rank:1, name:'Alex Turner',  larkId:'on_d01', category:'Established', dbsOk:true,  subjOk:true,  effRem:44, daysAt:3 },
          { rank:2, name:'Maria Santos', larkId:'on_d02', category:'Developing',  dbsOk:true,  subjOk:true,  effRem:37, daysAt:2 },
          { rank:3, name:'James Okafor', larkId:'on_d03', category:'Developing',  dbsOk:false, subjOk:true,  effRem:31, daysAt:4 },
        ],
      };

      // Mock teacher slot availability for peak-coverage score computation.
      // {weekday}UkTime values are comma-separated start times (HH:MM), matching
      // the real CMS format that parseSlotString expects — NOT ranges like "09:00-15:00".
      // larkUserId matches the larkId in MOCK.candidates so the score join works.
      //
      // Slot-string helpers:
      //   FULL_PEAK = all 12 peak starts: 09:00,09:30,...,14:30
      //   PART_PEAK = 4 mid-peak starts: 10:00,10:30,11:00,11:30
      //   MORN_PEAK = 6 morning peak starts: 09:00,...,11:30
      //
      // Expected scores (hand-computed):
      //   Taryn:   full peak Mon–Fri → all 12 slots × DAY_FACTOR[5]=3.0 × 5 = raw 180 → 10.0
      //   Michael: PART_PEAK Tue/Wed/Thu → 4 slots × factor[3]=1.0 × 3 = raw 12 → 0.7
      //   Aisha:   2 mid-peak slots Mon–Fri → 2 × factor[5]=3.0 × 5 = raw 30 → 1.7
      //   George:  MORN_PEAK Mon/Wed/Fri → 6 × factor[3]=1.0 × 3 = raw 18 → 1.0
      //   Fiona:   full peak Mon–Fri → 10.0 (same as Taryn)
      //   Alex:    full peak Mon/Tue/Wed → 12 × factor[3]=1.0 × 3 = raw 36 → 2.0
      //   Maria:   MORN_PEAK Mon/Tue → 6 × factor[2]=0.6 × 2 = raw 7.2 → 0.4
      //   James:   full peak Wed/Thu/Fri → 12 × factor[3]=1.0 × 3 = raw 36 → 2.0
      const _FULL_PEAK_  = '09:00,09:30,10:00,10:30,11:00,11:30,12:00,12:30,13:00,13:30,14:00,14:30';
      const _PART_PEAK_  = '10:00,10:30,11:00,11:30';
      const _MORN_PEAK_  = '09:00,09:30,10:00,10:30,11:00,11:30';
      const _MID2_PEAK_  = '11:00,11:30';
      MOCK.teacherSlots = {
        ok: true, count: 8,
        teachers: [
          { teacher: 'Taryn Sandra Bennett', larkUserId: 'on_5bc44a32',
            mondayUkTime: _FULL_PEAK_, tuesdayUkTime: _FULL_PEAK_, wednesdayUkTime: _FULL_PEAK_,
            thursdayUkTime: _FULL_PEAK_, fridayUkTime: _FULL_PEAK_,
            saturdayUkTime: '', sundayUkTime: '' },
          { teacher: 'Michael O. Pryce', larkUserId: 'on_p02',
            mondayUkTime: '', tuesdayUkTime: _PART_PEAK_, wednesdayUkTime: _PART_PEAK_,
            thursdayUkTime: _PART_PEAK_, fridayUkTime: '',
            saturdayUkTime: '', sundayUkTime: '' },
          { teacher: 'Aisha Lowe-Okafor', larkUserId: 'on_p03',
            mondayUkTime: _MID2_PEAK_, tuesdayUkTime: _MID2_PEAK_, wednesdayUkTime: _MID2_PEAK_,
            thursdayUkTime: _MID2_PEAK_, fridayUkTime: _MID2_PEAK_,
            saturdayUkTime: '', sundayUkTime: '' },
          { teacher: 'George Whitfield', larkUserId: 'on_p04',
            mondayUkTime: _MORN_PEAK_, tuesdayUkTime: '', wednesdayUkTime: _MORN_PEAK_,
            thursdayUkTime: '', fridayUkTime: _MORN_PEAK_,
            saturdayUkTime: '', sundayUkTime: '' },
          { teacher: 'Fiona A. Drummond', larkUserId: 'on_p05',
            mondayUkTime: _FULL_PEAK_, tuesdayUkTime: _FULL_PEAK_, wednesdayUkTime: _FULL_PEAK_,
            thursdayUkTime: _FULL_PEAK_, fridayUkTime: _FULL_PEAK_,
            saturdayUkTime: '', sundayUkTime: '' },
          { teacher: 'Alex Turner', larkUserId: 'on_d01',
            mondayUkTime: _FULL_PEAK_, tuesdayUkTime: _FULL_PEAK_, wednesdayUkTime: _FULL_PEAK_,
            thursdayUkTime: '', fridayUkTime: '',
            saturdayUkTime: '', sundayUkTime: '' },
          { teacher: 'Maria Santos', larkUserId: 'on_d02',
            mondayUkTime: _MORN_PEAK_, tuesdayUkTime: _MORN_PEAK_, wednesdayUkTime: '',
            thursdayUkTime: '', fridayUkTime: '',
            saturdayUkTime: '', sundayUkTime: '' },
          { teacher: 'James Okafor', larkUserId: 'on_d03',
            mondayUkTime: '', tuesdayUkTime: '', wednesdayUkTime: _FULL_PEAK_,
            thursdayUkTime: _FULL_PEAK_, fridayUkTime: _FULL_PEAK_,
            saturdayUkTime: '', sundayUkTime: '' },
        ]
      };

      MOCK.assess = {
        'ABBA-ST1-Y11-16092025': [
          { classId:'ABBA-ST1-Y11-ENGLISH-G1', candidateCount:3, assignmentStatus:'Unassigned' },
          { classId:'ABBA-ST1-Y11-ENGLISH-G2', candidateCount:3, assignmentStatus:'Reserved'   },
          { classId:'ABBA-ST1-Y11-MATHS-G1',   candidateCount:3, assignmentStatus:'Confirmed'  },
          { classId:'ABBA-ST1-Y11-SCIENCE-G1', candidateCount:2, assignmentStatus:'Unassigned' },
          { classId:'ABBA-ST1-Y11-HISTORY-G1', candidateCount:0, assignmentStatus:'Unassigned' },
          { classId:'ABBA-ST1-Y11-GEO-G1',     candidateCount:3, assignmentStatus:'Partial'    },
        ],
      };

      MOCK.systemCapacity = {
        'ABBA-ST1-Y11-16092025': {
          shortageSlotCount: 2,
          affectedClassCount: 2,
          worstSlot: { weekday: 'Wednesday', utcTimeOfDay: '09:00', demand: 121, supply: 92, shortfall: 29,
                       classesInCourse: ['ABBA-ST1-Y11-ENGLISH-G1','ABBA-ST1-Y11-ENGLISH-G2'] }
        }
      };

      // Capacity heatmap mock data
      MOCK.capacitySubjects = [
        'KS1-English','KS1-Maths','KS2-English','KS2-Maths','KS2-Science',
        'KS3-English','KS3-Maths','KS3-Science','KS3-History','KS3-Geography',
        'KS4-English','KS4-Maths','KS4-Biology','KS4-Chemistry','KS4-Physics',
        'A-Level Maths','A-Level Biology','A-Level Chemistry','A-Level English','KS-Maths'
      ];

      MOCK.capacityWindow = (() => {
        const days  = ['Monday','Tuesday','Wednesday','Thursday','Friday'];
        const times = ['08:00','08:30','09:00','09:30','10:00','10:30','11:00','11:30',
                       '12:00','12:30','13:00','13:30','14:00','14:30','15:00','15:30'];
        const rows  = [];
        days.forEach(weekday => {
          times.forEach(utcTimeOfDay => {
            const isPeak = utcTimeOfDay >= '09:00' && utcTimeOfDay <= '14:30';
            const total  = isPeak ? 80 + Math.floor(Math.random() * 25) : 40 + Math.floor(Math.random() * 20);
            const busy   = Math.floor(total * (isPeak ? 0.6 : 0.3));
            const eff    = total - busy;
            const demand = (weekday === 'Monday' && utcTimeOfDay === '10:00') ? 3
                         : (weekday === 'Tuesday' && utcTimeOfDay === '09:30') ? 5 : 0;
            rows.push({ weekday, utcTimeOfDay,
              totalTeachers: total, busyTeachers: busy,
              effectiveSupply: eff, demandClasses: demand,
              shortfall: Math.max(0, demand - eff),
              wk2x: Math.floor(total * 0.72), wk3x: Math.floor(total * 0.52),
              wk4x: Math.floor(total * 0.30), wk5x: Math.floor(total * 0.18) });
          });
        });
        return rows;
      })();

      function mockDelay(ms) { return new Promise(r => setTimeout(r, ms)); }

      /* ── STATE ──────────────────────────────────────────────────── */
      const state = {
        courses: [],
        activeCourseId: null,
        activeCourse: null,
        ownership: null,
        classes: [],
        selectedClassId: null,
        candidatesByClassId: new Map(),
        classDiagnostics: new Map(),
        scanStatus: null,
        systemCapacity: null,
        loading: { courses: false, course: false, candidates: false, action: false, ownership: false },
        splitMode: new Set(),
        splitPicks: new Map(),
        splitCandidates: new Map(),
        splitDiagnostics: new Map(),
        splitCandLoading: new Set()
      };
      // Expose for testing
      self._state = state;

      /* ── API SHIMS — reference self.IS_MOCK and self._bridgeCall ── */
      const api_listCourses = async (limit) => {
        if (self.IS_MOCK) {
          await mockDelay(500);
          return { ok: true, courses: MOCK.courses.slice(0, limit) };
        }
        return self._bridgeCall('listCourses', limit);
      };

      const api_loadCourse = async (courseId) => {
        if (self.IS_MOCK) {
          await mockDelay(700);
          const course = MOCK.courses.find(c => c.courseId === courseId);
          if (!course) return { ok: false, error: 'Course not found' };
          return { ok: true, course, ownership: _mockOwnership(courseId), classes: MOCK.classes[courseId] || [] };
        }
        return self._bridgeCall('loadCourse', courseId);
      };

      const api_claimCourse = async (courseId) => {
        if (self.IS_MOCK) {
          await mockDelay(400);
          const slot = MOCK.ownership[courseId] || (MOCK.ownership[courseId] = { ownerWixMemberId: '', ownerName: '', claimedAt: null });
          if (slot.ownerWixMemberId && slot.ownerWixMemberId !== MOCK.MY_ID) {
            return { ok: false, error: 'alreadyClaimed', currentOwner: { id: slot.ownerWixMemberId, name: slot.ownerName } };
          }
          slot.ownerWixMemberId = MOCK.MY_ID;
          slot.ownerName = 'You';
          slot.claimedAt = new Date().toISOString();
          return { ok: true, ownership: _mockOwnership(courseId) };
        }
        return self._bridgeCall('claimCourse', courseId);
      };

      const api_releaseCourse = async (courseId) => {
        if (self.IS_MOCK) {
          await mockDelay(400);
          const slot = MOCK.ownership[courseId];
          if (!slot || !slot.ownerWixMemberId) return { ok: true, ownership: _mockOwnership(courseId) };
          if (slot.ownerWixMemberId !== MOCK.MY_ID) return { ok: false, error: 'notOwner' };
          slot.ownerWixMemberId = '';
          slot.ownerName = '';
          slot.claimedAt = null;
          return { ok: true, ownership: _mockOwnership(courseId) };
        }
        return self._bridgeCall('releaseCourse', courseId);
      };

      const api_computeCandidates = async (classId, weekday) => {
        if (self.IS_MOCK) {
          await mockDelay(1100);
          if (MOCK.computeCandidatesOverride) {
            const k1 = weekday ? `${classId}|${weekday}` : classId;
            if (MOCK.computeCandidatesOverride[k1]) return MOCK.computeCandidatesOverride[k1];
            if (MOCK.computeCandidatesOverride[classId]) return MOCK.computeCandidatesOverride[classId];
          }
          const cands = MOCK.candidates[classId] || MOCK.candidates._default;
          return { ok: true, candidates: cands, candidatesCount: cands.length, filterStats: null, nearMisses: [], poolSize: 151 };
        }
        if (weekday) return self._bridgeCall('computeCandidates', classId, weekday);
        return self._bridgeCall('computeCandidates', classId);
      };

      const api_reserveSplit = async (classId, slices) => {
        if (self.IS_MOCK) {
          await mockDelay(600);
          const cl = state.classes.find(c => c.classId === classId);
          const skippedAlreadyAssigned = [];
          const weekdaysCovered = [];
          if (cl && Array.isArray(cl.weekdayDetails)) {
            for (const s of slices) {
              const d = cl.weekdayDetails.find(x => x.weekday === s.weekday);
              if (d && d.status !== 'Unassigned') skippedAlreadyAssigned.push({ weekday: s.weekday, classId });
              else weekdaysCovered.push(s.weekday);
            }
          } else {
            for (const s of slices) weekdaysCovered.push(s.weekday);
          }
          return { ok: true, weekdaysCovered, skippedAlreadyAssigned };
        }
        return self._bridgeCall('reserveSplit', { classId, slices });
      };

      const api_assessCourse = async (courseId) => {
        if (self.IS_MOCK) {
          await mockDelay(800);
          const classes = MOCK.assess[courseId] || [];
          return { ok: true, courseId, classes };
        }
        return self._bridgeCall('assessCourse', courseId);
      };

      const api_reserve = async (classId, teacherLarkId, teacherName) => {
        if (self.IS_MOCK) {
          await mockDelay(600);
          return { ok: true };
        }
        return self._bridgeCall('reserve', { classId, teacherLarkId, teacherName });
      };

      const api_confirm = async (classId) => {
        if (self.IS_MOCK) {
          await mockDelay(500);
          return { ok: true };
        }
        return self._bridgeCall('confirm', { classId });
      };

      const api_release = async (classId, weekday) => {
        if (self.IS_MOCK) {
          await mockDelay(500);
          return { ok: true };
        }
        return weekday ? self._bridgeCall('release', { classId, weekday }) : self._bridgeCall('release', { classId });
      };

      const api_quickLock = async (classId, teacherLarkId, teacherName) => {
        if (self.IS_MOCK) {
          await mockDelay(550);
          if (teacherLarkId === 'mock-race') return { ok: false, error: 'raceLost', alreadyAssignedCount: 1 };
          return { ok: true };
        }
        return self._bridgeCall('quickLock', { classId, teacherLarkId, teacherName });
      };

      const api_getCapacityForCourse = async (courseId) => {
        if (self.IS_MOCK) {
          await mockDelay(450);
          const fixture = MOCK.systemCapacity && MOCK.systemCapacity[courseId];
          if (!fixture) return { ok: true, courseId, shortageSlotCount: 0, worstSlot: null, affectedClassCount: 0 };
          return { ok: true, courseId, ...fixture };
        }
        return self._bridgeCall('getCapacityForCourse', courseId);
      };

      const api_getCapacitySubjects = async () => {
        if (self.IS_MOCK) {
          await mockDelay(300);
          return { ok: true, tags: (MOCK.capacitySubjects || []) };
        }
        return self._bridgeCall('getCapacitySubjects');
      };

      const api_getCapacityForWindow = async (windowWeeks, fromDate, subjectTag) => {
        if (self.IS_MOCK) {
          await mockDelay(600);
          const baseScale = subjectTag ? 0.12 : 1;
          const dayPeaks  = { Monday:1.1, Tuesday:1.0, Wednesday:0.95, Thursday:1.05, Friday:0.9 };
          const rows = (MOCK.capacityWindow || []).map(r => {
            const hour       = parseInt(r.utcTimeOfDay.slice(0, 2));
            const timeFactor = hour < 9 ? 0.45 : hour < 10 ? 0.7 : hour < 13 ? 1.0 : hour < 15 ? 0.8 : 0.5;
            const dayFactor  = subjectTag ? (dayPeaks[r.weekday] || 1) : 1;
            const scale      = baseScale * timeFactor * dayFactor;
            const total      = Math.max(1, Math.round(r.totalTeachers * scale));
            const busy       = Math.round(r.busyTeachers * scale);
            const eff        = Math.max(0, total - busy);
            const shortfall  = Math.max(0, (r.demandClasses || 0) - eff);
            const wk2x = Math.round((r.wk2x || r.totalTeachers * 0.75) * scale);
            const wk3x = Math.round((r.wk3x || r.totalTeachers * 0.55) * scale);
            const wk4x = Math.round((r.wk4x || r.totalTeachers * 0.32) * scale);
            const wk5x = Math.round((r.wk5x || r.totalTeachers * 0.20) * scale);
            return { ...r, totalTeachers: total, busyTeachers: busy, effectiveSupply: eff, shortfall, wk2x, wk3x, wk4x, wk5x };
          });
          const qualifiedTeachers = Math.round(151 * baseScale);
          return {
            ok: true, rows, windowWeeks,
            subjectTag: subjectTag || null,
            qualifiedTeachers,
            fromDate: fromDate ? new Date(fromDate).toISOString() : new Date().toISOString(),
            msRowsScanned: windowWeeks * 12,
            lastUpdated: new Date().toISOString()
          };
        }
        return self._bridgeCall('getCapacityForWindow', { windowWeeks, fromDate, subjectTag: subjectTag || null });
      };

      const api_scanTeacherSlots = async () => {
        if (self.IS_MOCK) {
          await mockDelay(400);
          return MOCK.teacherSlots;
        }
        return self._bridgeCall('scanTeacherSlots');
      };

      /* ── HELPERS ────────────────────────────────────────────────── */
      // PR-ESC-BEGIN · 真源 tests/arch/pr-esc.canonical.txt(ARCH-017 族①)· 改模板后跑 node scripts/sync-canonical.js
      const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      // PR-ESC-END

      function shortClassId(classId) {
        const parts = classId.split('-');
        return parts.length > 3 ? parts.slice(3).join('-') : classId;
      }

      function statusClass(s) {
        if (s === 'Reserved')  return 'reserved';
        if (s === 'Confirmed') return 'confirmed';
        if (s === 'Partial')   return 'partial';
        return 'unassigned';
      }

      // Category → pr-tier class
      function catClass(category) {
        if (!category) return '';
        const k = category.toLowerCase();
        if (k === 'established') return 'est';
        if (k === 'developing')  return 'dev';
        if (k === 'emerging')    return 'emg';
        return '';
      }

      // Field shims: handle both mock names and real backend names
      function candLarkId(cd)  { return cd.larkId  ?? cd.larkUserId ?? ''; }
      function candName(cd)    { return cd.name    ?? cd.teacher    ?? ''; }
      function candDbsOk(cd)   { return cd.dbsOk  ?? (cd.dbsStatus === 'Obtained'); }
      function candSubjOk(cd)  { return cd.subjOk  ?? cd.subjectOk  ?? true; }
      function effRem(cd)      { return cd.effRem  ?? cd.effectiveRem ?? cd.effectiveRemainingAfter ?? 0; }
      function daysAt(cd)      { const v = cd.daysAt ?? cd.daysAtTime ?? cd.teacherDaysAtTime; return v == null ? '—' : v; }

      /* ── PEAK-COVERAGE SCORE PORT (frontend replica of slotScoring.js) ── */
      // Faithfully ported from:
      //   purple-ruler/src/backend/lib/availabilityParser.js → parseSlotStringFE
      //   purple-ruler/src/backend/lib/slotScoring.js        → scoreTeacherFE

      const _HHMM_RE_FE = /^\d{1,2}:\d{2}$/;

      function parseSlotStringFE(s) {
        if (!s) return [];
        const cleaned = String(s).replace(/^"|"$/g, '').trim();
        if (cleaned === 'NOT AVAILABLE' || cleaned === '') return [];
        return cleaned.split(',')
          .map(seg => seg.trim())
          .filter(Boolean)
          .map(seg => {
            const [start] = seg.split('-');
            return start.trim();
          })
          .filter(t => _HHMM_RE_FE.test(t));
      }

      const _WEEKDAYS_FE     = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
      const _FIELD_BY_DAY_FE = {
        Monday: 'mondayUkTime', Tuesday: 'tuesdayUkTime', Wednesday: 'wednesdayUkTime',
        Thursday: 'thursdayUkTime', Friday: 'fridayUkTime'
      };
      const _PEAK_HHMM_FE = (() => {
        const out = [];
        for (let h = 9; h < 15; h++) {
          out.push(String(h).padStart(2, '0') + ':00');
          out.push(String(h).padStart(2, '0') + ':30');
        }
        return out; // 12 slots: 09:00..14:30
      })();
      const _PEAK_SET_FE       = new Set(_PEAK_HHMM_FE);
      const _DAY_FACTOR_FE     = { 0: 0, 1: 0.3, 2: 0.6, 3: 1.0, 4: 1.8, 5: 3.0 };
      const _THEORETICAL_MAX_FE = _PEAK_HHMM_FE.length * _DAY_FACTOR_FE[5] * _WEEKDAYS_FE.length; // 180

      function scoreTeacherFE(teacher) {
        // Build per-day slot sets
        const byDay = {};
        for (const d of _WEEKDAYS_FE) {
          byDay[d] = parseSlotStringFE(teacher[_FIELD_BY_DAY_FE[d]] || '');
        }
        // For each peak slot, collect which weekdays offer it
        const daysBySlot = {};
        for (const d of _WEEKDAYS_FE) {
          for (const s of byDay[d]) {
            if (!_PEAK_SET_FE.has(s)) continue;
            if (!daysBySlot[s]) daysBySlot[s] = [];
            daysBySlot[s].push(d);
          }
        }
        let raw = 0;
        for (const slot of _PEAK_HHMM_FE) {
          const days   = (daysBySlot[slot] || []).length;
          const factor = _DAY_FACTOR_FE[Math.min(days, 5)] || 0;
          raw += factor * days;
        }
        const normalized = _THEORETICAL_MAX_FE > 0 ? (raw / _THEORETICAL_MAX_FE) * 10 : 0;
        return Math.round(normalized * 10) / 10; // 1 decimal
      }

      // Fetch teacher slot availability once, build Map<larkUserId → score>.
      // Also indexes by teacher name as fallback.
      async function _ensurePeakScores() {
        if (self._peakScores) return; // already fetched
        self._peakScores = new Map(); // set eagerly to prevent concurrent double-fetches
        try {
          const res = await api_scanTeacherSlots();
          if (res && res.ok && Array.isArray(res.teachers)) {
            for (const t of res.teachers) {
              const score = scoreTeacherFE(t);
              if (t.larkUserId) self._peakScores.set(t.larkUserId, score);
              if (t.teacher)    self._peakScores.set(t.teacher, score);
            }
          }
        } catch (err) {
          // non-fatal — scores will show as '—'
        }
      }

      function _peakScoreClass(score) {
        if (score == null) return 'na';
        if (score >= 7)    return 'hi';
        if (score >= 5)    return 'mid';
        if (score >= 3)    return 'lo';
        return 'red';
      }

      function _getCandScore(cd) {
        if (!self._peakScores) return null;
        const byId   = self._peakScores.get(candLarkId(cd));
        if (byId != null) return byId;
        return self._peakScores.get(candName(cd)) ?? null;
      }

      /* ── TOAST ──────────────────────────────────────────────────── */
      function toast(msg, duration) {
        duration = duration || 3000;
        const container = sr.getElementById('ta-toast-container');
        if (!container) return;
        const el = document.createElement('div');
        el.className = 'ta-toast';
        el.textContent = msg;
        container.appendChild(el);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => el.classList.add('show'));
        });
        setTimeout(() => {
          el.classList.remove('show');
          setTimeout(() => el.remove(), 250);
        }, duration);
      }

      /* ── RENDER — conflict detection (subset needed for banner + overview) ─── */
      function computeConflicts() {
        // Gather top-5 larkIds for every Unassigned class that has loaded candidates
        const unassignedWithCands = state.classes.filter(cl =>
          cl.assignmentStatus === 'Unassigned' &&
          state.candidatesByClassId.has(cl.classId)
        );
        const teacherToClasses = new Map();
        for (const cl of unassignedWithCands) {
          const cands = state.candidatesByClassId.get(cl.classId) || [];
          cands.slice(0, 5).forEach(cd => {
            const lid = candLarkId(cd);
            if (!teacherToClasses.has(lid)) teacherToClasses.set(lid, new Set());
            teacherToClasses.get(lid).add(cl.classId);
          });
        }
        const conflictedTeachers = new Map();
        teacherToClasses.forEach((classIds, larkId) => {
          if (classIds.size >= 2) conflictedTeachers.set(larkId, classIds);
        });
        return conflictedTeachers; // Map<larkId, Set<classId>>
      }

      /* ── RENDER — sidebar course list ───────────────────────────── */
      function renderSidebar() {
        const list    = sr.getElementById('ta-sidebar-list');
        const empty   = sr.getElementById('ta-sidebar-empty');
        const btn     = sr.getElementById('ta-load-courses-btn');
        const reload  = sr.getElementById('ta-topbar-reload');

        if (btn) {
          btn.disabled    = state.loading.courses;
          btn.textContent = state.loading.courses ? 'Loading…' : 'Load courses';
        }
        if (reload) {
          reload.disabled    = state.loading.courses;
          reload.textContent = state.loading.courses ? '⟳ Loading…' : '↻ Reload';
        }

        if (!list) return;

        if (state.courses.length === 0) {
          if (empty) empty.style.display = '';
          list.querySelectorAll('.ta-course-row').forEach(r => r.remove());
          return;
        }
        if (empty) empty.style.display = 'none';

        // Rebuild rows
        list.querySelectorAll('.ta-course-row').forEach(r => r.remove());
        for (const c of state.courses) {
          const row = document.createElement('div');
          row.className = 'ta-course-row' + (c.courseId === state.activeCourseId ? ' active' : '');
          row.dataset.courseId = c.courseId;

          const cid = document.createElement('span');
          cid.className = 'ta-cid';
          cid.textContent = c.courseId;

          const dots = document.createElement('span');
          dots.className = 'ta-dots';
          if (c.sendFlag) {
            const d = document.createElement('span');
            d.className = 'ta-dot ta-dot-red';
            d.title = 'LA-SEND';
            dots.appendChild(d);
          }
          if (c.behaviourFlag) {
            const d = document.createElement('span');
            d.className = 'ta-dot ta-dot-amber';
            d.title = 'Behaviour flag';
            dots.appendChild(d);
          }

          row.appendChild(cid);
          row.appendChild(dots);
          row.addEventListener('click', () => onSelectCourse(c.courseId));
          list.appendChild(row);
        }
      }

      /* ── RENDER — course banner ─────────────────────────────────── */
      function renderBanner() {
        const banner = sr.getElementById('ta-course-banner');
        if (!banner) return;
        if (!state.activeCourse) {
          banner.classList.remove('visible');
          return;
        }
        banner.classList.add('visible');
        const c = state.activeCourse;

        const nameEl = sr.getElementById('ta-banner-name');
        if (nameEl) nameEl.textContent = c.courseId;

        const metaEl = sr.getElementById('ta-banner-meta');
        if (metaEl) metaEl.textContent = `${c.school} · ${c.yearGroup} · ${c.termInfo}`;

        const sendBadge = sr.getElementById('ta-banner-send');
        const behBadge  = sr.getElementById('ta-banner-beh');
        if (sendBadge) sendBadge.style.display = c.sendFlag      ? '' : 'none';
        if (behBadge)  behBadge.style.display  = c.behaviourFlag ? '' : 'none';

        // Ownership row
        renderOwnership();

        // Health row
        const health = sr.getElementById('ta-banner-health');
        if (health) {
          health.innerHTML = '';

          const counts = { Unassigned: 0, Partial: 0, Reserved: 0, Confirmed: 0 };
          for (const cl of state.classes) counts[cl.assignmentStatus] = (counts[cl.assignmentStatus] || 0) + 1;
          const total = state.classes.length;

          const statusText = document.createElement('span');
          const partialChunk = counts.Partial > 0 ? ` · ${counts.Partial} partial` : '';
          statusText.textContent =
            `${total} class${total !== 1 ? 'es' : ''} · ${counts.Unassigned} unassigned${partialChunk} · ${counts.Reserved} reserved · ${counts.Confirmed} confirmed`;
          health.appendChild(statusText);

          const sep = () => {
            const s = document.createElement('span');
            s.className = 'ta-health-sep';
            s.textContent = '|';
            health.appendChild(s);
          };

          // Conflict summary
          const conflicts = computeConflicts();
          if (conflicts.size > 0) {
            sep();
            const conflictSpan = document.createElement('span');
            conflictSpan.className = 'ta-health-stat warn';
            conflictSpan.textContent = `⚠ ${conflicts.size} teacher conflict${conflicts.size !== 1 ? 's' : ''}`;
            conflictSpan.title = 'Same teacher appears in top candidates for 2+ unassigned classes';
            health.appendChild(conflictSpan);
          }

          // Scan status + feasibility summary
          if (state.scanStatus === 'scanning') {
            sep();
            const pill = document.createElement('span');
            pill.className = 'ta-scan-pill scanning';
            pill.textContent = 'Scanning…';
            health.appendChild(pill);
          } else if (state.scanStatus === 'done') {
            const unassigned = state.classes.filter(cl => cl.assignmentStatus === 'Unassigned');
            const scanned    = unassigned.filter(cl => state.classDiagnostics.has(cl.classId));
            const ready      = scanned.filter(cl => (state.classDiagnostics.get(cl.classId).candidateCount || 0) >= 1);
            const blocked    = scanned.filter(cl => (state.classDiagnostics.get(cl.classId).candidateCount || 0) === 0);
            const lowSupply  = scanned.filter(cl => { const n = state.classDiagnostics.get(cl.classId).candidateCount; return n >= 1 && n < 3; });
            sep();
            const pill = document.createElement('span');
            if (blocked.length === 0 && lowSupply.length === 0) {
              pill.className = 'ta-scan-pill ok';
              pill.textContent = `✓ ${ready.length} of ${unassigned.length} ready`;
            } else if (blocked.length > 0) {
              pill.className = 'ta-scan-pill warn';
              pill.textContent = `⚠ ${ready.length} of ${unassigned.length} ready · ${blocked.length} blocked`;
            } else {
              pill.className = 'ta-scan-pill warn';
              pill.textContent = `⚠ ${ready.length} of ${unassigned.length} ready · ${lowSupply.length} low supply`;
            }
            health.appendChild(pill);
          }
        }

        // Shortfall alert
        const shortfall = sr.getElementById('ta-banner-shortfall');
        if (shortfall) {
          shortfall.innerHTML = '';
          if (state.scanStatus === 'done') {
            const unassigned = state.classes.filter(cl => cl.assignmentStatus === 'Unassigned');
            const scanned    = unassigned.filter(cl => state.classDiagnostics.has(cl.classId));
            const blocked    = scanned.filter(cl => (state.classDiagnostics.get(cl.classId).candidateCount || 0) === 0);
            const lowSupply  = scanned.filter(cl => { const n = state.classDiagnostics.get(cl.classId).candidateCount; return n >= 1 && n < 3; });

            if (blocked.length > 0) {
              const line = document.createElement('div');
              line.className = 'ta-shortfall-line blocked';
              const subjects = [...new Set(blocked.map(cl => cl.subject).filter(Boolean))];
              const subjectHint = subjects.length ? ` (${subjects.join(', ')})` : '';
              line.innerHTML = `<strong>&#9940; ${blocked.length} class${blocked.length !== 1 ? 'es' : ''} blocked</strong>`
                + `<span class="ta-shortfall-detail">— no teachers pass all filters${subjectHint}</span>`;
              shortfall.appendChild(line);
            }
            if (lowSupply.length > 0) {
              const line = document.createElement('div');
              line.className = 'ta-shortfall-line low';
              line.innerHTML = `<strong>&#9888; ${lowSupply.length} class${lowSupply.length !== 1 ? 'es' : ''} low supply</strong>`
                + `<span class="ta-shortfall-detail">— only 1–2 candidates available</span>`;
              shortfall.appendChild(line);
            }
          }
        }

        // System-capacity bottleneck banner
        const sysCap = sr.getElementById('ta-banner-system-capacity');
        if (sysCap) {
          sysCap.innerHTML = '';
          const sc = state.systemCapacity;
          if (sc && sc.worstSlot) {
            const w = sc.worstSlot;
            const wd = (w.weekday || '').slice(0, 3);
            const slotsTxt = sc.shortageSlotCount > 1 ? ` (${sc.shortageSlotCount} slots total)` : '';
            sysCap.innerHTML =
              `<strong>&#9888; System capacity</strong>`
              + ` <span>${wd} ${w.utcTimeOfDay} UTC short by ${w.shortfall}</span>`
              + ` <span class="ta-sc-detail">— ${sc.affectedClassCount} class${sc.affectedClassCount !== 1 ? 'es' : ''} in this course affected${slotsTxt}</span>`;
          }
        }
      }

      /* §6.9 Course Ownership UI */
      function renderOwnership() {
        const row   = sr.getElementById('ta-banner-ownership');
        const mainEl = sr.getElementById('ta-main');
        if (!row) return;
        row.innerHTML = '';
        if (mainEl) mainEl.classList.remove('readonly');

        const own = state.ownership;
        if (!own) return;

        const badge = document.createElement('span');
        badge.className = 'ta-owner-badge ' + (own.isMine ? 'mine' : (own.claimed ? 'theirs' : 'unclaimed'));
        let badgeText;
        if (own.isMine) {
          const since = own.claimedAt ? ` · since ${formatClaimedAt(own.claimedAt)}` : '';
          badgeText = `\u{1F7E2} Owned by you${since}`;
        } else if (own.claimed) {
          const since = own.claimedAt ? ` · since ${formatClaimedAt(own.claimedAt)}` : '';
          badgeText = `\u{1F512} Owned by ${own.ownerName || 'another operator'}${since}`;
        } else {
          badgeText = '⚪ Unclaimed';
        }
        badge.textContent = badgeText;
        row.appendChild(badge);

        // Claim / Release buttons — wired in Chunk 4
        const btn = document.createElement('button');
        btn.className = 'ta-owner-btn ' + (own.claimed && own.isMine ? '' : (own.claimed ? '' : 'claim'));
        btn.disabled = !!state.loading.ownership;
        if (own.claimed && own.isMine) {
          btn.textContent = 'Release ownership';
          btn.addEventListener('click', onReleaseCourse);
        } else if (!own.claimed) {
          btn.textContent = 'Claim ownership';
          btn.addEventListener('click', onClaimCourse);
        } else {
          btn.style.display = 'none';
        }
        if (btn.style.display !== 'none') row.appendChild(btn);

        if (own.isReadOnly && mainEl) {
          mainEl.classList.add('readonly');
          const note = document.createElement('span');
          note.style.cssText = 'color: var(--pr-faint); font-size:11px';
          note.textContent = '(actions disabled — only the owner can edit)';
          row.appendChild(note);
        }
      }

      function formatClaimedAt(iso) {
        if (!iso) return '';
        try {
          const d = new Date(iso);
          if (isNaN(d.getTime())) return '';
          return d.toLocaleString(undefined, { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' });
        } catch (_) { return ''; }
      }

      /* ── RENDER — class overview ─────────────────────────────────── */
      function renderOverview() {
        const listEl  = sr.getElementById('ta-overview-list');
        const emptyEl = sr.getElementById('ta-overview-empty');
        if (!listEl) return;

        listEl.querySelectorAll('.ta-class-row').forEach(r => r.remove());

        if (state.classes.length === 0) {
          if (emptyEl) emptyEl.style.display = '';
          return;
        }
        if (emptyEl) emptyEl.style.display = 'none';

        const conflicts = computeConflicts();
        const conflictedClassIds = new Set();
        conflicts.forEach(classIds => classIds.forEach(cid => conflictedClassIds.add(cid)));

        for (const cl of state.classes) {
          const row = document.createElement('div');
          row.className = 'ta-class-row' + (cl.classId === state.selectedClassId ? ' selected' : '');
          row.dataset.classId = cl.classId;

          // status dot
          const dot = document.createElement('span');
          dot.className = 'ta-status-dot ' + statusClass(cl.assignmentStatus);
          row.appendChild(dot);

          // info block
          const info = document.createElement('div');
          info.className = 'ta-cls-info';

          const nameEl = document.createElement('div');
          nameEl.className = 'ta-cls-name';
          nameEl.textContent = shortClassId(cl.classId);
          info.appendChild(nameEl);

          const schedEl = document.createElement('div');
          schedEl.className = 'ta-cls-sched';
          const wdLabel = (cl.weekdays && cl.weekdays.length > 1) ? cl.weekdays.join(' / ') : (cl.weekday || '');
          schedEl.textContent = `${wdLabel} ${cl.time} · ${cl.instances}×`;
          info.appendChild(schedEl);

          const assignEl = document.createElement('div');
          assignEl.className = 'ta-cls-assign';
          if (cl.assignmentStatus === 'Reserved' || cl.assignmentStatus === 'Confirmed') {
            assignEl.textContent = cl.assignedTeacherName || '—';
          } else if (state.candidatesByClassId.has(cl.classId)) {
            const cands = state.candidatesByClassId.get(cl.classId);
            if (cands.length > 0) {
              const preview = cands.slice(0, 2).map(cd => candName(cd).split(' ')[0]).join(', ');
              const em = document.createElement('em');
              em.textContent = preview + (cands.length > 2 ? '…' : '');
              assignEl.appendChild(em);
            } else {
              const em = document.createElement('em');
              em.textContent = 'No candidates';
              assignEl.appendChild(em);
            }
          } else {
            const em = document.createElement('em');
            em.textContent = 'click to load';
            assignEl.appendChild(em);
          }
          info.appendChild(assignEl);
          row.appendChild(info);

          // Scan icon for Unassigned/Partial
          if (cl.assignmentStatus === 'Unassigned') {
            const scan = document.createElement('span');
            const diag = state.classDiagnostics.get(cl.classId);
            if (!diag || diag.candidateCount === null || diag.candidateCount === undefined) {
              scan.className = 'ta-scan-icon';
              scan.textContent = '·';
              scan.title = 'Not yet scanned';
            } else if (diag.candidateCount >= 3) {
              scan.className = 'ta-scan-icon ok';
              scan.textContent = '✓';
              scan.title = '3+ candidates available';
            } else if (diag.candidateCount >= 1) {
              scan.className = 'ta-scan-icon low';
              scan.textContent = '⚠';
              scan.title = `${diag.candidateCount} candidate${diag.candidateCount !== 1 ? 's' : ''} — low supply`;
            } else {
              scan.className = 'ta-scan-icon warn';
              scan.textContent = '✕';
              scan.title = 'No candidates found';
            }
            row.appendChild(scan);
          } else if (cl.assignmentStatus === 'Partial') {
            const scan = document.createElement('span');
            scan.className = 'ta-scan-icon low';
            scan.textContent = '◐';
            const unassignedDays = Array.isArray(cl.weekdayDetails)
              ? cl.weekdayDetails.filter(d => d.status === 'Unassigned').map(d => d.weekday).join(', ')
              : '';
            scan.title = unassignedDays ? `Partial — ${unassignedDays} still need a teacher` : 'Partial coverage';
            row.appendChild(scan);
          }

          // Conflict icon
          const icon = document.createElement('span');
          icon.className = 'ta-conflict-icon' + (conflictedClassIds.has(cl.classId) ? ' visible' : '');
          icon.title = 'Same teacher in top candidates for multiple classes';
          icon.textContent = '⚠';
          row.appendChild(icon);

          // Row primary action button
          const primary = buildRowPrimaryBtn(cl);
          if (primary) row.appendChild(primary);

          row.addEventListener('click', () => onSelectClass(cl.classId));
          listEl.appendChild(row);
        }
      }

      /* §6.8 Build the primary action button for a class row. */
      function buildRowPrimaryBtn(cl) {
        const status = cl.assignmentStatus;
        const btn = document.createElement('button');
        btn.className = 'ta-row-primary-btn';
        btn.disabled = !!state.loading.action;

        if (status === 'Unassigned') {
          btn.classList.add('lock');
          btn.textContent = 'Lock';
          btn.title = 'Pick a teacher and confirm in one click';
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            openLockDialog(cl.classId);
          });
        } else if (status === 'Reserved') {
          const myId = state.ownership?.ownerWixMemberId || '';
          const reservedByMe = !cl.assignedByWixMemberId || cl.assignedByWixMemberId === myId;
          if (reservedByMe) {
            btn.classList.add('confirm');
            btn.textContent = 'Confirm';
            btn.title = `Confirm reservation of ${cl.assignedTeacherName || 'teacher'}`;
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              onConfirm(cl.classId);
            });
          } else {
            btn.classList.add('view');
            btn.textContent = 'View';
            btn.disabled = true;
            btn.title = 'Reserved by another operator — read-only';
          }
        } else if (status === 'Confirmed') {
          btn.classList.add('release');
          btn.textContent = 'Release';
          btn.title = `Release ${cl.assignedTeacherName || 'teacher'}`;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            onRelease(cl.classId);
          });
        } else if (status === 'Partial') {
          btn.classList.add('view');
          btn.textContent = 'Open';
          btn.title = 'Partial coverage — open class to add remaining weekdays';
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            onSelectClass(cl.classId);
          });
        } else {
          return null;
        }
        return btn;
      }

      /* ── RENDER — candidate panel ────────────────────────────────── */
      function renderCandidates() {
        const body        = sr.getElementById('ta-candidate-body');
        const placeholder = sr.getElementById('ta-cand-placeholder');
        const tableShell  = sr.getElementById('ta-cand-table');
        if (!body) return;

        // Clear dynamic content (preserve placeholder + static table shell)
        Array.from(body.children).forEach(el => {
          if (el !== placeholder && el !== tableShell) el.remove();
        });
        if (tableShell) tableShell.style.display = 'none';

        if (!state.selectedClassId) {
          if (placeholder) placeholder.style.display = '';
          return;
        }
        if (placeholder) placeholder.style.display = 'none';

        const cl = state.classes.find(c => c.classId === state.selectedClassId);
        if (!cl) return;

        const conflicts = computeConflicts();

        // --- Class header ---
        const header = document.createElement('div');
        header.className = 'ta-cand-class-header';

        const cname = document.createElement('span');
        cname.className = 'ta-cand-class-name';
        cname.textContent = shortClassId(cl.classId);
        header.appendChild(cname);

        const statusBadge = document.createElement('span');
        statusBadge.className = 'ta-status-badge ' + statusClass(cl.assignmentStatus);
        statusBadge.textContent = cl.assignmentStatus;
        header.appendChild(statusBadge);

        // Split toggle button
        if ((cl.assignmentStatus === 'Unassigned' || cl.assignmentStatus === 'Partial')
            && cl.weekdays && cl.weekdays.length >= 2) {
          const splitBtn = document.createElement('button');
          splitBtn.className = 'ta-split-toggle-btn';
          const label = cl.assignmentStatus === 'Partial' ? '+ Add coverage' : '÷ Split';
          splitBtn.textContent = state.splitMode.has(cl.classId) ? '✕ Cancel split' : label;
          splitBtn.addEventListener('click', () => onToggleSplit(cl.classId));
          header.appendChild(splitBtn);
        }

        body.appendChild(header);

        // --- Action row (Confirm / Release stubs) ---
        if (cl.assignmentStatus === 'Reserved' || cl.assignmentStatus === 'Confirmed') {
          const actionRow = document.createElement('div');
          actionRow.className = 'ta-action-row';

          if (cl.assignmentStatus === 'Reserved') {
            const confirmBtn = document.createElement('button');
            confirmBtn.className = 'ta-action-btn confirm';
            confirmBtn.textContent = 'Confirm';
            confirmBtn.disabled = state.loading.action;
            confirmBtn.addEventListener('click', () => onConfirm(cl.classId));
            actionRow.appendChild(confirmBtn);
          }

          const releaseBtn = document.createElement('button');
          releaseBtn.className = 'ta-action-btn release';
          releaseBtn.textContent = 'Release';
          releaseBtn.disabled = state.loading.action;
          releaseBtn.addEventListener('click', () => onRelease(cl.classId));
          actionRow.appendChild(releaseBtn);

          body.appendChild(actionRow);
        }

        // --- Assigned teacher banner ---
        if ((cl.assignmentStatus === 'Reserved' || cl.assignmentStatus === 'Confirmed') && cl.assignedTeacherName) {
          const aBanner = document.createElement('div');
          aBanner.className = 'ta-assigned-banner';
          const lbl = document.createElement('span');
          lbl.className = 'ta-at-label';
          lbl.textContent = cl.assignmentStatus === 'Confirmed' ? 'Confirmed:' : 'Reserved:';
          const nm = document.createElement('span');
          nm.className = 'ta-at-name';
          nm.textContent = cl.assignedTeacherName;
          aBanner.appendChild(lbl);
          aBanner.appendChild(nm);
          body.appendChild(aBanner);
        }

        // --- Per-weekday coverage list (Partial class) ---
        if (cl.assignmentStatus === 'Partial' && Array.isArray(cl.weekdayDetails)) {
          const list = document.createElement('div');
          list.className = 'ta-wcl';
          const head = document.createElement('div');
          head.className = 'ta-wcl-head';
          head.textContent = 'Coverage by weekday';
          list.appendChild(head);
          for (const d of cl.weekdayDetails) {
            if (d.status === 'Unassigned') continue;
            const wrow = document.createElement('div');
            wrow.className = 'ta-wcl-row';
            const dot = document.createElement('span');
            dot.className = 'ta-wcl-status-dot ' + statusClass(d.status);
            const wdEl = document.createElement('span');
            wdEl.className = 'ta-wcl-wd';
            wdEl.textContent = d.weekday;
            const nmEl = document.createElement('span');
            nmEl.className = 'ta-wcl-name';
            nmEl.textContent = d.teacherName || '—';
            const relBtn = document.createElement('button');
            relBtn.className = 'ta-wcl-release-btn';
            relBtn.textContent = `Release ${d.weekday.slice(0, 3)}`;
            relBtn.disabled = state.loading.action;
            relBtn.title = `Release ${d.teacherName || 'teacher'} from ${d.weekday} — other weekdays untouched`;
            relBtn.addEventListener('click', () => onReleaseWeekday(cl.classId, d.weekday));
            wrow.appendChild(dot);
            wrow.appendChild(wdEl);
            wrow.appendChild(nmEl);
            wrow.appendChild(relBtn);
            list.appendChild(wrow);
          }
          body.appendChild(list);
        }

        // --- Pending coverage panel (Partial class unassigned weekdays) ---
        if (cl.assignmentStatus === 'Partial' && Array.isArray(cl.weekdayDetails)) {
          const unassigned = cl.weekdayDetails.filter(d => d.status === 'Unassigned');
          if (unassigned.length > 0) {
            const pc = document.createElement('div');
            pc.className = 'ta-pending-panel';
            const pcHead = document.createElement('div');
            pcHead.className = 'ta-pc-head';
            pcHead.innerHTML = `<strong>&#9888; Pending coverage</strong> — ${unassigned.length} weekday${unassigned.length !== 1 ? 's' : ''} still need a teacher`;
            pc.appendChild(pcHead);
            const pcList = document.createElement('div');
            pcList.className = 'ta-pc-list';
            pcList.textContent = unassigned.map(d => d.weekday).join(', ');
            pc.appendChild(pcList);
            const pcHint = document.createElement('div');
            pcHint.className = 'ta-pc-hint';
            pcHint.textContent = 'Click "+ Add coverage" above to assign the remaining weekday(s).';
            pc.appendChild(pcHint);
            body.appendChild(pc);
          }
        }

        // --- LA-SEND notice ---
        if (state.activeCourse && state.activeCourse.sendFlag) {
          const notice = document.createElement('div');
          notice.className = 'ta-send-notice';
          notice.innerHTML = '<strong>⚡ LA-SEND</strong>&nbsp;This course requires a SEND-qualified teacher.';
          body.appendChild(notice);
        }

        // --- Split mode: render per-weekday sections ---
        if (state.splitMode.has(cl.classId)) {
          renderSplitBody(body, cl);
          return;
        }

        // --- Loading spinner ---
        if (state.loading.candidates && !state.candidatesByClassId.has(cl.classId)) {
          const spinRow = document.createElement('div');
          spinRow.className = 'ta-spinner-row';
          const sp = document.createElement('span');
          sp.className = 'ta-spinner';
          spinRow.appendChild(sp);
          spinRow.appendChild(document.createTextNode(' Loading candidates…'));
          body.appendChild(spinRow);
          return;
        }

        // --- Candidates table ---
        const cands = state.candidatesByClassId.get(cl.classId);
        if (!cands) {
          const msg = document.createElement('div');
          msg.className = 'ta-cand-placeholder';
          msg.textContent = 'Candidates not loaded yet';
          body.appendChild(msg);
          return;
        }
        if (cands.length === 0) {
          const msg = document.createElement('div');
          msg.className = 'ta-cand-placeholder';
          msg.textContent = 'No candidates found';
          body.appendChild(msg);

          // Filter breakdown if available
          const diag = state.classDiagnostics.get(cl.classId);
          if (diag && diag.filterStats) {
            const fs = diag.filterStats;
            const total = diag.poolSize || 0;
            const statsBox = document.createElement('div');
            statsBox.className = 'ta-filter-stats';
            statsBox.innerHTML = '<h4>Why no candidates?</h4>';
            const ul = document.createElement('ul');
            const rows = [
              fs.noLarkId       && { label: 'No Lark ID (cannot reserve)',    count: fs.noLarkId },
              fs.dbs            && { label: 'DBS not obtained',               count: fs.dbs },
              fs.teachingStatus && { label: 'Teaching status not eligible',   count: fs.teachingStatus },
              fs.laSend         && { label: 'LA-SEND qualification missing',  count: fs.laSend },
              fs.subject        && { label: 'Subject not matched',            count: fs.subject },
              fs.time           && { label: 'No availability at class time',  count: fs.time },
            ].filter(Boolean);
            for (const r of rows) {
              const li = document.createElement('li');
              li.innerHTML = `<span>${r.label}</span><span class="ta-fs-count">${r.count}</span>`;
              ul.appendChild(li);
            }
            if (rows.length === 0) {
              const li = document.createElement('li');
              li.textContent = total === 0 ? 'Teacher pool is empty' : 'Unknown reason';
              ul.appendChild(li);
            }
            statsBox.appendChild(ul);
            if (total > 0) {
              const note = document.createElement('div');
              note.style.cssText = 'margin-top:8px;font-size:11px;color:var(--pr-faint)';
              note.textContent = `Pool: ${total} teachers checked`;
              statsBox.appendChild(note);
            }
            body.appendChild(statsBox);

            // Near-miss section
            const nm = diag.nearMisses || [];
            if (nm.length > 0) {
              const FILTER_LABEL = {
                time:           '🕐 Unavailable at this time',
                subject:        '📚 Subject not matched',
                laSend:         '⚡ LA-SEND not qualified',
                dbs:            '🔒 DBS not obtained',
                teachingStatus: '📋 Teaching status ineligible'
              };
              const nmBox = document.createElement('div');
              nmBox.className = 'ta-filter-stats ta-near-miss';
              nmBox.innerHTML = '<h4>Near-miss teachers <span style="font-weight:normal;color:var(--pr-faint)">(1 filter away)</span></h4>';
              const nmUl = document.createElement('ul');
              for (const t of nm) {
                const li = document.createElement('li');
                li.style.cssText = 'flex-direction:column;align-items:flex-start;gap:2px;padding:6px 0';
                li.innerHTML =
                  `<span style="font-weight:600">${esc(t.name)}</span>` +
                  `<span style="font-size:11px;color:var(--pr-faint)">${FILTER_LABEL[t.blockedBy] || esc(t.blockedBy)} — ${esc(t.detail)}</span>`;
                nmUl.appendChild(li);
              }
              nmBox.appendChild(nmUl);
              body.appendChild(nmBox);
            }
          }
          return;
        }

        // Build conflict info for inline warnings
        const conflictInfo = new Map(); // larkId → array of other classId short names
        conflicts.forEach((classIds, larkId) => {
          const others = Array.from(classIds).filter(cid => cid !== cl.classId);
          if (others.length > 0 && classIds.has(cl.classId)) {
            conflictInfo.set(larkId, others.map(shortClassId));
          }
        });

        const tbl = document.createElement('table');
        tbl.className = 'pr-table';

        const thead = document.createElement('thead');
        thead.innerHTML = `<tr>
          <th data-label="#">#</th>
          <th>Teacher</th>
          <th>Category</th>
          <th>Checks</th>
          <th>Score</th>
          <th></th>
        </tr>`;
        tbl.appendChild(thead);

        const tbody = document.createElement('tbody');
        cands.forEach(cd => {
          const tr = document.createElement('tr');

          // rank
          const tdRank = document.createElement('td');
          tdRank.setAttribute('data-label', '#');
          tdRank.className = 'pr-num';
          tdRank.textContent = cd.rank;
          tr.appendChild(tdRank);

          // name + conflict warning
          const tdName = document.createElement('td');
          tdName.setAttribute('data-label', 'Teacher');
          const nameDiv = document.createElement('div');
          nameDiv.className = 'pr-name';
          nameDiv.textContent = candName(cd);
          tdName.appendChild(nameDiv);
          const lid = candLarkId(cd);
          if (conflictInfo.has(lid)) {
            const warn = document.createElement('div');
            warn.className = 'ta-conflict-warn';
            warn.textContent = '⚠ Also top for ' + conflictInfo.get(lid).join(', ');
            tdName.appendChild(warn);
          }
          tr.appendChild(tdName);

          // category
          const tdCat = document.createElement('td');
          tdCat.setAttribute('data-label', 'Category');
          const pill = document.createElement('span');
          pill.className = 'pr-tier ' + catClass(cd.category);
          pill.textContent = cd.category ? cd.category.substring(0, 3).toUpperCase() : '?';
          tdCat.appendChild(pill);
          tr.appendChild(tdCat);

          // Checks: DBS + Subject merged into one cell
          const tdChecks = document.createElement('td');
          tdChecks.setAttribute('data-label', 'Checks');
          const checksDiv = document.createElement('div');
          checksDiv.className = 'ta-checks-cell';
          const dbsPair = document.createElement('span');
          dbsPair.className = 'ta-check-pair';
          dbsPair.innerHTML = (candDbsOk(cd)
            ? '<span class="ta-check-ok">&#10003;</span>'
            : '<span class="ta-check-no">&#10007;</span>') +
            '<span class="ta-check-pair-label">DBS</span>';
          const subjPair = document.createElement('span');
          subjPair.className = 'ta-check-pair';
          subjPair.innerHTML = (candSubjOk(cd)
            ? '<span class="ta-check-ok">&#10003;</span>'
            : '<span class="ta-check-no">&#10007;</span>') +
            '<span class="ta-check-pair-label">Subj</span>';
          checksDiv.appendChild(dbsPair);
          checksDiv.appendChild(subjPair);
          tdChecks.appendChild(checksDiv);
          tr.appendChild(tdChecks);

          // Peak-coverage Score (0–10), display-only
          const tdScore = document.createElement('td');
          tdScore.setAttribute('data-label', 'Score');
          const rawScore = _getCandScore(cd);
          const scoreSpan = document.createElement('span');
          scoreSpan.className = 'ta-peak-score ' + _peakScoreClass(rawScore);
          scoreSpan.textContent = rawScore != null ? String(rawScore) : '—';
          tdScore.appendChild(scoreSpan);
          tr.appendChild(tdScore);

          // Reserve button
          const tdBtn = document.createElement('td');
          if (cl.assignmentStatus === 'Unassigned') {
            const btn = document.createElement('button');
            btn.className = 'ta-reserve-btn';
            btn.textContent = 'Reserve';
            btn.disabled = !!state.loading.action;
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              onReserve(cl.classId, candLarkId(cd), candName(cd));
            });
            tdBtn.appendChild(btn);
          }
          tr.appendChild(tdBtn);

          tbody.appendChild(tr);
        });

        tbl.appendChild(tbody);
        body.appendChild(tbl);
      }

      /* ── §6.6 SPLIT ASSIGNMENT ─────────────────────────────────── */

      function onToggleSplit(classId) {
        if (state.splitMode.has(classId)) {
          state.splitMode.delete(classId);
          state.splitPicks.delete(classId);
        } else {
          state.splitMode.add(classId);
          state.splitPicks.set(classId, new Map());
          // Kick off candidate loading for each weekday
          const cl = state.classes.find(c => c.classId === classId);
          if (cl && cl.weekdays) {
            for (const wd of cl.weekdays) loadSplitCandidates(classId, wd);
          }
        }
        renderCandidates();
      }

      async function loadSplitCandidates(classId, weekday) {
        const key = `${classId}:${weekday}`;
        if (state.splitCandidates.has(key) || state.splitCandLoading.has(key)) return;
        state.splitCandLoading.add(key);
        renderCandidates();
        try {
          const res = await api_computeCandidates(classId, weekday);
          if (!res.ok) { toast('Failed to load candidates for ' + weekday + ': ' + (res.error || '')); return; }
          state.splitCandidates.set(key, res.candidates || []);
          state.splitDiagnostics.set(key, {
            candidateCount: res.candidatesCount || 0,
            filterStats: res.filterStats || null,
            poolSize: res.poolSize || 0,
            nearMisses: res.nearMisses || []
          });
        } catch (err) {
          toast('Error loading ' + weekday + ': ' + err.message);
        } finally {
          state.splitCandLoading.delete(key);
          renderCandidates();
        }
      }

      function onSplitPick(classId, weekday, teacherLarkId, teacherName) {
        if (!state.splitPicks.has(classId)) state.splitPicks.set(classId, new Map());
        state.splitPicks.get(classId).set(weekday, { teacherLarkId, teacherName });
        renderCandidates();
      }

      async function onCommitSplit(classId) {
        if (state.loading.action) return;
        const picks = state.splitPicks.get(classId);
        const cl = state.classes.find(c => c.classId === classId);
        if (!picks || !cl) return;

        const slices = [...picks.entries()].map(([weekday, p]) => ({
          weekday, teacherLarkId: p.teacherLarkId, teacherName: p.teacherName
        }));

        state.loading.action = true;
        renderCandidates();
        try {
          const res = await api_reserveSplit(classId, slices);
          if (!res.ok) { toast('Split reserve failed: ' + (res.error || 'Unknown')); return; }

          // Warn about any weekdays the backend skipped (race condition)
          if (Array.isArray(res.skippedAlreadyAssigned) && res.skippedAlreadyAssigned.length > 0) {
            const wks = [...new Set(res.skippedAlreadyAssigned.map(s => s.weekday))];
            toast(`⚠ ${wks.length} weekday${wks.length !== 1 ? 's' : ''} skipped (already assigned): ${wks.join(', ')}`, 5000);
          }

          // Merge newly-covered weekdays into cl.weekdayDetails
          const newDetails = Array.isArray(cl.weekdayDetails)
            ? cl.weekdayDetails.map(d => ({ ...d }))
            : (cl.weekdays || []).map(wd => ({ weekday: wd, status: 'Unassigned', teacherName: '', teacherLarkId: '', instanceCount: 0 }));
          for (const s of slices) {
            const d = newDetails.find(x => x.weekday === s.weekday);
            if (d && d.status === 'Unassigned') {
              d.status = 'Reserved';
              d.teacherName = s.teacherName;
              d.teacherLarkId = s.teacherLarkId;
            }
          }
          cl.weekdayDetails = newDetails;

          // Recompute class-level status
          const anyUnassigned = newDetails.some(d => d.status === 'Unassigned');
          cl.assignmentStatus = anyUnassigned ? 'Partial' : 'Reserved';

          // Display string: "FirstName (Mon) / FirstName (Thu)"
          cl.assignedTeacherName = newDetails
            .filter(d => d.teacherName)
            .map(d => d.teacherName.split(' ')[0] + ' (' + d.weekday.slice(0, 3) + ')')
            .join(' / ');
          cl.assignedTeacherLarkId = (newDetails.find(d => d.teacherLarkId) || {}).teacherLarkId || '';

          state.splitMode.delete(classId);
          state.splitPicks.delete(classId);
          toast(anyUnassigned
            ? `Partial reserve — ${slices.length} weekday${slices.length !== 1 ? 's' : ''} covered, ${newDetails.filter(d => d.status === 'Unassigned').length} still need a teacher`
            : 'Split reserved — ' + cl.assignedTeacherName);
        } catch (err) {
          toast('Error: ' + err.message);
        } finally {
          state.loading.action = false;
          renderAll();
        }
      }

      // Renders per-weekday split sections + commit/cancel footer into body
      function renderSplitBody(body, cl) {
        const classId = cl.classId;
        const weekdays = cl.weekdays || [];
        const picks = state.splitPicks.get(classId) || new Map();

        for (const wd of weekdays) {
          const key = `${classId}:${wd}`;
          const section = document.createElement('div');
          section.className = 'ta-split-section';

          // Section header
          const hdr = document.createElement('div');
          hdr.className = 'ta-split-section-header';
          const wdSpan = document.createElement('span');
          wdSpan.textContent = wd;
          hdr.appendChild(wdSpan);

          if (picks.has(wd)) {
            const badge = document.createElement('span');
            badge.className = 'ta-split-pick-badge';
            badge.textContent = '✓ ' + picks.get(wd).teacherName;
            hdr.appendChild(badge);
            const changeBtn = document.createElement('button');
            changeBtn.className = 'ta-split-change-btn';
            changeBtn.title = 'Remove selection';
            changeBtn.textContent = '×';
            changeBtn.addEventListener('click', () => {
              state.splitPicks.get(classId).delete(wd);
              renderCandidates();
            });
            hdr.appendChild(changeBtn);
          }
          section.appendChild(hdr);

          // Section body
          const secBody = document.createElement('div');
          secBody.className = 'ta-split-section-body';

          if (state.splitCandLoading.has(key)) {
            const spinRow = document.createElement('div');
            spinRow.className = 'ta-spinner-row';
            const sp = document.createElement('span'); sp.className = 'ta-spinner';
            spinRow.appendChild(sp);
            spinRow.appendChild(document.createTextNode(' Loading…'));
            secBody.appendChild(spinRow);
          } else {
            const cands = state.splitCandidates.get(key);
            if (!cands) {
              const msg = document.createElement('div');
              msg.className = 'ta-cand-placeholder';
              msg.textContent = 'Loading…';
              secBody.appendChild(msg);
            } else if (cands.length === 0) {
              const msg = document.createElement('div');
              msg.className = 'ta-cand-placeholder';
              msg.textContent = 'No candidates for ' + wd;
              secBody.appendChild(msg);
            } else {
              secBody.appendChild(buildSplitCandidateTable(cands, classId, wd, picks));
            }
          }
          section.appendChild(secBody);
          body.appendChild(section);
        }

        // Footer: commit + cancel (partial split — at least 1 pick is enough)
        const pickedCount = picks.size;
        const totalWeekdays = weekdays.length;
        const anyPicked = pickedCount > 0;
        const footer = document.createElement('div');
        footer.className = 'ta-split-footer';

        const commitBtn = document.createElement('button');
        commitBtn.className = 'ta-split-commit-btn';
        commitBtn.textContent = pickedCount === totalWeekdays
          ? 'Reserve split'
          : `Reserve ${pickedCount} day${pickedCount !== 1 ? 's' : ''}`;
        commitBtn.disabled = !anyPicked || state.loading.action;
        commitBtn.addEventListener('click', () => onCommitSplit(classId));
        footer.appendChild(commitBtn);

        if (anyPicked && pickedCount < totalWeekdays) {
          const hint = document.createElement('span');
          hint.style.cssText = 'font-size:11px;color:var(--pr-faint);align-self:center';
          hint.textContent = `${pickedCount} of ${totalWeekdays} day${totalWeekdays !== 1 ? 's' : ''} picked — remaining stay Unassigned (Partial status)`;
          footer.appendChild(hint);
        } else if (!anyPicked) {
          const hint = document.createElement('span');
          hint.style.cssText = 'font-size:11px;color:var(--pr-faint);align-self:center';
          hint.textContent = `Pick a teacher for at least one day (0/${totalWeekdays})`;
          footer.appendChild(hint);
        }

        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'ta-split-cancel-btn';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', () => onToggleSplit(classId));
        footer.appendChild(cancelBtn);

        body.appendChild(footer);
      }

      // Compact candidate table for a split weekday section
      function buildSplitCandidateTable(cands, classId, weekday, picks) {
        const tbl = document.createElement('table');
        tbl.className = 'pr-table';
        tbl.style.fontSize = '12px';

        const thead = document.createElement('thead');
        thead.innerHTML = `<tr>
          <th data-label="#">#</th><th>Teacher</th><th>Category</th><th>Checks</th><th>Score</th><th></th>
        </tr>`;
        tbl.appendChild(thead);

        const tbody = document.createElement('tbody');
        const alreadyPicked = picks.has(weekday) ? picks.get(weekday).teacherLarkId : null;

        cands.forEach(cd => {
          const tr = document.createElement('tr');

          const tdRank = document.createElement('td');
          tdRank.setAttribute('data-label', '#');
          tdRank.className = 'pr-num';
          tdRank.textContent = cd.rank;
          tr.appendChild(tdRank);

          const tdName = document.createElement('td');
          tdName.setAttribute('data-label', 'Teacher');
          const nameDiv = document.createElement('div');
          nameDiv.className = 'pr-name';
          nameDiv.textContent = candName(cd);
          tdName.appendChild(nameDiv);
          tr.appendChild(tdName);

          const tdCat = document.createElement('td');
          tdCat.setAttribute('data-label', 'Category');
          const pill = document.createElement('span');
          pill.className = 'pr-tier ' + catClass(cd.category);
          pill.textContent = cd.category ? cd.category.substring(0, 3).toUpperCase() : '?';
          tdCat.appendChild(pill);
          tr.appendChild(tdCat);

          // Checks: DBS + Subject merged
          const tdChecks = document.createElement('td');
          tdChecks.setAttribute('data-label', 'Checks');
          const checksDiv = document.createElement('div');
          checksDiv.className = 'ta-checks-cell';
          const dbsPair = document.createElement('span');
          dbsPair.className = 'ta-check-pair';
          dbsPair.innerHTML = (candDbsOk(cd)
            ? '<span class="ta-check-ok">&#10003;</span>'
            : '<span class="ta-check-no">&#10007;</span>') +
            '<span class="ta-check-pair-label">DBS</span>';
          const subjPair = document.createElement('span');
          subjPair.className = 'ta-check-pair';
          subjPair.innerHTML = (candSubjOk(cd)
            ? '<span class="ta-check-ok">&#10003;</span>'
            : '<span class="ta-check-no">&#10007;</span>') +
            '<span class="ta-check-pair-label">Subj</span>';
          checksDiv.appendChild(dbsPair);
          checksDiv.appendChild(subjPair);
          tdChecks.appendChild(checksDiv);
          tr.appendChild(tdChecks);

          // Peak-coverage Score (0–10), display-only
          const tdScore = document.createElement('td');
          tdScore.setAttribute('data-label', 'Score');
          const rawScore = _getCandScore(cd);
          const scoreSpan = document.createElement('span');
          scoreSpan.className = 'ta-peak-score ' + _peakScoreClass(rawScore);
          scoreSpan.textContent = rawScore != null ? String(rawScore) : '—';
          tdScore.appendChild(scoreSpan);
          tr.appendChild(tdScore);

          const tdBtn = document.createElement('td');
          const btn = document.createElement('button');
          btn.className = 'ta-select-btn';
          btn.textContent = alreadyPicked === candLarkId(cd) ? 'Selected' : 'Select';
          btn.disabled = alreadyPicked === candLarkId(cd);
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            onSplitPick(classId, weekday, candLarkId(cd), candName(cd));
          });
          tdBtn.appendChild(btn);
          tr.appendChild(tdBtn);

          tbody.appendChild(tr);
        });
        tbl.appendChild(tbody);
        return tbl;
      }

      /* ── ACTIONS ────────────────────────────────────────────────── */
      async function onLoadCourses() {
        if (state.loading.courses) return;
        state.loading.courses = true;
        renderSidebar();
        try {
          const res = await api_listCourses(50);
          if (!res.ok) { toast('Failed to load courses: ' + (res.error || 'Unknown error')); return; }
          state.courses = res.courses || [];
        } catch (err) {
          toast('Error: ' + err.message);
        } finally {
          state.loading.courses = false;
          renderSidebar();
        }
      }

      async function onSelectCourse(courseId) {
        if (state.loading.course) return;
        if (state.activeCourseId === courseId) return;

        const prevCourseId = state.activeCourseId;
        state.activeCourseId   = courseId;
        state.activeCourse     = null;
        state.ownership        = null;
        state.classes          = [];
        state.selectedClassId  = null;
        state.candidatesByClassId.clear();
        state.classDiagnostics.clear();
        state.scanStatus       = null;
        state.systemCapacity   = null;
        state.splitMode.clear();
        state.splitPicks.clear();
        state.splitCandidates.clear();
        state.splitDiagnostics.clear();
        state.splitCandLoading.clear();
        state.loading.course   = true;
        renderSidebar();   // highlight active row while loading

        try {
          const res = await api_loadCourse(courseId);
          if (!res.ok) { toast('Failed to load course: ' + (res.error || 'Unknown')); return; }
          state.activeCourse = res.course;
          state.ownership    = res.ownership || null;
          state.classes      = (res.classes || []).map(cl => ({ ...cl }));
        } catch (err) {
          state.activeCourseId = prevCourseId;
          toast('Error: ' + err.message);
        } finally {
          state.loading.course = false;
          renderSidebar();
          renderBanner();
          renderOverview();
          renderCandidates();
        }
      }

      async function onSelectClass(classId) {
        if (state.selectedClassId === classId) return;
        state.selectedClassId = classId;
        renderOverview();   // highlight selected row

        // Prefetch peak scores once (non-blocking — fire and forget; renderCandidates
        // reads self._peakScores which populates asynchronously)
        _ensurePeakScores();

        if (!state.candidatesByClassId.has(classId)) {
          state.loading.candidates = true;
          renderCandidates();
          try {
            const res = await api_computeCandidates(classId);
            if (res.ok) {
              state.candidatesByClassId.set(classId, res.candidates || []);
              // Store diagnostics for banner health / scan icons
              state.classDiagnostics.set(classId, {
                candidateCount: res.candidatesCount ?? (res.candidates || []).length,
                filterStats: res.filterStats || null,
                nearMisses: res.nearMisses || [],
                poolSize: res.poolSize || 0
              });
            } else {
              toast('Failed to load candidates: ' + (res.error || 'Unknown'));
            }
          } catch (err) {
            toast('Error: ' + err.message);
          } finally {
            state.loading.candidates = false;
            renderBanner();    // update health / scan icons
            renderOverview();  // update assign preview
            renderCandidates();
          }
        } else {
          renderCandidates();
        }
      }

      /* ── ACTION HANDLERS ──────────────────────────────────────── */

      /* Convenience: re-render all three data panels */
      function renderAll() {
        renderBanner();
        renderOverview();
        renderCandidates();
      }

      /* Reserve */
      async function onReserve(classId, teacherLarkId, teacherName) {
        if (state.loading.action) return;
        state.loading.action = true;
        renderAll();
        try {
          const res = await api_reserve(classId, teacherLarkId, teacherName);
          if (!res.ok) { toast('Reserve failed: ' + (res.error || 'Unknown')); return; }
          const cl = state.classes.find(c => c.classId === classId);
          if (cl) {
            cl.assignmentStatus = 'Reserved';
            cl.assignedTeacherName = teacherName;
            cl.assignedTeacherLarkId = teacherLarkId;
          }
          toast('Reserved — ' + teacherName);
        } catch (err) {
          toast('Error: ' + err.message);
        } finally {
          state.loading.action = false;
          renderAll();
        }
      }

      /* Confirm */
      async function onConfirm(classId) {
        if (state.loading.action) return;
        state.loading.action = true;
        renderAll();
        try {
          const res = await api_confirm(classId);
          if (!res.ok) { toast('Confirm failed: ' + (res.error || 'Unknown')); return; }
          const cl = state.classes.find(c => c.classId === classId);
          if (cl) cl.assignmentStatus = 'Confirmed';
          toast('Confirmed — ' + (cl ? cl.assignedTeacherName : classId));
        } catch (err) {
          toast('Error: ' + err.message);
        } finally {
          state.loading.action = false;
          renderAll();
        }
      }

      /* Release */
      async function onRelease(classId) {
        if (state.loading.action) return;
        state.loading.action = true;
        renderAll();
        try {
          const res = await api_release(classId);
          if (!res.ok) { toast('Release failed: ' + (res.error || 'Unknown')); return; }
          const cl = state.classes.find(c => c.classId === classId);
          const prevName = cl ? cl.assignedTeacherName : classId;
          if (cl) {
            cl.assignmentStatus = 'Unassigned';
            cl.assignedTeacherName = '';
            cl.assignedTeacherLarkId = '';
            if (Array.isArray(cl.weekdayDetails)) {
              cl.weekdayDetails = cl.weekdayDetails.map(d => ({ ...d, status: 'Unassigned', teacherName: '', teacherLarkId: '' }));
            }
          }
          toast('Released — ' + prevName + ' removed');
        } catch (err) {
          toast('Error: ' + err.message);
        } finally {
          state.loading.action = false;
          renderAll();
        }
      }

      /* Release a single weekday from a Partial class */
      async function onReleaseWeekday(classId, weekday) {
        if (state.loading.action) return;
        state.loading.action = true;
        renderAll();
        try {
          const res = await api_release(classId, weekday);
          if (!res.ok) { toast('Release failed: ' + (res.error || 'Unknown')); return; }
          const cl = state.classes.find(c => c.classId === classId);
          if (cl && Array.isArray(cl.weekdayDetails)) {
            const d = cl.weekdayDetails.find(x => x.weekday === weekday);
            const teacherWas = d ? d.teacherName : '';
            if (d) { d.status = 'Unassigned'; d.teacherName = ''; d.teacherLarkId = ''; }
            // Recompute class-level status from weekdayDetails
            const remaining = cl.weekdayDetails.filter(x => x.status !== 'Unassigned');
            if (remaining.length === 0) cl.assignmentStatus = 'Unassigned';
            else if (remaining.length === cl.weekdayDetails.length) cl.assignmentStatus = 'Reserved';
            else cl.assignmentStatus = 'Partial';
            cl.assignedTeacherName = remaining
              .map(x => (x.teacherName || '').split(' ')[0] + ' (' + x.weekday.slice(0, 3) + ')')
              .join(' / ');
            cl.assignedTeacherLarkId = remaining.find(x => x.teacherLarkId) ? remaining.find(x => x.teacherLarkId).teacherLarkId : '';
            toast('Released ' + (teacherWas || 'teacher') + ' from ' + weekday);
          } else {
            toast('Released ' + weekday);
          }
        } catch (err) {
          toast('Error: ' + err.message);
        } finally {
          state.loading.action = false;
          renderAll();
        }
      }

      /* §6.9 Claim / Release Course Ownership */
      async function onClaimCourse() {
        if (state.loading.ownership || !state.activeCourseId) return;
        state.loading.ownership = true;
        renderOwnership();
        try {
          const res = await api_claimCourse(state.activeCourseId);
          if (res.ok) {
            state.ownership = res.ownership;
            toast(res.alreadyMine ? 'Already owned by you' : 'Ownership claimed');
          } else if (res.error === 'alreadyClaimed') {
            toast('Already claimed by ' + ((res.currentOwner && res.currentOwner.name) || 'another operator'));
            // Refresh ownership state
            const fresh = await api_loadCourse(state.activeCourseId);
            if (fresh.ok) state.ownership = fresh.ownership;
          } else {
            toast('Claim failed: ' + (res.error || 'unknown'));
          }
        } catch (err) {
          toast('Error: ' + err.message);
        } finally {
          state.loading.ownership = false;
          renderAll();
        }
      }

      async function onReleaseCourse() {
        if (state.loading.ownership || !state.activeCourseId) return;
        if (!confirm('Release ownership of this course? Other operators will be able to claim it.')) return;
        state.loading.ownership = true;
        renderOwnership();
        try {
          const res = await api_releaseCourse(state.activeCourseId);
          if (res.ok) {
            state.ownership = res.ownership;
            toast('Ownership released');
          } else {
            toast('Release failed: ' + (res.error || 'unknown'));
          }
        } catch (err) {
          toast('Error: ' + err.message);
        } finally {
          state.loading.ownership = false;
          renderAll();
        }
      }

      /* ── §6.8 LOCK DIALOG (ADR-013: native <dialog>) ──────────── */
      const lockDialog = {
        classId: null,
        candidates: null,
        loading: false,
        locking: false
      };

      function getLockDlg() { return sr.getElementById('ta-lock-dialog'); }

      function openLockDialog(classId) {
        if (state.ownership && state.ownership.isReadOnly) {
          toast('Read-only — only the owner can lock teachers');
          return;
        }
        if (state.ownership && !state.ownership.claimed) {
          toast('Claim ownership first to lock teachers');
          return;
        }
        lockDialog.classId = classId;
        lockDialog.candidates = null;
        lockDialog.loading = true;
        lockDialog.locking = false;
        renderLockDialog();
        const dlg = getLockDlg();
        if (dlg) dlg.showModal();
        _loadLockCandidates(classId);
      }

      async function _loadLockCandidates(classId) {
        try {
          let cands = state.candidatesByClassId.get(classId);
          if (!cands) {
            const res = await api_computeCandidates(classId);
            if (!res.ok) {
              renderLockDialogError('Failed to load candidates: ' + (res.error || 'Unknown'));
              return;
            }
            cands = res.candidates || [];
            state.candidatesByClassId.set(classId, cands);
            state.classDiagnostics.set(classId, {
              candidateCount: res.candidatesCount != null ? res.candidatesCount : cands.length,
              filterStats: res.filterStats || null,
              nearMisses: res.nearMisses || [],
              poolSize: res.poolSize || 0
            });
            renderOverview(); // update scan icons
          }
          if (lockDialog.classId !== classId) return; // dialog closed/re-targeted
          lockDialog.candidates = cands.slice(0, 5);
        } catch (err) {
          renderLockDialogError('Error: ' + err.message);
        } finally {
          lockDialog.loading = false;
          renderLockDialog();
        }
      }

      function closeLockDialog() {
        const dlg = getLockDlg();
        if (dlg && dlg.open) dlg.close();
        lockDialog.classId = null;
        lockDialog.candidates = null;
        lockDialog.loading = false;
        lockDialog.locking = false;
      }

      function renderLockDialogError(msg) {
        const errEl = sr.getElementById('ta-lp-error');
        if (!errEl) return;
        errEl.textContent = msg;
        errEl.classList.add('visible');
      }

      function clearLockDialogError() {
        const errEl = sr.getElementById('ta-lp-error');
        if (!errEl) return;
        errEl.classList.remove('visible');
        errEl.textContent = '';
      }

      function renderLockDialog() {
        const titleEl = sr.getElementById('ta-lp-title');
        const body    = sr.getElementById('ta-lp-body');
        if (!body) return;
        body.innerHTML = '';
        const cl = state.classes.find(c => c.classId === lockDialog.classId);
        if (titleEl) titleEl.textContent = cl ? 'Lock teacher — ' + shortClassId(cl.classId) : 'Lock teacher';

        if (lockDialog.loading) {
          const ld = document.createElement('div');
          ld.className = 'ta-lp-loading';
          ld.textContent = 'Loading top candidates…';
          body.appendChild(ld);
          return;
        }
        const cands = lockDialog.candidates || [];
        if (cands.length === 0) {
          const em = document.createElement('div');
          em.className = 'ta-lp-empty';
          em.textContent = 'No candidates available for this class.';
          body.appendChild(em);
          return;
        }
        cands.forEach((cd, i) => {
          const row = document.createElement('div');
          row.className = 'ta-lp-cand-row';

          const rank = document.createElement('span');
          rank.className = 'ta-lp-cand-rank';
          rank.textContent = '#' + (i + 1);
          row.appendChild(rank);

          const info = document.createElement('div');
          info.className = 'ta-lp-cand-info';

          const nm = document.createElement('div');
          nm.className = 'ta-lp-cand-name';
          nm.textContent = candName(cd);
          info.appendChild(nm);

          const meta = document.createElement('div');
          meta.className = 'ta-lp-cand-meta';
          const cat    = cd.category || '';
          const remain = cd.effRem !== undefined ? cd.effRem + ' hrs left' : '';
          const days   = cd.daysAt !== undefined ? cd.daysAt + 'd/wk @ this time' : '';
          meta.textContent = [cat, remain, days].filter(Boolean).join(' · ');
          info.appendChild(meta);
          row.appendChild(info);

          const lockBtn = document.createElement('button');
          lockBtn.className = 'ta-lp-lock-btn';
          lockBtn.textContent = lockDialog.locking ? '...' : 'Lock';
          lockBtn.disabled = !!lockDialog.locking;
          lockBtn.addEventListener('click', () => doQuickLock(candLarkId(cd), candName(cd)));
          row.appendChild(lockBtn);

          body.appendChild(row);
        });
      }

      async function doQuickLock(teacherLarkId, teacherName) {
        if (lockDialog.locking || !lockDialog.classId) return;
        clearLockDialogError();
        lockDialog.locking = true;
        renderLockDialog();
        try {
          const res = await api_quickLock(lockDialog.classId, teacherLarkId, teacherName);
          if (!res.ok) {
            if (res.error === 'notOwner' || res.error === 'notClaimed') {
              toast(res.error === 'notOwner' ? 'Course owned by another operator' : 'Claim the course first');
              closeLockDialog();
              // Refresh ownership
              if (state.activeCourseId) {
                const fresh = await api_loadCourse(state.activeCourseId);
                if (fresh.ok) state.ownership = fresh.ownership;
                renderAll();
              }
              return;
            }
            const detail = res.error === 'raceLost'
              ? 'Already locked by someone else (' + (res.alreadyAssignedCount || 0) + ' rows). Pick another candidate or refresh.'
              : 'Lock failed: ' + (res.error || 'Unknown');
            renderLockDialogError(detail);
            return;
          }
          // Success: update state + close dialog
          const cl = state.classes.find(c => c.classId === lockDialog.classId);
          if (cl) {
            cl.assignmentStatus = 'Confirmed';
            cl.assignedTeacherName = teacherName;
            cl.assignedTeacherLarkId = teacherLarkId;
            cl.assignedByWixMemberId = (state.ownership && state.ownership.ownerWixMemberId) || '';
          }
          toast('Locked — ' + teacherName);
          closeLockDialog();
          renderAll();
        } catch (err) {
          renderLockDialogError('Error: ' + err.message);
        } finally {
          lockDialog.locking = false;
          renderLockDialog();
        }
      }

      /* Wire dialog close button + backdrop click */
      const lpCloseBtn = sr.getElementById('ta-lp-close');
      if (lpCloseBtn) lpCloseBtn.addEventListener('click', closeLockDialog);

      const dlgEl = sr.getElementById('ta-lock-dialog');
      if (dlgEl) {
        // Backdrop click: click on the <dialog> element itself (outside content)
        dlgEl.addEventListener('click', (e) => { if (e.target === dlgEl) closeLockDialog(); });
        // ESC is handled natively by <dialog>; sync our state on native close
        dlgEl.addEventListener('close', () => {
          lockDialog.classId = null;
          lockDialog.candidates = null;
          lockDialog.loading = false;
          lockDialog.locking = false;
        });
      }

      /* ── CAPACITY HEATMAP ──────────────────────────────────────── */
      // Day ordering for column display
      const CAP_DAY_ORDER   = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
      const CAP_PEAK_START  = '07:00';
      const CAP_PEAK_END    = '20:00';
      let capLoading     = false;
      let capShowAll     = false;
      let capActiveWeeks = 4;

      function openCapacityView() {
        const view = sr.getElementById('ta-capacity-view');
        if (view) view.classList.add('visible');
        // Set default date to today
        const dateInput = sr.getElementById('ta-cap-from-date');
        if (dateInput && !dateInput.value) {
          dateInput.value = new Date().toISOString().slice(0, 10);
        }
        populateSubjectDropdown();
        setCapActiveTab(4);
        loadCapacityWindow(4);
      }

      function closeCapacityView() {
        const view = sr.getElementById('ta-capacity-view');
        if (view) view.classList.remove('visible');
      }

      function setCapActiveTab(weeks) {
        capActiveWeeks = weeks;
        sr.querySelectorAll('.ta-cap-tab').forEach(btn => {
          btn.classList.toggle('active', parseInt(btn.dataset.weeks) === weeks);
        });
      }

      async function populateSubjectDropdown() {
        const sel = sr.getElementById('ta-cap-subject');
        if (!sel || sel.options.length > 1) return; // already populated
        try {
          const result = await api_getCapacitySubjects();
          if (!result.ok || !result.tags || !result.tags.length) return;
          // Group tags by prefix for optgroups
          const groups = {};
          result.tags.forEach(tag => {
            const m = tag.match(/^(KS\d+|A-Level|KS)/);
            const g = m ? m[1] : 'Other';
            if (!groups[g]) groups[g] = [];
            groups[g].push(tag);
          });
          sel.innerHTML = '<option value="">All subjects</option>';
          const groupOrder = Object.keys(groups).sort((a, b) => {
            const rank = s => s === 'KS' ? 99 : s.startsWith('A-') ? 10 : parseInt(s.replace('KS', '')) || 99;
            return rank(a) - rank(b);
          });
          groupOrder.forEach(g => {
            const og = document.createElement('optgroup');
            og.label = g === 'KS' ? 'KS (generic)' : g;
            groups[g].forEach(tag => {
              const opt = document.createElement('option');
              opt.value = tag; opt.textContent = tag;
              og.appendChild(opt);
            });
            sel.appendChild(og);
          });
        } catch (_) {}
      }

      async function loadCapacityWindow(weeks) {
        if (capLoading) return;
        capLoading = true;
        sr.querySelectorAll('.ta-cap-tab, #ta-cap-from-date, #ta-cap-showall').forEach(b => { b.disabled = true; });
        const bodyEl = sr.getElementById('ta-capacity-body');
        if (bodyEl) bodyEl.innerHTML = '<div class="ta-empty-msg">Loading…</div>';
        const updEl = sr.getElementById('ta-capacity-updated');
        if (updEl) updEl.textContent = '';
        try {
          const fromDate   = (sr.getElementById('ta-cap-from-date') || {}).value || null;
          const subjectTag = (sr.getElementById('ta-cap-subject')   || {}).value || null;
          const result = await api_getCapacityForWindow(weeks, fromDate, subjectTag);
          if (!result.ok) throw new Error(result.error || 'unknown error');
          renderHeatmap(result.rows, result.lastUpdated, result.windowWeeks, result.msRowsScanned,
                        result.fromDate, result.subjectTag, result.qualifiedTeachers, result.importRowsScanned);
        } catch (err) {
          if (bodyEl) bodyEl.innerHTML = '<div class="ta-empty-msg">Error: ' + esc(err.message) + '</div>';
        } finally {
          capLoading = false;
          sr.querySelectorAll('.ta-cap-tab, #ta-cap-from-date, #ta-cap-showall').forEach(b => { b.disabled = false; });
        }
      }

      function renderHeatmap(rows, lastUpdated, windowWeeks, msRowsScanned, fromDateIso, subjectTag, qualifiedTeachers, importRowsScanned) {
        const bodyEl = sr.getElementById('ta-capacity-body');
        const updEl  = sr.getElementById('ta-capacity-updated');
        if (!bodyEl) return;

        if (lastUpdated && updEl) updEl.textContent = new Date(lastUpdated).toLocaleTimeString();

        if (!rows || rows.length === 0) {
          bodyEl.innerHTML = '<div class="ta-empty-msg">No data for this window.</div>';
          return;
        }

        // Collect distinct days; preserve canonical ordering
        const daysSet = new Set();
        rows.forEach(r => daysSet.add(r.weekday));
        const days = CAP_DAY_ORDER.filter(d => daysSet.has(d));

        // Build time+day lookup
        const lookup = {};
        rows.forEach(r => {
          if (!lookup[r.utcTimeOfDay]) lookup[r.utcTimeOfDay] = {};
          lookup[r.utcTimeOfDay][r.weekday] = r;
        });

        // Time filtering: peak hours by default; toggle shows all
        const allTimes = [...new Set(rows.map(r => r.utcTimeOfDay))].sort().filter(t =>
          days.some(d => { const r = (lookup[t] || {})[d]; return r && (r.totalTeachers > 0 || r.demandClasses > 0); })
        );
        const visibleTimes = capShowAll
          ? allTimes
          : allTimes.filter(t => t >= CAP_PEAK_START && t <= CAP_PEAK_END);
        const hiddenCount = allTimes.length - visibleTimes.length;

        // Summary stats
        const totalDemand    = rows.reduce((s, r) => s + (r.demandClasses || 0), 0);
        const totalShortfall = rows.reduce((s, r) => s + (r.shortfall    || 0), 0);
        const fromLabel = fromDateIso ? new Date(fromDateIso).toLocaleDateString() : 'Today';

        let html = '<p class="ta-hm-notice">';
        html += '<strong>' + esc(fromLabel) + '</strong>, ' + (windowWeeks || '?') + '-week window';
        if (subjectTag) {
          html += ' &nbsp;·&nbsp; <strong>' + esc(subjectTag) + '</strong> &nbsp;<span style="font-weight:normal">('
                + (qualifiedTeachers || 0) + ' qualified teachers)</span>';
        }
        html += '<br>';
        if (totalDemand === 0) {
          html += 'No unassigned sessions in window &nbsp;·&nbsp; '
                + (importRowsScanned || 0).toLocaleString() + ' Lessonspace sessions scanned &nbsp;·&nbsp; '
                + 'Cell numbers = free teachers';
        } else {
          const pct = Math.round((1 - totalShortfall / totalDemand) * 100);
          html += 'Demand: <strong>' + totalDemand + '</strong> sessions &nbsp;·&nbsp; '
                + 'Shortfall: <strong>' + totalShortfall + '</strong> &nbsp;·&nbsp; '
                + 'Coverage: <strong>' + pct + '%</strong> &nbsp;·&nbsp; '
                + 'Cells: supply ÷ demand';
        }
        if (!capShowAll && hiddenCount > 0)
          html += ' &nbsp;·&nbsp; <em>' + hiddenCount + ' overnight rows hidden</em>';
        html += '</p>';

        // Collect weekly frequency values per utcTimeOfDay
        const wkFreqByTime = {};
        rows.forEach(r => {
          if (!wkFreqByTime[r.utcTimeOfDay]) {
            wkFreqByTime[r.utcTimeOfDay] = { wk2x: r.wk2x || 0, wk3x: r.wk3x || 0, wk4x: r.wk4x || 0, wk5x: r.wk5x || 0 };
          }
        });

        // Purple-scale occupancy style
        // Source used HSL green gradient (hue 0–120, red→green by occupancy).
        // Chunk 1 maps this to purple scale: low occ (free) = pr-p50 (#EDE9FE approx),
        // high occ (busy) = pr-p700 (#6D28D9 approx). We interpolate via inline style
        // using a purple hue (267°) with varying lightness: low occ → light, high occ → dark.
        // Shortfall cells (demand > supply) get --pr-red for quantitative bad signal.
        function occStyle(busy, total, hasShortfall) {
          if (!total) return 'background:#F5F3FF;color:#aaa';  // no teachers → near-white purple tint
          const occ = Math.min(1, busy / total);
          // Purple scale: 0% busy → very light (#EDE9FE like pr-p50), 100% busy → dark (#5B21B6 like pr-p700)
          // Lightness: 95% (free) → 35% (fully busy)
          const lightness = Math.round(95 - occ * 60);
          if (hasShortfall) {
            // Shortfall: quantitative bad → use a desaturated red tint (--pr-red family)
            return 'background:#FEE2E2;color:#991B1B';
          }
          return 'background:hsl(267,65%,' + lightness + '%);color:' + (lightness < 55 ? '#fff' : '#3B1A82');
        }

        // Header row
        html += '<div class="ta-hm-wrap"><table class="ta-hm-table"><thead><tr><th>UK</th>';
        days.forEach(d => { html += '<th>' + d.slice(0, 3) + '</th>'; });
        html += '<th class="ta-hm-multiday-hdr ta-hm-sep" title="Best 2-day/wk combo: max teachers free on any specific Mon-Fri pair. Always ≤ each individual day.">2x/wk</th>';
        html += '<th class="ta-hm-multiday-hdr" title="Best 3-day/wk combo: max teachers free on any specific Mon-Fri triple.">3x/wk</th>';
        html += '<th class="ta-hm-multiday-hdr" title="Best 4-day/wk combo: max teachers free on any specific Mon-Fri quad.">4x/wk</th>';
        html += '<th class="ta-hm-multiday-hdr" title="Teachers free all 5 weekdays at this time (Mon–Fri).">5x/wk</th>';
        html += '</tr></thead><tbody>';

        // Data rows (visible times only)
        visibleTimes.forEach(t => {
          html += '<tr><td class="ta-hm-time">' + t + '</td>';
          days.forEach(d => {
            const r = (lookup[t] || {})[d];
            if (!r || r.totalTeachers === 0) {
              html += '<td style="background:#F5F3FF;color:#C4B5FD;line-height:34px" title="No teacher availability at this slot">—</td>';
              return;
            }
            const busy  = r.busyTeachers   || 0;
            const total = r.totalTeachers  || 0;
            const free  = r.effectiveSupply || 0;
            const dem   = r.demandClasses  || 0;
            const occPct = Math.round(busy / total * 100);
            const hasShortfall = (r.shortfall || 0) > 0;
            const style = occStyle(busy, total, hasShortfall);

            let tip = 'Busy: ' + busy + '/' + total + ' (' + occPct + '% occupancy) | Free: ' + free;
            let mainTxt, subTxt = '';
            if (dem > 0) {
              const cov    = Math.min(1, free / dem);
              const covPct = Math.round(cov * 100);
              mainTxt = covPct + '%';
              subTxt  = 'occ ' + occPct + '%';
              tip += ' | Sessions: ' + dem + ' | Coverage: ' + covPct + '%'
                   + (hasShortfall ? ' | Shortfall: ' + r.shortfall : '');
            } else {
              mainTxt = free + '';
              subTxt  = 'occ ' + occPct + '%';
              tip += ' (no pending demand)';
            }

            html += '<td style="' + style + '" title="' + tip + '">'
                  + '<div class="ta-hm-cell">'
                  + '<span class="ta-hm-cell-main">' + mainTxt + '</span>'
                  + '<span class="ta-hm-cell-sub">'  + subTxt  + '</span>'
                  + '</div></td>';
          });
          // Weekly frequency summary columns
          const wf = wkFreqByTime[t] || { wk2x: 0, wk3x: 0, wk4x: 0, wk5x: 0 };
          html += '<td class="ta-hm-multiday ta-hm-sep">' + (wf.wk2x || '—') + '</td>';
          html += '<td class="ta-hm-multiday">'           + (wf.wk3x || '—') + '</td>';
          html += '<td class="ta-hm-multiday">'           + (wf.wk4x || '—') + '</td>';
          html += '<td class="ta-hm-multiday">'           + (wf.wk5x || '—') + '</td>';
          html += '</tr>';
        });

        html += '</tbody></table></div>';

        // Legend — gradient bar uses purple scale (pr-p50 → pr-p700), not the source's green
        const occGrad = 'linear-gradient(to right,hsl(267,65%,95%),hsl(267,65%,70%),hsl(267,65%,50%),hsl(267,65%,35%))';
        html += '<div class="ta-hm-legend">'
              + '<span><span class="ta-hm-grad-bar" style="background:' + occGrad + '"></span>'
              + 'Color = occupancy (light=free → dark=all busy)</span>'
              + '<span style="color:var(--pr-muted)">Large # = free teachers · Small = occ%</span>'
              + '<span style="color:var(--pr-muted)">2x/3x/4x/5x per wk = best specific day-combo intersection (Mon-Fri, scheduled subtracted)</span>'
              + '<span><span class="ta-hm-swatch" style="background:#FEE2E2;border:1px solid #FECACA"></span>Shortfall (demand exceeds supply)</span>'
              + '<span style="color:var(--pr-faint)">— = no teacher for this subject/slot</span>'
              + '</div>';

        bodyEl.innerHTML = html;
      }

      // Wire capacity overlay controls
      const capBtn = sr.getElementById('ta-topbar-capacity');
      if (capBtn) capBtn.addEventListener('click', openCapacityView);

      const capCloseBtn = sr.getElementById('ta-capacity-close');
      if (capCloseBtn) capCloseBtn.addEventListener('click', closeCapacityView);

      sr.querySelectorAll('.ta-cap-tab').forEach(btn => {
        btn.addEventListener('click', () => {
          const weeks = parseInt(btn.dataset.weeks);
          setCapActiveTab(weeks);
          loadCapacityWindow(weeks);
        });
      });

      const capDateInput = sr.getElementById('ta-cap-from-date');
      if (capDateInput) capDateInput.addEventListener('change', () => loadCapacityWindow(capActiveWeeks));

      const capSubjectSel = sr.getElementById('ta-cap-subject');
      if (capSubjectSel) capSubjectSel.addEventListener('change', () => loadCapacityWindow(capActiveWeeks));

      const capShowAllBtn = sr.getElementById('ta-cap-showall');
      if (capShowAllBtn) {
        capShowAllBtn.addEventListener('click', () => {
          capShowAll = !capShowAll;
          capShowAllBtn.textContent = capShowAll ? 'Show peak only' : '07–20 only';
          capShowAllBtn.classList.toggle('active', capShowAll);
          loadCapacityWindow(capActiveWeeks);
        });
      }

      const rebuildBtn = sr.getElementById('ta-topbar-rebuild');
      if (rebuildBtn) {
        rebuildBtn.addEventListener('click', async () => {
          if (self.IS_MOCK) {
            toast('Mock: Rebuild Capacity (no-op in mock mode)');
            return;
          }
          rebuildBtn.disabled = true;
          rebuildBtn.textContent = '⟳ Rebuilding…';
          try {
            const result = await self._bridgeCall('refreshCapacityFull');
            const msg = result.ok
              ? '✓ Capacity rebuilt: ' + result.rowsWritten + ' slots, ' + result.slotsWithShortfall + ' shortfalls'
              : '✗ Rebuild failed: ' + (result.error || 'unknown');
            toast(msg);
          } catch (e) {
            toast('✗ Rebuild error: ' + e.message);
          } finally {
            rebuildBtn.disabled = false;
            rebuildBtn.textContent = '⚡ Rebuild';
          }
        });
      }

      // Expose for testing
      self._openCapacityView  = openCapacityView;
      self._closeCapacityView = closeCapacityView;
      self._loadCapacityWindow = loadCapacityWindow;
      self._renderHeatmap     = renderHeatmap;

      /* ── WIRE BUTTONS ───────────────────────────────────────────── */
      const loadBtn  = sr.getElementById('ta-load-courses-btn');
      const reloadBtn = sr.getElementById('ta-topbar-reload');
      if (loadBtn)   loadBtn.addEventListener('click',   () => onLoadCourses());
      if (reloadBtn) reloadBtn.addEventListener('click', () => onLoadCourses());

      // Expose for testing
      self._onLoadCourses    = onLoadCourses;
      self._onSelectCourse   = onSelectCourse;
      self._onSelectClass    = onSelectClass;
      self._renderSidebar    = renderSidebar;
      self._renderBanner     = renderBanner;
      self._renderOverview   = renderOverview;
      self._renderCandidates = renderCandidates;
      self._toast            = toast;
      self._onReserve        = onReserve;
      self._onConfirm        = onConfirm;
      self._onRelease        = onRelease;
      self._openLockDialog   = openLockDialog;
      self._lockDialog       = lockDialog;
      self._onToggleSplit    = onToggleSplit;
      self._onSplitPick      = onSplitPick;
      self._onCommitSplit    = onCommitSplit;
      // Peak-score helpers exposed for testing
      self._scoreTeacherFE   = scoreTeacherFE;
      self._ensurePeakScores = _ensurePeakScores;
    }

    /* Called when pr-config arrives with authed:true. Stores config; data loading
       is triggered explicitly by the "Load courses" button (not auto-loaded).      */
    _onLive(config) {
      this._config = config;
    }

    attributeChangedCallback(name, _o, val) {
      if (!this._mounted) return;   // pre-connect：交给 connectedCallback 的 initial read 消费（修生命周期 clobber）
      this._consume(name, val);
    }

    _consume(name, val) {
      if (name === 'pr-result' && val) {
        if (!this._pending) return;
        let msg; try { msg = JSON.parse(val); } catch { return; }
        const acked = [];
        for (const r of (msg.results || [])) {
          const slot = this._pending.get(r.reqId);
          if (!slot) continue;                 // 已处理 → 幂等跳过
          clearTimeout(slot.timer); this._pending.delete(r.reqId); acked.push(r.reqId);
          r.ok ? slot.resolve(r.data) : slot.reject(new Error(r.error || 'Bridge error'));
        }
        if (acked.length) this.dispatchEvent(new CustomEvent('pr-ack', { detail: { reqIds: acked }, bubbles: true, composed: true }));
      }
      if (name === 'pr-config' && val) {
        try {
          const c = JSON.parse(val);
          if (c.authed) {
            this.IS_MOCK = false;
            // Hide mock badge if it was shown
            const badge = this.sr && this.sr.getElementById('ta-mock-badge');
            if (badge) badge.classList.remove('visible');
            this._onLive && this._onLive(c);
          }
        } catch {}
      }
      if (name === 'pr-denied' && val) {
        const root = this.sr && this.sr.querySelector('.ta-root');
        if (root) root.innerHTML = `<div class="ta-denied">${val}</div>`;
      }
    }
  }

  customElements.define('teacher-allocation', TeacherAllocation);
})();
