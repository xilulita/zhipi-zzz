/* ===== 紫微星 · 特殊体裁格式规整（书信 / 演讲稿） =====
 * 润色稿是给学生看的"范文升级版"：特殊体裁光把句子写漂亮不够，
 * 格式本身也是得分点。模型经常只给正文，把称呼、祝语、署名、日期弄丢，
 * 或者把「此致 敬礼」挤在一行、把称呼当成正文缩进——这里统一兜住：
 *
 *   1) promptRule(genreId)      → 写进 AI 提示词的硬性格式要求
 *   2) splitLines / classify     → 把一行拆成结构行并判定它是什么
 *   3) arrange(list, id, ctx)    → 补齐缺失的格式行，给出每行排版类型
 *   4) layout(list, marks, ...)  → arrange + 把彩块段号重映射到新位置
 *
 * 排版类型（k）：
 *   salute 称呼（顶格）  greet 问候语（空两格）  body 正文（空两格）
 *   wisha 祝语·此致（空两格）  wishb 祝语·敬礼（顶格）
 *   sign 署名（右下）  date 日期（右下）
 */
(function (global) {
  'use strict';

  const K = {
    SALUTE: 'salute', GREET: 'greet', BODY: 'body',
    WISH_A: 'wisha', WISH_B: 'wishb', SIGN: 'sign', DATE: 'date'
  };

  /* 收信人关系表：决定称呼前的敬语、署名怎么写、问候语用"你"还是"您"。
   * 顺序即默认优先级；实际取"正文里最早出现"的那一个。 */
  const RELS = [
    { k: '班主任', formal: true,  sign: '您的学生' },
    { k: '老师',   formal: true,  sign: '您的学生' },
    { k: '校长',   formal: true,  sign: '您的学生' },
    { k: '教官',   formal: true,  sign: '您的学生' },
    { k: '医生',   formal: true,  sign: '您的病人' },
    { k: '护士',   formal: true,  sign: '您的病人' },
    { k: '爷爷',   formal: true,  sign: '您的孩子' },
    { k: '奶奶',   formal: true,  sign: '您的孩子' },
    { k: '外婆',   formal: true,  sign: '您的外孙' },
    { k: '外公',   formal: true,  sign: '您的外孙' },
    { k: '姑姑',   formal: true,  sign: '您的侄儿' },
    { k: '舅舅',   formal: true,  sign: '您的外甥' },
    { k: '叔叔',   formal: true,  sign: '您的晚辈' },
    { k: '阿姨',   formal: true,  sign: '您的晚辈' },
    { k: '妈妈',   formal: false, sign: '您的孩子' },
    { k: '母亲',   formal: false, sign: '您的孩子' },
    { k: '爸爸',   formal: false, sign: '您的孩子' },
    { k: '父亲',   formal: false, sign: '您的孩子' },
    { k: '哥哥',   formal: false, sign: '你的弟弟' },
    { k: '姐姐',   formal: false, sign: '你的妹妹' },
    { k: '弟弟',   formal: false, sign: '你的哥哥' },
    { k: '妹妹',   formal: false, sign: '你的姐姐' },
    { k: '同学',   formal: false, sign: '你的同学' },
    { k: '同桌',   formal: false, sign: '你的同桌' },
    { k: '朋友',   formal: false, sign: '你的朋友' },
    { k: '伙伴',   formal: false, sign: '你的伙伴' },
    { k: '未来的我', formal: false, sign: '' },
    { k: '自己',   formal: false, sign: '' }
  ];

  const isSpecial = id => id === 'letter' || id === 'speech';

  /* ---------- ① 提示词 ---------- */
  function promptRule(genreId) {
    if (genreId === 'letter') {
      return '\n- **体裁格式（硬性要求）**：本篇是书信，润色稿必须是一封格式完整的信，逐项如下：\n' +
        '  ① 称呼：单独一项，顶格，如「亲爱的妈妈：」，末尾用冒号；\n' +
        '  ② 问候语：单独一项，如「您好！」；\n' +
        '  ③ 正文：2~4 项，每项一段，首行空两格；\n' +
        '  ④ 祝语：「此致」单独一项，「敬礼」另起一项并顶格（写给同辈也可写「祝你……」一项）；\n' +
        '  ⑤ 署名：单独一项，写在右下，如「您的孩子　小明」；\n' +
        '  ⑥ 日期：署名下一项，写在右下，如「2026年12月11日」。\n' +
        '  以上六项各占 polished 数组的独立一项。原文缺哪一项，润色稿必须补齐，一项都不能少；\n' +
        '  不要把称呼、祝语、署名并进正文段落里，也不要给称呼加首行缩进。\n';
    }
    if (genreId === 'speech') {
      return '\n- **体裁格式（硬性要求）**：本篇是演讲稿，润色稿必须：\n' +
        '  ① 第一项顶格写称呼，如「尊敬的老师，亲爱的同学们：」；\n' +
        '  ② 正文 3~4 项，多用「我们」，有呼告、有号召；\n' +
        '  ③ 最后一项单独写结束语，如「我的演讲到此结束，谢谢大家！」。\n' +
        '  称呼与结束语各占 polished 数组的独立一项，不要并进正文段落。\n';
    }
    return '';
  }

  /* ---------- ② 拆行与判定 ---------- */
  function splitLines(text) {
    let s = String(text == null ? '' : text).replace(/\r/g, '\n').replace(/\\n/g, '\n');
    const parts = s.split('\n').map(x => x.trim()).filter(Boolean);
    const out = [];
    parts.forEach(line => {
      // 模型常写「称呼：亲爱的妈妈：」「署名：小明」，把标签剥掉
      line = line.replace(/^[（(【\[]?(称呼|问候语?|祝语|敬语|署名|落款|日期|正文|结尾|结束语)[）)】\]]?[：:]\s*/, '');
      line = line.replace(/^[-–—·*]\s*/,'').trim();
      if (!line) return;
      // 称呼与问候挤在一行：「亲爱的妈妈：您好！」→ 拆成两行
      const mg = line.match(/^([^，。！？]{1,20}[：:，,])(你好|您好|大家好)([\s\S]*)$/);
      if (mg) {
        out.push(mg[1]);
        out.push(mg[2] + mg[3]);
        return;
      }
      // 祝语挤在一行：「此致 敬礼」「此致，敬礼」「此致敬礼」都要拆开
      const m = line.match(/^(.*?)(此致)\s*[，,]?\s*敬礼[！!。]?$/);
      if (m) {
        const head = m[1].trim();
        if (head) out.push(head);
        out.push('此致');
        out.push('敬礼');
        return;
      }
      out.push(line);
    });
    return out;
  }

  const isSalute = t => /^[^。！？]{1,26}[：:]$/.test(String(t || '').trim());

  function isGreet(t) {
    const s = String(t || '').trim();
    if (s.length > 32) return false;
    return /^(你好|您好|你们好|大家好|见字如面|近来|最近|好久不见|这些天|多日不见|展信舒颜)/.test(s);
  }

  function isWishA(t) {
    const s = String(t || '').trim().replace(/[！!。.]$/, '');
    if (s === '此致') return true;
    return /^(祝你|祝愿|祝您|祝|顺祝|谨祝|敬祝|此祝)/.test(s) && s.length <= 26;
  }

  function isWishB(t) {
    const s = String(t || '').trim().replace(/[！!。.]$/, '');
    return s === '敬礼';
  }

  function isDate(t) {
    const s = String(t || '').trim().replace(/[。.]$/, '').replace(/\s/g, '');
    if (!s || s.length > 16) return false;
    if (/^[0-9]{2,4}[年.\/\-、][0-9]{1,2}[月.\/\-、][0-9]{1,2}日?$/.test(s)) return true;
    if (/^[0-9]{1,2}月[0-9]{1,2}日$/.test(s)) return true;
    if (/^[〇零一二三四五六七八九十]{2,6}年[一二三四五六七八九十]{1,3}月[一二三四五六七八九十]{1,4}日$/.test(s)) return true;
    return false;
  }

  /* 署名：无句末标点的短行。只在文末附近调用，误判面很小。
   * 「谢谢您。」这类正文收尾句带句末标点，必须排除，
   * 否则会被当成署名排到右下，句子位置就错了。 */
  function isSign(t) {
    const raw = String(t || '').trim();
    if (!raw || raw.length > 22) return false;
    if (/[。！？!?]$/.test(raw)) return false;
    const s = raw.replace(/[.]$/, '');
    if (!s) return false;
    /* 正文口吻的收尾句：谢谢/感谢/我爱…… 不是署名 */
    if (/^(谢谢|感谢|谢|我爱你|我爱|我们)/.test(s)) return false;
    if (/[，,：:！!？?；;。]/.test(s)) return false;
    if (isDate(s) || isWishA(s) || isWishB(s) || isSalute(s) || isGreet(s)) return false;
    if (/^[0-9]+$/.test(s)) return false;
    if (/^[“"（(【\[]/.test(s)) return false;
    return true;
  }

  /* ---------- ③ 补齐 ---------- */
  function dateText(d) {
    const dt = d instanceof Date ? d : new Date();
    return dt.getFullYear() + '年' + (dt.getMonth() + 1) + '月' + dt.getDate() + '日';
  }

  function targetFromTitle(title) {
    const t = String(title || '');
    let m = t.match(/(?:写)?给\s*([^的，。！？：\s]{1,8})的?一?封?信/);
    if (m) return m[1];
    m = t.match(/致\s*([^，。！？：\s]{1,10})/);
    if (m) return m[1].replace(/的?一?封?信$/, '');
    return '';
  }

  function relationOf(text) {
    const hay = String(text || '');
    if (!hay) return null;
    for (let i = 0; i < RELS.length; i++) if (hay.indexOf(RELS[i].k) >= 0) return RELS[i];
    return null;
  }

  function pickTarget(title, hay) {
    const fromTitle = targetFromTitle(title);
    const src = fromTitle || hay;
    let best = null, pos = Infinity;
    RELS.forEach(r => {
      const p = src.indexOf(r.k);
      if (p >= 0 && p < pos) { pos = p; best = r; }
    });
    if (best) return best;
    const formal = /尊敬的|敬爱的/.test(src);
    return { k: '', formal: formal, sign: formal ? '您的学生' : '你的朋友' };
  }

  function signText(rel, stu) {
    const nm = String(stu || '').trim();
    const pre = rel && rel.sign ? rel.sign : '';
    if (!pre) return nm || '现在的你';
    return pre + (nm ? '　' + nm : '');
  }

  function arrangeLetter(lines, ctx) {
    const items = lines.map(l => ({ t: l.t, src: l.src, k: K.BODY }));
    const added = [];

    /* 头部：称呼 + 问候语 */
    const head0 = items[0];
    /* 称呼的三种常见写法都要认：结尾冒号、结尾逗号、干脆不带标点
     * （「亲爱的妈妈」）。统一改成冒号，否则会再补一条称呼，出现两条称呼。 */
    if (head0 && !isSalute(head0.t)) {
      const t = head0.t;
      if (t.length <= 18 && /^(亲爱的|敬爱的|尊敬的|可爱的|我亲爱的)/.test(t) && !/[。！？]$/.test(t)) {
        head0.t = t.replace(/[，,]$/, '') + '：';
      }
    }
    if (head0 && isSalute(head0.t)) head0.k = K.SALUTE;
    if (head0 && head0.k === K.SALUTE) head0.t = head0.t.replace(/[，,]$/, '：');
    const gi = (head0 && head0.k === K.SALUTE) ? 1 : 0;
    if (items[gi] && isGreet(items[gi].t)) items[gi].k = K.GREET;

    /* 尾部：日期 → 署名 → 敬礼 → 此致敬语，从后往前剥 */
    let i = items.length - 1;
    while (i >= 0 && !items[i].t.trim()) i--;
    if (i >= 0 && isDate(items[i].t)) { items[i].k = K.DATE; i--; }
    if (i >= 0 && isSign(items[i].t)) { items[i].k = K.SIGN; i--; }
    if (i >= 0 && isWishB(items[i].t)) { items[i].k = K.WISH_B; i--; }
    if (i >= 0 && isWishA(items[i].t)) { items[i].k = K.WISH_A; i--; }

    const has = k => items.some(x => x.k === k);
    const allText = items.map(x => x.t).join('。');
    const headText = allText.slice(0, 80);
    // 倡议书：有称呼与署名，但结尾是行动号召，不写「此致敬礼」
    const proposal = /倡议/.test(String(ctx.title || '') + headText);

    const rel = has(K.SALUTE)
      ? (relationOf(items.find(x => x.k === K.SALUTE).t) || { k: '', formal: /敬爱的|尊敬的/.test(items.find(x => x.k === K.SALUTE).t), sign: /敬爱的|尊敬的/.test(items.find(x => x.k === K.SALUTE).t) ? '您的学生' : '你的朋友' })
      : pickTarget(ctx.title, headText);

    if (!has(K.SALUTE)) {
      const salute = (rel.formal ? '敬爱的' : '亲爱的') + (rel.k || '朋友') + '：';
      items.unshift({ t: salute, src: -1, k: K.SALUTE });
      added.push('称呼');
    }
    if (!has(K.GREET) && !proposal) {
      const at = items.findIndex(x => x.k === K.SALUTE) + 1;
      items.splice(at, 0, { t: rel.formal ? '您好！' : '你好！', src: -1, k: K.GREET });
      added.push('问候语');
    }
    if (!has(K.WISH_A) && !proposal) {
      items.push({ t: '此致', src: -1, k: K.WISH_A });
      items.push({ t: '敬礼', src: -1, k: K.WISH_B });
      added.push('祝语');
    }
    if (!has(K.SIGN)) {
      /* 倡议书署名是"人/班级"，不是"您的学生"这种关系称谓 */
      const signTxt = proposal ? (String(ctx.stu || '').trim() || '倡议人') : signText(rel, ctx.stu);
      items.push({ t: signTxt, src: -1, k: K.SIGN });
      added.push('署名');
    }
    if (!has(K.DATE)) {
      items.push({ t: ctx.date || dateText(), src: -1, k: K.DATE });
      added.push('日期');
    }
    return { paras: items, added: added };
  }

  function arrangeSpeech(lines, ctx) {
    const items = lines.map(l => ({ t: l.t, src: l.src, k: K.BODY }));
    const added = [];
    const hasSalute = !!(items[0] && (isSalute(items[0].t) || /^(尊敬的|亲爱的|各位|老师们|同学们)/.test(items[0].t)));
    if (!hasSalute) {
      items.unshift({ t: '尊敬的老师，亲爱的同学们：', src: -1, k: K.SALUTE });
      added.push('称呼');
    } else items[0].k = K.SALUTE;

    const tail = items[items.length - 1];
    const closing = tail && /(谢谢大家|谢谢各位|我的演讲|我的发言|我的分享|这就是我的)/.test(tail.t);
    if (!closing) {
      items.push({ t: '我的演讲到此结束，谢谢大家！', src: -1, k: K.BODY });
      added.push('结束语');
    }
    return { paras: items, added: added };
  }

  function arrange(list, genreId, ctx) {
    ctx = ctx || {};
    const arr = Array.isArray(list) ? list : [];
    if (!isSpecial(genreId)) {
      const paras = [];
      arr.forEach((x, i) => {
        const t = String(x == null ? '' : x).trim();
        if (t) paras.push({ t: t, k: K.BODY, src: i });
      });
      return { paras: paras, added: [] };
    }
    const lines = [];
    arr.forEach((x, i) => splitLines(x).forEach(t => lines.push({ t: t, src: i })));
    return genreId === 'letter' ? arrangeLetter(lines, ctx) : arrangeSpeech(lines, ctx);
  }

  /* 只判定、不补齐：给本地润色兜底用——称呼/祝语/署名不能被当成正文扩写 */
  function mask(list, genreId) {
    if (!isSpecial(genreId)) return null;
    const arr = Array.isArray(list) ? list : [];
    const out = arr.map(() => K.BODY);
    arr.forEach((x, i) => {
      const ls = splitLines(x);
      if (ls.length > 1) { out[i] = K.BODY; return; }
      const t = ls[0] || String(x || '').trim();
      /* 只认本体裁真有的格式行：演讲没有祝语/署名/日期，
       * 别把正文末尾一句短句误判成署名而不去润色它。 */
      if (isSalute(t)) out[i] = K.SALUTE;
      else if (genreId === 'letter' && isGreet(t)) out[i] = K.GREET;
      else if (genreId === 'letter' && (isWishA(t) || isWishB(t))) out[i] = K.WISH_A;
      else if (genreId === 'letter' && isDate(t)) out[i] = K.DATE;
      else if (genreId === 'letter' && isSign(t) && i >= arr.length - 2) out[i] = K.SIGN;
    });
    return out;
  }

  /* ---------- ④ 与彩块段号联动的排版 ---------- */
  function layout(list, marks, genreId, ctx) {
    const r = arrange(list, genreId, ctx);
    const firstAt = {};
    const count = {};
    r.paras.forEach((p, ni) => {
      if (p.src < 0) return;
      count[p.src] = (count[p.src] || 0) + 1;
      if (firstAt[p.src] === undefined) firstAt[p.src] = ni;
    });
    const outMarks = [];
    (marks || []).forEach(m => {
      const ni = firstAt[m.para];
      if (ni === undefined) return;
      /* 一段被拆成多行（模型把整封信塞进一个数组项）时，
       * 原段内的字符偏移已失效，直接丢掉彩块，
       * 不要全堆到第一行（称呼行）上——那比没上色更显眼。 */
      if (count[m.para] > 1) return;
      outMarks.push(Object.assign({}, m, { para: ni }));
    });
    return { items: r.paras, marks: outMarks, added: r.added };
  }

  /* 给用户看的一句话说明：补了哪些格式行（只有补了署名/日期才提改名） */
  function noteText(added, genreId) {
    const list = added || [];
    if (!list.length) return '';
    const g = genreId === 'speech' ? '演讲稿' : (genreId === 'letter' ? '书信' : '书信');
    const sign = list.indexOf('署名') >= 0 || list.indexOf('日期') >= 0;
    return '已按' + g + '格式补全：' + list.join('、') + (sign ? '，署名与日期可直接改成自己的' : '');
  }

  const api = {
    K: K, RELS: RELS,
    noteText: noteText,
    isSpecial: isSpecial,
    promptRule: promptRule,
    splitLines: splitLines,
    classify: { isSalute: isSalute, isGreet: isGreet, isWishA: isWishA, isWishB: isWishB, isDate: isDate, isSign: isSign },
    arrange: arrange,
    mask: mask,
    layout: layout,
    dateText: dateText
  };
  global.ZPFMT = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
