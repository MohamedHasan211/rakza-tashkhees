'use strict';
/* راكزا — طبقة القراءة من المكتبات العلمية (بتشتغل في العملية الرئيسية).
   أربع عناوين بس، وكلها بيانات منظمة: OpenAlex، Crossref، PubMed، arXiv.
   اللي بيتبعت: كلمات مواضيع عامة من قاموس المكتبة. مفيش أي بيانات عميل، ولا إجابات، ولا نصوص من ملفاته. */
const https = require('https');
const http = require('http');

const VERSION = '1.0.0';
const CONTACT = 'rakzaegypt@gmail.com';
const UA = 'RakzaHarvester/' + VERSION + ' (+https://github.com/MohamedHasan211/rakza-tashkhees; mailto:' + CONTACT + ')';
const ALLOWED_HOSTS = ['api.openalex.org', 'api.crossref.org', 'eutils.ncbi.nlm.nih.gov', 'export.arxiv.org'];

/* كلمات المواضيع: من مفردات المكتبة نفسها (العرض، السعر، طريقة البيع، الفريق، قرار العميل).
   مفيش أي اسم عميل ولا إجابة ولا نص من ملف. */
const TOPICS = [
  'sales win rate training',
  'sales follow up effectiveness',
  'objection handling sales training',
  'sales process discovery questions',
  'price objection customer decision',
  'sales training small business performance',
  'closing rate sales team',
  'buyer decision making salesperson trust'
];

const MIN_GAP_MS = 2000;      /* طلب واحد كل ثانيتين بالكتير */
const COOL_MS = 30 * 60 * 1000;  /* مصدر رفض (429/503) بيتقفل نص ساعة، مفيش إعادة محاولة سريعة */
const coolUntil = {};
const MAX_BODY = 3 * 1024 * 1024;
let lastAt = 0;

function hostOf(url) {
  try { return new URL(url).host; } catch (e) { return ''; }
}
function allowed(url) { return ALLOWED_HOSTS.indexOf(hostOf(url)) !== -1; }

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function get(url, opts) {
  opts = opts || {};
  const timeout = opts.timeout || 15000;
  if (!allowed(url)) return Promise.reject(new Error('host not allowed: ' + hostOf(url)));
  const wait = Math.max(0, MIN_GAP_MS - (Date.now() - lastAt));
  return sleep(wait).then(function () {
    lastAt = Date.now();
    return new Promise(function (resolve, reject) {
      const mod = url.indexOf('https:') === 0 ? https : http;
      const req = mod.get(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json, application/xml, text/xml;q=0.9, */*;q=0.8' } }, function (res) {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const next = new URL(res.headers.location, url).toString();
          if (!allowed(next)) return reject(new Error('redirect to a host we do not talk to'));
          return get(next, opts).then(resolve, reject);
        }
        let size = 0;
        const chunks = [];
        res.on('data', function (c) {
          size += c.length;
          if (size > MAX_BODY) { req.destroy(new Error('body too large')); return; }
          chunks.push(c);
        });
        res.on('end', function () {
          resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8'), headers: res.headers });
        });
        res.on('error', reject);
      });
      req.setTimeout(timeout, function () { req.destroy(new Error('timeout')); });
      req.on('error', reject);
    });
  });
}

function xmlText(s) {
  return String(s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}
function jats(xml) { return xmlText(String(xml || '').replace(/<jats:[^>]+>/g, ' ')); }

/* OpenAlex: الملخص بيجي قاموس كلمات -> مواضع، فبنعيد تركيبه */
function abstractFromInverted(inv) {
  if (!inv) return '';
  const slots = [];
  Object.keys(inv).forEach(function (w) {
    (inv[w] || []).forEach(function (p) { slots[p] = w; });
  });
  return slots.filter(function (x) { return x !== undefined; }).join(' ');
}

async function openalex(topic, perSource) {
  const url = 'https://api.openalex.org/works?search=' + encodeURIComponent(topic) +
    '&per-page=' + Math.max(1, Math.min(25, perSource)) + '&sort=relevance_score:desc' +
    '&mailto=' + encodeURIComponent(CONTACT) +
    '&select=id,doi,title,publication_year,abstract_inverted_index,primary_location,authorships';
  const r = await get(url);
  if (r.status !== 200) throw new Error('HTTP ' + r.status);
  const d = JSON.parse(r.body);
  return (d.results || []).map(function (w) {
    const doi = String(w.doi || '').replace(/^https?:\/\/doi\.org\//, '');
    const host = (w.primary_location && w.primary_location.source && w.primary_location.source.display_name) || 'OpenAlex';
    return {
      sourceId: 'openalex', title: w.title || '', year: w.publication_year ? String(w.publication_year) : '',
      doi: doi, publisher: host, url: w.doi || w.id || '',
      abstract: abstractFromInverted(w.abstract_inverted_index)
    };
  }).filter(function (p) { return p.abstract && p.title; });
}

async function crossref(topic, perSource) {
  const url = 'https://api.crossref.org/works?query.bibliographic=' + encodeURIComponent(topic) +
    '&rows=' + Math.max(1, Math.min(25, perSource)) + '&select=DOI,title,issued,abstract,publisher,type';
  const r = await get(url);
  if (r.status !== 200) throw new Error('HTTP ' + r.status);
  const d = JSON.parse(r.body);
  return ((d.message && d.message.items) || []).map(function (w) {
    const yr = w.issued && w.issued['date-parts'] && w.issued['date-parts'][0] && w.issued['date-parts'][0][0];
    return {
      sourceId: 'crossref', title: (w.title || [''])[0] || '', year: yr ? String(yr) : '',
      doi: w.DOI || '', publisher: w.publisher || 'Crossref', url: 'https://doi.org/' + (w.DOI || ''),
      abstract: jats(w.abstract || '')
    };
  }).filter(function (p) { return p.abstract && p.title; });
}

async function pubmed(topic, perSource) {
  const n = Math.max(1, Math.min(10, perSource));
  const s = await get('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=' + n +
    '&term=' + encodeURIComponent(topic));
  if (s.status !== 200) throw new Error('HTTP ' + s.status);
  const ids = ((JSON.parse(s.body).esearchresult || {}).idlist) || [];
  if (!ids.length) return [];
  const f = await get('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id=' + ids.join(','));
  if (f.status !== 200) throw new Error('HTTP ' + f.status);
  const out = [];
  const blocks = f.body.split('<PubmedArticle>').slice(1);
  blocks.forEach(function (b) {
    const title = xmlText((b.match(/<ArticleTitle>([\s\S]*?)<\/ArticleTitle>/) || [])[1] || '');
    const parts = [];
    const re = /<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g;
    let m;
    while ((m = re.exec(b)) !== null) parts.push(xmlText(m[1]));
    const year = (b.match(/<PubDate>[\s\S]*?<Year>(\d{4})<\/Year>/) || [])[1] || (b.match(/<Year>(\d{4})<\/Year>/) || [])[1] || '';
    const doi = (b.match(/<ArticleId IdType="doi">([^<]+)<\/ArticleId>/) || [])[1] || '';
    const pmid = (b.match(/<PMID[^>]*>(\d+)<\/PMID>/) || [])[1] || '';
    const journal = xmlText((b.match(/<Title>([\s\S]*?)<\/Title>/) || [])[1] || 'PubMed');
    if (!title || !parts.length) return;
    out.push({
      sourceId: 'pubmed', title: title, year: String(year), doi: doi, pmid: pmid,
      publisher: journal, url: doi ? ('https://doi.org/' + doi) : ('https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/'),
      abstract: parts.join(' ')
    });
  });
  return out;
}

async function arxiv(topic, perSource) {
  const n = Math.max(1, Math.min(25, perSource));
  const terms = String(topic).split(/\s+/).filter(function (w) { return w.length > 3; }).slice(0, 3)
    .map(function (w) { return 'all:' + w; }).join('+AND+');
  const url = 'https://export.arxiv.org/api/query?search_query=' + terms + '&start=0&max_results=' + n;
  const r = await get(url);
  if (r.status !== 200) throw new Error('HTTP ' + r.status);
  const out = [];
  r.body.split('<entry>').slice(1).forEach(function (e) {
    const title = xmlText((e.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
    const summary = xmlText((e.match(/<summary>([\s\S]*?)<\/summary>/) || [])[1] || '');
    const id = xmlText((e.match(/<id>([\s\S]*?)<\/id>/) || [])[1] || '');
    const pub = xmlText((e.match(/<published>([\s\S]*?)<\/published>/) || [])[1] || '');
    const doi = xmlText((e.match(/<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/) || [])[1] || '');
    const arxId = (id.match(/abs\/([^v]+)/) || [])[1] || '';
    if (!title || !summary) return;
    out.push({
      sourceId: 'arxiv', title: title, year: pub.slice(0, 4), doi: doi, arxiv: arxId,
      publisher: 'arXiv', url: id, abstract: summary
    });
  });
  return out;
}

const FETCHERS = { openalex: openalex, crossref: crossref, pubmed: pubmed, arxiv: arxiv };

/* جولة واحدة: مصدر ورا التاني، واللي يفشل بيتخطى بسطر في اللوج. مفيش مودالات ولا إعادة محاولة. */
async function runOnce(opts) {
  opts = opts || {};
  const sources = (opts.sources || []).filter(function (s) { return FETCHERS[s]; });
  const perSource = Math.max(1, Math.min(25, Number(opts.perSource) || 5));
  const topic = opts.topic || TOPICS[0];
  const papers = [];
  const log = [];
  let requests = 0;
  for (let i = 0; i < sources.length; i++) {
    const id = sources[i];
    if (coolUntil[id] && coolUntil[id] > Date.now()) {
      log.push({ source: id, ok: false, got: 0, note: 'المصدر ده رفض قبل كده، مقفول لحد ' + new Date(coolUntil[id]).toISOString().slice(0, 16).replace('T', ' ') });
      continue;
    }
    try {
      const list = await FETCHERS[id](topic, perSource);
      requests += (id === 'pubmed' ? 2 : 1);
      log.push({ source: id, ok: true, got: list.length });
      list.forEach(function (p) { papers.push(p); });
    } catch (e) {
      requests += 1;
      const msg = String((e && e.message) || e);
      log.push({ source: id, ok: false, got: 0, note: msg });
      if (/429|503/.test(msg)) {
        coolUntil[id] = Date.now() + COOL_MS;
        log[log.length - 1].note = 'المصدر رفض مؤقتاً (' + msg + ')، بنستنى نص ساعة وباقي المصادر بتكمل';
      }
    }
  }
  return { papers: papers, log: log, requests: requests, topic: topic };
}

module.exports = { VERSION, TOPICS, ALLOWED_HOSTS, allowed, runOnce, openalex, crossref, pubmed, arxiv, abstractFromInverted, parseRange: null };
