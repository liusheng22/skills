/* Shared derived statistics for annual templates. No message text is read. */
const WxInsights = (() => {
  const fmtNum = n => n == null ? "—" : n.toLocaleString("zh-CN");
  const fmtPct = (n, digits = 1) => n == null ? "—" : (n * 100).toFixed(digits) + "%";
  const escape = s => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const typeLabels = {text:"文字",image:"图片",emoji:"表情",voice:"语音",video:"视频",file:"文件",link:"链接",quote:"引用",miniprogram:"小程序",chat_history:"合并转发",red_packet:"红包",transfer:"转账",location:"位置",card:"名片",system:"系统",revoke:"撤回",other:"其他","video-channel":"视频号"};
  const finite = value => typeof value === "number" && Number.isFinite(value) && value >= 0;
  const sum = values => values.reduce((a, b) => a + b, 0);
  const share = (value, total) => finite(value) && finite(total) && total > 0 ? value / total : null;
  typeLabels.video_channel = "视频号";

  function privacyDefault(data) {
    return !(data.presentation?.sample === true && data.presentation?.privacy_default === false);
  }

  function words(data) {
    return (Array.isArray(data.word_cloud) ? data.word_cloud : [])
      .filter(row => typeof row?.word === "string" && row.word.trim() && finite(row.count))
      .map(row => ({...row, weight:finite(row.weight) ? Math.min(1,row.weight) : .5}));
  }

  function mountInfo(data) {
    if (document.getElementById('wx-report-info')) return;
    const control=document.getElementById('btn-privacy') || document.getElementById('privacy');
    if (!control) return;
    const button=document.createElement('button');
    button.type='button';button.className='wi-info-button';
    button.setAttribute('aria-label','报告说明');button.title='报告说明';
    button.setAttribute('popovertarget','wx-report-info');
    button.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/></svg>';
    const host=control.closest('.bar') || control.closest('header,.desk-bar') || control.parentElement;
    const style=getComputedStyle(host),right=parseFloat(style.paddingRight)||0,top=parseFloat(style.paddingTop)||0;
    if(style.position==='static')host.style.position='relative';
    host.classList.add('wi-info-host');
    host.style.setProperty('--wi-info-right',right+'px');host.style.setProperty('--wi-info-top',top+'px');
    host.style.paddingRight=(right+44)+'px';
    host.style.minHeight=Math.max(parseFloat(style.minHeight)||0,top+34+(parseFloat(style.paddingBottom)||0))+'px';
    host.append(button);
    const note=document.createElement('aside');note.id='wx-report-info';note.setAttribute('popover','');
    const paragraphs=[
      '统计按所选账号、年份和时区汇总。显示脱敏只改变页面显示，原 HTML 仍保留数据。',
      '收发占比均以全部消息为分母；无法确定发送方的消息单独计数，不归入收到。',
      '语音按消息条数计，不估算时长；文件大小来自消息元数据，重复发送重复计数；收藏按更新时间归类。',
      '朋友圈仅覆盖桌面缓存中的本人动态与互动。排行保留并列结果，不能代表完整历史。',
      '回复时间按同一会话四小时内的换边间隔计算，各用自己的有效样本数作分母。星期日均按日历天数计算，榜单人数不是好友总数。'
    ];
    if (data.unknown_sender>0) paragraphs.push(`发送方不明：${fmtNum(data.unknown_sender)} 条。`);
    if (data.word_cloud_scope) paragraphs.push(String(data.word_cloud_scope));
    note.innerHTML='<h2>关于这份报告</h2>'+paragraphs.map(p=>`<p>${escape(p)}</p>`).join('');
    document.body.append(note);
  }

  function posterMetrics(data) {
    const cards=summaryCards(data);
    const metrics=cards.slice(0,4).map(card=>({label:card.title,value:card.value+' '+card.unit,note:card.notice}));
    const sns=data.annual_extensions?.sections?.sns, row=sns?.interactions;
    const usable=['ok','partial'].includes(cards[4].state);
    for (const [key,label] of [['likes','朋友圈点赞'],['comments','朋友圈评论']]) {
      metrics.push({label,value:usable&&finite(row?.[key])?fmtNum(row[key]):'—',note:usable?(cards[4].state==='partial'?'部分记录':''):cards[4].notice});
    }
    return metrics;
  }

  // Typography only: each poster supplies its own paper, frame and palette.
  function drawPosterMetrics(ctx,data,x,y,width,height,palette) {
    ctx.save();ctx.textAlign='left';ctx.textBaseline='alphabetic';
    const font=palette.font || "'PingFang SC',sans-serif", step=height/2, cell=width/3;
    posterMetrics(data).forEach((metric,i)=>{
      const px=x+(i%3)*cell,py=y+Math.floor(i/3)*step,max=cell-22;
      ctx.strokeStyle=palette.line;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+max,py);ctx.stroke();
      ctx.fillStyle=palette.ink;ctx.font=`500 20px ${font}`;ctx.fillText(metric.label,px,py+25,max);
      ctx.fillStyle=palette.accent;ctx.font=`700 31px ${font}`;ctx.fillText(metric.value,px,py+62,max);
      if(metric.note){ctx.fillStyle=palette.ink;ctx.font=`400 15px ${font}`;ctx.fillText(metric.note,px,py+83,max);}
    });
    ctx.restore();
  }

  // Verified facts for each template's own primary presentation.
  function summaryCards(data, privacyOn = true) {
    const extra = data.annual_extensions;
    const matched = extra && Number(extra.year) === Number(data.year) && extra.tz === data.tz;
    const f = n => finite(n) ? fmtNum(n) : "—";
    const names = {voice:"语音往来",files:"传递的文件",favorites:"收藏夹",sns:"朋友圈"};
    const cards = Object.entries(names).map(([key,title]) => {
      const row = extra?.sections?.[key];
      const usable = matched && ["ok","partial"].includes(row?.status);
      const fallback = !row && ["voice","files"].includes(key) ? data.by_type?.[key === "voice" ? "voice" : "file"] : null;
      const count = usable ? row.count : fallback;
      const state = usable ? row.status : row?.status === "not_requested" ? "not_requested" : row ? "unavailable" : "not_collected";
      const notice = state === "ok" ? "" : state === "partial" ? "部分记录" : state === "not_requested" ? "本次未选择" : row?.reason === "self_user_required" ? "尚未确认本人账号" : state === "unavailable" ? "数据暂不可用" : finite(count) ? "仅有消息条数，未采集明细" : "尚未采集";
      const facts = [];
      if (usable) {
        if (["voice","files"].includes(key)) facts.push(`发出 ${f(row.sent)} 条 · 收到 ${f(row.received)} 条`);
        if (key === "files") facts.push(finite(row.known_bytes) ? `已知大小 ${(row.known_bytes / 1048576).toLocaleString("zh-CN",{maximumFractionDigits:1})} MiB` : "文件大小未知");
        else facts.push(`${f(row.active_days)} 天${key === "favorites" ? "有收藏更新" : key === "voice" ? "有语音往来" : "留下动态"}`);
      }
      return {key,title,value:f(count),unit:key === "favorites" ? "条收藏更新" : key === "sns" ? "条动态" : key === "voice" ? "条语音" : "条文件消息",facts,notice,state};
    });
    const sns = extra?.sections?.sns, row = sns?.interactions;
    const usable = matched && ["ok","partial"].includes(sns?.status) && ["ok","partial"].includes(row?.status) && row.scope === "selected_year_posts_and_notifications";
    const facts = [];
    if (usable) {
      facts.push(`${f(row.comments)} 条评论 · ${f(row.people_count)} 位互动者`);
      const best = row.most_liked, discussed = row.most_commented;
      const peaks=[];
      if (finite(best?.count) && best.count > 0) peaks.push(`获赞最多 ${f(best.count)} 赞${best.tied_count > 1 ? `（${f(best.tied_count)} 条并列）` : ""}`);
      if (finite(discussed?.count) && discussed.count > 0) peaks.push(`评论最多 ${f(discussed.count)} 条${discussed.tied_count > 1 ? `（${f(discussed.tied_count)} 条并列）` : ""}`);
      if(peaks.length)facts.push(peaks.join(' · '));
      const person = row.top_people?.[0];
      if (person) facts.push(`${!privacyOn && person.name ? person.name : person.alias || "互动者 01"} · 参与 ${f(person.posts)} 条动态`);
    }
    cards.push({key:"interactions",title:"朋友圈里的回应",value:usable ? f(row.likes) : "—",unit:"次点赞",facts,
      notice:usable ? (row.status === "partial" || sns.status === "partial" ? "部分记录" : "") : sns?.reason === "self_user_required" ? "尚未确认本人账号" : row?.status === "not_requested" || sns?.status === "not_requested" ? "本次未选择" : sns?.status === "unavailable" ? "数据暂不可用" : "尚未采集互动",state:usable?row.status:"unavailable"});
    return cards;
  }

  function compute(data) {
    const year = Number(data.year);
    const validYear = Number.isInteger(year) && year >= 1 && year <= 9999;
    const weekdays = Array(7).fill(0);
    if (validYear) {
      const date = new Date(0);
      date.setUTCFullYear(year, 0, 1); date.setUTCHours(0, 0, 0, 0);
      while (date.getUTCFullYear() === year) {
        weekdays[(date.getUTCDay() + 6) % 7]++;
        date.setUTCDate(date.getUTCDate() + 1);
      }
    }
    const calendarDays = validYear ? sum(weekdays) : null;
    const matrix = Array.isArray(data.heatmap) && data.heatmap.length === 7 &&
      data.heatmap.every(row => Array.isArray(row) && row.length === 24 && row.every(finite)) ? data.heatmap : null;
    const weekdayTotals = matrix ? matrix.map(sum) : null;
    const weekdayAverages = matrix && validYear ? weekdayTotals.map((n, i) => n / weekdays[i]) : null;
    const workAverage = matrix && validYear ? sum(weekdayTotals.slice(0, 5)) / sum(weekdays.slice(0, 5)) : null;
    const weekendAverage = matrix && validYear ? sum(weekdayTotals.slice(5)) / sum(weekdays.slice(5)) : null;
    const months = new Map((data.monthly || []).map(row => [row.month, row]));
    const quarters = Array.from({ length: 4 }, (_, i) => {
      const rows = Array.from({ length: 3 }, (_, m) => months.get(`${String(year).padStart(4, "0")}-${String(i * 3 + m + 1).padStart(2, "0")}`));
      return rows.every(row => row && finite(row.total)) ? sum(rows.map(row => row.total)) : null;
    });
    const bucketKeys = ["under_1m", "m1_to_5", "m5_to_30", "m30_to_4h"];
    const reply = key => {
      const bucket = data.reply_buckets?.[key];
      if (!bucket || !bucketKeys.every(k => finite(bucket[k]))) return null;
      const values = bucketKeys.map(k => bucket[k]);
      const total = sum(values);
      return { values, total, shares: values.map(n => share(n, total)) };
    };
    const uniqueChats = [...new Map((data.top_chats || []).filter(row => row.chat_username && finite(row.count)).map(row => [row.chat_username, row])).values()];
    const topChatCount = uniqueChats.slice(0, 5).reduce((n, row) => n + row.count, 0);
    const stickerCount = (data.top_sent_stickers || []).slice(0, 5).reduce((n, row) => n + (finite(row.count) ? row.count : 0), 0);
    return {
      calendarDays, weekdays, matrix, weekdayTotals, weekdayAverages, workAverage, weekendAverage, quarters,
      activeRatio: share(data.active_days, calendarDays),
      activeAverage: share(data.total_messages, data.active_days),
      calendarAverage: share(data.total_messages, calendarDays),
      noRecordDays: finite(data.active_days) && calendarDays != null && data.active_days <= calendarDays ? calendarDays - data.active_days : null,
      selfReply: reply("direct_self"), otherReply: reply("other"),
      topChatListed: uniqueChats.slice(0, 5).length,
      topChatShare: uniqueChats.length ? share(topChatCount, data.total_messages) : null,
      stickerShare: Array.isArray(data.top_sent_stickers) ? share(stickerCount, data.sent_sticker_total) : null,
      types: Object.entries(data.by_type || {}).filter(([, count]) => finite(count) && count > 0)
        .sort((a, b) => b[1] - a[1]).map(([type, count]) => ({ type, count, ratio: share(count, data.total_messages) }))
    };
  }

  function monthly(data, key = "total") {
    const values = Array.from({ length: 12 }, (_, month) => {
      const row = (data.monthly || []).find(row => Number(row.month.slice(5)) === month + 1);
      return finite(row?.[key]) ? row[key] : null;
    });
    const max = Math.max(1, ...values.filter(finite));
    const dots = values.map((n, i) => ({ n, x: 32 + i * 60, y: n == null ? 150 : 150 - n / max * 115 }));
    let d = "", connected = false;
    dots.forEach(p => { if (p.n == null) { connected = false; return; } d += `${connected ? "L" : "M"}${p.x},${p.y} `; connected = true; });
    return `<svg class="wi-monthly" viewBox="0 0 724 190" role="img" aria-label="逐月${key === "sent" ? "发出" : key === "received" ? "收到" : "全部"}消息量">
      <path d="M32 150H692" stroke="currentColor" opacity=".2"/>
      <path d="${d}" fill="none" stroke="currentColor" stroke-width="3"/>
      ${dots.map((p, i) => `<g><circle cx="${p.x}" cy="${p.y}" r="${p.n == null ? 2 : 5}" fill="currentColor" opacity="${p.n == null ? .2 : 1}"><title>${i + 1}月：${p.n == null ? "未提供" : fmtNum(p.n) + " 条"}</title></circle><text x="${p.x}" y="178" text-anchor="middle">${i + 1}月</text></g>`).join("")}</svg>`;
  }

  function findings(data) {
    const notes = [], d = compute(data), f = fmtNum;
    const year = String(data.year).padStart(4, "0");
    const months = Array.from({length:12}, (_, i) => (data.monthly || []).find(row => row.month === `${year}-${String(i+1).padStart(2,"0")}`)?.total);
    if (months.every(finite) && sum(months) === data.total_messages && data.total_messages > 0) {
      const high = Math.max(...months), peaks = months.flatMap((n,i)=>n === high ? [i+1] : []);
      if (peaks.length < 12) notes.push(`${peaks.join("、")}月${peaks.length > 1 ? "并列" : ""}消息最多，${peaks.length > 1 ? "各" : "共"}${f(high)} 条。`);
    }
    if (d.weekdayAverages && sum(d.weekdayTotals) === data.total_messages && data.total_messages > 0) {
      const high = Math.max(...d.weekdayAverages), names = ["周一","周二","周三","周四","周五","周六","周日"];
      const peaks = d.weekdayAverages.flatMap((n,i)=>Math.abs(n-high)<1e-9 ? [names[i]] : []);
      if (peaks.length < 7) notes.push(`${peaks.join("、")}${peaks.length>1?"并列":""}日均最高，约 ${high.toLocaleString("zh-CN",{maximumFractionDigits:1})} 条。`);
    }
    if (d.types.length && sum(d.types.map(row=>row.count)) === data.total_messages) {
      const top=d.types[0], tied=d.types.filter(row=>row.count===top.count);
      if (tied.length === 1) notes.push(`${typeLabels[top.type] || "排名首位的消息类型"}占全部消息的 ${fmtPct(top.ratio)}。`);
    }
    return notes;
  }

  function interactionCards(data, privacyOn = true) {
    const extra = data.annual_extensions, sns = extra?.sections?.sns, row = sns?.interactions;
    const esc=escape, f=n=>finite(n)?fmtNum(n):"—";
    const header='<div class="wi-heading" id="sns-interactions"><h2>朋友圈互动</h2></div>';
    if (row?.status === "not_requested") return header+'<div class="wi-panel" data-sns-interactions><p class="wi-note">本次未选择朋友圈互动统计。</p></div>';
    if (!row) return header+`<div class="wi-panel" data-sns-interactions><p class="wi-note">${sns?.status === "not_requested" ? "本次未选择朋友圈互动统计。" : sns?.reason === "self_user_required" ? "尚未确认本人的朋友圈账号，未生成互动排行。" : sns?.status === "unavailable" ? "朋友圈数据未能读取，未生成互动排行。" : "本次未采集朋友圈互动，不能判断哪条获赞或评论最多。"}</p></div>`;
    if (row.status === "unavailable" || sns.status === "unavailable" || Number(extra.year)!==Number(data.year) || extra.tz!==data.tz || row.scope !== "selected_year_posts_and_notifications")
      return header+'<div class="wi-panel" data-sns-interactions><p class="wi-note">未取得可核对的互动记录，不能判断哪条获赞或评论最多。</p></div>';
    const best=(key,title,unit)=>{
      const group=row[key];
      if (!group || !finite(group.count) || group.count === 0) return `<article class="wi-panel wi-sns-best"><h3>${title}</h3><p class="wi-note">没有可排名的${unit === "赞" ? "点赞" : "评论"}记录。</p></article>`;
      const posts=Array.isArray(group.posts)?group.posts.slice(0,3):[];
      return `<article class="wi-panel wi-sns-best">${group.tied_count>1?`<span class="wi-badge">${f(group.tied_count)} 条并列</span>`:""}<h3>${title}</h3><div class="wi-sns-number">${f(group.count)} <small>${unit}</small></div>${posts.map(post=>`<div class="wi-sns-entry"><b>${esc(post.label || "动态")}</b><time>${esc(String(post.published_at || "").replace("T"," ").slice(0,16))}</time><span>${f(post.likes)} 赞 · ${f(post.comments)} 条评论</span></div>`).join("")}${group.tied_count>posts.length?`<p class="wi-note">另有 ${f(group.tied_count-posts.length)} 条并列。</p>`:""}</article>`;
    };
    const people=Array.isArray(row.top_people)?row.top_people.slice(0,5):[];
    const gap = row.status === "partial" || sns.status === "partial" ? '<p class="wi-note wi-gap">存在通知或动态读取缺口；排行只依据当前可核对记录，补齐后可能变化。</p>' : "";
    return header+`<div data-sns-interactions><div class="wi-panel wi-sns-overview"><div><span>点赞</span><strong>${f(row.likes)}</strong></div><div><span>评论</span><strong>${f(row.comments)}</strong></div><div><span>参与互动的人</span><strong>${f(row.people_count)}</strong></div><p>${f(row.posts_with_interactions)} 条动态，留下了他人的互动记录。</p></div><div class="wi-grid">${best("most_liked","获赞最多","赞")}${best("most_commented","评论最多","条评论")}<article class="wi-panel wi-wide"><h3>经常互动的人</h3><p class="wi-note">按参与动态数排序。</p><ol class="wi-people">${people.map((person,i)=>`<li><span class="wi-rank">${f(person.rank)}</span><div class="wi-person"><b>${esc(!privacyOn && person.name ? person.name : person.alias || `互动者 ${i+1}`)}</b><small>${f(person.likes)} 赞 · ${f(person.comments)} 条评论</small></div><strong>${f(person.posts)}<small>条动态</small></strong></li>`).join("")}</ol>${people.length?'<p class="wi-note">最多展示五位；参与动态数相同则并列。</p>':'<p class="wi-note">暂无互动排行。</p>'}</article></div>${gap}</div>`;
  }

  function extensions(data, privacyOn = true) {
    const extra = data.annual_extensions;
    const titles = {voice:"语音往来", sns:"朋友圈", favorites:"收藏夹", files:"文件往来"};
    const labels = {text:"文字",image:"图片",voice:"语音",video:"视频",location:"位置",playlist:"音乐",file:"文件",video_channel:"视频号",article:"公众号文章",link:"链接",other:"其他",unknown:"未知类型",with_text:"含文字的动态",with_media:"含媒体的动态",with_link:"含链接的动态"};
    const f = n => finite(n) ? fmtNum(n) : "—", esc = escape;
    const stat = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    const cards = Object.entries(titles).map(([key,title]) => {
      const row = extra?.sections?.[key];
      if (!row || row.status === "not_requested") {
        const count = (key === "voice" || key === "files") ? data.by_type?.[key === "voice" ? "voice" : "file"] : null;
        const fallback = !row && finite(count) ? `<dl class="wi-stats">${stat(key === "voice" ? "语音消息" : "文件消息", f(count))}</dl><p class="wi-note">来自聊天消息类型统计；未采集${key === "voice" ? "语音收发、月度和活跃天数" : "文件收发、大小和类型明细"}。</p>` : `<p class="wi-note">${row ? "本次未选择此项统计。" : "本次未采集此项数据，不计为零。重新生成完整年报可补充。"}</p>`;
        return `<article class="wi-panel wi-extra" data-extension="${key}"><span class="wi-badge">${row ? "未选择" : finite(count) ? "仅有消息条数" : "未采集"}</span><h3>${title}</h3>${fallback}</article>`;
      }
      const unavailable = !["ok", "partial"].includes(row.status) || Number(extra.year) !== Number(data.year) || extra.tz !== data.tz;
      const badge = unavailable ? "暂不可用" : row.status === "partial" ? "部分记录" : "";
      const head = `<article class="wi-panel wi-extra" data-extension="${key}">${badge?`<span class="wi-badge">${badge}</span>`:""}<h3>${title}</h3>`;
      if (unavailable) return head + `<p class="wi-note">${row.reason === "self_user_required" ? "尚未确认本人的朋友圈账号，本次未读取其他人的动态。" : "本次未取得可核对的数据，不计为零。"}</p></article>`;
      let stats = stat(key === "favorites" ? "该年更新的收藏" : key === "sns" ? "发布的动态" : key === "voice" ? "语音消息" : "文件消息", f(row.count));
      if (key === "voice" || key === "files") {
        stats += stat("本人发出 / 收到", `${f(row.sent)} / ${f(row.received)}`);
        if (row.unknown_sender !== 0) stats += stat("发送方不明", f(row.unknown_sender));
      }
      if (key !== "files") stats += stat(key === "favorites" ? "有更新记录的天数" : "有记录的天数", f(row.active_days));
      if (key === "files") {
        const size = finite(row.known_bytes) ? (row.known_bytes / 1048576).toLocaleString("zh-CN", {maximumFractionDigits:1}) + " MiB" : "—";
        stats += stat("已知文件大小合计", size) + stat("大小未知的文件消息", f(row.unknown_size_count)) + stat("另有合并聊天记录卡片", f(row.chat_history_cards));
      }
      const months = Array.isArray(row.monthly) && row.monthly.length === 12 && row.monthly.every(finite) ? row.monthly : null;
      const peak = Math.max(1, ...(months || []));
      const chart = months ? `<div class="wi-extra-months" role="img" aria-label="十二个月的记录数量">${months.map((n,i)=>`<div><i style="height:${n / peak * 70 + 2}px" title="${i + 1}月：${f(n)} 条"></i><span>${i+1}</span></div>`).join("")}</div>` : "";
      const types = Object.entries(row.types || {}).filter(([,n])=>finite(n) && n > 0).sort((a,b)=>b[1]-a[1]);
      const typeList = types.length ? `<ul class="wi-extra-types">${types.slice(0,8).map(([type,n])=>`<li><span>${esc(labels[type] || (key === "files" && /^[a-z0-9]{1,12}$/.test(type) ? type.toUpperCase() : "其他"))}</span><b>${f(n)}</b></li>`).join("")}</ul>` : "";
      const gap = row.status === "partial" ? `<p class="wi-note wi-gap">${row.report_count_mismatch ? "与主报告的类型条数不一致，可能来自查询期间数据变化或读取缺口，暂不视为同一份完整统计。" : "查询未完整结束或存在读取、解析缺口，以上只汇总已获取记录。"}</p>` : "";
      const peaks=months && Math.max(...months)>0 ? months.flatMap((n,i)=>n===Math.max(...months)?[i+1]:[]) : [];
      const discovery=peaks.length && peaks.length<12 ? `<p class="wi-discovery">${peaks.join("、")}月${peaks.length>1?"并列":""}${key==="favorites"?"更新记录最多":"记录最多"}，${peaks.length>1?"各":"共"}${f(Math.max(...months))} 条。</p>` : "";
      return head + `<dl class="wi-stats">${stats}</dl>${chart}${discovery}${typeList}${gap}</article>`;
    }).join("");
    return `<div class="wi-heading" id="annual-extras"><h2>语音、文件、收藏与朋友圈</h2></div><div class="wi-grid">${cards}</div>${interactionCards(data, privacyOn)}`;
  }

  function coverage(data) {
    const notes=[];
    if (data.total_messages === 0) notes.push("没有可读消息");
    if (data.skipped_shards?.length) notes.push("仅含可读记录");
    if (finite(data.decode_error_count) && data.decode_error_count>0) notes.push(`正文解码异常 ${fmtNum(data.decode_error_count)} 条`);
    if (["monthly","daily","reply_buckets"].some(key=>data[key]==null)) notes.push("部分统计缺失");
    return notes.join(" · ");
  }

  function render(data, privacyOn = true, includeExtensions = true) {
    const d = compute(data), f = fmtNum, pct = fmtPct, esc = escape;
    const dec = n => n == null ? "—" : n.toLocaleString("zh-CN", { maximumFractionDigits: 1 });
    const stat = (label, value, unit = "") => `<div><dt>${label}</dt><dd>${value}<small>${unit}</small></dd></div>`;
    const bar = (label, value, ratio, suffix) => `<div class="wi-bar"><span>${esc(label)}</span><i><b style="width:${Math.min(100, Math.max(0, (ratio || 0) * 100))}%"></b></i><strong>${value}${suffix || ""}</strong></div>`;
    const quarterMax = Math.max(1, ...d.quarters.filter(finite));
    const weekMax = Math.max(1, ...(d.weekdayAverages || []));
    const days = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
    const reply = (label, row) => `<div class="wi-replies"><h3>${label} <small>${row ? `${f(row.total)} 次有效样本` : "缺少分桶数据"}</small></h3>${row?.total ? ["1 分钟内", "1–5 分钟", "5–30 分钟", "30 分钟–4 小时"].map((label, i) => bar(label, pct(row.shares[i], 0), row.shares[i])).join("") : '<p class="wi-note">没有可比较的回复样本。</p>'}</div>`;
    const maxHeat = Math.max(1, ...(d.matrix || []).flat());
    return `<section class="annual-insights" id="annual-insights" aria-label="年度统计补充">
      <div class="wi-heading"><h2>聊天统计</h2></div>
      <ul class="wi-findings" aria-label="本机可读记录中的发现">${findings(data).map(note=>`<li>${esc(note)}</li>`).join("")}</ul>
      <div class="wi-grid">
        <article class="wi-panel" data-dimension="activity"><h3>活跃日历</h3><dl class="wi-stats">
          ${stat("有消息记录的天数占全年", pct(d.activeRatio))}${stat("有记录日平均", dec(d.activeAverage), "条 / 日")}
          ${stat("按全年日历日平均", dec(d.calendarAverage), "条 / 日")}${stat("没有消息记录", f(d.noRecordDays), "天")}
        </dl></article>
        <article class="wi-panel" data-dimension="quarters"><h3>季度消息</h3>
          ${d.quarters.map((value, i) => bar(`${i + 1}季度`, f(value), value == null ? null : value / quarterMax, " 条")).join("")}
          </article>
        <article class="wi-panel wi-wide" data-dimension="week"><div class="wi-split"><div><h3>每周消息</h3><dl class="wi-stats">${stat("周一至周五日均", dec(d.workAverage), "条")}${stat("周六至周日日均", dec(d.weekendAverage), "条")}</dl></div><div>${d.weekdayAverages ? d.weekdayAverages.map((n, i) => bar(days[i], dec(n), n / weekMax)).join("") : '<p class="wi-note">未提供星期与小时分布。</p>'}</div></div>
          ${d.matrix ? `<div class="wi-heat" role="img" aria-label="一周七天、二十四小时的消息量分布"><div class="wi-hours"><span></span>${Array.from({length:24},(_,h)=>`<span>${h % 6 === 0 ? h + '时' : ''}</span>`).join("")}</div>${d.matrix.map((row, i) => `<div class="wi-heat-row"><span>${days[i]}</span>${row.map((n,h)=>`<i style="--heat:${n ? .15 + .85 * n / maxHeat : .05}" title="${days[i]} ${h}:00 · ${f(n)} 条"></i>`).join("")}</div>`).join("")}</div>` : ""}
        </article>
        <article class="wi-panel wi-wide" data-dimension="replies"><h3>回复时间</h3><div class="wi-split">${reply("我在私聊中的回复", d.selfReply)}${reply("对方的回复", d.otherReply)}</div></article>
        <article class="wi-panel" data-dimension="types"><h3>消息类型</h3>${d.types.length ? d.types.map(row => bar(typeLabels[row.type] || row.type, f(row.count), row.ratio, " 条")).join("") : '<p class="wi-note">没有消息类型统计。</p>'}</article>
        <article class="wi-panel" data-dimension="concentration"><h3>常用与常聊</h3><dl class="wi-stats">
          ${stat(`前 ${d.topChatListed || "—"} 个上榜会话占全部消息`, pct(d.topChatShare))}
          ${stat("前五名自定义表情占发送次数", pct(d.stickerShare))}
          ${stat("自定义表情发送", f(data.sent_sticker_total), "次")}${stat("使用过的自定义表情", f(data.sent_sticker_unique), "款")}
        </dl></article>
      </div>${includeExtensions ? extensions(data, privacyOn) : ""}</section>`;
  }
  return { compute, render, monthly, extensions, findings, interactionCards, summaryCards, coverage,
    privacyDefault, words, mountInfo, posterMetrics, drawPosterMetrics };
})();
