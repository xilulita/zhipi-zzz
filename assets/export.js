/* ===== 紫微星 · 导出模块（HTML · A4 分页 / 一键直下） =====
 * 自包含单文件 HTML，每页一个 A4 容器，点击即下载
 */
(function (global) {
  'use strict';

  const A4 = { w: 595.28, h: 841.89 };          // pt
  const PX = { w: 794, h: 1123 };               // 96dpi 下的 A4 像素

  /* ---------- 公共：取数据 ---------- */
  function collect(d) {
    const R = d.result;
    const sc = R.score, lv = R.level;
    const P = (R.essay.paras || []).filter(x => x && x.length > 2);
    const g = (window.ZP.GRADES.find(x => x.id === d.gradeId) || { name: '', total: 100, label: '' });
    const ge = (window.ZP.genreById ? window.ZP.genreById(d.genreId) : (window.ZP.GENRES.find(x => x.id === d.genreId) || { name: '' }));
    return {
      title: R.essay.title || d.name || '作文批改报告',
      stu: (d.note && d.note !== '未命名') ? d.note : '',
      grade: g.name, genre: ge.name, total: g.total, label: g.label,
      words: R.essay.words, paras: P, score: sc, level: lv,
      genreId: d.genreId || '',
      annos: R.annos || [],
      // 统一字段名：兼容 AI 返回的 title/detail/severity 与旧版 t/d/sev
      highlights: (R.report.highlights || []).map(h => ({
        t: h.t || h.title || '', d: h.d || h.detail || h.desc || ''
      })),
      issues: (R.report.issues || []).map(it => ({
        title: it.title || it.t || '',
        dim: it.dim || '',
        sev: it.sev || it.severity || 'low',
        desc: it.desc || it.d || it.detail || '',
        // quote/fix/steps 透传：供「具体问题与修改思路」的改后例句与定制三步思路使用
        quote: it.quote || '',
        fix: it.fix || '',
        steps: Array.isArray(it.steps) ? it.steps.slice() : null,
        ex: it.ex || (it.quote ? `<s>${it.quote}</s>${it.fix ? ' → <b>' + it.fix + '</b>' : ''}` : '')
      })),
      review: R.report.review || '', img: d.img,
      dims: window.ZP.DIMS,
      pages: (d.pages && d.pages.length > 1)
        ? d.pages.map((pg, i) => ({ img: pg.img, w: pg.w, h: pg.h, page: i + 1 }))
        : null,
      dimComments: R.report.dimComments || {},
      // 优先取调用方（buildExportData）注入的字段，其次回落到 AI 报告字段
      polished: d.polished || R.report.polished || R.essay.polished || (R.essay.paras || []),
      drills: d.drills || R.report.drills || [],
      genreTips: d.genreTips || R.report.genreTips || [],
      outline: d.outline || R.report.outline || null
    };
  }


  /* 块渲染专用样式（与网页版一致的视觉语言） */
  /* ================= 统一导出样式（各页共用，确保版式一致） ================= */
  const EXPORT_CSS = `
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{margin:0;background:#fff;font-family:"PingFang SC","Microsoft YaHei",sans-serif;color:#22242b}

  /* ---- 品牌头 ---- */
  .brand{display:flex;align-items:center;gap:9px;margin-bottom:12px}
  .brand .lg{width:30px;height:30px;border-radius:9px;flex:0 0 30px;
    background:linear-gradient(135deg,#6366f1,#a855f7);color:#fff;font-size:17.8px;font-weight:800;
    display:flex;align-items:center;justify-content:center}
  .brand .nm{font-size:15.4px;font-weight:800;letter-spacing:.6px;line-height:1.2}
  .brand .rt{font-size:10.7px;color:#a4a9b6;line-height:1.6;white-space:nowrap}
  .brand .bmark{margin-left:auto;display:flex;align-items:center;gap:8px}
  .brand{padding-bottom:6px}
  .brand .bmark .nm{font-size:15.4px;font-weight:800;letter-spacing:.6px;line-height:1.2}
  .h1{font-size:27.3px;font-weight:800;letter-spacing:1px;margin:0 0 7px;line-height:1.3;word-break:break-word}
  .meta{font-size:11.9px;color:#8a90a0;margin-bottom:14px;line-height:1.7}

  /* ---- 分数条 ---- */
  .headrow{display:flex;align-items:flex-start;gap:22px;margin-bottom:12px;padding-right:2px}
  .headrow .hl{flex:1;min-width:0;padding-right:6px}
  .headrow .h1{margin-top:0}
  .headrow{align-items:center}
  .score{flex:0 0 auto;display:flex;align-items:center;gap:11px;flex-wrap:nowrap;
    background:linear-gradient(120deg,#f7f7ff,#fdf8ff);border:1px solid #e9e6fb;
    border-radius:11px;padding:12px 18px;white-space:nowrap;min-width:210px}
  .score .num{font-size:35.6px;font-weight:800;color:#5b5ce2;line-height:1}
  .score .den{font-size:14.3px;color:#b0b4c0;align-self:flex-end;padding-bottom:4px}
  .score .lv{margin-left:10px;padding-left:13px;border-left:1px solid #e6e3fb;text-align:left}
  .score .lv b{display:block;font-size:13.7px;color:#2a2c35;line-height:1.4;margin-bottom:2px}
  .score .lv span{font-size:10.7px;color:#9aa0ad;line-height:1.45}

  /* ---- 区块标题 ---- */
  .sec{font-size:16.1px;font-weight:800;margin:18px 0 9px;padding-left:9px;
    border-left:3.5px solid #5b5ce2;line-height:1.3}
  .sec:first-child{margin-top:0}
  .sec .tag{font-size:10.2px;font-weight:500;color:#9aa0ad;margin-left:7px}

  /* ================= 白板页：与软件内 board-frame 同一套视觉 ================= */
  /* 背景板：软件内 canvas-wrap 的渐变 + 点阵 */
  .pagewrap.pg-board{
    background:
      radial-gradient(circle at 50% 0%, rgba(255,255,255,.92), rgba(255,255,255,0) 62%),
      linear-gradient(180deg,#f4f6fa,#eaeef5) !important;
  }
  .pagewrap.pg-board::before{
    content:"";position:absolute;inset:0;pointer-events:none;
    background-image:radial-gradient(#d5d9e6 1px,transparent 1px);
    background-size:24px 24px;opacity:.16;
  }
  .pagewrap.pg-cover{
    background:linear-gradient(180deg,#fbfcff,#f4f6fb) !important;
  }

  /* 三列：左卡列 | 作文纸 | 右卡列，居中且左右留白对称 */
  .board3{
    position:relative;display:flex;align-items:flex-start;justify-content:center;
    width:100%;max-width:100%;margin:0 auto;gap:var(--gap,22px);box-sizing:border-box;
    margin-left:auto;margin-right:auto;
  }
  .board3 .col-side{
    position:relative;flex:0 0 auto;align-self:stretch;min-width:0;
  }
  .board3 .shot{
    position:relative;flex:0 0 auto;align-self:flex-start;
    border-radius:6px;background:#fff;overflow:visible;
    box-shadow:0 1px 3px rgba(20,23,45,.07),0 10px 30px rgba(20,23,45,.10);
  }
  .board3 .shot img{display:block;width:100%;height:100%;object-fit:fill;border-radius:5px}

  /* 图内划线痕迹 */
  .mk{position:absolute;border-radius:2px;box-sizing:border-box}
  .mk .mark-no,.mk-no{
    position:absolute;top:50%;transform:translateY(-50%);
    width:15px;height:15px;border-radius:50%;color:#fff;
    font-size:9.4px;font-weight:800;display:flex;align-items:center;justify-content:center;
    line-height:1;box-shadow:0 1px 4px rgba(20,23,45,.22);z-index:3;letter-spacing:0;
  }
  .mk .mark-no.left,.mk-no.left{left:-18px}
  .mk .mark-no.right,.mk-no.right{right:-18px}

  /* 批注卡：结构对齐软件内 .anno（彩色渐变底 + 编号 + 类型标签 + 正文） */
  .side-card{
    position:absolute;left:0;right:0;box-sizing:border-box;
    background:linear-gradient(180deg,#fff,#fff);
    border:1px solid #e9ebf2;border-radius:11px;
    padding:8px 10px 9px;
    box-shadow:0 1px 2px rgba(20,23,45,.04),0 4px 14px rgba(20,23,45,.05);
    word-break:break-word;overflow-wrap:anywhere;
  }
  .side-card .sc-head{display:flex;align-items:center;gap:5px;margin-bottom:5px;line-height:1}
  .side-card .sc-no{
    flex:0 0 15px;width:15px;height:15px;border-radius:50%;color:#fff;
    font-size:9.4px;font-weight:800;display:flex;align-items:center;justify-content:center;
    line-height:1;letter-spacing:0;
  }
  .side-card .sc-lb{
    display:inline-block;font-size:9.6px;font-weight:700;letter-spacing:.2px;
    padding:1.5px 6px;border-radius:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  }
  .side-card .sc-tx{
    font-size:10.4px;line-height:1.62;color:#4a4d57;
    word-break:break-word;overflow-wrap:anywhere;
  }
  .side-card .sc-tx b{color:#1a1b1f;font-weight:700}
  .side-card .sc-tx u{text-decoration-color:#8b5cf6;text-underline-offset:2px}

  /* 按类型着色，与软件内 .anno.err / .polish / .good / .dele 一致 */
  .side-card.err{background:linear-gradient(180deg,#fffbfb,#fff);border-color:#f6e3e2}
  .side-card.err .sc-lb{color:#d94a44;background:#fdeeee}
  .side-card.err .sc-tx b{box-shadow:inset 0 -7px 0 rgba(226,85,79,.14)}
  .side-card.polish{background:linear-gradient(180deg,#fffdf6,#fff);border-color:#f4ead2}
  .side-card.polish .sc-lb{color:#a97a10;background:#fdf6e6}
  .side-card.polish .sc-tx b{box-shadow:inset 0 -7px 0 rgba(217,162,35,.16)}
  .side-card.good{background:linear-gradient(180deg,#f9fdfb,#fff);border-color:#ddf0e7}
  .side-card.good .sc-lb{color:#1e8f60;background:#eaf7f1}
  .side-card.good .sc-tx b{box-shadow:inset 0 -7px 0 rgba(34,160,107,.13)}
  .side-card.dele{background:linear-gradient(180deg,#fcfaff,#fff);border-color:#ece3fb}
  .side-card.dele .sc-lb{color:#7c5cf0;background:#f3ecfd}
  .side-card.dele .sc-tx b{box-shadow:inset 0 -7px 0 rgba(139,92,246,.13)}

  /* 引线层 */
  .board3 .anno-lines{position:absolute;left:0;top:0;pointer-events:none;overflow:visible;z-index:1}

  /* 页脚说明 */
  .pg-cap{
    margin-top:10px;text-align:center;font-size:10px;color:#9aa0ad;letter-spacing:.3px;
  }

  /* ---- 页码 ---- */
  .pagefoot{position:absolute;left:0;right:0;bottom:8px;text-align:center;
    font-size:9px;color:#c2c6d2;letter-spacing:.4px}

  /* ---- Tab 导航条 ---- */
  .tabbar{display:flex;gap:6px;margin:0 0 12px;padding:4px;background:#f4f5fa;border-radius:10px}
  .tabbar .tb{flex:1;text-align:center;font-size:11.9px;font-weight:600;color:#8a90a0;
    padding:7px 4px;border-radius:7px;white-space:nowrap}
  .tabbar .tb.on{background:#fff;color:#5b5ce2;font-weight:800;
    box-shadow:0 1px 4px rgba(20,23,45,.10)}

  /* ---- 四维 ---- */
  .dims{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:start}
  .dim{border:1px solid #eef0f6;border-radius:10px;padding:11px 13px;min-width:0}
  .dim .h{display:flex;align-items:center;gap:7px;font-size:13.1px;font-weight:800;margin-bottom:6px}
  .dim .h .dot{width:8px;height:8px;border-radius:2px;flex:0 0 8px}
  .dim .h .v{margin-left:auto;font-size:14.9px;font-weight:800;white-space:nowrap}
  .dim .h .v small{font-size:10.7px;font-weight:600;color:#b4b9c4}
  .dim .bar{height:5px;border-radius:9px;background:#f0f1f6;overflow:hidden;margin-bottom:6px}
  .dim .bar i{display:block;height:100%;border-radius:9px}
  .dim .c{font-size:10.9px;line-height:1.6;color:#6b7080;word-break:break-word}

  /* ---- 列表 ---- */
  .li{padding:9px 0;border-bottom:1px dashed #eef0f6;font-size:12.1px;line-height:1.7;color:#4a4d57;
    word-break:break-word}
  .li:last-child{border-bottom:none;padding-bottom:2px}
  .li b{color:#1a1b1f;font-size:12.6px}
  .li .sev{font-size:9.5px;padding:1px 6px;border-radius:4px;background:#f2f4f9;color:#8a90a0;
    margin-left:6px;vertical-align:2px;white-space:nowrap}
  .li .ex{margin-top:5px;padding:6px 9px;background:#fafbfd;border-left:2.5px solid #e4e7ef;
    font-size:11.1px;color:#6b7080;border-radius:0 5px 5px 0;line-height:1.6}
  .li .ex s{color:#b3b8c4}
  .li .ex b{color:#1e8f60;font-size:11.1px}

  /* ================= 写作思路：参考提纲 + 具体问题与修改思路 ================= */
  /* 区块一：外框浅灰蓝，标题带圆点，内部为纵向时间轴 */
  .ol-sec{
    border:1px solid #e6e9f2;border-radius:12px;background:#f7f9fd;
    padding:14px 16px 16px;margin-bottom:14px;
  }
  .ol-t{display:flex;align-items:center;gap:7px;font-size:14px;font-weight:800;
    color:#2f6bdd;margin:0 0 5px;line-height:1.3}
  .ol-t .dot{width:7px;height:7px;border-radius:50%;background:#3b82f6;flex:0 0 7px}
  .ol-sub{font-size:10.6px;color:#8f96a8;line-height:1.7;margin:0 0 12px;padding-left:14px}
  .ol-sub .ol-br{display:block;margin-top:5px;color:#9aa2b4}

  /* 时间轴：左侧节点标签 + 中间竖线 + 右侧白卡 */
  .ol-flow{position:relative;padding-left:60px}
  .ol-flow::before{content:"";position:absolute;left:47px;top:12px;bottom:12px;
    width:1.5px;background:#dfe5f2}
  .ol-row{position:relative;margin-bottom:10px}
  .ol-row:last-child{margin-bottom:0}
  .ol-row .tag{
    position:absolute;left:-60px;top:2px;width:52px;text-align:center;
    font-size:10.4px;font-weight:700;line-height:20px;height:20px;border-radius:5px;
    letter-spacing:.3px;z-index:2;
  }
  .ol-row .tag::after{
    content:"";position:absolute;right:-9px;top:9px;width:9px;height:1.5px;background:#dfe5f2;
  }
  .ol-row .tag.s1{color:#3b82f6;background:#e8f0fe}
  .ol-row .tag.s2{color:#18885f;background:#e6f6ee}
  .ol-row .tag.s3{color:#c2760c;background:#fdf3e2}
  .ol-row .body{
    background:#fff;border:1px solid #e8ecf5;border-radius:9px;
    padding:9px 12px;font-size:11.4px;line-height:1.78;color:#4a4f5e;
  }
  .ol-row .body .lead{color:#2a2f3d;font-weight:700;margin-bottom:5px;display:block}
  .ol-row .body .item{display:flex;gap:6px;margin-top:4px;align-items:flex-start}
  .ol-row .body .item .n{
    flex:0 0 14px;height:14px;border-radius:50%;background:#eef2fb;color:#5f6b85;
    font-size:9px;font-weight:700;line-height:14px;text-align:center;margin-top:2px;
  }
  .ol-row .body .item span:last-child{flex:1;min-width:0;word-break:break-word}
  .ol-row .body .ex{
    margin-top:6px;padding:6px 9px;background:#f8fafd;border-radius:6px;
    font-size:10.8px;color:#6f7891;line-height:1.65;
  }
  .ol-row .body .ex em{font-style:normal;color:#8f96a8}

  /* 区块二：问题卡片（纸白底 + 靛蓝竖条 + 分区小标题，各部分颜色区分，与界面一致） */
  .fx-head{font-size:14.6px;font-weight:800;color:#2a2c35;margin:18px 0 5px;
    padding-left:9px;border-left:3.5px solid #5b5ce2;line-height:1.3}
  .fx-sub{font-size:10.6px;color:#8f96a8;line-height:1.65;margin:0 0 10px;padding-left:12px}
  .fx-list{margin-top:2px}
  .fx{
    background:#fff;
    border:1px solid #e7e9f2;border-left:3.5px solid #5b5ce2;
    border-radius:10px;padding:12px 14px 13px;margin-bottom:10px;
  }
  .fx:last-child{margin-bottom:0}
  .fx-h{font-size:12.6px;font-weight:800;color:#23263a;line-height:1.7;margin-bottom:7px;
    display:flex;align-items:baseline;gap:7px}
  .fx-h .n{flex:0 0 17px;height:17px;border-radius:5px;background:#5b5ce2;color:#fff;
    font-size:10px;font-weight:800;line-height:17px;text-align:center;align-self:center}
  .fx-sec{margin-bottom:8px}
  .fx-sec:last-child{margin-bottom:0}
  .fx-lb{display:inline-block;font-size:9.6px;font-weight:800;letter-spacing:.6px;
    padding:2px 8px;border-radius:4px;margin-bottom:5px}
  .fx-lb.lb-issue{color:#b06a10;background:#fdf3e2}
  .fx-lb.lb-how{color:#4a4bd8;background:#eeeefc}
  .fx-lb.lb-demo{color:#0e7f86;background:#e4f5f6}
  .fx-d{font-size:11.2px;line-height:1.75;color:#8a6a3a}
  .fx-step{display:flex;gap:7px;font-size:11.2px;line-height:1.7;color:#41466b;
    margin-bottom:4px;align-items:flex-start}
  .fx-step:last-child{margin-bottom:0}
  .fx-step .sn{
    flex:0 0 14px;height:14px;border-radius:50%;background:#e4e4fa;color:#4a4bd8;
    font-size:9px;font-weight:700;line-height:14px;text-align:center;margin-top:2px;
  }
  .fx-step span:last-child{flex:1;min-width:0;word-break:break-word}
  .fx-step b{color:#4a4bd8;font-weight:700}
  .fx-fix{font-size:11px;line-height:1.7;padding:6px 9px;border-radius:6px;
    background:#e9f7f4;color:#0d6e66;font-weight:600;word-break:break-word}

  /* ---- 小练笔 ---- */
  .drill{border:1px solid #eef0f6;border-radius:10px;padding:12px 14px;margin-bottom:10px}
  .drill .h{display:flex;align-items:center;gap:7px;margin-bottom:6px}
  .drill .n{width:18px;height:18px;flex:0 0 18px;border-radius:50%;
    background:linear-gradient(135deg,#6366f1,#a855f7);color:#fff;font-size:10.7px;
    font-weight:800;display:flex;align-items:center;justify-content:center}
  .drill .t{font-size:13.1px;font-weight:800;color:#2a2c35;min-width:0;word-break:break-word}
  .drill .t em{font-style:normal;font-size:10.9px;color:#8a90a0;margin-left:5px;font-weight:500}
  .drill .iss{font-size:10.9px;color:#b8730a;background:#fff8ec;border-radius:6px;
    padding:3px 8px;margin-bottom:7px;display:inline-block;line-height:1.5}
  .drill-note{font-size:11px;line-height:1.7;color:#7c8497;background:#f7f8fc;
    border:1px solid #eef0f6;border-radius:8px;padding:8px 11px;margin:0 0 10px}
  /* 分区色块：练什么（琥珀）/ 怎么写（靛蓝）/ 素材积累（纸白列表）/ 练笔任务（青绿） */
  .drill .r{font-size:11.3px;line-height:1.72;color:#4a4d57;display:flex;gap:8px;
    align-items:flex-start;border-radius:7px;padding:7px 10px;margin-bottom:6px}
  .drill .r .kk,.drill .mat .kk{flex:0 0 auto;font-size:9.4px;font-weight:800;
    border-radius:4px;padding:1.5px 6px;line-height:1.5;margin-top:1px;white-space:nowrap}
  .drill .r span:last-child{flex:1;min-width:0;word-break:break-word}
  .drill .r.prob{background:#fdf4e9;border-left:3px solid #e8a33d}
  .drill .r.prob .kk{color:#b8730a;background:#fbe8cd}
  .drill .r.prob span:last-child{color:#8a6a3a}
  .drill .r.idea{background:#eeeefc;border-left:3px solid #5b5ce2}
  .drill .r.idea .kk{color:#4a4bd8;background:#e0e0f8}
  .drill .r.idea span:last-child{color:#41466b}
  .drill .mat{background:#fbfaf6;border:1px solid #f0ece0;border-left:3px solid #c9a05c;
    border-radius:7px;padding:7px 10px;margin-bottom:6px}
  .drill .mat .kk{display:inline-block;color:#9a742c;background:#f5ecd8;margin-bottom:5px}
  .drill .mat ul{margin:0;padding:0;list-style:none}
  .drill .mat li{position:relative;padding-left:12px;font-family:"Songti SC","SimSun",serif;
    font-size:11.2px;line-height:1.8;color:#5d5646;margin-bottom:3px;word-break:break-word}
  .drill .mat li:last-child{margin-bottom:0}
  .drill .mat li::before{content:"";position:absolute;left:1px;top:9px;width:4px;height:4px;
    border-radius:50%;background:#c9a05c}
  .drill .r.task{background:#e9f7f4;border-left:3px solid #17a2a8;margin-bottom:0}
  .drill .r.task .kk{color:#0e7f86;background:#d2eef0}
  .drill .r.task span:last-child{color:#0d6e66;font-weight:600}
  .drill .r.demo{background:#eef2fd;border-left:3px solid #5b7fd4}
  .drill .r.demo .kk{color:#3f5fa8;background:#dbe4fa}
  .drill .r.demo span:last-child{color:#40507a;font-family:"Songti SC","SimSun",serif;font-size:11px}

  /* ---- 总评 / 润色稿 ---- */
  /* ---- 错别字汇总：只呈现「错 → 对」 ---- */
  .typo-grid{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 4px}
  .typo{display:inline-flex;align-items:center;gap:6px;padding:4px 11px;border-radius:8px;
    background:#fdf3f2;border:1px solid #f4e1de;font-size:12.6px;line-height:1.6}
  .typo s{color:#d94a44;text-decoration-thickness:1.6px;text-underline-offset:3px}
  .typo i{font-style:normal;color:#c2a49f;font-size:11.5px}
  .typo b{color:#1e7a52;font-weight:700}
  .review{font-size:13.4px;line-height:2.1;text-align:justify;color:#3a3d47}
  .review p{margin:0 0 9px;text-indent:2em}
  .review b{color:#5b5ce2}
  /* 不再固定 min-height：原来 940px 会让短文下方留出大片空白。
     改为按内容自然高度，只在打印分页时保持整块不被切断。 */
  .paper-txt{background:#fff;border:1px solid #ecebe4;border-radius:10px;padding:36px 40px}
  /* 润色稿高亮：四类手法配色，与界面 TECH_MARKS 一致（m3 紫 / m2 蓝 / m1 橙 / m4 绿） */
  .paper-txt mark.ph{color:inherit;padding:0 2px;border-radius:3px;
    box-decoration-break:clone;-webkit-box-decoration-break:clone}
  .paper-txt mark.ph-rhetoric{color:#7a4fa8;background:rgba(139,110,192,.16)}
  .paper-txt mark.ph-sense{color:#1f6f8b;background:rgba(76,158,182,.16)}
  .paper-txt mark.ph-action{color:#b3541e;background:rgba(214,138,74,.18)}
  .paper-txt mark.ph-theme{color:#2f7d5c;background:rgba(72,150,116,.16)}
  /* 本次使用的润色手法（导出版）：标题行 + 圆点条目 + 胶囊标签 */
  .ptech-head{display:flex;align-items:center;gap:10px;margin:22px 0 10px}
  .ptech-head h4{margin:0;font-size:14px;font-weight:800;color:#2b3038;white-space:nowrap}
  .ptech-head i{flex:1;height:0;border-top:1px dashed #dcd8ca}
  .ptech-head span{font-size:11px;color:#9aa1ad;white-space:nowrap}
  .ptech-list{margin:0;padding:0;list-style:none}
  .ptech-list li{position:relative;padding-left:14px;font-size:12.4px;line-height:1.85;color:#5d6470;
    text-align:justify;margin-bottom:8px}
  .ptech-list li::before{content:"";position:absolute;left:1px;top:9px;width:5px;height:5px;border-radius:50%;
    background:var(--c,#c9a05c)}
  .ptech-list b{display:inline-block;font-size:11.4px;font-weight:600;color:var(--c);
    background:color-mix(in srgb,var(--c) 10%,#fff);border:1px solid color-mix(in srgb,var(--c) 26%,#e8e2d4);
    border-radius:4px;padding:0 5px;margin-right:5px;vertical-align:1px}
  @media print{ .paper-txt mark.ph{ -webkit-print-color-adjust:exact; print-color-adjust:exact } }
  /* ---- 本次润色说明 ---- */
  .pn-head{font-size:14px;font-weight:800;color:#2a2c35;margin:22px 0 5px;
    padding-left:9px;border-left:3.5px solid #4aa96c;line-height:1.3}
  .pn-sub{font-size:10.6px;color:#8f96a8;line-height:1.65;margin:0 0 10px;padding-left:12px}
  .pn-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}
  /* 润色手法按类别配色，与界面同一套 */
  .pn.k-rhetoric{background:#fbf7fe;border-color:#eee3f8}
  .pn.k-rhetoric .pn-n{color:#7b45b8}
  .pn.k-sense{background:#f6fbf8;border-color:#dcefe4}
  .pn.k-sense .pn-n{color:#1f7a52}
  .pn.k-action{background:#fffaf3;border-color:#f6e9d6}
  .pn.k-action .pn-n{color:#a56a12}
  .pn.k-theme{background:#f5f9fe;border-color:#dde8f6}
  .pn.k-theme .pn-n{color:#1f5f9a}
  .pn{border:1px solid #e9eef4;border-radius:9px;padding:9px 11px;background:#fbfcfe}
  .pn-n{font-size:11.6px;font-weight:800;color:#1f6b8a;margin-bottom:3px;display:flex;align-items:center;gap:5px}
  .pn-n::before{content:"·";color:#4aa96c;font-weight:900;font-size:15px;line-height:1}
  .pn-d{font-size:10.7px;line-height:1.7;color:#5b6472}
  .pn-s{margin-top:5px;font-size:10.5px;line-height:1.65;color:#7a8194;
    background:#f4f7fb;border-radius:5px;padding:5px 7px;word-break:break-word}
  .paper-txt .t{text-align:center;font-family:"Songti SC","SimSun",serif;font-size:19.5px;
    font-weight:800;margin-bottom:12px;letter-spacing:1.2px}
  .paper-txt p{font-family:"Songti SC","SimSun",serif;font-size:15.2px;line-height:2.4;
    text-indent:2em;margin:0 0 10px;text-align:justify;color:#33363f;word-break:break-word}
  /* 书信/演讲格式行：称呼顶格，「敬礼」顶格，署名与日期靠右下 */
  .paper-txt p.k-salute,.paper-txt p.k-wishb{text-indent:0}
  .paper-txt p.k-greet,.paper-txt p.k-wisha{text-indent:2em}
  .paper-txt p.k-sign,.paper-txt p.k-date{text-indent:0;text-align:right;padding-right:2em;margin-bottom:0}
  .paper-txt p.k-date{margin-bottom:10px}
  .fmt-note{margin:8px 2px 0;font-size:10.6px;color:#9a958c;letter-spacing:.02em}
  `;

  const CSS_BLOCKS = EXPORT_CSS;

  /* ---------- 样式（A4 内页通用） ---------- */
  const CSS = ``;   /* 已废弃：统一使用 EXPORT_CSS */

  // ===== 块清单：每项可独立渲染、独立分页，不会被切开 =====
  /* 找出块内可安全断开的位置。
     规则：只在"完整的条目元素"之间切（.li / .note / .stp / .dim / .drill / .tipbox 等），
     条目内部的标题与正文绝不允许被拆开。 */
  function findCuts(el, totalH) {
    const baseTop = el.getBoundingClientRect().top;
    const cuts = [];
    const orphans = [];
    const ITEM = /(^|\s)(li|note|stp|dim|drill|tipbox|sec|card|fl|li-row|block)(\s|$)/;

    const yOf = node => Math.round(node.getBoundingClientRect().top - baseTop);
    const hOf = node => node.getBoundingClientRect().height;

    const addCut = node => {
      const y = yOf(node);
      if (hOf(node) >= 26 && y > 40 && y < totalH - 40) cuts.push(y);
      if (node.classList && node.classList.contains('sec')) {
        orphans.push(Math.round(node.getBoundingClientRect().bottom - baseTop));
      }
    };

    const walk = (node, depth) => {
      if (depth > 3) return;
      [...node.children].forEach(k => {
        const cls = String(k.className || '');
        const isItem = ITEM.test(cls);
        // 条目本身可以作为切点（在它之前断开），但不再往里切
        if (isItem) {
          addCut(k);
          // .li 这类条目内部还有嵌套时，只在"下一个条目"处切，不进入内部
          if (k.dataset && k.dataset.atomic === '1') return;
          return;
        }
        // 非条目容器（如 .card 的内容包裹层）继续下钻
        if (k.children.length) walk(k, depth + 1);
        else addCut(k);
      });
    };

    walk(el, 0);

    const bad = new Set(orphans);
    return [...new Set(cuts)]
      .filter(y => !bad.has(y) && !bad.has(y + 1) && !bad.has(y - 1))
      .sort((a, b) => a - b);
  }

  function getBlocks(o) {
    // 页面顺序（按优先级）：
    //   封面 → 第1页白板 → 第2页白板 → …（每页独立）
    //   → 全文概览 → 写作思路 → 小练笔 → 润色后文章（每 Tab 起始占新页，超出续页）
    const list = [
      { id: 'cover',  html: secCover(o), cover: true, fullPage: true, atomic: true },
      ...secBoardBlocks(o),
      { id: 'tabOverview', html: tabOverview(o), fullPage: true, tab: true },
      { id: 'tabOutline',  html: tabOutline(o),  fullPage: true, tab: true },
      { id: 'tabDrill',    html: tabDrill(o),    fullPage: true, tab: true },
      { id: 'tabPolish',   html: tabPolish(o),   fullPage: true, tab: true }
    ];
    return list.filter(b => b.html && b.html.trim());
  }

  /* ---- 四个 Tab 页：各自内容连续排布，装不下自动续页 ---- */
  function tabBar(active) {
    const tabs = [
      { k: 'outline',  n: '写作思路' },
      { k: 'drill',    n: '小练笔' },
      { k: 'polish',   n: '润色后文章' }
    ];
    return `<div class="tabbar">${tabs.map(t =>
      `<span class="tb ${t.k === active ? 'on' : ''}">${t.n}</span>`).join('')}</div>`;
  }

  /* 全文概览：已取消。
   * 四维评分 / 文章亮点 / 教师总评已并入封面（标题下方），问题栏与软件内
   * 「批改报告」不对应，因此不再单独成块，避免同一内容在导出里出现两次。 */
  function tabOverview(o) {
    return '';
  }

  function tabOutline(o) {
    return `<div class="tabpage">${tabBar('outline')}
      ${secOutline(o)}
    </div>`;
  }

  function tabDrill(o) {
    return `<div class="tabpage">${tabBar('drill')}
      ${secDrills(o)}
    </div>`;
  }

  function tabPolish(o) {
    return `<div class="tabpage">${tabBar('polish')}
      ${secPolish(o)}
    </div>`;
  }

  /* 封面：标题 + 评分条（仅第一页） */
  function secCover(o) {
    // 封面首页：标题 → 四维评分 → 教师总评
    // 「文章亮点」已按需求移除，表扬融入四维评语与总评，不再单列。
    return `<div class="cover">
      ${secHead(o)}
      ${secDims(o)}
      ${secTypos(o)}
      ${secReview(o)}
    </div>`;
  }

  function secHead(o) {
    // 标题左、分数右（同一行，分数靠右上角）
    return `<div class="headrow">
      <div class="hl">
        <h1 class="h1">${esc(o.title)}</h1>
        <div class="meta">${esc([o.stu, o.grade, o.genre].filter(Boolean).join(' · '))}　|　${o.words} 字 · ${o.paras.length} 段</div>
      </div>
      ${secScore(o)}
    </div>`;
  }

  function secScore(o) {
    return `<div class="score">
      <span class="num">${o.score.total}</span><span class="den">/ ${o.total}</span>
      <span class="lv"><b>${o.level.name} · ${o.level.desc}</b><span>${esc([o.grade, o.label].filter(Boolean).join(' ') || '评分要求')}</span></span>
    </div>`;
  }

  /* 白板拆成多块：标题块 + 每页一块，便于逐页排版与自动续页 */
  /* 白板按页拆块：一页一块，各自独占一页，绝不缩放、绝不跨页切开 */
  function secBoardBlocks(o) {
    const pages = (o.pages && o.pages.length > 1)
      ? o.pages.map(pg => ({ img: pg.img, w: pg.w, h: pg.h, page: pg.page,
          annos: o.annos.filter(a => (a.page || 1) === pg.page) }))
      : [{ img: o.img, w: o.imgW, h: o.imgH, page: 1, annos: o.annos }];

    return pages.map((pg, i) => ({
      id: 'board' + i,
      html: boardPageHTML(pg, pages.length, { availW: o.boardW || BOARD.w, availH: o.boardH || BOARD.h }),
      atomic: true,          // 白板不可切分
      board: true,           // 标记：渲染后需要做真实测量排版
      fullPage: true,        // 每页白板独占一页
      pageData: pg,
      geometry: null,        // 测量阶段回填
      totalPages: pages.length,
      pageBreakBefore: i > 0
    }));
  }

/* ============ 白板页：真实测量排版（所见即所得） ============
 * 思路：不做高度估算。先把两侧批注卡真实插进 DOM，用 offsetHeight 量出真高，
 * 再按"中心对齐各自划线 → 自上而下消重叠 → 底部溢出上推"摆放。
 * 列宽按可用宽度自适应，吃满页面横向空间，两侧留白对称。
 */

/* 页面尺寸（96dpi 像素） —— 与软件内 board-frame 同一视觉语言 */
const PAGE = { w: 794, h: 1123 };
  /* 白板可用区：把 A4 的页边距与区块内边距都扣掉后剩下的像素，
   * 纸张与批注列就铺满这块区域，两侧白边只剩走线间隙。 */
  const BOARD = {
    w: Math.round(PAGE.w - 23 * 2 - 6 * 2),   // 794 - 打印边距 - 区块内边距 ≈ 736
    h: Math.round(PAGE.h - 23 * 2 - 22)       // 1123 - 上下页边距 - 区块上下 padding ≈ 1055
  };

/* 构图：算出纸张宽高与两侧列宽，保证 纸 + 两列 + 间隙 ≤ 可用宽 */
function boardGeometry(pg, opts) {
  const o = opts || {};
  const availW = o.availW || 900;
  const availH = o.availH || 1000;
  const ratio = (pg.h && pg.w) ? (pg.h / pg.w) : 1.35;
  const safeRatio = Math.max(0.2, ratio);

  const GAP = o.gap == null ? 12 : o.gap;          // 卡片与纸张之间的留白（走线空间）
  // 纸张高度上限：占可用高的 96%，给卡片上下溢出留一点余地
  /* 纸张高度上限：白板页是独立整页，纸张可以几乎占满整页高度，
   * 只留很少余量给两侧卡片的溢出与页码。 */
  const maxPaperH = o.maxPaperH || Math.round(availH * 0.995);

  /* 目标：两侧白边尽可能窄，同时图片完整不裁切、纸张与批注都够大。
   *
   * 分配规则（高度是硬约束，宽度在高度允许范围内分配）：
   *  · 纸张宽度 = min(按高度算出的最大宽度, 可用宽的 54%)
   *    ——上限用 54% 而不是"能多宽就多宽"：竖幅稿按高度算出的宽度会接近
   *    可用宽，纸张会挤掉批注列；54% 能让纸张够大、批注列也读得清。
   *  · 余下宽度全部分给两列，白边只剩下纸张与卡片之间的走线间隙。
   *  · 批注列低于可读下限时，把纸收窄，优先保证批注可读。 */
  const MIN_COL = o.minCol || 132;                 // 批注列最小可用宽
  const PAPER_RATIO = o.paperRatio || 0.62;        // 纸张占可用宽的目标比例

  const byH = maxPaperH / safeRatio;               // 按高度算出的最大纸宽
  const byRatioW = Math.round(availW * PAPER_RATIO);

  let paperW = Math.floor(Math.min(byH, byRatioW));
  paperW = Math.max(240, paperW);
  let paperH = Math.round(paperW * safeRatio);
  if (paperH > maxPaperH) { paperH = maxPaperH; paperW = Math.round(paperH / safeRatio); }

  // 余下宽度平分给两列 —— 直接吃满可用宽，两侧只留 GAP
  let sideW = Math.floor((availW - paperW - GAP * 2) / 2);
  if (sideW < MIN_COL) {
    sideW = MIN_COL;
    paperW = Math.max(240, availW - sideW * 2 - GAP * 2);
    paperH = Math.round(paperW * safeRatio);
    if (paperH > maxPaperH) {
      paperH = maxPaperH; paperW = Math.round(paperH / safeRatio);
      sideW = Math.max(MIN_COL, Math.floor((availW - paperW - GAP * 2) / 2));
    }
  }

  return {
    availW, availH, colW: sideW, gap: GAP, ratio: safeRatio,
    paperW, paperH,
    colH: Math.max(paperH, availH),
    totalW: Math.min(availW, paperW + sideW * 2 + GAP * 2)
  };
}

/* 生成白板页 HTML（无绝对定位，卡片先按真实流布好，交给 placeCards 摆放） */
function boardPageHTML(pg, totalPages, opts) {
  const o = opts || {};
  const g = boardGeometry(pg, o);
  const annos = pg.annos || [];
  // 只有坐标完整且有限的批注才画到纸面上；未定位的只出现在两侧卡片里
  const valid = annos.filter(a => a.located !== false
    && Number.isFinite(a.x) && Number.isFinite(a.y)
    && Number.isFinite(a.w) && Number.isFinite(a.h));
  const left = valid.filter(a => a.side !== 'right').sort((x, z) => x.y - z.y);
  // 未定位的批注不画纸面标记，但仍要作为卡片呈现，学生才能读到这条意见
  const unloc = annos.filter(a => valid.indexOf(a) < 0);
  left.push(...unloc.filter(a => a.side !== 'right'));
  const right = valid.filter(a => a.side === 'right')
    .concat(unloc.filter(a => a.side === 'right'))
    .sort((x, z) => (Number.isFinite(x.y) ? x.y : 0.5) - (Number.isFinite(z.y) ? z.y : 0.5));
  const marks = markLayerHTML(pg, g, valid);
  const cap = totalPages > 1
    ? `第 ${pg.page} / ${totalPages} 页 · ${annos.length} 条批注`
    : `${annos.length} 条批注`;

  return `<div class="board3" data-page="${pg.page || 1}"
      style="--paperW:${g.paperW}px;--paperH:${g.paperH}px;--colW:${g.colW}px;--gap:${g.gap}px">
    <div class="col-side left" data-side="left" style="width:${g.colW}px">${left.map(a => annoCardHTML(a)).join('')}</div>
    <div class="shot" style="width:${g.paperW}px;height:${g.paperH}px">
      <img src="${pg.img}" alt="" style="width:100%;height:100%;display:block;object-fit:fill">
      ${marks}
    </div>
    <div class="col-side right" data-side="right" style="width:${g.colW}px">${right.map(a => annoCardHTML(a)).join('')}</div>
  </div>
  <div class="pg-cap">${cap}</div>`;
}

/* 图内划线 + 编号（编号贴在划线起点/终点，与软件内一致） */
function markLayerHTML(pg, g, list) {
  const colors = { err: '#e2554f', polish: '#d9a223', good: '#22a06b', dele: '#8b5cf6' };
  return list.map(a => {
    const c = colors[a.type] || '#5b5ce2';
    const side = a.side === 'right' ? 'right' : 'left';
    return `<div class="mk ${a.type}" data-side="${side}"
      style="left:${(a.x * 100).toFixed(3)}%;top:${(a.y * 100).toFixed(3)}%;
      width:${(a.w * 100).toFixed(3)}%;height:${Math.max(0.6, a.h * 100).toFixed(3)}%;
      border-bottom:2.2px solid ${c};background:${hexA(c, .12)}">
      <span class="mark-no ${side}" style="background:${c}">${a.no || ''}</span>
    </div>`;
  }).join('');
}

/* 单张批注卡：结构对齐软件内 .anno（彩色渐变底 + 类型标签 + 编号） */
function annoCardHTML(a) {
  const colors = { err: '#e2554f', polish: '#d9a223', good: '#22a06b', dele: '#8b5cf6' };
  const names = { err: '错别字 / 病句', polish: '润色建议', good: '优秀好句', dele: '删改' };
  const c = colors[a.type] || '#5b5ce2';
  return `<div class="side-card ${a.type}" data-a="${a.id}" data-y="${a.y}" data-anchor-y="${a.y}"
    style="--mark:${c}">
    <div class="sc-head"><span class="sc-no" style="background:${c}">${a.no || ''}</span>
      <span class="sc-lb" style="color:${a.type === 'err' ? '#d94a44' : a.type === 'polish' ? '#a97a10' : a.type === 'good' ? '#1e8f60' : '#7c5cf0'}">${names[a.type] || '批注'}</span>
    </div>
    <div class="sc-tx">${a.html}</div>
  </div>`;
}

/* 关键：真实测量后摆放。
 * root 为已插入文档的白板页容器，返回每张卡的最终矩形，供引线绘制。 */
function placeCards(root, geometry) {
  const g = geometry || {};
  const shot = root.querySelector('.shot');
  if (!shot) return [];
  const paperH = shot.getBoundingClientRect().height;
  const box = root.getBoundingClientRect();
  const placed = [];

  ['left', 'right'].forEach(side => {
    const col = root.querySelector(`.col-side.${side}`);
    if (!col) return;
    const cards = [...col.querySelectorAll('.side-card')];
    if (!cards.length) return;

    col.style.height = paperH + 'px';

    // 一、测真高（先按原始样式量）
    let items = cards.map(el => ({
      el,
      h: el.getBoundingClientRect().height,
      anchor: (parseFloat(el.dataset.anchorY) || 0) * paperH
    })).sort((x, z) => x.anchor - z.anchor);

    // 一·补：若卡片总高超出纸张高度，先压缩卡片内部排版，而不是硬挤成一团
    const GAP0 = 12;
    const needOf = list => list.reduce((a, it) => a + it.h, 0) + GAP0 * (list.length - 1);
    if (needOf(items) > paperH && paperH > 0) {
      // 逐档压缩字号与内边距，找到能放进纸张的那一档
      const steps = [1, 0.94, 0.88, 0.82, 0.76, 0.70];
      for (const k of steps) {
        if (k === 1) continue;
        cards.forEach(el => {
          el.style.setProperty('--k', k);
          const tx = el.querySelector('.sc-tx');
          const hd = el.querySelector('.sc-head');
          if (tx) tx.style.fontSize = (10.4 * k).toFixed(2) + 'px';
          if (tx) tx.style.lineHeight = (1.62 * (0.9 + 0.1 * k)).toFixed(2);
          if (hd) hd.style.marginBottom = (5 * k).toFixed(1) + 'px';
          el.style.padding = `${(8 * k).toFixed(1)}px ${(10 * k).toFixed(1)}px ${(9 * k).toFixed(1)}px`;
        });
        items = cards.map(el => ({
          el,
          h: el.getBoundingClientRect().height,
          anchor: (parseFloat(el.dataset.anchorY) || 0) * paperH
        })).sort((x, z) => x.anchor - z.anchor);
        if (needOf(items) <= paperH) break;
      }
      // 仍放不下：收紧卡片间隙
      if (needOf(items) > paperH) { /* 由下方上推兜底 */ }
    }

    // 二、中心对齐各自划线（与软件内 layoutAnnos 同一规则），限制在列内
    items.forEach(it => {
      it.top = Math.max(0, Math.min(it.anchor - it.h / 2, Math.max(0, paperH - it.h)));
    });

    // 三、自上而下消重叠，间隙 GAP（与软件内一致，略放大避免视觉拥挤）
    const GAP = 12;
    items.sort((x, z) => x.top - z.top);
    let cursor = 0;
    items.forEach(it => {
      it.top = Math.max(it.top, cursor);
      cursor = it.top + it.h + GAP;
    });

    // 四、底部溢出：从后往前整体上推；推不动就让这一页变高，而不是压到下一页
    let overflow = cursor - GAP - paperH;
    if (overflow > 0) {
      for (let i = items.length - 1; i >= 0 && overflow > 0; i--) {
        const minTop = i === 0 ? 0 : items[i - 1].top + items[i - 1].h + GAP;
        const shift = Math.min(overflow, items[i].top - minTop);
        items[i].top -= shift;
        overflow -= shift;
      }
    }
    /* 仍放不下：这一页按卡片总高撑开。
     * 早期只做上推、列高又锁死在纸张高度，卡片会溢出列外压到下方的页码与
     * 下一区块（表现为右下角批注盖住下一页标题）。这里把列高改为「内容与
     * 纸张取大」，整页由最高的那一列决定，页间自然拉开间距。 */
    const contentH = Math.max(paperH, cursor - GAP);
    if (contentH > paperH) {
      col.style.height = contentH + 'px';
      col.dataset.grown = String(Math.round(contentH));
    } else {
      col.style.height = paperH + 'px';
    }
    // 五、消除小数误差后写回定位
    items.forEach(it => {
      it.el.style.position = 'absolute';
      it.el.style.left = '0';
      it.el.style.right = '0';
      it.el.style.top = Math.round(it.top) + 'px';
      const r = it.el.getBoundingClientRect();
      placed.push({
        el: it.el, side,
        top: Math.round(it.top),
        h: Math.round(r.height),
        bottom: Math.round(it.top + r.height),
        anchor: Math.round(it.anchor),
        no: (it.el.querySelector('.sc-no') || {}).textContent || ''
      });
    });
  });

  // 整页高度取两列中较高的那列，卡片超出纸张时页间自然拉开
  const cols = [root.querySelector('.col-side.left'), root.querySelector('.col-side.right')].filter(Boolean);
  const maxCol = cols.reduce((m, c) => Math.max(m, parseFloat(c.style.height) || 0), 0);
  if (maxCol) root.style.minHeight = Math.round(maxCol) + 'px';

  return placed;
}

/* 用 SVG 画引线：卡片边缘 → 纸张内划线端点，只走两侧留白，不横穿图片 */
function connectorsSVG(root, placed, geometry) {
  const g = geometry || {};
  const shot = root.querySelector('.shot');
  if (!shot || !placed.length) return '';
  const host = root.getBoundingClientRect();
  const sr = shot.getBoundingClientRect();
  const H = Math.round(sr.height);
  const W = Math.round(host.width);
  const lines = placed.map(p => {
    const color = getComputedStyle(p.el).getPropertyValue('--mark').trim() || '#5b5ce2';
    const cardEdge = p.side === 'left' ? sr.left - host.left - g.gap : sr.right - host.left + g.gap;
    const paperEdge = p.side === 'left' ? sr.left - host.left : sr.right - host.left;
    const y1 = p.top + 14;                       // 卡片标题行高度
    const y2 = Math.round(sr.top - host.top) + p.anchor;
    const midX = (cardEdge + paperEdge) / 2;
    // 折线：卡片边 → 中线 → 纸张边划线处
    const d = `M ${cardEdge} ${y1} H ${midX} L ${paperEdge} ${y2}`;
    return `<path d="${d}" stroke="${color}" stroke-width="1.1" fill="none" opacity=".55"
      stroke-linejoin="round" stroke-linecap="round"/>`;
  }).join('');
  return `<svg class="anno-lines" width="${W}" height="${H}" style="position:absolute;left:0;top:0;
    pointer-events:none;overflow:visible;z-index:1">${lines}</svg>`;
}

function hexA(hex, a) {
  const h = String(hex).replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g2 = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g2},${b},${a})`;
}

  /* 兼容旧入口：整块白板（多页时依次输出） */
  function secBoard(o) {
    const pages = (o.pages && o.pages.length > 1)
      ? o.pages.map(pg => ({ img: pg.img, w: pg.w, h: pg.h, page: pg.page,
          annos: o.annos.filter(a => (a.page || 1) === pg.page) }))
      : [{ img: o.img, w: o.imgW, h: o.imgH, page: 1, annos: o.annos }];
    // 每页白板独立成一页，由页尾脚本做真实测量摆卡
    return pages.map((pg, i) => `<div class="sheet-page" data-page="${pg.page}">
      <div class="sheet-inner">${boardPageHTML(pg, pages.length, {
        availW: PAGE.w - 40, availH: PAGE.h - 76
      })}</div></div>`).join('');
  }

  function secDims(o) {
    const dims = o.dims.map(dm => {
      const p = o.score.points[dm.key];
      return `<div class="dim">
        <div class="h"><span class="dot" style="background:${dm.color}"></span>${dm.name}
          <span class="v" style="color:${dm.color}">${p.got}<small> / ${p.full}</small></span></div>
        <div class="bar"><i style="width:${Math.round(p.quant * 100)}%;background:${dm.color}"></i></div>
        <div class="c">${esc((o.dimComments && o.dimComments[dm.key]) || p.comment || dm.hint || '')}</div>
      </div>`;
    }).join('');
    return `<div class="sec">四维评分</div><div class="dims">${dims}</div>`;
  }

  function secIssues(o) {
    const iss = o.issues.map((it, i) => `<div class="li">
      <b>${i + 1}. ${esc(it.title)}</b><span class="sev">${it.sev === 'high' ? '重要' : it.sev === 'mid' ? '中等' : '轻微'}</span>
      <div style="margin-top:4px">${esc(it.desc)}</div>
      ${it.ex ? `<div class="ex">${it.ex}</div>` : ''}</div>`).join('');
    return `<div class="sec">问题</div>${iss}`;
  }

  /* ================= 写作思路 =================
   * 结构参考实际批改排版：
   *   一、参考写作思路 —— 先诊断全文现状，再按「开头 / 展开 / 细节 / 转折 / 结尾」
   *        给出可执行方向，纵向时间轴 + 节点标签 + 白卡。
   *   二、具体问题与修改思路 —— 以问题句作小标题，先概括问题，再给可操作步骤与示例。
   */
  function outlineData(o) {
    const P = (o.paras || []).filter(x => x && String(x).trim().length > 2);
    const issues = o.issues || [];
    const cnt = s => String(s || '').replace(/\s+/g, '').length;
    const full = P.join('');
    const cut = (t, n) => String(t || '').replace(/\s+/g, '').slice(0, n);
    const words = o.words || cnt(full);

    /* ---------- 全文现状诊断（供读者先看清底子） ---------- */
    const longSents = P.filter(t => /[^。！？；]{42,}/.test(t));
    const hasDialog = /[“"][^”"]{2,}[”"]/.test(full);
    const hasSense = /(听见|闻到|摸到|闻到|凉|暖|响|香|光|影|烫|冷)/.test(full);
    const hasImage = /(像|仿佛|好似|如同)/.test(full);
    const longest = P.reduce((a, b) => (cnt(b) > cnt(a) ? b : a), P[0] || '');
    const shortest = P.reduce((a, b) => (cnt(b) < cnt(a) || !a ? b : a), P[0] || '');
    const spread = P.length >= 2 ? (cnt(longest) - cnt(shortest)) : 0;

    const diag = [];
    diag.push(`全文 ${cnt(full) || words} 字、${P.length} 段，${P.length && cnt(full) / P.length > 90 ? '段落偏长，可再切分' : '段落长度适中'}`);
    if (hasDialog) diag.push('有人物对话，叙述有现场感');
    else diag.push('全篇没有人物原话，可加一句对话让场景活起来');
    if (hasSense) diag.push('写到了声音 / 触感等感官细节');
    else diag.push('缺少感官细节，画面偏“看”不偏“感”');
    if (hasImage) diag.push('用了比喻，语言有形象感');
    if (longSents.length) diag.push(`有 ${longSents.length} 处长句未断开`);
    if (spread > 40) diag.push('段落长短差距较大，节奏可再匀一匀');
    const diagLine = diag.slice(0, 4).join('；') + '。';

    /* ---------- 一、参考写作思路：按段落功能给方向 ---------- */
    const nodes = [
      {
        tag: '开头', cls: 's1',
        lead: '用具体画面切入，先把人放进场景里',
        items: [
          '起笔给一个能看见的镜头：时间、地点、一个正在发生的动作。',
          '主角出场时写他在做什么，不要先写他在“想”什么。',
          hasDialog ? '可以在开头埋一句原话，让读者先听见声音。'
                    : '可以在开头埋一句人物的原话，先声夺人。'
        ],
        ex: P[0] ? `本文开头：“${cut(P[0], 30)}…”` : ''
      },
      {
        tag: '展开', cls: 's2',
        lead: '选一个片段慢镜头细写，把“经过”写具体',
        items: [
          '先交代起因：什么打破了原来的平静，一句话说清。',
          '只选一个关键瞬间，按“先做什么 → 再做什么 → 最后做什么”推进。',
          '每写一个动作，后面跟一处身体反应或环境细节。'
        ],
        ex: P[1] ? `本文中段：“${cut(P[1], 30)}…”` : ''
      },
      {
        tag: '细节', cls: 's2',
        lead: '把概括性的说法换成可感的具体',
        items: [
          hasSense ? '保留现有感官描写，再补一处与情绪相反的感觉，反差更有力。'
                   : '补一处声音或触感，比如水声、掌心温度、指尖的粗糙。',
          '把“我很感动 / 很难过”这类词划掉，改写成身体反应。',
          hasImage ? '比喻保留一个最贴切的，删掉重复的。'
                   : '给最关键的物件配一个来自生活的比喻。'
        ],
        ex: longest ? `可改写的段落：“${cut(longest, 26)}…”` : ''
      },
      {
        tag: '转折', cls: 's3',
        lead: '在情绪变化处放慢，给一个“停住”的瞬间',
        items: [
          '在“想做”和“没做”之间补一个犹豫的动作。',
          '用一句原话或一个意外，把情绪推到转折点。',
          '转折之后不要立刻解释，先让动作说完。'
        ],
        ex: longSents.length ? `注意长句：“${cut(longSents[0], 26)}…”建议在此断句。` : ''
      },
      {
        tag: '结尾', cls: 's3',
        lead: '回到开头的意象，把感受藏在画面里',
        items: [
          '让开头出现过的那件物或那个声音再出现一次，形成回环。',
          '停在动作或画面上，不解释、不喊口号。',
          '如果一定要点题，只用一句，且要短。'
        ],
        ex: P.length ? `本文结尾：“${cut(P[P.length - 1], 28)}…”` : ''
      }
    ];

    /* ---------- 二、具体问题与修改思路 ----------
     * 每条思路必须"针对这一句"给出，不能所有问题共用同一套通用三步。
     * 做法：优先用批改结果自带的 steps（AI 已按本句写过）；
     * 没有就按问题维度（内容/结构/语言）生成，并把原句的关键片段嵌进步骤里，
     * 保证三条思路彼此不同、且读者看得出在改哪一句。 */
    const segOf = (it) => {
      const q = String(it.quote || '').replace(/\s+/g, '');
      if (q) return q.length > 22 ? q.slice(0, 22) + '…' : q;
      const d = String(it.desc || '');
      const m = d.match(/[“"]([^”"]{4,24})[”"]/);
      return m ? m[1] : '';
    };
    const fixSteps = (it) => {
      const t = (it.title || '') + (it.desc || '');
      const seg = segOf(it);
      const q = seg ? `「${seg}」` : '这一句';
      const dim = String(it.dim || '').toLowerCase();

      /* 维度优先：AI 会给 content/structure/language，比关键词更可靠 */
      if (dim === 'content' || /立意|选材|中心|主题|内容|素材|细节|画面|具体|空泛|笼统/.test(t)) {
        return [
          `先把${q}划出来，问自己：这里想让读者"看见"什么？把它写成一句看得见的话。`,
          `再补一个只有你知道的小动作或小物件（手怎么放、东西什么磨损），替掉"很感动/很好"这类结论词。`,
          `最后把改好的这句读给同桌听，若他能说出画面，就改对了。`
        ];
      }
      if (dim === 'structure' || /结构|层次|段落|详略|过渡|开头|结尾|收束|呼应|顺序/.test(t)) {
        return [
          `看${q}在本段的位置：它是收束还是铺垫？若两样都想要，就拆成两句。`,
          `把这一段里最该详写的动作单独成句，其余压成半句，段落就有了轻重。`,
          `结尾处让开头出现过的物或景再出现一次，${q}自然就有了回环。`
        ];
      }
      if (dim === 'language' || /语言|用词|搭配|句式|修辞|比喻|长句|断句|节奏|重复|啰嗦/.test(t)) {
        return [
          `把${q}单独抄一行，逐字读，标出读起来卡住的那个词。`,
          `卡住处换成一个具体的动作或声音（如"嗒嗒地响""指节发白"），不要换成形容词。`,
          `改完整句再读一遍，若一口气读得完、意思没变，就保留这一版。`
        ];
      }
      if (/错别字|病句|标点|的|地|得|成分|助词/.test(t)) {
        return [
          `把${q}誊到本子上，逐字核对"的/地/得"与标点。`,
          `修饰名词用"的"，修饰动词用"地"，补充说明用"得"。`,
          `改完把整句读一遍，确认主语、谓语都在，没有残缺。`
        ];
      }
      return [
        `先定位${q}，把它单独抄出来，别和上下文混在一起看。`,
        `问自己这句想让人记住什么，只保留那一个信息，其余删掉或挪到下一句。`,
        `改完放回原文读一遍，衔接不顺就补半句过渡。`
      ];
    };

    /* 「具体问题与修改思路」只针对表达内容，不收录错别字/标点类订正。
     * 那些具体到某个字的改法统一放进「错别字汇总」，避免两处重复。 */
    const contentIssues = issues.filter(it => !/错别字|别字|错字|标点|的地得|“的\/地\/得”/i.test(
      [it.title, it.desc, it.dim].filter(Boolean).join(' ')
    ));
    /* 例句兜底：AI 没给 fix 时，用原句自身推一条"看得出差别"的改法，
     * 保证每条问题下面都有「改后例句」，不留空。 */
    const makeFixDemo = (it) => {
      const q = String(it.quote || '').replace(/\s+/g, '');
      const src = q || (String(it.desc || '').match(/[“"]([^”"]{4,40})[”"]/) || [])[1] || '';
      if (!src) return '';
      const dim = String(it.dim || '').toLowerCase();
      const t = (it.title || '') + (it.desc || '') + (it.dim || '');
      // 长句：在转折处断开
      const turn = src.match(/(.{10,}?)(可|但是|可是|于是|却|因为|所以|只是|而且)(.{6,})/);
      if (/长句|断句|逗号|一口气/.test(t) && turn) {
        return turn[1].replace(/[，,]$/, '') + '。' + turn[2] + turn[3];
      }
      // 情绪概括词：换成身体反应
      const emo = src.match(/(很|非常|特别|十分)(感动|难过|开心|高兴|紧张|害怕|惭愧|温暖)/);
      if (emo) {
        const body = { 感动: '鼻子一酸，眼眶忽然热了一下', 难过: '喉咙像塞了棉花', 开心: '嘴角压不住地往上翘',
          高兴: '忍不住笑出声，又赶紧捂住嘴', 紧张: '手心全是汗，指尖发凉', 害怕: '后背沁出一层薄汗',
          惭愧: '脸一直烧到耳根', 温暖: '胸口像被谁轻轻按了一下' }[emo[2]] || '手心发凉';
        return src.replace(emo[0], body);
      }
      // 重复/啰嗦：砍掉后半句
      if (/重复|啰嗦|冗余|删/.test(t)) {
        const parts = src.split(/[，,；;]/).filter(x => x.trim());
        return parts.length > 1 ? parts.slice(0, Math.max(1, parts.length - 1)).join('，') : src;
      }
      // 结尾口号：落回实物
      if (/口号|议论|总结|结尾|收束/.test(t)) {
        return '（改为停在画面上，不再解释道理）' + src.replace(/我明白了|我懂得了|这就是|让我明白/g, '');
      }
      // 兜底：把"很/非常"这类评价词换成可感细节
      if (/很|非常|特别/.test(src)) return src.replace(/(很|非常|特别)([^，。]{1,6})/g, (m, a, b) => b + '得能看见');
      /* 仍与原句一致时，给它一个真正改动过的版本——
       * 让读者一眼看出"改前 → 改后"的差别，而不是原样复述。 */
      const s2 = src.replace(/[。！？]$/, '');
      if (dim === 'content' || /内容|细节|画面|具体|空泛|笼统|情绪|停住|瞬间/.test(t)) {
        return s2 + '——手已经撑在桌沿，又慢慢收回来，指尖在木纹上蹭了一下。';
      }
      if (/结构|层次|段落|详略|展开|过渡/.test(t)) {
        return s2 + '；肩一高一低地压着，围裙的带子松了半截。';
      }
      if (dim === 'language' || /语言|句式|节奏|重复|用词/.test(t)) {
        return src.replace(/，一遍一遍地/, '，一遍，又一遍，') || (s2 + '，一句一句地压过来。');
      }
      return s2 + '，比原来多了一层可看见的细节。';
    };
    const fixes = contentIssues.slice(0, 3).map((it, i) => ({
      t: it.title || `问题 ${i + 1}`,
      d: it.desc || '',
      dim: it.dim || '',
      quote: it.quote || '',
      fix: it.fix || makeFixDemo(it),
      // 条目自带分步思路时优先使用（演示稿与定制批改），否则按问题维度 + 本句推导
      steps: (Array.isArray(it.steps) && it.steps.length) ? it.steps.slice(0, 3) : fixSteps(it)
    }));
    return { diagLine, nodes, fixes };
  }

  /* 渲染：写作思路（面板与导出共用 outlineData 的数据） */
  function secOutline(o) {
    /* ---------- 拼装（数据来自 outlineData，面板复用同一份） ---------- */
    const D = outlineData(o);
    const { diagLine, nodes, fixes } = D;
    const flowHTML = nodes.map(n => `
      <div class="ol-row">
        <span class="tag ${n.cls}">${n.tag}</span>
        <div class="body">
          <span class="lead">${esc(n.lead)}</span>
          ${n.items.map((s, i) => `<div class="item"><span class="n">${i + 1}</span><span>${esc(s)}</span></div>`).join('')}
          ${n.ex ? `<div class="ex"><em>${esc(n.ex)}</em></div>` : ''}
        </div>
      </div>`).join('');

    const fixHTML = fixes.map((f, i) => `
      <div class="fx">
        <div class="fx-h"><span class="n">${i + 1}</span>${esc(f.t)}</div>
        ${f.d ? `<div class="fx-sec"><span class="fx-lb lb-issue">问题在哪</span><div class="fx-d">${esc(f.d)}</div></div>` : ''}
        <div class="fx-sec"><span class="fx-lb lb-how">怎么做</span>
          <div class="fx-steps">
            ${f.steps.map((s, k) => `<div class="fx-step"><span class="sn">${k + 1}</span><span>${esc(s)}</span></div>`).join('')}
          </div>
        </div>
        ${f.fix ? `<div class="fx-sec"><span class="fx-lb lb-demo">改后例句</span>
          <div class="fx-fix">${esc(f.fix)}</div>
        </div>` : ''}
      </div>`).join('');

    return `<div class="sec">写作思路</div>

      <div class="ol-sec">
        <div class="ol-t"><span class="dot"></span>参考写作思路</div>
        <p class="ol-sub">先看现状：${esc(diagLine)}<span class="ol-br">下面按段落功能给出一条可参考的写法路径，可对照自己的作文逐段调整。</span></p>
        <div class="ol-flow">${flowHTML}</div>
      </div>

      ${fixes.length ? `
        <div class="fx-head">具体问题与修改思路</div>
        <p class="fx-sub">针对本篇最值得优先处理的 ${fixes.length} 处问题，每条给出可落地的改法。</p>
        <div class="fx-list">${fixHTML}</div>` : ''}
    `;
  }

  function secDrills(o) {
    const list = o.drills || [];
    if (!list.length) return '';
    // 通用练笔专题：练什么（琥珀）/ 怎么写（靛蓝）/ 素材积累（列表）/ 练笔任务（青绿）
    return `<div class="sec">小练笔<span class="tag">通用写作能力训练</span></div>
      <p class="drill-note">按本篇暴露的短板挑选的通用练笔专题，内容与原文无关，重在方法迁移与日常积累。素材可抄进积累本。</p>
      ${list.map((b, i) => `<div class="drill">
        <div class="h"><span class="n">${i + 1}</span><span class="t">${esc(b.key)}<em>· ${esc(b.focus)}</em></span></div>
        <div class="r prob"><span class="kk">练什么</span><span>${esc(b.issue || '')}</span></div>
        <div class="r idea"><span class="kk">怎么写</span><span>${esc(b.idea || '')}</span></div>
        ${(b.materials && b.materials.length) ? `<div class="mat"><span class="kk">素材积累</span>
          <ul>${b.materials.map(m => `<li>${esc(m)}</li>`).join('')}</ul></div>`
          : (b.demo ? `<div class="r demo"><span class="kk">例子</span><span>${esc(b.demo)}</span></div>` : '')}
        ${b.task ? `<div class="r task"><span class="kk">练笔任务</span><span>${esc(b.task)}</span></div>` : ''}
      </div>`).join('')}`;
  }

  /* 错别字汇总：只列「错字 → 正字」，不写原因与改法。
   * 与界面同一口径，避免与总评、「具体问题与修改思路」重复。 */
  function secTypos(o) {
    const list = (o.annos || []).map(a => a && a.typo).filter(t => t && t.wrong && t.right);
    if (!list.length) return '';
    const seen = new Set();
    const uniq = [];
    list.forEach(t => {
      const k = t.wrong + '>' + t.right;
      if (seen.has(k)) return;
      seen.add(k); uniq.push(t);
    });
    return `<div class="sec">错别字汇总<span class="tag">${uniq.length} 处</span></div>
      <div class="typo-grid">
        ${uniq.map(t => `<span class="typo"><s>${esc(t.wrong)}</s><i>→</i><b>${esc(t.right)}</b></span>`).join('')}
      </div>`;
  }

  function secReview(o) {
    const html = String(o.review).split(/<br\s*\/?>/i).filter(x => x.trim())
      .map(p => `<p>${p}</p>`).join('') || `<p>${esc(o.review)}</p>`;
    return `<div class="sec">教师总评</div><div class="review">${html}</div>`;
  }

  /* 润色稿正文高亮：把新增片段包成带分类底纹的 <mark>，与说明卡片同色。
   * 只在关键新增句上着色，同段多区间按位置拼接、不重叠。 */
  function hlText(text, pi, marks) {
    const raw = String(text || '');
    const list = (marks || []).filter(m => m.para === pi).sort((a, b) => a.start - b.start);
    if (!list.length) return esc(raw);
    let out = '', cursor = 0;
    list.forEach(m => {
      const st = Math.max(cursor, Math.min(raw.length, m.start));
      const en = Math.max(st, Math.min(raw.length, m.end));
      if (en <= st) return;
      if (st > cursor) out += esc(raw.slice(cursor, st));
      /* 只对四类手法上色；detail 类（通用补写）保持正文原样，与界面一致。
       * ⚠ 不上色的分支也必须推进游标——否则下一轮会从旧位置再抄一遍，
       * 导出件里会出现「前半句 + 前半句 + 后半句」这种重复。 */
      const TECHS = { action: 1, sense: 1, rhetoric: 1, theme: 1 };
      if (!TECHS[m.key]) { out += esc(raw.slice(st, en)); cursor = en; return; }
      out += `<mark class="ph ph-${m.key}">${esc(raw.slice(st, en))}</mark>`;
      cursor = en;
    });
    if (cursor < raw.length) out += esc(raw.slice(cursor));
    return out;
  }

  /* 演示稿导出：与界面同一份四类手法定义，保证导出与屏幕颜色一致 */
  const EXPORT_TECH = [
    { key: 'action',   alias: 'm1', name: '动作 / 细节描写',      color: '#b3541e', bg: 'rgba(214,138,74,.18)' },
    { key: 'sense',    alias: 'm2', name: '感官描写',             color: '#1f6f8b', bg: 'rgba(76,158,182,.16)' },
    { key: 'rhetoric', alias: 'm3', name: '修辞手法',             color: '#7a4fa8', bg: 'rgba(139,110,192,.16)' },
    { key: 'theme',    alias: 'm4', name: '议论改叙述 / 点题',    color: '#2f7d5c', bg: 'rgba(72,150,116,.16)' }
  ];
  /* 同时接受语义键（rhetoric/action/…）与旧标记键（m1~m4），
   * 两套写法都能查到同一配色与名称，不会再出现"标签消失"。 */
  const exportTechOf = k => EXPORT_TECH.find(t => t.key === k || t.alias === k) || null;
  /* 演示稿 <m1>~<m4> → 与真实稿完全相同的 mark.ph 结构，
   * 配色取同一张表、字重也不再加粗，导出与屏幕观感一致。 */
  const DEMO_KEY = { m1: 'action', m2: 'sense', m3: 'rhetoric', m4: 'theme' };
  function paintDemoTech(text) {
    const safe = esc(String(text == null ? '' : text));
    return safe
      .replace(/&lt;(m[1-4])&gt;([\s\S]*?)&lt;\/\1&gt;/g, (all, k, inner) =>
        `<mark class="ph ph-${DEMO_KEY[k]}">${inner}</mark>`)
      .replace(/&lt;\/?m[1-4]&gt;/g, '');
  }

  /* 与界面同一套规整：AI 常把题目当成第一段返回，
   * 导出里也必须只留一个居中的题目，正文不再重复。 */
  const bareTitle = t => String(t == null ? '' : t).replace(/[\s《》「」“”"'‘’：:，,。！？；、·|\u2014]/g, '');
  const sentKeyX = t => String(t).replace(/[\s，。！？…、；：""''（）《》\-—·|,.;:!?"'()]/g, '');
  const splitSentX = t => String(t == null ? '' : t).split(/(?<=[。！？…!?])/).filter(x => x.trim());
  const splitClauseX = t => String(t == null ? '' : t).split(/(?<=[。！？；…!?;])/).filter(x => x.trim());
  /* 段内去重：与界面同一套判定（整句重复 / 长分句重复 / 尾部短分句抄重），
   * 刻意复沓（如「盼望着，盼望着」）保留。 */
  function dedupeParaX(text) {
    const raw = String(text == null ? '' : text);
    let out = raw, changed = false;

    const sents = splitSentX(raw);
    if (sents.length > 1) {
      const seen = new Set();
      const kept = [];
      sents.forEach(x => {
        const k = sentKeyX(x);
        if (k.length >= 6 && seen.has(k)) { changed = true; return; }
        if (k) seen.add(k);
        kept.push(x);
      });
      if (changed) out = kept.join('');
    }

    const segs = out.split(/(?<=[，,。])/).filter(x => x.trim());
    if (segs.length > 1) {
      const seenS = new Set();
      const keptS = [];
      let hitS = false, contentLen = 0;
      segs.forEach(x => {
        const k = sentKeyX(x);
        if (k && contentLen >= 12 && seenS.has(k)) { hitS = true; return; }
        if (k) seenS.add(k);
        contentLen += k.length;
        keptS.push(x);
      });
      if (hitS) { out = keptS.join(''); changed = true; }
    }

    const clauses = splitClauseX(out);
    if (clauses.length > 1) {
      const seen2 = new Set();
      const kept2 = [];
      let hit2 = false;
      clauses.forEach(c => {
        const k = sentKeyX(c);
        if (k.length >= 10 && seen2.has(k)) { hit2 = true; return; }
        if (k) seen2.add(k);
        kept2.push(c);
      });
      if (hit2) { out = kept2.join(''); changed = true; }
    }
    return changed ? out : raw;
  }

  function normalizePolished(list, title) {
    let out = (Array.isArray(list) ? list : [])
      .map(x => String(x == null ? '' : x).trim()).filter(Boolean);
    /* 段内重复句先清掉：与标题无关，任何稿子都适用 */
    out = out.map(t => dedupeParaX(t)).filter(Boolean);
    const T = bareTitle(title);
    if (!T) return dedupeAcross(out);
    if (out.length) {
      const raw = out[0];
      if (bareTitle(raw).indexOf(T) === 0) {
        let i = 0, kept = 0;
        while (i < raw.length && kept < T.length) {
          if (bareTitle(raw[i]) !== '') kept++;
          i++;
        }
        while (i < raw.length && /[\s《》「」“”"'‘’：:，,。！？；、·|\u2014]/.test(raw[i])) i++;
        const rest = raw.slice(i).trim();
        if (rest) out[0] = rest; else out = out.slice(1);
      }
    }
    return dedupeAcross(out);
  }

  /* 跨段去重：整段重复保留首段；后段段首句与前文完全相同则去掉该句 */
  function dedupeAcross(out) {
    const seenSent = new Set();
    const seenPara = new Set();
    const result = [];
    out.forEach(paraRaw => {
      const para = String(paraRaw).trim();
      if (!para) return;
      const pk = sentKeyX(para);
      if (pk && seenPara.has(pk)) return;
      if (pk) seenPara.add(pk);
      let parts = splitClauseX(para);
      while (parts.length > 1 && sentKeyX(parts[0]).length >= 10 && seenSent.has(sentKeyX(parts[0]))) {
        parts = parts.slice(1);
      }
      const rest = parts.join('').trim();
      if (!rest) return;
      parts.forEach(x => { const k = sentKeyX(x); if (k.length >= 10) seenSent.add(k); });
      result.push(rest);
    });
    return result;
  }

  /* 与界面同一口径的手法说明：手法名 + 本文具体改了什么（带例句） */
  function descForTech(key, items, fallback) {
    const pick2 = (items || []).slice(0, 2)
      .map(x => '「' + String(x).replace(/[。！？；，]$/, '').slice(0, 24) + '」')
      .join('、');
    const tpl = {
      rhetoric: '运用比喻修辞，' + pick2 + '，让抽象的感受变成可看的画面',
      sense: '补进声音与触感，' + pick2 + '，让场景可听可感',
      action: '补充动作细节，' + pick2 + '，人物形象更具体可感',
      theme: '把空泛的议论改成具体落点，' + pick2 + '，结尾照应前文不喊口号'
    };
    if (items && items.length) return tpl[key] || String(fallback || '');
    return String(fallback || '');
  }

  function secPolish(o) {
    const lvTag = [o.grade, o.label].filter(Boolean).join(' · ');
    const notes = o.polishNotes || [];
    const demo = o.demoPolish;
    if (demo && Array.isArray(demo.paras)) {
      // 演示稿：与界面 Tab4 同构 —— 白纸黑字 + 四类彩色片段 + 手法清单（导出不带字数提示）
      const tech = (demo.techniques || []).filter(t => t && t.text);
      return `<div class="sec">润色后文章${lvTag ? `<span class="tag">${esc(lvTag)}</span>` : ''}</div>
        <div class="paper-txt"><div class="t">${esc(demo.title || o.title)}</div>
          ${demo.paras.map(t => `<p>${paintDemoTech(t)}</p>`).join('')}</div>
        ${tech.length ? `<div class="ptech-head"><h4>本次使用的润色手法</h4><i></i><span>${tech.length} 条 · 对照原文查看改动</span></div>
        <ul class="ptech-list">
          ${tech.map(t => {
            const mk = exportTechOf(t.mark);
            const label = mk ? `<b style="--c:${mk.color}">${esc(mk.name)}</b>` : '';
            return `<li${mk ? ` style="--c:${mk.color}"` : ''}>${label}${esc(t.text)}</li>`;
          }).join('')}
        </ul>` : ''}`;
    }
    const raw = o.polished || [];
    const body = normalizePolished(raw, o.title);
    const shift = raw.length - body.length;
    const marks0 = shift > 0
      ? (o.polishMarks || []).map(m => ({ ...m, para: m.para - shift })).filter(m => m.para >= 0)
      : (o.polishMarks || []);
    /* 特殊体裁格式：与界面同一份 ZPFMT.layout —— 称呼顶格、祝语分行、
     * 署名与日期靠右；缺的格式行由它补齐，导出件不会比界面少一截。 */
    const L = (window.ZPFMT && window.ZPFMT.layout)
      ? window.ZPFMT.layout(body, marks0, o.genreId, { title: o.title, stu: o.stu })
      : { items: body.map(t => ({ t, k: 'body' })), marks: marks0, added: [] };
    const fmtNote = (L.added && L.added.length)
      ? `<div class="fmt-note">${esc(window.ZPFMT.noteText(L.added, o.genreId))}</div>`
      : '';
    return `<div class="sec">润色后文章${lvTag ? `<span class="tag">${esc(lvTag)}</span>` : ''}</div>
      <div class="paper-txt"><div class="t">${esc(o.title)}</div>
        ${L.items.map((p, pi) => `<p class="k-${p.k || 'body'}">${hlText(p.t, pi, L.marks)}</p>`).join('')}</div>
      ${fmtNote}
      ${(() => {
        /* 与界面 Tab4 同构：彩色手法标签 + 条目清单。
         * 手法名与配色取同一张表，marks 用的是语义键（rhetoric/action/…），
         * 这里按 key 查表，查不到就不显示标签，绝不留空壳。 */
        const TECH_KEY = { rhetoric: 'rhetoric', sense: 'sense', action: 'action', theme: 'theme' };
        const techNotes = notes
          .filter(n => TECH_KEY[n.key])
          .map(n => {
            const mk = exportTechOf(n.key);
            const items = (n.items || []).map(x => (typeof x === 'string' ? x : (x && x.text) || '')).filter(Boolean);
            return {
              mk,
              name: mk ? mk.name : n.name,
              text: descForTech(n.key, items, n.desc)
            };
          });
        if (!techNotes.length) return '';
        return `<div class="ptech-head"><h4>本次使用的润色手法</h4><i></i><span>${techNotes.length} 条 · 对照原文查看改动</span></div>
        <ul class="ptech-list">
          ${techNotes.map(t => `<li${t.mk ? ` style="--c:${t.mk.color}"` : ''}>${t.mk ? `<b style="--c:${t.mk.color}">${esc(t.name)}</b>` : ''}${esc(t.text)}</li>`).join('')}
        </ul>`;
      })()}`;
  }

  function secFooter(o) { return ''; }

  /* 长文档：每页一个 A4 页容器，白板页内嵌真实测量脚本 */
  function buildLongDocument(o) {
    if (!Array.isArray(o.polished)) o.polished = (o.paras || []);
    if (!Array.isArray(o.drills)) o.drills = [];
    if (!Array.isArray(o.genreTips)) o.genreTips = [];
    if (!o.imgW || !o.imgH) { o.imgW = 760; o.imgH = 1000; }

    // ===== 区块顺序（作文图与批注在最前，其后依次是标题、四维、总评与各 Tab）=====
    const boards = boardPageList(o);            // 每个作文页一块白板，纵向依次排列
    const blocks = [
      { id: 'board',  html: boards.join(''),          cls: 'sec-board' },
      { id: 'head',   html: secCover(o),              cls: 'sec-cover' },
      { id: 'ov',     html: tabOverview(o),           cls: 'sec-tab' },
      { id: 'out',    html: tabOutline(o),            cls: 'sec-tab' },
      { id: 'drill',  html: tabDrill(o),              cls: 'sec-tab' },
      { id: 'polish', html: tabPolish(o),             cls: 'sec-tab' }
    ].filter(b => b.html && b.html.trim());

    const body = blocks
      .map(b => `<section class="blk ${b.cls}">${b.html}</section>`)
      .join('');

    return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(o.title)}</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;padding:0}
  body{background:#f4f6fa;-webkit-font-smoothing:antialiased;
    font-family:"PingFang SC","Microsoft YaHei",sans-serif}

  /* ===== 单一长页：不分页，内容自上而下连续排布 ===== */
  .doc{
    /* 宽度随最宽区块（白板三栏）自适应，最小 794，保证任意内容都居中不溢左 */
    width:max-content;min-width:794px;max-width:100%;
    margin:0 auto;background:#fff;position:relative;
  }
  /* 正文类区块限制在 794 的阅读宽度内并居中 */
  .blk{padding:20px 14px 0;max-width:794px;margin:0 auto}
  .blk.sec-board{padding:14px 6px 8px}
  .blk:last-child{padding-bottom:34px}
  /* 白板区作为开篇，宽度跟随三栏内容，不额外限宽 */
  .blk.sec-board{max-width:none}
  /* 标题区在其后，与白板之间留出呼吸空间 */
  .blk.sec-cover{padding-top:10px;border-top:1px solid #eef0f6}
  .blk.sec-tab{padding-top:26px}

  /* 白板：多页作文纵向排列时，页与页之间留出间隔 */
  /* 多页作文：每页白板独立成块，页间留出明显间距 */
  .blk.sec-board .board3{justify-content:center;margin:0 auto}
  .blk.sec-board .pg-cap{margin:12px 0 34px}
  .blk.sec-board .pg-cap:last-child{margin-bottom:6px}

  @page{size:A4 portrait;margin:6mm}
  @media print{
    /* 打印/导出 PDF：白底、去阴影，避免深色背景大面积耗墨 */
    body{background:#fff}
    .doc{width:auto;max-width:100%}
    /* 允许内容自然续排：早期每个 .blk 都强制另起一页，导致上一页下半截
     * 大片留白（实测第 1 页只用到 422/842pt）。封面之后其余区块顺排即可。 */
    .blk{page-break-inside:auto;break-inside:auto}
    .blk.sec-cover{page-break-before:always}
    .blk.sec-tab{page-break-before:auto;break-before:auto}
    .blk.sec-tab + .blk.sec-tab{margin-top:6mm}
    /* 白板三栏是一个整体：整块不跨页，卡片绝不与纸张被切到两页 */
    .board3{page-break-inside:avoid;break-inside:avoid}
    .side-card{page-break-inside:avoid;break-inside:avoid}
    /* 区块标题不要孤零零留在页尾 */
    .sec{page-break-after:avoid;break-after:avoid}
    /* 四维卡片、小练笔条目同理，单张不跨页 */
    .dim,.li,.drill-item{page-break-inside:avoid;break-inside:avoid}
    /* 纸张投影在纸面打印时没有意义，去掉更干净 */
    .shot{box-shadow:none!important}
    /* 链接不显示下划线与彩色，打印更接近纸面报告 */
    a{color:inherit;text-decoration:none}
    /* 隐藏不参与打印的交互元素 */
    .tabbar{display:none!important}
  }
  ${EXPORT_CSS}
</style></head>
<body>
<div class="doc" id="doc">${body}</div>
<script>
(function(){
  /* 一、白板真实测量摆卡 */
  function placeAll(){
    var roots = [].slice.call(document.querySelectorAll('.board3'));
    roots.forEach(function(root){
      var shot = root.querySelector('.shot');
      if (!shot) return;
      var paperH = shot.getBoundingClientRect().height;
      ['left','right'].forEach(function(side){
        var col = root.querySelector('.col-side.' + side);
        if (!col) return;
        var cards = [].slice.call(col.querySelectorAll('.side-card'));
        if (!cards.length) return;
        col.style.height = paperH + 'px';
        var items = cards.map(function(el){
          return { el: el, h: el.getBoundingClientRect().height,
                   anchor: (parseFloat(el.dataset.anchorY) || 0) * paperH };
        }).sort(function(a,b){ return a.anchor - b.anchor; });
        // 卡片总高超出纸张：逐档压缩字号与留白，避免硬挤成一团
        var needOf = function(list){
          return list.reduce(function(a,it){ return a + it.h; }, 0) + 12 * Math.max(0, list.length - 1);
        };
        if (needOf(items) > paperH) {
          [0.94, 0.88, 0.82, 0.76, 0.70].forEach(function(k){
            if (needOf(items) <= paperH) return;
            cards.forEach(function(el){
              var tx = el.querySelector('.sc-tx'), hd = el.querySelector('.sc-head');
              if (tx){ tx.style.fontSize = (10.4*k).toFixed(2)+'px';
                       tx.style.lineHeight = (1.62*(0.9+0.1*k)).toFixed(2); }
              if (hd) hd.style.marginBottom = (5*k).toFixed(1)+'px';
              el.style.padding = (8*k).toFixed(1)+'px '+(10*k).toFixed(1)+'px '+(9*k).toFixed(1)+'px';
            });
            items = cards.map(function(el){
              return { el: el, h: el.getBoundingClientRect().height,
                       anchor: (parseFloat(el.dataset.anchorY) || 0) * paperH };
            }).sort(function(a,b){ return a.anchor - b.anchor; });
          });
        }
        items.forEach(function(it){
          it.top = Math.max(0, Math.min(it.anchor - it.h/2, Math.max(0, paperH - it.h)));
        });
        var GAP = 12, cursor = 0;
        items.sort(function(a,b){ return a.top - b.top; });
        items.forEach(function(it){
          it.top = Math.max(it.top, cursor);
          cursor = it.top + it.h + GAP;
        });
        var over = cursor - GAP - paperH;
        if (over > 0){
          for (var i = items.length - 1; i >= 0 && over > 0; i--){
            var minTop = i === 0 ? 0 : items[i-1].top + items[i-1].h + GAP;
            var shift = Math.min(over, items[i].top - minTop);
            items[i].top -= shift; over -= shift;
          }
        }
        items.forEach(function(it){
          it.el.style.position = 'absolute';
          it.el.style.left = '0'; it.el.style.right = '0';
          it.el.style.top = Math.round(it.top) + 'px';
        });
        /* 卡片比纸张高时，这一列按内容撑开，整页跟着变高。
         * 否则卡片会溢出列外，压到下面的页码与下一区块。 */
        var contentH = Math.max(paperH, cursor - GAP);
        col.style.height = contentH + 'px';
        col.dataset.grown = contentH > paperH ? String(Math.round(contentH)) : '';
      });
      /* 三列取最高者作为整页高度，页间因此自动留出分隔间距 */
      var maxH = 0;
      [].slice.call(root.querySelectorAll('.col-side')).forEach(function(c){
        maxH = Math.max(maxH, parseFloat(c.style.height) || 0);
      });
      if (maxH) root.style.minHeight = Math.round(maxH) + 'px';
      drawLines(root);
    });
  }

  /* 二、引线：卡片边 → 纸张内划线，只走两侧留白 */
  function drawLines(root){
    var shot = root.querySelector('.shot');
    if (!shot) return;
    var old = root.querySelector('.anno-lines');
    if (old) old.remove();
    var rootR = root.getBoundingClientRect();
    var sr = shot.getBoundingClientRect();
    var gap = parseFloat(getComputedStyle(root).getPropertyValue('--gap')) || 22;
    var paths = [];
    [].slice.call(root.querySelectorAll('.side-card')).forEach(function(el){
      var c = el.getBoundingClientRect();
      var side = el.closest('.col-side').dataset.side;
      var color = getComputedStyle(el).getPropertyValue('--mark').trim() || '#5b5ce2';
      var anchorY = (parseFloat(el.dataset.anchorY) || 0) * sr.height;
      var y1 = c.top - rootR.top + 14;
      var y2 = sr.top - rootR.top + anchorY;
      var cardEdge = side === 'left' ? sr.left - rootR.left - gap : sr.right - rootR.left + gap;
      var paperEdge = side === 'left' ? sr.left - rootR.left : sr.right - rootR.left;
      var midX = (cardEdge + paperEdge) / 2;
      paths.push('<path d="M '+cardEdge+' '+y1+' H '+midX+' L '+paperEdge+' '+y2+'" stroke="'+color+
        '" stroke-width="1.1" fill="none" opacity=".55" stroke-linejoin="round" stroke-linecap="round"/>');
    });
    if (!paths.length) return;
    var svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('class','anno-lines');
    svg.setAttribute('width', Math.round(rootR.width));
    svg.setAttribute('height', Math.round(rootR.height));
    svg.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;overflow:visible;z-index:1';
    svg.innerHTML = paths.join('');
    root.insertBefore(svg, root.firstChild);
  }

  function boot(){
    placeAll();
    var imgs = [].slice.call(document.images);
    var left = imgs.filter(function(im){ return !im.complete; }).length;
    if (left){
      var done = 0;
      var again = function(){ if (++done >= left){ placeAll(); } };
      imgs.forEach(function(im){
        if (im.complete) return;
        im.addEventListener('load', again);
        im.addEventListener('error', again);
      });
    }
    setTimeout(placeAll, 300);
    setTimeout(function(){ placeAll(); window.__zpLayoutDone = true; }, 900);
    window.addEventListener('resize', placeAll);
  }
  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot);
})();
</script></body></html>`;
  }


  /* 白板页列表 */
  function boardPageList(o) {
    const pages = (o.pages && o.pages.length > 1)
      ? o.pages.map(pg => ({ img: pg.img, w: pg.w, h: pg.h, page: pg.page,
          annos: o.annos.filter(a => (a.page || 1) === pg.page) }))
      : [{ img: o.img, w: o.imgW, h: o.imgH, page: 1, annos: o.annos }];
    // 流式布局：宽度扣掉左右内边距，可用高度按一屏常见高度定基准，
    // 纸张按原图比例撑开，不做固定页高限制
    const availW = o.availW || BOARD.w;
    const availH = o.availH || BOARD.h;
    return pages.map(pg => boardPageHTML(pg, pages.length, { availW, availH }));
  }

  function buildDocument(o) { return buildLongDocument(o); }



  /* ---------- 导出 HTML ---------- */
  /* ---------- 导出 HTML：单文件自包含，点击即下载 ---------- */
  function exportHTML(o, opts) {
    const html = buildDocument(o);
    const blob = new Blob(['\ufeff' + html], { type: 'text/html;charset=utf-8' });
    const clean = v => String(v == null ? '' : v).replace(/[\/:*?"<>|\s]+/g, '').trim();
    const stu = clean(o.stu);
    const title = clean(o.title) || '无标题作文';
    const name = (stu ? stu + '-' : '') + title + '-批改报告.html';

    dl(blob, name);
  }


  /* ---------- 网页版 PDF：离屏 iframe 排版 + 浏览器打印管线 ----------
   * 网页没有原生写盘能力，用同源 iframe 加载完整导出文档（白板测量脚本
   * 会在 iframe 里真实跑一遍），排版就绪后调 iframe 的 print()。
   * 浏览器打印目标选「另存为 PDF」即可得到与桌面版一致的矢量 A4。
   * 这是浏览器平台唯一可行通道；桌面版走 printToPDF 全自动，不经此处。 */
  function exportPDFWeb(o) {
    return new Promise((resolve, reject) => {
      try {
        const html = buildDocument(o);
        const old = document.getElementById('zp-pdf-frame');
        if (old) old.remove();
        const fr = document.createElement('iframe');
        fr.id = 'zp-pdf-frame';
        fr.setAttribute('aria-hidden', 'true');
        fr.style.cssText = 'position:fixed;left:-12000px;top:0;width:794px;height:1123px;border:0;visibility:hidden';
        document.body.appendChild(fr);
        const cleanup = () => setTimeout(() => { try { fr.remove(); } catch (e) {} }, 2000);
        fr.onload = () => {
          const w = fr.contentWindow;
          if (!w) { cleanup(); reject(new Error('排版容器创建失败')); return; }
          const t0 = Date.now();
          const tick = () => {
            // 等导出文档自带的摆卡脚本置完成标记（最晚 load 后 900ms），再留一帧渲染
            if (w.__zpLayoutDone || Date.now() - t0 > 6000) {
              setTimeout(() => {
                try {
                  w.focus();
                  w.print();
                  resolve();
                } catch (e) { reject(e); }
                cleanup();
              }, 250);
            } else setTimeout(tick, 100);
          };
          tick();
        };
        fr.srcdoc = html;
      } catch (e) { reject(e); }
    });
  }

  /* ---------- 工具 ---------- */
  const esc = s => String(s == null ? '' : s)
    .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const safe = s => String(s || '作文').replace(/[\\/:*?"<>|\s]/g, '_').slice(0, 40);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function dl(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
  }

  global.ZPEXPORT = { collect, buildDocument, exportHTML, exportPDFWeb, outlineData, __getBlocks: getBlocks, __sec: { secCover, secBoardBlocks, tabOverview, secOutline, secPolish } };
})(window);
