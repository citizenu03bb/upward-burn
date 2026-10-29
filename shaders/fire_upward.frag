// SPDX-License-Identifier: GPL-3.0-or-later
// Upward fire fragment shader for ddterm window close animation

uniform sampler2D uTexture;
uniform vec2 uSize;
uniform float uProgress;
uniform float uDuration;
uniform float uMovementSpeed;
uniform float uScale;
uniform float uSeed;
uniform float uPadding;
uniform bool uIsFullscreen;

uniform vec4 uGradient1;
uniform vec4 uGradient2;
uniform vec4 uGradient3;
uniform vec4 uGradient4;
uniform vec4 uGradient5;

#define iTexCoord vec2(cogl_tex_coord_in[0])

const float EDGE_FADE  = 50.0;
const float FADE_WIDTH = 0.12;
const float HIDE_TIME  = 0.45;

float easeOutQuad(float x) {
  return -1.0 * x * (x - 2.0);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float simplex2D(vec2 p) {
  const float K1 = 0.366025404;
  const float K2 = 0.211324865;

  vec2 i  = floor(p + (p.x + p.y) * K1);
  vec2 a  = p - i + (i.x + i.y) * K2;
  float m = step(a.y, a.x);
  vec2 o  = vec2(m, 1.0 - m);
  vec2 b  = a - o + K2;
  vec2 c  = a - 1.0 + 2.0 * K2;
  vec3 h  = max(0.5 - vec3(dot(a, a), dot(b, b), dot(c, c)), 0.0);
  vec3 n  = h * h * h * h *
           vec3(dot(a, -1.0 + 2.0 * hash22(i + 0.0)),
                dot(b, -1.0 + 2.0 * hash22(i + o)),
                dot(c, -1.0 + 2.0 * hash22(i + 1.0)));
  return 0.5 + 0.5 * dot(n, vec3(70.0));
}

float simplex2DFractal(vec2 p) {
  mat2 m  = mat2(1.6, 1.2, -1.2, 1.6);
  float f = 0.5000 * simplex2D(p);
  p       = m * p;
  f += 0.2500 * simplex2D(p);
  p = m * p;
  f += 0.1250 * simplex2D(p);
  p = m * p;
  f += 0.0625 * simplex2D(p);
  return f;
}

float getEdgeMask(vec2 uv, vec2 maxUV, float fadeWidth) {
  float mask = 1.0;
  if (!uIsFullscreen) {
    mask *= smoothstep(0.0, 1.0, clamp(uv.x / fadeWidth, 0.0, 1.0));
    mask *= smoothstep(0.0, 1.0, clamp(uv.y / fadeWidth, 0.0, 1.0));
    mask *= smoothstep(0.0, 1.0, clamp((maxUV.x - uv.x) / fadeWidth, 0.0, 1.0));
    mask *= smoothstep(0.0, 1.0, clamp((maxUV.y - uv.y) / fadeWidth, 0.0, 1.0));
  }
  return mask;
}

float getAbsoluteEdgeMask(float fadePixels, float offset) {
  float padding = max(0.0, uPadding - fadePixels * offset);
  vec2 uv       = iTexCoord.st * uSize - padding;
  return getEdgeMask(uv, uSize - 2.0 * padding, fadePixels);
}

vec4 alphaOver(vec4 under, vec4 over) {
  if (under.a == 0.0 && over.a == 0.0) {
    return vec4(0.0);
  }
  float alpha = mix(under.a, 1.0, over.a);
  return vec4(mix(under.rgb * under.a, over.rgb, over.a) / alpha, alpha);
}

vec4 getFireColor(float v, vec4 c0, vec4 c1, vec4 c2, vec4 c3, vec4 c4) {
  float steps[5];
  steps[0] = 0.0;
  steps[1] = 0.2;
  steps[2] = 0.35;
  steps[3] = 0.5;
  steps[4] = 0.8;

  if (v <= steps[0]) return c0;
  if (v <= steps[1]) return mix(c0, c1, vec4((v - steps[0]) / (steps[1] - steps[0])));
  if (v <= steps[2]) return mix(c1, c2, vec4((v - steps[1]) / (steps[2] - steps[1])));
  if (v <= steps[3]) return mix(c2, c3, vec4((v - steps[2]) / (steps[3] - steps[2])));
  if (v <= steps[4]) return mix(c3, c4, vec4((v - steps[3]) / (steps[4] - steps[3])));
  return c4;
}

vec4 getInputColor(vec2 coords) {
  vec4 color = texture2D(uTexture, coords);
  if (color.a > 0.0) {
    color.rgb /= color.a;
  }
  return color;
}

vec2 effectMaskBottomToTop(float hideTime, float fadeWidth, float edgeFadeWidth) {
  float progress = easeOutQuad(uProgress);

  float burnProgress      = clamp(progress / hideTime, 0.0, 1.0);
  float afterBurnProgress = clamp((progress - hideTime) / (1.0 - hideTime), 0.0, 1.0);

  // BOTTOM TO TOP: Inverted vertical coordinate
  // Bottom (iTexCoord.t = 1.0) -> t = 0.0 (burns first)
  // Top (iTexCoord.t = 0.0)    -> t = 1.0 - fadeWidth (burns last)
  float t = (1.0 - iTexCoord.t) * (1.0 - fadeWidth);

  float windowMask = 1.0 - clamp((burnProgress - t) / fadeWidth, 0.0, 1.0);
  float effMask    = clamp(t * (1.0 - windowMask) / max(0.0001, burnProgress), 0.0, 1.0);

  if (progress > hideTime) {
    float fade = sqrt(1.0 - afterBurnProgress * afterBurnProgress);
    effMask *= mix(1.0, 1.0 - t, afterBurnProgress) * fade;
  }

  effMask *= getAbsoluteEdgeMask(edgeFadeWidth, 0.5);

  return vec2(windowMask, effMask);
}

void main() {
  vec2 uv = iTexCoord.st * uSize / vec2(400.0, 600.0) / uScale;
  uv.y += uProgress * uDuration * uMovementSpeed;

  float noise = simplex2DFractal(uv * 4.0);

  vec2 mask = effectMaskBottomToTop(HIDE_TIME, FADE_WIDTH, EDGE_FADE);
  noise *= mask.y;

  vec4 fire = getFireColor(noise, uGradient1, uGradient2, uGradient3, uGradient4, uGradient5);

  vec4 oColor = getInputColor(iTexCoord.st);
  oColor.a *= mask.x;
  oColor = alphaOver(oColor, fire);

  cogl_color_out = oColor;
}
