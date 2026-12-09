(() => {
  'use strict';

  const CORNERS = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]];
  const IDENTITY = { x: 0, y: 0, scale: 1, angle: 0 };
  const MOTION_SAMPLES = 22;
  const DERIVATIVE_STEP = 1e-4;
  const clamp = (number, min, max) => Math.max(min, Math.min(max, number));

  function smooth(edge0, edge1, value) {
    const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function vector({ scale, angle }, x, y) {
    const cos = Math.cos(angle) * scale;
    const sin = Math.sin(angle) * scale;
    return [cos * x - sin * y, sin * x + cos * y];
  }

  function point(transform, x, y) {
    const [vx, vy] = vector(transform, x, y);
    return [transform.x + vx, transform.y + vy];
  }

  function compose(parent, child) {
    const [x, y] = point(parent, child.x, child.y);
    return { x, y, scale: parent.scale * child.scale, angle: parent.angle + child.angle };
  }

  function inverse(transform) {
    const reciprocal = { scale: 1 / transform.scale, angle: -transform.angle };
    const [x, y] = vector(reciprocal, -transform.x, -transform.y);
    return { x, y, ...reciprocal };
  }

  function levelAt(levels, index) {
    return levels[((index % levels.length) + levels.length) % levels.length];
  }

  function childAt(levels, index) {
    return { angle: 0, ...levelAt(levels, index).child };
  }

  // Compose only local neighbors, so absolute depth cannot underflow camera scale.
  function relative(levels, reference, index) {
    let result = IDENTITY;
    for (let i = reference; i < index; i++) result = compose(result, childAt(levels, i));
    for (let i = reference; i > index; i--) result = compose(result, inverse(childAt(levels, i - 1)));
    return result;
  }

  function tangent(levels, index) {
    const previous = inverse(childAt(levels, index - 1));
    const next = childAt(levels, index);
    return {
      x: (next.x - previous.x) / 2,
      y: (next.y - previous.y) / 2,
      logScale: (Math.log(next.scale) - Math.log(previous.scale)) / 2,
      angle: (next.angle - previous.angle) / 2,
    };
  }

  function viewAt(levels, layer, fraction, tension) {
    const end = childAt(levels, layer);
    const entry = tangent(levels, layer);
    const exit = tangent(levels, layer + 1);
    const [exitX, exitY] = vector(end, exit.x, exit.y);
    const squared = fraction * fraction;
    const cubed = squared * fraction;
    const destination = 3 * squared - 2 * cubed;
    const startDerivative = tension * (cubed - 2 * squared + fraction);
    const endDerivative = tension * (cubed - squared);
    const position = (target, start, end) => destination * target + startDerivative * start + endDerivative * end;
    return {
      x: position(end.x, entry.x, exitX),
      y: position(end.y, entry.y, exitY),
      scale: Math.exp(position(Math.log(end.scale), entry.logScale, exit.logScale)),
      angle: position(end.angle, entry.angle, exit.angle),
    };
  }

  function projected(transform, rect) {
    return CORNERS.map(([x, y]) => {
      const [u, v] = point(transform, x, y);
      return [rect.x + (u + .5) * rect.width, rect.y + (v + .5) * rect.height];
    });
  }

  function velocityAt(project, time) {
    const leading = project(time + DERIVATIVE_STEP);
    const trailing = project(time - DERIVATIVE_STEP);
    return leading.map(([x, y], index) => [
      (x - trailing[index][0]) / (2 * DERIVATIVE_STEP),
      (y - trailing[index][1]) / (2 * DERIVATIVE_STEP),
    ]);
  }

  function distance(a, b) {
    return Math.max(...a.map(([x, y], i) => Math.hypot(x - b[i][0], y - b[i][1])));
  }

  function crossing(left, right, time) {
    const parentCorners = left(time);
    const childCorners = right(time);
    const parentVelocity = velocityAt(left, time);
    const childVelocity = velocityAt(right, time);
    return {
      parentCorners, childCorners, parentVelocity, childVelocity,
      positionErrorPx: distance(parentCorners, childCorners),
      velocityErrorPxPerSecond: distance(parentVelocity, childVelocity),
    };
  }

  function chainCrossing(levels, rect, boundary, depthRate, tension) {
    const project = (layer, fraction) => time => {
      const view = viewAt(levels, layer, fraction + time * depthRate, tension);
      return projected(compose(inverse(view), relative(levels, layer, boundary)), rect);
    };
    return { layer: boundary, ...crossing(project(boundary - 1, 1), project(boundary, 0), 0) };
  }

  function projection(project, time, view) {
    const result = project(time, view);
    if (!Array.isArray(result) || result.length !== 4 || !result.every(point =>
      point.length === 2 && Array.from(point).every(Number.isFinite))) {
      throw new TypeError('Portal projections must return four finite [x, y] points');
    }
    return result.map(point => Array.from(point));
  }

  function projectiveWeights([topLeft, topRight, bottomRight, bottomLeft]) {
    const [x0, y0] = topLeft;
    const [x1, y1] = topRight;
    const [x2, y2] = bottomRight;
    const [x3, y3] = bottomLeft;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const determinant = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(determinant) < 1e-8) throw new RangeError('Portal corners have zero area');
    const g = (dx3 * dy2 - dx2 * dy3) / determinant;
    const h = (dx1 * dy3 - dx3 * dy1) / determinant;
    const weights = [1, 1 + g, 1 + g + h, 1 + h];
    if (weights.some(weight => weight <= 1e-5)) throw new RangeError('Portal corners must form a convex quad');
    return weights;
  }

  function pointOnPortal(corners, u, v) {
    const interpolation = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v];
    const weights = projectiveWeights(corners).map((weight, index) => weight * interpolation[index]);
    const sum = weights.reduce((total, weight) => total + weight, 0);
    return [0, 1].map(axis => corners.reduce((total, point, index) => total + point[axis] * weights[index], 0) / sum);
  }

  const FULL_VERTEX = `#version 300 es
  void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }`;

  const CHAIN_FRAGMENT = `#version 300 es
  precision highp float;
  uniform sampler2D uColor;
  uniform vec2 uTarget, uCss, uMotionOrigin, uMotionX, uMotionY;
  uniform vec2 uAnchor[4];
  uniform vec4 uInk;
  uniform int uSamples;
  out vec4 color;
  vec4 imageAt(vec2 uv) {
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec4(0.0);
    vec4 ink = texture(uColor, uv);
    return vec4(ink.rgb * ink.a, ink.a);
  }
  float lineDistance(vec2 p, vec2 a, vec2 b) {
    vec2 delta = b - a;
    float t = clamp(dot(p - a, delta) / max(.01, dot(delta, delta)), 0.0, 1.0);
    return length(p - a - t * delta);
  }
  void main() {
    vec2 uv = vec2(gl_FragCoord.x / uTarget.x, 1.0 - gl_FragCoord.y / uTarget.y);
    vec2 motion = uMotionOrigin + uv.x * uMotionX + uv.y * uMotionY;
    float magnitude = length(motion);
    motion *= min(1.0, .075 / max(.00001, magnitude));
    vec4 stage = imageAt(uv);
    if (uSamples > 1) {
      stage = vec4(0.0);
      for (int i = 0; i < 22; i++) {
        if (i >= uSamples) break;
        float step = float(i) / float(uSamples - 1) - .5;
        stage += imageAt(uv + motion * step);
      }
      stage /= float(uSamples);
    }
    if (uInk.a > 0.0) {
      vec2 p = uv * uCss;
      float line = 30000.0;
      float handle = 30000.0;
      for (int i = 0; i < 4; i++) {
        vec2 a = uAnchor[i];
        vec2 b = uAnchor[(i + 1) % 4];
        line = min(line, lineDistance(p, a, b));
        vec2 corner = abs(p - a);
        vec2 middle = abs(p - (a + b) * .5);
        handle = min(handle, min(max(corner.x, corner.y), max(middle.x, middle.y)));
      }
      float coverage = uInk.a * max(1.0 - smoothstep(.65, 1.45, line), 1.0 - smoothstep(2.65, 3.4, handle));
      stage = vec4(uInk.rgb * coverage, coverage) + stage * (1.0 - coverage);
    }
    color = vec4(stage.rgb / max(stage.a, .0001), stage.a);
  }`;

  const PORTAL_VERTEX = `#version 300 es
  uniform vec2 uCorners[4], uViewport;
  uniform vec4 uWeights;
  out vec2 uv;
  const int order[4] = int[4](0, 1, 3, 2);
  const vec2 coords[4] = vec2[4](vec2(0, 0), vec2(1, 0), vec2(1, 1), vec2(0, 1));
  void main() {
    int i = order[gl_VertexID];
    vec2 ndc = uCorners[i] * vec2(2.0, -2.0) / uViewport + vec2(-1.0, 1.0);
    float w = uWeights[i];
    gl_Position = vec4(ndc * w, 0.0, w);
    uv = coords[i];
  }`;

  const PORTAL_FRAGMENT = `#version 300 es
  precision mediump float;
  uniform sampler2D uColor;
  uniform float uOpacity;
  in vec2 uv;
  out vec4 color;
  void main() {
    color = texture(uColor, vec2(uv.x, 1.0 - uv.y));
    color.a *= uOpacity;
  }`;

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message);
  }

  function program(gl, vertex, fragment, names) {
    const vs = compile(gl, gl.VERTEX_SHADER, vertex);
    let fs;
    let linked;
    try {
      fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
      linked = gl.createProgram();
      gl.attachShader(linked, vs);
      gl.attachShader(linked, fs);
      gl.linkProgram(linked);
      if (!gl.getProgramParameter(linked, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(linked));
      const uniforms = Object.fromEntries(names.map(name => [
        name, gl.getUniformLocation(linked, 'u' + name),
      ]));
      return { linked, uniforms };
    } catch (error) {
      if (linked) gl.deleteProgram(linked);
      throw error;
    } finally {
      gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
    }
  }

  function texture(gl, width, height) {
    const color = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, color);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    return color;
  }

  function create(canvas, options = {}) {
    const gl = canvas.getContext('webgl2', {
      alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false,
    });
    if (!gl) throw new Error('ParallaxSpatialV5 requires WebGL2');
    const chain = program(gl, FULL_VERTEX, CHAIN_FRAGMENT, [
      'Color', 'Target', 'Css', 'MotionOrigin', 'MotionX', 'MotionY', 'Anchor[0]', 'Ink', 'Samples',
    ]);
    let portal;
    try {
      portal = program(gl, PORTAL_VERTEX, PORTAL_FRAGMENT, ['Color', 'Opacity', 'Corners[0]', 'Viewport', 'Weights']);
    } catch (error) {
      gl.deleteProgram(chain.linked);
      throw error;
    }
    const vao = gl.createVertexArray();
    const paintCanvas = document.createElement('canvas');
    const ctx = paintCanvas.getContext('2d', { alpha: true });
    const deviceLimit = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    const targetLimit = clamp(options.maxTargetSize ?? 1536, 64, deviceLimit);
    const maxPixels = options.maxPixels ?? 1600000;
    const maxDpr = options.maxDpr ?? 1.5;
    const baseQuality = clamp(options.quality ?? 1, .3, 1);
    let quality = baseQuality;
    let width = 1, height = 1, dpr = 1;
    let paintTexture, target;
    let destroyed = false;
    const counters = {
      liveTargets: 0, peakTargets: 0, targetBytes: 0, peakTargetBytes: 0,
      allocations: 0, releases: 0, childDraws: 0, chainDraws: 0,
    };

    function resourceChange(bytes) {
      counters.liveTargets += Math.sign(bytes);
      counters.targetBytes += bytes;
      counters.peakTargets = Math.max(counters.peakTargets, counters.liveTargets);
      counters.peakTargetBytes = Math.max(counters.peakTargetBytes, counters.targetBytes);
      counters[bytes > 0 ? 'allocations' : 'releases']++;
    }

    function deletePaintTexture() {
      if (!paintTexture) return;
      gl.deleteTexture(paintTexture.texture);
      resourceChange(-paintTexture.bytes);
      paintTexture = null;
    }

    function deleteTarget(target) {
      gl.deleteFramebuffer(target.framebuffer);
      gl.deleteRenderbuffer(target.depth);
      gl.deleteTexture(target.texture);
      resourceChange(-target.bytes);
    }

    function resize(cssWidth, cssHeight, requestedDpr = window.devicePixelRatio || 1) {
      if (destroyed) return;
      const before = [width, height, dpr];
      width = Math.max(1, cssWidth);
      height = Math.max(1, cssHeight);
      dpr = Math.min(
        requestedDpr, maxDpr, deviceLimit / Math.max(width, height),
        Math.sqrt(maxPixels / (width * height)),
      ) * baseQuality;
      const w = Math.max(1, Math.floor(width * dpr));
      const h = Math.max(1, Math.floor(height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (target && (dpr < before[2] * .8 || width < before[0] * .7 || height < before[1] * .7)) {
        deleteTarget(target);
        target = null;
      }
    }

    function setQuality(value) {
      if (Number.isFinite(value)) quality = clamp(value, .3, baseQuality);
    }

    function setSurface(framebuffer, w, h) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.viewport(0, 0, w, h);
      gl.bindVertexArray(vao);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.RASTERIZER_DISCARD);
      gl.depthMask(true);
      gl.colorMask(true, true, true, true);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | (framebuffer ? gl.DEPTH_BUFFER_BIT : 0));
    }

    function beginPaint(w, h) {
      if (paintCanvas.width !== w || paintCanvas.height !== h) {
        paintCanvas.width = w;
        paintCanvas.height = h;
      }
      ctx.resetTransform();
      ctx.clearRect(0, 0, w, h);
      return ctx;
    }

    function uploadPaint() {
      const { width: w, height: h } = paintCanvas;
      if (!paintTexture || paintTexture.width !== w || paintTexture.height !== h) {
        deletePaintTexture();
        paintTexture = { texture: texture(gl, w, h), width: w, height: h, bytes: w * h * 4 };
        resourceChange(paintTexture.bytes);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindSampler(0, null);
      gl.bindTexture(gl.TEXTURE_2D, paintTexture.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
      gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, paintCanvas);
    }

    function compositePaint(framebuffer, w, h, motion, samples, anchor, ink) {
      setSurface(framebuffer, w, h);
      gl.useProgram(chain.linked);
      const u = chain.uniforms;
      gl.uniform1i(u.Color, 0);
      gl.uniform2f(u.Target, w, h);
      gl.uniform2f(u.Css, width, height);
      gl.uniform2fv(u.MotionOrigin, motion[0]);
      gl.uniform2fv(u.MotionX, motion[1]);
      gl.uniform2fv(u.MotionY, motion[2]);
      gl.uniform2fv(u['Anchor[0]'], anchor.flat());
      gl.uniform4fv(u.Ink, ink);
      gl.uniform1i(u.Samples, samples);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function framebufferFor(corners, renderScale) {
      const edge = (a, b) => Math.hypot(
        corners[a][0] - corners[b][0], corners[a][1] - corners[b][1],
      );
      const dimension = (a, b, c, d, viewLimit) => {
        const extent = Math.max(edge(a, b), edge(c, d));
        const pixels = Math.min(extent, viewLimit) * dpr * renderScale;
        return clamp(64 * Math.ceil(pixels / 64), 64, targetLimit);
      };
      const w = dimension(0, 1, 2, 3, width);
      const h = dimension(0, 3, 1, 2, height);
      if (target && target.width >= w && target.height >= h) return target;
      const newWidth = Math.max(w, target?.width || 0);
      const newHeight = Math.max(h, target?.height || 0);
      const next = {
        width: newWidth,
        height: newHeight,
        framebuffer: gl.createFramebuffer(),
        texture: texture(gl, newWidth, newHeight),
        depth: gl.createRenderbuffer(),
        bytes: newWidth * newHeight * 6,
      };
      resourceChange(next.bytes);
      gl.bindFramebuffer(gl.FRAMEBUFFER, next.framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, next.texture, 0);
      gl.bindRenderbuffer(gl.RENDERBUFFER, next.depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, newWidth, newHeight);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, next.depth);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        deleteTarget(next);
        throw new Error('Portal render target is incomplete');
      }
      if (target) deleteTarget(target);
      target = next;
      return target;
    }

    function chainMotion(levels, layer, fraction, depthRate, tension, rect, shutter) {
      const frame = time => inverse(viewAt(levels, layer, fraction + time * depthRate, tension));
      const leading = frame(DERIVATIVE_STEP);
      const trailing = frame(-DERIVATIVE_STEP);
      const current = viewAt(levels, layer, fraction, tension);
      const movement = (x, y) => {
        const [wx, wy] = point(current, (x * width - rect.x) / rect.width - .5, (y * height - rect.y) / rect.height - .5);
        const [ax, ay] = point(leading, wx, wy);
        const [bx, by] = point(trailing, wx, wy);
        return [
          (ax - bx) * rect.width / width / (2 * DERIVATIVE_STEP),
          (ay - by) * rect.height / height / (2 * DERIVATIVE_STEP),
        ];
      };
      const origin = movement(0, 0);
      const right = movement(1, 0);
      const bottom = movement(0, 1);
      const center = movement(.5, .5);
      return {
        speed: Math.max(Math.hypot(center[0] * width, center[1] * height),
          Math.hypot((right[0] - origin[0]) * width, (right[1] - origin[1]) * height) / 2),
        vectors: [
          origin.map(value => value * shutter),
          right.map((value, index) => (value - origin[index]) * shutter),
          bottom.map((value, index) => (value - origin[index]) * shutter),
        ],
      };
    }

    function drawChain({
      id = 'chain', depth = 0, time = 0, depthRate = 0, levels,
      rect = { x: 0, y: 0, width, height }, anchors = false,
      tension = .48, shutter = 1 / 90, blurSamples = MOTION_SAMPLES,
    }) {
      if (destroyed) throw new Error('ParallaxSpatialV5 is destroyed');
      if (!Number.isFinite(depth) || depth < 0 || depth >= Number.MAX_SAFE_INTEGER - 10
        || !Number.isFinite(depthRate) || !Number.isFinite(time)
        || ![rect.x, rect.y, rect.width, rect.height, tension, shutter, blurSamples].every(Number.isFinite)
        || !(rect.width > 0 && rect.height > 0)
        || !Array.isArray(levels) || !levels.length || !levels.every(level =>
          typeof level.id === 'string' && typeof level.paint === 'function'
          && Number.isFinite(level.child?.x) && Number.isFinite(level.child?.y)
          && Number.isFinite(level.child.angle ?? 0) && level.child.scale > .001 && level.child.scale < 1)) {
        throw new TypeError('A chain requires a finite depth and painted levels with valid child similarities');
      }
      const layer = Math.floor(depth);
      const fraction = depth - layer;
      const view = viewAt(levels, layer, fraction, tension);
      const camera = inverse(view);
      const matrix = index => compose(camera, relative(levels, layer, index));
      const anchorIndex = anchors?.index ?? layer + 1;
      if (!Number.isSafeInteger(anchorIndex) || anchorIndex < 0 || Math.abs(anchorIndex - layer) > 8) {
        throw new RangeError('An anchor must address a level near the current camera');
      }
      const corners = projected(matrix(anchorIndex), rect);
      const visibleLayers = [];
      const w = canvas.width;
      const h = canvas.height;
      const dx = w / width, dy = h / height;
      beginPaint(w, h);
      for (let index = Math.max(0, layer - 2); index <= layer + 5; index++) {
        const alpha = smooth(-3, -2, index - depth) * (1 - smooth(4, 5, index - depth));
        const transform = matrix(index);
        const size = transform.scale * Math.max(rect.width, rect.height);
        if (alpha < .001 || size < .5) continue;
        const [a, b] = vector(transform, 1, 0);
        const [c, d] = vector(transform, 0, 1);
        const translateX = rect.x + (transform.x + .5) * rect.width;
        const translateY = rect.y + (transform.y + .5) * rect.height;
        const level = levelAt(levels, index);
        ctx.save();
        ctx.setTransform(
          a * rect.width * dx, b * rect.height * dy,
          c * rect.width * dx, d * rect.height * dy,
          translateX * dx, translateY * dy,
        );
        ctx.beginPath();
        ctx.rect(-.5, -.5, 1, 1);
        ctx.clip();
        ctx.globalAlpha = alpha * smooth(.5, 2, size);
        try {
          level.paint(ctx, { id: level.id, time, index, child: childAt(levels, index), rect });
        } finally {
          ctx.restore();
        }
        visibleLayers.push({ id: level.id + ':' + index, index, scale: transform.scale });
      }
      uploadPaint();
      const motion = chainMotion(levels, layer, fraction, depthRate, tension, rect, shutter);
      const sampleLimit = quality > .9 ? 22 : quality > .7 ? 14 : 8;
      const samples = shutter > 0 && motion.speed > 3 ? clamp(Math.round(blurSamples), 1, sampleLimit) : 1;
      const ink = !anchors
        ? [0, 0, 0, 0]
        : anchors.color ?? [.22, .7, 1, 1];
      compositePaint(null, w, h, motion.vectors, samples, corners, ink);
      counters.chainDraws++;
      const boundary = Math.max(1, Math.round(depth));
      const handoff = chainCrossing(levels, rect, boundary, depthRate, tension);
      return {
        id, time, depth, layer, corners, visibleLayers, handoff, anchorId: levelAt(levels, anchorIndex).id + ':' + anchorIndex,
        blurSamples: samples, speed: motion.speed,
        positionErrorPx: handoff.positionErrorPx, velocityErrorPxPerSecond: handoff.velocityErrorPxPerSecond,
      };
    }

    function drawPortal({
      id = 'portal', time, handOff, projectParent, projectChild, drawChild, paintChild,
      renderScale = 1, opacity = 1,
    }) {
      if (destroyed) throw new Error('ParallaxSpatialV5 is destroyed');
      if (![time, handOff, renderScale, opacity].every(Number.isFinite)
        || typeof projectParent !== 'function' || typeof projectChild !== 'function'
        || (typeof drawChild !== 'function' && typeof paintChild !== 'function')) {
        throw new TypeError('Portal requires a time, two projectors, and a child renderer');
      }
      const view = { width, height };
      const left = moment => projection(projectParent, moment, view);
      const right = moment => projection(projectChild, moment, view);
      const parentCorners = left(time);
      const childCorners = right(time);
      const phase = time < handOff ? 'parent' : 'child';
      const corners = phase === 'parent' ? parentCorners : childCorners;
      const weights = projectiveWeights(corners);
      const buffer = framebufferFor(corners, clamp(renderScale, .25, 2));
      setSurface(buffer.framebuffer, buffer.width, buffer.height);
      if (drawChild) {
        drawChild({
          gl, framebuffer: buffer.framebuffer, width: buffer.width, height: buffer.height,
          viewWidth: width, viewHeight: height, time,
        });
      } else {
        beginPaint(buffer.width, buffer.height);
        ctx.save();
        ctx.setTransform(buffer.width / width, 0, 0, buffer.height / height, 0, 0);
        try {
          paintChild(ctx, { width, height, time });
        } finally {
          ctx.restore();
        }
        uploadPaint();
        compositePaint(buffer.framebuffer, buffer.width, buffer.height, [[0, 0], [0, 0], [0, 0]], 1, CORNERS, [0, 0, 0, 0]);
      }
      counters.childDraws++;
      setSurface(null, canvas.width, canvas.height);
      gl.useProgram(portal.linked);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindSampler(0, null);
      gl.bindTexture(gl.TEXTURE_2D, buffer.texture);
      const u = portal.uniforms;
      gl.uniform1i(u.Color, 0);
      gl.uniform1f(u.Opacity, clamp(opacity, 0, 1));
      gl.uniform2f(u.Viewport, width, height);
      gl.uniform2fv(u['Corners[0]'], corners.flat());
      gl.uniform4fv(u.Weights, weights);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const seam = crossing(left, right, handOff);
      return {
        id, time, handOff, phase, corners, parentCorners, childCorners,
        parentVelocity: velocityAt(left, time), childVelocity: velocityAt(right, time),
        positionErrorPx: seam.positionErrorPx, velocityErrorPxPerSecond: seam.velocityErrorPxPerSecond,
        seam, framebuffer: { width: buffer.width, height: buffer.height, bytes: buffer.bytes },
      };
    }

    function clear() {
      if (!destroyed) setSurface(null, canvas.width, canvas.height);
    }

    function stats() {
      return { ...counters, width, height, dpr, quality, maxTargetSize: targetLimit };
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      deletePaintTexture();
      if (target) deleteTarget(target);
      target = null;
      gl.deleteVertexArray(vao);
      gl.deleteProgram(chain.linked);
      gl.deleteProgram(portal.linked);
      paintCanvas.width = 1;
      paintCanvas.height = 1;
    }

    const bounds = canvas.getBoundingClientRect();
    resize(bounds.width || canvas.width, bounds.height || canvas.height);
    return { clear, resize, setQuality, drawChain, drawPortal, stats, destroy };
  }

  window.ParallaxSpatialV5 = Object.freeze({ create, pointOnPortal });
})();
