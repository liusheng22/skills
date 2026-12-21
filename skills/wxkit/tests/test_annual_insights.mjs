import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source = fs.readFileSync(new URL("../assets/report/insights.js", import.meta.url), "utf8");
const fixture = JSON.parse(fs.readFileSync(new URL("fixtures/annual-report.json", import.meta.url), "utf8"));
const compute = data => JSON.parse(vm.runInNewContext(source + "; JSON.stringify(WxInsights.compute(data))", {data}));
const renderExtensions = data => vm.runInNewContext(source + "; WxInsights.extensions(data)", {data, WxCore: {
  fmtNum:n=>String(n), esc:s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;")
}});
const core = {fmtNum:n=>String(n),fmtPct:n=>(100*n).toFixed(1)+"%",TYPE_LABELS:{text:"文字"},
  esc:s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;")};
const findings = data => JSON.parse(vm.runInNewContext(source + "; JSON.stringify(WxInsights.findings(data))", {data,WxCore:core}));
const interactionHTML = (data,privacy=true) => vm.runInNewContext(source + "; WxInsights.interactionCards(data,privacy)",{data,privacy,WxCore:core});

test("only explicit samples opt out of default privacy; empty words stay empty", () => {
  const privacy=data=>vm.runInNewContext(source+';WxInsights.privacyDefault(data)',{data});
  assert.equal(privacy({}),true);
  assert.equal(privacy({presentation:{privacy_default:false}}),true);
  assert.equal(privacy({presentation:{sample:true}}),true);
  assert.equal(privacy({presentation:{sample:true,privacy_default:false}}),false);
  const words=data=>JSON.parse(vm.runInNewContext(source+';JSON.stringify(WxInsights.words(data))',{data}));
  assert.deepEqual(words({word_cloud:[null,{word:'',count:1},{word:'missing count'},{word:'valid',count:0,weight:1000}]}),[{word:'valid',count:0,weight:1}]);
});

test("poster dimensions preserve missing data and do not leak names", () => {
  const extra=JSON.parse(fs.readFileSync(new URL('fixtures/annual-extensions.json',import.meta.url),'utf8'));
  const metrics=data=>JSON.parse(vm.runInNewContext(source+';JSON.stringify(WxInsights.posterMetrics(data))',{data}));
  const result=metrics({...fixture,annual_extensions:extra});
  assert.equal(result.length,6);
  assert.deepEqual(result.slice(-2).map(x=>x.label),['朋友圈点赞','朋友圈评论']);
  assert.ok(!JSON.stringify(result).includes('测试互动姓名'));
  const missing=metrics(fixture);
  assert.equal(missing[4].value,'—');
  assert.ok(missing[4].note);
});

test("interaction names follow privacy and unavailable data never produce winners", () => {
  const extra=JSON.parse(fs.readFileSync(new URL("fixtures/annual-extensions.json",import.meta.url),"utf8"));
  const data={...fixture,annual_extensions:extra};
  assert.ok(!interactionHTML(data).includes("测试互动姓名"));
  assert.ok(interactionHTML(data,false).includes("测试互动姓名a"));
  assert.ok(interactionHTML(data).includes("条并列"));
  extra.sections.sns.interactions.top_people[0].name='<img src=x onerror=alert(1)>';
  assert.ok(!interactionHTML(data,false).includes('<img src=x'));
  extra.sections.sns.interactions.status="unavailable";
  assert.ok(interactionHTML(data,false).includes("不能判断哪条获赞或评论最多"));
  assert.ok(!interactionHTML(data,false).includes("wi-sns-number"));
});

test("findings require reconciled totals, distinguish ties and omit empty claims", () => {
  assert.ok(findings(fixture).some(s=>s.includes("1月消息最多")));
  const tied=structuredClone(fixture);
  tied.monthly[0].total=50;tied.monthly[1].total=50;
  assert.ok(findings(tied).some(s=>s.includes("1、2月并列消息最多，各50")));
  tied.monthly[1].total=49;
  assert.ok(!findings(tied).some(s=>s.includes("月")));
  assert.deepEqual(findings({year:2026,total_messages:0}),[]);
  assert.deepEqual(findings({year:2026,total_messages:100}),[]);
});

test("optional sections distinguish unavailable, partial, zero and year mismatch", () => {
  assert.equal((renderExtensions(fixture).match(/data-extension=/g)||[]).length,4);
  assert.ok(renderExtensions(fixture).includes("未采集"));
  const data={...fixture, annual_extensions:{year:2026,tz:"+08:00",sections:{
    voice:{status:"partial",count:0,sent:0,received:0,unknown_sender:0,monthly:Array(12).fill(0)},
    sns:{status:"unavailable",reason:"self_user_required"},
    favorites:{status:"ok",count:0},files:{status:"ok",count:1,types:{'<img src=x>':1},known_bytes:0}
  }}};
  const html=renderExtensions(data);
  assert.equal((html.match(/data-extension=/g)||[]).length,4);
  assert.ok(html.includes("部分记录") && html.includes("尚未确认本人的朋友圈账号"));
  assert.ok(!html.includes("<img src=x>") && !html.includes("NaN") && !html.includes("undefined"));
  data.annual_extensions.year=2025;
  assert.equal((renderExtensions(data).match(/暂不可用/g)||[]).length,4);
});

test("primary cards preserve scope, unknown values, opt-outs and privacy", () => {
  const extra=JSON.parse(fs.readFileSync(new URL("fixtures/annual-extensions.json",import.meta.url),"utf8"));
  const data={...fixture,annual_extensions:extra};
  const cards=(d,privacy=true)=>JSON.parse(vm.runInNewContext(source+';JSON.stringify(WxInsights.summaryCards(data,privacy))',{data:d,privacy}));
  assert.equal(cards(data).length,5);
  assert.ok(!JSON.stringify(cards(data)).includes('测试互动姓名'));
  assert.ok(JSON.stringify(cards(data,false)).includes('测试互动姓名'));
  const missing={...fixture,by_type:{voice:123,file:456}};
  assert.equal(cards(missing)[0].value,'123');
  assert.equal(cards(missing)[1].value,'456');
  assert.equal(cards(missing)[3].value,'—');
  extra.year=2025;
  assert.ok(cards(data).every(c=>c.value==='—'));
  extra.year=2026;extra.sections.voice={status:'not_requested'};
  assert.equal(cards(data)[0].value,'—');
  assert.equal(cards(data)[0].notice,'本次未选择');
});

test("uncollected sections remain visible and normal cards omit repetitive caveats", () => {
  const data={...fixture,by_type:{voice:123,file:456}};
  const html=renderExtensions(data);
  assert.ok(html.includes('123')&&html.includes('456')&&html.includes('仅有消息条数'));
  const extra=JSON.parse(fs.readFileSync(new URL("fixtures/annual-extensions.json",import.meta.url),"utf8"));
  const rendered=renderExtensions({...fixture,annual_extensions:extra});
  for(const phrase of ['本机记录中最多','本机可读记录','本人 · 本机缓存']) assert.ok(!rendered.includes(phrase));
});

test("calendar denominators and active-day averages remain distinct", () => {
  const r = compute(fixture);
  assert.equal(r.calendarDays,365);
  assert.equal(r.activeAverage,50);
  assert.equal(r.calendarAverage,100/365);
  assert.equal(r.noRecordDays,363);
  assert.equal(r.workAverage,100/261);
  assert.equal(r.weekendAverage,0);
  assert.deepEqual(r.quarters,[100,0,0,0]);
});
test("reply samples use each bucket's own denominator", () => {
  const data=structuredClone(fixture);
  data.reply_buckets.other={under_1m:1,m1_to_5:1,m5_to_30:2,m30_to_4h:4};
  const r=compute(data);
  assert.equal(r.selfReply.total,2);
  assert.equal(r.otherReply.total,8);
  assert.deepEqual(r.otherReply.shares,[.125,.125,.25,.5]);
});
test("missing fields and zero samples remain unknown", () => {
  const r=compute({year:2026,total_messages:0,active_days:0});
  assert.equal(r.activeAverage,null);
  assert.equal(r.selfReply,null);
  assert.equal(r.workAverage,null);
  assert.deepEqual(r.quarters,[null,null,null,null]);
  assert.equal(r.stickerShare,null);
  assert.equal(compute({year:2026,sent_sticker_total:100}).stickerShare,null);
  const data=structuredClone(fixture);
  Object.keys(data.reply_buckets.direct_self).forEach(k=>data.reply_buckets.direct_self[k]=0);
  assert.deepEqual(compute(data).selfReply.shares,[null,null,null,null]);
});
test("leap years, small years and invalid years", () => {
  assert.equal(compute({year:2024}).calendarDays,366);
  assert.equal(compute({year:2000}).calendarDays,366);
  assert.equal(compute({year:1900}).calendarDays,365);
  assert.equal(compute({year:1}).calendarDays,365);
  assert.equal(compute({}).calendarDays,null);
});
test("chat concentration deduplicates identifiers and excludes unknown totals", () => {
  const data=structuredClone(fixture);
  data.top_chats=[{chat_username:'a',count:20},{chat_username:'a',count:20},{chat_username:'b',count:10}];
  const r=compute(data);
  assert.equal(r.topChatShare,.3);
  assert.equal(r.topChatListed,2);
  assert.equal(r.stickerShare,1);
});
