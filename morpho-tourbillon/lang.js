// 介面文字:中英雙語。先看使用者選過的,再看瀏覽器語系;任何中文語系用中文,其他一律英文。
(() => {
  const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const T = {
    zh: {
      title: '閃蝶行星陀飛輪三問錶', h1: '閃蝶', sub: '行星陀飛輪・三問報時', loading: '正在組裝機芯', switch: 'English',
      canvas: '可旋轉的三維機械錶。方向鍵左右調整分鐘,上下調整小時,空白鍵報時。',
      hint: '拖曳錶身轉動,拖曳指針或錶冠調時,推左下滑桿報時。', busyHands: '報時中,先別動指針', busy: '報時中,請稍候',
      tune: '調校', nm: '鱗片奈米週期', ex: '拆解機芯', case: '錶殼', dial: '盤面', speed: '走時速度', lamp: '關燈夜光', tick: '擒縱聲', reserve: '動力儲存',
      setTime: '設定時間', now: '現在時間', crownOut: '拉出錶冠', crownIn: '推回錶冠', chime: '三問報時', views: '視角',
      hours: n => `${n} 小時`, stopped: '已停,請轉錶冠', call: (h, q, m) => `${h} 時 ${q} 刻 ${m} 分`,
      file: '瀏覽器不允許直接點開檔案載入三維程式。請在這個資料夾執行 py -m http.server,再開 http://localhost:8000', failed: '載入失敗:', unknown: '未知錯誤',
    },
    en: {
      title: 'Morpho: a planetary tourbillon minute repeater', h1: 'Morpho', sub: 'Planetary tourbillon, minute repeater', loading: 'Assembling the movement', switch: '中文',
      canvas: 'A mechanical watch in 3D that you can turn. Left and right arrows move the minutes, up and down the hours, and space chimes the time.',
      hint: 'Drag the watch to turn it. Drag the hands or the crown to set the time. Push the slide at lower left to hear it.', busyHands: 'It’s chiming. Leave the hands for a moment.', busy: 'It’s chiming. One moment.',
      tune: 'Adjust', nm: 'Scale grating', ex: 'Take it apart', case: 'Case', dial: 'Dial', speed: 'Running speed', lamp: 'Lights off', tick: 'Ticking', reserve: 'Power left',
      setTime: 'Set the time', now: 'Time now', crownOut: 'Pull crown', crownIn: 'Push crown', chime: 'Chime', views: 'View',
      hours: n => `${n} h`, stopped: 'Stopped: turn the crown', call: (h, q, m) => `${s(h, 'hour')}, ${s(q, 'quarter')}, ${s(m, 'minute')}`,
      file: 'Browsers won’t load 3D code from a file opened directly. Run py -m http.server in this folder, then open http://localhost:8000', failed: 'Couldn’t load: ', unknown: 'unknown error',
      // 按鈕:內部名稱是中文,這裡只換顯示的字
      正面: 'Front', 斜側: 'Side', 陀飛輪: 'Tourbillon', 機芯: 'Movement', 實速: 'Real', '60 倍': '60×',
      白金: 'White gold', 玫瑰金: 'Rose gold', 虹彩: 'Iridescent', 紫金: 'Purple gold', 藍色的海: 'Blue sea', 飄散鱗片: 'Drifting', 極細光弧: 'Light arc', 隱藏蝴蝶: 'Hidden',
    },
  };
  const KEY = 'morpho-lang', saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const guess = () => { for (const l of navigator.languages?.length ? navigator.languages : [navigator.language || 'en']) if (/^zh\b/i.test(l)) return 'zh'; else if (/^en\b/i.test(l)) return 'en'; return 'en'; };
  let lang = T[saved()] ? saved() : guess(); const heard = [];
  const t = (k, ...a) => { const v = T[lang][k] ?? k; return typeof v === 'function' ? v(...a) : v; };
  function paint() {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en'; document.title = t('title');
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
    for (const e of document.querySelectorAll('[data-aria]')) e.setAttribute('aria-label', t(e.dataset.aria));
    for (const f of heard) f();
  }
  window.words = { t, paint, onChange: f => heard.push(f), get lang() { return lang; }, set(l) { lang = l; try { localStorage.setItem(KEY, l); } catch { } paint(); } };
})();
