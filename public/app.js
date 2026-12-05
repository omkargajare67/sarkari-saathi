const STORAGE_KEY = "sarkari_saathi_saved_v1";
const MAHADBT_CHECKS_KEY = "sarkari_saathi_mahadbt_checks_v1";
const MAX_BYTES = 10 * 1024 * 1024;

const state = {
  selectedFile: null,
  previewUrl: null,
  currentRecordId: null,
  currentAnalysis: null,
  taskFilter: "all",
  savedRecords: loadSavedRecords(),
  mahadbtSchemesLoaded: false,
  mahadbtChecklistState: loadMahadbtChecks(),
  lastMahadbtReport: null,
  selectedMahadbtSchemeId: null,
};

const els = {
  healthPill: document.getElementById("healthPill"),
  healthText: document.getElementById("healthText"),
  supportedBadges: document.getElementById("supportedBadges"),
  historyToggleBtn: document.getElementById("historyToggleBtn"),
  savedCount: document.getElementById("savedCount"),
  historyDrawer: document.getElementById("historyDrawer"),
  historyList: document.getElementById("historyList"),
  clearHistoryBtn: document.getElementById("clearHistoryBtn"),
  analyzeForm: document.getElementById("analyzeForm"),
  dropZone: document.getElementById("dropZone"),
  fileInput: document.getElementById("fileInput"),
  filePreviewBar: document.getElementById("filePreviewBar"),
  imagePreview: document.getElementById("imagePreview"),
  pdfBadge: document.getElementById("pdfBadge"),
  fileName: document.getElementById("fileName"),
  fileSize: document.getElementById("fileSize"),
  clearFileBtn: document.getElementById("clearFileBtn"),
  languageSelect: document.getElementById("languageSelect"),
  analyzeBtn: document.getElementById("analyzeBtn"),
  loadingBox: document.getElementById("loadingBox"),
  elapsedTimer: document.getElementById("elapsedTimer"),
  analysisStepper: document.getElementById("analysisStepper"),
  errorBox: document.getElementById("errorBox"),
  resultsSection: document.getElementById("resultsSection"),
  statusBadge: document.getElementById("statusBadge"),
  categoryBadge: document.getElementById("categoryBadge"),
  confidenceBadge: document.getElementById("confidenceBadge"),
  resultTitle: document.getElementById("resultTitle"),
  resultAuthority: document.getElementById("resultAuthority"),
  resultSummary: document.getElementById("resultSummary"),
  resetBtn: document.getElementById("resetBtn"),
  voicePlayBtn: document.getElementById("voicePlayBtn"),
  voicePauseBtn: document.getElementById("voicePauseBtn"),
  voiceRateSelect: document.getElementById("voiceRateSelect"),
  voiceStatus: document.getElementById("voiceStatus"),
  retakeBox: document.getElementById("retakeBox"),
  retakeText: document.getElementById("retakeText"),
  warningsBox: document.getElementById("warningsBox"),
  extractedSection: document.getElementById("extractedSection"),
  extractedGrid: document.getElementById("extractedGrid"),
  actionableGrid: document.getElementById("actionableGrid"),
  officialDeadlineBox: document.getElementById("officialDeadlineBox"),
  consequenceBox: document.getElementById("consequenceBox"),
  consequenceText: document.getElementById("consequenceText"),
  checklistProgressBadge: document.getElementById("checklistProgressBadge"),
  checklistProgressBar: document.getElementById("checklistProgressBar"),
  checklistItems: document.getElementById("checklistItems"),
  personalTasksList: document.getElementById("personalTasksList"),
  taskFilterBar: document.getElementById("taskFilterBar"),
  addTaskForm: document.getElementById("addTaskForm"),
  newTaskTitle: document.getElementById("newTaskTitle"),
  exportCalendarBtn: document.getElementById("exportCalendarBtn"),
  calendarCard: document.getElementById("calendarCard"),
  calendarEventsList: document.getElementById("calendarEventsList"),
  sourcesCard: document.getElementById("sourcesCard"),
  sourcesList: document.getElementById("sourcesList"),
  toastContainer: document.getElementById("toastContainer"),
  tabAnalyzerBtn: document.getElementById("tabAnalyzerBtn"),
  tabMahadbtBtn: document.getElementById("tabMahadbtBtn"),
  analyzerWorkspace: document.getElementById("analyzerWorkspace"),
  mahadbtSection: document.getElementById("mahadbtSection"),
  mahadbtForm: document.getElementById("mahadbtForm"),
  mahadbtCategory: document.getElementById("mahadbtCategory"),
  mahadbtIncome: document.getElementById("mahadbtIncome"),
  mahadbtDomicile: document.getElementById("mahadbtDomicile"),
  mahadbtPostMatric: document.getElementById("mahadbtPostMatric"),
  mahadbtAadhaarBank: document.getElementById("mahadbtAadhaarBank"),
  mahadbtDocsReady: document.getElementById("mahadbtDocsReady"),
  mahadbtTechComfort: document.getElementById("mahadbtTechComfort"),
  mahadbtSchemesList: document.getElementById("mahadbtSchemesList"),
};

function loadMahadbtChecks() {
  try {
    const raw = localStorage.getItem(MAHADBT_CHECKS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveMahadbtChecks() {
  try {
    localStorage.setItem(
      MAHADBT_CHECKS_KEY,
      JSON.stringify(state.mahadbtChecklistState)
    );
  } catch {
    // Ignore storage quota errors
  }
}

function showToast(message) {
  if (!els.toastContainer) return;
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  els.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 2600);
}

let loadingInterval = null;
function startLoadingStepper() {
  let seconds = 0;
  els.elapsedTimer.textContent = "0s";
  const pills = [...els.analysisStepper.querySelectorAll(".step-pill")];
  const updateSteps = (sec) => {
    const activeIdx = sec < 2 ? 0 : sec < 6 ? 1 : sec < 15 ? 2 : 3;
    pills.forEach((p, idx) => {
      p.classList.toggle("done", idx < activeIdx);
      p.classList.toggle("active", idx === activeIdx);
    });
  };
  updateSteps(0);
  clearInterval(loadingInterval);
  loadingInterval = setInterval(() => {
    seconds += 1;
    els.elapsedTimer.textContent = `${seconds}s`;
    updateSteps(seconds);
  }, 1000);
}

function stopLoadingStepper() {
  clearInterval(loadingInterval);
  loadingInterval = null;
}

function loadSavedRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedRecords() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.savedRecords));
  } catch {
    // Ignore storage quota errors
  }
  els.savedCount.textContent = String(state.savedRecords.length);
  renderHistoryList();
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function showError(msg) {
  els.errorBox.textContent = msg;
  els.errorBox.classList.remove("hidden");
}

function clearError() {
  els.errorBox.textContent = "";
  els.errorBox.classList.add("hidden");
}

function clearSelectedFile() {
  if (state.previewUrl) {
    URL.revokeObjectURL(state.previewUrl);
    state.previewUrl = null;
  }
  state.selectedFile = null;
  els.fileInput.value = "";
  els.filePreviewBar.classList.add("hidden");
  els.imagePreview.classList.add("hidden");
  els.pdfBadge.classList.add("hidden");
  els.analyzeBtn.disabled = true;
}

function setSelectedFile(file) {
  clearError();
  if (!file) {
    clearSelectedFile();
    return;
  }

  if (file.size > MAX_BYTES) {
    clearSelectedFile();
    showError("File exceeds the 10 MB maximum upload limit.");
    return;
  }

  const allowedTypes = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ]);
  const allowedExt = /\.(jpe?g|png|webp|pdf)$/i.test(file.name);
  if (!allowedTypes.has(file.type) && !allowedExt) {
    clearSelectedFile();
    showError("Unsupported format. Please select a JPEG, PNG, WEBP, or PDF file.");
    return;
  }

  if (state.previewUrl) {
    URL.revokeObjectURL(state.previewUrl);
    state.previewUrl = null;
  }

  state.selectedFile = file;
  els.fileName.textContent = file.name;
  els.fileSize.textContent = formatBytes(file.size);
  els.filePreviewBar.classList.remove("hidden");

  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    els.imagePreview.classList.add("hidden");
    els.pdfBadge.classList.remove("hidden");
  } else {
    state.previewUrl = URL.createObjectURL(file);
    els.imagePreview.src = state.previewUrl;
    els.imagePreview.classList.remove("hidden");
    els.pdfBadge.classList.add("hidden");
  }

  els.analyzeBtn.disabled = false;
}

async function fetchHealthAndTypes() {
  try {
    const [healthRes, typesRes] = await Promise.all([
      fetch("/api/health"),
      fetch("/api/document-types"),
    ]);

    if (healthRes.ok) {
      const h = await healthRes.json();
      els.healthPill.classList.remove("health-loading", "health-err");
      els.healthPill.classList.add("health-ok");
      els.healthText.textContent = `Backend Ready · ${h.gemini?.model || "Gemini"} · ${h.knowledgeBase?.documentTypes || 0} Docs`;
    } else {
      throw new Error("Health check failed");
    }

    if (typesRes.ok) {
      const t = await typesRes.json();
      els.supportedBadges.replaceChildren();
      for (const dt of t.documentTypes || []) {
        const badge = document.createElement("span");
        badge.className = "meta-badge";
        badge.textContent = dt.document_type;
        els.supportedBadges.appendChild(badge);
      }
    }
  } catch {
    els.healthPill.classList.remove("health-loading", "health-ok");
    els.healthPill.classList.add("health-err");
    els.healthText.textContent = "Backend Unreachable";
  }
}

function saveCurrentRecord(analysis) {
  const id = state.currentRecordId || `rec-${Date.now()}`;
  state.currentRecordId = id;

  const entry = {
    id,
    savedAt: new Date().toISOString(),
    analysis,
  };

  const idx = state.savedRecords.findIndex((r) => r.id === id);
  if (idx >= 0) {
    state.savedRecords[idx] = entry;
  } else {
    state.savedRecords.unshift(entry);
    if (state.savedRecords.length > 20) {
      state.savedRecords.pop();
    }
  }
  persistSavedRecords();
}

function renderHistoryList() {
  els.historyList.replaceChildren();
  if (state.savedRecords.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No saved document analyses yet.";
    els.historyList.appendChild(empty);
    return;
  }

  for (const rec of state.savedRecords) {
    const item = document.createElement("div");
    item.className = "history-item row-between";

    const info = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = rec.analysis.title || "Untitled Document";
    const sub = document.createElement("div");
    sub.className = "muted";
    sub.style.fontSize = "0.8rem";
    sub.textContent = `${rec.analysis.language} · ${rec.analysis.status} · ${new Date(rec.savedAt).toLocaleString()}`;
    info.append(title, sub);

    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "btn btn-ghost btn-sm";
    openBtn.textContent = "Open";
    openBtn.addEventListener("click", () => {
      state.currentRecordId = rec.id;
      state.currentAnalysis = structuredClone(rec.analysis);
      renderAnalysis(state.currentAnalysis);
      els.historyDrawer.classList.add("hidden");
    });

    item.append(info, openBtn);
    els.historyList.appendChild(item);
  }
}

function renderChecklist(analysis) {
  const items = analysis.checklist?.items || [];
  const total = items.length;
  const ready = items.filter((i) => i.checked).length;
  const pct = total > 0 ? Math.round((ready / total) * 100) : 0;

  els.checklistProgressBadge.textContent = `${ready} of ${total} ready`;
  els.checklistProgressBar.style.width = `${pct}%`;

  els.checklistItems.replaceChildren();
  if (total === 0) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "No additional supporting documents required for this notice.";
    els.checklistItems.appendChild(p);
    return;
  }

  items.forEach((item, index) => {
    const card = document.createElement("div");
    card.className = "check-item";

    const label = document.createElement("label");
    label.className = "check-row";

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = Boolean(item.checked);
    cb.addEventListener("change", () => {
      analysis.checklist.items[index].checked = cb.checked;
      saveCurrentRecord(analysis);
      renderChecklist(analysis);
    });

    const content = document.createElement("div");
    const nameEl = document.createElement("div");
    nameEl.style.fontWeight = "600";
    if (item.checked) nameEl.classList.add("done-text");
    nameEl.textContent = item.name;

    const meta = document.createElement("div");
    meta.className = "muted";
    meta.style.fontSize = "0.82rem";
    meta.textContent = `${item.reason} — Where: ${item.whereToGet}`;

    content.append(nameEl, meta);
    label.append(cb, content);
    card.appendChild(label);
    els.checklistItems.appendChild(card);
  });
}

function renderPersonalTasks(analysis) {
  const allTasks = analysis.personalTasks || [];
  const tasksWithIndex = allTasks
    .map((task, index) => ({ task, index }))
    .filter(({ task }) => {
      if (state.taskFilter === "pending") return !task.completed;
      if (state.taskFilter === "completed") return task.completed;
      return true;
    });

  els.personalTasksList.replaceChildren();

  if (tasksWithIndex.length === 0) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent =
      allTasks.length === 0
        ? "No tasks yet. Add a custom task below."
        : `No ${state.taskFilter} tasks.`;
    els.personalTasksList.appendChild(p);
    return;
  }

  tasksWithIndex.forEach(({ task, index }) => {
    const card = document.createElement("div");
    card.className = "task-item";

    const head = document.createElement("div");
    head.className = "task-head";

    const label = document.createElement("label");
    label.className = "check-row";

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = Boolean(task.completed);
    cb.addEventListener("change", () => {
      analysis.personalTasks[index].completed = cb.checked;
      saveCurrentRecord(analysis);
      renderPersonalTasks(analysis);
      showToast(cb.checked ? "Task marked completed" : "Task reopened");
    });

    const info = document.createElement("div");
    const titleEl = document.createElement("div");
    titleEl.style.fontWeight = "600";
    if (task.completed) titleEl.classList.add("done-text");
    titleEl.textContent = task.title;

    info.appendChild(titleEl);
    if (task.description) {
      const desc = document.createElement("div");
      desc.className = "muted";
      desc.style.fontSize = "0.82rem";
      desc.textContent = task.description;
      info.appendChild(desc);
    }

    label.append(cb, info);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "delete-task-btn";
    delBtn.title = "Remove task";
    delBtn.textContent = "✕";
    delBtn.addEventListener("click", () => {
      analysis.personalTasks.splice(index, 1);
      saveCurrentRecord(analysis);
      renderPersonalTasks(analysis);
      showToast("Task removed");
    });

    head.append(label, delBtn);

    const controls = document.createElement("div");
    controls.className = "task-controls";

    const dateInput = document.createElement("input");
    dateInput.type = "date";
    dateInput.value = task.dueDate || "";
    dateInput.title = "Personal due date";
    dateInput.addEventListener("change", () => {
      analysis.personalTasks[index].dueDate = dateInput.value || null;
      saveCurrentRecord(analysis);
      showToast("Personal date saved");
    });

    const timeInput = document.createElement("input");
    timeInput.type = "time";
    timeInput.value = task.dueTime || "";
    timeInput.title = "Personal due time (Asia/Kolkata)";
    timeInput.addEventListener("change", () => {
      analysis.personalTasks[index].dueTime = timeInput.value || null;
      saveCurrentRecord(analysis);
      showToast("Personal time saved");
    });

    const remSelect = document.createElement("select");
    remSelect.title = "Reminder";
    for (const opt of [
      { label: "No reminder", val: "" },
      { label: "15 min before", val: "15" },
      { label: "30 min before", val: "30" },
      { label: "1 hour before", val: "60" },
      { label: "1 day before", val: "1440" },
    ]) {
      const o = document.createElement("option");
      o.value = opt.val;
      o.textContent = opt.label;
      if (String(task.reminderMinutesBefore ?? "") === opt.val) {
        o.selected = true;
      }
      remSelect.appendChild(o);
    }
    remSelect.addEventListener("change", () => {
      analysis.personalTasks[index].reminderMinutesBefore = remSelect.value
        ? Number(remSelect.value)
        : null;
      saveCurrentRecord(analysis);
      showToast("Reminder updated");
    });

    controls.append(dateInput, timeInput, remSelect);
    card.append(head, controls);
    els.personalTasksList.appendChild(card);
  });
}

function downloadIcsFile(filename, icsContent) {
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function renderCalendarExports(events = []) {
  els.calendarEventsList.replaceChildren();
  if (!events || events.length === 0) {
    els.calendarCard.classList.add("hidden");
    return;
  }

  els.calendarCard.classList.remove("hidden");
  for (const ev of events) {
    const card = document.createElement("div");
    card.className = "calendar-card";

    const kind = document.createElement("span");
    kind.className = "meta-badge";
    kind.textContent =
      ev.kind === "official_deadline" ? "Official Deadline" : "Personal Task";

    const title = document.createElement("strong");
    title.textContent = ev.title;

    const when = document.createElement("div");
    when.className = "muted";
    when.style.fontSize = "0.84rem";
    when.textContent = ev.isAllDay
      ? `${ev.date} (All-day)`
      : `${ev.date} at ${ev.time} (${ev.timezone})`;

    const actions = document.createElement("div");
    actions.className = "calendar-actions";

    const gcalLink = document.createElement("a");
    gcalLink.href = ev.googleCalendarUrl;
    gcalLink.target = "_blank";
    gcalLink.rel = "noopener noreferrer";
    gcalLink.className = "btn btn-secondary btn-sm";
    gcalLink.style.textDecoration = "none";
    gcalLink.textContent = "Open Google Calendar";

    const icsBtn = document.createElement("button");
    icsBtn.type = "button";
    icsBtn.className = "btn btn-ghost btn-sm";
    icsBtn.textContent = "Download .ics";
    icsBtn.addEventListener("click", () => {
      downloadIcsFile(`${ev.id}.ics`, ev.icsContent);
    });

    actions.append(gcalLink, icsBtn);
    card.append(kind, title, when, actions);
    els.calendarEventsList.appendChild(card);
  }
}

let speechCancelled = false;

function stopSpeech() {
  speechCancelled = true;
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  els.voicePlayBtn.textContent = "🔊 Listen";
  els.voicePauseBtn.classList.add("hidden");
  els.voicePauseBtn.textContent = "Pause";
  els.voiceStatus.classList.add("hidden");
  els.voiceStatus.textContent = "";
}

function buildSpeechChunks(analysis) {
  const chunks = [];
  if (analysis.title) chunks.push(analysis.title);
  if (analysis.document?.issuingAuthority) {
    chunks.push(`Issued by ${analysis.document.issuingAuthority}.`);
  }
  if (analysis.summary) {
    // Split long summaries into sentence chunks so Chromium speechSynthesis never drops them
    const sentences = analysis.summary.match(/[^.!?।]+[.!?।]*/g) || [analysis.summary];
    for (const s of sentences) {
      if (s.trim()) chunks.push(s.trim());
    }
  }
  if (analysis.retakeGuidance) chunks.push(analysis.retakeGuidance);

  if (analysis.extractedFields?.length) {
    for (const f of analysis.extractedFields.slice(0, 6)) {
      chunks.push(`${f.label}: ${f.value}.`);
    }
  }

  if (analysis.officialDeadline?.displayText) {
    chunks.push(`Official deadline: ${analysis.officialDeadline.displayText}.`);
  }

  if (analysis.actionPlan?.consequence) {
    chunks.push(`Consequence: ${analysis.actionPlan.consequence}.`);
  }

  if (analysis.actionPlan?.steps?.length) {
    analysis.actionPlan.steps.forEach((s, i) => {
      chunks.push(`Step ${i + 1}: ${s.title}. ${s.description}`);
    });
  }

  return chunks;
}

function pickVoiceForLanguage(lang) {
  const voices = window.speechSynthesis.getVoices() || [];
  const preferred =
    lang === "marathi"
      ? ["mr-IN", "mr", "hi-IN", "hi"]
      : lang === "hindi"
        ? ["hi-IN", "hi"]
        : ["en-IN", "en-GB", "en-US", "en"];

  // Prefer local OS voices first (works reliably in Brave/Chrome/Edge without network TTS blocks)
  for (const tag of preferred) {
    const localMatch = voices.find(
      (v) => v.localService && v.lang.toLowerCase().startsWith(tag.toLowerCase())
    );
    if (localMatch) return localMatch;
  }

  for (const tag of preferred) {
    const anyMatch = voices.find((v) =>
      v.lang.toLowerCase().startsWith(tag.toLowerCase())
    );
    if (anyMatch) return anyMatch;
  }
  return null;
}

function startSpeech(analysis) {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
    els.voiceStatus.textContent = "Voice playback is not supported in this browser.";
    els.voiceStatus.classList.remove("hidden");
    return;
  }

  window.speechSynthesis.cancel();
  window.speechSynthesis.resume();
  speechCancelled = false;

  const chunks = buildSpeechChunks(analysis);
  if (chunks.length === 0) return;

  const langMap = {
    english: "en-IN",
    marathi: "mr-IN",
    hindi: "hi-IN",
  };
  const targetLang = langMap[analysis.language] || "en-IN";
  const matchedVoice = pickVoiceForLanguage(analysis.language);
  const rate = Number(els.voiceRateSelect.value) || 1;

  els.voicePlayBtn.textContent = "⏹ Stop";
  els.voicePauseBtn.classList.remove("hidden");
  els.voicePauseBtn.textContent = "Pause";
  els.voiceStatus.textContent = `Speaking (${analysis.language})...`;
  els.voiceStatus.classList.remove("hidden");

  let idx = 0;
  const speakNext = () => {
    if (speechCancelled || idx >= chunks.length) {
      if (!speechCancelled) stopSpeech();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(chunks[idx]);
    utterance.lang = targetLang;
    utterance.rate = rate;
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.onend = () => {
      idx += 1;
      speakNext();
    };

    utterance.onerror = (event) => {
      if (speechCancelled || event?.error === "canceled" || event?.error === "interrupted") {
        return;
      }
      stopSpeech();
      els.voiceStatus.textContent = `Voice unavailable (${event?.error || "browser blocked TTS"}). Try Chrome/Edge or enable OS speech voices.`;
      els.voiceStatus.classList.remove("hidden");
    };

    window.speechSynthesis.speak(utterance);
  };

  speakNext();
}

function renderAnalysis(analysis) {
  stopSpeech();
  els.resultsSection.classList.remove("hidden");

  els.statusBadge.className = `status-badge status-${analysis.status}`;
  els.statusBadge.textContent = analysis.status.replace("_", " ");

  els.categoryBadge.textContent =
    analysis.document?.typeName || "Unsupported / Unclassified";
  els.confidenceBadge.textContent = `Confidence: ${Math.round(
    (analysis.confidence || 0) * 100
  )}%`;

  els.resultTitle.textContent = analysis.title;
  els.resultAuthority.textContent = analysis.document?.issuingAuthority || "";
  els.resultSummary.textContent = analysis.summary;

  if (analysis.retakeGuidance) {
    els.retakeText.textContent = analysis.retakeGuidance;
    els.retakeBox.classList.remove("hidden");
  } else {
    els.retakeBox.classList.add("hidden");
  }

  els.warningsBox.replaceChildren();
  if (analysis.warnings && analysis.warnings.length > 0) {
    for (const w of analysis.warnings) {
      const div = document.createElement("div");
      div.className = "warning-item";
      div.textContent = w;
      els.warningsBox.appendChild(div);
    }
    els.warningsBox.classList.remove("hidden");
  } else {
    els.warningsBox.classList.add("hidden");
  }

  els.extractedGrid.replaceChildren();
  if (analysis.extractedFields && analysis.extractedFields.length > 0) {
    for (const f of analysis.extractedFields) {
      const item = document.createElement("div");
      item.className = "extracted-item";
      item.title = "Click to copy value";

      const hint = document.createElement("span");
      hint.className = "copy-hint";
      hint.textContent = "Copy";

      const lbl = document.createElement("div");
      lbl.className = "extracted-label";
      lbl.textContent = f.label;

      const val = document.createElement("div");
      val.className = "extracted-value";
      val.textContent = f.value;

      item.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(f.value);
          showToast(`Copied ${f.label}`);
        } catch {
          showToast("Copy not permitted in this browser");
        }
      });

      item.append(hint, lbl, val);
      els.extractedGrid.appendChild(item);
    }
    els.extractedSection.classList.remove("hidden");
  } else {
    els.extractedSection.classList.add("hidden");
  }

  if (analysis.actionPlan) {
    els.actionableGrid.classList.remove("hidden");

    const od = analysis.officialDeadline;
    els.officialDeadlineBox.replaceChildren();
    const odMain = document.createElement("div");
    odMain.style.fontWeight = "700";
    odMain.textContent = od?.isKnown
      ? `${od.date} — ${od.displayText}`
      : od?.displayText || "Unknown — no official deadline found";
    const odMeta = document.createElement("div");
    odMeta.className = "muted";
    odMeta.style.fontSize = "0.82rem";
    odMeta.textContent = `Source: ${od?.source || "unknown"} · Official date cannot be overwritten`;
    els.officialDeadlineBox.append(odMain, odMeta);

    if (analysis.actionPlan.consequence) {
      els.consequenceText.textContent = analysis.actionPlan.consequence;
      els.consequenceBox.classList.remove("hidden");
    } else {
      els.consequenceBox.classList.add("hidden");
    }

    renderChecklist(analysis);
    renderPersonalTasks(analysis);
    renderCalendarExports(analysis.calendarExports || []);
  } else {
    els.actionableGrid.classList.add("hidden");
    els.calendarCard.classList.add("hidden");
  }

  els.sourcesList.replaceChildren();
  if (analysis.officialSources && analysis.officialSources.length > 0) {
    for (const url of analysis.officialSources) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = url;
      li.appendChild(a);
      els.sourcesList.appendChild(li);
    }
    els.sourcesCard.classList.remove("hidden");
  } else {
    els.sourcesCard.classList.add("hidden");
  }
}

// Event Listeners
els.dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  els.dropZone.classList.add("drag-over");
});

els.dropZone.addEventListener("dragleave", () => {
  els.dropZone.classList.remove("drag-over");
});

els.dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  els.dropZone.classList.remove("drag-over");
  const file = e.dataTransfer?.files?.[0];
  if (file) setSelectedFile(file);
});

els.fileInput.addEventListener("change", () => {
  setSelectedFile(els.fileInput.files?.[0] || null);
});

els.clearFileBtn.addEventListener("click", clearSelectedFile);

els.resetBtn.addEventListener("click", () => {
  stopSpeech();
  state.currentRecordId = null;
  state.currentAnalysis = null;
  els.resultsSection.classList.add("hidden");
  clearSelectedFile();
  clearError();
});

els.voicePlayBtn.addEventListener("click", () => {
  if (!state.currentAnalysis) return;
  if ("speechSynthesis" in window && window.speechSynthesis.speaking) {
    stopSpeech();
    return;
  }
  startSpeech(state.currentAnalysis);
});

els.voicePauseBtn.addEventListener("click", () => {
  if (!("speechSynthesis" in window)) return;
  if (window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
    els.voicePauseBtn.textContent = "Pause";
    els.voiceStatus.textContent = `Speaking (${state.currentAnalysis?.language || "english"})...`;
  } else if (window.speechSynthesis.speaking) {
    window.speechSynthesis.pause();
    els.voicePauseBtn.textContent = "Resume";
    els.voiceStatus.textContent = "Paused.";
  }
});

els.historyToggleBtn.addEventListener("click", () => {
  els.historyDrawer.classList.toggle("hidden");
});

els.clearHistoryBtn.addEventListener("click", () => {
  state.savedRecords = [];
  persistSavedRecords();
});

els.taskFilterBar.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-filter]");
  if (!btn || !state.currentAnalysis) return;
  state.taskFilter = btn.dataset.filter;
  els.taskFilterBar.querySelectorAll(".chip-btn").forEach((b) => {
    b.classList.toggle("active", b === btn);
  });
  renderPersonalTasks(state.currentAnalysis);
});

els.addTaskForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!state.currentAnalysis) return;
  const title = els.newTaskTitle.value.trim();
  if (!title) return;

  state.currentAnalysis.personalTasks.push({
    id: `task-${Date.now()}`,
    title,
    description: null,
    dueDate: null,
    dueTime: null,
    reminderMinutesBefore: 60,
    completed: false,
  });
  els.newTaskTitle.value = "";
  saveCurrentRecord(state.currentAnalysis);
  renderPersonalTasks(state.currentAnalysis);
  showToast("Personal task added");
});

els.exportCalendarBtn.addEventListener("click", async () => {
  if (!state.currentAnalysis) return;
  clearError();
  try {
    const res = await fetch("/api/calendar/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentTitle: state.currentAnalysis.title,
        officialDeadline: state.currentAnalysis.officialDeadline,
        personalTasks: state.currentAnalysis.personalTasks,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to generate calendar events.");
    }
    state.currentAnalysis.calendarExports = data.events || [];
    saveCurrentRecord(state.currentAnalysis);
    renderCalendarExports(state.currentAnalysis.calendarExports);
    showToast(`Generated ${state.currentAnalysis.calendarExports.length} calendar event(s)`);
  } catch (err) {
    showError(err instanceof Error ? err.message : "Calendar export failed.");
  }
});

els.analyzeForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.selectedFile) {
    showError("Please select a document file first.");
    return;
  }

  clearError();
  els.analyzeBtn.disabled = true;
  els.loadingBox.classList.remove("hidden");
  startLoadingStepper();

  try {
    const formData = new FormData();
    formData.append("file", state.selectedFile);
    formData.append("language", els.languageSelect.value);

    const res = await fetch("/api/analyze", {
      method: "POST",
      body: formData,
    });

    const data = await res.json();
    if (!res.ok) {
      const retryAfter = res.headers.get("Retry-After");
      const retryNote = retryAfter ? ` (Retry after ${retryAfter}s)` : "";
      throw new Error(`${data.error || "Analysis failed."}${retryNote}`);
    }

    state.currentRecordId = `rec-${Date.now()}`;
    state.currentAnalysis = data;
    saveCurrentRecord(data);
    renderAnalysis(data);
    els.resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    showToast("Document analysis complete");
  } catch (err) {
    showError(err instanceof Error ? err.message : "Unexpected error.");
  } finally {
    stopLoadingStepper();
    els.loadingBox.classList.add("hidden");
    els.analyzeBtn.disabled = !state.selectedFile;
  }
});

// Initialize
els.savedCount.textContent = String(state.savedRecords.length);
renderHistoryList();
fetchHealthAndTypes();

function renderMahadbtResults(entries) {
  els.mahadbtSchemesList.replaceChildren();
  if (!entries || entries.length === 0) return;

  if (
    !state.selectedMahadbtSchemeId ||
    !entries.some((e) => (e.scheme || e).id === state.selectedMahadbtSchemeId)
  ) {
    state.selectedMahadbtSchemeId = (entries[0].scheme || entries[0]).id;
  }

  // 1. Interactive Scheme Picker (select any scheme to view documents & benefits)
  const pickerCard = document.createElement("div");
  pickerCard.className = "card";
  const pickerTitle = document.createElement("h3");
  pickerTitle.textContent = "1. Select a MahaDBT Scheme to Inspect";
  pickerTitle.style.marginBottom = "10px";
  const pickerBar = document.createElement("div");
  pickerBar.className = "scheme-picker";

  for (const entry of entries) {
    const sc = entry.scheme || entry;
    const st = entry.eligibilityStatus || null;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `scheme-pick-btn ${
      sc.id === state.selectedMahadbtSchemeId ? "active" : ""
    }`;
    const tag =
      st === "eligible"
        ? "✅ "
        : st === "conditionally_eligible"
          ? "⚠️ "
          : st === "not_eligible"
            ? "❌ "
            : "";
    btn.textContent = `${tag}${sc.name}`;
    btn.addEventListener("click", () => {
      state.selectedMahadbtSchemeId = sc.id;
      renderMahadbtResults(entries);
    });
    pickerBar.appendChild(btn);
  }
  pickerCard.append(pickerTitle, pickerBar);
  els.mahadbtSchemesList.appendChild(pickerCard);

  const selectedEntry =
    entries.find((e) => (e.scheme || e).id === state.selectedMahadbtSchemeId) ||
    entries[0];

  const item = selectedEntry;
  const scheme = item.scheme || item;
  const status = item.eligibilityStatus || null;
  const reasons = item.reasons || [];
  const channelRec = item.channelRecommendation || null;

  const card = document.createElement("article");
  card.className = `card scheme-card ${status ? `scheme-${status}` : ""}`;

  const badges = document.createElement("div");
  badges.className = "badges-row";

  if (status) {
    const sb = document.createElement("span");
    sb.className = `status-badge ${
      status === "eligible"
        ? "status-success"
        : status === "conditionally_eligible"
          ? "status-needs_review"
          : "status-unsupported"
    }`;
    sb.textContent = status.replace("_", " ");
    badges.appendChild(sb);
  }

  const compBadge = document.createElement("span");
  const compLevel = scheme.formComplexity.level.toLowerCase();
  compBadge.className = `status-badge complexity-${compLevel}`;
  compBadge.textContent = `Complexity: ${scheme.formComplexity.level} (~${scheme.formComplexity.estimatedTimeMinutes} min)`;
  badges.appendChild(compBadge);

  const incBadge = document.createElement("span");
  incBadge.className = "meta-badge";
  incBadge.textContent = `Income Limit: ₹${scheme.eligibility.maxAnnualIncomeInr.toLocaleString("en-IN")}`;
  badges.appendChild(incBadge);

  const title = document.createElement("h3");
  title.textContent = scheme.name;
  const dept = document.createElement("p");
  dept.className = "muted";
  dept.style.fontSize = "0.84rem";
  dept.textContent = scheme.department;

  const overview = document.createElement("p");
  overview.style.margin = "10px 0 6px";
  overview.textContent = scheme.overview;

  const compReason = document.createElement("p");
  compReason.className = "muted";
  compReason.style.fontSize = "0.84rem";
  compReason.textContent = `Form complexity note: ${scheme.formComplexity.reason}`;

  card.append(badges, title, dept, overview, compReason);

  if (reasons.length > 0) {
    const rList = document.createElement("div");
    rList.className = "warnings-list";
    for (const r of reasons) {
      const line = document.createElement("div");
      line.className = "meta-badge";
      line.style.borderRadius = "8px";
      line.textContent = r;
      rList.appendChild(line);
    }
    card.appendChild(rList);
  }

  // Where-to-Fill Recommendation Box
  const chBox = document.createElement("div");
  chBox.className = "channel-box";
  const chTitle = document.createElement("strong");
  chTitle.textContent = `Where to Fill: ${
    channelRec ? channelRec.recommendedPlace : scheme.recommendedChannel.bestOption
  }`;
  const chReason = document.createElement("div");
  chReason.style.fontSize = "0.86rem";
  chReason.style.marginTop = "4px";
  chReason.textContent = channelRec
    ? channelRec.reason
    : scheme.recommendedChannel.reason;
  const chTips = document.createElement("div");
  chTips.className = "muted";
  chTips.style.fontSize = "0.8rem";
  chTips.style.marginTop = "6px";
  chTips.textContent = `Cyber Cafe: ${scheme.recommendedChannel.whenToUseCyberCafe} | Official Centre: ${scheme.recommendedChannel.whenToUseOfficialCentre}`;
  chBox.append(chTitle, chReason, chTips);
  card.appendChild(chBox);

  // 2. Required Documents Checklist
  const docSection = document.createElement("div");
  docSection.className = "sub-section";
  const docHead = document.createElement("div");
  docHead.className = "row-between";
  const docTitle = document.createElement("h3");
  docTitle.textContent = "2. Documents Needed & Checklist";
  const docs = scheme.requiredDocuments || [];
  const checkedCount = docs.filter(
    (d) => Boolean(state.mahadbtChecklistState[d.id])
  ).length;
  const progPill = document.createElement("span");
  progPill.className = "progress-pill";
  progPill.textContent = `${checkedCount} of ${docs.length} ready`;
  docHead.append(docTitle, progPill);

  const track = document.createElement("div");
  track.className = "progress-track";
  const fill = document.createElement("div");
  fill.className = "progress-fill";
  fill.style.width = `${docs.length ? Math.round((checkedCount / docs.length) * 100) : 0}%`;
  track.appendChild(fill);

  const list = document.createElement("div");
  list.className = "checklist-items";
  for (const d of docs) {
    const rowCard = document.createElement("div");
    rowCard.className = "check-item";
    const lbl = document.createElement("label");
    lbl.className = "check-row";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = Boolean(state.mahadbtChecklistState[d.id]);
    cb.addEventListener("change", () => {
      state.mahadbtChecklistState[d.id] = cb.checked;
      saveMahadbtChecks();
      renderMahadbtResults(entries);
    });
    const txt = document.createElement("div");
    const nm = document.createElement("div");
    nm.style.fontWeight = "600";
    if (cb.checked) nm.classList.add("done-text");
    nm.textContent = d.name;
    const wh = document.createElement("div");
    wh.className = "muted";
    wh.style.fontSize = "0.8rem";
    wh.textContent = `Where to get: ${d.whereToGet}`;
    txt.append(nm, wh);
    lbl.append(cb, txt);
    rowCard.appendChild(lbl);
    list.appendChild(rowCard);
  }

  docSection.append(docHead, track, list);
  card.appendChild(docSection);

  // 3. Dedicated Scheme Benefits Box (after Required Documents)
  const benefitsBox = document.createElement("div");
  benefitsBox.className = "benefits-box";
  const benTitle = document.createElement("h3");
  benTitle.textContent = "3. Benefits of This Scheme";
  const benText = document.createElement("p");
  benText.style.margin = "0 0 6px";
  benText.style.fontWeight = "600";
  benText.textContent = scheme.benefitsSummary;
  const benNote = document.createElement("p");
  benNote.style.margin = "0";
  benNote.style.fontSize = "0.84rem";
  benNote.textContent = scheme.eligibility.notes;
  benefitsBox.append(benTitle, benText, benNote);
  card.appendChild(benefitsBox);

  // 4. Step-by-Step Application Guide
  const stepsWrap = document.createElement("div");
  stepsWrap.className = "sub-section";
  const stepsHeading = document.createElement("h3");
  stepsHeading.textContent = "4. Step-by-Step Application Guide";
  const ol = document.createElement("ol");
  ol.className = "scheme-steps";
  for (const st of scheme.applicationSteps || []) {
    const li = document.createElement("li");
    li.textContent = st;
    ol.appendChild(li);
  }
  stepsWrap.append(stepsHeading, ol);
  card.appendChild(stepsWrap);

  els.mahadbtSchemesList.appendChild(card);
}

async function loadMahadbtCatalog() {
  if (state.mahadbtSchemesLoaded) return;
  try {
    const res = await fetch("/api/mahadbt/schemes");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load schemes");
    state.mahadbtSchemesLoaded = true;
    state.lastMahadbtReport = data.schemes.map((s) => ({ scheme: s }));
    renderMahadbtResults(state.lastMahadbtReport);
  } catch (err) {
    showToast(err instanceof Error ? err.message : "Could not load MahaDBT schemes");
  }
}

els.tabAnalyzerBtn.addEventListener("click", () => {
  els.tabAnalyzerBtn.classList.add("active");
  els.tabMahadbtBtn.classList.remove("active");
  els.analyzerWorkspace.classList.remove("hidden");
  els.mahadbtSection.classList.add("hidden");
});

els.tabMahadbtBtn.addEventListener("click", () => {
  els.tabMahadbtBtn.classList.add("active");
  els.tabAnalyzerBtn.classList.remove("active");
  els.analyzerWorkspace.classList.add("hidden");
  els.mahadbtSection.classList.remove("hidden");
  loadMahadbtCatalog();
});

els.mahadbtForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const res = await fetch("/api/mahadbt/eligibility-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: els.mahadbtCategory.value,
        annualIncomeInr: Number(els.mahadbtIncome.value || 0),
        isMaharashtraDomicile: els.mahadbtDomicile.checked,
        isPostMatricCourse: els.mahadbtPostMatric.checked,
        hasAadhaarSeededBank: els.mahadbtAadhaarBank.checked,
        hasAllCertificatesReady: els.mahadbtDocsReady.checked,
        comfortableWithOnlineUpload: els.mahadbtTechComfort.checked,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Eligibility check failed");
    state.mahadbtSchemesLoaded = true;
    state.lastMahadbtReport = data.results;
    state.selectedMahadbtSchemeId =
      (data.results?.[0]?.scheme || data.results?.[0])?.id || null;
    renderMahadbtResults(state.lastMahadbtReport);
    showToast("Eligibility & channel recommendations updated");
  } catch (err) {
    showToast(err instanceof Error ? err.message : "Eligibility check failed");
  }
});
