import {
  type InversionCoefficients,
  PRINT_DMAX,
  PRINT_DMIN,
  PRINT_SHOULDER,
  PRINT_TOE,
  type Rgb,
} from '@dorkroom/logic';

/**
 * The WebGL pixel pass for the negative inverter. The fragment shader mirrors
 * `invertPixel` from `@dorkroom/logic` step for step, so the GPU preview and
 * export match the reference implementation the tests and the iOS shader use.
 *
 * Written in GLSL ES 1.00, which both WebGL 1 and WebGL 2 accept, so one
 * source serves both contexts.
 */

/** Dither amplitude: just under half a code value either way. */
export const DITHER_AMOUNT = 1 / 255;

/** Mean of the sixteen 4x4 Bayer thresholds, so the dither averages to zero. */
export const BAYER_MEAN = 0.46875;

/** A number as a GLSL float literal (always with a decimal point). */
function glslFloat(n: number): string {
  const text = String(n);
  return /[.e]/.test(text) ? text : `${text}.0`;
}

/** Full-screen triangle strip; image row 0 lands at the top of the canvas. */
export const VERTEX_SHADER = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = vec2(a_position.x * 0.5 + 0.5, 0.5 - a_position.y * 0.5);
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

/** How the source is stored: a photo's sRGB bytes, or a scan's linear light in
 *  a float texture, which a sampler must be told to read at full precision. */
const PHOTO_SOURCE = {
  sampler: 'uniform sampler2D u_image;',
  read: 'srgbToLinear(texture2D(u_image, v_uv).rgb)',
};
const LINEAR_SOURCE = {
  sampler: 'uniform highp sampler2D u_image;',
  read: 'texture2D(u_image, v_uv).rgb',
};

const fragmentShader = (source: typeof PHOTO_SOURCE) => `
precision highp float;

varying vec2 v_uv;
${source.sampler}

// InversionCoefficients, field for field.
uniform vec3 u_base;
uniform vec3 u_densityLow;
uniform vec3 u_densityHigh;
uniform vec3 u_offset;
uniform float u_grade;
uniform float u_pivot;
uniform float u_saturation;
uniform float u_bw;

// Ordered dither before the 8-bit framebuffer write.
uniform float u_ditherAmount;
uniform float u_height;

const float MIN_TRANSMITTANCE = 1e-4;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
const float INV_LN10 = 0.43429448190325176;
const float LN10 = 2.302585092994046;

// The print curve, from @dorkroom/logic.
const float PRINT_DMIN = ${glslFloat(PRINT_DMIN)};
const float PRINT_DMAX = ${glslFloat(PRINT_DMAX)};
const float PRINT_SHOULDER = ${glslFloat(PRINT_SHOULDER)};
const float PRINT_TOE = ${glslFloat(PRINT_TOE)};
const float PAPER_WHITE = ${glslFloat(10 ** -PRINT_DMIN)};
const float PAPER_BLACK = ${glslFloat(10 ** -PRINT_DMAX)};

vec3 srgbToLinear(vec3 c) {
  vec3 lo = c / 12.92;
  vec3 hi = pow((c + 0.055) / 1.055, vec3(2.4));
  return mix(hi, lo, step(c, vec3(0.04045)));
}

vec3 linearToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(hi, lo, step(c, vec3(0.0031308)));
}

float density(float value, float base) {
  return -log(max(value / base, MIN_TRANSMITTANCE)) * INV_LN10;
}

// log(1 + e^x) that cannot overflow.
float softplus(float x) {
  return max(x, 0.0) + log(1.0 + exp(-abs(x)));
}

float printCurve(float v) {
  float shouldered =
    PRINT_DMIN + softplus(PRINT_SHOULDER * (v - PRINT_DMIN)) / PRINT_SHOULDER;
  return PRINT_DMAX - softplus(PRINT_TOE * (PRINT_DMAX - shouldered)) / PRINT_TOE;
}

float bayer2(vec2 a) {
  return fract(dot(a, vec2(0.5, a.y * 0.75)));
}

// 4x4 Bayer threshold in [0, 1), from the pixel's column and row.
float bayer4(vec2 pixel) {
  vec2 p = mod(pixel, 4.0);
  return bayer2(floor(p * 0.5)) * 0.25 + bayer2(mod(p, 2.0));
}

void main() {
  vec3 lin = ${source.read};

  vec3 d;
  if (u_bw > 0.5) {
    d = vec3(density(dot(lin, LUMA), u_base.g));
  } else {
    d = vec3(
      density(lin.r, u_base.r),
      density(lin.g, u_base.g),
      density(lin.b, u_base.b)
    );
  }

  vec3 s = (d - u_densityLow) / (u_densityHigh - u_densityLow);
  vec3 v = u_grade * (u_pivot - (s + u_offset));
  vec3 printed = vec3(printCurve(v.r), printCurve(v.g), printCurve(v.b));
  float mean = (printed.r + printed.g + printed.b) / 3.0 - PRINT_DMIN;
  vec3 saturated =
    PRINT_DMIN + mean + u_saturation * (printed - PRINT_DMIN - mean);
  vec3 reflectance =
    (exp(-saturated * LN10) - PAPER_BLACK) / (PAPER_WHITE - PAPER_BLACK);
  vec3 outColor = linearToSrgb(clamp(reflectance, 0.0, 1.0));

  // Column and row from the top-left, matching the CPU fallback.
  vec2 pixel = floor(vec2(gl_FragCoord.x, u_height - gl_FragCoord.y));
  float dither = (bayer4(pixel) - ${BAYER_MEAN}) * u_ditherAmount;

  gl_FragColor = vec4(clamp(outColor + dither, 0.0, 1.0), 1.0);
}
`;

/** For photos: 8-bit sRGB pixels. */
export const FRAGMENT_SHADER = fragmentShader(PHOTO_SOURCE);

/** For film scans: linear samples, never rounded to 8 bits before the end. */
export const LINEAR_FRAGMENT_SHADER = fragmentShader(LINEAR_SOURCE);

function bayer2(x: number, y: number): number {
  const v = 0.5 * x + 0.75 * y * y;
  return v - Math.floor(v);
}

/**
 * The shader's ordered dither for a pixel at (column, row), before scaling by
 * the amount: a 4x4 Bayer threshold centred on zero. The CPU fallback uses it
 * so both paths quantize the same way.
 */
export function orderedDither(column: number, row: number): number {
  const px = column % 4;
  const py = row % 4;
  const threshold =
    bayer2(Math.floor(px / 2), Math.floor(py / 2)) * 0.25 +
    bayer2(px % 2, py % 2);
  return threshold - BAYER_MEAN;
}

export interface InversionUniforms {
  u_base: Rgb;
  u_densityLow: Rgb;
  u_densityHigh: Rgb;
  u_offset: Rgb;
  u_grade: number;
  u_pivot: number;
  u_saturation: number;
  u_bw: number;
}

/** The shader uniforms for a set of coefficients. */
export function inversionUniforms(
  coeffs: InversionCoefficients
): InversionUniforms {
  return {
    u_base: coeffs.base,
    u_densityLow: coeffs.densityLow,
    u_densityHigh: coeffs.densityHigh,
    u_offset: coeffs.offset,
    u_grade: coeffs.grade,
    u_pivot: coeffs.pivot,
    u_saturation: coeffs.saturation,
    u_bw: coeffs.filmType === 'bw' ? 1 : 0,
  };
}
