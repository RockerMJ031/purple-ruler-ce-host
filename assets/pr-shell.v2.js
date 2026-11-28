/*!
 * pr-shell.v2.js — Purple Ruler CE 共享壳层库 v2（viewport-fit host sizing + actingFor 横幅）
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * 单一真源：本文件是 #96「金标准 fitHost」的唯一副本。所有 data-nav="deep" 深壳 CE 经 M1
 * 运行时 import() 消费它，不再各自本地实现（防漂移守卫见 tests/arch/ce-shell-guard.test.js）。
 *
 * 版本契约（README「共享壳层库」小节同步；改本文件前必读）
 * ───────────────────────────────────────────────────────────────────────────────────────────
 *   · `pr-shell.v2.js` 是【冻结文件名】。切过来的消费者 pin 这个绝对版本化 Pages URL：
 *       https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-shell.v2.js
 *   · bugfix（行为不变的热修）→【原地改 v2】，全体消费者同时受益（一改多得）。
 *   · 结构性 / 破坏性改动 →【新建 pr-shell.v3.js】，逐页把消费者切到 v3；v2 全部退出后清空退役。
 *     绝不在 v2 里做 breaking change（在途消费者会一起碎）。
 *     🔴 「新增一个公开导出」算**结构性**、不算热修 —— 这一条正是 v2 存在的原因
 *       （gate #972 r1 ①：我把「结构性 / 破坏性」读成了一个词，想把新导出留在 v1）。
 *       ⚠️ 这一段是从 v1 逐字继承来的，措辞里的版本号**必须跟着本文件改**：
 *          留着「原地改 v1 / 新建 v2」会让下一个人对着 v2 执行 v1 的规矩（r2 ③ 判死）。
 *   · 任何改动都波及全体消费者：PR 碰本文件 → CI 强制跑**全量** spec + gate（见
 *     .github/workflows/pr-viewport-check.yml 的 pr-shell fan-out 注释）。
 *     🔴 这里**刻意不写页数**（2026-09-02 gate #972 r4 ①）。原文是从 v1 逐字继承来的
 *     一句写死页数的话（数字是 5），而那个数描述的是**当年的消费者页数**、不是 CI 的行为：
 *     ⚠️ 这里刻意**不复述原句**：用字面串对拍时，被检查文件里写出那个串就会自指命中，
 *        让「改干净了没有」这件事变得判不出（同 gate 字面标记自指那条疤）。
 *     `pr-viewport-check` 走的是 Playwright `--shard` 对**全部 spec 文件**确定性切分，
 *     fan-out gate 守的也是「不许给这条 workflow 加 paths 过滤」——**与页数无关**。
 *     ⇒ 把 5 改成 6 会让它继续读成「跑 6 个页的 spec」，那仍然是假的；
 *       消费者页数请看下面 v2 段里那句（真源 `tests/arch/ce-shell-migrated.txt`）。
 *     ★ 判据：**一个会漂的数写在一句它并不描述的话里，改这个数永远改不对** ——
 *       正解是把数拿掉，让这句话只说它真正在说的那件事。
 *
 * v2 的由来（SHELL-BANNER，2026-09-01；gate #972 r1 ① 判定）
 * ───────────────────────────────────────────────────────────────────────────────────────────
 *   v2 = v1 逐字 + 一个新导出 `installActingForBanner`。
 *   🔴 为什么不是原地改 v1：上面那条契约只有两档 ——「行为不变的热修」与「结构性 / 破坏性」。
 *   **新增公开 API 不是热修**，它落在第二档（"结构性"那半）。我起初把第二档读成只有"破坏性"，
 *   于是论证"新增导出 ≠ breaking change"就想留在 v1 —— 那是把两个词读成了一个词。契约照字面走。
 *   v1 就此【冻结】：不再收新功能，只改 bugfix；六个在途消费者仍 pin v1（真源 `tests/arch/ce-shell-migrated.txt`），由各自的接线单
 *   逐页切到 v2（ce-shell-guard 的 `pr-shell\.v\d+\.js` 与 canonical 模板本来就为这一步预留）。
 *   v1 全部退出后清空退役。**在 v1、v2 都活着的这段时间，fitHost 的 bugfix 要两边同步改** ——
 *   这是版本契约自带的代价，不是本单引入的；缩短它的唯一办法是尽快把消费者切完。
 *
 * 消费机制（M1）
 * ───────────────────────────────────────────────────────────────────────────────────────────
 *   CE 是 classic <script> 单文件 bundle（Wix Server URL 加载），【不能用静态 import 语法】。
 *   所以走运行时动态 import()：CE 在 connectedCallback 里
 *       const m = await import('<上面那个绝对 URL>');
 *       this._shellCleanup = m.installFitHost(this, { onTick: () => this._renderAll() });
 *   并在 import() reject 时降级到【最小内联 fit】兜底（不回白条），在 disconnectedCallback 调 cleanup。
 *
 * 铁律：禁 vh（#29：Wix iframe 里 vh 算错巨大盒子 → 空白带）；禁 scroll listener（短页不滚）。
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 */

/**
 * installFitHost — 给 host 元素装上 viewport-fit 的 host min-height 自适应（#96 金标准）。
 *
 * host min-height = max(window.innerHeight − (getBoundingClientRect().top + scrollY), 0)。inline min-height
 * 恒压过 Wix Editor-frame 写在 host 上的普通样式表规则（#67 探针实证）：短内容填到窗口下沿
 * （深壳下沿 = 窗口下沿，灭灰带），长内容按内容长过 floor（min-height 是地板，永不裁剪）。
 *
 * 多信号自愈 + 落定 burst：
 *   ① window resize（rAF 去抖）  ② window.visualViewport resize（工具栏收起 / 软键盘 / 捏合缩放，
 *   老浏览器无此对象则无害降级）  ③ 30s tick（自愈：所有其它信号都没响时兜底）
 *   ④ post-mount settle burst（rAF 一次 + 150/500/1200/2500ms 各一次）——登录跳转后周边布局在 connect
 *      之后才落定、且该次落定不触发任何 resize/vv 时，亚秒自纠首屏白条（否则只能等 30s tick，太慢）。
 *   ⑤ ResizeObserver(<html>)：host **上方**的东西改高度 → 把我们推动 → `top` 变 → 地板失效，
 *      而这既不触发 window resize 也不触发 vv resize。（内容【自身】长高不需要重算：地板是 floor。）
 *   ⑥ MutationObserver(host.style)：宿主脚本 / Wix **覆盖掉我们的 inline min-height** 时立刻写回——
 *      本库的立身之本就是「inline 恒压过 Wix 的样式表规则」(#67)，被覆盖 = 白条回来且无任何事件。
 *   ⑤⑥ 都会被我们自己的写样式唤醒，靠 `lastWritten` 值比较掐断自触发回环；老浏览器缺 RO/MO 则降级。
 *
 * @param {HTMLElement} hostEl  CE host（this）
 * @param {Object}   [opts]
 * @param {Function} [opts.onTick]  30s tick 时在 fit 前额外调用一次（页面自己的定时重渲染钩子，如 _renderAll）
 * @param {Function} [opts.onFit]   每次 fit 后调用（测试探针；生产不传）
 * @returns {Function} cleanup — 供 disconnectedCallback 调用，摘掉所有监听 / 清定时器 / 取消 rAF
 */
/**
 * ensureFonts — 把字体声明注入 **document.head**(ARCH-011,2026-08-06)。唯一注入口。
 *
 * 🔴 **为什么必须是 document 级**:`@font-face` 是 document 级概念,写在 **shadow 样式表**里
 * 主流浏览器**不注册**。十个 CE 自 P1 起都在 shadow root 内 `<link>` 加载 pr-design-v2.css
 * (为拿 onload 信号,别改回 @import),于是 #492 自托管进来的声明**一次都没生效过** ——
 * 实测 `document.fonts.size = 0`、零字体请求,页面一直在跑系统字体栈。
 *
 * 🔴 **它为什么能瞒住**:`font-display:swap` + 系统栈兜底 = **静默降级**。失败态从来没上过屏,
 * 所以没有人报错;而 document 级加载的设计样板页字体是正常的,拿它比对验收也看不出差别。
 *
 * **幂等**:锚 = `#pr-fonts-v1`。同页多实例 / 十个 CE / 重复调用只注入一次。
 * id 带版本号 —— 将来 v2 换 id,并在那时明写取代规则(别原地改这一个的语义)。
 *
 * **fail-safe 与字体本身一致**:注入失败或样式表加载失败 ⇒ 落系统栈。**零 gate、零白屏** ——
 * 字体永不参与首帧门控(swap 语义)。所以这里既不 await、也不返回 Promise 供人 await:
 * 不给出「可以等它」的接口,就没人会拿它当 gate。
 *
 * URL 用 `import.meta.url` 推导:壳层与 pr-fonts.v1.css 同住 assets/,自相对,无硬编码域名。
 *
 * @returns {HTMLLinkElement|null} 注入的(或已存在的)link;环境不支持时 null。
 */
export function ensureFonts() {
  try {
    if (typeof document === 'undefined' || !document.head) return null;
    const existing = document.getElementById('pr-fonts-v1');
    if (existing) return existing;                       // 幂等锚:已注入就直接返回
    const link = document.createElement('link');
    link.id = 'pr-fonts-v1';
    link.rel = 'stylesheet';
    link.href = new URL('./pr-fonts.v1.css', import.meta.url).href;
    document.head.appendChild(link);
    return link;
  } catch (_) {
    return null;                                         // 任何异常都只降级,绝不向上抛
  }
}

export function installFitHost(hostEl, opts) {
  /* 顺手注入字体(ARCH-011):已迁壳的页零改动白拿。幂等,所以每个实例都调没有代价。
     刻意放在最前面且不等它 —— 越早开始下载越好,但它不参与后面任何一步的时序。 */
  ensureFonts();
  opts = opts || {};
  const onTick = typeof opts.onTick === 'function' ? opts.onTick : null;
  const onFit = typeof opts.onFit === 'function' ? opts.onFit : null;

  // 核心 fit：读 innerHeight − top，写 inline min-height（px，永不写 vh）。值不变时是布局 no-op，故廉价。
  // `lastWritten` 记住我们自己写进去的值：信号 ⑤⑥（RO/MO）会被我们这次写样式再次唤醒，靠它判定
  // 「值没变 → 不重复写」，掐断自触发回环（RO/MO → fit → 写 style → RO/MO …）。
  let lastWritten = '';
  function fit() {
    const top = hostEl.getBoundingClientRect().top + (Number.isFinite(window.scrollY) ? window.scrollY : 0);
    const next = Math.max(window.innerHeight - top, 0) + 'px';
    // 别人（Wix）把我们的 inline 值改掉时，即使算出同值也要重新写回去，否则地板就丢了。
    if (next !== lastWritten || hostEl.style.minHeight !== lastWritten) {
      hostEl.style.minHeight = next;
      lastWritten = next;
    }
    if (onFit) onFit();
  }

  // 信号 ①②：window resize（rAF 去抖）+ visualViewport resize 共用一个 handler。
  let fitRaf = 0;
  const onResize = () => {
    if (fitRaf) return;
    fitRaf = requestAnimationFrame(() => { fitRaf = 0; fit(); });
  };
  window.addEventListener('resize', onResize);
  const vv = window.visualViewport || null;
  if (vv) vv.addEventListener('resize', onResize);

  // 信号 ⑤：ResizeObserver on <html> —— 地板 = innerHeight − top，所以真正让它失效的是 **top 变了**：
  // host 上方的东西（Wix 横幅 / 通知条 / 上游 section）改了高度，把我们整块往上/下推，而这既不触发
  // window resize 也不触发 vv resize。RO 看文档根盒子的尺寸变化即可捕获这一类，无需等 30s tick。
  // （注意：内容【自身】长高不需要重算——地板是 floor，长内容自然长过它、短内容被它托住，值不变。）
  let ro = null;
  try {
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(onResize);      // 复用 rAF 去抖；fit 内 lastWritten 掐回环
      ro.observe(document.documentElement);
    }
  } catch (_) { ro = null; }                   // 老浏览器 / 受限环境 → 无害降级到 ①②③④

  // 信号 ⑥：MutationObserver on host 的 style 属性 —— 本库的立身之本是「inline min-height 恒压过 Wix
  // 写在 host 上的样式表规则」(#67)。若 Wix（或任何宿主脚本）**覆盖掉我们的 inline style**，地板当场
  // 失效、白条回来，而没有任何 resize 事件。MO 盯 style 属性变化，发现值被改掉就立刻写回。
  // 自写保护：fit() 只在值真的偏离 lastWritten 时才写，所以我们自己的写入不会引发第二轮。
  let mo = null;
  try {
    if (typeof MutationObserver === 'function') {
      mo = new MutationObserver(() => {
        if (hostEl.style.minHeight !== lastWritten) onResize();   // 只有被外力改动才重新 fit
      });
      mo.observe(hostEl, { attributes: true, attributeFilter: ['style'] });
    }
  } catch (_) { mo = null; }

  // 信号 ③：30s 自愈 tick —— 视口 / 布局变化没触发 resize/vv/RO/MO 时兜底重算（onTick 给页面挂重渲染）。
  const tick = setInterval(() => { if (onTick) onTick(); fit(); }, 30000);

  // ④ post-mount settle burst：rAF + 150/500/1200/2500ms 各 fit 一次，亚秒自纠首屏白条。
  let settleRaf = requestAnimationFrame(() => { settleRaf = 0; fit(); });
  const settleTimers = [150, 500, 1200, 2500].map((ms) => setTimeout(fit, ms));

  fit();   // install 即刻先 fit 一次（inline 立压 Wix frame 规则，首帧不留白带）

  return function cleanup() {
    window.removeEventListener('resize', onResize);
    if (vv) vv.removeEventListener('resize', onResize);
    if (ro) { try { ro.disconnect(); } catch (_) { /* no-op */ } }
    if (mo) { try { mo.disconnect(); } catch (_) { /* no-op */ } }
    clearInterval(tick);
    if (fitRaf) cancelAnimationFrame(fitRaf);
    if (settleRaf) cancelAnimationFrame(settleRaf);
    settleTimers.forEach((t) => clearTimeout(t));
  };
}

/* dual 模式：ES export（M1 主路径）+ window.PRShell 兜底（供 <script type="module"> 全局消费者）。
   本文件永远以 module 上下文加载（import() 或 type="module"），故两者并存不冲突。 */
try {
  if (typeof window !== 'undefined') {
    window.PRShell = Object.assign(window.PRShell || {}, { installFitHost, ensureFonts, installActingForBanner });
  }
} catch (_) { /* no-op */ }

/**
 * installActingForBanner — 顶部常驻「代他人查看」告示条 + 返回链接（SHELL-BANNER，2026-09-01）。
 *
 * 用途：某个组织以另一所学校的身份查看其页面时，屏幕上必须常驻一条「你现在是只读」的告示 ——
 * 写入口那半由页面侧按 `writable=false` 隐藏，而**隐藏本身是沉默的**：用户看不见按钮，
 * 不会知道是「没权限」还是「功能坏了」。这条告示就是那句解释，所以它**不许可关闭**（没有 × 按钮，这是有意的）。
 *
 * ── 🔴 壳只展示，文案由调用方注入（gate #972 r1 ② 判定）────────────────────────────────
 * 本函数**不认识任何身份概念**，不接收角色/机构字段、不在壳内拼身份文案、不判 `actingFor` 形状、
 * 不读 snapshot、不碰 writable。调用方把**拼好的整句** `label` 交进来，壳负责把它放上屏幕。
 * 我起初让壳收两个名字再在壳内分支拼句，那是把调用方的活揽进了共享层：
 * 一旦另一种代查关系（措辞不同、语序不同、要本地化）出现，壳里就得再长一个分支，
 * 而**每长一个分支，全体消费者都要跟着重新验证一次**。文案留在各自的调用方，壳就永远只有一条路径。
 *
 * ── fail 方向 ──────────────────────────────────────────────────────────────────────────
 * `label` 不是非空字符串 ⇒ **零渲染**（返回 no-op，屏幕上一条横幅都没有）。
 * 这条同时是「不在代查态就不该有横幅」的落点：不在代查态的调用方根本不会有 label 可传。
 * ⚠️ 壳没有兜底文案的资格 —— 兜底文案就是硬编码身份措辞，正是上面那条要禁的东西。
 * 需要降级措辞的调用方自己降级（它才知道降级成什么），壳只认「有没有话要说」。
 *
 * @param {Element} mountEl 挂载点（调用方给，通常是 shadowRoot 里的壳容器）。
 * @param {{label?:string, backHref?:string, backLabel?:string, onBack?:Function}} opts
 * @returns {Function} cleanup —— 幂等，重复调用无害。
 */
export function installActingForBanner(mountEl, opts) {
  var noop = function () {};
  if (!mountEl || typeof mountEl.insertBefore !== 'function') return noop;   // 挂载点不合法 ⇒ 不抛，不装
  var o = opts || {};
  var doc = (mountEl.ownerDocument || document);

  /* 🔴 摘旧的必须发生在【空 label 提前 return 之前】（gate #972 r2 ① 判死）。
     原来的顺序是「空 label 就 return，再摘旧的」⇒ 从「代查态」切回「非代查态」时
     （install({label}) → install({})）**旧横幅留在屏幕上**：用户已经退出代查了，
     屏幕还在说「你正在只读查看别人的学校」。
     ★ 判据:**清理与渲染是一对，任何提前 return 都必须在这一对【之后】** ——
       上一版把「没话要说」读成了「什么都不用做」，而它真正的意思是「把话收回去」。
     幂等也走这条路径：壳被页面在每次 render 后调用是常态，不摘就会叠出 N 条横幅
     （而且每条都不可关闭）。 */
  var prev = mountEl.querySelector(':scope > [data-pr-actingfor]');
  if (prev && prev.parentNode) prev.parentNode.removeChild(prev);

  var label = typeof o.label === 'string' ? o.label.trim() : '';
  if (!label) return noop;                    // 没话要说 ⇒ 零渲染（旧的已在上面摘掉）

  var bar = doc.createElement('div');
  bar.setAttribute('data-pr-actingfor', '');
  bar.setAttribute('role', 'status');          // 读屏念得出来：隐藏的写入口对读屏用户同样是沉默的
  bar.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;'
    + 'padding:8px 14px;font:500 12.5px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;'
    + 'background:var(--pr2-amber-bg,#fff6e5);color:var(--pr2-amber,#8a5a00);'
    + 'border-bottom:1px solid var(--pr2-amber,#8a5a00);';

  var txt = doc.createElement('span');
  txt.setAttribute('data-pr-actingfor-msg', '');
  txt.textContent = label;                     // textContent 不是 innerHTML：label 里可能有机构名等外部数据
  bar.appendChild(txt);

  /* 返回链接：是**真 <a href>**，不是只挂 onclick 的按钮 —— 用户要能中键/右键在新标签打开，
     禁用 JS 或脚本抛错时它也仍然是一条能用的出口。onBack 只是可选钩子（同页切换时用）。
     🔴 href 只认 http(s) 与站内相对路径：label/href 都来自调用方，而调用方的值可能一路来自
     后端或 URL —— `javascript:` 混进 href 就是一个装在共享壳里、六个页一起中的执行点。
     判据是**白名单**不是黑名单：拦不认识的写法，而不是去猜有哪些危险写法。 */
  var href = typeof o.backHref === 'string' ? o.backHref.trim() : '';
  var safe = /^https?:\/\//i.test(href) || /^\/(?!\/)/.test(href);
  /* 🔴 backLabel 没有默认值（gate #972 r2 ② 判死）：上一版缺失时兜底成 'Back' ——
     那**也是一句文案**，而这一段的整个立意就是「壳不写文案」。默认值是最容易被忽略的
     那种硬编码:它不长得像文案，却和文案一样会在下一种代查关系/本地化里说错话。
     ⇒ 缺 backLabel 就【不渲染返回键】，与 label 缺失时的姿态一致：
       壳没有替调用方措辞的资格，而一个没有文字的链接也不是一条可用的出口。 */
  var backLabel = typeof o.backLabel === 'string' ? o.backLabel.trim() : '';
  if (safe && backLabel) {
    var a = doc.createElement('a');
    a.setAttribute('data-pr-actingfor-back', '');
    a.setAttribute('href', href);
    a.textContent = backLabel;
    /* 🔴 触摸目标下限读 `--pr2-tap`，不写字面 44 —— 与 a11y-touch-targets 守卫同源判据
       （ARCH-013 §2：断言值引用 token，DS 改基线那天才不会两边打架）。
       兜底 44px 是给「壳被插进没 import pr-design-v2.css 的宿主」那种情况：
       token 解析不出来时 var() 会退到兜底，而不是退成 0 高。 */
    a.style.cssText = 'margin-left:auto;display:inline-flex;align-items:center;'
      + 'min-height:var(--pr2-tap,44px);padding:0 12px;cursor:pointer;'
      + 'font:inherit;color:inherit;background:transparent;text-decoration:underline;'
      + 'border:1px solid currentColor;border-radius:8px;';
    if (typeof o.onBack === 'function') a.addEventListener('click', function () { o.onBack(); });
    bar.appendChild(a);
  }

  mountEl.insertBefore(bar, mountEl.firstChild);
  return function cleanup() { if (bar && bar.parentNode) bar.parentNode.removeChild(bar); };
}
