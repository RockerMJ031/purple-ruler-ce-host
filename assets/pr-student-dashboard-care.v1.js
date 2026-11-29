/*!
 * pr-student-dashboard-care.v1.js — student-dashboard 页专属运行时件:学生关怀三段的表单接线 v1
 * 🔴 **只此一个消费者,不是共享库**(命名与定位照 pr-student-dashboard-joinhelp.v1.js 先例)。
 * 分类判决(docs/SHELL-CAPABILITY-MAP.md §3,命中即停):第一问「页内自己在重复」= 否;
 *   第二问「跨页重抄且过准入门」= 否,只有一页 ⇒ 不是共享库,是【页专属运行时件】。
 * ⚠️ 与 school-home 那批件的差异:它们的源码住 src/school-home/ 由 build-ce 打出,
 *   而 student-dashboard **还没入 src 轨**,所以本件与 joinhelp 一样是手写的 assets 文件。
 *   整页迁 src 轨见 docs/specs/SPEC-STU-DASH-SRC-TRACK-r0.md(本件是它 §九 的 S1)。
 * 🔴 **本件要 Architect 审**:能力图 §2 顶「共享面(assets/pr-*.v*.js)的任何改动一律由 Architect 改或审」。
 *   我按上面的分类落了格并照先例命名,落得对不对由 Architect 判;若判要进别的格,本件照判重做。
 * ═════════════════════════════════════════════
 * 单 S1「腾行数」· 规格 docs/specs/SPEC-STU-DASH-SRC-TRACK-r0.md §九 S1 + 勘误 e1
 *
 * 🔴 **为什么外提**:页 counted 4999,上限 min(周锚 4999 + 预算 80, HARDCAP 5000) = 5000 ⇒ 余量 1 行,
 *   而迁 src 轨本身预计净增约 23 行(勘误 e1 的更正值)。不先腾行数,S3 拆模块那一单在棘轮守卫上当场红。
 *   能力图 §3 写着「页超 2000 行要加实质逻辑就照页内 lib 拆,不往巨石里堆、不靠 LOC grant 顶」——
 *   本件是那条路在「页还没入 src 轨」时的权宜形态(手写件代替构建产物,同 joinhelp)。
 *
 * 🔴 **搬运纪律(规格行为句 3)**:下面 _initCare 的函数体是从页里 **325 行逐字节搬来的**,
 *   一个字节都没改;本件新增的只有这段头注、export 行、以及函数体【前面】那一行依赖解构头。
 *   那一行解构的五个名字(MSG / dayShort / esc / normTicket / strOrEmpty)是页内 IIFE 闭包里的,
 *   件取不到,由宿主的 _careDeps() 交过来。🔴 **为什么不把它们一起搬进件**:esc 是 canonical 片段
 *   (tests/arch/pr-esc.canonical.txt,ARCH-017 族①,页内有守卫钉着),搬进件就有了第二处真源;
 *   另四个页内别处还在用,同理。注入 = 零真源分裂,代价是多这一行。
 *
 * **装法**:Object.assign 到宿主原型(与 joinhelp 的取件口同一处),`this` 仍是宿主 ⇒ 函数体里的
 *   this.* 全部照旧可用,这正是函数体能逐字节不动的原因。
 *
 * **谁来取、什么时候取**(规格勘误 e1 的五格面):
 *   ① 进 wellbeing / safeguarding / support 任一段(show() 里)⇒ 取
 *   ② 从 home / lessons 点 feedback 入口(课行 / 今日提醒条 / 往日提醒条 / 下拉)⇒ 也取
 *      🔴 这条腿容易被漏:_openFeedback 是在本件里定义的,而它的调用点在页的 _wire 里,跨段。
 *   ③ 两类入口混合触发只取一次(幂等闸 = 宿主 _loadShared 的 installed() 回调)
 *   ④ 都不碰 ⇒ 零取件请求
 *   ⑤ 取不到 ⇒ 不开弹窗、出一句提示、页面其余功能照常、再点可重试
 *
 * ⚠️ **取件失败那句文案不在本件里,住页内**(页的 CARE_FAIL_SAY 常量)。
 *   🔴 为什么:那句话只在【本件没装成】的时候才显示,那一刻本件根本不在,件里的常量取不到。
 *   提示经页内既有的 _recNote() 落进 #recToast。文案已定稿(MJ 2026-11-29 08:46Z 回「选乙」),
 *   住页内那一处常量;日后改字只改那一处,本件一个字不用动。
 */

/* 取件口要的是一个【函数】导出:宿主的 _loadShared 判的是 typeof m[exportName] === 'function',
   M_care 是对象,单独导出它会被判成 bad module。所以对外的装配入口是本函数,M_care 另外导出只为测试直取。
   幂等不由这里管 —— 宿主 _careKick 的 _careReady 闸挡住第二次(规格勘误 e1 第五格的「只取一次」)。
   🔴 收的是【原型】不是宿主实例:页面仓的 week-state-surface 守卫把「把 this 交出去」判成 handoff、
   会让它的封闭面失效(实栽一轮 CI 红)。接线由宿主装好之后自己调 _initCare()。 */
export function installCare(proto) {
  Object.assign(proto, M_care);
}

export const M_care = {
  /* 🔴 下面从这一行起到方法收尾,除第一行依赖解构头外,与搬走之前的页内 _initCare 函数体
     逐字节相同(基线 sha256[:16] = b35fd25b16b0a420);改它之前先想清楚这条自证还成不成立。 */
  _initCare() {
    const { MSG, dayShort, esc, normTicket, strOrEmpty } = this._careDeps();
      const sr = this.sr;
      const $ = (id) => sr.getElementById(id);

      /* generic async submit wiring — content is never cleared on failure */
      const showErr = (form, msg, retry) => {
        const box = form.querySelector('.sc-err');
        box.querySelector('.msg').textContent = msg;
        box.querySelector('.sc-retry').hidden = !retry;
        box.hidden = false;
      };
      const hideErr = (form) => { form.querySelector('.sc-err').hidden = true; };
      const setSending = (form, on) => {
        const btn = form.querySelector('button[type="submit"].pr2-btn.primary');
        const lbl = btn.querySelector('.lbl');   // 缺席时只是没有进行时文案,闸仍上、仍还原 —— 不许在这里抛,抛了按钮就永久锁死
        if (on) { if (lbl) { btn.dataset.lbl = lbl.textContent; lbl.textContent = 'Sending…'; } btn.disabled = true; btn.setAttribute('aria-busy', 'true'); form.classList.add('sending'); }
        else { if (lbl && btn.dataset.lbl) lbl.textContent = btn.dataset.lbl; btn.disabled = false; btn.removeAttribute('aria-busy'); form.classList.remove('sending'); }
      };

      const wireSubmit = (cfg) => {
        const form = $(cfg.form), confirm = $(cfg.confirm);
        let busy = false;
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (busy) return;
          hideErr(form);
          const payload = cfg.collect();
          if (!payload) return;                       // gentle inline hint already shown
          if (navigator.onLine === false) { showErr(form, MSG.offline, true); return; }
          busy = true; setSending(form, true);
          try {
            const data = await cfg.send(payload);
            cfg.done(data || {});
            form.classList.add('hidden');
            confirm.classList.add('on');
            try { confirm.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (err) { /* noop */ }
          } catch (err) {
            const { msg, retry } = this._errFor(cfg.kind, err);
            showErr(form, msg, retry);
          } finally {
            busy = false; setSending(form, false);
          }
        });
      };

      /* wellbeing — mood picker */
      const moods = Array.prototype.slice.call(sr.querySelectorAll('.mood'));
      const moodHint = $('moodHint');
      // R5:提示与字段的 aria-invalid 同一个开关,免得只亮一半(字段红框在、提示没出,或反过来)。
      const fieldErr = (hint, field, on) => { hint.hidden = !on; field.setAttribute('aria-invalid', String(on)); };
      moods.forEach((m) => m.addEventListener('click', () => {
        moods.forEach((x) => x.setAttribute('aria-pressed', String(x === m)));
        fieldErr(moodHint, $('moodGroup'), false);
      }));
      wireSubmit({
        kind: 'wellbeing', form: 'wbForm', confirm: 'wbConfirm',
        collect: () => {
          const picked = moods.find((m) => m.getAttribute('aria-pressed') === 'true');
          if (!picked) { fieldErr(moodHint, $('moodGroup'), true); return null; }
          return { mood: picked.getAttribute('data-mood'), note: $('wbNote').value.trim().slice(0, 1000) };
        },
        send: (p) => this._api.submitWellbeing(p),
        done: (d) => { $('wbRcpt').textContent = d.receiptId || ''; },
      });

      /* safeguarding — switch + required detail */
      const sw = $('sgContact');
      const flip = () => sw.setAttribute('aria-checked', String(sw.getAttribute('aria-checked') !== 'true'));
      sw.addEventListener('click', flip);
      sw.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } });
      const sgHint = $('sgHint');
      $('sgDetail').addEventListener('input', () => fieldErr(sgHint, $('sgDetail'), false));
      wireSubmit({
        kind: 'safeguarding', form: 'sgForm', confirm: 'sgConfirm',
        collect: () => {
          const detail = $('sgDetail').value.trim().slice(0, 4000);
          if (!detail) { fieldErr(sgHint, $('sgDetail'), true); return null; }
          return { category: $('sgType').value, detail, allowContact: sw.getAttribute('aria-checked') === 'true' };
        },
        send: (p) => this._api.submitConcern(p),
        done: (d) => { $('sgRcpt').textContent = d.receiptId || ''; },
      });

      /* tickets — required detail; prepend returned ticket to the list */
      const tkHint = $('tkHint');
      $('tkDetail').addEventListener('input', () => fieldErr(tkHint, $('tkDetail'), false));
      // leave parent-gate: 'Leave / time off' is a parent-account action — students can't submit it.
      // Pure front-end gate: hide the submit row + show the notice (no leave category ever reaches Velo).
      const tkCatSel = $('tkCat'), tkLeaveNote = $('tkLeaveNote'), tkSubmitRow = $('tkSubmitRow');
      const applyLeaveGate = () => {
        const leave = tkCatSel.value === 'leave';
        if (tkLeaveNote) tkLeaveNote.hidden = !leave;
        if (tkSubmitRow) tkSubmitRow.hidden = leave;
        const jh = $('tkJoinHelp'); if (jh) jh.hidden = tkCatSel.value !== 'lesson-access';   // STU-JOIN-HELP 入口②
      };
      tkCatSel.addEventListener('change', applyLeaveGate);
      applyLeaveGate();
      wireSubmit({
        kind: 'ticket', form: 'tkForm', confirm: 'tkConfirm',
        collect: () => {
          if (tkCatSel.value === 'leave') return null;   // belt-and-suspenders: leave never submits
          let detail = $('tkDetail').value.trim().slice(0, 2000);
          if (!detail) { fieldErr(tkHint, $('tkDetail'), true); return null; }
          // §8/A#2: Subject is the ticket title. Host adapter now prefers `subject`,
          // falling back to a detail-slice when it's blank (see liaison MSG — until the
          // Velo adapter ships, `subject` is harmlessly ignored and title stays derived).
          const subject = $('tkSubject').value.trim().slice(0, 60);
          // optional 'Reference ticket #' — no new backend field (submitTicket frozen): fold into
          // the description as a [Ref: X] prefix. Sanitise (strip brackets/newlines, cap length).
          const ref = ($('tkRef').value || '').trim().replace(/[[\]\r\n]+/g, '').slice(0, 20);
          if (ref) detail = `[Ref: ${ref}] ${detail}`;
          return { category: tkCatSel.value, detail, subject };
        },
        send: (p) => this._api.submitTicket(p),
        done: (d) => {
          $('tkRcpt').textContent = d.receiptId || '';
          const t = normTicket(d.ticket);
          if (t) { this._tickets.unshift(t); this._renderTickets(); }
        },
      });

      /* confirm → back to a fresh form */
      sr.querySelectorAll('[data-reset]').forEach((b) => b.addEventListener('click', () => {
        const k = b.getAttribute('data-reset');
        const map = { wb: ['wbForm', 'wbConfirm'], sg: ['sgForm', 'sgConfirm'], tk: ['tkForm', 'tkConfirm'] };
        const form = $(map[k][0]), confirm = $(map[k][1]);
        confirm.classList.remove('on'); form.classList.remove('hidden');
        form.reset(); hideErr(form);
        if (k === 'wb') { moods.forEach((x) => x.setAttribute('aria-pressed', 'false')); fieldErr(moodHint, $('moodGroup'), false); }
        if (k === 'sg') { sw.setAttribute('aria-checked', 'true'); fieldErr(sgHint, $('sgDetail'), false); }
        if (k === 'tk') fieldErr(tkHint, $('tkDetail'), false);
      }));

      /* ── feedback dialog ── */
      const dlg = $('fbDlg');
      let fbBusy = false;
      const chipGroups = Array.prototype.slice.call(sr.querySelectorAll('[data-fbq]'));
      chipGroups.forEach((g) => {
        g.querySelectorAll('.pr2-chip').forEach((ch) => ch.addEventListener('click', () => {
          g.querySelectorAll('.pr2-chip').forEach((x) => x.setAttribute('aria-pressed', 'false'));
          ch.setAttribute('aria-pressed', 'true');
        }));
      });
      const chipVal = (q) => {
        const g = sr.querySelector(`[data-fbq="${q}"]`);
        const on = g.querySelector('.pr2-chip[aria-pressed="true"]');
        return !!(on && on.getAttribute('data-v') === 'yes');
      };
      const setChip = (q, yes) => {
        const g = sr.querySelector(`[data-fbq="${q}"]`);
        g.querySelectorAll('.pr2-chip').forEach((x) =>
          x.setAttribute('aria-pressed', String((x.getAttribute('data-v') === 'yes') === yes)));
      };
      const resetFb = () => {
        setChip('enjoyed', true); setChip('tech', false); setChip('needs', true);
        $('fbNote').value = ''; $('fbErr').hidden = true;
        $('fbBody').hidden = false; $('fbDone').hidden = true;
        const lbl = $('fbSend').querySelector('.lbl'); lbl.textContent = 'Send feedback'; $('fbSend').disabled = false; $('fbSend').removeAttribute('aria-busy');
      };
      // build the feedback ctx from a lesson (subject · date time · tutor). fail-safe: blank parts drop out.
      // STU-FB 方案B: build the feedback ctx from a lesson (subject · weekday date time · tutor). blanks drop out.
      const fbCtxOf = (l) => l ? {
        lessonId: l.lessonId != null ? String(l.lessonId) : null,
        subject: l.subject || '', tutor: l.teacherName || '',
        whenLabel: `${l.dateStr ? dayShort(l.dateStr) : ''}${strOrEmpty(l.timeStr) ? ` ${strOrEmpty(l.timeStr)}` : ''}`.trim(),
      } : null;
      /* SFA-CE(CT-SFA-FEEDBACK-LESSONS v1.0 · C4):课下拉 = 本周课(`schedule.lessons`)与本周之前那一窗口
         (`schedule.feedbackLessons`)里 `feedbackEligible === true` 的课,按 lessonId 去重(先见到的留下),
         最近的在前。
         🔴 严格等于布尔真:串 `'true'`、数值 1、对象都不算 —— 判不出就少给可评的课,不多给
            (方向与后端 E1 一致,提交时 W1 还会按 E1 再判一次,下拉只是入口)。
         🔴 2026-11-14 撤掉旧注释「方案B 不看 feedbackEligible(生产里常为空)」:那条口径在本件之前成立,
            SFA-VELO 上线后 `feedbackEligible` 由 E1 现算、不再为空,继续「只看上完没上完」会把没上过这节课的
            学生也放进下拉(MJ 11-10「只给上了课的学生填写的机会」)。
         `feedbackLessons` 为 null / 缺键(旧后端、或后端那一窗口读挂)⇒ 只取本周可评的课,不出错误提示。 */
      const fbCandidateLessons = () => {
        const sch = this.S.data.schedule || {};
        const extra = Array.isArray(sch.feedbackLessons) ? sch.feedbackLessons : [];
        const seen = Object.create(null), out = [];
        ((sch.lessons || []).concat(extra)).forEach((l) => {
          if (!l || l.feedbackEligible !== true) return;
          const id = l.lessonId != null ? String(l.lessonId) : '';
          if (id === '' || seen[id]) return;          // 同一 lessonId 两组都有 ⇒ 只进一次
          seen[id] = 1; out.push(l);
        });
        return out.sort((a, b) => `${b.dateStr || ''}${b.timeStr || ''}`.localeCompare(`${a.dateStr || ''}${a.timeStr || ''}`));
      };
      const pick = $('fbLessonPick'), pickWrap = $('fbPickWrap');
      // reflect the picked option into _fbCtx (→ submit payload lessonId) + the #fbCtx line.
      const syncFbFromPick = () => {
        if (pick.value === 'none') {   // the fixed "Not about a specific lesson" → lessonId null
          this._fbCtx = { lessonId: null }; $('fbCtx').textContent = 'Not about a specific lesson'; return;
        }
        const c = fbCtxOf(this._fbLessons && this._fbLessons[Number(pick.value)]);
        this._fbCtx = c || { lessonId: null };
        $('fbCtx').textContent = c ? [c.subject, c.whenLabel, c.tutor].filter(Boolean).join(' · ') : 'Not about a specific lesson';
      };
      // 方案B: #fbCtx is ALWAYS a lesson dropdown = this week's completed lessons + a fixed "Not about a
      // specific lesson". arg: null (generic → default the most-recent completed lesson) | a lessonId | a
      // {lessonId,…} ctx (nudge / row "How was it?" → preselect that lesson). Empty list → only "not specific".
      this._openFeedback = (arg) => {
        const preId = arg == null ? null : (typeof arg === 'string' ? arg : (arg.lessonId != null ? String(arg.lessonId) : null));
        const lessons = fbCandidateLessons();
        let sel = 'none';
        if (preId != null) {
          let i = lessons.findIndex((l) => String(l.lessonId) === preId);
          /* SFA-CE(CT-SFA-FEEDBACK-LESSONS v1.0 · C4 末两条):从课行「How was it?」打开时,那节课可能不在候选里 ——
             `feedbackLessons` 读挂为 null,或那一行是 My Lessons 翻到上周、课来自 _weekCache(翻周回包不带这个键)。
             那节课**自身** `feedbackEligible === true` ⇒ 把它加进候选并选中;自身不是真 ⇒ 不加,落到
             「Not about a specific lesson」。提交时后端 W1 仍按 E1 再判一次,这里只决定入口。 */
          if (i < 0) {
            const found = this._fbLessonById(preId);
            if (found && found.feedbackEligible === true) { lessons.unshift(found); i = 0; }
          }
          /* P2-H(PR-B 序3):找不到目标课原来静默落成 'none' ⇒ 学生以为在评那节课,实际 lessonId=null:
             归因丢失,而且 nudge 提示不消失(交了却像没交)。改成显式告知,不静默降级。 */
          sel = i >= 0 ? String(i) : 'none';
          if (i < 0) this._recNote('We couldn’t match that lesson — please pick it from the list.');
        }
        else if (lessons.length) sel = '0';   // default preselect = the most recent eligible lesson
        /* 选项表在 sel 算完之后才建:C4 允许把「课行点进来、自身可评」的那一节插进候选(unshift),
           先建表就会漏掉它。option 文字里的 whenLabel 走 dayShort ⇒ 'Mon 9 Nov 10:00',本周之前的课自带日期,
           上周一与本周一不会同显一个「Mon 10:00」(C4 倒数第三条)。 */
        this._fbLessons = lessons;
        pick.innerHTML = lessons.map((l, i) => {
          const c = fbCtxOf(l);
          return `<option value="${i}">${esc([c.subject || 'Lesson', c.whenLabel].filter(Boolean).join(' · '))}</option>`;
        }).join('') + '<option value="none">Not about a specific lesson</option>';
        pick.value = sel;
        pickWrap.hidden = false;               // 方案B: the dropdown is always shown
        syncFbFromPick();
        /* 🔴 P3-K 的另一半(gate r1 判死项,Architect 2026-09-04):只在 close 侧不清是【不落地】的 ——
           open 侧无条件 reset ⇒ 关了再开照样清空,用户可观测行为改前改后逐字相同
           (实测反例 closedValue=有值 / reopenValue=空)。失败留痕还在屏 = 上次提交还没了结,
           重开是接着填,不是从头来。 */
        if ($('fbErr').hidden) resetFb();
        if (!dlg.open) dlg.showModal();
      };
      pick.addEventListener('change', syncFbFromPick);
      $('fbBtn').addEventListener('click', () => this._openFeedback(null));
      $('fbCancel').addEventListener('click', () => dlg.close('cancel'));
      $('fbX').addEventListener('click', () => dlg.close('cancel'));
      $('fbDoneBtn').addEventListener('click', () => dlg.close('ok'));
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close('cancel'); });
      /* P3-K(PR-B 序6):原来 close 一律 resetFb() ⇒ 错误已上屏时误触 ESC / 点遮罩,长文一字不剩
         (本族唯一「输入被清空」的坏法)。有失败留痕就不清:reset 延到下次 open —— 打开入口本来
         就会 reset,所以这里的 reset 是冗余的,跳过它不会把脏状态带进下一次。 */
      dlg.addEventListener('close', () => { this._fbCtx = null; this._fbLessons = null; if ($('fbErr').hidden) resetFb(); $('fbPickWrap').hidden = true; $('fbCtx').textContent = 'Tell us about a recent lesson'; });
      $('fbSend').addEventListener('click', async () => {
        if (fbBusy) return;
        $('fbErr').hidden = true;
        if (navigator.onLine === false) {
          $('fbErr').querySelector('.msg').textContent = MSG.offline; $('fbErr').hidden = false; return;
        }
        const payload = {
          lessonId: this._fbCtx && this._fbCtx.lessonId != null ? this._fbCtx.lessonId : null,
          enjoyed: chipVal('enjoyed'), techIssues: chipVal('tech'), needsMet: chipVal('needs'),
          note: $('fbNote').value.trim().slice(0, 500),
        };
        fbBusy = true;
        const lbl = $('fbSend').querySelector('.lbl'); lbl.textContent = 'Sending…'; $('fbSend').disabled = true; $('fbSend').setAttribute('aria-busy', 'true');
        try {
          const d = await this._api.submitFeedback(payload);
          // clear the nudge immediately: mark this lesson submitted on the in-memory snapshot so the
          // banner's feedbackSubmitted check hides it now; a later backend snapshot is authoritative.
          if (payload.lessonId != null) {
            const l = ((this.S.data.schedule && this.S.data.schedule.lessons) || [])
              .find((x) => String(x.lessonId) === String(payload.lessonId));
            if (l) { l.feedbackSubmitted = true; this._renderHome(); }
          }
          $('fbRcpt').textContent = (d && d.receiptId) || '';
          $('fbBody').hidden = true; $('fbDone').hidden = false;
        } catch (err) {
          const { msg } = this._errFor('feedback', err);
          $('fbErr').querySelector('.msg').textContent = msg; $('fbErr').hidden = false;
          lbl.textContent = 'Send feedback'; $('fbSend').disabled = false; $('fbSend').removeAttribute('aria-busy');
        } finally {
          fbBusy = false;
          if ($('fbDone').hidden) { lbl.textContent = 'Send feedback'; $('fbSend').disabled = false; $('fbSend').removeAttribute('aria-busy'); }
        }
      });

      /* ── enrolment-check ticket dialog (§2.9 "Ask us to check") — single-purpose:
         one optional note → a Student-Information ticket. Reuses the frozen submitTicket. ── */
      const tkDlg = $('tkDlg');
      let tkDlgBusy = false;
      const resetTkDlg = () => {
        $('tkDlgNote').value = ''; $('tkDlgErr').hidden = true;
        $('tkDlgBody').hidden = false; $('tkDlgDone').hidden = true;
        const l = $('tkDlgSend').querySelector('.lbl'); l.textContent = 'Send'; $('tkDlgSend').disabled = false; $('tkDlgSend').removeAttribute('aria-busy');
      };
      // P3-K 同款(理由见 fbDlg open 侧那条疤):err 在屏 = 上次提交还没了结,重开不许清掉已输入的长文。
      this._openEnrolmentCheck = () => { if ($('tkDlgErr').hidden) resetTkDlg(); if (!tkDlg.open) tkDlg.showModal(); };
      $('tkDlgX').addEventListener('click', () => tkDlg.close('cancel'));
      $('tkDlgCancel').addEventListener('click', () => tkDlg.close('cancel'));
      $('tkDlgDoneBtn').addEventListener('click', () => tkDlg.close('ok'));
      tkDlg.addEventListener('click', (e) => { if (e.target === tkDlg) tkDlg.close('cancel'); });
      tkDlg.addEventListener('close', () => { if ($('tkDlgErr').hidden) resetTkDlg(); });   // P3-K 同款:错误在屏就不清输入
      $('tkDlgSend').addEventListener('click', async () => {
        if (tkDlgBusy) return;
        $('tkDlgErr').hidden = true;
        if (navigator.onLine === false) {
          $('tkDlgErr').querySelector('.msg').textContent = MSG.offline; $('tkDlgErr').hidden = false; return;
        }
        const note = $('tkDlgNote').value.trim().slice(0, 2000);
        const payload = {
          category: 'account',                          // → 'Student Information' via the host adapter
          subject: 'Please check my enrolment',
          detail: note || 'Please check my enrolment — my account isn’t linked to a timetable yet.',
        };
        tkDlgBusy = true;
        const l = $('tkDlgSend').querySelector('.lbl'); l.textContent = 'Sending…'; $('tkDlgSend').disabled = true; $('tkDlgSend').setAttribute('aria-busy', 'true');
        try {
          const d = await this._api.submitTicket(payload);
          $('tkDlgRcpt').textContent = (d && d.receiptId) || '';
          const t = normTicket(d && d.ticket); if (t) { this._tickets.unshift(t); this._renderTickets(); }
          $('tkDlgBody').hidden = true; $('tkDlgDone').hidden = false;
        } catch (err) {
          const { msg } = this._errFor('ticket', err);
          $('tkDlgErr').querySelector('.msg').textContent = msg; $('tkDlgErr').hidden = false;
          l.textContent = 'Send'; $('tkDlgSend').disabled = false; $('tkDlgSend').removeAttribute('aria-busy');
        } finally {
          tkDlgBusy = false;
          if ($('tkDlgDone').hidden) { l.textContent = 'Send'; $('tkDlgSend').disabled = false; $('tkDlgSend').removeAttribute('aria-busy'); }
        }
      });
  },
};
