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
  const voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
  select.innerHTML = "";
  voices.forEach(voice => {
    const option = document.createElement("option");
    option.value = voice.name;
    option.textContent = voice.name + " · " + voice.lang;
    select.appendChild(option);
  });
  select.disabled = !voices.length;
  document.getElementById("voice-hint").textContent = voices.length
    ? voices.length + " free device voices available"
    : "No device voices found. Check your phone's text-to-speech settings.";
  document.getElementById("preview-voice").disabled = !voices.length;
}
function speakWithDevice(text, preview) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    throw new Error("This browser does not support device speech. Try Chrome.");
  }
  const voices = window.speechSynthesis.getVoices();
  const voice = voices.find(v => v.name === voiceSelect.value);
  const utterance = new SpeechSynthesisUtterance(text);
  if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
  const language = document.getElementById("language").value;
  const languageMap = {"English":"en-US","Hindi":"hi-IN","Marathi":"mr-IN","Spanish":"es-ES","French":"fr-FR","German":"de-DE"};
  if (!voice && languageMap[language]) utterance.lang = languageMap[language];
  utterance.rate = selectedPreset === "storytelling" ? 0.92 : selectedPreset === "calm" ? 0.88 : 1;
  utterance.pitch = selectedPreset === "romantic" ? 1.08 : 1;
  utterance.onstart = () => showStatus(preview ? "Playing device voice preview…" : "Speaking with your free device voice…", "success");
  utterance.onend = () => showStatus(preview ? "Preview finished." : "Speech finished. Device mode plays audio but cannot download an MP3.", "success");
  utterance.onerror = e => showStatus("Device speech error: " + e.error, "error");
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}
document.getElementById("provider").addEventListener("change", () => {
  if (document.getElementById("provider").value === "browser") loadBrowserVoices();
  else loadVoices();
});
document.getElementById("preview-voice").addEventListener("click", () => {
  if (document.getElementById("provider").value === "browser") {
    try { speakWithDevice("Hello! This is a preview of your selected voice.", true); }
    catch (e) { showStatus(e.message, "error"); }
  }
});
if (window.speechSynthesis) {
  loadBrowserVoices();
  window.speechSynthesis.addEventListener("voiceschanged", loadBrowserVoices);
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
    if (browserMode) {
      speakWithDevice(text, false);
      result.querySelector(".section-kicker").textContent = "FREE DEVICE SPEECH";
      result.querySelector("h3").textContent = "Your speech is playing";
      player.classList.add("hidden");
      downloadBtn.classList.add("hidden");
      result.classList.remove("hidden");
      result.scrollIntoView({behavior: "smooth", block: "nearest"});
      return;
    }
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({
        text,
        voice_id: voiceSelect.value,
        preset: selectedPreset,
        language: document.getElementById("language").value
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
else loadVoices();
