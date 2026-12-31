// Each expression uses one 100-unit drawing for both SVG and the exported poster.
const cocoa = '#562e20',
  cream = '#fff3cd',
  blue = '#58c1fb';
const disc = (x, y, r) =>
  'M' +
  (x - r) +
  ' ' +
  y +
  'a' +
  r +
  ' ' +
  r +
  ' 0 1 0 ' +
  2 * r +
  ' 0a' +
  r +
  ' ' +
  r +
  ' 0 1 0 -' +
  2 * r +
  ' 0';
const faceArt = [
  [
    [disc(50, 49, 44), 'sun'],
    ['M17 44q10-11 19 0M56 43q10-12 21-1', null, cocoa, 4.5],
    ['M13 57q7 2 12-7Q25 75 14 69Q9 65 13 57', blue],
    ['M30 57Q47 63 68 53Q65 77 47 76Q33 75 30 57', cocoa],
    ['M39 70Q46 65 58 69Q51 79 39 70', '#f78073'],
    [
      'M78 94Q65 95 54 82L33 58Q28 50 36 50L49 60L31 39Q27 31 35 30L54 48L41 27Q38 19 46 20L65 42L56 24Q55 17 62 20L82 48L83 37Q86 28 91 35L94 65Q96 85 78 94Z',
      '#ffdd83',
      '#df9033',
      2.6,
    ],
    ['M49 60l8 8m-3-20 9 10m2-16 6 9', null, '#e4a13c', 2.6],
  ],
  [
    [
      'M10 48Q5 11 14 5Q22 2 39 22Q52 19 63 22Q85 1 90 8Q96 19 89 47Q104 72 75 87Q52 99 27 88Q-2 74 10 48Z',
      'fur',
      '#ce7c2c',
      1.4,
    ],
    ['M15 34Q12 21 16 14L30 26ZM73 26L86 15L86 34Z', '#b76538'],
    ['M7 61Q19 64 29 59Q51 42 69 59Q80 66 93 61Q86 92 51 92Q16 92 7 61Z', cream],
    ['M21 33l9-2M68 30l9 3', null, cream, 5],
    ['M17 43Q27 47 37 42M61 42Q71 47 81 42', null, cocoa, 4],
    [disc(29, 46, 3.7) + disc(73, 46, 3.7), cocoa],
    ['M40 55Q50 51 60 55Q61 63 50 65Q40 64 40 55', cocoa],
    ['M50 65Q43 76 33 67M50 65Q61 76 73 64', null, cocoa, 3],
    ['M45 71Q51 69 59 72Q53 88 45 71', '#f88a7e'],
  ],
  [
    [disc(50, 48, 43), 'sun'],
    ['M18 42Q26 30 36 41M64 41Q74 30 82 42', null, cocoa, 5],
    ['M21 51Q50 60 79 51Q76 82 50 82Q23 82 21 51Z', cocoa],
    ['M26 55Q50 62 74 55L71 62Q51 68 29 62Z', '#fff9ef'],
    ['M35 74Q50 65 65 74Q51 85 35 74', '#f07b66'],
    [
      'M18 45C16 49-5 58 5 69C14 78 25 67 18 45M82 45C84 49 105 58 95 69C86 78 75 67 82 45',
      blue,
      '#3197dd',
      1.4,
    ],
    ['M9 61L13 56M91 61L87 56', null, '#dff7ff', 3],
  ],
];
function face(i) {
  const stops = i === 1 ? ['#ffc976', '#ed9039'] : ['#ffe783', '#ffbd24'];
  const gradId = 'face' + i;
  return (
    '<svg viewBox="0 0 100 100" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"><linearGradient id="' +
    gradId +
    '" x2="0" y2="1"><stop stop-color="' +
    stops[0] +
    '"/><stop offset="1" stop-color="' +
    stops[1] +
    '"/></linearGradient>' +
    faceArt[i]
      .map(
        ([d, f, s, w]) =>
          '<path d="' +
          d +
          '" fill="' +
          (f === 'sun' || f === 'fur' ? 'url(#' + gradId + ')' : f || 'none') +
          '" stroke="' +
          (s || 'none') +
          '" stroke-width="' +
          (w || 0) +
          '"/>'
      )
      .join('') +
    '</svg>'
  );
}
function paintFace(ctx, i, x, y, size) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 100, size / 100);
  const grad = ctx.createLinearGradient(0, 6, 0, 94);
  grad.addColorStop(0, i === 1 ? '#ffc976' : '#ffe783');
  grad.addColorStop(1, i === 1 ? '#ed9039' : '#ffbd24');
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [d, f, s, w] of faceArt[i]) {
    const p = new Path2D(d);
    if (f) {
      ctx.fillStyle = f === 'sun' || f === 'fur' ? grad : f;
      ctx.fill(p);
    }
    if (s) {
      ctx.strokeStyle = s;
      ctx.lineWidth = w;
      ctx.stroke(p);
    }
  }
  ctx.restore();
}
