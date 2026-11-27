// Hands-free Voice Commands using the browser Web Speech API (vi-VN + EN keywords).
export function createVoiceControls({ onCommand, onStatus, onStateChange } = {}) {
  const Recognition = typeof window !== 'undefined'
    ? (window.SpeechRecognition || window.webkitSpeechRecognition)
    : null;

  let recognition = null;
  let active = false;
  let lastTrigger = 0;

  const rules = [
    { id: 'ar-glasses', patterns: ['kính ar', 'ar glasses', 'chế độ kính', 'glasses mode'] },
    { id: 'cal-grid', patterns: ['lưới căn', 'calibration', 'grid', 'căn kính'] },
    { id: 'stereo', patterns: ['chia 2 mắt', 'stereo', 'hai mắt', '3d'] },
    { id: 'explode', patterns: ['explode', 'tách', 'bung', 'lắp lại', 'assemble'] },
    { id: 'xray', patterns: ['x-ray', 'xray', 'x ray', 'x quang', 'xuyên thấu'] },
    { id: 'scan', patterns: ['scan', 'quét', 'ai scan'] },
    { id: 'reset-parts', patterns: ['đặt lại linh kiện', 'reset part'] },
    { id: 'reset-view', patterns: ['reset', 'góc nhìn', 'đặt lại góc'] },
    { id: 'library', patterns: ['thư viện', 'library'] },
    { id: 'close', patterns: ['đóng', 'close', 'thoát', 'quay lại'] },
    { id: 'part:Base', patterns: ['chân đế', 'base', 'đế'] },
    { id: 'part:Base1', patterns: ['khớp 0', 'j0', 'waist', 'khớp 1'] },
    { id: 'part:Base2', patterns: ['khớp 1', 'j1', 'shoulder', 'tay đòn chính', 'vai'] },
    { id: 'part:Base3', patterns: ['khớp 2', 'j2', 'elbow', 'khuỷu', 'tay đòn thứ'] },
    { id: 'part:Base4', patterns: ['khớp 3', 'j3', 'wrist', 'cổ tay'] },
  ];

  function matchTranscript(text) {
    const normalized = text.toLowerCase().trim();
    for (const rule of rules) {
      if (rule.patterns.some(p => normalized.includes(p))) return rule.id;
    }
    return null;
  }

  function start() {
    if (!Recognition) {
      onStatus?.('TRÌNH DUYỆT CHƯA HỖ TRỢ GIỌNG NÓI (DÙNG CHROME/EDGE)');
      return false;
    }
    if (active) return true;
    recognition = new Recognition();
    recognition.lang = 'vi-VN';
    recognition.continuous = true;
    recognition.interimResults = false;

    recognition.onresult = event => {
      const result = event.results[event.results.length - 1];
      if (!result?.isFinal) return;
      const transcript = result[0]?.transcript || '';
      const cmd = matchTranscript(transcript);
      const now = performance.now();
      if (cmd && now - lastTrigger > 600) {
        lastTrigger = now;
        onStatus?.(`GIỌNG NÓI: "${transcript.trim()}" → ${cmd.toUpperCase()}`);
        onCommand?.(cmd, transcript.trim());
      } else if (transcript.trim()) {
        onStatus?.(`NGHE THẤY: "${transcript.trim()}"`);
      }
    };

    recognition.onerror = event => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        active = false;
        onStateChange?.(false);
        onStatus?.('CHƯA CẤP QUYỀN MICRO CHO GIỌNG NÓI');
      }
    };

    recognition.onend = () => {
      if (active) {
        try { recognition.start(); } catch { active = false; onStateChange?.(false); }
      }
    };

    try {
      recognition.start();
      active = true;
      onStateChange?.(true);
      onStatus?.('GIỌNG NÓI: ĐANG NGHE (NÓI "EXPLODE", "X-RAY", "SCAN", "RESET"...)');
      return true;
    } catch {
      active = false;
      onStateChange?.(false);
      return false;
    }
  }

  function stop() {
    active = false;
    if (recognition) {
      try { recognition.stop(); } catch {}
      recognition = null;
    }
    onStateChange?.(false);
  }

  function toggle() {
    return active ? (stop(), false) : start();
  }

  return {
    start,
    stop,
    toggle,
    matchTranscript,
    get supported() { return Boolean(Recognition); },
    get active() { return active; },
  };
}
