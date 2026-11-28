/* student-dashboard — Wix Custom Element · MERGED student portal (Student Dashboard V2).
 * Merges CE #1 (student-home) + CE #2 (student-care) into ONE Shadow-DOM element.
 *   Learning group: Home · My Lessons · Resources · My Reports.
 *   Support group : Wellbeing · Support & Tickets. (Safeguarding section still exists and is
 *   reachable via the "Report a concern" cards + unbound gate; it was removed from the nav 2026-07-18.)
 * Visual truth: design/v2 prototypes + assets/pr-design-v2.css
 *   (warm theme + QUIET white rail — §10: warm + deep rail is FORBIDDEN; NEVER data-nav="deep").
 * Data: Velo feeds attributes only (CE never calls an API):
 *   snapshot   JSON { profile, courses, schedule, resources, reports, notifications, student, tickets }
 *              (home half → home renderers; { student, tickets } → care renderers)
 *   pr-config  JSON { authed, memberId, section }
 *   pr-result  JSON { seq, results:[{reqId,ok,data|error}] }  (acks for pr-call)
 *   pr-denied  string → access-denied state
 * Events out: pr-call {reqId, method, args} — home telemetry: joinLesson · openResource ·
 *   reportViewed · notifSeen; care writes: submitWellbeing · submitConcern · submitTicket ·
 *   submitFeedback. pr-ack {reqIds} after consuming pr-result.
 *   Feedback is now INTERNAL: Home "How was it?" opens the in-CE #fbDlg (no howWasIt pr-call).
 * Live rule (方案②, MJ 2026-07-21): lessons may carry startMs/endMs (number|null — TRUE
 *   epoch instants, C4 datetime → AnyCross → CMS → backend passthrough). When present the
 *   live/Join window is [startMs−30min, endMs] vs Date.now() — viewer-timezone-independent.
 *   When absent (pre-backfill rows / older backend) fall back to the legacy rule: client
 *   clock vs the school-local dateStr/timeStr wall text (correct only for viewers inside
 *   the school's timezone). startUtc/endUtc remain sort-fallback only — backend hardcodes
 *   Europe/London → 6h wrong for non-UK schools until the Velo side of 方案② lands.
 *   dateStr/timeStr stay the DISPLAY truth (school-local wall clock, rendered verbatim).
 * Privacy law (repo + CE #2): submitted care content NEVER goes to console or localStorage;
 *   no external form links; no secrets. This file contains zero console statements.
 *
 * Chapters: 0 CSS URL · 1 STYLE · 2 ICONS+MARKUP · 3 MOCK · 4 helpers · 5 element.
 */
(function () {
  if (customElements.get('student-dashboard')) return;

  /* ─────────────────────────────────────────────────────────────
     CH.0 — resolve pr-design-v2.css next to this bundle
     ───────────────────────────────────────────────────────────── */
  /* CE-BUNDLE-TO-VELO A1/A2(2026-09-08,spec §10.2):Velo file 托管时 pages 域引不到 css/logo,且
     `document.currentScript` 在 Wix 注入方式下是否非空【无文档保证】(P1 未证)⇒ 取值【先内联后网络】,SELF 不再承重。
     🔴 Pages 轨逐字不变(`__PR_INLINE__` 只由 Velo 产物前奏注入)。「判不出 ⇒ 退回网络」是这一面的
     安全方向(fail-closed 会关掉 Pages 轨的可用功能),但【退回网络】只对「这个值我不认」成立 ——
     不对「这个值会自己去发网络」成立,那是把搬家的唯一验收判据(零 github.io 请求)交给了输入方。
     ⇒ gate r1 ①:**每个键按它被塞到哪里各自定形状**,不共用「非空字符串」这一条:
       · `logo` 进 `<img src>` —— 任意 URL 都会发网络 ⇒ 只认 `data:image/`;
       · `css`  进 `<style>` 文本 —— 没有 URL 语义,但 `@import` 照样发网络 ⇒ 含它就整条丢弃。
     🔴 是**整条丢弃**不是过滤字符:删掉 `@import` 只会留下一份意义已经变了的样式表(形状校验 ≠ 字符过滤)。
     🔴 判 `@import` 前必须【先剥 CSS 注释】—— 实测 `assets/pr-design-v2.css` 里有两处 `@import` 字面量
     (:9 用法示例、:276 历史说明)**都在注释里、都不是活规则**。纯文本匹配会把真源自己拒掉,
     那不是"更严",是把整条内联路 fail 成永不生效(第一版就这么写的,VELO-A1 阳性当场红)。
     ⚠️ 剥注释**只用于判据**,真正注入 `<style>` 的仍是原值 —— 所以剥错了也不会改变样式,只会误判一次。 */
  const PR_INLINE = (typeof window !== 'undefined' && window.__PR_INLINE__) || null;
  const inlineVal = (k, shapeOk) => {
    const v = PR_INLINE && PR_INLINE[k];
    return (typeof v === 'string' && v && shapeOk(v)) ? v : null;
  };
  const SELF = (document.currentScript && document.currentScript.src) || '';
  const PR_CSS_INLINE = inlineVal('css', (v) => !/@import/i.test(v.replace(/\/\*[\s\S]*?\*\//g, '')));
  const PR_CSS = SELF ? new URL('../assets/pr-design-v2.css', SELF).href
    : 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-design-v2.css';
  // v2.1 official hexagon brand mark (design system asset, resolved like PR_CSS —
  // shadow-DOM relative URLs resolve against the host document, not this script).
  const PR_BRAND = inlineVal('logo', (v) => /^data:image\//i.test(v))
    || (SELF ? new URL('../assets/brand/pr-logo-mark.png', SELF).href
    : 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/brand/pr-logo-mark.png');

  /* ─────────────────────────────────────────────────────────────
     CH.1 — STYLE. @import the v2 single source of truth; below it only
     page COMPOSITION ported from design/v2/v2-student-home.html (CE #1)
     plus CE-embed adjustments (each carries its reason).
     ───────────────────────────────────────────────────────────── */
  /* v2 真源不再用 @import,改由 connectedCallback 里的 <link> 加载(FOUC 修复,照 school-home p#205)。
     病根:@import 是「先渲染、后拉表」,而且 <style> 的 load 事件在自身文本解析完就触发、**不等
     @import 完成** —— 拿不到「表已就绪」的信号,就无从 gate 首帧。换 <link> 的全部价值就是 onload/onerror。 */
  const CSS_REVEAL_TIMEOUT_MS = 2500;   // 再短:慢网下提前放行反而露出无样式帧;再长:CSS 真挂时白屏太久

  /* SD-WATCHDOG(2026-08-13,spec docs/SPEC-sd-watchdog.md;编排者 15:1x 批甲案=页内)——
     宿主一次数据都没喂过来时,不许永久停在骨架。缺口由本 lane 的四态探针实测出来
     (tests/student-unbound-feed-matrix.spec.js 态A);同类缺陷在 parent 页藏过好几个月
     (见 school-home.js:1383 头注)。10000 的真源 = school-home.js:1387 既有上线实现,不是新拍的数。
     ⚠️ 与 school-home 那行【故意不同形】,别为「统一两页写法」改回去:
        它写 Math.max(0, parseInt(v,10) || 10000),node 实测两个洞 ——
        '-1' ⇒ 0(0ms 立刻超时)· '1e9' ⇒ 1(parseInt 在 'e' 处停止)。
        两个洞方向相同且是最坏的那个:坏输入把安全网变成【立刻误报的开关】,
        而 '1e9' 那支尤其阴 —— 宿主的意图是设极大值「关掉」看门狗,实际拿到 1ms。
        所以这里【先形状再取值】。school-home 那两处已报编排者派 School-CE,不在本单射程。 */
  const LOAD_WATCH_DEFAULT_MS = 10000;
  const LOAD_WATCH_MAX_MS = 3600000;   // 上界 1 小时;更大等于「关掉」,应走 spec §⑥ 的显式回滚路径,不由畸形大数悄悄达成
  const parseWatchMs = (raw) => {
    // 整串十进制才算数:拒 '-1' / '1e9' / '1.5' / '' / ' 12' / 对象。判不出一律回落默认。
    if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return LOAD_WATCH_DEFAULT_MS;
    const n = Number(raw);
    return (n >= 1 && n <= LOAD_WATCH_MAX_MS) ? n : LOAD_WATCH_DEFAULT_MS;
  };

  /* STU-SYNC-RETRY(spec docs/SPEC-2026-09-30-stu-binding-temp-unresolved-ce.md,判定点 E1/E5)
     上游的「绑定还在同步」是【暂时】判不出,与「判不出你是谁」结论相反,所以它要第三张卡。
     🔴 兜底文案逐字 = 上游冻结的那句;CE 不自造近义句(两端漂了没有守卫会发现)。 */
  const RETRY_FALLBACK_COPY = 'Your class list is still syncing — please try again in a moment';

  const STYLE = `
/* CSS gate:表就绪前藏住,由 connectedCallback 三路放行(load / error / ${CSS_REVEAL_TIMEOUT_MS}ms 超时)。
   ⚠️ 用 visibility 而不是 display:none —— display:none 会让 host 高度塌成 0,fitHost 量到的就是错的
   (它靠 innerHeight − top 算地板)。这一行最容易被后人"优化"掉,spec 里已钉死。
   本规则必须写在**本页 style** 里:v2 表没到时,只有它还生效。 */
:host([data-css-pending]) { visibility:hidden; }

:host { display:flex; flex-direction:column; }
/* 形态 A:录像筛选栏 —— 窄屏自动换行,触摸目标 ≥44px。
   align-items:center + 三个控件同一 min-height:同行的 select 与 Clear 按钮基线必须齐(MJ 07-29 标的对齐度)。 */
/* REC-UI②:录像何时出现的常驻预期。安静一档 —— 它是背景知识,不是警告,别抢走 Watch 的注意力。 */
.rec-when{font-size:12px;line-height:1.5;color:var(--pr2-ink-500);margin:0 0 10px}
.resfilt{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 10px}
.resfilt select,.resfilt .pr2-btn{min-height:44px;box-sizing:border-box}
.resfilt .pr2-btn{display:inline-flex;align-items:center}

/* ── select 收起态统一(MJ 07-29 打磨项)────────────────────────────────────────────────
   ⚠️ 只做【收起态那个框】。原生 select 的展开菜单(option 列表)由操作系统/浏览器渲染,
   **CSS 定制不了** —— 想改展开态只能换成自定义 listbox(button + role=listbox/option + 键盘
   上下/Enter/Esc + aria-expanded/aria-activedescendant + 焦点管理),那会给学生端引进一整套
   可访问性风险面。学生端有 SEND 用户,自定义控件做不到位比原生更糟,所以编排者裁定先做收起态。
   做法:appearance:none 去掉平台原生箭头 → 自己画一个 chevron → 用 padding-right 给它留出空间,
   这样长选项【文字绝不会顶到箭头底下】(Support 的 Topic 下拉就是被挤住的那个)。 */
.pr2-app select,select.pr2-input{
  -webkit-appearance:none;-moz-appearance:none;appearance:none;
  background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5 6 6.5l5-5' fill='none' stroke='%236b6382' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 13px center;background-size:12px 8px;
  padding-right:36px;                 /* 箭头的地盘,文字进不来 */
  min-height:44px;                    /* 触摸目标 + 与同行控件等高 */
  border:1px solid var(--pr2-line);border-radius:10px;background-color:var(--pr2-card);
  color:var(--pr2-ink-700);font:inherit;max-width:100%;
  text-overflow:ellipsis;             /* 超长选项优雅截断,不撑破也不压箭头 */
}
.pr2-app select:focus-visible,select.pr2-input:focus-visible{outline:2px solid var(--pr2-brand);outline-offset:1px}
@media (prefers-color-scheme:dark){.pr2-app select,select.pr2-input{background-image:url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5 6 6.5l5-5' fill='none' stroke='%23b9b2c9' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")}}
/* Embed shell (#8 white-gap lineage · parent-dashboard #40 parity).
   ⚠️ CORRECTION (MJ real-machine probe 2026-07-18): the empty band was NEVER something the CE
   could only FILL — Wix writes the Editor frame height as a normal stylesheet rule on the host,
   which connectedCallback now neutralises with an inline min-height:0 (inline beats the rule), so
   the box sizes to content. The earlier claim that the chain "must FILL whatever height Wix's
   frame is, no way to shrink it" was an UNVERIFIED assumption — do not trust it. The flex column
   below is kept (harmless once min-height is 0; a tall frame would still fill rather than clip),
   but it is no longer the mechanism that kills the band — the inline override is.
   Still true: NO vh anywhere (vh bakes a wrong huge box in the Wix iFrame, #29).
   Width: fill the element's real width via Wix's official --customElementWidth (bypasses the
   inline px width Wix injects). NOT 100vw — that ignores the scrollbar and causes mobile
   horizontal scroll. Falls back to 100% off-Wix (dev host / tests). */
.sh-root { position:relative; width:var(--customElementWidth, 100%); flex:1; display:flex; flex-direction:column; min-height:0; }   /* cream shell fills the host frame; contains absolute drawer/scrim */

/* ——— section switching ——— */
.app-sec{display:none}
.app-sec.on{display:block}

/* ——— home composition ——— */
.duo{display:grid;grid-template-columns:minmax(0,1.72fr) minmax(0,1fr);gap:16px;align-items:start;margin-top:16px}
.rail{display:grid;gap:16px}
.kpis-row{margin-top:16px;grid-template-columns:repeat(3,1fr)}
/* v2.2.1: KPI strip demoted to a slim context line — the hero owns the fold */
.kpis-row.slim .pr2-kpi{padding:9px 16px 8px;display:flex;align-items:baseline;gap:8px;min-width:0}
.kpis-row.slim .pr2-kpi .lab{font-size:10px}
.kpis-row.slim .pr2-kpi .val{margin:0 0 0 auto}
.kpis-row.slim .pr2-kpi .val b{font-size:16px}
.kpis-row.slim .pr2-kpi .sub,.kpis-row.slim .pr2-kpi .pr2-meter{display:none}

/* ——— home · golden-sample IA (quick cards / notifications-in-card / feedback nudge) ——— */
.home-l{display:grid;gap:16px}
.q3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:16px}

/* ——— premium home (2026-07-20): one focus card + collapsed KPI meta + this-week chips + quiet links ——— */
.home-meta{margin-top:9px;font-size:12.5px;color:var(--pr2-ink-500);line-height:1.55}
.home-meta .pr2-mono{color:var(--pr2-ink-700)}
.home-empty{padding:14px var(--pr2-pad);font-size:12.5px;color:var(--pr2-ink-500)}
/* ③ this-week strip INSIDE the focus card — solid chips (time+subject); empty days blank (no placeholder) */
.wkstrip{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;padding:12px var(--pr2-pad) 14px;border-bottom:1px solid var(--pr2-line-soft)}
.wkstrip .wcol{display:flex;flex-direction:column;gap:5px;min-width:0}
.wkstrip .wd{display:flex;justify-content:flex-start;gap:5px;align-items:baseline;font-size:10px;font-weight:500;letter-spacing:.06em;text-transform:uppercase;color:var(--pr2-ink-400)}
.wkstrip .wd .pr2-mono{font-size:11px;color:var(--pr2-ink-500)}
.wkstrip .wcol.today .wd,.wkstrip .wcol.today .wd .pr2-mono{color:var(--pr2-brand)}
.wchip{display:flex;flex-direction:column;gap:1px;background:var(--pr2-p50);border-left:2px solid var(--pr2-p400);border-radius:3px;padding:3px 6px;min-width:0}
.wchip .wt{font:500 10px var(--pr2-mono);color:var(--pr2-p600)}
.wchip .ws{font-size:11px;font-weight:500;color:var(--pr2-ink-900);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wchip.live{background:var(--pr2-p100);border-left-color:var(--pr2-p500)}
.wchip.done{background:var(--pr2-inset);border-left-color:var(--pr2-ink-300)}
.wchip.done .wt,.wchip.done .ws{color:var(--pr2-ink-500)}
.wchip.off{background:var(--pr2-red-bg);border-left-color:var(--pr2-red)}
.wchip.off .wt{color:var(--pr2-red)}
.wchip.off .ws{text-decoration:line-through;color:var(--pr2-ink-500)}
/* ④ quiet link row — no card frame */
.quicklinks{display:flex;flex-wrap:wrap;gap:2px 4px;padding:2px}
.qlink2{display:inline-flex;align-items:center;gap:8px;padding:9px 12px;border:0;background:none;border-radius:var(--pr2-r-ctl);
  font-size:12.5px;font-weight:500;color:var(--pr2-ink-700);cursor:pointer;transition:background .12s,color .12s;min-height:44px}
.qlink2 .pr2-icon{width:15px;height:15px;color:var(--pr2-ink-400);flex:none}
.qlink2:hover{background:var(--pr2-inset);color:var(--pr2-ink-900)}
.qlink2:hover .pr2-icon{color:var(--pr2-ink-700)}
/* ⑤ desktop only: right rail bottom-aligns with the left column */
@media (min-width:1025px){
  .duo{align-items:stretch}
  .rail{display:flex;flex-direction:column}
  .rail .talk{margin-top:auto}
}
@media (max-width:640px){
  /* ③ mobile: stack the week as day ROWS (label + inline chips) — no horizontal scroll; time+subject stay readable */
  .wkstrip{grid-template-columns:none;grid-auto-flow:row;gap:6px}
  .wkstrip .wcol{flex-direction:row;align-items:center;flex-wrap:wrap;gap:6px;min-width:0}
  .wkstrip .wd{flex:0 0 58px;justify-content:flex-start;gap:5px}
  .wkstrip .wchip{flex-direction:row;align-items:baseline;gap:6px;max-width:100%}
  .quicklinks{flex-direction:column;gap:0}
  .qlink2{width:100%}
}
.qcard{display:flex;flex-direction:column;align-items:flex-start;gap:10px;text-align:left;background:var(--pr2-card);
  border:1px solid var(--pr2-line);border-radius:var(--pr2-r-card);box-shadow:var(--pr2-shadow);padding:16px;
  transition:border-color .14s ease-out,background .14s ease-out;min-height:44px;cursor:pointer}
.qcard:hover{border-color:var(--pr2-ink-300);background:var(--pr2-inset)}
.qcard .disc{width:34px;height:34px;border-radius:50%;border:1px solid var(--pr2-line);background:var(--pr2-inset);display:grid;place-items:center;flex:none}
.qcard .disc .pr2-icon{width:16px;height:16px;color:var(--pr2-ink-500)}
.qcard .qb{display:flex;flex-direction:column;gap:3px}
.qcard .qt{font-size:13px;font-weight:600;color:var(--pr2-ink-900)}
.qcard .ql{font-size:11.5px;color:var(--pr2-ink-500);line-height:1.5}
.qcard .go{margin-top:auto;font-size:12px;font-weight:500;color:var(--pr2-brand);display:inline-flex;align-items:center;gap:4px}
.qcard .go .pr2-icon{width:12px;height:12px;transition:transform .14s ease-out}
.qcard:hover .go .pr2-icon{transform:translateX(2px)}
/* notifications rendered inside a .pr2-card — strip the standalone .nfy chrome so there is no
   box-in-box (art-direction #3: one border level). */
.nfy.plain{border:0;background:none;box-shadow:none;border-radius:0}
.nfy.plain .nrow{padding:11px var(--pr2-pad)}
/* feedback nudge for a recent finished lesson — moved OUT of Today's lessons (#10) */
.remind{display:flex;align-items:center;gap:12px;border:1px solid var(--pr2-line);border-left:2px solid var(--pr2-amber);
  background:var(--pr2-card);border-radius:var(--pr2-r-ctl);padding:11px 16px;box-shadow:var(--pr2-shadow)}
.remind .pr2-icon{color:var(--pr2-amber);flex:none}
.remind .tx{flex:1;min-width:0;font-size:12.5px;color:var(--pr2-ink-700)}
.remind .tx b{font-weight:600;color:var(--pr2-ink-900)}
.remind .pr2-btn{flex:none}
/* STU-17 course-ended banner — same quiet card language as .remind, sat above the masthead. Amber = a
   状态 the student must act on (contact school), not an error. Wraps cleanly at every width. */
.ce-banner{display:flex;align-items:flex-start;gap:12px;border:1px solid var(--pr2-line);
  border-left:2px solid var(--pr2-amber);background:var(--pr2-card);border-radius:var(--pr2-r-ctl);
  padding:12px 16px;box-shadow:var(--pr2-shadow);margin-bottom:16px}
.ce-banner .pr2-icon{color:var(--pr2-amber);flex:none;margin-top:1px}
.ce-banner .tx{flex:1;min-width:0;font-size:12.5px;line-height:1.55;color:var(--pr2-ink-700);overflow-wrap:anywhere}
.ce-banner .tx b{font-weight:600;color:var(--pr2-ink-900)}
@media (max-width:1024px){ .home-l .duo,.duo{grid-template-columns:minmax(0,1fr)} }
@media (max-width:640px){
  .q3{grid-template-columns:1fr}
  .qcard{flex-direction:row;align-items:center;gap:12px;min-height:0;padding:14px 16px}
  .qcard .qb{flex:1;min-width:0}
  .qcard .go{margin:0} .qcard .go .gt{display:none}
  .remind{flex-wrap:wrap;row-gap:6px}
}
@media (max-width:640px){ .kpis-row.slim{grid-template-columns:1fr} }

/* ═══════════ v2.5 "纸感行程单" 全站版式（单栏居中）═══════════ */
.app-sec .pr2-masthead.ctr{text-align:center;display:block;padding-bottom:0}
.pr2-masthead.ctr .eyebrow{justify-content:center}
.pr2-masthead.ctr .sub{margin:0 auto;max-width:60ch}
.pr2-ticks.ctr{max-width:420px;margin:14px auto 0}
@media (max-width:640px){ .pr2-ticks.ctr{max-width:210px} }
/* sr-only + §2.10 loading skeleton (mirrors the paper masthead → hero → rows) */
.pr2-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.sk-home{max-width:640px;margin:0 auto;gap:16px}
.sk-mast{display:grid;gap:8px;justify-items:center;text-align:center;margin-bottom:4px}
.sk-hero{height:92px;width:100%;border-radius:10px}
/* §2.9 unbound "Student space" takeover (centred card + care always-open inset) */
.unbound-wrap{max-width:640px;margin:24px auto 0;display:flex;flex-direction:column;align-items:center;gap:14px}
.ub-h1{font-size:clamp(26px,6vw,34px);text-align:center;margin:0}
.pr2-ticks.ub-ticks{max-width:280px}
.ub-actions{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:2px}
.ub-inset{display:flex;align-items:center;gap:12px;width:100%;padding:12px 16px;border:1px solid var(--pr2-line);background:var(--pr2-inset);border-radius:10px}
.ub-inset>.pr2-icon{width:18px;height:18px;color:var(--pr2-ink-400);flex:none}
.ub-inset .t{flex:1;font-size:12px;color:var(--pr2-ink-500);line-height:1.5}
.ub-inset .pr2-btn{flex:none}
@media (max-width:640px){ .ub-inset{flex-wrap:wrap} .ub-inset .t{flex-basis:100%;flex:1 1 100%} }
.pr2-nav.nav-locked{opacity:.45;pointer-events:none}
.colw{max-width:880px;margin:0 auto;display:flex;flex-direction:column;gap:22px;margin-top:22px}
.colw.narrow{max-width:680px}
.blk{display:flex;flex-direction:column;gap:10px}
.blk>.pr2-caps{padding:0 2px}
/* §8 New request: Topic (1fr) + Subject (2fr); stacks ≤640 */
.tkgrid{display:grid;grid-template-columns:1fr 2fr;gap:12px}
@media (max-width:640px){ .tkgrid{grid-template-columns:1fr} }
@media (max-width:640px){ .colw{gap:18px;margin-top:16px} }

/* ——— Home hero 三态（A live / B next / C 无课）——— */
.hero.paper{padding:26px 32px}
.hero .hgrid{display:flex;align-items:stretch;gap:22px}
.hero .htime{flex:none;padding-right:22px;border-right:1px solid var(--pr2-line);display:flex;flex-direction:column;justify-content:center;min-width:96px}
.hero .htime .t1{font:500 34px/1 var(--pr2-mono);font-variant-numeric:tabular-nums;color:var(--pr2-ink-900);letter-spacing:-.02em}
.hero .htime .t2{font:400 12px var(--pr2-mono);color:var(--pr2-ink-400);margin-top:5px}
.hero .hmid{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:6px}
.hero .hmid .ht{font-size:20px;font-weight:600;letter-spacing:-.01em;color:var(--pr2-ink-900)}
.hero .hmid .hsub{font-size:12.5px;color:var(--pr2-ink-500)}
.hero .hmid .hrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.hero .hcta{flex:none;display:flex;flex-direction:column;justify-content:center;align-items:flex-end;gap:6px}
.hero .hcta .pr2-btn.primary{height:46px;padding:0 20px}
.hero .hcta .hnote{font-size:11px;color:var(--pr2-ink-400)}
.hero.center{text-align:center;padding:24px 28px}
.hero.center .hmid{align-items:center;gap:8px}
.hero.center .hmid .ht{font-size:17px}
.hero.center .hcta{align-items:center;margin-top:4px}
@media (max-width:640px){
  .hero.paper{padding:20px 18px}
  .hero .hgrid{flex-direction:column;align-items:center;text-align:center;gap:14px}
  .hero .htime{border-right:0;border-bottom:1px solid var(--pr2-line);padding:0 0 12px;width:100%;align-items:center}
  .hero .htime .t1{font-size:32px}
  .hero .hmid{align-items:center}
  .hero .hcta{width:100%;align-items:stretch}
  .hero .hcta .pr2-btn.primary{width:100%;height:48px}
}

/* ——— Attendance 横带 ——— */
.attband{display:flex;align-items:center;gap:20px;padding:16px 22px;flex-wrap:wrap}
.attband .ab-l{display:flex;flex-direction:column;gap:2px;flex:none}
.attband .ab-l .lab{font-size:11px;font-weight:500;letter-spacing:.09em;text-transform:uppercase;color:var(--pr2-ink-500)}
.attband .ab-l .v{font:500 28px/1 var(--pr2-mono);font-variant-numeric:tabular-nums;color:var(--pr2-ink-900)}
.attband .ab-m{flex:1;min-width:160px}
.attband .ab-m .sub{font-size:11.5px;color:var(--pr2-ink-500);margin-top:6px}
.attband .ab-r{flex:none}
@media (max-width:640px){ .attband{gap:12px} .attband .ab-m{flex-basis:100%;order:3} }

/* ——— 支持三格（.pr2-kpis 3列 <a>）+ New for you 单行 + 周条 ——— */
.pr2-kpis.sup3{grid-template-columns:repeat(3,1fr)}
.pr2-kpi.sup{display:flex;flex-direction:column;gap:3px;text-decoration:none;cursor:pointer;padding:14px 16px;transition:background .12s}
.pr2-kpi.sup:hover{background:var(--pr2-inset,#f3f0e9)}
.pr2-kpi.sup .pr2-icon{width:15px;height:15px;color:var(--pr2-ink-500);margin-bottom:3px}
.pr2-kpi.sup .t{font-size:13px;font-weight:500;color:var(--pr2-ink-900)}
.pr2-kpi.sup .s{font-size:11.5px;color:var(--pr2-ink-500)}
@media (max-width:640px){ .pr2-kpis.sup3{grid-template-columns:1fr} .pr2-kpi.sup{min-height:44px} }
.nfy{display:flex;flex-direction:column;background:var(--pr2-card);border:1px solid var(--pr2-line);border-radius:var(--pr2-r-card);box-shadow:var(--pr2-shadow);overflow:hidden}
.nfy .nrow{display:flex;align-items:baseline;gap:8px;padding:12px 16px;background:none;border:0;text-align:left;cursor:pointer;width:100%;min-height:44px}
.nfy .nrow+.nrow{border-top:1px solid var(--pr2-line-soft)}
.nfy .nrow:hover .n1{color:var(--pr2-brand)}
.nfy .nrow .nt{flex:1;min-width:0;font-size:12.5px;line-height:1.5}
.nfy .nrow .n1{font-weight:500}
.nfy .nrow .n1.ur{color:var(--pr2-ink-900)} .nfy .nrow .n1.rd{color:var(--pr2-ink-700)}
.nfy .nrow .nb{color:var(--pr2-ink-500)}
.nfy .nrow .ago{flex:none;font:400 11px var(--pr2-mono);color:var(--pr2-ink-400)}
.pr2-kpis.wk{grid-template-columns:repeat(5,1fr)}
.pr2-kpis.wk .pr2-kpi{padding:12px 10px 14px;text-align:center}
.pr2-kpis.wk .pr2-kpi .lab{display:flex;flex-direction:column;gap:1px;align-items:center;color:var(--pr2-ink-500)}
.pr2-kpis.wk .pr2-kpi.today .lab{color:var(--pr2-ink-900)}
.pr2-kpis.wk .pr2-kpi.today{box-shadow:inset 0 2px 0 var(--pr2-p600)}
.pr2-kpis.wk .sqs{display:flex;flex-wrap:wrap;gap:4px;justify-content:center;margin-top:9px;min-height:12px}
.pr2-kpis.wk .pr2-sq{width:12px;height:12px}

/* ——— week-strip dots · SEMANTIC (art-direction #5 · MJ 2026-07-18) ———
   Evolves the #58 greyscale-safe treatment into the golden-sample semantic reading: state is
   carried by COLOUR **and** SHAPE, so no legend is needed to decode it (#5). Replicates the
   design system's data-att="signal" marks LOCALLY (scoped to #weekWrap) rather than adding the
   global attribute (§11 reserves data-att="signal" for ops registers):
     finished (lessonState 'done', any day) → green tile + CHECK  ✓
     cancelled                              → red tile   + CROSS  ✕
     live / upcoming / no-data              → hollow      + DASH   –   (#5: grey = future/no-data)
   Greyscale-safe: ✓ / ✕ / – are distinct shapes. Every dot still carries an aria-label (kept from
   #58) — "Finished", never "Attended": 'done' = the lesson ended, attendance lives in My Reports.
   Colours are the shared --pr2-green/red(-bg) tokens; nothing in pr-design-v2.css changes. */
#weekWrap .pr2-sq{width:15px;height:15px;border-radius:5px;position:relative}
#weekWrap .pr2-sq.on{background:var(--pr2-green-bg)}
#weekWrap .pr2-sq.on::after{content:"";position:absolute;left:31%;top:20%;width:4px;height:7px;
  border:1.6px solid var(--pr2-green);border-top:0;border-left:0;transform:rotate(40deg)}
#weekWrap .pr2-sq.off{background:var(--pr2-red-bg)}
#weekWrap .pr2-sq.off::before,#weekWrap .pr2-sq.off::after{content:"";position:absolute;left:50%;top:50%;
  width:9px;height:1.6px;background:var(--pr2-red);border-radius:1px}
#weekWrap .pr2-sq.off::before{transform:translate(-50%,-50%) rotate(45deg)}
#weekWrap .pr2-sq.off::after{transform:translate(-50%,-50%) rotate(-45deg)}
#weekWrap .pr2-sq.na{background:transparent;border:1px dashed var(--pr2-line)}
#weekWrap .pr2-sq.na::after{content:"";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
  width:30%;height:1.5px;background:var(--pr2-ink-300);border-radius:1px}
@media (max-width:640px){ .pr2-kpis.wk{grid-template-columns:repeat(5,1fr)} .pr2-kpis.wk .pr2-kpi{padding:10px 4px 12px} }

/* ——— lesson rows ——— */
.lrows{padding:6px var(--pr2-pad) 14px}
.lrow{display:flex;align-items:center;gap:14px;padding:13px 0}
.lrow+.lrow{border-top:1px solid var(--pr2-line-soft)}
.lrow .tm{font:500 13px var(--pr2-mono);font-variant-numeric:tabular-nums;color:var(--pr2-ink-900);width:46px;flex:none}
.lrow .who{flex:1;min-width:0}
.lrow .who .s{font-size:13.5px;font-weight:500;color:var(--pr2-ink-900)}
.lrow .who .t{font-size:11.5px;color:var(--pr2-ink-500);margin-top:1px}
.lrow .who .joinhint{font-size:11px;color:var(--pr2-ink-500);margin-top:2px;display:block}
/* STU-JOIN-HELP 入口:文字按钮形(不是 pr2-btn —— 它不与 Join 争主次),触摸下限走 --pr2-tap token。 */
.jh-open{display:inline-block;margin-top:2px;padding:0;border:0;background:none;font:inherit;font-size:11px;line-height:var(--pr2-tap);min-height:var(--pr2-tap);color:var(--pr2-brand);text-decoration:underline;cursor:pointer}
.tkjh{margin:0 0 8px;font-size:12px;color:var(--pr2-ink-500)}.tkjh .jh-open{font-size:12px}
.lrow .pr2-btn{flex:none}
/* REC-01/③ compact recording play icon (week grid cell / list row) */
.pr2-recico{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:none;padding:0;
  border:1px solid var(--pr2-line,#e3ddd0);border-radius:8px;background:transparent;color:var(--pr2-brand);cursor:pointer}
.pr2-recico:hover{background:var(--pr2-brand);color:#fff;border-color:var(--pr2-brand)}
.pr2-recico .pr2-icon{width:15px;height:15px}
.lrow.dim{opacity:.78}
.lrow .none-t{font-size:12.5px;color:var(--pr2-ink-400);padding:2px 0}

/* ——— quick links (v2.2.1: one quiet row — the 3 qcards duplicated sidebar +
       need-to-talk entries and diluted the hero; see design review 2026-07-09) ——— */
.quick{display:flex;gap:4px;flex-wrap:wrap;margin-top:16px;background:var(--pr2-card);
  border:1px solid var(--pr2-line);border-radius:var(--pr2-r-card);box-shadow:var(--pr2-shadow);padding:5px 8px}
.qlink{display:inline-flex;align-items:center;gap:9px;padding:8px 12px;border-radius:var(--pr2-r-ctl);
  font-size:12.5px;font-weight:500;color:var(--pr2-ink-700);cursor:pointer;min-height:40px;flex:1;
  min-width:max-content;transition:background .12s ease-out,color .12s ease-out}
.qlink .pr2-icon{color:var(--pr2-ink-400);width:15px;height:15px}
.qlink:hover{background:var(--pr2-inset);color:var(--pr2-ink-900)}
.qlink .go{margin-left:auto;width:12px;height:12px;color:var(--pr2-ink-300);transition:transform .14s ease-out}
.qlink:hover .go{transform:translateX(2px);color:var(--pr2-brand)}
@media (max-width:640px){ .quick{flex-direction:column;gap:0} .qlink{min-height:44px;flex:none;width:100%} }

/* ——— hero (v2.2.1: time-state spotlight — live / next / after-lessons / quiet).
       Green keel on live = active status, §2 state colour, not decoration. ——— */
.hero{margin-top:16px;padding:16px var(--pr2-pad) 16px}
.hero.live{box-shadow:var(--pr2-shadow),inset 3px 0 0 var(--pr2-green)}
.hero .h1r{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:7px}
.hero .ht{font-size:19px;font-weight:600;letter-spacing:-.015em;color:var(--pr2-ink-900)}
.hero .hm{font:500 12.5px var(--pr2-mono);font-variant-numeric:tabular-nums;color:var(--pr2-ink-700)}
.hero .hsub{margin-top:4px;font-size:12.5px;color:var(--pr2-ink-500)}
.hero .hact{display:flex;gap:10px;align-items:center;margin-top:13px;flex-wrap:wrap}
.hero .hact .pr2-btn.primary{height:38px;padding:0 18px}
.hero .rep-quote{margin-top:10px;max-width:64ch}
@media (max-width:640px){ .hero .hact .pr2-btn.primary{flex:1 1 100%;height:44px} }

/* ——— notification rows ——— */
.nrows{padding:4px var(--pr2-pad) 10px}
.nrow{display:flex;align-items:flex-start;gap:11px;padding:11px 0;width:100%;text-align:left;border-radius:var(--pr2-r-ctl)}
.nrow+.nrow{border-top:1px solid var(--pr2-line-soft)}
.nrow .pr2-icon{color:var(--pr2-ink-400);margin-top:1px}
.nrow .nb{flex:1;min-width:0}
.nrow .nb .n1{display:block;font-size:12.5px;font-weight:500;color:var(--pr2-ink-900);line-height:1.4}
.nrow .nb .n2{display:block;font-size:11.5px;color:var(--pr2-ink-500);margin-top:1px}
.nrow .ago{font:400 11px var(--pr2-mono);color:var(--pr2-ink-400);flex:none;margin-top:2px}
.nrow:hover .n1{color:var(--pr2-brand)}
.nrow .udot{width:6px;height:6px;border-radius:50%;background:var(--pr2-amber);flex:none;margin-top:6px}
.nempty{font-size:12.5px;color:var(--pr2-ink-400);padding:12px 0 14px}

/* ——— need-to-talk card ——— */
.talk{background:var(--pr2-inset)}
.talk .tk{padding:16px var(--pr2-pad) 18px}
.talk .th{display:flex;align-items:center;gap:9px;margin-bottom:8px}
.talk .th .pr2-icon{color:var(--pr2-ink-500)}
.talk .th h3{font-size:14px;font-weight:600;color:var(--pr2-ink-900);margin:0}
.talk p{margin:0 0 12px;font-size:12.5px;line-height:1.6;color:var(--pr2-ink-700)}
.talk .row{display:flex;gap:8px;flex-wrap:wrap}

/* ——— course cards (v2.5 §3) ——— */
.courses{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.crs{display:flex;flex-direction:column;gap:9px;padding:16px var(--pr2-pad) 16px}
.crs .crs-h{display:flex;align-items:center;gap:10px}
.crs .crs-h .nm{font:500 21px/1.1 var(--pr2-serif);color:var(--pr2-ink-900);letter-spacing:-.005em}
.crs .crs-h .pr2-pill{margin-left:auto}
.crs .crs-tut{font-size:12.5px;color:var(--pr2-ink-500)}
.crs .crs-tut b{font-weight:500;color:var(--pr2-ink-700)}
.crs .crs-cid{font-size:11px;color:var(--pr2-ink-400);letter-spacing:.03em;text-transform:uppercase;margin-top:1px}
.crs .crs-cid .pr2-mono{color:var(--pr2-ink-700);text-transform:none;letter-spacing:0;margin-left:5px;font-weight:500}
.crs .crs-prog .pl{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:2px}
.crs .crs-prog .pl .pr2-mono{font-size:11.5px;letter-spacing:0;text-transform:none;color:var(--pr2-ink-700)}
.crs .crs-now{font-size:12.5px;color:var(--pr2-ink-500)}
.crs .crs-now b{font-weight:500;color:var(--pr2-ink-900)}
.crs .crs-ft{display:flex;align-items:center;gap:10px;padding-top:11px;margin-top:auto;border-top:1px solid var(--pr2-line-soft);font-size:12.5px;color:var(--pr2-ink-700)}
.crs .crs-ft .nx{flex:1;min-width:0}
.crs .crs-ft .pr2-att{margin-left:auto;flex:none}
@media (max-width:640px){ .courses{grid-template-columns:1fr} }

/* ——— This week: 5 day columns (v2.5 §3, desktop/tablet) ——— */
.sgrid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:1px;background:var(--pr2-line);
  border:1px solid var(--pr2-line);border-radius:var(--pr2-r-card);overflow:hidden;margin:12px var(--pr2-pad) 6px}
.sgcol{background:var(--pr2-card);display:flex;flex-direction:column;min-width:0}
.sgcol.today{background:var(--pr2-inset,#f3f0e9)}
.sgh{padding:9px 8px;text-align:center;font-size:10.5px;font-weight:500;letter-spacing:.07em;text-transform:uppercase;color:var(--pr2-ink-400);border-bottom:1px solid var(--pr2-line-soft)}
.sgh .pr2-mono{color:var(--pr2-ink-300);letter-spacing:0}
.sgcol.today .sgh,.sgcol.today .sgh .pr2-mono{color:var(--pr2-brand)}
.sgc{padding:10px 9px;min-width:0}
.sgc+.sgc{border-top:1px solid var(--pr2-line-soft)}
.sgc .ct{font:500 11px var(--pr2-mono);color:var(--pr2-ink-400);font-variant-numeric:tabular-nums}
.sgc .cs{font-size:13px;font-weight:500;color:var(--pr2-ink-900);margin-top:2px;overflow-wrap:anywhere}
.sgc .cn{font-size:11px;color:var(--pr2-ink-500);margin-top:1px}
.sgc .cx{margin-top:7px;display:flex;flex-direction:column;gap:6px;align-items:flex-start}
.sgc .cx .pr2-btn{width:max-content}
.sgc.empty{display:flex;align-items:center;justify-content:center;min-height:52px}
.sgc.empty .dash{width:12px;height:1.5px;background:var(--pr2-line);border-radius:1px}
/* schedule list (mobile mirror) */
.slist{display:none}
.slist .sd{padding:12px var(--pr2-pad) 4px}
.slist .sd+.sd{border-top:1px solid var(--pr2-line-soft)}
.slist .sdh{display:flex;align-items:baseline;gap:8px;font-size:11px;font-weight:500;letter-spacing:.08em;
  text-transform:uppercase;color:var(--pr2-ink-400);padding-bottom:2px}
.slist .sdh .pr2-mono{font-size:11px;letter-spacing:0;text-transform:none;color:var(--pr2-ink-300)}
.slist .sdh.today{color:var(--pr2-brand)}
.slist .sdh.today .pr2-mono{color:var(--pr2-brand)}
.slist .none{font-size:12px;color:var(--pr2-ink-400);padding:8px 0 12px}
.week-empty{padding:8px var(--pr2-pad) 18px;font-size:12.5px;color:var(--pr2-ink-400)}
/* My Lessons — week nav (v2.3) */
.wknav{margin-left:auto;display:inline-flex;align-items:center;gap:4px}
.wkbtn{display:inline-flex;align-items:center;justify-content:center;height:30px;min-width:30px;padding:0 6px;
  border:1px solid var(--pr2-line);border-radius:var(--pr2-r-ctl);background:var(--pr2-card);
  color:var(--pr2-ink-700);font:500 12px var(--pr2-sans);cursor:pointer;transition:border-color .12s,background .12s}
.wkbtn.lbl{padding:0 10px}
.wkbtn:hover:not(:disabled){border-color:var(--pr2-ink-300)}
.wkbtn:disabled{color:var(--pr2-ink-300);cursor:default}
.wkbtn .pr2-icon{width:15px;height:15px}
.wkbtn[data-wk="prev"] .pr2-icon{transform:scaleX(-1)}
/* My Reports — filter bar (v2.3) */
.repfilter{display:flex;flex-wrap:wrap;gap:10px 12px;align-items:flex-end;padding:12px var(--pr2-pad) 4px}
.repfilter[hidden]{display:none}
.repfilter .pr2-field{flex:1 1 150px;min-width:120px}
.repfilter .rfclear{flex:0 0 auto;margin-bottom:1px}
@media (max-width:640px){ .repfilter .pr2-field{flex:1 1 45%} }
/* topbar account menu — nav exits (home / account / logout) · v2.4 */
.pr2-user{cursor:pointer;border-radius:var(--pr2-r-ctl);transition:background .12s}
.pr2-user:hover{background:var(--pr2-inset)}
.pr2-user:focus-visible{outline:2px solid var(--pr2-p400);outline-offset:2px}
.pr2-user .caret{width:13px;height:13px;color:var(--pr2-ink-400);transform:rotate(90deg);flex:none;margin-left:2px}
.pr2-dialog.acct{margin:56px 14px 0 auto;width:min(258px,calc(100vw - 28px))}
.acct-menu{display:flex;flex-direction:column;padding:8px;background:var(--pr2-card);
  border:1px solid var(--pr2-line);border-radius:var(--pr2-r-card);box-shadow:var(--pr2-shadow)}
.acct-head{display:flex;align-items:center;gap:10px;padding:6px 4px 10px 8px;border-bottom:1px solid var(--pr2-line-soft);margin-bottom:6px}
.acct-head .u-meta{flex:1;min-width:0}
.acct-x{margin-left:auto;flex:none;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;
  border:0;border-radius:var(--pr2-r-ctl);background:none;color:var(--pr2-ink-400);cursor:pointer;transition:background .12s,color .12s}
.acct-x:hover{background:var(--pr2-inset);color:var(--pr2-ink-900)}
.acct-x .pr2-icon{width:15px;height:15px}
.acct-item{display:flex;align-items:center;gap:11px;padding:10px;border-radius:var(--pr2-r-ctl);font-size:13px;font-weight:500;
  color:var(--pr2-ink-900);background:none;border:0;text-decoration:none;cursor:pointer;text-align:left;width:100%;min-height:44px}
.acct-item .pr2-icon{width:16px;height:16px;color:var(--pr2-ink-500);flex:none}
.acct-item:hover{background:var(--pr2-inset)}
.acct-item:hover .pr2-icon{color:var(--pr2-ink-700)}
.acct-item.pr2-btn.danger{justify-content:flex-start}.acct-item.pr2-btn.danger .pr2-icon{color:currentColor}
/* today-live chip — join today's live lesson from any section · v2.4 */
.livechip{display:inline-flex;align-items:center;gap:7px;height:32px;padding:0 12px;border-radius:999px;cursor:pointer;
  font:600 12.5px var(--pr2-sans);white-space:nowrap;border:1px solid var(--pr2-line);background:var(--pr2-card);color:var(--pr2-ink-700);max-width:230px}
.livechip[hidden]{display:none}
.livechip .lc-t{overflow:hidden;text-overflow:ellipsis}
.livechip .pr2-icon{flex:none;color:var(--pr2-ink-400)}
.livechip.soon:hover{border-color:var(--pr2-ink-300)}
.livechip.live{background:var(--pr2-green-bg);border-color:transparent;color:var(--pr2-green)}
.livechip.live i{width:7px;height:7px;border-radius:50%;background:var(--pr2-green);flex:none;animation:lcpulse 1.6s ease-in-out infinite}
@keyframes lcpulse{0%,100%{opacity:1}50%{opacity:.4}}
/* tablet + mobile: keep the chip compact so the topbar never overflows — drop the subject
   (Join / start-time is enough); mobile also drops the secondary "starting soon" chip */
@media (max-width:1024px){ .livechip .lc-sub{display:none} }
/* 🔴 2026-11-05 JH-320-OVERFLOW:.pr2-user 的 min-width:min-content 是 08-06 那条疤(pr-design-v2.css:619)在 ≤640 档的补齐 ——
   共享层给 .pr2-user 的 min-width:0 配的药是「.u-meta 省略号让路」,而这一档正好把 .u-meta display:none 掉 ⇒ 盒里只剩
   avatar 32 + gap 10 + caret 13 全是 flex:none,min-width:0 只会把父盒压得比内容还小:320 档 live 行实测被压到 29.4px、
   caret right=327.6 ⇒ 横溢 7px(非 live 档 over=0 = 「刚好不溢出」的另一面)。代价 .pr2-school 51.4→23.8,走既有省略号。 */
@media (max-width:640px){ .livechip{max-width:118px;padding:0 10px} .livechip.soon{display:none} .pr2-user .u-meta{display:none} .pr2-user{min-width:min-content} .sh-badge{display:none} }
@media (max-width:640px){ .sgrid{display:none} .slist{display:block} }

/* ——— resource rows ——— */
/* 🔴 2026-11-05 单 SC:Catch-up 组标题 + 两组之间那条线。
   rrows+rrows 这条相邻选择器必须有 —— rrow+rrow 的分隔线跨不过容器边界,没它两组会贴在一起、
   看起来像漏了一条线;而 Q1 裁 A 下另一组不出标题,组边界只剩这条线可用。
   标题刻意不写 white-space:nowrap —— 320 档装不下这 26 个字符时要让它折行,
   不折就是把顶栏那条 7px 横溢(#1891)在录像块里重犯一次。
   ⚠️ 本段注释内**不许出现反引号**:这整片 CSS 住在模板串里,反引号会把模板字面量当场截断
   (#1891 那条疤注释踩过一次,今天同一处第二次 —— node --check 抓得到,npm run build:ce 抓不到)。 */
.rgrp{margin:0;padding:12px var(--pr2-pad) 0;font-size:12px;font-weight:600;letter-spacing:.02em;color:var(--pr2-ink-700)}
.rrows+.rrows{border-top:1px solid var(--pr2-line-soft)}
.rrows{padding:4px var(--pr2-pad) 10px}
.rrow{display:flex;align-items:center;gap:12px;padding:12px 0;flex-wrap:wrap}
.rrow+.rrow{border-top:1px solid var(--pr2-line-soft)}
.rrow .pr2-icon{color:var(--pr2-ink-400)}
.rrow .rb{flex:1;min-width:180px}
.rrow .rb .r1{font-size:13px;font-weight:500;color:var(--pr2-ink-900)}
.rrow .rb .r2{font:400 11px var(--pr2-mono);font-variant-numeric:tabular-nums;color:var(--pr2-ink-400);margin-top:2px}
.rrow .acts{display:flex;gap:2px;margin-left:auto}
.rgroups{display:grid;gap:20px}
.res-none{border:1px dashed var(--pr2-line);border-radius:var(--pr2-r-card);padding:26px 20px;text-align:center;font-size:12.5px;color:var(--pr2-ink-500)}
.rrow .rt{width:16px;height:16px;flex:none}

/* ——— My Reports (v2.2.1: term stats + latest spotlight + quiet month-grouped log) ——— */
/* §5 stats strip = .pr2-kpis 3-col; Attended green / Missed red */
.pr2-kpis.rep3{grid-template-columns:repeat(3,1fr)}
.pr2-kpis.rep3 .pr2-kpi .val b.g{color:var(--pr2-green)}
.pr2-kpis.rep3 .pr2-kpi .val b.r{color:var(--pr2-red)}
@media (max-width:640px){ .pr2-kpis.rep3{grid-template-columns:1fr} }
/* §5 latest-report spotlight */
.spot{padding:24px var(--pr2-pad) 22px;display:flex;flex-direction:column;gap:8px}
.spot .sp-cap{display:flex;align-items:center;gap:8px}
.spot .sp-h{font-size:17px;font-weight:600;letter-spacing:-.01em;color:var(--pr2-ink-900)}
.spot .sp-m{font:400 11.5px var(--pr2-mono);color:var(--pr2-ink-400)}
.spot .rep-quote{margin:4px 0 2px;max-width:70ch}
.spot .sp-a{display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap}
@media (max-width:640px){ .spot .sp-a .pr2-btn{flex:1;min-height:44px} }
/* §5 Filter ↓ toggle */
.repfiltbtn{margin-left:auto;display:inline-flex;align-items:center;gap:4px;background:none;border:0;cursor:pointer;
  font-size:12.5px;font-weight:500;color:var(--pr2-brand);padding:2px 4px}
.repfiltbtn .pr2-icon{width:12px;height:12px;transform:rotate(90deg);transition:transform .14s}
.repfiltbtn[aria-expanded="true"] .pr2-icon{transform:rotate(-90deg)}
/* §6/§7/§8 care: what-happens steps + form caps labels */
.steps{padding:6px var(--pr2-pad) 14px;display:flex;flex-direction:column}
.step{display:flex;gap:12px;padding:11px 0;align-items:flex-start}
.step+.step{border-top:1px solid var(--pr2-line-soft)}
.step .sn{flex:none;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:11px;
  background:var(--pr2-p50,#efeafb);color:var(--pr2-brand)}
.step p{margin:0;font-size:12.5px;line-height:1.5;color:var(--pr2-ink-700)}
.formbody .pr2-field>.pr2-caps,.formbody .pr2-field>label.pr2-caps{display:block;margin-bottom:9px}
.emg-bar{display:flex;gap:11px;align-items:flex-start;padding:13px 16px;border:1px solid var(--pr2-line);
  border-radius:var(--pr2-r-ctl);background:var(--pr2-inset,#f3f0e9);font-size:12px;line-height:1.55;color:var(--pr2-ink-700)}
.emg-bar .pr2-icon{color:var(--pr2-ink-400);flex:none;margin-top:2px;width:15px;height:15px}
.emg-bar b{font-weight:600;color:var(--pr2-ink-900)}
.pr2-kpis.sup3.assure .pr2-kpi.sup{cursor:default}
.pr2-kpis.sup3.assure .pr2-kpi.sup:hover{background:var(--pr2-card)}
.rmonth{font-size:11px;font-weight:500;letter-spacing:.08em;text-transform:uppercase;color:var(--pr2-ink-500);
  padding:14px 0 4px;border-bottom:1px solid var(--pr2-line-soft)}
.rmonth:first-child{padding-top:6px}
.rmonth .mstat{font:400 10.5px var(--pr2-mono);letter-spacing:0;text-transform:none;color:var(--pr2-ink-400)}
.rmonth .mmiss{color:var(--pr2-red)}
.reprow{display:flex;align-items:center;gap:12px;padding:12px 0;width:100%;text-align:left;cursor:pointer}
.reprow+.reprow{border-top:1px solid var(--pr2-line-soft)}
.reprow .rb{flex:1;min-width:0}
.reprow .rb .r1{font-size:13.5px;font-weight:500;color:var(--pr2-ink-900)}
.reprow .rb .r2{font-size:11.5px;color:var(--pr2-ink-500);margin-top:2px}
.reprow>.pr2-att{flex:none}
/* pre/post-lesson quiz — two compact columns (raw 0–1 → %; "—" when absent). SD-V2 lesson-reports.
   .rb is flex:1 so it pushes quiz + pill + chev to the right; the row's gap:12px spaces them. */
.reprow>.rquiz{flex:none;display:flex;gap:14px}
.rquiz .qz{display:flex;flex-direction:column;align-items:flex-end;line-height:1.15;min-width:34px}
.rquiz .qz .ql{font-size:9.5px;letter-spacing:.05em;text-transform:uppercase;color:var(--pr2-ink-400)}
.rquiz .qz b{font-size:13px;font-weight:500;color:var(--pr2-ink-800)}
@media (max-width:640px){ .reprow>.rquiz{gap:10px} .rquiz .qz{min-width:30px} }
.reprow .rb .r3{font-size:12px;color:var(--pr2-ink-500);margin-top:3px;overflow:hidden;text-overflow:ellipsis;
  white-space:nowrap;max-width:72ch}
.reprow .chev{flex:none;width:14px;height:14px;color:var(--pr2-ink-300);transition:transform .14s ease-out,color .12s}
.reprow:hover .rb .r1{color:var(--pr2-brand)}
.reprow:hover .chev{color:var(--pr2-brand);transform:translateX(2px)}
/* pager footer */
.pgfoot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
  padding:12px var(--pr2-pad) 14px;border-top:1px solid var(--pr2-line-soft)}
.pgfoot .pgsum{font:400 11.5px var(--pr2-mono);color:var(--pr2-ink-400)}

/* ——— report viewer dialog body ——— */
.rep-att{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12.5px;color:var(--pr2-ink-700)}
.rep-quote{font:italic 400 15px/1.6 var(--pr2-serif);color:var(--pr2-ink-900);margin:0;
  border-left:2px solid var(--pr2-p300);padding-left:14px}
.rep-sub h4{font-size:13px;font-weight:600;color:var(--pr2-ink-900);margin:0 0 3px;display:flex;align-items:baseline;gap:8px}
.rep-sub h4 .pr2-mono{font-size:11px;color:var(--pr2-ink-400);font-weight:400}
.rep-sub p{margin:0;font-size:12.5px;line-height:1.6;color:var(--pr2-ink-700)}
.rep-scroll{max-height:56vh;overflow:auto}

/* ——— top bar bell + sample badge ——— */
.pr2-menu-btn{flex:none}   /* crowded embed topbar must not squeeze the 44px touch target */
.bellbtn{position:relative;width:40px;height:40px;display:inline-flex;align-items:center;justify-content:center;
  border-radius:var(--pr2-r-ctl);color:var(--pr2-ink-700);flex:none}
.bellbtn:hover{background:var(--pr2-inset)}
.bellbtn .pr2-icon{width:17px;height:17px}
.bellbtn .bdot{position:absolute;top:9px;right:10px;width:7px;height:7px;border-radius:50%;background:var(--pr2-amber);
  box-shadow:0 0 0 2px var(--pr2-card)}
.sh-badge{font-size:10px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;
  background:var(--pr2-amber);color:#fff;padding:2px 8px;border-radius:999px;flex:none}
/* v2.2.1: ≤640 the long "…'s learning space" truncated mid-word (cheap ellipsis);
   swap to a short variant instead of clipping */
.pr2-school .name.short{display:none}
@media (max-width:640px){
  .pr2-school .name.long{display:none}
  .pr2-school .name.short{display:block}
}

/* ——— gate (denied / not-linked) ——— */
.gate{max-width:560px;margin:32px auto 0}

/* ——— sidebar inner wrapper ———
   .side-in carries the flex column so it can be the sticky panel of the
   ≤1024 drawer (see override below). */
.side-in{display:flex;flex-direction:column;flex:1;min-height:0}

/* ——— CE-embed drawer fix (≤1024) ———
   pr-design-v2.css makes .pr2-side position:fixed for the drawer. Inside a
   Wix-embedded CE, fixed is unreliable (host transform — see the toast note
   in pr-design-v2.css). Same visual, but absolute inside .sh-root + a sticky
   inner panel so the nav is visible at any scroll depth. */
@media (max-width:1024px){
  .pr2-side{position:absolute;top:0;bottom:0;left:0;height:auto;max-height:none;overflow:visible}
  .side-in{position:sticky;top:0;max-height:100vh;overflow-y:auto}
  .pr2-scrim{position:absolute}
}
/* ——— FOUC guard: the mobile drawer scrim must NOT flash on load (MJ real-device, mobile-only) ———
   pr-design-v2.css hides .pr2-scrim via opacity:0 + transition:opacity .16s, but those rules live in the
   ASYNC @import. On the first frame(s) before the @import lands, the scrim's opacity is the default 1; when
   the @import then applies opacity:0 WITH its transition, the browser animates 1 to 0 — a dark backdrop that
   fades out (~<1s). It only bites on mobile (max-width 1024) because the desktop rail is always-on, no scrim.
   Fix: hard-hide the scrim SYNCHRONOUSLY here (this style block is inline, so it applies on the very first
   frame) with opacity:0 + visibility:hidden — so there is no 1 to 0 transition to see. nav-open still reveals
   it (below), so the drawer scrim opens/closes exactly as before. */
.pr2-scrim{opacity:0;visibility:hidden}
.pr2-app.nav-open .pr2-scrim{opacity:1;visibility:visible}

/* ——— DEEP top bar on mobile (art-direction check #1) ———
   The deep rail is the one large brand-colour surface. On mobile the rail folds into an
   off-canvas drawer, so the top bar itself takes the royal gradient — the page keeps a
   coloured "owner" instead of collapsing to plain white. On-dark ink for the whole bar. */
@media (max-width:720px){
  [data-nav="deep"] .pr2-top{
    background:linear-gradient(120deg, var(--pr2-p800) 0%, var(--pr2-p900) 100%);
    backdrop-filter:none; border-bottom:0; color:#fff;
  }
  [data-nav="deep"] .pr2-top .pr2-menu-btn{ color:#fff; }
  [data-nav="deep"] .pr2-top .pr2-menu-btn:hover{ background:rgba(255,255,255,.12); }
  [data-nav="deep"] .pr2-top .pr2-school .trust{ color:rgba(255,255,255,.62); }
  [data-nav="deep"] .pr2-top .pr2-school .name{ color:#fff; }
  [data-nav="deep"] .pr2-top .bellbtn{ color:#fff; }
  [data-nav="deep"] .pr2-top .bellbtn:hover{ background:rgba(255,255,255,.12); }
  [data-nav="deep"] .pr2-top .pr2-vsep{ background:rgba(255,255,255,.22); }
  [data-nav="deep"] .pr2-top .pr2-user .nm{ color:#fff; }
  [data-nav="deep"] .pr2-top .pr2-user .ro{ color:rgba(255,255,255,.6); }
  [data-nav="deep"] .pr2-top .pr2-avatar{ background:rgba(255,255,255,.16); color:#fff; }
  [data-nav="deep"] .pr2-top .pr2-user .caret{ color:rgba(255,255,255,.7); }
}

/* ——— CE-embed shell: size to content; frame band is killed at the source (#8) ———
   pr-design-v2's desktop shell uses vh (.pr2-app{min-height:100vh} + .pr2-side{height:100vh}); vh
   is measured inside the Wix editor's iFrame and bakes a wrong (huge, ~2162px) box → a big empty
   band (#29). We clear vh here (min-height:0). ⚠️ CORRECTION (MJ probe 2026-07-18): the ~1945px
   live band came from Wix writing the frame height as a stylesheet rule ON THE HOST — now
   neutralised by an inline min-height:0 in connectedCallback (inline beats the rule). The earlier
   note here ("the Wix host carries a fixed min-height we can only FILL via a flex chain") was an
   UNVERIFIED assumption and is wrong: the host min-height is overridable, so the box sizes to
   content. The flex chain (:host/.sh-root flex columns, .pr2-app flex:1) is kept — harmless, and it
   still fills gracefully if a frame ever out-sizes content — but it is NOT what removes the band.
   No floor, no vh anywhere. The page hides the Wix header ("No Header & Footer"). Desktop sidebar
   stays a sticky rail via a sticky .side-in. */
.sh-root .pr2-app { flex:1; min-height: 0; }
@media (min-width:1025px){
  .sh-root .pr2-side { position:static; top:auto; height:auto; max-height:none; z-index:auto; overflow:visible; align-self:stretch; }
  .sh-root .side-in  { position:sticky; top:0; max-height:100vh; overflow-y:auto; }
}

/* ——— responsive composition (ported from the prototype) ——— */
@media (max-width:1024px){
  .duo{grid-template-columns:minmax(0,1fr)}
  .rail{grid-template-columns:repeat(auto-fit,minmax(250px,1fr))}
  .courses{grid-template-columns:minmax(0,1fr)}
}
@media (max-width:640px){
  .kpis-row{grid-template-columns:1fr 1fr}
  .kpis-row .pr2-kpi:nth-child(3){grid-column:1/-1}
  .quick{grid-template-columns:1fr}
  .rail{grid-template-columns:1fr}
  .lrow{flex-wrap:wrap}
  .lrow .pr2-btn{flex:1 1 100%}
  .rrow .acts,.reprow .acts{margin-left:0;flex-basis:100%}
  .rrow .acts .pr2-btn,.reprow .acts .pr2-btn{flex:1;min-height:44px}
  .bellbtn{width:44px;height:44px}
  .qcard{flex-direction:row;align-items:center;gap:12px;min-height:0;padding:14px 16px}
  .qcard .qb{flex:1;min-width:0}
  .qcard .go{margin:0}
  .qcard .go .gt{display:none}
  .nrow{min-height:44px;align-items:center}
}

/* ═══════════════════════════════════════════════════════════════
   CARE composition (ported verbatim from student-care.js STYLE).
   Only care-unique selectors are kept — the shared shell selectors
   (.app-sec/.duo/.rail/.talk/.nrows/.rrows + the ≤1024 drawer block)
   are already defined above by the home shell; the care copies are
   dropped to avoid the drawer-position collision. The [hidden] guard
   is re-scoped from .sc-root to .sh-root.
   ═══════════════════════════════════════════════════════════════ */
.sh-root [hidden] { display:none !important; }   /* author display (.pr2-btn 等) 不得压过 hidden */
/* REC-01 recording error toast — absolute inside .sh-root (never fixed: Wix host transform). */
/* 🔴 留痕必须在【当前视口】里。原来是 absolute 相对 .sh-root ⇒ 落在整页最下面,实测三视口可见面积**全是 0**
   (mobile top 1789 / 视口高 664)= 等于没留痕。解法照 :616 侧边栏那个实战验证过的模式(absolute 外壳 +
   sticky 内层)。🔴 外壳必须 pointer-events:none,否则铺满整页把点击全吃掉(用例钉着)。
   🔴 本区在 STYLE 模板串里,注释中一个反引号都不许有(连举例都不行)—— 全文 docs/SPEC-stu-silent-fix.md §9.3/§9.4。 */
.rec-toast-shell{position:absolute;inset:0;pointer-events:none;z-index:70;display:flex;align-items:flex-end;justify-content:center}
.rec-toast{position:sticky;bottom:24px;pointer-events:auto;max-width:min(90%,420px);
  display:flex;flex-direction:column;gap:8px}
.rec-toast .rtrow{background:var(--pr2-ink-900);color:#fff;font:500 13px/1.45 var(--pr2-sans);padding:11px 16px;
  border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.28);display:flex;align-items:flex-start;gap:10px}
.rec-toast .tx{flex:1;min-width:0;text-align:left;overflow-wrap:anywhere}
.rec-toast .rtrow .act{flex:none;color:#fff;text-decoration:underline;font-weight:600}
/* ✕ 命中区按 --pr2-tap(≥44px,ADR-019):赶不走的常驻是另一种缺陷。负 margin 让它不撑高通知条。 */
.rec-toast .rtrow .tx-x{flex:none;background:none;border:0;padding:0;cursor:pointer;color:#fff;opacity:.75;display:flex;
  align-items:center;justify-content:center;min-width:var(--pr2-tap);min-height:var(--pr2-tap);margin:-14px -12px -14px 0}
.rec-toast .rtrow .tx-x:hover{opacity:1} .rec-toast .rtrow .tx-x .pr2-icon{width:14px;height:14px}

/* REC-1 (SPEC 2026-08-03 §③ 修订): in-page recording player dialog.
   16:9 stage on black — the player is the only place the authorised URL ever lives. */
/* ⚠️ 必须覆写 max-width 而不是 width:真源是 pr-design-v2.css 的
   dialog.pr2-dialog{max-width:min(600px,92vw)},只设 width 会被它压住 —— 首版就是这么
   静默失效的(声明写着 880,三视口探针实测 600)。一条不生效的声明比没有更坏:它读起来像真源。
   录像要看得清,所以本弹窗比通用 600 宽。 */
.pr2-dialog.rec{max-width:min(880px,calc(100vw - 24px))}
.rec-stage{position:relative;aspect-ratio:16/9;background:#000;border-radius:var(--pr2-r-ctl);overflow:hidden}
.rec-stage iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block}
/* ✕ 的 44px 曾经在这里局部治过(共享的 .pr2-sheet-h .x 只有 32px,≤640 才补到 44)。
   UI-A11Y-1(2026-08-04)已把 44px 提到设计系统基线、全断点生效 ⇒ 本页那条局部覆写已删。
   留着一条与共享层同值的覆写,下一个人会以为「这里有特殊需求」而不敢碰。 */
/* ≤640 the dialog goes near-full-screen (rules/ce-ui: a mobile dialog must be able to;
   a 16:9 stage inside a 258px-ish sheet is unwatchable). */
@media (max-width:640px){
  /* 交还给设计系统的 bottom-sheet 规则(≤640 dialog 全宽贴底)。上面那条 .pr2-dialog.rec 特异性
     比 dialog.pr2-dialog 高,不放开的话它会把 880 的上限带进手机、把贴底全宽压掉。 */
  .pr2-dialog.rec{max-width:100vw}
  .rec-stage{border-radius:8px}
}

/* two-column composition — care adds .stack */
.stack { display:grid; gap:16px; }

/* wellbeing moods */
.moods { display:grid; grid-template-columns:repeat(5,1fr); gap:8px; }
.mood { display:flex; flex-direction:column; align-items:center; gap:7px; padding:13px 4px 11px; border:1px solid var(--pr2-line);
  border-radius:var(--pr2-r-ctl); background:var(--pr2-card); color:var(--pr2-ink-500); font-size:11.5px; font-weight:500;
  transition:border-color .14s ease-out,background .14s ease-out,color .14s ease-out; min-height:44px; }
.mood svg { width:26px; height:26px; stroke:currentColor; stroke-width:1.4; fill:none; stroke-linecap:round; stroke-linejoin:round; }
.mood:hover { border-color:var(--pr2-ink-300); color:var(--pr2-ink-900); }
.mood[aria-pressed="true"] { border-color:var(--pr2-brand); background:var(--pr2-p50); color:var(--pr2-brand); }

/* forms & confirmations */
.formbody { padding:14px var(--pr2-pad) 18px; display:grid; gap:16px; }
.formbody .note { display:flex; align-items:flex-start; gap:7px; font-size:11.5px; color:var(--pr2-ink-400); line-height:1.55; }
.formbody .note .pr2-icon { width:13px; height:13px; margin-top:1px; flex:none; }
.formbody .fr { display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
.formbody.hidden { display:none; }
.formbody.sending { opacity:.65; pointer-events:none; }
.confirm { display:none; padding:22px var(--pr2-pad) 22px; }
.confirm.on { display:block; }
/* §12 outcome pip: colour/size/icon come from .pr2-outcome.sm[data-st="success"] in
   pr-design-v2.css; only keep confirm's left-aligned 12px gap (component default is 0 auto 14px) */
.confirm .pr2-outcome { margin:0 0 12px; }
.confirm h3 { font-size:14.5px; font-weight:600; color:var(--pr2-ink-900); margin:0 0 5px; }
.confirm p { margin:0 0 10px; font-size:12.5px; line-height:1.6; color:var(--pr2-ink-700); max-width:52ch; }
.confirm .secure { display:flex; align-items:center; gap:7px; font-size:11.5px; color:var(--pr2-ink-400); margin-bottom:14px; }
.confirm .secure .pr2-icon { width:13px; height:13px; flex:none; }
.confirm .secure.rcpt { margin-top:-8px; }
.confirm .secure .pr2-mono { color:var(--pr2-ink-700); }

/* JOIN-SERVER-CLOCK U3:设备时钟偏差提示,内容区顶、所有分节共用一行(.pr2-msg 皮肤来自 pr-design-v2) */
.pr2-msg[data-clock-skew] { margin:0 0 12px; }
.pr2-msg[data-clock-skew][hidden] { display:none; }

/* inline error banner — amber (calm), retry inside; never lose content */
.sc-err { display:flex; align-items:flex-start; gap:10px; }
.sc-err[hidden] { display:none; }
.sc-err .pr2-icon { color:var(--pr2-red); flex:none; margin-top:2px; width:14px; height:14px; }
.sc-err .msg { flex:1; min-width:0; }
.sc-err .pr2-btn { flex:none; }

/* STU-SILENT:资源没有可打开的链接时,替代那个「点了没反应」的 Open 按钮。 */
.res-nolink{flex:none;font-size:11.5px;color:var(--pr2-ink-700);opacity:.85}

/* assurance strip (safeguarding) */
.assure { display:grid; grid-template-columns:repeat(3,1fr); gap:1px; background:var(--pr2-line); border:1px solid var(--pr2-line);
  border-radius:var(--pr2-r-card); overflow:hidden; box-shadow:var(--pr2-shadow); margin-top:16px; }
.assure > div { background:var(--pr2-card); padding:14px 16px; }
.assure .at { display:flex; align-items:center; gap:7px; font-size:12px; font-weight:600; color:var(--pr2-ink-900); margin-bottom:5px; }
.assure .at .pr2-icon { width:14px; height:14px; color:var(--pr2-ink-500); }
.assure p { margin:0; font-size:11.5px; line-height:1.55; color:var(--pr2-ink-500); }

/* support channels (care) — .nrows already defined by home shell */
.chan { display:flex; align-items:flex-start; gap:11px; padding:12px 0; }
.chan + .chan { border-top:1px solid var(--pr2-line-soft); }
.chan .pr2-icon { color:var(--pr2-ink-400); margin-top:1px; }
.chan .cb .c1 { font-size:12.5px; font-weight:500; color:var(--pr2-ink-900); }
.chan .cb .c2 { font-size:11.5px; color:var(--pr2-ink-500); margin-top:1px; line-height:1.5; }
.emg { margin-top:4px; padding:12px 14px; border:1px solid var(--pr2-line); border-radius:var(--pr2-r-ctl); background:var(--pr2-inset);
  font-size:12px; line-height:1.55; color:var(--pr2-ink-700); }
.emg b { font-weight:600; color:var(--pr2-ink-900); }

/* ticket rows (care) — .rrows already defined by home shell */
.tkrow { padding:12px 0; }
.tkrow + .tkrow { border-top:1px solid var(--pr2-line-soft); }
.tkhead { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
.tkrow.hasreply .tkhead { cursor:pointer; }
.tkrow .id { font:500 11.5px var(--pr2-mono); font-variant-numeric:tabular-nums; color:var(--pr2-ink-400); flex:none; }
.tkrow .tb { flex:1; min-width:170px; }
.tkrow .tb .t1 { font-size:13px; font-weight:500; color:var(--pr2-ink-900); overflow-wrap:anywhere; }
.tkrow .tb .t2 { font-size:11.5px; color:var(--pr2-ink-500); margin-top:1px; }
.tkrow .ago { font:400 11px var(--pr2-mono); color:var(--pr2-ink-400); }
/* ticket reply closed-loop: unread dot · chevron · expandable team reply */
.tkdot { display:inline-block; width:7px; height:7px; border-radius:50%; background:var(--pr2-red); margin-left:6px; vertical-align:middle; }
.tkchev { width:13px; height:13px; color:var(--pr2-ink-400); flex:none; transition:transform .15s; }
.tkrow.open .tkchev { transform:rotate(90deg); }
.tkreply { display:none; margin:10px 0 2px; padding:12px 14px; border:1px solid var(--pr2-line); border-radius:10px; background:var(--pr2-inset); }
.tkrow.open .tkreply { display:block; }
.tkreply .tkrtext { font-size:13px; color:var(--pr2-ink-800); line-height:1.55; margin:0; overflow-wrap:anywhere; }
.tkreply .tksig { font-size:11.5px; font-weight:500; color:var(--pr2-ink-500); margin-top:8px; }
/* ③ Reopen affordance on closed tickets — quiet, right-aligned, below the head/reply */
.tkactions { display:flex; justify-content:flex-end; margin-top:8px; }
.tkactions .pr2-btn { flex:none; }
.formbody .note.leave-note { color:var(--pr2-ink-600); }
.opt { text-transform:none; letter-spacing:0; font-weight:400; color:var(--pr2-ink-300); }

/* feedback dialog body */
.fbwrap[hidden] { display:none; }
/* feedback privacy notice — quiet grey line by the submit button; wraps full-width first on narrow footers */
.fb-privacy{font-size:11.5px;line-height:1.4;color:var(--pr2-ink-400)}
@media (max-width:640px){ .fb-privacy{flex:1 1 100%;order:-1;margin-bottom:2px} }
.fbdone[hidden] { display:none; }
.fbdone .confirm { display:block; padding:20px 22px 4px; }

/* care responsive additions */
@media (max-width:640px) {
  .moods { gap:6px; }
  .mood { padding:12px 2px 10px; font-size:10.5px; }
  .assure { grid-template-columns:1fr; }
  .sc-err { flex-wrap:wrap; }
  .sc-err .pr2-btn { flex:1 1 100%; }
}
`;

  /* ─────────────────────────────────────────────────────────────
     CH.2 — ICONS (inline sprite · 24 grid · 1.6px stroke · no emoji)
     + MARKUP skeleton. Dynamic regions are empty containers filled
     by the render functions in CH.5.
     ───────────────────────────────────────────────────────────── */
  const ICONS = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <symbol id="i-grid" viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></symbol>
    <symbol id="i-book" viewBox="0 0 24 24"><path d="M12 6.6C10.5 5.4 8.5 4.9 6 4.9c-.7 0-1.4.05-2 .14V18.2c.6-.09 1.3-.14 2-.14 2.5 0 4.5.55 6 1.64 1.5-1.09 3.5-1.64 6-1.64.7 0 1.4.05 2 .14V5.04c-.6-.09-1.3-.14-2-.14-2.5 0-4.5.5-6 1.7Z"/><path d="M12 6.6v13.1"/></symbol>
    <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></symbol>
    <symbol id="i-cal" viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v3.5M15.5 3.5v3.5"/></symbol>
    <symbol id="i-folder" viewBox="0 0 24 24"><path d="M4 7A1.5 1.5 0 0 1 5.5 5.5h4L11.5 8h7A1.5 1.5 0 0 1 20 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5V7Z"/></symbol>
    <symbol id="i-file" viewBox="0 0 24 24"><path d="M13.5 3.5H7a1.5 1.5 0 0 0-1.5 1.5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5l-5-5Z"/><path d="M13.5 3.5v5h5M9 12.5h6M9 16h4"/></symbol>
    <symbol id="i-heart" viewBox="0 0 24 24"><path d="M12 19.8c-4.5-3-8-6.1-8-9.6C4 7.5 6 5.6 8.4 5.6c1.5 0 2.8.7 3.6 1.9.8-1.2 2.1-1.9 3.6-1.9C18 5.6 20 7.5 20 10.2c0 3.5-3.5 6.6-8 9.6Z"/></symbol>
    <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3.5 5 6v5.5c0 4.4 3 7.5 7 9 4-1.5 7-4.6 7-9V6l-7-2.5Z"/><path d="m9.2 12 2 2 3.6-4"/></symbol>
    <symbol id="i-ticket" viewBox="0 0 24 24"><path d="M4.5 9V7A1.5 1.5 0 0 1 6 5.5h12A1.5 1.5 0 0 1 19.5 7v2a2.5 2.5 0 0 0 0 5v2A1.5 1.5 0 0 1 18 17.5H6A1.5 1.5 0 0 1 4.5 16v-2a2.5 2.5 0 0 0 0-5Z"/><path d="M13.5 6v2M13.5 11v2M13.5 16v1.5"/></symbol>
    <symbol id="i-bell" viewBox="0 0 24 24"><path d="M12 4a5 5 0 0 0-5 5v3.1c0 .8-.3 1.6-.9 2.2l-1.1 1.2h14l-1.1-1.2a3.2 3.2 0 0 1-.9-2.2V9a5 5 0 0 0-5-5Z"/><path d="M10 18.5a2 2 0 0 0 4 0"/></symbol>
    <symbol id="i-menu" viewBox="0 0 24 24"><path d="M4.5 7h15M4.5 12h15M4.5 17h15"/></symbol>
    <symbol id="i-x" viewBox="0 0 24 24"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/></symbol>
    <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5"/></symbol>
    <symbol id="i-check" viewBox="0 0 24 24"><path d="m5.5 12.5 4.2 4.2 8.8-9.4"/></symbol>
    <symbol id="i-download" viewBox="0 0 24 24"><path d="M12 4.5v10M8 11l4 3.9 4-3.9M5 19.5h14"/></symbol>
    <symbol id="i-open" viewBox="0 0 24 24"><path d="M14 5h5v5M19 5l-8 8M19 13.5V18a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18V6.5A1.5 1.5 0 0 1 6.5 5H11"/></symbol>
    <symbol id="i-video" viewBox="0 0 24 24"><rect x="3.5" y="7" width="12" height="10" rx="2"/><path d="m15.5 13.5 5 2.5v-8l-5 2.5"/></symbol>
    <symbol id="i-eye" viewBox="0 0 24 24"><path d="M3.5 12S6.5 6.5 12 6.5 20.5 12 20.5 12 17.5 17.5 12 17.5 3.5 12 3.5 12Z"/><circle cx="12" cy="12" r="2.6"/></symbol>
    <symbol id="i-lock" viewBox="0 0 24 24"><rect x="6" y="10.5" width="12" height="9" rx="1.5"/><path d="M9 10.5V8a3 3 0 0 1 6 0v2.5M12 14v2"/></symbol>
    <symbol id="i-home" viewBox="0 0 24 24"><path d="M4 11.5 12 5l8 6.5"/><path d="M6 10.5V18.5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V10.5"/><path d="M10 19.5V14h4v5.5"/></symbol>
    <symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.3"/><path d="M5.5 19.5a6.5 6.5 0 0 1 13 0"/></symbol>
    <symbol id="i-logout" viewBox="0 0 24 24"><path d="M13.5 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19h7"/><path d="M10 12h10m-3-3 3 3-3 3"/></symbol>
    <symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 11v4.5M12 8.2h.01"/></symbol>
    <symbol id="i-ruler" viewBox="0 0 24 24"><path d="M14.9 3.6l5.5 5.5a1.6 1.6 0 0 1 0 2.3l-8.5 8.5a1.6 1.6 0 0 1-2.3 0L4.1 14.4a1.6 1.6 0 0 1 0-2.3l8.5-8.5a1.6 1.6 0 0 1 2.3 0z"/><path d="M8.6 12.2l1.7 1.7M11.3 9.5l1.7 1.7M14 6.8l1.7 1.7"/></symbol>
    <symbol id="i-msg" viewBox="0 0 24 24"><path d="M20 12.5a7 7 0 0 1-7 6.8c-1.2 0-2.3-.2-3.3-.7L5 20l1.5-4.2a7.4 7.4 0 0 1-1.5-4.3A7 7 0 0 1 12 4.7a7 7 0 0 1 8 7.8Z"/></symbol>
    <symbol id="i-phone" viewBox="0 0 24 24"><path d="M7.6 4.5c.6 0 1.4 1.5 1.8 2.7.3 1-.4 1.7-1.1 2.3.8 2 2.3 3.6 4.2 4.5.6-.7 1.3-1.4 2.2-1.1 1.2.4 2.8 1.2 2.8 1.8 0 1.6-1.4 2.9-3 2.8C10 17.1 6.9 14 6.5 9.5c-.1-1.6.1-5 1.1-5Z"/></symbol>
    <symbol id="i-send" viewBox="0 0 24 24"><path d="M19.5 4.5 10 14M19.5 4.5 13.2 19.7l-2.6-6.4L4.3 10.9 19.5 4.5Z"/></symbol>
    <symbol id="m-great" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2"/><path d="M9 10.2h.01M15 10.2h.01"/><path d="M8.6 13.4a4.6 4.6 0 0 0 6.8 0"/></symbol>
    <symbol id="m-good" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2"/><path d="M9 10.2h.01M15 10.2h.01"/><path d="M9.2 14.2a3.8 3.8 0 0 0 5.6 0"/></symbol>
    <symbol id="m-okay" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2"/><path d="M9 10.2h.01M15 10.2h.01"/><path d="M9.2 14.8h5.6"/></symbol>
    <symbol id="m-low" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2"/><path d="M9 10.2h.01M15 10.2h.01"/><path d="M9.2 15.6a3.8 3.8 0 0 1 5.6 0"/></symbol>
    <symbol id="m-tough" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2"/><path d="M8.3 9.1l1.6.7M15.7 9.1l-1.6.7"/><path d="M8.8 16a4.4 4.4 0 0 1 6.4 0"/></symbol>
  </defs>
</svg>`;

  /* ── care copy / maps / error banner (ported from student-care.js) ── */
  /* STU-SILENT(P1-A):「这一项打得开吗」的**唯一**判据 —— 渲染门与点击兜底必须问同一个问题,各写一遍就会
     只改一边、「按钮在点了没反应」原地复活。只认非空字符串。🔴 download 分支【不回退到 url】(r1 ④ 判死:
     那会让 {url:x, downloadUrl:undefined} 从「只有 Open」变成两个按钮开同一 URL,超射程)。 */
  const resStr = (v) => (typeof v === 'string' && v.trim()) ? v.trim() : '';
  const resUrlOf = (it, mode) => resStr(it && (mode === 'download' ? it.downloadUrl : it.url));

  const MSG = {
    generic: 'We couldn’t send this just now — nothing you’ve written has been lost. Please try again.',
    offline: 'You look offline — check your connection and try again. Nothing you’ve written has been lost.',
    notBound: 'Your account isn’t linked to a student record yet, so this can’t be sent. Please ask your school to finish setting up your account.',
    sgSuffix: ' If you need someone right now, call Childline on 0800 1111 — free, any time — or tell your tutor in lesson chat.',
  };
  /* SFA-CE:后端 feedbackGate E1 的拒绝码 → 学生看得懂的一句话(SPEC-STUDENT-FEEDBACK-ATTENDED §四 E1)。
     表里没有的码(含 FB_UNKNOWN / FB_INPUT_BAD 之外的新码)落回 MSG.generic 并保留「Try again」。 */
  const FB_MSG = {
    FB_DUPLICATE: 'You’ve already sent feedback for this lesson — thank you. Pick another lesson, or choose “Not about a specific lesson”.',
    FB_NOT_STARTED: 'This lesson hasn’t started yet — you can send feedback once it begins.',
    FB_EXPIRED: 'Feedback for this lesson closed 7 days after it ended. You can still choose “Not about a specific lesson”.',
    FB_NOT_IN_ROSTER: 'We can only take feedback for lessons you were in. If you think this is wrong, tell your tutor or your school.',
    FB_NOT_ATTENDED: 'We can only take feedback for lessons you attended. If you were in this lesson, tell your tutor or your school.',
  };
  const TK_CAT_LABEL = {
    'lesson-access': 'Lesson access', scheduling: 'Scheduling', technical: 'Technical',
    account: 'Account & login', other: 'Other',
    // STU-SUBJ1:漏了这行的话,工单列表会把原始值 `add-subject` 直接上屏
    // (`TK_CAT_LABEL[t.category] || t.category`)—— 用户看见的是内部枚举名。
    'add-subject': 'Add a subject',
  };
  // {label, st}: label = display text; st = a §12-styled data-st (pr-design-v2.css only styles
  // ticket-open/in-progress/pending-close/resolved/complete). Production status values arrive
  // Title-Case w/ spaces and are normalized to these keys in normTicket. 'Closed - No response'
  // has no dedicated pill style → maps to the neutral "ended" ticket-complete.
  const TK_STATUS = {
    open: { label: 'Open', st: 'ticket-open' },
    'in-progress': { label: 'In progress', st: 'ticket-in-progress' },
    'pending-close': { label: 'Pending close', st: 'ticket-pending-close' },
    resolved: { label: 'Resolved', st: 'ticket-resolved' },
    complete: { label: 'Complete', st: 'ticket-complete' },
    'closed-no-response': { label: 'Closed — no response', st: 'ticket-complete' },
  };
  // ended lifecycle states → the green "closed" bucket (and the Reopen affordance). Everything else
  // (open / in-progress / pending-close / unknown) is the amber "still being handled" bucket.
  const TK_CLOSED = new Set(['resolved', 'complete', 'closed-no-response']);
  const DEG_TK_READ = 'tickets-read:failed';   // CT-041 d' 留痕冻结常量(约定与整段理由写在 tests/student-dashboard-sync-wireup.spec.js 的 TK-* 头注,页内不占额度)
  const TK_READFAIL = '<div class="pr2-empty"><div class="disc"><svg class="pr2-icon"><use href="#i-ticket"/></svg></div><h3>We couldn’t load your tickets</h3><p>This is a problem on our side, not yours — please try again in a moment.</p></div>';
  const ERR_BANNER = `<div class="sc-err pr2-msg" data-st="err" role="alert" hidden>
<svg class="pr2-icon"><use href="#i-info"/></svg>
<div class="msg"></div>
<button type="submit" class="pr2-btn ghost sm sc-retry">Try again</button>
</div>`;

  const MARKUP = `
<div class="pr2-base sh-root">
${ICONS}
<!-- REC-01: transient error surface for a recording click (EXPIRED/FORBIDDEN/NOT_LOGGED_IN). Absolute
     inside .sh-root (never position:fixed — Wix host transform breaks fixed). -->
<!-- STU-SILENT:页面级常驻通知条,四条静默失败共用(见 _recRow)。 -->
<div class="rec-toast-shell"><div class="rec-toast" id="recToast" hidden role="alert" aria-live="polite"></div></div>
<div class="pr2-app" id="app" data-nav="deep">
  <div class="pr2-scrim" id="scrim"></div>

  <!-- sidebar · DEEP royal rail (§10 · art-direction golden sample v2-final-fusion-deep,
       MJ 2026-07-18). The student page is the first pilot of the site-wide deep-rail
       standard. Deep + warm is FORBIDDEN (§10), so this page leaves the warm theme and
       wears the golden sample's cool default theme + deep rail — the skin is a coat, the
       content components are byte-identical across skins. -->
  <aside class="pr2-side" id="side" aria-label="Main navigation">
    <div class="side-in">
      <div class="pr2-brand">
        <span class="mark logo"><img src="${PR_BRAND}" alt="Purple Ruler" width="26" height="26"></span>
        <div class="wd">Purple Ruler<small>Student</small></div>
      </div>
      <div class="pr2-ticks" aria-hidden="true"></div>

      <div class="pr2-ngroup">Learning</div>
      <a class="pr2-nav" href="#home" data-sec="home" aria-current="page"><svg class="pr2-icon"><use href="#i-grid"/></svg>Home</a>
      <a class="pr2-nav" href="#lessons" data-sec="lessons"><svg class="pr2-icon"><use href="#i-clock"/></svg>My Lessons</a>
      <a class="pr2-nav" href="#resources" data-sec="resources"><svg class="pr2-icon"><use href="#i-folder"/></svg>Resources</a>
      <a class="pr2-nav" href="#reports" data-sec="reports" id="navReports"><svg class="pr2-icon"><use href="#i-file"/></svg>My Reports<span class="dot" id="repDot" hidden title="New report ready"></span></a>

      <div class="pr2-ngroup">Support</div>
      <a class="pr2-nav" href="#wellbeing" data-sec="wellbeing"><svg class="pr2-icon"><use href="#i-heart"/></svg>Wellbeing</a>
      <!-- Safeguarding nav item removed (MJ 2026-07-18). The section still exists and stays reachable
           via the home "Report a concern" quick card, the Need-to-talk card, and the unbound-gate
           "Need to talk?" button (P0 disclosure path) — it's out of the nav, not orphaned. -->
      <a class="pr2-nav" href="#support" data-sec="support"><svg class="pr2-icon"><use href="#i-ticket"/></svg>Support &amp; Tickets<span class="dot" id="supDot" hidden title="New reply on a ticket"></span><span class="count" id="navCount" hidden>0</span></a>

      <div class="pr2-side-foot">
        <div class="pr2-credit">
          <div class="lab">Need to talk?</div>
          <p style="margin:6px 0 6px;font-size:12px;line-height:1.55;color:rgba(255,255,255,.8)">
            You can check in, or reach a trusted adult, any time.</p>
          <a data-sec="wellbeing" href="#wellbeing">Go to Wellbeing &rarr;</a>
        </div>
      </div>
    </div>
  </aside>

  <!-- main -->
  <div class="pr2-main">
    <header class="pr2-top">
      <button class="pr2-menu-btn" id="menuBtn" aria-label="Open navigation"><svg class="pr2-icon" style="width:18px;height:18px"><use href="#i-menu"/></svg></button>
      <div class="pr2-school">
        <div class="trust" id="topSchool">Purple Ruler</div>
        <div class="name long" id="topName">Student learning space</div>
        <div class="name short" id="topNameS">My space</div>
      </div>
      <button class="livechip" id="liveChip" type="button" hidden></button>
      <span class="sp"></span>
      <span class="sh-badge" id="mockBadge" hidden>Sample data</span>
      <span class="pr2-term" id="termPill" style="cursor:default" hidden><svg class="pr2-icon"><use href="#i-cal"/></svg><span id="termLabel"></span></span>
      <button class="bellbtn" id="bellBtn" aria-label="Notifications">
        <svg class="pr2-icon"><use href="#i-bell"/></svg><span class="bdot" id="bellDot" hidden aria-hidden="true"></span>
      </button>
      <span class="pr2-vsep"></span>
      <div class="pr2-user" id="userBtn" role="button" tabindex="0" aria-haspopup="dialog" aria-label="Account menu">
        <span class="pr2-avatar" id="avatar">–</span>
        <div class="u-meta"><div class="nm" id="userNm">Student</div><div class="ro" id="userRo">&nbsp;</div></div>
        <svg class="pr2-icon caret"><use href="#i-arrow"/></svg>
      </div>
    </header>

    <main class="pr2-content">
      <div class="pr2-msg" data-clock-skew hidden></div>
      <div class="gate" id="gate" hidden></div>

      <div id="secWrap">
      <!-- ─────────────── HOME ─────────────── -->
      <section class="app-sec on" id="sec-home" aria-label="Home">
        <!-- STU-17: course-ended signal (snapshot.reason === 'COURSE_ENDED'). Sits above the masthead so it
             is the first thing read. Signal ONLY this round — nothing below it is intercepted. -->
        <div class="ce-banner" id="courseEndedBanner" role="status" hidden></div>
        <!-- masthead: ONE display moment (Fraunces greeting), left axis (art-direction #2/#10) -->
        <div class="pr2-masthead">
          <div>
            <div class="eyebrow" id="homeEyebrow">Student home</div>
            <h1 class="pr2-greeting" id="greeting">Welcome</h1>
            <div class="sub" id="homeSub"></div>
            <!-- ② KPI degraded: <3 courses → one quiet meta line here; ≥3 → the #homeKpis cards below -->
            <div class="home-meta" id="homeMeta" hidden></div>
          </div>
        </div>
        <div class="pr2-ticks pr2-headrule" aria-hidden="true"></div>

        <div class="duo">
          <div class="home-l">
            <!-- ① the ONE focus card: this-week chips + today's lessons; the live row carries the single
                 primary CTA on the page (Join, #8). ③ the This-week strip lives INSIDE this card. -->
            <section class="pr2-card home-focus" id="focusCard" aria-label="Today&rsquo;s lessons">
              <div class="pr2-card-h"><h2>Today&rsquo;s lessons</h2><span class="meta" id="todayMeta"></span></div>
              <!-- ③ this week — one solid chip (time+subject) per lesson; empty days stay blank (no placeholder) -->
              <div class="wkstrip" id="weekStrip" hidden aria-label="This week"></div>
              <div class="lrows" id="todayRows"></div>
              <div class="home-empty" id="homeEmpty" hidden></div>
              <div class="pr2-card-f"><a href="#lessons" data-goto="lessons">See the full week &rarr;</a></div>
            </section>

            <!-- ② only when ≥3 active courses: expand the meta line into 3 KPI cards (kept below the focus card) -->
            <div class="pr2-kpis kpis-row" id="homeKpis" hidden></div>

            <!-- feedback nudge for a recent finished lesson (its own element, #10) -->
            <div class="remind" id="fbNudge" hidden></div>

            <!-- ④ quiet link row (icon + text, no card frame) — replaces the three qcards -->
            <div class="quicklinks" id="quickLinks">
              <button class="qlink2" data-goto="resources"><svg class="pr2-icon"><use href="#i-folder"/></svg><span>Resources</span></button>
              <button class="qlink2" data-sec="wellbeing"><svg class="pr2-icon"><use href="#i-heart"/></svg><span>Wellbeing check-in</span></button>
              <button class="qlink2" data-sec="safeguarding"><svg class="pr2-icon"><use href="#i-shield"/></svg><span>Report a concern</span></button>
            </div>
          </div>

          <div class="rail">
            <section class="pr2-card" id="nfyWrap" hidden aria-label="Notifications">
              <div class="pr2-card-h"><h2>Notifications</h2><span class="meta" id="nfyMeta"></span></div>
              <div class="nfy plain" id="notifRows"></div>
            </section>

            <div class="pr2-card talk">
              <div class="tk">
                <div class="th"><svg class="pr2-icon"><use href="#i-shield"/></svg><h3>Need to talk?</h3></div>
                <p>However big or small it feels, you never have to sort it alone. Your tutors and the safeguarding team read every message.</p>
                <div class="row">
                  <button class="pr2-btn ghost sm" data-sec="wellbeing">Wellbeing check-in</button>
                  <button class="pr2-btn ghost sm" data-sec="safeguarding">Report a concern</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ─────────────── MY LESSONS (timetable on top · course cards below · FT-032) ─────────────── -->
      <section class="app-sec" id="sec-lessons" aria-label="My lessons">
        <div class="pr2-masthead ctr">
          <div class="eyebrow" id="lessonsEyebrow">My learning</div>
          <h1 class="pr2-greeting">My <em>lessons</em></h1>
          <div class="sub" id="lessonsSub"></div>
          <div class="pr2-ticks ctr" aria-hidden="true"></div>
        </div>

        <div class="colw">
          <div class="pr2-card">
            <div class="pr2-card-h"><h2>This week</h2><span class="meta" id="weekMeta"></span>
              <div class="wknav" id="wkNav" role="group" aria-label="Change week">
                <button type="button" class="wkbtn" data-wk="prev" aria-label="Previous week"><svg class="pr2-icon"><use href="#i-arrow"/></svg></button>
                <button type="button" class="wkbtn lbl" data-wk="this" id="wkThis" aria-describedby="wkWhy">This week</button>
                <button type="button" class="wkbtn nxt" data-wk="next" aria-label="Next week"><svg class="pr2-icon"><use href="#i-arrow"/></svg></button>
              </div>
              <span class="pr2-why" id="wkWhy" hidden>Already showing this week &mdash; pick a different week with the arrows</span>
            </div>
            <div class="sgrid" id="sgrid"></div>
            <div class="slist" id="slist"></div>
            <div class="week-empty" id="weekEmpty" hidden></div>
            <div class="pr2-legend" id="weekLegend">
              <span class="li"><span class="pr2-status" data-st="lesson-live" style="font-size:11.5px"><i></i>Live now</span> &mdash; join from here</span>
            </div>
          </div>

          <section class="blk" id="coursesWrap" aria-label="My courses">
            <div class="pr2-caps">My courses</div>
            <div class="courses" id="courses"></div>
          </section>
        </div>
      </section>

      <!-- ─────────────── RESOURCES (subject groups + anchors · FT-023) ─────────────── -->
      <section class="app-sec" id="sec-resources" aria-label="Resources">
        <div class="pr2-masthead ctr">
          <div class="eyebrow" id="resEyebrow">My learning</div>
          <h1 class="pr2-greeting"><em>Resources</em></h1>
          <div class="sub" id="resSub"></div>
          <div class="pr2-ticks ctr" aria-hidden="true"></div>
        </div>
        <div class="colw rgroups" id="resGroups"></div>
      </section>

      <!-- ─────────────── MY REPORTS (per-lesson reports · FT-027, MJ 2026-07-03) ─────────────── -->
      <section class="app-sec" id="sec-reports" aria-label="My reports">
        <div class="pr2-masthead ctr">
          <div class="eyebrow" id="repEyebrow">My learning</div>
          <h1 class="pr2-greeting">My <em>reports</em></h1>
          <div class="sub">A short report after every lesson, written by your tutor</div>
          <div class="pr2-ticks ctr" aria-hidden="true"></div>
        </div>

        <div class="colw">
          <div class="pr2-kpis rep3" id="repStats" hidden></div>
          <div class="pr2-card spot" id="repSpot" hidden></div>

          <div class="pr2-card">
            <div class="pr2-card-h"><h2>Lesson reports</h2><span class="meta" id="repMeta"></span>
              <button type="button" class="repfiltbtn" id="repFiltBtn" aria-expanded="false">Filter <svg class="pr2-icon"><use href="#i-arrow"/></svg></button></div>
            <div class="repfilter" id="repFilter" hidden>
              <div class="pr2-field"><label for="rfSubject">Subject</label><select class="pr2-input" id="rfSubject"></select></div>
              <div class="pr2-field"><label for="rfStatus">Status</label><select class="pr2-input" id="rfStatus"></select></div>
              <div class="pr2-field"><label for="rfFrom">From</label><input class="pr2-input" type="date" id="rfFrom"></div>
              <div class="pr2-field"><label for="rfTo">To</label><input class="pr2-input" type="date" id="rfTo"></div>
              <button type="button" class="pr2-btn ghost sm rfclear" id="rfClear" hidden>Clear filters</button>
            </div>
            <div class="rrows" id="repRows"></div>
            <div class="pgfoot" id="repPager" hidden></div>
          </div>
        </div>
      </section>

      <!-- ─────────────── WELLBEING (FT-024, ported from student-care) ─────────────── -->
      <section class="app-sec" id="sec-wellbeing" aria-label="Wellbeing">
        <div class="pr2-masthead ctr">
          <div class="eyebrow">Care &amp; support</div>
          <h1 class="pr2-greeting"><em>Wellbeing</em></h1>
          <div class="sub">A quiet corner that&rsquo;s just for you &mdash; there are no wrong answers here</div>
          <div class="pr2-ticks ctr" aria-hidden="true"></div>
        </div>

        <div class="colw narrow">
          <div class="pr2-card">
            <div class="pr2-card-h"><h2>Today&rsquo;s check-in</h2><span class="meta">takes ~1 min</span></div>

            <form class="formbody" id="wbForm" novalidate>
              <div class="pr2-field">
                <div class="pr2-caps">How are you feeling today?</div>
                <div class="moods" role="group" aria-label="Choose a mood" id="moodGroup">
                  <button type="button" class="mood" aria-pressed="false" data-mood="great"><svg><use href="#m-great"/></svg>Great</button>
                  <button type="button" class="mood" aria-pressed="false" data-mood="good"><svg><use href="#m-good"/></svg>Good</button>
                  <button type="button" class="mood" aria-pressed="false" data-mood="okay"><svg><use href="#m-okay"/></svg>Okay</button>
                  <button type="button" class="mood" aria-pressed="false" data-mood="not-great"><svg><use href="#m-low"/></svg>Not great</button>
                  <button type="button" class="mood" aria-pressed="false" data-mood="struggling"><svg><use href="#m-tough"/></svg>Struggling</button>
                </div>
                <div class="pr2-field-err" id="moodHint" hidden>Pick the face that feels closest &mdash; roughly is fine.</div>
              </div>
              <div class="pr2-field">
                <label for="wbNote" class="pr2-caps">Anything you&rsquo;d like to say? <span style="text-transform:none;letter-spacing:0;color:var(--pr2-ink-300)">(optional)</span></label>
                <textarea class="pr2-input area" id="wbNote" rows="3" maxlength="1000" placeholder="You can write a little or a lot &mdash; or leave this empty."></textarea>
              </div>
              <div class="note"><svg class="pr2-icon"><use href="#i-lock"/></svg>
                Your check-in goes privately to the Purple Ruler support team. It&rsquo;s okay to say things aren&rsquo;t okay.</div>
              ${ERR_BANNER}
              <div class="fr">
                <button type="submit" class="pr2-btn primary"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-send"/></svg><span class="lbl">Send my check-in</span></button>
              </div>
            </form>

            <div class="confirm" id="wbConfirm" role="status">
              <div class="pr2-outcome sm" data-st="success"><svg class="pr2-icon"><use href="#i-check"/></svg></div>
              <h3 id="wbThanks">Thanks &mdash; we&rsquo;ve got your check-in</h3>
              <p>Someone from the support team reads every check-in. If yours suggests you could use a hand, they&rsquo;ll reach out gently &mdash; no fuss.</p>
              <div class="secure"><svg class="pr2-icon"><use href="#i-lock"/></svg>Delivered securely to the Purple Ruler support team.</div>
              <div class="secure rcpt"><svg class="pr2-icon"><use href="#i-check"/></svg>Receipt&nbsp;<span class="pr2-mono" id="wbRcpt"></span></div>
              <button class="pr2-btn quiet" data-reset="wb">Check in again</button>
            </div>
          </div>

          <section class="blk">
            <div class="pr2-caps">What happens next</div>
            <div class="pr2-card"><div class="steps">
              <div class="step"><span class="sn pr2-mono">1</span><p>A wellbeing lead reads your check-in &mdash; usually the same day.</p></div>
              <div class="step"><span class="sn pr2-mono">2</span><p>If it looks like you could use a hand, they&rsquo;ll reach out gently &mdash; no fuss.</p></div>
              <div class="step"><span class="sn pr2-mono">3</span><p>You can arrange a quiet chat or call, fitted around your lessons.</p></div>
            </div></div>
          </section>
        </div>
      </section>

      <!-- ─────────────── SAFEGUARDING (FT-025, ported from student-care) ─────────────── -->
      <section class="app-sec" id="sec-safeguarding" aria-label="Safeguarding">
        <div class="pr2-masthead ctr">
          <div class="eyebrow">Care &amp; support</div>
          <h1 class="pr2-greeting"><em>Safeguarding</em></h1>
          <div class="sub">If something doesn&rsquo;t feel right &mdash; at school, at home, or online &mdash; tell us here</div>
          <div class="pr2-ticks ctr" aria-hidden="true"></div>
        </div>

        <div class="colw narrow">
          <div class="pr2-kpis sup3 assure">
            <div class="pr2-kpi sup"><svg class="pr2-icon"><use href="#i-lock"/></svg><span class="t">Private</span><span class="s">Never shown to other students &mdash; only the safeguarding team.</span></div>
            <div class="pr2-kpi sup"><svg class="pr2-icon"><use href="#i-shield"/></svg><span class="t">Read today</span><span class="s">A trained safeguarding adult reads every report, usually the same day.</span></div>
            <div class="pr2-kpi sup"><svg class="pr2-icon"><use href="#i-heart"/></svg><span class="t">On your side</span><span class="s">Share as much or as little as you want &mdash; a little still helps.</span></div>
          </div>

          <div class="sgwrap">
          <div class="pr2-card">
            <div class="pr2-card-h"><h2>Tell us what&rsquo;s happening</h2></div>

            <form class="formbody" id="sgForm" novalidate>
              <div class="pr2-field">
                <label for="sgType" class="pr2-caps">What is this about?</label>
                <select class="pr2-input" id="sgType">
                  <option value="unsure">I&rsquo;m not sure &mdash; something just feels wrong</option>
                  <option value="about-me">I&rsquo;m worried about myself</option>
                  <option value="another-student">I&rsquo;m worried about another student</option>
                  <option value="home">Something happening at home</option>
                  <option value="online">Something online</option>
                  <option value="bullying">Bullying</option>
                </select>
              </div>
              <div class="pr2-field">
                <label for="sgDetail" class="pr2-caps">What would you like us to know?</label>
                <textarea class="pr2-input area" id="sgDetail" rows="4" maxlength="4000" placeholder="Take your time. Write as much or as little as you want."></textarea>
                <div class="pr2-field-err" id="sgHint" hidden>Whatever you can share is enough &mdash; even one line helps.</div>
              </div>
              <div class="pr2-field">
                <div class="pr2-switchrow">
                  <span class="pr2-switch" role="switch" aria-checked="true" tabindex="0" id="sgContact"></span>
                  <span class="sl">It&rsquo;s okay for a safeguarding adult to contact me about this</span>
                </div>
              </div>
              <div class="note"><svg class="pr2-icon"><use href="#i-lock"/></svg>
                Only the safeguarding team will see this &mdash; never other students, never your class.</div>
              ${ERR_BANNER}
              <div class="fr">
                <button type="submit" class="pr2-btn primary"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-send"/></svg><span class="lbl">Send my report</span></button>
              </div>
            </form>

            <div class="confirm" id="sgConfirm" role="status">
              <div class="pr2-outcome sm" data-st="success"><svg class="pr2-icon"><use href="#i-check"/></svg></div>
              <h3 id="sgThanks">Thank you for telling us</h3>
              <p>A trusted safeguarding adult will read this today and decide the kindest next step with you. You&rsquo;ve done the right thing.</p>
              <div class="secure"><svg class="pr2-icon"><use href="#i-lock"/></svg>Sent securely to the Purple Ruler safeguarding team &mdash; never shown to other students.</div>
              <div class="secure rcpt"><svg class="pr2-icon"><use href="#i-check"/></svg>Receipt&nbsp;<span class="pr2-mono" id="sgRcpt"></span></div>
              <button class="pr2-btn quiet" data-reset="sg">Report something else</button>
            </div>
          </div>

          </div>

          <div class="emg-bar"><svg class="pr2-icon"><use href="#i-phone"/></svg>
            <div><b>Need someone right now?</b> Call Childline on <span class="pr2-mono">0800 1111</span> &mdash; free, any time &mdash; or tell your tutor in lesson chat. In immediate danger, call <span class="pr2-mono">999</span> first.</div></div>
        </div>
      </section>

      <!-- ─────────────── SUPPORT & TICKETS (FT-013, ported from student-care) ─────────────── -->
      <section class="app-sec" id="sec-support" aria-label="Support and tickets">
        <div class="pr2-masthead ctr">
          <div class="eyebrow">Care &amp; support</div>
          <h1 class="pr2-greeting">Support <em>&amp; tickets</em></h1>
          <div class="sub">Stuck with a lesson link, login or timetable? We&rsquo;ll sort it</div>
          <div class="pr2-ticks ctr" aria-hidden="true"></div>
        </div>

        <div class="colw narrow">
            <div class="pr2-card">
              <div class="pr2-card-h"><h2>New request</h2><span class="meta">we reply within a school day</span></div>

              <form class="formbody" id="tkForm" novalidate>
                <div class="tkgrid">
                  <div class="pr2-field">
                    <label for="tkCat" class="pr2-caps">Topic</label>
                    <p id="tkJoinHelp" class="tkjh" hidden>Before you raise a ticket, try the joining guide <button type="button" class="jh-open" data-jh-open>Having trouble joining?</button></p>
                    <select class="pr2-input" id="tkCat">
                      <option value="lesson-access">Lesson access &mdash; links &amp; joining</option>
                      <option value="scheduling">Scheduling &mdash; times &amp; changes</option>
                      <option value="technical">Technical &mdash; camera, sound, device</option>
                      <option value="account">My account &amp; login</option>
                      <!-- STU-SUBJ1:第 5 位。与 leave 同属「请求类」(而非故障类),所以挨着放。
                           ⚠️ 本注释在模板字符串里,禁止出现反引号 —— 写一个就会截断整个模板,
                              CE 直接不渲染(我 2026-08-01 刚踩过一次)。
                           ⚠️ 后端 Tickets 的 category 是【冻结的 4 项枚举】,这个值到不了那里:
                           宿主 adapter 会把未知值兜底成 Other(所以纯前端可做,不必动后端)。
                           后果:支持团队在后台【分不出】这是加科目请求(它和 technical/other 同桶)。
                           MJ 07-31 拍板「A 先上」= 接受这个信息损失,换今天可用;
                           要按 category 筛/自动路由,得另开一单给 SD-V2-Velo 加枚举(两仓同步发布)。 -->
                      <option value="add-subject">Add a subject &mdash; request another subject</option>
                      <option value="leave">Leave / time off &mdash; request time away</option>
                      <option value="other">Something else</option>
                    </select>
                  </div>
                  <div class="pr2-field">
                    <label for="tkSubject" class="pr2-caps">Subject</label>
                    <input class="pr2-input" id="tkSubject" type="text" maxlength="60" placeholder="e.g. Maths lesson link won&rsquo;t open">
                  </div>
                </div>
                <div class="pr2-field">
                  <label for="tkRef" class="pr2-caps">Reference ticket # <span class="opt">(optional)</span></label>
                  <input class="pr2-input" id="tkRef" type="text" maxlength="20" placeholder="e.g. PR-4821 &mdash; link a previous ticket">
                </div>
                <div class="pr2-field">
                  <label for="tkDetail" class="pr2-caps">What&rsquo;s happening?</label>
                  <textarea class="pr2-input area" id="tkDetail" rows="3" maxlength="2000" placeholder="e.g. My Tuesday Maths link says the room doesn&rsquo;t exist&hellip;"></textarea>
                  <div class="pr2-field-err" id="tkHint" hidden>Tell us a little about what&rsquo;s going on, so we can help.</div>
                </div>
                <div class="note"><svg class="pr2-icon"><use href="#i-lock"/></svg>
                  Delivered securely to the Purple Ruler support team.</div>
                <div class="note leave-note" id="tkLeaveNote" hidden><svg class="pr2-icon"><use href="#i-info"/></svg>
                  Leave requests must be submitted from a parent account.</div>
                ${ERR_BANNER}
                <div class="fr" id="tkSubmitRow">
                  <button type="submit" class="pr2-btn primary"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-send"/></svg><span class="lbl">Send request</span></button>
                </div>
              </form>

              <div class="confirm" id="tkConfirm" role="status">
                <div class="pr2-outcome sm" data-st="success"><svg class="pr2-icon"><use href="#i-check"/></svg></div>
                <h3>Ticket <span class="pr2-mono" id="tkRcpt"></span> created</h3>
                <p>We&rsquo;ve got it. The support team usually replies within one school day &mdash; you&rsquo;ll see updates in the list here.</p>
                <div class="secure"><svg class="pr2-icon"><use href="#i-lock"/></svg>Delivered securely to the Purple Ruler support team.</div>
                <button class="pr2-btn quiet" data-reset="tk">Raise another ticket</button>
              </div>
            </div>

            <div class="pr2-card">
              <div class="pr2-card-h"><h2>Your tickets</h2><span class="meta" id="tkMeta"></span></div>
              <div class="rrows" id="ticketList"></div>
            </div>

            <div class="pr2-card talk fbcard">
              <div class="tk">
                <div class="th"><svg class="pr2-icon"><use href="#i-msg"/></svg><h3>How are lessons going?</h3></div>
                <p>Your voice shapes your lessons &mdash; tutors read every piece of feedback before planning the next one.</p>
                <button class="pr2-btn ghost sm" id="fbBtn">Give feedback</button>
              </div>
            </div>
        </div>
      </section>
      </div><!-- /secWrap -->
    </main>
  </div>
</div>

<!-- account menu · native <dialog>.showModal() · ADR-013 (nav exits: home / account / logout) -->
<dialog class="pr2-dialog acct" id="acctDlg" aria-label="Account">
  <div class="acct-menu">
    <div class="acct-head"><span class="pr2-avatar" id="acctAv">–</span>
      <div class="u-meta"><div class="nm" id="acctNm">Student</div><div class="ro" id="acctRo">&nbsp;</div></div>
      <button type="button" class="acct-x" id="acctClose" aria-label="Close menu"><svg class="pr2-icon"><use href="#i-x"/></svg></button></div>
    <a class="acct-item" id="acctHome" href="/"><svg class="pr2-icon"><use href="#i-home"/></svg>Purple Ruler website</a>
    <a class="acct-item" id="acctAccount" hidden><svg class="pr2-icon"><use href="#i-user"/></svg>My account</a>
    <button type="button" class="acct-item pr2-btn danger" id="logoutBtn"><svg class="pr2-icon"><use href="#i-logout"/></svg>Log out</button>
    <!-- STU-SILENT:登出失败的留痕【长在弹窗里】,因为失败时弹窗不再关掉(见 #logoutBtn 处的疤注释)。 -->
    <div class="sc-err pr2-msg" data-st="err" id="acctErr" role="alert" hidden>
      <svg class="pr2-icon"><use href="#i-info"/></svg><div class="msg"></div></div>
  </div>
</dialog>

<!-- report viewer · native <dialog>.showModal() · ADR-013 -->
<dialog class="pr2-dialog" id="repDlg">
  <form method="dialog" class="pr2-sheet">
    <div class="pr2-sheet-h">
      <div><h3 id="repTitle">Lesson report</h3>
      <div class="ctx" id="repCtx"></div></div>
      <button type="submit" value="cancel" class="x" aria-label="Close"><svg class="pr2-icon"><use href="#i-x"/></svg></button>
    </div>
    <div class="pr2-sheet-b rep-scroll" style="grid-template-columns:1fr;gap:16px" id="repBody"></div>
    <div class="pr2-sheet-f">
      <div class="est"><div class="e1" id="repFootA"></div><div class="e2">Lesson report</div></div>
      <button type="submit" value="cancel" class="pr2-btn quiet">Close</button>
    </div>
  </form>
</dialog>

<!-- ═════ lesson feedback · native <dialog>.showModal() · ADR-013 (ported from student-care) ═════ -->
<dialog class="pr2-dialog" id="fbDlg">
  <div class="pr2-sheet">
    <div class="pr2-sheet-h">
      <div><h3>How was your lesson?</h3>
      <div class="ctx" id="fbCtx">Tell us about a recent lesson</div></div>
      <button type="button" class="x" id="fbX" aria-label="Close"><svg class="pr2-icon"><use href="#i-x"/></svg></button>
    </div>

    <div class="fbwrap" id="fbBody">
      <div class="pr2-sheet-b" style="grid-template-columns:1fr;gap:16px">
        <!-- which lesson is this feedback for — shown only when more than one lesson is reviewable -->
        <div class="pr2-field" id="fbPickWrap" hidden>
          <div class="lab">Which lesson is this about?</div>
          <select class="pr2-input" id="fbLessonPick" aria-label="Choose the lesson to review"></select>
        </div>
        <div class="pr2-field">
          <div class="lab">Did you enjoy the lesson?</div>
          <div class="pr2-chips" data-fbq="enjoyed">
            <button type="button" class="pr2-chip" data-v="yes" aria-pressed="true"><svg class="pr2-icon"><use href="#i-check"/></svg>Yes</button>
            <button type="button" class="pr2-chip" data-v="no" aria-pressed="false">No</button>
          </div>
        </div>
        <div class="pr2-field">
          <div class="lab">Any technical difficulties?</div>
          <div class="pr2-chips" data-fbq="tech">
            <button type="button" class="pr2-chip" data-v="yes" aria-pressed="false">Yes</button>
            <button type="button" class="pr2-chip" data-v="no" aria-pressed="true"><svg class="pr2-icon"><use href="#i-check"/></svg>No</button>
          </div>
        </div>
        <div class="pr2-field">
          <div class="lab">Were your learning needs met?</div>
          <div class="pr2-chips" data-fbq="needs">
            <button type="button" class="pr2-chip" data-v="yes" aria-pressed="true"><svg class="pr2-icon"><use href="#i-check"/></svg>Yes</button>
            <button type="button" class="pr2-chip" data-v="no" aria-pressed="false">No</button>
          </div>
        </div>
        <div class="pr2-field">
          <label for="fbNote">Anything to add? <span style="text-transform:none;letter-spacing:0;color:var(--pr2-ink-300)">(optional)</span></label>
          <textarea class="pr2-input area" id="fbNote" rows="2" maxlength="500" placeholder="One line is plenty&hellip;"></textarea>
        </div>
        <div class="sc-err pr2-msg" data-st="err" id="fbErr" role="alert" hidden>
          <svg class="pr2-icon"><use href="#i-info"/></svg>
          <div class="msg"></div>
        </div>
      </div>
      <div class="pr2-sheet-f">
        <span class="fb-privacy">Your answers may be shared with your parent or carer.</span>
        <span class="pr2-sp"></span>
        <button type="button" class="pr2-btn quiet" id="fbCancel">Cancel</button>
        <button type="button" class="pr2-btn primary" id="fbSend"><span class="lbl">Send feedback</span></button>
      </div>
    </div>

    <div class="fbdone" id="fbDone" hidden>
      <div class="confirm on" role="status">
        <div class="pr2-outcome sm" data-st="success"><svg class="pr2-icon"><use href="#i-check"/></svg></div>
        <h3>Thanks &mdash; your feedback helps plan your next lesson</h3>
        <p>Your tutor reads every piece of feedback before planning the next one.</p>
        <div class="secure"><svg class="pr2-icon"><use href="#i-lock"/></svg>Delivered securely to your tutor team.</div>
        <div class="secure rcpt"><svg class="pr2-icon"><use href="#i-check"/></svg>Receipt&nbsp;<span class="pr2-mono" id="fbRcpt"></span></div>
      </div>
      <div class="pr2-sheet-f">
        <span class="pr2-sp"></span>
        <button type="button" class="pr2-btn primary" id="fbDoneBtn">Done</button>
      </div>
    </div>
  </div>
</dialog>

<!-- ═════ enrolment-check ticket · native <dialog>.showModal() · ADR-013 (unbound "Ask us to check") ═════ -->
<dialog class="pr2-dialog" id="tkDlg" aria-label="Ask us to check your enrolment">
  <div class="pr2-sheet">
    <div class="pr2-sheet-h">
      <div><h3>Ask us to check your enrolment</h3>
      <div class="ctx">We&rsquo;ll ask the Purple Ruler team to look into why your space isn&rsquo;t linked yet.</div></div>
      <button type="button" class="x" id="tkDlgX" aria-label="Close"><svg class="pr2-icon"><use href="#i-x"/></svg></button>
    </div>

    <div id="tkDlgBody">
      <div class="pr2-sheet-b" style="grid-template-columns:1fr;gap:16px">
        <div class="pr2-field">
          <label for="tkDlgNote">Anything you&rsquo;d like to add? <span style="text-transform:none;letter-spacing:0;color:var(--pr2-ink-300)">(optional)</span></label>
          <textarea class="pr2-input area" id="tkDlgNote" rows="3" maxlength="2000" placeholder="e.g. I started last week but can&rsquo;t see any lessons&hellip;"></textarea>
        </div>
        <div class="note"><svg class="pr2-icon"><use href="#i-lock"/></svg>Delivered securely to the Purple Ruler support team.</div>
        <div class="sc-err pr2-msg" data-st="err" id="tkDlgErr" role="alert" hidden>
          <svg class="pr2-icon"><use href="#i-info"/></svg>
          <div class="msg"></div>
        </div>
      </div>
      <div class="pr2-sheet-f">
        <span class="pr2-sp"></span>
        <button type="button" class="pr2-btn quiet" id="tkDlgCancel">Cancel</button>
        <button type="button" class="pr2-btn primary" id="tkDlgSend"><span class="lbl">Send</span></button>
      </div>
    </div>

    <div id="tkDlgDone" hidden>
      <div class="confirm on" role="status">
        <div class="pr2-outcome sm" data-st="success"><svg class="pr2-icon"><use href="#i-check"/></svg></div>
        <h3>Thanks &mdash; we&rsquo;re on it</h3>
        <p>Our team will check why your account isn&rsquo;t linked and sort it out. You don&rsquo;t need to do anything else.</p>
        <div class="secure rcpt"><svg class="pr2-icon"><use href="#i-check"/></svg>Receipt&nbsp;<span class="pr2-mono" id="tkDlgRcpt"></span></div>
      </div>
      <div class="pr2-sheet-f">
        <span class="pr2-sp"></span>
        <button type="button" class="pr2-btn primary" id="tkDlgDoneBtn">Done</button>
      </div>
    </div>
  </div>
</dialog>

<!-- ═════ REC-1 recording player · native <dialog>.showModal() · ADR-013 ═════
     SPEC-lesson-recordings 2026-08-03 修订:回放在【页内】播,不再把浏览器带到回放 URL 上。
     为什么:那条 URL 谁拿到都能看 —— 而且 2026-08-03 SD-V2-Velo 实测定谳它【无签名、无时效】,
     所以不是「时效内可转发」而是【永久可转发】,比 spec 当初写的残余风险更高(录屏更是防不住,
     走使用条款)。官方原文:default not authenticated, anyone with the URL can view it。

     ⚠️⚠️ 2026-08-03 MJ 拍板收紧,曾经在这里的「Open in a new tab」出口【已删除】——
     连同副标题和「Not playing?」一起。别照着旧版本把它加回来:那个按钮一被点,
     一条【永久有效、谁拿到都能看】的链就进了学生的地址栏,从此可复制、可转发、可进历史记录。
     技术上唯一能收紧的就是【别把它交到手上】:URL 现在只活在下面 iframe 的 src 里 ——
     不上地址栏、不进历史、关窗即拆,连 this._recUrl 都不再保留(留着等于换个地方存同一条链)。

     🔴 已知残余风险(编排者 08-03 记入决策台,认这个代价):
     跨源 iframe 被对方 X-Frame-Options / CSP frame-ancestors 拒时,浏览器【仍会 fire load】、
     而我们读不到它的内容 ⇒ 我们【检测不到】嵌入失败。今天可嵌是实测的现状(room.sh 无 XFO、
     无 CSP frame-ancestors),不是契约:Lessonspace 哪天加上,学生看到的就是一个【静默的黑框】,
     零信号、零出路。真出现时请直接查这条,别当成新 bug 从头查。
     ⚠️ 并且【不要】为此加自动回退/自愈:被拒和加载慢在 JS 里长得一模一样,任何自动切换都是在猜,
     猜错就是在能播的时候把人踢走;而自愈还会把降级态一起吃掉,失败提示一帧都不上屏。 -->
<dialog class="pr2-dialog rec" id="recDlg" aria-label="Lesson recording">
  <div class="pr2-sheet">
    <div class="pr2-sheet-h">
      <div><h3>Lesson recording</h3></div>
      <button type="button" class="x" id="recDlgX" aria-label="Close recording"><svg class="pr2-icon"><use href="#i-x"/></svg></button>
    </div>
    <div class="pr2-sheet-b" style="grid-template-columns:1fr">
      <!-- 播放器容器。空的是【故意】的:播放器由 _recMount() 在拿到授权 URL 后才建、关窗即拆,
           所以 URL 从不出现在这份静态模板里。载体已定案 = iframe(2026-08-03 实测 room.sh 可嵌)。 -->
      <div class="rec-stage" id="recStage"></div>
    </div>
    <div class="pr2-sheet-f">
      <span class="pr2-sp"></span>
      <button type="button" class="pr2-btn quiet" id="recDlgClose">Close</button>
    </div>
  </div>
</dialog>
</div><!-- /sh-root -->
`;

  /* ─────────────────────────────────────────────────────────────
     CH.4 — helpers (dates are school-local wall-clock text)
     ───────────────────────────────────────────────────────────── */
  // PR-ESC-BEGIN · 真源 tests/arch/pr-esc.canonical.txt(ARCH-017 族①)· 改模板后跑 node scripts/sync-canonical.js
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  // PR-ESC-END
  const pad2 = (n) => String(n).padStart(2, '0');
  const dKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const tKey = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const DAY_MS = 86400000;
  const WDS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const WDF = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MMM = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MMMM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function parseLocal(dateStr, timeStr) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!m) return null;
    const t = /^(\d{1,2}):(\d{2})/.exec(String(timeStr || '00:00')) || [0, 0, 0];
    return new Date(+m[1], +m[2] - 1, +m[3], +t[1], +t[2]);
  }
  // ±n calendar days on a 'YYYY-MM-DD' string, returning the same format (drift-safe
   // week paging: same format the backend accepts as weekStart and returns as weekStart).
  const addDays = (ymd, n) => { const d = parseLocal(ymd, '00:00'); if (!d) return ymd; d.setDate(d.getDate() + n); return dKey(d); };
  function lessonStart(l) { return parseLocal(l.dateStr, l.timeStr); }
  function lessonEnd(l) {
    const s = lessonStart(l);
    if (!s) return null;
    const e = l.endTimeStr ? parseLocal(l.dateStr, l.endTimeStr) : null;
    return (e && e > s) ? e : new Date(s.getTime() + 30 * 60000);   // default 30-min slot
  }
  /* live/Join window = 30 min before start → end. Instant source, in order (方案②, QE
     时区语义地图 v2 2026-07-21):
       1. l.startMs/endMs — TRUE epoch instants (C4 datetime → AnyCross → CMS number →
          backend passthrough). Viewer-timezone-independent: an SA staff member or a
          parent abroad sees the same live window as the student in class.
       2. fallback (rows not yet backfilled / older backend): client local clock vs the
          school-local wall-clock text via parseLocal — correct only when the viewer sits
          in the school's timezone. Still NEVER startUtc: backend hardcodes Europe/London,
          6h wrong for non-UK schools (MDOE/CDT) until the Velo side of 方案② lands.
     Wall text (dateStr/timeStr) stays the DISPLAY truth in both paths. */
  function startInstant(l) {
    if (Number.isFinite(l.startMs)) return l.startMs;
    const s = lessonStart(l);
    return s ? s.getTime() : NaN;
  }
  function endInstant(l) {
    if (Number.isFinite(l.endMs)) return l.endMs;
    if (Number.isFinite(l.startMs)) return l.startMs + 30 * 60000;  // mirror the 30-min default slot
    const e = lessonEnd(l);
    return e ? e.getTime() : NaN;
  }
  /* JOIN-SERVER-CLOCK(CT-JOIN-SERVER-CLOCK v1.0 §三):每份带合形 serverNowMs 的载荷都取样,
     只认最大的那一份、相等保留先到;一份都没有则偏差 0,按设备时钟判且不出提示(C5)。
     🔴 CE 刻意不重判下限(C6):值域只在 Velo 的生成点判,三处下限会各自漂。 */
  const CLOCK_SKEW_NOTICE_MS = 120000;
  const CLOCK_SKEW_COPY = 'Your device clock looks wrong, so lesson times may be off. Please check your device time.';
  let clockSample = null;
  function takeClockSample(payload) {
    const v = payload !== null && typeof payload === 'object' ? payload.serverNowMs : undefined;
    if (!Number.isSafeInteger(v)) return;
    if (clockSample !== null && v <= clockSample.serverNowMs) return;
    clockSample = { serverNowMs: v, offsetMs: v - Date.now() };
  }
  function correctedNowMs() { return Date.now() + (clockSample === null ? 0 : clockSample.offsetMs); }
  function clockSkewOffset() { return clockSample === null ? 0 : clockSample.offsetMs; }
  function lessonState(l, now) {
    if (l.status === 'cancelled') return 'cancelled';
    const s = startInstant(l), e = endInstant(l);
    if (!Number.isFinite(s) || !Number.isFinite(e)) return 'next';
    if (l.status === 'completed' || now.getTime() > e) return 'done';
    if (now.getTime() >= s - 30 * 60000) return 'live';
    return 'next';
  }
  function sortKey(l) {
    if (Number.isFinite(l.startMs)) return l.startMs;   // true instant (方案②)
    const u = Date.parse(l.startUtc || '');
    if (!isNaN(u)) return u;
    const s = lessonStart(l);
    return s ? s.getTime() : 0;
  }
  /* REC-01 (SPEC §3): a DONE lesson's "Recording" entry HTML, or '' when it must not show. Gated on the
     per-lesson mapping the snapshot carries — hasRecording (boolean) + sessionUuid (string) — AND the
     lesson within Lessonspace's 90-day retention. 🔴 2026-08-21 回填:后端【早已 ship】这两个键(生产码
     lessonRecordings.web.js / mapSessions.js / studentPortal.web.js 均已带);原注释「ABSENT until the
     backend ships (the normal state now)」停在 08-03 已过期。fail-safe 不变且仍承重:键缺失 → '' → no
     entry, zero errors —— 但那现在是【异常态】而非常态。sessionUuid is opaque (defensive read). */
  const FB_REFETCH_MIN_MS = 60000;   // NO.7901 R2:回前台重取最小间隔
  const REC_WINDOW_MS = 90 * 86400000;
  /* 保留期天数 —— 【上屏文案一律从这里派生,禁止再写字面量】(编排者 2026-07-29 裁决)。
     为什么:天数原先被写死在多处上屏文案里,而真值是上面那个常量 —— 谁改了常量,页面就会对学生
     撒谎,而且【没有任何东西会红】。BUILD 标记至少还看得出它旧了,这条连线索都没有。
     守卫:tests/arch/rec-window-single-source.test.js(源码级)+ 两侧 spec 的运行时断言。
     取整规则:**Math.round**。窗口本该是整天数;万一被配成 89.5 天,四舍五入到 90 比截断成 89
     更贴近我们对学生的承诺 —— 宁可不少报保留时长。规则写在这里,下一个人不用猜。
     单数形式:窗口若小到 1 天,文案必须是「1 day」而不是「1 days」。 */
  const REC_WINDOW_DAYS = Math.round(REC_WINDOW_MS / 86400000);
  const REC_WINDOW_LABEL = `${REC_WINDOW_DAYS} day${REC_WINDOW_DAYS === 1 ? '' : 's'}`;
  /* 🔴 2026-11-05 LS-RECORDING-CATCHUP 单 SC(r0 = docs/SPEC-ls-recording-catchup-sc.md,合于 09901921;
     跨端契约 = cma SPEC-LS-RECORDING-CATCHUP-2026-11-05 §4.3.1,已冻结)。三个常量各有不能挪的理由:
     · REC_GROUPS 写成一处 Set 而不是两次 === 比较 —— 值域闭合是契约那一格,下一个人加值只许改这一行(r0 D1 唯一执行点);
     · 标题【逐字】且刻意不取后端串:取后端串等于把这行文案的真源交给另一个仓,契约写的是 CE 侧定值(r0 D3);
     · 失败句抽成常量是因为它要被【两处】共用 —— 取数失败,以及「拿到数组但每行 group 都不合形」。
       同一句写两遍早晚漂一处,而这两处必须逐字同形才断得开「用不了」与「没有录像」(r0 blocking② 的修法)。 */
  const REC_GROUPS = new Set(['catd', 'catchup']);
  const REC_CATCHUP_TITLE = 'Catch-up lesson recordings';
  const REC_FAIL_HTML = 'We couldn&rsquo;t load your recordings just now &mdash; this is a loading problem, not an empty list. <button class="pr2-btn ghost sm" data-recretry="1">Try again</button>';
  // REC-01 gate → the recording sessionUuid if this lesson has a watchable recording, else '' (fail-safe:
  // keys absent until backend ships; anything older than the retention window is hidden). Caller invokes only for done lessons.
  function recordingSid(l, now) {
    if (!l || l.hasRecording !== true) return '';
    const sid = typeof l.sessionUuid === 'string' ? l.sessionUuid.trim() : '';
    if (!sid) return '';
    const ms = startInstant(l);
    if (!Number.isFinite(ms) || (now.getTime() - ms) > REC_WINDOW_MS) return '';   // outside the retention window → hidden
    return sid;
  }
  // style: 'icon' (compact, week grid/list) | anything else → a prominent PRIMARY purple button. MJ wants
  // the recording entry unmissable everywhere (REC-03), and the purple also doubles as a "new code loaded"
  // visual marker — so the text button is ALWAYS primary, never ghost.
  function recordingButton(l, now, style) {
    const sid = recordingSid(l, now);
    if (!sid) return '';
    if (style === 'icon') return `<button class="pr2-recico" data-rec="${esc(sid)}" title="Watch the lesson recording" aria-label="Watch recording"><svg class="pr2-icon"><use href="#i-video"/></svg></button>`;
    const cls = 'primary';
    return `<button class="pr2-btn ${cls} sm" data-rec="${esc(sid)}" title="Watch the lesson recording"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-video"/></svg>Recording</button>`;
  }
  function dayShort(dateStr) {          // '2026-07-03' → 'Fri 3 Jul'
    const d = parseLocal(dateStr, '00:00');
    return d ? `${WDS[d.getDay()]} ${d.getDate()} ${MMM[d.getMonth()]}` : String(dateStr || '');
  }
  function dMon(dateStr) {              // → '3 Jul'
    const d = parseLocal(dateStr, '00:00');
    return d ? `${d.getDate()} ${MMM[d.getMonth()]}` : String(dateStr || '');
  }
  function monthLabel(dateStr) {        // → 'July 2026'
    const d = parseLocal(dateStr, '00:00');
    return d ? `${MMMM[d.getMonth()]} ${d.getFullYear()}` : 'Earlier';
  }
  function rel(iso, now) {
    const t = Date.parse(iso || '');
    if (isNaN(t)) return '';
    const s = Math.max(0, (now.getTime() - t) / 1000);
    if (s < 90) return 'now';
    if (s < 3600) return `${Math.round(s / 60)}m`;
    if (s < 86400) return `${Math.round(s / 3600)}h`;
    return `${Math.round(s / 86400)}d`;
  }
  function mondayOf(d) {
    const m = new Date(d); m.setHours(0, 0, 0, 0);
    m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
    return m;
  }
  function catLetter(productLabel) {
    const p = String(productLabel || '').toLowerCase();
    if (p.includes('academy')) return 'a';
    if (p.includes('blueprint')) return 'b';
    if (p.includes('distinction')) return 'd';
    if (p.includes('evolve')) return 'e';
    return 'c';                          // Compass + default tint
  }
  // §2 attendance bands (≥90 / 80–89 / <80) → §12 data-st on .pr2-att; colour in pr-design-v2.css
  function attBand(pct) { return pct >= 90 ? 'att-high' : pct >= 80 ? 'att-watch' : 'att-risk'; }
  /* quiz score: backend passes the raw 0–1 unit value THROUGH verbatim (gate ruling MSG-0069), and the
     CMS field is often a STRING ('', '0.75') as well as a number — so accept both. A string is trimmed
     then Number()-parsed; the parsed value must be a finite number in [0,1]. VALID → "0" / "0.75" / 0 /
     0.75 → "0%" / "75%". "—" for everything else: null/undefined, '' / whitespace, non-numeric strings
     (NaN), ±Infinity, <0, >1, and non-number/string types. Never throws, never renders a broken value. */
  function pctFromUnit(v) {
    let n;
    if (typeof v === 'number') n = v;
    else if (typeof v === 'string' && v.trim() !== '') n = Number(v.trim());
    else return '—';
    return (typeof n === 'number' && isFinite(n) && n >= 0 && n <= 1) ? `${Math.round(n * 100)}%` : '—';
  }

  /* normalize a raw snapshot into safe shapes (missing keys → empty states) */
  /* 形状闸:只认【真数字】,其余(字符串 / 对象 / null / NaN / Infinity)一律 null。
     ⚠️ 判据不能写 `!= null` —— **NaN != null 是 true**,判据会被直接穿透(2026-07-29 实测:
     Math.round(undefined/{}*100) = NaN,NaN != null → true,于是坏值一路进模板,
     `${{x:1}}` 在模板里就是 "[object Object]" 摆在学生面前)。同一形状这是第二次出现(第一次是
     #176 的 tickets 字符串),所以收成一个闸,别再各处手写判据。
     通则:**凡是要进模板的值都必须先过形状闸,不只是拿来算数的那个。** */
  /* 字符串形状闸。配 numOrNull 用:数字进模板前过 numOrNull,字符串进模板前过这里。
     ⚠️ 与 esc() 分工别搞混:esc 是【进 innerHTML 时防 HTML 注入】;这个闸是【防非字符串】。
     对 textContent / setAttribute 用 esc 是错的 —— 那两处不解析 HTML,esc 只会把 & 显示成 &amp;。
     对象是 truthy,所以 `x ? use(x) : fallback` 挡不住它:{} 会一路进模板变 "[object Object]"。 */
  const strOrEmpty = (v) => (typeof v === 'string' ? v : '');

  /* 进 innerHTML 的字符串:先过形状闸,再转义。
     ⚠️ 这个 helper 存在的原因是一个真盲区:**esc() 不是形状闸**。esc({}) 仍然是 "[object Object]" ——
     它只转义 HTML 字符,不管类型。所以 `${esc(p.firstName)}` 看起来"过手了",实际照样把对象上屏,
     而 tests/arch/template-shape-gate 的判据(纯属性链)也因为看到括号就放过了它。
     同族的第三种形状:`[a, b].filter(Boolean).join(' ')` —— filter(Boolean) 挡 falsy,
     **挡不住"非字符串的 truthy"**,对象照样进 join。三种形状同一个病:判据只覆盖了一部分坏值。 */
  const estr = (v) => esc(strOrEmpty(v));

  const numOrNull = (v) => (typeof v === 'number' && Number.isFinite(v)) ? v : null;

  function normalize(raw) {
    const d = (raw && typeof raw === 'object') ? raw : {};
    const sch = (d.schedule && typeof d.schedule === 'object') ? d.schedule : {};
    const rep = (d.reports && typeof d.reports === 'object' && !Array.isArray(d.reports)) ? d.reports : {};
    return {
      /* attendance 挂在 profile 下,原先随 profile 整体【透传】—— reports.totalCount 精确到
         typeof === 'number',而它一个字段都没过闸(2026-07-29 自核发现)。补齐到同一标准。 */
      profile: (() => {
        const pr = (d.profile && typeof d.profile === 'object') ? d.profile : null;
        if (!pr) return null;
        const a = (pr.attendance && typeof pr.attendance === 'object' && !Array.isArray(pr.attendance)) ? pr.attendance : null;
        return Object.assign({}, pr, {
          attendance: a ? { ratePct: numOrNull(a.ratePct), attended: numOrNull(a.attended),
            total: numOrNull(a.total), targetPct: numOrNull(a.targetPct) } : null,
        });
      })(),
      courses: Array.isArray(d.courses) ? d.courses : [],
      schedule: {
        weekStart: typeof sch.weekStart === 'string' ? sch.weekStart : null,
        lessons: Array.isArray(sch.lessons) ? sch.lessons : [],
        /* SFA-CE(CT-SFA-FEEDBACK-LESSONS v1.0 · C3 第三跳):本周之前、下课可能仍在 7 天内的课。
           只给评价框的课下拉用;周网格 / 今日课 / 提醒条 / 计数一律不读它。
           🔴 不是数组 ⇒ null,**不许**因此把整份快照判成形状不对(同 CT-041 v1.1.1 `tickets: null` 一条);
           null 与 [] 对学生屏上一样(都只剩本周可评的课),分开只为留痕能分清「真没有」与「读挂了」。
           少了这一行,后端发的键会像 enrolmentCutoffIso 那样被白名单静默吃掉(契约 H4)。 */
        feedbackLessons: Array.isArray(sch.feedbackLessons) ? sch.feedbackLessons : null,
      },
      resources: Array.isArray(d.resources) ? d.resources : [],
      reports: {
        items: Array.isArray(rep.items) ? rep.items : [],
        totalCount: typeof rep.totalCount === 'number' ? rep.totalCount : null,
        /* S1(MJ 2026-08-11 批):默认**关**。原写法是 `!== false` ⇒ 后端沉默就显示,
           而「下学期就有」是个没有到期日的承诺,也没人会记得回来关掉它。
           改成严格 === true:只有后端显式发 true 才显示,谁发谁负责。
           truthy 不算数(字符串 'true' / 数值 1 一律不显示)—— 与隔壁 hasMore 同族口径。 */
        termlyComingSoon: rep.termlyComingSoon === true,
        // server-side pagination signal (SD-V2 lesson-reports "load more", 20/batch). Only a real boolean
        // opts into server mode; absent/wrong-type → undefined → legacy client pager (no behaviour change).
        hasMore: typeof rep.hasMore === 'boolean' ? rep.hasMore : undefined,
      },
      notifications: Array.isArray(d.notifications) ? d.notifications : [],
    };
  }

  /* ── care helpers (ported verbatim from student-care.js) ── */
  const yyyymmdd = () => { const d = new Date(); return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`; };
  const shortCode = () => {
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = '';
    for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  };
  const ago = (iso) => {
    const t = Date.parse(iso || '');
    if (!isFinite(t)) return '';
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 90) return 'now';
    if (s < 3600) return `${Math.round(s / 60)}m`;
    if (s < 86400) return `${Math.round(s / 3600)}h`;
    if (s < 7 * 86400) return `${Math.round(s / 86400)}d`;
    const d = new Date(t);
    return `${d.getDate()} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]}`;
  };
  /* 绝对时刻,给 title 用。与 school-home.js 的 absDateTime 同款(同一个歧义 school 已经修过一轮,
     见那边 :670 的注释「AGE 是距提交多久不是提交时刻(MJ 问过这个歧义)」——本页当时没跟上)。 */
  const absDateTime = (iso) => {
    const t = Date.parse(iso || '');
    if (isNaN(t)) return '';
    try {
      return new Date(t).toLocaleString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
      });
    } catch (_) { return ''; }
  };
  /* 工单行上那个时间【必须是提交时刻】(MJ 2026-08-02 口径)。
     原来渲染的是 updatedAt ⇒ 07-22 提交、今天刚被 Resolved 的单子显示「2h」,
     读起来像「两小时前才提的」——真实票 Ticket202607225660 就是这么被误读的。
     submittedAt 拿不到时【不冒充】:仍显示 updatedAt,但 title 里明说那是更新时刻、提交时刻不可得,
     而不是让它继续假装成提交时间(默认可见胜过静默)。
     取代记录 2026-10-13(CT-050 v1.0 §二):上面这两级被四级回退取代 —— 绝对时刻两键排在前,旧两键降到第三级;
     「不冒充」这条口径不变且扩到每一级。 */
  const ticketWhen = (t) => {
    // 四级回退。🔴 每一级都带上【这是哪一种时刻】—— 降级时把更新时刻标成 Raised,就是把 08-02 那次误读复刻一遍。
    const sIso = t && t.subIso;                                           // ① 提交的绝对时刻
    if (sIso) return { text: ago(sIso), title: `Raised ${absDateTime(sIso)}` };
    const uIso = t && t.updIso;                                           // ② 更新的绝对时刻
    if (uIso) return { text: ago(uIso), title: `Last updated ${absDateTime(uIso)} — submitted time unavailable` };
    const lSub = lgcy(t && t.submittedAt);                                // ③ 旧两键按形状判:裸日期只画日期,带时分的才算「…ago」
    if (lSub) return lSub.at ? { text: ago(lSub.at), title: `Raised ${absDateTime(lSub.at)}` } : { text: dayText(lSub.day), title: `Raised ${dayText(lSub.day, 1)} (date only — exact time unavailable)` };
    const lUpd = lgcy(t && t.updatedAt);
    if (lUpd) return lUpd.at ? { text: ago(lUpd.at), title: `Last updated ${absDateTime(lUpd.at)} — submitted time unavailable` } : { text: dayText(lUpd.day), title: `Last updated ${dayText(lUpd.day, 1)} (date only) — submitted time unavailable` };
    return { text: '', title: '' };                                       // ④ 判不出 ⇒ 那一行不渲染,绝不猜
  };
  /* Build the Error for a #162 failure envelope { ok:false, code, message, step? }.
     · message  = the CODE (that is what every CE error mapper keys off — _errFor / _recError).
     · .code    = same code, explicit.
     · .detail  = the backend's human message. Kept for diagnosis; NEVER rendered raw to a student —
                  the CE always shows its own vetted copy (backend text can carry internal wording).
     · .step    = optional failing stage, diagnosis only.
     · .reason  = structured sub-reason if present (#142 COURSE_ENDED path).
     A malformed envelope (ok:false with no code) degrades to INTERNAL — a generic error, never a
     silent success. */
  const envelopeError = (d) => {
    const code = (typeof d.code === 'string' && d.code.trim()) ? d.code.trim() : 'INTERNAL';
    const e = new Error(code);
    e.code = code;
    if (typeof d.message === 'string' && d.message) e.detail = d.message;
    if (typeof d.step === 'string' && d.step) e.step = d.step;
    if (typeof d.reason === 'string' && d.reason) e.reason = d.reason;
    return e;
  };
  /* fail-closed string read: take the value ONLY if it really is a string, else the fallback.
     Never String(x) a field that came off the wire — an object turns into the literal "[object Object]"
     and an array into "a,b", and esc() will happily paint either into the card as if the support team
     had written it (Trust hit this exact class in #163). A junk shape must read as "no value". */
  const str = (v, fallback) => (typeof v === 'string' ? v : (fallback || ''));
  /* SD-TICKET-AGO(CT-050 v1.0 §二):只收验得过的字符串时刻,畸形视同缺失、落下一级。
     第三级的两个【旧】值按形状判(先去首尾空白):整串恰好是年-月-日 ⇒ 只画日期。
     —— 那正是本单要修的那个坑:裸日期被当成当天零点去算「…ago」,做出来的相对时间是假的。
     带时:分的(以年-月-日 开头,后接 T 或空格再接 时:分)仍可算相对时间;两种形状都不是 ⇒ 继续往下落。 */
  const iso = (v) => (typeof v === 'string' && isFinite(Date.parse(v)) ? v : '');
  const lgcy = (v) => { const z = (typeof v === 'string' ? v : '').trim(); if (!isFinite(Date.parse(z))) return null; if (/^\d{4}-\d{2}-\d{2}$/.test(z)) return { day: z }; return /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(z) ? { at: z } : null; };
  const dayText = (v, withYear) => new Date(Date.parse(v)).toLocaleDateString('en-GB', withYear ? { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const normTicket = (t) => {
    if (!t || typeof t !== 'object') return null;
    // production status = Title Case w/ spaces (Open / In Progress / Pending Close / Resolved /
    // Complete / Closed - No response) → kebab key; collapse any non-alphanumeric run to one '-'.
    // A non-string status degrades to 'open' (still-being-handled), never a badge full of junk.
    const status = str(t.status, 'open').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'open';
    const response = str(t.response).trim();   // = team reply (host: completionSummary)
    return {
      // contract TicketItem field names, tolerant of the submitTicket-return shape (id/createdAt/updatedAt)
      id: str(t.ticketId) || str(t.id), title: str(t.title),
      category: str(t.category), priority: str(t.priority), status,
      subIso: iso(t.submittedAtIso) || null, updIso: iso(t.updatedAtIso) || null,   // SD-TICKET-AGO:绝对时刻,与下面两个【旧】键分开带
      submittedAt: str(t.submittedDateStr) || str(t.createdAt) || null,
      updatedAt: str(t.updatedAtStr) || str(t.updatedAt) || str(t.createdAt) || null,
      // a reply only "exists" if there is real text to show — a junk response must not promise one
      response, hasReply: t.hasReply === true && !!response,
    };
  };
  const initialsOf = (name) => {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '·';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  };

  /* care sample persona — mock/standalone only; wiped the moment Velo sends pr-config */
  const SAMPLE = () => ({
    student: { firstName: 'Ava', fullName: 'Ava Whitfield', school: 'Example Academy', yearLabel: 'Year 10 · Compass 1:1', termLabel: 'Summer term 2026' },
    tickets: [
      { id: 'PR-4821', title: 'Lesson link not working for Tuesday Maths', category: 'lesson-access', status: 'in-progress', updatedAt: new Date(Date.now() - 2 * 3600e3).toISOString(), response: 'Thanks for flagging — we’ve re-issued your Tuesday Maths link. Try joining again from My Lessons and let us know if it still doesn’t open.', hasReply: true },
      { id: 'PR-4790', title: 'Camera won’t turn on in lessons', category: 'technical', status: 'open', updatedAt: new Date(Date.now() - 26 * 3600e3).toISOString() },
      { id: 'PR-4772', title: 'Move Maths lessons to mornings', category: 'scheduling', status: 'resolved', updatedAt: new Date(Date.now() - 3 * 86400e3).toISOString(), response: 'All sorted — your Maths lessons now run in the mornings from next week.', hasReply: true },
    ],
  });

  /* ─────────────────────────────────────────────────────────────
     CH.3 — MOCK (built-in sample so the dev page works offline;
     time-relative so the live/Join path is always exercisable).
     Replaced entirely by the `snapshot` attribute.
     ───────────────────────────────────────────────────────────── */
  function buildMock() {
    const now = new Date();
    const todayK = dKey(now);
    const monday = mondayOf(now);
    const dayK = (i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return dKey(d); };
    const addMin = (t, mins) => {
      const p = t.split(':'); const d = new Date(2000, 0, 1, +p[0], +p[1] + mins); return tKey(d);
    };
    let seq = 0;
    const lessons = [];
    const push = (dateStr, timeStr, endTimeStr, subject, teacherName, topic, extra) => {
      const s = parseLocal(dateStr, timeStr), e = parseLocal(dateStr, endTimeStr);
      lessons.push(Object.assign({
        lessonId: `les_m${++seq}`,
        classId: subject === 'Maths' ? 'POOL-CP1-Y10-MATHS-G1' : 'POOL-CP1-Y10-ENGLISH-G1',
        subject, teacherName, topic: topic || null, dateStr, timeStr, endTimeStr,
        startUtc: s.toISOString(), endUtc: e.toISOString(),
        status: e < now ? 'completed' : 'scheduled',
        joinUrl: null, feedbackEligible: false,
        // REC-01 dev mock: a finished lesson carries the per-lesson recording mapping (the keys SD-V2-Velo
        // will ship). Real snapshots omit them until then → the button stays hidden (fail-safe).
        ...(e < now ? { hasRecording: true, sessionUuid: `sess-${dateStr}-${timeStr}` } : {}),
      }, extra || {}));
    };

    // live right now (started 10 min ago, 20 to go) — the Join path
    const liveS = new Date(now.getTime() - 10 * 60000), liveE = new Date(now.getTime() + 20 * 60000);
    push(dKey(liveS), tKey(liveS), tKey(liveE), 'Maths', 'Ben Carter', 'Quadratics — factorising',
      /* SFA-CE 2026-11-14:正在上的这一节标成可评 —— SFA-VELO 上线后 E1 的口径是「开课到下课后 30 分钟,
         名单上的学生都能评」,演示数据照这个常态走;四处入口(课行 / 今日提醒条 / 往日提醒条 / 下拉)现在只认 feedbackEligible。 */
      { lessonId: 'les_live', status: 'scheduled', feedbackEligible: true, joinUrl: 'https://classroom.example.com/pr/maths-y10' });
    // later today
    const lat = new Date(now.getTime() + 3 * 3600000);
    push(dKey(lat), tKey(lat), addMin(tKey(lat), 30), 'English', 'Naomi Frost', 'Blood Brothers — context',
      { lessonId: 'les_next' });
    // yesterday, finished, feedback still open — the "How was it?" path
    const yest = new Date(now.getTime() - DAY_MS);
    push(dKey(yest), '13:30', '14:00', 'English', 'Naomi Frost', 'PEEL paragraphs — recap',
      { lessonId: 'les_fb', status: 'completed', feedbackEligible: true });
    // the rest of the week's pattern (skip today & the feedback day)
    [[0, '09:30', 'English', 'Naomi Frost'], [0, '13:30', 'Maths', 'Ben Carter'],
     [1, '09:30', 'Maths', 'Ben Carter'], [2, '09:30', 'English', 'Naomi Frost'],
     [3, '13:30', 'English', 'Naomi Frost']].forEach(([i, t, s, tea]) => {
      const ds = dayK(i);
      if (ds === todayK || ds === dKey(yest)) return;
      push(ds, t, addMin(t, 30), s, tea, null);
    });

    // 34 per-lesson reports over the past weeks (exercises the 25/page pager)
    const items = [];
    const contents = [
      'Confident, focused session. Worked through factorising quadratics and finished with two exam-style questions, both correct.',
      'We recapped PEEL paragraphs and drafted one together. Independent drafting is getting noticeably stronger.',
      'Ratio and proportion practice — secure on sharing problems, slight hesitation on inverse proportion, which we will revisit.',
      'Read the opening of Blood Brothers and discussed context. Ava offered her own interpretation unprompted — great progress.',
      'Linear equations with unknowns on both sides. Methodical working, one small sign slip corrected independently.',
      'Unseen inference practice. Picked out supporting quotations quickly; next step is layering analysis of word choice.',
    ];
    for (let k = 0; k < 34; k++) {
      const d = new Date(now.getTime() - (k * 2 + 1) * DAY_MS);
      const maths = k % 2 === 0;
      const missed = k % 9 === 5;
      items.push({
        reportId: `rep_m${k}`,
        subject: maths ? 'Maths' : 'English',
        teacher: maths ? 'Ben Carter' : 'Naomi Frost',
        dateStr: dKey(d),
        timeStr: maths ? '09:30' : '13:30',
        status: missed ? 'Missed' : 'Attended',
        lessonContent: missed ? null : contents[k % contents.length],
        studentNote: missed ? 'Unwell — school notified in advance.' : null,
        // a quiz only exists for a lesson the student actually sat — never a Missed one (STU-11 fix B).
        examType: (k % 6 === 2 && !missed) ? 'Topic quiz' : null,
        examScore: (k % 6 === 2 && !missed) ? `${7 + (k % 3)}/10` : null,
        overallGrade: (k % 6 === 2 && !missed) ? 'On track' : null,
        // pre/post-lesson quiz — raw 0–1 unit values (CE → %). Missed lessons have none; some older
        // lessons predate the feature (null → CE shows "—"). SD-V2 lesson-reports contract.
        quizStart: missed ? null : (k % 5 === 4 ? null : [1, 0.75, 0.5, 0.6][k % 4]),
        quizEnd: missed ? null : (k % 5 === 4 ? null : [1, 0.9, 0.8, 0.85][k % 4]),
      });
    }

    return {
      generatedAt: now.toISOString(),
      profile: {
        studentId: '011512286', firstName: 'Ava', lastName: 'Whitfield',
        yearGroup: 'Year 10', schoolName: 'Example Academy', productLabel: 'Compass 1:1',
        termLabel: 'Summer term 2026',
        attendance: { ratePct: 94, attended: 30, total: 32, targetPct: 90 },
      },
      courses: [
        { courseId: 'POOL-CP1-Y10-MA', classId: 'POOL-CP1-Y10-MATHS-G1', subject: 'Maths', teacherName: 'Ben Carter',
          productLabel: 'Compass 1:1', daysLabel: 'Mon, Tue & Fri',
          nowStudying: 'Quadratics: factorising', recentTopics: ['linear equations', 'ratio & proportion'],
          progress: { done: 11, total: 16 }, attendancePct: 92, nextLessonId: 'les_live' },
        { courseId: 'POOL-CP1-Y10-EN', classId: 'POOL-CP1-Y10-ENGLISH-G1', subject: 'English', teacherName: 'Naomi Frost',
          productLabel: 'Compass 1:1', daysLabel: 'Mon, Wed & Fri',
          nowStudying: 'Blood Brothers: context', recentTopics: ['PEEL paragraphs', 'unseen inference'],
          progress: { done: 12, total: 16 }, attendancePct: 96, nextLessonId: 'les_next' },
      ],
      schedule: { weekStart: dKey(monday), lessons },
      resources: [
        { groupId: 'english', subject: 'English', curatorName: 'Naomi Frost', items: [
          { resourceId: 'res_e1', title: 'A Christmas Carol — revision guide', kind: 'pdf',
            metaLabel: 'PDF · 1.2 MB · added 1 Jul', url: 'https://files.example.com/pr/acc-guide.pdf',
            downloadUrl: 'https://files.example.com/pr/acc-guide.pdf?dl=1' },
          { resourceId: 'res_e2', title: 'PEEL paragraph writing frame', kind: 'pdf',
            metaLabel: 'PDF · 240 KB · added 19 Jun', url: 'https://files.example.com/pr/peel-frame.pdf',
            downloadUrl: 'https://files.example.com/pr/peel-frame.pdf?dl=1' },
          { resourceId: 'res_e3', title: 'Blood Brothers — context booklet', kind: 'pdf',
            metaLabel: 'PDF · 2.8 MB · added 12 Jun', url: 'https://files.example.com/pr/bb-context.pdf',
            downloadUrl: 'https://files.example.com/pr/bb-context.pdf?dl=1' },
        ]},
        { groupId: 'maths', subject: 'Maths', curatorName: 'Ben Carter', items: [
          { resourceId: 'res_m1', title: 'Ratio & proportion — practice pack', kind: 'pdf',
            metaLabel: 'PDF · 860 KB · added 27 Jun', url: 'https://files.example.com/pr/ratio-pack.pdf',
            downloadUrl: 'https://files.example.com/pr/ratio-pack.pdf?dl=1' },
          { resourceId: 'res_m2', title: 'Linear equations — worked examples', kind: 'pdf',
            metaLabel: 'PDF · 540 KB · added 16 Jun', url: 'https://files.example.com/pr/linear-worked.pdf',
            downloadUrl: 'https://files.example.com/pr/linear-worked.pdf?dl=1' },
        ]},
        { groupId: 'study-skills', subject: 'Study skills', curatorName: null, items: [
          { resourceId: 'res_s1', title: 'Exam technique — timed practice checklist', kind: 'pdf',
            metaLabel: 'PDF · 190 KB · added 20 Jun', url: 'https://files.example.com/pr/exam-technique.pdf',
            downloadUrl: 'https://files.example.com/pr/exam-technique.pdf?dl=1' },
          { resourceId: 'res_s2', title: 'Getting the best from online lessons', kind: 'link',
            metaLabel: 'Guide · 5 min read', url: 'https://guides.example.com/pr/online-lessons',
            downloadUrl: null },
        ]},
      ],
      reports: { items, totalCount: items.length, termlyComingSoon: true },
      notifications: [
        { notifId: 'n_1', kind: 'timetable', title: 'Next week’s timetable is ready',
          body: 'Same times as this week · 5 lessons',
          createdAt: new Date(now.getTime() - 2 * 3600000).toISOString(), unread: true,
          action: { type: 'goSection', section: 'lessons' } },
        { notifId: 'n_2', kind: 'report', title: 'Your latest lesson report is ready',
          body: 'Maths with Ben Carter · tap to read it',
          createdAt: new Date(now.getTime() - DAY_MS).toISOString(), unread: true,
          action: { type: 'openReport', reportId: items[0].reportId } },
        { notifId: 'n_3', kind: 'resource', title: 'New English revision guide',
          body: 'A Christmas Carol — added to Resources',
          createdAt: new Date(now.getTime() - 2 * DAY_MS).toISOString(), unread: false,
          action: { type: 'goSection', section: 'resources', anchor: 'english' } },
      ],
    };
  }

  /* ─────────────────────────────────────────────────────────────
     CH.5 — the element
     ───────────────────────────────────────────────────────────── */
  const SECTIONS = ['home', 'lessons', 'resources', 'reports', 'wellbeing', 'safeguarding', 'support'];
  const PAGE_SIZE = 25;   // DESIGN-PRINCIPLES.md: 50–500 rows → client-side 25/page
  const NOTIF_ICON = { timetable: 'i-clock', report: 'i-file', resource: 'i-folder', general: 'i-info' };

  // M1 consumption: the shared viewport-fit shell (installFitHost) is pinned to this absolute,
  // version-frozen GitHub Pages URL (see assets/pr-shell.v1.js version contract). CE bundles are
  // classic <script>, so we consume it via a RUNTIME dynamic import() in connectedCallback — never a
  // static import (illegal in a classic script). bugfix → edit v1 in place; breaking → new v2 URL.
  const PR_SHELL_URL = 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-shell.v1.js';
  // STU-JOIN-HELP(spec docs/SPEC-STU-JOIN-HELP-2026-11-04.md,MJ 11-04 批):排错指南住共享层,本页只留入口。
  // 指南是【内容渲染器】不是增强件 ⇒ 拉不到时要显式落到开工单,绝不弹空白框(spec 验收 10)。
  const PR_JOINHELP_URL = 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-student-dashboard-joinhelp.v1.js';
  const JH_LINK = '<button type="button" class="jh-open" data-jh-open>Having trouble joining?</button>';

  class StudentDashboard extends HTMLElement {
    /* 'pr-host-ready' —— 宿主就绪信号(REC-BRIDGE1,契约名固定、不带载荷)。
       ⚠️ 这一条【必须先于宿主那半上线】:跨仓守卫 ceHostSeamCoherence 腿1 硬断言
       「宿主喂的属性 ⊆ CE observedAttributes」,而它没有 ACK 豁免通道(开一个会影响全部 7 座桥)。
       所以顺序只能是 CE 先观察、宿主后喂 —— 反过来宿主那条 PR 会被腿1 挡住。
       CE 多观察一个还没有人喂的属性【不违例】(子集方向),所以这一小步零风险、可单独先合。
       为什么不是纯登记:只加进数组而不消费,回调会被调用却什么都不做 —— 那正是
       recordings-degraded 那次静默的形状。所以这里同时落一个最小消费:记下"宿主活着"。
       完整握手(启动首发排队等信号 + 等不到留痕)在后续 PR,与宿主广播同批发布。 */
    static get observedAttributes() { return ['snapshot', 'pr-config', 'pr-result', 'pr-denied', 'pr-error', 'pr-host-ready', 'loading-timeout-ms']; }

    connectedCallback() {
      if (this._mounted) return; this._mounted = true;

      // Host min-height = VIEWPORT-FIT (决策台 recvpPZnOd4rgr). Wix writes the Editor frame height
      // onto the host as a NORMAL stylesheet rule (probe #67: computed 2850px, inline EMPTY); an
      // inline min-height always beats it — SHORT content fills to the window bottom (deep shell bottom
      // = window bottom, no grey band), TALL content grows past the floor (never clips). NO vh (#29).
      // One-shot inline fit NOW so the very first frame has no white band, and the frame-band static
      // guard (check-ce-embed-height.sh: a deep shell must carry inline `this.style.minHeight=`) stays
      // satisfied even before the shared shell loads. The full 3-signal + settle machinery is the
      // shared pr-shell.v1 (installFitHost), consumed via M1 dynamic import() below.
      this._fitFallback();
      // home half state (bound defaults true; flipped false only when the backend
      // says an authed member is not linked to a student record — see _gated)
      this.S = {
        data: normalize(buildMock()), fed: false,
        cfg: { authed: false, bound: true },
        sec: 'home', repPage: 1, denied: null,
        errRetry: null,                                   // STU-SYNC-RETRY:可重试失败的结构化留痕({code,message,retryable});非 null = 走第三张卡
        timedOut: false,                                  // SD-WATCHDOG:看门狗响过没有(严格 === true 判定,不吃 truthy)
        weekStart: null,                                  // My Lessons week nav: null = snapshot's current week; else a 'YYYY-MM-DD' Monday
        repFilter: { subject: '', from: '', to: '', status: '' },   // My Reports filters
        repFilterOpen: false,                             // My Reports filter bar collapsed by default (§5)
      };
      // care half state (ported from student-care)
      this._fbLastRefetch = 0; this._fbEdgePrev = NaN;   // NO.7901:回前台节流时刻 + 上一次判定时刻
      this._syncRound = 0; this._lastSyncReq = null; this._tkReal = false; this._resyncAuto = false; this._snapGen = 0;   // STU-SYNC-RETRY:重试轮号(0 = 还没点过)+ 工单是否来自真快照 + 自动重取用掉了没 + 结论代际(VERDICT-GEN:任何比在飞重取【更新】的权威结论都前进它)
      this.IS_MOCK = true; this._snapshot = null; this._snapshotSeen = false; this._sample = false;
      this._tickets = []; this._fbCtx = null; this._tkFail = false;   // CT-041 d':工单那一读失败(非数组)
      // My Lessons week nav: fetched weeks cached by canonical weekStart key; _weekLoading
      // holds the key in flight (null when idle); _weekErr holds a key that failed to load
      this._weekCache = {}; this._weekLoading = null; this._weekErr = null;
      this._fbSeen = {};   // SFA-CE:周网格画过的课,按 lessonId 存一份给评价框回查(见 _weekView / _fbLessonById)
      /* 五个位显式初始化:判据读 `=== false`/`=== true`,undefined 会让「判不出」与「判为假」同形;`_recGen` 从 0 起。 */
      this._hostSeen = false;      // D1 弱信号:可以出队了
      this._hostAnswered = false;  // D1 硬证据:宿主真的答过(只由可解析的 pr-result 置真)
      this._hostSilent = false;    // D7 结论:入队待发但宿主一直没回帧
      this._recQueued = false;     // D2 队长上限 1
      this._recGen = 0;            // D5 请求代际
      this._recDropped = 0;        // D4 本轮丢行数(显式初始化:undefined 会让「判不出」与「0」同形)

      this.sr = this.attachShadow({ mode: 'open' });
      this.sr.innerHTML = `<style>${STYLE}</style>${MARKUP}`;

      /* ── CSS gate(FOUC,照 school-home p#205)────────────────────────────────────────
         整段必须在 connectedCallback、不能在 constructor:自定义元素规范禁止 constructor 里
         setAttribute。若把 <link> 建在 constructor、属性留到这里才设,link 的 load 可能先到 →
         reveal 时还没有属性可摘 → 随后这里又把它设上 → 永远 hidden。所以顺序钉死:先挂 pending,再建 link。
         link 用 insertBefore 放在本页 <style> 之前 —— 层叠顺序才与原先「@import 置顶」等价:v2 打底、
         本页覆盖在上。三路放行都指向同一个幂等函数,谁先到算谁。 */
      this.setAttribute('data-css-pending', '');
      this._revealCss = () => {
        if (!this.hasAttribute('data-css-pending')) return;   // 幂等:三路里谁先到就放行,后到的空转
        clearTimeout(this._cssTimer);
        this.removeAttribute('data-css-pending');
      };
      /* A1 内联档【同步就绪】:没有网络往返,就没有「等 load / 等超时」。三个 fail-safe(load/error/定时器)
         在这一档刻意不装 —— 它们防的是「网络表迟迟不回」,而内联样式在 insertBefore 那刻已经在 shadow 里;
         装了反而多一条能把 data-css-pending 摘早的路径。`_cssTimer` 保持 undefined,clearTimeout(undefined) 无害。 */
      /* gate r1 ②:内联这一步抛了(insertBefore / textContent 任一)必须【退回网络路】,
         不能让异常逃出 connectedCallback —— 那会连后面的桥接一起不装,比没有内联更坏。 */
      let cssInlined = false;
      if (PR_CSS_INLINE) {
        try {
          const cssStyle = document.createElement('style');
          cssStyle.textContent = PR_CSS_INLINE;
          this.sr.insertBefore(cssStyle, this.sr.firstChild);
          cssInlined = true;
          this._revealCss();
        } catch (_) { cssInlined = false; }
      }
      if (cssInlined) { /* 内联已就绪,不装网络路 */ } else {
        const cssLink = document.createElement('link');
        cssLink.rel = 'stylesheet';
        cssLink.href = PR_CSS;
        cssLink.addEventListener('load', this._revealCss);
        cssLink.addEventListener('error', this._revealCss);     // fail-safe:表挂了也放行,宁可无样式不白屏
        this._cssTimer = setTimeout(this._revealCss, CSS_REVEAL_TIMEOUT_MS);  // fail-safe:永不响应也放行
        this.sr.insertBefore(cssLink, this.sr.firstChild);
        if (cssLink.sheet) this._revealCss();   // 缓存极快命中时 load 可能已经过去了,补一次同步检查
      }

      /* ONE bridge — same pr-call/pr-result protocol as student-care.js */
      /* REC-BRIDGE1 的握手闸【刻意没有实现】—— 编排者 2026-07-30 裁定,理由是它在当前架构下【空转】:
         CE 的 _api 方法一律 `IS_MOCK ? 本地mock : bridgeCall`(8 处无例外),而 IS_MOCK 只有
         pr-config(authed) 到达才切 false ⇒ **CE 在 pr-config 之前不派发任何 pr-call**;
         唯一没被 IS_MOCK 门住的 _call() fire-and-forget,其 6 个调用点全是用户手势触发,零个在启动路径
         (编排者独立扫线上 bundle 核过)。而 #296 之后真宿主在 onReady 里先绑 pr-call 监听器再设 pr-config
         ⇒ pr-config 到达时宿主必然已在监听 ⇒ 首发无处可丢。
         ⇒ 「CE 首发零丢弃」这条判据在当前架构下【恒真】,不该当验收基线;MJ 报的 3271ms 是
         【CE 等 pr-config 等了 3271ms】= 宿主 ready 耗时,CE 侧加任何闸都不会更快。
         详见 docs/REC-BRIDGE1-findings.md。若将来有启动路径绕过 IS_MOCK 直接派发,再回来加闸。 */
      this._pending = new Map(); this._seq = 0;
      /* REC-BRIDGE1 CE 侧兜底:超时 30s → 9s。为什么降:30s 里学生只看到转圈,分不清"慢"和"坏"。
         🔴 2026-09-29 起【重发条件已收窄】,这段原写「对只读方法自动重试一次」——**那句已作废**
         (STU-BRIDGE-FIRST-DISPATCH D3):现在是「在 D4 白名单内 **且** 发出那一刻 `_hostAnswered === false`」
         才重发。首发被丢弃的窗口只存在于宿主还没答过的那一段;宿主已答过之后的超时是服务端侧的慢或坏,
         再发一次只让学生多等 9s,还会把结构化的 error.reason 换成第二次的 timeout。
         ⚠️ 写方法(submitTicket / submitFeedback / joinLesson 这些)**任何情况都不重发**
         = 桥超时不等于服务端没收到,第一发可能已经落库了。 */
      const BRIDGE_TIMEOUT_MS = 9000;
      /* D4 重发白名单,**逐字写死**,方向是「名单【内】才接手」(反方向会让每个新方法默认被包进重发)。
         🔴 `getLessonRecordingUrl` 不在名单(虽只读):每次签发新凭证 + 写一行审计 ⇒ 重发 = 多签一张。
         🔴 九个写/副作用方法一律不进(notifSeen · 四个 submit* · logout · joinLesson · openResource · reportViewed)。 */
      const REDISPATCHABLE = new Set(['getStudentSchedule', 'getStudentLessonReports', 'getMyRecordings']);
      const dispatchOnce = (method, args, resolve, reject) => {
        const reqId = `r${++this._seq}`;
        const timer = setTimeout(() => {
          this._pending.delete(reqId);
          // 标记出"是超时,不是服务端给的结论"——重试判据要用它,见下面 bridgeCall。
          reject(Object.assign(new Error('Bridge timeout: ' + method), { isTimeout: true }));
        }, BRIDGE_TIMEOUT_MS);
        this._pending.set(reqId, { resolve, reject, timer });
        this.dispatchEvent(new CustomEvent('pr-call', { detail: { reqId, method, args }, bubbles: true, composed: true }));
      };
      const bridgeCall = (method, ...args) => new Promise((resolve, reject) => {
        if (!REDISPATCHABLE.has(method)) return dispatchOnce(method, args, resolve, reject);
        /* D3:有界重发只在【发出那刻宿主从未答过】时启用。🔴 读 `_hostAnswered` 不读 `_hostSeen` ——
           合成一位会让「先回一帧再超时」与「帧早于监听仍要重发」两格互斥(spec r2 blocking① 判死过)。 */
        const coldAtDispatch = !this._hostAnswered;
        dispatchOnce(method, args, resolve, (err) => {
          /* ⚠️ 只对【超时】重试。服务端答了 FORBIDDEN / EXPIRED / INTERNAL —— 那是【结论】不是失败:
             重试改变不了答案,只让学生白等一个超时,而且会把结构化的 error.reason
             (COURSE_ENDED 那类人话文案的依据)换成第二次的 timeout,人话文案就丢了。
             第一版我把"所有 reject"当可重试,当场被既有用例咬出来 —— 又是一次"判据只覆盖一种形状"。*/
          if (!err || !err.isTimeout) return reject(err);
          if (!coldAtDispatch) return reject(err);
          this._bridgeRetries = (this._bridgeRetries || 0) + 1;
          dispatchOnce(method, args, resolve, reject);
        });
      });
      this._bridgeCall = bridgeCall;
      this._test_bridgeCall = bridgeCall;   // 仅测试用

      /* care api layer: mock resolves locally; live goes over the bridge */
      const mockReceipt = (prefix) => new Promise((res) =>
        setTimeout(() => res({ receiptId: `${prefix}-${yyyymmdd()}-${shortCode()}`, receivedAt: new Date().toISOString() }), 450));
      const mockTicket = (p) => new Promise((res) => setTimeout(() => {
        const id = `PR-${4800 + Math.floor(Math.random() * 199)}`;
        res({ receiptId: id, receivedAt: new Date().toISOString(),
          ticket: { id, title: (p && (p.subject || p.detail) || 'Your new request').slice(0, 90), category: (p && p.category) || 'other', status: 'open', createdAt: new Date().toISOString() } });
      }, 450));
      // dev/offline mock for the ranged week fetch — mirrors the FROZEN bridge contract:
      // in  { weekStart:'YYYY-MM-DD' } · out { weekStart, weekEnd, lessons:[Lesson…] }
      // (weekStart floored to that week's Monday, same as the Velo host-page adapter).
      const mockSchedule = (range) => new Promise((res) => setTimeout(() => {
        const mon = mondayOf(parseLocal((range && range.weekStart) || '', '00:00') || new Date());
        const subs = [['Maths', 'Ben Carter'], ['English', 'Naomi Frost']];
        const lessons = [];
        for (let i = 0; i < 5; i++) {
          const d = new Date(mon); d.setDate(d.getDate() + i);
          const [subject, teacherName] = subs[i % 2];
          const tt = i % 2 ? '13:30' : '09:30', et = i % 2 ? '14:00' : '10:00';
          const s = parseLocal(dKey(d), tt), e = parseLocal(dKey(d), et);
          lessons.push({ lessonId: `les_${dKey(d)}_${i}`, subject, teacherName, topic: null,
            dateStr: dKey(d), timeStr: tt, endTimeStr: et, startUtc: s.toISOString(), endUtc: e.toISOString(),
            status: 'scheduled', joinUrl: null, feedbackEligible: false });
        }
        const end = new Date(mon); end.setDate(end.getDate() + 6);
        res({ weekStart: dKey(mon), weekEnd: dKey(end), lessons });
      }, 350));
      // dev/offline mock for the "load more" batch — mirrors the proposed contract shape
      // { items:[Report…], hasMore:bool }. Serves older archived rows beyond the initial page.
      const mockLessonReports = (arg) => new Promise((res) => setTimeout(() => {
        const offset = Math.max(0, (arg && Number(arg.offset)) || 0);
        const limit = Math.max(1, (arg && Number(arg.limit)) || 20);
        const items = [];
        for (let i = 0; i < limit; i++) {
          const k = offset + i;
          const d = new Date(Date.now() - (k * 2 + 90) * 86400000);
          const maths = k % 2 === 0, missed = k % 9 === 5;
          items.push({ reportId: `rep_more_${k}`, subject: maths ? 'Maths' : 'English',
            teacher: maths ? 'Ben Carter' : 'Naomi Frost', dateStr: dKey(d), timeStr: maths ? '09:30' : '13:30',
            status: missed ? 'Missed' : 'Attended', lessonContent: missed ? null : 'Archived lesson.',
            studentNote: missed ? 'Unwell.' : null, examType: null, examScore: null, overallGrade: null,
            quizStart: missed ? null : [1, 0.75, 0.5, 0.6][k % 4], quizEnd: missed ? null : [1, 0.9, 0.8, 0.85][k % 4] });
        }
        res({ items, hasMore: offset + limit < 50 });   // pretend the archive has ~50 more
      }, 300));
      // dev/offline mock for a recording URL — mirrors the contract { url } | reject(<CODE>) [+ error.reason].
      // sid 'expired*' → EXPIRED; 'forbidden*' → bare FORBIDDEN; 'course-ended*' → FORBIDDEN + reason
      // COURSE_ENDED (structured gate reason); else a placeholder playback URL.
      const mockRecordingUrl = (arg) => new Promise((res, rej) => setTimeout(() => {
        const sid = (arg && arg.sessionUuid) || '';
        if (/^expired/i.test(sid)) return rej(new Error('EXPIRED'));
        if (/^course-ended/i.test(sid)) return rej(Object.assign(new Error('FORBIDDEN'), { reason: 'COURSE_ENDED' }));
        if (/^forbidden/i.test(sid)) return rej(new Error('FORBIDDEN'));
        res({ url: `https://recordings.example.com/pr/playback/${encodeURIComponent(sid)}` });
      }, 250));
      // 形态 A 的离线 mock:跨多周多科目,好让筛选在 dev.html 里也能真点。
      /* ⚠️ CE 内置 mock 的 sessionUuid 一律用 `mockonly-` 前缀 —— 【必须与 harness / 真桥的 sess-* 不重叠】。
         2026-07-30 教训:我原先让两边用同一批 sid(sess-m1/p1/m2)图省事,结果「屏幕上还有没有 mock 数据」
         这个断言【根本无法成立】—— 测试数据与被测的假数据长得一样,等于没有判据。
         那让前两轮「验证过了」全部不成立。前缀是唯一标记,别再统一。 */
      const mockMyRecordings = () => new Promise((res) => setTimeout(() => res({
        recordings: [
          { classId: 'c1', subject: 'Maths',   lessonDateStr: '2026-07-13', timeStr: '13:00', sessionUuid: 'mockonly-m1' },
          /* 单 SC:内置 mock 里恰一行带 group:'catchup',其余三行【不带这个键】—— 这样 dev 宿主页
             一开就同时看得见两组,而那三行正好走契约 §4.3.1 的「缺键如实归 Cat D」那条路(= 旧后端形状)。 */
          { classId: 'c2', subject: 'Physics', lessonDateStr: '2026-07-06', timeStr: '09:00', sessionUuid: 'mockonly-p1', group: 'catchup' },
          { classId: 'c3', subject: 'Maths',   lessonDateStr: '2026-06-15', timeStr: '11:00', sessionUuid: 'mockonly-m2' },
          { classId: 'c4', subject: 'English', lessonDateStr: '2026-05-20', timeStr: '15:00', sessionUuid: 'mockonly-e1' },
        ],
      }), 260));
      this._api = {
        submitWellbeing: (p) => this.IS_MOCK ? mockReceipt('WB') : bridgeCall('submitWellbeing', p),
        submitConcern: (p) => this.IS_MOCK ? mockReceipt('SG') : bridgeCall('submitConcern', p),
        submitTicket: (p) => this.IS_MOCK ? mockTicket(p) : bridgeCall('submitTicket', p),
        submitFeedback: (p) => this.IS_MOCK ? mockReceipt('FB') : bridgeCall('submitFeedback', p),
        // ranged week fetch for My Lessons prev/next — NEW bridge route (Velo must add;
        // see liaison log). Backend webMethod getStudentSchedule(range) already exists.
        getStudentSchedule: (range) => this.IS_MOCK ? mockSchedule(range) : bridgeCall('getStudentSchedule', range),
        // "load more" server pagination (proposed contract; SD-V2-Velo to confirm the method name +
        // { offset, limit } → { items, hasMore } shape via the liaison log). Only reached when the
        // snapshot set reports.hasMore === true, so pre-release the button never appears.
        getStudentLessonReports: (arg) => this.IS_MOCK ? mockLessonReports(arg) : bridgeCall('getStudentLessonReports', arg),
        // REC-01 (SPEC §3): server-side authorised recording URL. bridge → getLessonRecordingUrl({sessionUuid})
        // → { url } | reject(NOT_LOGGED_IN/FORBIDDEN/EXPIRED). Only reached from a Recording button, which
        // only shows once the snapshot ships hasRecording. dev/offline mock: 'expired-*' sid → EXPIRED.
        getLessonRecordingUrl: (arg) => this.IS_MOCK ? mockRecordingUrl(arg) : bridgeCall('getLessonRecordingUrl', arg),
        /* 形态 A(MJ 07-28 拍板):录像列表不再从「这一周的课」里推,改由后端一次给全量。
           后端 src/backend/lessonRecordings.web.js:571 getMyRecordings(webMethod, Permissions.SiteMember),
           返回 { recordings: [{ classId, subject, lessonDateStr, timeStr, sessionUuid }] } —— subject 自带,
           不用 CE 再 join。**服务端已按登录学生自己 scope,所以这里不传任何身份参数**(权限在服务端强制)。 */
        getMyRecordings: () => this.IS_MOCK ? mockMyRecordings() : bridgeCall('getMyRecordings'),
        // CT-041 a(2026-10-05 冻结,无参):重取首屏快照;data 与首屏同一个 adapter 产出。
        getStudentHomeSnapshot: () => this.IS_MOCK ? Promise.resolve(Object.assign({ bound: true }, SAMPLE())) : bridgeCall('getStudentHomeSnapshot'),
      };

      this._wire();       // home delegated click + repDlg + keyboard
      this._initCare();   // care forms (wellbeing/safeguarding/ticket), mood picker, feedback dialog

      // consume attributes set before upgrade (attrChanged can fire pre-connect —
      // same lifecycle-clobber fix as teacher-allocation.js)
      /* 🔴 STU-HOSTREADY-PRECONNECT(QE 2026-10-15 线上实测:Resources 录像块对所有学生恒报加载失败):
         清单里【必须有】pr-host-ready。Velo file 交付下宿主 onReady 先 setAttribute、CE 的 bundle 后到
         ⇒ upgrade 时 attributeChangedCallback 确实为它触发一次,可那一刻 shadow root 还没建(connectedCallback 未跑)
         ⇒ 被上面那句未连接早退挡掉。它漏在清单外 ⇒ _hostSeen 永假 ⇒ D2 队列永不出队 ⇒ 看门狗判宿主沉默
         ⇒ 恒报加载失败,且 Try again 无效(_hostSeen 仍假 ⇒ 再入队、再报一次)。
         pr-config 在清单里也救不了:它只置 _hostReady,FRAMES 不含它(D1 口径:宿主【写】不等于宿主【听】)。
         排最前是为了留痕诚实 —— data-host-ready-via 要记真宿主先发的那个信号;记成 pr-config 会让下一个
         排障的人误判宿主是没有这个信号的旧版。这里只置弱信号,_hostAnswered 仍由 pr-result 独占,D3 有界重发照旧。 */
      /* STU-PRERROR-PRECONNECT(2026-10-17,编排者裁 NO.5936 ⑤):pr-error 是同一条生命周期漏项 ——
         宿主真发它(跨仓快照 tests/arch/ce-host-attrs.txt 的 student-dashboard 六个属性里有),早于 connect 到达就被未连接早退吃掉,
         于是快照【取失败】这条专属结论不出,只能等看门狗超时出通用错,排障的人被引向「慢」而不是「取失败」。
         位置两条约束:必须在 pr-config 之后(装拆看门狗要读 cfg.authed);刻意排在 snapshot 之后 ——
         两者同时在场时宿主的失败结论要赢,让旧快照盖掉宿主报的错等于把失败打扮成内容。空串仍是【清除】信号,走既有分支。 */
      ['pr-host-ready', 'pr-config', 'pr-denied', 'snapshot', 'pr-error', 'pr-result'].forEach((n) => {
        const v = this.getAttribute(n); if (v != null) this._consume(n, v);
      });

      // built-in care sample so the CE renders offline (dropped the moment a real
      // snapshot arrives or Velo authenticates)
      if (this.IS_MOCK && !this._snapshotSeen) { this._sample = true; this._applySnapshot(SAMPLE()); }

      this._onHash = () => this._route(true);
      window.addEventListener('hashchange', this._onHash);
      this._route(false);
      // minute-scale re-render so "Live now"/Join appear & expire without a reload (content refresh —
      // a page concern that runs on BOTH the shared and fallback paths; host viewport-fit is the shared
      // shell's job, see the M1 import below).
      /* NO.7901 R1 先判边界再重画(重取异步,回来自会再画);R2 回前台补一次。🔴 起点 = 装定时器这一刻:留 NaN 会让首次窗口为空,漏掉加载后 30 秒内跨过的边界(实测五格红)。 */
      this._fbEdgePrev = Date.now();
      this._tick = setInterval(() => { const now = new Date(); this._fbEdgeRefetch(now); this._renderAll(); }, 30000);
      this._onVis = () => { if (document.visibilityState === 'visible') this._fbVisRefetch(); };
      document.addEventListener('visibilitychange', this._onVis);
      this._renderAll();
      // M1: consume the shared pr-shell.v1 for the full viewport-fit (window resize + visualViewport +
      // 30s self-heal tick + post-mount settle burst). fail-safe 承重墙: if the versioned Pages module
      // can't load (offline / cross-origin CORS blocked inside the Wix embed) we degrade to a minimal
      // inline fit so we NEVER regress to a white band — the one-shot _fitFallback() above already
      // painted a correct first frame. This is what makes merging to Pages safe: worst case is "shared
      // shell not used", never "band came back". cleanup() runs on disconnect.
      this._shellCleanup = null;
      this._shellInline = false;   // A3:「内联壳已装」的独立闸,与 _shellCleanup 分开(见 _loadSharedShell 头注)
      this._loadSharedShell();
      this._prdiagInstall();   // PRDIAG:no-op unless ?prdiag=1
    }

    // PR-LOADER-BEGIN
    /* 共享件 loader(参数化标准片段)· 真源 tests/arch/pr-loader.canonical.txt · 改它跑 sync-canonical.js
       🔴 动手前必读 docs/STD-pr-loader.md 的「两个坑」:① 同 URL 重试是 no-op(必须 ?retry=N 破 module map)
       ② 换 URL 拿到的是另一个模块实例(必须 spec.installed() 幂等闸,且测闸要用【重入】场景不是 abort) */
    _loadShared(spec, attempt) {
      attempt = attempt || 0;
      const BACKOFF = [400, 1200, 2500];
      const url = attempt === 0 ? spec.url : `${spec.url}?retry=${attempt}`;
      import(url)
        .then((m) => {
          if (!this.isConnected) return;
          if (spec.installed()) return;                        // 幂等闸:已装好 → 丢弃后到者
          if (!m || typeof m[spec.exportName] !== 'function') throw new Error('bad module: ' + spec.exportName);
          spec.onReady(m);
        })
        .catch(() => {
          if (!this.isConnected || spec.installed()) return;
          if (attempt < BACKOFF.length) {
            setTimeout(() => { if (this.isConnected && !spec.installed()) this._loadShared(spec, attempt + 1); }, BACKOFF[attempt]);
            return;
          }
          spec.onFail();      // 增强件 → 静默内联兜底;内容渲染器 → 显式错误态(空态会被当成"真的没有")
        });
    }
    // PR-LOADER-END
    /* 保住原调用点与既有用例:把 pr-shell 的差异写成 spec 传给上面的通用 loader。
       onFail = 增强件语义(静默落内联兜底,用户看不出差别)—— 内容渲染器要用显式错误态,见 STD §四。 */
    _loadSharedShell() {
      /* CE-BUNDLE-TO-VELO A3(编排者 2026-09-08 裁「第三条路」可走):内联壳优先。
         🔴 为什么改在这里、而不是 spec 原文说的 `import(url)` 调用点 —— 那一行落在本文件的 loader
         定界区【内】,而本页在 `tests/arch/pr-loader-adopted.txt` 名单上,守卫按【逐字节 == canonical】
         断言 ⇒ 改它必红。本函数在区外,改这里 canonical 一字不动,守卫④的「有 _loadShared( 调用 + spec
         四件齐」也仍成立(兜底原样留在下面);幂等沿用 spec.installed() 同一个闸 `_shellCleanup`。
         ⚠️ 本段刻意不写那两个定界标记的完整字面串:守卫用 findIndex 取【第一处】切区,写了就可能切歪。 */
      /* gate r1 ②:内联壳装失败(抛错 or 没返回 cleanup)必须【退回网络 loader】。
         原写法把 installFitHost 的异常直接放跑,既装不上壳、也再不会走 import() ⇒ fit 永久缺席。 */
      /* 🔴 「装没装上」与「拿没拿到 cleanup」是**两件事**,必须两个闸分别记(pages#1139 r2 判死同形,
         该 gate 逐字点名了本页上一版 head 7d5f3a9e)。installFitHost 是**先装监听、最后才 return**:
           · 返回非函数真值(B 侧若把 cleanup 包成 {cleanup} 就是这形状)⇒ 旧写法存进 _shellCleanup,
             disconnect 的 `this._shellCleanup()` 当场 TypeError;
           · 返回 undefined ⇒ 旧写法判「没装上」退网络 loader ⇒ **第二次 install**,
             resize/visualViewport/30s tick 各装两套,而第一套没有句柄可回收 = 永久泄漏。
             ⚠️ 我上一版把「不返回 cleanup ⇒ 退回网络」写成了期望行为并配了用例 —— 那条用例钉的正是这个缺陷。
         ⇒ 判据改成:**没抛 = 已装**(不看返回值),`_shellInline` 记这件事;`_shellCleanup` 只收函数,
            非函数一律 null,disconnect 侧现成的 `if (this._shellCleanup)` 自然兜住,零泄漏零双装零抛。
         ⚠️ 抛错那一支【仍退网络】(功能优先):代价是它可能已经装了一部分监听且不可回收 —— 这笔账记在这里。 */
      const pre = (typeof window !== 'undefined' && window.__PR_SHELL_V1__) || null;
      if (pre && typeof pre.installFitHost === 'function' && !this._shellCleanup && !this._shellInline) {
        let ret; let threw = false;
        try { ret = pre.installFitHost(this); } catch (_) { threw = true; }
        if (!threw) {
          this._shellInline = true;
          this._shellCleanup = (typeof ret === 'function') ? ret : null;
          return;                            // 已装:绝不再走网络,否则双装
        }
      }
      this._loadShared({
        url: PR_SHELL_URL,
        exportName: 'installFitHost',
        installed: () => !!this._shellCleanup || this._shellInline === true,   // A3:内联已装也算装好(防双装)
        onReady: (m) => { this._shellCleanup = m.installFitHost(this); },
        onFail: () => this._installInlineFallback(),
      });
    }

    /* STU-JOIN-HELP:指南是【内容渲染器】不是增强件 —— 拉不到时要显式落到开工单。
       学校网络拦站时本件也可能拉不到,而那正是 Fix G 讲的那类学生 ⇒ 弹个空白框等于把人困在原地。 */
    _openJoinHelp() {
      if (this._jhCleanup) return;                                   // 已开着就不再叠一层
      const o = { onRaiseTicket: () => this._jhTicket(), onClosed: () => { this._jhCleanup = null; } };
      /* H1 取件钩子:Velo 镜像把本件内联进产物,内联的优先 —— 学校网络拦住 github.io 时它是唯一取得到的那条路,
         而那批学生正是 Fix G 要讲的人。键 = URL 基名(构建器 modulesSegment 的口径);判不出一律退回网络。 */
      const M = (PR_INLINE && PR_INLINE.modules) || null, k = 'pr-student-dashboard-joinhelp.v1.js';
      const inl = (M && typeof M === 'object' && !Array.isArray(M) && Object.prototype.hasOwnProperty.call(M, k)) ? M[k] : null;
      if (inl && typeof inl.openJoinHelp === 'function') { this._jhCleanup = inl.openJoinHelp(this, o); return; }
      this._loadShared({
        url: PR_JOINHELP_URL,
        exportName: 'openJoinHelp',
        installed: () => !!this._jhCleanup,
        onReady: (m) => { this._jhCleanup = m.openJoinHelp(this, o); },
        onFail: () => this._jhTicket(),
      });
    }
    /** 落到 Support 开单表单并预选 Lesson access —— 指南打不开时的后路,也是指南里那颗钮的去处。 */
    _jhTicket() {
      this.show('support', null, { scroll: true });
      const sel = this.$('tkCat');
      if (sel) { sel.value = 'lesson-access'; sel.dispatchEvent(new Event('change')); }
    }

    disconnectedCallback() {
      clearInterval(this._tick);
      clearTimeout(this._cssTimer);   // CSS gate 的兜底定时器,别在移除后还去摘属性
      this._clearLoadWatch();         // SD-WATCHDOG:移除后别再回来改状态/渲染(this.sr 已不该被碰)
      // a pending shared-shell retry needs no clearTimeout: the standard loader's timer callback
      // re-checks isConnected (and the idempotency latch) before doing anything.
      if (this._onHash) window.removeEventListener('hashchange', this._onHash);
      if (this._onVis) document.removeEventListener('visibilitychange', this._onVis);   // NO.7901 R2:监听挂在 document 上,移除时要自己摘
      // shared pr-shell (or the inline fallback) tears down its own resize/visualViewport listeners,
      // 30s tick, rAF and settle timers via the cleanup it returned.
      if (this._shellCleanup) this._shellCleanup();
      if (this._jhCleanup) this._jhCleanup();        // 指南弹层:移除时一并收掉
      if (this._prdiagCleanup) this._prdiagCleanup();   // PRDIAG:only ever set when the panel was installed
      // NOTE (accepted limitation): the 30s tick + hashchange listener are not
      // re-armed if the element is re-attached. The Wix embed never moves the CE
      // within the DOM, so a re-connect never happens in production — not worth
      // the complexity of re-initialising on a second connectedCallback.
    }

    // Canonical inline fallback — byte-synced across allowlist pages by tests/arch/ce-shell-guard.test.js
    // against tests/arch/pr-shell-fallback.canonical.txt. For a v1→v2 fallback change edit the canonical
    // file (all consumers are then forced to match), NOT here. Markers below are the exact region compared.
    // PR-SHELL-FALLBACK-BEGIN
    /* viewport-fit inline fallback (承重墙). host min-height = max(window.innerHeight − top, 0): inline
       beats the Wix Editor-frame stylesheet rule (#67), so short content fills to the window bottom (no
       grey band) and tall content grows past the floor (never clips). NO vh (#29). The full 3-signal +
       settle machinery lives in the shared pr-shell.v1 (installFitHost), consumed via M1 import() above.
       This one-shot copy stays INLINE for two load-bearing reasons: (a) it paints a correct first frame
       before the async shared module resolves; (b) it is the degrade target if that import() rejects
       (offline / cross-origin CORS in the Wix embed) — so we never regress to a white band. It also keeps
       this deep-shell CE carrying an inline `this.style.minHeight =` assignment, which the frame-band
       static guard (scripts/check-ce-embed-height.sh) requires. Deliberately NOT named _fitHost /
       _settleFit: once a page consumes the shared shell, the ce-shell-guard forbids those local names. */
    _fitFallback() {
      const top = this.getBoundingClientRect().top + (Number.isFinite(window.scrollY) ? window.scrollY : 0);
      this.style.minHeight = Math.max(window.innerHeight - top, 0) + 'px';
    }

    /* Minimal inline fallback wiring — installed ONLY when the shared pr-shell import() rejects. Mirrors
       just enough of installFitHost (window resize + visualViewport + a post-mount settle burst) to keep
       the host glued to the window bottom without the shared module; drops the 30s fit self-heal tick to
       stay "minimal" (the CE's own _renderAll tick still keeps content fresh). Sets this._shellCleanup so
       disconnectedCallback tears it down exactly as it would the shared cleanup. */
    _installInlineFallback() {
      const fit = () => this._fitFallback();
      let raf = 0;
      const onResize = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; fit(); }); };
      window.addEventListener('resize', onResize);
      const vv = window.visualViewport || null;
      if (vv) vv.addEventListener('resize', onResize);
      const timers = [150, 500, 1200, 2500].map((ms) => setTimeout(fit, ms));
      fit();
      this._shellCleanup = () => {
        window.removeEventListener('resize', onResize);
        if (vv) vv.removeEventListener('resize', onResize);
        if (raf) cancelAnimationFrame(raf);
        timers.forEach((t) => clearTimeout(t));
      };
    }
    // PR-SHELL-FALLBACK-END

    // ══ PRDIAG ═══════════════════════════════════════════════════════════════════════════════
    /* PRDIAG-1(编排者 2026-08-19 派 · spec 关已过,单号见 PR 正文):真机上开不了 devtools,
       【本注释刻意不写台账 record_id】—— CE 源码整份发 GitHub Pages,注释即公开文本,
       而 `pages-public-ids` 守卫按基线制拦【新增】的 rec/tbl id(我第一版就在这里栽了一次,当场红)。
       所以把 UAT 要读的那几个数搬到屏幕上 —— Ano 带 `?prdiag=1` 访问,【截图即采集】。
       它服务的两条:STU-17a(平板 Refresh stuck-zoom,看 visualViewport.scale)与
       STU-17b(手机 My Courses 卡片不画,看 host rect 与 win 的关系)。

       🔴 这是本 CE 【唯一】读 URL 的地方,是刻意的例外,不是新惯例:
       数据一律走 attribute 是现行契约(ADR-018 族),而本段【不参与任何业务判断】——
       它只读、只画一个 pointer-events:none 的叠层,任何业务分支都不看它。
       编排者 08-19 批 A 案(CE 直读 location)而非 B 案(宿主 attribute 喂):B 更合契约但跨
       Velo 端、要契约冻结、慢一天以上,而这是个只读诊断件。

       fail-closed:值必须【严格全等 "1"】。`prdiag=0/true/abc`、缺失、location 读不到(sandbox
       抛异常)⇒ 一律不渲染、不挂监听 —— 判不出就不显示,绝不"看起来像开了"。

       面板第一行印 `PRDIAG v1` = 自证:截到它 ⇒ 参数到达了 + 跑的是带本段的那一版。
       截不到 ⇒ 参数没到(Wix 吞了 query / 版本没上),现场就能回报,不会把"没数"误报成"数正常"。
       (LOGPROBE-CE #544 的教训是别让开关制造假阴性;这里不同 —— 面板是给人看的,没出现当场可见。)

       删除计划:本段被 `══ PRDIAG ══` 首尾两行夹住,整段删即可;确认删干净 =
       `grep -c PRDIAG custom-element/student-dashboard.js` 为 0。编排者 08-19 裁【留常驻】
       (不带参数时零渲染零监听,以后每次真机 UAT 都能复用),要摘时照上面这条执行。 */
    _prdiagOn() {
      try { return new URLSearchParams(location.search).get('prdiag') === '1'; }
      catch { return false; }   // location 不可读 ⇒ 不显示(fail-closed)
    }
    _prdiagInstall() {
      if (!this._prdiagOn()) return;               // 唯一入口:没显式开就一个字节都不做
      const box = document.createElement('div');
      box.id = 'prdiag';
      /* 内联样式而不是进 <style>:不带参数时连这几行 CSS 都不该存在于渲染树。
         pointer-events:none 是硬要求 —— 17b 要看的正是一张卡片画没画出来,叠层绝不能挡住它或吃掉点击。 */
      box.style.cssText = 'position:fixed;right:6px;bottom:6px;z-index:2147483647;pointer-events:none;'
        + 'background:rgba(17,17,17,.86);color:#fff;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;'
        + 'padding:6px 8px;border-radius:6px;white-space:pre;max-width:78vw;overflow:hidden';
      this.sr.appendChild(box);
      const ua = (navigator.userAgent || '');
      /* 只是 UA 【推断】,不是"Wix 实际发了哪套布局" —— 17a 的模拟/真机矛盾就卡在这一位,
         所以标注清楚它的来源,别让读截图的人把推断当实测。 */
      /* 🔴 顺序是判据的一部分,不是风格:iPad 的 UA 里【同时】含 `Mobile`(…Mobile/15E148),
         所以必须先认平板再认手机 —— 反过来会把 iPad 标成 mobile。这条是本单三端截图当场抓到的:
         第一版就这么写的,而 17a 恰恰是【平板】缺陷,面板把平板印成 mobile 会直接把读截图的人带沟里。 */
      const kind = /iPad|Tablet/i.test(ua) ? 'tablet' : (/Mobi|Android/i.test(ua) ? 'mobile' : 'desktop');
      const paint = () => {
        const r = this.getBoundingClientRect();
        const vv = window.visualViewport;
        const n = (x) => Math.round(x);
        box.textContent = [
          'PRDIAG v1 · ' + new Date().toTimeString().slice(0, 8),
          'win  ' + n(window.innerWidth) + 'x' + n(window.innerHeight) + '  dpr ' + (window.devicePixelRatio || 1),
          'host ' + n(r.width) + 'x' + n(r.height) + '  top ' + n(r.top),
          'minH ' + (this.style.minHeight || '(unset)'),
          'vv   ' + (vv ? vv.scale.toFixed(2) + '  ' + n(vv.width) + 'x' + n(vv.height) + '  off ' + n(vv.offsetTop) : '(none)'),
          'ua   ' + kind + ' · ' + ua.slice(0, 40),
        ].join('\n');
      };
      paint();
      const onVp = () => paint();
      window.addEventListener('resize', onVp);
      const vv = window.visualViewport;
      if (vv) { vv.addEventListener('resize', onVp); vv.addEventListener('scroll', onVp); }
      /* 500ms 节拍:截图那一刻的数才算数。stuck-zoom 这种态可能不派发任何事件,只有轮询看得见。 */
      const tick = setInterval(paint, 500);
      this._prdiagCleanup = () => {
        clearInterval(tick);
        window.removeEventListener('resize', onVp);
        if (vv) { vv.removeEventListener('resize', onVp); vv.removeEventListener('scroll', onVp); }
        box.remove();
      };
    }
    // ══ PRDIAG 结束 ═══════════════════════════════════════════════════════════════════════════

    attributeChangedCallback(name, _o, val) {
      if (!this.sr || val == null) return;   // pre-connect: connectedCallback's initial read consumes it
      this._consume(name, val);
    }

    _consume(name, val, resync) {
      /* D1 两位分工,**不许合成一位**(判据 docs/SPEC-2026-09-29-stu-bridge-first-dispatch-ce.md §四):`_hostSeen` = 弱信号「可以出队了」;
         `_hostAnswered` = 硬证据「宿主真的在听」,只由一条能解析的 pr-result 置真。
         pr-host-ready 只够当弱信号 —— 固定值 `'1'`、SSR 写进 HTML、hydration 同值不触发、首读清单里没有它。
         取代记录 2026-10-15(STU-HOSTREADY-PRECONNECT):「首读清单里没有它」这半句已作废 ——
         清单现在有它(为何非有不可,见 connectedCallback 那段的 🔴 注)。弱信号这个定性不变:
         它仍然只置 _hostSeen,不置 _hostAnswered。 */
      const FRAMES = new Set(['pr-host-ready', 'pr-result']);
      if (FRAMES.has(name)) this._hostSeen = true;
      /* 🔴 出队【不在这里】调(本单自测抓到):原先紧跟在上面 ⇒ 由 pr-result 触发的出队会在
         `_hostAnswered = true` 之前派发、被 D3 判成冷发。判据:**两个位有先后依赖时,消费动作排在后置位的赋值之后。** */
      if (name === 'pr-result' && val) {
        if (!this._pending) return;
        let msg; try { msg = JSON.parse(val); } catch { this._flushRecordingsQueue(); return; }   // r2 nit:_hostSeen 已真就该出队
        /* D1 硬证据:只有【解析成功】才算宿主答过 —— 挪到 JSON.parse 之前 = 非法 JSON 也关掉重发(格 PRRESULT-MUST-PARSE)。 */
        this._hostAnswered = true;
        this._flushRecordingsQueue();   // 置完硬证据再出队(见上面那段顺序疤)
        const acked = [];
        for (const r of (msg.results || [])) {
          const slot = this._pending.get(r.reqId);
          if (!slot) continue;               // already handled → idempotent skip
          clearTimeout(slot.timer); this._pending.delete(r.reqId); acked.push(r.reqId);
          if (r.ok) {
            /* #162 envelope unwrap. The backend's webMethods answer with { ok, code, message, step? };
               the bridge wraps that in { reqId, ok, data }. Those two `ok`s are NOT the same thing — the
               bridge one only says "the call came back", the inner one says "the operation succeeded". An
               adapter that just checks "did the webMethod throw?" forwards a FAILURE as bridge-ok:true with
               the failure envelope in `data`; taking that at face value would render an empty happy path
               (a receipt with no id, a week with no lessons). So: data.ok === false is a failure, full stop.
               Payloads with NO `ok` key are legacy successes and pass through untouched. */
            const d = r.data;
            if (d && typeof d === 'object' && d.ok === false) {
              slot.reject(envelopeError(d));
            } else { slot.resolve(d); }
          } else {
            // preserve a structured reason if the host sends one (e.g. gate FORBIDDEN + reason COURSE_ENDED).
            // tolerant of both shapes: error as a string (+ sibling reason) OR error as { code, reason }.
            const e = new Error((r.error && r.error.code) || r.error || 'Bridge error');
            // CT-041:只认【自有】【布尔】。自有那半【从真缝到不了】(回包是 JSON 属性,带不进原型),所以没格钉它,留着只为与 velo#1608 r1 同口径;布尔那半有格(BRIDGE-RETRYABLE-NONBOOL-NOT-TRUSTED)。
            const rtry = (r.error && typeof r.error === 'object' && Object.prototype.hasOwnProperty.call(r.error, 'retryable')) ? r.error.retryable : undefined;
            if (typeof rtry === 'boolean') e.retryable = rtry;
            const reason = r.reason || (r.error && r.error.reason);
            if (reason) e.reason = String(reason);
            if (r.step) e.step = String(r.step);
            slot.reject(e);
          }
        }
        if (acked.length) this.dispatchEvent(new CustomEvent('pr-ack', { detail: { reqIds: acked }, bubbles: true, composed: true }));
        return;
      }
      if (name === 'snapshot' && val) {
        let p; try { p = JSON.parse(val); } catch { return; }   // malformed → keep previous state
        /* STU-NULLSNAP-GUARD(2026-11-06,规格 docs/SPEC-STU-NULLSNAP-GUARD-r0.md):解析出来不是
           普通对象(`"null"` / 数组 / 数字 / 字符串 / 布尔)⇒ 走与坏 JSON **逐字同一条**的出口。
           🔴 位置承重:必须排在 `takeClockSample` 与下面那两行清结论**之前**(1928 合入后多了前者;规格 D1)。放在后面等于仍然先把上一条「取数失败 /
              还在同步」擦掉再退出 —— 屏上既没有错误也没有内容,比原地抛更坏。
           🔴 为什么不是「多此一举」:宿主那一步是 setAttribute('snapshot', JSON.stringify(回包)),
              回包为 null 时恰好产出字面 "null",不需要任何人犯错;而下一行 p.bound 对 null 当场抛,
              SSR 那条路(connectedCallback 的补喂循环)会连 pr-error / pr-result 都不再消费、
              循环之后的 _route / _tick / _renderAll / M1 壳层整段不执行 ⇒ 页面停在空壳。
           判据与 CT-041 重取那条(_resyncSnapshot 里的 `!d || typeof d !== 'object' || Array.isArray(d)`)
           **语义同形**(此处写成 `p === null` 是因为规格 D1 就这么定的,`!p` 会把空串一起吃掉),
           不自创第二套判据。 */
        if (p === null || typeof p !== 'object' || Array.isArray(p)) return;
        takeClockSample(p);   // JOIN-SERVER-CLOCK C2:SSR / hydration / CT-041 重取三份都从这里过
        this.S.error = null;   // a real snapshot arrived → clear any prior load error (P4)
        this.S.errRetry = null;   // STU-SYNC-RETRY:数据真的来了 ⇒ 「还在同步」这个结论作废,和 S.error 同生命周期
        // linkage: the host bridge sets snapshot.bound from getStudentHomeSnapshot.bound;
        // false = authed member not linked to a student record → unbound gate
        // fail-closed:snapshot 到了而 bound 非 boolean ⇒ 当【未绑定】(理由见 spec 用例 fail-closed·bound)
        this.S.cfg.bound = (typeof p.bound === 'boolean') ? p.bound : false;
        // home half
        this.S.data = normalize(p); this.S.fed = true; this.S.repPage = 1;
        /* SD-WATCHDOG:有效 snapshot ⇒ 拆表;迟到也算(撤销超时结论)。🔴 D7 把拆表改成【有条件】
           并挪到 `S.fed = true` 之后:无条件拆会把 D7 那张表拆掉且之后再无装表点;留在原位则 `_loading()` 恒真。
           「撤销超时结论」那一半无条件保留 —— 迟到的数据必须胜过超时结论。 */
        if (this.S.timedOut) this.S.timedOut = false;
        if (!this._watchNeeded()) this._clearLoadWatch();
        // care half — { student, tickets } feeds the care renderers
        this._sample = false; this._snapGen++; this._applySnapshot(p, resync);   // VERDICT-GEN:代际前进(真快照 = 一条权威结论)—— 在此之前发出的重取,其【失败】结论已过期
        if (this.sr) this._renderAll();
        return;
      }
      /* 宿主就绪:两个等价信号,谁先到算谁。
         ① pr-host-ready —— 宿主 $w.onReady 里喂的空属性;
         ② pr-config 到达 —— 既有契约。宿主(#296 之后)先绑 pr-call 监听器再设 pr-config,
            所以它到了就蕴含"宿主已在监听";而且它能覆盖【宿主早于 CE upgrade 就绪】那种错过。
         🔴 2026-09-29 STU-BRIDGE-FIRST-DISPATCH:**闸已接线,判据 = 宿主回过帧**(见 `_consume` 顶部 D1 头注)。
         这段原写「只记状态、不改行为(完整握手在后续 PR)」——「后续 PR」就是本单,那句已作废。
         ⚠️ `_hostReady` / `data-host-ready-via` 这一对**留着不动**:它是跨仓合并顺序的留痕(#283),
            与 D1 的两位是两件事 —— 别看到「都在讲宿主就绪」就合并它们(`pr-config` 也会置 `_hostReady`,
            而 D1 的两位都不吃 `pr-config`)。 */
      if (name === 'pr-host-ready' || name === 'pr-config') {
        if (!this._hostReady) {
          this._hostReady = true;
          this.setAttribute('data-host-ready-via', name);   // 留痕,不上屏
        }
        if (name === 'pr-host-ready') { this._flushRecordingsQueue(); return; }   // 空属性;出队在这里
      }
      if (name === 'pr-config' && val) {
        let c; try { c = JSON.parse(val); } catch { return; }
        this.S.cfg = Object.assign({}, this.S.cfg, c);
        /* SD-WATCHDOG 装表点。🔴 刻意放在【`if (c.authed === true)` 之外】——
           那个 `=== true` 是既有逻辑(管 IS_MOCK/persona 清理),而 `_loading()` 判 authed 用的是
           **truthy**。把装表放进那个块里,`authed:'true'`/`1`/`{}` 这类毒值就会进加载态却没有看门狗
           = 裸露的永久骨架(2026-08-13 实测踩到:我先改了 _armLoadWatch 内部的门,红照旧,
           因为**门再对、调用点不可达也没用**)。装不装由 _armLoadWatch 自己的门决定,它与 _loading 同源。
           必须在上面这行 Object.assign 之后:它读的是合并【后】的 cfg.authed。 */
        this._armLoadWatch();
        if (c.authed === true) {
          this.IS_MOCK = false;
          // drop the built-in mock persona the moment we authenticate — an authed
          // user (loading OR unbound-partial) must never see fabricated Home data
          if (!this.S.fed) this.S.data = normalize({});
          if (this._sample) {   // live now: drop sample persona, wait for the real snapshot
            this._sample = false; this._snapshot = null; this._snapshotSeen = false; this._tickets = []; this._tkReal = false; this._tkFail = false;
          }
          /* MOCK-DERIVED-STATE(机器可读清单,守卫 tests/arch/mock-state-clear.test.js 在看):
             _recState _recs _recTrunc _recFilter _recGen _recQueued _hostSilent
             ⚠️ 上面那份清单是【手工维护】的,而 #231 加录像缓存时就漏了 —— 于是 authed 学生
             会一直看着 mockMyRecordings 造的三条【别人的课程记录】,而 Home/tickets/snapshot 都被
             正确清掉了(注释里那条「must never see fabricated data」是代码自己声明的规则,
             本 bug 属于违反它,不是设计取舍)。
             这里把录像状态一并清掉;而「下一个人还会忘」这件事由守卫治:它断言 _rec* 族的每个字段
             都必须出现在本块里,新增一个没清的就红。 */
          this._recState = 'idle'; this._recs = []; this._recTrunc = false; this._recDropped = 0;
          this._recFilter = { subject: '', days: '' };
          /* 队列位与「宿主沉默」结论也是 mock 期派生态 —— mock-state-clear 守卫当场抓到 `_recQueued` 漏清:
             留着它会让出队派发的是【上一个身份】的那一发。 */
          this._recQueued = false; this._hostSilent = false;
          /* D6 —— **清字段还不够,必须【换代】**:还在飞的 mock 一回来照样把状态写成 ok(谁后到谁赢)。
             ⚠️ 字面刻意用 `_recGen + 1` 而不是 `++`:与 D5 派发处不同形,两个变异锚各自唯一。 */
          this._recGen = this._recGen + 1;
          /* ⚠️ 清状态还不够:实测(2026-07-30)清完后 _recState/_recs 都对了,但【旧 DOM 还挂着 4 个
             mock 录像按钮】—— 紧随其后的 _renderAll() 那条路径没有重画 Resources,于是
             _ensureRecordings 也不会被再调,mock 按钮就那么留在屏幕上。
             所以显式重画一次:它会走 _ensureRecordings 的 idle 分支,向真桥重新取数。 */
          if (this.sr) this._renderResources();
        }
        if (this.sr) {
          this._renderAll();
          if (c.section && SECTIONS.includes(String(c.section))) this.show(String(c.section), null, { scroll: false });
        }
        return;
      }
      if (name === 'pr-denied' && val) {
        this.S.denied = String(val);
        this._settleLoadWatch();   // SD-WATCHDOG:明确结论到了(既有语义优先,看门狗不抢)
        if (this.sr) this._renderAll();
        return;
      }
      /* SD-WATCHDOG:窗口值可由宿主覆盖(默认 10s)。改了就按新值重装 —— 否则宿主
         「先设 pr-config 再设窗口」的顺序下,新值要等到下一次装表才生效(测试里正是这个顺序)。
         畸形值不在这里拒:parseWatchMs 回落默认并照常装表(拆掉才是那个缺陷态)。 */
      if (name === 'loading-timeout-ms') {
        if (this.S.cfg.authed && !this.S.fed && !this.S.denied && !this.S.error) this._armLoadWatch();   // truthy:与 _loading 同源,见 _armLoadWatch 头注
        return;
      }
      // P4: an explicit load ERROR (ok:false from the host adapter, e.g. INTERNAL) is NOT the same as
      // unbound. The host sets pr-error on a failed snapshot fetch → the CE shows a distinct error state
      // (refresh), never the enrolment empty state. Empty string clears it. bound:false stays the ONLY
      // trigger for the unbound gate.
      if (name === 'pr-error') {
        /* STU-SYNC-RETRY:本属性【一行未动】。CT-041:首屏收到任何 pr-error 只当「没取到」,
           **不解释码名** —— 它是裸字符串,装不下 retryable,想从它身上读出「可重试」
           只能靠猜码名,而判据不认码名。可重试那条腿只经 `_consumeSnapshotError()` 进来。 */
        this.S.error = val ? String(val) : null; this._snapGen++;   // VERDICT-GEN:宿主改写本属性(含空串 = 清除)也是一条更新的权威结论 ⇒ 前进代际,让在飞重取的失败结论过期
        this.S.errRetry = null;   // 裸串永远不是可重试结论:判不出就退既有错误卡,不猜
        /* SD-WATCHDOG:宿主明确报错 ⇒ 拆表(它的结论优先,看门狗不抢)。
           空串是【清除】信号(既有毒值用例钉着这条):清掉 error 后如果数据仍未到,
           得把看门狗重新装上 —— 否则一次 pr-error='' 就永久卸掉了安全网。 */
        if (this.S.error) this._settleLoadWatch();
        else if (this.S.cfg.authed && !this.S.fed && !this.S.denied) this._armLoadWatch();   // 同上:truthy
        if (this.sr) this._renderAll();
        if (this.S.error) this._resyncSnapshot(true);   // CT-041 c:自动重取【至多一次】,之后只由用户点按
      }
    }

    /* fire-and-forget action notification (ack handled via pr-result; errors are
       non-fatal by design — the user-facing action already happened) */
    _call(method, payload) { this._bridgeCall(method, payload).catch(() => {}); }

    /* REC-01/03 (SPEC §3): watch a lesson recording. Authorised URL fetched server-side over the bridge
       (getLessonRecordingUrl(sessionUuid) — member-gated: Activated + allocated, or @purpleruler.com QA).

       REC-03 real-device終結 (MJ approved 2026-07-23) — earlier versions opened a NEW TAB (about:blank) in
       the gesture and tried to steer it once the URL arrived. On the real Wix page (incl. Incognito / COOP
       same-origin) that popup could never receive our navigation OR our doc.write, so it sat BLANK — MJ never
       saw even a "Loading" word. Root of that whole failure class: opening a window we then have to drive
       across an async gap + a possible cross-origin/COOP boundary. So we STOP opening a window entirely.

       New flow — CANNOT strand the user on a blank window because there is NO window to strand:
         1. Show an in-DASHBOARD "Opening…" state (disable the tapped button + a dashboard toast). Always
            visible, in a context we fully control — no popup, no COOP, no cross-origin.
         2. await getLessonRecordingUrl, raced against a 15s hard timeout.
         3. On success → play it IN PAGE: _recPlay() mounts the player into #recDlg and showModal()s it.
            (REC-1, SPEC 2026-08-03 §③ 修订 — supersedes the 07-23 "navigate the current tab" step below.
            Rationale is anti-forwarding, not popup mechanics: the browser never visits the recording URL, so
            there is no address bar to copy out of. The 07-23 lesson still holds and is why this is a
            <dialog> and not a window — a dialog needs no cross-window handle, so COOP cannot strand it.)
         4. On empty URL / bridge error / timeout → restore the button + a clear dashboard message. Backend
            error codes (FORBIDDEN / EXPIRED / NOT_LOGGED_IN) keep their friendly copy (REC-01 semantics)
            and the dialog does NOT open — a rejection must never look like a player that failed to load.
       Both entries (Home rows, Resources "Lesson recordings", week-grid icon) call this one function. */
    _openRecording(sid, btn) {
      sid = (sid || '').trim();
      if (!sid) return;
      if (btn && btn.disabled) return;                 // ignore double-taps while a fetch is in flight
      let restore = null;
      if (btn) {
        const prevHTML = btn.innerHTML;
        btn.disabled = true; btn.setAttribute('aria-busy', 'true');
        if (/recording|watch/i.test(btn.textContent || '')) btn.innerHTML = 'Opening…';   // text buttons only
        restore = () => { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = prevHTML; };
      }
      this._recBusy('Opening your recording…');
      let settled = false;
      const fail = (code) => { if (settled) return; settled = true; clearTimeout(timer); if (restore) restore(); this._recError(code); };
      // 20s ceiling — the backend's FIRST call can cold-start past 15s (verified real-device, MJ 2026-07-23);
      // once warm it returns sub-second. Balanced so a cold start isn't mis-flagged, yet the button can't stick.
      const timer = setTimeout(() => fail('TIMEOUT'), 20000);
      this._api.getLessonRecordingUrl({ sessionUuid: sid }).then((res) => {
        if (settled) return;
        const url = res && typeof res.url === 'string' ? res.url.trim() : '';
        if (!url) { fail('INTERNAL'); return; }
        settled = true; clearTimeout(timer);
        // SUCCESS. Clear the in-dashboard "Opening…" state EXPLICITLY first — do NOT rely on the navigation to
        // carry the page away (in the Wix embed a same-context nav may not move the top page, leaving the
        // button stuck + toast hanging — the exact bug MJ saw). Then open the recording at the TOP level
        // (window.open('_top'), the same path the account/exit links use) so it fills the whole browser tab,
        // leaving the dashboard — not just the embedded CE frame.
        if (restore) restore();
        this._recHide();
        this._recPlay(url);
        // gate rejections may carry a structured error.reason (e.g. COURSE_ENDED) — prefer it so the toast
        // shows the specific human copy; fall back to the bare code (FORBIDDEN/EXPIRED/…) for compatibility.
      }).catch((err) => fail((err && err.reason) || (err && err.message) || 'INTERNAL'));
    }

    /* REC-1: play an authorised recording URL inside the page (ADR-013 <dialog>).
       The URL is held in a closure-ish instance field ONLY so the "open in a new tab" escape hatch can
       reuse it; it is dropped on close together with the player. Nothing writes it to the DOM as text,
       to an attribute we render, or to the address bar. */
    _recPlay(url) {
      const dlg = this.$('recDlg');
      if (!dlg || !this._recMount(url)) {          // no dialog / no player → say so rather than silently doing nothing
        this._recError('INTERNAL');
        return;
      }
      // 刻意【不】把 url 存到实例上。它是一条永久有效的链,唯一该持有它的是下面那个 iframe 的 src。
      if (!dlg.open) dlg.showModal();
    }
    /* 装配点 —— 本函数是「载体」的唯一出处。**iframe 已定案**(2026-08-03 SD-V2-Velo 实测 +
       Lessonspace 官方文档,编排者定谳):playback 的 room.sh 页【无 X-Frame-Options、无 CSP
       frame-ancestors】⇒ 可嵌;且 URL【无签名无时效】⇒ 不需要任何「快过期了重取」的逻辑,
       拿到就能一直播。
       ⇒ 所以本代码路径不再是待定态。真要换回 <video> 只有一种情形:端点改成直接返回媒体文件
       (那时其余全链——显隐门/桥/错误码/关闭清理/出口——仍然一个字都不用动)。
       用 DOM API 而不是 innerHTML 拼串:URL 是外部数据,不进 HTML 解析器就没有属性逃逸这回事
       (也就绕开了 template-shape-gate 那道裸插值门 —— 不是为了绕守卫,是守卫想要的就是这个)。
       返回值 = 是否装配成功,让 _recPlay 能对失败做出可见反应,而不是开一个空黑框。 */
    _recMount(url) {
      const stage = this.$('recStage');
      if (!stage || !url) return false;
      stage.textContent = '';                      // 清掉上一次的播放器(不复用节点:换课要换 src,新节点最干净)
      const f = document.createElement('iframe');
      f.id = 'recFrame';
      f.title = 'Lesson recording player';
      f.setAttribute('allowfullscreen', '');
      f.setAttribute('allow', 'fullscreen; autoplay; encrypted-media');
      f.src = url;
      stage.appendChild(f);
      return true;
    }
    /* 关闭 = 停播。拆掉播放器节点(不是只清 src)——一个 src='' 的 iframe 仍会
       在 DOM 里留着 about:blank,而学生的期待是「关了就没了」。
       节点一拆,那条 URL 在本页就再无副本(实例上不留、地址栏没上过、历史里没有)。 */
    _recStop() {
      const stage = this.$('recStage');
      if (stage) stage.textContent = '';
    }
    // in-dashboard "opening…" notice. Normally cleared explicitly — _recHide() on success, _recError() on
    // failure — but it ALSO carries a 30s safety auto-hide so this busy line can NEVER hang forever (belt &
    // suspenders for the embed, where a navigation might silently no-op). 30s sits above the 20s fail ceiling
    // so it never races the timeout path (which clears this timer and shows its own message first).
    /* 一条留痕 = 一个 .rtrow(文案 · 可选出口 · 自己的 ✕)。busy 是过渡态、随时让位;失败那些【只增不覆盖】
       (gate r1 ② 判死「后到静默吃掉先到」),同文案不堆重复行。🔴 出口 href 来自快照 = 外部数据进 DOM 属性,
       esc 防不住 javascript: 这类 scheme ⇒ 另加白名单只认 http(s),其余丢掉出口(fail-closed)。
       🔴 ✕ 必须是 SVG,**不许用文本字符**(我为省 1 行写过 &times;)—— 它会进 innerText,而三条既有 REC
       用例是 toHaveText【全等】断言 #recToast 全文,当场红三条(:1346/:1473/:1482)。省 1 行不值。 */
    _recRow(msg, act, kind) {
      const t = this.$('recToast'); if (!t) return null;
      const b = t.querySelector('.rtrow[data-k="busy"]'); if (b) b.remove();
      if (kind !== 'busy') for (const r of t.querySelectorAll('.rtrow')) if (r.dataset.msg === msg) return t;
      const href = act && typeof act.href === 'string' && /^https?:\/\//i.test(act.href) ? act.href : '';
      const link = href ? `<a class="act" target="_blank" rel="noopener" href="${esc(href)}">${esc(act.label || 'Open')}</a>` : '';
      t.insertAdjacentHTML('beforeend', `<div class="rtrow" data-k="${esc(kind || 'err')}" data-msg="${esc(msg)}">`
        + `<span class="tx">${esc(msg)}</span>${link}`
        + `<button type="button" class="tx-x" aria-label="Dismiss" data-rx="1"><svg class="pr2-icon"><use href="#i-x"/></svg></button></div>`);
      t.hidden = false;
      return t;
    }
    _recBusy(msg) {
      clearTimeout(this._recToastT);
      const t = this._recRow(msg, null, 'busy'); if (!t) return;
      this._recToastT = setTimeout(() => { const b = t.querySelector('.rtrow[data-k="busy"]'); if (b) b.remove(); if (!t.querySelector('.rtrow')) t.hidden = true; }, 30000);
    }
    /* STU-SILENT:【常驻】通知,🔴 故意没有自动隐藏。忙态留 30s 是对的(过渡态,本该被结论替换);失败是
       【结论】,不该自己蒸发。原实现忙态 30s / 错误 6s **时长倒挂** ⇒ 学生回头「打不开」已经没了。 */
    _recNote(msg, act) { clearTimeout(this._recToastT); this._recToastT = null; this._recRow(msg, act, 'err'); }
    _recHide() {
      const t = this.$('recToast'); if (!t) return;
      clearTimeout(this._recToastT);
      t.replaceChildren(); t.hidden = true;
    }
    _recError(code) {
      const map = {
        EXPIRED: `Recordings are kept for ${REC_WINDOW_LABEL} — this one has expired`,
        NOT_LOGGED_IN: 'Please sign in to watch this recording.',
        FORBIDDEN: 'This recording isn’t available on your account.',   // bare FORBIDDEN (no reason) — unchanged
        COURSE_ENDED: 'This course has ended — please contact your school if you need the recording.',
        TIMEOUT: 'This is taking longer than usual — please try again in a moment.',
      };
      this._recNote(map[code] || 'We couldn’t open this recording just now — please try again.');
    }

    /* STU-SILENT:开外部窗口的**唯一**出口。返回 true 只在「真的开了」时成立。
       🔴 **别加 `noopener`**:带它时成功也返回 null ⇒ 判据恒 false ⇒ 每次正常 Join 都被判成「被拦」。改本
       函数前先跑 `student-dashboard-ce.spec.js:2013`(真 open + popup;stub 用例对此零区分力)。 */
    _openExternal(url) {
      let w = null; try { w = window.open(url, '_blank'); } catch (_) { return false; }
      if (!w) return false;                          // null = 被拦(此时才是真的被拦)
      try { w.opener = null; } catch (_) { /* 跨源:浏览器已隔离,不需要我们切 */ }  return true;
    }

    /* hard block: access denied (not signed in) → full lockout, no sections. */
    _gated() { return !!this.S.denied; }
    /* partial block: authed member with no linked student record (backend bound:false).
       Learning data can't load, but Support (incl. the Safeguarding disclosure form)
       MUST stay reachable — the backend accepts unbound safeguarding submissions. */
    _unbound() { return !!(this.S.cfg.authed && this.S.cfg.bound === false); }
    /* hard block: the host reported a load error (ok:false) — a distinct state from unbound (P4). */
    _error() { return !!this.S.error; }
    /* STU-SYNC-RETRY(E3/E4):第三种失败出口 —— 「绑定还在同步」。与未绑定门【严格互斥】:
       `bound === false` 仍是未绑定门的唯一触发器,本件加的是第三条腿、不是第三个触发器;
       渲染里它排在错误卡与未绑定卡【之前】,所以两态同时为真时不会把「稍后会好」说成「你没报名」。 */
    _retryable() { return !!this.S.errRetry; }
    /* STU-SYNC-RETRY(E1/E2)· 🔴 本单【唯一的接通缝】,吃一个桥回包的 error 信封;生产路上今天
       没有调用点(Velo 先合桥路由、CE 后接)。接通方式 = CT-041:首屏收到任何 pr-error 只当
       「没取到」、不解释码名,随即经桥调一次 getStudentHomeSnapshot,自动重取至多一次,之后只由
       用户点按。那一位走桥回包,属性面一行不动(快照失败路上宿主只设裸串,retryable 在桥上被丢)。
       判据是 `retryable` 这个【布尔】不是码名:码名会新增会改,认码名等于每个新码都要改一次 CE。
       🔴 严格 `=== true`:'true' / 1 / {} / 缺键都不算可重试,退既有错误卡 —— 判不出时不给重试
       出口(给错了会让学生反复点一个不会好的按钮);**新 CE 遇旧后端**正好落这一支。 */
    /* CT-041 b/c · E7 重取出口。`auto` = 首屏那一次,**整个生命周期只许一次**(`_resyncAuto` 不随轮号重置,
       否则后端持续报错时 CE 自己打自己);用户点按走同一条路、不受该位限制。
       🔴 **不把 reject 的 Error 实例喂进 `_consumeSnapshotError`**(编排者 2026-10-06 裁(甲)):桥层把失败做成
       `new Error(code)` ⇒ `Error.message` 就是码名,文案判据会把码名印上屏。只另造 `{ code, retryable }`,
       **不带 message** —— 该路由本来也不给 message,屏上该出的是冻结那句兜底文案。 */
    /* `quiet` = 后台自发那一发(NO.7901 到点 / 回前台)。🔴 r1 blocking:原两个调用方都只在页面【已是错误态】时调它,「reject ⇒ 置 S.error ⇒ 整屏错误卡」才一直无害;本单第一次用在健康页面上,一次抖动就会把好看板换成错误卡 ⇒ 规格 §四 R4 要求静默。判例:复用既有出口前先问「它的失败语义在我这个新场景下还成立吗」。 */
    _resyncSnapshot(auto, quiet) {
      const genAtDispatch = this._snapGen; if (auto) { if (this._resyncAuto) return; this._resyncAuto = true; }   // RESYNC-GEN:先取发出那刻的代际(提前 return 时用不到它),回包晚到时拿它判过期
      this._api.getStudentHomeSnapshot().then((d) => {
        if (!d || typeof d !== 'object' || Array.isArray(d)) return;   // 形状判不出 ⇒ 整条丢弃,留上一个结论
        this.S.error = null; this.S.errRetry = null;
        this._consume('snapshot', JSON.stringify(d), true);   // 复用首屏消费路,resync=true 走 CT-041 d
      }).catch((e) => {
        if (this._snapGen !== genAtDispatch) return;   // VERDICT-GEN:期间来过更新的结论 ⇒ 本发的失败结论过期,不许覆盖回去
        if (quiet) return;                             // R4:后台重取失败 ⇒ 留上一个结论,屏上维持现状(不置 S.error)
        this._consumeSnapshotError({ code: e && e.message, retryable: e && e.retryable });
      });
    }
    /* NO.7901 原地重取(SPEC-FB-ENTRY-REFETCH r0 · R1/R2/R4):`feedbackEligible` 是取快照那刻算的布尔,30 秒定时器只重画不重取 ⇒ 页面开着的学生下课后仍是旧 false。🔴 只补【何时再问一次后端】,四处入口判据不放宽。R1 边界取开课与下课两个 —— 第二例只有开课那个会跨过(Join 另开窗、不触发 R2)。 */
    _fbRefetch() {
      /* 前置门(r1 nit):只有【已拿到真快照、且不在错误 / 拒绝态】的健康页面才自发重取 —— 还在等宿主推快照时回前台会白发一次 bridgeCall,mock 下还会吃一份 SAMPLE。 */
      if (!this.S.fed || this.S.error || this.S.denied) return;
      this._fbLastRefetch = Date.now();
      this._resyncSnapshot(false, true);   // auto=false 不碰首屏一次性路;quiet=true 失败只留痕、不换错误卡
    }
    _fbEdgeRefetch(now) {   // R1:上次判定 < 边界 ≤ 现在 ⇒ 刚跨过
      const nowMs = now.getTime(); if (!Number.isFinite(nowMs)) return;
      const prev = Number.isFinite(this._fbEdgePrev) ? this._fbEdgePrev : nowMs; this._fbEdgePrev = nowMs;   // 第一次判定没有「上一次」⇒ 窗口为空 ⇒ 不触发
      const D = this.S && this.S.data; const ls = (D && D.schedule && Array.isArray(D.schedule.lessons)) ? D.schedule.lessons : [];
      for (const l of ls) {
        if (!l || l.status === 'cancelled') continue;
        const s = startInstant(l), e = endInstant(l);
        if (!Number.isFinite(s) || !Number.isFinite(e)) continue;   /* 🔴 显式冗余(下游 NaN 比较已挡住,刀 V5 MISS 实测)但别删:fail-closed 要在明面上 */
        for (const t of [s, e]) {
          if (!(prev < t && t <= nowMs)) continue;   /* 🔴 不需要幂等集:`_fbEdgePrev` 单调前移 ⇒ 窗口两两不相交(第一版 `_fbEdgeSeen` 被刀 V3 照出是死代码,已删) */
          this._fbRefetch();
          return;   // 一轮至多一次:跨过多个边界也只要一份最新快照
        }
      }
    }
    _fbVisRefetch() {   // R2:回到前台。节流只防「切来切去把后端打爆」,不参与显隐判据。
      const nowMs = Date.now();
      if (nowMs - this._fbLastRefetch < FB_REFETCH_MIN_MS) return;
      this._fbRefetch();
    }
    _consumeSnapshotError(raw) {
      const e = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
      const retryable = e.retryable === true;
      this.S.errRetry = retryable ? e : null;
      this.S.error = String(e.code || 'INTERNAL');
      this._settleLoadWatch();
      if (this.sr) this._renderAll();
    }
    /* 一次点击 = 一轮 = 一个请求号(#1384 逐字:同号重发是同一个请求,结局相同,不按派发次数加一)。
       🔴 不是 location.reload():既有错误卡的动作是重载整页,本态要的是【原地重取】——
       重载把页面状态全丢掉,而「还在同步」重载也不会更快好。E7(真的向宿主发一发)不在本单,
       本单动作 = 清结论 + 重装看门狗 ⇒ 屏回加载态等宿主重推,且不会变成永久骨架。 */
    _retrySync() {
      this._syncRound = this._syncRound + 1;
      const reqId = this._syncRound;
      this._lastSyncReq = reqId;   // 同轮自动重发复用此号(接通单读它,不再 ++)
      this.S.errRetry = null; this.S.error = null;
      if (this.S.cfg.authed && !this.S.fed) { this.S.timedOut = false; this._armLoadWatch(); }
      if (this.sr) this._renderAll();
      this._resyncSnapshot();   // CT-041 c:用户点按不受「至多一次」限制
    }
    /* soft block: authed, real snapshot not here yet, and NOT unbound → transient
       loading screen; never the offline mock persona.
       SD-WATCHDOG(2026-08-13):加 `!timedOut` —— 看门狗一响,加载态就不再是「过渡」了,
       它必须让位给可重试的失败卡,否则骨架仍会赢(它在 _renderGate 里排在前面)。 */
    _loading() { return !!(this.S.cfg.authed && !this.S.fed && !this._gated() && !this._error() && !this._unbound() && !this.S.timedOut); }
    /* SD-WATCHDOG:宿主一次数据都没喂过来(见 _armLoadWatch)。屏幕上与 _error() 同一张卡,
       但内部状态刻意分开 —— 「宿主明确报错」查后端、「宿主什么都没说」查宿主有没有跑,
       两者修法不同,压成一句话就是 WP4-403 同一现象坏三次的病根(rules/verification.md §13)。 */
    _timedOut() { return this.S.timedOut === true; }
    /* SD-WATCHDOG 装/拆。幂等:装之前先拆,所以宿主重复喂 pr-config 不会堆出两个 timer。
       🔴 拆表的 fail 方向是【装上】不是【拆掉】—— 拆掉才回到「永久骨架」那个缺陷态,
       所以畸形的 loading-timeout-ms 一律回落默认并【照常装表】(spec §④ 第 1 行的理由)。 */
    _clearLoadWatch() { if (this._loadWatchT) { clearTimeout(this._loadWatchT); this._loadWatchT = null; } }
    _armLoadWatch() {
      this._clearLoadWatch();
      /* 🔴 门必须与 `_loading()` 用【同一个】authed 判据(两处都是 truthy,不是 === true)。
         2026-08-13 实现期实测踩到:我原先写 `!== true`,而 `_loading()` 吃 truthy ⇒
         `authed:'true'` / `1` / `{}` 这类毒值会【进入加载态却没有看门狗】= 裸露的永久骨架,
         与本单存在的目的直接矛盾。判据一般化:**看门狗的覆盖面必须 ⊇ 加载态的触发面**,
         否则总会剩下一支没人看守的 loading。spec §③ A5 与坏输入表第 3 行据此已订正。 */
      if (!this.S.cfg.authed) return;                                // 未登录(缺失/false)= mock/gated 态,不是加载故障
      /* 🔴 `_unbound()` 必须在门里(gate #729 r1 ① 判死,用例 P12)。
         `pr-config` 带 `bound:false`(无 snapshot)是未绑定门的一条【正式上屏路】——
         原实现在这条路上反而重新装表 ⇒ 窗口过后未绑定门被超时卡覆盖,
         **恰好违反本单自己反复引的疤纪律**(`:2405-2408`:bound:false 是未绑定门的唯一触发器,
         绝不导向别的)。未绑定是【终态】不是加载中,没有什么要看守。
         ⚠️ 态C 当时没抓到它,因为态C 用默认 10s 窗口、断言在 10 秒内就过了 —— 阳性对照
         用默认参数时可能正好落在缺陷显形之前。 */
      /* 🔴 未绑定是【终态】,所以不只是「不装表」,还要**撤销任何已经落下的超时结论**
         (gate #729 r2 判死项 · 用例 P16)。r2 我在这里只写了 `return` —— 早退只保证
         「不往前做」,不保证「把做过的收回」:于是「先超时、后 bound:false」的时序里,
         迟到的未绑定门被旧的超时卡压住(渲染里 `_timedOut()` 排在 `_unbound()` 前面)。
         ⇒ 判据一般化:**给一个状态加早退时,要问它是否也该撤销先前已落下的结论。**
         ⚠️ 修在这里而不是只修 pr-config 那个调用点(gate 给的方向是后者):`_armLoadWatch`
         有三个调用点(pr-config / loading-timeout-ms / pr-error 清空),后两个同样会在未绑定态被调到,
         只修 pr-config 会留下同形的两条缝。一处修,覆盖全部。
         ⚠️ 复用 `_settleLoadWatch()` 而不是就地写 `timedOut = false` —— 同一条判据只许有一处实现。
         ⚠️ 渲染优先级(`_timedOut()` 在 `_unbound()` 之前)【没有改】:结论清掉后两者不会同时为真,
         所以那个顺序此刻是无害的。若将来出现别的路径让两者同时为真,再回来考虑调顺序。 */
      if (this._unbound()) { this._settleLoadWatch(); return; }
      /* D7:门从「`_loading()` 同源」扩到「或有入队待发」—— D2 掐掉了「靠桥超时兜底」那条路。
         🔴 复用**同一个** timer 与同一个 `_loadWatchMs`:不新造计时器、不新增第二个窗口常量。 */
      if (!this._watchNeeded()) return;                              // 已有结论且无入队待发 ⇒ 没什么要看守的
      /* 存一份解析结果:①供用例断言【上界判断真有牙】(gate r1 ② —— `1e9` 只咬正则,
         咬不到数值上界;纯数字超上限如 '3600001' 才咬得到)②失败时能从内部状态说出用的是哪个窗口。 */
      this._loadWatchMs = parseWatchMs(this.getAttribute('loading-timeout-ms'));
      this._loadWatchT = setTimeout(() => {
        this._loadWatchT = null;
        // 窗口期内已解决 ⇒ 不翻案。`_unbound()` 同门里那条:未绑定门到了就不许被超时卡改写。
        if (this.S.denied || this.S.error || this._unbound()) return;
        /* D7 两支结论,**一个 timer**:`S.fed===true` ⇒ 只置 `_hostSilent`、只重画录像块;为假 ⇒ 走既有整屏结论。
           🔴 绝不许复用 `S.timedOut`:它会让 `_renderAll()` 早返回、把一格故障升级成整页故障。 */
        if (this.S.fed === true) {
          if (this._recQueued !== true) return;
          this._hostSilent = true;
          if (this.sr) { this._renderResources(); }   // 写法与 :2587 那句刻意不同形:V13 的锚要唯一
          return;
        }
        this.S.timedOut = true;
        if (this.sr) this._renderAll();
      }, this._loadWatchMs);
    }
    /* D7 装表判据。两条早返回,刻意不写成一个 `||` 表达式:变异要能逐条注入(V14 打第二条)。 */
    _watchNeeded() {
      if (this._loading()) return true;
      return this._recQueued === true;
    }
    /* 真数据/明确结论到达 ⇒ 拆表并撤销超时结论。迟到的数据【胜过】超时结论,
       否则学生会卡在失败卡上,而数据其实已经在手里了(spec A4)。

       🔴 做破坏验证的人先读这段(2026-08-13 实测,省你半小时):
       「超时结论不会被误设」由【两道】防线共同保证 —— ① 这里的 `_clearLoadWatch()`
       ② `_armLoadWatch` 回调里的 `if (this.S.fed || denied || error) return`。
       两者是【或】关系,所以**单删任一道,P10 都不红**(各实测 3/3 全绿)——
       那不是「断言没牙」,是这条路径由两处共同保证。**两道同时拆才红(实测 3/3 红)。**
       ⇒ 正确的破坏验证判据 = 两道一起变异;spec §⑤ 原写的「拆取消 ⇒ P10 红」不精确,已订正。
       ⇒ 也【别】据「单删不红」把任一道当死代码删掉:这里的拆表是及时释放定时器(资源),
          回调那道是拆表万一漏了的兜底,少哪一道都会在将来某次改动里变成活缺陷。 */
    _settleLoadWatch() { this._clearLoadWatch(); if (this.S.timedOut) this.S.timedOut = false; }
    _nowMs() { return correctedNowMs(); }   // JOIN-SERVER-CLOCK U1:判时一律走它,纯展示串不动
    _renderClockSkew() {
      const el = this.sr.querySelector('[data-clock-skew]');
      if (!el) return;
      const off = clockSkewOffset();
      /* 🔴 刻意只判偏差:无样本时 clockSkewOffset() 本来就回 0,再写一道 clockSample !== null
         是冗余的 —— 规格 V20 那把刀正是打在它上面,实测存活(等价变异)。留着会让下一个人
         以为「无样本」是靠它挡住的。 */
      const show = Math.abs(off) > CLOCK_SKEW_NOTICE_MS;
      if (show) el.textContent = CLOCK_SKEW_COPY;
      el.hidden = !show;
    }
    $(id) { return this.sr.getElementById(id); }

    /* ── routing: #<section>[/<anchorToken>] · CE lives in the real DOM so the
       page hash is shared with Wix (no iframe) ─────────────────────────── */
    _route(userDriven) {
      const h = (location.hash || '').replace(/^#/, '');
      if (!h) return;
      const [sec, anchor] = h.split('/');
      if (SECTIONS.includes(sec)) this.show(sec, anchor || null, { scroll: userDriven, push: false });
    }

    show(sec, anchor, opts) {
      const o = opts || {};
      if (!SECTIONS.includes(sec)) return;
      this.S.sec = sec;
      this.sr.querySelectorAll('.app-sec').forEach((s) => s.classList.toggle('on', s.id === 'sec-' + sec));
      this.sr.querySelectorAll('.pr2-nav[data-sec]').forEach((n) => {
        if (n.getAttribute('data-sec') === sec) n.setAttribute('aria-current', 'page');
        else n.removeAttribute('aria-current');
      });
      // §2.9 unbound: the centred card owns Home; a care section takes over when navigated to.
      if (this._unbound()) {
        const onHome = sec === 'home';
        this.$('gate').hidden = !onHome; this.$('secWrap').hidden = onHome;
      }
      this.$('app').classList.remove('nav-open');
      if (o.push !== false && history.replaceState) {
        try { history.replaceState(null, '', '#' + sec + (anchor ? '/' + anchor : '')); } catch { /* sandboxed */ }
      }
      /* STU-SUBJ1:support 段的 anchor 语义是【预选 Topic】,不是滚动到某个 id。
         必须放在下面那条通用 anchor 分支【之前】—— 那条走的是 getElementById(anchor),
         `add-subject` 没有对应元素,它会落空然后继续往下走,预选就永远不会发生。
         ⚠️ 一定要派 change 事件:applyLeaveGate 挂在 change 上,只改 .value 不触发的话,
         从 leave 切过来时那条「家长账号」提示会留在屏幕上(提交行也还是隐藏的)。 */
      if (sec === 'support' && anchor) {
        const sel = this.$('tkCat');
        // 只认下拉里真有的值:URL 是用户可编辑的,未知值必须什么都不做(保持默认第一项),
        // 而不是把 select.value 设成空 —— 那会让下拉显示成空白,比忽略更糟。
        if (sel && [...sel.options].some((o) => o.value === anchor)) {
          sel.value = anchor;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
      if (anchor) {
        const t = this.sr.getElementById('res-' + anchor) || this.sr.getElementById(anchor);
        if (t) { setTimeout(() => t.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); return; }
      }
      if (o.scroll) this.scrollIntoView({ block: 'start' });
    }

    /* ── event wiring (delegated) ──────────────────────────────── */
    _wire() {
      this.sr.addEventListener('click', (e) => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;
        const D = this.S.data;

        // account menu (nav exits)
        if (t.closest('#userBtn')) { const d = this.$('acctDlg'); if (d && !d.open) d.showModal(); return; }
        if (t.closest('#acctClose')) { const d = this.$('acctDlg'); if (d && d.open) d.close(); return; }
        // Home / My account: native <a href> default navigation is swallowed on live Wix (the dev
        // harness proves the CE click works — real + synthetic clicks navigate — so the failure is
        // Wix-environment-only). Navigate PROGRAMMATICALLY via window.open('_top'), the same path
        // Join/Resources use that works on live. The real href is kept for a11y / right-click-new-tab.
        const acctExit = t.closest('#acctHome, #acctAccount');
        if (acctExit) {
          e.preventDefault();
          const url = acctExit.getAttribute('href');
          /* P3-I(PR-B 序5):`window.open` 的返回值原来【没接】—— 被弹窗拦截时什么都不发生,
             学生点了以为页面坏了。接住 null 才知道被拦;被拦时**不关弹窗**(关了就没法再试),
             给一条带出口的留痕(与 PR-A 的 P2-G 同族)。⚠️ 保持 '_top' 同标签语义,别换成
             `_openExternal`(它是 '_blank' 新标签)——那会把「离开 dashboard」改成「开新页」。 */
          let w = null; if (url) { try { w = window.open(url, '_top'); } catch (_) { w = null; } }
          //   出口 href 要给【绝对】URL:_recRow 的白名单只认 http(s)(防 javascript: scheme),
          //   而这里的 href 是站内相对路径,直接传会被 fail-closed 丢掉 ⇒ 留痕没有可点出口。
          //   用 new URL(...) 归一化 —— 它不会把 javascript: 变成 http,白名单照样拦得住。
          let abs = ''; try { abs = new URL(url, location.href).href; } catch (_) { abs = ''; }
          if (url && !w) { this._recNote('Your browser blocked that page. Use the link below.', { label: 'Open', href: abs }); return; }
          const d = this.$('acctDlg'); if (d && d.open) d.close();
          return;
        }
        /* STU-SILENT(P1-C「共享设备隐私」):原来【先关弹窗 + `_call` 吞错】⇒ 学生以为登出了而**会话还在**。
           `_call` 头注那句「errors are non-fatal」对 notifSeen 成立、**对 logout 不成立**(登出不是已发生的
           事,它就是这次桥调用)。⇒ ①成功后才关弹窗 ②busy 闸置在发出之前 ③等 ack,失败出常驻错误行。 */
        if (t.closest('#logoutBtn')) {
          const btn = this.$('logoutBtn'), err = this.$('acctErr');
          if (!btn || btn.disabled) return;                       // 在飞 ⇒ 忽略后续点击
          if (err) err.hidden = true;
          const lbl = btn.textContent;
          btn.disabled = true; btn.setAttribute('aria-busy', 'true');
          const done = () => { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = lbl; };
          this._bridgeCall('logout', {}).then(() => {
            done(); const d = this.$('acctDlg'); if (d && d.open) d.close();   // 成功【之后】才关(宿主随后跳转)
          }).catch(() => {
            done(); if (!err) return;
            const m = err.querySelector('.msg');
            if (m) m.textContent = 'Sign-out didn’t complete — you may still be signed in. Please try again, or close all your browser tabs.';
            err.hidden = false;
          });
          return;
        }
        if (t.id === 'acctDlg') { t.close(); return; }   // click on the backdrop closes the menu
        const rx = t.closest('[data-rx]');   // STU-SILENT:每条留痕自己的 ✕ —— 关一条不许连坐关掉别的
        if (rx) { const box = this.$('recToast'); rx.closest('.rtrow').remove(); if (box && !box.querySelector('.rtrow')) this._recHide(); return; }

        // §2.9 unbound gate actions
        if (t.closest('#unboundAsk') || t.closest('#weekEmptyAsk') || t.closest('#repAskCheck')) { if (this._openEnrolmentCheck) this._openEnrolmentCheck(); return; }   // STU-17: same enrolment-check dialog from the bound zero-schedule empty state
        /* STU-SYNC-RETRY(E6):独立消费点,排在既有那条 location.reload() 分支【之前】。
           🔴 绝不并进去:只落渲染不落动作的实现,点下去会整页重载 —— 破坏格 RENDER-ONLY-NO-ACTION-IS-RED 钉它。 */
        if (t.closest('#retrySync')) { this._retrySync(); return; }
        if (t.closest('#unboundRefresh') || t.closest('#errRefresh')) { try { location.reload(); } catch { /* sandboxed */ } return; }

        // ticket reopen ("不同意结案"): prefill the New request form — MUST run before the hasreply expand
        // below, since the Reopen button lives inside an expandable row.
        const ro = t.closest('[data-reopen]');
        if (ro) { this._reopenTicket(ro.getAttribute('data-reopen'), ro.getAttribute('data-subj') || ''); return; }

        // ticket reply: expand/collapse a ticket with a team reply; opening marks it read
        const tk = t.closest('.tkrow.hasreply');
        if (tk) {
          const opening = !tk.classList.contains('open');
          tk.classList.toggle('open');
          if (opening) {
            this._tkMarkRead(tk.getAttribute('data-tid'), tk.getAttribute('data-upd'));
            const d = tk.querySelector('.tkdot'); if (d) d.remove();   // clear the row dot in place (keep it expanded)
            this._tkSyncNavDot();                                       // recompute the Support nav dot
          }
          return;
        }

        const pg = t.closest('[data-page]');
        if (pg) { this.S.repPage = Math.max(1, parseInt(pg.getAttribute('data-page'), 10) || 1); this._renderReports(); return; }

        // "load more" — fetch the next server batch (20) and append. fail-safe: on ANY error/timeout keep
        // the rows already shown, stop offering more (hasMore=false), never throw. (SD-V2 lesson-reports)
        if (t.closest('[data-loadmore]')) {
          if (this._repLoading) return;
          this._repLoading = true; this._renderReports();
          const offset = this.S.data.reports.items.length;
          this._api.getStudentLessonReports({ offset, limit: 20 }).then((res) => {
            this._repLoading = false; this._repErr = false;   // 1a:成功即摘掉失败态(一族只留一个降级态)
            /* 🔴 畸形回包(items 非数组)= 本次【没拿到】,不是「拿到 0 条」——用例 B4 抓出来的真缺陷:
               原写法归一成 [] 后往下走,`hasMore = truthy && more.length > 0` 照样把它改写成 false,
               等于绕开 catch 又踩了一次 CANON-F2。⇒ 与 reject 同一条失败路径,hasMore 一个字不动。 */
            /* 🔴 B2/1b 主形(2026-09-06,后端前置已上线):`ok({bound:false, items:[], hasMore:false})` 是
               一个**成功回包** —— 旧写法拿它算 `hasMore = truthy && more.length>0` = false ⇒ 分页栏收起
               ⇒ **「认不出你的学生记录」被渲染成「你已经看完了」**。这才是 1b 的主形,catch 那条是次形。
               ⚠️ 只认 `=== false`:`bound` 是新键,缺失/非布尔一律走旧行为 —— 老宿主没有这个键,
               在这里做 fail-closed 会把所有老宿主的翻页变成「认不出你」,那是把可用功能关掉。
               (与 snapshot 那条 `bound` 的口径**故意相反**:那里是身份判据,这里是分页回包的补充信息。) */
            if (res && res.bound === false) { this._repErr = 'binding'; this._renderReports(); return; }
            const more = res && Array.isArray(res.items) ? res.items : null;
            if (more === null) { this._repErr = true; this._renderReports(); return; }
            this.S.data.reports.items = this.S.data.reports.items.concat(more);
            this.S.data.reports.hasMore = !!(res && res.hasMore) && more.length > 0;
            // NB: keep reports.totalCount = the backend's true term total (drives "Reports · term"); do
            // not overwrite it with the loaded count.
            this._renderReports();
          }).catch((e) => {
            this._repLoading = false;
            /* B2/1b 次形:`code` 到 CE 有**两条路径** —— 桥 `r.ok===false` 只设 `Error.message`【不设 `.code`】,
               信封 `envelopeError` 两者都设 ⇒ 判据必须 `(code || message)` 两条都认。
               🔴 只按信封文档写 `err.code` 会**恒 undefined 永不命中**(一手核过的坑,别改回去)。
               白名单之外的码一律落可重试档:拿一个我们不认识的码去断言「你没绑定」是更坏的猜。 */
            const c = (e && (e.code || e.message)) || '';
            if (c === 'BINDING_UNRESOLVED' || c === 'NOT_LOGGED_IN') { this._repErr = 'binding'; this._renderReports(); return; }
            /* 🔴 CANON-F2 最坏形态(PR-B 1a):读失败【绝不】折成 `hasMore = false` —— 那是把一次失败
               就地改写成「没有更多了」这个**健康终态**,而且是写进内存:用户不刷新整页就永久点不到,
               屏幕上还不说发生过什么。只挂失败标记,`hasMore` 一个字不动 ⇒ 分页栏保持在场,
               失败前能点、失败后依然能点(验收 B3)。别改回赋值,那正是本单修掉的东西。 */
            this._repErr = true; this._renderReports();
          });
          return;
        }

        const wk = t.closest('[data-wk]');
        if (wk) {
          const dir = wk.getAttribute('data-wk');
          const snap = D.schedule.weekStart;
          const cur = this.S.weekStart || snap;   // Monday of the week on screen now
          // page off the CURRENT week's weekStart ±7 (same 'YYYY-MM-DD' the backend
          // returns/accepts) so repeated paging can't drift; "This week" jumps to snapshot.
          if (dir === 'this' || !cur) this._loadWeek(snap);
          else this._loadWeek(addDays(cur, dir === 'next' ? 7 : -7));
          return;
        }

        if (t.closest('#rfClear')) {
          this.S.repFilter = { subject: '', from: '', to: '', status: '' };
          this.S.repPage = 1; this._renderReports(); return;
        }
        if (t.closest('#repFiltBtn')) { this.S.repFilterOpen = !this.S.repFilterOpen; this._renderReports(); return; }
        const rsubj = t.closest('[data-repsubj]');
        if (rsubj) { this.S.repFilter = { subject: rsubj.getAttribute('data-repsubj') || '', from: '', to: '', status: '' }; this.S.repFilterOpen = true; this.S.repPage = 1; this._renderReports(); return; }

        if (t.closest('[data-jh-open]')) { this._openJoinHelp(); return; }   // STU-JOIN-HELP 入口(两处共用同一条)
        const join = t.closest('[data-join]');
        if (join) {
          const l = D.schedule.lessons.find((x) => String(x.lessonId) === join.getAttribute('data-join'));
          /* STU-SILENT(P2-G):返回值原来被丢掉 ⇒ 被拦时屏幕零反应而**照样上报 joinLesson**(出勤写着
             「已加入」而人没进去)。🔴 上报移到确认真打开之后。 */
          if (l && l.joinUrl) {
            if (!this._openExternal(l.joinUrl)) {           // inside the click gesture (popup-blocker safe)
              this._recNote('Your browser blocked the lesson window. Use the link below to join.',
                { label: 'Join lesson', href: l.joinUrl });
              return;
            }
            this._call('joinLesson', { lessonId: l.lessonId, classId: l.classId || null, subject: l.subject, dateStr: l.dateStr, timeStr: l.timeStr });
          } else if (l) {
            this._recNote('We don’t have a joining link for this lesson yet — please ask us.');
          }
          return;
        }

        if (t.closest('[data-recclear]')) {                    // 形态 A:清掉录像筛选
          this._recFilter = { subject: '', days: '' }; this._renderResources(); return;
        }
        if (t.closest('[data-recretry]')) {                    // 形态 A:取失败后重试(不是"没有录像")
          // D7:重试要连「宿主沉默」的结论一起清 —— 只清 _recState 的话屏上仍是 error(st 先读 _hostSilent)
          this._hostSilent = false;   // D7:Try again 也要撤销结论(格 QUEUE-ARMS-WATCH-AFTER-RETRY)
          this._recState = 'idle'; this._ensureRecordings(); this._renderResources(); return;
        }

        const rec = t.closest('[data-rec]');   // REC-01: watch the lesson recording
        if (rec) { this._openRecording(rec.getAttribute('data-rec'), rec); return; }

        const hw = t.closest('[data-hw]');
        if (hw) {
          /* SFA-CE(C4):原来只在本周快照里找 ⇒ My Lessons 翻到上周、按 _weekCache 画出来的那一行
             点「How was it?」会找不到课、静默落成「Not about a specific lesson」。改走 _fbLessonById 三处都找。 */
          const l = this._fbLessonById(hw.getAttribute('data-hw'));
          // feedback is now INTERNAL — open the in-CE #fbDlg directly (no howWasIt pr-call). 方案B:
          // pass the lessonId so the dropdown preselects THIS lesson (nudge / row "How was it?").
          if (l) this._openFeedback(l.lessonId != null ? String(l.lessonId) : null);
          return;
        }

        const res = t.closest('[data-res]');
        if (res) {
          const id = res.getAttribute('data-res'), mode = res.getAttribute('data-mode') || 'open';
          for (const g of D.resources) {
            const it = (g.items || []).find((x) => String(x.resourceId) === id);
            if (it) {
              /* STU-SILENT:原来无条件上报 ⇒ 缺 url 时屏幕零反应却记了「已打开」。🔴 假遥测比 UI 静默更坏。 */
              const url = resUrlOf(it, mode);
              if (!url) { this._recNote('We don’t have a working link for “' + (it.title || 'this resource') + '” yet — please ask us and we’ll send it.'); break; }
              if (!this._openExternal(url)) {
                this._recNote('Your browser blocked that window. Use the link below to open it.', { label: 'Open ' + (it.title || 'resource'), href: url });
                break;                                     // 被拦 = 没打开 ⇒ 同样不上报
              }
              this._call('openResource', { resourceId: it.resourceId, subject: g.subject, title: it.title, mode });
              break;
            }
          }
          return;
        }

        const rep = t.closest('[data-report]');
        if (rep) { this._openReport(rep.getAttribute('data-report')); return; }

        const nf = t.closest('[data-notif]');
        if (nf) { this._notifClick(nf.getAttribute('data-notif')); return; }

        const go = t.closest('[data-goto]');
        if (go) { e.preventDefault(); this.show(go.getAttribute('data-goto'), go.getAttribute('data-anchor'), { scroll: true }); return; }

        const nav = t.closest('[data-sec]');
        if (nav) { e.preventDefault(); this.show(nav.getAttribute('data-sec'), null, { scroll: true }); return; }

        if (t.closest('#menuBtn')) { this.$('app').classList.toggle('nav-open'); return; }
        if (t.closest('#scrim')) { this.$('app').classList.remove('nav-open'); return; }
        if (t.closest('#bellBtn')) {
          this.show('home', null, { scroll: false });
          /* STU-EMPTY-VS-UNKNOWN L1-1 之后通知卡【常驻】(空态也在场)⇒ 原来的 `!c.hidden`
             已是死条件,删掉,免得下一个人以为 hidden 那一路还有人管。零通知的学生点铃铛
             现在会滚到那张说「没有通知」的卡 —— 比以前「点了什么都不发生」好。 */
          const c = this.$('nfyWrap');
          if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const unread = this.S.data.notifications.filter((n) => n.unread).map((n) => n.notifId);
          if (unread.length) {
            this._call('notifSeen', { notifIds: unread });
            this.S.data.notifications.forEach((n) => { n.unread = false; });
            this._renderChrome(); this._renderHome();
          }
        }
      });

      // My Reports filter controls (delegated change — controls are static markup)
      this.sr.addEventListener('change', (e) => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t || !t.id) return;
        // 形态 A:录像筛选(与 reports 的筛选各自独立,别共用状态)
        if (t.id === 'recSubj' || t.id === 'recDays') {
          const rf = this._recFilter || (this._recFilter = { subject: '', days: '' });
          if (t.id === 'recSubj') rf.subject = t.value; else rf.days = t.value;
          this._renderResources();
          return;
        }
        const f = this.S.repFilter;
        if (t.id === 'rfSubject') f.subject = t.value;
        else if (t.id === 'rfStatus') f.status = t.value;
        else if (t.id === 'rfFrom') f.from = t.value;
        else if (t.id === 'rfTo') f.to = t.value;
        else return;
        this.S.repPage = 1; this._renderReports();
      });

      // keyboard activation for report rows (role=button)
      this.sr.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const u = e.target instanceof Element ? e.target.closest('#userBtn') : null;
        if (u) { e.preventDefault(); const d = this.$('acctDlg'); if (d && !d.open) d.showModal(); return; }
        const t = e.target instanceof Element ? e.target.closest('.reprow[data-report]') : null;
        if (t) { e.preventDefault(); this._openReport(t.getAttribute('data-report')); }
      });

      this.sr.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.$('app').classList.remove('nav-open'); });

      const dlg = this.$('repDlg');
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close('cancel'); });

      /* REC-1 recording player dialog. ESC is native; the ONE thing that must hold for every close
         route (✕ / Close / ESC / backdrop) is that the player goes away — so the teardown hangs off the
         native 'close' event rather than off each button. Miss one route and a student "closes" the
         window while the recording keeps playing behind it. */
      const rdlg = this.$('recDlg');
      if (rdlg) {
        rdlg.addEventListener('close', () => this._recStop());
        rdlg.addEventListener('click', (e) => { if (e.target === rdlg) rdlg.close(); });   // backdrop
        const shut = () => { if (rdlg.open) rdlg.close(); else this._recStop(); };
        const x = this.$('recDlgX'); if (x) x.addEventListener('click', shut);
        const c = this.$('recDlgClose'); if (c) c.addEventListener('click', shut);
        // ⚠️ 这里【曾经】有一个 #recNewTab 的 window.open 出口,MJ 08-03 拍板删除(见上方模板处的
        // 长注释)。别照旧版本加回来 —— 它是这个 CE 里唯一能把回放 URL 交出去的路径。
      }
    }

    _notifClick(id) {
      const n = this.S.data.notifications.find((x) => String(x.notifId) === String(id));
      if (!n) return;
      const a = n.action || {};
      /* P2-E(PR-B 序2):原来【先清 unread + 发 notifSeen,再试导航】—— action 认不出时点了没反应,
         而红点已经消了 ⇒ 通知丢失且【不可恢复】(用户再也找不到它)。改成先解析导航:
         认不出就滚到通知区 + 留痕,`unread` 一个字不动(E1);只有确认导航发生后才消红点(E2)。
         🔴 白名单之外一律当「认不出」——缺失 / 未知 type / 非串 / 对象都走同一条 fail-closed 路。 */
      const nav = a.type === 'openReport' ? () => this._openReport(a.reportId)
        : (a.type === 'goSection' && SECTIONS.includes(a.section)) ? () => this.show(a.section, a.anchor || null, { scroll: true })
        : null;
      if (!nav) { this.show('home', 'notifRows', { scroll: true }); this._recNote('We couldn’t open that notification — it’s still in your list.'); return; }
      nav();
      if (n.unread) { n.unread = false; this._call('notifSeen', { notifIds: [n.notifId] }); this._renderChrome(); this._renderHome(); }
    }

    /* ── report viewer (native dialog · ADR-013) ───────────────── */
    _openReport(reportId) {
      const r = this.S.data.reports.items.find((x) => String(x.reportId) === String(reportId));
      // P2-F(PR-B 序4):原来静默把人扔到列表页、不说为什么(深链 / 通知点进来最常见)。
      if (!r) { this._recNote('We couldn’t find that report — it may be in an older batch.'); this.show('reports', null, { scroll: true }); return; }
      const p = this.S.data.profile || {};
      this.$('repTitle').textContent = `Lesson report — ${r.subject || 'Lesson'}`;
      this.$('repCtx').textContent = [
        [p.firstName, p.lastName].map(strOrEmpty).filter(Boolean).join(' '), strOrEmpty(p.yearGroup), strOrEmpty(p.productLabel),
      ].filter(Boolean).join(' · ');
      const missed = r.status === 'Missed';
      let html = `<div class="rep-att"><span class="pr2-pill" data-st="${missed ? 'missed' : 'attended'}">${esc(r.status || 'Attended')}</span>` +
        `<span class="pr2-mono">${esc(dayShort(r.dateStr))} · ${esc(r.timeStr || '')}</span>` +
        (r.teacher ? `<span>with ${esc(r.teacher)}</span>` : '') + `</div>`;
      if (r.lessonContent) html += `<p class="rep-quote">${esc(r.lessonContent)}</p>`;
      else html += `<div class="rep-sub"><p>No written summary was added for this lesson.</p></div>`;
      if (r.studentNote) html += `<div class="rep-sub"><h4>Absence note</h4><p>${esc(r.studentNote)}</p></div>`;
      // STU-11 fixes: (A) a score of 0 / "0" / "0/10" is a REAL score — only null/undefined/'' means
      // "no score" (the old `examScore ?` swallowed a numeric 0 as "completed"). (B) a Missed lesson can't
      // carry an assessment — you can't sit a quiz in a lesson you missed — so suppress the whole block,
      // never "Missed" + a score together.
      const hasScore = r.examScore != null && String(r.examScore).trim() !== '';
      if (!missed && (r.examType || hasScore)) {
        html += `<div class="rep-sub"><h4>Assessment${r.examType ? ` <span class="pr2-mono">${esc(r.examType)}</span>` : ''}</h4>` +
          `<p>${hasScore ? `Score: ${esc(String(r.examScore))}` : 'Completed in this lesson.'}</p></div>`;
      }
      if (r.overallGrade) html += `<div class="rep-sub"><h4>Overall</h4><p>${esc(r.overallGrade)}</p></div>`;
      this.$('repBody').innerHTML = html;
      this.$('repFootA').textContent = `${r.subject || 'Lesson'} · ${dayShort(r.dateStr)}`;
      this.$('repDlg').showModal();
      this._call('reportViewed', { reportId: r.reportId });
    }

    /* ── renders ───────────────────────────────────────────────── */
    _renderAll() {
      if (!this.sr) return;
      this._renderClockSkew();   // JOIN-SERVER-CLOCK U3:阈值内与无样本两档都收成 hidden
      this._renderGate();
      this._renderChrome();
      // denied (full lockout) OR loading (transient) → the gate owns the whole surface.
      // Unbound is PARTIAL: it does NOT early-return — Learning renders its empty states
      // (the mock persona was dropped on auth) and Support stays fully usable.
      if (this._gated() || this._error() || this._timedOut() || this._loading()) return;   // SD-WATCHDOG:超时也由 gate 独占整屏
      this._renderHome();
      this._renderLessons();
      this._renderResources();
      this._renderReports();
      this._renderIdentity();   // care: personalises the confirm headers
      this._renderTickets();    // care: My tickets list + nav open-count badge
    }

    /* STU-SYNC-RETRY(E5):判据是「message 是不是非空字符串」,不是「等不等于 undefined」——
       只判 undefined 会放过空串与非字符串(屏上出空白文案或 "[object Object]");
       而无条件兜底又会把上游那句吃掉。两种错法在破坏矩阵里各有一格钉着。
       文案面不出现 enrolled / unresolved / 未绑定 字样 —— 那是另一个状态的话。 */
    _renderRetryCard(g, wrap) {
      const msg = this.S.errRetry && this.S.errRetry.message;
      const hasMsg = typeof msg === "string" && msg.trim();
      const copy = hasMsg ? msg : RETRY_FALLBACK_COPY;
      g.innerHTML = `<div class="pr2-card"><div class="pr2-empty">
        <div class="disc"><svg class="pr2-icon"><use href="#i-info"/></svg></div>
        <h3>Still getting your classes ready</h3>
        <p>${esc(copy)}</p>
        <div class="ub-actions"><button class="pr2-btn primary" id="retrySync">Try again</button></div></div></div>`;
      g.hidden = false; wrap.hidden = true; return true;
    }

    _renderGate() {
      const g = this.$('gate'), wrap = this.$('secWrap');
      // full lockout — not signed in
      if (this.S.denied) {
        g.innerHTML = `<div class="pr2-card"><div class="pr2-empty">
          <div class="disc"><svg class="pr2-icon"><use href="#i-lock"/></svg></div>
          <h3>Please sign in</h3><p>${esc(this.S.denied)}</p></div></div>`;
        g.hidden = false; wrap.hidden = true; return;
      }
      /* P4: a load ERROR (host ok:false) — distinct from unbound; offer a refresh, never the enrolment copy.
         SD-WATCHDOG(2026-08-13):看门狗超时【复用这张卡】,不新增文案(文案面不扩张,也不占 MJ 的裁定)。
         🔴 但绝不许改成落到未绑定门:把「等太久」说成「你没报名」是错误归因 —— 一个网络慢的
         【已绑定】学生会被告知他没报名,比停在骨架更坏(骨架至少不撒谎)。疤纪律见下方 pr-error 分支。 */
      /* STU-SYNC-RETRY(E3/E4/E5):可重试失败【排在错误卡与未绑定卡之前】—— 这个顺序本身就是判据:
         放到后面,两态同时为真时学生会读到「你还没有课」(错误归因),而他其实已报名、只是后端在同步。 */
      if (this._retryable()) return this._renderRetryCard(g, wrap);
      if (this._error() || this._timedOut()) {
        g.innerHTML = `<div class="pr2-card"><div class="pr2-empty">
          <div class="disc"><svg class="pr2-icon"><use href="#i-info"/></svg></div>
          <h3>Something went wrong loading your space</h3>
          <p>Please refresh to try again. Nothing is lost — this is usually temporary.</p>
          <div class="ub-actions"><button class="pr2-btn primary" id="errRefresh">Refresh</button></div></div></div>`;
        g.hidden = false; wrap.hidden = true; return;
      }
      // full loading — authed, real snapshot not here yet (transient).
      // §2.10: skeleton MIRRORS the final layout (centred masthead + hero + two rows),
      // opacity pulse only (.pr2-sk / @keyframes pr2-pulse) — never spinner/shimmer.
      // sr-only line keeps it announced to assistive tech.
      if (this._loading()) {
        g.innerHTML = `<div class="pr2-card" role="status" aria-label="Loading your learning space">
          <span class="pr2-sr">Loading your learning space&hellip;</span>
          <div class="pr2-skel sk-home">
            <div class="sk-mast">
              <span class="pr2-sk" style="height:9px;width:96px"></span>
              <span class="pr2-sk" style="height:24px;width:230px"></span>
              <span class="pr2-sk" style="height:9px;width:290px;max-width:80%"></span>
            </div>
            <span class="pr2-sk sk-hero"></span>
            <div class="pr2-skrow"><span class="pr2-sk c"></span><div style="flex:1"><div class="pr2-sk l1"></div><div class="pr2-sk l2"></div></div></div>
            <div class="pr2-skrow"><span class="pr2-sk c"></span><div style="flex:1"><div class="pr2-sk l1"></div><div class="pr2-sk l2"></div></div></div>
          </div></div>`;
        g.hidden = false; wrap.hidden = true; return;
      }
      // PARTIAL — authed but not linked to a student record (backend bound:false, not pr-denied).
      // §2.9: a centred "Student space" Home takeover. Learning nav (except Home) is locked in
      // _renderChrome; the Support group (incl. the Safeguarding disclosure form) stays reachable.
      // Section-aware gate: the card owns Home; navigating to a care section shows it (see show()).
      if (this._unbound()) {
        const fn = (this.S.data.profile && this.S.data.profile.firstName) || '';
        const hello = fn ? `Hello, <em>${esc(fn)}</em>` : 'Hello <em>there</em>';
        g.innerHTML = `<div class="unbound-wrap">
          <h1 class="pr2-greeting ub-h1" id="ubHello">${hello}</h1>
          <div class="pr2-ticks ctr ub-ticks" aria-hidden="true"></div>
          <div class="pr2-card">
            <div class="pr2-empty">
              <div class="disc"><svg class="pr2-icon"><use href="#i-eye"/></svg></div>
              <!-- 文案口径 = MJ 2026-08-11 亲拍(编排者中转):落在「未报名将来课程」语义。
                   两个候选(「未关联学生」「未关联+时限」)都不用 —— 别再改回描述账号关联关系的说法。
                   ⚠️ 状态区分仍在:_unbound()(authed 但 bound:false)与「已绑定但没有未来课」是
                   两个不同状态,只是**渲染同一句文案**(MJ 口径)。别据这句文案把两个状态合并掉。 -->
              <h3>You are not enrolled for future lessons yet</h3>
              <p>Your school usually arranges this during enrolment &mdash; there&rsquo;s nothing you need
                 to do. If it&rsquo;s been more than a working day, tap Ask us to check and our team will
                 look into it.</p>
              <div class="ub-actions">
                <button class="pr2-btn primary" id="unboundAsk"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-send"/></svg><span class="lbl">Ask us to check</span></button>
                <button class="pr2-btn ghost" id="unboundRefresh">Refresh</button>
              </div>
            </div>
          </div>
          <div class="ub-inset"><svg class="pr2-icon"><use href="#i-shield"/></svg>
            <div class="t">Wellbeing and safeguarding are always open &mdash; even while your space is being set up.</div>
            <button class="pr2-btn ghost sm" data-sec="safeguarding">Need to talk?</button></div>
        </div>`;
        const onHome = this.S.sec === 'home';
        g.hidden = !onHome; wrap.hidden = onHome;   // card owns Home; care sections show when navigated to
        return;
      }
      g.hidden = true; wrap.hidden = false;
    }

    _renderChrome() {
      // blank = neutral chrome (no persona): gated (denied) / loading / unbound (authed, no student record)
      const ub = this._unbound();
      const blank = this._gated() || this._error() || this._timedOut() || this._loading() || ub;   // SD-WATCHDOG:超时同样不显示 persona
      const p = (!blank && this.S.data.profile) || {};
      this.$('topSchool').textContent = p.schoolName || 'Purple Ruler';
      const firstName = strOrEmpty(p.firstName);   // 对象/数字一律当"没有名字",走 fallback
      this.$('topName').textContent = firstName ? `${firstName}’s learning space` : (ub ? 'Student space' : 'Student learning space');
      this.$('topNameS').textContent = firstName ? `${firstName}’s space` : (ub ? 'Student space' : 'My space');   // ≤640 variant, never mid-word ellipsis
      const term = this.$('termPill');
      if (p.termLabel) { term.hidden = false; this.$('termLabel').textContent = p.termLabel; } else term.hidden = true;
      const initials = ((p.firstName || ' ')[0] + (p.lastName || ' ')[0]).trim();
      this.$('avatar').textContent = blank ? '–' : (initials || '–');
      this.$('userNm').textContent = blank ? 'Student' : ([p.firstName, p.lastName].map(strOrEmpty).filter(Boolean).join(' ') || 'Student');
      this.$('userRo').textContent = blank ? '—' : ([p.yearGroup, p.productLabel].map(strOrEmpty).filter(Boolean).join(' · ') || 'Student');
      // sample badge: built-in mock only (hidden as soon as real data OR any auth arrives)
      this.$('mockBadge').hidden = this.S.fed || this.S.cfg.authed;
      const unread = blank ? 0 : this.S.data.notifications.filter((n) => n.unread).length;
      this.$('bellDot').hidden = unread === 0;
      this.$('bellBtn').setAttribute('aria-label', unread ? `${unread} unread notifications` : 'Notifications');
      const repNew = !blank && this.S.data.notifications.some((n) => n.unread && n.kind === 'report');
      this.$('repDot').hidden = !repNew;
      this.$('navReports').setAttribute('aria-label', repNew ? 'My Reports — new report ready' : 'My Reports');   // dot must not be colour-only
      const schoolName = strOrEmpty(p.schoolName);
      const eyebrow = schoolName ? ` · ${schoolName}` : '';
      this.$('homeEyebrow').textContent = 'Student home' + eyebrow;
      this.$('lessonsEyebrow').textContent = 'My learning' + eyebrow;
      this.$('resEyebrow').textContent = 'My learning' + eyebrow;
      this.$('repEyebrow').textContent = 'My learning' + eyebrow;
      // §2.9: lock the Learning group (except Home) while unbound; Support stays reachable.
      ['lessons', 'resources', 'reports'].forEach((s) => {
        const n = this.sr.querySelector(`.pr2-nav[data-sec="${s}"]`);
        if (n) n.classList.toggle('nav-locked', ub);
      });

      // account menu (nav exits): mirror identity + set the exit links. homeUrl comes from
      // the host via pr-config (safe fallback '/'); accountUrl is the member's My Account
      // page — shown ONLY when the host supplies it, else the item hides (never a dead link).
      // logout is a pr-call the host page handles (authentication.logout + redirect).
      this.$('acctAv').textContent = this.$('avatar').textContent;
      this.$('acctNm').textContent = this.$('userNm').textContent;
      this.$('acctRo').textContent = this.$('userRo').textContent;
      this.$('acctHome').setAttribute('href', this.S.cfg.homeUrl || '/');
      // Account & login → member's own My Account page. Only show when the host
      // supplied a real accountUrl (member has a profile slug); otherwise hide the
      // entry rather than point at a dead link.
      const acctUrl = this.S.cfg.accountUrl;
      this.$('acctAccount').hidden = !acctUrl;
      if (acctUrl) this.$('acctAccount').setAttribute('href', acctUrl);

      // today-live chip (§today): a global entry to JOIN today's live lesson from any
      // section (joinUrl straight from the snapshot). Shows the next lesson if starting
      // soon (≤60 min). Re-evaluated every render + on the 30s tick.
      const chip = this.$('liveChip');
      if (blank) { chip.hidden = true; }
      else {
        const now = new Date(this._nowMs());
        const todayK = dKey(now);
        const todays = this.S.data.schedule.lessons.filter((l) => l.dateStr === todayK && l.status !== 'cancelled');
        const live = todays.find((l) => lessonState(l, now) === 'live' && l.joinUrl);
        const next = todays.find((l) => lessonState(l, now) === 'next');
        const nextStart = next ? startInstant(next) : NaN;
        const nextMins = Number.isFinite(nextStart) ? Math.round((nextStart - now.getTime()) / 60000) : Infinity;
        if (live) {
          chip.hidden = false; chip.className = 'livechip live';
          chip.setAttribute('data-join', live.lessonId); chip.removeAttribute('data-goto');
          chip.setAttribute('aria-label', `Join ${strOrEmpty(live.subject) || 'your lesson'} — live now`);
          chip.innerHTML = `<i></i><span class="lc-t">Join<span class="lc-sub"> ${esc(live.subject)}</span></span>`;
        } else if (next && nextMins > 0 && nextMins <= 60) {
          chip.hidden = false; chip.className = 'livechip soon';
          chip.setAttribute('data-goto', 'home'); chip.removeAttribute('data-join');
          chip.setAttribute('aria-label', `Next lesson today: ${strOrEmpty(next.subject) || 'lesson'} at ${strOrEmpty(next.timeStr)}`);
          chip.innerHTML = `<svg class="pr2-icon" style="width:13px;height:13px"><use href="#i-clock"/></svg><span class="lc-t"><span class="lc-sub">${esc(next.subject)} &middot; </span>${esc(next.timeStr || '')}</span>`;
        } else { chip.hidden = true; }
      }
    }

    _lessonRowHTML(l, now, opts) {
      const o = opts || {};
      const st = lessonState(l, now);
      let right = '';
      if (st === 'live') {
        // quietJoin: the home hero owns the ONE primary Join per view (§2) — list rows echo it quietly
        right = l.joinUrl
          ? `<button class="pr2-btn ${o.quietJoin ? 'ghost sm' : 'primary'}" data-join="${esc(l.lessonId)}"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-video"/></svg>Join lesson</button>${JH_LINK}`
          : '';
      } else if (st === 'next') right = `<span class="pr2-pill" data-st="lesson-upcoming">Starts ${esc(l.timeStr)}</span>`;
      else if (st === 'cancelled') right = `<span class="pr2-pill" data-st="lesson-cancelled">Cancelled</span>`;
      /* SFA-CE 2026-11-14(gate #2035 r1 blocking①):这里原来是真值判断,串 'true' / 数值 1 / 对象都会把按钮放出来,
         而 _openFeedback 那一侧是严格 === true ⇒ 点进去反被拒、屏上出现「We couldn't match that lesson」,
         入口与下拉对不上。四处入口(课行 / 今日提醒条 / 往日提醒条 / 下拉)统一成严格布尔真。 */
      else right = recordingButton(l, now, o.recStyle) + (l.feedbackEligible === true   // REC-01: Recording entry sits with the done-lesson action ('' until backend ships the mapping)
        ? `<button class="pr2-btn quiet" data-hw="${esc(l.lessonId)}">How was it?</button>`
        : `<span class="pr2-pill" data-st="lesson-finished">Finished</span>`);
      const live = st === 'live' ? `<span class="pr2-status" data-st="lesson-live" style="margin-top:4px"><i></i>Live now</span>` : '';
      // TODAY's not-yet lessons tell the student when Join opens (window = start − 30 min). timeZone
      // is display-only and only shown if the backend ever ships it (l.timeZone); logic never uses it.
      const joinHint = (st === 'next' && l.dateStr === dKey(now))
        ? `<span class="joinhint">Join opens 30 min before${l.timeZone ? ` &middot; ${esc(l.timeStr)} ${esc(l.timeZone)}` : ''}</span>${JH_LINK}`
        : '';
      // ⏸ tz-label placeholder (方案② 产品决策未拍): if MJ approves a timezone tag, it renders
      // here beside .tm — e.g. `<span class="tm-tz">${esc(l.timeZone)}</span>` — display-only.
      return `<div class="lrow${o.dim ? ' dim' : ''}">
        <span class="tm">${esc(o.tmLabel || l.timeStr)}</span>
        <div class="who">
          <div class="s">${esc(l.subject)}${l.teacherName ? ` &middot; ${esc(l.teacherName)}` : ''}</div>
          ${l.topic ? `<div class="t">${esc(l.topic)}</div>` : ''}${live}${joinHint}
        </div>${right}</div>`;
    }

    /* STU-17 (MSG recvqkefxBbrMf · Velo #154): the snapshot may carry an OPTIONAL top-level `reason`.
       Enum COURSE_ENDED → a human banner on Home, copy aligned with the REC COURSE_ENDED line.
       FAIL-CLOSED by construction: we only show the banner on an EXACT string match against the known
       enum. Key absent (the production state until #154 ships) / unknown value / wrong type (number,
       object, array, null) / malformed snapshot → banner stays hidden and Home renders exactly as it
       does today. An active student can never be mis-flagged by a missing or odd field.
       Signal ONLY this round: join and the rest of the data are untouched (interception is a later
       call, after QE). */
    _renderCourseEnded() {
      const el = this.$('courseEndedBanner'); if (!el) return;
      const raw = this._snapshot && this._snapshot.reason;
      const ended = typeof raw === 'string' && raw.trim().toUpperCase() === 'COURSE_ENDED';
      if (!ended) { el.hidden = true; el.innerHTML = ''; return; }
      el.innerHTML = `<svg class="pr2-icon"><use href="#i-info"/></svg>
        <span class="tx"><b>This course has ended</b> &mdash; your school can extend this from their dashboard.
        Please contact your school if you need to continue, or if you think this is a mistake.</span>`;
      el.hidden = false;
    }

    _renderHome() {
      const now = new Date(this._nowMs());
      const D = this.S.data;
      const p = D.profile || {};
      const todayK = dKey(now);
      this._renderCourseEnded();
      const lessons = D.schedule.lessons.slice().sort((a, b) => sortKey(a) - sortKey(b));
      const todays = lessons.filter((l) => l.dateStr === todayK);
      const active = todays.filter((l) => l.status !== 'cancelled');
      const liveL = active.find((l) => lessonState(l, now) === 'live');
      const nextToday = active.find((l) => lessonState(l, now) === 'next');

      /* masthead — ONE display moment (Fraunces greeting), left axis. The empty state is said
         ONCE, here in the sub (#6): no "No lessons today" is repeated in a card below. */
      const h = now.getHours();
      const slot = h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
      const nextUpcoming = lessons.filter((l) => l.status !== 'cancelled' && lessonState(l, now) === 'next')[0] || null;
      this.$('homeEyebrow').innerHTML = `${WDF[now.getDay()]} <span class="pr2-mono">${now.getDate()} ${MMM[now.getMonth()]}</span>${p.termLabel ? ` &middot; ${esc(p.termLabel)}` : ''}`;
      this.$('greeting').innerHTML = `Good ${slot}${strOrEmpty(p.firstName) ? `, <em>${estr(p.firstName)}</em>` : ''}`;
      let sub;
      if (liveL) sub = `${esc(liveL.subject)} is live now at <span class="pr2-mono">${esc(liveL.timeStr)}</span> &mdash; join below`;
      else if (nextToday) sub = `${active.length} lesson${active.length > 1 ? 's' : ''} today &mdash; next is ${esc(nextToday.subject)} at <span class="pr2-mono">${esc(nextToday.timeStr)}${nextToday.timeZone ? ` ${esc(nextToday.timeZone)}` : ''}</span> &middot; Join opens 30 min before`;
      else if (nextUpcoming) sub = `No lessons left today &mdash; next is ${esc(nextUpcoming.subject)} ${nextUpcoming.dateStr === todayK ? 'today' : esc(dayShort(nextUpcoming.dateStr))} at <span class="pr2-mono">${esc(nextUpcoming.timeStr || '')}</span>`;
      else sub = 'No lessons scheduled right now';
      this.$('homeSub').innerHTML = sub;

      /* 3 KPI cards — each big number carries a supporting line or a meter (#7) */
      const monday = parseLocal(D.schedule.weekStart, '00:00') || mondayOf(now);
      const sunday = new Date(monday); sunday.setDate(sunday.getDate() + 7);
      const subjects = [...new Set(D.courses.map((c) => c.subject).filter(Boolean))];
      const prodLabel = (D.courses[0] && D.courses[0].productLabel) || p.productLabel || '';
      const weekLessons = lessons.filter((l) => { const s = parseLocal(l.dateStr, '00:00'); return s && s >= monday && s < sunday && l.status !== 'cancelled'; });
      const weekSubjects = [...new Set(weekLessons.map((l) => l.subject).filter(Boolean))];
      const att = p.attendance || null;
      const pctSpan = '<span style="font:500 15px var(--pr2-mono);color:var(--pr2-ink-400)">%</span>';
      let kpi = '';
      kpi += `<div class="pr2-kpi"><div class="lab">Active courses</div><div class="val"><b>${D.courses.length}</b></div>
        <div class="sub">${subjects.length ? esc(subjects.slice(0, 3).join(' · ')) : 'Your courses appear here'}${prodLabel ? ` &middot; ${esc(prodLabel)}` : ''}</div></div>`;
      kpi += `<div class="pr2-kpi"><div class="lab">Lessons this week</div><div class="val"><b>${weekLessons.length}</b></div>
        <div class="sub">${weekSubjects.length ? `${weekSubjects.length} subject${weekSubjects.length > 1 ? 's' : ''} &middot; ${esc(weekSubjects.slice(0, 2).join(' · '))}` : 'Mon to Fri'}</div></div>`;
      if (att && typeof att.ratePct === 'number') {
        const rate = Math.max(0, Math.min(100, att.ratePct));
        const tgt = numOrNull(att.targetPct);
        // 同伴字段也要过闸:原先它们是 `!= null`,只挡"根本不在"、挡不住"在但形状坏"。
        const attended = numOrNull(att.attended);
        const total = numOrNull(att.total);
        kpi += `<div class="pr2-kpi"><div class="lab">Attendance &middot; term</div><div class="val"><b>${att.ratePct}${pctSpan}</b></div>
          <div class="pr2-meter" aria-hidden="true"><span class="fill" style="width:${rate}%"></span>${tgt != null ? `<span class="mark" style="left:${tgt}%" title="Target ${tgt}%"></span>` : ''}</div>
          <div class="sub">${attended != null && total != null ? `<span class="pr2-mono">${esc(attended)} of ${esc(total)}</span> sessions` : 'this term'}${tgt != null ? ` &middot; target <span class="pr2-mono">${esc(tgt)}%</span>` : ''}</div></div>`;
      } else {
        kpi += `<div class="pr2-kpi"><div class="lab">Attendance &middot; term</div><div class="val"><b>&mdash;</b></div><div class="sub">Appears once lessons begin</div></div>`;
      }
      /* ② KPI degradation: <3 active courses → one quiet meta line under the greeting; ≥3 → the 3 cards
         (kept below the focus card). Most students take 1–2 courses, so the meta line is the common view. */
      const nCourses = D.courses.length;
      if (nCourses < 3) {
        const attTxt = (att && typeof att.ratePct === 'number') ? `${att.ratePct}% attendance` : 'attendance appears after lessons begin';
        this.$('homeMeta').innerHTML = `${nCourses} active course${nCourses === 1 ? '' : 's'} &middot; <span class="pr2-mono">${weekLessons.length}</span> lesson${weekLessons.length === 1 ? '' : 's'} this week &middot; ${attTxt}`;
        this.$('homeMeta').hidden = false;
        this.$('homeKpis').innerHTML = ''; this.$('homeKpis').hidden = true;
      } else {
        this.$('homeMeta').hidden = true;
        this.$('homeKpis').innerHTML = kpi; this.$('homeKpis').hidden = false;
      }

      /* ③ this-week strip INSIDE the focus card — one solid chip (time+subject) per lesson; empty days
         stay blank (no placeholder). Chip state: finished → muted, live → accent, cancelled → red + struck
         through, upcoming → default. 'Finished' never claims attendance (that lives in My Reports). */
      const weekStrip = this.$('weekStrip');
      if (!D.schedule.weekStart && !lessons.length) { weekStrip.innerHTML = ''; weekStrip.hidden = true; } else {
        let strip = '';
        for (let i = 0; i < 5; i++) {
          const d = new Date(monday); d.setDate(d.getDate() + i);
          const dk = dKey(d), isToday = dk === todayK;
          const chips = lessons.filter((l) => l.dateStr === dk).sort((a, b) => sortKey(a) - sortKey(b)).map((l) => {
            const st = lessonState(l, now);
            const cls = l.status === 'cancelled' ? 'off' : st === 'done' ? 'done' : st === 'live' ? 'live' : 'na';
            const state = cls === 'off' ? 'Cancelled' : cls === 'done' ? 'Finished' : cls === 'live' ? 'On now' : 'Not started yet';
            const name = `${l.subject || 'Lesson'}${l.timeStr ? ` ${l.timeStr}` : ''} — ${state}`;
            return `<span class="wchip ${cls}" role="img" title="${esc(name)}" aria-label="${esc(name)}"><span class="wt">${esc(l.timeStr || '')}</span><span class="ws">${esc(l.subject || 'Lesson')}</span></span>`;
          }).join('');
          strip += `<div class="wcol${isToday ? ' today' : ''}"><div class="wd"><span>${WDS[d.getDay()]}</span><span class="pr2-mono">${d.getDate()}</span></div>${chips}</div>`;
        }
        weekStrip.innerHTML = strip; weekStrip.hidden = false;
      }

      /* ① focus card — always present (it IS the page's focus). Today's rows render WITHOUT quietJoin,
         so a live row carries the one primary CTA (Join, #8). With no rows today the week strip still
         gives context; only when there is nothing at all do we say so once (#6). */
      this.$('todayMeta').innerHTML = `${WDS[now.getDay()]} <span class="pr2-mono">${now.getDate()} ${MMM[now.getMonth()]}</span>`;
      const rows = todays.map((l) => this._lessonRowHTML(l, now, { recStyle: 'primary' })).join('');
      this.$('todayRows').innerHTML = rows;
      const homeEmpty = this.$('homeEmpty');
      if (!rows && weekStrip.hidden) { homeEmpty.textContent = 'No lessons scheduled yet — they’ll appear here.'; homeEmpty.hidden = false; }
      else homeEmpty.hidden = true;

      /* feedback nudge — its own element BELOW the today card, so "Today's lessons" never lists
         yesterday (#10). Shows from a lesson's START time and stays until the student gives feedback:
           · Priority 1 — TODAY's lesson that has reached its start time and is not yet submitted
             (in-progress OR finished — banner is persistent across the lesson, copy varies by state).
           · Priority 2 (fallback) — the most recent PAST-DAY finished lesson still awaiting feedback.
         "submitted" = backend per-lesson feedbackSubmitted (boolean, independent of ended). Graceful
         degradation: the key is absent until SD-V2-Velo ships it → treated as NOT submitted, no error.
         On submit we set it locally (see submitFeedback handler) so the banner clears immediately; a
         refresh then relies on the backend value. NOTE: uses now >= startInstant (true start) — NOT
         lessonState==='live', which fires 30 min early. */
      const fbNudge = this.$('fbNudge');
      const notSubmitted = (l) => l.feedbackSubmitted !== true;
      /* SFA-CE(SPEC-STUDENT-FEEDBACK-ATTENDED §四 W3「入口显隐只看 feedbackEligible」· MJ 11-10「D 不显示」):
         今天这一支原来只看「开始了没有」,不看可不可评 ⇒ 不在这节课名单上的学生照样被提醒去评。
         加 `feedbackEligible === true` 后与课行按钮(本文件 `data-hw` 那一行)、下拉同一道闸。
         严格布尔真:串 'true' / 1 不算 —— 判不出就不提醒,与后端 E1 的拒绝方向一致。 */
      const todayFb = todays
        .filter((l) => l.status !== 'cancelled' && Number.isFinite(startInstant(l))
          && now.getTime() >= startInstant(l) && l.feedbackEligible === true && notSubmitted(l))
        .sort((a, b) => startInstant(a) - startInstant(b))
        .pop();   // the most recently STARTED qualifying lesson today
      const fb = todayFb
        || lessons.filter((l) => l.dateStr !== todayK && lessonState(l, now) === 'done'
          && l.feedbackEligible === true && notSubmitted(l)).pop();   // SFA-CE:同上,严格布尔真(gate r1 blocking①)
      if (fb) {
        const ended = Number.isFinite(endInstant(fb)) && now.getTime() > endInstant(fb);
        const tx = ended
          ? `How was <b>${esc(fb.subject)}</b>${(fb.dateStr && fb.dateStr !== todayK) ? ` on ${esc(dayShort(fb.dateStr))}` : ' today'}? A minute of feedback helps your tutor.`
          : `<b>${esc(fb.subject)}</b> is on today.`;
        fbNudge.innerHTML = `<svg class="pr2-icon"><use href="#i-msg"/></svg>
          <span class="tx">${tx}</span>
          <button class="pr2-btn primary sm" data-hw="${esc(fb.lessonId)}">How was it?</button>`;
        fbNudge.hidden = false;
      } else fbNudge.hidden = true;

      /* Notifications — in a rail card.
         🔴 STU-EMPTY-VS-UNKNOWN L1-1(spec 合于 pages#1247):空 → **卡仍在场并明说「没有」**,
         不再整张 hidden。原写法是本页最坏的一处同形 —— 它连「没有」都不说,而「后端这条腿
         没查到」与「真的没有通知」在 normalize() 里早已合流成同一个 [](spec §二 根因)。
         ⚠️ P1 只消灭【静默】,消灭不了【同形】:要能说出「没查到」得等腿级状态位(P2)。
         别把这段读成「已经能区分了」,也别为了"省一句"把它改回 hidden。 */
      const nfyWrap = this.$('nfyWrap');
      const ns = D.notifications.slice().sort((a, b) => (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0));
      if (!ns.length) {
        this.$('nfyMeta').textContent = '';
        this.$('notifRows').innerHTML = '<p class="nempty">No notifications yet &mdash; updates from your school appear here.</p>';
        nfyWrap.hidden = false;
      } else {
        const unread = ns.filter((n) => n.unread).length;
        this.$('nfyMeta').innerHTML = unread ? `<span class="pr2-mono">${unread}</span> new` : `${ns.length}`;
        this.$('notifRows').innerHTML = ns.map((n) => `<button class="nrow" data-notif="${esc(n.notifId)}">
          <span class="nt"><span class="n1 ${n.unread ? 'ur' : 'rd'}">${esc(n.title)}</span>${n.body ? `<span class="nb"> &middot; ${esc(n.body)}</span>` : ''}</span>
          <span class="ago">${esc(rel(n.createdAt, now))}</span></button>`).join('');
        nfyWrap.hidden = false;
      }
    }

    /* My Lessons week nav. `target` = a 'YYYY-MM-DD' Monday (or the snapshot's weekStart
       for the current week). For a non-current week not yet cached, fetch it over the bridge
       (getStudentSchedule({weekStart})) and cache by the CANONICAL weekStart the server
       returns — subsequent ±7 paging keys off that, so it can't drift. */
    _loadWeek(target) {
      const snap = this.S.data.schedule.weekStart;
      /* 🔴 2026-09-17 本单(pages#1254)【刻意不碰 `_weekErr` 的置/清点】—— 编排者拆单裁定:
         同形第三次判死(r1 永久卡失败屏 → r2 比错周 → r3 snapshot 重推不清)说明 `_weekErr` 的
         生命周期没有一个**封闭**的置/清点集合,逐个入口补是补不完的。
         ⇒ 那一整类(取数失败置 / snapshot 重推清 / 周切换清 / 本周首读比 canonical 键)**整体拆进单 B**,
         先写 spec 列出全部点位并逐点配格,过 r0 再写码。**本单只改渲染判据,不改状态机。**
         ⚠️ 收窄后本单**留下一个已知未闭的洞**:本周一旦进失败屏就没有出路(失败屏零重试出口、
         `wkThis` 在本周 disabled)。🔴 **「线上暴露面为零」这句【只对本周成立】**(本周不发请求 ⇒
         `_weekErr` 拿不到本周键),**别拿它给非本周的面背书** —— r4 判死过一次:非本周的陈旧失败位
         由 catch 正常置位、**生产可达**,那条已在渲染判据里闭掉(见 `_renderLessons`)。
         而且本周这条也**只在「宿主单次推 snapshot」的前提下**为零(契约参考实现确实只推一次);
         宿主跨周重推使旧失败周滚动成本周 = r3 判死那条,**归单 B**。
         **别在本单里顺手补状态机,那正是被判死三次的做法。** */
      if (!target || target === snap) { this.S.weekStart = null; this._renderWeekViews(); return; }   // current week
      this.S.weekStart = target;
      if (this._weekErr === target) this._weekErr = null;   // retry clears a prior failure
      if (this._weekCache[target]) { this._renderWeekViews(); return; }
      this._weekLoading = target; this._renderWeekViews();
      this._api.getStudentSchedule({ weekStart: target })
        .then((res) => {
          const canon = (res && typeof res.weekStart === 'string') ? res.weekStart : target;
          takeClockSample(res);   // JOIN-SERVER-CLOCK C2:周课表桥回包那一份
          this._weekCache[canon] = (res && Array.isArray(res.lessons)) ? res.lessons : [];
          if (this._weekLoading === target) this._weekLoading = null;
          // server may floor weekStart to a different Monday → realign to the canonical key
          if (this.S.weekStart === target) this.S.weekStart = (canon === snap) ? null : canon;
          this._renderWeekViews();
        })
        .catch(() => {
          this._weekErr = target;
          if (this._weekLoading === target) this._weekLoading = null;
          this._renderWeekViews();
        });
    }

    /* 当前【正在显示】的那一周 —— 周网格与 Resources 录像块的**唯一**数据源。
       STU-REC1(MJ 报障「Resources 里录像块消失」):此前 _renderResources 直接读 D.schedule.lessons,
       那是 getStudentSnapshot 的【固定本周】;而周网格读的是 _weekCache(getStudentSchedule 翻周结果)。
       两者不同源 → 翻到别的周,周网格换了、Resources 还在看本周,本周恰好没录像就整块消失。
       cached 【故意保留 undefined】:undefined = 该周还没取到(loading/error 要靠它区分),[] = 取到了但没课。
       两种返回形状在此收敛:快照给的是 lessons 数组,getStudentSchedule 给的是 {weekStart, weekEnd, lessons},
       _loadWeek 存进 _weekCache 的已经是它的 .lessons —— 所以到这里两边都已是 lesson 数组,不会混用形状。 */
    /* 2026-09-17 L1-5(pages#1247 spec · pages#1254 实施):当前显示周的 canonical 键 —— **恒非 null**,三级回落。
       第三级(本地推导本周一)是为「整校静默」存在的:后端一条腿都没回时 `schedule.weekStart`
       是 null(normalize 对非字符串一律给 null),前两级都取不到值。 */
    _weekKey() {
      const sch = (this.S.data && this.S.data.schedule) || {};
      return this.S.weekStart || sch.weekStart || dKey(mondayOf(new Date(this._nowMs())));
    }

    _weekView() {
      const D = this.S.data;
      const snapWeek = D.schedule.weekStart;
      const isCurrent = !this.S.weekStart || this.S.weekStart === snapWeek;
      const v = {
        isCurrent,
        weekStart: isCurrent ? snapWeek : this.S.weekStart,
        cached: isCurrent ? D.schedule.lessons : this._weekCache[this.S.weekStart],
      };
      /* SFA-CE(CT-SFA-FEEDBACK-LESSONS v1.0 · C4):把【这一周画出来的课】按 lessonId 记下来,
         好让课行上的「How was it?」在翻到上周时也找得到那一节(翻周回包不带 feedbackLessons 这个键)。
         🔴 读的是本地的 v.cached,不是 this._weekCache —— 周导航状态族是封闭面(tests/arch/week-state-surface),
            新开一个读点要先在 SPEC-2026-09-17-stu-weekerr-lifecycle-ce 的 P 表里认领;这里不需要那个,
            屏上画了什么就记什么,反而更贴「入口只给看得见的课」。只增不删:翻回本周不丢上周那几节。 */
      /* 🔴 先清后填(gate #2035 r1 nit 3 · 编排者 11-14 裁 (a)):只留【当前这一周画出来的】课。
         只增不删会把上一周的旧课对象留着,它的 feedbackEligible 是上次取数时的值 —— 翻回本周后
         从别处点进来还能拿到那个陈旧判断。每次重画都重建,屏上有什么就是什么。 */
      this._fbSeen = {};
      if (Array.isArray(v.cached)) {
        v.cached.forEach((l) => { if (l && l.lessonId != null) this._fbSeen[String(l.lessonId)] = l; });
      }
      return v;
    }

    /* 周相关的两块要一起重画 —— 少画一块就是 STU-REC1 那个 bug 本身。
       (录像块已改为全量 getMyRecordings、不再跟周走,但周网格与 Resources 的其余部分仍共用 _weekView。) */
    _renderWeekViews() { this._renderLessons(); this._renderResources(); }

    /* 形态 A:全量录像。懒加载 —— 只有真的看 Resources 时才发一次请求,失败不重试(用户可点重试)。
       _recState:'idle' 未取 | 'loading' | 'ok' | 'error' 取失败 | 'unavailable' 后端还没这个方法。
       ⚠️ 'error' 与 'unavailable' 必须与「真的没有录像」分开表达(07-27 规约:用户看到"什么都没有"时,
       必须能区分【本来就没有】和【取失败了】)。 */
    _ensureRecordings() {
      if (this._recState && this._recState !== 'idle') return;
      this._recState = 'loading';
      /* D2 回帧闸(判据与实测见 docs/SPEC-2026-09-29-stu-bridge-first-dispatch-ce.md §四):pr-config 是宿主【写】的,证明不了它在【听】⇒ 回帧前入队,队长 1。
         🔴 `_armLoadWatch()` 必须在【入队分支内、return 之前】(r1 blocking②:写在 return 之后 ⇒ 无装表点 ⇒ 永久 Loading)。
         🔴 `IS_MOCK` 直发不进闸:mock 不经宿主,挂闸会让未登录/dev 预览永久 Loading。 */
      if (this.IS_MOCK) { this._dispatchRecordings(); return; }
      if (!this._hostSeen) { this._recQueued = true; this._armLoadWatch(); return; }
      this._dispatchRecordings();
    }
      /* D2 出队:只在这里真派发;出队前撤销「宿主沉默」的结论(格 HOSTSILENT-REVOKED-ON-LATE-FRAME)。 */
    _flushRecordingsQueue() {
      if (this._recQueued !== true) return;
      this._recState = 'loading';
      this._recQueued = false; this._dispatchRecordings();
    }
    _dispatchRecordings() {
      /* 🔴 只撤【录像这一支】的结论(r1 blocking①):原来无条件 `_settleLoadWatch()` 拆的是**整屏**那张表、
         还会清 `S.timedOut` ⇒ 「帧先到、snapshot 不来」时整屏永久骨架。`S.fed===false` 时整屏的表一律不碰。 */
      this._hostSilent = false;   // D7:出队即撤销「宿主沉默」的结论(格 HOSTSILENT-REVOKED-ON-LATE-FRAME)
      if (this.S.fed === true) this._clearLoadWatch();
      /* D5 请求代际:每发取一个号,回来时号不对就【只确认不结算】—— 没有它,内置 mock 与真桥回包赛跑、谁后到谁赢。 */
      const gen = ++this._recGen;   // ⚠️ 与 D6 清态处的 `_recGen + 1` 刻意【不同形】:变异锚要各自唯一
      this._api.getMyRecordings()
        .then((res) => {
          if (gen !== this._recGen) return;   // D5:旧代 ⇒ 只确认不结算(不写状态、不重绘)
          const list = (res && Array.isArray(res.recordings)) ? res.recordings : [];
          let dropped = 0;                            // D4:本轮因 group 非法丢掉的行数
          // 防御读:只认字符串键;没有 sessionUuid 就播不了,直接丢弃该行(fail-closed,不猜)。
          this._recs = list.map((r) => (r && typeof r === 'object') ? {
            classId: typeof r.classId === 'string' ? r.classId : '',
            subject: typeof r.subject === 'string' && r.subject.trim() ? r.subject.trim() : 'Lesson',
            dateStr: typeof r.lessonDateStr === 'string' ? r.lessonDateStr : '',
            timeStr: typeof r.timeStr === 'string' ? r.timeStr : '',
            sid: typeof r.sessionUuid === 'string' ? r.sessionUuid.trim() : '',
            /* D1:键缺失 ⇒ 'catd'(契约 §4.3.1 原话「旧后端与员工 / QA 腿都不带此键,如实」);
               是字符串但不在两值内 ⇒ 空串,下面连同无 sid 一起丢行。**刻意不转型**:
               `String(r.group)` 会把 `['catchup']` 读成 `'catchup'` 渲进 Catch-up 组,
               数字 42 读成 `'42'` 丢掉 —— 一个放行一个拒,同一条坏输入出两种结果。 */
            group: typeof r.group === 'undefined' ? 'catd'
              : (typeof r.group === 'string' && REC_GROUPS.has(r.group) ? r.group : ''),
          } : null).filter((r) => {
            if (!r || !r.sid) return false;          // 存量判据,一字不动(理由见上面那条防御读注释)
            if (!r.group) { dropped += 1; return false; }
            return true;
          });
          /* D4:只数【group 非法】这一种丢行。无 sid 那种是**存量面**,今天就静默丢 —— 把它也计进来,
             会让「别的学生看板与今天逐像素同」那条验收对已有坏行的学生当场不成立
             (流程改革三条第 1 条:坏输入行为只限新增面,存量健康面不补写)。 */
          this._recDropped = dropped;
          /* 截断标记(形态 B):后端 getMyRecordings 内部有两处 page-cap 的 console.warn(:601/:624),
             撞上限时返回的就是**不完整**的历史。CE 无法从一个裸数组看出这件事,所以这里【宽容读取】
             后端可能给出的任一标记;拿不到标记时 _recTrunc 保持 false,而契约缺口已上报 SD-V2-Velo。
             绝不能把撞上限显示成"就这么多" —— 那又是一次把截断伪装成完整。 */
          const t = res || {};
          this._recTrunc = t.truncated === true || t.hasMore === true || t.capped === true;
          this._recState = 'ok';
          this._renderResources();
        })
        .catch((err) => {
          if (this._recGen !== gen) return;   // D5:旧代的失败同样不结算(写法与 then 侧刻意不同形:变异锚各自唯一)
          // 后端还没发这个方法 → 与"取失败"分开表达,别让学生以为自己没有录像
          const code = String((err && err.message) || '');
          this._recState = /UNROUTED_METHOD|NOT_IMPLEMENTED|not a function/i.test(code) ? 'unavailable' : 'error';
          this._renderResources();
        });
    }

    _renderLessons() {
      const now = new Date(this._nowMs());
      const D = this.S.data;
      const p = D.profile || {};
      const todayK = dKey(now);
      const lessons = D.schedule.lessons.slice().sort((a, b) => sortKey(a) - sortKey(b));

      // week navigation: weekStart null = snapshot's current week; other weeks are fetched
      // over the bridge (getStudentSchedule) and cached by canonical weekStart. today/live
      // are always judged against real now, so a past/future week shows no "today"
      // highlight unless it actually holds today.
      const { isCurrent, weekStart: dispWeek, cached } = this._weekView();   // ← 与 Resources 同源(STU-REC1)
      const monday = parseLocal(dispWeek, '00:00') || mondayOf(now);
      /* 🔴 2026-09-17 STU-EMPTY-VS-UNKNOWN L1-2/L1-5(spec 合于 pages#1247,实施 pages#1254)。这四行的历史值钱,别照直觉改回去:
         原判据是 `!isCurrent && !cached && _weekErr === this.S.weekStart`,**两道闸**把本周挡在
         失败分支外 —— `!isCurrent` 是明写的那道,`!cached` 是隐形的那道(normalize() 保证
         lessons 恒为数组,`[]` 也 truthy ⇒ `!cached` 对本周恒 false)。**两道闸是同一条根因的两个出口。**
         ⚠️ 但**光把两个合取项删掉会造出更坏的新 bug**:剩下的 `_weekErr === this.S.weekStart`
         对本周是 `null === null` **恒真** ⇒ 每个学生打开本周都看到「没查到」。
         ⇒ 判据改成比 **canonical 周键**(`_weekKey()`,恒非 null),而 `_weekErr`/`_weekLoading`
         的初值与清除值都是 `null` ⇒ 「没有显式失败位」时天然不相等。 */
      /* 🔴 2026-09-17 本单(pages#1254)射程 —— r4 裁定后的最终形态,改之前先读这一段:
         **`errored` 这一行【零改动】,与 `_weekErr` 相关的一切(含渲染判据)整体归单 B。**
         理由不是保守:同形四次判死(r1 永久卡失败屏 → r2 比错周 → r3 snapshot 重推不清 →
         r4 非本周陈旧位盖住刚到手的课表)**全部出在失败面**,共同根因是 `_weekErr` 的置/清点
         没有封闭集合 —— **在渲染层一处一处地补,补一次冒一个新面**。失败面整体等单 B 把点位穷举完再动。
         本单只做**加载面**的同一改造(两道闸 + canonical 键):`_weekLoading` 的置/清点本来就只有
         `_loadWeek` 自己那一对,不存在跨入口漂移,所以它不背 `_weekErr` 那个包袱。 */
      const wkKey = this._weekKey();
      const loading = this._weekLoading === wkKey;
      const errored = !isCurrent && !cached && this._weekErr === this.S.weekStart;
      const weekLessons = (cached || []).slice().sort((a, b) => sortKey(a) - sortKey(b));

      const days = [];
      for (let i = 0; i < 5; i++) {
        const d = new Date(monday); d.setDate(d.getDate() + i);
        days.push({ key: dKey(d), wd: WDS[d.getDay()], num: d.getDate(), mon: MMM[d.getMonth()], isToday: dKey(d) === todayK });
      }
      const weekKeys = new Set(days.map((d) => d.key));
      const week = weekLessons.filter((l) => weekKeys.has(l.dateStr));
      const subjects = [...new Set(D.courses.map((c) => c.subject).filter(Boolean))];

      this.$('lessonsSub').innerHTML =
        `Week of <span class="pr2-mono">${dMon(days[0].key)} &ndash; ${dMon(days[4].key)}</span>` +
        ` &middot; Join links appear <span class="pr2-mono">30</span> min before start` +
        (p.productLabel ? ` &middot; ${esc(p.productLabel)}${subjects.length ? `, <span class="pr2-mono">${subjects.length}</span> subject${subjects.length > 1 ? 's' : ''}` : ''}` : '');
      this.$('weekMeta').textContent = isCurrent ? `w/c ${dMon(days[0].key)}`
        : `w/c ${dMon(days[0].key)} · ${String(this.S.weekStart) < String(D.schedule.weekStart) ? 'past' : 'upcoming'}`;
      const wkThis = this.$('wkThis'); if (wkThis) wkThis.disabled = isCurrent;
      const wkWhy = this.$('wkWhy'); if (wkWhy) wkWhy.hidden = !isCurrent;   // R1:灰的那一刻原因句才在屏上

      const grid = this.$('sgrid'), list = this.$('slist'), empty = this.$('weekEmpty'), legend = this.$('weekLegend');
      if (loading || errored) {
        grid.innerHTML = ''; list.innerHTML = ''; grid.style.display = 'none'; list.style.display = 'none';
        legend.style.display = 'none'; empty.hidden = false;
        empty.textContent = loading ? 'Loading this week…' : 'Couldn’t load this week. Please try again.';
      } else if (!week.length) {
        grid.innerHTML = ''; list.innerHTML = ''; grid.style.display = 'none'; list.style.display = 'none';
        empty.hidden = false; legend.style.display = 'none';
        // STU-17: a BOUND student with zero lessons THIS week gets an "Ask us to check" button → the same
        // enrolment-check dialog the unbound state uses. Only for the current week (not prev/next nav).
        empty.innerHTML = `<span class="we-t">${isCurrent ? 'No lessons scheduled this week.' : 'No lessons scheduled for this week.'}</span>`
          + (isCurrent ? ` <button type="button" class="pr2-btn ghost sm" id="weekEmptyAsk"><span class="lbl">Ask us to check</span></button>` : '');
      } else {
        grid.style.display = ''; list.style.display = ''; empty.hidden = true; legend.style.display = '';
        // §3: 5 day-columns (no left time axis) — each lesson cell carries its own time
        grid.innerHTML = days.map((d) => {
          const dl = week.filter((x) => x.dateStr === d.key).sort((a, b) => sortKey(a) - sortKey(b));
          const cells = dl.length ? dl.map((l) => {
            const st = lessonState(l, now);
            let extra = '';
            if (st === 'live') extra = `<div class="cx"><span class="pr2-status" data-st="lesson-live"><i></i>Live</span>${l.joinUrl ? `<button class="pr2-btn primary sm" data-join="${esc(l.lessonId)}">Join</button>` : ''}</div>`;
            else if (st === 'cancelled') extra = `<div class="cx"><span class="pr2-status" data-st="lesson-cancelled"><i></i>Cancelled</span></div>`;
            else { const rico = recordingButton(l, now, 'icon'); if (rico) extra = `<div class="cx">${rico}</div>`; }   // REC-01/③: a done lesson with a recording → compact play icon
            return `<div class="sgc${st === 'live' ? ' live' : ''}"><div class="ct">${esc(l.timeStr || '')}</div><div class="cs">${esc(l.subject)}</div><div class="cn">${esc(l.teacherName || '')}</div>${extra}</div>`;
          }).join('') : `<div class="sgc empty"><span class="dash" aria-hidden="true"></span></div>`;
          return `<div class="sgcol${d.isToday ? ' today' : ''}"><div class="sgh">${d.wd} <span class="pr2-mono">${d.num}</span></div>${cells}</div>`;
        }).join('');

        list.innerHTML = days.map((d) => {
          const dl = week.filter((x) => x.dateStr === d.key);
          const rows = dl.length
            ? dl.map((l) => this._lessonRowHTML(l, now, { recStyle: 'icon' })).join('')
            : `<div class="none">No lessons</div>`;
          return `<div class="sd"><div class="sdh${d.isToday ? ' today' : ''}">${d.wd} <span class="pr2-mono">${d.num} ${d.mon}${d.isToday ? ' &middot; today' : ''}</span></div>${rows}</div>`;
        }).join('');
      }

      /* course cards (FT-032: timetable above, courses below) */
      const findLesson = (id) => lessons.find((l) => String(l.lessonId) === String(id));
      let cards = D.courses.map((c) => {
        const nl = c.nextLessonId ? findLesson(c.nextLessonId) : null;
        const st = nl ? lessonState(nl, now) : null;
        /* 两个字段先过闸再算、再进模板 —— 原先判据是 `pct != null`,而 Math.round(非数字) = NaN
           且 NaN != null 为 true ⇒ 判据被穿透,width:NaN% 让进度条失效、done/total 还会原样上屏。 */
        const pDone = numOrNull(c.progress && c.progress.done);
        const pTotal = numOrNull(c.progress && c.progress.total);
        const pct = (pDone != null && pTotal) ? Math.round((pDone / pTotal) * 100) : null;
        const nextTxt = (nl && (st === 'live' || st === 'next'))
          ? `Next: ${nl.dateStr === todayK ? 'Today' : esc(dayShort(nl.dateStr))} <span class="pr2-mono">${esc(nl.timeStr || '')}</span>`
          : '';
        const attPill = typeof c.attendancePct === 'number' ? `<span class="pr2-att" data-st="${attBand(c.attendancePct)}"><i></i>${c.attendancePct}%</span>` : '';
        // Class ID — the code a student quotes when they contact us. fail-safe: missing/null/wrong-type → "—"
        // (lights up when SD-V2-Velo ships course.classId). Always shown so the student knows where to find it.
        const classId = (typeof c.classId === 'string' && c.classId.trim()) ? esc(c.classId.trim()) : '—';
        return `<div class="pr2-card crs">
          <div class="crs-h"><span class="nm">${esc(c.subject || 'Course')}</span>${c.productLabel ? `<span class="pr2-pill ghost">${esc(c.productLabel)}</span>` : ''}</div>
          <div class="crs-tut">with <b>${esc(c.teacherName || 'your tutor')}</b>${c.productLabel ? ` &middot; ${esc(c.productLabel)}` : ''}</div>
          <div class="crs-cid">Class ID <span class="pr2-mono">${classId}</span></div>
          ${Number.isFinite(pct) ? `<div class="crs-prog"><div class="pl"><span class="pr2-caps">This half-term</span><span class="pr2-mono">wk ${esc(pDone)} of ${esc(pTotal)}</span></div><div class="pr2-meter"><span class="fill" style="width:${Math.max(0, Math.min(100, pct))}%"></span></div></div>` : ''}
          ${c.nowStudying ? `<div class="crs-now">Now: <b>${esc(c.nowStudying)}</b></div>` : ''}
          ${(nextTxt || attPill) ? `<div class="crs-ft"><span class="nx">${nextTxt}</span>${attPill}</div>` : ''}
        </div>`;
      }).join('');

      cards += D.courses.length
        ? `<div class="pr2-card" style="grid-column:1/-1"><div class="pr2-empty">
            <div class="disc"><svg class="pr2-icon"><use href="#i-book"/></svg></div>
            <h3>That&rsquo;s everything for this term</h3>
            <p>Want to add another subject? Your school can arrange it &mdash; ask your key adult, or raise a ticket and we&rsquo;ll help.</p>
            <a data-goto="support" data-anchor="add-subject" href="#support/add-subject">Go to Support &rarr;</a></div></div>`
        : `<div class="pr2-card" style="grid-column:1/-1"><div class="pr2-empty">
            <div class="disc"><svg class="pr2-icon"><use href="#i-book"/></svg></div>
            <h3>No courses yet</h3>
            <p>Your school is setting things up. Your courses and timetable will appear here as soon as they&rsquo;re confirmed.</p></div></div>`;
      this.$('courses').innerHTML = cards;
      // (removed a vestigial _renderChrome() call here — course-card links are now
      // internal data-sec hrefs, so there are no cross-CE hrefs to refresh)
    }

    _renderResources() {
      const D = this.S.data;
      const groups = D.resources.filter((g) => (g.items || []).length);   // §4: 空科目组省略
      const total = groups.reduce((n, g) => n + g.items.length, 0);
      this.$('resSub').innerHTML = total
        ? `<span class="pr2-mono">${total}</span> guide${total > 1 ? 's' : ''} &amp; pack${total > 1 ? 's' : ''} from your tutors`
        : 'Guides &amp; packs from your tutors';
      const iconOf = (k) => k === 'video' ? 'i-video' : k === 'link' ? 'i-open' : 'i-file';
      // REC-01/②: a "Lesson recordings" block at the top — reuses the snapshot's existing per-lesson
      // recording mapping (no new contract). Only shown when there are watchable recordings (fail-safe).
      const now = new Date(this._nowMs());
      // STU-REC1: 读【当前显示周】,与周网格同源 —— 翻周时这里跟着变。以前这里写死 D.schedule.lessons
      // (快照的固定本周),翻到别的周就还在看本周,本周没录像便整块消失。
      /* ══ 形态 A(MJ 07-28 拍板):全部录像 + 科目筛选 + 日期筛选 ══
         数据源从「这一周的课」换成后端 getMyRecordings() —— 它自带 subject、不受周窗口限制,
         所以 STU-REC1 那个「翻到没课的周就整块消失」的形状从根上不存在了。
         注意本块【不再】读 _weekView():录像与周网格从此解耦,这是刻意的。 */
      this._ensureRecordings();
      const all = this._recs || [];
      const f = this._recFilter || (this._recFilter = { subject: '', days: '' });
      const cutoff = f.days ? (now.getTime() - Number(f.days) * 86400000) : null;
      const recDate = (r) => { const d = parseLocal(r.dateStr, r.timeStr || '00:00'); return d ? d.getTime() : NaN; };
      const recs = all
        .filter((r) => !f.subject || r.subject === f.subject)
        .filter((r) => { if (!cutoff) return true; const t = recDate(r); return !Number.isFinite(t) || t >= cutoff; })
        .sort((a, b) => (recDate(b) || 0) - (recDate(a) || 0));
      const subjects = [...new Set(all.map((r) => r.subject).filter(Boolean))].sort();
      /* D7:「宿主一直没回帧」复用**既有** error 文案收口,不新增文案面。`_hostSilent` 排在 `_recState` 之前
         —— 那一发还在队列里、`_recState` 仍是 'loading',而屏上不许停在 Loading 不结束。 */
      const st = this._hostSilent === true ? 'error' : (this._recState || 'idle');
      const filtering = !!(f.subject || f.days);
      /* D2:行渲染抽成一处 —— 两组共用同一个 rrow,不许各拼一份(两份早晚漂,且「Catch-up 组的行长得不一样」
         会是下一个 bug)。cd 用 `!== 'catchup'` 而不是 `=== 'catd'`:归一处已把值域闭合到两值,
         这里再写一次 'catd' 就是第二个真源。 */
      const rrow = (r) => {
        const when = [r.dateStr ? dMon(r.dateStr) : '', r.timeStr].filter(Boolean).join(' · ');
        return `<div class="rrow">
              <svg class="pr2-icon rt"><use href="#i-video"/></svg>
              <div class="rb"><div class="r1">${esc(r.subject)}</div>${when ? `<div class="r2 pr2-mono">${esc(when)}</div>` : ''}</div>
              <div class="acts"><button class="pr2-btn primary sm" data-rec="${esc(r.sid)}">Watch recording</button></div>
            </div>`;
      };
      const rrows = (ls) => `<div class="rrows">${ls.map(rrow).join('')}</div>`;
      const cu = recs.filter((r) => r.group === 'catchup');
      const cd = recs.filter((r) => r.group !== 'catchup');

      /* 空态三分(07-27 规约 + #221/#226 同款):真的没有 / 取失败降级 / 还没上线 —— 绝不混成一句。
         再加第四种:有数据但被筛掉了(那是用户自己的筛选,不是系统的空)。 */
      const note = (html) => `<div class="pr2-card"><div class="res-none" style="padding:14px 16px"><p>${html}</p></div></div>`;
      let recBody = '';
      if (st === 'loading' || st === 'idle') recBody = note('Loading your recordings&hellip;');
      else if (st === 'error') recBody = note(REC_FAIL_HTML);
      else if (st === 'unavailable') recBody = note('Lesson recordings aren&rsquo;t switched on for your account yet. Nothing is missing &mdash; there&rsquo;s just nothing to show here so far.');
      /* STU-REC-EMPTY-PACKAGE(编排者 2026-10-17 批,Bug 提交 NO.016):这一句原本是
         No recordings yet — once a lesson has been recorded it shows up here,对【永远不会有】的
         学生那是假承诺:回放按课程套餐开放,不在套餐里的班一条也进不了这个列表(判据在后端)。
         🔴 为什么不按原因分两句说:后端 getMyRecordings 的四条空路径 —— 没有任何班 / 窗口内零录像 /
         类目门滤空 / 特权腿空 —— 返回的东西逐字节同形(只有一个空的 recordings 数组,连个原因位都没有),
         CE 无从区分。所以这句必须写成【两种空态下都为真】的条件句:先交代开放范围,再说有的话什么时候出现。
         文案刻意不写内部类目名:这份产物整份发公开 Pages,且那个分类名对学生没有意义(编排者 01:45 ②)。
         保留期仍读常量,不写死数字 —— 它与下面筛选器的 Last N days 必须同源。 */
      /* D1 · D4:拿到了非空数组、却每一行的 group 都不合形 ⇒ 走【与取数失败逐字同一句】。
         它必须排在下面那条空态句【之前】:那句说的是「录像按套餐开放」,对一个后端明明回了数据、
         只是 CE 一行都用不了的学生,那是**谎**。两句字面不同,所以测试断得开(格 SC-ALL-GROUPS-BAD-FAILS-VISIBLY)。 */
      else if (!all.length && this._recDropped > 0) recBody = note(REC_FAIL_HTML);
      else if (!all.length) recBody = note(`Lesson recordings are included with certain course packages only. If your course includes them, a recording appears here the morning after each lesson and stays for ${REC_WINDOW_LABEL}.`);
      /* Q4(编排者 11-05 21:11 裁 A):筛空只出【整块一句】,不按组各出一句。 */
      else if (!recs.length) recBody = note('No recordings match this filter. <button class="pr2-btn ghost sm" data-recclear="1">Clear filters</button>');
      /* D2:零 `'catchup'` 行 ⇒ 与今天**逐节点同**的单层扁平列表(Q1 裁 A:另一组不出标题)。
         这一支刻意**不复用**下面那支的拼法 —— 多一层容器或多一个标题节点,「逐像素同」就不成立了,
         而那是派单验收里唯一一条关于「没被这个功能碰到的学生」的保证。 */
      else if (!cu.length) recBody = `<div class="pr2-card">${rrows(cd)}</div>`;
      else recBody = `<div class="pr2-card"><h4 class="rgrp">${esc(REC_CATCHUP_TITLE)}</h4>${rrows(cu)}${cd.length ? rrows(cd) : ''}</div>`;

      /* 撞了后端 page-cap = 拿到的是【不完整】的历史。绝不能显示成"就这么多"。 */
      /* D4:截断与丢行共用这一句 —— 两者对学生是同一件事「你看到的不是全部」。
         判不出就标(fail-closed):少标一次 = 把不完整伪装成完整,那正是上面那条疤骂的事。 */
      const truncNote = (st === 'ok' && (this._recTrunc || this._recDropped > 0))
        ? note('Showing the most recent recordings &mdash; <strong>this list may not be complete</strong>. If an older lesson is missing, ask us and we&rsquo;ll pull it up.')
        : '';

      const filterBar = (st === 'ok' && all.length) ? `
          <div class="resfilt">
            <select id="recSubj" aria-label="Filter recordings by subject">
              <option value=""${f.subject ? '' : ' selected'}>All subjects</option>
              ${subjects.map((x) => `<option value="${esc(x)}"${f.subject === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}
            </select>
            <select id="recDays" aria-label="Filter recordings by date">
              <option value=""${f.days ? '' : ' selected'}>All dates</option>
              <option value="7"${f.days === '7' ? ' selected' : ''}>Last 7 days</option>
              <option value="30"${f.days === '30' ? ' selected' : ''}>Last 30 days</option>
              <option value="${REC_WINDOW_DAYS}"${f.days === String(REC_WINDOW_DAYS) ? ' selected' : ''}>Last ${REC_WINDOW_LABEL}</option>
            </select>
            ${filtering ? `<button class="pr2-btn ghost sm" data-recclear="1">Clear</button>` : ''}
          </div>` : '';

      /* REC-UI② 常驻时间预期(MJ 08-03 现场提,QE 诊断成因)。
         成因不是故障:录像每晚 02:00 定时同步入库,所以课后 11–26 小时才出现在这个列表里。
         ⚠️ 所以文案【不能】写成「稍后刷新 / 请再试一次」—— 那会诱导学生反复刷新等一件
            今晚才会发生的事。写明确的时间预期,他就知道明早再来。
         ⚠️ 位置刻意是【常驻】而不是只挂空态:列表非空时同样需要它 ——「列表里有 5 条、
            但昨天那节不在」正是最会来问的那一种。
         只在 st==='ok' 出:loading 时它是噪音,error/unavailable 时那两句自己拥有整个画面
         (且 unavailable 下说「明早就有」是撒谎)。
         刻意【不】在这里重复保留期:保留期归空态那句和筛选器的 Last N days 管,
         这一句只回答「什么时候会出现」。 */
      const whenNote = st === 'ok'
        ? '<div class="rec-when">Recordings appear the next morning &mdash; lessons are added to this list overnight.</div>'
        : '';
      const recHtml = `
        <section class="blk">
          <div class="pr2-caps">Lesson recordings${st === 'ok' && recs.length ? ` &middot; <span class="pr2-mono">${recs.length}</span>` : ''}</div>
          ${whenNote}${filterBar}${truncNote}${recBody}
        </section>`;
      this.$('resGroups').innerHTML = recHtml + (groups.length ? groups.map((g) => `
        <section class="blk">
          <div class="pr2-caps">${esc(g.subject || 'Resources')} &middot; <span class="pr2-mono">${g.items.length}</span></div>
          <div class="pr2-card"><div class="rrows">${g.items.map((it) => `
            <div class="rrow">
              <svg class="pr2-icon rt"><use href="#${iconOf(it.kind)}"/></svg>
              <div class="rb"><div class="r1">${esc(it.title)}</div>${it.metaLabel ? `<div class="r2 pr2-mono">${esc(it.metaLabel)}</div>` : ''}</div>
              <div class="acts">
                ${resUrlOf(it) ? `<button class="pr2-btn ghost sm" data-res="${esc(it.resourceId)}" data-mode="open">Open</button>`
                  : `<span class="res-nolink">Link missing &mdash; ask us</span>`}
                ${resUrlOf(it, 'download') ? `<button class="pr2-btn ghost sm" data-res="${esc(it.resourceId)}" data-mode="download"><svg class="pr2-icon" style="width:13px;height:13px"><use href="#i-download"/></svg>Download</button>` : ''}
              </div>
            </div>`).join('')}</div></div>
        </section>`).join('')
        : `<div class="res-none"><p>No resources yet &mdash; your tutors add guides here as your course moves along.</p></div>`);
    }

    /* fill the Subject/Status dropdowns from the full report history, sync control values
       to state, drop stale selections, and toggle the Clear button + reveal the bar. */
    _syncRepFilter(allItems) {
      const subjEl = this.$('rfSubject'), statEl = this.$('rfStatus'),
        fromEl = this.$('rfFrom'), toEl = this.$('rfTo'), clearEl = this.$('rfClear'), barEl = this.$('repFilter');
      if (!subjEl) return;
      const f = this.S.repFilter;
      const subjects = [...new Set(allItems.map((r) => r.subject).filter(Boolean))].sort();
      const statuses = [...new Set(allItems.map((r) => r.status).filter(Boolean))].sort();
      if (f.subject && !subjects.includes(f.subject)) f.subject = '';   // drop filters the data no longer has
      if (f.status && !statuses.includes(f.status)) f.status = '';
      const opts = (arr, all) => `<option value="">${all}</option>` +
        arr.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
      subjEl.innerHTML = opts(subjects, 'All subjects'); subjEl.value = f.subject;
      statEl.innerHTML = opts(statuses, 'All statuses'); statEl.value = f.status;
      fromEl.value = f.from || ''; toEl.value = f.to || '';
      if (clearEl) clearEl.hidden = !(f.subject || f.status || f.from || f.to);
      if (barEl) barEl.hidden = !this.S.repFilterOpen;   // §5: default collapsed, Filter ↓ toggles
      const btn = this.$('repFiltBtn'); if (btn) btn.setAttribute('aria-expanded', this.S.repFilterOpen ? 'true' : 'false');
    }

    _renderReports() {
      const D = this.S.data;
      const allItems = D.reports.items.slice().sort((a, b) =>
        (String(b.dateStr) + (b.timeStr || '')).localeCompare(String(a.dateStr) + (a.timeStr || '')));
      const total = allItems.length;
      const shownTotal = D.reports.totalCount != null ? D.reports.totalCount : total;

      const rowsEl = this.$('repRows'), pagerEl = this.$('repPager');
      const statsEl = this.$('repStats'), spotEl = this.$('repSpot'), filterEl = this.$('repFilter');
      if (!total) {
        statsEl.hidden = true; spotEl.hidden = true; if (filterEl) filterEl.hidden = true;
        this.$('repMeta').textContent = '';
        rowsEl.innerHTML = `<div class="pr2-empty">
          <div class="disc"><svg class="pr2-icon"><use href="#i-file"/></svg></div>
          <h3>No lesson reports yet</h3>
          <p>After each lesson your tutor writes a short report &mdash; they&rsquo;ll appear here.</p></div>`;
        pagerEl.hidden = true; return;
      }

      // filters (v2.3): dropdowns are filled from the full history; filtering narrows the
      // LIST only — the term stats strip + latest-report spotlight stay full-term.
      this._syncRepFilter(allItems);
      const f = this.S.repFilter;
      const active = !!(f.subject || f.status || f.from || f.to);
      const items = allItems.filter((r) =>
        (!f.subject || r.subject === f.subject) &&
        (!f.status || r.status === f.status) &&
        (!f.from || String(r.dateStr) >= f.from) &&
        (!f.to || String(r.dateStr) <= f.to));
      const total2 = items.length;
      // coming-soon demoted from a first-position card to a one-line meta note (v2.2.1)
      this.$('repMeta').textContent = active
        ? `${total2} of ${shownTotal} lesson${shownTotal === 1 ? '' : 's'} match`
        : `${shownTotal} lesson${shownTotal === 1 ? '' : 's'}${D.reports.termlyComingSoon ? ' · termly summaries arrive next term' : ''}`;

      /* §5 stats strip (.pr2-kpis 3-col): Reports·term / Attended (green) / Missed (red) */
      /* SD-REPORT-STATUS-WHITELIST(冻结契约 velo#1797 §八 CE 表):Attended 由【白名单数】得出,
         不再是「总数 − Missed」那个黑名单减法 —— 上游新加一个状态(实例:学生被排进错误的班那种行)
         就会被算进 Attended,线上实测差 1。数字面而不是数「非 Missed」,新状态只会不计,不会误计。
         字面精确比对、不做大小写归一:与后端那张存储字面表同口径,放宽等于把闸往松的方向改。
         瓦片「Reports · term」读的 totalCount 在后端合入后语义变为【已过滤】总数,取值点不改(契约 §八)。 */
      const missedN = allItems.filter((r) => r.status === 'Missed').length;
      const attendedN = allItems.filter((r) => r.status === 'Attended').length;
      statsEl.hidden = false;
      statsEl.innerHTML = `
        <div class="pr2-kpi"><div class="lab">Reports &middot; term</div><div class="val"><b>${shownTotal}</b></div></div>
        <div class="pr2-kpi"><div class="lab">Attended</div><div class="val"><b class="g">${attendedN}</b></div></div>
        <div class="pr2-kpi"><div class="lab">Missed</div><div class="val"><b class="${missedN ? 'r' : ''}">${missedN}</b></div></div>`;

      /* §5 latest-report spotlight — the tutor's voice leads */
      const trunc = (s, n) => { s = String(s || '').trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
      const top = allItems[0];
      const repNew = D.notifications.some((n) => n.unread && n.kind === 'report');
      spotEl.hidden = false;
      spotEl.innerHTML = `
        <div class="pr2-caps sp-cap">Latest report${repNew ? ` <span class="pr2-pill" data-st="new">New</span>` : ''}</div>
        <div class="sp-h">${esc(top.subject || 'Lesson')}${top.teacher ? ` with ${esc(top.teacher)}` : ''}</div>
        <div class="sp-m"><span class="pr2-mono">${esc(dayShort(top.dateStr))}${top.timeStr ? ` &middot; ${esc(top.timeStr)}` : ''}</span></div>
        ${top.lessonContent ? `<p class="rep-quote">${esc(trunc(top.lessonContent, 240))}</p>` : ''}
        <div class="sp-a"><button class="pr2-btn primary sm" data-report="${esc(top.reportId)}"><svg class="pr2-icon" style="width:13px;height:13px"><use href="#i-eye"/></svg>Read the full report</button>
          <button class="pr2-btn ghost sm" data-repsubj="${esc(top.subject || '')}">All ${esc(top.subject || 'reports')} reports</button></div>`;

      // filtered to nothing → keep the term stats + spotlight, note no matches in the log
      if (!total2) {
        rowsEl.innerHTML = `<div class="pr2-empty">
          <div class="disc"><svg class="pr2-icon"><use href="#i-file"/></svg></div>
          <h3>No reports match your filters</h3>
          <p>Try widening the dates or clearing a filter.</p></div>`;
        pagerEl.hidden = true; return;
      }

      // server "load more" mode (reports.hasMore is a real boolean) shows the whole loaded set and pulls
      // the next batch on demand; legacy mode keeps the client 25/page numbered pager. fail-safe: no
      // hasMore field → serverMode false → legacy behaviour, unchanged.
      const serverMode = D.reports.hasMore !== undefined;
      const pages = serverMode ? 1 : Math.max(1, Math.ceil(total2 / PAGE_SIZE));
      if (this.S.repPage > pages) this.S.repPage = pages;
      const page = this.S.repPage;
      const slice = serverMode ? items : items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

      /* month stats over the shown (filtered) set so group heads match the rows */
      const mStats = {};
      for (const r of items) {
        const m = monthLabel(r.dateStr);
        (mStats[m] = mStats[m] || { n: 0, miss: 0 }).n++;
        if (r.status === 'Missed') mStats[m].miss++;
      }

      let html = '', lastMonth = '';
      for (let i = 0; i < slice.length; i++) {
        const r = slice[i];
        const gi = (page - 1) * PAGE_SIZE + i;   // global index in the sorted history
        const m = monthLabel(r.dateStr);
        if (m !== lastMonth) {
          const ms = mStats[m] || { n: 0, miss: 0 };
          html += `<div class="rmonth">${esc(m)} <span class="mstat">&middot; ${ms.n} lesson${ms.n === 1 ? '' : 's'}${ms.miss ? ` &middot; <span class="mmiss">${ms.miss} missed</span>` : ''}</span></div>`;
          lastMonth = m;
        }
        const missed = /missed/i.test(String(r.status || ''));   // STU-11 (Kamohelo UAT): case-insensitive so real 'Missed'/'missed' both gate
        // §5: quiet log row — subject title + day·tutor subrow, attendance pill on the right
        html += `<div class="reprow" data-report="${esc(r.reportId)}" role="button" tabindex="0"
            aria-label="Open lesson report: ${esc(r.subject)} ${esc(dayShort(r.dateStr))}">
          <div class="rb">
            <div class="r1">${esc(r.subject || 'Lesson')}</div>
            <div class="r2">${esc(dayShort(r.dateStr))}${r.teacher ? ` &middot; ${esc(r.teacher)}` : ` &middot; <span class="pr2-mono">${esc(r.timeStr || '')}</span>`}</div>
          </div>
          ${missed ? '' : `<div class="rquiz" role="group" aria-label="Lesson quiz: pre ${pctFromUnit(r.quizStart)}, post ${pctFromUnit(r.quizEnd)}">
            <span class="qz"><span class="ql">Pre</span><b class="pr2-mono">${pctFromUnit(r.quizStart)}</b></span>
            <span class="qz"><span class="ql">Post</span><b class="pr2-mono">${pctFromUnit(r.quizEnd)}</b></span>
          </div>`}
          <span class="pr2-att" data-st="${missed ? 'att-risk' : 'att-high'}"><i></i>${esc(r.status || 'Attended')}</span>
          <svg class="pr2-icon chev"><use href="#i-arrow"/></svg>
        </div>`;
      }
      rowsEl.innerHTML = html;

      if (serverMode) {
        // "load more" pulls the next server batch (20) and appends; hidden once the server has no more.
        if (D.reports.hasMore) {
          pagerEl.hidden = false;
          // 1a:失败态是分页栏【内】的 inline 三态 —— 不新增载体、不动分页栏在场性(验收 B1)。
          //     重试走同一个 [data-loadmore],offset 仍按 items.length 现算;失败路径不追加任何行
          //     ⇒ 天然是同一个 offset,不跳批也不重复追加(验收 B2)。
          pagerEl.innerHTML = `<span class="pgsum">${total2} shown</span>`
            + (this._repErr ? `<span class="sc-err pr2-msg" data-st="err" id="repErr"><span class="msg">${this._repErr === 'binding'
                ? 'We couldn&rsquo;t identify your student record.' : 'Couldn&rsquo;t load more just now.'}</span></span>` : '')
            // binding 档不给 Try again:重试解决不了「认不出你」,给的是求助出口(与未绑定门同一个对话框)。
            + (this._repErr === 'binding'
                ? `<button type="button" class="pr2-btn ghost sm" id="repAskCheck"><span class="lbl">Ask us to check</span></button>`
                : `<button type="button" class="pr2-btn ghost sm" data-loadmore ${this._repLoading ? 'disabled aria-busy="true"' : ''}>${this._repLoading ? 'Loading&hellip;' : (this._repErr ? 'Try again' : 'Load more')}</button>`);
        } else { pagerEl.hidden = true; }
        return;
      }
      if (total2 <= PAGE_SIZE) { pagerEl.hidden = true; return; }
      const from = (page - 1) * PAGE_SIZE + 1, to = Math.min(total2, page * PAGE_SIZE);
      const nums = [];
      for (let i = 1; i <= pages; i++) {
        if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
        else if (nums[nums.length - 1] !== '…') nums.push('…');
      }
      pagerEl.hidden = false;
      pagerEl.innerHTML = `<span class="pgsum">${from}&ndash;${to} of ${total2}</span>
        <nav class="pr2-pager" aria-label="Report pages">
          <button type="button" aria-label="Previous" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>&lsaquo;</button>
          ${nums.map((n) => n === '…' ? `<span class="gap">&hellip;</span>`
            : `<button type="button" data-page="${n}" ${n === page ? 'aria-current="page"' : ''}>${n}</button>`).join('')}
          <button type="button" aria-label="Next" data-page="${page + 1}" ${page === pages ? 'disabled' : ''}>&rsaquo;</button>
        </nav>`;
    }

    /* ═══════════════ CARE (ported from student-care.js) ═══════════════ */

    /* STU-SYNC-RETRY · CT-041(d / v1.1.1 d′ / v1.1.2 §九 d″):工单那一路读不到时画【读不出态】,
       **不许画「No tickets yet」**(那句与「真的没有工单」逐字同形,§78 点名要根除)。三件事分开判,别压成一句:
         · `tickets` 是数组 ⇒ 照它渲染(**空数组是合法答案**「你还没有工单」,该画空就画空);
         · 不是数组(缺键 / 字符串 / 对象 / 数字同归此类,v1.1.1 §89-90)⇒ **读不出态**,首屏与重取同一条规则;
         · 读失败态下提交工单成功 ⇒ 态**不解除**(v1.1.2 §九 d″);整段理由在 spec 侧 TK-* 头注,页内不占额度。
       🔴 `_tkReal` 当年不能省(gate #1431 r1 blocking①,Architect 实跑;留旧腿收掉后它已无读者,退役另单):内置样例也是走本函数进来的
       (见 `_sample = true` 那一行),无条件留旧会把**样例工单留在真快照之后** —— 一个 authed 学生
       看到编造的工单,比工单区空着坏得多,而且那正是 MOCK-NEVER-OVERWRITES-LIVE 守的那一族。 */
    _applySnapshot(snap, resync) {
      this._snapshot = snap; this._snapshotSeen = true;
      if (Array.isArray(snap.tickets)) { this._tickets = snap.tickets.map(normTicket).filter(Boolean); this._tkReal = !this._sample; this._tkFail = false; }
      else { this._tickets = []; this._tkReal = false; this._tkFail = true; }   // CT-041 d':首屏与重取同一条规则;原「留旧」腿按契约 §82 收掉(效果为空)
      this._renderIdentity(); this._renderTickets();
    }

    /* Personalise the care confirm headers. Topbar identity is owned by the merged
       shell's _renderChrome (home half); this only touches the care-section copy. */
    _renderIdentity() {
      const s = (this._snapshot && this._snapshot.student) || {};
      const first = s.firstName ? String(s.firstName) : '';
      const wb = this.$('wbThanks');
      if (wb) wb.textContent = first ? `Thanks ${first} — we’ve got your check-in` : 'Thanks — we’ve got your check-in';
      const sg = this.$('sgThanks');
      if (sg) sg.textContent = first ? `Thank you for telling us, ${first}` : 'Thank you for telling us';
    }

    _renderTickets() {
      const list = this.$('ticketList');
      const meta = this.$('tkMeta');
      const count = this.$('navCount');
      if (!list || !meta || !count) return;
      if (!this._snapshotSeen && !this.IS_MOCK) {   // live, snapshot not here yet → skeleton
        meta.textContent = '';
        count.hidden = true;
        list.innerHTML = `<div class="pr2-skel">${'<div class="pr2-skrow"><span class="pr2-sk c"></span><div style="flex:1"><div class="pr2-sk l1"></div><div class="pr2-sk l2"></div></div></div>'.repeat(3)}</div>`;
        return;
      }
      if (this._tkFail) { meta.textContent = ''; count.hidden = true; list.innerHTML = TK_READFAIL; if (this.getAttribute('data-degraded') !== DEG_TK_READ) this.setAttribute('data-degraded', DEG_TK_READ); return; }   // 计数不显示为 0(契约 §82)
      if (this.getAttribute('data-degraded') === DEG_TK_READ) this.removeAttribute('data-degraded');   // 收到数组 ⇒ 摘痕(逐字相等)
      const items = this._tickets;
      meta.textContent = items.length ? `${items.length} total` : '';
      const openN = items.filter((t) => t.status === 'open' || t.status === 'in-progress').length;
      count.hidden = openN === 0;
      count.textContent = String(openN);
      if (!items.length) {
        list.innerHTML = `<div class="pr2-empty">
          <div class="disc"><svg class="pr2-icon"><use href="#i-ticket"/></svg></div>
          <h3>No tickets yet</h3>
          <p>Stuck on links, times or tech? Raise a ticket above and we’ll help.</p>
        </div>`;
        return;
      }
      list.innerHTML = items.map((t) => {
        const s = TK_STATUS[t.status] || { label: t.status || 'Open' };   // unknown → 'Open' label
        // ① lifecycle badge: keep the granular LABEL, colour by open/closed bucket via the shared tkloop
        // tokens (amber = still being handled / green = ended). closed = the ended states below.
        const closed = TK_CLOSED.has(t.status);
        const loopSt = closed ? 'tkloop-closed' : 'tkloop-open';
        const cat = TK_CAT_LABEL[t.category] || t.category || '';
        const replyable = !!t.response;                                  // a team reply / completionSummary to show
        const unread = t.hasReply && replyable && this._tkIsUnread(t);
        const dot = unread ? '<span class="tkdot" aria-label="New reply"></span>' : '';
        const chev = replyable ? '<svg class="pr2-icon tkchev"><use href="#i-arrow"/></svg>' : '';
        // ② completionSummary shown INSIDE the card with a FIXED anonymous signature — never a real name.
        const reply = replyable
          ? `<div class="tkreply"><p class="tkrtext">${esc(t.response)}</p><div class="tksig">&mdash; Purple Ruler team</div></div>`
          : '';
        // ③ "不同意结案"一键重开 — closed tickets get a Reopen button (pure front-end: prefills the New
        // request form with Ref # + "Re: subject"). Sits in its own actions row so it doesn't trip the
        // hasreply expand hitbox (the click handler intercepts data-reopen first).
        const reopen = closed
          ? `<div class="tkactions"><button type="button" class="pr2-btn quiet sm" data-reopen="${esc(t.id)}" data-subj="${esc(t.title)}">Reopen</button></div>`
          : '';
        const attrs = replyable ? ` data-tid="${esc(t.id)}" data-upd="${esc(t.updatedAt || '')}"` : '';
        // 时间取【提交时刻】,不是 updatedAt(见 ticketWhen 的注释)。updatedAt 仍用于未读判定,那条不动。
        const when = ticketWhen(t);
        return `<div class="tkrow${replyable ? ' hasreply' : ''}"${attrs}>
          <div class="tkhead">
            <span class="id">${esc(t.id)}</span>
            <div class="tb"><div class="t1">${esc(t.title)}${dot}</div><div class="t2">${esc(cat)}</div></div>
            <span class="pr2-pill" data-st="${loopSt}">${esc(s.label)}</span><span class="ago"${when.title ? ` title="${esc(when.title)}"` : ''}>${esc(when.text)}</span>${chev}
          </div>${reply}${reopen}
        </div>`;
      }).join('');
      this._tkSyncNavDot();
    }
    /* ── ticket reply read-state (localStorage; only ticketId+updatedAt stored — never PII/reply text).
       Namespaced by member so a shared device doesn't leak read-state across students. ── */
    _tkKey() { return 'sd:tkread:' + (this.S.cfg.memberId || 'anon'); }
    _tkReadMap() { try { return JSON.parse(localStorage.getItem(this._tkKey()) || '{}') || {}; } catch { return {}; } }
    _tkIsUnread(t) { return this._tkReadMap()[t.id] !== (t.updatedAt || ''); }
    _tkMarkRead(id, upd) { try { const m = this._tkReadMap(); m[id] = upd || ''; localStorage.setItem(this._tkKey(), JSON.stringify(m)); } catch { /* sandbox */ } }
    _tkSyncNavDot() {
      const any = (this._tickets || []).some((t) => t.hasReply && !!t.response && this._tkIsUnread(t));
      const d = this.$('supDot'); if (d) d.hidden = !any;
    }
    /* ③ Reopen a closed ticket = a NEW request pre-linked to the old one (pure front-end, zero backend
       change). Reveal the New request form (in case the confirm panel was showing), prefill Reference
       Ticket # = original id and Subject = "Re: <original subject>", focus the comment box, and scroll
       the form into view. The student adds their comment and sends = a normal new ticket. */
    _reopenTicket(id, subj) {
      const form = this.$('tkForm'), confirm = this.$('tkConfirm');
      const ref = this.$('tkRef'), subject = this.$('tkSubject'), detail = this.$('tkDetail');
      if (confirm) confirm.classList.remove('on');
      if (form) form.classList.remove('hidden');
      if (ref) ref.value = String(id || '');
      if (subject) subject.value = ('Re: ' + String(subj || '')).slice(0, 60);
      if (form) { try { form.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) { /* sandbox */ } }
      if (detail) { try { detail.focus({ preventScroll: true }); } catch (_) { detail.focus(); } }
    }

    /* SFA-CE(CT-SFA-FEEDBACK-LESSONS v1.0 · C4):按 lessonId 找一节课,三处都找 ——
       本周快照 `schedule.lessons`、本周之前那一窗口 `schedule.feedbackLessons`、以及 `_fbSeen`
       (周网格画过的课:My Lessons 翻到上周那几节,它们的回包按 C4 末条不带 feedbackLessons 这个键)。
       找不到回 null;找到也只是候选,可评与否由调用方看它自己的 feedbackEligible。 */
    _fbLessonById(id) {
      const want = String(id);
      const sch = (this.S && this.S.data && this.S.data.schedule) || {};
      for (const pool of [sch.lessons, sch.feedbackLessons]) {
        if (!Array.isArray(pool)) continue;
        const hit = pool.find((l) => l && l.lessonId != null && String(l.lessonId) === want);
        if (hit) return hit;
      }
      return (this._fbSeen && this._fbSeen[want]) || null;
    }

    /* ── failure copy (never silent; NOT_BOUND per ruling 2026-07-03) ── */
    _errFor(kind, err) {
      const m = String(err && err.message || err || '');
      if (kind !== 'safeguarding' && m === 'NOT_BOUND') return { msg: MSG.notBound, retry: false };
      /* SFA-CE(规格 §九「提交回拒绝码时屏上给一句固定提示、不清空表单」):后端 W1 按 E1 拒时回这些码。
         码在 err.message 上(本 CE 全部错误映射都按 message 取;宿主桥 reject 的就是 new Error(<码>)),
         不在 err.code —— 只读 err.code 的写法在这条路上恒得 undefined,会一律落到 generic。
         入口已按 feedbackEligible 收过一轮,走到这里的多半是「屏上数据旧了」或并发,所以每条都写清楚
         「这一节不行,但总体反馈还能发」,并且一个字都不清学生已经输入的内容(P3-K)。 */
      if (kind === 'feedback' && FB_MSG[m]) return { msg: FB_MSG[m], retry: false };
      if (kind === 'safeguarding') return { msg: MSG.generic + MSG.sgSuffix, retry: true };
      return { msg: MSG.generic, retry: true };
    }

    /* ── care UI wiring (forms + mood picker + safeguarding switch + feedback dialog).
       Drawer / section-nav wiring is owned by the merged shell's _wire. ── */
    _initCare() {
      const sr = this.sr;
      const $ = (id) => sr.getElementById(id);

      /* generic async submit wiring — content is never cleared on failure */
      const showErr = (form, msg, retry) => {
        const box = form.querySelector('.sc-err');
        box.querySelector('.msg').textContent = msg;
        box.querySelector('.sc-retry').hidden = !retry;
        box.hidden = false;
      };
      const hideErr = (form) => { form.querySelector('.sc-err').hidden = true; };
      const setSending = (form, on) => {
        const btn = form.querySelector('button[type="submit"].pr2-btn.primary');
        const lbl = btn.querySelector('.lbl');   // 缺席时只是没有进行时文案,闸仍上、仍还原 —— 不许在这里抛,抛了按钮就永久锁死
        if (on) { if (lbl) { btn.dataset.lbl = lbl.textContent; lbl.textContent = 'Sending…'; } btn.disabled = true; btn.setAttribute('aria-busy', 'true'); form.classList.add('sending'); }
        else { if (lbl && btn.dataset.lbl) lbl.textContent = btn.dataset.lbl; btn.disabled = false; btn.removeAttribute('aria-busy'); form.classList.remove('sending'); }
      };

      const wireSubmit = (cfg) => {
        const form = $(cfg.form), confirm = $(cfg.confirm);
        let busy = false;
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (busy) return;
          hideErr(form);
          const payload = cfg.collect();
          if (!payload) return;                       // gentle inline hint already shown
          if (navigator.onLine === false) { showErr(form, MSG.offline, true); return; }
          busy = true; setSending(form, true);
          try {
            const data = await cfg.send(payload);
            cfg.done(data || {});
            form.classList.add('hidden');
            confirm.classList.add('on');
            try { confirm.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (err) { /* noop */ }
          } catch (err) {
            const { msg, retry } = this._errFor(cfg.kind, err);
            showErr(form, msg, retry);
          } finally {
            busy = false; setSending(form, false);
          }
        });
      };

      /* wellbeing — mood picker */
      const moods = Array.prototype.slice.call(sr.querySelectorAll('.mood'));
      const moodHint = $('moodHint');
      // R5:提示与字段的 aria-invalid 同一个开关,免得只亮一半(字段红框在、提示没出,或反过来)。
      const fieldErr = (hint, field, on) => { hint.hidden = !on; field.setAttribute('aria-invalid', String(on)); };
      moods.forEach((m) => m.addEventListener('click', () => {
        moods.forEach((x) => x.setAttribute('aria-pressed', String(x === m)));
        fieldErr(moodHint, $('moodGroup'), false);
      }));
      wireSubmit({
        kind: 'wellbeing', form: 'wbForm', confirm: 'wbConfirm',
        collect: () => {
          const picked = moods.find((m) => m.getAttribute('aria-pressed') === 'true');
          if (!picked) { fieldErr(moodHint, $('moodGroup'), true); return null; }
          return { mood: picked.getAttribute('data-mood'), note: $('wbNote').value.trim().slice(0, 1000) };
        },
        send: (p) => this._api.submitWellbeing(p),
        done: (d) => { $('wbRcpt').textContent = d.receiptId || ''; },
      });

      /* safeguarding — switch + required detail */
      const sw = $('sgContact');
      const flip = () => sw.setAttribute('aria-checked', String(sw.getAttribute('aria-checked') !== 'true'));
      sw.addEventListener('click', flip);
      sw.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } });
      const sgHint = $('sgHint');
      $('sgDetail').addEventListener('input', () => fieldErr(sgHint, $('sgDetail'), false));
      wireSubmit({
        kind: 'safeguarding', form: 'sgForm', confirm: 'sgConfirm',
        collect: () => {
          const detail = $('sgDetail').value.trim().slice(0, 4000);
          if (!detail) { fieldErr(sgHint, $('sgDetail'), true); return null; }
          return { category: $('sgType').value, detail, allowContact: sw.getAttribute('aria-checked') === 'true' };
        },
        send: (p) => this._api.submitConcern(p),
        done: (d) => { $('sgRcpt').textContent = d.receiptId || ''; },
      });

      /* tickets — required detail; prepend returned ticket to the list */
      const tkHint = $('tkHint');
      $('tkDetail').addEventListener('input', () => fieldErr(tkHint, $('tkDetail'), false));
      // leave parent-gate: 'Leave / time off' is a parent-account action — students can't submit it.
      // Pure front-end gate: hide the submit row + show the notice (no leave category ever reaches Velo).
      const tkCatSel = $('tkCat'), tkLeaveNote = $('tkLeaveNote'), tkSubmitRow = $('tkSubmitRow');
      const applyLeaveGate = () => {
        const leave = tkCatSel.value === 'leave';
        if (tkLeaveNote) tkLeaveNote.hidden = !leave;
        if (tkSubmitRow) tkSubmitRow.hidden = leave;
        const jh = $('tkJoinHelp'); if (jh) jh.hidden = tkCatSel.value !== 'lesson-access';   // STU-JOIN-HELP 入口②
      };
      tkCatSel.addEventListener('change', applyLeaveGate);
      applyLeaveGate();
      wireSubmit({
        kind: 'ticket', form: 'tkForm', confirm: 'tkConfirm',
        collect: () => {
          if (tkCatSel.value === 'leave') return null;   // belt-and-suspenders: leave never submits
          let detail = $('tkDetail').value.trim().slice(0, 2000);
          if (!detail) { fieldErr(tkHint, $('tkDetail'), true); return null; }
          // §8/A#2: Subject is the ticket title. Host adapter now prefers `subject`,
          // falling back to a detail-slice when it's blank (see liaison MSG — until the
          // Velo adapter ships, `subject` is harmlessly ignored and title stays derived).
          const subject = $('tkSubject').value.trim().slice(0, 60);
          // optional 'Reference ticket #' — no new backend field (submitTicket frozen): fold into
          // the description as a [Ref: X] prefix. Sanitise (strip brackets/newlines, cap length).
          const ref = ($('tkRef').value || '').trim().replace(/[[\]\r\n]+/g, '').slice(0, 20);
          if (ref) detail = `[Ref: ${ref}] ${detail}`;
          return { category: tkCatSel.value, detail, subject };
        },
        send: (p) => this._api.submitTicket(p),
        done: (d) => {
          $('tkRcpt').textContent = d.receiptId || '';
          const t = normTicket(d.ticket);
          if (t) { this._tickets.unshift(t); this._renderTickets(); }
        },
      });

      /* confirm → back to a fresh form */
      sr.querySelectorAll('[data-reset]').forEach((b) => b.addEventListener('click', () => {
        const k = b.getAttribute('data-reset');
        const map = { wb: ['wbForm', 'wbConfirm'], sg: ['sgForm', 'sgConfirm'], tk: ['tkForm', 'tkConfirm'] };
        const form = $(map[k][0]), confirm = $(map[k][1]);
        confirm.classList.remove('on'); form.classList.remove('hidden');
        form.reset(); hideErr(form);
        if (k === 'wb') { moods.forEach((x) => x.setAttribute('aria-pressed', 'false')); fieldErr(moodHint, $('moodGroup'), false); }
        if (k === 'sg') { sw.setAttribute('aria-checked', 'true'); fieldErr(sgHint, $('sgDetail'), false); }
        if (k === 'tk') fieldErr(tkHint, $('tkDetail'), false);
      }));

      /* ── feedback dialog ── */
      const dlg = $('fbDlg');
      let fbBusy = false;
      const chipGroups = Array.prototype.slice.call(sr.querySelectorAll('[data-fbq]'));
      chipGroups.forEach((g) => {
        g.querySelectorAll('.pr2-chip').forEach((ch) => ch.addEventListener('click', () => {
          g.querySelectorAll('.pr2-chip').forEach((x) => x.setAttribute('aria-pressed', 'false'));
          ch.setAttribute('aria-pressed', 'true');
        }));
      });
      const chipVal = (q) => {
        const g = sr.querySelector(`[data-fbq="${q}"]`);
        const on = g.querySelector('.pr2-chip[aria-pressed="true"]');
        return !!(on && on.getAttribute('data-v') === 'yes');
      };
      const setChip = (q, yes) => {
        const g = sr.querySelector(`[data-fbq="${q}"]`);
        g.querySelectorAll('.pr2-chip').forEach((x) =>
          x.setAttribute('aria-pressed', String((x.getAttribute('data-v') === 'yes') === yes)));
      };
      const resetFb = () => {
        setChip('enjoyed', true); setChip('tech', false); setChip('needs', true);
        $('fbNote').value = ''; $('fbErr').hidden = true;
        $('fbBody').hidden = false; $('fbDone').hidden = true;
        const lbl = $('fbSend').querySelector('.lbl'); lbl.textContent = 'Send feedback'; $('fbSend').disabled = false; $('fbSend').removeAttribute('aria-busy');
      };
      // build the feedback ctx from a lesson (subject · date time · tutor). fail-safe: blank parts drop out.
      // STU-FB 方案B: build the feedback ctx from a lesson (subject · weekday date time · tutor). blanks drop out.
      const fbCtxOf = (l) => l ? {
        lessonId: l.lessonId != null ? String(l.lessonId) : null,
        subject: l.subject || '', tutor: l.teacherName || '',
        whenLabel: `${l.dateStr ? dayShort(l.dateStr) : ''}${strOrEmpty(l.timeStr) ? ` ${strOrEmpty(l.timeStr)}` : ''}`.trim(),
      } : null;
      /* SFA-CE(CT-SFA-FEEDBACK-LESSONS v1.0 · C4):课下拉 = 本周课(`schedule.lessons`)与本周之前那一窗口
         (`schedule.feedbackLessons`)里 `feedbackEligible === true` 的课,按 lessonId 去重(先见到的留下),
         最近的在前。
         🔴 严格等于布尔真:串 `'true'`、数值 1、对象都不算 —— 判不出就少给可评的课,不多给
            (方向与后端 E1 一致,提交时 W1 还会按 E1 再判一次,下拉只是入口)。
         🔴 2026-11-14 撤掉旧注释「方案B 不看 feedbackEligible(生产里常为空)」:那条口径在本件之前成立,
            SFA-VELO 上线后 `feedbackEligible` 由 E1 现算、不再为空,继续「只看上完没上完」会把没上过这节课的
            学生也放进下拉(MJ 11-10「只给上了课的学生填写的机会」)。
         `feedbackLessons` 为 null / 缺键(旧后端、或后端那一窗口读挂)⇒ 只取本周可评的课,不出错误提示。 */
      const fbCandidateLessons = () => {
        const sch = this.S.data.schedule || {};
        const extra = Array.isArray(sch.feedbackLessons) ? sch.feedbackLessons : [];
        const seen = Object.create(null), out = [];
        ((sch.lessons || []).concat(extra)).forEach((l) => {
          if (!l || l.feedbackEligible !== true) return;
          const id = l.lessonId != null ? String(l.lessonId) : '';
          if (id === '' || seen[id]) return;          // 同一 lessonId 两组都有 ⇒ 只进一次
          seen[id] = 1; out.push(l);
        });
        return out.sort((a, b) => `${b.dateStr || ''}${b.timeStr || ''}`.localeCompare(`${a.dateStr || ''}${a.timeStr || ''}`));
      };
      const pick = $('fbLessonPick'), pickWrap = $('fbPickWrap');
      // reflect the picked option into _fbCtx (→ submit payload lessonId) + the #fbCtx line.
      const syncFbFromPick = () => {
        if (pick.value === 'none') {   // the fixed "Not about a specific lesson" → lessonId null
          this._fbCtx = { lessonId: null }; $('fbCtx').textContent = 'Not about a specific lesson'; return;
        }
        const c = fbCtxOf(this._fbLessons && this._fbLessons[Number(pick.value)]);
        this._fbCtx = c || { lessonId: null };
        $('fbCtx').textContent = c ? [c.subject, c.whenLabel, c.tutor].filter(Boolean).join(' · ') : 'Not about a specific lesson';
      };
      // 方案B: #fbCtx is ALWAYS a lesson dropdown = this week's completed lessons + a fixed "Not about a
      // specific lesson". arg: null (generic → default the most-recent completed lesson) | a lessonId | a
      // {lessonId,…} ctx (nudge / row "How was it?" → preselect that lesson). Empty list → only "not specific".
      this._openFeedback = (arg) => {
        const preId = arg == null ? null : (typeof arg === 'string' ? arg : (arg.lessonId != null ? String(arg.lessonId) : null));
        const lessons = fbCandidateLessons();
        let sel = 'none';
        if (preId != null) {
          let i = lessons.findIndex((l) => String(l.lessonId) === preId);
          /* SFA-CE(CT-SFA-FEEDBACK-LESSONS v1.0 · C4 末两条):从课行「How was it?」打开时,那节课可能不在候选里 ——
             `feedbackLessons` 读挂为 null,或那一行是 My Lessons 翻到上周、课来自 _weekCache(翻周回包不带这个键)。
             那节课**自身** `feedbackEligible === true` ⇒ 把它加进候选并选中;自身不是真 ⇒ 不加,落到
             「Not about a specific lesson」。提交时后端 W1 仍按 E1 再判一次,这里只决定入口。 */
          if (i < 0) {
            const found = this._fbLessonById(preId);
            if (found && found.feedbackEligible === true) { lessons.unshift(found); i = 0; }
          }
          /* P2-H(PR-B 序3):找不到目标课原来静默落成 'none' ⇒ 学生以为在评那节课,实际 lessonId=null:
             归因丢失,而且 nudge 提示不消失(交了却像没交)。改成显式告知,不静默降级。 */
          sel = i >= 0 ? String(i) : 'none';
          if (i < 0) this._recNote('We couldn’t match that lesson — please pick it from the list.');
        }
        else if (lessons.length) sel = '0';   // default preselect = the most recent eligible lesson
        /* 选项表在 sel 算完之后才建:C4 允许把「课行点进来、自身可评」的那一节插进候选(unshift),
           先建表就会漏掉它。option 文字里的 whenLabel 走 dayShort ⇒ 'Mon 9 Nov 10:00',本周之前的课自带日期,
           上周一与本周一不会同显一个「Mon 10:00」(C4 倒数第三条)。 */
        this._fbLessons = lessons;
        pick.innerHTML = lessons.map((l, i) => {
          const c = fbCtxOf(l);
          return `<option value="${i}">${esc([c.subject || 'Lesson', c.whenLabel].filter(Boolean).join(' · '))}</option>`;
        }).join('') + '<option value="none">Not about a specific lesson</option>';
        pick.value = sel;
        pickWrap.hidden = false;               // 方案B: the dropdown is always shown
        syncFbFromPick();
        /* 🔴 P3-K 的另一半(gate r1 判死项,Architect 2026-09-04):只在 close 侧不清是【不落地】的 ——
           open 侧无条件 reset ⇒ 关了再开照样清空,用户可观测行为改前改后逐字相同
           (实测反例 closedValue=有值 / reopenValue=空)。失败留痕还在屏 = 上次提交还没了结,
           重开是接着填,不是从头来。 */
        if ($('fbErr').hidden) resetFb();
        if (!dlg.open) dlg.showModal();
      };
      pick.addEventListener('change', syncFbFromPick);
      $('fbBtn').addEventListener('click', () => this._openFeedback(null));
      $('fbCancel').addEventListener('click', () => dlg.close('cancel'));
      $('fbX').addEventListener('click', () => dlg.close('cancel'));
      $('fbDoneBtn').addEventListener('click', () => dlg.close('ok'));
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close('cancel'); });
      /* P3-K(PR-B 序6):原来 close 一律 resetFb() ⇒ 错误已上屏时误触 ESC / 点遮罩,长文一字不剩
         (本族唯一「输入被清空」的坏法)。有失败留痕就不清:reset 延到下次 open —— 打开入口本来
         就会 reset,所以这里的 reset 是冗余的,跳过它不会把脏状态带进下一次。 */
      dlg.addEventListener('close', () => { this._fbCtx = null; this._fbLessons = null; if ($('fbErr').hidden) resetFb(); $('fbPickWrap').hidden = true; $('fbCtx').textContent = 'Tell us about a recent lesson'; });
      $('fbSend').addEventListener('click', async () => {
        if (fbBusy) return;
        $('fbErr').hidden = true;
        if (navigator.onLine === false) {
          $('fbErr').querySelector('.msg').textContent = MSG.offline; $('fbErr').hidden = false; return;
        }
        const payload = {
          lessonId: this._fbCtx && this._fbCtx.lessonId != null ? this._fbCtx.lessonId : null,
          enjoyed: chipVal('enjoyed'), techIssues: chipVal('tech'), needsMet: chipVal('needs'),
          note: $('fbNote').value.trim().slice(0, 500),
        };
        fbBusy = true;
        const lbl = $('fbSend').querySelector('.lbl'); lbl.textContent = 'Sending…'; $('fbSend').disabled = true; $('fbSend').setAttribute('aria-busy', 'true');
        try {
          const d = await this._api.submitFeedback(payload);
          // clear the nudge immediately: mark this lesson submitted on the in-memory snapshot so the
          // banner's feedbackSubmitted check hides it now; a later backend snapshot is authoritative.
          if (payload.lessonId != null) {
            const l = ((this.S.data.schedule && this.S.data.schedule.lessons) || [])
              .find((x) => String(x.lessonId) === String(payload.lessonId));
            if (l) { l.feedbackSubmitted = true; this._renderHome(); }
          }
          $('fbRcpt').textContent = (d && d.receiptId) || '';
          $('fbBody').hidden = true; $('fbDone').hidden = false;
        } catch (err) {
          const { msg } = this._errFor('feedback', err);
          $('fbErr').querySelector('.msg').textContent = msg; $('fbErr').hidden = false;
          lbl.textContent = 'Send feedback'; $('fbSend').disabled = false; $('fbSend').removeAttribute('aria-busy');
        } finally {
          fbBusy = false;
          if ($('fbDone').hidden) { lbl.textContent = 'Send feedback'; $('fbSend').disabled = false; $('fbSend').removeAttribute('aria-busy'); }
        }
      });

      /* ── enrolment-check ticket dialog (§2.9 "Ask us to check") — single-purpose:
         one optional note → a Student-Information ticket. Reuses the frozen submitTicket. ── */
      const tkDlg = $('tkDlg');
      let tkDlgBusy = false;
      const resetTkDlg = () => {
        $('tkDlgNote').value = ''; $('tkDlgErr').hidden = true;
        $('tkDlgBody').hidden = false; $('tkDlgDone').hidden = true;
        const l = $('tkDlgSend').querySelector('.lbl'); l.textContent = 'Send'; $('tkDlgSend').disabled = false; $('tkDlgSend').removeAttribute('aria-busy');
      };
      // P3-K 同款(理由见 fbDlg open 侧那条疤):err 在屏 = 上次提交还没了结,重开不许清掉已输入的长文。
      this._openEnrolmentCheck = () => { if ($('tkDlgErr').hidden) resetTkDlg(); if (!tkDlg.open) tkDlg.showModal(); };
      $('tkDlgX').addEventListener('click', () => tkDlg.close('cancel'));
      $('tkDlgCancel').addEventListener('click', () => tkDlg.close('cancel'));
      $('tkDlgDoneBtn').addEventListener('click', () => tkDlg.close('ok'));
      tkDlg.addEventListener('click', (e) => { if (e.target === tkDlg) tkDlg.close('cancel'); });
      tkDlg.addEventListener('close', () => { if ($('tkDlgErr').hidden) resetTkDlg(); });   // P3-K 同款:错误在屏就不清输入
      $('tkDlgSend').addEventListener('click', async () => {
        if (tkDlgBusy) return;
        $('tkDlgErr').hidden = true;
        if (navigator.onLine === false) {
          $('tkDlgErr').querySelector('.msg').textContent = MSG.offline; $('tkDlgErr').hidden = false; return;
        }
        const note = $('tkDlgNote').value.trim().slice(0, 2000);
        const payload = {
          category: 'account',                          // → 'Student Information' via the host adapter
          subject: 'Please check my enrolment',
          detail: note || 'Please check my enrolment — my account isn’t linked to a timetable yet.',
        };
        tkDlgBusy = true;
        const l = $('tkDlgSend').querySelector('.lbl'); l.textContent = 'Sending…'; $('tkDlgSend').disabled = true; $('tkDlgSend').setAttribute('aria-busy', 'true');
        try {
          const d = await this._api.submitTicket(payload);
          $('tkDlgRcpt').textContent = (d && d.receiptId) || '';
          const t = normTicket(d && d.ticket); if (t) { this._tickets.unshift(t); this._renderTickets(); }
          $('tkDlgBody').hidden = true; $('tkDlgDone').hidden = false;
        } catch (err) {
          const { msg } = this._errFor('ticket', err);
          $('tkDlgErr').querySelector('.msg').textContent = msg; $('tkDlgErr').hidden = false;
          l.textContent = 'Send'; $('tkDlgSend').disabled = false; $('tkDlgSend').removeAttribute('aria-busy');
        } finally {
          tkDlgBusy = false;
          if ($('tkDlgDone').hidden) { l.textContent = 'Send'; $('tkDlgSend').disabled = false; $('tkDlgSend').removeAttribute('aria-busy'); }
        }
      });
    }
  }

  customElements.define('student-dashboard', StudentDashboard);
})();
