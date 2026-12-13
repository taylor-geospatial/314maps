// Lazily imported 4-slide 16:9 PowerPoint (.pptx) builder for 314maps address briefings.
// Imported ONLY when the user clicks "Download PowerPoint (.pptx)" so pptxgenjs stays out of main bundle.

import PptxGenJS from 'pptxgenjs';
import { formatDistance, humanCase } from './saPlainLanguage';
import {
  BRAND,
  SEX_OFFENDER_REGISTRY_URL,
  formatCurrency,
  IMAGERY_CATALOG_LINKS,
  METER_FILL_GOOD_TINT_HEX,
  meterWordHex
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
    slide.addText(badge || '314MAPS', {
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

const METER_LABEL_W = 1.5;

function addRiskMeterRow(slide, pptx, { label, info, x, y, w, meaning = true, cityOnly = false, cityOnlyNote = '' }) {
  // Outside the city a city-only layer is labelled, not measured: four empty
  // segments in a deck read as a clean bill of health that was never checked.
  if (cityOnly) {
    slide.addText(label, {
      x,
      y,
      w: METER_LABEL_W,
      h: 0.26,
      fontFace: FONT_BODY,
      fontSize: 10,
      bold: true,
      color: hex(BRAND.ink),
      wrap: false,
      margin: 0
    });
    slide.addText(cityOnlyNote || 'City of St. Louis data only', {
      x: x + METER_LABEL_W + 0.06,
      y,
      w: Math.max(1, w - METER_LABEL_W - 0.06),
      h: 0.26,
      fontFace: FONT_BODY,
      fontSize: 9,
      italic: true,
      color: hex(BRAND.muted),
      margin: 0
    });
    return;
  }

  const level = Number.isFinite(info?.level) ? Math.max(0, Math.min(3, info.level)) : null;
  const filled = level === null ? 0 : level + 1;
  const fillColor = level === null ? BRAND.riskUnknown : BRAND.risk[level];

  // 1.15 in was too narrow for "Vacancy & Blight" at 10.5 pt Calibri Bold, so the
  // label box wrapped to a second line and ran into the description text below it.
  // A wider column at a slightly smaller size keeps every current label on one line.
  slide.addText(label, {
    x,
    y,
    w: METER_LABEL_W,
    h: 0.26,
    fontFace: FONT_BODY,
    fontSize: 10,
    bold: true,
    color: hex(BRAND.ink),
    wrap: false,
    margin: 0
  });

  // 4 discrete segments matching UI ramp. Good tier (level 0): tint the
  // unfilled pills faint green instead of flat grey -- see the matching
  // comment in saReportPdf.js's drawRiskMeter.
  const emptyColor = level === 0 ? METER_FILL_GOOD_TINT_HEX : BRAND.sand;
  const segW = 0.28;
  const segGap = 0.04;
  const segStartX = x + METER_LABEL_W + 0.06;
  for (let i = 0; i < 4; i++) {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: segStartX + i * (segW + segGap),
      y: y + 0.06,
      w: segW,
      h: 0.11,
      rectRadius: 0.02,
      fill: { color: hex(i < filled ? fillColor : emptyColor) },
      line: { type: 'none' }
    });
  }

  // Shared tier -> color map (meterWordHex in saReportMeta.js) -- see the
  // matching comment in saReportPdf.js's drawRiskMeter.
  const wordColor = meterWordHex(level);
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

  if (info?.meaning && meaning) {
    slide.addText(trunc(info.meaning, 112), {
      x,
      y: y + 0.26,
      w,
      h: 0.3,
      fontFace: FONT_BODY,
      fontSize: 8,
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
  emptyNote = 'No records in this window.',
  unavailable = false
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

  // Same guard as the PDF renderer: a failed/aborted fetch must read as
  // unavailable, never as a bar chart reading zero.
  if (unavailable) {
    slide.addText('Data unavailable at export time -- try exporting again.', {
      x: x + pad,
      y: y + 0.42,
      w: innerW,
      h: 0.6,
      fontFace: FONT_BODY,
      fontSize: 9.5,
      italic: true,
      color: hex(BRAND.muted),
      margin: 0
    });
    return;
  }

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
    // A nonzero total with no category breakdown (Building Permits) is not
    // "empty" -- only the renderer's zero-total case should print the note.
    if (Number.isFinite(total) && total > 0) {
      return;
    }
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
    trunc(srcList || 'City of St. Louis, St. Louis County, FEMA, CDC, Overture Maps, and U.S. Census open data.', 320),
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
        k: 'ASSESSED VALUE',
        v: ex.parcel?.assessedTotal ? formatCurrency(ex.parcel.assessedTotal, true) : 'See Assessor'
      },
      {
        k: 'ZONING',
        v: model.zoning.code || 'Outside city'
      },
      {
        k: 'MVA / MEDIAN RENT',
        v: ex.mva?.cluster
          ? `Cluster ${ex.mva.cluster}`
          : (ex.rentMarket?.medianRent ? `${formatCurrency(ex.rentMarket.medianRent)}/mo` : model.risks.flood.word)
      }
    ];
  }
  if (model.templateId === 'land-survey') {
    return [
      { k: 'FLOOD RISK', v: model.risks.flood.word },
      { k: 'STRATEGIC LAND USE', v: ex.landUse?.code ? trunc(ex.landUse.code, 12) : 'Not mapped' },
      {
        k: 'LEAD LINES (¼ MI)',
        v: ex.leadLines ? `${ex.leadLines.lead} of ${ex.leadLines.total}` : 'No records'
      }
    ];
  }
  if (model.templateId === 'environment') {
    return [
      {
        k: 'STRATEGIC LAND USE',
        v: ex.landUse?.name ? trunc(ex.landUse.name, 18) : 'Not mapped'
      },
      {
        k: '1930s HOLC GRADE',
        v: ex.holcArea?.grade ? `Grade ${ex.holcArea.grade}` : (model.risks.holc.word || 'Not mapped')
      },
      {
        k: 'BLOCK-GROUP POVERTY',
        v: ex.tractEquity?.povertyRate !== null && ex.tractEquity?.povertyRate !== undefined
          ? `${ex.tractEquity.povertyRate.toFixed(1)}%`
          : trunc(model.risks.vacancy.word, 18)
      }
    ];
  }
  if (model.templateId === 'crime-safety') {
    const mc = ex.cityCrime;
    return [
      mc
        ? {
            k: `SLMPD INCIDENTS (½ MI, ${mc.windowMonths}M)`,
            v: mc.total.toLocaleString('en-US')
          }
        : {
            k: 'CRIME INCIDENTS (150 M)',
            v: model.activity.police ? model.activity.police.total.toLocaleString('en-US') : 'None'
          },
      {
        k: 'CSB 311 (¼ MI)',
        v: ex.csb311 ? ex.csb311.total.toLocaleString('en-US') : 'N/A'
      },
      {
        k: '2025 TORNADO (½ MI)',
        v: ex.tornado2025 ? `${ex.tornado2025.total} (${ex.tornado2025.worstEfScale || 'N/A'})` : 'None'
      }
    ];
  }
  return [
    { k: 'FLOOD RISK', v: model.risks.flood.word },
    { k: 'VACANCY & BLIGHT', v: trunc(model.risks.vacancy.word, 18) },
    { k: 'ZONING', v: model.zoning.code !== 'N/A' ? `${model.zoning.code} · ${trunc(model.zoning.name, 14)}` : 'Not mapped' }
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
  slide.addText(`314MAPS · ${model.template.badge}`, {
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
    : `${formatDistance(1000, { approx: false })} isometric model around ${trunc(model.placeLabel, 40)} with 1/4-mile walk ring.`;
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
  slide.addText(`Centered on ${trunc(model.placeLabel, 42)} (${model.coordsText}) · Dashed ring = 1/4 mi`, {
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
    badge: `314MAPS · ${model.template.badge}`,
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
    const mc = ex.cityCrime;
    const pd = ex.policeDistrict;
    const jurisdictionVal = mc
      ? [mc.scope, mc.agencyLabel, pd?.district ? `District ${pd.district}` : null].filter(Boolean).join(' · ')
      : (model.civicDirectory.find(r => r.label === 'Law Enforcement Agency')?.value || 'SLMPD');
    const crimeRateVal = mc
      ? [
          `${mc.total.toLocaleString('en-US')} incidents in ${mc.windowMonths} months within ½ mi`,
          mc.violent ? `${mc.violent.toLocaleString('en-US')} against persons` : null,
          mc.property ? `${mc.property.toLocaleString('en-US')} against property` : null,
          mc.firearmInvolved ? `${mc.firearmInvolved.toLocaleString('en-US')} firearm-involved` : null
        ].filter(Boolean).join(' · ')
      : '';
    const rows = [
      {
        label: mc ? 'Policing Jurisdiction & District' : 'Law Enforcement Agency',
        value: jurisdictionVal,
        bold: true
      },
      ...(crimeRateVal
        ? [{
            label: 'SLMPD NIBRS Incidents (½ mi)',
            value: crimeRateVal,
            bold: true
          }]
        : []),
      {
        label: 'Nearest Outdoor Warning Siren',
        value: ex.nearestSiren
          ? `${ex.nearestSiren.address || ex.nearestSiren.name} (${ex.nearestSiren.miles} mi)${ex.nearestSiren.working ? ' · reported working' : ''}`
          : 'None within 5 miles'
      },
      {
        label: '2025 Tornado Damage Survey (½ mi)',
        value: ex.tornado2025
          ? `${ex.tornado2025.total} point(s) · worst ${ex.tornado2025.worstEfScale || 'N/A'}${ex.tornado2025.nearest?.damage ? ` · ${trunc(ex.tornado2025.nearest.damage, 48)}` : ''}`
          : 'No 2025 tornado damage survey points within ½ mile'
      },
      {
        label: 'Vacancy & Land Bank (¼ mi)',
        value: ex.vacancyArea
          ? `${ex.vacancyArea.total} flagged parcels · ${ex.vacancyArea.vacantBuildings} vacant buildings · ${ex.landBank?.total ?? 0} LRA-owned`
          : 'No vacancy composite records within ¼ mile'
      }
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Policing, Warning Sirens & Vacancy', 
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
      `Missouri State Highway Patrol Sex Offender Registry${zipMatch ? ` (ZIP ${zipMatch[1]})` : ''}`,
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
        hyperlink: { url: SEX_OFFENDER_REGISTRY_URL },
        margin: 0
      }
    );
    slide.addText(SEX_OFFENDER_REGISTRY_URL, {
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
  addSectionLabel(slide, 'Property & Housing Conditions', rightX + 0.22, topY + 0.16, rightW - 0.44);
  // Same shared, already-ordered row list the page and the PDF render, so the deck
  // carries the conditional flood row exactly when the other two do.
  const meterRows = Array.isArray(model.riskMeters) ? model.riskMeters : [];
  const firstMeterY = topY + 0.48;
  const lastMeterY = topY + riskH - 0.42;
  const meterPitch = meterRows.length > 1
    ? Math.min(0.88, (lastMeterY - firstMeterY) / (meterRows.length - 1))
    : 0;
  meterRows.forEach((row, i) => {
    addRiskMeterRow(slide, pptx, {
      label: row.label,
      info: row.info,
      cityOnly: Boolean(row.cityOnly),
      cityOnlyNote: row.cityOnlyNote || '',
      x: rightX + 0.22,
      y: firstMeterY + i * meterPitch,
      w: rightW - 0.44,
      meaning: meterPitch === 0 || meterPitch >= 0.56
    });
  });

  const botY = topY + riskH + 0.2;
  const botH = panelH - riskH - 0.2;
  addCard(slide, pptx, rightX, botY, rightW, botH);

  if (model.templateId === 'land-survey') {
    const ex = model.extras || {};
    addSectionLabel(slide, 'City Block, Land Use & Service Lines', rightX + 0.22, botY + 0.16, rightW - 0.44);
    const blockText = ex.cityBlock
      ? `City block ${ex.cityBlock.block || 'N/A'}${ex.cityBlock.handle ? ` (handle ${ex.cityBlock.handle})` : ''}${ex.cityBlock.onFloodBlock ? ' — flagged as a flood block.' : '.'}`
      : 'No city-block polygon covers this coordinate.';
    const luText = ex.landUse
      ? `Strategic Land Use: ${ex.landUse.code} — ${ex.landUse.name}${ex.landUse.status ? ` (${ex.landUse.status} plan)` : ''}`
      : 'No Strategic Land Use designation mapped here.';
    const leadText = ex.leadLines
      ? `Lead service lines within ¼ mi: ${ex.leadLines.total} records · ${ex.leadLines.lead} lead · ${ex.leadLines.unknown} unknown material.`
      : 'No lead service line inventory records within ¼ mile.';

    slide.addText(blockText, {
      x: rightX + 0.22,
      y: botY + 0.46,
      w: rightW - 0.44,
      h: 0.56,
      fontFace: FONT_BODY,
      fontSize: 9.5,
      color: hex(BRAND.ink),
      margin: 0
    });
    slide.addText(luText, {
      x: rightX + 0.22,
      y: botY + 1.08,
      w: rightW - 0.44,
      h: 0.48,
      fontFace: FONT_BODY,
      fontSize: 9.2,
      color: hex(BRAND.inkSoft),
      margin: 0
    });
    slide.addText(leadText, {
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
  else if (model.templateId === 'environment') {
    const ex = model.extras || {};
    addSectionLabel(slide, 'Strategic Land Use & Redlining Legacy', rightX + 0.22, botY + 0.16, rightW - 0.44);
    slide.addText(ex.landUse?.name || 'No Strategic Land Use designation mapped here', {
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
    const meta = [
      ex.landUse?.code ? `SLUP code: ${ex.landUse.code}` : null,
      ex.landUse?.acres ? `${ex.landUse.acres.toFixed(1)} acres` : null,
      ex.holcArea?.grade ? `1930s HOLC grade ${ex.holcArea.grade}${ex.holcArea.category ? ` (${ex.holcArea.category})` : ''}` : null,
      ex.tractEquity?.povertyRate !== null && ex.tractEquity?.povertyRate !== undefined
        ? `${ex.tractEquity.povertyRate.toFixed(1)}% below poverty`
        : null,
      ex.foodRetail ? `${ex.foodRetail.groceryWithinHalfMi} grocery stores within ½ mi` : null
    ].filter(Boolean).join(' · ');
    slide.addText(trunc(meta || model.risks.holc.meaning, 220), {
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
      badge: `314MAPS · ${model.template.badge}`,
      slideNum: 3
    });
    const ex = model.extras || {};
    const p = ex.parcel;
    const rent = ex.rentMarket;
    const bb = ex.broadband;
    const parcelRows = [
      {
        label: 'Assessor Parcel & Assessed Value',
        value: p
          ? `Parcel ${p.parcelId || p.handle || 'N/A'} · ${p.assessedTotal ? formatCurrency(p.assessedTotal) : 'Value N/A'}${p.ownerOccupied ? ' · owner-occupied' : ''}`
          : 'Parcel record unavailable at this coordinate',
        bold: true
      },
      {
        label: 'Lot Size, Year Built & Zoning',
        value: p
          ? `${p.landAreaSqft ? `${p.landAreaSqft.toLocaleString('en-US')} sq ft` : 'Lot N/A'} · ${p.yearBuilt ? `built ${p.yearBuilt}` : (p.vacantLot ? 'vacant lot' : 'year built N/A')} · Zoning ${p.zoningCode || model.zoning.code}`
          : 'Not mapped'
      },
      {
        label: 'Owner & Historic Review',
        value: `${p?.owner ? trunc(p.owner, 40) : 'See Assessor'} · Historic: ${ex.historic?.district ? ex.historic.district.name : (model.civicDirectory.find(r => r.label === 'Historic District')?.value || 'None')}`
      },
      {
        label: 'ACS Rents & Tenure (block group)',
        value: rent
          ? `${rent.medianRent ? `${formatCurrency(rent.medianRent)}/mo median rent` : 'Rent N/A'} · ${rent.pctRentBurdened !== null ? `${Math.round(rent.pctRentBurdened)}% rent-burdened` : ''} · ${rent.pctOwnerOccupied !== null ? `${Math.round(rent.pctOwnerOccupied)}% owner-occupied` : ''} · ${rent.pctBuiltPre1940 !== null ? `${Math.round(rent.pctBuiltPre1940)}% pre-1940 stock` : ''}`
          : 'ACS block-group housing profile unavailable'
      },
      {
        label: 'Household Connectivity (ACS)',
        value: bb
          ? `${bb.pctNoInternet !== null ? `${Math.round(bb.pctNoInternet)}% no internet subscription` : 'N/A'} · ${bb.pctNoComputer !== null ? `${Math.round(bb.pctNoComputer)}% no computer` : ''}${bb.tier ? ` · ${bb.tier}` : ''}`
          : 'ACS connectivity data unavailable'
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
    addSectionLabel(slide, 'Market Value Analysis & Nearby Schools', rightX + pad, topY + 0.18, colW - pad * 2);
    const districtName = ex.mva?.cluster
      ? `MVA Cluster ${ex.mva.cluster}${ex.mva.meaning ? ` — ${trunc(ex.mva.meaning, 54)}` : ''}`
      : 'Market Value Analysis cluster not mapped';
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

    const schools = ex.schools || [];
    if (schools.length === 0) {
      slide.addText('No schools found within 3 miles.', {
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
        const badgeFill = /public/i.test(sc.system || '')
          ? BRAND.teal
          : /charter/i.test(sc.system || '')
            ? '#5A7D68'
            : /private|parochial/i.test(sc.system || '')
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
        slide.addText((sc.system || 'School').slice(0, 3).toUpperCase(), {
          x: rightX + pad,
          y: sy + 0.08,
          w: 0.46,
          h: 0.36,
          fontFace: FONT_HEAD,
          fontSize: 11,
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
        slide.addText(`${sc.system || 'School'}${sc.address ? ` · ${trunc(sc.address, 30)}` : ''}`, {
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
      title: 'Parcel, Block, Land Use, Flood Controls & Service Lines',
      placeLabel: model.placeLabel,
      badge: `314MAPS · ${model.template.badge}`,
      slideNum: 3
    });
    const ex = model.extras || {};
    const p = ex.parcel;
    const block = ex.cityBlock;
    const lu = ex.landUse;
    const blockRows = [
      {
        label: 'Assessor Parcel',
        value: p ? `${p.parcelId || p.handle || 'N/A'}${p.siteAddr ? ` · ${p.siteAddr}` : ''}` : 'Not mapped',
        bold: true
      },
      {
        label: 'City Block & Handle',
        value: block
          ? `Block ${block.block || 'N/A'}${block.handle ? ` · handle ${block.handle}` : ''}${block.onFloodBlock ? ' · flood block' : ''}`
          : 'No city-block polygon covers this coordinate'
      },
      { label: 'Zoning District', value: `${model.zoning.code} · ${model.zoning.name}` },
      {
        label: 'Strategic Land Use (SLUP)',
        value: lu ? `${lu.code} — ${lu.name}${lu.status ? ` (${lu.status} plan)` : ''}` : 'No SLUP designation mapped here'
      },
      {
        label: 'Ward, Precinct & Census Tract',
        value: block
          ? [block.ward ? `Ward ${block.ward}` : null, block.precinct ? `Precinct ${block.precinct}` : null, block.censusTract ? `Tract ${block.censusTract}` : null].filter(Boolean).join(' · ') || 'Not mapped'
          : 'Not mapped'
      }
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Parcel, Block & Plan Designations',
      rows: blockRows,
      x: leftX,
      y: topY,
      w: colW,
      h: bodyH
    });

    const fc = ex.floodControls;
    const lead = ex.leadLines;
    const inc = ex.incentives;
    const envRows = [
      {
        label: 'Floodplain Designation',
        value: `${model.risks.flood.code} (${model.risks.flood.word}) — ${trunc(model.risks.flood.short, 44)}`,
        bold: true
      },
      {
        label: 'Flood Control Structures',
        value: fc?.nearest?.length > 0
          ? `${fc.within1MiCount} within 1 mi · nearest ${fc.nearest[0].name}${fc.nearest[0].type ? ` (${fc.nearest[0].type})` : ''} at ${fc.nearest[0].miles} mi`
          : 'No floodwall, closure or pump station within 6 miles'
      },
      {
        label: 'Lead Service Lines (¼ mi)',
        value: lead
          ? `${lead.total} records · ${lead.lead} lead · ${lead.galvanized} galvanized · ${lead.unknown} unknown material`
          : 'No service line inventory records within ¼ mile'
      },
      {
        label: 'On-Site Service Line Material',
        value: lead?.nearest
          ? `City side: ${lead.nearest.citySide} · Owner side: ${lead.nearest.ownerSide}${lead.nearest.cityStatus ? ` · ${lead.nearest.cityStatus}` : ''}`
          : 'Not inventoried at this address'
      },
      {
        label: 'Incentive & Special Districts',
        value: inc?.districts?.length > 0
          ? inc.districts.map(d => `${d.kind}: ${d.name}`).join(' · ')
          : (inc?.abatedWithinQuarterMi ? `${inc.abatedWithinQuarterMi} tax-abated parcels within ¼ mi` : 'None at this coordinate')
      }
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Floodplain, Controls, Lead Lines & Incentives',
      rows: envRows,
      x: rightX,
      y: topY,
      w: colW,
      h: bodyH
    });
    return;
  }

  if (model.templateId === 'environment') {
    addChrome(slide, pptx, {
      title: 'Land Use, Flood Controls, Redlining Legacy & Food Access',
      placeLabel: model.placeLabel,
      badge: `314MAPS · ${model.template.badge}`,
      slideNum: 3
    });
    const ex = model.extras || {};
    const lu = ex.landUse;
    const fc = ex.floodControls;
    const lead = ex.leadLines;
    const landRows = [
      {
        label: 'Strategic Land Use (SLUP)',
        value: lu ? `${lu.code} — ${lu.name}${lu.acres ? ` · ${lu.acres.toFixed(1)} acres` : ''}` : 'No SLUP designation mapped here',
        bold: true
      },
      {
        label: 'Floodplain Designation',
        value: `${model.risks.flood.code} (${model.risks.flood.word}) — ${trunc(model.risks.flood.short, 44)}`
      },
      {
        label: 'Flood Control Structures',
        value: fc?.nearest?.length > 0
          ? `${fc.nearest[0].name}${fc.nearest[0].type ? ` (${fc.nearest[0].type})` : ''} at ${fc.nearest[0].miles} mi · ${fc.within1MiCount} within 1 mi`
          : 'No floodwall, closure or pump station within 6 miles'
      },
      {
        label: 'Lead Service Lines (¼ mi)',
        value: lead
          ? `${lead.lead} lead · ${lead.unknown} unknown of ${lead.total} inventoried records`
          : 'No service line inventory records within ¼ mile'
      },
      {
        label: 'Tree Canopy & Land Cover',
        value: 'City tree planting sites and Overture land cover are linked on Slide 4'
      }
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Land Use, Floodplain & Utilities',
      rows: landRows,
      x: leftX,
      y: topY,
      w: colW,
      h: bodyH
    });

    const holc = ex.holcArea;
    const eq = ex.tractEquity;
    const food = ex.foodRetail;
    const equityRows = [
      {
        label: '1930s HOLC Residential Security Grade',
        value: holc
          ? `${holc.grade ? `Grade ${holc.grade}` : 'Ungraded'}${holc.category ? ` — ${holc.category}` : ''}${holc.areaLabel ? ` (area ${holc.areaLabel})` : ''}`
          : 'Outside the area the 1930s HOLC surveyors mapped',
        bold: true
      },
      {
        label: 'Block-Group Equity Profile',
        value: eq
          ? `${eq.category}${eq.povertyRate !== null ? ` · ${eq.povertyRate.toFixed(1)}% below poverty` : ''}${eq.medianHouseholdIncome ? ` · ${formatCurrency(eq.medianHouseholdIncome)} median income` : ''}`
          : 'ACS block-group profile unavailable'
      },
      {
        label: 'SNAP & Vehicle Access',
        value: eq
          ? `${eq.pctSnap !== null ? `${Math.round(eq.pctSnap)}% households on SNAP` : 'SNAP N/A'} · ${eq.pctNoVehicle !== null ? `${Math.round(eq.pctNoVehicle)}% without a vehicle` : ''}`
          : 'Unavailable'
      },
      {
        label: 'Nearest Grocery (Overture Places)',
        value: food?.groceries?.length > 0
          ? `${food.groceries[0].name} (${food.groceries[0].miles} mi)`
          : 'No grocery store within 2 miles'
      },
      {
        label: 'Food Retail Within ½ Mile',
        value: food
          ? `${food.groceryWithinHalfMi.toLocaleString('en-US')} grocery / supermarket / farmers-market locations`
          : 'Unavailable'
      }
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Redlining Legacy, Equity & Food Access',
      rows: equityRows,
      x: rightX,
      y: topY,
      w: colW,
      h: bodyH
    });
    return;
  }

  if (model.templateId === 'crime-safety') {
    const ex = model.extras || {};
    const mc = ex.cityCrime;
    const pd = ex.policeDistrict;

    addChrome(slide, pptx, {
      title: mc
        ? `SLMPD Incident Profile — ${trunc(mc.scope, 40)}`
        : 'SLMPD Incidents & CSB 311 Requests',
      placeLabel: model.placeLabel,
      badge: `314MAPS · ${model.template.badge}`,
      slideNum: 3
    });

    if (mc) {
      const agencyDesc = [mc.agencyLabel, pd?.district ? `District ${pd.district}` : null, mc.neighborhood || null]
        .filter(Boolean).join(' · ');
      const volumeDesc = `${mc.total.toLocaleString('en-US')} incidents in the last ${mc.windowMonths} months within ½ mile`;
      const breakdownDesc = [
        mc.violent ? `${mc.violent.toLocaleString('en-US')} against persons` : null,
        mc.property ? `${mc.property.toLocaleString('en-US')} against property` : null,
        mc.society ? `${mc.society.toLocaleString('en-US')} against society` : null
      ].filter(Boolean).join(' · ');
      const rows = [
        { label: 'Policing Agency & District', value: agencyDesc, bold: true },
        { label: 'Incident Volume (½ mi)', value: volumeDesc, bold: true },
        { label: 'NIBRS Crime-Against Split', value: breakdownDesc || 'Not categorised' },
        {
          label: 'Firearm-Involved Incidents',
          value: mc.firearmInvolved
            ? `${mc.firearmInvolved.toLocaleString('en-US')} of ${mc.total.toLocaleString('en-US')} incidents flagged firearm-involved`
            : 'None flagged firearm-involved'
        },
        {
          label: 'City vs. County Coverage',
          value: 'SLMPD incidents and CSB 311 requests stop at the city line; St. Louis County publishes its own patrol, fire-district and 911 zone layers.'
        }
      ];

      addDirectoryCard(slide, pptx, {
        title: 'SLMPD Policing & Incident Summary',
        rows,
        x: leftX,
        y: topY,
        w: colW,
        h: bodyH
      });

      addHorizontalBarBlock(slide, pptx, {
        title: `SLMPD NIBRS Categories (last ${mc.windowMonths} mo)`,
        windowLabel: `${mc.scope} · ½ mile radius`,
        total: mc.total || 0,
        totalDetail: mc.firearmInvolved ? `${mc.firearmInvolved} firearm-involved` : '',
        items: mc.offenseItems || [],
        other: mc.offenseOther || 0,
        x: rightX,
        y: topY,
        w: colW,
        h: bodyH,
        accentColor: BRAND.clay,
        emptyNote: 'No NIBRS category breakdown within ½ mile.'
      });
      return;
    }

    if (model.activity.isSuburban && !model.activity.police && !ex.crimeOffenses) {
      addCard(slide, pptx, leftX, topY, SLIDE_W - MARGIN_X * 2, 2.2, { fill: BRAND.clayTint, border: BRAND.clay });
      addSectionLabel(slide, 'City Coverage Note', leftX + 0.25, topY + 0.25, 8);
      slide.addText(
        `SLMPD incident records and CSB 311 requests stop at the city line (${model.activity.suburbanCity} runs its own). See Slide 4 for the county layers that still apply.`,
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
      title: `Crime Incidents (${formatDistance(150)})`,
      windowLabel: model.activity.police?.windowLabel || `SLMPD NIBRS · ${formatDistance(150)} radius`,
      total: model.activity.police?.total || 0,
      items: model.activity.police?.items || [],
      other: model.activity.police?.other || 0,
      x: leftX,
      y: topY,
      w: colW,
      h: bodyH,
      accentColor: BRAND.clay,
      emptyNote: model.activity.isSuburban
        ? `SLMPD records stop at the city line (${model.activity.suburbanCity}).`
        : `No SLMPD incidents recorded within ${formatDistance(150)}.`,
      unavailable: Boolean(model.activity.police?.unavailable)
    });

    const off = ex.crimeOffenses;
    const againstNote = off?.byAgainst
      ? Object.entries(off.byAgainst).slice(0, 3).map(([k, v]) => `${k}: ${v.toLocaleString('en-US')}`).join(' · ')
      : '';
    addHorizontalBarBlock(slide, pptx, {
      title: `SLMPD Offences${off?.scope ? ` (${off.scope})` : ''}`,
      windowLabel: off?.windowLabel || 'SLMPD offence history',
      total: off?.total || 0,
      totalDetail: againstNote ? trunc(againstNote, 36) : '',
      items: off?.items || [],
      other: off?.other || 0,
      x: rightX,
      y: topY,
      w: colW,
      h: bodyH,
      accentColor: BRAND.teal,
      emptyNote: 'No offence summary available for this area.'
    });
    return;
  }

  // Default: overview — Slide 3 Civic Directory & Nearby Services (2 columns)
  addChrome(slide, pptx, {
    title: 'Civic Directory & Nearby Services',
    placeLabel: model.placeLabel,
    badge: `314MAPS · ${model.template.badge}`,
    slideNum: 3
  });
  // Municipality, Ward, Neighborhood, and the three nearest-school-by-band
  // rows (replacing the old single "Nearest School" row) plus Election
  // Precinct -- 7 rows in the left column; addDirectoryCard sizes row height
  // from the row count, so this does not need a separate cap bump.
  addDirectoryCard(slide, pptx, {
    title: 'Governance, Districts & Place',
    rows: model.civicDirectory.slice(0, 7),
    x: leftX,
    y: topY,
    w: colW,
    h: bodyH
  });
  addDirectoryCard(slide, pptx, {
    title: 'Equity, History & Nearby Services',
    rows: model.civicDirectory.slice(7, 13),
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
      title: 'CSB 311 Requests, 2025 Tornado Damage & Sources',
      placeLabel: model.placeLabel,
      badge: `314MAPS · ${model.template.badge}`,
      slideNum: 4
    });
    const ex = model.extras || {};
    const gap = 0.28;
    const colW = (fullW - gap) / 2;

    addHorizontalBarBlock(slide, pptx, {
      title: 'CSB 311 Service Requests (¼ mi)',
      windowLabel: ex.csb311?.windowLabel || 'last 12 months · ¼ mi',
      total: ex.csb311?.total || 0,
      totalDetail: ex.csb311
        ? [
            ex.csb311.open ? `${ex.csb311.open} still open` : null,
            ex.csb311.medianDaysToClose !== null ? `${ex.csb311.medianDaysToClose} d avg close` : null
          ].filter(Boolean).join(' · ')
        : '',
      items: ex.csb311?.items || [],
      other: ex.csb311?.other || 0,
      x: MARGIN_X,
      y: topY,
      w: colW,
      h: mainH,
      accentColor: BRAND.teal,
      emptyNote: 'No CSB 311 service requests within ¼ mile.'
    });

    const tor = ex.tornado2025;
    const sirenRow = ex.nearestSiren
      ? {
        label: `Nearest Warning Siren · ${ex.nearestSiren.miles} mi`,
        value: `${ex.nearestSiren.address || ex.nearestSiren.name}${ex.nearestSiren.working ? ' · reported working' : ''}${ex.nearestSiren.lastTested ? ` · tested ${ex.nearestSiren.lastTested}` : ''}`
      }
      : { label: 'Nearest Warning Siren', value: 'None within 5 miles' };
    const tornadoRows = tor
      ? [
        {
          label: `2025 Tornado Damage · ½ mi`,
          value: `${tor.total} survey point(s) · worst ${tor.worstEfScale || 'N/A'}${tor.maxWindMph ? ` · up to ${tor.maxWindMph} mph` : ''}`,
          bold: true
        },
        ...(tor.nearest
          ? [{
            label: `Nearest Damage Point · ${tor.nearest.miles} mi`,
            value: `${tor.nearest.efScale || 'EF?'} — ${trunc(tor.nearest.damage || 'structure damage', 52)}`
          }]
          : []),
        sirenRow
      ]
      : [
        { label: '2025 Tornado Damage · ½ mi', value: 'No NWS damage survey points within ½ mile', bold: true },
        sirenRow
      ];
    addDirectoryCard(slide, pptx, {
      title: '2025 Tornado Damage & Warning Sirens',
      rows: [
        ...tornadoRows,
        {
          label: 'Vacancy & Land Bank (¼ mi)',
          value: ex.vacancyArea
            ? `${ex.vacancyArea.total} flagged parcels · ${ex.vacancyArea.vacantBuildings} vacant buildings · ${ex.landBank?.total ?? 0} LRA-owned`
            : 'No vacancy composite records within ¼ mile'
        },
        { label: 'Ward', value: model.civicDirectory.find(r => r.label === 'Ward (Board of Aldermen)')?.value || 'Not mapped' }
      ].slice(0, 5),
      x: MARGIN_X + colW + gap,
      y: topY,
      w: colW,
      h: mainH
    });

    addSourcesFooterCard(slide, pptx, model, { x: MARGIN_X, y: sourcesY, w: fullW, h: sourcesH });
    return;
  }

  if (model.templateId === 'environment') {
    addChrome(slide, pptx, {
      title: 'Land Cover & Canopy Links, Food Access & Sources',
      placeLabel: model.placeLabel,
      badge: `314MAPS · ${model.template.badge}`,
      slideNum: 4
    });
    const gap = 0.28;
    const colW = (fullW - gap) / 2;

    // Left: Direct imagery links card
    addCard(slide, pptx, MARGIN_X, topY, colW, mainH);
    addSectionLabel(slide, 'Direct Cloud-Native Imagery Maps', MARGIN_X + 0.24, topY + 0.2, colW - 0.48);

    const links = [
      {
        ...IMAGERY_CATALOG_LINKS.landCover,
        desc: 'Overture land-cover polygons for the city extract \u2014 built-up, grass, trees, bare ground and water classes.'
      },
      {
        ...IMAGERY_CATALOG_LINKS.cityTrees,
        desc: "The city's street-tree planting-site inventory. Note it is a planting-site list, not a canopy layer: roughly 31,000 of its 135,000 records are empty sites."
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

    // Right: Nearby grocery & food retail
    const food = model.extras?.foodRetail;
    const marketRows = [
      ...(food?.groceries || []).map(m => ({
        label: `Grocery · ${m.miles} mi`,
        value: `${m.name}${m.type ? ` — ${m.type}` : ''}`
      })),
      ...(food?.nearestRetailers || []).slice(0, Math.max(0, 4 - (food?.groceries?.length || 0))).map(r => ({
        label: `${r.type || 'Food retail'} · ${r.miles} mi`,
        value: r.name
      }))
    ];
    addDirectoryCard(slide, pptx, {
      title: 'Nearby Grocery & Food Retail',
      rows: marketRows.length > 0 ? marketRows : [{ label: 'Food Access', value: 'No grocery or food retail recorded within 2 miles.' }],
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
      title: 'Nearby Flood Controls, Service Lines, Incentives & Sources',
      placeLabel: model.placeLabel,
      badge: `314MAPS · ${model.template.badge}`,
      slideNum: 4
    });
    const ex = model.extras || {};
    const gap = 0.28;
    const colW = (fullW - gap) / 2;

    const controlRows = (ex.floodControls?.nearest || []).map(c => ({
      label: `Flood control · ${c.miles} mi`,
      value: `${c.name}${c.reach ? ` (reach ${c.reach})` : ''}${c.floodStageFt ? ` · closes at ${c.floodStageFt} ft` : ''}`
    }));
    const leadRows = ex.leadLines?.nearest
      ? [{
        label: `Service line · ${ex.leadLines.nearest.miles} mi`,
        value: `${ex.leadLines.nearest.address || 'Nearest record'} — city ${ex.leadLines.nearest.citySide}, owner ${ex.leadLines.nearest.ownerSide}`
      }]
      : [];
    addDirectoryCard(slide, pptx, {
      title: 'Flood Control Structures & Service Lines',
      rows: [...controlRows, ...leadRows].slice(0, 5).length > 0
        ? [...controlRows, ...leadRows].slice(0, 5)
        : [{ label: 'Hydrology & utilities', value: 'No flood-control structures within 6 mi and no service-line records within ¼ mi.' }],
      x: MARGIN_X,
      y: topY,
      w: colW,
      h: mainH
    });

    const incentiveRows = (ex.incentives?.districts || []).map(d => ({
      label: `${d.kind} district`,
      value: `${d.name}${d.detail ? ` · ${d.detail}` : ''}`
    }));
    addDirectoryCard(slide, pptx, {
      title: 'Incentive Districts & Civic Reference',
      rows: [
        ...incentiveRows,
        ...(ex.incentives?.abatedWithinQuarterMi
          ? [{ label: 'Tax-Abated Parcels (¼ mi)', value: `${ex.incentives.abatedWithinQuarterMi} abated parcels nearby` }]
          : []),
        { label: 'Municipality / Jurisdiction', value: model.civicDirectory[0]?.value || 'City of St. Louis' },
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
      ? 'Nearby 311 Requests, Crime Incidents & Sources'
      : 'Nearby Neighborhood Activity & Sources',
    placeLabel: model.placeLabel,
    badge: `314MAPS · ${model.template.badge}`,
    slideNum: 4
  });

  if (model.activity.isSuburban && !model.activity.hasAny) {
    addCard(slide, pptx, MARGIN_X, topY, fullW, mainH, { fill: BRAND.clayTint, border: BRAND.clay });
    addSectionLabel(slide, 'St. Louis County Coverage Note', MARGIN_X + 0.3, topY + 0.35, fullW - 0.6);
    slide.addText(
      `City zoning, CSB 311 requests and SLMPD incident records stop at the city line (${model.activity.suburbanCity} runs its own).`,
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
      'St. Louis County and federal datasets — municipal boundaries, county zoning for unincorporated areas, county flood hazard, 911 service zones, fire districts, county police patrol areas and ACS demographics — remain fully covered in 314maps.',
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
    const gap = 0.2;
    // Three activity cards, matching the PDF renderer: each of the four trade-permit
    // collections also publishes a `-joined` parquet carrying the parcel polygon, so
    // a radius Building Permits card is possible after all (see AGENTS.md).
    const colW = (fullW - gap * 2) / 3;
    const windowFallback = `last 12 months · ${formatDistance(150)}`;
    const blocks = model.templateId === 'real-estate'
      ? [
          { title: 'Building Permits', data: model.activity.permits, fallbackWindow: `last 2 years · ${formatDistance(150)}`, accent: BRAND.clay },
          { title: '311 Service Requests', data: model.activity.calls311, fallbackWindow: windowFallback, accent: BRAND.teal },
          { title: 'Crime Incidents', data: model.activity.police, fallbackWindow: windowFallback, accent: '#5A7D68' }
        ]
      : [
          { title: '311 Service Requests', data: model.activity.calls311, fallbackWindow: windowFallback, accent: BRAND.teal },
          { title: 'Building Permits', data: model.activity.permits, fallbackWindow: `last 2 years · ${formatDistance(150)}`, accent: BRAND.clay },
          { title: 'Crime Incidents', data: model.activity.police, fallbackWindow: windowFallback, accent: '#5A7D68' }
        ];

    blocks.forEach((blk, idx) => {
      addHorizontalBarBlock(slide, pptx, {
        title: blk.title,
        windowLabel: blk.data?.windowLabel || blk.fallbackWindow,
        total: blk.data?.total || 0,
        totalDetail: blk.data?.totalDetail || blk.data?.valuationLabel || '',
        items: blk.data?.items || [],
        other: blk.data?.other || 0,
        x: MARGIN_X + idx * (colW + gap),
        y: topY,
        w: colW,
        h: mainH,
        accentColor: blk.accent,
        emptyNote: `No activity recorded within ${formatDistance(150)}.`,
        unavailable: Boolean(blk.data?.unavailable)
      });
    });
  }

  addSourcesFooterCard(slide, pptx, model, { x: MARGIN_X, y: sourcesY, w: fullW, h: sourcesH });
}

export async function buildPptxBlob(model, visuals) {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Taylor Geospatial Engine';
  pptx.company = '314maps';
  pptx.subject = `${model.template.title} — ${model.placeLabel}`;
  pptx.title = `314maps ${model.template.title}: ${model.placeLabel}`;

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
