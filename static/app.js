const scriptBox = document.getElementById("script");
const count = document.getElementById("char-count");
const voiceSelect = document.getElementById("voice");
const voiceHint = document.getElementById("voice-hint");
const statusBox = document.getElementById("status");
const generateBtn = document.getElementById("generate-btn");
const result = document.getElementById("result");
const player = document.getElementById("audio-player");
const downloadBtn = document.getElementById("download-btn");
let selectedPreset = "natural";
let audioUrl = null;
let isGenerating = false;

const tuning = {
  speed: document.getElementById("speed-control"),
  pitch: document.getElementById("pitch-control"),
  volume: document.getElementById("volume-control")
};
function getTuning() {
  return {
    speed: Number(tuning.speed.value),
    pitch: Number(tuning.pitch.value),
    volume: Number(tuning.volume.value)
  };
}
function getEmotionSettings() {
  return {
    emotion: document.getElementById("emotion").value,
    intensity: Number(document.getElementById("emotion-intensity").value),
    emphasis: document.getElementById("emphasis-words").value.trim()
  };
}
function saveEmotionSettings() {
  const settings = getEmotionSettings();
  document.getElementById("emotion-intensity-value").textContent = settings.intensity + "%";
  try {
    localStorage.setItem("sunotext-emotion-settings", JSON.stringify(settings));
  } catch (_) {}
  document.getElementById("emotion-note").textContent =
    settings.emotion === "neutral"
      ? "Neutral delivery selected. Exact expression depends on the selected voice and provider."
      : "Selected expression: " + settings.emotion + ". Intensity adjusts supported delivery settings; voice character may vary.";
}
try {
  const savedEmotion = JSON.parse(localStorage.getItem("sunotext-emotion-settings") || "null");
  if (savedEmotion) {
    if (["neutral","romantic","sad","happy","dramatic","motivational","calm"].includes(savedEmotion.emotion)) document.getElementById("emotion").value = savedEmotion.emotion;
    if (Number.isFinite(savedEmotion.intensity)) document.getElementById("emotion-intensity").value = Math.min(100, Math.max(0, savedEmotion.intensity));
    if (typeof savedEmotion.emphasis === "string") document.getElementById("emphasis-words").value = savedEmotion.emphasis.slice(0,120);
  }
} catch (_) {}
document.getElementById("emotion").addEventListener("change", saveEmotionSettings);
document.getElementById("emotion-intensity").addEventListener("input", saveEmotionSettings);
document.getElementById("emphasis-words").addEventListener("input", saveEmotionSettings);
saveEmotionSettings();

function updateTuningLabels() {
  const value = getTuning();
  document.getElementById("speed-value").textContent = value.speed.toFixed(2) + "×";
  document.getElementById("pitch-value").textContent = value.pitch + " Hz";
  document.getElementById("volume-value").textContent = value.volume + "%";
  player.volume = value.volume / 100;
  document.getElementById("preview-player").volume = value.volume / 100;
  try { localStorage.setItem("sunotext-tuning", JSON.stringify(value)); } catch (_) {}
  const provider = document.getElementById("provider").value;
  document.getElementById("tuning-note").textContent = provider === "elevenlabs"
    ? "Speed is applied to ElevenLabs. Pitch and generated-file volume are not supported by this provider; volume adjusts playback."
    : provider === "browser"
      ? "Speed, pitch and volume are applied to device speech. Device mode does not create MP3 downloads."
      : "Speed, pitch and volume are applied to the generated MP3.";
}
try {
  const saved = JSON.parse(localStorage.getItem("sunotext-tuning") || "null");
  if (saved) {
    if (Number.isFinite(saved.speed)) tuning.speed.value = Math.min(1.2, Math.max(0.7, saved.speed));
    if (Number.isFinite(saved.pitch)) tuning.pitch.value = Math.min(20, Math.max(-20, saved.pitch));
    if (Number.isFinite(saved.volume)) tuning.volume.value = Math.min(100, Math.max(0, saved.volume));
  }
} catch (_) {}
Object.values(tuning).forEach(control => control.addEventListener("input", updateTuningLabels));
updateTuningLabels();


// Shayari line controls: exact inter-line timing is available in Device voice mode.
const lineModeControl = document.getElementById("line-mode");
const linePauseControl = document.getElementById("line-pause");
const linePauseValue = document.getElementById("line-pause-value");
function updateLinePauseLabel() {
  linePauseValue.textContent = linePauseControl.value + " ms";
  try {
    localStorage.setItem("sunotext-line-settings", JSON.stringify({
      lineMode: lineModeControl.checked, pause: Number(linePauseControl.value)
    }));
  } catch (_) {}
}
try {
  const savedLineSettings = JSON.parse(localStorage.getItem("sunotext-line-settings") || "null");
  if (savedLineSettings) {
    if (typeof savedLineSettings.lineMode === "boolean") lineModeControl.checked = savedLineSettings.lineMode;
    if (Number.isFinite(savedLineSettings.pause)) linePauseControl.value = Math.min(2000, Math.max(0, savedLineSettings.pause));
  }
} catch (_) {}
linePauseControl.addEventListener("input", updateLinePauseLabel);
lineModeControl.addEventListener("change", updateLinePauseLabel);
updateLinePauseLabel();
document.getElementById("insert-pause").addEventListener("click", () => {
  const start = scriptBox.selectionStart;
  const end = scriptBox.selectionEnd;
  const marker = "…";
  scriptBox.setRangeText(marker, start, end, "end");
  scriptBox.dispatchEvent(new Event("input"));
  scriptBox.focus();
});

scriptBox.addEventListener("input", () => {
  count.textContent = scriptBox.value.length.toLocaleString() + " / 1,500";
});
document.getElementById("clear-btn").addEventListener("click", () => {
  scriptBox.value = "";
  scriptBox.dispatchEvent(new Event("input"));
  scriptBox.focus();
});
document.querySelectorAll(".preset").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".preset").forEach(item => {
      item.classList.remove("active");
      item.setAttribute("aria-pressed", "false");
    });
    button.classList.add("active");
    button.setAttribute("aria-pressed", "true");
    selectedPreset = button.dataset.preset;
  });
});

function applyVoiceFilters() {
  const query = document.getElementById("voice-search").value.trim().toLowerCase();
  const gender = document.getElementById("gender-filter").value;
  let firstVisible = null;
  Array.from(voiceSelect.options).forEach(option => {
    const matchesName = !query || option.textContent.toLowerCase().includes(query);
    const optionGender = (option.dataset.gender || "").toLowerCase();
    const matchesGender = gender === "all" || optionGender === gender || !optionGender;
    option.hidden = !(matchesName && matchesGender);
    if (!option.hidden && !firstVisible) firstVisible = option;
  });
  if (voiceSelect.selectedOptions.length && voiceSelect.selectedOptions[0].hidden && firstVisible) {
    voiceSelect.value = firstVisible.value;
  }
}
document.getElementById("voice-search").addEventListener("input", applyVoiceFilters);
document.getElementById("gender-filter").addEventListener("change", applyVoiceFilters);

function showStatus(message, type = "error") {
  statusBox.textContent = message;
  statusBox.dataset.type = type;
}

async function readError(response) {
  const payload = await response.json().catch(() => ({}));
  return payload.detail || `Request failed (${response.status}). Please try again.`;
}

function loadBrowserVoices() {
  const select = document.getElementById("voice");
  if (!("speechSynthesis" in window)) {
    select.innerHTML = '<option value="">Device speech unavailable</option>';
    select.disabled = true;
    voiceHint.textContent = "This browser does not support device speech. Open SunoText in Chrome.";
    document.getElementById("preview-voice").disabled = true;
    return;
  }
  const voices = window.speechSynthesis.getVoices();
  const previous = select.value;
  select.innerHTML = "";
  voices.forEach(voice => {
    const option = document.createElement("option");
    option.value = voice.name;
    option.textContent = voice.name + " · " + voice.lang;
    select.appendChild(option);
  });
  if (previous && voices.some(v => v.name === previous)) select.value = previous;
  select.disabled = !voices.length;
  voiceHint.textContent = voices.length
    ? voices.length + " free device voices available"
    : "Waiting for your phone's speech voices. If none appear, install/enable Google Speech Services.";
  document.getElementById("preview-voice").disabled = false;
}

function waitForDeviceVoices() {
  return new Promise(resolve => {
    const synth = window.speechSynthesis;
    const existing = synth.getVoices();
    if (existing.length) return resolve(existing);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      synth.removeEventListener("voiceschanged", check);
      resolve(synth.getVoices());
    };
    const check = () => { if (synth.getVoices().length) finish(); };
    synth.addEventListener("voiceschanged", check);
    setTimeout(finish, 1800);
  });
}

async function speakWithDevice(text, preview) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    throw new Error("Device speech is not supported here. Open this website in Google Chrome.");
  }
  const synth = window.speechSynthesis;
  const voices = await waitForDeviceVoices();
  const language = document.getElementById("language").value;
  const languageMap = {"English":"en-US","Hindi":"hi-IN","Marathi":"mr-IN","Spanish":"es-ES","French":"fr-FR","German":"de-DE"};
  const wantedLang = languageMap[language] || "en-US";
  const selectedVoice = voices.find(v => v.name === voiceSelect.value);
  const matchingVoice = voices.find(v => v.lang.toLowerCase().startsWith(wantedLang.slice(0,2).toLowerCase()));
  const voice = selectedVoice && selectedVoice.lang.toLowerCase().startsWith(wantedLang.slice(0,2).toLowerCase()) ? selectedVoice : matchingVoice;
  const controls = getTuning();
  const expression = getEmotionSettings();
  const intensity = expression.intensity / 100;
  const emotionRate = {neutral:1, romantic:0.97, sad:0.88, happy:1.08, dramatic:0.94, motivational:1.06, calm:0.9}[expression.emotion];
  const emotionPitch = {neutral:1, romantic:1.08, sad:0.88, happy:1.12, dramatic:0.96, motivational:1.06, calm:0.92}[expression.emotion];
  const baseRate = (selectedPreset === "storytelling" ? 0.92 : selectedPreset === "calm" ? 0.88 : 1) * (1 + (emotionRate - 1) * intensity);
  const basePitch = (selectedPreset === "romantic" ? 1.08 : 1) * (1 + (emotionPitch - 1) * intensity);
  const lineMode = document.getElementById("line-mode").checked;
  const pauseMs = Number(document.getElementById("line-pause").value);
  const lines = lineMode ? text.split(/[\r\n]+/).map(line => line.trim()).filter(Boolean) : [text.trim()];
  const keywords = expression.emphasis.split(",").map(word => word.trim()).filter(Boolean).sort((a,b) => b.length-a.length);
  const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const emphasisPattern = keywords.length ? new RegExp("(" + keywords.map(escapeRegExp).join("|") + ")", "gi") : null;
  const speechParts = [];
  lines.forEach((line, lineIndex) => {
    const parts = emphasisPattern ? line.split(emphasisPattern).filter(Boolean) : [line];
    parts.forEach(part => {
      const emphasized = keywords.some(word => part.toLowerCase() === word.toLowerCase());
      speechParts.push({text:part, emphasized, lineEnd:false});
    });
    if (speechParts.length) speechParts[speechParts.length - 1].lineEnd = lineIndex < lines.length - 1;
  });
  synth.cancel();
  synth.resume();
  await new Promise(resolve => setTimeout(resolve, 120));
  for (let i = 0; i < speechParts.length; i++) {
    const part = speechParts[i];
    await new Promise((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(part.text);
      if (voice) { utterance.voice = voice; utterance.lang = voice.lang; } else utterance.lang = wantedLang;
      utterance.rate = Math.min(2, Math.max(0.1, baseRate * controls.speed * (part.emphasized ? 0.96 : 1)));
      utterance.pitch = Math.min(2, Math.max(0.1, basePitch * (1 + controls.pitch / 100) * (part.emphasized ? 1.12 : 1)));
      utterance.volume = controls.volume / 100;
      utterance.onstart = () => { if (i === 0) showStatus(preview ? "Playing device voice preview…" : "Narrating with selected expression…", "success"); };
      utterance.onend = resolve;
      utterance.onerror = event => {
        const reason = event.error || "unknown";
        const hint = reason === "synthesis-failed" || reason === "voice-unavailable" ? " Install or update Speech Services by Google in Android Settings, then try again." : "";
        reject(new Error("Device speech error: " + reason + "." + hint));
      };
      try { synth.speak(utterance); } catch (_) { reject(new Error("Could not start device speech. Try opening SunoText in Chrome.")); }
    });
    if (part.lineEnd && pauseMs > 0) await new Promise(resolve => setTimeout(resolve, pauseMs));
    else if (part.emphasized) await new Promise(resolve => setTimeout(resolve, 120));
  }
  showStatus(preview ? "Preview finished." : "Speech finished. Device mode cannot download an MP3.", "success");
}

document.getElementById("provider").addEventListener("change", () => {
  updateTuningLabels();
  voiceSelect.innerHTML = '<option value="">Loading voices…</option>';
  voiceSelect.value = "";
  voiceSelect.disabled = true;
  document.getElementById("preview-player").classList.add("hidden");
  const mode = document.getElementById("provider").value;
  if (mode === "browser") loadBrowserVoices();
  else if (mode === "edge") loadEdgeVoices();
  else loadVoices();
});
document.getElementById("preview-voice").addEventListener("click", () => {
  const mode = document.getElementById("provider").value;
  if (mode === "browser") speakWithDevice("Hello! This is a preview of your selected voice.", true).catch(e => showStatus(e.message, "error"));
  else previewGeneratedVoice();
});
if (window.speechSynthesis) {
  window.speechSynthesis.addEventListener("voiceschanged", () => {
    if (document.getElementById("provider").value === "browser") loadBrowserVoices();
  });
}


async function loadEdgeVoices() {
  voiceHint.textContent = "Loading free neural voices…";
  try {
    const response = await fetch("/api/edge-voices");
    if (!response.ok) throw new Error(await readError(response));
    const data = await response.json();
    const lang = document.getElementById("language").value;
    const prefix = {"English":"en-","Hindi":"hi-","Marathi":"mr-","Spanish":"es-","French":"fr-","German":"de-"}[lang];
    const voices = data.voices.filter(v => !prefix || v.locale.startsWith(prefix));
    voiceSelect.innerHTML = "";
    voices.forEach(v => {
      const option = document.createElement("option");
      option.value = v.voice_id;
      option.textContent = v.name + " · " + v.gender;
      option.dataset.gender = (v.gender || "").toLowerCase();
      voiceSelect.appendChild(option);
    });
    applyVoiceFilters();
    voiceSelect.disabled = !voices.length;
    if (voices.length) voiceSelect.value = voices[0].voice_id;
    voiceHint.textContent = voices.length ? voices.length + " free neural voices for " + lang : "No voices found for " + lang + ".";
    if (!voices.length) showStatus("Try another language to see available free voices.", "error");
  } catch (error) {
    voiceSelect.innerHTML = '<option value="">Free voice list unavailable</option>';
    voiceSelect.disabled = true;
    voiceHint.textContent = "Could not load free neural voices.";
    showStatus(error.message, "error");
  }
}

async function previewGeneratedVoice() {
  const mode = document.getElementById("provider").value;
  if (mode === "elevenlabs" && /-Neural$/.test(voiceSelect.value)) {
    showStatus("That is a Free MP3 Studio voice. Switch the provider to Free MP3 Studio · Neural voices.", "error");
    return;
  }
  const endpoint = mode === "edge" ? "/api/generate-free" : "/api/generate";
  try {
    const response = await fetch(endpoint, {method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({text:"Hello! This is a preview of your selected voice.", voice_id:voiceSelect.value, preset:"natural", speed:getTuning().speed, pitch_hz:getTuning().pitch, volume:getTuning().volume, emotion:getEmotionSettings().emotion, intensity:getEmotionSettings().intensity})});
    if (!response.ok) throw new Error(await readError(response));
    const blob = await response.blob();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(blob);
    const preview = document.getElementById("preview-player");
    preview.src = audioUrl;
    preview.classList.remove("hidden");
    await preview.play();
    showStatus("Playing voice preview…", "success");
  } catch (error) { showStatus(error.message, "error"); }
}

async function loadVoices() {
  voiceHint.textContent = "Loading your voice library…";
  try {
    const response = await fetch("/api/voices");
    if (!response.ok) throw new Error(await readError(response));
    const data = await response.json();
    voiceSelect.innerHTML = "";
    data.voices.forEach(voice => {
      const option = document.createElement("option");
      option.value = voice.voice_id;
      option.textContent = voice.name + (voice.category ? " · " + voice.category : "");
      voiceSelect.appendChild(option);
    });
    applyVoiceFilters();
    voiceSelect.disabled = data.voices.length === 0;
    voiceHint.textContent = data.voices.length
      ? `${data.voices.length} voices available from your account`
      : "No voices found in your provider account.";
    if (!data.voices.length) showStatus("No voices are available in your ElevenLabs account.", "error");
  } catch (error) {
    voiceSelect.innerHTML = '<option value="">Voice list unavailable</option>';
    voiceSelect.disabled = true;
    voiceHint.textContent = "Could not load the voice library.";
    showStatus(error.message, "error");
  }
}

generateBtn.addEventListener("click", async () => {
  if (isGenerating) return;
  const text = scriptBox.value.trim();
  if (!text) {
    showStatus("Add a script before generating your audio.", "error");
    scriptBox.focus();
    return;
  }
  const browserMode = document.getElementById("provider").value === "browser";
  if (!browserMode && !voiceSelect.value) {
    showStatus("Choose an available AI voice before generating.", "error");
    return;
  }

  isGenerating = true;
  generateBtn.disabled = true;
  generateBtn.setAttribute("aria-busy", "true");
  generateBtn.innerHTML = '<span class="spinner"></span> Creating your audio…';
  showStatus("Your voice is being generated. This can take a few moments.", "info");
  result.classList.add("hidden");

  try {
    const selectedProvider = document.getElementById("provider").value;
    if (selectedProvider === "elevenlabs" && /-Neural$/.test(voiceSelect.value)) {
      throw new Error("This is a Free MP3 Studio voice. Switch the provider to Free MP3 Studio · Neural voices.");
    }
    if (browserMode) {
      await speakWithDevice(text, false);
      result.querySelector(".section-kicker").textContent = "FREE DEVICE SPEECH";
      result.querySelector("h3").textContent = "Your speech is playing";
      player.classList.add("hidden");
      downloadBtn.classList.add("hidden");
      result.classList.remove("hidden");
      result.scrollIntoView({behavior: "smooth", block: "nearest"});
      return;
    }
    const endpoint = selectedProvider === "edge" ? "/api/generate-free" : "/api/generate";
    const controller = new AbortController();
    const generationTimeout = setTimeout(() => controller.abort(), 120000);
    let response;
    try {
      response = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        text,
        voice_id: voiceSelect.value,
        preset: selectedPreset,
        language: document.getElementById("language").value,
        speed: getTuning().speed,
        pitch_hz: getTuning().pitch,
        volume: getTuning().volume,
        emotion: getEmotionSettings().emotion,
        intensity: getEmotionSettings().intensity
      })
      });
    } catch (networkError) {
      if (networkError.name === "AbortError") throw new Error("Generation timed out. Please try a shorter script or try again.");
      throw new Error("Could not connect to the speech service. Check your internet connection and try again.");
    } finally {
      clearTimeout(generationTimeout);
    }
    if (!response.ok) throw new Error(await readError(response));

    const blob = await response.blob();
    if (!blob.size) throw new Error("The provider returned an empty audio file. Please try again.");
    if (window.SunoTextAudioLibrary) { try { await window.SunoTextAudioLibrary.save(blob, text, voiceSelect.selectedOptions[0]?.textContent || "Selected voice"); } catch (libraryError) { console.warn("Audio Library save skipped:", libraryError); } }
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(blob);
    player.src = audioUrl;
    downloadBtn.href = audioUrl;
    result.classList.remove("hidden");
    showStatus("Your audio is ready. Listen or download your MP3.", "success");
    result.scrollIntoView({behavior: "smooth", block: "nearest"});
  } catch (error) {
    const message = error && error.message ? error.message : "Audio generation failed. Please check your connection and try again.";
    showStatus(message, "error");
    console.error("SunoText generation failed:", error);
  } finally {
    isGenerating = false;
    generateBtn.disabled = false;
    generateBtn.removeAttribute("aria-busy");
    generateBtn.innerHTML = '<span>✦</span> Generate speech <span class="arrow">↗</span>';
  }
});

if (document.getElementById("provider").value === "browser") loadBrowserVoices();
else if (document.getElementById("provider").value === "edge") loadEdgeVoices();
else loadVoices();

document.getElementById("language").addEventListener("change", () => {
  const mode = document.getElementById("provider").value;
  if (mode === "edge") loadEdgeVoices();
  else if (mode === "browser") loadBrowserVoices();
});


// SunoText Script Library — drafts are stored locally in this browser.
(() => {
  const STORAGE_KEY = "sunotext-script-library-v1";
  const titleInput = document.getElementById("script-title");
  const saveButton = document.getElementById("save-script");
  const newButton = document.getElementById("new-script");
  const list = document.getElementById("saved-scripts");
  let drafts = [];
  let activeDraftId = null;

  function readDrafts() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(saved) ? saved.filter(item =>
        item && typeof item.id === "string" &&
        typeof item.title === "string" && typeof item.text === "string"
      ).slice(0, 50) : [];
    } catch (_) { return []; }
  }
  function persistDrafts() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
      return true;
    } catch (_) {
      showStatus("Could not save drafts. Your browser storage may be full or disabled.", "error");
      return false;
    }
  }
  function renderDrafts() {
    list.replaceChildren();
    if (!drafts.length) {
      const empty = document.createElement("p");
      empty.className = "library-empty";
      empty.textContent = "No saved scripts yet. Add a title and save your first draft.";
      list.appendChild(empty);
      return;
    }
    drafts.slice().sort((a,b) => b.updatedAt - a.updatedAt).forEach(draft => {
      const row = document.createElement("div");
      row.className = "saved-script" + (draft.id === activeDraftId ? " current" : "");
      const info = document.createElement("div");
      info.className = "saved-script-info";
      const name = document.createElement("strong");
      name.textContent = draft.title;
      const meta = document.createElement("small");
      const date = new Date(draft.updatedAt);
      meta.textContent = date.toLocaleDateString() + " · " + draft.text.length + " characters";
      info.append(name, meta);
      const actions = document.createElement("div");
      actions.className = "saved-script-actions";
      const open = document.createElement("button");
      open.type = "button"; open.className = "library-button";
      open.textContent = "Open";
      open.addEventListener("click", () => {
        scriptBox.value = draft.text;
        scriptBox.dispatchEvent(new Event("input"));
        titleInput.value = draft.title;
        activeDraftId = draft.id;
        renderDrafts();
        scriptBox.focus();
        showStatus("Loaded “" + draft.title + "”.", "success");
        document.querySelector(".studio").scrollIntoView({behavior:"smooth",block:"start"});
      });
      const remove = document.createElement("button");
      remove.type = "button"; remove.className = "library-button danger";
      remove.textContent = "Delete";
      remove.addEventListener("click", () => {
        drafts = drafts.filter(item => item.id !== draft.id);
        if (activeDraftId === draft.id) activeDraftId = null;
        if (persistDrafts()) { renderDrafts(); showStatus("Script deleted from this device.", "success"); }
      });
      actions.append(open, remove);
      row.append(info, actions);
      list.appendChild(row);
    });
  }
  saveButton.addEventListener("click", () => {
    const text = scriptBox.value.trim();
    if (!text) { showStatus("Write a script before saving it.", "error"); scriptBox.focus(); return; }
    const title = titleInput.value.trim().slice(0,60) || "Untitled script";
    const now = Date.now();
    const existing = drafts.find(item => item.id === activeDraftId);
    if (existing) {
      existing.title = title;
      existing.text = text;
      existing.updatedAt = now;
    } else {
      activeDraftId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "draft-" + now + "-" + Math.random().toString(36).slice(2,8);
      drafts.push({id:activeDraftId,title,text,updatedAt:now});
    }
    if (drafts.length > 50) drafts.sort((a,b) => b.updatedAt-a.updatedAt).length = 50;
    if (persistDrafts()) {
      renderDrafts();
      showStatus("“" + title + "” saved on this device.", "success");
    }
  });
  newButton.addEventListener("click", () => {
    scriptBox.value = "";
    scriptBox.dispatchEvent(new Event("input"));
    titleInput.value = "";
    activeDraftId = null;
    renderDrafts();
    scriptBox.focus();
    showStatus("New script started. Save it when you're ready.", "info");
  });
  drafts = readDrafts();
  renderDrafts();
})();


// Local MP3 project library. Audio stays in this browser (IndexedDB), not in the cloud.
(() => {
  const DB = "sunotext-audio-library";
  const STORE = "audio";
  let dbTask;
  const host = document.getElementById("audio-library-list");
  const safeName = value => String(value || "sunotext-audio")
    .replace(/[^\w\-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60) || "sunotext-audio";
  function openDB() {
    if (dbTask) return dbTask;
    dbTask = new Promise((resolve,reject) => {
      const req = indexedDB.open(DB,1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE,{keyPath:"id"});
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbTask;
  }
  async function store(mode, callback) {
    const db = await openDB();
    return new Promise((resolve,reject) => {
      const tx = db.transaction(STORE,mode);
      const req = callback(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  async function all() {
    const rows = await store("readonly",s=>s.getAll());
    return (rows || []).sort((a,b)=>b.createdAt-a.createdAt);
  }
  function download(blob,name) {
    const url=URL.createObjectURL(blob), link=document.createElement("a");
    link.href=url; link.download=name; document.body.append(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  async function render() {
    host.replaceChildren();
    let rows;
    try { rows=await all(); }
    catch (_) {
      const p=document.createElement("p");p.className="library-empty";
      p.textContent="This browser does not allow local audio storage.";host.append(p);return;
    }
    if (!rows.length) {
      const p=document.createElement("p");p.className="library-empty";
      p.textContent="No saved MP3 files yet. Generate audio to create your first library item.";host.append(p);return;
    }
    rows.forEach(row=>{
      const item=document.createElement("article");item.className="audio-library-item";
      const info=document.createElement("div");info.className="audio-library-info";
      const title=document.createElement("strong");title.textContent=row.title;
      const meta=document.createElement("small");meta.textContent=new Date(row.createdAt).toLocaleString()+" · "+row.voice;
      info.append(title,meta);
      const actions=document.createElement("div");actions.className="audio-library-actions";
      const play=document.createElement("button");play.type="button";play.className="library-button";play.textContent="Play";
      play.addEventListener("click",()=>{
        const url=URL.createObjectURL(row.blob);
        const player=document.getElementById("audio-player");
        if(window.SunoTextCurrentAudioUrl)URL.revokeObjectURL(window.SunoTextCurrentAudioUrl);
        window.SunoTextCurrentAudioUrl=url;player.src=url;player.classList.remove("hidden");
        document.getElementById("download-btn").href=url;
        document.getElementById("result").classList.remove("hidden");
        player.scrollIntoView({behavior:"smooth",block:"center"});
      });
      const save=document.createElement("button");save.type="button";save.className="library-button";save.textContent="Download";
      save.addEventListener("click",()=>download(row.blob,safeName(row.title)+".mp3"));
      const rename=document.createElement("button");rename.type="button";rename.className="library-button";rename.textContent="Rename";
      rename.addEventListener("click",async()=>{
        const next=prompt("Enter a name for this audio:",row.title);
        if(next===null)return;
        if(!next.trim()){showStatus("Audio name cannot be empty.","error");return;}
        row.title=next.trim().slice(0,80);await store("readwrite",s=>s.put(row));await render();
      });
      const remove=document.createElement("button");remove.type="button";remove.className="library-button danger";remove.textContent="Delete";
      remove.addEventListener("click",async()=>{
        if(!confirm("Delete this MP3 from this device?"))return;
        await store("readwrite",s=>s.delete(row.id));await render();
        showStatus("Audio deleted from your local library.","success");
      });
      actions.append(play,save,rename,remove);item.append(info,actions);host.append(item);
    });
  }
  async function save(blob,text,voice) {
    try {
      const id=crypto.randomUUID?crypto.randomUUID():"audio-"+Date.now()+"-"+Math.random().toString(36).slice(2);
      const row={id,title:"SunoText audio "+new Date().toLocaleString(),blob,voice,
        script:text.slice(0,1500),createdAt:Date.now()};
      await store("readwrite",s=>s.put(row));await render();
      showStatus("MP3 generated and saved in your local audio library.","success");
    } catch(error) {
      console.warn("Could not save MP3 locally",error);
      showStatus("MP3 is ready, but local library storage failed. Download it to keep a copy.","info");
    }
  }
  window.SunoTextAudioLibrary={save};
  render();
})();


// SunoText local audio timeline editor (trim, fades, gain, WAV export).
(() => {
  const $ = id => document.getElementById(id);
  let decoded = null, currentUrl = null, sourceName = "sunotext-audio";
  const importInput=$("audio-import"), exportButton=$("export-edited-audio");
  if(!importInput || !exportButton) return;
  function status(message,type="info"){
    const node=$("status");
    if(node){node.textContent=message;node.className="status "+type;}
  }
  async function loadFile(file){
    const AudioContext=window.AudioContext||window.webkitAudioContext;
    if(!AudioContext) throw new Error("Your browser does not support audio editing.");
    const context=new AudioContext();
    try {
      const bytes=await file.arrayBuffer();
      decoded=await context.decodeAudioData(bytes.slice(0));
      sourceName=file.name||"sunotext-audio";
      $("editor-file-name").textContent=sourceName+" · "+decoded.duration.toFixed(2)+" seconds · "+decoded.numberOfChannels+" channel(s)";
      $("trim-start").value="0";$("trim-end").value=decoded.duration.toFixed(2);
      $("fade-in").value="0";$("fade-out").value="0";$("edit-volume").value="100";
      if(currentUrl)URL.revokeObjectURL(currentUrl);
      currentUrl=URL.createObjectURL(file);$("editor-player").src=currentUrl;
      exportButton.disabled=false;
      status("Audio loaded. Set your trim and fade values, then export WAV.","success");
    } finally {await context.close();}
  }
  importInput.addEventListener("change",async event=>{
    const file=event.target.files && event.target.files[0];if(!file)return;
    try{await loadFile(file);}
    catch(error){decoded=null;exportButton.disabled=true;status("Could not load this audio: "+error.message,"error");}
  });
  exportButton.addEventListener("click",()=>{
    if(!decoded)return;
    try{
      const duration=decoded.duration,rate=decoded.sampleRate;
      const start=Number($("trim-start").value),end=Number($("trim-end").value);
      const fadeIn=Number($("fade-in").value),fadeOut=Number($("fade-out").value),volume=Number($("edit-volume").value);
      if(![start,end,fadeIn,fadeOut,volume].every(Number.isFinite))throw new Error("Enter valid numeric values.");
      if(start<0||end>duration||end<=start)throw new Error("Trim values must be within the audio duration, with end after start.");
      if(fadeIn<0||fadeOut<0||volume<0||volume>200)throw new Error("Fade values must be non-negative and volume must be between 0 and 200%.");
      const frameStart=Math.floor(start*rate),frameEnd=Math.floor(end*rate),frames=frameEnd-frameStart,channels=[];
      if(frames<1)throw new Error("Selected audio segment is too short.");
      for(let channel=0;channel<decoded.numberOfChannels;channel++){
        const input=decoded.getChannelData(channel),output=new Float32Array(frames);
        for(let i=0;i<frames;i++){
          const t=i/rate,remaining=(frames-1-i)/rate;let gain=volume/100;
          if(fadeIn>0&&t<fadeIn)gain*=Math.max(0,t/fadeIn);
          if(fadeOut>0&&remaining<fadeOut)gain*=Math.max(0,remaining/fadeOut);
          output[i]=input[frameStart+i]*gain;
        }
        channels.push(output);
      }
      const wav=makeWav(channels,rate),url=URL.createObjectURL(wav),link=document.createElement("a");
      link.href=url;link.download=cleanName(sourceName.replace(/\.[^.]+$/,""))+"-edited.wav";
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
      status("Edited WAV exported. Your source file remains unchanged.","success");
    }catch(error){status(error.message,"error");}
  });
  function cleanName(name){return String(name).replace(/[^\w-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60)||"sunotext-audio";}
  function makeWav(channels,sampleRate){
    const count=channels[0].length,n=channels.length,dataBytes=count*n*2;
    const buffer=new ArrayBuffer(44+dataBytes),view=new DataView(buffer);
    const write=(offset,text)=>{for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i));};
    write(0,"RIFF");view.setUint32(4,36+dataBytes,true);write(8,"WAVE");
    write(12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);
    view.setUint16(22,n,true);view.setUint32(24,sampleRate,true);view.setUint32(28,sampleRate*n*2,true);
    view.setUint16(32,n*2,true);view.setUint16(34,16,true);write(36,"data");view.setUint32(40,dataBytes,true);
    let offset=44;
    for(let i=0;i<count;i++)for(let c=0;c<n;c++){
      const sample=Math.max(-1,Math.min(1,channels[c][i]));
      view.setInt16(offset,sample<0?sample*32768:sample*32767,true);offset+=2;
    }
    return new Blob([buffer],{type:"audio/wav"});
  }
})();


// SunoText SRT subtitle maker: smart line splitting and configurable timing.
(() => {
 const $=id=>document.getElementById(id),preview=$("subtitle-preview"),download=$("download-srt"),make=$("preview-srt");
 if(!preview||!download||!make)return;let latest="";
 const stamp=seconds=>{const ms=Math.max(0,Math.round(seconds*1000)),h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000),s=Math.floor(ms%60000/1000),r=ms%1000;return [h,m,s].map(v=>String(v).padStart(2,"0")).join(":")+","+String(r).padStart(3,"0");};
 function wrapLine(text,max){const words=text.trim().split(/\s+/),out=[];let line="";words.forEach(word=>{if(word.length>max){if(line){out.push(line);line="";}for(let i=0;i<word.length;i+=max)out.push(word.slice(i,i+max));}else if(!line)line=word;else if((line+" "+word).length<=max)line+=" "+word;else{out.push(line);line=word;}});if(line)out.push(line);return out;}
 function build(){
  const raw=$("script").value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);if(!raw.length)throw Error("Add your script above before creating subtitles.");
  const fixed=Number($("subtitle-line-duration").value),gap=Number($("subtitle-gap").value),offset=Number($("subtitle-offset").value),wpm=Number($("subtitle-wpm").value),max=Number($("subtitle-max-chars").value),mode=$("subtitle-timing-mode").value;
  if(!Number.isFinite(fixed)||fixed<.5||fixed>30)throw Error("Caption duration must be 0.5–30 seconds.");
  if(!Number.isFinite(gap)||gap<0||gap>5||!Number.isFinite(offset)||offset<0)throw Error("Enter a valid gap and start offset.");
  if(!Number.isInteger(max)||max<15||max>100)throw Error("Maximum caption length must be 15–100 characters.");
  if(mode==="reading"&&(!Number.isFinite(wpm)||wpm<60||wpm>300))throw Error("Reading speed must be 60–300 words per minute.");
  const lines=raw.flatMap(line=>wrapLine(line,max));let cursor=offset;
  latest=lines.map((line,i)=>{const duration=mode==="reading"?Math.max(1.2,line.split(/\s+/).length/wpm*60):fixed,start=cursor,end=start+duration;cursor=end+gap;return (i+1)+"\n"+stamp(start)+" --> "+stamp(end)+"\n"+line;}).join("\n\n")+"\n";
  preview.textContent=latest;$("subtitle-summary").textContent=lines.length+" captions · estimated duration "+Math.max(0,cursor-offset-gap).toFixed(1)+" sec";download.disabled=false;
 }
 make.addEventListener("click",()=>{try{build();showStatus("Subtitle preview created. Timing is estimated; check it against your audio.","success");}catch(e){latest="";preview.textContent=e.message;$("subtitle-summary").textContent="Please correct the settings.";download.disabled=true;}});
 ["subtitle-line-duration","subtitle-gap","subtitle-offset","subtitle-wpm","subtitle-max-chars","subtitle-timing-mode","script"].forEach(id=>{const el=$(id);if(el)el.addEventListener("input",()=>{latest="";download.disabled=true;});});
 download.addEventListener("click",()=>{if(!latest)return;const blob=new Blob(["\uFEFF"+latest],{type:"text/plain;charset=utf-8"}),url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="sunotext-subtitles.srt";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);});
})();

// SunoText Reels Voiceover Studio: two-track mixer with fades and normalization.
(() => {
 const $=id=>document.getElementById(id),voiceInput=$("reels-voice-file"),musicInput=$("reels-music-file"),button=$("mix-reels-audio");
 if(!voiceInput||!musicInput||!button)return;let voiceBlob=null,musicBlob=null,previewUrl=null;
 const AC=window.AudioContext||window.webkitAudioContext;
 const status=(msg,type="info")=>{const el=$("status");if(el){el.textContent=msg;el.dataset.type=type;}};
 function label(id,blob,name){$(id).textContent=blob?(name+" · "+(blob.size/1048576).toFixed(2)+" MB"):"No audio selected.";button.disabled=!(voiceBlob&&musicBlob);}
 voiceInput.addEventListener("change",()=>{voiceBlob=voiceInput.files&&voiceInput.files[0]||null;label("reels-voice-name",voiceBlob,voiceBlob&&voiceBlob.name||"Voiceover");});
 musicInput.addEventListener("change",()=>{musicBlob=musicInput.files&&musicInput.files[0]||null;label("reels-music-name",musicBlob,musicBlob&&musicBlob.name||"Music");});
 $("use-latest-voice").addEventListener("click",async()=>{const player=$("audio-player");if(!player||!player.src){status("Generate a voiceover first, or import an audio file.","error");return;}try{const response=await fetch(player.src);if(!response.ok)throw Error("Could not read the latest generated audio.");voiceBlob=await response.blob();label("reels-voice-name",voiceBlob,"Latest generated voice");status("Latest generated voice added.","success");}catch(e){status(e.message,"error");}});
 $("reels-voice-volume").addEventListener("input",e=>$("reels-voice-volume-label").textContent=e.target.value+"%");
 $("reels-music-volume").addEventListener("input",e=>$("reels-music-volume-label").textContent=e.target.value+"%");
 button.addEventListener("click",async()=>{
  if(!voiceBlob||!musicBlob)return;if(!AC){status("Audio mixing is not supported in this browser.","error");return;}
  button.disabled=true;button.textContent="Mixing…";const ctx=new AC();
  try{
   const [v,m]=await Promise.all([voiceBlob.arrayBuffer().then(x=>ctx.decodeAudioData(x.slice(0))),musicBlob.arrayBuffer().then(x=>ctx.decodeAudioData(x.slice(0)))]);
   const rate=Math.max(v.sampleRate,m.sampleRate),duration=v.duration,frames=Math.ceil(duration*rate);
   const vg=Number($("reels-voice-volume").value)/100,mg=Number($("reels-music-volume").value)/100;
   const vi=Number($("reels-voice-fade-in").value),vo=Number($("reels-voice-fade-out").value),mi=Number($("reels-music-fade-in").value),mo=Number($("reels-music-fade").value),offset=Number($("reels-music-offset").value);
   if(![vg,mg,vi,vo,mi,mo,offset].every(Number.isFinite)||vg<0||vg>2||mg<0||mg>1||vi<0||vi>30||vo<0||vo>30||mi<0||mi>60||mo<0||mo>60||offset<0)throw Error("Check volume, fade and offset values.");
   const out=[new Float32Array(frames),new Float32Array(frames)],vc=[v.getChannelData(0),v.getChannelData(Math.min(1,v.numberOfChannels-1))],mc=[m.getChannelData(0),m.getChannelData(Math.min(1,m.numberOfChannels-1))];
   const sample=(data,t,sr)=>{const p=t*sr,lo=Math.floor(p),hi=Math.min(data.length-1,lo+1);if(lo<0||lo>=data.length)return 0;const f=p-lo;return data[lo]*(1-f)+data[hi]*f;};
   for(let i=0;i<frames;i++){const t=i/rate,vf=(vi?Math.min(1,t/vi):1)*(vo?Math.min(1,Math.max(0,(duration-t)/vo)):1),mt=(t+offset)%m.duration,mf=(mi?Math.min(1,t/mi):1)*(mo?Math.min(1,Math.max(0,(duration-t)/mo)):1);for(let ch=0;ch<2;ch++)out[ch][i]=sample(vc[ch],t,v.sampleRate)*vg*vf+sample(mc[ch],mt,m.sampleRate)*mg*mf;}
   if($("reels-normalize").checked){let peak=0;for(let ch=0;ch<2;ch++)for(let i=0;i<frames;i++)peak=Math.max(peak,Math.abs(out[ch][i]));if(peak>0){const scale=.95/peak;for(let ch=0;ch<2;ch++)for(let i=0;i<frames;i++)out[ch][i]*=scale;}}
   const wav=encodeWav(out,rate),url=URL.createObjectURL(wav),link=document.createElement("a");link.href=url;link.download="sunotext-reels-mix.wav";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
   if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(wav);$("reels-mix-preview").src=previewUrl;status("Reels mix exported as WAV. Preview it before publishing.","success");
  }catch(e){status("Could not mix audio: "+e.message,"error");}
  finally{await ctx.close();button.disabled=!(voiceBlob&&musicBlob);button.textContent="Mix and export WAV";}
 });
 function encodeWav(channels,sr){const frames=channels[0].length,n=channels.length,bytes=frames*n*2,buffer=new ArrayBuffer(44+bytes),view=new DataView(buffer),write=(o,s)=>{for(let i=0;i<s.length;i++)view.setUint8(o+i,s.charCodeAt(i));};write(0,"RIFF");view.setUint32(4,36+bytes,true);write(8,"WAVE");write(12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,n,true);view.setUint32(24,sr,true);view.setUint32(28,sr*n*2,true);view.setUint16(32,n*2,true);view.setUint16(34,16,true);write(36,"data");view.setUint32(40,bytes,true);let o=44;for(let i=0;i<frames;i++)for(let ch=0;ch<n;ch++){const x=Math.max(-1,Math.min(1,channels[ch][i]));view.setInt16(o,x<0?x*32768:x*32767,true);o+=2;}return new Blob([buffer],{type:"audio/wav"});}
})();

// SunoText Multi-Voice Dialogue Studio — resilient browser-side WAV assembly.
(() => {
 const $=id=>document.getElementById(id),script=$("dialogue-script"),voiceA=$("dialogue-voice-a"),voiceB=$("dialogue-voice-b"),button=$("dialogue-generate");
 if(!script||!voiceA||!voiceB||!button)return;
 const progress=$("dialogue-progress"),preview=$("dialogue-preview");
 let busy=false,lastUrl=null,voicesReady=false;
 const setProgress=message=>{progress.textContent=message;};
 function parseDialogue(){
  const lines=script.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(!lines.length)throw Error("Write your dialogue first.");
  if(lines.length>6)throw Error("Please use 6 turns or fewer per export.");
  const turns=lines.map((line,index)=>{
   const match=line.match(/^([AB])\s*:\s*(.+)$/i);
   if(!match)throw Error("Line "+(index+1)+" must start with A: or B: followed by dialogue.");
   return {speaker:match[1].toUpperCase(),text:match[2].trim()};
  });
  if(turns.reduce((n,t)=>n+t.text.length,0)>2200)throw Error("Keep the total spoken text under 2,200 characters.");
  return turns;
 }
 function refresh(){
  $("dialogue-count").textContent=script.value.length+" / 2,500 characters";
  button.disabled=busy;
 }
 script.addEventListener("input",refresh);
 voiceA.addEventListener("change",refresh);
 voiceB.addEventListener("change",refresh);
 async function loadSpeakerVoices(){
  try{
   setProgress("Loading neural speaker voices…");
   const response=await fetch("/api/edge-voices",{cache:"no-store"});
   if(!response.ok)throw Error("Voice service returned HTTP "+response.status+".");
   const data=await response.json(),voices=Array.isArray(data.voices)?data.voices:[];
   if(!voices.length)throw Error("No supported neural voices are available right now.");
   [voiceA,voiceB].forEach((select,index)=>{
    select.replaceChildren();
    voices.forEach(v=>{const option=document.createElement("option");option.value=v.voice_id;option.textContent=(v.name||v.voice_id)+" · "+(v.locale||"");select.appendChild(option);});
    select.selectedIndex=Math.min(index,voices.length-1);
   });
   voicesReady=true;
   setProgress(voices.length+" neural voices ready. Add A: and B: lines, then generate.");
  }catch(error){
   voicesReady=false;
   voiceA.innerHTML='<option value="">Voice list unavailable</option>';
   voiceB.innerHTML='<option value="">Voice list unavailable</option>';
   setProgress("Voice list error: "+error.message+" Refresh to retry.");
  }
  refresh();
 }
 function wavBlob(channels,sampleRate){
  const frames=channels[0].length,n=channels.length,bytes=frames*n*2,buffer=new ArrayBuffer(44+bytes),view=new DataView(buffer);
  const write=(offset,value)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
  write(0,"RIFF");view.setUint32(4,36+bytes,true);write(8,"WAVE");write(12,"fmt ");view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,n,true);view.setUint32(24,sampleRate,true);view.setUint32(28,sampleRate*n*2,true);view.setUint16(32,n*2,true);view.setUint16(34,16,true);write(36,"data");view.setUint32(40,bytes,true);
  let offset=44;
  for(let i=0;i<frames;i++)for(let ch=0;ch<n;ch++){const x=Math.max(-1,Math.min(1,channels[ch][i]));view.setInt16(offset,x<0?x*32768:x*32767,true);offset+=2;}
  return new Blob([buffer],{type:"audio/wav"});
 }
 button.addEventListener("click",async()=>{
  if(busy)return;
  let turns,context=null;
  try{
   if(!voicesReady||!voiceA.value||!voiceB.value)throw Error("Speaker voices are still loading or unavailable. Wait for the voice-ready message and retry.");
   turns=parseDialogue();
   const AudioContextClass=window.AudioContext||window.webkitAudioContext;
   if(!AudioContextClass)throw Error("This browser does not support WAV assembly. Open SunoText in the latest Chrome.");
   const pause=Number($("dialogue-pause").value);
   if(!Number.isFinite(pause)||pause<0||pause>3000)throw Error("Pause must be between 0 and 3,000 milliseconds.");
   busy=true;refresh();button.textContent="Generating conversation…";
   context=new AudioContextClass();
   const generated=[];
   for(let i=0;i<turns.length;i++){
    const turn=turns[i],voice=turn.speaker==="A"?voiceA.value:voiceB.value;
    setProgress("Generating turn "+(i+1)+" of "+turns.length+" · Speaker "+turn.speaker+"…");
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
    let response;
    try{
     response=await fetch("/api/generate-free",{method:"POST",headers:{"Content-Type":"application/json"},signal:controller.signal,body:JSON.stringify({text:turn.text,voice_id:voice,preset:"natural",language:"Other / multilingual",speed:1,pitch_hz:0,volume:100,emotion:"neutral",intensity:50})});
    }catch(networkError){
     if(networkError.name==="AbortError")throw Error("Turn "+(i+1)+" timed out. Try fewer or shorter lines.");
     throw Error("Could not connect while generating turn "+(i+1)+". Check your connection and retry.");
    }finally{clearTimeout(timer);}
    if(!response.ok)throw Error("Turn "+(i+1)+" failed: "+await readError(response));
    const audioBlob=await response.blob();
    if(!audioBlob.size)throw Error("Turn "+(i+1)+" returned an empty audio file.");
    try{generated.push(await context.decodeAudioData(await audioBlob.arrayBuffer()));}
    catch(_){throw Error("Your browser could not decode the generated MP3 on turn "+(i+1)+". Try the latest Chrome or another voice.");}
   }
   setProgress("Combining dialogue into WAV…");
   const rate=Math.max(...generated.map(a=>a.sampleRate)),gap=Math.round(rate*pause/1000);
   const totalFrames=generated.reduce((n,a)=>n+Math.ceil(a.duration*rate),0)+gap*(generated.length-1);
   const output=[new Float32Array(totalFrames),new Float32Array(totalFrames)];let cursor=0;
   generated.forEach(audio=>{
    const length=Math.ceil(audio.duration*rate),channels=[audio.getChannelData(0),audio.getChannelData(Math.min(1,audio.numberOfChannels-1))];
    for(let i=0;i<length;i++){const pos=i*audio.sampleRate/rate,lo=Math.floor(pos),hi=Math.min(channels[0].length-1,lo+1),fraction=pos-lo;for(let ch=0;ch<2;ch++)output[ch][cursor+i]=channels[ch][lo]*(1-fraction)+channels[ch][hi]*fraction;}
    cursor+=length+gap;
   });
   let peak=0;for(let ch=0;ch<2;ch++)for(let i=0;i<totalFrames;i++)peak=Math.max(peak,Math.abs(output[ch][i]));
   if(peak>0){const gain=Math.min(1,.95/peak);for(let ch=0;ch<2;ch++)for(let i=0;i<totalFrames;i++)output[ch][i]*=gain;}
   const wav=wavBlob(output,rate);if(lastUrl)URL.revokeObjectURL(lastUrl);
   lastUrl=URL.createObjectURL(wav);preview.src=lastUrl;preview.load();
   const link=document.createElement("a");link.href=lastUrl;link.download="sunotext-multi-voice-dialogue.wav";document.body.appendChild(link);link.click();link.remove();
   setProgress("Success! "+turns.length+" turns combined. Preview or save your WAV file.");
  }catch(error){setProgress("Generation failed: "+(error.message||"Unknown error"));}
  finally{if(context){try{await context.close();}catch(_){}}busy=false;button.textContent="Generate dialogue WAV";refresh();}
 });
 loadSpeakerVoices();
})();

// Make frontend failures visible in the studio status area.
window.addEventListener("unhandledrejection", event => {
  const reason = event && event.reason;
  if (reason) showStatus("Studio error: " + (reason.message || String(reason)), "error");
});


// AI Shayari & Script Writer — calls the server-side OpenRouter integration.
(() => {
 const $=id=>document.getElementById(id),button=$("writer-generate");
 if(!button)return;
 const status=$("writer-status"),output=$("writer-output");
 const ideaBox=$("writer-ideas"),topicInput=$("writer-topic");
 const ideas=[
  "A first love that remains unforgettable even after many years",
  "A person hiding their pain behind a smile",
  "Self-respect, confidence and never begging anyone to stay",
  "A mother’s silent sacrifices and unconditional love",
  "A late-night conversation with someone you miss",
  "Turning failure into courage and building a better future",
  "A friend who slowly becomes a stranger",
  "The feeling of starting life again after heartbreak",
  "A dream that feels impossible but is worth chasing",
  "The beauty of a simple moment with someone special"
 ];
 function useIdea(idea){
  topicInput.value=idea;
  topicInput.dispatchEvent(new Event("input",{bubbles:true}));
  topicInput.focus();
  setStatus("Idea added. Choose your style and generate a draft.","success");
 }
 if(ideaBox)ideaBox.addEventListener("click",event=>{
  const chip=event.target.closest("[data-idea]");
  if(chip)useIdea(chip.dataset.idea);
 });
 const surprise=$("writer-random-idea");
 if(surprise)surprise.addEventListener("click",()=>{
  const current=topicInput.value.trim();
  const choices=ideas.filter(idea=>idea!==current);
  useIdea(choices[Math.floor(Math.random()*choices.length)]);
 });
 const setStatus=(message,type="info")=>{status.textContent=message;status.dataset.type=type;};
 async function checkProvider(){
  try{
   const response=await fetch("/api/writer-status",{cache:"no-store"});
   const data=await response.json();
   setStatus(data.configured?"AI writer is ready. Choose a format, language and mood.":"AI writer is not connected yet. Add OPENROUTER_API_KEY in Render Environment settings, then redeploy.","info");
  }catch(_){setStatus("Could not check AI provider status. Refresh and try again.","error");}
 }
 async function runWriterAction(action, label){
  const topic=topicInput.value.trim();
  const source=output.value.trim();
  if(action!=="generate"&&!source){setStatus("Create or enter a draft first so I can edit it.","error");output.focus();return;}
  if(action==="generate"&&!topic){setStatus("Please enter an idea or topic first.","error");topicInput.focus();return;}
  const controls=[button,$("writer-variants"),$("writer-improve"),$("writer-rhyme"),$("writer-hooks")].filter(Boolean);
  controls.forEach(el=>el.disabled=true);
  const originalLabel=button.textContent;
  if(action==="generate")button.textContent="Writing…";
  setStatus(label+"… Please wait.");
  try{
   const response=await fetch("/api/write",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    content_type:$("writer-type").value,language:$("writer-language").value,mood:$("writer-mood").value,
    length:$("writer-length").value,topic:topic||source.slice(0,500),action,source_text:source
   })});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.detail||"Writing request failed ("+response.status+").");
   if(!data.text||!data.text.trim())throw Error("The AI provider returned an empty draft. Try again.");
   output.value=data.text.trim();output.dispatchEvent(new Event("input"));
   setStatus(label+" complete. Review and edit the result before publishing.","success");
  }catch(error){setStatus(error.message||"Could not complete the writing request. Please try again.","error");}
  finally{controls.forEach(el=>el.disabled=false);button.textContent=originalLabel;}
 }
 button.addEventListener("click",()=>runWriterAction("generate","Creating your draft"));
 $("writer-variants").addEventListener("click",()=>runWriterAction("variants","Creating three versions"));
 $("writer-improve").addEventListener("click",()=>runWriterAction("improve","Improving your writing"));
 $("writer-rhyme").addEventListener("click",()=>runWriterAction("rhyme","Polishing rhythm and rhymes"));
 $("writer-hooks").addEventListener("click",()=>runWriterAction("hooks","Creating Reel hooks"));
 $("writer-clear").addEventListener("click",()=>{ $("writer-topic").value="";output.value="";setStatus("Cleared. Enter a new idea when you're ready.");});
 $("writer-to-studio").addEventListener("click",()=>{
  const text=output.value.trim();if(!text){setStatus("Generate or enter a draft first.","error");return;}
  scriptBox.value=text.slice(0,1500);scriptBox.dispatchEvent(new Event("input"));
  scriptBox.scrollIntoView({behavior:"smooth",block:"center"});scriptBox.focus();
  setStatus("Draft copied into Voice Studio. The studio limit is 1,500 characters.","success");
 });
 $("writer-copy").addEventListener("click",async()=>{
  if(!output.value.trim()){setStatus("There is no draft to copy yet.","error");return;}
  try{await navigator.clipboard.writeText(output.value);setStatus("Draft copied to clipboard.","success");}
  catch(_){output.focus();output.select();setStatus("Select the text and use Copy on your device.","info");}
 });
 checkProvider();
})();
