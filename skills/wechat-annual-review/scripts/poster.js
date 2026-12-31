function drawPoster(scene, c = document.querySelector('canvas')) {
  const ctx = c.getContext('2d'),
    H = (c.height = ratio ? 1440 : 1920),
    t = ratio ? 0 : 1;
  const light = state.theme,
    fg = light ? '#151718' : '#f3f4f4',
    muted = light ? '#6f7577' : '#a1a5a7',
    bg = light ? '#f1f3f2' : '#131516',
    paper = light ? '#ffffff' : '#222526',
    line = light ? '#d9ddda' : '#353839',
    green = light ? '#078449' : '#49cc89',
    sent = light ? '#95ec69' : '#3eb575';
  function box(x, y, w, h, r, color = paper) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function dot(x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function text(s, x, y, size, weight = 500, color = fg, align = 'left', max = 940) {
    do {
      ctx.font = weight + ' ' + size + 'px -apple-system,"SF Pro Display","PingFang SC",sans-serif';
      size--;
    } while (ctx.measureText(s).width > max && size > 20);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y, max);
  }
  const pos = (y, add) => y + t * add;
  function grid(items, y, h) {
    items.forEach(([n, u, cap], i) => {
      let x = 68 + (i % 2) * 482,
        z = y + Math.floor(i / 2) * (h + 22);
      box(x, z, items.length % 2 && i === items.length - 1 ? 944 : 460, h, 31);
      text(cap, x + 35, z + h * 0.27, 33, 500, muted);
      text(n, x + 32, z + h * 0.66, Math.min(72, h * 0.36), 630, fg, 'left', 292);
      let w = Math.min(292, ctx.measureText(n).width);
      text(u, x + 46 + w, z + h * 0.69, 31, 500, muted);
    });
  }
  function stickers(y) {
    let v = visible();
    if (!v.length) return;
    let w = (944 - 20 * (v.length - 1)) / v.length,
      size = Math.min(w, 168 + t * 28);
    v.forEach(({ id }, i) => {
      let x = 68 + i * (w + 20) + (w - size) / 2;
      box(x, y, size, size, 34);
      if (images[id].naturalWidth) ctx.drawImage(images[id], x + 6, y + 6, size - 12, size - 12);
    });
  }
  function blank(label) {
    text(label, 540, H * 0.55, 44, 510, muted, 'center');
  }
  function posterBand(y, h) {
    const p = peak();
    if (!p?.n) return;
    box(68, y, 944, h, 36);
    text(pad(p.i) + ':00', 112, y + 74, 67, 620);
    text('聊天高峰', 320, y + 84, 34, 500, muted);
    const a = chart();
    a.forEach(({ i, n }, j) => {
      const x = 113 + (j * 859) / a.length,
        b = (n / p.n) * (h - 184);
      box(
        x,
        y + h - 66 - b,
        630 / a.length,
        b,
        6,
        i === p.i ? '#07c160' : i < 6 || i === 23 ? '#da9462' : '#7bb198'
      );
      if (i % 6 === 0 || j === a.length - 1) text(pad(i), x, y + h - 35, 24, 450, muted);
    });
  }
  function faceBox(z, h) {
    if (!emojiStats.length) return;
    box(68, z, 944, h, 34);
    text('微信小黄脸', 112, z + h * 0.13, 36, 600);
    text('Top ' + emojiStats.length, 965, z + h * 0.13, 34, 600, green, 'right');
    emojiStats.forEach(([title, n], i) => {
      const x = 96 + (888 * (i + 0.5)) / emojiStats.length,
        faceId = emojiIcon(title);
      if (faceId >= 0) paintFace(ctx, faceId, x, z + h * 0.383, Math.min(206, h * 0.315));
      else {
        dot(x, z + h * 0.383, Math.min(83, h * 0.15), '#ffcd54');
        text(title.slice(0, 1), x, z + h * 0.39, 39, 600, '#71420d', 'center');
      }
      text('[' + title + ']', x, z + h * 0.615, 31, 500, fg, 'center', 255);
      text(num(n) + ' 次', x, z + h * 0.755, 40, 620, fg, 'center', 262);
    });
    box(112, z + h * 0.846, 853, 1.8, 1, line);
    text(group ? '全群常用表情' : captions().end, 540, z + h * 0.92, 29, 480, muted, 'center');
  }
  function mediaBox(items, y, h) {
    const n = items.length;
    if (!n) return;
    const rows = Math.ceil(n / 2),
      gap = 22,
      b = Math.min(335, (h - gap * (rows - 1)) / rows);
    items.forEach(([title, value, k], i) => {
      const full = n % 2 && i === n - 1,
        x = 68 + (i % 2) * 482,
        z = y + Math.floor(i / 2) * (b + gap);
      box(x, z, full ? 944 : 462, b, 30);
      text(title, x + 36, z + b * 0.29, Math.min(34, b * 0.22), 510, k === 'packet' ? '#e66a53' : muted);
      text(
        value,
        x + 34,
        z + b * 0.68,
        Math.min(57, b * 0.33),
        620,
        ['text', 'voice'].includes(k) ? green : fg,
        'left',
        ['album', 'voice'].includes(k) ? 257 : 385
      );
      if (k === 'voice' && b >= 145 && value.length < 10)
        for (let j = 0; j < 7; j++) {
          const amp = [18, 32, 64, 35, 51, 27, 14][j];
          box(x + 337 + 12 * j, z + b * 0.66 - amp / 2, 7, amp, 4, green);
        }
      if (k === 'album' && b >= 138) {
        ['#bc9279', '#92ac9e', '#577394', '#cb7f68'].forEach((color, j) => {
          const q = x + 315 + (j % 2) * 53,
            r = z + b / 2 - 52 + 53 * Math.floor(j / 2);
          box(q, r, 49, 49, 8, color);
          dot(q + 24, r + 24, 11, '#fff6');
        });
      }
      if (full && k === 'smile') paintFace(ctx, 2, 890, z + b / 2, Math.min(114, b * 0.8));
    });
  }
  box(0, 0, 1080, H, 0, bg);
  dot(96, 93, 28, '#07c160');
  dot(122, 109, 25, bg);
  dot(122, 109, 20, '#07c160');
  text(
    ownerMode
      ? year + ' · ' + groupName() + ' · 群主述职'
      : group
      ? year + ' · ' + groupName()
      : year + ' 年度回顾',
    167,
    99,
    37,
    600,
    fg,
    'left',
    550
  );
  if (badge()) {
    box(745, 62, 267, 74, 37, paper);
    dot(781, 99, 8, '#fa5151');
    text(badge(), 807, 100, 30, 500, fg, 'left', 185);
  }
  box(68, 172, 944, 2, 1, line);
  box(68, H - 79, 944, 2, 1, line);
  text('01.01   —   12.31', 68, H - 39, 24, 500, muted);
  text(ordinal(scene) + '   /   ' + pad(pages().length), 1012, H - 39, 24, 500, muted, 'right');
  const start = pos(422, 107);
  const slug = chapters[scene]?.slug;
  const pillBg = light ? '#fef3dc' : '#3a2d14';
  const pillFg = light ? '#b76e00' : '#f2b84b';
  if (ownerMode && slug !== 'pass') {
    const captionMap = {
      cover: ownerModeAsk(),
      echo: '群主开口 · 权威还是翻车？',
      clock: ownerModeClockNote(),
      quirks: '群主说话性格 · 数据直出',
      circle: '三分钟内和群主双向来回接话最多',
      arsenal: '群主最爱甩的神图与口头禅',
    };
    text(names[scene], 66, pos(262, 36), 75, 660);
    text(captionMap[slug] || '', 69, pos(350, 60), 35, 450, muted);
    const end = H - 116,
      space = end - start;
    function seal() {
      text('✓  ' + v.safety, 540, H - 155, 32, 520, green, 'center');
    }
    if (slug === 'cover') {
      const h = pos(168, 65),
        top = start + h + 24,
        bottom = H - 230;
      box(68, start, 944, h, 32, sent);
      box(106, start + h / 2 - 24, 96, 48, 24, pillBg);
      text('群主', 154, start + h / 2, 27, 600, pillFg, 'center');
      text(ownerName() + ' · ' + totalText(), 220, start + h / 2, 58, 640, '#081c0e', 'left', 750);
      const abs = d.longest_absence;
      const absText = abs
        ? abs.days +
          ' 天 (' +
          abs.start.slice(5).replace('-', '.') +
          '–' +
          abs.end.slice(5).replace('-', '.') +
          ')' +
          (abs.group_messages ? ' · 群友自聊 ' + num(abs.group_messages) + ' 条' : '')
        : '';
      const rows = [
        [ownerModeRankLine(), '全群位次'],
        [absText || charText, absText ? '最长失联' : '群内敲字'],
        [
          d.active_days != null
            ? d.active_days + ' 天' + (ownerModeAttendance() != null ? ' · ' + ownerModeAttendance() + '%' : '')
            : '',
          '出勤打卡',
        ],
      ].filter(([s]) => s);
      box(68, top, 944, bottom - top, 32);
      const m = monthly();
      text(m.hasGroup ? '群主（绿）vs 全群（灰）月度走势' : '群主 12 个月发言走势', 112, top + 65, 34, 610, fg, 'left', 620);
      if (month) text(month + ' 月最拼', 968, top + 65, 32, 500, green, 'right');
      if (showCurve) {
        const base = bottom - (rows.length > 2 ? 280 : 258),
          height = base - top - 111;
        const drawLine = (vals, sc, color, fill) => {
          const yy = (n) => top + 108 + (sc(n) * height) / 86;
          ctx.beginPath();
          vals.forEach((n, i) => {
            const x = 114 + (i * 850) / 11;
            if (i) ctx.bezierCurveTo(x - 40, yy(vals[i - 1]), x - 40, yy(n), x, yy(n));
            else ctx.moveTo(x, yy(n));
          });
          ctx.strokeStyle = color;
          ctx.lineWidth = fill ? 5 : 4;
          ctx.stroke();
          if (fill) {
            ctx.lineTo(964, base);
            ctx.lineTo(114, base);
            ctx.closePath();
            const fade = ctx.createLinearGradient(0, top + 105, 0, base);
            fade.addColorStop(0, color + '55');
            fade.addColorStop(1, color + '04');
            ctx.fillStyle = fade;
            ctx.fill();
          }
        };
        for (let j = 0; j < 3; j++) box(114, base - (j * height) / 2, 850, 2, 1, line);
        if (m.hasGroup) drawLine(m.received, m.scaledGroup, '#939ba8', false);
        drawLine(m.sent, m.scaled, green, true);
        [1, 4, 7, 10, 12].forEach((mo, i) => text(mo + ' 月', 114 + i * 200, base + 33, 27, 460, muted));
      }
      rows.forEach(([s, k], i) => {
        const step = rows.length > 2 ? 64 : 84;
        const y = rows.length > 2 ? bottom - 190 + i * step : bottom - 138 + i * step;
        box(112, y - (rows.length > 2 ? 32 : 43), 856, 2, 1, line);
        text(k, 112, y, rows.length > 2 ? 30 : 32, 500, muted);
        text(s, 968, y, rows.length > 2 ? 30 : 36, 580, fg, 'right', 660);
      });
      seal();
    } else if (slug === 'echo') {
      let y = start;
      if (seconds != null) {
        const h = pos(195, 55);
        box(68, y, 944, h, 32);
        text('群友中位接话时间', 110, y + h * 0.3, 32, 500, muted);
        text(replyTime(replyMedianMin), 110, y + h * 0.68, 72, 660, green, 'left', 460);
        if (fast != null) text(fast + '% 在 1 分钟内', 964, y + h * 0.66, 36, 600, fg, 'right', 380);
        y += h + 22;
      }
      if (d.icebreaker_count != null && d.topic_killer_count != null) {
        const dh = pos(230, 60);
        box(68, y, 944, dh, 32);
        text('打破冷场 ' + num(d.icebreaker_count) + ' 次', 110, y + dh * 0.28, 38, 620, green);
        text('把天聊死 ' + num(d.topic_killer_count) + ' 次', 964, y + dh * 0.28, 38, 620, '#e66a53', 'right');
        const tot = Math.max(1, d.icebreaker_count + d.topic_killer_count);
        box(110, y + dh * 0.54, 854, 24, 12, '#e66a53');
        box(110, y + dh * 0.54, (854 * d.icebreaker_count) / tot, 24, 12, green);
        if (d.ghosted_pct != null)
          text('群主说完 30 分钟没人接茬率 ' + fmt(d.ghosted_pct) + '%', 110, y + dh * 0.82, 30, 500, muted);
        y += dh + 22;
      }
      if (d.monologue) {
        const mh = pos(185, 50);
        box(68, y, 944, mh, 32);
        box(110, y + mh / 2 - 24, 150, 48, 24, pillBg);
        text('独白纪录', 185, y + mh / 2, 26, 600, pillFg, 'center');
        text('一口气连发 ' + num(d.monologue.max_streak) + ' 条没人插嘴', 284, y + mh * 0.38, 38, 630, fg, 'left', 680);
        text(
          (d.monologue.date ? d.monologue.date.slice(5).replace('-', '.') + ' ' + (d.monologue.time || '') : '') +
            (d.monologue.events ? ' · 全年独白 ≥5 条共 ' + num(d.monologue.events) + ' 次' : ''),
          284,
          y + mh * 0.72,
          28,
          500,
          muted,
          'left',
          680
        );
      }
    } else if (slug === 'clock') {
      const cmp = ownerWorkdayCompare();
      const tiles = ownerModeClockTiles();
      const bh = pos(370, 120);
      posterBand(start, bh);
      let gy = start + bh + 22;
      if (cmp) {
        const ch = pos(100, 32);
        box(68, gy, 944, ch, 26);
        text(cmp.tag, 108, gy + ch / 2, 34, 600, green);
        text('工作日 ' + fmt(cmp.wd) + ' vs 周末 ' + fmt(cmp.we) + ' · ' + cmp.desc, 968, gy + ch / 2, 30, 560, fg, 'right', 640);
        gy += ch + 22;
      }
      const rows = Math.ceil(tiles.length / 2);
      if (tiles.length) {
        const ch = Math.min(230, (end - gy - (rows - 1) * 22) / rows);
        tiles.forEach(([k, val, unit, sub], i) => {
          const x = 68 + (i % 2) * 482,
            z = gy + Math.floor(i / 2) * (ch + 22);
          box(x, z, tiles.length % 2 && i === tiles.length - 1 ? 944 : 460, ch, 30);
          text(k, x + 36, z + ch * 0.24, 30, 500, muted);
          text(val + (unit ? ' ' + unit : ''), x + 34, z + ch * 0.56, 50, 640, fg, 'left', 390);
          if (sub) text(sub, x + 36, z + ch * 0.82, 26, 500, green, 'left', 390);
        });
      }
    } else if (slug === 'quirks') {
      let y = start;
      const len = ownerLengthStyle();
      if (len) {
        const lh = pos(240, 60);
        box(68, y, 944, lh, 32);
        box(110, y + 36, 176, 46, 23, pillBg);
        text(len.tag, 198, y + 59, 26, 600, pillFg, 'center');
        if (d.short_msg_pct != null) text('≤3 字敷衍消息占 ' + fmt(d.short_msg_pct) + '%', 964, y + 59, 28, 500, muted, 'right');
        text('群主均 ' + fmt(len.own) + ' 字/条', 110, y + lh * 0.66, 52, 660, fg, 'left', 460);
        if (len.grp != null) text('全群均 ' + fmt(len.grp) + ' 字', 964, y + lh * 0.66, 40, 560, muted, 'right', 360);
        y += lh + 22;
      }
      const tiles = [
        d.ha_count > 0 && ['全年打「哈」', num(d.ha_count), '个', d.max_ha_run >= 2 ? '最长连续 ' + num(d.max_ha_run) + ' 个哈' : ''],
        d.longest_msg && ['最长小作文', num(d.longest_msg.chars), '字', d.longest_msg.date ? d.longest_msg.date.slice(5).replace('-', '.') + ' 单条纪录' : ''],
        d.question_count != null && ['灵魂拷问', num(d.question_count), '条', '消息里带问号'],
        d.exclaim_count != null && ['情绪激动', num(d.exclaim_count), '条', '消息里带感叹号'],
      ].filter(Boolean);
      const rows = Math.ceil(tiles.length / 2);
      if (tiles.length) {
        const ch = Math.min(260, (end - y - (rows - 1) * 22) / rows);
        tiles.forEach(([k, val, unit, sub], i) => {
          const x = 68 + (i % 2) * 482,
            z = y + Math.floor(i / 2) * (ch + 22);
          box(x, z, tiles.length % 2 && i === tiles.length - 1 ? 944 : 460, ch, 30);
          text(k, x + 36, z + ch * 0.24, 30, 500, muted);
          text(val + ' ' + unit, x + 34, z + ch * 0.56, 52, 640, fg, 'left', 390);
          if (sub) text(sub, x + 36, z + ch * 0.82, 26, 500, green, 'left', 390);
        });
      }
    } else if (slug === 'circle') {
      const extras = [
        d.top_quoter && ['最爱引用群主', who(d.top_quoter.member_id) + ' · ' + num(d.top_quoter.count) + ' 次'],
        d.top_quoted_target && ['群主最爱引用', who(d.top_quoted_target.member_id) + ' · ' + num(d.top_quoted_target.count) + ' 次'],
      ].filter(Boolean);
      const extraH = extras.length ? pos(116, 26) : 0;
      const listSpace = extraH ? space - extraH - 22 : space;
      const step = d.partners.length ? Math.min(listSpace / d.partners.length, 300) : 0;
      const maxP = Math.max(1, ...d.partners.map((x) => x.count));
      d.partners.forEach(({ member_id, count }, i) => {
        const y = start + i * step,
          h = step - 16;
        box(68, y, 944, h, 30);
        dot(152, y + h / 2, 40, light ? '#e4f7ed' : '#203d31');
        text(pad(i + 1), 152, y + h / 2, 34, 630, green, 'center');
        text(who(member_id), 231, y + h * 0.34, 40, 610, fg, 'left', 425);
        text(['头号捧哏', '最佳副手', '高频搭子', '常驻接话', '铁杆群友'][i], 231, y + h * 0.62, 29, 500, green);
        text(num(count) + ' 次', 964, y + h * 0.44, 42, 620, fg, 'right', 285);
        box(231, y + h * 0.82, 728, 8, 4, line);
        box(231, y + h * 0.82, (728 * count) / maxP, 8, 4, green);
      });
      extras.forEach(([k, val], i) => {
        const x = 68 + i * 482,
          ey = end - extraH;
        box(x, ey, extras.length === 1 ? 944 : 460, extraH, 26);
        text(k, x + 34, ey + extraH * 0.32, 27, 500, muted);
        text(val, x + 34, ey + extraH * 0.7, 34, 610, green, 'left', extras.length === 1 ? 860 : 390);
      });
    } else if (slug === 'arsenal') {
      let y = start;
      const pics = visible().slice(0, 3);
      if (pics.length) {
        const sh = pos(235, 50);
        box(68, y, 944, sh, 32);
        text('群主最爱甩的神图', 110, y + 42, 32, 600);
        pics.forEach(({ id }, i) => {
          const sx = 110 + i * 298;
          if (images[id]?.naturalWidth) ctx.drawImage(images[id], sx + 48, y + 72, 130, 130);
          text('#' + (i + 1) + ' · ' + num(times[id]) + ' 次', sx + 113, y + sh - 22, 25, 550, muted, 'center');
        });
        y += sh + 22;
      }
      const list = phrases();
      const redLine = ownerRedPacketLine();
      const rh = redLine ? pos(92, 24) : 0;
      const fh = emojiStats.length ? pos(280, 90) : 0;
      if (list.length) {
        const wh = end - y - (fh ? fh + 22 : 0) - (rh ? rh + 22 : 0);
        if (wh > 90) {
          box(68, y, 944, wh, 30);
          text('群主口头禅', 110, y + 44, 32, 600);
          list.forEach(({ word, n }, i) => {
            const x = 110 + (i % 3) * 295,
              wy = y + 100 + Math.floor(i / 3) * 76;
            box(x, wy - 28, 272, 56, 28, sent);
            text(word + ' ×' + num(n), x + 136, wy, 29, 580, '#081c0e', 'center', 240);
          });
          y += wh + 22;
        }
      }
      if (fh) faceBox(end - (rh ? rh + 22 : 0) - fh, fh);
      if (redLine) {
        box(68, end - rh, 944, rh, 26);
        text(redLine, 110, end - rh / 2, 34, 600, '#e66a53', 'left', 850);
      }
    }
    return;
  }
  if (group && slug !== 'pass') {
    const titleMap = {
      cover: names[scene],
      pulse: copy('pulse_title') || names[scene],
      awards: copy('awards_title') || names[scene],
      owner: names[scene],
      honors: names[scene],
      pairs: names[scene],
      echo: names[scene],
      media: names[scene],
    };
    const captionMap = {
      cover: groupAsk(),
      pulse: workLine() || dateLabel(d.peak_day, '最热闹'),
      awards: rankLine(),
      owner: '群主年度出勤与存在感',
      honors: honorsLine(),
      pairs: pairLine(),
      echo: echoLine(),
      media: '群里发出的各类消息',
    };
    text(titleMap[slug] || names[scene], 66, pos(262, 36), 75, 660);
    text(captionMap[slug] || '', 69, pos(350, 60), 35, 450, muted);
    const end = H - 116,
      space = end - start;
    function seal() {
      text('✓  ' + v.safety, 540, H - 155, 32, 520, green, 'center');
    }
    if (slug === 'cover') {
      const h = pos(168, 65),
        top = start + h + 24,
        bottom = H - 230;
      box(68, start, 944, h, 32, sent);
      text(totalText(), 112, start + h / 2, 73, 640, '#081c0e', 'left', 855);
      if (showCurve || active || participation() || month || d.group_owner) {
        const rows = [
          [d.active_days != null ? d.active_days + ' 天' : '', '活跃天数'],
          [participation(), '发过言的人'],
          [d.group_owner ? ownerName() : '', '群主'],
        ].filter(([s]) => s);
        box(68, top, 944, bottom - top, 32);
        text('12 个月消息走势', 112, top + 65, 40, 610);
        if (month) text(month + ' 月最热闹', 968, top + 65, 32, 500, green, 'right');
        if (showCurve) {
          const { sent: values, scaled } = monthly();
          const base = bottom - (rows.length > 2 ? 280 : 258),
            height = base - top - 111;
          const yy = (n) => top + 108 + (scaled(n) * height) / 86;
          for (let j = 0; j < 3; j++) box(114, base - (j * height) / 2, 850, 2, 1, line);
          ctx.beginPath();
          values.forEach((n, i) => {
            const x = 114 + (i * 850) / 11;
            if (i) ctx.bezierCurveTo(x - 40, yy(values[i - 1]), x - 40, yy(n), x, yy(n));
            else ctx.moveTo(x, yy(n));
          });
          ctx.strokeStyle = green;
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.lineTo(964, base);
          ctx.lineTo(114, base);
          ctx.closePath();
          const fade = ctx.createLinearGradient(0, top + 105, 0, base);
          fade.addColorStop(0, green + '55');
          fade.addColorStop(1, green + '04');
          ctx.fillStyle = fade;
          ctx.fill();
          [1, 4, 7, 10, 12].forEach((m, i) => text(m + ' 月', 114 + i * 200, base + 33, 27, 460, muted));
        }
        rows.forEach(([s, k], i) => {
          const step = rows.length > 2 ? 64 : 84;
          const y = rows.length > 2 ? bottom - 190 + i * step : bottom - 138 + i * step;
          box(112, y - (rows.length > 2 ? 32 : 43), 856, 2, 1, line);
          text(k, 112, y, rows.length > 2 ? 30 : 32, 500, muted);
          text(s, 968, y, rows.length > 2 ? 36 : 40, 580, fg, 'right', 620);
        });
      }
      seal();
    } else if (slug === 'pulse') {
      const rec = records(),
        hot = d.boil_days;
      const work = workLine(),
        chartOn = !!peak()?.n;
      const foot = rec.length ? pos(190, 85) : 0;
      const body = space - (foot ? foot + 22 : 0);
      let y = start;
      if (chartOn) {
        const h = hot.length ? body * 0.45 : body - (work ? pos(130, 50) : 0);
        posterBand(y, h);
        y += h + 22;
      }
      if (work) {
        const h = pos(93, 37);
        box(68, y, 944, h, 26);
        text('上班摸鱼', 106, y + h / 2, 34, 550, green);
        text(
          '工作日 9–18 点占 ' + fmt(d.slacking.work_pct) + '%',
          967,
          y + h / 2,
          36,
          590,
          fg,
          'right',
          610
        );
        y += h + 22;
      }
      if (hot.length) {
        const h = body + start - y;
        box(68, y, 944, h, 28);
        text(hotTitle(), 107, y + 40, 33, 600, green);
        const row = (h - 76) / hot.length;
        hot.forEach((x, i) => {
          const z = y + 70 + (i + 0.5) * row;
          if (i) box(107, y + 70 + i * row, 858, 1.5, 1, line);
          text(pad(i + 1), 107, z, 29, 600, green);
          text(stamp(x), 190, z, 37, 600);
          if (x.peak_hour != null)
            text(
              pad(x.peak_hour) + ':00 · ' + num(x.peak_hour_count) + ' 条',
              400,
              z,
              29,
              460,
              muted,
              'left',
              290
            );
          text(num(x.count) + ' 条', 965, z, 36, 620, fg, 'right', 250);
        });
      }
      rec.forEach(([k, n, u, s], i) => {
        const x = 68 + 482 * i,
          y = end - foot;
        box(x, y, rec.length === 1 ? 944 : 462, foot, 30);
        text(k, x + 36, y + foot * 0.23, 30, 500, muted);
        text(n + ' ' + u, x + 36, y + foot * 0.51, 49, 640, fg, 'left', 380);
        text(s, x + 36, y + foot * 0.8, 28, 490, green, 'left', 390);
      });
    } else if (slug === 'awards') {
      const hasOwner = Boolean(d.group_owner);
      const inTop = ownerInTop5();
      const ownerH = hasOwner ? pos(106, 26) : 0;
      const listSpace = hasOwner ? space - ownerH - 20 : space;
      const step = d.awards.length ? Math.min(listSpace / d.awards.length, 340) : 0;
      d.awards.forEach(({ member_id, count }, i) => {
        const y = start + i * step,
          h = step - 18;
        box(68, y, 944, h, 30);
        dot(152, y + h / 2, 43, light ? '#e4f7ed' : '#203d31');
        text(pad(i + 1), 152, y + h / 2, 36, 630, green, 'center');
        const ownerTag = isOwner(member_id);
        text(who(member_id), 231, y + h * 0.32, 43, 610, fg, 'left', ownerTag ? 315 : 425);
        if (ownerTag) {
          const nw = Math.min(315, ctx.measureText(who(member_id)).width);
          box(231 + nw + 14, y + h * 0.32 - 20, 84, 40, 20, pillBg);
          text('群主', 231 + nw + 56, y + h * 0.32, 24, 600, pillFg, 'center');
        }
        text(
          v['title_' + i] + (d.top5_share != null ? ' · ' + rankShare(count) + '%' : ''),
          231,
          y + h * 0.6,
          31,
          500,
          green,
          'left',
          425
        );
        text(num(count) + ' 条', 964, y + h * 0.44, 44, 620, fg, 'right', 285);
        box(231, y + h * 0.81, 728, 9, 5, line);
        box(231, y + h * 0.81, (728 * count) / d.awards[0].count, 9, 5, green);
      });
      if (hasOwner) {
        const oy = end - ownerH;
        box(68, oy, 944, ownerH, 28);
        box(104, oy + ownerH / 2 - 22, 92, 44, 22, pillBg);
        text('群主', 150, oy + ownerH / 2, 26, 600, pillFg, 'center');
        text(ownerName(), 216, oy + ownerH * 0.35, 36, 610, fg, 'left', inTop ? 490 : 360);
        text(
          inTop ? ownerSupplement() : ownerStatus(),
          216,
          oy + ownerH * 0.72,
          26,
          500,
          muted,
          'left',
          inTop ? 530 : 360
        );
        if (inTop) {
          box(816, oy + ownerH / 2 - 24, 160, 48, 24, pillBg);
          text(ownerStatus(), 896, oy + ownerH / 2, 26, 600, pillFg, 'center');
        } else {
          text(ownerSummary(), 972, oy + ownerH / 2, 32, 600, green, 'right', 370);
        }
      }
    } else if (slug === 'owner') {
      const o = d.group_owner;
      if (!o) {
        blank('暂无群主统计');
      } else {
        const heroH = pos(215, 55);
        box(68, start, 944, heroH, 32);
        box(110, start + 38, 102, 46, 23, pillBg);
        text('群主', 161, start + 61, 28, 600, pillFg, 'center');
        text(ownerStatus(), 968, start + 61, 32, 600, green, 'right');
        text(ownerName(), 110, start + heroH * 0.57, 60, 660, fg, 'left', 840);
        text(ownerSummary(), 110, start + heroH * 0.84, 32, 500, muted, 'left', 840);
        const cards = ownerCards();
        const partner = ownerPartner();
        const extras = ownerExtrasLine();
        const partnerH = partner ? pos(220, 64) : 0;
        const tailH = extras ? 54 : 0;
        const gridY = start + heroH + 22;
        const gridSpace = end - gridY - (partnerH ? partnerH + 22 : 0) - tailH;
        if (cards.length) {
          const rows = Math.ceil(cards.length / 2);
          const ch = Math.min(260, (gridSpace - (rows - 1) * 22) / rows);
          cards.forEach(([k, val, unit, sub], i) => {
            const x = 68 + (i % 2) * 482;
            const y = gridY + Math.floor(i / 2) * (ch + 22);
            const full = cards.length % 2 && i === cards.length - 1;
            box(x, y, full ? 944 : 460, ch, 30);
            text(k, x + 36, y + ch * 0.23, 30, 500, muted);
            text(val + (unit ? ' ' + unit : ''), x + 34, y + ch * 0.55, Math.min(54, ch * 0.3), 640, fg, 'left', full ? 860 : 390);
            if (sub) text(sub, x + 36, y + ch * 0.82, 27, 500, green, 'left', full ? 860 : 390);
          });
        }
        if (partner) {
          const py = end - tailH - partnerH;
          box(68, py, 944, partnerH, 32);
          text('群主头号捧哏', 540, py + partnerH * 0.19, 28, 500, muted, 'center');
          const mid = py + partnerH * 0.5;
          [ownerName(), partner.name].forEach((label, j) => {
            const x = j ? 618 : 120;
            box(x, mid - 40, 342, 80, 18, j ? sent : bg);
            text(label, x + 171, mid, 36, 560, j ? '#081c0e' : fg, 'center', 300);
          });
          text('↔', 540, mid, 48, 500, muted, 'center');
          text('一年来回接话 ' + num(partner.count) + ' 次', 540, py + partnerH * 0.83, 30, 550, green, 'center');
        }
        if (extras) text(extras, 540, end - 18, 29, 480, muted, 'center');
      }
    } else if (slug === 'honors') {
      const rows = Math.ceil(honors.length / 2),
        h = Math.min(490, (space + 24) / rows - 24);
      honors.forEach((item, i) => {
        const x = 298 + (i % 2) * 484,
          y = start + Math.floor(i / 2) * (h + 24);
        box(x - 230, y, 460, h, 33);
        dot(x, y + h * 0.205, 39, item.color + '20');
        ctx.save();
        ctx.translate(x - 25, y + h * 0.205 - 25);
        ctx.scale(50 / 24, 50 / 24);
        ctx.strokeStyle = item.color;
        ctx.lineWidth = 1.9;
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.stroke(new Path2D(item.path));
        ctx.restore();
        text(item.title, x, y + h * 0.46, 42, 620, fg, 'center');
        text(who(item.member_id), x, y + h * 0.665, 36, 550, green, 'center', 408);
        text(
          item.desc + ' ' + num(item.count) + ' ' + item.unit,
          x,
          y + h * 0.845,
          29,
          450,
          muted,
          'center',
          400
        );
      });
    } else if (slug === 'pairs') {
      const step = Math.min(space / d.pairs.length, 500);
      d.pairs.forEach(({ a_id, b_id, count }, i) => {
        const y = start + i * step,
          h = step - 22;
        box(68, y, 944, h, 32);
        text('搭档 ' + pad(i + 1), 540, y + h * 0.16, 29, 500, muted, 'center');
        const mid = y + h * 0.48;
        [a_id, b_id].forEach((id, j) => {
          const x = j ? 618 : 120;
          box(x, mid - 47, 342, 94, 18, j ? sent : bg);
          ctx.beginPath();
          const edge = j ? 960 : 120;
          ctx.moveTo(edge, mid - 21);
          ctx.lineTo(edge + (j ? 16 : -16), mid - 5);
          ctx.lineTo(edge, mid + 10);
          ctx.fillStyle = j ? sent : bg;
          ctx.fill();
          text(
            who(id) + (isOwner(id) ? ' · 群主' : ''),
            x + 171,
            mid,
            40,
            560,
            j ? '#081c0e' : fg,
            'center',
            300
          );
        });
        text('↔', 540, mid, 55, 500, muted, 'center');
        box(309, y + h * 0.815 - 30, 462, 60, 30, green + '16');
        text('一年来回接话 ' + num(count) + ' 次', 540, y + h * 0.815, 32, 550, green, 'center', 430);
      });
    } else if (slug === 'echo') {
      const list = phrases(),
        echo = d.echo;
      const eh = echo ? (list.length ? pos(182, 84) : pos(280, 118)) : 0;
      if (echo) {
        box(68, start, 944, eh, 30);
        text('全群复读', 110, start + eh * 0.19, 28, 560, green);
        text(
          '一年一起复读 ' + num(echo.events) + ' 次',
          110,
          start + eh * 0.49,
          43,
          620,
          fg,
          'left',
          590
        );
        text('最长连续 ' + num(echo.max_streak) + ' 条', 110, start + eh * 0.8, 30, 530, green);
        for (let i = 0; i < 3; i++) {
          ctx.globalAlpha = 0.45 + i * 0.275;
          const x = 755 + i * 42,
            y = start + eh * (0.085 + i * 0.29);
          box(x, y, 122, eh * 0.245, 12, sent);
          for (let j = 0; j < 3; j++) dot(x + 40 + j * 21, y + eh * 0.123, 6, '#143b22');
        }
        ctx.globalAlpha = 1;
      }
      const fh = emojiStats.length ? (list.length ? pos(330, 130) : Math.min(780, space - eh - 26)) : 0;
      const band = space - eh - fh;
      if (list.length) {
        const step = Math.min((band - 20) / list.length, 135);
        list.forEach(({ word, n }, i) => {
          const cy = start + eh + band / 2 + (i - (list.length - 1) / 2) * step;
          box(68, cy - 6, 417, 12, 6, line);
          box(68, cy - 6, (417 * n) / list[0].n, 12, 6, green);
          text('×' + num(n), 670, cy, 32, 480, muted, 'right', 160);
          box(712, cy - step * 0.39, 284, step * 0.78, 15, sent);
          text(word, 854, cy, 38, 530, '#081c0e', 'center', 265);
        });
      }
      if (fh) faceBox(end - fh, fh);
      if (!fh && !list.length && !echo) blank('暂无常用短句与表情');
    } else {
      const extra = [
        quoteLine() && quoteLine() + (isOwner(d.most_quoted?.member_id) ? '（群主）' : ''),
        packetLine() && '群红包 · ' + packetLine() + (isOwner(d.red_packet?.top_sender_id) ? '（群主）' : ''),
      ].filter(Boolean);
      const tail = recall() ? 85 : 0,
        h = pos(100, 35);
      const items = mediaStats();
      mediaBox(items, start, space - tail - extra.length * (h + 22));
      extra.forEach((s, i) => {
        const y = end - tail - (extra.length - i) * (h + 22) + 22;
        box(68, y, 944, h, 28);
        text(s, 110, y + h / 2, 35, 550, s === quoteLine() ? green : fg, 'left', 854);
      });
      if (recall()) text(recall(), 540, end - 22, 32, 470, muted, 'center');
      if (!items.length && !extra.length && !recall()) blank('暂无消息分类统计');
    }
    return;
  }
  const isPass = slug === 'pass';
  text(isPass ? identity() : names[scene], 66, pos(262, 36), 75, 660);
  text(
    isPass
      ? closing()
      : [
          captions().ask,
          responseLine,
          captions().clock,
          captions().social,
          '各类消息数量统计',
          captions().lexicon,
          captions().stickers,
          closing(),
        ][scene],
    69,
    pos(350, 60),
    35,
    450,
    muted,
    'left',
    isPass && ((group && d.group_owner) || ownerMode) ? 560 : 940
  );
  if (isPass && ((group && d.group_owner) || ownerMode)) {
    const tagText = '群主 · ' + ownerName();
    box(664, pos(350, 60) - 24, 348, 48, 24, pillBg);
    text(tagText, 838, pos(350, 60), 27, 600, pillFg, 'center', 316);
  }
  if (isPass) {
    if (ownerMode) {
      const ry = pos(422, 112),
        rh = pos(340, 120);
      box(68, ry, 944, rh, 32);
      const axes = ownerRadar(),
        cx = 264,
        cy = ry + rh / 2,
        r = Math.min(120, rh * 0.34);
      const pt = (i, k) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
        return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k];
      };
      [0.35, 0.68, 1].forEach((k) => {
        ctx.beginPath();
        axes.forEach((_, i) => {
          const [x, y] = pt(i, k);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.closePath();
        ctx.strokeStyle = line;
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      ctx.beginPath();
      axes.forEach(([, val], i) => {
        const [x, y] = pt(i, val / 100);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = green + '38';
      ctx.fill();
      ctx.strokeStyle = green;
      ctx.lineWidth = 4;
      ctx.stroke();
      axes.forEach(([name], i) => {
        const [lx, ly] = pt(i, 1.3);
        text(name, lx, ly, 26, 560, muted, 'center');
      });
      ownerVerdicts().forEach((vLine, i) => {
        text('• ' + vLine, 468, ry + rh * (0.28 + i * 0.24), 29, 560, fg, 'left', 510);
      });
      const cy2 = ry + rh + 24,
        ch = pos(250, 90);
      if (days.length) {
        box(68, cy2, 944, ch, 32);
        text('群主出勤日历', 105, cy2 + 54, 34, 600);
        text(dateLabel(d.peak_day, '最多'), 975, cy2 + 54, 31, 530, green, 'right', 620);
        days.forEach(({ n }, i) => {
          const k = i + offset;
          ctx.globalAlpha = intensity(n) || 1;
          box(
            105 + (Math.floor(k / 7) * 870) / Math.ceil((days.length + offset) / 7),
            cy2 + 94 + (k % 7) * (15 + 10 * t),
            13,
            12 + 10 * t,
            3,
            n ? '#07c160' : line
          );
        });
        ctx.globalAlpha = 1;
        ['1 月', '4 月', '7 月', '10 月', '12 月'].forEach((s, i) =>
          text(s, 105 + i * 201, cy2 + ch - 26, 23, 500, muted)
        );
      }
      text('✓  ' + v.safety, 540, H - 155, 32, 520, green, 'center');
      return;
    }
    const y = pos(427, 133),
      h = pos(253, 91);
    if (days.length) {
      box(68, y, 944, h, 32);
      text(ownerMode ? '群主全年出勤日历' : '全年聊天日历', 105, y + 56, 34, 600);
      text(dateLabel(d.peak_day, '最多'), 975, y + 56, 31, 530, green, 'right', 620);
      days.forEach(({ n }, i) => {
        const k = i + offset;
        ctx.globalAlpha = intensity(n) || 1;
        box(
          105 + (Math.floor(k / 7) * 870) / Math.ceil((days.length + offset) / 7),
          y + 96 + (k % 7) * (15 + 10 * t),
          13,
          12 + 10 * t,
          3,
          n ? '#07c160' : line
        );
      });
      ctx.globalAlpha = 1;
      ['1 月', '4 月', '7 月', '10 月', '12 月'].forEach((s, i) =>
        text(s, 105 + i * 201, y + h - 28, 23, 500, muted)
      );
    }
    grid(
      metrics(),
      y + (days.length ? h + 25 + 30 * t : 0),
      roomMode ? pos(224, 115) : pos(197, 60) + (visible().length ? 0 : 100)
    );
    if (roomMode) text('✓  ' + v.safety, 540, H - 155, 32, 520, green, 'center');
    else stickers(pos(1170, 428));
  }
  if (scene === 1) {
    let y = pos(418, 118);
    if (seconds != null) {
      box(68, y, 210, 96, 22);
      text('在吗？', 105, y + 49, 41);
      const reply = captions().reply;
      ctx.font = '550 43px -apple-system,"SF Pro Display","PingFang SC",sans-serif';
      const replyWidth = Math.ceil(ctx.measureText(reply).width) + 72;
      box(1012 - replyWidth, y + 184 + t * 110, replyWidth, 96, 22, sent);
      text(
        reply,
        1012 - replyWidth / 2,
        y + 234 + t * 110,
        43,
        550,
        '#081c0e',
        'center',
        replyWidth - 38
      );
      let cy = y + 148 + 50 * t,
        R = 131 + 44 * t;
      for (let i = 0; i < 60; i++) {
        ctx.save();
        ctx.translate(540, cy);
        ctx.rotate((i * Math.PI) / 30);
        box(-2, -R, 5, i % 5 ? 12 : 22, 2, i < seconds ? green : line);
        ctx.restore();
      }
      text(seconds + 's', 540, cy, 79 + 15 * t, 620, fg, 'center', 203);
      y = pos(764, 285);
    }
    if (frequency.length) {
      box(68, y, 944, pos(552, 176), 38);
      text(fast + '%', 116, y + 106, 87, 640, fg, 'left', 258);
      text('1 分钟内回复', 406, y + 119, 38);
      frequency.forEach(([s, n], i) => {
        let a = y + 221 + i * (83 + t * 38);
        text(s, 117, a, 30, 500, muted, 'left', 255);
        box(390, a - 9, 410, 18, 9, line);
        box(390, a - 9, 4.1 * n, 18, 9, green);
        text(n + '%', 960, a, 32, 550, fg, 'right');
      });
    } else if (seconds == null) blank(responseLine || '今年回复记录不多，暂无法统计');
  }
  if (scene === 0) {
    const y = pos(415, 90),
      h = pos(177, 60),
      z = y + h + 26;
    box(68, y, 944, h, 32, sent);
    text(totalText(), 113, y + h / 2, 76, 660, '#081c0e', 'left', 844);
    if (!split && !showCurve && !charText) return;
    box(68, z, 944, H - 126 - z, 36);
    text('收发统计', 114, z + 65, 39, 610);
    const top = z + (state.total ? 205 : 289) + 55 * t,
      end = H - 328 - t * 61;
    if (split) {
      ['收到', '发出'].forEach((s, i) => {
        const x = 114 + i * 454;
        dot(x + 9, z + 145, 9, i ? green : '#939ba8');
        text(s + '  ' + shares[i] + '%', x + 33, z + 145, 34, 500, muted);
        if (!state.total) text(num(i ? d.sent : d.received), x, z + 222 + t * 30, 68, 620, fg, 'left', 396);
      });
      const w = 8.45 * shares[0];
      box(114, top, w, 17, 8, '#949ca8');
      box(120 + w, top, 845 - w, 17, 8, green);
    }
    if (showCurve) {
      const { received, sent: out, scaled } = monthly();
      for (let j = 0; j < 3; j++) box(114, top + 50 + (j * (end - top - 50)) / 2, 851, 2, 1, line);
      [received, out].forEach((a, j) => {
        ctx.beginPath();
        ctx.lineWidth = 5;
        ctx.strokeStyle = j ? green : '#939ba8';
        const yy = (n) => top + 35 + ((end - top - 35) * scaled(n)) / 84;
        a.forEach((n, i) => {
          const x = 114 + (851 * i) / 11;
          if (!i) ctx.moveTo(x, yy(n));
          else ctx.bezierCurveTo(x - 39, yy(a[i - 1]), x - 39, yy(n), x, yy(n));
        });
        ctx.stroke();
      });
      ['1 月', '6 月', '12 月'].forEach((s, i) => text(s, 114 + i * 392, end + 34, 26, 450, muted));
      box(114, end + 78, 850, 2, 1, line);
    }
    if (charText) text('敲字 ' + charText, 114, H - 185 - 26 * t, 40, 610, fg, 'left', 400);
    text(book, 965, H - 185 - 26 * t, 33, 500, muted, 'right', 425);
  }
  if (scene === 2) {
    const h = pos(353, 154);
    posterBand(start, h);
    const measures = dayMetrics();
    const cut = d.workday_avg == null ? 0 : 2;
    const extremes = [d.peak_day, d.quietest_day].flatMap((x, i) =>
      x
        ? [
            [
              x.count == null ? stamp(x) : fmt(x.count),
              x.count == null ? '' : '条',
              (i ? '最少  ' : '最多  ') + (x.count == null ? '' : stamp(x)),
            ],
          ]
        : []
    );
    measures.splice(cut, 0, ...extremes);
    if (measures.length) grid(measures, start + (peak()?.n ? h + 20 : 0), pos(132, 66));
    else if (!peak()?.n) blank('暂无分时记录');
    if (active)
      text(
        '全年 ' + active + ' · ' + d.offline_days + ' 天无消息',
        540,
        H - 134,
        30,
        500,
        muted,
        'center'
      );
  }
  if (scene === 3) {
    const h = pos(402, 155);
    if (comparisons.length) {
      box(68, start, 944, h, 34);
      box(110, start + 33, 456, 76, 38, light ? '#e4f7ed' : '#203d31');
      text(persona, 338, start + 71, 39, 630, green, 'center');
      comparisons.forEach(([label, a, b], i) => {
        const z = start + 160 + t * 43 + i * (89 + t * 42);
        text(label, 113, z, 32, 550);
        text('群聊 ' + a + '%', 719, z, 31, 500, muted, 'right');
        text('私聊 ' + b + '%', 964, z, 33, 600, i ? green : fg, 'right');
        box(112, z + 33, a * 8.45, 18, 8, '#919ca9');
        box(120 + a * 8.45, z + 33, b * 8.45, 18, 8, '#3db67a');
      });
      text(captions().observation, 112, start + h - 47 - t * 16, 31, 450, muted);
    }
    if (!pins.length && both == null) {
      if (!comparisons.length) blank('今年暂无私聊与群聊统计');
      return;
    }
    const z = start + (comparisons.length ? h + 23 + t * 10 : 0),
      b = H - z - 126;
    box(68, z, 944, b, 34);
    if (both != null) {
      text(num(both), 110, z + b * 0.15, 60, 650, fg, 'left', 230);
      text('人双向聊过', 135 + Math.min(230, ctx.measureText(num(both)).width), z + b * 0.16, 34);
    }
    text(pinLine(), 112, z + b * (both == null ? 0.16 : 0.3), 36, 600, green);
    pins.forEach((p, i) => {
      const py = z + b * (0.445 + i * 0.118);
      const colors = ['#639f8a', '#748fa9', '#bd8554', '#917db5', '#618992'];
      box(112, py - 19, 38, 38, 9, colors[i]);
      dot(132, py + 3, 11, '#ffffff85');
      text('常聊 ' + pad(i + 1), 172, py, 29, 480);
      const grad = ctx.createLinearGradient(340, 0, 880, 0);
      grad.addColorStop(0, '#298460');
      grad.addColorStop(1, '#66ce97');
      box(336, py - 8, 481, 16, 8, line);
      box(336, py - 8, (481 * p) / Math.max(1, ...pins), 16, 8, grad);
      text(p + '%', 966, py, 32, 580, fg, 'right');
    });
  }
  if (scene === 4) {
    const items = mediaStats();
    mediaBox(items, start, H - start - 201);
    if (recall()) text(recall(), 540, H - 139, 30, 450, muted, 'center');
    if (!items.length && !recall()) blank('暂无消息分类统计');
  }
  if (scene === 5) {
    const list = phrases(),
      extra = 5 - list.length,
      bottom = H - 124;
    const h = !emojiStats.length ? 0 : list.length ? pos(390, 136) + extra * (43 + t * 14) : pos(686, 222);
    const z = list.length ? bottom - h : start + (bottom - start - h) / 2;
    const space = (z - start - 16) / Math.max(1, list.length);
    list.forEach(({ word, n }, j) => {
      const cy = start + space * (j + 0.5),
        bh = Math.min(82 + t * 28, space * 0.82);
      text('×' + num(n), 660, cy, 37, 500, muted, 'right', 202);
      box(68, cy - 8, 381, 16, 9, line);
      box(68, cy - 8, (n / list[0].n) * 381, 16, 9, light ? '#7aba9d' : '#448c70');
      box(704, cy - bh / 2, 300, bh, 19, sent);
      ctx.beginPath();
      ctx.moveTo(1002, cy - 17);
      ctx.lineTo(1018, cy - 2);
      ctx.lineTo(1002, cy + 13);
      ctx.fillStyle = sent;
      ctx.fill();
      text(word, 851, cy, 44, 550, '#081c0e', 'center', 270);
    });
    faceBox(z, h);
    if (!h && !list.length) blank('暂无常用短句与表情');
  }
  if (scene === 6) {
    const v = visible(),
      rows = Math.ceil(v.length / 2),
      full = v.length % 2;
    const top = pos(420, 116),
      extent = H - top - 138;
    if (!v.length)
      text(
        d.sent_sticker_total == null
          ? '今年暂无可展示的表情包'
          : '发出表情 ' + num(d.sent_sticker_total) + ' 次',
        540,
        H * 0.57,
        54,
        600,
        fg,
        'center'
      );
    v.forEach(({ id }, i) => {
      const hero = full && i === 0,
        row = full ? Math.floor((i + 1) / 2) : Math.floor(i / 2);
      const w = hero ? 944 : 460,
        h = (extent + 24) / rows - 24,
        x = hero ? 68 : 68 + ((i - full) % 2) * 484,
        y = top + row * (h + 24);
      box(x, y, w, h, 32);
      const horizontal = hero || h < 400,
        size = Math.min(horizontal ? (hero ? 385 : 258) : Math.min(365, h * 0.65), h - 32);
      const left = horizontal ? x + 20 : x + (w - size) / 2,
        above = horizontal ? y + (h - size) / 2 : y + (h * 0.72 - size) / 2;
      if (images[id].naturalWidth) ctx.drawImage(images[id], left, above, size, size);
      const mid = horizontal ? left + size + 18 : x + w / 2,
        anchor = horizontal ? 'left' : 'center';
      text(
        '#' + pad(id + 1),
        mid,
        y + h * (horizontal ? 0.34 : 0.77),
        hero ? 53 : 34,
        650,
        id === 0 ? '#fa5151' : muted,
        anchor
      );
      text(
        times[id] + ' 次',
        mid,
        y + h * (horizontal ? 0.66 : 0.89),
        hero ? 74 : 43,
        610,
        fg,
        anchor,
        horizontal ? w - size - 60 : w
      );
    });
  }
}
