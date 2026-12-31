// The model and the face drawings are scoped to this composition by frames.py.
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const cap = captions();
const map = (list, render) => list.map(render).join('');
const svg = (path, size = 64) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const circle = 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z';
const dots = '<i></i><i></i><i></i>';
const note = (s, at = 0) => (s ? `<div class="note" data-in="${at}">${esc(s)}</div>` : '');
const count = (n, at, length = 0.72) =>
  `<b data-count="${n}" data-at="${at}" data-length="${length}">${fmt(n)}</b>`;
const card = (body, at = 0, cls = '') =>
  body ? `<section class="paper ${cls}" data-in="${at}">${body}</section>` : '';
const seal = (at) => `<div class="seal" data-in="${at}">${svg('M4 12l5 5L20 6', 43)}${esc(v.safety)}</div>`;
const line = (left, right, at = 0) =>
  `<div class="line" data-in="${at}"><span>${left}</span><strong>${right}</strong></div>`;
const rail = (pct, at, splitBar = false) =>
  `<div class="rail"><i style="width:${pct}%" data-grow="${at}"></i>${
    splitBar ? `<i style="width:${100 - pct}%" data-grow="${at}"></i>` : ''
  }</div>`;
const avatar = (out) =>
  `<div class="avatar ${out ? 'sky' : 'cal'}">${
    out
      ? '<svg viewBox="0 0 38 38"><circle cx="25" cy="12" r="7" fill="#ffefcf"/><path d="M0 35L14 13L32 38H0" fill="#34466a"/><path d="M7 38L29 19L38 28V38H7" fill="#192940"/></svg>'
      : '<b>' + String(year).slice(-2) + '</b>'
  }</div>`;
function chat(body, out, at, extra = '', cls = '') {
  return `<div class="chat ${out ? 'sent' : ''} ${cls}" data-pop="${at}">${avatar(
    out
  )}<div class="bubble">${body}</div>${extra}</div>`;
}
const rowBar = (label, n, at, scale = 100) =>
  `<div class="rowbar" data-in="${at}"><span>${label}</span>${rail(
    (n / scale) * 100,
    at
  )}<strong>${n}%</strong></div>`;
function trend(at) {
  if (!showCurve) return '';
  const { received, sent, hasGroup, scaled, scaledGroup } = monthly();
  const plot = (series, color, sc = scaled) => {
    const points = series.map((n, i) => [10 + i * 76, sc(n) * 4]);
    return `<g stroke="${color}" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path data-draw="${at}" d="M${points.join(' L')}"/>
      ${map(
        points,
        ([x, y], i) => `<circle cx="${x}" cy="${y}" r="7" data-point="${at + i * 0.101}"/>`
      )}</g>`;
  };
  return `<svg class="trend" viewBox="0 0 856 340">
    <path d="M0 55H856M0 175H856M0 295H856" stroke="currentColor" opacity=".18" stroke-width="2" stroke-dasharray="8 10"/>
    ${group || (ownerMode && !hasGroup) ? '' : plot(received, 'var(--steel)', ownerMode ? scaledGroup : scaled)}${plot(sent, 'var(--green)', scaled)}</svg>
    <div class="months"><span>1 月</span><span>4 月</span><span>7 月</span><span>10 月</span><span>12 月</span></div>`;
}
function cover() {
  const answer = state.total ? totalText() : count(d.total_messages, 0.25, 1.2) + ' 条消息';
  const opening =
    note(year + ' 年') +
    chat(esc(group ? groupAsk() : cap.ask), false, 0) +
    chat(answer, true, 0.25, '', 'answer');
  if (group)
    return (
      opening +
      card(
        (showCurve
          ? line(
              '12 个月消息走势',
              month ? `<span class="green" data-in="2.45">${month} 月最热闹</span>` : ''
            ) + trend(1.32)
          : '') +
          (d.active_days != null ? line('活跃天数', count(d.active_days, 2.55) + ' 天', 2.5) : '') +
          (participation() ? line('发过言的人', participation(), 2.88) : '') +
          (d.group_owner ? line('群主', esc(ownerName()), 3.12) : ''),
        1.05,
        'ledger'
      ) +
      seal(2.15)
    );
  const halves = split
    ? `<div class="two">${map(
        ['收到', '发出'],
        (label, i) =>
          `<div><span>${label} · ${shares[i]}%</span>${
            state.total ? '' : `<strong>${fmt(i ? d.sent : d.received)}</strong>`
          }</div>`
      )}</div>${rail(shares[0], 1.35, true)}`
    : '';
  const charsLine = charText
    ? `<div class="foot" data-in="1.54">敲字 <b>${charText}</b>${book ? ' · ' + book : ''}</div>`
    : '';
  return (
    opening +
    card(
      halves || showCurve || charsLine ? '<h3>收发统计</h3>' + halves + trend(1.65) + charsLine : '',
      1.1,
      'ledger'
    )
  );
}
function reply() {
  const ticks = Array.from(
    { length: 60 },
    (_, i) => `<path d="M200 10v${i % 5 ? 17 : 28}" transform="rotate(${6 * i},200,200)"/>`
  );
  const watch =
    seconds == null
      ? ''
      : `<div class="watch"><svg viewBox="0 0 400 400">
    <g stroke="var(--track)" stroke-width="7">${ticks.join('')}</g>
    <g stroke="var(--green)" stroke-width="7" class="ticks">${ticks.slice(0, seconds).join('')}</g></svg>
    <div>${count(seconds, 0.25, 1.6)}s</div></div>`;
  const head = fast == null ? '' : `<h3><em>${count(fast, 2.28)}%</em> 1 分钟内回复</h3>`;
  return (
    note('私聊 · 回复中位数') +
    chat('在吗？', false, 0) +
    watch +
    (seconds == null ? '' : chat(cap.reply, true, 1.9)) +
    card(
      head +
        map(frequency, ([label, n], i) => rowBar(label, n, 2.45 + 0.17 * i)) +
        (responseLine ? `<div class="foot" data-in="2.25">${responseLine}</div>` : ''),
      2.25,
      'speed'
    ) +
    (!watch && !head && !responseLine ? note('今年回复记录不多，暂无法统计', 0.6) : '')
  );
}
function histogram() {
  const best = peak();
  if (!best?.n) return '';
  const bars = chart();
  return card(
    `<h3><em>${pad(best.i)}:00</em> 聊天高峰</h3>
    <div class="hist">${map(
      bars,
      ({ n, i }) =>
        `<i style="height:${Math.max(1, (n / best.n) * 100)}%" class="${
          i === best.i ? 'high' : i < 6 || i === 23 ? 'late' : ''
        }"></i>`
    )}</div>
    <div class="months">${map(
      bars.filter(({ i }) => i % 6 === 0 || i === bars.at(-1).i),
      ({ i }) => `<span>${pad(i)}:00</span>`
    )}</div>`,
    0,
    'hours'
  );
}
function tile(label, value, unit, at, sub = '', roll = true) {
  const n = Number(String(value).replaceAll(',', ''));
  const digit = roll && Number.isFinite(n) ? count(n, at, 0.49) : esc(value);
  return card(
    `<span>${label}</span><div>${digit} ${unit}</div>${sub ? `<small>${esc(sub)}</small>` : ''}`,
    at,
    'tile'
  );
}
const grid = (html) => (html ? '<div class="grid">' + html + '</div>' : '');
function clock() {
  const tiles = dayMetrics();
  const avg = (m) => ['工作日', '周末'].includes(m[2]);
  const pair = (list, at) => grid(map(list, ([n, u, label], i) => tile(label, n, u, at + i * 0.12)));
  return (
    note(cap.clock) +
    histogram() +
    pair(tiles.filter(avg), 1.52) +
    grid(
      map([d.peak_day, d.quietest_day], (day, i) =>
        day
          ? tile(
              (i ? '最少' : '最多') + ' · ' + stamp(day),
              day.count ?? stamp(day),
              day.count == null ? '' : '条',
              2 + i * 0.12,
              '',
              day.count != null
            )
          : ''
      )
    ) +
    pair(
      tiles.filter((x) => !avg(x)),
      2.52
    ) +
    note(
      [active ? '全年 ' + active : '', d.offline_days != null ? d.offline_days + ' 天无消息' : '']
        .filter(Boolean)
        .join(' · '),
      2.4
    )
  );
}
function social() {
  const splits = map(
    comparisons,
    ([title, a, b], i) =>
      `<div class="compare">${line(title, `群聊 ${a}%　<span class="green">私聊 ${b}%</span>`)}${rail(
        a,
        0.3 + i * 0.42,
        true
      )}</div>`
  );
  const details =
    (both != null ? `<h3><em>${count(both, 1.5)}</em> 人双向聊过</h3>` : '') +
    (pins.length ? `<div>${pinLine(true)}</div>` : '') +
    map(pins, (p, i) => rowBar('常聊 ' + pad(i + 1), p, 1.94 + 0.26 * i, Math.max(1, ...pins)));
  return (
    note(cap.social) +
    card(
      splits
        ? `<h3 class="tag">${persona}</h3>${splits}<div class="foot" data-in="1.15">${cap.observation}</div>`
        : ''
    ) +
    card(details, splits ? 1.5 : 0, 'friends') +
    (!details && !splits ? note('今年暂无私聊与群聊统计', 0.35) : '')
  );
}
function pulse() {
  const work = workLine()
    ? card(
        line('上班摸鱼', workLine()) +
          `<div>工作日 9–18 点占 <em>${count(d.slacking.work_pct, 1.25)}%</em></div>`,
        1.14,
        'work'
      )
    : '';
  const hot = d.boil_days.length ? d.boil_days : d.peak_day ? [d.peak_day] : [];
  const list = hot.length
    ? card(
        '<h3>' +
          hotTitle() +
          '</h3>' +
          map(hot, (day, i) =>
            line(
              '<b class="green">' + pad(i + 1) + '</b>　' + stamp(day),
              day.count == null ? '' : fmt(day.count) + ' 条',
              1.84 + i * 0.32
            )
          ),
        1.62,
        'hot'
      )
    : '';
  return (
    note(copy('pulse_title') || names[index]) +
    histogram() +
    work +
    list +
    grid(map(records(), ([label, n, u, sub], i) => tile(label, n, u, 2.86 + i * 0.32, sub)))
  );
}
function awards() {
  const inTop = ownerInTop5();
  const ownerAt = 0.25 + d.awards.length * 0.56;
  const ownerCard = d.group_owner
    ? card(
        `<span class="owner-pill">群主</span><div class="owner-meta"><strong>${esc(
          ownerName()
        )}</strong><small>${esc(inTop ? ownerSupplement() : ownerStatus())}</small></div>${
          inTop ? `<em class="owner-tag">${ownerStatus()}</em>` : `<b>${ownerSummary()}</b>`
        }`,
        ownerAt,
        'owner-card'
      )
    : '';
  return (
    note(copy('awards_title') || names[index]) +
    (d.awards.length ? `<h2>${rankLine()}</h2>` : '') +
    map(d.awards, ({ member_id, count: n }, i) => {
      const at = 0.25 + i * 0.56;
      const pct = rankShare(n);
      return card(
        `<div class="rank">${pad(i + 1)}</div><div class="portrait p${i}"></div><div class="entry">
        ${line(
          esc(who(member_id)) + (isOwner(member_id) ? '<em class="owner-pill">群主</em>' : ''),
          count(n, at, 0.92) + ' 条'
        )}
        ${line(esc(copy('title_' + i)), pct == null ? '' : pct + '%')}${rail(
          (100 * n) / Math.max(1, d.awards[0].count),
          at + 0.22
        )}</div>`,
        at,
        'award'
      );
    }) +
    ownerCard
  );
}
function ownerSpotlight() {
  const o = d.group_owner;
  if (!o) return note('暂无群主统计', 0.3);
  const cards = ownerCards();
  const partner = ownerPartner();
  const extras = ownerExtrasLine();
  return (
    note('群主年度考勤') +
    card(
      `<div class="owner-hero-top"><span class="owner-pill">群主</span><em class="owner-tag">${ownerStatus()}</em></div>
      <h2>${esc(ownerName())}</h2><p>${ownerSummary()}</p>`,
      0.1,
      'owner-hero'
    ) +
    grid(
      map(cards, ([k, val, unit, sub], i) =>
        tile(k, val, unit, 0.75 + i * 0.22, sub, !String(val).includes(':'))
      )
    ) +
    (partner
      ? card(
          `<small>群主头号捧哏</small><div class="dialog">
          <div class="bubble" data-pop="2.1">${esc(ownerName())}</div>
          <b data-in="2.35">↔</b><div class="bubble mint" data-pop="2.22">${esc(partner.name)}</div></div>
          <div class="tag" data-in="2.55">一年来回接话 ${count(partner.count, 2.55)} 次</div>`,
          1.95,
          'pair owner-partner'
        )
      : '') +
    note(extras, 2.95)
  );
}
function medals() {
  return (
    note(honorsLine()) +
    grid(
      map(honors, ({ member_id, title, desc, count: n, unit, path, color }, i) =>
        card(
          `<div class="medal" style="color:${color}">${svg(path, 77)}</div><h3>${title}</h3>
      <strong>${esc(who(member_id))}${
            isOwner(member_id) ? '<em class="owner-pill">群主</em>' : ''
          }</strong><small>${desc} · ${count(n, 0.62 + i * 0.49)} ${unit}</small>`,
          0.16 + i * 0.49,
          'honor'
        )
      )
    )
  );
}
function partners() {
  return (
    note(pairLine()) +
    map(d.pairs, ({ a_id, b_id, count: n }, i) => {
      const at = 0.14 + i * 1.12;
      return card(
        `<small>搭档 ${pad(i + 1)}</small><div class="dialog">
      <div class="bubble" data-pop="${at + 0.14}">${esc(who(a_id))}${
          isOwner(a_id) ? '<em class="owner-pill">群主</em>' : ''
        }</div>
      <b data-in="${at + 0.44}">↔</b><div class="bubble mint" data-pop="${at + 0.29}">${esc(
          who(b_id)
        )}${isOwner(b_id) ? '<em class="owner-pill">群主</em>' : ''}</div></div>
      <div class="tag" data-in="${at + 0.65}">一年来回接话 ${count(n, at + 0.65)} 次</div>`,
        at,
        'pair'
      );
    })
  );
}
function media() {
  const stats = mediaStats();
  const find = (k) => stats.find((t) => t[2] === k);
  const text = find('text'),
    voice = find('voice'),
    album = find('album');
  const sound =
    '<svg class="sound" viewBox="0 0 60 60" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M45 25q-5 5 0 10"/><path d="M35 16q-13 14 0 28"/><path d="M25 7q-22 23 0 46"/></svg>';
  const notice =
    group && recall().includes('，')
      ? '<div class="note" data-in="2.58">' +
        map(recall().split('，'), (part) => '<div>' + esc(part) + '</div>') +
        '</div>'
      : note(recall(), 2.21);
  const cards = stats.filter(([, , k]) => ['quote', 'file', 'smile', 'packet'].includes(k));
  const detail = (label, value, at, art = '') =>
    chat(
      `<div class="line"><div><small>${label}</small><strong>${value}</strong></div>${art}</div>`,
      false,
      at,
      '',
      'detail'
    );
  const icons = {
    quote: 'M9 6H4v6h5v2l-4 4M20 6h-5v6h5v2l-4 4',
    file: 'M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6M9 16h4',
    smile: circle + 'M8 14q4 5 8 0M8 9h.1M16 9h.1',
    packet: 'M4 4h16v16H4ZM4 9q8 7 16 0',
  };
  return (
    (text ? chat(text[0] + '　<b>' + text[1] + '</b>', true, 0) : note(names[index])) +
    (voice ? chat('60″' + sound, true, 0.35, '<small>语音 ' + voice[1] + '</small>', 'voice') : '') +
    (album ? detail(album[0], album[1], 0.95, '<div class="album"><i></i><i></i><i></i><i></i></div>') : '') +
    (cards.length
      ? chat(
          `<div class="miniGrid">${map(
            cards,
            ([label, value, k], i) =>
              `<div data-in="${1.55 + 0.19 * i}">${svg(
                icons[k],
                50
              )}<small>${label}</small><strong>${value}</strong></div>`
          )}</div>`,
          false,
          1.48,
          '',
          'detail'
        )
      : '') +
    (group
      ? note(
          quoteLine() + (quoteLine() && isOwner(d.most_quoted?.member_id) ? '（群主）' : ''),
          2.18
        ) +
        (packetLine()
          ? detail(
              '群红包',
              esc(packetLine() + (isOwner(d.red_packet?.top_sender_id) ? '（群主）' : '')),
              2.47
            )
          : '')
      : '') +
    notice +
    (!stats.length && !recall() && !quoteLine() && !packetLine() ? note('暂无消息统计', 0.4) : '')
  );
}
function words() {
  const echo =
    group && d.echo
      ? card(
          `<div><h3>全群复读</h3><div>一年一起复读 ${count(d.echo.events, 0.22)} 次</div><small>最长连续 ${
            d.echo.max_streak
          } 条</small></div>
    <div class="echo">${[0.16, 0.38, 0.6]
      .map((at) => `<div class="bubble mint" data-pop="${at}">${dots}</div>`)
      .join('')}</div>`,
          0,
          'repeat'
        )
      : '';
  const list = phrases();
  const replies = map(list, ({ word, n }, i) =>
    chat(esc(word), true, echo ? 0.78 + i * 0.24 : i * 0.32, '<small>× ' + fmt(n) + '</small>')
  );
  const at = echo ? 2.05 : list.length ? 1.75 : 0.25;
  const faces = emojiStats.length
    ? card(
        `<h3>微信小黄脸 · Top ${emojiStats.length}</h3>
    <div class="faces">${map(emojiStats, ([label, n], i) => {
      const art = emojiIcon(label);
      return `<div data-pop="${at + 0.2 + i * 0.27}">${
        art < 0 ? '' : face(art).replaceAll('face' + art, name + '-face' + i)
      }
        <strong>[${esc(label)}]</strong><small>${count(n, at + 0.32 + i * 0.27)} 次</small></div>`;
    })}</div>${group ? '' : `<div class="foot" data-in="2.33">${cap.end}</div>`}`,
        at,
        'emoji'
      )
    : '';
  return (
    note(group ? echoLine() : cap.lexicon) +
    echo +
    replies +
    faces +
    (!echo && !replies && !faces ? note('暂无常用短句与表情', 0.32) : '')
  );
}
const sticker = (i) => `<span data-picture="${i}"></span>`;
function fight() {
  return (
    note(cap.stickers) +
    (map(visible(), ({ id, i }, j) =>
      chat(
        sticker(i),
        j % 2 === 1,
        0.65 * j,
        `<div class="stickerLabel"><strong class="${i === 0 ? 'winner' : ''}">#${pad(
          i + 1
        )}</strong><small>${fmt(times[id])} 次</small></div>`,
        'sticker'
      )
    ) || note('今年暂无可展示的表情包', 0.3))
  );
}
function ownerCoverFilm() {
  const answer = state.total
    ? totalText()
    : `<em class="owner-pill">群主</em> ${esc(ownerName())} · ${count(d.total_messages, 0.25, 1.1)} 条`;
  const m = monthly();
  const abs = d.longest_absence;
  const absText = abs
    ? abs.days + ' 天' + (abs.group_messages ? ' · 群友自聊 ' + num(abs.group_messages) + ' 条' : '')
    : '';
  return (
    note(year + ' 群主年度述职') +
    chat(esc(ownerModeAsk()), false, 0) +
    chat(answer, true, 0.25, '', 'answer') +
    card(
      (showCurve
        ? line(
            m.hasGroup ? '群主（绿）vs 全群（灰）月度走势' : '群主 12 个月发言走势',
            month ? `<span class="green" data-in="2.35">${month} 月最拼</span>` : ''
          ) + trend(1.25)
        : '') +
        (ownerModeRankLine() ? line('全群位次', esc(ownerModeRankLine()), 2.45) : '') +
        (absText
          ? line('最长失联', esc(absText), 2.75)
          : charText
          ? line('群内敲字', charText + (book ? ' · ' + book : ''), 2.75)
          : '') +
        (d.active_days != null
          ? line(
              '出勤打卡',
              count(d.active_days, 3.0) +
                ' 天' +
                (ownerModeAttendance() != null ? ' · ' + ownerModeAttendance() + '%' : ''),
              2.95
            )
          : ''),
      1.05,
      'ledger'
    ) +
    seal(2.2)
  );
}
function ownerEchoFilm() {
  const ticks = Array.from(
    { length: 60 },
    (_, i) => `<path d="M200 10v${i % 5 ? 17 : 28}" transform="rotate(${6 * i},200,200)"/>`
  );
  const watch =
    seconds == null
      ? ''
      : `<div class="watch"><svg viewBox="0 0 400 400">
    <g stroke="var(--track)" stroke-width="7">${ticks.join('')}</g>
    <g stroke="var(--green)" stroke-width="7" class="ticks">${ticks.slice(0, Math.min(60, seconds)).join('')}</g></svg>
    <div>${count(seconds, 0.25, 1.4)}s</div></div>`;
  const hasDuel = d.icebreaker_count != null && d.topic_killer_count != null;
  const duelPct = hasDuel
    ? Math.round((100 * d.icebreaker_count) / Math.max(1, d.icebreaker_count + d.topic_killer_count))
    : 50;
  return (
    note('群主开口 · 权威还是翻车？') +
    (seconds != null
      ? chat(`<em class="owner-pill">群主</em> ${esc(ownerName())} 说了一句话`, true, 0) +
        watch +
        chat('收到，立刻接话！', false, 1.7)
      : '') +
    (fast != null ? card(line('1 分钟内有人接话', `<em>${count(fast, 2.0)}%</em>`), 1.95, 'work') : '') +
    (hasDuel
      ? card(
          line(
            `打破冷场 <span class="green">${count(d.icebreaker_count, 2.35)} 次</span>`,
            `把天聊死 <span class="kill">${count(d.topic_killer_count, 2.45)} 次</span>`
          ) +
            rail(duelPct, 2.5, true) +
            (d.ghosted_pct != null
              ? `<div class="foot" data-in="2.7">30 分钟没人接茬率 ${fmt(d.ghosted_pct)}%</div>`
              : ''),
          2.3,
          'duel'
        )
      : '') +
    (d.monologue
      ? card(
          `<span class="owner-pill">独白纪录</span><div class="owner-meta"><strong>一口气连发 ${count(
            d.monologue.max_streak,
            3.0
          )} 条没人插嘴</strong><small>${
            d.monologue.events ? '全年独白 ≥5 条共 ' + num(d.monologue.events) + ' 次' : ''
          }</small></div>`,
          2.9,
          'owner-card'
        )
      : '')
  );
}
function ownerClockFilm() {
  const cmp = ownerWorkdayCompare();
  const tiles = ownerModeClockTiles();
  return (
    note(ownerModeClockNote()) +
    histogram() +
    (cmp
      ? card(
          line(cmp.tag, cmp.desc) +
            `<div>工作日 <em>${fmt(cmp.wd)}</em> 条/天 · 周末 <em>${fmt(cmp.we)}</em> 条/天</div>`,
          1.15,
          'work'
        )
      : '') +
    grid(
      map(tiles, ([k, val, unit, sub], i) =>
        tile(k, val, unit, 1.65 + i * 0.22, sub, !String(val).includes(':') && !String(val).includes('.'))
      )
    )
  );
}
function ownerQuirksFilm() {
  const len = ownerLengthStyle();
  const tiles = [
    d.ha_count > 0 && ['全年打「哈」', d.ha_count, '个', d.max_ha_run >= 2 ? '最长连续 ' + num(d.max_ha_run) + ' 个哈' : ''],
    d.longest_msg && ['最长小作文', d.longest_msg.chars, '字', d.longest_msg.date ? d.longest_msg.date.slice(5).replace('-', '.') + ' 单条纪录' : ''],
    d.question_count != null && ['灵魂拷问', d.question_count, '条', '消息里带问号'],
    d.exclaim_count != null && ['情绪激动', d.exclaim_count, '条', '消息里带感叹号'],
  ].filter(Boolean);
  return (
    note('群主说话性格 · 数据直出') +
    (len
      ? card(
          line(`<em class="owner-pill">${len.tag}</em>`, d.short_msg_pct != null ? `≤3 字敷衍占 ${fmt(d.short_msg_pct)}%` : '') +
            `<div>群主均 <em>${fmt(len.own)}</em> 字/条${len.grp != null ? ` · 全群均 ${fmt(len.grp)} 字` : ''}</div>`,
          0.2,
          'work'
        )
      : '') +
    grid(map(tiles, ([k, val, unit, sub], i) => tile(k, val, unit, 0.9 + i * 0.28, sub)))
  );
}
function ownerCircleFilm() {
  const maxP = Math.max(1, ...(d.partners || []).map((x) => x.count));
  const extras = [
    d.top_quoter && ['最爱引用群主', who(d.top_quoter.member_id), '', num(d.top_quoter.count) + ' 次'],
    d.top_quoted_target && ['群主最爱引用', who(d.top_quoted_target.member_id), '', num(d.top_quoted_target.count) + ' 次'],
  ].filter(Boolean);
  return (
    note('群主社交关系网') +
    `<h2>${esc(ownerName())} 的头号捧哏 Top ${d.partners.length}</h2>` +
    map(d.partners, ({ member_id, count: n }, i) => {
      const at = 0.2 + i * 0.45;
      return card(
        `<div class="rank">${pad(i + 1)}</div><div class="portrait p${i}"></div><div class="entry">
        ${line(esc(who(member_id)), count(n, at, 0.8) + ' 次')}
        ${line(['头号捧哏', '最佳副手', '高频搭子', '常驻接话', '铁杆群友'][i], '')}${rail(
          (100 * n) / maxP,
          at + 0.18
        )}</div>`,
        at,
        'award'
      );
    }) +
    grid(map(extras, ([k, val, u, sub], i) => tile(k, val, u, 2.75 + i * 0.2, sub, false)))
  );
}
function ownerArsenalFilm() {
  const pics = visible().slice(0, 3);
  const redLine = ownerRedPacketLine();
  return (
    note('群主武器库 · 神图与口头禅') +
    (pics.length
      ? card(
          `<h3>群主最爱甩的神图</h3><div class="dock">${map(pics, ({ i }) => sticker(i))}</div>`,
          0.15,
          'arsenal'
        )
      : '') +
    words() +
    (redLine ? note(redLine, 2.7) : '')
  );
}
function pass() {
  const cells = map(
    days,
    ({ n }, i) =>
      `<i style="${
        i === 0 ? 'grid-row:' + (offset + 1) + ';' : ''
      }background:color-mix(in srgb,var(--green) ${100 * intensity(n)}%,var(--track))"></i>`
  );
  const heat = days.length
    ? card(
        line(ownerMode ? '群主出勤日历' : '全年聊天日历', dateLabel(d.peak_day, '最多')) +
          `<div class="heat" style="grid-template-columns:repeat(${Math.ceil(
            (offset + days.length) / 7
          )},1fr)">${cells}</div>`,
        0,
        'calendar'
      )
    : '';
  if (ownerMode) {
    return (
      line(year + ' 群主述职卡', badge()) +
      `<div class="identity"><h1>${esc(identity())}</h1><div class="owner-sign"><span class="owner-pill">群主</span><b>${esc(
        ownerName()
      )}</b><small>${ownerStatus()}</small></div></div>` +
      card(
        `<div class="pass-radar">${radarSvg(360)}<div class="verdicts">${map(
          ownerVerdicts(),
          (t) => `<p>• ${esc(t)}</p>`
        )}</div></div>`,
        0.5,
        'radar-card'
      ) +
      heat +
      seal(2.2)
    );
  }
  return (
    line(year + ' 年度回顾', badge()) +
    `<div class="identity"><h1>${esc(identity())}</h1><div>${esc(closing())}</div>${
      group && d.group_owner
        ? `<div class="owner-sign"><span class="owner-pill">群主</span><b>${esc(
            ownerName()
          )}</b><small>${ownerStatus()}</small></div>`
        : ''
    }</div>` +
    heat +
    grid(map(metrics(), ([n, u, label], i) => tile(label, n, u, 1.8 + i * 0.12, '', label !== '聊得最多'))) +
    (group
      ? seal(2.32)
      : visible().length
      ? `<div class="dock">${map(visible(), ({ i }) => sticker(i))}</div>`
      : '')
  );
}
const slug = chapters[index]?.slug;
const isPass = slug === 'pass';
const groupSceneMap = {
  cover,
  pulse,
  awards,
  owner: ownerSpotlight,
  honors: medals,
  pairs: partners,
  echo: words,
  media,
  pass,
};
const ownerSceneMap = {
  cover: ownerCoverFilm,
  echo: ownerEchoFilm,
  clock: ownerClockFilm,
  quirks: ownerQuirksFilm,
  circle: ownerCircleFilm,
  arsenal: ownerArsenalFilm,
  pass,
};
const personalScenes = [cover, reply, clock, social, media, words, fight, pass];
const title = ownerMode
  ? esc(groupName()) + ' · 群主述职'
  : group
  ? esc(groupName()) + (d.member_count ? ' (' + d.member_count + ')' : '')
  : index
  ? names[index]
  : '对方正在输入<span class="typing">' + dots + '</span>';
const send = !roomMode && index === 6 && visible().length;
const pictures = [...stage.children];
stage.className = 'wx ' + (state.theme ? 'light' : 'dark') + ' ' + slug;
stage.innerHTML = `<header><div>${svg('M15 3l-9 9 9 9', 60)}${
  d.active_days != null ? '<span>' + d.active_days + '</span>' : ''
}</div>
  <strong>${title}</strong><div>${dots}</div></header>
  <main>${ownerMode ? ownerSceneMap[slug]() : group ? groupSceneMap[slug]() : personalScenes[index]()}</main>
  <footer>${svg(circle + 'M9 11q1 1 0 2M12 9q3 3 0 6M15 7q5 5 0 10', 80)}
    <div class="field">${send ? map(visible(), ({ i }) => sticker(i)) : ''}</div>
    ${svg(circle + 'M8 14q4 5 8 0M8 9h.2M16 9h.2', 80)}
    ${send ? '<div class="send">发送</div>' : svg(circle + 'M6 12h12M12 6v12', 80)}</footer>`;

// Use absolute offsets, including for counters. A seek may skip callbacks entirely.
// Keep the message area clear of both bars when labels have been customized.
if (group && groupName().length > 10) stage.querySelector('header strong').classList.add('long');
if (stage.querySelector('main').scrollHeight > 1616) stage.classList.add('tight');
const each = (selector, fn) => stage.querySelectorAll(selector).forEach(fn);
each('[data-picture]', (slot) => {
  const role = slot.closest('.field') ? '-preview-' : '-image-';
  const id = name + role + (+slot.dataset.picture + 1);
  slot.replaceWith(pictures.find(image => image.id === id));
});
const between = (el, from, to, at, length = 0.48, ease = 'power3.out') =>
  tl.fromTo(el, from, { ...to, duration: length, ease }, at);
each('[data-in]', (el) => {
  const at = +el.dataset.in;
  if (!at) return;
  between(el, { y: 26, opacity: 0 }, { y: 0, opacity: 1 }, at, isPass ? 0.39 : 0.52);
});
each('[data-pop]', (el) => {
  const at = +el.dataset.pop;
  if (!at) return;
  const side = el.matches('.sent,.mint') ? 1 : el.matches('.chat,.bubble') ? -1 : 0;
  between(
    el,
    {
      scale: 0.66,
      x: side * 46,
      opacity: 0,
      transformOrigin: side > 0 ? 'right 20%' : side ? 'left 20%' : 'center',
    },
    { scale: 1, x: 0, opacity: 1 },
    at,
    0.49,
    'back.out(1.4)'
  );
});
each('[data-count]', (el) => {
  const end = +el.dataset.count,
    watch = el.closest('.watch');
  const counter = {
    set value(x) {
      const n = Number.isInteger(end) ? Math.round(x) : Math.round(x * 10) / 10;
      el.textContent = watch ? pad(n) : fmt(n);
    },
    get value() {
      return 0;
    },
  };
  between(
    counter,
    { value: 0 },
    { value: end },
    +el.dataset.at,
    +el.dataset.length,
    watch ? 'none' : 'power2.out'
  );
});
each('[data-grow]', (el) =>
  between(
    el,
    { scaleX: 0, transformOrigin: el.previousElementSibling ? 'right' : 'left' },
    { scaleX: 1 },
    +el.dataset.grow,
    0.72
  )
);
each('[data-draw]', (el) => {
  const length = el.getTotalLength();
  between(
    el,
    { strokeDasharray: length, strokeDashoffset: length },
    { strokeDashoffset: 0 },
    +el.dataset.draw,
    1.12,
    'none'
  );
});
each('[data-point]', (el) => between(el, { opacity: 0 }, { opacity: 1 }, +el.dataset.point, 0.12));
each('.typing i', (el, i) =>
  between(el, { opacity: 0.25 }, { opacity: 1, repeat: 11, yoyo: true }, i * 0.13, 0.27, 'sine.inOut')
);
each('.ticks path', (el, i) =>
  between(el, { opacity: 0 }, { opacity: 1 }, 0.25 + (i * 1.6) / Math.min(60, seconds), 0.035, 'none')
);
each('.hist i', (el, i) =>
  between(el, { scaleY: 0, transformOrigin: 'bottom' }, { scaleY: 1 }, 0.2 + i * 0.037, 0.5, 'power2.out')
);
each('.medal', (el, i) =>
  between(
    el,
    { scale: 0.3, rotation: -30 },
    { scale: 1, rotation: 0 },
    0.36 + i * 0.49,
    0.68,
    'back.out(1.5)'
  )
);
each('.sound path', (el, i) =>
  between(el, { opacity: 0.18 }, { opacity: 1, repeat: 9, yoyo: true }, 0.48 + i * 0.12, 0.31, 'sine.inOut')
);
each('.album i', (el, i) =>
  between(el, { scale: 0.2 }, { scale: 1 }, 1.04 + i * 0.11, 0.44, 'back.out(1.1)')
);
each('.field img', (el, i) => {
  between(el, { scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1 }, i * 0.65, 0.16);
  tl.to(el, { opacity: 0, y: -15, duration: 0.13 }, i * 0.65 + 0.5);
});
each('.send', (el) =>
  between(el, { opacity: 0.65 }, { opacity: 1, repeat: (send - 1) * 2, yoyo: true }, 0, 0.325, 'sine.inOut')
);
each('.heat', (el) =>
  between(
    el,
    { clipPath: 'inset(0% 100% 0% 0%)' },
    { clipPath: 'inset(0% 0% 0% 0%)' },
    0.35,
    1.4,
    'power1.inOut'
  )
);
each('.dock img', (el, i) => between(el, { y: 72, opacity: 0 }, { y: 0, opacity: 1 }, 2.13 + i * 0.07, 0.39));
if (!isPass)
  tl.to(
    stage.querySelector('main'),
    { y: -92, opacity: 0.3, duration: 0.25, ease: 'power3.in' },
    duration - 0.25
  );
