'use strict';

const {
  Document, Paragraph, TextRun, Table, TableRow, TableCell,
  HeadingLevel, AlignmentType, WidthType, VerticalAlign,
  ShadingType, Packer,
} = require('docx');
const fs   = require('fs');
const os   = require('os');
const path = require('path');

// ─── Load test results ───────────────────────────────────────────────────────
const resultsPath = path.resolve(__dirname, '..', 'playwright-json-results.json');
if (!fs.existsSync(resultsPath)) {
  console.error('找不到 playwright-json-results.json，請先執行：npx playwright test --reporter=json > playwright-json-results.json');
  process.exit(1);
}
const results = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
const { stats, suites } = results;

// ─── Flatten nested suites into grouped specs ────────────────────────────────
const fileSuite   = suites[0];
const groupedSuites = (fileSuite.suites || []).map(suite => ({
  title: suite.title,
  specs: (suite.specs || []).map(spec => {
    const r = spec.tests?.[0]?.results?.[0] || {};
    return {
      title:    spec.title,
      status:   r.status  || 'unknown',
      duration: r.duration || 0,
      errors:   r.errors  || [],
      ok:       spec.ok,
    };
  }),
}));

const allSpecs  = groupedSuites.flatMap(s => s.specs);
const failures  = groupedSuites.flatMap(s =>
  s.specs.filter(sp => !sp.ok).map(sp => ({ ...sp, suite: s.title }))
);
const passed    = stats.expected;
const failed    = stats.unexpected;
const skipped   = stats.skipped;
const total     = passed + failed + skipped;
const passRate  = total > 0 ? ((passed / total) * 100).toFixed(1) : '0.0';

// ─── System info ─────────────────────────────────────────────────────────────
const nodeVersion       = process.version;
const playwrightPkg     = require('@playwright/test/package.json');
const playwrightVersion = playwrightPkg.version;
const cpus              = os.cpus();
const cpuModel          = cpus.length > 0 ? cpus[0].model.trim() : 'Unknown';
const cpuCount          = cpus.length;
const totalMemGB        = (os.totalmem() / (1024 ** 3)).toFixed(1);
const osRelease         = os.release();
const osPlatform        = os.platform();
const osLabel           = osPlatform === 'win32' ? `Windows (${osRelease})` :
                          osPlatform === 'darwin' ? `macOS (${osRelease})` :
                          `Linux (${osRelease})`;

const startDate  = new Date(stats.startTime);
const testDate   = startDate.toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' });
const testTime   = startDate.toLocaleTimeString('zh-TW', { hour12: false });
const durationSec = (stats.duration / 1000).toFixed(2);

// ─── Style helpers ────────────────────────────────────────────────────────────
const FONT   = '微軟正黑體';
const COLOR_HEADER = '2E5FA3';
const COLOR_H2     = '3A3A3A';
const FILL_HEADER  = 'C9D9F0';
const FILL_ROW_ALT = 'F4F7FB';

function run(text, opts = {}) {
  return new TextRun({ text, font: FONT, size: 22, ...opts });
}

function h1(text) {
  return new Paragraph({
    children: [run(text, { bold: true, size: 30, color: COLOR_HEADER })],
    spacing: { before: 480, after: 240 },
    border: { bottom: { style: 'single', size: 6, color: COLOR_HEADER, space: 4 } },
  });
}

function h2(text) {
  return new Paragraph({
    children: [run(text, { bold: true, size: 24, color: COLOR_H2 })],
    spacing: { before: 280, after: 120 },
  });
}

function para(text, indent = 0) {
  return new Paragraph({
    children: [run(text)],
    indent: indent ? { left: indent } : undefined,
    spacing: { before: 40, after: 40 },
  });
}

function bullet(text) {
  return new Paragraph({
    children: [run(`• ${text}`)],
    indent: { left: 360 },
    spacing: { before: 30, after: 30 },
  });
}

function cell(text, { bold = false, color, fill, vAlign = VerticalAlign.CENTER, width } = {}) {
  return new TableCell({
    children: [new Paragraph({
      children: [run(text, { bold, color })],
      alignment: AlignmentType.CENTER,
    })],
    verticalAlign: vAlign,
    shading: fill ? { fill, type: ShadingType.CLEAR, color: 'auto' } : undefined,
    width: width ? { size: width, type: WidthType.DXA } : undefined,
  });
}

function headerRow(labels) {
  return new TableRow({
    children: labels.map(l => cell(l, { bold: true, fill: FILL_HEADER })),
    tableHeader: true,
  });
}

function dataRow(cells, isAlt = false) {
  const fill = isAlt ? FILL_ROW_ALT : undefined;
  return new TableRow({
    children: cells.map(({ text, color }) => cell(text, { color, fill })),
  });
}

function statusStyle(status) {
  if (status === 'passed')  return { text: '通過', color: '107010' };
  if (status === 'skipped') return { text: '略過', color: '888888' };
  return { text: '失敗', color: 'CC0000' };
}

// ─── Build document children ──────────────────────────────────────────────────
const children = [];

// Cover
children.push(new Paragraph({
  children: [run('React 購物車 E2E 測試報告', { bold: true, size: 48, color: COLOR_HEADER })],
  alignment: AlignmentType.CENTER,
  spacing: { before: 200, after: 160 },
}));
children.push(new Paragraph({
  children: [run(`測試日期：${testDate}　　執行時間：${testTime}`, { size: 22, color: '555555' })],
  alignment: AlignmentType.CENTER,
  spacing: { after: 600 },
}));

// ══════════════════════════════════════════════
// 一、測試環境
// ══════════════════════════════════════════════
children.push(h1('一、測試環境'));

children.push(h2('(一)、硬體環境說明'));
children.push(new Table({
  width: { size: 70, type: WidthType.PERCENTAGE },
  rows: [
    headerRow(['項目', '說明']),
    dataRow([{ text: '作業系統' }, { text: osLabel }]),
    dataRow([{ text: 'CPU 型號' }, { text: cpuModel }], true),
    dataRow([{ text: 'CPU 核心數' }, { text: `${cpuCount} 核心` }]),
    dataRow([{ text: '記憶體容量' }, { text: `${totalMemGB} GB` }], true),
  ],
}));

children.push(h2('(二)、軟體環境說明'));
children.push(new Table({
  width: { size: 70, type: WidthType.PERCENTAGE },
  rows: [
    headerRow(['項目', '版本 / 說明']),
    dataRow([{ text: 'Node.js' }, { text: nodeVersion }]),
    dataRow([{ text: 'Playwright' }, { text: `v${playwrightVersion}` }], true),
    dataRow([{ text: '測試瀏覽器' }, { text: 'Chromium（Playwright 內建，無頭模式）' }]),
    dataRow([{ text: '測試框架' }, { text: '@playwright/test' }], true),
    dataRow([{ text: '報告工具' }, { text: 'Playwright HTML Reporter、allure-playwright、DOCX 自動生成' }]),
  ],
}));

// ══════════════════════════════════════════════
// 二、測試範圍及方法
// ══════════════════════════════════════════════
children.push(h1('二、測試範圍及方法'));

children.push(h2('(一)、測試範圍說明'));
children.push(para('本次測試針對 React 購物車應用程式進行端對端（E2E）自動化測試，涵蓋以下功能模組：'));
for (const suite of groupedSuites) {
  children.push(bullet(`${suite.title}（共 ${suite.specs.length} 個測試案例）`));
}
children.push(new Paragraph({ spacing: { after: 80 } }));

children.push(h2('(二)、測試方法'));
const methodLines = [
  '測試類型：端對端（E2E）自動化測試，模擬真實使用者操作瀏覽器的行為',
  `測試工具：Playwright Test Runner v${playwrightVersion}`,
  '執行環境：Chromium 瀏覽器（無頭模式 Headless），搭配 webServer 自動啟動開發伺服器',
  '測試策略：按功能模組分組，每模組涵蓋正常流程與邊界條件',
  '失敗重試：每個案例最多重試 1 次，降低網路延遲造成的誤判',
  '截圖策略：僅在測試失敗時自動截圖，影片亦僅於失敗時保留',
];
for (const [i, line] of methodLines.entries()) {
  children.push(bullet(`${i + 1}. ${line}`));
}

// ══════════════════════════════════════════════
// 三、測試案例
// ══════════════════════════════════════════════
children.push(h1('三、測試案例'));

children.push(h2('(一)、案例流程說明'));
const flowDesc = {
  '功能一：首頁載入與商品顯示': '驗證應用程式啟動後，頁面標題、商品列表及購物車徽章的預設狀態是否正確呈現。',
  '功能二：尺寸篩選':           '驗證篩選面板顯示所有尺寸選項，以及勾選／取消勾選後商品列表數量的動態變化是否符合預期。',
  '功能三：加入購物車':         '驗證點擊「Add to cart」後購物車面板自動開啟、商品數量正確累計至購物車。',
  '功能四：購物車操作與結帳':   '驗證購物車內的數量增減、商品移除，以及 Checkout 按鈕在有無商品時彈出對應提示訊息。',
};
for (const suite of groupedSuites) {
  children.push(new Paragraph({
    children: [run(suite.title, { bold: true })],
    spacing: { before: 160, after: 40 },
  }));
  children.push(para(flowDesc[suite.title] || '', 360));
}

children.push(h2('(二)、測試案例結果'));
{
  let seq = 1;
  const rows = [headerRow(['編號', '功能模組', '測試案例名稱', '執行結果', '執行時間 (ms)'])];
  for (const suite of groupedSuites) {
    const module = suite.title.replace(/^功能[一二三四五六七八九十]：/, '');
    for (const [idx, spec] of suite.specs.entries()) {
      const { text, color } = statusStyle(spec.status);
      rows.push(dataRow([
        { text: String(seq++) },
        { text: module },
        { text: spec.title },
        { text, color },
        { text: String(spec.duration) },
      ], idx % 2 === 1));
    }
  }
  children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
}

children.push(h2('(三)、測試問題紀錄'));
if (failures.length === 0) {
  children.push(para('本次測試執行結果全數通過，無失敗或異常案例紀錄。'));
} else {
  const rows = [headerRow(['編號', '功能模組', '測試案例名稱', '錯誤訊息摘要'])];
  for (const [i, f] of failures.entries()) {
    const msg = (f.errors?.[0]?.message || '未知錯誤').replace(/\s+/g, ' ').slice(0, 200);
    rows.push(dataRow([
      { text: String(i + 1) },
      { text: (f.suite || '').replace(/^功能[一二三四五六七八九十]：/, '') },
      { text: f.title },
      { text: msg, color: 'CC0000' },
    ], i % 2 === 1));
  }
  children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
}

// ══════════════════════════════════════════════
// 四、測試結果
// ══════════════════════════════════════════════
children.push(h1('四、測試結果'));

children.push(h2('(一)、測試結果統計'));
children.push(new Table({
  width: { size: 50, type: WidthType.PERCENTAGE },
  rows: [
    headerRow(['統計項目', '數值']),
    dataRow([{ text: '測試案例總數' }, { text: String(total) }]),
    dataRow([{ text: '通過案例數'   }, { text: String(passed), color: '107010' }], true),
    dataRow([{ text: '失敗案例數'   }, { text: String(failed), color: failed > 0 ? 'CC0000' : undefined }]),
    dataRow([{ text: '略過案例數'   }, { text: String(skipped) }], true),
    dataRow([{ text: '通過率'       }, { text: `${passRate}%`, color: failed === 0 ? '107010' : 'CC0000' }]),
    dataRow([{ text: '總執行時間'   }, { text: `${durationSec} 秒` }], true),
  ],
}));

children.push(h2('(二)、測試結果分析'));
const analysis = failed === 0
  ? `本次共執行 ${total} 個端對端測試案例，全數通過，通過率達 ${passRate}%，測試執行總時間為 ${durationSec} 秒。` +
    `各功能模組包含首頁載入與商品顯示、尺寸篩選、加入購物車及購物車操作與結帳，均符合預期規格，未發現任何功能缺陷或異常行為。` +
    `建議後續可持續擴充測試案例範圍，加入更多邊界條件與異常流程的驗證，以提升整體測試覆蓋率。`
  : `本次共執行 ${total} 個測試案例，通過 ${passed} 個，失敗 ${failed} 個，通過率為 ${passRate}%。` +
    `失敗案例詳見第三章(三)測試問題紀錄，建議開發團隊優先修復相關功能缺陷後重新執行驗證，確保所有案例通過後再進行正式發佈。`;

children.push(para(analysis));

// ─── Generate DOCX ───────────────────────────────────────────────────────────
const doc = new Document({
  styles: {
    default: {
      document: {
        run:       { font: FONT, size: 22 },
        paragraph: { spacing: { line: 360 } },
      },
    },
  },
  sections: [{
    properties: {
      page: {
        margin: { top: 1134, bottom: 1134, left: 1360, right: 1134 },
      },
    },
    children,
  }],
});

Packer.toBuffer(doc).then(buf => {
  const out = path.resolve(__dirname, '..', 'test-report.docx');
  fs.writeFileSync(out, buf);
  console.log(`報告已生成：${out}`);
}).catch(err => {
  console.error('生成失敗：', err.message);
  process.exit(1);
});
