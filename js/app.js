import {
  AREAS,
  DESTINATIONS,
  CATEGORIES,
  STATUS_LABELS,
  DEFAULT_STORE,
  LOGO_PATH,
} from './constants.js';
import {
  loadRecords,
  upsertRecord,
  getPreviousConfirmedTotal,
  findRecord,
  generateId,
} from './storage.js';
import { exportDailyImage } from './export.js';
import { initHistory, renderHistoryList } from './history.js';

let records = loadRecords();
let currentRecord = null;
let newProducts = [];
let reducedProducts = [];
let exceptions = [];
let baselineManual = null;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const els = {
  statusBar: $('#status-bar'),
  form: $('#inventory-form'),
  fieldDate: $('#field-date'),
  fieldStore: $('#field-store'),
  fieldShift: $('#field-shift'),
  fieldCounter: $('#field-counter'),
  fieldReviewer: $('#field-reviewer'),
  fieldBaseline: $('#field-baseline'),
  areaGrid: $('#area-grid'),
  actualTotal: $('#actual-total'),
  systemExpected: $('#system-expected'),
  variance: $('#variance'),
  varianceWrap: $('#variance-wrap'),
  newList: $('#new-products-list'),
  newEmpty: $('#new-empty'),
  reducedList: $('#reduced-products-list'),
  reducedEmpty: $('#reduced-empty'),
  exceptionsCard: $('#exceptions-card'),
  exceptionsDesc: $('#exceptions-desc'),
  exceptionsList: $('#exceptions-list'),
  submitInfo: $('#submit-info'),
  btnSaveDraft: $('#btn-save-draft'),
  btnSubmit: $('#btn-submit'),
  btnConfirm: $('#btn-confirm'),
  historyList: $('#history-list'),
  historyEmpty: $('#history-empty'),
  toast: $('#toast'),
};

function init() {
  setupStore();
  renderAreaGrid();
  setTodayDate();
  bindEvents();
  initHistory({
    getRecords: () => records,
    onOpenRecord: openRecordFromAdmin,
    showToast,
  });
  loadTodayRecord();
}

function setupStore() {
  els.fieldStore.value = DEFAULT_STORE;
  const display = $('#field-store-display');
  if (display) display.value = DEFAULT_STORE;
}

function setTodayDate() {
  els.fieldDate.value = new Date().toISOString().slice(0, 10);
}

function renderAreaGrid() {
  els.areaGrid.innerHTML = '';

  AREAS.forEach(({ key, label }) => {
    const wrap = document.createElement('div');
    wrap.className = 'area-field';
    wrap.innerHTML = `
      <span class="label">${label}</span>
      <input type="number" min="0" step="1" data-area="${key}" value="0" inputmode="numeric" />
    `;
    els.areaGrid.appendChild(wrap);
  });

  const totalWrap = document.createElement('div');
  totalWrap.className = 'area-field total-field';
  totalWrap.innerHTML = `
    <span class="label">总数（自动汇总）</span>
    <input type="number" id="area-total-display" readonly tabindex="-1" value="0" />
  `;
  els.areaGrid.appendChild(totalWrap);
}

function bindEvents() {
  $$('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  });

  [els.fieldDate, els.fieldShift].forEach((el) => {
    el.addEventListener('change', onContextChange);
  });

  els.areaGrid.addEventListener('input', (e) => {
    if (e.target.dataset.area) recalculate();
  });

  els.fieldBaseline.addEventListener('input', () => {
    baselineManual = els.fieldBaseline.value === '' ? null : Number(els.fieldBaseline.value);
    recalculate();
  });

  $('#btn-add-new').addEventListener('click', () => {
    if (isLocked()) return;
    newProducts.push(emptyNewProduct());
    renderNewProducts();
    recalculate();
  });

  $('#btn-add-reduced').addEventListener('click', () => {
    if (isLocked()) return;
    reducedProducts.push(emptyReducedProduct());
    renderReducedProducts();
    recalculate();
  });

  els.btnSaveDraft.addEventListener('click', saveDraft);
  els.btnSubmit.addEventListener('click', submitRecord);
  els.btnConfirm.addEventListener('click', confirmRecord);
  $('#btn-export-daily-png')?.addEventListener('click', exportDailyPng);

  $('#btn-add-exception').addEventListener('click', () => {
    if (isLocked()) return;
    const calc = recalculate();
    exceptions.push(emptyException(calc.variance));
    renderExceptions();
  });

  $$('.stat-card[data-scroll]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.scroll);
      if (target && target.scrollIntoView) {
        try {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch {
          target.scrollIntoView(true);
        }
      }
    });
  });
}

function switchView(view) {
  $$('.nav-tab').forEach((t) => t.classList.toggle('active', t.dataset.view === view));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
  if (view === 'admin') renderHistoryList();
}

function openRecordFromAdmin(record, editReason = null) {
  els.fieldDate.value = record.date;
  els.fieldShift.value = record.shift;
  setupStore();
  switchView('daily');

  if (editReason) {
    const updated = {
      ...record,
      status: 'draft',
      submittedAt: null,
      confirmedAt: null,
      modificationLog: [
        ...(record.modificationLog || []),
        { at: new Date().toISOString(), reason: editReason },
      ],
      updatedAt: new Date().toISOString(),
    };
    records = upsertRecord(records, updated);
    applyRecord(updated);
    showToast('已解锁为草稿，请修改后重新提交');
    return;
  }

  applyRecord(record);
}

function onContextChange() {
  loadTodayRecord();
}

function loadTodayRecord() {
  const date = els.fieldDate.value;
  const store = DEFAULT_STORE;
  const shift = els.fieldShift.value;

  els.fieldStore.value = store;

  if (!date || !shift) {
    resetForm(false);
    return;
  }

  const existing = findRecord(records, date, store, shift);
  if (existing) {
    applyRecord(existing);
  } else {
    resetForm(true);
    autoFillBaseline(date, store);
  }
}

function autoFillBaseline(date, store) {
  const prev = getPreviousConfirmedTotal(records, date, store);
  if (prev !== null) {
    baselineManual = prev;
    els.fieldBaseline.value = prev;
    els.fieldBaseline.placeholder = `自动读取：${prev}（上一日确认库存）`;
  } else {
    baselineManual = null;
    els.fieldBaseline.value = '';
    els.fieldBaseline.placeholder = '无历史记录，请手动填写昨日库存';
  }
  recalculate();
}

function resetForm(keepContext) {
  currentRecord = null;
  newProducts = [];
  reducedProducts = [];
  exceptions = [];
  baselineManual = null;

  if (!keepContext) {
    els.fieldCounter.value = '';
    els.fieldReviewer.value = '';
    els.fieldBaseline.value = '';
  }

  $$('[data-area]').forEach((inp) => { inp.value = '0'; });
  renderNewProducts();
  renderReducedProducts();
  renderExceptions();
  recalculate();
  updateStatusUI('draft');
  setFormLocked(false);
}

function applyRecord(record) {
  currentRecord = record;
  els.fieldCounter.value = record.counter || '';
  els.fieldReviewer.value = record.reviewer || '';
  baselineManual = record.baseline ?? null;
  els.fieldBaseline.value = record.baseline ?? '';

  AREAS.forEach(({ key }) => {
    const inp = $(`[data-area="${key}"]`);
    if (inp) inp.value = record.areas?.[key] ?? 0;
  });

  newProducts = (record.newProducts || []).map((p) => ({ ...p }));
  reducedProducts = (record.reducedProducts || []).map((p) => ({ ...p }));
  exceptions = (record.exceptions || []).map((e) => ({ ...e }));

  renderNewProducts();
  renderReducedProducts();
  recalculate();
  renderExceptions();
  updateStatusUI(record.status, record);
  setFormLocked(record.status === 'confirmed');
}

function getAreas() {
  const areas = {};
  AREAS.forEach(({ key }) => {
    const inp = $(`[data-area="${key}"]`);
    areas[key] = Number(inp?.value) || 0;
  });
  return areas;
}

function sumQty(items) {
  return items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
}

function recalculate() {
  const areas = getAreas();
  const actualTotal = Object.values(areas).reduce((s, v) => s + v, 0);
  const totalDisplay = $('#area-total-display');
  if (totalDisplay) totalDisplay.value = actualTotal;

  const baseline = baselineManual ?? (Number(els.fieldBaseline.value) || 0);
  const added = sumQty(newProducts);
  const reduced = sumQty(reducedProducts);
  const systemExpected = baseline + added - reduced;
  const variance = actualTotal - systemExpected;

  els.actualTotal.textContent = actualTotal;
  els.systemExpected.textContent = systemExpected;
  els.variance.textContent = variance > 0 ? `+${variance}` : String(variance);

  els.varianceWrap.classList.remove('match', 'mismatch');
  els.varianceWrap.classList.add(variance === 0 ? 'match' : 'mismatch');

  const result = { areas, actualTotal, systemExpected, variance, baseline, added, reduced };
  updateExceptionsVisibility(variance);
  updateStatCards(result);
  return result;
}

function updateStatCards(calc) {
  const newCount = newProducts.length;
  const reducedCount = reducedProducts.length;
  const exCount = exceptions.length;
  const variance = calc?.variance ?? 0;

  const set = (idCount, idHint, count, hint) => {
    const elCount = $(idCount);
    const elHint = $(idHint);
    if (elCount) elCount.textContent = `${count} 条`;
    if (elHint) elHint.textContent = hint;
  };

  set('#stat-new-count', '#stat-new-hint', newCount, newCount ? `共 ${sumQty(newProducts)} 件` : '无');
  set('#stat-reduced-count', '#stat-reduced-hint', reducedCount, reducedCount ? `共 ${sumQty(reducedProducts)} 件` : '无');
  set(
    '#stat-exceptions-count',
    '#stat-exceptions-hint',
    variance !== 0 ? exCount : 0,
    variance !== 0 && exCount ? '已记录' : '无',
  );
}

function updateExceptionsVisibility(variance) {
  const hasVariance = variance !== 0;
  els.exceptionsCard.classList.toggle('has-variance', hasVariance);

  const btnAddException = $('#btn-add-exception');
  if (hasVariance) {
    els.exceptionsDesc.textContent = `差异 ${variance > 0 ? '+' : ''}${variance} 件，必须填写异常原因和负责人`;
    els.exceptionsList.classList.remove('hidden');
    btnAddException?.classList.remove('hidden');
    if (exceptions.length === 0 && !isLocked()) {
      exceptions.push(emptyException(variance));
    }
    renderExceptions();
  } else {
    els.exceptionsDesc.textContent = '实盘与系统数量一致，无需填写异常';
    els.exceptionsList.classList.add('hidden');
    btnAddException?.classList.add('hidden');
    if (!isLocked()) exceptions = [];
  }
}

function emptyNewProduct() {
  return { id: generateId(), name: '', brand: '', category: '', source: '', quantity: 1, note: '' };
}

function emptyReducedProduct() {
  return { id: generateId(), name: '', brand: '', category: '', destination: '', quantity: 1, note: '' };
}

function emptyException(variance) {
  return { id: generateId(), reason: '', responsible: '', varianceAmount: variance };
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildProductItemHtml({ index, prefix, locked, fields, item }) {
  const fieldsHtml = fields.map((f) => {
    const cls = f.full ? 'field field-full' : 'field';
    let input = '';
    if (f.type === 'select') {
      const opts = (f.options || []).map((o) => {
        const val = typeof o === 'string' ? o : o.value;
        const lbl = typeof o === 'string' ? o : o.label;
        return `<option value="${esc(val)}" ${item[f.key] === val ? 'selected' : ''}>${esc(lbl)}</option>`;
      }).join('');
      input = `<select data-field="${f.key}" ${locked ? 'disabled' : ''}><option value="">请选择</option>${opts}</select>`;
    } else if (f.type === 'number') {
      input = `<input type="number" data-field="${f.key}" min="1" step="1" value="${item[f.key] || 1}" ${locked ? 'disabled' : ''} />`;
    } else {
      input = `<input type="text" data-field="${f.key}" value="${esc(item[f.key])}" placeholder="${esc(f.placeholder || '')}" ${locked ? 'disabled' : ''} />`;
    }
    return `<label class="${cls}"><span class="label">${f.label}</span>${input}</label>`;
  }).join('');

  return `
    <div class="dynamic-item-header">
      <span class="dynamic-item-index">${prefix} #${index}</span>
      ${locked ? '' : '<button type="button" class="btn btn-danger btn-remove">删除</button>'}
    </div>
    <div class="dynamic-item-grid">${fieldsHtml}</div>
  `;
}

function bindDynamicItem(el, item, onRemove) {
  el.querySelectorAll('[data-field]').forEach((input) => {
    const field = input.dataset.field;
    const handler = () => {
      item[field] = input.type === 'number' ? Number(input.value) : input.value;
      if (field === 'quantity') recalculate();
    };
    input.addEventListener('input', handler);
    input.addEventListener('change', handler);
  });

  const removeBtn = el.querySelector('.btn-remove');
  if (removeBtn) {
    removeBtn.addEventListener('click', onRemove);
  }
}

function renderNewProducts() {
  els.newList.innerHTML = '';
  els.newEmpty.classList.toggle('hidden', newProducts.length > 0);
  const locked = isLocked();

  newProducts.forEach((item, idx) => {
    const el = document.createElement('div');
    el.className = 'dynamic-item';
    el.dataset.id = item.id;
    el.innerHTML = buildProductItemHtml({
      index: idx + 1,
      prefix: '新增',
      locked,
      fields: [
        { key: 'name', label: '商品名称', type: 'text', placeholder: '商品名称' },
        { key: 'brand', label: '品牌', type: 'text', placeholder: '品牌' },
        { key: 'category', label: '品类', type: 'select', options: CATEGORIES },
        { key: 'source', label: '来源', type: 'text', placeholder: '如：采购、调拨入库' },
        { key: 'quantity', label: '数量', type: 'number' },
        { key: 'note', label: '备注', type: 'text', placeholder: '可选', full: true },
      ],
      item,
    });
    bindDynamicItem(el, item, () => {
      newProducts = newProducts.filter((p) => p.id !== item.id);
      renderNewProducts();
      recalculate();
    });
    els.newList.appendChild(el);
  });
}

function renderReducedProducts() {
  els.reducedList.innerHTML = '';
  els.reducedEmpty.classList.toggle('hidden', reducedProducts.length > 0);
  const locked = isLocked();

  reducedProducts.forEach((item, idx) => {
    const el = document.createElement('div');
    el.className = 'dynamic-item';
    el.dataset.id = item.id;
    el.innerHTML = buildProductItemHtml({
      index: idx + 1,
      prefix: '减少',
      locked,
      fields: [
        { key: 'name', label: '商品名称', type: 'text', placeholder: '商品名称' },
        { key: 'brand', label: '品牌', type: 'text', placeholder: '品牌' },
        { key: 'category', label: '品类', type: 'select', options: CATEGORIES },
        { key: 'destination', label: '去向', type: 'select', options: DESTINATIONS.map((d) => d.value) },
        { key: 'quantity', label: '数量', type: 'number' },
        { key: 'note', label: '备注', type: 'text', placeholder: '可选', full: true },
      ],
      item,
    });
    bindDynamicItem(el, item, () => {
      reducedProducts = reducedProducts.filter((p) => p.id !== item.id);
      renderReducedProducts();
      recalculate();
    });
    els.reducedList.appendChild(el);
  });
}

function renderExceptions() {
  els.exceptionsList.innerHTML = '';
  const locked = isLocked();

  exceptions.forEach((ex, idx) => {
    const el = document.createElement('div');
    el.className = 'dynamic-item exception-item';
    el.innerHTML = `
      <span class="exception-badge">异常 #${idx + 1} · 差异 ${ex.varianceAmount > 0 ? '+' : ''}${ex.varianceAmount}</span>
      <div class="dynamic-item-grid">
        <label class="field field-full">
          <span class="label">异常原因 <em style="color:var(--danger)">*</em></span>
          <textarea data-field="reason" placeholder="请说明盘盈/盘亏原因" ${locked ? 'disabled' : ''}>${esc(ex.reason)}</textarea>
        </label>
        <label class="field">
          <span class="label">负责人 <em style="color:var(--danger)">*</em></span>
          <input type="text" data-field="responsible" value="${esc(ex.responsible)}" placeholder="填写负责人" ${locked ? 'disabled' : ''} />
        </label>
      </div>
      ${locked || exceptions.length <= 1 ? '' : '<button type="button" class="btn btn-danger btn-sm btn-remove-ex" style="margin-top:8px">删除此条</button>'}
    `;

    el.querySelector('[data-field="reason"]').addEventListener('input', (e) => { ex.reason = e.target.value; });
    el.querySelector('[data-field="responsible"]').addEventListener('input', (e) => { ex.responsible = e.target.value; });

    const removeEx = el.querySelector('.btn-remove-ex');
    if (removeEx) {
      removeEx.addEventListener('click', () => {
        exceptions = exceptions.filter((e) => e.id !== ex.id);
        renderExceptions();
      });
    }

    els.exceptionsList.appendChild(el);
  });
}

function isLocked() {
  return currentRecord?.status === 'confirmed';
}

function setFormLocked(locked) {
  els.form.classList.toggle('locked', locked);
  const submitted = currentRecord?.status === 'submitted';
  const disableEdit = locked || submitted;

  $$('[data-area]').forEach((inp) => { inp.disabled = disableEdit; });
  els.fieldCounter.disabled = disableEdit;
  els.fieldReviewer.disabled = locked;
  els.fieldBaseline.disabled = disableEdit;
  $('#btn-add-new').disabled = disableEdit;
  $('#btn-add-reduced').disabled = disableEdit;
  $('#btn-add-exception')?.classList.toggle('hidden', disableEdit || !els.exceptionsCard.classList.contains('has-variance'));
  if (disableEdit) $('#btn-add-exception')?.classList.add('hidden');

  els.btnSaveDraft.disabled = locked || submitted;
  els.btnSubmit.disabled = locked || submitted;
  els.btnConfirm.classList.toggle('hidden', !submitted);
}

function updateStatusUI(status, record = null) {
  els.statusBar.className = `status-bar ${status}`;
  els.statusBar.textContent = STATUS_LABELS[status] || '草稿';

  let infoHtml = '<p>填写完成后，由盘点人提交，复核人确认后锁定记录。</p>';
  if (record?.submittedAt) {
    infoHtml += `<p>盘点人 <strong>${esc(record.counter)}</strong> 已于 <span class="time">${formatTime(record.submittedAt)}</span> 提交</p>`;
  }
  if (record?.confirmedAt) {
    infoHtml += `<p>复核人 <strong>${esc(record.reviewer)}</strong> 已于 <span class="time">${formatTime(record.confirmedAt)}</span> 确认锁定</p>`;
  }
  if (record?.modificationLog?.length) {
    const last = record.modificationLog[record.modificationLog.length - 1];
    infoHtml += `<p class="modify-note">最近修改原因：${esc(last.reason)}（${formatTime(last.at)}）</p>`;
  }
  els.submitInfo.innerHTML = infoHtml;

  setFormLocked(status === 'confirmed');
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString('zh-CN', {
    month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

function validateBasic() {
  if (!els.fieldDate.value) return showToast('请选择盘点日期', true);
  if (!els.fieldShift.value) return showToast('请选择班次', true);
  if (!els.fieldCounter.value.trim()) return showToast('请填写盘点人', true);
  if (!els.fieldReviewer.value.trim()) return showToast('请填写复核人', true);
  return true;
}

function validateExceptions(variance) {
  if (variance === 0) return true;
  if (exceptions.length === 0) return showToast('存在差异，请填写异常记录', true);
  for (const ex of exceptions) {
    if (!ex.reason?.trim()) return showToast('请填写异常原因', true);
    if (!ex.responsible?.trim()) return showToast('请填写异常负责人', true);
  }
  return true;
}

function buildRecord(status) {
  const calc = recalculate();
  return {
    id: currentRecord?.id || generateId(),
    date: els.fieldDate.value,
    store: DEFAULT_STORE,
    shift: els.fieldShift.value,
    counter: els.fieldCounter.value.trim(),
    reviewer: els.fieldReviewer.value.trim(),
    areas: calc.areas,
    actualTotal: calc.actualTotal,
    baseline: calc.baseline,
    systemExpected: calc.systemExpected,
    variance: calc.variance,
    newProducts: newProducts.map((p) => ({ ...p })),
    reducedProducts: reducedProducts.map((p) => ({ ...p })),
    exceptions: calc.variance !== 0 ? exceptions.map((e) => ({ ...e, varianceAmount: calc.variance })) : [],
    status,
    submittedAt: currentRecord?.submittedAt || null,
    confirmedAt: currentRecord?.confirmedAt || null,
    modificationLog: currentRecord?.modificationLog || [],
    updatedAt: new Date().toISOString(),
  };
}

function saveDraft() {
  if (!validateBasic()) return;
  const record = buildRecord('draft');
  records = upsertRecord(records, record);
  currentRecord = record;
  updateStatusUI('draft', record);
  renderHistoryList();
  showToast('草稿已保存');
}

function submitRecord() {
  if (!validateBasic()) return;
  const calc = recalculate();
  if (!validateExceptions(calc.variance)) return;

  if (!confirm(`确认提交盘点？\n实盘 ${calc.actualTotal} · 系统应有 ${calc.systemExpected} · 差异 ${calc.variance}`)) {
    return;
  }

  const record = buildRecord('submitted');
  record.submittedAt = new Date().toISOString();
  records = upsertRecord(records, record);
  currentRecord = record;
  updateStatusUI('submitted', record);
  renderHistoryList();
  showToast('盘点已提交，等待复核人确认');
}

function confirmRecord() {
  if (!currentRecord || currentRecord.status !== 'submitted') {
    return showToast('请先由盘点人提交', true);
  }

  const reviewerName = els.fieldReviewer.value.trim();
  if (!reviewerName) return showToast('请填写复核人姓名', true);

  if (!confirm(`复核人 ${reviewerName} 确认锁定此盘点记录？锁定后不可修改。`)) {
    return;
  }

  const record = {
    ...buildRecord('confirmed'),
    status: 'confirmed',
    confirmedAt: new Date().toISOString(),
    reviewer: reviewerName,
    submittedAt: currentRecord.submittedAt,
  };
  records = upsertRecord(records, record);
  currentRecord = record;
  applyRecord(record);
  renderHistoryList();
  showToast('已确认锁定');
}

function showToast(msg, isError = false) {
  els.toast.textContent = msg;
  els.toast.className = `toast show ${isError ? 'error' : 'success'}`;
  setTimeout(() => { els.toast.className = 'toast'; }, 2800);
  return false;
}

async function exportDailyPng() {
  if (!els.fieldDate.value || !els.fieldShift.value) {
    showToast('请先填写日期和班次', true);
    return;
  }
  showToast('正在生成长图…');
  const record = buildRecord(currentRecord?.status || 'draft');
  const ok = await exportDailyImage(record, LOGO_PATH);
  showToast(ok ? '长图已导出' : '导出失败', !ok);
}

init();
