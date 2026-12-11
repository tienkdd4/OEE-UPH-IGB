// ==================== [BẮT ĐẦU KHUNG JS 1: ĐỒNG BỘ TỨC THÌ KHÔNG CHỜ 30S & KHÔNG KHÓA THAO TÁC] ====================
var API_URL ="https://script.google.com/macros/s/AKfycbyoxZhjqI9yK6klJlUvhLGPhfonen3MIoglUcfJXDpjkkhxnDN-fOhJisN9eAS27mmBdQ/exec"; // <-- KIỂM TRA LẠI LINK WEB APP GOOGLE APPS SCRIPT CỦA BẠN
var ADMIN_PASS = "1234";
var CACHE_STORAGE_KEY = "oee_dashboard_cache_v3";

var rawData = [];
var adminData = [];
var codeNGData = [];
var codeDTData = [];
var feedbackData = [];

var oeeChartInstance = null;
var lossChartInstance = null;
var uphChartInstance = null;
var countdown = 30;
var isEditingAdmin = false;
var isAdminUnlocked = false;
var editingRecordMode = false;
var lastDataSnapshot = "";
var isFetchingNow = false;

function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => clearTimeout(timer));
}

var earlyPrefetchPromise = (typeof API_URL !== "undefined" && API_URL)
  ? fetchWithTimeout(API_URL, { cache: "no-store" }, 8000).then(r => r.json()).catch(() => null)
  : null;

function toCleanNum(val, fallback = 0) {
  if (val === null || val === undefined || val === '') return fallback;
  const cleaned = String(val).trim().replace(',', '.');
  const num = Number(cleaned);
  return isNaN(num) ? fallback : num;
}

function applyCachedDataInstantly() {
  try {
    const saved = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!saved) return false;
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.r)) return false;
    rawData = parsed.r;
    adminData = parsed.a || [];
    codeNGData = parsed.n || [];
    codeDTData = parsed.d || [];
    feedbackData = parsed.f || [];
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
  if (isFetchingNow) return;
  countdown--;
  if (countdown <= 0) {
    countdown = 30;
    fetchAllData(false);
  } else {
    const statusEl = document.getElementById('syncStatus');
    if (statusEl) {
      statusEl.innerText = isEditingAdmin ? "Đang sửa dữ liệu..." : `Đồng bộ (${countdown}s)`;
    }
  }
}, 1000);

async function fetchAllData(forceRender = false, retryAttempt = 0) {
  if (isEditingAdmin || isFetchingNow) return;
  isFetchingNow = true;

  const statusEl = document.getElementById('syncStatus');
  const hasCache = rawData.length > 0 || adminData.length > 0;
  if (statusEl) {
    statusEl.innerText = hasCache ? "🔄 Cập nhật ngầm..." : "⚡ Đang tải nhanh...";
  }

  try {
    if (!API_URL) {
      if (statusEl) statusEl.innerText = "⚠️ Chưa gắn link API";
      populateDropdowns();
      renderAllAdminTables();
      applyFilters();
      return;
    }

    let json = null;
    if (earlyPrefetchPromise) {
      json = await earlyPrefetchPromise;
      earlyPrefetchPromise = null;
    }
    if (!json) {
      const res = await fetchWithTimeout(API_URL, { cache: "no-store" }, 9000);
      json = await res.json();
    }

    if (json && json.status === 'success') {
      const nextRaw = json.data || [];
      const nextAdmin = (json.admin || []).map(x => ({
        Process: String(x.Process || '').trim(),
        Project: String(x.Project || '').trim(),
        CycleTime_Sec: toCleanNum(x.CycleTime_Sec, 0),
        TargetUPH: toCleanNum(x.TargetUPH, 0),
        Price: toCleanNum(x.Price, 0),
        TargetOEE: toCleanNum(x.TargetOEE, 85)
      }));
      const nextNG = json.codeNG || [];
      const nextDT = json.codeDT || [];
      const nextFb = json.feedback || [];

      const newSnapshot = JSON.stringify({ r: nextRaw, a: nextAdmin, n: nextNG, d: nextDT, f: nextFb });
      try { localStorage.setItem(CACHE_STORAGE_KEY, newSnapshot); } catch (e) {}

      if (forceRender || newSnapshot !== lastDataSnapshot) {
        lastDataSnapshot = newSnapshot;
        rawData = nextRaw;
        adminData = nextAdmin;
        codeNGData = nextNG;
        codeDTData = nextDT;
        feedbackData = nextFb;

        // Nhường luồng UI 0ms để người dùng luôn bấm nút mượt mà
        requestAnimationFrame(() => {
          populateDropdowns();
          renderAllAdminTables();
          renderFeedbackTable();
          applyFilters();
        });
      }
      countdown = 30;
      if (statusEl) statusEl.innerText = `Đồng bộ (${countdown}s)`;
    } else {
      throw new Error("Invalid response");
    }
  } catch (err) {
    // Nếu lần đầu tải bị nghẽn mạng / Google Apps Script ngủ đông -> tự thử lại ngay sau 2 giây (không bắt đợi 30s)
    if (retryAttempt < 2) {
      if (statusEl) statusEl.innerText = "⚡ Thử kết nối lại (2s)...";
      setTimeout(() => fetchAllData(true, retryAttempt + 1), 2000);
    } else {
      countdown = 15;
      if (statusEl) statusEl.innerText = hasCache ? `Offline (${countdown}s)` : "Lỗi kết nối!";
    }
  } finally {
    isFetchingNow = false;
  }
}
// ==================== [KẾT THÚC KHUNG JS 1] ====================
// ==================== [BẮT ĐẦU KHUNG JS 2: MẬT KHẨU, DỰ ÁN (PROJECT) & BỘ LỌC] ====================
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

function findAdminStandard(procName, projName = '') {
  const pClean = String(procName || '').trim().toLowerCase();
  const jClean = String(projName || '').trim().toLowerCase();
  if (jClean) {
    const exact = adminData.find(x =>
      String(x.Process || '').trim().toLowerCase() === pClean &&
      String(x.Project || '').trim().toLowerCase() === jClean
    );
    if (exact) return exact;
  }
  return adminData.find(x => String(x.Process || '').trim().toLowerCase() === pClean) || {
    Process: procName,
    Project: projName,
    CycleTime_Sec: 10,
    TargetOEE: 85,
    TargetUPH: 360,
    Price: 0
  };
}

function updateInputStandardPreview() {
  const prevBox = document.getElementById('inpStdPreview');
  const inpProj = document.getElementById('inpProject');
  const inpProc = document.getElementById('inpProcess');
  if (!prevBox || !inpProc) return;

  const pVal = inpProc.value;
  const jVal = inpProj ? inpProj.value : '';
  if (!pVal) {
    prevBox.innerText = "ℹ️ Định mức chuẩn: Chưa có danh mục công đoạn (Vui lòng nạp Excel ở Tab Admin)";
    return;
  }
  const std = findAdminStandard(pVal, jVal);
  const ct = toCleanNum(std.CycleTime_Sec, 0);
  const uph = toCleanNum(std.TargetUPH, 0) || (ct > 0 ? +(3600 / ct).toFixed(1) : 0);
  const price = toCleanNum(std.Price, 0);
  const targetOee = toCleanNum(std.TargetOEE, 85);
  prevBox.innerText = `ℹ️ Định mức chuẩn [${std.Project || 'Chung'} - ${std.Process}]: Cycle Time = ${ct}s | Target UPH = ${uph} pcs/h | Price = $${price} | Target OEE = ${targetOee}%`;
}

function syncInputProcessesByProject() {
  const inpProj = document.getElementById('inpProject');
  const inpProc = document.getElementById('inpProcess');
  if (!inpProc) return;

  const chosenProj = inpProj ? inpProj.value : '';
  const curProc = inpProc.value;
  const filteredProcs = chosenProj
    ? adminData.filter(x => String(x.Project || '').trim() === chosenProj)
    : adminData;

  const uniqueProcNames = Array.from(new Set(filteredProcs.map(x => String(x.Process || '').trim()).filter(Boolean)));
  inpProc.innerHTML = uniqueProcNames.map(p => `<option value="${p}">${p}</option>`).join('');
  if (curProc && uniqueProcNames.includes(curProc)) inpProc.value = curProc;
  updateInputStandardPreview();
}

function populateDropdowns() {
  const filterYearSel = document.getElementById('filterYear');
  const filterProjSel = document.getElementById('filterProject');
  const filterProcSel = document.getElementById('filterProcess');
  const inpProjSel = document.getElementById('inpProject');
  const fbSel = document.getElementById('fbProcess');

  // Tự động nạp đầy đủ các năm có trong rawData để không bao giờ bị lọc nhầm sang năm trống
  if (filterYearSel && Array.isArray(rawData) && rawData.length > 0) {
    const curY = filterYearSel.value || 'ALL';
    const yearsSet = new Set(['2025', '2026']);
    rawData.forEach(r => { if (r.Year) yearsSet.add(String(r.Year)); });
    const sortedYears = Array.from(yearsSet).sort((a, b) => Number(b) - Number(a));
    filterYearSel.innerHTML = '<option value="ALL">Tất cả năm</option>' + sortedYears.map(y => `<option value="${y}">Năm ${y}</option>`).join('');
    filterYearSel.value = curY;
  }

  const uniqueProjects = Array.from(new Set([
    ...adminData.map(x => String(x.Project || '').trim()),
    ...rawData.map(x => String(x.Project || '').trim())
  ].filter(Boolean)));

  const uniqueProcesses = Array.from(new Set([
    ...adminData.map(x => String(x.Process || '').trim()),
    ...rawData.map(x => String(x.Process || '').trim())
  ].filter(Boolean)));

  const projOpts = uniqueProjects.map(j => `<option value="${j}">${j}</option>`).join('');
  const procOpts = uniqueProcesses.map(p => `<option value="${p}">${p}</option>`).join('');

  if (filterProjSel) {
    const curFJ = filterProjSel.value;
    filterProjSel.innerHTML = '<option value="ALL">Tất cả Project</option>' + projOpts;
    if (curFJ) filterProjSel.value = curFJ;
  }

  if (filterProcSel) {
    const curFP = filterProcSel.value;
    filterProcSel.innerHTML = '<option value="ALL">Tất cả công đoạn</option>' + procOpts;
    if (curFP) filterProcSel.value = curFP;
  }

  if (inpProjSel) {
    const curIJ = inpProjSel.value;
    inpProjSel.innerHTML = '<option value="">-- Tất cả Project --</option>' + projOpts;
    if (curIJ && uniqueProjects.includes(curIJ)) inpProjSel.value = curIJ;
    syncInputProcessesByProject();
  }

  if (fbSel) {
    const curFb = fbSel.value;
    fbSel.innerHTML = procOpts;
    if (curFb && uniqueProcesses.includes(curFb)) fbSel.value = curFb;
  }
}

function applyFilters() {
  const fProj = document.getElementById('filterProject')?.value || 'ALL';
  const fProc = document.getElementById('filterProcess')?.value || 'ALL';
  const fDate = document.getElementById('filterDate')?.value || '';
  const fMonth = document.getElementById('filterMonth')?.value || 'ALL';
  const fYear = document.getElementById('filterYear')?.value || 'ALL';
  const fShift = document.getElementById('filterShift')?.value || 'ALL';
  const searchKw = (document.getElementById('searchRecordText')?.value || '').trim().toLowerCase();

  const filtered = rawData.filter(row => {
    const rowDateStr = String(row.Date).substring(0, 10);
    if (fProj !== 'ALL' && String(row.Project || '').trim() !== fProj) return false;
    if (fProc !== 'ALL' && String(row.Process || '').trim() !== fProc) return false;
    if (fShift !== 'ALL' && row.Shift !== fShift) return false;
    if (fDate && rowDateStr !== fDate) return false;
    if (fMonth !== 'ALL' && String(row.Month) !== fMonth) return false;
    if (fYear !== 'ALL' && String(row.Year) !== fYear) return false;
    if (searchKw) {
      const fullStr = `${row.Project || ''} ${row.Process} ${row.NgDetails || ''} ${row.DtDetails || ''} ${row.PlanDtDetails || ''}`.toLowerCase();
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
  return [];
}

function parseNgString(ngStr) {
  if (!ngStr || ngStr === '-') return [];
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
  if (document.getElementById('outEndTime')) document.getElementById('outEndTime').value = '18:00';
  if (document.getElementById('outBreakMin')) document.getElementById('outBreakMin').value = 90;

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

  syncInputProcessesByProject();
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

  switchToTab('input');
  document.getElementById('inpDate').value = dateClean;
  document.getElementById('inpShift').value = r.Shift;
  if (document.getElementById('inpProject')) {
    document.getElementById('inpProject').value = r.Project || '';
    syncInputProcessesByProject();
  }
  document.getElementById('inpProcess').value = r.Process;
  updateInputStandardPreview();

  const shiftStartParts = String(r.ShiftStart || '06:00|30').replace(/^'/, '').split('|');
  document.getElementById('outStartTime').value = shiftStartParts.at(0) || '06:00';
  if (document.getElementById('outBreakMin')) {
    document.getElementById('outBreakMin').value = shiftStartParts.at(1) !== undefined ? Number(shiftStartParts.at(1)) : 30;
  }
  document.getElementById('outEndTime').value = String(r.ShiftEnd || '18:00').replace(/^'/, '');
  document.getElementById('inpGoodQty').value = Number(r.GoodQty || 0);
  document.getElementById('inpNgQty').value = ngCount;

  const ngBody = document.getElementById('ngDetailBody');
  ngBody.innerHTML = '';
  const ngList = parseNgString(r.NgDetails);
  const finalNgList = ngList.length > 0 ? ngList : [{ code: '', qty: '' }, { code: '', qty: '' }, { code: '', qty: '' }];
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
  const finalDtList = dtList.length > 0 ? dtList : [{ code: '', start: '', end: '', breakMin: 0 }];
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
  const finalPdtList = pdtList.length > 0 ? pdtList : [{ code: '', start: '', end: '', breakMin: 0 }];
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
    cancelBtn.onclick = () => { resetInputFormToNew(); switchToTab('records'); };
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
// ==================== [KẾT THÚC KHUNG JS 3A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 3B: BẢNG DỮ LIỆU ĐÃ NHẬP & XÓA BẢN GHI] ====================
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
    let unitPrice = toCleanNum(r.Price, 0);
    if (unitPrice <= 0 && typeof findAdminStandard === 'function') {
      unitPrice = toCleanNum(findAdminStandard(r.Process, r.Project || '').Price, 0);
    }
    const revenueUsd = +(Number(r.GoodQty || 0) * unitPrice).toFixed(2);
    const row = tbody.insertRow();

    row.insertCell().innerText = dateClean;
    row.insertCell().innerHTML = `<span class="badge-pass">${r.Shift}</span>`;
    row.insertCell().innerHTML = `<span style="font-weight:700; color:#0284c7">${r.Project || '-'}</span>`;
    row.insertCell().innerHTML = `<strong>${r.Process}</strong>`;
    row.insertCell().innerText = r.PlanTime_Min;
    row.insertCell().innerHTML = `<span style="font-weight:700; color:${Number(r.DownTime_Min) > Number(r.PlanTime_Min) ? '#dc2626' : 'inherit'}">${r.DownTime_Min}</span>`;
    row.insertCell().innerHTML = `<span style="color:#059669; font-weight:700">${Number(r.GoodQty).toLocaleString()}</span>`;
    row.insertCell().innerHTML = `<span style="color:#dc2626; font-weight:700">${ngCount.toLocaleString()}</span>`;
    row.insertCell().innerText = formatDetailText(r.NgDetails);
    row.insertCell().innerText = formatDetailText(r.DtDetails);
    row.insertCell().innerHTML = `<span style="font-weight:700; color:${isPassOEE ? '#059669' : '#dc2626'}">${r.OEE}%</span>`;
    row.insertCell().innerHTML = `<span style="font-weight:700; color:#0284c7">${r.ActualUPH}</span>`;
    row.insertCell().innerHTML = `<span style="font-weight:800; color:#16a34a">$${revenueUsd.toLocaleString()}</span>`;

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
      const idx = rawData.findIndex(x => String(x.Date).substring(0, 10) === dateClean && x.Shift === r.Shift && x.Process === r.Process && String(x.Project || '') === String(r.Project || ''));
      if (idx > -1) rawData.splice(idx, 1);
      if (API_URL) {
        const projStr = String(r.Project || '').trim();
        const uKey = (r.UniqueKey || `${dateClean.replace(/-/g, '')}-${String(r.Process).trim()}${projStr ? '-' + projStr : ''}-${String(r.Shift).trim()}`).toUpperCase();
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
// ==================== [BẮT ĐẦU KHUNG JS 4A: TÍNH TỔN THẤT A/P/Q & KẾ HOẠCH KHẮC PHỤC] ====================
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
  if (Number(r.DownTime_Min) > Number(r.PlanTime_Min) || loss.aLoss < 0 || loss.aLoss > 100) {
    issues.push(`A Loss bất thường (${loss.aLoss}% | Down ${r.DownTime_Min}p > Plan ${r.PlanTime_Min}p)`);
    fixes.push('Sửa lại giờ bắt đầu/kết thúc ca hoặc giờ dừng máy');
  }
  if (loss.pLoss < 0 || Number(r.Performance) > 100 || Number(r.OEE) > 100) {
    issues.push(`OEE = ${r.OEE}% > 100% / P Loss âm (${loss.pLoss}%)`);
    fixes.push(`Kiểm tra lại Cycle Time (${r.CycleTime_Sec}s) trong Admin hoặc Sản lượng/Thời gian chạy máy`);
  }
  if (loss.qLoss < 0 || Number(r.GoodQty) > Number(r.TotalQty)) {
    issues.push(`Q Loss âm (${loss.qLoss}%)`);
    fixes.push('Kiểm tra lại SL OK và SL NG');
  }
  if (issues.length === 0 && loss.rawTotal > 100.5) {
    issues.push(`Tổng OEE + A/P/Q Loss = ${loss.rawTotal}% (> 100%)`);
    fixes.push('Kiểm tra lại thông số nhập liệu của ca này');
  }
  return { isAnomaly: issues.length > 0, issueText: issues.join(' | '), fixText: fixes.join(' • ') };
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
    tasks.push({ priority: '⚠️ Lỗi dữ liệu', factor: 'Bất thường (>100%)', issue: anomaly.issueText, targetCalc: 'Cần hiệu chỉnh lại dữ liệu đầu vào', action: anomaly.fixText });
  }
  if (loss.aLoss > 0) {
    const dtNames = parseHistoryString(r.DtHistory, r.DtDetails).map(d => { const f = codeDTData.find(x => x.Code === d.code); return f ? `${d.code} (${f.Name})` : d.code; }).filter(Boolean).join(', ');
    tasks.push({ priority: top.key === 'A' ? 'Ưu tiên 1 (Chính)' : 'Theo dõi', factor: `A Loss: ${loss.aLoss}%`, issue: `Dừng máy ${downMin}p / ${planMin}p kế hoạch${dtNames ? ' — Lỗi: ' + dtNames : ''}`, targetCalc: needMin > 0 ? `Cần giảm tối thiểu ${needMin} phút dừng máy` : 'Không để phát sinh thêm dừng máy', action: 'Kiểm tra thiết bị/khuôn đầu ca, chuẩn bị sẵn vật tư thay nhanh (SMED) và xử lý dứt điểm lỗi dừng máy lặp lại.' });
  }
  if (loss.pLoss > 0 || outputShortfall > 0) {
    const pTargetText = gapPct > 0
      ? `Để đạt Target OEE (${tOee}%): tăng +${needExtraPcsForTarget.toLocaleString()} pcs (+${needUphForTarget} UPH) | Đạt 100% CT: tăng +${outputShortfall.toLocaleString()} pcs (+${fullCtExtraUph} UPH)`
      : `Đã đạt Target OEE (${tOee}%). Để đạt 100% chuẩn CT: cần tăng thêm +${outputShortfall.toLocaleString()} pcs (+${fullCtExtraUph} UPH)`;
    tasks.push({ priority: top.key === 'P' ? 'Ưu tiên 1 (Chính)' : 'Theo dõi', factor: `P Loss: ${loss.pLoss}%`, issue: `Output thực tế ${goodQty.toLocaleString()} / ${stdOutputByRunTime.toLocaleString()} pcs chuẩn ➔ Đạt ${outputAttainmentPct}%`, targetCalc: pTargetText, action: 'Kiểm tra tốc độ chu kỳ máy (Cycle Time thực tế vs chuẩn), giảm thời gian chờ cấp phôi và thao tác thừa.' });
  }
  if (loss.qLoss > 0 || ngQty > 0) {
    const parsedNgs = parseNgString(r.NgDetails);
    const ngNames = parsedNgs.map(n => { const f = codeNGData.find(x => x.Code === n.code); return f ? `${n.code} (${f.Name}: ${n.qty} pcs)` : `${n.code}: ${n.qty} pcs`; }).join(', ');
    const knownSolutions = parsedNgs.map(n => {
      const f = codeNGData.find(x => String(x.Code).toLowerCase() === String(n.code).toLowerCase());
      return (f && (f.Cause || f.Action)) ? `[${n.code}] Nguyên nhân: ${f.Cause || 'Chưa rõ'} ➔ Khắc phục: ${f.Action || 'Kiểm tra theo chuẩn'}` : '';
    }).filter(Boolean);
    tasks.push({ priority: top.key === 'Q' ? 'Ưu tiên 1 (Chính)' : 'Theo dõi', factor: `Q Loss: ${loss.qLoss}%`, issue: `Phát sinh ${ngQty} pcs NG / ${totalQty} tổng SL${ngNames ? ' — Chi tiết: ' + ngNames : ''}`, targetCalc: needSaveNg > 0 ? `Cần giảm ít nhất ${needSaveNg} sản phẩm NG` : 'Duy trì tỷ lệ lỗi < 1%', action: knownSolutions.length > 0 ? knownSolutions.join(' | ') : 'Siết chặt kiểm tra mẫu đầu ca (First Piece), hiệu chỉnh thông số tại công đoạn phát sinh lỗi.' });
  }

  return {
    isPass, isAnomaly: anomaly.isAnomaly, anomaly, gapPct, top, runMin, cycleSec, goodQty,
    computedTargetUph, stdOutputByRunTime, outputAttainmentPct,
    reason: anomaly.isAnomaly ? `⚠️ Dữ liệu bất thường (${anomaly.issueText})` : (isPass ? 'Đạt mục tiêu' : `Chưa đạt (${top.label} ${top.val}%)`),
    tasks
  };
}
// ==================== [KẾT THÚC KHUNG JS 4A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 4B: MODAL HÀNH ĐỘNG & CHUYỂN TAB BẤT TỬ] ====================
function openActionPlanModal(r) {
  const modal = document.getElementById('actionPlanModal');
  if (!modal) return;
  const loss = calcLossBreakdown(r.Availability, r.Performance, r.Quality);
  const plan = buildActionPlan(r, loss);
  const dateClean = String(r.Date).substring(0, 10);
  const safeProc = String(r.Process);

  document.getElementById('apModalTitle').innerText = `💡 Kế Hoạch Khắc Phục: ${r.Project ? r.Project + ' - ' : ''}${safeProc} (${dateClean} - ${r.Shift})`;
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
    <div class="ap-section-title">📋 BẢNG PHÂN TÍCH CHI TIẾT & ĐỀ XUẤT VIỆC CẦN LÀM</div>
    <div class="table-responsive"><table class="modern-table"><thead><tr><th style="width:130px;">Mức độ</th><th style="width:110px;">Yếu tố Loss</th><th>Hiện trạng</th><th>Mục tiêu cải thiện</th><th>Phương án khắc phục</th></tr></thead><tbody id="apTaskTbody"></tbody></table></div>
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
  const fullFbText = `(Báo cáo khắc phục ${dateClean} - ${r.Shift}) OEE ${r.OEE}% / Target ${r.TargetOEE}%.\n${summaryForFb}`;

  document.getElementById('btnCloseApModal').onclick = () => { modal.style.display = 'none'; };
  modal.onclick = e => { if (e.target === modal) modal.style.display = 'none'; };
  document.getElementById('btnApSendFeedback').onclick = () => { modal.style.display = 'none'; navigateToAction('feedback', safeProc, fullFbText); };
  document.getElementById('btnApViewRecords').onclick = () => { modal.style.display = 'none'; document.getElementById('filterDate').value = dateClean; navigateToAction('records', safeProc); };
  modal.style.display = 'flex';
}

function switchToTab(tabName) {
  if (!tabName) return;
  if (tabName === 'admin' && !verifyEditPassword()) return;

  const targetTabEl = document.getElementById('tab-' + tabName);
  if (!targetTabEl) return;

  document.querySelectorAll('.tab-content').forEach(el => {
    el.style.display = 'none';
    el.classList.remove('active');
  });
  document.querySelectorAll('.pill-btn').forEach(el => el.classList.remove('active'));

  targetTabEl.style.display = 'block';
  targetTabEl.classList.add('active');
  const navBtn = document.querySelector(`.pill-btn[data-tab="${tabName}"]`);
  if (navBtn) navBtn.classList.add('active');

  const filterEl = document.getElementById('filterBar');
  if (filterEl) {
    filterEl.style.display = Array.of('oee', 'uph', 'downtime', 'ng', 'records').includes(tabName) ? 'flex' : 'none';
  }
  applyFilters();
}

function navigateToAction(tabName, processName, prefillText = '') {
  switchToTab(tabName);
  if (Array.of('oee', 'uph', 'downtime', 'ng', 'records').includes(tabName)) {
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
// ==================== [BẮT ĐẦU KHUNG JS 5A: RENDER BẢNG OEE & UPH] ====================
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
    const projName = String(r.Project || '-');

    const trOee = tbodyOEE.insertRow();
    const cDateOee = trOee.insertCell(); cDateOee.className = 'clickable-link'; cDateOee.innerText = dateClean; cDateOee.onclick = () => navigateToAction('records', procName);
    trOee.insertCell().innerText = r.Shift;
    trOee.insertCell().innerHTML = `<span style="font-weight:700; color:#0284c7">${projName}</span>`;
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
    oeeBtn.innerText = plan.isPass && !plan.isAnomaly ? '📊 Chi tiết ➔' : `💡 Xem ${plan.tasks.length} việc ➔`;
    oeeBtn.onclick = () => openActionPlanModal(r);
    trOee.insertCell().appendChild(oeeBtn);

    const isPassUph = uph >= tUph;
    const uphAttainPct = tUph > 0 ? +((uph / tUph) * 100).toFixed(1) : 100;
    const uphDiff = +(uph - tUph).toFixed(1);
    const uphReason = isPassUph
      ? `Đạt Target (+${uphDiff} UPH)`
      : (Number(r.DownTime_Min) > 0 && loss.aLoss >= loss.pLoss
          ? `Chưa đạt (Thiếu ${Math.abs(uphDiff)} UPH | Dừng ${r.DownTime_Min}p)`
          : `Chưa đạt (Chậm tốc độ -${Math.abs(uphDiff)} UPH)`);

    const trUph = tbodyUPH.insertRow();
    const cDateUph = trUph.insertCell(); cDateUph.className = 'clickable-link'; cDateUph.innerText = dateClean; cDateUph.onclick = () => navigateToAction('records', procName);
    trUph.insertCell().innerText = r.Shift;
    trUph.insertCell().innerHTML = `<span style="font-weight:700; color:#0284c7">${projName}</span>`;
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
    uphBtn.innerText = isPassUph ? '📊 Chi tiết ➔' : `⚡ Khắc phục (${uphAttainPct}%) ➔`;
    uphBtn.onclick = () => openActionPlanModal(r);
    trUph.insertCell().appendChild(uphBtn);
  });

  updateDashboardKpiCards(data, sumOEE, sumAvail, sumPerf, sumQual, sumTargetOEE, sumUPH, sumTargetUPH, totalGood, totalAll);
}
// ==================== [KẾT THÚC KHUNG JS 5A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 5B: CẬP NHẬT THẺ KPI DASHBOARD OEE & UPH] ====================
function updateDashboardKpiCards(data, sumOEE, sumAvail, sumPerf, sumQual, sumTargetOEE, sumUPH, sumTargetUPH, totalGood, totalAll) {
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

  if (typeof syncKpiDonutsAndNeonAlerts === 'function') syncKpiDonutsAndNeonAlerts();
  updateCharts(data);
}
// ==================== [KẾT THÚC KHUNG JS 5B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 6A: TỔNG HỢP DỮ LIỆU NGÀY & PLUGIN SỐ LIỆU] ====================
function getNeonStatusColor(actual, target) {
  if (target <= 0 || actual >= target) return '#059669';
  if (actual >= target * 0.9) return '#d97706';
  return '#dc2626';
}

function aggregateDailyChartSeries(data) {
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
  return {
    displayLabels: labels.concat(new Array(padSlots).fill('')),
    padNulls: new Array(padSlots).fill(null),
    oeeVals, targetOeeVals, oeeStack, aLossStack, pLossStack, qLossStack, uphVals, targetUphVals
  };
}
// ==================== [KẾT THÚC KHUNG JS 6A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 6B: VẼ BIỂU ĐỒ NGÀY OEE LOSS, OEE & UPH] ====================
function updateCharts(data) {
  if (typeof Chart === 'undefined') return;
  const isDark = document.body.classList.contains('dark-mode');
  const textColor = isDark ? '#f8fafc' : '#0f172a';
  const axisLineColor = isDark ? 'rgba(241, 245, 249, 0.25)' : 'rgba(15, 23, 42, 0.22)';
  const s = aggregateDailyChartSeries(data);

  const directDataLabelsPlugin = {
    id: 'directDataLabels',
    afterDatasetsDraw(chart) {
      const ctx = chart.ctx;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (chart.config.type === 'bar') {
        ctx.font = 'bold 10.5px sans-serif';
        ctx.fillStyle = isDark ? '#ffffff' : '#0f172a';
        chart.data.datasets.forEach((ds, dsIdx) => {
          const meta = chart.getDatasetMeta(dsIdx);
          if (meta.hidden) return;
          meta.data.forEach((bar, idx) => {
            const val = ds.data.at(idx);
            if (val !== null && val !== undefined && Math.abs(Number(val)) >= 4) {
              ctx.fillText(val + '%', bar.x, (bar.y + bar.base) / 2);
            }
          });
        });
      } else if (chart.config.type === 'line') {
        ctx.font = 'bold 11.5px sans-serif';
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

  const lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { top: 26, left: 6, right: 6 } },
    plugins: { legend: { position: 'bottom', labels: { color: textColor, usePointStyle: true, font: { weight: '700' } } } },
    scales: {
      x: { ticks: { color: textColor, font: { size: 11.5, weight: '700' }, maxRotation: 0 }, grid: { display: false }, border: { display: true, color: axisLineColor } },
      y: { beginAtZero: true, ticks: { color: textColor, font: { weight: '600' } }, grid: { display: false }, border: { display: true, color: axisLineColor } }
    }
  };

  if (lossChartInstance) lossChartInstance.destroy();
  lossChartInstance = new Chart(document.getElementById('lossChart'), {
    type: 'bar',
    plugins: Array.of(directDataLabelsPlugin),
    data: {
      labels: s.displayLabels,
      datasets: Array.of(
        { label: 'OEE Đạt (%)', data: s.oeeStack.concat(s.padNulls), backgroundColor: isDark ? '#10b981' : '#6faae0', borderRadius: 6, maxBarThickness: 32 },
        { label: 'A Loss (Dừng máy %)', data: s.aLossStack.concat(s.padNulls), backgroundColor: isDark ? '#8b5cf6' : '#63cfc9', borderRadius: 6, maxBarThickness: 32 },
        { label: 'P Loss (Tốc độ %)', data: s.pLossStack.concat(s.padNulls), backgroundColor: isDark ? '#2dd4bf' : '#76d794', borderRadius: 6, maxBarThickness: 32 },
        { label: 'Q Loss (Hàng lỗi %)', data: s.qLossStack.concat(s.padNulls), backgroundColor: isDark ? '#f43f5e' : '#a3e685', borderRadius: 6, maxBarThickness: 32 }
      )
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: textColor, usePointStyle: true, font: { weight: '700' } } } },
      scales: {
        x: { stacked: true, ticks: { color: textColor, font: { size: 11.5, weight: '700' }, maxRotation: 0 }, grid: { display: false } },
        y: { stacked: true, beginAtZero: true, ticks: { color: textColor, font: { weight: '600' }, callback: v => v + '%' }, grid: { display: false } }
      }
    }
  });

  if (oeeChartInstance) oeeChartInstance.destroy();
  oeeChartInstance = new Chart(document.getElementById('oeeChart'), {
    type: 'line',
    plugins: Array.of(directDataLabelsPlugin),
    data: {
      labels: s.displayLabels,
      datasets: Array.of(
        { label: 'OEE Trung Bình (%)', data: s.oeeVals.concat(s.padNulls), borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.14)', fill: true, tension: 0.35, borderWidth: 3, pointRadius: 5, pointBackgroundColor: '#34d399', pointBorderColor: '#ffffff', pointBorderWidth: 2 },
        { label: 'Target OEE (%)', data: s.targetOeeVals.concat(s.padNulls), borderColor: '#475569', borderDash: new Array(6, 6), fill: false, borderWidth: 2, pointRadius: 0 }
      )
    },
    options: lineOptions
  });

  if (uphChartInstance) uphChartInstance.destroy();
  uphChartInstance = new Chart(document.getElementById('uphChart'), {
    type: 'line',
    plugins: Array.of(directDataLabelsPlugin),
    data: {
      labels: s.displayLabels,
      datasets: Array.of(
        { label: 'UPH Trung Bình', data: s.uphVals.concat(s.padNulls), borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.14)', fill: true, tension: 0.35, borderWidth: 3, pointRadius: 5, pointBackgroundColor: '#34d399', pointBorderColor: '#ffffff', pointBorderWidth: 2 },
        { label: 'Target UPH', data: s.targetUphVals.concat(s.padNulls), borderColor: '#475569', borderDash: new Array(6, 6), fill: false, borderWidth: 2, pointRadius: 0 }
      )
    },
    options: lineOptions
  });
}
// ==================== [KẾT THÚC KHUNG JS 6B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 7A: RENDER BẢNG ADMIN 7 CỘT] ====================
function renderAdminProcessTable() {
  const tbProc = document.getElementById('table-admin');
  if (!tbProc) return;
  tbProc.innerHTML = '';

  adminData.forEach((item, idx) => {
    const ct = toCleanNum(item.CycleTime_Sec, 0);
    const uph = toCleanNum(item.TargetUPH, 0) || (ct > 0 ? +(3600 / ct).toFixed(1) : 0);
    const price = toCleanNum(item.Price, 0);
    const oee = toCleanNum(item.TargetOEE, 85);

    item.CycleTime_Sec = ct;
    item.TargetUPH = uph;
    item.Price = price;
    item.TargetOEE = oee;

    const tr = tbProc.insertRow();
    tr.insertCell().innerHTML = `<input type="text" value="${item.Process || ''}" class="modern-input ed-p" style="font-weight:700">`;
    tr.insertCell().innerHTML = `<input type="text" value="${item.Project || ''}" placeholder="Project" class="modern-input ed-proj" style="font-weight:600; color:#0284c7">`;
    tr.insertCell().innerHTML = `<input type="number" step="0.1" value="${ct}" class="modern-input ed-c">`;
    tr.insertCell().innerHTML = `<input type="number" step="0.01" value="${price}" class="modern-input ed-price" style="font-weight:700; color:#059669">`;
    tr.insertCell().innerHTML = `<input type="number" step="0.1" value="${uph}" class="modern-input ed-u">`;
    tr.insertCell().innerHTML = `<input type="number" value="${oee}" class="modern-input ed-o">`;
    tr.insertCell().innerHTML = `<button type="button" class="del-btn">Xóa</button>`;

    tr.querySelector('.ed-p').addEventListener('change', e => { isEditingAdmin = true; adminData.at(idx).Process = e.target.value.trim(); populateDropdowns(); });
    tr.querySelector('.ed-proj').addEventListener('change', e => { isEditingAdmin = true; adminData.at(idx).Project = e.target.value.trim(); populateDropdowns(); });
    tr.querySelector('.ed-c').addEventListener('change', e => {
      isEditingAdmin = true;
      const newCt = toCleanNum(e.target.value, 0);
      adminData.at(idx).CycleTime_Sec = newCt;
      if (newCt > 0) {
        const calcU = +(3600 / newCt).toFixed(1);
        adminData.at(idx).TargetUPH = calcU;
        tr.querySelector('.ed-u').value = calcU;
      }
    });
    tr.querySelector('.ed-price').addEventListener('change', e => { isEditingAdmin = true; adminData.at(idx).Price = toCleanNum(e.target.value, 0); });
    tr.querySelector('.ed-u').addEventListener('change', e => { isEditingAdmin = true; adminData.at(idx).TargetUPH = toCleanNum(e.target.value, 0); });
    tr.querySelector('.ed-o').addEventListener('change', e => { isEditingAdmin = true; adminData.at(idx).TargetOEE = toCleanNum(e.target.value, 85); });
    tr.querySelector('.del-btn').addEventListener('click', () => { isEditingAdmin = true; adminData.splice(idx, 1); renderAllAdminTables(); populateDropdowns(); });
  });
}
// ==================== [KẾT THÚC KHUNG JS 7A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 7B: RENDER BẢNG CODE NG, DT & PHẢN HỒI] ====================
function renderAllAdminTables() {
  renderAdminProcessTable();

  const tbNG = document.getElementById('table-admin-ng');
  if (tbNG) {
    tbNG.innerHTML = '';
    codeNGData.forEach((item, idx) => {
      const tr = tbNG.insertRow();
      tr.insertCell().innerHTML = `<input type="text" value="${item.Code || ''}" class="modern-input ed-ngc" style="font-weight:700">`;
      tr.insertCell().innerHTML = `<input type="text" value="${item.Name || ''}" class="modern-input ed-ngn">`;
      tr.insertCell().innerHTML = `<input type="text" value="${item.Cause || ''}" placeholder="Nguyên nhân..." class="modern-input ed-ngcause">`;
      tr.insertCell().innerHTML = `<input type="text" value="${item.Action || ''}" placeholder="Khắc phục..." class="modern-input ed-ngact">`;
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
    row.insertCell().innerHTML = `<span class="badge-fail">${fb.Category}</span>`;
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
// ==================== [KẾT THÚC KHUNG JS 7B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 8A: SỰ KIỆN MENU TOÀN CỤC & BỘ LỌC] ====================
document.addEventListener('click', function(e) {
  const navBtn = e.target.closest('.pill-btn[data-tab]');
  if (navBtn) {
    e.preventDefault();
    const tabName = navBtn.getAttribute('data-tab');
    switchToTab(tabName);
    return;
  }

  if (e.target.closest('#btnSyncNow')) {
    isEditingAdmin = false;
    manualSync();
    return;
  }

  if (e.target.closest('#btnTheme')) {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    const btnTheme = document.getElementById('btnTheme');
    if (btnTheme) btnTheme.innerText = isDark ? "☀️ Light Mode" : "🌙 Dark Mode";
    localStorage.setItem('themeMode', isDark ? 'dark' : 'light');
    applyFilters();
  }
});

document.addEventListener("DOMContentLoaded", function() {
  const dateInput = document.getElementById('inpDate');
  if (dateInput) dateInput.valueAsDate = new Date();

  if (localStorage.getItem('themeMode') === 'dark') {
    document.body.classList.add('dark-mode');
    if (document.getElementById('btnTheme')) document.getElementById('btnTheme').innerText = "☀️ Light Mode";
  }

  document.getElementById('inpProject')?.addEventListener('change', syncInputProcessesByProject);
  document.getElementById('inpProcess')?.addEventListener('change', updateInputStandardPreview);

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

  Array.of('filterYear', 'filterMonth', 'filterDate', 'filterShift', 'filterProject', 'filterProcess').forEach(id => {
    document.getElementById(id)?.addEventListener('change', applyFilters);
  });
  document.getElementById('searchRecordText')?.addEventListener('input', applyFilters);
  document.getElementById('btnResetFilter')?.addEventListener('click', () => {
    Array.of('filterProject', 'filterProcess', 'filterShift', 'filterMonth', 'filterYear').forEach(id => {
      if (document.getElementById(id)) document.getElementById(id).value = 'ALL';
    });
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
// ==================== [KẾT THÚC KHUNG JS 8A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 8B: DÒNG ĐỘNG FORM NHẬP LIỆU & LƯU SẢN LƯỢNG] ====================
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

  document.getElementById('prodForm')?.addEventListener('submit', async function(e) {
    e.preventDefault();
    const btn = document.getElementById('btnSubmitProd');
    btn.disabled = true; btn.innerText = "⏳ Đang tính toán & lưu...";

    const selectedProc = document.getElementById('inpProcess').value;
    const selectedProj = document.getElementById('inpProject')?.value || '';
    const std = findAdminStandard(selectedProc, selectedProj);
    const finalProj = selectedProj || std.Project || '';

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
      Date: document.getElementById('inpDate').value,
      Shift: document.getElementById('inpShift').value,
      Project: finalProj,
      Process: selectedProc,
      mode: saveMode,
      CycleTime_Sec: Number(std.CycleTime_Sec),
      TargetOEE: Number(std.TargetOEE || 85),
      TargetUPH: calcTargetUphFromOutputAndCT(goodQty, std.CycleTime_Sec),
      Price: Number(std.Price || 0),
      PlanTime_Min: planTime,
      DownTime_Min: totalDownTime,
      TotalQty: totalQty,
      GoodQty: goodQty,
      NgDetails: formatDetailText(ngDetails),
      DtDetails: formatDetailText(dtDetails),
      PlanDtDetails: formatDetailText(planDtDetails),
      ShiftStart: `${startTimeVal}|${shiftBreakVal}`,
      ShiftEnd: endTimeVal,
      DtHistory: dtHistArr.join(' | '),
      PlanDtHistory: pdtHistArr.join(' | ')
    };

    if (!API_URL) {
      alert("⚠️ Chưa gắn link API_URL của Google Apps Script!");
      btn.disabled = false;
      btn.innerText = "💾 Lưu & Đồng Bộ Lên Google Sheet";
      return;
    }

    const formBody = new URLSearchParams();
    formBody.append('payload', JSON.stringify({ action: 'saveProduction', data: item }));
    await fetch(API_URL, { method: 'POST', mode: 'no-cors', body: formBody });

    alert(editingRecordMode ? "✅ Đã cập nhật lại bản ghi đã sửa!" : "✅ Đã lưu dữ liệu sản xuất lên Google Sheet!");
    resetInputFormToNew();
    btn.disabled = false;
    lastDataSnapshot = "";
    setTimeout(manualSync, 800);
  });
// ==================== [KẾT THÚC KHUNG JS 8B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 9A: PHẢN HỒI, NÚT ADMIN & LOAD EXCEL 4 CỘT] ====================
  document.getElementById('fbForm')?.addEventListener('submit', async function(e) {
    e.preventDefault();
    const fb = { Timestamp: new Date().toLocaleString('vi-VN'), Process: document.getElementById('fbProcess').value, Sender: document.getElementById('fbSender').value, Category: document.getElementById('fbCategory').value, Content: document.getElementById('fbContent').value };
    if (API_URL) {
      const formBody = new URLSearchParams();
      formBody.append('payload', JSON.stringify({ action: 'saveFeedback', data: fb }));
      await fetch(API_URL, { method: 'POST', mode: 'no-cors', body: formBody });
    }
    alert("✅ Đã gửi phản hồi!");
    document.getElementById('fbContent').value = '';
    setTimeout(manualSync, 800);
  });

  document.getElementById('btnClearProc')?.addEventListener('click', () => { if (confirm("Xóa toàn bộ Công đoạn?")) { isEditingAdmin = true; adminData = new Array(); renderAllAdminTables(); populateDropdowns(); } });
  document.getElementById('btnClearNG')?.addEventListener('click', () => { if (confirm("Xóa toàn bộ Code NG?")) { isEditingAdmin = true; codeNGData = new Array(); renderAllAdminTables(); } });
  document.getElementById('btnClearDT')?.addEventListener('click', () => { if (confirm("Xóa toàn bộ Code Dừng Máy?")) { isEditingAdmin = true; codeDTData = new Array(); renderAllAdminTables(); } });

  document.getElementById('btnAddAdmin')?.addEventListener('click', () => {
    const proc = (document.getElementById('admProcess')?.value || '').trim();
    const proj = (document.getElementById('admProject')?.value || '').trim();
    const cyc = toCleanNum(document.getElementById('admCycle')?.value, 0);
    const price = toCleanNum(document.getElementById('admPrice')?.value, 0);
    const oee = toCleanNum(document.getElementById('admOEE')?.value, 85);
    if (!proc || cyc <= 0) return alert("⚠️ Nhập đủ Tên công đoạn và Cycle time (giây)!");

    const calcUph = +(3600 / cyc).toFixed(1);
    isEditingAdmin = true;
    const idx = adminData.findIndex(x =>
      String(x.Process || '').trim().toLowerCase() === proc.toLowerCase() &&
      String(x.Project || '').trim().toLowerCase() === proj.toLowerCase()
    );
    const newItem = { Process: proc, Project: proj, CycleTime_Sec: cyc, TargetUPH: calcUph, Price: price, TargetOEE: oee };
    if (idx > -1) adminData.splice(idx, 1, newItem); else adminData.push(newItem);

    renderAllAdminTables(); populateDropdowns();
    Array.of('admProcess', 'admProject', 'admCycle', 'admPrice').forEach(id => {
      if (document.getElementById(id)) document.getElementById(id).value = '';
    });
  });

  document.getElementById('btnAddNG')?.addEventListener('click', () => {
    const c = (document.getElementById('admNgCode')?.value || '').trim();
    const n = (document.getElementById('admNgName')?.value || '').trim();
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
    const c = (document.getElementById('admDtCode')?.value || '').trim();
    const n = (document.getElementById('admDtName')?.value || '').trim();
    if (!c || !n) return alert("Nhập đủ Code dừng máy và Tên lỗi!");
    isEditingAdmin = true; codeDTData.push({ Code: c, Name: n }); renderAllAdminTables();
    document.getElementById('admDtCode').value = ''; document.getElementById('admDtName').value = '';
  });

  document.getElementById('btnSyncAllAdmin')?.addEventListener('click', async () => {
    if (!API_URL) return alert("⚠️ Bạn chưa dán link Web App Google Apps Script vào biến API_URL!");
    const btn = document.getElementById('btnSyncAllAdmin');
    btn.disabled = true; btn.innerText = "⏳ Đang lưu lên Google Sheet...";
    try {
      const formBody = new URLSearchParams();
      formBody.append('payload', JSON.stringify({ action: 'saveAllAdmin', admin: adminData, codeNG: codeNGData, codeDT: codeDTData }));
      await fetch(API_URL, { method: 'POST', mode: 'no-cors', body: formBody });
      isEditingAdmin = false;
      alert("✅ Đã đồng bộ toàn bộ 3 danh mục lên Google Sheet!");
      setTimeout(manualSync, 1000);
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
      const p = String(r.at(0) || '').replace(/\r?\n/g, ' ').trim();
      const proj = String(r.at(1) || '').replace(/\r?\n/g, ' ').trim();
      const cyc = toCleanNum(r.at(2), 0);
      const price = toCleanNum(r.at(3), 0);
      if (!p || p.toLowerCase() === 'process' || cyc <= 0) return;

      const calcUph = +(3600 / cyc).toFixed(1);
      const item = { Process: p, Project: proj, CycleTime_Sec: cyc, TargetUPH: calcUph, Price: price, TargetOEE: 85 };
      const idx = adminData.findIndex(x =>
        String(x.Process || '').trim().toLowerCase() === p.toLowerCase() &&
        String(x.Project || '').trim().toLowerCase() === proj.toLowerCase()
      );
      if (idx > -1) adminData.splice(idx, 1, item); else adminData.push(item);
      count++;
    });
    renderAllAdminTables(); populateDropdowns();
    alert(`✅ Đã nạp ${count} công đoạn (kèm Project & Price $)!\nBấm "☁️ Lưu Toàn Bộ Lên Google Sheet" để lưu lại.`);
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
    renderAllAdminTables(); alert(`✅ Đã nạp ${count} Code NG!`);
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
// ==================== [KẾT THÚC KHUNG JS 9A] ====================

// ==================== [BẮT ĐẦU KHUNG JS 9B: BỘ LỌC BIỂU ĐỒ CÔNG ĐOẠN & KHỞI CHẠY 0MS] ====================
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

  // 1. Nạp dữ liệu tức thì từ bộ nhớ đệm 0ms -> Không khóa thao tác lúc mở trang
  applyCachedDataInstantly();
  // 2. Gọi đồng bộ ngầm với Google Sheet ngay lập tức (không chờ 30s)
  fetchAllData(true);
});
// ==================== [KẾT THÚC KHUNG JS 9B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 9C: BIỂU ĐỒ CÔNG ĐOẠN & VÒNG TRÒN SVG DONUT] ====================
let procOeeChartInst = null;
let procUphChartInst = null;
let selectedProcsOee = new Set();
let selectedProcsUph = new Set();

function renderMultiProcCheckboxes(boxId, btnId, selectedSet, onChangeCallback) {
  const box = document.getElementById(boxId);
  const btn = document.getElementById(btnId);
  if (!box || !btn) return;
  const allProcs = Array.from(new Set(adminData.map(x => x.Process).filter(Boolean)));
  box.innerHTML = '';

  const allLabel = document.createElement('label');
  allLabel.style.cssText = 'display:inline-flex; align-items:center; gap:5px; padding:5px 10px; border-radius:8px; background:rgba(27,94,58,0.12); font-size:12px; font-weight:800; cursor:pointer;';
  const allChk = document.createElement('input');
  allChk.type = 'checkbox';
  allChk.checked = selectedSet.size === 0;
  allChk.onchange = () => { selectedSet.clear(); renderMultiProcCheckboxes(boxId, btnId, selectedSet, onChangeCallback); onChangeCallback(); };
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
      if (chk.checked) selectedSet.add(pName); else selectedSet.delete(pName);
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
  const textColor = isDark ? '#f8fafc' : '#0f172a';
  const ARCH_PALETTE = Array.of('#a3e685', '#76d794', '#63cfc9', '#9cd6ea', '#6faae0');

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

  const barColors = actualArr.map((_, i) => ARCH_PALETTE.at(i % ARCH_PALETTE.length));
  const actualDataset = isOeeMode
    ? { type: 'bar', label: 'OEE Trung Bình (%)', data: actualArr, backgroundColor: barColors, borderRadius: { topLeft: 20, topRight: 20 }, maxBarThickness: 44 }
    : { type: 'line', label: 'UPH Thực Tế TB', data: actualArr, borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.16)', fill: true, tension: 0.35, borderWidth: 3, pointRadius: 5, pointBackgroundColor: '#34d399', pointBorderColor: '#ffffff', pointBorderWidth: 2 };

  if (instRef) instRef.destroy();
  return new Chart(canvas, {
    data: {
      labels,
      datasets: Array.of(
        actualDataset,
        { type: 'line', label: isOeeMode ? 'Target OEE (%)' : 'Target UPH (C/T)', data: targetArr, borderColor: '#475569', borderDash: new Array(6, 6), borderWidth: 2, pointRadius: isOeeMode ? 4 : 0, fill: false }
      )
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 24 } },
      plugins: { legend: { position: 'bottom', labels: { color: textColor, usePointStyle: true, font: { weight: '700' } } } },
      scales: {
        x: { ticks: { color: textColor, font: { size: 11.5, weight: '700' } }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: textColor, font: { weight: '600' } }, grid: { display: false } }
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
    if (prog) { prog.setAttribute('stroke-dasharray', circumference); prog.setAttribute('stroke-dashoffset', dashOffset); }
    const span = el.querySelector('.ring-text');
    if (span && span.innerText !== displayTxt) span.innerText = displayTxt;
  }
}

function syncKpiDonutsAndNeonAlerts() {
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
}
// ==================== [KẾT THÚC KHUNG JS 9C] ====================
// ==================== [BẮT ĐẦU KHUNG JS 10A: PHÂN TÍCH DOWNTIME (MTTR, MTBF, Ai) & PARETO] ====================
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
      ctx.font = 'bold 11.5px sans-serif';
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
      datasets: Array.of({ label: unitSuffix === 'p' ? 'Phút dừng máy' : 'Tỉ lệ hàng hư (%)', data: values, backgroundColor: barColor, borderRadius: 999, barThickness: 12 })
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 48 } },
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, ticks: { color: textColor, font: { weight: '600' } }, grid: { display: false } },
        y: { ticks: { color: textColor, font: { size: 11.5, weight: '700' } }, grid: { display: false } }
      }
    }
  });
}

function analyzeDeepDowntimeAndNg(data) {
  const isDark = document.body.classList.contains('dark-mode');
  const textColor = isDark ? '#f8fafc' : '#0f172a';

  const dtMap = new Map();
  const procDtMap = new Map();
  let totalUnplannedMin = 0, totalPlanDtMin = 0, totalPlanShiftMin = 0, totalDtEvents = 0, maxSingleDt = 0;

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
        if (mins > maxSingleDt) maxSingleDt = mins;
        if (!dtMap.has(code)) dtMap.set(code, { code, mins: 0, count: 0, procs: new Set() });
        const e = dtMap.get(code); e.mins += mins; e.count += 1; e.procs.add(r.Process);
      });
    } else if (rowDown > 0) {
      totalDtEvents++;
      if (rowDown > maxSingleDt) maxSingleDt = rowDown;
      if (!dtMap.has('CHƯA_MÃ')) dtMap.set('CHƯA_MÃ', { code: 'CHƯA_MÃ', mins: 0, count: 0, procs: new Set() });
      const e = dtMap.get('CHƯA_MÃ'); e.mins += rowDown; e.count += 1; e.procs.add(r.Process);
    }
  });

  const runTimeMin = Math.max(0, totalPlanShiftMin - totalUnplannedMin);
  const runHours = (runTimeMin / 60).toFixed(1);
  const dtRatePct = totalPlanShiftMin > 0 ? +((totalUnplannedMin / totalPlanShiftMin) * 100).toFixed(1) : 0;
  const aiPct = totalPlanShiftMin > 0 ? Math.max(0, +(100 - dtRatePct).toFixed(1)) : 100;
  const mttr = totalDtEvents > 0 ? +(totalUnplannedMin / totalDtEvents).toFixed(1) : 0;
  const mtbf = totalDtEvents > 0 ? +(runTimeMin / totalDtEvents).toFixed(1) : runTimeMin;

  const sortedDt = Array.from(dtMap.values()).sort((a, b) => b.mins - a.mins);
  const topDt = sortedDt.at(0);
  const topDtPct = (topDt && totalUnplannedMin > 0) ? +((topDt.mins / totalUnplannedMin) * 100).toFixed(1) : 0;
  const topDtInfo = topDt ? codeDTData.find(x => x.Code === topDt.code) : null;

  if (document.getElementById('dt-kpi-mttr')) {
    document.getElementById('dt-kpi-total').innerText = `${totalUnplannedMin.toLocaleString()}p`;
    document.getElementById('dt-kpi-count').innerText = `${totalDtEvents} lần dừng • Plan: ${totalPlanDtMin.toLocaleString()}p`;
    if (document.getElementById('dt-kpi-runtime')) document.getElementById('dt-kpi-runtime').innerText = `Chạy máy: ${runTimeMin.toLocaleString()}p (${runHours}h)`;
    renderRoundedSvgDonut('ring-dt-rate', dtRatePct, `${dtRatePct}%`);

    document.getElementById('dt-kpi-mttr').innerText = `${mttr}p`;
    document.getElementById('dt-kpi-mttr-sub').innerText = totalDtEvents > 0 ? `TB ${totalDtEvents} lần xử lý sự cố` : 'Không có sự cố dừng máy';
    if (document.getElementById('dt-kpi-mttr-badge')) document.getElementById('dt-kpi-mttr-badge').innerText = `Chuẩn < 15p • Dài nhất: ${maxSingleDt}p`;
    renderRoundedSvgDonut('ring-dt-mttr', Math.min(100, (mttr / 30) * 100), `${Math.round(mttr)}p`);

    document.getElementById('dt-kpi-top-code').innerText = topDt ? `${topDt.code} (${topDt.mins}p)` : '-';
    document.getElementById('dt-kpi-top-name').innerText = topDtInfo ? topDtInfo.Name : (topDt ? 'Chưa đặt tên trong Admin' : 'Không có dừng máy');
    if (document.getElementById('dt-kpi-top-badge')) document.getElementById('dt-kpi-top-badge').innerText = topDt ? `Chiếm ${topDtPct}% tổng dừng (${topDt.count} lần)` : 'Vận hành ổn định';
    renderRoundedSvgDonut('ring-dt-top', topDtPct, `${topDtPct}%`);

    document.getElementById('dt-kpi-mtbf').innerText = `${mtbf.toLocaleString()}p`;
    if (document.getElementById('dt-kpi-ai-badge')) document.getElementById('dt-kpi-ai-badge').innerText = `Sẵn sàng nội tại (Ai): ${aiPct}%`;
    renderRoundedSvgDonut('ring-dt-avail', aiPct, `${aiPct}%`);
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
      const row = dtTbody.insertRow();
      row.insertCell().innerHTML = `<strong>#${idx + 1}</strong>`;
      row.insertCell().innerHTML = `<span class="${(cumDt <= 85 || idx === 0) ? 'badge-fail' : 'badge-pass'}">${item.code}</span>`;
      row.insertCell().innerHTML = `<strong>${errName}</strong>`;
      row.insertCell().innerText = `${item.count} lần`;
      row.insertCell().innerHTML = `<span style="color:#dc2626; font-weight:800">${item.mins.toLocaleString()} phút</span>`;
      row.insertCell().innerHTML = `<strong>${share}%</strong>`;
      row.insertCell().innerHTML = `<span style="color:#1b5e3a; font-weight:700">${Math.min(100, cumDt)}%</span>`;
      row.insertCell().innerText = Array.from(item.procs).join(', ');
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'action-chip-btn'; btn.innerText = '🔧 Lập phiếu ➔';
      btn.onclick = () => navigateToAction('feedback', Array.from(item.procs).at(0) || '', `Xử lý mã dừng máy ${item.code} (${errName}) - Tổng ${item.mins} phút`);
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
          { type: 'bar', label: 'Thời gian dừng (phút)', data: sortedDt.map(x => x.mins), backgroundColor: '#6faae0', borderRadius: 8, maxBarThickness: 38, yAxisID: 'y' },
          { type: 'line', label: 'Tích lũy Pareto (%)', data: sortedDt.map(x => { runSumDt += x.mins; return totalUnplannedMin > 0 ? +((runSumDt / totalUnplannedMin) * 100).toFixed(1) : 0; }), borderColor: '#d97706', borderWidth: 3, tension: 0.25, pointRadius: 5, yAxisID: 'y1' }
        )
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { color: textColor, font: { weight: '700' } } } },
        scales: {
          x: { ticks: { color: textColor, font: { weight: '700' } }, grid: { display: false } },
          y: { beginAtZero: true, position: 'left', ticks: { color: textColor, font: { weight: '600' } }, grid: { display: false } },
          y1: { beginAtZero: true, max: 114, position: 'right', ticks: { color: '#d97706', font: { weight: '700' }, callback: v => v + '%' }, grid: { display: false } }
        }
      }
    });
  }

  const sortedProcDt = Array.from(procDtMap.entries()).sort((a, b) => b.at(1) - a.at(1));
  dtProcBarChartInst = drawHorizontalTopProcChart('dtProcBarChart', dtProcBarChartInst, sortedProcDt.map(x => x.at(0)), sortedProcDt.map(x => x.at(1)), 'p', '#16a34a', textColor);

  renderDeepNgAndScrapCards(data, textColor);
}
// ==================== [KẾT THÚC KHUNG JS 10A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 10B: SCRAP COST ($), REVENUE ($), CPK & PARETO NG] ====================
function calcZScoreFromYield(yieldRate) {
  if (yieldRate >= 0.9999966) return 4.5;
  if (yieldRate <= 0.0000034) return -4.5;
  const p = yieldRate;
  const a1 = -39.69683028665376, a2 = 220.9460984245205, a3 = -275.9285104469687;
  const a4 = 138.3577518672690, a5 = -30.66479806614716, a6 = 2.506628277459239;
  const b1 = -54.47609879822406, b2 = 161.5858368580409, b3 = -155.6989798598866;
  const b4 = 66.80131188771972, b5 = -13.28068155288572;
  const c1 = -0.007784894002430293, c2 = -0.3223964580411365, c3 = -2.400758277161838;
  const c4 = -2.549732539343734, c5 = 4.374664141464968, c6 = 2.938163982698783;
  const d1 = 0.007784695709041462, d2 = 0.3224671290700398, d3 = 2.445134137142996, d4 = 3.754408661907416;
  const pLow = 0.02425, pHigh = 1 - pLow;
  let q, r;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) / ((((d1 * q + d2) * q + d3) * q + d4) * q + 1);
  } else if (p <= pHigh) {
    q = p - 0.5; r = q * q;
    return (((((a1 * r + a2) * r + a3) * r + a4) * r + a5) * r + a6) * q / (((((b1 * r + b2) * r + b3) * r + b4) * r + b5) * r + 1);
  } else {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) / ((((d1 * q + d2) * q + d3) * q + d4) * q + 1);
  }
}

function renderDeepNgAndScrapCards(data, textColor) {
  const formatUsd = val => '$' + Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ngMap = new Map();
  const procNgStats = new Map();
  let totalNgQty = 0, totalGoodQty = 0, totalAllProd = 0, totalScrapCost = 0, totalRevenue = 0;

  data.forEach(r => {
    const rowTot = Number(r.TotalQty || 0);
    const rowGood = Number(r.GoodQty || 0);
    const rowNg = Math.max(0, rowTot - rowGood);

    let unitPrice = toCleanNum(r.Price, 0);
    if (unitPrice <= 0 && typeof findAdminStandard === 'function') {
      unitPrice = toCleanNum(findAdminStandard(r.Process, r.Project || '').Price, 0);
    }

    totalNgQty += rowNg; totalGoodQty += rowGood; totalAllProd += rowTot;
    totalScrapCost += rowNg * unitPrice;
    totalRevenue += rowGood * unitPrice;

    if (!procNgStats.has(r.Process)) procNgStats.set(r.Process, { ng: 0, tot: 0 });
    const ps = procNgStats.get(r.Process); ps.ng += rowNg; ps.tot += rowTot;

    parseNgString(r.NgDetails).forEach(item => {
      if (!item.code && item.qty <= 0) return;
      const code = (item.code || 'KHÁC').trim();
      if (!ngMap.has(code)) ngMap.set(code, { code, qty: 0, cost: 0, count: 0, procs: new Set() });
      const e = ngMap.get(code);
      e.qty += item.qty;
      e.cost += item.qty * unitPrice;
      e.count += 1;
      e.procs.add(r.Process);
    });
  });

  const sortedNg = Array.from(ngMap.values()).sort((a, b) => b.qty - a.qty);
  const ngRatePct = totalAllProd > 0 ? +((totalNgQty / totalAllProd) * 100).toFixed(2) : 0;
  const okRatePct = totalAllProd > 0 ? +((totalGoodQty / totalAllProd) * 100).toFixed(2) : 100;
  const scrapToRevPct = totalRevenue > 0 ? +((totalScrapCost / totalRevenue) * 100).toFixed(2) : 0;
  const dpmo = totalAllProd > 0 ? Math.round((totalNgQty / totalAllProd) * 1000000) : 0;

  let sigmaLevel = 6.00, cpkVal = 2.00;
  if (totalAllProd > 0 && totalNgQty > 0) {
    const yieldRatio = Math.max(0.0001, Math.min(0.9999966, totalGoodQty / totalAllProd));
    const zShortTerm = calcZScoreFromYield(yieldRatio) + 1.5;
    sigmaLevel = +Math.max(0, Math.min(6.0, zShortTerm)).toFixed(2);
    cpkVal = +Math.max(0, Math.min(2.0, sigmaLevel / 3)).toFixed(2);
  }

  const topNg = sortedNg.at(0);
  const topNgPct = (topNg && totalNgQty > 0) ? +((topNg.qty / totalNgQty) * 100).toFixed(1) : 0;
  const topNgInfo = topNg ? codeNGData.find(x => x.Code === topNg.code) : null;

  if (document.getElementById('ng-kpi-revenue')) {
    document.getElementById('ng-kpi-total').innerText = `${totalNgQty.toLocaleString()} pcs`;
    document.getElementById('ng-kpi-total-all').innerText = `Tỉ lệ NG: ${ngRatePct}% (${totalAllProd.toLocaleString()} SP)`;
    if (document.getElementById('ng-kpi-scrap-badge')) document.getElementById('ng-kpi-scrap-badge').innerText = `💸 Scrap Cost: ${formatUsd(totalScrapCost)}`;
    renderRoundedSvgDonut('ring-ng-tab-rate', ngRatePct, `${ngRatePct}%`);

    document.getElementById('ng-kpi-revenue').innerText = formatUsd(totalRevenue);
    if (document.getElementById('ng-kpi-rev-sub')) document.getElementById('ng-kpi-rev-sub').innerText = `Hàng đạt: ${totalGoodQty.toLocaleString()} SP (${okRatePct}%)`;
    if (document.getElementById('ng-kpi-rev-loss-badge')) document.getElementById('ng-kpi-rev-loss-badge').innerText = `Tỉ lệ Scrap / Doanh thu: ${scrapToRevPct}%`;
    renderRoundedSvgDonut('ring-ng-tab-qual', okRatePct, `${Math.round(okRatePct)}%`);

    document.getElementById('ng-kpi-top-code').innerText = topNg ? `${topNg.code} (${topNg.qty} pcs)` : '-';
    document.getElementById('ng-kpi-top-name').innerText = topNgInfo ? topNgInfo.Name : (topNg ? 'Chưa đặt tên trong Admin' : 'Không có hàng hư');
    if (document.getElementById('ng-kpi-top-badge')) {
      document.getElementById('ng-kpi-top-badge').innerText = topNg ? `Chiếm ${topNgPct}% lỗi • Scrap: ${formatUsd(topNg.cost)}` : 'Chiếm 0% tổng lỗi • Scrap: $0.00';
    }
    renderRoundedSvgDonut('ring-ng-tab-top', topNgPct, `${topNgPct}%`);

    document.getElementById('ng-kpi-sigma').innerText = `Cpk ${cpkVal.toFixed(2)} • ${sigmaLevel.toFixed(2)}σ`;
    document.getElementById('ng-kpi-dpmo-sub').innerText = `${dpmo.toLocaleString()} DPMO (${sortedNg.length} mã lỗi)`;
    if (document.getElementById('ng-kpi-cpk-badge')) document.getElementById('ng-kpi-cpk-badge').innerText = `Tỉ lệ NG: ${ngRatePct}% • Chuẩn Cpk ≥ 1.33`;
    renderRoundedSvgDonut('ring-ng-tab-sigma', Math.min(100, (sigmaLevel / 6.0) * 100), `${sigmaLevel.toFixed(1)}σ`);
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
      const row = ngTbody.insertRow();
      row.insertCell().innerHTML = `<strong>#${idx + 1}</strong>`;
      row.insertCell().innerHTML = `<span class="${(cumNg <= 85 || idx === 0) ? 'badge-fail' : 'badge-pass'}">${item.code}</span>`;
      row.insertCell().innerHTML = `<strong>${errName}</strong>`;
      row.insertCell().innerText = `${item.count} ca`;
      row.insertCell().innerHTML = `<span style="color:#dc2626; font-weight:800">${item.qty.toLocaleString()} pcs (${formatUsd(item.cost)})</span>`;
      row.insertCell().innerHTML = `<strong>${share}%</strong>`;
      row.insertCell().innerHTML = `<span style="color:#4f46e5; font-weight:700">${Math.min(100, cumNg)}%</span>`;
      row.insertCell().innerText = Array.from(item.procs).join(', ');
      row.insertCell().innerText = (found && found.Action) ? found.Action : 'Kiểm tra thiết bị & thông số đầu ca';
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
          { type: 'bar', label: 'Số lượng hàng hư (pcs)', data: sortedNg.map(x => x.qty), backgroundColor: '#6faae0', borderRadius: 8, maxBarThickness: 38, yAxisID: 'y' },
          { type: 'line', label: 'Tích lũy Pareto (%)', data: sortedNg.map(x => { runSumNg += x.qty; return totalNgQty > 0 ? +((runSumNg / totalNgQty) * 100).toFixed(1) : 0; }), borderColor: '#d97706', borderWidth: 3, tension: 0.25, pointRadius: 5, yAxisID: 'y1' }
        )
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { color: textColor, font: { weight: '700' } } } },
        scales: {
          x: { ticks: { color: textColor, font: { weight: '700' } }, grid: { display: false } },
          y: { beginAtZero: true, position: 'left', ticks: { color: textColor, font: { weight: '600' } }, grid: { display: false } },
          y1: { beginAtZero: true, max: 114, position: 'right', ticks: { color: '#d97706', font: { weight: '700' }, callback: v => v + '%' }, grid: { display: false } }
        }
      }
    });
  }

  const procNgRates = Array.from(procNgStats.entries())
    .map(([p, s]) => ({ p, rate: s.tot > 0 ? +((s.ng / s.tot) * 100).toFixed(2) : 0 }))
    .filter(x => x.rate > 0)
    .sort((a, b) => b.rate - a.rate);
  ngProcBarChartInst = drawHorizontalTopProcChart('ngProcBarChart', ngProcBarChartInst, procNgRates.map(x => x.p), procNgRates.map(x => x.rate), '%', '#16a34a', textColor);
}
// ==================== [KẾT THÚC KHUNG JS 10B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 10C: BIỂU ĐỒ VÒM TRÒN, GRADIENT & THỜI TIẾT HEADER] ====================
(function initVisualsAndLiveHeader() {
  const oldSvg = document.getElementById('floworaSvgDefs');
  if (oldSvg) oldSvg.remove();
  const svgWrap = document.createElement('div');
  svgWrap.id = 'floworaSvgDefs';
  svgWrap.style.cssText = 'position:absolute; width:0; height:0; overflow:hidden; pointer-events:none;';
  svgWrap.innerHTML = `<svg width="0" height="0"><defs><linearGradient id="floworaMultiGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#16a34a"/><stop offset="55%" stop-color="#2563eb"/><stop offset="100%" stop-color="#8b5cf6"/></linearGradient></defs></svg>`;
  document.body.appendChild(svgWrap);

  if (typeof Chart !== 'undefined') {
    const ARCH_PALETTE = Array.of('#a3e685', '#76d794', '#63cfc9', '#9cd6ea', '#6faae0');
    Chart.register({
      id: 'finalPastelArchCharts',
      beforeUpdate(chart) {
        if (document.body.classList.contains('dark-mode')) return;
        const id = chart.canvas?.id;
        if (id === 'procOeeChart' && chart.data.datasets.length >= 1) {
          const ds0 = chart.data.datasets.at(0);
          ds0.backgroundColor = ds0.data.map((_, i) => ARCH_PALETTE.at(i % ARCH_PALETTE.length));
          ds0.borderRadius = { topLeft: 22, topRight: 22 };
        }
        if (id === 'lossChart' && chart.data.datasets.length >= 4) {
          chart.data.datasets.at(0).backgroundColor = '#6faae0';
          chart.data.datasets.at(1).backgroundColor = '#63cfc9';
          chart.data.datasets.at(2).backgroundColor = '#76d794';
          chart.data.datasets.at(3).backgroundColor = '#a3e685';
        }
        if (id === 'dtParetoChart' || id === 'ngParetoChart') {
          const barDs = chart.data.datasets.at(0);
          if (barDs) {
            barDs.backgroundColor = barDs.data.map((_, i) => ARCH_PALETTE.at(i % ARCH_PALETTE.length));
            barDs.borderRadius = { topLeft: 18, topRight: 18 };
          }
        }
      },
      beforeDatasetDraw(chart, args) {
        if (document.body.classList.contains('dark-mode')) return;
        const id = chart.canvas?.id;
        if ((id === 'procOeeChart' || id === 'dtParetoChart' || id === 'ngParetoChart') && args.index === 0) {
          const area = chart.chartArea;
          const meta = chart.getDatasetMeta(0);
          if (!area || !meta || meta.hidden) return;
          const ctx = chart.ctx;
          ctx.save();
          ctx.fillStyle = '#f1f4f8';
          meta.data.forEach(bar => {
            const w = bar.width || 36;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(bar.x - w / 2, area.top, w, area.bottom - area.top, new Array(22, 22, 0, 0));
            else ctx.rect(bar.x - w / 2, area.top, w, area.bottom - area.top);
            ctx.fill();
          });
          ctx.restore();
        }
      },
      afterDatasetsDraw(chart) {
        if (document.body.classList.contains('dark-mode')) return;
        if (chart.canvas?.id === 'procOeeChart') {
          const ctx = chart.ctx;
          const meta = chart.getDatasetMeta(0);
          if (!meta || meta.hidden) return;
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillStyle = '#ffffff';
          meta.data.forEach((bar, idx) => {
            const val = chart.data.datasets.at(0).data.at(idx);
            if (val > 0 && (bar.base - bar.y) >= 28) ctx.fillText(val + '%', bar.x, bar.y + 10);
          });
          ctx.restore();
        }
      }
    });
  }

  function updateHeroGreetingAndDate() {
    const now = new Date();
    const hour = now.getHours();
    let greetText = 'Chào buổi sáng, Quản Lý Sản Xuất';
    let timeIcon = '☀️';
    if (hour >= 12 && hour < 18) { greetText = 'Chào buổi chiều, Quản Lý Sản Xuất'; timeIcon = '🌤️'; }
    else if (hour >= 18 || hour < 5) { greetText = 'Chào buổi tối, Quản Lý Sản Xuất'; timeIcon = '🌙'; }

    if (document.getElementById('heroGreetingText')) document.getElementById('heroGreetingText').innerText = greetText;
    if (document.getElementById('heroTimeIcon')) document.getElementById('heroTimeIcon').innerText = timeIcon;

    const daysVi = Array.of('Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy');
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = now.getMonth() + 1;
    const yyyy = now.getFullYear();

    if (document.getElementById('hwSolarDate')) document.getElementById('hwSolarDate').innerText = `${daysVi.at(now.getDay())}, ${dd} Th${mm} ${yyyy}`;
    const lunarEl = document.getElementById('hwLunarDate');
    if (lunarEl) {
      const timeStr = `${String(hour).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      try {
        const lunarFmt = new Intl.DateTimeFormat('vi-VN-u-ca-chinese', { day: 'numeric', month: 'numeric' }).format(now);
        lunarEl.innerText = `Âm lịch: ${lunarFmt} • ${timeStr}`;
      } catch (e) { lunarEl.innerText = `Giờ hiện tại: ${timeStr}`; }
    }
  }

  async function fetchLiveWeather(lat, lon, locLabel) {
    try {
      const apiUrl = `https://open-meteo.com{lat}&longitude=${lon}&current_weather=true`;
      const res = await fetch(apiUrl);
      const data = await res.json();
      if (data && data.current_weather) {
        const temp = Math.round(data.current_weather.temperature);
        const code = data.current_weather.weathercode;
        const info = code === 0 ? { icon: '☀️', text: 'Trời quang nắng' } : code <= 3 ? { icon: '⛅', text: 'Có mây nhẹ' } : code <= 67 ? { icon: '🌧️', text: 'Có mưa rào' } : { icon: '⛈️', text: 'Dông bão' };
        if (document.getElementById('hwTemp')) document.getElementById('hwTemp').innerText = `${temp}°C`;
        if (document.getElementById('hwWeatherIcon')) document.getElementById('hwWeatherIcon').innerText = info.icon;
        if (document.getElementById('hwCondition')) document.getElementById('hwCondition').innerText = info.text;
        if (document.getElementById('hwLocation')) document.getElementById('hwLocation').innerText = `📍 ${locLabel}`;
      }
    } catch (e) {}
  }

  updateHeroGreetingAndDate();
  setInterval(updateHeroGreetingAndDate, 30000);
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      pos => fetchLiveWeather(pos.coords.latitude.toFixed(4), pos.coords.longitude.toFixed(4), 'Khu vực nhà máy'),
      () => fetchLiveWeather(10.8231, 106.6297, 'TP. Hồ Chí Minh'),
      { timeout: 5000 }
    );
  } else {
    fetchLiveWeather(10.8231, 106.6297, 'TP. Hồ Chí Minh');
  }
})();
// ==================== [KẾT THÚC KHUNG JS 10C] ====================
// ==================== [BẮT ĐẦU KHUNG JS 11A: POPUP CHẨN ĐOÁN CHUYÊN SÂU & LIÊN KẾT ĐA CHIỀU] ====================
function getCurrentFilteredRecords() {
  const fProj = document.getElementById('filterProject')?.value || 'ALL';
  const fProc = document.getElementById('filterProcess')?.value || 'ALL';
  const fDate = document.getElementById('filterDate')?.value || '';
  const fMonth = document.getElementById('filterMonth')?.value || 'ALL';
  const fYear = document.getElementById('filterYear')?.value || 'ALL';
  const fShift = document.getElementById('filterShift')?.value || 'ALL';

  return rawData.filter(row => {
    const rowDateStr = String(row.Date).substring(0, 10);
    if (fProj !== 'ALL' && String(row.Project || '').trim() !== fProj) return false;
    if (fProc !== 'ALL' && String(row.Process || '').trim() !== fProc) return false;
    if (fShift !== 'ALL' && row.Shift !== fShift) return false;
    if (fDate && rowDateStr !== fDate) return false;
    if (fMonth !== 'ALL' && String(row.Month) !== fMonth) return false;
    if (fYear !== 'ALL' && String(row.Year) !== fYear) return false;
    return true;
  });
}

function openCustomSolutionModal({ title, subtitle, statsHtml, tableHeaders, rowsHtml, fbProcess, fbText, targetTab, targetProc }) {
  const modal = document.getElementById('actionPlanModal');
  if (!modal) return;

  document.getElementById('apModalTitle').innerText = title;
  document.getElementById('apModalSub').innerText = subtitle;

  document.getElementById('apModalBody').innerHTML = `
    <div class="ap-summary-grid">${statsHtml}</div>
    <div class="ap-section-title">📋 CHI TIẾT PHÂN TÍCH &amp; HƯỚNG GIẢI QUYẾT ĐỀ XUẤT</div>
    <div class="table-responsive">
      <table class="modern-table">
        <thead><tr>${tableHeaders.map(h => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  document.getElementById('btnCloseApModal').onclick = () => { modal.style.display = 'none'; };
  modal.onclick = e => { if (e.target === modal) modal.style.display = 'none'; };

  const btnFb = document.getElementById('btnApSendFeedback');
  if (btnFb) {
    btnFb.innerText = '📨 Tạo Phiếu Xử Lý Ở Tab Phản Hồi';
    btnFb.onclick = () => {
      modal.style.display = 'none';
      navigateToAction('feedback', fbProcess || '', fbText || title);
    };
  }

  const btnView = document.getElementById('btnApViewRecords');
  if (btnView) {
    const tabLabels = {
      downtime: '⏱️ Mở Tab Phân Tích Downtime',
      ng: '⚠️ Mở Tab Phân Tích Hàng Hư',
      admin: '⚙️ Mở Tab Admin (Sửa C/T)',
      records: '📋 Xem Dữ Liệu Đã Nhập'
    };
    btnView.innerText = tabLabels[targetTab] || '📋 Xem Dữ Liệu Chi Tiết';
    btnView.onclick = () => {
      modal.style.display = 'none';
      navigateToAction(targetTab || 'records', targetProc || '');
    };
  }

  modal.style.display = 'flex';
}

function openKpiDiagnosisPopup(factorType) {
  const records = getCurrentFilteredRecords();
  if (!records.length) return alert('Chưa có dữ liệu trong khoảng lọc hiện tại để phân tích!');

  if (factorType === 'AVAIL') {
    const badRows = records
      .filter(r => Number(r.DownTime_Min) > 0)
      .sort((a, b) => Number(b.DownTime_Min) - Number(a.DownTime_Min))
      .slice(0, 6);

    const totalDown = records.reduce((s, r) => s + Number(r.DownTime_Min || 0), 0);
    const totalPlan = records.reduce((s, r) => s + Number(r.PlanTime_Min || 0), 0);

    const statsHtml = `
      <div class="ap-stat-card"><div class="ap-stat-label">Tổng Dừng Ngoài KH</div><div class="ap-stat-val" style="color:#dc2626">${totalDown.toLocaleString()} phút</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Tổng Thời Gian KH</div><div class="ap-stat-val" style="color:#0284c7">${totalPlan.toLocaleString()} phút</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Số Ca Bị Dừng Máy</div><div class="ap-stat-val" style="color:#d97706">${badRows.length} / ${records.length} ca</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Mục Tiêu Hành Động</div><div class="ap-stat-val" style="color:#059669">Giảm MTTR &lt; 15p</div></div>
    `;

    const rowsHtml = badRows.length === 0
      ? `<tr><td colspan="5" style="text-align:center;font-weight:700;color:#059669">✅ Không có sự cố dừng máy ngoài kế hoạch!</td></tr>`
      : badRows.map(r => `
        <tr>
          <td><strong>${String(r.Date).substring(0, 10)} (${r.Shift})</strong></td>
          <td>${r.Project ? r.Project + ' - ' : ''}${r.Process}</td>
          <td style="color:#dc2626;font-weight:800">${r.DownTime_Min}p / ${r.PlanTime_Min}p</td>
          <td>${r.DtDetails || '-'}</td>
          <td>Kiểm tra bảo trì phòng ngừa (TPM) &amp; chuẩn bị sẵn vật tư thay nhanh (SMED)</td>
        </tr>
      `).join('');

    openCustomSolutionModal({
      title: '⏱️ Chẩn Đoán Tổn Thất Availability (Dừng Máy & A Loss)',
      subtitle: 'Top các ca làm việc có thời gian dừng máy cao nhất gây giảm OEE',
      statsHtml,
      tableHeaders: ['Ngày / Ca', 'Project - Công đoạn', 'Dừng / Plan', 'Mã lỗi dừng', 'Giải pháp khắc phục'],
      rowsHtml,
      fbProcess: badRows[0]?.Process || '',
      fbText: `Đề xuất kiểm tra & giảm dừng máy (Tổng dừng: ${totalDown} phút).`,
      targetTab: 'downtime',
      targetProc: badRows[0]?.Process || ''
    });
  } else if (factorType === 'PERF') {
    const slowRows = records
      .filter(r => Number(r.Performance) < 95)
      .sort((a, b) => Number(a.Performance) - Number(b.Performance))
      .slice(0, 6);

    const statsHtml = `
      <div class="ap-stat-card"><div class="ap-stat-label">Số Ca Chậm Tốc Độ</div><div class="ap-stat-val" style="color:#d97706">${slowRows.length} / ${records.length} ca</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Nguyên Nhân Phổ Biến</div><div class="ap-stat-val" style="color:#5b54d6">Chờ phôi / C/T lệch</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Kiểm Tra Chuẩn</div><div class="ap-stat-val" style="color:#0284c7">Đo lại Cycle Time</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Mục Tiêu Performance</div><div class="ap-stat-val" style="color:#059669">≥ 95.0%</div></div>
    `;

    const rowsHtml = slowRows.length === 0
      ? `<tr><td colspan="5" style="text-align:center;font-weight:700;color:#059669">✅ Tốc độ vận hành đạt chuẩn trên toàn bộ các ca!</td></tr>`
      : slowRows.map(r => `
        <tr>
          <td><strong>${String(r.Date).substring(0, 10)} (${r.Shift})</strong></td>
          <td>${r.Project ? r.Project + ' - ' : ''}${r.Process}</td>
          <td style="color:#d97706;font-weight:800">${r.Performance}%</td>
          <td>UPH: <strong>${r.ActualUPH}</strong> (C/T: ${r.CycleTime_Sec}s)</td>
          <td>Đo bấm giờ thực tế tại máy; nếu C/T chuẩn sai hãy cập nhật lại ở Tab Admin</td>
        </tr>
      `).join('');

    openCustomSolutionModal({
      title: '⚡ Chẩn Đoán Tổn Thất Performance (Tốc Độ & UPH)',
      subtitle: 'Các công đoạn có hiệu suất tốc độ thấp hơn định mức Cycle Time',
      statsHtml,
      tableHeaders: ['Ngày / Ca', 'Project - Công đoạn', 'Performance', 'UPH / C/T', 'Giải pháp khắc phục'],
      rowsHtml,
      fbProcess: slowRows[0]?.Process || '',
      fbText: `Kiểm tra tốc độ máy & định mức Cycle Time tại công đoạn ${slowRows[0]?.Process || ''}.`,
      targetTab: 'admin',
      targetProc: slowRows[0]?.Process || ''
    });
  } else {
    const ngRows = records
      .filter(r => (Number(r.TotalQty) - Number(r.GoodQty)) > 0)
      .sort((a, b) => (Number(b.TotalQty) - Number(b.GoodQty)) - (Number(a.TotalQty) - Number(a.GoodQty)))
      .slice(0, 6);

    const totalNg = records.reduce((s, r) => s + Math.max(0, Number(r.TotalQty) - Number(r.GoodQty)), 0);

    const statsHtml = `
      <div class="ap-stat-card"><div class="ap-stat-label">Tổng Sản Lượng NG</div><div class="ap-stat-val" style="color:#dc2626">${totalNg.toLocaleString()} pcs</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Số Ca Phát Sinh Lỗi</div><div class="ap-stat-val" style="color:#d97706">${ngRows.length} / ${records.length} ca</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Biện Pháp Ngăn Chặn</div><div class="ap-stat-val" style="color:#0284c7">First Piece Check</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Mục Tiêu Quality</div><div class="ap-stat-val" style="color:#059669">≥ 99.0%</div></div>
    `;

    const rowsHtml = ngRows.length === 0
      ? `<tr><td colspan="5" style="text-align:center;font-weight:700;color:#059669">✅ Không phát sinh sản phẩm lỗi NG!</td></tr>`
      : ngRows.map(r => {
        const ng = Math.max(0, Number(r.TotalQty) - Number(r.GoodQty));
        return `
          <tr>
            <td><strong>${String(r.Date).substring(0, 10)} (${r.Shift})</strong></td>
            <td>${r.Project ? r.Project + ' - ' : ''}${r.Process}</td>
            <td style="color:#dc2626;font-weight:800">${ng.toLocaleString()} pcs (Q: ${r.Quality}%)</td>
            <td>${r.NgDetails || '-'}</td>
            <td>Kiểm tra mẫu đầu ca (First Piece), hiệu chỉnh thông số khuôn/máy theo mã lỗi</td>
          </tr>
        `;
      }).join('');

    openCustomSolutionModal({
      title: '⚠️ Chẩn Đoán Tổn Thất Quality (Hàng Hư NG & Scrap Cost)',
      subtitle: 'Top các ca phát sinh sản phẩm lỗi NG cần khoanh vùng xử lý',
      statsHtml,
      tableHeaders: ['Ngày / Ca', 'Project - Công đoạn', 'SL NG / Quality', 'Chi tiết mã NG', 'Giải pháp khắc phục'],
      rowsHtml,
      fbProcess: ngRows[0]?.Process || '',
      fbText: `Khoanh vùng & xử lý lỗi chất lượng (Tổng NG: ${totalNg} pcs).`,
      targetTab: 'ng',
      targetProc: ngRows[0]?.Process || ''
    });
  }
}
// ==================== [KẾT THÚC KHUNG JS 11A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 11B: GẮN SỰ KIỆN LIÊN KẾT THẺ KPI, BẢNG NG/DT & PROJECT] ====================
(function attachSmartPopupLinks() {
  function openNgCodeDetailPopup(ngCode) {
    const cleanCode = String(ngCode || '').trim();
    if (!cleanCode) return;

    const info = codeNGData.find(x => String(x.Code).trim().toLowerCase() === cleanCode.toLowerCase()) || {};
    const records = getCurrentFilteredRecords().filter(r =>
      parseNgString(r.NgDetails).some(item => String(item.code).trim().toLowerCase() === cleanCode.toLowerCase())
    );

    let totalQty = 0;
    records.forEach(r => {
      parseNgString(r.NgDetails).forEach(item => {
        if (String(item.code).trim().toLowerCase() === cleanCode.toLowerCase()) totalQty += Number(item.qty || 0);
      });
    });

    const statsHtml = `
      <div class="ap-stat-card"><div class="ap-stat-label">Mã Lỗi NG</div><div class="ap-stat-val" style="color:#dc2626">${cleanCode}</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Tổng SL Hư</div><div class="ap-stat-val" style="color:#d97706">${totalQty.toLocaleString()} pcs</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Số Ca Bị Lỗi</div><div class="ap-stat-val" style="color:#0284c7">${records.length} ca</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Tên Lỗi Chuẩn</div><div class="ap-stat-val" style="font-size:14px;color:#059669">${info.Name || 'Chưa khai báo'}</div></div>
    `;

    const causeBox = `
      <tr>
        <td><span class="badge-fail">Nguyên nhân gốc</span></td>
        <td colspan="3"><strong>${info.Cause || 'Chưa cập nhật nguyên nhân trong Admin — Cần kiểm tra thiết bị, nguyên liệu & thao tác.'}</strong></td>
      </tr>
      <tr>
        <td><span class="badge-pass">Hướng khắc phục</span></td>
        <td colspan="3" style="color:#047857;font-weight:700">${info.Action || 'Kiểm tra mẫu đầu ca (First Piece), vệ sinh khuôn/đồ gá và hiệu chỉnh lại thông số chuẩn.'}</td>
      </tr>
    `;

    const shiftRows = records.slice(0, 6).map(r => {
      const found = parseNgString(r.NgDetails).find(x => String(x.code).trim().toLowerCase() === cleanCode.toLowerCase());
      return `
        <tr>
          <td>${String(r.Date).substring(0, 10)} (${r.Shift})</td>
          <td>${r.Project ? r.Project + ' - ' : ''}${r.Process}</td>
          <td style="color:#dc2626;font-weight:800">${found ? found.qty : 0} pcs</td>
          <td>${r.NgDetails}</td>
        </tr>
      `;
    }).join('');

    openCustomSolutionModal({
      title: `⚠️ Hướng Dẫn Xử Lý Lỗi Hàng Hư: ${cleanCode}${info.Name ? ' - ' + info.Name : ''}`,
      subtitle: 'Tra cứu nguyên nhân gốc, phương án khắc phục QC & danh sách các ca phát sinh',
      statsHtml,
      tableHeaders: ['Phân mục / Ngày', 'Công đoạn / Chi tiết', 'Số lượng', 'Ghi chú ca'],
      rowsHtml: causeBox + shiftRows,
      fbProcess: records[0]?.Process || '',
      fbText: `Xử lý lỗi ${cleanCode} (${info.Name || ''}) - Tổng ${totalQty} pcs.\n- Nguyên nhân: ${info.Cause || 'Cần kiểm tra'}\n- Khắc phục: ${info.Action || 'Hiệu chỉnh thông số'}`,
      targetTab: 'admin',
      targetProc: records[0]?.Process || ''
    });
  }

  function openDtCodeDetailPopup(dtCode) {
    const cleanCode = String(dtCode || '').trim();
    if (!cleanCode) return;

    const info = codeDTData.find(x => String(x.Code).trim().toLowerCase() === cleanCode.toLowerCase()) || {};
    const records = getCurrentFilteredRecords().filter(r =>
      parseHistoryString(r.DtHistory, r.DtDetails).some(item => String(item.code).trim().toLowerCase() === cleanCode.toLowerCase())
    );

    const statsHtml = `
      <div class="ap-stat-card"><div class="ap-stat-label">Mã Dừng Máy</div><div class="ap-stat-val" style="color:#dc2626">${cleanCode}</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Tên Sự Cố</div><div class="ap-stat-val" style="font-size:14px;color:#0284c7">${info.Name || 'Chưa đặt tên'}</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Số Ca Bị Dừng</div><div class="ap-stat-val" style="color:#d97706">${records.length} ca</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Checklist TPM</div><div class="ap-stat-val" style="font-size:14px;color:#059669">Kiểm tra &amp; Chuẩn hóa</div></div>
    `;

    const actionGuide = `
      <tr>
        <td><span class="badge-fail">Bước 1: Khoanh vùng</span></td>
        <td colspan="3">Kiểm tra nhật ký dừng máy tại các công đoạn phát sinh mã <strong>${cleanCode}</strong> để xác định lỗi lặp lại theo ca/máy.</td>
      </tr>
      <tr>
        <td><span class="badge-pass">Bước 2: Xử lý TPM</span></td>
        <td colspan="3" style="color:#047857;font-weight:700">Bổ sung vật tư dự phòng nhanh tại line, kiểm tra cảm biến/cơ khí đầu ca và lập phiếu bảo trì phòng ngừa.</td>
      </tr>
    `;

    const shiftRows = records.slice(0, 6).map(r => `
      <tr>
        <td>${String(r.Date).substring(0, 10)} (${r.Shift})</td>
        <td>${r.Project ? r.Project + ' - ' : ''}${r.Process}</td>
        <td style="color:#dc2626;font-weight:800">${r.DownTime_Min} phút</td>
        <td>${r.DtDetails}</td>
      </tr>
    `).join('');

    openCustomSolutionModal({
      title: `⏱️ Phân Tích & Khắc Phục Mã Dừng Máy: ${cleanCode}${info.Name ? ' - ' + info.Name : ''}`,
      subtitle: 'Chi tiết các ca bị dừng máy & quy trình xử lý sự cố TPM',
      statsHtml,
      tableHeaders: ['Bước / Ngày', 'Công đoạn / Nội dung', 'Thời gian dừng', 'Chi tiết dừng máy'],
      rowsHtml: actionGuide + shiftRows,
      fbProcess: records[0]?.Process || '',
      fbText: `Lập phiếu xử lý sự cố dừng máy mã ${cleanCode} (${info.Name || ''}).`,
      targetTab: 'records',
      targetProc: records[0]?.Process || ''
    });
  }

  // Gắn sự kiện click trực tiếp lên 4 thẻ KPI của Dashboard OEE & UPH
  const kpiTriggers = Array.of(
    { cardId: 'kpi-oee', type: 'AVAIL' },
    { cardId: 'kpi-avail', type: 'AVAIL' },
    { cardId: 'kpi-perf', type: 'PERF' },
    { cardId: 'kpi-qual', type: 'QUAL' },
    { cardId: 'kpi-uph', type: 'PERF' },
    { cardId: 'kpi-ng', type: 'QUAL' },
    { cardId: 'kpi-ng-rate', type: 'QUAL' }
  );

  kpiTriggers.forEach(item => {
    const valEl = document.getElementById(item.cardId);
    const card = valEl?.closest('.kpi-subcard');
    if (card) {
      card.style.cursor = 'pointer';
      card.title = 'Bấm để xem phân tích chi tiết & hướng giải quyết';
      card.addEventListener('click', () => openKpiDiagnosisPopup(item.type));
    }
  });

  // Lắng nghe click thông minh vào mã lỗi trong bảng Hàng Hư, bảng Downtime hoặc tên Project
  document.addEventListener('click', function(e) {
    const ngCell = e.target.closest('#table-ng-analysis tr td:nth-child(2)');
    if (ngCell) {
      openNgCodeDetailPopup(ngCell.innerText.trim());
      return;
    }

    const dtCell = e.target.closest('#table-dt-analysis tr td:nth-child(2)');
    if (dtCell) {
      openDtCodeDetailPopup(dtCell.innerText.trim());
      return;
    }

    const projCell = e.target.closest('#table-oee tr td:nth-child(3), #table-uph tr td:nth-child(3), #table-records tr td:nth-child(3)');
    if (projCell) {
      const projName = projCell.innerText.trim();
      const filterProj = document.getElementById('filterProject');
      if (projName && projName !== '-' && filterProj) {
        filterProj.value = projName;
        applyFilters();
      }
    }
  });
})();
// ==================== [KẾT THÚC KHUNG JS 11B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 12A: DROPDOWN CHECKBOX SỔ XUỐNG (TICK HẾT / BỎ HẾT)] ====================
let isOeeAllUnchecked = false;
let isUphAllUnchecked = false;

function setupDropdownWrapper(btnId, boxId) {
  const btn = document.getElementById(btnId);
  const box = document.getElementById(boxId);
  if (!btn || !box) return;
  if (!btn.parentElement.classList.contains('proc-dropdown-wrap')) {
    const wrap = document.createElement('div');
    wrap.className = 'proc-dropdown-wrap';
    btn.parentNode.insertBefore(wrap, btn);
    wrap.appendChild(btn);
    wrap.appendChild(box);
  }
  box.className = 'proc-dropdown-menu';
  box.style.display = '';
  btn.onclick = e => {
    e.stopPropagation();
    document.querySelectorAll('.proc-dropdown-menu').forEach(m => { if (m !== box) m.classList.remove('open'); });
    box.classList.toggle('open');
  };
}

document.addEventListener('click', e => {
  if (!e.target.closest('.proc-dropdown-wrap')) {
    document.querySelectorAll('.proc-dropdown-menu').forEach(m => m.classList.remove('open'));
  }
});

window.renderMultiProcCheckboxes = function(boxId, btnId, selectedSet, onChangeCallback) {
  setupDropdownWrapper(btnId, boxId);
  const box = document.getElementById(boxId);
  const btn = document.getElementById(btnId);
  if (!box || !btn) return;

  const isOee = boxId === 'procOeeMultiBox';
  const isAllUnchecked = isOee ? isOeeAllUnchecked : isUphAllUnchecked;
  const allProcs = Array.from(new Set(adminData.map(x => String(x.Process || '').trim()).filter(Boolean)));
  box.innerHTML = '';

  const allLabel = document.createElement('label');
  allLabel.className = 'proc-dropdown-item select-all-item';
  const allChk = document.createElement('input');
  allChk.type = 'checkbox';
  allChk.checked = !isAllUnchecked && selectedSet.size === 0;
  allChk.onchange = () => {
    if (allChk.checked) {
      if (isOee) isOeeAllUnchecked = false; else isUphAllUnchecked = false;
      selectedSet.clear();
    } else {
      if (isOee) isOeeAllUnchecked = true; else isUphAllUnchecked = true;
      selectedSet.clear();
    }
    window.renderMultiProcCheckboxes(boxId, btnId, selectedSet, onChangeCallback);
    onChangeCallback();
  };
  allLabel.appendChild(allChk);
  allLabel.appendChild(document.createTextNode('Tất cả công đoạn'));
  box.appendChild(allLabel);

  allProcs.forEach(pName => {
    const lbl = document.createElement('label');
    lbl.className = 'proc-dropdown-item';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = !isAllUnchecked && (selectedSet.size === 0 || selectedSet.has(pName));
    chk.onchange = () => {
      if (isAllUnchecked) {
        if (isOee) isOeeAllUnchecked = false; else isUphAllUnchecked = false;
        if (chk.checked) selectedSet.add(pName);
      } else if (selectedSet.size === 0) {
        allProcs.forEach(x => selectedSet.add(x));
        if (!chk.checked) selectedSet.delete(pName);
      } else {
        if (chk.checked) selectedSet.add(pName); else selectedSet.delete(pName);
      }

      if (selectedSet.size === 0) {
        if (isOee) isOeeAllUnchecked = true; else isUphAllUnchecked = true;
      } else if (selectedSet.size === allProcs.length) {
        selectedSet.clear();
        if (isOee) isOeeAllUnchecked = false; else isUphAllUnchecked = false;
      }
      window.renderMultiProcCheckboxes(boxId, btnId, selectedSet, onChangeCallback);
      onChangeCallback();
    };
    lbl.appendChild(chk);
    lbl.appendChild(document.createTextNode(pName));
    box.appendChild(lbl);
  });

  if (isAllUnchecked) {
    btn.innerText = '☐ Đã bỏ chọn (0 CĐ) ▾';
  } else if (selectedSet.size === 0) {
    btn.innerText = '☑️ Công đoạn (Tất cả) ▾';
  } else {
    btn.innerText = `☑️ Đã chọn (${selectedSet.size}/${allProcs.length} CĐ) ▾`;
  }
};

window.getFilteredDataForProcChart = function(yearId, monthId, dateId, selectedSet) {
  const isOee = yearId === 'procOeeYear';
  if ((isOee && isOeeAllUnchecked) || (!isOee && isUphAllUnchecked)) return new Array();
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
};

const origDrawProc = window.drawSingleProcChart;
window.drawSingleProcChart = function(canvasId, instRef, isOeeMode, filteredRows, selectedSet) {
  if ((isOeeMode && isOeeAllUnchecked) || (!isOeeMode && isUphAllUnchecked)) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === 'undefined') return instRef;
    if (instRef) instRef.destroy();
    return new Chart(canvas, {
      type: 'bar',
      data: { labels: Array.of('Chưa chọn công đoạn'), datasets: Array.of({ label: 'Vui lòng tick chọn công đoạn', data: Array.of(0) }) },
      options: { responsive: true, maintainAspectRatio: false }
    });
  }
  return origDrawProc(canvasId, instRef, isOeeMode, filteredRows, selectedSet);
};

document.getElementById('btnProcOeeReset')?.addEventListener('click', () => { isOeeAllUnchecked = false; });
document.getElementById('btnProcUphReset')?.addEventListener('click', () => { isUphAllUnchecked = false; });
// ==================== [KẾT THÚC KHUNG JS 12A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 12B: POPUP HÀNH ĐỘNG KHẮC PHỤC BẢNG HÀNG HƯ & DOWNTIME] ====================
function openNgRowSolutionPopup(cleanCode) {
  if (!cleanCode) return;
  const info = codeNGData.find(x => String(x.Code).trim().toLowerCase() === cleanCode.toLowerCase()) || {};
  const records = getCurrentFilteredRecords().filter(r =>
    parseNgString(r.NgDetails).some(item => String(item.code).trim().toLowerCase() === cleanCode.toLowerCase())
  );

  let totalQty = 0, totalCost = 0;
  records.forEach(r => {
    let unitPrice = toCleanNum(r.Price, 0);
    if (unitPrice <= 0 && typeof findAdminStandard === 'function') {
      unitPrice = toCleanNum(findAdminStandard(r.Process, r.Project || '').Price, 0);
    }
    parseNgString(r.NgDetails).forEach(item => {
      if (String(item.code).trim().toLowerCase() === cleanCode.toLowerCase()) {
        totalQty += Number(item.qty || 0);
        totalCost += Number(item.qty || 0) * unitPrice;
      }
    });
  });

  const formatUsd = v => '$' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const statsHtml = `
    <div class="ap-stat-card"><div class="ap-stat-label">Mã Lỗi Hàng Hư</div><div class="ap-stat-val" style="color:#dc2626">${cleanCode}</div></div>
    <div class="ap-stat-card"><div class="ap-stat-label">Tổng SL Hư / Scrap Cost</div><div class="ap-stat-val" style="color:#d97706">${totalQty.toLocaleString()} pcs (${formatUsd(totalCost)})</div></div>
    <div class="ap-stat-card"><div class="ap-stat-label">Số Ca Phát Sinh</div><div class="ap-stat-val" style="color:#0284c7">${records.length} ca</div></div>
    <div class="ap-stat-card"><div class="ap-stat-label">Tên Lỗi Chi Tiết</div><div class="ap-stat-val" style="font-size:14px;color:#059669">${info.Name || 'Chưa khai báo'}</div></div>
  `;

  const guideRows = `
    <tr>
      <td><span class="badge-fail">1. Nguyên nhân gốc</span></td>
      <td colspan="3"><strong>${info.Cause || 'Chưa cập nhật nguyên nhân gốc trong Tab Admin — Cần kiểm tra khuôn, thông số máy & vật tư đầu vào.'}</strong></td>
    </tr>
    <tr>
      <td><span class="badge-pass">2. Hành động khắc phục</span></td>
      <td colspan="3" style="color:#047857;font-weight:700">${info.Action || 'Kiểm tra mẫu đầu ca (First Piece), hiệu chỉnh thông số chuẩn và khóa lỗi tại công đoạn phát sinh.'}</td>
    </tr>
  `;

  const detailRows = records.slice(0, 8).map(r => {
    const found = parseNgString(r.NgDetails).find(x => String(x.code).trim().toLowerCase() === cleanCode.toLowerCase());
    return `
      <tr>
        <td><strong>${String(r.Date).substring(0, 10)} (${r.Shift})</strong></td>
        <td>${r.Project ? r.Project + ' - ' : ''}${r.Process}</td>
        <td style="color:#dc2626;font-weight:800">${found ? found.qty : 0} pcs</td>
        <td>${r.NgDetails}</td>
      </tr>
    `;
  }).join('');

  const firstRec = records.at(0);
  openCustomSolutionModal({
    title: `💡 Hành Động Khắc Phục Lỗi Hàng Hư: ${cleanCode}${info.Name ? ' - ' + info.Name : ''}`,
    subtitle: 'Chi tiết nguyên nhân gốc, hướng xử lý QC & các ca phát sinh lỗi',
    statsHtml,
    tableHeaders: Array.of('Mục / Ngày Ca', 'Project - Công đoạn', 'SL Hư', 'Chi tiết NG trong ca'),
    rowsHtml: guideRows + detailRows,
    fbProcess: firstRec ? firstRec.Process : '',
    fbText: `Khắc phục lỗi ${cleanCode} (${info.Name || ''}) - Tổng ${totalQty} pcs (${formatUsd(totalCost)}).\n- Nguyên nhân: ${info.Cause || 'Cần kiểm tra'}\n- Hành động: ${info.Action || 'Hiệu chỉnh thông số'}`,
    targetTab: 'admin',
    targetProc: firstRec ? firstRec.Process : ''
  });
}

document.addEventListener('click', function(e) {
  const ngRow = e.target.closest('#table-ng-analysis tr');
  if (ngRow) {
    const codeCell = ngRow.cells.item(1);
    if (codeCell) openNgRowSolutionPopup(codeCell.innerText.trim());
    return;
  }

  const dtRow = e.target.closest('#table-dt-analysis tr');
  if (dtRow && !e.target.closest('button')) {
    const codeCell = dtRow.cells.item(1);
    if (codeCell) {
      const cleanDt = codeCell.innerText.trim();
      const info = codeDTData.find(x => String(x.Code).trim().toLowerCase() === cleanDt.toLowerCase()) || {};
      const procText = dtRow.cells.item(7)?.innerText || '';
      const firstProc = procText.split(',').at(0)?.trim() || '';
      openCustomSolutionModal({
        title: `⏱️ Hành Động Khắc Phục Dừng Máy: ${cleanDt}${info.Name ? ' - ' + info.Name : ''}`,
        subtitle: 'Quy trình xử lý sự cố TPM & giảm thời gian dừng máy (MTTR)',
        statsHtml: `
          <div class="ap-stat-card"><div class="ap-stat-label">Mã Dừng Máy</div><div class="ap-stat-val" style="color:#dc2626">${cleanDt}</div></div>
          <div class="ap-stat-card"><div class="ap-stat-label">Tên Sự Cố</div><div class="ap-stat-val" style="font-size:14px;color:#0284c7">${info.Name || 'Chưa đặt tên'}</div></div>
          <div class="ap-stat-card"><div class="ap-stat-label">Số Lần &amp; Tổng Phút</div><div class="ap-stat-val" style="color:#d97706">${dtRow.cells.item(3)?.innerText} • ${dtRow.cells.item(4)?.innerText}</div></div>
          <div class="ap-stat-card"><div class="ap-stat-label">Công Đoạn Ảnh Hưởng</div><div class="ap-stat-val" style="font-size:13px;color:#059669">${procText}</div></div>
        `,
        tableHeaders: Array.of('Bước thực hiện', 'Nội dung hành động khắc phục TPM'),
        rowsHtml: `
          <tr><td><span class="badge-fail">1. Kiểm tra nhanh</span></td><td>Kiểm tra cảm biến, áp suất khí/thủy lực, cơ cấu kẹp và nhật ký dừng máy tại <strong>${procText}</strong>.</td></tr>
          <tr><td><span class="badge-pass">2. Chuẩn hóa SMED</span></td><td>Chuẩn bị sẵn phụ tùng thay thế nhanh tại line và lập lịch bảo trì phòng ngừa (PM) đầu ca.</td></tr>
        `,
        fbProcess: firstProc,
        fbText: `Xử lý sự cố dừng máy mã ${cleanDt} (${info.Name || ''}) - ${dtRow.cells.item(4)?.innerText}.`,
        targetTab: 'records',
        targetProc: firstProc
      });
    }
  }
});

if (typeof updateProcOeeChartOnly === 'function') updateProcOeeChartOnly();
if (typeof updateProcUphChartOnly === 'function') updateProcUphChartOnly();
// ==================== [KẾT THÚC KHUNG JS 12B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 13A: BỘ LỌC PROJECT & CÔNG ĐOẠN CÓ Ô TICK CHỌN SỔ XUỐNG] ====================
let selectedFilterProjects = new Set();
let selectedFilterProcesses = new Set();
let isFilterProjAllUnchecked = false;
let isFilterProcAllUnchecked = false;

function initTopBarMultiCheckDropdown(selectId, typeKey) {
  const selEl = document.getElementById(selectId);
  if (!selEl) return;

  selEl.style.display = 'none';
  let wrap = document.getElementById(selectId + '_multiWrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = selectId + '_multiWrap';
    wrap.className = 'proc-dropdown-wrap';
    wrap.innerHTML = `
      <button type="button" id="${selectId}_multiBtn" class="pill-select" style="font-weight:700;"></button>
      <div id="${selectId}_multiMenu" class="proc-dropdown-menu"></div>
    `;
    selEl.parentNode.insertBefore(wrap, selEl);

    const btn = document.getElementById(selectId + '_multiBtn');
    const menu = document.getElementById(selectId + '_multiMenu');
    btn.onclick = e => {
      e.stopPropagation();
      document.querySelectorAll('.proc-dropdown-menu').forEach(m => { if (m !== menu) m.classList.remove('open'); });
      menu.classList.toggle('open');
    };
  }

  const btn = document.getElementById(selectId + '_multiBtn');
  const menu = document.getElementById(selectId + '_multiMenu');
  const isProj = typeKey === 'PROJECT';
  const selectedSet = isProj ? selectedFilterProjects : selectedFilterProcesses;
  const isAllUnchecked = isProj ? isFilterProjAllUnchecked : isFilterProcAllUnchecked;

  const allItems = Array.from(selEl.options)
    .map(o => o.value)
    .filter(v => v && v !== 'ALL');

  menu.innerHTML = '';

  // Dòng "Chọn tất cả"
  const allLabel = document.createElement('label');
  allLabel.className = 'proc-dropdown-item select-all-item';
  const allChk = document.createElement('input');
  allChk.type = 'checkbox';
  allChk.checked = !isAllUnchecked && selectedSet.size === 0;
  allChk.onchange = () => {
    if (allChk.checked) {
      if (isProj) isFilterProjAllUnchecked = false; else isFilterProcAllUnchecked = false;
      selectedSet.clear();
    } else {
      if (isProj) isFilterProjAllUnchecked = true; else isFilterProcAllUnchecked = true;
      selectedSet.clear();
    }
    initTopBarMultiCheckDropdown(selectId, typeKey);
    applyFilters();
  };
  allLabel.appendChild(allChk);
  allLabel.appendChild(document.createTextNode(isProj ? 'Tất cả Project' : 'Tất cả công đoạn'));
  menu.appendChild(allLabel);

  // Từng item
  allItems.forEach(val => {
    const lbl = document.createElement('label');
    lbl.className = 'proc-dropdown-item';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = !isAllUnchecked && (selectedSet.size === 0 || selectedSet.has(val));
    chk.onchange = () => {
      if (isAllUnchecked) {
        if (isProj) isFilterProjAllUnchecked = false; else isFilterProcAllUnchecked = false;
        if (chk.checked) selectedSet.add(val);
      } else if (selectedSet.size === 0) {
        allItems.forEach(x => selectedSet.add(x));
        if (!chk.checked) selectedSet.delete(val);
      } else {
        if (chk.checked) selectedSet.add(val); else selectedSet.delete(val);
      }

      if (selectedSet.size === 0) {
        if (isProj) isFilterProjAllUnchecked = true; else isFilterProcAllUnchecked = true;
      } else if (selectedSet.size === allItems.length) {
        selectedSet.clear();
        if (isProj) isFilterProjAllUnchecked = false; else isFilterProcAllUnchecked = false;
      }
      initTopBarMultiCheckDropdown(selectId, typeKey);
      applyFilters();
    };
    lbl.appendChild(chk);
    lbl.appendChild(document.createTextNode(val));
    menu.appendChild(lbl);
  });

  if (isAllUnchecked) {
    btn.innerText = isProj ? '☐ Project (0) ▾' : '☐ Công đoạn (0) ▾';
  } else if (selectedSet.size === 0) {
    btn.innerText = isProj ? '☑️ Tất cả Project ▾' : '☑️ Tất cả công đoạn ▾';
  } else {
    btn.innerText = isProj ? `☑️ Project (${selectedSet.size}/${allItems.length}) ▾` : `☑️ Công đoạn (${selectedSet.size}/${allItems.length}) ▾`;
  }
}

// Ghi đè populateDropdowns & applyFilters để hỗ trợ chọn nhiều Project / Công đoạn cùng lúc
const prevPopulate = window.populateDropdowns;
window.populateDropdowns = function() {
  if (typeof prevPopulate === 'function') prevPopulate();
  initTopBarMultiCheckDropdown('filterProject', 'PROJECT');
  initTopBarMultiCheckDropdown('filterProcess', 'PROCESS');
};

window.applyFilters = function() {
  if (isFilterProjAllUnchecked || isFilterProcAllUnchecked) {
    renderDashboards([]);
    renderRecordsTable([]);
    if (typeof analyzeDeepDowntimeAndNg === 'function') analyzeDeepDowntimeAndNg([]);
    if (typeof updateProcOeeChartOnly === 'function') updateProcOeeChartOnly();
    if (typeof updateProcUphChartOnly === 'function') updateProcUphChartOnly();
    return;
  }

  const fDate = document.getElementById('filterDate')?.value || '';
  const fMonth = document.getElementById('filterMonth')?.value || 'ALL';
  const fYear = document.getElementById('filterYear')?.value || 'ALL';
  const fShift = document.getElementById('filterShift')?.value || 'ALL';
  const searchKw = (document.getElementById('searchRecordText')?.value || '').trim().toLowerCase();

  const filtered = rawData.filter(row => {
    const rowDateStr = String(row.Date).substring(0, 10);
    const rowProj = String(row.Project || '').trim();
    const rowProc = String(row.Process || '').trim();
    if (selectedFilterProjects.size > 0 && !selectedFilterProjects.has(rowProj)) return false;
    if (selectedFilterProcesses.size > 0 && !selectedFilterProcesses.has(rowProc)) return false;
    if (fShift !== 'ALL' && row.Shift !== fShift) return false;
    if (fDate && rowDateStr !== fDate) return false;
    if (fMonth !== 'ALL' && String(row.Month) !== fMonth) return false;
    if (fYear !== 'ALL' && String(row.Year) !== fYear) return false;
    if (searchKw) {
      const fullStr = `${rowProj} ${rowProc} ${row.NgDetails || ''} ${row.DtDetails || ''} ${row.PlanDtDetails || ''}`.toLowerCase();
      if (!fullStr.includes(searchKw)) return false;
    }
    return true;
  });

  renderDashboards(filtered);
  renderRecordsTable(filtered);
  if (typeof analyzeDeepDowntimeAndNg === 'function') analyzeDeepDowntimeAndNg(filtered);
  if (typeof updateProcOeeChartOnly === 'function') updateProcOeeChartOnly();
  if (typeof updateProcUphChartOnly === 'function') updateProcUphChartOnly();
};

document.getElementById('btnResetFilter')?.addEventListener('click', () => {
  selectedFilterProjects.clear();
  selectedFilterProcesses.clear();
  isFilterProjAllUnchecked = false;
  isFilterProcAllUnchecked = false;
  initTopBarMultiCheckDropdown('filterProject', 'PROJECT');
  initTopBarMultiCheckDropdown('filterProcess', 'PROCESS');
});
// ==================== [KẾT THÚC KHUNG JS 13A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 13B: ACTION, PIC, DATE & NHẬT KÝ TRUY VẾT TRONG POPUP] ====================
var ACTION_LOG_STORAGE_KEY = "oee_capa_action_logs_v1";

function getActionLogs() {
  try {
    return JSON.parse(localStorage.getItem(ACTION_LOG_STORAGE_KEY) || "[]");
  } catch (e) {
    return [];
  }
}

function saveActionLogEntry(entry) {
  const logs = getActionLogs();
  logs.unshift(entry);
  try { localStorage.setItem(ACTION_LOG_STORAGE_KEY, JSON.stringify(logs)); } catch (e) {}

  // Đồng thời gửi lên Google Sheet (Tab Phản Hồi) để lưu vĩnh viễn trên Cloud
  if (typeof API_URL !== "undefined" && API_URL) {
    const fbPayload = {
      Timestamp: entry.createdAt,
      Process: entry.process || 'Chung',
      Sender: `${entry.pic} (Hạn: ${entry.dueDate})`,
      Category: `CAPA [${entry.issueCode}]`,
      Content: `[Vấn đề: ${entry.issueTitle}] ➔ Hành động: ${entry.actionText} | PIC: ${entry.pic} | Ngày thực hiện: ${entry.dueDate}`
    };
    const formBody = new URLSearchParams();
    formBody.append('payload', JSON.stringify({ action: 'saveFeedback', data: fbPayload }));
    fetch(API_URL, { method: 'POST', mode: 'no-cors', body: formBody }).catch(() => {});
  }
}

function renderActionLogHistoryHtml(filterCode = '') {
  const allLogs = getActionLogs();
  const matched = filterCode
    ? allLogs.filter(x => String(x.issueCode || '').toLowerCase().includes(filterCode.toLowerCase()) || String(x.issueTitle || '').toLowerCase().includes(filterCode.toLowerCase()))
    : allLogs;

  if (matched.length === 0) {
    return `<tr><td colspan="5" style="text-align:center; color:var(--text-sub); font-style:italic;">Chưa có lịch sử hành động nào được lưu cho mục này.</td></tr>`;
  }

  return matched.map((item, idx) => `
    <tr>
      <td><span class="badge-pass">${item.createdAt}</span></td>
      <td><strong>${item.issueCode || '-'}</strong><br><span style="font-size:11.5px; color:var(--text-sub);">${item.process || ''}</span></td>
      <td style="font-weight:700; color:#047857;">${item.actionText}</td>
      <td><strong>${item.pic}</strong></td>
      <td><span style="color:#0284c7; font-weight:700;">${item.dueDate}</span></td>
    </tr>
  `).join('');
}

function injectCapaFormIntoModal(issueCode, issueTitle, defaultProcess) {
  const bodyEl = document.getElementById('apModalBody');
  if (!bodyEl) return;

  const oldBox = document.getElementById('apCapaSectionBox');
  if (oldBox) oldBox.remove();

  const todayStr = new Date().toISOString().substring(0, 10);
  const capaDiv = document.createElement('div');
  capaDiv.id = 'apCapaSectionBox';
  capaDiv.style.cssText = 'margin-top:18px; padding-top:16px; border-top:1.5px dashed var(--glass-border);';
  capaDiv.innerHTML = `
    <div class="ap-section-title">✍️ GHI NHẬN HÀNH ĐỘNG KHẮC PHỤC (ACTION • PIC • DATE) &amp; TRUY VẾT LỊCH SỬ</div>
    <div class="form-row-3" style="grid-template-columns: 2fr 1fr 1fr auto; gap:10px; align-items:end; margin-bottom:14px;">
      <div class="form-group" style="margin:0;">
        <label>Hành động khắc phục (Action)</label>
        <input type="text" id="capaActionInput" placeholder="VD: Thay lưỡi dao mới, chỉnh lại nhiệt độ hàn..." class="modern-input bold-input">
      </div>
      <div class="form-group" style="margin:0;">
        <label>Người phụ trách (PIC)</label>
        <input type="text" id="capaPicInput" placeholder="Tên / Mã NV" class="modern-input bold-input">
      </div>
      <div class="form-group" style="margin:0;">
        <label>Ngày thực hiện (Date)</label>
        <input type="date" id="capaDateInput" value="${todayStr}" class="modern-input bold-input">
      </div>
      <button type="button" id="btnSaveCapaLog" class="primary-neon-btn" style="height:38px;">💾 Lưu Nhật Ký</button>
    </div>

    <div class="ap-section-title" style="margin-top:10px;">📜 NHẬT KÝ TRUY VẾT CÁC HÀNH ĐỘNG ĐÃ THỰC HIỆN</div>
    <div class="table-responsive" style="max-height:210px; overflow-y:auto;">
      <table class="modern-table">
        <thead>
          <tr>
            <th style="width:135px;">Thời gian lưu</th>
            <th style="width:130px;">Mã / Công đoạn</th>
            <th>Hành động (Action)</th>
            <th style="width:120px;">PIC</th>
            <th style="width:110px;">Ngày (Date)</th>
          </tr>
        </thead>
        <tbody id="capaHistoryTbody">${renderActionLogHistoryHtml(issueCode)}</tbody>
      </table>
    </div>
  `;

  bodyEl.appendChild(capaDiv);

  document.getElementById('btnSaveCapaLog').onclick = () => {
    const actVal = (document.getElementById('capaActionInput')?.value || '').trim();
    const picVal = (document.getElementById('capaPicInput')?.value || '').trim();
    const dateVal = document.getElementById('capaDateInput')?.value || todayStr;

    if (!actVal || !picVal) {
      return alert("⚠️ Vui lòng nhập đầy đủ Nội dung Action và Người phụ trách (PIC)!");
    }

    const entry = {
      createdAt: new Date().toLocaleString('vi-VN'),
      issueCode: issueCode || 'CHUNG',
      issueTitle: issueTitle || '',
      process: defaultProcess || '',
      actionText: actVal,
      pic: picVal,
      dueDate: dateVal
    };

    saveActionLogEntry(entry);
    document.getElementById('capaActionInput').value = '';
    document.getElementById('capaHistoryTbody').innerHTML = renderActionLogHistoryHtml(issueCode);
    alert("✅ Đã lưu hành động vào Nhật Ký Truy Vết & đồng bộ lên Google Sheet!");
  };
}

// Tự động gắn Form Action/PIC/Date vào MỌI Popup (Popup OEE/UPH và Popup Hàng Hư/Downtime/KPI)
const origOpenActionModal = window.openActionPlanModal;
window.openActionPlanModal = function(r) {
  if (typeof origOpenActionModal === 'function') origOpenActionModal(r);
  injectCapaFormIntoModal(`${r.Process} (${r.Shift})`, `OEE ${r.OEE}%`, r.Process);
};

const origOpenCustomModal = window.openCustomSolutionModal;
window.openCustomSolutionModal = function(cfg) {
  if (typeof origOpenCustomModal === 'function') origOpenCustomModal(cfg);
  const codeMatch = String(cfg.title || '').match(/:\s*([^\s-]+)/);
  const extractedCode = codeMatch ? codeMatch.at(1) : 'CAPA';
  injectCapaFormIntoModal(extractedCode, cfg.title, cfg.fbProcess || '');
};

// Khởi chạy ngay cho bộ lọc trên thanh công cụ
if (typeof populateDropdowns === 'function') populateDropdowns();
// ==================== [KẾT THÚC KHUNG JS 13B] ====================

// ==================== [BẮT ĐẦU KHUNG JS 14A: DIỄN GIẢI TỪNG BƯỚC THAY SỐ THỰC TẾ] ====================
function openFormulaDictionaryPopup(categoryKey) {
  const records = getCurrentFilteredRecords();
  const formatUsd = v => '$' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (categoryKey === 'SIX_SIGMA') {
    let totalNg = 0, totalGood = 0, totalAll = 0, totalScrap = 0, totalRev = 0;
    records.forEach(r => {
      const tot = Number(r.TotalQty || 0);
      const good = Number(r.GoodQty || 0);
      const ng = Math.max(0, tot - good);
      let price = toCleanNum(r.Price, 0);
      if (price <= 0 && typeof findAdminStandard === 'function') {
        price = toCleanNum(findAdminStandard(r.Process, r.Project || '').Price, 0);
      }
      totalAll += tot; totalGood += good; totalNg += ng;
      totalScrap += ng * price; totalRev += good * price;
    });

    const ngRate = totalAll > 0 ? +((totalNg / totalAll) * 100).toFixed(2) : 0;
    const yieldPct = totalAll > 0 ? +((totalGood / totalAll) * 100).toFixed(2) : 100;
    const dpmo = totalAll > 0 ? Math.round((totalNg / totalAll) * 1000000) : 0;

    let zLong = 4.5, sigma = 6.00, cpk = 2.00;
    if (totalAll > 0 && totalNg > 0) {
      const yRatio = Math.max(0.0001, Math.min(0.9999966, totalGood / totalAll));
      zLong = +calcZScoreFromYield(yRatio).toFixed(2);
      sigma = +Math.max(0, Math.min(6.0, zLong + 1.5)).toFixed(2);
      cpk = +Math.max(0, Math.min(2.0, sigma / 3)).toFixed(2);
    }

    const statsHtml = `
      <div class="ap-stat-card"><div class="ap-stat-label">Chỉ Số Hiện Tại</div><div class="ap-stat-val" style="color:#0284c7;font-size:15px">Cpk ${cpk.toFixed(2)} • ${sigma.toFixed(2)}σ</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Mật Độ Lỗi DPMO</div><div class="ap-stat-val" style="color:#5b54d6;font-size:15px">${dpmo.toLocaleString()} DPMO</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Thiệt Hại Scrap Cost</div><div class="ap-stat-val" style="color:#dc2626;font-size:15px">${formatUsd(totalScrap)}</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Doanh Thu Hàng Đạt</div><div class="ap-stat-val" style="color:#059669;font-size:15px">${formatUsd(totalRev)}</div></div>
    `;

    const rowsHtml = `
      <tr>
        <td><strong>Bước 1: Tỉ lệ NG &amp; Hàng đạt</strong></td>
        <td>Cứ 100 SP làm ra có <strong>${ngRate}%</strong> bị lỗi và <strong>${yieldPct}%</strong> đạt chuẩn.</td>
        <td>
          <code>Tỉ lệ NG = (${totalNg.toLocaleString()} ÷ ${totalAll.toLocaleString()}) × 100% = <strong>${ngRate}%</strong></code><br>
          <code>Tỉ lệ đạt (Yield) = 100% − ${ngRate}% = <strong>${yieldPct}%</strong></code>
        </td>
      </tr>
      <tr>
        <td><strong>Bước 2: Quy đổi DPMO</strong></td>
        <td>Nếu sản xuất <strong>1.000.000 SP</strong> với tỉ lệ lỗi ${ngRate}% thì sẽ sinh ra <strong>${dpmo.toLocaleString()} SP lỗi</strong>.</td>
        <td><code>DPMO = (${totalNg.toLocaleString()} ÷ ${totalAll.toLocaleString()}) × 1.000.000 = <strong>${dpmo.toLocaleString()}</strong></code></td>
      </tr>
      <tr>
        <td><strong>Bước 3: Tính Mức Sigma (${sigma.toFixed(2)}σ)</strong></td>
        <td>Tra bảng phân phối chuẩn từ tỉ lệ đạt <strong>${yieldPct}%</strong> được <code>Z = ${zLong}</code>, sau đó cộng độ dịch chuẩn công nghiệp <strong>+1.5σ</strong>.</td>
        <td><code>Sigma = Z(${yieldPct}%) + 1.5 = ${zLong} + 1.5 = <strong>${sigma.toFixed(2)}σ</strong></code></td>
      </tr>
      <tr>
        <td><strong>Bước 4: Tính Chỉ số Cpk (${cpk.toFixed(2)})</strong></td>
        <td>Chia mức Sigma ngắn hạn cho 3 để ra năng lực quy trình. Chuẩn đạt là <strong>Cpk ≥ 1.33</strong> (tương đương 4.0σ).</td>
        <td><code>Cpk = ${sigma.toFixed(2)} ÷ 3 = <strong>${cpk.toFixed(2)}</strong></code> (${cpk >= 1.33 ? '✅ Đạt chuẩn' : '⚠️ Cần giảm NG để đạt ≥ 1.33'})</td>
      </tr>
      <tr>
        <td><strong>Bước 5: Tính Tiền Hàng Hư &amp; Doanh Thu</strong></td>
        <td>Nhân số lượng từng ca với đơn giá <code>Price ($)</code> khai báo trong Tab Admin.</td>
        <td><code>Scrap = ${totalNg.toLocaleString()} NG × Price = <strong>${formatUsd(totalScrap)}</strong></code><br><code>Revenue = ${totalGood.toLocaleString()} OK × Price = <strong>${formatUsd(totalRev)}</strong></code></td>
      </tr>
    `;

    openCustomSolutionModal({
      title: `🧮 Chi Tiết Cách Tính Ra: Cpk ${cpk.toFixed(2)} • ${sigma.toFixed(2)}σ • ${dpmo.toLocaleString()} DPMO`,
      subtitle: 'Từng bước thay số trực tiếp từ dữ liệu sản xuất thực tế của bạn',
      statsHtml,
      tableHeaders: Array.of('Bước tính toán', 'Ý nghĩa thực tế tại xưởng', 'Phép tính thay số cụ thể'),
      rowsHtml,
      fbProcess: records.at(0)?.Process || '',
      fbText: `Báo cáo Six Sigma: ${ngRate}% NG (${dpmo.toLocaleString()} DPMO) ➔ ${sigma.toFixed(2)}σ ➔ Cpk ${cpk.toFixed(2)}.`,
      targetTab: 'admin',
      targetProc: ''
    });
  } else if (categoryKey === 'TPM_DOWNTIME') {
    let totalDown = 0, totalPlan = 0, totalEvents = 0;
    records.forEach(r => {
      const d = Number(r.DownTime_Min || 0);
      totalDown += d;
      totalPlan += Number(r.PlanTime_Min || 0);
      const items = parseHistoryString(r.DtHistory, r.DtDetails);
      totalEvents += items.length > 0 ? items.length : (d > 0 ? 1 : 0);
    });

    const runTime = Math.max(0, totalPlan - totalDown);
    const mttr = totalEvents > 0 ? +(totalDown / totalEvents).toFixed(1) : 0;
    const mtbf = totalEvents > 0 ? +(runTime / totalEvents).toFixed(1) : runTime;
    const aiPct = totalPlan > 0 ? +((runTime / totalPlan) * 100).toFixed(1) : 100;

    const statsHtml = `
      <div class="ap-stat-card"><div class="ap-stat-label">Tổng Dừng Ngoài KH</div><div class="ap-stat-val" style="color:#dc2626">${totalDown.toLocaleString()}p</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">MTTR (TB Sửa Chữa)</div><div class="ap-stat-val" style="color:#d97706">${mttr}p</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">MTBF (TB Chạy Ổn Định)</div><div class="ap-stat-val" style="color:#5b54d6">${mtbf.toLocaleString()}p</div></div>
      <div class="ap-stat-card"><div class="ap-stat-label">Độ Sẵn Sàng (Ai)</div><div class="ap-stat-val" style="color:#059669">${aiPct}%</div></div>
    `;

    const rowsHtml = `
      <tr>
        <td><strong>1. Thời gian chạy máy thực tế</strong></td>
        <td>Lấy tổng thời gian kế hoạch trừ đi thời gian dừng ngoài kế hoạch.</td>
        <td><code>Chạy máy = ${totalPlan.toLocaleString()}p − ${totalDown.toLocaleString()}p = <strong>${runTime.toLocaleString()} phút</strong></code></td>
      </tr>
      <tr>
        <td><strong>2. MTTR (${mttr} phút/lần)</strong></td>
        <td>Thời gian trung bình xử lý xong 1 sự cố dừng máy (Chuẩn &lt; 15 phút).</td>
        <td><code>MTTR = ${totalDown.toLocaleString()}p ÷ ${totalEvents} lần = <strong>${mttr} phút</strong></code></td>
      </tr>
      <tr>
        <td><strong>3. MTBF (${mtbf.toLocaleString()} phút/lần)</strong></td>
        <td>Khoảng thời gian trung bình máy chạy ổn định giữa 2 lần hỏng.</td>
        <td><code>MTBF = ${runTime.toLocaleString()}p ÷ ${totalEvents || 1} lần = <strong>${mtbf.toLocaleString()} phút</strong></code></td>
      </tr>
      <tr>
        <td><strong>4. Sẵn sàng nội tại Ai (${aiPct}%)</strong></td>
        <td>Tỷ lệ thời gian máy sẵn sàng vận hành trên tổng thời gian kế hoạch.</td>
        <td><code>Ai = (${runTime.toLocaleString()}p ÷ ${totalPlan.toLocaleString()}p) × 100% = <strong>${aiPct}%</strong></code></td>
      </tr>
    `;

    openCustomSolutionModal({
      title: `🧮 Chi Tiết Cách Tính TPM: MTTR ${mttr}p • MTBF ${mtbf.toLocaleString()}p • Ai ${aiPct}%`,
      subtitle: 'Từng bước thay số trực tiếp từ nhật ký dừng máy của bạn',
      statsHtml,
      tableHeaders: Array.of('Chỉ số TPM', 'Ý nghĩa thực tế tại xưởng', 'Phép tính thay số cụ thể'),
      rowsHtml,
      fbProcess: records.at(0)?.Process || '',
      fbText: `Báo cáo TPM: Tổng dừng ${totalDown}p (${totalEvents} lần) ➔ MTTR = ${mttr}p, MTBF = ${mtbf}p, Ai = ${aiPct}%.`,
      targetTab: 'records',
      targetProc: ''
    });
  }
}
// ==================== [KẾT THÚC KHUNG JS 14A] ====================

// ==================== [BẮT ĐẦU KHUNG JS 14B: GẮN TRA CỨU VÀO THẺ KPI HÀNG HƯ, DOWNTIME & OEE/UPH] ====================
(function bindFormulaLookupToAllKpiCards() {
  // 1. Gắn sự kiện click tra cứu công thức cho 4 thẻ KPI của Tab Hàng Hư (#tab-ng)
  Array.of('ng-kpi-total', 'ng-kpi-revenue', 'ng-kpi-top-code', 'ng-kpi-sigma').forEach(id => {
    const card = document.getElementById(id)?.closest('.kpi-subcard');
    if (card) {
      card.style.cursor = 'pointer';
      card.title = 'Bấm để xem giải thích ý nghĩa thực tế & công thức tính chi tiết';
      card.addEventListener('click', () => openFormulaDictionaryPopup('SIX_SIGMA'));
    }
  });

  // 2. Gắn sự kiện click tra cứu công thức cho 4 thẻ KPI của Tab Downtime (#tab-downtime)
  Array.of('dt-kpi-total', 'dt-kpi-mttr', 'dt-kpi-top-code', 'dt-kpi-mtbf').forEach(id => {
    const card = document.getElementById(id)?.closest('.kpi-subcard');
    if (card) {
      card.style.cursor = 'pointer';
      card.title = 'Bấm để xem giải thích ý nghĩa thực tế & công thức tính TPM';
      card.addEventListener('click', () => openFormulaDictionaryPopup('TPM_DOWNTIME'));
    }
  });

  // 3. Tự động chèn thêm Bảng Giải Thích Công Thức OEE / A / P / Q / UPH vào trong Popup Chẩn Đoán OEE & UPH
  const prevDiagnosisPopup = window.openKpiDiagnosisPopup;
  window.openKpiDiagnosisPopup = function(factorType) {
    if (typeof prevDiagnosisPopup === 'function') prevDiagnosisPopup(factorType);

    const bodyEl = document.getElementById('apModalBody');
    if (!bodyEl) return;

    const oldFormulaBox = document.getElementById('apOeeFormulaGuideBox');
    if (oldFormulaBox) oldFormulaBox.remove();

    const guideBox = document.createElement('div');
    guideBox.id = 'apOeeFormulaGuideBox';
    guideBox.style.cssText = 'margin-top:16px; padding-top:14px; border-top:1.5px dashed var(--glass-border);';
    guideBox.innerHTML = `
      <div class="ap-section-title">📘 CÔNG THỨC &amp; Ý NGHĨA CÁC CHỈ SỐ HIỆU SUẤT (OEE • A • P • Q • UPH)</div>
      <div class="table-responsive">
        <table class="modern-table">
          <thead>
            <tr>
              <th style="width:160px;">Chỉ số</th>
              <th>Ý nghĩa thực tế</th>
              <th>Công thức tính chuẩn trên hệ thống</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>OEE (%)</strong></td>
              <td>Hiệu suất thiết bị toàn phần (tổng hợp cả 3 yếu tố Thời gian, Tốc độ và Chất lượng).</td>
              <td><code>OEE = Availability × Performance × Quality</code><br><span style="font-size:11.5px;color:var(--text-sub)">Total Loss = 100% − OEE = A Loss + P Loss + Q Loss</span></td>
            </tr>
            <tr>
              <td><strong>Availability (A)</strong></td>
              <td>Tỷ lệ thời gian máy thực sự chạy so với thời gian kế hoạch (đo tổn thất do dừng máy).</td>
              <td><code>A = (Plan Time − Down Time) ÷ Plan Time</code><br><span style="font-size:11.5px;color:var(--text-sub)">A Loss = (1 − A) × 100%</span></td>
            </tr>
            <tr>
              <td><strong>Performance (P)</strong></td>
              <td>Tốc độ chạy thực tế của máy so với tốc độ định mức Cycle Time chuẩn.</td>
              <td><code>P = (Tổng SL × Cycle Time chuẩn) ÷ (Thời gian chạy × 60s)</code><br><span style="font-size:11.5px;color:var(--text-sub)">P Loss = A × (1 − P) × 100%</span></td>
            </tr>
            <tr>
              <td><strong>Quality (Q)</strong></td>
              <td>Tỷ lệ sản phẩm đạt chuẩn trên tổng số sản phẩm đã sản xuất ra.</td>
              <td><code>Q = SL Đạt (Good) ÷ Tổng SL (Good + NG)</code><br><span style="font-size:11.5px;color:var(--text-sub)">Q Loss = A × P × (1 − Q) × 100%</span></td>
            </tr>
            <tr>
              <td><strong>UPH (pcs/h)</strong></td>
              <td>Năng suất trung bình số sản phẩm đạt chuẩn làm ra trong 1 giờ chạy máy.</td>
              <td><code>UPH Thực tế = SL Đạt ÷ (Thời gian chạy ÷ 60)</code><br><code>Target UPH = 3600 ÷ Cycle Time (giây)</code></td>
            </tr>
          </tbody>
        </table>
      </div>
    `;

    const capaBox = document.getElementById('apCapaSectionBox');
    if (capaBox) bodyEl.insertBefore(guideBox, capaBox);
    else bodyEl.appendChild(guideBox);
  };
})();
// ==================== [KẾT THÚC KHUNG JS 14B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 15A: CHECKBOX SỔ XUỐNG CHO NĂM, THÁNG, CA, PROJECT & CÔNG ĐOẠN] ====================
const multiFilterState = {
  filterYear: { set: new Set(), allUnchecked: false, allLabel: 'Tất cả năm', shortLabel: 'Năm' },
  filterMonth: { set: new Set(), allUnchecked: false, allLabel: 'Tất cả tháng', shortLabel: 'Tháng' },
  filterShift: { set: new Set(), allUnchecked: false, allLabel: 'Tất cả ca', shortLabel: 'Ca' },
  filterProject: { set: new Set(), allUnchecked: false, allLabel: 'Tất cả Project', shortLabel: 'Project' },
  filterProcess: { set: new Set(), allUnchecked: false, allLabel: 'Tất cả công đoạn', shortLabel: 'Công đoạn' }
};

function buildMultiSelectDropdown(selectId) {
  const selEl = document.getElementById(selectId);
  const state = multiFilterState[selectId];
  if (!selEl || !state) return;

  selEl.style.display = 'none';
  let wrap = document.getElementById(selectId + '_multiWrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = selectId + '_multiWrap';
    wrap.className = 'proc-dropdown-wrap';
    wrap.innerHTML = `
      <button type="button" id="${selectId}_multiBtn" class="pill-select" style="font-weight:700;"></button>
      <div id="${selectId}_multiMenu" class="proc-dropdown-menu"></div>
    `;
    selEl.parentNode.insertBefore(wrap, selEl);

    const btn = document.getElementById(selectId + '_multiBtn');
    const menu = document.getElementById(selectId + '_multiMenu');
    btn.onclick = e => {
      e.stopPropagation();
      document.querySelectorAll('.proc-dropdown-menu').forEach(m => { if (m !== menu) m.classList.remove('open'); });
      menu.classList.toggle('open');
    };
  }

  const btn = document.getElementById(selectId + '_multiBtn');
  const menu = document.getElementById(selectId + '_multiMenu');
  const optionsList = Array.from(selEl.options)
    .filter(o => o.value && o.value !== 'ALL')
    .map(o => ({ val: String(o.value), text: o.text }));

  menu.innerHTML = '';

  // Dòng "Tất cả..."
  const allLabel = document.createElement('label');
  allLabel.className = 'proc-dropdown-item select-all-item';
  const allChk = document.createElement('input');
  allChk.type = 'checkbox';
  allChk.checked = !state.allUnchecked && state.set.size === 0;
  allChk.onchange = () => {
    if (allChk.checked) {
      state.allUnchecked = false;
      state.set.clear();
    } else {
      state.allUnchecked = true;
      state.set.clear();
    }
    buildMultiSelectDropdown(selectId);
    applyFilters();
  };
  allLabel.appendChild(allChk);
  allLabel.appendChild(document.createTextNode(state.allLabel));
  menu.appendChild(allLabel);

  // Từng lựa chọn con
  optionsList.forEach(opt => {
    const lbl = document.createElement('label');
    lbl.className = 'proc-dropdown-item';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = !state.allUnchecked && (state.set.size === 0 || state.set.has(opt.val));
    chk.onchange = () => {
      if (state.allUnchecked) {
        state.allUnchecked = false;
        if (chk.checked) state.set.add(opt.val);
      } else if (state.set.size === 0) {
        optionsList.forEach(x => state.set.add(x.val));
        if (!chk.checked) state.set.delete(opt.val);
      } else {
        if (chk.checked) state.set.add(opt.val); else state.set.delete(opt.val);
      }

      if (state.set.size === 0) {
        state.allUnchecked = true;
      } else if (state.set.size === optionsList.length) {
        state.set.clear();
        state.allUnchecked = false;
      }
      buildMultiSelectDropdown(selectId);
      applyFilters();
    };
    lbl.appendChild(chk);
    lbl.appendChild(document.createTextNode(opt.text));
    menu.appendChild(lbl);
  });

  if (state.allUnchecked) {
    btn.innerText = `☐ ${state.shortLabel} (0) ▾`;
  } else if (state.set.size === 0) {
    btn.innerText = `☑️ ${state.allLabel} ▾`;
  } else {
    btn.innerText = `☑️ ${state.shortLabel} (${state.set.size}/${optionsList.length}) ▾`;
  }
}

function refreshAllTopFilterDropdowns() {
  Array.of('filterYear', 'filterMonth', 'filterShift', 'filterProject', 'filterProcess').forEach(id => buildMultiSelectDropdown(id));
}

const oldPopulateDropdowns15 = window.populateDropdowns;
window.populateDropdowns = function() {
  if (typeof oldPopulateDropdowns15 === 'function') oldPopulateDropdowns15();
  refreshAllTopFilterDropdowns();
};

window.getCurrentFilteredRecords = function() {
  const sYear = multiFilterState.filterYear;
  const sMonth = multiFilterState.filterMonth;
  const sShift = multiFilterState.filterShift;
  const sProj = multiFilterState.filterProject;
  const sProc = multiFilterState.filterProcess;

  if (sYear.allUnchecked || sMonth.allUnchecked || sShift.allUnchecked || sProj.allUnchecked || sProc.allUnchecked) {
    return new Array();
  }

  const fDate = document.getElementById('filterDate')?.value || '';
  return rawData.filter(row => {
    const rowDateStr = String(row.Date).substring(0, 10);
    const rYear = String(row.Year || '');
    const rMonth = String(row.Month || '');
    const rShift = String(row.Shift || '').trim();
    const rProj = String(row.Project || '').trim();
    const rProc = String(row.Process || '').trim();

    if (sYear.set.size > 0 && !sYear.set.has(rYear)) return false;
    if (sMonth.set.size > 0 && !sMonth.set.has(rMonth)) return false;
    if (sShift.set.size > 0 && !sShift.set.has(rShift)) return false;
    if (sProj.set.size > 0 && !sProj.set.has(rProj)) return false;
    if (sProc.set.size > 0 && !sProc.set.has(rProc)) return false;
    if (fDate && rowDateStr !== fDate) return false;
    return true;
  });
};

window.applyFilters = function() {
  const searchKw = (document.getElementById('searchRecordText')?.value || '').trim().toLowerCase();
  const baseRows = window.getCurrentFilteredRecords();
  const filtered = searchKw
    ? baseRows.filter(row => `${row.Project || ''} ${row.Process} ${row.NgDetails || ''} ${row.DtDetails || ''} ${row.PlanDtDetails || ''}`.toLowerCase().includes(searchKw))
    : baseRows;

  renderDashboards(filtered);
  renderRecordsTable(filtered);
  if (typeof analyzeDeepDowntimeAndNg === 'function') analyzeDeepDowntimeAndNg(filtered);
  if (typeof updateProcOeeChartOnly === 'function') updateProcOeeChartOnly();
  if (typeof updateProcUphChartOnly === 'function') updateProcUphChartOnly();
};

document.getElementById('btnResetFilter')?.addEventListener('click', () => {
  Object.values(multiFilterState).forEach(st => { st.set.clear(); st.allUnchecked = false; });
  refreshAllTopFilterDropdowns();
  applyFilters();
});
// ==================== [KẾT THÚC KHUNG JS 15A] ====================
// ==================== [BẮT ĐẦU KHUNG JS 15B: ĐỔI MÀU SỐ & VÒNG TRÒN DONUT KHI THẤP HƠN TARGET] ====================
function applyTargetColorToCard(valElId, ringElId, actualVal, targetVal, warnRatio = 0.9) {
  const valEl = document.getElementById(valElId);
  const ringEl = document.getElementById(ringElId);
  const progCircle = ringEl?.querySelector('circle.donut-prog');

  let textColor = '#16a34a';   // Xanh lá (Đạt chuẩn >= Target)
  let strokeColor = '#16a34a';

  if (targetVal > 0 && actualVal < targetVal) {
    if (actualVal >= targetVal * warnRatio) {
      textColor = '#d97706';   // Cam (Cảnh báo - tiệm cận Target)
      strokeColor = '#f59e0b';
    } else {
      textColor = '#dc2626';   // Đỏ (Dưới chuẩn nhiều)
      strokeColor = '#ef4444';
    }
  }

  if (valEl) {
    valEl.style.color = textColor;
  }
  if (progCircle) {
    progCircle.style.stroke = strokeColor;
  }
  if (ringEl) {
    const ringTxt = ringEl.querySelector('.ring-text');
    if (ringTxt) ringTxt.style.color = textColor;
  }
}

const prevSyncKpi15 = window.syncKpiDonutsAndNeonAlerts;
window.syncKpiDonutsAndNeonAlerts = function() {
  if (typeof prevSyncKpi15 === 'function') prevSyncKpi15();

  // 1. Lấy giá trị thực tế và Target của OEE, A, P, Q
  const oeeVal = parseFloat(document.getElementById('kpi-oee')?.innerText) || 0;
  const oeeTargetTxt = document.getElementById('kpi-oee-target')?.innerText || '';
  const oeeTarget = parseFloat(oeeTargetTxt.replace(/[^0-9.]/g, '')) || 85;

  const availVal = parseFloat(document.getElementById('kpi-avail')?.innerText) || 0;
  const perfVal = parseFloat(document.getElementById('kpi-perf')?.innerText) || 0;
  const qualVal = parseFloat(document.getElementById('kpi-qual')?.innerText) || 0;

  // Áp dụng màu Xanh / Cam / Đỏ cho cả số & vòng tròn Donut (OEE vs Target TB, A vs 90%, P vs 95%, Q vs 99%)
  applyTargetColorToCard('kpi-oee', 'ring-oee', oeeVal, oeeTarget, 0.92);
  applyTargetColorToCard('kpi-avail', 'ring-avail', availVal, 90, 0.90);
  applyTargetColorToCard('kpi-perf', 'ring-perf', perfVal, 95, 0.90);
  applyTargetColorToCard('kpi-qual', 'ring-qual', qualVal, 99, 0.96);

  // 2. Lấy giá trị thực tế và Target của UPH
  const uphVal = parseFloat((document.getElementById('kpi-uph')?.innerText || '').replace(/,/g, '')) || 0;
  const uphTargetTxt = document.getElementById('kpi-uph-target')?.innerText || '';
  const uphTarget = parseFloat(uphTargetTxt.replace(/[^0-9.]/g, '')) || 0;
  applyTargetColorToCard('kpi-uph', 'ring-uph', uphVal, uphTarget, 0.90);
};

// Kích hoạt khởi tạo ngay 5 bộ lọc Checkbox & cập nhật màu KPI
refreshAllTopFilterDropdowns();
if (typeof applyFilters === 'function') applyFilters();
// ==================== [KẾT THÚC KHUNG JS 15B] ====================
// ==================== [BẮT ĐẦU KHUNG JS 16: HIỂN THỊ ĐẦY ĐỦ SỐ LIỆU & TARGET TRÊN MỌI BIỂU ĐỒ] ====================
(function enableAllChartLabelsAndTargets() {
  if (typeof Chart === 'undefined') return;

  // 1. Plugin toàn cục vẽ số liệu trực tiếp lên tất cả biểu đồ (OEE Công đoạn, UPH Công đoạn, Pareto DT & Pareto NG)
  Chart.register({
    id: 'universalChartDataLabels',
    afterDatasetsDraw(chart) {
      const id = chart.canvas?.id;
      const targetCharts = Array.of('procOeeChart', 'procUphChart', 'dtParetoChart', 'ngParetoChart');
      if (!targetCharts.includes(id)) return;

      const isDark = document.body.classList.contains('dark-mode');
      const ctx = chart.ctx;
      ctx.save();
      ctx.textAlign = 'center';

      // Vẽ số liệu cho Dataset chính (Index 0: Cột OEE %, Đường UPH, Cột Downtime, Cột NG)
      const ds0 = chart.data.datasets.at(0);
      const meta0 = chart.getDatasetMeta(0);
      if (ds0 && meta0 && !meta0.hidden) {
        ctx.font = 'bold 11.5px sans-serif';
        meta0.data.forEach((el, idx) => {
          const val = ds0.data.at(idx);
          if (val === null || val === undefined) return;
          const numVal = Number(val);

          if (id === 'procOeeChart') {
            if (numVal > 0) {
              const barH = Math.abs(el.base - el.y);
              if (barH >= 26 && !isDark) {
                ctx.fillStyle = '#ffffff';
                ctx.textBaseline = 'top';
                ctx.fillText(`${numVal}%`, el.x, el.y + 8);
              } else {
                ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
                ctx.textBaseline = 'bottom';
                ctx.fillText(`${numVal}%`, el.x, el.y - 6);
              }
            } else {
              ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
              ctx.textBaseline = 'bottom';
              ctx.fillText('0%', el.x, el.y - 6);
            }
          } else if (id === 'procUphChart') {
            ctx.fillStyle = isDark ? '#34d399' : '#047857';
            ctx.textBaseline = 'bottom';
            ctx.fillText(`${numVal}`, el.x, el.y - 10);
          } else if (id === 'dtParetoChart' || id === 'ngParetoChart') {
            if (numVal > 0) {
              const suffix = id === 'dtParetoChart' ? 'p' : '';
              ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
              ctx.textBaseline = 'bottom';
              ctx.fillText(`${numVal}${suffix}`, el.x, el.y - 6);
            }
          }
        });
      }

      // Vẽ nhãn Target cho đường mục tiêu (Dataset Index 1) trên biểu đồ Công đoạn
      const ds1 = chart.data.datasets.at(1);
      const meta1 = chart.getDatasetMeta(1);
      if ((id === 'procOeeChart' || id === 'procUphChart') && ds1 && meta1 && !meta1.hidden) {
        ctx.font = 'bold 10.5px sans-serif';
        ctx.fillStyle = isDark ? '#cbd5e1' : '#334155';
        ctx.textBaseline = 'bottom';
        meta1.data.forEach((pt, idx) => {
          const tVal = ds1.data.at(idx);
          if (tVal !== null && tVal !== undefined && Number(tVal) > 0) {
            const unit = id === 'procOeeChart' ? '%' : '';
            ctx.fillText(`Mục tiêu: ${tVal}${unit}`, pt.x, pt.y - 8);
          }
        });
      }

      ctx.restore();
    }
  });

  // 2. Nâng cấp hàm vẽ Biểu đồ Công đoạn để đường Target luôn nối liền & có đầy đủ thông tin
  const origDrawSingleProc = window.drawSingleProcChart;
  window.drawSingleProcChart = function(canvasId, instRef, isOeeMode, filteredRows, selectedSet) {
    const chart = origDrawSingleProc(canvasId, instRef, isOeeMode, filteredRows, selectedSet);
    if (!chart) return chart;

    // Điền giá trị Target chuẩn từ Admin cho cả những công đoạn chưa có dữ liệu chạy máy trong kỳ lọc
    const labels = chart.data.labels || [];
    const targetDs = chart.data.datasets.at(1);
    if (targetDs) {
      targetDs.borderDash = Array.of(6, 6);
      targetDs.pointRadius = 4;
      targetDs.pointBackgroundColor = '#475569';
      targetDs.spanGaps = true;
      targetDs.data = labels.map((pName, i) => {
        const curT = Number(targetDs.data.at(i) || 0);
        if (curT > 0) return curT;
        const std = typeof findAdminStandard === 'function' ? findAdminStandard(pName) : null;
        if (!std) return 0;
        return isOeeMode ? toCleanNum(std.TargetOEE, 85) : (toCleanNum(std.TargetUPH, 0) || (toCleanNum(std.CycleTime_Sec, 0) > 0 ? +(3600 / toCleanNum(std.CycleTime_Sec)).toFixed(1) : 0));
      });
    }

    // Bật chế độ tương tác Tooltip hiển thị đầy đủ thông tin khi rê chuột / chạm vào cột
    chart.options.interaction = { mode: 'index', intersect: false };
    chart.options.layout = { padding: { top: 34, left: 12, right: 12 } };
    chart.update();
    return chart;
  };

  if (typeof updateProcOeeChartOnly === 'function') updateProcOeeChartOnly();
  if (typeof updateProcUphChartOnly === 'function') updateProcUphChartOnly();
})();
// ==================== [KẾT THÚC KHUNG JS 16] ====================
// ==================== [BẮT ĐẦU KHUNG JS 17: GIỮ HỘP CHỌN ĐỨNG IM KHI TICK NHIỀU & XẾP 1 CỘT DỌC] ====================
(function keepMultiSelectMenuOpenAndVertical() {
  // 1. Đảm bảo bấm bên trong hộp menu không bao giờ làm đóng hộp
  document.addEventListener('click', function(e) {
    if (e.target.closest('.proc-dropdown-menu')) {
      e.stopPropagation();
    }
  }, true);

  // 2. Nâng cấp hàm vẽ Dropdown cho biểu đồ OEE & UPH công đoạn (Giữ trạng thái mở + Xếp 1 cột dọc gọn gàng)
  const prevRenderProcBox = window.renderMultiProcCheckboxes;
  if (typeof prevRenderProcBox === 'function') {
    window.renderMultiProcCheckboxes = function(boxId, btnId, selectedSet, onChangeCallback) {
      const box = document.getElementById(boxId);
      const wasOpen = box ? box.classList.contains('open') : false;

      prevRenderProcBox(boxId, btnId, selectedSet, onChangeCallback);

      if (box) {
        box.style.display = '';
        box.style.flexDirection = 'column';
        box.style.flexWrap = 'nowrap';
        box.style.overflowX = 'hidden';
        box.style.minWidth = '270px';
        box.style.maxWidth = '340px';
        if (wasOpen) box.classList.add('open');

        // Thêm nút "✓ Xong" ở cuối danh sách để đóng nhanh sau khi chọn xong
        if (!box.querySelector('.dropdown-done-btn')) {
          const doneWrap = document.createElement('div');
          doneWrap.style.cssText = 'position:sticky; bottom:0; padding-top:6px; margin-top:4px; background:var(--panel-solid); border-top:1px solid var(--glass-border); text-align:right;';
          const doneBtn = document.createElement('button');
          doneBtn.type = 'button';
          doneBtn.className = 'primary-neon-btn dropdown-done-btn';
          doneBtn.style.cssText = 'padding:5px 14px; font-size:11.5px; width:100%;';
          doneBtn.innerText = '✓ Xong';
          doneBtn.onclick = ev => {
            ev.stopPropagation();
            box.classList.remove('open');
          };
          doneWrap.appendChild(doneBtn);
          box.appendChild(doneWrap);
        }
      }
    };
  }

  // 3. Áp dụng tương tự cho 5 bộ lọc trên thanh công cụ chính (Năm, Tháng, Ca, Project, Công đoạn)
  const prevBuildTop = window.buildMultiSelectDropdown;
  if (typeof prevBuildTop === 'function') {
    window.buildMultiSelectDropdown = function(selectId) {
      const menu = document.getElementById(selectId + '_multiMenu');
      const wasOpen = menu ? menu.classList.contains('open') : false;

      prevBuildTop(selectId);

      const updatedMenu = document.getElementById(selectId + '_multiMenu');
      if (updatedMenu) {
        updatedMenu.style.flexDirection = 'column';
        updatedMenu.style.flexWrap = 'nowrap';
        updatedMenu.style.overflowX = 'hidden';
        if (wasOpen) updatedMenu.classList.add('open');
      }
    };
  }

  if (typeof updateProcOeeChartOnly === 'function') updateProcOeeChartOnly();
  if (typeof updateProcUphChartOnly === 'function') updateProcUphChartOnly();
  if (typeof refreshAllTopFilterDropdowns === 'function') refreshAllTopFilterDropdowns();
})();
// ==================== [KẾT THÚC KHUNG JS 17] ====================
