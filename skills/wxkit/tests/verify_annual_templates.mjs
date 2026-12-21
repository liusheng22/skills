// Node.js 22+; only synthetic data. No wxkit command or real database access.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixture = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/annual-report.json"), "utf8"));
const extensionsFixture = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/annual-extensions.json"), "utf8"));
const themes = process.argv.slice(2).length ? process.argv.slice(2) : [
  "cassette-mixtape", "risograph-zine", "editorial-gallery", "bold-wrapped",
  "metro-year-map", "gameboy-rpg-cartridge", "retro-os-desktop", "dreamy-story", "telemetry-dark"
];
let activeTheme;
const legacy = () => ["dreamy-story","telemetry-dark"].includes(activeTheme);
const privacySelector = () => activeTheme === "dreamy-story" ? ".tools .toggle" : activeTheme === "telemetry-dark" ? "#privacy" : "#btn-privacy";
const interactionSelector = () => activeTheme === "dreamy-story" ? ".story" : "[data-sns-interactions]";
const chromePath = process.env.CHROME_PATH || [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  path.join(process.env.PROGRAMFILES || "C:/Program Files", "Google/Chrome/Application/chrome.exe")
].find(p => fs.existsSync(p));
assert.ok(chromePath, "Set CHROME_PATH to a Chrome executable");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "wxkit-annual-test-"));
const profile = path.join(temp, "profile");
const chrome = spawn(chromePath, ["--headless=new", "--disable-gpu", "--no-first-run",
  "--no-default-browser-check", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const exited = new Promise(resolve => chrome.once("exit", resolve));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let cdp;

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url); this.id = 0; this.pending = new Map(); this.events = [];
    this.ready = new Promise((resolve, reject) => { this.ws.onopen = resolve; this.ws.onerror = reject; });
    this.ws.onmessage = event => {
      const msg = JSON.parse(event.data);
      if (!msg.id) { this.events.push(msg); return; }
      const pending = this.pending.get(msg.id);
      if (!pending) return;
      clearTimeout(pending.timer); this.pending.delete(msg.id);
      if (msg.error) pending.reject(new Error(msg.error.message)); else pending.resolve(msg.result);
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 20000);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  }
}

async function navigate(file, hash = "") {
  cdp.events = [];
  const url = pathToFileURL(file).href + hash;
  await cdp.send("Page.navigate", { url });
  for (let i = 0; i < 100; i++) {
    if (await cdp.eval(`location.href === ${JSON.stringify(url)} && (!!window.__WXKIT_POSTER__ || document.documentElement.dataset.wxkitReady === 'true')`)) {
      return;
    }
    await pause(50);
  }
  throw new Error(`Page failed to initialize: ${file}\n${JSON.stringify(cdp.events.filter(e => e.method === 'Runtime.exceptionThrown'))}`);
}

async function exportPoster(ratio, hideNames = true) {
  return cdp.eval(`(async () => {
    const text = [], original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(value, ...args) {
      text.push(String(value)); return original.call(this, value, ...args);
    };
    try {
      let png;
      if (${JSON.stringify(activeTheme)} === "dreamy-story") {
        const originalDownload = download;
        try { download = canvas => { png = canvas.toDataURL('image/png'); }; save(); }
        finally { download = originalDownload; }
      } else if (${JSON.stringify(activeTheme)} === "telemetry-dark") {
        document.getElementById('poster').click();
        document.querySelectorAll('#ratios button')[${ratio === "3:4" ? 1 : 0}].click();
        document.getElementById('mask').checked=${hideNames};
        document.getElementById('mask').dispatchEvent(new Event('change'));
        png=document.getElementById('canvas').toDataURL('image/png');
        document.getElementById('close').click();
      } else png = await window.__WXKIT_POSTER__.renderToDataURL(${JSON.stringify(ratio)});
      const image = new Image(); image.src = png; await image.decode();
      return { text:text.join('\\n'), width:image.naturalWidth, height:image.naturalHeight, png };
    } finally { CanvasRenderingContext2D.prototype.fillText = original; }
  })()`);
}

async function verifyDesktopWindows(label, width) {
  const layout = await cdp.eval(`(() => {
    const rect = el => {const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width}};
    const app=document.getElementById('app'), bounds=rect(app), rows=[];
    for(const el of app.children) {
      const box=rect(el);
      let row=rows.find(row=>Math.abs(row.top-box.top)<1);
      if(!row){row={top:box.top,bottom:box.bottom,boxes:[]};rows.push(row)}
      row.bottom=Math.max(row.bottom,box.bottom);row.boxes.push(box);
    }
    const gaps=[];
    rows.forEach((row,i)=>{
      const boxes=row.boxes.sort((a,b)=>a.left-b.left);
      if(Math.abs(boxes[0].left-bounds.left)>1 || Math.abs(boxes.at(-1).right-bounds.right)>1)gaps.push('incomplete row '+i);
      for(let j=1;j<boxes.length;j++)if(Math.abs(boxes[j].left-boxes[j-1].right-16)>1)gaps.push('horizontal gap '+i);
      if(i && Math.abs(row.top-rows[i-1].bottom-16)>1)gaps.push('vertical gap '+i);
    });
    const clipped=[...document.querySelectorAll('#win-notes .titlebar,#win-notes .notes-columns,#win-notes .os-tabs,#win-notes .notepad,#win-notes .wc-os')]
      .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className);
    return {gaps,clipped,notes:rect(document.getElementById('win-notes')),bounds,
      columns:[...document.querySelector('.notes-columns').children].map(rect),
      last:app.lastElementChild.id};
  })()`);
  assert.deepEqual(layout.gaps, [], `${label}/${width}px: window layout gaps`);
  assert.deepEqual(layout.clipped, [], `${label}/${width}px: clipped notes content`);
  assert.ok(Math.abs(layout.notes.width-layout.bounds.width)<1, `${label}/${width}px: notes leave an empty half row`);
  assert.equal(layout.last, 'win-about');
  const [a,b]=layout.columns;
  assert.ok(width<=680 ? b.top>=a.bottom+13 : Math.abs(a.top-b.top)<1 && b.left>a.right,
    `${label}/${width}px: notes columns overlap or fail to reflow`);
}

function variant(kind) {
  const data = structuredClone(fixture);
  data.annual_extensions = structuredClone(extensionsFixture);
  if (kind === "leap") return JSON.parse(JSON.stringify(data).replaceAll("2026", "2024"));
  if (kind === "uncollected") {
    delete data.annual_extensions;
    data.by_type = {text:80,voice:12,file:8};
  }
  if (kind === "large") {
    for (const key of ['total_messages','sent','received','unknown_sender','sent_chars','received_chars']) data[key]*=100000;
    for (const key of ['monthly','daily']) data[key].forEach(row=>{for(const k of ['total','sent','received','unknown_sender'])if(typeof row[k]==='number')row[k]*=100000});
    data.by_type={text:8000000,video_channel:2000000};
    data.heatmap.forEach(row=>row.forEach((v,i)=>row[i]=v*100000));
    data.annual_extensions.sections.sns.interactions.top_people[0].name='测试互动姓名'.repeat(30);
    data.word_cloud=Array.from({length:24},(_,i)=>({word:'测试口头禅'.repeat(20)+i,count:24-i}));
  }
  if (kind === "coverage") {
    data.skipped_shards = ["synthetic-shard"];
    data.decode_error_count = 3;
    data.annual_extensions.sections.voice.status = "partial";
    data.annual_extensions.sections.voice.report_count_mismatch = true;
    data.annual_extensions.sections.sns.status = "partial";
    data.annual_extensions.sections.sns.interactions.status = "partial";
  }
  if (kind === "empty") {
    for (const section of Object.values(data.annual_extensions.sections)) {
      for (const key of Object.keys(section)) if (typeof section[key] === "number") section[key] = 0;
      if (section.monthly) section.monthly.fill(0);
      section.types = {};
    }
    const interactions = data.annual_extensions.sections.sns.interactions;
    for (const key of ["likes","comments","people_count","posts_with_interactions"]) interactions[key]=0;
    interactions.top_people=[];
    for (const key of ["most_liked","most_commented"]) interactions[key]={count:0,tied_count:0,posts:[]};
    for (const key of ["total_messages", "sent", "received", "unknown_sender", "active_days", "longest_streak_days", "sent_chars", "received_chars", "sent_sticker_total", "sent_sticker_unique"]) data[key] = 0;
    data.send_ratio = 0;
    data.monthly = data.monthly.map(row => ({ ...row, total: 0, sent: 0, received: 0, unknown_sender: 0 }));
    data.daily = []; data.hourly.fill(0); data.heatmap.forEach(row => row.fill(0)); data.by_type = {};
    for (const key of ["peak_day", "peak_sent_day", "peak_month", "peak_hour", "peak_weekday", "quietest_day", "direct_self_reply_median_minutes", "other_reply_median_minutes"]) data[key] = null;
    for (const key of ["top_direct_chats", "top_chats", "top_sent_stickers", "word_cloud"]) data[key] = [];
    delete data.word_cloud_scope;
  }
  if (kind === "missing") {
    for (const key of Object.keys(data.annual_extensions.sections)) data.annual_extensions.sections[key] = {status:"unavailable",reason:"query_failed"};
    for (const key of ["monthly", "daily", "word_cloud", "word_cloud_scope", "top_sent_stickers", "reply_buckets"]) delete data[key];
    data.peak_month = null;
  }
  return data;
}

try {
  let port;
  for (let i = 0; i < 100; i++) {
    try { port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; break; } catch {}
    await pause(100);
  }
  assert.ok(port, "Chrome failed to start");
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  cdp = new CDP(targets.find(t => t.type === "page").webSocketDebuggerUrl);
  await cdp.ready;
  for (const domain of ["Page", "Runtime", "Network"]) await cdp.send(`${domain}.enable`);

  for (const theme of themes) {
    activeTheme = theme;
    const template = fs.readFileSync(path.join(root, "assets/templates", `${theme}.html`), "utf8");
    for (const kind of ["normal", "leap", "coverage", "empty", "missing", "uncollected", "large"]) {
      const data = variant(kind), file = path.join(temp, `${theme}-${kind}.html`);
      fs.writeFileSync(file, template.replace("__WXKIT_REPORT_JSON__", () => JSON.stringify(data).replaceAll("<", "\\u003c")));
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await navigate(file);
      if(theme==='retro-os-desktop')await verifyDesktopWindows(`${theme}/${kind}`,1440);
      if (theme === "dreamy-story") await cdp.eval("window.__WXKIT_STORY__.show('interactions')");
      let text = await cdp.eval("document.body.innerText");
      assert.ok(!text.includes("测试姓名") && !text.includes("测试口头禅"), `${theme}/${kind}: default privacy leak`);
      assert.ok(!text.includes("测试互动姓名"), `${theme}/${kind}: interaction privacy leak`);
      assert.equal(await cdp.eval(`document.querySelector(${JSON.stringify(privacySelector())}).getAttribute('aria-pressed')`), "true");
      assert.ok(!text.includes("undefined") && !text.includes("NaN"), `${theme}/${kind}: invalid displayed value`);
      if (kind === "coverage") assert.ok(text.includes("仅含可读记录") && text.includes("正文解码异常 3 条"));
      if (kind === "empty") assert.ok(text.includes("没有可读消息"));
      if (kind === "missing") assert.ok(text.includes("部分统计缺失"));
      if (kind === "leap") assert.ok(!(await cdp.eval("document.title + document.body.innerText")).includes("2026"));

      if (kind === "normal") {
        await cdp.eval(`document.querySelector(${JSON.stringify(privacySelector())}).click()`);
        assert.ok((await cdp.eval("document.body.innerText")).includes(theme === "dreamy-story" ? "测试互动姓名" : "测试姓名"), `${theme}: reveal failed`);
        {
          assert.ok((await cdp.eval(`document.querySelector(${JSON.stringify(interactionSelector())}).innerText`)).includes("测试互动姓名a"), `${theme}: interaction reveal failed`);
        }
        if (theme === "metro-year-map") await cdp.eval(`(() => {
          const station = [...document.querySelectorAll('.station')].find(el => el.dataset.led.includes('测试姓名'));
          station.dispatchEvent(new MouseEvent('click', {bubbles:true}));
        })()`);
        if (!legacy()) await cdp.eval("WxTip.show('测试口头禅', 100, 100)");
        await cdp.eval(`document.querySelector(${JSON.stringify(privacySelector())}).click()`);
        assert.ok(!(await cdp.eval("document.body.innerText")).includes("测试姓名"), `${theme}: toggle privacy leak`);
        assert.ok(!(await cdp.eval("document.body.innerText")).includes("测试口头禅"), `${theme}: tooltip privacy leak`);
        assert.ok(!(await cdp.eval("document.body.innerText")).includes("测试互动姓名"), `${theme}: interaction hide failed`);
        if (!legacy()) {
          await cdp.eval(`WxTip.show('<strong>Contact</strong><br><img src=x onerror="window.tooltipInjected=true">',100,100)`);
          assert.ok(await cdp.eval("!window.tooltipInjected"));
          assert.equal(await cdp.eval("document.querySelector('.wx-tip').querySelectorAll('img').length"),0);
          await cdp.eval("WxTip.hide()");
        }
      }

      for (const ratio of theme === "dreamy-story" ? ["9:16"] : ["9:16", "3:4"]) {
        const poster = await exportPoster(ratio);
        assert.equal(poster.width, 1080);
        assert.equal(poster.height, ratio === "9:16" ? 1920 : 1440);
        assert.ok(!poster.text.includes("测试姓名") && !poster.text.includes("测试口头禅"), `${theme}/${kind}: poster privacy leak`);
        assert.ok(!poster.text.includes("测试互动姓名"), `${theme}/${kind}: interaction poster privacy leak`);
        assert.ok(!poster.text.includes("undefined") && !poster.text.includes("NaN"));
        if (theme !== 'dreamy-story') {
          for (const label of ['语音往来','传递的文件','收藏夹','朋友圈','朋友圈点赞','朋友圈评论'])
            assert.ok(poster.text.includes(label),`${theme}/${kind}/${ratio}: missing poster dimension ${label}`);
        }
        if (kind === "coverage" && !legacy()) assert.ok(poster.text.includes("仅含可读记录") && poster.text.includes("正文解码异常 3 条"));
        if (kind === "missing" && !legacy()) assert.ok(poster.text.includes("部分统计缺失"));
        if (kind === "leap") assert.ok(/2\s*0\s*2\s*4/.test(poster.text) && !/2\s*0\s*2\s*6/.test(poster.text), `${theme}: incorrect poster year\n${poster.text}`);
        if (kind === "normal" && theme === "risograph-zine") assert.ok(poster.text.includes("40% / 50%"));
        if (process.env.WXKIT_ANNUAL_EVIDENCE_DIR && kind === "coverage") {
          fs.mkdirSync(process.env.WXKIT_ANNUAL_EVIDENCE_DIR, { recursive: true });
          fs.writeFileSync(path.join(process.env.WXKIT_ANNUAL_EVIDENCE_DIR, `${theme}-${ratio.replace(":", "x")}.png`), Buffer.from(poster.png.split(",")[1], "base64"));
        }
      }
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      {
        if (theme === "dreamy-story") {
          assert.equal(await cdp.eval("window.__WXKIT_STORY__.count"),data.word_cloud?.length ? 20 : 19);
          for (const key of ['voice','files','favorites','sns','interactions']) {
            await cdp.eval(`window.__WXKIT_STORY__.show(${JSON.stringify(key)})`);
            assert.equal(await cdp.eval("document.querySelector('.story').dataset.extra"),key);
            assert.ok(await cdp.eval("!document.querySelector('dialog')"));
            assert.ok(!(await cdp.eval("document.querySelector('.story').innerText")).includes('undefined'));
            if (kind === 'normal' || kind === 'leap') {
              const poster=await exportPoster('9:16');
              assert.ok(!poster.text.includes('测试互动姓名'));
              assert.ok(poster.text.includes(kind==='leap'?'2 0 2 4':'2 0 2 6'));
            }
          }
          const panels=new Set();
          const count=await cdp.eval("window.__WXKIT_STORY__.count");
          for(let i=0;i<count;i++) {
            await cdp.eval(`window.__WXKIT_STORY__.show(${i})`);
            const body=await cdp.eval("document.querySelector('.story').innerText");
            assert.ok(!body.includes('undefined')&&!body.includes('NaN'),`${theme}/${kind}/${i}: invalid story value`);
            assert.ok(!body.includes('测试姓名')&&!body.includes('测试口头禅'),`${theme}/${kind}/${i}: story privacy leak`);
            const panel=await cdp.eval("document.querySelector('.story').dataset.panel");
            if(panel)panels.add(panel);
            if(kind==='normal') {
              const poster=await exportPoster('9:16');
              assert.ok(!poster.text.includes('测试姓名')&&!poster.text.includes('测试口头禅'));
              assert.ok(!poster.text.includes('undefined')&&!poster.text.includes('NaN'));
            }
          }
          for(const panel of ['activity','quarters','week','replies','types','concentration'])assert.ok(panels.has(panel),panel);
          assert.ok(await cdp.eval("!document.querySelector('.details')"));
          await cdp.eval("document.querySelector('.info').click()");
          assert.ok(await cdp.eval("document.getElementById('report-info').matches(':popover-open')"));
          await cdp.eval("document.getElementById('report-info').hidePopover()");
          await cdp.send('Emulation.setDeviceMetricsOverride',{width:320,height:568,deviceScaleFactor:1,mobile:true});
          if(kind==='large')await cdp.eval("document.querySelector('.tools .toggle').click()");
          for(let i=0;i<count;i++) {
            await cdp.eval(`window.__WXKIT_STORY__.show(${i});document.querySelector('.story').classList.remove('motion')`);
            const layout=await cdp.eval(`(() => {
              const story=document.querySelector('.story'),footer=document.querySelector('footer').getBoundingClientRect(),stage=document.querySelector('.stage').getBoundingClientRect();
              const nodes=[...story.children].filter(el=>el.getBoundingClientRect().height);
              const overflow=nodes.filter(el=>!el.classList.contains('art')).some(el=>{const r=el.getBoundingClientRect();return r.left<stage.left-1||r.right>stage.right+1||el.scrollWidth>el.clientWidth+1});
              return {overflow,bottom:Math.max(...nodes.map(el=>el.getBoundingClientRect().bottom)),footer:footer.top};
            })()`);
            assert.ok(!layout.overflow && layout.bottom<=layout.footer+1,`${theme}/${kind}/${i}: small-screen overlap ${JSON.stringify(layout)}`);
          }
          if(kind==='large')await cdp.eval("document.querySelector('.tools .toggle').click()");
          await cdp.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
        } else {
          assert.equal(await cdp.eval("document.querySelectorAll('[data-dimension]').length"), 6);
          assert.equal(await cdp.eval("document.querySelectorAll('[data-extension]').length"), 4);
          assert.equal(await cdp.eval("document.querySelectorAll('[data-sns-interactions]').length"), 1);
          if (kind === "empty") assert.ok((await cdp.eval("document.querySelector('[data-sns-interactions]').innerText")).includes("没有可排名"));
          if (kind === "coverage") assert.ok((await cdp.eval("document.body.innerText")).includes("与主报告的类型条数不一致"));
          if (kind === "missing") assert.ok((await cdp.eval("document.querySelector('[data-extension=voice]').innerText")).includes("不计为零"));
          if (kind === "uncollected") assert.ok((await cdp.eval("document.querySelector('[data-extension=voice]').innerText")).includes('12'));
        }
        if (kind === "normal" && theme === "risograph-zine") {
          await cdp.eval("document.getElementById('btn-stamp').click(); document.getElementById('btn-reprint').click()");
          assert.ok(await cdp.eval("document.getElementById('btn-stamp').classList.contains('pressed')"));
        }
        if (kind === "normal" && theme === "editorial-gallery") {
          await cdp.eval("document.querySelector('[data-month-mode=sent]').click()");
          assert.equal(await cdp.eval("document.querySelector('[data-month-mode=sent]').getAttribute('aria-pressed')"), "true");
        }
        if (kind === "normal" && theme === "bold-wrapped") {
          const before = await cdp.eval("document.querySelector('.spot-num').innerText");
          await cdp.eval("document.getElementById('turn-cta').click()");
          await pause(500);
          assert.notEqual(await cdp.eval("document.querySelector('.spot-num').innerText"), before);
          assert.ok((await cdp.eval("document.querySelector('.collection-count').innerText")).includes("2 / 10"));
          for (let i=0;i<8;i++) {await cdp.eval("document.getElementById('turn-cta').click()");await pause(500);}
          assert.ok((await cdp.eval("document.querySelector('.spotlight').innerText")).includes('朋友圈里的回应'));
        }
        if (kind === 'normal' && theme === 'gameboy-rpg-cartridge') {
          for (let i=0;i<8;i++) {
            await cdp.eval("document.getElementById('btn-a').click()");
            assert.ok(!(await cdp.eval("document.getElementById('lcd').innerText")).includes('undefined'));
          }
          assert.ok((await cdp.eval("document.getElementById('lcd').innerText")).includes('朋友圈里的回应'));
        }
        if (kind === 'normal' && theme === 'cassette-mixtape') {
          for (const id of ['btn-side-a','btn-side-b','btn-both']) {
            await cdp.eval(`document.getElementById(${JSON.stringify(id)}).click()`);await pause(180);
            assert.equal(await cdp.eval("document.querySelectorAll('[data-extension]').length"),4);
            assert.ok(!(await cdp.eval("document.body.innerText")).includes('测试姓名'));
          }
        }
        if (kind === 'normal' && theme === 'retro-os-desktop') {
          for (const id of ['sent_group','lurked_group','direct']) await cdp.eval(`document.querySelector('[data-nt="${id}"]').click()`);
          assert.equal(await cdp.eval("document.querySelectorAll('.annual-insights > .win').length"),3);
          assert.ok(await cdp.eval("getComputedStyle(document.querySelector('.annual-insights .titlebar')).fontSize === getComputedStyle(document.querySelector('#win-summary .titlebar')).fontSize"));
        }
      }
      assert.ok(await cdp.eval("document.documentElement.scrollWidth <= innerWidth"), `${theme}/${kind}: mobile overflow`);
      if (kind === 'large') {
        await cdp.eval(`document.querySelector(${JSON.stringify(privacySelector())}).click()`);
        if(theme==='retro-os-desktop')await verifyDesktopWindows(`${theme}/large-revealed`,390);
        assert.ok(await cdp.eval("[...document.querySelectorAll('.wi-panel')].every(el=>el.scrollWidth<=el.clientWidth+1)"),`${theme}: large-value panel overflow`);
        if (theme === 'dreamy-story') assert.ok(await cdp.eval("document.querySelector('.story').scrollWidth<=document.querySelector('.story').clientWidth+1"));
      }
      assert.equal(cdp.events.filter(e => e.method === "Runtime.exceptionThrown").length, 0, `${theme}/${kind}: JavaScript exception`);
      assert.equal(cdp.events.filter(e => e.method === "Network.requestWillBeSent" && /^https?:/.test(e.params.request.url)).length, 0, `${theme}/${kind}: network request`);
    }
    // A separate synthetic sample reproduces the user's reported delivery problems.
    {
      const data=variant('normal');
      data.presentation={sample:true,privacy_default:false};
      data.word_cloud=[];
      const gif='data:image/gif;base64,'+fs.readFileSync(path.join(root,'tests/fixtures/animated-sticker.gif')).toString('base64');
      data.top_sent_stickers=data.top_sent_stickers.slice(0,1).map(row=>({...row,data_uri:gif,mime:'image/gif'}));
      delete data.top_sent_stickers[0].count;
      const file=path.join(temp,`${theme}-sample.html`);
      fs.writeFileSync(file,template.replace('__WXKIT_REPORT_JSON__',()=>JSON.stringify(data).replaceAll('<','\\u003c')));
      await navigate(file);
      assert.equal(await cdp.eval(`document.querySelector(${JSON.stringify(privacySelector())}).getAttribute('aria-pressed')`),'false',`${theme}: sample privacy default`);
      if(theme==='dreamy-story')await cdp.eval('window.__WXKIT_STORY__.show(11)');
      const sampleText=await cdp.eval('document.body.innerText');
      assert.ok(!sampleText.includes('undefined')&&!sampleText.includes('NaN'),`${theme}: missing sticker count`);
      if(!legacy()) {
        assert.ok(sampleText.includes('本次未生成词云'),`${theme}: empty word cloud`);
        assert.ok(await cdp.eval("!!document.querySelector('a[href=\"https://github.com/liusheng22/wxkit\"]')"),`${theme}: project link`);
        assert.ok(await cdp.eval("!document.getElementById('wxkit-data-notes')"),`${theme}: unnecessary unknown-sender banner`);
      }
      if(theme!=='dreamy-story') {
        await cdp.eval("document.querySelector('.wi-info-button').click()");
        assert.ok(await cdp.eval("document.getElementById('wx-report-info').matches(':popover-open')"));
        const contrast=await cdp.eval(`(()=>{
          const css=getComputedStyle(document.getElementById('wx-report-info'));
          const luminance=color=>color.match(/[\\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
          const a=luminance(css.color),b=luminance(css.backgroundColor);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        })()`);
        assert.ok(contrast>=4.5,`${theme}: report explanation contrast ${contrast}`);
        await cdp.eval("document.getElementById('wx-report-info').hidePopover()");
      }
      if(theme==='retro-os-desktop')assert.equal(await cdp.eval("document.getElementById('app').lastElementChild.id"),'win-about');
      if(theme!=='dreamy-story')for(const width of theme==='retro-os-desktop' ? [320,390,680,681,860,861,1024,1440,2306] : [320,390,1440]) {
        await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<620});
        if(theme==='retro-os-desktop')await verifyDesktopWindows(`${theme}/sample`,width);
        assert.ok(await cdp.eval("document.documentElement.scrollWidth<=innerWidth"),`${theme}: ${width}px sample overflow`);
        const placed=await cdp.eval(`(()=>{
          const icon=document.querySelector('.wi-info-button').getBoundingClientRect(),host=document.querySelector('.wi-info-host').getBoundingClientRect();
          return icon.left>host.left+host.width/2 && icon.top<host.top+35;
        })()`);
        assert.ok(placed,`${theme}: information icon is not at the top right`);
      }
      await cdp.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
      // Native images must retain the original animated bytes, including in samples.
      await cdp.eval(`(async()=>{
        const img=[...document.images].find(im=>im.getAttribute('src')===${JSON.stringify(gif)});
        if(!img)throw Error('Missing animated sticker');
        await img.decode();
        const style=document.createElement('style');style.textContent='*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}';document.head.append(style);
        img.scrollIntoView({block:'center',behavior:'instant'});
      })()`);
      const clip=await cdp.eval(`(()=>{const im=[...document.images].find(im=>im.getAttribute('src')===${JSON.stringify(gif)}),r=im.getBoundingClientRect();return{x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height,scale:1}})()`);
      assert.ok(clip.width>0&&clip.height>0,`${theme}: hidden sticker`);
      const frames=new Set();
      for(let i=0;i<5;i++) {
        await pause(100);
        const shot=await cdp.send('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true});
        frames.add(shot.data);
      }
      assert.ok(frames.size>1,`${theme}: GIF did not animate`);
      if(!legacy())await cdp.eval("document.getElementById('btn-poster').click()");
      const samplePoster=await exportPoster('9:16',false);
      assert.ok(!samplePoster.text.includes('undefined')&&!samplePoster.text.includes('NaN'),`${theme}: sample poster missing values`);
      assert.equal(cdp.events.filter(e=>e.method==='Runtime.exceptionThrown').length,0,`${theme}: sample exception`);
      if(theme==='telemetry-dark') {
        for(let i=0;i<3;i++)for(const ratio of ['9:16','3:4']) {
          await cdp.eval(`document.querySelectorAll('#skins button')[${i}].click()`);
          const poster=await exportPoster(ratio);
          for(const label of ['语音往来','传递的文件','收藏夹','朋友圈点赞','朋友圈评论'])assert.ok(poster.text.includes(label),`${theme}/${i}/${ratio}: ${label}`);
        }
      }
    }
    if (theme === "telemetry-dark") {
      for (const scope of ["chat", "range"]) {
        const data = variant("normal"), file = path.join(temp, `${theme}-${scope}.html`);
        if (scope === "chat") data.chat_username = "synthetic-chat";
        else { data.year = null; data.since = 1767225600; data.until = 1775001600; }
        fs.writeFileSync(file, template.replace("__WXKIT_REPORT_JSON__", () => JSON.stringify(data).replaceAll("<", "\\u003c")));
        await navigate(file);
        assert.ok(await cdp.eval("document.getElementById('annual-extension-host').hidden"), `${scope}: account-wide extensions leaked into scoped report`);
        assert.equal(await cdp.eval("document.querySelectorAll('[data-extension]').length"), 0);
        assert.equal(cdp.events.filter(e => e.method === "Runtime.exceptionThrown").length, 0);
      }
    }
    console.log(`PASS ${theme}: 7 fixtures + sample, poster dimensions, GIF animation, empty words, privacy, years, coverage and mobile`);
    if (process.env.WXKIT_ANNUAL_PREVIEW_DIR) {
      const dir = process.env.WXKIT_ANNUAL_PREVIEW_DIR;
      const page = path.join(dir, `${theme}.html`);
      if (fs.existsSync(page)) {
        if(theme==='dreamy-story') {
          await navigate(page,'#annual-extras');
          assert.equal(await cdp.eval("document.querySelector('.story').dataset.extra"),'voice');
          await navigate(page,'#sns-interactions');
          assert.equal(await cdp.eval("document.querySelector('.story').dataset.extra"),'interactions');
        }
        await cdp.send("Emulation.setDeviceMetricsOverride", { width:1440, height:900, deviceScaleFactor:1, mobile:false });
        await navigate(page); await pause(300);
        const metrics = await cdp.send("Page.getLayoutMetrics");
        const shot = await cdp.send("Page.captureScreenshot", {format:"jpeg",quality:80,captureBeyondViewport:true,
          clip:{x:0,y:0,width:1440,height:Math.min(metrics.cssContentSize.height,12000),scale:1}});
        fs.writeFileSync(path.join(dir, `${theme}-desktop.jpg`), Buffer.from(shot.data,"base64"));
        if(theme==='retro-os-desktop') {
          for(const width of [390,861,1440,2306]) {
            await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<620});
            await verifyDesktopWindows(`${theme}/preview`,width);
            const clip=await cdp.eval(`(()=>{const el=document.getElementById('win-notes'),r=el.getBoundingClientRect();return{x:0,y:Math.max(0,r.top+scrollY-100),width:innerWidth,height:Math.min(1000,document.documentElement.scrollHeight-r.top-scrollY+100),scale:1}})()`);
            const detail=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:90,captureBeyondViewport:true,clip});
            fs.writeFileSync(path.join(dir,`${theme}-notes-${width}.jpg`),Buffer.from(detail.data,'base64'));
          }
        }
        await cdp.send("Emulation.setDeviceMetricsOverride", { width:390, height:844, deviceScaleFactor:1, mobile:true });
        await pause(200);
        const mobile = await cdp.send("Page.captureScreenshot", {format:"jpeg",quality:85});
        fs.writeFileSync(path.join(dir, `${theme}-mobile.jpg`), Buffer.from(mobile.data,"base64"));
        if(theme!=='dreamy-story') {
          await cdp.eval("document.querySelector('.wi-info-button').click()");
          const info=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:85});
          fs.writeFileSync(path.join(dir,`${theme}-info-mobile.jpg`),Buffer.from(info.data,'base64'));
          await cdp.eval("document.getElementById('wx-report-info').hidePopover()");
        }
        if (theme === "dreamy-story") {
          for (const key of ['voice','files','favorites','sns','interactions','activity','quarters','week','replies','types','concentration','words']) {
            await cdp.eval(`window.__WXKIT_STORY__.show(${JSON.stringify(key)})`);
            await pause(650);
            const shot=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:85});
            fs.writeFileSync(path.join(dir,`${theme}-${key}-mobile.jpg`),Buffer.from(shot.data,'base64'));
            const poster=await exportPoster('9:16');
            fs.writeFileSync(path.join(dir,`${theme}-${key}-9x16.png`),Buffer.from(poster.png.split(',')[1],'base64'));
          }
          await cdp.eval("document.querySelector('.info').click()");
          const info=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:85});
          fs.writeFileSync(path.join(dir,`${theme}-info-mobile.jpg`),Buffer.from(info.data,'base64'));
          await cdp.eval("document.getElementById('report-info').hidePopover()");
          for (const [width,height] of [[320,568],[1440,900]]) {
            await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<620});
            for(let i=0;i<await cdp.eval('window.__WXKIT_STORY__.count');i++) {
              await cdp.eval(`window.__WXKIT_STORY__.show(${i})`);
              await pause(650);
              const shot=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:85});
              fs.writeFileSync(path.join(dir,`${theme}-page-${i}-${width}.jpg`),Buffer.from(shot.data,'base64'));
            }
          }
          await cdp.eval('window.__WXKIT_STORY__.show(0)');
        }
        if (await cdp.eval("!!document.getElementById('annual-extras')")) {
          await cdp.eval("document.getElementById('annual-extras').scrollIntoView({behavior:'instant'})");
          const detail = await cdp.send("Page.captureScreenshot", {format:"jpeg",quality:85});
          fs.writeFileSync(path.join(dir, `${theme}-extensions-mobile.jpg`), Buffer.from(detail.data,"base64"));
          await cdp.send("Emulation.setDeviceMetricsOverride", { width:1440, height:1000, deviceScaleFactor:1, mobile:false });
          await cdp.eval("document.getElementById('annual-extras').scrollIntoView({behavior:'instant'})");
          const desktop = await cdp.send("Page.captureScreenshot", {format:"jpeg",quality:85});
          fs.writeFileSync(path.join(dir, `${theme}-extensions-desktop.jpg`), Buffer.from(desktop.data,"base64"));
          if (theme === "telemetry-dark") {
            await cdp.eval("document.getElementById('theme').click()");
            assert.ok(await cdp.eval("!document.documentElement.classList.contains('dark')"));
            const light = await cdp.send("Page.captureScreenshot", {format:"jpeg",quality:85});
            fs.writeFileSync(path.join(dir, `${theme}-extensions-light.jpg`), Buffer.from(light.data,"base64"));
            await cdp.eval("document.getElementById('theme').click()");
          }
          await cdp.eval("scrollTo(0,0)");
        }
        if (await cdp.eval("!!document.getElementById('sns-interactions')")) {
          for (const [label,width,height] of [["desktop",1440,1000],["mobile",390,844]]) {
            await cdp.send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:label==="mobile"});
            await cdp.eval("document.getElementById('sns-interactions').scrollIntoView({behavior:'instant'})");
            const shot = await cdp.send("Page.captureScreenshot",{format:"jpeg",quality:85});
            fs.writeFileSync(path.join(dir,`${theme}-interactions-${label}.jpg`),Buffer.from(shot.data,"base64"));
          }
          await cdp.eval("scrollTo(0,0)");
        }
        for (const ratio of theme === "dreamy-story" ? ["9:16"] : ["9:16","3:4"]) {
          const poster = await exportPoster(ratio);
          fs.writeFileSync(path.join(dir, `${theme}-${ratio.replace(":","x")}.png`),Buffer.from(poster.png.split(",")[1],"base64"));
        }
        if(theme==='telemetry-dark')for(const skin of [1,2])for(const ratio of ['9:16','3:4']) {
          await cdp.eval(`document.querySelectorAll('#skins button')[${skin}].click()`);
          const poster=await exportPoster(ratio);
          fs.writeFileSync(path.join(dir,`${theme}-skin-${skin}-${ratio.replace(':','x')}.png`),Buffer.from(poster.png.split(',')[1],'base64'));
        }
      }
    }
  }
} catch (error) {
  console.error(error); process.exitCode = 1;
} finally {
  cdp?.ws.close();
  chrome.kill();
  await exited;
  fs.rmSync(temp, { recursive: true, force: true, maxRetries:5, retryDelay:100 });
}
