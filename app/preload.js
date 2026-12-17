'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rakza', {
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: (state) => ipcRenderer.invoke('state:save', state),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),

  pickAudio: () => ipcRenderer.invoke('audio:pick'),
  readAudio: (p) => ipcRenderer.invoke('audio:read', p),
  saveWav: (bytes) => ipcRenderer.invoke('audio:save-wav', { bytes: Array.from(new Uint8Array(bytes)) }),

  modelStatus: (model) => ipcRenderer.invoke('whisper:model-status', model),
  ensureModel: (model) => ipcRenderer.invoke('whisper:ensure-model', model),
  transcribe: (opts) => ipcRenderer.invoke('whisper:transcribe', opts),
  onProgress: (cb) => {
    const fn = (evt, data) => cb(data);
    ipcRenderer.on('whisper:progress', fn);
    return () => ipcRenderer.removeListener('whisper:progress', fn);
  },

  saveBackup: (content, ext, name) => ipcRenderer.invoke('backup:save', { content: content, ext: ext || '.json', name: name || '' }),
  reportPdf: (html, name) => ipcRenderer.invoke('report:pdf', { html: html, name: name }),
  openBackup: () => ipcRenderer.invoke('backup:open'),

  gform: {
    status: () => ipcRenderer.invoke('google:status'),
    setClientId: (id) => ipcRenderer.invoke('google:client-id', id),
    setSecret: (secret) => ipcRenderer.invoke('google:secret', secret),
    signIn: () => ipcRenderer.invoke('google:signin'),
    cancelSignIn: () => ipcRenderer.invoke('google:cancel-signin'),
    signOut: () => ipcRenderer.invoke('google:signout'),
    createForm: (spec, options) => ipcRenderer.invoke('google:create-form', spec, options || {}),
    responses: (formId) => ipcRenderer.invoke('google:responses', formId),
    openLink: (url) => ipcRenderer.invoke('google:open-link', url),
    exportForm: (spec, name) => ipcRenderer.invoke('form:export', spec, name)
  },

  video: {
    pick: () => ipcRenderer.invoke('video:pick'),
    probe: (file) => ipcRenderer.invoke('video:probe', file),
    cut: (opts) => ipcRenderer.invoke('video:cut', opts),
    reveal: (file) => ipcRenderer.invoke('video:reveal', file)
  },

  marsad: {
    status: () => ipcRenderer.invoke('marsad:status'),
    bg: (patch) => ipcRenderer.invoke('marsad:bg', patch),
    bgState: () => ipcRenderer.invoke('marsad:bg-state'),
    start: () => ipcRenderer.invoke('marsad:start'),
    stop: () => ipcRenderer.invoke('marsad:stop'),
    addFile: (p) => ipcRenderer.invoke('marsad:add-file', p),
    addUrl: (u) => ipcRenderer.invoke('marsad:add-url', u),
    queue: () => ipcRenderer.invoke('marsad:queue'),
    review: () => ipcRenderer.invoke('marsad:review'),
    evidence: () => ipcRenderer.invoke('marsad:evidence'),
    gate: (on) => ipcRenderer.invoke('marsad:gate', on),
    paid: (arg) => ipcRenderer.invoke('marsad:paid', arg),
    fetch: (on) => ipcRenderer.invoke('marsad:fetch', on),
    addCatalogue: (u) => ipcRenderer.invoke('marsad:add-catalogue', u),
    prioritize: (id) => ipcRenderer.invoke('marsad:prioritize', id),
    moveJob: (id, dir) => ipcRenderer.invoke('marsad:move-job', id, dir),
    addBook: (p) => ipcRenderer.invoke('marsad:add-book', p),
    addBookFolder: () => ipcRenderer.invoke('marsad:add-book-folder'),
    channels: () => ipcRenderer.invoke('marsad:channels'),
    resumeChannel: (u) => ipcRenderer.invoke('marsad:resume-channel', u),
    books: () => ipcRenderer.invoke('marsad:books'),
    discover: (topic) => ipcRenderer.invoke('marsad:discover', topic),
    discovery: () => ipcRenderer.invoke('marsad:discovery'),
    browser: () => ipcRenderer.invoke('marsad:browser'),
    decide: (id, action, note) => ipcRenderer.invoke('marsad:decide', id, action, note),
    undecide: (id) => ipcRenderer.invoke('marsad:undecide', id),
    timeline: (jobId) => ipcRenderer.invoke('marsad:timeline', jobId),
    axes: (jobId) => ipcRenderer.invoke('marsad:axes', jobId),
    sources: () => ipcRenderer.invoke('marsad:sources'),
    sourcePrioritize: (u) => ipcRenderer.invoke('marsad:source-prioritize', u),
    sourceDrop: (u, on) => ipcRenderer.invoke('marsad:source-drop', u, on),
    modState: () => ipcRenderer.invoke('marsad:mod-state'),
    modList: () => ipcRenderer.invoke('marsad:mod-list'),
    modEnable: (on) => ipcRenderer.invoke('marsad:mod-enable', on),
    modPropose: (change) => ipcRenderer.invoke('marsad:mod-propose', change),
    modApply: (id) => ipcRenderer.invoke('marsad:mod-apply', id),
    modRollback: (id) => ipcRenderer.invoke('marsad:mod-rollback', id),
    modKill: (reason) => ipcRenderer.invoke('marsad:mod-kill', reason),
    modResume: () => ipcRenderer.invoke('marsad:mod-resume')
  },

  llm: {
    status: () => ipcRenderer.invoke('llm:status'),
    set: (on) => ipcRenderer.invoke('llm:set', !!on),
    plan: () => ipcRenderer.invoke('llm:plan'),
    verify: () => ipcRenderer.invoke('llm:verify'),
    download: (what) => ipcRenderer.invoke('llm:download', what || 'auto'),
    pickDir: () => ipcRenderer.invoke('llm:pick-dir'),
    phrase: (req) => ipcRenderer.invoke('llm:phrase', req || {}),
    compose: (req) => ipcRenderer.invoke('llm:compose', req || {}),
    models: () => ipcRenderer.invoke('llm:models'),
    chooseModel: (fileName) => ipcRenderer.invoke('llm:choose-model', fileName),
    compare: (req) => ipcRenderer.invoke('llm:compare', req || {}),
    onProgress: (cb) => {
      const fn = (evt, data) => cb(data);
      ipcRenderer.on('llm:progress', fn);
      return () => ipcRenderer.removeListener('llm:progress', fn);
    }
  },

  harvest: {
    config: (cfg) => ipcRenderer.invoke('harvest:config', cfg || {}),
    status: () => ipcRenderer.invoke('harvest:status'),
    run: (opts) => ipcRenderer.invoke('harvest:run', opts || {}),
    onPapers: (cb) => {
      const fn = (evt, data) => cb(data);
      ipcRenderer.on('harvest:papers', fn);
      return () => ipcRenderer.removeListener('harvest:papers', fn);
    }
  },

  pack: {
    info: () => ipcRenderer.invoke('pack:info'),
    rollback: (version) => ipcRenderer.invoke('pack:rollback', version)
  },
  relaunch: () => ipcRenderer.invoke('app:relaunch'),

  update: {
    check: () => ipcRenderer.invoke('update:check'),
    setToken: (t) => ipcRenderer.invoke('update:token', t),
    fetch: (info) => ipcRenderer.invoke('update:fetch', info),
    apply: () => ipcRenderer.invoke('update:apply'),
    status: () => ipcRenderer.invoke('update:status')
  },

  openDataFolder: () => ipcRenderer.invoke('app:open-data'),
  print: () => ipcRenderer.invoke('app:print'),
  version: () => ipcRenderer.invoke('app:version')
});
