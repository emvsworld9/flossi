export const DEFAULT_OUTBOX_KEY = 'floosi_sync_outbox_v1';
export const DEFAULT_REVISION_KEY = 'floosi_sync_revision_v1';

function parseStored(storage, key) {
  try {
    const value = storage.getItem(key);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

function sameRevision(left, right) {
  return Boolean(left && right && left.clientId === right.clientId && Number(left.revision) === Number(right.revision));
}

/**
 * Persistent full-snapshot outbox. A single sender drains one request at a time;
 * edits made while a request is active replace the queued snapshot with a newer revision.
 */
export function createSyncQueue({
  storage,
  getClientId,
  makePayload,
  send,
  verify,
  isOnline = () => true,
  onStatus = () => {},
  onSuccess = () => {},
  onRetry = () => {},
  outboxKey = DEFAULT_OUTBOX_KEY,
  revisionKey = DEFAULT_REVISION_KEY,
  debounceMs = 650,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout,
}) {
  if (!storage || typeof getClientId !== 'function' || typeof makePayload !== 'function' || typeof send !== 'function' || typeof verify !== 'function') {
    throw new TypeError('createSyncQueue requires storage, client identity, payload, send, and verify handlers');
  }

  let timer = null;
  let flight = null;
  let requestedDuringFlight = false;

  function pending() {
    const item = parseStored(storage, outboxKey);
    return item && item.payload && item.clientId && Number.isFinite(Number(item.revision)) ? item : null;
  }

  function schedule(delay = debounceMs) {
    if (!pending()) return;
    if (!isOnline()) {
      onStatus('بدون إنترنت — التغييرات محفوظة محلياً', 'offline');
      return;
    }
    if (timer !== null) clearTimeoutFn(timer);
    timer = setTimeoutFn(() => {
      timer = null;
      void flush();
    }, Math.max(0, delay));
  }

  function enqueue() {
    const current = pending();
    const priorRevision = Math.max(
      Number(storage.getItem(revisionKey)) || 0,
      Number(current?.revision) || 0,
    );
    const revision = priorRevision + 1;
    const id = getClientId();
    const changedAt = new Date().toISOString();
    const requestId = `${id}:${revision}:${changedAt}`;
    const item = {
      clientId: id,
      revision,
      requestId,
      changedAt,
      queuedAt: changedAt,
      attempts: 0,
      payload: makePayload({ clientId: id, revision, requestId, changedAt }),
    };
    storage.setItem(revisionKey, String(revision));
    storage.setItem(outboxKey, JSON.stringify(item));
    onStatus(isOnline() ? 'تعديل محفوظ — في انتظار إرساله' : 'محفوظ على الجهاز — هيتبعت مع رجوع النت', isOnline() ? 'queued' : 'offline');
    if (isOnline()) schedule(debounceMs);
    return item;
  }

  function retryDelay(attempts) {
    return Math.min(45000, 900 * (2 ** Math.min(Math.max(0, attempts), 6)));
  }

  async function drain() {
    while (true) {
      const item = pending();
      if (!item) {
        onStatus('مفيش تغييرات معلّقة', 'idle');
        return true;
      }
      if (!isOnline()) {
        onStatus('بدون إنترنت — التغييرات محفوظة محلياً', 'offline');
        return false;
      }

      onStatus('جاري إرسال التغييرات…', 'sending');
      try {
        await send(item);
        const confirmed = await verify(item);
        if (!confirmed) throw new Error('لم يصل تأكيد الحفظ من Apps Script');

        const latest = pending();
        if (sameRevision(latest, item)) {
          storage.removeItem(outboxKey);
          onSuccess(item);
          if (!requestedDuringFlight) return true;
        } else if (latest) {
          // A newer full snapshot supersedes this one; do not drop it.
          continue;
        } else {
          onSuccess(item);
          return true;
        }
      } catch (error) {
        const latest = pending() || item;
        latest.attempts = (Number(latest.attempts) || 0) + 1;
        latest.lastError = String(error?.message || error || 'تعذر الاتصال');
        storage.setItem(outboxKey, JSON.stringify(latest));
        const delay = retryDelay(latest.attempts);
        onRetry({ item: latest, error, attempts: latest.attempts, delay });
        schedule(delay);
        return false;
      }
    }
  }

  function flush() {
    if (flight) {
      requestedDuringFlight = true;
      return flight;
    }
    if (timer !== null) {
      clearTimeoutFn(timer);
      timer = null;
    }
    if (!isOnline()) {
      onStatus('بدون إنترنت — التغييرات محفوظة محلياً', 'offline');
      return Promise.resolve(false);
    }
    requestedDuringFlight = false;
    flight = drain().finally(() => {
      flight = null;
      if (requestedDuringFlight) {
        requestedDuringFlight = false;
        if (pending() && isOnline()) schedule(150);
      }
    });
    return flight;
  }

  function dispose() {
    if (timer !== null) clearTimeoutFn(timer);
    timer = null;
  }

  function clearPending() {
    if (timer !== null) clearTimeoutFn(timer);
    timer = null;
    storage.removeItem(outboxKey);
  }

  return {
    enqueue,
    flush,
    schedule,
    pending,
    isRunning: () => Boolean(flight),
    clearPending,
    dispose,
  };
}
