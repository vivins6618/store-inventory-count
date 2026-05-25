import {
  AREAS,
  STATUS_LABELS,
  DEFAULT_STORE,
  LOGO_PATH,
} from './constants.js';
import { exportRecordsExcel, exportDailyImage, formatTimeExport } from './export.js';

let getRecords = () => [];
let onOpenRecord = () => {};
let showToastFn = () => {};

const $ = (sel) => document.querySelector(sel);

let selectedRecord = null;

export function initHistory(deps) {
  getRecords = deps.getRecords;
  onOpenRecord = deps.onOpenRecord;
  showToastFn = deps.showToast;

  $('#btn-filter-search')?.addEventListener('click', renderHistoryList);
  $('#btn-filter-reset')?.addEventListener('click', resetFilters);
  $('#btn-close-detail')?.addEventListener('click', closeDetail);
  $('#btn-detail-excel')?.addEventListener('click', exportDetailExcel);
  $('#btn-detail-png')?.addEventListener('click', exportDetailPng);
  $('#btn-detail-open')?.addEventListener('click', openDetailInDaily);
  $('#btn-request-edit')?.addEventListener('click', requestEdit);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resetFilters() {
  const from = $('#history-filter-date-from');
  const to = $('#history-filter-date-to');
  const shift = $('#history-filter-shift');
  if (from) from.value = '';
  if (to) to.value = '';
  if (shift) shift.value = '';
  renderHistoryList();
}

function getFilteredRecords() {
  const records = getRecords();
  const dateFrom = $('#history-filter-date-from')?.value || '';
  const dateTo = $('#history-filter-date-to')?.value || '';
  const shift = $('#history-filter-shift')?.value || '';

  return records
    .filter((r) => (r.store || DEFAULT_STORE) === DEFAULT_STORE)
    .filter((r) => !dateFrom || r.date >= dateFrom)
    .filter((r) => !dateTo || r.date <= dateTo)
    .filter((r) => !shift || r.shift === shift)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function renderHistoryList() {
  const list = getFilteredRecords();
  const tbody = $('#history-list');
  const emptyEl = $('#history-empty');
  const tableWrap = $('.history-table-wrap');
  if (!tbody) return;

  tbody.innerHTML = '';
  emptyEl?.classList.toggle('hidden', list.length > 0);
  tableWrap?.classList.toggle('hidden', list.length === 0);

  list.forEach((r) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${esc(r.date)}</td>
      <td>${esc(r.shift)}</td>
      <td>${esc(r.counter)}</td>
      <td>${esc(r.reviewer)}</td>
      <td class="num">${r.actualTotal ?? 0}</td>
      <td>${formatTimeExport(r.submittedAt) || '—'}</td>
      <td class="history-actions">
        <button type="button" class="link-btn" data-action="detail">查看详情</button>
        <button type="button" class="link-btn" data-action="excel">导出 Excel</button>
        <button type="button" class="link-btn" data-action="png">下载长图</button>
      </td>
    `;

    tr.querySelector('[data-action="detail"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      showDetail(r);
    });
    tr.querySelector('[data-action="excel"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      exportRecordsExcel([r]);
      showToastFn('Excel 已导出');
    });
    tr.querySelector('[data-action="png"]')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      showToastFn('正在生成长图…');
      const ok = await exportDailyImage(r, LOGO_PATH);
      showToastFn(ok ? '长图已导出' : '导出失败', !ok);
    });

    tbody.appendChild(tr);
  });
}

function listItemsHtml(items, formatter) {
  if (!items?.length) return '<p class="detail-none">无</p>';
  return items.map((item, i) => formatter(item, i)).join('');
}

function showDetail(record) {
  selectedRecord = record;
  const panel = $('#history-detail');
  const content = $('#detail-content');
  if (!panel || !content) return;

  const areaRows = AREAS.map(({ key, label }) =>
    `<tr><td>${label}</td><td class="num">${record.areas?.[key] ?? 0}</td></tr>`
  ).join('');

  const newHtml = listItemsHtml(record.newProducts, (p, i) =>
    `<div class="detail-row-item">${i + 1}. ${esc(p.name)} · ${esc(p.brand)} · ${esc(p.category)} · 来源:${esc(p.source)} · ×${p.quantity}${p.note ? ' · ' + esc(p.note) : ''}</div>`
  );

  const reducedHtml = listItemsHtml(record.reducedProducts, (p, i) =>
    `<div class="detail-row-item">${i + 1}. ${esc(p.name)} · ${esc(p.brand)} · ${esc(p.category)} · ${esc(p.destination)} · ×${p.quantity}${p.note ? ' · ' + esc(p.note) : ''}</div>`
  );

  const exHtml = listItemsHtml(record.exceptions, (ex, i) =>
    `<div class="detail-row-item">${i + 1}. ${esc(ex.reason)}（负责人：${esc(ex.responsible)}）</div>`
  );

  const modHtml = (record.modificationLog || []).length
    ? record.modificationLog.map((m) =>
      `<div class="detail-row-item">${formatTimeExport(m.at)} · ${esc(m.reason)}</div>`
    ).join('')
    : '';

  content.innerHTML = `
    <div class="detail-meta-grid">
      <div><span class="detail-label">日期</span>${esc(record.date)}</div>
      <div><span class="detail-label">门店</span>${esc(record.store || DEFAULT_STORE)}</div>
      <div><span class="detail-label">班次</span>${esc(record.shift)}</div>
      <div><span class="detail-label">状态</span>${STATUS_LABELS[record.status]}</div>
      <div><span class="detail-label">盘点人</span>${esc(record.counter)}</div>
      <div><span class="detail-label">复核人</span>${esc(record.reviewer)}</div>
      <div><span class="detail-label">提交时间</span>${formatTimeExport(record.submittedAt) || '—'}</div>
      <div><span class="detail-label">复核时间</span>${formatTimeExport(record.confirmedAt) || '—'}</div>
    </div>
    <h3 class="detail-section-title">各区域实盘数量</h3>
    <table class="detail-table"><tbody>${areaRows}
      <tr class="highlight-row"><td>总数</td><td class="num">${record.actualTotal ?? 0}</td></tr>
      <tr><td>系统应有</td><td class="num">${record.systemExpected ?? 0}</td></tr>
      <tr class="${record.variance !== 0 ? 'warn-row' : ''}"><td>差异</td><td class="num">${record.variance > 0 ? '+' : ''}${record.variance ?? 0}</td></tr>
    </tbody></table>
    <h3 class="detail-section-title">今日新增商品</h3>${newHtml}
    <h3 class="detail-section-title">今日减少商品</h3>${reducedHtml}
    <h3 class="detail-section-title">异常记录</h3>${exHtml}
    ${modHtml ? `<h3 class="detail-section-title">修改记录</h3>${modHtml}` : ''}
  `;

  const btnEdit = $('#btn-request-edit');
  if (btnEdit) {
    btnEdit.classList.toggle('hidden', !(record.status === 'submitted' || record.status === 'confirmed'));
  }

  panel.classList.remove('hidden');
}

function closeDetail() {
  selectedRecord = null;
  $('#history-detail')?.classList.add('hidden');
}

function exportDetailExcel() {
  if (!selectedRecord) return;
  exportRecordsExcel([selectedRecord]);
  showToastFn('Excel 已导出');
}

async function exportDetailPng() {
  if (!selectedRecord) return;
  showToastFn('正在生成长图…');
  const ok = await exportDailyImage(selectedRecord, LOGO_PATH);
  showToastFn(ok ? '长图已导出' : '导出失败', !ok);
}

function openDetailInDaily() {
  if (!selectedRecord) return;
  onOpenRecord(selectedRecord);
}

function requestEdit() {
  if (!selectedRecord) return;
  const reason = prompt('请填写修改原因（必填）：');
  if (!reason?.trim()) {
    showToastFn('必须填写修改原因', true);
    return;
  }
  onOpenRecord(selectedRecord, reason.trim());
  closeDetail();
}
