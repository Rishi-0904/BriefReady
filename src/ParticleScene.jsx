import { useEffect, useMemo, useRef, useState } from 'react';
import { createParticleSeeds, fragmentShader, vertexShader } from './particle-scene.js';

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to create shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    throw new Error('Unable to compile shader');
  }
  return shader;
}

function createProgram(gl) {
  const shaders = [];
  const program = gl.createProgram();
  if (!program) throw new Error('Unable to create program');
  try {
    shaders.push(compileShader(gl, gl.VERTEX_SHADER, vertexShader));
    shaders.push(compileShader(gl, gl.FRAGMENT_SHADER, fragmentShader));
    shaders.forEach((shader) => gl.attachShader(program, shader));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Unable to link program');
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    shaders.forEach((shader) => gl.deleteShader(shader));
  }
}

// A lightweight line illustration remains available when WebGL is unavailable.
function fallbackLine(index) {
  const v = (index / 54) * Math.PI * 2;
  const points = [];
  const rotate = (a, b, angle) => [Math.cos(angle) * a + Math.sin(angle) * b, -Math.sin(angle) * a + Math.cos(angle) * b];
  for (let j = 0; j <= 180; j++) {
    const u = (j / 180) * Math.PI * 2;
    const twist = 1.5 * u + 0.42 * Math.sin(3 * u);
    const tube = 0.23 + 0.035 * Math.sin(2 * u + 0.8);
    const ribbon = Math.cos(v) * tube;
    const thickness = Math.sin(v) * tube * 0.38;
    const radial = ribbon * Math.cos(twist) - thickness * Math.sin(twist);
    const depth = ribbon * Math.sin(twist) + thickness * Math.cos(twist);
    const radius = 0.67 + 0.085 * Math.sin(3 * u) + radial;
    let x = radius * Math.cos(u);
    let y = radius * Math.sin(u);
    let z = depth + 0.26 * Math.sin(2 * u) + 0.08 * Math.sin(3 * u);
    [x, z] = rotate(x, z, -0.48);
    [y, z] = rotate(y, z, 0.72);
    [x, y] = rotate(x, y, -0.27);
    const perspective = 1 / (1 - z * 0.22);
    x = 250 + 205 * x * perspective;
    y = 250 - 205 * y * perspective;
    points.push(`${j ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return points.join(' ');
}

export default function ParticleScene({ stage, paused }) {
  const canvasRef = useRef(null);
  const settings = useRef({ stage, paused });
  const invalidate = useRef(null);
  const [available, setAvailable] = useState(true);
  const fallbackLines = useMemo(() => available ? [] : Array.from({ length: 54 }, (_, index) => fallbackLine(index)), [available]);
  settings.current = { stage, paused };

  useEffect(() => { invalidate.current?.(); }, [stage, paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas.parentElement;
    let gl;
    let program;
    let buffer;
    let frame = 0;
    let visible = true;
    let lost = false;
    let lastTime = 0;
    let time = 0;
    let currentStage = settings.current.stage;
    let aspect = 1;
    let ratio = 1;
    let width = 1;
    let height = 1;
    let nextSplat = 0;
    let lastSplat = 0;
    const pointer = [0, 0];
    const target = [0, 0];
    const splats = Array.from({ length: 6 }, () => ({ x: 0, y: 0, at: -Infinity }));
    const packedSplats = new Float32Array(24);
    const locations = {};
    let count = 0;

    function schedule() {
      if (!frame && visible && !document.hidden && !lost) frame = requestAnimationFrame(draw);
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      ratio = Math.min(window.devicePixelRatio || 1, width < 760 ? 1.5 : 1.75);
      aspect = width / height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      schedule();
    }

    function draw(now) {
      frame = 0;
      if (lost || !visible || document.hidden) return;
      const isPaused = settings.current.paused;
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0;
      lastTime = now;
      if (!isPaused) time += dt;
      const ease = isPaused ? 1 : 1 - Math.exp(-dt * 5);
      currentStage += (settings.current.stage - currentStage) * ease;
      pointer[0] += (target[0] - pointer[0]) * ease;
      pointer[1] += (target[1] - pointer[1]) * ease;
      splats.forEach((splat, index) => {
        const offset = index * 4;
        packedSplats[offset] = splat.x;
        packedSplats[offset + 1] = splat.y;
        packedSplats[offset + 2] = 0;
        packedSplats[offset + 3] = isPaused ? 0 : Math.exp(-Math.max(0, now - splat.at) / 340);
      });
      const scale = Math.min(1.15, aspect);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(locations.time, time);
      gl.uniform1f(locations.aspect, aspect);
      gl.uniform1f(locations.scale, scale);
      gl.uniform1f(locations.stage, currentStage);
      gl.uniform1f(locations.ratio, ratio);
      gl.uniform2f(locations.center, 0, 0);
      gl.uniform2f(locations.pointer, pointer[0], pointer[1]);
      gl.uniform4fv(locations.splats, packedSplats);
      gl.drawArrays(gl.POINTS, 0, count);
      if (!isPaused) schedule();
    }

    function move(event) {
      if (settings.current.paused || event.pointerType === 'touch') return;
      const rect = canvas.getBoundingClientRect();
      if (event.clientY < rect.top || event.clientY > rect.bottom) return;
      const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const y = 1 - ((event.clientY - rect.top) / rect.height) * 2;
      target[0] = x;
      target[1] = y;
      const now = performance.now();
      if (now - lastSplat > 24) {
        splats[nextSplat] = { x, y, at: now };
        nextSplat = (nextSplat + 1) % splats.length;
        lastSplat = now;
      }
    }

    function leave() { target[0] = 0; target[1] = 0; }
    function visibility() {
      lastTime = 0;
      if (document.hidden && frame) { cancelAnimationFrame(frame); frame = 0; }
      else schedule();
    }
    function contextLost(event) {
      event.preventDefault();
      lost = true;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      setAvailable(false);
    }

    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
      if (!gl) throw new Error('WebGL unavailable');
      program = createProgram(gl);
      buffer = gl.createBuffer();
      if (!buffer) throw new Error('Unable to create buffer');
      count = window.innerWidth <= 760 ? 23000 : 58000;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, createParticleSeeds(count), gl.STATIC_DRAW);
      const seed = gl.getAttribLocation(program, 'aSeed');
      gl.enableVertexAttribArray(seed);
      gl.vertexAttribPointer(seed, 4, gl.FLOAT, false, 0, 0);
      for (const [key, name] of Object.entries({
        time: 'uTime', aspect: 'uAspect', scale: 'uScale', stage: 'uStage',
        ratio: 'uPixelRatio', center: 'uCenter', pointer: 'uPointer', splats: 'uSplats[0]',
      })) locations[key] = gl.getUniformLocation(program, name);
      gl.clearColor(0, 0, 0, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      resize();
    } catch {
      setAvailable(false);
      if (gl && buffer) gl.deleteBuffer(buffer);
      if (gl && program) gl.deleteProgram(program);
      return;
    }

    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(canvas);
    const intersection = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      lastTime = 0;
      if (!visible && frame) { cancelAnimationFrame(frame); frame = 0; }
      else schedule();
    }) : null;
    intersection?.observe(host);
    invalidate.current = schedule;
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerleave', leave);
    canvas.addEventListener('webglcontextlost', contextLost);
    document.addEventListener('visibilitychange', visibility);
    if (!resizeObserver) window.addEventListener('resize', resize);
    return () => {
      invalidate.current = null;
      if (frame) cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      intersection?.disconnect();
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('webglcontextlost', contextLost);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('resize', resize);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, []);

  return <>
    <canvas className="particle-canvas" ref={canvasRef} aria-hidden="true" />
    {!available && <div className={`particle-fallback ${paused ? 'is-paused' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 500 500">
        {fallbackLines.map((d, index) => <path key={index} d={d} />)}
        {Array.from({ length: 48 }, (_, index) => {
          const x = 22 + ((index * 149) % 456);
          const y = 18 + ((index * 293 + index * index * 7) % 464);
          return [x, y, index];
        }).map(([cx, cy, index]) =>
          <circle key={`sparkle-${index}`} className="fallback-glitter" cx={cx} cy={cy} r={index % 3 === 0 ? 2.1 : 1.4} style={{ animationDelay: `${index * -0.43}s` }} />)}
      </svg>
    </div>}
  </>;
}
