(() => {
  const loginView = document.getElementById('login-view');
  const consoleView = document.getElementById('console-view');
  const loginForm = document.getElementById('login-form');
  const adminKeyInput = document.getElementById('admin-key');
  const loginError = document.getElementById('login-error');
  const shopSelect = document.getElementById('shop-select');
  const shopStats = document.getElementById('shop-stats');
  const testEventBtn = document.getElementById('test-event-btn');
  const feedList = document.getElementById('feed-list');
  const feedEmpty = document.getElementById('feed-empty');
  const statusBadge = document.getElementById('status-badge');

  let eventSource = null;
  let shops = [];

  function setStatus(text, live) {
    statusBadge.textContent = text;
    statusBadge.className = live ? 'badge live' : 'badge muted';
  }

  function formatTime(ms) {
    const d = new Date(ms);
    return d.toTimeString().slice(0, 8);
  }

  function classifyTone(ev) {
    if (ev.kind === 'op') {
      if (ev.status === 'applied') return 'tone-applied';
      if (ev.status === 'duplicate') return 'tone-duplicate';
      return 'tone-rejected';
    }
    if (ev.kind === 'batch') {
      if (ev.rejected > 0) return 'tone-rejected';
      if (ev.replayed || ev.duplicates > 0) return 'tone-duplicate';
      return 'tone-applied';
    }
    if (ev.kind === 'conflict') return 'tone-conflict';
    if (ev.kind === 'checksum') return 'tone-checksum';
    if (ev.kind === 'scenario') {
      if (ev.status === 'pass') return 'tone-applied';
      if (ev.status === 'fail') return 'tone-rejected';
      return 'tone-checksum';
    }
    return '';
  }

  function describeEvent(ev) {
    switch (ev.kind) {
      case 'batch':
        return `Batch from ${ev.deviceName} (${ev.deviceId}): applied=${ev.applied}, dup=${ev.duplicates}, rej=${ev.rejected}${ev.replayed ? ' [REPLAY]' : ''}`;
      case 'op':
        return `Op ${ev.type} [${ev.status}] ${ev.summary}${ev.serverSeq !== null ? ' #' + ev.serverSeq : ''}`;
      case 'pull':
        return `Pull by ${ev.deviceId}: after=${ev.after}, count=${ev.count}`;
      case 'conflict':
        return `Conflict (${ev.conflictKind}): ${ev.summary}`;
      case 'checksum':
        return `Checksum @${ev.atSeq}: ${ev.value.slice(0, 8)}`;
      case 'device':
        return `Device ${ev.event}: ${ev.deviceName} (${ev.deviceId})`;
      case 'clock_skew':
        return `Clock skew on ${ev.deviceId}: ${ev.skewMs} ms`;
      case 'scenario':
        return `Scenario ${ev.scenarioId} [${ev.status}]: ${ev.title} - ${ev.detail}`;
      default:
        return JSON.stringify(ev);
    }
  }

  function prependEvent(ev) {
    feedEmpty.hidden = true;
    const li = document.createElement('li');
    const tone = classifyTone(ev);
    li.className = tone ? `feed-row ${tone}` : 'feed-row';

    const text = document.createElement('span');
    text.textContent = describeEvent(ev);

    const time = document.createElement('span');
    time.className = 'feed-time';
    time.textContent = formatTime(ev.at);

    li.appendChild(text);
    li.appendChild(time);
    feedList.insertBefore(li, feedList.firstChild);
    while (feedList.children.length > 200) {
      feedList.removeChild(feedList.lastChild);
    }
  }

  function connectEvents(code) {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    feedList.innerHTML = '';
    feedEmpty.hidden = false;
    if (!code) {
      setStatus('No shop', false);
      return;
    }
    setStatus(`Connecting (${code})`, false);
    eventSource = new EventSource('/console/events?shop=' + encodeURIComponent(code));
    eventSource.onopen = () => setStatus(`Live: ${code}`, true);
    eventSource.onerror = () => setStatus(`Reconnecting (${code})`, false);
    eventSource.onmessage = (msg) => {
      try {
        prependEvent(JSON.parse(msg.data));
      } catch {
        // Ignore malformed SSE payload
      }
    };
  }

  function updateSelectedShop() {
    const code = shopSelect.value;
    const shop = shops.find((s) => s.code === code);
    shopStats.textContent = shop ? `${shop.name} | ${shop.deviceCount} devices | ${shop.opCount} ops` : '';
    connectEvents(code);
  }

  async function loadShops() {
    const res = await fetch('/console/api/shops');
    if (res.status === 401) {
      loginView.hidden = false;
      consoleView.hidden = true;
      setStatus('Signed out', false);
      return false;
    }
    shops = await res.json();
    loginView.hidden = true;
    consoleView.hidden = false;
    shopSelect.innerHTML = '';
    for (const s of shops) {
      const opt = document.createElement('option');
      opt.value = s.code;
      opt.textContent = `${s.code} - ${s.name}`;
      shopSelect.appendChild(opt);
    }
    updateSelectedShop();
    return true;
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.hidden = true;
    const res = await fetch('/console/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ adminKey: adminKeyInput.value }),
    });
    if (!res.ok) {
      loginError.textContent = 'Invalid admin key';
      loginError.hidden = false;
      return;
    }
    adminKeyInput.value = '';
    await loadShops();
  });

  shopSelect.addEventListener('change', updateSelectedShop);

  testEventBtn.addEventListener('click', async () => {
    const res = await fetch('/console/api/test-event', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ shopCode: shopSelect.value }),
    });
    if (res.status === 404) testEventBtn.hidden = true;
  });

  void loadShops();
})();
