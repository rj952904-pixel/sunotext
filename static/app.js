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
  if (!voiceSelect.value) {
    showStatus("Choose an available AI voice before generating.", "error");
    return;
  }

  isGenerating = true;
  generateBtn.disabled = true;
  generateBtn.innerHTML = '<span class="spinner"></span> Creating your audio…';
  showStatus("Your voice is being generated. This can take a few moments.", "info");
  result.classList.add("hidden");

  try {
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

loadVoices();
