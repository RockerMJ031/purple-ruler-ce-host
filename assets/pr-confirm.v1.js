/**
 * pr-confirm.v1.js —— 共享薄壳:六类写操作成功后的「提交成功」模态确认层(CE-SUBMIT-LIGHTBOX)。
 *
 * 契约:cma `docs/specs/SPEC-PR-CONFIRM-SHELL-2026-09-12.md` v0.1.2(e55f9d30)。
 * 出处:决策台 NO.3746(MJ 2026-09-11 17:1x 原话「提交之后都显示一个大的 lightbox 而不是一个会消失的文本」)。
 *
 * 公开 API(两个,能力地图 §2 逐字同):`showSubmitConfirm` / `KINDS`。
 *
 * 🔴 三条本壳特有的硬律,改代码前先读:
 *
 * ① **文案只此一表(§三 COPY),壳不提供任何 copy 覆盖口。**
 *    页面要不同措辞 = 去 §三 加一行独立键(如 `ticket_replay`),消费者用 `lineKey` **只选键、不改字**。
 *    传 `opts.copy` 一律**整键忽略** —— 没有覆盖口,就没有借它塞 HTML 的路(V11 钉这一条)。
 *    `lineKey` 由编排者 2026-09-13 09:23 裁定加入,已落 spec v0.1.2 §二/§四(v0.1.1 原稿无此入参)。
 *
 * ② **断点按【容器宽】,不按视口宽**,且 sheet 样式**只由 `[data-confirm-layout="sheet"]` 驱动**。
 *    🔴 不许靠 `pr-design-v2.css` 的 `@media (max-width:640px)`(:1245 那条 dialog→sheet):
 *    CE 嵌在 Wix 里「容器 380 / 视口 1440」是常态,那条 media 根本不触发 ⇒ 手机宽的容器会拿到桌面卡片。
 *    皮仍复用 `.pr2-dialog` 族(不自造第二套弹窗皮),只有布局那几条由本文件按容器宽写死。
 *
 * ③ **不自动关、点遮罩不关**,只 Done / ESC。这是对 `DESIGN-PRINCIPLES.md` 弹窗原则「背景点击关」的
 *    **有意偏离**(MJ 要体感明显),同批已在该文件加例外行 —— 偏离必须写在原则里,不许只在壳里偏离。
 *
 * 形态律:数据一律 `textContent`;`innerHTML` 只用于本文件手写的静态壳。
 * 零身份零租户:只渲染调用方传入的 `opts`;不读 localStorage;不 `console.*` 任何入参值
 * (`keyValue.value` 可能是学生名 = PII)。
 */
'use strict';

/* ── §三 文案真源 —— 只此一表 ────────────────────────────────────────────── */
export const KINDS = ['enrol', 'student_add', 'group_add', 'ticket', 'po', 'ehcp'];

const COPY = {
  enrol:       { title: 'Request received',          line: 'Your enrolment request has been submitted. Our team will be in touch.', keyLabel: 'Reference', cta: 'Check status' },
  student_add: { title: 'Pupil added',               line: 'The pupil has been added to your school. Our team will confirm enrolment.', keyLabel: 'Pupil', cta: 'Back to pupils' },
  group_add:   { title: 'Group request submitted',   line: 'We’ve received the group. Our team will set it up and confirm.', keyLabel: 'Reference', cta: 'Back to groups' },
  ticket:      { title: 'Request submitted',         line: 'We’ve raised a ticket — our team will be in touch.', keyLabel: 'Ticket', cta: 'View tickets' },
  po:          { title: 'PO number saved',           line: 'The PO number is on the invoice enrolment.', keyLabel: 'PO ending', cta: 'Back to billing' },
  ehcp:        { title: 'Document attached',         line: 'The document is on the pupil’s record. Only authorised staff can open it.', keyLabel: 'Pupil', cta: 'Done' },
};

/* 独立键:同 kind 的第二句。消费者按后端信封选键(`lineKey`),不改字。 */
const LINES = {
  ticket_replay: 'Already submitted — this matches ticket X. No new request was created.',
};

/* §四 兜底:kind 缺失/不认识 ⇒ 仍然弹(成功已经发生,隐藏整层比多显一句更坏),判别位落属性上。 */
const UNKNOWN = { title: 'Submitted', line: 'Your request has been submitted.', keyLabel: '', cta: '' };

const DONE_LABEL = 'Done';
const SHEET_MAX_W = 640;      // 容器宽 ≤ 此值 ⇒ sheet(与 pr-po-collect 同判据:量容器,不量 window)
const KEY_MAX = 64;           // keyValue.value 长度上限(超出 ⇒ 不渲染该行,不显截断值)

/* ── §四 入参判据 ────────────────────────────────────────────────────────── */

/* 站内 = 以 / 起,且**用 URL 解析器归一之后**仍与本页同源。
   🔴 **不再逐个字符手判**(gate #1193 r1 判死 SHAPE:failopen)。原判据是「首字符 / 且次字符非 /」,
      它放过 `/\\evil.example`:WHATWG URL 在 special scheme 下把反斜杠**当作 /**,于是它等价于
      `//evil.example` ⇒ 浏览器发到站外。同族还有 `/\t//x` / `/%09//x` / `/\/x` 这一整类 ——
      **逐个补字符是补不完的**,补一个漏一个,而漏掉的那个长得和站内路径一模一样。
   ⇒ 改成让解析器自己归一,再比 origin。抛异常(畸形串)一律拒:判不出 = 不渲染 CTA,
      方向与本文件其余入参判据一致(fail-closed)。 */
function isInternalHref(v) {
  if (typeof v !== 'string' || v.length < 2 || v.charCodeAt(0) !== 47) return false;
  try {
    const base = location.origin;
    return new URL(v, base).origin === base;
  } catch (e) {
    return false;
  }
}

function keyIssue(kv) {
  if (!kv || typeof kv !== 'object') return 'missing';
  const v = kv.value;
  if (typeof v !== 'string') return 'type';
  if (v.trim() === '') return 'blank';
  if (v.length > KEY_MAX) return 'long';
  return null;
}

/* ── 皮:复用 .pr2-dialog 族,只补【按容器宽】的布局两态 ──────────────────── */
const STYLE_MARK = 'data-pr-confirm-style';
const CSS = [
  'dialog[data-pr-confirm]{border:0;padding:0;background:transparent;color:inherit}',
  /* 🔴 必须排在所有 display 规则【之前】读、且带 !important:下面给 CTA/Done 设了 display:inline-flex,
     它会盖掉 [hidden] 自带的 display:none ⇒ 元素带着 hidden 属性却照样可见。
     「不渲染 CTA」是 §四 的坏输入处置,盖掉它等于外链照样点得到(首跑 K-5d/K-5e 当场红)。 */
  'dialog[data-pr-confirm] [hidden]{display:none!important}',
  'dialog[data-pr-confirm]::backdrop{background:var(--pr2-backdrop,rgba(20,16,12,.55))}',
  '[data-pr-confirm] .prc-body{background:var(--pr2-surface,#fff);border-radius:var(--pr2-r-card,14px);',
  'padding:20px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box}',
  '[data-pr-confirm] [data-confirm-title]{margin:0;font-size:1.15rem;line-height:1.3}',
  '[data-pr-confirm] [data-confirm-line]{margin:0;line-height:1.5}',
  '[data-pr-confirm] [data-confirm-key]{margin:0;display:flex;gap:8px;flex-wrap:wrap}',
  '[data-pr-confirm] .prc-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:4px}',
  '[data-pr-confirm] [data-confirm-done],[data-pr-confirm] [data-confirm-cta]{',
  'min-height:var(--pr2-tap,44px);display:inline-flex;align-items:center;justify-content:center;',
  'padding:0 16px;border-radius:999px;box-sizing:border-box;cursor:pointer}',
  /* 🔴 布局两态【只】由本属性驱动 —— 不依赖任何 @media,容器 380 在 1440 视口里也必须是 sheet */
  'dialog[data-pr-confirm][data-confirm-layout="card"]{max-width:min(600px,92vw);width:100%;margin:auto}',
  'dialog[data-pr-confirm][data-confirm-layout="sheet"]{max-width:100vw;width:100%;margin:auto 0 0}',
  'dialog[data-pr-confirm][data-confirm-layout="sheet"] .prc-body{',
  'border-radius:var(--pr2-r-card,14px) var(--pr2-r-card,14px) 0 0;min-height:60vh}',
].join('');

function ensureStyle(root) {
  if (!root || typeof root.querySelector !== 'function') return;
  if (root.querySelector('style[' + STYLE_MARK + ']')) return;
  const st = document.createElement('style');
  st.setAttribute(STYLE_MARK, '');
  st.textContent = CSS;   /* 静态皮,非数据 */
  (root.appendChild ? root : root.ownerDocument.head).appendChild(st);
}

/* ── 主入口 ──────────────────────────────────────────────────────────────── */

/**
 * @param {Element} host 挂载宿主(确认层作为 host 的子节点;单实例按 host 记)
 * @param {{kind?:string, lineKey?:string, keyValue?:{label?:string,value?:string},
 *          cta?:{label?:string, href?:string, onClick?:Function}, returnFocus?:Element}} opts
 * @returns {{close:Function, el:HTMLDialogElement}}
 */
export function showSubmitConfirm(host, opts) {
  if (!host || typeof host !== 'object' || host.nodeType !== 1) {
    throw new Error('pr-confirm: host');
  }
  const o = (opts && typeof opts === 'object') ? opts : {};

  const kind = (typeof o.kind === 'string' && KINDS.indexOf(o.kind) !== -1) ? o.kind : 'unknown';
  const copy = kind === 'unknown' ? UNKNOWN : COPY[kind];

  /* 🔴 unknown 是【硬兜底】:固定文案 + **不消费调用方的任何可选内容**(lineKey / keyValue / cta)。
     gate #1193 r1 判死 SHAPE:spec-drift —— 原来只有 copy 走兜底,而 lineKey/keyValue/CTA 照样被消费,
     于是一个 kind 打错字的调用会弹出「固定标题 + 别的 kind 的独立句 + 一个 CTA」这种谁都没设计过的组合。
     ⚠️ 闭的是**整类**,不是 lineKey 一个:三处入口全部挂在 `known` 上,加第四个可选入参时照挂。 */
  const known = kind !== 'unknown';

  /* lineKey:只选键、不改字;不在表里 ⇒ 回落该 kind 默认句,不报错(spec v0.1.2 §四) */
  const lk = (known && typeof o.lineKey === 'string' && Object.prototype.hasOwnProperty.call(LINES, o.lineKey)) ? o.lineKey : '';
  const line = lk ? LINES[lk] : copy.line;

  const root = host.getRootNode ? host.getRootNode() : document;
  ensureStyle(root === document ? document.head : root);

  /* 单实例:同 host 已有就复用,只换内容,不叠第二层 */
  let dlg = host.querySelector('dialog[data-pr-confirm]');
  const fresh = !dlg;
  if (fresh) {
    dlg = document.createElement('dialog');
    dlg.setAttribute('data-pr-confirm', '');
    dlg.setAttribute('role', 'dialog');
    dlg.className = 'pr2-dialog';
    /* 🔴 静态壳也用 createElement,不用 innerHTML —— 与 pr-po-collect 同一把尺子:
       守卫钉「代码面零 HTML 注入」是【严格 0】,留一处静态用法就只能退化成计数断言,
       而计数断言对「多加一处注入」这种真缺陷是钝的(V8 正是打这一枪)。 */
    const mk = (tag, attrs, cls) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      for (const a of attrs) el.setAttribute(a, '');
      return el;
    };
    const body = mk('div', [], 'prc-body pr2-sheet');
    const h = mk('h2', ['data-confirm-title']);
    const p = mk('p', ['data-confirm-line']);
    const keyRow = mk('p', ['data-confirm-key']);
    keyRow.hidden = true;
    keyRow.appendChild(mk('span', ['data-confirm-key-label']));
    keyRow.appendChild(mk('strong', ['data-confirm-key-value']));
    const actions = mk('div', [], 'prc-actions');
    /* Done = 唯一 primary(DESIGN-PRINCIPLES「每视图仅一个 primary」),CTA 走 ghost */
    const a = mk('a', ['data-confirm-cta'], 'pr2-btn ghost');
    a.hidden = true;
    const btn = mk('button', ['data-confirm-done'], 'pr2-btn primary');
    btn.type = 'button';
    actions.appendChild(a);
    actions.appendChild(btn);
    body.appendChild(h); body.appendChild(p); body.appendChild(keyRow); body.appendChild(actions);
    dlg.appendChild(body);
    host.appendChild(dlg);
  }

  const titleEl = dlg.querySelector('[data-confirm-title]');
  const lineEl = dlg.querySelector('[data-confirm-line]');
  const keyEl = dlg.querySelector('[data-confirm-key]');
  const keyLabelEl = dlg.querySelector('[data-confirm-key-label]');
  const keyValueEl = dlg.querySelector('[data-confirm-key-value]');
  const doneEl = dlg.querySelector('[data-confirm-done]');
  let ctaEl = dlg.querySelector('[data-confirm-cta]');

  const titleId = 'prc-t';
  titleEl.id = titleId;
  dlg.setAttribute('aria-labelledby', titleId);
  dlg.setAttribute('data-confirm-kind', kind);

  /* 布局:量【容器】宽度,不量 window */
  const w = host.getBoundingClientRect().width;
  dlg.setAttribute('data-confirm-layout', w <= SHEET_MAX_W ? 'sheet' : 'card');

  titleEl.textContent = copy.title;
  lineEl.textContent = line;
  /* 运维判别位(spec v0.1.2 §四):选中独立键才写属性;回落/缺省必须【删干净】,否则复用同一 dialog 时会留上一次的键 */
  if (lk) lineEl.setAttribute('data-confirm-linekey', lk); else lineEl.removeAttribute('data-confirm-linekey');
  doneEl.textContent = DONE_LABEL;

  /* keyValue:缺失/非串/空白/超长 ⇒ 整行不渲染(不显 undefined、不显截断值) */
  if (known && keyIssue(o.keyValue) === null) {
    keyLabelEl.textContent = (typeof o.keyValue.label === 'string' && o.keyValue.label) ? o.keyValue.label : copy.keyLabel;
    keyValueEl.textContent = o.keyValue.value;
    keyEl.hidden = false;
  } else {
    keyLabelEl.textContent = '';
    keyValueEl.textContent = '';
    keyEl.hidden = true;
  }

  /* CTA:href 形 = <a>(必须站内相对路径);onClick 形 = <button>;都不合格 ⇒ 整个不渲染 */
  const cta = (known && o.cta && typeof o.cta === 'object') ? o.cta : null;
  const wantLink = !!(cta && isInternalHref(cta.href));
  const wantBtn = !!(cta && typeof cta.onClick === 'function' && cta.href === undefined);
  const tagWanted = wantLink ? 'A' : (wantBtn ? 'BUTTON' : null);
  if (ctaEl && tagWanted && ctaEl.tagName !== tagWanted) {
    const repl = document.createElement(tagWanted);
      repl.className = 'pr2-btn ghost';
    repl.setAttribute('data-confirm-cta', '');
    if (tagWanted === 'BUTTON') repl.setAttribute('type', 'button');
    ctaEl.replaceWith(repl);
    ctaEl = repl;
  }
  if (tagWanted) {
    ctaEl.textContent = (typeof cta.label === 'string' && cta.label) ? cta.label : copy.cta;
    if (wantLink) ctaEl.setAttribute('href', cta.href);
    else ctaEl.removeAttribute('href');
    ctaEl.hidden = false;
    ctaEl.__prcOnClick = wantBtn ? cta.onClick : null;
  } else if (ctaEl) {
    ctaEl.textContent = '';
    ctaEl.removeAttribute('href');
    ctaEl.hidden = true;
    ctaEl.__prcOnClick = null;
  }

  /* 焦点归位:缺省取调用前的活动元素快照 */
  const activeNow = (root && root.activeElement) || document.activeElement;
  const returnTo = (o.returnFocus && o.returnFocus.nodeType === 1) ? o.returnFocus : activeNow;

  function close() {
    if (dlg.open) dlg.close();
    if (returnTo && typeof returnTo.focus === 'function') returnTo.focus();
  }
  dlg.__prcClose = close;

  if (fresh) {
    /* Done 与 ESC(cancel)走同一条 close();遮罩点击【不关】 */
    doneEl.addEventListener('click', () => { dlg.__prcClose(); });
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); dlg.__prcClose(); });
    dlg.addEventListener('click', (e) => {
      /* 目标 == dialog 自身 ⇒ 点在遮罩上 ⇒ 忽略(这一条就是「不点遮罩关」) */
      if (e.target === dlg) return;
      const hit = e.target.closest && e.target.closest('[data-confirm-cta]');
      if (hit && typeof hit.__prcOnClick === 'function') hit.__prcOnClick();
    });
  }

  if (!dlg.open) dlg.showModal();
  if (typeof doneEl.focus === 'function') doneEl.focus();

  return { close, el: dlg };
}
