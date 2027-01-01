/*!
 * pr-provision-extend.v1.js — Purple Ruler CE 共享层:provision 到期视图 + Extend 估价 v1
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * 契约:CT-056 v0.1 冻结件(cma `docs/rules/contracts/CT-056-PROVISION-EXTEND-v0.1-frozen.md`)§六;
 * 规格 `docs/specs/SPEC-PROVISION-EXTEND-REMINDER-2026-10-26.md` 判定点 D9 / D10 / D11 / D17。
 * 2026-11-14 起算日:CT-056 v0.1.21 勘误 §五(学生型目标:回包 earliestStartDate ⇒ 起算日框,默认 / 最小都是它;gap === true ⇒ 框下一句;
 *   键在而坏 ⇒「价格待确认」;到期卡底部指路句;近期结束段改标题与副句)。规格 SPEC-EXTEND-ACE-ANYTIME-2026-11-14。
 * 2026-11-14 补选在家 / 在校:CT-056 v0.1.19 勘误 §2.3(报价回包 lfhMissing ⇒ 价行与条款之间每名学生一道三选一,无默认、没选全禁提交;写腿多带 learningFromHome)。
 * 2026-11-03 精确报价:CT-056 v0.1.13 勘误 §四 + v0.1.14 勘误(tc = { version, title, bodyHtml },同报名页 getActiveTerms)+ 规格 `docs/specs/SPEC-PXR-EXACT-QUOTE-2026-11-03.md` §3.4 (f) / D9(估价行整段照抄)。
 * 消费者:school-home(Overview 到期卡 · Pupils END 格 · Extend 弹窗,运行时 import 同一 URL)。
 *
 * 🔴 只按契约键渲染:到期标白名单 `amber / red / ended` + `daysLeft` 整数,`endSource:'unknown'` 单独一形;
 *    其余一律不画(枚举外 band、字符串天数都不画 —— 判不出就不渲染,不猜)。
 * 🔴 到期卡**不判** `items` 是不是数组:那道闸只在宿主一处(D10 唯一执行点在宿主 wire/provisions.js),
 *    这里收到非数组直接不画、交还宿主 —— 两处都判 = 删掉宿主那道闸也照绿,闸就没了牙。
 * 🔴 入口集合由宿主给(`acts(item)` 回动作名数组),这里只画认得的动作名;共享组的入口恒空在宿主判(CT-017 M-J′)。
 * 🔴 估价行与提交钮无关:拒码 ⇒ 提示形,请求抛 ⇒ 红 + 留痕 `ext:quote-failed`,两者都不禁提交钮。
 *    只有 quote 成功而 `calendar.breaksOffered` 不是数组时,经 `onReady(false)` 请宿主禁提交钮(D17)。
 * 🔴 金额只从回包 pence 整数算,不在本件里补任何价、折扣或常量。
 * 🔴 2026-11-04 PXQ-BREAKS-WINDOW-CE:假期区只列与本次延期窗口相交的段(判据与后端 extendOrder.js windowBreaksOf 同口径,
 *    闭区间);窗口算不出 ⇒ 与 breaksOffered 非数组同一条 D17 路(不画 + 禁提交)。
 * 所有文本 textContent 写入;到期标是 HTML 串(宿主同步模板拼接用),其内文本一律转义。零网络、零全局副作用。
 *
 * 2026-11-22 SPLIT PR-B(规格 `docs/SPEC-PXR-EXTEND-SPLIT-r0.md`;NO.8238 裁甲):补项输入与人数句进 `pr-provision-extend-fill.v1.js`、Add support 一支进
 *   `pr-provision-extend-addsup.v1.js`,用到才经宿主注入的 `loadPart` 取;本件仍零网络,闭集判断、各道闸、派生 / 加购 / 联系人四格留本件。
 * 版本契约:`pr-provision-extend.v1.js` 是冻结文件名,消费者 pin 绝对 Pages URL;bugfix 原地改 v1,破坏性改动出 v2。
 * 必须登记在 deploy-allowlist.txt —— 不登记 = 线上 404。
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 */
export const VERSION = 1;

const EXACT_NOTE = 'Final price — your confirmation email will follow';
const EXACT_UNAVAILABLE = 'Price unavailable — Purple Ruler will confirm cost';
const ccr = (n) => (n / 100).toFixed(2);

/* 文案表:CT-056 §6.3 六键逐字 + §五 END_DATE_UNKNOWN 那句逐字;前五键按 v0.1.13 勘误 §四 逐字(tcLabel 待定字,先用契约稿);
   tcWhy 照抄报名页 TC_MUST_ACCEPT(既有灰钮原因句);其余为本件补的界面短语。
   `<n>` / `<id>` 是占位,由 fill() 替换。消费者按常量断言,不抄字面。 */
/* 2026-12-30 EXT-WHY-BLOCKED:公开支持邮箱只写这一处,各句引用。这一行行尾不挂注释:tests/trust-overview-parity.spec.js 按整行认常量。 */
const SUPPORT = 'support@purpleruler.com';
export const COPY = Object.freeze({
  enrolledElsewhere: 'Extend their {X} course instead. To return to Academy, contact us.',   // NO.9689(MJ 12-19 定 B,编排者默认句):改短,只一处 {X}
  estimateNote: EXACT_NOTE,
  estimateUnavailable: EXACT_UNAVAILABLE,
  creditAfter: 'Your credit balance will be <n> after this extension.',   // PXR-CREDIT-FACE-CE(CT-056 v0.1.46 第三节):<n> = 后端 afterCcr;下一句 = 余额读不出
  creditUnread: 'Credit balance can’t be read right now — you can still submit.',
  tcLabel: 'I agree to the Terms and Conditions',
  enterHint: 'To submit, select the "Request extension" button.',   // PXR-ENTER-HINT(编排者 2026-11-26 18:5xZ 定文案逐字)
  orderPlaced: 'Order <id> placed — confirmation email on its way',
  tcWhy: 'Please read and accept the terms and conditions before submitting.', resultHanded: 'Extension sent to our team. We couldn\'t confirm the price automatically, so we\'ll confirm it with you by email.', resultOk: 'Extension requested', resultBad: 'Extension not sent', resultClose: 'Close',
  /* PXR-RESULT-TWO-STATE(2026-11-25,MJ 15:3xZ 回「可以」,逐字;<name> / <id> 是变量):只在确定的两态用,其余照上面两句。 */
  outPlacedH: 'Extension request submitted', outPlacedT: 'Your request for <name> has been received. Order reference: <id>. A confirmation email has been sent to you. No further action is needed.',
  outNoneH: 'Extension request not submitted', outNoneT: `Nothing has been sent and no order was created. Please try again. If it fails again, contact ${SUPPORT}.`,   // EXT-RESULT-BOX(NO.8204;MJ 18:0x):resultHanded = 已转人工那一支结果框正文
  lfhRequired: 'Select where each pupil will learn',
  lfhPupil: 'Pupil <n>',
  nothingEnding: 'Nothing ending in the next 28 days',
  noEndDate: 'No end date on file',
  academyBreaks: 'Term breaks follow the Purple Ruler calendar',
  noBreaksInWindow: 'No term breaks fall in this extension',
  unknownFooter: '<n> provisions have no end date on file',
  dateUnknown: "Pick a date — we don't have an end date on file",
  title: 'Ending soon',
  ended: 'Ended', stopped: 'Stopped',   // stopped:2026-12-04 SCH-STOPPED-LABEL(MJ 定字面甲)
  extend: 'Extend',
  viewAll: 'View all <n>',
  unavailable: 'End dates are temporarily unavailable',
  badDate: 'Pick an end date after the current one',
  pickEnd: 'Pick the new end date for the custom extension.',
  endBad: 'Please enter a valid end date.',   // ADDSUP-EVO-C:Evolve 弹窗结束日不是真日期(MJ 2026-11-20 定稿)
  badBreaks: 'We could not check the term breaks — Purple Ruler will confirm them',
  /* ESI-CE(CT-056 v0.1.24 §三 / v0.1.24.1 §三):以下英文为草拟,随实施 PR 交 MJ 过目。 */
  fillFirst: 'Complete the details below to see the price',
  fillWhy: 'Complete these details to continue: <n>',
  /* 2026-12-09 EXT-GO-REACT(决策台 NO.9000 生产缺陷,MJ 17:52Z 定稿 a–f):提交钮点了一定有反应 —— 总述 + 缺项名(缺项名与屏上标签同字)+ 原来静默的三类状态句。 */
  goWhy: 'To send this request, complete: <n>.', missDesc: 'Updated focus areas', missEnd: 'New end date', missLfh: 'Where each pupil will learn', missRoute: 'Learning route', missTc: 'Terms and conditions',
  waitWhy: 'Updating the price — please wait a moment.', noPriceWhy: 'We can’t show a price for these details yet, so this can’t be sent. Check the details above or try again.',
  endWhy: 'Enter a new end date after <d>.',
  /* MJ 17:57Z「如果有很多信息 要视觉分区」:缺项两项及以上 ⇒ 总述起头(goHead)+ 按三组分行;组名为草拟,随 PR 交 MJ 过目。 */
  goHead: 'To send this request, complete:', grpCourse: 'Course details', grpWhere: 'Learning location and terms', grpWho: 'Contact details', goFail: 'Something went wrong preparing this request. Please close this window and try again.',
  fillErr: 'Check this entry',
  schedDay: 'Day',
  schedStart: 'Start time',
  schedAdd: 'Add another hour',
  schedRemove: 'Remove',
  derivedTitle: 'Current details',   /* 2026-12-04 EXT-PW(NO.8642,规格 docs/specs/SPEC-SCH-EXT-PASTWEEK-CONFIRM-CE-r0.md 第十节问 1–5,MJ 12:5xZ 定):下面五句逐字 */ pwOk: 'These lesson times are correct', pwWhy: 'Please confirm the lesson times before submitting.', pwChange: 'Need different times? 【Enrol for a new course】. Changing times may mean a different teacher.', pwWait: 'Loading this pupil\'s timetable and price…', pwReason: 'We couldn\'t confirm this pupil\'s weekly timetable from their recent lessons. Please enter it below.',
  addonsTitle: 'Add-ons (optional)', sumEnd: 'New end date',
  finName: 'Finance contact name',
  finEmail: 'Finance contact email', itName: 'IT contact name (optional)', itEmail: 'IT contact email',
  recentTitle: 'Stopped or ended provisions',   // 2026-11-30 MJ 待办第 140 条「乙」:段里也收提前停课、原单未到期的学生(CT-056 e2 第 3 条),标题照实;副句未动
  /* 2026-11-30 MJ 待办第 142 条「不要附句了这句话足够清洗」:段副句 recentSub 整行撤掉,只留标题(编排者 15:52Z 转)。 */
  startLabel: 'Start date',
  gapNotice: "A gap before the new start date means we can't guarantee the same teacher.",
  endedPointer: 'Provisions that have already ended can be extended from the 【Pupils】 section.',
  ownBlockTitle: 'Your organisation’s own enrolments',
  pending: 'Extension requested', pendingTo: 'Extension requested · to <d>',   // 2026-11-25 EXTEND-PENDING-CE:MJ 18:57Z 定甲(日期 d Mmm,不带年)
  /* CT-056 v0.1.20 §六:四句逐字(规格第 8a 条;【】= 链接文字,方括号不显示)。 */
  orderWhole: 'This extends the whole order as it is, with one end date for all subjects. To change subjects, groups or pupils, 【make a new enrolment】.',
  teacherHint: 'Extend at least 14 days before the end date and we can usually keep the same teacher. After that, we can\'t guarantee the same teacher.',
  orderEndDiffers: 'The subjects in this order currently end on different dates. Extending will set the same end date for all of them. If you need different end dates, 【make a new enrolment】 instead.',
  orderExpired: 'This order has ended and can\'t be extended. 【Make a new enrolment】 to continue.',   // 2026-12-12 SCH-ORDER-ENDED-NO-EXTEND(MJ「已经结束不能续了 只能新报名」):结束次日起就不能续,去掉原来 14 天的说法
  ordersTitle: 'Group orders',
  /* CT-056 v0.1.57 3.3:订单型弹窗组清单四句逐字。 */
  pickTitle: 'Groups to extend', pickDone: 'Extended', pickEnded: 'Ended', pickNone: 'Choose at least one group.', pickGroup: 'Group <n>',
  noPupils: 'No pupils listed',
  ordersIncomplete: 'We can’t show all your group orders right now',
  /* GROUPNOW-C(CT-056 v0.1.28 第七节 / v0.1.29.1 第三节;pages docs/SPEC-SCH-GROUPNOW-EXTEND-CE-r0.md):以下英文为草拟,随实施 PR 交 MJ 过目。 */
  groupCount: 'This extension covers the <n> pupils currently in this group.',   // 2026-12-10 MJ 待办 200 定甲:组型按组按小时计价、不乘人数,旧句「Priced for …」像按人头收(NO.9135)
  /* 2026-12-10 GLC(CT-056 v0.1.60;规格 docs/specs/SPEC-SCH-EXT-LESSON-COUNT-CE-r0.md 第十节,MJ 待办 204 定乙):价格框金额之后的节数句与银行假日句逐字。 */
  /* 2027-01-01 SCH-EXT-OTHER-GROUPS(规格 docs/specs/SPEC-SCH-EXT-OTHER-GROUPS-r0.md 2.3 节,MJ 2027-01-01 定稿,逐字)。 */
  ogTitle: 'Other groups ending soon', ogGroup: 'Some pupils in this group are also in the groups below. Each group is extended separately, so please check whether these need extending too.',
  ogOrder: 'Some pupils on this order are also in the groups below. Each group is extended separately, so please check whether these need extending too.', ogPupil: 'This pupil is also in the groups below. Each group is extended separately, so please check whether these need extending too.',
  lessonsSay: 'Covers <n> lessons.', lessonsOne: 'Covers 1 lesson.', bankHolSay: 'Not included (bank holiday): <d>.',
  ctYes: 'Yes', ctNo: 'No',   // 2026-12-10 CT-056 v0.1.59:组续不再问隔周,隔周五句随输入删(规格 docs/specs/SPEC-SCH-GROUPNOW-PASTWEEK-CE-r0.md)
});
/* GROUPNOW-C(CT-056 v0.1.29.2 第二节):已续的组 —— 报价回包 exactRefuse 与写腿同名码共用这一句(一处定义,两处引用)。 */
const GROUP_ALREADY = 'This group has already been extended. The new dates will show here once they are confirmed.';

/* CT-056 v0.1.19 §2.3:题面与三个选项逐字沿用报名页那一题(course-enrolment lib/schedule.js 的 STU_LEVELS 题面与 LFH_OPTS,去掉「还没选」那一项);
   值 = 报名页同一组机器值,逐字。两处逐字相同由 provision-extend-exact.spec.js 的 LFH-ASK-CE-COPY-PARITY 格守。 */
export const LFH_ASK = Object.freeze({ label: 'Learning location', opts: Object.freeze([['home', 'At home'], ['school', 'At school'], ['both', 'Both']]) });
const LFH_MAX = 200;
/* SPEC-ENR-HOMEWORK-PREF-r0 第 2.1 节句子表 / CT-056 v0.1.68 §2.3:Academy 续课每名学生必答一问(学习路线),字逐字照句子表第 1–8 行。
   勘误 e2(只 Year 10 / 11 出题):要问谁由后端按并入补项后的年级定、只列在回包 routeAsk 里,弹窗不读年级;第 3 行 {N} 恒为 20,第 3b 行不可达、件里不收;
   值 = 写腿 learningRoute 的三个值。两处逐字相同由 provision-extend-exact.spec.js 的 ROUTE-EXT-CE-COPY-PARITY 格对规格句子表守。 */
export const ROUTE_ASK = Object.freeze({ label: "Which learning route suits this student?", opts: Object.freeze([['confidence', "Confidence route — simpler content, no homework by default"], ['progress', "Progress route — a short homework task (about {N} minutes) after each lesson, checked at the start of the next"], ['not_sure', "Not sure yet — we'll start on the Confidence route and confirm with you after the first few lessons"]]),
  why: "Choose a learning route for this student to continue.", daily: "Where a group has lessons every day, homework is set 2–3 times a week rather than after every lesson.", notes: Object.freeze(["Both routes have the same lesson time and price. You can switch later by raising a ticket.", "Homework is only set where it suits the learner. Tutors check with each learner first, and if it causes stress or the learner stops engaging, they stop and let you know."]) });
/* 勘误 e2:只 Year 10 / 11 出题,Progress route 的时长恒为 20 分钟(句子表第 3 行 {N})。 */
const ROUTE_MINS = 20;

/* CT-056 §五 原因码闭集(十个)。闭集内 ⇒ 后端明确拒了 ⇒ 估价行提示形;闭集外(INTERNAL / 超时 / 桥没路由)⇒ 请求失败,红 + 留痕。 */
const REFUSED = new Set(['NOT_OWNER', 'PROVISION_NOT_FOUND', 'INVALID_END_DATE', 'END_DATE_UNKNOWN', 'INVALID_BREAKS',
  'PRICE_MISSING', 'HOURS_UNKNOWN', 'CALENDAR_UNAVAILABLE', 'VALIDATION_FAILED', 'DUPLICATE_PENDING_REQUEST']);
/* 2026-12-30 EXT-WHY-BLOCKED(决策台 NO.10323;规格 docs/specs/SPEC-SCH-EXT-WHY-BLOCKED-r0.md 2.2 节,英文句 MJ 2026-12-30 定稿,逐字):
   提交钮灰着时按原因各说一句。句子只从 WHY_OF 这一张表取,表外的码、缺失、不是字符串一律 later;Add support 弹窗不走这张表。
   EXT_DATES_OVERLAP(CT-056 v0.1.73)只认按学生续的算价回包 exactRefuse 里逐字恰等的那一个。
   OVERLAP_WHEN_OPEN:重叠而钮能点时钮旁写不写那一句(规格 2.4 节开关甲),关 = 不写。
   CLOSE_LOG:没提交就关窗时,调不调宿主传进来的 onClosed(开关乙);MJ 2026-12-30 定「留」⇒ 开。宿主没传就什么也不发。 */
const WHY = Object.freeze({
  later: `We couldn’t work out the price just now. Close this window and open Extend again. If it still doesn’t work, contact ${SUPPORT}.`,
  manual: `We can’t price this extension online. Contact ${SUPPORT} and we’ll arrange it with you.`,
  overlap: `These dates overlap this pupil’s current order. Contact ${SUPPORT} and we’ll sort it out with you.`,
  refill: 'We couldn’t use these details: <n>. Check them and try again.',
  part: 'Part of this form didn’t load. Close this window and open Extend again.',
  end: 'Pick an end date after the current one.', noEnd: 'Pick a date — we don’t have an end date on file.',
  already: 'This group has already been extended, so there’s nothing more to send.',
  sending: 'Sending your request — please keep this window open.',
  mail: '<n> (check the address)', noPrice: 'Price unavailable',
});
/* 上报只放行契约 CT-056 v0.1.74 第一、三节写死的值,逐字比(2026-12-31 gate r1,pages#3205:按字形放行会把大写的名字带出去)。
   拒码:名单外有值 ⇒ other,原文不带;空 / 缺 ⇒ 没有拒码。TIMEOUT 不在这张表里:它只由页面自己判,回包里写着这个字也算名单外。产品:名单外 ⇒ 空串(后端记 other)。 */
const LOG_REFUSE = new Set(['EXT_QUOTE_FAILED', 'EXT_DATES_OVERLAP', 'EXT_FILL_NEEDED', 'EXT_MANUAL_REVIEW', 'EXT_ENROLLED_ELSEWHERE', 'EXT_INPUT_BAD', 'EXT_ORDER_NOT_FOUND', 'EXT_ORDER_AMBIGUOUS',
  'EXT_ORDER_UNREADABLE', 'EXT_ORDERS_TRUNCATED', 'EXT_CREDIT_UNREADABLE', 'EXT_LFH_MISSING', 'EXT_ROUTE_MISSING', 'EXT_SUBJECT_HOURS_SHORT', 'EXT_YEAR_GROUP_BAD', 'EXT_PRODUCT_UNRESOLVED',
  'EXT_PUPILS_UNAVAILABLE', 'EXT_GROUP_ALREADY_EXTENDED', 'EXT_GROUP_ROWS_TRUNCATED', 'NOT_OWNER', 'PROVISION_NOT_FOUND', 'INVALID_END_DATE', 'END_DATE_UNKNOWN', 'INVALID_BREAKS', 'PRICE_MISSING',
  'HOURS_UNKNOWN', 'CALENDAR_UNAVAILABLE', 'VALIDATION_FAILED', 'FORBIDDEN', 'INTERNAL']);
const LOG_PRODUCT = new Set(['academy', 'compass', 'blueprint', 'distinction', 'evolve', 'catg']);
/* 拒包按归一前的原始码 rawCode 判(2026-12-31 gate r2:页桥归一会把数组、空串、缺码都变成字符串码);TIMEOUT 只认页桥打的 noReply 标记;两样都没有又没有 code 的(页面自己抛的错)⇒ other。 */
const codeName = (c) => (c === undefined || c === null || c === '' ? '' : LOG_REFUSE.has(c) ? c : 'other');
const OVERLAP = 'EXT_DATES_OVERLAP', ALREADY_CODE = 'EXT_GROUP_ALREADY_EXTENDED', OVERLAP_WHEN_OPEN = false, CLOSE_LOG = true;
const WHY_OF = new Map([['INVALID_END_DATE', WHY.end], ['END_DATE_UNKNOWN', WHY.noEnd], [OVERLAP, WHY.overlap], [ALREADY_CODE, WHY.already],
  ...['EXT_ORDER_NOT_FOUND', 'EXT_ORDER_AMBIGUOUS', 'EXT_MANUAL_REVIEW', 'EXT_LFH_MISSING', 'EXT_ROUTE_MISSING', 'EXT_INPUT_BAD', 'EXT_ENROLLED_ELSEWHERE',
    'PRICE_MISSING', 'HOURS_UNKNOWN', 'NOT_OWNER', 'PROVISION_NOT_FOUND', 'VALIDATION_FAILED'].map((c) => [c, WHY.manual])]);
const ACT_LABEL = { provisionExtend: COPY.extend };
const BANDS = ['amber', 'red', 'ended'];
const TONE = { amber: 'amber', red: 'red', ended: 'ghost', unknown: 'ghost' };

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fill = (tpl, n, at = '<n>') => tpl.replace(at, String(n));
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
/* 本件自带的少量版式(只用 pr-design-v2 的 token,不引页面样式):渲染时往宿主所在的 root(shadow root / document)注入一次。2026-12-04 EXT-MODAL-ALIGN(NO.8642):补项块与提示句跨弹窗两栏整行;只读配置按标签 / 值两列;加购勾选框与字同排、不吃 .pr2-field label 的大写;Add another hour 靠左不撑满。 */
const STYLE = '.pr2-why.pxr-why{font-size:13.5px;line-height:1.45;color:var(--pr2-ink-900)}.pr2-why.pxr-why.pxr-why-on{font-weight:600;color:var(--pr2-red)}.pr2-dialog [data-pxr-miss][data-pxr-miss]{outline:2px solid var(--pr2-red);outline-offset:3px;border-radius:8px;box-shadow:0 0 0 4px var(--pr2-red-bg)}.pxr-why .pxr-whyh,.pxr-why .pxr-whyg{display:block}.pxr-why .pxr-whyg{margin-top:3px;padding-left:10px;border-left:3px solid var(--pr2-red-bg);font-weight:500}.pxr-why .pxr-whyg b{font-weight:700}'
  /* MJ 17:58Z「还有按钮要有视觉重点」:弹窗提交钮未就绪(aria-disabled,点得到、点了列缺项)仍要一眼看得出是主操作 —— 实底主色只变淡到 .6(设计系统通用 .45 太淡),指针照常;就绪时就是实底主按钮。 */
  + '.pr2-sheet-f .pr2-btn.primary[aria-disabled="true"]:not([aria-busy="true"]){opacity:.6;cursor:pointer}'
  + '.pxr-body{padding:4px var(--pr2-pad) 14px}.pxr-list{list-style:none;margin:0;padding:0}'
  + '.pxr-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;padding:8px 0;border-top:1px solid var(--pr2-line)}.pxr-row:first-child{border-top:0}'
  + '.pxr-who{display:flex;flex-direction:column;flex:1 1 140px;min-width:0}.pxr-who b{font-weight:500;font-size:13px;color:var(--pr2-ink-900);overflow-wrap:anywhere}'
  + '.pxr-prog{font-size:11.5px;color:var(--pr2-ink-500)}.pxr-note,.pxr-foot{margin:6px 0 0;font-size:12px;color:var(--pr2-ink-500)}.pxr-all{margin-top:6px}'
  + '.pr2-estimate{margin:10px 0 0;font-size:12.5px;line-height:1.5;color:var(--pr2-ink-700)}.pr2-estimate[data-state=failed]{color:var(--pr2-red)}.pxr-amt{font-weight:600;color:var(--pr2-ink-900)}.pxr-crnote,.pxr-lessons,.pxr-bankhol{display:block}'
  /* 2026-12-08 PXR-DIALOG-LAYOUT(NO.8780,规格 docs/specs/SPEC-PXR-DIALOG-LAYOUT-r0.md):以下只在 .pxr-lay(学校首页学生型续期弹窗)生效 —— 标签行、提示条、并排、汇总卡、分节紫标;组卡 / 信托 / Add support 不带这个类,版面不变。 */
  + '.pxr-vh{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}.pxr-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.pxr-tag{display:inline-flex;align-items:center;max-width:100%;min-width:0;overflow-wrap:anywhere;min-height:22px;padding:0 9px;border-radius:999px;background:var(--pr2-p50);border:1px solid var(--pr2-p200);color:var(--pr2-p700);font-size:12px;font-weight:600}'
  + '.pxr-lay .pr2-sheet-b{padding-top:12px;gap:10px 14px}.pxr-lay .pxr-tutor{order:-3;grid-column:1/-1;display:flex;gap:8px;align-items:flex-start;margin:0;padding:8px 12px;border-radius:8px;background:var(--pr2-amber-bg);color:var(--pr2-amber);font-size:12.5px;line-height:1.45}.pxr-lay .pxr-tutor::before{content:"!";flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin-top:1px;border-radius:50%;background:var(--pr2-amber);color:#fff;font-size:11px;font-weight:700}'
  + '.pxr-lay .pxr-start{order:-2}.pxr-lay .pxr-f-by{order:-1;grid-column:auto}.pxr-lay .pxr-f-desc{grid-column:auto}.pxr-lay .pxr-start~.pxr-f-desc,.pxr-lay #extCustomWrap:not([hidden])~.pxr-f-desc{grid-column:1/-1}.pxr-lay #extDesc{min-height:0;height:60px}.pxr-lay .pxr-esi{gap:10px;margin-top:0}.pxr-lay .pxr-addons,.pxr-lay .pxr-breaks{display:grid;grid-template-columns:1fr 1fr;column-gap:14px;align-content:start}.pxr-lay .pxr-addons>:not(.pxr-aopt),.pxr-lay .pxr-breaks>:not(.pxr-bopt){grid-column:1/-1}.pxr-lay .pxr-fin{display:grid;grid-template-columns:1fr 1fr;gap:12px 14px}.pxr-lay .pxr-fin>.pr2-field{grid-column:auto;margin:0}'
  + '.pxr-lay .pxr-f-by>label,.pxr-lay .pxr-f-desc>label,.pxr-lay .pxr-pw>label:first-child,.pxr-lay .pxr-addons>label:first-child,.pxr-lay .pxr-breaks>label:first-child{display:flex;align-items:center;gap:7px}.pxr-lay .pxr-f-by>label::before,.pxr-lay .pxr-f-desc>label::before,.pxr-lay .pxr-pw>label:first-child::before,.pxr-lay .pxr-addons>label:first-child::before,.pxr-lay .pxr-breaks>label:first-child::before{content:"";flex:none;width:3px;height:12px;border-radius:2px;background:var(--pr2-brand)}'
  + '.pxr-lay .pxr-pw{background:var(--pr2-p50);border:1px solid var(--pr2-p100);border-radius:10px;padding:10px 12px}.pxr-lay .pxr-aopt,.pxr-lay .pxr-bopt{margin:0}.pxr-lay .pxr-aopt input,.pxr-lay .pxr-bopt input{margin-top:0;margin-bottom:0}.pxr-lay .pxr-aopt,.pxr-lay .pxr-bopt{min-width:0;overflow-wrap:anywhere}.pxr-lay .pxr-aopt{flex-wrap:wrap}.pxr-aname{flex:1 1 120px;min-width:0}.pxr-aprice{flex:0 1 auto;min-width:0;margin-left:auto;padding-left:12px;font-weight:600;color:var(--pr2-ink-900)}'
  + '.pxr-sum{grid-column:1/-1;display:flex;flex-direction:column;justify-content:center;gap:4px;min-height:76px;box-sizing:border-box;padding:10px 14px;border:1px solid var(--pr2-p300);border-radius:12px;background:var(--pr2-p50)}.pxr-sumend{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0;font-size:12.5px;color:var(--pr2-ink-700)}.pxr-sumend b{font-size:15px;font-weight:600;color:var(--pr2-ink-900)}.pxr-sum .pr2-estimate{margin:0}.pxr-sum .pxr-amt{font-size:15px;color:var(--pr2-brand-deep)}'
  + '.pxr-lay .pr2-sheet-f{margin-top:6px;padding-top:12px}.pxr-lay .pr2-sheet-f .pxr-why{flex:1 1 0}@media (max-width:640px){.pxr-lay .pxr-fin,.pxr-lay .pxr-addons,.pxr-lay .pxr-breaks{grid-template-columns:1fr}.pxr-lay .pr2-sheet-f .pxr-why{flex-basis:100%}}'
  + '.pxr-tcw{grid-column:1/-1;display:flex;flex-direction:column;gap:6px}.pxr-tc{display:flex;align-items:center;flex-wrap:wrap;min-height:var(--pr2-tap);font-size:13px;color:var(--pr2-ink-700)}.pxr-tc label{display:flex;align-items:center;gap:8px;min-height:var(--pr2-tap)}'
  + '.pxr-tclink{all:unset;cursor:pointer;min-height:var(--pr2-tap);display:inline-flex;align-items:center;margin-left:.3em;text-decoration:underline;color:var(--pr2-ink-900)}.pxr-tclink:focus-visible{outline:2px solid var(--pr2-brand);outline-offset:2px}'
  + '.pxr-tcbody b{display:block;margin-bottom:4px;font-size:13px;color:var(--pr2-ink-900)}.pxr-tcbody iframe{width:100%;height:320px;max-height:50vh;border:1px solid var(--pr2-line);border-radius:8px;background:#fff}.pr2-sheet-f .pxr-why{flex-basis:100%;margin:0}'
  + '.pxr-lfhrow{display:flex;align-items:center;flex-wrap:wrap;gap:2px 12px;padding:4px 0;border-top:1px solid var(--pr2-line)}.pxr-lfhrow:first-of-type{border-top:0}'
  + '.pxr-lfhwho{flex:1 1 140px;min-width:0;font-size:13px;font-weight:500;color:var(--pr2-ink-900);overflow-wrap:anywhere}.pxr-lfhopts{display:flex;flex-wrap:wrap;gap:0 14px}'
  + '.pxr-routeopts{display:flex;flex-direction:column;flex:1 1 100%}.pxr-route .pxr-lfhopt{align-items:flex-start}.pxr-route .pxr-lfhopt input{margin-top:3px}.pxr-routesub{margin:0 0 4px 22px;font-size:12px;color:var(--pr2-ink-500)}.pxr-route>.pxr-routesub{margin-left:0}'
  + '.pxr-lfh .pxr-lfhopt,.pxr-route .pxr-lfhopt{display:flex;align-items:center;gap:6px;min-height:var(--pr2-tap);font-size:13px;font-weight:400;text-transform:none;letter-spacing:0;color:var(--pr2-ink-700)}'
  + '.pxr-start input{min-height:var(--pr2-tap)}.pxr-endin{min-height:var(--pr2-tap)}.pxr-gap{margin:6px 0 0;font-size:12px;color:var(--pr2-amber)}.pxr-ptr{display:flex;flex-wrap:wrap;align-items:center}'
  + '.pxr-oh{margin:10px 0 0;font-size:12px;font-weight:600;color:var(--pr2-ink-700)}.pxr-why2{flex-basis:100%;font-size:12px;color:var(--pr2-ink-500)}.pxr-olist{margin:0 0 4px;padding-left:18px;font-size:12.5px;color:var(--pr2-ink-700);overflow-wrap:anywhere}'
  + '.pxr-gpick{list-style:none;margin:0 0 4px;padding:0}.pxr-gpick label{display:flex;align-items:center;gap:8px;min-height:var(--pr2-tap,44px);margin:0;font-size:12.5px;font-weight:400;text-transform:none;letter-spacing:0;color:var(--pr2-ink-700);min-width:0;overflow-wrap:anywhere}.pxr-gpick input{flex:none;margin:0}.pxr-gx{margin-left:auto;flex:none;font-size:11.5px;color:var(--pr2-ink-500)}'
  + '.pxr-say{margin:6px 0 0;font-size:12.5px;line-height:1.5;color:var(--pr2-ink-700);flex-basis:100%}.pxr-enrol{color:var(--pr2-brand);text-decoration:underline;cursor:pointer}.pxr-enrol:focus-visible{outline:2px solid var(--pr2-brand);outline-offset:2px}'
  + '.pxr-og{grid-column:1/-1;margin:6px 0 0;padding:10px 12px;border:1px solid var(--pr2-line);border-left:3px solid var(--pr2-amber);border-radius:8px;font-size:13px;line-height:1.5;color:var(--pr2-ink-700);overflow-wrap:anywhere}.pxr-og b{display:block;font-weight:600;color:var(--pr2-ink-900)}.pxr-og p{margin:2px 0 0}.pxr-og ul{margin:4px 0 0;padding-left:18px}.pxr-og li{color:var(--pr2-ink-900)}.pxr-lay .pxr-og{order:-3;margin:0}'
  + '.pr2-sheet-b>.pxr-esi,.pr2-sheet-b>.pxr-tutor{grid-column:1/-1}.pxr-esi{display:flex;flex-direction:column;gap:10px;margin-top:10px}.pxr-esi .pr2-field input,.pxr-esi .pr2-field select,.pxr-esi .pr2-field button{min-height:var(--pr2-tap)}'
  + '.pxr-fill{display:flex;flex-direction:column;gap:8px}.pxr-fill-sched { max-width: 100%; display:flex;flex-direction:column;gap:6px}.pxr-srow{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.pxr-srow select,.pxr-srow input{flex:1 1 110px;min-width:0}.pxr-fill-sched>[data-sched-add]{align-self:flex-start}'
  + '.pxr-drow{display:grid;grid-template-columns:8em minmax(0,1fr);gap:10px;font-size:13px;color:var(--pr2-ink-700)}.pxr-drow .v{color:var(--pr2-ink-900);font-weight:500;overflow-wrap:anywhere}'
  + '.pxr-addons .pxr-aopt,.pxr-pw .pxr-aopt{display:flex;align-items:center;gap:8px;min-height:var(--pr2-tap);margin:0;font-size:13px;font-weight:400;text-transform:none;letter-spacing:0;color:var(--pr2-ink-700)}.pxr-esi .pr2-field-err{display:block;margin-top:4px;font-size:12px;color:var(--pr2-red)}.pxr-fin .pr2-input{width:100%}.pxr-pwrow{display:grid;grid-template-columns:3em 7em minmax(0,1fr);gap:10px;font-size:13px;color:var(--pr2-ink-900)}.pxr-pwrow .s{color:var(--pr2-ink-700);overflow-wrap:anywhere}.pxr-pw .pxr-enrol{display:inline-flex;align-items:center;min-height:var(--pr2-tap)}.pxr-pw .pr2-sk{height:10px;margin-top:8px}'
  + '.pxr-breaks .pxr-bopt{display:flex;align-items:center;gap:8px;min-height:var(--pr2-tap);font-size:13px;font-weight:400;text-transform:none;letter-spacing:0;color:var(--pr2-ink-700)}.pxr-blist{margin:4px 0 0;padding-left:18px;font-size:12.5px;color:var(--pr2-ink-700)}'
  /* 2026-12-09 TRUST-EXT-GO-REACT(决策台 NO.9012):信托看板续课弹窗(挂 data-pxr-gr)描述框下那行回码句从 11px 放到 12.5px(行内样式,只能 !important 盖)。
     2026-12-10 NO.9047 对齐单:缺项句字号与红字加粗、分组分行、第一处红框、未就绪钮淡到 .6 这几条已由 pages#2809 写成两页共用的样式(本表开头),信托这份副本删掉。 */
  + '[data-pxr-gr] #extNote{font-size:12.5px !important}';
function styled(node) {
  const root = node && node.getRootNode ? node.getRootNode() : null;
  if (!root || !root.querySelector || root.querySelector('style[data-pxr]')) return;
  const st = el('style');
  st.setAttribute('data-pxr', '');
  st.textContent = STYLE;
  (root.head || root).appendChild(st);
}
const gbp = (p) => '£' + (p / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ── 到期标(D9)──────────────────────────────────────────────────────────────────────────── */
const pill = (band, text) => `<span class="pr2-pill pr2-endpill ${TONE[band]}" data-band="${band}">${esc(text)}</span>`;

/* 回 HTML 串;不该画 ⇒ ''。`endDateStr` 不是 `d Mmm yyyy` ⇒ 判不出那个日子 ⇒ 也不画(不拿 endDateMs 另算一遍日历日)。 */
export function bandPill(item) {
  if (!isObj(item)) return '';
  if (pendingOf(item)) return pendingTag(item);   // 2026-11-25 EXTEND-PENDING-CE(CT-056 v0.1.41 第四节):信托自建学生表 Ends 列经这里,在途行回在途标
  if (item.endSource === 'unknown') return pill('unknown', COPY.noEndDate);
  if (!BANDS.includes(item.band)) return '';
  if (!Number.isInteger(item.daysLeft)) return '';
  if (item.band === 'ended') return pill('ended', COPY.ended);
  const m = /^(\d{1,2} [A-Z][a-z]{2}) \d{4}$/.exec(typeof item.endDateStr === 'string' ? item.endDateStr : '');
  return m ? pill(item.band, `Ends ${m[1]} · ${item.daysLeft} days`) : '';
}

/* 2026-11-25 EXTEND-PENDING-CE(pages docs/specs/SPEC-SCH-EXTEND-PENDING-CE-r0.md,NO.8406):在途行 = extendReason 恰为字符串 'extension_pending'
   (后端:学生已续、续课的课还没排进课表)。判定只在这一处,学校页与信托看板都调它。在途标 = 绿 pill;extendedToStr 不是 d Mmm yyyy ⇒ 不带日期,不拿别的键补算。 */
export const pendingOf = (it) => isObj(it) && it.extendReason === 'extension_pending';
const pendingTag = (it, m = /^(\d{1,2} [A-Z][a-z]{2}) \d{4}$/.exec(typeof it.extendedToStr === 'string' ? it.extendedToStr : '')) =>
  `<span class="pr2-pill pr2-endpill green pxr-pending" data-band="pending">${esc(m ? fill(COPY.pendingTo, m[1], '<d>') : COPY.pending)}</span>`;

/* 「已结束」名单行(停课学生)的标:原单已过 ⇒ Ended;勘误 e2 第 3 条提前停课(原单没到期)⇒ 它自己的到期标,没有带 ⇒ 原单结束日;判不出 ⇒ ''。2026-12-04 SCH-STOPPED-LABEL(docs/specs/SPEC-SCH-STOPPED-LABEL-r0.md,NO.8646):行带 stopped === true(只认布尔真)⇒ stopTag「Stopped {停课日 d Mmm}」,停课日不是 d Mmm yyyy ⇒ 只写 Stopped,不拿别的键补日子。 */
const stopTag = (it, cls, m = it.stopped === true && /^(\d{1,2} [A-Z][a-z]{2}) \d{4}$/.exec(typeof it.stoppedDateStr === 'string' ? it.stoppedDateStr : '')) => `<span class="${cls}" data-band="stopped">${esc(m ? `${COPY.stopped} ${m[1]}` : COPY.stopped)}</span>`, offTag = (it) => (it.stopped === true ? stopTag(it, 'pr2-pill pr2-endpill ghost') : it.band === 'ended' ? pill('ended', COPY.ended) : bandPill(it)
  || (/^\d{1,2} [A-Z][a-z]{2} \d{4}$/.test(typeof it.endDateStr === 'string' ? it.endDateStr : '') ? `<span class="date">${esc(it.endDateStr)}</span>` : ''));

/* CT-056 v0.1.35 G8(2026-11-24 NO.8238):行带 renewState === 'ended'(已过期可续)⇒ Pupils END 格出实心标「Ended d Mmm」+ 同色钮,卡 / 行底色由页面样式按 .pxr-renew 认;
   只在 endHtml 读这个键(到期卡、订单行、信托页走 bandPill,不变)。结束日来源 unknown 或 endDateStr 不合形 ⇒ 只写 Ended;键值不是字符串 'ended' ⇒ 当作不在。SCH-STOPPED-LABEL 兜底:stopped === true 或后端 daysLeft 是 ≥1 的整数(结束日晚于快照那天)⇒ 不写 Ended、改出 stopTag(只读后端按快照时刻算好的 daysLeft,不读时钟)。 */
const renewTag = (it, m = it.endSource !== 'unknown' && /^(\d{1,2} [A-Z][a-z]{2}) \d{4}$/.exec(typeof it.endDateStr === 'string' ? it.endDateStr : '')) => (it.stopped === true || (Number.isInteger(it.daysLeft) && it.daysLeft >= 1) ? stopTag(it, 'pr2-pill pr2-endpill pxr-renew') : `<span class="pr2-pill pr2-endpill pxr-renew" data-band="ended">${esc(m ? `${COPY.ended} ${m[1]}` : COPY.ended)}</span>`);
/* 2026-12-12 pages#2851 上线验收(QE,NO.9301):并进在读学生那一格的名单行(recentlyEnded 真、不是 ended 模式),线上形状是 stopped 假、renewState 'ended'(后端对名单行一律给)、stoppedDateStr 有值。
   原判序先认 renewState ⇒ 深色续期钮、Stopped 不带日期(只有 stopped 真才取日期),与规格 SCH-PUPILS-END-CAT「停掉那条 Stopped d Mmm + 停课同款绿钮」不符。
   这类行不走续期那一支:原单没到期(stopped 真,或后端按快照时刻算的 daysLeft ≥1)⇒ Stopped + 停课日(日期仍只认 d Mmm yyyy 形,判不出只写 Stopped);其余一律 Ended(pages#2859 gate r1:daysLeft 0 配 red / amber / 空带时不许落回到期标,同 renewTag 的零边界);钮色按停课(off)。
   整个学生已停的那一格(ended 模式)判序不变。 */
const mixTag = (it) => (it.stopped === true || (Number.isInteger(it.daysLeft) && it.daysLeft >= 1) ? stopTag({ ...it, stopped: true }, 'pr2-pill pr2-endpill ghost') : pill('ended', COPY.ended));
/* CT-056 v0.1.65 第四节(NO.9475):近期结束段里已停的 academy 行,学生在本校另有在读产品 ⇒ 后端给 extendReason 'enrolled_elsewhere' 与 enrolledIn(产品名),钮随 canExtend:false 不出,标后多一句在上什么。
   判不判只看后端这两个键;enrolledIn 不是数组、空数组、含不是非空串的元素,或行不是名单行(recentlyEnded 真)⇒ 不出这一句。名字按数组次序拼,不排序。 */
const nameList = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
const elsewhereSay = (it) => (isObj(it) && it.recentlyEnded === true && it.extendReason === 'enrolled_elsewhere' && Array.isArray(it.enrolledIn) && it.enrolledIn.length > 0 && it.enrolledIn.every((x) => typeof x === 'string' && x.trim() !== '')
  ? COPY.enrolledElsewhere.split('{X}').join(nameList(it.enrolledIn)) : '');
/* Pupils END 格:该生每条该画的 provision 一枚到期标 + 宿主给的动作钮(HTML 串);一条都不画 ⇒ ''(宿主回落原 END 值)。
   ACE-ANYTIME 勘误 e1:base = 宿主的原 END 值(串)⇒ 没有到期标而入口集合给钮的行也出钮(base 不是串 = 旧宿主 ⇒ 照旧只画带标行);
   该生一枚标都没有 ⇒ base 在前;要画的行 ≥2 ⇒ 无标行(ended 模式 = 停课行,每行)钮前出产品名,读不出 ⇒ 那颗钮不出。ended:停课行的标见 offTag。
   勘误 e2 第 1 条三色(只在本格):停课行 pxr-tone-off(绿)/ 在读带到期带 pxr-tone-near(琥珀)/ 其余不加类 = 浅紫;只看到期带在不在,不拿天数比。 */
/* 2026-12-11 SCH-PUPILS-END-CAT(docs/specs/SPEC-SCH-PUPILS-END-CAT-r0.md,NO.9274):opts.catOf(名) 由宿主给(单一真源是页内产品目录);要画的条目 ≥2 ⇒ 每条最前出与 PROGRAMME 列同款的类字母块,
   只认 ^[a-e]$,给不出 / 没传 ⇒ 不出块;只画一条 ⇒ 与改前逐字相同。既有产品名文字(pxr-endpg)照留,块排在它前面。
   同日 NO.9274 甲:停掉的条目按行认(行上 recentlyEnded === true,名单行才带),宿主把在读学生自己的名单行并进 items 一起给;停掉的条目照 ended 模式画(offTag、绿钮、产品名),
   原 END 值只在「没有在读带标条目」时出;停掉的条目没有钮也照出标(顶部那一段删了,没有写权的角色只能在这一格看到它)。 */
export function endHtml(items, sid, acts, base, ended, opts) {
  if (!Array.isArray(items) || typeof sid !== 'string' || !sid) return '';
  const rows = uniq(withoutGroup(items)).filter((it) => it.studentId === sid).map((it) => {   // v0.1.20 §六:B / D 不出结束标与钮
    const mix = !ended && it.recentlyEnded === true, off = ended || mix, pd = pendingOf(it), rn = !mix && it.renewState === 'ended', p = pd ? pendingTag(it) : rn ? renewTag(it) : mix ? mixTag(it) : off ? offTag(it) : bandPill(it), names = !pd && (p || typeof base === 'string') && typeof acts === 'function' ? acts(it) : [];   // EXTEND-PENDING-CE:在途行只出在途标、不出钮
    const tone = rn ? ' pxr-tone-renew' : off ? ' pxr-tone-off' : (BANDS.includes(it.band) ? ' pxr-tone-near' : '');
    return { it, p, pd, off, b: (Array.isArray(names) ? names : []).filter((a) => Object.prototype.hasOwnProperty.call(ACT_LABEL, a))
      .map((a) => `<button type="button" class="pr2-btn pxr-endext${tone}" data-act="${a}" data-pk="${esc(it.provisionKey)}" >${esc(ACT_LABEL[a])}</button>`).join('') };
  }).filter((r) => r.p || r.b), lead = rows.some((r) => r.p && !r.off) || typeof base !== 'string' ? '' : base;
  return rows.map(({ it, p, b, off }) => {
    const l = rows.length > 1 && (!p || off) ? (typeof it.programmeLabel === 'string' ? it.programmeLabel.trim() : '') : null;
    const k = rows.length > 1 && isObj(opts) && typeof opts.catOf === 'function' && typeof it.programmeLabel === 'string' ? opts.catOf(it.programmeLabel.trim()) : '', cat = typeof k === 'string' && /^[a-e]$/.test(k) ? `<span class="pr2-cat sm ${k}">${k.toUpperCase()}</span>` : '';
    return (p && !off) || l !== '' ? [`${cat}${l ? `<span class="pxr-endpg">${esc(l)}</span>` : ''}${p}${b}`, elsewhereSay(it)] : null;
  }).filter(Boolean).map(([s, say], i) => `${i || rows.length < 2 ? '' : lead}<span class="pxr-endrow">${i || rows.length > 1 ? '' : lead}${s}</span>${say ? `<span class="pxr-else">${esc(say)}</span>` : ''}`).join('');   // ≥2 行:原值独占一行,不与产品名 + 钮挤一行撑宽表格
}

/* 2026-11-26 SCH-PUPILS-SORT(编排者 17:23Z / 18:3xZ,决策台 NO.8406):学校首页 Pupils 段一「这一行 END 格画着 Ends 标的学生」按剩余天数排。
   判据与上面 endHtml 在读行画 Ends 标逐条同源:同一个 uniq / withoutGroup / renewState / bandPill,标里有 Ends 字样才算 ⇒ 回最小 daysLeft;画不出 ⇒ null。 */
export function endsKey(items, sid) {
  if (!Array.isArray(items) || typeof sid !== 'string' || !sid) return null;
  const ns = uniq(withoutGroup(items)).filter((it) => it.studentId === sid && it.renewState !== 'ended' && bandPill(it).includes('>Ends ')).map((it) => it.daysLeft);
  return ns.length ? Math.min(...ns) : null;
}

/* ── 到期卡(D10)──────────────────────────────────────────────────────────────────────────── */
/* 同 provisionKey 只留第一行;没有字符串 provisionKey 的行不进(唯一键都没有,去重判不出)。 */
function uniq(items) {
  const seen = new Set();
  return items.filter((it) => isObj(it) && typeof it.provisionKey === 'string' && !seen.has(it.provisionKey) && seen.add(it.provisionKey));
}
const footerLine = (n) => el('p', 'pxr-foot', fill(COPY.unknownFooter, n));
function pointerLine(go) {
  const [pre, mid, post] = COPY.endedPointer.split(/【|】/), p = el('p', 'pxr-foot pxr-ptr'), b = el('button', 'pxr-tclink', mid);
  b.type = 'button';
  b.addEventListener('click', () => go());
  p.append(pre, b, post);   // textContent = 去掉方括号的那句,逐字
  return p;
}

function actButtons(item, acts, onAct, o) {
  const names = typeof acts === 'function' ? acts(item) : [];
  return (Array.isArray(names) ? names : []).filter((a) => Object.prototype.hasOwnProperty.call(ACT_LABEL, a)).map((a) => {
    const b = el('button', extCls(o), ACT_LABEL[a]);
    b.type = 'button';
    b.setAttribute('data-act', a);
    if (typeof onAct === 'function') b.addEventListener('click', () => onAct(a, item, b));   // 第三参 = 触发钮(PXR-OPEN-FINAL-LAYOUT 忙碌态)
    return b;
  });
}

/* ── B / D 订单行(CT-056 v0.1.20 §一 / §六 / §七)────────────────────────────────────────────
   items 里班号型目标的行(B / D 学生行)新页面一律不画:延期入口只来自 orderRows(§一末;旧后端没有 orderRows ⇒ B / D 不出入口)。
   orderView(src):src 上没有 orderRows 键 ⇒ null(段不出、不出提示);键在而不是数组 ⇒ 无行 + bad;
   行缺 / 坏订单号、subjects / pupils 不是约定形状 ⇒ 该行不画 + bad。bad ⇒ 宿主出 ordersIncomplete(少了单要让人看得出)。
   orderState(row, can):'extend'(canExtend 恰 true 且宿主可写)/ 'expired'(第 ④ 句)/ 'unknown'(灰钮带原因)/ ''(不出)。
   canExtend 不是布尔或 extendReason 在表外 ⇒ ''(不出钮也不出第 ④ 句)。日期相减一律不做,只读后端给的键。 */
export const ORDER_ID = /^PR-REQ-[0-9A-F]{6}$/;
export const withoutGroup = (items) => (Array.isArray(items) ? items.filter((it) => !(isObj(it) && isObj(it.extendTarget) && it.extendTarget.kind === 'group')) : items);
const REASONS = ['', 'not_writable', 'expired', 'end_unknown'];
const subjOk = (s) => isObj(s) && typeof s.subject === 'string' && typeof s.groupName === 'string';
export function orderView(src) {
  if (!isObj(src) || !Object.prototype.hasOwnProperty.call(src, 'orderRows')) return null;
  const v = src.orderRows;
  if (!Array.isArray(v)) return { rows: [], bad: true };
  const rows = v.filter((r) => isObj(r) && typeof r.orderRequestId === 'string' && ORDER_ID.test(r.orderRequestId)
    && Array.isArray(r.subjects) && r.subjects.every(subjOk) && Array.isArray(r.pupils) && r.pupils.every((p) => typeof p === 'string'));
  return { rows, bad: rows.length !== v.length };
}
export function orderState(row, can) {
  if (!isObj(row) || typeof row.canExtend !== 'boolean' || !REASONS.includes(row.extendReason)) return '';
  if (row.canExtend) return can === true ? 'extend' : '';
  return row.extendReason === 'expired' ? 'expired' : (row.extendReason === 'end_unknown' && can === true ? 'unknown' : '');   // GROUPNOW-C:宿主不可写(学校页订单入口下线)⇒ 灰钮也不出
}
const dmy = (v) => (typeof v === 'string' && /^\d{1,2} [A-Z][a-z]{2} \d{4}$/.test(v) ? v : '');
/* 行上的字:各科「科目 (组名)」、学生名(空串 ⇒ Pupil <序号>;没有学生 ⇒ noPupils)、结束日(endDiffers 恰 true ⇒ 最早 – 最晚两个日期)。 */
export function orderText(row) {
  const end = row.endSource === 'unknown' || !dmy(row.endDateStr) ? COPY.noEndDate
    : `Ends ${row.endDateStr}${row.endDiffers === true && dmy(row.lastEndDateStr) ? ` – ${row.lastEndDateStr}` : ''}`;
  return { subjects: row.subjects.map((s) => (s.groupName ? `${s.subject} (${s.groupName})` : s.subject)).join(' · '),
    pupils: row.pupils.length ? row.pupils.map((p, i) => p || fill(COPY.lfhPupil, i + 1)).join(', ') : COPY.noPupils, end };
}
/* 句里【】那段 = 去报名页的真链接(<a>,可聚焦、可回车);href 只认站内路径、不带查询参数,否则字照出、不是链接。
   Wix 线上吞掉 <a> 的默认跳转(信托看板 #77 同因)⇒ 点击程序化 window.open(_top)。 */
const hrefOk = (h) => typeof h === 'string' && /^\/[A-Za-z0-9/_-]*$/.test(h) && !h.startsWith('//');
export function linkSentence(text, href, cls) {
  const [pre, mid, post] = text.split(/【|】/), p = el('p', cls || 'pxr-say');
  let a;
  if (hrefOk(href)) {
    a = el('a', 'pxr-enrol', mid);
    a.href = href;
    a.addEventListener('click', (e) => { e.preventDefault(); window.open(href, '_top'); });
  } else a = el('span', 'pxr-enrol-off', mid);
  p.append(pre, a, post);
  return p;
}
/* 2026-11-26 SCH-ORDER-ROW-GROUP-EXTEND(CT-056 v0.1.42 第三节;pages docs/specs/SPEC-SCH-ORDER-ROW-GROUP-EXTEND-r0.md 第二节、第四节):
   订单行每个 subjects 项各自判 ⇒ 一颗「Extend <科目>」:classId 非空串且无首尾空白;钮上的字取 subject(空不再回落 groupName,见下方勘误 e1);
   宿主 groups() 回的组卡里 groupId 与它相等的恰一张、那张不带 shared ⇒ 出。groups() 由宿主给,切片可见、接通、写权都由宿主判,判不出回 null。
   点的那一刻按当下 groups() 再对一次,对不上什么都不开;对上了交宿主 onGroup(组卡下标),走组卡那条续课流程。信托看板不传 ⇒ 不出钮。
   2026-11-26 规格勘误 e1(决策台 NO.8238,编排者 10:17Z / 10:19Z / 10:28Z 定;CT-056 v0.1.43):钮上写的科目必须就是目标班的科目 —— 不比科目原文
   (English 与 English Combined 是同科),只比后端给的一对规范科目键 subjectCanon:订单项一个、组卡一个,都是非空且无首尾空白的串、逐字相等才算对上;
   任一边缺、畸形或不等 ⇒ 不出。钮上的字取订单项 subject,去首尾空白后为空 ⇒ 不出(不再回落 groupName)。挡后端把组认成别科的班时续错班。 */
/* 2026-12-09 NO.8972(MJ「这里 extend 这个按钮都给一个视觉重点」;编排者裁乙):到期卡里三种 Extend(学生行 / 订单行按组 / 订单行整单)由宿主 opts.emphasis === true 换成主按钮
   (实底品牌紫,比页头主按钮小一档 sm);不给或不是严格 true ⇒ 照旧 quiet(信托看板不传,外观不变)。只改样式,不改出不出、点了做什么。Pupils END 格不走这里,不变。 */
const cidOk = (v) => typeof v === 'string' && v !== '' && v === v.trim(), extCls = (o) => (isObj(o) && o.emphasis === true ? 'pr2-btn primary sm' : 'pr2-btn quiet');
/* 规范科目键的键名只住这一处(CT-056 v0.1.43:orderRows[].subjects[].subjectCanon 与 Groups 组卡 subjectCanon,判不出为空串 ⇒ 不出钮)。 */
const SUBJ_KEYS = { order: 'subjectCanon', group: 'subjectCanon' };
export function groupPick(groups, cid, sk) {
  if (!Array.isArray(groups) || !cidOk(cid) || !cidOk(sk)) return -1;
  const hit = groups.reduce((a, g, i) => (isObj(g) && g.groupId === cid ? a.concat(i) : a), []);
  return hit.length === 1 && !groups[hit[0]].shared && groups[hit[0]][SUBJ_KEYS.group] === sk ? hit[0] : -1;
}
const labelOf = (s) => (typeof s.subject === 'string' ? s.subject.trim() : '');
const grpHit = (s, o) => s.ended !== true && typeof o.groups === 'function' && typeof o.onGroup === 'function' && !!labelOf(s) && groupPick(o.groups(), s.classId, s[SUBJ_KEYS.order]) >= 0;
/* 2026-12-09 CT-056 v0.1.57 第三节 3.1(订单行出什么钮):只看 extended 不是恰 true 的科目项,N = 项数,K = 其中按上面 v0.1.42 判法出得了按组钮的项。
   自上而下第一条命中:1 N = 0 ⇒ 什么都不出;2 K = N ⇒ 只出 K 颗按组钮;3 订单状态 extend ⇒ 只出一颗可点的整单钮;4 unknown ⇒ K 颗 + 灰钮与原因句;
   5 expired ⇒ K 颗,K = 0 才接过期那句;6 其余 ⇒ K 颗。可点的整单钮与按组钮从不同时出现。回 { no: 行次, hit: 出按组钮的科目项 }。
   2026-12-12 SCH-ORDER-ENDED-NO-EXTEND(MJ「已经结束不能续了 只能新报名」;后端规格 SPEC-ORDER-ENDED-NO-EXTEND-2026-12-12):第 5 行提到第 2 行之前、一颗钮都不出只接那句 ——
   整单已结束 = 订单状态 expired,或每个没续过的组 ended 都恰 true。单没结束而某组 ended 恰 true ⇒ 那组不出按组钮(grpHit),仍计入 N ⇒ 整单钮照出,弹窗里那组不可勾(pickOf)。 */
export function orderSlot(row, can, o) {
  const live = row.subjects.filter((s) => !(isObj(s) && s.extended === true)), hit = live.filter((s) => grpHit(s, isObj(o) ? o : {})), st = orderState(row, can);
  const no = !live.length ? 1 : st === 'expired' || live.every((s) => s.ended === true) ? 5 : hit.length === live.length ? 2 : st === 'extend' ? 3 : st === 'unknown' ? 4 : 6;
  return { no, hit: no === 1 || no === 3 || no === 5 ? [] : hit };
}
function groupBtns(subjects, o) {
  return subjects.map((s) => {
    const b = el('button', extCls(o), `${COPY.extend} ${labelOf(s)}`);
    b.type = 'button';
    b.setAttribute('data-act', 'orderGroupExtend');
    b.setAttribute('data-cid', s.classId);
    b.addEventListener('click', () => { const gi = groupPick(o.groups(), s.classId, s[SUBJ_KEYS.order]); if (gi >= 0) o.onGroup(gi, b); });
    return b;
  });
}
/* 到期卡里的订单行:只出到期带内(amber / red / ended)或结束日未知的单,按 daysLeft 升序、未知排后。 */
function orderLi(row, can, onOrder, href, o) {
  const li = el('li', 'pxr-row pxr-ord'), t = orderText(row), who = el('span', 'pxr-who'), sl = orderSlot(row, can, o);
  li.setAttribute('data-ork', row.orderRequestId);
  who.append(el('b', null, row.orderRequestId), el('span', 'pxr-prog', [typeof row.programmeLabel === 'string' ? row.programmeLabel : '', t.subjects].filter(Boolean).join(' · ')),
    el('span', 'pxr-prog pxr-pupils', t.pupils), el('span', 'pxr-prog pxr-oend', t.end));
  li.appendChild(who);
  li.insertAdjacentHTML('beforeend', bandPill(row));
  const gb = groupBtns(sl.hit, o);
  li.append(...gb);
  if (sl.no === 3 || sl.no === 4) {
    const b = el('button', extCls(o), COPY.extend);
    b.type = 'button';
    b.setAttribute('data-act', 'orderExtend');
    if (sl.no === 4) { b.disabled = true; b.title = COPY.noEndDate; li.appendChild(b); li.appendChild(el('span', 'pxr-why2', COPY.noEndDate)); return li; }
    /* 3.1 末条:宿主给了 ordersNow()(当下 orderView 的结果)⇒ 点的那一刻按订单号回查这一行、把出钮表再判一遍,不落在第 3 行 ⇒ 不开窗;同号不恰一条(零条 / 多条)⇒ 也不开窗(2026-12-10 gate r1);
       没给(信托看板)⇒ 照旧直接交 onOrder。 */
    if (typeof onOrder === 'function') b.addEventListener('click', () => { if (typeof o.ordersNow !== 'function') return onOrder(row, b); const v = o.ordersNow(), m = isObj(v) && Array.isArray(v.rows) ? v.rows.filter((x) => x.orderRequestId === row.orderRequestId) : [], now = m.length === 1 ? m[0] : null; if (now && orderSlot(now, typeof o.canOrder === 'function' && o.canOrder(now) === true, o).no === 3) onOrder(now, b); });
    li.appendChild(b);
  /* 2026-11-26 规格勘误 e2(决策台 NO.8406)的「出了按组钮就不接这句」由 2026-12-12 MJ 改口取代:已结束的单一颗钮都不出(orderSlot 第 5 行),恒接这句。 */
  } else if (sl.no === 5) li.appendChild(linkSentence(COPY.orderExpired, href));
  return li;
}
const inBand = (r) => r.endSource === 'unknown' || (BANDS.includes(r.band) && Number.isInteger(r.daysLeft));
const byDays = (a, b) => (Number.isInteger(a.daysLeft) ? a.daysLeft : 1e9) - (Number.isInteger(b.daysLeft) ? b.daysLeft : 1e9);

/* host = 宿主挂好的卡壳(#ovEnding)。opts:{ items, acts(item) ⇒ 动作名[], onAct(act, item), onViewAll(), pointer?, onPointer?() }。
   v0.1.20:另收 orders(orderView 的结果)、canOrder(row) ⇒ 宿主可写否、onOrder(row)、enrolHref;班号型目标的行由宿主先 withoutGroup 滤掉(信托成员校块照旧只读展示)。
   v0.1.42:另收 groups() ⇒ 宿主当下可续的组卡数组或 null、onGroup(组卡下标)(学校页;见 groupPick 头注)。
   pointer === true 且给了 onPointer ⇒ 卡底部出 endedPointer 那句(v0.1.21 §五;出不出由宿主判:有已结束能延的 A / C / E 行),【】里那段是切节钮。
   items 非数组 ⇒ 不动 host、回 false(中性态由宿主画,见文件头)。 */
export function renderEnding(host, opts) {
  const o = isObj(opts) ? opts : {};
  if (!host || !Array.isArray(o.items)) return false;
  styled(host);
  const rows = uniq(o.items).filter((it) => !pendingOf(it)), ov = isObj(o.orders) ? o.orders : null;   // EXTEND-PENDING-CE:在途行不进到期卡(前五行、View all、无结束日脚注都不算)
  const ords = ov && Array.isArray(ov.rows) ? ov.rows.filter(inBand).sort(byDays) : [];
  const ending = rows.filter((it) => (it.band === 'amber' || it.band === 'red') && Number.isInteger(it.daysLeft));
  const unknownCount = rows.filter((it) => it.endSource === 'unknown' && it.renewState !== 'ended').length;   // 2026-11-24 NO.8238:已过期可续行(回看带出的)不算「无结束日」
  const top = ending.sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 5);
  const footer = unknownCount > 0 ? footerLine(unknownCount) : '';
  host.textContent = '';
  const head = el('div', 'pr2-card-h');
  head.appendChild(el('h2', null, COPY.title));
  const body = el('div', 'pxr-body');
  if (!top.length && !ords.length) {
    host.setAttribute('data-state', 'note');
    body.appendChild(el('p', 'pxr-note', COPY.nothingEnding));
  } else {
    host.setAttribute('data-state', 'shown');
    const ul = el('ul', 'pxr-list');
    for (const it of top) {
      const li = el('li', 'pxr-row');
      li.setAttribute('data-pk', it.provisionKey);
      const who = el('span', 'pxr-who');
      who.appendChild(el('b', null, typeof it.displayName === 'string' ? it.displayName : ''));
      who.appendChild(el('span', 'pxr-prog', typeof it.programmeLabel === 'string' ? it.programmeLabel : ''));
      li.appendChild(who);
      li.insertAdjacentHTML('beforeend', bandPill(it));
      for (const b of actButtons(it, o.acts, o.onAct, o)) li.appendChild(b);
      ul.appendChild(li);
    }
    if (top.length) body.appendChild(ul);
    if (ords.length) {
      const ol = el('ul', 'pxr-list pxr-orders');
      for (const r of ords) ol.appendChild(orderLi(r, typeof o.canOrder === 'function' && o.canOrder(r) === true, o.onOrder, o.enrolHref, o));
      body.append(el('p', 'pxr-oh', COPY.ordersTitle), ol);
    }
    if (ending.length > 5) {
      const all = el('button', 'pr2-btn quiet pxr-all', fill(COPY.viewAll, ending.length));
      all.type = 'button';
      if (typeof o.onViewAll === 'function') all.addEventListener('click', () => o.onViewAll());
      body.appendChild(all);
    }
  }
  if (footer) body.appendChild(footer);
  if (ov && (ov.bad || ov.rows.some((r) => BANDS.includes(r.band) && !inBand(r)))) body.appendChild(el('p', 'pxr-foot pxr-oinc', COPY.ordersIncomplete));
  if (o.pointer === true && typeof o.onPointer === 'function') body.appendChild(pointerLine(o.onPointer));
  host.append(head, body);
  return true;
}

/* ── 估价行(D11)──────────────────────────────────────────────────────────────────────────── */
/* 估价行住弹窗正文(`.pr2-sheet-b`)末尾;没有就造一个。2026-12-08 PXR-DIALOG-LAYOUT:弹窗带 .pxr-lay 时价行包在汇总卡 .pxr-sum 里,别的块按卡定位(cardOf)。 */
const lay = (dlg) => !!(dlg && dlg.classList && dlg.classList.contains('pxr-lay'));
const cardOf = (e) => (e && e.closest('.pxr-sum')) || e;
/* 汇总卡日期位:回包 newEndDate 是真实日历日 ⇒ 写成「17 Dec 2026」;否则(缺、坏、没回、失败)⇒ 「—」(规格第二节 8)。 */
const sumEnd = (dlg, q) => { const b = dlg && dlg.querySelector('.pxr-sumend b'); if (b) b.textContent = (isObj(q) && isIsoDay(q.newEndDate) && ymd(q.newEndDate)) || '—'; };
function slot(dlg) {
  let box = dlg.querySelector('.pr2-estimate');
  if (!box) {
    box = el('p', 'pr2-estimate');
    const at = dlg.querySelector('.pr2-sheet-b') || dlg, card = lay(dlg) && el('div', 'pxr-sum'), end = card && el('p', 'pxr-sumend');   // PXR-DIALOG-LAYOUT:学生型续期 ⇒ 价行住汇总卡(上行新结束日)
    if (card) end.append(el('span', null, COPY.sumEnd), el('b', null, '—')), card.append(end, box), at.appendChild(card); else at.appendChild(box);
    styled(box);
  }
  box.removeAttribute('data-trace');
  return box;
}
function note(dlg, text) {
  const box = slot(dlg);
  box.setAttribute('data-state', 'note');
  box.textContent = text;
  return false;
}

/* 回包里的 lfhMissing(v0.1.19 §2.1 / §2.3):没有这个键 ⇒ undefined(旧后端:按无清单走,与今天逐字同);
   键在但坏(非数组、超过 200 项、元素不是对象、ref 不是非空串、ref 重复、name 不是串)⇒ null(调用方降成「价格待确认」);
   合形 ⇒ [{ ref, name }]。坏清单绝不当空清单放过。 */
export function lfhListOf(q) {
  if (!isObj(q) || !Object.prototype.hasOwnProperty.call(q, 'lfhMissing')) return undefined;
  const v = q.lfhMissing, seen = new Set();
  if (!Array.isArray(v) || v.length > LFH_MAX) return null;
  for (const r of v) {
    if (!isObj(r) || typeof r.ref !== 'string' || !r.ref || typeof r.name !== 'string' || seen.has(r.ref)) return null;
    seen.add(r.ref);
  }
  return v.map((r) => ({ ref: r.ref, name: r.name }));
}

/* 回包里的 routeAsk(CT-056 v0.1.68 §2.1 / §2.3):没有这个键 ⇒ undefined(旧后端:不出题、不带键);键在但坏 ⇒ null(降成「价格待确认」):
   ① 不是数组 ② 元素不是 { ref 非空白串, name 串 }(全空白的 ref 定位不到学生,同坏)③ ref 重复 ④ 超过 200 项 ⑤ 产品是 Academy 而数组为空
   ⑥ 产品不是 Academy(逐字 'academy' 才算;缺、空、类型错都算不是,同 v0.1.68 第 40 行)而数组非空 —— 后端只对 Academy 出清单,错配不出题、不带键。合形 ⇒ [{ ref, name }]。 */
export function routeListOf(q, productId) {
  if (!isObj(q) || !Object.prototype.hasOwnProperty.call(q, 'routeAsk')) return undefined;
  const v = q.routeAsk;
  if (Array.isArray(v) && ((v.length ? productId !== 'academy' : productId === 'academy') || v.some((r) => isObj(r) && typeof r.ref === 'string' && !r.ref.trim()))) return null;
  return lfhListOf({ lfhMissing: v });   // ①–④ 与 lfhMissing 逐条同(v0.1.68 §2.3「照 v0.1.19」)
}

/* 回包里的 earliestStartDate(v0.1.21 §二 / §六):没有这个键 ⇒ undefined(旧后端:不出框、不带 startDate,与今天逐字同);
   键在而不是合形的日历日、或早于伦敦的今天(今天算不出也算)⇒ null(调用方降成「价格待确认」);合形 ⇒ 原串。
   「今天」只按伦敦日历日,不拿浏览器本地日期,也不拿行上的到期带自己算最早哪天。 */
export function startOf(q) {
  if (!isObj(q) || !Object.prototype.hasOwnProperty.call(q, 'earliestStartDate')) return undefined;
  const v = q.earliestStartDate, today = londonToday();
  return isIsoDay(v) && isIsoDay(today) && v >= today ? v : null;
}

/* 回包里的 fillNeeded(CT-056 v0.1.24 §一 / §三):没有这个键 ⇒ undefined(旧后端:与今天逐字同,不出补项输入);
   键在而不是数组、元素重复、或与 exact / exactRefuse 的组合不合 §一 ⇒ null(调用方退通用句、不出价、不出输入);
   合形 ⇒ 数组原样(元素是否都在闭集里由 estimateLine 判,判不出也退通用句)。 */
export const FILL_KINDS = Object.freeze(['yearGroup', 'schedule', 'subject', 'subCategory', 'startDate']);
/* GROUPNOW-C(CT-056 v0.1.28 第四节;v0.1.59 第一节 3 去掉隔周那一名):groupNow 六名 = 学生型五名 + customTiming;学生型仍只认五名。
   回包补项仍要隔周(旧后端或回滚)⇒ 闭集外 ⇒ 不出输入、不出价、钮灰(规格 GNP-NO-AB)。 */
export const FILL_KINDS_GN = Object.freeze([...FILL_KINDS, 'customTiming']);
/* 回包里的 group(CT-056 v0.1.28 第三节;groupNow 才有):键不在 ⇒ undefined(旧后端:不显示人数);
   恰两键、memberCount 正整数、schedule 为 null 或合形行数组(每行恰 { day, start })⇒ 拷贝;其余 ⇒ null(调用方不出价、退通用句)。 */
const schedOk = (v) => v === null || (Array.isArray(v) && v.length > 0 && v.every((r) => isObj(r) && Object.keys(r).length === 2 && DAYS.includes(r.day) && typeof r.start === 'string'));
export function groupOf(q) {
  if (!isObj(q) || !Object.prototype.hasOwnProperty.call(q, 'group')) return undefined;
  const v = q.group;
  if (!isObj(v) || Object.keys(v).length !== 2 || !Object.prototype.hasOwnProperty.call(v, 'schedule')) return null;
  if (!(Number.isInteger(v.memberCount) && v.memberCount > 0)) return null;
  if (!schedOk(v.schedule)) return null;
  return { memberCount: v.memberCount, schedule: v.schedule === null ? null : v.schedule.map((r) => ({ day: r.day, start: r.start })) };
}
export function fillNeededOf(q) {
  if (!isObj(q)) return undefined;
  if (!Object.prototype.hasOwnProperty.call(q, 'fillNeeded')) return undefined;
  const v = q.fillNeeded;
  if (!Array.isArray(v) || v.some((k) => typeof k !== 'string') || new Set(v).size !== v.length) return null;
  const asks = q.exactRefuse === 'EXT_FILL_NEEDED';
  if (v.length ? !(q.exact === false && asks) : asks) return null;
  return v.slice();
}

/* 回包里的 financePrefill(CT-056 v0.1.24 §一 / §三):恰四键且值都是字符串 ⇒ 原样;其余(null、键不在、形状不对)⇒ null,两格空着,不挡提交。 */
const PREFILL_KEYS = ['financeName', 'financeEmail', 'itName', 'itEmail'];
export function financePrefillOf(q) {
  const v = isObj(q) ? q.financePrefill : null;
  if (!isObj(v) || Object.keys(v).length !== PREFILL_KEYS.length || !PREFILL_KEYS.every((k) => typeof v[k] === 'string')) return null;
  return Object.fromEntries(PREFILL_KEYS.map((k) => [k, v[k]]));
}

/* 回包里的 derived(v0.1.24.1 §一 / §三):恰四键(yearGroup / subject / subCategory 为非空串或 null,hoursPerWeek 为正整数或 null)⇒ 拷贝;其余 ⇒ null(只读区不出)。 */
const DERIVED_KEYS = ['yearGroup', 'subject', 'subCategory', 'hoursPerWeek'];
const DERIVED_SHOW = Object.freeze([['yearGroup', 'Year group'], ['subject', 'Subject'], ['hoursPerWeek', 'Hours per week']]);   // 年级那一行的名字跟着值走:值是 Grade 写法 ⇒ Grade(US-GRADE-ENTRY;年级已知时回包不带 yearGroupSystem)
export function derivedOf(q) {
  const v = isObj(q) ? q.derived : null;
  if (!isObj(v) || Object.keys(v).length !== DERIVED_KEYS.length || !DERIVED_KEYS.every((k) => Object.prototype.hasOwnProperty.call(v, k))) return null;
  const strOk = (x) => x === null || (typeof x === 'string' && x !== '');
  if (!strOk(v.yearGroup) || !strOk(v.subject) || !strOk(v.subCategory)) return null;
  if (!(v.hoursPerWeek === null || (Number.isInteger(v.hoursPerWeek) && v.hoursPerWeek > 0))) return null;
  return Object.fromEntries(DERIVED_KEYS.map((k) => [k, v[k]]));
}
/* 2026-11-24 PXR-WEEKLY-MINUTES(CT-056 v0.1.33 §四 / §七,规格 docs/specs/SPEC-PXR-WEEKLY-MINUTES-r0.md):回包顶层 weeklyMinutes 是 1–2400 的整数 ⇒ 原值;
   其余(键不在、0、负数、小数、字符串、null、超 2400)⇒ null,只读区不出分钟行。不取整、不解析字符串、不截断。 */
export function weeklyMinutesOf(q) {
  const v = isObj(q) ? q.weeklyMinutes : null;
  return Number.isInteger(v) && v >= 1 && v <= 2400 ? v : null;
}
export const fmtWeekMin = (m) => { const h = Math.floor(m / 60), r = m % 60; return h && r ? `${h} hr ${r} min` : h ? `${h} hr` : `${r} min`; };
export const pastWeekOf = (q, v = isObj(q) ? q.pastWeekSchedule : null, hm = (t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t), mi = (t) => +t.slice(0, 2) * 60 + +t.slice(3), ks = (o, k) => Object.keys(o).sort().join() === k, d = isObj(v) && typeof v.weekOf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.weekOf) ? new Date(v.weekOf + 'T00:00:00Z') : null, wk = !!d && ks(v, 'rows,weekOf') && d.getUTCDay() === 1 && d.toISOString().slice(0, 10) === v.weekOf && Array.isArray(v.rows), rows = wk ? v.rows.filter((r) => isObj(r) && Object.keys(r).every((k) => ['day', 'start', 'end', 'subject'].includes(k)) && DAYS.includes(r.day) && hm(r.start) && hm(r.end) && mi(r.start) < mi(r.end)) : []) => (!isObj(q) || !Object.prototype.hasOwnProperty.call(q, 'pastWeekSchedule') ? undefined : rows.length && (weeklyMinutesOf(q) === null || rows.reduce((n, r) => n + mi(r.end) - mi(r.start), 0) <= 2400) ? Object.assign(rows.map((r) => ({ day: r.day, start: r.start, end: r.end, subject: typeof r.subject === 'string' ? r.subject : '' })), { cut: v.rows.length - rows.length }) : null);   /* 2026-12-04 EXT-PW(CT-056 v0.1.50 第一、二节;规格 docs/specs/SPEC-SCH-EXT-PASTWEEK-CONFIRM-CE-r0.md 第四节):pastWeekOf ⇒ 键不在 undefined;合形行(day 七词、start / end 为 HH:mm)逐行留、坏行只丢那一行,subject 不是串当 '';不是对象 / rows 不是数组 / 一行不剩 ⇒ null。2026-12-06 velo#3221 r1(NO.8642,勘误 e2):坏行认定加上 start ≥ end、行里出现 day/start/end/subject 以外的键(subject 可缺,缺或不是串当 ''),丢了几行记在 cut(课表块据此留痕 ext:pw-row-bad,不再静默);weekOf 不是真实周一日期、顶层键集不恰为 weekOf/rows ⇒ null;去掉 25 行上限。2026-12-06 velo#3221 r2(NO.8642):合计上限按计价类型分,逐字对齐后端 extendStudentSource.js —— 只在 weeklyMinutes 合法(weeklyMinutesOf 认的 1–2400 整数,即分钟型,后端 minutesKindOf 的 MINUTES_WEEK_MAX)那一支判合计 ≤ 2400、超过 ⇒ null;其余(整小时型,或 weeklyMinutes 缺 / 不合法)不设合计上限(后端 pastWeekScheduleOf 不设),契约不动。 pwStateOf ⇒ 合形行数组(只读课表)/ 'bad'(畸形,或补项要 schedule 又带了课表:不画课表、不出输入、估价失败、不可确认)/ 'why'(补项要 schedule 且 scheduleReason 恰为两词之一:输入之上一句原因)/ null(照今天)。 */
export const pwStateOf = (q, w = fillNeededOf(q), asks = Array.isArray(w) && w.includes('schedule'), pw = pastWeekOf(q)) => (pw !== undefined ? (asks ? 'bad' : pw || 'bad') : asks && ['no-past-lessons', 'past-unreadable'].includes(q.scheduleReason) ? 'why' : null);
/* 回包里的 subCategoryOptions(v0.1.24.1 §一 / §三):只留合形行 { id, label }(两键非空串、恰两键、id 不重复);不是数组 ⇒ []。 */
export function subOptionsOf(q) {
  const v = isObj(q) ? q.subCategoryOptions : null;
  if (!Array.isArray(v)) return [];
  const seen = new Set();
  return v.filter((r) => isObj(r) && Object.keys(r).length === 2 && typeof r.id === 'string' && r.id !== '' && typeof r.label === 'string' && r.label !== ''
    && !seen.has(r.id) && seen.add(r.id)).map((r) => ({ id: r.id, label: r.label }));
}
/* 回包里的 addonsOffered(v0.1.24.1 §一 / §三):不是数组(含 null、键不在)⇒ null(勾选组不出、入参不带 addonIds);数组 ⇒ 只留合形行(恰四键)。 */
const addonRowOk = (r) => isObj(r) && Object.keys(r).length === 4 && typeof r.addonId === 'string' && r.addonId !== '' && typeof r.displayName === 'string'
  && r.displayName !== '' && typeof r.priceGbp === 'number' && Number.isFinite(r.priceGbp) && typeof r.priceUnit === 'string';
export function addonsOf(q) {
  if (!isObj(q)) return null;
  if (!Array.isArray(q.addonsOffered)) return null;
  const seen = new Set();
  return q.addonsOffered.filter((r) => addonRowOk(r) && !seen.has(r.addonId) && seen.add(r.addonId)).map((r) => ({ addonId: r.addonId, displayName: r.displayName, priceGbp: r.priceGbp, priceUnit: r.priceUnit }));
}

/* PXR-CREDIT-FACE-CE(CT-056 v0.1.45 第 3.1 节 ① + v0.1.46 第二节 / 2.1 节 ②):不是对象(含数组)⇒ none(英镑,契约第一行);两键恰都为 null ⇒ unread;
   三个安全整数且结余 = 余额 − 需扣 ⇒ read;其余(缺键、半个 null、对不上)⇒ bad。缺键不当 null:两键检查只在 unread 行,read 行的安全整数检查本身挡住 undefined。 */
const crFaceOf = (cr) => {
  if (!isObj(cr)) return { k: 'none' };
  const own = (k) => Object.prototype.hasOwnProperty.call(cr, k);
  if (!(Number.isSafeInteger(cr.needCcr) && cr.needCcr > 0)) return { k: 'bad' };
  if (own('balanceCcr') && own('afterCcr') && cr.balanceCcr === null && cr.afterCcr === null) return { k: 'unread', need: cr.needCcr };
  if (Number.isSafeInteger(cr.balanceCcr) && Number.isSafeInteger(cr.afterCcr) && cr.afterCcr === cr.balanceCcr - cr.needCcr) return { k: 'read', need: cr.needCcr, bal: cr.balanceCcr, after: cr.afterCcr };
  return { k: 'bad' };
};
/* 2026-12-10 GLC(CT-056 v0.1.60 第一节 2–3、第二节;规格 docs/specs/SPEC-SCH-EXT-LESSON-COUNT-CE-r0.md 第四节):两键成对、都合形才回 { n, days } ——
   lessonCount 正整数;bankHolidaysSkipped 数组、每项真实 YYYY-MM-DD、严格升序。只带一个 / 任一坏 ⇒ null,两句都不出(页面不替后端补救,不跳过坏项)。 */
export const lessonFaceOf = (q) => {
  const n = isObj(q) ? q.lessonCount : null, d = isObj(q) ? q.bankHolidaysSkipped : null;
  if (!Number.isSafeInteger(n) || n < 1) return null;
  if (!Array.isArray(d)) return null;
  return d.every((v, i) => isIsoDay(v) && (i === 0 || v > d[i - 1])) ? { n, days: d.slice() } : null;
};
/* res = { ok:true, data } | { ok:false, code }。exact 为真、三项 pence 是整数且相加自洽、credit 形状合才画金额(规格 §3.4 (f) 逐字)。 */
export function estimateLine(dlg, res, kinds = FILL_KINDS, productId) {
  const q = res && res.ok === true && isObj(res.data) ? res.data : null;
  const need = fillNeededOf(q);
  if (lay(dlg)) slot(dlg), sumEnd(dlg, q);
  if (need === null) return note(dlg, EXACT_UNAVAILABLE);   // v0.1.24 §三:键在但坏 / 组合不合 ⇒ 通用句
  if (need !== undefined) {
    if (!need.every((k) => kinds.includes(k))) return note(dlg, EXACT_UNAVAILABLE);   // 闭集外的名 ⇒ 不出价、不出输入(GROUPNOW-C:闭集按目标给)
    if (need.includes('subCategory') && !subOptionsOf(q).length) return note(dlg, EXACT_UNAVAILABLE);   // v0.1.24.1 §三:要补子类却没有可选行 ⇒ 补不了
    if (need.length) { note(dlg, COPY.fillFirst); slot(dlg).setAttribute('data-state', 'fill'); return false; }
  }
  if (!q || q.exact !== true) return note(dlg, EXACT_UNAVAILABLE);
  if (lfhListOf(q) === null) return note(dlg, EXACT_UNAVAILABLE);   // v0.1.19 §2.3:键在但坏 ⇒ 当作 exact 不为真
  if (routeListOf(q, productId) === null) return note(dlg, EXACT_UNAVAILABLE);   // v0.1.68 §2.3:routeAsk 键在但坏 ⇒ 同上
  if (startOf(q) === null) return note(dlg, EXACT_UNAVAILABLE);   // v0.1.21 §六:earliestStartDate 键在但坏 ⇒ 同上
  if (![q.subtotalPence, q.vatPence, q.totalPence].every(Number.isInteger)) return note(dlg, EXACT_UNAVAILABLE);
  if (q.subtotalPence + q.vatPence !== q.totalPence) return note(dlg, EXACT_UNAVAILABLE);
  const cf = crFaceOf(q.credit);
  if (cf.k === 'bad') return note(dlg, EXACT_UNAVAILABLE);
  const amount = cf.k === 'read' ? `${ccr(cf.need)} credits · balance ${ccr(cf.bal)}` : cf.k === 'unread' ? `${ccr(cf.need)} credits` : `${gbp(q.subtotalPence)} + VAT ${gbp(q.vatPence)} = ${gbp(q.totalPence)}`;
  const crNote = cf.k === 'read' && cf.bal < cf.need ? COPY.creditAfter.replace('<n>', ccr(cf.after)) : cf.k === 'unread' && q.credit.balanceWithPayer !== true ? COPY.creditUnread : '';   // 2026-12-08 PXR-PAYER-HIDE(CT-056 credit.balanceWithPayer):学区统一付(严格 true)⇒ 读不出那句不出;缺键 / 非布尔照旧出
  const box = slot(dlg);
  box.setAttribute('data-state', 'shown');
  box.textContent = '';
  box.append(el('span', 'pxr-amt', amount), ` · ${EXACT_NOTE}`);
  if (crNote) box.append(el('span', 'pxr-crnote', crNote));
  const lf = lessonFaceOf(q);   // GLC:只在出价这一支画;判不出 ⇒ 不画
  if (lf) box.append(el('span', 'pxr-lessons', lf.n === 1 ? COPY.lessonsOne : fill(COPY.lessonsSay, lf.n))), lf.days.length && box.append(el('span', 'pxr-bankhol', fill(COPY.bankHolSay, lf.days.map(ymd).join(', '), '<d>')));
  return true;
}

/* 请求抛(INTERNAL / 超时 / 桥没路由):红 + 留痕。提交钮照旧可点(D11)。 */
export function estimateFailed(dlg) {
  note(dlg, EXACT_UNAVAILABLE), sumEnd(dlg, null);
  const box = slot(dlg);
  box.setAttribute('data-state', 'failed');
  box.setAttribute('data-trace', 'ext:quote-failed');
  return false;
}

/* ── 假期确认区(D17)──────────────────────────────────────────────────────────────────────── */
const checkedIds = (panel) => [...panel.querySelectorAll('input[type=checkbox]')].filter((b) => b.checked).map((b) => b.value);

function clearPanel(dlg) {
  const old = dlg.querySelector('.pxr-breaks');
  if (old) old.remove();
}

/* ── 延期窗口(PXQ-BREAKS-WINDOW-CE,2026-11-04)───────────────────────────────────────────────
   线上缺陷:弹窗把本区全部假期列出并默认全勾,窗口外的段也送去报价(后端 velo#2055 已在报价侧丢掉窗口外的段)。
   这里让屏上只列与窗口相交的段,勾选与提交也只涉及这些段。
   窗口 = [起, 止]:回包自带 fromIso 键就只认它(不自算);没有这个键才兜底 —— basisFrom 'end' ⇒ previousEndDate 次日,
   'today' ⇒ 伦敦当天;止 = newEndDate。与后端 provisionExtend.js extendCtxOf 学生型同口径。任一端判不出 ⇒ null。 */
const isIsoDay = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof v === 'string' ? v : '');
  if (!m) return false;
  const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return t.getUTCFullYear() === +m[1] && t.getUTCMonth() === +m[2] - 1 && t.getUTCDate() === +m[3];
};
const nextIsoDay = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
const londonToday = () => {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date()).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}`;
  } catch (e) { return ''; }
};
export function windowOf(data) {
  if (!isObj(data)) return null;
  let from;
  if (Object.prototype.hasOwnProperty.call(data, 'fromIso')) from = data.fromIso;
  else if (data.basisFrom === 'end') from = isIsoDay(data.previousEndDate) ? nextIsoDay(data.previousEndDate) : '';
  else if (data.basisFrom === 'today') from = londonToday();
  const to = data.newEndDate;
  return isIsoDay(from) && isIsoDay(to) && from <= to ? { from, to } : null;
}
/* 留下与窗口相交的段(闭区间:段止日 == 窗起日、段起日 == 窗止日都算相交;同后端 rangesOverlap)。
   🔴 段的 start / end 判不出(缺、假日期、倒序)⇒ 照留 —— 交后端判,后端判不出会拒成人工路,不会少扣;
      在这里藏掉 = 不送 = 少扣一段假期。id 不合形的段与 breaksPanel 原判据一样丢。 */
export function breaksInWindow(offered, win) {
  if (!Array.isArray(offered) || !isObj(win)) return null;
  return offered.filter((b) => isObj(b) && typeof b.id === 'string' && b.id).filter((b) => {
    const shaped = isIsoDay(b.start) && isIsoDay(b.end) && b.start <= b.end;
    return !shaped || (b.start <= win.to && win.from <= b.end);
  });
}

/* offered = quote 回包 calendar.breaksOffered。非数组 ⇒ 不画、回 false(宿主据此禁提交钮)。
   academy:只列不勾 + 固定一句;其它:每段一个勾选框,初始全勾、`unchecked` 里的除外,勾选变化 ⇒ onChange(勾中 id[])。 */
export function breaksPanel(dlg, { productId, offered, unchecked, onChange } = {}) {
  clearPanel(dlg);
  if (!Array.isArray(offered)) return false;
  const rows = offered.filter((b) => isObj(b) && typeof b.id === 'string' && b.id);
  const panel = el('div', 'pr2-field full pxr-breaks');
  panel.appendChild(el('label', null, 'Term breaks'));
  if (productId === 'academy') {
    panel.appendChild(el('p', 'pxr-note', COPY.academyBreaks));
    const ul = el('ul', 'pxr-blist');
    for (const b of rows) ul.appendChild(el('li', null, breakText(b)));
    if (rows.length) panel.appendChild(ul);
    else panel.appendChild(el('p', 'pxr-note', COPY.noBreaksInWindow));
  } else {
    if (!rows.length) panel.appendChild(el('p', 'pxr-note', COPY.noBreaksInWindow));
    for (const b of rows) {
      const lab = el('label', 'pxr-bopt');
      const box = el('input');
      box.type = 'checkbox';
      box.value = b.id;
      box.checked = !(unchecked instanceof Set && unchecked.has(b.id));
      if (typeof onChange === 'function') box.addEventListener('change', () => onChange(checkedIds(panel)));
      lab.append(box, ' ' + breakText(b));
      panel.appendChild(lab);
    }
  }
  const est = cardOf(dlg.querySelector('.pr2-estimate'));
  const at = dlg.querySelector('.pr2-sheet-b') || dlg;
  if (est && est.parentNode === at) at.insertBefore(panel, est); else at.appendChild(panel);
  return true;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* YYYY-MM-DD 按日历日切(不经 new Date —— UTC 零点在 BST 下会前移一天);形状不对 ⇒ ''。 */
const ymd = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof v === 'string' ? v : ''); return m && MON[+m[2] - 1] ? `${+m[3]} ${MON[+m[2] - 1]} ${m[1]}` : ''; };
const breakText = (b) => [typeof b.label === 'string' ? b.label : '', ymd(b.start) && ymd(b.end) ? `${ymd(b.start)} – ${ymd(b.end)}` : ''].filter(Boolean).join(' · ');

/* ── 条款勾选(CT-056 v0.1.13 §四;tc 形状 v0.1.14)──────────────────────────────────────────────
   「所见即所传」:屏上价行出了精确金额(data-state=shown,含 credit 读得出 / 读不出两行)才算本次显示了精确报价;三个提交键只取自这份报价。
   tc 的 version / title / bodyHtml 任一不是非空串(v0.1.14 §二)⇒ 判不出条款 ⇒ 价行退 estimateUnavailable、不出勾选、不带三键(走人工路)。
   正文是运营在 CMS 写的 HTML,照报名页(course-enrolment render/terms.js _openTermsDialog)落进空权限 sandbox iframe 的 srcdoc:
   不转义(会打烂排版)、不 innerHTML(等于在弹窗里执行外部内容);srcdoc 走属性赋值。高度固定 px + max-height vh 封顶(Wix 内 vh 量外层)。
   「Terms and Conditions」是弹窗内的展开钮(v0.1.14 §一):展开出 tc.title 与正文,再点收起;不开第二个 dialog、不放外链。
   2026-12-01 NO.8480:线上 Wix 页面层改写了 document.createElement,用它建的 iframe 写 srcdoc 读回空、写只告警 ⇒ 正文框空白(本地与 CI 是原生的,一直绿)。
   改成与报名页同法:iframe 由 innerHTML 的 HTML 解析器建出再写 srcdoc;sandbox 空权限照旧,正文里的脚本不跑。 */
const TC_CSS = '<style>body{font:14px/1.65 system-ui,-apple-system,Segoe UI,sans-serif;color:#2b2b3d;margin:0;padding:2px 4px}table{border-collapse:collapse;width:100%;margin:10px 0}th,td{border:1px solid #e3e3ec;padding:6px 9px;text-align:left;vertical-align:top}th{background:#f6f6f6;font-weight:600}</style>';
const tcOf = (q) => {
  const t = isObj(q) && isObj(q.tc) ? q.tc : null;
  return t && [t.version, t.title, t.bodyHtml].every((v) => typeof v === 'string' && v) ? t : null;
};
/* 条款正文画不出来 ⇒ 不出勾选（PXR-TC-BODY-FAILCLOSED;规格
   `docs/specs/SPEC-PXR-TC-BODY-FAILCLOSED-r0.md`，决策台 NO.8654;出处 NO.8480 / #2646）。
   勾选框随精确报价立即出现、正文要点开才建 iframe ⇒ 勾选早于正文存在，所以这里先探一次。
   🔴 改这段前先读规格 §四 与 §六:「判据为何只能是一句」、「为何不用 finally 统一清理」、
   「探测件为何必须入文档」三条各有一把刀的实跑读数撑着，按「读起来更清楚」改回去会让格恒真。 */
const tcProbeOk = (dlg, tc) => {
  const want = TC_CSS + tc.bodyHtml;
  const host = el('div');
  host.innerHTML = '<iframe sandbox="" data-pxr-probe style="display:none"></iframe>';   // 同 tcBody:HTML 解析器建，不经 document.createElement
  const probe = host.firstChild, stale = dlg.querySelector('iframe[data-pxr-probe]');
  if (stale) stale.remove();   // 上一发被异常打断留下的；不用 finally —— 它会把「忘了摘」兼住
  try {
    dlg.appendChild(probe);   // 必须入文档:不入文档未必走到宿主那一层改写
    probe.srcdoc = want;
    const back = probe.srcdoc;
    probe.remove();
    return typeof back === 'string' && back === want;
  } catch (e) { return false; }
};
function pricedOf(dlg, q) {
  const box = dlg.querySelector('.pr2-estimate');
  if (!box) return null;
  if (box.getAttribute('data-state') !== 'shown') return null;
  const t = tcOf(q);
  if (!t) { note(dlg, EXACT_UNAVAILABLE); return null; }
  const priced = { tc: t, keys: Object.assign({ tcVersion: t.version, expectedTotalPence: q.totalPence }, isObj(q.credit) ? { expectedNeedCcr: q.credit.needCcr } : {}) };
  /* 每一发报价重探一次，旧结论不沿用;结论挂弹窗本身而不挂 `.pxr-tcw`
     （后者首发时还没建，两发会落在两个对象上 ⇒ 「沿用旧结论」量不出来）。 */
  const wrap = dlg;
  wrap.tcOk = tcProbeOk(dlg, priced.tc);
  if (!wrap.tcOk) { note(dlg, EXACT_UNAVAILABLE); return null; }
  return priced;
}
function tcBody(wrap) {
  const tc = wrap.tc, box = el('div', 'pxr-tcbody');
  box.innerHTML = '<b></b><iframe sandbox=""></iframe>';   // iframe 由 HTML 解析器建,不经 document.createElement(同报名页;见上 NO.8480)
  const fr = box.lastChild;
  box.firstChild.textContent = fr.title = tc.title;
  fr.srcdoc = TC_CSS + tc.bodyHtml;
  return box;
}
function tcBox(dlg, priced) {
  let wrap = dlg.querySelector('.pxr-tcw');
  if (!priced) { if (wrap) wrap.remove(); return null; }
  if (!wrap) {
    const [pre, post] = COPY.tcLabel.split('Terms and Conditions');
    const box = el('input'), lab = el('label'), open = el('button', 'pxr-tclink', 'Terms and Conditions'), row = el('div', 'pxr-tc');
    box.type = 'checkbox', open.type = 'button';
    open.setAttribute('aria-expanded', 'false');
    lab.append(box, ' ' + pre.trimStart());   // 句尾空格留着:textContent 与 COPY.tcLabel 逐字同
    row.append(lab, open, post);
    wrap = el('div', 'pxr-tcw');
    wrap.append(row);
    open.addEventListener('click', () => {
      const shown = wrap.querySelector('.pxr-tcbody');
      if (shown) shown.remove(); else wrap.append(tcBody(wrap));
      open.setAttribute('aria-expanded', String(!shown));
    });
    cardOf(dlg.querySelector('.pr2-estimate')).after(wrap);
  }
  /* 版本换了 ⇒ 对旧版的那一勾作废（规格 §二 While / T3 REQUOTE-RECHECK）:
     不清等于替家长同意了他没读过的那份。 */
  const prevTc = wrap.tc;
  wrap.tc = priced.tc;
  if (!prevTc || prevTc.version !== priced.tc.version) { const b0 = wrap.querySelector('input'); if (b0) b0.checked = false; }
  const shown = wrap.querySelector('.pxr-tcbody');
  if (shown) shown.replaceWith(tcBody(wrap));   // 重报价换了版本 ⇒ 展开着的正文跟着换
  return wrap.querySelector('input');
}
function whyLine(dlg, text) {
  const foot = dlg.querySelector('.pr2-sheet-f'), go = foot && foot.querySelector('.pr2-btn.primary');
  let why = dlg.querySelector('.pxr-why');
  if (!text || !foot) { if (why) why.remove(); if (go) go.removeAttribute('aria-describedby'); return; }
  if (!why) { why = el('span', 'pr2-why pxr-why'); why.id = 'pxrTcWhy'; foot.prepend(why); }
  why.classList.remove('pxr-why-on'), why.removeAttribute('role');   // EXT-GO-REACT:点击时的强调只到下一次 gate 重算为止(need 之后再加回)
  why.textContent = text;
  if (go) go.setAttribute('aria-describedby', 'pxrTcWhy');
}
/* 补选块(v0.1.19 §2.3):价行之下、条款勾选之上;每名学生一行 = 名字(空串 ⇒ Pupil <序号>)+ 三个单选,没有预选。
   list 为 null / 空数组 ⇒ 不出这一块。sel = ref ⇒ 值,由报价器持有(改日期重画时据此保留仍在清单里的选择)。 */
function lfhBox(dlg, list, sel, onPick) {
  const old = dlg.querySelector('.pxr-lfh');
  if (old) old.remove();
  if (!Array.isArray(list) || !list.length) return;
  const box = el('div', 'pr2-field full pxr-lfh');
  box.appendChild(el('label', null, LFH_ASK.label));
  list.forEach((r, i) => {
    const who = r.name || fill(COPY.lfhPupil, i + 1);
    const row = el('div', 'pxr-lfhrow'), opts = el('div', 'pxr-lfhopts');
    row.setAttribute('data-ref', r.ref);
    opts.setAttribute('role', 'radiogroup');
    opts.setAttribute('aria-label', `${LFH_ASK.label} · ${who}`);
    for (const [v, t] of LFH_ASK.opts) {
      const lab = el('label', 'pxr-lfhopt'), b = el('input');
      b.type = 'radio', (b.name = `pxrLfh${i}`), (b.value = v), (b.checked = sel.get(r.ref) === v);
      b.addEventListener('change', () => { if (b.checked) onPick(r.ref, v); });
      lab.append(b, ' ' + t);
      opts.appendChild(lab);
    }
    row.append(el('b', 'pxr-lfhwho', who), opts);
    box.appendChild(row);
  });
  cardOf(dlg.querySelector('.pr2-estimate')).after(box);
}
/* 学习路线块(CT-056 v0.1.68 §2.3):在补选块(没有就价行)之后、条款之上;每名学生一行三选一,没有预选、不按上一单预选。
   Progress route 那一项按第 3 行写约 20 分钟(勘误 e2,弹窗不读年级)。 */
function routeBox(dlg, list, sel, onPick) {
  const old = dlg.querySelector('.pxr-route');
  if (old) old.remove();
  if (!Array.isArray(list) || !list.length) return;
  const box = el('div', 'pr2-field full pxr-route');
  box.appendChild(el('label', null, ROUTE_ASK.label));
  list.forEach((r, i) => {
    const who = r.name || fill(COPY.lfhPupil, i + 1), row = el('div', 'pxr-lfhrow pxr-routerow'), opts = el('div', 'pxr-routeopts');
    row.setAttribute('data-ref', r.ref), opts.setAttribute('role', 'radiogroup'), opts.setAttribute('aria-label', `${ROUTE_ASK.label} · ${who}`);
    for (const [v, t] of ROUTE_ASK.opts) {
      const lab = el('label', 'pxr-lfhopt'), b = el('input');
      b.type = 'radio', (b.name = `pxrRoute${i}`), (b.value = v), (b.checked = sel.get(r.ref) === v);
      b.addEventListener('change', () => { if (b.checked) onPick(r.ref, v); });
      lab.append(b, ' ' + (v !== 'progress' ? t : t.replace('{N}', ROUTE_MINS)));
      opts.appendChild(lab);
      if (v === 'progress') opts.appendChild(el('p', 'pxr-routesub', ROUTE_ASK.daily));
    }
    row.append(el('b', 'pxr-lfhwho', who), opts);
    box.appendChild(row);
  });
  for (const n of ROUTE_ASK.notes) box.appendChild(el('p', 'pxr-routesub', n));
  (dlg.querySelector('.pxr-lfh') || cardOf(dlg.querySelector('.pr2-estimate'))).after(box);
}
/* 起算日框(v0.1.21 §五):放在正文最上面(「Extend by」之前);opt = { min, value, gap } | null(⇒ 收起)。
   默认值与最小值都来自回包,不拿浏览器日期;选到最小值之前 / 不合形 ⇒ 退回原值、不重取。gap === true ⇒ 框下一句 gapNotice。
   框只建一次、重报价时就地更新(重建会打断正在用的日期选择器);自选结束日的最小值跟着起算日走(须晚于它)。 */
function startBox(dlg, opt, onPick) {
  let box = dlg.querySelector('.pxr-start');
  const cust = dlg.querySelector('#extCustomDate');
  if (!opt) { if (box) box.remove(), cust && (cust.min = tomorrow()); return; }
  if (!box) {
    const at = dlg.querySelector('.pr2-sheet-b') || dlg, inp = el('input', 'pr2-input');
    box = el('div', 'pr2-field pxr-start');
    inp.type = 'date', (inp.id = 'extStartDate');
    const lab = el('label', null, COPY.startLabel);
    lab.htmlFor = 'extStartDate';
    inp.addEventListener('change', () => {
      const v = inp.value;
      if (!isIsoDay(v) || v < inp.min) { inp.value = box.dataset.v; return; }
      if (v !== box.dataset.v) box._pick(v);
    });
    box.append(lab, inp, el('p', 'pxr-gap'));
    at.insertBefore(box, at.firstChild);
  }
  const inp = box.querySelector('input'), gap = box.querySelector('.pxr-gap');
  box._pick = onPick, (box.dataset.v = opt.value), (inp.min = opt.min), (inp.value = opt.value);
  gap.textContent = opt.gap ? COPY.gapNotice : '', (gap.hidden = !opt.gap);
  if (cust) cust.min = nextIsoDay(opt.value);
}
/* 写腿回包 orderRequestId 合形(PR-REQ- 加 6 位大写十六进制)⇒ orderPlaced 那句;否则 '' ⇒ 宿主沿用既有成功文案。 */
export const placedText = (d) => (isObj(d) && typeof d.orderRequestId === 'string' && /^PR-REQ-[0-9A-F]{6}$/.test(d.orderRequestId) ? fill(COPY.orderPlaced, d.orderRequestId, '<id>') : '');
/* EXTEND-NO-TICKET(CT-056 v0.1.16 §三):订单没生成时写腿回的三个码各一句。
   别的码、缺码、不是字符串 ⇒ ''(调用方沿用既有的笼统失败句)。消费者按常量断言,不抄字面。 */
export const ORDER_REFUSED = Object.freeze({
  EXTEND_ORDER_RETRY: 'We couldn’t place your extension order, so nothing has been requested. Close this window, open Extend again to see the latest price, and try once more. If it still doesn’t go through, raise a ticket or contact us.',
  EXTEND_ORDER_CONTACT: 'We couldn’t place your extension order, so nothing has been requested. Please raise a ticket or contact us and we’ll arrange the extension with you.',
  EXTEND_ORDER_UNCONFIRMED: 'We couldn’t confirm your extension order. It may already have been placed — look for the confirmation email before trying again. If it hasn’t arrived, raise a ticket or contact us.',
  EXTEND_ORDER_HANDED_OVER: 'Your request has been passed to our team. We will email you to confirm the extension — you do not need to do anything else.',
  EXTEND_SUBJECT_HOURS_SHORT: 'Each subject needs at least 1 hour per week. Please increase the weekly hours or reduce the number of subjects.',   // 2026-12-14 COMPASS-SUBJECT-HOURS(velo docs/specs/SPEC-COMPASS-SUBJECT-HOURS-2026-12-14.md 第二节):MJ 定稿句;只进提交这张表,报价那十码不动
  EXT_GROUP_ALREADY_EXTENDED: GROUP_ALREADY });   // GROUPNOW-C(CT-056 v0.1.29.2 第二节):写腿占位前判已续   // EXTEND-FAIL-TICKET(CT-056 v0.1.27 §五):已转人工、学校不用动作;句逐字照冻结件;与收尾括号同行 = 共享池余量 0 不加行
export const refusedText = (code) => (typeof code === 'string' && Object.prototype.hasOwnProperty.call(ORDER_REFUSED, code) ? ORDER_REFUSED[code] : '');
/* COMPASS-SUBJECT-HOURS:续课因每周小时少于科目数被拒 ⇒ 定稿句下一颗「Request a change」,开哪个提单弹窗由宿主定(fn;不是函数 ⇒ 不出钮)。别的码一律不出。
   subjectCountOf:数组 ⇒ 去重个数(有一项不是非空串 ⇒ null);串 ⇒ 按逗号拆开数(Students.subjects 有逗号串写法);判不出 ⇒ null。
   changeText(x):x = { studentName, subjectCount, hoursPerWeek },缺哪项就不写哪项。 */
export const subjectCountOf = (v) => { const a = (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []).map((t) => (typeof t === 'string' ? t.trim() : '')), n = new Set(a.filter(Boolean)).size; return n && !(Array.isArray(v) && a.includes('')) ? n : null; };
export function changeText(x) {
  const o = isObj(x) ? x : {}, name = typeof o.studentName === 'string' ? o.studentName.trim() : '';
  const say = (n, one, tail = '') => (Number.isFinite(n) && n > 0 ? [`${+n.toFixed(2)} ${one}${n === 1 ? '' : 's'}${tail}`] : []);
  const nums = [...say(o.subjectCount, 'subject'), ...say(o.hoursPerWeek, 'hour', ' per week')].join(', ');
  return 'Change request' + (name && ' for ' + name) + (nums && ': ' + nums);
}
export function changeBtn(host, code, fn) {
  if (!host || code !== 'EXTEND_SUBJECT_HOURS_SHORT' || typeof fn !== 'function') return;
  const b = el('button', 'pr2-btn ghost pxr-chg', 'Request a change');
  b.type = 'button', (b.style.cssText = 'display:flex;width:fit-content;grid-column:1/-1;margin-top:10px;font-family:var(--pr2-sans)'), b.addEventListener('click', fn), host.appendChild(b);
}

/* ADD-SUPPORT(CT-ADD-SUPPORT v0.1;规格 pages docs/SPEC-SCH-ADD-SUPPORT-CE-r0.md AD4):目标种类 kind:'addSupport'(恰三键 kind / studentId / item)。
   不出预设、起算日框、结束日输入与 focus areas;开始日与结束日只读(估价回包两日期);价行、条款、补选复用延期那一套(回包压平成延期价行的形状)。
   英文句 MJ 过目(规格 §十 表四);ADDSUP_ALREADY 与学校页运行时件 ADDSUP_CARD_ALREADY 逐字同。 */
export const ADDSUP_ALREADY = Object.freeze({ welfare: 'A welfare call is already on this pupil’s order.', evolve: 'Evolve is already on this pupil’s order.' });
export const ADDSUP_IN_PROGRESS_SAY = 'Another update is in progress, so this request wasn’t added. Please close this window and try again in a few minutes.';
export const ADDSUP_PRICE_CHANGED_SAY = 'The price has changed since you opened this. Please check the new price and confirm again.';

/* ── ESI-CE 四块(补项输入 / 只读配置 / 加购勾选 / 联系人四格)──────────────────────────────────────
   都住价行之前的同一个容器 .pxr-esi(固定顺序:只读、补项、加购、财务);四块都空 ⇒ 容器拿掉(旧后端时弹窗 DOM 与改动前逐字同)。 */
const FILL_LABEL = Object.freeze({ yearGroup: 'Year group', schedule: 'Weekly timetable', subject: 'Subject', subCategory: 'Sub-category', startDate: 'Start date',
  customTiming: 'Do these sessions run at custom times?' });   // 末一名 GROUPNOW-C:照 r0 规格 §十 待裁 1 草稿逐字;隔周那一问 2026-12-10 随 CT-056 v0.1.59 删
const DAYS = Object.freeze(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);   // 照抄后端 sessionDerive.js DAY_TOKENS,逐字
const SCHED_MAX = 25, FIN_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/; const CONTACT_FIELDS = PREFILL_KEYS; const CONTACT_REQUIRED = ['financeName', 'financeEmail', 'itEmail'];   // 邮箱形与报名页 lib/copy.js valErr 同
const ESI_ORDER = ['pxr-grp', 'pxr-derived', 'pxr-pw', 'pxr-fill', 'pxr-addons', 'pxr-fin'];   // pxr-pw:2026-12-04 EXT-PW 课表块(只读课表 / 等待句 / 原因句),住只读配置之后、补项输入之上
function esiPart(dlg, cls) {
  let host = dlg.querySelector('.pxr-esi');
  if (!host) { host = el('div', 'pxr-esi'); cardOf(slot(dlg)).before(host); styled(host); }
  let part = host.querySelector(`:scope > .${cls}`);
  if (!part) {
    part = el('div', cls);
    const after = ESI_ORDER.slice(ESI_ORDER.indexOf(cls) + 1).map((c) => host.querySelector(`:scope > .${c}`)).find(Boolean);
    host.insertBefore(part, after || null);
  }
  return part;
}
function esiDrop(dlg, cls) { const n = dlg.querySelector(`.pxr-esi > .${cls}`); if (n) n.remove(); }
function esiTidy(dlg) { const h = dlg.querySelector('.pxr-esi'); if (h && !h.children.length) h.remove(); }
function derivedBox(dlg, der, asked, wm) {
  /* 2026-11-24 PXR-WEEKLY-MINUTES:hoursPerWeek 为 null、weeklyMinutes 合形 ⇒ 那一行按分钟写;补项在问课表(schedule)时不出,同后端整小时那一支(问课表 ⇒ hoursPerWeek 置 null)。 */
  const val = (k) => (der[k] !== null ? String(der[k]) : k === 'hoursPerWeek' && wm !== null && !asked.includes('schedule') ? fmtWeekMin(wm) : null);
  const rows = der ? DERIVED_SHOW.filter(([k]) => !asked.includes(k) && val(k) !== null && val(k).trim() !== '').map(([k, t]) => [k, k === 'yearGroup' && /^Grade /.test(val(k)) ? 'Grade' : t]) : [], ctx = lay(dlg) && dlg.querySelector('#groupExtendCtx'), old = dlg.querySelector('.pxr-tags');
  if (old) old.remove();
  if (ctx) {   // 2026-12-08 PXR-DIALOG-LAYOUT:学生型续期 ⇒ 标题下一行标签(名字留给读屏);科目逗号分开各一枚;时长写「1 hr / week」
    esiDrop(dlg, 'pxr-derived');
    const tags = el('div', 'pxr-tags');
    tags.setAttribute('data-derived', '');
    for (const [k, t] of rows) for (const v of (k === 'subject' ? val(k).split(',') : [val(k)]).map((x) => x.trim()).filter(Boolean)) {
      const g = el('span', 'pxr-tag');
      g.setAttribute('data-derived-row', k), g.append(el('span', 'pxr-vh', t), el('span', 'v', v)), k === 'hoursPerWeek' && g.appendChild(el('span', 'u', `${der[k] !== null ? ' hr' : ''} / week`)), tags.appendChild(g);   // .v 仍是原值(与旧只读行同),单位另一枚 span
    }
    if (tags.children.length) ctx.after(tags);
    return;
  }
  if (!rows.length) return esiDrop(dlg, 'pxr-derived');
  const box = esiPart(dlg, 'pxr-derived');
  box.className = 'pxr-derived pr2-field full';
  box.setAttribute('data-derived', '');
  box.textContent = '';
  box.appendChild(el('label', null, COPY.derivedTitle));
  for (const [k, t] of rows) {
    const r = el('div', 'pxr-drow');
    r.setAttribute('data-derived-row', k);
    r.append(el('span', null, t), el('span', 'v', val(k)));
    box.appendChild(r);
  }
}
function pwBox(dlg, st, href, onTick) {   /* 2026-12-04 EXT-PW(规格第二、五节):课表块 st = 'wait'(等待句 + 三行骨架)/ 合形行数组(只读行 + 确认 + 改时间句)/ 'why'(原因句)/ 其余 ⇒ 拿掉。回确认框或 null;同一份行重画不换框(已勾的留着),行变了要重新勾。 */
  if (st !== 'wait' && st !== 'why' && !Array.isArray(st)) return esiDrop(dlg, 'pxr-pw'), null; const box = esiPart(dlg, 'pxr-pw'), sig = JSON.stringify(st) + (Array.isArray(st) ? '#' + st.cut : ''), lab = el('label', 'pxr-aopt'), b = el('input'); if (box._sig === sig) return box.querySelector('[data-pw-ok]');
  box.className = 'pxr-pw pr2-field full', (box._sig = sig), (box.textContent = ''), box.setAttribute('data-pw', Array.isArray(st) ? 'rows' : st), Array.isArray(st) && st.cut > 0 ? box.setAttribute('data-trace', 'ext:pw-row-bad') : box.removeAttribute('data-trace'); if (st === 'why') return box.appendChild(el('p', 'pxr-say', COPY.pwReason)), null;
  box.appendChild(el('label', null, FILL_LABEL.schedule)); if (st === 'wait') return box.append(el('p', 'pxr-say', COPY.pwWait), el('div', 'pr2-sk'), el('div', 'pr2-sk'), el('div', 'pr2-sk')), null;
  for (const r of st) { const n = el('div', 'pxr-pwrow'); n.setAttribute('data-pw-row', ''), n.append(el('span', null, r.day), el('span', null, `${r.start}–${r.end}`)); if (r.subject) n.appendChild(el('span', 's', r.subject)); box.appendChild(n); }
  b.type = 'checkbox', b.setAttribute('data-pw-ok', ''), b.addEventListener('change', onTick), lab.append(b, ' ' + COPY.pwOk); return box.append(lab, linkSentence(COPY.pwChange, href)), b;
}
/* 加购单价字样(NO.8769 编排者转 MJ 裁,规格第十节字样表 13 种;本弹窗只有一名学生,略去 per student)。不在表里 ⇒ 不出价,不猜单位。 */
const PRICE_UNIT = Object.freeze({ per_student_per_week: ' / week', per_student_per_month: ' / month', per_student_per_series: ' / series', per_student_per_document: ' / document',
  per_student_per_subject_per_mock: ' / subject / mock', per_student_per_subject_per_month: ' / subject / month', per_paper: ' / paper', per_hour_uplift: ' / hour', per_student: '', per_group: ' / group',
  per_cohort_per_month: ' / cohort / month', per_cohort: ' / cohort', flat: '' });
const priceFace = (r) => (Object.prototype.hasOwnProperty.call(PRICE_UNIT, r.priceUnit) && typeof r.priceGbp === 'number' && Number.isFinite(r.priceGbp) && r.priceGbp >= 0
  ? `${r.priceUnit === 'per_hour_uplift' ? '+' : ''}£${r.priceGbp.toLocaleString('en-GB', Number.isInteger(r.priceGbp) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${PRICE_UNIT[r.priceUnit]}` : '');
function addonBox(dlg, list, sel, onToggle, gbp) {
  if (!list || !list.length) return esiDrop(dlg, 'pxr-addons');
  const box = esiPart(dlg, 'pxr-addons');
  box.className = 'pxr-addons pr2-field full';
  box.textContent = '';
  box.appendChild(el('label', null, COPY.addonsTitle));
  for (const r of list) {
    const lab = el('label', 'pxr-aopt'), b = el('input');
    lab.setAttribute('data-addon', '');
    b.type = 'checkbox', (b.value = r.addonId), (b.checked = sel.has(r.addonId));
    b.addEventListener('change', () => { if (b.checked) sel.add(r.addonId); else sel.delete(r.addonId); onToggle(); });
    const pr = lay(dlg) && gbp ? priceFace(r) : '';
    lab.append(b, pr ? el('span', 'pxr-aname', ' ' + r.displayName) : ' ' + r.displayName);   // 有单价 ⇒ 名字包一层可收窄折行(字不变),单价贴右;名字留不足 120px 或单价放不下本行(值域内的极大有限数)⇒ 单价整块换到下一行再折(PXR-LAYOUT-LONGEST,2790 r1)
    if (pr) lab.appendChild(el('span', 'pxr-aprice', pr));   // 2026-12-08 PXR-DIALOG-LAYOUT:单价(不含 VAT),白名单外 / 负价不出
    box.appendChild(lab);
  }
}
/* 联系人四格:on 为假 ⇒ 拿掉、回 null;第一次出现时按预填写值(之后重报价不覆盖学校改过的值)。 */
const CONTACT_LABEL = { financeName: COPY.finName, financeEmail: COPY.finEmail, itName: COPY.itName, itEmail: COPY.itEmail };
function finBox(dlg, on, pre) {
  if (!on) { esiDrop(dlg, 'pxr-fin'); return null; }
  const had = dlg.querySelector('.pxr-esi > .pxr-fin');
  const box = esiPart(dlg, 'pxr-fin');
  if (!had) {
    box.className = 'pxr-fin';
    for (const k of CONTACT_FIELDS) {   // ESI-CONTACT-ASK(编排者 2026-11-19 16:4xZ):联系人四格每次都出,预填可改
      const w = el('div', 'pr2-field full'), lab = el('label', null, CONTACT_LABEL[k]), n = el('input', 'pr2-input');
      n.type = /Email$/.test(k) ? 'email' : 'text', (n.id = `pxrFin_${k}`), n.setAttribute('data-fin', k);
      lab.htmlFor = n.id;
      w.append(lab, n);
      box.appendChild(w);
    }
  }
  const fin = Object.fromEntries(CONTACT_FIELDS.map((k) => [k, box.querySelector(`[data-fin="${k}"]`)]));
  if (!had && pre) for (const k of CONTACT_FIELDS) fin[k].value = pre[k];   // 只在四格第一次出现时预填:学校改过的不被后续回包覆盖
  return fin;
}

/* ── 估价控制器:一个弹窗一只 ──────────────────────────────────────────────────────────────────
   opts:{ dlg, call(method, args) ⇒ Promise<data>(拒包 reject 带 .code), target(extendTarget),
          productId, noteEl, weekPresets(周数预设钮集合), onRefuse(code, say), onReady(bool) }
   开窗即清掉上一窗留下的估价行与假期区。END_DATE_UNKNOWN ⇒ 禁 weekPresets(自填照可用);
   onRefuse 只在要宿主出 toast 的两个码(NOT_OWNER / PROVISION_NOT_FOUND)上回调;PROVISION_NOT_FOUND 另由本件关窗(CT-056 §五)。
   quote(preset, newEndDate):发 getProvisionExtensionQuote;非 academy 首发 breaks:[] 探出 breaksOffered,
   画区(全勾)后立刻用全部 id 再发一次,屏上只认与当前勾选一致的那一发(代次)。academy 永不带 breaks 键。
   2026-11-04 起「全部」= 与本发回包窗口相交的段;每次回包都比「这一发带的」与「新窗口下该带的」,不一致就自动补发一次
   (换结束日期后窗口变了也走这条);补一次仍对不上 ⇒ 判不出 ⇒ 不出价、禁提交。学校取消过的段换窗口后仍保持取消。
   breaks():提交时用的勾中 id;academy ⇒ undefined(调用方据此不带键);区间还没探到 ⇒ null(调用方自定带不带)。
   精确报价(v0.1.13):onReady 另受条款勾选约束 —— 显示了精确报价而没勾 ⇒ 禁提交、钮旁出 tcWhy;
   args(base):勾了 ⇒ base 并上 tcVersion / expectedTotalPence(/ expectedNeedCcr);否则原样回 base。placed = placedText。
   补选(v0.1.19 §2.3):清单非空而有人没选 ⇒ 禁提交、钮旁出 lfhRequired(先于 tcWhy);选全且勾了条款 ⇒ args 另带 learningFromHome { ref: 值 }。
   起算日(v0.1.21 §五):学生型、精确价、回包带合形 earliestStartDate ⇒ 起算日框(startBox);改了 ⇒ 带 startDate 重取;框在 ⇒ args 带 startDate。 */
/* v0.1.20 §六:弹窗里的字。第 ② 句所有延期弹窗每次出;订单型(order = 订单行)另出只读清单(各科、学生,无任何勾选)+ 第 ① 句,
   endDiffers 恰 true ⇒ 提交钮上方第 ③ 句(只读后端给的标记,不禁提交钮)。 */
function diffLine(dlg, on, href) {
  const old = dlg.querySelector('.pxr-diff'), foot = dlg.querySelector('.pr2-sheet-f');
  if (old) old.remove();
  if (on === true && foot) foot.prepend(linkSentence(COPY.orderEndDiffers, href, 'pxr-say pxr-diff'));
}
/* 2026-12-09 CT-056 v0.1.57 第三节 3.2(只在宿主传 pick === true 的订单型弹窗出,学校首页传、信托看板不传):一行一个组,顺序 = subjects 顺序,已续的也列。
   M = 可续项(extended 不是恰 true)个数;G = 每个可续项的 groupId 去空白后非空、且原串两两不同。自上而下第一条命中:
   1 G 不成立 ⇒ 可续全勾、全不可改、目标恰两键;2 G 且 M = 1 ⇒ 那项勾上不可改、恰三键;3 G 且 M ≥ 2 ⇒ 默认全勾、可续项可改、恰三键(groupIds 按清单顺序,全勾也带)。
   已续项:不勾、不可改、行尾 Extended。2026-12-12 SCH-ORDER-ENDED-NO-EXTEND:ended 恰 true 的组同样不计入可续项 —— 不勾、不可改、行尾 Ended(两键都真 ⇒ Extended)。pickOf 回 { rows, g, sel(勾中项下标), edit, target() }。 */
export function pickOf(order, ork) {
  const rows = order.subjects.map((s, i) => ({ s, i, done: s.extended === true || s.ended === true })), live = rows.filter((r) => !r.done);
  const g = live.every((r) => typeof r.s.groupId === 'string' && r.s.groupId.trim() !== '') && new Set(live.map((r) => r.s.groupId)).size === live.length;
  const sel = new Set(live.map((r) => r.i));
  return { rows, g, sel, edit: g && live.length >= 2, target: () => Object.assign({ kind: 'order', orderRequestId: ork }, g ? { groupIds: rows.filter((r) => sel.has(r.i)).map((r) => r.s.groupId) } : {}) };
}
function pickList(pk, onPick) {
  const ul = el('ul', 'pxr-gpick');
  for (const r of pk.rows) {
    const li = el('li'), lab = el('label'), b = el('input'), nm = typeof r.s.groupName === 'string' && r.s.groupName.trim() ? r.s.groupName.trim() : fill(COPY.pickGroup, r.i + 1);
    b.type = 'checkbox', (b.checked = pk.sel.has(r.i)), (b.disabled = r.done || !pk.edit);
    li.setAttribute('data-gi', String(r.i));
    if (r.done) li.setAttribute('data-done', '');
    b.addEventListener('change', () => { if (b.checked) pk.sel.add(r.i); else pk.sel.delete(r.i); onPick(); });
    lab.append(b, el('span', null, [nm, labelOf(r.s)].filter(Boolean).join(' · ')));
    if (r.done) lab.appendChild(el('span', 'pxr-gx', r.s.extended === true ? COPY.pickDone : COPY.pickEnded));
    li.appendChild(lab), ul.appendChild(li);
  }
  return ul;
}
/* 2027-01-01 SCH-EXT-OTHER-GROUPS(决策台 NO.10481;规格 docs/specs/SPEC-SCH-EXT-OTHER-GROUPS-r0.md):这些学生还在上、也快到期、没续过的本校别的组。
   src = 宿主的首页快照,只读 provisions(groupLinks / thresholds.amber)与 groups(组名、时段)两片;宿主没给(信托看板)⇒ 空。
   只提示,不碰价格、钮与入参。方向只有一个:判不出就不列。同一个班号先在原列表里数(坏的那项也算一次),出现两次就两项都不列,然后才剔不合形的项;一项只读那五个键,另有不认识的键不读它、也不因此丢掉这一项。人只按学生号对,不按姓名;续没续过只认 groupLinks 的 extended 恰为空串,不看组卡 extendState(它不认按订单续)。
   快到期 = 剩余天数 ≤ amber,或不晚于正在续的那个之后 6 天(按上课日分的几组同一周里先后结束)。后一条要正在续的结束日读得出:订单行、学生行的来源是 unknown 或日期不合形 ⇒ 只用前一条,哪怕行上还留着天数。 */
const OG_WEEK = 6, filled = (v) => typeof v === 'string' && v.trim() !== '';
const dmyMs = (v) => { const m = /^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})$/.exec(typeof v === 'string' ? v : ''), i = m ? MON.indexOf(m[2]) : -1, t = i < 0 ? NaN : Date.UTC(+m[3], i, +m[1]); return new Date(t).getUTCDate() === (m ? +m[1] : 0) ? t : null; };
const linkOk = (x) => isObj(x) && filled(x.classId) && Array.isArray(x.studentIds) && Array.from(x.studentIds).every(filled) && new Set(x.studentIds).size === x.studentIds.length
  && dmyMs(x.endDateStr) !== null && Number.isInteger(x.daysLeft) && x.daysLeft >= 0 && ['', 'extended', 'unknown'].includes(x.extended);
const slotText = (g, s = g.weeklySlots) => (Array.isArray(s) && s.length > 0 && s.every((x) => isObj(x) && DAYS.includes(x.weekday) && typeof x.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time))
  ? s.map((x) => `${x.weekday} ${x.time}`).join(', ') + (filled(g.zoneLabel) ? ` ${g.zoneLabel.trim()}` : '') : '');
export function otherGroupsOf(src, target, it) {
  const on = (x) => isObj(x) && x.visible === true && x.connected === true, P = isObj(src) ? src.provisions : null, G = isObj(src) ? src.groups : null, t = isObj(target) ? target : {}, row = isObj(it) ? it : {};
  const amber = on(P) && isObj(P.thresholds) ? P.thresholds.amber : null;
  if (!on(P) || !on(G) || !Array.isArray(P.groupLinks) || !Array.isArray(G.items) || !Number.isInteger(amber) || amber < 1) return [];
  const once = (list, key, v) => list.filter((x) => isObj(x) && x[key] === v).length === 1, links = P.groupLinks.filter((x) => linkOk(x) && once(P.groupLinks, 'classId', x.classId));
  const mine = t.kind === 'groupNow' ? [t.classId] : t.kind === 'order' && Array.isArray(row.subjects) ? row.subjects.map((s) => (isObj(s) ? s.classId : '')).filter(filled) : [], own = links.filter((x) => mine.includes(x.classId));
  const pupils = new Set(t.kind === 'student' ? [row.studentId].filter(filled) : own.flatMap((x) => x.studentIds)), end = t.kind === 'groupNow' ? (own[0] || {}).daysLeft : row.endSource !== 'unknown' && dmyMs(row.endDateStr) !== null ? row.daysLeft : null, last = Number.isSafeInteger(end) ? Math.max(amber, end + OG_WEEK) : amber;
  return links.filter((x) => !mine.includes(x.classId) && x.extended === '' && x.daysLeft <= last && x.studentIds.some((id) => pupils.has(id)) && once(G.items, 'groupId', x.classId))
    .map((x) => ({ x, g: G.items.find((g) => isObj(g) && g.groupId === x.classId) })).filter(({ g }) => filled(g.name) && !g.shared)
    .map(({ x, g }) => ({ classId: x.classId, at: dmyMs(x.endDateStr), name: g.name.trim(), text: [g.name.trim(), slotText(g), `Ends ${x.endDateStr.replace(/ \d{4}$/, '')}`].filter(Boolean).join(' · ') })).sort((a, b) => a.at - b.at || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
function ogBox(dlg, rows, kind) {
  const tutor = dlg.querySelector('.pxr-tutor'), box = el('div', 'pxr-og'), ul = el('ul');
  if (!tutor || !rows.length) return;
  rows.forEach((r) => ul.appendChild(el('li', null, r.text)));
  box.append(el('b', null, COPY.ogTitle), el('p', null, { groupNow: COPY.ogGroup, order: COPY.ogOrder, student: COPY.ogPupil }[kind]), ul);
  tutor.after(box);
}
function dlgNotes(dlg, order, href, pk, onPick) {
  dlg.querySelectorAll('.pxr-ordbox, .pxr-tutor, .pxr-diff').forEach((n) => n.remove());
  const at = dlg.querySelector('.pr2-sheet-b');
  if (!at) return;
  styled(at);
  const tutor = el('p', 'pxr-say pxr-tutor', COPY.teacherHint);
  at.insertBefore(tutor, at.firstChild);
  if (!order) return;
  const t = orderText(order), box = el('div', 'pr2-field full pxr-ordbox'), subj = el('ul', 'pxr-olist'), pup = el('ul', 'pxr-olist');
  for (const s of t.subjects.split(' · ').filter(Boolean)) subj.appendChild(el('li', null, s));
  if (order.pupils.length) order.pupils.forEach((p, i) => pup.appendChild(el('li', null, p || fill(COPY.lfhPupil, i + 1)))); else pup.appendChild(el('li', null, COPY.noPupils));
  box.append(el('label', null, pk ? COPY.pickTitle : 'Subjects'), pk ? pickList(pk, onPick) : subj, el('label', null, 'Pupils'), pup, linkSentence(COPY.orderWhole, href));
  at.insertBefore(box, tutor);
  diffLine(dlg, order.endDiffers, href);
}

/* SPLIT PR-A(2026-11-22,规格 docs/SPEC-PXR-EXTEND-SPLIT-r0.md SP0):报价器四条流程收成流程件 —— 壳只读下面这些键,不再按目标种类分岔。
   闭集(kinds)、精确价闸(needsExact)、要补哪几项(fillAsk)与补项齐、能否确认的总闸都在壳里判;
   补项件 fillPart 只画输入、读值、校验单格;Add support 件 addsupPart 只管它那一发报价、结束日框与回包判读。两件只经参数 c 碰壳。 */
const FLOW_STU = Object.freeze({ kinds: FILL_KINDS, needsExact: false, grayFirst: true, contacts: true, start: true, notes: true, group: false, addsup: false });
const FLOW_GN = Object.freeze({ kinds: FILL_KINDS_GN, needsExact: true, grayFirst: true, contacts: true, start: false, notes: true, group: true, addsup: false });
const FLOW_ORDER = Object.freeze({ kinds: FILL_KINDS, needsExact: false, grayFirst: false, contacts: false, start: false, notes: true, group: false, addsup: false });
const FLOW_ADDSUP = Object.freeze({ kinds: FILL_KINDS, needsExact: true, grayFirst: false, contacts: false, start: false, notes: false, group: false, addsup: true });
const FLOW_PLAIN = Object.freeze({ kinds: FILL_KINDS, needsExact: false, grayFirst: false, contacts: false, start: false, notes: true, group: false, addsup: false });   // 今天「哪种都不是」那一支,逐字保留
const flowOf = (t) => (!isObj(t) ? FLOW_PLAIN : t.kind === 'student' ? FLOW_STU : t.kind === 'groupNow' ? FLOW_GN : t.kind === 'order' ? FLOW_ORDER : t.kind === 'addSupport' ? FLOW_ADDSUP : FLOW_PLAIN);

/* 2026-11-22 SPLIT PR-B(编排者 NO.8238 19:4x 裁甲):PR-A 那只 fillPart(c) 一分为二 —— 补项输入与人数句进补项件(fillPartOf);派生只读框、加购、
   联系人四格留壳(本函数),每次合形回包都画、不等补项件,件取不到只丢补项输入。c = { dlg, flow, gate(), resend() };draw(q, ask, F, onFill),F 没到 ⇒ null。
   contactsMissing() / quoteExtra() / submitExtra() 同 PR-A。 */
function esiShell(c) {
  let addonOff = null, fin = null, pwT = null;   // pwT:2026-12-04 EXT-PW 只读课表的确认框(没出 ⇒ null)
  const addonSel = new Set();
  const contactsMissing = () => (fin ? CONTACT_FIELDS.filter((k) => { const v = fin[k].value.trim(), ok = (k) => /Email$/.test(k) ? FIN_EMAIL_RE.test(v) : true; return !(v.length <= 200 && (v ? ok(k) : !CONTACT_REQUIRED.includes(k))); }) : []);   // 必填照报名链三道门(财务两格 + itEmail),itName 选填
  return {
    draw: (q, ask, F, onFill, pw) => {
      derivedBox(c.dlg, derivedOf(q), ask, weeklyMinutesOf(q)); pwT = pwBox(c.dlg, pw, c.href, () => c.gate());
      if (F) F.draw(q, ask, onFill); else esiDrop(c.dlg, 'pxr-grp'), esiDrop(c.dlg, 'pxr-fill');
      addonOff = addonsOf(q); if (!addonOff) addonSel.clear();
      else for (const id of [...addonSel]) if (!addonOff.some((r) => r.addonId === id)) addonSel.delete(id);
      addonBox(c.dlg, addonOff, addonSel, () => c.resend(), c.gbp !== false && !(isObj(q) && isObj(q.credit)));   // 2026-12-26 US-ADDON-PRICE(US-CREDIT-DASHBOARD UC3):宿主说不是英镑面(美国 / 判不出)、或回包带 credit 面 ⇒ 不出英镑单价;宿主没给这一位(旧包)⇒ 照旧出
      fin = finBox(c.dlg, c.flow.contacts && isObj(q), financePrefillOf(q)); if (fin) for (const k of CONTACT_FIELDS) fin[k].oninput = () => c.gate();
      esiTidy(c.dlg);
    },
    contactsMissing, contactLab: (k) => (/Email$/.test(k) && fin && fin[k].value.trim() ? fill(WHY.mail, CONTACT_LABEL[k]) : CONTACT_LABEL[k]),   // EXT-WHY-BLOCKED:填了但格式不对 ⇒ 带 (check the address)
    pwOpen: () => !!pwT && !pwT.checked, wait: (on) => { const b = c.dlg && c.dlg.querySelector('.pxr-pw[data-pw="wait"]'); if (on) pwT = pwBox(c.dlg, 'wait'); else if (b) b.remove(), esiTidy(c.dlg); },   // EXT-PW-WAIT:开窗出等待块;回包判出(含被拒 / 失败)即撤
    quoteExtra: () => (addonOff ? { addonIds: Array.from(addonSel) } : {}),
    submitExtra: () => Object.assign({}, addonOff ? { addonIds: [...addonSel] } : {}, fin ? Object.fromEntries(CONTACT_FIELDS.map((k) => [k, fin[k].value.trim()])) : {}),
  };
}

/* 2026-11-22 SPLIT PR-B(规格 SP1–SP4):两件的文件名、接口名与本页取件记账。件与壳同目录,宿主按壳地址换末段取(Velo 轨按末段查内联表)。
   parts:文件名 ⇒ 那一发的 Promise,本页一份 —— 失败的那一发留着,本页之后再开任何弹窗都直接走失败出口,刷新页面才再取(SP3,不另写重取)。
   PART_DEPS:两件用到的壳内工具与常量,经 fillPartOf / addsupPartOf 注入(件不 import 壳:Velo 内联轨解析不到相对地址)。 */
const FILL_FILE = 'pr-provision-extend-fill.v1.js', ADDSUP_FILE = 'pr-provision-extend-addsup.v1.js', FILL_API = ['fillPartOf'], ADDSUP_API = ['addsupPartOf'];
const parts = {};
const partOk = (m, api) => isObj(m) && api.every((k) => typeof m[k] === 'function');
const PART_DEPS = Object.freeze({ isObj, el, fill, COPY, isIsoDay, londonToday, esiPart, esiDrop, FILL_LABEL, DAYS, SCHED_MAX, ADDSUP_ALREADY, estimateFailed, note, ymd });


/* 2026-11-25 PXR-ENTER-NO-CLOSE(决策台急件 2026-11-25 09:3xZ,某校线上实例):弹窗外层是 <form method="dialog">,× / Cancel 没写 type
   ⇒ 默认是提交钮 ⇒ 在联系人等单行框按回车,浏览器经它隐式提交,对话框直接关、不发请求、无提示。
   学校页的续课弹窗用页面自己的标记与提交接线、只经 makeQuoter 用本件 ⇒ 防护挂在 makeQuoter 与 extWire 两个入口,每个对话框只装一次:
   value=cancel 的钮一律改 type=button、显式关窗;弹窗内单行输入框的回车一律不作提交。 */
function enterGuard(dlg) {
  if (!dlg || dlg._pxrEnterGuard || typeof dlg.querySelectorAll !== 'function') return;
  dlg._pxrEnterGuard = true;
  dlg.querySelectorAll('button[value="cancel"]').forEach((b) => { b.type = 'button'; b.addEventListener('click', () => dlg.close('cancel')); });
  dlg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') { e.preventDefault(); enterHint(dlg); } });
  dlg.addEventListener('close', () => { if (dlg._pxrHint) dlg._pxrHint.remove(); dlg._pxrHint = null; });
}
/* 2026-11-26 PXR-ENTER-HINT(编排者 18:5xZ 定范围与文案;决策台 NO.8406):上面拦了回车之后,按回车「什么都不发生」,学校以为卡住了。
   回车时在提交钮那一排上方出一句(role=status,读屏会念),不提交、不关窗、不移焦点。只在提交钮字面恰为 Request extension 时出:
   同一个弹窗在 Add support 模式下钮名不同,那里不动(范围只到续课)。
   节点回车时才插、关窗即删(不回车版面与今天逐字同);先插空节点、隔一拍再填字 ⇒ 读屏把它当「内容变了」念出来,再按一次回车也会再念。 */
function enterHint(dlg) {
  const go = dlg.querySelector('#extGo');
  if (!go || !go.parentNode || go.textContent.trim() !== 'Request extension') return;
  let h = dlg._pxrHint;
  if (!h || !h.isConnected) {
    h = dlg._pxrHint = el('span', 'pxr-enterhint');
    h.setAttribute('role', 'status');
    h.style.cssText = 'flex:1 1 100%;min-width:0;font-size:12.5px;color:var(--pr2-ink-700)';
    go.parentNode.insertBefore(h, go.parentNode.firstChild);
  }
  h.textContent = '';
  setTimeout(() => { if (dlg._pxrHint === h) h.textContent = COPY.enterHint; }, 60);
}
export function makeQuoter(opts) {
  const o = isObj(opts) ? opts : {};
  enterGuard(o.dlg);
  const flow = flowOf(o.target);
  const order = flow === FLOW_ORDER && isObj(o.order) ? o.order : null;
  /* 2026-12-09 CT-056 v0.1.57 3.2:pk = 组清单(宿主 pick === true 的订单型才有);okT = 最后一次成功报价(回包到了)所用的目标。
     G 成立时提交的目标必须逐字等于 okT,勾选一变就重报价、回包前提交钮灰;一个都没勾 ⇒ 不发报价、价行出 pickNone、钮灰。 */
  const pk = order && o.pick === true && isObj(o.target) ? pickOf(order, o.target.orderRequestId) : null;
  let okT = null;
  const tgt = () => (pk ? pk.target() : o.target), pkBad = () => !!pk && (!pk.sel.size || !(okT && JSON.stringify(okT) === JSON.stringify(tgt())));   // 2026-12-10 gate r3(pages#2814):G 成不成立都要有一次成功报价、且其目标与当下勾选逐字相同(首发挂住 / 被拒 ⇒ 没有 okT ⇒ 灰)
  if (o.dlg) o.dlg.querySelectorAll('.pxr-og').forEach((n) => n.remove());
  if (o.dlg && flow.notes) dlgNotes(o.dlg, order, o.enrolHref, pk, () => (pk.sel.size ? (last ? send(last.preset, last.newEndDate) : gate()) : pickNone())), ogBox(o.dlg, otherGroupsOf(o.others, o.target, o.order), isObj(o.target) ? o.target.kind : '');
  let why = '', heldWhy = '', sending = false, quoteCode = '';   // EXT-WHY-BLOCKED:本发的拒因 / 组已续那一句 / 提交在途 / 最近一次报价的拒码(只给关窗上报,不参与出句)
  let brBad = false, weekBad = false;   // 本发回包带了假期段却画不出 / 课表坏(只读课表或组的课表不合形):都排在拒因之前,每发开头清掉,上一发的坏不许顶替这一发的拒因(pw 留着上一发的,只供提交闸)。订单型在读日历之前就拒的回包本来不带 calendar ⇒ 不算画不出,照拒因说
  let held = false;   // ADDSUP-EVO-C EC6:ORDER_UNCONFIRMED 后锁窗;GROUPNOW-C GN7:组已续 ⇒ 专句、不可确认、不再发(两单共用这一个)
  const academy = o.productId === 'academy';
  const unchecked = new Set();
  let gen = 0, offeredIds = null, last = null, brOk = true, priced = null, tick = null, chased = false, lfh = [], wait = false, seen = false;   // PXR-TC-ROUTE:wait = 有一发报价在途;seen = 报价链到过终态(回过包且不再自动补发;对齐补发 auto 置回 false、INVALID_BREAKS 兼容补发不置),2026-12-09 gate r1 / r2 用
  /* CT-056 v0.1.51 第二节(2026-12-07,续期弹窗两发并一发 S2):非 academy、学校本窗没取消过任何一段(cut 假)、没退回过(old 假)⇒ 报价不带 breaks 键,
     后端按窗口全勾,回包 breaksApplied 与屏上勾选按集合比,相同不补发。不带键被拒 INVALID_BREAKS ⇒ 本窗退回今天的两发路(old),弹窗记 data-degraded。 */
  let cut = false, old = false; if (o.dlg) o.dlg.removeAttribute('data-degraded');
  let noEnd = false;   // 2026-11-23 #2182 r1 nit④(编排者 12:50Z 裁 A):自选日被 badEnd 判掉、还没选出合法日期 ⇒ 这一选项没有价,钮灰;send 收到合法选项时清
  /* 2026-11-22 SPLIT PR-B(规格 SP1–SP3):补项件 F / Add support 件 A 用到才取。取件函数由宿主注入(包宿主自己的 importWithRetry);没传 / 不是函数 ⇒ 当取不到,壳自己不 import。
     partSt:'wait' 在途 / 'fail' 取不到、导出不合形或没传取件函数 / 'late' 过期才到(说真原因,有价就说重开窗)/ null;非 null ⇒ 确认钮不可点、通用句,弹窗 data-pxr-part 记同值(壳内常量,不含个人信息)。
     关窗重开 = 换了一只报价器 ⇒ 旧报价器的件晚到不再碰弹窗(live)。 */
  const loadPart = typeof o.loadPart === 'function' ? o.loadPart : null;
  const getPart = (n) => (loadPart ? parts[n] ?? (parts[n] = Promise.resolve().then(() => loadPart(n))) : Promise.reject(new Error('NO_LOADER')));
  const partOf = (n, api, key) => getPart(n).then((m) => (partOk(m, api) ? m[key](PART_DEPS) : null), () => null).then((mk) => (typeof mk === 'function' ? mk : null));   // 取不到 / 导出不合形 ⇒ null;只兜取件那一发的拒(导出判形由 partOk 一处管)
  const me = {}, live = () => !o.dlg || o.dlg._pxrQ === me;
  let partSt = null, F = null, A = null;
  const seal = () => { if (me.shut) me.shut(); };   // 窗已关而还没记 ⇒ 先记下关窗那一刻的样子,再往下改状态(没关 / 记过了 ⇒ 什么也不做)
  const partMark = (v) => { seal(); partSt = v; if (o.dlg) { if (v) o.dlg.setAttribute('data-pxr-part', v); else o.dlg.removeAttribute('data-pxr-part'); } };
  /* 关窗留痕按「这一次真打开」归属(me.at = 弹窗真打开的那一刻,由 openWhenSettled 写):窗开着换报价器 ⇒ 还是同一次开窗,时刻与「提交过没有」(me.sent)都接过来;
     窗已关而它的 close 事件还没送到 ⇒ 前一只在这里先记,晚到的那个事件轮不到新的一只。 */
  const prev = o.dlg && o.dlg._pxrQ; if (o.dlg && o.dlg.open) me.at = (prev && prev.at) || Date.now(), me.sent = !!(prev && prev.sent); else if (prev && prev.shut) prev.shut();
  if (o.dlg) o.dlg._pxrQ = me; partMark(null);
  /* GROUPNOW-C(CT-056 v0.1.28;pages docs/SPEC-SCH-GROUPNOW-EXTEND-CE-r0.md GN3–GN7):按组续课现算。补项与联系人四格照学生型;
     不收顶层 startDate(起算日只走补项);group 合形才出价;已续 ⇒ held(专句、不可确认、不再发);没有合形精确价恒不可确认。 */
  let grp;
  let start = null, startOn = false;   // 起算日:start = 带进报价的值(一旦有框就一直带);startOn = 此刻框在 ⇒ 提交才带
  const lfhSel = new Map();   // ref ⇒ 所选值;跨重报价保留,只留仍在新清单里的 ref
  const lfhOpen = () => !!priced && lfh.some((r) => !lfhSel.has(r.ref));
  let route = [];
  const routeSel = new Map(), routeOpen = () => !!priced && route.some((r) => !routeSel.has(r.ref));   // CT-056 v0.1.68:同 lfhSel,跨重报价只留仍在新清单里的 ref
  const ready = (b) => { if (typeof o.onReady === 'function') o.onReady(b); }; if (flow.grayFirst) ready(false);   // PXR-STU-GO-GRAY(编排者 2026-11-19 NO.8060):学生型首发报价回包前提交钮灰;两页宿主都在造报价器前把钮置可点,所以灰在这里下。回包到了(成功或被拒)都经 terms() 末尾的 gate() 重算
  /* ESI-CE(CT-056 v0.1.24 / v0.1.24.1):fillAsk = 回包要补的项(补齐出价后仍留着,之后每发都带 fill);fillOk = 本地校验合格的项;
     addonOff = 合形加购行(null ⇒ 勾选组不出、入参不带 addonIds);fin = 联系人四格(null ⇒ 不渲染、不带四键)。
     2026-11-22 PR-A(拆分规格 SPEC-PXR-EXTEND-SPLIT-r0):addonOff / fin 两项随补项件搬进 fillPart(c);要补哪几项仍由壳按闭集判(esi),画、读、校验单格归补项件。
     2026-11-22 PR-B(编排者 NO.8238 裁甲):addonOff / fin 回到壳里的 esiShell(c)(P),补项件 F 只剩补项输入与人数句;F 没到时 fillValues 回 {}、fillOk 为空。 */
  let fillAsk = [], subOpts = [], sentFill = '', fillOk = new Set();
  const P = esiShell({ dlg: o.dlg, flow, href: o.enrolHref, gbp: o.gbp, gate: () => gate(), resend: () => send(last.preset, last.newEndDate) }); let pw = null;   // pw:2026-12-04 EXT-PW 本发回包的课表态(pwStateOf);'bad' ⇒ 不出价、不可确认
  const fillOpen = () => fillAsk.some((k) => !fillOk.has(k));
  const fillValues = () => (F ? F.values(fillAsk) : {}), fillLab = (k) => (F && F.label ? F.label(k) : FILL_LABEL[k]);   // fillLab:美国学校的年级格叫 Grade(US-GRADE-ENTRY);补项件是缓存里的旧版 ⇒ 照旧名
  const fillCheck = () => { fillOk = F ? F.check(fillAsk) : new Set(); };
  const onFill = (commit) => {
    seal(); fillCheck();
    if (commit && !fillOpen() && last && JSON.stringify(fillValues()) !== sentFill) return send(last.preset, last.newEndDate);
    return gate();
  };
  /* 2026-12-09 EXT-GO-REACT(决策台 NO.9000 生产缺陷:组续课弹窗点 Request extension 无反应):钮灰时缺项句一定有字,判据与 ready 同一个 ok。
     原来四类(补项与联系人、课表确认、LfH、条款)句子逐字照旧;补上原来钮灰而句子为空的四类:自选日无效 ⇒ endWhy;报价在途 / 补项件在取 ⇒ waitWhy;
     没有精确价、假期段画不出、补项件取不到、课表坏 ⇒ noPriceWhy。held(组已续 / 订单未确认)有专句,这里不另写。 */
  const endWhy = () => { const c = cust(), m = c && /^\d{4}-\d{2}-\d{2}$/.test(c.min) ? new Date(c.min + 'T00:00:00Z') : null; if (m) m.setUTCDate(m.getUTCDate() - 1); return m ? fill(COPY.endWhy, ymd(m.toISOString().slice(0, 10)), '<d>') : COPY.pickEnd; };
  const blockWhy = () => (flow.addsup ? COPY.noPriceWhy : partSt === 'fail' || (partSt === 'late' && priced) ? WHY.part : pk && !pk.sel.size ? COPY.pickNone : brBad ? WHY.later : weekBad ? WHY.manual : why === 'EXT_FILL_NEEDED' && fillAsk.length ? fill(WHY.refill, fillAsk.map(fillLab).join(', ')) : WHY_OF.get(why) || WHY.later);
  /* 没价时价行两种写法只看钮:能点(转人工)⇒ 原句;灰 ⇒ 不说「会来确认」(这一单发不出去)。 */
  /* 组已续有两种来法:正常回包锁窗(heldWhy),那一句盖过一切;整发被拒不锁窗、还能补能改 ⇒ 照规格第四节的次序排队(缺项 ⇒ 补填件取不到 ⇒ 查拒因表得这一句)。 */
  const already = () => !!flow.group && why === ALREADY_CODE;
  const priceRow = (ok) => { const e = !flow.addsup && o.dlg ? o.dlg.querySelector('.pr2-estimate') : null; if (e && [EXACT_UNAVAILABLE, WHY.noPrice].includes(e.textContent)) e.textContent = ok ? EXACT_UNAVAILABLE : WHY.noPrice; };
  const noted = (r) => (gate(), r);   // 价行写在 gate 之后的几处:再判一次,让价行跟上钮
  const gate = (mute) => {   // mute === true:只换钮旁那句、按灰着说,不碰钮与价行(勾选框的 onchange 会把事件传进来 ⇒ 只认严格 true)
    const fm = P.contactsMissing(), ask = lfhOpen() || routeOpen(), need = !!priced && !(tick && tick.checked), open = fillOpen() || fm.length > 0, pwq = P.pwOpen();
    const miss = (partSt ? [] : fillAsk.filter((k) => !fillOk.has(k)).map(fillLab)).concat(fm.map(P.contactLab)).join(', ');   // gate r4:补项件在取 / 取不到 ⇒ 补项输入没画,不点名补项(状态句由下面 waitWhy / noPriceWhy 说)
    const exactGate = flow.needsExact ? !!priced : true;   // 2026-11-22 PR-A:精确价闸由 ready 行的两项拆成具名量(取流程件 needsExact),原注见下一行
    const ok = !partSt && !held && brOk && !need && !ask && !open && exactGate && !(!priced && fillAsk.length > 0) && !(wait && priced) && !(wait && flow.grayFirst && !seen) && !noEnd && !pwq && pw !== 'bad' && !pkBad();   // 2026-12-09 gate r1(pages#2809):学生型 / 组型一次包都没回过、首发在途 ⇒ 灰(原来只靠 grayFirst 那一下撑着,need() 点击重算会放开);回过包后无精确价的重报价在途照旧可点(Q3 人工路,PXR-TCR-NOPRICE-INFLIGHT-OPEN);补项清单在而还没出价(补项未齐,或补齐后那一发被拒 / 失败)⇒ 提交钮灰;EXT-PW-CONFIRM:确认并进这一道门;addSupport / groupNow:没出精确价就不可确认;PXR-TC-ROUTE:屏上是精确价、新一发在途 ⇒ 灰,回包前不许拿旧价提交
    whyLine(o.dlg, sending ? WHY.sending : held || heldWhy ? heldWhy : ok && mute !== true ? (OVERLAP_WHEN_OPEN && why === OVERLAP ? WHY.overlap : '') : miss ? fill(COPY.fillWhy, miss) : pwq ? COPY.pwWhy : ask ? (lfhOpen() ? COPY.lfhRequired : ROUTE_ASK.why) : need ? COPY.tcWhy : noEnd ? endWhy() : wait || partSt === 'wait' ? COPY.waitWhy : blockWhy());
    if (mute !== true) priceRow(ok), ready(ok);
  };
  /* EXT-GO-REACT:宿主在钮灰(aria-disabled)或自己的两格(描述、自选日)空着时点了提交 ⇒ need({ desc?, end? }) —— 两格传节点表示「空着」。
     缺项按屏上先后列进缺项句(总述 goWhy,红字加粗,role=alert);第一处缺项描红框、滚到视野中间、聚焦;没有可列的项 ⇒ 出 gate 的状态句。有话可说 ⇒ true。 */
  const need = (x) => {
    const e = isObj(x) ? x : {}, d = o.dlg, list = [], add = (label, node, g = 'grpCourse') => node && node.isConnected && list.push({ label, g, node });   // gate r4:只列屏上真有控件的缺项(补项件挂住 / 取不到时补项输入没画,不许要人填不存在的格、也不盖状态句)
    if (!d) return false;
    if (!heldWhy) {   // 组已续且锁了窗 ⇒ 不列缺项,点了还是那一句
    if (e.desc) add(COPY.missDesc, e.desc);
    if (e.end || noEnd) add(COPY.missEnd, e.end || cust());
    for (const k of fillAsk) if (!fillOk.has(k)) add(fillLab(k), d.querySelector(`[data-fill="${k}"]`));
    const fm = P.contactsMissing();
    for (const k of fm) add(P.contactLab(k), d.querySelector(`[data-fin="${k}"]`), 'grpWho');
    if (P.pwOpen()) add(COPY.pwOk, d.querySelector('[data-pw-ok]'));
    if (lfhOpen()) add(COPY.missLfh, [...d.querySelectorAll('.pxr-lfh .pxr-lfhrow')].find((r) => !r.querySelector('input:checked')), 'grpWhere');
    if (routeOpen()) add(COPY.missRoute, [...d.querySelectorAll('.pxr-routerow')].find((r) => !r.querySelector('input:checked')), 'grpWhere');
    if (priced && !(tick && tick.checked)) add(COPY.missTc, tick, 'grpWhere');
    }
    if (already() && list.length === 1 && e.desc) list.length = 0;   // 整发被拒的组已续、只差描述 ⇒ 不催学校写描述,还是那一句
    list.sort((a, b) => (!a.node ? 1 : !b.node ? -1 : a.node.compareDocumentPosition(b.node) & 4 ? -1 : 1));   // 4 = b 在 a 之后
    gate();
    const w0 = d.querySelector('.pxr-why'), text = list.length ? fill(COPY.goWhy, list.map((r) => r.label).join(', ')) : (w0 ? w0.textContent : '');
    if (!text) return false;
    whyLine(d, text);
    const w = d.querySelector('.pxr-why');
    if (w) w.classList.add('pxr-why-on'), w.setAttribute('role', 'alert');
    if (w && list.length > 1) {   // 视觉分区:总述一行 + 每组一行(组名加粗,组内按屏上先后);组的先后取组内第一项在屏上的先后
      w.textContent = '';
      w.appendChild(el('span', 'pxr-whyh', COPY.goHead));
      for (const g of [...new Set(list.map((r) => r.g))]) { const row = el('span', 'pxr-whyg'); row.setAttribute('data-grp', g); row.append(el('b', null, COPY[g] + ': '), list.filter((r) => r.g === g).map((r) => r.label).join(', ')); w.appendChild(row); }
    }
    d.querySelectorAll('[data-pxr-miss]').forEach((n) => n.removeAttribute('data-pxr-miss'));
    const first = list.length ? list[0].node : null, f = first && (first.matches('input, textarea, select') ? first : first.querySelector('input, textarea, select'));
    if (first) first.setAttribute('data-pxr-miss', ''), first.scrollIntoView({ block: 'center' }), f && f.focus({ preventScroll: true }); else if (w) w.scrollIntoView({ block: 'nearest' });
    if (!d._pxrMissOff) { d._pxrMissOff = true; for (const t of ['input', 'change']) d.addEventListener(t, (ev) => { const m = ev.target && ev.target.closest ? ev.target.closest('[data-pxr-miss]') : null; if (m) m.removeAttribute('data-pxr-miss'); }); }
    return true;
  };
  /* 回包到了(q 不为 null)才重画这四块;被拒 / 请求失败(q 为 null)⇒ 已填的补项、勾选与两格都留着。 */
  let face = null;   // 最近一次成功报价回包(facts 用)
  const esi = (q) => {
    if (!isObj(q)) return; face = q;   // null(被拒 / 失败)与非对象回包一律不重画,已填的留着(#2137 r1 nit)
    const want = fillNeededOf(q);
    subOpts = subOptionsOf(q);
    const kinds = flow.kinds; pw = pwStateOf(q), weekBad = weekBad || pw === 'bad';
    const bad = pw === 'bad' || want === null || (Array.isArray(want) && (!want.every((k) => kinds.includes(k)) || (want.includes('subCategory') && !subOpts.length)));
    if (bad) fillAsk = [];
    else if (Array.isArray(want) && want.length) fillAsk = want.slice();
    P.draw(q, fillAsk, F, onFill, pw);
    fillCheck();
  };
  const terms = (q) => {
    if (q === null) P.wait(false); esi(q);
    priced = q === null ? null : pricedOf(o.dlg, q);
    lfh = priced ? (lfhListOf(q) || []) : [];   // 没有这个键(旧后端)⇒ 无清单;坏清单已在价行处降级,到不了这里
    if (priced) for (const ref of [...lfhSel.keys()]) if (!lfh.some((r) => r.ref === ref)) lfhSel.delete(ref);   // 只按新到的合形清单丢;中途被拒那一发不清已选
    tick = tcBox(o.dlg, priced);
    if (tick) tick.onchange = gate;
    lfhBox(o.dlg, lfh, lfhSel, (ref, v) => { lfhSel.set(ref, v); gate(); });
    route = priced ? (routeListOf(q, o.productId) || []) : [];   // 没有键(旧后端)⇒ 不出题;坏清单已在价行降级
    if (priced) for (const ref of [...routeSel.keys()]) if (!route.some((r) => r.ref === ref)) routeSel.delete(ref);
    routeBox(o.dlg, route, routeSel, (ref, v) => { routeSel.set(ref, v); gate(); });
    const min = priced && flow.start ? startOf(q) : undefined;   // 键在而坏已在价行降级,到不了这里
    if (min) start = isIsoDay(q.fromIso) ? q.fromIso : (start && start >= min ? start : min);   // v0.1.21.1 §三:回包与框不同 ⇒ 以回包为准
    startOn = !!min;
    startBox(o.dlg, min ? { min, value: start, gap: q.gap === true } : null, (v) => { start = v; send(last.preset, last.newEndDate); });
    if (last && last.preset === 'custom' && !endOk(last.newEndDate)) badEnd();   // 答卷第 13 条乙:框展开把下限抬过所选结束日 ⇒ 当场清空 + 提示
    gate();
  };
  const hold = (text) => { held = true, terms(null); return note(o.dlg, text); };
  /* 2026-12-09 TRUST-EXT-GO-REACT(决策台 NO.9012;2026-12-10 NO.9047 对齐后只剩这一个只读量):信托看板那一支比报价器多两条 ——
     报价在途一律置灰(订单型也是),组已锁时点钮出锁句。'held' 已锁 / 'wait' 报价或补项件在途 / '' 其余。不画、不改任何状态。 */
  const phase = () => (held ? 'held' : wait || partSt === 'wait' ? 'wait' : '');
  const show = (data) => {
    why = isObj(data) && data.exact === false && (data.exactRefuse !== OVERLAP || flow === FLOW_STU) ? data.exactRefuse : '';
    if (!F && wantsFill(data)) return fillLoad(data);   // SPLIT PR-B SP1:要补项(或 groupNow)而补项件还没到 ⇒ 先取件
    if (flow.group) {
      grp = groupOf(data), weekBad = isObj(data) && isObj(data.group) && !schedOk(data.group.schedule);
      if (isObj(data) && data.exact === false && data.exactRefuse === ALREADY_CODE) return (heldWhy = WHY.already), hold(GROUP_ALREADY);   // v0.1.29.2 第二节
      if (grp === null) { terms(null); return noted(note(o.dlg, EXACT_UNAVAILABLE)); }   // group 不合形 ⇒ 不出价(v0.1.28 第八节)
    }
    const r = pwStateOf(data) === 'bad' ? estimateFailed(o.dlg) : estimateLine(o.dlg, { ok: true, data }, flow.kinds, o.productId); terms(data); if (order && isObj(data) && typeof data.endDiffers === 'boolean') diffLine(o.dlg, data.endDiffers, o.enrolHref); return r; };
  if (o.dlg) o.dlg.classList.toggle('pxr-lay', o.dlg.hasAttribute('data-pxr-lay') && flow === FLOW_STU), o.dlg.querySelectorAll('.pxr-sum, .pxr-tags, .pr2-estimate, .pxr-breaks, .pxr-tcw, .pxr-why, .pxr-lfh, .pxr-route, .pxr-start, .pxr-asdates, .pxr-esi').forEach((n) => n.remove()), flow.start && o.productId === 'compass' && P.wait(true);   // EXT-PW-WAIT 只在 Compass 学生型(规格第一节)
  const say = (t) => { if (o.noteEl) o.noteEl.textContent = t; };
  /* 答卷第 13 条乙(MJ 2026-11-16「同意」):自选结束日空 / 不合形 / 早于日期框此刻的下限 ⇒ 不发这一发报价,清空框,出既有那句 pickEnd。 */
  const cust = () => (o.dlg ? o.dlg.querySelector('#extCustomDate') : null);
  const endOk = (d) => isIsoDay(d) && !(cust() && cust().min && d < cust().min);
  /* 2026-11-23 #2182 r1 nit④(编排者 12:50Z 裁 A):作废在途回包时一并清 wait 与 priced、撤价行与条款框,钮灰的理由从「在途」换成「这一选项还没价」(noEnd)——
     只清 wait 会让 gate 的 !(wait && priced) 失效、钮顶着旧价放亮。不调 terms(null):terms 末尾见自选日无效会回调 badEnd,会绕圈。 */
  const pickNone = () => { ++gen; wait = false, priced = null, (tick = tcBox(o.dlg, null)), sumEnd(o.dlg, null); note(o.dlg, COPY.pickNone); gate(); };   // v0.1.57 3.2:零勾,作废在途回包(同 badEnd 的清法)
  const badEnd = () => { ++gen; wait = false, priced = null, (tick = tcBox(o.dlg, null)), note(o.dlg, ''), sumEnd(o.dlg, null); noEnd = true; if (cust() && cust().getRootNode().activeElement !== cust()) cust().value = '';   /* EXT-GO-REACT:框有焦点(学校正在手输)不清,否则年份第一位(0002-…)就把整格吃掉 */ last = { preset: 'custom', newEndDate: '' }; say(COPY.pickEnd); gate(); };
  /* SPLIT PR-B SP1 / SP3:在途 / 取不到 ⇒ 派生、加购、联系人照画(esi),补项输入不画、不出价、不可确认;件到了按当下回包重走 show。 */
  const wantsFill = (q) => flow.group ? true : isObj(q) && Array.isArray(q.fillNeeded) && q.fillNeeded.length > 0;
  const partHold = (v, data) => { partMark(v); esi(data); terms(null); sumEnd(o.dlg, null); return noted(note(o.dlg, v === 'fail' ? EXACT_UNAVAILABLE : '')); };   // 在途只清价行(还没判出取不到,不说「价格不可用」);失败才写通用句
  const fillLoad = (data) => {
    const my = gen;
    partHold('wait', data);
    return partOf(FILL_FILE, FILL_API, 'fillPartOf').then((mk) => {
      if (my !== gen || !live()) {   // 2026-12-30 EXT-WHY-BLOCKED:取件途中又重报价而那一发整发被拒 ⇒ 没人再来收这次取件;只撤「请稍等」换成真原因,不重画、不出价。标 'late' 不清成 null:过期的件不改能不能提交(清掉就把坏清单、有价的那几种放开了),钮照旧灰
        if (live() && partSt === 'wait') partMark(mk ? 'late' : 'fail'), gate();
        return;
      }
      if (!mk) return partHold('fail', data);
      F = mk({ dlg: o.dlg, flow, ask: () => fillAsk, grp: () => grp, subOpts: () => subOpts });
      return partMark(null), show(data);
    });
  };
  /* SPLIT PR-B SP2:先取 Add support 件,取到且导出合形才发 getAddSupportQuote;在途 / 取不到 ⇒ 不发、通用句、不可确认。 */
  function addsupLoad() {
    const my = ++gen;
    partHold('wait');
    return partOf(ADDSUP_FILE, ADDSUP_API, 'addsupPartOf').then((mk) => {
      if (my !== gen || !live()) return;
      if (!mk) return partHold('fail');
      A = mk({ o, dlg: o.dlg, held: () => held, bump: () => ++gen, cur: (my) => my === gen && live(), drop: () => { ++gen; }, unprice: () => { priced = null; }, ready, gate: () => gate(), terms: (q) => terms(q), show: (d) => show(d), say });
      return partMark(null), A.send();
    });
  }

  function send(preset, newEndDate, auto) {
    seal();
    if (flow.addsup) return A ? A.send() : addsupLoad();   // SPLIT PR-B SP2
    if (held) return Promise.resolve(gate());   // 已续:不再发(GN7)
    if (preset === 'custom' && !endOk(newEndDate)) return Promise.resolve(badEnd());
    if (pk && !pk.sel.size) { last = { preset, newEndDate }; return Promise.resolve(pickNone()); }
    noEnd = false;   // 2026-11-23 nit④:选项合法 ⇒ 撤掉「这一选项还没价」那道灰
    if (F && fillAsk.length && fillOpen()) { last = { preset, newEndDate }; sumEnd(o.dlg, null); return Promise.resolve(gate()); }   // 补项没齐 ⇒ 不发,等补齐;2026-11-24 E-PXR-1:件没到(F 空)不在这里挡 —— 补项输入画不出、永远齐不了;照发不带 fill,回包经 show 重走取件
    const my = ++gen; why = quoteCode = '', brBad = weekBad = false;
    if (!auto) chased = false; else seen = false; wait = true, sumEnd(o.dlg, null); if (priced || flow.grayFirst) gate(); else if (pk || auto || o.dlg.querySelector('.pxr-why')) gate(true); if (pk) ready(false);   // 2026-12-31 gate r2(pages#3199):订单型没价时重报价,在途不重判钮(与改前同),但灰着的钮旁不许还挂着上一发的原因 ⇒ 只把字换成「请稍等」; 2026-12-10 跟主干 #2809(pages#2814 冲突解法):两单各留 —— gate r3(#2814)pick 流程每一发在途都灰(回包前没有与当下勾选相同的 okT);PXR-TC-ROUTE:屏上有精确价时,新一发在途先灰;2026-12-09 EXT-GO-REACT:经 gate 灰(同一个 ok),按钮旁同时出 waitWhy,不再只灰不说;gate r1:学生型 / 组型首发也经 gate,灰时句子有字
    last = { preset, newEndDate };
    const args = Object.assign({ extendTarget: tgt(), preset, newEndDate }, flow.start && start && !fillAsk.includes('startDate') ? { startDate: start } : {},
      fillAsk.length && F ? { fill: fillValues() } : {}, P.quoteExtra());
    sentFill = args.fill ? JSON.stringify(args.fill) : '';
    if (!academy && (cut || old || auto)) args.breaks = offeredIds ? offeredIds.filter((id) => !unchecked.has(id)) : [];
    const bare = !academy && !('breaks' in args);
    return Promise.resolve().then(() => o.call('getProvisionExtensionQuote', args)).then(
      (data) => { if (my === gen && live()) return seal(), (wait = false), (okT = args.extendTarget), (seen = true), (quoteCode = codeName(isObj(data) && data.exact === false ? data.exactRefuse : '')), took(data, bare ? undefined : args.breaks, bare); },   // PXR-OPEN-FINAL-LAYOUT:回 took 的链(补发对齐那一发 / 取件),开窗等它落定;live():关窗重开后旧报价器的迟到回包不画进新窗
      (e) => { if (my !== gen || !live()) return; seal(); wait = false; const c = e && typeof e.code === 'string' ? e.code : '';   // gate r3:失败支同一代次闸(迟到拒包不删新窗条款、不改新价行);Add support 件的 cur() 同闸
        if (bare && c === 'INVALID_BREAKS') { old = true; if (o.dlg) o.dlg.setAttribute('data-degraded', 'pxr:breaks-bare-refused'); return send(last.preset, last.newEndDate); }   // 只退这一次:其后带键,再被拒照今天
        seen = true; quoteCode = !isObj(e) ? 'other' : e.noReply === true ? 'TIMEOUT' : codeName('rawCode' in e ? e.rawCode : 'code' in e ? e.code : e); refused(c, e && typeof e.code !== 'string' && typeof e.message === 'string' ? e.message : c); });   // 信托的桥把码放在 e.message:只拿去选钮旁那一句,价行、退回重发、关窗照旧只认 e.code
      // 2026-12-09 gate r2:兼容补发那一支不算回过包(链还没到终态)
  }

  function took(data, sent, bare) {
    const cal = isObj(data) && isObj(data.calendar) ? data.calendar : null;
    const win = windowOf(data);
    const shown = cal && win ? breaksInWindow(cal.breaksOffered, win) : null;   // 窗口算不出 ⇒ 与 breaksOffered 非数组同路(D17)
    const drawn = breaksPanel(o.dlg, { productId: o.productId, offered: shown, unchecked,
      onChange: (ids) => { for (const id of offeredIds || []) { if (ids.includes(id)) unchecked.delete(id); else unchecked.add(id); } cut = cut || unchecked.size > 0; send(last.preset, last.newEndDate); } });
    brOk = drawn, brBad = !drawn && isObj(data) && Object.prototype.hasOwnProperty.call(data, 'calendar'), ready(drawn && !priced);
    if (!drawn) return show(data);
    offeredIds = shown.map((b) => b.id);
    if (!academy) {
      const want = offeredIds.filter((id) => !unchecked.has(id));
      const got = bare ? cal.breaksApplied : sent;   // v0.1.51 第二节第 3 条:不带键那一发拿 breaksApplied 比;不是数组 ⇒ 不同
      const gs = Array.isArray(got) ? new Set(got) : null, ws = new Set(want);   // 2026-12-07 #2777 r1:按集合比(重复成员 ['A','A'] 与 ['A'] 相同),不按长度
      const same = !!gs && gs.size === ws.size && want.every((id) => gs.has(id));
      if (!same && !chased) { chased = true; ready(false); return send(last.preset, last.newEndDate, true); }   // 首发探区间 / 换了窗口:金额以对齐那一发为准
      if (!same) { brOk = false; terms(null); return noted(estimateFailed(o.dlg)); }
    }
    say('');
    return show(data);
  }

  function refused(code, cause) {
    brOk = true, (why = cause === OVERLAP ? '' : cause), terms(null);
    if (!REFUSED.has(code)) return noted(estimateFailed(o.dlg));
    if (code === 'INVALID_END_DATE') say(COPY.badDate);
    else if (code === 'END_DATE_UNKNOWN') { say(COPY.dateUnknown); for (const b of o.weekPresets || []) b.disabled = true; }
    else if (code === 'INVALID_BREAKS') say(COPY.badBreaks);
    if ((code === 'NOT_OWNER' || code === 'PROVISION_NOT_FOUND') && typeof o.onRefuse === 'function') o.onRefuse(code, code === 'PROVISION_NOT_FOUND' ? WHY_OF.get(code) : '');   // EWB-GONE(NO.10323 勘误 e7):找不到这张单再试也没用 ⇒ 句子由本件给,宿主照出
    if (code === 'PROVISION_NOT_FOUND' && o.dlg) { o.dlg._pxrNoOpen = true; if (o.dlg.open) o.dlg.close(); }   // 还没开窗 ⇒ 落定后也不开
    return noted(estimateLine(o.dlg, { ok: false, code }));
  }

  /* EXT-WHY-BLOCKED 开关乙(契约 CT-056 v0.1.74 第一至三节;规格勘误 e4):没提交就关 ⇒ 恰调一次 onClosed,键恰为契约那几个。
     missing 只装契约第二节的项目名,不装填写的内容、名字与班号学生号;描述、自选日空着这两项归宿主补。
     取样在关窗那一刻(2026-12-31 gate r1,pages#3205):open 属性一撤就记,不等排队的 close 事件;会改状态的各入口(发价、回包、取件、补项)动手前先 seal()。回调当场调,宿主读到的还是旧窗的字段。
     回调抛错只吞掉,不挡关窗。回调名与旧件的 onUnsent 不同:新页面配到缓存里的旧件 ⇒ 不调,不会发出旧形状。 */
  if (CLOSE_LOG && o.dlg && !flow.addsup && typeof o.onClosed === 'function' && isObj(o.target) && ['student', 'groupNow', 'order'].includes(o.target.kind)) {
    let done = false; const noPick = () => !!pk && !pk.sel.size;
    /* 报价回来了、没有拒码、页面认不出来。假期段画不出时价可能还在屏上(钮照样灰)⇒ 有价没价都算;其余几种只在没价时算,还有补项没填、或填了没发出去 ⇒ 不算(那是缺项)。 */
    const unread = () => seen && !wait && (!partSt || partSt === 'late') && !quoteCode && !noEnd && !noPick()
      && (!brOk || (!priced && !(!partSt && fillAsk.length > 0 && (fillOpen() || JSON.stringify(fillValues()) !== sentFill))));
    me.shut = () => {
      if (done || !me.at || o.dlg.open) return;
      done = true; if (me.sent) return;
      const missing = [...(partSt ? [] : fillAsk.filter((k) => !fillOk.has(k))), ...P.contactsMissing(), ...[['endDate', noEnd], ['groups', noPick()], ['lessonTimes', P.pwOpen()], ['learningPlace', lfhOpen()], ['academyRoute', routeOpen()],
        ['terms', !!priced && !(tick && tick.checked)], ['priceWait', wait || partSt === 'wait'], ['formPart', partSt === 'fail' || (partSt === 'late' && !!priced)], ['quoteUnreadable', unread()]].filter((r) => r[1]).map((r) => r[0])];
      const x = Object.assign({ kind: o.target.kind, productId: LOG_PRODUCT.has(o.productId) ? o.productId : '', missing, refuse: quoteCode, priced: !!priced,
        openSeconds: Math.min(86400, Math.max(0, Math.round((Date.now() - me.at) / 1000))) }, o.target.kind === 'order' ? { orderRequestId: o.target.orderRequestId } : {});
      new Promise((r) => r(o.onClosed(x))).catch(() => {});   // 只是留痕:回调抛错或回一个拒绝的 Promise 都不影响学校
    };
    const onClose = () => { if (live()) me.shut(); if (done || !live()) o.dlg.removeEventListener('close', onClose), ob && ob.disconnect(); };
    const ob = typeof MutationObserver === 'function' ? new MutationObserver(onClose) : null;
    o.dlg.addEventListener('close', onClose), ob && ob.observe(o.dlg, { attributes: true, attributeFilter: ['open'] });
  }

  return {
    quote: (preset, newEndDate) => send(preset, newEndDate),
    breaks: () => (academy ? undefined : (offeredIds ? offeredIds.filter((id) => !unchecked.has(id)) : null)),
    args: (base) => {
      if (pk && isObj(base) && 'extendTarget' in base) base = Object.assign({}, base, { extendTarget: pk.g && okT ? okT : tgt() });   // v0.1.57 3.2:提交目标 = 最后一次成功报价那一发(gate 已保证与当下勾选相同)
      const more = Object.assign({}, fillAsk.length > 0 ? { fill: fillValues() } : {}, P.submitExtra());
      return priced && tick && tick.checked && !lfhOpen() && !routeOpen() && !fillOpen() && !P.contactsMissing().length
        ? Object.assign({}, base, priced.keys, A ? A.submitExtra() : {}, lfh.length ? { learningFromHome: Object.fromEntries(lfh.map((r) => [r.ref, lfhSel.get(r.ref)])) } : {}, route.length ? { learningRoute: Object.fromEntries(route.map((r) => [r.ref, routeSel.get(r.ref)])) } : {}, startOn ? { startDate: start } : {}, more)
        : Object.assign({}, base, more);
    },
    placed: placedText, regate: () => { sending = false; gate(); }, judge: () => gate(), sending: () => { sending = me.sent = true; gate(); }, need, already: () => { heldWhy = WHY.already; gate(); },   // regate 只在提交有了结果时叫(撤「正在提交」那一句);只想重判一次用 judge。already:宿主提交被拒「组已续」并锁钮时出那一句(不改报价与锁法);PXR-TC-ROUTE:宿主提交回包后(失败留窗)按当前报价重算提交钮
    refused: refusedText,
    hold: () => { held = true; gate(); },   // EC6
    phase,   // TRUST-EXT-GO-REACT(NO.9012 / NO.9047):信托宿主读在途 / 已锁的只读出口
    facts: () => {   // COMPASS-SUBJECT-HOURS:这一单的科目数与每周小时(学校补填的优先,其余读报价回包;多科目时后端 derived.subject 是 null ⇒ 科目数 null,由宿主按名册补)
      const f = fillValues(), d = derivedOf(face) || {}, m = weeklyMinutesOf(face), has = (k) => fillAsk.includes(k);
      return { subjectCount: subjectCountOf(has('subject') ? f.subject : d.subject), hoursPerWeek: has('schedule') ? (Array.isArray(f.schedule) && f.schedule.length) || null : m !== null ? m / 60 : d.hoursPerWeek || null };
    },
  };
}

/* ── 延期弹窗(TRUST-OVERVIEW-PARITY §3.3;CT-056 v0.1.15)──────────────────────────────────────────
   mountExtendDialog(dlg, opts):开一次窗。dlg 里还没有表单(信托页壳只给空 <dialog>)⇒ 先画与学校页同一份表单(标记、预设、校验句逐字照学校页);
   监听只挂一次,每次开窗换掉 dlg._pxr(目标、预设、估价控制器)。价行 / 假期区 / 条款 / 三个提交键都走上面的 makeQuoter,本函数不另写一份。
   opts:{ target(extendTarget), item?(到期行:取 productId), ctx?(表头上下文句), call(method, args) ⇒ Promise<data>,
          submitOf(target, form) ⇒ [方法名, 载荷](form = preset / newEndDate / description / breaks? 再并上条款三键),
          submit?(方法名, 载荷, placed) ⇒ Promise<{ ok }>(宿主自带 toast 时给,成功由本件关窗;不给 ⇒ 本件直接 call,结果句写进弹窗),
          onRefuse?(code), onDone?(data),
          onRequestChange?({ studentName, subjectCount, hoursPerWeek })(2026-12-14:提交被 EXTEND_SUBJECT_HOURS_SHORT 拒 ⇒ 定稿句下出钮;点了本件先关结果框与续课窗再叫它;后两项判不出是 null;不给 ⇒ 只出句子) }。缺 call / submitOf ⇒ 不开窗、回 false。
   2026-11-22 SPLIT PR-B:opts.loadPart(文件名) ⇒ Promise<模块>,宿主注入的取件函数,原样交给 makeQuoter(补项件 / Add support 件用到才取)。 */
const EXT_FORM = '<form method="dialog" class="pr2-sheet"><div class="pr2-sheet-h"><div><h3>Request an extension</h3><div class="ctx" id="groupExtendCtx"></div></div>'
  + '<button type="button" value="cancel" class="x" aria-label="Close">×</button></div><div class="pr2-sheet-b">'
  + '<div class="pr2-field full"><label>Extend by</label><div class="pr2-seg" id="extPreset" role="group" aria-label="Extension length"><button type="button" data-preset="6w" aria-pressed="true">6 weeks</button><button type="button" data-preset="12w" aria-pressed="false">12 weeks</button><button type="button" data-preset="custom" aria-pressed="false">Custom</button></div></div>'
  + '<div class="pr2-field" id="extCustomWrap" hidden><label id="extDateLabel">New end date</label><input class="pr2-input" type="date" id="extCustomDate"></div>'
  + '<div class="pr2-field full"><label>Updated focus areas</label><textarea class="pr2-input area" id="extDesc" placeholder="Updated focus areas or learning objectives..."></textarea><span class="pr2-mono" id="extNote" style="font-size:11px;color:var(--pr2-amber);display:block;margin-top:5px"></span></div>'
  + '</div><div class="pr2-sheet-f"><button type="button" value="cancel" class="pr2-btn quiet">Cancel</button><button data-write type="button" class="pr2-btn primary" id="extGo">Request extension</button></div></form>';
const EXT_DONE = 'Extension requested', EXT_FAILED = 'We couldn’t send your request — please try again.';
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const extQuote = (dlg) => {
  const st = dlg._pxr, date = dlg.querySelector('#extCustomDate').value;
  return st && (st.preset !== 'custom' || date) ? st.q.quote(st.preset, st.preset === 'custom' ? date : null) : null;
};
/* 2026-12-09 TRUST-EXT-GO-REACT(决策台 NO.9012;规格 docs/specs/SPEC-TRUST-EXT-GO-REACT-CE-r0.md):信托看板续课弹窗(mountExtendDialog 非 Add support 那一支,弹窗挂 data-pxr-gr)的提交钮点了一定有反应。
   2026-12-10 NO.9047 对齐单:学校页 pages#2809 合入后,英文句与组名改用报价器的 COPY 键,缺项列表改用报价器的 need(),状态句(endWhy / waitWhy / noPriceWhy)由报价器 gate 写。
   信托这支只多两条:① 报价在途一律置灰(订单型也是;报价器只在屏上有价或学生型首发时置灰)⇒ 报价器判可确认而在途 ⇒ 本段补 waitWhy;
   ② 自选结束日:四位年且不早于下限才报价;年份还在敲(0 开头 —— 手输年份打到第一位时 Chrome 已给出 0002-…)⇒ 什么都不动;
   空、早于下限、或带着半截年离开框 ⇒ 照旧经报价器 badEnd 撤掉旧价与在途那一发、钮灰,但把学校敲的字放回框里(不吃字),缺日期只在按钮旁说一次(endWhy)。
   钮不用 disabled(浏览器对 disabled 的钮连点击事件都不发),改 aria-disabled:未就绪时点 ⇒ need() 列缺项;列不出 ⇒ 组已锁出锁句,其余出 goFail。 */
const goOn = (dlg) => dlg.hasAttribute('data-pxr-gr');
/* 自选结束日此刻能不能报价:'' 能(或不是自选);'empty' 空;'early' 半截年 / 早于下限 */
const goEnd = (dlg) => {
  const st = dlg._pxr, c = dlg.querySelector('#extCustomDate');
  if (!st || st.preset !== 'custom' || !c) return '';
  return !c.value ? 'empty' : !/^[1-9]\d{3}-/.test(c.value) || (c.min && c.value < c.min) ? 'early' : '';
};
const goEndWhy = (dlg) => {   // 「after <下限前一天>」:下限 = 明天(或起算日之后),判不出 ⇒ pickEnd
  const c = dlg.querySelector('#extCustomDate'), m = c && /^\d{4}-\d{2}-\d{2}$/.test(c.min) ? new Date(c.min + 'T00:00:00Z') : null;
  if (m) m.setUTCDate(m.getUTCDate() - 1);
  const d = m ? ymd(m.toISOString().slice(0, 10)) : '';
  return d ? fill(COPY.endWhy, d, '<d>') : COPY.pickEnd;
};
const goPhase = (dlg) => { const st = dlg._pxr; return st && st.q && typeof st.q.phase === 'function' ? st.q.phase() : ''; };
const goReady = (dlg) => !!dlg._pxrGoOk && !goEnd(dlg) && goPhase(dlg) !== 'wait';
/* 信托这支发报价后当场让报价器重判一次(gate r2,NO.9012):订单型首发与撤价后那一发在途时报价器的 send 不重判,屏上会留着上一句(如 endWhy)。 */
const goQuote = (dlg) => { const r = extQuote(dlg); if (goOn(dlg) && dlg._pxr && dlg._pxr.q) dlg._pxr.q.judge(); return r; };
/* 报价器每次重判(onReady)与宿主自己的自选日变动都走这里:b = 报价器判的能否确认;再叠信托那两条。
   b 为假时那句由报价器 gate 写好了;b 为真而信托这支还不行(自选日没敲完 / 报价在途)⇒ 本段补那一句;提交在途(busy)不补,留着「正在提交」。 */
function goPaint(dlg, b) {
  const go = dlg.querySelector('#extGo'), st = dlg._pxr;
  dlg._pxrGoOk = !!b;
  const ok = goReady(dlg);
  go.disabled = !!(st && st.busy), go.setAttribute('aria-disabled', String(!ok));
  if (b && !ok && !(st && st.busy)) whyLine(dlg, goEnd(dlg) ? goEndWhy(dlg) : COPY.waitWhy);
}
function goDate(dlg, typing) {
  const st = dlg._pxr, c = dlg.querySelector('#extCustomDate'), v = c.value;
  if (!st || !goEnd(dlg)) return void goQuote(dlg);
  if (typing && /^0/.test(v)) return void goPaint(dlg, dlg._pxrGoOk);   // 年份还在敲:不报价、不碰框(碰了会打断日期框的逐段输入)
  st.q.quote('custom', '');   // 报价器 badEnd:作废在途那一发、撤价行与条款框、noEnd 置灰
  if (c.value !== v) c.value = v;   // badEnd 清了框 ⇒ 放回学校敲的字
  const n = dlg.querySelector('#extNote'); if (n.textContent === COPY.pickEnd) n.textContent = '';   // badEnd 那句与按钮旁 endWhy 重复,只留按钮旁
}
function goMiss(dlg, descEmpty) {
  const st = dlg._pxr, est = dlg.querySelector('.pr2-estimate');
  if (st.q.need({ desc: descEmpty ? dlg.querySelector('#extDesc') : null, end: goEnd(dlg) ? dlg.querySelector('#extCustomDate') : null })) return;
  whyLine(dlg, (goPhase(dlg) === 'held' && est && est.textContent.trim()) || COPY.goFail);   // 列不出缺项而句子空着:组已锁 ⇒ 锁句;其余 ⇒ goFail
  const w = dlg.querySelector('.pxr-why');
  if (w) w.classList.add('pxr-why-on'), w.setAttribute('role', 'alert'), w.scrollIntoView({ block: 'nearest' });
}
function extWire(dlg) {
  if (dlg._pxrWired) return;
  dlg._pxrWired = true;
  const presets = dlg.querySelectorAll('#extPreset button');
  presets.forEach((b) => b.addEventListener('click', () => {
    if (!dlg._pxr) return;
    dlg._pxr.preset = b.getAttribute('data-preset');
    presets.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    dlg.querySelector('#extCustomWrap').hidden = dlg._pxr.preset !== 'custom';
    if (goOn(dlg)) return void goDate(dlg, false);   // TRUST-EXT-GO-REACT:选 Custom 而日期空 / 不合 ⇒ 撤上一档的价、钮灰、出 endWhy(原来沿用上一档的价、钮亮着);合法 ⇒ goQuote
    extQuote(dlg);
  }));
  dlg.querySelector('#extCustomDate').addEventListener('change', () => (goOn(dlg) ? goDate(dlg, true) : extQuote(dlg)));   // TRUST-EXT-GO-REACT:不吃字,见 goDate
  dlg.querySelector('#extCustomDate').addEventListener('blur', () => { if (goOn(dlg) && dlg._pxr && dlg._pxr.preset === 'custom' && /^0/.test(dlg.querySelector('#extCustomDate').value)) goDate(dlg, false); });   // 带着半截年离开框 ⇒ 撤旧价、钮灰,字留着
  dlg.querySelector('#extGo').addEventListener('click', () => extSubmit(dlg));
  enterGuard(dlg);
}
/* EXT-RESULT-BOX(决策台 NO.8204,MJ 2026-11-20;Q1–Q5 编排者 17:3x 裁全甲):续课提交回包后的结果 lightbox。
   ok ⇒ 标题 resultOk;否则 resultBad;正文 = 回码那一句(调用方给,不在这里另配码表);Close 关。root = 放对话框的影子根,复用同一个。 */
/* PXR-RESULT-TWO-STATE(2026-11-25,MJ 15:3xZ):第四参 out = { name, orderId, code } 可缺。只在两种【确定】的情形换成 MJ 定的两态:
   placed = ok 且回包带合形订单号且有名字 ⇒ 绿勾 + outPlaced;none = 非 ok 且码在 NO_ORDER(见下)⇒ 红 + outNone。
   其余(已转人工、可能已下 EXTEND_ORDER_UNCONFIRMED、没码 / 超时 / 闭集外的码、成功却没订单号)⇒ 照旧两句,不说「什么都没发」也不报单号。 */
/* 结果框里的名字:学生行 displayName;组卡 name;订单行(信托订单型目标)学生显示名全非空才用逗号连;判不出 ⇒ ''(⇒ 照旧两句)。 */
export const nameOf = (it) => (!isObj(it) ? '' : typeof it.displayName === 'string' && it.displayName.trim() ? it.displayName : typeof it.name === 'string' && it.name.trim() ? it.name
  : Array.isArray(it.pupils) && it.pupils.length && it.pupils.every((p) => typeof p === 'string' && p.trim()) ? it.pupils.join(', ') : '');
/* NO_ORDER = 契约写明没下单、且「再试一次」是对的下一步的码(红句里有 Please try again):RETRY(v0.1.20 §五 下单零次)、EXT_QUOTE_FAILED(v0.1.38 学校可以重试)、EXT_ORDER_UNREADABLE(v0.1.29 读失败不下单)。
   CONTACT / 已续 / 重复在途 / 闭集十码也没下单,但再试无用或在途那一发可能已下 ⇒ 不进,照旧各自专句。 */
export const NO_ORDER = new Set(['EXTEND_ORDER_RETRY', 'EXT_QUOTE_FAILED', 'EXT_ORDER_UNREADABLE']);
export function outStateOf(ok, out) {
  const o = isObj(out) ? out : {}, name = typeof o.name === 'string' ? o.name.trim() : '';
  if (ok !== true) return typeof o.code === 'string' && NO_ORDER.has(o.code) ? 'none' : '';
  return name && typeof o.orderId === 'string' && ORDER_ID.test(o.orderId) ? 'placed' : '';
}
export function resultBox(root, ok, text, out) {
  if (!root || typeof root.querySelector !== 'function') return null;
  let d = root.querySelector('dialog.pxr-res');
  /* 2026-11-26 PXR-RESULT-CLOSE-PRIMARY(MJ 截图:续课结果框 Close 是浏览器默认灰钮,载体决策台 NO.8406):类名原写 pr2-btn-primary,样式表只有 .pr2-btn.primary ⇒ 改成 primary 修饰类。 */
  if (!d) (d = el('dialog', 'pr2-dialog pxr-res')).innerHTML = '<div class="pr2-sheet"><div class="pr2-sheet-h"><h3></h3></div><div class="pr2-sheet-b"><p class="pxr-res-t" role="status"></p></div><div class="pr2-sheet-f"><button type="button" class="pr2-btn primary pxr-res-x"></button></div></div>', d.querySelector('.pxr-res-x').addEventListener('click', () => d.close()), root.appendChild(d);
  d.setAttribute('data-ok', String(ok === true)), (d.querySelector('h3').textContent = ok === true ? COPY.resultOk : COPY.resultBad), (d.querySelector('.pxr-res-t').textContent = typeof text === 'string' ? text : ''), (d.querySelector('.pxr-res-x').textContent = COPY.resultClose);
  const chg = d.querySelector('.pxr-chg'), ask = isObj(out) && typeof out.onChange === 'function' ? () => (d.close(), out.onChange()) : null;
  if (chg) chg.remove();
  changeBtn(ok === true ? null : d.querySelector('.pr2-sheet-b'), isObj(out) ? out.code : '', ask);
  const st = outStateOf(ok, out), h = d.querySelector('h3');
  d.setAttribute('data-state', st || 'plain'), (h.style.color = st === 'none' ? 'var(--pr2-red)' : '');
  if (st) {
    const ic = el('span', 'pxr-res-ic', st === 'placed' ? '✓' : '✕');
    ic.setAttribute('aria-hidden', 'true'), (ic.style.cssText = `margin-right:.4em;font-weight:700;color:var(${st === 'placed' ? '--pr2-green' : '--pr2-red'})`);
    h.textContent = '', h.append(ic, st === 'placed' ? COPY.outPlacedH : COPY.outNoneH);
    d.querySelector('.pxr-res-t').textContent = st === 'placed' ? COPY.outPlacedT.replace('<name>', out.name.trim()).replace('<id>', out.orderId) : COPY.outNoneT;
  }
  if (!d.open) d.showModal();
  return d;
}
function extSubmit(dlg) {
  const st = dlg._pxr;
  if (!st || st.busy) return;
  const note = dlg.querySelector('#extNote'), description = dlg.querySelector('#extDesc').value.trim(), date = dlg.querySelector('#extCustomDate').value;
  const custom = st.preset === 'custom', stu = isObj(st.target) && st.target.kind === 'student', br = st.q.breaks();
  const asup = isObj(st.target) && st.target.kind === 'addSupport';
  if (goOn(dlg) && (!description || !goReady(dlg))) return void goMiss(dlg, !description);   // TRUST-EXT-GO-REACT:未就绪、描述空、自选日空 / 不合 ⇒ 列缺项,不发
  if (!asup && !description) { note.textContent = 'Add a line on the updated focus areas — the teaching team plans from it.'; return; }
  if (custom && !date) { note.textContent = COPY.pickEnd; return; }
  note.textContent = '';
  /* breaks 规则照学校页:academy 不带键;区间没探到 ⇒ 学生型带空数组、组型不带(后端 estimate:null,不替学校确认假期) */
  const form = asup ? st.q.args({}) : st.q.args(Object.assign({ preset: st.preset, newEndDate: custom ? date : null, description },
    br === undefined ? {} : (Array.isArray(br) ? { breaks: br } : (stu ? { breaks: [] } : {}))));
  const [method, payload] = st.o.submitOf(st.target, form);
  const done = (d) => { if (typeof st.o.onDone === 'function') st.o.onDone(d); };
  if (typeof st.o.submit === 'function') {
    if (!asup) st.q.sending(); st.busy = true, (dlg.querySelector('#extGo').disabled = true); Promise.resolve(st.o.submit(method, payload, st.q.placed)).then((r) => { st.busy = false, st.q.regate(); if (r && r.ok) { if (dlg.open) dlg.close(); done(r.data); } },
      () => { st.busy = false, st.q.regate(), (dlg.querySelector('#extNote').textContent = EXT_FAILED); });   // PXR-TC-ROUTE:防连点,回包前不许再点。2026-11-23 #2182 r1 nit③:宿主 submit reject ⇒ 解 busy、重判钮、出通用失败句,不许永久卡灰
    return;
  }
  const go = dlg.querySelector('#extGo');
  if (!asup) st.q.sending();   // EXT-WHY-BLOCKED 第 10 句:先出句再锁钮(sending 会重判一次钮)
  st.busy = true, (go.disabled = true);
  Promise.resolve().then(() => st.o.call(method, payload)).then((d) => {
    if (dlg._pxr !== st) return;
    if (asup) {   // 回包恰一键 replay(布尔);真假都按成功收尾(冻结件 §一)。不合形 ⇒ 不判成功、不关、留痕
      st.busy = false;
      if (isObj(d) && Object.keys(d).length === 1 && typeof d.replay === 'boolean') { if (dlg.open) dlg.close(); return void done(d); }
      go.disabled = false, (note.textContent = EXT_FAILED);
      return void note.setAttribute('data-trace', 'addsup:submit-bad');
    }
    st.busy = false, st.q.regate(); if (dlg.open) dlg.close(); resultBox(dlg.getRootNode(), true, placedText(d) || EXT_DONE, { name: nameOf(st.o.item), orderId: isObj(d) ? d.orderRequestId : undefined }), done(d);   // EXT-RESULT-BOX:成功 ⇒ 关续课窗、结果框、宿主刷新列表
  }, (e) => {
    if (dlg._pxr !== st) return;
    // EXTEND-NO-TICKET EN4:码在 e.code(字符串)或 e.message(信托看板的 _bridgeCall 拒 new Error(<码>))⇒ 三个订单码之一出专句并留痕,别的照旧
    const k = isObj(e) && typeof e.code === 'string' ? e.code : (isObj(e) ? e.message : undefined), why = refusedText(k);
    /* 冻结件 §二 第 4 条 + v0.1.1:改价 ⇒ 重估一次、换新价、等学校再按(不自动再下);进行中 ⇒ 那一句、确认钮不可点、不重试 */
    if (k === 'ADDSUP_IN_PROGRESS') return void ((st.busy = false), (go.disabled = true), (note.textContent = ADDSUP_IN_PROGRESS_SAY));
    const evoSay = asup && st.target.item === 'evolve' && k && typeof st.o.sayOf === 'function' ? st.o.sayOf(k, 'evolve') : '';   // ADDSUP-EVO-C EC3:Evolve 按码出句
    if (asup && k === 'ADDSUP_ORDER_UNCONFIRMED') return void ((st.busy = false), st.q.hold(), (note.textContent = evoSay || EXT_FAILED));   // EC6:可能已下成 ⇒ 锁窗、不重试、不重估
    if (k === 'ADDSUP_TC_MISSING') return void ((st.busy = false), (dlg.querySelector('.pxr-tcw input').checked = false), st.q.quote(st.preset, null));   // v0.1.1:条款换了 ⇒ 重估、勾选回未勾
    if (k === 'ADDSUP_PRICE_CHANGED') note.textContent = ADDSUP_PRICE_CHANGED_SAY;
    if (k === 'ADDSUP_PRICE_CHANGED') return void ((st.busy = false), st.q.quote(st.preset, null));
    st.busy = false, st.q.regate(), (note.textContent = why || evoSay || EXT_FAILED);
    const ask = typeof st.o.onRequestChange === 'function' ? () => { if (dlg.open) dlg.close(); st.o.onRequestChange(Object.assign({ studentName: nameOf(st.o.item) }, st.q.facts())); } : null;
    if (!asup) changeBtn(note, k, ask);
    if (why) note.setAttribute('data-ext-refused', k); if (!asup) k === 'EXTEND_ORDER_HANDED_OVER' ? (dlg.open && dlg.close(), resultBox(dlg.getRootNode(), true, COPY.resultHanded), done()) : resultBox(dlg.getRootNode(), false, why || EXT_FAILED, { code: k, onChange: ask });   // EXT-RESULT-BOX:Q2 已转人工按成功款(关窗、刷新);其余失败留窗、叠结果框
    if (asup && !(isObj(e) && typeof e.code === 'string' && e.code)) note.setAttribute('data-trace', 'addsup:submit-bad');   // gate r1 ③:没码(超时、抛错)= 读失败,同坏成功帧留痕
  });
}
/* 2026-12-06 PXR-OPEN-FINAL-LAYOUT(NO.8642,规格 SPEC-PXR-OPEN-FINAL-LAYOUT-r0):start() 发开窗报价链,落定或到上限 6 秒才 showModal ⇒ 弹出即最终版式;等待期间触发钮灰 + aria-busy,在途再点不重入,已开着只重报价;链抛 / 不回 ⇒ 到点照开。
   2026-12-07 勘误 e2(MJ 批):等待期间钮上 data-pxr-wait —— 设计稿按它画进度条(按上限减速到 90%)与「Getting price…」;落定先走满 80ms 再开窗,到上限不走满直接开;已是 go(Add support 冷加载时页里先起了条)就接着走。before():开窗前一刻做的事(工单弹层此时才关)。 */
/* 2026-12-08 gate r10(NO.8798):单飞按「同一页根」算 —— 学校页 Extend(groupExtendDlg)与 Add support(addSupDlg)是两个 dialog,各自的 _pxrOpening 拦不住交叉入口。
   页根(dialog 所在的 shadow root / document;取不到就用本件一把兜底键)上记「谁在等开窗」;别的续期类 dialog 在等、或已开着 ⇒ 拒:不发报价、不开窗。 */
const SOLO = {};
const rootOf = (dlg) => (dlg && typeof dlg.getRootNode === 'function' && dlg.getRootNode()) || SOLO;
const rootBusy = (dlg, R = rootOf(dlg)) => !!((R._pxrOpening && R._pxrOpening !== dlg) || (typeof R.querySelectorAll === 'function' && [...R.querySelectorAll('dialog[open]')].some((d) => d !== dlg && d._pxrDlg)));   // 只认走过本函数的续期类弹窗(工单弹层等别的 dialog 不算,PXR-BAR-TICKET)
export function openWhenSettled(dlg, start, trigger, capMs = 6000, before) {
  if (!dlg || dlg._pxrOpening) return false;
  if (dlg.open) return start(), true;
  const R = rootOf(dlg);
  if (rootBusy(dlg, R)) return false;
  const btn = trigger && typeof trigger.setAttribute === 'function' ? trigger : null, was = !!(btn && btn.disabled); let t, capped = false; dlg._pxrOpening = true, (dlg._pxrNoOpen = false), (R._pxrOpening = dlg), (dlg._pxrDlg = true);
  if (btn) btn.disabled = true, btn.setAttribute('aria-busy', 'true'), btn.getAttribute('data-pxr-wait') === 'go' || (btn.style.setProperty('--pxr-cap', capMs + 'ms'), btn.classList.add('pxr-wait'), btn.setAttribute('data-pxr-wait', ''), void btn.offsetWidth, btn.setAttribute('data-pxr-wait', 'go'));
  const open = () => { dlg._pxrOpening = false; if (R._pxrOpening === dlg) R._pxrOpening = null; if (btn) btn.disabled = was, btn.removeAttribute('aria-busy'), btn.removeAttribute('data-pxr-wait'), btn.classList.remove('pxr-wait'); if (!dlg._pxrNoOpen && !dlg.open && typeof dlg.showModal === 'function') typeof before === 'function' && before(), dlg.showModal(), dlg._pxrQ && (dlg._pxrQ.at = Date.now()); };
  Promise.race([Promise.resolve().then(start).catch(() => null), new Promise((r) => { t = setTimeout(() => r((capped = true)), capMs); })]).then(() => (clearTimeout(t), capped || !btn ? open() : (btn.setAttribute('data-pxr-wait', 'done'), setTimeout(open, 80))));
  return true;
}
export function mountExtendDialog(dlg, opts) {
  const o = isObj(opts) ? opts : {};
  if (!dlg || typeof o.call !== 'function' || typeof o.submitOf !== 'function') return false; if (dlg._pxrOpening) return true;   // 在途:不重画、不重发(PXR-OPEN-FINAL-LAYOUT)
  const tb = o.trigger && typeof o.trigger.removeAttribute === 'function' ? o.trigger : null;
  if (!dlg.open && rootBusy(dlg)) return tb && (tb.removeAttribute('data-pxr-wait'), tb.removeAttribute('aria-busy'), tb.classList.remove('pxr-wait')), false;   // gate r10:同页别的续期类弹窗在等 / 已开 ⇒ 不重画、不发报价;冷路径页里 busy(false) 不撤条(留给本件接着走),被拒就在这里撤(PXR-OPEN-SINGLE-FLIGHT-CROSS-COLD)
  if (!dlg.querySelector('.pr2-sheet')) dlg.innerHTML = EXT_FORM;   // 静态标记,不含任何数据
  extWire(dlg);
  const presets = dlg.querySelectorAll('#extPreset button'), go = dlg.querySelector('#extGo'), d = dlg.querySelector('#extCustomDate');
  presets.forEach((b) => { b.disabled = false; b.setAttribute('aria-pressed', String(b.getAttribute('data-preset') === '6w')); });
  dlg.querySelector('#extCustomWrap').hidden = true;
  d.value = '', (d.min = tomorrow());
  dlg.querySelector('#extDesc').value = '', (dlg.querySelector('#extNote').textContent = ''), dlg.querySelector('#extNote').removeAttribute('data-ext-refused'), dlg.querySelector('#extNote').removeAttribute('data-trace');   // gate r1 ③:重开清旧留痕
  dlg.querySelectorAll('.pxr-result').forEach((n) => n.remove());
  go.hidden = false, (go.disabled = false);
  const asup = isObj(o.target) && o.target.kind === 'addSupport';   // ADD-SUPPORT AD4:只留价行、条款、补选与只读两日期
  dlg.querySelector('.pr2-sheet-h h3').textContent = asup ? 'Add support' : 'Request an extension';
  go.textContent = asup ? 'Add support' : 'Request extension';
  dlg.querySelector('#extPreset').closest('.pr2-field').hidden = asup, (dlg.querySelector('#extDesc').hidden = asup), (dlg.querySelector('#extDesc').previousElementSibling.hidden = asup);   // ADDSUP-EVO-C:提示行 #extNote 与描述框同一格，只藏框与标签(整格藏 = 拒码句看不见)
  if (asup) go.disabled = true;
  dlg.toggleAttribute('data-pxr-gr', !asup), go.removeAttribute('aria-disabled'), (dlg._pxrGoOk = true), dlg.querySelectorAll('[data-pxr-miss]').forEach((n) => n.removeAttribute('data-pxr-miss'));   // TRUST-EXT-GO-REACT:只信托那几支;学生型 / 按班首发回包前由报价器 ready(false) 置灰
  if (typeof o.ctx === 'string') dlg.querySelector('#groupExtendCtx').textContent = o.ctx;
  const it = isObj(o.item) ? o.item : null;
  dlg._pxr = null;   // TRUST-EXT-GO-REACT:造报价器时 ready(false) 回调 goPaint,别读到上一次开窗的旧状态
  dlg._pxr = { o, target: o.target, preset: '6w', busy: false, q: makeQuoter({ dlg, call: o.call, target: o.target, productId: it && it.productId, order: it, enrolHref: o.enrolHref,
    noteEl: dlg.querySelector('#extNote'), weekPresets: dlg.querySelectorAll('#extPreset [data-preset$="w"]'), onReady: (b) => (asup ? (go.disabled = !b) : goPaint(dlg, b)), onRefuse: o.onRefuse, accept: o.accept, sayOf: o.sayOf, trace: o.trace, loadPart: o.loadPart }) };
  openWhenSettled(dlg, () => goQuote(dlg), o.trigger, o.capMs);   // PXR-OPEN-FINAL-LAYOUT:o.trigger = 触发钮(可缺);o.capMs = 剩余上限(缺省 6 秒,Add support 冷加载时扣掉取件耗时)
  return true;
}

/* ── 信托 Overview 到期卡(TRUST-OVERVIEW-PARITY §3.8;CT-056 v0.1.15 §八)──────────────────────────────────
   chunksOf:成员校 id 去空、去重,再按 TRUST_CHUNK 切批(与后端 TRUST_PROV_CHUNK_MAX 同值)。
   trustActs:只有自建块(block === 'own')里 own === true 且 canExtend === true 的行出 Extend;成员校块一律空。 */
export const TRUST_CHUNK = 6;

export function chunksOf(ids) {
  const clean = [];
  if (Array.isArray(ids)) {
    for (const v of ids) {
      if (typeof v !== 'string') continue;
      const t = v.trim();
      if (t === '') continue;
      if (clean.indexOf(t) === -1) clean.push(t);
    }
  }
  const out = [];
  for (let i = 0; i < clean.length; i += TRUST_CHUNK) out.push(clean.slice(i, i + TRUST_CHUNK));
  return out;
}

export function trustActs(item, block) {
  if (block !== 'own') return [];
  if (!isObj(item)) return [];
  if (item.own !== true) return [];
  if (item.canExtend !== true) return [];
  if (pendingOf(item)) return [];   // EXTEND-PENDING-CE:两键矛盾(在途又 canExtend:true)按在途,不出钮
  return ['provisionExtend'];
}
