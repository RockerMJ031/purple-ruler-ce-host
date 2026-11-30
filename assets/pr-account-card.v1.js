/*!
 * pr-account-card.v1.js — Purple Ruler CE 共享层:付款方账户卡 v1
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * spec:docs/SPEC-SCH-ACCOUNT-CARD-CE-r0.md(pages#2119);读侧形状 = cma CT-ACCOUNT-CARD e2 冻结件第四节(`finance.data.account` 恰 11 键)。
 * 消费者:school-home(Billing & Credits 节)与 trust-dashboard(信托接线另单)。两页取同一份,卡面与判态只住这里。
 *
 * 🔴 判态 accountState(account) 是唯一判据,值域恰四个串(规格勘误 e1 (b)):ok 且形状核全过 ⇒ 'ok';pending_data 且 pendingReason 为三值之一 ⇒ 'pending_data';
 *    unavailable ⇒ 'unavailable';其余一切(非对象、表外态、缺键、表外原因、ok 但形状核任一不过)⇒ 'bad',按「核对中」那一句出,不出任何数。
 *    renderAccountCard 内部用同一个函数判卡态;两页只按它留痕(bad / unavailable),页里不另写判据。
 * 🔴 金额不含税(amountBasis 必须 ex_vat);币种只认 GBP / USD;零张时 currency 为 null、金额不带币种符号。
 * 🔴 不出合同单价、不出逾期、不出上级机构名或数;文案不写邮箱。
 * 🔴 credit 段只在 accountType 为 contract 且 credit 合形时出,Remaining 两页都出、无开关(e1 (c));null 格出破折号,不出 0。
 * 🔴 opts 只读一个键 audience(cma CT-ACCOUNT-CARD e3.2):opts 是普通对象且 audience 严格等于 'trust' ⇒ not_listed 改出 notListedTrust;
 *    其余一切(缺 / null / 数组 / {} / 大小写不同 / 非串)出学校那句,也只影响 not_listed —— 判不出就是今天的样子。
 * 🔴 2026-11-25 SCH-BILLING-VAT-PAIR-CE(规格 docs/specs/SPEC-SCH-BILLING-VAT-PAIR-CE-r0.md VA1;冻结件 cma CT-060 v1.1 第二节):opts 另读一个键 incVat(学校接线传 finance 片的 accountIncVat)。
 *    incVatOf 认作有效 ⇒ Total invoiced 与 Invoiced, not yet marked paid 两行各出不含税(上)与含税(下)两个数、副行去掉「· Excl. VAT」;判不出 ⇒ 与今天逐字同,不留痕。页面不乘税率。
 * 卡节点带 data-acct="<态>",宿主据此留痕。纯函数:零网络、零全局副作用、零模块级状态。
 *
 * 版本契约:`pr-account-card.v1.js` 是冻结文件名;bugfix 原地改 v1,破坏性改动出 v2。
 * 必须登记在 deploy-allowlist.txt 与 scripts/velo-bundle.pages.json —— 不登记 = 线上取不到。
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 */
export const VERSION = 1;

/* 文案表(MJ 2026-11-18 14:01Z 定稿「按照你的文案」):改字只动这里,消费者按常量断言。 */
export const ACCOUNT_COPY = {
  title: 'Account summary',
  subline: 'Invoices since 1 Sep 2026',
  accountType: 'Account type',
  payg: 'Pay as you go',
  contract: 'Contract',
  count: 'Invoices issued',
  total: 'Total invoiced',
  unpaid: 'Invoiced, not yet marked paid',
  creditHead: 'Contract credits',
  original: 'Original',
  bonus: 'Bonus',
  creditTotal: 'Total',
  used: 'Used this month',
  remaining: 'Remaining',
  asOf: 'Figures as of',
  notListed: 'Your account summary is being set up. It will appear here once billing details are connected.',
  checking: 'We’re checking the figures for this account. They’ll appear here once that’s done.',
  parentSettled: 'Invoices for this account are settled by a parent organisation, so no figures are shown here.',
  unavailable: 'Account details couldn’t be loaded right now. Please try again later.',
  notListedTrust: 'There are no invoices to show for this organisation’s own account. Invoices billed directly to member schools aren’t included here.',
  exVat: 'excl. VAT',   // 2026-11-25 SCH-BILLING-VAT-PAIR-CE:配对显示时两个数各带的口径字样(编排者 00:28Z 裁 Q1)
  incVat: 'inc. VAT',
};

/* pendingReason ⇒ 文案键;表外值走 PENDING_DEFAULT。 */
const PENDING_COPY = {
  not_listed: 'notListed',
  checking: 'checking',
  parent_settled: 'parentSettled',
};
const PENDING_DEFAULT = 'bad';
const STATE_COPY = { bad: 'checking', unavailable: 'unavailable' };

const CUR_SIGN = { GBP: '&pound;', USD: '$' };
const ACCT_TYPES = { contract: 1, payg: 1 };
const DASH = '&mdash;';
const YMD = /^\d{4}-\d{2}-\d{2}$/;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => (typeof k === 'string' || typeof k === 'number') && Object.prototype.hasOwnProperty.call(o, k);
const FIN = (v) => Number.isFinite(v);
const NNF = (v) => Number.isFinite(v) && v >= 0;
const NNI = (v) => Number.isSafeInteger(v) && v >= 0;
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const fmtNum = (v) => v.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ok 时的形状核:任一不过 ⇒ 'bad'。accountType 允许 null(那一行不出)。 */
const okFigures = (a) =>
  a.amountBasis === 'ex_vat' &&
  NNI(a.invoicedCount) &&
  (a.invoicedCount === 0 ? a.currency === null : typeof a.currency === 'string' && Object.prototype.hasOwnProperty.call(CUR_SIGN, a.currency)) &&
  NNF(a.invoiced) && NNF(a.sentUnpaid) &&
  a.sentUnpaid <= a.invoiced &&
  typeof a.cutoffDay === 'string' && YMD.test(a.cutoffDay) &&
  Number.isSafeInteger(a.dataAsOfMs) && a.dataAsOfMs > 0 &&
  (a.accountType === null || own(ACCT_TYPES, a.accountType));

export function accountState(a) {
  if (!isObj(a)) return 'bad';
  if (a.state === 'unavailable') return 'unavailable';
  if (a.state === 'pending_data') return own(PENDING_COPY, a.pendingReason) ? 'pending_data' : PENDING_DEFAULT;
  if (a.state === 'ok')
    return okFigures(a) ? 'ok' : 'bad';
  return 'bad';
}

const credOk = (c) => isObj(c) && FIN(c.original) && FIN(c.bonus) && FIN(c.total);

/* 2026-11-25 SCH-BILLING-VAT-PAIR-CE VA1:含税配对判形。a 是 account、v 是 accountIncVat;卡态 ok、币种 GBP、恰三个自有键、vatRate 恰 0.2、
   两数非负有限且各不小于不含税数 ⇒ { invoiced, sentUnpaid };任一不满足 ⇒ null。每个条件单写一行(规格 §七 锚串冻结清单)。 */
const OK_STATE = 'ok';
const INCVAT_RATE = 0.2;
const INCVAT_KEYS = ['vatRate', 'invoiced', 'sentUnpaid'];
function incVatOf(a, v) {
  if (!isObj(a)) return null;
  if (!isObj(v)) return null;
  if (Object.keys(v).length !== INCVAT_KEYS.length) return null;
  if (!INCVAT_KEYS.every((k) => own(v, k))) return null;
  if (v.vatRate !== INCVAT_RATE) return null;
  if (a.currency !== 'GBP') return null;
  if (!NNF(v.invoiced)) return null;
  if (!NNF(v.sentUnpaid)) return null;
  if (v.invoiced < a.invoiced) return null;
  if (v.sentUnpaid < a.sentUnpaid) return null;
  return { invoiced: v.invoiced, sentUnpaid: v.sentUnpaid };
}

/* 伦敦时刻 d MMM yyyy, HH:mm(按分量拼,不依赖区域格式里的逗号与 "at")。 */
function londonTime(ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}`;
}

/* 2026-11-30 BILLING-AMOUNT-READABILITY(MJ 待办第 138 条「这个我选A」):金额由等宽小字改为无衬线 + 等宽数字(tabular-nums)靠右;含税对排时不含税为主(粗)、含税为副(小灰),口径字样缩成小灰字跟在数后。数值与口径不动。 */
const row = (k, label, v, dx = '') =>
  `<div data-row="${k}" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 16px;padding:6px 0;border-top:1px solid var(--pr2-line)"><dt style="color:var(--pr2-ink-500);font-size:13px">${label}</dt>` +
  `<dd style="margin:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;text-align:right${dx}">${v}</dd></div>`;

function creditRows(c, opts) {
  void opts;   // 保留位(e1 (c)):不读任何键
  const C = ACCOUNT_COPY;
  const cell = (v) => (Number.isFinite(v) ? fmtNum(v) : DASH);
  return `<div data-acct-credit style="margin-top:12px"><h3 style="margin:0 0 4px;font-size:13px">${C.creditHead}</h3><dl style="margin:0">` +
    row('original', C.original, cell(c.original)) + row('bonus', C.bonus, cell(c.bonus)) + row('creditTotal', C.creditTotal, cell(c.total)) +
    row('used', C.used, cell(c.usedThisMonth)) + row('remaining', C.remaining, cell(c.remaining)) +
    `</dl></div>`;
}

/* 返回整张卡的 HTML 串(e1 (a))。opts 只读 audience(e3.2,见头注);学校传 {},信托传 { audience: 'trust' }。data-acct 在 pending_data 时细到原因(not_listed / checking / parent_settled)。 */
export function renderAccountCard(a, opts) {
  const C = ACCOUNT_COPY, st = accountState(a), pend = st === 'pending_data', tag = pend ? a.pendingReason : st;
  const trustNL = tag === 'not_listed' && isObj(opts) && opts.audience === 'trust';
  const inc = st === OK_STATE && isObj(opts) ? incVatOf(a, opts.incVat) : null;
  const shell = (inner) => `<section class="pr2-card" aria-label="${C.title}" data-acct="${tag}" style="margin-top:16px"><div class="pr2-card-h"><h2>${C.title}</h2></div><div style="padding:8px var(--pr2-pad) 16px">${inner}</div></section>`;
  if (st !== 'ok') {
    const key = trustNL ? 'notListedTrust' : pend ? PENDING_COPY[a.pendingReason] : STATE_COPY[st];
    return shell(`<p data-acct-msg style="margin:0;font-size:13px;color:var(--pr2-ink-500)">${esc(C[key])}</p>`);
  }
  const sign = a.currency === null ? '' : CUR_SIGN[a.currency];
  const money = (v) => sign + fmtNum(v);
  const vtag = (t) => `<span style="font-size:11px;font-weight:400;color:var(--pr2-ink-500)">${t}</span>`;
  const pair = (exV, incV) => `<span data-acct-vat="ex" style="display:block;font-size:15px;font-weight:600;color:var(--pr2-ink-900)">${money(exV)} ${vtag(C.exVat)}</span><span data-acct-vat="inc" style="display:block;margin-top:2px;font-size:12px;color:var(--pr2-ink-500)">${money(incV)} ${vtag(C.incVat)}</span>`;
  const showCredit = a.accountType === 'contract' && credOk(a.credit);
  const credRows = showCredit ? creditRows(a.credit, opts) : '';
  const typeRow = a.accountType === null ? '' : row('accountType', C.accountType, C[a.accountType]);
  return shell(
    `<p data-acct-sub style="margin:0 0 8px;font-size:13px;color:var(--pr2-ink-500)">${inc ? C.subline : C.subline + ' · Excl. VAT'}</p><dl style="margin:0">` +
    typeRow + row('count', C.count, String(a.invoicedCount)) + row('total', C.total, inc ? pair(a.invoiced, inc.invoiced) : money(a.invoiced), inc ? ';margin-left:auto' : '') + row('unpaid', C.unpaid, inc ? pair(a.sentUnpaid, inc.sentUnpaid) : money(a.sentUnpaid), inc ? ';margin-left:auto' : '') +
    `</dl>${credRows}<p data-acct-asof style="margin:12px 0 0;font-size:12px;color:var(--pr2-ink-500)">${C.asOf} ${londonTime(a.dataAsOfMs)}</p>`);
}
