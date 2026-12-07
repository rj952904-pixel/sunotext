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
    document.querySelectorAll(".preset").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    selectedPreset = button.dataset.preset;
  });
});

async function loadVoices() {
  try {
    const response = await fetch("/api/voices");
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Unable to load voices.");
    voiceSelect.innerHTML = "";
    data.voices.forEach(voice => {
      const option = document.createElement("option");
      option.value = voice.voice_id;
      option.textContent = voice.name + (voice.category ? " · " + voice.category : "");
      voiceSelect.appendChild(option);
    });
    voiceSelect.disabled = data.voices.length === 0;
    voiceHint.textContent = data.voices.length ? data.voices.length + " voices available" : "No voices found in your provider account.";
  } catch (error) {
    voiceSelect.innerHTML = '<option value="">Voice list unavailable</option>';
    voiceSelect.disabled = true;
    voiceHint.textContent = error.message;
  }
}

generateBtn.addEventListener("click", async () => {
  const text = scriptBox.value.trim();
  if (!text) {
    statusBox.textContent = "Please enter some text before generating speech.";
    scriptBox.focus();
    return;
  }
  if (!voiceSelect.value) {
    statusBox.textContent = "A voice is not available yet. The speech provider API key must be configured first.";
    return;
  }
  generateBtn.disabled = true;
  generateBtn.innerHTML = '<span>◌</span> Creating your audio…';
  statusBox.textContent = "Your voice is being generated. This may take a few moments.";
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
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || "Speech generation failed. Please try again.");
    }
    const blob = await response.blob();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(blob);
    player.src = audioUrl;
    downloadBtn.href = audioUrl;
    result.classList.remove("hidden");
    statusBox.textContent = "Your audio is ready.";
    result.scrollIntoView({behavior:"smooth", block:"nearest"});
  } catch (error) {
    statusBox.textContent = error.message;
  } finally {
    generateBtn.disabled = false;
    generateBtn.innerHTML = '<span>✦</span> Generate speech <span class="arrow">↗</span>';
  }
});

loadVoices();
