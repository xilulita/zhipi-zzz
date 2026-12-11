/* ===== 本地 OCR · PaddleOCR PP-OCRv5（ONNX Runtime）=====
 * 由主进程加载，不依赖 Python、不联网、不需要任何配置：
 * 安装后第一次批改时自动初始化，之后常驻复用。
 *
 * 模型文件：build/ocr-models（打包到 resources/ocr-models）
 *   PP-OCRv5_mobile_det_infer.onnx  文本检测（给出每一行的坐标）
 *   PP-OCRv5_mobile_rec_infer.onnx  文本识别
 *   ppocrv5_dict.txt                字典
 *
 * 像素来源：渲染进程把图片画到 canvas（与界面同一坐标系）后传 RGB 像素，
 * 这样 OCR 的坐标系与批注坐标完全一致，不受 EXIF 旋转影响。
 */
const fs = require('fs');
const path = require('path');

let _svc = null;
let _loading = null;
let _dir = null;
let _appPath = '';

function setAppPath(p) { _appPath = p || ''; }

function toAB(buf) {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

function modelDir() {
  if (_dir) return _dir;
  const cands = [
    process.resourcesPath ? path.join(process.resourcesPath, 'ocr-models') : '',
    _appPath ? path.join(_appPath, 'build', 'ocr-models') : '',
    _appPath ? path.join(_appPath, 'ocr-models') : '',
    path.join(process.cwd(), 'build', 'ocr-models')
  ].filter(Boolean);
  for (const d of cands) {
    if (fs.existsSync(path.join(d, 'PP-OCRv5_mobile_det_infer.onnx'))) { _dir = d; return d; }
  }
  throw new Error('OCR 模型缺失：找不到 ocr-models/PP-OCRv5_mobile_det_infer.onnx');
}

async function service() {
  if (_svc) return _svc;
  if (_loading) return _loading;
  _loading = (async () => {
    const ort = require('onnxruntime-node');
    const { PaddleOcrService, parseRecognitionDictionary } = require('paddleocr');
    const dir = modelDir();
    const dict = parseRecognitionDictionary(
      fs.readFileSync(path.join(dir, 'ppocrv5_dict.txt'), 'utf8')
    );
    const svc = await PaddleOcrService.createInstance({
      ort,
      modelPreset: 'PP-OCRv5_mobile',
      detection: { modelBuffer: toAB(fs.readFileSync(path.join(dir, 'PP-OCRv5_mobile_det_infer.onnx'))) },
      recognition: {
        modelBuffer: toAB(fs.readFileSync(path.join(dir, 'PP-OCRv5_mobile_rec_infer.onnx'))),
        charactersDictionary: dict
      }
    });
    _svc = svc;
    return svc;
  })();
  return _loading;
}

/* 识别一页：返回行文本 + 像素坐标（左上角原点，单位为传入宽高的像素） */
async function recognize(input) {
  const width = Math.round(Number(input && input.width) || 0);
  const height = Math.round(Number(input && input.height) || 0);
  const raw = input && input.data;
  if (!width || !height || !raw) throw new Error('OCR 参数不完整');

  const data = raw instanceof Buffer ? raw : Buffer.from(raw);
  if (data.length < width * height * 3) throw new Error('OCR 像素数据长度不符');

  const svc = await service();
  const t0 = Date.now();
  /* 检测端默认把长边压到 960，作文纸字小而密，压太小会漏行、
   * 也会让坐标变粗；这里放宽到 1600，多花的几百毫秒换来更准的行框。 */
  const results = await svc.recognize(
    { width, height, data: new Uint8Array(data) },
    { detection: { maxSideLength: 1600, maxSideLimit: 4000 } }
  );
  const items = Array.isArray(results) ? results : (results && results.items) || [];
  const lines = items.map(r => {
    const b = r.box || {};
    const x0 = Number(b.x) || 0, y0 = Number(b.y) || 0;
    const w = Number(b.width) || 0, h = Number(b.height) || 0;
    let top = y0, bottom = y0 + h, left = x0, right = x0 + w;
    /* 手机拍的照片常带 2~5° 倾斜：模型给的四点框是旋转的，
     * 直接取外接矩形会让"行高"把倾斜量也算进去，框变高一倍、压到上下两行。
     * 这里用四角点还原真实行高：高度取两条短边的平均值，纵向以四角中心为准。 */
    const pts = Array.isArray(b.points) ? b.points : null;
    if (pts && pts.length === 4) {
      const d = (p, q) => Math.hypot(Number(p.x) - Number(q.x), Number(p.y) - Number(q.y));
      const trueH = (d(pts[0], pts[3]) + d(pts[1], pts[2])) / 2;
      const cy = (Number(pts[0].y) + Number(pts[1].y) + Number(pts[2].y) + Number(pts[3].y)) / 4;
      if (trueH > 4 && trueH < h) { top = cy - trueH / 2; bottom = cy + trueH / 2; }
      left = Math.min(...pts.map(p => Number(p.x)));
      right = Math.max(...pts.map(p => Number(p.x)));
    }
    return {
      t: String(r.text || '').trim(),
      c: Number(r.confidence) || 0,
      x0: left, y0: top, x1: right, y1: bottom
    };
  }).filter(l => l.t);
  return { w: width, h: height, lines, ms: Date.now() - t0 };
}

async function destroy() {
  try { if (_svc && _svc.destroy) await _svc.destroy(); } catch (e) { /* 退出时释放失败不影响进程结束 */ }
  _svc = null; _loading = null;
}

module.exports = { setAppPath, recognize, destroy, modelDir, service };
