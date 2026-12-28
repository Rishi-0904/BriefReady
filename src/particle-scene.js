// Stable seeds keep the sculpture consistent between renders and devices.
export function createParticleSeeds(count) {
  const seeds = new Float32Array(count * 4);
  let state = 0x43a9b21d;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < seeds.length; i++) seeds[i] = random();
  return seeds;
}

export const vertexShader = `
precision highp float;
attribute vec4 aSeed;
uniform float uTime;
uniform float uAspect;
uniform float uScale;
uniform float uStage;
uniform float uPixelRatio;
uniform vec2 uCenter;
uniform vec2 uPointer;
uniform vec4 uSplats[6];
varying vec3 vColor;
varying float vAlpha;
const float TAU = 6.28318530718;

mat2 turn(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

void main() {
  float u = aSeed.x * TAU;
  float v = aSeed.y * TAU;
  // Some points follow fine strands across the surface of the ribbon.
  if (aSeed.z < 0.30) {
    v = (floor(aSeed.y * 80.0) + 0.18 * aSeed.w) * TAU / 80.0;
  }
  float twist = 1.5 * u + 0.42 * sin(3.0 * u + uStage * 0.4);
  float major = 0.67 + 0.085 * sin(3.0 * u + uTime * 0.19 + uStage * 0.4);
  float tube = 0.23 + 0.035 * sin(2.0 * u + 0.8);
  float ribbon = cos(v) * tube;
  float thickness = sin(v) * tube * 0.38;
  float sparkle = step(0.968, aSeed.z);
  float radial = ribbon * cos(twist) - thickness * sin(twist);
  float depth = ribbon * sin(twist) + thickness * cos(twist);
  vec3 p = vec3((major + radial) * cos(u), (major + radial) * sin(u),
    depth + 0.26 * sin(2.0 * u + uStage * 0.3) + 0.08 * sin(3.0 * u));
  p.xz = turn(-0.48 + sin(uTime * 0.12) * 0.17 + uPointer.x * 0.12) * p.xz;
  p.yz = turn(0.72 + sin(uTime * 0.15) * 0.12 + uPointer.y * 0.10) * p.yz;
  p.xy = turn(-0.27 + sin(uTime * 0.10) * 0.08 + uStage * 0.035) * p.xy;
  float perspective = 1.0 / (1.0 - p.z * 0.22);
  vec2 clip = p.xy * uScale * perspective;
  clip.x /= uAspect;
  if (sparkle > 0.5) {
    // Reserve a few points as drifting glitter spread across the whole hero.
    clip = vec2(
      (aSeed.x * 2.0 - 1.0) * 0.96 * uAspect,
      (aSeed.y * 2.0 - 1.0) * 0.94
    );
    clip += vec2(
      sin(uTime * 0.34 + aSeed.w * 6.283) * 0.012,
      cos(uTime * 0.29 + aSeed.x * 6.283) * 0.012
    );
  }
  clip += uCenter;

  // Short-lived, localized swirls follow the pointer and decay into the form.
  for (int i = 0; i < 6; i++) {
    vec4 splat = uSplats[i];
    vec2 delta = clip - splat.xy;
    vec2 metric = delta * vec2(uAspect, 1.0);
    float influence = exp(-dot(metric, metric) * 28.0) * splat.w;
    vec2 swirl = vec2(-metric.y, metric.x) * 0.95 + metric * 0.35;
    swirl.x /= uAspect;
    clip += swirl * influence;
  }
  gl_Position = vec4(clip, 0.0, 1.0);
  float light = clamp(0.52 + p.z * 0.32 + 0.22 * sin(u * 5.0 + v * 2.0), 0.16, 1.0);
  float twinkle = 0.18 + 0.82 * pow(
    0.5 + 0.5 * sin(uTime * (1.5 + aSeed.w * 2.2) + u * 7.0 + v * 3.0),
    5.0
  );
  float glitter = sparkle * twinkle;
  vColor = mix(vec3(0.72, 0.76, 0.86), vec3(0.86, 0.70, 1.0), glitter);
  vAlpha = light * (0.42 + aSeed.w * 0.42) + glitter * 0.82;
  gl_PointSize = (0.85 + aSeed.w * 1.35 + glitter * 2.1) * uPixelRatio;
}
`;

export const fragmentShader = `
precision mediump float;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - vec2(0.5));
  float edge = 1.0 - smoothstep(0.12, 0.5, r);
  gl_FragColor = vec4(vColor, vAlpha * edge);
}
`;
