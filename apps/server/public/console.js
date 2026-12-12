(() => {
  const loginView = document.getElementById('login-view');
  const consoleView = document.getElementById('console-view');
  const loginForm = document.getElementById('login-form');
  const adminKeyInput = document.getElementById('admin-key');
  const loginError = document.getElementById('login-error');
  const shopSelect = document.getElementById('shop-select');
  const shopStats = document.getElementById('shop-stats');
  const refreshBtn = document.getElementById('refresh-btn');
  const testEventBtn = document.getElementById('test-event-btn');
  const scenarioSelect = document.getElementById('scenario-select');
  const runScenariosBtn = document.getElementById('run-scenarios-btn');
  const statusBadge = document.getElementById('status-badge');

  const deviceList = document.getElementById('device-list');
  const devicesEmpty = document.getElementById('devices-empty');
  const deviceCountEl = document.getElementById('device-count');

  const filterBar = document.getElementById('filter-bar');
  const feedList = document.getElementById('feed-list');
  const feedEmpty = document.getElementById('feed-empty');

  const checksumValueEl = document.getElementById('checksum-value');
  const checksumSeqEl = document.getElementById('checksum-seq');
  const cntAppliedEl = document.getElementById('cnt-applied');
  const cntDuplicatesEl = document.getElementById('cnt-duplicates');
  const cntRejectedEl = document.getElementById('cnt-rejected');
  const cntConflictsEl = document.getElementById('cnt-conflicts');
  const cntReplaysEl = document.getElementById('cnt-replays');

  const conflictList = document.getElementById('conflict-list');
  const conflictEmpty = document.getElementById('conflict-empty');
  const conflictFeedCountEl = document.getElementById('conflict-feed-count');

  const scenarioStatusEl = document.getElementById('scenario-status');
  const scenarioErrorEl = document.getElementById('scenario-error');
  const scenarioEmptyEl = document.getElementById('scenario-empty');
  const scenarioResultsBody = document.getElementById('scenario-results-body');

  let eventSource = null;
  let shops = [];
  let devices = [];
  let events = [];
  let activeFilter = 'all';
  let summaryBaselineAt = 0;
  let scenarioRunId = null;
  let scenarioRows = new Map();
  let scenarioRunning = false;
  let scenarioExpectedCount = 0;
  let scenarioRunStartedAt = 0;

  const counters = {
    applied: 0,
    duplicates: 0,
    rejected: 0,
    conflicts: 0,
    replays: 0,
  };

  function setStatus(text, live) {
    statusBadge.textContent = text;
    statusBadge.className = live ? 'badge live' : 'badge muted';
  }

  function formatTime(ms) {
    return new Date(ms).toTimeString().slice(0, 8);
  }

  function formatAgo(ms) {
    if (ms === null || ms === undefined) return 'never';
    const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (sec < 60) return `${sec} s ago`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min} m ago`;
    const hr = Math.floor(min / 60);
    return `${hr} h ago`;
  }

  function renderCounters() {
    cntAppliedEl.textContent = String(counters.applied);
    cntDuplicatesEl.textContent = String(counters.duplicates);
    cntRejectedEl.textContent = String(counters.rejected);
    cntConflictsEl.textContent = String(counters.conflicts);
    cntReplaysEl.textContent = String(counters.replays);
  }

  function setChecksum(value, atSeq) {
    const short = value ? value.slice(0, 8) : '--------';
    checksumValueEl.textContent = short;
    checksumValueEl.title = value || '';
    checksumSeqEl.textContent = `@ seq ${atSeq ?? 0}`;
  }

  function renderDevices() {
    deviceList.innerHTML = '';
    deviceCountEl.textContent = String(devices.length);
    devicesEmpty.hidden = devices.length > 0;

    for (const d of devices) {
      const li = document.createElement('li');
      li.className = 'device-row';

      const top = document.createElement('div');
      top.className = 'device-top';

      const name = document.createElement('span');
      name.className = 'device-name';
      name.textContent = d.name;
      top.appendChild(name);

      if (d.revoked_at !== null && d.revoked_at !== undefined) {
        const rev = document.createElement('span');
        rev.className = 'badge revoked';
        rev.textContent = 'Revoked';
        top.appendChild(rev);
      } else if (d.is_simulator) {
        const sim = document.createElement('span');
        sim.className = 'badge sim';
        sim.textContent = 'SIM';
        top.appendChild(sim);
      }

      const meta = document.createElement('div');
      meta.className = 'device-meta';

      const idSpan = document.createElement('span');
      idSpan.textContent = d.id;

      const seenSpan = document.createElement('span');
      seenSpan.textContent = `last seen ${formatAgo(d.last_seen_at)}`;

      meta.appendChild(idSpan);
      meta.appendChild(seenSpan);

      li.appendChild(top);
      li.appendChild(meta);
      deviceList.appendChild(li);
    }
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

  function matchesFilter(ev, filter) {
    if (filter === 'all') return true;
    if (filter === 'applied') {
      return (ev.kind === 'op' && ev.status === 'applied') || (ev.kind === 'batch' && ev.applied > 0);
    }
    if (filter === 'duplicate') {
      return (ev.kind === 'op' && ev.status === 'duplicate') || (ev.kind === 'batch' && (ev.replayed || ev.duplicates > 0));
    }
    if (filter === 'rejected') {
      return (ev.kind === 'op' && ev.status === 'rejected') || (ev.kind === 'batch' && ev.rejected > 0);
    }
    if (filter === 'conflict') {
      return ev.kind === 'conflict';
    }
    return true;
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

  function buildEventRow(ev, pulse) {
    const li = document.createElement('li');
    const tone = classifyTone(ev);
    li.className = [tone ? `feed-row ${tone}` : 'feed-row', pulse ? 'pulse' : ''].filter(Boolean).join(' ');

    const text = document.createElement('span');
    text.textContent = describeEvent(ev);

    const time = document.createElement('span');
    time.className = 'feed-time';
    time.textContent = formatTime(ev.at);

    li.appendChild(text);
    li.appendChild(time);
    return li;
  }

  function renderFeed() {
    feedList.innerHTML = '';
    const filtered = events.filter((ev) => matchesFilter(ev, activeFilter));
    feedEmpty.hidden = filtered.length > 0;
    for (const ev of filtered) {
      feedList.appendChild(buildEventRow(ev, false));
    }
  }

  function renderConflicts() {
    conflictList.innerHTML = '';
    const conflictEvents = events.filter((ev) => ev.kind === 'conflict').slice(0, 25);
    conflictFeedCountEl.textContent = String(conflictEvents.length);
    conflictEmpty.hidden = conflictEvents.length > 0;
    for (const ev of conflictEvents) {
      conflictList.appendChild(buildEventRow(ev, false));
    }
  }

  function renderScenarios() {
    scenarioResultsBody.innerHTML = '';
    const rows = Array.from(scenarioRows.values()).sort((a, b) =>
      a.scenarioId < b.scenarioId ? -1 : a.scenarioId > b.scenarioId ? 1 : 0,
    );
    scenarioEmptyEl.hidden = rows.length > 0;

    let passCount = 0;
    let failCount = 0;
    let runningCount = 0;

    for (const row of rows) {
      if (row.status === 'pass') passCount += 1;
      else if (row.status === 'fail') failCount += 1;
      else runningCount += 1;

      const tr = document.createElement('tr');

      const idTd = document.createElement('td');
      idTd.className = 'scenario-id';
      idTd.textContent = row.scenarioId;

      const titleTd = document.createElement('td');
      titleTd.textContent = row.title;

      const statusTd = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = `badge ${row.status}`;
      badge.textContent = row.status.toUpperCase();
      statusTd.appendChild(badge);

      const detailTd = document.createElement('td');
      detailTd.textContent = row.detail;

      tr.appendChild(idTd);
      tr.appendChild(titleTd);
      tr.appendChild(statusTd);
      tr.appendChild(detailTd);
      scenarioResultsBody.appendChild(tr);
    }

    const doneCount = passCount + failCount;
    if (scenarioRunning) {
      const target = scenarioExpectedCount || rows.length || 10;
      scenarioStatusEl.className = 'badge running';
      scenarioStatusEl.textContent = `Running (${doneCount}/${target})`;
    } else if (rows.length === 0) {
      scenarioStatusEl.className = 'pill';
      scenarioStatusEl.textContent = 'Idle';
    } else if (runningCount > 0) {
      scenarioStatusEl.className = 'badge running';
      scenarioStatusEl.textContent = `Running (${doneCount}/${rows.length})`;
    } else if (failCount > 0) {
      scenarioStatusEl.className = 'badge revoked';
      scenarioStatusEl.textContent = `${passCount}/${rows.length} PASS, ${failCount} FAIL`;
    } else {
      scenarioStatusEl.className = 'badge live';
      scenarioStatusEl.textContent = `${passCount}/${rows.length} PASS`;
    }

    runScenariosBtn.disabled = scenarioRunning;
    runScenariosBtn.textContent = scenarioRunning ? 'Running...' : 'Run scenarios';
  }

  function handleScenarioEvent(ev) {
    if (scenarioRunning && scenarioRunStartedAt > 0 && ev.at < scenarioRunStartedAt && ev.runId !== scenarioRunId) {
      return;
    }
    if (ev.runId !== scenarioRunId) {
      scenarioRunId = ev.runId;
      scenarioRows = new Map();
    }
    scenarioRows.set(ev.scenarioId, ev);

    if (scenarioRunning) {
      const values = Array.from(scenarioRows.values());
      const allTerminal = values.length > 0 && values.every((r) => r.status === 'pass' || r.status === 'fail');
      if (ev.scenarioId === 'RUNNER' && ev.status === 'fail') {
        scenarioRunning = false;
        scenarioErrorEl.textContent = ev.detail;
        scenarioErrorEl.hidden = false;
      } else if (allTerminal && values.length >= (scenarioExpectedCount || 1)) {
        scenarioRunning = false;
      }
    }
    renderScenarios();
  }

  function handleIncomingEvent(ev) {
    events.unshift(ev);
    if (events.length > 200) events.length = 200;

    if (ev.kind === 'checksum') {
      setChecksum(ev.value, ev.atSeq);
    }
    if (ev.kind === 'device') {
      void loadDevices(shopSelect.value);
    }
    if (ev.kind === 'scenario') {
      handleScenarioEvent(ev);
    }

    if (ev.at > summaryBaselineAt) {
      if (ev.kind === 'op') {
        if (ev.status === 'applied') counters.applied += 1;
        else if (ev.status === 'duplicate') counters.duplicates += 1;
        else if (ev.status === 'rejected') counters.rejected += 1;
      } else if (ev.kind === 'batch') {
        if (ev.replayed || ev.duplicates > 0) counters.replays += 1;
        if (ev.replayed) counters.duplicates += ev.duplicates;
      } else if (ev.kind === 'conflict') {
        counters.conflicts += 1;
      }
      renderCounters();
    }

    if (ev.kind === 'conflict') {
      renderConflicts();
    }

    if (matchesFilter(ev, activeFilter)) {
      feedEmpty.hidden = true;
      feedList.insertBefore(buildEventRow(ev, true), feedList.firstChild);
      while (feedList.children.length > 200) {
        feedList.removeChild(feedList.lastChild);
      }
    }
  }

  async function loadDevices(code) {
    if (!code) {
      devices = [];
      renderDevices();
      return;
    }
    const res = await fetch('/console/api/devices?shop=' + encodeURIComponent(code));
    if (!res.ok) return;
    devices = await res.json();
    renderDevices();
  }

  async function loadSummary(code) {
    if (!code) return;
    summaryBaselineAt = Date.now();
    const res = await fetch('/console/api/summary?shop=' + encodeURIComponent(code));
    if (!res.ok) return;
    const summary = await res.json();
    setChecksum(summary.checksum.value, summary.checksum.atSeq);
    counters.applied = summary.counts.ops;
    counters.duplicates = summary.counts.duplicatesSeen;
    counters.rejected = summary.counts.rejected;
    counters.conflicts = summary.counts.openConflicts;
    counters.replays = 0;
    renderCounters();
  }

  function connectEvents(code) {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    events = [];
    if (!scenarioRunning) {
      scenarioRunId = null;
      scenarioRows = new Map();
    }
    renderFeed();
    renderConflicts();
    renderScenarios();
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
        handleIncomingEvent(JSON.parse(msg.data));
      } catch {
        // Ignore malformed SSE payload
      }
    };
  }

  async function updateSelectedShop() {
    const code = shopSelect.value;
    const shop = shops.find((s) => s.code === code);
    shopStats.textContent = shop ? `${shop.name} | ${shop.deviceCount} devices | ${shop.opCount} ops` : '';
    await Promise.all([loadDevices(code), loadSummary(code)]);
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
    const prev = shopSelect.value;
    shopSelect.innerHTML = '';
    for (const s of shops) {
      const opt = document.createElement('option');
      opt.value = s.code;
      opt.textContent = `${s.code} - ${s.name}`;
      shopSelect.appendChild(opt);
    }
    if (prev && shops.some((s) => s.code === prev)) shopSelect.value = prev;
    await updateSelectedShop();
    return true;
  }

  filterBar.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    activeFilter = btn.dataset.filter || 'all';
    for (const el of filterBar.querySelectorAll('.filter-btn')) {
      el.classList.toggle('active', el === btn);
    }
    renderFeed();
  });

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

  shopSelect.addEventListener('change', () => void updateSelectedShop());
  refreshBtn.addEventListener('click', () => void updateSelectedShop());

  testEventBtn.addEventListener('click', async () => {
    const res = await fetch('/console/api/test-event', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ shopCode: shopSelect.value }),
    });
    if (res.status === 404) testEventBtn.hidden = true;
  });

  runScenariosBtn.addEventListener('click', async () => {
    scenarioErrorEl.hidden = true;
    const scope = scenarioSelect.value;
    let payload = {};
    let expected = 10;
    if (scope !== 'all') {
      if (!/^S(0[1-9]|10)$/.test(scope)) {
        scenarioErrorEl.textContent = 'Invalid scenario selection.';
        scenarioErrorEl.hidden = false;
        return;
      }
      payload = { only: [scope] };
      expected = 1;
    }

    scenarioRunning = true;
    scenarioExpectedCount = expected;
    scenarioRunStartedAt = Date.now();
    scenarioRunId = null;
    scenarioRows = new Map();
    renderScenarios();

    try {
      const res = await fetch('/admin/scenarios/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        scenarioRunning = false;
        renderScenarios();
        await loadShops();
        return;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        scenarioRunning = false;
        scenarioErrorEl.textContent = data?.error?.message || `Failed to start scenario runner (HTTP ${res.status})`;
        scenarioErrorEl.hidden = false;
        renderScenarios();
        return;
      }
      if (data?.runId) scenarioRunId = data.runId;
      renderScenarios();
    } catch {
      scenarioRunning = false;
      scenarioErrorEl.textContent = 'Network error starting scenario runner.';
      scenarioErrorEl.hidden = false;
      renderScenarios();
    }
  });

  setInterval(() => {
    if (!consoleView.hidden && devices.length > 0) renderDevices();
  }, 5000);

  void loadShops();
})();
