/**
 * pr-po-collect.v1.js —— 共享薄壳:「报名后 5 个工作日内提交 PO number」的 overview 提示格 + Billing 填写面。
 *
 * 契约:CT-036 v0.1 §二(cma `docs/rules/contracts/CT-036-enr-po-collect-frozen.md`)+ 实施稿
 * `docs/specs/SPEC-PR-PO-COLLECT-SHELL-2026-09-09.md`。双消费者 school-home / trust-dashboard,
 * 页面差异**只**经 opts 与 items 的形状进来(`schoolName` 在场才有那一列),壳零身份、零租户逻辑。
 *
 * 公开 API(v1.1 起**八个**):`mountPoPrompt` / `mountPoForm` / `poNumberIssue` / `PO_MAX` / `PO_RE`
 * + `isPoMissing(row, opts)`(全站唯一的「算不算未完成」谓词;2026-09-29 起只看 PO 号)/ `PO_PENDING_KEYS`(十键冻结面)
 * / `IMPORTANT_ITEM_KINDS`(卡的闭合类型表,渲染真读它)。
 *
 * v1.1 三层边界(CT-038 v0.1.3 Q1,机器可判):**本文件只认 `items[]` + 布尔 opts,永不读信封**。
 * 信封降级键的翻译住 `assets/pr-po-envelope.v1.js`,本文件对它零 import、零引用;
 * 判据 = 本文件与 `tests/pr-po-collect.spec.js` 里那个降级键名的 grep 计数**必须为 0**。
 * 为什么拆:壳的硬边界是「壳 fixture 永不出现那组降级键」,而信封翻译的全部输入就是它 —— 互斥,只能拆。
 * ⚠️ 连这段说明本身也不许写出那个键名的字面 —— 判据是 grep,**解释边界的注释同样会被它数到**
 *    (我第一版写全了键名,自己把计数顶到 3)。想看字面去 `pr-po-envelope.v1.js`,那是它的家。
 *
 * 形态律(取两个消费者里更严的一侧 = trust 页规):innerHTML 只用于本文件手写的静态壳,
 * **数据一律 textContent**(`tests/arch/pr-po-collect-textcontent-only.test.js` 剥注释后代码面零 HTML 注入)。
 * 三断点按【容器宽度】不按 window(CE 嵌在 Wix 里两者不等),与 pr-calendar 同一判据;ResizeObserver 回调按帧合并。
 *
 * 输入判据 `PO_MAX` / `PO_RE` 与后端 `setEnrolmentPoNumber` 逐字同源(跨仓 arch 格读后端真源比对):
 * 壳在调用前先拦,后端再判一次 —— 前端校验管的是「大多数人走的那条路」,不是唯一的路。
 *
 * gate r1(2026-09-09)闭掉的整类,留档免复发:
 *   · 成功回包**必须**带合法 `poNumber`,行内值只取回包,不回显本地输入(回包缺/坏 ⇒ 按失败渲染);
 *   · 无 `poDueDate` 的行**永不**标逾期(缺失 ≠ 逾期),`overdue` 只认 `=== true`;
 *   · 空态三种各异:`none`(真空表)/ `malformed`(有行但没有一行合法)/ `unavailable`(读失败或形状不对);
 *   · 不给 `<input maxlength>`:控件静默截断会把「输了 80 个字」变成「输了 64 个字」,壳看不到超长;
 *   · `truncated:true` 与超过 `RENDER_CAP` 的列表都要**可见**地说「还有没显示的」,不装完整。
 *
 * S19 只读态(CT-036 v0.1.6 :94「CE 侧 writable:false ⇒ 不给壳传 onSubmit,壳按只读渲染」;pages#1167 gate r1
 * 2026-09-12 抓到消费者只省略 onSubmit 而壳仍绘输入 + Save = 只读角色看见一个按了就报错的写入口):
 *   · 表单只读 = `typeof opts.onSubmit !== 'function'` **或** `opts.readonly === true`(两条任一);只读时行内 PO 列
 *     渲染成文本 `[data-po-value]`,**不造** `<input>` / Save / `[data-po-err]`,`[data-po-form]` 打 `data-po-readonly`;
 *   · 提示格只认显式 `readonly === true`(它没有写动作,按钮只是导航;缺 `onOpenBilling` 是接线错,不是只读);
 *   · 只读文本格 `overflow-wrap:anywhere`(gate r1 2026-09-12:64 位连续合法 PO 在 390px 撑宽单列网格 ⇒ 横向溢出;
 *     grid item 默认 `min-width:auto` 取 min-content,连续串没有断词点就顶开 `1fr`;`overflow-wrap:anywhere` 让 min-content 缩到单字符,
 *     所以不另加 cell `min-width:0` —— 变异实测单删它零红,留着就是死 CSS);
 *   · `readonly:'true'` / `1` / `{}` **不是**只读(与 `overdue === true` 同一严格律;写权限真门在后端,壳只管别画假入口)。
 */

export const PO_MAX = 64;
export const PO_RE = /^[A-Za-z0-9 ._\/-]+$/;
/* 订单号形状(velo crmMirrorPush.js / quoteChangeApply.js 生成口径):PR-REQ- 加 6 位大写十六进制。 */
export const ORDER_REF_RE = /^PR-REQ-[0-9A-F]{6}$/;

/** 渲染上限 = 读腿上限(CT-036 §一 ⑤ `listTrustPoPending` 200 命中即 truncated);超过的不画、只提示。 */
const RENDER_CAP = 200;

/**
 * `poPending` 行的**逐字冻结键面**(CT-038 v0.1.3 ④⑤,顺序即冻结顺序)。
 * 真源 = velo `lib/courseEnrolment/poPending.js`,由 pages `tests/arch/po-pending-keys-parity.test.js`
 * 跨仓机器抽取后 `toEqual`(含顺序)钉住 —— **不手抄、不在这里"顺手补一个键"**。
 * 运行时用途:`normItem` 任一键缺 ⇒ 该行归 `null` 被 `rowsOf` 滤掉;整批全滤 ⇒ `emptyKind` 出 `malformed`。
 * 🔴 严格到「键缺就丢行」是刻意的:少一个键意味着**这一行不是契约说的那个形状**,
 *    而半行渲染(拿到的字段照显、拿不到的留白)会把「后端少发了一个字段」画成「这单没这项」。
 * ⚠️ 它只管这十个键;`schoolName` 是 trust 侧独有的可选列,**不在其中**(CT-038 Q2 + 编排者 09-14 06:3x 确认)。
 */
export const PO_PENDING_KEYS = Object.freeze([
  'requestId', 'totalGbp', 'submittedAt', 'poDueDate', 'poNumber',
  'productId', 'overdue', 'poAttachment', 'poNumberSource', 'poEmailReceived',
]);

/**
 * 「未完成重要项目」卡的**闭合类型表**(SPEC §四)。本单只登记一类;新增类型必须先改契约,
 * 壳不接受运行时传入的类型 —— 卡上出现什么条目,只能由这张表决定。
 * 🔴 它必须是**真常量并被渲染真读到**,不是注释里说一句:gate#1216 r1 判死③ —— 我第一版
 *    只在注释里声称有这张表,渲染处却硬编码字面量 ⇒ 删掉/改写这张表,没有任何东西会红。
 *    ★ 判据:**一张「闭合表」只有在渲染真读它时才是闭合的**,否则它只是一句愿望。
 */
export const IMPORTANT_ITEM_KINDS = Object.freeze(['po_missing']);

/** 客户端预拦:服务端门仍是唯一真门,这里只是省一次必败的往返(SPEC §二④)。 */
const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
const UPLOAD_TYPES = Object.freeze(['application/pdf', 'image/jpeg', 'image/png']);

/** 文案集中一处;页面可经 opts.copy 覆盖【整句】,不拼片段。禁示例 PO 号 / 邮箱 / 邮编字面量。
 * 🔴 **`export` 是刻意的**(编排者 2026-09-17 裁 (b)):trust Schools 面的零欠单校卡要说同一句 `emptyNone`,
 *    CE 自己抄一句 = 第二处文案真源(本病治的就是「两处各自漂」)⇒ 让消费者**引用**而不是**复写**。 */
export const COPY = Object.freeze({
  promptTitle: 'PO number needed',
  promptOne: '1 enrolment is waiting for a PO number',
  promptMany: '{n} enrolments are waiting for a PO number',
  promptEarliest: 'Earliest due {d}',
  promptOverdue: '{n} overdue',
  promptOpen: 'Add PO numbers',
  formTitle: 'Purchase order numbers',
  formHint: 'Please add the PO number for each invoice enrolment within 5 working days of submitting it.',
  emptyNone: 'No PO numbers outstanding.',
  emptyMalformed: 'We received your PO list but couldn’t read any of the entries. Please contact the Purple Ruler team.',
  emptyUnavailable: 'We couldn’t load your outstanding PO requests. Please try again in a moment.',
  truncated: 'Showing the first {n} enrolments — there are more. Contact the Purple Ruler team if one you need isn’t listed.',
  colProduct: 'Enrolment',
  colSchool: 'School',
  colTotal: 'Total',
  /* QUOTE-CHANGE-FLOW §3.9(cma `docs/specs/SPEC-QUOTE-CHANGE-FLOW-2026-10-27.md`;MJ 4b + 2a):运营在 X01 改过价的单,
     金额格出两行 Quoted / Adjusted,行下一句提示(逐字冻结)+ 门户现有的提工单入口。 */
  totalQuoted: 'Quoted {amt}',
  totalAdjusted: 'Adjusted {amt}',
  /* 2026-11-25 SCH-BILLING-VAT-PAIR-CE VP1(CT-060 v1.1):Total 格配对显示时两个数各带的口径字样(编排者 00:28Z 裁 Q1)。 */
  exVat: 'excl. VAT',
  incVat: 'inc. VAT',
  adjustedNote: 'This order has been adjusted by our team — please raise a ticket to change it',
  raiseTicket: 'Raise a ticket',
  colDue: 'PO due',
  colPo: 'PO number',
  colSubmitter: 'Submitted by',
  submitterUnknown: '\u2014',
  colPupils: 'Pupils',
  pupilsUnknown: '\u2014',
  dueUnavailable: 'Due date unavailable',
  statusPending: 'Awaiting PO',
  statusOverdue: 'Overdue',
  statusSubmitted: 'Submitted',
  submit: 'Save',
  saving: 'Saving…',
  /* 已提交行先只读、点 Edit 才改(SCH-PO-CARD-OVERDUE-EDIT)。与 attachmentUpload 四键同口径:不在冻结表里,待 Architect 追认。 */
  edit: 'Edit',
  cancel: 'Cancel',
  /* 2026-11-26 SCH-PO-SAVED-SUBMITTED(pages docs/specs/SPEC-SCH-PO-SAVED-SUBMITTED-r0.md 第二节,决策台 NO.8238 / NO.8406):保存成功那一行的读屏句;
     订单号格的读屏标签。英文随页面 PR 交 MJ 过目;与 edit / attachmentUpload 同口径:不在冻结表里,待 Architect 追认。 */
  saved: 'PO number saved.',
  colOrder: 'Order',
  formHintReadonly: 'PO numbers for your invoice enrolments. Only finance or admin users can add or change them.',
  valueNone: 'Not yet provided',
  errRequired: 'Please enter the PO number.',
  errTooLong: 'PO number must be {max} characters or fewer.',
  errChars: 'PO number can only contain letters, numbers, spaces and . _ / -',
  errSave: 'We couldn’t save that just now — please try again.',
  /* 🔴 字段级(后端 `fields:['poNumber']`)的**中性**句(#1241 r1 判死②)。原来复用 `errChars`,那句说的是
     「只能含字母数字…」—— 但提交前同一套 `PO_RE`/`PO_MAX` 已经拦过一遍(`poNumberIssue`),**服务端再报字符集
     在结构上不可能** ⇒ 那句每次出现必然是假的,而真成因是别的(非 invoice 单 / 该单已有 PO / requestId 查不到)。
     ⇒ 这里只说「这个号我们没能接受、请核对后重试」,不替后端猜原因;**永不回显后端 message**(可能带内部事实)。
     待 Architect 追认或改字,与 `attachmentUpload` 四键同口径。 */
  errFieldRejected: 'That PO number wasn’t accepted — please check it with your finance team and try again.',
  /* ── v1.1 附件面(CT-038 v0.1.3 Q5 表:英文字面在契约里冻结,中文引号句是描述不是字面)────
     🔴 `attachmentUnavailable` 与 `attachmentMissing` **逐字不同**是 v0.1.1 的硬要求:
        「我没看全」和「他没传」对用户是两件事,长得一样就等于把前者说成后者。 */
  attachmentUnavailable: 'Attachment status unavailable',
  attachmentMissing: 'Not uploaded',
  attachmentUploaded: 'Uploaded {date}',
  attachmentUploading: 'Uploading…',
  attachmentFailed: 'Upload failed — try again',
  poReceivedByEmail: 'PO received by email',
  attachmentUnavailableCount: 'Attachment status unavailable for {n}',
  importantItemsTitle: 'Important items to complete',
  /* ⚠️ 下面**四**键**不在** CT-038 v0.1.3 Q5 的八键冻结表里 —— 那张表映射的是契约/spec 里出现过的
     中文描述句,而上传控件的按钮字与两条客户端预拦原因在两份文档里都没有对应句子。
     壳自己需要它们才画得出控件,所以先按同表口吻拟,**待 Architect 追认或改字**;
     它们与冻结八键在同一张 COPY 里,CE 可覆盖但不得新造(与八键同规矩)。 */
  attachmentUpload: 'Upload PO',
  errFileTooLarge: 'That file is too large — 10 MB maximum.',
  errFileType: 'Please upload a PDF, JPG or PNG file.',
  colAttachment: 'PO document',
});

const CSS = `
.pr2-po{font:inherit;color:var(--pr2-ink-700,#2b2b2b)}
.pr2-po-prompt{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:12px 16px;border:1px solid var(--pr2-line,#e3ddd0);border-left:4px solid var(--pr2-amber,#b8860b);border-radius:12px;background:var(--pr2-surface,#fff)}
.pr2-po-prompt[data-po-has-overdue]{border-left-color:var(--pr2-red,#b3261e)}
.pr2-po-prompt b{font-weight:600}
.pr2-po-meta{color:var(--pr2-ink-500,#6b6b6b);font-size:12.5px}
.pr2-po-prompt .pr2-po-btn{margin-left:auto}
.pr2-po-btn{min-height:var(--pr2-tap,44px);padding:0 14px;border-radius:10px;border:1px solid var(--pr2-line,#e3ddd0);background:var(--pr2-surface,#fff);cursor:pointer;font:inherit}
.pr2-po-btn[disabled]{opacity:.6;cursor:default}
.pr2-po-btn[data-po-open]{background:var(--pr2-p100,#ece5f8);border-color:var(--pr2-brand,#4b2e83);color:var(--pr2-brand,#4b2e83);font-weight:600}
.pr2-po-form h3{margin:0 0 4px;font-size:15px}
.pr2-po-hint{margin:0 0 12px;color:var(--pr2-ink-500,#6b6b6b);font-size:12.5px}
.pr2-po-empty{padding:12px 0;color:var(--pr2-ink-500,#6b6b6b)}
.pr2-po-trunc{margin:10px 0 0;padding:10px 12px;border-radius:10px;background:var(--pr2-bg,#efeae0);color:var(--pr2-ink-700,#2b2b2b);font-size:12.5px}
.pr2-po-rows{display:grid;gap:10px}
.pr2-po-row{display:grid;gap:6px 12px;padding:12px;border:1px solid var(--pr2-line,#e3ddd0);border-radius:12px;background:var(--pr2-surface,#fff);align-items:center}
.pr2-po-row[data-po-status="overdue"]{border-color:var(--pr2-red,#b3261e)}
.pr2-po-row[data-po-status="submitted"]{opacity:.85}
.pr2-po-cell b{display:block;font-size:11.5px;color:var(--pr2-ink-500,#6b6b6b);font-weight:600;text-transform:uppercase;letter-spacing:.02em}
.pr2-po-status{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;background:var(--pr2-bg,#efeae0)}
.pr2-po-row[data-po-status="overdue"] .pr2-po-status{background:var(--pr2-red,#b3261e);color:#fff}
.pr2-po-row[data-po-status="overdue"] [data-po-due]{color:var(--pr2-red,#b3261e);font-weight:600}
.pr2-po-input-wrap{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.pr2-po-edit-wrap{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.pr2-po-edit-wrap .pr2-po-value{flex:1 1 120px;min-width:0}
.pr2-po-input{min-height:var(--pr2-tap,44px);flex:1 1 160px;min-width:0;padding:0 10px;border:1px solid var(--pr2-line,#e3ddd0);border-radius:10px;font:inherit}
.pr2-po-input[aria-invalid="true"]{border-color:var(--pr2-danger,#b3261e)}
.pr2-po-item{font-size:13px}
.pr2-po-cell--attach{display:flex;flex-direction:column;gap:6px;align-items:flex-start;min-width:0}
.pr2-po-attach-text{overflow-wrap:anywhere}
.pr2-po-attach-link{color:var(--pr2-ink-700,#2b2b2b);text-underline-offset:2px;min-height:var(--pr2-tap,44px);display:inline-flex;align-items:center}
.pr2-po-file{font:inherit;max-width:100%;min-height:var(--pr2-tap,44px)}
.pr2-po-err{flex-basis:100%;color:var(--pr2-danger,#b3261e);font-size:12.5px}
.pr2-po-value{display:block;min-height:var(--pr2-tap,44px);padding:12px 0;line-height:1.35;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;word-break:break-word}
.pr2-po-value[data-po-value=""]{color:var(--pr2-ink-500,#6b6b6b)}
.pr2-po-pupils{display:block;font-size:12.5px;margin-top:2px;overflow-wrap:anywhere}
.pr2-po-ref{display:block;font-size:11.5px;color:var(--pr2-ink-500,#6b6b6b);margin-top:2px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.pr2-po-ok{color:var(--pr2-green,#1d7a4d);font-size:12.5px;font-weight:600;overflow-wrap:anywhere}
.pr2-po-ok:not(:empty){display:flex;align-items:center;gap:6px;margin-top:4px}
.pr2-po-ok:not(:empty)::before{content:"\\2713";content:"\\2713" / ""}
.pr2-po-submitter{display:block;font-size:11.5px;color:var(--pr2-ink-500,#6b6b6b);margin-top:2px;overflow-wrap:anywhere}
.pr2-po-amt{display:block;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.pr2-po-amt[data-po-adjusted]{font-weight:600}
.pr2-po-amt-pair{display:flex;flex-direction:column;gap:2px;min-width:0}
.pr2-po-adj{grid-column:1 / -1;display:flex;gap:8px 12px;align-items:center;flex-wrap:wrap;padding:8px 10px;border-radius:10px;background:var(--pr2-bg,#efeae0);font-size:12.5px}
.pr2-po-adj p{margin:0;flex:1 1 220px;min-width:0;overflow-wrap:anywhere}
/* J2 ≤640 整处不渲染。用 CSS 不用 JS 判档:data-po-cols 在 resize 时实时改(:789),JS 判档要重挂才生效。
   🔴 本段在模板串内,不许写反引号 —— 会当场终止模板串,报错长成 Unexpected identifier,离原因十几行。 */
.pr2-po[data-po-cols="1"] .pr2-po-row{grid-template-columns:1fr}
.pr2-po[data-po-cols="2"] .pr2-po-row{grid-template-columns:1fr 1fr}
.pr2-po[data-po-cols="2"] .pr2-po-cell--po{grid-column:1 / -1}
.pr2-po[data-po-cols="1"] .pr2-po-submitter[data-po-submitter=""]{display:none}
.pr2-po[data-po-cols="3"] .pr2-po-row{grid-template-columns:1.4fr 1fr 1fr 1fr 2fr}
.pr2-po[data-po-cols="3"] .pr2-po-row[data-po-school]{grid-template-columns:1.4fr 1fr 1fr 1fr 1fr 2fr}
`;

/* ── 小工具(全部 textContent;el() 是本文件唯一造节点的口) ─────────────────── */
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = String(text);
  return n;
};
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const fill = (tpl, map) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => (k in map ? String(map[k]) : ''));
const usableStr = (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : '');

function ensureCss(host) {
  const root = host.getRootNode ? host.getRootNode() : document;
  const scope = root && root.querySelector ? root : document;
  if (scope.querySelector('style[data-prpo]')) return;
  const s = document.createElement('style');
  s.setAttribute('data-prpo', '1');
  s.textContent = CSS;
  (scope === document ? document.head : scope).appendChild(s);
}

/** 容器宽 → 列档。量【容器】不量 window;比真实宽度,不取整(640.3 仍是 ≤640 档之外)。 */
function colsOf(host) {
  const w = host.getBoundingClientRect().width || 0;
  return w <= 640 ? '1' : w <= 1024 ? '2' : '3';
}

/** `YYYY-MM-DD` → `7 Sept 2026`;非该形状 ⇒ ''(不猜)。 */
function fmtDay(iso) {
  const m = typeof iso === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** 金额:有限数 ⇒ `£1,234.00`;否则 ''(不编一个数)。 */
function fmtGbp(v) {
  return Number.isFinite(v) ? '£' + Number(v).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
}

/**
 * 归一一行。🔴 形状判据严格:`overdue === true` 且 `poDueDate` 在场才是逾期(缺失 ≠ 逾期),
 * `'true'` / 1 / [true] / {} 都不是;`poNumber` 非串 ⇒ ''。`requestId` 非空串才收(它是行锚点与 onSubmit 的键)。
 */
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** `poAttachment` 归一:`null` 或 `{fid, uploadedAt}` 两者俱全且形状对,否则一律 `null`。 */
function normAttachment(a) {
  if (!isObj(a)) return null;
  /* 🔴 `fid` 的字符集取契约 §一③ `poLink` 正则里那一段(`[A-Za-z0-9_~.-]{1,128}`)——
     因为下面要拿它拼 `<a href>`。**校验放在归一这一道**,不放在拼链接那一道:
     链接只是它的一个用途,而「形状不对的 fid」在任何用途上都不该活着。
     ★ 形状校验不匹配 ⇒ **整条丢弃**(整个 poAttachment 归 null),不做「洗掉坏字符再用」。 */
  const raw = usableStr(a.fid);
  const fid = /^[A-Za-z0-9_~.-]{1,128}$/.test(raw) ? raw : '';
  /* 🔴 `uploadedAt` 出的是**伦敦日历日**(velo `workingDays.londonCalendarDay`,与 `poDueDate` 同一函数),
     CE 不 parse、原样显示。解不开 ⇒ 整个 `poAttachment` 归 null,**不出裸瞬时**(CT-038 §二)。 */
  const uploadedAt = typeof a.uploadedAt === 'string' && ISO_DAY.test(a.uploadedAt) ? a.uploadedAt : '';
  return fid && uploadedAt ? { fid, uploadedAt } : null;
}

/* 学生名判据(CT-047 v1.0 §一 P2 → P3 → P4;CT-038 v0.1.7.2 ③)。下面定界区与 pr-enrolprogress.v1.js 的同名区逐字节相同
   (tests/pr-po-collect.spec.js PO-PUPILS-SAME-VALIDATOR 钉住),改判据两边一起改;壳零引入(po-shell-envelope-boundary ②)⇒ 内联不 import。
   调用前已判过 isObj。 */
// PR-PUPILS-BEGIN
const PUPILS_MORE = '+{n} more';
/* 返回对象不返回字符串:空数组配 0 那份毒值在去掉 P2 后会得到空串,对象让它真的进显示位、刀才打得红。 */
function pupilSummary(c) {
  const n = c.pupilCount, p = c.pupilNames;
  if (!Number.isSafeInteger(n) || n < 1) return null;
  if (!Array.isArray(p) || p.length !== Math.min(3, n)) return null;
  if (!p.every((x) => typeof x === 'string' && x.trim() !== '')) return null;
  const more = n - p.length;
  return { t: p.join(', ') + (more > 0 ? ' ' + PUPILS_MORE.replace('{n}', String(more)) : '') };
}
// PR-PUPILS-END

function normItem(x) {
  if (!isObj(x)) return null;
  /* 🔴 十键任缺即丢行(CT-038 v0.1.3 Q2;破坏格 PO-PENDING-ROW-MISSING-KEY-DROPPED 逐键遍历)。
     判的是**键在不在**,不是值好不好 —— 值的好坏下面各自归一。
     ★ 为什么用 PO_PENDING_KEYS 循环而不是逐键写 `if`:逐键写等于把十键抄第二遍,
       而抄第二遍的那份会先腐烂(parity 守卫只钉数组那一份)。 */
  for (const k of PO_PENDING_KEYS) if (!Object.prototype.hasOwnProperty.call(x, k)) return null;
  const requestId = usableStr(x.requestId);
  if (!requestId) return null;
  const poNumber = usableStr(x.poNumber);
  const poDueDate = typeof x.poDueDate === 'string' && ISO_DAY.test(x.poDueDate) ? x.poDueDate : null;
  /* `poNumberSource` 闭合集外(含畸形字面)⇒ `null`。方向:`null` 让 `isPoMissing` 仍把它算作未完成,
     当成 `'x01'` 才是危险的那一侧 —— 那会把一张真的未完成单从卡上藏掉。 */
  const poNumberSource = x.poNumberSource === 'portal' || x.poNumberSource === 'x01' ? x.poNumberSource : null;
  return {
    requestId,
    productId: typeof x.productId === 'string' ? x.productId : '',
    totalGbp: Number.isFinite(x.totalGbp) ? x.totalGbp : null,
    submittedAt: typeof x.submittedAt === 'string' && ISO_DAY.test(x.submittedAt) ? x.submittedAt : null,
    poDueDate,
    poNumber,
    overdue: x.overdue === true && poDueDate !== null && poNumber === '',
    poAttachment: normAttachment(x.poAttachment),
    poNumberSource,
    /* 🔴 **派生,永不读入参**(CT-038 ④⑤):载荷里塞 `poEmailReceived:true` 不生效。
       它是 `poNumberSource` 的函数,两份真源迟早对不上,而对不上的那天两边都自洽。 */
    poEmailReceived: poNumberSource === 'x01',
    schoolName: usableStr(x.schoolName) || null,
    hasSchool: Object.prototype.hasOwnProperty.call(x, 'schoolName'),
    /* PO-SUBMITTER(CT-038 v0.1.5 ①):school 腿单面可选行键,与 `schoolName` 对称。
       🔴 刻意**不进 `PO_PENDING_KEYS`**:进键面就吃上面那条「任一键缺即丢行」⇒ 不发该键的 trust 腿整表 `malformed`。 */
    submittedByName: usableStr(x.submittedByName) || null,
    hasSubmitter: Object.prototype.hasOwnProperty.call(x, 'submittedByName'),
    /* PO-ROWS-SHOW-PUPILS(CT-038 v0.1.7 ①③):两键是展示用可选键,判不出为 null,永不丢行(不进 PO_PENDING_KEYS)。 */
    pupils: pupilSummary(x),
    adjusted: adjustedOf(x),
    exVat: exVatOf(x),
  };
}

/* 2026-11-25 SCH-BILLING-VAT-PAIR-CE VP1(规格 docs/specs/SPEC-SCH-BILLING-VAT-PAIR-CE-r0.md;CT-060 v1.1 第二节):`totalExVatGbp` 是按条件出现的展示键,
   🔴 不进 PO_PENDING_KEYS(进了旧后端整行丢、整表 malformed)。非负有限数、不大于同行有限的含税 totalGbp 才认;改过价的行由渲染处先判 r.adjusted 走 Quoted / Adjusted 那一格,这里不另判(两道挡同一件事刀打不响,规格勘误 e1);
   否则 null,Total 格照今天只出一个数。页面不乘不除。 */
function exVatOf(x) {
  if (!Object.prototype.hasOwnProperty.call(x, 'totalExVatGbp')) return null;
  const v = x.totalExVatGbp, t = x.totalGbp;
  if (!(typeof v === 'number' && Number.isFinite(v) && v >= 0)) return null;
  if (!(Number.isFinite(t) && v <= t)) return null;
  return v;
}

/* QUOTE-CHANGE-FLOW §3.9:改价两键是**可选键**,不进 PO_PENDING_KEYS(进了老行整行丢)。坏输入三支:
     · `adjustedTotal` 缺 / null ⇒ `null`(照今天只显示 Total 一列,不出提示句);
     · 非负有限数 ⇒ `{ total: 数 }`(Quoted / Adjusted 两行 + 提示句);
     · 在却不是非负有限数(含读腿给的 'unreadable'、负数、字符串数字)⇒ `{ total: null }`:只显示 Quoted 与提示句,
       不把畸形值画成金额,也不把「改过价但值坏了」当成「没改过价」。
   `adjustmentTicket` 去空白后非空才显示,且只跟在 Adjusted 那行后面(没有 Adjusted 行就不显示)。 */
function adjustedOf(x) {
  if (!Object.prototype.hasOwnProperty.call(x, 'adjustedTotal') || x.adjustedTotal == null) return null;
  const t = x.adjustedTotal;
  return { total: typeof t === 'number' && Number.isFinite(t) && t >= 0 ? t : null, ticket: usableStr(x.adjustmentTicket) };
}

/**
 * 「这一单算不算未完成」—— **全站唯一的那一份谓词**(`docs/SPEC-po-submitted-number-only-2026-09-29.md` D1;x01 来路见 M16)。
 * `mountPoPrompt` 的卡、`mountPoForm` 的行状态(含保存成功那一刻)、以及两端 CE 的计数都调它。
 *
 * 🔴 **只看 PO 号**(2026-09-29 回摆,决策载体见上面那份 spec §二;缺陷 NO.008):有号即已提交,附件选填。
 *    v1.1 曾是「号 ∧ 附件」—— 有号没附件的单在学校刷新后从 Submitted 退回 Awaiting PO、首页计数不减。
 * 🔴 谓词只有一份,壳外不许再判一次:两份判定迟早各自演进,而演进开始的那天两边都自洽。
 * `opts` 由调用方续传(三个调用点都在传),当前谓词**不读**它;附件面不可用这一布尔改由
 *    卡上「N 单附件状态读不到」一行与表单每行的附件格去读(见 `mountPoPrompt` / `mountPoForm` 里的 `faceOut`)。
 *
 * @param {object} row  已归一的行(`rowsOf` 的产物)
 * @param {{attachmentFaceUnavailable?: boolean}} [_opts]  保留形参,谓词不读
 */
export function isPoMissing(row, _opts) {
  if (!isObj(row)) return false;
  return row.poNumberSource !== 'x01'
    && row.poNumber === '';
}

/**
 * 三种空分开说,返回 'unavailable' | 'malformed' | 'none' | null(有数据)。
 *   unavailable = 读失败 / `unavailable:true` / `items` 缺或不是数组(形状不对)
 *   malformed   = `items` 是非空数组,但**没有一行**归一得出来 —— 与「真空表」不同形(fail-closed:坏行不许被过滤成 none)
 *   none        = `items` 是空数组
 */
function emptyKind(opts, rows) {
  if (!isObj(opts) || opts.unavailable === true || !Array.isArray(opts.items)) return 'unavailable';
  if (opts.items.length === 0) return 'none';
  return rows.length === 0 ? 'malformed' : null;
}

/** 排序:已提交沉底(仍显示,可覆盖)→ 逾期在前 → poDueDate 升序(null 最后)。 */
function sortRows(rows) {
  return rows.slice().sort((a, b) => {
    /* 🔴「沉底」认的是 `isPoMissing`,不是裸 `poNumber`(pages#1368 r1,2026-09-29):x01 来路无号的行,
       卡与行标签都说已提交,排序若只看号就把它留在「未填」那一层 —— 同一张屏三处消费面各说各话。 */
    const sa = isPoMissing(a) ? 0 : 1, sb = isPoMissing(b) ? 0 : 1;
    if (sa !== sb) return sa - sb;
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    if (a.poDueDate === b.poDueDate) return 0;
    if (a.poDueDate === null) return 1;
    if (b.poDueDate === null) return -1;
    return a.poDueDate < b.poDueDate ? -1 : 1;
  });
}

/* 上传回包 → Wix 媒体引用(PO-UPLOAD-WIXMP,2026-09-29)。**函数体逐字取自报名页 EHCP 那份**
 * (`src/course-enrolment/lib/copy.js` 的同名函数;QE R9 / R10 实测:上传回包是顶层数组、`file_url` 是
 * 存储路径不是引用;回执侧绑的是 `wix:document://v1/<id>/<原名>`,名段 encodeURIComponent;
 * pdf ⇒ document、其余 ⇒ image,对齐后端 ehcpMediaTypeFor)。构造不出 ⇒ 回空串。
 * 🔴 **内联,不 import**:壳零引入(po-shell-envelope-boundary ②)—— 多一个依赖 = 线上多一个请求,
 *    拉不到就整块「加载失败」。两份函数体由 tests/arch/wix-media-ref-parity.test.js 逐字比对,只改一份那天就红。 */
function buildWixMediaRef(j, mimeType) {
  const d = Array.isArray(j) ? j[0] : j;
  if (!d || typeof d !== 'object') return '';
  const direct = d.file_url || d.fileUrl || (d.file && (d.file.file_url || d.file.fileUrl)) || '';
  if (typeof direct === 'string' && /^wix:(image|document|video|audio):\/\//.test(direct)) return direct;
  const raw = (typeof direct === 'string' && direct) || d.file_name || d.fileName || '';
  const orig = d.original_file_name || d.originalFileName || '';
  if (!raw || !orig) return '';
  const id = String(raw).replace(/^\/+/, '').replace(/^ugd\//, '');
  const kind = mimeType === 'application/pdf' ? 'document' : 'image';
  return 'wix:' + kind + '://v1/' + id + '/' + encodeURIComponent(orig);
}
/* 同 EHCP needs-attach.js(QE R11a):平台约在上传回 200 之后 4.5 秒才把回执绑上,立刻 attach 会被
 * 「upload not recorded for this receipt」拒 ⇒ 同一 payload 按 2 / 4 / 8 秒重发,任何失败都重发。 */
const ATTACH_RETRY_MS = Object.freeze([2000, 4000, 8000]);

/**
 * 上传编排(SCH-PO-PANEL,编排者 2026-09-14 21:4x 裁 (b):放共享层,两端共用一份)。
 *
 * 三段:`requestPoUploadUrl` → `POST` multipart 到「签发的 URL + filename 查询参数」→ `attachPoDocument`(收媒体引用)。
 * 🔴 PO-UPLOAD-WIXMP(2026-09-29,QE-Bug 台账那次 UAT 真传:签发 200 → PUT 400 → attach 未调):
 *    wixmp 不收裸 PUT(400 -2100 need original_file_name);文件名进表单字段 ⇒ 回调 500;
 *    唯一 200 且落盘的形状 = 文件名进 query + POST multipart 只带 file 一段、不设 Content-Type
 *    (EHCP bootstrap.js 同一次 A/B 实测)。attach 的 `fileUrl` 是**媒体引用**,永不是签发地址 ——
 *    后端 isWixMediaUrl 门会拒上传地址。
 * 第二参 `opts` 只给直测用(两端消费者不传):`attachRetryMs` 把重发间隔压成 0。
 * 🔴 **为什么必须在壳里而不是各消费者各写一份**:trust 端至今 `onUpload` 零命中 ⇒ 线上
 *    上传控件 0 个(壳里是 `if (readonly || !onUpload) return d;`);而 Trust-CE 解耦单 A
 *    正要写第二份同样的编排。两份真源,第二份永远先腐烂。
 *
 * 🔴 **返回形状必须是 `{ok:true, poAttachment:{fid, uploadedAt}}`** —— `mountPoForm` 的
 *    `settle()` 拿 `normAttachment(res.poAttachment)`,归一不出来就按**失败**渲染。
 *    这条方向是对的(见 settle 的头注:「已上传」一旦显示出去用户就不会再传第二次),
 *    所以这里**绝不自己合成 `uploadedAt`** —— 日期必须是服务端断言的伦敦日历日,
 *    前端造一个出来等于替服务端承诺一件它没说过的事。判不出 ⇒ 按失败回,不放行。
 *
 * 🔴 每一跳都**只信自己校验过的形状**:签发回包缺 `uploadUrl` / PUT 非 2xx / attach 回包缺键,
 *    三种都回 `{ok:false}`,由壳去说「上传失败,再试一次」。不把任意一跳的原始错误透出到屏上
 *    (它可能带 URL、带内部 id)。
 */
/* 🔴 U5 临时收起(SPEC-po-upload-wixmp-2026-09-29 §四 U5;MJ 2026-09-29 08:11 拍「收」):PO 上传三跳在生产上
 * 从未走通(QE-Bug 台账那次 UAT 真传:签发 200 → PUT 400 → attach 未调),修好之前不给学校 / 信托上传控件 ——
 * 显示一个点了必失败的按钮,比不显示更糟。关着时 makePoUploader 回 null ⇒ 壳按既有 `!onUpload` 那一支只显状态文字。
 * 翻回 `true` 与 UAT 真传验收是同一张 PR(规格 §九 ③);那张 PR 的可机判核对项 = `grep -rn U5-OFF tests assets` 命中 0。
 * 第二参 `opts.uploadEnabled` 只给直测用(严格 `true` 才打开;两端消费者不传),让直测在开关关着时仍能跑上传编排本身。 */
const PO_UPLOAD_ENABLED = false;   // U5-OFF
export function makePoUploader(call, opts) {
  if (!PO_UPLOAD_ENABLED && !(isObj(opts) && opts.uploadEnabled === true)) return null;
  if (typeof call !== 'function') return null;   // 判不出 ⇒ 不给 uploader ⇒ 上传控件不渲染(fail-closed)
  const retryMs = isObj(opts) && Array.isArray(opts.attachRetryMs) ? opts.attachRetryMs : ATTACH_RETRY_MS;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /* ⚠️ 这个常量**只装与调用无关的东西**才合法。上传腿的消费面只读 `ok === true`(本文件 `attachCell` 里 `change` 监听那段:
     失败一律落 `data-po-attach-state=failed` 一句话),所以今天没有可丢的信息 —— 与 `makePoSubmit`
     那条 `fields` 腿**不同形**。🔴 但谁哪天想往它挂调用期数据(字段名 / 错误码 / 文件名),必须
     先改成每次新造:挂在共享常量上 = 这一次的值漏进之后每一次失败。判据与格见 `makePoSubmit` 头注。 */
  const FAIL = { ok: false };
  return function upload(requestId, file) {
    if (!requestId || !file || typeof file.name !== 'string') return Promise.resolve(FAIL);
    /* 🔴 gate r1 · semantic —— 第一跳**同步 throw** 原来逃出本函数:`Promise.resolve(call(...))`
       里 `call(...)` 在**参数位**求值,同步抛时 `Promise.resolve` 压根没被调用,异常直接穿出
       `upload()` ⇒ 壳等到的不是 `{ok:false}` 也不是 rejection,是一次同步爆炸。
       `new Promise(res => res(...))` 的执行器把同步 throw 归一成 rejection ⇒ **三种失败形态
       (同步 throw / reject / 兑现但业务失败)走同一出口**。★ 归一层要归一的是「失败」这个类,
       不是我想到的那一种失败。 */
    return new Promise((res) => { res(call('requestPoUploadUrl', { requestId: requestId,
      fileName: file.name, mimeType: file.type || '', sizeBytes: file.size })); })
      .then((u) => {
        /* 🔴 gate r1 · failopen —— 原来只看「有没有 uploadUrl」,不看这跳**说没说自己失败了**。
           反例(实测能走通):`{ok:false, error:'FORBIDDEN', uploadUrl:'…/poison'}` ⇒ 照样 PUT、
           照样 attach、最后回 `ok:true`。显式失败被当成成功,是最坏的那一种。
           🔴 判据是 `ok !== false`(**显式失败必拒**)而**非** `ok === true`:该腿成功时回
           `{uploadUrl, receiptId}` **不带 ok**(一手读 `courseEnrolment.web.js:3499`,与
           `attachPoDocument:3597` 的 `{ok:true, fid}` 刻意不同形)。要求显式 `ok === true` 会把
           **健康回包**判成故障、上传永远做不成 —— 比放过一个假 ok 更确定地坏(同族:把可选键当
           必需,健康的降级回包会被判成故障)。
           ⚠️ 待核(已请编排者转 School-Velo):若确认该腿成功也带 `ok:true`,收紧成 `=== true`
           并同步改桩夹具。**确认之前不许先改桩** —— 桩比生产漂亮 = 测一个不存在的形状。 */
        const url = isObj(u) && u.ok !== false && usableStr(u.uploadUrl);
        if (!url) throw new Error('no upload url');
        const upUrl = url + (url.indexOf('?') === -1 ? '?' : '&') + 'filename=' + encodeURIComponent(file.name);
        const fd = new FormData();
        fd.append('file', file);
        return fetch(upUrl, { method: 'POST', body: fd });
      })
      .then((r) => { if (!r || r.ok !== true) throw new Error('upload failed'); return r.json(); })
      .then((j) => {
        const ref = buildWixMediaRef(j, file.type);
        if (!ref) throw new Error('no media ref');
        const payload = { requestId: requestId, fileUrl: ref };
        /* 回包 `ok:true` 即收、不再重发 —— 缺日期也不重发:后端 attachPoCore 不幂等(每次成功新建一条
           附件行),已确知登记过,重发只会多一行、换不来日期。reject 时判不出登没登记,而回执晚绑是
           reject 最常见的原因 ⇒ 重发;读侧每单只取最新一条附件作胜者,多一行不改变屏上结果。 */
        const attempt = (i) => new Promise((res) => { res(call('attachPoDocument', payload)); })
          .then((a) => (isObj(a) && a.ok === true ? a : Promise.reject(a)))
          .catch((e) => (i < retryMs.length ? wait(retryMs[i]).then(() => attempt(i + 1)) : Promise.reject(e)));
        return attempt(0);
      })
      .then((a) => {
        /* 归一在这里做一次,是为了**在壳内就把「后端没给全」和「上传真失败」分开** ——
           两者对用户都是「失败」,但对我们不是:前者要去补后端,后者要用户重试。 */
        const att = { fid: a.fid, uploadedAt: a.uploadedAt };
        return normAttachment(att) ? { ok: true, poAttachment: att } : FAIL;
      }, () => FAIL);
  };
}

/* PO 号回填的**写腿归一**(刀 A,2026-09-15,Architect NO.3869)。与 makePoUploader 同居一处,
 * 同一个理由:归一逻辑写在消费页里 ⇒ 每个接壳的页各写一份 ⇒ 第二份永远先腐烂。
 *
 * 🔴 **显式失败必拒**:后端出参是 `{ok:true, poNumber, poDueDate}`(一手读 `courseEnrolment.web.js` 的 `setEnrolmentPoNumber` 唯一成功 `return`),
 *    但业务层失败时 webMethod 仍可能**兑现**成 `{ok:false, …}`。原来消费页写的是
 *    `.then((r) => ({ok:true, …}))` —— 根本不看回包说没说自己失败 ⇒ 屏上显示「PO 号已保存」
 *    而后端一个字没写。与上传腿 gate r1 判死的第一跳是**同一族**,一起闭合。
 *
 * 🔴 **`poNumber` 必须真回来了**:「说保存成功却说不出保存的是什么」同样是假成功 ——
 *    壳拿它回填到行上,拿不到就等于让用户看着一个空值以为存住了。
 *
 * 🔴 **三种失败形态走同一出口**(同步 throw / reject / 兑现但业务失败):`call(...)` 在参数位求值,
 *    同步抛时 `Promise.resolve(call(...))` 压根没被调用,异常直接穿出去 —— 壳等到的不是 `{ok:false}`
 *    也不是 rejection,是一次同步爆炸。`new Promise((res) => res(...))` 的执行器把它归一成 rejection。
 *    ★ 归一层要归一的是「失败」这个类,不是我想到的那一种失败。
 *
 * ✅ **`fields` 腿在本函数里(证据就在下面:`fieldsOf` + `fail(e)` 两行;派单出处 = School-CE 提醒 + 编排者 19:4x 单 B 第 1 步)**:trust 端那份 reject 时回
 *    `{ok:false, fields}`,而**壳真的消费它**(本文件 `mountPoForm` 的 `settle()` 里那句 `showErr(fields.includes('poNumber') ? … : c.errSave)`:含 `'poNumber'` ⇒ 框旁字段级错,
 *    否则退中性句;契约 CT-036 :28/:51 P9 同口径)。静默丢掉的表现是「提交失败但不告诉你哪个字段错」,
 *    是最难从线上认出来的那种退化 —— 所以两个失败面都过 `fieldsOf`。
 *
 * 🔴 **失败对象必须每次新造,不许复用一个共享常量**:原来两个出口都回同一个 `const FAIL = {ok:false}`。
 *    往那个对象上挂 `fields` ⇒ **这一次的字段名会留在对象上,漏进之后每一次失败**(「上次哪个字段错」
 *    粘在这次身上)。★ 判别位:**凡是要带调用期数据的返回值,就不能是模块级常量** —— 常量只能装
 *    与调用无关的东西。格「两次失败不串味」钉这一条。
 *
 * ⚠️ 契约 `:28` 说的信封是 `{ok, code, fields}`,**`code` 本函数刻意不透传**:壳今天零消费
 *    (`grep code` 在渲染层无命中),现在加就是无人读的管道;要用时连同壳的消费点一起加。
 */
export function makePoSubmit(call) {
  if (typeof call !== 'function') return null;   // 判不出 ⇒ 不给 onSubmit ⇒ 表单按只读渲染(fail-closed)
  /* 两种失败面都可能带 `fields`:reject 的错误对象(信封可能嵌在 `e.envelope`)与「兑现但 ok:false」的回包。
     取法逐字搬 trust `_envFields`,不是另写一版 —— 两份取法会各自演化。 */
  /* 🔴 `slice()` 不是洁癖(#1241 r1 nit③):原样透出的是**调用方错误对象上的那个数组**,消费者一 `push`
     就改到了别人的对象上;失败对象每次新造的那条纪律到这里就漏了(同族:归一层不许把入参的可变引用当出参)。
     ⚠️ **envelope 在场就以 envelope 为准,不回退去读 `e.fields`**(r1 nit④,刻意):两层混读会让
     「哪一层的 fields 生效」随回包形状变化而不可预测;信封在场却没有 `fields`,正确读法是「这次没有字段级信息」。 */
  const fieldsOf = (e) => {
    const env = isObj(e) && isObj(e.envelope) ? e.envelope : (isObj(e) ? e : null);
    return env && Array.isArray(env.fields) ? env.fields.slice() : [];
  };
  const fail = (e) => ({ ok: false, fields: fieldsOf(e) });
  return function submit(requestId, poNumber) {
    return new Promise((res) => { res(call('setEnrolmentPoNumber', { requestId: requestId, poNumber: poNumber })); })
      /* 🔴 `=== true` 而非 `!== false`(#1241 r1 nit②,**有真源实测**):`setEnrolmentPoNumber` 在
         purple-ruler@origin/main `courseEnrolment.web.js` 的**唯一**成功出栈是
         `{ ok: true, poNumber, poDueDate }` ⇒ 收紧不会把健康回包判成故障。
         (🔴 **锚符号不锚行号**:三轮 gate 里我引的行号偏了四次 —— 后端那棵树也在动。要复核就 grep
          `export const setEnrolmentPoNumber` 找函数、再找它函数体内**唯一**那个 `return { ok: true`。)
         ⚠️ 与上传腿**刻意不同**:`requestPoUploadUrl` 成功时不带 `ok`(见本文件 `makePoUploader` 头注引的那条一手读),那条只能用 `!== false`
         —— 两条腿的判据不同不是不一致,是两个后端出栈形状真的不同。
         ⚠️ **trust 的桩今天仍与生产不同形**:`custom-element/_trust-dashboard-dev.html` 里
         `setEnrolmentPoNumber` 的成功回包**不带 `ok`** ⇒ 一旦 trust 侧迁到本函数,那个桩上每次 Save
         都会渲染成失败。**它随第 2 步接线一并改,不在本单射程**(本单 trust 走的还是页内自写的 onSubmit,
         零消费本函数)。🔴 给接手的人:届时正解是**改桩**(照 `courseEnrolment.web.js:3855` 补 `ok:true`),
         **不是**把这里放松回 `!== false` —— 那等于用桩的形状去撤掉一手读换来的收紧。 */
      .then((r) => ((isObj(r) && r.ok === true && usableStr(r.poNumber)) ? { ok: true, poNumber: r.poNumber } : fail(r)),
        (e) => fail(e));
  };
}

/** 输入判据(与后端逐字同)。返回错误 key 或 ''。 */
export function poNumberIssue(raw) {
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (!v) return 'errRequired';
  if (v.length > PO_MAX) return 'errTooLong';
  if (!PO_RE.test(v)) return 'errChars';
  return '';
}

function copyOf(opts) {
  const o = isObj(opts) && isObj(opts.copy) ? opts.copy : null;
  if (!o) return COPY;
  const out = Object.assign({}, COPY);
  for (const k of Object.keys(COPY)) if (typeof o[k] === 'string' && o[k]) out[k] = o[k];
  return out;
}

function clear(host) { while (host.firstChild) host.removeChild(host.firstChild); }

export function rowsOf(opts) {
  return (isObj(opts) && Array.isArray(opts.items) ? opts.items : []).map(normItem).filter(Boolean);
}

/* ── mount 1:overview 提示格 ─────────────────────────────────────────────── */
export function mountPoPrompt(host, opts) {
  if (!host || typeof host.appendChild !== 'function') return { destroy() {} };
  ensureCss(host);
  clear(host);
  const c = copyOf(opts);
  const rows = rowsOf(opts);
  const kind = emptyKind(opts, rows);
  const faceOut = isObj(opts) && opts.attachmentFaceUnavailable === true;
  /* 计入谓词只有 `isPoMissing` 一份(2026-09-29 起只看号;x01 全不计)。这里不许内联写判定 ——
     v1.1 曾在这里另写一份,卡与行各算各的,同一张屏自相矛盾。 */
  const pending = rows.filter((r) => isPoMissing(r, opts));
  // 缺 / unavailable / malformed / 全已填 ⇒ 零节点(提示格是「有事才出现」的东西,不是空态载体;
  // 三种空的文案由表单 mount 说,提示格不重复说、也不猜)
  if (kind !== null || pending.length === 0) return { destroy() { clear(host); } };

  const overdue = pending.filter((r) => r.overdue).length;
  const dues = pending.map((r) => r.poDueDate).filter(Boolean).sort();
  const box = el('div', 'pr2-po pr2-po-prompt');
  box.setAttribute('data-po-prompt', '');
  box.setAttribute('role', 'status');
  if (overdue > 0) box.setAttribute('data-po-has-overdue', '');
  if (isObj(opts) && opts.truncated === true) box.setAttribute('data-po-truncated', '');
  const readonly = isObj(opts) && opts.readonly === true;   // S19:提示格只认显式 true
  if (readonly) box.setAttribute('data-po-readonly', '');

  const main = el('div');
  /* v1.1:提示格升级成「未完成重要项目」卡(SPEC §四)。条目 = 闭合类型表 `IMPORTANT_ITEM_KINDS`,
     本单只登记一类 `po_missing`;新增类型必须先改契约,壳不接受运行时传入的类型。
     卡标题与条目行是两层:标题说「这里是待办」,条目行说「待办是 PO」—— 合成一句就没法加第二类。 */
  box.setAttribute('data-important-card', '');
  const title = el('b', null, c.importantItemsTitle);
  title.setAttribute('data-po-card-title', '');
  main.appendChild(title);
  /* 条目从闭合表生成 —— 表里有几类就画几条,表被改写/清空当场可见(C-1 守卫钉它)。
     本单表里只有 `po_missing` 一类,它的文案沿用 v1.0 的 `promptTitle`。 */
  const ITEM_COPY = { po_missing: c.promptTitle };
  for (const kind of IMPORTANT_ITEM_KINDS) {
    const item = el('div', 'pr2-po-item', ITEM_COPY[kind] || '');
    item.setAttribute('data-po-item', kind);
    main.appendChild(item);
  }
  const line = el('div');
  const count = el('span', null, pending.length === 1 ? c.promptOne : fill(c.promptMany, { n: pending.length }));
  count.setAttribute('data-po-count', String(pending.length));
  line.appendChild(count);
  main.appendChild(line);
  const meta = el('div', 'pr2-po-meta');
  if (dues.length) {
    const e = el('span', null, fill(c.promptEarliest, { d: fmtDay(dues[0]) }));
    e.setAttribute('data-po-earliest', dues[0]);
    meta.appendChild(e);
  }
  if (overdue > 0) {
    const o = el('span', null, (dues.length ? ' · ' : '') + fill(c.promptOverdue, { n: overdue }));
    o.setAttribute('data-po-overdue', String(overdue));
    meta.appendChild(o);
  }
  if (meta.childNodes.length) main.appendChild(meta);
  /* 附件面不可用时卡上多说一行「N 单的附件状态我读不到」(CT-038 v0.1.1 CE 行为段)。
     🔴 往**可察觉**那边倒:不把「我没看全」画成「都没传」,也不假装一切正常。
     N 数的是「有号、无附件、非 x01」的那些行:附件选填(2026-09-29 起只看号),它们已算提交,
     这一行只如实说「这些单的附件状态读不到」;无号那些已经计进上面的数了。 */
  if (faceOut) {
    const unknown = rows.filter((r) => r.poNumberSource !== 'x01' && r.poNumber !== '' && r.poAttachment === null).length;
    if (unknown > 0) {
      const u = el('div', 'pr2-po-meta', fill(c.attachmentUnavailableCount, { n: unknown }));
      u.setAttribute('data-po-attach-unknown', String(unknown));
      main.appendChild(u);
    }
  }
  box.appendChild(main);

  if (!readonly) {
    const btn = el('button', 'pr2-po-btn', c.promptOpen);
    btn.type = 'button';
    btn.setAttribute('data-po-open', '');
    btn.addEventListener('click', () => { if (isObj(opts) && typeof opts.onOpenBilling === 'function') opts.onOpenBilling(); });
    box.appendChild(btn);
  }
  host.appendChild(box);
  return { destroy() { clear(host); } };
}

/* ── mount 2:Billing 填写面 ──────────────────────────────────────────────── */
export function mountPoForm(host, opts) {
  if (!host || typeof host.appendChild !== 'function') return { destroy() {} };
  ensureCss(host);
  clear(host);
  const c = copyOf(opts);
  const all = sortRows(rowsOf(opts));
  const kind = emptyKind(opts, all);
  const rows = all.slice(0, RENDER_CAP);
  const anySchool = rows.some((r) => r.hasSchool);
  /* CT-038 v0.1.5 ①:任一行有键 ⇒ 列渲染;全部行无键 ⇒ 列不渲染、行数不变。
     🔴 判 `hasSubmitter` **不判值**:值全 `null`(解析整面失败)时列仍在、格显 `—`;只有**键没发**才整列消失。 */
  const anySubmitter = rows.some((r) => r.hasSubmitter);
  /* 学生名判「认不认得出」不判「键在不在」(CT-038 ③):全批认不出 ⇒ 一行都不画。名字只进 textContent,title 只写列名。 */
  const anyPupils = rows.some((r) => r.pupils);
  // 「还有没显示的」两种来源:读腿自报 truncated / 本地超过渲染上限。都要可见,不装完整。
  const partial = (isObj(opts) && opts.truncated === true) || all.length > RENDER_CAP;
  // S19 只读态:没有写回调就没有写入口(契约 CT-036 v0.1.6 :94),显式 readonly===true 亦然;非严格 true 不算
  const fn = isObj(opts) && typeof opts.onSubmit === 'function' ? opts.onSubmit : null;
  const readonly = !fn || (isObj(opts) && opts.readonly === true);

  const wrap = el('section', 'pr2-po pr2-po-form');
  wrap.setAttribute('data-po-form', '');
  wrap.setAttribute('data-po-cols', colsOf(host));
  if (readonly) wrap.setAttribute('data-po-readonly', '');
  wrap.appendChild(el('h3', null, c.formTitle));
  wrap.appendChild(el('p', 'pr2-po-hint', readonly ? c.formHintReadonly : c.formHint));

  if (kind) {
    const text = kind === 'none' ? c.emptyNone : kind === 'malformed' ? c.emptyMalformed : c.emptyUnavailable;
    const e = el('div', 'pr2-po-empty', text);
    e.setAttribute('data-po-empty', kind);
    e.setAttribute('role', kind === 'none' ? 'status' : 'alert');
    wrap.appendChild(e);
    host.appendChild(wrap);
    return { destroy() { clear(host); } };
  }

  const list = el('div', 'pr2-po-rows');
  /* 2026-11-25 SCH-BILLING-VAT-PAIR-CE VP1:合形的不含税数 ⇒ 同一格上下两行,不含税在上、含税在下,各带口径字样;数据一律 textContent。 */
  const pairCell = (r) => {
    const d = el('div', 'pr2-po-cell');
    d.appendChild(el('b', null, c.colTotal));
    const p = el('span', 'pr2-po-amt-pair');
    p.setAttribute('data-po-total', '');
    const ex = el('span', 'pr2-po-amt', fmtGbp(r.exVat) + ' ' + c.exVat);
    ex.setAttribute('data-po-vat', 'ex');
    const inc = el('span', 'pr2-po-amt', fmtGbp(r.totalGbp) + ' ' + c.incVat);
    inc.setAttribute('data-po-vat', 'inc');
    p.append(ex, inc);
    d.appendChild(p);
    return d;
  };
  const cell = (label, text, attr, cls) => {
    const d = el('div', 'pr2-po-cell' + (cls ? ' ' + cls : ''));
    d.appendChild(el('b', null, label));
    const v = el('span', null, text);
    if (attr) v.setAttribute(attr, '');
    d.appendChild(v);
    return d;
  };
  const faceOut = isObj(opts) && opts.attachmentFaceUnavailable === true;
  const onUpload = isObj(opts) && typeof opts.onUpload === 'function' ? opts.onUpload : null;
  /* QUOTE-CHANGE-FLOW §3.9 金额格(改过价的行):Quoted 恒在;Adjusted 只在值判得出时出,工单号只跟在它后面。 */
  const adjCell = (r) => {
    const d = el('div', 'pr2-po-cell');
    d.appendChild(el('b', null, c.colTotal));
    const q = el('span', 'pr2-po-amt', fill(c.totalQuoted, { amt: fmtGbp(r.totalGbp) || '\u2014' }));
    q.setAttribute('data-po-quoted', '');
    d.appendChild(q);
    if (r.adjusted.total !== null) {
      const a = el('span', 'pr2-po-amt', fill(c.totalAdjusted, { amt: fmtGbp(r.adjusted.total) }) + (r.adjusted.ticket ? ' \u00b7 ' + r.adjusted.ticket : ''));
      a.setAttribute('data-po-adjusted', r.adjusted.ticket);
      d.appendChild(a);
    }
    return d;
  };
  /* 行下整宽一条:提示句逐字 + 提工单入口。入口 = 宿主页现有的那颗(`data-open="ticket"`,学校页影子树的委托点击打开同一个
     工单弹窗,不另造表单);只在 `opts.ticketEntry === true` 时画 —— 宿主不传(信托页)或无提工单权限 ⇒ 只有那句话,不画死按钮。 */
  const ticketEntry = isObj(opts) && opts.ticketEntry === true;
  const orderRef = isObj(opts) && opts.orderRef === true;
  const adjNote = () => {
    const d = el('div', 'pr2-po-adj');
    d.setAttribute('data-po-adj-note', '');
    d.appendChild(el('p', null, c.adjustedNote));
    if (ticketEntry) {
      const b = el('button', 'pr2-po-btn', c.raiseTicket);
      b.type = 'button';
      b.setAttribute('data-open', 'ticket');
      b.setAttribute('data-po-raise-ticket', '');
      d.appendChild(b);
    }
    return d;
  };

  /**
   * 附件格(v1.1)。四种可见态互斥,**每种只说一句**:
   *   面不可用 → attachmentUnavailable(零控件、零链接 —— 链接读的是同一个读不到的面)
   *   已上传   → attachmentUploaded + 固定链接
   *   x01 来路 → poReceivedByEmail(邮件收到的 PO,附件在 X01 那边,门户不给上传口)
   *   未上传   → attachmentMissing + 上传控件(只读态 / 没接 onUpload ⇒ 只有文字)
   */
  const attachCell = (r, row) => {
    const d = el('div', 'pr2-po-cell pr2-po-cell--attach');
    d.appendChild(el('b', null, c.colAttachment));
    const txt = el('span', 'pr2-po-attach-text');
    txt.setAttribute('data-po-attach', '');
    d.appendChild(txt);
    if (faceOut) {
      // 🔴 fail-closed 的可见一半:说「读不到」,不说「没传」,更不给一个按了会生出脏数据的按钮。
      txt.textContent = c.attachmentUnavailable;
      d.setAttribute('data-po-attach-state', 'unavailable');
      return d;
    }
    if (r.poNumberSource === 'x01') {
      txt.textContent = c.poReceivedByEmail;
      d.setAttribute('data-po-attach-state', 'email');
      return d;
    }
    const showUploaded = (att) => {
      txt.textContent = fill(c.attachmentUploaded, { date: fmtDay(att.uploadedAt) });
      d.setAttribute('data-po-attach-state', 'uploaded');
      const a = el('a', 'pr2-po-attach-link', c.colAttachment);
      a.setAttribute('data-po-attach-link', '');
      a.href = `https://www.purpleruler.com/attachment?kind=po&fid=${att.fid}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      d.appendChild(a);
    };
    if (r.poAttachment) { showUploaded(r.poAttachment); return d; }

    txt.textContent = c.attachmentMissing;
    d.setAttribute('data-po-attach-state', 'missing');
    if (readonly || !onUpload) return d;   // S19:没有写回调就没有写入口

    const err = el('div', 'pr2-po-err');
    err.setAttribute('data-po-attach-err', '');
    err.setAttribute('role', 'alert');
    err.hidden = true;
    const file = el('input', 'pr2-po-file');
    file.type = 'file';
    file.accept = UPLOAD_TYPES.join(',');
    file.setAttribute('data-po-file', '');
    file.setAttribute('aria-label', c.attachmentUpload);
    let busy = false;
    file.addEventListener('change', () => {
      if (busy) return;
      err.textContent = ''; err.hidden = true;
      const f = file.files && file.files[0];
      if (!f) return;
      /* 客户端预拦两条。**服务端门仍是唯一真门** —— 这里省的是一次必败的往返,不是一道安全边界;
         谁把它当边界,下一个绕过前端的人就直接到达了后端。 */
      if (typeof f.size === 'number' && f.size > UPLOAD_MAX_BYTES) {
        err.textContent = c.errFileTooLarge; err.hidden = false; file.value = ''; return;
      }
      if (UPLOAD_TYPES.indexOf(f.type) < 0) {
        err.textContent = c.errFileType; err.hidden = false; file.value = ''; return;
      }
      busy = true; file.disabled = true;
      txt.textContent = c.attachmentUploading;
      d.setAttribute('data-po-attach-state', 'uploading');
      const fail = () => {
        busy = false; file.disabled = false; file.value = '';
        txt.textContent = c.attachmentFailed;
        d.setAttribute('data-po-attach-state', 'failed');
      };
      const settle = (res) => {
        /* 🔴 成功 = `ok:true` **且**回包带一个归一得出来的 `poAttachment`;显示的日期只取回包。
           与 PO 号那条同一判据(本文件 gate r1 2026-09-09 留档):回包缺 / 坏 ⇒ 按失败渲染 ——
           它可能根本没落库,而「已上传」一旦显示出去,用户就不会再传第二次了。 */
        const att = isObj(res) && res.ok === true ? normAttachment(res.poAttachment) : null;
        if (!att) { fail(); return; }
        busy = false;
        file.remove();
        err.remove();
        showUploaded(att);
        row.setAttribute('data-po-attached', '');
      };
      let done = false;
      const once = (fn2) => (v) => { if (done) return; done = true; fn2(v); };
      const timer = setTimeout(once(() => fail()), 30000);   // 上传比填字慢,给 30s;永不 settle 也要放人走
      let p;
      try { p = Promise.resolve(onUpload(r.requestId, f)); } catch (_e) { clearTimeout(timer); once(fail)(); return; }
      p.then(once((v) => { clearTimeout(timer); settle(v); }), once(() => { clearTimeout(timer); fail(); }));
    });
    d.appendChild(file);
    d.appendChild(err);
    return d;
  };

  /* 🔴 行状态与卡计数**共用同一个谓词**(gate#1216 r1 判死②):第一版这里只看 `poNumber`,
     于是「有号但没附件」的行在卡上算未完成、在行上却标成 `submitted` —— 同一张屏自相矛盾,
     而两处各自都「说得通」。★ 谓词只有一份,不是说「写在一个函数里」,是说**每个消费点都去调它**。 */
  const statusOf = (r) => (!isPoMissing(r, opts) ? 'submitted' : r.overdue ? 'overdue' : 'pending');
  const statusText = (s) => (s === 'submitted' ? c.statusSubmitted : s === 'overdue' ? c.statusOverdue : c.statusPending);

  for (const r of rows) {
    const row = el('div', 'pr2-po-row');
    row.setAttribute('data-po-row', r.requestId);
    row.setAttribute('data-po-status', statusOf(r));
    if (anySchool) row.setAttribute('data-po-school', r.schoolName || '');
    const prod = cell(c.colProduct, r.productId, 'data-po-product');
    if (anyPupils) {
      const pp = el('div', 'pr2-po-pupils', r.pupils ? r.pupils.t : c.pupilsUnknown);
      pp.setAttribute('title', c.colPupils);
      prod.appendChild(pp);
    }
    if (anySubmitter) {
      /* J2:有名显名;判不出 >640 显 `—`、≤640 整处不渲染(CSS 按 data-po-cols 做)。
         🔴 次级行**不是第 7 列**:加列要动三档 `grid-template-columns`,会压窄 PO 输入框 —— 这表唯一的交互目标。 */
      const sub = el('div', 'pr2-po-submitter', r.submittedByName || c.submitterUnknown);
      sub.setAttribute('data-po-submitter', r.submittedByName || '');
      sub.setAttribute('title', c.colSubmitter);
      prod.appendChild(sub);
    }
    /* SCH-PO-SAVED-SUBMITTED 第二节:行上订单号 —— 只在宿主显式 `orderRef: true`(学校页)时画;取既有键 requestId,
       合 `^PR-REQ-[0-9A-F]{6}$` 才出(不合 ⇒ 不出,不显示内部 id)。信托页不传 ⇒ 与今天逐字同。 */
    if (orderRef && ORDER_REF_RE.test(r.requestId)) {
      const ref = el('div', 'pr2-po-ref', r.requestId);
      ref.setAttribute('data-po-ref', r.requestId);
      ref.setAttribute('title', c.colOrder);
      prod.appendChild(ref);
    }
    row.appendChild(prod);
    if (anySchool) row.appendChild(cell(c.colSchool, r.schoolName || '', 'data-po-school-name'));
    row.appendChild(r.adjusted ? adjCell(r) : r.exVat !== null ? pairCell(r) : cell(c.colTotal, fmtGbp(r.totalGbp), 'data-po-total'));
    row.appendChild(cell(c.colDue, r.poDueDate ? fmtDay(r.poDueDate) : c.dueUnavailable, 'data-po-due'));
    const st = el('div', 'pr2-po-cell');
    const pill = el('span', 'pr2-po-status', statusText(statusOf(r)));
    pill.setAttribute('data-po-status-text', '');
    st.appendChild(pill);
    row.appendChild(st);

    const po = el('div', 'pr2-po-cell pr2-po-cell--po');
    po.appendChild(el('b', null, c.colPo));
    if (readonly) {
      // 只读:值当文本,零控件、零监听。空值给固定句(不是空白格 —— 空白格分不清「没填」和「没渲染」)
      const v = el('span', 'pr2-po-value', r.poNumber || c.valueNone);
      v.setAttribute('data-po-value', r.poNumber);
      po.appendChild(v);
      row.appendChild(po);
      row.appendChild(attachCell(r, row));
      if (r.adjusted) row.appendChild(adjNote());
      list.appendChild(row);
      continue;
    }
    const iw = el('div', 'pr2-po-input-wrap');
    const input = el('input', 'pr2-po-input');
    input.type = 'text';
    input.setAttribute('data-po-input', '');
    // 🔴 刻意不设 maxlength:控件静默截断会把超长输入变成「看起来合法」,壳必须看见原值并明确拒绝
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-label', c.colPo);
    // 输入框始终存着已保存的号:建行预填、Cancel 还原、保存成功写回 —— 进编辑态不再另行预填
    if (r.poNumber) input.value = r.poNumber;
    const btn = el('button', 'pr2-po-btn', c.submit);
    btn.type = 'button';
    btn.setAttribute('data-po-submit', '');
    const cancel = el('button', 'pr2-po-btn', c.cancel);
    cancel.type = 'button';
    cancel.setAttribute('data-po-cancel', '');
    const err = el('div', 'pr2-po-err');
    err.setAttribute('data-po-err', '');
    err.setAttribute('role', 'alert');
    err.hidden = true;
    iw.appendChild(input); iw.appendChild(btn); iw.appendChild(err);
    po.appendChild(iw);
    /* SCH-PO-SAVED-SUBMITTED:成功句节点建行时就在(空),成功时才写字 ⇒ 读屏把它当「内容变了」念;点 Edit 清空,整卡重绘自然没有。 */
    const ok = el('div', 'pr2-po-ok');
    ok.setAttribute('data-po-saved', '');
    ok.setAttribute('role', 'status');
    ok.setAttribute('aria-live', 'polite');
    po.appendChild(ok);
    row.appendChild(po);
    row.appendChild(attachCell(r, row));

    /* 已提交行首屏只读 + Edit,点了才进编辑态(防手滑改掉已交的号)。两个态的节点只挂一个进 DOM、不用 hidden,
       「屏上有几个输入框」与「DOM 里有几个」同一口径。整卡重绘 ⇒ 按 statusOf 回首屏态,未保存的输入丢弃。 */
    const gated = statusOf(r) === 'submitted';
    const ew = el('div', 'pr2-po-edit-wrap');
    const val = el('span', 'pr2-po-value');
    const edit = el('button', 'pr2-po-btn', c.edit);
    edit.type = 'button';
    edit.setAttribute('data-po-edit', '');
    ew.appendChild(val); ew.appendChild(edit);
    const setMode = (on) => {
      val.textContent = r.poNumber || c.valueNone;
      val.setAttribute('data-po-value', r.poNumber);
      if (on) { iw.insertBefore(cancel, err); ok.textContent = ''; }   // SCH-PO-SAVED-SUBMITTED:再点 Edit ⇒ 上一次的成功句清掉
      const cur = on ? ew : iw;
      if (cur.parentNode === po) po.replaceChild(on ? iw : ew, cur);
      if (on) input.focus();
    };

    const showErr = (msg) => { err.textContent = msg; err.hidden = false; input.setAttribute('aria-invalid', 'true'); };
    const clearErr = () => { err.textContent = ''; err.hidden = true; input.removeAttribute('aria-invalid'); };
    let busy = false;   // 🔴 闸挂在行实例上、置在发出之前;then/catch 各自释放。disabled 只是可见性。
    const submit = () => {
      if (busy) return;
      clearErr();
      const issue = poNumberIssue(input.value);
      if (issue) { showErr(fill(c[issue], { max: PO_MAX })); return; }
      const value = input.value.trim();
      busy = true; btn.disabled = true; cancel.disabled = true; input.disabled = true; btn.textContent = c.saving;
      const release = () => { busy = false; btn.disabled = false; cancel.disabled = false; input.disabled = false; btn.textContent = c.submit; };
      const settle = (res) => {
        release();
        // 🔴 成功 = `ok:true` **且**回包带合法 `poNumber`;行内值只取回包,不回显本地输入。
        //    回包缺 / 坏 ⇒ 不许假报成功(它可能根本没落库),按失败渲染。
        const saved = isObj(res) && res.ok === true ? usableStr(res.poNumber) : '';
        if (saved && poNumberIssue(saved) === '') {
          input.value = saved;
          /* 🔴 先写回行模型,再过同一个谓词(NO.008 · 2026-09-29):`statusOf` 读的是闭包里的 `r`,
             不先写回就按旧的空号算出 pending —— 保存那一刻与刷新后又对不上。标签与 pill 都不写字面。 */
          r.poNumber = saved;
          r.overdue = false;   // 有号即不逾期,与归一处同一口径
          const st = statusOf(r);
          row.setAttribute('data-po-status', st);
          pill.textContent = statusText(st); setMode(false);
          ok.textContent = c.saved;
          return;
        }
        // 信封:fields 指到 poNumber ⇒ 框旁;其它一律中性句,**永不回显 message**
        const fields = isObj(res) && Array.isArray(res.fields) ? res.fields : [];
        showErr(fields.includes('poNumber') ? c.errFieldRejected : c.errSave);
      };
      let done = false;
      const once = (f) => (v) => { if (done) return; done = true; f(v); };
      const timer = setTimeout(once(() => settle(null)), 10000);   // 永不 settle 也要放人走
      let p;
      try { p = Promise.resolve(fn(r.requestId, value)); } catch (_e) { clearTimeout(timer); once(() => settle(null))(); return; }
      p.then(once((v) => { clearTimeout(timer); settle(v); }), once(() => { clearTimeout(timer); settle(null); }));
    };
    btn.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    input.addEventListener('input', clearErr);
    edit.addEventListener('click', () => setMode(true));
    cancel.addEventListener('click', () => { input.value = r.poNumber; clearErr(); setMode(false); });
    if (gated) setMode(false);
    if (r.adjusted) row.appendChild(adjNote());
    list.appendChild(row);
  }
  wrap.appendChild(list);
  if (partial) {
    const t = el('p', 'pr2-po-trunc', fill(c.truncated, { n: rows.length }));
    t.setAttribute('data-po-truncated', '');
    t.setAttribute('role', 'status');
    wrap.appendChild(t);
  }
  host.appendChild(wrap);

  // ResizeObserver 风暴按帧合并:同一帧多次回调只量一次、只写一次属性(rAF 合并)。
  let ro = null;
  let raf = 0;
  if (typeof ResizeObserver === 'function') {
    ro = new ResizeObserver(() => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const next = colsOf(host);
        if (wrap.getAttribute('data-po-cols') !== next) wrap.setAttribute('data-po-cols', next);
      });
    });
    ro.observe(host);
  }
  return { destroy() { if (ro) ro.disconnect(); if (raf) cancelAnimationFrame(raf); clear(host); } };
}
