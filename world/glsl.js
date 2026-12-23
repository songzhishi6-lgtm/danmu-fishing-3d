// 水世界共用的着色器片段：水纹光斑、水体颜色与雾、山湖背景取样
export const WATER_Y = 1.95; // 真实水面高度（与 fish-stage 共用）

export const WATER_GLSL = `
#ifndef WORLD_WATER
#define WORLD_WATER
#define WY ${WATER_Y.toFixed(3)}
uniform float uWT, uOX; // uOX：镜头现在停在大地图的哪里（横向，米）
uniform sampler2D tCaus;
uniform vec4 uCaus;   // 当前帧, 下一帧, 混合, 强度
uniform vec3 uSunW;   // 水下光线方向（指向光源，已折射）
uniform vec3 uDeep, uMid, uShal, uGlow, uAbs;
float causCell(vec2 uv, float f, vec2 gx, vec2 gy) {
  vec2 p = fract(uv) * (254. / 256.) + 1. / 256.;
  vec2 q = vec2((mod(f, 6.) + p.x) / 6., 1. - (floor(f / 6.) + 1. - p.y) / 4.);
  float v = textureGrad(tCaus, q, gx, gy).r; return v * v * 6.;
}
// 水面波纹把阳光聚成的光网（离线光线追踪得到的 24 帧循环），平均值为 1
float caustic(vec3 p) {
  p.x += uOX;
  vec2 uv = (p.xz + uSunW.xz / uSunW.y * (WY - p.y)) / 1.6;
  vec2 gx = dFdx(uv) / vec2(6., 4.), gy = dFdy(uv) / vec2(6., 4.);
  return mix(causCell(uv, uCaus.x, gx, gy), causCell(uv, uCaus.y, gx, gy), uCaus.z);
}
// 朝某个方向望过去，无穷远处水体的颜色
vec3 waterFar(vec3 rd) {
  vec3 c = mix(uDeep, uMid, smoothstep(-.60, .05, rd.y));
  c = mix(c, uShal, smoothstep(-.02, .60, rd.y));
  return c + uGlow * pow(max(dot(rd, normalize(uSunW)), 0.), 3.);
}
float waterLen(float d) { return d * d / (d + 2.6); }
vec3 waterFog(vec3 c, vec3 rd, float d) {
  vec3 T = exp(-uAbs * waterLen(d));
  return c * T + waterFar(rd) * (1. - T);
}
#endif
`;

export const LAKE_GLSL = `
uniform sampler2D tLake;
uniform vec3 uSun;      // 空气中的太阳方向
uniform vec3 uSunC;     // 太阳颜色
uniform vec3 uTint;     // 海洋 / 淡水的整体色调
const float TH = .48773, TV0 = -.020947, TV1 = .661886;
// 山湖实景图：按视线方向取样；图外的天空用解析渐变接上
vec3 lake(vec3 d, float lod) {
  float iz = 1. / max(-d.z, .06);
  vec2 t = d.xy * iz;
  vec2 uv = vec2(t.x / (2. * TH) + .5, clamp((t.y - TV0) / (TV1 - TV0), .0150, .992));
  uv.x = 1. - abs(1. - mod(uv.x, 2.));
  vec3 c = textureLod(tLake, uv, lod).rgb * 1.6;
  vec3 zen = mix(vec3(.30, .43, .62), vec3(.13, .23, .43), smoothstep(.45, 1., d.y));
  zen += uSunC * .05 * pow(max(dot(d, uSun), 0.), 6.);
  float o = max(smoothstep(.50, .78, t.y), smoothstep(.9, 1.6, abs(t.x)) * smoothstep(.02, .2, d.y));
  return mix(c, zen, o) * uTint;
}
`;

export const NOISE_GLSL = `
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm2(vec2 p) { return vn(p) * .5 + vn(p * 2.03 + 7.1) * .27 + vn(p * 4.1 + 3.3) * .15 + vn(p * 8.3 + 1.7) * .08; }
`;

export const QUAD_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
