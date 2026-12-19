/* ============================================================
   军师AI · 恋爱闯关  —  交互逻辑
   状态机 + 消息渲染 + 意图识别(加权打分) + 态度计分 + 收藏/历史/报告
   ============================================================ */

/* ---------- 全局状态 ---------- */
const state = {
  persona: 'general',
  phase: 'stage',        // stage | tactic | battle | done
  stage: null,
  tactic: null,
  score: 0,
  combo: 0,
  battleRounds: 0,
  favorites: [],         // { text, why, stage, tactic, ts }
  history: [],           // { stage, tactic, score, rounds, ts, moves }
  currentMoves: [],      // 本局军师给过的话术
  intentLog: [],         // 本局每次识别结果 { id, label, intensity, delta }
  lastIntent: null,
  lastDelta: 0,
  repeatStreak: 0,
  context: '',           // 用户填写的情况/对方说过的话
  aiLog: [],             // 大模型模式下最近的过招记录（用于上下文）
  aiBusy: false,
  toastTimer: null
};

/* ---------- 各人设的「说话框架」 ---------- */
const UI_VOICE = {
  general: {
    openingLead: (s, t) => `好，<strong>${s.name} × ${t.name}</strong>，我给你第一招。`,
    idea: '<strong>思路：</strong>',
    say: '可以这么说：',
    afterOpening: '先发出去试试。<strong>然后把对方回你的原话贴过来</strong>——我帮你解读她的意思，再给你下一招。',
    afterResponse: '继续把对方的回复贴过来，我帮你接着拆。聊到满意时，点右上角「生成报告」收尾。',
    analyzeLead: '<strong>解读：</strong>'
  },
  sweetie: {
    openingLead: (s, t) => `来，宝～ <strong>${s.name} × ${t.name}</strong>，姐给你支第一招呀。`,
    idea: '<strong>姐的思路是：</strong>',
    say: '可以这么跟她说：',
    afterOpening: '先发出去试试看嘛～ <strong>然后把对方回你的原话贴过来</strong>，姐帮你琢磨她的心思，再给你下一招。',
    afterResponse: '继续把对方回你的话贴给姐，姐接着帮你拆～ 聊到满意时，点右上角「生成报告」收个尾就好啦。',
    analyzeLead: '<strong>姐帮你品品：</strong>'
  },
  blunt: {
    openingLead: (s, t) => `<strong>${s.name} × ${t.name}</strong>。第一招，直接说。`,
    idea: '<strong>思路：</strong>',
    say: '这么说：',
    afterOpening: '发出去。<strong>对方回了什么，原话贴进来</strong>，我接着给招。',
    afterResponse: '继续贴。聊够了就点右上角「生成报告」。',
    analyzeLead: '<strong>解读：</strong>'
  }
};
function voice() { return UI_VOICE[state.persona] || UI_VOICE.general; }

/* ---------- DOM 引用 ---------- */
const $ = (id) => document.getElementById(id);
const dom = {
  messages: $('messages'), chatScroll: $('chatScroll'),
  inputDock: $('inputDock'), input: $('userInput'), sendBtn: $('sendBtn'),
  inputHint: $('inputHint'), quickReplies: $('quickReplies'),
  progressList: $('progressList'), scoreNum: $('scoreNum'),
  scoreBarFill: $('scoreBarFill'), titleBadge: $('titleBadge'), comboLine: $('comboLine'),
  favCount: $('favCount'), historyCount: $('historyCount'),
  mentorAvatar: $('mentorAvatar'), mentorName: $('mentorName'), mentorTag: $('mentorTag'),
  personaSelect: $('personaSelect'), personaSelectIco: $('personaSelectIco'), modalBackdrop: $('modalBackdrop'),
  modalTitle: $('modalTitle'), modalBody: $('modalBody'), modalClose: $('modalClose'),
  aiChip: $('aiChip'), aiChipText: $('aiChipText'), toast: $('toast')
};

/* ---------- 初始化 ---------- */
function init() {
  // 初始强制隐藏弹窗与提示条，避免 CSS 优先级导致首屏残留
  dom.modalBackdrop.hidden = true;
  dom.modalBackdrop.style.display = 'none';
  dom.toast.hidden = true;
  dom.toast.style.display = 'none';
  loadStorage();
  document.querySelectorAll('[data-icon]').forEach(el => {
    if (!el.innerHTML.trim()) el.innerHTML = uiIcon(el.dataset.icon);
  });
  renderPersona();
  updateAIStatus();
  updateSidebar();
  bindEvents();
  startGame(true);
}

function bindEvents() {
  $('newGameBtn').addEventListener('click', () => { if (confirm('确定放弃当前局面，开启新的一局吗？')) startGame(); });
  dom.sendBtn.addEventListener('click', sendMessage);
  dom.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });
  dom.input.addEventListener('input', () => {
    dom.input.style.height = 'auto';
    dom.input.style.height = Math.min(dom.input.scrollHeight, 120) + 'px';
  });
  dom.personaSelect.addEventListener('change', (e) => switchPersona(e.target.value));
  $('simulateBtn').addEventListener('click', simulateReply);
  $('reportBtn').addEventListener('click', generateReport);
  if (dom.aiChip) dom.aiChip.addEventListener('click', openAISettings);
  dom.modalClose.addEventListener('click', closeModal);
  dom.modalBackdrop.addEventListener('click', (e) => { if (e.target === dom.modalBackdrop) closeModal(); });
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.addEventListener('click', () => openTool(btn.dataset.tool));
  });
  // 移动端侧栏开关（点军师头像）
  document.querySelector('.mentor-info').addEventListener('click', () => {
    if (window.innerWidth <= 860) $('sidebar').classList.toggle('open');
  });
}

function loadStorage() {
  try {
    state.favorites = JSON.parse(localStorage.getItem('js_favorites') || '[]');
    state.history = JSON.parse(localStorage.getItem('js_history') || '[]');
  } catch (e) { state.favorites = []; state.history = []; }
}
function saveStorage() {
  localStorage.setItem('js_favorites', JSON.stringify(state.favorites));
  localStorage.setItem('js_history', JSON.stringify(state.history));
}

/* ---------- 开局 ---------- */
function startGame(first = false) {
  state.phase = 'stage';
  state.stage = null; state.tactic = null;
  state.score = 0; state.combo = 0; state.battleRounds = 0;
  state.currentMoves = []; state.intentLog = []; state.lastIntent = null; state.lastDelta = 0; state.repeatStreak = 0;
  state.context = ''; state.aiLog = []; state.aiBusy = false;
  dom.messages.innerHTML = '';
  dom.quickReplies.innerHTML = '';
  setInputMode('off');

  const p = PERSONAS[state.persona];
  addSystem('新的一局开始 · 军师已就位');
  addMentor(`${p.hello}<br><br>先告诉我：<strong>你们现在处在哪个阶段？</strong>`);
  addChoices(
    '第一关 · 选择你们当前的关系阶段',
    STAGES.map(s => ({ id: s.id, icon: STAGE_ICONS[s.id] || 'leaf', name: s.name, desc: s.desc, value: s.id })),
    'stage', 1
  );
  updateSidebar();
  if (!first) scrollToBottom();
}

/* ---------- 消息渲染 ---------- */
function addMentor(html) {
  const p = PERSONAS[state.persona];
  const row = document.createElement('div');
  row.className = 'msg mentor';
  row.innerHTML = `
    <div class="msg-avatar persona-glyph--${state.persona}">${uiIcon(PERSONA_ICONS[state.persona] || 'fan')}</div>
    <div class="msg-content">
      <div class="msg-label">${p.name}</div>
      <div class="bubble">${html}</div>
    </div>`;
  dom.messages.appendChild(row);
  scrollToBottom();
}
function addUser(text) {
  const row = document.createElement('div');
  row.className = 'msg user';
  row.innerHTML = `
    <div class="msg-avatar msg-avatar--user">${uiIcon('user')}</div>
    <div class="msg-content">
      <div class="msg-label">我</div>
      <div class="bubble">${escapeHtml(text)}</div>
    </div>`;
  dom.messages.appendChild(row);
  scrollToBottom();
}
function addSystem(text) {
  const row = document.createElement('div');
  row.className = 'msg-system';
  row.innerHTML = `<span>${text}</span>`;
  dom.messages.appendChild(row);
}

function addChoices(title, options, type, cols = 1) {
  const wrap = document.createElement('div');
  wrap.className = 'choice-wrap';
  wrap.innerHTML = `<div class="choice-title">${title}</div>`;
  const grid = document.createElement('div');
  grid.className = `choice-grid cols-${cols}`;
  options.forEach(opt => {
    const card = document.createElement('button');
    card.className = 'choice-card';
    const tag = opt.tag ? `<span class="choice-tag">${opt.tag}</span>` : '';
    const budget = opt.budget ? `<small style="color:var(--accent-gold);margin-top:3px">${opt.budget}</small>` : '';
    card.innerHTML = `
      <span class="choice-ico">${uiIcon(opt.icon || 'spark')}</span>
      <span class="choice-body"><strong>${opt.name}</strong><small>${opt.desc||''}</small>${budget}</span>
      ${tag}<span class="choice-arrow">→</span>`;
    card.addEventListener('click', () => onChoice(type, opt.value, card, grid));
    grid.appendChild(card);
  });
  wrap.appendChild(grid);
  dom.messages.appendChild(wrap);
  scrollToBottom();
}

/* ---------- 选项处理 ---------- */
function onChoice(type, value, card, grid) {
  Array.from(grid.children).forEach(c => c.classList.remove('selected'));
  card.classList.add('selected');

  if (type === 'stage') {
    state.stage = value;
    const s = STAGES.find(x => x.id === value);
    addUser(`我现在在「${s.name}」：${s.desc}`);
    addSystem(`第一关完成 · 进入第二关`);
    setTimeout(() => {
      addMentor(`明白了，你们在<strong>${s.name}</strong>。这个阶段的目标是「${s.goal}」。<br><br>接下来，你想走哪条<strong>打法路线</strong>？不同打法的投入和风格不一样，选一条最适合你的。`);
      addChoices('第二关 · 选择你的打法路线',
        TACTICS.map(t => ({ id: t.id, icon: TACTIC_ICONS[t.id] || 'crown', name: t.name, desc: t.desc, budget: t.budget, tag: t.tag, value: t.id })),
        'tactic', 2);
      state.phase = 'tactic'; updateSidebar();
    }, 320);
  }

  if (type === 'tactic') {
    state.tactic = value;
    const t = TACTICS.find(x => x.id === value);
    addUser(`我选「${t.name}」`);
    addSystem('第二关完成 · 进入实战准备');
    setTimeout(() => {
      state.phase = 'context';
      addMentor(`第二关定了：<strong>${t.name}</strong>。<br><br>先别急着出招——把<strong>对方最近说的原话</strong>，或者你们<strong>现在卡住的问题</strong>告诉我，我按你的具体情况给第一招。`);
      addSystem('实战准备 · 先说说情况，军师才好对症下药');
      setInputMode('context');
      updateSidebar();
    }, 320);
  }
}

/* ---------- 取「当前人设」的话术 ---------- */
function getOpening(key) {
  const base = OPENINGS.general[key] || OPENINGS.general['pursue_perfect'];
  const cur = (OPENINGS[state.persona] || {})[key] || {};
  const detail = ((typeof OPENING_BASE_DETAIL !== 'undefined' && OPENING_BASE_DETAIL[state.persona]) || {})[key] || {};
  const extra = ((typeof OPENING_EXTRA_LINES !== 'undefined' && OPENING_EXTRA_LINES[state.persona]) || {})[key] || [];
  const pool = [cur.line || base.line].concat(extra).filter(Boolean);
  const line = pool[Math.floor(Math.random() * pool.length)] || base.line;
  return {
    action: cur.action || detail.action || base.action,
    why: cur.why || detail.why || base.why,
    line
  };
}
function getResponse(intentId, tacticId) {
  const p = state.persona;
  const baseIntent = RESPONSES.general[intentId];
  const base = baseIntent ? (baseIntent[tacticId] || baseIntent['perfect'] || baseIntent['thrifty'] || {}) : {};
  const curSet = RESPONSES[p] || RESPONSES.general;
  const curIntent = curSet[intentId] || {};
  const cur = curIntent[tacticId] || {};

  const candidates = [];
  const pushExtra = (arr) => (arr || []).forEach(x => {
    if (x && x.line) candidates.push({
      read: x.read || cur.read || base.read || '',
      line: x.line,
      why: x.why || cur.why || base.why || ''
    });
  });

  // 当前人设的基础话术（8 个原意图有完整基础 + 人设覆写）
  if (base.line || cur.line) {
    candidates.push({
      read: cur.read || base.read || '',
      line: cur.line || base.line || '',
      why: cur.why || base.why || ''
    });
  }

  // 8 个原意图的扩充包：每人设一份
  const extraMap = {
    general: (typeof RESPONSE_EXTRAS_GENERAL !== 'undefined') ? RESPONSE_EXTRAS_GENERAL : null,
    sweetie: (typeof RESPONSE_EXTRAS_SWEETIE !== 'undefined') ? RESPONSE_EXTRAS_SWEETIE : null,
    blunt: (typeof RESPONSE_EXTRAS_BLUNT !== 'undefined') ? RESPONSE_EXTRAS_BLUNT : null
  }[p];
  if (extraMap && extraMap[intentId]) pushExtra(extraMap[intentId][tacticId]);

  // 10 个新意图的扩充包
  [typeof RESPONSE_EXTRAS_INTENTS_A !== 'undefined' ? RESPONSE_EXTRAS_INTENTS_A : null,
   typeof RESPONSE_EXTRAS_INTENTS_B !== 'undefined' ? RESPONSE_EXTRAS_INTENTS_B : null
  ].forEach(pack => {
    if (pack && pack[intentId] && pack[intentId][p]) pushExtra(pack[intentId][p][tacticId]);
  });

  if (candidates.length) return candidates[Math.floor(Math.random() * candidates.length)];

  const fb = RESPONSES.general.neutral['perfect'];
  return { read: fb.read, line: fb.line, why: fb.why };
}

/* ---------- 场景开场话术 ---------- */
function openScenePicker() {
  const cards = SCENE_META.map((s, i) => `
    <button class="scene-btn" data-scene="${s.id}">
      <span class="scene-num">${String(i + 1).padStart(2, '0')}</span>
      <span class="scene-info"><strong>${s.name}</strong><small>${s.desc}</small></span>
    </button>`).join('');
  openModal('场景开场话术', `
    <div class="scene-tip">选一个你现在的处境，军师按当前人设给你 3 条可以直接发的话。</div>
    <div class="scene-grid">${cards}</div>`);
  dom.modalBody.querySelectorAll('.scene-btn').forEach(b => {
    b.addEventListener('click', () => {
      closeModal();
      deliverScene(b.dataset.scene);
    });
  });
}

function deliverScene(sceneId) {
  const meta = SCENE_META.find(x => x.id === sceneId);
  const p = state.persona;
  const lines = ((typeof SCENE_OPENINGS !== 'undefined' && SCENE_OPENINGS[p] && SCENE_OPENINGS[p][sceneId]) || []).filter(Boolean);
  if (!meta || !lines.length) { toast('这个场景的备选话术还在路上'); return; }
  const s = STAGES.find(x => x.id === state.stage);
  const t = TACTICS.find(x => x.id === state.tactic);
  const v = voice();
  addMentor(`${v.idea}当前场景是「${meta.name}」——${meta.desc}。下面三句都能直接发，挑一句最像你会说的：`);
  lines.slice(0, 3).forEach((line, i) => {
    addMoveCard(line, `场景开场 · ${meta.name}。先判断你们当下的关系温度，再按她的实际反应接下一招。`, `场景 ${i + 1}`, s ? s.name : '场景开场', t ? t.name : '未选打法');
  });
}

/* ---------- 开场建议 ---------- */
function deliverOpening() {
  const s = STAGES.find(x => x.id === state.stage);
  const t = TACTICS.find(x => x.id === state.tactic);
  const o = getOpening(`${state.stage}_${state.tactic}`);
  const v = voice();

  addMentor(`${v.openingLead(s, t)}<br><br>${v.idea}${o.action}<br><br>${v.say}`);
  addMoveCard(o.line, o.why, '开场', s.name, t.name);
  addMentor(v.afterOpening);
}

/* ---------- 话术卡片 ---------- */
function addMoveCard(line, why, label, stageName, tacticName) {
  const idx = state.currentMoves.length;
  const card = document.createElement('div');
  card.className = 'move-card';
  card.innerHTML = `
    <div class="move-head">${uiIcon('spark')} ${label} · 军师的话术</div>
    <div class="move-text">${escapeHtml(line)}</div>
    <div class="move-why"><strong>为什么这么说：</strong>${escapeHtml(why)}</div>
    <div class="move-foot">
      <button class="fav-btn" data-idx="${idx}">☆ 收藏这句</button>
    </div>`;
  dom.messages.appendChild(card);
  const btn = card.querySelector('.fav-btn');
  btn.addEventListener('click', () => {
    const move = state.currentMoves[idx];
    if (!move) return;
    state.favorites.unshift({ text: move.line, why: move.why, stage: stageName, tactic: tacticName, ts: Date.now() });
    saveStorage();
    btn.classList.add('faved'); btn.textContent = '★ 已收藏';
    updateSidebar();
    toast('已加入话术速查本');
  });
  state.currentMoves.push({ line, why, label, stage: stageName, tactic: tacticName });
  scrollToBottom();
}

/* ---------- 输入区模式：off / context(实战准备) / battle(实战) ---------- */
function setInputMode(mode) {
  const on = mode !== 'off';
  dom.input.disabled = !on;
  dom.sendBtn.disabled = !on;
  dom.quickReplies.innerHTML = '';

  if (mode === 'context') {
    dom.inputHint.textContent = '先说说情况，军师才好对症下药 →';
    dom.input.placeholder = '把对方最近说的原话，或你们遇到的问题写在这里…';
    const chips = [
      ['她说：最近有点累，不太想出去'],
      ['我们冷战三天了，她一直不回我'],
      ['她说：你人挺好的，但我们不太合适'],
      ['她问：你是不是对每个女生都这样'],
      ['场景开场话术（12 个场景）', '__scene__'],
      ['跳过，直接给我开场招', '__skip__']
    ];
    chips.forEach(([label, val]) => {
      const b = document.createElement('button');
      b.className = 'quick-chip'; b.textContent = label;
      b.addEventListener('click', () => {
        if (val === '__scene__') {
          openScenePicker();
          return;
        }
        if (val === '__skip__') {
          addSystem('跳过情况描述 · 直接出招');
          beginBattle('');
          return;
        }
        dom.input.value = label; dom.input.dispatchEvent(new Event('input')); dom.input.focus();
      });
      dom.quickReplies.appendChild(b);
    });
  } else if (mode === 'battle') {
    dom.inputHint.textContent = '把对方刚回你的话，原样贴进来 →';
    dom.input.placeholder = '例如：对方回了一句「哦，那随便吧」……';
    const chips = ['对方很冷淡','对方很热情','对方在反问','对方拒绝了','对方生气了','对方在忙','对方道歉了','对方吃醋了','对方夸你了','对方提分手','对方已读不回'];
    const map = { '对方很冷淡':'哦，随便吧','对方很热情':'好呀好呀！','对方在反问':'你是什么意思？','对方拒绝了':'算了吧，不合适','对方生气了':'你怎么又这样','对方在忙':'我现在在忙，晚点说','对方道歉了':'对不起，刚才是我说得不对，别生气了好不好','对方吃醋了':'刚那个女生是谁呀，我有点吃醋了','对方夸你了':'你今天真好看，眼光真好','对方提分手':'我想了很久，我们还是分开吧','对方已读不回':'已读不回……最近有点累，想静一静' };
    chips.forEach(c => {
      const b = document.createElement('button');
      b.className = 'quick-chip'; b.textContent = c;
      b.addEventListener('click', () => {
        dom.input.value = map[c]; dom.input.dispatchEvent(new Event('input')); dom.input.focus();
      });
      dom.quickReplies.appendChild(b);
    });
  } else {
    dom.inputHint.textContent = '请先完成上面的关卡选择';
    dom.input.placeholder = '输入框将在实战准备时开启';
  }
}

/* ---------- 加载气泡（等待大模型时） ---------- */
function addTyping() {
  const p = PERSONAS[state.persona];
  const row = document.createElement('div');
  row.className = 'msg mentor typing-row';
  row.innerHTML = `
    <div class="msg-avatar persona-glyph--${state.persona}">${uiIcon(PERSONA_ICONS[state.persona] || 'fan')}</div>
    <div class="msg-content">
      <div class="msg-label">${p.name}</div>
      <div class="bubble typing"><span></span><span></span><span></span><em>正在想怎么回你…</em></div>
    </div>`;
  dom.messages.appendChild(row);
  scrollToBottom();
  return row;
}
function setInputBusy(busy) {
  state.aiBusy = busy;
  dom.input.disabled = busy;
  dom.sendBtn.disabled = busy;
}
function intentMeta(id) {
  if (id === 'neutral') return { id: 'neutral', label: '中性', short: '中性', emoji: '💬', valence: 0 };
  return INTENT_RULES.find(r => r.id === id) || { id: 'neutral', label: '中性', short: '中性', emoji: '💬', valence: 0 };
}
function clampIntensity(v) {
  const n = Math.round(Number(v));
  return Math.min(3, Math.max(1, isFinite(n) ? n : 2));
}
function normalizeIntent(raw, text) {
  const s = String(raw || '').toLowerCase().trim();
  const rawStr = String(raw || '');
  if (s === 'neutral' || rawStr.includes('中性')) return 'neutral';
  for (const r of INTENT_RULES) {
    if (s === r.id || rawStr.includes(r.label) || rawStr.includes(r.short)) return r.id;
  }
  return detectIntent(text).id;
}
function shortErr(e) {
  if (!e) return '未知错误';
  if (e.name === 'AbortError') return '请求超时';
  const m = String(e.message || e).replace(/\s+/g, ' ').trim();
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) {
    return '网络请求失败，可能是跨域(CORS)被拦截或网络不通';
  }
  return m.length > 70 ? m.slice(0, 70) + '…' : m;
}

/* ---------- 实战准备完成 → 开始第一招（支持大模型 / 本地） ---------- */
async function beginBattle(contextText) {
  state.context = contextText || '';
  state.phase = 'opening-wait';
  setInputMode('off');
  setInputBusy(true);

  const s = STAGES.find(x => x.id === state.stage);
  const t = TACTICS.find(x => x.id === state.tactic);
  const v = voice();
  let aiObj = null;
  let typing = null;

  if (aiEnabled()) {
    typing = addTyping();
    let gotRaw = false;
    try {
      const content = await callAI(buildOpeningMessages({
        personaId: state.persona, stageId: state.stage, tacticId: state.tactic, context: state.context
      }));
      gotRaw = true;
      aiObj = parseAIJson(content);
    } catch (e) {
      addSystem(`大模型调用失败（${shortErr(e)}），已自动改用本地规则引擎。`);
    }
    if (typing) typing.remove();
    if (gotRaw && !(aiObj && aiObj.line)) addSystem('大模型返回格式异常，已自动改用本地规则引擎。');
  }

  if (aiObj && aiObj.line) {
    addMentor(`${v.openingLead(s, t)}<br><br>${v.idea}${escapeHtml(aiObj.read || aiObj.action || '')}<br><br>${v.say}`);
    addMoveCard(aiObj.line, aiObj.why || '先给你一个容易接话的开场，别急着推进关系。', '开场', s.name, t.name);
    addMentor(v.afterOpening);
  } else {
    deliverOpening();
  }

  state.phase = 'battle';
  setInputBusy(false);
  setInputMode('battle');
  addSystem('实战关 · 把对方回你的话贴进来，军师继续出招');
  updateSidebar();
}

/* ============================================================
   意图识别（加权打分版）
   - 每个意图按「最长命中词长度 × 意图权重 + 命中数」打分
   - 得分最高者胜出 → 避免「好」误伤「好吧」这类单字冲突
   - 输出强度(1-3)、置信度、温度值 valence
   ============================================================ */
function detectIntent(text) {
  const t = String(text || '').trim();
  const low = t.toLowerCase();
  if (!t) return { id: 'neutral', label: '中性', short: '中性', emoji: '💬', valence: 0, intensity: 1, confidence: 0 };

  let best = null;
  for (const rule of INTENT_RULES) {
    let maxLen = 0, hits = 0;
    for (const kw of rule.keywords) {
      if (low.includes(kw)) {
        hits++;
        if (kw.length > maxLen) maxLen = kw.length;
      }
    }
    if (!hits) continue;
    const score = maxLen * rule.weight + hits * 0.4;
    if (!best || score > best.score) best = { rule, score, hits, maxLen };
  }

  // 没有任何关键词命中 → 用句式语气兜底
  if (!best) {
    if (/[?？]/.test(t)) {
      return { id: 'probe', label: '试探反问', short: '试探', emoji: '🤔', valence: 0.6, intensity: 2, confidence: 0.35 };
    }
    return { id: 'neutral', label: '中性', short: '中性', emoji: '💬', valence: 0, intensity: 1, confidence: 0.2 };
  }

  const rule = best.rule;
  // 强度：命中词数量 + 感叹号/问号 + 文本长度
  let intensity = 1;
  if (best.hits >= 2 || /[!！]/.test(t) || t.length >= 12) intensity = 2;
  if (best.hits >= 3 || /[!！]{2,}|[?？]{2,}/.test(t) || t.length >= 24) intensity = 3;
  intensity = Math.max(1, Math.min(3, intensity));

  return {
    id: rule.id, label: rule.label, short: rule.short, emoji: rule.emoji,
    valence: rule.valence, intensity,
    confidence: Math.min(0.97, 0.5 + best.score / 16)
  };
}

/* ============================================================
   得分：只看「对方的回应态度」，跟回合数无关
   delta = valence × base × 强度系数；正向有连击加成
   ============================================================ */
function scoreFor(det) {
  const factor = SCORE_RULES.intensityFactor[det.intensity] || 1;
  let delta;
  if (det.id === 'neutral') {
    delta = SCORE_RULES.neutralBonus;
    state.combo = 0;
  } else {
    delta = Math.round(det.valence * SCORE_RULES.base * factor);
    if (det.valence > 0) {
      state.combo = (state.combo || 0) + 1;
      if (state.combo >= 2) {
        delta += Math.min(SCORE_RULES.comboMax, SCORE_RULES.comboBonus * (state.combo - 1));
      }
    } else {
      state.combo = 0;
    }
  }
  return delta;
}

function applyScore(delta) {
  const before = state.score;
  state.score = Math.max(0, state.score + delta);
  state.lastDelta = state.score - before;
  updateSidebar();
  return state.lastDelta;
}

function intentBadge(det, delta) {
  const sign = delta > 0 ? `+${delta}` : (delta < 0 ? `−${Math.abs(delta)}` : '0');
  const cls = delta > 0 ? 'up' : (delta < 0 ? 'down' : 'flat');
  const dots = '●'.repeat(det.intensity) + '○'.repeat(3 - det.intensity);
  return `<div class="intent-row">
    <span class="intent-chip">${det.label}</span>
    <span class="intent-meter">强度 <i>${dots}</i></span>
    <span class="intent-delta ${cls}">军师值 ${sign}</span>
  </div>`;
}

/* ---------- 发送入口：按当前阶段分流 ---------- */
function sendMessage() {
  if (state.aiBusy) return;
  const text = dom.input.value.trim();
  if (!text) {
    toast(state.phase === 'context' ? '先写两句情况吧' : '先输入对方的回复吧');
    return;
  }
  dom.input.value = '';
  dom.input.style.height = 'auto';

  if (state.phase === 'context') {
    addUser(text);
    beginBattle(text);
    return;
  }
  if (state.phase !== 'battle') return;
  addUser(text);
  battleReply(text);
}

/* ---------- 实战：对方刚回了一句 → 识别 + 计分 + 出下一招 ---------- */
async function battleReply(text) {
  const t = TACTICS.find(x => x.id === state.tactic);
  const s = STAGES.find(x => x.id === state.stage);
  const v = voice();
  const wasAI = aiEnabled();

  let det = null, read = '', line = '', why = '';
  let aiRead = '', aiWhy = '';
  let fromAI = false;

  if (wasAI) {
    setInputBusy(true);
    const typing = addTyping();
    let gotRaw = false;
    try {
      const content = await callAI(buildReplyMessages({
        personaId: state.persona, stageId: state.stage, tacticId: state.tactic,
        context: state.context, log: state.aiLog, text: text
      }));
      gotRaw = true;
      const obj = parseAIJson(content);
      if (obj && obj.line) {
        const id = normalizeIntent(obj.intent, text);
        const rule = intentMeta(id);
        det = {
          id: rule.id, label: rule.label, short: rule.short, emoji: rule.emoji,
          valence: rule.valence || 0, intensity: clampIntensity(obj.intensity),
          confidence: 1, source: 'ai'
        };
        aiRead = String(obj.read || obj.action || '').trim();
        line = String(obj.line).trim();
        aiWhy = String(obj.why || '').trim();
        fromAI = true;
      }
    } catch (e) {
      addSystem(`大模型调用失败（${shortErr(e)}），本次已自动改用本地规则引擎。`);
    }
    typing.remove();
    if (gotRaw && !fromAI) addSystem('大模型返回格式异常，已自动改用本地规则引擎。');
  }

  // 本地规则引擎（未配置大模型 / 调用失败 / 解析失败时的回退）
  if (!det) {
    det = detectIntent(text);
    const resp = getResponse(det.id, state.tactic);
    const sameAsLast = state.lastIntent === det.id;
    state.repeatStreak = sameAsLast ? (state.repeatStreak || 0) + 1 : 1;
    const altSet = REPEAT_LINES[state.persona] || REPEAT_LINES.general;
    const useAlt = sameAsLast && state.repeatStreak % 2 === 0 && altSet[det.id];
    read = resp.read;
    line = useAlt ? altSet[det.id] : resp.line;
    why = useAlt
      ? '同一句话连说两遍会显得没话找话——换个更轻的说法，给她一个更容易接的台阶。'
      : resp.why;
  }

  state.lastIntent = det.id;
  const delta = scoreFor(det);
  applyScore(delta);
  state.battleRounds++;
  state.intentLog.push({ id: det.id, label: det.label, intensity: det.intensity, delta });
  if (fromAI) {
    state.aiLog.push({ user: text, line });
    if (state.aiLog.length > 6) state.aiLog.shift();
  }

  addMentor(intentBadge(det, delta) + `<br><br>${v.analyzeLead}${escapeHtml(fromAI ? aiRead : read)}`);
  addMentor(v.say);
  addMoveCard(line, fromAI ? aiWhy : why, `第 ${state.battleRounds} 招`, s.name, t.name);
  addMentor(v.afterResponse);

  setInputBusy(false);
  scrollToBottom();
}

/* ---------- 情景模拟：自动生成一条「对方回复」并直接投递 ---------- */
function simulateReply() {
  if (state.phase !== 'battle') { toast('请先进入实战关哦'); return; }
  const keys = Object.keys(SIMULATED_REPLIES);
  const key = keys[Math.floor(Math.random() * keys.length)];
  const pool = SIMULATED_REPLIES[key];
  const text = pool[Math.floor(Math.random() * pool.length)];
  addSystem('情景模拟 · 随机生成了一条对方的回复');
  dom.input.value = text;
  toast(`模拟对方：${text}`);
  sendMessage();
}

/* ---------- 侧栏 ---------- */
function currentTitle() {
  let t = SCORE_TITLES[0];
  for (const x of SCORE_TITLES) if (state.score >= x.min) t = x;
  return t;
}
function updateSidebar() {
  dom.scoreNum.textContent = state.score;
  dom.scoreBarFill.style.width = Math.min(state.score / 2, 100) + '%';
  const t = currentTitle();
  dom.titleBadge.innerHTML = `${uiIcon('spark')}<span>${t.title}</span>`;
  dom.favCount.textContent = state.favorites.length;
  dom.historyCount.textContent = state.history.length;
  if (dom.comboLine) {
    dom.comboLine.innerHTML = (state.combo >= 2) ? `${uiIcon('flame')}<span>连击 ×${state.combo} · 对方态度在升温</span>` : '';
  }

  const steps = { stage: 0, tactic: 1, context: 2, 'opening-wait': 2, battle: 2, done: 3 };
  const phaseIdx = steps[state.phase] ?? 0;
  const lis = dom.progressList.querySelectorAll('li');
  lis.forEach((li, i) => {
    li.classList.remove('active', 'done');
    if (i < phaseIdx) li.classList.add('done');
    else if (i === phaseIdx) li.classList.add('active');
  });
}
function renderPersona() {
  const p = PERSONAS[state.persona];
  dom.mentorAvatar.className = 'mentor-avatar persona-glyph--' + state.persona;
  dom.mentorAvatar.innerHTML = uiIcon(PERSONA_ICONS[state.persona] || 'fan');
  if (dom.personaSelectIco) {
    dom.personaSelectIco.className = 'persona-select-ico persona-glyph--' + state.persona;
    dom.personaSelectIco.innerHTML = uiIcon(PERSONA_ICONS[state.persona] || 'fan');
  }
  dom.mentorName.textContent = p.name;
  dom.mentorTag.textContent = p.tag;
  dom.personaSelect.value = state.persona;
}
function switchPersona(id) {
  state.persona = id;
  renderPersona();
  const p = PERSONAS[id];
  addSystem(`军师已切换为 ${p.name}`);
  addMentor(`${p.switchLine || p.hello}`);
  toast(`已切换到 ${p.name}`);
}

/* ---------- 诊断报告 ---------- */
function generateReport() {
  if (!state.stage || !state.tactic) { toast('先完成前两关，再生成报告哦'); return; }
  const s = STAGES.find(x => x.id === state.stage);
  const t = TACTICS.find(x => x.id === state.tactic);
  const p = PERSONAS[state.persona];
  const titleObj = currentTitle();
  const tips = REPORT_TIPS[state.stage] || [];
  const bestMove = state.currentMoves[state.currentMoves.length - 1];
  const log = state.intentLog || [];
  const warm = log.filter(x => x.delta > 0).length;
  const cool = log.filter(x => x.delta < 0).length;

  const html = `
    <div class="report-hero">
      <div class="r-emoji">${uiIcon('award')}</div>
      <div class="r-title">${titleObj.title} · 本局战报</div>
      <div class="r-sub">军师 ${p.name} · 军师AI 恋爱闯关 · ${new Date().toLocaleString('zh-CN')}</div>
    </div>
    <div class="report-grid">
      <div class="report-cell"><div class="rc-label">关系阶段</div><div class="rc-val">${uiIcon(STAGE_ICONS[s.id] || 'leaf')} ${s.name}</div></div>
      <div class="report-cell"><div class="rc-label">采用打法</div><div class="rc-val">${uiIcon(TACTIC_ICONS[t.id] || 'crown')} ${t.name}</div></div>
      <div class="report-cell"><div class="rc-label">实战回合</div><div class="rc-val">${state.battleRounds} 招</div></div>
      <div class="report-cell"><div class="rc-label">军师值</div><div class="rc-val">${state.score}</div></div>
    </div>
    <div class="report-note">对方回应走势：<strong>升温 ${warm} 次</strong> · 降温 ${cool} 次 · 共 ${log.length} 回合</div>
    <div class="report-section-title">${uiIcon('pin')} 军师的临别锦囊</div>
    <ul class="report-list">${tips.map(x=>`<li>${x}</li>`).join('')}</ul>
    ${bestMove ? `<div class="report-section-title">${uiIcon('chat')} 本局最后一招</div><div class="report-quote">${escapeHtml(bestMove.line)}</div>` : ''}
    <div class="help-note" style="margin-top:16px">本局已保存到「闯关历史」。军师的所有建议都建立在真诚、尊重、健康的关系观之上——话术是帮你更好地表达，而不是替代真心。</div>
    <div style="display:flex;gap:10px;margin-top:18px">
      <button class="send-btn" style="flex:1" onclick="closeModal();startGame()">开启新的一局</button>
      <button class="header-btn" style="flex:1" onclick="closeModal()">再聊聊</button>
    </div>`;

  // 存入历史
  state.history.unshift({
    stage: s.name, stageEmoji: s.emoji, tactic: t.name, tacticEmoji: t.emoji,
    persona: p.name, personaEmoji: p.emoji,
    score: state.score, rounds: state.battleRounds, ts: Date.now(),
    moves: state.currentMoves.map(m => m.line)
  });
  saveStorage();
  state.phase = 'done'; updateSidebar();
  openModal('本局诊断报告', html);
}

/* ---------- 工具箱弹窗 ---------- */
function openTool(tool) {
  if (tool === 'favorites') {
    const list = state.favorites.length
      ? state.favorites.map(f => `
        <div class="fav-item">
          <div class="fav-meta">${f.stage||''} · ${f.tactic||''}</div>
          <div class="fav-text">${escapeHtml(f.text)}</div>
          ${f.why?`<div class="fav-meta" style="margin-top:8px">${escapeHtml(f.why)}</div>`:''}
        </div>`).join('')
      : `<div class="empty-state"><span class="empty-ico">${uiIcon('book')}</span>还没有收藏的话术<br>实战关里点「☆ 收藏这句」就能存到这儿</div>`;
    openModal('话术速查本', list);
  }
  if (tool === 'history') {
    const list = state.history.length
      ? state.history.map(h => `
        <div class="hist-item">
          <div class="hist-title">${h.stage} × ${h.tactic}</div>
          <div class="hist-detail">${h.persona || ''} · ${h.rounds} 招 · ${h.score} 军师值 · ${new Date(h.ts).toLocaleString('zh-CN')}</div>
        </div>`).join('')
      : `<div class="empty-state"><span class="empty-ico">${uiIcon('history')}</span>还没有闯关记录<br>完成一局并生成报告后会存到这儿</div>`;
    openModal('闯关历史', list);
  }
  if (tool === 'ai') { openAISettings(); return; }
  if (tool === 'help') {
    openModal('使用说明', `
      <div class="help-step"><span class="help-num">1</span><div><strong>第一关 · 选阶段</strong><p>先判断你们现在的关系处于哪个阶段，军师会据此确定解题目标。</p></div></div>
      <div class="help-step"><span class="help-num">2</span><div><strong>第二关 · 选打法</strong><p>从四种风格中选择一条路线——经济实惠、重投入、话术流或稳赢。</p></div></div>
      <div class="help-step"><span class="help-num">3</span><div><strong>实战准备 · 说说情况</strong><p>选定打法后，先输入<strong>对方最近说的原话</strong>或<strong>你们卡住的问题</strong>，军师会结合你的具体情况给第一招（也可以点「跳过」直接出招）。</p></div></div>
      <div class="help-step"><span class="help-num">4</span><div><strong>第三关 · 实战求解</strong><p>把对方的真实回复原样贴进来。军师会先解读她的意图，再给你下一招，可反复循环。</p></div></div>
      <div class="help-step"><span class="help-num">5</span><div><strong>读识别 · 攒军师值</strong><p>每次回复后，军师会显示「识别到的态度 + 强度」；对方回应越积极军师值涨得越多，冷淡或生气会倒扣，连续升温还有连击加成。</p></div></div>
      <div class="help-step"><span class="help-num">6</span><div><strong>换人设 / 接入大模型 / 收尾</strong><p>右上角可切换军师：老军师偏分析、甜心姐偏共情、直球哥偏直接。点「大模型设置」填 API Key 后，军师由大模型生成，更自然、更贴合实际；不填则用本地规则引擎。满意后点「生成报告」收尾。</p></div></div>
      <div class="help-note">小技巧：不想打字时点「情景模拟」会直接模拟一条对方回复并送出；输入框下也有快捷标签，一键填入常见回复。</div>
      <div class="help-note" style="background:#f5f5f5;border-color:#ddd;color:var(--ink-muted)">本原型为纯前端演示版：接入大模型后由模型实时生成；未配置或调用失败时回退到内置规则语料库 + 加权意图识别。所有数据（含 API Key）只保存在你的浏览器本地。</div>
    `);
  }
}

/* ---------- 大模型：状态与设置弹窗 ---------- */
function updateAIStatus() {
  if (!dom.aiChip) return;
  if (aiEnabled()) {
    if (dom.aiChipText) dom.aiChipText.textContent = 'AI 已接入';
    dom.aiChip.classList.add('on');
    dom.aiChip.title = '大模型模式 · 点击修改设置';
  } else {
    if (dom.aiChipText) dom.aiChipText.textContent = '本地模式';
    dom.aiChip.classList.remove('on');
    dom.aiChip.title = '本地规则引擎 · 点击接入大模型';
  }
}

function openAISettings() {
  const cfg = AI_CONFIG || { provider: 'deepseek', baseUrl: '', model: '', apiKey: '' };
  const provider = cfg.provider || 'deepseek';
  const preset = AI_PRESETS[provider] || {};
  const baseVal = cfg.baseUrl || preset.base || '';
  const modelVal = cfg.model || preset.model || '';
  const optHtml = Object.keys(AI_PRESETS).map(k =>
    `<option value="${k}" ${k === provider ? 'selected' : ''}>${AI_PRESETS[k].name}</option>`).join('');

  const html = `
    <div class="ai-form">
      <div class="ai-field"><label>服务商（OpenAI 兼容接口）</label>
        <select id="aiProvider">${optHtml}</select></div>
      <div class="ai-field"><label>接口地址 Base URL</label>
        <input id="aiBase" value="${escapeHtml(baseVal)}" placeholder="https://api.deepseek.com/v1" spellcheck="false"></div>
      <div class="ai-field"><label>模型名</label>
        <input id="aiModel" value="${escapeHtml(modelVal)}" placeholder="deepseek-chat" spellcheck="false"></div>
      <div class="ai-field"><label>API Key</label>
        <input id="aiKey" type="password" value="${escapeHtml(cfg.apiKey || '')}" placeholder="sk-..." spellcheck="false"></div>
      <div class="ai-note">Key 只保存在你当前浏览器的 localStorage，不会发往本原型以外的地方；用于课程演示。若公开部署，请改为后端代理转发。<br>部分服务商可能限制浏览器跨域（CORS），若测试报网络错误，可换服务商或填写支持 CORS 的中转地址。</div>
      <div class="ai-actions">
        <button class="send-btn" id="aiSaveBtn">保存并启用</button>
        <button class="header-btn" id="aiTestBtn">测试连接</button>
        <button class="header-btn" id="aiClearBtn">清除（用本地引擎）</button>
      </div>
      <div class="ai-result" id="aiResult"></div>
    </div>`;
  openModal('大模型设置', html);

  const q = (sel) => dom.modalBody.querySelector(sel);
  const providerSel = q('#aiProvider');
  const baseInput = q('#aiBase');
  const modelInput = q('#aiModel');
  const keyInput = q('#aiKey');

  providerSel.addEventListener('change', () => {
    const p = AI_PRESETS[providerSel.value];
    if (p && providerSel.value !== 'custom') {
      baseInput.value = p.base;
      modelInput.value = p.model;
    }
  });

  q('#aiSaveBtn').addEventListener('click', () => {
    const cfgNew = {
      provider: providerSel.value,
      baseUrl: baseInput.value.trim(),
      model: modelInput.value.trim(),
      apiKey: keyInput.value.trim()
    };
    if (!cfgNew.baseUrl || !cfgNew.model) { setAIResult('请先填写接口地址和模型名。', 'down'); return; }
    saveAIConfig(cfgNew);
    updateAIStatus();
    const ok = !!cfgNew.apiKey;
    setAIResult(ok ? '已保存并启用大模型。下一招开始由大模型生成。' : '已保存，但未填 API Key，仍使用本地规则引擎。', ok ? 'up' : 'flat');
    toast(ok ? '大模型已启用' : '配置已保存（未填 Key）');
  });

  q('#aiClearBtn').addEventListener('click', () => {
    clearAIConfig();
    updateAIStatus();
    baseInput.value = ''; modelInput.value = ''; keyInput.value = '';
    setAIResult('已清除配置，恢复本地规则引擎。', 'flat');
    toast('已切回本地规则引擎');
  });

  q('#aiTestBtn').addEventListener('click', async () => {
    const cfgTest = { baseUrl: baseInput.value.trim(), model: modelInput.value.trim(), apiKey: keyInput.value.trim() };
    if (!cfgTest.baseUrl || !cfgTest.model || !cfgTest.apiKey) {
      setAIResult('测试前请填写接口地址、模型名和 API Key。', 'down');
      return;
    }
    const btn = q('#aiTestBtn');
    btn.disabled = true;
    setAIResult('正在测试连接…', 'flat');
    try {
      const out = await callAIWith(cfgTest, [{ role: 'user', content: '只回复两个字：在的' }], 20000);
      setAIResult('连接成功：' + String(out).replace(/\s+/g, ' ').slice(0, 40), 'up');
    } catch (e) {
      setAIResult('连接失败：' + shortErr(e), 'down');
    } finally { btn.disabled = false; }
  });
}

function setAIResult(text, cls) {
  const el = dom.modalBody.querySelector('#aiResult');
  if (!el) return;
  el.className = 'ai-result ' + (cls || 'flat');
  el.textContent = text;
}

function openModal(title, html) {
  dom.modalTitle.textContent = title;
  dom.modalBody.innerHTML = html;
  dom.modalBackdrop.hidden = false;
  dom.modalBackdrop.style.display = 'flex';
}
function closeModal() {
  dom.modalBackdrop.hidden = true;
  dom.modalBackdrop.style.display = 'none';
}

/* ---------- 工具函数 ---------- */
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
function scrollToBottom() {
  requestAnimationFrame(() => { dom.chatScroll.scrollTop = dom.chatScroll.scrollHeight; });
}
function toast(text) {
  dom.toast.textContent = text;
  dom.toast.hidden = false;
  dom.toast.style.display = 'block';
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    dom.toast.hidden = true;
    dom.toast.style.display = 'none';
  }, 2000);
}

/* 全局暴露（弹窗按钮内联调用） */
window.closeModal = closeModal;
window.startGame = startGame;

/* 启动 */
init();
