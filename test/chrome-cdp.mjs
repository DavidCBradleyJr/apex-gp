// Dependency-free CDP support for Node 22+ (built-in fetch and WebSocket).
// APEX_CDP_URL must point to a dedicated, separately launched test Chrome.
// APEX_CDP_DEDICATED=1 explicitly confirms that endpoint is disposable test Chrome.
// Never point this at a personal browser. Tests create a fresh incognito context,
// navigate their own tab, and dispose that context when close() is called.
export async function connect() {
  const endpoint = process.env.APEX_CDP_URL;
  if (!endpoint || process.env.APEX_CDP_DEDICATED !== '1') {
    throw Error('Set APEX_CDP_URL to dedicated test Chrome and APEX_CDP_DEDICATED=1. Do not use a personal browser.');
  }
  const base = new URL(endpoint);
  if (base.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) {
    throw Error('APEX_CDP_URL must be an HTTP endpoint on loopback.');
  }
  const json = async path => {
    const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw Error(`Chrome endpoint ${path}: HTTP ${response.status}`);
    return response.json();
  };
  const version = await json('/json/version');
  const browser = await client(version.webSocketDebuggerUrl);
  let contextId, page;
  try {
    contextId = (await browser.call('Target.createBrowserContext', { disposeOnDetach: true })).browserContextId;
    const { targetId } = await browser.call('Target.createTarget', { url: 'about:blank', browserContextId: contextId });
    const target = (await json('/json/list')).find(t => t.id === targetId);
    if (!target?.webSocketDebuggerUrl) throw Error('Dedicated test tab has no debugging endpoint.');
    page = await client(target.webSocketDebuggerUrl);
    await page.call('Runtime.enable');
    await page.call('Page.enable');
    const evaluate = async expression => {
      const result = await page.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout: 30000 });
      if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
      return result.result?.value;
    };
    const until = async (expression, timeout = 45000) => {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        if (await evaluate(expression)) return;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      throw Error('Timed out: ' + expression);
    };
    return {
      call: page.call, evaluate, until, events: page.events,
      async close() {
        try { await browser.call('Target.disposeBrowserContext', { browserContextId: contextId }); }
        finally { page.ws.close(); browser.ws.close(); }
      }
    };
  } catch (error) {
    if (contextId) await browser.call('Target.disposeBrowserContext', { browserContextId: contextId }).catch(() => {});
    page?.ws.close(); browser.ws.close(); throw error;
  }
}

async function client(url) {
  if (!url) throw Error('Chrome did not return a WebSocket debugging endpoint.');
  const ws = new WebSocket(url), events = [], pending = new Map();
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let sequence = 0;
  const failPending = error => {
    for (const value of pending.values()) { clearTimeout(value.timer); value.reject(error); }
    pending.clear();
  };
  ws.onclose = () => failPending(Error('Chrome debugging connection closed.'));
  ws.onerror = () => failPending(Error('Chrome debugging connection failed.'));
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (!message.id) { events.push(message); return; }
    const value = pending.get(message.id);
    if (!value) return;
    pending.delete(message.id); clearTimeout(value.timer);
    if (message.error) value.reject(Error(JSON.stringify(message.error)));
    else value.resolve(message.result);
  };
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(Error('CDP command timed out: ' + method)); }, 35000);
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params }));
  });
  return { ws, call, events };
}
