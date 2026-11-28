/**
 * pr-po-envelope.v1.js —— PO 面板的**信封翻译层**:把两侧门户的 `poPending` 信封翻成一个布尔。
 *
 * 契约:CT-038 v0.1.3 §v0.1.2 段 2(八步判定过程,逐字)+ v0.1.3 Q1(三层分工)。
 * 双消费者 school-home(`snapshot.finance.poPending`)/ trust-dashboard(`listTrustPoPending` 顶层信封)。
 *
 * 🔴 为什么它是**独立文件**、而不是壳 `pr-po-collect.v1.js` 的一个导出(CT-038 v0.1.3 r2 判死②):
 *    壳有一条硬边界 ——「壳 fixture 永不出现 `degraded*`」。而信封翻译的全部输入就是 `degraded*`。
 *    两条要求互斥 ⇒ 拆成第三件。三层各认一种输入:
 *      · 本文件      只认 `env`(信封)            —— 零 DOM、零 import 壳
 *      · 壳          只认 `items[]` + 布尔 opts   —— 零信封
 *      · CE(两端)  只接线                       —— 不拼文案、不判谓词
 *    判据是 grep 可判的:壳源文件与壳测试里 `degraded` 计数必须为 0。
 *
 * 🔴 方向是 **fail-closed:判不出 ⇒ 不亮上传**。八步里只有第 2、8 两步回 `false`(放行),
 *    其余每一步都往 `true` 收。理由:亮着上传控件而附件面其实没看全 ⇒ 用户重传 ⇒
 *    `EhcpAttachments` 是 append-only,多一行脏数据;而「暂不可用」只是少一次操作。
 *
 * 🔴 这份过程是**唯一裁判**,契约里的判别表由它逐行派生 —— 表与过程不一致时以过程为准
 *    (CT-038 v0.1.2 r2 明写)。它的前身是一行式
 *    `env.degraded === true && (...)`,被 cma#430 Codex r1 判死两条 fail-open:
 *    以 `degraded === true &&` 起首,则数组形 / `false` / 缺键**全部短路成 false = 亮上传**,
 *    与判别表正好相反;`codes('')` 为空数组时两个 `.includes` 也都假,空串同样漏。
 *    ★ 判别位:**一行式布尔表达式很难覆盖整个输入域** —— 短路的那一半从来不在视线里。
 *      判不出与判为假必须分开写,所以这里写成有序过程而不是表达式。
 */

/** 普通对象:排除 null / 数组 / 原始值。信封必须是对象,拿不到就是拿不到。 */
function isPlainObj(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** `'a, b ,'` → `['a','b']`。整词比用,**不做子串匹配**(见步 7)。 */
function codes(reason) {
  return reason.split(',').map((s) => s.trim()).filter((s) => s !== '');
}

/** 命中即「附件面不可用」的码。两侧同一字面,真源 velo `lib/courseEnrolment/poPending.js`。 */
const UNAVAILABLE_CODES = ['po_attachment_unavailable', 'po_pending_unavailable'];

/**
 * 附件面是否不可用。CT-038 v0.1.2 段 2 的八步过程,逐步对应、顺序不可换。
 *
 * @param {unknown} env school = `snapshot.finance.poPending`;trust = `listTrustPoPending` 顶层信封
 * @returns {boolean} true ⇒ 不亮上传控件、不渲染固定链接、每行显 `COPY.attachmentUnavailable`
 */
export function poAttachmentFaceUnavailable(env) {
  // 步 1:拿不到信封(null / undefined / 数组 / 原始值)
  if (!isPlainObj(env)) return true;

  const hasDegraded = Object.prototype.hasOwnProperty.call(env, 'degraded');
  const hasReason = Object.prototype.hasOwnProperty.call(env, 'degradedReason');

  // 步 2:两键都不设 = 健康。这是全站切片惯例(`lib/groupDegradation.js:15`),不是「拿不到」。
  //       🔴 这是八步里仅有的两条放行之一,所以判据取最严:**两键都不在**才算健康。
  if (!hasDegraded && !hasReason) return false;

  // 步 3:半个信封(只有 reason 没有 degraded)= 形状不合契约
  if (!hasDegraded) return true;

  // 步 4:`degraded` 存在但不是严格 true —— 含 v0.1.1 过渡期 school 的**数组形**。
  //       🔴 段 1 落地前 school 健康态会被判不可用,**这是刻意的**:它逼 Velo 段 1 与 CE 同波。
  if (env.degraded !== true) return true;

  // 步 5:说降级却说不出为什么
  if (typeof env.degradedReason !== 'string') return true;

  // 步 6:`''` / `'   '` / `',,'` —— 归一后一个码都没有,同步 5
  const cs = codes(env.degradedReason);
  if (cs.length === 0) return true;

  // 步 7:整词命中任一不可用码。**子串不算** —— `po_attachment_unavailable_x` 落到步 8。
  if (cs.some((c) => UNAVAILABLE_CODES.indexOf(c) >= 0)) return true;

  // 步 8:只含别的码(`po_source_malformed` / `po_pending_truncated` / `po_pending_unattributed`
  //         / `po_submitter_unavailable`(CT-038 v0.1.5 ③:清单是好的,只是姓名那格没看全))⇒ 放行。
  //       🔴 别把「数据脏 / 清单截断」当附件坏:过度 fail-closed 会让脏一列数据**永久**关掉上传。
  return false;
}
