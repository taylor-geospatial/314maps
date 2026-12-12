// Lazily imported 4-slide 16:9 PowerPoint (.pptx) builder for 956maps address briefings.
// Imported ONLY when the user clicks "Download PowerPoint (.pptx)" so pptxgenjs stays out of main bundle.

import PptxGenJS from 'pptxgenjs';
import { humanCase } from './saPlainLanguage';
import {
  BRAND,
  DPS_SEX_OFFENDER_URL,
  formatCurrency,
  IMAGERY_CATALOG_LINKS
} from './saReportExport';

const FONT_HEAD = 'Georgia';
const FONT_BODY = 'Calibri';

const SLIDE_W = 13.333;
const SLIDE_H = 7.5;
const MARGIN_X = 0.55;
const FOOTER_Y = 7.08;

function hex(c) {
  return String(c || '#1E2426').replace(/^#/, '').toUpperCase();
}

function trunc(str, max = 90) {
  const s = String(str ?? '').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function fitImageBox(imgW, imgH, boxX, boxY, boxW, boxH) {
  const w = Number(imgW) || 800;
  const h = Number(imgH) || 520;
  const imgRatio = w / h;
  const boxRatio = boxW / boxH;
  let outW = boxW;
  let outH = boxH;
  if (imgRatio > boxRatio) {
    outH = boxW / imgRatio;
  }
  else {
    outW = boxH * imgRatio;
  }
  return {
    x: boxX + (boxW - outW) / 2,
    y: boxY + (boxH - outH) / 2,
    w: outW,
    h: outH
  };
}

function addChrome(slide, pptx, { title, placeLabel, badge, slideNum }) {
  slide.background = { color: hex(BRAND.canvas) };
  // Top terracotta hairline bar
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: SLIDE_W,
    h: 0.09,
    fill: { color: hex(BRAND.clay) },
    line: { type: 'none' }
  });

  if (title) {
    slide.addText(badge || '956MAPS', {
      x: MARGIN_X,
      y: 0.24,
      w: 5.5,
      h: 0.22,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      bold: true,
      color: hex(BRAND.clay),
      charSpacing: 1.5,
      margin: 0
    });
    slide.addText(title, {
      x: MARGIN_X,
      y: 0.45,
      w: 8.4,
      h: 0.42,
      fontFace: FONT_HEAD,
      fontSize: 21,
      bold: true,
      color: hex(BRAND.ink),
      margin: 0
    });
    slide.addText(trunc(placeLabel, 44), {
      x: 9.0,
      y: 0.48,
      w: SLIDE_W - 9.0 - MARGIN_X,
      h: 0.34,
      fontFace: FONT_BODY,
      fontSize: 11,
      bold: true,
      color: hex(BRAND.muted),
      align: 'right',
      margin: 0
    });
    slide.addShape(pptx.ShapeType.line, {
      x: MARGIN_X,
      y: 0.94,
      w: SLIDE_W - MARGIN_X * 2,
      h: 0,
      line: { color: hex(BRAND.line), width: 1 }
    });
  }

  // Footer rule & brand attribution (zero github.com links, zero personal info)
  slide.addShape(pptx.ShapeType.line, {
    x: MARGIN_X,
    y: 6.98,
    w: SLIDE_W - MARGIN_X * 2,
    h: 0,
    line: { color: hex(BRAND.sand), width: 1.2 }
  });
  slide.addText(BRAND.footer, {
    x: MARGIN_X,
    y: FOOTER_Y,
    w: 9.5,
    h: 0.26,
    fontFace: FONT_BODY,
    fontSize: 8.5,
    color: hex(BRAND.muted),
    margin: 0
  });
  slide.addText(`${slideNum} / 4`, {
    x: SLIDE_W - 1.5 - MARGIN_X,
    y: FOOTER_Y,
    w: 1.5,
    h: 0.26,
    fontFace: FONT_BODY,
    fontSize: 8.5,
    bold: true,
    color: hex(BRAND.muted),
    align: 'right',
    margin: 0
  });
}

function addCard(slide, pptx, x, y, w, h, { fill = BRAND.paper, border = BRAND.line } = {}) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.08,
    fill: { color: hex(fill) },
    line: { color: hex(border), width: 0.85 }
  });
}

function addSectionLabel(slide, text, x, y, w) {
  slide.addText(String(text).toUpperCase(), {
    x,
    y,
    w,
    h: 0.22,
    fontFace: FONT_BODY,
    fontSize: 8.5,
    bold: true,
    color: hex(BRAND.teal),
    charSpacing: 1.2,
    margin: 0
  });
}

function addRiskMeterRow(slide, pptx, { label, info, x, y, w }) {
  const level = Number.isFinite(info?.level) ? Math.max(0, Math.min(3, info.level)) : null;
  const filled = level === null ? 0 : level + 1;
  const fillColor = level === null ? BRAND.riskUnknown : BRAND.risk[level];

  slide.addText(label, {
    x,
    y,
    w: 1.15,
    h: 0.24,
    fontFace: FONT_BODY,
    fontSize: 10.5,
    bold: true,
    color: hex(BRAND.ink),
    margin: 0
  });

  // 4 discrete segments matching UI ramp
  const segW = 0.28;
  const segGap = 0.04;
  const segStartX = x + 1.18;
  for (let i = 0; i < 4; i++) {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: segStartX + i * (segW + segGap),
      y: y + 0.06,
      w: segW,
      h: 0.11,
      rectRadius: 0.02,
      fill: { color: hex(i < filled ? fillColor : BRAND.sand) },
      line: { type: 'none' }
    });
  }

  const wordColor = level >= 2 ? BRAND.clayDark : level === 1 ? '#8F5C00' : BRAND.muted;
  slide.addText(info?.word || 'Not mapped', {
    x: segStartX + 4 * (segW + segGap) + 0.08,
    y,
    w: 1.15,
    h: 0.24,
    fontFace: FONT_BODY,
    fontSize: 9.5,
    bold: true,
    color: hex(wordColor),
    margin: 0
  });

  const code = info?.code || info?.displayName || info?.short || '';
  if (code) {
    slide.addText(trunc(code, 26), {
      x: x + w - 1.8,
      y,
      w: 1.8,
      h: 0.24,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      color: hex(BRAND.muted),
      align: 'right',
      margin: 0
    });
  }

  if (info?.meaning) {
    slide.addText(trunc(info.meaning, 128), {
      x,
      y: y + 0.25,
      w,
      h: 0.4,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      color: hex(BRAND.inkSoft),
      valign: 'top',
      margin: 0
    });
  }
}

function addHorizontalBarBlock(slide, pptx, {
  title,
  windowLabel,
  total,
  totalDetail = '',
  items = [],
  other = 0,
  x,
  y,
  w,
  h,
  accentColor = BRAND.teal,
  emptyNote = 'No records in this window.'
}) {
  addCard(slide, pptx, x, y, w, h);

  const pad = 0.22;
  const innerW = w - pad * 2;
  slide.addText(title, {
    x: x + pad,
    y: y + 0.16,
    w: innerW,
    h: 0.24,
    fontFace: FONT_BODY,
    fontSize: 11,
    bold: true,
    color: hex(BRAND.ink),
    margin: 0
  });
  if (windowLabel) {
    slide.addText(windowLabel, {
      x: x + pad,
      y: y + 0.38,
      w: innerW,
      h: 0.2,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      color: hex(BRAND.muted),
      margin: 0
    });
  }

  const totalText = Number.isFinite(total) ? total.toLocaleString('en-US') : '0';
  slide.addText(totalText, {
    x: x + pad,
    y: y + 0.58,
    w: 1.8,
    h: 0.44,
    fontFace: FONT_HEAD,
    fontSize: 24,
    bold: true,
    color: hex(BRAND.ink),
    margin: 0
  });
  if (totalDetail) {
    slide.addText(trunc(totalDetail, 30), {
      x: x + pad + 1.4,
      y: y + 0.72,
      w: innerW - 1.4,
      h: 0.26,
      fontFace: FONT_BODY,
      fontSize: 9,
      bold: true,
      color: hex(BRAND.clay),
      align: 'right',
      margin: 0
    });
  }

  const rows = (items || []).filter(r => r && r.n > 0).slice(0, 4).map(r => ({
    label: r.label,
    n: r.n,
    isOther: false
  }));
  if (other > 0) {
    rows.push({ label: 'Everything else', n: other, isOther: true });
  }

  if (rows.length === 0) {
    slide.addText(emptyNote, {
      x: x + pad,
      y: y + 1.22,
      w: innerW,
      h: 0.5,
      fontFace: FONT_BODY,
      fontSize: 9.5,
      italic: true,
      color: hex(BRAND.muted),
      margin: 0
    });
    return;
  }

  const maxN = Math.max(1, ...rows.map(r => r.n));
  let curY = y + 1.14;
  const rowStep = Math.min(0.46, (h - 1.32) / Math.max(1, rows.length));
  const barTrackW = innerW - 0.55;

  for (const row of rows) {
    slide.addText(trunc(row.label, 34), {
      x: x + pad,
      y: curY,
      w: innerW - 0.65,
      h: 0.2,
      fontFace: FONT_BODY,
      fontSize: 8.8,
      color: hex(row.isOther ? BRAND.muted : BRAND.inkSoft),
      margin: 0
    });
    slide.addText(row.n.toLocaleString('en-US'), {
      x: x + w - pad - 0.65,
      y: curY,
      w: 0.65,
      h: 0.2,
      fontFace: FONT_BODY,
      fontSize: 8.8,
      bold: !row.isOther,
      color: hex(BRAND.ink),
      align: 'right',
      margin: 0
    });
    // Track
    slide.addShape(pptx.ShapeType.roundRect, {
      x: x + pad,
      y: curY + 0.22,
      w: barTrackW,
      h: 0.1,
      rectRadius: 0.02,
      fill: { color: hex(BRAND.sand) },
      line: { type: 'none' }
    });
    const fillW = Math.max(0.12, (row.n / maxN) * barTrackW);
    slide.addShape(pptx.ShapeType.roundRect, {
      x: x + pad,
      y: curY + 0.22,
      w: fillW,
      h: 0.1,
      rectRadius: 0.02,
      fill: { color: hex(row.isOther ? '#C8BFB0' : accentColor) },
      line: { type: 'none' }
    });
    curY += rowStep;
  }
}

function addDirectoryCard(slide, pptx, { title, rows, x, y, w, h }) {
  addCard(slide, pptx, x, y, w, h);
  const pad = 0.24;
  addSectionLabel(slide, title, x + pad, y + 0.18, w - pad * 2);

  const validRows = (rows || []).filter(r => r && r.label);
  const startY = y + 0.48;
  const availH = h - 0.62;
  const rowH = Math.min(0.95, availH / Math.max(1, validRows.length));

  validRows.forEach((row, idx) => {
    const ry = startY + idx * rowH;
    if (idx > 0) {
      slide.addShape(pptx.ShapeType.line, {
        x: x + pad,
        y: ry - 0.05,
        w: w - pad * 2,
        h: 0,
        line: { color: hex(BRAND.sand), width: 0.8 }
      });
    }
    slide.addText(row.label, {
      x: x + pad,
      y: ry + 0.02,
      w: w - pad * 2,
      h: 0.2,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      bold: true,
      color: hex(BRAND.muted),
      margin: 0
    });
    slide.addText(trunc(row.value || 'Not mapped', 84), {
      x: x + pad,
      y: ry + 0.22,
      w: w - pad * 2,
      h: Math.max(0.32, rowH - 0.28),
      fontFace: FONT_BODY,
      fontSize: 10.5,
      bold: Boolean(row.bold),
      color: hex(BRAND.ink),
      valign: 'top',
      margin: 0
    });
  });
}

function addSourcesFooterCard(slide, pptx, model, { x, y, w, h }) {
  addCard(slide, pptx, x, y, w, h, { fill: BRAND.paper, border: BRAND.line });
  const pad = 0.22;
  addSectionLabel(slide, 'Data Sources & Interactive Map', x + pad, y + 0.14, 5.5);

  const srcList = (model.sources || [])
    .slice(0, 12)
    .map(s => (s.updated ? `${s.title} (${s.updated})` : s.title))
    .join(' · ');

  slide.addText(
    trunc(srcList || 'Cameron County, TxGIO, FEMA, NOAA, USDA NRCS, USGS, and U.S. Census open data.', 320),
    {
      x: x + pad,
      y: y + 0.38,
      w: w - pad * 2,
      h: Math.max(0.45, h - 0.86),
      fontFace: FONT_BODY,
      fontSize: 8.2,
      color: hex(BRAND.inkSoft),
      valign: 'top',
      margin: 0
    }
  );

  // Live interactive URL
  slide.addText(
    [
      { text: 'Live interactive map & 3D view:  ', options: { color: hex(BRAND.muted), bold: true } },
      {
        text: trunc(model.shareUrl, 86),
        options: {
          color: hex(BRAND.teal),
          bold: true,
          underline: true,
          hyperlink: { url: model.shareUrl }
        }
      }
    ],
    {
      x: x + pad,
      y: y + h - 0.36,
      w: w - pad * 2,
      h: 0.26,
      fontFace: FONT_BODY,
      fontSize: 8.8,
      margin: 0
    }
  );
}

function getCoverKpis(model) {
  const ex = model.extras || {};
  if (model.templateId === 'real-estate') {
    return [
      {
        k: 'APPRAISED VALUE',
        v: ex.parcel?.marketValue ? formatCurrency(ex.parcel.marketValue, true) : 'See BCAD'
      },
      {
        k: 'ZONING',
        v: model.zoning.code || 'Outside SA'
      },
      {
        k: 'FIBER / FMR 2BR',
        v: ex.hudFmr?.br2
          ? `${formatCurrency(ex.hudFmr.br2)}/mo`
          : (ex.broadband?.fiberPct !== null && ex.broadband?.fiberPct !== undefined ? `${Math.round(ex.broadband.fiberPct)}% fiber` : model.risks.flood.word)
      }
    ];
  }
  if (model.templateId === 'land-survey') {
    const surge = model.risks.stormSurge || model.risks.aquifer;
    return [
      { k: 'FLOOD RISK', v: model.risks.flood.word },
      { k: 'STORM SURGE', v: surge.short || surge.word },
      { k: 'SOIL / LEVEE', v: ex.geology?.unitCode ? `${ex.geology.unitCode} · ${trunc(ex.geology.period || 'Cameron', 12)}` : model.risks.soil.word }
    ];
  }
  if (model.templateId === 'agriculture') {
    const surge = model.risks.stormSurge || model.risks.aquifer;
    return [
      {
        k: 'FARMLAND CLASS',
        v: ex.soilFull?.farmlandClass ? (/prime/i.test(ex.soilFull.farmlandClass) ? 'Prime farmland' : trunc(ex.soilFull.farmlandClass, 18)) : model.risks.soil.word
      },
      { k: 'SOIL ORDER', v: ex.soilFull?.taxOrder || model.risks.soil.hydroGroup || 'SSURGO' },
      { k: 'WATERSHED', v: trunc(ex.watersheds?.saraBasin || ex.watersheds?.huc8Name || surge.short, 18) }
    ];
  }
  if (model.templateId === 'crime-safety') {
    const mc = ex.municipalCrime;
    const useMuniRateKpi = Boolean(mc && mc.ratePer100k !== null && mc.ratePer100k !== undefined);
    return [
      useMuniRateKpi
        ? {
            k: `${mc.year || 2025} CRIME RATE${mc.monthsReported && mc.monthsReported < 12 ? ` (${mc.monthsReported}M)` : ''}`,
            v: `${Math.round(mc.ratePer100k).toLocaleString('en-US')}/100k`
          }
        : {
            k: 'LOCAL CALLS (¼ MI)',
            v: model.activity.police ? model.activity.police.total.toLocaleString('en-US') : 'County'
          },
      {
        k: 'TCOLE / COUNTY',
        v: ex.bcso30d ? ex.bcso30d.total1Mi.toLocaleString('en-US') : 'N/A'
      },
      {
        k: 'SEVERE CRASHES (½ MI)',
        v: ex.severeCrashes ? `${ex.severeCrashes.totalHalfMi} (${ex.severeCrashes.fatal}K)` : 'N/A'
      }
    ];
  }
  const surge = model.risks.stormSurge || model.risks.aquifer;
  return [
    { k: 'FLOOD RISK', v: model.risks.flood.word },
    { k: 'STORM SURGE', v: surge.short || surge.word },
    { k: 'ZONING', v: model.zoning.code !== 'N/A' ? `${model.zoning.code} · ${trunc(model.zoning.name, 14)}` : 'County' }
  ];
}

// ------------------------------------------------------------------ Slide Builders

function buildSlide1Cover(pptx, model, visuals) {
  const slide = pptx.addSlide();
  addChrome(slide, pptx, { slideNum: 1 });

  const leftX = MARGIN_X;
  const leftW = 6.15;

  // Brand + Template badge
  slide.addShape(pptx.ShapeType.roundRect, {
    x: leftX,
    y: 0.42,
    w: 3.65,
    h: 0.3,
    rectRadius: 0.06,
    fill: { color: hex(BRAND.clayTint) },
    line: { color: hex(BRAND.clay), width: 0.6 }
  });
  slide.addText(`956MAPS · ${model.template.badge}`, {
    x: leftX + 0.12,
    y: 0.46,
    w: 3.45,
    h: 0.22,
    fontFace: FONT_BODY,
    fontSize: 8.5,
    bold: true,
    color: hex(BRAND.clayDark),
    charSpacing: 1.1,
    margin: 0
  });

  // Place headline
  slide.addText(trunc(model.placeLabel, 68), {
    x: leftX,
    y: 0.9,
    w: leftW,
    h: 1.1,
    fontFace: FONT_HEAD,
    fontSize: model.placeLabel.length > 34 ? 26 : 32,
    bold: true,
    color: hex(BRAND.ink),
    valign: 'top',
    margin: 0
  });

  // Subtitle (Neighborhood · ZIP · Council District · School District)
  slide.addText(trunc(model.metaSubtitle, 120), {
    x: leftX,
    y: 2.02,
    w: leftW,
    h: 0.44,
    fontFace: FONT_BODY,
    fontSize: 11.5,
    color: hex(BRAND.muted),
    valign: 'top',
    margin: 0
  });

  // Plain-English takeaway card
  addCard(slide, pptx, leftX, 2.58, leftW, 1.5, { fill: BRAND.paper, border: BRAND.line });
  slide.addShape(pptx.ShapeType.rect, {
    x: leftX,
    y: 2.58,
    w: 0.08,
    h: 1.5,
    fill: { color: hex(BRAND.clay) },
    line: { type: 'none' }
  });
  addSectionLabel(slide, 'Key Takeaway', leftX + 0.22, 2.72, leftW - 0.4);
  slide.addText(trunc(model.takeaway, 310), {
    x: leftX + 0.22,
    y: 2.98,
    w: leftW - 0.38,
    h: 1.02,
    fontFace: FONT_HEAD,
    fontSize: 11.8,
    color: hex(BRAND.inkSoft),
    valign: 'top',
    margin: 0
  });

  // 3 KPI tiles
  const kpis = getCoverKpis(model);
  const kpiGap = 0.15;
  const kpiW = (leftW - kpiGap * 2) / 3;
  kpis.forEach((kpi, idx) => {
    const kx = leftX + idx * (kpiW + kpiGap);
    addCard(slide, pptx, kx, 4.28, kpiW, 0.95, { fill: BRAND.paper, border: BRAND.line });
    slide.addText(kpi.k, {
      x: kx + 0.14,
      y: 4.4,
      w: kpiW - 0.28,
      h: 0.2,
      fontFace: FONT_BODY,
      fontSize: 7.5,
      bold: true,
      color: hex(BRAND.muted),
      charSpacing: 0.8,
      margin: 0
    });
    slide.addText(trunc(kpi.v, 22), {
      x: kx + 0.14,
      y: 4.65,
      w: kpiW - 0.28,
      h: 0.42,
      fontFace: FONT_HEAD,
      fontSize: 14,
      bold: true,
      color: hex(BRAND.ink),
      margin: 0
    });
  });

  // Generated date, coordinates & clickable shareable URL
  slide.addText(`Generated ${model.generatedDate}${model.coordsText ? `  ·  ${model.coordsText}` : ''}`, {
    x: leftX,
    y: 5.54,
    w: leftW,
    h: 0.26,
    fontFace: FONT_BODY,
    fontSize: 9.5,
    color: hex(BRAND.muted),
    margin: 0
  });

  addCard(slide, pptx, leftX, 5.88, leftW, 0.78, { fill: BRAND.tealTint, border: BRAND.teal });
  slide.addText('INTERACTIVE REPORT LINK', {
    x: leftX + 0.16,
    y: 5.98,
    w: leftW - 0.32,
    h: 0.18,
    fontFace: FONT_BODY,
    fontSize: 7.5,
    bold: true,
    color: hex(BRAND.tealDark),
    charSpacing: 1.0,
    margin: 0
  });
  slide.addText(trunc(model.shareUrl, 74), {
    x: leftX + 0.16,
    y: 6.2,
    w: leftW - 0.32,
    h: 0.32,
    fontFace: FONT_BODY,
    fontSize: 9.5,
    bold: true,
    color: hex(BRAND.teal),
    underline: true,
    hyperlink: { url: model.shareUrl },
    margin: 0
  });

  // Right column: Framed 3D pixel-art neighborhood PNG
  const rightX = 7.0;
  const rightW = SLIDE_W - rightX - MARGIN_X;
  addCard(slide, pptx, rightX, 0.42, rightW, 6.24, { fill: BRAND.paper, border: BRAND.line });
  const nb = visuals?.neighborhood3d;
  const lensTag = nb?.lens === 'flood' ? 'FLOOD LENS · 3D MODEL' : 'LIVE 1 KM 3D NEIGHBORHOOD';
  addSectionLabel(slide, lensTag, rightX + 0.22, 0.6, rightW - 0.44);

  if (nb?.dataUrl) {
    const box = fitImageBox(nb.width, nb.height, rightX + 0.22, 0.9, rightW - 0.44, 4.72);
    slide.addImage({
      data: nb.dataUrl,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h
    });
  }

  const caption = nb?.summary
    ? trunc(nb.summary, 115)
    : `1 km isometric model around ${trunc(model.placeLabel, 40)} with ¼-mile (400 m) walk ring.`;
  slide.addText(caption, {
    x: rightX + 0.22,
    y: 5.74,
    w: rightW - 0.44,
    h: 0.48,
    fontFace: FONT_BODY,
    fontSize: 9,
    color: hex(BRAND.inkSoft),
    valign: 'top',
    margin: 0
  });

  const legend = nb?.lens === 'flood'
    ? [
        { l: 'Minimal', c: '#F0EBE1' },
        { l: '500-yr', c: '#E6C27A' },
        { l: '100-yr', c: '#CF7440' },
        { l: 'Floodway', c: '#A84220' }
      ]
    : [
        { l: 'Residential', c: '#EDE7DC' },
        { l: 'Commercial', c: '#CF643E' },
        { l: 'Civic', c: '#1B5E63' },
        { l: 'Park', c: '#9AA98A' },
        { l: 'Water', c: '#1A6C72' }
      ];
  let lx = rightX + 0.22;
  for (const item of legend) {
    slide.addShape(pptx.ShapeType.rect, {
      x: lx,
      y: 6.32,
      w: 0.13,
      h: 0.13,
      fill: { color: hex(item.c) },
      line: { color: hex(BRAND.line), width: 0.5 }
    });
    slide.addText(item.l, {
      x: lx + 0.17,
      y: 6.29,
      w: 0.85,
      h: 0.2,
      fontFace: FONT_BODY,
      fontSize: 8,
      color: hex(BRAND.muted),
      margin: 0
    });
    lx += 1.04;
  }
}

function addContextMapPanel(slide, pptx, model, visuals, x, y, w, h) {
  addCard(slide, pptx, x, y, w, h);
  const pad = 0.18;
  addSectionLabel(slide, '¼-Mile Context Map', x + pad, y + 0.16, w - pad * 2);
  const mapImg = visuals?.contextMap;
  if (mapImg?.dataUrl) {
    const box = fitImageBox(mapImg.width, mapImg.height, x + pad, y + 0.44, w - pad * 2, h - 0.94);
    slide.addImage({
      data: mapImg.dataUrl,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h
    });
  }
  slide.addText(`Centered on ${trunc(model.placeLabel, 42)} (${model.coordsText}) · Dashed ring = ¼ mi (400 m)`, {
    x: x + pad,
    y: y + h - 0.36,
    w: w - pad * 2,
    h: 0.24,
    fontFace: FONT_BODY,
    fontSize: 8.5,
    color: hex(BRAND.muted),
    margin: 0
  });
}

function buildSlide2Context(pptx, model, visuals) {
  const slide = pptx.addSlide();
  const titleByTpl = {
    overview: 'Context Map, Environmental Risk & Zoning',
    'real-estate': 'Site Map, Environmental Risk & Zoning',
    'land-survey': 'Context Map, Floodplain, Storm Surge & Watersheds',
    agriculture: 'Site Map, Soil Suitability & Water Risk',
    'crime-safety': 'Context Map & Emergency Response Coverage'
  };
  addChrome(slide, pptx, {
    title: titleByTpl[model.templateId] || titleByTpl.overview,
    placeLabel: model.placeLabel,
    badge: `956MAPS · ${model.template.badge}`,
    slideNum: 2
  });

  const mapX = MARGIN_X;
  const mapW = 6.45;
  const topY = 1.12;
  const panelH = 5.66;
  addContextMapPanel(slide, pptx, model, visuals, mapX, topY, mapW, panelH);

  const rightX = mapX + mapW + 0.28;
  const rightW = SLIDE_W - rightX - MARGIN_X;

  if (model.templateId === 'crime-safety') {
    const ex = model.extras || {};
    const mc = ex.municipalCrime;
    const bp = ex.bcsoPatrol;
    const sapdSub = model.civicDirectory.find(r => r.label === 'Police Substation')?.value || 'County / suburban';
    const jurisdictionVal = mc
      ? [
          mc.municipality,
          mc.agencyLabel || mc.agencyName,
          mc.isUnincorporated && bp?.isPrimary
            ? `Precinct ${bp.district}`
            : (mc.isSanAntonio && !/suburban/i.test(sapdSub) ? sapdSub : null)
        ].filter(Boolean).join(' · ')
      : sapdSub;
    const partialNote = mc?.monthsReported && mc.monthsReported < 12 ? ` (${mc.monthsReported} mo partial)` : '';
    const muniRateVal = mc
      ? [
          mc.ratePer100k !== null && mc.ratePer100k !== undefined
            ? `${mc.ratePer100k.toLocaleString('en-US', { maximumFractionDigits: 1 })} per 100k${partialNote}`
            : null,
          mc.offenses !== null && mc.offenses !== undefined ? `${mc.offenses.toLocaleString('en-US')} offenses` : null,
          mc.clearancePct !== null && mc.clearancePct !== undefined ? `${mc.clearancePct.toFixed(1)}% cleared` : null,
          mc.tcoleStops !== null && mc.tcoleStops !== undefined ? `${mc.tcoleStops.toLocaleString('en-US')} TCOLE stops` : null
        ].filter(Boolean).join(' · ')
      : '';
    const rows = [
      {
        label: mc ? 'Policing Jurisdiction & Agency' : 'Law Enforcement Agency',
        value: jurisdictionVal,
        bold: true
      },
      ...(muniRateVal
        ? [{
            label: `${mc.year || 2025} Municipal Crime Rate (Texas DPS)`,
            value: muniRateVal,
            bold: true
          }]
        : []),
      {
        label: 'Nearest Fire Station',
        value: model.civicDirectory.find(r => r.label === 'Nearest Fire Station')?.value || 'Not mapped'
      },
      {
        label: 'Nearest Fire / Emergency District',
        value: ex.esdFire
          ? `${ex.esdFire.name} · ${ex.esdFire.agency} (${ex.esdFire.miles} mi)`
          : 'Covered by municipal fire department'
      },
      {
        label: 'Nearest HALT Flood Warning Sensor',
        value: ex.haltSensors?.length > 0
          ? `${ex.haltSensors[0].name} (${ex.haltSensors[0].miles} mi)${ex.haltSensors[1] ? `; ${ex.haltSensors[1].name} (${ex.haltSensors[1].miles} mi)` : ''}`
          : 'US 77 / I-69E, I-2, and SH 100 evacuation corridors'
      }
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Emergency Response & Policing Coverage',
      rows,
      x: rightX,
      y: topY,
      w: rightW,
      h: 4.35
    });

    // Official Texas DPS Sex Offender Registry callout
    addCard(slide, pptx, rightX, topY + 4.55, rightW, 1.11, { fill: BRAND.clayTint, border: BRAND.clay });
    addSectionLabel(slide, 'Official State Public Safety Lookup', rightX + 0.2, topY + 4.68, rightW - 0.4);
    const rawZipVal = String(model.civicDirectory.find(r => r.label === 'ZIP Code')?.value || '').trim();
    const zipMatch = rawZipVal.match(/\b(\d{5})\b/);
    slide.addText(
      `Texas DPS Public Sex Offender Registry${zipMatch ? ` (ZIP ${zipMatch[1]})` : ''}`,
      {
        x: rightX + 0.2,
        y: topY + 4.94,
        w: rightW - 0.4,
        h: 0.26,
        fontFace: FONT_BODY,
        fontSize: 10,
        bold: true,
        color: hex(BRAND.clayDark),
        underline: true,
        hyperlink: { url: DPS_SEX_OFFENDER_URL },
        margin: 0
      }
    );
    slide.addText(DPS_SEX_OFFENDER_URL, {
      x: rightX + 0.2,
      y: topY + 5.24,
      w: rightW - 0.4,
      h: 0.24,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      color: hex(BRAND.muted),
      margin: 0
    });
    return;
  }

  // Standard right stack: Environmental Risk meters (top) + Zoning / Watersheds / Farmland (bottom)
  const riskH = 3.22;
  addCard(slide, pptx, rightX, topY, rightW, riskH);
  addSectionLabel(slide, 'Environmental Risk Profile', rightX + 0.22, topY + 0.16, rightW - 0.44);
  addRiskMeterRow(slide, pptx, {
    label: 'Flood',
    info: model.risks.flood,
    x: rightX + 0.22,
    y: topY + 0.48,
    w: rightW - 0.44
  });
  addRiskMeterRow(slide, pptx, {
    label: 'Storm Surge',
    info: model.risks.stormSurge || model.risks.aquifer,
    x: rightX + 0.22,
    y: topY + 1.36,
    w: rightW - 0.44
  });
  addRiskMeterRow(slide, pptx, {
    label: 'Clay Soil',
    info: model.risks.soil,
    x: rightX + 0.22,
    y: topY + 2.24,
    w: rightW - 0.44
  });

  const botY = topY + riskH + 0.2;
  const botH = panelH - riskH - 0.2;
  addCard(slide, pptx, rightX, botY, rightW, botH);

  if (model.templateId === 'land-survey') {
    const ex = model.extras || {};
    addSectionLabel(slide, 'Flood Revisions (LOMR) & Watersheds', rightX + 0.22, botY + 0.16, rightW - 0.44);
    const lomrFirst = ex.lomr?.nearest?.[0];
    const lomrMeta = lomrFirst
      ? [lomrFirst.effDate || lomrFirst.year, Number.isFinite(lomrFirst.miles) ? `${lomrFirst.miles} mi` : null].filter(Boolean).join(', ')
      : '';
    const lomrText = ex.lomr?.countWithin1Mi > 0 && lomrFirst
      ? `${ex.lomr.countWithin1Mi} FEMA LOMR(s) within 1 mi — nearest Case ${lomrFirst.caseNo}${lomrMeta ? ` (${lomrMeta})` : ''}.`
      : 'No FEMA LOMR flood map revisions recorded within 1 mile.';
    const wsText = ex.watersheds
      ? `Basin: ${ex.watersheds.saraBasin || 'Lower Rio Grande'}${ex.watersheds.saraAreaSqMi ? ` (${Math.round(ex.watersheds.saraAreaSqMi)} sq mi)` : ''} · HUC-12: ${ex.watersheds.huc12Name || 'N/A'}${ex.watersheds.huc12 ? ` (${ex.watersheds.huc12})` : ''}`
      : 'Watershed boundary metadata available in 956maps catalog.';
    const wellText = ex.eaaWells?.length > 0
      ? `Nearest water station: ${ex.eaaWells[0].name} (${ex.eaaWells[0].type}, ${ex.eaaWells[0].miles} mi).`
      : 'No TCEQ water monitoring station within 8 miles.';

    slide.addText(lomrText, {
      x: rightX + 0.22,
      y: botY + 0.46,
      w: rightW - 0.44,
      h: 0.56,
      fontFace: FONT_BODY,
      fontSize: 9.5,
      color: hex(BRAND.ink),
      margin: 0
    });
    slide.addText(wsText, {
      x: rightX + 0.22,
      y: botY + 1.08,
      w: rightW - 0.44,
      h: 0.48,
      fontFace: FONT_BODY,
      fontSize: 9.2,
      color: hex(BRAND.inkSoft),
      margin: 0
    });
    slide.addText(wellText, {
      x: rightX + 0.22,
      y: botY + 1.62,
      w: rightW - 0.44,
      h: 0.42,
      fontFace: FONT_BODY,
      fontSize: 9,
      color: hex(BRAND.muted),
      margin: 0
    });
  }
  else if (model.templateId === 'agriculture') {
    const sf = model.extras?.soilFull;
    addSectionLabel(slide, 'USDA SSURGO Farmland & Soil Profile', rightX + 0.22, botY + 0.16, rightW - 0.44);
    slide.addText(sf?.farmlandClass || 'Farmland class not mapped for this parcel', {
      x: rightX + 0.22,
      y: botY + 0.46,
      w: rightW - 0.44,
      h: 0.34,
      fontFace: FONT_HEAD,
      fontSize: 13.5,
      bold: true,
      color: hex(BRAND.clayDark),
      margin: 0
    });
    const soilMeta = [
      sf?.name ? `Series: ${sf.name}` : null,
      sf?.taxOrder ? `Soil Order: ${sf.taxOrder}` : null,
      sf?.drainage ? `Drainage: ${sf.drainage}` : null,
      sf?.hydroGroup ? `Hydrologic Group: ${sf.hydroGroup}` : null,
      sf?.aws100 !== null && sf?.aws100 !== undefined ? `Available Water (0–100cm): ${sf.aws100.toFixed(1)} cm` : null
    ].filter(Boolean).join(' · ');
    slide.addText(trunc(soilMeta || model.risks.soil.meaning, 220), {
      x: rightX + 0.22,
      y: botY + 0.88,
      w: rightW - 0.44,
      h: 1.15,
      fontFace: FONT_BODY,
      fontSize: 9.5,
      color: hex(BRAND.inkSoft),
      valign: 'top',
      margin: 0
    });
  }
  else {
    // Plain-English Zoning & Overlays (overview + real-estate)
    addSectionLabel(slide, 'Zoning — What Can Be Built', rightX + 0.22, botY + 0.16, rightW - 0.44);
    slide.addShape(pptx.ShapeType.roundRect, {
      x: rightX + 0.22,
      y: botY + 0.46,
      w: 0.96,
      h: 0.32,
      rectRadius: 0.05,
      fill: { color: hex(BRAND.sand) },
      line: { type: 'none' }
    });
    slide.addText(trunc(model.zoning.code, 10), {
      x: rightX + 0.22,
      y: botY + 0.49,
      w: 0.96,
      h: 0.26,
      fontFace: 'Consolas',
      fontSize: 10.5,
      bold: true,
      color: hex(BRAND.ink),
      align: 'center',
      margin: 0
    });
    slide.addText(trunc(model.zoning.name, 34), {
      x: rightX + 1.3,
      y: botY + 0.48,
      w: rightW - 1.52,
      h: 0.3,
      fontFace: FONT_HEAD,
      fontSize: 13.5,
      bold: true,
      color: hex(BRAND.ink),
      margin: 0
    });
    slide.addText(trunc(model.zoning.meaning, 175), {
      x: rightX + 0.22,
      y: botY + 0.88,
      w: rightW - 0.44,
      h: 0.7,
      fontFace: FONT_BODY,
      fontSize: 9.5,
      color: hex(BRAND.inkSoft),
      valign: 'top',
      margin: 0
    });
    const ovText = model.zoning.overlays.length > 0
      ? `Overlays: ${model.zoning.overlays.map(o => o.name).join(' · ')}`
      : (model.civicDirectory.find(r => r.label === 'Historic District')?.value !== 'None designated'
          ? `Historic review: ${model.civicDirectory.find(r => r.label === 'Historic District').value}`
          : 'No special historic or river zoning overlays recorded.');
    slide.addText(trunc(ovText, 120), {
      x: rightX + 0.22,
      y: botY + 1.68,
      w: rightW - 0.44,
      h: 0.38,
      fontFace: FONT_BODY,
      fontSize: 8.8,
      bold: model.zoning.overlays.length > 0,
      color: hex(BRAND.tealDark),
      margin: 0
    });
  }
}

function buildSlide3Detail(pptx, model) {
  const slide = pptx.addSlide();
  const topY = 1.12;
  const bodyH = 5.66;
  const colGap = 0.28;
  const colW = (SLIDE_W - MARGIN_X * 2 - colGap) / 2;
  const leftX = MARGIN_X;
  const rightX = MARGIN_X + colW + colGap;

  if (model.templateId === 'real-estate') {
    addChrome(slide, pptx, {
      title: 'Parcel Appraisal, Fair Market Rents, Fiber & Schools',
      placeLabel: model.placeLabel,
      badge: `956MAPS · ${model.template.badge}`,
      slideNum: 3
    });
    const ex = model.extras || {};
    const p = ex.parcel;
    const fmr = ex.hudFmr;
    const bb = ex.broadband;
    const parcelRows = [
      {
        label: 'BCAD Parcel ID & Market Value',
        value: p
          ? `Prop ID ${p.propId || 'N/A'} · ${p.marketValue ? formatCurrency(p.marketValue) : 'Value N/A'}${p.taxYear ? ` (${p.taxYear})` : ''}`
          : 'Parcel record unavailable at this coordinate',
        bold: true
      },
      {
        label: 'Acreage & Land Use',
        value: p
          ? `${p.area ? `${p.area.toFixed(2)} ${p.areaUnit}` : 'Area N/A'} · ${p.landUseGroup || p.landUseCode || 'Unclassified'}`
          : 'Not mapped'
      },
      {
        label: 'Legal Description & Historic Review',
        value: `${p?.legalDesc ? trunc(p.legalDesc, 44) : 'See BCAD'} · Historic: ${model.civicDirectory.find(r => r.label === 'Historic District')?.value || 'None'}`
      },
      {
        label: `HUD Fair Market Rents${fmr?.zip ? ` (ZIP ${fmr.zip})` : ''}`,
        value: fmr
          ? `Studio ${formatCurrency(fmr.br0) || 'N/A'} · 1BR ${formatCurrency(fmr.br1) || 'N/A'} · 2BR ${formatCurrency(fmr.br2) || 'N/A'} · 3BR ${formatCurrency(fmr.br3) || 'N/A'} · 4BR ${formatCurrency(fmr.br4) || 'N/A'}`
          : 'HUD Small Area FMR unavailable for this ZIP'
      },
      {
        label: 'FCC Fiber & Broadband Coverage',
        value: bb
          ? `${bb.fiberPct !== null ? `${Math.round(bb.fiberPct)}% fiber` : 'Fiber N/A'} · ${bb.servedPct !== null ? `${Math.round(bb.servedPct)}% served` : ''} · ${bb.providers || 0} providers (${bb.fiberProviders || 0} fiber)`
          : 'FCC Broadband Fabric data unavailable'
      }
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Parcel, Rents & Connectivity',
      rows: parcelRows,
      x: leftX,
      y: topY,
      w: colW,
      h: bodyH
    });

    // Right: School District & TEA A-F Campus Ratings
    addCard(slide, pptx, rightX, topY, colW, bodyH);
    const pad = 0.24;
    addSectionLabel(slide, 'School District & Nearby TEA A–F Ratings', rightX + pad, topY + 0.18, colW - pad * 2);
    const districtName = model.civicDirectory.find(r => r.label === 'School District')?.value || 'Not mapped';
    slide.addText(districtName, {
      x: rightX + pad,
      y: topY + 0.44,
      w: colW - pad * 2,
      h: 0.34,
      fontFace: FONT_HEAD,
      fontSize: 15,
      bold: true,
      color: hex(BRAND.ink),
      margin: 0
    });

    const schools = ex.teaSchools || [];
    if (schools.length === 0) {
      slide.addText('No rated TEA campuses found within 5 miles.', {
        x: rightX + pad,
        y: topY + 1.0,
        w: colW - pad * 2,
        h: 0.4,
        fontFace: FONT_BODY,
        fontSize: 10,
        italic: true,
        color: hex(BRAND.muted),
        margin: 0
      });
    }
    else {
      let sy = topY + 0.94;
      for (const sc of schools.slice(0, 5)) {
        const badgeFill = sc.rating === 'A'
          ? BRAND.teal
          : sc.rating === 'B'
            ? '#5A7D68'
            : sc.rating === 'C'
              ? '#C88A2E'
              : BRAND.clay;
        slide.addShape(pptx.ShapeType.roundRect, {
          x: rightX + pad,
          y: sy + 0.04,
          w: 0.46,
          h: 0.46,
          rectRadius: 0.06,
          fill: { color: hex(badgeFill) },
          line: { type: 'none' }
        });
        slide.addText(sc.rating || 'NR', {
          x: rightX + pad,
          y: sy + 0.08,
          w: 0.46,
          h: 0.36,
          fontFace: FONT_HEAD,
          fontSize: 15,
          bold: true,
          color: 'FFFFFF',
          align: 'center',
          margin: 0
        });
        slide.addText(trunc(sc.name, 40), {
          x: rightX + pad + 0.6,
          y: sy + 0.02,
          w: colW - pad * 2 - 1.35,
          h: 0.24,
          fontFace: FONT_BODY,
          fontSize: 10.5,
          bold: true,
          color: hex(BRAND.ink),
          margin: 0
        });
        slide.addText(`${sc.type || 'School'}${sc.grades ? ` (${sc.grades})` : ''}${sc.score ? ` · Score ${sc.score}` : ''}`, {
          x: rightX + pad + 0.6,
          y: sy + 0.28,
          w: colW - pad * 2 - 1.35,
          h: 0.22,
          fontFace: FONT_BODY,
          fontSize: 8.8,
          color: hex(BRAND.muted),
          margin: 0
        });
        slide.addText(`${sc.miles} mi`, {
          x: rightX + colW - pad - 0.72,
          y: sy + 0.14,
          w: 0.72,
          h: 0.24,
          fontFace: FONT_BODY,
          fontSize: 9.5,
          bold: true,
          color: hex(BRAND.inkSoft),
          align: 'right',
          margin: 0
        });
        sy += 0.88;
      }
    }
    return;
  }

  if (model.templateId === 'land-survey') {
    addChrome(slide, pptx, {
      title: 'USDA SSURGO Soil Engineering, Geology & Ecological Constraints',
      placeLabel: model.placeLabel,
      badge: `956MAPS · ${model.template.badge}`,
      slideNum: 3
    });
    const ex = model.extras || {};
    const sf = ex.soilFull;
    const soilRows = [
      { label: 'Soil Map Unit', value: sf?.name || model.risks.soil.displayName || 'Not mapped', bold: true },
      { label: 'Drainage & Hydrologic Group', value: `${sf?.drainage || 'N/A'} · Group ${sf?.hydroGroup || model.risks.soil.hydroGroup || 'N/A'}` },
      { label: 'Dwellings Without Basements (Clay)', value: sf?.dwellingNoBasement || model.risks.soil.word },
      { label: 'Concrete / Uncoated Steel Corrosion', value: `Concrete: ${sf?.corrosionConcrete || 'N/A'} · Steel: ${sf?.corrosionSteel || 'N/A'}` },
      { label: 'Soil Taxonomy & Flood Frequency', value: `${sf?.taxOrder || 'N/A'} · Surface flooding: ${sf?.floodFreq || 'None'}` }
    ];
    addDirectoryCard(slide, pptx, {
      title: 'USDA SSURGO Geotechnical Ratings',
      rows: soilRows,
      x: leftX,
      y: topY,
      w: colW,
      h: bodyH
    });

    const geo = ex.geology;
    const hab = ex.habitat;
    const wet = ex.wetlands;
    const dams = ex.dams;
    const geoRows = [
      {
        label: 'USGS Geologic Formation',
        value: geo?.unitName ? `${geo.unitCode ? `${geo.unitCode} — ` : ''}${geo.unitName} (${geo.period || geo.category})` : 'Not mapped',
        bold: true
      },
      {
        label: 'Karst & Geologic Fault Proximity',
        value: [
          geo?.nearestKarst ? `Karst: ${trunc(geo.nearestKarst.label, 34)} (${geo.nearestKarst.miles} mi)` : 'No mapped karst within 5 mi',
          geo?.nearestFault ? `Fault: ${geo.nearestFault.miles} mi` : null
        ].filter(Boolean).join(' · ')
      },
      {
        label: 'USFWS Critical Habitat',
        value: hab?.onSite
          ? `ON SITE: ${hab.onSite}`
          : (hab?.nearest ? `Nearest: ${hab.nearest.name} (${hab.nearest.miles} mi)` : 'None within 10 miles')
      },
      {
        label: 'USFWS National Wetlands (½ mi)',
        value: wet?.onSiteType
          ? `On-site ${wet.onSiteType} · ${wet.countWithinHalfMi} feature(s) within ½ mi`
          : (wet?.countWithinHalfMi > 0
              ? `${wet.countWithinHalfMi} wetland(s) within ½ mi · Nearest: ${wet.nearest?.type || 'Wetland'} (${wet.nearest?.miles} mi)`
              : 'No mapped NWI wetlands within ½ mile')
      },
      {
        label: 'USACE Regulated Dams Nearby',
        value: dams?.nearest?.length > 0
          ? `${dams.nearest[0].name} (${dams.nearest[0].hazard || 'N/A'} hazard, ${dams.nearest[0].miles} mi) · ${dams.within5MiCount} within 5 mi`
          : 'No USACE dams mapped nearby'
      }
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Geology, Karst, Habitat & Wetlands',
      rows: geoRows,
      x: rightX,
      y: topY,
      w: colW,
      h: bodyH
    });
    return;
  }

  if (model.templateId === 'agriculture') {
    addChrome(slide, pptx, {
      title: 'Water Resources, Watersheds, Dams & Local Food System',
      placeLabel: model.placeLabel,
      badge: `956MAPS · ${model.template.badge}`,
      slideNum: 3
    });
    const ex = model.extras || {};
    const surgeInfo = model.risks.stormSurge || model.risks.aquifer;
    const waterRows = [
      { label: 'NOAA Storm Surge Zone', value: `${surgeInfo.short} — ${trunc(surgeInfo.meaning, 60)}`, bold: true },
      {
        label: 'Nearest Water Monitoring Station',
        value: ex.eaaWells?.length > 0
          ? `${ex.eaaWells[0].name} (${ex.eaaWells[0].type}, ${ex.eaaWells[0].miles} mi)`
          : 'No monitoring station within 8 miles'
      },
      {
        label: 'Basin & HUC-12 Watershed',
        value: ex.watersheds
          ? `${ex.watersheds.saraBasin || 'Lower Rio Grande'} · ${ex.watersheds.huc12Name || 'HUC-12 N/A'} (${ex.watersheds.huc12 || ''})`
          : 'Not mapped'
      },
      {
        label: 'Nearest TCEQ Water Quality Station',
        value: ex.waterQuality?.length > 0
          ? `${ex.waterQuality[0].name} (${ex.waterQuality[0].miles} mi)${ex.waterQuality[0].ecoli !== null ? ` · E. coli ${ex.waterQuality[0].ecoli} CFU` : ''}`
          : 'No monitoring station mapped'
      },
      { label: 'FEMA Floodplain Status', value: `${model.risks.flood.code} (${model.risks.flood.word})` }
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Coastal Surge, Watershed & Water Quality',
      rows: waterRows,
      x: leftX,
      y: topY,
      w: colW,
      h: bodyH
    });

    const nrcsDam = ex.dams?.nearestNrcs?.[0] || ex.dams?.nearest?.[0];
    const food = ex.foodAccess;
    const snap = ex.snapMarkets;
    const agRows = [
      {
        label: 'Nearest NRCS / USACE Watershed Dam',
        value: nrcsDam
          ? `${nrcsDam.name} on ${nrcsDam.stream || 'creek'} (${nrcsDam.isNrcs ? 'NRCS' : nrcsDam.purpose || 'USACE'}, ${nrcsDam.miles} mi)`
          : 'No watershed dam mapped nearby',
        bold: true
      },
      {
        label: 'USDA Food Access Tract Status',
        value: food
          ? `${food.category || (food.lowIncome ? 'Low-income tract' : 'Standard access')}${food.povertyRate !== null ? ` · ${food.povertyRate.toFixed(1)}% poverty` : ''}`
          : 'Tract food access data unavailable'
      },
      {
        label: 'Nearest Farmers Market',
        value: snap?.farmersMarkets?.length > 0
          ? `${snap.farmersMarkets[0].name} (${snap.farmersMarkets[0].miles} mi)`
          : 'None within 8 miles'
      },
      {
        label: 'SNAP-Authorized Retailers (2 mi)',
        value: snap
          ? `${snap.snapWithin2Mi.toLocaleString('en-US')} SNAP-authorized food locations within 2 miles`
          : 'Unavailable'
      },
      {
        label: 'High-Res Agricultural Imagery',
        value: 'USDA 30m Cropland Data Layer (2024) & TxGIO NAIP Aerial Imagery linked on Slide 4'
      }
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Watershed Dams & Food Access',
      rows: agRows,
      x: rightX,
      y: topY,
      w: colW,
      h: bodyH
    });
    return;
  }

  if (model.templateId === 'crime-safety') {
    const ex = model.extras || {};
    const mc = ex.municipalCrime;
    const bp = ex.bcsoPatrol;
    const showMunicipalProfile = Boolean(mc && !mc.isSanAntonio);

    addChrome(slide, pptx, {
      title: showMunicipalProfile
        ? `${mc.municipality} ${mc.year || 2025} Crime Profile (Texas DPS & TCOLE)`
        : 'Local Calls & Agency NIBRS Offenses',
      placeLabel: model.placeLabel,
      badge: `956MAPS · ${model.template.badge}`,
      slideNum: 3
    });

    if (showMunicipalProfile) {
      const agencyDesc = [
        mc.agencyLabel || mc.agencyName,
        mc.jurisdictionType || null,
        mc.population ? `Pop. ${mc.population.toLocaleString('en-US')}` : null
      ].filter(Boolean).join(' · ');
      const rateDesc = [
        mc.ratePer100k !== null && mc.ratePer100k !== undefined
          ? `${mc.ratePer100k.toLocaleString('en-US', { maximumFractionDigits: 1 })} per 100,000 residents`
          : 'Rate N/A',
        mc.reportingStatus || (mc.monthsReported && mc.monthsReported < 12 ? `Partial DPS UCR (${mc.monthsReported} mo)` : 'Texas DPS UCR')
      ].filter(Boolean).join(' · ');
      const clearanceDesc = [
        mc.offenses !== null && mc.offenses !== undefined ? `${mc.offenses.toLocaleString('en-US')} total offenses` : null,
        mc.clearances !== null && mc.clearances !== undefined
          ? `${mc.clearances.toLocaleString('en-US')} cleared${mc.clearancePct !== null && mc.clearancePct !== undefined ? ` (${mc.clearancePct.toFixed(1)}%)` : ''}`
          : null,
        mc.arrests !== null && mc.arrests !== undefined ? `${mc.arrests.toLocaleString('en-US')} arrests` : null
      ].filter(Boolean).join(' · ');
      const muniRows = [
        { label: 'Policing Agency & Jurisdiction', value: agencyDesc, bold: true },
        { label: `${mc.year || 2025} Index Crime Rate (Texas DPS)`, value: rateDesc, bold: true },
        { label: 'Offenses, Clearances & Arrests', value: clearanceDesc || 'Not reported' },
        {
          label: '2025 TCOLE Traffic Stops',
          value: mc.tcoleStops !== null && mc.tcoleStops !== undefined
            ? `${mc.tcoleStops.toLocaleString('en-US')} traffic stops reported in 2025`
            : 'Not reported by agency'
        },
        mc.isUnincorporated && bp?.isPrimary
          ? {
              label: 'Commissioner Precinct',
              value: `Precinct ${bp.district}`
            }
          : {
              label: 'Municipal vs. Countywide Coverage',
              value: 'Municipal crime feeds vary by city; FBI NIBRS, TCOLE stops & TxDOT severe crashes cover Cameron County.'
            }
      ];

      addDirectoryCard(slide, pptx, {
        title: `${mc.municipality} Policing & Crime Summary`,
        rows: muniRows,
        x: leftX,
        y: topY,
        w: colW,
        h: bodyH
      });

      const rateDetail = [
        mc.ratePer100k !== null && mc.ratePer100k !== undefined ? `${Math.round(mc.ratePer100k).toLocaleString('en-US')}/100k` : null,
        mc.clearancePct !== null && mc.clearancePct !== undefined ? `${mc.clearancePct.toFixed(1)}% cleared` : null
      ].filter(Boolean).join(' · ');

      addHorizontalBarBlock(slide, pptx, {
        title: `${mc.year || 2025} Texas DPS Index Offenses`,
        windowLabel: `${mc.municipality} · ${mc.agencyLabel || mc.agencyName}`,
        total: mc.offenses || 0,
        totalDetail: rateDetail,
        items: mc.offenseItems || [],
        other: mc.offenseOther || 0,
        x: rightX,
        y: topY,
        w: colW,
        h: bodyH,
        accentColor: BRAND.clay,
        emptyNote: 'No 2025 index offense breakdown reported for this agency.'
      });
      return;
    }

    if (model.activity.isSuburban && !model.activity.police && !ex.sapdOffenses) {
      addCard(slide, pptx, leftX, topY, SLIDE_W - MARGIN_X * 2, 2.2, { fill: BRAND.clayTint, border: BRAND.clay });
      addSectionLabel(slide, 'Municipal Coverage Note', leftX + 0.25, topY + 0.25, 8);
      slide.addText(
        `Municipal call tables vary across Cameron County cities (${model.activity.suburbanCity}). See Slide 4 for countywide agency statistics and TxDOT severe crash data.`,
        {
          x: leftX + 0.25,
          y: topY + 0.65,
          w: SLIDE_W - MARGIN_X * 2 - 0.5,
          h: 1.2,
          fontFace: FONT_BODY,
          fontSize: 12.5,
          color: hex(BRAND.ink),
          margin: 0
        }
      );
      return;
    }

    addHorizontalBarBlock(slide, pptx, {
      title: 'Local Calls (¼ mi)',
      windowLabel: model.activity.police?.windowLabel || 'Municipal feed · ¼ mile radius',
      total: model.activity.police?.total || 0,
      items: model.activity.police?.items || [],
      other: model.activity.police?.other || 0,
      x: leftX,
      y: topY,
      w: colW,
      h: bodyH,
      accentColor: BRAND.clay,
      emptyNote: model.activity.isSuburban
        ? `Municipal call feeds vary by city (${model.activity.suburbanCity}).`
        : 'No municipal calls recorded within ¼ mile.'
    });

    const off = ex.sapdOffenses;
    const againstNote = off?.byAgainst
      ? Object.entries(off.byAgainst).slice(0, 3).map(([k, v]) => `${k}: ${v.toLocaleString('en-US')}`).join(' · ')
      : '';
    addHorizontalBarBlock(slide, pptx, {
      title: `FBI NIBRS Offenses${off?.zip ? ` (ZIP ${off.zip})` : ''}`,
      windowLabel: off?.windowLabel || 'Agency NIBRS history',
      total: off?.total || 0,
      totalDetail: againstNote ? trunc(againstNote, 36) : '',
      items: off?.items || [],
      other: off?.other || 0,
      x: rightX,
      y: topY,
      w: colW,
      h: bodyH,
      accentColor: BRAND.teal,
      emptyNote: 'No NIBRS offense summary available for this area.'
    });
    return;
  }

  // Default: overview — Slide 3 Civic Directory & Nearby Services (10 fields across 2 columns)
  addChrome(slide, pptx, {
    title: 'Civic Directory & Nearby Services',
    placeLabel: model.placeLabel,
    badge: `956MAPS · ${model.template.badge}`,
    slideNum: 3
  });
  addDirectoryCard(slide, pptx, {
    title: 'Governance, Districts & Place',
    rows: model.civicDirectory.slice(0, 5),
    x: leftX,
    y: topY,
    w: colW,
    h: bodyH
  });
  addDirectoryCard(slide, pptx, {
    title: 'Equity, Safety & Nearby Services',
    rows: model.civicDirectory.slice(5, 10),
    x: rightX,
    y: topY,
    w: colW,
    h: bodyH
  });
}

function buildSlide4ActivityAndSources(pptx, model) {
  const slide = pptx.addSlide();
  const topY = 1.12;
  const fullW = SLIDE_W - MARGIN_X * 2;
  const sourcesH = 1.48;
  const sourcesY = 6.86 - sourcesH;
  const mainH = sourcesY - topY - 0.22;

  if (model.templateId === 'crime-safety') {
    addChrome(slide, pptx, {
      title: 'Countywide Safety, TxDOT Severe Crashes & Sources',
      placeLabel: model.placeLabel,
      badge: `956MAPS · ${model.template.badge}`,
      slideNum: 4
    });
    const ex = model.extras || {};
    const gap = 0.28;
    const colW = (fullW - gap) / 2;

    addHorizontalBarBlock(slide, pptx, {
      title: 'TCOLE / County Safety Records',
      windowLabel: ex.bcso30d?.windowLabel || 'Cameron County records',
      total: ex.bcso30d?.total1Mi || 0,
      totalDetail: ex.bcso30d?.totalQuarterMi > 0 ? `${ex.bcso30d.totalQuarterMi} within ¼ mi` : (ex.bcso30d?.division || ''),
      items: ex.bcso30d?.items || [],
      other: ex.bcso30d?.other || 0,
      x: MARGIN_X,
      y: topY,
      w: colW,
      h: mainH,
      accentColor: BRAND.teal,
      emptyNote: 'No county incident records within 1 mile.'
    });

    const cr = ex.severeCrashes;
    const crashDetail = cr
      ? `${cr.fatal} fatal · ${cr.serious} serious · ${cr.pedOrBike} ped/bike`
      : '';
    addHorizontalBarBlock(slide, pptx, {
      title: 'TxDOT Severe Crashes (½ mi)',
      windowLabel: cr?.windowLabel || '2019–2024 fatal & serious injury',
      total: cr?.totalHalfMi || 0,
      totalDetail: crashDetail,
      items: cr?.topRoads || [],
      other: cr?.otherRoads || 0,
      x: MARGIN_X + colW + gap,
      y: topY,
      w: colW,
      h: mainH,
      accentColor: BRAND.clay,
      emptyNote: 'No fatal or serious injury crashes recorded within ½ mile.'
    });

    addSourcesFooterCard(slide, pptx, model, { x: MARGIN_X, y: sourcesY, w: fullW, h: sourcesH });
    return;
  }

  if (model.templateId === 'agriculture') {
    addChrome(slide, pptx, {
      title: 'Cropland & Aerial Imagery Links, Markets & Sources',
      placeLabel: model.placeLabel,
      badge: `956MAPS · ${model.template.badge}`,
      slideNum: 4
    });
    const gap = 0.28;
    const colW = (fullW - gap) / 2;

    // Left: Direct imagery links card
    addCard(slide, pptx, MARGIN_X, topY, colW, mainH);
    addSectionLabel(slide, 'Direct Cloud-Native Imagery Maps', MARGIN_X + 0.24, topY + 0.2, colW - 0.48);

    const links = [
      {
        ...IMAGERY_CATALOG_LINKS.cropland,
        desc: '30-meter crop-specific land cover classification across Cameron County (cotton, sorghum, citrus, coastal marsh, developed).'
      },
      {
        ...IMAGERY_CATALOG_LINKS.naip,
        desc: 'High-resolution leaf-on true-color aerial imagery for inspecting fence lines, stock ponds, tree canopy, and fields.'
      }
    ];
    let ly = topY + 0.56;
    for (const item of links) {
      addCard(slide, pptx, MARGIN_X + 0.24, ly, colW - 0.48, 1.48, { fill: BRAND.canvas, border: BRAND.line });
      slide.addText(item.title, {
        x: MARGIN_X + 0.4,
        y: ly + 0.14,
        w: colW - 0.8,
        h: 0.28,
        fontFace: FONT_HEAD,
        fontSize: 12.5,
        bold: true,
        color: hex(BRAND.tealDark),
        underline: true,
        hyperlink: { url: item.url },
        margin: 0
      });
      slide.addText(item.desc, {
        x: MARGIN_X + 0.4,
        y: ly + 0.46,
        w: colW - 0.8,
        h: 0.6,
        fontFace: FONT_BODY,
        fontSize: 9,
        color: hex(BRAND.inkSoft),
        margin: 0
      });
      slide.addText(item.url, {
        x: MARGIN_X + 0.4,
        y: ly + 1.12,
        w: colW - 0.8,
        h: 0.22,
        fontFace: FONT_BODY,
        fontSize: 8,
        color: hex(BRAND.teal),
        hyperlink: { url: item.url },
        margin: 0
      });
      ly += 1.66;
    }

    // Right: Nearby farmers markets & SNAP retailers
    const snap = model.extras?.snapMarkets;
    const marketRows = [
      ...(snap?.farmersMarkets || []).map(m => ({
        label: `Farmers Market · ${m.miles} mi`,
        value: `${m.name}${m.address ? ` — ${m.address}` : ''}`
      })),
      ...(snap?.nearestRetailers || []).slice(0, Math.max(0, 4 - (snap?.farmersMarkets?.length || 0))).map(r => ({
        label: `${r.type || 'SNAP Retailer'} · ${r.miles} mi`,
        value: `${r.name}${r.address ? ` — ${r.address}` : ''}`
      }))
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Nearby Farmers Markets & SNAP Access',
      rows: marketRows.length > 0 ? marketRows : [{ label: 'Local Markets', value: 'No farmers markets or SNAP retailers within 8 miles.' }],
      x: MARGIN_X + colW + gap,
      y: topY,
      w: colW,
      h: mainH
    });

    addSourcesFooterCard(slide, pptx, model, { x: MARGIN_X, y: sourcesY, w: fullW, h: sourcesH });
    return;
  }

  if (model.templateId === 'land-survey') {
    addChrome(slide, pptx, {
      title: 'Nearby Flood Revisions, Monitoring Wells, Dams & Sources',
      placeLabel: model.placeLabel,
      badge: `956MAPS · ${model.template.badge}`,
      slideNum: 4
    });
    const ex = model.extras || {};
    const gap = 0.28;
    const colW = (fullW - gap) / 2;

    const lomrRows = (ex.lomr?.nearest || []).map(l => ({
      label: `FEMA LOMR ${l.caseNo} · ${l.miles} mi`,
      value: `${l.source || 'Floodway revision'} (Effective ${l.effDate || l.year || 'N/A'})`
    }));
    const wellRows = (ex.eaaWells || []).slice(0, 2).map(w => ({
      label: `Water Station · ${w.miles} mi`,
      value: `${w.name}${w.zone ? ` (${w.zone})` : ''}`
    }));
    addDirectoryCard(slide, pptx, {
      title: 'Flood Revisions & Water Monitoring Sites',
      rows: [...lomrRows, ...wellRows].slice(0, 5).length > 0
        ? [...lomrRows, ...wellRows].slice(0, 5)
        : [{ label: 'Hydrology', value: 'No LOMR revisions within 1 mi or monitoring stations within 8 mi.' }],
      x: MARGIN_X,
      y: topY,
      w: colW,
      h: mainH
    });

    const damRows = (ex.dams?.nearest || []).map(d => ({
      label: `USACE Dam · ${d.miles} mi`,
      value: `${d.name}${d.stream ? ` on ${d.stream}` : ''} · Hazard: ${d.hazard || 'N/A'}${d.heightFt ? ` · ${d.heightFt} ft` : ''}`
    }));
    addDirectoryCard(slide, pptx, {
      title: 'Nearby Regulated Dams & Civic Reference',
      rows: [
        ...damRows,
        { label: 'Municipality / Jurisdiction', value: model.civicDirectory[0]?.value || 'Cameron County' },
        { label: 'Zoning Classification', value: `${model.zoning.code} · ${model.zoning.name}` }
      ].slice(0, 5),
      x: MARGIN_X + colW + gap,
      y: topY,
      w: colW,
      h: mainH
    });

    addSourcesFooterCard(slide, pptx, model, { x: MARGIN_X, y: sourcesY, w: fullW, h: sourcesH });
    return;
  }

  // Overview & Real Estate: Slide 4 — ¼-Mile Neighborhood Activity & Sources
  addChrome(slide, pptx, {
    title: model.templateId === 'real-estate'
      ? '¼-Mile Building Permits, Neighborhood Activity & Sources'
      : '¼-Mile Neighborhood Activity & Sources',
    placeLabel: model.placeLabel,
    badge: `956MAPS · ${model.template.badge}`,
    slideNum: 4
  });

  if (model.activity.isSuburban && !model.activity.hasAny) {
    addCard(slide, pptx, MARGIN_X, topY, fullW, mainH, { fill: BRAND.clayTint, border: BRAND.clay });
    addSectionLabel(slide, 'Cameron County Municipal Coverage Note', MARGIN_X + 0.3, topY + 0.35, fullW - 0.6);
    slide.addText(
      `Municipal zoning, building permits, and local call feeds vary by city across Cameron County (${model.activity.suburbanCity}).`,
      {
        x: MARGIN_X + 0.3,
        y: topY + 0.78,
        w: fullW - 0.6,
        h: 1.1,
        fontFace: FONT_HEAD,
        fontSize: 16,
        color: hex(BRAND.ink),
        margin: 0
      }
    );
    slide.addText(
      'Countywide, state, and federal datasets — including FEMA coastal & inland floodplains, NOAA hurricane storm surge, USDA SSURGO soils, CCAD parcels, colonias, and TxDOT severe crashes — remain fully covered in 956maps.',
      {
        x: MARGIN_X + 0.3,
        y: topY + 1.95,
        w: fullW - 0.6,
        h: 0.9,
        fontFace: FONT_BODY,
        fontSize: 11,
        color: hex(BRAND.inkSoft),
        margin: 0
      }
    );
  }
  else {
    const gap = 0.22;
    const colW = (fullW - gap * 2) / 3;
    const blocks = model.templateId === 'real-estate'
      ? [
          {
            title: 'Building Permits',
            data: model.activity.permits,
            fallbackWindow: 'last 12 months · ¼ mi',
            accent: BRAND.clay
          },
          {
            title: '311 Service Requests',
            data: model.activity.calls311,
            fallbackWindow: 'last 12 months · ¼ mi',
            accent: BRAND.teal
          },
          {
            title: '7-Day Police Calls',
            data: model.activity.police,
            fallbackWindow: 'last 7 days · ¼ mi',
            accent: '#5A7D68'
          }
        ]
      : [
          {
            title: '311 Service Requests',
            data: model.activity.calls311,
            fallbackWindow: 'last 12 months · ¼ mi',
            accent: BRAND.teal
          },
          {
            title: 'Building Permits',
            data: model.activity.permits,
            fallbackWindow: 'last 12 months · ¼ mi',
            accent: BRAND.clay
          },
          {
            title: '7-Day Police Calls',
            data: model.activity.police,
            fallbackWindow: 'last 7 days · ¼ mi',
            accent: '#5A7D68'
          }
        ];

    blocks.forEach((blk, idx) => {
      addHorizontalBarBlock(slide, pptx, {
        title: blk.title,
        windowLabel: blk.data?.windowLabel || blk.fallbackWindow,
        total: blk.data?.total || 0,
        totalDetail: blk.data?.valuationLabel || '',
        items: blk.data?.items || [],
        other: blk.data?.other || 0,
        x: MARGIN_X + idx * (colW + gap),
        y: topY,
        w: colW,
        h: mainH,
        accentColor: blk.accent,
        emptyNote: 'No activity recorded within ¼ mile.'
      });
    });
  }

  addSourcesFooterCard(slide, pptx, model, { x: MARGIN_X, y: sourcesY, w: fullW, h: sourcesH });
}

export async function buildPptxBlob(model, visuals) {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Isaac Corley';
  pptx.company = '956maps';
  pptx.subject = `${model.template.title} — ${model.placeLabel}`;
  pptx.title = `956maps ${model.template.title}: ${model.placeLabel}`;

  buildSlide1Cover(pptx, model, visuals);
  buildSlide2Context(pptx, model, visuals);
  buildSlide3Detail(pptx, model);
  buildSlide4ActivityAndSources(pptx, model);

  const output = await pptx.write({ outputType: 'blob' });
  if (output instanceof Blob) {
    return output;
  }
  return new Blob([output], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  });
}
