const { data: d, values: v, variants = [], images: assets, chapters } = payload;
const group = d.mode === 'group',
  ownerMode = d.mode === 'owner',
  roomMode = group || ownerMode,
  year = d.year,
  types = d.by_type;
const names = chapters.map((c) => c.title);
const fmt = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 });
const num = fmt,
  pad = (n) => String(n).padStart(2, '0');
const percent = (n, t) => (t == null || !t || n == null ? null : Math.round((n / t) * 1000) / 10);
const pool = d.stickers || [],
  gifs = pool.map((s) => assets[s.src]),
  times = pool.map((s) => s.count);
const images = gifs.map((src) => {
  const im = new Image();
  im.src = src;
  return im;
});
const hasRealNames = roomMode && (!v.anonymous || !v.anonymous_members);
const hasStandaloneOwner = ownerMode || (group && Boolean(d.group_owner && !d.group_owner.member_id));
const memberSlots = Array.from({ length: roomMode ? 12 : 0 }, (_, i) => v['member_' + i] != null);
const defaults = () => ({
  theme: +['light', 'editorial-light'].includes(v.theme),
  tone: 0,
  custom: '',
  slots: Array.from({ length: 5 }, (_, i) => {
    let id = pool.findIndex((s) => s.src === v['sticker_' + (i + 1) + '_src']);
    return id < 0 ? null : id;
  }),
  total: !v.show_total,
  slack: !!v.show_slacking,
  pairs: !!v.show_group5_pairs,
  ownerScene: !!v.show_group_owner,
  circle: ownerMode ? !!v.show_owner5_circle : false,
  night: !group && !v.show_late_night,
  undo: !v.show_revoke,
  social: !group && !ownerMode && !v.show_act4_social,
  phrases: !v.show_phrases,
  gift: !!v.show_red_packet,
  hidden: [],
  anon: false,
  groupName: v.anonymous ? '' : v.group_name,
  ownerName: v.anonymous_members || v.owner_name == null || v.owner_name === '神秘群主' ? '' : v.owner_name,
  members: Array.from({ length: roomMode ? 12 : 0 }, (_, i) => {
    const def = '神秘群友 ' + String.fromCharCode(65 + i);
    const val = v['member_' + i];
    return v.anonymous_members || val == null || val === def ? '' : val;
  }),
});
let state = defaults(),
  ratio = 0;
const pages = () =>
  chapters.flatMap(({ enabled, slug }, i) => {
    if (group && slug === 'pairs') return state.pairs ? [i] : [];
    if (group && slug === 'owner') return state.ownerScene ? [i] : [];
    if (ownerMode && slug === 'circle') return state.circle ? [i] : [];
    if (!roomMode && slug === 'social') return !state.social ? [i] : [];
    return enabled ? [i] : [];
  });
const ordinal = (i) => pad(pages().indexOf(i) + 1);
const visible = () => state.slots.map((id, i) => ({ id, i })).filter((x) => x.id !== null);
const copy = (k) => (state.tone ? variants[state.tone]?.[k] : v[k]) || '';
const tone = (a, b, c) => [a, b, c][state.tone];
const alias = (i) =>
  (!state.anon && state.members[i]?.trim()) || '神秘群友 ' + String.fromCharCode(65 + i);
const groupName = () => (!state.anon && state.groupName?.trim()) || '某微信群';
const active = d.active_days != null ? d.active_days + ' 天' + (ownerMode ? '出勤' : group ? '活跃' : '在线') : '';
const badge = () => (roomMode && d.member_count ? d.member_count + ' 位群友' : active);
const totalText = () =>
  state.total
    ? tone(ownerMode ? '今年没少操心' : '这一年没少聊', '话确实不少', '这一年')
    : fmt(d.total_messages) + ' 条消息';
const hours = d.hourly;
const chart = () => hours.map((n, i) => ({ n, i })).filter((x) => !state.night || (x.i >= 6 && x.i < 23));
const peak = () => {
  const data = chart();
  const best = data.reduce((a, b) => (!a || b.n > a.n ? b : a), null);
  return data.find((x) => x.i === d.peak_hour && x.n === best.n) || best;
};
const stamp = (day) => day?.date.slice(5).replace('-', '.');
const dateLabel = (day, label) =>
  day ? label + ' ' + stamp(day) + (day.count == null ? '' : ' · ' + fmt(day.count) + ' 条') : '';
const month = d.peak_month ? Number(d.peak_month.month.slice(5)) : null;
const chars = d.sent_chars;
const charText = chars == null ? '' : chars >= 10000 ? fmt(chars / 10000) + ' 万字' : fmt(chars) + ' 字';
const book = chars >= 2500 ? '≈ ' + fmt(chars / 25000) + ' 本《小王子》' : '';
const split = d.sent != null && d.received != null && d.sent + d.received > 0;
const shares = split ? [d.received, d.sent].map((n) => percent(n, d.received + d.sent)) : [];
const months = d.monthly || [];
const showCurve =
  months.length === 12 &&
  (group || ownerMode || months.every((m) => m.received != null && m.sent != null));
function monthly() {
  if (ownerMode) {
    const sent = months.map((m) => m.total);
    const hasGroup = months.every((m) => m.group_total != null);
    const received = hasGroup ? months.map((m) => m.group_total) : sent;
    const scaleSeries = (arr) => {
      const lo = Math.min(...arr),
        span = Math.max(...arr) - lo;
      return (n) => (span ? 76 - (66 * (n - lo)) / span : 43);
    };
    return {
      received,
      sent,
      hasGroup,
      scaled: scaleSeries(sent),
      scaledGroup: scaleSeries(received),
    };
  }
  const received = months.map((m) => (group ? m.total : m.received)),
    sent = group ? received : months.map((m) => m.sent);
  const min = Math.min(...received, ...sent),
    range = Math.max(...received, ...sent) - min;
  return { received, sent, hasGroup: false, scaled: (n) => (range ? 76 - (66 * (n - min)) / range : 43) };
}
const dayCount = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000;
const offset = (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;
const daily = new Map((d.daily || []).map((x) => [x.date, x.total]));
const complete = d.daily?.reduce((a, x) => a + x.total, 0) === d.total_messages;
const days = daily.size
  ? Array.from({ length: dayCount }, (_, i) => {
      const date = new Date(Date.UTC(year, 0, i + 1)).toISOString().slice(0, 10);
      return { n: daily.get(date) ?? (complete ? 0 : null), date: date.slice(5).replace('-', '.') };
    })
  : [];
const maxDay = Math.max(1, ...days.map((x) => x.n || 0));
const intensity = (n) => (n ? Math.max(0.13, Math.pow(n / maxDay, group ? 0.54 : 0.74)) : 0);
const replyMedianMin = ownerMode ? d.reply_median_minutes : d.direct_self_reply_median_minutes;
const seconds = replyMedianMin == null ? null : Math.round(replyMedianMin * 60);
const replyTime = (m) => (m < 1 ? Math.round(m * 60) + ' 秒' : fmt(m) + ' 分钟');
const other = d.other_reply_median_minutes;
const responseLine = ownerMode
  ? seconds != null
    ? '群主发话后，群友中位 ' + replyTime(replyMedianMin) + ' 接话'
    : ''
  : [
      seconds != null ? '我回别人 ' + replyTime(d.direct_self_reply_median_minutes) : '',
      other != null ? '别人回我 ' + replyTime(other) : '',
    ]
      .filter(Boolean)
      .join(' · ');
const frequency = d.reply_buckets
  ? ['under_1m', 'm1_to_5', 'm5_to_30', 'm30_to_4h'].map((k, i) => [
      ['1 分钟内', '1–5 分钟', '5–30 分钟', '30 分钟–4 小时'][i],
      +d.reply_buckets[k + '_pct'].toFixed(1),
    ])
  : [];
const fast = frequency.length ? frequency[0][1] : null;
const identity = () =>
  state.custom ||
  copy('persona') ||
  (ownerMode ? ownerModeIdentity() : '') ||
  (group ? groupIdentity() : '') ||
  copy('keyword') ||
  [
    seconds != null && seconds < 60 ? seconds + ' 秒秒回' : tone('微信年度总结', '键盘没停过', '这一年'),
    !state.night && d.late_night_sent_days ? tone('深夜常在线', '爱熬夜聊天', '夜猫子') : '',
  ]
    .filter(Boolean)
    .join(' · ');
const closing = () =>
  copy('closing') ||
  (ownerMode
    ? tone('明年继续罩着这个群。', '明年继续一起在群里聊。', '明年继续带队。')
    : group
    ? tone('明年继续在群里聊。', '明年还在这个群里见。', '明年见。')
    : responseLine || active || year + ' 年度回顾');
const pins = (d.pins || []).map((n) => +(n * 100).toFixed(1));
const pinShare = pins.length ? +(100 * d.top5_share).toFixed(1) : null;
const both = d.duality?.bidirectional_count;
const comparisons = ['received', 'sent'].flatMap((k, i) => {
  const a = d.duality?.['group_' + k + '_pct'];
  return a == null ? [] : [[i ? '发出的消息' : '收到的消息', +a.toFixed(1), +(100 - a).toFixed(1)]];
});
const contrast = comparisons.length === 2 && comparisons[0][1] > 50 && comparisons[1][2] > 50;
const persona = contrast ? '群里潜水 · 私聊话多' : '私聊与群聊';
const pinLine = (bold = false) => {
  const share = fmt(pinShare) + '%';
  return pins.length ? '前 ' + pins.length + ' 个聊天占了全年 ' + (bold ? '<b>' + share + '</b>' : share) : '';
};
const phrases = () =>
  (d.lexicon || [])
    .map(({ word, count }, i) => ({ word, n: count, i }))
    .filter((x) => !state.phrases && !state.hidden.includes(x.i));
const emojiStats = (roomMode ? d.emoji : d.top_emojis).slice(0, 3).map((x) => [x.label, x.count]);
const emojiIcon = (label) => ['捂脸', '旺柴', '破涕为笑'].indexOf(label);
const recalled = () => (state.undo ? null : group ? d.revoked : types.revoke);
const recall = () =>
  recalled() == null
    ? ''
    : group
    ? '全群共撤回 ' +
      fmt(recalled()) +
      ' 次' +
      (d.revoked_peak_day
        ? '，' + stamp(d.revoked_peak_day) + ' 一天就撤了 ' + num(d.revoked_peak_day.count) + ' 次'
        : '')
    : '这一年共出现 ' + fmt(recalled()) + ' 次「撤回了一条消息」';
const mediaStats = () => {
  const pairs = [];
  const push = (k, title, n, u = '条') => {
    if (n != null) pairs.push([title, fmt(n) + ' ' + u, k]);
  };
  if (types.text != null && d.total_messages)
    pairs.push(['文字消息', percent(types.text, d.total_messages) + '%', 'text']);
  push('voice', '语音消息', types.voice);
  if (types.image != null || types.video != null)
    push(
      'album',
      types.image == null ? '视频' : types.video == null ? '图片' : '图片与视频',
      (types.image ?? 0) + (types.video ?? 0),
      '份'
    );
  push('quote', '引用回复', types.quote, '次');
  if (types.file != null || types.link != null)
    push(
      'file',
      types.file == null ? '链接' : types.link == null ? '文件' : '文件与链接',
      (types.file ?? 0) + (types.link ?? 0)
    );
  push('smile', '自定义表情', types.emoji ?? d.sent_sticker_total, '次');
  if (!group && state.gift && types.red_packet) push('packet', '红包往来', types.red_packet, '次');
  return pairs;
};
const metric = (n, u, label) => (n == null ? null : [typeof n === 'number' ? num(n) : n, u, label]);
const average = (n) => (n > 0 && n < 0.1 ? '<0.1' : n);
const dayMetrics = () =>
  [
    metric(average(d.workday_avg), '条/日', '工作日'),
    metric(average(d.weekend_avg), '条/日', '周末'),
    !state.night && d.late_night_sent_days != null
      ? metric(d.late_night_sent_days, '晚', '深夜聊天')
      : metric(d.offline_days, '天', '安静天数'),
    metric(d.longest_streak_days, '天', '最长连续聊天'),
  ].filter(Boolean);
const metrics = () =>
  ownerMode
    ? ownerModeMetrics()
    : [
        state.total ? metric(fast, '%', '1 分钟内回复') : metric(d.total_messages, '条', '消息总数'),
        ...(group
          ? [
              metric(d.burst_per_min?.count, '条/分', '最高刷屏'),
              metric(d.echo?.max_streak, '条', '最长复读'),
            ]
          : []),
        group ? metric(d.active_days, '天', '活跃天数') : metric(seconds, '秒', '回复中位数'),
        ...(group
          ? [
              metric(stamp(d.peak_day), '', '聊得最多'),
              metric(month, '月', '最多月份'),
              metric(d.member_count, '人', '群成员'),
            ]
          : [
              ...dayMetrics().slice(d.workday_avg == null ? 0 : 2),
              metric(d.active_days, '天', '全年在线'),
              metric(d.sent_sticker_total, '次', '发出表情'),
            ]),
        metric(types.voice, '条', '语音消息'),
        metric(types.file, '条', '文件'),
      ]
        .filter(Boolean)
        .slice(0, 4);
const captions = () => ({
  clock:
    !state.night && d.latest_sent_night
      ? (d.latest_sent_night < '06:00' ? '凌晨 ' : '') + d.latest_sent_night + ' · 全年最晚一次发送'
      : peak()?.n
      ? pad(peak().i) + ':00 · 最活跃时段'
      : year + ' 年',
  social: '不列名字，只看聊天比例',
  lexicon: phrases().length ? '打字最顺手的几句话' : '最常用的几个小黄脸',
  end: tone('不知道回什么的时候，发个表情最省事。', '懒得打字，全靠它们。', '常用小黄脸'),
  observation: contrast ? '收到的多是群消息，发出去的大多给了私聊。' : '按收到和发出分别统计',
  ask:
    copy('cover_tagline') ||
    tone('今年在微信上聊了多少？', '这一年话挺多吧？', '今年聊了多少？'),
  reply: tone('在的', '在，刚看到', '在'),
  stickers: tone('今年发得最多的表情包', '全靠这几个图撑场', '常用表情包'),
});

const who = (id) => alias(Number(id.slice(1)) - 1);
const isOwner = (id) => Boolean(group && id && d.group_owner?.member_id === id);
const ownerName = () => {
  if (ownerMode) return (!state.anon && state.ownerName?.trim()) || '神秘群主';
  if (!group || !d.group_owner) return '';
  if (d.group_owner.member_id) return who(d.group_owner.member_id);
  return (!state.anon && state.ownerName?.trim()) || '神秘群主';
};
const ownerStatus = () => {
  const o = ownerMode ? { count: d.total_messages, rank: d.owner_rank } : d.group_owner;
  if (!o) return '';
  if (o.count === 0) return '全年潜水';
  if (o.rank && o.rank <= 3) return '亲自坐镇';
  if (o.rank && o.rank <= 5) return '前排带头';
  return '幕后坐镇';
};
const ownerModeAttendance = () =>
  ownerMode && d.active_days != null && d.group_active_days
    ? Math.min(100, Math.round((d.active_days * 100) / d.group_active_days))
    : null;
const ownerModeAsk = () =>
  tone('今年群主在群里有多敬业？', '群主这一年在群里聊了多少？', '群主这一年');
const ownerModeIdentity = () => {
  if (d.total_messages === 0) return tone('全年神隐 · 群友自理', '群主全年潜水', '全年潜水');
  const head =
    seconds != null && seconds < 60
      ? seconds + ' 秒一呼百应'
      : ownerModeAttendance() != null && ownerModeAttendance() >= 80
      ? '全勤坐镇'
      : ownerStatus();
  const tail =
    d.work_pct != null && d.work_pct >= 50
      ? '带头上班摸鱼'
      : !state.night && d.late_night_days >= 10
      ? '深夜常查岗'
      : d.icebreaker_count >= 5
      ? '冷场救星'
      : '';
  return tone([head, tail].filter(Boolean).join(' · '), ownerStatus() + ' · 群主述职', year + ' 群主述职');
};
const ownerModeClockTiles = () => {
  const pct = ownerModeAttendance();
  return [
    d.first_of_day_count != null && ['抢今日首条', num(d.first_of_day_count), '次', '开群早安第一人'],
    d.last_of_day_count != null && ['晚安关门', num(d.last_of_day_count), '次', '发出全群最后一句'],
    !state.night && d.late_night_days != null
      ? ['深夜查岗', num(d.late_night_days), '晚', d.latest_night ? '最晚 ' + d.latest_night + ' 冒泡' : '00:00–05:00']
      : d.active_days != null && ['全年出勤', num(d.active_days), '天', pct != null ? '出勤率 ' + pct + '%' : ''],
    d.peak_day && ['最拼的一天', stamp(d.peak_day), '', d.peak_day.count != null ? num(d.peak_day.count) + ' 条消息' : ''],
  ]
    .filter(Boolean)
    .slice(0, 4);
};
const ownerWorkdayCompare = () => {
  if (d.workday_avg == null || d.weekend_avg == null || (!d.workday_avg && !d.weekend_avg)) return null;
  const ratio = d.weekend_avg > 0 ? d.workday_avg / d.weekend_avg : d.workday_avg > 0 ? 9.9 : 1;
  const tag =
    ratio >= 1.35
      ? '真·带薪水群'
      : ratio <= 0.75
      ? '周末限定出没'
      : '全年均衡营业';
  const desc =
    ratio >= 1.35
      ? '工作日话多 ' + fmt(Math.min(ratio, 9.9)) + ' 倍'
      : ratio <= 0.75
      ? '周末话多 ' + fmt(Math.min(1 / ratio, 9.9)) + ' 倍'
      : '工作日与周末差不多';
  return { wd: d.workday_avg, we: d.weekend_avg, tag, desc };
};
const ownerLengthStyle = () => {
  if (d.avg_chars == null) return null;
  const g = d.group_avg_chars;
  const ratio = g > 0 ? d.avg_chars / g : 1;
  const tag =
    d.avg_chars >= 22 || ratio >= 1.35
      ? '小作文选手'
      : d.avg_chars <= 7 || ratio <= 0.72
      ? '惜字如金派'
      : '长短刚刚好';
  return { own: d.avg_chars, grp: g, tag };
};
const ownerRedPacketLine = () => {
  if (!state.gift || d.red_packet_count == null) return '';
  const totalP = d.group_red_packet_count;
  if (d.red_packet_count === 0)
    return totalP ? '全年 0 红包（全群共 ' + num(totalP) + ' 个）' : '全年未发红包';
  const pct = totalP ? percent(d.red_packet_count, totalP) : null;
  return (
    '群主发了 ' +
    num(d.red_packet_count) +
    ' 个红包' +
    (pct != null ? ' · 占全群 ' + fmt(pct) + '%' : '')
  );
};
const ownerRadar = () => {
  const clamp = (x) => Math.max(12, Math.min(100, Math.round(x)));
  const att = ownerModeAttendance() ?? (d.active_days != null ? (d.active_days / 365) * 100 : 40);
  const call =
    fast != null
      ? fast
      : seconds != null
      ? Math.max(15, 100 - seconds)
      : d.quoted_count != null
      ? Math.min(100, 25 + d.quoted_count * 0.4)
      : 45;
  const rescue =
    d.icebreaker_count != null
      ? d.topic_killer_count != null && d.icebreaker_count + d.topic_killer_count > 0
        ? 25 + (75 * d.icebreaker_count) / (d.icebreaker_count + d.topic_killer_count)
        : Math.min(100, 20 + d.icebreaker_count * 4)
      : 45;
  const chatty =
    d.owner_share != null
      ? Math.min(100, 20 + d.owner_share * 4.2)
      : d.avg_chars != null
      ? Math.min(100, 20 + d.avg_chars * 3)
      : 50;
  const vibe =
    d.ha_count != null || d.by_type?.emoji != null
      ? Math.min(100, 22 + ((d.ha_count || 0) / 25) + ((d.by_type?.emoji || 0) / 18))
      : 50;
  return [
    ['出勤', clamp(att)],
    ['号召', clamp(call)],
    ['救场', clamp(rescue)],
    ['话痨', clamp(chatty)],
    ['气氛', clamp(vibe)],
  ];
};
const ownerVerdicts = () => {
  const lines = [];
  if (d.icebreaker_count != null && d.topic_killer_count != null) {
    lines.push(
      d.topic_killer_count > d.icebreaker_count
        ? '救场 ' + num(d.icebreaker_count) + ' 次，但把天聊死 ' + num(d.topic_killer_count) + ' 次'
        : '打破冷场 ' + num(d.icebreaker_count) + ' 次，远超聊死 ' + num(d.topic_killer_count) + ' 次'
    );
  }
  if (d.longest_absence?.days >= 3) {
    lines.push(
      '最长失联 ' +
        num(d.longest_absence.days) +
        ' 天' +
        (d.longest_absence.group_messages
          ? '，期间群友自聊 ' + num(d.longest_absence.group_messages) + ' 条'
          : '')
    );
  }
  if (d.ha_count >= 50 || d.monologue?.max_streak >= 5) {
    const parts = [
      d.ha_count >= 50 ? '全年打了 ' + num(d.ha_count) + ' 个「哈」' : '',
      d.monologue?.max_streak >= 5 ? '最长自言自语 ' + num(d.monologue.max_streak) + ' 连发' : '',
    ].filter(Boolean);
    lines.push(parts.join('，'));
  }
  if (lines.length < 3 && d.longest_msg?.chars >= 60) {
    lines.push('写过最长 ' + num(d.longest_msg.chars) + ' 字小作文');
  }
  if (lines.length < 3 && state.gift && d.red_packet_count != null) {
    lines.push(ownerRedPacketLine());
  }
  return lines.slice(0, 3);
};
const radarSvg = (size = 176) => {
  const axes = ownerRadar(),
    cx = size / 2,
    cy = size / 2,
    r = size * 0.34;
  const pt = (i, k) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
    return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k];
  };
  const poly = (k) => axes.map((_, i) => pt(i, k).map((n) => n.toFixed(1)).join(',')).join(' ');
  const vals = axes.map(([, v], i) => pt(i, v / 100).map((n) => n.toFixed(1)).join(',')).join(' ');
  return (
    '<svg class="radar" viewBox="0 0 ' +
    size +
    ' ' +
    size +
    '" width="' +
    size +
    '" height="' +
    size +
    '">' +
    [0.35, 0.68, 1]
      .map((k) => '<polygon points="' + poly(k) + '" fill="none" stroke="var(--line)" stroke-width="1"/>')
      .join('') +
    axes
      .map((_, i) => {
        const [x, y] = pt(i, 1);
        return '<line x1="' + cx + '" y1="' + cy + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="var(--line)" stroke-width="1"/>';
      })
      .join('') +
    '<polygon points="' +
    vals +
    '" fill="rgba(7,193,96,.22)" stroke="#07c160" stroke-width="2" stroke-linejoin="round"/>' +
    axes
      .map(([name, val], i) => {
        const [dx, dy] = pt(i, val / 100);
        const [lx, ly] = pt(i, 1.28);
        return (
          '<circle cx="' +
          dx.toFixed(1) +
          '" cy="' +
          dy.toFixed(1) +
          '" r="3" fill="#07c160"/>' +
          '<text x="' +
          lx.toFixed(1) +
          '" y="' +
          (ly + 4).toFixed(1) +
          '" text-anchor="middle" font-size="11" fill="currentColor">' +
          name +
          '</text>'
        );
      })
      .join('') +
    '</svg>'
  );
};
const ownerModeMetrics = () => {
  const pct = ownerModeAttendance();
  return [
    state.total ? metric(fast, '%', '1 分钟内接话') : metric(d.total_messages, '条', '群主发言'),
    pct != null ? metric(pct, '%', '全年出勤率') : metric(d.active_days, '天', '出勤天数'),
    d.owner_rank != null
      ? metric('第 ' + num(d.owner_rank), '名', '全群排名')
      : metric(d.longest_streak_days, '天', '最长连聊'),
    seconds != null
      ? metric(seconds < 60 ? seconds : fmt(replyMedianMin), seconds < 60 ? '秒' : '分', '群友响应')
      : d.icebreaker_count != null
      ? metric(d.icebreaker_count, '次', '打破冷场')
      : metric(d.quoted_count, '次', '被全群引用'),
  ]
    .filter(Boolean)
    .slice(0, 4);
};
const ownerModeClockNote = () =>
  !state.night && d.latest_night
    ? '最晚 ' + d.latest_night + ' 还在群里冒泡'
    : peak()?.n
    ? pad(peak().i) + ':00 · 群主最爱冒泡时段'
    : year + ' 年出勤';
const ownerModeRankLine = () => {
  if (d.total_messages === 0) return '全年 0 条消息 · 群友自主经营';
  return [
    d.owner_rank != null ? '全群第 ' + num(d.owner_rank) + ' 名' : '',
    d.owner_share != null ? '占全群 ' + fmt(d.owner_share) + '%' : '',
  ]
    .filter(Boolean)
    .join(' · ');
};
const ownerSummary = () => {
  const o = d.group_owner;
  if (!o) return '';
  if (o.count === 0) return '0 条消息';
  return [
    num(o.count) + ' 条',
    o.rank ? '第 ' + num(o.rank) + ' 名' : '',
    o.share != null ? fmt(o.share) + '%' : '',
  ]
    .filter(Boolean)
    .join(' · ');
};
const ownerTypeLabels = {
  text: '文字消息',
  emoji: '自定义表情',
  image: '图片',
  voice: '语音消息',
  video: '视频',
  link: '链接分享',
  file: '文件',
  quote: '引用回复',
  video_channel: '视频号',
  miniprogram: '小程序',
};
const ownerInTop5 = () =>
  Boolean(group && d.group_owner?.member_id && d.awards.some((a) => a.member_id === d.group_owner.member_id));
const ownerAttendancePct = () =>
  d.group_owner?.active_days != null && d.active_days
    ? Math.min(100, Math.round((d.group_owner.active_days * 100) / d.active_days))
    : null;
const ownerPartner = () => {
  const o = d.group_owner;
  if (!o) return null;
  if (o.top_partner_id && o.top_partner_count)
    return { id: o.top_partner_id, name: who(o.top_partner_id), count: o.top_partner_count };
  if (o.member_id && d.pairs?.length) {
    const match = d.pairs.find((p) => p.a_id === o.member_id || p.b_id === o.member_id);
    if (match) {
      const otherId = match.a_id === o.member_id ? match.b_id : match.a_id;
      return { id: otherId, name: who(otherId), count: match.count };
    }
  }
  return null;
};
const ownerHourNote = () => {
  const o = d.group_owner;
  if (!o || o.peak_hour == null) return '';
  if (o.work_pct != null && o.peak_hour >= 9 && o.peak_hour < 18) return '上班摸鱼 ' + fmt(o.work_pct) + '%';
  if (o.peak_hour >= 22 || o.peak_hour < 6) return '深夜常冒泡';
  if (o.work_pct != null) return '工作日占 ' + fmt(o.work_pct) + '%';
  return '最常冒泡时段';
};
const ownerSupplement = () => {
  const o = d.group_owner;
  if (!o) return '';
  const pct = ownerAttendancePct();
  const partner = ownerPartner();
  const bits = [
    o.active_days != null ? '出勤 ' + num(o.active_days) + ' 天' + (pct != null ? ' (' + pct + '%)' : '') : '',
    o.peak_hour != null ? pad(o.peak_hour) + ':00 最活跃' : '',
    o.icebreaker_count > 0 ? '打破冷场 ' + num(o.icebreaker_count) + ' 次' : '',
    partner ? '常和 ' + partner.name + ' 接话' : '',
  ].filter(Boolean);
  if (bits.length) return bits.slice(0, 2).join(' · ');
  return o.share != null ? ownerStatus() + ' · 占全群 ' + fmt(o.share) + '%' : ownerStatus();
};
const ownerCards = () => {
  const o = d.group_owner;
  if (!o) return [];
  const pct = ownerAttendancePct();
  const cards = [];
  if (o.active_days != null)
    cards.push([
      '全年出勤',
      num(o.active_days),
      '天',
      pct != null ? '出勤率 ' + pct + '%' : d.active_days ? '全群活跃 ' + num(d.active_days) + ' 天' : '',
    ]);
  if (o.peak_hour != null) cards.push(['最爱冒泡', pad(o.peak_hour) + ':00', '', ownerHourNote()]);
  if (o.top_type && o.top_type_count)
    cards.push(['最爱发', ownerTypeLabels[o.top_type] || o.top_type, '', num(o.top_type_count) + ' 条']);
  if (o.icebreaker_count > 0) cards.push(['打破冷场', num(o.icebreaker_count), '次', '冷场后先开口']);
  if (o.quoted_count > 0) cards.push(['被全群引用', num(o.quoted_count), '次', '发言常被提起']);
  if (state.gift && o.red_packet_count > 0)
    cards.push(['群主发红包', num(o.red_packet_count), '个', '亲自带头气氛']);
  return cards.slice(0, 4);
};
const ownerExtrasLine = () => {
  const o = d.group_owner;
  if (!o) return '';
  const used = new Set(ownerCards().map((c) => c[0]));
  const items = [
    !used.has('被全群引用') && o.quoted_count > 0 ? '被引用 ' + num(o.quoted_count) + ' 次' : '',
    !used.has('打破冷场') && o.icebreaker_count > 0 ? '打破冷场 ' + num(o.icebreaker_count) + ' 次' : '',
    !used.has('群主发红包') && state.gift && o.red_packet_count > 0
      ? '发过 ' + num(o.red_packet_count) + ' 个红包'
      : '',
  ].filter(Boolean);
  return items.join(' · ');
};
const rankLine = () =>
  d.top5_share == null
    ? '按群内发言条数排序'
    : '前 ' + d.awards.length + ' 个人说了全群 ' + fmt(d.top5_share) + '% 的话';
const rankShare = (count) => percent(count, d.total_messages);
const week = () => (d.slacking ? '周' + '一二三四五'[d.slacking.peak_weekday - 1] : '');
const workLine = () =>
  state.slack && d.slacking ? '高峰在' + week() + ' ' + pad(d.slacking.peak_hour) + ':00' : '';
const participation = () =>
  d.active_speakers == null
    ? ''
    : d.member_count && d.active_speakers <= d.member_count
    ? num(d.active_speakers) +
      ' / ' +
      num(d.member_count) +
      ' 人 · ' +
      Math.round((d.active_speakers * 100) / d.member_count) +
      '%'
    : num(d.active_speakers) + ' 人';
const groupIdentity = () =>
  !workLine() && !d.special_awards.night_owl && !d.echo?.events
    ? '群聊年度总结'
    : tone(
        [
          workLine() ? week() + '爱摸鱼' : '常年在线',
          d.special_awards.night_owl ? '半夜不睡觉' : d.echo?.events ? '全群爱复读' : '话挺多',
        ].join(' · '),
        '这个群的这一年',
        year + ' 群聊记录'
      );
const groupAsk = () => tone('今年群里有多能聊？', '今年群里发了多少条消息？', '群里这一年');
const honorsLine = () => tone('不光看话多，各有各的绝活', '不止发言总数，还有这些第一', '单项第一');
const echoLine = () => tone('群里最爱刷的几句话', '全群复读与常用词', '复读与热词');
const hotTitle = () => d.boil_days.length === 3 ? '最热闹的三天' : '最热闹的日子';
const pairLine = () => tone('你们俩要不干脆私聊吧', '三分钟内来回接话最多', '接话最多');
const quoteLine = () =>
  d.most_quoted
    ? '最常被引用：' + who(d.most_quoted.member_id) + ' · ' + num(d.most_quoted.count) + ' 次'
    : '';
const packetLine = () => {
  const packet = d.red_packet;
  if (!state.gift || !packet?.count) return '';
  const total = '全年 ' + num(packet.count) + ' 个';
  return packet.top_sender_id
    ? total + ' · ' + who(packet.top_sender_id) + ' 最多（' + num(packet.top_sender_count) + ' 个）'
    : total + '红包';
};
const records = () =>
  [
    d.burst_per_min && [
      '最高刷屏',
      num(d.burst_per_min.count),
      '条/分',
      stamp(d.burst_per_min) + ' ' + d.burst_per_min.time,
    ],
    d.longest_silence && [
      '最长冷场',
      fmt(d.longest_silence.hours),
      '小时',
      d.longest_silence.breaker_id ? who(d.longest_silence.breaker_id) + ' 先开口' : '',
    ],
  ].filter(Boolean);
const honors = group
  ? [
      [
        'night_owl',
        '熬夜冠军',
        '深夜发言',
        '条',
        'M20.7 14a9 9 0 0 1-11-11 9.1 9.1 0 1 0 11 11Z',
        '#718ccf',
      ],
      [
        'early_bird',
        '早起第一名',
        '清晨首发',
        '次',
        'M2 17h20M5 21h14M6 17a6 6 0 0 1 12 0M12 3v4M3 7l3 3M21 7l-3 3',
        '#e6a13d',
      ],
      ['icebreaker', '冷场救星', '打破冷场', '次', 'M14 2 4 14h7l-1 8 10-12h-7Z', '#24ab80'],
      ['voice_king', '语音大户', '发出语音', '条', 'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4', '#be7dba'],
      [
        'media_king',
        '斗图大户',
        '图片与表情',
        '次',
        'M3 4h18v16H3ZM4 17l5-5 4 4 3-3 5 5M16 8a1 1 0 1 0 .01 0',
        '#e77d62',
      ],
      ['resource_king', '资料搬运工', '文件与链接', '次', 'M3 6h7l2 3h9v11H3ZM7 14h10', '#508fc9'],
    ].flatMap(([key, title, desc, unit, path, color]) =>
      d.special_awards[key] ? [{ ...d.special_awards[key], key, title, desc, unit, path, color }] : []
    )
  : [];
