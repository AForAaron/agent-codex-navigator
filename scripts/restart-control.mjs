import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';

// A restart request never reads or edits model configuration or credentials.
export function createRestartControl({ marker, quit, reply, schedule = setTimeout, now = Date.now }) {
  let busy = false;
  return async function request(payload) {
    let request;
    try { request = JSON.parse(payload); } catch { return; }
    if (!request || request.operation !== 'restart' || !Number.isSafeInteger(request.id) || request.id < 1 || busy) return;
    busy = true;
    try {
      await mkdir(dirname(marker), { recursive: true });
      await writeFile(marker, String(now()), { mode: 0o600 });
      await reply({ id: request.id, restarting: true });
      schedule(async () => {
        try { await quit(); }
        catch {
          await unlink(marker).catch(() => {});
          busy = false;
          await reply({ id: request.id, error: '退出应用失败，请手动退出后从 Navigator 重新打开。' }).catch(() => {});
        }
      }, 600);
    } catch {
      await unlink(marker).catch(() => {});
      busy = false;
      await reply({ id: request.id, error: '无法请求重启，请手动退出后从 Navigator 重新打开。' }).catch(() => {});
    }
  };
}

function installRestartButton() {
  window.__cnRestartDispose?.();
  const shell = document.createElement('div');
  shell.id = 'cn-restart-control';
  const shadow = shell.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>
    :host{position:fixed;inset:0;pointer-events:none;z-index:2147483640;color:inherit}
    button{pointer-events:auto;position:fixed;width:44px;height:44px;border:0;border-radius:10px;background:transparent;color:inherit;cursor:pointer;display:grid;place-items:center}
    button:hover,button:focus-visible{background:color-mix(in srgb,currentColor 12%,transparent)}
    button:focus-visible{outline:2px solid currentColor;outline-offset:2px}
    button[hidden]{display:none}svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.7}
    .notice{pointer-events:auto;position:fixed;max-width:min(320px,calc(100vw - 90px));padding:12px 16px;border-radius:12px;background:Canvas;color:CanvasText;box-shadow:0 4px 24px #0004;font:13px/1.6 system-ui;color-scheme:light dark}
  </style><button type="button" aria-label="重启 Codex" title="重启 Codex" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M19 12a7 7 0 1 0-2 5M20 12l-3-5"/></svg></button><div class="notice" role="status" aria-live="polite" hidden></div>`;
  document.documentElement.append(shell);
  const button = shadow.querySelector('button'), notice = shadow.querySelector('.notice');
  let armed = null, responseTimer = null, sequence = 0, active = null, pending = false;
  function reset() {
    clearTimeout(armed); armed = null;
    notice.hidden = true; button.title = '重启 Codex'; button.setAttribute('aria-label', '重启 Codex');
  }
  function position() {
    const quota = document.querySelector('.cn-usage'), rail = document.querySelector('nav[data-app-navigation-rail]');
    if (!quota || !rail || getComputedStyle(quota).visibility !== 'visible') { button.hidden = true; return; }
    shell.style.color = getComputedStyle(quota).color;
    const q = quota.getBoundingClientRect(), r = rail.getBoundingClientRect(), top = q.top - 52;
    const last = [...rail.querySelectorAll('button,a')].filter(e => !rail.lastElementChild?.contains(e))
      .map(e => e.getBoundingClientRect()).filter(x => x.height && x.bottom <= q.top).reduce((v, x) => Math.max(v, x.bottom), r.top);
    button.hidden = !q.height || top < last + 8;
    button.style.left = (q.left + q.width / 2 - 22) + 'px'; button.style.top = top + 'px';
    notice.style.left = (r.right + 8) + 'px'; notice.style.top = Math.max(12, Math.min(top, innerHeight - notice.offsetHeight - 12)) + 'px';
  }
  button.addEventListener('click', () => {
    if (pending) return;
    if (!armed) {
      notice.textContent = '重启会中断运行中的任务。5 秒内再次点击确认，并通过 Navigator 重新打开。';
      notice.hidden = false; button.title = '再次点击确认重启'; button.setAttribute('aria-label', button.title);
      armed = setTimeout(reset, 5000); position(); return;
    }
    clearTimeout(armed); armed = null; pending = true; button.disabled = true; active = ++sequence;
    button.title = '重启 Codex'; button.setAttribute('aria-label', '重启 Codex');
    notice.textContent = '正在重启 Codex…';
    responseTimer = setTimeout(() => { notice.textContent = '未确认重启结果，请先核对应用状态；若仍在运行，可手动退出后从 Navigator 重新打开。'; }, 35000);
    try { window.__cnRestartRequest(JSON.stringify({ operation: 'restart', id: active })); }
    catch { window.__cnRestartReply({ id: active, error: '重启连接不可用，请手动退出后从 Navigator 重新打开。' }); }
  });
  window.__cnRestartReply = result => {
    if (result.id !== active) return;
    clearTimeout(responseTimer);
    if (result.error) { pending = false; button.disabled = false; notice.textContent = result.error; notice.hidden = false; }
  };
  const escape = event => { if (event.key === 'Escape' && !pending) reset(); };
  const outside = event => { if (!pending && !event.composedPath().includes(shell)) reset(); };
  document.addEventListener('keydown', escape); document.addEventListener('pointerdown', outside);
  window.addEventListener('resize', position);
  const timer = setInterval(position, 500); position();
  window.__cnRestartDispose = () => {
    clearTimeout(armed); clearTimeout(responseTimer); clearInterval(timer); shell.remove();
    document.removeEventListener('keydown', escape); document.removeEventListener('pointerdown', outside);
    window.removeEventListener('resize', position); delete window.__cnRestartReply; delete window.__cnRestartDispose;
  };
}
export const restartSource = `(${installRestartButton.toString()})()`;
