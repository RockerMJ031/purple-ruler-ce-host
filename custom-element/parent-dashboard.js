/* parent-dashboard — Wix Custom Element · Parent portal (single CE, 7 sections).
 *   Your child : Overview · Timetable · Progress · Reports
 *   You & school: Texts & contact · Share an update · Tickets
 * Visual truth: design/v2/v2-parent-home.html (IA) + design/v2/v2-final-fusion-deep.html
 *   (deep-rail skin) + assets/pr-design-v2.css. Skin: data-nav="deep" royal rail on the
 *   cold DEFAULT theme (MJ 2026-07-18 拍板 弃 warm 转深紫轨,与学生页试点 #61 同一气质).
 * Contract: CE↔Velo liaison log v1.2 (frozen 2026-07-08, CONTRACT-ALIGN.md).
 * Data in — attributes only (CE never calls an API itself):
 *   snapshot   JSON = getParentHomeSnapshot data:
 *              { bound, parent{ parentId, displayName, email, phoneMasked,
 *                preferredLanguage, pendingContactChanges[] },
 *                children[{ childId, firstName, displayName, yearGroup, school,
 *                relationship, isPrimary }], activeChildId,
 *                child{ overview, timetable, are, reports,
 *                adviceUpdates }, messages?[], tickets?[] }
 *              messages/tickets are NEXT-phase keys — absent ⇒ safe empty states.
 *   pr-config  JSON { authed, memberId }
 *   pr-result  JSON { seq, results:[{reqId,ok,data|error}] }
 *   pr-denied  string → signed-out gate
 * Events out: pr-call { reqId, method, args } → 8 methods, each maps 1:1 to the
 *   frozen webMethod of the same name: switchChild · getReportDetail ·
 *   requestAttachmentUploadUrl · submitAdviceUpdate · requestContactOtp ·
 *   confirmContactChange · submitTicket. (submitLeaveRequest removed — MSG-0082:
 *   leave now rides submitTicket with category "Leave".)
 *   pr-ack { reqIds } after consuming pr-result.
 * Error codes (v1.2 full set): NOT_LOGGED_IN / VALIDATION_FAILED / NOT_BOUND /
 *   CHILD_NOT_LINKED / WRITE_FAILED / FEATURE_DISABLED / OTP_INVALID /
 *   OTP_EXPIRED / INTERNAL. OTP_INVALID retry cap 5 → re-send guidance.
 * Attachment flow (v1.2 §C): file picked in-CE (PDF/DOC/DOCX/JPG/PNG ≤10MB) →
 *   requestAttachmentUploadUrl → browser PUT to the server-signed uploadUrl →
 *   { file.id } rides submitAdviceUpdate.attachment. The URL is a server-issued
 *   one-time credential — the CE never talks to our own backend directly.
 * Parent hard rules baked in: NO Join buttons anywhere (FT-019); credentials in
 *   the message log arrive masked server-side and render as-is (FT-041); tickets
 *   list shows only what the snapshot provides = own tickets (FT-042); child
 *   scoping is enforced server-side via ParentStudentLinks — the switcher only
 *   selects among children the backend returned.
 * Live rule (frozen precedent): dateStr/timeStr are school-local wall-clock
 *   text; live = client clock vs that text, from start until endTimeStr, unless
 *   the backend already says lesson.status === 'live'.
 * Privacy law (repo): NO PII in console/localStorage. The ONLY storage use is a set of opaque
 *   update receiptIds + reply timestamps (read-markers so a team-reply unread dot clears once seen) —
 *   never names, messages, attachments or any snapshot data. See _getReadSet / _markUpdatesRead.
 *
 * Chapters: 0 CSS URL · 1 STYLE · 2 ICONS+MARKUP · 3 MOCK · 4 helpers · 5 element.
 */
(function () {
  if (customElements.get('parent-dashboard')) return;

  /* ─────────────────────────────────────────────────────────────
     CH.0 — resolve pr-design-v2.css + brand mark next to this bundle
     ───────────────────────────────────────────────────────────── */
  /* CE-BUNDLE-TO-VELO A1/A2(Architect spec v1.2 §10.2/§10.4):Velo 轨的自包含产物在前奏里挂
     window.__PR_INLINE__;Pages 轨【不存在】这个全局 ⇒ 每一处都走原路,行为逐字不变。
     🔴 形状判据按 spec 给每个键【冻结的那种形状】逐键定,不是「是个非空字符串就收」——
        r1 gate 判死的正是这个 fail-open:收任意串 ⇒ logo 塞 https://evil…/x.png 会被当内联用,
        产出一条非原路网络请求(而这个包的整个目的就是零外部请求)。
     🔴 连【读这个全局】本身都包 try:它可能是个抛异常的 getter/Proxy,读一下就把整个模块求值弄挂。 */
  /* 🔴 结构与 student(pages#1136 r2 头 7d5f3a9e)【同形】:同一个 inlineVal(键, 形状判据)。
     两页同形不是洁癖 —— B 的打包脚本与镜像守卫要同时对两页,形状分叉就得维护两套判据。
     ⚠️ 本页比 student 多四条,都是【更严】不是更宽,不许为了"同形"把它们磨掉:
       ① 读全局包 try —— 它可能是抛异常的 getter/Proxy,读一下就把整个模块求值弄挂;
       ② 要求 typeof === 'object' —— 别让一个字符串/数字冒充信封;
       ③ css 额外拒 URL —— 传成 'https://…/x.css' 时 student 会把这串 URL 当 CSS 文本注进
          <style>(无效样式、且没有 <link> 兜底 ⇒ 无样式页面);本页判不出就退 <link>;
       ④ installFitHost 返回非函数时不当 cleanup 句柄用、但仍算已装上 —— 见下面 A3 那段。 */
  let PR_INLINE = null;
  try {
    const g = (typeof window !== 'undefined') ? window.__PR_INLINE__ : null;
    if (g && typeof g === 'object') PR_INLINE = g;
  } catch (_) { PR_INLINE = null; }
  const inlineVal = (k, shapeOk) => {
    try { const v = PR_INLINE && PR_INLINE[k]; return (typeof v === 'string' && v.trim() && shapeOk(v)) ? v : ''; }
    catch (_) { return ''; }
  };
  /* logo 冻结为 data URI(§10.1)⇒ 只认 data:image/;任意 URL 都会发一条非原路请求。
     🔴 r2 gate nit:判据必须钉【整串形状】不是前缀。它唯一的消费点是 MARKUP 里
        `<img src="${PR_LOGO}">` 的属性插值,`data:image/png;base64,AAA" onerror=…` 这种
        带引号的值能闯出属性。而这里【用不了 esc()】:MARKUP 是顶层模板串(本文件 :710-1172),
        求值时 esc(:1178)还在 TDZ 里 —— 门只有这一道,所以形状判据得自己扛。
        整串禁空白与 " ' < > `(data URI 里本来一个都不该有),不匹配就整条丢弃退网络路径。 */
  const inlineLogo = inlineVal('logo', (v) => /^data:image\/[^\s"'<>`]+$/i.test(v));
  /* css 冻结为 shadow 内 <style> 文本。两条判据、都是【整条丢弃】不是过滤字符:
     · 不许是 URL(见上面 ③);
     · 不许含真 @import —— 它在解析期拉网络,也是本页当年 FOUC 的病根。
     🔴 判 @import 前【先剥 CSS 注释】:真表 assets/pr-design-v2.css 里 @import 出现两次,
        两次都在注释里(文件头用法示例 + 一条历史说明)。不剥就会把真表整条丢弃,在 Velo 包里
        静默退回 github.io 请求 —— 恰好毁掉这个包的全部意义。本轮新增用例当场抓到的。
        剥注释只用于【判据】,真正注进 <style> 的仍是原值。 */
  const inlineCssText = inlineVal('css', (v) => !/^(https?:)?\/\//i.test(v.trim())
    && !/@import\b/i.test(v.replace(/\/\*[\s\S]*?\*\//g, '')));
  const SELF = (document.currentScript && document.currentScript.src) || '';
  const PR_CSS = SELF ? new URL('../assets/pr-design-v2.css', SELF).href
    : 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-design-v2.css';
  const PR_LOGO = inlineLogo || (SELF ? new URL('../assets/brand/pr-logo-mark.png', SELF).href
    : 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/brand/pr-logo-mark.png');

  /* 表就绪前的兜底放行窗口。CSS 永远不回应时(被墙/挂了)也必须放行——宁可显示无样式页面,绝不白屏。 */
  const CSS_REVEAL_TIMEOUT_MS = 2500;

  /* ─────────────────────────────────────────────────────────────
     CH.1 — STYLE. 页面 COMPOSITION(ported from design/v2/v2-parent-home.html)
     + CE-embed adjustments(each carries its reason)。
     ⚠️ 这里【不再】 @import pr-design-v2.css(FOUC 修复,照 school-home p#205 已验收模式)。
     原因:@import 是"先渲染、后拉表"的经典 FOUC 源;更要命的是 <style> 的 load 事件在自身文本
     解析完就触发、**不等 @import 完成**,所以拿不到"表已就绪"的信号,根本无从 gate。
     换 <link> 的真正价值就是拿到 onload/onerror。别改回 @import。
     ───────────────────────────────────────────────────────────── */
  const STYLE = `
/* FOUC gate:表就绪前整块隐藏。⚠️ 用 visibility 不用 display:none —— display:none 会让 host 高度
   塌成 0,fitHost 量到的就是 0,放行后还得重量一次;visibility 保住盒子尺寸。 */
:host([data-css-pending]) { visibility:hidden; }

/* FLEX-FILL embed shell (MJ 2026-07-10 拍板 Q1, Fable+Codex 一致):
   Wix gives the host a FIXED min-height (≈ tallest section frame). Pure size-to-content
   leaves the frame bg showing below short sections (a white band). Instead the whole
   chain is a flex column so the CE FILLS whatever height Wix's frame is — no magic number,
   no vh (vh bakes a wrong huge box in the Wix iframe — see #29). Short sections fill with
   the cool default .sh-root bg and the footer pins to the bottom; tall sections just grow. */
:host { display:flex; flex-direction:column; }
/* Full-screen headless app: fill the element's real width via Wix's official
   --customElementWidth (bypasses the inline px width Wix injects on the host).
   NOT 100vw — that ignores the scrollbar and causes mobile horizontal scroll.
   Falls back to 100% off-Wix (dev host / tests). */
.sh-root { position:relative; width:var(--customElementWidth, 100%); flex:1; display:flex; flex-direction:column; min-height:0; }
.sh-root [hidden] { display:none !important; }   /* author display rules must not beat hidden */

/* ——— section switching ——— */
.app-sec{display:none}
.app-sec.on{display:block}

/* ——— child switcher (sidebar) ——— */
.kids{display:grid;gap:4px;padding:10px 0 2px}
.kid{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:7px 10px;min-height:44px;
  border:1px solid transparent;border-radius:var(--pr2-r-ctl);transition:background .12s ease-out,border-color .12s;cursor:pointer}
.kid .kav{width:26px;height:26px;border-radius:50%;background:var(--pr2-inset);border:1px solid var(--pr2-line);
  color:var(--pr2-ink-500);display:grid;place-items:center;font-size:10.5px;font-weight:600;flex:none}
.kid .kb{min-width:0}
.kid .kn{font-size:12.5px;font-weight:500;color:var(--pr2-ink-700);white-space:nowrap}
.kid .ky{font:400 10.5px var(--pr2-mono);color:var(--pr2-ink-400)}
.kid:hover{background:var(--pr2-inset)}
.kid[aria-pressed="true"]{border-color:var(--pr2-line);background:var(--pr2-card);box-shadow:var(--pr2-shadow)}
.kid[aria-pressed="true"] .kav{background:var(--pr2-p100);border-color:var(--pr2-p200);color:var(--pr2-brand)}
.kid[aria-pressed="true"] .kn{color:var(--pr2-ink-900);font-weight:600}
/* single child → static info card (settled look of the selected state, but not interactive) */
.kid-static{cursor:default;border-color:var(--pr2-line);background:var(--pr2-card);box-shadow:var(--pr2-shadow)}
.kid-static:hover{background:var(--pr2-card)}
/* PAR-SILENT B5/B6:切孩子失败 / 缓存可能过期的留痕。放在导轨【下方】而不是插进 .kids 这个
   grid 内部 —— 插进去会把它当成第 N 个孩子排版,窄屏首当其冲。留痕要落在家长刚点击的地方:
   视线就在导轨上。 */
.kidnote{margin:2px 8px 6px;padding:8px 9px;border:1px solid var(--pr2-line);border-radius:8px;
  background:var(--pr2-inset);font-size:11.5px;line-height:1.45;color:var(--pr2-ink-700)}
.kidnote b{color:var(--pr2-ink-900)}
.kidnote button{margin-top:6px;font:inherit;font-weight:500;color:var(--pr2-brand);background:none;
  border:0;padding:0;cursor:pointer;text-decoration:underline;min-height:20px}
.kid-static .kav{background:var(--pr2-p100);border-color:var(--pr2-p200);color:var(--pr2-brand)}
.kid-static .kn{color:var(--pr2-ink-900);font-weight:600}
.kid.busy{opacity:.6;pointer-events:none}

/* ——— overview ——— */
.duo{display:grid;grid-template-columns:minmax(0,1.72fr) minmax(0,1fr);gap:16px;align-items:start;margin-top:16px}
.rail{display:grid;gap:16px}
/* §KPI grid — 5 cells since PAR-B2 dropped the structurally-unfillable rating cell (was repeat(6,1fr);
   leaving it at 6 would park an empty track at the end of the row on desktop). */
.kpis-row{margin-top:16px;grid-template-columns:repeat(5,1fr)}
@media (max-width:1280px){ .kpis-row{grid-template-columns:repeat(3,1fr)} }

/* §PROGRAMME cell (PAR-PROG 2026-08-10) — one pupil can hold several programmes, so the cell wraps
   instead of truncating (spec §4.2: show them all). The gloss box is absolutely positioned and pinned
   to BOTH edges of its own KPI cell (left:0;right:0), which is what keeps it from ever widening the
   page on a phone — a gloss anchored to the item instead would overflow the last column.
   🔴 It sits INSIDE the cell (bottom:0), NOT below it (top:100%). Gate r1 2026-08-10 caught the first
   version: .pr2-kpis carries overflow:hidden (pr-design-v2.css:604, for the 1px-gap divider lines and
   the card radius), so on desktop — where the five cells are ONE row — a gloss hung below the cell
   lands entirely outside the clip: measured 226x1 px of it left on screen, i.e. invisible to every
   parent on a laptop. Every test was green because toBeVisible() only asks whether the box is rendered;
   it never intersects the box with an ancestor's clip rect (the spec now measures that — visibleArea).
   Do not "tidy" this back to top:100%, and do not relax the overflow on .pr2-kpis — that rule is
   shared by every v2 page, not ours to change. */
.prel{position:relative}
.val.prog{flex-wrap:wrap;gap:4px 14px}
.val.prog b{font:500 16px var(--pr2-sans);letter-spacing:-.015em}
.pi{display:inline-flex;align-items:center;gap:6px}
/* Dotted underline = the universal "there is more to read here" affordance. Padding+negative margin give
   the tap target its --pr2-tap height WITHOUT making the KPI strip taller (a 44px-tall row of programme
   names would push every other cell down for a hint most parents never tap). */
.pi[data-gl]{padding:11px 0;margin:-11px 0;cursor:help}
.pi[data-gl] b{text-decoration:underline dotted 1.5px;text-underline-offset:3px}
.pi[data-gl]:focus{outline:none}
.pi[data-gl]:focus-visible b{outline:2px solid var(--pr2-p600);outline-offset:3px;border-radius:2px}
.pgl{position:absolute;left:0;right:0;bottom:0;z-index:5;padding:8px 10px;border-radius:8px;
  background:var(--pr2-ink-900);color:#fff;font:400 11.5px/1.35 var(--pr2-sans)}

/* ——— Overview redesign (direction 1a "Today first") ——— */
.ov-duo{display:grid;grid-template-columns:minmax(0,1.72fr) minmax(0,1fr);gap:16px;align-items:start;margin-top:16px}
.ov-left,.ov-rail{display:grid;gap:16px}
.ov-today{padding:4px var(--pr2-pad) 12px}
.ov-lrow{display:flex;align-items:center;gap:14px;padding:12px 0;border-bottom:1px solid var(--pr2-line-soft)}
.ov-lrow .tm{font:500 13px var(--pr2-mono);font-variant-numeric:tabular-nums;color:var(--pr2-ink-900);width:46px;flex:none}
.ov-lrow .who{flex:1;min-width:0}
.ov-lrow .who .s{font-size:13.5px;font-weight:500;color:var(--pr2-ink-900)}
.ov-lrow .who .t{font-size:11.5px;color:var(--pr2-ink-500);margin-top:1px}
.ov-none{font-size:12.5px;color:var(--pr2-ink-400);padding:10px 0}
.pr2-msg#clockNote{margin:0 0 12px}
.ov-rest{padding:12px 0 2px}
.ov-rest-lab{font-size:11px;font-weight:500;letter-spacing:.095em;text-transform:uppercase;color:var(--pr2-ink-400);padding-bottom:4px}
.ov-wrow{display:flex;align-items:center;gap:14px;padding:9px 0;border-top:1px solid var(--pr2-line-soft)}
.ov-wrow .d{font:400 12px var(--pr2-mono);color:var(--pr2-ink-500);width:46px;flex:none}
.ov-wrow .wt{font:500 12.5px var(--pr2-mono);font-variant-numeric:tabular-nums;color:var(--pr2-ink-700);width:46px;flex:none}
.ov-wrow .ws{font-size:12.5px;color:var(--pr2-ink-700)}
.ov-do{display:flex;gap:10px;flex-wrap:wrap;padding:6px var(--pr2-pad) 18px}
.ov-attn{padding:2px var(--pr2-pad) 12px}
.ov-arow{display:flex;align-items:flex-start;gap:10px;padding:11px 0}
.ov-arow+.ov-arow{border-top:1px solid var(--pr2-line-soft)}
.ov-arow>.pr2-icon{width:14px;height:14px;color:var(--pr2-ink-400);margin-top:2px;flex:none}
.ov-arow .ab{flex:1;min-width:0}
.ov-arow .ab .at{font-size:12.5px;font-weight:500;color:var(--pr2-ink-900)}
.ov-arow .ab .am{font-size:11.5px;color:var(--pr2-ink-500);margin-top:2px}
.ov-empty{padding:14px var(--pr2-pad) 16px;flex-direction:row;gap:9px;text-align:left}
.ov-empty .pr2-icon{color:var(--pr2-green);flex:none}
.ov-quote{font:italic 400 14px/1.6 var(--pr2-serif);color:var(--pr2-ink-900);margin:8px 0 10px;border-left:2px solid var(--pr2-p300);padding-left:12px}
.lr-head{display:flex;align-items:center;gap:8px;margin-bottom:9px}
.lr-term{font-size:11px;font-weight:500;letter-spacing:.09em;text-transform:uppercase;color:var(--pr2-ink-500)}
.lr-facts{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px}
.lr-att{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--pr2-ink-500)}
@media (max-width:1024px){ .ov-duo{grid-template-columns:minmax(0,1fr)} }
@media (max-width:640px){ .ov-do{flex-direction:column;align-items:stretch} .ov-do .pr2-btn{width:100%;justify-content:flex-start} }

/* ——— quick entries ——— */
.quick{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:16px}
.qcard{display:flex;flex-direction:column;align-items:flex-start;gap:10px;text-align:left;background:var(--pr2-card);
  border:1px solid var(--pr2-line);border-radius:var(--pr2-r-card);box-shadow:var(--pr2-shadow);padding:16px;
  transition:border-color .14s ease-out,background .14s ease-out;min-height:44px;cursor:pointer}
.qcard:hover{border-color:var(--pr2-ink-300);background:var(--pr2-inset)}
.qcard .disc{width:34px;height:34px;border-radius:50%;border:1px solid var(--pr2-line);background:var(--pr2-inset);
  display:grid;place-items:center}
.qcard .disc .pr2-icon{width:16px;height:16px;color:var(--pr2-ink-500)}
.qcard .qb{display:flex;flex-direction:column;gap:3px}
.qcard .qt{font-size:13px;font-weight:600;color:var(--pr2-ink-900)}
.qcard .ql{font-size:11.5px;color:var(--pr2-ink-500);line-height:1.5}
.qcard .go{margin-top:auto;font-size:12px;font-weight:500;color:var(--pr2-brand);display:inline-flex;align-items:center;gap:4px}
.qcard .go .pr2-icon{width:12px;height:12px;transition:transform .14s ease-out}
.qcard:hover .go .pr2-icon{transform:translateX(2px)}

/* ——— quick card data preview (progress chips / latest text / ticket state) ——— */
.qcard .qprev{display:flex;flex-direction:column;gap:5px;margin-top:1px}
.qrow{display:flex;align-items:center;gap:8px}
.qrow .qk{font-size:12px;color:var(--pr2-ink-700);min-width:54px}
.qtix{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.qlead{font-size:12.5px;font-weight:500;color:var(--pr2-ink-900)}
.qlead b{font-weight:600}
.qsub{font-size:11px;color:var(--pr2-ink-500)}
.qprev .pr2-pill{font-size:10.5px}

/* ——— KPI inline viz — bar mass matched to the 25px number (art-direction check 7) ——— */
.kpi-bar{position:relative;height:11px;margin:6px 0 6px;border-radius:6px;background:var(--pr2-green-bg)}
.kpi-bar .f{position:absolute;left:0;top:0;bottom:0;border-radius:6px;background:var(--pr2-green);min-width:6px}
.kpi-bar[data-st="att-watch"]{background:var(--pr2-amber-bg)} .kpi-bar[data-st="att-watch"] .f{background:var(--pr2-amber)}
.kpi-bar[data-st="att-risk"]{background:var(--pr2-red-bg)} .kpi-bar[data-st="att-risk"] .f{background:var(--pr2-red)}
/* .kpi-seg (the 5-segment rating meter) deleted with PAR-B2 — its only consumer was the rating KPI cell. */
.attw{font-weight:600}
.attw[data-st="att-high"]{color:var(--pr2-green)} .attw[data-st="att-watch"]{color:var(--pr2-amber)} .attw[data-st="att-risk"]{color:var(--pr2-red)}

/* ——— view-only tag — Inter label + lock (never mono for an English word · check 4) ——— */
.viewonly-tag{display:inline-flex;align-items:center;gap:5px;font:500 11.5px var(--pr2-sans);color:var(--pr2-ink-500);letter-spacing:0}
.viewonly-tag .pr2-icon{width:12px;height:12px;color:var(--pr2-ink-400);flex:none}
.viewonly-tag .pr2-mono{font-size:11px;color:var(--pr2-ink-400)}

/* ——— topbar account menu (userBtn → <dialog>) — ported from student-dashboard ——— */
.pr2-user{cursor:pointer;border-radius:var(--pr2-r-ctl);transition:background .12s}
.pr2-user:hover{background:var(--pr2-inset)}
.pr2-user:focus-visible{outline:2px solid var(--pr2-p400);outline-offset:2px}
.pr2-user .caret{width:13px;height:13px;color:var(--pr2-ink-400);transform:rotate(90deg);flex:none;margin-left:2px}
.pr2-dialog.acct{margin:56px 14px 0 auto;width:min(258px,calc(100vw - 28px))}
.acct-menu{display:flex;flex-direction:column;padding:8px;background:var(--pr2-card);border:1px solid var(--pr2-line);border-radius:var(--pr2-r-card);box-shadow:var(--pr2-shadow)}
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
.acct-item.danger,.acct-item.danger .pr2-icon,.acct-item.danger:hover .pr2-icon{color:var(--pr2-red)}

/* ——— timetable month nav (‹ This month ›) — reuses the generic nav buttons ——— */
.wknav{margin-left:auto;display:inline-flex;align-items:center;gap:4px}
.wkbtn{display:inline-flex;align-items:center;justify-content:center;height:30px;min-width:30px;padding:0 6px;border:1px solid var(--pr2-line);border-radius:var(--pr2-r-ctl);background:var(--pr2-card);color:var(--pr2-ink-700);font:500 12px var(--pr2-sans);cursor:pointer;transition:border-color .12s,background .12s}
.wkbtn.lbl{padding:0 10px}
.wkbtn:hover:not(:disabled){border-color:var(--pr2-ink-300)}
.wkbtn:disabled{color:var(--pr2-ink-300);cursor:default}
.wkbtn .pr2-icon{width:15px;height:15px}
.wkbtn[data-mn="prev"] .pr2-icon{transform:scaleX(-1)}
.ttload{padding:28px 16px;text-align:center;color:var(--pr2-ink-500);font-size:13px}
.pr2-card-h .monthlabel{font:500 12.5px var(--pr2-sans);color:var(--pr2-ink-700);white-space:nowrap}
.pr2-card-h .monthlabel .rel{color:var(--pr2-ink-500);font-weight:400}

/* ——— timetable month calendar (desktop / tablet ≥768) — 7 cols Mon–Sun, weekends muted not hidden ——— */
.mcal{margin:12px var(--pr2-pad) 16px;border:1px solid var(--pr2-line);border-radius:var(--pr2-r-card);overflow:hidden}
.mcal-h{display:grid;grid-template-columns:repeat(7,1fr);background:var(--pr2-inset);border-bottom:1px solid var(--pr2-line)}
.mcal-h span{padding:8px 10px;font-size:10.5px;font-weight:500;letter-spacing:.07em;text-transform:uppercase;color:var(--pr2-ink-500)}
.mcal-h span.we{color:var(--pr2-ink-400)}
.mcal-b{display:grid;grid-template-columns:repeat(7,1fr);gap:1px;background:var(--pr2-line)}
.mcell{background:var(--pr2-card);min-height:98px;padding:6px 7px 8px;display:flex;flex-direction:column;gap:4px}
.mcell.we{background:var(--pr2-inset)}
.mcell.oob{background:var(--pr2-inset)}
.mcell .dn{font:500 12px var(--pr2-mono);color:var(--pr2-ink-500);align-self:flex-start;line-height:1.5}
.mcell.oob .dn{color:var(--pr2-ink-300)}
/* PAR-B1: month tag on spillover cells — the only thing that distinguishes "belongs to another month
   (lessons not shown)" from "this day is free". Grey alone could not say that. */
.mcell.oob .dn .mo{font:500 10px var(--pr2-sans);letter-spacing:.04em;text-transform:uppercase;color:var(--pr2-ink-300)}
.mcell.today .dn{background:var(--pr2-brand);color:#fff;border-radius:6px;padding:0 6px}
.mchip{background:var(--pr2-p50);border-left:2px solid var(--pr2-p400);border-radius:3px;padding:3px 6px}
.mchip .mt{font:500 10.5px var(--pr2-mono);color:var(--pr2-p600)}
.mchip .ms{font-size:11.5px;font-weight:500;color:var(--pr2-ink-900)}
.mchip .mtu{font-size:10.5px;color:var(--pr2-ink-500)}
.mcal-note{padding:10px var(--pr2-pad) 12px;font-size:12px;color:var(--pr2-ink-500)}

/* ——— timetable agenda (mobile / narrow tablet <768) — only days with lessons ——— */
.magenda{padding:6px var(--pr2-pad) 14px}
.mag-day{padding:12px 0}
.mag-day+.mag-day{border-top:1px solid var(--pr2-line-soft)}
.mag-h{display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;color:var(--pr2-ink-900);margin-bottom:6px}
.mag-h .dn{font:500 12px var(--pr2-mono);color:var(--pr2-ink-500)}
.mag-h.today .dn{background:var(--pr2-brand);color:#fff;border-radius:6px;padding:1px 7px}
.mag-empty{padding:26px 8px;text-align:center;color:var(--pr2-ink-500);font-size:13px}

/* ——— lesson reports (per-lesson · #102) — list rows + client-side 25/page pager ——— */
.lreps{padding:2px var(--pr2-pad) 6px}
/* PCU(LS-RECORDING-CATCHUP 单 PC):Catch-up 录像行与播放台。
   🔴 这里【只放布局】—— Watch 钮的命中盒走 .pr2-btn 类族(height:var(--pr2-tap)),不在本页另写尺寸
      (Architect 2026-11-05 21:21 判词 ⑥ 把钮尺寸判成 reuse;自己写一份 = 第二个真源)。 */
.pcu-row{display:flex;gap:10px;align-items:center;padding:11px 0;flex-wrap:wrap}
.pcu-row+.pcu-row{border-top:1px solid var(--pr2-line-soft)}
.pcu-row .pm{flex:1;min-width:0;font-size:13px;font-weight:500;color:var(--pr2-ink-900);overflow-wrap:anywhere}
.pcu-row .pd{font-size:12px;font-weight:400;color:var(--pr2-ink-500);margin-top:3px}
.pcu-stage{position:relative;aspect-ratio:16/9;background:#000;border-radius:10px;overflow:hidden}
.pcu-stage iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block}
.lrep{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:none;border:0;cursor:pointer;padding:11px 6px;border-radius:var(--pr2-r-ctl)}
.lrep+.lrep{border-top:1px solid var(--pr2-line-soft)}
.lrep:hover{background:var(--pr2-inset)}
.lrep .lr-when{flex:none;width:92px;font:500 12px var(--pr2-mono);color:var(--pr2-ink-500);font-variant-numeric:tabular-nums}
.lrep .lr-who{flex:1;min-width:0}
.lrep .lr-who .s{font-size:13px;font-weight:500;color:var(--pr2-ink-900)}
.lrep .lr-who .t{font-size:11.5px;color:var(--pr2-ink-500)}
.lrep .lr-st{flex:none;font-size:11px;font-weight:500;padding:2px 9px;border-radius:999px}
.lrep .lr-st.att{background:var(--pr2-green-bg);color:var(--pr2-green)}
.lrep .lr-st.miss{background:var(--pr2-red-bg);color:var(--pr2-red)}
.lrep .lr-go{flex:none;width:14px;height:14px;color:var(--pr2-ink-300)}
.pgfoot{display:flex;align-items:center;justify-content:center;gap:6px;padding:10px var(--pr2-pad) 12px;border-top:1px solid var(--pr2-line-soft)}
.pgfoot[hidden]{display:none}
.pgbtn{min-width:32px;height:32px;padding:0 9px;border:1px solid var(--pr2-line);border-radius:var(--pr2-r-ctl);background:var(--pr2-card);font:500 12px var(--pr2-sans);color:var(--pr2-ink-700);cursor:pointer}
.pgbtn:hover:not(:disabled){border-color:var(--pr2-ink-300)}
.pgbtn:disabled{color:var(--pr2-ink-300);cursor:default}
.pgbtn.on{background:var(--pr2-brand);color:#fff;border-color:var(--pr2-brand)}
.pgfoot .pg-info{font-size:12px;color:var(--pr2-ink-500);margin:0 6px}

/* ——— lesson rows (overview preview + mobile list) ——— */
.lrows{padding:6px var(--pr2-pad) 14px}
.lrow{display:flex;align-items:center;gap:14px;padding:12px 0}
.lrow+.lrow{border-top:1px solid var(--pr2-line-soft)}
.lrow .tm{font:500 13px var(--pr2-mono);font-variant-numeric:tabular-nums;color:var(--pr2-ink-900);width:46px;flex:none}
.lrow .who{flex:1;min-width:0}
.lrow .who .s{font-size:13.5px;font-weight:500;color:var(--pr2-ink-900)}
.lrow .who .t{font-size:11.5px;color:var(--pr2-ink-500);margin-top:1px}
.lrow .none-t{font-size:12.5px;color:var(--pr2-ink-400);padding:2px 0}

/* ——— schedule grid (desktop / tablet) — view-only, no join ——— */
/* column count is data-driven: _renderTimetable sets --sg-days to the number of VISIBLE days
   (weekdays always + weekend only when it has lessons). Never hardcode 5 — the backend returns 7. */
.sgrid{display:grid;grid-template-columns:60px repeat(var(--sg-days,5),minmax(0,1fr));gap:1px;background:var(--pr2-line);
  border-top:1px solid var(--pr2-line)}
.sgrid>div{background:var(--pr2-card);min-width:0}
.sg-h{padding:10px 12px;text-align:center;font-size:11px;font-weight:500;letter-spacing:.08em;text-transform:uppercase;color:var(--pr2-ink-500)}/* §9: functional label → ink-500 (ink-400 is decorative-only, ≈3:1 on cream) */
.sg-h .pr2-mono{display:block;font-size:10.5px;color:var(--pr2-ink-300);letter-spacing:0;text-transform:none;margin-top:1px}
.sg-h.today{color:var(--pr2-brand)}
.sg-h.today .pr2-mono{color:var(--pr2-brand)}
.sg-t{display:flex;justify-content:flex-end;padding:14px 12px;font:500 12px var(--pr2-mono);font-variant-numeric:tabular-nums;color:var(--pr2-ink-500)}
.sg-c{padding:12px}
.sg-c .s{font-size:13px;font-weight:500;color:var(--pr2-ink-900)}
.sg-c .t{font-size:11px;color:var(--pr2-ink-500);margin-top:2px}
.sg-c.today{background:var(--pr2-inset)}
.sg-c.empty{position:relative}
.sg-c.empty::after{content:"";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
  width:12px;height:1.5px;background:var(--pr2-line);border-radius:1px}
.sg-c .pr2-status{margin-top:6px;font-size:11.5px}
/* schedule list (mobile mirror) */
.slist{display:none}
.slist .sd{padding:12px var(--pr2-pad) 4px}
.slist .sd+.sd{border-top:1px solid var(--pr2-line-soft)}
.slist .sdh{display:flex;align-items:baseline;gap:8px;font-size:11px;font-weight:500;letter-spacing:.08em;
  text-transform:uppercase;color:var(--pr2-ink-500);padding-bottom:2px}/* §9: functional label → ink-500 */
.slist .sdh .pr2-mono{font-size:11px;letter-spacing:0;text-transform:none;color:var(--pr2-ink-300)}
.slist .sdh.today{color:var(--pr2-brand)}
.slist .sdh.today .pr2-mono{color:var(--pr2-brand)}
.slist .none{font-size:12px;color:var(--pr2-ink-400);padding:8px 0 12px}
@media (max-width:640px){ .sgrid{display:none} .slist{display:block} }

/* ——— latest report / report rows ——— */
.fb{padding:2px 0 4px}
.fb .q{font:italic 400 14px/1.6 var(--pr2-serif);color:var(--pr2-ink-900);margin:8px 0 8px;
  border-left:2px solid var(--pr2-p300);padding-left:12px}
.fb .meta{font-size:11.5px;color:var(--pr2-ink-400);line-height:1.5}
.rep-att{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12.5px;color:var(--pr2-ink-700)}
.rep-quote{font:italic 400 15px/1.6 var(--pr2-serif);color:var(--pr2-ink-900);margin:0;
  border-left:2px solid var(--pr2-p300);padding-left:14px}
.rep-sub h4{font-size:13px;font-weight:600;color:var(--pr2-ink-900);margin:0 0 3px;display:flex;align-items:baseline;gap:8px}
.rep-sub h4 .pr2-mono{font-size:11px;color:var(--pr2-ink-400);font-weight:400}
.rep-sub p{margin:0;font-size:12.5px;line-height:1.6;color:var(--pr2-ink-700)}
/* 🔴 PAR-RPTB-390-NOOVERFLOW(自查单 第24 条的格当场抓到的真缺陷):
   正文是后端自由 HTML —— 富文本里真能撑宽容器的就两样:
   一串不可断的字符、一个列很多的表格。实测 390px 下这两样把
   正文右缘撑到 1352px(卡片只有 390)。table-layout:fixed + width:100%
   让表格按容器宽分列;overflow-wrap:anywhere 让长串在任意处断。
   ⚠️ 学校端同一篇正文的 #rptBody 现读没有这两条 ⇒ 很可能同病,
      已报编排者(跨 lane 不越界改)。 */
.rep-body{overflow-wrap:anywhere}
.rep-body table{width:100%;table-layout:fixed;border-collapse:collapse}
.rep-body td,.rep-body th{overflow-wrap:anywhere;text-align:left;vertical-align:top;padding:4px 6px}
.rep-scroll{max-height:56vh;overflow:auto}
/* lesson-report detail: "How <name> felt" Y/N + rating rows */
.rep-fb{display:flex;flex-direction:column;gap:6px;margin-top:3px}
.rep-fb .fb-q{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12.5px;color:var(--pr2-ink-700)}
.rep-fb .fb-a{font-weight:600;color:var(--pr2-ink-900);white-space:nowrap}
.rep-fb .fb-a[data-yn="yes"]{color:var(--pr2-green)}
.rep-fb .fb-a[data-yn="no"]{color:var(--pr2-ink-500)}
/* lesson-report detail: quiz before/after understanding check (mirrors student's Pre/Post) */
.rep-quiz{display:flex;gap:20px;margin-top:4px}
.rep-quiz .qz{display:flex;flex-direction:column;gap:2px}
.rep-quiz .qz .ql{font-size:11px;color:var(--pr2-ink-500)}
.rep-quiz .qz b{font-size:15px;font-weight:600;color:var(--pr2-ink-900)}

/* ——— progress (ARE) ——— */
.are-intro{padding:14px var(--pr2-pad) 16px;font-size:12.5px;line-height:1.65;color:var(--pr2-ink-700)}
.are-intro b{font-weight:600;color:var(--pr2-ink-900)}
.subjrow{display:flex;align-items:flex-start;gap:14px;padding:14px 0;flex-wrap:wrap}
.subjrow+.subjrow{border-top:1px solid var(--pr2-line-soft)}
.subjrow .sb{flex:1;min-width:220px}
.subjrow .s1{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.subjrow .s1 .nm{font:500 18px/1.1 var(--pr2-serif);color:var(--pr2-ink-900)}
.subjrow .s1 .tr{font-size:11.5px;color:var(--pr2-ink-500)}
.subjrow p{margin:7px 0 0;font-size:12.5px;line-height:1.6;color:var(--pr2-ink-700)}
.subjrow .helps{margin-top:9px;font-size:12px;color:var(--pr2-ink-500)}
.subjrow .helps b{font-weight:500;color:var(--pr2-ink-700)}
.subjrows{padding:2px var(--pr2-pad) 12px}
.qa-note{display:flex;align-items:flex-start;gap:8px;padding:12px var(--pr2-pad) 14px;border-top:1px solid var(--pr2-line-soft);
  font-size:11.5px;line-height:1.55;color:var(--pr2-ink-400)}
.qa-note .pr2-icon{width:13px;height:13px;margin-top:1px;flex:none;color:var(--pr2-ink-400)}

/* ——— messages ——— */
.mrow{display:flex;align-items:flex-start;gap:12px;padding:13px 0;flex-wrap:wrap}
.mrow+.mrow{border-top:1px solid var(--pr2-line-soft)}
.mrow .pr2-icon{color:var(--pr2-ink-400);margin-top:2px}
.mrow .mb{flex:1;min-width:200px}
.mrow .m1{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px;font-weight:500;color:var(--pr2-ink-900)}
.mrow .m2{font-size:12px;color:var(--pr2-ink-500);margin-top:3px;line-height:1.55}
.mrow .m2 .cred{font:400 11.5px var(--pr2-mono);color:var(--pr2-ink-500)}
.mrow .when{font:400 11px var(--pr2-mono);font-variant-numeric:tabular-nums;color:var(--pr2-ink-400);flex:none;margin-top:3px;text-align:right}
.mrows{padding:4px var(--pr2-pad) 10px}
.contact-line{font-size:13px;line-height:1.65;color:var(--pr2-ink-700);margin:0}
.contact-line b{font-weight:600;color:var(--pr2-ink-900)}
.contact-line .pr2-mono{font-size:12.5px}
.pendtag{display:inline-flex;align-items:center;gap:6px;margin-top:10px;font-size:11.5px;color:var(--pr2-amber)}
.pendtag i{width:6px;height:6px;border-radius:50%;background:var(--pr2-amber);flex:none}

/* ——— forms & confirmations ——— */
.formbody{padding:14px var(--pr2-pad) 18px;display:grid;gap:16px}
.formbody .note{display:flex;align-items:flex-start;gap:7px;font-size:11.5px;color:var(--pr2-ink-400);line-height:1.55}
.formbody .note .pr2-icon{width:13px;height:13px;margin-top:1px;flex:none}
.formbody .fr{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.formbody.hidden{display:none}
.formbody.sending{opacity:.65;pointer-events:none}
/* ——— advice: ticket hint + "Your updates" list with team-reply blocks (Updates portal reply) ——— */
.adv-hint{display:flex;align-items:flex-start;gap:7px;margin:12px var(--pr2-pad) 0;padding:10px 12px;background:var(--pr2-inset);border:1px solid var(--pr2-line);border-radius:10px;font-size:12px;line-height:1.5;color:var(--pr2-ink-700)}
.adv-hint .pr2-icon{width:14px;height:14px;color:var(--pr2-ink-500);flex:none;margin-top:1px}
.adv-hint a{color:var(--pr2-brand);font-weight:500}
.adv-ups{padding:6px var(--pr2-pad) 16px;display:flex;flex-direction:column;gap:14px}
.adv-up{display:flex;flex-direction:column;gap:5px}
.adv-up .au-h{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--pr2-ink-900);flex-wrap:wrap}
.adv-up .au-t{font-weight:600}
.adv-up .au-when{color:var(--pr2-ink-400)}
.adv-up .au-dot{width:7px;height:7px;border-radius:50%;background:var(--pr2-red);flex:none}
.adv-up .au-st{font-size:11.5px;color:var(--pr2-ink-500);line-height:1.5}
/* status = human copy + colour tone (never the raw word); a small dot in the tone colour leads it */
.adv-up .au-st[data-tone]{display:inline-flex;align-items:center;gap:6px;font-weight:600}
.adv-up .au-st[data-tone]::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;flex:none}
.adv-up .au-st[data-tone="pending"]{color:var(--pr2-amber)}
.adv-up .au-st[data-tone="synced"]{color:var(--pr2-green)}
.adv-up .au-st[data-tone="replied"]{color:var(--pr2-brand)}
/* "confirm you've seen this" — closed-loop acknowledge; quiet, and its confirmed state reads green */
.adv-up .au-ack{margin-top:4px}
.adv-up .au-ack .pr2-btn{flex:none}
.adv-up .au-ack.done{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:500;color:var(--pr2-green)}
.adv-up .au-ack.done .pr2-icon{width:13px;height:13px}
.adv-reply{margin-top:3px;padding:10px 12px;background:var(--pr2-inset);border-left:3px solid var(--pr2-brand);border-radius:0 8px 8px 0}
.adv-reply .ar-h{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:600;color:var(--pr2-brand);margin-bottom:5px}
.adv-reply .ar-h .pr2-icon{width:13px;height:13px}
.adv-reply .ar-when{color:var(--pr2-ink-400);font-weight:400}
.adv-reply .ar-body{font-size:12.5px;line-height:1.6;color:var(--pr2-ink-800);white-space:pre-wrap;word-break:break-word}
.confirm{display:none;padding:22px var(--pr2-pad) 22px}
.confirm.on{display:block}
.confirm .pr2-outcome{margin-bottom:12px}   /* layout only — the pip itself is the §12 .pr2-outcome component */
.confirm h3{font-size:14.5px;font-weight:600;color:var(--pr2-ink-900);margin:0 0 5px}
.confirm p{margin:0 0 10px;font-size:12.5px;line-height:1.6;color:var(--pr2-ink-700);max-width:52ch}
.confirm .secure{display:flex;align-items:center;gap:7px;font-size:11.5px;color:var(--pr2-ink-400);margin-bottom:14px}
.confirm .secure .pr2-icon{width:13px;height:13px;flex:none}
.confirm .secure .pr2-mono{color:var(--pr2-ink-700)}

/* inline error banner — amber (calm), retry inside; never lose form content */
.sc-err{display:flex;align-items:flex-start;gap:10px;border:1px solid var(--pr2-line);border-left:2px solid var(--pr2-amber);
  background:var(--pr2-inset);border-radius:var(--pr2-r-ctl);padding:11px 12px;font-size:12.5px;color:var(--pr2-ink-700);line-height:1.55}
.sc-err[hidden]{display:none}
.sc-err .pr2-icon{color:var(--pr2-amber);flex:none;margin-top:2px;width:14px;height:14px}
.sc-err .msg{flex:1;min-width:0}
.sc-err .pr2-btn{flex:none}

/* ——— attachment row (advice form) ——— */
.attrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.attchip{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--pr2-line);border-radius:var(--pr2-r-ctl);
  background:var(--pr2-inset);padding:7px 10px;font-size:12px;color:var(--pr2-ink-700);max-width:100%}
.attchip .pr2-icon{width:13px;height:13px;flex:none;color:var(--pr2-ink-400)}
.attchip .fn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:32ch}
.attchip .sz{font:400 11px var(--pr2-mono);color:var(--pr2-ink-400);flex:none}
.attchip .x{width:24px;height:24px;display:grid;place-items:center;border-radius:50%;color:var(--pr2-ink-400);cursor:pointer;flex:none}
.attchip .x:hover{background:var(--pr2-card);color:var(--pr2-ink-900)}
.att-note{font-size:11px;color:var(--pr2-ink-400)}

/* ——— 降级留痕条 ——— 琥珀色"有问题"而非红色"坏了":数据是部分丢,页面其余部分仍可用 ———
   🔴 本块在 STYLE 模板字符串【内部】—— 注释里一律不许出现反引号(会当场终止模板字符串,
   整个 CE 变 SyntaxError、一条用例都跑不起来)。2026-09-14 我用 markdown 反引号写这段说明,
   踩了一次,靠 node --check 才定位到。
   ⚠️ 2026-09-14 起唯一消费者是课报区按行的 notices(r.degraded ⇒ .deg-banner 卡片)。
   快照顶层那条 degBanner 横幅已随 PAR-SNAP-DEGRADED-DEAD-CHANNEL 删除(Architect 2026-09-14
   裁 B「对快照作废」):它是一条 CE 读了、桥透传了、而**生产者从来没建过**的通道,
   家长首页那条横幅至今没有任何一次能亮。**样式留着不是残留** —— notices 在用。 */
/* 2026-11-25 PAR-RPTGATE-VIS-UNWRAP(NO.8309):上面整段疤注原文未改,但它最后一句说的
   「 notices 在用」已不成立 —— notices 随 CT-016 v1.5 退场,.deg-banner 自此零消费者,
   五条规则已删。RPTGATE-DEADCODE-GONE 那一格把它的零命中钉住。 */
/* ——— ticket rows (loop: head + expandable completionSummary + Reopen · mirrors student #139) ——— */
.tkrow{display:flex;flex-direction:column;gap:8px;padding:12px 0}
.tkrow+.tkrow{border-top:1px solid var(--pr2-line-soft)}
.tkhead{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.tkrow.hasreply .tkhead{cursor:pointer}
.tkrow .id{font:500 11.5px var(--pr2-mono);font-variant-numeric:tabular-nums;color:var(--pr2-ink-400);flex:none}
.tkrow .tb{flex:1;min-width:170px}
.tkrow .tb .t1{font-size:13px;font-weight:500;color:var(--pr2-ink-900)}
.tkrow .tb .t2{font-size:11.5px;color:var(--pr2-ink-500);margin-top:1px}
.tkrow .ago{font:400 11px var(--pr2-mono);color:var(--pr2-ink-400)}
.tkchev{width:14px;height:14px;color:var(--pr2-ink-400);transition:transform .18s ease;flex:none}
.tkrow.open .tkchev{transform:rotate(90deg)}
.tkreply{display:none;padding:10px 12px;background:var(--pr2-inset);border-left:3px solid var(--pr2-brand);border-radius:0 8px 8px 0}
.tkrow.open .tkreply{display:block}
.tkreply .tkrtext{font-size:12.5px;color:var(--pr2-ink-800);line-height:1.6;margin:0;white-space:pre-wrap;word-break:break-word}
.tkreply .tksig{font-size:11px;font-weight:600;color:var(--pr2-ink-500);margin-top:8px}
.tkactions{display:flex;justify-content:flex-end}
.tkactions .pr2-btn{flex:none}
/* loop badge colours — the shared tokens live in pr-design-v2.css (single source, added by student #139).
   This LOCAL mirror (identical values) keeps the parent badge coloured even if this PR lands before #139;
   once #139's shared tokens are guaranteed present the shared rule wins (same declaration) — safe to dedupe. */
.pr2-pill[data-st="tkloop-open"]{background:var(--pr2-amber-bg);color:var(--pr2-amber)}
.pr2-pill[data-st="tkloop-closed"]{background:var(--pr2-green-bg);color:var(--pr2-green)}

/* ——— OTP boxes ——— */
.otp{display:flex;gap:8px}
.otp input{width:40px;height:44px;text-align:center;border:1px solid var(--pr2-line);border-radius:var(--pr2-r-ctl);
  background:var(--pr2-card);font:500 16px var(--pr2-mono);color:var(--pr2-ink-900)}
.otp input:focus{border-color:var(--pr2-p400);outline:none}
.step{display:none}
.step.on{display:grid;gap:14px}

/* ——— top bar: crowded embed topbar must not squeeze the 44px touch target ——— */
.pr2-menu-btn{flex:none}
.sh-badge{font-size:10px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;
  background:var(--pr2-amber);color:#fff;padding:2px 8px;border-radius:999px;flex:none}

/* ——— gate (denied / loading / unbound) ——— */
.gate{max-width:560px;margin:32px auto 0}

/* ——— sidebar inner wrapper: the flex column doubles as the sticky panel
   of the ≤1024 drawer (see override below) ——— */
.side-in{display:flex;flex-direction:column;flex:1;min-height:0}
.mark.logo img{width:100%;height:100%;object-fit:contain;display:block}

/* ——— CE-embed drawer fix (≤1024) ———
   pr-design-v2.css makes .pr2-side position:fixed for the drawer. Inside a
   Wix-embedded CE, fixed is unreliable (host transform). Same visual, but
   absolute inside .sh-root + a sticky inner panel. */
@media (max-width:1024px){
  .pr2-side{position:absolute;top:0;bottom:0;left:0;height:auto;max-height:none;overflow:visible}
  .side-in{position:sticky;top:0;max-height:100vh;overflow-y:auto}
  .pr2-scrim{position:absolute}
}
/* FOUC guard (same fix as student-dashboard): hard-hide the mobile drawer scrim SYNCHRONOUSLY (this inline
   style applies on the first frame) so it can't flash dark before the async @import — which owns .pr2-scrim
   opacity:0 + its .16s transition — lands and animates 1 to 0. nav-open still reveals it, so the drawer
   opens/closes exactly as before. Mobile-only (max-width 1024 has the drawer + scrim). */
.pr2-scrim{opacity:0;visibility:hidden}
.pr2-app.nav-open .pr2-scrim{opacity:1;visibility:visible}

/* ——— CE-embed shell: FLEX-FILL the Wix host frame (never own the viewport) ———
   pr-design-v2's desktop shell uses vh (.pr2-app{min-height:100vh} + .pr2-side{height:100vh}).
   vh is measured inside the Wix editor's iFrame and bakes a wrong, viewport-tall box → a big
   empty band (#29). We clear vh AND, because the Wix host itself carries a fixed min-height
   (≈ the frame you draw in the editor), we FILL that frame via a flex chain instead of a magic
   number: :host & .sh-root are flex columns (above), .pr2-app is flex:1 (it stays display:grid
   internally — a grid can also be a flex item), .pr2-content is flex:1 so the footer pins to
   the bottom. Short sections fill with the cool default .sh-root bg (main column transparent);
   tall sections just grow — no floor caps them, no vh anywhere. (Supersedes #33's 880 floor;
   MJ 2026-07-10 拍板 Q1 · Fable+Codex 一致 flex-fill.) */
.sh-root .pr2-app { flex:1; min-height:0; }
.sh-root .pr2-content { flex:1; display:flex; flex-direction:column; }
.sh-root .pr2-content .pr2-foot { margin-top:auto; }
/* ——— "Chat with AI" floating ball avoidance ———
   The ball is a Wix HOST element (fixed, bottom-right) — not in this bundle, we can't remove it, but
   we reserve bottom clearance on the SECTION wrapper so it never covers the last rail card (Latest
   report). Padding lives on #secWrap, NOT .pr2-content — the footer is a .pr2-content sibling with
   margin-top:auto and must stay pinned to the frame bottom (#33 flex-fill invariant, MJ Q1). */
.sh-root #secWrap { padding-bottom: 84px; }
@media (min-width:1025px){
  /* Desktop sidebar = static rail with a sticky inner panel (the ≤1024 drawer already
     uses this pattern). NOT the inherited .pr2-side{position:sticky;height:100vh}. */
  .sh-root .pr2-side { position:static; top:auto; height:auto; max-height:none; z-index:auto; overflow:visible; align-self:stretch; }
  .sh-root .side-in  { position:sticky; top:0; max-height:100vh; overflow-y:auto; }
}

/* ——— DEEP RAIL (§10 · data-nav="deep") — parent-custom sidebar skin + mobile top bar ———
   MJ 2026-07-18 拍板:parent 端换深紫轨(弃 warm 转冷默认),与学生页试点 #61 同一气质。
   base pr-design-v2.css 的 [data-nav="deep"] 块已覆盖 .pr2-side 渐变 / .pr2-nav / .pr2-brand /
   .pr2-credit .lab|.val / 侧栏 <a>;这里只补 base 未涉及的 parent 自有件——child switcher(.kid)
   与 credit 描述段(.pr2-credit p),否则它们的深色 ink token 落在深紫轨上=不可读。
   §9 绿补丁(≥5.1:1):冷默认 --pr2-green #1d7a4d 落在 green-bg #ecf5f0 上仅 4.79:1(过 AA、不过 §9 的
   5.1 徽章线),故沿用 warm 期的 CE-local 加深手法、改钉在 .sh-root 冷根 → #1a6e45 ≈5.62:1(实测)。
   仅本 CE 生效,零跨-lane 影响(CLAUDE.local.md '别碰别人 lane')。原 warm-only 补丁随 warm 一并删。 */
.sh-root.pr2-base{ --pr2-green:#1a6e45; }   /* §9: working-at / delivered / att-high 徽章过 5.1:1 */
/* child switcher — on-dark */
[data-nav="deep"] .kid .kn{ color:rgba(255,255,255,.82); }
[data-nav="deep"] .kid .ky{ color:rgba(255,255,255,.5); }
[data-nav="deep"] .kid .kav{ background:rgba(255,255,255,.1); border-color:rgba(255,255,255,.18); color:#fff; }
[data-nav="deep"] .kid:hover{ background:rgba(255,255,255,.09); }
[data-nav="deep"] .kid[aria-pressed="true"]{ background:rgba(255,255,255,.15); border-color:transparent;
  box-shadow:inset 2px 0 0 var(--pr2-p300); }
[data-nav="deep"] .kid[aria-pressed="true"] .kn{ color:#fff; }
[data-nav="deep"] .kid[aria-pressed="true"] .kav{ background:rgba(255,255,255,.24); border-color:transparent; color:#fff; }
/* single-child static info card */
[data-nav="deep"] .kid-static,[data-nav="deep"] .kid-static:hover{ background:rgba(255,255,255,.1);
  border-color:rgba(255,255,255,.16); box-shadow:none; }
[data-nav="deep"] .kid-static .kn{ color:#fff; }
[data-nav="deep"] .kid-static .kav{ background:rgba(255,255,255,.24); border-color:transparent; color:#fff; }
/* credit descriptive paragraph (base only lightens .lab/.val/<a>) */
.pr2-credit p{ color:var(--pr2-ink-700); }
[data-nav="deep"] .pr2-credit p{ color:rgba(255,255,255,.72); }

/* ——— DEEP top bar on mobile (art-direction #1) ———
   The rail is the one large brand surface. Below 720 the rail folds into an off-canvas drawer,
   so the top bar itself takes the royal gradient — the page keeps a coloured "owner" instead of
   collapsing to plain white. 721–1024 (tablet) stays the quiet white bar, matching the golden
   sample breakpoint (student pilot precedent). On-dark ink for the whole bar. */
@media (max-width:720px){
  [data-nav="deep"] .pr2-top{
    background:linear-gradient(120deg, var(--pr2-p800) 0%, var(--pr2-p900) 100%);
    backdrop-filter:none; border-bottom:0; color:#fff;
  }
  [data-nav="deep"] .pr2-top .pr2-menu-btn{ color:#fff; }
  [data-nav="deep"] .pr2-top .pr2-menu-btn:hover{ background:rgba(255,255,255,.12); }
  [data-nav="deep"] .pr2-top .pr2-school .trust{ color:rgba(255,255,255,.62); }
  [data-nav="deep"] .pr2-top .pr2-school .name{ color:#fff; }
  [data-nav="deep"] .pr2-top .pr2-term{ color:#fff; border-color:rgba(255,255,255,.22); }
  [data-nav="deep"] .pr2-top .pr2-vsep{ background:rgba(255,255,255,.22); }
  [data-nav="deep"] .pr2-top .pr2-user .nm{ color:#fff; }
  [data-nav="deep"] .pr2-top .pr2-user .ro{ color:rgba(255,255,255,.6); }
  [data-nav="deep"] .pr2-top .pr2-user .caret{ color:rgba(255,255,255,.7); }
  [data-nav="deep"] .pr2-top .pr2-avatar{ background:rgba(255,255,255,.16); color:#fff; }
}

/* ——— responsive composition (ported from the prototype) ——— */
@media (max-width:1024px){
  .duo{grid-template-columns:minmax(0,1fr)}
  .rail{grid-template-columns:repeat(auto-fit,minmax(250px,1fr))}
}
@media (max-width:640px){
  .kpis-row{grid-template-columns:1fr 1fr}
  .quick{grid-template-columns:1fr}
  .rail{grid-template-columns:1fr}
  .mrow .when{text-align:left;flex-basis:100%;margin-top:0}
  .subjrow{flex-direction:column;gap:8px}
  .qcard{flex-direction:row;align-items:center;gap:12px;min-height:0;padding:14px 16px}
  .qcard .qb{flex:1;min-width:0}
  .qcard .go{margin:0}
  .qcard .go .gt{display:none}
  .lrow{flex-wrap:wrap}
}
`;

  /* ─────────────────────────────────────────────────────────────
     CH.2 — ICONS + MARKUP (shell ported from the prototype; all
     per-child regions are empty containers filled by renderers).
     Inline SVG sprite · 24 grid · 1.6px stroke · currentColor · no emoji.
     ───────────────────────────────────────────────────────────── */
  const ICONS = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <symbol id="i-grid" viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></symbol>
  <symbol id="i-cal" viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v3.5M15.5 3.5v3.5"/></symbol>
  <symbol id="i-target" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.2"/><path d="M12 4v2.2M12 17.8V20M4 12h2.2M17.8 12H20"/></symbol>
  <symbol id="i-file" viewBox="0 0 24 24"><path d="M13.5 3.5H7a1.5 1.5 0 0 0-1.5 1.5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5l-5-5Z"/><path d="M13.5 3.5v5h5M9 12.5h6M9 16h4"/></symbol>
  <symbol id="i-msg" viewBox="0 0 24 24"><path d="M20 12.5a7 7 0 0 1-7 6.8c-1.2 0-2.3-.2-3.3-.7L5 20l1.5-4.2a7.4 7.4 0 0 1-1.5-4.3A7 7 0 0 1 12 4.7a7 7 0 0 1 8 7.8Z"/></symbol>
  <symbol id="i-draft" viewBox="0 0 24 24"><path d="M6 19.5c-.8 0-1.2-1-.7-1.6L16.6 5.6c.6-.6 1.6-.2 1.6.7v12.2a1 1 0 0 1-1 1H6Z"/><path d="M13 12.5v3.5h3.5"/></symbol>
  <symbol id="i-ticket" viewBox="0 0 24 24"><path d="M4.5 9V7A1.5 1.5 0 0 1 6 5.5h12A1.5 1.5 0 0 1 19.5 7v2a2.5 2.5 0 0 0 0 5v2A1.5 1.5 0 0 1 18 17.5H6A1.5 1.5 0 0 1 4.5 16v-2a2.5 2.5 0 0 0 0-5Z"/><path d="M13.5 6v2M13.5 11v2M13.5 16v1.5"/></symbol>
  <symbol id="i-menu" viewBox="0 0 24 24"><path d="M4.5 7h15M4.5 12h15M4.5 17h15"/></symbol>
  <symbol id="i-x" viewBox="0 0 24 24"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/></symbol>
  <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><path d="m5.5 12.5 4.2 4.2 8.8-9.4"/></symbol>
  <symbol id="i-eye" viewBox="0 0 24 24"><path d="M3.5 12S6.5 6.5 12 6.5 20.5 12 20.5 12 17.5 17.5 12 17.5 3.5 12 3.5 12Z"/><circle cx="12" cy="12" r="2.6"/></symbol>
  <symbol id="i-lock" viewBox="0 0 24 24"><rect x="6" y="10.5" width="12" height="9" rx="1.5"/><path d="M9 10.5V8a3 3 0 0 1 6 0v2.5M12 14v2"/></symbol>
  <symbol id="i-open" viewBox="0 0 24 24"><path d="M14 5h5v5M19 5l-8 8M19 13.5V18a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18V6.5A1.5 1.5 0 0 1 6.5 5H11"/></symbol>
  <symbol id="i-home" viewBox="0 0 24 24"><path d="M4 11.5 12 5l8 6.5"/><path d="M6 10.5V18.5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V10.5"/><path d="M10 19.5V14h4v5.5"/></symbol>
  <symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.3"/><path d="M5.5 19.5a6.5 6.5 0 0 1 13 0"/></symbol>
  <symbol id="i-logout" viewBox="0 0 24 24"><path d="M13.5 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19h7"/><path d="M10 12h10m-3-3 3 3-3 3"/></symbol>
  <symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 11v4.5M12 8.2h.01"/></symbol>
  <symbol id="i-send" viewBox="0 0 24 24"><path d="M19.5 4.5 10 14M19.5 4.5 13.2 19.7l-2.6-6.4L4.3 10.9 19.5 4.5Z"/></symbol>
  <symbol id="i-phone" viewBox="0 0 24 24"><path d="M7.6 4.5c.6 0 1.4 1.5 1.8 2.7.3 1-.4 1.7-1.1 2.3.8 2 2.3 3.6 4.2 4.5.6-.7 1.3-1.4 2.2-1.1 1.2.4 2.8 1.2 2.8 1.8 0 1.6-1.4 2.9-3 2.8C10 17.1 6.9 14 6.5 9.5c-.1-1.6.1-5 1.1-5Z"/></symbol>
  <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></symbol>
  <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3.5 5 6v5.5c0 4.4 3 7.5 7 9 4-1.5 7-4.6 7-9V6l-7-2.5Z"/><path d="m9.2 12 2 2 3.6-4"/></symbol>
</defs></svg>`;

  /* 「盾牌 + 小标题 + 内容」的 inset 提示卡 —— MARKUP 里出现两次(Overview 的 ackBody、Advice 的
     advNext),骨架逐字相同,只差标题与内容。🔴 定义位置必须在 MARKUP 【之前】:MARKUP 是顶层模板串,
     求值早于文件下半部那批工具(esc 就在它下面,所以 MARKUP 里从来不能用 esc)。 */
  const insetNote = (title, body) => `<div class="pr2-card" style="background:var(--pr2-inset)">
              <div style="padding:16px var(--pr2-pad) 18px">
                <div style="display:flex;align-items:center;gap:9px;margin-bottom:8px">
                  <svg class="pr2-icon" style="color:var(--pr2-ink-500)"><use href="#i-shield"/></svg>
                  <h3 style="font-size:14px;font-weight:600;color:var(--pr2-ink-900);margin:0">${title}</h3>
                </div>${body}</div></div>`;

  const MARKUP = `
<div class="pr2-base sh-root">
${ICONS}
<div class="pr2-app" id="app" data-nav="deep">
  <div class="pr2-scrim" id="scrim"></div>

  <!-- sidebar · DEEP royal rail (data-nav="deep" · §10 · MJ 2026-07-18) -->
  <aside class="pr2-side" id="side" aria-label="Main navigation">
    <div class="side-in">
      <div class="pr2-brand">
        <span class="mark logo"><img src="${PR_LOGO}" alt=""></span>
        <div class="wd">Purple Ruler<small>Parent</small></div>
      </div>
      <div class="pr2-ticks" aria-hidden="true"></div>

      <!-- child switcher — children come from the snapshot only (server-scoped
           via ParentStudentLinks); the switcher never fetches by raw ID -->
      <div class="pr2-ngroup" id="kidsLabel" hidden>Viewing</div>
      <div class="kids" id="kids" role="group" aria-label="Choose a child"></div>
      <!-- PAR-SILENT B5/B6:切换失败 / 缓存过期的留痕坑位。role=status ⇒ 屏幕阅读器也会念出来,
           不然「留痕」只对看得见的人成立。 -->
      <div class="kidnote" id="kidNote" role="status" hidden></div>

      <div class="pr2-ngroup">Your child</div>
      <a class="pr2-nav" href="#overview" data-sec="overview" aria-current="page"><svg class="pr2-icon"><use href="#i-grid"/></svg>Overview</a>
      <a class="pr2-nav" href="#timetable" data-sec="timetable"><svg class="pr2-icon"><use href="#i-cal"/></svg>Timetable</a>
      <a class="pr2-nav" href="#progress" data-sec="progress"><svg class="pr2-icon"><use href="#i-target"/></svg>Progress</a>
      <a class="pr2-nav" href="#reports" data-sec="reports"><svg class="pr2-icon"><use href="#i-file"/></svg>Reports<span class="dot" id="repDot" hidden title="New report ready"></span></a>

      <div class="pr2-ngroup">You &amp; the school</div>
      <a class="pr2-nav" href="#messages" data-sec="messages"><svg class="pr2-icon"><use href="#i-msg"/></svg>Texts &amp; contact</a>
      <a class="pr2-nav" href="#advice" data-sec="advice"><svg class="pr2-icon"><use href="#i-draft"/></svg>Share an update<span class="dot" id="advDot" hidden title="New reply from the team"></span></a>
      <a class="pr2-nav" href="#tickets" data-sec="tickets"><svg class="pr2-icon"><use href="#i-ticket"/></svg>Tickets<span class="count" id="navCount" hidden>0</span></a>

      <div class="pr2-side-foot">
        <div class="pr2-credit">
          <div class="lab">Something to tell us?</div>
          <p style="margin:6px 0 6px;font-size:12px;line-height:1.55">
            A new EHCP, a worry, a question &mdash; it all helps your child&rsquo;s tutors.</p>
          <a href="#advice" data-goto="advice">Share an update &rarr;</a>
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
        <div class="name" id="topName">Parent portal</div>
      </div>
      <span class="sp"></span>
      <span class="sh-badge" id="mockBadge" hidden>Sample data</span>
      <span class="pr2-term" id="termPill" style="cursor:default" hidden><svg class="pr2-icon"><use href="#i-cal"/></svg><span id="termLabel"></span></span>
      <span class="pr2-vsep"></span>
      <div class="pr2-user" id="userBtn" role="button" tabindex="0" aria-haspopup="dialog" aria-label="Account menu">
        <span class="pr2-avatar" id="avatar">&ndash;</span>
        <div class="u-meta"><div class="nm" id="userNm">Parent</div><div class="ro" id="userRo">Parent / carer</div></div>
        <svg class="pr2-icon caret"><use href="#i-arrow"/></svg>
      </div>
    </header>

    <main class="pr2-content">
      <div class="gate" id="gate" hidden></div>

      <!-- CT-016 v1.3 通用读失败条:落不到任何区的码(无区的 CONTACT_CHANGE + 未知码)。
           🔴 必须在 #secWrap 【外面】—— 放进 #sec-overview 里,家长站在别的区时这条就不存在了
              (#1227 r1 blocking ③ 判死:先进 advice 再收到 CONTACT 码 ⇒ 彻底静默)。
              区级失败卡住在各自区里是对的(区在哪它在哪);这条是【页面级】的,没有自己的区。 -->
      <div id="rfOther" hidden style="margin:0 0 14px"></div>

      <div id="secWrap">
      <p class="pr2-msg" id="clockNote" data-clocknote="1" hidden></p>
      <!-- ─────────────── OVERVIEW (redesign 1a "Today first" · FT-018) ─────────────── -->
      <section class="app-sec on" id="sec-overview" aria-label="Overview">
        <div class="pr2-masthead">
          <div>
            <div class="eyebrow" id="ovEyebrow">Parent home</div>
            <h1 class="pr2-greeting" id="greeting">Welcome</h1>
            <div class="sub" id="ovSub"></div>
          </div>
          <div class="pr2-actions">
            <button class="pr2-btn primary" data-goto="advice"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-draft"/></svg>Share an update</button>
          </div>
        </div>
        <div class="pr2-ticks pr2-headrule" aria-hidden="true"></div>

        <div class="pr2-kpis kpis-row" id="kpis"></div>

        <div class="ov-duo">
          <div class="ov-left">
            <div class="pr2-card">
              <div class="pr2-card-h"><h2>This week&rsquo;s timetable</h2><span class="viewonly-tag"><svg class="pr2-icon"><use href="#i-lock"/></svg>View only</span>
                <a href="#timetable" data-goto="timetable" style="margin-left:auto;font-size:12.5px">Full timetable &rarr;</a></div>
              <div class="lrows" id="ovWeekRows"></div>
              <div class="pr2-card-f" style="display:flex;align-items:center;gap:7px">
                <svg class="pr2-icon" style="width:13px;height:13px;color:var(--pr2-ink-400)"><use href="#i-info"/></svg>
                <span style="font-size:11.5px;color:var(--pr2-ink-500)">As a parent you can view lessons but not join them.</span>
              </div>
            </div>

            <div class="pr2-card" id="famttCard" hidden><div id="famttBody"></div></div><!-- O4 待办坑位:默认 hidden,渲染与「为什么不画空卡」见 assets/pr-family-timetable.v1.js 头注 -->

            <!-- PAR-ADDSUBJ · position A (MJ 拍): directly after the week's timetable, so it reads as
                 "that's the week — want another subject?". Deliberately NOT inside the timetable card:
                 in there it reads as part of the schedule, and it would collide with the View-only note.
                 ⚠️ Copy deliberately does NOT say "that's everything for this term" (the Student wording):
                 on this page a zero-lesson week can be a holiday or an un-scheduled week, so that phrase
                 would assert something we don't know — same class of defect as PAR-B1 (a blank calendar
                 cell reading as "no lessons"). Body text is filled in _renderOverview so the child's
                 name follows the switcher (and falls back to "your child" when no child is resolved). -->
            <div class="pr2-card" id="addSubjCard">
              <div class="pr2-empty">
                <div class="disc"><svg class="pr2-icon"><use href="#i-cal"/></svg></div>
                <h3>Want to add another subject?</h3>
                <p id="addSubjBody"></p>
                <div style="margin-top:14px"><button class="pr2-btn primary" id="addSubjBtn"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-send"/></svg>Ask about a subject</button></div>
              </div>
            </div>

            <div class="quick">
              <button class="qcard" data-goto="progress">
                <span class="disc"><svg class="pr2-icon"><use href="#i-target"/></svg></span>
                <span class="qb"><span class="qt">Progress</span>
                <span class="qprev" id="qProg"></span></span>
                <span class="go"><span class="gt">See progress</span><svg class="pr2-icon"><use href="#i-arrow"/></svg></span>
              </button>
              <button class="qcard" data-goto="messages">
                <span class="disc"><svg class="pr2-icon"><use href="#i-msg"/></svg></span>
                <span class="qb"><span class="qt">Texts &amp; contact</span>
                <span class="qprev" id="qTexts"></span></span>
                <span class="go"><span class="gt">Open</span><svg class="pr2-icon"><use href="#i-arrow"/></svg></span>
              </button>
              <button class="qcard" data-goto="tickets">
                <span class="disc"><svg class="pr2-icon"><use href="#i-ticket"/></svg></span>
                <span class="qb"><span class="qt">Tickets</span>
                <span class="qprev" id="qTix"></span></span>
                <span class="go"><span class="gt">Raise a ticket</span><svg class="pr2-icon"><use href="#i-arrow"/></svg></span>
              </button>
            </div>
          </div>

          <div class="ov-rail">
            <div class="pr2-card" id="attnCard">
              <div class="pr2-card-h"><h2>Needs your attention</h2><span class="meta pr2-mono" id="attnCount"></span></div>
              <div class="ov-attn" id="attnRows"></div>
            </div>
            <div class="pr2-card">
              <div class="pr2-card-h"><h2>Latest report</h2></div>
              <div style="padding:2px var(--pr2-pad) 16px" id="latestRep"></div>
            </div>
            ${insetNote('Your updates reach the tutors', `<div id="ackBody"></div>
                <button class="pr2-btn ghost sm" data-goto="advice">Share something new</button>`)}
          </div>
        </div>
      </section>

      <!-- ─────────────── TIMETABLE (view only · FT-019 · leave FT-043) ─────────────── -->
      <section class="app-sec" id="sec-timetable" aria-label="Timetable">
        <div class="pr2-masthead">
          <div>
            <div class="eyebrow" id="ttEyebrow">Your child</div>
            <h1><span class="kidname">Your child</span>&rsquo;s timetable</h1>
            <div class="sub" id="ttSub">Lesson times and tutors &middot; as a parent you can view lessons but not join them</div>
          </div>
          <div class="pr2-actions">
            <button class="pr2-btn primary" id="leaveBtn"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-cal"/></svg>Request leave</button>
          </div>
        </div>
        <div class="pr2-ticks pr2-headrule" aria-hidden="true"></div>

        <div class="pr2-stagger">
          <div class="pr2-card" style="margin-top:16px">
            <div class="pr2-card-h"><h2>Timetable</h2><span class="viewonly-tag" id="ttMeta"><svg class="pr2-icon"><use href="#i-lock"/></svg>View only</span><span class="monthlabel" id="monthMeta"></span>
              <div class="wknav" id="mnNav" role="group" aria-label="Change month">
                <button type="button" class="wkbtn" data-mn="prev" aria-label="Previous month"><svg class="pr2-icon"><use href="#i-arrow"/></svg></button>
                <button type="button" class="wkbtn lbl" data-mn="this" id="mnThis">This month</button>
                <button type="button" class="wkbtn nxt" data-mn="next" aria-label="Next month"><svg class="pr2-icon"><use href="#i-arrow"/></svg></button>
              </div></div>
            <div id="ttGrid"></div>
            <div class="pr2-legend">
              <span class="li"><svg class="pr2-icon" style="width:12px;height:12px;color:var(--pr2-ink-400)"><use href="#i-info"/></svg> Joining lessons is for pupils &mdash; parents view only</span>
            </div>
          </div>
        </div>
      </section>

      <!-- ─────────────── PROGRESS vs EXPECTATIONS (ARE · FT-039) ─────────────── -->
      <section class="app-sec" id="sec-progress" aria-label="Progress vs expectations">
        <div class="pr2-masthead">
          <div>
            <div class="eyebrow" id="prEyebrow">Your child</div>
            <h1>Progress vs expectations</h1>
            <div class="sub" id="prSub">Where <span class="kidname">your child</span> is against what&rsquo;s expected for their year group &mdash; in plain English</div>
          </div>
        </div>
        <div class="pr2-ticks pr2-headrule" aria-hidden="true"></div>

        <div class="pr2-stagger">
          <div class="pr2-card" style="margin-top:16px">
            <div class="pr2-card-h"><h2>Progress vs age-related expectations</h2><span class="meta" id="areMeta"></span></div>
            <div class="are-intro">
              <b>&ldquo;Age-related expectations&rdquo; (ARE)</b> is what a pupil is expected to know and do for their year group.
              Short, low-stress checks in lessons and self-study keep this up to date &mdash; nothing feels like an exam.
            </div>
            <div id="areRows"></div>
            <div class="qa-note"><svg class="pr2-icon"><use href="#i-shield"/></svg>
              Assessed from every lesson and checked by the Purple Ruler team before it appears here. If a subject
              hasn&rsquo;t been assessed yet, we say <b style="font-weight:500;color:var(--pr2-ink-500)">not yet tested</b> &mdash; we never guess.</div>
            <div class="pr2-card-f"><a href="#reports" data-goto="reports">Read the half-termly report &rarr;</a></div>
          </div>
        </div>
      </section>

      <!-- ─────────────── REPORTS (half-termly · FT-040) ─────────────── -->
      <section class="app-sec" id="sec-reports" aria-label="Reports">
        <div class="pr2-masthead">
          <div>
            <div class="eyebrow" id="repEyebrow">Your child</div>
            <h1>Reports</h1>
            <div class="sub" id="repSub"><span class="kidname">Your child</span>&rsquo;s reports &mdash; a short one after every lesson, plus the half-termly summary written by the Purple Ruler team</div>
          </div>
        </div>
        <div class="pr2-ticks pr2-headrule" aria-hidden="true"></div>

        <div class="pr2-stagger">
          <!-- Lesson reports (per-lesson · #102) — hidden until the snapshot carries lessonReports (defensive) -->
          <div class="pr2-card" id="lessonCard" style="margin-top:16px" hidden>
            <div class="pr2-card-h"><h2>Lesson reports</h2><span class="meta" id="lessonMeta"></span></div>
            <div class="lreps" id="lessonRows"></div>
            <div class="pgfoot" id="lessonPager" hidden></div>
          </div>
          <!-- Half-termly reports (AIReports · FT-040) — unchanged -->
          <div class="pr2-card" style="margin-top:16px">
            <div class="pr2-card-h"><h2>Half-termly reports</h2></div>
            <div id="repTable"></div>
            <div class="qa-note" id="repNote"><svg class="pr2-icon"><use href="#i-info"/></svg>
              <span>Each report is emailed to you, with a link by text.</span></div>
          </div>
          <!-- Catch-up recordings (LS-RECORDING-CATCHUP 单 PC) — 默认 hidden:零行与键缺席都不出组
               (契约 §4.3.3 第 1 / 第 5 行)。标题文字由 _renderCatchup 从 REC_COPY.title 写入,
               不在这里写死 —— 契约冻结的是那一串逐字,真源只许有一处。 -->
          <div class="pr2-card" id="pcuCard" style="margin-top:16px" hidden>
            <div class="pr2-card-h"><h2 id="pcuTitle"></h2></div>
            <div class="lreps" id="pcuRows"></div>
          </div>
        </div>
      </section>

      <!-- ─────────────── TEXTS & CONTACT (FT-041) ─────────────── -->
      <section class="app-sec" id="sec-messages" aria-label="Texts and contact">
        <div class="pr2-masthead">
          <div>
            <div class="eyebrow" id="msgEyebrow">You &amp; the school</div>
            <h1>Texts &amp; contact</h1>
            <div class="sub">The texts we send you, and the number we send them to</div>
          </div>
        </div>
        <div class="pr2-ticks pr2-headrule" aria-hidden="true"></div>

        <div class="duo pr2-stagger">
          <div>
            <div class="pr2-card">
              <div class="pr2-card-h"><h2>Texts to you</h2>
                <span class="meta">low attendance &middot; Important Information</span></div>
              <div class="mrows" id="msgRows"></div>
              <div class="qa-note" style="border-top:1px solid var(--pr2-line-soft)"><svg class="pr2-icon"><use href="#i-info"/></svg>
                Every text is sent automatically &mdash; low-attendance nudges, and important information you need
                to know.</div>
            </div>
          </div>

          <div class="rail">
            <div class="pr2-card">
              <div class="pr2-card-h"><h2>Your contact details</h2></div>
              <div style="padding:12px var(--pr2-pad) 18px">
                <p class="contact-line" id="contactLine"></p>
                <!-- online number change hidden until Twilio/OTP is wired (OTP_DELIVERY_ENABLED=false).
                     Read-only until then — a working button would deceive. Restore the OTP flow from git. -->
                <div class="qa-note" style="padding:14px 0 0;border-top:0"><svg class="pr2-icon"><use href="#i-info"/></svg>
                  This is the number we text about your child. To update it, contact the Purple Ruler team
                  and we&rsquo;ll change it for you.</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ─────────────── SHARE AN UPDATE (FT-020) ─────────────── -->
      <section class="app-sec" id="sec-advice" aria-label="Share an update">
        <div class="pr2-masthead">
          <div>
            <div class="eyebrow" id="advEyebrow">You &amp; the school</div>
            <h1>Share an update</h1>
            <div class="sub">Tell <span class="kidname">your child</span>&rsquo;s teachers about a new EHCP, learning plan or anything that helps them support them</div>
          </div>
        </div>
        <div class="pr2-ticks pr2-headrule" aria-hidden="true"></div>

        <div class="duo pr2-stagger">
          <div class="pr2-card">
            <div class="pr2-card-h"><h2>New update for the teaching team</h2></div>
            <div class="adv-hint" id="advHint"><svg class="pr2-icon"><use href="#i-info"/></svg><span>Need an answer? <a href="#tickets" data-goto="tickets">Raise a ticket instead</a> &mdash; we reply within a school day.</span></div>

            <form class="formbody" id="advForm" novalidate>
              <div class="pr2-field">
                <div class="lab">Who is this about?</div>
                <div class="pr2-chips" id="advKid"></div>
              </div>
              <div class="pr2-field">
                <div class="lab">What kind of update?</div>
                <div class="pr2-chips" id="advType">
                  <button type="button" class="pr2-chip" aria-pressed="true" data-val="ehcp">New EHCP</button>
                  <button type="button" class="pr2-chip" aria-pressed="false" data-val="learning_plan">Updated learning plan</button>
                  <button type="button" class="pr2-chip" aria-pressed="false" data-val="health">Health or medication</button>
                  <button type="button" class="pr2-chip" aria-pressed="false" data-val="other">Something else</button>
                </div>
              </div>
              <div class="pr2-field">
                <label for="advNote">Your update</label>
                <textarea class="pr2-input area" id="advNote" rows="4" placeholder="Write as much or as little as you like &mdash; you can attach a document too."></textarea>
              </div>
              <div class="pr2-field">
                <div class="lab">Attachment <span style="text-transform:none;letter-spacing:0;color:var(--pr2-ink-300)">(optional)</span></div>
                <div class="attrow" id="attRow">
                  <button type="button" class="pr2-btn ghost sm" id="attBtn"><svg class="pr2-icon" style="width:13px;height:13px"><use href="#i-file"/></svg>Attach a document</button>
                  <span class="att-note">PDF, Word or image &middot; up to 10 MB</span>
                </div>
                <input type="file" id="attInput" hidden
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png">
              </div>
              <div class="sc-err" id="advErr" hidden><svg class="pr2-icon"><use href="#i-info"/></svg><div class="msg" id="advErrMsg"></div><button type="button" class="pr2-btn quiet" id="advRetry">Try again</button></div>
              <div class="note"><svg class="pr2-icon"><use href="#i-lock"/></svg>
                Anything you share goes straight to the tutors who teach your child, and stays on their record
                so any new tutor sees it too. It is never shown to other families.</div>
              <div class="fr">
                <button type="submit" class="pr2-btn primary" id="advSubmit"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-send"/></svg>Send to the teaching team</button>
              </div>
            </form>

            <div class="confirm" id="advConfirm">
              <div class="pr2-outcome sm" data-st="success"><svg class="pr2-icon"><use href="#i-check"/></svg></div>
              <h3>Received &mdash; thank you</h3>
              <p>Your update is with the teaching team. It&rsquo;s saved on your child&rsquo;s record, and the tutors
                who teach them will see it before their next lesson.</p>
              <div class="secure"><svg class="pr2-icon"><use href="#i-lock"/></svg>Delivered securely &middot; receipt <span class="pr2-mono" id="advReceipt"></span></div>
              <button class="pr2-btn ghost sm" data-reset="adv">Share another update</button>
            </div>
          </div>

          <div class="rail">
            <div class="pr2-card">
              <div class="pr2-card-h"><h2>Your updates</h2></div>
              <div class="adv-ups" id="advUpdatesList"></div>
            </div>
            ${insetNote('What happens next', `<p style="margin:0;font-size:12.5px;line-height:1.65;color:var(--pr2-ink-700)" id="advNext">
                  Updates go to the tutors and the support team &mdash; not into a void. You&rsquo;ll see them
                  acknowledged here.</p>`)}
          </div>
        </div>
      </section>

      <!-- ─────────────── TICKETS (FT-042 · own tickets only) ─────────────── -->
      <section class="app-sec" id="sec-tickets" aria-label="Tickets">
        <div class="pr2-masthead">
          <div>
            <div class="eyebrow" id="tkEyebrow">You &amp; the school</div>
            <h1>Tickets</h1>
            <div class="sub">Raise a question and track it &mdash; this list shows the tickets <b style="font-weight:500">you</b> have raised</div>
          </div>
        </div>
        <div class="pr2-ticks pr2-headrule" aria-hidden="true"></div>

        <div class="duo pr2-stagger">
          <div class="pr2-card">
            <div class="pr2-card-h"><h2>Raise a ticket</h2></div>
            <form class="formbody" id="tkForm" novalidate>
              <div class="pr2-field">
                <div class="lab">About</div>
                <div class="pr2-chips" id="tkKid"></div>
              </div>
              <div class="pr2-field">
                <label for="tkCat">What&rsquo;s it about?</label>
                <!-- Options filled from TK_TOPIC at mount (fillTopics) = ONE source for dropdown + ticket row.
                     Do NOT hand-write <option>s back in: that is the two-source split this replaced. -->
                <select class="pr2-input" id="tkCat">
                  <option value="" selected>Choose a topic&hellip;</option>
                </select>
              </div>
              <div class="pr2-field">
                <label for="tkMsg">Tell us a bit more</label>
                <textarea class="pr2-input area" id="tkMsg" rows="3" placeholder="A sentence or two is plenty."></textarea>
              </div>
              <div class="sc-err" id="tkErr" hidden><svg class="pr2-icon"><use href="#i-info"/></svg><div class="msg" id="tkErrMsg"></div><button type="button" class="pr2-btn quiet" id="tkRetry">Try again</button></div>
              <div class="note"><svg class="pr2-icon"><use href="#i-info"/></svg>
                We reply within one working day. For anything urgent about safety, contact the school directly.</div>
              <div class="fr">
                <button type="submit" class="pr2-btn primary" id="tkSubmit"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-send"/></svg>Raise the ticket</button>
              </div>
            </form>
            <div class="confirm" id="tkConfirm">
              <div class="pr2-outcome sm" data-st="success"><svg class="pr2-icon"><use href="#i-check"/></svg></div>
              <h3>Ticket raised</h3>
              <p>We&rsquo;ve got it. You&rsquo;ll see the status change here, and we&rsquo;ll be in touch within one working day.</p>
              <div class="secure"><svg class="pr2-icon"><use href="#i-lock"/></svg>Reference <span class="pr2-mono" id="tkReceipt"></span></div>
              <button class="pr2-btn ghost sm" data-reset="tk">Raise another</button>
            </div>
          </div>

          <div class="rail">
            <div class="pr2-card">
              <div class="pr2-card-h"><h2>Your tickets</h2><span class="meta" id="tkMeta"></span></div>
              <div style="padding:4px var(--pr2-pad) 10px" id="ticketList"></div>
              <div class="qa-note" style="border-top:1px solid var(--pr2-line-soft)"><svg class="pr2-icon"><use href="#i-info"/></svg>
                Anything your school raises with us is handled with the school directly &mdash; this list is just yours.</div>
            </div>
          </div>
        </div>
      </section>
      </div>

      <footer class="pr2-foot">
        <div class="fmk"><span>Purple Ruler &middot; Parent</span><span class="pr2-mono" id="footNote"></span></div>
        <div>DfE-accredited online education &middot; safeguarding-first</div>
      </footer>
    </main>
  </div>
</div>

<!-- report viewer (native dialog · ADR-013) -->
<dialog class="pr2-dialog" id="repDlg">
  <div class="pr2-sheet">
    <div class="pr2-sheet-h">
      <div><h3 id="repDlgTitle">Report</h3><div class="ctx rep-att" id="repDlgAtt"></div></div>
      <button class="x" aria-label="Close" data-close="repDlg"><svg class="pr2-icon"><use href="#i-x"/></svg></button>
    </div>
    <div class="pr2-sheet-b rep-scroll" style="grid-template-columns:1fr;gap:16px" id="repDlgBody"></div>
    <div class="pr2-sheet-f">
      <!-- Footer copy is PER REPORT TYPE, because #repDlg is a shared shell serving two different things
           (_openLessonReport = a tutor's write-up of one lesson · _openReport = the half-term aggregate).
           The default below is the HALF-TERM wording and stays as it was: that report really is compiled
           from every lesson (its fields are attendancePct / overallBand / subjects / quote — no author),
           so "automatically" is accurate there. _openLessonReport overrides it — see FOOT_LESSON. -->
      <div class="est"><div class="e2" id="repDlgFoot">Written automatically from every lesson &middot; checked by the Purple Ruler team</div></div>
      <button class="pr2-btn ghost" data-close="repDlg">Close</button>
    </div>
  </div>
</dialog>

<!-- Catch-up 录像播放窗(LS-RECORDING-CATCHUP 单 PC)。
     ⚠️⚠️ URL 卫生照 student-dashboard REC-1(MJ 2026-08-03 收紧;Architect 2026-11-05 21:21 判词点名家长端对齐,
     编排者 21:49 裁走 (a):格加在本实施单、出处决策台 NO.7239,属 r0 射程外加固):
       · 播放台 **空着是故意的** —— 播放器由 _pcuMount() 拿到授权 URL 后才建,URL 从不出现在这份静态模板里;
       · 关窗即拆节点(不是清 src):src='' 的 iframe 仍在 DOM 里留 about:blank,而家长的期待是「关了就没了」;
       · URL **不存实例**(留着等于换个地方存同一条链);不上地址栏、不进历史;
       · **没有「Open in new tab」出口** —— 同仓 view-recordings.js 是 legacy 的 window.open 做法,别照它抄。 -->
<dialog class="pr2-dialog" id="pcuDlg" aria-label="Catch-up lesson recording">
  <div class="pr2-sheet">
    <div class="pr2-sheet-h">
      <div><h3 id="pcuDlgTitle">Catch-up lesson recording</h3></div>
      <button class="x" aria-label="Close" data-pcu-close="1"><svg class="pr2-icon"><use href="#i-x"/></svg></button>
    </div>
    <div class="pr2-sheet-b" style="grid-template-columns:1fr"><div class="pcu-stage" id="pcuStage"></div></div>
    <div class="pr2-sheet-f"><button class="pr2-btn ghost" data-pcu-close="1">Close</button></div>
  </div>
</dialog>

<!-- contact update dialog removed (⑤): online number change hidden until Twilio/OTP is wired. -->

<!-- request leave dialog removed (MSG-0082 D2): leave rides submitTicket now — see _openLeaveTicket + the tkCat "Leave" option -->

<!-- CATC-TIMETABLE-OWNER O4 编辑面(契约 §五 D2–D7;ADR-013 原生 dialog):面里的一切由共享件画,本模板只给坑位与关窗。 -->
<dialog class="pr2-dialog" id="famttDlg" aria-label="Weekly timetable">
  <div class="pr2-sheet">
    <div class="pr2-sheet-h"><h3 id="famttDlgTitle"></h3><button class="x" aria-label="Close" data-close="famttDlg"><svg class="pr2-icon"><use href="#i-x"/></svg></button></div><!-- MODAL-POLISH:原来这里是空 div,标题画在 sheet-b 里 ⇒ 头那行只剩一个 ×,82px 空白压着标题 -->
    <div class="pr2-sheet-b" style="grid-template-columns:1fr" id="famttDlgBody"></div>
    <div class="pr2-sheet-f"><button class="pr2-btn ghost" data-close="famttDlg">Close</button></div>
  </div>
</dialog>

<!-- account menu · native <dialog>.showModal() · ADR-013 (identity + Account & login[条件] + Log out) -->
<dialog class="pr2-dialog acct" id="acctDlg" aria-label="Account">
  <div class="acct-menu">
    <div class="acct-head"><span class="pr2-avatar" id="acctAv">&ndash;</span>
      <div class="u-meta"><div class="nm" id="acctNm">Parent</div><div class="ro" id="acctRo">Parent / carer</div></div>
      <button type="button" class="acct-x" id="acctClose" aria-label="Close menu"><svg class="pr2-icon"><use href="#i-x"/></svg></button></div>
    <a class="acct-item" id="acctHome" href="/"><svg class="pr2-icon"><use href="#i-home"/></svg>Purple Ruler website</a>
    <a class="acct-item" id="acctAccount" hidden><svg class="pr2-icon"><use href="#i-user"/></svg>My account</a>
    <button type="button" class="acct-item danger" id="logoutBtn"><svg class="pr2-icon"><use href="#i-logout"/></svg>Log out</button>
    <!-- PAR-SILENT A1:登出失败的坑位。文案必须说【仍处于登录状态】—— 家长以为登出了而没有,
         在共用设备(学校前台/家里公用平板)上是隐私暴露,不是一次失败的点击。 -->
    <div class="sc-err" id="acctErr" hidden><svg class="pr2-icon"><use href="#i-info"/></svg><div class="msg">We couldn&rsquo;t sign you out just now &mdash; you are <b>still signed in</b> on this device. Please try again.</div><button type="button" class="pr2-btn quiet" id="acctRetry">Try again</button></div>
  </div>
</dialog>

<div class="pr2-toast-host" id="toastHost"></div>
`;

  /* ─────────────────────────────────────────────────────────────
     CH.4 — helpers
     ───────────────────────────────────────────────────────────── */
  // PR-ESC-BEGIN · 真源 tests/arch/pr-esc.canonical.txt(ARCH-017 族①)· 改模板后跑 node scripts/sync-canonical.js
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  // PR-ESC-END
  const pad2 = (n) => String(n).padStart(2, '0');
  const dKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const tKey = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const mondayOf = (d) => { const m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };
  const monthKeyOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`;   // 'YYYY-MM-01' (timetable month nav key)
  const MON_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MON_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /* wall-clock text → local Date (frozen precedent: no timezone conversion) */
  const parseLocal = (dateStr, timeStr) => {
    const dp = String(dateStr || '').split('-'), tp = String(timeStr || '0:0').split(':');
    return new Date(+dp[0], +dp[1] - 1, +dp[2], +tp[0] || 0, +tp[1] || 0);
  };
  const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayShort = (dateStr) => { const d = parseLocal(dateStr, '00:00'); return isNaN(d) ? '' : DAY_SHORT[d.getDay()]; };
  const dayNum = (dateStr) => { const p = String(dateStr || '').split('-'); return p[2] ? String(+p[2]) : ''; };

  function catOf(label) {
    const p = String(label || '').toLowerCase();
    if (p.includes('academy')) return 'a';
    if (p.includes('blueprint')) return 'b';
    if (p.includes('distinction')) return 'd';
    if (p.includes('evolve')) return 'e';
    if (p.includes('compass')) return 'c';
    /* 🔴 2026-08-13:默认从 'c' 改成 ''。原来 'c' 身兼两职(Compass + 兜底),于是词表外的档位
       与真 Compass 在屏幕上【完全同形】—— 看的人分不出「我们知道这是 Compass」和「我们不认识」。
       实测(锚点 §G):喂 'Bogus Tier' 与喂 'Compass' 都画出一个 C。
       修法顺序不可颠倒:先加上面那条显式 compass 分支,再改默认;反过来会把真 Compass 一起干掉。 */
    return '';
  }
  /* PAR-PROG (2026-08-10): the backend ships one FINISHED display item per curriculum value —
     {code,label,tooltip,cat,known} — and `items` is the whole answer. The top-level label/cat it also
     sends are a compatibility channel for the pre-PAR-PROG bundle, and go EMPTY the moment a pupil holds
     more than one value (or any unrecognised one), so reading the top level here would blank a dual-tier
     pupil's cell. Read items; fall back to the top level only when items is absent — i.e. a backend that
     has not shipped this yet, not a pupil with no programme.
     🔴 The CE holds NO copy of the mapping ON PURPOSE (backend `lib/programmeCatalog.js` is the single
     source, spec §4.6 — two copies of a display table always drift). Nothing below translates a machine
     word or picks a badge letter: an unrecognised value arrives with cat:'' and gets NO badge, which is
     exactly the PAR-B3 rule ("unknown must read as unknown") arriving from the other side. */
  function progItems(p) {
    return (Array.isArray(p.items) ? p.items : [])
      .map((it) => ((it && typeof it === 'object')
        ? { label: String(it.label || it.code || ''), tooltip: String(it.tooltip || ''), cat: String(it.cat || '').toLowerCase() }
        : { label: '', tooltip: '', cat: '' }))
      .filter((it) => it.label);                 // a value with no printable text is the ONLY thing dropped
  }
  /* Cross-repo tripwire (backend gate r1 ②). The CE cannot diff a table it deliberately does not hold, so
     the seam is guarded at RUNTIME: pin the fingerprint this bundle was built against and say so when the
     backend's table moves underneath it. Value read from the backend's own export, never re-derived here —
     its serialiser separates fields with literal U+0001/U+0002 control characters that are INVISIBLE in a
     diff, so a "careful" hand-copy of the algorithm silently produces a different hash (measured 2026-08-10).
     Warn and RENDER ANYWAY: a Wix Publish is whole-site, so the backend legitimately goes live before this
     bundle does, and refusing to render would blank the cell for every parent in that window.
     ⚠️ fingerprints only — items carry a pupil's programme and CE logs are public (no PII, ever). */
  /* CAT-B-ALIAS ①(CT-011 §一.3,2026-08-13):白名单改【数组】,为两仓指纹交换开双值窗口 ——
     主仓 Blueprint 别名单(②)合入时指纹换新,而 Wix Publish 整站先行,窗口内新旧都是已知目录。
     🔴 只认名单内的已知值,不是放宽:名单外照样告警(⑦/⑭ 两条钉着,⑭ 是编排者点名要的
     「第三个值必红」)。测试侧不再手抄镜像常量,机器抽本数组(⑬ 连到期项一起抽)。
     ✅ 三步已走完(08-13 当日):① 开双值窗口 → ②(主仓 #791)Blueprint 别名合入、指纹换新
        → ③ 本次收回旧值 ee1749b7,恢复单值。窗口连同它的 owner/到期项豁免头一并撤销 ——
        豁免过期不撤 = 永久放行,这正是 CANON-F5 要防的。
     🔴 收之前核过前置(不是「#791 已合」就算):**跑主仓 main 的 programmeCatalog 取导出值**,
        实测 CATALOG_FINGERPRINT === 'ef9fd6d0' 才收。不自己复刻那个算法:它的 serialiser 用字面
        U+0001/U+0002 分隔,diff 与终端都不显形,「仔细手抄」照样得出另一个哈希(08-10 实测过)。
     🔴 数组元素只写 8 位十六进制字面量、别加行内注释(⑬ 按此形状抽);本段刻意不写出到期项的
        机读标记 —— ⑬ 要求它全仓恰好一条,散文里写个示例就会被抽成真值(预演实测过:抽到示例串,
        红在错误的支路上,而「红了」看起来像守卫在工作)。 */
  const PROG_FPS = ['ef9fd6d0'];
  let progFpWarned = false;
  function progFpCheck(fp) {
    if (!fp || PROG_FPS.indexOf(fp) !== -1 || progFpWarned) return;
    progFpWarned = true;                         // once per session: a mismatch is a standing state, not an event
    console.warn(`[parent-dashboard] programme catalogue fingerprint mismatch — bundle built against ${PROG_FPS.join('/')}, backend sent ${fp}. Rendering what the backend sent.`);
  }
  /* §2 thresholds stay CE-side (CSS can't do maths); band→colour lives in the §12 register */
  const attBand = (pct) => (pct >= 90 ? 'att-high' : pct >= 80 ? 'att-watch' : 'att-risk');

  /* ARE band → display. Labels are fixed English UI copy (CE-side by contract);
     colour comes from the §12 register via data-st — the CE never picks colours.
     `above` has no register entry yet — it borrows the working-at entry (same
     green under the current colour law); gap reported to the Orchestrator.
     `not_yet_tested` renders the neutral ghost pill (no colour = not a state colour). */
  const BAND = Object.assign(Object.create(null), {
    above: { label: 'Above expectations', st: 'working-at' },
    working_at: { label: 'Working at', st: 'working-at' },
    working_towards: { label: 'Working towards', st: 'working-towards' },
    not_yet_tested: { label: 'Not yet tested', st: null },
  });
  const bandPill = (band) => {
    const b = BAND[band] || { label: String(band || '—'), st: null };
    return b.st ? `<span class="pr2-pill" data-st="${b.st}">${esc(b.label)}</span>`
      : `<span class="pr2-pill ghost">${esc(b.label)}</span>`;
  };

  const UPDATE_TYPE_LABEL = Object.assign(Object.create(null), { ehcp: 'New EHCP', learning_plan: 'Updated learning plan', health: 'Health or medication', other: 'Update' });   /* PAR-PROTOKEY 2026-09-08 NO.3580:键来自载荷 ⇒ Object.create(null) 打底,原型键(constructor / __proto__)必须落兜底,不许取到原型上的函数。*/
  /* advice-update lifecycle → human copy + colour tone. Parent reads it at a glance; the raw status word
     (pending/synced/…) is NEVER shown. A teamReply present overrides everything to 'Replied' (purple). An
     unknown/absent status → a neutral "with the team" copy (still never the raw word). Mirrors student #139. */
  const ADV_STATUS = Object.assign(Object.create(null), {
    pending: { label: 'Delivered — waiting for the team to review', tone: 'pending' },   // amber
    synced: { label: 'Received by the team', tone: 'synced' },                            // green
    received: { label: 'Received and applied by the teaching team', tone: 'synced' },     // legacy green
  });
  const advStatus = (u) => {
    if (u && typeof u.teamReply === 'string' && u.teamReply.trim()) return { label: 'Replied', tone: 'replied' };
    return ADV_STATUS[String((u && u.status) || '').toLowerCase()] || { label: 'Delivered — with the team', tone: 'pending' };
  };
  /* ticket statusKey → §12 lifecycle semantic; unknown status falls back to the
     neutral ticket-open per the register rule (never blank, never hand-picked) */
  /* 键带引号 = 给守卫抽取用(同 TK_STATUS_KEY,见 tests/arch/ticket-status-domain.parent.test.js)。 PAR-PROTOKEY 2026-09-08:【防御性打底】—— 它的键只由 tkStatusKey() 的闭合输出喂(:2671 / :2715 都传 statusKey,值域 = 空串 ∪ 5 个已知键),今天够不着载荷,故【无毒值格】;打底是为了将来有人把载荷直接接上来。(r1 gate 指正:原疤写「键来自载荷」是错的,会让读者去找一组不存在的毒值格。) */
  const TICKET_ST = Object.assign(Object.create(null), { 'open': 'ticket-open', 'in_progress': 'ticket-in-progress', 'pending_close': 'ticket-pending-close', 'resolved': 'ticket-resolved', 'complete': 'ticket-complete' });
  const ticketSt = (key) => TICKET_ST[String(key || '').toLowerCase()] || 'ticket-open';
  /* care-portal LOOP badge (mirrors student #139): the granular label stays; only the COLOUR collapses to a
     binary bucket a parent reads at a glance — ended (green) vs still being handled (amber). Shared tokens
     tkloop-open / tkloop-closed live in pr-design-v2.css (single source, added by #139). */
  /* 降级 reason 码 → 家长看得懂的话。规则:
     ① 明说是【我们这边没读出来】,不是「你没有孩子/没有数据」——这正是本规约要杜绝的伪装;
     ② 给一个动作(刷新/稍后再试),别让家长干瞪眼;
     ③ **未知码也必须显示**。看不懂就静默 = 又一次「失败伪装成空」,而且是我自己犯——所以兜底文案
        是通用降级话术,绝不因为查不到码就当没事发生。码本身从不印给家长(只用来选文案)。 */
  /* degradedReason → 家长看得懂的文案。**键集 == 后端真码集**，由 tests/parent-degraded-crossseam.spec.js
     直接跑后端真码 parseSubjects() 对齐（零手抄 fixture）。今天三个真码全部出自科目解析：
       subjects_parse_failed     subjectsJson 不是合法 JSON
       subjects_not_array        解析出来了但不是数组
       subjects_entries_dropped  数组里有形状不合的条目被后端丢掉 —— **只有这个带 count**
     ⚠️ 前两个【没有 count】（degradedCount 是 undefined）。所以文案里**不许无条件插数字**：写「部分科目」
     而不是「N 个科目」，否则会印出 undefined / 0（Trust-CE 诊断 #247 实测）。
     ⚠️ 已删掉 links_truncated：后端全仓零命中（`git grep -n links_truncated origin/main -- src` → 0 行）。
     它是照着一个**不存在的码**写的死文案，而原来那条「证明横幅能亮」的用例恰恰喂的就是它 ——
     用不存在的码自证，绿了整整一天，而生产里那条真痕迹同时一直被丢掉。 */
  /* 🪦 已退场(2026-11-25 PAR-RPTGATE-VIS-UNWRAP · NO.8309 · 规格 pages#2347):上面整段条文
     **原文一字未改**,但它说明的文案表与两个函数已随 CT-016 v1.5 退场 —— 后端
     `degraded` 三件套永不出现(头注逐字)、`degradedReason` 在家长链路零出线点
     ⇒ 永不可达;恒假的标记会停止被读。降级码哪天重上线,要同波恢复
     这几件与守卫里的码集对账格。 */
  /* 运维判别位:把【枚举短码】原样挂到 data-degraded 属性上,不上屏。
     为什么需要:两个成因不同、但用户下一步动作相同的码(subjects_parse_failed / subjects_not_array)
     刻意合并成同一句话给家长看 —— 那对家长是对的,但排障的人就【分不出这句来自哪个码】。
     所以人话给家长、码给运维,两个受众各拿各需要的。(编排者 2026-07-30 裁 A,与 Enrol-CE 已获批先例同形。)
     划线依据:枚举短码不含内部路径 / 栈 / PII ⇒ 不算「码外泄给用户」;**外泄红线是原始错误对象 / message / 栈**,
     那些永远不进 DOM。

     ⚠️ 这里做的是【形状校验】,不是字符过滤 —— 不匹配就**整条丢弃**退 'unspecified',
     绝不"把非法字符删掉再用"。理由:删字符**只删标点不删字母** —— 一句
     `failed for <某家长姓名>` 洗完会变成 `failedfor<某家长姓名>`,标点没了而姓名一字未少。
     所以对端哪天把人话 message 塞进 degradedReason,这里给出的是 'unspecified' 而不是一串洗过的 PII。
     (⚠️ 本注释随包发到 Pages,所以连举例也不写真人姓名 —— 见 CLAUDE.md 安全节。) */
  /* 🪦 已退场(2026-11-25 PAR-RPTGATE-VIS-UNWRAP · NO.8309):上面整段条文原文
     未改;它说明的 `OPS_CODE_SHAPE` / `opsCode` 随 `degraded` 三件套一同退场。 */

  /* Bridge methods safe to RE-SEND when the host listener may not be wired yet (G1 監聽器竞态). Default rule:
     idempotent READS only. 🔴 2026-10-22(#1650 r1p nit ①)改口径:原文写的是「Never add a write here」,
     而下面 acknowledgeAdviceUpdate 就是一个写方法 ⇒ 旧句已失效,留着会让下一个人照它判死合法成员。
     现行口径 = **唯一例外是经后端幂等审计放行的写方法**(逐名,见下 #1388 Q3 那段),其余写方法一律不许加:
     submitTicket / submitAdviceUpdate 会重复提交,requestAttachmentUploadUrl 签发的是一次性上传凭证。
     🔴 2026-09-29(#1363 P2):`switchChild` 入集 —— 它【不是写】。宿主一手依据:purple-ruler@origin/main
     `src/pages/Parent Dashbaord V2.kqlst.js:118`–`:123` 写明 switchChild / getReportDetail「NO same-named
     webMethod」,由 `makeReadRoutes()` 包一个冻结读(getParentHomeSnapshot)再把 snapshot 属性重发一遍 ⇒
     重发它 = 再读一次、再设一次同一份快照,幂等。收益是真的:首屏竞态里丢掉 switchChild,家长按了切换
     要干等 15 秒兜底才看见「切换失败」。
     🔴 `acknowledgeAdviceUpdate` 入集走的是**另一条路**(#1388 Q3,2026-10-22 落地):它**是写方法**,
     不是读 —— 宿主 `METHODS`(`:136`)里与写方法同列、没有 read-route 包装,家长页宿主也**没有**
     READS/WRITES 两张表,所以 Trust 侧那套「按宿主读表准入」的判据在这里拿不到。它靠的是**后端幂等审计**:
     `purple-ruler#1576` 让「已确认过就不再写库,直接回原值」⇒ 真正的重复调用返回等价,重发不会把确认
     时间覆写成第二次的。该单随**第三十五批**发布并**验证通过**后门控才开(发布台那一行的 id 不写进这里:
     CE 注释整份随产物发出去,内部台账 id 属公开面禁写项 —— 查处见 `tests/arch/bridge-resend-safety.test.js`
     的 `RESEND_SAFE_BY_AUDIT.evidence`,那份在 tests 下、不进产物面)。
     ⇒ 守卫侧它走 `RESEND_SAFE_BY_AUDIT`(带 `evidence` + `expires`、与读路由豁免**零交集**),被归为
     「**写方法 · 按审计放行**」,**不**冒充只读 —— 别把它挪进 `READ_ROUTE_EXEMPT`,那张表的头注逐字
     禁止「后端说它幂等」入表,挪过去会让守卫一边放过一个写方法、一边继续声称按只读判定。
     失效条件:后端那条短路被删或改成每次写库 ⇒ 这个名字当场撤。 */
  const BRIDGE_RESEND = new Set(['switchChild', 'getReportDetail', 'getParentSchedule', 'acknowledgeAdviceUpdate']);
  /* 重发阶梯具名(#1363):守卫⑤ 的「≤5 步有界」原来按名取 `BACKOFF`,在本文件取到的是 M1 loader 的那个
     数组(见 :2273),从来没量到桥层阶梯本身 —— 守卫自己的头注把这个洞记在 Parent-CE 名下。具名后
     `tests/arch/bridge-resend-safety.test.js` 的 parent 行改用这个名字,那条断言才真的落在重发阶梯上。 */
  const BRIDGE_RESEND_MS = [400, 1200, 2500];
  /* 🔴 'closed-no-response' 删除于 PAR-TKT1(2026-08-11):它是 CE 自己编出来的值,后端词表里
     从来没有过 —— CT-005 §3 全表 52 行实测枚举只有 5 种(Open / In Progress / Pending Close /
     Resolved / Complete)。留着它不只是死代码:它让人以为 CE 的桶表已经对过账。
     同族前科见 tests/arch/ticket-statuses.school.txt 头注(把「未解决」显示成「已关闭」= 对用户撒谎)。 */
  const TK_CLOSED = new Set(['resolved', 'complete']);
  const tkClosed = (key) => TK_CLOSED.has(String(key || '').toLowerCase());
  /* 徽章文字。🔴 曾经是 `statusLabel || statusKey || 'Open'` —— 后端给空 status 时它会
     **凭空说这单是 Open**(gate r1 ②)。状态判不出就说判不出:冒充一个已知态,
     家长会据此决定要不要追问,而我们根本不知道。 */
  const tkLabel = (t) => (t && typeof t.statusLabel === 'string' && t.statusLabel.trim())
    ? t.statusLabel.trim() : 'Status unknown';
  /* CT-005(冻结 2026-08-11)的 status 是【后端原文】('In Progress' 这种),而本页三处消费点
     (工单列表 / Overview 快卡 / 需留意行)读的都是 snake_case 的 statusKey。翻译只在边界做一次,
     渲染层一行不改。词表真源 = tests/arch/ticket-statuses.parent.txt(守卫双向对账,别手改)。 */
  /* 🔴 写成【单一字面量对象、键全部带引号】是给守卫抽取用的(tests/arch/ticket-status-domain.parent.test.js),
     不是风格洁癖:改回 if 链或正则,守卫的提取器抓不到 → 它会报红而不是静默失效。 PAR-PROTOKEY 2026-09-08 NO.3580:键来自载荷 ⇒ Object.create(null) 打底,原型键(constructor / __proto__)必须落兜底,不许取到原型上的函数。 */
  const TK_STATUS_KEY = Object.assign(Object.create(null), { 'open': 'open', 'in progress': 'in_progress', 'pending close': 'pending_close', 'resolved': 'resolved', 'complete': 'complete' });
  const tkStatusKey = (s) => TK_STATUS_KEY[String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ')] || '';
  /* epoch ms → 相对时长(CT-005 §二 Q4=选 a:ms 是唯一真理,展示由 CE 相对显示)。
     判不出/未来时间就返回空串:不猜、也不拿 now 顶替(顶替会把陈年老单显示成「今天」)。
     超过 4 周退回绝对日期 —— 「63d ago」对家长没有意义。 */
  /* P5 展示口径(编排者 08-12):后端给长版「Autumn Term 2026」,药丸只要「Autumn term」。
     🔴 **白名单三段精确匹配,不匹配就不显示**(gate r1 ①)。第一版写成 \S+ 收任意学期词 + 未匹配返原值,
     于是 Winter / Michaelmas / 裸「Autumn Term」全被放行上屏。
     为什么这里 fail-closed,而工单 status 那边却是「未知值原样显示」——两者值域性质不同:
       · status 是后端【透传上游词表】,新值随时可能合法出现 ⇒ 静默过滤会让新值集体隐形 ⇒ default-visible;
       · termLabel 是 termLabelForDate() 这个【纯函数算出来的封闭三值枚举】,Winter 在契约上不可能合法存在
         ⇒ 出现即故障 ⇒ 显示它等于把一个坏值当真话讲给家长。封闭枚举遇未知,fail-closed。 */
  const termShort = (s) => { const m = /^(Autumn|Spring|Summer) Term \d{4}$/.exec(s || ''); return m ? `${m[1]} term` : ''; };
  const tkAgo = (ms, now) => {
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '';
    const days = Math.floor((now - ms) / 86400000);
    if (days < 0) return '';
    if (days === 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 28) return `${days}d ago`;
    const d = new Date(ms);
    return `${d.getDate()} ${MON_ABBR[d.getMonth()]} ${d.getFullYear()}`;
  };
  /* CT-005 冻结件 → 本页既有行视图模型。fail-closed 三条(坏输入表 §6):
     ① 不是 { items: [...] } 对象 ⇒ 整键丢弃返回 null ⇒ 渲染走【未交付】空态。
        🔴 冻结件 §一.3:后端读失败时【整个键不下发】,能读但没单时给 items: []。
        所以「键缺失」= 我们没读到,不是「这个家长没有单」—— 两种态的文案必须不同,别混。
     ② 单条无 ticketId ⇒ 丢弃该条(无去重键的行不可寻址,会与本地乐观行显示成两张单);
     ③ status 不在词表 ⇒ statusKey 留空(颜色落中性、不进已关闭桶、不进「需留意」过滤),
        但 statusLabel 恒为【原文】—— 未知状态的真实字样照样上屏,CE 只是不替它作断言。
     childStudentId === '' 是【校级/账户级工单】不是缺数据(§二),必须显示,不许过滤掉。
     ⚠️ 不读 teamReply / completionSummary:§三 终裁选 A,本轮后端【不下发任何回复内容键】。
        渲染层那段回复块保持原样(将来升级 C 时重冻结 CT-005 v2 再接),此处不造一个假来源。 */
  /* CT-006 messages(冻结件 v1/v2/v3;形状真源 = 后端 lib/parentPortal/messagesList.js 逐键构造)。
     与 normalizeTickets 刻意同构:对象形状、逐键 EXCLUSIVE 白名单、【读失败返 null】。
     🔴 返回 null 只代表「读不到」,不代表「没有」——渲染侧必须把这两件事说成两句话。
     🔴 后端不下发 studentId/childName/channel:所以这里没有 childId,也没有 channelLabel。
        旧 CE 里那两条路径是照页面视图编的,本单已删——别照旧样张加回来。
     🔴 statusLabel【原文透传,连前后空白都不 trim】(契约:归一化只发生在 statusKey 那一侧,
        判定闭合、展示开放)。trim 本身就是一次映射,会把上游的脏数据洗得干干净净。 */
  const MSG_ST = new Set(['delivered', 'failed', 'pending']);
  /* 列表信封的 truncated / totalCount —— 原本在 normalizeMessages 与 normalizeTickets 各写一份
     逐字相同的判定(PAR-CONV1 收编)。它不是装饰:两份规则若哪天只改一处,家长在「短信」和「工单」
     两个页签会看到两套截断口径,而没有任何守卫会红。下面两段注释是原处搬来的,一个字未改。 */
  /* truncated 判不出就【当已截断】—— 宁可多提示一句,也不让家长以为看到了全部。 */
  /* totalCount 带出来给消费点用(gate r1 ③:光说「截断了」而不说「几条里的几条」是零口径)。
     非有限数 ⇒ null,渲染侧退化成不带总数的说法,不猜一个数字。 */
  const attachListMeta = (out, raw) => {
    out.truncated = raw.truncated !== false;
    out.totalCount = (typeof raw.totalCount === 'number' && Number.isFinite(raw.totalCount) && raw.totalCount >= 0)
      ? raw.totalCount : null;
    return out;
  };
  function normalizeMessages(raw, now) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Array.isArray(raw.items)) return null;
    const out = [];
    for (const m of raw.items) {
      if (!m || typeof m !== 'object') continue;
      /* messageId 只收非空字符串,缺失/畸形一律丢弃(后端同判据:它是 CE 的列表键,
         寻址不了的行会渲染成家长永远对不上账的重复项)。 */
      const id = typeof m.messageId === 'string' ? m.messageId.trim() : '';
      if (!id) continue;
      /* 🔴 严格字面,【不】trim/toLowerCase(r1 ②)。后端已把它归一到闭合值域,到 CE 还畸形
         说明中间那一跳坏了 —— 归一化在这里不是「宽容」,是替上游遮丑:' DELIVERED ' 洗成绿色
         之后没人会知道那条链路出过问题。同一判据我在 statusLabel 上写了,却没用在这里。 */
      const key = typeof m.statusKey === 'string' ? m.statusKey : '';
      out.push({
        messageId: id,
        kind: typeof m.kind === 'string' ? m.kind : '',
        title: typeof m.title === 'string' ? m.title.trim() : '',
        body: typeof m.body === 'string' ? m.body.trim() : '',
          statusKey: MSG_ST.has(key) ? key : '',   // 认不出的档不上色但照显:判定 fail-closed,展示 default-visible
        statusLabel: typeof m.statusLabel === 'string' ? m.statusLabel : '',
        ageLabel: tkAgo(m.sentAtMs, now),      // 与工单共用一套时间口径;判不出 ⇒ '' ⇒ 不显示时间
      });
    }
    /* 🔴 真空只认【原始 items 本来就是空】(r1 ③)。丢弃坏行之后为空是另一回事:
       后端给了行、我一条都用不了 —— 那不是「你没收到过短信」,是「我没能显示」。 */
    out.sourceEmpty = raw.items.length === 0;
    return attachListMeta(out, raw);
  }
  function normalizeTickets(raw, children, now) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return null;
    const nameOf = new Map((Array.isArray(children) ? children : [])
      .filter((k) => k && k.childId).map((k) => [k.childId, k.firstName || k.displayName || '']));
    const out = [];
    for (const t of raw.items) {
      if (!t || typeof t !== 'object') continue;
      const id = typeof t.ticketId === 'string' ? t.ticketId.trim() : '';
      if (!id) continue;
      const cid = typeof t.childStudentId === 'string' ? t.childStudentId.trim() : '';
      const nm = cid ? (nameOf.get(cid) || '') : '';
      out.push({
        ticketId: id, ref: id,
        subject: typeof t.title === 'string' ? t.title : '',
        categoryLabel: typeof t.category === 'string' ? t.category : '',
        aboutLabel: cid ? (nm ? `about ${nm}` : 'about your child') : 'General',
        statusKey: tkStatusKey(t.status),
        statusLabel: typeof t.status === 'string' ? t.status.trim() : '',
        ageLabel: tkAgo(t.submittedAtMs, now),
      });
    }
    return attachListMeta(out, raw);
  }
  /* 本地乐观行 ⊕ 后端行:同一 ticketId 以【后端】为真源,丢掉本地那条。
     不去重的话,家长这一会话提的单在下一次 snapshot 到达后会显示成两行(#PAR-TKT1 §2.3)。 */
  const tkMerge = (local, base) => {
    const seen = new Set((base || []).map((t) => t && t.ticketId).filter(Boolean));
    return [...(local || []).filter((t) => !(t && seen.has(t.ticketId))), ...(base || [])];
  };
  /* "What's it about?" topic dropdown (replaces the free-text subject, MJ 2026-07-24); the selected value
     rides submitTicket.category (TKT-A01).
     ⚠️ SINGLE SOURCE for dropdown AND ticket row: [label, hint?] → dropdown shows "label — hint", the row
     shows label alone; declaration order = display order, adding a topic = one line here and nothing else.
     (Until 2026-08-09 the <option>s were a hand-written second source in MARKUP; 3 rows had already drifted.)
     PAR-ADDSUBJ (2026-08-06): 'add-subject' MUST stay byte-identical to the Student portal's option (student-care.js /
     student-dashboard.js) — stored raw in the row's `category` (parentSubmissions.web.js); a divergence splits one
     request type into two values nothing groups back. Labels deliberately differ: a parent asking for their child, not a pupil for itself.
     ⚠️ Cross-repo — verify THERE, never copy their values here, not even as an example: the note this replaced
     did that and was stale within two days, citing the wrong file. Carry only WHERE to look — in the backend
     repo, parentPortal/parentTicketTopic.js → studentPortal/ticketLarkPush.js is what decides what Lark shows. */
  const ARE_ST = ['available', 'not_yet_tested', 'unavailable'];   // CT-016 v1.2.1 三态白名单
  const ARE_RSN = ['read-failed', 'identity-unresolved'];          // 同件 §5:只此两枚
  const TK_TOPIC = Object.assign(Object.create(null), {
    timetable: ['Timetable & lessons'],
    'add-subject': ['Add a subject', 'ask about another subject'],
    reports: ['Reports & progress'],
    'lesson-access': ['Joining a lesson', 'links & access'],
    attendance: ['Attendance & absence'],
    account: ['Account & login'],
    Leave: ['Request leave', 'time off'],   // exact Title-Case routes leave handling server-side (MSG-0082)
    other: ['Something else'],
  });
  /* Fills #tkCat from TK_TOPIC. textContent (not innerHTML) ⇒ "&" and the em dash need no escaping, and
     esc() is defined further down than MARKUP anyway. Placeholder <option> stays put. */
  const fillTopics = (sel) => {
    if (!sel || sel.dataset.filled) return;          // idempotent: re-render must not stack options
    for (const [value, [label, hint]] of Object.entries(TK_TOPIC)) {
      const o = document.createElement('option');
      o.value = value; o.textContent = hint ? `${label} — ${hint}` : label; sel.appendChild(o);
    }
    sel.dataset.filled = '1';
  };
  /* 🔴 PAR-REPORT-BODY-SINGLE · CE 二道门的名单(CT-016 v1.5,cma \`41be6ca2\`)。
     本表与学校端 \`src/school-home/lib/misc.js\` 的同名三张表**逐条相同**：
     家长与学校看的是同一篇正文,放行面就不该有两个口径。
     ⚙️ 为什么是「内联一份」而不是 \`import\`：家长页还没接进
        \`scripts/ce-build-manifest.json\`(本文件是手写单文件 CE、不经 esbuild),
        物理上 import 不到 \`src/\` 下的任何模块(编排者 2026-11-24 12:41Z 裁 ①：
        内联同款 + 守卫钉两份逐字一致)。
     🔴 两份名单由 \`tests/arch/report-gate-parity.test.js\` 钉住：**改一处另一处红**。
     🔴 这里【只许缩不许扩】：后端 \`halfTermReport.js:155\` 的 ALLOWED_TAGS 是 41 个,
        本表 38 个 = 它的严格子集(另去掉 div / span / img 三个标签与 style 属性：
        img = 外链加载面 + onerror 面,正文不需要图;div/span = 纯容器,排版用不到
        却最常被拿来当注入宿主;style = 后端要用 DANGEROUS_STYLE 正则判它,
        CE 不重复实现第二套判据,直接不放行)。 */
  const RPT_TAGS = new Set([
    'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'small', 'sub', 'sup',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'dl', 'dt', 'dd',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption',
    'blockquote', 'pre', 'code', 'a', 'figure', 'figcaption',
  ]);
  const RPT_ATTRS = {
    '*': new Set(['title']),
    a: new Set(['href']),
    td: new Set(['colspan', 'rowspan']),
    th: new Set(['colspan', 'rowspan', 'scope']),
  };
  const RPT_URL_ATTRS = new Set(['href']);   // img 不放行 ⇒ src 进不来
  /* 🔴 2026-11-25 PAR-RPTGATE-VIS-UNWRAP(NO.8309):`div` 该去壳还是该变 `p`,按它
     里面有没有块级子元素分 —— 有 ⇒ 去壳(否则 `p` 套 `p`);没有 ⇒ 整个变 `p`
     (保住分段:后端用 `div` 分段,纯去壳会把两段连成一行)。
     集合取自白名单里的块级那部分,不自立新词。 */
  const BLOCK_TAGS = new Set([
    'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'dl', 'dt', 'dd',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption',
    'blockquote', 'pre', 'figure', 'figcaption', 'hr',
  ]);
  /* 递归深度硬上限(本单自定,规格 pages#2347 §四):正常报告不会嵌到这么深,而构造深嵌套是已知的耗栈手法 ⇒ 超限抛,由外层 catch 整条丢弃走空态。 */
  const RPT_MAX_DEPTH = 64;

  const MSG_ICON = Object.assign(Object.create(null), { recap: 'i-msg', credentials: 'i-lock', guide: 'i-file', attendance: 'i-info', other: 'i-msg' });   /* PAR-PROTOKEY 2026-09-08 NO.3580:键来自载荷 ⇒ Object.create(null) 打底,原型键(constructor / __proto__)必须落兜底,不许取到原型上的函数。*/

  /* MJ 2026-08-07: the lesson-report modal footer used to read "Written automatically from every lesson",
     which made a TUTOR'S write-up look machine-generated. The lesson report's content (what happened in the
     lesson, the tutor's note) is written by the teacher who taught it, so say that. "reviewed by the Purple
     Ruler team" is kept — that half is a real step, not decoration.
     ⚠️ Scope note: this string is ONLY for the per-lesson report. The half-term report shares the same
     dialog shell but is a genuine aggregate (no author field on it), so its footer keeps the old wording —
     fixing one inaccuracy must not introduce another. See #repDlgFoot in the template. */
  const FOOT_LESSON = 'Written by your child’s tutor after every lesson · reviewed by the Purple Ruler team';
  const FOOT_HALFTERM = 'Written automatically from every lesson · checked by the Purple Ruler team';

  /* error CODE → calm user copy (v1.2 full set; no PII, no jargon) PAR-PROTOKEY 2026-09-08 NO.3580:键来自载荷 ⇒ Object.create(null) 打底,原型键(constructor / __proto__)必须落兜底,不许取到原型上的函数。 */
  const ERR_COPY = Object.assign(Object.create(null), {
    NOT_LOGGED_IN: 'Your session has ended — please sign in again.',
    VALIDATION_FAILED: 'Something doesn’t look right — please check the form and try again.',
    NOT_BOUND: 'Your account isn’t linked to a child record yet — please contact support.',
    CHILD_NOT_LINKED: 'We couldn’t match this to your child’s record — please contact support.',
    WRITE_FAILED: 'We couldn’t save this just now. Everything you wrote is still here — please try again.',
    ATTACHMENT_REJECTED: 'We couldn’t attach that file — we weren’t able to verify the upload. Please try attaching it again. If it keeps happening, contact support and we’ll sort it out.',   /* PAR-13 08-13:十档拒因只有 no-root 算「服务没配好」,旧文案对另九档是假话。理由与三端锁见 parent-attach-copy-viewports.spec.js(行数棘轮零余量 ⇒ 疤只能挂行尾) */
    FEATURE_DISABLED: 'Online change isn’t available just yet — please contact support and we’ll update it for you.',
    OTP_INVALID: 'That code doesn’t match — please check the text and try again.',
    OTP_EXPIRED: 'That code has expired — send a new one and try again.',
    INTERNAL: 'Something went wrong our side. Please try again in a moment.',
    /* ARCH-001 · the two admin-identity codes from parentSubmissions' maintenance gate (adminGateErrEnv).
       ⚠️ UNREACHABLE BY DESIGN on this page — they guard setupParentCollections / backfillAttachmentProvenance,
       neither of which is in the parent bridge route set (tests/arch/bridge-routes.parent.txt, 10 routes), so no
       parent action can produce them. Wired defensively so that IF the route set ever widens, the code lands on
       real copy instead of collapsing into the INTERNAL wall. The human who actually meets these is a school
       admin — the user-facing half of that belongs to the School surface, not here.
       ⚠️ 不许共桶 (contract, decision-desk NO.897): CONFLICT = we have PROVED the identity conflicts;
       SATURATED = we could NOT prove it doesn't. Different truths ⇒ different copy, different next step.
       Neither line asserts what happened to the data — per the DUP-1 lesson, we must not claim "nothing was
       changed" when we don't know that. */
    ADMIN_ROW_CONFLICT: 'We can’t confirm your account details just now, so we’ve stopped rather than risk getting it wrong. Please contact support and we’ll sort it out.',
    ADMIN_ROW_PROBE_SATURATED: 'We couldn’t finish checking your account just now, so we’ve stopped rather than risk getting it wrong. Please try again in a moment, or contact support if it keeps happening.',
  });
  const errCopy = (e) => ERR_COPY[String(e && e.message || e || '').trim()] || ERR_COPY.INTERNAL;

  /* The ONE place the support address is spelled out. Two gate branches need it (PAR-DH1 deactivated /
     generic unbound); before this it was written twice, which is both a copy-drift risk and — because this
     file ships to Pages verbatim — two hits in the published-surface scan instead of one. Adding a second
     literal would have pushed tests/arch/pages-public-ids.baseline.txt the WRONG way (that ratchet only
     ever decreases), so the ratchet-friendly shape and the DRY shape happen to be the same shape here. */
  const SUPPORT_EMAIL = 'support@purpleruler.com';
  const supportMailto = (subject) => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;

  /* ── 空态 / 错态卡骨架收编(PAR-CONV1,周审 Z2 抬线疲劳单 · 编排者 2026-08-23 裁「A 档」)。
     收编前:8 处 `pr2-empty` + 4 处 `sc-err` 各自手写同一段骨架,骨架与文案缠在一起。
     🔴 只收【骨架】,家长可见文案一个字未改 —— 「取不到」不许说成「你没有」是 CT-005/CT-006
        gate r1 各判死过一次的东西(tickets 曾把读失败渲染成 "No tickets yet",messages 曾把
        读失败渲染成 "No texts to show yet")。三态必须是三句不同的话,收编不许把它们并成一句。
     🔴 参数按【已建好的 HTML 串】收,helper 内不做转义 —— 转义留在调用点(有的要 esc(),有的
        是刻意写死的实体如 &rsquo;)。在这里加一道 esc 会把既有实体二次转义,屏幕上冒出 &amp;rsquo;。 */
  const emptyCard = (icon, title, body, opts) => {
    const o = opts || {};
    return `<div class="pr2-empty"${o.pad ? ` style="padding:${o.pad}"` : ''}>`
      + `<div class="disc"><svg class="pr2-icon"><use href="#i-${icon}"/></svg></div>`
      + `<h3>${title}</h3><p>${body}</p>${o.cta || ''}</div>`;
  };
  /* gate 的五张卡多一层 `pr2-card` 外壳(它们占整屏,不是卡内的空区块)。 */
  const gateCard = (icon, title, body, cta) => `<div class="pr2-card">${emptyCard(icon, title, body, { cta })}</div>`;
  /* 错态卡:图标锁死 i-info,按钮文案锁死 Try again —— 四处原本就逐字相同。btnId 必须各自不同
     (msgReload / tkReload 各有自己的 _wire 绑定),所以它是参数而不是常量。 */
  const errCard = (strong, body, btnId) =>
    `<div class="sc-err" style="margin:16px 0"><svg class="pr2-icon"><use href="#i-info"/></svg>`
    + `<div class="msg"><b>${strong}</b><br>${body}</div>`
    + `<button type="button" class="pr2-btn quiet" id="${btnId}">Try again</button></div>`;

  /* CT-016 v1.3 读失败位(冻结件 cma `docs/rules/contracts/CT-016v1.3-read-failure-signal-frozen.md`)。
     顶层 `readFailures: string[]` 是家长快照里【唯一】能把「这一格真的是空的」和「这一格没读到」
     分开的位。在它之前,六格的读失败与真空态在家长眼前逐字相同。
     🔴 §三冻结条款:每一区【先判码、再判空态 / 再判 bad】,顺序不许调换 —— 调换后读失败会被渲染成
        「还没有报告」/「出勤 —」,那是拿一个正常业务态伪装故障,与本件要修的病同罪。
     🔴 值域开放:未知码必须【可见】(CANON 默认可见胜过静默),且码本身上屏供运维照码查腿。
     🔴 `Object.create(null)` 起底 —— 键直接来自后端,裸对象字面量会让 `RF_NOTE['constructor']`
        命中 Object.prototype 上的构造函数并为真值 ⇒ 未知码被当成已知码、通用条不出 = 静默。
        同族判例:本文件 EXT_MIME、trust-dashboard 的 CAL_NOTE(那边 gate r1 ③ 实测过这个坑)。 */
  const RF_NOTE = Object.assign(Object.create(null), {
    REPORTS_READ_FAILED: 'the half-termly reports',
    ATTENDANCE_READ_FAILED: 'the attendance figure',
    LESSON_REPORTS_READ_FAILED: 'the lesson reports',
    ADVICE_READ_FAILED: 'the updates you have shared',
    CHILD_FEEDBACK_READ_FAILED: 'how your child felt about the lesson',
    CONTACT_CHANGE_READ_FAILED: 'your contact-detail requests',
  });
  /* 有【自己的渲染区】的码。🔴 `CONTACT_CHANGE_READ_FAILED` 不在名单里:契约 §2.3 把它落在
     「改号待处理提示条」,而 CE 上那一区【不存在】—— `pendingContactChanges` 全文只在 normalize
     出现一次,渲染面零命中(与契约自己踩过的更正 E `latestRating` 同形)。照字面去「补一个区」
     等于拿一个读失败码当理由造新 UI。⇒ 它与未知码同路走通用条(仍然可见),等 OTP 投递接线
     那天再给它区,按契约 §八 #1「分区对不上以 CE 分区为准」办。 */
  const RF_REGION = ['REPORTS_READ_FAILED', 'ATTENDANCE_READ_FAILED', 'LESSON_REPORTS_READ_FAILED',
    'ADVICE_READ_FAILED', 'CHILD_FEEDBACK_READ_FAILED'];
  /* `rf === null` = 缺键 / 非数组 / 含非串(normalize 置的 fail-closed 哨兵)⇒ 每一区都算命中。 */
  const rfHit = (rf, code) => rf === null || rf.indexOf(code) >= 0;
  /* 落不到任何区的码(含未知码)—— 它们没有自己的位置,不上通用条就彻底静默。
     🔴 `rf === null`(缺键/非数组/含非串)时返回【全部无区已知码】,不是空数组。
        返回空 = 那几个码在 fail-closed 这条路上没有任何失败态,而契约 §四说的是「**全部六区**
        走可见失败态」—— 第六区(改号)恰恰只活在这条通用条里,漏了它就只有五区。
        #1227 r1 blocking ② 判死;我原注释写「六区已经全在失败态,再来一遍只是噪音」——
        那句话把「五个有区的」当成了六个。 */
  const RF_NOREGION = Object.keys(RF_NOTE).filter((c) => RF_REGION.indexOf(c) < 0);
  const rfOther = (rf) => (rf === null ? RF_NOREGION : rf.filter((c) => RF_REGION.indexOf(c) < 0));
  /* 区级失败卡。刻意复用 `.sc-err` 皮(与 tickets / texts 两处已修好的读失败态同形),但【不带
     Try again 按钮】—— 快照是宿主 Velo 一次性喂进来的,CE 这层没有重取单区的腿,给一个什么都
     不做的按钮比不给更糟。刷新整页是家长真能做的动作,所以文案说的是 refresh。
     🔴 未登记码【不进句子,进 Ref 行】(DS-FEEDBACK-B 规范 R4 · 守卫 GC1 `tests/ds-feedback-guard.spec.js`;
        DS-CLARITY-R2 A 清的就是基线里 parent 那一条)。原文案把码塞在句中括号里,家长读到的是一串
        SOME_UNKNOWN_CODE —— 对他毫无意义,还把「这是我们的问题」那句话冲淡了。
        🔴 但【不能改成不上屏】:CT-016 v1.3 冻结件 §三 要的是「未知码必须可见,且码本身上屏供运维
           照码查腿」。`.pr2-ref` 是看得见的一行(v2:block / 11px / mono / ink-400),所以「挪进 Ref 行」
           两头都满足;探针跳过 `.pr2-ref` 是因为那里的码是【给支持看的】,不是说给家长听的。
        已登记码不出 Ref 行 —— 它有人话,运维照人话就能定位,多一行码只是噪音。 */
  const rfRef = (code) => {
    const c = String(code == null ? '' : code).trim();
    return c ? `<span class="pr2-ref">Ref: ${esc(c)}</span>` : '';   // 空/非串 ⇒ 不出一个空的「Ref:」
  };
  const rfCard = (code, style) =>
    `<div class="sc-err"${style ? ` style="${style}"` : ''}><svg class="pr2-icon"><use href="#i-info"/></svg>`
    + `<div class="msg"><b>We couldn&rsquo;t load this just now</b><br>We couldn&rsquo;t read `
    + (RF_NOTE[code] || 'this section')
    + ` &mdash; this is a problem on our side, not a sign that there is nothing here.`
    + ` Please refresh in a moment.`
    + (RF_NOTE[code] ? '' : rfRef(code))
    + `</div></div>`;
  /* C3 `ackBody` 与 C4 `advNext` 同屏讲同一件事 ⇒ 逐字同句由【同一个常量】保证,不靠两处手抄对齐。 */
  const ADV_FAIL_MSG = '<b>We couldn&rsquo;t load the updates you&rsquo;ve shared just now</b><br>This is a problem on our side, not a sign you haven&rsquo;t shared any.';

  const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  const ATT_MAX = 10 * 1048576;
  const ATT_TYPES = ['application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/jpeg', 'image/png'];
  const ATT_EXT = /\.(pdf|docx?|jpe?g|png)$/i;
  /* PAR-13 core: browsers report a legit pdf/docx/jpg/png with an EMPTY or GENERIC
     ('application/octet-stream') MIME far too often (Office files especially). Sending that
     generic MIME to the backend's type check → VALIDATION_FAILED → the file is rejected even
     though it's allowed. Fix: when the browser MIME is missing/generic, derive the TRUE MIME
     from the file extension so allowed types pass. Only the MJ-approved set (PDF / Word / image). */
  const EXT_MIME = Object.assign(Object.create(null), {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    jpg: 'image/jpeg', jpeg: 'image/jpeg',
    png: 'image/png',
  });
  const GENERIC_MIME = new Set(['', 'application/octet-stream', 'binary/octet-stream', 'application/download']);
  const mimeFor = (name, browserType) => {
    const t = String(browserType || '').trim().toLowerCase();
    if (t && !GENERIC_MIME.has(t)) return browserType;       // browser gave a real type → trust it
    const m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
    const ext = m ? m[1].toLowerCase() : '';
    return EXT_MIME[ext] || (browserType || 'application/octet-stream');
  };

  /* PAR-13 新腿(CT-PAR13 冻结件 **v1.1**,2026-08-18 · 主仓 `origin/main` commit `ec405d69`):
     上传回执解析层【已整层删除】。
     文件身份的真源搬回我方 —— 后端在签发 uploadUrl 的同一刻签发 `uploadHandle`,CE 提交只回句柄,
     回执**只用来判断传成功了没有**。🔴 不要再从回执里取 `file_url` / `fileId` / `file.id` 任何字段
     (契约 §2 红线;07-24 与 08-12 两次事故的入口正是那里)。这里原本住着 `#742` 的
     `pickUploadRef` / `readCapped` / `shapeOf` —— 它们防的那道缝已经不存在了,不是被简化掉的。
     删除经编排者 2026-08-18 明批(Q3),不是「顺手清理」。 */
  /* 句柄字面形状,与后端 `uploadHandle.js:20` 【逐字同严】:32 位小写 hex。
     🔴 大写一律判畸形 —— 安全判定必须比展示判定收得紧,CE 侧放宽等于把后端的严判架空。 */
  const HANDLE_RE = /^ph_[0-9a-f]{32}$/;

  /* ─── JOIN-SERVER-CLOCK 家长半场(契约 CT-JOIN-SERVER-CLOCK v1.0 §三 C1–C6 · §四 U1–U5;
     规格 docs/SPEC-JOIN-SERVER-CLOCK-PC-r0.md,r0 = pages#1923 合 0236455a)───
     🔴 取样与校正**只住这一处**:契约 §一 写死「唯一生成点在后端 H1」,CE 侧对称地只留一个取样函数、
        一个校正函数。多一处就多一个会自己漂的下限 / 阈值(契约 C6 点名的正是这个代价)。
     🔴 **刻意不重判下限**:值域(≥ 2026-01-01)只在后端判一次。这里的 `Number.isSafeInteger` 是**算术
        需要的类型安全**(要拿它做减法),不是第二道值域闸 —— 写成带下限的判断,就是三处下限各自漂。
     🔴 **严格大于才换**(`<=` 不换):契约 C3「相等时保留先到的那份」。写成 `<` 会让两份相等的样本
        按后到那份重算偏差 —— 两次算出来差几毫秒,屏上看不出来,而「取最大」这条规则就此没有判据。
     🔴 **已有样本后收到坏的 / 不带键的,偏差不变**(契约 C4):早退在取样函数里,不在调用点。调用点
        少一个判断,将来加第三个取样口时不会漏。
     🔴 `clockHintOn` 里**刻意不写** `clockSample !== null &&`(r0 gate r1 blocking-1 判死的就是它):
        无样本时 `clockOffsetMs()` 本来就回 0、`0 > 120000` 恒假,那个前件**改不动任何一次结果** ——
        它是等价分支,于是「无样本不出提示」(契约 C5 第二句)那一格拿不到任何一把会变行为的刀,
        阴格恒绿。加了也不会红的判断等于没有牙。C5 第二句现在由下面那个 `0` 独自承担。
     🔴 校正函数叫 `correctedNow()` **不叫 `nowD`**(r0 gate r1 blocking-2 次要):`mockParentSchedule`
        月范围那一段已经有一个同名的局部变量(它自己取的设备时刻),同名模块级函数会被它遮蔽 ——
        遮蔽不报错,只是那一段悄悄回到设备钟,而「遮蔽了」与「本来就该用设备钟」在屏上同形。 */
  const CLOCK_HINT_MS = 120000;
  const CLOCK_HINT_COPY = 'Your device clock looks wrong, so lesson times here may not match. Please check your device time.';
  let clockSample = null;
  function takeClockSample(payload, deviceNowMs) {
    const v = (payload !== null && typeof payload === 'object') ? payload.serverNowMs : undefined;
    if (!Number.isSafeInteger(v)) return;
    if (clockSample !== null && v <= clockSample.serverNowMs) return;
    clockSample = { serverNowMs: v, offsetMs: v - deviceNowMs };
  }
  function clockOffsetMs() { return clockSample === null ? 0 : clockSample.offsetMs; }
  function correctedNow() { return new Date(Date.now() + clockOffsetMs()); }
  function clockHintOn() { return Math.abs(clockOffsetMs()) > CLOCK_HINT_MS; }



  /* live = backend says so, else the TRUE-INSTANT window start → end. Instant source (方案② ms-first,
     mirrors student #109): lesson.startMs/endMs = epoch (viewer-timezone-independent) when present, else
     school-local wall-clock via parseLocal (correct only when the viewer sits in the school's timezone —
     never startUtc, the backend hardcodes Europe/London). Wall text (dateStr/startTimeStr) stays the
     DISPLAY truth; only the live-window comparison switches to the true instant. */
  function isLive(lesson, dateStr, now) {
    if (String(lesson.status || '') === 'live') return true;
    let s;
    if (Number.isFinite(lesson.startMs)) s = lesson.startMs;
    else { const d = lesson.startTimeStr ? parseLocal(dateStr, lesson.startTimeStr) : null; s = (d && !isNaN(d)) ? d.getTime() : NaN; }
    if (!Number.isFinite(s)) return false;
    let e;
    if (Number.isFinite(lesson.endMs)) e = lesson.endMs;
    else { const d = lesson.endTimeStr ? parseLocal(dateStr, lesson.endTimeStr) : null; e = (d && !isNaN(d)) ? d.getTime() : s + 45 * 60000; }
    const t = now.getTime();
    return t >= s && t <= e;
  }

  /* normalize a raw snapshot into safe v1.2 shapes (missing keys → empty states) */
  /* ─── LS-RECORDING-CATCHUP 单 PC:家长端 Catch-up 录像(契约 §4.3.1 / §4.3.3;r0 = pages#1902 合 e6c6dec5)───
     🔴 归一是【逐键白名单】:`child` 那层不显式取这个键,它就被吃成「旧后端」,而那与「读失败」在屏上
        同形、在数据层却必须可分(契约 §4.3.3 第 5 行有意为之)。
     🔴 每条判断各占一行、不用短路运算符:变异矩阵的刀按逐字字面打,一行塞多条就没法单独打其中一条。
     🔴 这里【刻意不写】`if (Array.isArray(b)) return null;` —— pages#1902 gate r1 ① 判它是等价变异:
        经页桥来的块是 JSON.parse 的产物,数组身上不可能挂 items / truncated,数组块在 `b.items`
        那一条上必然回判不出,行为逐字相同;「加了也不会红」的判断等于没有牙。 */
  const REC_KEYS = ['classId', 'subject', 'lessonDateStr', 'timeStr', 'sessionUuid', 'group'];
  const recRow = (r) => {
    if (!r) return null;
    if (typeof r !== 'object') return null;
    if (Array.isArray(r)) return null;
    if (Object.keys(r).length !== REC_KEYS.length) return null;
    for (const k of REC_KEYS) { if (typeof r[k] !== 'string') return null; if (r[k] === '') return null; }
    if (r.group !== 'catchup') return null;
    return { classId: r.classId, subject: r.subject, lessonDateStr: r.lessonDateStr, timeStr: r.timeStr, sessionUuid: r.sessionUuid, group: 'catchup' };
  };
  const recBlock = (c) => {
    const b = c.recordings;
    if (b === undefined) return undefined;
    if (!b) return null;
    if (typeof b !== 'object') return null;
    if (!Array.isArray(b.items)) return null;
    if (typeof b.truncated !== 'boolean') return null;
    const kept = b.items.map(recRow).filter((x) => x !== null);
    if (b.items.length > 0 && kept.length === 0) return null;
    const partial = kept.length !== b.items.length;
    return { items: kept, truncated: b.truncated === true ? true : partial };
  };
  /* 渲染态:失败态【先于】空态判(CT-016 v1.3 §三)。rf 为 null = 顶层判不出 ⇒ rfHit 回真 ⇒ 整区失败态。 */
  const recFail = (rf) => rfHit(rf, 'RECORDINGS_READ_FAILED');
  const recView = (rec, rf) => {
    if (recFail(rf)) return 'fail';
    if (rec === null) return 'fail';
    if (rec === undefined) return 'none';
    if (rec.items.length > 0) return 'rows';
    return 'none';
  };
  /* 播放门。⚠️ **与 r0 §4.1 的差异,实施轮按真码落(行为一字不变,已在 PR 正文申报)**:r0 那版写的是
     `res.ok !== true`,假设 CE 看得到回包信封;真码里 `pr-result` 那一层已经把信封拆了(本文件
     `r.ok ? slot.resolve(r.data) : slot.reject(new Error(code))`)⇒ CE 手上成功时是 `data`、失败时是
     一条 message 为码的 reject。所以码从 `catch` 取,这里只判 data 形状。
     🔴 调用方必须用 `=== null` 判而不是 `!url` —— 写 `!url` 时「回 undefined」与「回 null」同形,
        删掉 typeof 那条的刀就杀不动,封顶断言成了打不响的死断言(本 lane 上一单付过同形代价)。 */
  const recPlayUrl = (data) => {
    if (!data) return null;
    if (typeof data.url !== 'string') return null;
    if (data.url === '') return null;
    return data.url;
  };
  const REC_COPY = {
    title: 'Catch-up lesson recordings',
    /* 🔴 这两段拼起来逐字 = r0 §4.1 冻结的 REC_COPY.fail(errCard 的既有两段结构:标题 + 正文);
       gate r1 nit(copy-drift)点名要对齐,语义不变:说的是「取不到」,不是「你没有录像」。 */
    failTitle: 'We couldn&rsquo;t load catch-up recordings just now',
    failBody: 'This is a loading problem, not an empty list.',
    partial: 'This list may be incomplete.',
    play: {
      NOT_LOGGED_IN: 'Please sign in again to watch this recording.',
      VALIDATION_FAILED: 'We couldn&rsquo;t open this recording &mdash; the link looks wrong.',
      FORBIDDEN: 'This recording isn&rsquo;t available to your account.',
      EXPIRED: 'This recording is no longer available (recordings are kept for 90 days).',
      INTERNAL: 'Something went wrong on our side. Please try again shortly.',
    },
  };
  /* 五码闭集外一律按 INTERNAL 那句 —— 技术码不上屏(契约 §4.3.2 末行)。 */
  const recPlayCopy = (code) => (Object.prototype.hasOwnProperty.call(REC_COPY.play, code) ? REC_COPY.play[code] : REC_COPY.play.INTERNAL);

  function normalize(raw) {
    const d = (raw && typeof raw === 'object') ? raw : {};
    const p = (d.parent && typeof d.parent === 'object') ? d.parent : {};
    const c = (d.child && typeof d.child === 'object') ? d.child : {};
    const ov = (c.overview && typeof c.overview === 'object') ? c.overview : {};
    const tt = (c.timetable && typeof c.timetable === 'object') ? c.timetable : {};
    const are = (c.are && typeof c.are === 'object') ? c.are : {};
    const rep = (c.reports && typeof c.reports === 'object' && !Array.isArray(c.reports)) ? c.reports
      : { items: Array.isArray(c.reports) ? c.reports : [] };
    const prog = (ov.programme && typeof ov.programme === 'object') ? ov.programme
      : { label: typeof ov.programme === 'string' ? ov.programme : '' };
    return {
      bound: d.bound !== false,
      // PAR-DH1 discriminator on a bound:false response (defensive read; DATA-VERIFIED baseline: the
      // backend does NOT ship this yet → jayde/mitchell see the generic unbound gate). Once Velo ships
      // reason='ALL_CHILDREN_DEACTIVATED' (or the confirmed synonym), the deactivated gate lights up. Absent → null.
      reason: (typeof d.reason === 'string' && d.reason) ? d.reason : null,
      // P5(#735):顶层键;后端解析不出时给 null。缺键/null/空串一律当「没有」,不猜学期。
      termLabel: (typeof d.termLabel === 'string' && d.termLabel.trim()) ? d.termLabel.trim() : null,
      parent: {
        parentId: p.parentId || '', displayName: p.displayName || '',
        email: p.email || null, phoneMasked: p.phoneMasked || '',
        /* 🔴 这两个键【后端真的在发】(buildParentBlock,与已上屏的 phoneMasked 相邻),CE 收下但全页零消费点。
           别照 attendanceTargetPct 的先例删 —— 那个是【相反形状】(CE 渲染了后端零命中的数据 = 死分支),
           这两个是后端真发、CE 未消费;删了将来接线的人会以为后端没发。判据自己跑:后端仓
           `git grep -c preferredLanguage origin/main -- 'src/**'` ≥1 就别删。preferredLanguage 等多语言;
           pendingContactChanges 与「在线改号」同生死:OTP 投递关着 ⇒【当前恒空】。2026-08-12 已裁定留着。 */
        preferredLanguage: p.preferredLanguage || 'en',
        pendingContactChanges: Array.isArray(p.pendingContactChanges) ? p.pendingContactChanges : [],
      },
      children: Array.isArray(d.children) ? d.children.filter((k) => k && k.childId) : [],
      activeChildId: d.activeChildId || null,
      /* CT-016 v1.3 顶层读失败位。🔴 这个 normalize 是【顶层白名单逐键构造】(不是 `{...d}` 展开)
         ⇒ 不在这里显式取,这个键就会被吃掉,而吃掉后长得和「后端根本没发」一模一样。
         🔴 fail-closed(契约 §四):缺键 / 非数组 / 含非串 ⇒ 置 `null` = 全区可见失败态。不做兼容
            转换(不 `[v]`、不 `JSON.parse`),也【不只过滤坏元素】—— 那会让「一半码丢了」静默通过。
            `[]` 是坏输入表里唯一的正常出口。
         ⚠️ 这条 fail-closed 有硬前提:Velo 必须先上线、CE 后合(契约 §五 When),否则错波窗口里
            全体家长会在完全健康的数据上看到满屏假故障。前提不靠意愿,靠 crossseam 那格跨仓断言。 */
      readFailures: (Array.isArray(d.readFailures) && d.readFailures.every((c) => typeof c === 'string'))
        ? d.readFailures : null,
      /* 契约 §四 `timetableTodos`:🔴 条件展开、不取值加默认(「键不在」与「空名单」是相反行为)。
         为什么见 assets/pr-family-timetable.v1.js 头注「缺键 ≠ 空名单」。 */
      ...(Object.prototype.hasOwnProperty.call(d, 'timetableTodos') ? { timetableTodos: d.timetableTodos } : {}),
      child: {
        overview: {
          // PAR-B3: derive the cat letter ONLY from a non-empty label. catOf() ends in `return 'c'` (Compass is its
          // default tint), so an empty label used to come back as 'c' → the KPI painted a confident "C" badge next to
          // a "—" value, i.e. no-data disguised as a real programme (violates default-visible-over-silent: unknown
          // must read as unknown). Non-empty labels are untouched. NOTE: the wider fix (catOf returning '' for labels
          // it doesn't recognise) needs an explicit `compass` branch added first — catOf has none today, so widening
          // it here would strip the badge off genuine "Compass 1:1". That is a separate ticket, not this bug fix.
          // PAR-PROG: `items` is the real answer and label/cat above are now the backend's compatibility
          // channel — kept because a snapshot from the pre-PAR-PROG backend still arrives with only those.
          programme: { label: prog.label || '', subjectsLabel: prog.subjectsLabel || '', cat: prog.cat || '', items: progItems(prog), fp: typeof prog.catalogFingerprint === 'string' ? prog.catalogFingerprint : '' },
          startDateStr: ov.startDateStr || '', endDateStr: ov.endDateStr || null,
          attendancePct: typeof ov.attendancePct === 'number' ? ov.attendancePct : null,
          // PAR-B2: latestRating deliberately NOT normalised any more — nothing renders it, and keeping a
          // normalised field alive invites the next person to "just add the cell back" against the dead source.
          nextLesson: (ov.nextLesson && typeof ov.nextLesson === 'object') ? ov.nextLesson : null,
        },
        timetable: {
          weekStartDateStr: tt.weekStartDateStr || null,
          days: Array.isArray(tt.days) ? tt.days.map((day) => ({
            dateStr: day.dateStr || '', dayName: day.dayName || dayShort(day.dateStr),
            lessons: Array.isArray(day.lessons) ? day.lessons : [],
          })) : [],
        },
        /* CT-016 v1.2.1 三态(冻结件 cma#64 `docs/rules/contracts/CT-016v1.2.1-are-third-state-erratum.md`
           + 主仓 `lib/parentPortal/parentSnapshot.js`,两处均逐字核过)。原来是二值白名单 ——
           读失败 / 判不出 / 键畸形统统折成 `not_yet_tested`,屏上打出一句**肯定的业务结论**,
           而那段文案原句正是「we never guess」。
           🔴 白名单**外的一切都归 `unavailable`,缺席与 null 也不例外**(#875 gate r1 ②)。
              我第一版给缺席开了「回落 not_yet_tested」的口子,理由写的是「旧后端没这个键」——
              **那个前提是错的**:冻结件 §契约 diff 显示旧契约本来就是
              `status: 'available' | 'not_yet_tested'`,`status` 从来都是**老键**。
              ⇒ 它缺席只可能是读失败/传输损坏,那正是要留痕的一类。
              (与 B9「缺席≠畸形」不矛盾:那里 `lessonReports` 是**新键**,旧 snapshot 真的没有;
               判据是**这个键是不是新键**,不是「缺席一律宽容」。)
           🔴 键名是 `unavailableReason` **不是** `reason`(派单转述写的是后者,照它写会读到 undefined);
              值域只有两枚,认不出就置 null —— 不猜一个码,但**绝不因此放弃 `unavailable`**(冻结件 §5)。 */
        are: {
          status: ARE_ST.indexOf(are.status) >= 0 ? are.status : 'unavailable',
          unavailableReason: ARE_RSN.indexOf(are.unavailableReason) >= 0 ? are.unavailableReason : null,
          subjects: Array.isArray(are.subjects) ? are.subjects : [],
        },
        reports: { items: Array.isArray(rep.items) ? rep.items : [], totalCount: typeof rep.totalCount === 'number' ? rep.totalCount : null },
        /* #102 per-lesson reports。PAR-SILENT B9(2026-08-25):原来【缺席与畸形同返 null】,
           两者都让整张卡无声消失。分家的理由是这两件事在屏幕上该说不同的话:
             · 键**不在场**(旧 snapshot / 回滚)⇒ null ⇒ 隐藏整段。这是对的:旧后端根本没这个键,
               凭空冒一句「取不到」等于报一个不存在的故障。
             · 键**在场但形状坏**(后端发了坏数据)⇒ `bad` ⇒ 卡照常在,里面说「这块取不到」。
               整卡消失时家长无从知道自己少看了一整块。
           🔴 判据用 `=== undefined || === null` 逐个点名,不用 `!c.lessonReports` —— 后者会把
              `false` / `0` / `''` 也算成「缺席」,而那三个都是【键在场且值非法】,正是要留痛的那一类。 */
        lessonReports: (c.lessonReports && Array.isArray(c.lessonReports.items))
          ? { items: c.lessonReports.items, totalCount: typeof c.lessonReports.totalCount === 'number' ? c.lessonReports.totalCount : c.lessonReports.items.length }
          : ((c.lessonReports === undefined || c.lessonReports === null) ? null : { items: [], totalCount: null, bad: true }),
        adviceUpdates: Array.isArray(c.adviceUpdates) ? c.adviceUpdates : [],
        recordings: recBlock(c),
      },
      /* NEXT-phase keys — null means "not delivered yet" ⇒ empty states */
      messages: normalizeMessages(d.messages, Date.now()),
      /* PAR-TKT1 / CT-005:顶层 `{ items, totalCount, truncated }`(不挂 child. 下 ——
         校级工单没有 childStudentId,挂进 child 会让那一类整类无声消失)。 */
      tickets: normalizeTickets(d.tickets, Array.isArray(d.children) ? d.children : [], Date.now()),
    };
  }

  const yyyymmdd = () => { const d = new Date(); return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`; };
  const shortCode = () => {
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = '';
    for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  };

  /* ─────────────────────────────────────────────────────────────
     CH.3 — MOCK (built-in sample so the dev page works offline;
     time-relative so the "Live now" path is always exercisable).
     Dropped the moment Velo authenticates; NEVER ships as data.
     ───────────────────────────────────────────────────────────── */
  function mockWeek(pattern, liveSubject, liveTutor) {
    // pattern: { dayIndex(0=Mon..4=Fri): [ [time, subject, tutor], ... ] }
    const now = new Date();
    const monday = mondayOf(now);
    const todayK = dKey(now);
    const days = [];
    for (let i = 0; i < 5; i++) {
      const d = new Date(monday); d.setDate(d.getDate() + i);
      const ds = dKey(d);
      const lessons = (pattern[i] || []).map(([t, s, tu], j) => {
        const end = parseLocal(ds, t); end.setMinutes(end.getMinutes() + 40);
        return { lessonId: `les_${i}_${j}`, subject: s, tutor: tu, startTimeStr: t, endTimeStr: tKey(end), status: 'scheduled' };
      });
      if (ds === todayK && liveSubject) {
        const s = new Date(now.getTime() - 10 * 60000), e = new Date(now.getTime() + 30 * 60000);
        lessons.push({ lessonId: 'les_live', subject: liveSubject, tutor: liveTutor, startTimeStr: tKey(s), endTimeStr: tKey(e), status: 'live' });
        lessons.sort((a, b) => a.startTimeStr < b.startTimeStr ? -1 : 1);
      }
      days.push({ dateStr: ds, dayName: DAY_SHORT[d.getDay()], lessons });
    }
    return { weekStartDateStr: dKey(monday), days };
  }

  /* mock getParentSchedule — fake sessions for ANY requested week OR month (PR-3 month range),
     each carrying dateStr (live backend adds per-session dateStr + monthStart per liaison MSG-0065/0066).
     Demo: months within ±3 (or weeks within the month) carry the child's weekday pattern; further out
     returns [] so the "no lessons this month" empty state is reachable in mock. */
  const SCHED_PATTERN = Object.assign(Object.create(null), {
    stu_ava: [
      [['09:30', 'English', 'Naomi Frost'], ['13:30', 'Maths', 'Ben Carter']],
      [['09:30', 'Maths', 'Ben Carter']],
      [['09:30', 'English', 'Naomi Frost'], ['13:30', 'Maths', 'Ben Carter']],
      [['11:00', 'Maths', 'Ben Carter']],
      [['09:30', 'English', 'Naomi Frost']],
    ],
    stu_leo: [
      [['13:30', 'Science', 'Sara Whitlock']],
      [],
      [['10:00', 'Science', 'Sara Whitlock']],
      [],
      [['13:30', 'Science', 'Sara Whitlock']],
    ],
  });
  function mockParentSchedule(childId, opts) {
    opts = opts || {};
    const pat = SCHED_PATTERN[childId] || SCHED_PATTERN.stu_ava;
    const lessonsOnDate = (dt) => {
      const wd = (dt.getDay() + 6) % 7;                 // 0=Mon .. 6=Sun
      if (wd > 4) return [];                             // weekend: no lessons in the mock
      const ds = dKey(dt);
      return (pat[wd] || []).map(([t, s, tu], j) => {
        const end = parseLocal(ds, t); end.setMinutes(end.getMinutes() + 40);
        return { lessonId: `sch_${ds}_${j}`, subject: s, tutor: tu, startTimeStr: t, endTimeStr: tKey(end), status: 'scheduled', dateStr: ds };
      });
    };
    if (opts.monthStart) {                              // MONTH range (PR-3)
      const base = parseLocal(opts.monthStart, '00:00');
      const first = new Date(isNaN(base) ? new Date() : base); first.setDate(1); first.setHours(0, 0, 0, 0);
      const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
      const nowD = new Date();
      const off = (first.getFullYear() - nowD.getFullYear()) * 12 + (first.getMonth() - nowD.getMonth());
      const sessions = [];
      if (Math.abs(off) <= 3) for (let d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) sessions.push(...lessonsOnDate(new Date(d)));
      return { bound: true, sessions, totalCount: sessions.length, rangeStartDateStr: dKey(first), rangeEndDateStr: dKey(last) };
    }
    // WEEK range (weekStart still valid per contract; unused by the CE after PR-3's month view)
    const base = parseLocal(opts.weekStart, '00:00');
    const monday = mondayOf(isNaN(base) ? new Date() : base);
    const sessions = [];
    for (let i = 0; i < 7; i++) { const d = new Date(monday); d.setDate(d.getDate() + i); sessions.push(...lessonsOnDate(d)); }
    const sun = new Date(monday); sun.setDate(sun.getDate() + 6);
    return { bound: true, sessions, totalCount: sessions.length, rangeStartDateStr: dKey(monday), rangeEndDateStr: dKey(sun) };
  }

  /* mock per-lesson reports (child.lessonReports.items · #102) — same item shape as the student page's
     toReportItem; absent lessons null their assessment fields (studentNote carries the reason). ~30+
     rows exercise the 25/page pager. Live backend supplies the real ones; here they seed the dev page. */
  const LR_CONTENT = [
    'Confident, focused session — worked through factorising quadratics and finished with two exam-style questions, both correct.',
    'Recapped PEEL paragraphs and drafted one together; independent drafting is getting noticeably stronger.',
    'Ratio and proportion — secure on sharing problems, a little hesitation on inverse proportion, which we’ll revisit next time.',
    'Read the opening of Blood Brothers and discussed context; offered an interpretation unprompted, lovely to see.',
    'Linear equations with unknowns on both sides — methodical working, one small sign slip corrected independently.',
    'Unseen inference practice; picked out supporting quotations quickly. Next step is layering analysis of word choice.',
  ];
  function mockLessonReports(childId, count) {
    const now = new Date();
    const subj = childId === 'stu_leo' ? [['Science', 'Sara Whitlock']] : [['Maths', 'Ben Carter'], ['English', 'Naomi Frost']];
    const items = [];
    for (let k = 0; k < count; k++) {
      const d = new Date(now.getTime() - (k * 2 + 1) * 864e5);
      const s = subj[k % subj.length];
      const missed = k % 9 === 4;                       // a few absent lessons — assessment fields null, reason in studentNote
      // a lesson has AT MOST ONE assessment, chosen by examType: some Quiz (before→after %), some Exam (a mark).
      const quiz = !missed && k % 6 === 2;
      const exam = !missed && k % 6 === 5;
      items.push({
        reportId: `lr_${childId}_${k}`, classId: `cls_${k}`, courseId: `crs_${k % 3}`,
        subject: s[0], teacher: s[1], lessonTime: '', dateStr: dKey(d), timeStr: s[0] === 'Maths' ? '09:30' : '13:30',
        status: missed ? 'Missed' : 'Attended', kind: 'lesson', reportType: 'per_lesson',
        lessonContent: missed ? null : LR_CONTENT[k % LR_CONTENT.length],
        studentNote: missed ? 'Unwell — the school was notified in advance.' : null,
        // examType = the TYPE discriminator ('Quiz' | 'Exam'); the matching score lives in quizStart/quizEnd OR examScore.
        examType: quiz ? 'Quiz' : (exam ? 'Exam' : null), examScore: exam ? `${70 + (k % 3) * 5}%` : null, overallGrade: (quiz || exam) ? 'On track' : null,
        quizStart: quiz ? 0.4 : null, quizEnd: quiz ? 0.9 : null,   // number 0–1 → 40%–90% (verified: CE↔Velo field contract)
        tutorFeedback: missed ? null : 'Engaged well and asked thoughtful questions; kept focus through the harder examples.',
        childFeedback: (!missed && k % 3 === 0) ? { enjoyedLesson: 'Yes', technicalIssue: (k % 6 === 3) ? 'Yes' : 'No', learningNeedsMet: 'Yes', rating: 'YNY' } : null,   // 'Yes'/'No'/'' strings; rating 'YNY' code (unused)
        homework: (!missed && k % 4 === 0) ? 'Complete the practice set (Q1–8) before the next lesson.' : null,
        participation: missed ? null : (k % 3 === 0 ? 'Engaged throughout' : 'Focused'), baselineComment: null,
      });
    }
    return { items, totalCount: count };
  }

  const MOCK_CHILD = Object.assign(Object.create(null), {
    stu_ava: {
      overview: {
        programme: { label: 'Compass 1:1', subjectsLabel: 'English & Maths' },
        startDateStr: '8 Jan 2026', endDateStr: null, attendancePct: 94,
        nextLesson: { subject: 'Maths', tutor: 'Ben Carter', dateStr: '', timeStr: '09:30' },   // PAR-B2: latestRating dropped
      },
      timetable: mockWeek({
        0: [['09:30', 'English', 'Naomi Frost'], ['13:30', 'Maths', 'Ben Carter']],
        1: [['09:30', 'Maths', 'Ben Carter']],
        3: [['09:30', 'Maths', 'Ben Carter']],
        4: [['09:30', 'Maths', 'Ben Carter']],
      }, 'English', 'Naomi Frost'),
      are: {
        status: 'available',
        subjects: [
          { subject: 'English', band: 'working_at', trend: 'up one band since January',
            summary: 'Ava is working at age-related expectations in English.',
            whatHelpsNext: 'unseen-text inference · timed extended writing', lastAssessedDateStr: '10 Jun 2026' },
          { subject: 'Maths', band: 'working_at', trend: 'steady at expectations',
            summary: 'Ava is working at age-related expectations in Maths.',
            whatHelpsNext: 'working at pace under timed conditions', lastAssessedDateStr: '10 Jun 2026' },
        ],
      },
      reports: { items: [
        { reportId: 'ava-s226', halfTermLabel: 'Summer 2 · 2026', publishedDateStr: '4 Jul 2026', attendancePct: 94, overallBand: 'working_at', programmeLabel: 'Compass 1:1', isNew: true, summary: '“Ava has grown in confidence with extended writing and is now working at age-related expectations in English and Maths.”' },
        { reportId: 'ava-s126', halfTermLabel: 'Summer 1 · 2026', publishedDateStr: '22 May 2026', attendancePct: 93, overallBand: 'working_towards', programmeLabel: 'Compass 1:1', isNew: false },
        { reportId: 'ava-sp226', halfTermLabel: 'Spring 2 · 2026', publishedDateStr: '27 Mar 2026', attendancePct: 91, overallBand: 'working_towards', programmeLabel: 'Compass 1:1', isNew: false },
      ], totalCount: 3 },
      lessonReports: mockLessonReports('stu_ava', 31),
      /* LS-RECORDING-CATCHUP 单 PC:只给这一个孩子;另一个孩子**不给这个键** —— 换孩子就是现成的
         阴性对照(键缺席 ⇒ 不出组),不必另造夹具。 */
      recordings: { items: [
        { classId: 'MOCK-Y9-ENGLISH', subject: 'English', lessonDateStr: '28 Oct 2026', timeStr: '10:00', sessionUuid: '11111111-2222-3333-4444-555555555555', group: 'catchup' },
        { classId: 'MOCK-Y9-MATHS', subject: 'Maths', lessonDateStr: '27 Oct 2026', timeStr: '11:30', sessionUuid: '66666666-7777-8888-9999-aaaaaaaaaaaa', group: 'catchup' },
      ], truncated: false },
      adviceUpdates: [{ receiptId: 'ADV-20260613-K4PC', updateType: 'ehcp', submittedAtStr: '13 Jun', status: 'received', teamReply: 'Thank you for sending the updated EHCP — we have shared it with the tutors who teach Ava and adjusted her English targets to match. If anything changes, just let us know.', repliedAt: '16 Jun' }],
    },
    stu_leo: {
      overview: {
        programme: { label: 'Compass 1:1', subjectsLabel: 'Science' },
        startDateStr: '20 Apr 2026', endDateStr: null, attendancePct: 91,
        nextLesson: { subject: 'Science', tutor: 'Sara Whitlock', dateStr: '', timeStr: '13:30' },   // PAR-B2: latestRating dropped
      },
      timetable: mockWeek({
        0: [['13:30', 'Science', 'Sara Whitlock']],
        2: [['13:30', 'Science', 'Sara Whitlock']],
        4: [['09:30', 'Science', 'Sara Whitlock']],
      }, null, null),
      are: {
        status: 'available',
        subjects: [
          { subject: 'Science', band: 'working_towards', trend: 'closing the gap since April',
            summary: 'Leo is working towards age-related expectations in Science, and the gap is closing steadily.',
            whatHelpsNext: 'writing up practicals · recall of key terms', lastAssessedDateStr: '24 Jun 2026' },
        ],
      },
      reports: { items: [
        { reportId: 'leo-s226', halfTermLabel: 'Summer 2 · 2026', publishedDateStr: '4 Jul 2026', attendancePct: 91, overallBand: 'working_towards', programmeLabel: 'Compass 1:1', isNew: true, summary: '“Leo has settled well and is closing gaps steadily — he asks more questions every week, which is exactly what we want to see.”' },
        { reportId: 'leo-s126', halfTermLabel: 'Summer 1 · 2026', publishedDateStr: '22 May 2026', attendancePct: 88, overallBand: 'working_towards', programmeLabel: 'Compass 1:1', isNew: false },
      ], totalCount: 2 },
      lessonReports: mockLessonReports('stu_leo', 6),
      adviceUpdates: [],
    },
  });

  const MOCK_REPORT_DETAIL = Object.assign(Object.create(null), {
    'ava-s226': { reportId: 'ava-s226', halfTermLabel: 'Summer 2 · 2026', publishedDateStr: '4 Jul 2026', attendancePct: 94, overallBand: 'working_at',
      quote: '“Ava has grown in confidence with extended writing and is now working at age-related expectations in English and Maths. Settled, engaged and attending excellently.”',
      subjects: [
        { subject: 'English', tutor: 'Naomi Frost', paragraph: 'Ava now plans and drafts extended answers independently, and her inference from unseen texts is increasingly precise. Next: timed extended writing to build exam stamina.' },
        { subject: 'Maths', tutor: 'Ben Carter', paragraph: 'Secure across number and algebra this half term. Ava works accurately; the next step is keeping that accuracy at pace under timed conditions.' },
      ],
      lookingAhead: 'Well placed to continue Compass 1:1 into the autumn, with a weekly timed writing task introduced as confidence allows.' },
    'ava-s126': { reportId: 'ava-s126', halfTermLabel: 'Summer 1 · 2026', publishedDateStr: '22 May 2026', attendancePct: 93, overallBand: 'working_towards',
      quote: '“Steady, visible progress — Ava is contributing more readily and her written work is growing in ambition.”',
      subjects: [
        { subject: 'English', tutor: 'Naomi Frost', paragraph: 'Ava is drafting full paragraphs with less support and beginning to trust her own interpretations.' },
        { subject: 'Maths', tutor: 'Ben Carter', paragraph: 'Ratio and proportion secured; linear equations approached with growing confidence.' },
      ],
      lookingAhead: 'Focus for Summer 2: independent extended writing; algebra at pace.' },
    'ava-sp226': { reportId: 'ava-sp226', halfTermLabel: 'Spring 2 · 2026', publishedDateStr: '27 Mar 2026', attendancePct: 91, overallBand: 'working_towards',
      quote: '“Ava has settled quickly into the 1:1 format and is beginning to trust her own ideas.”',
      subjects: [
        { subject: 'English', tutor: 'Naomi Frost', paragraph: 'Writing stamina rebuilt across the half term; by the end Ava was drafting full paragraphs with support.' },
        { subject: 'Maths', tutor: 'Ben Carter', paragraph: 'Foundations secured in fractions, decimals and percentages; worked examples land well.' },
      ],
      lookingAhead: 'Focus for summer: independent writing in English; ratio, proportion and early algebra in Maths.' },
    'leo-s226': { reportId: 'leo-s226', halfTermLabel: 'Summer 2 · 2026', publishedDateStr: '4 Jul 2026', attendancePct: 91, overallBand: 'working_towards',
      quote: '“Leo has settled well and is closing gaps steadily — he asks more questions every week, which is exactly what we want to see.”',
      subjects: [
        { subject: 'Science', tutor: 'Sara Whitlock', paragraph: 'Key ideas in biology and chemistry are sticking; practical write-ups are the next focus, along with recall of key terms.' },
      ],
      lookingAhead: 'Continue three sessions a week; introduce short written summaries after each practical.' },
    'leo-s126': { reportId: 'leo-s126', halfTermLabel: 'Summer 1 · 2026', publishedDateStr: '22 May 2026', attendancePct: 88, overallBand: 'working_towards',
      quote: '“A promising start. Leo attends well and is most comfortable with clear routines.”',
      subjects: [
        { subject: 'Science', tutor: 'Sara Whitlock', paragraph: 'Baseline mapped and early gaps identified. Leo engages readily with demonstrations and is building confidence to ask questions.' },
      ],
      lookingAhead: 'Keep the routine steady; celebrate questions; begin short written answers.' },
  });

  function buildMock(activeChildId) {
    const id = MOCK_CHILD[activeChildId] ? activeChildId : 'stu_ava';
    return {
      bound: true,
      parent: {
        parentId: 'par_demo', displayName: 'Hannah Whitfield', email: 'hannah@example.com',
        phoneMasked: '+44 7700 ••• 123', preferredLanguage: 'en', pendingContactChanges: [],
      },
      children: [
        { childId: 'stu_ava', firstName: 'Ava', displayName: 'Ava Whitfield', yearGroup: 'Year 10', school: 'Example Academy', relationship: 'Mother', isPrimary: true },
        { childId: 'stu_leo', firstName: 'Leo', displayName: 'Leo Whitfield', yearGroup: 'Year 7', school: 'Example Academy', relationship: 'Mother', isPrimary: false },
      ],
      activeChildId: id,
      /* CT-016 v1.3:自带 sample 是【健康】快照(Wix 编辑器预览 / 无 Velo 时走它)⇒ 必须显式带 `[]`。
         漏了它,零配置打开这个 CE 看到的就是满屏「读取失败」—— fail-closed 打在自己身上。 */
      readFailures: [],
      child: MOCK_CHILD[id],
      /* NEXT-phase keys — present in the mock so the dev page shows both states;
         production snapshots simply omit them until the backend ships them */
      /* CT-006 冻结形状。样张也必须是后端真形状:旧裸数组会被判成读失败,未登录的 Sample 视图会挂「取不到」横幅(FT-041 撞出来的)。 */
      messages: {
        items: [
          { messageId: 'PN-S-1', kind: 'attendance', title: 'Low attendance', statusKey: 'delivered', statusLabel: 'Delivered', body: 'We tried to reach you about attendance this week. Please call the school when you can.', sentAtMs: Date.now() - 4 * 86400000 },
          { messageId: 'PN-S-2', kind: 'guide', title: 'Important information', statusKey: 'delivered', statusLabel: 'Delivered', body: 'Everything you need before lessons start — the parent guide and how lessons work.', sentAtMs: Date.now() - 40 * 86400000 },
          /* credentials 后端整类过滤,样张故意留:CANON-C4 纵深防御,FT-041 靠它验掩码。口令写死掩码、收件人虚构(本文件整份发 Pages)。 */
          { messageId: 'PN-S-3', kind: 'credentials', title: 'Login details', statusKey: 'delivered', statusLabel: 'Delivered',
            body: 'Your login — username: parent@example.com · password: •••••••• — sign in at purpleruler.com. Credentials are hidden here for security.', sentAtMs: Date.now() - 60 * 86400000 },
        ],
        totalCount: 3,
        truncated: false,
      },
      /* CT-005 冻结形状:{ items, totalCount, truncated } · 7 键 · status 原文 · 时间是 epoch ms ·
         childStudentId '' = 校级单 · 【无 teamReply】(§三 终裁选 A,本轮不出任何回复内容键)。
         ⚠️ 刻意写成【后端真的会发的样子】,不是页面渲染用的视图模型 —— fixture 一旦按视图模型写,
         适配器那一层就永远没被测到,而两侧全绿。 */
      tickets: {
        items: [
          { ticketId: 'Ticket202608090001', title: 'Could Ava’s Friday lesson move to the afternoon?', category: 'Scheduling', status: 'In Progress', childStudentId: 'stu_ava', submittedAtMs: Date.now() - 2 * 86400000, updatedAtMs: Date.now() - 86400000 },
          { ticketId: 'Ticket202607170004', title: 'New EHCP shared for Ava', category: 'Student Information', status: 'Resolved', childStudentId: 'stu_ava', submittedAtMs: Date.now() - 25 * 86400000, updatedAtMs: Date.now() - 20 * 86400000 },
        ],
        totalCount: 2, truncated: false,
      },
    };
  }

  /* ─────────────────────────────────────────────────────────────
     CH.5 — the element
     ───────────────────────────────────────────────────────────── */
  const SECTIONS = ['overview', 'timetable', 'progress', 'reports', 'messages', 'advice', 'tickets'];

  // M1 consumption: the shared viewport-fit shell (installFitHost) is pinned to this absolute,
  // version-frozen GitHub Pages URL (see assets/pr-shell.v1.js version contract). CE bundles are
  // classic <script>, so we consume it via a RUNTIME dynamic import() in connectedCallback — never a
  // static import (illegal in a classic script). bugfix → edit v1 in place; breaking → new v2 URL.
  const PR_SHELL_URL = 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-shell.v1.js';
  /* O4 共享件(冻结 Pages URL);FAMTT_FAIL 与共享件 COPY.readFail 逐字同 —— 件都没到时这句由页里自己说。 */
  const PR_FAMTT_URL = 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-family-timetable.v1.js';
  const FAMTT_FAIL = "We couldn't load this timetable just now. Please try again in a moment.";
  const FAMTT_TRACE = 'famtt:read-failed', FAMTT_BASE = 'pr-family-timetable.v1.js';   // H1 内联键 = 文件基名(与出包脚本 modules[<基名>] 同一把尺)

  class ParentDashboard extends HTMLElement {
    static get observedAttributes() { return ['snapshot', 'pr-config', 'pr-result', 'pr-denied', 'pr-error']; }

    connectedCallback() {
      if (this._mounted) return; this._mounted = true;
      this.S = {
        snap: normalize(buildMock('stu_ava')),
        fed: false, sample: true,
        cfg: { authed: false }, denied: null, error: null,
        sec: 'overview', switching: false,
        childCache: {},               // childId → child block (live snapshots seen this session)
        localTickets: [],             // tickets raised this session (prepended to the list)
        att: null,                    // advice attachment { file, uploadHandle, status:'picked'|'uploading'|'done' }
        /* PAR-SILENT 族③(2026-08-25)的两条互斥降级痕(各自说什么见 _renderKidNote 头注)。
           都由【下一次成功的 snapshot】清掉,不由计时器:自愈式清痕会把降级态一帧就洗掉。 */
        switchErr: null,
        staleChild: null,
        ct: { challengeId: null, newPhone: '', fails: 0 },
        advChild: 'stu_ava', tkChild: 'stu_ava',   // form chips follow the switcher (mock default; snapshot overwrites)
        monthStart: null,             // timetable month nav: null = current month; else a 'YYYY-MM-01' key
        lessonPage: 1,                // lesson-reports (#102) client-side pager page
      };
      this._monthCache = {};          // fetched months (getParentSchedule monthStart) cached by 'YYYY-MM-01'; reset on child switch
      this._monthLoading = null; this._monthErr = null; this._dataGen = 0; this._hostAlive = false;
      this.IS_MOCK = true;

      /* FOUC gate —— 在建 shadow 之【前】同步打标记,第一帧就已经是隐藏的(见 STYLE 里那条
         :host([data-css-pending]))。不能放 constructor:规范禁止在自定义元素 constructor 里 setAttribute。 */
      this.setAttribute('data-css-pending', '');

      this.sr = this.attachShadow({ mode: 'open' });
      /* v2 真源改用 <link> 加载(替代原来的 @import),就是为了拿到 onload/onerror 这个"表已就绪"信号。
         link 必须排在本页 <style> 之【前】—— 层叠顺序才与原先 @import 置顶等价:v2 打底、本页覆盖在上。 */
      /* A1:内联表存在 ⇒ 建 <style> 塞进 shadow。内联【没有 load 事件】,所以下面要同步放行 ——
         不同步放行就得等满 CSS_REVEAL_TIMEOUT_MS 兜底,首屏白等 2.5 秒。 */
      const inlineCss = inlineCssText;
      const cssLink = inlineCss
        ? Object.assign(document.createElement('style'), { textContent: inlineCss })
        : document.createElement('link');
      if (!inlineCss) { cssLink.rel = 'stylesheet'; cssLink.href = PR_CSS; }
      const styleEl = document.createElement('style'); styleEl.textContent = STYLE;
      const markupWrap = document.createElement('div');
      markupWrap.style.display = 'contents';      // 纯容器,不参与布局(保持原有 flex 链不变)
      markupWrap.innerHTML = MARKUP;

      /* 放行:幂等,三条路都通向它 —— ①表加载好 ②表加载失败 ③兜底超时。
         ②③ 是硬要求:CSS 挂掉时宁可显示无样式页面,也绝不留白屏。 */
      this._revealCss = () => {
        if (this._cssRevealed) return;
        this._cssRevealed = true;
        if (this._cssTimer) { clearTimeout(this._cssTimer); this._cssTimer = null; }
        this.removeAttribute('data-css-pending');
        this._fitFallback();        // 由隐藏转可见后重量一次高度,别让 host 停在 gate 期的尺寸
      };
      if (!inlineCss) {
        cssLink.addEventListener('load', this._revealCss);
        cssLink.addEventListener('error', this._revealCss);                  // fail-safe:失败也放行
        this._cssTimer = setTimeout(this._revealCss, CSS_REVEAL_TIMEOUT_MS); // fail-safe:永不响应也放行
      }

      this.sr.append(cssLink, styleEl, markupWrap);
      /* 内联:表已在 DOM 里,就绪信号同步给出(A1 冻结条款)。<link>:极快命中缓存时 load 可能已过去,补一次同步检查。 */
      if (inlineCss || cssLink.sheet) this._revealCss();

      /* ——— host min-height = VIEWPORT-FIT (编排者决策台有记录;id 不写进公开产物) ———
         Wix bakes the Editor frame height onto the CE HOST as a document CSS RULE (not inline; probe
         #67: computed 2850px、host inline 为空). An inline min-height always beats a stylesheet rule,
         so we set it to max(window.innerHeight − top, 0): SHORT content fills to the window bottom
         (deep shell bottom = window bottom, no grey band) while TALL content grows past the floor
         (min-height is a floor, never clips). NO vh (#29).
         One-shot inline fit NOW so the very first frame has no white band, and the frame-band static
         guard (check-ce-embed-height.sh: a deep shell must carry an inline `this.style.minHeight=`) stays
         satisfied even before the shared shell loads. The full 3-signal + settle machinery is the shared
         pr-shell.v1 (installFitHost), consumed via M1 dynamic import() below. */
      this._fitFallback();

      /* bridge — same pr-call/pr-result protocol as student-dashboard */
      this._pending = new Map(); this._seq = 0;
      const bridgeCall = (method, ...args) => new Promise((resolve, reject) => {
        const reqId = `r${++this._seq}`;
        const timer = setTimeout(() => { this._pending.delete(reqId); reject(new Error('INTERNAL')); }, 30000);
        this._pending.set(reqId, { resolve, reject, timer });
        const send = () => this.dispatchEvent(new CustomEvent('pr-call', { detail: { reqId, method, args }, bubbles: true, composed: true }));
        send();
        /* G1 (监听器竞态): on real Wix the host's pr-call pipeline can still be wiring up when we dispatch —
           no listener means the event is dropped with NO rejection, so the call would sit until the 30s
           timeout. A bounded re-send (same reqId → the host answers once, and a duplicate answer is an
           idempotent skip in _consume) rescues it in ~seconds.
           READS by default, deliberately: re-sending a WRITE could double-submit a ticket/update, and
           requestAttachmentUploadUrl issues a ONE-TIME credential. Those keep the single-send + timeout.
           🔴 2026-10-22(#1650 r1p nit ①):这里原写「READS ONLY」,但重发白名单现含一个按后端幂等
           审计放行的写方法(acknowledgeAdviceUpdate,见上面那张集合的头注)⇒ 判「能不能重发」一律看
           那张集合与它的准入依据,不要照这句话反推「集合里只有读」。
           (🔴 注释里刻意不写那个常量名:守卫的抽取器按字面扫「声明之外的用法必须是 .has(」,
           写在注释里也算一次用法 —— 本次修 nit 当场踩到。)
           🔴 收窄(#1363 P2):只有【发出那一刻宿主从未回过任何一帧】才装载重发,且每次开火前重检 ——
           宿主一旦证活,线就是接好的,之后没答案是真失败,再发只是给后端添无用功。
           `armed` 刻意取发出那一刻的快照:它与开火前的重检各挡一侧(前者=起跑线,后者=起跑后才证活)。 */
        if (!BRIDGE_RESEND.has(method)) return;
        const armed = !this._hostAlive;
        BRIDGE_RESEND_MS.forEach((ms) => setTimeout(() => { if (armed && this._pending.has(reqId) && !this._hostAlive) send(); }, ms));
      });
      this._bridgeCall = bridgeCall;
      this._test_bridgeCall = bridgeCall;   // 仅测试用

      /* api layer: mock resolves locally; live goes over the bridge (1:1 method names) */
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const receipt = (prefix) => `${prefix}-${yyyymmdd()}-${shortCode()}`;
      this._api = {
        getReportDetail: (p) => this.IS_MOCK
          ? wait(300).then(() => { const r = MOCK_REPORT_DETAIL[p.reportId]; if (!r) throw new Error('VALIDATION_FAILED'); return r; })
          : bridgeCall('getReportDetail', p),
        requestAttachmentUploadUrl: (p) => this.IS_MOCK
          // 假句柄必须【形状合法】(^ph_+32位小写hex):harness 走的是与线上同一条校验,
          // 回一个形状不对的假值会让 mock 上传恒失败,而那不是我们想在 harness 里练的路径。
          ? wait(300).then(() => ({ uploadUrl: 'mock:upload', uploadHandle: 'ph_' + '0123456789abcdef'.repeat(2) }))
          : bridgeCall('requestAttachmentUploadUrl', p),
        submitAdviceUpdate: (p) => this.IS_MOCK
          ? wait(450).then(() => ({ receiptId: receipt('ADV'), submittedAt: new Date().toISOString() }))
          : bridgeCall('submitAdviceUpdate', p),
        // parent confirms they've seen a team reply (closed loop). Back-end queued at Parent-Velo — live
        // routes over the bridge; a missing/erroring webMethod is handled defensively in _acknowledgeUpdate.
        acknowledgeAdviceUpdate: (p) => this.IS_MOCK
          ? wait(250).then(() => ({ ok: true }))
          : bridgeCall('acknowledgeAdviceUpdate', p),
        // requestContactOtp / confirmContactChange removed (⑤): online number change hidden until Twilio is wired.
        submitTicket: (p) => this.IS_MOCK
          ? wait(450).then(() => { const id = `PR-${4800 + Math.floor(Math.random() * 199)}`; return { receiptId: id, ticketId: id, submittedAt: new Date().toISOString() }; })
          : bridgeCall('submitTicket', p),
        // submitLeaveRequest removed (MSG-0082): leave now rides submitTicket (category "Leave"); the bridge
        // method is being retired (#152) and would return UNKNOWN_METHOD.
        // timetable month/week nav: mock generates fake data for the requested range; live 1:1 over the bridge.
        // childId REQUIRED (backend ruling 1); monthStart XOR weekStart; sessions carry dateStr (MSG-0065/0066).
        getParentSchedule: (p) => this.IS_MOCK
          ? wait(320).then(() => mockParentSchedule(p.childId, p))
          : bridgeCall('getParentSchedule', p),
        /* LS-RECORDING-CATCHUP 单 PC:载荷**恰两键**(契约 §4.3.2 步 2 —— 多送一个键后端即判 VALIDATION_FAILED)。
           身份与四条分享条件全在服务端判,这里不做任何前置挑拣。mock 的失败路径也走 reject(message = 码),
           与真桥同形(真桥在 pr-result 那层已拆信封:ok ⇒ resolve(data),否则 reject(new Error(code)))。 */
        getChildRecordingUrl: (p) => this.IS_MOCK
          ? wait(260).then(() => { if (!p.sessionUuid) throw new Error('VALIDATION_FAILED'); return { url: `https://recordings.example.com/pr/playback/${encodeURIComponent(p.sessionUuid)}` }; })
          : bridgeCall('getChildRecordingUrl', p),
      };

      this._wire();
      this._initForms();

      // consume attributes set before upgrade (attrChanged can fire pre-connect)
      ['pr-config', 'pr-denied', 'snapshot', 'pr-result'].forEach((n) => {
        const v = this.getAttribute(n); if (v != null) this._consume(n, v);
      });

      this._onHash = () => this._route(true);
      window.addEventListener('hashchange', this._onHash);
      this._route(false);
      // minute-scale re-render so "Live now" appears & expires without a reload (content refresh — a
      // page concern that runs on BOTH the shared and fallback paths; host viewport-fit is the shared
      // shell's job, see the M1 import below).
      this._tick = setInterval(() => this._renderAll(), 30000);
      this._renderAll();
      // M1: consume the shared pr-shell.v1 for the full viewport-fit (window resize + visualViewport +
      // 30s self-heal tick + post-mount settle burst). fail-safe 承重墙: if the versioned Pages module
      // can't load (offline / cross-origin CORS blocked inside the Wix embed) we degrade to a minimal
      // inline fit so we NEVER regress to a white band — the one-shot _fitFallback() above already
      // painted a correct first frame. This is what makes merging to Pages safe: worst case is "shared
      // shell not used", never "band came back". cleanup() runs on disconnect.
      this._shellCleanup = null;
      /* CE-BUNDLE-TO-VELO A3(Architect spec v1.2 §10.2):Velo 自包含产物把壳打成 IIFE 全局
         window.__PR_SHELL_V1__。先取全局、取不到才走网络 loader。
         🔴 短路【只加在这个调用点上】—— 它在下面那对 loader 标记之【外】。标记区内是全 6 页逐字节
            一致的 canonical 片段(单一真源 tests/arch/pr-shell-loader.canonical.txt),动它会被
            pr-shell-loader-guard 当场判红(实跑过),那不是「绕守卫」能解决的事。
         ⚠️ 本注释【刻意不写出那两个标记的字面串】:守卫用 lines.findIndex(includes(标记)) 定位区段,
            写出来它会先撞上这条注释、把区段起点算错 —— 第一版就是这么把守卫弄红的。
         形状先验:必须真有 installFitHost 函数才认;否则整条丢弃、照走原 loader,不猜。
         Pages 轨【没有】这个全局 ⇒ 直接落到 _loadSharedShell(),行为逐字不变。 */
      /* 🔴 r1 gate 判死(fail-open):内联壳是【别人塞进来的东西】,调用它可能抛 ——
         第一版没包 try,一抛就把 connectedCallback 整个打断,而 _mounted 已经锁上了 ⇒ 页面死在半截,
         比「没用上内联壳」坏得多。凡是从内联件拿到的东西被【调用】,一律 try + 回退原网络路径。
         🔴 r2 gate 判死(fail-open):返回值【不能】用来决定要不要再装一次。installFitHost 是
            先装好 resize/visualViewport/30s tick 再 return 的 —— 只要它【返回了】,监听器就已在
            身上;r1 那版验形不过就回退网络 loader ⇒ 内联那套没句柄回收、网络那套再装一遍,而幂等
            闸看的 _shellCleanup 此时是 null 拦不住 —— 正是下面 canonical 疤里「两套监听/两份
            tick」那一口。⇒ 改成【返回过就算装上】,返回值只决定有没有可用句柄:非函数存 null,
            disconnect 的 `if (this._shellCleanup)` 兜住(故也不会像 student 7d5f3a9e 那样抛)。
            ⚠️ `cleanup == null` 那种写法还漏掉 0 / '' / false 这半边假值,它们同样已经装完了。
            抛错那支保留回退并记账:抛之前若已装了一部分则【不可回收】—— 拿不到句柄、也分不出它抛在
            装之前还是之后;两害相权取「页面有壳」。 */
      let installed = false;
      try {
        const preloaded = (typeof window !== 'undefined') ? window.__PR_SHELL_V1__ : null;
        if (preloaded && typeof preloaded.installFitHost === 'function') {
          const cleanup = preloaded.installFitHost(this);
          installed = true;                                                   // 返回过 = 已装上,不许再装第二套
          this._shellCleanup = (typeof cleanup === 'function') ? cleanup : null;
        }
      } catch (_) { this._shellCleanup = null; }
      if (!installed) this._loadSharedShell();
    }

    // PR-SHELL-LOADER-BEGIN
    /* 共享壳 loader（标准片段 · 全 6 页逐字节一致 · 单一真源 tests/arch/pr-shell-loader.canonical.txt）
       —— 一次 import() 在真机上会因瞬时网络/CDN 抖动失败，白白掉到内联兜底（能用但少了 30s 自愈 tick
       与 RO/MO 两路信号）。所以带退避重试。

       ⚠️ 坑（实测坐实，别改成同 URL 重试）：**同 URL 重试是 no-op**。ES module 的 module map 会把
       「这个 URL 加载失败」记住，第二次 import(同一 URL) **根本不发网络请求**，直接拿缓存的失败 re-reject
       （探针：网络命中数只增加在换了 URL 的那次）。所以重试必须**变 URL**（?retry=N）来破 module map。

       ⚠️ 坑二（同一实测）：换 URL 成功后拿到的是**另一个模块实例**（a !== b，installFitHost 函数身份也
       不同）。所以必须有 **_shellCleanup 幂等闸**：已装好就丢弃后到的模块，绝不二次 install。
       闸防的是**重入**（_loadSharedShell 被调用多于一次 → 多条链并发、各自 resolve → 装两套监听器/
       两份 tick）。注意本重试链是**串行**的（只在 catch 里排下一轮，同一时刻只有一个 import 在飞），
       所以「首发失败→重试成功」那条路**永远只有一条链 resolve、根本触发不到闸**——
       ⚠️ 测闸必须用【重入】场景（连调两次 _loadSharedShell），拿 abort 场景测闸是**空过**：
       SD-V2-CE 破坏验证实证「删了闸也不红」，我方复现确认（删闸后重入场景 install 数 1→2，
       而 abort 场景测试仍绿）。

       首发用**裸 pin URL**（保住 HTTP 缓存命中，也是 ce-shell-guard 正则 /pr-shell\.v\d+\.js/ 看的那个；
       加 ?retry=N 不破该正则，已核）。重试线性退避 [400, 1200, 2500]ms，全败才落内联兜底。 */
    _loadSharedShell(attempt) {
      attempt = attempt || 0;
      const BACKOFF = [400, 1200, 2500];
      const url = attempt === 0 ? PR_SHELL_URL : `${PR_SHELL_URL}?retry=${attempt}`;
      import(url)
        .then((m) => {
          if (!this.isConnected) return;
          if (this._shellCleanup) return;                    // 幂等闸：已装好 → 丢弃后到者，不二次 install
          if (!m || typeof m.installFitHost !== 'function') throw new Error('bad shell module');
          this._shellCleanup = m.installFitHost(this);
        })
        .catch(() => {
          if (!this.isConnected || this._shellCleanup) return;
          if (attempt < BACKOFF.length) {
            setTimeout(() => { if (this.isConnected && !this._shellCleanup) this._loadSharedShell(attempt + 1); }, BACKOFF[attempt]);
            return;
          }
          this._installInlineFallback();                     // 全部尝试失败 → 承重墙兜底，绝不回白条
        });
    }
    // PR-SHELL-LOADER-END

    disconnectedCallback() {
      clearInterval(this._tick);
      if (this._cssTimer) { clearTimeout(this._cssTimer); this._cssTimer = null; }   // FOUC 兜底计时器
      if (this._onHash) window.removeEventListener('hashchange', this._onHash);
      // shared pr-shell (or the inline fallback) tears down its own resize/visualViewport listeners,
      // 30s tick, rAF and settle timers via the cleanup it returned.
      if (this._shellCleanup) this._shellCleanup();
      // accepted limitation (same as student-dashboard): listeners are not
      // re-armed on re-attach — the Wix embed never moves the CE in the DOM.
    }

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

    attributeChangedCallback(name, _o, val) {
      if (!this.sr || val == null) return;
      this._consume(name, val);
    }

    _consume(name, val) {
      if (name === 'pr-result' && val) {
        if (!this._pending) return;
        let msg; try { msg = JSON.parse(val); } catch { return; }
        this._hostAlive = true;   // #1363 P2:解析成功 = 宿主管线确实在往这儿写。坏帧【刻意不置】,见上一行的 catch
        const acked = [];
        for (const r of (msg.results || [])) {
          const slot = this._pending.get(r.reqId);
          if (!slot) continue;               // already handled → idempotent skip
          clearTimeout(slot.timer); this._pending.delete(r.reqId); acked.push(r.reqId);
          // #162 envelope tolerance: the host may send the error as a NESTED { code } object or as the
          // LEGACY flat string. Read either, else INTERNAL — never let a shape change collapse a real
          // code into the generic wall (that is what makes errCopy show the wrong message).
          if (r.ok) takeClockSample(r.data, Date.now());         // P2:只在成功那一支取样
          r.ok ? slot.resolve(r.data)
            : slot.reject(new Error((r.error && r.error.code) || (typeof r.error === 'string' && r.error) || 'INTERNAL'));
        }
        if (this.sr) this._renderClockNote();                    // P5:桥取样可能改了偏差 ⇒ 当场刷提示行
        if (acked.length) this.dispatchEvent(new CustomEvent('pr-ack', { detail: { reqIds: acked }, bubbles: true, composed: true }));
        return;
      }
      if (name === 'snapshot' && val) {
        let p; try { p = JSON.parse(val); } catch { return; }   // malformed → keep previous state
        takeClockSample(p, Date.now());                          // P1:读【归一前】那份原始载荷
        this.S.snap = normalize(p); this.S.fed = true; this.S.sample = false; this.S.switching = false;
        /* PAR-SILENT 族③:一份新 snapshot 到达 = 后端真答了 ⇒ 两条降级痕都作废。
           由【成功事件】摘痕,不由计时器摘 —— 计时器式自愈会把失败态一帧就洗掉,家长根本看不到。 */
        this.S.switchErr = null; this.S.staleChild = null; this._switchGen = (this._switchGen || 0) + 1; clearTimeout(this._switchTimer);
        try { this._restoreReceipt(); } catch (_) { /* 恢复失败绝不拖垮渲染 */ }
        this.S.error = null;   // A8: a real snapshot arrived → clear any prior load error
        this.S.monthStart = null; this._monthCache = {}; this._monthLoading = null; this._monthErr = null; this._dataGen++;   // fresh snapshot → back to current month; drop month cache
        this.S.lessonPage = 1;        // reset lesson-reports pager on a fresh snapshot
        if (this.S.snap.activeChildId) this.S.childCache[this.S.snap.activeChildId] = this.S.snap.child;
        // form chip defaults follow the active child
        this.S.advChild = this.S.snap.activeChildId; this.S.tkChild = this.S.snap.activeChildId;
        if (this.sr) this._renderAll();
        return;
      }
      if (name === 'pr-config' && val) {
        let c; try { c = JSON.parse(val); } catch { return; }
        this.S.cfg = Object.assign({}, this.S.cfg, c);
        if (c.authed === true && this.IS_MOCK) {
          this.IS_MOCK = false; this._dataGen++; this._monthLoading = null;   // #1363 P1:翻身份也是换代 —— mock 支在飞的那条 promise 从此作废
          /* 在飞位一并清:代次闸让 mock 那条回包直接 return(按 P1,不碰在飞位)⇒ 不清的话 `_monthLoading` 会
             一直停在本月,只能靠随后到达的 snapshot(`:2393`)去清。今天宿主是 pr-config 先、snapshot 后所以
             不出事,顺序一变课表就卡在 Loading(#1376 r1 nit stale-pins-loading)。
             实测过这一改不会提前打一发空 childId 的取数:此刻 `_loading()` 闸把整屏遮住、`_renderAll` 早返回,
             `_renderTimetable` 根本没跑到(探针读数:pr-config 到达后发出的调用 = [])。 */
          // drop the sample persona the moment we authenticate — an authed user
          // must never see fabricated family data
          if (!this.S.fed) { this.S.snap = normalize({ bound: true, children: [] }); this.S.sample = false; }
        }
        if (this.sr) this._renderAll();
        return;
      }
      if (name === 'pr-denied' && val) {
        this.S.denied = String(val);
        if (this.sr) this._renderAll();
        return;
      }
      // A8 (mirrors student #126 P4): an explicit load ERROR (ok:false / exception from the host adapter) is
      // NOT the same as unbound. The host sets pr-error on a failed snapshot fetch → the CE shows a distinct
      // temporary-failure state (Refresh), never the "account isn't linked" copy — that would misinform a
      // perfectly-bound parent. Empty string clears it. bound:false stays the ONLY trigger for the unbound gate.
      if (name === 'pr-error') {
        this.S.error = val ? String(val) : null;
        if (this.sr) this._renderAll();
      }
    }

    /* gate states */
    _gated() { return !!this.S.denied; }
    _error() { return !!this.S.error; }   // A8: host-reported load failure — outranks loading/unbound
    _loading() { return !!(this.S.cfg.authed && !this.S.fed && !this._gated() && !this._error()); }
    _unbound() { return !!(this.S.fed && this.S.snap.bound === false && !this._error()); }
    $(id) { return this.sr.getElementById(id); }
    _kid() {
      const s = this.S.snap;
      return s.children.find((k) => k.childId === s.activeChildId) || s.children[0] || null;
    }

    /* ── routing: #<section> — the CE shares the page hash with Wix ── */
    _route(userDriven) {
      const h = (location.hash || '').replace(/^#/, '');
      if (h && SECTIONS.includes(h)) this.show(h, { scroll: userDriven, push: false });
    }

    show(sec, opts) {
      const o = opts || {};
      if (!SECTIONS.includes(sec)) return;
      this.S.sec = sec;
      this.sr.querySelectorAll('.app-sec').forEach((s) => s.classList.toggle('on', s.id === 'sec-' + sec));
      this.sr.querySelectorAll('.pr2-nav[data-sec]').forEach((n) => {
        if (n.getAttribute('data-sec') === sec) n.setAttribute('aria-current', 'page');
        else n.removeAttribute('aria-current');
      });
      this.$('app').classList.remove('nav-open');
      if (o.push !== false && history.replaceState) {
        try { history.replaceState(null, '', '#' + sec); } catch { /* sandboxed */ }
      }
      if (o.scroll) this.scrollIntoView({ block: 'start' });
      if (sec === 'timetable') this._renderTimetable();   // active now → kick off the month fetch (was gated out on load)
      if (sec === 'advice') { this._markUpdatesRead(); this._renderChrome(); this._renderAdvice(); }   // viewing clears the team-reply unread dot
    }

    /* team-reply unread tracking — the ONLY localStorage in this CE. Stores opaque keys
       `<receiptId>::<repliedAt>` (no PII, no names/messages); a NEW reply (changed repliedAt) re-alerts. */
    _readKey() { return 'pr-parent-updates-read'; }
    _replyKey(u) { return `${(u && u.receiptId) || ''}::${(u && u.repliedAt) || ''}`; }
    _getReadSet() {
      try { const raw = window.localStorage.getItem(this._readKey()); const arr = raw ? JSON.parse(raw) : []; return new Set(Array.isArray(arr) ? arr : []); }
      catch (_) { return new Set(); }   // sandboxed / disabled / bad JSON → treat as none read (dot may show; harmless)
    }
    _isReplyUnread(u, readSet) {
      if (!u || !u.repliedAt) return false;   // no reply timestamp → nothing to flag
      return !(readSet || this._getReadSet()).has(this._replyKey(u));
    }
    _markUpdatesRead() {
      const ups = this.S.snap && this.S.snap.child && this.S.snap.child.adviceUpdates;
      if (!Array.isArray(ups) || !ups.length) return;
      const set = this._getReadSet(); let changed = false;
      for (const u of ups) { if (u && u.repliedAt) { const k = this._replyKey(u); if (!set.has(k)) { set.add(k); changed = true; } } }
      if (!changed) return;
      try { window.localStorage.setItem(this._readKey(), JSON.stringify([...set])); } catch (_) { /* sandboxed → skip; dot persists, acceptable */ }
    }

    /* ── child switching (server-scoped: only ids the snapshot returned) ── */
    /* force=true ⇒ 跳过「已经是当前孩子就不动」那条早退并绕过缓存重取。PAR-SILENT 族③(2026-08-25)需要它:
       staleChild 那支的目标孩子**正是**当前活动孩子,不给出口 Try again 会被早退吃掉 = 点了没反应。 */
    _pickKid(childId, force) {
      const s = this.S.snap;
      if (!s.children.some((k) => k.childId === childId)) return;
      if (!force && childId === s.activeChildId) return;
      this.S.monthStart = null; this._monthCache = {}; this._monthLoading = null; this._monthErr = null; this._dataGen++;   // schedule is per-child → reset month nav
      this.S.lessonPage = 1;        // reset lesson-reports pager on child switch
      if (this.IS_MOCK) {
        this.S.snap = normalize(buildMock(childId));
        this.S.advChild = childId; this.S.tkChild = childId;
        this._renderAll();
        return;
      }
      /* 🔴 留哪条痕,判据是【屏幕上现在是谁】,不是这次调用带没带 force(#938 gate r1 ②):
           :3455 的 Try again 对所有重试恒传 force=true ⇒ 用 force 判会让「B5 失败→重试再失败」
           落成 stale 文案,而屏幕上还是原来那个孩子 —— 本单要消灭的撒谎面反向复发一次。 */
      const mark = () => {
        this.S.switching = false;
        /* 🔴 两条痕【互斥】:置一条必须清另一条。_renderKidNote 取 `switchErr || staleChild`,
           不互斥的话上一轮的 switchErr 会把这一轮的 staleChild 永久遮住 —— 屏上留着过期的那句话。 */
        const stale = this.S.snap.activeChildId === childId;
        this.S.staleChild = stale ? childId : null; this.S.switchErr = stale ? null : childId;
        this._renderKids();
      };
      /* 🔴 兜底两支都要挂,判据是代次不是 switching(#938 gate r1 ③):桥回 ok:true 但宿主没重设
           snapshot 时 .catch 根本不跑,而缓存那支不置 switching ⇒ 旧判据对它恒假 ⇒ 缓存永久无痕。
           成功的 snapshot 到达时 _consume 把代次 +1,在飞的 guard 全部失效 —— 由成功事件解除,不由计时器。
           guard 自己【一次性】:reject 留过痕后 15s 兜底不该再 mark 一遍,否则会把「痕被别处清掉」这类
           缺陷重新盖回去、让防回归用例恒绿(r1 实测 R1b 存活)。🔴 且代次失效【不等于】timer 消失
           (r2 ③):三处都要 clearTimeout —— 新尝试开始 / guard 触发后 / 成功 snapshot 到达,
           否则 150ms 连点重试会在 15 秒窗里堆一串待触发 closure。 */
      clearTimeout(this._switchTimer); const armed = (this._switchGen = (this._switchGen || 0) + 1);
      const guard = () => { clearTimeout(this._switchTimer); if (this._switchGen === armed) { this._switchGen++; mark(); } };
      if (!force && this.S.childCache[childId]) {
        // instant from cache; still ask the host for a fresh snapshot in the background
        s.activeChildId = childId; s.child = this.S.childCache[childId];
        this.S.advChild = childId; this.S.tkChild = childId;
        this._renderAll();
        /* PAR-SILENT B6(2026-08-25):原来是 `.catch(() => {})` —— 缓存先上屏(体验对)但刷新失败被吞掉,
           屏上零标记,家长把旧数据当最新。⚠️ 这支【不能】退回上一个孩子:屏上确实换人了,说「切换失败」是撒谎。 */
        this._bridgeCall('switchChild', { childId }).catch(guard); this._switchTimer = setTimeout(guard, 15000);
        return;
      }
      this.S.switching = true;
      this._renderKids();
      /* host answers by re-setting the snapshot attribute (contract §B method 1)
         PAR-SILENT B5(2026-08-25):原来失败与 15 秒兜底走【同一个无声复位】——屏幕回到点击前一个字不说,
         而其余数据仍是**上一个孩子的**。🔴 这比「什么都没发生」更坏:双孩子家长会把 A 的数据当成 B 的。
         reject 与 hang 是两条路径(catch / 计时器),现在都收进 guard;?hangswitch 是后一半的反例。 */
      this._bridgeCall('switchChild', { childId }).catch(guard); this._switchTimer = setTimeout(guard, 15000);
    }

    /* ═════════ rendering ═════════ */
    _renderAll() {
      if (!this.sr) return;
      this._renderGate();
      this._renderChrome();
      this._renderClockNote();
      this._renderKids();   // gate-aware itself: clears the child rail whenever a gate is showing
      if (this._gated() || this._error() || this._loading() || this._unbound()) return;
      this._renderOverview();
      this._famttPaint();                 // O4:待办块与概览同波重画
      this._renderTimetable();
      this._renderProgress();
      this._renderReports();
      this._renderMessages();
      this._renderAdvice();
      this._renderTickets();
    }

    /* O4 接线(规格 §三 3.4 / §九 单 5;契约 §四 键面 · §五 D1–D8)。判定全在 assets/pr-family-timetable.v1.js、
       本页零判据副本;两条承重理由(不先判键 / 取不到件为什么出 D8)在该件头注「宿主接线」段。 */
    _famttPaint() {
      const card = this.$('famttCard'), body = this.$('famttBody');
      if (!card || !body || !this.S.snap) return;
      if (this._famttFailed) { this._famttFail(); return; }
      if (!this._famttMod) { card.hidden = true; this._famttLoad(); return; }
      if (!this._famttCssed) { const st = document.createElement('style'); st.textContent = this._famttMod.CSS; this.sr.appendChild(st); this._famttCssed = true; }   // 样式跟着画它的人走,挂一次
      let shown;   // 渲染抛 = 读不出来那一类 ⇒ 同样落失败面,不留半张卡
      try { shown = this._famttMod.renderTodos(body, this.S.snap, { open: (t) => this._famttOpen(t) }); } catch (_) { this._famttFailed = true; this._famttFail(); return; }
      card.hidden = shown === 'absent' || shown === 0;
    }

    /* H1 取件钩子(CE-TO-VELO-FILE §11.3):三层形状逐层判,判不出回 null ⇒ 退回网络;与 src/shared/loader.js 的 inlineModule 同源。 */
    _famttInline() {
      const g = (typeof window !== 'undefined') ? window.__PR_INLINE__ : null, M = (g && typeof g === 'object') ? g.modules : null;
      if (!M || typeof M !== 'object' || Array.isArray(M)) return null;
      const m = Object.prototype.hasOwnProperty.call(M, FAMTT_BASE) ? M[FAMTT_BASE] : null;
      return (m && typeof m === 'object' && !Array.isArray(m)) ? m : null;
    }

    _famttLoad() {
      if (this._famttAsked) return; this._famttAsked = true;   // 在飞,别重复 import
      const inl = this._famttInline();
      if (inl) { this._famttMod = inl; this._famttPaint(); return; }
      import(PR_FAMTT_URL)
        .then((m) => { this._famttMod = m; if (this.sr) this._famttPaint(); })
        .catch(() => { this._famttFailed = true; if (this.sr) this._famttFail(); });
    }

    /* 失败提示只有一种构造,读 / 写失败只差留痕串(role=status ⇒ 留痕对读屏也成立);
       读失败面优先交给共享件画(文案与留痕住一处),件不在场时页里画同一句同一个留痕。 */
    _famttNote(box, trace, text) {
      const p = document.createElement('p');
      p.className = 'pr2-msg famtt-fail'; p.textContent = text || FAMTT_FAIL;
      p.setAttribute('role', 'status'); p.setAttribute('data-st', 'err'); p.setAttribute('data-famtt-trace', trace);
      box.appendChild(p);
    }

    _famttFail() {
      const card = this.$('famttCard'), body = this.$('famttBody');
      if (!card || !body) return;
      if (this._famttMod) this._famttMod.renderReadFail(body);
      else { body.textContent = ''; this._famttNote(body, FAMTT_TRACE); }
      card.hidden = false;
    }

    /* 行由宿主持有(共享件零模块级状态)⇒ 重画不清掉家长填了一半的行;初值取后端那份 schedule。 */
    _famttOpen(t) {
      const dlg = this.$('famttDlg');
      this._famttState = { todo: t, rows: (t.schedule || []).map((r) => ({ day: r.day, start: r.start })), sent: false, err: '' };
      this._famttRepaint();
      if (dlg && !dlg.open) dlg.showModal();
    }

    _famttRepaint() {
      const body = this.$('famttDlgBody'), st = this._famttState;
      if (!body || !st || !this._famttMod) return;
      const ttl = this.$('famttDlgTitle');
      if (ttl) ttl.textContent = '';                      // 重画先清:表外态整面不渲染,标题不能留着上一张单的名字
      this._famttMod.renderEditor(body, st.todo, st, {
        repaint: () => this._famttRepaint(), send: (t, sched) => this._famttSend(t, sched),
        title: ttl ? (text) => { ttl.textContent = text; } : undefined,   // MODAL-POLISH:标题进 sheet 头;坑位不在 ⇒ 不传,件里自己画回 sheet-b
      });
      if (st.err) this._famttNote(body, st.err === 'closed' ? 'famtt:save-closed' : 'famtt:save-failed', this._famttMod.saveCopy(st.err, st.todo));   // 勘误 v1.0.1 §一之四 两支(D9 / D10)
    }

    _famttSend(t, schedule) {
      const st = this._famttState;
      if (!st || st.inflight) return;                     // 在飞时不许再点(重复提交 = 后端两次状态迁移)
      st.inflight = true; st.err = '';
      this._bridgeCall('saveFamilyTimetable', { handoffId: t.handoffId, schedule }).then(
        () => { st.inflight = false; st.sent = true; this._famttRepaint(); },
        (e) => { st.inflight = false; st.err = this._famttMod.saveFace(e && (e.code || e.message)); this._famttRepaint(); });
    }

    _renderClockNote() {
      const n = this.$('clockNote');
      if (!n) return;
      n.textContent = CLOCK_HINT_COPY;
      n.hidden = !clockHintOn();
    }

    _renderGate() {
      const g = this.$('gate'), wrap = this.$('secWrap');
      if (this.S.denied) {
        g.innerHTML = gateCard('lock', 'Please sign in', esc(this.S.denied));
        g.hidden = false; wrap.hidden = true; return;
      }
      // A8: a load ERROR (host ok:false / exception) — distinct from unbound. Offer a refresh; never the
      // "not linked" copy (the parent's account may be perfectly fine — this is usually transient).
      if (this._error()) {
        g.innerHTML = gateCard('info', 'We couldn&rsquo;t load your family&rsquo;s space just now', 'This is usually temporary &mdash; please try again in a moment. Nothing is lost, and your child&rsquo;s lessons and reports are unaffected.', '<div style="margin-top:14px"><button class="pr2-btn primary" id="errRefresh">Try again</button></div>');
        g.hidden = false; wrap.hidden = true; return;
      }
      if (this._loading()) {
        g.innerHTML = gateCard('clock', 'Loading your family&rsquo;s space&hellip;', 'One moment while we bring in your child&rsquo;s lessons, progress and reports.');
        g.hidden = false; wrap.hidden = true; return;
      }
      if (this._unbound()) {
        if (this.S.snap.reason === 'ALL_CHILDREN_DEACTIVATED') {
          // PAR-DH1 (MJ-approved copy): all of the parent's children are deactivated → a clear, kind
          // message instead of the generic "not linked". Ticket button = 方案 a: a PUBLIC contact link
          // (mailto), zero backend change — the in-portal ticket form is behind this very gate, so a
          // deactivated (bound:false) parent can't reach it. 方案 b (in-portal ticket for this state) is
          // logged to Parent-Velo for evaluation.
          const tHref = supportMailto('Help with my Purple Ruler account');
          g.innerHTML = gateCard('info', 'Your child&rsquo;s lessons with Purple Ruler have ended', 'There are no active lessons linked to your account right now. If you think this is a mistake, or you would like to arrange new lessons, we are happy to help.', `<a class="pr2-btn primary" id="deactTicket" href="${tHref}" style="margin-top:14px"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-ticket"/></svg>Raise a ticket</a>`);
        } else {
          // 2026-08-05: this branch used to end in a BOLD-TEXT email address. Its sibling above (PAR-DH1) had a
          // tappable button, so one half of the same gate was actionable and the other half was not — on a phone
          // a bold string is not a contact route, it is something you have to copy by hand. Same mailto helper,
          // same 44px button target as every other CTA.
          const gHref = supportMailto('Help linking my Purple Ruler account');
          g.innerHTML = gateCard('info', 'We couldn&rsquo;t find a child linked to your account', `Your account isn&rsquo;t linked to a pupil record yet &mdash; the school or the Purple Ruler team may still be setting this up. If this doesn&rsquo;t change within a day, contact <b style="font-weight:500">${SUPPORT_EMAIL}</b> and we&rsquo;ll put it right.`, `<a class="pr2-btn primary" id="unboundContact" href="${gHref}" style="margin-top:14px"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-send"/></svg>Contact support</a>`);
          // 地址【仍然可见】+ 按钮可点,两者都要:按钮解决手机上点不动,可见地址解决「想抄下来 / 换台设备发信」。
          // 这里插的是常量【引用】不是第二个字面量,所以发布产物里 email 命中仍是 1,棘轮不受影响。
          // (先前一版只留按钮,把 :667 那条既有用例弄红了 —— 那条断言拦对了,是我丢了可用性。)
        }
        g.hidden = false; wrap.hidden = true; return;
      }
      // healthy: hide the gate AND drop its markup, so a stale gate (e.g. the A8 error card's Try again
      // button) can never linger in the shadow DOM behind the live dashboard.
      g.innerHTML = ''; g.hidden = true; wrap.hidden = false;
    }

    _renderChrome() {
      const blank = this._gated() || this._error() || this._loading() || this._unbound();
      const p = this.S.snap.parent || {};
      const kid = this._kid();
      // top bar names the CHILD being viewed + their REAL school. Never fabricate a school name
      // (kid.school is the only school field; empty → blank, same 'empty > fake' rule as no-fake-year).
      this.$('topSchool').textContent = (!blank && kid && kid.school) || '';
      this.$('topName').textContent = blank ? 'Parent portal' : ((kid && (kid.displayName || kid.firstName)) || p.displayName || 'Parent portal');
      const initials = (p.displayName || '').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
      this.$('avatar').textContent = blank || !initials ? '–' : initials;
      this.$('userNm').textContent = blank ? 'Parent' : (p.displayName || 'Parent');
      // account menu identity mirrors the topbar; "Account & login" shows only when the host supplies accountUrl (never an empty link)
      this.$('acctAv').textContent = blank || !initials ? '–' : initials;
      this.$('acctNm').textContent = blank ? 'Parent' : (p.displayName || 'Parent');
      this.$('acctRo').textContent = blank ? 'Parent / carer' : (p.email || 'Parent / carer');
      // Home → host homeUrl (safe fallback '/'); My account → host accountUrl, shown ONLY when supplied (else hidden, never a dead link)
      this.$('acctHome').setAttribute('href', (this.S.cfg && this.S.cfg.homeUrl) || '/');
      const acctUrl = this.S.cfg && this.S.cfg.accountUrl;
      this.$('acctAccount').hidden = !acctUrl;
      if (acctUrl) this.$('acctAccount').setAttribute('href', acctUrl);
      const tl = this.S.snap.termLabel;   // P5:有值才显示,判不出就不显示(判据见 spec.js「P5」)
      const ts = termShort(tl);   // 显隐跟【短版结果】走,不跟原值走(原值合法≠形状合法)
      this.$('termLabel').textContent = ts; this.$('termPill').hidden = !ts;
      // real data is live now (#76): don't just hide the sample badge — clear its text too, so a
      // shadow-DOM text walk finds no residual "Sample data" leaking through on real snapshots.
      const showMock = this.S.sample && !this.S.cfg.authed;
      this.$('mockBadge').hidden = !showMock;
      this.$('mockBadge').textContent = showMock ? 'Sample data' : '';
      this.$('footNote').textContent = this.S.sample ? 'sample data' : '';
      // PAR-B4 (2026-08-05): greet the PARENT — this page is theirs. Superseded UAT PAR-04, which greeted the
      // CHILD on the premise "the parent's name isn't always available". That premise was refuted: parent.displayName
      // is a header-contract field, normalised below, and this same render already prints it (#userNm / #acctNm).
      // PAR-04's actual intent — never show a bare "Welcome" — is kept by the 3-step fallback: parent → child → Welcome.
      // Same time-of-day thresholds (<12 / <18) + serif style as the student page; "Welcome" only while gated/loading.
      const hr = new Date().getHours();
      const partOfDay = hr < 12 ? 'Good morning' : (hr < 18 ? 'Good afternoon' : 'Good evening');
      const parentFirst = (!blank && p) ? String(p.displayName || '').trim().split(/\s+/)[0] : '';
      const childFirst = (!blank && kid) ? (kid.firstName || '') : '';
      const greetName = parentFirst || childFirst;
      this.$('greeting').innerHTML = blank ? 'Welcome' : `${partOfDay}${greetName ? `, <em>${esc(greetName)}</em>` : ''}`;
      const eyebrow = (!blank && kid && kid.school) ? ` &middot; ${esc(kid.school)}` : '';
      this.$('ovEyebrow').innerHTML = 'Parent home' + eyebrow;
      ['ttEyebrow', 'prEyebrow', 'repEyebrow'].forEach((id) => { this.$(id).innerHTML = 'Your child' + eyebrow; });
      ['msgEyebrow', 'advEyebrow', 'tkEyebrow'].forEach((id) => { this.$(id).innerHTML = 'You &amp; the school' + eyebrow; });
      if (kid) {
        this.sr.querySelectorAll('.kidname').forEach((el) => { el.textContent = kid.firstName || 'your child'; });
        // programme now lives in the 6-KPI strip (golden restore); masthead sub reads warm, not a data line
        this.$('ovSub').innerHTML = `<span class="kidname">${esc(kid.firstName || 'your child')}</span> &mdash; here&rsquo;s what matters today`;
      }
      const rep = this.S.snap.child.reports.items;
      /* CT-016 v1.3 更正 C / F:`reports` 与 `adviceUpdates` 各有【两个】消费点 —— 区列表 + 这颗导航红点。
         只钉列表那处,读失败时红点会【静默熄灭】,家长连点进去看一眼的理由都没有,而全部用例照绿。
         ⇒ 码在场 ⇒ 红点【亮】(有事要看),而不是按 isNew / 未读算。 */
      const rf = this.S.snap.readFailures;
      this.$('repDot').hidden = blank || !(rfHit(rf, 'REPORTS_READ_FAILED') || rep.some((r) => r.isNew));
      // Share-an-update nav dot: a team reply the parent hasn't seen yet (repliedAt present + not locally read).
      const read = this._getReadSet();
      this.$('advDot').hidden = blank || !(rfHit(rf, 'ADVICE_READ_FAILED')
        || this.S.snap.child.adviceUpdates.some((u) => this._isReplyUnread(u, read)));
      const other = blank ? [] : rfOther(rf);
      this.$('rfOther').hidden = !other.length;
      this.$('rfOther').innerHTML = other.map((c) => rfCard(c)).join('');
    }

    _renderKids() {
      const s = this.S.snap;
      const host = this.$('kids');
      const ok = !this._gated() && !this._error() && !this._loading() && !this._unbound() && s.children.length > 0;
      this.$('kidsLabel').hidden = !ok;
      this._renderKidNote(ok);
      if (!ok) { host.innerHTML = ''; return; }
      const ini = (k) => ((k.firstName ? k.firstName[0] : '') + ((k.displayName || '').trim().split(/\s+/).pop() || ' ')[0]).toUpperCase();
      // one child → a static info card so the parent still sees their child in the rail (no switch).
      // Students CMS carries no year field, so never render a "Year" — just name + school.
      if (s.children.length === 1) {
        const k = s.children[0];
        host.innerHTML = `<div class="kid kid-static">
          <span class="kav">${esc(ini(k))}</span>
          <span class="kb"><span class="kn">${esc(k.displayName || k.firstName)}</span>${k.school ? `<br><span class="ky">${esc(k.school)}</span>` : ''}</span>
        </div>`;
        return;
      }
      // two or more → the switcher. Subtitle = the child's REAL school (same as the single-child card);
      // never programme.label or an empty yearGroup masquerading as a school.
      host.innerHTML = s.children.map((k) => {
        return `<button class="kid${this.S.switching ? ' busy' : ''}" data-kid="${esc(k.childId)}" aria-pressed="${String(k.childId === s.activeChildId)}">
          <span class="kav">${esc(ini(k))}</span>
          <span class="kb"><span class="kn">${esc(k.displayName || k.firstName)}</span>${k.school ? `<br><span class="ky">${esc(k.school)}</span>` : ''}</span>
        </button>`;
      }).join('');
    }

    /* PAR-SILENT 族③(2026-08-25)的两条痕。分开写是因为它们说的是**两件不同的事**:
         switchErr → 没切成,你看的还是上一个孩子(点名【现在屏幕上是谁】——「切换失败」四个字
                     不告诉家长他正在看谁的数据,而那正是这个缺陷造成的伤害)
         staleChild → 切成了但这份可能不是最新。两条常驻到下一次成功 snapshot(见 _consume),没有计时器。 */
    _renderKidNote(ok) {
      const note = this.$('kidNote');
      if (!note) return;
      const s = this.S.snap;
      const nameOf = (id) => {
        const k = s.children.find((x) => x.childId === id);
        return k ? (k.firstName || k.displayName || 'that child') : 'that child';
      };
      const id = this.S.switchErr || this.S.staleChild;
      if (!ok || !id) { note.hidden = true; note.innerHTML = ''; return; }
      note.hidden = false;
      note.innerHTML = (this.S.switchErr
        ? `We couldn&rsquo;t switch to <b>${esc(nameOf(id))}</b> just now &mdash; you are `
          + `<b>still showing ${esc(nameOf(s.activeChildId))}</b>&rsquo;s information.`
        : `This <b>may not be up to date</b> &mdash; we showed you <b>${esc(nameOf(id))}</b>&rsquo;s `
          + `saved information because we couldn&rsquo;t reach the server just now.`)
        + `<br><button type="button" id="kidRetry" data-kid-retry="${esc(id)}">Try again</button>`;
    }

    _renderOverview() {
      const ov = this.S.snap.child.overview;
      const kid = this._kid();
      const first = kid ? kid.firstName : 'your child';
      // PAR-ADDSUBJ: rendered here (not via the .kidname sweep) because that sweep only runs `if (kid)` —
      // with no resolvable child it would leave the PREVIOUS child's name sitting in the card. `first`
      // already carries the "your child" fallback, so this path is correct in both cases.
      this.$('addSubjBody').textContent =
        `${first}’s school can arrange an extra subject — tell us what you’d like and we’ll take it from there.`;
      const items = this.S.snap.child.reports.items;
      const r0 = items[0];
      /* PAR-SILENT-ABSENCE C 组(spec `docs/SPEC-par-silent-absence-c-2026-09-16.md`):本区四位原只有「有/没有」两态,读不到时屏上说「还没有」⇒ 家长认定学校没写。CT-016 v1.3 §三先判码;第三态 = 在册 N 份而 items 空,与 `:3031` 同源。 */
      const rfs = this.S.snap.readFailures, repFail = rfHit(rfs, 'REPORTS_READ_FAILED'), advFail = rfHit(rfs, 'ADVICE_READ_FAILED');
      const rTot = this.S.snap.child.reports.totalCount, repShort = !repFail && !r0 && typeof rTot === 'number' && rTot > 0;

      // ── KPI strip (golden 6): Programme · Attendance · Latest rating · Next · Start · End ──
      const nl = ov.nextLesson;
      const nextVal = nl ? `${nl.dateStr ? dayShort(nl.dateStr) + ' ' : ''}${nl.timeStr || ''}`.trim() : '';
      const nextSub = nl ? [nl.subject, nl.tutor].filter(Boolean).join(' · ') : 'No lesson booked yet';
      /* 🔴 出勤目标线刻意不存在(P4,08-11 批删):量法/实测数/回归判据见 spec.js「P4: 出勤目标线已删」。 */
      /* CT-016 v1.3:`ATTENDANCE_READ_FAILED` 在场 ⇒ 这一格不许出数字、也不许出 `—`。
         `—` 会被家长读成「学校还没记」这个事实判断,而真相是我们没读到。 */
      const attFail = rfHit(this.S.snap.readFailures, 'ATTENDANCE_READ_FAILED');
      const attSt = (attFail || ov.attendancePct == null) ? null : attBand(ov.attendancePct);
      const ATT_WORD = Object.assign(Object.create(null), { 'att-high': 'Excellent', 'att-watch': 'Good', 'att-risk': 'Needs attention' });
      const prog = ov.programme || {};
      const cat = (prog.cat ? String(prog.cat) : '').toLowerCase();
      progFpCheck(prog.fp);
      // PAR-PROG: show EVERY value, each with its own badge and its own gloss. The single-item fallback is
      // the pre-PAR-PROG backend (items absent) — not "no programme", which is items:[] and renders "—".
      const pItems = (prog.items && prog.items.length) ? prog.items
        : (prog.label ? [{ label: prog.label, tooltip: '', cat }] : []);
      // attendance sub: band word only. 目标线已于 P4 删除(见上方疤注释)——
      // 这里【永远】不显示 target,即使快照里带着那个键也不读(有回归用例钉住)。
      const attSub = attFail
        ? '<span style="color:var(--pr2-ink-500)">A problem on our side &mdash; not 0%.</span>'
        : (attSt ? `<span class="attw" data-st="${esc(attSt)}">${ATT_WORD[attSt]}</span>` : '&nbsp;');
      // KPI inline viz — chunky bar for attendance (§12 signal colour).
      // PAR-B2 (2026-08-05): the "Latest lesson rating" cell and its 5-seg meter are GONE — see the strip below.
      const attBar = (attFail || ov.attendancePct == null) ? '' :
        `<div class="kpi-bar" data-st="${esc(attSt)}" aria-hidden="true"><i class="f" style="width:${Math.max(0, Math.min(100, ov.attendancePct))}%"></i></div>`;
      this.$('kpis').innerHTML = `
        <div class="pr2-kpi prel"><div class="lab">Programme</div>
          <div class="val prog">${pItems.length ? pItems.map((it) => `<span class="pi"${it.tooltip ? ` tabindex="0" data-gl="${esc(it.tooltip)}" aria-label="${esc(it.label)} — ${esc(it.tooltip)}"` : ''}>${it.cat ? `<span class="pr2-cat ${esc(it.cat)}">${esc(it.cat.toUpperCase())}</span>` : ''}<b>${esc(it.label)}</b></span>`).join('') : '<b>—</b>'}</div>
          <div class="sub">${esc(prog.subjectsLabel || '')}</div><div class="pgl" hidden></div></div>
        <div class="pr2-kpi"><div class="lab">Attendance, term</div>
          <div class="val">${attFail ? '<b style="font-size:15px">Couldn&rsquo;t load</b>' : (ov.attendancePct == null ? '<b>—</b>' : `<b>${esc(ov.attendancePct)}</b><span>%</span>`)}</div>
          ${attBar}
          <div class="sub">${attSub}</div></div>
        <!-- PAR-B2 (2026-08-05): "Latest lesson rating" cell removed — it was STRUCTURALLY unfillable, not just empty
             for this pupil. Its only source is parentPortal.web.js latestRating = latestRated.overallGrade — a LETTER
             grade — and the adapter's ratingToNumber deliberately maps letters to null (so unrated never reads "0/5").
             So a "/ 5" numeric cell could never show a number for anyone. Same call the School line already made:
             shapers.js SCH-LR2 proved participation/overallGrade/academicPerformance are blank in production and the
             keys were dropped. A permanently-"—" cell is worse than no cell: it reads as missing data, not as N/A.
             If a real 1–5 rating source ever ships, restore this as a NEW cell against that source — do not resurrect
             overallGrade. Strip is 5 cells now; .kpis-row grid was retuned to match (see §KPI grid). -->
        <div class="pr2-kpi"><div class="lab">Next lesson</div>
          <div class="val"><b style="font:500 17px var(--pr2-mono)">${esc(nextVal || '—')}</b></div>
          <div class="sub">${esc(nextSub)}</div></div>
        <div class="pr2-kpi"><div class="lab">Start date</div>
          <div class="val"><b style="font:500 17px var(--pr2-mono)">${esc(ov.startDateStr || '—')}</b></div>
          <div class="sub">&nbsp;</div></div>
        <div class="pr2-kpi"><div class="lab">End date</div>
          <div class="val"><b style="font:500 17px var(--pr2-mono)">${ov.endDateStr ? esc(ov.endDateStr) : 'Not set'}</b></div>
          <div class="sub">${ov.endDateStr ? '&nbsp;' : 'ongoing'}</div></div>`;
      /* 🔴 PAR-GLSHOW(#1080 gate r1 ①):`.pgl` 就在上面这段 innerHTML 里 —— 整页重渲染
         (字体加载 / _renderAll 每 30s)把它连同芯片【整块重建】,新造的那个天生 hidden。
         这条路径【不经过 glShow】,坐标判定够不着它:家长手没动,气泡照样没。
         ⇒ 开态存在【实例】上(DOM 会被换,实例不会),重建后按它恢复;
            若新树里已没有同一条释义(换了孩子 / 后端改了数据),就不恢复并把状态一并作废。 */
      if (this._gl && this._gl.kid === this.S.snap.activeChildId) {
        /* 🔴 身份要绑【孩子 id + 芯片键】两者(#1080 gate r2 ①):只用释义文本是【只绑了一头】——
           两个孩子可以有同一条释义(harness 里 Ava 与 Leo 都有 One-to-one tuition alongside school),
           切孩子后 alive 照样通过,气泡被"带"过去:家长从没在那个孩子的页面上打开过它。 */
        const gb = this.$('kpis').querySelector('.pgl');
        const alive = [].slice.call(this.$('kpis').querySelectorAll('.pi[data-gl]')).some((el) => el.getAttribute('data-gl') === this._gl.text);
        if (gb && alive) { gb.textContent = this._gl.text; gb.hidden = false; } else this._gl = null;
      } else this._gl = null;

      // ── Quick cards → live data preview (progress bands · latest text · ticket state) ──
      /* C5:与主卡 `_renderProgress` 同序同条件 —— 先判第三态;药丸只在 available ∧ 有科目时出,
         「还没测够」带着科目也只出笼统句。痕落快卡自己的节点:主卡那条痕由另一个渲染段写,
         借它 = 快卡降级能不能被看见,寄生在别人有没有被调用上。 */
      const are = this.S.snap.child.are || {}, qp = this.$('qProg');
      const areSubs = Array.isArray(are.subjects) ? are.subjects : [];
      if (are.status === 'unavailable') qp.setAttribute('data-degraded', 'are:' + (are.unavailableReason || 'unknown'));
      else qp.removeAttribute('data-degraded');
      qp.innerHTML = are.status === 'unavailable'
        ? '<span class="ql">We couldn&rsquo;t load your child&rsquo;s progress just now.</span>'
        : are.status === 'available' && areSubs.length
          ? areSubs.slice(0, 2).map((s) => `<span class="qrow"><span class="qk">${esc(s.subject)}</span>${bandPill(s.band)}</span>`).join('')
          : `<span class="ql">Where ${esc(first)} is against year-group expectations.</span>`;

      /* CT-006:快卡是第二个消费点,三态要在这里【各写一遍】。工单那次 gate 逐轮才抓干净
         三个出口(列表→快卡→需留意区),因为每个出口都要自己判一次。 */
      const mgBase = this.S.snap.messages;              // null = 读失败
      const m0 = mgBase && mgBase[0];
      this.$('qTexts').innerHTML = m0
        ? `<span class="qlead">${esc(m0.title || 'Latest text')}</span><span class="qsub">${esc(m0.ageLabel)}</span>`
        : !mgBase
          ? `<span class="ql" data-mgfail="1">We couldn&rsquo;t load your texts just now &mdash; open Texts to try again.</span>`
          /* 截断空 / 全部坏行 —— 与真空必须是两句话(r1 ①:三态在【每个】消费点各判一次)。 */
          : (mgBase.truncated || !mgBase.sourceEmpty)
            ? `<span class="ql" data-mgcut="1">We couldn&rsquo;t show your texts just now &mdash; open Texts to try again.</span>`
            : `<span class="ql">What we text you, and the number we send it to.</span>`;

      const tkBase = Array.isArray(this.S.snap.tickets) ? this.S.snap.tickets : null;
      /* gate r1 ①:读失败(键缺失 ⇒ null)时快卡曾显示「Raise a question and track the answer.」
         —— 与「你没有单」同形。失败要说出来。 */
      const tkFailed = tkBase === null;
      const tkAll = tkMerge(this.S.localTickets, tkBase);
      /* PAR-TKT1:原本是 `statusKey !== 'resolved'`,与列表那边的 tkClosed() 口径不一致
         —— 'complete' 的单在这里算 open、在列表里算已关闭,同一张单两个数。统一走 tkClosed。 */
      const tkOpen = tkAll.filter((t) => !tkClosed(t.statusKey)).length;
      const tk0 = tkAll[0];
      this.$('qTix').innerHTML = tkAll.length
        ? `<span class="qtix"><span class="qlead"><b>${tkOpen}</b> open</span>${tk0 ? `<span class="pr2-pill" data-st="${esc(ticketSt(tk0.statusKey))}">${esc(tkLabel(tk0))}</span>` : ''}</span>`
        : tkFailed
          ? `<span class="ql" data-tkfail="1">We couldn&rsquo;t load your tickets just now &mdash; open Tickets to try again.</span>`
          : `<span class="ql">Raise a question and track the answer.</span>`;

      // ── This week's timetable (flat list, view only, no join) — golden restore ──
      const now = correctedNow();            // :2981 概览判时(P4)
      const todayK = dKey(now);
      const days = this.S.snap.child.timetable.days || [];
      const weekRows = [];
      days.forEach((d) => {
        const isToday = d.dateStr === todayK;
        (d.lessons || []).forEach((l) => {
          const live = isToday && isLive(l, d.dateStr, now);
          const dayLabel = isToday ? '' : (d.dayName || dayShort(d.dateStr));
          weekRows.push(`<div class="lrow"><span class="tm">${esc(l.startTimeStr || '')}</span>
            <div class="who"><div class="s">${esc(l.subject)}${l.tutor ? ' &middot; ' + esc(l.tutor) : ''}</div>${dayLabel ? `<div class="t">${esc(dayLabel)}</div>` : ''}${live ? '<span class="pr2-status" data-st="lesson-live" style="margin-top:3px"><i></i>Live now</span>' : ''}</div>${isToday ? '<span class="pr2-pill ghost">Today</span>' : ''}</div>`);
        });
      });
      this.$('ovWeekRows').innerHTML = weekRows.length ? weekRows.join('') : `<div class="ov-none">No lessons booked this week.</div>`;

      // ── Needs your attention (derived from snapshot; calm empty when nothing) ──
      const attn = [];
      if (r0 && r0.isNew) attn.push(`<div class="ov-arow">
        <svg class="pr2-icon"><use href="#i-file"/></svg>
        <div class="ab"><div class="at">New half-termly report for ${esc(first)}</div>
          <div class="am">${esc((r0.halfTermLabel || '').split(' · ')[0])} · <a data-report="${esc(r0.reportId)}" style="cursor:pointer">Read it &rarr;</a></div></div>
        <span class="pr2-pill" data-st="new">New</span></div>`);
      /* C2:读失败/在册未取到在【注意力区】占一行,与下面 tickets 那行同形。药丸 `data-st` 照抄 `ticket-open` 取的是它的【视觉语域】(中性剪影)而非域名词 —— 落 `failed` 会把读失败塞进 CT-006 §2.2 的「负面」语域,而读不到不是坏结果。
         两种失败态共用同一个 `<a data-goto="reports">`,不新增第二个可点元素(spec §1.1 F7)。 */
      if (repFail || repShort) {
        attn.push(`<div class="ov-arow">
          <svg class="pr2-icon"><use href="#i-info"/></svg>
          <div class="ab"><div class="at">We couldn&rsquo;t ${repFail ? 'load' : 'show'} your reports</div>
            <div class="am">${repFail ? 'This is a problem on our side, not a sign there are none'
    : `There ${rTot === 1 ? 'is' : 'are'} ${rTot} on record, but none could be loaded`} &middot; <a data-goto="reports" style="cursor:pointer">Open Reports &rarr;</a></div></div>
          <span class="pr2-pill" data-st="ticket-open">Unavailable</span></div>`);
      }
      /* 🔴 gate r2 ①:这里原本 `: []` —— 读失败被静默降级成「零条要留意的单」,于是下面那句
         「You're all caught up」照常出现。快卡改了而这一区漏了,是同一个 fail-open 的两个出口。
         读不到 ≠ 没有;失败要在【注意力区】占一行,因为这一区正是家长扫一眼判断"有没有事"的地方。 */
      if (this.S.snap.tickets === null) {
        attn.push(`<div class="ov-arow">
          <svg class="pr2-icon"><use href="#i-info"/></svg>
          <div class="ab"><div class="at">We couldn&rsquo;t load your tickets</div>
            <div class="am">This is a problem on our side, not a sign you have none &middot; <a data-goto="tickets" style="cursor:pointer">Open Tickets &rarr;</a></div></div>
          <span class="pr2-pill" data-st="ticket-open">Unavailable</span></div>`);
      }
      const snapTickets = Array.isArray(this.S.snap.tickets) ? this.S.snap.tickets : [];
      snapTickets.filter((t) => ['in_progress', 'pending_close'].includes(String(t.statusKey || '').toLowerCase())).slice(0, 2).forEach((t) => {
        attn.push(`<div class="ov-arow">
          <svg class="pr2-icon"><use href="#i-ticket"/></svg>
          <div class="ab"><div class="at">${t.statusKey === 'pending_close' ? 'We&rsquo;re about to close your ticket' : 'Your ticket is being handled'} <span class="pr2-mono" style="font-size:11.5px">${esc(t.ref || t.ticketId || '')}</span></div>
            <div class="am">${esc(t.subject || '')} · <a data-goto="tickets" style="cursor:pointer">View ticket &rarr;</a></div></div>
          <span class="pr2-pill" data-st="${ticketSt(t.statusKey)}">${esc(tkLabel(t))}</span></div>`);
      });
      this.$('attnCount').textContent = attn.length ? String(attn.length) : '';
      this.$('attnRows').innerHTML = attn.length ? attn.join('')
        : `<div class="pr2-empty ov-empty"><svg class="pr2-icon"><use href="#i-check"/></svg><p>You&rsquo;re all caught up — nothing needs your attention right now.</p></div>`;

      // ── Latest report card (serif quote if the snapshot carries one, else provenance) ──
      this.$('latestRep').innerHTML = repFail
        ? `<div class="meta" style="padding:6px 0 10px"><b>We couldn&rsquo;t load your reports just now</b><br>This is a problem on our side, not a sign there are none. Open Reports to try again.</div>`
        : r0
        ? `<div class="lr-head"><span class="lr-term">${esc(r0.halfTermLabel || 'Latest')}</span>${r0.isNew ? '<span class="pr2-pill" data-st="new">New</span>' : ''}</div>
           ${r0.summary ? `<p class="ov-quote">${esc(r0.summary)}</p>` : ''}
           <div class="lr-facts">${bandPill(r0.overallBand)}${r0.attendancePct != null ? `<span class="lr-att"><span class="pr2-att" data-st="${esc(attBand(r0.attendancePct))}"><i></i>${esc(r0.attendancePct)}%</span> attendance</span>` : ''}</div>
           <div class="meta" style="margin:10px 0 12px">Written from every lesson · checked by the Purple Ruler team</div>
           <button class="pr2-btn ghost sm" data-report="${esc(r0.reportId)}"><svg class="pr2-icon" style="width:13px;height:13px"><use href="#i-eye"/></svg>Read the full report</button>`
        : repShort
        ? `<div class="meta" style="padding:6px 0 10px"><b>We couldn&rsquo;t show your reports just now.</b><br>There ${rTot === 1 ? 'is' : 'are'} <span class="pr2-mono">${rTot}</span> on record, but none could be loaded. Try again in a moment.</div>`
        : `<div class="meta" style="padding:6px 0 10px">No reports yet — the first half-termly report lands after a few weeks of lessons, and we&rsquo;ll text you a link.</div>`;

      // ── Your updates reach the tutors ──
      const a0 = this.S.snap.child.adviceUpdates[0];
      this.$('ackBody').innerHTML = advFail
        ? `<p style="margin:0 0 12px;font-size:12.5px;line-height:1.65;color:var(--pr2-ink-700)">${ADV_FAIL_MSG}</p>`
        : a0
        ? `<p style="margin:0 0 12px;font-size:12.5px;line-height:1.65;color:var(--pr2-ink-700)">Recent: <b style="font-weight:600">${esc(UPDATE_TYPE_LABEL[a0.updateType] || 'Update')}</b> shared <span class="pr2-mono">${esc(a0.submittedAtStr || '')}</span> — ${esc(a0.status === 'received' ? 'received and applied by the teaching team' : a0.status || 'received')}.</p>`
        : `<p style="margin:0 0 12px;font-size:12.5px;line-height:1.65;color:var(--pr2-ink-700)">Anything you share goes straight to the tutors who teach your child — and you&rsquo;ll see it acknowledged here.</p>`;
    }

    _renderTimetable() {
      const now = correctedNow();            // :3058 课表判时(P4)
      const todayK = dKey(now);
      const host = this.$('ttGrid');

      // ── which month is on screen: null = current month; else a 'YYYY-MM-01' key (paged via getParentSchedule monthStart) ──
      const curKey = monthKeyOf(now);
      const dispKey = this.S.monthStart || curKey;
      const isCurrent = dispKey === curKey;

      // lazy-load the displayed month (guarded so the 30s tick / re-renders never re-fetch a month already in flight)
      let sessions = this._monthCache[dispKey], loading = false;
      /* 🔴 #1363 P3:失败可见性【不挂】「缓存空不空」。原来 errored 只在 `if (!sessions)` 块里才有机会
         为真 ⇒ 缓存里躺着上一代的东西时,30 秒失败之后屏上一个字都不说(实测:样张 31 节顶着、占位为
         null)。缓存非空不等于这一次取数成功。 */
      const errored = this._monthErr === dispKey;
      if (!sessions && !errored) {
        if (this._monthLoading === dispKey) loading = true;
        else if (this.S.sec === 'timetable') { this._fetchMonth(dispKey); loading = true; }   // fetch only when the tab is active (no prefetch on load)
        else loading = true;                                                                    // hidden tab → placeholder now; fetch fires on navigation
      }

      // chrome: lock tag + month label (+ past/upcoming) + This-month disabled when current
      const first = parseLocal(dispKey, '00:00');
      const rel = isCurrent ? '' : (dispKey < curKey ? ' &middot; <span class="rel">past</span>' : ' &middot; <span class="rel">upcoming</span>');
      this.$('ttMeta').innerHTML = `<svg class="pr2-icon"><use href="#i-lock"/></svg>View only`;
      this.$('monthMeta').innerHTML = `${MON_FULL[first.getMonth()]} ${first.getFullYear()}${rel}`;
      const mnThis = this.$('mnThis'); if (mnThis) mnThis.disabled = isCurrent;
      this.$('ttSub').innerHTML = `Lesson times and tutors &middot; parents view, pupils join`;

      // loading / error take over the grid host (never flash blank)
      if (loading) { host.innerHTML = `<div class="ttload">Loading ${isCurrent ? 'this month' : esc(MON_FULL[first.getMonth()])}&hellip;</div>`; return; }
      if (errored) { host.innerHTML = `<div class="ttload">Couldn&rsquo;t load this month. <button type="button" class="pr2-btn ghost sm" data-mn="retry">Try again</button></div>`; return; }

      sessions = Array.isArray(sessions) ? sessions : [];
      const total = sessions.length;
      // lessons on one date, time-sorted (view only — no join)
      const on = (ds) => sessions.filter((l) => l && l.dateStr === ds).sort((a, b) => String(a.startTimeStr || '').localeCompare(String(b.startTimeStr || '')));
      const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();

      // ≥768 → month calendar; below → agenda. Render only the active view (node budget); the mq
      // listener (in _wire) re-renders on a breakpoint cross.
      const wide = (this._mqMonth || (this._mqMonth = window.matchMedia('(min-width:768px)'))).matches;

      if (wide) {
        // 7-col Mon–Sun matrix covering the whole month; leading/trailing spillover cells are date-only.
        const firstWd = (first.getDay() + 6) % 7;                 // 0=Mon
        const gridStart = new Date(first); gridStart.setDate(1 - firstWd);
        const cellCount = Math.ceil((firstWd + daysInMonth) / 7) * 7;
        let cal = `<div class="mcal"><div class="mcal-h">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w, i) => `<span class="${i > 4 ? 'we' : ''}">${w}</span>`).join('')}</div><div class="mcal-b">`;
        for (let i = 0; i < cellCount; i++) {
          const d = new Date(gridStart); d.setDate(gridStart.getDate() + i);
          const ds = dKey(d);
          const inMonth = d.getMonth() === first.getMonth();
          const we = d.getDay() === 0 || d.getDay() === 6;
          const today = ds === todayK;
          // PAR-B1 (2026-08-05): only THIS month is fetched, so a spillover cell genuinely has no lesson data —
          // it is NOT the same as "this day has no lessons". Greying alone (.oob) could not carry that distinction:
          // an empty grey cell and an empty in-month cell looked identical, so the calendar actively asserted
          // "nothing on" for days that do have lessons. Fix = label the month on spillover cells (+ an explicit
          // aria-label / title), so an absent chip reads as "not part of this month" rather than "free".
          // Deliberately NOT fetching the neighbouring months here — that is a separate enhancement ticket.
          const ls = inMonth ? on(ds) : [];
          const oobMon = inMonth ? '' : MON_ABBR[d.getMonth()];
          cal += `<div class="mcell${we ? ' we' : ''}${inMonth ? '' : ' oob'}${today ? ' today' : ''}"`
            + `${inMonth ? '' : ` title="${esc(oobMon)} — not part of this month" aria-label="${d.getDate()} ${esc(oobMon)}, outside this month; lessons are not shown"`}>`
            + `<span class="dn">${d.getDate()}${inMonth ? '' : ` <span class="mo">${esc(oobMon)}</span>`}</span>`
            + ls.map((l) => `<div class="mchip"><span class="mt">${esc(l.startTimeStr || '')}</span> <span class="ms">${esc(l.subject)}</span>${l.tutor ? `<div class="mtu">${esc(l.tutor)}</div>` : ''}</div>`).join('')
            + `</div>`;
        }
        cal += `</div>${total === 0 ? '<div class="mcal-note">No lessons scheduled this month.</div>' : ''}</div>`;
        host.innerHTML = cal;
        return;
      }

      // agenda: only in-month days that have lessons, chronological (empty days omitted — never "no lesson" per day)
      const rows = [];
      for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(first.getFullYear(), first.getMonth(), day);
        const ds = dKey(d); const ls = on(ds);
        if (!ls.length) continue;
        const today = ds === todayK;
        rows.push(`<div class="mag-day"><div class="mag-h${today ? ' today' : ''}">${DAY_SHORT[d.getDay()]} <span class="dn">${d.getDate()} ${MON_ABBR[d.getMonth()]}</span>${today ? ' &middot; today' : ''}</div>`
          + ls.map((l) => `<div class="lrow"><span class="tm">${esc(l.startTimeStr || '')}</span><div class="who"><div class="s">${esc(l.subject)}${l.tutor ? ` &middot; ${esc(l.tutor)}` : ''}</div></div></div>`).join('')
          + `</div>`);
      }
      host.innerHTML = `<div class="magenda">${rows.length ? rows.join('') : '<div class="mag-empty">No lessons scheduled this month.</div>'}</div>`;
    }

    /* Timetable month nav. `target` = a 'YYYY-MM-01' key (or the current month). A month not yet
       cached is fetched over the bridge (getParentSchedule({childId, monthStart})) and cached by
       'YYYY-MM-01'. NOTE: there is deliberately NO prefetch on load — the fetch fires only while the
       timetable tab is active (see the guard in _renderTimetable). The old comment here claimed a
       first-render prefetch that the code never did (#1363 §八). */
    _loadMonth(target) {
      const cur = monthKeyOf(correctedNow());  // :3152 月导航当前月(P4)
      const key = target || cur;
      this.S.monthStart = (key === cur) ? null : key;   // null = current month
      /* 🔴 #1388 Q1:重试要【真重取】。只清失败标记不够 —— 缓存里躺着的上一次数据会让
         _renderTimetable 判「已经有了、不用取」⇒ 点 Try again 零新请求、屏上直接回到旧课表。
         删缓存挂在「这个月真的失败过」里面,所以健康月翻回来照旧直接上屏、不重取。 */
      if (this._monthErr === key) { this._monthErr = null; delete this._monthCache[key]; }
      this._renderTimetable();                           // renders from cache, or lazily kicks off _fetchMonth
    }

    _fetchMonth(target) {
      this._monthLoading = target;
      /* 🔴 #1363 P1:回包落缓存【之前】必须核「这条调用是哪一代、哪个来源发出的」。
         首帧 `IS_MOCK` 还是真(宿主要等 getMember 才下发 pr-config),mock 支挂着一个 320ms 的 promise;
         等它回来时 snapshot 早已清过缓存、真回包也可能已经落账 —— 无条件写就把 22 节真课表盖成 31 节
         样张,而此刻 `IS_MOCK`/`S.sample` 都已是「已认证」值 ⇒ 屏上零痕,家长看到虚构课时。
         `.catch` 同样要核:否则旧一代的失败会记在新一代头上,新一代永远显示失败句。 */
      const g = this._dataGen, m = this.IS_MOCK, stale = () => g !== this._dataGen || m !== this.IS_MOCK;
      this._api.getParentSchedule({ childId: this.S.snap.activeChildId, monthStart: target })
        .then((res) => {
          if (stale()) return;   // 迟到副本只确认不结算
          /* 🔴 #1388 Q4:后端说 ok:true 但 sessions 判不出(键缺失 / 不是数组)⇒ 按【取数失败】处理。
             原来兜底成 `[]` 再无条件写缓存 ⇒ 屏上出 “No lessons scheduled this month.”,把「读不出来」
             说成「确实没课」,家长会据此安排接送。月课表是只读展示面:错报「没课」代价明显更大,
             而多一句「加载不出来 + 再试一次」只是让人再点一下 ⇒ fail-closed 往失败那侧倒。
             空数组是【合法】的「这个月确实没课」,照旧落缓存、照旧出空态文案。 */
          if (!res || !Array.isArray(res.sessions)) {   // 既有缓存保持原样,不许被覆写成空
            this._monthErr = target;
            if (this._monthLoading === target) this._monthLoading = null;
            this._renderTimetable(); return;
          }
          const arr = res.sessions;
          this._monthCache[target] = arr;
          // server floors monthStart to the 1st → also key by the canonical range start it returns
          const rs = res && res.rangeStartDateStr ? parseLocal(res.rangeStartDateStr, '00:00') : null;
          if (rs && !isNaN(rs)) this._monthCache[monthKeyOf(rs)] = arr;
          if (this._monthLoading === target) this._monthLoading = null;
          this._renderTimetable();
        })
        .catch(() => {
          if (stale()) return;   // 旧一代的失败不记在新一代头上
          this._monthErr = target;
          if (this._monthLoading === target) this._monthLoading = null;
          this._renderTimetable();
        });
    }

    _renderProgress() {
      const are = this.S.snap.child.are;
      const host = this.$('areRows');
      const assessed = are.subjects.map((s) => s.lastAssessedDateStr).filter(Boolean);
      this.$('areMeta').textContent = assessed.length ? `last assessed ${assessed[0]}` : '';
      if (are.status === 'unavailable') {   // CT-016 第三态:读失败 / 判不出 ≠ 还没评估够
        /* 双留痕(#875 gate r1 ③,形制照本页 `opsCode` 与 Trust `_markDegraded`):
           人话面给家长,机器面给运维。`unknown` 是**可区分值**不是兜底谎 —— 它说的是
           「确实降级了,但成因认不出」,与 read-failed 是两件事。健康路径必须摘掉这个属性:
           过期的痕迹比没有痕迹更坏(本页 :2409 同款判据)。 */
        host.setAttribute('data-degraded', 'are:' + (are.unavailableReason || 'unknown'));
        host.innerHTML = errCard('We couldn&rsquo;t load your child&rsquo;s progress just now.',
          'This is a problem on our side &mdash; it does not mean your child hasn&rsquo;t been assessed. Try again in a moment.', 'areReload');
        return;
      }
      host.removeAttribute('data-degraded');   // 健康路径 = 零痕
      if (are.status !== 'available' || !are.subjects.length) {
        host.innerHTML = `<div class="subjrows"><div class="subjrow"><div class="sb">
          <div class="s1"><span class="nm">Not yet tested</span><span class="pr2-pill ghost">Coming soon</span></div><!-- neutral ghost: "data not ready", not the amber coming-soon feature flag (§12) -->
          <p>We haven&rsquo;t assessed enough lessons yet to show where your child is against age-related
             expectations &mdash; we never guess. This fills in after a few weeks of lessons.</p></div></div></div>`;
        return;
      }
      host.innerHTML = `<div class="subjrows">${are.subjects.map((s) => `
        <div class="subjrow"><div class="sb">
          <div class="s1"><span class="nm">${esc(s.subject)}</span>${bandPill(s.band)}
            ${s.trend ? `<span class="tr">&#9650; ${esc(s.trend)}</span>` : ''}</div>
          ${s.summary ? `<p>${esc(s.summary)}</p>` : ''}
          ${s.whatHelpsNext ? `<div class="helps"><b>What helps next:</b> ${esc(s.whatHelpsNext)}</div>` : ''}
        </div></div>`).join('')}</div>`;
    }

    /* LS-RECORDING-CATCHUP 单 PC:Reports 区内的 Catch-up 组(编排者 2026-11-05 21:13 ① 裁落位)。 */
    _renderCatchup() {
      const card = this.$('pcuCard'); const host = this.$('pcuRows'); const title = this.$('pcuTitle');
      if (!card) return;
      const view = recView(this.S.snap.child.recordings, this.S.snap.readFailures);
      /* 🔴 标题【只在真出组时】写进 DOM(gate r1 nit vacuous-same 连带):卡 hidden 时也写的话,
         「与改动前逐字同」那一格会在文本里读到这串 —— 隐藏节点的文本仍在 DOM 上。 */
      if (title) title.textContent = view === 'none' ? '' : REC_COPY.title;
      if (view === 'fail') {
        /* 可见失败态:组壳在 + 说清这是取不到、不是「你没有录像」(CT-016 v1.3 §三)。 */
        card.hidden = false; card.setAttribute('data-rec-st', 'err');
        host.innerHTML = errCard(REC_COPY.failTitle, REC_COPY.failBody, 'pcuReload');
        return;
      }
      card.removeAttribute('data-rec-st');
      if (view === 'none') { card.hidden = true; host.innerHTML = ''; return; }
      const rec = this.S.snap.child.recordings;
      card.hidden = false;
      host.innerHTML = rec.items.map((r) => `
        <div class="pcu-row" data-pcu-row="${esc(r.sessionUuid)}">
          <div class="pm">${esc(r.subject)}<div class="pd">${esc(r.lessonDateStr)} &middot; ${esc(r.timeStr)}</div></div>
          <button type="button" class="pr2-btn quiet" data-pcu="${esc(r.sessionUuid)}"><svg class="pr2-icon" style="width:13px;height:13px"><use href="#i-eye"/></svg>Watch</button>
        </div>`).join('')
        + (rec.truncated ? `<div class="qa-note" id="pcuPartial"><svg class="pr2-icon"><use href="#i-info"/></svg><span>${REC_COPY.partial}</span></div>` : '');
    }
    /* 取链 → 页内播。失败一律出句,技术码不上屏;码从 catch 取(真桥已拆信封)。 */
    _pcuPlay(sessionUuid) {
      this._api.getChildRecordingUrl({ childId: this.S.snap.activeChildId, sessionUuid })
        .then((data) => {
          const url = recPlayUrl(data);
          if (url === null) { this._pcuErr('INTERNAL'); return; }
          if (!this._pcuMount(url)) { this._pcuErr('INTERNAL'); return; }
          const stale = this.$('pcuMsg'); if (stale) stale.remove();   // gate r1 nit(stale-msg):成功了就别把上一次的失败句留在卡里
          const d = this.$('pcuDlg'); if (d && !d.open) d.showModal();
        })
        .catch((e) => this._pcuErr(e && e.message ? e.message : 'INTERNAL'));
    }
    /* 装配点 = 载体的唯一出处。用 DOM API 不用 innerHTML:URL 是外部数据,不进 HTML 解析器就没有属性逃逸。
       🔴 刻意不把 url 存实例 —— 它唯一该待的地方是下面那个 iframe 的 src。 */
    _pcuMount(url) {
      const stage = this.$('pcuStage');
      if (!stage) return false;
      stage.textContent = '';
      const f = document.createElement('iframe');
      f.id = 'pcuFrame'; f.title = 'Catch-up lesson recording player';
      f.setAttribute('allowfullscreen', ''); f.setAttribute('allow', 'fullscreen; autoplay; encrypted-media');
      f.src = url;
      stage.appendChild(f);
      return true;
    }
    /* 关闭 = 停播:拆节点,不是清 src。节点一拆,那条 URL 在本页再无副本。 */
    _pcuStop() { const stage = this.$('pcuStage'); if (stage) stage.textContent = ''; }
    _pcuErr(code) {
      const host = this.$('pcuRows'); const card = this.$('pcuCard');
      if (!host) return;
      if (card) card.hidden = false;
      const old = this.$('pcuMsg'); if (old) old.remove();
      const p = document.createElement('p');
      p.className = 'pr2-msg'; p.id = 'pcuMsg'; p.setAttribute('data-st', 'err'); p.setAttribute('data-play-st', 'err');
      p.innerHTML = recPlayCopy(code);
      host.appendChild(p);
    }
    _renderReports() {
      this._renderCatchup();
      this._renderLessonReports();   // #102 per-lesson segment (above); half-termly (below) is independent
      const rep = this.S.snap.child.reports;
      const items = rep.items;
      const host = this.$('repTable');
      /* CT-016 v1.3 §三:【先判码】。放在 items.length 之后就等于让「还没有报告」先发言 —— 那正是
         A3 报的那个缺陷,只是换了个位置重犯。 */
      if (rfHit(this.S.snap.readFailures, 'REPORTS_READ_FAILED')) {
        host.innerHTML = rfCard('REPORTS_READ_FAILED', 'margin:8px 0'); return;
      }
      if (!items.length) {
        /* PAR-SILENT A3(2026-08-25)· CANON-F2:`totalCount` 早就在 normalize 里留着了,渲染面
           一直零消费 ⇒ 后端说「在册 3 份」而一份都没取出来时,屏上说的是「还没有报告」。
           家长据此认定学校没写、不会来问 —— 一份写好的报告就这么消失了。
           🔴 这与 Texts / Tickets 面已经修好的是【同一个形状】(见 _renderMessages / _renderTickets
              的 errCard 支):同族两处已修、报告面漏了,本单补齐一致性。
           ⚠️ 只做【totalCount > 0 而 items 空】这一支。reports 的「键缺席 ⇒ 读失败」那一支**没做**:
              tickets 那侧有冻结件 §一.3 明写「读得到但没单时后端给 items: []」,所以键缺失只可能是
              读失败;reports 没有同等条文,而没有条文就不许发明后端没有的降级信号。那一支已随
              MSG-0152 问 Parent-Velo,答复后另案。 */
        host.innerHTML = (typeof rep.totalCount === 'number' && rep.totalCount > 0)
          ? errCard('We couldn&rsquo;t show your reports just now.',
            `There ${rep.totalCount === 1 ? 'is' : 'are'} <span class="pr2-mono">${rep.totalCount}</span> on record, but none could be loaded. Try again in a moment.`, 'repReload')
          : emptyCard('file', 'No reports yet', 'The first half-termly report lands after a few weeks of lessons &mdash; we&rsquo;ll email it to you, with a link by text.', { pad: '28px 16px' });
        return;
      }
      host.innerHTML = `<div class="pr2-twrap"><table class="pr2-table">
        <thead><tr><th>Half term</th><th>Programme</th><th>Attendance</th><th>Overall</th><th></th></tr></thead>
        <tbody>${items.map((r) => `
          <tr>
            <td><span style="font-weight:500;color:var(--pr2-ink-900)">${esc(r.halfTermLabel)}</span>${r.isNew ? ' <span class="pr2-pill" data-st="new" style="margin-left:6px">New</span>' : ''}</td>
            <td>${r.programmeLabel ? (() => { const rc = catOf(r.programmeLabel); return `<span class="pr2-prog">${rc ? `<span class="pr2-cat sm ${esc(rc)}">${esc(rc.toUpperCase())}</span>` : ''}<span class="pn">${esc(r.programmeLabel)}</span></span>`; })() : '—'}</td>
            <td>${r.attendancePct != null ? `<span class="pr2-att" data-st="${esc(attBand(r.attendancePct))}"><i></i>${esc(r.attendancePct)}%</span>` : '—'}</td>
            <td>${bandPill(r.overallBand)}</td>
            <td><div class="pr2-rowacts"><button class="pr2-btn quiet" data-report="${esc(r.reportId)}"><svg class="pr2-icon" style="width:13px;height:13px"><use href="#i-eye"/></svg>View</button></div></td>
          </tr>`).join('')}</tbody></table></div>`;
    }

    _renderMessages() {
      const s = this.S.snap;
      const host = this.$('msgRows');
      const p = s.parent;
      // contact card
      this.$('contactLine').innerHTML = `Texts go to <b class="pr2-mono">${esc(p.phoneMasked || '—')}</b><br>
        <b>${esc(p.displayName || '')}</b>${p.email ? ` &middot; <span class="pr2-mono">${esc(p.email)}</span>` : ''}`;
      // (#cPending removed with the online-change flow — ⑤)
      /* CT-006 三态。🔴 这里原本写的是「NEXT key — null ⇒ empty state」,并把读失败渲染成
         「No texts to show yet」。在 messages 还是永不下发的 NEXT 键时那句话无害;后端一旦开始
         下发,它就变成【取不到 = 告诉家长你从没收到过短信】。三态必须是三句不同的话。 */
      const mg = s.messages;                       // null = 读失败(键缺席/畸形),非 null = 数组 + 两个标记
      if (!mg) {
        host.innerHTML = errCard('We couldn&rsquo;t load your texts just now.', 'This is a problem on our side &mdash; it does not mean we have never texted you. Try again in a moment.', 'msgReload');
        return;
      }
      /* 不再按孩子过滤:契约不下发 studentId/childName ⇒ 这些通知是【家长级】的,
         旧的 childId 过滤在新形状下恒真,留着会让人以为存在按孩子分流。 */
      host.innerHTML = mg.length ? mg.map((m) => `
        <div class="mrow">
          <svg class="pr2-icon"><use href="#${esc(MSG_ICON[m.kind] || 'i-msg')}"/></svg>
          <div class="mb">
            <div class="m1">${esc(m.title || 'Message')}${m.statusLabel
              /* 按 statusKey 上色、按 statusLabel 显字。认不出的档走 ghost:不上色,但原文一字不改地显示。
                 🔴 旧写法是 /delivered/i 正则匹自由文本 —— 上游把文案改成 'Delivery confirmed'
                    徽章就当场哑掉,而且没有任何人会知道。 */
              ? ` <span class="pr2-pill${m.statusKey ? '' : ' ghost'}"${m.statusKey ? ` data-st="${esc(m.statusKey)}"` : ''}>${esc(m.statusLabel)}</span>`
              : ''}</div>
            <div class="m2">${esc(m.body)}</div>
          </div>
          <span class="when">${esc(m.ageLabel)}</span>
        </div>`).join('')
        : (mg.truncated || !mg.sourceEmpty)
          /* 后端说截断了却一条都没给 —— 不是「你没收到过」。与工单那侧同构。 */
          ? errCard('We couldn&rsquo;t show your texts just now.', `There ${mg.totalCount == null ? 'are texts on record' : `are <span class="pr2-mono">${mg.totalCount}</span> on record`}, but none could be loaded. Try again in a moment.`, 'msgReload')
          /* 真空态。今天生产上走的就是这一支(真源尚无数据,发送功能未上线)—— 它必须说
             「还没发过」,而不能与上面「取不到」同形。 */
          : emptyCard('msg', 'No texts to show yet', 'The texts we send you &mdash; low-attendance nudges and important information &mdash; will appear here.', { pad: '24px 8px' });
    }

    _renderAdvice() {
      // child chips follow the switcher; re-render keeps selection on the active child
      this.$('advKid').innerHTML = this.S.snap.children.map((k) => `
        <button type="button" class="pr2-chip" aria-pressed="${String(k.childId === this.S.advChild)}" data-kid-chip="${esc(k.childId)}">${esc(k.firstName || k.displayName)}</button>`).join('');
      const acks = this.S.snap.child.adviceUpdates;
      const a0 = acks[0];
      this.$('advNext').innerHTML = rfHit(this.S.snap.readFailures, 'ADVICE_READ_FAILED')
        ? ADV_FAIL_MSG
        : a0
        ? `Updates go to the tutors and the support team &mdash; not into a void. You&rsquo;ll see them acknowledged
           here, like your <b style="font-weight:600">${esc(UPDATE_TYPE_LABEL[a0.updateType] || 'update')}</b> shared
           <span class="pr2-mono">${esc(a0.submittedAtStr || '')}</span>: ${esc(advStatus(a0).label)}.`
        : `Updates go to the tutors and the support team &mdash; not into a void. You&rsquo;ll see them acknowledged here once they&rsquo;re picked up.`;

      // ── "Your updates" list: each update, with the team-reply block when the team has responded.
      // teamReply/repliedAt are DEFENSIVE reads (契约: adviceUpdates row new keys, string|null) — absent
      // keys (the norm before Parent-Velo ships the reply back-end) simply render the update as before, no error.
      const read = this._getReadSet();
      this._ackedIds = this._ackedIds || new Set();
      const canAck = !!(this._api && typeof this._api.acknowledgeAdviceUpdate === 'function');
      if (rfHit(this.S.snap.readFailures, 'ADVICE_READ_FAILED')) {   // CT-016 v1.3 §三:码在空态之前
        this.$('advUpdatesList').innerHTML = rfCard('ADVICE_READ_FAILED'); return;
      }
      this.$('advUpdatesList').innerHTML = acks.length
        ? acks.map((u) => {
            const label = UPDATE_TYPE_LABEL[u.updateType] || 'Update';
            const hasReply = !!(u && typeof u.teamReply === 'string' && u.teamReply.trim());
            const reply = hasReply
              ? `<div class="adv-reply"><div class="ar-h">${this._isReplyUnread(u, read) ? '<span class="au-dot"></span>' : ''}<svg class="pr2-icon"><use href="#i-shield"/></svg>Purple Ruler team replied${u.repliedAt ? ` <span class="ar-when">&middot; <span class="pr2-mono">${esc(u.repliedAt)}</span></span>` : ''}</div><div class="ar-body">${esc(u.teamReply)}</div></div>`
              : '';
            const st = advStatus(u);
            // ── "confirm you've seen this" (closed-loop ack): offered only on a replied update, only when the
            // back-end method exists (defensive). Acknowledged = local set OR a server-sent acknowledgedAt.
            const rid = (u && u.receiptId) || '';
            const acked = !!(rid && (this._ackedIds.has(rid) || (u && u.acknowledgedAt)));
            const ack = hasReply
              ? (acked
                  ? `<div class="au-ack done"><svg class="pr2-icon"><use href="#i-check"/></svg>You confirmed you&rsquo;ve seen this${u.acknowledgedAt ? ` <span class="pr2-mono">&middot; ${esc(u.acknowledgedAt)}</span>` : ''}</div>`
                  : (canAck && rid ? `<div class="au-ack"><button type="button" class="pr2-btn quiet sm" data-ack="${esc(rid)}">Confirm you&rsquo;ve seen this</button></div>` : ''))
              : '';
            return `<div class="adv-up"><div class="au-h"><span class="au-t">${esc(label)}</span><span class="au-when pr2-mono">${esc(u.submittedAtStr || '')}</span></div>`
              + `<div class="au-st" data-tone="${st.tone}">${esc(st.label)}</div>${reply}${ack}</div>`;
          }).join('')
        : `<div class="meta" style="padding:2px 0 6px;font-size:12.5px;line-height:1.6;color:var(--pr2-ink-500)">Nothing yet &mdash; anything you share is acknowledged here, and any reply from the team shows up on the update.</div>`;
    }

    _renderTickets() {
      const s = this.S.snap;
      // "about" chips = children + general
      this.$('tkKid').innerHTML = s.children.map((k) => `
        <button type="button" class="pr2-chip" aria-pressed="${String(k.childId === this.S.tkChild)}" data-kid-chip="${esc(k.childId)}">${esc(k.firstName || k.displayName)}</button>`).join('')
        + `<button type="button" class="pr2-chip" aria-pressed="${String(this.S.tkChild == null)}" data-kid-chip="">Something general</button>`;
      const host = this.$('ticketList');
      const base = Array.isArray(s.tickets) ? s.tickets : null;
      const all = tkMerge(this.S.localTickets, base);
      const open = all.filter((t) => !tkClosed(t.statusKey)).length;
      /* CT-005 §一.2 的 truncated:后端截过就说出来。判不出也说(normalizeTickets 里默认当已截断)——
         静默截断 = 家长以为自己看到了全部单,而少的那几张恰恰可能是他要找的。 */
      const tkCut = !!(base && base.truncated);
      const tkTotal = (base && typeof base.totalCount === 'number' && Number.isFinite(base.totalCount))
        ? base.totalCount : null;
      this.$('tkMeta').innerHTML = all.length
        ? `<span class="pr2-mono">${open}</span> open &middot; <span class="pr2-mono">${all.length - open}</span> resolved`
          + (tkCut ? ` &middot; showing <span class="pr2-mono">${all.length}</span>${tkTotal == null ? '' : ` of <span class="pr2-mono">${tkTotal}</span>`}` : '')
        : '';
      this.$('navCount').hidden = !open;
      this.$('navCount').textContent = String(open);
      if (!all.length) {
        host.innerHTML = base === null
          /* 🔴 gate r1 ①:这一支曾经渲染「No tickets yet」= 把【我们没读到】说成【你没有单】。
             冻结件 §一.3:读得到但没单时后端给 items: [];键缺失只可能是读失败。失败要说出来 + 给动作。 */
          ? errCard('We couldn&rsquo;t load your tickets just now.', 'This is a problem on our side &mdash; it does not mean you have none. Anything you have raised is safe. Try again in a moment.', 'tkReload')
          : tkCut
            /* 后端说截断了却一条都没给 —— 同样不是「你没有单」。 */
            ? errCard('We couldn&rsquo;t show your tickets just now.', `You have ${tkTotal == null ? 'tickets' : `<span class="pr2-mono">${tkTotal}</span>`} on record, but none could be loaded. Try again in a moment.`, 'tkReload')
          : emptyCard('ticket', 'No tickets yet', 'You haven&rsquo;t raised anything &mdash; when you do, it shows up here with its status.', { pad: '24px 8px' });
        return;
      }
      host.innerHTML = all.map((t) => {
        const ref = t.ref || t.ticketId || '';
        const closed = tkClosed(t.statusKey);
        // ① lifecycle badge: keep the granular label, colour by the open/closed bucket (shared tkloop tokens)
        /* PAR-TKT1:'Pending Close' 要第三个桶,不能和「进行中」同色。
           它的意思是【我们准备结案了,你不同意就说话】—— 染成普通进行中,家长读不出"该我回应了";
           染成已关闭更糟(会以为不用回应)。绿描边 ticket-pending-close 是共享层既有、School 在用。
           未知状态(statusKey 为空)落中性 ticket-open:不猜桶,但徽章文字仍是后端原文。 */
        const loopSt = closed ? 'tkloop-closed'
          : (t.statusKey === 'pending_close' ? 'ticket-pending-close'
            : (t.statusKey ? 'tkloop-open' : 'ticket-open'));
        // ② completionSummary → an ANONYMOUS team reply (defensive read; absent → no block). Shown expandable.
        const summary = (t && typeof t.completionSummary === 'string' && t.completionSummary.trim()) ? t.completionSummary.trim() : '';
        const hasReply = !!summary;
        const chev = hasReply ? '<svg class="pr2-icon tkchev"><use href="#i-arrow"/></svg>' : '';
        const reply = hasReply
          ? `<div class="tkreply"><p class="tkrtext">${esc(summary)}</p><div class="tksig">&mdash; Purple Ruler team</div></div>`
          : '';
        // ③ Reopen ("不同意结案") on closed tickets → pure front-end prefill of the New request form.
        const reopen = closed
          ? `<div class="tkactions"><button type="button" class="pr2-btn quiet sm" data-reopen="${esc(ref)}" data-subj="${esc(t.subject || '')}">Reopen</button></div>`
          : '';
        return `<div class="tkrow${hasReply ? ' hasreply' : ''}">
          <div class="tkhead">
            <span class="id">${esc(ref)}</span>
            <div class="tb"><div class="t1">${esc(t.subject)}</div>
              <div class="t2">${esc([t.categoryLabel, t.aboutLabel].filter(Boolean).join(' · '))}</div></div>
            <span class="pr2-pill" data-st="${loopSt}">${esc(tkLabel(t))}</span><span class="ago">${esc(t.ageLabel || '')}</span>${chev}
          </div>${reply}${reopen}
        </div>`;
      }).join('');
    }

    /* Route the Timetable "Request leave" button into the ticket form with the Leave topic preselected
       (MSG-0082 D4/D2: leave is a ticket now — no dedicated dialog). Firing 'change' reuses the placeholder
       nudge that prompts the parent for dates + reason in the free-text detail. */
    /* PAR-ADDSUBJ CTA — same shape as _openLeaveTicket below (one preselected topic, no new mechanism).
       Note what is deliberately NOT done here: the child is not set. `tkChild` already tracks the
       switcher (set on snapshot feed and on every child switch), so the ticket opens about the child
       the parent is currently looking at — which is what "add a subject" means. Forcing it here would
       duplicate that logic and could fight the "Something general" chip. */
    /* PAR-CONV1:下面两个入口原本是【逐字相同】的两份,只差 cat.value 一个字面量。差异是一个参数、
       不是两条路径 —— 分开写时,只改一处的修复会把另一个入口静默留在旧行为上。两个方法名都保留:
       它们是 _wire 里两个不同按钮的入口,合并的是实现不是契约。 */
    _openTicketWith(topic) {
      this.show('tickets', { scroll: true });
      const confirm = this.$('tkConfirm'); if (confirm) confirm.classList.remove('on');
      const form = this.$('tkForm'); if (form) form.classList.remove('hidden');
      const cat = this.$('tkCat');
      if (cat) { cat.value = topic; cat.dispatchEvent(new Event('change')); }
      const msg = this.$('tkMsg');
      if (msg) { try { msg.focus({ preventScroll: true }); } catch (_) { msg.focus(); } }
    }
    _openAddSubjectTicket() { this._openTicketWith('add-subject'); }
    _openLeaveTicket() { this._openTicketWith('Leave'); }

    /* ③ Reopen a closed ticket = a NEW request pre-linked to the old one (pure front-end, zero backend
       change): reveal the New request form, default the topic to "Something else", and fold both the
       original subject and reference into the message body (the "What's it about?" field is now a topic
       dropdown, not free text). The auto-subject then derives from this "Re: …" first line. */
    _reopenTicket(ref, subj) {
      const form = this.$('tkForm'), confirm = this.$('tkConfirm');
      if (confirm) confirm.classList.remove('on');
      if (form) form.classList.remove('hidden');
      const cat = this.$('tkCat'), msg = this.$('tkMsg');
      if (cat) cat.value = 'other';   // reopening about a past ticket → default topic; the parent can change it
      if (msg) msg.value = `Re: ${String(subj || '')} (ticket ${String(ref || '')}): `;
      if (form) { try { form.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) { /* sandbox */ } }
      if (msg) {
        try { msg.focus({ preventScroll: true }); } catch (_) { msg.focus(); }
        try { const v = msg.value; msg.setSelectionRange(v.length, v.length); } catch (_) { /* no-op */ }
      }
    }

    /* ── PAR-22 · 提交后状态(gate r1 ③ / r2 ③)──────────────────────────────────────
       提交成功与刷新恢复**共用本函数**,这是刻意的:gate 的变异判据是「删掉它,两条用例都红」,
       而两条路径若各写一份,删一份另一份还绿 —— 那种覆盖是假的。

       🔴 **storage 里只存后端签发的 `receiptId`(不透明串),不存「提交成功」这个结论。**
       恢复时必须先在 `snapshot.child.adviceUpdates`(= 后端切片)里找到这个 id 才显示;
       找不到就清掉指针、什么都不显示。⇒ 后端失败或回滚时,那张「已收到」**不会**复活 ——
       这正是「自愈会吃掉降级留痕」同族要防的形状:一个与后端脱钩的成功声明比没有更坏。
       ⇒ 结论仍由后端背书,storage 只是指路。 */
    _receiptKey() { return 'pr-parent:last-receipt'; }
    /* 🔴 **按 childId 分片**(gate r3 ③):家长可以在不切换当前孩子的情况下,用 advKid 芯片
       给【另一个孩子】提交(`S.advChild` ≠ `snap.activeChildId`)。并进当前孩子的切片 =
       把记录挂到错的孩子名下,而屏幕上看着像成功。所以两处都要带 childId 并比对。
       `persist:false` 是恢复路径专用 —— 不带它,`_restoreReceipt` 刚删的指针会被这里写回去,
       于是「恢复一次」变成「每次硬刷新都恢复」(gate r3 nit,与本注释自相矛盾过)。 */
    _absorbReceipt(rid, data, updateType, childId, persist) {
      const id = (typeof rid === 'string' && rid.trim()) ? rid.trim() : '';
      const cid = (typeof childId === 'string' && childId) ? childId : '';
      const snap = this.S.snap;
      if (!id || !cid || !snap || !snap.child || !Array.isArray(snap.child.adviceUpdates)) return false;
      if (cid !== snap.activeChildId) {
        // 给别的孩子提交:不动当前切片(后端有它;家长切过去自然看得到)。
        if (persist !== false) { try { window.sessionStorage.setItem(this._receiptKey(), JSON.stringify({ r: id, c: cid })); } catch (_) { /* no-op */ } }
        return false;
      }
      const known = snap.child.adviceUpdates.some((u) => u && u.receiptId === id);
      if (!known) {
        if (!data) return false;                       // 恢复态:后端切片里没有 ⇒ fail-closed
        snap.child.adviceUpdates.unshift({
          receiptId: id, updateType: updateType || 'other',
          submittedAtStr: (data && data.submittedAtStr) || '',
          status: (data && data.status) || 'pending', teamReply: '', repliedAt: null,
        });
      }
      if (persist !== false) { try { window.sessionStorage.setItem(this._receiptKey(), JSON.stringify({ r: id, c: cid })); } catch (_) { /* no-op */ } }
      this._renderAdvice(); this._renderChrome();
      return true;
    }
    _restoreReceipt() {
      let raw = '';
      try { raw = window.sessionStorage.getItem(this._receiptKey()) || ''; } catch (_) { return; }
      if (!raw) return;
      try { window.sessionStorage.removeItem(this._receiptKey()); } catch (_) { /* no-op */ }
      let ptr = null; try { ptr = JSON.parse(raw); } catch (_) { return; }   // 畸形指针 ⇒ 丢弃
      if (!ptr || typeof ptr.r !== 'string' || typeof ptr.c !== 'string') return;
      if (!this._absorbReceipt(ptr.r, null, null, ptr.c, false)) return;     // 对不上 ⇒ 什么都不显示
      const c = this.$('advConfirm'); const f = this.$('advForm'); const r = this.$('advReceipt');
      if (r) r.textContent = ptr.r;
      if (f) f.classList.add('hidden');
      if (c) c.classList.add('on');
    }

    /* Acknowledge a team reply ("Confirm you've seen this"). Contract: acknowledgeAdviceUpdate({receiptId})
       → { ok:true }. DEFENSIVE / non-blocking: the back-end is queued at Parent-Velo, so the method may be
       absent (→ button never rendered) or reject (→ friendly toast, button re-enabled). Never crashes,
       never blocks the CE. On success we mark it acknowledged locally. The server's acknowledgedAt is NOT
       read here — it is honoured by the render path when the NEXT snapshot arrives (_renderAdvice reads
       u.acknowledgedAt off snapshot.child.adviceUpdates). #1388 Q2: the old wording credited this
       method with honouring it, which sent two lanes hunting the wrong line. */
    _acknowledgeUpdate(receiptId, btn) {
      const fn = this._api && this._api.acknowledgeAdviceUpdate;
      if (!receiptId || typeof fn !== 'function') return;
      this._ackedIds = this._ackedIds || new Set();
      if (btn) { btn.disabled = true; btn.textContent = 'Confirming…'; }
      let p;
      try { p = fn({ receiptId }); } catch (_) { p = Promise.reject(new Error('INTERNAL')); }
      Promise.resolve(p).then((r) => {
        if (r && r.ok === false) throw new Error((r.error && r.error.code) || 'INTERNAL');
        this._ackedIds.add(receiptId);
        this._renderAdvice();
        this._toast('Thanks — we’ve noted you’ve seen this');
      }).catch(() => {
        if (btn) { btn.disabled = false; btn.textContent = 'Confirm you’ve seen this'; }
        this._toast('Couldn’t confirm just now — please try again', 'err');
      });
    }

    /* ═════════ interactions ═════════ */
    /* PAR-SILENT B7(2026-08-25):原来失败与成功【共用】`ok` 类 + `#i-check` ——
       一句「Couldn't confirm just now」配一个绿色对钩,而且 4 秒后连那句话都没了。
       `.err` 变体在 assets/pr-design-v2.css:1036 早就有,一直没人用。
       🔴 **失败那条不自动消失**:成功可以自己走(它只让人安心),失败必须等人亲手关 ——
       家长移开视线四秒,就再也没机会知道刚才出错过。常驻不等于永远堆积,所以给 Dismiss。 */
    _toast(msg, kind) {
      const host = this.$('toastHost');
      const t = document.createElement('div');
      const bad = kind === 'err';
      t.className = 'pr2-toast ' + (bad ? 'err' : 'ok');
      t.innerHTML = `<svg class="pr2-icon"><use href="#${bad ? 'i-info' : 'i-check'}"/></svg>${esc(msg)}`
        + (bad ? '<button type="button" class="act" data-toast-x>Dismiss</button>' : '');
      host.appendChild(t);
      if (!bad) setTimeout(() => t.remove(), 4000);
    }

    _renderLessonReports() {
      const card = this.$('lessonCard');
      const lr = this.S.snap.child.lessonReports;   // null when the key is absent (old snapshot / rollback) → hide the whole segment
      /* CT-016 v1.3 §三 + 更正 D:码要排在 `!lr`(整段隐藏)【和】`lr.bad`(形状坏)两者之前。
         排在 `!lr` 之后 = 读失败时整张卡消失,比假空态更静默;排在 `bad` 之后 = 两条判断互相覆盖。
         `bad` 是「键在场但形状坏」(归一化层),码是「集合根本没读到」(后端)—— 两件事,码优先。 */
      if (rfHit(this.S.snap.readFailures, 'LESSON_REPORTS_READ_FAILED')) {
        card.hidden = false; this.$('lessonMeta').textContent = '';
        this.$('lessonRows').innerHTML = rfCard('LESSON_REPORTS_READ_FAILED');
        this.$('lessonPager').hidden = true; return;
      }
      if (!lr) { card.hidden = true; return; }
      card.hidden = false;
      if (lr.bad) {   // PAR-SILENT B9:键在场但形状坏 —— 卡留着,里面说清取不到(见 normalize 头注)
        this.$('lessonMeta').textContent = '';
        this.$('lessonRows').innerHTML = errCard('We couldn&rsquo;t show your lesson reports just now.',
          'This is a problem on our side &mdash; it does not mean there are none. Try again in a moment.', 'lrReload');
        this.$('lessonPager').hidden = true;
        return;
      }
      const all = lr.items.slice().sort((a, b) =>
        (String(b.dateStr) + (b.timeStr || '')).localeCompare(String(a.dateStr) + (a.timeStr || '')));
      const shown = lr.totalCount != null ? lr.totalCount : all.length;
      const rowsEl = this.$('lessonRows'), pagerEl = this.$('lessonPager'), metaEl = this.$('lessonMeta');
      if (!all.length) {
        metaEl.textContent = '';
        rowsEl.innerHTML = emptyCard('file', 'No lesson reports yet', 'After each lesson your child&rsquo;s tutor writes a short report &mdash; they&rsquo;ll appear here.', { pad: '24px 8px' });
        pagerEl.hidden = true; return;
      }
      const missed = all.filter((r) => /missed/i.test(r.status || '')).length;
      const attended = all.length - missed;
      metaEl.innerHTML = `<span class="pr2-mono">${shown}</span> lesson${shown === 1 ? '' : 's'} &middot; <span class="pr2-mono">${attended}</span> attended${missed ? ` &middot; <span class="pr2-mono">${missed}</span> missed` : ''}`;

      const PAGE = 25;   // DESIGN-PRINCIPLES.md: 50–500 rows → client-side 25/page (mirrors student My Reports)
      const pages = Math.max(1, Math.ceil(all.length / PAGE));
      if (this.S.lessonPage > pages) this.S.lessonPage = pages;
      const page = this.S.lessonPage || 1;
      rowsEl.innerHTML = all.slice((page - 1) * PAGE, page * PAGE).map((r) => {
        const miss = /missed/i.test(r.status || '');
        const dd = parseLocal(r.dateStr, '00:00');
        const dlabel = isNaN(dd) ? esc(r.dateStr) : `${dd.getDate()} ${MON_ABBR[dd.getMonth()]}`;
        const sub = [esc(r.teacher || ''), esc(r.timeStr || '')].filter(Boolean).join(' &middot; ');
        return `<button class="lrep" data-lesson-report="${esc(r.reportId)}">
          <span class="lr-when">${dlabel}</span>
          <span class="lr-who"><span class="s">${esc(r.subject || 'Lesson')}</span>${sub ? `<span class="t"> &middot; ${sub}</span>` : ''}</span>
          <span class="lr-st ${miss ? 'miss' : 'att'}">${miss ? 'Missed' : 'Attended'}</span>
          <svg class="pr2-icon lr-go"><use href="#i-arrow"/></svg></button>`;
      }).join('');
      pagerEl.hidden = pages <= 1;
      if (pages > 1) {
        pagerEl.innerHTML =
          `<button class="pgbtn" data-lesson-page="${Math.max(1, page - 1)}"${page === 1 ? ' disabled' : ''} aria-label="Previous page"><svg class="pr2-icon" style="width:14px;height:14px;transform:scaleX(-1)"><use href="#i-arrow"/></svg></button>`
          + `<span class="pg-info">Page <span class="pr2-mono">${page}</span> of <span class="pr2-mono">${pages}</span></span>`
          + `<button class="pgbtn" data-lesson-page="${Math.min(pages, page + 1)}"${page === pages ? ' disabled' : ''} aria-label="Next page"><svg class="pr2-icon" style="width:14px;height:14px"><use href="#i-arrow"/></svg></button>`;
      }
    }

    /* per-lesson report detail — the item is self-contained (the backend deliberately ships no detail
       method), so render LOCALLY into the shared repDlg shell — no bridge fetch. */
    _openLessonReport(reportId) {
      const lr = this.S.snap.child.lessonReports;
      const r = lr && lr.items.find((x) => x.reportId === reportId);
      if (!r) return;
      const dlg = this.$('repDlg');
      const kid = this._kid();
      const miss = /missed/i.test(r.status || '');
      const dd = parseLocal(r.dateStr, '00:00');
      const dlabel = isNaN(dd) ? (r.dateStr || '') : `${dd.getDate()} ${MON_ABBR[dd.getMonth()]}`;
      this.$('repDlgTitle').textContent = `${r.subject || 'Lesson'} report — ${dlabel}${r.timeStr ? ` · ${r.timeStr}` : ''}`;
      this.$('repDlgAtt').textContent = [kid && kid.displayName, r.teacher, miss ? 'Missed' : 'Attended'].filter(Boolean).join(' · ');
      // Blocks, ALL defensive: a key the backend hasn't shipped (or empty) → the whole block is omitted (no
      // placeholder). Quiz and Exam are INDEPENDENT blocks (MJ 2026-07-23). Key names FINALISED by
      // Parent-Velo (MSG-0072): lessonContent · tutorFeedback · examType/examScore · quizStart/quizEnd
      // (number 0–1 → %) · childFeedback {enjoyedLesson,
      // technicalIssue, learningNeedsMet} = 'Yes'/'No'/'' strings (rating is a 'YNY' code → intentionally
      // not rendered, no star UI). childFeedback is all-null this period (join lands later) → empty is normal.
      let html = '';
      // ① course content (shown for attended and, if present, a missed lesson too)
      if (r.lessonContent) html += `<div class="rep-sub"><h4>In this lesson</h4><p>${esc(r.lessonContent)}</p></div>`;
      if (miss) {
        // keep the Missed marker; other blocks are naturally absent for a missed lesson
        html += `<div class="rep-sub"><p>${esc(r.studentNote || 'This lesson was missed.')}</p>
          <div class="meta" style="margin-top:8px">No assessment for this lesson &mdash; it was missed.</div></div>`;
      } else {
        // ② tutor's note — the tutor's message to the parent. Source key is tutorFeedback (backend maps it
        //    from StudentReports.internalNote, which is misleadingly named: it is tutor→parent content, NOT
        //    an internal-only note — MJ 2026-07-23). Parent-friendly heading; never call it "internal note".
        if (r.tutorFeedback && String(r.tutorFeedback).trim()) html += `<div class="rep-sub"><h4>Tutor&rsquo;s note</h4><p>${esc(r.tutorFeedback)}</p></div>`;
        // ③ assessment — ONE block, headed by the lesson's own examType, carrying whichever parts exist:
        //    the before→after quiz readings and/or a score. Gated on WHAT WE CAN SHOW, not on examScore
        //    (QE 2026-07-25, Amelia: real rows carry examType + quizStart/quizEnd with examScore EMPTY —
        //    the old examScore-dependent branch hid the whole block). Empty score → no score row and
        //    never a fabricated 0. Nothing renderable at all → block hidden (no bare type — MJ #146).
        // quizStart/quizEnd → %. The backend passes the STORED value through VERBATIM and assigns the
        // 0–1 → % conversion to the CE (parent-backend mapReports spec). So the stored family really does
        // include NUMERIC STRINGS ('0.75'), out-of-range (-0.5 / 1.5), '', '   ', 'N/A', null — accept a
        // numeric string (mirrors the student page's pctFromUnit; #146 only accepted typeof 'number',
        // which silently dropped every string-stored reading → whole block vanished, QE Amelia), and
        // reject anything not a finite 0–1 (no placeholder, no fabricated 0).
        const qpct = (v) => {
          let n;
          if (typeof v === 'number') n = v;
          else if (typeof v === 'string' && v.trim() !== '') n = Number(v.trim());
          else return null;
          return (Number.isFinite(n) && n >= 0 && n <= 1) ? Math.round(n * 100) + '%' : null;
        };
        const et = String(r.examType == null ? '' : r.examType).trim();
        const qs = qpct(r.quizStart), qe = qpct(r.quizEnd);
        const hasScore = r.examScore != null && String(r.examScore).trim() !== '';
        // Gate on what we can actually SHOW, never on examScore alone: a lesson whose examType +
        // quiz readings are populated but whose examScore is empty (QE-confirmed real data) must still
        // render. Nothing renderable → hide the whole block (keeps the "never a bare type" rule, #146).
        if (qs || qe || hasScore) {
          const cells = [];
          if (qs) cells.push(`<span class="qz"><span class="ql">Started</span><b class="pr2-mono">${esc(qs)}</b></span>`);
          if (qe) cells.push(`<span class="qz"><span class="ql">Ended</span><b class="pr2-mono">${esc(qe)}</b></span>`);
          html += `<div class="rep-sub"><h4>${esc(et || (qs || qe ? 'Quiz' : 'Assessment'))}</h4>`
            + (cells.length ? `<div class="rep-quiz">${cells.join('')}</div>` : '')
            // score row ONLY when there is a real score — empty examScore shows no row and never a "0"
            + (hasScore ? `<p>Score: <b style="font-weight:600">${esc(String(r.examScore).trim())}</b></p>` : '')
            + '</div>';
        }
        // ⑤ how <name> felt: childFeedback three Y/N questions ('Yes'/'No'/''; '' = not answered → omit row).
        const cf = r.childFeedback;
        /* CT-016 v1.3 更正 G:这一区只活在课报弹窗体内,家长不点开就看不到 —— 冻结取 (a),接受它的
           到达率,且【不许】往主页面挂(主页面上根本没有这一区)。也不并进 LESSON_REPORTS_READ_FAILED:
           合并会让「课报列表读到了、但某条的孩子反馈没读到」无处表达。 */
        if (rfHit(this.S.snap.readFailures, 'CHILD_FEEDBACK_READ_FAILED')) {
          html += `<div class="rep-sub">${rfCard('CHILD_FEEDBACK_READ_FAILED')}</div>`;
        } else if (cf && typeof cf === 'object') {
          const fbRow = (label, v) => {
            const s = String(v == null ? '' : v).trim();
            if (s !== 'Yes' && s !== 'No') return '';
            return `<span class="fb-q"><span>${label}</span><span class="fb-a" data-yn="${s === 'Yes' ? 'yes' : 'no'}">${s}</span></span>`;
          };
          const rows = [fbRow('Enjoyed the lesson', cf.enjoyedLesson), fbRow('Any tech issues', cf.technicalIssue), fbRow('Learning needs met', cf.learningNeedsMet)].filter(Boolean);
          if (rows.length) html += `<div class="rep-sub"><h4>How ${esc((kid && kid.firstName) || 'they')} felt</h4><div class="rep-fb">${rows.join('')}</div></div>`;
        }
      }
      this.$('repDlgBody').innerHTML = html || `<p style="font-size:12.5px;color:var(--pr2-ink-500)">This report has no content yet.</p>`;
      this.$('repDlgFoot').textContent = FOOT_LESSON;   // a person wrote this one — say so (MJ 2026-08-07)
      if (!dlg.open) dlg.showModal();
    }

    /** 正文的 CE 二道门：白名单之外一律丢,判不出 ⇒ 空(fail-closed)。
        与学校端 \`src/school-home/state/helpers-02.js\` 的 \`_rptGate\` 同形同名。 */
    _rptGate(html) {
      const out = document.createDocumentFragment();
      if (typeof html !== 'string' || !html) return out;   // 非 string / 空串 ⇒ 整条丢弃(坏输入表)
      /* DOMParser 产出的是 inert 文档：script 不执行、img 不发请求。所以「先解析再挑」
         比正则安全 —— 正则永远在跟畸形标记赛跑,而这里解析的结果就是浏览器的理解本身。 */
      let doc = null;
      try { doc = new DOMParser().parseFromString(String(html), 'text/html'); } catch (e) { doc = null; }
      if (!doc || !doc.body) return out;                   // 判不出 ⇒ 空(fail-closed)
      const walk = (src, dst, depth) => {
        if (depth > RPT_MAX_DEPTH) throw new Error('rpt-depth');   // 超限 ⇒ 整条丢弃(外层 catch),不抵不卡
        for (const n of Array.from(src.childNodes)) {
          if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); continue; }
          if (n.nodeType !== 1) continue;                  // 注释/CDATA 等一律丢
          const tag = String(n.tagName || '').toLowerCase();
          /* 🔴 2026-11-25 PAR-RPTGATE-VIS-UNWRAP(NO.8309,规格 pages#2347):
             `div` / `span` 是后端放行名单里的正当排版标签,而页面名单没有它们
             ⇒ 旧版把它们归进下面那一行「整段丢弃」,后端放行的内容被页面静默吃掉。
             本单把这两个标签前置成两支(下面那一行与它的原注**一字未动**,
             它从此只接「其它名单外标签」—— `script` / `img` 这类,正是它担心的那一类):
               · `span`:一律去壳(行内无分段语义)
               · `div`:里面有块级子元素 ⇒ 去壳;只有行内或裸文字 ⇒ 整个变 `p`
                 (不许 `p` 套 `p`;后端用 `div` 做分段,纯去壳会把两段连成一行)
             🔴 去壳 / 改写的标签 **一个属性都不带过来**:旧版 `div` 整条丢 ⇒ 根本没有
                属性注入面;改成去壳之后就有了(下面两支都不走那段 setAttribute 逻辑)。
             最该先修的那一形(本单实测):`<p>A<span>B</span>C</p>` 旧版渲成 `<p>AC</p>`
             —— 句子通顺、少了几个字、屏上看不出来,比整段消失更危险。 */
          if (tag === 'span') { walk(n, dst, depth + 1); continue; }
          if (tag === 'div') {
            /* 🔴 判「里面有没有块级】要**穿过 `div` / `span` 看后代** ——
               它们本身会被去壳/改写,不是块级屏障。只看直接子节点会把
               `<div><div><p>X</p></div></div>` 渲成 `<p><p>X</p></p>` —— 规格明文不许 `p` 套 `p`;
               这一条是本单实测拓开的(十七形逐条核时只有这一形的产物形状不对)。 */
            let hasBlock = false;
            const scan = (node, d) => { if (d > RPT_MAX_DEPTH) throw new Error('rpt-depth');
              for (const c of Array.from(node.childNodes || [])) {
                if (c.nodeType !== 1 || hasBlock) continue;
                if (BLOCK_TAGS.has(String(c.tagName || '').toLowerCase())) { hasBlock = true; return; }
                scan(c, d + 1);
              }
            };
            scan(n, depth);
            /* 🔴 2026-11-25 补洞(School-CE 拓出、已实测复现):已在 `p` 里的 `div` 只去壳不建 `p`,否则 `<div><div>X</div></div>` 渲成 `<p><p>X</p></p>`。 */
            if (hasBlock || (dst.closest && dst.closest('p'))) { walk(n, dst, depth + 1); continue; }
            /* 先挂再走子树:子树里的 `div` 要能用 `closest('p')` 看见这个 `p`;走完还是空就摔掉。 */
            const asP = document.createElement('p');
            dst.appendChild(asP);
            walk(n, asP, depth + 1);
            if (!asP.innerHTML.trim()) asP.remove();   /* r1 nit:纯空白也算空 div(规格 §四) */
            continue;
          }
          if (!RPT_TAGS.has(tag)) continue;                /* 名单外【整个标签丢弃】,连同子树 ——
                                                              不「保留内容只剥标签」：那会把
                                                              <script>里的东西变成一段可见的裸文本,
                                                              读者以为报告在讲代码。 */
          const el = document.createElement(tag);
          for (const a of Array.from(n.attributes || [])) {
            const name = String(a.name || '').toLowerCase();
            if (name.startsWith('on')) continue;           // on* 一律丢,不看值
            const allowed = RPT_ATTRS[tag];
            if (!(RPT_ATTRS['*'].has(name) || (allowed && allowed.has(name)))) continue;
            if (RPT_URL_ATTRS.has(name)) {
              /* 仅 http/https。先 trim 再小写：\`  JavaScript:\` 和 \`\tjavascript:\` 都要盖到。
                 用「必须以它俩开头」而不是「不能以 javascript: 开头」—— 白名单挡得住
                 data: / vbscript: / blob: 这些我没想到的,黑名单挡不住。 */
              const v = String(a.value == null ? '' : a.value).trim().toLowerCase();
              if (!(v.startsWith('http://') || v.startsWith('https://'))) continue;  // 丢该属性,不丢整个标签
            }
            try { el.setAttribute(name, String(a.value == null ? '' : a.value)); } catch (e) { /* 畸形属性名 ⇒ 丢 */ }
          }
          /* 🔴 先挂再走子树(同一洞第二形):走完再挂 ⇒ `<div><strong>A<div>B</div></strong></div>` 里的 `div` 沿祖先找不到 `p`。 */
          dst.appendChild(el);
          walk(n, el, depth + 1);
        }
      };
      try { walk(doc.body, out, 0); } catch (e) { return document.createDocumentFragment(); }  // 判不出 ⇒ 空
      return out;
    }

    /** 正文的【唯一】写入路径 —— 任何绕过它的渲染都是 bug。返回「有没有真的填进东西」。 */
    _rptRenderBody(host, html) {
      host.textContent = '';
      const frag = this._rptGate(html);
      host.appendChild(frag);
      /* 🔴 2026-11-25 PAR-RPTGATE-VIS-UNWRAP(NO.8309;编排者 02:4xZ 裁):判「有没有正文」
         从【有没有节点】改成【有没有可见文字】。旧尺子只问节点数 ⇒ `<p>  </p>` /
         `<hr>` / `<br>` / 空 `table` 都算「有正文」 ⇒ 家长看到报告打开、正文区什么都
         没有、**连「还没有内容」那句都没有**。裁定原话:「家长报告正文的意义在
         文字,一条线不算报告」。纯空白串那三形(`'   '` / 换行 / `''`)现状已经是空态
         (HTML 解析丢弃 body 前导纯空白,本单实测过)⇒ 那三形写阴性对照格钉住别回退。
         🔴 `textContent` 取不到 / 不是字符串 ⇒ **当空**(宁可说「还没有内容」也不
            渲一片空白) —— fail-closed 方向与本门其它分支一致。 */
      let txt = '';
      try { txt = String(host.textContent == null ? '' : host.textContent); } catch (e) { txt = ''; }
      return txt.trim() !== '';
    }

    _openReport(reportId) {
      const dlg = this.$('repDlg');
      this.$('repDlgTitle').textContent = 'Report';
      this.$('repDlgFoot').textContent = FOOT_HALFTERM;   // shared shell: reset, else the lesson copy leaks in
      this.$('repDlgAtt').textContent = '';
      this.$('repDlgBody').innerHTML = `<p style="font-size:12.5px;color:var(--pr2-ink-500)">Loading the report&hellip;</p>`;
      if (!dlg.open) dlg.showModal();
      const kid = this._kid();
      this._api.getReportDetail({ childId: this.S.snap.activeChildId, reportId })
        .then((r) => {
          if (!dlg.open) return;
          this.$('repDlgTitle').textContent = `Half-termly report — ${r.halfTermLabel || ''}`;
          const b = BAND[r.overallBand];
          this.$('repDlgAtt').textContent = [kid && kid.displayName, r.attendancePct != null ? `${r.attendancePct}% attendance` : null, b && b.label]
            .filter(Boolean).join(' · ');
          /* 🔴 CT-016 v1.5(cma \`41be6ca2\`,2026-11-24)—— 三件套整段退场。
             半学期报告**只有一篇**(\`AIReports.reportBody\`),家长与学校看的是同一篇、
             过同一个清洗函数。后端(velo#2659)出线键 = \`reportBodyHtml\`。
             原来这里拼的 \`quote\` / \`subjects\` / \`lookingAhead\` / \`bodyText\` 四键：
             契约 §4.2 已把它们冻成**恒空的留键**(\`body\` 恒 \`{quote:'',subjects:[],lookingAhead:''}\`、
             \`bodyText\` 恒空串)⇒ 再拼就是一片空白加几个标题,契约 §5 逐字写了
             「不许退回去拼 \`body\` 或 \`bodyText\`」。随之退场的还有
             「没名字的科目被丢了」那条提示(\`ce:subjects_nameless\`)——
             科目结构不再解析,那条提示没有落点。 */
          // 空态文案（降级横幅已随 CT-016 v1.5 退场，原「有提示就不补这句」的前提不再存在）。
          const emptyLine = `<p style="font-size:12.5px;color:var(--pr2-ink-500)">This report has no content yet.</p>`;
          /* 🔴 正文的【唯一】写入路径是 \`_rptRenderBody()\` —— 它内部过 \`_rptGate()\`
             那道 CE 二道门。别在这里或别处直接给正文容器赋 \`innerHTML\`：
             后端已经清洗过一遍,但学校端同一处就是「后端清洗 + CE 再过一道」两层,
             家长端不减这一层(契约 §5：「插入方式照学校端半学期报告那一处」)。 */
          const bodyHost = this.$('repDlgBody');
          bodyHost.textContent = '';
          const rptHost = document.createElement('div');
          rptHost.className = 'rep-body';
          bodyHost.appendChild(rptHost);
          const filled = this._rptRenderBody(rptHost, r.reportBodyHtml);
          /* 正文空(缺键 / 非字符串 / 清洗后一个字不剩)⇒ 正文区留空态,
             **这份报告本身照常打得开**(契约 §5 / §4.3：空不等于不存在)。
             r1 nit：原注记着「有降级提示时不再补这句」，载体退场后那个分支已不存在。 */
          if (!filled) rptHost.innerHTML = emptyLine;
        })
        .catch((e) => {
          if (!dlg.open) return;
          this.$('repDlgBody').innerHTML = `<div class="sc-err"><svg class="pr2-icon"><use href="#i-info"/></svg><div class="msg">${esc(errCopy(e))}</div></div>`;
        });
    }

    _wire() {
      /* PAR-PROG gloss: hover does not exist on a touch screen, so focusin is the EQUIVALENT trigger —
         tapping a tabindex=0 item focuses it. Both feed one handler so the two paths cannot drift apart.
         🔴 Closing asks whether ANY reason to stay open remains (:hover OR :focus). An unrelated pointerout
         used to shut a focus-opened gloss — green on macOS, red on CI (gate-go full shard, 2026-08-10). */
      /* PAR-GLSHOW(2026-09-05):关闭前多问一句「指针坐标下还是不是那个芯片」。
         页面自己重渲染(字体加载 / _renderAll 每 30s)把元素从鼠标底下换掉 ⇒ 浏览器补发 pointerout
         ⇒ 只查 :hover 就会把气泡关了,而家长的手一动没动、正在读那行字。:hover 由此从【唯一判据】
         降级为【其中一条】:它成立就更不用关;它因回流而不成立时,坐标还有话说。
         🔴 判不出一律 return false = 退回上一行那个现行判据的结论(该关就关),不猜、不硬留着。 */
      const stillOnChip = (ev) => {
        try {
          const x = ev.clientX, y = ev.clientY;   // 🔴 禁 `||` 取默认:0 是合法坐标,会被当假值吃掉
          if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
          const el = this.sr.elementFromPoint(x, y);
          return !!(el && el.closest && el.closest('.pi[data-gl]'));
        } catch (_) { return false; }
      };
      const glShow = (e) => {
        const box = this.sr.querySelector('.pgl');
        if (!box) return;
        const on = e.type === 'pointerover' || e.type === 'focusin';
        const pi = (on && e.target && e.target.closest) ? e.target.closest('.pi[data-gl]') : null;
        if (pi) { box.textContent = pi.getAttribute('data-gl'); box.hidden = false;
          /* 只有指针路径记开态(#1080 gate r2 ②):focus 会随 innerHTML 重建【连根丢掉】,
             按它恢复会得到一个无 hover 无 focus 却可见的气泡 —— spec §3 Ubiquitous/Where 不许。
             ⚠️ 实测 Chrome 在移除焦点节点时会同步派发 focusout、顺带把状态清了,但那是浏览器的
                时序副作用不是我们的判据;显式不写才是判据。 */
          this._gl = (e.type === 'pointerover') ? { kid: this.S.snap.activeChildId, text: box.textContent } : null; } else if (!on && !this.sr.querySelector('.pi[data-gl]:hover, .pi[data-gl]:focus') && !stillOnChip(e)) { box.hidden = true; this._gl = null; }
      };
      ['pointerover', 'pointerout', 'focusin', 'focusout'].forEach((t) => this.sr.addEventListener(t, glShow));
      this.sr.addEventListener('click', (e) => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;
        const tx = t.closest('[data-toast-x]');   // PAR-SILENT B7:常驻的失败 toast 由人亲手关
        if (tx) { const b = tx.closest('.pr2-toast'); if (b) b.remove(); return; }

        // LS-RECORDING-CATCHUP 单 PC:Watch 与关窗。关窗必须经 _pcuStop 拆播放器(URL 卫生)。
        const pcu = t.closest('[data-pcu]');
        if (pcu) { this._pcuPlay(pcu.getAttribute('data-pcu')); return; }
        if (t.closest('[data-pcu-close]')) { const d = this.$('pcuDlg'); if (d && d.open) d.close(); this._pcuStop(); return; }
        if (t.closest('#pcuReload')) { this._pcuStop(); location.reload(); return; }

        // account menu (Home / My account[conditional] / Log out) — #77 same-as-student redesign
        if (t.closest('#userBtn')) { const d = this.$('acctDlg'); if (d && !d.open) d.showModal(); return; }
        if (t.closest('#acctClose')) { const d = this.$('acctDlg'); if (d && d.open) d.close(); return; }
        // Home / My account: native <a href> default navigation is swallowed on live Wix (#77 proved),
        // so navigate PROGRAMMATICALLY via window.open('_top'). The real href stays for a11y / right-click.
        const acctExit = t.closest('#acctHome, #acctAccount');
        if (acctExit) {
          e.preventDefault();
          const url = acctExit.getAttribute('href');
          if (url) window.open(url, '_top');
          const d = this.$('acctDlg'); if (d && d.open) d.close();
          return;
        }
        /* PAR-SILENT A1(2026-08-25):原来这里【先关弹窗,再发请求,失败全吞】——
           `.catch(() => {})` 连 console 都没有,家长看到菜单收起就以为登出了,实际仍在登录态。
           🔴 关弹窗必须在【resolve 之后】:弹窗一关就没有地方留痕了(关弹层不是完成动作的证据)。
           成功那一支正常情况下看不到 —— 宿主随即 authentication.logout() + 跳转;
           留着 close() 是为了「宿主没跳转」时不把一个半开的弹窗丢在屏上。 */
        if (t.closest('#logoutBtn') || t.closest('#acctRetry')) {
          if (this.IS_MOCK) {
            const d = this.$('acctDlg'); if (d && d.open) d.close();
            this._toast('You’d be signed out (sample data)');
            return;
          }
          const btn = this.$('logoutBtn'), er = this.$('acctErr');
          if (er) er.hidden = true;
          if (btn) btn.disabled = true;
          this._bridgeCall('logout', {})
            .then(() => { const d = this.$('acctDlg'); if (d && d.open) d.close(); })
            .catch(() => { if (btn) btn.disabled = false; if (er) er.hidden = false; });
          return;
        }

        // timetable month nav (‹ prev · This month · next › + retry)
        const mn = t.closest('[data-mn]');
        if (mn) {
          const dir = mn.getAttribute('data-mn');
          const cur = monthKeyOf(correctedNow());  // :3906 月导航点击处当前月(P4)
          if (dir === 'this') { this._loadMonth(cur); return; }
          if (dir === 'retry') { this._loadMonth(this.S.monthStart || cur); return; }
          const base = parseLocal(this.S.monthStart || cur, '00:00');
          if (isNaN(base)) return;
          this._loadMonth(monthKeyOf(new Date(base.getFullYear(), base.getMonth() + (dir === 'next' ? 1 : -1), 1)));
          return;
        }

        // A8: retry after a load error (host re-runs the snapshot fetch on reload)
        if (t.closest('#errRefresh')) { try { location.reload(); } catch (_) { /* sandboxed */ } return; }
        // 降级横幅的 Refresh:同一个动作(宿主重取 snapshot),给家长一个能自救的出口
        const close = t.closest('[data-close]');
        if (close) { const d = this.$(close.getAttribute('data-close')); if (d && d.open) d.close('cancel'); return; }

        /* PAR-SILENT 族③(2026-08-25):留痕上的 Try again 传 force=true —— staleChild 那支的目标孩子
           **正是**当前活动孩子,不给这个出口会被 `childId === activeChildId 就 return` 的早退吃掉。
           🔴 重试【不摘痕】(#938 gate r1 ①):摘痕的唯一合法时刻是成功 snapshot 到达。 */
        const kr = t.closest('[data-kid-retry]');
        if (kr) { this._pickKid(kr.getAttribute('data-kid-retry'), true); return; }
        const kid = t.closest('.kid[data-kid]');
        if (kid) { this._pickKid(kid.getAttribute('data-kid')); return; }

        const nav = t.closest('[data-sec],[data-goto]');
        if (nav) {
          e.preventDefault();
          const sec = nav.getAttribute('data-sec') || nav.getAttribute('data-goto');
          this.show(sec, { scroll: true });
          return;
        }

        const open = t.closest('[data-open]');
        if (open) {
          const which = open.getAttribute('data-open');   // reuse the canonical dialog-open buttons
          if (which === 'leave') this.$('leaveBtn').click();
          // 'contact' branch removed with the online-change flow (⑤)
          return;
        }

        // lesson reports (#102): row → local detail dialog (no fetch); pager → change page
        const lrep = t.closest('[data-lesson-report]');
        if (lrep) { this._openLessonReport(lrep.getAttribute('data-lesson-report')); return; }
        const lpg = t.closest('[data-lesson-page]');
        if (lpg) { this.S.lessonPage = Math.max(1, parseInt(lpg.getAttribute('data-lesson-page'), 10) || 1); this._renderLessonReports(); return; }

        const rep = t.closest('[data-report]');
        if (rep) { this._openReport(rep.getAttribute('data-report')); return; }

        // ticket reopen ("不同意结案") — MUST run before the .hasreply expand below (the button lives in the row)
        /* 工单读失败的「Try again」:snapshot 由宿主喂,CE 没有重取方法 ⇒ 唯一诚实的重试是让宿主页重载。
           给一个真动作,而不是一句干瞪眼的文案。 */
        if (t.closest('#tkReload') || t.closest('#msgReload') || t.closest('#repReload') || t.closest('#lrReload') || t.closest('#areReload')) { try { location.reload(); } catch (_) { /* sandbox */ } return; }
        const ro = t.closest('[data-reopen]');
        if (ro) { this._reopenTicket(ro.getAttribute('data-reopen'), ro.getAttribute('data-subj') || ''); return; }
        // ticket completionSummary: expand/collapse a row that carries an anonymous team reply
        const tkExp = t.closest('.tkrow.hasreply');
        if (tkExp) { tkExp.classList.toggle('open'); return; }
        // advice "confirm you've seen this" (closed-loop acknowledge; defensive/non-blocking)
        const ack = t.closest('[data-ack]');
        if (ack) { this._acknowledgeUpdate(ack.getAttribute('data-ack'), ack); return; }

        const reset = t.closest('[data-reset]');
        if (reset) {
          const key = reset.getAttribute('data-reset');
          const form = this.$(key + 'Form'), confirm = this.$(key + 'Confirm');
          confirm.classList.remove('on'); form.classList.remove('hidden'); form.reset();
          if (key === 'adv') { this.S.att = null; this._renderAttChip(); this.$('advErr').hidden = true; }
          if (key === 'tk') this.$('tkErr').hidden = true;
          return;
        }
      });

      // account menu opens on Enter/Space (userBtn is a role=button div, not a native button)
      this.sr.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const u = e.target instanceof Element ? e.target.closest('#userBtn') : null;
        if (u) { e.preventDefault(); const d = this.$('acctDlg'); if (d && !d.open) d.showModal(); }
      });

      // timetable view flips month-calendar (≥768) ↔ agenda (<768) at the breakpoint; re-render on cross
      this._mqMonth = this._mqMonth || window.matchMedia('(min-width:768px)');
      this._mqMonth.addEventListener('change', () => this._renderTimetable());

      this.$('menuBtn').addEventListener('click', () => this.$('app').classList.add('nav-open'));
      this.$('scrim').addEventListener('click', () => this.$('app').classList.remove('nav-open'));

      // dialogs: click backdrop to close
      this.sr.querySelectorAll('dialog.pr2-dialog').forEach((d) => {
        d.addEventListener('click', (e) => { if (e.target === d) d.close('cancel'); });
      });
      /* LS-RECORDING-CATCHUP 单 PC:关窗一律拆播放器。🔴 挂 `close` 事件而不是只挂按钮点击 ——
         Esc 与点背景都不经那两颗按钮,只接点击会把 iframe 留在 DOM 里继续持有授权 URL。 */
      this.$('pcuDlg').addEventListener('close', () => this._pcuStop());

      // chip groups: single-select; child chips write back to form state
      const chipGroup = (id, onPick) => {
        this.$(id).addEventListener('click', (e) => {
          const ch = e.target instanceof Element ? e.target.closest('.pr2-chip') : null;
          if (!ch) return;
          this.sr.querySelectorAll(`#${id} .pr2-chip`).forEach((x) => x.setAttribute('aria-pressed', 'false'));
          ch.setAttribute('aria-pressed', 'true');
          if (onPick) onPick(ch);
        });
      };
      chipGroup('advKid', (ch) => { this.S.advChild = ch.getAttribute('data-kid-chip') || null; });
      chipGroup('advType');
      chipGroup('tkKid', (ch) => { this.S.tkChild = ch.getAttribute('data-kid-chip') || null; });
    }

    _chipVal(id) {
      const on = this.sr.querySelector(`#${id} .pr2-chip[aria-pressed="true"]`);
      return on ? (on.getAttribute('data-val') || on.getAttribute('data-kid-chip') || '') : '';
    }

    /* ── advice attachment (contract §C: signed-URL direct upload) ── */
    _renderAttChip() {
      const row = this.$('attRow');
      const a = this.S.att;
      if (!a) {
        row.innerHTML = `<button type="button" class="pr2-btn ghost sm" id="attBtn2"><svg class="pr2-icon" style="width:13px;height:13px"><use href="#i-file"/></svg>Attach a document</button>
          <span class="att-note">PDF, Word or image &middot; up to 10 MB</span>`;
        this.sr.getElementById('attBtn2').addEventListener('click', () => this.$('attInput').click());
        return;
      }
      row.innerHTML = `<span class="attchip"><svg class="pr2-icon"><use href="#i-file"/></svg>
        <span class="fn">${esc(a.file.name)}</span><span class="sz">${esc(fmtSize(a.file.size))}</span>
        <span class="x" role="button" tabindex="0" aria-label="Remove attachment" id="attRemove"><svg class="pr2-icon" style="width:12px;height:12px"><use href="#i-x"/></svg></span></span>
        ${a.status === 'uploading' ? '<span class="att-note">Uploading&hellip;</span>' : ''}`;
      this.sr.getElementById('attRemove').addEventListener('click', () => { this.S.att = null; this._renderAttChip(); });
    }

    /* Upload the picked file for REAL, then hand OUR OWN handle to submitAdviceUpdate.
       Flow(CT-PAR13 冻结件 **v1.1** · 主仓 `origin/main` commit `ec405d69`,#859 已合入
       —— **以那份文件为准,不以任何转述为准**;v1 只活在一条 docs 分支上、从未进 main,别再引它):
         requestAttachmentUploadUrl { childId, fileName, mimeType, sizeBytes }   ← 键白名单,多送一个键整体 VALIDATION_FAILED
           → { uploadUrl, uploadHandle }    uploadHandle = 我方签发的文件身份
           → 浏览器把字节 PUT 到 uploadUrl(一次性签名凭据;CE 从不直连我方后端)
           → 提交时 attachment 送**四个键**:`uploadHandle` + `fileName` / `mimeType` / `sizeBytes`。
       🔴 **四键是「必须带」不是「能带」**(v1.1 §3):`parentValidation.js:143-147` 三键无条件必填,
          **少送任何一个都会整体 `VALIDATION_FAILED`**。`uploadHandle` 替代的是 `fileId` **这一个键**,
          不是替代整个 attachment 对象。⚠️ 这行原本写「只回送 uploadHandle」—— 照那句改代码会当场
          `VALIDATION_FAILED`(v1 §6 同样的歧义烧掉了 #782 两轮 gate,见 v1.1 §8)。
       🔴 回执**只用来判断传成功了没有**,不解析任何字段(契约 §2 红线 + 上面那块墓碑注释)。
       🔴 句柄**原样回送**:不 trim、不改大小写、不做任何归一(契约 §3)——「顺手清洗」会把合法句柄洗成畸形。
       ✅ 动词已定谳(v1.1 §2,生产实测):**PUT 与 POST 都收** —— 同一真实家长号各传一次,
          两次都 200、回执形状一致、`file_size` 都等于真实字节数。**CE 用哪个都行,不需要为契约改动词。**
          (v1 只写「照旧 POST」,是因为契约作者那次真验用的就是 POST —— 从一次成功的观测
          推出了一条比观测更宽的规则。这一跳保持 PUT 不动。)
       ⚠️ 句柄是**一次性消费**(契约 §4.2)⇒ 本函数**不再缓存 done 态**,每次提交都重新签发 + 重传字节。
          旧腿缓存 fileId 是安全的(可反复用),新腿缓存 = 第二次提交必吃 `handle-replayed`:
          家长点 "Try again" 会永远失败,而屏幕上还是同一句「could not be verified」。
          重传的代价 ≤10MB;「按几次都失败」的代价是这个功能不能用。
       FAIL CLOSED:拿不到 url / 拿不到句柄 / 句柄形状不对 / 网络失败 / 非 2xx —— 一律 THROW,绝不伪造。 */
    async _uploadAttachment() {
      const a = this.S.att;
      if (!a) return null;
      a.status = 'uploading'; this._renderAttChip();
      // PAR-13: derive the true MIME (not the browser's empty/octet-stream fallback) so allowed types pass the backend check.
      const payload = { childId: this.S.advChild, fileName: a.file.name, mimeType: mimeFor(a.file.name, a.file.type), sizeBytes: a.file.size };
      const res = await this._api.requestAttachmentUploadUrl(payload);
      // PAR-13 ② error-code split: the backend may RESOLVE an explicit failure envelope { ok:false, error:{ code } }.
      // Surface the REAL code (NOT_BOUND / CHILD_NOT_LINKED / VALIDATION_FAILED / …) so errCopy maps the right
      // message — never collapse every failure into the misleading ATTACHMENT_REJECTED "isn't set up" wall.
      if (res && res.ok === false) throw new Error((res.error && res.error.code) || 'ATTACHMENT_REJECTED');
      // MSG-0070: tolerate an extra { data } wrapper (bridge/webMethod shape) defensively.
      const uploadUrl = res && (res.uploadUrl || (res.data && res.data.uploadUrl));
      const uploadHandle = res && (res.uploadHandle || (res.data && res.data.uploadHandle));
      if (!uploadUrl) throw new Error('ATTACHMENT_REJECTED');   // no signed URL → cannot upload; fail closed
      /* 句柄缺失 或 形状不对 ⇒ fail closed,**绝不回落 fileId**(契约 §5)。
         回落等于让一个畸形句柄把我们踢回旧腿 —— 这单就白做了,而且给了攻击者一个降级开关。
         诊断只打 typeof:句柄本身是凭据面,而本文件的 console 输出是公开产物。 */
      if (typeof uploadHandle !== 'string' || !HANDLE_RE.test(uploadHandle)) {
        try { console.warn('[parent-dashboard] attachment: upload handle missing or malformed', 'type=' + typeof uploadHandle); } catch (_) { /* no-op */ }
        throw new Error('ATTACHMENT_REJECTED');
      }
      if (!this.IS_MOCK) {
        // PUT the REAL file bytes to the one-time signed URL. 回执不再被读取 —— 见上。
        const u = uploadUrl + (uploadUrl.indexOf('?') >= 0 ? '&' : '?') + 'filename=' + encodeURIComponent(a.file.name);
        let resp;
        try { resp = await fetch(u, { method: 'PUT', headers: { 'Content-Type': payload.mimeType }, body: a.file }); }
        catch (_) { throw new Error('WRITE_FAILED'); }          // network / timeout / CORS → transient, offer retry
        if (!resp.ok) throw new Error('ATTACHMENT_REJECTED');   // server refused the bytes
      }
      a.status = 'done';
      a.meta = { uploadHandle, fileName: a.file.name, mimeType: payload.mimeType, sizeBytes: a.file.size };
      this._renderAttChip();
      return a.meta;
    }

    _initForms() {
      const $ = (id) => this.$(id);

      /* attachment picker */
      $('attBtn').addEventListener('click', () => $('attInput').click());
      $('attInput').addEventListener('change', () => {
        const f = $('attInput').files && $('attInput').files[0];
        $('attInput').value = '';
        if (!f) return;
        const typeOk = ATT_TYPES.includes(f.type) || ATT_EXT.test(f.name);
        if (!typeOk) { $('advErrMsg').textContent = 'That file type isn’t supported — please upload a PDF, Word document or an image.'; $('advErr').hidden = false; return; }
        if (f.size > ATT_MAX) { $('advErrMsg').textContent = 'That file is over 10 MB — please attach a smaller one.'; $('advErr').hidden = false; return; }
        $('advErr').hidden = true;
        this.S.att = { file: f, status: 'picked', meta: null };
        this._renderAttChip();
      });
      $('advRetry').addEventListener('click', () => { $('advErr').hidden = true; $('advForm').requestSubmit(); });

      /* share an update (FT-020) — attachment uploads first, then the update rides with uploadHandle */
      $('advForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const note = $('advNote').value.trim();
        if (note.length < 5) { $('advErrMsg').textContent = 'Please write a sentence or two so the tutors know what’s changed.'; $('advErr').hidden = false; return; }
        if (!this.S.advChild) { $('advErrMsg').textContent = 'Please choose which child this is about.'; $('advErr').hidden = false; return; }
        $('advErr').hidden = true;
        const form = $('advForm'); form.classList.add('sending');
        try {
          const attachment = this.S.att ? await this._uploadAttachment() : null;
          const payload = { childId: this.S.advChild, updateType: this._chipVal('advType') || 'other', message: note };
          if (attachment) payload.attachment = attachment;
          const data = await this._api.submitAdviceUpdate(payload);
          $('advReceipt').textContent = (data && data.receiptId) || '';
          form.classList.add('hidden'); form.classList.remove('sending');
          $('advConfirm').classList.add('on');
          $('advConfirm').scrollIntoView({ behavior: 'smooth', block: 'center' });
          $('advNote').value = ''; this.S.att = null; this._renderAttChip();
          /* PAR-22:提交成功与刷新恢复走【同一个函数】—— 见 `_absorbReceipt` 头注。 */
          this._absorbReceipt(data && data.receiptId, data, payload.updateType, payload.childId);
        } catch (err) {
          form.classList.remove('sending');
          if (this.S.att && this.S.att.status === 'uploading') this.S.att.status = 'picked';
          this._renderAttChip();
          $('advErrMsg').textContent = errCopy(err);
          $('advErr').hidden = false;
        }
      });

      /* raise a ticket (FT-042) */
      /* Fill BEFORE anything assigns cat.value (_openAddSubjectTicket / _openLeaveTicket do): assigning a
         value the <select> has no <option> for silently yields '' — topic comes back unselected, no error. */
      fillTopics($('tkCat'));
      $('tkRetry').addEventListener('click', () => { $('tkErr').hidden = true; $('tkForm').requestSubmit(); });
      // 'Request leave' (MSG-0082 D4: leave rides submitTicket, category "Leave") — nudge the parent to put the
      // dates + reason in the free-text detail (no structured date fields; the server parses from the text).
      $('tkCat').addEventListener('change', () => {
        const leave = $('tkCat').value === 'Leave';
        $('tkMsg').placeholder = leave
          ? 'Which dates will your child be away, and why? e.g. Away 12–14 May for a family event.'
          : 'A sentence or two is plenty.';
      });
      $('tkForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const cat = $('tkCat').value;
        const message = $('tkMsg').value.trim();
        if (!cat) { $('tkErrMsg').textContent = 'Please choose what it’s about.'; $('tkErr').hidden = false; return; }
        if (message.length < 5) { $('tkErrMsg').textContent = 'Please tell us a little more so we can help.'; $('tkErr').hidden = false; return; }
        $('tkErr').hidden = true;
        const catLabel = (TK_TOPIC[cat] || [])[0] || 'General question';
        // subject auto-generated: the first line/sentence of the detail (the parent no longer types a separate
        // subject), capped 1–120; falls back to the topic label. Message capped to the backend limit (2000).
        // Keeps the frozen submitTicket shape — the NEW field is `category` (already exists, TKT-A01).
        const firstLine = message.split(/[.!?\n]/)[0].trim().slice(0, 120);
        const subject = firstLine || catLabel;
        const form = $('tkForm'); form.classList.add('sending');
        try {
          const data = await this._api.submitTicket({ childId: this.S.tkChild || null, category: cat, subject, message: message.slice(0, 2000) });
          const ref = (data && (data.ticketId || data.receiptId)) || '';
          $('tkReceipt').textContent = ref;
          const kid = this.S.snap.children.find((k) => k.childId === this.S.tkChild);
          this.S.localTickets.unshift({
            ticketId: ref, ref, subject,
            categoryLabel: catLabel, aboutLabel: kid ? `about ${kid.firstName}` : 'General',
            statusKey: 'open', statusLabel: 'Open', ageLabel: 'now',
          });
          form.classList.add('hidden'); form.classList.remove('sending');
          $('tkConfirm').classList.add('on');
          this._renderTickets();
          $('tkConfirm').scrollIntoView({ behavior: 'smooth', block: 'center' });
          $('tkCat').value = ''; $('tkMsg').value = '';
        } catch (err) {
          form.classList.remove('sending');
          $('tkErrMsg').textContent = errCopy(err);
          $('tkErr').hidden = false;
        }
      });

      /* request leave (MSG-0082 D2): the dedicated leave dialog + submitLeaveRequest bridge are GONE — leave
         now rides submitTicket (category "Leave"). The Timetable "Request leave" button routes to the ticket
         form with that topic preselected (the change handler nudges the detail placeholder to ask for dates). */
      $('leaveBtn').addEventListener('click', () => this._openLeaveTicket());
      $('addSubjBtn').addEventListener('click', () => this._openAddSubjectTicket());   // PAR-ADDSUBJ

      // contact-change flow (FT-041 OTP) removed (⑤): hidden until Twilio/OTP delivery is wired.
      // Everything above stays; the number stays read-only. Restore this block + #ctDlg + the two
      // bridge methods from git history when OTP_DELIVERY_ENABLED flips true.
    }
  }

  customElements.define('parent-dashboard', ParentDashboard);
})();
