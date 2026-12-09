(() => {
  'use strict';

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const mix = (start, end, amount) => start + (end - start) * amount;
  function ease(start, end, value) {
    const x = clamp((value - start) / (end - start), 0, 1);
    return x * x * (3 - 2 * x);
  }

  function mount(author) {
    const stage = document.querySelector('[data-parallax-stage]');
    const worldCanvas = stage.querySelector('[data-parallax-world]');
    const spatialCanvas = stage.querySelector('[data-parallax-spatial]');
    const overlay = stage.querySelector('[data-parallax-overlay]');
    const contract = JSON.parse(document.getElementById('parallax-contract').textContent);
    const duration = contract.duration;
    const navigation = [...new Set([0, ...(author.chapters || []), duration])]
      .filter(at => Number.isFinite(at) && at >= 0 && at <= duration).sort((a, b) => a - b);
    const events = [...(author.events || [])].sort((a, b) => a.at - b.at);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const listeners = new AbortController();
    const signal = listeners.signal;
    const pointer = { x: 0, y: 0 };
    const pointerTarget = { x: 0, y: 0 };
    const frameTimes = [];
    const qualityLevels = [1.5, 1, .8];
    let quality = 0;
    let lowPerformanceFrames = 0;
    let world;
    let spatial;
    let frameRequest;
    let time = 0;
    let ambientTime = 0;
    let holding = true;
    let destination = null;
    let resumeTarget;
    let playing = false;
    let direction = 1;
    let previousFrame;
    let renderResult = {};
    let forcedSize;
    let viewport = { width: 0, height: 0, dpr: 1 };
    let audio;

    function setSize() {
      const bounds = stage.getBoundingClientRect();
      const [width, height, baseDpr] = forcedSize || [bounds.width, bounds.height, devicePixelRatio || 1];
      const dpr = Math.min(baseDpr, qualityLevels[quality]);
      viewport = { width, height, dpr };
      world?.resize(width, height, dpr);
      world?.setQuality([1, .8, .6][quality]);
      spatial?.resize(width, height, dpr);
      spatial?.setQuality([1, .8, .6][quality]);
    }

    function snapshot() {
      const intervals = [...frameTimes].sort((a, b) => a - b);
      const p95Ms = intervals[Math.floor((intervals.length - 1) * .95)] ?? null;
      const worldStats = world?.stats();
      const spatialStats = spatial?.stats();
      const resources = {
        liveTargets: (worldStats?.framebuffers ?? 0) + (spatialStats?.liveTargets ?? 0),
        peakTargets: Math.max(worldStats?.framebuffers ?? 0, 0) + (spatialStats?.peakTargets ?? 0),
        targetBytes: (worldStats?.targetPixels ?? 0) * (worldStats?.hdr ? 12 : 8) + (spatialStats?.targetBytes ?? 0),
        allocations: (worldStats?.framebufferAllocations ?? 0) + (spatialStats?.allocations ?? 0),
        releases: Math.max(0, (worldStats?.framebufferAllocations ?? 0) - (worldStats?.framebuffers ?? 0))
          + (spatialStats?.releases ?? 0)
      };
      return {
        version: 5, time, duration, ambientTime, holding, playing, direction, viewport: { ...viewport },
        pointer: { ...pointer }, quality, perf: { frames: intervals.length, p95Ms },
        ...renderResult, resources, worldStats, spatialStats, audio: audio.metrics()
      };
    }

    function draw(now = performance.now(), delta = 0, previous = time, deterministic = false) {
      const amount = 1 - Math.exp(-12 * delta);
      pointer.x = mix(pointer.x, pointerTarget.x, amount);
      pointer.y = mix(pointer.y, pointerTarget.y, amount);
      renderResult = author.frame({
        time, previous, ambientTime, holding, direction, duration, width: viewport.width, height: viewport.height,
        pointer, overlay, world, spatial, audio, playing, reducedMotion: motion.matches,
        deterministic, frameTime: now
      }) || {};
      const crossed = playing && direction > 0 && !deterministic
        ? events.filter(event => previous < event.at && time >= event.at) : [];
      audio.frame({
        time, frameTime: now, direction, paused: (!playing && !holding) || deterministic,
        speed: playing ? renderResult.speed ?? 0 : 0, silent: renderResult.silent ?? false,
        scoreSilent: renderResult.scoreSilent ?? false,
        events: [...crossed, ...(playing && !deterministic ? (renderResult.events || []) : [])]
      });
    }

    function tick(now) {
      const interval = previousFrame == null ? 0 : now - previousFrame;
      previousFrame = now;
      const before = time;
      if ((playing || holding) && !document.hidden) ambientTime += interval / 1000;
      if (playing && interval) {
        frameTimes.push(interval);
        if (frameTimes.length > 180) frameTimes.shift();
        lowPerformanceFrames = interval > 22 ? lowPerformanceFrames + 1 : Math.max(0, lowPerformanceFrames - 1);
        if (lowPerformanceFrames >= 24 && quality + 1 < qualityLevels.length) {
          quality++;
          lowPerformanceFrames = 0;
          setSize();
        }
        const end = destination ?? (direction > 0 ? duration : 0);
        time = direction > 0 ? Math.min(end, time + interval / 1000) : Math.max(end, time - interval / 1000);
        if (direction > 0 && events.length) {
          const cadence = clamp(interval, 8, 34);
          const lead = audio.preparationLeadMs();
          for (const event of events) {
            const until = (event.at - time) * 1000;
            if (until <= 0 || until > lead || event.at > end) continue;
            audio.prepare(event, { time: event.at, visualAt: now + Math.ceil(until / cadence) * cadence });
          }
        }
      }
      if (playing || (holding && !motion.matches && !document.hidden) ||
          Math.abs(pointerTarget.x - pointer.x) + Math.abs(pointerTarget.y - pointer.y) > .001) {
        draw(now, Math.min(interval / 1000, .1), before);
      }
      if (playing && time === (destination ?? (direction > 0 ? duration : 0))) {
        playing = false;
        holding = true;
        destination = null;
        direction = 1;
        draw(now);
      }
      frameRequest = requestAnimationFrame(tick);
    }

    function seek(seconds) {
      if (!Number.isFinite(seconds)) throw new TypeError('Seek time must be finite.');
      playing = false;
      holding = false;
      destination = null;
      resumeTarget = undefined;
      time = clamp(seconds, 0, duration);
      ambientTime = time;
      pointer.x = pointer.y = pointerTarget.x = pointerTarget.y = 0;
      audio.reset();
      draw(performance.now(), 0, time, true);
      return snapshot();
    }

    function play({ from, direction: rate = 1 } = {}) {
      direction = rate < 0 ? -1 : 1;
      if (from != null) seek(from);
      else if (direction > 0 && time >= duration) seek(0);
      else if (direction < 0 && time <= 0) seek(duration);
      previousFrame = null;
      holding = false;
      destination = null;
      resumeTarget = undefined;
      playing = true;
    }

    function pause() {
      if (playing) resumeTarget = { direction, destination };
      playing = false;
      holding = false;
      audio.frame({ time, direction, paused: true });
    }

    function step(forward = true) {
      const rate = forward ? 1 : -1;
      if (playing && destination !== null && direction === rate) return;
      const next = forward ? navigation.find(at => at > time + .000001)
        : navigation.findLast(at => at < time - .000001);
      if (next === undefined) return;
      if (rate !== direction || rate < 0) audio.reset();
      play({ direction: rate });
      destination = next;
    }

    function resize(width, height, dpr) {
      forcedSize = Number.isFinite(width) && Number.isFinite(height) ? [width, height, dpr ?? 1] : null;
      setSize();
      draw(performance.now(), 0, time, !playing);
      return snapshot();
    }

    function destroy() {
      listeners.abort();
      cancelAnimationFrame(frameRequest);
      author.destroy?.();
      world?.destroy();
      spatial?.destroy();
      audio?.destroy();
    }

    function setDocument(editor, initialValue, onCommit) {
      editor.value = initialValue;
      let composing = false;
      let value = initialValue;
      const commit = () => {
        if (value === editor.value) return;
        value = editor.value;
        onCommit(value);
        if (!playing) draw();
      };
      editor.addEventListener('compositionstart', () => { composing = true; }, { signal });
      editor.addEventListener('compositionend', () => { composing = false; commit(); }, { signal });
      editor.addEventListener('input', event => {
        if (!composing && !event.isComposing) commit();
      }, { signal });
    }

    try {
      if (author.world) {
        world = ParallaxWorldV5.create(worldCanvas, typeof author.world === 'object' ? author.world : {});
        worldCanvas.hidden = false;
      }
      if (author.spatial) {
        spatial = ParallaxSpatialV5.create(spatialCanvas, typeof author.spatial === 'object' ? author.spatial : {});
        spatialCanvas.hidden = false;
      }
      audio = ParallaxAudioV5.create();
      if (author.score) audio.setScene(author.score);
      author.setup?.({ stage, overlay, audio, world, spatial, setDocument, seek, play, pause, step });
      if (author.title) document.title = author.title;

      addEventListener('resize', () => resize(), { signal });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) pause();
        previousFrame = null;
      }, { signal });
      stage.addEventListener('pointermove', event => {
        if (motion.matches) return;
        pointerTarget.x = clamp(event.clientX / viewport.width * 2 - 1, -1, 1);
        pointerTarget.y = clamp(event.clientY / viewport.height * 2 - 1, -1, 1);
      }, { passive: true, signal });
      stage.addEventListener('pointerleave', () => {
        pointerTarget.x = 0;
        pointerTarget.y = 0;
      }, { signal });
      for (const canvas of [worldCanvas, spatialCanvas]) {
        canvas.addEventListener('webglcontextlost', () => {
          pause();
          cancelAnimationFrame(frameRequest);
          stage.querySelector('[data-parallax-error]').hidden = false;
        }, { signal });
      }
      addEventListener('pointerdown', event => audio.unlock(event), { passive: true, capture: true, signal });
      const interactive = 'button, a, input, textarea, select, [contenteditable], [data-interactive], [role="button"], [role="slider"]';
      let press;
      stage.addEventListener('pointerdown', event => {
        press = event.isPrimary && event.button === 0 && !event.target.closest(interactive)
          ? { x: event.clientX, y: event.clientY, at: performance.now() } : null;
      }, { signal });
      stage.addEventListener('pointercancel', () => { press = null; }, { signal });
      stage.addEventListener('click', event => {
        const start = press;
        press = null;
        if (!start || event.defaultPrevented || event.target.closest(interactive) || performance.now() - start.at > 650 ||
            Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9 || getSelection()?.toString()) return;
        step(true);
      }, { signal });
      addEventListener('keydown', event => {
        if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229 ||
            event.ctrlKey || event.metaKey || event.altKey ||
            event.target.closest?.(interactive)) return;
        const key = event.key.toLowerCase();
        if (![' ', 'arrowleft', 'arrowright', 'home', 'end', 'm', 'a', 'p'].includes(key)) return;
        event.preventDefault();
        audio.unlock(event);
        if (key === ' ' || key === 'arrowright') step(true);
        if (key === 'arrowleft') step(false);
        if (key === 'a') play();
        if (key === 'p') {
          if (playing || holding) pause();
          else if (resumeTarget) {
            const saved = resumeTarget;
            play({ direction: saved.direction });
            destination = saved.destination;
          } else holding = true;
        }
        if (key === 'home' || key === 'end') {
          seek(key === 'home' ? 0 : duration);
          holding = true;
        }
        if (key === 'm') audio.setMuted();
      }, { signal });

      setSize();
      draw(performance.now(), 0, 0, true);
      window.__deck = { duration, chapters: navigation.slice(), test: { seek, play, pause, step, resize, snapshot }, audio, destroy };
      window.ready = true;
      frameRequest = requestAnimationFrame(tick);
      if (author.autoplay && !motion.matches) play();
      return window.__deck;
    } catch (error) {
      destroy();
      stage.querySelector('[data-parallax-error]').hidden = false;
      throw error;
    }
  }

  window.ParallaxV5 = Object.freeze({ mount, clamp, mix, ease });
})();
