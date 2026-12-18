/* ============================================================
   左侧留白 · 可点击的军师立绘
   页面同时只展示一位军师；点击立绘：弹跳、星屑飘散、弹出随机金句
   点击下方标签可切换另一位军师
   ============================================================ */
(function initAdvisorGallery() {
  const rail = document.getElementById('advisorRail');
  if (!rail) return;

  const bubble = document.getElementById('advisorBubble');
  const cards = Array.from(rail.querySelectorAll('.advisor-card'));
  const tabs = Array.from(rail.querySelectorAll('.advisor-tab'));
  if (!bubble || !cards.length) return;

  const QUOTES = [
    [
      '先别急着发。把最想说的那句留一半，她才会有回你的念头。',
      '你呀，心思都写脸上了。收着点，别让她一眼看穿。',
      '真正让人上头的，从来不是讨好，是你有自己的节奏。',
      '她回得慢，你就去忙自己的。别守着手机，那会显得你很闲。',
      '今晚别熬着想了。睡一觉，明天再决定怎么回。',
      '喜欢可以主动，但别把姿态放到尘埃里。',
      '她给你台阶时，记得接。别为了面子错过。',
      '一句真诚的笨话，胜过十句漂亮套路。',
      '别问「在干嘛」，说点具体的，让她好接。',
      '你盯着手机的样子，我都替你累。'
    ],
    [
      '局面没你想的那么糟。先看清她的态度，再决定出哪张牌。',
      '对方冷淡时，最忌连环追问。退半步，留个钩子。',
      '感情不是辩论赛。赢了道理，输了人，不划算。',
      '先确认她要的是答案，还是被听见。',
      '道歉要具体：错在哪、怎么改、什么时候做。',
      '试探要有退路。话别说满，事别做绝。',
      '一次高质量见面，胜过一百句线上寒暄。',
      '她试探你时，别急着否认。大大方方承认反而加分。',
      '别把付出当筹码。自愿给出去的，就别等回报。',
      '该停的时候停。纠缠不是深情，是打扰。'
    ]
  ];

  const lastIndex = [-1, -1];
  const SPARKS = ['✦', '✧', '♡', '✿', '⋆'];
  let bubbleTimer = null;
  let activeIndex = 0;

  // 每位军师的 10 条金句配音，编号与 QUOTES 顺序一一对应
  const VOICE_SETS = [
    { prefix: 'hongxiu', count: 10 },
    { prefix: 'zhubi', count: 10 }
  ];
  const voiceCache = new Map();
  let currentVoice = null;

  function getVoice(cardIndex, quoteIndex) {
    const set = VOICE_SETS[cardIndex];
    if (!set || quoteIndex < 0 || quoteIndex >= set.count) return null;
    const src = 'assets/voices/' + set.prefix + '-' + String(quoteIndex + 1).padStart(2, '0') + '.wav';
    if (!voiceCache.has(src)) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = src;
      voiceCache.set(src, audio);
    }
    return voiceCache.get(src);
  }

  function playQuoteVoice(cardIndex, quoteIndex) {
    const audio = getVoice(cardIndex, quoteIndex);
    if (!audio) return null;
    // 同一时间只播一条，切换时立即停掉上一条
    if (currentVoice && currentVoice !== audio) {
      currentVoice.pause();
      currentVoice.currentTime = 0;
    }
    currentVoice = audio;
    try {
      audio.currentTime = 0;
      const playing = audio.play();
      if (playing && typeof playing.catch === 'function') playing.catch(() => {});
    } catch (err) {
      // 浏览器拒绝播放时保留视觉反馈即可
    }
    return audio;
  }

  function speak(text, voiceDuration) {
    bubble.textContent = '「' + text + '」';
    bubble.classList.remove('show');
    void bubble.offsetWidth;
    bubble.classList.add('show');
    clearTimeout(bubbleTimer);
    const hasDuration = Number.isFinite(voiceDuration) && voiceDuration > 0;
    const holdMs = hasDuration ? Math.max(4200, voiceDuration * 1000 + 350) : 6000;
    bubbleTimer = setTimeout(() => bubble.classList.remove('show'), holdMs);
  }

  function nextQuote(cardIndex) {
    const pool = QUOTES[cardIndex] || QUOTES[0];
    let index = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && index === lastIndex[cardIndex]) {
      index = (index + 1) % pool.length;
    }
    lastIndex[cardIndex] = index;
    return { text: pool[index], index: index };
  }

  function burst(card) {
    for (let i = 0; i < 9; i++) {
      const spark = document.createElement('span');
      spark.className = 'advisor-spark';
      spark.textContent = SPARKS[Math.floor(Math.random() * SPARKS.length)];
      spark.style.left = (12 + Math.random() * 76) + '%';
      spark.style.top = (18 + Math.random() * 58) + '%';
      spark.style.fontSize = (12 + Math.random() * 12) + 'px';
      spark.style.setProperty('--dx', (Math.random() * 90 - 45) + 'px');
      spark.style.setProperty('--dy', (-45 - Math.random() * 85) + 'px');
      spark.style.animationDelay = (Math.random() * 0.12) + 's';
      card.appendChild(spark);
      setTimeout(() => spark.remove(), 1100);
    }
  }

  function react(card, index) {
    // 弹跳反馈（重新触发动画）
    card.classList.remove('is-bouncing');
    void card.offsetWidth;
    card.classList.add('is-bouncing');
    setTimeout(() => card.classList.remove('is-bouncing'), 680);

    burst(card);
    const quote = nextQuote(index);
    const voice = playQuoteVoice(index, quote.index);
    speak(quote.text, voice ? voice.duration : 0);
  }

  function setActive(index, withFeedback) {
    if (index < 0 || index >= cards.length) return;
    activeIndex = index;
    cards.forEach((card, i) => {
      const on = i === index;
      card.hidden = !on;
      card.classList.toggle('is-active', on);
    });
    tabs.forEach((tab, i) => {
      const on = i === index;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
    });
    if (withFeedback) {
      const card = cards[index];
      requestAnimationFrame(() => react(card, index));
    }
  }

  cards.forEach((card, index) => {
    card.addEventListener('click', () => react(card, index));
  });

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      if (index === activeIndex) react(cards[index], index);
      else setActive(index, true);
    });
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const step = event.key === 'ArrowRight' ? 1 : -1;
      const next = (index + step + tabs.length) % tabs.length;
      setActive(next, true);
      tabs[next].focus();
    });
  });

  // 初始只显示一位军师
  activeIndex = cards.findIndex(card => !card.hidden);
  setActive(activeIndex < 0 ? 0 : activeIndex, false);

  // 预加载 20 条配音，点击时更跟手
  cards.forEach((_, cardIndex) => {
    const set = VOICE_SETS[cardIndex];
    if (!set) return;
    for (let quoteIndex = 0; quoteIndex < set.count; quoteIndex++) {
      getVoice(cardIndex, quoteIndex);
    }
  });

  // 初始停留一会儿后让提示气泡淡出，避免一直挡着立绘
  bubbleTimer = setTimeout(() => bubble.classList.remove('show'), 4200);
})();
