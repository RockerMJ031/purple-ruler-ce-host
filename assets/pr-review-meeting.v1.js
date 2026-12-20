/*!
 * pr-review-meeting.v1.js — Purple Ruler CE 共享层:「Book a review meeting」顶栏钮 + 预约弹窗 v1
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * spec:pages-V2 `docs/SPEC-REVIEW-MEETING-LINK-r0.md`(pages#1921 合入 9cf0b8c1)。
 * 契约:CT-REVIEW-MEETING v0.1(cma,Architect 2026-11-06 冻结)—— 宿主在既有 `pr-config` 里多喂
 *       一个顶层键 `reviewMeetingUrl`(URL 原串);合形才出键,缺 / 畸形一律不出键。
 * 消费者:school-home 顶栏 与 trust-dashboard 顶栏(同一份;两页各写一份就是 pages#1910 那条疤再来一遍)。
 *
 * 🔴 文案只住本件:四处可见文字(顶栏钮字样 / 弹窗标题 / 正文 / 兜底链接)全取 COPY,
 *    两页产物里 `Book a review meeting` 的 grep 命中数必须是 0。
 * 🔴 合形判据只住本件、只有两道互不冗余的闸:`typeof u === 'string'` 与 `new URL(u).protocol === 'https:'`。
 *    **刻意不写第三道「非空」与第四道「键存在」**:`new URL('')` 与 `new URL(undefined)` 都抛、`undefined`
 *    又过不了类型闸 ⇒ 那两道在这套判据下是等价变异,写了就是两把永远红不了的刀(规格勘误 e1 = gate r1 判死)。
 *    类型闸唯一的牙是**数组**:`['https://…']` 的 toString 能解析成合形 https URL。
 * 🔴 真实预约链接只进 Wix SysConfig(MJ 改),不进本仓任何源码与测试语料;本文件零字面 URL。
 * 🔴 兜底链接**常驻**,不按「iframe 加载失败」分支:跨源 iframe 被 CSP 挡住时拿不到可靠的失败信号,
 *    按它分支等于把判据建在一个判不出的量上。
 * 🔴 零网络、零 localStorage、零埋点、零桥调用 —— 这颗按钮只开一个弹窗。
 *
 * 版本契约:`pr-review-meeting.v1.js` 是冻结文件名,消费者 pin 绝对 Pages URL;bugfix 原地改 v1,破坏性改动出 v2。
 * 必须登记在 deploy-allowlist.txt —— 不登记 = 线上 404。
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 */
export const VERSION = 1;

/* 冻结文案(派单 2026-11-06 16:52 文案 A,逐字;改字只动这里,消费者按常量断言不抄字面)。
   `title` 一串两用:顶栏钮字样与弹窗标题同串(规格 §二 第 6 条)。 */
export const COPY = Object.freeze({
  title: 'Book a review meeting',
  body: 'Questions, ideas or feedback about your students or the programme? Pick a time that suits you and we will talk it through.',
  newTab: 'Book a time',
  close: 'Close',
});

const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups';
const CSS = `
.rm-cta{height:var(--pr2-tap,44px);min-height:var(--pr2-tap,44px);padding:0 14px;border-radius:999px;border:1px solid var(--pr2-line,#e3e0ea);
  background:var(--pr2-card,#fff);color:var(--pr2-ink-900,#17141f);font:inherit;font-size:13px;font-weight:600;cursor:pointer;
  display:inline-flex;align-items:center;max-width:46vw;overflow:hidden;text-overflow:ellipsis}
dialog.pr2-dialog.rm-dlg{max-width:min(720px,92vw);width:100%}
dialog.rm-dlg .pr2-sheet,dialog.rm-dlg .pr2-sheet *{box-sizing:border-box}
dialog.rm-dlg .pr2-sheet{padding:18px;display:flex;flex-direction:column;gap:10px;max-width:100%}
dialog.rm-dlg h2{margin:0;font-size:18px;line-height:1.3}
dialog.rm-dlg p{margin:0;font-size:14px;line-height:1.55;color:var(--pr2-ink-600,#54505e)}
dialog.rm-dlg iframe{width:100%;max-width:100%;height:min(62vh,560px);border:1px solid var(--pr2-line,#e3e0ea);border-radius:12px;background:#fff}
.rm-foot{display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;align-items:center}
.rm-foot a,.rm-foot button{height:var(--pr2-tap,44px);min-height:var(--pr2-tap,44px);display:inline-flex;align-items:center;justify-content:center;
  padding:0 16px;border-radius:999px;font:inherit;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none}
.rm-foot a{background:var(--pr2-brand,#4b2e83);color:#fff;border:0}
.rm-foot button{background:transparent;color:var(--pr2-ink-900,#17141f);border:1px solid var(--pr2-line,#e3e0ea)}
@media (max-width:420px){.rm-cta{max-width:100%;font-size:12px;padding:0 10px}.rm-foot{justify-content:stretch}.rm-foot a,.rm-foot button{flex:1 1 auto}}
`;

/* 合形闸(规格 D3)。出口:合形 ⇒ 原串逐字;其余一切情形 ⇒ null。 */
export function reviewMeetingUrlOf(cfg) {
  const u = cfg !== null && typeof cfg === 'object' ? cfg.reviewMeetingUrl : undefined;
  if (typeof u !== 'string') return null;
  let ok = false;
  try { ok = new URL(u).protocol === 'https:'; } catch (e) { ok = false; }
  return ok ? u : null;
}

function styleOnce(host) {
  const root = host.sr || host.shadowRoot;
  if (!root || root.querySelector('style[data-rm-css]')) return;
  const s = document.createElement('style');
  s.setAttribute('data-rm-css', '1');
  s.textContent = CSS;
  root.appendChild(s);
}

/* 弹窗按宿主缓存一份:点第二次复用同一个 <dialog>,不每次新建一个节点。 */
function dialogOf(host, url) {
  if (host._rmDlg) return host._rmDlg;
  const root = host.sr || host.shadowRoot;
  const dlg = document.createElement('dialog');
  dlg.className = 'pr2-dialog rm-dlg';
  dlg.setAttribute('data-rm-dlg', '1');
  dlg.setAttribute('aria-label', COPY.title);
  const sheet = document.createElement('div');
  sheet.className = 'pr2-sheet';
  const h = document.createElement('h2');
  h.textContent = COPY.title;
  const p = document.createElement('p');
  p.textContent = COPY.body;
  const foot = document.createElement('div');
  foot.className = 'rm-foot';
  const a = document.createElement('a');
  a.setAttribute('data-rm-new', '1');
  a.setAttribute('target', '_blank');
  a.setAttribute('rel', 'noopener noreferrer');
  a.setAttribute('href', url);
  a.textContent = COPY.newTab;
  const close = document.createElement('button');
  close.setAttribute('type', 'button');
  close.setAttribute('data-rm-close', '1');
  close.textContent = COPY.close;
  close.addEventListener('click', () => dlg.close());
  foot.appendChild(a); foot.appendChild(close);
  sheet.appendChild(h); sheet.appendChild(p); sheet.appendChild(foot);
  dlg.appendChild(sheet);
  /* 关了就把 iframe 摘掉:跨源预约页不该在背后继续跑,下次点开重建一个。 */
  dlg.addEventListener('close', () => {
    const old = dlg.querySelector('[data-rm-frame]');
    if (old) old.remove();
  });
  if (root) root.appendChild(dlg);
  host._rmDlg = dlg;
  return dlg;
}

function openDialog(host, url) {
  const dlg = dialogOf(host, url);
  const foot = dlg.querySelector('.rm-foot');
  if (!dlg.querySelector('[data-rm-frame]')) {
    const frame = document.createElement('iframe');
    frame.setAttribute('data-rm-frame', '1');
    frame.setAttribute('title', COPY.title);
    frame.setAttribute('sandbox', SANDBOX);
    frame.setAttribute('loading', 'lazy');
    frame.setAttribute('src', url);
    dlg.querySelector('.pr2-sheet').insertBefore(frame, foot);
  }
  dlg.showModal();
}

/* 真渲染:只有合形时才会被调到(见 mountReviewMeeting)。 */
function render(host, slot, url) {
  styleOnce(host);
  if (host._rmDlg) { host._rmDlg.remove(); host._rmDlg = null; }   // 换配置重装:旧弹窗连同旧 URL 一起丢掉
  slot.textContent = '';
  const btn = document.createElement('button');
  btn.className = slot.getAttribute('data-rm-btn') || 'rm-cta';   // 宿主槽位可声明按钮 class(学校端 = 与 Raise a ticket 同 class);不声明 ⇒ 本件默认 rm-cta(信托端)
  btn.setAttribute('type', 'button');
  btn.setAttribute('data-rm-cta', '1');
  btn.textContent = COPY.title;
  btn.addEventListener('click', () => openDialog(host, url));
  slot.appendChild(btn);
  return btn;
}

/* 宿主唯一入口。合形 ⇒ 装钮并回那颗钮;其余一切情形 ⇒ 槽位清空、返回 null,屏上零个带该值的 src / href。 */
export function mountReviewMeeting(host, slot, cfg) {
  if (!host || !slot) return null;
  const url = reviewMeetingUrlOf(cfg);
  if (!url) { slot.textContent = ''; if (host._rmDlg) { host._rmDlg.remove(); host._rmDlg = null; } return null; }
  return render(host, slot, url);
}
