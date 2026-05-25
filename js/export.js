import { AREAS, STATUS_LABELS, DEFAULT_STORE } from './constants.js';

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cell(value, type = 'String') {
  const v = type === 'Number' ? Number(value) || 0 : escXml(value);
  return `<Cell><Data ss:Type="${type}">${v}</Data></Cell>`;
}

function dataRow(values) {
  return `<Row>${values.map((v) => cell(v.value, v.type || 'String')).join('')}</Row>`;
}

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

function buildRecordRows(record) {
  const lines = [];
  const r = (vals) => lines.push(dataRow(vals.map((v) => (typeof v === 'object' ? v : { value: v }))));

  r(['字段', '内容']);
  r([{ value: '日期', type: 'String' }, record.date]);
  r(['门店', record.store || DEFAULT_STORE]);
  r(['班次', record.shift]);
  r(['盘点人', record.counter]);
  r(['复核人', record.reviewer]);
  r(['状态', STATUS_LABELS[record.status] || record.status]);
  r(['提交时间', formatTime(record.submittedAt)]);
  r(['复核时间', formatTime(record.confirmedAt)]);
  r(['', '']);

  r(['区域', '实盘数量']);
  AREAS.forEach(({ key, label }) => {
    r([label, { value: record.areas?.[key] ?? 0, type: 'Number' }]);
  });
  r(['总数', { value: record.actualTotal ?? 0, type: 'Number' }]);
  r(['系统应有', { value: record.systemExpected ?? 0, type: 'Number' }]);
  r(['差异', { value: record.variance ?? 0, type: 'Number' }]);
  r(['', '']);

  r(['今日新增商品']);
  r(['商品名称', '品牌', '品类', '来源', '数量', '备注']);
  if (!(record.newProducts || []).length) {
    r(['无']);
  } else {
    record.newProducts.forEach((p) => {
      r([p.name, p.brand, p.category, p.source, { value: p.quantity, type: 'Number' }, p.note]);
    });
  }
  r(['', '']);

  r(['今日减少商品']);
  r(['商品名称', '品牌', '品类', '去向', '数量', '备注']);
  if (!(record.reducedProducts || []).length) {
    r(['无']);
  } else {
    record.reducedProducts.forEach((p) => {
      r([p.name, p.brand, p.category, p.destination, { value: p.quantity, type: 'Number' }, p.note]);
    });
  }
  r(['', '']);

  r(['异常记录']);
  if (!(record.exceptions || []).length) {
    r(['无']);
  } else {
    record.exceptions.forEach((ex, i) => {
      r([`异常${i + 1}`, `原因：${ex.reason}；负责人：${ex.responsible}`]);
    });
  }

  if ((record.modificationLog || []).length) {
    r(['', '']);
    r(['修改记录']);
    record.modificationLog.forEach((m) => {
      r([formatTime(m.at), m.reason]);
    });
  }

  return lines.join('');
}

function buildWorkbook(records) {
  const sheets = records.map((record, i) => {
    const name = `${record.date}_${record.shift}`.replace(/[\\/*?:\[\]]/g, '_').slice(0, 31);
    return `
      <Worksheet ss:Name="${escXml(name || `Sheet${i + 1}`)}">
        <Table>${buildRecordRows(record)}</Table>
      </Worksheet>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  ${sheets}
</Workbook>`;
}

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportRecordsExcel(records, filenamePrefix = '北辰店库存盘点') {
  if (!records.length) return false;
  const xml = buildWorkbook(records);
  const name = records.length === 1
    ? `${filenamePrefix}_${records[0].date}_${records[0].shift}.xls`
    : `${filenamePrefix}_${records[0].date}_导出.xls`;
  downloadBlob('\ufeff' + xml, name, 'application/vnd.ms-excel;charset=utf-8');
  return true;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const chars = String(text).split('');
  let line = '';
  let cy = y;
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = ch;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
  return cy + lineHeight;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const resolved = src.startsWith('http') ? src : new URL(src, window.location.href).href;
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = resolved;
  });
}

export async function exportDailyImage(record, logoPath) {
  const W = 750;
  const PAD = 48;
  const contentW = W - PAD * 2;

  const COLORS = {
    bg: '#F9F6F1',
    surface: '#FCFAF7',
    text: '#2B2118',
    muted: '#8A7A68',
    primary: '#B56A2A',
    border: '#E6DCC9',
    danger: '#A85F2A',
  };

  const sections = [];
  const pushSection = (title, lines) => sections.push({ title, lines });

  pushSection('', ['北辰店库存盘点日报', `${record.date}  ·  ${record.shift}`]);

  const areaLines = AREAS.map(({ key, label }) => `${label}    ${record.areas?.[key] ?? 0}`);
  areaLines.push(`总数    ${record.actualTotal ?? 0}`);
  areaLines.push(`系统应有    ${record.systemExpected ?? 0}`);
  areaLines.push(`差异    ${record.variance ?? 0}`);
  pushSection('各区域实盘', areaLines);

  const newLines = (record.newProducts || []).length
    ? record.newProducts.map((p, i) => `${i + 1}.  ${p.name || '—'}  ·  ${p.brand || '—'}  ·  ${p.category || '—'}  ·  来源 ${p.source || '—'}  ·  ×${p.quantity}${p.note ? '  ·  ' + p.note : ''}`)
    : ['无'];
  pushSection('今日新增商品', newLines);

  const reducedLines = (record.reducedProducts || []).length
    ? record.reducedProducts.map((p, i) => `${i + 1}.  ${p.name || '—'}  ·  ${p.brand || '—'}  ·  ${p.category || '—'}  ·  ${p.destination || '—'}  ·  ×${p.quantity}${p.note ? '  ·  ' + p.note : ''}`)
    : ['无'];
  pushSection('今日减少商品', reducedLines);

  const exLines = (record.exceptions || []).length
    ? record.exceptions.map((ex, i) => `${i + 1}.  ${ex.reason}（负责人：${ex.responsible}）`)
    : ['无'];
  pushSection('异常情况', exLines);

  pushSection('确认信息', [
    `盘点人    ${record.counter || '—'}`,
    `复核人    ${record.reviewer || '—'}`,
    `提交时间    ${formatTime(record.submittedAt) || '—'}`,
    `复核时间    ${formatTime(record.confirmedAt) || '—'}`,
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = 4000;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, 4000);

  let y = PAD + 8;

  try {
    const logo = await loadImage(logoPath);
    const logoW = 150;
    const logoH = (logo.height / logo.width) * logoW;
    ctx.drawImage(logo, (W - logoW) / 2, y, logoW, logoH);
    y += logoH + 36;
  } catch {
    ctx.font = '500 34px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.fillText('VIVINS', W / 2, y + 34);
    y += 52;
  }

  ctx.textAlign = 'center';

  for (const section of sections) {
    if (section.title === '' && section.lines.length >= 2) {
      ctx.font = '500 26px "PingFang SC", sans-serif';
      ctx.fillStyle = COLORS.text;
      ctx.fillText(section.lines[0], W / 2, y + 26);
      y += 38;
      ctx.font = 'italic 18px Georgia, serif';
      ctx.fillStyle = COLORS.muted;
      ctx.fillText(section.lines[1], W / 2, y + 18);
      y += 36;
      ctx.strokeStyle = COLORS.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD + 40, y);
      ctx.lineTo(W - PAD - 40, y);
      ctx.stroke();
      y += 28;
      ctx.textAlign = 'left';
      continue;
    }

    ctx.textAlign = 'left';
    ctx.font = '400 13px "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(section.title.toUpperCase(), PAD, y + 14);
    y += 28;

    for (const line of section.lines) {
      const isKeyNum = line.includes('总数') || line.includes('差异') || line.includes('系统应有');
      const isVariance = line.startsWith('差异') && record.variance !== 0;

      if (isKeyNum) {
        const parts = line.split(/\s{2,}/);
        ctx.font = '400 17px "PingFang SC", sans-serif';
        ctx.fillStyle = COLORS.muted;
        ctx.fillText(parts[0] || line, PAD, y + 18);
        ctx.font = '500 20px "PingFang SC", sans-serif';
        ctx.fillStyle = isVariance ? COLORS.danger : COLORS.primary;
        ctx.textAlign = 'right';
        ctx.fillText(parts[1] ?? '', W - PAD, y + 18);
        ctx.textAlign = 'left';
      } else {
        ctx.font = '400 16px "PingFang SC", sans-serif';
        ctx.fillStyle = COLORS.text;
        y = wrapText(ctx, line, PAD, y + 16, contentW, 28);
        y -= 8;
      }
      y += 32;
    }

    y += 8;
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, y);
    ctx.lineTo(W - PAD, y);
    ctx.stroke();
    y += 24;
  }

  ctx.font = 'italic 13px Georgia, serif';
  ctx.fillStyle = COLORS.muted;
  ctx.textAlign = 'center';
  ctx.fillText('VIVINS · Daily Inventory Check', W / 2, y + 16);
  const finalH = y + 48;

  const out = document.createElement('canvas');
  out.width = W;
  out.height = finalH;
  out.getContext('2d').drawImage(canvas, 0, 0, W, finalH, 0, 0, W, finalH);

  return new Promise((resolve) => {
    out.toBlob((blob) => {
      if (!blob) return resolve(false);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `北辰店盘点日报_${record.date}_${record.shift}.png`;
      a.click();
      URL.revokeObjectURL(url);
      resolve(true);
    }, 'image/png');
  });
}

export function formatTimeExport(iso) {
  return formatTime(iso);
}
