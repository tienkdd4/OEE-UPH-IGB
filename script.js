// ==================== [BẮT ĐẦU KHUNG JS 1: BIẾN TOÀN CỤC, MẬT KHẨU & ĐỒNG BỘ] ====================
const API_URL="https://script.google.com/macros/s/AKfycbwI4d6ZOhiSN9boLufeSayaOSRtEhBHR5eH-R-s60Blunfb2jPFfN8ep-LIJ_cvRQzNag/exec"; 

const ADMIN_PASS = "1234"; // <-- MẬT KHẨU MẶC ĐỊNH CHO TAB ADMIN & SỬA/XÓA

let rawData = new Array();
let adminData = new Array();
let codeNGData = new Array();
let codeDTData = new Array();
let feedbackData = new Array();
let oeeChartInstance = null;
let lossChartInstance = null;
let uphChartInstance = null;
let countdown = 30;
let isEditingAdmin = false;
let isAdminUnlocked = false;
let editingRecordMode = false;
let lastDataSnapshot = "";

const DEMO_ADMIN = Array.of(
  { Process: "Punching (Lumbar)", CycleTime_Sec: 12, TargetOEE: 85, TargetUPH: 300 },
  { Process: "AC Welding (Lumbar)", CycleTime_Sec: 34.2, TargetOEE: 85, TargetUPH: 105 }
);
const DEMO_CODE_NG = Array.of(
  { Code: "A1", Name: "Sự cố thiết bị" },
  { Code: "A2", Name: "Lỗi khuôn dập Aircell" }
);
const DEMO_CODE_DT = Array.of(
  { Code: "PU1", Name: "Dập không đứt" },
  { Code: "AC1", Name: "Aircell sai mặt" }
);
const DEMO_DATA = Array.of(
  { Date: "2026-12-06", Month: 12, Year: 2026, Shift: "CA1", Process: "Punching (Lumbar)", PlanTime_Min: 480, DownTime_Min: 20, TotalQty: 2150, GoodQty: 2100, CycleTime_Sec: 12, TargetOEE: 85, TargetUPH: 300, OEE: "91.30", Availability: "95.83", Performance: "97.60", Quality: "97.67", ActualUPH: "273.9", NgDetails: "A1: 50", DtDetails: "PU1 (20p)", PlanDtDetails: "-", ShiftStart: "06:00|30", ShiftEnd: "14:30", DtHistory: "PU1~09:00~09:20~0", PlanDtHistory: "" }
);
const DEMO_FEEDBACK = Array.of(
  { Timestamp: "06/12/2026 09:15", Process: "Punching (Lumbar)", Sender: "Nguyễn Văn A", Category: "Lỗi máy / Downtime", Content: "Kẹt băng tải đầu ra mất 20 phút xử lý" }
);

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
  if (forceRender && statusEl) statusEl.innerText = "Đang đồng bộ...";

  try {
    let nextRaw = rawData, nextAdmin = adminData, nextNG = codeNGData, nextDT = codeDTData, nextFb = feedbackData;

    if (!API_URL) {
      if (nextAdmin.length === 0) nextAdmin = Array.from(DEMO_ADMIN);
      if (nextNG.length === 0) nextNG = Array.from(DEMO_CODE_NG);
      if (nextDT.length === 0) nextDT = Array.from(DEMO_CODE_DT);
      if (nextRaw.length === 0) nextRaw = Array.from(DEMO_DATA);
      if (nextFb.length === 0) nextFb = Array.from(DEMO_FEEDBACK);
    } else {
      const res = await fetch(API_URL);
      const json = await res.json();
      if (json.status === 'success') {
        nextRaw = json.data || new Array();
        nextAdmin = json.admin || new Array();
        nextNG = json.codeNG || new Array();
        nextDT = json.codeDT || new Array();
        nextFb = json.feedback || new Array();
      }
    }

    const newSnapshot = JSON.stringify({ r: nextRaw, a: nextAdmin, n: nextNG, d: nextDT, f: nextFb });
    if (!forceRender && newSnapshot === lastDataSnapshot) {
      if (statusEl) statusEl.innerText = `Đồng bộ (${countdown}s)`;
      return;
    }

    lastDataSnapshot = newSnapshot;
    rawData = nextRaw;
    adminData = nextAdmin;
    codeNGData = nextNG;
    codeDTData = nextDT;
    feedbackData = nextFb;

    populateDropdowns();
    renderAllAdminTables();
    renderFeedbackTable();
    applyFilters();
    if (statusEl) statusEl.innerText = `Đồng bộ (${countdown}s)`;
  } catch (err) {
    if (statusEl) statusEl.innerText = "Lỗi kết nối!";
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
  const inpSel = document.getElementById('inpProcess');
  const fbSel = document.getElementById('fbProcess');
  if (!filterSel || !inpSel || !fbSel) return;

  const currentFilter = filterSel.value;
  const currentInp = inpSel.value;
  const currentFb = fbSel.value;

  filterSel.innerHTML = '<option value="ALL">Tất cả công đoạn</option>';
  inpSel.innerHTML = '';
  fbSel.innerHTML = '';

  adminData.forEach(item => {
    filterSel.innerHTML += `<option value="${item.Process}">${item.Process}</option>`;
    inpSel.innerHTML += `<option value="${item.Process}">${item.Process}</option>`;
    fbSel.innerHTML += `<option value="${item.Process}">${item.Process}</option>`;
  });

  if (currentFilter) filterSel.value = currentFilter;
  if (currentInp && adminData.some(x => x.Process === currentInp)) inpSel.value = currentInp;
  if (currentFb && adminData.some(x => x.Process === currentFb)) fbSel.value = currentFb;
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
      applyFilters();
      alert("🗑️ Đã xóa bản ghi!");
    };

    actionCell.appendChild(editBtn);
    actionCell.appendChild(delBtn);
  });
}
// ==================== [KẾT THÚC KHUNG JS 3B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 4A: PHÂN TÍCH A/P/Q & TỰ ĐỘNG TRA CỨU KHẮC PHỤC NG] ====================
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

  const bodyEl = document.getElementById('apModalBody');
  bodyEl.innerHTML = `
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

    // 1. Dòng bảng Dashboard OEE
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

    // 2. Dòng bảng Dashboard UPH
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
// ==================== [BẮT ĐẦU KHUNG JS 6: BIỂU ĐỒ THEO NGÀY (BỎ LƯỚI, GIỮ TRỤC TỌA ĐỘ)] ====================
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
    plugins: { legend: { labels: { color: textColor, usePointStyle: true, font: { weight: '700' } } } },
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

// ==================== [BẮT ĐẦU KHUNG JS 8: SỰ KIỆN TAB, BỘ LỌC & KHÓA ADMIN] ====================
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

      document.querySelectorAll('.tab-content').forEach(el => el.style.display = 'none');
      document.querySelectorAll('.pill-btn').forEach(el => el.classList.remove('active'));
      document.getElementById('tab-' + tabName).style.display = 'block';
      this.classList.add('active');
      document.getElementById('filterBar').style.display = Array.of('oee', 'uph', 'downtime', 'ng', 'records').includes(tabName) ? 'flex' : 'none';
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
    document.getElementById('filterDate').value = '';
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
    setTimeout(manualSync, 1500);
  });

  document.getElementById('fbForm')?.addEventListener('submit', async function(e) {
    e.preventDefault();
    const fb = { Timestamp: new Date().toLocaleString('vi-VN'), Process: document.getElementById('fbProcess').value, Sender: document.getElementById('fbSender').value, Category: document.getElementById('fbCategory').value, Content: document.getElementById('fbContent').value };
    if (!API_URL) feedbackData.push(fb);
    else { const formBody = new URLSearchParams(); formBody.append('payload', JSON.stringify({ action: 'saveFeedback', data: fb })); await fetch(API_URL, { method: 'POST', mode: 'no-cors', body: formBody }); }
    alert("✅ Đã gửi phản hồi!"); document.getElementById('fbContent').value = ''; setTimeout(manualSync, 1500);
  });
// ==================== [KẾT THÚC KHUNG JS 9A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 9B: QUẢN LÝ ADMIN 4 CỘT, EXCEL & KHỞI CHẠY] ====================
  document.getElementById('btnClearProc')?.addEventListener('click', () => { if (confirm("Xóa toàn bộ Công đoạn?")) { isEditingAdmin = true; adminData = new Array(); renderAllAdminTables(); populateDropdowns(); } });
  document.getElementById('btnClearNG')?.addEventListener('click', () => { if (confirm("Xóa toàn bộ Code NG?")) { isEditingAdmin = true; codeNGData = new Array(); renderAllAdminTables(); } });
  document.getElementById('btnClearDT')?.addEventListener('click', () => { if (confirm("Xóa toàn bộ Code Dừng Máy?")) { isEditingAdmin = true; codeDTData = new Array(); renderAllAdminTables(); } });

  document.getElementById('btnAddAdmin')?.addEventListener('click', () => {
    const proc = document.getElementById('admProcess').value.trim(), cyc = document.getElementById('admCycle').value, uph = document.getElementById('admUPH').value, oee = document.getElementById('admOEE').value;
    if (!proc || !cyc || !uph) return alert("Nhập đủ thông số!");
    isEditingAdmin = true; adminData.push({ Process: proc, CycleTime_Sec: Number(cyc), TargetUPH: Number(uph), TargetOEE: Number(oee || 85) });
    renderAllAdminTables(); populateDropdowns(); Array.of('admProcess', 'admCycle', 'admUPH').forEach(id => document.getElementById(id).value = '');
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
      alert("✅ Đã đồng bộ toàn bộ 3 danh mục (bao gồm Nguyên nhân & Khắc phục NG) lên Google Sheet!");
      setTimeout(manualSync, 2000);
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
      const p = String(r.at(0) || '').trim(), cyc = Number(r.at(1)), uph = Number(r.at(2));
      if (!p || isNaN(cyc) || cyc <= 0) return;
      const item = { Process: p, CycleTime_Sec: cyc, TargetUPH: isNaN(uph) ? 0 : uph, TargetOEE: 85 };
      const idx = adminData.findIndex(x => x.Process.toLowerCase() === p.toLowerCase());
      if (idx > -1) adminData.splice(idx, 1, item); else adminData.push(item);
      count++;
    });
    renderAllAdminTables(); populateDropdowns(); alert(`✅ Đã nạp ${count} công đoạn!`);
  });

  handleFileUpload('excelNGInput', rawRows => {
    let count = 0;
    rawRows.forEach(r => {
      const c = String(r.at(0) || '').trim();
      const n = String(r.at(1) || '').trim();
      const cause = String(r.at(2) || '').trim();
      const act = String(r.at(3) || '').trim();
      const lowerC = c.toLowerCase();
      if (!c || !n || lowerC.includes('code') || lowerC === 'stt') return;
      const idx = codeNGData.findIndex(x => x.Code.toLowerCase() === lowerC);
      const item = { Code: c, Name: n, Cause: cause, Action: act };
      if (idx > -1) codeNGData.splice(idx, 1, item); else codeNGData.push(item);
      count++;
    });
    renderAllAdminTables();
    alert(`✅ Đã nạp ${count} Code NG (kèm Nguyên nhân & Khắc phục)! Bấm 'Lưu Toàn Bộ Lên Google Sheet' để đồng bộ.`);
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

  fetchAllData(true);
});
// ==================== [KẾT THÚC KHUNG JS 9B] ====================

// ==================== [BẮT ĐẦU KHUNG JS 10A: PHÂN TÍCH DOWNTIME, TOP CÔNG ĐOẠN & EXCEL] ====================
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
      datasets: Array.of({ label: unitSuffix === 'p' ? 'Phút dừng máy' : 'Tỉ lệ hàng hư (%)', data: values, backgroundColor: barColor, borderRadius: 6, maxBarThickness: 28 })
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 46 } },
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, ticks: { color: textColor }, grid: { display: false } },
        y: { ticks: { color: textColor, font: { size: 11, weight: '700' } }, grid: { display: false } }
      }
    }
  });
}

function renderDeepDowntimeTab(data, textColor, gridColor) {
  const dtMap = new Map();
  const procDtMap = new Map();
  let totalUnplannedMin = 0, totalPlanDtMin = 0, totalPlanShiftMin = 0, totalDtEvents = 0;

  data.forEach(r => {
    const rowDown = Number(r.DownTime_Min || 0);
    totalUnplannedMin += rowDown;
    totalPlanShiftMin += Number(r.PlanTime_Min || 0);
    if (rowDown > 0) procDtMap.set(r.Process, (procDtMap.get(r.Process) || 0) + rowDown);

    if (r.PlanDtDetails && r.PlanDtDetails !== '-') {
      String(r.PlanDtDetails).split(/[,|]/).forEach(part => {
        const m = part.trim().match(/\((\d+)p\)/);
        if (m) totalPlanDtMin += Number(m.at(1));
      });
    }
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
  const availRatio = Math.max(0, +(100 - dtRatio).toFixed(1));
  const topDt = sortedDt.at(0);
  const topDtPct = (topDt && totalUnplannedMin > 0) ? +((topDt.mins / totalUnplannedMin) * 100).toFixed(1) : 0;
  const topDtInfo = topDt ? codeDTData.find(x => x.Code === topDt.code) : null;

  if (document.getElementById('dt-kpi-total')) {
    document.getElementById('dt-kpi-total').innerText = `${totalUnplannedMin.toLocaleString()}p`;
    document.getElementById('dt-kpi-count').innerText = `${totalDtEvents} lần dừng máy`;
    document.getElementById('dt-kpi-plan').innerText = `${totalPlanDtMin.toLocaleString()}p`;
    document.getElementById('dt-kpi-top-code').innerText = topDt ? `${topDt.code} (${topDt.mins}p)` : '-';
    document.getElementById('dt-kpi-top-name').innerText = topDtInfo ? topDtInfo.Name : (topDt ? 'Chưa đặt tên trong Admin' : 'Không có dừng máy');
    document.getElementById('dt-kpi-avg').innerText = `${data.length ? (totalUnplannedMin / data.length).toFixed(1) : 0}p`;
    renderRoundedSvgDonut('ring-dt-rate', dtRatio, `${dtRatio}%`);
    renderRoundedSvgDonut('ring-dt-plan', totalPlanShiftMin > 0 ? (totalPlanDtMin / totalPlanShiftMin) * 100 : 0, `${totalPlanDtMin}p`);
    renderRoundedSvgDonut('ring-dt-top', topDtPct, `${topDtPct}%`);
    renderRoundedSvgDonut('ring-dt-avail', availRatio, `${availRatio}%`);
  }

  const dtTbody = document.getElementById('table-dt-analysis');
  if (dtTbody) {
    dtTbody.innerHTML = '';
    let cumDt = 0;
    sortedDt.forEach((item, idx) => {
      const share = totalUnplannedMin > 0 ? +((item.mins / totalUnplannedMin) * 100).toFixed(1) : 0;
      cumDt = +(cumDt + share).toFixed(1);
      const found = codeDTData.find(x => x.Code === item.code);
      const errName = found ? found.Name : 'Chưa khai báo tên lỗi';
      const recurBadge = item.count >= 3 ? ` <span class="badge-fail" style="margin-left:4px;">🔥 Lặp lại cao</span>` : '';

      const row = dtTbody.insertRow();
      row.insertCell().innerHTML = `<strong>#${idx + 1}</strong>`;
      row.insertCell().innerHTML = `<span class="${(cumDt <= 85 || idx === 0) ? 'badge-fail' : 'badge-pass'}">${item.code}</span>`;
      row.insertCell().innerHTML = `<strong>${errName}</strong>`;
      row.insertCell().innerHTML = `${item.count} lần${recurBadge}`;
      row.insertCell().innerHTML = `<span style="color:#f43f5e; font-weight:800">${item.mins.toLocaleString()} phút</span>`;
      row.insertCell().innerHTML = `<strong>${share}%</strong>`;
      row.insertCell().innerHTML = `<span style="color:#027c8e; font-weight:700">${Math.min(100, cumDt)}%</span>`;
      row.insertCell().innerText = Array.from(item.procs).join(', ');
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'action-chip-btn'; btn.innerText = '🔧 Lập phiếu xử lý ➔';
      btn.onclick = () => navigateToAction('feedback', Array.from(item.procs).at(0) || '', `Xử lý mã dừng máy ${item.code} (${errName}) - Tổng ${item.mins} phút (${item.count} lần)`);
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
          { type: 'bar', label: 'Thời gian dừng (phút)', data: sortedDt.map(x => x.mins), backgroundColor: '#027c8e', borderRadius: 6, maxBarThickness: 38, yAxisID: 'y' },
          { type: 'line', label: 'Tích lũy Pareto (%)', data: sortedDt.map(x => { runSumDt += x.mins; return totalUnplannedMin > 0 ? +((runSumDt / totalUnplannedMin) * 100).toFixed(1) : 0; }), borderColor: '#f97316', borderWidth: 3, tension: 0.25, pointRadius: 5, yAxisID: 'y1' }
        )
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: textColor, font: { weight: '700' } } } },
        scales: {
          x: { ticks: { color: textColor, font: { weight: '700' } }, grid: { display: false } },
          y: { beginAtZero: true, position: 'left', ticks: { color: textColor }, grid: { display: false } },
          y1: { beginAtZero: true, max: 105, position: 'right', ticks: { color: '#f97316', callback: v => v + '%' }, grid: { display: false } }
        }
      }
    });
  }

  const sortedProcDt = Array.from(procDtMap.entries()).sort((a, b) => b[1] - a[1]);
  dtProcBarChartInst = drawHorizontalTopProcChart('dtProcBarChart', dtProcBarChartInst, sortedProcDt.map(x => x[0]), sortedProcDt.map(x => x[1]), 'p', '#f43f5e', textColor);
}
// ==================== [KẾT THÚC KHUNG JS 10A] ====================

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
// ==================== [BẮT ĐẦU KHUNG JS 10B-2: RENDER TAB HÀNG HƯ & XUẤT EXCEL] ====================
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
  const qualPassRate = Math.max(0, +(100 - ngOverallRate).toFixed(2));
  const topNg = sortedNg.at(0);
  const topNgPct = (topNg && totalNgQty > 0) ? +((topNg.qty / totalNgQty) * 100).toFixed(1) : 0;
  const topNgInfo = topNg ? codeNGData.find(x => x.Code === topNg.code) : null;

  if (document.getElementById('ng-kpi-total')) {
    document.getElementById('ng-kpi-total').innerText = totalNgQty.toLocaleString();
    document.getElementById('ng-kpi-total-all').innerText = `Trên tổng ${totalAllProd.toLocaleString()} sản phẩm`;
    document.getElementById('ng-kpi-rate').innerText = `${ngOverallRate}%`;
    document.getElementById('ng-kpi-top-code').innerText = topNg ? `${topNg.code} (${topNg.qty} pcs)` : '-';
    document.getElementById('ng-kpi-top-name').innerText = topNgInfo ? topNgInfo.Name : (topNg ? 'Chưa đặt tên trong Admin' : 'Không có hàng hư');
    document.getElementById('ng-kpi-types').innerText = `${sortedNg.length} mã`;
    renderRoundedSvgDonut('ring-ng-tab-rate', ngOverallRate, `${ngOverallRate}%`);
    renderRoundedSvgDonut('ring-ng-tab-qual', qualPassRate, `${Math.round(qualPassRate)}%`);
    renderRoundedSvgDonut('ring-ng-tab-top', topNgPct, `${topNgPct}%`);
    renderRoundedSvgDonut('ring-ng-tab-types', Math.min(100, sortedNg.length * 15), `${sortedNg.length}`);
  }

  const ngTbody = document.getElementById('table-ng-analysis');
  if (ngTbody) {
    ngTbody.innerHTML = '';
    let cumNg = 0;
    sortedNg.forEach((item, idx) => {
      const share = totalNgQty > 0 ? +((item.qty / totalNgQty) * 100).toFixed(1) : 0;
      cumNg = +(cumNg + share).toFixed(1);
      const found = codeNGData.find(x => x.Code === item.code);
      const errName = found ? found.Name : 'Chưa khai báo tên lỗi NG';
      const qcBadge = share >= 30 ? ` <span class="badge-fail" style="margin-left:4px;">🚨 Vượt ngưỡng QC</span>` : '';
      const hasKnowledge = found && (found.Cause || found.Action);

      const row = ngTbody.insertRow();
      row.insertCell().innerHTML = `<strong>#${idx + 1}</strong>`;
      const codeCell = row.insertCell();
      codeCell.innerHTML = `<span class="${(cumNg <= 85 || idx === 0) ? 'badge-fail' : 'badge-pass'} clickable-link">${item.code}</span>`;
      codeCell.onclick = () => openNgSolutionModal(item.code, { ...item, share });

      row.insertCell().innerHTML = `<strong>${errName}</strong>`;
      row.insertCell().innerHTML = `${item.count} ca${qcBadge}`;
      row.insertCell().innerHTML = `<span style="color:#f43f5e; font-weight:800">${item.qty.toLocaleString()} pcs</span>`;
      row.insertCell().innerHTML = `<strong>${share}%</strong>`;
      row.insertCell().innerHTML = `<span style="color:#6c63ff; font-weight:700">${Math.min(100, cumNg)}%</span>`;
      row.insertCell().innerText = Array.from(item.procs).join(', ');

      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'action-chip-btn';
      btn.innerText = hasKnowledge ? '💡 Xem Nguyên nhân & Khắc phục' : '➕ Thêm hướng khắc phục';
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
          { type: 'bar', label: 'Số lượng hàng hư (pcs)', data: sortedNg.map(x => x.qty), backgroundColor: '#10b981', borderRadius: 6, maxBarThickness: 38, yAxisID: 'y' },
          { type: 'line', label: 'Tích lũy Pareto (%)', data: sortedNg.map(x => { runSumNg += x.qty; return totalNgQty > 0 ? +((runSumNg / totalNgQty) * 100).toFixed(1) : 0; }), borderColor: '#f97316', borderWidth: 3, tension: 0.25, pointRadius: 5, yAxisID: 'y1' }
        )
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { color: textColor, font: { weight: '700' } } } },
        scales: {
          x: { ticks: { color: textColor, font: { weight: '700' } }, grid: { display: false } },
          y: { beginAtZero: true, position: 'left', ticks: { color: textColor }, grid: { display: false } },
          y1: { beginAtZero: true, max: 105, position: 'right', ticks: { color: '#f97316', callback: v => v + '%' }, grid: { display: false } }
        }
      }
    });
  }

  const procNgRates = Array.from(procNgStats.entries())
    .map(([p, s]) => ({ p, rate: s.tot > 0 ? +((s.ng / s.tot) * 100).toFixed(2) : 0 }))
    .filter(x => x.rate > 0)
    .sort((a, b) => b.rate - a.rate);
  ngProcBarChartInst = drawHorizontalTopProcChart('ngProcBarChart', ngProcBarChartInst, procNgRates.map(x => x.p), procNgRates.map(x => x.rate), '%', '#f97316', textColor);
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
    XLSX.writeFile(wb, "Bao_Cao_Phan_Tich_Downtime.xlsx");
  }
  if (e.target && e.target.id === 'btnExportNgAnalysis') {
    if (typeof XLSX === 'undefined') return alert("Chưa nạp thư viện SheetJS!");
    const wb = XLSX.utils.table_to_book(document.getElementById('table-ng-analysis').parentElement, { sheet: "PhanTichHangHu" });
    XLSX.writeFile(wb, "Bao_Cao_Phan_Tich_Hang_Hu_NG.xlsx");
  }
});
// ==================== [KẾT THÚC KHUNG JS 10B-2] ====================


// ==================== [BẮT ĐẦU KHUNG JS 11A: BIỂU ĐỒ CÔNG ĐOẠN (UPH LINE) & BỘ LỌC RIÊNG] ====================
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
  allChk.type = 'checkbox'; allChk.checked = selectedSet.size === 0;
  allChk.onchange = () => { selectedSet.clear(); renderMultiProcCheckboxes(boxId, btnId, selectedSet, onChangeCallback); onChangeCallback(); };
  allLabel.appendChild(allChk); allLabel.appendChild(document.createTextNode('Tất cả công đoạn'));
  box.appendChild(allLabel);

  allProcs.forEach(pName => {
    const lbl = document.createElement('label');
    lbl.style.cssText = 'display:inline-flex; align-items:center; gap:5px; padding:5px 10px; border-radius:8px; border:1px solid var(--glass-border); font-size:12px; font-weight:600; cursor:pointer;';
    const chk = document.createElement('input');
    chk.type = 'checkbox'; chk.checked = selectedSet.size === 0 || selectedSet.has(pName);
    chk.onchange = () => {
      if (selectedSet.size === 0) allProcs.forEach(x => selectedSet.add(x));
      if (chk.checked) selectedSet.add(pName); else selectedSet.delete(pName);
      if (selectedSet.size === allProcs.length || selectedSet.size === 0) selectedSet.clear();
      renderMultiProcCheckboxes(boxId, btnId, selectedSet, onChangeCallback); onChangeCallback();
    };
    lbl.appendChild(chk); lbl.appendChild(document.createTextNode(pName));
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
  const gridColor = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.08)';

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
      const ctx = chart.ctx; ctx.save(); ctx.textAlign = 'center'; ctx.font = 'bold 11px sans-serif'; ctx.fillStyle = textColor;
      const meta = chart.getDatasetMeta(0);
      if (!meta.hidden) {
        meta.data.forEach((pt, idx) => { const val = chart.data.datasets.at(0).data.at(idx); if (val > 0) ctx.fillText(val + (isOeeMode ? '%' : ''), pt.x, pt.y - 12); });
      }
      ctx.restore();
    }
  };

  const lineGlowPlugin = {
    id: canvasId + '_glow',
    beforeDatasetDraw(chart, args) {
      if (isOeeMode) return;
      const ctx = chart.ctx; ctx.save();
      ctx.shadowColor = args.index === 0 ? 'rgba(0, 184, 117, 0.45)' : 'rgba(148, 163, 184, 0.25)';
      ctx.shadowBlur = args.index === 0 ? 12 : 4;
    },
    afterDatasetDraw(chart) { if (!isOeeMode) chart.ctx.restore(); }
  };

  const actualDataset = isOeeMode
    ? { type: 'bar', label: 'OEE Trung Bình (%)', data: actualArr, backgroundColor: statusColors, borderRadius: 8, maxBarThickness: 44 }
    : { type: 'line', label: 'UPH Thực Tế TB', data: actualArr, borderColor: '#00b875', backgroundColor: 'rgba(0, 184, 117, 0.14)', fill: true, tension: 0.35, borderWidth: 3.5, pointRadius: 6, pointHoverRadius: 9, pointBackgroundColor: statusColors, pointBorderColor: '#ffffff', pointBorderWidth: 2 };

  if (instRef) instRef.destroy();
  return new Chart(canvas, {
    plugins: Array.of(lineGlowPlugin, valueLabelPlugin),
    data: {
      labels,
      datasets: Array.of(
        actualDataset,
        { type: 'line', label: isOeeMode ? 'Target OEE (%)' : 'Target UPH (C/T)', data: targetArr, borderColor: '#64748b', borderDash: new Array(6, 6), borderWidth: 2, pointRadius: isOeeMode ? 4 : 0, fill: false }
      )
    },
    options: {
      responsive: true, maintainAspectRatio: false, layout: { padding: { top: 24 } },
      plugins: { legend: { labels: { color: textColor, usePointStyle: true, font: { weight: '700' } } } },
      scales: {
        x: { ticks: { color: textColor, font: { size: 11, weight: '700' } }, grid: { color: isOeeMode ? 'transparent' : gridColor } },
        y: { beginAtZero: true, ticks: { color: textColor }, grid: { color: gridColor } }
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
// ==================== [BẮT ĐẦU KHUNG JS 11B: VÒNG DONUT BO TRÒN 2 ĐẦU & FINLY DARK THEME] ====================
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
    const leftCol = document.createElement('div'); leftCol.className = 'kpi-left-col';
    Array.from(info.children).forEach(child => { if (child !== title) leftCol.appendChild(child); });
    info.appendChild(leftCol);
  });

  const setAlert = (elId, lvl) => {
    const card = document.getElementById(elId)?.closest('.kpi-subcard'); if (!card) return;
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
    const el = document.getElementById(id); if (!el) return;
    const num = parseFloat(el.innerText) || 0;
    renderRoundedSvgDonut(id, num, `${Math.round(num)}%`);
  });
  renderRoundedSvgDonut('ring-good', okRate, `${Math.round(okRate)}%`);
  renderRoundedSvgDonut('ring-ng', ngRate, `${ngRate.toFixed(1)}%`);
  renderRoundedSvgDonut('ring-ng-rate', ngRate, `${ngRate.toFixed(1)}%`);

  // Đồng bộ luôn vòng tròn Donut của Tab Downtime & Tab Hàng Hư sang SVG bo tròn 2 đầu
  Array.of('ring-dt-rate', 'ring-dt-plan', 'ring-dt-top', 'ring-dt-avail', 'ring-ng-tab-rate', 'ring-ng-tab-qual', 'ring-ng-tab-top', 'ring-ng-tab-types').forEach(id => {
    const el = document.getElementById(id); if (!el) return;
    const pctVal = parseFloat(el.style.getPropertyValue('--pct')) || parseFloat(el.innerText) || 0;
    const txt = el.querySelector('.ring-text')?.innerText || el.innerText.trim();
    renderRoundedSvgDonut(id, pctVal, txt);
  });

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
  setAlert('kpi-ng', ngLvl); setAlert('kpi-ng-rate', ngLvl);
}
// ==================== [KẾT THÚC KHUNG JS 11B] ====================

// ==================== [BẮT ĐẦU KHUNG JS BỔ SUNG: GIỮ TRỤC TỌA ĐỘ & ĐỒNG BỘ MÀU PARETO] ====================
(function unifyChartsAndParetoTheme() {
  if (typeof Chart !== 'undefined') {
    Chart.register({
      id: 'axisKeepNoGridAndParetoTheme',
      beforeUpdate(chart) {
        const isDark = document.body.classList.contains('dark-mode');
        const axisColor = isDark ? 'rgba(241, 245, 249, 0.28)' : 'rgba(24, 26, 51, 0.25)';

        if (chart.options && chart.options.scales) {
          Object.values(chart.options.scales).forEach(sc => {
            if (!sc.grid) sc.grid = {};
            sc.grid.display = false;
            if (!sc.border) sc.border = {};
            sc.border.display = true;
            sc.border.color = axisColor;
            sc.border.width = 1.5;
          });
        }

        // Đồng bộ bảng màu biểu đồ Pareto theo tone Teal - Emerald - Orange của giao diện
        const id = chart.canvas?.id;
        if (id === 'dtParetoChart' || id === 'ngParetoChart') {
          if (!chart.options.layout) chart.options.layout = {};
          chart.options.layout.padding = { top: 24 };
          const barDs = chart.data.datasets.at(0);
          const lineDs = chart.data.datasets.at(1);
          if (barDs) {
            barDs.backgroundColor = id === 'dtParetoChart' ? 'rgba(0, 121, 140, 0.85)' : 'rgba(0, 184, 117, 0.85)';
            barDs.borderColor = id === 'dtParetoChart' ? '#00798c' : '#00b875';
            barDs.borderWidth = 1.5;
            barDs.borderRadius = 8;
          }
          if (lineDs) {
            lineDs.borderColor = '#f97316';
            lineDs.backgroundColor = '#f97316';
            lineDs.pointBackgroundColor = '#f97316';
            lineDs.pointBorderColor = '#ffffff';
            lineDs.pointBorderWidth = 2;
            lineDs.pointRadius = 5;
          }
          if (chart.options.scales?.y1?.ticks) {
            chart.options.scales.y1.ticks.color = '#f97316';
          }
        }
      },
      afterDatasetsDraw(chart) {
        const id = chart.canvas?.id;
        if (id !== 'dtParetoChart' && id !== 'ngParetoChart') return;
        const isDark = document.body.classList.contains('dark-mode');
        const ctx = chart.ctx;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillStyle = isDark ? '#f1f5f9' : '#181a33';

        const barMeta = chart.getDatasetMeta(0);
        if (barMeta && !barMeta.hidden) {
          const suffix = id === 'dtParetoChart' ? 'p' : ' pcs';
          barMeta.data.forEach((bar, idx) => {
            const val = chart.data.datasets.at(0).data.at(idx);
            if (val > 0) ctx.fillText(val + suffix, bar.x, bar.y - 8);
          });
        }
        ctx.restore();
      }
    });
  }
})();
// ==================== [KẾT THÚC KHUNG JS BỔ SUNG] ====================

// ==================== [BẮT ĐẦU KHUNG JS BỔ SUNG: MÀU CHART & DONUT 3D CAPITAL ALLOCATION] ====================
(function applyCapitalAllocationChartTheme() {
  if (typeof Chart === 'undefined') return;
  Chart.defaults.font.family = "'Plus Jakarta Sans', 'Segoe UI', sans-serif";

  Chart.register({
    id: 'capitalAllocationThemeSync',
    beforeUpdate(chart) {
      const isDark = document.body.classList.contains('dark-mode');
      if (!isDark) return;

      const id = chart.canvas?.id;
      const axisColor = 'rgba(166, 188, 224, 0.25)';

      if (chart.options?.scales) {
        Object.values(chart.options.scales).forEach(sc => {
          if (sc.ticks) sc.ticks.color = '#cbd5e1';
          if (sc.grid) sc.grid.display = false;
          if (sc.border) {
            sc.border.display = true;
            sc.border.color = axisColor;
            sc.border.width = 1.5;
          }
        });
      }

      if (id === 'lossChart' && chart.data.datasets.length >= 4) {
        chart.data.datasets.at(0).backgroundColor = '#5ce1e6'; // OEE Đạt (Cyan sáng)
        chart.data.datasets.at(1).backgroundColor = '#f452ff'; // A Loss (Hồng Magenta)
        chart.data.datasets.at(2).backgroundColor = '#c048ff'; // P Loss (Tím Violet)
        chart.data.datasets.at(3).backgroundColor = '#788cb4'; // Q Loss (Xanh xám bạc)
      } else if (id === 'oeeChart' || id === 'procOeeChart') {
        const ds0 = chart.data.datasets.at(0);
        if (ds0 && ds0.type !== 'bar') {
          ds0.borderColor = '#5ce1e6';
          ds0.backgroundColor = 'rgba(92, 225, 230, 0.18)';
        }
      } else if (id === 'uphChart' || id === 'procUphChart') {
        const ds0 = chart.data.datasets.at(0);
        if (ds0) {
          ds0.borderColor = '#f452ff';
          ds0.backgroundColor = 'rgba(244, 82, 255, 0.16)';
        }
      } else if (id === 'dtParetoChart' || id === 'ngParetoChart') {
        const barDs = chart.data.datasets.at(0);
        const lineDs = chart.data.datasets.at(1);
        if (barDs) {
          barDs.backgroundColor = id === 'dtParetoChart' ? '#5ce1e6' : '#c048ff';
          barDs.borderColor = id === 'dtParetoChart' ? '#5ce1e6' : '#c048ff';
        }
        if (lineDs) {
          lineDs.borderColor = '#f452ff';
          lineDs.backgroundColor = '#f452ff';
          lineDs.pointBackgroundColor = '#f452ff';
        }
        if (chart.options.scales?.y1?.ticks) chart.options.scales.y1.ticks.color = '#f452ff';
      }
    }
  });
})();
// ==================== [KẾT THÚC KHUNG JS BỔ SUNG] ====================
// ==================== [BẮT ĐẦU KHUNG JS BỔ SUNG: BIỂU ĐỒ NEON GLOW GRADIENT NHƯ ẢNH MẪU] ====================
(function applyNeonDarkChartTheme() {
  if (typeof Chart === 'undefined') return;
  Chart.defaults.font.family = "'Plus Jakarta Sans', 'Segoe UI', sans-serif";

  Chart.register({
    id: 'neonDarkGlowSync',
    beforeUpdate(chart) {
      const isDark = document.body.classList.contains('dark-mode');
      if (!isDark) return;

      const ctx = chart.ctx;
      const area = chart.chartArea;
      const id = chart.canvas?.id;

      // Dải màu Neon Gradient ngang: Tím (#8b5cf6) -> Xanh dương (#3b82f6) -> Xanh ngọc (#2dd4bf)
      let neonLineGrad = '#2dd4bf';
      let neonBarGrad = 'rgba(45, 212, 191, 0.85)';
      if (area) {
        neonLineGrad = ctx.createLinearGradient(area.left, 0, area.right, 0);
        neonLineGrad.addColorStop(0, '#8b5cf6');
        neonLineGrad.addColorStop(0.5, '#3b82f6');
        neonLineGrad.addColorStop(1, '#2dd4bf');

        neonBarGrad = ctx.createLinearGradient(0, area.top, 0, area.bottom);
        neonBarGrad.addColorStop(0, '#2dd4bf');
        neonBarGrad.addColorStop(0.55, '#3b82f6');
        neonBarGrad.addColorStop(1, 'rgba(59, 130, 246, 0.25)');
      }

      if (chart.options?.scales) {
        Object.values(chart.options.scales).forEach(sc => {
          if (sc.ticks) sc.ticks.color = '#9ca3af';
          if (sc.grid) sc.grid.display = false;
          if (sc.border) {
            sc.border.display = true;
            sc.border.color = 'rgba(255, 255, 255, 0.16)';
            sc.border.width = 1.2;
          }
        });
      }

      if (id === 'lossChart' && chart.data.datasets.length >= 4) {
        chart.data.datasets.at(0).backgroundColor = '#2dd4bf'; // OEE Đạt (Cyan Neon)
        chart.data.datasets.at(1).backgroundColor = '#8b5cf6'; // A Loss (Tím Neon)
        chart.data.datasets.at(2).backgroundColor = '#3b82f6'; // P Loss (Xanh dương)
        chart.data.datasets.at(3).backgroundColor = '#64748b'; // Q Loss (Xám khói)
      } else if (id === 'oeeChart' || id === 'uphChart' || id === 'procUphChart') {
        const ds0 = chart.data.datasets.at(0);
        if (ds0) {
          ds0.borderColor = neonLineGrad;
          ds0.backgroundColor = 'rgba(45, 212, 191, 0.08)';
          ds0.borderWidth = 3.5;
        }
      } else if (id === 'procOeeChart') {
        const ds0 = chart.data.datasets.at(0);
        if (ds0) ds0.backgroundColor = neonBarGrad;
      } else if (id === 'dtParetoChart' || id === 'ngParetoChart') {
        const barDs = chart.data.datasets.at(0);
        const lineDs = chart.data.datasets.at(1);
        if (barDs) {
          barDs.backgroundColor = neonBarGrad;
          barDs.borderColor = '#2dd4bf';
        }
        if (lineDs) {
          lineDs.borderColor = '#a78bfa';
          lineDs.backgroundColor = '#a78bfa';
          lineDs.pointBackgroundColor = '#2dd4bf';
        }
        if (chart.options.scales?.y1?.ticks) chart.options.scales.y1.ticks.color = '#a78bfa';
      }
    },
    beforeDatasetDraw(chart, args) {
      if (!document.body.classList.contains('dark-mode')) return;
      if (args.index === 0) {
        const ctx = chart.ctx;
        ctx.save();
        ctx.shadowColor = 'rgba(45, 212, 191, 0.65)';
        ctx.shadowBlur = 16;
      }
    },
    afterDatasetDraw(chart, args) {
      if (document.body.classList.contains('dark-mode') && args.index === 0) {
        chart.ctx.restore();
      }
    }
  });
})();
// ==================== [KẾT THÚC KHUNG JS BỔ SUNG NEON GLOW] ====================