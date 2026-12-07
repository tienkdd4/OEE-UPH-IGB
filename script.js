// ==================== [BẮT ĐẦU KHUNG JS 1: BẢO VỆ AN TOÀN TUYỆT ĐỐI] ====================
var API_URL = "https://script.google.com/macros/s/AKfycbxHh_bHeeRWwIELbaw87a-LNcNK778H2MwLQ7VrTKpqKcrUd2MsYlHM6qocjGNzkwnccw/exec"; // <-- DÁN LINK WEB APP GOOGLE APPS SCRIPT CỦA BẠN VÀO ĐÂY
var ADMIN_PASS = "1234";
var CACHE_STORAGE_KEY = "oee_dashboard_cache_v1";

var rawData = new Array();
var adminData = new Array();
var codeNGData = new Array();
var codeDTData = new Array();
var feedbackData = new Array();
var oeeChartInstance = null;
var lossChartInstance = null;
var uphChartInstance = null;
var countdown = 30;
var isEditingAdmin = false;
var isAdminUnlocked = false;
var editingRecordMode = false;
var lastDataSnapshot = "";

var DEMO_ADMIN = Array.of(
  { Process: "Punching (Lumbar)", CycleTime_Sec: 12, TargetOEE: 85, TargetUPH: 300 },
  { Process: "AC Welding (Lumbar)", CycleTime_Sec: 34.2, TargetOEE: 85, TargetUPH: 105 }
);
var DEMO_CODE_NG = Array.of(
  { Code: "A1", Name: "Sự cố thiết bị", Cause: "Cảm biến lệch", Action: "Căn chỉnh lại cảm biến" },
  { Code: "A2", Name: "Lỗi khuôn dập Aircell", Cause: "Dao dập cùn", Action: "Mài hoặc thay dao mới" }
);
var DEMO_CODE_DT = Array.of(
  { Code: "PU1", Name: "Dập không đứt" },
  { Code: "AC1", Name: "Aircell sai mặt" }
);
var DEMO_DATA = Array.of(
  { Date: "2026-12-06", Month: 12, Year: 2026, Shift: "CA1", Process: "Punching (Lumbar)", PlanTime_Min: 480, DownTime_Min: 20, TotalQty: 2150, GoodQty: 2100, CycleTime_Sec: 12, TargetOEE: 85, TargetUPH: 300, OEE: "91.30", Availability: "95.83", Performance: "97.60", Quality: "97.67", ActualUPH: "273.9", NgDetails: "A1: 50", DtDetails: "PU1 (20p)", PlanDtDetails: "-", ShiftStart: "06:00|30", ShiftEnd: "14:30", DtHistory: "PU1~09:00~09:20~0", PlanDtHistory: "" }
);
var DEMO_FEEDBACK = Array.of(
  { Timestamp: "06/12/2026 09:15", Process: "Punching (Lumbar)", Sender: "Nguyễn Văn A", Category: "Lỗi máy / Downtime", Content: "Kẹt băng tải đầu ra mất 20 phút xử lý" }
);

var earlyPrefetchPromise = (typeof API_URL !== "undefined" && API_URL) ? fetch(API_URL, { cache: "no-store" }).then(r => r.json()).catch(() => null) : null;

function applyCachedDataInstantly() {
  try {
    const saved = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!saved) return false;
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.r)) return false;
    rawData = parsed.r;
    adminData = parsed.a || new Array();
    codeNGData = parsed.n || new Array();
    codeDTData = parsed.d || new Array();
    feedbackData = parsed.f || new Array();
    lastDataSnapshot = saved;
    populateDropdowns();
    renderAllAdminTables();
    renderFeedbackTable();
    applyFilters();
    return true;
  } catch (e) {
    return false;
  }
}

function manualSync() {
  countdown = 30;
  lastDataSnapshot = "";
  fetchAllData(true);
}

setInterval(() => {
  countdown--;
  if (countdown <= 0) {
    countdown = 30;
    fetchAllData(false);
  } else {
    const statusEl = document.getElementById('syncStatus');
    if (statusEl && !statusEl.innerText.includes('Đang')) {
      statusEl.innerText = isEditingAdmin ? "Đang sửa dữ liệu..." : `Đồng bộ (${countdown}s)`;
    }
  }
}, 1000);

async function fetchAllData(forceRender = false) {
  if (isEditingAdmin) return;
  const statusEl = document.getElementById('syncStatus');
  const hasCache = rawData.length > 0 || applyCachedDataInstantly();
  if (statusEl) {
    statusEl.innerText = hasCache ? "🔄 Cập nhật ngầm..." : "⏳ Đang tải dữ liệu...";
  }

  try {
    let nextRaw = rawData, nextAdmin = adminData, nextNG = codeNGData, nextDT = codeDTData, nextFb = feedbackData;

    if (typeof API_URL === "undefined" || !API_URL) {
      if (nextAdmin.length === 0) nextAdmin = Array.from(DEMO_ADMIN);
      if (nextNG.length === 0) nextNG = Array.from(DEMO_CODE_NG);
      if (nextDT.length === 0) nextDT = Array.from(DEMO_CODE_DT);
      if (nextRaw.length === 0) nextRaw = Array.from(DEMO_DATA);
      if (nextFb.length === 0) nextFb = Array.from(DEMO_FEEDBACK);
    } else {
      let json = null;
      if (earlyPrefetchPromise) {
        json = await earlyPrefetchPromise;
        earlyPrefetchPromise = null;
      }
      if (!json) {
        const res = await fetch(API_URL, { cache: "no-store" });
        json = await res.json();
      }
      if (json && json.status === 'success') {
        nextRaw = json.data || new Array();
        nextAdmin = json.admin || new Array();
        nextNG = json.codeNG || new Array();
        nextDT = json.codeDT || new Array();
        nextFb = json.feedback || new Array();
      }
    }

    const newSnapshot = JSON.stringify({ r: nextRaw, a: nextAdmin, n: nextNG, d: nextDT, f: nextFb });
    try { localStorage.setItem(CACHE_STORAGE_KEY, newSnapshot); } catch (e) {}

    if (!forceRender && newSnapshot === lastDataSnapshot) {
      if (statusEl) statusEl.innerText = `Đồng bộ (${countdown}s)`;
      return;
    }

    lastDataSnapshot = newSnapshot;
    rawData = nextRaw;
    adminData = nextAdmin;
    codeNGData = nextNG;
    codeDT = nextDT;
    feedbackData = nextFb;

    populateDropdowns();
    renderAllAdminTables();
    renderFeedbackTable();
    applyFilters();
    if (statusEl) statusEl.innerText = `Đồng bộ (${countdown}s)`;
  } catch (err) {
    if (statusEl) statusEl.innerText = hasCache ? `Offline (${countdown}s)` : "Lỗi kết nối!";
  }
}
// ==================== [KẾT THÚC KHUNG JS 1] ====================


// ==================== [BẮT ĐẦU KHUNG JS 2: MẬT KHẨU, BỘ LỌC & GIẢI MÃ LỊCH SỬ] ====================
function getSavedAdminPass() {
  return localStorage.getItem('oee_admin_pass') || ADMIN_PASS;
}

function verifyEditPassword() {
  if (isAdminUnlocked) return true;
  const inputPass = prompt("🔒 Nhập mật khẩu quản lý (Mặc định: 1234):");
  if (inputPass === null) return false;
  if (inputPass === getSavedAdminPass()) {
    isAdminUnlocked = true;
    return true;
  }
  alert("❌ Sai mật khẩu! Bạn không có quyền truy cập.");
  return false;
}

function populateDropdowns() {
  const filterSel = document.getElementById('filterProcess');
  const inpSel = document.getElementById('inpProcess') || document.querySelectorAll('#tab-input select').item(1);
  const fbSel = document.getElementById('fbProcess') || document.querySelector('#tab-feedback select');

  if (!Array.isArray(adminData) || adminData.length === 0) {
    adminData = Array.from(DEMO_ADMIN);
  }

  const optionsHtml = adminData.map(item => `<option value="${item.Process}">${item.Process}</option>`).join('');

  if (filterSel) {
    const curF = filterSel.value;
    filterSel.innerHTML = '<option value="ALL">Tất cả công đoạn</option>' + optionsHtml;
    if (curF) filterSel.value = curF;
  }

  if (inpSel) {
    if (!inpSel.id) inpSel.id = 'inpProcess';
    const curI = inpSel.value;
    inpSel.innerHTML = optionsHtml;
    if (curI && adminData.some(x => x.Process === curI)) inpSel.value = curI;
  }

  if (fbSel) {
    const curFb = fbSel.value;
    fbSel.innerHTML = optionsHtml;
    if (curFb && adminData.some(x => x.Process === curFb)) fbSel.value = curFb;
  }
}

function applyFilters() {
  const fProc = document.getElementById('filterProcess').value;
  const fDate = document.getElementById('filterDate').value;
  const fMonth = document.getElementById('filterMonth').value;
  const fYear = document.getElementById('filterYear').value;
  const fShift = document.getElementById('filterShift').value;
  const searchKw = (document.getElementById('searchRecordText')?.value || '').trim().toLowerCase();

  const filtered = rawData.filter(row => {
    let rowDateStr = String(row.Date).substring(0, 10);
    if (fProc !== 'ALL' && row.Process !== fProc) return false;
    if (fShift !== 'ALL' && row.Shift !== fShift) return false;
    if (fDate && rowDateStr !== fDate) return false;
    if (fMonth !== 'ALL' && String(row.Month) !== fMonth) return false;
    if (fYear !== 'ALL' && String(row.Year) !== fYear) return false;
    if (searchKw) {
      const fullStr = `${row.Process} ${row.NgDetails || ''} ${row.DtDetails || ''} ${row.PlanDtDetails || ''}`.toLowerCase();
      if (!fullStr.includes(searchKw)) return false;
    }
    return true;
  });

  renderDashboards(filtered);
  renderRecordsTable(filtered);
  if (typeof analyzeDeepDowntimeAndNg === 'function') analyzeDeepDowntimeAndNg(filtered);
  if (typeof updateProcOeeChartOnly === 'function') updateProcOeeChartOnly();
  if (typeof updateProcUphChartOnly === 'function') updateProcUphChartOnly();
}

function formatDetailText(val) {
  if (!val) return '-';
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) {
    return val.map(x => x.qty !== undefined ? `${x.code}: ${x.qty}` : `${x.code} (${x.mins}p)`).join(', ') || '-';
  }
  return '-';
}

function parseHistoryString(histStr, fallbackDetailStr) {
  if (histStr && String(histStr).trim() !== '') {
    return String(histStr).split('|').map(item => {
      const p = item.trim().split('~');
      if (p.length >= 3) return { code: p.at(0), start: p.at(1), end: p.at(2), breakMin: Number(p.at(3) || 0) };
      return null;
    }).filter(Boolean);
  }
  if (fallbackDetailStr && fallbackDetailStr !== '-') {
    return String(fallbackDetailStr).split(/[,|]/).map(s => {
      const m = s.trim().match(/^([^\(]+)/);
      return m ? { code: m.at(1).trim(), start: '', end: '', breakMin: 0 } : null;
    }).filter(Boolean);
  }
  return new Array();
}

function parseNgString(ngStr) {
  if (!ngStr || ngStr === '-') return new Array();
  return String(ngStr).split(/[,|]/).map(s => {
    const m = s.trim().match(/^([^:]+):\s*(\d+)/);
    return m ? { code: m.at(1).trim(), qty: Number(m.at(2)) } : null;
  }).filter(Boolean);
}
// ==================== [KẾT THÚC KHUNG JS 2] ====================

// ==================== [BẮT ĐẦU KHUNG JS 3A: RESET FORM & NẠP LỊCH SỬ SỬA] ====================
function resetInputFormToNew() {
  editingRecordMode = false;
  const form = document.getElementById('prodForm');
  if (form) form.reset();
  const dateInput = document.getElementById('inpDate');
  if (dateInput) dateInput.valueAsDate = new Date();
  if (document.getElementById('outStartTime')) document.getElementById('outStartTime').value = '06:00';
  if (document.getElementById('outEndTime')) document.getElementById('outEndTime').value = '14:30';
  if (document.getElementById('outBreakMin')) document.getElementById('outBreakMin').value = 30;

  const ngBody = document.getElementById('ngDetailBody');
  if (ngBody) {
    ngBody.innerHTML = '';
    for (let i = 1; i <= 3; i++) {
      const row = ngBody.insertRow();
      row.insertCell().outerHTML = `<td class="row-label">NG${i}</td>`;
      row.insertCell().innerHTML = '<select class="modern-input ng-code"></select>';
      row.insertCell().innerHTML = '<input type="number" min="0" placeholder="0" class="modern-input ng-qty">';
      row.insertCell();
    }
  }
  const dtBody = document.getElementById('dtBody');
  if (dtBody) {
    dtBody.innerHTML = '';
    const r = dtBody.insertRow();
    r.insertCell().innerHTML = '<select class="modern-input dt-code"></select>';
    r.insertCell().innerHTML = '<input type="time" class="modern-input dt-start">';
    r.insertCell().innerHTML = '<input type="time" class="modern-input dt-end">';
    r.insertCell().innerHTML = '<input type="number" min="0" value="0" class="modern-input dt-break">';
    r.insertCell();
  }
  const pdtBody = document.getElementById('planDtBody');
  if (pdtBody) {
    pdtBody.innerHTML = '';
    const r = pdtBody.insertRow();
    r.insertCell().innerHTML = '<select class="modern-input pdt-code"></select>';
    r.insertCell().innerHTML = '<input type="time" class="modern-input pdt-start">';
    r.insertCell().innerHTML = '<input type="time" class="modern-input pdt-end">';
    r.insertCell().innerHTML = '<input type="number" min="0" value="0" class="modern-input pdt-break">';
    r.insertCell();
  }

  updateInputCodeDropdowns();
  const submitBtn = document.getElementById('btnSubmitProd');
  if (submitBtn) {
    submitBtn.innerText = "💾 Lưu & Đồng Bộ Lên Google Sheet";
    submitBtn.style.background = "";
  }
  const cancelBtn = document.getElementById('btnCancelEditProd');
  if (cancelBtn) cancelBtn.style.display = 'none';
}

function openEditInInputTab(r) {
  const dateClean = String(r.Date).substring(0, 10);
  const ngCount = Math.max(0, Number(r.TotalQty) - Number(r.GoodQty));

  document.querySelector('.pill-btn[data-tab="input"]')?.click();
  document.getElementById('inpDate').value = dateClean;
  document.getElementById('inpShift').value = r.Shift;
  document.getElementById('inpProcess').value = r.Process;

  const shiftStartParts = String(r.ShiftStart || '06:00|30').replace(/^'/, '').split('|');
  document.getElementById('outStartTime').value = shiftStartParts.at(0) || '06:00';
  if (document.getElementById('outBreakMin')) {
    document.getElementById('outBreakMin').value = shiftStartParts.at(1) !== undefined ? Number(shiftStartParts.at(1)) : 30;
  }
  document.getElementById('outEndTime').value = String(r.ShiftEnd || '14:30').replace(/^'/, '');
  document.getElementById('inpGoodQty').value = Number(r.GoodQty || 0);
  document.getElementById('inpNgQty').value = ngCount;

  const ngBody = document.getElementById('ngDetailBody');
  ngBody.innerHTML = '';
  const ngList = parseNgString(r.NgDetails);
  const finalNgList = ngList.length > 0 ? ngList : Array.of({ code: '', qty: '' }, { code: '', qty: '' }, { code: '', qty: '' });
  finalNgList.forEach((item, idx) => {
    const row = ngBody.insertRow();
    row.insertCell().outerHTML = `<td class="row-label">NG${idx + 1}</td>`;
    row.insertCell().innerHTML = '<select class="modern-input ng-code"></select>';
    row.insertCell().innerHTML = `<input type="number" min="0" value="${item.qty || ''}" placeholder="0" class="modern-input ng-qty">`;
    const delCell = row.insertCell();
    if (idx > 0) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button'; delBtn.className = 'del-btn'; delBtn.innerText = 'Xóa';
      delBtn.onclick = () => { row.remove(); Array.from(ngBody.rows).forEach((rw, i) => rw.cells.item(0).innerText = `NG${i + 1}`); };
      delCell.appendChild(delBtn);
    }
  });

  const dtBody = document.getElementById('dtBody');
  dtBody.innerHTML = '';
  const dtList = parseHistoryString(r.DtHistory, r.DtDetails);
  const finalDtList = dtList.length > 0 ? dtList : Array.of({ code: '', start: '', end: '', breakMin: 0 });
  finalDtList.forEach((item, idx) => {
    const row = dtBody.insertRow();
    row.insertCell().innerHTML = '<select class="modern-input dt-code"></select>';
    row.insertCell().innerHTML = `<input type="time" value="${item.start || ''}" class="modern-input dt-start">`;
    row.insertCell().innerHTML = `<input type="time" value="${item.end || ''}" class="modern-input dt-end">`;
    row.insertCell().innerHTML = `<input type="number" min="0" value="${item.breakMin || 0}" class="modern-input dt-break">`;
    const delCell = row.insertCell();
    if (idx > 0) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button'; delBtn.className = 'del-btn'; delBtn.innerText = 'Xóa';
      delBtn.onclick = () => row.remove();
      delCell.appendChild(delBtn);
    }
  });

  const pdtBody = document.getElementById('planDtBody');
  pdtBody.innerHTML = '';
  const pdtList = parseHistoryString(r.PlanDtHistory, r.PlanDtDetails);
  const finalPdtList = pdtList.length > 0 ? pdtList : Array.of({ code: '', start: '', end: '', breakMin: 0 });
  finalPdtList.forEach((item, idx) => {
    const row = pdtBody.insertRow();
    row.insertCell().innerHTML = '<select class="modern-input pdt-code"></select>';
    row.insertCell().innerHTML = `<input type="time" value="${item.start || ''}" class="modern-input pdt-start">`;
    row.insertCell().innerHTML = `<input type="time" value="${item.end || ''}" class="modern-input pdt-end">`;
    row.insertCell().innerHTML = `<input type="number" min="0" value="${item.breakMin || 0}" class="modern-input pdt-break">`;
    const delCell = row.insertCell();
    if (idx > 0) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button'; delBtn.className = 'del-btn'; delBtn.innerText = 'Xóa';
      delBtn.onclick = () => row.remove();
      delCell.appendChild(delBtn);
    }
  });

  updateInputCodeDropdowns();
  finalNgList.forEach((item, idx) => { if (item.code && ngBody.rows.item(idx)) ngBody.rows.item(idx).querySelector('.ng-code').value = item.code; });
  finalDtList.forEach((item, idx) => { if (item.code && dtBody.rows.item(idx)) dtBody.rows.item(idx).querySelector('.dt-code').value = item.code; });
  finalPdtList.forEach((item, idx) => { if (item.code && pdtBody.rows.item(idx)) pdtBody.rows.item(idx).querySelector('.pdt-code').value = item.code; });

  editingRecordMode = true;
  const submitBtn = document.getElementById('btnSubmitProd');
  if (submitBtn) {
    submitBtn.innerText = `✏️ Cập Nhật Bản Ghi Đã Sửa (${dateClean} - ${r.Shift} - ${r.Process})`;
    submitBtn.style.background = "linear-gradient(135deg, #d97706, #f59e0b)";
  }
  const cancelBtn = document.getElementById('btnCancelEditProd');
  if (cancelBtn) {
    cancelBtn.style.display = 'inline-block';
    cancelBtn.onclick = () => {
      resetInputFormToNew();
      document.querySelector('.pill-btn[data-tab="records"]')?.click();
    };
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
// ==================== [KẾT THÚC KHUNG JS 3A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 3B: BẢNG DỮ LIỆU ĐÃ NHẬP] ====================
function renderRecordsTable(data) {
  const tbody = document.getElementById('table-records');
  const badge = document.getElementById('recordCountBadge');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (badge) badge.innerText = `Hiển thị: ${data.length} bản ghi`;

  data.slice().reverse().forEach(r => {
    const dateClean = String(r.Date).substring(0, 10);
    const ngCount = Math.max(0, Number(r.TotalQty) - Number(r.GoodQty));
    const isPassOEE = Number(r.OEE) >= Number(r.TargetOEE);
    const row = tbody.insertRow();

    row.insertCell().innerText = dateClean;
    row.insertCell().innerHTML = `<span class="badge-pass" style="background:rgba(14,165,233,0.15); color:#0284c7">${r.Shift}</span>`;
    row.insertCell().innerHTML = `<strong>${r.Process}</strong>`;
    row.insertCell().innerText = r.PlanTime_Min;
    row.insertCell().innerHTML = `<span style="font-weight:700; color:${Number(r.DownTime_Min) > Number(r.PlanTime_Min) ? '#dc2626' : 'inherit'}">${r.DownTime_Min}</span>`;
    row.insertCell().innerHTML = `<span style="color:#059669; font-weight:700">${Number(r.GoodQty).toLocaleString()}</span>`;
    row.insertCell().innerHTML = `<span style="color:#dc2626; font-weight:700">${ngCount.toLocaleString()}</span>`;
    row.insertCell().innerText = formatDetailText(r.NgDetails);
    row.insertCell().innerText = formatDetailText(r.DtDetails);
    row.insertCell().innerText = formatDetailText(r.PlanDtDetails);
    row.insertCell().innerHTML = `<span style="font-weight:700; color:${isPassOEE ? '#059669' : '#dc2626'}">${r.OEE}%</span>`;
    row.insertCell().innerHTML = `<span style="font-weight:700; color:#0284c7">${r.ActualUPH}</span>`;

    const actionCell = row.insertCell();
    actionCell.style.cssText = 'display:flex; gap:6px;';

    const editBtn = document.createElement('button');
    editBtn.type = 'button'; editBtn.className = 'action-chip-btn'; editBtn.innerText = '✏️ Sửa';
    editBtn.onclick = () => { if (verifyEditPassword()) openEditInInputTab(r); };

    const delBtn = document.createElement('button');
    delBtn.type = 'button'; delBtn.className = 'del-btn'; delBtn.innerText = '🗑️';
    delBtn.onclick = async () => {
      if (!verifyEditPassword()) return;
      if (!confirm(`⚠️ Xóa vĩnh viễn bản ghi ngày ${dateClean} - ${r.Shift} (${r.Process})?`)) return;
      const idx = rawData.findIndex(x => String(x.Date).substring(0, 10) === dateClean && x.Shift === r.Shift && x.Process === r.Process);
      if (idx > -1) rawData.splice(idx, 1);
      if (API_URL) {
        const uKey = `${dateClean.replace(/-/g, '')}-${String(r.Process).trim()}-${String(r.Shift).trim()}`.toUpperCase();
        const formBody = new URLSearchParams();
        formBody.append('payload', JSON.stringify({ action: 'deleteProduction', uniqueKey: uKey }));
        await fetch(API_URL, { method: 'POST', mode: 'no-cors', body: formBody });
      }
      lastDataSnapshot = JSON.stringify({ r: rawData, a: adminData, n: codeNGData, d: codeDTData, f: feedbackData });
      try { localStorage.setItem(CACHE_STORAGE_KEY, lastDataSnapshot); } catch (e) {}
      applyFilters();
      alert("🗑️ Đã xóa bản ghi!");
    };

    actionCell.appendChild(editBtn);
    actionCell.appendChild(delBtn);
  });
}
// ==================== [KẾT THÚC KHUNG JS 3B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 4A: PHÂN TÍCH A/P/Q & TRA CỨU KHẮC PHỤC NG] ====================
function calcTargetUphFromOutputAndCT(outputQty, cycleTimeSec) {
  const ct = Number(cycleTimeSec || 0);
  const out = Number(outputQty || 0);
  if (ct <= 0) return 0;
  if (out > 0) {
    const stdHoursByOutput = (out * ct) / 3600;
    return +(out / stdHoursByOutput).toFixed(1);
  }
  return +(3600 / ct).toFixed(1);
}

function calcLossBreakdown(availPct, perfPct, qualPct) {
  const A = Number(availPct) / 100;
  const P = Number(perfPct) / 100;
  const Q = Number(qualPct) / 100;

  const oee = +(A * P * Q * 100).toFixed(1);
  const aLoss = +((1 - A) * 100).toFixed(1);
  const pLoss = +(A * (1 - P) * 100).toFixed(1);
  const qLoss = +(A * P * (1 - Q) * 100).toFixed(1);
  const rawTotal = +(oee + aLoss + pLoss + qLoss).toFixed(1);
  const totalLoss = +(100 - oee).toFixed(1);
  return { oee, aLoss, pLoss, qLoss, totalLoss, rawTotal };
}

function detectDataAnomaly(r, loss) {
  const issues = new Array();
  const fixes = new Array();
  let fixTarget = 'records';

  if (Number(r.DownTime_Min) > Number(r.PlanTime_Min) || loss.aLoss < 0 || loss.aLoss > 100) {
    issues.push(`A Loss bất thường (${loss.aLoss}% | Down ${r.DownTime_Min}p > Plan ${r.PlanTime_Min}p)`);
    fixes.push('Sửa lại giờ bắt đầu/kết thúc ca hoặc giờ dừng máy');
    fixTarget = 'records';
  }
  if (loss.pLoss < 0 || Number(r.Performance) > 100 || Number(r.OEE) > 100) {
    issues.push(`OEE = ${r.OEE}% > 100% / P Loss âm (${loss.pLoss}%)`);
    fixes.push(`Kiểm tra lại Cycle Time (${r.CycleTime_Sec}s) trong Admin hoặc Sản lượng/Thời gian chạy máy`);
    fixTarget = 'admin';
  }
  if (loss.qLoss < 0 || Number(r.GoodQty) > Number(r.TotalQty)) {
    issues.push(`Q Loss âm (${loss.qLoss}%)`);
    fixes.push('Kiểm tra lại SL OK và SL NG');
    fixTarget = 'records';
  }
  if (issues.length === 0 && loss.rawTotal > 100.5) {
    issues.push(`Tổng OEE + A/P/Q Loss = ${loss.rawTotal}% (> 100%)`);
    fixes.push('Kiểm tra lại thông số nhập liệu của ca này');
  }

  return { isAnomaly: issues.length > 0, issueText: issues.join(' | '), fixText: fixes.join(' • '), fixTarget };
}

function buildActionPlan(r, loss) {
  const oee = Number(r.OEE), tOee = Number(r.TargetOEE);
  const isPass = oee >= tOee;
  const gapPct = +(tOee - oee).toFixed(1);
  const planMin = Number(r.PlanTime_Min || 0);
  const downMin = Number(r.DownTime_Min || 0);
  const runMin = Math.max(1, planMin - downMin);
  const runHours = runMin / 60;
  const cycleSec = Number(r.CycleTime_Sec || 10);
  const totalQty = Number(r.TotalQty || 0);
  const goodQty = Number(r.GoodQty || 0);
  const ngQty = Math.max(0, totalQty - goodQty);

  const anomaly = detectDataAnomaly(r, loss);
  const computedTargetUph = calcTargetUphFromOutputAndCT(goodQty, cycleSec);
  const stdOutputByRunTime = cycleSec > 0 ? Math.floor((runMin * 60) / cycleSec) : 0;
  const outputAttainmentPct = stdOutputByRunTime > 0 ? +((goodQty / stdOutputByRunTime) * 100).toFixed(1) : 0;
  const outputShortfall = Math.max(0, stdOutputByRunTime - goodQty);
  const fullCtExtraUph = +(outputShortfall / runHours).toFixed(1);

  const losses = Array.of(
    { key: 'A', val: loss.aLoss, label: 'Do A (Dừng máy)' },
    { key: 'P', val: loss.pLoss, label: 'Do P (Chậm tốc độ)' },
    { key: 'Q', val: loss.qLoss, label: 'Do Q (Hàng lỗi NG)' }
  ).sort((x, y) => y.val - x.val);

  const top = losses.at(0);
  const needMin = Math.min(downMin, Math.ceil((Math.max(0, gapPct) / 100) * planMin));
  const needExtraPcsForTarget = gapPct > 0 ? Math.ceil(((gapPct / 100) * runMin * 60) / cycleSec) : 0;
  const needUphForTarget = +(needExtraPcsForTarget / runHours).toFixed(1);
  const needSaveNg = Math.min(ngQty, Math.ceil((Math.max(0, gapPct) / 100) * totalQty));
  const tasks = new Array();

  if (anomaly.isAnomaly) {
    tasks.push({ priority: '⚠️ Lỗi dữ liệu', factor: 'Bất thường (>100%)', issue: anomaly.issueText, targetCalc: 'Cần hiệu chỉnh lại dữ liệu đầu vào trước khi đánh giá', action: anomaly.fixText });
  }
  if (loss.aLoss > 0) {
    const dtNames = parseHistoryString(r.DtHistory, r.DtDetails).map(d => { const f = codeDTData.find(x => x.Code === d.code); return f ? `${d.code} (${f.Name})` : d.code; }).filter(Boolean).join(', ');
    tasks.push({ priority: top.key === 'A' ? 'Ưu tiên 1 (Chính)' : 'Theo dõi', factor: `A Loss: ${loss.aLoss}%`, issue: `Dừng máy ${downMin}p / ${planMin}p kế hoạch${dtNames ? ' — Lỗi: ' + dtNames : ''}`, targetCalc: needMin > 0 ? `Cần giảm tối thiểu ${needMin} phút dừng máy` : 'Không để phát sinh thêm dừng máy', action: 'Kiểm tra thiết bị/khuôn đầu ca, chuẩn bị sẵn vật tư thay nhanh (SMED) và xử lý dứt điểm lỗi dừng máy lặp lại.' });
  }
  if (loss.pLoss > 0 || outputShortfall > 0) {
    const pTargetText = gapPct > 0
      ? `Để đạt Target OEE (${tOee}%): tăng +${needExtraPcsForTarget.toLocaleString()} pcs (+${needUphForTarget} UPH) | Đạt 100% CT: tăng +${outputShortfall.toLocaleString()} pcs (+${fullCtExtraUph} UPH)`
      : `Đã đạt Target OEE (${tOee}%). Để đạt 100% chuẩn CT: cần tăng thêm +${outputShortfall.toLocaleString()} pcs (+${fullCtExtraUph} UPH)`;
    tasks.push({ priority: top.key === 'P' ? 'Ưu tiên 1 (Chính)' : 'Theo dõi', factor: `P Loss: ${loss.pLoss}%`, issue: `Output thực tế ${goodQty.toLocaleString()} / ${stdOutputByRunTime.toLocaleString()} pcs chuẩn (${runMin}p × 60s ÷ ${cycleSec}s) ➔ Đạt ${outputAttainmentPct}% (Target UPH: ${computedTargetUph})`, targetCalc: pTargetText, action: 'Kiểm tra tốc độ chu kỳ máy (Cycle Time thực tế vs chuẩn), giảm thời gian chờ cấp phôi và thao tác thừa.' });
  }
  if (loss.qLoss > 0 || ngQty > 0) {
    const parsedNgs = parseNgString(r.NgDetails);
    const ngNames = parsedNgs.map(n => { const f = codeNGData.find(x => x.Code === n.code); return f ? `${n.code} (${f.Name}: ${n.qty} pcs)` : `${n.code}: ${n.qty} pcs`; }).join(', ');
    const knownSolutions = parsedNgs.map(n => {
      const f = codeNGData.find(x => String(x.Code).toLowerCase() === String(n.code).toLowerCase());
      if (f && (f.Cause || f.Action)) {
        return `[${n.code}] Nguyên nhân: ${f.Cause || 'Chưa rõ'} ➔ Khắc phục: ${f.Action || 'Kiểm tra theo chuẩn'}`;
      }
      return '';
    }).filter(Boolean);

    const qActionText = knownSolutions.length > 0
      ? knownSolutions.join(' | ')
      : 'Siết chặt kiểm tra mẫu đầu ca (First Piece), hiệu chỉnh thông số nhiệt/lực ép tại công đoạn phát sinh lỗi.';

    tasks.push({ priority: top.key === 'Q' ? 'Ưu tiên 1 (Chính)' : 'Theo dõi', factor: `Q Loss: ${loss.qLoss}%`, issue: `Phát sinh ${ngQty} pcs NG / ${totalQty} tổng SL${ngNames ? ' — Chi tiết: ' + ngNames : ''}`, targetCalc: needSaveNg > 0 ? `Cần giảm ít nhất ${needSaveNg} sản phẩm NG` : 'Duy trì tỷ lệ lỗi < 1%', action: qActionText });
  }

  return {
    isPass, isAnomaly: anomaly.isAnomaly, anomaly, gapPct, top, runMin, cycleSec, goodQty,
    computedTargetUph, stdOutputByRunTime, outputAttainmentPct,
    reason: anomaly.isAnomaly ? `⚠️ Dữ liệu bất thường (${anomaly.issueText})` : (isPass ? 'Đạt mục tiêu' : `Chưa đạt (${top.label} ${top.val}%)`),
    tasks
  };
}
// ==================== [KẾT THÚC KHUNG JS 4A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 4B: POPUP CHI TIẾT & ĐIỀU HƯỚNG] ====================
function openActionPlanModal(r) {
  const modal = document.getElementById('actionPlanModal');
  if (!modal) return;
  const loss = calcLossBreakdown(r.Availability, r.Performance, r.Quality);
  const plan = buildActionPlan(r, loss);
  const dateClean = String(r.Date).substring(0, 10);
  const safeProc = String(r.Process);

  document.getElementById('apModalTitle').innerText = `💡 Kế Hoạch Khắc Phục: ${safeProc} (${dateClean} - ${r.Shift})`;
  document.getElementById('apModalSub').innerText = plan.isPass
    ? `Đã đạt Target OEE (${r.OEE}% / ${r.TargetOEE}%). Output đạt ${plan.outputAttainmentPct}% so với định mức Cycle Time (${plan.cycleSec}s).`
    : `Thiếu hụt ${plan.gapPct}% OEE so với mục tiêu (${r.TargetOEE}%). Nguyên nhân chính: ${plan.top.label} (${plan.top.val}%).`;

  document.getElementById('apModalBody').innerHTML = `
    <div class="ap-summary-grid">
      <div class="ap-stat-card">
        <div class="ap-stat-label">OEE Thực Tế / Target</div>
        <div class="ap-stat-val" style="color:${plan.isPass ? '#059669' : '#dc2626'}">${r.OEE}% <span style="font-size:13px; color:var(--text-sub);">/ ${r.TargetOEE}%</span></div>
      </div>
      <div class="ap-stat-card">
        <div class="ap-stat-label">Output Thực Tế / Chuẩn CT (${plan.cycleSec}s)</div>
        <div class="ap-stat-val" style="color:#0284c7">${plan.goodQty.toLocaleString()} <span style="font-size:12px; color:var(--text-sub);">/ ${plan.stdOutputByRunTime.toLocaleString()} pcs</span></div>
        <div style="font-size:11px; font-weight:700; margin-top:2px; color:${plan.outputAttainmentPct >= 95 ? '#059669' : '#d97706'}">Tỷ lệ đạt: ${plan.outputAttainmentPct}% (${plan.runMin}p chạy)</div>
      </div>
      <div class="ap-stat-card">
        <div class="ap-stat-label">A Loss (Dừng máy)</div>
        <div class="ap-stat-val" style="color:#dc2626">${loss.aLoss}% <span style="font-size:12px; color:var(--text-sub);">(${r.DownTime_Min}p)</span></div>
      </div>
      <div class="ap-stat-card">
        <div class="ap-stat-label">P Loss / Q Loss</div>
        <div class="ap-stat-val" style="color:#d97706">${loss.pLoss}% <span style="font-size:13px; color:#7c3aed;">/ ${loss.qLoss}%</span></div>
      </div>
    </div>
    <div class="ap-section-title">📋 BẢNG PHÂN TÍCH CHI TIẾT & ĐỀ XUẤT VIỆC CẦN LÀM ĐỂ ĐẠT TARGET</div>
    <div class="table-responsive"><table class="modern-table"><thead><tr><th style="width:130px;">Mức độ</th><th style="width:110px;">Yếu tố Loss</th><th>Hiện trạng & Output theo Cycle Time</th><th>Mục tiêu cần cải thiện</th><th>Phương án khắc phục cụ thể</th></tr></thead><tbody id="apTaskTbody"></tbody></table></div>
  `;

  const taskTbody = document.getElementById('apTaskTbody');
  if (plan.tasks.length === 0) {
    const r0 = taskTbody.insertRow();
    const c0 = r0.insertCell(); c0.colSpan = 5; c0.style.cssText = 'text-align:center; font-weight:700; color:#059669;';
    c0.innerText = '✅ Thiết bị vận hành tối ưu, không ghi nhận tổn thất đáng kể!';
  } else {
    plan.tasks.forEach(t => {
      const rw = taskTbody.insertRow();
      rw.insertCell().innerHTML = `<span class="${t.priority.includes('1') || t.priority.includes('Lỗi') ? 'badge-fail' : 'badge-pass'}">${t.priority}</span>`;
      rw.insertCell().innerHTML = `<strong>${t.factor}</strong>`;
      rw.insertCell().innerText = t.issue;
      rw.insertCell().innerHTML = `<span style="color:#0284c7; font-weight:700;">${t.targetCalc}</span>`;
      rw.insertCell().innerText = t.action;
    });
  }

  const summaryForFb = plan.tasks.map(t => `- (${t.factor}) ${t.targetCalc}: ${t.action}`).join('\n');
  const fullFbText = `(Báo cáo khắc phục ${dateClean} - ${r.Shift}) OEE ${r.OEE}% / Target ${r.TargetOEE}%, Output đạt ${plan.outputAttainmentPct}% (${plan.goodQty}/${plan.stdOutputByRunTime} pcs).\n${summaryForFb}`;

  document.getElementById('btnCloseApModal').onclick = () => { modal.style.display = 'none'; };
  modal.onclick = e => { if (e.target === modal) modal.style.display = 'none'; };
  document.getElementById('btnApSendFeedback').onclick = () => { modal.style.display = 'none'; navigateToAction('feedback', safeProc, fullFbText); };
  document.getElementById('btnApViewRecords').onclick = () => { modal.style.display = 'none'; document.getElementById('filterDate').value = dateClean; navigateToAction('records', safeProc); };
  modal.style.display = 'flex';
}

function navigateToAction(tabName, processName, prefillText = '') {
  const btn = document.querySelector(`.pill-btn[data-tab="${tabName}"]`);
  if (btn) btn.click();

  if (tabName === 'oee' || tabName === 'uph' || tabName === 'downtime' || tabName === 'ng' || tabName === 'records') {
    const filterSel = document.getElementById('filterProcess');
    if (filterSel && processName) { filterSel.value = processName; applyFilters(); }
  } else if (tabName === 'feedback') {
    const fbProc = document.getElementById('fbProcess');
    const fbContent = document.getElementById('fbContent');
    if (fbProc && processName) fbProc.value = processName;
    if (fbContent && prefillText) fbContent.value = prefillText;
  } else if (tabName === 'input') {
    const inpProc = document.getElementById('inpProcess');
    if (inpProc && processName) inpProc.value = processName;
  }
}
// ==================== [KẾT THÚC KHUNG JS 4B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 4C: RENDER BẢNG OEE, UPH & THẺ KPI] ====================
function renderDashboards(data) {
  let sumOEE = 0, sumAvail = 0, sumPerf = 0, sumQual = 0, sumTargetOEE = 0;
  let sumUPH = 0, sumTargetUPH = 0, totalGood = 0, totalAll = 0;

  const tbodyOEE = document.getElementById('table-oee');
  const tbodyUPH = document.getElementById('table-uph');
  if (!tbodyOEE || !tbodyUPH) return;
  tbodyOEE.innerHTML = '';
  tbodyUPH.innerHTML = '';

  data.forEach(r => {
    const oee = Number(r.OEE), tOee = Number(r.TargetOEE);
    const uph = Number(r.ActualUPH);
    const loss = calcLossBreakdown(r.Availability, r.Performance, r.Quality);
    const plan = buildActionPlan(r, loss);
    const tUph = plan.computedTargetUph;

    sumOEE += oee; sumAvail += Number(r.Availability); sumPerf += Number(r.Performance); sumQual += Number(r.Quality); sumTargetOEE += tOee;
    sumUPH += uph; sumTargetUPH += tUph; totalGood += Number(r.GoodQty); totalAll += Number(r.TotalQty);

    const dateClean = String(r.Date).substring(0, 10);
    const procName = String(r.Process);

    const trOee = tbodyOEE.insertRow();
    const cDateOee = trOee.insertCell(); cDateOee.className = 'clickable-link'; cDateOee.innerText = dateClean; cDateOee.onclick = () => navigateToAction('records', procName);
    trOee.insertCell().innerText = r.Shift;
    const cProcOee = trOee.insertCell(); cProcOee.innerHTML = `<strong class="clickable-link">${procName}</strong>`; cProcOee.onclick = () => navigateToAction('oee', procName);
    trOee.insertCell().innerText = `${r.PlanTime_Min}p`;
    const cDownOee = trOee.insertCell(); cDownOee.className = 'clickable-link'; cDownOee.innerText = `${r.DownTime_Min}p`; cDownOee.onclick = () => navigateToAction('downtime', procName);
    trOee.insertCell().innerHTML = `<span style="font-weight:800; color:${plan.isPass ? '#059669' : '#dc2626'}">${oee}%</span>`;
    trOee.insertCell().innerHTML = `<span style="color:#dc2626; font-weight:700">${loss.aLoss}%</span>`;
    trOee.insertCell().innerHTML = `<span style="color:#d97706; font-weight:700">${loss.pLoss}%</span>`;
    trOee.insertCell().innerHTML = `<span style="color:#7c3aed; font-weight:700">${loss.qLoss}%</span>`;
    trOee.insertCell().innerText = `${tOee}%`;
    const cStatusOee = trOee.insertCell();
    cStatusOee.innerHTML = `<span class="${plan.isPass && !plan.isAnomaly ? 'badge-pass' : 'badge-fail'} clickable-link">${plan.reason}</span>`;
    cStatusOee.onclick = () => openActionPlanModal(r);

    const oeeBtn = document.createElement('button');
    oeeBtn.type = 'button'; oeeBtn.className = 'action-chip-btn';
    oeeBtn.innerText = plan.isPass && !plan.isAnomaly ? '📊 Chi tiết tối ưu ➔' : `💡 Xem ${plan.tasks.length} việc cần làm ➔`;
    oeeBtn.onclick = () => openActionPlanModal(r);
    trOee.insertCell().appendChild(oeeBtn);

    const isPassUph = uph >= tUph;
    const uphAttainPct = tUph > 0 ? +((uph / tUph) * 100).toFixed(1) : 100;
    const uphDiff = +(uph - tUph).toFixed(1);
    const uphReason = isPassUph
      ? `Đạt Target (+${uphDiff} UPH)`
      : (Number(r.DownTime_Min) > 0 && loss.aLoss >= loss.pLoss
          ? `Chưa đạt (Thiếu ${Math.abs(uphDiff)} UPH | Dừng máy ${r.DownTime_Min}p)`
          : `Chưa đạt (Chậm tốc độ -${Math.abs(uphDiff)} UPH)`);

    const trUph = tbodyUPH.insertRow();
    const cDateUph = trUph.insertCell(); cDateUph.className = 'clickable-link'; cDateUph.innerText = dateClean; cDateUph.onclick = () => navigateToAction('records', procName);
    trUph.insertCell().innerText = r.Shift;
    const cProcUph = trUph.insertCell(); cProcUph.innerHTML = `<strong class="clickable-link">${procName}</strong>`; cProcUph.onclick = () => navigateToAction('uph', procName);
    const cRunUph = trUph.insertCell(); cRunUph.className = 'clickable-link'; cRunUph.innerText = `${plan.runMin}p`; cRunUph.onclick = () => navigateToAction('records', procName);
    trUph.insertCell().innerHTML = `<span style="color:#059669; font-weight:700">${Number(r.GoodQty).toLocaleString()}</span>`;
    trUph.insertCell().innerHTML = `<span style="color:var(--text-sub); font-weight:600">${plan.stdOutputByRunTime.toLocaleString()}</span>`;
    trUph.insertCell().innerHTML = `<span style="font-weight:700; color:${plan.outputAttainmentPct >= 95 ? '#059669' : '#d97706'}">${plan.outputAttainmentPct}%</span>`;
    const cCtUph = trUph.insertCell(); cCtUph.className = 'clickable-link'; cCtUph.innerText = `${r.CycleTime_Sec}s`; cCtUph.onclick = () => navigateToAction('admin', procName);
    trUph.insertCell().innerHTML = `<span style="font-weight:800; color:${isPassUph ? '#059669' : '#dc2626'}">${uph}</span>`;
    trUph.insertCell().innerHTML = `<strong>${tUph}</strong>`;
    const cStatusUph = trUph.insertCell();
    cStatusUph.innerHTML = `<span class="${isPassUph ? 'badge-pass' : 'badge-fail'} clickable-link">${uphReason}</span>`;
    cStatusUph.onclick = () => openActionPlanModal(r);

    const uphBtn = document.createElement('button');
    uphBtn.type = 'button'; uphBtn.className = 'action-chip-btn';
    uphBtn.innerText = isPassUph ? '📊 Xem OEE & Tối ưu ➔' : `⚡ Khắc phục tốc độ (${uphAttainPct}%) ➔`;
    uphBtn.onclick = () => openActionPlanModal(r);
    trUph.insertCell().appendChild(uphBtn);
  });

  const count = data.length || 1;
  const avgOEE = data.length ? (sumOEE / count).toFixed(1) : 0;
  const avgAvail = data.length ? (sumAvail / count).toFixed(1) : 0;
  const avgPerf = data.length ? (sumPerf / count).toFixed(1) : 0;
  const avgQual = data.length ? (sumQual / count).toFixed(1) : 0;
  const avgLoss = data.length ? calcLossBreakdown(avgAvail, avgPerf, avgQual) : { aLoss: 0, pLoss: 0, qLoss: 0, totalLoss: 0 };

  document.getElementById('kpi-oee').innerText = avgOEE + '%';
  document.getElementById('ring-oee').innerText = Math.round(avgOEE) + '%';
  document.getElementById('kpi-oee-target').innerText = 'Target TB: ' + (data.length ? (sumTargetOEE / count).toFixed(1) : 0) + '%';
  document.getElementById('kpi-total-loss').innerText = `Total Loss: ${avgLoss.totalLoss}%`;

  document.getElementById('kpi-avail').innerText = avgAvail + '%';
  document.getElementById('ring-avail').innerText = Math.round(avgAvail) + '%';
  document.getElementById('kpi-aloss').innerText = `A Loss: ${avgLoss.aLoss}%`;

  document.getElementById('kpi-perf').innerText = avgPerf + '%';
  document.getElementById('ring-perf').innerText = Math.round(avgPerf) + '%';
  document.getElementById('kpi-ploss').innerText = `P Loss: ${avgLoss.pLoss}%`;

  document.getElementById('kpi-qual').innerText = avgQual + '%';
  document.getElementById('ring-qual').innerText = Math.round(avgQual) + '%';
  document.getElementById('kpi-qloss').innerText = `Q Loss: ${avgLoss.qLoss}%`;

  const avgUPH = data.length ? (sumUPH / count).toFixed(1) : 0;
  const avgTargetUPH = data.length ? (sumTargetUPH / count).toFixed(1) : 0;
  const uphPercent = avgTargetUPH > 0 ? Math.round((avgUPH / avgTargetUPH) * 100) : 0;

  document.getElementById('kpi-uph').innerText = avgUPH;
  document.getElementById('ring-uph').innerText = uphPercent + '%';
  document.getElementById('kpi-uph-target').innerText = 'Target TB (C/T): ' + avgTargetUPH + ' pcs/h';
  document.getElementById('kpi-good').innerText = totalGood.toLocaleString();
  document.getElementById('kpi-ng').innerText = (totalAll - totalGood).toLocaleString();

  document.querySelectorAll('.kpi-subcard').forEach((card, idx) => {
    card.style.cursor = 'pointer';
    card.onclick = () => { if (idx === 2) navigateToAction('uph', ''); else navigateToAction('records', ''); };
  });

  if (typeof syncKpiDonutsAndNeonAlerts === 'function') syncKpiDonutsAndNeonAlerts();
  updateCharts(data);
}
// ==================== [KẾT THÚC KHUNG JS 4C] ====================
// ==================== [BẮT ĐẦU KHUNG JS 5: CẢNH BÁO DỮ LIỆU BẤT THƯỜNG] ====================
function getNeonStatusColor(actual, target) {
  if (target <= 0 || actual >= target) return '#10b981';
  if (actual >= target * 0.9) return '#f59e0b';
  return '#ef4444';
}

function renderAnomalyAlertBanner(data) {
  const lossPanel = document.getElementById('lossChart')?.closest('.chart-panel');
  if (!lossPanel) return;

  let alertBox = document.getElementById('oeeAnomalyAlertBox');
  if (!alertBox) {
    alertBox = document.createElement('div');
    alertBox.id = 'oeeAnomalyAlertBox';
    lossPanel.insertBefore(alertBox, lossPanel.querySelector('.chart-box'));
  }

  const badRecords = new Array();
  data.forEach(r => {
    const loss = calcLossBreakdown(r.Availability, r.Performance, r.Quality);
    const check = detectDataAnomaly(r, loss);
    if (check.isAnomaly) badRecords.push({ r, check });
  });

  if (badRecords.length === 0) {
    alertBox.style.display = 'none';
    alertBox.innerHTML = '';
    return;
  }

  alertBox.style.cssText = 'display:block; margin-bottom:14px; padding:14px 16px; border-radius:14px; background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.4);';

  const listHtml = badRecords.map((item, idx) => {
    const d = String(item.r.Date).substring(0, 10);
    return `
      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; padding:7px 0; border-top:${idx > 0 ? '1px dashed rgba(239,68,68,0.3)' : 'none'};">
        <div style="font-size:12.5px;">
          <strong style="color:#dc2626;">• ${d} (${item.r.Shift} - ${item.r.Process}):</strong>
          <span>${item.check.issueText}</span>
          <span style="display:block; color:var(--text-sub); font-weight:600;">👉 Cần xử lý: ${item.check.fixText}</span>
        </div>
        <div style="display:flex; gap:6px;">
          <button type="button" class="action-chip-btn btn-fix-rec" data-idx="${idx}">✏️ Sửa bản ghi</button>
          <button type="button" class="pill-reset-btn btn-fix-adm" data-proc="${item.r.Process}">⚙️ Kiểm tra C/T Admin</button>
        </div>
      </div>`;
  }).join('');

  alertBox.innerHTML = `
    <div style="font-size:13.5px; font-weight:800; color:#dc2626; margin-bottom:6px;">
      🚨 PHÁT HIỆN ${badRecords.length} BẢN GHI CÓ DỮ LIỆU BẤT THƯỜNG (OEE > 100% HOẶC LOSS ÂM / TỔNG > 100%)
    </div>
    ${listHtml}
  `;

  alertBox.querySelectorAll('.btn-fix-rec').forEach(btn => {
    btn.onclick = () => {
      const targetRec = badRecords.at(Number(btn.getAttribute('data-idx'))).r;
      if (verifyEditPassword()) openEditInInputTab(targetRec);
    };
  });
  alertBox.querySelectorAll('.btn-fix-adm').forEach(btn => {
    btn.onclick = () => navigateToAction('admin', btn.getAttribute('data-proc'));
  });
}
// ==================== [KẾT THÚC KHUNG JS 5] ====================
// ==================== [BẮT ĐẦU KHUNG JS 6: BIỂU ĐỒ THEO NGÀY] ====================
function updateCharts(data) {
  if (typeof Chart === 'undefined') return;
  renderAnomalyAlertBanner(data);

  const isDark = document.body.classList.contains('dark-mode');
  const textColor = isDark ? '#f1f5f9' : '#334155';
  const axisLineColor = isDark ? 'rgba(241, 245, 249, 0.28)' : 'rgba(24, 26, 51, 0.25)';

  const dailyMap = new Map();
  data.forEach(r => {
    const dayKey = String(r.Date).substring(0, 10);
    if (!dailyMap.has(dayKey)) {
      dailyMap.set(dayKey, { count: 0, oee: 0, targetOee: 0, avail: 0, perf: 0, qual: 0, uph: 0, targetUph: 0 });
    }
    const g = dailyMap.get(dayKey);
    g.count += 1;
    g.oee += Number(r.OEE);
    g.targetOee += Number(r.TargetOEE);
    g.avail += Number(r.Availability);
    g.perf += Number(r.Performance);
    g.qual += Number(r.Quality);
    g.uph += Number(r.ActualUPH);
    g.targetUph += calcTargetUphFromOutputAndCT(r.GoodQty, r.CycleTime_Sec);
  });

  const sortedDays = Array.from(dailyMap.keys()).sort();
  const labels = sortedDays.map(d => {
    const parts = d.split('-');
    return `${Number(parts.at(2))}/${Number(parts.at(1))}`;
  });

  const oeeVals = new Array(), targetOeeVals = new Array();
  const oeeStack = new Array(), aLossStack = new Array(), pLossStack = new Array(), qLossStack = new Array();
  const uphVals = new Array(), targetUphVals = new Array();

  sortedDays.forEach(d => {
    const g = dailyMap.get(d);
    const c = g.count || 1;
    const loss = calcLossBreakdown(g.avail / c, g.perf / c, g.qual / c);
    oeeVals.push(+(g.oee / c).toFixed(1));
    targetOeeVals.push(+(g.targetOee / c).toFixed(1));
    oeeStack.push(loss.oee);
    aLossStack.push(loss.aLoss);
    pLossStack.push(loss.pLoss);
    qLossStack.push(loss.qLoss);
    uphVals.push(+(g.uph / c).toFixed(1));
    targetUphVals.push(+(g.targetUph / c).toFixed(1));
  });

  const padSlots = Math.max(0, 12 - labels.length);
  const displayLabels = labels.concat(new Array(padSlots).fill(''));
  const padNulls = new Array(padSlots).fill(null);

  const oeePointColors = oeeVals.map((v, i) => v > 100 ? '#dc2626' : getNeonStatusColor(v, targetOeeVals.at(i)));
  const uphPointColors = uphVals.map((v, i) => getNeonStatusColor(v, targetUphVals.at(i)));

  const directDataLabelsPlugin = {
    id: 'directDataLabels',
    afterDatasetsDraw(chart) {
      const ctx = chart.ctx;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (chart.config.type === 'bar') {
        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = '#ffffff';
        chart.data.datasets.forEach((ds, dsIdx) => {
          const meta = chart.getDatasetMeta(dsIdx);
          if (meta.hidden) return;
          meta.data.forEach((bar, idx) => {
            const val = ds.data.at(idx);
            if (val !== null && val !== undefined && Math.abs(Number(val)) >= 2.5) {
              ctx.fillText(val + '%', bar.x, (bar.y + bar.base) / 2);
            }
          });
        });
      } else if (chart.config.type === 'line') {
        ctx.font = 'bold 11px sans-serif';
        ctx.fillStyle = textColor;
        const meta = chart.getDatasetMeta(0);
        if (!meta.hidden) {
          const suffix = chart.canvas.id === 'oeeChart' ? '%' : '';
          meta.data.forEach((pt, idx) => {
            const val = chart.data.datasets.at(0).data.at(idx);
            if (val !== null && val !== undefined) ctx.fillText(val + suffix, pt.x, pt.y - 14);
          });
        }
      }
      ctx.restore();
    }
  };

  const neonGlowPlugin = {
    id: 'neonGlow',
    beforeDatasetDraw(chart, args) {
      const ctx = chart.ctx;
      ctx.save();
      ctx.shadowColor = args.index === 0 ? 'rgba(0, 184, 117, 0.45)' : 'rgba(148, 163, 184, 0.25)';
      ctx.shadowBlur = args.index === 0 ? 12 : 4;
    },
    afterDatasetDraw(chart) { chart.ctx.restore(); }
  };

  const lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { top: 26, left: 6, right: 6 } },
    onClick: (e, elements) => {
      if (elements.length > 0) {
        const clickedDate = sortedDays.at(elements.at(0).index);
        if (clickedDate) {
          document.getElementById('filterDate').value = clickedDate;
          navigateToAction('records', '');
        }
      }
    },
    plugins: { legend: { position: 'bottom', labels: { color: textColor, usePointStyle: true, font: { weight: '700' } } } },
    scales: {
      x: { ticks: { color: textColor, font: { size: 11, weight: '700' }, maxRotation: 0 }, grid: { display: false }, border: { display: true, color: axisLineColor, width: 1.5 } },
      y: { beginAtZero: true, ticks: { color: textColor }, grid: { display: false }, border: { display: true, color: axisLineColor, width: 1.5 } }
    }
  };

  if (lossChartInstance) lossChartInstance.destroy();
  lossChartInstance = new Chart(document.getElementById('lossChart'), {
    type: 'bar',
    plugins: Array.of(directDataLabelsPlugin),
    data: {
      labels: displayLabels,
      datasets: Array.of(
        { label: 'OEE Đạt (%)', data: oeeStack.concat(padNulls), backgroundColor: '#00b875', borderRadius: 4, maxBarThickness: 34 },
        { label: 'A Loss (Dừng máy %)', data: aLossStack.concat(padNulls), backgroundColor: '#ef4444', borderRadius: 4, maxBarThickness: 34 },
        { label: 'P Loss (Tốc độ %)', data: pLossStack.concat(padNulls), backgroundColor: '#f97316', borderRadius: 4, maxBarThickness: 34 },
        { label: 'Q Loss (Hàng lỗi %)', data: qLossStack.concat(padNulls), backgroundColor: '#6c63ff', borderRadius: 4, maxBarThickness: 34 }
      )
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onClick: (e, elements) => {
        if (elements.length > 0) {
          const clickedDate = sortedDays.at(elements.at(0).index);
          if (clickedDate) {
            document.getElementById('filterDate').value = clickedDate;
            navigateToAction('records', '');
          }
        }
      },
      plugins: {
        legend: { position: 'bottom', labels: { color: textColor, usePointStyle: true, font: { weight: '700' } } },
        tooltip: { mode: 'index', intersect: false, filter: item => item.raw !== null }
      },
      scales: {
        x: { stacked: true, ticks: { color: textColor, font: { size: 11, weight: '700' }, maxRotation: 0 }, grid: { display: false }, border: { display: true, color: axisLineColor, width: 1.5 } },
        y: { stacked: true, beginAtZero: true, ticks: { color: textColor, callback: v => v + '%' }, grid: { display: false }, border: { display: true, color: axisLineColor, width: 1.5 } }
      }
    }
  });

  if (oeeChartInstance) oeeChartInstance.destroy();
  oeeChartInstance = new Chart(document.getElementById('oeeChart'), {
    type: 'line',
    plugins: Array.of(neonGlowPlugin, directDataLabelsPlugin),
    data: {
      labels: displayLabels,
      datasets: Array.of(
        { label: 'OEE Trung Bình (%)', data: oeeVals.concat(padNulls), borderColor: '#00798c', backgroundColor: 'rgba(0, 121, 140, 0.14)', fill: true, tension: 0.35, borderWidth: 3.5, pointRadius: 6, pointHoverRadius: 9, pointBackgroundColor: oeePointColors, pointBorderColor: '#ffffff', pointBorderWidth: 2 },
        { label: 'Target OEE (%)', data: targetOeeVals.concat(padNulls), borderColor: '#64748b', borderDash: new Array(6, 6), fill: false, borderWidth: 2, pointRadius: 0 }
      )
    },
    options: lineOptions
  });

  if (uphChartInstance) uphChartInstance.destroy();
  uphChartInstance = new Chart(document.getElementById('uphChart'), {
    type: 'line',
    plugins: Array.of(neonGlowPlugin, directDataLabelsPlugin),
    data: {
      labels: displayLabels,
      datasets: Array.of(
        { label: 'UPH Trung Bình', data: uphVals.concat(padNulls), borderColor: '#00b875', backgroundColor: 'rgba(0, 184, 117, 0.14)', fill: true, tension: 0.35, borderWidth: 3.5, pointRadius: 6, pointHoverRadius: 9, pointBackgroundColor: uphPointColors, pointBorderColor: '#ffffff', pointBorderWidth: 2 },
        { label: 'Target UPH', data: targetUphVals.concat(padNulls), borderColor: '#64748b', borderDash: new Array(6, 6), fill: false, borderWidth: 2, pointRadius: 0 }
      )
    },
    options: lineOptions
  });
}
// ==================== [KẾT THÚC KHUNG JS 6] ====================
// ==================== [BẮT ĐẦU KHUNG JS 7: QUẢN LÝ ADMIN 4 CỘT & TÍNH THỜI GIAN 6H -> 6H MAI] ====================
function renderAllAdminTables() {
  const tbProc = document.getElementById('table-admin');
  if (tbProc) {
    tbProc.innerHTML = '';
    adminData.forEach((item, idx) => {
      const tr = tbProc.insertRow();
      tr.insertCell().innerHTML = `<input type="text" value="${item.Process}" class="modern-input ed-p" style="font-weight:700">`;
      tr.insertCell().innerHTML = `<input type="number" step="0.1" value="${item.CycleTime_Sec}" class="modern-input ed-c">`;
      tr.insertCell().innerHTML = `<input type="number" value="${item.TargetUPH}" class="modern-input ed-u">`;
      tr.insertCell().innerHTML = `<input type="number" value="${item.TargetOEE}" class="modern-input ed-o">`;
      tr.insertCell().innerHTML = `<button type="button" class="del-btn">Xóa</button>`;
      tr.querySelector('.ed-p').addEventListener('change', e => { isEditingAdmin = true; adminData.at(idx).Process = e.target.value; populateDropdowns(); });
      tr.querySelector('.ed-c').addEventListener('change', e => { isEditingAdmin = true; adminData.at(idx).CycleTime_Sec = Number(e.target.value); });
      tr.querySelector('.ed-u').addEventListener('change', e => { isEditingAdmin = true; adminData.at(idx).TargetUPH = Number(e.target.value); });
      tr.querySelector('.ed-o').addEventListener('change', e => { isEditingAdmin = true; adminData.at(idx).TargetOEE = Number(e.target.value); });
      tr.querySelector('.del-btn').addEventListener('click', () => { isEditingAdmin = true; adminData.splice(idx, 1); renderAllAdminTables(); populateDropdowns(); });
    });
  }

  const tbNG = document.getElementById('table-admin-ng');
  if (tbNG) {
    tbNG.innerHTML = '';
    codeNGData.forEach((item, idx) => {
      const tr = tbNG.insertRow();
      tr.insertCell().innerHTML = `<input type="text" value="${item.Code || ''}" class="modern-input ed-ngc" style="font-weight:700">`;
      tr.insertCell().innerHTML = `<input type="text" value="${item.Name || ''}" class="modern-input ed-ngn">`;
      tr.insertCell().innerHTML = `<input type="text" value="${item.Cause || ''}" placeholder="Nhập nguyên nhân..." class="modern-input ed-ngcause">`;
      tr.insertCell().innerHTML = `<input type="text" value="${item.Action || ''}" placeholder="Nhập cách khắc phục..." class="modern-input ed-ngact">`;
      tr.insertCell().innerHTML = `<button type="button" class="del-btn">Xóa</button>`;
      tr.querySelector('.ed-ngc').addEventListener('change', e => { isEditingAdmin = true; codeNGData.at(idx).Code = e.target.value.trim(); updateInputCodeDropdowns(); });
      tr.querySelector('.ed-ngn').addEventListener('change', e => { isEditingAdmin = true; codeNGData.at(idx).Name = e.target.value.trim(); updateInputCodeDropdowns(); });
      tr.querySelector('.ed-ngcause').addEventListener('change', e => { isEditingAdmin = true; codeNGData.at(idx).Cause = e.target.value.trim(); });
      tr.querySelector('.ed-ngact').addEventListener('change', e => { isEditingAdmin = true; codeNGData.at(idx).Action = e.target.value.trim(); });
      tr.querySelector('.del-btn').addEventListener('click', () => { isEditingAdmin = true; codeNGData.splice(idx, 1); renderAllAdminTables(); updateInputCodeDropdowns(); });
    });
  }

  const tbDT = document.getElementById('table-admin-dt');
  if (tbDT) {
    tbDT.innerHTML = '';
    codeDTData.forEach((item, idx) => {
      const tr = tbDT.insertRow();
      tr.insertCell().innerHTML = `<input type="text" value="${item.Code}" class="modern-input ed-dtc" style="font-weight:700">`;
      tr.insertCell().innerHTML = `<input type="text" value="${item.Name}" class="modern-input ed-dtn">`;
      tr.insertCell().innerHTML = `<button type="button" class="del-btn">Xóa</button>`;
      tr.querySelector('.ed-dtc').addEventListener('change', e => { isEditingAdmin = true; codeDTData.at(idx).Code = e.target.value; updateInputCodeDropdowns(); });
      tr.querySelector('.ed-dtn').addEventListener('change', e => { isEditingAdmin = true; codeDTData.at(idx).Name = e.target.value; updateInputCodeDropdowns(); });
      tr.querySelector('.del-btn').addEventListener('click', () => { isEditingAdmin = true; codeDTData.splice(idx, 1); renderAllAdminTables(); updateInputCodeDropdowns(); });
    });
  }
  updateInputCodeDropdowns();
}

function updateInputCodeDropdowns() {
  const ngOptions = `<option value="">-- Chọn Code NG --</option>` + codeNGData.map(x => `<option value="${x.Code}">${x.Code} - ${x.Name}</option>`).join('');
  const dtOptions = `<option value="">-- Chọn Code Dừng Máy --</option>` + codeDTData.map(x => `<option value="${x.Code}">${x.Code} - ${x.Name}</option>`).join('');

  document.querySelectorAll('.ng-code').forEach(el => { const val = el.value; el.innerHTML = ngOptions; el.value = val; });
  document.querySelectorAll('.dt-code, .pdt-code').forEach(el => { const val = el.value; el.innerHTML = dtOptions; el.value = val; });
}

function renderFeedbackTable() {
  const tbody = document.getElementById('table-feedback');
  if (!tbody) return;
  tbody.innerHTML = '';
  feedbackData.slice().reverse().forEach(fb => {
    const row = tbody.insertRow();
    row.insertCell().innerHTML = `<span style="font-size:12px; opacity:0.75">${fb.Timestamp}</span>`;
    row.insertCell().innerHTML = `<strong>${fb.Process}</strong>`;
    row.insertCell().innerText = fb.Sender;
    row.insertCell().innerHTML = `<span class="badge-fail" style="background:rgba(14,165,233,0.15); color:#0284c7">${fb.Category}</span>`;
    row.insertCell().innerText = fb.Content;
  });
}

function calcMinutes(startStr, endStr, breakMin = 0) {
  if (!startStr || !endStr) return 0;
  const partsS = startStr.split(':').map(Number);
  const partsE = endStr.split(':').map(Number);
  let diff = (partsE.at(0) * 60 + partsE.at(1)) - (partsS.at(0) * 60 + partsS.at(1));
  if (diff <= 0) diff += 24 * 60;
  return Math.max(0, diff - Number(breakMin || 0));
}
// ==================== [KẾT THÚC KHUNG JS 7] ====================
// ==================== [BẮT ĐẦU KHUNG JS 8: SỰ KIỆN TAB AN TOÀN, BỘ LỌC & KHÓA ADMIN] ====================
document.addEventListener("DOMContentLoaded", function() {
  const dateInput = document.getElementById('inpDate');
  if (dateInput) dateInput.valueAsDate = new Date();

  if (localStorage.getItem('themeMode') === 'dark') {
    document.body.classList.add('dark-mode');
    document.getElementById('btnTheme').innerText = "☀️ Light Mode";
  }

  document.querySelectorAll('.pill-btn[data-tab]').forEach(btn => {
    btn.onclick = function() {
      const tabName = this.getAttribute('data-tab');
      if (tabName === 'admin' && !verifyEditPassword()) return;

      const targetTabEl = document.getElementById('tab-' + tabName);
      if (!targetTabEl) return;

      document.querySelectorAll('.tab-content').forEach(el => el.style.display = 'none');
      document.querySelectorAll('.pill-btn').forEach(el => el.classList.remove('active'));
      targetTabEl.style.display = 'block';
      this.classList.add('active');

      const filterEl = document.getElementById('filterBar');
      if (filterEl) {
        filterEl.style.display = Array.of('oee', 'uph', 'downtime', 'ng', 'records').includes(tabName) ? 'flex' : 'none';
      }
      applyFilters();
    };
  });

  document.getElementById('btnSaveNewPass')?.addEventListener('click', () => {
    const oldInp = document.getElementById('admOldPass');
    const newInp = document.getElementById('admNewPass');
    const cfmInp = document.getElementById('admConfirmPass');
    if (!oldInp || !newInp || !cfmInp) return;
    if (oldInp.value !== getSavedAdminPass()) return alert("❌ Mật khẩu hiện tại không đúng!");
    if (newInp.value.trim().length < 4) return alert("⚠️ Mật khẩu mới phải có ít nhất 4 ký tự!");
    if (newInp.value.trim() !== cfmInp.value.trim()) return alert("❌ Mật khẩu xác nhận không khớp!");
    localStorage.setItem('oee_admin_pass', newInp.value.trim());
    oldInp.value = ''; newInp.value = ''; cfmInp.value = '';
    alert("✅ Đã đổi mật khẩu thành công!");
  });

  document.getElementById('btnTheme').onclick = function() {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    this.innerText = isDark ? "☀️ Light Mode" : "🌙 Dark Mode";
    localStorage.setItem('themeMode', isDark ? 'dark' : 'light');
    applyFilters();
  };
  document.getElementById('btnSyncNow').onclick = () => { isEditingAdmin = false; manualSync(); };

  Array.of('filterYear', 'filterMonth', 'filterDate', 'filterShift', 'filterProcess').forEach(id => {
    document.getElementById(id)?.addEventListener('change', applyFilters);
  });
  document.getElementById('searchRecordText')?.addEventListener('input', applyFilters);
  document.getElementById('btnResetFilter')?.addEventListener('click', () => {
    Array.of('filterProcess', 'filterShift', 'filterMonth', 'filterYear').forEach(id => document.getElementById(id).value = 'ALL');
    const fd = document.getElementById('filterDate');
    if (fd) { fd.value = ''; fd.type = 'text'; }
    if (document.getElementById('searchRecordText')) document.getElementById('searchRecordText').value = '';
    applyFilters();
  });

  document.getElementById('btnExportRecords')?.addEventListener('click', () => {
    if (typeof XLSX === 'undefined') return alert("Chưa nạp thư viện SheetJS!");
    const wb = XLSX.utils.table_to_book(document.getElementById('table-records').parentElement, { sheet: "DuLieuSanXuat" });
    XLSX.writeFile(wb, "Bao_Cao_Du_Lieu_San_Xuat.xlsx");
  });

  function updateTotalNG() {
    let sum = 0;
    document.querySelectorAll('#ngDetailBody .ng-qty').forEach(inp => sum += Number(inp.value || 0));
    const totalNgInp = document.getElementById('inpNgQty');
    if (totalNgInp) totalNgInp.value = sum;
  }
  document.getElementById('ngDetailBody')?.addEventListener('input', e => { if (e.target.classList.contains('ng-qty')) updateTotalNG(); });

  document.getElementById('btnAddNgRow')?.addEventListener('click', () => {
    const tbody = document.getElementById('ngDetailBody');
    const tr = document.createElement('tr');
    tr.innerHTML = `<td class="row-label">NG${tbody.rows.length + 1}</td><td><select class="modern-input ng-code"></select></td><td><input type="number" min="0" placeholder="0" class="modern-input ng-qty"></td><td><button type="button" class="del-btn">Xóa</button></td>`;
    tr.querySelector('.del-btn').addEventListener('click', () => { tr.remove(); Array.from(tbody.rows).forEach((r, i) => r.cells.item(0).innerText = `NG${i + 1}`); updateTotalNG(); });
    tbody.appendChild(tr); updateInputCodeDropdowns();
  });

  document.getElementById('btnAddDtRow')?.addEventListener('click', () => {
    const tbody = document.getElementById('dtBody');
    const tr = document.createElement('tr');
    tr.innerHTML = `<td><select class="modern-input dt-code"></select></td><td><input type="time" class="modern-input dt-start"></td><td><input type="time" class="modern-input dt-end"></td><td><input type="number" min="0" value="0" class="modern-input dt-break"></td><td><button type="button" class="del-btn">Xóa</button></td>`;
    tr.querySelector('.del-btn').addEventListener('click', () => tr.remove());
    tbody.appendChild(tr); updateInputCodeDropdowns();
  });

  document.getElementById('btnAddPlanDtRow')?.addEventListener('click', () => {
    const tbody = document.getElementById('planDtBody');
    const tr = document.createElement('tr');
    tr.innerHTML = `<td><select class="modern-input pdt-code"></select></td><td><input type="time" class="modern-input pdt-start"></td><td><input type="time" class="modern-input pdt-end"></td><td><input type="number" min="0" value="0" class="modern-input pdt-break"></td><td><button type="button" class="del-btn">Xóa</button></td>`;
    tr.querySelector('.del-btn').addEventListener('click', () => tr.remove());
    tbody.appendChild(tr); updateInputCodeDropdowns();
  });

  const shiftTimeMinutes = (tStr, addM) => {
    if (!tStr) return '';
    const p = tStr.split(':').map(Number);
    const total = (p.at(0) * 60 + p.at(1) + addM + 1440) % 1440;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  };

  document.addEventListener('change', e => {
    const target = e.target;
    if (!target || target.type !== 'time') return;
    if (target.id === 'outStartTime') {
      const sEl = document.getElementById('outStartTime'), eEl = document.getElementById('outEndTime');
      if (sEl && eEl && sEl.value) {
        eEl.removeAttribute('min');
        if (!eEl.value) eEl.value = shiftTimeMinutes(sEl.value, 510);
      }
      return;
    }
    const row = target.closest('tr');
    if (!row) return;
    const sInp = row.querySelector('.dt-start, .pdt-start'), eInp = row.querySelector('.dt-end, .pdt-end');
    if (target === sInp && sInp.value && eInp && !eInp.value) eInp.value = shiftTimeMinutes(sInp.value, 15);
  });
// ==================== [KẾT THÚC KHUNG JS 8] ====================
// ==================== [BẮT ĐẦU KHUNG JS 9A: SUBMIT FORM SẢN LƯỢNG & PHẢN HỒI] ====================
  document.getElementById('prodForm')?.addEventListener('submit', async function(e) {
    e.preventDefault();
    const btn = document.getElementById('btnSubmitProd');
    btn.disabled = true; btn.innerText = "⏳ Đang tính toán & lưu...";

    const selectedProc = document.getElementById('inpProcess').value;
    const std = adminData.find(x => x.Process === selectedProc) || { CycleTime_Sec: 10, TargetOEE: 85, TargetUPH: 300 };
    const startTimeVal = document.getElementById('outStartTime').value;
    const endTimeVal = document.getElementById('outEndTime').value;
    const shiftBreakVal = Number(document.getElementById('outBreakMin')?.value || 0);
    const shiftMinutes = calcMinutes(startTimeVal, endTimeVal, shiftBreakVal);

    let totalDownTime = 0; const dtDetails = new Array(); const dtHistArr = new Array();
    document.querySelectorAll('#dtBody tr').forEach(tr => {
      const code = tr.querySelector('.dt-code').value, st = tr.querySelector('.dt-start').value, en = tr.querySelector('.dt-end').value, br = Number(tr.querySelector('.dt-break').value || 0);
      const mins = calcMinutes(st, en, br);
      if (mins > 0 || code || st || en) { totalDownTime += mins; dtDetails.push({ code, mins }); dtHistArr.push(`${code}~${st}~${en}~${br}`); }
    });

    let totalPlanDownTime = 0; const planDtDetails = new Array(); const pdtHistArr = new Array();
    document.querySelectorAll('#planDtBody tr').forEach(tr => {
      const code = tr.querySelector('.pdt-code').value, st = tr.querySelector('.pdt-start').value, en = tr.querySelector('.pdt-end').value, br = Number(tr.querySelector('.pdt-break').value || 0);
      const mins = calcMinutes(st, en, br);
      if (mins > 0 || code || st || en) { totalPlanDownTime += mins; planDtDetails.push({ code, mins }); pdtHistArr.push(`${code}~${st}~${en}~${br}`); }
    });

    const ngDetails = new Array();
    document.querySelectorAll('#ngDetailBody tr').forEach(tr => {
      const code = tr.querySelector('.ng-code').value, qty = Number(tr.querySelector('.ng-qty').value || 0);
      if (code || qty > 0) ngDetails.push({ code, qty });
    });

    const goodQty = Number(document.getElementById('inpGoodQty').value || 0);
    const ngQty = Number(document.getElementById('inpNgQty').value || 0);
    const totalQty = goodQty + ngQty;
    const planTime = Math.max(0, shiftMinutes - totalPlanDownTime);
    const saveMode = editingRecordMode ? 'overwrite' : 'accumulate';

    const checkRun = Math.max(0, planTime - totalDownTime);
    const checkPerf = checkRun > 0 ? ((totalQty * Number(std.CycleTime_Sec)) / (checkRun * 60)) * 100 : 0;
    const checkAvail = planTime > 0 ? (checkRun / planTime) * 100 : 0;
    const checkQual = totalQty > 0 ? (goodQty / totalQty) * 100 : 0;
    const checkOee = (checkAvail * checkPerf * checkQual) / 10000;

    if (checkOee > 100 || checkPerf > 100 || totalDownTime > planTime) {
      if (!confirm(`⚠️ CẢNH BÁO DỮ LIỆU BẤT THƯỜNG!\nOEE tính ra: ${checkOee.toFixed(1)}% (Performance: ${checkPerf.toFixed(1)}%).\nKiểm tra lại Cycle Time (${std.CycleTime_Sec}s) hoặc Sản lượng/Thời gian ca.\n\nBạn vẫn muốn lưu chứ?`)) {
        btn.disabled = false;
        btn.innerText = editingRecordMode ? "✏️ Cập Nhật Bản Ghi Đã Sửa" : "💾 Lưu & Đồng Bộ Lên Google Sheet";
        return;
      }
    }

    const item = {
      Date: document.getElementById('inpDate').value, Shift: document.getElementById('inpShift').value,
      Process: selectedProc, mode: saveMode,
      CycleTime_Sec: Number(std.CycleTime_Sec), TargetOEE: Number(std.TargetOEE),
      TargetUPH: calcTargetUphFromOutputAndCT(goodQty, std.CycleTime_Sec),
      PlanTime_Min: planTime, DownTime_Min: totalDownTime, TotalQty: totalQty, GoodQty: goodQty,
      NgDetails: formatDetailText(ngDetails), DtDetails: formatDetailText(dtDetails), PlanDtDetails: formatDetailText(planDtDetails),
      ShiftStart: `${startTimeVal}|${shiftBreakVal}`, ShiftEnd: endTimeVal,
      DtHistory: dtHistArr.join(' | '), PlanDtHistory: pdtHistArr.join(' | ')
    };

    if (!API_URL) {
      const dateObj = new Date(item.Date);
      let idx = rawData.findIndex(x => String(x.Date).substring(0, 10) === item.Date && x.Shift === item.Shift && x.Process === item.Process);
      if (idx > -1 && saveMode !== 'overwrite') {
        item.PlanTime_Min += Number(rawData.at(idx).PlanTime_Min); item.DownTime_Min += Number(rawData.at(idx).DownTime_Min);
        item.TotalQty += Number(rawData.at(idx).TotalQty); item.GoodQty += Number(rawData.at(idx).GoodQty);
      }
      const runTime = Math.max(0, item.PlanTime_Min - item.DownTime_Min);
      const avail = item.PlanTime_Min > 0 ? runTime / item.PlanTime_Min : 0;
      const perf = runTime > 0 ? (item.TotalQty * item.CycleTime_Sec) / (runTime * 60) : 0;
      const qual = item.TotalQty > 0 ? item.GoodQty / item.TotalQty : 0;
      const record = {
        ...item, Month: dateObj.getMonth() + 1, Year: dateObj.getFullYear(),
        OEE: (avail * perf * qual * 100).toFixed(2), Availability: (avail * 100).toFixed(2),
        Performance: (perf * 100).toFixed(2), Quality: (qual * 100).toFixed(2),
        ActualUPH: runTime > 0 ? (item.GoodQty / (runTime / 60)).toFixed(1) : "0"
      };
      if (idx > -1) rawData.splice(idx, 1, record); else rawData.push(record);
    } else {
      const formBody = new URLSearchParams();
      formBody.append('payload', JSON.stringify({ action: 'saveProduction', data: item }));
      await fetch(API_URL, { method: 'POST', mode: 'no-cors', body: formBody });
    }

    alert(editingRecordMode ? "✅ Đã cập nhật lại bản ghi đã sửa!" : "✅ Đã lưu dữ liệu sản xuất!");
    resetInputFormToNew();
    btn.disabled = false;
    lastDataSnapshot = "";
    setTimeout(manualSync, 1200);
  });

  document.getElementById('fbForm')?.addEventListener('submit', async function(e) {
    e.preventDefault();
    const fb = { Timestamp: new Date().toLocaleString('vi-VN'), Process: document.getElementById('fbProcess').value, Sender: document.getElementById('fbSender').value, Category: document.getElementById('fbCategory').value, Content: document.getElementById('fbContent').value };
    if (!API_URL) feedbackData.push(fb);
    else { const formBody = new URLSearchParams(); formBody.append('payload', JSON.stringify({ action: 'saveFeedback', data: fb })); await fetch(API_URL, { method: 'POST', mode: 'no-cors', body: formBody }); }
    alert("✅ Đã gửi phản hồi!"); document.getElementById('fbContent').value = ''; setTimeout(manualSync, 1200);
  });
// ==================== [KẾT THÚC KHUNG JS 9A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 9B: QUẢN LÝ ADMIN, EXCEL 4 CỘT & KHỞI CHẠY] ====================
  document.getElementById('btnClearProc')?.addEventListener('click', () => { if (confirm("Xóa toàn bộ Công đoạn?")) { isEditingAdmin = true; adminData = new Array(); renderAllAdminTables(); populateDropdowns(); } });
  document.getElementById('btnClearNG')?.addEventListener('click', () => { if (confirm("Xóa toàn bộ Code NG?")) { isEditingAdmin = true; codeNGData = new Array(); renderAllAdminTables(); } });
  document.getElementById('btnClearDT')?.addEventListener('click', () => { if (confirm("Xóa toàn bộ Code Dừng Máy?")) { isEditingAdmin = true; codeDTData = new Array(); renderAllAdminTables(); } });

  document.getElementById('btnAddAdmin')?.addEventListener('click', () => {
    const proc = document.getElementById('admProcess').value.trim();
    const proj = (document.getElementById('admProject')?.value || '').trim();
    const cyc = Number(document.getElementById('admCycle').value || 0);
    const price = Number(document.getElementById('admPrice')?.value || 0);
    if (!proc || cyc <= 0) return alert("Nhập đủ Công đoạn và Cycle time!");
    isEditingAdmin = true;
    const autoUph = +(3600 / cyc).toFixed(1);
    const idx = adminData.findIndex(x => x.Process.toLowerCase() === proc.toLowerCase() && (x.Project || '').toLowerCase() === proj.toLowerCase());
    const rec = { Process: proc, Project: proj, CycleTime_Sec: cyc, TargetUPH: autoUph, Price: price, TargetOEE: 85 };
    if (idx > -1) adminData.splice(idx, 1, rec); else adminData.push(rec);
    renderAllAdminTables();
    populateDropdowns();
    Array.of('admProcess', 'admProject', 'admCycle', 'admPrice').forEach(id => { if (document.getElementById(id)) document.getElementById(id).value = ''; });
  });

  document.getElementById('btnAddNG')?.addEventListener('click', () => {
    const c = document.getElementById('admNgCode').value.trim();
    const n = document.getElementById('admNgName').value.trim();
    const cause = (document.getElementById('admNgCause')?.value || '').trim();
    const act = (document.getElementById('admNgAction')?.value || '').trim();
    if (!c || !n) return alert("Nhập đủ Code NG và Tên lỗi!");
    isEditingAdmin = true;
    const idx = codeNGData.findIndex(x => x.Code.toLowerCase() === c.toLowerCase());
    const newItem = { Code: c, Name: n, Cause: cause, Action: act };
    if (idx > -1) codeNGData.splice(idx, 1, newItem); else codeNGData.push(newItem);
    renderAllAdminTables();
    Array.of('admNgCode', 'admNgName', 'admNgCause', 'admNgAction').forEach(id => { if (document.getElementById(id)) document.getElementById(id).value = ''; });
  });

  document.getElementById('btnAddDT')?.addEventListener('click', () => {
    const c = document.getElementById('admDtCode').value.trim(), n = document.getElementById('admDtName').value.trim();
    if (!c || !n) return alert("Nhập đủ Code dừng máy và Tên lỗi!");
    isEditingAdmin = true; codeDTData.push({ Code: c, Name: n }); renderAllAdminTables();
    document.getElementById('admDtCode').value = ''; document.getElementById('admDtName').value = '';
  });

  document.getElementById('btnSyncAllAdmin')?.addEventListener('click', async () => {
    if (!API_URL) return alert("⚠️ Bạn chưa dán link Web App Google Apps Script vào biến API_URL ở dòng 2!");
    const btn = document.getElementById('btnSyncAllAdmin');
    btn.disabled = true; btn.innerText = "⏳ Đang lưu lên Google Sheet...";
    try {
      const formBody = new URLSearchParams();
      formBody.append('payload', JSON.stringify({ action: 'saveAllAdmin', admin: adminData, codeNG: codeNGData, codeDT: codeDTData }));
      await fetch(API_URL, { method: 'POST', mode: 'no-cors', body: formBody });
      isEditingAdmin = false;
      alert("✅ Đã đồng bộ toàn bộ 3 danh mục lên Google Sheet!");
      setTimeout(manualSync, 1500);
    } catch (err) { alert("❌ Lỗi đồng bộ: " + err.message); }
    finally { btn.disabled = false; btn.innerText = "☁️ Lưu Toàn Bộ Lên Google Sheet"; }
  });

  const handleFileUpload = (inputId, handler) => {
    document.getElementById(inputId)?.addEventListener('change', function(e) {
      const file = e.target.files.item(0); if (!file) return;
      isEditingAdmin = true;
      const reader = new FileReader();
      reader.onload = evt => {
        if (typeof XLSX !== 'undefined') {
          const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array' });
          handler(XLSX.utils.sheet_to_json(Object.values(wb.Sheets).at(0), { header: 1, defval: '' }));
        } else alert("⚠️ Thư viện đọc Excel chưa sẵn sàng!");
        e.target.value = '';
      };
      reader.readAsArrayBuffer(file);
    });
  };

  handleFileUpload('excelProcInput', rawRows => {
    let count = 0;
    rawRows.forEach(r => {
      const p = String(r.at(0) || '').trim();
      const proj = String(r.at(1) || '').trim();
      const cyc = Number(String(r.at(2) || '').replace(',', '.'));
      const price = Number(String(r.at(3) || '0').replace(/[^0-9.-]/g, ''));
      if (!p || p.toLowerCase().includes('công đoạn') || p.toLowerCase().includes('process') || isNaN(cyc) || cyc <= 0) return;

      const autoUph = +(3600 / cyc).toFixed(1);
      const item = { Process: p, Project: proj, CycleTime_Sec: cyc, TargetUPH: autoUph, Price: isNaN(price) ? 0 : price, TargetOEE: 85 };
      const idx = adminData.findIndex(x => x.Process.toLowerCase() === p.toLowerCase() && (x.Project || '').toLowerCase() === proj.toLowerCase());
      if (idx > -1) adminData.splice(idx, 1, item); else adminData.push(item);
      count++;
    });
    renderAllAdminTables();
    populateDropdowns();
    alert(`✅ Đã nạp chuẩn ${count} dòng (Công đoạn | Project | C/T | Price $)!`);
  });

  handleFileUpload('excelNGInput', rawRows => {
    let count = 0;
    rawRows.forEach(r => {
      const c = String(r.at(0) || '').trim(), n = String(r.at(1) || '').trim();
      const cause = String(r.at(2) || '').trim(), act = String(r.at(3) || '').trim();
      const lowerC = c.toLowerCase();
      if (!c || !n || lowerC.includes('code') || lowerC === 'stt') return;
      const idx = codeNGData.findIndex(x => x.Code.toLowerCase() === lowerC);
      const item = { Code: c, Name: n, Cause: cause, Action: act };
      if (idx > -1) codeNGData.splice(idx, 1, item); else codeNGData.push(item);
      count++;
    });
    renderAllAdminTables(); alert(`✅ Đã nạp ${count} Code NG (kèm Nguyên nhân & Khắc phục)!`);
  });

  handleFileUpload('excelDTInput', rawRows => {
    let count = 0;
    rawRows.forEach(r => {
      const c = String(r.at(0) || '').trim(), n = String(r.at(1) || '').trim(), lowerC = c.toLowerCase();
      if (!c || !n || lowerC.includes('code') || lowerC === 'stt') return;
      const idx = codeDTData.findIndex(x => x.Code.toLowerCase() === lowerC);
      if (idx > -1) codeDTData.splice(idx, 1, { Code: c, Name: n }); else codeDTData.push({ Code: c, Name: n });
      count++;
    });
    renderAllAdminTables(); alert(`✅ Đã nạp ${count} Code dừng máy!`);
  });

  document.getElementById('btnProcOeeSelect')?.addEventListener('click', () => {
    const b = document.getElementById('procOeeMultiBox');
    if (b) b.style.display = b.style.display === 'none' ? 'flex' : 'none';
  });
  document.getElementById('btnProcUphSelect')?.addEventListener('click', () => {
    const b = document.getElementById('procUphMultiBox');
    if (b) b.style.display = b.style.display === 'none' ? 'flex' : 'none';
  });

  Array.of('procOeeYear', 'procOeeMonth', 'procOeeDate').forEach(id => document.getElementById(id)?.addEventListener('change', updateProcOeeChartOnly));
  Array.of('procUphYear', 'procUphMonth', 'procUphDate').forEach(id => document.getElementById(id)?.addEventListener('change', updateProcUphChartOnly));

  document.getElementById('btnProcOeeReset')?.addEventListener('click', () => {
    selectedProcsOee.clear();
    if (document.getElementById('procOeeYear')) document.getElementById('procOeeYear').value = 'ALL';
    if (document.getElementById('procOeeMonth')) document.getElementById('procOeeMonth').value = 'ALL';
    if (document.getElementById('procOeeDate')) document.getElementById('procOeeDate').value = '';
    updateProcOeeChartOnly();
  });
  document.getElementById('btnProcUphReset')?.addEventListener('click', () => {
    selectedProcsUph.clear();
    if (document.getElementById('procUphYear')) document.getElementById('procUphYear').value = 'ALL';
    if (document.getElementById('procUphMonth')) document.getElementById('procUphMonth').value = 'ALL';
    if (document.getElementById('procUphDate')) document.getElementById('procUphDate').value = '';
    updateProcUphChartOnly();
  });

  applyCachedDataInstantly();
  fetchAllData(true);
});
// ==================== [KẾT THÚC KHUNG JS 9B] ====================

// ==================== [BẮT ĐẦU KHUNG JS 10A-1: BIỂU ĐỒ TOP CÔNG ĐOẠN] ====================
let dtParetoChartInst = null;
let dtProcBarChartInst = null;
let ngParetoChartInst = null;
let ngProcBarChartInst = null;

function drawHorizontalTopProcChart(canvasId, instRef, labels, values, unitSuffix, barColor, textColor) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || typeof Chart === 'undefined') return instRef;
  if (instRef) instRef.destroy();

  const hLabelPlugin = {
    id: canvasId + '_hlabels',
    afterDatasetsDraw(chart) {
      const ctx = chart.ctx;
      ctx.save();
      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = textColor;
      ctx.textBaseline = 'middle';
      const meta = chart.getDatasetMeta(0);
      if (meta && !meta.hidden) {
        meta.data.forEach((bar, idx) => {
          const v = chart.data.datasets.at(0).data.at(idx);
          if (v > 0) ctx.fillText(v + unitSuffix, bar.x + 8, bar.y);
        });
      }
      ctx.restore();
    }
  };

  return new Chart(canvas, {
    type: 'bar',
    plugins: Array.of(hLabelPlugin),
    data: {
      labels,
      datasets: Array.of({
        label: unitSuffix === 'p' ? 'Phút dừng máy' : 'Tỉ lệ hàng hư (%)',
        data: values,
        backgroundColor: barColor,
        borderRadius: 8,
        maxBarThickness: 28
      })
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 48 } },
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, ticks: { color: textColor }, grid: { display: false } },
        y: { ticks: { color: textColor, font: { size: 11, weight: '700' } }, grid: { display: false } }
      }
    }
  });
}
// ==================== [KẾT THÚC KHUNG JS 10A-1] ====================
// ==================== [BẮT ĐẦU KHUNG JS 10A-2: TÍNH MTTR, MTBF & VẼ PARETO DOWNTIME] ====================
function renderDeepDowntimeTab(data, textColor, gridColor) {
  const dtMap = new Map();
  const procDtMap = new Map();
  let totalUnplannedMin = 0, totalPlanShiftMin = 0, totalDtEvents = 0;

  data.forEach(r => {
    const rowDown = Number(r.DownTime_Min || 0);
    totalUnplannedMin += rowDown;
    totalPlanShiftMin += Number(r.PlanTime_Min || 0);
    if (rowDown > 0) procDtMap.set(r.Process, (procDtMap.get(r.Process) || 0) + rowDown);

    const dtItems = parseHistoryString(r.DtHistory, r.DtDetails);
    if (dtItems.length > 0) {
      dtItems.forEach(item => {
        const code = (item.code || 'KHÁC').trim();
        let mins = (item.start && item.end) ? calcMinutes(item.start, item.end, item.breakMin || 0) : 0;
        if (mins <= 0) {
          const m = String(r.DtDetails || '').match(new RegExp(`${code}\\s*\\((\\d+)p\\)`));
          mins = m ? Number(m.at(1)) : rowDown;
        }
        if (mins <= 0 && !item.code) return;
        totalDtEvents++;
        if (!dtMap.has(code)) dtMap.set(code, { code, mins: 0, count: 0, procs: new Set() });
        const e = dtMap.get(code); e.mins += mins; e.count += 1; e.procs.add(r.Process);
      });
    } else if (rowDown > 0) {
      totalDtEvents++;
      if (!dtMap.has('CHƯA_MÃ')) dtMap.set('CHƯA_MÃ', { code: 'CHƯA_MÃ', mins: 0, count: 0, procs: new Set() });
      const e = dtMap.get('CHƯA_MÃ'); e.mins += rowDown; e.count += 1; e.procs.add(r.Process);
    }
  });

  const sortedDt = Array.from(dtMap.values()).sort((a, b) => b.mins - a.mins);
  const dtRatio = totalPlanShiftMin > 0 ? +((totalUnplannedMin / totalPlanShiftMin) * 100).toFixed(1) : 0;
  const totalRunMin = Math.max(0, totalPlanShiftMin - totalUnplannedMin);

  const mttrVal = totalDtEvents > 0 ? +(totalUnplannedMin / totalDtEvents).toFixed(1) : 0;
  const mtbfVal = totalDtEvents > 0 ? Math.round(totalRunMin / totalDtEvents) : totalRunMin;
  const inherentAvail = (mtbfVal + mttrVal) > 0 ? +((mtbfVal / (mtbfVal + mttrVal)) * 100).toFixed(1) : 100;

  const topDt = sortedDt.at(0);
  const topDtPct = (topDt && totalUnplannedMin > 0) ? +((topDt.mins / totalUnplannedMin) * 100).toFixed(1) : 0;
  const topDtInfo = topDt ? codeDTData.find(x => x.Code === topDt.code) : null;

  if (document.getElementById('dt-kpi-total')) {
    document.getElementById('dt-kpi-total').innerText = `${totalUnplannedMin.toLocaleString()}p`;
    document.getElementById('dt-kpi-count').innerText = `${totalDtEvents} lần dừng (${dtRatio}% tổng ca)`;

    document.getElementById('dt-kpi-plan').innerText = `${mttrVal}p`;
    const mttrStatus = mttrVal === 0 ? 'Không có sự cố dừng máy' : (mttrVal <= 15 ? '✅ Đạt chuẩn TPM (< 15p/lần)' : (mttrVal <= 30 ? '⚠️ Hơi chậm (15–30p/lần)' : '🚨 Sửa chậm (> 30p/lần)'));
    if (document.getElementById('dt-kpi-mttr-sub')) document.getElementById('dt-kpi-mttr-sub').innerText = mttrStatus;

    document.getElementById('dt-kpi-top-code').innerText = topDt ? `${topDt.code} (${topDt.mins}p)` : '-';
    document.getElementById('dt-kpi-top-name').innerText = topDtInfo ? topDtInfo.Name : (topDt ? 'Chưa đặt tên trong Admin' : 'Không có dừng máy');

    document.getElementById('dt-kpi-avg').innerText = `${mtbfVal.toLocaleString()}p`;
    const mtbfStatus = totalDtEvents === 0 ? 'Máy chạy liên tục ổn định' : (mtbfVal >= 240 ? '✅ Tin cậy cao (≥ 240p)' : (mtbfVal >= 120 ? '⚠️ Trung bình (120–240p)' : '🚨 Hỏng vặt nhiều (< 120p)'));
    if (document.getElementById('dt-kpi-mtbf-sub')) document.getElementById('dt-kpi-mtbf-sub').innerText = `${mtbfStatus} | Ai: ${inherentAvail}%`;

    const mttrScore = mttrVal === 0 ? 100 : Math.max(5, Math.min(100, Math.round((15 / mttrVal) * 100)));
    renderRoundedSvgDonut('ring-dt-rate', dtRatio, `${dtRatio}%`);
    renderRoundedSvgDonut('ring-dt-plan', mttrScore, `${mttrVal}p`);
    renderRoundedSvgDonut('ring-dt-top', topDtPct, `${topDtPct}%`);
    renderRoundedSvgDonut('ring-dt-avail', inherentAvail, `${Math.round(inherentAvail)}%`);

    const mttrCard = document.getElementById('dt-kpi-plan')?.closest('.kpi-subcard');
    const mtbfCard = document.getElementById('dt-kpi-avg')?.closest('.kpi-subcard');
    if (mttrCard) {
      mttrCard.classList.remove('neon-blink-orange', 'neon-blink-red');
      if (mttrVal > 30) mttrCard.classList.add('neon-blink-red');
      else if (mttrVal > 15) mttrCard.classList.add('neon-blink-orange');
    }
    if (mtbfCard) {
      mtbfCard.classList.remove('neon-blink-orange', 'neon-blink-red');
      if (totalDtEvents > 0 && mtbfVal < 120) mtbfCard.classList.add('neon-blink-red');
      else if (totalDtEvents > 0 && mtbfVal < 240) mtbfCard.classList.add('neon-blink-orange');
    }
  }

  const dtTbody = document.getElementById('table-dt-analysis');
  if (dtTbody) {
    dtTbody.innerHTML = '';
    let cumDt = 0;
    sortedDt.forEach((item, idx) => {
      const share = totalUnplannedMin > 0 ? +((item.mins / totalUnplannedMin) * 100).toFixed(1) : 0;
      cumDt = +(cumDt + share).toFixed(1);
      const itemMttr = item.count > 0 ? +(item.mins / item.count).toFixed(1) : 0;
      const found = codeDTData.find(x => x.Code === item.code);
      const errName = found ? found.Name : 'Chưa khai báo tên lỗi';

      let alertBadge = '';
      if (item.count >= 3) alertBadge += ` <span class="badge-fail" style="margin-left:4px;">🔥 Lặp lại cao</span>`;
      else if (itemMttr > 30) alertBadge += ` <span class="badge-fail" style="margin-left:4px;">⏱️ MTTR cao</span>`;

      const row = dtTbody.insertRow();
      row.insertCell().innerHTML = `<strong>#${idx + 1}</strong>`;
      row.insertCell().innerHTML = `<span class="${(cumDt <= 85 || idx === 0) ? 'badge-fail' : 'badge-pass'}">${item.code}</span>`;
      row.insertCell().innerHTML = `<strong>${errName}</strong>`;
      row.insertCell().innerHTML = `${item.count} lần${alertBadge}`;
      row.insertCell().innerHTML = `<span style="color:#f43f5e; font-weight:800">${item.mins.toLocaleString()}p</span>`;
      row.insertCell().innerHTML = `<span style="font-weight:800; color:${itemMttr > 30 ? '#f43f5e' : (itemMttr > 15 ? '#f97316' : '#10b981')}">${itemMttr}p</span>`;
      row.insertCell().innerHTML = `<strong>${share}%</strong>`;
      row.insertCell().innerHTML = `<span style="color:#027c8e; font-weight:700">${Math.min(100, cumDt)}%</span>`;
      row.insertCell().innerText = Array.from(item.procs).join(', ');
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'action-chip-btn'; btn.innerText = '🔧 Xử lý ➔';
      btn.onclick = () => navigateToAction('feedback', Array.from(item.procs).at(0) || '', `Xử lý mã dừng máy ${item.code} (${errName}) - Tổng ${item.mins}p, MTTR: ${itemMttr}p/lần`);
      row.insertCell().appendChild(btn);
    });
  }

  const dtCanvas = document.getElementById('dtParetoChart');
  if (dtCanvas && typeof Chart !== 'undefined') {
    if (dtParetoChartInst) dtParetoChartInst.destroy();
    let runSumDt = 0;
    dtParetoChartInst = new Chart(dtCanvas, {
      data: {
        labels: sortedDt.map(x => x.code),
        datasets: Array.of(
          { type: 'bar', label: 'Thời gian dừng (phút)', data: sortedDt.map(x => x.mins), backgroundColor: '#164878', borderRadius: 8, maxBarThickness: 38, yAxisID: 'y' },
          { type: 'line', label: 'Tích lũy Pareto (%)', data: sortedDt.map(x => { runSumDt += x.mins; return totalUnplannedMin > 0 ? +((runSumDt / totalUnplannedMin) * 100).toFixed(1) : 0; }), borderColor: '#c084fc', borderWidth: 3, tension: 0.25, pointRadius: 5, yAxisID: 'y1' }
        )
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { color: textColor, font: { weight: '700' } } } },
        scales: {
          x: { ticks: { color: textColor, font: { weight: '700' } }, grid: { display: false } },
          y: { beginAtZero: true, position: 'left', ticks: { color: textColor }, grid: { display: false } },
          y1: { beginAtZero: true, max: 114, position: 'right', ticks: { color: '#c084fc', callback: v => v + '%' }, grid: { display: false } }
        }
      }
    });
  }

  const sortedProcDt = Array.from(procDtMap.entries())
    .map(([proc, mins]) => ({ proc, mins }))
    .sort((a, b) => b.mins - a.mins);
  dtProcBarChartInst = drawHorizontalTopProcChart('dtProcBarChart', dtProcBarChartInst, sortedProcDt.map(x => x.proc), sortedProcDt.map(x => x.mins), 'p', '#00ff88', textColor);
}
// ==================== [KẾT THÚC KHUNG JS 10A-2] ====================

// ==================== [BẮT ĐẦU KHUNG JS 10B-1: POPUP KHẮC PHỤC LỖI NG] ====================
function openNgSolutionModal(ngCode, stats = {}) {
  const modal = document.getElementById('actionPlanModal');
  if (!modal) return;

  const found = codeNGData.find(x => String(x.Code).trim().toLowerCase() === String(ngCode).trim().toLowerCase());
  const errName = found ? found.Name : 'Chưa khai báo tên lỗi trong Admin';
  const errCause = (found && found.Cause) ? found.Cause : 'Chưa cập nhật nguyên nhân trong danh mục Admin.';
  const errAction = (found && found.Action) ? found.Action : 'Chưa cập nhật hướng khắc phục chuẩn. Vui lòng bổ sung trong Tab Admin -> Mục 2.';
  const procStr = stats.procs ? Array.from(stats.procs).join(', ') : 'Tất cả công đoạn';
  const firstProc = stats.procs ? (Array.from(stats.procs).at(0) || '') : '';

  document.getElementById('apModalTitle').innerText = `🔍 Phân Tích & Hướng Khắc Phục Lỗi: ${ngCode} - ${errName}`;
  document.getElementById('apModalSub').innerText = `Tra cứu tự động từ Cơ sở dữ liệu kinh nghiệm xử lý lỗi (Admin -> Code NG)`;

  document.getElementById('apModalBody').innerHTML = `
    <div class="ap-summary-grid">
      <div class="ap-stat-card">
        <div class="ap-stat-label">Mã Lỗi & Tên Lỗi</div>
        <div class="ap-stat-val" style="color:#f43f5e; font-size:17px;">${ngCode} — ${errName}</div>
      </div>
      <div class="ap-stat-card">
        <div class="ap-stat-label">Tổng SL Hư / Tỷ Trọng</div>
        <div class="ap-stat-val" style="color:#f97316">${(stats.qty || 0).toLocaleString()} pcs <span style="font-size:13px; color:var(--text-sub);">(${stats.share || 0}%)</span></div>
      </div>
      <div class="ap-stat-card">
        <div class="ap-stat-label">Số Ca Bị Lỗi</div>
        <div class="ap-stat-val" style="color:#027c8e">${stats.count || 0} ca</div>
      </div>
      <div class="ap-stat-card">
        <div class="ap-stat-label">Công Đoạn Phát Sinh</div>
        <div class="ap-stat-val" style="font-size:14px; color:var(--text-main);">${procStr}</div>
      </div>
    </div>
    <div class="ap-section-title">📌 HƯỚNG DẪN XỬ LÝ CHUẨN TỪ DỮ LIỆU QUÁ KHỨ</div>
    <div class="table-responsive">
      <table class="modern-table">
        <thead><tr><th style="width:35%;">🔎 Nguyên Nhân Gốc Rễ</th><th style="width:45%;">🛠️ Hành Động Khắc Phục Chuẩn</th><th style="width:20%;">⚙️ Cập Nhật</th></tr></thead>
        <tbody><tr>
          <td style="font-weight:700; color:#f97316; line-height:1.5;">${errCause}</td>
          <td style="font-weight:700; color:#10b981; line-height:1.5;">${errAction}</td>
          <td><button type="button" id="btnEditNgKnowledge" class="pill-reset-btn">✏️ Sửa / Bổ sung</button></td>
        </tr></tbody>
      </table>
    </div>`;

  document.getElementById('btnEditNgKnowledge')?.addEventListener('click', () => {
    modal.style.display = 'none';
    navigateToAction('admin', '');
    setTimeout(() => {
      if (document.getElementById('admNgCode')) { document.getElementById('admNgCode').value = ngCode; document.getElementById('admNgCode').focus(); }
      if (document.getElementById('admNgName') && found) document.getElementById('admNgName').value = found.Name || '';
      if (document.getElementById('admNgCause') && found) document.getElementById('admNgCause').value = found.Cause || '';
      if (document.getElementById('admNgAction') && found) document.getElementById('admNgAction').value = found.Action || '';
    }, 200);
  });

  const fbDraft = `[Xử lý lỗi NG: ${ngCode} - ${errName}]\n- Công đoạn: ${procStr} (Tổng hư: ${stats.qty || 0} pcs)\n- Nguyên nhân: ${errCause}\n- Khắc phục: ${errAction}`;
  document.getElementById('btnCloseApModal').onclick = () => { modal.style.display = 'none'; };
  modal.onclick = e => { if (e.target === modal) modal.style.display = 'none'; };
  document.getElementById('btnApSendFeedback').onclick = () => { modal.style.display = 'none'; navigateToAction('feedback', firstProc, fbDraft); };
  document.getElementById('btnApViewRecords').onclick = () => {
    modal.style.display = 'none';
    if (document.getElementById('searchRecordText')) document.getElementById('searchRecordText').value = ngCode;
    navigateToAction('records', firstProc);
  };
  modal.style.display = 'flex';
}
// ==================== [KẾT THÚC KHUNG JS 10B-1] ====================
// ==================== [BẮT ĐẦU KHUNG JS 10B-2A: TÍNH CPK QUY ĐỔI & KPI HÀNG HƯ] ====================
function calcYieldBasedCpk(goodQty, totalQty) {
  if (!totalQty || totalQty <= 0) return { cpk: 2.00, sigma: 6.00, dpmo: 0 };
  const defectRate = Math.max(0, (totalQty - goodQty) / totalQty);
  const dpmo = Math.round(defectRate * 1000000);
  if (defectRate <= 0.0000034) return { cpk: 2.00, sigma: 6.00, dpmo: 0 };
  if (defectRate >= 0.5) return { cpk: 0.00, sigma: 0.00, dpmo };

  const p = defectRate;
  const t = Math.sqrt(-2.0 * Math.log(p));
  const z = t - ((2.515517 + 0.802853 * t + 0.010328 * t * t) / (1.0 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t));
  const cpk = Math.max(0, +(z / 3.0).toFixed(2));
  const sigma = Math.max(0, +z.toFixed(2));
  return { cpk, sigma, dpmo };
}

function renderDeepNgTab(data, textColor, gridColor) {
  const ngMap = new Map();
  const procNgStats = new Map();
  let totalNgQty = 0, totalAllProd = 0;

  data.forEach(r => {
    const rowTot = Number(r.TotalQty || 0);
    const rowNg = Math.max(0, rowTot - Number(r.GoodQty || 0));
    totalNgQty += rowNg; totalAllProd += rowTot;

    if (!procNgStats.has(r.Process)) procNgStats.set(r.Process, { ng: 0, tot: 0 });
    const ps = procNgStats.get(r.Process); ps.ng += rowNg; ps.tot += rowTot;

    let accountedNg = 0;
    parseNgString(r.NgDetails).forEach(item => {
      if (!item.code && item.qty <= 0) return;
      const code = (item.code || 'KHÁC').trim(); accountedNg += item.qty;
      if (!ngMap.has(code)) ngMap.set(code, { code, qty: 0, count: 0, procs: new Set() });
      const e = ngMap.get(code); e.qty += item.qty; e.count += 1; e.procs.add(r.Process);
    });
    if (rowNg > accountedNg) {
      if (!ngMap.has('CHƯA_PHÂN_LOẠI')) ngMap.set('CHƯA_PHÂN_LOẠI', { code: 'CHƯA_PHÂN_LOẠI', qty: 0, count: 0, procs: new Set() });
      const e = ngMap.get('CHƯA_PHÂN_LOẠI'); e.qty += (rowNg - accountedNg); e.count += 1; e.procs.add(r.Process);
    }
  });

  const sortedNg = Array.from(ngMap.values()).sort((a, b) => b.qty - a.qty);
  const ngOverallRate = totalAllProd > 0 ? +((totalNgQty / totalAllProd) * 100).toFixed(2) : 0;
  const totalGoodProd = Math.max(0, totalAllProd - totalNgQty);
  const spcStats = calcYieldBasedCpk(totalGoodProd, totalAllProd);

  const topNg = sortedNg.at(0);
  const topNgPct = (topNg && totalNgQty > 0) ? +((topNg.qty / totalNgQty) * 100).toFixed(1) : 0;
  const topNgInfo = topNg ? codeNGData.find(x => x.Code === topNg.code) : null;

  if (document.getElementById('ng-kpi-total')) {
    document.getElementById('ng-kpi-total').innerText = totalNgQty.toLocaleString();
    document.getElementById('ng-kpi-total-all').innerText = `Tỉ lệ NG: ${ngOverallRate}% (${totalAllProd.toLocaleString()} SP)`;

    document.getElementById('ng-kpi-rate').innerText = spcStats.cpk.toFixed(2);
    const cpkStatus = totalAllProd === 0 ? 'Chưa có dữ liệu' : (spcStats.cpk >= 1.33 ? '✅ Đạt chuẩn SPC (Cpk ≥ 1.33)' : (spcStats.cpk >= 1.0 ? '⚠️ Cảnh báo (1.00 ≤ Cpk < 1.33)' : '🚨 Mất kiểm soát (Cpk < 1.00)'));
    if (document.getElementById('ng-kpi-cpk-sub')) document.getElementById('ng-kpi-cpk-sub').innerText = cpkStatus;

    document.getElementById('ng-kpi-top-code').innerText = topNg ? `${topNg.code} (${topNg.qty} pcs)` : '-';
    document.getElementById('ng-kpi-top-name').innerText = topNgInfo ? topNgInfo.Name : (topNg ? 'Chưa đặt tên trong Admin' : 'Không có hàng hư');

    document.getElementById('ng-kpi-types').innerText = `${spcStats.sigma.toFixed(2)} σ`;
    if (document.getElementById('ng-kpi-dpmo-sub')) document.getElementById('ng-kpi-dpmo-sub').innerText = `${spcStats.dpmo.toLocaleString()} DPMO (${sortedNg.length} mã lỗi)`;

    const cpkGaugePct = Math.min(100, Math.round((spcStats.cpk / 1.67) * 100));
    const sigmaGaugePct = Math.min(100, Math.round((spcStats.sigma / 6) * 100));
    renderRoundedSvgDonut('ring-ng-tab-rate', ngOverallRate, `${ngOverallRate}%`);
    renderRoundedSvgDonut('ring-ng-tab-qual', cpkGaugePct, spcStats.cpk.toFixed(2));
    renderRoundedSvgDonut('ring-ng-tab-top', topNgPct, `${topNgPct}%`);
    renderRoundedSvgDonut('ring-ng-tab-types', sigmaGaugePct, `${spcStats.sigma.toFixed(1)}σ`);

    const cpkCard = document.getElementById('ng-kpi-rate')?.closest('.kpi-subcard');
    if (cpkCard) {
      cpkCard.classList.remove('neon-blink-orange', 'neon-blink-red');
      if (totalAllProd > 0 && spcStats.cpk < 1.0) cpkCard.classList.add('neon-blink-red');
      else if (totalAllProd > 0 && spcStats.cpk < 1.33) cpkCard.classList.add('neon-blink-orange');
    }
  }
// ==================== [KẾT THÚC KHUNG JS 10B-2A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 10B-2B: BẢNG CPK, PARETO HÀNG HƯ & EXCEL] ====================
  const ngTbody = document.getElementById('table-ng-analysis');
  if (ngTbody) {
    ngTbody.innerHTML = '';
    let cumNg = 0;
    sortedNg.forEach((item, idx) => {
      const share = totalNgQty > 0 ? +((item.qty / totalNgQty) * 100).toFixed(1) : 0;
      cumNg = +(cumNg + share).toFixed(1);
      const itemCpk = calcYieldBasedCpk(Math.max(0, totalAllProd - item.qty), totalAllProd).cpk;
      const found = codeNGData.find(x => x.Code === item.code);
      const errName = found ? found.Name : 'Chưa khai báo tên lỗi NG';
      const qcBadge = itemCpk < 1.0 ? ` <span class="badge-fail" style="margin-left:4px;">🚨 Cpk &lt; 1.0</span>` : (share >= 30 ? ` <span class="badge-fail" style="margin-left:4px;">⚠️ Chiếm &gt;30%</span>` : '');
      const hasKnowledge = found && (found.Cause || found.Action);

      const row = ngTbody.insertRow();
      row.insertCell().innerHTML = `<strong>#${idx + 1}</strong>`;
      const codeCell = row.insertCell();
      codeCell.innerHTML = `<span class="${(cumNg <= 85 || idx === 0) ? 'badge-fail' : 'badge-pass'} clickable-link">${item.code}</span>`;
      codeCell.onclick = () => openNgSolutionModal(item.code, { ...item, share });

      row.insertCell().innerHTML = `<strong>${errName}</strong>`;
      row.insertCell().innerHTML = `${item.count} ca${qcBadge}`;
      row.insertCell().innerHTML = `<span style="color:#f43f5e; font-weight:800">${item.qty.toLocaleString()} pcs</span>`;
      row.insertCell().innerHTML = `<span style="font-weight:800; color:${itemCpk < 1.0 ? '#f43f5e' : (itemCpk < 1.33 ? '#f97316' : '#10b981')}">${itemCpk.toFixed(2)}</span>`;
      row.insertCell().innerHTML = `<strong>${share}%</strong>`;
      row.insertCell().innerHTML = `<span style="color:#6c63ff; font-weight:700">${Math.min(100, cumNg)}%</span>`;
      row.insertCell().innerText = Array.from(item.procs).join(', ');

      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'action-chip-btn';
      btn.innerText = hasKnowledge ? '💡 Khắc phục' : '➕ Thêm xử lý';
      btn.onclick = () => openNgSolutionModal(item.code, { ...item, share });
      row.insertCell().appendChild(btn);
    });
  }

  const ngCanvas = document.getElementById('ngParetoChart');
  if (ngCanvas && typeof Chart !== 'undefined') {
    if (ngParetoChartInst) ngParetoChartInst.destroy();
    let runSumNg = 0;
    ngParetoChartInst = new Chart(ngCanvas, {
      data: {
        labels: sortedNg.map(x => x.code),
        datasets: Array.of(
          { type: 'bar', label: 'Số lượng hàng hư (pcs)', data: sortedNg.map(x => x.qty), backgroundColor: '#228be6', borderRadius: 8, maxBarThickness: 38, yAxisID: 'y' },
          { type: 'line', label: 'Tích lũy Pareto (%)', data: sortedNg.map(x => { runSumNg += x.qty; return totalNgQty > 0 ? +((runSumNg / totalNgQty) * 100).toFixed(1) : 0; }), borderColor: '#c084fc', borderWidth: 3, tension: 0.25, pointRadius: 5, yAxisID: 'y1' }
        )
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { color: textColor, font: { weight: '700' } } } },
        scales: {
          x: { ticks: { color: textColor, font: { weight: '700' } }, grid: { display: false } },
          y: { beginAtZero: true, position: 'left', ticks: { color: textColor }, grid: { display: false } },
          y1: { beginAtZero: true, max: 114, position: 'right', ticks: { color: '#c084fc', callback: v => v + '%' }, grid: { display: false } }
        }
      }
    });
  }

  const procNgRates = Array.from(procNgStats.entries())
    .map(([p, s]) => ({ p, rate: s.tot > 0 ? +((s.ng / s.tot) * 100).toFixed(2) : 0 }))
    .filter(x => x.rate > 0)
    .sort((a, b) => b.rate - a.rate);
  ngProcBarChartInst = drawHorizontalTopProcChart('ngProcBarChart', ngProcBarChartInst, procNgRates.map(x => x.p), procNgRates.map(x => x.rate), '%', '#00ff88', textColor);
}

function analyzeDeepDowntimeAndNg(data) {
  const isDark = document.body.classList.contains('dark-mode');
  const textColor = isDark ? '#f1f5f9' : '#334155';
  const gridColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.08)';
  renderDeepDowntimeTab(data, textColor, gridColor);
  renderDeepNgTab(data, textColor, gridColor);
}

document.addEventListener('click', e => {
  if (e.target && e.target.id === 'btnExportDtAnalysis') {
    if (typeof XLSX === 'undefined') return alert("Chưa nạp thư viện SheetJS!");
    const wb = XLSX.utils.table_to_book(document.getElementById('table-dt-analysis').parentElement, { sheet: "PhanTichDowntime" });
    XLSX.writeFile(wb, "Bao_Cao_Downtime_MTTR_MTBF.xlsx");
  }
  if (e.target && e.target.id === 'btnExportNgAnalysis') {
    if (typeof XLSX === 'undefined') return alert("Chưa nạp thư viện SheetJS!");
    const wb = XLSX.utils.table_to_book(document.getElementById('table-ng-analysis').parentElement, { sheet: "PhanTichHangHuCpk" });
    XLSX.writeFile(wb, "Bao_Cao_Hang_Hu_Cpk.xlsx");
  }
});
// ==================== [KẾT THÚC KHUNG JS 10B-2B] ====================

// ==================== [BẮT ĐẦU KHUNG JS 11A: BIỂU ĐỒ CÔNG ĐOẠN & BỘ LỌC RIÊNG] ====================
let procOeeChartInst = null;
let procUphChartInst = null;
let selectedProcsOee = new Set();
let selectedProcsUph = new Set();

function renderMultiProcCheckboxes(boxId, btnId, selectedSet, onChangeCallback) {
  const box = document.getElementById(boxId);
  const btn = document.getElementById(btnId);
  if (!box || !btn) return;
  const allProcs = adminData.map(x => x.Process);
  box.innerHTML = '';

  const allLabel = document.createElement('label');
  allLabel.style.cssText = 'display:inline-flex; align-items:center; gap:5px; padding:5px 10px; border-radius:8px; background:rgba(0,121,140,0.12); font-size:12px; font-weight:800; cursor:pointer;';
  const allChk = document.createElement('input');
  allChk.type = 'checkbox';
  allChk.checked = selectedSet.size === 0;
  allChk.onchange = () => {
    selectedSet.clear();
    renderMultiProcCheckboxes(boxId, btnId, selectedSet, onChangeCallback);
    onChangeCallback();
  };
  allLabel.appendChild(allChk);
  allLabel.appendChild(document.createTextNode('Tất cả công đoạn'));
  box.appendChild(allLabel);

  allProcs.forEach(pName => {
    const lbl = document.createElement('label');
    lbl.style.cssText = 'display:inline-flex; align-items:center; gap:5px; padding:5px 10px; border-radius:8px; border:1px solid var(--glass-border); font-size:12px; font-weight:600; cursor:pointer;';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = selectedSet.size === 0 || selectedSet.has(pName);
    chk.onchange = () => {
      if (selectedSet.size === 0) allProcs.forEach(x => selectedSet.add(x));
      if (chk.checked) selectedSet.add(pName);
      else selectedSet.delete(pName);
      if (selectedSet.size === allProcs.length || selectedSet.size === 0) selectedSet.clear();
      renderMultiProcCheckboxes(boxId, btnId, selectedSet, onChangeCallback);
      onChangeCallback();
    };
    lbl.appendChild(chk);
    lbl.appendChild(document.createTextNode(pName));
    box.appendChild(lbl);
  });
  btn.innerText = selectedSet.size === 0 ? '☑️ Công đoạn (Tất cả)' : `☑️ Đã chọn (${selectedSet.size} CĐ)`;
}

function getFilteredDataForProcChart(yearId, monthId, dateId, selectedSet) {
  const yVal = document.getElementById(yearId)?.value || 'ALL';
  const mVal = document.getElementById(monthId)?.value || 'ALL';
  const dVal = document.getElementById(dateId)?.value || '';
  return rawData.filter(row => {
    const rowDateStr = String(row.Date).substring(0, 10);
    if (dVal && rowDateStr !== dVal) return false;
    if (mVal !== 'ALL' && String(row.Month) !== mVal) return false;
    if (yVal !== 'ALL' && String(row.Year) !== yVal) return false;
    if (selectedSet.size > 0 && !selectedSet.has(row.Process)) return false;
    return true;
  });
}

function drawSingleProcChart(canvasId, instRef, isOeeMode, filteredRows, selectedSet) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || typeof Chart === 'undefined') return instRef;
  const isDark = document.body.classList.contains('dark-mode');
  const textColor = isDark ? '#f1f5f9' : '#334155';

  const procMap = new Map();
  adminData.forEach(a => {
    if (selectedSet.size === 0 || selectedSet.has(a.Process)) {
      procMap.set(a.Process, { count: 0, valSum: 0, targetSum: 0, defaultTarget: Number(a.TargetOEE || 85) });
    }
  });
  filteredRows.forEach(r => {
    const pName = String(r.Process || '').trim();
    if (!pName || (selectedSet.size > 0 && !selectedSet.has(pName))) return;
    if (!procMap.has(pName)) procMap.set(pName, { count: 0, valSum: 0, targetSum: 0, defaultTarget: Number(r.TargetOEE || 85) });
    const g = procMap.get(pName);
    g.count += 1;
    g.valSum += isOeeMode ? Number(r.OEE || 0) : Number(r.ActualUPH || 0);
    g.targetSum += isOeeMode ? Number(r.TargetOEE || 85) : calcTargetUphFromOutputAndCT(r.GoodQty, r.CycleTime_Sec);
  });

  const labels = new Array(), actualArr = new Array(), targetArr = new Array();
  procMap.forEach((g, pName) => {
    labels.push(pName);
    actualArr.push(g.count > 0 ? +(g.valSum / g.count).toFixed(1) : 0);
    targetArr.push(g.count > 0 ? +(g.targetSum / g.count).toFixed(1) : (isOeeMode ? g.defaultTarget : 0));
  });

  const statusColors = actualArr.map((v, i) => v === 0 ? 'rgba(148,163,184,0.45)' : getNeonStatusColor(v, targetArr.at(i)));
  const valueLabelPlugin = {
    id: canvasId + '_labels',
    afterDatasetsDraw(chart) {
      const ctx = chart.ctx;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = textColor;
      const meta = chart.getDatasetMeta(0);
      if (!meta.hidden) {
        meta.data.forEach((pt, idx) => {
          const val = chart.data.datasets.at(0).data.at(idx);
          if (val > 0) ctx.fillText(val + (isOeeMode ? '%' : ''), pt.x, pt.y - 12);
        });
      }
      ctx.restore();
    }
  };

  const actualDataset = isOeeMode
    ? { type: 'bar', label: 'OEE Trung Bình (%)', data: actualArr, backgroundColor: statusColors, borderRadius: 8, maxBarThickness: 44 }
    : { type: 'line', label: 'UPH Thực Tế TB', data: actualArr, borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.14)', fill: true, tension: 0.35, borderWidth: 3.5, pointRadius: 6, pointHoverRadius: 9, pointBackgroundColor: statusColors, pointBorderColor: '#ffffff', pointBorderWidth: 2 };

  if (instRef) instRef.destroy();
  return new Chart(canvas, {
    plugins: Array.of(valueLabelPlugin),
    data: {
      labels,
      datasets: Array.of(
        actualDataset,
        { type: 'line', label: isOeeMode ? 'Target OEE (%)' : 'Target UPH (C/T)', data: targetArr, borderColor: '#64748b', borderDash: Array.of(6, 6), borderWidth: 2, pointRadius: isOeeMode ? 4 : 0, fill: false }
      )
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 24 } },
      plugins: { legend: { position: 'bottom', labels: { color: textColor, usePointStyle: true, font: { weight: '700' } } } },
      scales: {
        x: { ticks: { color: textColor, font: { size: 11, weight: '700' } }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: textColor }, grid: { display: false } }
      }
    }
  });
}

function updateProcOeeChartOnly() {
  renderMultiProcCheckboxes('procOeeMultiBox', 'btnProcOeeSelect', selectedProcsOee, updateProcOeeChartOnly);
  const rows = getFilteredDataForProcChart('procOeeYear', 'procOeeMonth', 'procOeeDate', selectedProcsOee);
  procOeeChartInst = drawSingleProcChart('procOeeChart', procOeeChartInst, true, rows, selectedProcsOee);
}

function updateProcUphChartOnly() {
  renderMultiProcCheckboxes('procUphMultiBox', 'btnProcUphSelect', selectedProcsUph, updateProcUphChartOnly);
  const rows = getFilteredDataForProcChart('procUphYear', 'procUphMonth', 'procUphDate', selectedProcsUph);
  procUphChartInst = drawSingleProcChart('procUphChart', procUphChartInst, false, rows, selectedProcsUph);
}
// ==================== [KẾT THÚC KHUNG JS 11A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 11B-1: DONUT BO TRÒN 2 ĐẦU & NHẤP NHÁY KPI] ====================
function renderRoundedSvgDonut(elId, pctVal, labelText) {
  const el = document.getElementById(elId);
  if (!el) return;
  const clamped = Math.min(100, Math.max(0, Number(pctVal) || 0));
  const radius = 26;
  const circumference = +(2 * Math.PI * radius).toFixed(2);
  const dashOffset = +(circumference * (1 - clamped / 100)).toFixed(2);
  const displayTxt = labelText !== undefined ? labelText : `${Math.round(clamped)}%`;

  let svg = el.querySelector('svg.donut-svg');
  if (!svg) {
    el.innerHTML = `
      <svg class="donut-svg" viewBox="0 0 64 64">
        <circle class="donut-track" cx="32" cy="32" r="${radius}"></circle>
        <circle class="donut-prog" cx="32" cy="32" r="${radius}" stroke-dasharray="${circumference}" stroke-dashoffset="${dashOffset}"></circle>
      </svg>
      <span class="ring-text">${displayTxt}</span>
    `;
  } else {
    const prog = svg.querySelector('circle.donut-prog');
    if (prog) {
      prog.setAttribute('stroke-dasharray', circumference);
      prog.setAttribute('stroke-dashoffset', dashOffset);
    }
    const span = el.querySelector('.ring-text');
    if (span && span.innerText !== displayTxt) span.innerText = displayTxt;
  }
}

function syncKpiDonutsAndNeonAlerts() {
  document.querySelectorAll('.kpi-subcard .kpi-info').forEach(info => {
    if (info.querySelector('.kpi-left-col')) return;
    const title = info.querySelector('.kpi-title');
    const leftCol = document.createElement('div');
    leftCol.className = 'kpi-left-col';
    Array.from(info.children).forEach(child => {
      if (child !== title) leftCol.appendChild(child);
    });
    info.appendChild(leftCol);
  });

  const setAlert = (elId, lvl) => {
    const card = document.getElementById(elId)?.closest('.kpi-subcard');
    if (!card) return;
    card.classList.remove('neon-blink-orange', 'neon-blink-red');
    if (lvl === 'orange') card.classList.add('neon-blink-orange');
    if (lvl === 'red') card.classList.add('neon-blink-red');
  };

  const ngCount = parseFloat((document.getElementById('kpi-ng')?.innerText || '').replace(/,/g, '')) || 0;
  const goodCount = parseFloat((document.getElementById('kpi-good')?.innerText || '').replace(/,/g, '')) || 0;
  const totalQty = goodCount + ngCount;
  const ngRate = totalQty > 0 ? +((ngCount / totalQty) * 100).toFixed(2) : 0;
  const okRate = totalQty > 0 ? +((goodCount / totalQty) * 100).toFixed(1) : 0;

  if (document.getElementById('kpi-ng-rate')) document.getElementById('kpi-ng-rate').innerText = `${ngRate}%`;
  if (document.getElementById('kpi-ng-formula')) document.getElementById('kpi-ng-formula').innerText = `${ngCount.toLocaleString()} / ${totalQty.toLocaleString()} pcs`;

  Array.of('ring-oee', 'ring-avail', 'ring-perf', 'ring-qual', 'ring-uph').forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const num = parseFloat(el.innerText) || 0;
    renderRoundedSvgDonut(id, num, `${Math.round(num)}%`);
  });
  renderRoundedSvgDonut('ring-good', okRate, `${Math.round(okRate)}%`);
  renderRoundedSvgDonut('ring-ng', ngRate, `${ngRate.toFixed(1)}%`);
  renderRoundedSvgDonut('ring-ng-rate', ngRate, `${ngRate.toFixed(1)}%`);

  const oeeVal = parseFloat(document.getElementById('kpi-oee')?.innerText) || 0;
  const oeeTarget = parseFloat((document.getElementById('kpi-oee-target')?.innerText || '').replace(/[^\d.]/g, '')) || 85;
  setAlert('kpi-oee', (oeeVal > 0 && oeeVal < oeeTarget) ? (oeeVal < oeeTarget * 0.9 ? 'red' : 'orange') : 'none');

  const aLoss = parseFloat((document.getElementById('kpi-aloss')?.innerText || '').replace(/[^\d.-]/g, '')) || 0;
  setAlert('kpi-avail', aLoss > 15 ? 'red' : (aLoss >= 5 ? 'orange' : 'none'));

  const pLoss = parseFloat((document.getElementById('kpi-ploss')?.innerText || '').replace(/[^\d.-]/g, '')) || 0;
  setAlert('kpi-perf', pLoss > 15 ? 'red' : (pLoss >= 5 ? 'orange' : 'none'));

  const qLoss = parseFloat((document.getElementById('kpi-qloss')?.innerText || '').replace(/[^\d.-]/g, '')) || 0;
  setAlert('kpi-qual', qLoss > 10 ? 'red' : (qLoss >= 3 ? 'orange' : 'none'));

  const uphVal = parseFloat(document.getElementById('kpi-uph')?.innerText) || 0;
  const uphTarget = parseFloat((document.getElementById('kpi-uph-target')?.innerText || '').replace(/[^\d.]/g, '')) || 0;
  setAlert('kpi-uph', (uphVal > 0 && uphTarget > 0 && uphVal < uphTarget) ? (uphVal < uphTarget * 0.9 ? 'red' : 'orange') : 'none');

  const ngLvl = ngRate > 10 ? 'red' : (ngRate >= 3 ? 'orange' : 'none');
  setAlert('kpi-ng', ngLvl);
  setAlert('kpi-ng-rate', ngLvl);
}
// ==================== [KẾT THÚC KHUNG JS 11B-1] ====================
// ==================== [BẮT ĐẦU KHUNG JS 11B-2A: CẤU HÌNH MÀU & GRADIENT BIỂU ĐỒ] ====================
(function unifyGlobalChartsLook() {
  const BLUE_4_PALETTE = Array.of('#3cd6d6', '#35c0ec', '#288bd1', '#144f82');
  const GREEN_NEON_PALETTE = Array.of('#00ff88', '#10b981', '#34d399', '#6ee7b7', '#2dd4bf', '#a7f3d0');
  const GREEN_NEON_TRACK = Array.of('rgba(0, 255, 136, 0.14)', 'rgba(16, 185, 129, 0.14)', 'rgba(52, 211, 153, 0.14)', 'rgba(110, 231, 183, 0.14)');

  if (typeof Chart === 'undefined') return;
  Chart.defaults.font.family = "'Plus Jakarta Sans', 'Segoe UI', sans-serif";

  Chart.register({
    id: 'globalChartPolish',
    beforeUpdate(chart) {
      const isDark = document.body.classList.contains('dark-mode');
      const id = chart.canvas?.id;
      const textColor = isDark ? '#ffffff' : '#334155';
      const axisColor = isDark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(24, 26, 51, 0.25)';
      const ctx = chart.ctx;
      const area = chart.chartArea;
      const paretoLineColor = isDark ? '#c084fc' : '#7c3aed';

      if (chart.options?.scales) {
        Object.values(chart.options.scales).forEach(sc => {
          if (sc.ticks) sc.ticks.color = isDark ? '#9ca3af' : textColor;
          if (sc.grid) sc.grid.display = false;
          if (sc.border) {
            sc.border.display = true;
            sc.border.color = axisColor;
            sc.border.width = 1.4;
          }
        });
      }

      if (chart.options?.plugins?.legend && chart.options.plugins.legend.display !== false) {
        chart.options.plugins.legend.position = 'bottom';
        chart.options.plugins.legend.labels = {
          ...chart.options.plugins.legend.labels,
          color: textColor,
          usePointStyle: true,
          padding: 16,
          font: { weight: '700', size: 12 }
        };
      }

      // 1. Biểu đồ cột xếp chồng OEE & Loss (#lossChart) trên nền trắng (Light) & nền tối (Dark)
      if (id === 'lossChart' && chart.data.datasets.length >= 4) {
        chart.data.datasets.at(0).backgroundColor = isDark ? '#20e3b2' : '#00798c'; // OEE Đạt
        chart.data.datasets.at(1).backgroundColor = '#ff6b00'; // A Loss
        chart.data.datasets.at(2).backgroundColor = '#181b38'; // P Loss
        chart.data.datasets.at(3).backgroundColor = isDark ? '#00798c' : '#20c997'; // Q Loss

        chart.data.datasets.forEach((ds, idx) => {
          ds.borderColor = isDark ? (idx === 0 ? '#67f2f2' : 'rgba(255, 255, 255, 0.25)') : 'rgba(255, 255, 255, 0.8)';
          ds.borderWidth = 1.2;
          ds.borderRadius = 6;
        });
      }

      if (id === 'procOeeChart' && chart.data.datasets.length >= 2) {
        const actualDs = chart.data.datasets.at(0);
        const targetDs = chart.data.datasets.at(1);
        actualDs.backgroundColor = actualDs.data.map((val, i) => {
          const t = Number(targetDs.data.at(i) || 85);
          if (!val || val <= 0) return 'rgba(148, 163, 184, 0.35)';
          return Number(val) >= t ? '#00798c' : '#ff6b00';
        });
      }

      if (id === 'dtParetoChart' || id === 'ngParetoChart') {
        if (!chart.options.layout) chart.options.layout = {};
        chart.options.layout.padding = { top: 28, left: 8, right: 12, bottom: 4 };
        const barDs = chart.data.datasets.at(0);
        const lineDs = chart.data.datasets.at(1);
        if (barDs) {
          barDs.backgroundColor = barDs.data.map((_, i) => BLUE_4_PALETTE.at(i % BLUE_4_PALETTE.length));
          barDs.borderRadius = 8;
          barDs.order = 2;
        }
        if (lineDs) {
          lineDs.borderColor = paretoLineColor;
          lineDs.backgroundColor = paretoLineColor;
          lineDs.pointBackgroundColor = isDark ? '#e879f9' : '#7c3aed';
          lineDs.pointBorderColor = isDark ? '#111216' : '#ffffff';
          lineDs.pointBorderWidth = 2;
          lineDs.pointRadius = 6;
          lineDs.order = 1;
        }
        if (chart.options.scales?.y1?.ticks) chart.options.scales.y1.ticks.color = paretoLineColor;
      }

      if (id === 'dtProcBarChart' || id === 'ngProcBarChart') {
        const barDs = chart.data.datasets.at(0);
        if (barDs) {
          barDs.backgroundColor = isDark
            ? barDs.data.map((_, i) => GREEN_NEON_PALETTE.at(i % GREEN_NEON_PALETTE.length))
            : Array.of('#059669', '#10b981', '#34d399', '#0284c7');
          barDs.borderRadius = 8;
        }
      }

      // 2. Biểu đồ đường (UPH theo ngày, OEE theo ngày, UPH công đoạn): Cyan Neon (#1cf4f4) & Tím Neon (#8b5cf6)
      if (id === 'oeeChart' || id === 'uphChart' || id === 'procUphChart') {
        const ds0 = chart.data.datasets.at(0);
        const ds1 = chart.data.datasets.at(1);

        let cyanFill = isDark ? 'rgba(28, 244, 244, 0.22)' : 'rgba(0, 121, 140, 0.14)';
        let purpleFill = isDark ? 'rgba(139, 92, 246, 0.2)' : 'rgba(124, 58, 237, 0.08)';

        if (area && isDark) {
          cyanFill = ctx.createLinearGradient(0, area.top, 0, area.bottom);
          cyanFill.addColorStop(0, 'rgba(28, 244, 244, 0.28)');
          cyanFill.addColorStop(0.75, 'rgba(28, 244, 244, 0.06)');
          cyanFill.addColorStop(1, 'rgba(28, 244, 244, 0)');

          purpleFill = ctx.createLinearGradient(0, area.top, 0, area.bottom);
          purpleFill.addColorStop(0, 'rgba(139, 92, 246, 0.25)');
          purpleFill.addColorStop(0.75, 'rgba(139, 92, 246, 0.05)');
          purpleFill.addColorStop(1, 'rgba(139, 92, 246, 0)');
        }

        if (ds0) {
          ds0.borderColor = isDark ? '#1cf4f4' : '#00798c';
          ds0.backgroundColor = cyanFill;
          ds0.fill = true;
          ds0.tension = 0.42;
          ds0.borderWidth = 3.5;
          ds0.pointRadius = 5;
          ds0.pointHoverRadius = 8;
          ds0.pointBackgroundColor = isDark ? '#1cf4f4' : '#00798c';
          ds0.pointBorderColor = isDark ? '#15161b' : '#ffffff';
          ds0.pointBorderWidth = 2;
        }

        if (ds1) {
          ds1.borderColor = isDark ? '#8b5cf6' : '#7c3aed';
          ds1.backgroundColor = purpleFill;
          ds1.borderDash = isDark ? new Array() : Array.of(6, 6);
          ds1.fill = isDark;
          ds1.tension = 0.42;
          ds1.borderWidth = 3;
          ds1.pointRadius = isDark ? 3 : 0;
          ds1.pointBackgroundColor = '#ffffff';
          ds1.pointBorderColor = '#8b5cf6';
          ds1.pointBorderWidth = 2;
        }
      }
    },
// ==================== [KẾT THÚC KHUNG JS 11B-2A] ====================

// ==================== [BẮT ĐẦU KHUNG JS 11B-2B: HIỆU ỨNG PHÁT SÁNG & NHÃN PARETO] ====================
    beforeDatasetDraw(chart, args) {
      const id = chart.canvas?.id;
      const isDark = document.body.classList.contains('dark-mode');
      if ((id === 'dtProcBarChart' || id === 'ngProcBarChart') && args.index === 0) {
        const area = chart.chartArea;
        const meta = chart.getDatasetMeta(0);
        if (area && meta && !meta.hidden) {
          const ctx = chart.ctx;
          ctx.save();
          meta.data.forEach((bar, idx) => {
            const h = bar.height || 26;
            const yTop = bar.y - h / 2;
            ctx.fillStyle = isDark ? GREEN_NEON_TRACK.at(idx % GREEN_NEON_TRACK.length) : 'rgba(16, 185, 129, 0.14)';
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(area.left, yTop, area.right - area.left, h, 8);
            else ctx.rect(area.left, yTop, area.right - area.left, h);
            ctx.fill();
          });
          ctx.restore();
        }
        if (isDark) {
          const ctx = chart.ctx;
          ctx.save();
          ctx.shadowColor = 'rgba(0, 255, 136, 0.75)';
          ctx.shadowBlur = 16;
          return;
        }
      }

      if (id === 'lossChart' || id === 'procOeeChart') {
        const ctx = chart.ctx;
        ctx.save();
        ctx.shadowColor = isDark ? 'rgba(32, 227, 178, 0.5)' : 'rgba(0, 0, 0, 0.22)';
        ctx.shadowBlur = isDark ? 16 : 8;
        ctx.shadowOffsetX = 2;
        ctx.shadowOffsetY = 3;
        return;
      }

      if (isDark && (id === 'oeeChart' || id === 'uphChart' || id === 'procUphChart')) {
        const ctx = chart.ctx;
        ctx.save();
        ctx.shadowColor = args.index === 0 ? 'rgba(28, 244, 244, 0.85)' : 'rgba(139, 92, 246, 0.75)';
        ctx.shadowBlur = args.index === 0 ? 18 : 14;
      }
    },
    afterDatasetDraw(chart, args) {
      const id = chart.canvas?.id;
      const isDark = document.body.classList.contains('dark-mode');
      if (id === 'lossChart' || id === 'procOeeChart') {
        chart.ctx.restore();
        const meta = chart.getDatasetMeta(args.index);
        if (meta && !meta.hidden) {
          const ctx = chart.ctx;
          ctx.save();
          meta.data.forEach(bar => {
            const h = Math.abs(bar.base - bar.y);
            const w = bar.width || 28;
            if (h > 4 && w > 8) {
              const xLeft = bar.x - w / 2 + 2;
              const yTop = Math.min(bar.y, bar.base) + 2;
              ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
              ctx.fillRect(xLeft, yTop, Math.max(2, w * 0.16), h - 4);
            }
          });
          ctx.restore();
        }
        return;
      }
      if (isDark && (id === 'dtProcBarChart' || id === 'ngProcBarChart' || id === 'oeeChart' || id === 'uphChart' || id === 'procUphChart')) {
        chart.ctx.restore();
      }
    },
    afterDatasetsDraw(chart) {
      const id = chart.canvas?.id;
      if (id !== 'dtParetoChart' && id !== 'ngParetoChart') return;
      const isDark = document.body.classList.contains('dark-mode');
      const paretoLineColor = isDark ? '#c084fc' : '#7c3aed';
      const ctx = chart.ctx;
      const area = chart.chartArea;
      if (!area) return;

      ctx.save();
      const y1Scale = chart.scales.y1;
      if (y1Scale) {
        const y80 = y1Scale.getPixelForValue(80);
        ctx.beginPath();
        ctx.setLineDash(Array.of(5, 5));
        ctx.strokeStyle = isDark ? 'rgba(192, 132, 252, 0.5)' : 'rgba(124, 58, 237, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.moveTo(area.left, y80);
        ctx.lineTo(area.right, y80);
        ctx.stroke();
        ctx.setLineDash(new Array());
        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = paretoLineColor;
        ctx.textAlign = 'right';
        ctx.fillText('Mốc 80%', area.right - 4, y80 - 5);
      }

      const barMeta = chart.getDatasetMeta(0);
      if (barMeta && !barMeta.hidden) {
        const suffix = id === 'dtParetoChart' ? 'p' : '';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        barMeta.data.forEach((bar, idx) => {
          const val = chart.data.datasets.at(0).data.at(idx);
          if (val > 0) {
            const h = bar.base - bar.y;
            ctx.fillStyle = h >= 24 ? '#ffffff' : (isDark ? '#3cd6d6' : '#144f82');
            ctx.fillText(val + suffix, bar.x, h >= 24 ? (bar.y + 15) : (bar.y - 8));
          }
        });
      }

      const lineMeta = chart.getDatasetMeta(1);
      if (lineMeta && !lineMeta.hidden) {
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = paretoLineColor;
        if (isDark) {
          ctx.shadowColor = 'rgba(192, 132, 252, 0.7)';
          ctx.shadowBlur = 8;
        }
        lineMeta.data.forEach((pt, idx) => {
          const pct = chart.data.datasets.at(1).data.at(idx);
          if (pct !== null && pct !== undefined) ctx.fillText(pct + '%', pt.x, pt.y - 12);
        });
      }
      ctx.restore();
    }
  });
})();
// ==================== [KẾT THÚC KHUNG JS 11B-2B] ====================
// ==================== [BẮT ĐẦU KHUNG JS BỔ SUNG: KHUNG CẢNH BÁO RIÊNG CHO TỪNG MÃ LỖI] ====================
(function initSpecificErrorAlertBanners() {
  function renderTabAlertBox(tabId, boxId, titleText, alertsHtml) {
    const tabEl = document.getElementById(tabId);
    if (!tabEl) return;

    let box = document.getElementById(boxId);
    if (!box) {
      box = document.createElement('div');
      box.id = boxId;
      const firstChild = tabEl.firstElementChild;
      if (firstChild) tabEl.insertBefore(box, firstChild);
      else tabEl.appendChild(box);
    }

    if (!alertsHtml) {
      box.style.display = 'none';
      box.innerHTML = '';
      return;
    }

    const isDark = document.body.classList.contains('dark-mode');
    box.style.cssText = `
      display: block; margin-bottom: 16px; padding: 14px 18px; border-radius: 18px;
      background: ${isDark ? 'rgba(244, 63, 94, 0.14)' : 'rgba(244, 63, 94, 0.09)'};
      border: 1.5px solid rgba(244, 63, 94, 0.55);
      box-shadow: 0 0 20px rgba(244, 63, 94, 0.18);
    `;
    box.innerHTML = `
      <div style="font-size: 13.5px; font-weight: 900; color: #f43f5e; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
        ${titleText}
      </div>
      <div style="display: flex; flex-direction: column; gap: 8px;">${alertsHtml}</div>
    `;
  }

  const origAnalyze = window.analyzeDeepDowntimeAndNg;
  window.analyzeDeepDowntimeAndNg = function(data) {
    if (typeof origAnalyze === 'function') origAnalyze(data);

    // 1. Quét các mã Downtime đang ở mức cảnh báo (MTTR > 30p hoặc Lặp lại >= 3 lần)
    const dtTbody = document.getElementById('table-dt-analysis');
    if (dtTbody) {
      const dtAlerts = new Array();
      Array.from(dtTbody.rows).forEach(row => {
        const code = row.cells.item(1)?.innerText.trim() || '';
        const name = row.cells.item(2)?.innerText.trim() || '';
        const countTxt = row.cells.item(3)?.innerText.trim() || '';
        const totalTxt = row.cells.item(4)?.innerText.trim() || '';
        const mttrTxt = row.cells.item(5)?.innerText.trim() || '0';
        const procsTxt = row.cells.item(8)?.innerText.trim() || '';

        const countNum = parseInt(countTxt) || 0;
        const mttrNum = parseFloat(mttrTxt) || 0;
        const reasons = new Array();
        if (mttrNum > 30) reasons.push(`MTTR cao (${mttrNum}p/lần > 30p)`);
        if (countNum >= 3) reasons.push(`Lặp lại nhiều (${countNum} lần)`);

        if (reasons.length > 0) {
          dtAlerts.push(`
            <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; padding:8px 12px; border-radius:12px; background:rgba(244,63,94,0.08); border:1px solid rgba(244,63,94,0.25);">
              <div style="font-size:12.5px;">
                <span class="badge-fail" style="margin-right:6px;">${code}</span>
                <strong>${name}</strong> — <span style="color:#f43f5e; font-weight:800;">${reasons.join(' & ')}</span>
                <span style="color:var(--text-sub); margin-left:6px;">(Tổng: ${totalTxt} | Công đoạn: ${procsTxt})</span>
              </div>
              <button type="button" class="action-chip-btn" onclick="navigateToAction('feedback', '${procsTxt.split(',')[0].trim()}', 'Cảnh báo Downtime ${code} (${name}): ${reasons.join(', ')}. Tổng dừng ${totalTxt}.')">🔧 Lập phiếu xử lý ➔</button>
            </div>
          `);
        }
      });
      renderTabAlertBox('tab-downtime', 'dtSpecificAlertBanner', `🚨 CẢNH BÁO RIÊNG: CÓ ${dtAlerts.length} MÃ DỪNG MÁY VƯỢT NGƯỠNG TPM CẦN XỬ LÝ NGAY`, dtAlerts.join(''));
    }

    // 2. Quét các mã Hàng Hư (NG) đang ở mức cảnh báo (Cpk < 1.00 hoặc Tỷ trọng > 30%)
    const ngTbody = document.getElementById('table-ng-analysis');
    if (ngTbody) {
      const ngAlerts = new Array();
      Array.from(ngTbody.rows).forEach(row => {
        const code = row.cells.item(1)?.innerText.trim() || '';
        const name = row.cells.item(2)?.innerText.trim() || '';
        const countTxt = row.cells.item(3)?.innerText.trim() || '';
        const qtyTxt = row.cells.item(4)?.innerText.trim() || '0';
        const cpkTxt = row.cells.item(5)?.innerText.trim() || '2.00';
        const shareTxt = row.cells.item(6)?.innerText.trim() || '0';
        const procsTxt = row.cells.item(8)?.innerText.trim() || '';

        const cpkNum = parseFloat(cpkTxt);
        const shareNum = parseFloat(shareTxt) || 0;
        const reasons = new Array();
        if (!isNaN(cpkNum) && cpkNum < 1.0) reasons.push(`Cpk mất kiểm soát (${cpkNum.toFixed(2)} < 1.00)`);
        if (shareNum >= 30) reasons.push(`Chiếm tỷ trọng lớn (${shareNum}% tổng lỗi)`);

        if (reasons.length > 0) {
          const statsPayload = `{ qty: ${parseInt(qtyTxt.replace(/[^\d]/g, '')) || 0}, share: ${shareNum}, count: ${parseInt(countTxt) || 0}, procs: new Set('${procsTxt}'.split(',').map(s=>s.trim()).filter(Boolean)) }`;
          ngAlerts.push(`
            <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; padding:8px 12px; border-radius:12px; background:rgba(244,63,94,0.08); border:1px solid rgba(244,63,94,0.25);">
              <div style="font-size:12.5px;">
                <span class="badge-fail" style="margin-right:6px;">${code}</span>
                <strong>${name}</strong> — <span style="color:#f43f5e; font-weight:800;">${reasons.join(' & ')}</span>
                <span style="color:var(--text-sub); margin-left:6px;">(SL Hư: ${qtyTxt} | Công đoạn: ${procsTxt})</span>
              </div>
              <button type="button" class="action-chip-btn" onclick="openNgSolutionModal('${code}', ${statsPayload})">💡 Xem hướng khắc phục ➔</button>
            </div>
          `);
        }
      });
      renderTabAlertBox('tab-ng', 'ngSpecificAlertBanner', `🚨 CẢNH BÁO RIÊNG: CÓ ${ngAlerts.length} MÃ LỖI HÀNG HƯ Ở MỨC NGUY HIỂM CẦN KHẮC PHỤC`, ngAlerts.join(''));
    }
  };
})();
// ==================== [KẾT THÚC KHUNG JS BỔ SUNG CẢNH BÁO RIÊNG] ====================
// ==================== [BẮT ĐẦU KHUNG JS 12A: POPUP KẾ HOẠCH XỬ LÝ DOWNTIME (TPM)] ====================
let hasAutoShownAnomalyModal = false;

window.openDtSolutionModal = function(dtCode, stats = {}) {
  const modal = document.getElementById('actionPlanModal');
  if (!modal) return;

  const found = codeDTData.find(x => String(x.Code).trim().toLowerCase() === String(dtCode).trim().toLowerCase());
  const errName = found ? found.Name : 'Chưa khai báo tên mã dừng trong Admin';
  const procStr = stats.procs ? Array.from(stats.procs).join(', ') : 'Tất cả công đoạn';
  const firstProc = stats.procs ? (Array.from(stats.procs).at(0) || '') : '';
  const mttr = stats.mttr || 0;
  const count = stats.count || 0;
  const mins = stats.mins || 0;

  let rootCauseGuess = 'Hao mòn cơ khí ngẫu nhiên hoặc thiếu kiểm tra đầu ca.';
  let actionSteps = '1. Lập tức kiểm tra cảm biến, khí nén và cơ cấu kẹp tại máy.\n2. Bổ sung vào checklist kiểm tra đầu ca (Autonomous Maintenance).\n3. Chuẩn bị sẵn phụ tùng thay nhanh (SMED) tại tủ kỹ thuật.';

  if (mttr > 30 && count >= 3) {
    rootCauseGuess = 'Lỗi mãn tính nghiêm trọng (vừa lặp lại nhiều lần, vừa mất nhiều thời gian sửa chữa).';
    actionSteps = '1. Dừng máy đánh giá lại toàn bộ cụm chi tiết gây lỗi (Why-Why Analysis).\n2. Thay mới linh kiện chuẩn thay vì sửa chữa chắp vá.\n3. Đào tạo lại thao tác chuẩn cho kỹ thuật viên trực ca.';
  } else if (mttr > 30) {
    rootCauseGuess = 'Thời gian chẩn đoán và tháo lắp sửa chữa kéo dài (MTTR > 30p/lần).';
    actionSteps = '1. Chuẩn hóa quy trình xử lý sự cố bằng hình ảnh trực quan tại máy.\n2. Sắp xếp lại dụng cụ & phụ tùng dự phòng ngay gần dây chuyền.';
  } else if (count >= 3) {
    rootCauseGuess = 'Dừng vặt lặp lại liên tục (Micro-stops), gây mất nhịp sản xuất.';
    actionSteps = '1. Vệ sinh công nghiệp, siết chặt các điểm tiếp xúc và cảm biến.\n2. Theo dõi sát trong 3 ca liên tiếp để bắt đúng thời điểm phát sinh.';
  }

  document.getElementById('apModalTitle').innerText = `⏱️ Kế Hoạch Xử Lý Downtime: ${dtCode} - ${errName}`;
  document.getElementById('apModalSub').innerText = `Phân tích độ tin cậy TPM & Liên kết truy vết ca sản xuất`;

  document.getElementById('apModalBody').innerHTML = `
    <div class="ap-summary-grid">
      <div class="ap-stat-card">
        <div class="ap-stat-label">Mã Dừng & Tên Sự Cố</div>
        <div class="ap-stat-val" style="color:#f43f5e; font-size:16px;">${dtCode} — ${errName}</div>
      </div>
      <div class="ap-stat-card">
        <div class="ap-stat-label">Tổng Phút Dừng / Tần Suất</div>
        <div class="ap-stat-val" style="color:#f97316">${mins.toLocaleString()}p <span style="font-size:13px; color:var(--text-sub);">(${count} lần)</span></div>
      </div>
      <div class="ap-stat-card">
        <div class="ap-stat-label">MTTR (TB Sửa / Lần)</div>
        <div class="ap-stat-val" style="color:${mttr > 30 ? '#f43f5e' : '#10b981'}">${mttr}p/lần</div>
      </div>
      <div class="ap-stat-card">
        <div class="ap-stat-label">Công Đoạn Ảnh Hưởng</div>
        <div class="ap-stat-val" style="font-size:14px; color:var(--text-main);">${procStr}</div>
      </div>
    </div>
    <div class="ap-section-title">📌 KẾ HOẠCH HÀNH ĐỘNG KHẮC PHỤC THEO CHUẨN TPM</div>
    <div class="table-responsive">
      <table class="modern-table">
        <thead><tr><th style="width:35%;">🔎 Nhận Định Nguyên Nhân</th><th style="width:65%;">🛠️ Kế Hoạch Hành Động Đề Xuất</th></tr></thead>
        <tbody><tr>
          <td style="font-weight:700; color:#f97316; line-height:1.5;">${rootCauseGuess}</td>
          <td style="font-weight:700; color:#10b981; line-height:1.6; white-space:pre-line;">${actionSteps}</td>
        </tr></tbody>
      </table>
    </div>`;

  const fbDraft = `[Kế hoạch xử lý Downtime: ${dtCode} - ${errName}]\n- Công đoạn: ${procStr} (${count} lần, tổng ${mins}p, MTTR: ${mttr}p/lần)\n- Nhận định: ${rootCauseGuess}\n- Hành động:\n${actionSteps}`;
  document.getElementById('btnCloseApModal').onclick = () => { modal.style.display = 'none'; };
  modal.onclick = e => { if (e.target === modal) modal.style.display = 'none'; };
  document.getElementById('btnApSendFeedback').onclick = () => { modal.style.display = 'none'; navigateToAction('feedback', firstProc, fbDraft); };
  document.getElementById('btnApViewRecords').onclick = () => {
    modal.style.display = 'none';
    if (document.getElementById('searchRecordText')) document.getElementById('searchRecordText').value = dtCode;
    navigateToAction('records', firstProc);
  };
  modal.style.display = 'flex';
};
// ==================== [KẾT THÚC KHUNG JS 12A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 12B: POPUP CẢNH BÁO BẤT THƯỜNG TOÀN DÂY CHUYỀN] ====================
window.openGlobalAnomalyModal = function(anomaliesList) {
  const modal = document.getElementById('actionPlanModal');
  if (!modal || !anomaliesList || anomaliesList.length === 0) return;

  document.getElementById('apModalTitle').innerText = `🚨 CẢNH BÁO BẤT THƯỜNG TOÀN DÂY CHUYỀN (${anomaliesList.length} VẤN ĐỀ)`;
  document.getElementById('apModalSub').innerText = `Hệ thống tự động phát hiện các chỉ số vượt ngưỡng quốc tế (OEE, MTTR, Cpk, Dữ liệu nhập)`;

  const rowsHtml = anomaliesList.map(item => `
    <tr>
      <td><span class="badge-fail">${item.group}</span></td>
      <td><strong>${item.target}</strong></td>
      <td style="color:#f43f5e; font-weight:700;">${item.issue}</td>
      <td style="color:#10b981; font-weight:700;">${item.plan}</td>
      <td><button type="button" class="action-chip-btn" onclick="${item.jumpFn}">Truy vết ➔</button></td>
    </tr>
  `).join('');

  document.getElementById('apModalBody').innerHTML = `
    <div class="table-responsive">
      <table class="modern-table">
        <thead>
          <tr>
            <th>Phân Hệ</th>
            <th>Đối Tượng / Mã</th>
            <th>Vấn Đề Bất Thường</th>
            <th>Kế Hoạch Hành Động</th>
            <th>Liên Kết</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>`;

  document.getElementById('btnCloseApModal').onclick = () => { modal.style.display = 'none'; };
  modal.onclick = e => { if (e.target === modal) modal.style.display = 'none'; };
  document.getElementById('btnApSendFeedback').onclick = () => {
    modal.style.display = 'none';
    const summary = anomaliesList.map((x, i) => `${i + 1}. [${x.group}] ${x.target}: ${x.issue} -> ${x.plan}`).join('\n');
    navigateToAction('feedback', '', `BÁO CÁO TỔNG HỢP CÁC VẤN ĐỀ BẤT THƯỜNG:\n${summary}`);
  };
  document.getElementById('btnApViewRecords').onclick = () => {
    modal.style.display = 'none';
    navigateToAction('records', '');
  };
  modal.style.display = 'flex';
};
// ==================== [KẾT THÚC KHUNG JS 12B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 12C: LIÊN KẾT SỰ KIỆN & HUY HIỆU MENU] ====================
(function bindCrossEventLinks() {
  const prevAnalyze = window.analyzeDeepDowntimeAndNg;
  window.analyzeDeepDowntimeAndNg = function(data) {
    if (typeof prevAnalyze === 'function') prevAnalyze(data);

    const globalAnomalies = new Array();
    let dtAlertCount = 0;
    let ngAlertCount = 0;

    // 1. Gắn link tương tác cho bảng Downtime
    const dtTbody = document.getElementById('table-dt-analysis');
    if (dtTbody) {
      Array.from(dtTbody.rows).forEach(row => {
        const code = row.cells.item(1)?.innerText.trim() || '';
        const name = row.cells.item(2)?.innerText.trim() || '';
        const countNum = parseInt(row.cells.item(3)?.innerText) || 0;
        const minsNum = parseInt((row.cells.item(4)?.innerText || '').replace(/[^\d]/g, '')) || 0;
        const mttrNum = parseFloat(row.cells.item(5)?.innerText) || 0;
        const procsTxt = row.cells.item(8)?.innerText.trim() || '';
        const firstProc = procsTxt.split(',').at(0)?.trim() || '';
        const statsObj = { count: countNum, mins: minsNum, mttr: mttrNum, procs: new Set(procsTxt.split(',').map(s => s.trim()).filter(Boolean)) };

        const codeCell = row.cells.item(1);
        if (codeCell) {
          codeCell.style.cursor = 'pointer';
          codeCell.onclick = () => openDtSolutionModal(code, statsObj);
        }
        const countCell = row.cells.item(3);
        if (countCell) {
          countCell.classList.add('clickable-link');
          countCell.title = 'Bấm để xem các ca bị dừng máy này';
          countCell.onclick = () => {
            if (document.getElementById('searchRecordText')) document.getElementById('searchRecordText').value = code;
            navigateToAction('records', firstProc);
          };
        }
        const procCell = row.cells.item(8);
        if (procCell && firstProc) {
          procCell.classList.add('clickable-link');
          procCell.onclick = () => navigateToAction('oee', firstProc);
        }

        if (mttrNum > 30 || countNum >= 3) {
          dtAlertCount++;
          globalAnomalies.push({
            group: '⏱️ Downtime',
            target: `${code} (${name})`,
            issue: mttrNum > 30 ? `MTTR cao (${mttrNum}p/lần)` : `Lặp lại ${countNum} lần`,
            plan: 'Kiểm tra cụm chi tiết gây lỗi, chuẩn hóa thao tác sửa & dự phòng vật tư',
            jumpFn: `document.getElementById('actionPlanModal').style.display='none'; navigateToAction('downtime', '${firstProc}');`
          });
        }
      });
    }

    // 2. Gắn link tương tác cho bảng Hàng Hư (NG)
    const ngTbody = document.getElementById('table-ng-analysis');
    if (ngTbody) {
      Array.from(ngTbody.rows).forEach(row => {
        const code = row.cells.item(1)?.innerText.trim() || '';
        const name = row.cells.item(2)?.innerText.trim() || '';
        const countNum = parseInt(row.cells.item(3)?.innerText) || 0;
        const cpkNum = parseFloat(row.cells.item(5)?.innerText);
        const shareNum = parseFloat(row.cells.item(6)?.innerText) || 0;
        const procsTxt = row.cells.item(8)?.innerText.trim() || '';
        const firstProc = procsTxt.split(',').at(0)?.trim() || '';

        const countCell = row.cells.item(3);
        if (countCell) {
          countCell.classList.add('clickable-link');
          countCell.title = 'Bấm để xem các ca phát sinh lỗi NG này';
          countCell.onclick = () => {
            if (document.getElementById('searchRecordText')) document.getElementById('searchRecordText').value = code;
            navigateToAction('records', firstProc);
          };
        }
        const procCell = row.cells.item(8);
        if (procCell && firstProc) {
          procCell.classList.add('clickable-link');
          procCell.onclick = () => navigateToAction('oee', firstProc);
        }

        if ((!isNaN(cpkNum) && cpkNum < 1.0) || shareNum >= 30) {
          ngAlertCount++;
          const foundNg = codeNGData.find(x => x.Code === code);
          const customFix = (foundNg && foundNg.Action) ? foundNg.Action : 'Siết kiểm tra mẫu đầu ca & hiệu chỉnh thông số máy';
          globalAnomalies.push({
            group: '⚠️ Hàng Hư',
            target: `${code} (${name})`,
            issue: (!isNaN(cpkNum) && cpkNum < 1.0) ? `Cpk = ${cpkNum.toFixed(2)} (< 1.00)` : `Chiếm ${shareNum}% tổng lỗi`,
            plan: customFix,
            jumpFn: `document.getElementById('actionPlanModal').style.display='none'; navigateToAction('ng', '${firstProc}');`
          });
        }
      });
    }

    // 3. Quét thêm các ca có OEE quá thấp (< 65%)
    data.forEach(r => {
      if (Number(r.OEE) > 0 && Number(r.OEE) < 65) {
        globalAnomalies.push({
          group: '📊 OEE Thấp',
          target: `${String(r.Date).substring(0, 10)} (${r.Shift} - ${r.Process})`,
          issue: `OEE chỉ đạt ${r.OEE}% (< 65%)`,
          plan: 'Xem phân tích tổn thất A/P/Q Loss và điều phối kỹ thuật hỗ trợ ca',
          jumpFn: `document.getElementById('actionPlanModal').style.display='none'; navigateToAction('oee', '${r.Process}');`
        });
      }
    });

    // 4. Cập nhật huy hiệu số đếm cảnh báo & nút Chuông Cảnh Báo trên Menu
    const btnDt = document.getElementById('btn-downtime');
    const btnNg = document.getElementById('btn-ng');
    if (btnDt) {
      btnDt.innerHTML = dtAlertCount > 0
        ? `⏱️ Downtime <span style="background:#f43f5e; color:#fff; padding:1px 7px; border-radius:999px; font-size:11px; margin-left:4px;">${dtAlertCount}</span>`
        : '⏱️ Downtime';
    }
    if (btnNg) {
      btnNg.innerHTML = ngAlertCount > 0
        ? `⚠️ Hàng Hư <span style="background:#f43f5e; color:#fff; padding:1px 7px; border-radius:999px; font-size:11px; margin-left:4px;">${ngAlertCount}</span>`
        : '⚠️ Hàng Hư';
    }

    const navBar = document.querySelector('.pill-nav');
    if (navBar) {
      let bellBtn = document.getElementById('btnGlobalAnomalyBell');
      if (globalAnomalies.length > 0) {
        if (!bellBtn) {
          bellBtn = document.createElement('button');
          bellBtn.type = 'button';
          bellBtn.id = 'btnGlobalAnomalyBell';
          bellBtn.className = 'pill-btn neon-blink-red';
          bellBtn.style.cssText = 'background:rgba(244,63,94,0.18); color:#f43f5e; border-color:#f43f5e;';
          navBar.appendChild(bellBtn);
        }
        bellBtn.innerHTML = `🚨 Cảnh Báo (${globalAnomalies.length})`;
        bellBtn.onclick = () => openGlobalAnomalyModal(globalAnomalies);

        if (!hasAutoShownAnomalyModal && data.length > 0) {
          hasAutoShownAnomalyModal = true;
          setTimeout(() => openGlobalAnomalyModal(globalAnomalies), 600);
        }
      } else if (bellBtn) {
        bellBtn.remove();
      }
    }
  };
})();
// ==================== [KẾT THÚC KHUNG JS 12C] ====================
// ==================== [BẮT ĐẦU KHUNG JS BỔ SUNG: NÂNG CẤP ĐỒNG BỘ 4 THẺ KPI DOWNTIME] ====================
(function upgradeAllFourDowntimeCards() {
  function setCardBottomBadge(valElId, badgeId, badgeClass, text) {
    const valEl = document.getElementById(valElId);
    if (!valEl || !valEl.parentElement) return;
    let badge = document.getElementById(badgeId);
    if (!badge) {
      badge = document.createElement('span');
      badge.id = badgeId;
      badge.className = `loss-badge ${badgeClass}`;
      valEl.parentElement.appendChild(badge);
    }
    badge.className = `loss-badge ${badgeClass}`;
    badge.innerText = text;
  }

  const prevAnalyze = window.analyzeDeepDowntimeAndNg;
  window.analyzeDeepDowntimeAndNg = function(data) {
    if (typeof prevAnalyze === 'function') prevAnalyze(data);

    let totalPlanMin = 0;
    let totalDownMin = 0;
    let maxSingleDown = 0;

    (data || []).forEach(r => {
      const p = Number(r.PlanTime_Min || 0);
      const d = Number(r.DownTime_Min || 0);
      totalPlanMin += p;
      totalDownMin += d;
      if (d > maxSingleDown) maxSingleDown = d;
    });
    const totalRunMin = Math.max(0, totalPlanMin - totalDownMin);

    // 1. Thẻ 1: Tổng Dừng Ngoài Kế Hoạch (Plan + Chạy máy)
    const countEl = document.getElementById('dt-kpi-count');
    if (countEl) {
      const matchEvents = countEl.innerText.match(/^(\d+\s*lần\s*dừng)/i);
      const eventStr = matchEvents ? matchEvents[1] : countEl.innerText.split('(')[0].trim();
      countEl.innerText = `${eventStr} • Plan: ${totalPlanMin.toLocaleString()}p`;
      setCardBottomBadge('dt-kpi-total', 'dt-kpi-run-badge', 'loss-cyan', `Chạy máy: ${totalRunMin.toLocaleString()}p (${(totalRunMin / 60).toFixed(1)}h)`);
    }

    // 2. Thẻ 2: MTTR (Chuẩn TPM & Ca dừng dài nhất)
    const mttrVal = parseFloat(document.getElementById('dt-kpi-plan')?.innerText) || 0;
    const mttrBadgeClass = mttrVal > 30 ? 'loss-sky' : (mttrVal > 15 ? 'loss-ocean' : 'loss-cyan');
    setCardBottomBadge('dt-kpi-plan', 'dt-kpi-mttr-badge', mttrBadgeClass, `Chuẩn < 15p • Dài nhất: ${maxSingleDown}p`);

    // 3. Thẻ 3: Top 1 Mã Dừng Máy (Số lần lặp + Công đoạn + Click mở Popup xử lý)
    const topCodeTxt = (document.getElementById('dt-kpi-top-code')?.innerText || '').split('(')[0].trim();
    const dtFirstRow = document.getElementById('table-dt-analysis')?.rows.item(0);
    if (dtFirstRow && topCodeTxt && topCodeTxt !== '-') {
      const topCount = parseInt(dtFirstRow.cells.item(3)?.innerText) || 1;
      const topMins = parseInt((dtFirstRow.cells.item(4)?.innerText || '').replace(/[^\d]/g, '')) || 0;
      const topMttr = parseFloat(dtFirstRow.cells.item(5)?.innerText) || 0;
      const topProcs = dtFirstRow.cells.item(8)?.innerText.trim() || '';
      setCardBottomBadge('dt-kpi-top-code', 'dt-kpi-top-badge', 'loss-navy', `${topCount} lần • ${topProcs}`);

      const topCard = document.getElementById('dt-kpi-top-code')?.closest('.kpi-subcard');
      if (topCard) {
        topCard.style.cursor = 'pointer';
        topCard.title = 'Bấm để xem kế hoạch khắc phục mã dừng máy này';
        topCard.onclick = () => {
          if (typeof window.openDtSolutionModal === 'function') {
            window.openDtSolutionModal(topCodeTxt, { count: topCount, mins: topMins, mttr: topMttr, procs: new Set(topProcs.split(',').map(s => s.trim())) });
          }
        };
      }
    } else {
      setCardBottomBadge('dt-kpi-top-code', 'dt-kpi-top-badge', 'loss-cyan', 'Vận hành ổn định');
    }

    // 4. Thẻ 4: MTBF (Tách Ai xuống nhãn dưới để hết bị cắt chữ ...)
    const mtbfSubEl = document.getElementById('dt-kpi-mtbf-sub');
    if (mtbfSubEl) {
      const parts = mtbfSubEl.innerText.split('|');
      const statusOnly = parts.at(0).trim();
      const aiText = parts.at(1) ? parts.at(1).trim() : 'Ai: 100%';
      mtbfSubEl.innerText = statusOnly;
      setCardBottomBadge('dt-kpi-avg', 'dt-kpi-mtbf-badge', 'loss-cyan', `Sẵn sàng nội tại (${aiText})`);
    }
  };
})();
// ==================== [KẾT THÚC KHUNG JS BỔ SUNG] ====================
// ==================== [BẮT ĐẦU KHUNG JS 13A: TRA CỨU PROJECT, PRICE ($) & BẢNG ADMIN] ====================
(function initProjectAndPriceModule() {
  window.lookupProcessProjectSpec = function(procName, projName) {
    const pNorm = String(procName || '').trim().toLowerCase();
    const jNorm = String(projName || '').trim().toLowerCase();
    let match = adminData.find(x =>
      String(x.Process || '').trim().toLowerCase() === pNorm &&
      String(x.Project || '').trim().toLowerCase() === jNorm
    );
    if (!match) {
      match = adminData.find(x => String(x.Process || '').trim().toLowerCase() === pNorm);
    }
    const spec = match || { Process: procName, Project: projName, CycleTime_Sec: 10, Price: 0, TargetOEE: 85 };
    const ct = Number(spec.CycleTime_Sec || 10);
    return {
      ...spec,
      CycleTime_Sec: ct,
      TargetUPH: ct > 0 ? +(3600 / ct).toFixed(1) : 0,
      Price: Number(spec.Price || 0)
    };
  };

  function injectProjectSelectors() {
    const inpProc = document.getElementById('inpProcess');
    if (inpProc && !document.getElementById('inpProject')) {
      const grp = document.createElement('div');
      grp.className = 'form-group';
      grp.innerHTML = `<label>Project (Dự án)</label><select id="inpProject" class="modern-input bold-input"></select>`;
      inpProc.closest('.form-group')?.after(grp);

      inpProc.addEventListener('change', () => syncProjectOptionsForInput(inpProc.value));
      document.getElementById('inpProject')?.addEventListener('change', updateLiveSpecPreview);
    }

    const filterProc = document.getElementById('filterProcess');
    if (filterProc && !document.getElementById('filterProject')) {
      const sel = document.createElement('select');
      sel.id = 'filterProject';
      sel.className = 'pill-select';
      sel.innerHTML = '<option value="ALL">Tất cả Project</option>';
      sel.addEventListener('change', applyFilters);
      filterProc.after(sel);
    }
  }

  function updateLiveSpecPreview() {
    const proc = document.getElementById('inpProcess')?.value || '';
    const proj = document.getElementById('inpProject')?.value || '';
    const spec = window.lookupProcessProjectSpec(proc, proj);
    let badge = document.getElementById('liveSpecPreviewBadge');
    const projSel = document.getElementById('inpProject');
    if (projSel && !badge) {
      badge = document.createElement('span');
      badge.id = 'liveSpecPreviewBadge';
      badge.style.cssText = 'font-size:11.5px; font-weight:700; color:#10b981; margin-top:2px;';
      projSel.parentElement.appendChild(badge);
    }
    if (badge) {
      badge.innerText = `C/T: ${spec.CycleTime_Sec}s | UPH chuẩn: ${spec.TargetUPH} | Giá: $${spec.Price.toFixed(2)}`;
    }
  }

  function syncProjectOptionsForInput(selectedProc) {
    const inpProj = document.getElementById('inpProject');
    if (!inpProj) return;
    const curVal = inpProj.value;
    const matchedProjects = Array.from(new Set(
      adminData
        .filter(x => String(x.Process || '').trim().toLowerCase() === String(selectedProc || '').trim().toLowerCase())
        .map(x => String(x.Project || '').trim())
        .filter(Boolean)
    ));
    inpProj.innerHTML = matchedProjects.length > 0
      ? matchedProjects.map(p => `<option value="${p}">${p}</option>`).join('')
      : '<option value="">-- Mặc định --</option>';
    if (curVal && matchedProjects.includes(curVal)) inpProj.value = curVal;
    updateLiveSpecPreview();
  }

  window.populateDropdowns = function() {
    injectProjectSelectors();
    if (!Array.isArray(adminData)) adminData = new Array();

    const uniqueProcs = Array.from(new Set(adminData.map(x => String(x.Process || '').trim()).filter(Boolean)));
    const uniqueProjs = Array.from(new Set(adminData.map(x => String(x.Project || '').trim()).filter(Boolean)));

    const filterProc = document.getElementById('filterProcess');
    const filterProj = document.getElementById('filterProject');
    const inpProc = document.getElementById('inpProcess');
    const fbProc = document.getElementById('fbProcess');

    if (filterProc) {
      const cur = filterProc.value;
      filterProc.innerHTML = '<option value="ALL">Tất cả công đoạn</option>' + uniqueProcs.map(p => `<option value="${p}">${p}</option>`).join('');
      if (cur) filterProc.value = cur;
    }
    if (filterProj) {
      const cur = filterProj.value;
      filterProj.innerHTML = '<option value="ALL">Tất cả Project</option>' + uniqueProjs.map(p => `<option value="${p}">${p}</option>`).join('');
      if (cur) filterProj.value = cur;
    }
    if (inpProc) {
      const cur = inpProc.value;
      inpProc.innerHTML = uniqueProcs.map(p => `<option value="${p}">${p}</option>`).join('');
      if (cur && uniqueProcs.includes(cur)) inpProc.value = cur;
      syncProjectOptionsForInput(inpProc.value);
    }
    if (fbProc) {
      const cur = fbProc.value;
      fbProc.innerHTML = uniqueProcs.map(p => `<option value="${p}">${p}</option>`).join('');
      if (cur && uniqueProcs.includes(cur)) fbProc.value = cur;
    }
  };

  const origRenderAdmin = window.renderAllAdminTables;
  window.renderAllAdminTables = function() {
    if (typeof origRenderAdmin === 'function') origRenderAdmin();
    const tbProc = document.getElementById('table-admin');
    if (!tbProc) return;
    tbProc.innerHTML = '';
    adminData.forEach((item, idx) => {
      const ct = Number(item.CycleTime_Sec || 0);
      const autoUph = ct > 0 ? +(3600 / ct).toFixed(1) : 0;
      const tr = tbProc.insertRow();
      tr.insertCell().innerHTML = `<input type="text" value="${item.Process || ''}" class="modern-input ed-p" style="font-weight:700">`;
      tr.insertCell().innerHTML = `<input type="text" value="${item.Project || ''}" placeholder="VD: Lumbar" class="modern-input ed-proj" style="font-weight:700; color:#3cd6d6;">`;
      tr.insertCell().innerHTML = `<input type="number" step="0.1" value="${ct}" class="modern-input ed-c">`;
      tr.insertCell().innerHTML = `<input type="number" step="0.01" value="${item.Price || 0}" placeholder="0.00" class="modern-input ed-price" style="font-weight:700; color:#10b981;">`;
      tr.insertCell().innerHTML = `<span class="badge-pass ed-uph-auto">${autoUph}</span>`;
      tr.insertCell().innerHTML = `<input type="number" value="${item.TargetOEE || 85}" class="modern-input ed-o">`;
      tr.insertCell().innerHTML = `<button type="button" class="del-btn">Xóa</button>`;

      tr.querySelector('.ed-p').onchange = e => { isEditingAdmin = true; adminData.at(idx).Process = e.target.value.trim(); populateDropdowns(); };
      tr.querySelector('.ed-proj').onchange = e => { isEditingAdmin = true; adminData.at(idx).Project = e.target.value.trim(); populateDropdowns(); };
      tr.querySelector('.ed-c').onchange = e => {
        isEditingAdmin = true;
        const newCt = Number(e.target.value);
        adminData.at(idx).CycleTime_Sec = newCt;
        adminData.at(idx).TargetUPH = newCt > 0 ? +(3600 / newCt).toFixed(1) : 0;
        tr.querySelector('.ed-uph-auto').innerText = adminData.at(idx).TargetUPH;
      };
      tr.querySelector('.ed-price').onchange = e => { isEditingAdmin = true; adminData.at(idx).Price = Number(e.target.value); };
      tr.querySelector('.ed-o').onchange = e => { isEditingAdmin = true; adminData.at(idx).TargetOEE = Number(e.target.value); };
      tr.querySelector('.del-btn').onclick = () => { isEditingAdmin = true; adminData.splice(idx, 1); renderAllAdminTables(); populateDropdowns(); };
    });
  };
// ==================== [KẾT THÚC KHUNG JS 13A] ====================

// ==================== [BẮT ĐẦU KHUNG JS 13B: EXCEL 4 CỘT & NÚT XÓA TOÀN BỘ DỮ LIỆU CŨ] ====================
  document.addEventListener('DOMContentLoaded', () => {
    injectProjectSelectors();

    // 1. Nút + Thêm Công đoạn | Project | CT | Price ($)
    const oldAddBtn = document.getElementById('btnAddAdmin');
    if (oldAddBtn) {
      const newAddBtn = oldAddBtn.cloneNode(true);
      oldAddBtn.parentNode.replaceChild(newAddBtn, oldAddBtn);
      newAddBtn.addEventListener('click', () => {
        const proc = document.getElementById('admProcess')?.value.trim() || '';
        const proj = document.getElementById('admProject')?.value.trim() || '';
        const cyc = Number(document.getElementById('admCycle')?.value || 0);
        const price = Number(document.getElementById('admPrice')?.value || 0);
        if (!proc || cyc <= 0) return alert("Nhập đủ Tên công đoạn và Cycle time!");

        isEditingAdmin = true;
        const autoUph = +(3600 / cyc).toFixed(1);
        const idx = adminData.findIndex(x => x.Process.toLowerCase() === proc.toLowerCase() && (x.Project || '').toLowerCase() === proj.toLowerCase());
        const rec = { Process: proc, Project: proj, CycleTime_Sec: cyc, TargetUPH: autoUph, Price: price, TargetOEE: 85 };
        if (idx > -1) adminData.splice(idx, 1, rec); else adminData.push(rec);

        renderAllAdminTables();
        populateDropdowns();
        Array.of('admProcess', 'admProject', 'admCycle', 'admPrice').forEach(id => { if (document.getElementById(id)) document.getElementById(id).value = ''; });
      });
    }

    // 2. Nạp Excel 4 cột: Cột A (Công đoạn) | Cột B (Project) | Cột C (Cycle Time) | Cột D (Price $)
    const oldExcelInp = document.getElementById('excelProcInput');
    if (oldExcelInp) {
      const newExcelInp = oldExcelInp.cloneNode(true);
      oldExcelInp.parentNode.replaceChild(newExcelInp, oldExcelInp);
      newExcelInp.addEventListener('change', function(e) {
        const file = e.target.files.item(0); if (!file) return;
        isEditingAdmin = true;
        const reader = new FileReader();
        reader.onload = evt => {
          if (typeof XLSX !== 'undefined') {
            const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array' });
            const rows = XLSX.utils.sheet_to_json(Object.values(wb.Sheets).at(0), { header: 1, defval: '' });
            let count = 0;
            rows.forEach(r => {
              const p = String(r.at(0) || '').trim();
              const proj = String(r.at(1) || '').trim();
              const cyc = Number(r.at(2));
              const price = Number(String(r.at(3) || '0').replace(/[^0-9.-]/g, ''));
              if (!p || p.toLowerCase().includes('công đoạn') || isNaN(cyc) || cyc <= 0) return;

              const autoUph = +(3600 / cyc).toFixed(1);
              const rec = { Process: p, Project: proj, CycleTime_Sec: cyc, TargetUPH: autoUph, Price: isNaN(price) ? 0 : price, TargetOEE: 85 };
              const idx = adminData.findIndex(x => x.Process.toLowerCase() === p.toLowerCase() && (x.Project || '').toLowerCase() === proj.toLowerCase());
              if (idx > -1) adminData.splice(idx, 1, rec); else adminData.push(rec);
              count++;
            });
            renderAllAdminTables();
            populateDropdowns();
            alert(`✅ Đã nạp ${count} dòng (Công đoạn | Project | CT | Price $)! Bấm 'Lưu Toàn Bộ Lên Google Sheet' để đồng bộ.`);
          }
          e.target.value = '';
        };
        reader.readAsArrayBuffer(file);
      });
    }

    // 3. Nút Xóa Toàn Bộ Dữ Liệu Sản Xuất Cũ (Reset Data)
    document.getElementById('btnResetAllProdData')?.addEventListener('click', async () => {
      if (!confirm("⚠️ CẢNH BÁO: Bạn có chắc muốn XÓA VĨNH VIỄN toàn bộ dữ liệu sản xuất cũ (sheet Data) để bắt đầu nhập theo chuẩn mới không?")) return;
      if (!confirm("❗ Xác nhận lần 2: Toàn bộ lịch sử sản xuất cũ sẽ bị xóa sạch và không thể khôi phục! Tiếp tục?")) return;

      const btn = document.getElementById('btnResetAllProdData');
      btn.disabled = true; btn.innerText = "⏳ Đang xóa dữ liệu cũ...";
      try {
        rawData = new Array();
        localStorage.removeItem(CACHE_STORAGE_KEY);
        if (API_URL) {
          const formBody = new URLSearchParams();
          formBody.append('payload', JSON.stringify({ action: 'clearAllProduction' }));
          await fetch(API_URL, { method: 'POST', mode: 'no-cors', body: formBody });
        }
        applyFilters();
        alert("✅ Đã xóa sạch toàn bộ dữ liệu sản xuất cũ! Bây giờ bạn có thể bắt đầu nhập dữ liệu theo chuẩn Công đoạn + Project mới.");
      } catch (err) {
        alert("❌ Lỗi khi xóa dữ liệu: " + err.message);
      } finally {
        btn.disabled = false; btn.innerText = "🧨 Xóa Toàn Bộ Dữ Liệu Cũ (Sheet Data)";
      }
    });
  });
})();
// ==================== [KẾT THÚC KHUNG JS 13B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 14: GỢI Ý GIẢI LAO & OUTPUT THỰC TẾ (CẬP NHẬT TỨC THÌ)] ====================
(function initSmartInputHints() {
  function getOrCreateHint(targetEl, hintId) {
    if (!targetEl) return null;
    const container = targetEl.closest('.form-group') || targetEl.parentElement;
    if (!container) return null;
    let hint = document.getElementById(hintId);
    if (!hint) {
      hint = document.createElement('div');
      hint.id = hintId;
      hint.style.cssText = 'font-size: 11.5px; font-weight: 700; margin-top: 5px; line-height: 1.4;';
      container.appendChild(hint);
    }
    return hint;
  }

  function calcTableMinutes(tbodyId, startCls, endCls, breakCls) {
    let sum = 0;
    document.querySelectorAll(`#${tbodyId} tr`).forEach(tr => {
      const st = tr.querySelector(`.${startCls}`)?.value || '';
      const en = tr.querySelector(`.${endCls}`)?.value || '';
      const br = Number(tr.querySelector(`.${breakCls}`)?.value || 0);
      if (st && en && typeof calcMinutes === 'function') {
        sum += calcMinutes(st, en, br);
      }
    });
    return sum;
  }

  window.updateSmartHints = function() {
    const shiftEl = document.getElementById('inpShift');
    const startEl = document.getElementById('outStartTime');
    const endEl = document.getElementById('outEndTime');
    const breakEl = document.getElementById('outBreakMin');
    const goodEl = document.getElementById('inpGoodQty');
    const procEl = document.getElementById('inpProcess');
    const projEl = document.getElementById('inpProject');
    if (!shiftEl || !startEl || !endEl || !breakEl || !goodEl) return;

    const shiftVal = shiftEl.value;
    const rawSpan = typeof calcMinutes === 'function' ? calcMinutes(startEl.value, endEl.value, 0) : 0;

    // 1. Gợi ý thời gian Giải lao / Ăn cơm theo Ca
    let sugBreak = 90;
    let shiftLabel = 'Ca 1 (6AM–6PM)';
    if (shiftVal === 'CA2') {
      sugBreak = 105;
      shiftLabel = 'Ca 2 (6PM–6AM)';
    } else if (shiftVal === 'HC') {
      sugBreak = 60;
      shiftLabel = 'Hành chính';
    } else if (rawSpan > 0 && rawSpan <= 540) {
      sugBreak = 30;
      shiftLabel = 'Ca 8 tiếng';
    }

    const breakHint = getOrCreateHint(breakEl, 'hintBreakTime');
    if (breakHint) {
      const curBr = Number(breakEl.value || 0);
      const isDiff = curBr !== sugBreak;
      breakHint.style.color = isDiff ? '#f59e0b' : '#10b981';
      breakHint.innerHTML = isDiff
        ? `💡 Gợi ý ${shiftLabel}: <strong>${sugBreak}p</strong> <button type="button" id="btnApplySugBreak" style="margin-left:4px; padding:1px 7px; border-radius:999px; border:1px solid #f59e0b; background:rgba(245,158,11,0.15); color:#f59e0b; font-size:10.5px; font-weight:800; cursor:pointer;">Áp dụng</button>`
        : `✅ Chuẩn giải lao ${shiftLabel}: ${sugBreak}p`;

      document.getElementById('btnApplySugBreak')?.addEventListener('click', () => {
        breakEl.value = sugBreak;
        window.updateSmartHints();
      });
    }

    // 2. Tính thời gian chạy máy thực tế sau khi trừ Giải lao, Downtime & Plan Downtime
    const shiftNetMin = typeof calcMinutes === 'function' ? calcMinutes(startEl.value, endEl.value, Number(breakEl.value || 0)) : 0;
    const dtMin = calcTableMinutes('dtBody', 'dt-start', 'dt-end', 'dt-break');
    const planDtMin = calcTableMinutes('planDtBody', 'pdt-start', 'pdt-end', 'pdt-break');
    const actualRunMin = Math.max(0, shiftNetMin - dtMin - planDtMin);

    const procName = procEl?.value || '';
    const projName = projEl?.value || '';
    const spec = typeof window.lookupProcessProjectSpec === 'function'
      ? window.lookupProcessProjectSpec(procName, projName)
      : { CycleTime_Sec: 10, TargetOEE: 85 };

    const ct = Number(spec.CycleTime_Sec || 10);
    const stdOutput100 = ct > 0 ? Math.floor((actualRunMin * 60) / ct) : 0;
    const targetOeePct = Number(spec.TargetOEE || 85);
    const targetOutputOee = Math.round(stdOutput100 * (targetOeePct / 100));

    goodEl.placeholder = stdOutput100 > 0 ? `Chuẩn 100%: ${stdOutput100}` : 'VD: 1480';

    const outHint = getOrCreateHint(goodEl, 'hintOutputTarget');
    if (outHint) {
      outHint.style.color = '#3cd6d6';
      outHint.innerHTML = `
        ⚡ Chạy thực tế: <strong>${actualRunMin}p</strong> <span style="opacity:0.8;">(Ca ${shiftNetMin}p − DT ${dtMin}p − PlanDT ${planDtMin}p)</span><br>
        🎯 Gợi ý Output (C/T ${ct}s): <strong style="color:#10b981;">${stdOutput100.toLocaleString()} pcs</strong> <span style="color:#a78bfa;">(Target ${targetOeePct}%: ${targetOutputOee.toLocaleString()} pcs)</span>
      `;
    }
  };

  function applyShiftPreset(shiftVal) {
    const startEl = document.getElementById('outStartTime');
    const endEl = document.getElementById('outEndTime');
    const breakEl = document.getElementById('outBreakMin');
    if (!startEl || !endEl || !breakEl) return;

    if (shiftVal === 'CA1') {
      startEl.value = '06:00';
      endEl.value = '18:00';
      breakEl.value = 90;
    } else if (shiftVal === 'CA2') {
      startEl.value = '18:00';
      endEl.value = '06:00';
      breakEl.value = 105;
    } else if (shiftVal === 'HC') {
      startEl.value = '08:00';
      endEl.value = '17:00';
      breakEl.value = 60;
    }
    window.updateSmartHints();
  }

  // Lắng nghe trực tiếp trên document (chạy ngay cả sau khi DOM đã tải xong)
  document.addEventListener('change', e => {
    const t = e.target;
    if (!t || !t.closest('#tab-input')) return;
    if (t.id === 'inpShift') applyShiftPreset(t.value);
    else setTimeout(window.updateSmartHints, 40);
  });

  document.addEventListener('input', e => {
    if (e.target && e.target.closest('#tab-input')) {
      setTimeout(window.updateSmartHints, 40);
    }
  });

  document.addEventListener('click', e => {
    const t = e.target;
    if (t && t.closest('#tab-input') && (t.classList.contains('del-btn') || t.id?.startsWith('btnAdd'))) {
      setTimeout(window.updateSmartHints, 60);
    }
  });

  // Chạy ngay lập tức lúc khởi tạo
  const shiftEl = document.getElementById('inpShift');
  if (shiftEl && typeof editingRecordMode !== 'undefined' && !editingRecordMode) {
    applyShiftPreset(shiftEl.value || 'CA1');
  } else {
    window.updateSmartHints();
  }
})();
// ==================== [KẾT THÚC KHUNG JS 14] ====================

// ==================== [BẮT ĐẦU KHUNG JS 15: KIỂM SOÁT GIỜ DỪNG & CẬP NHẬT LẠI OUTPUT NGAY] ====================
(function initShiftTimeGuard() {
  function toMins(tStr) {
    if (!tStr || !tStr.includes(':')) return -1;
    const p = tStr.split(':').map(Number);
    return p.at(0) * 60 + p.at(1);
  }

  function isTimeInsideShift(tStr, sShift, eShift) {
    const t = toMins(tStr);
    const s = toMins(sShift);
    const e = toMins(eShift);
    if (t < 0 || s < 0 || e < 0) return true;
    if (s < e) return t >= s && t <= e;
    if (s > e) return t >= s || t <= e;
    return true;
  }

  function validateRow(tr, sShift, eShift, autoFix) {
    const stInp = tr.querySelector('.dt-start, .pdt-start');
    const enInp = tr.querySelector('.dt-end, .pdt-end');
    if (!stInp || !enInp) return { ok: true, changed: false };

    const s = toMins(sShift);
    const e = toMins(eShift);
    const isDayShift = s >= 0 && e > s;
    let didAutoFix = false;

    if (isDayShift) {
      stInp.min = sShift;
      stInp.max = eShift;
      enInp.min = stInp.value && isTimeInsideShift(stInp.value, sShift, eShift) ? stInp.value : sShift;
      enInp.max = eShift;
    } else {
      stInp.removeAttribute('min');
      stInp.removeAttribute('max');
      enInp.removeAttribute('min');
      enInp.removeAttribute('max');
    }

    let errMsg = '';
    const checkSingle = (inp, label) => {
      if (!inp.value) return;
      if (!isTimeInsideShift(inp.value, sShift, eShift)) {
        if (autoFix && isDayShift) {
          const mins = toMins(inp.value);
          if (mins > e) {
            const amMins = mins - 720;
            if (amMins >= s && amMins <= e) {
              const hh = String(Math.floor(amMins / 60)).padStart(2, '0');
              const mm = String(amMins % 60).padStart(2, '0');
              const oldVal = inp.value;
              inp.value = `${hh}:${mm}`;
              didAutoFix = true;
              errMsg = `💡 Đã tự đổi ${oldVal} (PM) thành ${inp.value} (AM) cho đúng khung Ca ngày (${sShift}–${eShift})!`;
              return;
            }
          }
        }
        errMsg = `🚨 Giờ ${label} (${inp.value}) nằm ngoài khung ca (${sShift}–${eShift})!`;
      }
    };

    checkSingle(stInp, 'Bắt đầu');
    checkSingle(enInp, 'Kết thúc');

    if (!errMsg && stInp.value && enInp.value) {
      const ds = toMins(stInp.value);
      const de = toMins(enInp.value);
      if (isDayShift && de < ds) {
        errMsg = `🚨 Giờ Kết thúc (${enInp.value}) phải sau giờ Bắt đầu (${stInp.value})!`;
      } else if (s > e) {
        const normDs = ds >= s ? ds - s : ds + (1440 - s);
        const normDe = de >= s ? de - s : de + (1440 - s);
        if (normDe < normDs) {
          errMsg = `🚨 Giờ Kết thúc (${enInp.value}) sai thứ tự trong Ca đêm (${sShift}–${eShift})!`;
        }
      }
    }

    let errTag = tr.querySelector('.dt-time-err');
    const isHardError = errMsg.startsWith('🚨');

    if (errMsg) {
      stInp.style.borderColor = isHardError ? '#f43f5e' : '#f59e0b';
      enInp.style.borderColor = isHardError ? '#f43f5e' : '#f59e0b';
      if (!errTag) {
        errTag = document.createElement('div');
        errTag.className = 'dt-time-err';
        errTag.style.cssText = 'font-size:11.5px; font-weight:800; margin-top:5px; line-height:1.35;';
        enInp.parentElement.appendChild(errTag);
      }
      errTag.style.color = isHardError ? '#f43f5e' : '#f59e0b';
      errTag.innerText = errMsg;
    } else {
      stInp.style.borderColor = '';
      enInp.style.borderColor = '';
      if (errTag) errTag.remove();
    }

    return { ok: !isHardError, changed: didAutoFix };
  }

  function validateAllRows(autoFix = false) {
    const sShift = document.getElementById('outStartTime')?.value || '';
    const eShift = document.getElementById('outEndTime')?.value || '';
    let allOk = true;
    let anyChanged = false;
    document.querySelectorAll('#dtBody tr, #planDtBody tr').forEach(tr => {
      const res = validateRow(tr, sShift, eShift, autoFix);
      if (!res.ok) allOk = false;
      if (res.changed) anyChanged = true;
    });
    // Kích hoạt tính lại Gợi ý Output ngay sau khi tự động đổi PM -> AM
    if (anyChanged) {
      document.getElementById('outBreakMin')?.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return allOk;
  }

  document.addEventListener('change', e => {
    const t = e.target;
    if (t && t.matches('#outStartTime, #outEndTime, #inpShift, .dt-start, .dt-end, .pdt-start, .pdt-end')) {
      setTimeout(() => validateAllRows(true), 20);
    }
  }, true);

  document.addEventListener('input', e => {
    const t = e.target;
    if (t && t.matches('.dt-start, .dt-end, .pdt-start, .pdt-end')) {
      validateAllRows(false);
    }
  }, true);

  document.addEventListener('submit', e => {
    if (e.target && e.target.id === 'prodForm') {
      if (!validateAllRows(false)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert("❌ Không thể lưu! Thời gian Downtime / Plan Downtime đang nằm ngoài khung giờ làm việc của ca. Vui lòng sửa lại các ô viền đỏ.");
      }
    }
  }, true);

  validateAllRows(true);
})();
// ==================== [KẾT THÚC KHUNG JS 15] ====================
// ==================== [BẮT ĐẦU KHUNG JS FIX: SỬA CHUYỂN TAB MOBILE, XÓA CACHE CŨ & TẢI NHANH] ====================
(function fixMobileTabsAndPurgeOldCache() {
  // 1. Gắn lại sự kiện chuyển Tab an toàn cho cả chuột máy tính & cảm ứng điện thoại
  function bindMobileSafeTabs() {
    document.querySelectorAll('.pill-btn[data-tab]').forEach(btn => {
      const freshBtn = btn.cloneNode(true);
      btn.parentNode.replaceChild(freshBtn, btn);

      const switchTabHandler = function(e) {
        if (e) e.preventDefault();
        const tabName = this.getAttribute('data-tab');
        if (!tabName) return;
        if (tabName === 'admin' && typeof verifyEditPassword === 'function' && !verifyEditPassword()) return;

        const targetEl = document.getElementById('tab-' + tabName);
        if (!targetEl) return;

        document.querySelectorAll('.tab-content').forEach(el => { el.style.display = 'none'; });
        document.querySelectorAll('.pill-btn').forEach(el => { el.classList.remove('active'); });

        targetEl.style.display = 'block';
        this.classList.add('active');

        const filterBar = document.getElementById('filterBar');
        if (filterBar) {
          filterBar.style.display = Array.of('oee', 'uph', 'downtime', 'ng', 'records').includes(tabName) ? 'flex' : 'none';
        }
        if (typeof applyFilters === 'function') applyFilters();
      };

      freshBtn.addEventListener('click', switchTabHandler);
    });
  }

  // 2. Xóa sạch cache dữ liệu cũ chứa tên công đoạn kèm ngoặc đơn "(Lumbar)" nếu đã chuyển sang chuẩn mới
  try {
    const rawCache = localStorage.getItem('oee_dashboard_cache_v1');
    if (rawCache && rawCache.includes('Punching (Lumbar)')) {
      localStorage.removeItem('oee_dashboard_cache_v1');
      if (Array.isArray(window.adminData)) {
        window.adminData = window.adminData.filter(x => !String(x.Process || '').includes('(Lumbar)'));
      }
    }
  } catch (err) {}

  // 3. Đảm bảo nút Đồng bộ xóa cache cũ & tải lại dữ liệu mới nhất ngay lập tức
  const syncBtn = document.getElementById('btnSyncNow');
  if (syncBtn) {
    syncBtn.onclick = function() {
      try { localStorage.removeItem('oee_dashboard_cache_v1'); } catch (e) {}
      window.isEditingAdmin = false;
      window.lastDataSnapshot = '';
      if (typeof fetchAllData === 'function') fetchAllData(true);
    };
  }

  // Chạy ngay lập tức
  bindMobileSafeTabs();
  if (typeof populateDropdowns === 'function') populateDropdowns();
  if (typeof applyFilters === 'function') applyFilters();
})();
// ==================== [KẾT THÚC KHUNG JS FIX] ====================
