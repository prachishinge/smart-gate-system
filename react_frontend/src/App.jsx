import React, { useState, useEffect, useRef } from 'react';

export default function App() {
  const [scenario, setScenario] = useState('compliant');
  const [language, setLanguage] = useState('en');
  const [zone, setZone] = useState('zone_a');
  const [zonesList, setZonesList] = useState([]);
  const [screeningData, setScreeningData] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isCctvLive, setIsCctvLive] = useState(false);
  const [alarmActive, setAlarmActive] = useState(false);
  const [alarmEnabled, setAlarmEnabled] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);

  const audioCtxRef = useRef(null);

  // Load Initial Zones & Logs
  useEffect(() => {
    fetch('/api/zones')
      .then(r => r.json())
      .then(d => {
        if (d.zones) setZonesList(d.zones);
        if (d.active_zone) setZone(d.active_zone);
      })
      .catch(console.error);

    loadLogs();
  }, []);

  const loadLogs = () => {
    fetch('/api/logs?limit=6')
      .then(r => r.json())
      .then(d => { if (d.logs) setAuditLogs(d.logs); })
      .catch(console.error);
  };

  // Web Audio Alarm Siren
  const triggerSiren = (durationMs = 2800) => {
    if (!alarmEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const now = ctx.currentTime;

      // Frequency Modulation (850Hz to 520Hz)
      osc.frequency.setValueAtTime(850, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.35);
      osc.frequency.exponentialRampToValueAtTime(850, now + 0.70);
      osc.frequency.exponentialRampToValueAtTime(520, now + 1.05);
      osc.frequency.exponentialRampToValueAtTime(850, now + 1.40);
      osc.frequency.exponentialRampToValueAtTime(520, now + 1.75);

      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + (durationMs / 1000));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (durationMs / 1000));
    } catch (e) {
      console.warn('Audio siren warning:', e);
    }
  };

  const playSuccessChime = () => {
    if (!alarmEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const now = ctx.currentTime;
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.setValueAtTime(659.25, now + 0.15); // E5
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.6);
    } catch (e) {}
  };

  // Run AI Worker Screening
  const handleScan = async () => {
    setIsScanning(true);
    try {
      const res = await fetch('/api/screen/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenario })
      });
      const data = await res.json();
      setScreeningData(data);
      loadLogs();

      if (data.compliance.gate_decision === 'ACCESS_APPROVED') {
        setAlarmActive(false);
        playSuccessChime();
      } else {
        setAlarmActive(true);
        triggerSiren(3000);
      }

      // Voice alert
      speakAlert(data.compliance.voice_alerts);
    } catch (err) {
      console.error(err);
    } finally {
      setIsScanning(false);
    }
  };

  const DEFAULT_WELCOME = {
    en: "SmartGate vision active. Approach checkpoint for entry authorization.",
    hi: "स्मार्टगेट विजन सक्रिय है। सत्यापन के लिए गेट के पास आएं।",
    mr: "स्मार्टगेट व्हिजन सक्रिय आहे. पडताळणीसाठी प्रवेशद्वाराजवळ या."
  };

  const speakAlert = (voiceAlerts, targetLang = language) => {
    if (!('speechSynthesis' in window)) return;
    const alerts = voiceAlerts || screeningData?.compliance?.voice_alerts || DEFAULT_WELCOME;
    const msg = alerts[targetLang] || DEFAULT_WELCOME[targetLang];
    if (!msg) return;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(msg);
      const voices = window.speechSynthesis.getVoices() || [];

      if (targetLang === 'hi') {
        utterance.lang = 'hi-IN';
        const hiVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('hi'));
        if (hiVoice) utterance.voice = hiVoice;
      } else if (targetLang === 'mr') {
        const mrVoice = voices.find(v => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith('mr'));
        if (mrVoice) {
          utterance.voice = mrVoice;
          utterance.lang = mrVoice.lang || 'mr-IN';
        } else {
          const hiVoice = voices.find(v => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith('hi')) ||
                          voices.find(v => /kalpana|hemant|hindi|devanagari/i.test(v.name));
          if (hiVoice) {
            utterance.voice = hiVoice;
            utterance.lang = hiVoice.lang || 'hi-IN';
          } else {
            utterance.lang = 'hi-IN';
          }
        }
      } else {
        utterance.lang = 'en-US';
        const enVoice = voices.find(v => v.lang && (v.lang.toLowerCase().startsWith('en-in') || v.lang.toLowerCase().startsWith('en-us')));
        if (enVoice) utterance.voice = enVoice;
      }

      utterance.rate = 0.92;
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn('Speech synthesis error:', e);
    }
  };

  const decision = screeningData?.compliance?.gate_decision || 'STANDBY';
  const ppe = screeningData?.compliance?.ppe_details;

  return (
    <div className="react-kiosk-app">
      {/* Top Header */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 26, background: '#ffffff', border: '1px solid #bae6fd', padding: '6px 10px', borderRadius: 12 }}>🛡️</span>
          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0284c7' }}>
              SmartGate AI
            </h1>
            <p style={{ fontSize: '0.8rem', color: '#64748b' }}>Real-time Helmet & Shoes Safety Vision</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            onClick={() => setAlarmEnabled(!alarmEnabled)}
            style={{
              background: '#ffffff',
              border: '1px solid #bae6fd',
              color: alarmEnabled ? '#059669' : '#64748b',
              padding: '7px 12px',
              borderRadius: 20,
              cursor: 'pointer',
              fontSize: '0.82rem',
              fontWeight: 600
            }}
          >
            {alarmEnabled ? '🔔 Siren: ON' : '🔕 Siren: OFF'}
          </button>

          <select
            value={zone}
            onChange={(e) => {
              setZone(e.target.value);
              fetch('/api/zone/select', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ zone_id: e.target.value })
              });
            }}
            style={{
              background: '#ffffff',
              border: '1px solid #bae6fd',
              color: '#0f172a',
              padding: '7px 12px',
              borderRadius: 20,
              fontSize: '0.82rem',
              fontWeight: 600
            }}
          >
            {zonesList.map(z => (
              <option key={z.id} value={z.id}>{z.name}</option>
            ))}
          </select>

          <select
            value={language}
            onChange={(e) => {
              const newLang = e.target.value;
              setLanguage(newLang);
              speakAlert(null, newLang);
            }}
            style={{
              background: '#ffffff',
              border: '1px solid #bae6fd',
              color: '#0f172a',
              padding: '7px 12px',
              borderRadius: 20,
              fontSize: '0.82rem',
              fontWeight: 600
            }}
          >
            <option value="en">English</option>
            <option value="hi">हिंदी (Hindi)</option>
            <option value="mr">मराठी (Marathi)</option>
          </select>
        </div>
      </header>

      {/* Alarm Banner */}
      {alarmActive && (
        <div style={{
          background: 'linear-gradient(90deg, #be123c, #e11d48, #be123c)',
          color: '#ffffff',
          padding: '12px 18px',
          borderRadius: 12,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 4px 18px rgba(225, 29, 72, 0.35)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700 }}>
            <span>🚨</span>
            <span>SAFETY VIOLATION ALERT: Required Gear Missing! Turnstile Locked!</span>
          </div>
          <button
            onClick={() => setAlarmActive(false)}
            style={{
              background: 'rgba(255,255,255,0.25)',
              color: '#fff',
              border: '1px solid rgba(255,255,255,0.6)',
              padding: '5px 12px',
              borderRadius: 8,
              cursor: 'pointer',
              fontSize: '0.78rem',
              fontWeight: 700
            }}
          >
            Mute Siren ✕
          </button>
        </div>
      )}

      {/* Main Kiosk Card */}
      <div className="kiosk-grid">
        {/* Left: Camera Feed (No Black) */}
        <div style={{
          position: 'relative',
          height: 380,
          background: '#f0f9ff',
          borderRadius: 14,
          overflow: 'hidden',
          border: alarmActive ? '2px solid #e11d48' : '2px solid #bae6fd',
          boxShadow: 'inset 0 2px 8px rgba(2, 132, 199, 0.08)'
        }}>
          <span style={{
            position: 'absolute',
            top: 12,
            left: 12,
            background: '#ffffff',
            padding: '5px 12px',
            borderRadius: 8,
            fontSize: '0.74rem',
            color: '#0284c7',
            fontWeight: 700,
            border: '1px solid #bae6fd',
            boxShadow: '0 2px 6px rgba(2,132,199,0.1)'
          }}>
            {isCctvLive ? 'LIVE RTSP/CCTV FEED' : 'GATE CAM #01 • READY'}
          </span>

          <img
            src={isCctvLive ? '/api/video_feed' : (screeningData?.image_data || '')}
            alt="CCTV Gate Stream"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onError={(e) => {
              e.target.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="640" height="380" viewBox="0 0 640 380"><rect width="640" height="380" fill="%23f0f9ff"/><circle cx="320" cy="170" r="45" fill="%23e0f2fe" stroke="%2338bdf8" stroke-width="2"/><text x="50%" y="65%" dominant-baseline="middle" text-anchor="middle" fill="%230284c7" font-family="sans-serif" font-size="16" font-weight="bold">CLICK SCAN WORKER OR LIVE CCTV</text><text x="50%" y="73%" dominant-baseline="middle" text-anchor="middle" fill="%2364748b" font-family="sans-serif" font-size="12">React 18 + Python Vision Engine</text></svg>';
            }}
          />
        </div>

        {/* Right: Decision Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, justifyContent: 'space-between' }}>
          {/* Status Pill */}
          <div style={{
            padding: 16,
            borderRadius: 14,
            textAlign: 'center',
            border: '1px solid',
            background: decision === 'ACCESS_APPROVED' ? '#ecfdf5' : (decision === 'ACCESS_DENIED' ? '#fff1f2' : '#f0f9ff'),
            borderColor: decision === 'ACCESS_APPROVED' ? '#a7f3d0' : (decision === 'ACCESS_DENIED' ? '#fecdd3' : '#bae6fd'),
            color: decision === 'ACCESS_APPROVED' ? '#059669' : (decision === 'ACCESS_DENIED' ? '#e11d48' : '#0284c7')
          }}>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800 }}>
              {decision === 'ACCESS_APPROVED' ? 'ACCESS GRANTED' : (decision === 'ACCESS_DENIED' ? 'ACCESS DENIED' : 'GATE READY')}
            </h2>
            <p style={{ fontSize: '0.82rem', fontWeight: 600, opacity: 0.9 }}>
              {decision === 'ACCESS_APPROVED' ? 'Helmet & Shoes Verified • Turnstile Open' : (decision === 'ACCESS_DENIED' ? 'Required gear missing • Gate Locked' : 'Awaiting worker approach')}
            </p>
          </div>

          {/* Worker Info */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            background: '#f0f9ff',
            padding: '10px 14px',
            borderRadius: 12,
            border: '1px solid #bae6fd'
          }}>
            <span style={{ fontSize: 24, background: '#ffffff', border: '1px solid #bae6fd', padding: 6, borderRadius: 10 }}>👷</span>
            <div>
              <h4 style={{ fontSize: '0.94rem', fontWeight: 700, color: '#0f172a' }}>
                {screeningData?.worker?.name || 'Worker Awaiting Scan'}
              </h4>
              <p style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 500 }}>
                {screeningData ? `${screeningData.worker.code} • ${screeningData.worker.dept}` : 'ID: --- • Sector: ---'}
              </p>
            </div>
          </div>

          {/* The 2 PPE Items */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '11px 14px',
              background: '#ffffff',
              borderRadius: 12,
              border: '1px solid #e2e8f0'
            }}>
              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>⛑️ Safety Helmet</span>
              <span style={{
                fontSize: '0.75rem',
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: 6,
                background: ppe?.helmet?.detected ? '#ecfdf5' : '#fff1f2',
                border: ppe?.helmet?.detected ? '1px solid #a7f3d0' : '1px solid #fecdd3',
                color: ppe?.helmet?.detected ? '#059669' : '#e11d48'
              }}>
                {ppe?.helmet?.detected ? 'DETECTED' : (screeningData ? 'MISSING' : 'READY')}
              </span>
            </div>

            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '11px 14px',
              background: '#ffffff',
              borderRadius: 12,
              border: '1px solid #e2e8f0'
            }}>
              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>🥾 Safety Shoes</span>
              <span style={{
                fontSize: '0.75rem',
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: 6,
                background: ppe?.shoes?.detected ? '#ecfdf5' : '#fff1f2',
                border: ppe?.shoes?.detected ? '1px solid #a7f3d0' : '1px solid #fecdd3',
                color: ppe?.shoes?.detected ? '#059669' : '#e11d48'
              }}>
                {ppe?.shoes?.detected ? 'DETECTED' : (screeningData ? 'MISSING' : 'READY')}
              </span>
            </div>
          </div>

          {/* Professional Optical PPE Status Bar */}
          <div style={{
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            color: '#0f172a',
            padding: '12px 16px',
            borderRadius: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{
                width: 9,
                height: 9,
                background: '#10b981',
                borderRadius: '50%',
                display: 'inline-block',
                boxShadow: '0 0 6px rgba(16, 185, 129, 0.7)'
              }}></span>
              <span style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0f172a' }}>
                Optical PPE Screening • Live Inspection Active
              </span>
            </div>
            <span style={{
              fontSize: '0.72rem',
              background: '#e0f2fe',
              color: '#0284c7',
              border: '1px solid #bae6fd',
              padding: '3px 10px',
              borderRadius: 20,
              fontWeight: 700,
              letterSpacing: '0.04em'
            }}>
              SYSTEM ACTIVE
            </span>
          </div>

          {/* Scenario Chips & CCTV Button */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              onClick={() => setScenario('compliant')}
              style={{
                background: scenario === 'compliant' ? '#e0f2fe' : '#ffffff',
                borderColor: scenario === 'compliant' ? '#0284c7' : '#cbd5e1',
                border: '1px solid',
                color: scenario === 'compliant' ? '#0284c7' : '#64748b',
                fontWeight: scenario === 'compliant' ? 700 : 500,
                fontSize: '0.74rem',
                padding: '5px 12px',
                borderRadius: 14,
                cursor: 'pointer'
              }}
            >
              ✅ Test Pass
            </button>

            <button
              onClick={() => setScenario('missing_helmet')}
              style={{
                background: scenario === 'missing_helmet' ? '#e0f2fe' : '#ffffff',
                borderColor: scenario === 'missing_helmet' ? '#0284c7' : '#cbd5e1',
                border: '1px solid',
                color: scenario === 'missing_helmet' ? '#0284c7' : '#64748b',
                fontWeight: scenario === 'missing_helmet' ? 700 : 500,
                fontSize: '0.74rem',
                padding: '5px 12px',
                borderRadius: 14,
                cursor: 'pointer'
              }}
            >
              ❌ No Helmet
            </button>

            <button
              onClick={() => setScenario('missing_shoes')}
              style={{
                background: scenario === 'missing_shoes' ? '#e0f2fe' : '#ffffff',
                borderColor: scenario === 'missing_shoes' ? '#0284c7' : '#cbd5e1',
                border: '1px solid',
                color: scenario === 'missing_shoes' ? '#0284c7' : '#64748b',
                fontWeight: scenario === 'missing_shoes' ? 700 : 500,
                fontSize: '0.74rem',
                padding: '5px 12px',
                borderRadius: 14,
                cursor: 'pointer'
              }}
            >
              ❌ No Shoes
            </button>

            <button
              onClick={() => setIsCctvLive(!isCctvLive)}
              style={{
                background: isCctvLive ? '#fff1f2' : '#ffffff',
                borderColor: isCctvLive ? '#e11d48' : '#38bdf8',
                border: '1px solid',
                color: isCctvLive ? '#e11d48' : '#0284c7',
                fontSize: '0.74rem',
                fontWeight: 600,
                padding: '5px 12px',
                borderRadius: 14,
                cursor: 'pointer'
              }}
            >
              {isCctvLive ? '⏹️ Stop CCTV' : '🔴 Live CCTV Stream'}
            </button>

            <button
              onClick={() => triggerSiren(2500)}
              style={{
                background: '#fff1f2',
                borderColor: '#fecdd3',
                border: '1px solid',
                color: '#e11d48',
                fontSize: '0.74rem',
                fontWeight: 600,
                padding: '5px 12px',
                borderRadius: 14,
                cursor: 'pointer'
              }}
            >
              🚨 Siren Test
            </button>
          </div>
        </div>
      </div>

      {/* History Drawer Toggle */}
      <div
        onClick={() => setShowHistory(!showHistory)}
        style={{ textAlign: 'center', fontSize: '0.84rem', fontWeight: 700, color: '#0284c7', cursor: 'pointer', padding: 8 }}
      >
        {showHistory ? '▲ Hide Recent Entry Logs' : '▼ View Recent Entry Logs'}
      </div>

      {/* History Table */}
      {showHistory && (
        <div style={{ background: '#ffffff', border: '1px solid #bae6fd', borderRadius: 14, padding: 16, boxShadow: '0 10px 30px -5px rgba(2, 132, 199, 0.12)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
            <thead>
              <tr style={{ color: '#0284c7', borderBottom: '2px solid #e0f2fe' }}>
                <th style={{ padding: 10 }}>Time</th>
                <th style={{ padding: 10 }}>Worker Code</th>
                <th style={{ padding: 10 }}>Name</th>
                <th style={{ padding: 10 }}>Helmet</th>
                <th style={{ padding: 10 }}>Shoes</th>
                <th style={{ padding: 10 }}>Gate Verdict</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map(log => (
                <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: 10, color: '#64748b' }}>{log.timestamp.slice(11)}</td>
                  <td style={{ padding: 10, fontWeight: 700, color: '#0f172a' }}>{log.worker_code}</td>
                  <td style={{ padding: 10, color: '#0f172a' }}>{log.worker_name}</td>
                  <td style={{ padding: 10 }}>{log.helmet_detected ? '✅ PASS' : '❌ MISSING'}</td>
                  <td style={{ padding: 10 }}>{log.shoes_detected ? '✅ PASS' : '❌ MISSING'}</td>
                  <td style={{ padding: 10, fontWeight: 700, color: log.gate_decision === 'ACCESS_APPROVED' ? '#059669' : '#e11d48' }}>
                    {log.gate_decision === 'ACCESS_APPROVED' ? 'GRANTED' : 'DENIED'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
