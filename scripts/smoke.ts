import { frames, launch, open, serve } from './lib';
const ps = process.argv.slice(2);
const server = await serve();
const browser = await launch();
for (const q of ps) {
  const [url, vpn] = q.split('@');
  const vp = vpn === 'phone' ? { width: 390, height: 844 } : vpn === 'top' ? { width: 1120, height: 820 } : { width: 1440, height: 900 };
  const { page, consoleErrors, gl } = await open(browser, server.url + url, vp, vpn === 'phone' ? 2 : 1);
  await frames(page, 3);
  const st = await page.evaluate(() => (window as any).__app.state());
  const name = 'artifacts/tmp/' + q.replace(/[^a-z0-9.=,-]+/gi, '_') + '.png';
  await page.screenshot({ path: name });
  console.log(name, gl.slice(0, 40), JSON.stringify({ cam: st.camera, calls: st.drawCalls, tris: st.triangles, err: st.errors, msgs: st.errorMessages }), consoleErrors.slice(0, 3));
  await page.context().close();
}
await browser.close(); await server.close();
