// Lazily imported 2-page print-ready Letter Portrait PDF (.pdf) builder for 956maps briefings.
// Imported ONLY when the user clicks "Download PDF (.pdf)" so jspdf stays out of main bundle.

import { jsPDF } from 'jspdf';
import { humanCase } from './saPlainLanguage';
import {
  BRAND,
  DPS_SEX_OFFENDER_URL,
  formatCurrency,
  IMAGERY_CATALOG_LINKS,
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

function drawRiskMeter(doc, { label, info, x, y, w }) {
  const level = Number.isFinite(info?.level) ? Math.max(0, Math.min(3, info.level)) : null;
  const filled = level === null ? 0 : level + 1;
  const fillColor = level === null ? BRAND.riskUnknown : BRAND.risk[level];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  setText(doc, BRAND.ink);
  doc.text(safe(label), x, y);

  // 4-segment meter bar
  const segX = x + 64;
  const segW = 20;
  const segGap = 3;
  for (let i = 0; i < 4; i++) {
    setFill(doc, i < filled ? fillColor : BRAND.sand);
    doc.roundedRect(segX + i * (segW + segGap), y - 7, segW, 7.5, 1.5, 1.5, 'F');
  }

  const wordCol = level >= 2 ? BRAND.clayDark : level === 1 ? '#8F5C00' : BRAND.muted;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  setText(doc, wordCol);
  doc.text(safe(info?.word || 'Not mapped'), segX + 98, y);

  const code = info?.code || info?.displayName || info?.short || '';
  if (code) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    setText(doc, BRAND.muted);
    doc.text(safe(code, 34), x + w, y, { align: 'right' });
  }

  if (info?.meaning) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    setText(doc, BRAND.inkSoft);
    const lines = doc.splitTextToSize(safe(info.meaning, 175), w).slice(0, 2);
    doc.text(lines, x, y + 12);
  }
}

function drawDirectoryColumn(doc, { title, rows, x, y, w, h }) {
  drawCard(doc, x, y, w, h);
  const pad = 12;
  drawSectionKicker(doc, title, x + pad, y + 16);

  const list = (rows || []).slice(0, 5);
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
  emptyNote = 'No records in this window.'
}) {
  drawCard(doc, x, y, w, h);
  const pad = 10;
  const innerW = w - pad * 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  setText(doc, BRAND.ink);
  doc.text(safe(title, 30), x + pad, y + 16);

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

  if (rows.length === 0) {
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
  doc.text('956maps', MX + 36, 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  setText(doc, BRAND.muted);
  doc.text('Cameron County & South Texas Civic Briefing', MX + 36, 43);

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

  // Left: 3D Neighborhood
  drawCard(doc, MX, visY, visW, visH);
  const nb = visuals?.neighborhood3d;
  drawSectionKicker(doc, nb?.lens === 'flood' ? '3D Flood Lens Model' : 'Live 1 km 3D Neighborhood', MX + 10, visY + 15);
  if (nb?.dataUrl) {
    const r3d = fitRect(nb.width, nb.height, MX + 8, visY + 21, visW - 16, 156);
    doc.addImage(nb.dataUrl, 'PNG', r3d.x, r3d.y, r3d.w, r3d.h);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  setText(doc, BRAND.muted);
  doc.text(
    safe(nb?.summary || '1 km isometric building footprint model with 1/4-mile walk ring', 84),
    MX + 10,
    visY + visH - 9
  );

  // Right: 2D Context Map
  const mapX = MX + visW + visGap;
  drawCard(doc, mapX, visY, visW, visH);
  drawSectionKicker(doc, '1/4-Mile Context Map', mapX + 10, visY + 15);
  const mp = visuals?.contextMap;
  if (mp?.dataUrl) {
    const rm = fitRect(mp.width, mp.height, mapX + 8, visY + 21, visW - 16, 156);
    doc.addImage(mp.dataUrl, 'PNG', rm.x, rm.y, rm.w, rm.h);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  setText(doc, BRAND.muted);
  doc.text(
    safe(`Dashed terracotta ring = 1/4 mi (400 m) · ${mp?.usedFallback ? 'Survey grid' : 'Esri Light Gray'}`),
    mapX + 10,
    visY + visH - 9
  );

  // Environmental Risk Profile box
  const riskY = 374;
  const riskH = 180;
  drawCard(doc, MX, riskY, CONTENT_W, riskH);
  drawSectionKicker(doc, 'Environmental Risk Profile', MX + 14, riskY + 17);
  drawRiskMeter(doc, { label: 'Flood', info: model.risks.flood, x: MX + 14, y: riskY + 40, w: CONTENT_W - 28 });
  setDraw(doc, BRAND.sand);
  doc.setLineWidth(0.5);
  doc.line(MX + 14, riskY + 72, MX + CONTENT_W - 14, riskY + 72);
  drawRiskMeter(doc, { label: 'Storm Surge', info: model.risks.stormSurge || model.risks.aquifer, x: MX + 14, y: riskY + 91, w: CONTENT_W - 28 });
  doc.line(MX + 14, riskY + 123, MX + CONTENT_W - 14, riskY + 123);
  drawRiskMeter(doc, { label: 'Clay Soil', info: model.risks.soil, x: MX + 14, y: riskY + 142, w: CONTENT_W - 28 });

  // Bottom Page 1 Box: Zoning (or template-specific summary)
  const botY = 566;
  const botH = 170;
  drawCard(doc, MX, botY, CONTENT_W, botH);

  if (model.templateId === 'agriculture') {
    const sf = model.extras?.soilFull;
    drawSectionKicker(doc, 'USDA SSURGO Farmland & Soil Suitability', MX + 14, botY + 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    setText(doc, BRAND.clayDark);
    doc.text(safe(sf?.farmlandClass || 'Farmland classification not mapped'), MX + 14, botY + 38);

    const agLines = [
      sf?.name ? `Soil Map Unit: ${sf.name}` : null,
      sf?.taxOrder ? `Soil Taxonomy Order: ${sf.taxOrder}${sf.taxClass ? ` (${sf.taxClass})` : ''}` : null,
      sf?.drainage ? `Drainage: ${sf.drainage} · Hydrologic Group: ${sf.hydroGroup || 'N/A'}` : null,
      sf?.aws100 !== null && sf?.aws100 !== undefined ? `Available Water Storage (0-100cm): ${sf.aws100.toFixed(1)} cm` : null,
      model.extras?.watersheds
        ? `Watershed: ${model.extras.watersheds.saraBasin || 'Lower Rio Grande'}${model.extras.watersheds.huc12Name || model.extras.watersheds.huc12 ? ` · HUC-12 ${[model.extras.watersheds.huc12Name, model.extras.watersheds.huc12 ? `(${model.extras.watersheds.huc12})` : ''].filter(Boolean).join(' ')}` : ''}`
        : null
    ].filter(Boolean);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    setText(doc, BRAND.inkSoft);
    let ly = botY + 58;
    for (const line of agLines.slice(0, 5)) {
      doc.text(safe(line, 110), MX + 14, ly);
      ly += 19;
    }
  }
  else if (model.templateId === 'land-survey') {
    const ex = model.extras || {};
    drawSectionKicker(doc, 'FEMA Flood Revisions (LOMR), Watersheds & Geology Snapshot', MX + 14, botY + 18);
    const lomrFirst = ex.lomr?.nearest?.[0];
    const lomrMeta = lomrFirst
      ? [lomrFirst.effDate || lomrFirst.year, Number.isFinite(lomrFirst.miles) ? `${lomrFirst.miles} mi` : null].filter(Boolean).join(', ')
      : '';
    const geoTag = ex.geology?.period || ex.geology?.category;
    const items = [
      ex.lomr?.countWithin1Mi > 0 && lomrFirst
        ? `FEMA LOMRs (1 mi): ${ex.lomr.countWithin1Mi} revision(s); nearest Case ${lomrFirst.caseNo}${lomrMeta ? ` (${lomrMeta})` : ''}.`
        : 'FEMA LOMRs (1 mi): No Letter of Map Revision records within 1 mile.',
      ex.watersheds
        ? `Watersheds: Basin ${ex.watersheds.saraBasin || 'Lower Rio Grande'} · WBD HUC-12 ${ex.watersheds.huc12Name || 'N/A'}${ex.watersheds.huc12 ? ` (${ex.watersheds.huc12})` : ''}.`
        : 'Watersheds: Basin boundaries available on 956maps.',
      ex.geology?.unitName
        ? `Levee / Coastal Context: ${ex.geology.unitCode ? `${ex.geology.unitCode} - ` : ''}${ex.geology.unitName}${geoTag ? ` (${geoTag})` : ''}.`
        : 'Levee / Coastal Context: IBWC levee and coastal survey data.',
      ex.eaaWells?.length > 0
        ? `Nearest Water Station: ${ex.eaaWells[0].name} (${ex.eaaWells[0].type}, ${ex.eaaWells[0].miles} mi).`
        : 'Nearest Water Station: None within 8 miles.',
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
          `BCAD Parcel ${p.propId || 'N/A'} · Market Value: ${p.marketValue ? formatCurrency(p.marketValue) : 'N/A'} · ${p.area ? `${p.area.toFixed(2)} ${p.areaUnit}` : ''} · ${p.landUseGroup || ''}`,
          104
        ),
        MX + 22,
        botY + 144
      );
    }
    else if (model.templateId === 'crime-safety' && model.extras?.municipalCrime) {
      const mc = model.extras.municipalCrime;
      const patrol = mc.isUnincorporated && model.extras?.bcsoPatrol?.isPrimary
        ? ` · Pct ${model.extras.bcsoPatrol.district}`
        : '';
      const partialNote = mc.monthsReported && mc.monthsReported < 12 ? ` (${mc.monthsReported} mo partial)` : '';
      const bannerParts = [
        `${mc.municipality} (${mc.agencyLabel || mc.agencyName || 'Agency'})${patrol}`,
        mc.ratePer100k !== null && mc.ratePer100k !== undefined
          ? `${mc.year || 2025} Rate: ${mc.ratePer100k.toLocaleString('en-US', { maximumFractionDigits: 1 })}/100k${partialNote}`
          : null,
        mc.offenses !== null && mc.offenses !== undefined ? `${mc.offenses.toLocaleString('en-US')} offenses` : null,
        mc.clearancePct !== null && mc.clearancePct !== undefined ? `${mc.clearancePct.toFixed(1)}% cleared` : null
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
    const fmr = ex.hudFmr;
    const bb = ex.broadband;
    const leftRows = [
      {
        label: 'BCAD Parcel & Market Value',
        value: p
          ? `Prop ${p.propId || 'N/A'} · ${p.marketValue ? formatCurrency(p.marketValue) : 'N/A'}${p.taxYear ? ` (${p.taxYear})` : ''}`
          : 'Not mapped',
        bold: true
      },
      {
        label: 'Acreage & Land Use',
        value: p ? `${p.area ? `${p.area.toFixed(2)} ${p.areaUnit}` : 'N/A'} · ${p.landUseGroup || p.landUseCode || 'Unclassified'}` : 'Not mapped'
      },
      {
        label: 'Historic District Review',
        value: model.civicDirectory.find(r => r.label === 'Historic District')?.value || 'None designated'
      },
      {
        label: `HUD Fair Market Rents${fmr?.zip ? ` (ZIP ${fmr.zip})` : ''}`,
        value: fmr
          ? `0BR ${formatCurrency(fmr.br0) || 'N/A'} · 1BR ${formatCurrency(fmr.br1) || 'N/A'} · 2BR ${formatCurrency(fmr.br2) || 'N/A'} · 3BR ${formatCurrency(fmr.br3) || 'N/A'} · 4BR ${formatCurrency(fmr.br4) || 'N/A'}`
          : 'Unavailable'
      },
      {
        label: 'FCC Fiber & Broadband',
        value: bb
          ? `${bb.fiberPct !== null ? `${Math.round(bb.fiberPct)}% fiber` : 'N/A'} · ${bb.servedPct !== null ? `${Math.round(bb.servedPct)}% served` : ''} · ${bb.providers || 0} providers`
          : 'Unavailable'
      }
    ];
    const schools = (ex.teaSchools || []).slice(0, 4);
    const rightRows = [
      {
        label: 'Assigned School District',
        value: model.civicDirectory.find(r => r.label === 'School District')?.value || 'Not mapped',
        bold: true
      },
      ...(schools.length > 0
        ? schools.map(s => ({
            label: `TEA Rating ${s.rating}${s.score ? ` (${s.score})` : ''} · ${s.miles} mi`,
            value: `${s.name} — ${s.type || 'Campus'}${s.grades ? ` (${s.grades})` : ''}`
          }))
        : [{ label: 'Nearby TEA Campuses', value: 'No rated campuses found within 5 miles.' }])
    ];
    return {
      leftTitle: 'Parcel Appraisal, Rents & Fiber',
      leftRows,
      rightTitle: 'School District & TEA A-F Ratings',
      rightRows
    };
  }

  if (model.templateId === 'land-survey') {
    const sf = ex.soilFull;
    const geo = ex.geology;
    const hab = ex.habitat;
    const wet = ex.wetlands;
    const dams = ex.dams;
    return {
      leftTitle: 'USDA SSURGO Geotechnical Engineering',
      leftRows: [
        { label: 'Soil Map Unit', value: sf?.name || model.risks.soil.displayName || 'Not mapped', bold: true },
        { label: 'Drainage & Hydrologic Group', value: `${sf?.drainage || 'N/A'} · Group ${sf?.hydroGroup || 'N/A'}` },
        { label: 'Dwellings Without Basements', value: sf?.dwellingNoBasement || model.risks.soil.word },
        { label: 'Concrete & Steel Corrosion', value: `Concrete: ${sf?.corrosionConcrete || 'N/A'} · Steel: ${sf?.corrosionSteel || 'N/A'}` },
        { label: 'Taxonomy & Flooding Freq.', value: `${sf?.taxOrder || 'N/A'} · Surface flood: ${sf?.floodFreq || 'None'}` }
      ],
      rightTitle: 'Geology, Karst, Habitat, Wetlands & Dams',
      rightRows: [
        {
          label: 'USGS Geologic Formation',
          value: geo?.unitName
            ? `${geo.unitCode ? `${geo.unitCode} - ` : ''}${geo.unitName}${geo.period ? ` (${geo.period})` : ''}`
            : 'Not mapped',
          bold: true
        },
        {
          label: 'Karst & Fault Proximity',
          value: `${geo?.nearestKarst ? `Karst ${geo.nearestKarst.miles} mi` : 'No karst <5 mi'} · ${geo?.nearestFault ? `Fault ${geo.nearestFault.miles} mi` : 'No fault <5 mi'}`
        },
        {
          label: 'USFWS Critical Habitat',
          value: hab?.onSite ? `ON SITE: ${hab.onSite}` : (hab?.nearest ? `Nearest: ${hab.nearest.name} (${hab.nearest.miles} mi)` : 'None <10 mi')
        },
        {
          label: 'USFWS Wetlands (1/2 mi)',
          value: wet?.countWithinHalfMi > 0
            ? `${wet.countWithinHalfMi} wetland(s) within 1/2 mi · Nearest: ${wet.nearest?.type || 'Wetland'} (${wet.nearest?.miles} mi)`
            : 'No NWI wetlands within 1/2 mile'
        },
        {
          label: 'USACE Regulated Dams',
          value: dams?.nearest?.length > 0
            ? `${dams.nearest[0].name} (${dams.nearest[0].hazard || 'N/A'} hazard, ${dams.nearest[0].miles} mi)`
            : 'None mapped nearby'
        }
      ]
    };
  }

  if (model.templateId === 'agriculture') {
    const nrcsDam = ex.dams?.nearestNrcs?.[0] || ex.dams?.nearest?.[0];
    const food = ex.foodAccess;
    const snap = ex.snapMarkets;
    return {
      leftTitle: 'Water Resources, Watersheds & Quality',
      leftRows: [
        { label: 'NOAA Storm Surge Zone', value: `${(model.risks.stormSurge || model.risks.aquifer).short} (${(model.risks.stormSurge || model.risks.aquifer).word})`, bold: true },
        {
          label: 'Nearest Water Station',
          value: ex.eaaWells?.length > 0 ? `${ex.eaaWells[0].name} (${ex.eaaWells[0].type}, ${ex.eaaWells[0].miles} mi)` : 'None within 8 mi'
        },
        {
          label: 'Basin & HUC-12 Watershed',
          value: ex.watersheds
            ? `${ex.watersheds.saraBasin || 'Lower Rio Grande'}${ex.watersheds.huc12Name || ex.watersheds.huc12 ? ` · ${[ex.watersheds.huc12Name, ex.watersheds.huc12 ? `(${ex.watersheds.huc12})` : ''].filter(Boolean).join(' ')}` : ''}`
            : 'Not mapped'
        },
        {
          label: 'TCEQ Water Quality Station',
          value: ex.waterQuality?.length > 0
            ? `${ex.waterQuality[0].name} (${ex.waterQuality[0].miles} mi)${ex.waterQuality[0].ecoli !== null ? ` · E. coli ${ex.waterQuality[0].ecoli}` : ''}`
            : 'Not mapped'
        },
        { label: 'FEMA Floodplain', value: `${model.risks.flood.code} (${model.risks.flood.word})` }
      ],
      rightTitle: 'Habitat, Food Access & Imagery Links',
      rightRows: [
        {
          label: 'USACE / IBWC Structure',
          value: nrcsDam ? `${nrcsDam.name} (${nrcsDam.isNrcs ? 'NRCS' : nrcsDam.purpose || 'USACE'}, ${nrcsDam.miles} mi)` : 'None mapped nearby',
          bold: true
        },
        {
          label: 'USDA Food Access Tract',
          value: food ? `${food.category || 'Standard'}${food.povertyRate !== null ? ` · ${food.povertyRate.toFixed(1)}% poverty` : ''}` : 'Unavailable'
        },
        {
          label: 'Nearest Farmers Market / SNAP',
          value: snap?.farmersMarkets?.length > 0
            ? `${snap.farmersMarkets[0].name} (${snap.farmersMarkets[0].miles} mi) · ${snap.snapWithin2Mi} SNAP sites <2 mi`
            : `${snap?.snapWithin2Mi ?? 0} SNAP retailers within 2 miles`
        },
        {
          label: 'USDA 2024 Cropland (30m)',
          value: 'Open 30m Cropland Data Layer map on 956maps',
          url: IMAGERY_CATALOG_LINKS.cropland.url
        },
        {
          label: 'TxGIO 2024 NAIP Aerial Imagery',
          value: 'Open 2024 NAIP aerial imagery on 956maps',
          url: IMAGERY_CATALOG_LINKS.naip.url
        }
      ]
    };
  }

  if (model.templateId === 'crime-safety') {
    const cr = ex.severeCrashes;
    const mc = ex.municipalCrime;
    const bp = ex.bcsoPatrol;
    const sapdSub = model.civicDirectory.find(r => r.label === 'Police Substation')?.value || 'County / suburban';
    const jurisdictionValue = mc
      ? [
          mc.municipality,
          mc.agencyLabel || mc.agencyName,
          mc.isUnincorporated && bp?.isPrimary
            ? `Precinct ${bp.district}`
            : (mc.isSanAntonio && !/suburban/i.test(sapdSub) ? sapdSub : null)
        ].filter(Boolean).join(' · ')
      : sapdSub;
    const partialNote = mc?.monthsReported && mc.monthsReported < 12 ? ` (${mc.monthsReported} mo partial)` : '';
    const muniRateValue = mc
      ? [
          mc.ratePer100k !== null && mc.ratePer100k !== undefined
            ? `${mc.ratePer100k.toLocaleString('en-US', { maximumFractionDigits: 1 })} per 100k${partialNote}`
            : null,
          mc.offenses !== null && mc.offenses !== undefined ? `${mc.offenses.toLocaleString('en-US')} offenses` : null,
          mc.clearancePct !== null && mc.clearancePct !== undefined ? `${mc.clearancePct.toFixed(1)}% cleared` : null,
          mc.tcoleStops !== null && mc.tcoleStops !== undefined ? `${mc.tcoleStops.toLocaleString('en-US')} TCOLE stops` : null
        ].filter(Boolean).join(' · ')
      : null;

    return {
      leftTitle: 'Emergency Response & Policing',
      leftRows: [
        { label: mc ? 'Policing Jurisdiction & Agency' : 'Law Enforcement Agency', value: jurisdictionValue, bold: true },
        { label: 'Nearest Fire Station', value: model.civicDirectory.find(r => r.label === 'Nearest Fire Station')?.value || 'Not mapped' },
        {
          label: 'Nearest Hospital / EMS',
          value: model.civicDirectory.find(r => r.label === 'Nearest Hospital / EMS')?.value || 'Not mapped'
        },
        {
          label: 'Hurricane Evacuation Corridor',
          value: model.civicDirectory.find(r => r.label === 'Hurricane Evacuation')?.value || 'US 77 / I-69E, I-2, SH 100'
        },
        {
          label: 'Texas DPS Sex Offender Registry',
          value: 'Open official Texas DPS Public Registry',
          url: DPS_SEX_OFFENDER_URL
        }
      ],
      rightTitle: 'Municipal Crime Rates, Stops & Crashes',
      rightRows: [
        ...(muniRateValue
          ? [{
              label: `${mc.year || 2025} Crime Rate (${mc.municipality} · TX DPS)`,
              value: muniRateValue,
              bold: true
            }]
          : []),
        {
          label: 'TCOLE Traffic Stops',
          value: ex.bcso30d ? `${ex.bcso30d.total1Mi.toLocaleString('en-US')} county records` : 'See agency statistics',
          bold: !muniRateValue
        },
        {
          label: 'TxDOT Severe Crashes (1/2 mi)',
          value: cr ? `${cr.totalHalfMi} crashes · ${cr.fatal} fatal · ${cr.serious} serious · ${cr.pedOrBike} ped/bike` : 'Unavailable'
        },
        { label: 'Municipality / Jurisdiction', value: model.civicDirectory[0]?.value || 'Cameron County' },
        { label: 'ZIP Code', value: model.civicDirectory[4]?.value || 'Not mapped' }
      ].slice(0, 5)
    };
  }

  // Overview: all 10 Civic Directory & Nearby Services rows
  return {
    leftTitle: 'Civic Directory & Governance',
    leftRows: model.civicDirectory.slice(0, 5),
    rightTitle: 'Equity, Safety & Nearby Services',
    rightRows: model.civicDirectory.slice(5, 10)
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
  doc.text(safe(`956MAPS · ${model.template.badge}`), MX, 25);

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
    const mc = ex.municipalCrime;
    const gap = 10;
    const cw = (CONTENT_W - gap * 2) / 3;
    const useMunicipalBars = Boolean(mc && !mc.isSanAntonio);
    if (useMunicipalBars) {
      const partialNote = mc.monthsReported && mc.monthsReported < 12 ? ` · ${mc.monthsReported} mo partial` : '';
      drawBarColumn(doc, {
        title: `${mc.year || 2025} DPS Offenses (${mc.municipality})`,
        windowLabel: `${mc.agencyLabel || mc.agencyName || 'Texas DPS UCR'}${partialNote}`,
        total: mc.offenses || 0,
        totalDetail: mc.ratePer100k !== null && mc.ratePer100k !== undefined
          ? `${Math.round(mc.ratePer100k).toLocaleString('en-US')}/100k`
          : '',
        items: mc.offenseItems || [],
        other: mc.offenseOther || 0,
        x: MX,
        y: actY,
        w: cw,
        h: actH,
        accent: BRAND.clay,
        emptyNote: 'No 2025 index offense breakdown reported.'
      });
      drawBarColumn(doc, {
        title: 'TxDOT Severe Crashes (1/2 mi)',
        windowLabel: ex.severeCrashes?.windowLabel || 'TxDOT CRIS · fatal/serious',
        total: ex.severeCrashes?.totalHalfMi || 0,
        totalDetail: ex.severeCrashes ? `${ex.severeCrashes.fatal} fatal · ${ex.severeCrashes.serious} ser.` : '',
        items: ex.severeCrashes?.topRoads || [],
        other: ex.severeCrashes?.otherRoads || 0,
        x: MX + cw + gap,
        y: actY,
        w: cw,
        h: actH,
        accent: BRAND.teal,
        emptyNote: 'No fatal or serious crashes within 1/2 mile.'
      });
      drawBarColumn(doc, {
        title: 'Countywide Safety Activity',
        windowLabel: ex.bcso30d?.windowLabel || 'Cameron County records',
        total: ex.bcso30d?.total1Mi || 0,
        totalDetail: '',
        items: ex.bcso30d?.items || [],
        other: ex.bcso30d?.other || 0,
        x: MX + (cw + gap) * 2,
        y: actY,
        w: cw,
        h: actH,
        accent: '#5A7D68',
        emptyNote: 'No nearby county incident points mapped.'
      });
    }
    else {
      drawBarColumn(doc, {
        title: 'Local Calls (1/4 mi)',
        windowLabel: model.activity.police?.windowLabel || 'Municipal feed',
        total: model.activity.police?.total || 0,
        items: model.activity.police?.items || [],
        other: model.activity.police?.other || 0,
        x: MX,
        y: actY,
        w: cw,
        h: actH,
        accent: BRAND.clay,
        emptyNote: `Local call feeds vary by city across Cameron County (${model.activity.suburbanCity}).`
      });
      drawBarColumn(doc, {
        title: `FBI NIBRS Offenses${ex.sapdOffenses?.zip ? ` (${ex.sapdOffenses.zip})` : ''}`,
        windowLabel: ex.sapdOffenses?.windowLabel || 'Agency NIBRS history',
        total: ex.sapdOffenses?.total || 0,
        items: ex.sapdOffenses?.items || [],
        other: ex.sapdOffenses?.other || 0,
        x: MX + cw + gap,
        y: actY,
        w: cw,
        h: actH,
        accent: BRAND.teal,
        emptyNote: 'No NIBRS offense breakdown mapped for this area.'
      });
      drawBarColumn(doc, {
        title: 'TxDOT Crashes (1/2 mi)',
        windowLabel: ex.severeCrashes?.windowLabel || 'TxDOT CRIS · fatal/serious',
        total: ex.severeCrashes?.totalHalfMi || 0,
        totalDetail: ex.severeCrashes ? `${ex.severeCrashes.fatal} fatal · ${ex.severeCrashes.serious} ser.` : '',
        items: ex.severeCrashes?.topRoads || [],
        other: ex.severeCrashes?.otherRoads || 0,
        x: MX + (cw + gap) * 2,
        y: actY,
        w: cw,
        h: actH,
        accent: '#5A7D68',
        emptyNote: 'No fatal or serious crashes within 1/2 mile.'
      });
    }
  }
  else if (model.templateId === 'land-survey') {
    const ex = model.extras || {};
    const lomrRows = (ex.lomr?.nearest || []).map(l => ({
      label: `FEMA LOMR ${l.caseNo} · ${l.miles} mi`,
      value: `${l.source || 'Revision'} (Effective ${l.effDate || l.year || 'N/A'})`
    }));
    const wellRows = (ex.eaaWells || []).slice(0, 2).map(w => ({
      label: `Water Station · ${w.miles} mi`,
      value: `${w.name}${w.zone ? ` (${w.zone})` : ''}`
    }));
    const damRows = (ex.dams?.nearest || []).map(d => ({
      label: `USACE / IBWC · ${d.miles} mi`,
      value: `${d.name}${d.stream ? ` on ${d.stream}` : ''} · ${d.hazard || 'N/A'} hazard`
    }));
    drawDirectoryColumn(doc, {
      title: 'Nearby Flood Revisions & Water Stations',
      rows: [...lomrRows, ...wellRows].slice(0, 5).length > 0
        ? [...lomrRows, ...wellRows].slice(0, 5)
        : [{ label: 'Hydrology', value: 'No LOMR revisions within 1 mi or water stations within 8 mi.' }],
      x: MX,
      y: actY,
      w: colW,
      h: actH
    });
    drawDirectoryColumn(doc, {
      title: 'Nearby Levees, Dams & Reference',
      rows: [
        ...damRows,
        { label: 'Municipality / Jurisdiction', value: model.civicDirectory[0]?.value || 'Cameron County' },
        { label: 'Zoning District', value: `${model.zoning.code} · ${model.zoning.name}` }
      ].slice(0, 5),
      x: MX + colW + colGap,
      y: actY,
      w: colW,
      h: actH
    });
  }
  else if (model.templateId === 'agriculture') {
    const snap = model.extras?.snapMarkets;
    const mRows = [
      ...(snap?.farmersMarkets || []).map(m => ({
        label: `Farmers Market · ${m.miles} mi`,
        value: `${m.name}${m.address ? ` - ${m.address}` : ''}`
      })),
      ...(snap?.nearestRetailers || []).slice(0, Math.max(0, 5 - (snap?.farmersMarkets?.length || 0))).map(r => ({
        label: `${r.type || 'SNAP Retailer'} · ${r.miles} mi`,
        value: `${r.name}${r.address ? ` - ${r.address}` : ''}`
      }))
    ];
    drawDirectoryColumn(doc, {
      title: 'Nearby Farmers Markets & SNAP Access',
      rows: mRows.length > 0 ? mRows.slice(0, 5) : [{ label: 'Markets', value: 'No farmers markets or SNAP retailers within 8 miles.' }],
      x: MX,
      y: actY,
      w: colW,
      h: actH
    });
    drawDirectoryColumn(doc, {
      title: 'Local Civic & Parcel Context',
      rows: [
        model.civicDirectory[0],
        model.civicDirectory[1],
        model.civicDirectory[4],
        { label: 'Zoning', value: `${model.zoning.code} · ${model.zoning.name}` },
        { label: 'Nearest Water Quality Station', value: model.extras?.waterQuality?.[0]?.name || 'Not mapped' }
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
      safe(`Municipal permits and local service feeds vary by city across Cameron County (${model.activity.suburbanCity}).`),
      CONTENT_W - 32
    );
    doc.text(subLines, MX + 16, actY + 48);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    setText(doc, BRAND.inkSoft);
    const noteLines = doc.splitTextToSize(
      safe('Countywide, state, and federal datasets — FEMA coastal & inland floodplains, NOAA hurricane storm surge, USDA SSURGO soils, CCAD parcels, colonias, and TxDOT severe crashes — cover all of Cameron County on 956maps.'),
      CONTENT_W - 32
    );
    doc.text(noteLines, MX + 16, actY + 96);
  }
  else {
    const gap = 10;
    const cw = (CONTENT_W - gap * 2) / 3;
    const blocks = model.templateId === 'real-estate'
      ? [
          { title: 'Building Permits', data: model.activity.permits, fallback: 'last 12 months · 1/4 mi', accent: BRAND.clay },
          { title: '311 Service Requests', data: model.activity.calls311, fallback: 'last 12 months · 1/4 mi', accent: BRAND.teal },
          { title: '7-Day Police Calls', data: model.activity.police, fallback: 'last 7 days · 1/4 mi', accent: '#5A7D68' }
        ]
      : [
          { title: '311 Service Requests', data: model.activity.calls311, fallback: 'last 12 months · 1/4 mi', accent: BRAND.teal },
          { title: 'Building Permits', data: model.activity.permits, fallback: 'last 12 months · 1/4 mi', accent: BRAND.clay },
          { title: '7-Day Police Calls', data: model.activity.police, fallback: 'last 7 days · 1/4 mi', accent: '#5A7D68' }
        ];
    blocks.forEach((blk, idx) => {
      drawBarColumn(doc, {
        title: blk.title,
        windowLabel: blk.data?.windowLabel || blk.fallback,
        total: blk.data?.total || 0,
        totalDetail: blk.data?.valuationLabel || '',
        items: blk.data?.items || [],
        other: blk.data?.other || 0,
        x: MX + idx * (cw + gap),
        y: actY,
        w: cw,
        h: actH,
        accent: blk.accent,
        emptyNote: 'No activity recorded within 1/4 mile.'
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
    safe(srcSummary || 'Cameron County, TxGIO, FEMA, NOAA, USDA NRCS, USGS, and U.S. Census open data.'),
    CONTENT_W - 28
  ).slice(0, 4);
  doc.text(srcLines, MX + 14, srcY + 31);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  setText(doc, BRAND.muted);
  doc.text(
    safe(`Queried client-side from open GeoParquet & PMTiles at ${model.coordsText}. Activity covers 1/4 mile (400 m).`),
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
    title: safe(`956maps ${model.template.title}: ${model.placeLabel}`),
    subject: safe(`${model.template.title} - ${model.placeLabel}`),
    author: 'Isaac Corley',
    creator: '956maps'
  });

  renderPage1(doc, model, visuals);
  renderPage2(doc, model);

  return doc.output('blob');
}
