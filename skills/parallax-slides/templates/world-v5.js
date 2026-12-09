/* Perspective world pass. Place readable screen-space text above this canvas. */
(() => {
  'use strict';

  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const normalize = vector => {
    const length = Math.hypot(...vector) || 1;
    return vector.map(value => value / length);
  };

  function linearColor(value, fallback) {
    if (typeof value !== 'string') return value ?? fallback;
    const match = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(value);
    if (!match) throw new Error('World colors must be linear RGB arrays or hex strings');
    const digits = match[1].length === 3 ? [...match[1]].map(char => char.repeat(2)).join('') : match[1];
    return digits.match(/../g).map(pair => {
      const channel = parseInt(pair, 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
  }

  function cameraBasis(camera, aspect) {
    const eye = camera?.eye ?? [0, 1.8, 5.5];
    const forward = normalize(subtract(camera?.target ?? [0, 1, 0], eye));
    let up = normalize(camera?.up ?? [0, 1, 0]);
    // Keep the cinema-slides projection convention when the camera goes overhead.
    if (Math.abs(dot(forward, up)) > 0.999) up = Math.abs(forward[2]) < 0.9 ? [0, 0, -1] : [1, 0, 0];
    const right = normalize(cross(forward, up));
    const screenUp = cross(right, forward);
    const focal = 1 / Math.tan(clamp(camera?.fov ?? 44, 5, 140) * Math.PI / 360);
    const near = Math.max(0.001, camera?.near ?? 0.035);
    const far = Math.max(near + 1, camera?.far ?? 120);
    const a = (far + near) / (far - near);
    const b = -(2 * far * near) / (far - near);
    const scaleX = focal / aspect;
    const viewProjection = new Float32Array([
      right[0] * scaleX, screenUp[0] * focal, forward[0] * a, forward[0],
      right[1] * scaleX, screenUp[1] * focal, forward[1] * a, forward[1],
      right[2] * scaleX, screenUp[2] * focal, forward[2] * a, forward[2],
      -dot(eye, right) * scaleX, -dot(eye, screenUp) * focal, -dot(eye, forward) * a + b, -dot(eye, forward),
    ]);
    return { eye, forward, right, screenUp, focal, aspect, near, far, viewProjection };
  }

  function onScreen(position, camera, width, height) {
    const relative = subtract(position, camera.eye);
    const depth = dot(relative, camera.forward);
    if (depth <= camera.near || depth >= camera.far) return null;
    return [
      width * (0.5 + 0.5 * camera.focal * dot(relative, camera.right) / (depth * camera.aspect)),
      height * (0.5 - 0.5 * camera.focal * dot(relative, camera.screenUp) / depth),
    ];
  }

  const FULL_VERTEX = `#version 300 es
  out vec2 uv;
  void main() {
    vec2 point = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    uv = point;
    gl_Position = vec4(point * 2.0 - 1.0, 0.0, 1.0);
  }`;

  const CAMERA_GLSL = `
  uniform mat4 vp;
  uniform vec3 eye;
  uniform vec3 fog;
  uniform float fogDensity;
  uniform float waterHeight;
  uniform highp int mirrored;
  vec3 reflectPoint(vec3 world) {
    if (mirrored == 1) world.y = 2.0 * waterHeight - world.y;
    return world;
  }
  vec3 mist(vec3 color, float distanceToEye) {
    return mix(color, fog, 1.0 - exp(-max(0.0, distanceToEye) * fogDensity));
  }`;

  const SURFACE_VERTEX = `#version 300 es
  precision highp float;
  layout(location = 0) in vec3 point;
  layout(location = 1) in vec3 normal;
  layout(location = 2) in vec2 textureUv;
  out vec3 position;
  out vec3 surfaceNormal;
  out vec2 uv;
  ` + CAMERA_GLSL + `
  void main() {
    position = point;
    surfaceNormal = normal;
    uv = textureUv;
    gl_Position = vp * vec4(reflectPoint(point), 1.0);
  }`;

  const SURFACE_FRAGMENT = `#version 300 es
  precision highp float;
  in vec3 position;
  in vec3 surfaceNormal;
  in vec2 uv;
  out vec4 pixel;
  uniform vec3 color;
  uniform vec3 sun;
  uniform vec3 lightColor;
  uniform vec3 ambient;
  uniform float roughness;
  uniform float emissive;
  uniform float opacity;
  uniform float fiber;
  uniform int textured;
  uniform sampler2D artwork;
  ` + CAMERA_GLSL + `
  void main() {
    if (mirrored == 1 && position.y < waterHeight) discard;
    vec4 ink = textured == 1 ? texture(artwork, uv) : vec4(0.0);
    vec3 diffuse = mix(color, pow(ink.rgb, vec3(2.2)), ink.a);
    vec3 viewDirection = normalize(reflectPoint(eye) - position);
    vec3 normal = normalize(surfaceNormal);
    if (dot(normal, viewDirection) < 0.0) normal = -normal;
    float diffuseLight = max(0.0, dot(normal, sun));
    float halfLight = max(0.0, dot(normal, normalize(sun + viewDirection)));
    float gloss = pow(halfLight, mix(100.0, 6.0, roughness)) * (1.0 - roughness) * 0.32;
    float grain = fract(sin(dot(floor(uv * vec2(911.0, 733.0)), vec2(12.9898,78.233))) * 43758.5453) - 0.5;
    float detail = 1.0 + grain * fiber * (1.0 - smoothstep(0.003, 0.02, length(fwidth(uv))));
    vec3 lit = diffuse * (ambient + lightColor * diffuseLight) * detail + lightColor * gloss + diffuse * emissive;
    pixel = vec4(mist(lit, distance(eye, reflectPoint(position))), opacity);
  }`;

  const INSTANCE_VERTEX = `#version 300 es
  precision highp float;
  layout(location = 0) in vec3 center;
  layout(location = 1) in vec3 shape;
  layout(location = 2) in vec2 plan;
  uniform int kind;
  uniform float time;
  out vec3 position;
  out float shade;
  ` + CAMERA_GLSL + `
  void main() {
    float motion = sin(time * 5.2 + shape.y);
    vec3 local = kind == 1
      ? vec3(plan.x, abs(plan.x) * motion * 0.72 + plan.y * 0.32, plan.y)
      : vec3(plan.x * cos(motion), plan.y, plan.x * sin(motion));
    float c = cos(shape.z), s = sin(shape.z);
    position = center + shape.x * vec3(c * local.x + s * local.z, local.y, -s * local.x + c * local.z);
    shade = 0.78 + 0.22 * motion * (kind == 1 ? abs(plan.x) : 1.0);
    gl_Position = vp * vec4(reflectPoint(position), 1.0);
  }`;

  const INSTANCE_FRAGMENT = `#version 300 es
  precision highp float;
  in vec3 position;
  in float shade;
  out vec4 pixel;
  uniform vec3 color;
  ` + CAMERA_GLSL + `
  void main() {
    if (mirrored == 1 && position.y < waterHeight) discard;
    pixel = vec4(mist(color * shade, distance(eye, reflectPoint(position))), 1.0);
  }`;

  const ENVIRONMENT_FRAGMENT = `#version 300 es
  precision highp float;
  in vec2 uv;
  out vec4 pixel;
  uniform vec3 right;
  uniform vec3 screenUp;
  uniform vec3 forward;
  uniform vec2 rayScale;
  uniform vec3 top;
  uniform vec3 horizon;
  uniform vec3 sun;
  uniform vec3 lightColor;
  uniform float sunDisk;
  uniform float farPlane;
  uniform vec3 waterColor;
  uniform vec2 texel;
  uniform float roughness;
  uniform float strength;
  uniform vec4 impulse;
  uniform float time;
  uniform int hasWater;
  uniform sampler2D reflection;
  ` + CAMERA_GLSL + `
  vec3 air(vec3 ray) {
    float facing = max(0.0, dot(ray, sun));
    float high = pow(max(0.0, ray.y), 0.52);
    float halo = pow(facing, 11.0) * 0.26;
    float aureole = pow(facing, 82.0) * 0.18;
    float disk = smoothstep(sunDisk - 0.00025, sunDisk + 0.00008, facing) * 1.7;
    return mix(horizon, top, high) + lightColor * (halo + aureole + disk);
  }
  void main() {
    vec2 ndc = uv * 2.0 - 1.0;
    vec3 ray = normalize(forward + right * ndc.x * rayScale.x + screenUp * ndc.y * rayScale.y);
    gl_FragDepth = 1.0;
    vec3 atmosphere = air(ray);
    pixel = vec4(atmosphere, 1.0);
    if (hasWater == 0 || ray.y >= -0.0001) return;
    float hit = (waterHeight - eye.y) / ray.y;
    if (hit <= 0.0) return;
    vec3 point = eye + ray * hit;
    vec4 clip = vp * vec4(point, 1.0);
    if (clip.w <= 0.0 || clip.z > clip.w || clip.z < -clip.w) return;
    gl_FragDepth = 0.5 + 0.5 * clip.z / clip.w;
    vec2 waves = vec2(
      cos(point.x * 2.1 + point.z * 1.6 + time * 1.25),
      sin(point.x * 0.9 - point.z * 3.4 - time * 1.8)
    );
    waves *= roughness / (1.0 + 0.025 * hit);
    vec2 outward = point.xz - impulse.xy;
    float distanceFromContact = length(outward);
    float arrival = distanceFromContact - impulse.z * 1.1;
    float pulse = exp(-arrival * arrival * 28.0 - impulse.z * 1.35) * impulse.w;
    waves += outward / max(distanceFromContact, 0.001) * pulse * sin(arrival * 35.0);
    vec3 normal = normalize(vec3(waves.x * 0.17, 1.0, waves.y * 0.13));
    vec3 bounced = reflect(ray, normal);
    float fresnel = 0.035 + 0.965 * pow(1.0 - max(0.0, dot(-ray, normal)), 5.0);
    vec2 distortion = waves * vec2(0.016, 0.027);
    vec4 reflected = vec4(0.0);
    float total = 0.0;
    for (int i = -4; i <= 4; i++) {
      float offset = float(i);
      float weight = 5.0 - abs(offset);
      vec2 smear = vec2(texel.x * offset * 0.4, texel.y * offset * 2.1) * roughness;
      reflected += weight * texture(reflection, uv + distortion + smear);
      total += weight;
    }
    reflected /= total;
    vec3 mirror = mix(air(bounced), reflected.rgb / max(0.001, reflected.a), reflected.a);
    float ripplePhase = point.z * 7.2 + sin(point.x * 4.7 + time * 0.8);
    float ripples = 0.5 + 0.5 * cos(ripplePhase) * (1.0 - smoothstep(0.6, 2.8, fwidth(ripplePhase)));
    float gleam = pow(max(0.0, dot(bounced, sun)), mix(126.0, 39.0, roughness));
    float surfaceDetail = mix(0.93, 1.08, ripples);
    vec3 result = mix(waterColor * surfaceDetail, mirror, strength * fresnel)
      + lightColor * (gleam * 0.26 + pulse * 0.028);
    float horizonFade = smoothstep(farPlane * 0.48, farPlane * 0.98, clip.w);
    pixel = vec4(mix(mist(result, hit), atmosphere, horizonFade), 1.0);
  }`;

  const BLOOM_FRAGMENT = `#version 300 es
  precision highp float;
  in vec2 uv;
  out vec4 pixel;
  uniform sampler2D source;
  uniform vec2 texel;
  uniform float threshold;
  void main() {
    vec3 sum = vec3(0.0);
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 sampleColor = texture(source, uv + vec2(x,y) * texel * 2.5).rgb;
        float brightness = max(sampleColor.r, max(sampleColor.g, sampleColor.b));
        sum += sampleColor * smoothstep(threshold * 0.67, threshold + 0.13, brightness);
      }
    }
    pixel = vec4(sum / 9.0, 1.0);
  }`;

  const PRESENT_FRAGMENT = `#version 300 es
  precision highp float;
  in vec2 uv;
  out vec4 pixel;
  uniform sampler2D source;
  uniform sampler2D glow;
  uniform highp sampler2D sceneDepth;
  uniform vec2 texel;
  uniform vec2 viewport;
  uniform vec2 clipPlanes;
  uniform vec2 rayScale;
  uniform vec3 eye;
  uniform vec3 forward;
  uniform vec3 right;
  uniform vec3 screenUp;
  uniform mat4 previousVp;
  uniform float bloom;
  uniform float exposure;
  uniform float motionBlur;
  float depthAt(vec2 at) {
    float z = texture(sceneDepth, at).r;
    return clipPlanes.x * clipPlanes.y / max(0.00001, mix(clipPlanes.y, clipPlanes.x, z));
  }
  vec3 motionColor() {
    vec3 color = texture(source, uv).rgb;
    if (motionBlur <= 0.0) return color;
    float depth = depthAt(uv);
    vec2 ndc = uv * 2.0 - 1.0;
    vec3 ray = forward + right * ndc.x * rayScale.x + screenUp * ndc.y * rayScale.y;
    vec4 world = depth >= 0.999 * clipPlanes.y ? vec4(ray, 0.0) : vec4(eye + ray * depth, 1.0);
    vec4 previous = previousVp * world;
    if (previous.w <= 0.0) return color;
    vec2 displacement = (uv - (0.5 + previous.xy / previous.w * 0.5)) * viewport * motionBlur;
    float speed = length(displacement);
    if (speed <= 0.35) return color;
    displacement *= min(1.0, 32.0 / speed) / viewport;
    float weights = 1.0;
    for (int i = -3; i <= 3; i++) {
      if (i == 0) continue;
      vec2 sampleUv = uv + displacement * float(i) / 6.0;
      float distanceDelta = abs(depthAt(sampleUv) - depth);
      float weight = 1.0 - smoothstep(max(0.04, depth * 0.025), max(0.09, depth * 0.08), distanceDelta);
      color += texture(source, sampleUv).rgb * weight;
      weights += weight;
    }
    return color / weights;
  }
  void main() {
    vec3 color = motionColor();
    if (bloom > 0.0) {
      vec3 bright = texture(glow, uv).rgb * 0.28;
      bright += texture(glow, uv + vec2(texel.x,0.0)).rgb * 0.18;
      bright += texture(glow, uv - vec2(texel.x,0.0)).rgb * 0.18;
      bright += texture(glow, uv + vec2(0.0,texel.y)).rgb * 0.18;
      bright += texture(glow, uv - vec2(0.0,texel.y)).rgb * 0.18;
      color += bloom * bright;
    }
    color = max(vec3(0.0), color * exposure);
    vec3 mapped = color / (1.0 + color * 0.45);
    pixel = vec4(pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
  }`;

  function create(canvas, { gl = canvas.getContext('webgl2', { alpha: false, antialias: false }), maxDpr = 1.5 } = {}) {
    if (!gl) throw new Error('Parallax world requires WebGL2');
    const hdr = Boolean(gl.getExtension('EXT_color_buffer_float'));
    const maxSize = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    const programs = [];
    const targets = new Map();
    const sheets = new Map();
    const paths = new Map();
    let activeTextures = 0;
    let instanceCount = 0;
    let cssWidth = 1;
    let cssHeight = 1;
    let ratio = 1;
    let quality = 1;
    let framebufferAllocations = 0;
    let latestCamera = cameraBasis(null, 1);
    let frameSerial = 0;
    let disposed = false;

    function shader(type, source) {
      const handle = gl.createShader(type);
      gl.shaderSource(handle, source);
      gl.compileShader(handle);
      if (gl.getShaderParameter(handle, gl.COMPILE_STATUS)) return handle;
      const message = gl.getShaderInfoLog(handle);
      gl.deleteShader(handle);
      throw new Error('Parallax world shader: ' + message);
    }

    function program(vertex, fragment) {
      const vs = shader(gl.VERTEX_SHADER, vertex);
      let fs;
      let handle;
      try {
        fs = shader(gl.FRAGMENT_SHADER, fragment);
        handle = gl.createProgram();
        gl.attachShader(handle, vs);
        gl.attachShader(handle, fs);
        gl.linkProgram(handle);
        if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(handle));
      } catch (error) {
        if (handle) gl.deleteProgram(handle);
        throw error;
      } finally {
        gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
      }
      programs.push(handle);
      const cache = new Map();
      const loc = name => {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(handle, name));
        return cache.get(name);
      };
      return {
        use: () => gl.useProgram(handle),
        int: (name, value) => gl.uniform1i(loc(name), value),
        float: (name, value) => gl.uniform1f(loc(name), value),
        vec2: (name, value) => gl.uniform2fv(loc(name), value),
        vec3: (name, value) => gl.uniform3fv(loc(name), value),
        vec4: (name, value) => gl.uniform4fv(loc(name), value),
        mat4: (name, value) => gl.uniformMatrix4fv(loc(name), false, value),
        image(name, unit, image) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, image);
          gl.uniform1i(loc(name), unit);
        },
      };
    }

    let surface, environment, instanced, bloomPass, present;
    try {
      surface = program(SURFACE_VERTEX, SURFACE_FRAGMENT);
      environment = program(FULL_VERTEX, ENVIRONMENT_FRAGMENT);
      instanced = program(INSTANCE_VERTEX, INSTANCE_FRAGMENT);
      bloomPass = program(FULL_VERTEX, BLOOM_FRAGMENT);
      present = program(FULL_VERTEX, PRESENT_FRAGMENT);
    } catch (error) {
      programs.forEach(handle => gl.deleteProgram(handle));
      throw error;
    }
    const fullVao = gl.createVertexArray();
    const instanceVao = gl.createVertexArray();
    const instanceBuffer = gl.createBuffer();
    const instanceVertices = gl.createBuffer();
    let instanceData = new Float32Array(0);
    gl.bindVertexArray(instanceVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
    for (let attribute = 0; attribute < 2; attribute += 1) {
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute, 3, gl.FLOAT, false, 24, attribute * 12);
      gl.vertexAttribDivisor(attribute, 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceVertices);
    // Both wings pivot around the origin. The last two triangles form an unarticulated chip.
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      0, 0, -0.48, 0.35, -1, -0.22, 0, 0, -1, -0.22, -0.34, -0.08,
      0, 0, 0.48, 0.35, 1, -0.22, 0, 0, 1, -0.22, 0.34, -0.08,
      -1, -0.6, 0.5, -0.7, 1, 0.4, -1, -0.6, 1, 0.4, -0.5, 0.7,
    ]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);

    function newTexture() {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return texture;
    }

    function target(name, width, height, depth) {
      let entry = targets.get(name);
      if (entry?.width === width && entry.height === height) return entry;
      if (!entry) {
        entry = {
          fbo: gl.createFramebuffer(),
          texture: newTexture(),
          depthBuffer: depth === 'attachment' ? gl.createRenderbuffer() : null,
          depthTexture: depth === 'sampled' ? newTexture() : null,
        };
        framebufferAllocations += 1;
        targets.set(name, entry);
      }
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, hdr ? gl.RGBA16F : gl.RGBA8, width, height, 0, gl.RGBA,
        hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, entry.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, entry.texture, 0);
      if (entry.depthTexture) {
        gl.bindTexture(gl.TEXTURE_2D, entry.depthTexture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, width, height, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, entry.depthTexture, 0);
      }
      if (entry.depthBuffer) {
        gl.bindRenderbuffer(gl.RENDERBUFFER, entry.depthBuffer);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, entry.depthBuffer);
      }
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error('Incomplete parallax world framebuffer: ' + name);
      }
      Object.assign(entry, { width, height });
      return entry;
    }

    function mesh(indexed) {
      const vao = gl.createVertexArray();
      const vertices = gl.createBuffer();
      const indices = indexed ? gl.createBuffer() : null;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
      if (indices) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
      for (const [index, size, offset] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]]) {
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index, size, gl.FLOAT, false, 32, offset);
      }
      gl.bindVertexArray(null);
      return { vao, vertices, indices };
    }

    function deleteMesh(entry) {
      gl.deleteVertexArray(entry.vao);
      gl.deleteBuffer(entry.vertices);
      if (entry.indices) gl.deleteBuffer(entry.indices);
      if (entry.texture) {
        gl.deleteTexture(entry.texture);
        activeTextures -= 1;
      }
    }

    function makeGrid(entry, columns, rows) {
      const pitch = columns + 1;
      const grid = new Uint16Array(columns * rows * 6);
      let offset = 0;
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < columns; x += 1) {
          const a = y * pitch + x;
          const b = a + 1;
          const c = a + pitch;
          grid.set([a, b, c, b, c + 1, c], offset);
          offset += 6;
        }
      }
      gl.bindVertexArray(entry.vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.indices);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grid, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      entry.columns = columns;
      entry.rows = rows;
      entry.data = new Float32Array((columns + 1) * (rows + 1) * 8);
      entry.count = grid.length;
      entry.shape = null;
    }

    function buildSurface(entry, item, frame) {
      const columns = clamp(Math.round(item.resolution?.[0] ?? item.resolution ?? 28), 2, 96);
      const rows = clamp(Math.round(item.resolution?.[1] ?? item.resolution ?? 20), 2, 96);
      if (entry.columns !== columns || entry.rows !== rows) makeGrid(entry, columns, rows);
      if (entry.shape === item.position && item.shapeRevision !== undefined && item.shapeRevision === entry.shapeRevision) return;
      const pitch = columns + 1;
      const data = entry.data;
      for (let y = 0; y <= rows; y += 1) {
        const v = y / rows;
        for (let x = 0; x <= columns; x += 1) {
          const u = x / columns;
          const point = item.position(u, v, frame.time, frame);
          const index = (y * pitch + x) * 8;
          data.set(point, index);
          data[index + 6] = u;
          data[index + 7] = v;
        }
      }
      for (let y = 0; y <= rows; y += 1) {
        for (let x = 0; x <= columns; x += 1) {
          const left = (y * pitch + Math.max(0, x - 1)) * 8;
          const right = (y * pitch + Math.min(columns, x + 1)) * 8;
          const bottom = (Math.max(0, y - 1) * pitch + x) * 8;
          const top = (Math.min(rows, y + 1) * pitch + x) * 8;
          const dx = [data[right] - data[left], data[right + 1] - data[left + 1], data[right + 2] - data[left + 2]];
          const dy = [data[top] - data[bottom], data[top + 1] - data[bottom + 1], data[top + 2] - data[bottom + 2]];
          data.set(normalize(cross(dx, dy)), (y * pitch + x) * 8 + 3);
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.vertices);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      Object.assign(entry, { shape: item.position, shapeRevision: item.shapeRevision });
    }

    // Interpolate on the actual two triangles, so annotations ride the rendered surface.
    function attachment(entry, u, v, lift = 0) {
      const x = clamp(u, 0, 1) * entry.columns;
      const y = clamp(v, 0, 1) * entry.rows;
      const col = Math.min(Math.floor(x), entry.columns - 1);
      const row = Math.min(Math.floor(y), entry.rows - 1);
      const s = x - col;
      const t = y - row;
      const pitch = entry.columns + 1;
      const a = (row * pitch + col) * 8;
      const b = a + 8;
      const c = a + pitch * 8;
      const d = c + 8;
      const data = entry.data;
      const blend = channel => s + t <= 1
        ? data[a + channel] * (1 - s - t) + data[b + channel] * s + data[c + channel] * t
        : data[d + channel] * (s + t - 1) + data[b + channel] * (1 - t) + data[c + channel] * (1 - s);
      const normal = [blend(3), blend(4), blend(5)];
      const point = [blend(0) + lift * normal[0], blend(1) + lift * normal[1], blend(2) + lift * normal[2]];
      return { point, normal };
    }

    function buildPath(entry, item, sheet) {
      const count = item.points.length;
      const data = entry.data?.length === count * 16 ? entry.data : new Float32Array(count * 16);
      const thickness = item.width ?? 0.018;
      for (let i = 0; i < count; i += 1) {
        const [u, v] = item.points[i];
        const { point, normal } = attachment(sheet, u, v, item.lift ?? thickness * 0.52);
        const before = attachment(sheet, ...item.points[Math.max(0, i - 1)]).point;
        const after = attachment(sheet, ...item.points[Math.min(count - 1, i + 1)]).point;
        const across = normalize(cross(normal, subtract(after, before)));
        for (let side = 0; side < 2; side += 1) {
          const sign = side === 0 ? -0.5 : 0.5;
          const offset = (i * 2 + side) * 8;
          data.set(point.map((channel, axis) => channel + across[axis] * thickness * sign), offset);
          data.set(normal, offset + 3);
          data[offset + 6] = u;
          data[offset + 7] = v;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.vertices);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      entry.data = data;
      entry.count = count * 2;
    }

    function paintSurface(entry, item, frame) {
      if (!item.paint) {
        if (entry.texture) {
          gl.deleteTexture(entry.texture);
          entry.texture = null;
          entry.paintCanvas = null;
          entry.painter = null;
          activeTextures -= 1;
        }
        return;
      }
      const width = clamp(Math.round(item.textureSize?.[0] ?? item.textureSize ?? 768), 2, maxSize);
      const height = clamp(Math.round(item.textureSize?.[1] ?? item.textureSize ?? 512), 2, maxSize);
      if (entry.texture && !item.livePaint && entry.revision === item.revision
          && entry.painter === item.paint && entry.paintCanvas.width === width && entry.paintCanvas.height === height) return;
      const raster = entry.paintCanvas ?? document.createElement('canvas');
      if (raster.width !== width) raster.width = width;
      if (raster.height !== height) raster.height = height;
      const ctx = raster.getContext('2d');
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      try {
        item.paint(ctx, width, height, frame);
      } finally {
        ctx.restore();
      }
      if (!entry.texture) {
        entry.texture = newTexture();
        activeTextures += 1;
      }
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      const previousFlip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, raster);
      } finally {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, previousFlip);
      }
      Object.assign(entry, { paintCanvas: raster, revision: item.revision, painter: item.paint });
    }

    function store(cache, item, indexed) {
      if (typeof item.id !== 'string' || item.id.length === 0) throw new Error('Every parallax world object needs a stable id');
      if (!cache.has(item.id)) cache.set(item.id, mesh(indexed));
      const entry = cache.get(item.id);
      entry.frame = frameSerial;
      entry.item = item;
      return entry;
    }

    function evict(cache) {
      for (const [id, entry] of cache) {
        if (entry.frame === frameSerial) continue;
        deleteMesh(entry);
        cache.delete(id);
      }
    }

    function settings(frame, camera) {
      const sky = frame.sky ?? {};
      return {
        camera,
        sun: normalize(sky.sun ?? [-0.45, 0.33, -0.83]),
        light: linearColor(sky.light, [1.18, 0.9, 0.68]),
        ambient: linearColor(sky.ambient, [0.36, 0.37, 0.4]),
        top: linearColor(sky.top, [0.035, 0.075, 0.16]),
        horizon: linearColor(sky.horizon, [0.37, 0.22, 0.17]),
        fog: linearColor(sky.fog ?? sky.horizon, [0.37, 0.22, 0.17]),
        fogDensity: Math.max(0, sky.fogDensity ?? 0.018),
        sunDisk: Math.cos(clamp(sky.sunRadius ?? 1.0, 0.2, 8) * Math.PI / 180),
        waterHeight: frame.water?.height ?? 0,
      };
    }

    function cameraUniforms(pass, look, mirrored) {
      pass.mat4('vp', look.camera.viewProjection);
      pass.vec3('eye', look.camera.eye);
      pass.vec3('fog', look.fog);
      pass.float('fogDensity', look.fogDensity);
      pass.float('waterHeight', look.waterHeight);
      pass.int('mirrored', mirrored ? 1 : 0);
    }

    function useTarget(buffer) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer.fbo);
      gl.viewport(0, 0, buffer.width, buffer.height);
    }

    function drawEnvironment(frame, look, reflection, sceneTexture) {
      const water = frame.water;
      const camera = look.camera;
      environment.use();
      cameraUniforms(environment, look, false);
      environment.vec3('right', camera.right);
      environment.vec3('screenUp', camera.screenUp);
      environment.vec3('forward', camera.forward);
      environment.vec2('rayScale', [camera.aspect / camera.focal, 1 / camera.focal]);
      environment.vec3('sun', look.sun);
      environment.vec3('lightColor', look.light);
      environment.vec3('top', look.top);
      environment.vec3('horizon', look.horizon);
      environment.float('sunDisk', look.sunDisk);
      environment.float('farPlane', camera.far);
      environment.vec3('waterColor', linearColor(water?.color, [0.032, 0.061, 0.076]));
      environment.float('roughness', clamp(water?.roughness ?? 0.4, 0, 1));
      environment.float('strength', clamp(water?.strength ?? 0.93, 0, 1));
      const impulse = water?.impulse;
      environment.vec4('impulse', impulse && impulse.age >= 0
        ? [impulse.center[0], impulse.center[1], impulse.age, impulse.strength ?? 1] : [0, 0, 0, 0]);
      environment.float('time', frame.time);
      environment.int('hasWater', reflection ? 1 : 0);
      environment.vec2('texel', reflection ? [1 / reflection.width, 1 / reflection.height] : [1, 1]);
      environment.image('reflection', 0, reflection?.texture ?? sceneTexture);
      gl.bindVertexArray(fullVao);
      gl.depthFunc(gl.ALWAYS);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthFunc(gl.LEQUAL);
    }

    function drawSurfaces(look, mirrored, blank) {
      surface.use();
      cameraUniforms(surface, look, mirrored);
      surface.vec3('sun', look.sun);
      surface.vec3('lightColor', look.light);
      surface.vec3('ambient', look.ambient);
      for (const group of [sheets, paths]) {
        for (const entry of group.values()) {
          const item = entry.item;
          if (item.reflect === false && mirrored) continue;
          const isSheet = Boolean(entry.indices);
          const opacity = clamp(item.opacity ?? 1, 0, 1);
          if (opacity === 0) continue;
          if (opacity < 1) {
            gl.enable(gl.BLEND);
            gl.depthMask(false);
          }
          surface.vec3('color', linearColor(item.color, isSheet ? [0.64, 0.62, 0.54] : [0.86, 0.08, 0.035]));
          surface.float('roughness', clamp(item.roughness ?? (isSheet ? 0.76 : 0.5), 0, 1));
          surface.float('emissive', Math.max(0, item.emissive ?? 0));
          surface.float('opacity', opacity);
          surface.float('fiber', item.fiber ?? (isSheet ? 0.11 : 0));
          surface.int('textured', entry.texture ? 1 : 0);
          surface.image('artwork', 0, entry.texture ?? blank);
          gl.bindVertexArray(entry.vao);
          if (isSheet) gl.drawElements(gl.TRIANGLES, entry.count, gl.UNSIGNED_SHORT, 0);
          else gl.drawArrays(gl.TRIANGLE_STRIP, 0, entry.count);
          if (opacity < 1) {
            gl.depthMask(true);
            gl.disable(gl.BLEND);
          }
        }
      }
    }

    function collectInstances(frame, objects, camera) {
      const batches = [];
      instanceCount = 0;
      for (const batch of frame.instances ?? []) {
        const items = batch.items.slice(0, 4096 - instanceCount);
        const positions = items.map((item, index) => batch.trajectory?.(item, frame.time, index, frame) ?? item.position);
        if (items.length === 0) continue;
        const first = positions[0];
        objects[batch.id] = { position: onScreen(first, camera, cssWidth, cssHeight), world: first, count: items.length };
        batches.push({ batch, items, positions, offset: instanceCount });
        instanceCount += items.length;
      }
      const required = instanceCount * 6;
      if (instanceData.length < required) instanceData = new Float32Array(required);
      for (const { items, positions, offset } of batches) {
        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          const start = (offset + i) * 6;
          instanceData.set(positions[i], start);
          instanceData[start + 3] = item.size ?? 0.08;
          instanceData[start + 4] = item.phase ?? i * 2.399963;
          instanceData[start + 5] = item.heading ?? 0;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
      if (required) gl.bufferData(gl.ARRAY_BUFFER, instanceData.subarray(0, required), gl.DYNAMIC_DRAW);
      return batches;
    }

    function drawInstances(batches, frame, look, mirrored) {
      if (!batches.length) return;
      instanced.use();
      cameraUniforms(instanced, look, mirrored);
      instanced.float('time', frame.time);
      gl.bindVertexArray(instanceVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
      for (const { batch, items, offset } of batches) {
        if (batch.reflect === false && mirrored) continue;
        const wing = batch.kind === 'wing';
        instanced.int('kind', wing ? 1 : 0);
        instanced.vec3('color', linearColor(batch.color, [0.026, 0.041, 0.06]));
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, offset * 24);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, offset * 24 + 12);
        gl.drawArraysInstanced(gl.TRIANGLES, wing ? 0 : 12, wing ? 12 : 6, items.length);
      }
    }

    const blank = newTexture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));

    function render(options = {}) {
      if (disposed) throw new Error('Cannot render a disposed parallax world');
      const frame = { time: 0, ...options };
      const output = frame.target ? {
        fbo: frame.target.fbo ?? frame.target.fb,
        width: frame.target.width ?? frame.target.w,
        height: frame.target.height ?? frame.target.h,
      } : { fbo: null, width: canvas.width, height: canvas.height };
      const width = Math.max(2, Math.min(maxSize, Math.round(output.width * quality)));
      const height = Math.max(2, Math.min(maxSize, Math.round(output.height * quality)));
      const camera = cameraBasis(frame.camera, output.width / output.height);
      latestCamera = camera;
      const look = settings(frame, camera);
      const objects = Object.create(null);
      const ids = new Set();
      for (const list of [frame.sheets, frame.paths, frame.anchors, frame.instances]) {
        for (const item of list ?? []) {
          if (typeof item.id !== 'string' || item.id.length === 0 || ids.has(item.id)) {
            throw new Error('Parallax world object ids must be non-empty and unique: ' + item.id);
          }
          ids.add(item.id);
        }
      }
      frameSerial += 1;
      for (const item of frame.sheets ?? []) {
        const entry = store(sheets, item, true);
        buildSurface(entry, item, frame);
        paintSurface(entry, item, frame);
        const world = attachment(entry, 0.5, 0.5).point;
        const points = [[0, 1], [1, 1], [1, 0], [0, 0]].map(([u, v]) => attachment(entry, u, v).point);
        const corners = points.map(point => onScreen(point, camera, cssWidth, cssHeight));
        objects[item.id] = { world, position: onScreen(world, camera, cssWidth, cssHeight), corners, worldCorners: points };
      }
      evict(sheets);
      for (const item of frame.paths ?? []) {
        const sheet = sheets.get(item.sheet);
        if (!sheet || item.points.length < 2) continue;
        buildPath(store(paths, item, false), item, sheet);
        const world = attachment(sheet, ...item.points[Math.floor(item.points.length / 2)]).point;
        objects[item.id] = { world, position: onScreen(world, camera, cssWidth, cssHeight) };
      }
      evict(paths);
      for (const item of frame.anchors ?? []) {
        const sheet = sheets.get(item.sheet);
        if (!sheet) continue;
        const { point, normal } = attachment(sheet, item.uv[0], item.uv[1], item.lift);
        objects[item.id] = { world: point, normal, position: onScreen(point, camera, cssWidth, cssHeight) };
      }
      const batches = collectInstances(frame, objects, camera);
      const scene = target('scene', width, height, 'sampled');
      const reflection = frame.water ? target('reflection', Math.max(2, width >> 1), Math.max(2, height >> 1), 'attachment') : null;
      const bloomAmount = Math.max(0, frame.bloom ?? 0.22);
      const glow = bloomAmount ? target('bloom', Math.max(2, width >> 2), Math.max(2, height >> 2), false) : null;

      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.colorMask(true, true, true, true);
      gl.depthMask(true);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthRange(0, 1);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (reflection) {
        useTarget(reflection);
        gl.clearDepth(1);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        drawSurfaces(look, true, blank);
        drawInstances(batches, frame, look, true);
      }
      useTarget(scene);
      drawEnvironment(frame, look, reflection, blank);
      drawSurfaces(look, false, blank);
      drawInstances(batches, frame, look, false);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(fullVao);
      if (glow) {
        useTarget(glow);
        bloomPass.use();
        bloomPass.image('source', 0, scene.texture);
        bloomPass.vec2('texel', [1 / width, 1 / height]);
        bloomPass.float('threshold', frame.bloomThreshold ?? (hdr ? 0.75 : 0.62));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      useTarget(output);
      present.use();
      present.image('source', 0, scene.texture);
      present.image('glow', 1, glow?.texture ?? blank);
      present.image('sceneDepth', 2, scene.depthTexture);
      present.vec2('texel', glow ? [1.4 / glow.width, 1.4 / glow.height] : [1, 1]);
      present.float('bloom', bloomAmount);
      present.float('exposure', Math.max(0, frame.exposure ?? 1));
      const motionBlur = frame.previousCamera ? clamp(frame.motionBlur ?? 0, 0, 1) : 0;
      present.float('motionBlur', motionBlur);
      if (motionBlur) {
        present.vec2('viewport', [width, height]);
        present.vec2('clipPlanes', [camera.near, camera.far]);
        present.vec2('rayScale', [camera.aspect / camera.focal, 1 / camera.focal]);
        present.vec3('eye', camera.eye);
        present.vec3('forward', camera.forward);
        present.vec3('right', camera.right);
        present.vec3('screenUp', camera.screenUp);
        present.mat4('previousVp', cameraBasis(frame.previousCamera, camera.aspect).viewProjection);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0);
      return {
        objects,
        reflection: reflection ? {
          width: reflection.width,
          height: reflection.height,
          ids: [...sheets.values(), ...paths.values()].filter(entry => entry.item.reflect !== false && entry.item.opacity !== 0)
            .map(entry => entry.item.id).concat(batches.filter(({ batch }) => batch.reflect !== false).map(({ batch }) => batch.id)),
        } : null,
      };
    }

    function resize(width = canvas.clientWidth || canvas.width, height = canvas.clientHeight || canvas.height, dpr = 1) {
      if (disposed) throw new Error('Cannot resize a disposed parallax world');
      cssWidth = Math.max(1, width);
      cssHeight = Math.max(1, height);
      ratio = Math.min(maxDpr, dpr, maxSize / cssWidth, maxSize / cssHeight);
      const pixelsWide = Math.max(2, Math.round(cssWidth * ratio));
      const pixelsHigh = Math.max(2, Math.round(cssHeight * ratio));
      if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
      if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
    }

    function stats() {
      let targetPixels = 0;
      for (const { width, height } of targets.values()) targetPixels += width * height;
      return {
        hdr, quality, ratio, disposed, framebuffers: targets.size, framebufferAllocations, targetPixels,
        textures: targets.size + Number(targets.has('scene')) + activeTextures + Number(!disposed),
        meshCount: sheets.size + paths.size, instances: instanceCount,
      };
    }

    function destroy() {
      if (disposed) return;
      disposed = true;
      for (const entry of targets.values()) {
        gl.deleteFramebuffer(entry.fbo);
        gl.deleteTexture(entry.texture);
        if (entry.depthBuffer) gl.deleteRenderbuffer(entry.depthBuffer);
        if (entry.depthTexture) gl.deleteTexture(entry.depthTexture);
      }
      for (const entry of sheets.values()) deleteMesh(entry);
      for (const entry of paths.values()) deleteMesh(entry);
      targets.clear();
      sheets.clear();
      paths.clear();
      instanceCount = 0;
      instanceData = new Float32Array(0);
      gl.deleteTexture(blank);
      gl.deleteBuffer(instanceBuffer);
      gl.deleteBuffer(instanceVertices);
      gl.deleteVertexArray(instanceVao);
      gl.deleteVertexArray(fullVao);
      programs.forEach(handle => gl.deleteProgram(handle));
    }

    resize();
    return {
      gl, render, resize, stats, destroy,
      setQuality(scale) { quality = clamp(scale, 0.5, 1); },
      project(point, camera) {
        return onScreen(point, camera ? cameraBasis(camera, cssWidth / cssHeight) : latestCamera, cssWidth, cssHeight);
      },
    };
  }

  window.ParallaxWorldV5 = { create };
})();
