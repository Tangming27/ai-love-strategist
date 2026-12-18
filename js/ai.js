/* ============================================================
   军师AI · 恋爱闯关  —  大模型接入层
   支持任意 OpenAI 兼容的 /chat/completions 接口
   配置保存在浏览器 localStorage；未配置/失败时回退本地规则引擎
   ============================================================ */

/* ---------- 服务商预设（均可换成自定义地址） ---------- */
const AI_PRESETS = {
  deepseek: { name: 'DeepSeek（推荐，便宜）', base: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  qwen:     { name: '通义千问（DashScope）', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  zhipu:    { name: '智谱 GLM', base: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
  openai:   { name: 'OpenAI', base: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  custom:   { name: '自定义（OpenAI 兼容）', base: '', model: '' }
};

const AI_STORE_KEY = 'js_ai_config';
let AI_CONFIG = null;

/* ---------- 配置读写 ---------- */
function loadAIConfig() {
  try {
    AI_CONFIG = JSON.parse(localStorage.getItem(AI_STORE_KEY) || 'null');
  } catch (e) { AI_CONFIG = null; }
  return AI_CONFIG;
}
function saveAIConfig(cfg) {
  AI_CONFIG = cfg;
  try { localStorage.setItem(AI_STORE_KEY, JSON.stringify(cfg)); } catch (e) {}
}
function clearAIConfig() {
  AI_CONFIG = null;
  try { localStorage.removeItem(AI_STORE_KEY); } catch (e) {}
}
function aiEnabled() {
  return !!(AI_CONFIG && AI_CONFIG.apiKey && AI_CONFIG.baseUrl && AI_CONFIG.model);
}

/* ---------- 底层请求 ---------- */
async function callAIWith(cfg, messages, timeoutMs = 45000) {
  if (!cfg || !cfg.baseUrl || !cfg.model) throw new Error('未配置模型地址或模型名');
  if (typeof fetch !== 'function') throw new Error('当前环境不支持 fetch');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(String(cfg.baseUrl).replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + (cfg.apiKey || '')
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: messages,
        temperature: 0.9,
        max_tokens: 800
      }),
      signal: ctrl.signal
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let t = '';
    try { t = await res.text(); } catch (e) {}
    let shortMsg = '';
    try { shortMsg = (JSON.parse(t).error && (JSON.parse(t).error.message || '')) || ''; } catch (e) {}
    throw new Error('HTTP ' + res.status + (shortMsg ? '：' + shortMsg : (t ? '：' + t.slice(0, 100) : '')));
  }
  const data = await res.json();
  const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!content) throw new Error('模型没有返回内容');
  return content;
}
function callAI(messages, timeoutMs) {
  return callAIWith(AI_CONFIG, messages, timeoutMs);
}

/* ---------- JSON 容错解析 ----------
   模型偶尔会带 ```json 代码块或前后解释文字，这里只截取 JSON 主体 */
function parseAIJson(text) {
  if (!text) return null;
  let s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a === -1 || b === -1 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}

/* ---------- 提示词构建 ---------- */

/* 每个人设的说话风格（写进 system，强制模型入戏） */
function personaStylePrompt(personaId) {
  const map = {
    general: '你是「老军师」：冷静、分析型。句子短，喜欢一针见血地点破本质，偶尔毒舌但不刻薄，不煽情、不端着。',
    sweetie: '你是「甜心姐」：温柔共情型。先接住情绪再给建议，口语化，常带"宝""别急""呀""嘛"这类语气，像热心的学姐。',
    blunt:   '你是「直球哥」：直球执行型。短句、干脆、行动导向，常说"直接""别绕""就这么发"，不废话、不多解释。'
  };
  return map[personaId] || map.general;
}

/* 通用硬性要求：去 AI 腔 */
const AI_HARD_RULES = [
  '说话像真人朋友在微信上聊天：短句、口语、少形容词，不用书面语。',
  '禁止使用"首先/其次/总之/建议您/值得注意的是/希望能帮到你"这类AI腔；不要排比，不要空泛鸡汤，不要居高临下说教。',
  '所有建议都要贴合用户给的关系阶段、打法和具体情况，不能自说自话、答非所问。',
  '不知道的事实不要编造；拿不准就把话说得保守、留余地。',
  '只输出一个 JSON 对象，不要 markdown 代码块，不要任何额外解释文字。'
].join('\n');

function stageLine(stageId) {
  const s = STAGES.find(x => x.id === stageId);
  return s ? `${s.name}（阶段目标：${s.goal}）` : '未指定';
}
function tacticLine(tacticId) {
  const t = TACTICS.find(x => x.id === tacticId);
  return t ? `${t.name}（${t.desc}；${t.budget}）` : '未指定';
}

/* 开场 / 情况分析的 messages */
function buildOpeningMessages(opts) {
  const { personaId, stageId, tacticId, context } = opts;
  const sys = `${personaStylePrompt(personaId)}

【现在的情况】
- 关系阶段：${stageLine(stageId)}
- 用户选择的打法：${tacticLine(tacticId)}
- 用户写下的情况（对方说过的话/遇到的问题）：${context || '（用户暂时没提供，按常见情形给一个通用开场）'}

【你的任务】
根据这些，给用户"第一招"。然后输出：
- read：用你的口吻，简短判断一下当下局面（1—2 句，直白、不绕、不说教）。
- line：一句用户可以直接复制发给对方的话。要像真实微信消息，口语、具体、有分寸，不油腻不卑微；不要写"你可以发："这种前缀；可以用中文引号包住。
- why：一句大白话，说明为什么这么出招。

【硬性要求】
${AI_HARD_RULES}

JSON 格式：{"read":"...","line":"...","why":"..."}`;

  const user = `请根据我上面说的情况，给我第一招。只输出 JSON。`;
  return [
    { role: 'system', content: sys },
    { role: 'user', content: user }
  ];
}

/* 实战回应：对方刚回了一句 */
function buildReplyMessages(opts) {
  const { personaId, stageId, tacticId, context, log, text } = opts;
  const logStr = (log && log.length)
    ? log.map((x, i) => `${i + 1}. 对方说：${x.user}\n   军师建议回：${x.line}`).join('\n')
    : '（这是第一回合）';

  const sys = `${personaStylePrompt(personaId)}

【关系阶段】${stageLine(stageId)}
【用户选择的打法】${tacticLine(tacticId)}
【用户最初提供的情况】${context || '（未提供）'}

【你的任务】
用户把「对方刚回复的话」贴给你了。你要判断对方的态度，并用你的口吻给出下一步怎么回。

态度 Intent 只能是下面 8 个英文之一：
- cold = 冷淡敷衍
- warm = 热情好感
- probe = 试探反问
- reject = 明确拒绝
- angry = 生气不满
- busy = 在忙没空
- unsure = 犹豫拿不准
- neutral = 中性、看不出态度

强度 intensity 取 1（弱）、2（中）、3（强）。

输出字段：
- intent：上述 8 个之一
- intensity：1 到 3 的整数
- read：用你的口吻解读对方这句话（1—2 句，口语，看穿她的情绪或潜台词，别写成分析报告）
- line：一句用户可以直接复制发给对方的话（真实微信口语，自然、具体、有分寸；不油腻、不卑微、不长篇大论；不要"你可以说："前缀；可用中文引号）
- why：一句大白话解释为什么这么回

【硬性要求】
${AI_HARD_RULES}

JSON 格式：{"intent":"cold","intensity":2,"read":"...","line":"...","why":"..."}`;

  const user = `【最近的过招记录】
${logStr}

【对方刚刚回复】
「${text}」

按上面的要求判断并给下一招，只输出 JSON。`;

  return [
    { role: 'system', content: sys },
    { role: 'user', content: user }
  ];
}

/* 初始化读取配置（脚本加载时） */
loadAIConfig();
