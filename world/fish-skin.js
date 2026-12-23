/**
 * 鱼的皮肤：在 fish-kit 的照片材质上再加一层真鱼才有的东西（fish-kit 本身不改）
 * - 鳞片有高低：从照片的明暗里算出每一片鳞的起伏，光从侧面来就能看到一片压着一片
 * - 银鳞会变色：同一片鳞，换个角度看就从银白变到淡青、淡紫
 * - 鱼鳍是半透明的薄膜：鳍条挡光，中间的膜透光，迎着光的时候会亮起来
 * - 眼睛是湿的：有一点天光的倒影，眼圈往里沉
 * 每条鱼只多取两三次贴图，离得远时自动变平，不闪。
 */
export const FISH_KEY = 'photo-fish'; // fish-kit 照片材质的名字

const HEAD = /* glsl */`
uniform float uLen, uSnout;
float fLumOf(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
float fLum, fSat, fLow, fRelief; bool fFin, fEye, fSkin;`;

// 定色以后：压住照片里拍白的地方，顺便算出亮度、饱和度、鳞片的高低
const COLOR = /* glsl */`
fFin = vPart > .5 && vPart < 5.5; fEye = vPart > 5.5 && vPart < 6.5; fSkin = !fFin && !fEye;
fLum = fLumOf(diffuseColor.rgb); { float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); fSat = (mx - mn) / max(mx, .03); }
fLow = fLumOf(texture2D(map, vMapUv, 3.6).rgb); fRelief = clamp((fLum - fLow) / (fLow + .10), -1., 1.);
diffuseColor.rgb *= 1. / (1. + max(0., fLum - .34) * .85);`;

// 鳍：鳍条之间的薄膜透一点后面的水
const FIN_ALPHA = /* glsl */`
if (fFin) diffuseColor.a *= mix(.74, 1., smoothstep(-.10, .16, fRelief + (vPart > 2.5 && vPart < 3.5 ? .10 : 0.)));`;

// 鳞片的起伏：高度按鱼的真实大小算，远近看都一样深
const RELIEF = /* glsl */`
if (fSkin && gl_FrontFacing) {
  vec2 du = dFdx(vMapUv), dv = dFdy(vMapUv); vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1), amp = uLen * .0025 * mix(.42, 1., smoothstep(.20, .30, (uSnout - vModel.x) / uLen)); // 头上没有鳞，平一些
  float h0 = fLumOf(texture2D(map, vMapUv, .9).rgb), hx = (fLumOf(texture2D(map, vMapUv + du, .9).rgb) - h0) / (fLow + .16), hy = (fLumOf(texture2D(map, vMapUv + dv, .9).rgb) - h0) / (fLow + .16);
  vec3 g = sign(det) * (clamp(hx, -.7, .7) * r1 + clamp(hy, -.7, .7) * r2) * amp; vec3 nn = normalize(abs(det) * normal - g); normal = normalize(mix(normal, nn, .85));
  roughnessFactor = mix(roughnessFactor, .36, smoothstep(.10, .45, fLum) * (1. - fSat * .6)); // 银亮的地方更滑
}`;

// 出光之前（nW 法线、vV 视线，都在世界坐标里）：变色、透光、眼睛
const LIGHT = /* glsl */`
{ float nv = clamp(dot(-vV, nW), 0., 1.); vec3 up = normalize(vec3(.32, .86, .40));
  if (fSkin) {
    float silver = smoothstep(.06, .34, fLum) * (1. - smoothstep(.35, .85, fSat));
    vec3 ir = cos(6.2832 * (vec3(0., .34, .68) + nv * 1.25 + fRelief * .55 + vModel.x / uLen * 1.6 + vModel.y / uLen * 2.6));
    outgoingLight *= 1. + ir * (.05 + .13 * silver);
    vec3 h = normalize(up - vV); float gl = pow(max(dot(nW, h), 0.), 46.) * silver * (.45 + max(fRelief, 0.) * 2.2); outgoingLight += vec3(.86, 1., .95) * gl * .55; // 一片一片的闪光
    outgoingLight *= mix(.78, 1.04, smoothstep(-.75, .35, nW.y)) ; // 肚皮下面背光
  } else if (fFin) {
    float th = pow(clamp(dot(vV, up), 0., 1.), 2.) * .8 + .16; outgoingLight += diffuseColor.rgb * vec3(.80, 1., .92) * th * (1. - .5 * smoothstep(-.05, .2, fRelief)); // 光从鳍的背面透过来
  } else {
    vec3 rr = reflect(vV, nW); float w = pow(max(dot(rr, normalize(vec3(-.30, .80, .52))), 0.), 90.); outgoingLight *= .80 + .25 * nv; outgoingLight += vec3(.85, 1., .96) * (w * 2.2 + pow(1. - nv, 4.) * .22 * smoothstep(-.1, .7, rr.y));
  }
}`;

export function fishSkin(frag) {
  return frag.replace('#include <common>', '#include <common>') // 声明放在 fish-kit 的变量后面
    .replace('void main() {', `${HEAD}\nvoid main() {`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}`)
    .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${FIN_ALPHA}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${RELIEF}`);
}
export const FISH_LIGHT = LIGHT;
