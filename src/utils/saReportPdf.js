// Lazily imported 2-page print-ready Letter Portrait PDF (.pdf) builder for 314maps briefings.
// Imported ONLY when the user clicks "Download PDF (.pdf)" so jspdf stays out of main bundle.

import { jsPDF } from 'jspdf';
import { formatDistance, humanCase } from './saPlainLanguage';
import {
  BRAND,
  SEX_OFFENDER_REGISTRY_URL,
  formatCurrency,
  IMAGERY_CATALOG_LINKS,
  METER_FILL_GOOD_TINT_HEX,
  meterWordHex,
  pdfSafeText
} from './saReportExport';

const PAGE_W = 612;
const PAGE_H = 792;
const MX = 34;
const CONTENT_W = PAGE_W - MX * 2;

function rgb(hex) {
  const clean = String(hex || '#1E2426').replace(/^#/, '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function setFill(doc, hex) {
  const [r, g, b] = rgb(hex);
  doc.setFillColor(r, g, b);
}

function setDraw(doc, hex) {
  const [r, g, b] = rgb(hex);
  doc.setDrawColor(r, g, b);
}

function setText(doc, hex) {
  const [r, g, b] = rgb(hex);
  doc.setTextColor(r, g, b);
}

function safe(str, max = 0) {
  const s = pdfSafeText(str);
  if (!max || s.length <= max) return s;
  return `${s.slice(0, Math.max(1, max - 3)).trimEnd()}...`;
}

function fitRect(imgW, imgH, x, y, w, h) {
  const iw = Number(imgW) || 800;
  const ih = Number(imgH) || 520;
  const ir = iw / ih;
  const br = w / h;
  let ow = w;
  let oh = h;
  if (ir > br) {
    oh = w / ir;
  }
  else {
    ow = h * ir;
  }
  return {
    x: x + (w - ow) / 2,
    y: y + (h - oh) / 2,
    w: ow,
    h: oh
  };
}

function drawCard(doc, x, y, w, h, { fill = BRAND.paper, border = BRAND.line, radius = 5 } = {}) {
  setFill(doc, fill);
  setDraw(doc, border);
  doc.setLineWidth(0.75);
  doc.roundedRect(x, y, w, h, radius, radius, 'FD');
}

function drawSectionKicker(doc, text, x, y) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  setText(doc, BRAND.teal);
  doc.text(safe(String(text).toUpperCase()), x, y);
}

function drawFooter(doc, pageNum) {
  setDraw(doc, BRAND.sand);
  doc.setLineWidth(1);
  doc.line(MX, 750, PAGE_W - MX, 750);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  setText(doc, BRAND.muted);
  doc.text(safe(BRAND.footer), MX, 765);

  doc.setFont('helvetica', 'bold');
  doc.text(`Page ${pageNum} of 2`, PAGE_W - MX, 765, { align: 'right' });
}

export const METER_LABEL_PT = 9.5;
const METER_SEG_W = 20;
const METER_SEG_GAP = 3;
const METER_BAR_W = 4 * METER_SEG_W + 3 * METER_SEG_GAP; // 89 pt
// Wide enough for the longest verdict the shared reader produces ("Outside the
// mapped zone"). At 62 it silently clipped to "Outside the", because the word is
// drawn as splitTextToSize(...)[0] -- first line only, no ellipsis.
const METER_WORD_W = 124;

/**
 * Width of the label column, measured from the labels that will actually be drawn.
 *
 * The old code started the pills at a hard-coded `x + 64` while drawing the label
 * unwrapped and unmeasured, so "Vacancy & Blight" (~80 pt at 9.5 pt Helvetica-Bold)
 * ran under the first pill -- and because the pills are filled after the text, they
 * painted over it. Measuring once for the whole card keeps every pill aligned and
 * guarantees the label has somewhere to sit.
 */
export function meterLabelColW(doc, rows) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(METER_LABEL_PT);
  let widest = 0;
  for (const r of rows) {
    const wpt = doc.getTextWidth(safe(r.label));
    if (wpt > widest) {
      widest = wpt;
    }
  }
  return Math.max(52, Math.min(118, widest + 10));
}

function drawRiskMeter(doc, { label, info, x, y, w, labelW, meaningLines = 1, cityOnly = false, cityOnlyNote = '' }) {
  const labelColumn = Number.isFinite(labelW) ? labelW : 64;

  // Outside the city a city-only layer gets a sentence, not pills. Drawing four
  // empty segments in an export is the same lie the page used to tell.
  if (cityOnly) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(METER_LABEL_PT);
    setText(doc, BRAND.ink);
    doc.text(doc.splitTextToSize(safe(label), labelColumn - 4)[0] || '', x, y);

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.2);
    setText(doc, BRAND.muted);
    const noteW = w - labelColumn - 4;
    const noteLines = doc
      .splitTextToSize(safe(cityOnlyNote || 'City of St. Louis data only'), noteW)
      .slice(0, 2);
    doc.text(noteLines, x + labelColumn, y);
    return;
  }

  const level = Number.isFinite(info?.level) ? Math.max(0, Math.min(3, info.level)) : null;
  const filled = level === null ? 0 : level + 1;
  const fillColor = level === null ? BRAND.riskUnknown : BRAND.risk[level];
  const labelCol = labelColumn;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(METER_LABEL_PT);
  setText(doc, BRAND.ink);
  // Still clipped to the measured column, so a label longer than any this card was
  // sized for degrades to an ellipsis instead of reaching the pills.
  const labelLine = doc.splitTextToSize(safe(label), labelCol - 4)[0] || '';
  doc.text(labelLine, x, y);

  // Good tier (level 0): tint the unfilled pills faint green instead of flat
  // grey, matching the page's `.sa-meter-track.is-good` CSS rule, so a good
  // reading reads as "one positive result" rather than "one pill lit, three
  // missing" in the export too.
  const emptyColor = level === 0 ? METER_FILL_GOOD_TINT_HEX : BRAND.sand;
  const segX = x + labelCol;
  for (let i = 0; i < 4; i++) {
    setFill(doc, i < filled ? fillColor : emptyColor);
    doc.roundedRect(segX + i * (METER_SEG_W + METER_SEG_GAP), y - 7, METER_SEG_W, 7.5, 1.5, 1.5, 'F');
  }

  const wordX = segX + METER_BAR_W + 9;
  // Shared tier -> color map (meterWordHex in saReportMeta.js) so a good
  // reading (level 0) draws in green here exactly as it does on the page and
  // in the PPTX, instead of this renderer forking its own muted/ochre/blue
  // ternary that drew "good" the same grey as "no data".
  const wordCol = meterWordHex(level);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  setText(doc, wordCol);
  doc.text(doc.splitTextToSize(safe(info?.word || 'Not mapped'), METER_WORD_W)[0] || '', wordX, y);

  const code = info?.code || info?.displayName || info?.short || '';
  if (code) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    setText(doc, BRAND.muted);
    // Clip the code to whatever is left between the verdict word and the right edge
    // so it can never reach back across the row.
    const codeW = Math.max(40, x + w - (wordX + METER_WORD_W + 8));
    const codeLine = doc.splitTextToSize(safe(code, 40), codeW)[0] || '';
    doc.text(codeLine, x + w, y, { align: 'right' });
  }

  if (info?.meaning && meaningLines > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    setText(doc, BRAND.inkSoft);
    const lines = doc.splitTextToSize(safe(info.meaning, 230), w).slice(0, meaningLines);
    doc.text(lines, x, y + 10);
  }
}

function drawDirectoryColumn(doc, { title, rows, x, y, w, h }) {
  drawCard(doc, x, y, w, h);
  const pad = 12;
  drawSectionKicker(doc, title, x + pad, y + 16);

  // Raised from 5 to 7: the overview template's default civic directory column
  // now carries 7 rows (Municipality, Ward, Neighborhood, and the three
  // nearest-school-by-band rows plus Election Precinct) -- see
  // getPage2DirectoryColumns. Row height is computed from list.length below,
  // so this does not change layout for callers passing fewer rows.
  const list = (rows || []).slice(0, 7);
  const startY = y + 25;
  const rowH = (h - 32) / Math.max(1, list.length);

  list.forEach((row, idx) => {
    const ry = startY + idx * rowH;
    if (idx % 2 === 1) {
      setFill(doc, BRAND.canvas);
      doc.rect(x + 4, ry, w - 8, rowH, 'F');
    }
    if (idx > 0) {
      setDraw(doc, BRAND.sand);
      doc.setLineWidth(0.5);
      doc.line(x + pad, ry, x + w - pad, ry);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    setText(doc, BRAND.muted);
    doc.text(safe(row.label, 42), x + pad, ry + 12);

    doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
    doc.setFontSize(8.6);
    setText(doc, row.url ? BRAND.teal : BRAND.ink);
    const valLines = doc.splitTextToSize(safe(row.value || 'Not mapped', 96), w - pad * 2).slice(0, 2);
    if (row.url) {
      doc.textWithLink(valLines[0] || safe(row.url, 48), x + pad, ry + 24, { url: row.url });
      if (valLines[1]) {
        doc.text(valLines[1], x + pad, ry + 34);
      }
    }
    else {
      doc.text(valLines, x + pad, ry + 24);
    }
  });
}

function drawBarColumn(doc, {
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
  accent = BRAND.teal,
  emptyNote = 'No records in this window.',
  unavailable = false
}) {
  drawCard(doc, x, y, w, h);
  const pad = 10;
  const innerW = w - pad * 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  setText(doc, BRAND.ink);
  doc.text(safe(title, 30), x + pad, y + 16);

  // A fetch that failed (or was still retrying when the export snapshot was
  // taken) must never fall through to the "0 / No records" rendering below --
  // that is the exact silent-zeros bug this guard exists to prevent.
  if (unavailable) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.4);
    setText(doc, BRAND.muted);
    const lines = doc.splitTextToSize(safe('Data unavailable at export time -- try exporting again.'), innerW);
    doc.text(lines, x + pad, y + 44);
    return;
  }

  if (windowLabel) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    setText(doc, BRAND.muted);
    doc.text(safe(windowLabel, 34), x + pad, y + 27);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  setText(doc, BRAND.ink);
  doc.text(Number.isFinite(total) ? total.toLocaleString('en-US') : '0', x + pad, y + 48);

  if (totalDetail) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    setText(doc, BRAND.clay);
    doc.text(safe(totalDetail, 26), x + w - pad, y + 46, { align: 'right' });
  }

  const rows = (items || []).filter(r => r && r.n > 0).slice(0, 4).map(r => ({
    label: r.label,
    n: r.n,
    isOther: false
  }));
  if (other > 0) {
    rows.push({ label: 'Everything else', n: other, isOther: true });
  }

  // A nonzero total with no item breakdown (Building Permits: one count, no
  // category chart) is not "empty" -- only print the empty note when the
  // total itself is zero too.
  if (rows.length === 0) {
    if (Number.isFinite(total) && total > 0) {
      return;
    }
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    setText(doc, BRAND.muted);
    const lines = doc.splitTextToSize(safe(emptyNote), innerW);
    doc.text(lines, x + pad, y + 74);
    return;
  }

  const maxN = Math.max(1, ...rows.map(r => r.n));
  let curY = y + 66;
  const step = Math.min(34, (h - 74) / Math.max(1, rows.length));

  for (const r of rows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    setText(doc, r.isOther ? BRAND.muted : BRAND.inkSoft);
    doc.text(safe(r.label, 26), x + pad, curY);

    doc.setFont('helvetica', r.isOther ? 'normal' : 'bold');
    setText(doc, BRAND.ink);
    doc.text(r.n.toLocaleString('en-US'), x + w - pad, curY, { align: 'right' });

    setFill(doc, BRAND.sand);
    doc.roundedRect(x + pad, curY + 4, innerW, 5.5, 1.5, 1.5, 'F');
    const fw = Math.max(6, (r.n / maxN) * innerW);
    setFill(doc, r.isOther ? '#C8BFB0' : accent);
    doc.roundedRect(x + pad, curY + 4, fw, 5.5, 1.5, 1.5, 'F');

    curY += step;
  }
}

// ------------------------------------------------------------------ Page 1

// Mini Point Isabel Lighthouse + coastal wave squircle badge for Page 1 cover header
function drawLighthouseBadge(doc, x, y, size = 28) {
  const s = size / 64;
  setFill(doc, BRAND.clay);
  doc.roundedRect(x, y, size, size, 6 * s, 6 * s, 'F');
  setFill(doc, BRAND.teal);
  doc.rect(x + 9 * s, y + 45 * s, 46 * s, 8 * s, 'F');
  setFill(doc, BRAND.canvas);
  doc.triangle(x + 21 * s, y + 25 * s, x + 33 * s, y + 25 * s, x + 18 * s, y + 45 * s, 'F');
  doc.triangle(x + 33 * s, y + 25 * s, x + 36 * s, y + 45 * s, x + 18 * s, y + 45 * s, 'F');
  setFill(doc, BRAND.teal);
  doc.rect(x + 22 * s, y + 16 * s, 10 * s, 7 * s, 'F');
  setFill(doc, '#C88A2E');
  doc.circle(x + 27 * s, y + 19.5 * s, 2.5 * s, 'F');
  setFill(doc, BRAND.canvas);
  doc.circle(x + 27 * s, y + 14.5 * s, 4 * s, 'F');
  doc.rect(x + 42 * s, y + 29 * s, 3.5 * s, 16 * s, 'F');
  doc.circle(x + 44 * s, y + 28 * s, 5.5 * s, 'F');
}

function renderPage1(doc, model, visuals) {
  // Top terracotta rule
  setFill(doc, BRAND.clay);
  doc.rect(0, 0, PAGE_W, 6, 'F');

  // Header strip
  setFill(doc, BRAND.canvas);
  doc.rect(0, 6, PAGE_W, 48, 'F');
  setDraw(doc, BRAND.line);
  doc.setLineWidth(0.75);
  doc.line(0, 54, PAGE_W, 54);

  drawLighthouseBadge(doc, MX, 16, 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  setText(doc, BRAND.ink);
  doc.text('314maps', MX + 36, 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  setText(doc, BRAND.muted);
  doc.text('City of St. Louis Civic Briefing', MX + 36, 43);

  // Template badge
  const badgeText = safe(model.template.badge);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  const badgeW = Math.min(190, doc.getTextWidth(badgeText) + 18);
  setFill(doc, BRAND.clayTint);
  setDraw(doc, BRAND.clay);
  doc.setLineWidth(0.6);
  doc.roundedRect(PAGE_W - MX - badgeW, 14, badgeW, 16, 4, 4, 'FD');
  setText(doc, BRAND.clayDark);
  doc.text(badgeText, PAGE_W - MX - badgeW / 2, 24.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  setText(doc, BRAND.muted);
  doc.text(
    safe(`${model.generatedDate}${model.coordsText ? ` · ${model.coordsText}` : ''}`),
    PAGE_W - MX,
    43,
    { align: 'right' }
  );

  // Place headline + subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(model.placeLabel.length > 38 ? 16 : 19);
  setText(doc, BRAND.ink);
  doc.text(safe(model.placeLabel, 64), MX, 78);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  setText(doc, BRAND.muted);
  doc.text(safe(model.metaSubtitle, 108), MX, 93);

  // Plain-English takeaway callout box
  drawCard(doc, MX, 102, CONTENT_W, 48, { fill: BRAND.canvas, border: BRAND.line, radius: 4 });
  setFill(doc, BRAND.clay);
  doc.rect(MX, 102, 4, 48, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  setText(doc, BRAND.inkSoft);
  const takeLines = doc.splitTextToSize(safe(model.takeaway, 310), CONTENT_W - 22).slice(0, 3);
  doc.text(takeLines, MX + 12, 116);

  // Side-by-side 3D Pixel Neighborhood + 2D Context Map Plot
  const visY = 160;
  const visH = 202;
  const visGap = 12;
  const visW = (CONTENT_W - visGap) / 2;

  // Outside the city there is no model to print -- the layers behind it are a
  // City of St. Louis extract -- so the 3D card is dropped rather than filled
  // with a placeholder, and the context map, which IS real everywhere, takes
  // the whole row. Printing an empty frame is the same dead space the page used
  // to show.
  const nb = visuals?.neighborhood3d;
  const mapW = visW;
  if (model.outsideCity) {
    // Left: the same compact coverage note the page shows, rather than a frame
    // around a placeholder image of a model that does not exist here.
    drawCard(doc, MX, visY, visW, visH);
    drawSectionKicker(doc, '3D Model Coverage', MX + 10, visY + 15);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    setText(doc, BRAND.ink);
    doc.text('3D view covers the City of St. Louis', MX + 10, visY + 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    setText(doc, BRAND.inkSoft);
    const whereLines = doc.splitTextToSize(
      safe(
        `This address is in ${model.metaSubtitle.split('\u00b7')[0].trim() || 'St. Louis County'}, outside the city limits, so the building-footprint model and the city layers behind it do not reach it. The civic, flood and census readings in this brief come from St. Louis County and national sources.`,
        300
      ),
      visW - 20
    ).slice(0, 6);
    doc.text(whereLines, MX + 10, visY + 52);
  }
  else {
    // Left: 3D Neighborhood
    drawCard(doc, MX, visY, visW, visH);
    drawSectionKicker(
      doc,
      nb?.lens === 'flood' ? '3D Flood Lens Model' : `Live ${formatDistance(1000, { approx: false })} 3D Neighborhood`,
      MX + 10,
      visY + 15
    );
    if (nb?.dataUrl) {
      const r3d = fitRect(nb.width, nb.height, MX + 8, visY + 21, visW - 16, 156);
      doc.addImage(nb.dataUrl, 'PNG', r3d.x, r3d.y, r3d.w, r3d.h);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    setText(doc, BRAND.muted);
    doc.text(
      safe(
        nb?.summary
          || `${formatDistance(1000, { approx: false })} isometric building footprint model with 1/4-mile walk ring`,
        84
      ),
      MX + 10,
      visY + visH - 9
    );
  }

  // Right: 2D Context Map -- real on both sides of the city line.
  const mapX = MX + visW + visGap;
  drawCard(doc, mapX, visY, mapW, visH);
  drawSectionKicker(doc, '1/4-Mile Context Map', mapX + 10, visY + 15);
  const mp = visuals?.contextMap;
  if (mp?.dataUrl) {
    const rm = fitRect(mp.width, mp.height, mapX + 8, visY + 21, mapW - 16, 156);
    doc.addImage(mp.dataUrl, 'PNG', rm.x, rm.y, rm.w, rm.h);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  setText(doc, BRAND.muted);
  doc.text(
    safe(`Dashed terracotta ring = 1/4 mi · ${mp?.usedFallback ? 'Survey grid' : 'Esri Light Gray'}`),
    mapX + 10,
    visY + visH - 9
  );

  // Property & Housing Conditions box. The row list is whatever the shared model
  // produced -- four rows most places, five where flood genuinely applies -- so the
  // card paces itself instead of assuming a fixed triad.
  const riskY = 374;
  const riskH = 180;
  const meterRows = Array.isArray(model.riskMeters) ? model.riskMeters : [];
  drawCard(doc, MX, riskY, CONTENT_W, riskH);
  drawSectionKicker(doc, 'Property & Housing Conditions', MX + 14, riskY + 17);
  const meterX = MX + 14;
  const meterW = CONTENT_W - 28;
  const labelW = meterLabelColW(doc, meterRows);
  const firstY = riskY + 40;
  const lastY = riskY + riskH - 20;
  const pitch = meterRows.length > 1
    ? Math.min(44, (lastY - firstY) / (meterRows.length - 1))
    : 0;
  meterRows.forEach((row, i) => {
    const y = firstY + i * pitch;
    if (i > 0) {
      setDraw(doc, BRAND.sand);
      doc.setLineWidth(0.5);
      doc.line(meterX, y - 19, MX + CONTENT_W - 14, y - 19);
    }
    drawRiskMeter(doc, {
      label: row.label,
      info: row.info,
      cityOnly: Boolean(row.cityOnly),
      cityOnlyNote: row.cityOnlyNote || '',
      x: meterX,
      y,
      w: meterW,
      labelW,
      // Only give a row a description line if the next row is far enough away
      // for it not to collide with it.
      meaningLines: pitch === 0 || pitch >= 28 ? 1 : 0
    });
  });

  // Bottom Page 1 Box: Zoning (or template-specific summary)
  const botY = 566;
  const botH = 170;
  drawCard(doc, MX, botY, CONTENT_W, botH);

  if (model.templateId === 'environment') {
    const lu = model.extras?.landUse;
    drawSectionKicker(doc, 'Strategic Land Use Plan & Environmental Context', MX + 14, botY + 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    setText(doc, BRAND.clayDark);
    doc.text(safe(lu?.name || 'No Strategic Land Use designation mapped'), MX + 14, botY + 38);

    const eq = model.extras?.tractEquity;
    const fc = model.extras?.floodControls;
    const envLines = [
      lu?.code ? `SLUP Category: ${lu.code}${lu.status ? ` · ${lu.status} plan` : ''}${lu.acres ? ` · ${lu.acres.toFixed(1)} acres` : ''}` : null,
      `Floodplain: ${model.risks.flood.code} (${model.risks.flood.word})`,
      fc?.nearest?.length > 0
        ? `Nearest flood control: ${fc.nearest[0].name}${fc.nearest[0].type ? ` (${fc.nearest[0].type})` : ''} · ${fc.nearest[0].miles} mi`
        : 'Nearest flood control: none mapped within 6 miles',
      `1930s HOLC: ${model.risks.holc.short}`,
      eq ? `Block group: ${eq.category}${eq.povertyRate !== null ? ` · ${eq.povertyRate.toFixed(1)}% below poverty` : ''}` : null
    ].filter(Boolean);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    setText(doc, BRAND.inkSoft);
    let ly = botY + 58;
    for (const line of envLines.slice(0, 5)) {
      doc.text(safe(line, 110), MX + 14, ly);
      ly += 19;
    }
  }
  else if (model.templateId === 'land-survey') {
    const ex = model.extras || {};
    drawSectionKicker(doc, 'City Block, Land Use, Flood Controls & Service Lines', MX + 14, botY + 18);
    const block = ex.cityBlock;
    const lead = ex.leadLines;
    const fc = ex.floodControls;
    const items = [
      block
        ? `City Block: ${block.block || 'N/A'}${block.handle ? ` (handle ${block.handle})` : ''}${block.onFloodBlock ? ' · flagged as a flood block' : ''}.`
        : 'City Block: no city-block polygon covers this coordinate.',
      ex.landUse
        ? `Strategic Land Use: ${ex.landUse.code} - ${ex.landUse.name}${ex.landUse.status ? ` (${ex.landUse.status})` : ''}.`
        : 'Strategic Land Use: no SLUP designation mapped here.',
      fc?.nearest?.length > 0
        ? `Flood Controls: ${fc.within1MiCount} structure(s) within 1 mi; nearest ${fc.nearest[0].name} (${fc.nearest[0].miles} mi).`
        : 'Flood Controls: no floodwall, closure or pump station within 6 miles.',
      lead
        ? `Lead Service Lines (1/4 mi): ${lead.total} inventoried · ${lead.lead} lead · ${lead.unknown} unknown material.`
        : 'Lead Service Lines (1/4 mi): no inventory records within 1/4 mile.',
      `Zoning Context: ${model.zoning.code} - ${model.zoning.name}.`
    ];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    setText(doc, BRAND.inkSoft);
    let ly = botY + 39;
    for (const line of items) {
      const wrapped = doc.splitTextToSize(safe(line, 140), CONTENT_W - 28).slice(0, 2);
      doc.text(wrapped, MX + 14, ly);
      ly += wrapped.length * 11 + 10;
    }
  }
  else {
    // Plain-English Zoning & Overlays (overview, real-estate, crime-safety)
    drawSectionKicker(doc, 'Zoning - What Can Be Built', MX + 14, botY + 18);

    // Code pill (sized dynamically so multi-token codes like IDZ-3 H AHOD never overflow)
    const zCode = safe(model.zoning.code, 16);
    doc.setFont('courier', 'bold');
    doc.setFontSize(10);
    const pillW = Math.max(56, Math.min(130, doc.getTextWidth(zCode) + 14));
    setFill(doc, BRAND.sand);
    doc.roundedRect(MX + 14, botY + 28, pillW, 20, 4, 4, 'F');
    setText(doc, BRAND.ink);
    doc.text(zCode, MX + 14 + pillW / 2, botY + 41.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    setText(doc, BRAND.ink);
    doc.text(safe(model.zoning.name, 44), MX + 14 + pillW + 10, botY + 42);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    setText(doc, BRAND.inkSoft);
    const zLines = doc.splitTextToSize(safe(model.zoning.meaning, 220), CONTENT_W - 28).slice(0, 3);
    doc.text(zLines, MX + 14, botY + 66);

    const historicRow = model.civicDirectory.find(r => r.label === 'Historic District')?.value || 'None designated';
    const ovText = model.zoning.overlays.length > 0
      ? `Overlays: ${model.zoning.overlays.map(o => o.name).join(' · ')}`
      : (historicRow !== 'None designated'
          ? `Historic District Overlay: ${historicRow}`
          : 'No special historic or river zoning overlays recorded at this coordinate.');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    setText(doc, BRAND.tealDark);
    doc.text(safe(ovText, 110), MX + 14, botY + 114);

    if (model.templateId === 'real-estate' && model.extras?.parcel) {
      const p = model.extras.parcel;
      setFill(doc, BRAND.clayTint);
      doc.roundedRect(MX + 14, botY + 126, CONTENT_W - 28, 30, 4, 4, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      setText(doc, BRAND.clayDark);
      doc.text(
        safe(
          `Parcel ${p.parcelId || p.handle || 'N/A'} · Assessed: ${p.assessedTotal ? formatCurrency(p.assessedTotal) : 'N/A'} · ${p.landAreaSqft ? `${p.landAreaSqft.toLocaleString('en-US')} sq ft lot` : ''} · ${p.yearBuilt ? `built ${p.yearBuilt}` : (p.vacantLot ? 'vacant lot' : '')}`,
          104
        ),
        MX + 22,
        botY + 144
      );
    }
    else if (model.templateId === 'crime-safety' && model.extras?.cityCrime) {
      const mc = model.extras.cityCrime;
      const patrol = model.extras?.policeDistrict?.district
        ? ` · SLMPD District ${model.extras.policeDistrict.district}`
        : '';
      const bannerParts = [
        `${mc.scope}${patrol}`,
        `${mc.total.toLocaleString('en-US')} incidents in ${mc.windowMonths} months within 1/2 mi`,
        mc.violent ? `${mc.violent.toLocaleString('en-US')} against persons` : null,
        mc.firearmInvolved ? `${mc.firearmInvolved.toLocaleString('en-US')} firearm-involved` : null
      ].filter(Boolean);
      setFill(doc, BRAND.clayTint);
      doc.roundedRect(MX + 14, botY + 126, CONTENT_W - 28, 30, 4, 4, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      setText(doc, BRAND.clayDark);
      doc.text(safe(bannerParts.join(' · '), 106), MX + 22, botY + 144);
    }
    else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      setText(doc, BRAND.muted);
      doc.text(
        safe(`Historic District: ${model.civicDirectory.find(r => r.label === 'Historic District')?.value || 'None designated'}`),
        MX + 14,
        botY + 138
      );
      doc.text(
        safe(`Interactive Map: ${model.shareUrl}`, 102),
        MX + 14,
        botY + 154
      );
    }
  }

  drawFooter(doc, 1);
}

// ------------------------------------------------------------------ Page 2

function getPage2DirectoryColumns(model) {
  const ex = model.extras || {};
  if (model.templateId === 'real-estate') {
    const p = ex.parcel;
    const rent = ex.rentMarket;
    const bb = ex.broadband;
    const mva = ex.mva;
    const leftRows = [
      {
        label: 'Assessor Parcel & Assessed Value',
        value: p
          ? `${p.parcelId || p.handle || 'N/A'} · ${p.assessedTotal ? formatCurrency(p.assessedTotal) : 'N/A'}${p.ownerOccupied ? ' (owner-occupied)' : ''}`
          : 'Not mapped',
        bold: true
      },
      {
        label: 'Lot Size, Year Built & Zoning',
        value: p
          ? `${p.landAreaSqft ? `${p.landAreaSqft.toLocaleString('en-US')} sq ft` : 'N/A'} · ${p.yearBuilt ? `built ${p.yearBuilt}` : (p.vacantLot ? 'vacant lot' : 'year built N/A')} · Zoning ${p.zoningCode || model.zoning.code}`
          : 'Not mapped'
      },
      {
        label: 'Historic District Review',
        value: ex.historic?.district
          ? `${ex.historic.district.name} (${ex.historic.district.designation || 'designated'})${ex.historic.landmarksWithinQuarterMi ? ` · ${ex.historic.landmarksWithinQuarterMi} landmarks <1/4 mi` : ''}`
          : (model.civicDirectory.find(r => r.label === 'Historic District')?.value || 'None designated')
      },
      {
        label: 'ACS Rents & Tenure (block group)',
        value: rent
          ? `${rent.medianRent ? `${formatCurrency(rent.medianRent)}/mo median rent` : 'rent N/A'} · ${rent.pctRentBurdened !== null ? `${Math.round(rent.pctRentBurdened)}% rent-burdened` : ''} · ${rent.pctOwnerOccupied !== null ? `${Math.round(rent.pctOwnerOccupied)}% owner-occupied` : ''}`
          : 'Unavailable'
      },
      {
        label: 'Household Connectivity (ACS)',
        value: bb
          ? `${bb.pctNoInternet !== null ? `${Math.round(bb.pctNoInternet)}% no internet` : 'N/A'} · ${bb.pctNoComputer !== null ? `${Math.round(bb.pctNoComputer)}% no computer` : ''}${bb.tier ? ` · ${bb.tier}` : ''}`
          : 'Unavailable'
      }
    ];
    const schools = (ex.schools || []).slice(0, 4);
    const rightRows = [
      {
        label: 'Market Value Analysis Cluster',
        value: mva
          ? `Cluster ${mva.cluster}${mva.medianSalePrice ? ` · ${formatCurrency(mva.medianSalePrice)} median sale` : ''}${mva.pctVacantBuildings !== null ? ` · ${mva.pctVacantBuildings}% vacant buildings` : ''}`
          : 'Not mapped',
        bold: true
      },
      ...(schools.length > 0
        ? schools.map(s => ({
            label: `${s.system || 'School'} · ${s.miles} mi`,
            value: `${s.name}${s.address ? ` — ${s.address}` : ''}`
          }))
        : [{ label: 'Nearby Schools', value: 'No schools found within 3 miles.' }])
    ];
    return {
      leftTitle: 'Parcel, Rents & Connectivity',
      leftRows,
      rightTitle: 'Market Value Analysis & Nearby Schools',
      rightRows
    };
  }

  if (model.templateId === 'land-survey') {
    const block = ex.cityBlock;
    const lu = ex.landUse;
    const lead = ex.leadLines;
    const fc = ex.floodControls;
    const inc = ex.incentives;
    const p = ex.parcel;
    return {
      leftTitle: 'Parcel, Block & Plan Designations',
      leftRows: [
        {
          label: 'Assessor Parcel',
          value: p ? `${p.parcelId || p.handle || 'N/A'}${p.siteAddr ? ` · ${p.siteAddr}` : ''}` : 'Not mapped',
          bold: true
        },
        {
          label: 'City Block & Census Tract',
          value: block
            ? `Block ${block.block || 'N/A'}${block.censusTract ? ` · Tract ${block.censusTract}` : ''}${block.onFloodBlock ? ' · flood block' : ''}`
            : 'Not mapped'
        },
        { label: 'Zoning District', value: `${model.zoning.code} · ${model.zoning.name}` },
        {
          label: 'Strategic Land Use (SLUP)',
          value: lu ? `${lu.code} - ${lu.name}${lu.status ? ` (${lu.status})` : ''}` : 'No SLUP designation here'
        },
        {
          label: 'Ward & Police District',
          value: block
            ? `${block.ward ? `Ward ${block.ward}` : 'Ward N/A'}${block.policeDistrict ? ` · SLMPD District ${block.policeDistrict}` : ''}`
            : (model.civicDirectory.find(r => r.label === 'Ward (Board of Aldermen)')?.value || 'Not mapped')
        }
      ],
      rightTitle: 'Floodplain, Flood Controls, Lead Lines & Incentives',
      rightRows: [
        {
          label: 'Floodplain Designation',
          value: `${model.risks.flood.code} (${model.risks.flood.word})`,
          bold: true
        },
        {
          label: 'Flood Control Structures',
          value: fc?.nearest?.length > 0
            ? `${fc.within1MiCount} within 1 mi · nearest ${fc.nearest[0].name} (${fc.nearest[0].miles} mi)`
            : 'None within 6 miles'
        },
        {
          label: 'Lead Service Lines (1/4 mi)',
          value: lead
            ? `${lead.total} records · ${lead.lead} lead · ${lead.galvanized} galvanized · ${lead.unknown} unknown`
            : 'No inventory records within 1/4 mile'
        },
        {
          label: 'On-Site Service Line Material',
          value: lead?.nearest
            ? `City side: ${lead.nearest.citySide} · Owner side: ${lead.nearest.ownerSide}`
            : 'Not inventoried'
        },
        {
          label: 'Incentive & Special Districts',
          value: inc?.districts?.length > 0
            ? `${inc.districts.map(d => `${d.kind}: ${d.name}`).join(' · ')}${inc.abatedWithinQuarterMi ? ` · ${inc.abatedWithinQuarterMi} abated parcels <1/4 mi` : ''}`
            : (inc?.abatedWithinQuarterMi ? `${inc.abatedWithinQuarterMi} tax-abated parcels within 1/4 mi` : 'None at this coordinate')
        }
      ]
    };
  }

  if (model.templateId === 'environment') {
    const lu = ex.landUse;
    const holc = ex.holcArea;
    const eq = ex.tractEquity;
    const food = ex.foodRetail;
    const fc = ex.floodControls;
    const lead = ex.leadLines;
    return {
      leftTitle: 'Land Use, Floodplain & Flood Controls',
      leftRows: [
        {
          label: 'Strategic Land Use (SLUP)',
          value: lu ? `${lu.code} - ${lu.name}${lu.acres ? ` · ${lu.acres.toFixed(1)} acres` : ''}` : 'No SLUP designation here',
          bold: true
        },
        { label: 'Floodplain Designation', value: `${model.risks.flood.code} (${model.risks.flood.word})` },
        {
          label: 'Flood Control Structures',
          value: fc?.nearest?.length > 0
            ? `${fc.nearest[0].name}${fc.nearest[0].type ? ` (${fc.nearest[0].type})` : ''} · ${fc.nearest[0].miles} mi`
            : 'None within 6 miles'
        },
        {
          label: 'Lead Service Lines (1/4 mi)',
          value: lead ? `${lead.lead} lead · ${lead.unknown} unknown of ${lead.total} records` : 'No inventory records nearby'
        },
        { label: 'Land Cover & Canopy', value: 'Open Overture land cover on 314maps', url: IMAGERY_CATALOG_LINKS.landCover.url }
      ],
      rightTitle: 'Redlining Legacy, Equity & Food Access',
      rightRows: [
        {
          label: '1930s HOLC Residential Security Grade',
          value: holc
            ? `${holc.grade ? `Grade ${holc.grade}` : 'Ungraded'}${holc.category ? ` · ${holc.category}` : ''}${holc.areaLabel ? ` (area ${holc.areaLabel})` : ''}`
            : 'Outside the 1930s HOLC map',
          bold: true
        },
        {
          label: 'Block-Group Equity Profile',
          value: eq
            ? `${eq.category}${eq.povertyRate !== null ? ` · ${eq.povertyRate.toFixed(1)}% poverty` : ''}${eq.pctSnap !== null ? ` · ${Math.round(eq.pctSnap)}% SNAP` : ''}`
            : 'Unavailable'
        },
        {
          label: 'Households Without a Vehicle',
          value: eq?.pctNoVehicle !== null && eq?.pctNoVehicle !== undefined
            ? `${Math.round(eq.pctNoVehicle)}% of households`
            : 'Unavailable'
        },
        {
          label: 'Nearest Grocery (Overture Places)',
          value: food?.groceries?.length > 0
            ? `${food.groceries[0].name} (${food.groceries[0].miles} mi) · ${food.groceryWithinHalfMi} within 1/2 mi`
            : `${food?.groceryWithinHalfMi ?? 0} grocery stores within 1/2 mile`
        },
        {
          label: 'City Tree Planting Sites',
          value: 'Open the city tree inventory on 314maps',
          url: IMAGERY_CATALOG_LINKS.cityTrees.url
        }
      ]
    };
  }

  if (model.templateId === 'crime-safety') {
    const mc = ex.cityCrime;
    const pd = ex.policeDistrict;
    const tornado = ex.tornado2025;
    const siren = ex.nearestSiren;
    const jurisdictionValue = mc
      ? [mc.scope, mc.agencyLabel, pd?.district ? `District ${pd.district}` : null].filter(Boolean).join(' · ')
      : (model.civicDirectory.find(r => r.label === 'Law Enforcement Agency')?.value || 'SLMPD');
    const crimeRateValue = mc
      ? [
          `${mc.total.toLocaleString('en-US')} incidents · last ${mc.windowMonths} months within 1/2 mi`,
          mc.violent ? `${mc.violent.toLocaleString('en-US')} against persons` : null,
          mc.property ? `${mc.property.toLocaleString('en-US')} against property` : null,
          mc.firearmInvolved ? `${mc.firearmInvolved.toLocaleString('en-US')} firearm-involved` : null
        ].filter(Boolean).join(' · ')
      : null;

    return {
      leftTitle: 'Policing, Warning Sirens & Registry',
      leftRows: [
        { label: mc ? 'Policing Jurisdiction & District' : 'Law Enforcement Agency', value: jurisdictionValue, bold: true },
        {
          label: 'Nearest Outdoor Warning Siren',
          value: siren
            ? `${siren.address || siren.name} · ${siren.miles} mi${siren.working ? ' (reported working)' : ''}`
            : 'None within 5 miles'
        },
        {
          label: '2025 Tornado Damage (1/2 mi)',
          value: tornado
            ? `${tornado.total} survey point(s) · worst ${tornado.worstEfScale || 'N/A'}${tornado.maxWindMph ? ` · ${tornado.maxWindMph} mph` : ''}`
            : 'No 2025 tornado damage survey points within 1/2 mile'
        },
        {
          label: 'Vacancy & Land Bank (1/4 mi)',
          value: ex.vacancyArea
            ? `${ex.vacancyArea.total} flagged parcels · ${ex.vacancyArea.vacantBuildings} vacant buildings · ${ex.landBank?.total ?? 0} LRA`
            : 'No vacancy records within 1/4 mile'
        },
        {
          label: 'Missouri Sex Offender Registry',
          value: 'Open the official Missouri State Highway Patrol registry',
          url: SEX_OFFENDER_REGISTRY_URL
        }
      ],
      rightTitle: 'SLMPD Incidents, 311 Response & Civic',
      rightRows: [
        ...(crimeRateValue
          ? [{ label: 'SLMPD NIBRS Incidents (1/2 mi)', value: crimeRateValue, bold: true }]
          : []),
        {
          label: 'CSB 311 Requests (1/4 mi)',
          value: ex.csb311
            ? `${ex.csb311.total.toLocaleString('en-US')} in ${ex.csb311.windowMonths} months · ${ex.csb311.open} still open${ex.csb311.medianDaysToClose !== null ? ` · ${ex.csb311.medianDaysToClose} days avg to close` : ''}`
            : 'No 311 requests within 1/4 mile',
          bold: !crimeRateValue
        },
        {
          label: 'Ward (Board of Aldermen)',
          value: model.civicDirectory.find(r => r.label === 'Ward (Board of Aldermen)')?.value || 'Not mapped'
        },
        { label: 'Neighborhood', value: model.civicDirectory.find(r => r.label === 'Neighborhood')?.value || 'Not mapped' },
        { label: 'ZIP Code', value: model.civicDirectory.find(r => r.label === 'ZIP Code')?.value || 'Not mapped' }
      ].slice(0, 5)
    };
  }

  // Overview: the full Civic Directory, split across two columns. The three
  // nearest-school-by-band rows (replacing the old single "Nearest School"
  // row) push the left column from 6 to 7 rows; drawDirectoryColumn's cap was
  // raised to match so none of them is silently dropped.
  return {
    leftTitle: 'Civic Directory & Governance',
    leftRows: model.civicDirectory.slice(0, 7),
    rightTitle: 'Equity, History & Nearby Services',
    rightRows: model.civicDirectory.slice(7, 13)
  };
}

function renderPage2(doc, model) {
  doc.addPage('letter', 'portrait');

  // Top rule + compact running header
  setFill(doc, BRAND.clay);
  doc.rect(0, 0, PAGE_W, 5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  setText(doc, BRAND.clay);
  doc.text(safe(`314MAPS · ${model.template.badge}`), MX, 25);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  setText(doc, BRAND.ink);
  doc.text(safe(model.placeLabel, 50), PAGE_W - MX, 25, { align: 'right' });

  setDraw(doc, BRAND.line);
  doc.setLineWidth(0.75);
  doc.line(MX, 33, PAGE_W - MX, 33);

  // Executive 2-column directory table
  const dirY = 44;
  const dirH = 266;
  const colGap = 12;
  const colW = (CONTENT_W - colGap) / 2;
  const cols = getPage2DirectoryColumns(model);
  drawDirectoryColumn(doc, {
    title: cols.leftTitle,
    rows: cols.leftRows,
    x: MX,
    y: dirY,
    w: colW,
    h: dirH
  });
  drawDirectoryColumn(doc, {
    title: cols.rightTitle,
    rows: cols.rightRows,
    x: MX + colW + colGap,
    y: dirY,
    w: colW,
    h: dirH
  });

  // Middle section: Activity horizontal bar charts or specialized breakdown
  const actY = 324;
  const actH = 278;

  if (model.templateId === 'crime-safety') {
    const ex = model.extras || {};
    const mc = ex.cityCrime;
    const gap = 10;
    const cw = (CONTENT_W - gap * 2) / 3;
    drawBarColumn(doc, {
      title: 'SLMPD Incidents (1/2 mi)',
      windowLabel: mc ? `last ${mc.windowMonths} months · NIBRS category` : 'SLMPD NIBRS incidents',
      total: mc?.total || 0,
      totalDetail: mc?.firearmInvolved ? `${mc.firearmInvolved} firearm` : '',
      items: mc?.offenseItems || [],
      other: mc?.offenseOther || 0,
      x: MX,
      y: actY,
      w: cw,
      h: actH,
      accent: BRAND.clay,
      emptyNote: 'No SLMPD incidents recorded within 1/2 mile in the last 12 months.'
    });
    drawBarColumn(doc, {
      title: 'Offenses by Type (3 yr)',
      windowLabel: ex.crimeOffenses?.windowLabel || 'SLMPD offense history · 1/2 mi',
      total: ex.crimeOffenses?.total || 0,
      items: ex.crimeOffenses?.items || [],
      other: ex.crimeOffenses?.other || 0,
      x: MX + cw + gap,
      y: actY,
      w: cw,
      h: actH,
      accent: BRAND.teal,
      emptyNote: 'No offence breakdown mapped within 1/2 mile.'
    });
    drawBarColumn(doc, {
      title: 'CSB 311 Requests (1/4 mi)',
      windowLabel: ex.csb311?.windowLabel || 'last 12 months · 1/4 mi',
      total: ex.csb311?.total || 0,
      totalDetail: ex.csb311?.open ? `${ex.csb311.open} still open` : '',
      items: ex.csb311?.items || [],
      other: ex.csb311?.other || 0,
      x: MX + (cw + gap) * 2,
      y: actY,
      w: cw,
      h: actH,
      accent: '#5A7D68',
      emptyNote: 'No CSB 311 service requests within 1/4 mile.'
    });
  }
  else if (model.templateId === 'land-survey') {
    const ex = model.extras || {};
    const controlRows = (ex.floodControls?.nearest || []).map(c => ({
      label: `Flood control · ${c.miles} mi`,
      value: `${c.name}${c.reach ? ` (reach ${c.reach})` : ''}${c.floodStageFt ? ` · closes at ${c.floodStageFt} ft` : ''}`
    }));
    const leadRows = ex.leadLines?.nearest
      ? [{
        label: `Service line · ${ex.leadLines.nearest.miles} mi`,
        value: `${ex.leadLines.nearest.address || 'Nearest record'} — city side ${ex.leadLines.nearest.citySide}, owner side ${ex.leadLines.nearest.ownerSide}`
      }]
      : [];
    const incentiveRows = (ex.incentives?.districts || []).map(d => ({
      label: `${d.kind} district`,
      value: `${d.name}${d.detail ? ` (${d.detail})` : ''}`
    }));
    drawDirectoryColumn(doc, {
      title: 'Nearby Flood Controls & Service Lines',
      rows: [...controlRows, ...leadRows].slice(0, 5).length > 0
        ? [...controlRows, ...leadRows].slice(0, 5)
        : [{ label: 'Hydrology & utilities', value: 'No flood-control structures within 6 mi and no lead-line records within 1/4 mi.' }],
      x: MX,
      y: actY,
      w: colW,
      h: actH
    });
    drawDirectoryColumn(doc, {
      title: 'Incentive Districts & Reference',
      rows: [
        ...incentiveRows,
        { label: 'Municipality / Jurisdiction', value: model.civicDirectory[0]?.value || 'City of St. Louis' },
        { label: 'Zoning District', value: `${model.zoning.code} · ${model.zoning.name}` }
      ].slice(0, 5),
      x: MX + colW + colGap,
      y: actY,
      w: colW,
      h: actH
    });
  }
  else if (model.templateId === 'environment') {
    const food = model.extras?.foodRetail;
    const mRows = [
      ...(food?.groceries || []).map(m => ({
        label: `Grocery · ${m.miles} mi`,
        value: `${m.name}${m.type ? ` — ${m.type}` : ''}`
      })),
      ...(food?.nearestRetailers || [])
        .slice(0, Math.max(0, 5 - (food?.groceries?.length || 0)))
        .map(r => ({
          label: `${r.type || 'Food retail'} · ${r.miles} mi`,
          value: r.name
        }))
    ];
    drawDirectoryColumn(doc, {
      title: 'Nearby Food Retail & Grocery Access',
      rows: mRows.length > 0 ? mRows.slice(0, 5) : [{ label: 'Food access', value: 'No grocery or food retail recorded within 2 miles.' }],
      x: MX,
      y: actY,
      w: colW,
      h: actH
    });
    drawDirectoryColumn(doc, {
      title: 'Local Civic & Land Context',
      rows: [
        model.civicDirectory[0],
        model.civicDirectory[1],
        model.civicDirectory[2],
        { label: 'Zoning', value: `${model.zoning.code} · ${model.zoning.name}` },
        { label: 'Strategic Land Use', value: model.extras?.landUse ? `${model.extras.landUse.code} - ${model.extras.landUse.name}` : 'Not mapped' }
      ],
      x: MX + colW + colGap,
      y: actY,
      w: colW,
      h: actH
    });
  }
  else if (model.activity.isSuburban && !model.activity.hasAny) {
    drawCard(doc, MX, actY, CONTENT_W, actH, { fill: BRAND.clayTint, border: BRAND.clay });
    drawSectionKicker(doc, '1/4-Mile Neighborhood Activity - Coverage Note', MX + 16, actY + 24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    setText(doc, BRAND.ink);
    const subLines = doc.splitTextToSize(
      safe(`City service-request and crime records stop at the city line (${model.activity.suburbanCity} runs its own).`),
      CONTENT_W - 32
    );
    doc.text(subLines, MX + 16, actY + 48);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    setText(doc, BRAND.inkSoft);
    const noteLines = doc.splitTextToSize(
      safe('St. Louis County and federal datasets — municipal boundaries, county zoning for unincorporated areas, county flood hazard, 911 service zones, fire districts, county police patrol areas, and ACS demographics — cover the rest of the region on 314maps.'),
      CONTENT_W - 32
    );
    doc.text(noteLines, MX + 16, actY + 96);
  }
  else {
    const gap = 10;
    const cw = (CONTENT_W - gap * 2) / 3;
    const blocks = model.templateId === 'real-estate'
      ? [
          { title: 'Building Permits', data: model.activity.permits, fallback: 'last 2 years · 1/4 mi', accent: BRAND.clay },
          { title: '311 Service Requests', data: model.activity.calls311, fallback: 'last 12 months · 1/4 mi', accent: BRAND.teal },
          { title: 'Crime Incidents', data: model.activity.police, fallback: 'last 12 months · 1/4 mi', accent: '#5A7D68' }
        ]
      : [
          { title: '311 Service Requests', data: model.activity.calls311, fallback: 'last 12 months · 1/4 mi', accent: BRAND.teal },
          { title: 'Building Permits', data: model.activity.permits, fallback: 'last 2 years · 1/4 mi', accent: BRAND.clay },
          { title: 'Crime Incidents', data: model.activity.police, fallback: 'last 12 months · 1/4 mi', accent: '#5A7D68' }
        ];
    blocks.forEach((blk, idx) => {
      drawBarColumn(doc, {
        title: blk.title,
        windowLabel: blk.data?.windowLabel || blk.fallback,
        total: blk.data?.total || 0,
        totalDetail: blk.data?.totalDetail || blk.data?.valuationLabel || '',
        items: blk.data?.items || [],
        other: blk.data?.other || 0,
        x: MX + idx * (cw + gap),
        y: actY,
        w: cw,
        h: actH,
        accent: blk.accent,
        emptyNote: 'No activity recorded within 1/4 mile.',
        unavailable: Boolean(blk.data?.unavailable)
      });
    });
  }

  // Data Sources & Clickable Live Interactive Link card
  const srcY = 616;
  const srcH = 122;
  drawCard(doc, MX, srcY, CONTENT_W, srcH, { fill: BRAND.canvas, border: BRAND.line });
  drawSectionKicker(doc, 'Data Sources, Methodology & Live Interactive Report', MX + 14, srcY + 17);

  const srcSummary = (model.sources || [])
    .slice(0, 12)
    .map(s => (s.updated ? `${s.title} (${s.updated})` : s.title))
    .join(' · ');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  setText(doc, BRAND.inkSoft);
  const srcLines = doc.splitTextToSize(
    safe(srcSummary || 'City of St. Louis, St. Louis County, FEMA, CDC, Overture Maps, and U.S. Census open data.'),
    CONTENT_W - 28
  ).slice(0, 4);
  doc.text(srcLines, MX + 14, srcY + 31);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  setText(doc, BRAND.muted);
  doc.text(
    safe(`Queried client-side from open GeoParquet & PMTiles at ${model.coordsText}. Nearby counts cover ${formatDistance(150)}; template layers use 1/4 to 1/2 mile.`),
    MX + 14,
    srcY + 86
  );

  // Clickable shareable URL
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  setText(doc, BRAND.ink);
  doc.text('Live interactive map:', MX + 14, srcY + 105);
  setText(doc, BRAND.teal);
  doc.textWithLink(safe(model.shareUrl, 86), MX + 104, srcY + 105, { url: model.shareUrl });

  drawFooter(doc, 2);
}

export async function buildPdfBlob(model, visuals) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
    compress: true
  });

  doc.setProperties({
    title: safe(`314maps ${model.template.title}: ${model.placeLabel}`),
    subject: safe(`${model.template.title} - ${model.placeLabel}`),
    author: 'Taylor Geospatial Engine',
    creator: '314maps'
  });

  renderPage1(doc, model, visuals);
  renderPage2(doc, model);

  return doc.output('blob');
}
