// Транспорт реального времени: ntfy.sh (между устройствами) + BroadcastChannel (вкладки одного браузера)
window.RT = (function () {
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  function connect(room, onMsg, onStatus) {
    const topic = 'endologika-demo-' + String(room).toUpperCase();
    const seen = new Set();
    const handle = (m) => {
      if (!m || !m._id || seen.has(m._id)) return;
      seen.add(m._id);
      try { onMsg(m); } catch (e) { console.error(e); }
    };
    let bc = null;
    try { bc = new BroadcastChannel(topic); bc.onmessage = (e) => handle(e.data); } catch (e) {}
    let es = null, online = false;
    const setStatus = (s) => { online = s; onStatus && onStatus(s); };
    function open() {
      try {
        es = new EventSource('https://ntfy.sh/' + topic + '/sse');
        es.onopen = () => setStatus(true);
        es.onerror = () => setStatus(false);
        es.onmessage = (e) => {
          try {
            const d = JSON.parse(e.data);
            if (d.event === 'message' && d.message) handle(JSON.parse(d.message));
          } catch (err) {}
        };
      } catch (e) { setStatus(false); }
    }
    open();
    return {
      send(m) {
        m._id = uid(); m._ts = Date.now();
        seen.add(m._id);
        if (bc) { try { bc.postMessage(m); } catch (e) {} }
        fetch('https://ntfy.sh/' + topic, { method: 'POST', body: JSON.stringify(m) }).catch(() => {});
      },
      isOnline: () => online,
      topic
    };
  }
  function voterId() {
    let v = localStorage.getItem('endo_voter');
    if (!v) { v = 'v' + uid(); localStorage.setItem('endo_voter', v); }
    return v;
  }
  function baseUrl() {
    const href = location.href.split('#')[0].split('?')[0];
    return href.replace(/[^/]*$/, '');
  }
  return { connect, voterId, baseUrl, uid };
})();
