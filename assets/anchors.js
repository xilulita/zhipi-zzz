/* ===== 紫微星 · 批注锚定（把批注钉到真实文字行）=====
 * 模型给的 x/y/w/h 是"猜"的：作文纸短、留白多时，方框经常落在空白处。
 * 这里用本地 OCR 的行框 + 行文本做锚定：
 *   1) 把每条批注的 quote 在 OCR 全文里定位（字面 → 去标点 → 容错窗口）；
 *   2) 定位到的字符区间换算成行号与行内比例 → 精确的 x/y/w/h；
 *   3) 句子里还标了 word（错别字、病词）的，再把框收窄到那个词上；
 *   4) 定不到就标 located=false —— 宁可不画线，也不把线甩到空白处。
 *
 * 所有坐标最终都是 0~1 的归一化值，与界面/导出同一坐标系。
 */
(function (global) {
  'use strict';

  /* 只保留"字"，用于定位：标点、空格、全半角差异都不参与比对 */
  const norm = s => String(s == null ? '' : s)
    .replace(/[\s\u3000]/g, '')
    .replace(/[，。！？、；：""''（）《》〈〉【】…—·,.!?;:"'()<>\[\]-]/g, '');

  /* 建立"归一化全文 + 每个字属于哪一行、行内第几个字"的索引 */
  function buildIndex(lines) {
    const chars = [];
    const lineNo = [], linePos = [];
    const lineLen = [];
    (lines || []).forEach((l, li) => {
      const t = norm(l.t);
      lineLen[li] = t.length;
      for (let i = 0; i < t.length; i++) {
        chars.push(t[i]);
        lineNo.push(li);
        linePos.push(i);
      }
    });
    return { text: chars.join(''), chars, lineNo, linePos, lineLen, lines: lines || [] };
  }

  /* 在 OCR 全文中定位 quote：
   * ① 原样匹配；② 去掉首尾各 1~2 字再匹配（模型偶尔多抄/漏抄一字）；
   * ③ 容错窗口：滑动等长窗口取相同字最多的位置（相似度 ≥ 0.75 才算） */
  function findRange(idx, quote, all) {
    const q = norm(quote);
    if (!q || !idx.text) return null;
    let at = idx.text.indexOf(q);
    if (at >= 0) {
      if (all) {
        const hits = [];
        while (at >= 0 && hits.length < 40) {
          hits.push({ start: at, end: at + q.length, exact: true });
          at = idx.text.indexOf(q, at + 1);
        }
        return hits;
      }
      return { start: at, end: at + q.length, exact: true };
    }

    for (let cut = 1; cut <= 3; cut++) {
      if (q.length - cut * 2 < 4) break;
      const sub = q.slice(cut, q.length - cut);
      at = idx.text.indexOf(sub);
      if (at >= 0) return { start: at, end: at + sub.length, exact: false };
    }

    /* 容错窗口：只在长句用，短句误匹配代价太大 */
    if (q.length >= 8 && idx.text.length >= q.length) {
      let best = -1, bestHit = 0;
      const win = q.length;
      for (let i = 0; i + win <= idx.text.length; i++) {
        let hit = 0;
        for (let k = 0; k < win; k++) if (idx.text[i + k] === q[k]) hit++;
        if (hit > bestHit) { bestHit = hit; best = i; }
      }
      if (best >= 0 && bestHit / win >= 0.75) return { start: best, end: best + win, exact: false, approx: true };
    }
    return null;
  }

  /* 字符区间 → 行框（归一化） */
  function boxOf(idx, range) {
    const s = range.start, e = range.end - 1;
    const li1 = idx.lineNo[s], li2 = idx.lineNo[e];
    if (li1 === undefined || li2 === undefined) return null;
    const l1 = idx.lines[li1], l2 = idx.lines[li2];
    if (!l1 || !l2) return null;

    const lenOf = li => Math.max(1, idx.lineLen[li] || 1);
    const p1 = idx.linePos[s], p2 = idx.linePos[e];
    const len1 = lenOf(li1), len2 = lenOf(li2);
    let x0 = Number(l1.x0) + (Number(l1.x1) - Number(l1.x0)) * Math.min(1, p1 / len1);
    let x1 = Number(l2.x0) + (Number(l2.x1) - Number(l2.x0)) * Math.min(1, (p2 + 1) / len2);
    if (li2 > li1 && p2 + 1 >= len2) x1 = Number(l2.x1);
    if (x1 <= x0) x1 = Math.min(Number(l2.x1), x0 + 8);

    return {
      x0, x1,
      y0: Number(l1.y0),
      y1: Number(l2.y1),
      line1: li1 + 1, line2: li2 + 1
    };
  }

  function normBox(b, w, h) {
    if (!b || !w || !h) return null;
    let x = b.x0 / w, y = b.y0 / h, ex = b.x1 / w, ey = b.y1 / h;
    x = Math.min(1, Math.max(0, x));
    y = Math.min(1, Math.max(0, y));
    ex = Math.min(1, Math.max(x + 0.004, ex));
    ey = Math.min(1, Math.max(y + 0.008, ey));
    return { x, y, w: ex - x, h: ey - y };
  }

  /* 把一条批注锚定到 OCR 行上；返回是否成功 */
  /* 模型框的纵向中心落在某一行文字上时，把它吸到该行的上下边界。
   * 用途：OCR 把某句认错、但模型框位置本来就对的情况——
   * 这时不该整条丢掉，也不该让它停在原处，而是贴回真实行。 */
  function snapToLine(a, idx, w, h) {
    if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) return false;
    const cy = (Number(a.y) + (Number(a.h) || 0.02) / 2) * h;
    let best = null, bestD = Infinity;
    idx.lines.forEach(l => {
      const y0 = Number(l.y0), y1 = Number(l.y1);
      const c = (y0 + y1) / 2;
      if (cy >= y0 - (y1 - y0) * 0.6 && cy <= y1 + (y1 - y0) * 0.6) {
        const d = Math.abs(cy - c);
        if (d < bestD) { bestD = d; best = l; }
      }
    });
    if (!best) return false;
    const x0 = Math.min(Number(best.x0) + w * 0.01, (Number(a.x) + Number(a.w || 0.1)) * w);
    const box = {
      x0: Math.max(Number(best.x0), Math.min(Number(a.x) * w, Number(best.x1) - 4)),
      x1: Math.min(Number(best.x1), Math.max(x0, (Number(a.x) + Number(a.w || 0.1)) * w)),
      y0: Number(best.y0), y1: Number(best.y1)
    };
    const nb = normBox(box, w, h);
    if (!nb) return false;
    a.x = nb.x; a.y = nb.y; a.w = nb.w; a.h = nb.h;
    a.located = true; a.noLoc = false; a.anchor = 'ai-line';
    return true;
  }

  function anchorOne(a, idx, w, h) {
    const quote = a.quote || a.word || '';
    if (!quote) return false;
    let range = findRange(idx, quote);
    /* 一句话在文中出现两次（学生作文里很常见）：取与模型给的纵坐标最近的那次，
     * 否则两条批注都会钉在第一处，第二条就标错了段落。
     * 模型纵坐标明显在空白区时不参考它，退回"第一次出现"。 */
    if (range && Number.isFinite(a.y)) {
      const hits = findRange(idx, quote, true);
      if (Array.isArray(hits) && hits.length > 1) {
        const maxY = idx.lines.reduce((m, l) => Math.max(m, Number(l.y1)), 0);
        const cy = (Number(a.y) + (Number(a.h) || 0.02) / 2) * h;
        if (cy <= maxY * 1.02) {
          let bestHit = hits[0], bestD = Infinity;
          hits.forEach(hh => {
            const b = boxOf(idx, hh);
            if (!b) return;
            const d = Math.abs((b.y0 + b.y1) / 2 - cy);
            if (d < bestD) { bestD = d; bestHit = hh; }
          });
          range = bestHit;
        }
      }
    }
    if (!range) return false;

    let use = range;
    /* 错别字/病词：quote 是整句，word 才是被点名的词，框收窄到词上 */
    const word = norm(a.word);
    if (word && word.length >= 1 && word.length < range.end - range.start) {
      const qt = idx.text.slice(range.start, range.end);
      const wi = qt.indexOf(word);
      if (wi >= 0) use = { start: range.start + wi, end: range.start + wi + word.length, exact: true };
    }

    const box = boxOf(idx, use);
    if (!box) return false;
    const nb = normBox(box, w, h);
    if (!nb) return false;

    a.x = nb.x; a.y = nb.y; a.w = nb.w; a.h = nb.h;
    a.located = true;
    a.noLoc = false;
    a.anchor = 'ocr';
    a.line = box.line1;
    return true;
  }

  /* 整页锚定：就地修改批注坐标，返回同一下标数组 */
  function anchor(list, ocr) {
    const arr = Array.isArray(list) ? list : [];
    if (!ocr || !Array.isArray(ocr.lines) || !ocr.lines.length) return arr;
    const idx = buildIndex(ocr.lines);
    arr.forEach(a => {
      if (!a) return;
      const ok = anchorOne(a, idx, ocr.w, ocr.h);
      /* OCR 在、但这句话在图上找不到：
       * ① 若模型框本来就压在某一文字行上（OCR 认错字而已），吸到那行继续用；
       * ② 否则标记未定位，只保留右侧卡片——绝不把线甩回空白处。 */
      const snapped = ok ? false : snapToLine(a, idx, ocr.w, ocr.h);
      if (!ok && !snapped) { a.located = false; a.noLoc = true; a.anchor = 'none'; }
    });
    return arr;
  }

  /* 只判断能否定位（导出/校验用，不改坐标） */
  function canLocate(quote, word, ocr) {
    if (!ocr || !ocr.lines) return null;
    const idx = buildIndex(ocr.lines);
    const r = findRange(idx, quote || word || '');
    if (!r) return null;
    const box = boxOf(idx, r);
    return box ? normBox(box, ocr.w, ocr.h) : null;
  }

  const api = { norm, buildIndex, findRange, boxOf, anchor, canLocate };
  global.ZPOCR = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
