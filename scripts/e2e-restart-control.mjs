import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { restartSource } from './restart-control.mjs';
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
try {
  for (const [width, height, theme] of [[1000,900,'dark'],[420,650,'light']]) {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme: theme });
    await page.setContent(`<style>html{color-scheme:${theme};background:Canvas;color:CanvasText}nav{position:fixed;left:0;top:40px;bottom:0;width:52px}nav>a{display:block;position:absolute;top:40px;height:40px}.footer{position:absolute;bottom:0}.cn-usage{position:fixed;left:8px;bottom:100px;width:36px;height:150px;color:CanvasText}</style><nav data-app-navigation-rail><a>Home</a><div class="footer"><button>Profile</button></div></nav><output class="cn-usage">100%</output>`);
    await page.clock.install();
    await page.evaluate(() => { window.requests=[]; window.__cnRestartRequest=p=>requests.push(JSON.parse(p)); });
    await page.addScriptTag({ content: restartSource });
    const button = page.getByRole('button', { name:'重启 Codex', exact:true });
    assert.equal(await button.isVisible(), true);
    const quotaBefore=await page.locator('.cn-usage').boundingBox();
    await button.click();
    assert.equal(await page.evaluate(()=>requests.length),0);
    assert.equal(await page.locator('#cn-restart-control').getByRole('status').isVisible(), true);
    const box=await page.locator('#cn-restart-control').getByRole('status').boundingBox();
    assert.ok(box.x>=52 && box.x+box.width<=width && box.y+box.height<=height);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#cn-restart-control').getByRole('status').isVisible(), false);
    await button.click(); await page.clock.fastForward(5001);
    assert.equal(await page.locator('#cn-restart-control').getByRole('status').isVisible(), false);
    await button.click(); await page.getByRole('button', { name:'再次点击确认重启',exact:true }).click();
    assert.equal(await page.evaluate(()=>requests.length),1);
    assert.equal(await button.isDisabled(),true);
    await page.evaluate(()=>__cnRestartReply({id:1,error:'测试错误，请手动退出后从 Navigator 重新打开。'}));
    assert.equal(await button.isDisabled(),false);
    assert.deepEqual(await page.locator('.cn-usage').boundingBox(),quotaBefore);
    await page.screenshot({ path:`/tmp/navigator-restart-${theme}.png` });
    await page.addScriptTag({ content: restartSource });
    assert.equal(await page.locator('#cn-restart-control').count(),1);
    await page.evaluate(()=>__cnRestartDispose());
    assert.equal(await page.locator('#cn-restart-control').count(),0);
    assert.equal(await page.locator('.cn-usage').textContent(),'100%');
    await page.close();
  }
  console.log('PASS restart UI: desktop dark / compact light, confirmation, expiry, Escape, errors, quota placement, reinstall and cleanup (fixture; no real quit).');
} finally { await browser.close(); }
