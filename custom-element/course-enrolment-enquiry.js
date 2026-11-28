/* course-enrolment-enquiry —— ENR-GUEST 未登录访客线索表单(Custom Element)
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * 契约真源 = CT-007 **v4 + v5**(字段极简 + 传输面调和;v1–v3 未被覆盖的条款仍有效)(Claude-MJ-Agent@docs/rules/contracts/CT-007v2-consent-and-corrections-frozen.md)
 *            + v1 原件(同目录 CT-007-enr-guest-frozen.md,未被 v2 覆盖的条款仍有效)。
 * 需求 = 决策台 NO.1865(MJ 2026-08-11 批注:未登录别只叫人登录,给表单收线索)。
 * 落点 = C1 终裁 B:独立公开页(/enquiry)+ 本轻量 CE。现有 Members-Only 报名页一动不动。
 *
 * 🔴 `consent` **已实现且必填严格 `=== true`**(v4 §1 + v5 §3.3 两处钉死:极简砍的是业务字段,
 *    仍在向公众收集姓名/邮箱/电话,GDPR 面积没变)。
 *
 * 🔴🔴 刻意不读 `bootstrap.member` —— 分流住在 Wix 页面级(既有 Members-Only 页原样 + 本公开页
 *      + 登录 lightbox 旁入口),本 CE 只有一种渲染态(表单),已登录会员看到的也是表单、提交同样
 *      合法 ⇒ 在这里读身份就是死码。若未来本 CE 要按身份改变行为 = **重开冻结桌**,不要"顺手
 *      补上防御"。(CT-007 v2 §2 明令留此疤;v1 曾把 member 消费冻在契约里,v2 采纳收敛删除。)
 *
 * ⚠️ 本文件的注释整份发 GitHub Pages(注释不剥)⇒ 不写台账 record_id / 真实机构名 / 真人姓名
 *    (pages-public-ids 守卫会拦;2026-08-12 本文件初版就被它拦下一次,写的是决策台行 id)。
 *
 * 三端 / 嵌入:Wix Custom Element 是「内容尺寸的盒子」,不是 viewport owner ⇒ 全文禁用
 *   height/min-height 的 vh 单位(scripts/check-ce-embed-height.sh 红线)。
 * 隐私:表单字段值一律不进 console / localStorage / 第三方(CANON-P2);渲染侧永不读后端 message。
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  const TAG = 'course-enrolment-enquiry';
  if (customElements.get(TAG)) return;

  /* 视觉单一真源 = assets/pr-design-v2.css(CE 铁律 3)。相对【本脚本自身】定位:
     生产 = github.io、本地 harness = localhost,两边都对(同 teacher-fitness.js 的惯例)。
     ⚠️ 字体不在这份 CSS 里(ARCH-011 已迁出,由共享壳层的字体注入函数负责)。本页刻意不接
     那个共享壳层(轻量件不背壳层成本)⇒ 没有字体管道可断 —— 这就是它进 font-canary 排除
     名单的理由,逐字理由写在 tests/lib/font-delivery.js 的 FONT_EXCLUDED 里。
     🔴 这段话【刻意不写出那个壳层文件的名字】:font-canary-roster 的 importsShell 是
        对【整份文件原文】做子串匹配(含注释),写出名字就会被判成「这页接壳了」而报红。
        同型判据见本仓锚点硬约束③:判某代码在不在,不能 grep 它的名字。 */
  const SELF = (document.currentScript && document.currentScript.src) || '';
  const PR_CSS = SELF ? new URL('../assets/pr-design-v2.css', SELF).href : 'https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-design-v2.css';   // 🔴 SELF 空时【不回退相对路径】:被内嵌/非 classic 加载时它为空,相对路径在生产(Wix 域)= CSS 404 样式全丢,而本地 harness 恰好存在而全绿(#794 gate 连抓两轮)⇒ 用冻结的 Pages 绝对基准

  // 单请求超时真源与存量 CE 同口径(course-enrolment.js:17);测试用 el._reqTimeoutMs 缩短。
  const REQ_TIMEOUT = 15000;

  // PR-ESC-BEGIN · 真源 tests/arch/pr-esc.canonical.txt(ARCH-017 族①)· 改模板后跑 node scripts/sync-canonical.js
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  // PR-ESC-END

  /* 失败文案 = code → 人话白名单(与存量 CE 同判据,QE 五桥审查 2026-07-28):
       **code 是给程序看的,message 是给开发看的 —— 两者都不该原样给用户看。**
     只要 message 还能上屏,任何一处渲染疏忽都会泄(pages#193 活体证据)。所以渲染侧【永不】
     读 message / error。⚠️ 无匹配 code 时走 GENERIC,但**必须仍然可见** —— 看不懂就静默 =
     又一次把失败伪装成空(CT-007 v1 §2.3 末条冻结了这一点)。 */
  const ERROR_COPY = {
    VALIDATION_FAILED: 'Some of the details need fixing — please check the form and try again.',
    RATE_LIMITED: 'Too many requests — please try again in a few minutes.',
    INTERNAL: 'Something went wrong on our side. Please try again in a moment.',
  };
  const GENERIC = 'Something went wrong on our side. Please try again in a moment.';
  const errorCopy = (code) => ERROR_COPY[code] || GENERIC;

  // 字段定义 = CT-007 v4 §1 的 3 个业务字段 + v6 §2 的 school;另两个机制键(honeypot / consent)在渲染层单独处理。
  // max 为空 = 不限长。required = fullName / email / school。
  /* 🔴 school =【CE 必填、后端选填】,别照后端契约把它"修"成选填(ENR-12 / CT-007 v6 §4):后端那道门曾被两个消费者共用,
     改必填会把不送 school 的那个整批打成 VALIDATION_FAILED ⇒ required:false 是被共用约束逼出来的,不是"校名可以不填"。 */
  const FIELDS = [
    { k: 'fullName', label: 'Your name', type: 'text', required: true, max: 100, autocomplete: 'name' },
    { k: 'email', label: 'Email', type: 'email', required: true, max: 254, autocomplete: 'email' },
    { k: 'phone', label: 'Phone (optional)', type: 'tel', max: 40, autocomplete: 'tel' },
    { k: 'school', label: 'School / LEA name', type: 'text', required: true, max: 200, autocomplete: 'organization' },
  ];
  // 隐私声明链接:占位符。v4 §3.4 上线闸 —— 真文案与 URL 未交付前不得接真实流量。
  const PRIVACY_HREF = '#privacy-notice-pending';
  const PAYLOAD_KEYS = ['fullName', 'email', 'phone', 'school', 'honeypot', 'consent'];   // v6 §2 契约面真源;运行时不消费(_payload 遍历 FIELDS),由 spec 的三方一致断言钉住 —— 改它会红

  /* CE-TO-VELO-FILE §11.3 H3 后半:本脚本被 Velo 包**逐字拼在主页面源码之前**运行,那时
     `document.currentScript.src` 是 parastorage 的地址(§11.0 F5)⇒ 上面那行相对解析会指向一个
     不存在的路径、**静默 404 样式全丢**。所以这里先查前奏注入的内联版本,判不出才用 `@import`(网络)。
     🔴 形状校验不是字符过滤:剥掉块注释后仍含 `@import` 的内联档整条丢弃 —— 留着它等于把一条
        我们以为已经省掉的网络请求重新发出去。 */
  const PR_CSS_INLINE = (() => {
    const v = (typeof window !== 'undefined' && window.__PR_INLINE__ && window.__PR_INLINE__.css) || null;
    return (typeof v === 'string' && v && !/@import/i.test(v.replace(/\/\*[\s\S]*?\*\//g, ''))) ? v : null;
  })();
  const CSS = `
${PR_CSS_INLINE || `@import url('${PR_CSS}');`}
:host{display:block;box-sizing:border-box;background:var(--pr2-bg);color:var(--pr2-ink-900);
  font-family:var(--pr2-sans);padding:24px;
  letter-spacing:-.011em;-webkit-font-smoothing:antialiased}
*,*::before,*::after{box-sizing:inherit}
.card{max-width:640px;margin:0 auto;background:var(--pr2-card);border:1px solid var(--pr2-line);
  border-radius:14px;padding:20px;color:inherit;font:inherit;letter-spacing:inherit}
h2{margin:0 0 4px;font-size:20px;line-height:1.25;font-weight:600}
.sub{margin:0 0 18px;color:var(--pr2-ink-600);font-size:14px;line-height:1.5}
.f{margin:0 0 14px}
label{display:block;margin:0 0 6px;font-size:13px;font-weight:500;color:var(--pr2-ink-700)}
input,select,textarea{width:100%;min-height:var(--pr2-tap,44px);padding:10px 12px;font:inherit;font-size:15px;
  color:inherit;background:var(--pr2-inset);border:1px solid var(--pr2-line);border-radius:10px}
textarea{min-height:96px;resize:vertical}
input:focus-visible,select:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--pr2-p700);outline-offset:2px}
.card button{width:100%;min-height:var(--pr2-tap,44px);padding:12px 16px;font:inherit;font-size:15px;font-weight:600;letter-spacing:normal;
  color:var(--pr2-card);background:var(--pr2-p700);border:0;border-radius:10px;cursor:pointer}
.card button[disabled]{opacity:.6;cursor:default}
[data-fielderr]{margin:6px 0 0;font-size:13px;color:var(--pr2-red)}
[data-err],[data-degraded]{margin:0 0 14px;padding:10px 12px;font-size:14px;line-height:1.45;
  color:var(--pr2-red);background:var(--pr2-red-bg);border-radius:10px}
[data-ok]{padding:14px;font-size:15px;line-height:1.5;background:var(--pr2-inset);border-radius:10px}
/* 可点区 = 整行 label(点文字也能勾),所以下限落在 label 上而不是那个 20px 的方框:
   把方框本身撑到 44 会很丑,而 WCAG 2.5.5 要求的是【目标尺寸】不是【方框尺寸】。 */
.chk{display:flex;gap:10px;align-items:flex-start;min-height:var(--pr2-tap);padding:6px 0;
  font-size:14px;line-height:1.45;font-weight:400;color:var(--pr2-ink-700);cursor:pointer}
.chk input{width:auto;min-height:auto;width:20px;height:20px;margin:2px 0 0;flex:none}
.consent{margin:0 0 16px} .card a{text-decoration:underline}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
`;

  class EnquiryForm extends HTMLElement {
    // 刻意【不】观察 bootstrap:本 CE 不读身份(见文件头疤)。只观察回执。
    static get observedAttributes() { return ['pr-result']; }

    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._vals = Object.create(null);          // 字段当前值(不落 localStorage,不外发)
      this._errors = Object.create(null);        // 字段级校验错误
      this._sending = false;
      this._done = false;                        // 成功过一次就不再发(幂等,EARS-13)
      this._reqId = null;
      this._timer = null;
      this._formError = '';
      this._degraded = '';
      this._seenSeq = -1;
    }

    connectedCallback() { this._render(); }
    disconnectedCallback() { clearTimeout(this._timer); }

    attributeChangedCallback(name, _old, val) {
      // 自己 removeAttribute 时会以 val=null 再触发一次 —— 忽略,否则 JSON.parse('null')
      // 得到 null,会被 _consume 当成畸形回执而误报失败。
      if (name !== 'pr-result' || val == null) return;
      /* 🔴 v2 §4 独立条款:回执整条不可解析(JSON.parse 抛)⇒ 按失败处理,同 `submitted` 缺失
         —— 可见错误 + 保留已填内容。**不许**像存量 course-enrolment.js:480 那样 catch(_) 静默吞
         (那里首屏没有 last good state,吞掉就是空白屏零提示)。 */
      let env;
      try { env = JSON.parse(val); }
      catch (_) { this._clearReceipt(); return this._fail('', 'bad-receipt'); }
      this._consume(env);
      this._clearReceipt();
    }

    /* 消费即清除(ARCH-016 E5:新页不许用旧驻留模式)。附带好处:属性被清掉后,
       宿主下次即使喂【逐字相同】的回执串也照样触发 —— 驻留模式下同值 setAttribute 不触发。 */
    _clearReceipt() { if (this.hasAttribute('pr-result')) this.removeAttribute('pr-result'); }

    _consume(env) {
      // 协议错误 ≠ 网络慢:results 不是数组时显式打降级标,不能沉默到超时
      if (!env || !Array.isArray(env.results)) return this._fail('', 'pr-result-malformed');
      if (typeof env.seq === 'number') {
        if (env.seq <= this._seenSeq) return;
        this._seenSeq = env.seq;
      }
      const mine = env.results.filter((r) => r && r.reqId === this._reqId);
      if (!mine.length) return;
      const r = mine[mine.length - 1];
      clearTimeout(this._timer);
      this._ack([r.reqId]);
      this._reqId = null;
      this._sending = false;

      // 判定键 = data.submitted === true 严格全等。ok:true【不是】判定键(CANON-F4:
      // ok:true 不是万能票)。与存量 support-ticket 消费点(:699 只看 r.ok)刻意分叉。
      const d = (r && r.data) || {};
      if (r && r.ok === true && d.submitted === true) return this._succeed();
      return this._fail(r && r.code, '');
    }

    _ack(reqIds) {
      this.dispatchEvent(new CustomEvent('pr-ack', { detail: { reqIds }, bubbles: true, composed: true }));
    }

    _succeed() {
      this._done = true;
      this._formError = '';
      this._degraded = '';
      this._vals = Object.create(null);          // 清空已填(防重复提交同一条)
      this._errors = Object.create(null);
      this._render();
      const ok = this.shadowRoot.querySelector('[data-ok]');
      if (ok) ok.focus();
    }

    /** 失败:可见文案 + 【保留】已填内容,让人重试时不用重打一遍。 */
    _fail(code, degradedReason) {
      clearTimeout(this._timer);
      this._sending = false;
      this._reqId = null;
      this._degraded = degradedReason || '';
      this._formError = errorCopy(code);         // 永不读 message
      this._render();
      const box = this.shadowRoot.querySelector('[data-err]');
      if (box) box.focus();
    }

    _validate() {
      const errs = Object.create(null);
      for (const f of FIELDS) {
        const raw = String(this._vals[f.k] == null ? '' : this._vals[f.k]);
        const v = raw.trim();
        if (f.required && !v) { errs[f.k] = `${f.label.replace(/ \(optional\)$/, '')} is required.`; continue; }
        if (f.max && v.length > f.max) { errs[f.k] = `Please keep this under ${f.max} characters.`; continue; }
        if (f.k === 'email' && v && v.indexOf('@') < 0) { errs[f.k] = 'Please enter a valid email address.'; continue; }
      }
      // v4 §1:consent 必填且严格 true。前端拦只是降噪 —— 服务端必须独立复验(v2 §2.4.2),
      // 因为禁用按钮拦不住直接打端点。
      if (this._vals.consent !== true) errs.consent = 'Please tick the box so we can contact you.';
      this._errors = errs;
      return Object.keys(errs).length === 0;
    }

    _payload() {
      const out = Object.create(null);
      for (const f of FIELDS) out[f.k] = String(this._vals[f.k] == null ? '' : this._vals[f.k]).trim();
      // 蜜罐不 trim 掉语义:非空就是非空(服务端静默丢弃)。空串是它的正常值。
      out.honeypot = String(this._vals.honeypot == null ? '' : this._vals.honeypot);
      /* consent 送【布尔】不送字符串:契约要求服务端严格 === true 复验,而 String(true) === 'true'
         会被那道严格闸拒掉。判定键严格全等是双向的 —— 发的一侧也不能偷懒。 */
      out.consent = this._vals.consent === true;
      return out;
    }

    _submit() {
      if (this._sending || this._done) return;   // 幂等:在飞中或已成功都不再发
      this._formError = '';
      this._degraded = '';
      /* 🔴 蜜罐短路(#719 gate r1 ①):命中者【零后端调用、零报错】,屏幕给一个与常人无异的
         成功态。放在校验【之前】—— 否则「名字没填」这类字段错会顺带告诉爬虫它踩了哪一格。
         与契约的关系:v1/v4 把「静默丢弃」写在【服务端】(非空 ⇒ 服务端静默丢弃并答成功态),
         那条义务不变、也不能省(谁都能绕过 CE 直打端点);本短路是在 CE 侧【加一层】,
         省掉一次注定被丢弃的后端调用,不替换服务端那道闸。 */
      if (String(this._vals.honeypot || '') !== '') return this._succeed();
      if (!this._validate()) { this._render(); return; }
      const reqId = 'enq-' + (this._n = (this._n || 0) + 1) + '-' + performance.now().toFixed(0);
      this._reqId = reqId;
      this._sending = true;
      this._render();
      this.dispatchEvent(new CustomEvent('pr-call', {
        detail: { reqId, method: 'submitGuestEnquiry', args: [this._payload()] },
        bubbles: true, composed: true,
      }));
      clearTimeout(this._timer);
      this._timer = setTimeout(() => {
        if (!this.isConnected || this._reqId !== reqId) return;
        this._fail('', '');                      // 超时:可见错误 + 提交键重新可用,不停在 loading
      }, this._reqTimeoutMs || REQ_TIMEOUT);
    }

    _field(f) {
      const id = 'f-' + f.k;
      const v = this._vals[f.k] == null ? '' : this._vals[f.k];
      const err = this._errors[f.k];
      const desc = err ? ` aria-invalid="true" aria-describedby="e-${f.k}"` : '';
      /* 🔴 ENR-GUEST 2026-10-25:这里**删掉了两条死分支**(镜像治根单,编排者 2026-10-25 裁)。
         它是从 school-home 复制过来的残留:分支体里引用 `ROLE_LABEL`,而本文件**从来没有定义过**这个标识符
         (实测:全文 `ROLE_LABEL` 引用 1 处、定义 0 处)。
         🔴 **运行时它是死码,静态它是硬红** —— `FIELDS` 四项的 `type` 只有 `text` / `email` / `tel`
         (实测全集),永远进不了那条分支,所以浏览器里一次都没抛过;但 Wix 的 `USER_CODE_VALIDATION`
         做的是**静态 no-undef**,它不在乎这条分支跑不跑得到 ⇒ 第 107 / 108 / 110 三批 CLI 发布
         全部停在 `(Y/n)` 交互确认上,只能由人进 Editor 点过。**「跑不到」不等于「不存在」**:
         静态检查器的定义域是源码文本,不是执行路径。
         ⇒ 修法是删掉整条死分支,**不是给 `ROLE_LABEL` 补一个定义** —— 补定义等于把一段
         没有任何输入能走到的代码留在发布面上,还要替它维护一张谁也不读的标签表。
         ⚠️ **第二条:`textarea` 分支**(编排者 14:25 裁「并单一起删,不扩到本文件外」)。
         它同样是死码(`FIELDS` 里也没有 textarea),但**不引用任何未定义标识符** ⇒ 不触发静态红,
         所以它不是本单的病根,只是同一次复制留下的同族残留。两条一起删,留下的恰是**唯一走得到**
         的那一支;`f.type` 从此直接喂给 `<input type>`,少一层永远为假的判断。
         🔴 射程到此为止:`custom-element/` 下其余手写 CE 各属别的 lane,**不扩**。
         守卫:`tests/arch/enquiry-free-ident.test.js`(真 parser 扫自由标识符,见那份文件的头注)。 */
      const ctl = `<input id="${id}" data-f="${f.k}" type="${f.type}" value="${esc(v)}" autocomplete="${esc(f.autocomplete || 'off')}"${desc}>`;
      return `<div class="f"><label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>${ctl}` +
        (err ? `<p data-fielderr="${f.k}" id="e-${f.k}">${esc(err)}</p>` : '') + `</div>`;
    }

    _render() {
      const sr = this.shadowRoot;
      /* 🔴 2026-10-19 Velo file 线上事故(见决策台):CSS 只许走 textContent,别拼回 innerHTML。
         内联档 = pr-design-v2.css 全文,其头注写着字面 </style> ⇒ 拼进 HTML 会提前关掉 <style>,其后整段 CSS 成了屏上文字、表单被挤没。 */
      const paint = (html) => { sr.innerHTML = `<style></style>${html}`; sr.firstChild.textContent = CSS; }; const CARD = '<div class="card pr2-base">';   // 两条渲染分支共用这一个根(DS-CONFORMANCE)
      if (this._done) {
        paint(`${CARD}
  <h2>Thanks — we’ve got your enquiry</h2>
  <div data-ok role="status" tabindex="-1">Our team will be in touch by email shortly.</div>
</div>`);
        return;
      }
      paint(`${CARD}
  <h2>Tell us what you need</h2>
  <p class="sub">Not a member yet? Leave your details and our team will get back to you — no account needed.</p>
  ${this._degraded ? `<p data-degraded role="status">We couldn’t confirm that just now (${esc(this._degraded)}). Please try again.</p>` : ''}
  ${this._formError ? `<p data-err role="alert" tabindex="-1">${esc(this._formError)}</p>` : ''}
  ${FIELDS.map((f) => this._field(f)).join('')}
  <div class="hp" aria-hidden="true"><label for="f-honeypot">Leave this empty</label>
    <input id="f-honeypot" data-f="honeypot" type="text" tabindex="-1" autocomplete="off" value="${esc(this._vals.honeypot || '')}"></div>
  <div class="f consent">
    <label class="chk"><input type="checkbox" data-f="consent"${this._vals.consent === true ? ' checked' : ''}>
      <span>I agree that Purple Ruler may use these details to contact me about my enquiry, as described in the
        <a href="${PRIVACY_HREF}" data-privacy>privacy notice</a>.</span></label>
    ${this._errors.consent ? `<p data-fielderr="consent">${esc(this._errors.consent)}</p>` : ''}
  </div>
  <button type="button" data-submit${(this._sending || this._vals.consent !== true) ? ' disabled' : ''}>${this._sending ? 'Sending…' : 'Send enquiry'}</button>
</div>`);
      // 事件绑定:值只存内存,**不写 console / localStorage**(CANON-P2)
      sr.querySelectorAll('[data-f]').forEach((n) => {
        const k = n.getAttribute('data-f');
        const put = () => { this._vals[k] = (n.type === 'checkbox') ? n.checked : n.value; };
        n.addEventListener('input', put);
        // consent 决定提交键的禁用态 ⇒ 它一变就要重渲染,否则勾了按钮还是灰的
        n.addEventListener('change', k === 'consent' ? () => { put(); this._render(); } : put);
      });
      const btn = sr.querySelector('[data-submit]');
      if (btn) btn.addEventListener('click', () => this._submit());
    }
  }

  customElements.define(TAG, EnquiryForm);
})();
