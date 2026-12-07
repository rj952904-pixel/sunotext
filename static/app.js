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
  const selectedName = voiceSelect.value;
  const selectedVoice = voices.find(v => v.name === selectedName);
  const matchingVoice = voices.find(v => v.lang.toLowerCase().startsWith(wantedLang.slice(0,2).toLowerCase()));
  const voice = selectedVoice && selectedVoice.lang.toLowerCase().startsWith(wantedLang.slice(0,2).toLowerCase())
    ? selectedVoice : matchingVoice;
  const controls = getTuning();
  const presetRate = selectedPreset === "storytelling" ? 0.92 : selectedPreset === "calm" ? 0.88 : 1;
  const presetPitch = selectedPreset === "romantic" ? 1.08 : 1;
  const lineMode = document.getElementById("line-mode").checked;
  const pauseMs = Number(document.getElementById("line-pause").value);
  const chunks = lineMode ? text.split(/[\\r\\n]+/).map(line => line.trim()).filter(Boolean) : [text.trim()];
  synth.cancel();
  synth.resume();
  await new Promise(resolve => setTimeout(resolve, 120));
  for (let i = 0; i < chunks.length; i++) {
    await new Promise((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(chunks[i]);
      if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
      else { utterance.lang = wantedLang; }
      utterance.rate = Math.min(2, Math.max(0.1, presetRate * controls.speed));
      utterance.pitch = Math.min(2, Math.max(0.1, presetPitch * (1 + controls.pitch / 100)));
      utterance.volume = controls.volume / 100;
      utterance.onstart = () => {
        if (i === 0) showStatus(preview ? "Playing device voice preview…" : "Narrating line by line…", "success");
      };
      utterance.onend = resolve;
      utterance.onerror = event => {
        const reason = event.error || "unknown";
        const hint = reason === "synthesis-failed" || reason === "voice-unavailable"
          ? " Install or update Speech Services by Google in Android Settings, then try again."
          : "";
        reject(new Error("Device speech error: " + reason + "." + hint));
      };
      try { synth.speak(utterance); }
      catch (_) { reject(new Error("Could not start device speech. Try opening SunoText in Chrome.")); }
    });
    if (i < chunks.length - 1 && pauseMs > 0) await new Promise(resolve => setTimeout(resolve, pauseMs));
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
      body:JSON.stringify({text:"Hello! This is a preview of your selected voice.", voice_id:voiceSelect.value, preset:"natural", speed:getTuning().speed, pitch_hz:getTuning().pitch, volume:getTuning().volume})});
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
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        text,
        voice_id: voiceSelect.value,
        preset: selectedPreset,
        language: document.getElementById("language").value,
        speed: getTuning().speed,
        pitch_hz: getTuning().pitch,
        volume: getTuning().volume
      })
    });
    if (!response.ok) throw new Error(await readError(response));

    const blob = await response.blob();
    if (!blob.size) throw new Error("The provider returned an empty audio file. Please try again.");
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(blob);
    player.src = audioUrl;
    downloadBtn.href = audioUrl;
    result.classList.remove("hidden");
    showStatus("Your audio is ready. Listen or download your MP3.", "success");
    result.scrollIntoView({behavior: "smooth", block: "nearest"});
  } catch (error) {
    showStatus(error.message, "error");
  } finally {
    isGenerating = false;
    generateBtn.disabled = false;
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
