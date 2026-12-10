// تحويل فويس نوت حقيقي جوه التطبيق نفسه (نفس مسار main.js: whisper-cli + الموديل)
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const root = '/downloads/rakza-app';
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.setPath('userData', '/tmp/shotuserdata6');
const state = { version: 3, library: [], harvest: null, formMaps: {}, definition: {},
  design: { clientName: 'شهد', senderGender: 'm', clientGender: 'f', beginMsg: '', beginFrom: '' }, template: null, clients: [] };
// مسارات الملفات في البرنامج الحقيقي بتتحدد في main.js؛ هنا بنحمّل نفس main.js زي التطبيق
require(path.join(root, 'main.js'));
