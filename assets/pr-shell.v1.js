/*!
 * pr-shell.v1.js — Purple Ruler CE 共享壳层库 v1（viewport-fit host sizing）
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * 单一真源：本文件是 #96「金标准 fitHost」的唯一副本。所有 data-nav="deep" 深壳 CE 经 M1
 * 运行时 import() 消费它，不再各自本地实现（防漂移守卫见 tests/arch/ce-shell-guard.test.js）。
 *
 * 版本契约（README「共享壳层库」小节同步；改本文件前必读）
 * ───────────────────────────────────────────────────────────────────────────────────────────
 *   · `pr-shell.v1.js` 是【冻结文件名】。所有消费者 pin 这个绝对版本化 Pages URL：
 *       https://rockermj031.github.io/purple-ruler-pages-V2/assets/pr-shell.v1.js
 *   · bugfix（行为不变的热修）→【原地改 v1】，全体消费者同时受益（一改多得）。
 *   · 结构性 / 破坏性改动 →【新建 pr-shell.v2.js】，逐页把消费者切到 v2；v1 全部退出后清空退役。
 *     绝不在 v1 里做 breaking change（在途消费者会一起碎）。
 *   · 任何改动都波及全体消费者：PR 碰本文件 → CI 强制跑全 5 页 spec + gate（见
 *     .github/workflows/pr-viewport-check.yml 的 pr-shell fan-out 注释）。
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
    window.PRShell = Object.assign(window.PRShell || {}, { installFitHost, ensureFonts });
  }
} catch (_) { /* no-op */ }
