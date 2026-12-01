/**
 * SmartGate AI - Kiosk Controller
 * Camera Management (Start/Stop), Multi-Color Helmet Vision & Smart Alarm Cooldown
 */

const DEFAULT_WELCOME_MESSAGES = {
  en: "SmartGate vision active. Approach checkpoint for entry authorization.",
  hi: "स्मार्टगेट विजन सक्रिय है। सत्यापन के लिए गेट के पास आएं।",
  mr: "स्मार्टगेट व्हिजन सक्रिय आहे. पडताळणीसाठी प्रवेशद्वाराजवळ या."
};

let selectedScenario = "compliant";
let currentLanguage = "en";
let currentVoiceMessages = { ...DEFAULT_WELCOME_MESSAGES };
let webcamStream = null;
let isCctvStreaming = false;

// Real-Time Auto-Scan & Instant Evaluation
let isAutoScanActive = true;
let isScanningInProgress = false;
let isScreeningLocked = false;
let targetStabilityCount = 0;
let autoScanTimer = null;
let lastAnnouncedStatus = "";
let lastVoiceTime = 0;

let cachedVoices = [];
function updateCachedVoices() {
  if ('speechSynthesis' in window) {
    cachedVoices = window.speechSynthesis.getVoices() || [];
  }
}
updateCachedVoices();
if ('speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = updateCachedVoices;
}

// Alarm Siren Audio System (Web Audio API)
let alarmAudioCtx = null;
let activeAlarmOsc = null;
let activeGainNode = null;
let alarmSoundEnabled = true;
let isAlarmRinging = false;
let lastAlarmTimestamp = 0;
const ALARM_COOLDOWN_MS = 10000; // 10s cooldown to prevent repeated blaring

document.addEventListener("DOMContentLoaded", () => {
  initChips();
  initHistoryToggle();
  fetchZones();
  loadLogs();
  bindCameraControls();
  bindAlarmControls();
  updateVoiceText();

  // Preload speech synthesis voices
  if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.getVoices();
    };
  }
});

// Setup Chip Selectors
function initChips() {
  const chips = document.querySelectorAll(".chip-btn[data-scenario]");
  chips.forEach(chip => {
    chip.addEventListener("click", () => {
      chips.forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      selectedScenario = chip.getAttribute("data-scenario") || "compliant";
    });
  });
}

// Toggle History Drawer
function initHistoryToggle() {
  const link = document.getElementById("toggleHistory");
  const card = document.getElementById("historyCard");
  if (link && card) {
    link.addEventListener("click", () => {
      if (card.style.display === "block") {
        card.style.display = "none";
        link.textContent = "▼ View Recent Entry Logs";
      } else {
        card.style.display = "block";
        link.textContent = "▲ Hide Recent Entry Logs";
        loadLogs();
      }
    });
  }
}

// Bind Camera & Verification Actions
function bindCameraControls() {
  const btnWebcam = document.getElementById("btnToggleWebcamMain");
  const btnCctv = document.getElementById("btnToggleCctvMain");
  const btnScan = document.getElementById("btnScan");
  const zoneSelect = document.getElementById("zoneSelect");
  const langSelect = document.getElementById("voiceLangSelect");
  const btnVoice = document.getElementById("btnVoiceReplay");
  const btnAuto = document.getElementById("btnToggleAutoScan");

  // Real-Time Optical Inspection Toggle
  if (btnAuto) {
    btnAuto.addEventListener("click", () => {
      isAutoScanActive = !isAutoScanActive;
      btnAuto.textContent = isAutoScanActive ? "👁️ Live Inspection: Active" : "⏸️ Inspection: Paused";
      btnAuto.style.color = isAutoScanActive ? "#0284c7" : "#64748b";
      btnAuto.style.borderColor = isAutoScanActive ? "#38bdf8" : "#cbd5e1";
    });
  }

  // Start / Stop Webcam Toggle
  if (btnWebcam) {
    btnWebcam.addEventListener("click", () => {
      if (webcamStream) {
        stopWebcamStream();
      } else {
        startWebcamStream();
      }
    });
  }

  // Toggle CCTV Stream
  if (btnCctv) {
    btnCctv.addEventListener("click", () => {
      toggleCctvStream();
    });
  }

  // Scan & Verify Button (Manual Force Scan)
  if (btnScan) {
    btnScan.addEventListener("click", () => performScan(false));
  }

  // Zone Change
  if (zoneSelect) {
    zoneSelect.addEventListener("change", (e) => switchZone(e.target.value));
  }

  // Audio Language Change (English, Hindi, Marathi)
  if (langSelect) {
    langSelect.addEventListener("change", (e) => {
      currentLanguage = e.target.value;
      updateVoiceText();
      speakAlert(); // Immediately plays audio sample in chosen language for verification
    });
  }

  // Voice Replay
  if (btnVoice) {
    btnVoice.addEventListener("click", speakAlert);
  }
}

// Start Webcam Stream
async function startWebcamStream() {
  const video = document.getElementById("webcamVideo");
  const img = document.getElementById("cameraFeedImg");
  const btn = document.getElementById("btnToggleWebcamMain");
  const badge = document.getElementById("camBadge");
  const overlay = document.getElementById("detectionOverlayCanvas");

  // If CCTV was on, turn it off
  if (isCctvStreaming) toggleCctvStream();

  try {
    webcamStream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    if (video) {
      video.srcObject = webcamStream;
      video.play();
      video.style.display = "block";
    }
    if (img) img.style.display = "none";
    if (overlay) overlay.style.display = "block";

    if (btn) {
      btn.style.background = "#dc2626";
      btn.innerHTML = "<span>🛑 Stop Webcam (Turn Off)</span>";
    }
    if (badge) badge.textContent = "OPTICAL SENSOR ACTIVE • 30 FPS";

    const statusText = document.getElementById("liveScanStatusText");
    if (statusText) statusText.textContent = "Optical PPE Screening • Live Inspection Active";

    // Start Real-Time Auto-Scan Loop immediately
    startAutoScanLoop();

  } catch (err) {
    alert("Unable to access camera: " + err.message);
  }
}

// Stop / Turn Off Webcam Stream
function stopWebcamStream() {
  stopAutoScanLoop();
  targetStabilityCount = 0;
  isScreeningLocked = false;

  if (webcamStream) {
    webcamStream.getTracks().forEach(track => track.stop());
    webcamStream = null;
  }

  const video = document.getElementById("webcamVideo");
  const img = document.getElementById("cameraFeedImg");
  const overlay = document.getElementById("detectionOverlayCanvas");
  const btn = document.getElementById("btnToggleWebcamMain");
  const badge = document.getElementById("camBadge");

  if (video) {
    video.pause();
    video.srcObject = null;
    video.style.display = "none";
  }

  if (overlay) {
    overlay.style.display = "none";
    const ctx = overlay.getContext("2d");
    ctx.clearRect(0, 0, overlay.width, overlay.height);
  }

  if (img) {
    img.style.display = "block";
  }

  if (btn) {
    btn.style.background = "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)";
    btn.innerHTML = "<span>📷 Start Webcam</span>";
  }

  if (badge) badge.textContent = "OPTICAL SENSOR STANDBY";
  const statusText = document.getElementById("liveScanStatusText");
  if (statusText) statusText.textContent = "Optical PPE Screening • Standby Mode";
  stopAlarmSound();
  lastAnnouncedStatus = "";
}

// Real-Time Auto Scan Loop
function startAutoScanLoop() {
  if (autoScanTimer) clearInterval(autoScanTimer);
  // Scan every 1400ms in standby; allows time to properly position phone/subject
  autoScanTimer = setInterval(async () => {
    if (!webcamStream || isScanningInProgress || !isAutoScanActive || isScreeningLocked) return;
    await performScan(true);
  }, 1400);
}

function stopAutoScanLoop() {
  if (autoScanTimer) {
    clearInterval(autoScanTimer);
    autoScanTimer = null;
  }
}

// Toggle CCTV Stream
function toggleCctvStream() {
  const btn = document.getElementById("btnToggleCctvMain");
  const img = document.getElementById("cameraFeedImg");
  const video = document.getElementById("webcamVideo");
  const badge = document.getElementById("camBadge");

  isCctvStreaming = !isCctvStreaming;

  if (isCctvStreaming) {
    if (webcamStream) stopWebcamStream();
    if (img) {
      img.src = "/api/video_feed";
      img.style.display = "block";
    }
    if (video) video.style.display = "none";
    if (btn) {
      btn.textContent = "⏹️ Stop CCTV";
      btn.style.color = "#ef4444";
    }
    if (badge) badge.textContent = "24/7 CCTV STREAM ACTIVE";
  } else {
    if (img) img.src = "";
    if (btn) {
      btn.textContent = "🔴 CCTV Stream";
      btn.style.color = "#0284c7";
    }
    if (badge) badge.textContent = "CAMERA STANDBY";
  }
}

// Scan Action (Verifies real webcam or selected test scenario)
async function performScan(isAuto = false) {
  if (isScanningInProgress) return;
  isScanningInProgress = true;

  const btn = document.getElementById("btnScan");
  if (btn && !isAuto) {
    btn.disabled = true;
    btn.textContent = "Analyzing Real-Time Gear...";
  }

  try {
    let data;

    if (webcamStream) {
      // 1. Capture REAL FRAME from active webcam
      const video = document.getElementById("webcamVideo");
      if (!video || video.readyState < 2) {
        isScanningInProgress = false;
        return;
      }

      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, 640, 480);

      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
      const formData = new FormData();
      formData.append("file", blob, "webcam_snap.jpg");

      const res = await fetch("/api/screen/webcam-frame", {
        method: "POST",
        body: formData
      });
      data = await res.json();
    } else {
      // 2. Scenario screening test
      const res = await fetch("/api/screen/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario: selectedScenario })
      });
      data = await res.json();
    }

    displayScanResult(data, isAuto);
    // Periodically reload logs in background
    if (!isAuto || Math.random() < 0.2) {
      loadLogs();
    }
  } catch (err) {
    console.error("Scan error:", err);
  } finally {
    isScanningInProgress = false;
  }
}

// Draw bounding boxes smoothly on overlay canvas over live video
function drawOverlayBoxes(boxes) {
  const overlay = document.getElementById("detectionOverlayCanvas");
  if (!overlay) return;
  const ctx = overlay.getContext("2d");
  ctx.clearRect(0, 0, overlay.width, overlay.height);

  if (!boxes || !boxes.has_subject) return;

  // Person Box
  if (boxes.person) {
    const [px1, py1, px2, py2] = boxes.person;
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 3;
    ctx.strokeRect(px1, py1, px2 - px1, py2 - py1);
    ctx.fillStyle = "#2563eb";
    ctx.fillRect(px1, Math.max(0, py1 - 22), 185, 22);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText(boxes.person_label || "PERSON DETECTED", px1 + 6, Math.max(15, py1 - 6));
  }

  // Helmet Box
  if (boxes.helmet) {
    const [hx1, hy1, hx2, hy2] = boxes.helmet;
    ctx.strokeStyle = "#16a34a";
    ctx.lineWidth = 3;
    ctx.strokeRect(hx1, hy1, hx2 - hx1, hy2 - hy1);
    ctx.fillStyle = "#16a34a";
    ctx.fillRect(hx1, Math.max(0, hy1 - 22), 180, 22);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText(`${boxes.helmet_type || "HELMET"} ${boxes.helmet_conf || 0.95}`, hx1 + 6, Math.max(15, hy1 - 6));
  } else if (boxes.has_subject) {
    // Red missing helmet indication
    const headBox = boxes.person ? [boxes.person[0] + 20, Math.max(0, boxes.person[1] - 10), boxes.person[2] - 20, boxes.person[1] + 60] : [200, 40, 440, 160];
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 2;
    ctx.strokeRect(headBox[0], headBox[1], headBox[2] - headBox[0], headBox[3] - headBox[1]);
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(headBox[0], Math.max(0, headBox[1] - 22), 170, 22);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText("NO HELMET (MISSING)", headBox[0] + 6, Math.max(15, headBox[1] - 6));
  }

  // Shoes Box
  if (boxes.shoes) {
    const [sx1, sy1, sx2, sy2] = boxes.shoes;
    ctx.strokeStyle = "#16a34a";
    ctx.lineWidth = 3;
    ctx.strokeRect(sx1, sy1, sx2 - sx1, sy2 - sy1);
    ctx.fillStyle = "#16a34a";
    ctx.fillRect(sx1, Math.max(0, sy1 - 22), 175, 22);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText(`SAFETY SHOES ${boxes.shoes_conf || 0.94}`, sx1 + 6, Math.max(15, sy1 - 6));
  }
}

function displayScanResult(data, isAuto = false) {
  const worker = data.worker || {};
  const comp = data.compliance || {};
  const ppe = comp.ppe_details || {};
  const decision = comp.gate_decision || "GATE_READY";
  currentVoiceMessages = comp.voice_alerts || {};

  const img = document.getElementById("cameraFeedImg");
  const video = document.getElementById("webcamVideo");
  const overlay = document.getElementById("detectionOverlayCanvas");
  const pill = document.getElementById("statusPill");
  const title = document.getElementById("statusTitle");
  const desc = document.getElementById("statusDesc");
  const banner = document.getElementById("alarmBanner");
  const camFrame = document.querySelector(".camera-frame");
  const statusText = document.getElementById("liveScanStatusText");
  const subText = document.getElementById("liveScanSubText");

  if (decision === "GATE_READY") {
    targetStabilityCount = 0;
    pill.className = "status-pill status-ready";
    title.textContent = "GATE READY";
    desc.textContent = "Optical Surveillance Active • Awaiting Worker Approach";
    stopAlarmSound();
    if (banner) banner.style.display = "none";
    if (camFrame) camFrame.classList.remove("camera-alarm-pulse");
    updateGearTag("badgeHelmet", { detected: false, ready: true });
    updateGearTag("badgeShoes", { detected: false, ready: true });
    return;
  }

  // --- 2-STEP DEBOUNCE FOR MOBILE PHOTO / WORKER APPROACH ---
  // When an auto-scan spots an incoming target, wait 1 stabilization frame (~1.4s)
  // so the user finishes lifting/positioning their phone steadily before taking the final screening!
  if (isAuto && targetStabilityCount < 1) {
    targetStabilityCount++;
    drawOverlayBoxes(data.boxes);
    if (statusText) statusText.textContent = "🎯 Target Detected • Steady Phone to Scan...";
    if (subText) subText.textContent = "STABILIZING";
    pill.className = "status-pill status-ready";
    title.textContent = "TARGET DETECTED";
    desc.textContent = "🎯 Image in Frame • Steadying for Scan...";
    return;
  }
  targetStabilityCount = 0;

  // --- SUBJECT (WORKER OR PHOTO) DETECTED & EVALUATED ---
  // Lock scanning so this result is held stably for 5 seconds without jumping or flickering!
  isScreeningLocked = true;

  // Freeze the annotated snapshot on screen so the bounding box is clearly visible
  if (img && data.image_data) {
    img.src = data.image_data;
    img.style.display = "block";
    if (video) video.style.display = "none";
    if (overlay) overlay.style.display = "none";
  }

  // Worker Info
  const nameEl = document.getElementById("workerName");
  const metaEl = document.getElementById("workerMeta");
  if (nameEl) nameEl.textContent = worker.name || "Worker Checkpoint";
  if (metaEl) metaEl.textContent = `${worker.code || "SCAN"} • ${worker.dept || "Access Gate"}`;

  // Gear items
  updateGearTag("badgeHelmet", ppe.helmet);
  updateGearTag("badgeShoes", ppe.shoes);

  // Audio & Decision Display
  if (decision === "ACCESS_APPROVED") {
    pill.className = "status-pill status-approved";
    title.textContent = "ACCESS GRANTED";
    desc.textContent = "Safety Helmet & Footwear Verified • Turnstile Open";

    stopAlarmSound();
    if (banner) banner.style.display = "none";
    if (camFrame) camFrame.classList.remove("camera-alarm-pulse");

    playSuccessChime();
    updateVoiceText();
    speakAlert();

    if (statusText) statusText.textContent = "✓ Gate Authorized • Turnstile Open (Holding 5s...)";
    if (subText) subText.textContent = "CLEARANCE HELD";
  } else {
    // ACCESS_DENIED
    pill.className = "status-pill status-denied";
    title.textContent = "ACCESS DENIED";
    const missingStr = (comp.missing_ppe || []).join(" & ").toUpperCase() || "SAFETY GEAR";
    desc.textContent = `Missing required gear (${(comp.missing_ppe || []).join(", ")}) • Gate Locked`;

    triggerViolationAlarm(`🚨 SAFETY VIOLATION: Missing ${missingStr}! Gate Locked!`, 4000);
    updateVoiceText();
    speakAlert();

    if (statusText) statusText.textContent = `✗ Access Denied: Missing ${missingStr} (Holding 5s...)`;
    if (subText) subText.textContent = "SECURITY LOCK";
  }

  // Hold result for 5 seconds, then cleanly unfreeze back to live video
  if (window.screeningHoldTimer) clearTimeout(window.screeningHoldTimer);
  window.screeningHoldTimer = setTimeout(() => {
    isScreeningLocked = false;
    if (webcamStream) {
      if (video) video.style.display = "block";
      if (img) img.style.display = "none";
      if (overlay) overlay.style.display = "block";
      if (statusText) statusText.textContent = "Optical PPE Screening • Live Inspection Active";
      if (subText) subText.textContent = "SYSTEM ACTIVE";

      pill.className = "status-pill status-ready";
      title.textContent = "GATE READY";
      desc.textContent = "Optical Surveillance Active • Awaiting Worker Approach";
      updateGearTag("badgeHelmet", { detected: false, ready: true });
      updateGearTag("badgeShoes", { detected: false, ready: true });
      stopAlarmSound();
    }
  }, 5000);
}

function updateGearTag(badgeId, ppeItem) {
  const badge = document.getElementById(badgeId);
  if (!badge) return;

  if (ppeItem && ppeItem.ready) {
    badge.className = "gear-tag tag-ready";
    badge.textContent = "READY";
  } else if (ppeItem && ppeItem.detected && !ppeItem.uncertain) {
    badge.className = "gear-tag tag-pass";
    badge.textContent = "DETECTED";
  } else {
    badge.className = "gear-tag tag-fail";
    badge.textContent = "MISSING";
  }
}

// Alarm & Siren Controls
function bindAlarmControls() {
  const btnToggle = document.getElementById("btnToggleAlarm");
  if (btnToggle) {
    btnToggle.addEventListener("click", () => {
      alarmSoundEnabled = !alarmSoundEnabled;
      btnToggle.textContent = alarmSoundEnabled ? "🔔 Siren: ON" : "🔕 Siren: OFF";
      btnToggle.style.color = alarmSoundEnabled ? "#10b981" : "#8492a6";
      if (!alarmSoundEnabled) stopAlarmSound();
    });
  }

  const btnSilence = document.getElementById("btnSilenceAlarm");
  if (btnSilence) {
    btnSilence.addEventListener("click", () => {
      stopAlarmSound();
      const banner = document.getElementById("alarmBanner");
      if (banner) banner.style.display = "none";
      const cam = document.querySelector(".camera-frame");
      if (cam) cam.classList.remove("camera-alarm-pulse");
    });
  }

  const btnTestSiren = document.getElementById("btnTestSiren");
  if (btnTestSiren) {
    btnTestSiren.addEventListener("click", () => {
      lastAlarmTimestamp = 0; // Force test
      triggerViolationAlarm("TEST ALARM: Emergency Siren Active!", 3000);
    });
  }
}

// Trigger Emergency Siren with Cooldown
function triggerAlarmSound(durationMs = 2800) {
  if (!alarmSoundEnabled) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!alarmAudioCtx) alarmAudioCtx = new AudioContext();
    if (alarmAudioCtx.state === "suspended") alarmAudioCtx.resume();

    stopAlarmSound();

    const osc = alarmAudioCtx.createOscillator();
    const gain = alarmAudioCtx.createGain();

    osc.type = "sawtooth";
    const now = alarmAudioCtx.currentTime;

    // Siren sweep modulation (850Hz to 520Hz)
    osc.frequency.setValueAtTime(850, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.35);
    osc.frequency.exponentialRampToValueAtTime(850, now + 0.70);
    osc.frequency.exponentialRampToValueAtTime(520, now + 1.05);
    osc.frequency.exponentialRampToValueAtTime(850, now + 1.40);
    osc.frequency.exponentialRampToValueAtTime(520, now + 1.75);
    osc.frequency.exponentialRampToValueAtTime(850, now + 2.10);
    osc.frequency.exponentialRampToValueAtTime(520, now + 2.45);
    osc.frequency.exponentialRampToValueAtTime(850, now + 2.80);

    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + (durationMs / 1000));

    osc.connect(gain);
    gain.connect(alarmAudioCtx.destination);

    osc.start(now);
    osc.stop(now + (durationMs / 1000));

    activeAlarmOsc = osc;
    activeGainNode = gain;
    isAlarmRinging = true;

    setTimeout(() => {
      isAlarmRinging = false;
    }, durationMs);
  } catch (err) {
    console.warn("Alarm warning:", err);
  }
}

function stopAlarmSound() {
  try {
    if (activeAlarmOsc) {
      activeAlarmOsc.stop();
      activeAlarmOsc.disconnect();
      activeAlarmOsc = null;
    }
    isAlarmRinging = false;
  } catch (e) {}
}

function playSuccessChime() {
  if (!alarmSoundEnabled) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!alarmAudioCtx) alarmAudioCtx = new AudioContext();
    if (alarmAudioCtx.state === "suspended") alarmAudioCtx.resume();

    const now = alarmAudioCtx.currentTime;
    const osc = alarmAudioCtx.createOscillator();
    const gain = alarmAudioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(659.25, now + 0.15);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    osc.connect(gain);
    gain.connect(alarmAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.6);
  } catch (e) {}
}

// Visual & Audio Violation Trigger with Cooldown
function triggerViolationAlarm(msg, durationMs = 3000) {
  const banner = document.getElementById("alarmBanner");
  const bannerText = document.getElementById("alarmBannerText");
  const camFrame = document.querySelector(".camera-frame");

  if (banner && bannerText) {
    bannerText.textContent = msg;
    banner.style.display = "flex";
  }

  if (camFrame) {
    camFrame.classList.add("camera-alarm-pulse");
  }

  const now = Date.now();
  if (now - lastAlarmTimestamp > ALARM_COOLDOWN_MS) {
    lastAlarmTimestamp = now;
    triggerAlarmSound(durationMs);
  }

  setTimeout(() => {
    if (camFrame) camFrame.classList.remove("camera-alarm-pulse");
    if (banner) banner.style.display = "none";
  }, durationMs + 2000);
}

// Zones
async function fetchZones() {
  try {
    const res = await fetch("/api/zones");
    if (!res.ok) return;
    const data = await res.json();
    const select = document.getElementById("zoneSelect");
    if (select && data.zones) {
      select.innerHTML = "";
      data.zones.forEach(z => {
        const opt = document.createElement("option");
        opt.value = z.id;
        opt.textContent = z.name;
        if (z.id === data.active_zone) opt.selected = true;
        select.appendChild(opt);
      });
    }
  } catch (e) {
    console.error(e);
  }
}

async function switchZone(zoneId) {
  try {
    await fetch("/api/zone/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ zone_id: zoneId })
    });
  } catch (e) {
    console.error(e);
  }
}

// Voice Alert (English, Hindi, Marathi)
function updateVoiceText() {
  const el = document.getElementById("voiceText");
  const msg = currentVoiceMessages[currentLanguage] || DEFAULT_WELCOME_MESSAGES[currentLanguage] || "SmartGate Active.";
  if (el) el.textContent = `"${msg}"`;
}

function speakAlert() {
  const msg = currentVoiceMessages[currentLanguage] || DEFAULT_WELCOME_MESSAGES[currentLanguage];
  if (!msg || !('speechSynthesis' in window)) return;

  try {
    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    const utterance = new SpeechSynthesisUtterance(msg);
    const voices = (cachedVoices && cachedVoices.length) ? cachedVoices : (window.speechSynthesis.getVoices() || []);

    if (currentLanguage === "mr") {
      // 1. Search for native Marathi voice
      const mrVoice = voices.find(v => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith("mr"));
      if (mrVoice) {
        utterance.voice = mrVoice;
        utterance.lang = mrVoice.lang || "mr-IN";
      } else {
        // 2. Windows lacks native Marathi TTS by default.
        // Both Hindi & Marathi share the exact same Devanagari alphabet.
        // We bind the Hindi Devanagari voice AND set lang = "hi-IN" so Windows TTS pronounces every Marathi word cleanly!
        const hiVoice = voices.find(v => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith("hi")) ||
                        voices.find(v => /kalpana|hemant|hindi|devanagari/i.test(v.name));
        if (hiVoice) {
          utterance.voice = hiVoice;
          utterance.lang = hiVoice.lang || "hi-IN";
        } else {
          utterance.lang = "hi-IN";
        }
      }
    } else if (currentLanguage === "hi") {
      const hiVoice = voices.find(v => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith("hi")) ||
                      voices.find(v => /kalpana|hemant|hindi|devanagari/i.test(v.name));
      if (hiVoice) {
        utterance.voice = hiVoice;
        utterance.lang = hiVoice.lang || "hi-IN";
      } else {
        utterance.lang = "hi-IN";
      }
    } else {
      const enVoice = voices.find(v => v.lang && (v.lang.toLowerCase().startsWith("en-in") || v.lang.toLowerCase().startsWith("en-us"))) ||
                      voices.find(v => /zira|david|mark|google us|english/i.test(v.name));
      if (enVoice) {
        utterance.voice = enVoice;
        utterance.lang = enVoice.lang || "en-US";
      } else {
        utterance.lang = "en-US";
      }
    }

    utterance.rate = 0.90;
    utterance.pitch = 1.0;
    utterance.onerror = (e) => console.warn("TTS error:", e);

    setTimeout(() => {
      window.speechSynthesis.speak(utterance);
    }, 60);

  } catch (err) {
    console.warn("Speech synthesis error:", err);
  }
}

// Mini Logs
async function loadLogs() {
  try {
    const res = await fetch("/api/logs?limit=6");
    if (!res.ok) return;
    const data = await res.json();
    const tbody = document.getElementById("historyTbody");
    if (!tbody) return;

    tbody.innerHTML = "";
    data.logs.forEach(log => {
      const tr = document.createElement("tr");
      const isApproved = log.gate_decision === "ACCESS_APPROVED";
      const statusPill = isApproved
        ? `<span style="color:#10b981; font-weight:700;">GRANTED</span>`
        : `<span style="color:#ef4444; font-weight:700;">DENIED</span>`;

      tr.innerHTML = `
        <td style="color:#8492a6;">${log.timestamp.slice(11)}</td>
        <td><strong>${log.worker_code}</strong></td>
        <td>${log.worker_name}</td>
        <td>${log.helmet_detected ? '✅' : '❌'}</td>
        <td>${log.shoes_detected ? '✅' : '❌'}</td>
        <td>${statusPill}</td>
      `;
      tbody.appendChild(tr);
    });
  } catch (e) {
    console.error(e);
  }
}
