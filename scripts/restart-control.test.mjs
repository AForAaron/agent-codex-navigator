import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { createRestartControl, restartSource } from './restart-control.mjs';

async function backend(t, overrides = {}) {
  const root = await mkdtemp(join(tmpdir(), 'navigator-restart-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const marker = join(root, 'state', 'restart-requested'), replies = [], jobs = [];
  let quits = 0;
  const request = createRestartControl({ marker, now: () => 123456,
    reply: async value => replies.push(value), quit: async () => { quits++; },
    schedule: (fn, delay) => { assert.equal(delay, 600); jobs.push(fn); }, ...overrides });
  return { marker, replies, jobs, request, quits: () => quits };
}
test('only restart requests are accepted; duplicate requests cannot schedule repeated quits', async t => {
  const f = await backend(t);
  for (const payload of ['no json', 'null', '{}', '{"operation":"apply","id":1}', '{"operation":"restart","id":"1"}']) await f.request(payload);
  assert.equal(f.jobs.length, 0); await assert.rejects(access(f.marker));
  await f.request('{"operation":"restart","id":1}');
  assert.equal(await readFile(f.marker, 'utf8'), '123456');
  assert.deepEqual(f.replies, [{ id: 1, restarting: true }]);
  assert.equal(f.quits(), 0);
  await f.request('{"operation":"restart","id":2}');
  assert.equal(f.jobs.length, 1); await f.jobs[0](); assert.equal(f.quits(), 1);
});
test('failed quit removes the marker and reports failure', async t => {
  const f = await backend(t, { quit: async () => { throw Error('quit failed'); } });
  await f.request('{"operation":"restart","id":1}'); await f.jobs[0]();
  await assert.rejects(access(f.marker)); assert.match(f.replies.at(-1).error, /退出应用失败/);
});
test('unacknowledged restart never quits or leaves a marker', async t => {
  const f = await backend(t, { reply: async () => { throw Error('connection lost'); } });
  await f.request('{"operation":"restart","id":1}');
  assert.equal(f.jobs.length, 0); await assert.rejects(access(f.marker));
});
function ui() {
  const listeners = new Map(), timers = new Map(), requests = [];
  let timerId = 0;
  const element = () => ({ style: {}, hidden: false, disabled: false, attrs: {},
    addEventListener: (name, fn) => listeners.set(name, fn),
    setAttribute(name, value) { this.attrs[name] = value; } });
  const button = element(), notice = element(), shell = element();
  notice.offsetHeight = 50;
  shell.attachShadow = () => ({ querySelector: selector => selector === 'button' ? button : notice });
  shell.remove = () => { shell.removed = true; };
  const docListeners = new Map();
  const document = { createElement: () => shell, documentElement: { append() {} },
    querySelector: () => null, addEventListener: (key, fn) => docListeners.set(key, fn),
    removeEventListener: key => docListeners.delete(key) };
  const window = { __cnRestartRequest: payload => requests.push(JSON.parse(payload)), addEventListener() {}, removeEventListener() {} };
  vm.runInNewContext(restartSource, { window, document,
    setTimeout: fn => { timers.set(++timerId, fn); return timerId; }, clearTimeout: id => timers.delete(id),
    setInterval: fn => { timers.set(++timerId, fn); return timerId; }, clearInterval: id => timers.delete(id) });
  return { button, notice, shell, window, requests, timers, docListeners, click: () => listeners.get('click')() };
}
test('restart UI requires two clicks, Escape cancels, disposal clears timers and listeners', () => {
  const f = ui();
  f.click(); assert.equal(f.requests.length, 0); assert.match(f.notice.textContent, /中断/);
  f.docListeners.get('keydown')({ key: 'Escape' }); assert.equal(f.notice.hidden, true);
  f.click(); assert.equal(f.requests.length, 0); f.click(); assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].operation, 'restart'); assert.equal(f.button.disabled, true);
  f.click(); assert.equal(f.requests.length, 1);
  f.window.__cnRestartReply({ id: 1, error: 'failed' }); assert.equal(f.button.disabled, false);
  assert.equal(f.notice.textContent, 'failed');
  f.window.__cnRestartDispose(); assert.equal(f.timers.size, 0); assert.equal(f.docListeners.size, 0); assert.equal(f.shell.removed, true);
});
test('confirmation expires without restarting', () => {
  const f = ui(); f.click(); [...f.timers.values()].at(-1)(); f.click();
  assert.equal(f.requests.length, 0); f.window.__cnRestartDispose();
});
