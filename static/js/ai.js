/* ═══════════════════════════════════════════════════════════════
   ai.js — Modern AI Data Copilot Chat Interface
   Industry-standard chat UI: message history, prompt starters,
   actionable follow-up chips, context pills, and auto-expanding composer.
   Zero emojis, White Mode, itshover-style motion icons.
   ═══════════════════════════════════════════════════════════════ */

const AI = {
  has: false,
  on: false,
  busy: false,
  messages: [], // Array of { role: "user" | "assistant", text: string, actions?: Array, time: string }
};

function renderAI(v, AL) {
  const container = $("#tabContent");
  if (!container || st.activeTab !== "ai") return;

  const { M, C } = memory(v, AL);
  st.C = C;

  /* If chat history is empty, populate initial welcome state */
  const isEmpty = AI.messages.length === 0;

  let messagesHtml = "";
  if (isEmpty) {
    messagesHtml = `
      <div class="chat-empty-state">
        <div class="chat-avatar-icon" style="width:48px;height:48px;margin-bottom:12px">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h3.5l2.5-6 4 13 3-9 2.5 5 2-3H22"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>
        </div>
        <h3 style="margin:0 0 6px">Dataset Doctor Intelligence &amp; Diagnostics</h3>
        <p class="mut sm2" style="max-width:480px;margin:0 auto">
          Context-aware guidance on data quality, schema integrity, and baseline predictive lift.
        </p>

        <div class="chat-starters-grid">
          <button class="chat-starter-card" data-act="promptstarter"
                  data-prompt="Provide a comprehensive health summary of this dataset, highlighting critical missing values, distribution anomalies, and recommended preparation steps.">
            <b>Data Health Overview</b><br>
            <span class="mut sm2">Analyze critical missingness, severe skew &amp; anomalies</span>
          </button>
          <button class="chat-starter-card" data-act="promptstarter"
                  data-prompt="Based on our current data profile and baseline lift, which specific transformation should we test next to maximize model accuracy?">
            <b>Highest Lift Recommendation</b><br>
            <span class="mut sm2">Determine highest-impact cleaning step based on evidence</span>
          </button>
          <button class="chat-starter-card" data-act="promptstarter"
                  data-prompt="Examine all columns for potential target leakage, unique identifier traps, or high-cardinality noise that could mislead machine learning models.">
            <b>Feature Leakage &amp; ID Audit</b><br>
            <span class="mut sm2">Detect target leakage, spurious signals or ID traps</span>
          </button>
          <button class="chat-starter-card" data-act="promptstarter"
                  data-prompt="What is the most statistically sound strategy for handling the skewed distributions and IQR outliers detected in this dataset?">
            <b>Distribution &amp; Outlier Strategy</b><br>
            <span class="mut sm2">Actionable guidance on handling skew, bounds &amp; outliers</span>
          </button>
        </div>
      </div>`;
  } else {
    messagesHtml = AI.messages
      .map((msg) => {
        const isUser = msg.role === "user";
        const actionsHtml =
          msg.actions && msg.actions.length
            ? `<div class="chat-action-chips">
                 ${msg.actions
                   .map(
                     (act) =>
                       `<button class="chat-action-chip" data-act="run"
                                data-a="${esc(act.a)}" data-p="${esc(JSON.stringify(act.p || {}))}">
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                          ${esc(act.l)}
                        </button>`,
                   )
                   .join("")}
               </div>`
            : "";

        return `
          <div class="chat-message ${isUser ? "user" : "assistant"}">
            ${
              !isUser
                ? `<div class="chat-avatar-icon" style="width:30px;height:30px;flex-shrink:0">
                     <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h3.5l2.5-6 4 13 3-9 2.5 5 2-3H22"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>
                   </div>`
                : ""
            }
            <div class="chat-bubble">
              <div>${msg.text}</div>
              ${actionsHtml}
              <div class="mut sm2" style="font-size:10px;margin-top:4px;opacity:0.75;text-align:${isUser ? "right" : "left"}">${esc(msg.time)}</div>
            </div>
          </div>`;
      })
      .join("");
  }

  if (AI.busy) {
    messagesHtml += `
      <div class="chat-message assistant">
        <div class="chat-avatar-icon" style="width:30px;height:30px;flex-shrink:0">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h3.5l2.5-6 4 13 3-9 2.5 5 2-3H22"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>
        </div>
        <div class="chat-bubble" style="display:flex;align-items:center;gap:8px">
          <div class="chart-spinner" style="width:18px;height:18px;border-width:2px"></div>
          <span class="sm2 mut">Evaluating dataset distributions, model lift &amp; candidate transformations…</span>
        </div>
      </div>`;
  }

  container.innerHTML = `
    <div class="chat-wrapper">
      <!-- Chat Header -->
      <div class="chat-header">
        <div class="chat-title-group">
          <div class="chat-avatar-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h3.5l2.5-6 4 13 3-9 2.5 5 2-3H22"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>
          </div>
          <div>
            <div style="font-weight:700;font-size:14px">
              Dataset Doctor Intelligence
            </div>
          </div>
        </div>

        <div>
          ${
            !isEmpty
              ? `<button class="btn sm icon-hover-spin" data-act="clearchat">
                   <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><path d="M3 3v5h5"></path></svg>
                   Clear Thread
                 </button>`
              : ""
          }
        </div>
      </div>

      <!-- Messages Thread View -->
      <div class="chat-thread-container" id="chatThread">
        ${messagesHtml}
      </div>

      <!-- Composer Input -->
      <div class="chat-composer-box">
        <div class="chat-composer-inner">
          <textarea id="chatInput" class="chat-textarea"
                    placeholder="Ask a question about anomalies, score changes, or transformations… (Enter to send, Shift+Enter for new line)"
                    rows="2"></textarea>
          <div class="chat-composer-toolbar">
            <div class="chat-context-pill">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
              <span>@Dataset: <b>${esc(st.file)}</b> (v${v.id} &middot; ${v.p.n.toLocaleString()} rows &middot; ${v.p.cols.length} cols)</span>
            </div>
            <button class="btn p sm icon-hover-bounce" id="btnSendChat" data-act="sendchat"
                    ${AI.busy ? "disabled" : ""}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
              Send
            </button>
          </div>
        </div>
      </div>
    </div>`;

  /* Auto-scroll to bottom of thread */
  const thread = $("#chatThread");
  if (thread) {
    thread.scrollTop = thread.scrollHeight;
  }
}

async function sendChatQuery(customPrompt = null) {
  const v  = D();
  if (!v) return;

  const input = $("#chatInput");
  const prompt = (customPrompt || (input ? input.value : "")).trim();
  if (!prompt) return;

  if (input) input.value = "";

  const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  /* Add user message to history */
  AI.messages.push({
    role: "user",
    text: esc(prompt),
    time: timeStr,
  });

  AI.busy = true;
  renderAI(v, st.AL);

  const AL = st.AL;
  const { C } = memory(v, AL);

  const ctx = {
    mode:    st.mode,
    target:  st.mode === "ml" ? st.target : "",
    rows:    v.p.n,
    cols:    v.p.cols.slice(0, 60).map((c) => ({
      name: c.name, type: c.type,
      missing_pct: +c.mp.toFixed(1), unique: c.u,
    })),
    history: pathTo(v).map((u) => ({
      step: u.id, action: u.label,
      rows: u.p.n, missing: u.p.mc,
      lift: u.score ? +lift(u.score).toFixed(3) : null,
    })),
    findings:   AL.slice(0, 10).map((a) => a.title),
    candidates: C.map((c, i) => ({ id: "c" + i, title: c.t, why: c.w })),
  };

  try {
    const r = await fetch("/api/suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: prompt, context: ctx }),
    });
    const j = await r.json();

    let ansText = "";
    let actions = [];

    if (r.ok && j.answer) {
      ansText = esc(j.answer);
      if (j.caveat) {
        ansText += `<br><span class="mut sm2" style="display:block;margin-top:6px"><em>Caveat:</em> ${esc(j.caveat)}</span>`;
      }
      if (j.pick && st.C) {
        const pkIdx = +String(j.pick).slice(1);
        const pk = st.C[pkIdx];
        if (pk && pk.fix) {
          actions.push({ l: `Execute: ${pk.t}`, a: pk.fix.a, p: pk.fix.p });
        }
      }
    } else {
      /* Fallback to rule-based memory */
      const topFinding = AL.find((a) => a.fix.length);
      ansText = j.error
        ? `Note: ${esc(j.error)}<br><br><b>Rule-based Recommendation:</b> `
        : `<b>Diagnostic Recommendation:</b> `;

      if (topFinding) {
        ansText += `Top priority is <b>${esc(topFinding.title)}</b>. ${esc(topFinding.detail)}`;
        actions.push({ l: topFinding.fix[0].l, a: topFinding.fix[0].a, p: topFinding.fix[0].p });
      } else {
        ansText += "No severe data quality flags are currently active. You may proceed to predictive modeling or explore distributions in Visualization Studio.";
      }
    }

    AI.messages.push({
      role: "assistant",
      text: ansText,
      actions: actions,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
  } catch (e) {
    AI.messages.push({
      role: "assistant",
      text: "Unable to reach the copilot service right now. Please verify backend connection.",
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
  }

  AI.busy = false;
  renderAI(v, st.AL);
}
