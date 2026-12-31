const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const paths = {
  quote: 'M10 6H4v6h4q0 4-4 6m16-12h-6v6h4q0 4-4 6',
  packet: 'M4 3h16v18H4ZM4 7q8 7 16 0M12 10a2 2 0 1 0 .01 0',
  left: 'M15.5 3L6.5 12l9 9',
  right: 'M8.5 3l9 9-9 9',
  close: 'M5 5l14 14M5 19L19 5',
  dots: '<g fill="currentColor" stroke="none"><circle cx="4" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="20" cy="12" r="1.8"/></g>',
  mark: '<path fill="currentColor" stroke="none" d="M3 16A9 9 0 1 1 9 19L3 21Z"/><circle cx="16.5" cy="15.6" r="6.6" fill="currentColor" stroke="var(--bg)" stroke-width="1.4"/><path d="M18 20L22 22L21 18" fill="currentColor" stroke-width=".5"/>',
  tune: 'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h4m4 0h10M10 4a2 2 0 1 0 .01 0M16 10a2 2 0 1 0 .01 0M9 16a2 2 0 1 0 .01 0',
  reset: 'M4 4v5h5M4.5 9a8 8 0 1 1 .4 7',
  moon: 'M20.7 14a9 9 0 0 1-11-11 9.1 9.1 0 1 0 11 11Z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M12 7a5 5 0 1 0 .01 0',
  pen: 'M4 16L17 3l4 4L8 20l-5 1 1-5ZM14 6l4 4',
  share: 'M12 15V2m-4 4 4-4 4 4M7 9H4v12h16V9h-3',
  download: 'M12 2v14m-5-5 5 5 5-5M4 16v5h16v-5',
  talk: 'M12 1.6a10.4 10.4 0 1 0 .01 0M8.5 11q.8 1 0 2M11 9q2.5 3 0 6M13.7 6.6q4.6 5.4 0 10.8',
  smile: 'M12 1.6a10.4 10.4 0 1 0 .01 0M8 14q4 6 8 0M8.5 8.5v1M15.5 8.5v1',
  plus: 'M12 1.6a10.4 10.4 0 1 0 .01 0M6 12h12M12 6v12',
  wave: '<path d="M16 10q-1.6 2 0 4"/><path d="M12.6 7q-4 5 0 10"/><path d="M9 4q-6 8 0 16"/>',
  file: 'M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6m-6 4h4',
  book: 'M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1ZM12 6v15',
  chart: 'M4 20V10m8 10V4m8 16v-7',
  clock: 'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',
  calendar: 'M3 5h18v16H3ZM3 10h18M8 3v4m8-4v4',
  eye: 'M2 12Q12-3 22 12 12 27 2 12ZM12 9a3 3 0 1 0 .01 0M3 3l18 18',
  check: 'M4 12l5 5L20 6',
};
function icon(k) {
  let d = paths[k];
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="' +
    (['plus', 'talk', 'smile'].includes(k) ? 1.5 : 1.85) +
    '" stroke-linecap="round" stroke-linejoin="round">' +
    (d[0] == '<' ? d : '<path d="' + d + '"/>') +
    '</svg>'
  );
}
all('[data-icon]').forEach((x) => (x.innerHTML = icon(x.dataset.icon)));

let page = pages()[0],
  kind = pages().at(-1),
  slot = 0,
  timer,
  voiceTimer,
  tipPinned = false;
const heat = (n) =>
  n ? 'color-mix(in srgb,#07c160 ' + intensity(n) * 100 + '%,var(--soft))' : 'var(--line)';
function directory() {
  const buttons = (attr) =>
    pages()
      .map(
        (i) =>
          '<button data-' +
          attr +
          '="' +
          i +
          '"><small>' +
          ordinal(i) +
          '</small>' +
          safe(names[i]) +
          '</button>'
      )
      .join('');
  $('nav').innerHTML = buttons('page');
  $('#picker').innerHTML = buttons('kind');
  $('#count').textContent = pad(pages().length);
  if (!pages().includes(page)) page = pages().find((i) => i > page) ?? pages()[0];
}
const pic = (id) => '<img draggable="false" alt="表情 ' + pad(id + 1) + '" src="' + gifs[id] + '">';
function safe(s) {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const avatar = (out) =>
  out
    ? '<svg class="avatar" viewBox="0 0 38 38"><defs><linearGradient id="sky" x2=".6" y2="1"><stop stop-color="#a7c3e2"/><stop offset="1" stop-color="#486394"/></linearGradient></defs><rect width="38" height="38" fill="url(#sky)"/><circle cx="24" cy="13" r="7" fill="#ffefcf"/><path d="M0 35L14 13L32 38H0" fill="#34466a"/><path d="M7 38L29 19L43 32V38" fill="#192940"/></svg>'
    : '<svg class="avatar" viewBox="0 0 38 38"><rect width="38" height="38" fill="#e9e7dc"/><rect x="6" y="8" width="26" height="24" rx="4" fill="#fff"/><path d="M6 12Q6 8 10 8H28Q32 8 32 12V15H6" fill="#ec6655"/><path d="M13 6v5m12-5v5" stroke="#434541" stroke-width="2.5" stroke-linecap="round"/><text x="19" y="28" text-anchor="middle" font-weight="750" font-size="14" fill="#232420">' +
      String(year).slice(-2) +
      '</text></svg>';
const row = (s, out = false, cl = '') =>
  '<div class="row ' + (out ? 'out ' : '') + cl + '">' + avatar(out) + s + '</div>';
const bubble = (s, out, cl = '') => row('<div class="bubble ' + cl + '">' + s + '</div>', out);
const note = (s) => '<div class="note">' + s + '</div>';
const label = (k, t) => '<div class="cap">' + icon(k) + t + '</div>';
const metricGrid = (a) =>
  !a.length
    ? ''
    : '<div class="grid">' +
      a
        .map(
          ([n, u, t], i) =>
            '<div class="tile"><small>' + t + '</small><strong>' + n + '</strong> ' + u + '</div>'
        )
        .join('') +
      '</div>';

const tag = () => (badge() ? '<div class="tag"><i></i>' + badge() + '</div>' : '');
const signature = () =>
  '<div class="signature">' + icon('mark') + year + (ownerMode ? ' 群主述职' : ' 年度回顾') + tag() + '</div>';
const empty = (text) => '<div class="unavailable">' + icon('calendar') + '<p>' + text + '</p></div>';
const totals = () =>
  bubble(
    state.total ? totalText() : '<b>' + num(d.total_messages) + '</b> 条消息',
    true,
    state.total ? '' : 'number'
  );
function spark() {
  const { received, sent, hasGroup, scaled, scaledGroup } = monthly();
  const curve = (a, c, id) => {
    let d = 'M0 ' + a[0];
    for (let i = 1; i < a.length; i++) {
      let x = i * 24;
      d += ' C' + (x - 12) + ' ' + a[i - 1] + ' ' + (x - 12) + ' ' + a[i] + ' ' + x + ' ' + a[i];
    }
    return (
      '<linearGradient id="' +
      id +
      '" x1="0" y1="0" x2="0" y2="1"><stop stop-color="' +
      c +
      '" stop-opacity=".23"/><stop offset="1" stop-color="' +
      c +
      '" stop-opacity="0"/></linearGradient><path d="' +
      d +
      'V85H0Z" fill="url(#' +
      id +
      ')"/><path d="' +
      d +
      '" fill="none" stroke="' +
      c +
      '" stroke-width="1.8"/>'
    );
  };
  const ranges = received
    .map((n, i) => {
      const t = ownerMode
        ? i +
          1 +
          ' 月 · 群主 ' +
          num(sent[i]) +
          ' 条' +
          (hasGroup ? ' · 全群 ' + num(n) + ' 条' : '')
        : group
        ? i + 1 + ' 月 · ' + num(n) + ' 条'
        : i +
          1 +
          ' 月 · ' +
          (state.total
            ? n + sent[i]
              ? '收到 ' + percent(n, n + sent[i]) + '% · 发出 ' + percent(sent[i], n + sent[i]) + '%'
              : '无消息'
            : '收到 ' + num(n) + ' · 发出 ' + num(sent[i]) + ' 条');
      return '<button aria-label="' + t + '" data-tip="' + t + '"><i></i></button>';
    })
    .join('');
  return (
    '<div class="trend"><svg class="spark" viewBox="0 0 264 86" preserveAspectRatio="none">' +
    [15, 40, 65]
      .map((y) => '<path d="M0 ' + y + 'H264" stroke="var(--line)" stroke-dasharray="3 3"/>')
      .join('') +
    (group || (ownerMode && !hasGroup)
      ? ''
      : curve(received.map(ownerMode ? scaledGroup : scaled), '#939ba8', 'gr')) +
    curve(sent.map(scaled), '#26bd79', 'gn') +
    '</svg><div class="ranges">' +
    ranges +
    '</div></div>'
  );
}

function intro() {
  const amounts = split
    ? '<div class="split">' +
      ['收到', '发出']
        .map(
          (s, i) =>
            '<div><small><i></i>' +
            s +
            '</small><b>' +
            (state.total ? shares[i] + '%' : num(i ? d.sent : d.received)) +
            '</b>' +
            (state.total ? '' : '<span>' + shares[i] + '%</span>') +
            '</div>'
        )
        .join('') +
      '</div><div class="tug"></div>'
    : '';
  const curve = showCurve ? spark() + '<div class="months">1 月<span>6 月</span>12 月</div>' : '';
  const writing = charText
    ? '<div class="book">' +
      icon('book') +
      '<div>敲字 <b>' +
      charText +
      '</b><small>' +
      book +
      '</small></div></div>'
    : '';
  const details = amounts + curve + writing;
  return (
    note(year + ' 年 12 月 31 日') +
    bubble(safe(captions().ask)) +
    totals() +
    (details
      ? row('<div class="card ledger">' + label('chart', '收发统计') + details + '</div>')
      : note(active))
  );
}
function reply() {
  const watch =
    '<div class="watch"><svg width="128" height="128" viewBox="0 0 128 128">' +
    Array.from(
      { length: 60 },
      (_, i) =>
        '<path d="M64 3v' +
        (i % 5 ? 5 : 10) +
        '" stroke-width="2" stroke-linecap="round" stroke="currentColor" transform="rotate(' +
        i * 6 +
        ' 64 64)"/>'
    ).join('') +
    '</svg><strong><b id="seconds">00</b>s</strong><button data-do="replay">' +
    icon('reset') +
    '重播</button></div>';
  const response = frequency.length
    ? '<div class="card responses"><div><b>' +
      fast +
      '%</b> 1 分钟内回复</div>' +
      frequency
        .map(([s, n]) => '<div class="response">' + s + '<div><i></i></div><span>' + n + '%</span></div>')
        .join('') +
      (responseLine ? '<p>' + responseLine + '</p>' : '') +
      '</div>'
    : '';
  return (
    note('私聊 · 回复中位数') +
    (seconds != null
      ? bubble('在吗？') + watch + row('<div class="bubble">' + captions().reply + '</div>', true, 'answer')
      : '') +
    (response || (responseLine ? note(responseLine) : empty('今年回复记录不多，暂无法统计')))
  );
}
function band() {
  const p = peak();
  if (!p?.n) return '';
  return (
    '<div class="card clock">' +
    label(
      'clock',
      group ? safe(copy('pulse_title') || names[1]) : state.night ? '日间消息分布' : '24 小时消息分布'
    ) +
    '<div class="peak"><b>' +
    pad(p.i) +
    ':00</b> 聊天高峰</div><div class="bars">' +
    chart()
      .map(({ n, i }) => {
        const text = pad(i) + ':00 · ' + num(n) + ' 条';
        return (
          '<button data-tip="' +
          text +
          '" aria-label="' +
          text +
          '" class="' +
          (group && workLine() && i === d.slacking.peak_hour
            ? 'workbar'
            : i === p.i
            ? 'peakbar'
            : i < 6 || i === 23
            ? 'late'
            : '') +
          '"><i></i>' +
          (i % 6 === 0 || i === (state.night ? 22 : 23) ? '<small>' + pad(i) + '</small>' : '') +
          '</button>'
        );
      })
      .join('') +
    '</div></div>'
  );
}
function clockScene() {
  const extremes = [d.peak_day, d.quietest_day]
    .map((x, i) =>
      x
        ? '<div><small>' +
          ['最多', '最少'][i] +
          ' <b>' +
          stamp(x) +
          '</b></small>' +
          (x.count != null ? '<strong>' + num(x.count) + '</strong> 条' : '') +
          '</div>'
        : ''
    )
    .join('');
  const stats = dayMetrics(),
    cut = d.workday_avg == null ? 0 : 2;
  const bars = band();
  const details =
    bars +
    '<div class="clock-stats">' +
    metricGrid(stats.slice(0, cut)) +
    (extremes ? '<div class="extremes">' + extremes + '</div>' : '') +
    metricGrid(stats.slice(cut)) +
    '</div>';
  return (
    note(captions().clock) +
    details +
    (active ? note('全年 ' + active + ' · ' + d.offline_days + ' 天无消息') : '') +
    (!bars && !extremes && !stats.length ? empty('暂无分时记录') : '')
  );
}
function social() {
  const upper = comparisons.length
    ? '<div class="card dual"><div class="persona">' +
      persona +
      '</div>' +
      comparisons
        .map(
          ([name, a, b]) =>
            '<div class="compare"><div>' +
            name +
            '<span>群聊 ' +
            a +
            '%</span><b>私聊 ' +
            b +
            '%</b></div><div class="duo"><i></i></div></div>'
        )
        .join('') +
      '<p>' +
      captions().observation +
      '</p></div>'
    : '';
  const lower =
    pins.length || both != null
      ? '<div class="card concentration">' +
        (both != null ? '<div class="insight"><strong>' + num(both) + '</strong> 人双向聊过</div>' : '') +
        (pins.length ? '<p>' + pinLine(true) + '</p>' : '') +
        pins
          .map(
            (p, i) =>
              '<button class="pinned" data-tip="常聊 ' +
              pad(i + 1) +
              ' · 占全年对话 ' +
              p +
              '%"><span class="abstract a' +
              i +
              '"></span>常聊 ' +
              pad(i + 1) +
              '<span class="track"><i></i></span><b>' +
              p +
              '%</b></button>'
          )
          .join('') +
        '</div>'
      : '';
  return note(captions().social) + (upper + lower || empty('今年暂无私聊与群聊统计'));
}
function media() {
  const items = mediaStats();
  const entry = (k) => items.find((x) => x[2] === k);
  const pair = (...keys) => {
    const parts = keys
      .map(entry)
      .filter(Boolean)
      .map(
        ([s, n, k]) =>
          '<div class="mini ' +
          k +
          '"><div>' +
          icon(k) +
          (k === 'file' && s === '文件与链接' ? '分享次数' : s) +
          '</div><strong>' +
          n +
          '</strong>' +
          (['quote', 'file'].includes(k)
            ? '<small>' + (k === 'quote' ? '习惯带原文' : s) + '</small>'
            : '') +
          '</div>'
      );
    return parts.length ? row('<div class="card pair">' + parts.join('') + '</div>') : '';
  };
  const album = entry('album');
  return (
    (entry('text') ? bubble('文字消息 <b>' + entry('text')[1] + '</b>', true) : '') +
    (entry('voice')
      ? row(
          '<button class="bubble audio" data-do="play" aria-label="播放语音动画">语音' +
            (group ? ' 60″' : '') +
            icon('wave') +
            '</button><small class="voice-count">' +
            entry('voice')[1] +
            '</small>',
          true
        )
      : '') +
    (album
      ? row(
          '<div class="card album"><div>' +
            album[0] +
            '<strong>' +
            album[1] +
            '</strong></div><div class="frames"><i></i><i></i><i></i><i></i></div></div>'
        )
      : '') +
    pair('quote', 'file') +
    (group && entry('smile') && items.length === 1 ? pair('smile') : '') +
    (group
      ? (quoteLine()
          ? row(
              '<div class="card mention">' +
                icon('quote') +
                '<span>' +
                safe(quoteLine()) +
                (isOwner(d.most_quoted?.member_id) ? '<span class="owner-pill">群主</span>' : '') +
                '</span></div>'
            )
          : '') +
        (packetLine()
          ? row(
              '<div class="card gift">' +
                label('packet', '群红包') +
                '<p>' +
                safe(packetLine()) +
                (isOwner(d.red_packet?.top_sender_id) ? '<span class="owner-pill">群主</span>' : '') +
                '</p></div>'
            )
          : '')
      : ownerMode
      ? (d.quoted_count != null
          ? row(
              '<div class="card mention">' +
                icon('quote') +
                '<span>被全群引用 ' +
                num(d.quoted_count) +
                ' 次</span></div>'
            )
          : '') +
        (state.gift && d.red_packet_count
          ? row(
              '<div class="card gift">' +
                label('packet', '群主发红包') +
                '<p>全年发出 ' +
                num(d.red_packet_count) +
                ' 个红包</p></div>'
            )
          : '')
      : pair('smile', 'packet')) +
    (recall() ? note(recall()) : '') +
    ((!group || (!quoteLine() && !packetLine())) &&
    (!ownerMode || (d.quoted_count == null && !(state.gift && d.red_packet_count))) &&
    !items.length &&
    !recall()
      ? empty('暂无消息分类统计')
      : '')
  );
}
function faces() {
  if (!emojiStats.length) return '';
  return (
    '<div class="card faces"><h3>微信小黄脸 <span>Top ' +
    emojiStats.length +
    '</span></h3><div class="face-list">' +
    emojiStats
      .map(
        ([name, n]) =>
          '<div>' +
          (emojiIcon(name) < 0
            ? '<span class="glyph">' + icon('smile') + '</span>'
            : face(emojiIcon(name))) +
          '<span>[' +
          name +
          ']</span><strong>' +
          num(n) +
          ' <small>次</small></strong></div>'
      )
      .join('') +
    '</div>' +
    (!group ? '<p>' + captions().end + '</p>' : '') +
    '</div>'
  );
}
function lexicon() {
  const a = phrases();
  return (
    (group ? '' : note(captions().lexicon)) +
    '<div class="lex ' +
    (!a.length ? 'expanded' : '') +
    '">' +
    (a.length
      ? '<div class="sayings">' +
        a
          .map(({ word, n, i }) =>
            row(
              '<button class="bubble" data-phrase="' +
                i +
                '" aria-label="隐藏短句 ' +
                word +
                '">' +
                word +
                '</button><small>×' +
                num(n) +
                '</small>',
              true
            )
          )
          .join('') +
        '</div>'
      : '') +
    faces() +
    (!a.length && !emojiStats.length && !d.echo ? empty('暂无常用短句与表情') : '') +
    '</div>'
  );
}
function fight() {
  let v = visible();
  return (
    note(captions().stickers) +
    '<div class="stream">' +
    v
      .map(({ id, i }, j) =>
        row(
          '<button data-slot="' +
            i +
            '" class="sticker" aria-label="更换表情 ' +
            pad(id + 1) +
            '">' +
            pic(id) +
            '<span><b class="' +
            (id === 0 ? 'top' : '') +
            '">#' +
            pad(id + 1) +
            '</b>' +
            times[id] +
            ' 次</span><em>换一张</em></button>',
          !!(j % 2)
        )
      )
      .join('') +
    '</div>' +
    (v.length
      ? ''
      : !pool.length
      ? empty(
          d.sent_sticker_total != null
            ? '全年发出 ' + num(d.sent_sticker_total) + ' 次自定义表情'
            : '今年暂无可展示的表情包'
        )
      : '<button data-slot="0" class="add">' + icon('plus') + ' 添加表情</button>')
  );
}

function pass() {
  const selected = visible();
  const calendar = days.length
    ? '<div class="year"><div>' +
      (ownerMode ? '群主出勤日历' : '全年聊天日历') +
      '<small>' +
      dateLabel(d.peak_day, '最多') +
      '</small></div><div class="heat">' +
      days
        .map(({ n, date }) => {
          const text = date + ' · ' + (n == null ? '无记录' : num(n) + ' 条');
          return '<button data-tip="' + text + '" aria-label="' + text + '"></button>';
        })
        .join('') +
      '</div><div class="months">1 月<span>4 月</span><span>7 月</span><span>10 月</span>12 月</div></div>'
    : '';
  return (
    '<article>' +
    signature() +
    '<button data-do="edit" id="badge">' +
    safe(identity()) +
    icon('pen') +
    '</button><p>' +
    safe(closing()) +
    '</p>' +
    ((group && d.group_owner) || ownerMode
      ? '<div class="owner-sign"><span class="owner-pill">群主</span><b>' +
        safe(ownerName()) +
        '</b><small>' +
        ownerStatus() +
        '</small></div>'
      : '') +
    calendar +
    metricGrid(metrics()) +
    (selected.length
      ? '<div class="dock">' +
        selected.map(({ i, id }) => '<button data-slot="' + i + '">' + pic(id) + '</button>').join('') +
        '</div>'
      : '') +
    (roomMode ? stampMark() : '') +
    '</article>'
  );
}

const stampMark = () => '<div class="safety">' + icon('check') + v.safety + '</div>';
const groupCss = {
  cover: 'g0',
  pulse: 'g1',
  awards: 'g2',
  owner: 'g-owner',
  honors: 'g3',
  pairs: 'g4',
  echo: 'g5',
  media: 'g6',
  pass: 'g7',
};
const slugOf = (i) => chapters[i]?.slug;
const pageBySlug = (s) => chapters.findIndex((c) => c.slug === s);
function groupOwnerScene() {
  const o = d.group_owner;
  if (!o) return empty('暂无群主统计');
  const cards = ownerCards();
  const partner = ownerPartner();
  const extras = ownerExtrasLine();
  return (
    note('群主年度考勤') +
    '<div class="card owner-hero"><div class="owner-hero-top"><span class="owner-pill">群主</span><em>' +
    ownerStatus() +
    '</em></div><h2>' +
    safe(ownerName()) +
    '</h2><p>' +
    ownerSummary() +
    '</p></div>' +
    (cards.length
      ? '<div class="grid owner-grid">' +
        cards
          .map(
            ([k, val, unit, sub]) =>
              '<div class="tile"><small>' +
              k +
              '</small><strong>' +
              val +
              '</strong>' +
              (unit ? ' ' + unit : '') +
              (sub ? '<p>' + safe(sub) + '</p>' : '') +
              '</div>'
          )
          .join('') +
        '</div>'
      : '') +
    (partner
      ? '<div class="card owner-partner"><small>群主头号捧哏</small><div><div class="bubble">' +
        safe(ownerName()) +
        '</div><span>↔</span><div class="out"><div class="bubble">' +
        safe(partner.name) +
        '</div></div></div><b>一年来回接话 ' +
        num(partner.count) +
        ' 次</b></div>'
      : '') +
    (extras ? note(extras) : '')
  );
}
function groupScene() {
  const slug = slugOf(page);
  if (slug === 'cover') {
    const curve = showCurve
      ? spark() + '<div class="months">1 月<span>4 月</span><span>7 月</span><span>10 月</span>12 月</div>'
      : '';
    const stats = [
      d.active_days != null && ['活跃天数', d.active_days + ' 天'],
      participation() && ['发过言的人', participation()],
      d.group_owner && ['群主', safe(ownerName())],
    ].filter(Boolean);
    return (
      note(year + ' 年 12 月 31 日') +
      bubble(groupAsk()) +
      totals() +
      '<article class="tide">' +
      label('chart', '12 个月消息走势') +
      (month ? '<span class="season">' + month + ' 月最热闹</span>' : '') +
      curve +
      stats.map(([k, n]) => '<div class="tide-row">' + k + '<b>' + n + '</b></div>').join('') +
      stampMark() +
      '</article>'
    );
  }
  if (slug === 'pulse') {
    const work = workLine()
      ? '<div class="card office"><div>' +
        label('clock', '上班摸鱼') +
        '</div><div>工作日 9–18 点占 <b>' +
        fmt(d.slacking.work_pct) +
        '%</b><small>' +
        workLine() +
        '</small></div></div>'
      : '';
    const hot = d.boil_days.length
      ? '<div class="card boil">' +
        label('calendar', hotTitle()) +
        d.boil_days
          .map(
            (x, i) =>
              '<div><em>' +
              pad(i + 1) +
              '</em><b>' +
              stamp(x) +
              '</b><small>' +
              (x.peak_hour != null ? pad(x.peak_hour) + ':00 · ' + num(x.peak_hour_count) + ' 条' : '') +
              '</small><strong>' +
              num(x.count) +
              ' 条</strong></div>'
          )
          .join('') +
        '</div>'
      : d.peak_day
      ? note(dateLabel(d.peak_day, '最热闹'))
      : '';
    const rec = records()
      .map(
        ([k, n, u, s]) =>
          '<div class="tile"><small>' +
          k +
          '</small><strong>' +
          n +
          '</strong> ' +
          u +
          '<p>' +
          safe(s) +
          '</p></div>'
      )
      .join('');
    return (
      band() +
      work +
      hot +
      (rec ? '<div class="grid">' + rec + '</div>' : '') +
      (!work && !rec && !peak()?.n && !d.boil_days.length && !d.peak_day
        ? note(active || year + ' 年')
        : '')
    );
  }
  if (slug === 'awards') {
    const inTop = ownerInTop5();
    const ownerCard = d.group_owner
      ? '<div class="card owner-card"><span class="owner-pill">群主</span><div><b>' +
        safe(ownerName()) +
        '</b><small>' +
        (inTop ? safe(ownerSupplement()) : ownerStatus()) +
        '</small></div>' +
        (inTop ? '<em>' + ownerStatus() + '</em>' : '<strong>' + ownerSummary() + '</strong>') +
        '</div>'
      : '';
    return (
      note(safe(copy('awards_title') || names[page]) + ' · 按发言条数排序') +
      (d.awards.length
        ? '<div class="card ranks">' +
          label('chart', rankLine()) +
          d.awards
            .map(
              ({ member_id, count }, i) =>
                '<div class="award"><i class="abstract a' +
                i +
                '"></i><div><b>' +
                safe(who(member_id)) +
                (isOwner(member_id) ? '<span class="owner-pill">群主</span>' : '') +
                '</b><small>' +
                safe(v['title_' + i]) +
                (d.top5_share != null ? ' · ' + rankShare(count) + '%' : '') +
                '</small><div class="score"><i></i></div></div><strong>' +
                num(count) +
                ' <small>条</small></strong></div>'
            )
            .join('') +
          '</div>'
        : '') +
      ownerCard
    );
  }
  if (slug === 'owner') return groupOwnerScene();
  if (slug === 'honors')
    return (
      note(honorsLine()) +
      '<div class="honors">' +
      honors
        .map(
          (x) =>
            '<div class="card honor"><span><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="' +
            x.color +
            '" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' +
            x.path +
            '"/></svg></span><h3>' +
            x.title +
            '</h3><b>' +
            safe(who(x.member_id)) +
            (isOwner(x.member_id) ? '<span class="owner-pill">群主</span>' : '') +
            '</b><small>' +
            x.desc +
            ' ' +
            num(x.count) +
            ' ' +
            x.unit +
            '</small></div>'
        )
        .join('') +
      '</div>'
    );
  if (slug === 'pairs')
    return (
      note(pairLine()) +
      d.pairs
        .map(
          ({ a_id, b_id, count }, i) =>
            '<div class="card duet"><small>搭档 ' +
            pad(i + 1) +
            '</small><div><div class="bubble">' +
            safe(who(a_id)) +
            (isOwner(a_id) ? '<span class="owner-pill">群主</span>' : '') +
            '</div><span>↔</span><div class="out"><div class="bubble">' +
            safe(who(b_id)) +
            (isOwner(b_id) ? '<span class="owner-pill">群主</span>' : '') +
            '</div></div></div><b>一年来回接话 ' +
            num(count) +
            ' 次</b></div>'
        )
        .join('')
    );
  if (slug === 'echo') {
    const echo = d.echo
      ? '<div class="card echo"><div>' +
        label('quote', '全群复读') +
        '<p>一年一起复读 <b>' +
        num(d.echo.events) +
        '</b> 次</p><small>最长连续 ' +
        num(d.echo.max_streak) +
        ' 条</small></div><div class="repeat">' +
        [1, 2, 3].map(() => '<i>•••</i>').join('') +
        '</div></div>'
      : '';
    return echo + lexicon();
  }
  if (slug === 'media') return media();
  return pass();
}
function aliasControls() {
  const host = $('#aliases');
  const wasOpen = host.querySelector('details')?.open;
  host.hidden = false;
  const fields =
    '<label>群名<input autocomplete="off" maxlength="24" data-alias="0" placeholder="某微信群" value="' +
    safe(state.groupName) +
    '"></label>' +
    (hasStandaloneOwner
      ? '<label>群主<input autocomplete="off" maxlength="24" data-alias="owner" placeholder="神秘群主" value="' +
        safe(state.ownerName) +
        '"></label>'
      : '') +
    state.members
      .map((name, i) =>
        !memberSlots[i]
          ? ''
          : '<label>群友 ' +
            String.fromCharCode(65 + i) +
            '<input autocomplete="off" maxlength="24" data-alias="' +
            (i + 1) +
            '" placeholder="神秘群友 ' +
            String.fromCharCode(65 + i) +
            '" value="' +
            safe(name) +
            '"></label>'
      )
      .join('');
  host.innerHTML = hasRealNames
    ? '<div class="switches"><label>名称显示</label><button role="switch" data-mask="anon">匿名显示（隐藏群名与昵称）<i></i></button></div>' +
      '<p class="alias-note">已载入本机真实名称；对外公开分享建议先开启匿名，再导出 PNG。</p>' +
      (state.anon
        ? ''
        : '<details class="alias-editor"' +
          (wasOpen ? ' open' : '') +
          '><summary>自定义群名与称呼</summary><div class="alias-fields">' +
          fields +
          '</div></details>')
    : '<div class="switches"><label>名称显示</label></div>' +
      '<p class="alias-note">当前为匿名版，未写入真实群名和昵称。</p>' +
      '<details class="alias-editor"' +
      (wasOpen ? ' open' : '') +
      '><summary>手动填写展示称呼</summary><div class="alias-fields">' +
      fields +
      '</div></details>';
}
$('#aliases').addEventListener('input', (e) => {
  const key = e.target.dataset.alias;
  if (key === 'owner') state.ownerName = e.target.value;
  else if (Number(key)) state.members[Number(key) - 1] = e.target.value;
  else state.groupName = e.target.value;
  render();
});
function ownerModeScene() {
  const slug = slugOf(page);
  if (slug === 'cover') {
    const curve = showCurve
      ? spark() + '<div class="months">1 月<span>4 月</span><span>7 月</span><span>10 月</span>12 月</div>'
      : '';
    const abs = d.longest_absence;
    const absText = abs
      ? abs.days +
        ' 天' +
        (abs.group_messages ? ' · 群友自聊 ' + num(abs.group_messages) + ' 条' : '')
      : '';
    const stats = [
      ownerModeRankLine() && ['全群位次', ownerModeRankLine()],
      absText
        ? ['最长失联', absText]
        : charText && ['群内敲字', charText + (book ? ' · ' + book : '')],
      d.active_days != null && [
        '出勤打卡',
        d.active_days +
          ' 天' +
          (ownerModeAttendance() != null ? ' · ' + ownerModeAttendance() + '%' : '') +
          (d.longest_streak_days ? ' · 连聊 ' + d.longest_streak_days + ' 天' : ''),
      ],
    ].filter(Boolean);
    return (
      note(year + ' 群主年度述职') +
      bubble(ownerModeAsk()) +
      bubble(
        '<span class="owner-pill">群主</span> ' +
          safe(ownerName()) +
          ' · ' +
          (state.total ? totalText() : '<b>' + num(d.total_messages) + '</b> 条'),
        true,
        state.total ? '' : 'number'
      ) +
      '<article class="tide">' +
      label('chart', monthly().hasGroup ? '群主（绿）vs 全群（灰）月度走势' : '群主 12 个月发言走势') +
      (month ? '<span class="season">' + month + ' 月最拼</span>' : '') +
      curve +
      stats.map(([k, n]) => '<div class="tide-row">' + k + '<b>' + n + '</b></div>').join('') +
      stampMark() +
      '</article>'
    );
  }
  if (slug === 'echo') {
    const watch =
      '<div class="watch"><svg width="104" height="104" viewBox="0 0 128 128">' +
      Array.from(
        { length: 60 },
        (_, i) =>
          '<path d="M64 3v' +
          (i % 5 ? 5 : 10) +
          '" stroke-width="2" stroke-linecap="round" stroke="currentColor" transform="rotate(' +
          i * 6 +
          ' 64 64)"/>'
      ).join('') +
      '</svg><strong><b id="seconds">00</b>s</strong><button data-do="replay">' +
      icon('reset') +
      '重播</button></div>';
    const hasDuel = d.icebreaker_count != null && d.topic_killer_count != null;
    const duelTotal = hasDuel ? Math.max(1, d.icebreaker_count + d.topic_killer_count) : 1;
    const duelPct = hasDuel ? Math.round((100 * d.icebreaker_count) / duelTotal) : 50;
    const duelCard = hasDuel
      ? '<div class="card duel-card"><div class="duel-head"><span>打破冷场 <b>' +
        num(d.icebreaker_count) +
        '</b> 次</span><span>把天聊死 <b class="kill">' +
        num(d.topic_killer_count) +
        '</b> 次</span></div><div class="duel-bar"><i style="width:' +
        duelPct +
        '%"></i></div>' +
        (d.ghosted_pct != null
          ? '<p>群主说完 30 分钟没人接茬率 <b>' + fmt(d.ghosted_pct) + '%</b></p>'
          : '') +
        '</div>'
      : '';
    const monoCard = d.monologue
      ? '<div class="card mono-card"><span class="owner-pill">独白纪录</span><div><b>一口气连发 ' +
        num(d.monologue.max_streak) +
        ' 条没人插嘴</b><small>' +
        (d.monologue.date ? d.monologue.date.slice(5).replace('-', '.') + ' ' + (d.monologue.time || '') : '') +
        (d.monologue.events ? ' · 全年独白 ≥5 条共 ' + num(d.monologue.events) + ' 次' : '') +
        '</small></div></div>'
      : '';
    const fastBar =
      fast != null
        ? '<div class="card fast-strip"><div><b>' +
          fast +
          '%</b> 1 分钟内有人接话</div><small>' +
          (responseLine || '') +
          '</small></div>'
        : '';
    return (
      note('群主开口 · 权威还是翻车？') +
      (seconds != null
        ? bubble('<span class="owner-pill">群主</span> ' + safe(ownerName()) + ' 说了一句话', true) +
          watch +
          row('<div class="bubble">收到，立刻接话！</div>', false, 'answer')
        : '') +
      fastBar +
      duelCard +
      monoCard +
      (!seconds && !fastBar && !duelCard && !monoCard ? empty('今年暂无群主响应记录') : '')
    );
  }
  if (slug === 'clock') {
    const cmp = ownerWorkdayCompare();
    const tiles = ownerModeClockTiles();
    return (
      note(ownerModeClockNote()) +
      band() +
      (cmp
        ? '<div class="card office"><div>' +
          label('clock', cmp.tag) +
          '</div><div>工作日 <b>' +
          fmt(cmp.wd) +
          '</b> · 周末 <b>' +
          fmt(cmp.we) +
          '</b> 条/天<small>' +
          cmp.desc +
          (d.work_pct != null ? ' · 9–18 点占 ' + fmt(d.work_pct) + '%' : '') +
          '</small></div></div>'
        : '') +
      (tiles.length
        ? '<div class="grid owner-grid">' +
          tiles
            .map(
              ([k, val, unit, sub]) =>
                '<div class="tile"><small>' +
                k +
                '</small><strong>' +
                val +
                '</strong>' +
                (unit ? ' ' + unit : '') +
                (sub ? '<p>' + safe(sub) + '</p>' : '') +
                '</div>'
            )
            .join('') +
          '</div>'
        : '')
    );
  }
  if (slug === 'quirks') {
    const len = ownerLengthStyle();
    const haTile =
      d.ha_count != null && d.ha_count > 0
        ? [
            '全年打「哈」',
            num(d.ha_count),
            '个',
            d.max_ha_run >= 2 ? '最长一串 ' + num(d.max_ha_run) + ' 个哈' : '开心气氛组',
          ]
        : null;
    const tiles = [
      haTile,
      d.longest_msg && [
        '最长小作文',
        num(d.longest_msg.chars),
        '字',
        d.longest_msg.date ? d.longest_msg.date.slice(5).replace('-', '.') + ' 单条纪录' : '单条最高字数',
      ],
      d.question_count != null && ['灵魂拷问', num(d.question_count), '条', '消息里带问号'],
      d.exclaim_count != null && ['情绪激动', num(d.exclaim_count), '条', '消息里带感叹号'],
    ].filter(Boolean);
    return (
      note('群主说话性格 · 数据直出') +
      (len
        ? '<div class="card quirk-len"><div class="quirk-top"><span class="owner-pill">' +
          len.tag +
          '</span>' +
          (d.short_msg_pct != null ? '<small>≤3 字敷衍消息占 ' + fmt(d.short_msg_pct) + '%</small>' : '') +
          '</div><div class="quirk-nums"><div><b>' +
          fmt(len.own) +
          '</b><small>群主均字数/条</small></div>' +
          (len.grp != null ? '<em>vs</em><div><b>' + fmt(len.grp) + '</b><small>全群均字数/条</small></div>' : '') +
          '</div>' +
          (charText ? '<p>全年敲字 ' + charText + (book ? ' · ' + book : '') + '</p>' : '') +
          '</div>'
        : '') +
      (tiles.length
        ? '<div class="grid owner-grid">' +
          tiles
            .map(
              ([k, val, unit, sub]) =>
                '<div class="tile"><small>' +
                k +
                '</small><strong>' +
                val +
                '</strong> ' +
                unit +
                '<p>' +
                safe(sub) +
                '</p></div>'
            )
            .join('') +
          '</div>'
        : '') +
      (!len && !tiles.length ? empty('暂无群主文本特征统计') : '')
    );
  }
  if (slug === 'circle') {
    const maxP = Math.max(1, ...(d.partners || []).map((x) => x.count));
    const extras = [
      d.top_quoter && ['最爱引用群主', who(d.top_quoter.member_id), num(d.top_quoter.count) + ' 次'],
      d.top_quoted_target && ['群主最爱引用', who(d.top_quoted_target.member_id), num(d.top_quoted_target.count) + ' 次'],
    ].filter(Boolean);
    const echoNote =
      d.echo_join_count != null && d.echo_join_count > 0
        ? '参与全群复读 ' +
          num(d.echo_join_count) +
          ' 次' +
          (d.echo_start_count ? ' · 亲自带头 ' + num(d.echo_start_count) + ' 次' : '')
        : '';
    return (
      note('群主社交关系网') +
      (d.partners?.length
        ? '<div class="card ranks">' +
          label('chart', safe(ownerName()) + ' 的头号捧哏 Top ' + d.partners.length) +
          d.partners
            .map(
              ({ member_id, count }, i) =>
                '<div class="award"><i class="abstract a' +
                i +
                '"></i><div><b>' +
                safe(who(member_id)) +
                '</b><small>' +
                ['头号捧哏', '最佳副手', '高频搭子', '常驻接话', '铁杆群友'][i] +
                '</small><div class="score"><i data-ratio="' +
                (100 * count) / maxP +
                '"></i></div></div><strong>' +
                num(count) +
                ' <small>次</small></strong></div>'
            )
            .join('') +
          '</div>'
        : '') +
      (extras.length
        ? '<div class="grid owner-grid circle-extra">' +
          extras
            .map(
              ([k, whoName, cnt]) =>
                '<div class="tile"><small>' + k + '</small><strong>' + safe(whoName) + '</strong><p>' + cnt + '</p></div>'
            )
            .join('') +
          '</div>'
        : '') +
      (echoNote ? note(echoNote) : '')
    );
  }
  if (slug === 'arsenal') {
    const pics = visible().slice(0, 3);
    const list = phrases();
    const redLine = ownerRedPacketLine();
    return (
      note('群主武器库 · 神图与口头禅') +
      (pics.length
        ? '<div class="card arsenal-stickers"><div class="cap">' +
          icon('smile') +
          '群主最爱甩的神图 Top ' +
          pics.length +
          '</div><div class="arsenal-grid">' +
          pics
            .map(
              ({ id, i }) =>
                '<button data-slot="' +
                i +
                '" class="arsenal-pic">' +
                pic(id) +
                '<span>#' +
                (i + 1) +
                ' · ' +
                num(times[id]) +
                ' 次</span></button>'
            )
            .join('') +
          '</div></div>'
        : '') +
      (list.length
        ? '<div class="card arsenal-words"><div class="cap">' +
          icon('quote') +
          '群主口头禅</div><div class="word-chips">' +
          list
            .map(
              ({ word, n, i }) =>
                '<button class="word-chip" data-phrase="' +
                i +
                '">' +
                safe(word) +
                ' <b>×' +
                num(n) +
                '</b></button>'
            )
            .join('') +
          '</div></div>'
        : '') +
      faces() +
      (redLine ? '<div class="card gift">' + label('packet', '群主红包大方度') + '<p>' + safe(redLine) + '</p></div>' : '')
    );
  }
  // owner7-pass: Radar chart + 3 factual verdicts + 365-day attendance heatmap
  const verdicts = ownerVerdicts();
  const calendar = days.length
    ? '<div class="year"><div>群主出勤日历<small>' +
      dateLabel(d.peak_day, '最多') +
      '</small></div><div class="heat">' +
      days
        .map(({ n, date }) => {
          const text = date + ' · ' + (n == null ? '无记录' : num(n) + ' 条');
          return '<button data-tip="' + text + '" aria-label="' + text + '"></button>';
        })
        .join('') +
      '</div><div class="months">1 月<span>4 月</span><span>7 月</span><span>10 月</span>12 月</div></div>'
    : '';
  return (
    '<article class="owner-pass">' +
    signature() +
    '<button data-do="edit" id="badge">' +
    safe(identity()) +
    icon('pen') +
    '</button>' +
    '<div class="owner-sign"><span class="owner-pill">群主</span><b>' +
    safe(ownerName()) +
    '</b><small>' +
    ownerStatus() +
    '</small></div>' +
    '<div class="pass-radar">' +
    radarSvg(168) +
    '<div class="verdicts">' +
    verdicts.map((t) => '<p>• ' + safe(t) + '</p>').join('') +
    '</div></div>' +
    calendar +
    stampMark() +
    '</article>'
  );
}
function render() {
  clearInterval(timer);
  clearTimeout(voiceTimer);
  hideTip();
  closeMenu();
  $('#index').textContent = ordinal(page);
  $('#title').innerHTML = ownerMode
    ? safe(groupName()) + ' · 群主述职'
    : group
    ? safe(groupName()) + (d.member_count ? ' (' + d.member_count + ')' : '')
    : page
    ? safe(names[page])
    : '对方正在输入<em>…</em>';
  const feed = $('#feed');
  feed.className = ownerMode
    ? 'group-scene ' +
      ({ cover: 'g0', echo: 'scene1', clock: 'g1', quirks: 'g-quirks', circle: 'g2', arsenal: 'g-arsenal', pass: 'g7' }[
        slugOf(page)
      ] || 'g0')
    : group
    ? 'group-scene ' + (groupCss[slugOf(page)] || 'g0')
    : 'scene' + page;
  feed.innerHTML = ownerMode
    ? ownerModeScene()
    : group
    ? groupScene()
    : [intro, reply, clockScene, social, media, lexicon, fight, pass][page]();
  all('.score i').forEach((el, i) => {
    el.style.width = el.dataset.ratio
      ? el.dataset.ratio + '%'
      : (100 * d.awards[i].count) / d.awards[0].count + '%';
  });
  all('.duo i').forEach((el, i) => (el.style.width = comparisons[i][1] + '%'));
  all('.track i').forEach((el, i) => (el.style.width = (100 * pins[i]) / Math.max(1, ...pins) + '%'));
  all('.response i').forEach((el, i) => (el.style.width = frequency[i][1] + '%'));
  all('.bars i').forEach((el, i) => (el.style.height = (100 * chart()[i].n) / peak().n + '%'));
  all('.heat button').forEach((el, i) => (el.style.background = heat(days[i].n)));
  if ($('.heat button')) {
    $('.heat').style.gridTemplateColumns = 'repeat(' + Math.ceil((days.length + offset) / 7) + ',1fr)';
    $('.heat button').style.gridRow = String(offset + 1);
  }
  if ($('.tug'))
    $('.tug').style.background =
      'linear-gradient(110deg,#949ca8 ' + shares[0] + '%,#32b879 ' + shares[0] + '%)';
  feed.scrollTop = 0;
  $('#screen').classList.toggle('fight', !roomMode && page === 6 && pool.length);
  $('#entry').innerHTML =
    !roomMode && page === 6 && pool.length && visible().length ? pic(visible().at(-1).id) : '';
  all('nav button').forEach((b, i) => b.classList.toggle('active', page === +b.dataset.page));
  if ($('.watch')) replay();
}
function replay() {
  clearInterval(timer);
  let start = performance.now();
  const ticks = all('.watch path'),
    ans = $('.answer');
  ans.classList.remove('shown');
  function tick() {
    let n = Math.min(seconds, Math.floor(((performance.now() - start) * seconds) / 1380));
    $('#seconds').textContent = pad(n);
    $('#seconds').style.fontSize = (n > 999 ? 26 : n > 99 ? 33 : 42) + 'px';
    ticks.forEach((x, i) => x.classList.toggle('bright', i < Math.min(seconds, 60) * (n / (seconds || 1))));
    if (n === seconds) {
      ans.classList.add('shown');
      clearInterval(timer);
    }
  }
  tick();
  timer = setInterval(tick, 24);
}

function size() {
  const w = $('.stage').clientWidth,
    h = $('.stage').clientHeight;
  $('#device').style.setProperty('--scale', Math.min((h - 127) / 882, (w - 30) / 423, 1.18));
}
function markActive(name, n) {
  all('[data-' + name + ']').forEach((b) => {
    const on = +b.dataset[name] === n;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  });
}
function sync() {
  directory();
  if (roomMode) aliasControls();
  $('header small').hidden = d.active_days == null;
  $('header small').textContent = d.active_days ?? '';
  $('#pool').hidden = !pool.length;
  if (ownerMode && !document.body.classList.contains('owner-mode')) {
    document.body.classList.add('owner-mode');
    $('label[for=identity]').textContent = '群主标签';
    all('[data-tone]').forEach((b, i) => (b.textContent = ['热闹', '平实', '极简'][i]));
    for (const [key, label] of Object.entries({
      social: '显示群主关系网',
      phrases: '隐藏群主口头禅',
      gift: '显示群主红包',
    })) {
      const button = $('[data-mask=' + key + ']');
      if (button) {
        button.firstChild.textContent = label;
        button.dataset.mask = { social: 'circle' }[key] || key;
      }
    }
  }
  if (group && !document.body.classList.contains('group-mode')) {
    document.body.classList.add('group-mode');
    $('label[for=identity]').textContent = '群标签';
    all('[data-tone]').forEach((b, i) => (b.textContent = ['热闹', '平实', '极简'][i]));
    for (const [key, label] of Object.entries({
      night: '显示上班摸鱼',
      social: '显示接话搭档',
      phrases: '隐藏群常用词',
      gift: '显示红包统计',
    })) {
      const button = $('[data-mask=' + key + ']');
      if (button) {
        button.firstChild.textContent = label;
        button.dataset.mask = { night: 'slack', social: 'pairs' }[key] || key;
      }
    }
    if (d.group_owner && !$('[data-mask=ownerScene]')) {
      const btn = document.createElement('button');
      btn.setAttribute('role', 'switch');
      btn.dataset.mask = 'ownerScene';
      btn.innerHTML = '显示群主考勤专场<i></i>';
      $('[data-mask=pairs]')?.after(btn);
    }
  }
  all('.switches [data-mask]').forEach((b) => {
    const k = b.dataset.mask;
    b.hidden = ownerMode
      ? {
          circle: !d.partners?.length,
          phrases: !d.lexicon?.length,
          undo: true,
          gift: !d.red_packet_count,
        }[k] || false
      : group
      ? {
          slack: !d.slacking,
          pairs: !d.pairs.length,
          ownerScene: !d.group_owner,
          phrases: !d.lexicon.length,
          undo: d.revoked == null,
          gift: !d.red_packet?.count,
        }[k] || false
      : k === 'gift' && !types.red_packet;
  });
  $('[data-do=restore]').hidden = !state.hidden.length;
  document.body.classList.toggle('light', !!state.theme);
  markActive('theme', state.theme);
  markActive('tone', state.tone);
  $('#identity').value = identity();
  $('#slots').innerHTML = state.slots
    .map(
      (id, i) =>
        '<button data-slot="' +
        i +
        '" aria-label="精选表情位置 ' +
        (i + 1) +
        '">' +
        (id === null ? icon('plus') : pic(id)) +
        '</button>'
    )
    .join('');
  all('[data-mask]').forEach((b) => b.setAttribute('aria-checked', state[b.dataset.mask]));
  render();
}
function closeMenu() {
  $('#overlay').hidden = true;
  $('#overlay').innerHTML = '';
}
function closePanel() {
  $('#shade').hidden = true;
  $('.opened')?.classList.remove('opened');
}
function panel(el) {
  closePanel();
  if (el === '#panel' && innerWidth > 760) {
    $('#panel .panel-top button').focus();
    return;
  }
  $(el).classList.add('opened');
  $('#shade').hidden = false;
}
function go(n) {
  closePanel();
  page = n;
  render();
}
function step(delta) {
  const p = pages();
  go(p[(p.indexOf(page) + delta + p.length) % p.length]);
}
function menu(title, body) {
  closePanel();
  hideTip();
  $('#overlay').innerHTML =
    '<div class="menu" role="dialog" aria-label="' +
    title +
    '"><div class="pickhead">' +
    title +
    '<button data-do="cancel" aria-label="关闭">' +
    icon('close') +
    '</button></div>' +
    body +
    '</div>';
  $('#overlay').hidden = false;
}
function choose(i) {
  slot = i;
  menu(
    '精选表情 · ' + pad(i + 1),
    '<div class="pick">' +
      times
        .map(
          (n, j) =>
            '<button data-pick="' +
            j +
            '" class="' +
            (state.slots[i] === j ? 'active' : '') +
            '">' +
            pic(j) +
            '<b>#' +
            pad(j + 1) +
            '</b>' +
            n +
            ' 次</button>'
        )
        .join('') +
      '</div>' +
      (state.slots[i] === null
        ? ''
        : '<button class="mute" data-do="hide">' + icon('eye') + '隐藏这个位置</button>')
  );
}
function swap(id) {
  const old = state.slots.indexOf(id);
  if (id !== null && old !== -1) state.slots[old] = state.slots[slot];
  state.slots[slot] = id;
  sync();
}
function edit() {
  const title = group ? '群标签' : '年度标签';
  menu(
    title,
    '<input maxlength="24" id="draft" aria-label="' + title + '"><button class="primary" data-do="save">完成</button>'
  );
  $('#draft').value = identity();
  $('#draft').select();
}
function hideTip() {
  tipPinned = false;
  $('#tip').hidden = true;
  $('.selected')?.classList.remove('selected');
}
function tooltip(b, pin) {
  if (pin && tipPinned && b.classList.contains('selected')) {
    hideTip();
    return;
  }
  hideTip();
  tipPinned = pin;
  const t = $('#tip'),
    s = $('#screen'),
    r = s.getBoundingClientRect(),
    q = (b.querySelector('i') || b).getBoundingClientRect(),
    k = r.width / s.clientWidth;
  b.classList.add('selected');
  t.textContent = b.dataset.tip;
  t.hidden = false;
  t.style.left =
    Math.max(
      6,
      Math.min(s.clientWidth - t.offsetWidth - 6, (q.left + q.width / 2 - r.left) / k - t.offsetWidth / 2)
    ) + 'px';
  t.style.top = Math.max(5, (q.top - r.top) / k - t.offsetHeight - 8) + 'px';
}
$('#feed').addEventListener('pointerover', (e) => {
  let b = e.target.closest('[data-tip]');
  if (b && e.pointerType !== 'touch' && !b.classList.contains('selected')) tooltip(b, false);
});
$('#feed').addEventListener('pointerout', (e) => {
  let b = e.target.closest('[data-tip]');
  if (b && !b.contains(e.relatedTarget) && !tipPinned) hideTip();
});
$('#feed').addEventListener('scroll', hideTip);
function play() {
  let b = $('.audio');
  clearTimeout(voiceTimer);
  b.classList.toggle('playing');
  b.setAttribute('aria-pressed', b.classList.contains('playing'));
  voiceTimer = setTimeout(() => {
    b.classList.remove('playing');
    b.setAttribute('aria-pressed', false);
  }, 60000);
}
function preview() {
  markActive('kind', kind);
  markActive('ratio', ratio);
  $('#size').textContent = names[kind] + ' · 1080 × ' + (ratio ? 1440 : 1920);
  drawPoster(kind);
}
const actions = {
  prev: () => step(-1),
  next: () => step(1),
  back: () => panel('.chapters'),
  settings: () => panel('#panel'),
  close: closePanel,
  reset: () => {
    state = defaults();
    sync();
  },
  replay,
  play,
  voice: () => {
    const target = ownerMode ? pageBySlug('quirks') : group ? pageBySlug('media') : 4;
    if (pages().includes(target)) {
      if (page !== target) go(target);
      if ($('.audio')) play();
    } else panel('#panel');
  },
  emoji: () =>
    ownerMode
      ? go(pages().includes(pageBySlug('arsenal')) ? pageBySlug('arsenal') : pages()[0])
      : group
      ? go(pages().includes(pageBySlug('echo')) ? pageBySlug('echo') : pages()[0])
      : page === 6 && pool.length
      ? choose(0)
      : go([6, 5].find((i) => pages().includes(i)) ?? pages()[0]),
  select: () => choose(state.slots.findIndex((x) => x === null) === -1 ? 4 : state.slots.indexOf(null)),
  cancel: closeMenu,
  hide: () => swap(null),
  edit,
  save: () => {
    state.custom = $('#draft').value.trim();
    sync();
  },
  restore: () => {
    state.hidden = [];
    state.phrases = false;
    sync();
  },
  export: () => {
    kind = pages().at(-1);
    closePanel();
    closeMenu();
    $('dialog').showModal();
    preview();
    if (group) $('#picker .active').focus({ preventScroll: true });
  },
  dismiss: () => $('dialog').close(),
  download: () => {
    let a = document.createElement('a');
    a.href = $('canvas').toDataURL('image/png');
    a.download =
      'wechat-' +
      year +
      '-' +
      ordinal(kind) +
      '-' +
      chapters[kind].slug +
      '-' +
      (state.theme ? 'light' : 'dark') +
      '-' +
      (ratio ? '3x4' : '9x16') +
      '.png';
    a.click();
  },
};
document.addEventListener('click', (e) => {
  if (e.target === $('#shade')) return closePanel();
  if (e.target === $('#overlay')) return closeMenu();
  if (e.target === $('dialog')) return actions.dismiss();
  if (e.target.closest('.field')) return $('#identity').focus();
  const b = e.target.closest('button'),
    d = b?.dataset;
  if (d?.tip) return tooltip(b, true);
  hideTip();
  if (!b) return;
  if (d.do) return actions[d.do]();
  if ('phrase' in d) {
    state.hidden.push(+d.phrase);
    return sync();
  }
  if ('page' in d) return go(+d.page);
  if ('slot' in d) return choose(+d.slot);
  if ('pick' in d) return swap(+d.pick);
  if ('kind' in d) {
    kind = +d.kind;
    return preview();
  }
  if ('ratio' in d) {
    ratio = +d.ratio;
    return preview();
  }
  if ('theme' in d) state.theme = +d.theme;
  if ('tone' in d) {
    state.tone = +d.tone;
    state.custom = '';
  }
  if (d.mask === 'pairs' && pages().length === 1 && slugOf(page) === 'pairs') return;
  if (d.mask === 'ownerScene' && pages().length === 1 && slugOf(page) === 'owner') return;
  if (d.mask === 'circle' && pages().length === 1 && slugOf(page) === 'circle') return;
  if (d.mask === 'social' && pages().length === 1 && page === 3) return;
  if (d.mask) state[d.mask] = !state[d.mask];
  sync();
});
$('#identity').addEventListener('input', (e) => {
  state.custom = e.target.value.trim();
  if (slugOf(page) === 'pass') render();
});
$('#identity').addEventListener('blur', (e) => {
  e.target.value = identity();
});
window.addEventListener('keydown', (e) => {
  if ($('dialog').open || e.isComposing) return;
  if (e.key === 'Escape') {
    closePanel();
    closeMenu();
    hideTip();
    return;
  }
  if (e.target.matches('input')) {
    if (e.key === 'Enter') e.target.id === 'draft' ? actions.save() : e.target.blur();
    return;
  }
  if (!$('#overlay').hidden || $('.opened')) return;
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});
let pointer;
$('#screen').addEventListener('pointerdown', (e) => {
  if ($('#overlay').hidden) pointer = [e.clientX, e.clientY];
});
window.addEventListener('pointercancel', () => (pointer = null));
window.addEventListener('pointerup', (e) => {
  if (!pointer) return;
  const [x, y] = pointer;
  pointer = null;
  if (Math.abs(e.clientX - x) > 55 && Math.abs(e.clientX - x) > 1.6 * Math.abs(e.clientY - y))
    step(e.clientX < x ? 1 : -1);
});
let narrow = innerWidth <= 760;
window.addEventListener('resize', () => {
  size();
  hideTip();
  if (narrow !== innerWidth <= 760) {
    narrow = !narrow;
    closePanel();
  }
});

Promise.all(images.map((i) => i.decode().catch(() => null))).then(() => {
  if ($('dialog').open) preview();
});
size();
sync();
