/* The instrument models are adapted from parallax-slides v4 and cinema-slides. */
(() => {
  'use strict';

  const TAU = 2 * Math.PI;
  const MAX_VOICES = 36;
  const MAX_EVENTS = 96;
  // Web Audio's DynamicsCompressorNode has a fixed 6 ms pre-delay.
  const COMPRESSOR_DELAY = .006;
  const MIN_PREPARATION_MS = 85;
  const MAX_PREPARATION_MS = 1000;
  const noteOffsets = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const eventSounds = {
    select: ['key', .29],
    layerCross: ['chime', .18],
    contact: ['slam', .19],
    detach: ['tear', .22]
  };
  const profiles = {
    key: [.07, 1460, 2, 'highpass'],
    tear: [.38, 1590, .76, 'bandpass'],
    fold: [.33, 610, 2.8, 'bandpass'],
    wash: [.55, 1250, .9, 'lowpass'],
    flap: [.115, 1170, 2.5, 'bandpass'],
    slam: [.21, 525, 1.1, 'lowpass']
  };
  const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
  const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
  const random = () => 2 * Math.random() - 1;
  const midiHz = n => 440 * 2 ** ((n - 69) / 12);

  function noteToFreq(note) {
    if (typeof note === 'number') {
      if (!Number.isFinite(note) || note < 0) return 220;
      return note <= 127 ? midiHz(note) : note;
    }
    const text = String(note).trim();
    if (/^\d+(?:\.\d+)?\s*Hz$/i.test(text)) return Math.max(1, parseFloat(text));
    const match = /^([A-G])([#b♯♭]?)(-?\d+)$/i.exec(text);
    if (!match) return 220;
    const accidental = match[2] === '#' || match[2] === '♯' ? 1 : match[2] ? -1 : 0;
    return midiHz((Number(match[3]) + 1) * 12 + noteOffsets[match[1].toUpperCase()] + accidental);
  }

  function create({ volume = .7 } = {}) {
    const level = clamp(finite(volume, .7));
    const voices = new Map();
    const timers = new Set();
    const transitionSounds = new Map();
    const prepared = new Map();
    const eventLog = new Map();
    let context, master, analyser, meter, eventAnalyser, eventMeter, scoreBus, scoreAnalyser, scoreMeter;
    let scoreWet, eventWet, scoreHall, eventHall, impulse;
    let airSource, airFilter, airGain, motionFilter;
    let muted = false, blocked = false, scoreSilenced = false, destroyed = false;
    let score = null, scoreStart = Infinity, sceneDelay = 0, entered = false, phrases = [];
    let phraseTime, route = 'direct', lastTime, lastFrame;
    let motionPhase = 0, motionStep = 0, motionCount = 0, motionSpeed = 0, motionFilterHz = 620;

    function isAudible() {
      return context?.state === 'running' && !muted && !blocked && !document.hidden;
    }

    function isScoreAudible() {
      return isAudible() && !scoreSilenced;
    }

    function ramp(param, value, seconds) {
      const now = context.currentTime;
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
      else {
        const current = param.value;
        param.cancelScheduledValues(now);
        param.setValueAtTime(current, now);
      }
      param.linearRampToValueAtTime(value, now + seconds);
    }

    function replaceHall(previous, destination) {
      previous?.disconnect();
      const hall = context.createConvolver();
      hall.buffer = impulse;
      hall.connect(destination);
      return hall;
    }

    function replaceScoreHall() {
      if (scoreHall) airGain.disconnect(scoreHall);
      scoreHall = replaceHall(scoreHall, scoreWet);
      airGain.connect(scoreHall);
    }

    function makeNoise(seconds, makeSample) {
      const sr = context.sampleRate;
      const buffer = context.createBuffer(2, Math.floor(sr * seconds), sr);
      for (let channel = 0; channel < 2; channel++) {
        const samples = buffer.getChannelData(channel);
        const sample = makeSample();
        for (let i = 0; i < samples.length; i++) samples[i] = sample(i / sr);
      }
      return buffer;
    }

    function init() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      context = new Audio({ latencyHint: 'interactive' });
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -17;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = .003;
      compressor.release.value = .17;
      master = context.createGain();
      master.gain.value = muted || blocked ? 0 : level;
      analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      meter = new Float32Array(analyser.fftSize);
      master.connect(compressor).connect(analyser).connect(context.destination);
      eventAnalyser = context.createAnalyser();
      eventAnalyser.fftSize = 512;
      eventMeter = new Float32Array(eventAnalyser.fftSize);
      eventAnalyser.connect(master);
      scoreBus = context.createGain();
      scoreBus.gain.value = scoreSilenced ? 0 : 1;
      scoreAnalyser = context.createAnalyser();
      scoreAnalyser.fftSize = 512;
      scoreMeter = new Float32Array(scoreAnalyser.fftSize);
      scoreBus.connect(scoreAnalyser).connect(master);
      scoreWet = context.createGain();
      scoreWet.gain.value = .23;
      scoreWet.connect(scoreBus);
      eventWet = context.createGain();
      eventWet.gain.value = .23;
      eventWet.connect(master);
      motionFilter = context.createBiquadFilter();
      motionFilter.type = 'lowpass';
      motionFilter.frequency.value = motionFilterHz;
      motionFilter.connect(scoreBus);
      airFilter = context.createBiquadFilter();
      airFilter.type = 'bandpass';
      airGain = context.createGain();
      airGain.gain.value = 0;
      airFilter.connect(airGain).connect(scoreBus);
      impulse = makeNoise(1.8, () => t => .42 * random() * Math.min(1, t / .012) * Math.exp(-t / .36));
      replaceScoreHall();
      eventHall = replaceHall(eventHall, eventWet);
      const airBuffer = makeNoise(3.8, () => {
        let slow = 0, mid = 0;
        return () => {
          const sample = random();
          slow = slow * .994 + sample * .025;
          mid = mid * .96 + sample * .035;
          return .32 * (slow + mid);
        };
      });
      const crossfade = 512;
      const end = airBuffer.length - crossfade;
      for (let channel = 0; channel < 2; channel++) {
        const samples = airBuffer.getChannelData(channel);
        for (let i = 0; i < crossfade; i++) {
          const weight = i / crossfade;
          samples[i] = samples[end + i] * (1 - weight) + samples[i] * weight;
        }
      }
      airSource = context.createBufferSource();
      airSource.buffer = airBuffer;
      airSource.loop = true;
      airSource.loopEnd = end / context.sampleRate;
      airSource.connect(airFilter);
      airSource.start();
      return true;
    }

    function unlock(event) {
      if (!event?.isTrusted || destroyed) return false;
      if (!context && !init()) return false;
      if (context.state === 'running') return true;
      context.resume().then(() => {
        if (isScoreAudible() && !Number.isFinite(scoreStart)) armScore(sceneDelay);
      }, () => {});
      return true;
    }

    function ambience({ air = 0, airFreq = 260, airQ = .9 } = {}) {
      if (!context) return;
      const now = context.currentTime;
      airGain.gain.setTargetAtTime(clamp(finite(air, 0), 0, .5), now, .2);
      airFilter.frequency.setTargetAtTime(clamp(finite(airFreq, 260), 80, 3200), now, .22);
      airFilter.Q.setTargetAtTime(clamp(finite(airQ, .9), .4, 4), now, .22);
    }

    function schedule(ms, fn) {
      if (!isScoreAudible()) return null;
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (isScoreAudible()) fn();
      }, Math.max(0, finite(ms, 0)));
      timers.add(timer);
      return timer;
    }

    function cancelPendingScore() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      phrases = [];
      entered = false;
      scoreStart = Infinity;
      if (!context) return;
      const now = context.currentTime;
      for (const voice of voices.values()) {
        if (voice.route === 'phrase' && voice.when > now) voice.stop(now);
      }
    }

    function armScore(delayMs = 0) {
      ambience(score || {});
      if (!score) return;
      scoreStart = context.currentTime + Math.max(.012, delayMs / 1000);
      const beat = 60 / clamp(finite(score.bpm, 72), 36, 180);
      phrases = (score.phrases || []).map(spec => ({
        spec, step: 0,
        next: scoreStart + Math.max(0, finite(spec.offset, 0)) * beat,
        every: Math.max(.12, finite(spec.everyBeats, 1) * beat)
      }));
    }

    function setScene(newScore = {}, { delayMs = 0 } = {}) {
      // Cancel unsounded phrases while previously played voices retain their release.
      cancelPendingScore();
      score = newScore;
      sceneDelay = Math.max(0, finite(delayMs, 0));
      motionPhase = 0;
      motionStep = motionCount = 0;
      if (isScoreAudible()) armScore(sceneDelay);
    }

    function advanceScore() {
      if (!score) return;
      const now = context.currentTime;
      if (!Number.isFinite(scoreStart)) armScore(sceneDelay);
      if (!entered && scoreStart <= now) {
        entered = true;
        score.onEnter?.(schedule, now);
      }
      for (const phrase of phrases) {
        if (phrase.next < now - .075) {
          const skipped = Math.ceil((now - phrase.next) / phrase.every);
          phrase.next += skipped * phrase.every;
          phrase.step += skipped;
        }
        if (phrase.next > now + .045) continue;
        phraseTime = Math.max(now + .003, phrase.next);
        route = 'phrase';
        try {
          phrase.spec.play(phrase.step++, phraseTime);
        } finally {
          phraseTime = undefined;
          route = 'direct';
        }
        phrase.next += phrase.every;
      }
    }

    function startVoice(source, { gain = 1, pan = 0, send = .32, filter, freq, q = 1, when } = {}, extra = []) {
      const now = context.currentTime;
      const start = Math.max(now, finite(when, phraseTime ?? now));
      const amp = context.createGain();
      amp.gain.value = clamp(finite(gain, 0), 0, 1);
      const connections = [source, ...extra, amp];
      connections.at(-2).connect(amp);
      let output = amp;
      if (filter) {
        const tone = context.createBiquadFilter();
        tone.type = filter;
        tone.Q.value = q;
        tone.frequency.value = freq;
        output.connect(tone);
        output = tone;
        connections.push(tone);
      }
      if (context.createStereoPanner) {
        const stereo = context.createStereoPanner();
        stereo.pan.value = clamp(finite(pan, 0), -.9, .9);
        output.connect(stereo);
        output = stereo;
        connections.push(stereo);
      }
      output.connect(route === 'motion' ? motionFilter : route === 'event' ? eventAnalyser : scoreBus);
      if (send > 0 && route !== 'motion') {
        const room = context.createGain();
        room.gain.value = send;
        output.connect(room).connect(route === 'event' ? eventHall : scoreHall);
        connections.push(room);
      }
      const voice = {
        when: start, route,
        stop(at) {
          if (!voices.has(source)) return;
          source.stop(at);
          source.onended = null;
          voices.delete(source);
          for (const node of connections) node.disconnect();
        }
      };
      source.onended = () => {
        voices.delete(source);
        for (const node of connections) node.disconnect();
      };
      voices.set(source, voice);
      source.start(start);
      return voice;
    }

    function bufferVoice(seconds, sample, options = {}) {
      const isEvent = route === 'event';
      if (!(isEvent ? isAudible() : isScoreAudible()) || voices.size >= MAX_VOICES - (isEvent ? 0 : 6)) return null;
      const sr = context.sampleRate;
      const buffer = context.createBuffer(1, Math.max(2, Math.ceil(seconds * sr)), sr);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        samples[i] = sample(i / sr, i, sr) * Math.min(1, (samples.length - i - 1) / (sr * .018));
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      return startVoice(source, options);
    }

    function piano(note = 'D4', { vel = .55, dur = 2.6, pan = 0, when } = {}) {
      const velocity = clamp(vel, .05, 1);
      const frequency = clamp(noteToFreq(note), 20, 7400);
      const w = TAU * frequency;
      return bufferVoice(clamp(dur, .2, 5), t => {
        const hit = random() * Math.max(0, 1 - t / .014) * .075;
        const tone = Math.sin(w * t) * Math.exp(-1.55 * t)
          + .44 * velocity * Math.sin(w * 2.001 * t) * Math.exp(-2.8 * t)
          + .19 * velocity * Math.sin(w * 3.004 * t) * Math.exp(-4.5 * t)
          + .07 * velocity * Math.sin(w * 4.009 * t) * Math.exp(-7.2 * t);
        return tone * Math.min(1, t / .007) + hit;
      }, { gain: .24 * velocity, pan, when, send: .46, filter: 'lowpass', freq: clamp(frequency * (2.6 + velocity * 3.4), 600, 6500) });
    }

    function bass(note = 'D2', { dur = 3.2, gain = .17, pan = 0, when } = {}) {
      const f = clamp(noteToFreq(note), 16, 2500), seconds = clamp(dur, .25, 5.5);
      let phase = 0;
      return bufferVoice(seconds, (t, i, sr) => {
        phase += TAU * f * (1 + .0033 * Math.sin(TAU * 4.2 * t)) / sr;
        const bow = Math.min(1, t / .19) * Math.exp(-Math.max(0, t - .19) / (seconds * .58));
        return (Math.sin(phase) + .39 * Math.sin(2 * phase) + .15 * Math.sin(3 * phase)) * bow;
      }, { gain, pan, when, send: .36, filter: 'lowpass', freq: clamp(f * 4.8, 220, 1200) });
    }

    function strings(notes = ['D3', 'A3', 'F#4'], { atk = 1.1, hold = 1.2, rel = 2.2, gain = .034, brightness = 3.2, when } = {}) {
      if (!isScoreAudible()) return;
      const start = Math.max(context.currentTime, finite(when, phraseTime ?? context.currentTime));
      const attack = clamp(atk, .012, 12), sustain = clamp(hold, 0, 12), release = clamp(rel, .025, 8);
      const total = attack + sustain + release;
      notes.slice(0, 8).forEach((note, i) => {
        if (voices.size >= MAX_VOICES - 6) return;
        const f = clamp(noteToFreq(note), 24, 5000);
        const source = context.createOscillator();
        source.type = 'triangle';
        source.frequency.value = f * (i % 2 ? 1.0022 : .9978);
        const tone = context.createBiquadFilter();
        tone.type = 'lowpass';
        tone.frequency.setValueAtTime(f * 1.4, start);
        tone.frequency.exponentialRampToValueAtTime(clamp(f * brightness, 200, 6500), start + attack);
        tone.frequency.exponentialRampToValueAtTime(f * 1.2, start + total);
        const envelope = context.createGain();
        envelope.gain.setValueAtTime(.0001, start);
        envelope.gain.linearRampToValueAtTime(1, start + attack);
        envelope.gain.setValueAtTime(.9, start + attack + sustain);
        envelope.gain.exponentialRampToValueAtTime(.0001, start + total);
        source.connect(tone).connect(envelope);
        const pan = (i - (notes.length - 1) * .5) * .26;
        const voice = startVoice(source, { gain, pan, send: .52, when: start }, [tone, envelope]);
        source.stop(voice.when + total + .025);
      });
    }

    function pluck(note = 'D4', { gain = .17, pan = 0, decay = 1.65, bright = .72, when } = {}) {
      if (!isScoreAudible()) return null;
      const length = Math.max(8, Math.round(context.sampleRate / clamp(noteToFreq(note), 35, 2800)));
      const ring = Float32Array.from({ length }, random);
      const drop = .995 - (1 - clamp(bright)) * .019;
      const seconds = clamp(decay, .12, 4);
      let last = 0;
      return bufferVoice(seconds, (t, i) => {
        const idx = i % length, value = ring[idx], next = .5 * (value + last) * drop;
        last = value;
        ring[idx] = next;
        return next * Math.min(1, t / .005) * Math.exp(-t / (seconds * .75));
      }, { gain, pan, when, send: .43 });
    }

    function marimba(note = 'E4', { gain = .13, pan = 0, when } = {}) {
      const w = TAU * clamp(noteToFreq(note), 20, 7400);
      return bufferVoice(.76, t => Math.min(1, t / .004) * (Math.sin(w * t) * Math.exp(-7.4 * t)
        + .26 * Math.sin(w * 3.98 * t) * Math.exp(-24 * t)), { gain, pan, when, send: .30 });
    }

    function boom(gain = .22, when, pan = 0) {
      let phase = 0;
      return bufferVoice(1.65, (t, i, sr) => {
        phase += TAU * (91 * Math.exp(-3.5 * t) + 33) / sr;
        return Math.sin(phase) * Math.min(1, t / .008) * Math.exp(-2.7 * t);
      }, { gain, pan, when, send: .42 });
    }

    function foley(type, { gain = .11, pan = 0, pitch = 1, dur, when } = {}) {
      const p = clamp(finite(pitch, 1), .45, 2.5);
      if (type === 'chime') {
        return bufferVoice(.8, t => Math.min(1, t / .002) * (Math.sin(TAU * 523.25 * p * t) * Math.exp(-4 * t)
          + .32 * Math.sin(TAU * 1048 * p * t) * Math.exp(-7 * t)), { gain, pan, when, send: .32 });
      }
      const [duration, f, q, filter] = Object.hasOwn(profiles, type) ? profiles[type] : profiles.fold;
      const seconds = clamp(finite(dur, duration), .05, 2);
      let phase = 0, sub = 0;
      return bufferVoice(seconds, (t, i, sr) => {
        const sample = random(), u = t / seconds, attack = Math.min(1, t / .002);
        phase += TAU * (190 + 410 * u) * p / sr;
        if (type === 'wash') return sample * Math.sin(Math.PI * u) ** 2 * (.7 + .3 * Math.cos(phase));
        if (type === 'tear') return sample * attack * (1 - u) ** 1.65 * (.48 + .52 * Math.abs(Math.sin(TAU * (49 + 38 * u) * t)));
        if (type === 'fold') return sample * attack * Math.sin(Math.PI * u) ** 1.5 * (.55 + .45 * Math.sin(phase));
        if (type === 'slam') {
          sub += TAU * (35 + 64 * Math.exp(-u * 4)) * p / sr;
          return attack * (.62 * Math.sin(sub) * Math.exp(-u * 6) + .38 * sample * Math.exp(-u * 18));
        }
        return attack * (sample + .33 * Math.sin(TAU * f * p * t)) * Math.exp(-u * 7.5);
      }, { gain, pan, when, filter, freq: f * p, q, send: type === 'key' ? .09 : .24 });
    }

    function registerTransitionSound(name, fn) {
      if (typeof fn !== 'function') throw new TypeError('Expected a transition sound function');
      transitionSounds.set(name, fn);
    }

    function transition(name, dur, reverse = false) {
      const pan = reverse ? .23 : -.23;
      const cues = [];
      const schedule = (ms, fn) => cues.push({ at: clamp(ms / (1000 * dur)), fn });
      const cue = (at, sound, opts) => cues.push({ at: clamp(at), fn: () => foley(sound, { pan, ...opts }) });
      transitionSounds.get(name)?.({ dur, reverse, pan, schedule, cue, foley });
      return cues.map(item => ({ ...item, at: reverse ? 1 - item.at : item.at })).sort((a, b) => a.at - b.at);
    }

    function outputClock() {
      const now = performance.now();
      const timestamp = context.getOutputTimestamp?.();
      if (timestamp?.performanceTime > 0 && timestamp.contextTime > 0) {
        return { contextTime: timestamp.contextTime, performanceTime: timestamp.performanceTime, source: 'getOutputTimestamp' };
      }
      const latency = finite(context.baseLatency, 0) + finite(context.outputLatency, 0);
      return { contextTime: context.currentTime, performanceTime: now + latency * 1000, source: 'latency-estimate' };
    }

    function preparationLeadMs() {
      if (context?.state !== 'running') return MIN_PREPARATION_MS;
      const clock = outputClock();
      const pending = (context.currentTime - clock.contextTime + COMPRESSOR_DELAY) * 1000;
      const queuedMs = clock.performanceTime + pending - performance.now();
      return clamp(queuedMs + 34, MIN_PREPARATION_MS, MAX_PREPARATION_MS);
    }

    function soundEvent(event, time, targetAt, clock) {
      const [sound, gain] = eventSounds[event.type];
      const when = clock.contextTime + (targetAt - clock.performanceTime) / 1000 - COMPRESSOR_DELAY;
      route = 'event';
      let voice;
      try {
        voice = foley(event.sound || sound, {
          gain: gain * (.42 + .58 * clamp(finite(event.strength, 1))),
          when, pan: event.pan, pitch: event.pitch
        });
      } finally {
        route = 'direct';
      }
      if (!voice) return null;
      return {
        voice,
        data: {
          id: event.id, type: event.type, time, targetAt,
          scheduledAt: performance.now(), startContextTime: voice.when,
          estimatedOutputAt: clock.performanceTime + (voice.when + COMPRESSOR_DELAY - clock.contextTime) * 1000,
          timingSource: clock.source
        }
      };
    }

    function knownEvent(event) {
      return event && typeof event.id === 'string' && Object.hasOwn(eventSounds, event.type);
    }

    function prepare(event, { time, visualAt }) {
      if (!knownEvent(event) || !isAudible() || eventLog.has(event.id) || prepared.has(event.id) || prepared.size >= 6) return false;
      const now = performance.now();
      if (!Number.isFinite(visualAt) || visualAt < now || visualAt > now + MAX_PREPARATION_MS) return false;
      const pending = soundEvent(event, time, visualAt, outputClock());
      if (!pending) return false;
      prepared.set(event.id, pending);
      return true;
    }

    function playEvents(events, time, frameTime) {
      for (const event of events) {
        if (!knownEvent(event) || eventLog.has(event.id)) continue;
        const pending = prepared.get(event.id) || soundEvent(event, time, frameTime, outputClock());
        prepared.delete(event.id);
        if (eventLog.size >= MAX_EVENTS) eventLog.delete(eventLog.keys().next().value);
        if (!pending) {
          eventLog.set(event.id, { id: event.id, type: event.type, time, visualAt: frameTime, status: 'voice-limit' });
          continue;
        }
        const { data } = pending;
        eventLog.set(event.id, {
          ...data, time, visualAt: frameTime, status: 'scheduled',
          scheduledErrorMs: data.scheduledAt - frameTime, errorMs: data.estimatedOutputAt - frameTime
        });
      }
    }

    function advanceMotion(speed, elapsed) {
      motionSpeed += (clamp(finite(speed, 0)) - motionSpeed) * (1 - Math.exp(-elapsed * 10));
      const filterHz = 620 + 4200 * motionSpeed;
      if (Math.abs(filterHz - motionFilterHz) > 2) {
        motionFilterHz = filterHz;
        motionFilter.frequency.setTargetAtTime(filterHz, context.currentTime, .025);
      }
      const motion = score?.motion;
      if (!motion?.notes?.length || context.currentTime < scoreStart) return;
      motionPhase += elapsed * motionSpeed * (1.2 + 5.8 * motionSpeed);
      if (motionPhase < 1) return;
      motionPhase %= 1;
      const note = motion.notes[motionStep++ % motion.notes.length];
      if (note == null) return;
      const gain = clamp(finite(motion.strength, .18), 0, .45) * (.65 + .35 * motionSpeed);
      const pan = Math.sin(motionStep * 1.8) * .27;
      route = 'motion';
      try {
        let voice;
        if (motion.voice === 'marimba') voice = marimba(note, { gain, pan });
        else if (motion.voice === 'piano') voice = piano(note, { vel: gain * 3, pan, dur: .9 });
        else voice = pluck(note, { gain, pan, decay: .38, bright: .52 + .48 * motionSpeed });
        if (voice) motionCount++;
      } finally {
        route = 'direct';
      }
    }

    function clearScoreVoices() {
      cancelPendingScore();
      motionPhase = motionStep = motionCount = motionSpeed = 0;
      if (!context) return;
      for (const voice of voices.values()) {
        if (voice.route !== 'event') voice.stop(context.currentTime);
      }
      replaceScoreHall();
      motionFilterHz = 620;
      motionFilter.frequency.setTargetAtTime(motionFilterHz, context.currentTime, .02);
      ambience();
    }

    function setScoreSilenced(value) {
      scoreSilenced = value;
      if (scoreBus) ramp(scoreBus.gain, value ? 0 : 1, .006);
      if (value) clearScoreVoices();
      else if (isScoreAudible()) armScore(sceneDelay);
    }

    function reset({ clearEvents = true } = {}) {
      clearScoreVoices();
      prepared.clear();
      if (clearEvents) eventLog.clear();
      lastTime = lastFrame = undefined;
      sceneDelay = 0;
      if (!context || destroyed) return;
      for (const voice of voices.values()) voice.stop(context.currentTime);
      eventHall = replaceHall(eventHall, eventWet);
      if (isScoreAudible()) armScore();
    }

    function frame({
      time, frameTime = performance.now(), speed = 0, direction = 1, paused = false,
      silent = false, scoreSilent = false, events = []
    } = {}) {
      if (destroyed) return;
      const quiet = Boolean(paused || silent || direction < 0 || document.hidden);
      if (quiet !== blocked) {
        blocked = quiet;
        scoreSilenced = Boolean(scoreSilent);
        if (context) ramp(master.gain, muted || blocked ? 0 : level, .006);
        if (scoreBus) ramp(scoreBus.gain, scoreSilenced ? 0 : 1, .006);
        reset({ clearEvents: false });
      } else if (Boolean(scoreSilent) !== scoreSilenced) {
        setScoreSilenced(Boolean(scoreSilent));
      }
      const dt = lastFrame === undefined ? 0 : (frameTime - lastFrame) / 1000;
      if (Number.isFinite(time) && Number.isFinite(lastTime) && (time < lastTime || time - lastTime > Math.max(.23, dt * 2.8))) {
        reset({ clearEvents: false });
      }
      lastFrame = frameTime;
      lastTime = time;
      if (!isAudible()) return;
      for (const [id, pending] of prepared) {
        if (pending.data.targetAt + 60 >= frameTime || events.some(event => event?.id === id)) continue;
        pending.voice.stop(context.currentTime);
        prepared.delete(id);
      }
      playEvents(events, time, frameTime);
      if (!scoreSilenced) {
        advanceScore();
        advanceMotion(speed, clamp(dt, 0, .05));
      }
    }

    function setMuted(value = !muted) {
      if (Boolean(value) === muted) return muted;
      muted = Boolean(value);
      if (context) ramp(master.gain, muted || blocked ? 0 : level, .008);
      reset({ clearEvents: false });
      return muted;
    }

    function measure(node, samples) {
      if (!node || context.state !== 'running') return { rms: 0, peak: 0 };
      node.getFloatTimeDomainData(samples);
      let rms = 0, peak = 0;
      for (const sample of samples) {
        rms += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
      }
      return { rms: Math.sqrt(rms / samples.length), peak };
    }

    function metrics() {
      return {
        ...measure(analyser, meter), foley: measure(eventAnalyser, eventMeter),
        score: measure(scoreAnalyser, scoreMeter), scoreSilent: scoreSilenced,
        muted, state: context?.state || 'locked',
        hasPhraseScore: Boolean(score?.phrases?.length),
        activeVoices: voices.size, events: Array.from(eventLog.values(), event => ({ ...event })),
        motion: { speed: motionSpeed, filterHz: motionFilterHz, notes: motionCount }
      };
    }

    function destroy() {
      if (destroyed) return;
      blocked = true;
      reset();
      destroyed = true;
      if (!context) return;
      airSource.stop();
      context.close().catch(() => {});
    }

    return {
      unlock, frame, prepare, preparationLeadMs, setScene, reset, setMuted, metrics, destroy, ambience, schedule,
      noteToFreq, piano, bass, strings, swells: strings, pluck, marimba, boom, foley,
      registerTransitionSound, transition,
      get muted() { return muted; }
    };
  }

  window.ParallaxAudioV5 = { create };
})();
