#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

const starter = fileURLToPath(new URL('../templates/parallax-starter.html', import.meta.url));
const chromeName = /^(?:(?:deck|presenter|player|playback|site|page|global)[-_])?(?:navbar|nav-bar|navigation-bar|topbar|top-bar|bottombar|bottom-bar|header-bar|footer-bar|toolbar|tool-bar|status-bar|controls-bar|transport-bar|player-controls|player-bar|player-chrome|playback-controls|progress-bar|progress-fill|prog-fill|timeline|shelf|site-header|site-footer)$/i;
const chromeLabel = /(?:\b(?:playback|slide navigation|previous slide|next slide|mute|play|pause|fullscreen)\b|播放|上一[页幕拍]|下一[页幕拍]|静音|全屏)/i;
const meshSource = /(?:^|\/)(?:three(?:[.-](?:min|module|core|webgpu|cjs))?|babylon(?:[.-]min)?|cesium(?:[.-]min)?)(?:\.(?:[mc]?js))?(?=[/@?#]|$)/i;
const physicalCuts = ['tear', 'fold', 'wash', 'flaps', 'slam', 'portal', 'line'];
const stripFrames = [.10, .30, .50, .70, .90];

function decodeAttribute(value) {
  return value.replace(/&(?:#(\d+)|#x([\da-f]+)|(colon|sol|Tab|NewLine|amp|quot|apos));/gi,
    (_, dec, hex, key) => {
      if (key) return { colon: ':', sol: '/', tab: '\t', newline: '\n', amp: '&', quot: '"', apos: "'" }[key.toLowerCase()];
      const code = dec ? Number(dec) : parseInt(hex, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD';
    });
}

function markup(html) {
  const tags = /<(!doctype|\x2f?[a-z][\w:-]*)(?=[\s/>])((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  const voids = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
    'param', 'source', 'track', 'wbr']);
  const rawText = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noscript']);
  const stack = [], nodes = [];
  for (let match; (match = tags.exec(html));) {
    const name = match[1].toLowerCase();
    if (name[0] === '/') {
      const index = stack.findLastIndex(node => node.name === name.slice(1));
      if (index >= 0) stack.length = index;
      continue;
    }
    const attrs = Object.create(null);
    const pairs = /([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    for (const pair of match[2].matchAll(pairs)) {
      attrs[pair[1].toLowerCase()] ??= decodeAttribute(pair[2] ?? pair[3] ?? pair[4] ?? '');
    }
    const node = { name, attrs, parent: stack.at(-1), text: '' };
    nodes.push(node);
    if (rawText.has(name)) {
      const end = new RegExp('</' + name + '\\s*>', 'ig');
      end.lastIndex = tags.lastIndex;
      const closing = end.exec(html);
      assert(closing, 'HTML_STRUCTURE 找不到 </' + name + '>');
      node.text = html.slice(tags.lastIndex, closing.index);
      tags.lastIndex = end.lastIndex;
    } else if (!voids.has(name) && name !== '!doctype' && !/\/\s*$/.test(match[2])) {
      stack.push(node);
    }
  }
  return nodes;
}

function inactive(node, script = false) {
  for (let item = node; item; item = item.parent) {
    const a = item.attrs;
    if (item.name === 'template' || item.name === 'noscript') return true;
    if (!script && ('hidden' in a ||
        (item.name === 'dialog' && !('open' in a)) ||
        /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)(?:[;\s!]|$)/i.test(a.style || ''))) return true;
  }
  return false;
}

function resourceURLs(node) {
  const { name, attrs } = node;
  const urls = [];
  if (['script', 'img', 'audio', 'video', 'source', 'track', 'embed', 'iframe', 'input'].includes(name) && attrs.src) {
    urls.push(attrs.src);
  }
  if (['link', 'image', 'use'].includes(name)) urls.push(attrs.href || attrs['xlink:href']);
  if (name === 'video') urls.push(attrs.poster);
  if (name === 'object') urls.push(attrs.data);
  if (['source', 'img'].includes(name) && attrs.srcset) {
    // In srcset an embedded data URL can contain a comma.
    for (const match of attrs.srcset.matchAll(/(?:^|,)\s*((?:data:\S+|[^,\s]+))(?:\s+[^,]*)?/gi)) urls.push(match[1]);
  }
  return urls.filter(Boolean).map(value => value.trim());
}

function unwrap(value) {
  return value?.replace(/^(['"])([\s\S]*)\1$/, '$2');
}

function cssUrls(css) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(
    /\burl\(\s*("[^"]*"|'[^']*'|[^)\s]+)\s*\)|@import\s+("[^"]*"|'[^']*')/gi
  )].map(match => unwrap(match[1] ?? match[2]));
}

// Keep only the JavaScript tokens needed by the audit. Quoted text and comments
// cannot supply a mute declaration, oscillator stop, or engine entry point.
function jsTokens(code) {
  const unit = /(?:\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|\s+)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`|[A-Za-z_$][\w$]*|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|=>|\?\.|==+|!=+|./gy;
  const regex = /\/(?:\\.|[^/[\\\r\n]|\[(?:\\.|[^\]\\\r\n])*\])+\/[a-z]*/gy;
  const result = [];
  for (let offset = 0; offset < code.length;) {
    unit.lastIndex = offset;
    const match = unit.exec(code);
    if (!match) { offset++; continue; }
    offset = unit.lastIndex;
    const token = match[0];
    if (/^\s|^\/[/*]/.test(token)) continue;
    const after = result.at(-1);
    if (token === '/' && (after == null || /^(?:[([{=:;,!&|?]|=>|return|throw|yield)$/.test(after))) {
      regex.lastIndex = match.index;
      if (regex.exec(code)) { offset = regex.lastIndex; result.push('<regex>'); continue; }
    }
    result.push(token);
  }
  return result;
}

function literalBool(tokens, index) {
  if (tokens[index] === 'true' || tokens[index] === 'false') return tokens[index] === 'true';
  if (tokens[index] === '!' && ['0', '1'].includes(tokens[index + 1])) return tokens[index + 1] === '0';
  return undefined;
}

function defaultMute(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    if (!['muted', 'isMuted', 'defaultMuted'].includes(unwrap(tokens[i])) || !['=', ':'].includes(tokens[i + 1])) continue;
    const value = literalBool(tokens, i + 2);
    if (value !== undefined) return value;
  }
  return undefined;
}

function oscillatorIssues(tokens) {
  const frames = [], parents = [], ends = [], instances = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === '{') frames.push(i);
    parents[i] = frames.at(-1);
    if (tokens[i] === '}') ends[frames.pop()] = i;
    if (unwrap(tokens[i]) !== 'createOscillator') continue;
    const bracket = tokens[i + 1] === ']';
    if (tokens[i + (bracket ? 2 : 1)] !== '(' || !['.', '?.', '['].includes(tokens[i - 1])) continue;
    let begin = i - 2;
    while (['.', '?.'].includes(tokens[begin - 1])) begin -= 2;
    let assignment = begin - 2;
    while (['.', '?.'].includes(tokens[assignment - 1])) assignment -= 2;
    const receiver = tokens[begin - 1] === '=' && /^[\w$.]+$/.test(tokens.slice(assignment, begin - 1).join(''))
      ? tokens.slice(assignment, begin - 1).join('') : null;
    instances.push({ i, receiver, scope: parents[i] });
  }
  return instances.flatMap(({ i, receiver, scope }, index) => {
    const following = instances.slice(index + 1).find(candidate => candidate.receiver === receiver && candidate.scope === scope);
    const end = following?.i ?? ends[scope] ?? tokens.length;
    if (receiver) {
      for (let j = i + 1; j < end; j++) {
        if (unwrap(tokens[j]) !== 'stop') continue;
        const bracket = tokens[j + 1] === ']';
        if (tokens[j + (bracket ? 2 : 1)] !== '(' || !['.', '?.', '['].includes(tokens[j - 1])) continue;
        let begin = j - 2;
        while (['.', '?.'].includes(tokens[begin - 1])) begin -= 2;
        if (tokens.slice(begin, j - 1).join('') !== receiver) continue;
        const time = [];
        let depth = 1;
        for (let k = j + (bracket ? 3 : 2); k < end && depth; k++) {
          if (tokens[k] === '(') depth++;
          if (tokens[k] === ')') depth--;
          if (depth) time.push(tokens[k]);
        }
        if (!time.some(token => /^(?:Infinity|NaN)$/.test(token) || /^\d/.test(token) && !Number.isFinite(Number(token)))) return [];
      }
    }
    return [receiver || '未绑定的振荡器'];
  });
}

function validRange(range, duration) {
  return Array.isArray(range) && range.length === 2 && range.every(Number.isFinite) &&
    range[0] >= 0 && range[1] <= duration && range[1] > range[0];
}

function v5Contract(nodes) {
  const metadata = nodes.find(node => node.name === 'script' && node.attrs.id === 'parallax-contract' &&
    node.attrs.type === 'application/json' && !inactive(node, true));
  if (!metadata) return null;
  let contract;
  try { contract = JSON.parse(metadata.text); }
  catch { throw new Error('PARALLAX_CONTRACT 元数据必须为可解析的 JSON'); }
  if (contract?.version !== 5) return null;
  const { duration, proofs = {}, mainShot } = contract;
  assert(Number.isFinite(duration) && duration > 0, 'V5_DURATION 需要正数片长（秒）');
  if (Object.hasOwn(contract, 'mainShot')) {
    assert(mainShot && typeof mainShot === 'object' && !Array.isArray(mainShot), 'V5_MAIN_SHOT 主镜头声明须为对象');
    assert(validRange(mainShot.range, duration), 'V5_MAIN_SHOT_RANGE 主镜头区间须在片长内且起点早于终点');
    assert(typeof mainShot.objectId === 'string' && mainShot.objectId.trim(), 'V5_MAIN_SHOT_OBJECT 主镜头须标明追踪对象');
  }
  assert(proofs && typeof proofs === 'object' && !Array.isArray(proofs), 'V5_PROOFS 证明列表必须为对象');
  for (const [name, proof] of Object.entries(proofs)) {
    assert(['portal', 'chain', 'world', 'audio'].includes(name), 'V5_PROOFS 未知证明类型 ' + name);
    const range = proof?.range;
    assert(validRange(range, duration), 'V5_RANGE 区间无效 ' + name);
    if (name === 'audio') {
      assert(Array.isArray(proof.eventTypes) && proof.eventTypes.length &&
        proof.eventTypes.every(type => typeof type === 'string' && type.trim()), 'V5_AUDIO_EVENTS 缺少事件类型');
    } else {
      assert(typeof proof.objectId === 'string' && proof.objectId.trim(), 'V5_OBJECT_ID 缺少对象 ID ' + name);
    }
    if (name === 'portal' || name === 'chain' && proof.at != null) {
      assert(Number.isFinite(proof.at) && proof.at > range[0] && proof.at < range[1], 'V5_HANDOFF 交接须在采样区间内');
    }
  }
  return { ...contract, proofs };
}

function staticAudit(source) {
  const html = source.replace(/<!--[\s\S]*?(?:-->|$)/g, '');
  const nodes = markup(html);
  const contract = v5Contract(nodes);
  const scripts = nodes.filter(node => node.name === 'script' && !inactive(node, true) && !('src' in node.attrs) &&
    /^(?:|module|(?:text|application)\/(?:x-)?(?:javascript|ecmascript)(?:\d+(?:\.\d+)?)?)$/i.test(
      (node.attrs.type || '').trim().split(';')[0]));
  const code = scripts.map(node => node.text).filter(text => text.trim());
  assert(/^\s*<!doctype\s+html\s*>/i.test(html) && code.length, 'HTML_STRUCTURE 需要有效的 HTML 文档和可执行内联脚本');

  const tokens = code.flatMap(jsTokens);
  const signal = tokens.map(token => /^["'`]/.test(token) ? '<text>' : token).join(' ');
  const imports = tokens.flatMap((value, i) => /^['"]/.test(value) &&
    (['import', 'from'].includes(tokens[i - 1]) ||
     (tokens[i - 1] === '(' && ['import', 'require'].includes(tokens[i - 2]))) ? [unwrap(value)] : []);
  const urls = nodes.flatMap(resourceURLs).concat(nodes.flatMap(node => cssUrls(
    (node.name === 'style' ? node.text : '') + '\n' + (node.attrs.style || ''))), imports);
  const mesh = signal.match(/\b(?:THREE|BABYLON|Cesium)\s*(?:\.|\[)|\b(?:BoxGeometry|SphereGeometry|ExtrudeGeometry|IcosahedronGeometry|TorusKnotGeometry|WebGLRenderer|GLTFLoader)\b/)?.[0]
    || urls.find(url => meshSource.test(url));
  assert(contract || !mesh, 'HEAVY_3D 检测到 ' + mesh + '，请改用 cinema-slides');
  const external = urls.filter(url => !/^(?:data:|blob:|#)/i.test(url));
  assert(!external.length, 'EXTERNAL_RESOURCE 单文件不得依赖 CDN 或旁置资源。发现 ' + external.slice(0, 4).join('、'));

  for (const [index, script] of code.entries()) {
    try { new Function(script); }
    catch (error) { throw new Error('JS_SYNTAX 内联脚本 ' + (index + 1) + ' 编译失败。' + error.message); }
  }
  const windowSet = property => tokens.some((token, i) => {
    if (!['window', 'globalThis'].includes(token)) return false;
    const bracket = tokens[i + 1] === '[';
    const set = i + (bracket ? 4 : 3);
    return (bracket || tokens[i + 1] === '.') && unwrap(tokens[i + 2]) === property &&
      (!bracket || tokens[i + 3] === ']') && tokens[set] === '=' &&
      (property !== 'ready' || tokens[set + 1] === 'true');
  });
  assert(windowSet('__deck') && windowSet('ready'), 'DECK_API 需要 window.__deck 与 window.ready = true');
  const webgl2 = tokens.some((token, i) => unwrap(token) === 'webgl2' &&
    tokens[i - 1] === '(' && unwrap(tokens[i - 2]) === 'getContext');
  const planar = /\bPlaneStage\b/.test(signal) ||
    /\b(?:drawArrays|drawElements)(?:Instanced)?\b/.test(signal) && /\bcreateProgram\b/.test(signal);
  const canvas = nodes.some(node => node.name === 'canvas' && !inactive(node)) ||
    tokens.some((token, i) => unwrap(token) === 'canvas' && tokens[i - 1] === '(' && tokens[i - 2] === 'createElement');
  assert(contract || webgl2 && canvas && planar, 'WEBGL2_STAGE 需要运行 WebGL2 的平面舞台');
  assert(defaultMute(tokens) === false && !nodes.some(node => node.name === 'audio' && 'muted' in node.attrs),
    'DEFAULT_MUTED 默认音频状态须为 muted = false');
  const neverStops = oscillatorIssues(tokens);
  assert(!neverStops.length, 'ENDLESS_OSCILLATOR 每个 createOscillator() 的实例须有有限的 .stop()。发现 ' + neverStops.join('、'));

  const chrome = nodes.filter(node => !inactive(node) &&
    [...(node.attrs.class || '').split(/\s+/), node.attrs.id || ''].some(name => chromeName.test(name)));
  assert(contract || !chrome.length, 'PERSISTENT_CHROME 检测到常驻播放器或网页顶底栏 ' +
    chrome.map(node => node.attrs.id || node.attrs.class).slice(0, 5).join('、'));
  const viewport = nodes.some(node => node.name === 'meta' && /^viewport$/i.test(node.attrs.name || '') &&
    /\bwidth\s*=\s*device-width\b/i.test(node.attrs.content || ''));
  const css = nodes.filter(node => node.name === 'style').map(node => node.text.replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
  const fluid = /\b(?:width|height|inset|inline-size|block-size)\s*:\s*(?:100%|100(?:d|s|l)?v[wh]|0\b|(?:min|max|clamp)\()/i.test(css);
  const portrait = /@media[^{]*(?:orientation\s*:\s*portrait|max-width|width\s*[<=>]|aspect-ratio)/i.test(css) ||
    fluid && /\b(?:innerWidth|clientWidth|getBoundingClientRect|ResizeObserver|aspect)\b/.test(signal) &&
    /\b(?:resize|ResizeObserver)\b/.test(signal);
  assert(viewport && portrait, 'PORTRAIT_LAYOUT 需要移动端视口与竖屏或流式响应规则');
  return { scripts: code.length, contract };
}

function serveDeck(file) {
  const name = path.basename(file);
  return http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    let route;
    try { route = decodeURIComponent(reqPath); }
    catch { res.writeHead(400).end(); return; }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    if (route === '/favicon.ico' && route !== '/' + name) { res.writeHead(204).end(); return; }
    if (route !== '/' + name && route !== '/') { res.writeHead(404).end(); return; }
    const headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' };
    if (req.method === 'HEAD') { res.writeHead(200, headers).end(); return; }
    const stream = fs.createReadStream(file);
    stream.once('open', () => { res.writeHead(200, headers); stream.pipe(res); });
    stream.once('error', error => {
      if (res.headersSent) res.destroy(error);
      else res.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
    });
    res.once('close', () => stream.destroy());
  });
}

async function listen(server) {
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  return 'http://127.0.0.1:' + server.address().port;
}

async function closeServer(server) {
  if (!server.listening) return;
  const closing = new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  server.closeAllConnections();
  await closing;
}

function removeTemporary(directory) {
  try { fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
  catch (error) { console.warn('临时目录清理提示。' + error.message); }
}

async function selfTest() {
  const valid = `<!doctype html><html><head><meta name=viewport content="width=device-width">
<style>@media (orientation: portrait) { canvas { width:100%; height:100% } }</style></head>
<body><canvas></canvas><div id="ui"><dialog><nav class="navbar"></nav></dialog></div>
<script>
const ctx = document.querySelector('canvas').getContext('webgl2');
class PlaneStage {}
let muted = false;
function note(audio) { const tone = audio.createOscillator(); tone.start(); tone.stop(audio.currentTime + 1); }
window.__deck = { scenes: [{ beats: [{ dur: 1 }] }] };
window.ready = true;
</script></body></html>`;
  assert.equal(staticAudit(valid).scripts, 1);
  const cases = [
    ['注释伪装', '<!doctype html><html><body><!--' + valid + '--></body></html>', /HTML_STRUCTURE/],
    ['默认静音', valid.replace('muted = false', 'muted = true /* let muted = false */'), /DEFAULT_MUTED/],
    ['持续振荡器', valid.replace('tone.stop(audio.currentTime + 1);', 'other.stop(); // tone.stop();\n'), /ENDLESS_OSCILLATOR/],
    ['无限停止时间', valid.replace('audio.currentTime + 1', 'Infinity'), /ENDLESS_OSCILLATOR/],
    ['常驻播放器', valid.replace('<canvas>', '<div class=player-controls></div><canvas>'), /PERSISTENT_CHROME/],
    ['常驻导航栏', valid.replace('<canvas>', '<nav class="navbar"></nav><canvas>'), /PERSISTENT_CHROME/],
    ['Three.js 网格', valid.replace('class PlaneStage {}', 'class PlaneStage {};\nnew THREE.BoxGeometry();'), /HEAVY_3D.*请改用 cinema-slides/],
    ['Three.js 脚本', valid.replace('</head>', '<script src="//cdn.test/three.min.js"></script></head>'), /HEAVY_3D/],
    ['CDN 脚本', valid.replace('</head>', '<script src=https://cdn.test/x.js></script></head>'), /EXTERNAL_RESOURCE/],
    ['CDN 样式', valid.replace('</head>', '<link href="//cdn.test/x.css"></head>'), /EXTERNAL_RESOURCE/],
    ['CDN CSS 导入', valid.replace('<style>', '<style>@import url(https://cdn.test/x.css);'), /EXTERNAL_RESOURCE/],
    ['CDN 动态导入', valid.replace('window.ready = true;', 'window.ready = true; import("https://cdn.test/x.js");'), /EXTERNAL_RESOURCE/],
    ['内联语法', valid.replace('class PlaneStage {}', 'class PlaneStage { method( }'), /JS_SYNTAX/]
  ];
  for (const [name, bad, reason] of cases) assert.throws(() => staticAudit(bad), reason, name);
  const validV5 = valid.replace('<body>', '<body><script type="application/json" id="parallax-contract">' +
    '{"version":5,"duration":2,"proofs":{"portal":{"objectId":"door","at":1,"range":[0,2]}}}</script>');
  const inlineMeshV5 = validV5.replace('class PlaneStage {}', 'class PlaneStage {}; const geometry = () => new THREE.BoxGeometry();');
  assert.equal(staticAudit(inlineMeshV5).contract.version, 5);
  const noProofs = validV5.replace(',"proofs":{"portal":{"objectId":"door","at":1,"range":[0,2]}}', '');
  const pureDom = noProofs.replace(/<canvas><\/canvas>|const ctx = .*\n|class PlaneStage \{\}/g, '');
  assert.deepEqual(staticAudit(pureDom).contract.proofs, {});
  assert.deepEqual(staticAudit(pureDom.replace('"duration":2', '"duration":2,"proofs":{}')).contract.proofs, {});
  assert.throws(() => staticAudit(pureDom.replace('"duration":2', '"duration":2,"proofs":[]')), /V5_PROOFS/);
  const withMainShot = mainShot => pureDom.replace('"duration":2', '"duration":2,"mainShot":' + JSON.stringify(mainShot));
  const mainShot = { range: [0, 2], objectId: 'segment' };
  assert.deepEqual(staticAudit(withMainShot(mainShot)).contract.mainShot, mainShot);
  assert.equal(staticAudit(pureDom).contract.mainShot, undefined);
  const badShots = [
    [null, /V5_MAIN_SHOT 主镜头声明/],
    [{ ...mainShot, range: [1, 1] }, /V5_MAIN_SHOT_RANGE/],
    [{ ...mainShot, range: [0, 2.1] }, /V5_MAIN_SHOT_RANGE/],
    [{ ...mainShot, range: ['0', 2] }, /V5_MAIN_SHOT_RANGE/],
    [{ ...mainShot, objectId: ' ' }, /V5_MAIN_SHOT_OBJECT/],
  ];
  for (const [shot, reason] of badShots) assert.throws(() => staticAudit(withMainShot(shot)), reason);
  assert.throws(() => staticAudit(inlineMeshV5.replace('at":1', 'at":2')), /V5_HANDOFF/);
  assert.throws(() => staticAudit(inlineMeshV5.replace('</head>', '<script src="//cdn.test/three.min.js"></script></head>')),
    /EXTERNAL_RESOURCE/);
  staticAudit(valid.replace('<canvas>', '<!-- <nav class="navbar"></nav><script src=https://cdn.test/three.min.js></script> --><canvas>'));
  staticAudit(valid.replace(/<\/?(?:html|head|body)>/g, ''));
  const template = fs.readFileSync(starter, 'utf8');
  if (!staticAudit(template).contract) {
    staticAudit(template.replace(/<script\b[^>]*\btype="application\/json"[^>]*>[\s\S]*?<\/script>/gi, ''));
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'parallax-route-'));
  const file = path.join(tmp, '审片 名称+百分号%.html');
  let server;
  try {
    fs.writeFileSync(file, valid);
    server = serveDeck(file);
    const origin = await listen(server);
    const response = await fetch(origin + '/' + encodeURIComponent(path.basename(file)) + '?v=4');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /charset=utf-8/i);
    assert.equal(await response.text(), valid);
    assert.equal((await fetch(origin + '/%zz')).status, 400);
    assert.equal((await fetch(origin + '/wrong.html')).status, 404);
  } finally {
    try { if (server) await closeServer(server); }
    finally { removeTemporary(tmp); }
  }
  console.log('自检通过。' + (cases.length + badShots.length + 3) + ' 个静态负例、v4/v5 契约、纯 DOM 及 UTF-8 HTTP 路径。');
}

// Chromium's NUL-delimited CDP pipe needs no debugging port or npm dependency.
function debuggerPipe(child, handleEvent) {
  const pending = new Map();
  let id = 0, buffer = '', failure;
  function fail(error) {
    if (failure) return;
    failure = error;
    for (const entry of pending.values()) entry.reject(error);
    pending.clear();
  }
  child.once('error', fail);
  child.once('exit', (code, signal) => fail(new Error('Chromium 已退出。' + (signal || code))));
  child.stdio[3].on('error', fail);
  child.stdio[4].on('error', fail);
  child.stdio[4].once('end', () => fail(new Error('Chromium 调试管道已关闭')));
  child.stdio[4].setEncoding('utf8');
  child.stdio[4].on('data', chunk => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const packet = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      if (!packet) continue;
      let message;
      try { message = JSON.parse(packet); }
      catch (error) { fail(error); return; }
      const entry = pending.get(message.id);
      if (entry) {
        pending.delete(message.id);
        if (message.error) entry.reject(new Error(entry.method + '。' + message.error.message));
        else entry.resolve(message.result);
      } else if (message.method) handleEvent(message);
    }
  });
  return (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    if (failure) { reject(failure); return; }
    const key = ++id;
    const timer = setTimeout(() => {
      pending.delete(key);
      reject(new Error('CDP 调用超时。' + method));
    }, 15000);
    pending.set(key, {
      method,
      resolve: v => { clearTimeout(timer); resolve(v); },
      reject: e => { clearTimeout(timer); reject(e); }
    });
    child.stdio[3].write(JSON.stringify({ id: key, method, params, sessionId }) + '\0');
  });
}

function chromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    path.join(os.homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
    ...((process.env.PATH || '').split(path.delimiter).filter(Boolean).flatMap(dir =>
      ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].map(name => path.join(dir, name)))),
    ...[process.env.PROGRAMFILES, process.env.LOCALAPPDATA, process.env['PROGRAMFILES(X86)']].filter(Boolean).map(dir =>
      path.join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe'))
  ];
  return candidates.find(candidate => {
    if (!candidate) return false;
    try { fs.accessSync(candidate, fs.constants.X_OK); return fs.statSync(candidate).isFile(); }
    catch { return false; }
  });
}

async function stopChrome(child, exited, send) {
  if (!child) return;
  if (child.pid && child.exitCode === null && child.signalCode === null) {
    if (send) void send('Browser.close').catch(() => {});
    else child.kill('SIGTERM');
  }
  const closed = await Promise.race([exited.then(() => true), delay(1500, false, { ref: false })]);
  if (!closed) {
    child.kill('SIGKILL');
    await exited;
  }
}

function readPixels(png) {
  assert(png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), '需要 Chromium PNG 截图');
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20), type = png[25];
  assert(png[24] === 8 && [2, 6].includes(type) && png[28] === 0, 'Chromium PNG 编码不受支持');
  const channels = type === 2 ? 3 : 4;
  const stride = width * channels, chunks = [];
  for (let at = 8; at + 12 <= png.length;) {
    const length = png.readUInt32BE(at);
    if (png.toString('ascii', at + 4, at + 8) === 'IDAT') chunks.push(png.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  assert.equal(raw.length, (stride + 1) * height, 'PNG 扫描行长度不正确');
  const data = Buffer.alloc(stride * height);
  function paeth(left, top, corner) {
    const p = left + top - corner;
    const a = Math.abs(p - left), b = Math.abs(p - top), c = Math.abs(p - corner);
    return a <= b && a <= c ? left : b <= c ? top : corner;
  }
  for (let y = 0; y < height; y++) {
    const source = y * (stride + 1), offset = y * stride, filter = raw[source];
    assert(filter <= 4, 'PNG 扫描行过滤器无效');
    for (let x = 0; x < stride; x++) {
      const dest = offset + x;
      const left = x >= channels ? data[dest - channels] : 0;
      const top = y ? data[dest - stride] : 0;
      const corner = y && x >= channels ? data[dest - stride - channels] : 0;
      let prediction = 0;
      if (filter === 1) prediction = left;
      else if (filter === 2) prediction = top;
      else if (filter === 3) prediction = (left + top) >> 1;
      else if (filter === 4) prediction = paeth(left, top, corner);
      data[dest] = raw[source + x + 1] + prediction;
    }
  }
  return { width, height, channels, data };
}

function sampleCanvas(image, rect, viewport) {
  const { width, height, channels, data } = image;
  const left = Math.max(0, rect.left * width / viewport.width);
  const right = Math.min(width, rect.right * width / viewport.width);
  const top = Math.max(0, rect.top * height / viewport.height);
  const bottom = Math.min(height, rect.bottom * height / viewport.height);
  assert(right - left > 8 && bottom - top > 8, '舞台缺少可见面积');
  const grid = 144, pixels = new Uint8Array(grid * grid * 3);
  let bright = 0;
  for (let row = 0; row < grid; row++) for (let col = 0; col < grid; col++) {
    const x = Math.floor(left + (col + .5) * (right - left) / grid);
    const y = Math.floor(top + (row + .5) * (bottom - top) / grid);
    const src = (y * width + x) * channels, dst = (row * grid + col) * 3;
    for (let channel = 0; channel < 3; channel++) pixels[dst + channel] = data[src + channel];
    if (Math.max(pixels[dst], pixels[dst + 1], pixels[dst + 2]) >= 10) bright++;
  }
  return { pixels, bright: bright / (grid * grid) };
}

function pixelChange(a, b) {
  let changed = 0, sum = 0;
  for (let i = 0; i < a.pixels.length; i += 3) {
    const difference = Math.max(Math.abs(a.pixels[i] - b.pixels[i]),
      Math.abs(a.pixels[i + 1] - b.pixels[i + 1]), Math.abs(a.pixels[i + 2] - b.pixels[i + 2]));
    if (difference >= 8) changed++;
    sum += difference;
  }
  const count = a.pixels.length / 3;
  return { changed: changed / count, mean: sum / (count * 255) };
}

const hasMotion = delta => delta.changed >= .001 && delta.mean >= .0003;

// Runs before page scripts. Count frames containing actual draws and capture
// driver diagnostics even when an engine handles a compile error itself.
function installBrowserProbe(trackObjects = false) {
  const probe = window.__parallaxAudit = {
    contexts: new Map(), errors: [], compositions: [], cancel: 0, activeFrame: null, pageSamples: []
  };
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (name, ...args) {
    const context = getContext.call(this, name, ...args);
    if (name === 'webgl2' && context && !probe.contexts.has(this)) {
      probe.contexts.set(this, { gl: context, frames: 0, lastFrame: null, samples: [], draws: 0, offscreen: 0,
        framebuffers: new Set(), textures: new Set(), renderbuffers: new Set(), boundFramebuffer: null });
      this.addEventListener('webglcontextlost', () => probe.errors.push('WebGL2 context lost'));
    }
    return context;
  };
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = function (callback) {
    return raf.call(this, time => {
      probe.activeFrame = time;
      const started = trackObjects ? performance.now() : 0;
      try { callback(time); }
      finally {
        if (trackObjects) {
          const cpu = performance.now() - started;
          const add = samples => {
            if (samples.at(-1)?.time === time) { samples.at(-1).cpu += cpu; return; }
            if (samples.length >= 1200) samples.shift();
            samples.push({ time, cpu });
          };
          add(probe.pageSamples);
          for (const record of probe.contexts.values()) {
            if (record.lastFrame === time && record.samples.at(-1)?.time !== time) add(record.samples);
          }
        }
        probe.activeFrame = null;
      }
    });
  };
  const proto = WebGL2RenderingContext.prototype;
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const draw = proto[name];
    proto[name] = function (...args) {
      const result = draw.apply(this, args);
      const record = probe.contexts.get(this.canvas);
      if (trackObjects && record) {
        record.draws++;
        if (record.boundFramebuffer) record.offscreen++;
      }
      if (record && probe.activeFrame !== null && record.lastFrame !== probe.activeFrame) {
        record.frames++;
        record.lastFrame = probe.activeFrame;
      }
      return result;
    };
  }
  if (trackObjects) {
    const bindFramebuffer = proto.bindFramebuffer;
    proto.bindFramebuffer = function (target, framebuffer) {
      const result = bindFramebuffer.call(this, target, framebuffer);
      const record = probe.contexts.get(this.canvas);
      if (record && target !== this.READ_FRAMEBUFFER) record.boundFramebuffer = framebuffer;
      return result;
    };
    for (const [name, key] of [['Framebuffer', 'framebuffers'], ['Texture', 'textures'], ['Renderbuffer', 'renderbuffers']]) {
      const create = proto['create' + name], remove = proto['delete' + name];
      proto['create' + name] = function (...args) {
        const object = create.apply(this, args);
        if (object) probe.contexts.get(this.canvas)?.[key].add(object);
        return object;
      };
      proto['delete' + name] = function (object) {
        const record = probe.contexts.get(this.canvas);
        record?.[key].delete(object);
        if (record?.boundFramebuffer === object && name === 'Framebuffer') record.boundFramebuffer = null;
        return remove.call(this, object);
      };
    }
  }
  for (const [method, check, status, log] of [
    ['compileShader', 'getShaderParameter', 'COMPILE_STATUS', 'getShaderInfoLog'],
    ['linkProgram', 'getProgramParameter', 'LINK_STATUS', 'getProgramInfoLog']
  ]) {
    const run = proto[method];
    proto[method] = function (object) {
      const result = run.call(this, object);
      if (!this[check](object, this[status])) probe.errors.push(method + ' ' + this[log](object));
      return result;
    };
  }
  document.addEventListener('pointercancel', () => probe.cancel++, true);
  for (const event of ['compositionstart', 'compositionupdate', 'compositionend']) {
    document.addEventListener(event, () => probe.compositions.push(event), true);
  }
  probe.isVisible = element => {
    if (!element.getClientRects().length) return false;
    for (let node = element; node; node = node.parentElement) {
      const css = getComputedStyle(node);
      if (node.hidden || css.display === 'none' || css.visibility !== 'visible' || Number(css.opacity) <= .035) return false;
    }
    const r = element.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  };
  probe.stage = () => [...probe.contexts.entries()].filter(([canvas]) => probe.isVisible(canvas))
    .sort(([a], [b]) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
  probe.editor = () => {
    const focused = document.activeElement;
    return focused?.matches('input, textarea, [contenteditable]:not([contenteditable="false"])') && probe.isVisible(focused)
      ? focused : null;
  };
}

function inspectViewport(chromeSource, labelSource, legacy = true) {
  const probe = window.__parallaxAudit;
  const names = new RegExp(chromeSource, 'i'), labels = new RegExp(labelSource, 'i');
  const width = innerWidth, height = innerHeight;
  const chrome = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (el.id === 'ui' || el.matches('script,style,canvas,noscript,template') || !probe.isVisible(el)) continue;
    const css = getComputedStyle(el);
    const transparentEditor = el.closest('#ui') && el.matches('input, textarea, [contenteditable]') &&
      (/^(?:transparent|rgba\([^)]*,\s*0(?:\.0+)?\))$/.test(css.color) || css.getPropertyValue('-webkit-text-fill-color') === 'transparent');
    if (transparentEditor) continue;
    const r = el.getBoundingClientRect();
    const tag = el.localName;
    const named = [el.id, ...el.classList].some(name => names.test(name));
    const role = el.getAttribute('role');
    const nearEdge = r.top <= 36 || r.bottom >= height - 36;
    const fixed = css.position === 'fixed' || css.position === 'sticky';
    const bar = nearEdge && r.width >= width * .58 && r.height <= 88 &&
      (fixed || ['header', 'footer', 'nav'].includes(tag)) &&
      (el.children.length > 0 || Boolean(el.textContent.trim()));
    const navigation = tag === 'nav' || ['navigation', 'banner', 'contentinfo', 'toolbar'].includes(role);
    const button = el.matches('button, [role=button], [role=slider], audio[controls], video[controls]');
    const playback = button && (labels.test([el.getAttribute('aria-label'), el.title, el.textContent.trim()].join(' ')) ||
      fixed || el.closest('#ui') || el.matches('audio, video'));
    const compactEdgePanel = nearEdge && r.height <= 96 && (fixed || navigation);
    const group = !legacy && (bar || compactEdgePanel)
      ? el.querySelectorAll('button, [role=button], [role=slider], audio[controls], video[controls]') : [];
    const commands = group.length > 1 && [...group].filter(control => probe.isVisible(control) &&
      labels.test([control.getAttribute('aria-label'), control.title, control.textContent.trim()].join(' '))).length >= 2;
    const explicitPlayer = [el.id, ...el.classList].some(name =>
      /^(?:player|playback|presenter)[-_](?:chrome|controls|bar|toolbar|progress)/i.test(name));
    const controls = el.matches('audio[controls], video[controls]');
    if (legacy ? named || navigation || bar || playback :
        explicitPlayer || controls && nearEdge || commands ||
        navigation && bar && Boolean(el.querySelector('a[href], button, [role=button]'))) {
      chrome.push(tag + (el.id ? '#' + el.id : '') +
      (el.classList[0] ? '.' + el.classList[0] : ''));
    }
  }
  return {
    width, height, chrome: chrome.slice(0, 8),
    scrollWidth: Math.max(document.body.scrollWidth, document.documentElement.scrollWidth),
    scrollHeight: Math.max(document.body.scrollHeight, document.documentElement.scrollHeight)
  };
}

function inspectFrame(checkFloat, requireGL = true) {
  const probe = window.__parallaxAudit;
  const stage = probe.stage();
  if (!stage) {
    if (requireGL) throw new Error('找不到可见的 WebGL2 舞台画布');
    return { rect: { left: 0, top: 0, right: innerWidth, bottom: innerHeight, width: innerWidth, height: innerHeight },
      viewport: { width: innerWidth, height: innerHeight }, errors: [...probe.errors] };
  }
  const [canvas, record] = stage, { gl } = record;
  const r = canvas.getBoundingClientRect();
  const errors = [...probe.errors];
  let checkedHDR = false, nonFinite = false;
  const target = window.__deck?.stage?.buffers?.live;
  if (checkFloat && target?.fb && gl.isFramebuffer(target.fb) && !gl.isContextLost()) {
    const previous = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    try {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target.fb);
      const type = gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE);
      const format = gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_FORMAT);
      if (format === gl.RGBA && [gl.FLOAT, gl.HALF_FLOAT].includes(type)) {
        checkedHDR = true;
        const values = type === gl.FLOAT ? new Float32Array(target.w * target.h * 4)
          : new Uint16Array(target.w * target.h * 4);
        gl.readPixels(0, 0, target.w, target.h, format, type, values);
        nonFinite = values.some(value => type === gl.FLOAT ? !Number.isFinite(value) : (value & 0x7c00) === 0x7c00);
      }
    } finally {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previous);
    }
  }
  const contexts = requireGL ? [gl] : [...probe.contexts.values()].map(record => record.gl);
  for (const context of contexts) {
    const error = context.getError();
    if (error !== context.NO_ERROR) errors.push('WebGL 0x' + error.toString(16));
  }
  return {
    rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
    viewport: { width: innerWidth, height: innerHeight }, frames: record.frames,
    contextLost: contexts.some(context => context.isContextLost()), errors, checkedHDR, nonFinite
  };
}

function editablePoints() {
  const probe = window.__parallaxAudit;
  const [canvas] = probe.stage() || [];
  if (!canvas) return [];
  const rect = canvas.getBoundingClientRect(), points = [];
  for (const { model, cam } of window.__deck.stage?.hitList || []) {
    if (!model.edit) continue;
    const [l, t, r, b] = model.edit.rect || [0, 0, 1, 1];
    const x = ((l + r) * .5 - .5) * model.w, y = (.5 - (t + b) * .5) * model.h;
    const ray = model.center.map((v, i) => v + model.axes[0][i] * x + model.axes[1][i] * y - cam.pos[i]);
    const dot = axis => axis.reduce((sum, val, i) => sum + val * ray[i], 0);
    const depth = -dot(cam.axes[2]);
    if (depth > .1) points.push([
      rect.left + (.5 + .5 * dot(cam.axes[0]) * cam.projection[0] / depth) * rect.width,
      rect.top + (.5 - .5 * dot(cam.axes[1]) * cam.projection[1] / depth) * rect.height
    ]);
  }
  for (const el of document.querySelectorAll('[data-editable], [data-edit-region], [contenteditable]:not([contenteditable="false"])')) {
    if (!probe.isVisible(el)) continue;
    const r = el.getBoundingClientRect();
    points.push([r.left + r.width * .5, r.top + r.height * .5]);
  }
  return points.filter(([x, y]) => x >= 0 && x < innerWidth && y >= 0 && y < innerHeight);
}

function drawersOpen() {
  return [...document.querySelectorAll('dialog[open], [role=dialog], [data-presenter-drawer], #ui .notes, #ui [role=complementary]')]
    .filter(window.__parallaxAudit.isVisible).length;
}

function browserMeta() {
  const deck = window.__deck, info = deck.info();
  const tests = ['seek', 'trans', 'pointer', 'draw', 'perf', 'resize'];
  const voices = ['piano', 'bass', 'pluck', 'marimba', 'boom', 'noteToFreq', 'schedule',
    'setScene', 'registerTransitionSound', 'metrics'];
  return {
    info,
    scenes: deck.scenes?.map(scene => ({
      beats: scene.beats?.length,
      enterWith: scene.enterWith,
      peakBeat: scene.peakBeat
    })),
    missing: [
      ...['advance', 'back', 'jump', 'setMuted'].filter(name => typeof deck[name] !== 'function'),
      ...tests.filter(name => typeof deck.test?.[name] !== 'function').map(name => 'test.' + name),
      ...voices.filter(name => typeof deck.audio?.[name] !== 'function').map(name => 'audio.' + name),
      ...(['strings', 'swells'].some(name => typeof deck.audio?.[name] === 'function') ? [] : ['audio.strings'])
    ],
    hasState: Boolean(deck.state),
    startupMuted: deck.state?.muted ?? info.muted ?? deck.audio?.muted,
    metrics: deck.audio?.metrics?.()
  };
}

function assertMetrics(metrics, muted) {
  assert(metrics && Number.isFinite(metrics.rms) && Number.isFinite(metrics.peak) &&
    metrics.rms >= 0 && metrics.peak >= metrics.rms - 1e-6 &&
    metrics.muted === muted && typeof metrics.hasPhraseScore === 'boolean',
  'audio.metrics() 返回非法数据。' + JSON.stringify(metrics));
  if (muted) assert(metrics.rms <= .001 && metrics.peak <= .001, '静音后仍有音频信号');
}

const indexLabel = i => String(i + 1).padStart(2, '0');
const filenameLabel = name => String(name).replace(/[^\p{L}\p{N}_-]/gu, '-').slice(0, 72) || 'cut';
const encodedCall = (name, ...values) => name + '(' + values.map(v => JSON.stringify(v)).join(',') + ')';

class Dailies {
  constructor(cdp, out, errors, contract) {
    this.cdp = cdp;
    this.out = out;
    this.errors = errors;
    this.legacy = !contract;
    this.hdrFrames = 0;
    this.shots = 0;
  }

  async evaluate(expression) {
    const result = await this.cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    }
    return result.result.value;
  }

  inPage(fn, ...args) { return this.evaluate(encodedCall('(' + fn.toString() + ')', ...args)); }
  deck(name, ...args) { return this.evaluate(encodedCall('window.__deck.' + name, ...args)); }
  state() { return this.evaluate('window.__deck.state'); }

  assertClean(errors = []) {
    assert.deepEqual([...new Set([...this.errors, ...errors])], [], '控制台、运行时或 WebGL 有错误');
  }

  async until(expression, description, timeout = 10000) {
    const deadline = Date.now() + timeout;
    do {
      this.assertClean();
      const result = await this.evaluate(expression);
      if (result) return result;
      await delay(35);
    } while (Date.now() < deadline);
    throw new Error('等待超时。' + description);
  }

  async seek(act, beat, frac = .8) {
    await this.deck('test.seek', act, beat, frac);
    await this.deck('test.draw', 0);
    const state = await this.state();
    assert(state.act === act && state.beat === beat && !state.transition,
      'test.seek() 未进入目标幕拍。' + JSON.stringify(state));
    if (Number.isFinite(state.frac)) assert(Math.abs(state.frac - frac) <= .002, 'test.seek() 拍内进度不正确');
  }

  async frame(checkFloat = false) {
    const frame = await this.inPage(inspectFrame, checkFloat, this.legacy);
    this.assertClean(frame.errors);
    assert(!frame.contextLost && !frame.nonFinite, '检测到 WebGL 上下文丢失或浮点帧中的 NaN/Infinity');
    if (frame.checkedHDR) this.hdrFrames++;
    return frame;
  }

  async screenshot(name, frame) {
    const view = frame || await this.frame();
    const result = await this.cdp('Page.captureScreenshot', {
      format: 'png', fromSurface: true, captureBeyondViewport: false
    });
    const png = Buffer.from(result.data, 'base64');
    if (name) { fs.writeFileSync(path.join(this.out, name), png); this.shots++; }
    const rect = this.legacy ? view.rect : { left: 0, top: 0, right: view.viewport.width, bottom: view.viewport.height };
    const sample = sampleCanvas(readPixels(png), rect, view.viewport);
    assert(sample.bright >= .0005, (name || '画面取样') + ' 接近全黑');
    return sample;
  }

  async fixedScreenshot(time, name) {
    await this.deck('test.seek', time);
    await this.waitForCompositor();
    const viewport = await this.layout();
    assert(viewport.scrollWidth <= viewport.width + 2 && viewport.scrollHeight <= viewport.height + 2,
      '视口出现溢出。' + JSON.stringify(viewport));
    assert.deepEqual(viewport.chrome, [], '舞台上出现常驻播放器或导航控件');
    return this.screenshot(name, await this.frame());
  }

  waitForCompositor() {
    return this.inPage(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
  }

  layout() { return this.inPage(inspectViewport, chromeName.source, chromeLabel.source, this.legacy); }

  async viewport(width, height, mobile) {
    await this.cdp('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 });
    if (await this.evaluate('typeof window.__deck.test.resize === "function"')) {
      await this.deck('test.resize', width, height, 1);
    }
    const view = await this.layout();
    assert(view.width === width && view.height === height, '视口尺寸异常。' + JSON.stringify(view));
    assert(view.scrollWidth <= width + 2 && view.scrollHeight <= height + 2, '视口出现溢出。' + JSON.stringify(view));
    assert.deepEqual(view.chrome, [], '舞台上出现常驻播放器或导航控件');
  }

  async key(key) {
    const [code, windowsVirtualKeyCode] = {
      n: ['KeyN', 78], m: ['KeyM', 77], Escape: ['Escape', 27], Enter: ['Enter', 13],
      ArrowRight: ['ArrowRight', 39], ArrowLeft: ['ArrowLeft', 37], Home: ['Home', 36], End: ['End', 35]
    }[key];
    const params = { key, code, windowsVirtualKeyCode };
    await this.cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...params });
    await this.cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
  }

  async mouse(type, x, y) {
    const pressed = type === 'mousePressed';
    await this.cdp('Input.dispatchMouseEvent', {
      type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: pressed ? 1 : 0,
      clickCount: type === 'mouseMoved' ? 0 : 1
    });
  }

  async click(x, y) {
    await this.mouse('mouseMoved', x, y);
    await this.mouse('mousePressed', x, y);
    await this.mouse('mouseReleased', x, y);
  }

  async stillFrames(scenes) {
    for (const [width, height, mobile] of [[1280, 720, false], [390, 844, true]]) {
      await this.viewport(width, height, mobile);
      for (const [index, scene] of scenes.entries()) {
        const peak = Number.isInteger(scene.peakBeat) && scene.peakBeat >= 0 && scene.peakBeat < scene.beats
          ? scene.peakBeat : scene.beats - 1;
        await this.seek(index, peak);
        const view = await this.inPage(inspectViewport, chromeName.source, chromeLabel.source);
        assert(view.scrollWidth <= width + 2 && view.scrollHeight <= height + 2, '幕 ' + indexLabel(index) + ' 出现视口溢出');
        assert.deepEqual(view.chrome, [], '幕 ' + indexLabel(index) + ' 出现常驻界面');
        await this.screenshot((mobile ? 'portrait-act' : 'act-') + indexLabel(index) + '.png');
      }
    }
    await this.viewport(1280, 720, false);
  }

  async liveMotion(scenes) {
    const acts = [...new Set([0, scenes.length - 1])];
    let breathing = false, parallax = false;
    for (const act of acts) {
      const beat = scenes[act].beats - 1;
      await this.seek(act, beat, 1);
      await this.deck('jump', act, beat, 1);
      if ((await this.state()).fixed) {
        assert(await this.evaluate('typeof window.__deck.test.resume === "function"'),
          '审片定位后无法恢复自然播放');
        await this.deck('test.resume');
      }
      const start = await this.frame();
      const earlier = await this.screenshot(null, start);
      await delay(520);
      const end = await this.frame();
      const later = await this.screenshot(null, end);
      assert(end.frames > start.frames + 1, '静止间隔内未观察到持续的 rAF WebGL 绘制');
      const live = pixelChange(earlier, later);
      breathing ||= hasMotion(live);

      await this.seek(act, beat, .8);
      await this.deck('test.pointer', -.85, -.5);
      await this.deck('test.draw', 0);
      const left = await this.screenshot();
      await this.deck('test.pointer', .85, .5);
      await this.deck('test.draw', 0);
      const right = await this.screenshot();
      const offset = pixelChange(left, right);
      parallax ||= hasMotion(offset);
      await this.deck('test.pointer', 0, 0);
      console.log('幕 ' + indexLabel(act) + '，静置绘制 ' + (end.frames - start.frames) +
        ' 帧，呼吸变化 ' + (live.changed * 100).toFixed(2) + '%，指针变化 ' + (offset.changed * 100).toFixed(2) + '%。');
    }
    assert(breathing, '静置约 500ms 后画布像素缺少可测变化');
    assert(parallax, '两组固定指针下画布像素缺少可测位移');

    // The deterministic override checks geometry. Real mouse input separately
    // tests that the filtered pointer approaches its target across live frames.
    await this.deck('jump', 0, 0, 1);
    const { rect } = await this.frame();
    const x = rect.left + rect.width * .86, y = rect.top + rect.height * .58;
    await this.evaluate(`(() => {
      const stage = window.__parallaxAudit.stage()[0];
      window.__parallaxAudit.pointerOnMove = null;
      stage.addEventListener('pointermove', () => { window.__parallaxAudit.pointerOnMove = window.__deck.state.pointer; }, { once: true });
    })()`);
    await this.mouse('mouseMoved', x, y);
    const first = await this.until('window.__parallaxAudit.pointerOnMove', '收到真实鼠标事件');
    const gap = Math.abs(first.x - first.sx);
    assert(Number.isFinite(gap) && gap > .015, '真实鼠标事件未体现阻尼');
    await this.until('Math.abs(window.__deck.state.pointer.x - window.__deck.state.pointer.sx) < ' +
      (gap * .42), '阻尼指针在后续帧收敛');
  }

  async cuts(scenes, names) {
    const used = new Set();
    for (let from = 0; from < scenes.length - 1; from++) {
      const to = from + 1;
      const samples = [];
      let name, suffix;
      for (const frac of stripFrames) {
        await this.deck('test.trans', from, to, frac, false);
        await this.deck('test.draw', 0);
        const transition = (await this.state()).transition;
        assert(transition && transition.from === from && transition.to === to &&
          Math.abs(transition.t - frac) < .002 && typeof transition.name === 'string',
        'test.trans() 未定位到相邻幕的指定进度');
        if (!name) {
          name = filenameLabel(transition.name || scenes[to].enterWith);
          suffix = used.has(name) ? '-act' + indexLabel(from) + '-to-act' + indexLabel(to) : '';
          used.add(name);
        }
        const file = 'strip-' + name + suffix + '-' + Math.round(frac * 100) + '.png';
        samples.push(await this.screenshot(file, await this.frame(true)));
      }
      const changingSteps = samples.slice(1).filter((sample, i) => hasMotion(pixelChange(samples[i], sample))).length;
      assert(changingSteps >= 2, '相邻幕 ' + indexLabel(from) + ' → ' + indexLabel(to) + ' 的五帧转场缺少连续演进');
    }
    if (scenes.length < 2) return;
    for (const name of physicalCuts.filter(name => names.includes(name))) {
      await this.deck('test.trans', 0, 1, .5, false, name);
      await this.deck('test.draw', 0);
      const transition = (await this.state()).transition;
      assert(transition?.name === name && Math.abs(transition.t - .5) < .002,
        'test.trans() 的第五参数未选中 ' + name);
      await this.screenshot('trans-' + name + '-50.png', await this.frame(true));
    }
  }

  async navigation(scenes) {
    const multiBeat = scenes.findIndex(scene => scene.beats > 1);
    const act = Math.max(0, multiBeat);
    const targetAct = multiBeat >= 0 || scenes.length === 1 ? act : 1;
    const targetBeat = multiBeat >= 0 ? 1 : 0;
    await this.seek(act, 0, .7);
    await this.deck('advance');
    await this.until('(() => { const s = window.__deck.state; return !s.transition && s.act === ' + targetAct +
      ' && s.beat === ' + targetBeat + '; })()', 'advance() 进入下一拍或幕');
    await this.deck('back');
    await this.until('(() => { const s = window.__deck.state; return !s.transition && s.act === ' + act +
      ' && s.beat === 0; })()', 'back() 回到原拍');
  }

  async pointerCancel() {
    const { rect } = await this.frame();
    const x = rect.left + rect.width * .27, y = rect.top + rect.height * .64;
    const before = await this.state();
    const cancelCount = await this.evaluate('window.__parallaxAudit.cancel');
    await this.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    try {
      await this.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      assert.equal((await this.state()).pointer?.down, true, '拖拽开始后 pointer.down 应为 true');
      await this.cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 16, y, id: 1 }] });
      await this.cdp('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await this.until('window.__parallaxAudit.cancel > ' + cancelCount, '收到 pointercancel');
      const after = await this.state();
      assert(after.pointer?.down === false && before.act === after.act && before.beat === after.beat && !after.transition,
        'pointercancel 未清理拖拽状态，或取消手势触发了推进');
    } finally {
      await this.cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  }

  async editor(scenes) {
    let target;
    for (const [act, scene] of scenes.entries()) {
      for (let beat = 0; beat < scene.beats; beat++) {
        await this.seek(act, beat);
        const [point] = await this.inPage(editablePoints);
        if (point) { target = { act, beat, point }; break; }
      }
      if (target) break;
    }
    if (!target) {
      console.log('作品没有可审计的编辑区域，跳过输入桥回归。');
      return;
    }

    const { act, beat, point } = target;
    const original = await this.screenshot();
    await this.click(...point);
    const editor = 'window.__parallaxAudit.editor()';
    const value = '(() => { const e = ' + editor + '; return e ? (e.value ?? e.textContent) : null; })()';
    await this.until('Boolean(' + editor + ')', '点击平面唤起原生输入桥');
    const expected = '审片输入·层间留字';
    await this.evaluate(`(() => {
      const e = window.__parallaxAudit.editor();
      if (typeof e.setSelectionRange === 'function') e.setSelectionRange(0, e.value.length);
      else { const range = document.createRange(); range.selectNodeContents(e); const selection = getSelection();
        selection.removeAllRanges(); selection.addRange(range); }
      window.__parallaxAudit.compositions.length = 0;
    })()`);
    await this.cdp('Input.imeSetComposition', { text: '审片', selectionStart: 2, selectionEnd: 2 });
    await this.until(`window.__parallaxAudit.compositions.includes('compositionstart')`, '原生输入法开始组合');
    await this.key('n');
    const composing = await this.state();
    assert(composing.act === act && composing.beat === beat && await this.inPage(drawersOpen) === 0,
      '输入组合态误触发演示键');
    await this.cdp('Input.insertText', { text: expected });
    await this.until(`window.__parallaxAudit.compositions.includes('compositionend')`, '原生输入法提交组合');
    assert.equal(await this.evaluate(value), expected, '中文组合提交后的文本不正确');

    await this.evaluate(editor + '?.blur()');
    await this.until('!(' + editor + ')', '失焦撤下输入桥');
    await this.seek(act, beat);
    assert(hasMotion(pixelChange(original, await this.screenshot())), '编辑内容未重绘到 GPU 画布');
    const other = scenes.length > 1 ? (act + 1) % scenes.length : act;
    if (other !== act) {
      await this.deck('jump', other, 0, .8);
      assert.equal((await this.state()).act, other, 'jump() 未进入另一幕');
    }
    await this.seek(act, beat);
    const [reopen] = await this.inPage(editablePoints);
    assert(reopen, '复查时找不到编辑区域');
    await this.click(...reopen);
    await this.until('Boolean(' + editor + ')', '重新打开编辑区域');
    assert.equal(await this.evaluate(value), expected, other === act ? '编辑内容未保留' : '跨幕返回后编辑内容丢失');
    await this.evaluate(editor + '?.blur()');
  }
}

const frameSeconds = 1 / 60;
const audioFrameMs = frameSeconds * 1000;

function pinCorners(points, label, requireQuad = true) {
  assert(Array.isArray(points) && points.length === 4, label + ' 需要四个角');
  const result = points.map(point => Array.isArray(point) ? point : [point?.x, point?.y]);
  assert(result.every(point => point.length === 2 && point.every(Number.isFinite)), label + ' 存在非有限坐标');
  if (requireQuad) {
    const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    const turn = result.map((point, i) => cross(point, result[(i + 1) % 4], result[(i + 2) % 4]));
    assert(turn.every(value => value > .00001) || turn.every(value => value < -.00001),
      label + ' 四边形须有面积且不得交叉');
  }
  return result;
}

function cornerDistance(a, b) {
  return Math.max(...a.map(([x, y], i) => Math.hypot(x - b[i][0], y - b[i][1])));
}

function pinHandoff(state, label, active = null) {
  return {
    parent: pinCorners(state.parentCorners, label + ' parent', active == null || active === 'parent'),
    child: pinCorners(state.childCorners, label + ' child', active == null || active === 'child'),
    parentVelocity: pinCorners(state.parentVelocity, label + ' parent velocity', false),
    childVelocity: pinCorners(state.childVelocity, label + ' child velocity', false),
  };
}

function proofFrame(snapshot, name, proof, time) {
  assert(Number.isFinite(snapshot?.time) && Math.abs(snapshot.time - time) < 1e-5, 'V5_SEEK 固定时刻未命中 ' + time);
  const state = snapshot[name];
  const label = name + ' ' + proof.objectId + ' @ ' + time.toFixed(4);
  assert(state?.id === proof.objectId, 'V5_OBJECT 缺少 ' + label);
  if (name === 'portal') {
    const { phase, framebuffer } = state;
    assert(phase === (time < proof.at ? 'parent' : 'child'), label + ' 的交接阶段不正确');
    const nearHandoff = Math.abs(time - proof.at) <= 1 / 600 + 1e-8;
    // Away from the seam, the inactive projection has no sampling footprint.
    const pinned = pinHandoff(state, label, nearHandoff ? null : phase);
    assert(cornerDistance(pinned[phase], pinCorners(state.corners, label + ' active')) < 1e-5,
      label + ' 绘制角点和当前有效投影不一致');
    return { time, phase, ...pinned, framebuffer };
  }
  const corners = pinCorners(state.corners, label);
  if (name === 'chain') {
    const { layer, depth, speed, visibleLayers, handoff } = state;
    assert(Number.isSafeInteger(layer) && layer === Math.floor(depth) && Number.isFinite(speed) && speed >= 0,
      label + ' 缺少有效的层级与速度');
    assert(Array.isArray(visibleLayers) && visibleLayers.length > 0 &&
      new Set(visibleLayers.map(level => level?.id)).size === visibleLayers.length &&
      visibleLayers.every(level => typeof level?.id === 'string' && level.id &&
        Number.isSafeInteger(level.index) && Number.isFinite(level.scale) && level.scale > 0),
    label + ' 缺少有效的同帧可见层');
    assert(Number.isSafeInteger(handoff?.layer), label + ' 缺少最近交接层');
    return { time, corners, layer, depth, speed, visibleLayers,
      handoff: { layer: handoff.layer, ...pinHandoff(handoff, label + ' handoff') } };
  }
  return { time, corners, reflection: state.reflection ?? null };
}

function handoffContinuity(seam, errorTag) {
  const positionErrorPx = cornerDistance(seam.parent, seam.child);
  const velocityErrorPxPerSecond = cornerDistance(seam.parentVelocity, seam.childVelocity);
  assert(positionErrorPx < 1, errorTag + '_POSITION 交接的最坏角点偏差 ' + positionErrorPx.toFixed(4) + ' CSS px');
  assert(velocityErrorPxPerSecond * frameSeconds < 1,
    errorTag + '_VELOCITY 交接每帧的最坏速度偏差 ' + (velocityErrorPxPerSecond * frameSeconds).toFixed(4) + ' CSS px');
  return { positionErrorPx, velocityErrorPxPerSecond };
}

function proofContinuity(name, proof, frames) {
  if (name === 'portal') {
    const seam = frames.find(frame => frame.time === proof.at);
    const continuity = handoffContinuity(seam, 'V5_PORTAL');

    // Compare reported velocity to independently differenced corners on both sides
    // of the seam. A consistent zero velocity cannot mask a moving entrance.
    const index = frames.indexOf(seam);
    const previous = frames[index - 1], next = frames[index + 1];
    const interval = next.time - previous.time;
    for (const side of ['parent', 'child']) {
      const estimate = previous[side].map(([x, y], i) => [
        (next[side][i][0] - x) / interval, (next[side][i][1] - y) / interval
      ]);
      assert(cornerDistance(estimate, seam[side + 'Velocity']) * frameSeconds < 1,
        'V5_PORTAL_DERIVATIVE ' + side + ' 投影位置与申报角点速度不一致');
    }
    assert(frames.some(frame => frame.framebuffer?.width > 0 && frame.framebuffer?.height > 0),
      'V5_PORTAL_TARGET 未申报子场景绘制尺寸');
    assert(new Set(frames.map(frame => frame.phase)).size >= 2, 'V5_PORTAL_PHASE 没有观察到接管前后的阶段变化');
    assert(frames.some(frame => cornerDistance(frame.parent, seam.parent) >= 2),
      'V5_PORTAL_MOTION 入口四角在整个镜头中未显著移动');
    return continuity;
  }
  if (name === 'chain') {
    const crossed = new Set();
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1].layer, b = frames[i].layer;
      if (a !== b) crossed.add(Math.max(a, b));
    }
    assert(crossed.size > 0, 'V5_CHAIN_LAYER 镜头没有越过任何一层');
    assert(frames.some(frame => frame.visibleLayers.length >= 2) && frames.some(frame => frame.speed > .00001),
      'V5_CHAIN_LIVE 嵌套需要多个同帧活层与可测速度');
    const handoffs = [...crossed].map(layer => {
      const sampled = frames.filter(frame => frame.handoff.layer === layer);
      assert(sampled.length, 'V5_CHAIN_HANDOFF 缺少跨层数据 ' + layer);
      return { layer, ...handoffContinuity(sampled.reduce((closest, frame) =>
        Math.abs(frame.depth - layer) < Math.abs(closest.depth - layer) ? frame : closest).handoff, 'V5_CHAIN') };
    });
    return { crossedLayers: crossed.size, handoffs, peakVisibleLayers: Math.max(...frames.map(frame => frame.visibleLayers.length)) };
  }
  assert(frames.some(frame => cornerDistance(frame.corners, frames[0].corners) >= 2),
    'V5_WORLD_MOTION 世界锚点在整个镜头中未显著移动');
  return { reflection: frames.some(frame => frame.reflection === true) };
}

function sampleTimes(range, handoff) {
  const [start, end] = range;
  const frames = Math.ceil((end - start) / frameSeconds);
  const times = Array.from({ length: frames + 1 }, (_, i) => i === frames ? end : start + i * frameSeconds);
  if (handoff != null) {
    // Nearest symmetric probes verify the seam even when it is off the 60 Hz grid.
    const delta = Math.min(1 / 600, (handoff - start) / 2, (end - handoff) / 2);
    times.push(handoff - delta, handoff, handoff + delta);
  }
  return times.sort((a, b) => a - b).filter((time, i, all) => i === 0 ||
    time === handoff || time - all[i - 1] > 1e-8);
}

async function seekSamples(times) {
  const test = window.__deck.test, frames = [];
  for (const time of times) {
    await test.seek(time);
    frames.push(test.snapshot());
  }
  return frames;
}

function resourceReading() {
  const records = [...window.__parallaxAudit.contexts.values()];
  const count = key => records.reduce((total, record) => total + record[key].size, 0);
  const draws = key => records.reduce((total, record) => total + record[key], 0);
  const resources = window.__deck.test.snapshot()?.resources;
  return { framebuffers: count('framebuffers'), textures: count('textures'), renderbuffers: count('renderbuffers'),
    resources, draws: draws('draws'), offscreen: draws('offscreen') };
}

function playbackReading(reset = false) {
  const probe = window.__parallaxAudit, records = [...probe.contexts.values()];
  if (reset) probe.pageSamples.length = 0;
  const byTime = new Map(), renderers = new Set();
  for (const record of records) {
    if (reset) record.samples.length = 0;
    for (const { time, cpu } of record.samples) byTime.set(time, Math.max(byTime.get(time) ?? 0, cpu));
    const gl = record.gl, debug = gl.getExtension('WEBGL_debug_renderer_info');
    renderers.add(debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  }
  return { drawSamples: [...byTime].sort((a, b) => a[0] - b[0]).map(([time, cpu]) => ({ time, cpu })),
    pageSamples: probe.pageSamples, renderers: [...renderers] };
}

function distribution(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = percentile => sorted[Math.ceil(sorted.length * percentile) - 1] ?? null;
  return { p50: at(.5), p95: at(.95), max: sorted.at(-1) ?? null };
}

async function checkV5Playback(audit, duration, range) {
  const [start, end] = range;
  const movement = Math.min((end - start) / 5, .065);
  const backwardsMovement = Math.min(duration * .34, .65);
  await audit.inPage(playbackReading, true);
  await audit.deck('test.play', { from: start, direction: 1 });
  await audit.until('window.__deck.test.snapshot().time >= ' + (start + movement), '镜头连续正向播放');
  await audit.deck('test.pause');
  await audit.waitForCompositor();
  const earlier = await audit.screenshot('live-start.png');
  await audit.inPage(playbackReading, true);
  await audit.deck('test.play', { direction: 1 });
  const timeout = Math.min(30000, Math.ceil((end - start + 4) * 1000));
  await audit.until('window.__deck.test.snapshot().time >= ' + end, '镜头正向跑过画面变化区间', timeout);
  const playback = await audit.inPage(playbackReading);
  await audit.deck('test.pause');
  await audit.waitForCompositor();
  const later = await audit.screenshot('live-end.png');
  assert(hasMotion(pixelChange(earlier, later)), 'V5_LIVE 实际连续播放缺少画面演进');

  await audit.deck('test.play', { from: duration, direction: -1 });
  await audit.until('window.__deck.test.snapshot().time <= ' + (duration - backwardsMovement), '镜头连续回退播放');
  await audit.deck('test.pause');
  const pause = await audit.deck('test.snapshot');
  await delay(120);
  const held = await audit.deck('test.snapshot');
  assert(!held.playing && Math.abs(held.time - pause.time) < 1e-5, 'V5_PAUSE 暂停后播放位置仍在推进');
  const samples = playback.drawSamples.length >= 2 ? playback.drawSamples : playback.pageSamples;
  const intervals = samples.slice(1).map((frame, i) => frame.time - samples[i].time);
  return { frames: samples.length, webglFrames: playback.drawSamples.length, renderers: playback.renderers,
    source: samples === playback.drawSamples ? 'webgl' : 'animation-frame', frameBudgetMs: audioFrameMs,
    frameIntervalMs: distribution(intervals), drawCallbackMs: distribution(samples.map(frame => frame.cpu)),
    overBudgetRatio: intervals.length ? intervals.filter(ms => ms > audioFrameMs + .5).length / intervals.length : null };
}

async function checkV5Navigation(audit, duration) {
  const sample = 'window.__deck.test.snapshot()';
  const nav = await audit.evaluate('window.__deck.chapters');
  const chapters = Array.isArray(nav) ? nav : null;
  const goal = chapters?.find(time => Number.isFinite(time) && time > 0) ?? duration;
  const from = Math.max(0, goal - 1.2);
  await audit.deck('test.seek', from);
  await audit.key('ArrowRight');
  await audit.until(sample + '.time > 0', '右键推进演出');
  const timeout = Math.min(30000, Math.ceil((duration + 2) * 1000));
  const landed = await audit.until('(' + sample + '.holding && !' + sample + '.playing) ? ' + sample + ' : null',
    '右键落在演讲拍', timeout);
  if (chapters) assert(Math.abs(landed.time - goal) < 1e-5, 'V5_NAVIGATION 右键未停在预期章节');
  await delay(140);
  const later = await audit.deck('test.snapshot');
  assert(later.holding && !later.playing && Math.abs(landed.time - later.time) < 1e-5 &&
    Number.isFinite(landed.ambientTime) && later.ambientTime > landed.ambientTime,
  'V5_HOLD 落拍期间叙事位置须保持且环境时间须继续');
  const backFrom = Math.min(landed.time, 1.2);
  if (backFrom !== landed.time) await audit.deck('test.seek', backFrom);
  await audit.key('ArrowLeft');
  await audit.until(sample + '.time < ' + backFrom, '左键回到前一拍');
  await audit.until('(' + sample + '.holding && ' + sample + '.time < 1e-5)', '左键停止于前一拍', timeout);
  await audit.key('Home');
  assert(Math.abs((await audit.deck('test.snapshot')).time) < 1e-5, 'V5_NAVIGATION Home 未返回首帧');
  await audit.key('End');
  assert(Math.abs((await audit.deck('test.snapshot')).time - duration) < 1e-5, 'V5_NAVIGATION End 未抵达末帧');
  return { forwardLanding: landed.time, ambientDuringHold: later.ambientTime - landed.ambientTime };
}

async function checkV5Resources(audit, proofs) {
  const warmup = proofs.flatMap(proof => stripFrames.map(fraction => proof.range[0] +
    (proof.range[1] - proof.range[0]) * fraction));
  await audit.inPage(seekSamples, warmup);
  const initial = await audit.inPage(resourceReading);
  const sequence = [...warmup, ...[...warmup].reverse()];
  const rounds = Math.max(12, Math.ceil(180 / sequence.length));
  const readings = [];
  for (let i = 0; i < rounds; i += 1) {
    await audit.inPage(seekSamples, sequence);
    readings.push(await audit.inPage(resourceReading));
  }
  const final = readings.at(-1);
  const settled = readings.slice(-Math.floor(rounds / 2));
  const baseline = settled[0];
  const nativeKeys = ['framebuffers', 'textures', 'renderbuffers'];
  assert(final.draws > initial.draws, 'V5_GL_DRAW 长跑中没有 WebGL 绘制');
  for (const key of nativeKeys) {
    assert(settled.every(reading => reading[key] === baseline[key]),
      'V5_GPU_RESOURCES 重复相同镜头时未达到稳定资源用量 ' + key);
  }
  assert(baseline.resources && ['liveTargets', 'peakTargets', 'targetBytes', 'allocations', 'releases'].every(key =>
    settled.every(reading => Number.isFinite(reading.resources?.[key]) && reading.resources[key] >= 0)),
  'V5_POOL_STATS 缺少可核对的渲染目标池统计');
  for (const key of ['liveTargets', 'targetBytes']) {
    assert(settled.every(reading => reading.resources[key] === baseline.resources[key]),
      'V5_POOL_GROWTH 重复相同镜头时目标池持续增长 ' + key);
  }
  return { renderedSeeks: rounds * sequence.length, initial, final,
    peakFramebuffers: Math.max(initial.framebuffers, ...readings.map(reading => reading.framebuffers)),
    offscreenDraws: final.offscreen - initial.offscreen };
}

async function checkV5Audio(audit, proof, duration) {
  const [from, to] = proof?.range ?? [0, Math.min(duration, 6)];
  const before = await audit.deck('audio.metrics');
  assertMetrics(before, false);
  await audit.key('Home');
  await audit.until('window.__deck.audio.metrics().state === "running"', '可信键盘输入解锁声音');
  await audit.deck('test.play', { from, direction: 1 });

  const events = new Map();
  let maxRms = 0, maxPeak = 0, audibleScore = false, hasScore = before.hasPhraseScore;
  let peakEnergyAt = from;
  const deadline = Date.now() + (to - from + 4) * 1000;
  while (Date.now() < deadline) {
    const { metrics, time, silent } = await audit.inPage(() => {
      const { time, silent } = window.__deck.test.snapshot();
      return { time, silent, metrics: window.__deck.audio.metrics() };
    });
    assertMetrics(metrics, false);
    hasScore ||= metrics.hasPhraseScore;
    audibleScore ||= metrics.hasPhraseScore && silent !== true;
    if (metrics.rms > maxRms) {
      maxRms = metrics.rms;
      peakEnergyAt = time;
    }
    maxPeak = Math.max(maxPeak, metrics.peak);
    for (const event of metrics.events || []) {
      if (event.status === 'scheduled' && proof?.eventTypes.includes(event.type) && event.time >= from && event.time <= to) {
        events.set(event.id || event.type + '@' + event.time, event);
      }
    }
    if (time >= to) break;
    await delay(25);
  }
  const reached = (await audit.deck('test.snapshot')).time;
  await audit.deck('test.pause');
  assert(reached >= to - 1e-5, 'V5_AUDIO_PLAY 声画证明区间未完整播放');
  assert(maxPeak < .995 && (!(proof || audibleScore) || maxRms >= .001), 'V5_AUDIO_SIGNAL 声轨实际能量过低或削波');
  const active = [...events.values()];
  for (const type of proof?.eventTypes ?? []) {
    assert(active.some(event => event.type === type), 'V5_AUDIO_EVENT 未观察到浏览器调度 ' + type);
  }
  for (const event of active) {
    assert(['visualAt', 'scheduledAt', 'estimatedOutputAt', 'errorMs'].every(key => Number.isFinite(event[key])),
      'V5_AUDIO_TIMING 事件缺少视觉或音频时钟时间戳 ' + event.type);
    const estimate = event.estimatedOutputAt - event.visualAt;
    assert(Math.abs(event.errorMs - estimate) < .01, 'V5_AUDIO_TIMING 事件时间戳与申报偏差不一致 ' + event.type);
    assert(Math.abs(estimate) <= audioFrameMs, 'V5_AUDIO_SYNC 估计输出偏差超过一帧 ' + event.type + ' ' + estimate.toFixed(2) +
      'ms。' + JSON.stringify(event));
  }
  await audit.deck('test.play', { from: Math.max(0, peakEnergyAt - .65), direction: 1 });
  await audit.key('m');
  await audit.until('(() => { const { muted, rms, peak } = window.__deck.audio.metrics(); return muted && rms <= .001 && peak <= .001; })()',
    '静音后分析仪归零');
  await audit.deck('test.pause');
  await audit.key('m');
  assertMetrics(await audit.deck('audio.metrics'), false);
  return { maxRms, maxPeak, hasScore, gestureUnlocked: true, mutedReachesSilence: true,
    maxEstimatedErrorMs: active.length ? Math.max(...active.map(event => Math.abs(event.errorMs))) : null, events: active };
}

function assertFixedTime(snapshot, time) {
  assert(Number.isFinite(snapshot.time) && Math.abs(snapshot.time - time) < 1e-5 &&
    snapshot.playing === false && snapshot.holding === false && Math.abs(snapshot.ambientTime - time) < 1e-5,
  'V5_SEEK 定帧后的叙事时间和环境时间须匹配 ' + time);
}

async function captureV5MainShot(audit, device, mainShot, duration) {
  const [start, end] = mainShot.range;
  const midpoint = start + (end - start) / 2;
  const chapterStops = await audit.evaluate('window.__deck.chapters');
  const chapters = Array.isArray(chapterStops) ? chapterStops.filter(time =>
    Number.isFinite(time) && time >= 0 && time <= duration).sort((a, b) => a - b) : [];
  const previous = chapters.findLast(time => time < start - 1e-5);
  const next = chapters.find(time => time > end + 1e-5);
  const moments = [
    { role: 'previous-beat', time: previous },
    { role: 'start', time: start },
    { role: 'middle', time: midpoint },
    { role: 'end', time: end },
    { role: 'next-beat', time: next },
  ];
  const frames = [];
  for (const { role, time } of moments) {
    if (time === undefined) continue;
    const file = device + '-main-' + role + '.png';
    await audit.fixedScreenshot(time, file);
    assertFixedTime(await audit.deck('test.snapshot'), time);
    frames.push({ role, time, file });
  }

  await audit.inPage(playbackReading, true);
  const shotDurationMs = (end - start) * 1000;
  const sampleAt = time => '(() => { const { time, playing } = window.__deck.test.snapshot(); return time >= ' +
    time + ' ? { time, playing, observedAt: performance.now() } : null; })()';
  const timeout = Math.ceil(shotDurationMs + 6000);
  let launch, half, finish;
  try {
    launch = await audit.inPage(async from => {
      const test = window.__deck.test;
      await test.play({ from, direction: 1 });
      const { time, playing } = test.snapshot();
      return { time, playing, observedAt: performance.now() };
    }, start);
    assert(launch.playing === true && Math.abs(launch.time - start) < 1e-5,
      'V5_MAIN_SHOT_PLAY ' + device + ' 未从声明的起点开始播放');
    half = await audit.until(sampleAt(midpoint), device + ' 主镜头播放至中段', timeout);
    finish = await audit.until(sampleAt(end), device + ' 主镜头播放至末段', timeout);
  } finally {
    await audit.deck('test.pause');
  }
  const elapsedMs = finish.observedAt - launch.observedAt;
  const midpointObservedAt = half.playing && half.time < end ? half.time : null;
  // Four 35 ms CDP poll intervals leave room to observe a live sample within the shot.
  const canSampleMidpoint = shotDurationMs >= 140;
  if (canSampleMidpoint) {
    assert(midpointObservedAt !== null, 'V5_MAIN_SHOT_PROGRESS ' + device + ' 缺少主镜头中段实时推进记录');
    assert(elapsedMs >= shotDurationMs - 70,
      'V5_MAIN_SHOT_DURATION ' + device + ' 主镜头播放耗时短于声明区间 ' + elapsedMs.toFixed(1) + ' ms');
  }
  const { drawSamples, pageSamples } = await audit.inPage(playbackReading);
  await audit.frame();
  return {
    playback: {
      from: launch.time, to: finish.time, elapsedMs, frames: pageSamples.length, webglFrames: drawSamples.length,
      midpointObservedAt, coverage: canSampleMidpoint ? 'sampled' : 'limited',
    },
    neighboringBeats: { previous: previous ?? null, next: next ?? null },
    frames,
  };
}

async function dailiesV5(audit, contract) {
  assert(await audit.evaluate('["seek","play","pause","snapshot","step"].every(name => typeof window.__deck.test[name] === "function")'),
    'V5_API 缺少 test.seek、play、pause、snapshot 或 step');
  assert.equal(await audit.evaluate('window.__deck.duration'), contract.duration, 'V5_API 运行时与静态契约片长不一致');
  await audit.deck('test.pause');
  const proofs = Object.entries(contract.proofs).filter(([name]) => name !== 'audio');
  const mainShot = contract.mainShot ? {
    status: 'captured', review: 'manual', objectId: contract.mainShot.objectId, range: contract.mainShot.range, devices: {},
  } : { status: 'not-declared', review: 'manual' };
  const report = { version: 5, device: {}, mainShot, navigation: null, performance: null, resources: null, audio: null };
  const baseTimes = stripFrames.map(fraction => contract.duration * fraction);
  const viewports = [['desktop', 1280, 720, false], ['portrait', 390, 844, true]];
  let playbackRange;
  for (const [device, width, height, mobile] of viewports) {
    await audit.viewport(width, height, mobile);
    report.device[device] = {};
    const baseStrip = [];
    for (const [index, time] of baseTimes.entries()) {
      baseStrip.push(await audit.fixedScreenshot(time, device + '-base-' + Math.round(stripFrames[index] * 100) + '.png'));
      assertFixedTime(await audit.deck('test.snapshot'), time);
    }
    const deltas = baseStrip.slice(1).map((sample, i) => pixelChange(baseStrip[i], sample));
    const changing = deltas.filter(hasMotion).length;
    assert(changing >= 2, 'V5_LIVE ' + device + ' 固定时刻实拍缺少连续画面演进');
    if (device === 'desktop') {
      const strongest = deltas.reduce((best, delta, index) => delta.mean > deltas[best].mean ? index : best, 0);
      playbackRange = [baseTimes[strongest], baseTimes[strongest + 1]];
    }
    const repeated = pixelChange(baseStrip[2], await audit.fixedScreenshot(baseTimes[2]));
    assert(repeated.changed < .001 && repeated.mean < .0003,
      'V5_DETERMINISM ' + device + ' 正向与回退定位同一时刻的实拍画面不同');
    report.device[device].base = { changingIntervals: changing, repeatPixelChange: repeated };
    for (const [name, proof] of proofs) {
      const before = await audit.inPage(resourceReading);
      const times = sampleTimes(proof.range, proof.at);
      const frames = [];
      for (let i = 0; i < times.length; i += 16) {
        const batch = times.slice(i, i + 16);
        const readings = await audit.inPage(seekSamples, batch);
        frames.push(...readings.map((snapshot, j) => proofFrame(snapshot, name, proof, batch[j])));
      }
      const continuity = proofContinuity(name, proof, frames);
      const after = await audit.inPage(resourceReading);
      if (name === 'portal' || continuity.reflection) {
        assert(after.offscreen > before.offscreen, 'V5_OFFSCREEN ' + device + ' ' + name + ' 需要真实的离屏场景绘制');
        continuity.offscreenDraws = after.offscreen - before.offscreen;
      }
      const anchors = [times[0], proof.at ?? times[Math.floor(times.length / 2)], times.at(-1)];
      const reverse = await audit.inPage(seekSamples, [...anchors].reverse());
      for (let i = 0; i < anchors.length; i++) {
        const time = anchors[i];
        const frame = proofFrame(reverse[anchors.length - i - 1], name, proof, time);
        assert.deepEqual(frame, frames.find(candidate => candidate.time === time),
          'V5_DETERMINISM 正放与回退定位结果不同 ' + name + ' @ ' + time);
      }
      const strip = [];
      for (const fraction of stripFrames) {
        const time = proof.range[0] + (proof.range[1] - proof.range[0]) * fraction;
        strip.push(await audit.fixedScreenshot(time, device + '-' + name + '-' + Math.round(fraction * 100) + '.png'));
      }
      const changing = strip.slice(1).filter((sample, i) => hasMotion(pixelChange(strip[i], sample))).length;
      assert(changing >= 2, 'V5_VISUAL_CHANGE ' + device + ' 的 ' + name + ' 五帧胶片缺少连续演进');
      report.device[device][name] = { ...continuity, changingStripIntervals: changing, frames };
      console.log(device + ' ' + name + '，审计 ' + frames.length + ' 个对象帧，实拍 ' + strip.length + ' 帧。');
    }
  }
  await audit.viewport(1280, 720, false);
  report.navigation = await checkV5Navigation(audit, contract.duration);
  report.performance = await checkV5Playback(audit, contract.duration, playbackRange);
  if (proofs.length && report.performance.renderers.length) {
    report.resources = await checkV5Resources(audit, proofs.map(([, proof]) => proof));
  }
  if (contract.proofs.portal || Object.values(report.device.desktop).some(proof => proof.reflection)) {
    assert(report.resources?.offscreenDraws > 0, 'V5_OFFSCREEN 需要真实的离屏场景绘制');
  }
  report.audio = await checkV5Audio(audit, contract.proofs.audio, contract.duration);
  if (contract.mainShot) {
    for (const [device, width, height, mobile] of viewports) {
      await audit.viewport(width, height, mobile);
      mainShot.devices[device] = await captureV5MainShot(audit, device, contract.mainShot, contract.duration);
    }
  }
  await audit.frame();
  audit.assertClean();
  fs.writeFileSync(path.join(audit.out, 'report-v5.json'), JSON.stringify(report, null, 2) + '\n');
  const p95 = report.performance.frameIntervalMs.p95;
  console.log('v5 浏览器审片通过。实拍 ' + audit.shots + ' 张。' +
    (p95 == null ? '' : '帧间隔 p95 ' + p95.toFixed(2) + ' ms。') + audit.out);
  console.log(contract.mainShot ? '已取证桌面和竖屏主镜头及相邻小拍，创作结论待人工审片。' :
    '已完成基础工程审片。作品缺少主镜头声明。');
}

async function dailies(file, out, contract) {
  const binary = chromeExecutable();
  assert(binary, '宿主未找到 Chromium，可用 CHROME_PATH 指定可执行文件');
  fs.mkdirSync(out, { recursive: true });
  const server = serveDeck(file);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'parallax-cdp-'));
  let child, exited, send;
  try {
    const origin = await listen(server);
    const url = origin + '/' + encodeURIComponent(path.basename(file));
    child = spawn(binary, [
      '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--remote-debugging-pipe',
      '--user-data-dir=' + profile, 'about:blank'
    ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
    exited = new Promise(resolve => {
      child.once('exit', resolve);
      child.once('error', () => { if (!child.pid) resolve(); });
    });
    const errors = [];
    let auditedSession;
    send = debuggerPipe(child, ({ sessionId, method, params }) => {
      if (sessionId !== auditedSession || !params) return;
      if (method === 'Runtime.exceptionThrown') {
        errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
      } else if (method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(params.type)) {
        errors.push(params.args.map(a => a.value ?? a.description).join(' ') || 'console.' + params.type);
      } else if (method === 'Log.entryAdded' && (params.entry.level === 'error' ||
          /(?:shader|program).*(?:failed|error)|(?:failed|error).*shader/i.test(params.entry.text))) {
        errors.push(params.entry.text);
      } else if (method === 'Network.requestWillBeSent') {
        const requested = params.request.url;
        if (requested !== url && requested !== origin + '/favicon.ico' && !/^(?:data:|blob:|about:)/i.test(requested)) {
          errors.push('引用了 HTML 之外的资源。' + requested);
        }
      }
    });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    auditedSession = sessionId;
    const cdp = (method, params) => send(method, params, sessionId);
    for (const domain of ['Page', 'Runtime', 'Log', 'Network']) await cdp(domain + '.enable');
    await cdp('Page.addScriptToEvaluateOnNewDocument', {
      source: encodedCall('(' + installBrowserProbe.toString() + ')', Boolean(contract))
    });
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, mobile: false, deviceScaleFactor: 1 });
    const navigation = await cdp('Page.navigate', { url });
    assert(!navigation.errorText, '打开审片页失败。' + navigation.errorText);
    const audit = new Dailies(cdp, out, errors, contract);
    await audit.until('Boolean(window.ready && window.__deck?.test)', 'window.ready');
    if (contract) { await dailiesV5(audit, contract); return; }
    const { info, scenes, missing, hasState, startupMuted, metrics } = await audit.inPage(browserMeta);
    assert(!missing.length && hasState, '缺少 v4 运行时接口。' + missing.join('、'));
    assert(scenes?.length && scenes.every(scene => Number.isInteger(scene.beats) && scene.beats > 0), 'scenes 缺少可定位的幕拍');

    // The Stage A template reports muted rather than a separate defaultMuted key.
    // The first reading occurs before any trusted input, so it has startup semantics.
    const defaultMuted = Object.hasOwn(info, 'defaultMuted') ? info.defaultMuted : startupMuted;
    assert(defaultMuted === false && startupMuted === false && (info.muted ?? false) === false,
      'info().defaultMuted 或启动状态为静音');
    assert.equal(info.hasPhraseScore, true, 'info().hasPhraseScore 未显示已装载乐句');
    assertMetrics(metrics, false);

    await audit.stillFrames(scenes);
    await audit.liveMotion(scenes);
    await audit.cuts(scenes, Array.isArray(info.transitions) ? info.transitions : []);
    await audit.navigation(scenes);
    await audit.pointerCancel();
    assert.equal(await audit.inPage(drawersOpen), 0, '备注抽屉在静置时应关闭');
    await audit.key('n');
    await audit.until(encodedCall('(' + drawersOpen.toString() + ')') + ' > 0', 'N 打开备注抽屉');
    await audit.key('Escape');
    await audit.until(encodedCall('(' + drawersOpen.toString() + ')') + ' === 0', 'Escape 关闭抽屉');
    await audit.deck('setMuted', true);
    await audit.until(`(() => { const m = window.__deck.audio.metrics(); return m.muted === true && m.rms <= .001 && m.peak <= .001; })()`,
      'setMuted(true) 生效');
    assertMetrics(await audit.deck('audio.metrics'), true);
    await audit.deck('setMuted', false);
    assertMetrics(await audit.deck('audio.metrics'), false);
    await audit.editor(scenes);
    await audit.frame();
    audit.assertClean();
    console.log('浏览器审片通过。输出 ' + audit.shots + ' 张 PNG，读取 ' + audit.hdrFrames + ' 个浮点帧。' + out);
  } finally {
    try { await stopChrome(child, exited, send); }
    finally {
      try { await closeServer(server); }
      finally { removeTemporary(profile); }
    }
  }
}

async function main(args) {
  if (args.length === 1 && args[0] === '--self-test') { await selfTest(); return; }
  const [deck, ...options] = args;
  assert(deck && !deck.startsWith('--'), '用法。node scripts/verify-parallax.mjs <文件.html> [--browser [--out <目录>]] 或 --self-test');
  const file = path.resolve(deck);
  let browser = false, out;
  for (let i = 0; i < options.length; i++) {
    const flag = options[i];
    if (flag === '--browser') browser = true;
    else if (flag === '--out') {
      assert(options[i + 1] && !options[i + 1].startsWith('--'), '--out 需要目录参数');
      out = path.resolve(options[++i]);
    } else throw new Error('未知参数。' + flag);
  }
  const result = staticAudit(fs.readFileSync(file, 'utf8'));
  console.log('静态门禁通过。已编译 ' + result.scripts + ' 段内联脚本。');
  if (browser) await dailies(file, out || path.join(os.tmpdir(), 'parallax-dailies-' + path.parse(file).name), result.contract);
}

main(process.argv.slice(2)).catch(error => {
  console.error('验收失败。' + error.message);
  process.exitCode = 1;
});
