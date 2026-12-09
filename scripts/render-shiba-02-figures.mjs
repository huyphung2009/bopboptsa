import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { cropNormalizedBoxWithPadding, renderPage300Dpi } from './pdf-to-tsa.mjs';

const DEFAULT_PDF_PATH = 'C:\\Users\\HTPC\\Downloads\\[HS] Đề SHIBA 02 - FULL.pdf';
const OUT_DIR = path.join(process.cwd(), 'public', 'exam-images', 'tsa-2027-shiba-02');

const workerPath = path.join(process.cwd(), 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs');
if (fs.existsSync(workerPath)) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
}

/**
 * Exact normalized bounding boxes [ymin, xmin, ymax, xmax] (0..1000) for all figures in SHIBA 02 PDF.
 * Every crop adds +20px safety padding on all 4 sides at 300 DPI.
 */
const FIGURE_SPECS = [
  { key: 'math_q12', file: 'math-q12-bbt.png', page: 4, box: [446, 326, 540, 666] },
  { key: 'math_q34', file: 'math-q34-tam-ton.png', page: 9, box: [368, 265, 507, 730] },
  { key: 'math_q37', file: 'math-q37-grid.png', page: 10, box: [139, 396, 275, 597] },
  { key: 'math_q40', file: 'math-q40-graph.png', page: 10, box: [755, 294, 895, 682] },
  { key: 'sci_p1_fig1', file: 'sci-p1-catechin.png', page: 22, box: [412, 310, 583, 684] },
  { key: 'sci_p1_fig2', file: 'sci-p1-tea-leaves.png', page: 23, box: [54, 315, 266, 665] },
  { key: 'sci_p3_beakers', file: 'sci-p3-beakers.png', page: 27, box: [242, 175, 422, 812] },
  { key: 'sci_p6_bottleneck', file: 'sci-p6-bottleneck.png', page: 33, box: [355, 182, 576, 818] },
  { key: 'sci_p7_glucose', file: 'sci-p7-glucose.png', page: 35, box: [254, 216, 446, 774] },
  { key: 'sci_p7_glucoside', file: 'sci-p7-glucoside.png', page: 35, box: [504, 122, 652, 872] },
  { key: 'sci_p8_moka', file: 'sci-p8-moka.png', page: 37, box: [215, 152, 482, 848] },
  { key: 'sci_p8_fig2', file: 'sci-p8-fig2.png', page: 38, box: [294, 230, 532, 755] },
  { key: 'sci_p8_fig3', file: 'sci-p8-fig3.png', page: 38, box: [574, 250, 788, 742] },
];

export async function renderAllShiba02Figures(pdfPath = DEFAULT_PDF_PATH) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`Không tìm thấy file PDF gốc tại: ${pdfPath}`);
  }

  const pdfBytes = fs.readFileSync(pdfPath);
  const pdfDoc = await pdfjsLib.getDocument({
    data: new Uint8Array(pdfBytes),
    useSystemFonts: true,
    disableFontFace: true,
  }).promise;

  const pageCache = new Map();
  const urls = {};

  for (const spec of FIGURE_SPECS) {
    let canvas = pageCache.get(spec.page);
    if (!canvas) {
      const page = await pdfDoc.getPage(spec.page);
      const rendered = await renderPage300Dpi(page);
      canvas = rendered.canvas;
      pageCache.set(spec.page, canvas);
    }
    const pngBuffer = cropNormalizedBoxWithPadding(canvas, spec.box, 20);
    fs.writeFileSync(path.join(OUT_DIR, spec.file), pngBuffer);
    urls[spec.key] = `/exam-images/tsa-2027-shiba-02/${spec.file}`;
  }

  return urls;
}
