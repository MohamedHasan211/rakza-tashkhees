// يشغّل التطبيق الحقيقي (main.js) ويحوّل فويس نوت عربي حقيقي جوه التطبيق نفسه، وبعدها يصوّر شاشة البداية
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const root = '/downloads/rakza-app';
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');

require(path.join(root, 'main.js'));

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

app.whenReady().then(async () => {
  await sleep(6000);
  const wins = BrowserWindow.getAllWindows();
  console.log('WINDOWS', wins.length);
  const win = wins[0];
  if (!win) { console.log('NO WINDOW'); app.quit(); return; }
  const url = win.webContents.getURL();
  console.log('URL', url);
  const hasApi = await win.webContents.executeJavaScript(`typeof window.rakza !== 'undefined' && typeof window.rakza.transcribe === 'function'`);
  console.log('HAS_API', hasApi);
  const t0 = Date.now();
  const res = await win.webContents.executeJavaScript(`
    window.rakza.transcribe({ wavPath: '/tmp/vn5.wav', model: 'base' }).then(function(r){ return r; }).catch(function(e){ return { ok:false, error:String(e && e.message || e) }; })
  `);
  console.log('TRANSCRIBE_MS', Date.now() - t0);
  console.log('RESULT', JSON.stringify({ ok: res && res.ok, error: res && res.error, text: res && res.text, ms: res && res.ms, model: res && res.model, modelFile: res && res.modelFile, sizeMismatch: res && res.sizeMismatch, segs: (res && res.segs || []).length }));
  if (res && res.ok && res.text) {
    // نكتب النص في خانة «رد العميل» بنفس ما بيحصل لما يرفع الملف، ونصوّر
    await win.webContents.executeJavaScript(`
      (function(){
        var b = Array.from(document.querySelectorAll('#steps button, nav button, button')).filter(function(x){ return x.textContent.indexOf('البداية') >= 0; })[0];
        if (b) b.click();
        return 'clicked';
      })()
    `);
    await sleep(1200);
    const filled = await win.webContents.executeJavaScript(`
      (function(){
        var tas = Array.from(document.querySelectorAll('textarea'));
        var ta = tas.filter(function(t){ return (t.placeholder||'').indexOf('التسجيل هنا') >= 0; })[0] || tas[0];
        if (!ta) return 'no-textarea';
        ta.value = ${JSON.stringify(res.text)};
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.scrollIntoView({ block: 'center' });
        return 'filled:' + ta.value.slice(0, 40);
      })()
    `);
    console.log('FILLED', filled);
    await sleep(1200);
    // كتابة حقيقية في الصندوق (زي ما بتحصل بإيد) بدل حقن قيمة
    await win.webContents.executeJavaScript(`
      (function(){
        var tas = Array.from(document.querySelectorAll('textarea'));
        var ta = tas.filter(function(t){ return (t.placeholder||'').indexOf('التسجيل هنا') >= 0; })[0];
        if (!ta) return 'no-textarea';
        ta.value = '';
        ta.focus();
        ta.scrollIntoView({ block: 'center' });
        return 'focused';
      })()
    `);
    await win.webContents.insertText(res.text);
    await sleep(2500);
    const again = await win.webContents.executeJavaScript(`
      (function(){
        var tas = Array.from(document.querySelectorAll('textarea'));
        var ta = tas.filter(function(t){ return (t.placeholder||'').indexOf('التسجيل هنا') >= 0; })[0] || tas[0];
        if (!ta) return 'no-textarea';
        ta.value = ${JSON.stringify(res.text)};
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.scrollIntoView({ block: 'center' });
        return 'refilled:' + ta.value.slice(0, 30);
      })()
    `);
    console.log('REFILLED', again);
    await sleep(2500);
  }
  fs.writeFileSync('/downloads/voice-inapp.png', (await win.webContents.capturePage()).toPNG());
  console.log('SHOT ok');
  app.quit();
});
