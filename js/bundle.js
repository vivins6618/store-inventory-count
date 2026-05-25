(() => {
  // js/constants.js
  var STORAGE_KEY = "store-inventory-records";
  var DEFAULT_STORE = "北辰店";
  var LOGO_PATH = "vivins-logo.png";
  var AREAS = [
    { key: "A", label: "A区" },
    { key: "B", label: "B区" },
    { key: "C", label: "C区" },
    { key: "E", label: "E区" },
    { key: "D", label: "D区" },
    { key: "shoe", label: "鞋区" },
    { key: "other", label: "其他区" }
  ];
  var DESTINATIONS = [
    { value: "已售", label: "已售" },
    { value: "调出", label: "调出" },
    { value: "送洗", label: "送洗" },
    { value: "送修", label: "送修" },
    { value: "拍摄", label: "拍摄" },
    { value: "客户试背", label: "客户试背" },
    { value: "寄存取回", label: "寄存取回" },
    { value: "其他", label: "其他" }
  ];
  var STATUS_LABELS = {
    draft: "草稿",
    submitted: "已提交，待复核",
    confirmed: "已确认锁定"
  };
  var CATEGORIES = ["手袋", "钱包", "鞋履", "配饰", "服装", "其他"];

  // js/storage.js
  function loadRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }
  function saveRecords(records2) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records2));
  }
  function findRecord(records2, date, store, shift) {
    return records2.find(
      (r) => r.date === date && r.store === store && r.shift === shift
    );
  }
  function upsertRecord(records2, record) {
    const idx = records2.findIndex(
      (r) => r.date === record.date && r.store === record.store && r.shift === record.shift
    );
    if (idx >= 0) {
      records2[idx] = record;
    } else {
      records2.push(record);
    }
    saveRecords(records2);
    return records2;
  }
  function getPreviousConfirmedTotal(records2, date, store) {
    var _a;
    const confirmed = records2.filter((r) => r.store === store && r.status === "confirmed" && r.date < date).sort((a, b) => b.date.localeCompare(a.date));
    if (confirmed.length === 0) return null;
    return (_a = confirmed[0].actualTotal) != null ? _a : sumAreas(confirmed[0].areas);
  }
  function sumAreas(areas) {
    return Object.values(areas || {}).reduce((s, v) => s + (Number(v) || 0), 0);
  }
  function generateId() {
    return "".concat(Date.now(), "-").concat(Math.random().toString(36).slice(2, 8));
  }

  // js/export.js
  function escXml(s) {
    return String(s != null ? s : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function cell(value, type = "String") {
    const v = type === "Number" ? Number(value) || 0 : escXml(value);
    return '<Cell><Data ss:Type="'.concat(type, '">').concat(v, "</Data></Cell>");
  }
  function dataRow(values) {
    return "<Row>".concat(values.map((v) => cell(v.value, v.type || "String")).join(""), "</Row>");
  }
  function formatTime(iso) {
    if (!iso) return "";
    return new Date(iso).toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }
  function buildRecordRows(record) {
    var _a, _b, _c;
    const lines = [];
    const r = (vals) => lines.push(dataRow(vals.map((v) => typeof v === "object" ? v : { value: v })));
    r(["字段", "内容"]);
    r([{ value: "日期", type: "String" }, record.date]);
    r(["门店", record.store || DEFAULT_STORE]);
    r(["班次", record.shift]);
    r(["盘点人", record.counter]);
    r(["复核人", record.reviewer]);
    r(["状态", STATUS_LABELS[record.status] || record.status]);
    r(["提交时间", formatTime(record.submittedAt)]);
    r(["复核时间", formatTime(record.confirmedAt)]);
    r(["", ""]);
    r(["区域", "实盘数量"]);
    AREAS.forEach(({ key, label }) => {
      var _a2, _b2;
      r([label, { value: (_b2 = (_a2 = record.areas) == null ? void 0 : _a2[key]) != null ? _b2 : 0, type: "Number" }]);
    });
    r(["总数", { value: (_a = record.actualTotal) != null ? _a : 0, type: "Number" }]);
    r(["系统应有", { value: (_b = record.systemExpected) != null ? _b : 0, type: "Number" }]);
    r(["差异", { value: (_c = record.variance) != null ? _c : 0, type: "Number" }]);
    r(["", ""]);
    r(["今日新增商品"]);
    r(["商品名称", "品牌", "品类", "来源", "数量", "备注"]);
    if (!(record.newProducts || []).length) {
      r(["无"]);
    } else {
      record.newProducts.forEach((p) => {
        r([p.name, p.brand, p.category, p.source, { value: p.quantity, type: "Number" }, p.note]);
      });
    }
    r(["", ""]);
    r(["今日减少商品"]);
    r(["商品名称", "品牌", "品类", "去向", "数量", "备注"]);
    if (!(record.reducedProducts || []).length) {
      r(["无"]);
    } else {
      record.reducedProducts.forEach((p) => {
        r([p.name, p.brand, p.category, p.destination, { value: p.quantity, type: "Number" }, p.note]);
      });
    }
    r(["", ""]);
    r(["异常记录"]);
    if (!(record.exceptions || []).length) {
      r(["无"]);
    } else {
      record.exceptions.forEach((ex, i) => {
        r(["异常".concat(i + 1), "原因：".concat(ex.reason, "；负责人：").concat(ex.responsible)]);
      });
    }
    if ((record.modificationLog || []).length) {
      r(["", ""]);
      r(["修改记录"]);
      record.modificationLog.forEach((m) => {
        r([formatTime(m.at), m.reason]);
      });
    }
    return lines.join("");
  }
  function buildWorkbook(records2) {
    const sheets = records2.map((record, i) => {
      const name = "".concat(record.date, "_").concat(record.shift).replace(/[\\/*?:\[\]]/g, "_").slice(0, 31);
      return '\n      <Worksheet ss:Name="'.concat(escXml(name || "Sheet".concat(i + 1)), '">\n        <Table>').concat(buildRecordRows(record), "</Table>\n      </Worksheet>");
    }).join("");
    return '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"\n  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n  '.concat(sheets, "\n</Workbook>");
  }
  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
  function exportRecordsExcel(records2, filenamePrefix = "北辰店库存盘点") {
    if (!records2.length) return false;
    const xml = buildWorkbook(records2);
    const name = records2.length === 1 ? "".concat(filenamePrefix, "_").concat(records2[0].date, "_").concat(records2[0].shift, ".xls") : "".concat(filenamePrefix, "_").concat(records2[0].date, "_导出.xls");
    downloadBlob("\uFEFF" + xml, name, "application/vnd.ms-excel;charset=utf-8");
    return true;
  }
  function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const chars = String(text).split("");
    let line = "";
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
      const resolved = src.startsWith("http") ? src : new URL(src, window.location.href).href;
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = resolved;
    });
  }
  async function exportDailyImage(record, logoPath) {
    var _a, _b, _c, _d;
    const W = 750;
    const PAD = 48;
    const contentW = W - PAD * 2;
    const COLORS = {
      bg: "#F9F6F1",
      surface: "#FCFAF7",
      text: "#2B2118",
      muted: "#8A7A68",
      primary: "#B56A2A",
      border: "#E6DCC9",
      danger: "#A85F2A"
    };
    const sections = [];
    const pushSection = (title, lines) => sections.push({ title, lines });
    pushSection("", ["北辰店库存盘点日报", "".concat(record.date, "  ·  ").concat(record.shift)]);
    const areaLines = AREAS.map(({ key, label }) => {
      var _a2, _b2;
      return "".concat(label, "    ").concat((_b2 = (_a2 = record.areas) == null ? void 0 : _a2[key]) != null ? _b2 : 0);
    });
    areaLines.push("总数    ".concat((_a = record.actualTotal) != null ? _a : 0));
    areaLines.push("系统应有    ".concat((_b = record.systemExpected) != null ? _b : 0));
    areaLines.push("差异    ".concat((_c = record.variance) != null ? _c : 0));
    pushSection("各区域实盘", areaLines);
    const newLines = (record.newProducts || []).length ? record.newProducts.map((p, i) => "".concat(i + 1, ".  ").concat(p.name || "—", "  ·  ").concat(p.brand || "—", "  ·  ").concat(p.category || "—", "  ·  来源 ").concat(p.source || "—", "  ·  ×").concat(p.quantity).concat(p.note ? "  ·  " + p.note : "")) : ["无"];
    pushSection("今日新增商品", newLines);
    const reducedLines = (record.reducedProducts || []).length ? record.reducedProducts.map((p, i) => "".concat(i + 1, ".  ").concat(p.name || "—", "  ·  ").concat(p.brand || "—", "  ·  ").concat(p.category || "—", "  ·  ").concat(p.destination || "—", "  ·  ×").concat(p.quantity).concat(p.note ? "  ·  " + p.note : "")) : ["无"];
    pushSection("今日减少商品", reducedLines);
    const exLines = (record.exceptions || []).length ? record.exceptions.map((ex, i) => "".concat(i + 1, ".  ").concat(ex.reason, "（负责人：").concat(ex.responsible, "）")) : ["无"];
    pushSection("异常情况", exLines);
    pushSection("确认信息", [
      "盘点人    ".concat(record.counter || "—"),
      "复核人    ".concat(record.reviewer || "—"),
      "提交时间    ".concat(formatTime(record.submittedAt) || "—"),
      "复核时间    ".concat(formatTime(record.confirmedAt) || "—")
    ]);
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = 4e3;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, W, 4e3);
    let y = PAD + 8;
    try {
      const logo = await loadImage(logoPath);
      const logoW = 150;
      const logoH = logo.height / logo.width * logoW;
      ctx.drawImage(logo, (W - logoW) / 2, y, logoW, logoH);
      y += logoH + 36;
    } catch (e) {
      ctx.font = '500 34px Georgia, "Times New Roman", serif';
      ctx.textAlign = "center";
      ctx.fillStyle = COLORS.text;
      ctx.fillText("VIVINS", W / 2, y + 34);
      y += 52;
    }
    ctx.textAlign = "center";
    for (const section of sections) {
      if (section.title === "" && section.lines.length >= 2) {
        ctx.font = '500 26px "PingFang SC", sans-serif';
        ctx.fillStyle = COLORS.text;
        ctx.fillText(section.lines[0], W / 2, y + 26);
        y += 38;
        ctx.font = "italic 18px Georgia, serif";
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
        ctx.textAlign = "left";
        continue;
      }
      ctx.textAlign = "left";
      ctx.font = '400 13px "PingFang SC", sans-serif';
      ctx.fillStyle = COLORS.muted;
      ctx.fillText(section.title.toUpperCase(), PAD, y + 14);
      y += 28;
      for (const line of section.lines) {
        const isKeyNum = line.includes("总数") || line.includes("差异") || line.includes("系统应有");
        const isVariance = line.startsWith("差异") && record.variance !== 0;
        if (isKeyNum) {
          const parts = line.split(/\s{2,}/);
          ctx.font = '400 17px "PingFang SC", sans-serif';
          ctx.fillStyle = COLORS.muted;
          ctx.fillText(parts[0] || line, PAD, y + 18);
          ctx.font = '500 20px "PingFang SC", sans-serif';
          ctx.fillStyle = isVariance ? COLORS.danger : COLORS.primary;
          ctx.textAlign = "right";
          ctx.fillText((_d = parts[1]) != null ? _d : "", W - PAD, y + 18);
          ctx.textAlign = "left";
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
    ctx.font = "italic 13px Georgia, serif";
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = "center";
    ctx.fillText("VIVINS · Daily Inventory Check", W / 2, y + 16);
    const finalH = y + 48;
    const out = document.createElement("canvas");
    out.width = W;
    out.height = finalH;
    out.getContext("2d").drawImage(canvas, 0, 0, W, finalH, 0, 0, W, finalH);
    return new Promise((resolve) => {
      out.toBlob((blob) => {
        if (!blob) return resolve(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "北辰店盘点日报_".concat(record.date, "_").concat(record.shift, ".png");
        a.click();
        URL.revokeObjectURL(url);
        resolve(true);
      }, "image/png");
    });
  }
  function formatTimeExport(iso) {
    return formatTime(iso);
  }

  // js/history.js
  var getRecords = () => [];
  var onOpenRecord = () => {
  };
  var showToastFn = () => {
  };
  var $ = (sel) => document.querySelector(sel);
  var selectedRecord = null;
  function initHistory(deps) {
    var _a, _b, _c, _d, _e, _f, _g;
    getRecords = deps.getRecords;
    onOpenRecord = deps.onOpenRecord;
    showToastFn = deps.showToast;
    (_a = $("#btn-filter-search")) == null ? void 0 : _a.addEventListener("click", renderHistoryList);
    (_b = $("#btn-filter-reset")) == null ? void 0 : _b.addEventListener("click", resetFilters);
    (_c = $("#btn-close-detail")) == null ? void 0 : _c.addEventListener("click", closeDetail);
    (_d = $("#btn-detail-excel")) == null ? void 0 : _d.addEventListener("click", exportDetailExcel);
    (_e = $("#btn-detail-png")) == null ? void 0 : _e.addEventListener("click", exportDetailPng);
    (_f = $("#btn-detail-open")) == null ? void 0 : _f.addEventListener("click", openDetailInDaily);
    (_g = $("#btn-request-edit")) == null ? void 0 : _g.addEventListener("click", requestEdit);
  }
  function esc(str) {
    return String(str != null ? str : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function resetFilters() {
    const from = $("#history-filter-date-from");
    const to = $("#history-filter-date-to");
    const shift = $("#history-filter-shift");
    if (from) from.value = "";
    if (to) to.value = "";
    if (shift) shift.value = "";
    renderHistoryList();
  }
  function getFilteredRecords() {
    var _a, _b, _c;
    const records2 = getRecords();
    const dateFrom = ((_a = $("#history-filter-date-from")) == null ? void 0 : _a.value) || "";
    const dateTo = ((_b = $("#history-filter-date-to")) == null ? void 0 : _b.value) || "";
    const shift = ((_c = $("#history-filter-shift")) == null ? void 0 : _c.value) || "";
    return records2.filter((r) => (r.store || DEFAULT_STORE) === DEFAULT_STORE).filter((r) => !dateFrom || r.date >= dateFrom).filter((r) => !dateTo || r.date <= dateTo).filter((r) => !shift || r.shift === shift).sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  }
  function renderHistoryList() {
    const list = getFilteredRecords();
    const tbody = $("#history-list");
    const emptyEl = $("#history-empty");
    const tableWrap = $(".history-table-wrap");
    if (!tbody) return;
    tbody.innerHTML = "";
    emptyEl == null ? void 0 : emptyEl.classList.toggle("hidden", list.length > 0);
    tableWrap == null ? void 0 : tableWrap.classList.toggle("hidden", list.length === 0);
    list.forEach((r) => {
      var _a, _b, _c, _d;
      const tr = document.createElement("tr");
      tr.innerHTML = "\n      <td>".concat(esc(r.date), "</td>\n      <td>").concat(esc(r.shift), "</td>\n      <td>").concat(esc(r.counter), "</td>\n      <td>").concat(esc(r.reviewer), '</td>\n      <td class="num">').concat((_a = r.actualTotal) != null ? _a : 0, "</td>\n      <td>").concat(formatTimeExport(r.submittedAt) || "—", '</td>\n      <td class="history-actions">\n        <button type="button" class="link-btn" data-action="detail">查看详情</button>\n        <button type="button" class="link-btn" data-action="excel">导出 Excel</button>\n        <button type="button" class="link-btn" data-action="png">下载长图</button>\n      </td>\n    ');
      (_b = tr.querySelector('[data-action="detail"]')) == null ? void 0 : _b.addEventListener("click", (e) => {
        e.stopPropagation();
        showDetail(r);
      });
      (_c = tr.querySelector('[data-action="excel"]')) == null ? void 0 : _c.addEventListener("click", (e) => {
        e.stopPropagation();
        exportRecordsExcel([r]);
        showToastFn("Excel 已导出");
      });
      (_d = tr.querySelector('[data-action="png"]')) == null ? void 0 : _d.addEventListener("click", async (e) => {
        e.stopPropagation();
        showToastFn("正在生成长图…");
        const ok = await exportDailyImage(r, LOGO_PATH);
        showToastFn(ok ? "长图已导出" : "导出失败", !ok);
      });
      tbody.appendChild(tr);
    });
  }
  function listItemsHtml(items, formatter) {
    if (!(items == null ? void 0 : items.length)) return '<p class="detail-none">无</p>';
    return items.map((item, i) => formatter(item, i)).join("");
  }
  function showDetail(record) {
    var _a, _b, _c;
    selectedRecord = record;
    const panel = $("#history-detail");
    const content = $("#detail-content");
    if (!panel || !content) return;
    const areaRows = AREAS.map(
      ({ key, label }) => {
        var _a2, _b2;
        return "<tr><td>".concat(label, '</td><td class="num">').concat((_b2 = (_a2 = record.areas) == null ? void 0 : _a2[key]) != null ? _b2 : 0, "</td></tr>");
      }
    ).join("");
    const newHtml = listItemsHtml(
      record.newProducts,
      (p, i) => '<div class="detail-row-item">'.concat(i + 1, ". ").concat(esc(p.name), " · ").concat(esc(p.brand), " · ").concat(esc(p.category), " · 来源:").concat(esc(p.source), " · ×").concat(p.quantity).concat(p.note ? " · " + esc(p.note) : "", "</div>")
    );
    const reducedHtml = listItemsHtml(
      record.reducedProducts,
      (p, i) => '<div class="detail-row-item">'.concat(i + 1, ". ").concat(esc(p.name), " · ").concat(esc(p.brand), " · ").concat(esc(p.category), " · ").concat(esc(p.destination), " · ×").concat(p.quantity).concat(p.note ? " · " + esc(p.note) : "", "</div>")
    );
    const exHtml = listItemsHtml(
      record.exceptions,
      (ex, i) => '<div class="detail-row-item">'.concat(i + 1, ". ").concat(esc(ex.reason), "（负责人：").concat(esc(ex.responsible), "）</div>")
    );
    const modHtml = (record.modificationLog || []).length ? record.modificationLog.map(
      (m) => '<div class="detail-row-item">'.concat(formatTimeExport(m.at), " · ").concat(esc(m.reason), "</div>")
    ).join("") : "";
    content.innerHTML = '\n    <div class="detail-meta-grid">\n      <div><span class="detail-label">日期</span>'.concat(esc(record.date), '</div>\n      <div><span class="detail-label">门店</span>').concat(esc(record.store || DEFAULT_STORE), '</div>\n      <div><span class="detail-label">班次</span>').concat(esc(record.shift), '</div>\n      <div><span class="detail-label">状态</span>').concat(STATUS_LABELS[record.status], '</div>\n      <div><span class="detail-label">盘点人</span>').concat(esc(record.counter), '</div>\n      <div><span class="detail-label">复核人</span>').concat(esc(record.reviewer), '</div>\n      <div><span class="detail-label">提交时间</span>').concat(formatTimeExport(record.submittedAt) || "—", '</div>\n      <div><span class="detail-label">复核时间</span>').concat(formatTimeExport(record.confirmedAt) || "—", '</div>\n    </div>\n    <h3 class="detail-section-title">各区域实盘数量</h3>\n    <table class="detail-table"><tbody>').concat(areaRows, '\n      <tr class="highlight-row"><td>总数</td><td class="num">').concat((_a = record.actualTotal) != null ? _a : 0, '</td></tr>\n      <tr><td>系统应有</td><td class="num">').concat((_b = record.systemExpected) != null ? _b : 0, '</td></tr>\n      <tr class="').concat(record.variance !== 0 ? "warn-row" : "", '"><td>差异</td><td class="num">').concat(record.variance > 0 ? "+" : "").concat((_c = record.variance) != null ? _c : 0, '</td></tr>\n    </tbody></table>\n    <h3 class="detail-section-title">今日新增商品</h3>').concat(newHtml, '\n    <h3 class="detail-section-title">今日减少商品</h3>').concat(reducedHtml, '\n    <h3 class="detail-section-title">异常记录</h3>').concat(exHtml, "\n    ").concat(modHtml ? '<h3 class="detail-section-title">修改记录</h3>'.concat(modHtml) : "", "\n  ");
    const btnEdit = $("#btn-request-edit");
    if (btnEdit) {
      btnEdit.classList.toggle("hidden", !(record.status === "submitted" || record.status === "confirmed"));
    }
    panel.classList.remove("hidden");
  }
  function closeDetail() {
    var _a;
    selectedRecord = null;
    (_a = $("#history-detail")) == null ? void 0 : _a.classList.add("hidden");
  }
  function exportDetailExcel() {
    if (!selectedRecord) return;
    exportRecordsExcel([selectedRecord]);
    showToastFn("Excel 已导出");
  }
  async function exportDetailPng() {
    if (!selectedRecord) return;
    showToastFn("正在生成长图…");
    const ok = await exportDailyImage(selectedRecord, LOGO_PATH);
    showToastFn(ok ? "长图已导出" : "导出失败", !ok);
  }
  function openDetailInDaily() {
    if (!selectedRecord) return;
    onOpenRecord(selectedRecord);
  }
  function requestEdit() {
    if (!selectedRecord) return;
    const reason = prompt("请填写修改原因（必填）：");
    if (!(reason == null ? void 0 : reason.trim())) {
      showToastFn("必须填写修改原因", true);
      return;
    }
    onOpenRecord(selectedRecord, reason.trim());
    closeDetail();
  }

  // js/app.js
  var records = loadRecords();
  var currentRecord = null;
  var newProducts = [];
  var reducedProducts = [];
  var exceptions = [];
  var baselineManual = null;
  var $2 = (sel) => document.querySelector(sel);
  var $$ = (sel) => document.querySelectorAll(sel);
  var els = {
    statusBar: $2("#status-bar"),
    form: $2("#inventory-form"),
    fieldDate: $2("#field-date"),
    fieldStore: $2("#field-store"),
    fieldShift: $2("#field-shift"),
    fieldCounter: $2("#field-counter"),
    fieldReviewer: $2("#field-reviewer"),
    fieldBaseline: $2("#field-baseline"),
    areaGrid: $2("#area-grid"),
    actualTotal: $2("#actual-total"),
    systemExpected: $2("#system-expected"),
    variance: $2("#variance"),
    varianceWrap: $2("#variance-wrap"),
    newList: $2("#new-products-list"),
    newEmpty: $2("#new-empty"),
    reducedList: $2("#reduced-products-list"),
    reducedEmpty: $2("#reduced-empty"),
    exceptionsCard: $2("#exceptions-card"),
    exceptionsDesc: $2("#exceptions-desc"),
    exceptionsList: $2("#exceptions-list"),
    submitInfo: $2("#submit-info"),
    btnSaveDraft: $2("#btn-save-draft"),
    btnSubmit: $2("#btn-submit"),
    btnConfirm: $2("#btn-confirm"),
    historyList: $2("#history-list"),
    historyEmpty: $2("#history-empty"),
    toast: $2("#toast")
  };
  function init() {
    setupStore();
    renderAreaGrid();
    setTodayDate();
    bindEvents();
    initHistory({
      getRecords: () => records,
      onOpenRecord: openRecordFromAdmin,
      showToast
    });
    loadTodayRecord();
  }
  function setupStore() {
    els.fieldStore.value = DEFAULT_STORE;
    const display = $2("#field-store-display");
    if (display) display.value = DEFAULT_STORE;
  }
  function setTodayDate() {
    els.fieldDate.value = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  }
  function renderAreaGrid() {
    els.areaGrid.innerHTML = "";
    AREAS.forEach(({ key, label }) => {
      const wrap = document.createElement("div");
      wrap.className = "area-field";
      wrap.innerHTML = '\n      <span class="label">'.concat(label, '</span>\n      <input type="number" min="0" step="1" data-area="').concat(key, '" value="0" inputmode="numeric" />\n    ');
      els.areaGrid.appendChild(wrap);
    });
    const totalWrap = document.createElement("div");
    totalWrap.className = "area-field total-field";
    totalWrap.innerHTML = '\n    <span class="label">总数（自动汇总）</span>\n    <input type="number" id="area-total-display" readonly tabindex="-1" value="0" />\n  ';
    els.areaGrid.appendChild(totalWrap);
  }
  function bindEvents() {
    var _a;
    $$(".nav-tab").forEach((tab) => {
      tab.addEventListener("click", () => switchView(tab.dataset.view));
    });
    [els.fieldDate, els.fieldShift].forEach((el) => {
      el.addEventListener("change", onContextChange);
    });
    els.areaGrid.addEventListener("input", (e) => {
      if (e.target.dataset.area) recalculate();
    });
    els.fieldBaseline.addEventListener("input", () => {
      baselineManual = els.fieldBaseline.value === "" ? null : Number(els.fieldBaseline.value);
      recalculate();
    });
    $2("#btn-add-new").addEventListener("click", () => {
      if (isLocked()) return;
      newProducts.push(emptyNewProduct());
      renderNewProducts();
      recalculate();
    });
    $2("#btn-add-reduced").addEventListener("click", () => {
      if (isLocked()) return;
      reducedProducts.push(emptyReducedProduct());
      renderReducedProducts();
      recalculate();
    });
    els.btnSaveDraft.addEventListener("click", saveDraft);
    els.btnSubmit.addEventListener("click", submitRecord);
    els.btnConfirm.addEventListener("click", confirmRecord);
    (_a = $2("#btn-export-daily-png")) == null ? void 0 : _a.addEventListener("click", exportDailyPng);
    $2("#btn-add-exception").addEventListener("click", () => {
      if (isLocked()) return;
      const calc = recalculate();
      exceptions.push(emptyException(calc.variance));
      renderExceptions();
    });
    $$(".stat-card[data-scroll]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = document.getElementById(btn.dataset.scroll);
        if (target && target.scrollIntoView) {
          try {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
          } catch (e) {
            target.scrollIntoView(true);
          }
        }
      });
    });
  }
  function switchView(view) {
    $$(".nav-tab").forEach((t) => t.classList.toggle("active", t.dataset.view === view));
    $$(".view").forEach((v) => v.classList.toggle("active", v.id === "view-".concat(view)));
    if (view === "admin") renderHistoryList();
  }
  function openRecordFromAdmin(record, editReason = null) {
    els.fieldDate.value = record.date;
    els.fieldShift.value = record.shift;
    setupStore();
    switchView("daily");
    if (editReason) {
      const updated = {
        ...record,
        status: "draft",
        submittedAt: null,
        confirmedAt: null,
        modificationLog: [
          ...record.modificationLog || [],
          { at: (/* @__PURE__ */ new Date()).toISOString(), reason: editReason }
        ],
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      records = upsertRecord(records, updated);
      applyRecord(updated);
      showToast("已解锁为草稿，请修改后重新提交");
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
      els.fieldBaseline.placeholder = "自动读取：".concat(prev, "（上一日确认库存）");
    } else {
      baselineManual = null;
      els.fieldBaseline.value = "";
      els.fieldBaseline.placeholder = "无历史记录，请手动填写昨日库存";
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
      els.fieldCounter.value = "";
      els.fieldReviewer.value = "";
      els.fieldBaseline.value = "";
    }
    $$("[data-area]").forEach((inp) => {
      inp.value = "0";
    });
    renderNewProducts();
    renderReducedProducts();
    renderExceptions();
    recalculate();
    updateStatusUI("draft");
    setFormLocked(false);
  }
  function applyRecord(record) {
    var _a, _b;
    currentRecord = record;
    els.fieldCounter.value = record.counter || "";
    els.fieldReviewer.value = record.reviewer || "";
    baselineManual = (_a = record.baseline) != null ? _a : null;
    els.fieldBaseline.value = (_b = record.baseline) != null ? _b : "";
    AREAS.forEach(({ key }) => {
      var _a2, _b2;
      const inp = $2('[data-area="'.concat(key, '"]'));
      if (inp) inp.value = (_b2 = (_a2 = record.areas) == null ? void 0 : _a2[key]) != null ? _b2 : 0;
    });
    newProducts = (record.newProducts || []).map((p) => ({ ...p }));
    reducedProducts = (record.reducedProducts || []).map((p) => ({ ...p }));
    exceptions = (record.exceptions || []).map((e) => ({ ...e }));
    renderNewProducts();
    renderReducedProducts();
    recalculate();
    renderExceptions();
    updateStatusUI(record.status, record);
    setFormLocked(record.status === "confirmed");
  }
  function getAreas() {
    const areas = {};
    AREAS.forEach(({ key }) => {
      const inp = $2('[data-area="'.concat(key, '"]'));
      areas[key] = Number(inp == null ? void 0 : inp.value) || 0;
    });
    return areas;
  }
  function sumQty(items) {
    return items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
  }
  function recalculate() {
    const areas = getAreas();
    const actualTotal = Object.values(areas).reduce((s, v) => s + v, 0);
    const totalDisplay = $2("#area-total-display");
    if (totalDisplay) totalDisplay.value = actualTotal;
    const baseline = baselineManual != null ? baselineManual : Number(els.fieldBaseline.value) || 0;
    const added = sumQty(newProducts);
    const reduced = sumQty(reducedProducts);
    const systemExpected = baseline + added - reduced;
    const variance = actualTotal - systemExpected;
    els.actualTotal.textContent = actualTotal;
    els.systemExpected.textContent = systemExpected;
    els.variance.textContent = variance > 0 ? "+".concat(variance) : String(variance);
    els.varianceWrap.classList.remove("match", "mismatch");
    els.varianceWrap.classList.add(variance === 0 ? "match" : "mismatch");
    const result = { areas, actualTotal, systemExpected, variance, baseline, added, reduced };
    updateExceptionsVisibility(variance);
    updateStatCards(result);
    return result;
  }
  function updateStatCards(calc) {
    var _a;
    const newCount = newProducts.length;
    const reducedCount = reducedProducts.length;
    const exCount = exceptions.length;
    const variance = (_a = calc == null ? void 0 : calc.variance) != null ? _a : 0;
    const set = (idCount, idHint, count, hint) => {
      const elCount = $2(idCount);
      const elHint = $2(idHint);
      if (elCount) elCount.textContent = "".concat(count, " 条");
      if (elHint) elHint.textContent = hint;
    };
    set("#stat-new-count", "#stat-new-hint", newCount, newCount ? "共 ".concat(sumQty(newProducts), " 件") : "无");
    set("#stat-reduced-count", "#stat-reduced-hint", reducedCount, reducedCount ? "共 ".concat(sumQty(reducedProducts), " 件") : "无");
    set(
      "#stat-exceptions-count",
      "#stat-exceptions-hint",
      variance !== 0 ? exCount : 0,
      variance !== 0 && exCount ? "已记录" : "无"
    );
  }
  function updateExceptionsVisibility(variance) {
    const hasVariance = variance !== 0;
    els.exceptionsCard.classList.toggle("has-variance", hasVariance);
    const btnAddException = $2("#btn-add-exception");
    if (hasVariance) {
      els.exceptionsDesc.textContent = "差异 ".concat(variance > 0 ? "+" : "").concat(variance, " 件，必须填写异常原因和负责人");
      els.exceptionsList.classList.remove("hidden");
      btnAddException == null ? void 0 : btnAddException.classList.remove("hidden");
      if (exceptions.length === 0 && !isLocked()) {
        exceptions.push(emptyException(variance));
      }
      renderExceptions();
    } else {
      els.exceptionsDesc.textContent = "实盘与系统数量一致，无需填写异常";
      els.exceptionsList.classList.add("hidden");
      btnAddException == null ? void 0 : btnAddException.classList.add("hidden");
      if (!isLocked()) exceptions = [];
    }
  }
  function emptyNewProduct() {
    return { id: generateId(), name: "", brand: "", category: "", source: "", quantity: 1, note: "" };
  }
  function emptyReducedProduct() {
    return { id: generateId(), name: "", brand: "", category: "", destination: "", quantity: 1, note: "" };
  }
  function emptyException(variance) {
    return { id: generateId(), reason: "", responsible: "", varianceAmount: variance };
  }
  function esc2(str) {
    return String(str != null ? str : "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function buildProductItemHtml({ index, prefix, locked, fields, item }) {
    const fieldsHtml = fields.map((f) => {
      const cls = f.full ? "field field-full" : "field";
      let input = "";
      if (f.type === "select") {
        const opts = (f.options || []).map((o) => {
          const val = typeof o === "string" ? o : o.value;
          const lbl = typeof o === "string" ? o : o.label;
          return '<option value="'.concat(esc2(val), '" ').concat(item[f.key] === val ? "selected" : "", ">").concat(esc2(lbl), "</option>");
        }).join("");
        input = '<select data-field="'.concat(f.key, '" ').concat(locked ? "disabled" : "", '><option value="">请选择</option>').concat(opts, "</select>");
      } else if (f.type === "number") {
        input = '<input type="number" data-field="'.concat(f.key, '" min="1" step="1" value="').concat(item[f.key] || 1, '" ').concat(locked ? "disabled" : "", " />");
      } else {
        input = '<input type="text" data-field="'.concat(f.key, '" value="').concat(esc2(item[f.key]), '" placeholder="').concat(esc2(f.placeholder || ""), '" ').concat(locked ? "disabled" : "", " />");
      }
      return '<label class="'.concat(cls, '"><span class="label">').concat(f.label, "</span>").concat(input, "</label>");
    }).join("");
    return '\n    <div class="dynamic-item-header">\n      <span class="dynamic-item-index">'.concat(prefix, " #").concat(index, "</span>\n      ").concat(locked ? "" : '<button type="button" class="btn btn-danger btn-remove">删除</button>', '\n    </div>\n    <div class="dynamic-item-grid">').concat(fieldsHtml, "</div>\n  ");
  }
  function bindDynamicItem(el, item, onRemove) {
    el.querySelectorAll("[data-field]").forEach((input) => {
      const field = input.dataset.field;
      const handler = () => {
        item[field] = input.type === "number" ? Number(input.value) : input.value;
        if (field === "quantity") recalculate();
      };
      input.addEventListener("input", handler);
      input.addEventListener("change", handler);
    });
    const removeBtn = el.querySelector(".btn-remove");
    if (removeBtn) {
      removeBtn.addEventListener("click", onRemove);
    }
  }
  function renderNewProducts() {
    els.newList.innerHTML = "";
    els.newEmpty.classList.toggle("hidden", newProducts.length > 0);
    const locked = isLocked();
    newProducts.forEach((item, idx) => {
      const el = document.createElement("div");
      el.className = "dynamic-item";
      el.dataset.id = item.id;
      el.innerHTML = buildProductItemHtml({
        index: idx + 1,
        prefix: "新增",
        locked,
        fields: [
          { key: "name", label: "商品名称", type: "text", placeholder: "商品名称" },
          { key: "brand", label: "品牌", type: "text", placeholder: "品牌" },
          { key: "category", label: "品类", type: "select", options: CATEGORIES },
          { key: "source", label: "来源", type: "text", placeholder: "如：采购、调拨入库" },
          { key: "quantity", label: "数量", type: "number" },
          { key: "note", label: "备注", type: "text", placeholder: "可选", full: true }
        ],
        item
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
    els.reducedList.innerHTML = "";
    els.reducedEmpty.classList.toggle("hidden", reducedProducts.length > 0);
    const locked = isLocked();
    reducedProducts.forEach((item, idx) => {
      const el = document.createElement("div");
      el.className = "dynamic-item";
      el.dataset.id = item.id;
      el.innerHTML = buildProductItemHtml({
        index: idx + 1,
        prefix: "减少",
        locked,
        fields: [
          { key: "name", label: "商品名称", type: "text", placeholder: "商品名称" },
          { key: "brand", label: "品牌", type: "text", placeholder: "品牌" },
          { key: "category", label: "品类", type: "select", options: CATEGORIES },
          { key: "destination", label: "去向", type: "select", options: DESTINATIONS.map((d) => d.value) },
          { key: "quantity", label: "数量", type: "number" },
          { key: "note", label: "备注", type: "text", placeholder: "可选", full: true }
        ],
        item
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
    els.exceptionsList.innerHTML = "";
    const locked = isLocked();
    exceptions.forEach((ex, idx) => {
      const el = document.createElement("div");
      el.className = "dynamic-item exception-item";
      el.innerHTML = '\n      <span class="exception-badge">异常 #'.concat(idx + 1, " · 差异 ").concat(ex.varianceAmount > 0 ? "+" : "").concat(ex.varianceAmount, '</span>\n      <div class="dynamic-item-grid">\n        <label class="field field-full">\n          <span class="label">异常原因 <em style="color:var(--danger)">*</em></span>\n          <textarea data-field="reason" placeholder="请说明盘盈/盘亏原因" ').concat(locked ? "disabled" : "", ">").concat(esc2(ex.reason), '</textarea>\n        </label>\n        <label class="field">\n          <span class="label">负责人 <em style="color:var(--danger)">*</em></span>\n          <input type="text" data-field="responsible" value="').concat(esc2(ex.responsible), '" placeholder="填写负责人" ').concat(locked ? "disabled" : "", " />\n        </label>\n      </div>\n      ").concat(locked || exceptions.length <= 1 ? "" : '<button type="button" class="btn btn-danger btn-sm btn-remove-ex" style="margin-top:8px">删除此条</button>', "\n    ");
      el.querySelector('[data-field="reason"]').addEventListener("input", (e) => {
        ex.reason = e.target.value;
      });
      el.querySelector('[data-field="responsible"]').addEventListener("input", (e) => {
        ex.responsible = e.target.value;
      });
      const removeEx = el.querySelector(".btn-remove-ex");
      if (removeEx) {
        removeEx.addEventListener("click", () => {
          exceptions = exceptions.filter((e) => e.id !== ex.id);
          renderExceptions();
        });
      }
      els.exceptionsList.appendChild(el);
    });
  }
  function isLocked() {
    return (currentRecord == null ? void 0 : currentRecord.status) === "confirmed";
  }
  function setFormLocked(locked) {
    var _a, _b;
    els.form.classList.toggle("locked", locked);
    const submitted = (currentRecord == null ? void 0 : currentRecord.status) === "submitted";
    const disableEdit = locked || submitted;
    $$("[data-area]").forEach((inp) => {
      inp.disabled = disableEdit;
    });
    els.fieldCounter.disabled = disableEdit;
    els.fieldReviewer.disabled = locked;
    els.fieldBaseline.disabled = disableEdit;
    $2("#btn-add-new").disabled = disableEdit;
    $2("#btn-add-reduced").disabled = disableEdit;
    (_a = $2("#btn-add-exception")) == null ? void 0 : _a.classList.toggle("hidden", disableEdit || !els.exceptionsCard.classList.contains("has-variance"));
    if (disableEdit) (_b = $2("#btn-add-exception")) == null ? void 0 : _b.classList.add("hidden");
    els.btnSaveDraft.disabled = locked || submitted;
    els.btnSubmit.disabled = locked || submitted;
    els.btnConfirm.classList.toggle("hidden", !submitted);
  }
  function updateStatusUI(status, record = null) {
    var _a;
    els.statusBar.className = "status-bar ".concat(status);
    els.statusBar.textContent = STATUS_LABELS[status] || "草稿";
    let infoHtml = "<p>填写完成后，由盘点人提交，复核人确认后锁定记录。</p>";
    if (record == null ? void 0 : record.submittedAt) {
      infoHtml += "<p>盘点人 <strong>".concat(esc2(record.counter), '</strong> 已于 <span class="time">').concat(formatTime2(record.submittedAt), "</span> 提交</p>");
    }
    if (record == null ? void 0 : record.confirmedAt) {
      infoHtml += "<p>复核人 <strong>".concat(esc2(record.reviewer), '</strong> 已于 <span class="time">').concat(formatTime2(record.confirmedAt), "</span> 确认锁定</p>");
    }
    if ((_a = record == null ? void 0 : record.modificationLog) == null ? void 0 : _a.length) {
      const last = record.modificationLog[record.modificationLog.length - 1];
      infoHtml += '<p class="modify-note">最近修改原因：'.concat(esc2(last.reason), "（").concat(formatTime2(last.at), "）</p>");
    }
    els.submitInfo.innerHTML = infoHtml;
    setFormLocked(status === "confirmed");
  }
  function formatTime2(iso) {
    const d = new Date(iso);
    return d.toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }
  function validateBasic() {
    if (!els.fieldDate.value) return showToast("请选择盘点日期", true);
    if (!els.fieldShift.value) return showToast("请选择班次", true);
    if (!els.fieldCounter.value.trim()) return showToast("请填写盘点人", true);
    if (!els.fieldReviewer.value.trim()) return showToast("请填写复核人", true);
    return true;
  }
  function validateExceptions(variance) {
    var _a, _b;
    if (variance === 0) return true;
    if (exceptions.length === 0) return showToast("存在差异，请填写异常记录", true);
    for (const ex of exceptions) {
      if (!((_a = ex.reason) == null ? void 0 : _a.trim())) return showToast("请填写异常原因", true);
      if (!((_b = ex.responsible) == null ? void 0 : _b.trim())) return showToast("请填写异常负责人", true);
    }
    return true;
  }
  function buildRecord(status) {
    const calc = recalculate();
    return {
      id: (currentRecord == null ? void 0 : currentRecord.id) || generateId(),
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
      submittedAt: (currentRecord == null ? void 0 : currentRecord.submittedAt) || null,
      confirmedAt: (currentRecord == null ? void 0 : currentRecord.confirmedAt) || null,
      modificationLog: (currentRecord == null ? void 0 : currentRecord.modificationLog) || [],
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  function saveDraft() {
    if (!validateBasic()) return;
    const record = buildRecord("draft");
    records = upsertRecord(records, record);
    currentRecord = record;
    updateStatusUI("draft", record);
    renderHistoryList();
    showToast("草稿已保存");
  }
  function submitRecord() {
    if (!validateBasic()) return;
    const calc = recalculate();
    if (!validateExceptions(calc.variance)) return;
    if (!confirm("确认提交盘点？\n实盘 ".concat(calc.actualTotal, " · 系统应有 ").concat(calc.systemExpected, " · 差异 ").concat(calc.variance))) {
      return;
    }
    const record = buildRecord("submitted");
    record.submittedAt = (/* @__PURE__ */ new Date()).toISOString();
    records = upsertRecord(records, record);
    currentRecord = record;
    updateStatusUI("submitted", record);
    renderHistoryList();
    showToast("盘点已提交，等待复核人确认");
  }
  function confirmRecord() {
    if (!currentRecord || currentRecord.status !== "submitted") {
      return showToast("请先由盘点人提交", true);
    }
    const reviewerName = els.fieldReviewer.value.trim();
    if (!reviewerName) return showToast("请填写复核人姓名", true);
    if (!confirm("复核人 ".concat(reviewerName, " 确认锁定此盘点记录？锁定后不可修改。"))) {
      return;
    }
    const record = {
      ...buildRecord("confirmed"),
      status: "confirmed",
      confirmedAt: (/* @__PURE__ */ new Date()).toISOString(),
      reviewer: reviewerName,
      submittedAt: currentRecord.submittedAt
    };
    records = upsertRecord(records, record);
    currentRecord = record;
    applyRecord(record);
    renderHistoryList();
    showToast("已确认锁定");
  }
  function showToast(msg, isError = false) {
    els.toast.textContent = msg;
    els.toast.className = "toast show ".concat(isError ? "error" : "success");
    setTimeout(() => {
      els.toast.className = "toast";
    }, 2800);
    return false;
  }
  async function exportDailyPng() {
    if (!els.fieldDate.value || !els.fieldShift.value) {
      showToast("请先填写日期和班次", true);
      return;
    }
    showToast("正在生成长图…");
    const record = buildRecord((currentRecord == null ? void 0 : currentRecord.status) || "draft");
    const ok = await exportDailyImage(record, LOGO_PATH);
    showToast(ok ? "长图已导出" : "导出失败", !ok);
  }
  init();
})();
