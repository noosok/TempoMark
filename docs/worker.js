var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/fft.js/lib/fft.js
var require_fft = __commonJS({
  "node_modules/fft.js/lib/fft.js"(exports, module) {
    "use strict";
    function FFT2(size) {
      this.size = size | 0;
      if (this.size <= 1 || (this.size & this.size - 1) !== 0)
        throw new Error("FFT size must be a power of two and bigger than 1");
      this._csize = size << 1;
      var table = new Array(this.size * 2);
      for (var i = 0; i < table.length; i += 2) {
        const angle = Math.PI * i / this.size;
        table[i] = Math.cos(angle);
        table[i + 1] = -Math.sin(angle);
      }
      this.table = table;
      var power = 0;
      for (var t = 1; this.size > t; t <<= 1)
        power++;
      this._width = power % 2 === 0 ? power - 1 : power;
      this._bitrev = new Array(1 << this._width);
      for (var j = 0; j < this._bitrev.length; j++) {
        this._bitrev[j] = 0;
        for (var shift = 0; shift < this._width; shift += 2) {
          var revShift = this._width - shift - 2;
          this._bitrev[j] |= (j >>> shift & 3) << revShift;
        }
      }
      this._out = null;
      this._data = null;
      this._inv = 0;
    }
    module.exports = FFT2;
    FFT2.prototype.fromComplexArray = function fromComplexArray(complex, storage) {
      var res = storage || new Array(complex.length >>> 1);
      for (var i = 0; i < complex.length; i += 2)
        res[i >>> 1] = complex[i];
      return res;
    };
    FFT2.prototype.createComplexArray = function createComplexArray() {
      const res = new Array(this._csize);
      for (var i = 0; i < res.length; i++)
        res[i] = 0;
      return res;
    };
    FFT2.prototype.toComplexArray = function toComplexArray(input, storage) {
      var res = storage || this.createComplexArray();
      for (var i = 0; i < res.length; i += 2) {
        res[i] = input[i >>> 1];
        res[i + 1] = 0;
      }
      return res;
    };
    FFT2.prototype.completeSpectrum = function completeSpectrum(spectrum) {
      var size = this._csize;
      var half = size >>> 1;
      for (var i = 2; i < half; i += 2) {
        spectrum[size - i] = spectrum[i];
        spectrum[size - i + 1] = -spectrum[i + 1];
      }
    };
    FFT2.prototype.transform = function transform(out, data) {
      if (out === data)
        throw new Error("Input and output buffers must be different");
      this._out = out;
      this._data = data;
      this._inv = 0;
      this._transform4();
      this._out = null;
      this._data = null;
    };
    FFT2.prototype.realTransform = function realTransform(out, data) {
      if (out === data)
        throw new Error("Input and output buffers must be different");
      this._out = out;
      this._data = data;
      this._inv = 0;
      this._realTransform4();
      this._out = null;
      this._data = null;
    };
    FFT2.prototype.inverseTransform = function inverseTransform(out, data) {
      if (out === data)
        throw new Error("Input and output buffers must be different");
      this._out = out;
      this._data = data;
      this._inv = 1;
      this._transform4();
      for (var i = 0; i < out.length; i++)
        out[i] /= this.size;
      this._out = null;
      this._data = null;
    };
    FFT2.prototype._transform4 = function _transform4() {
      var out = this._out;
      var size = this._csize;
      var width = this._width;
      var step2 = 1 << width;
      var len = size / step2 << 1;
      var outOff;
      var t;
      var bitrev = this._bitrev;
      if (len === 4) {
        for (outOff = 0, t = 0; outOff < size; outOff += len, t++) {
          const off = bitrev[t];
          this._singleTransform2(outOff, off, step2);
        }
      } else {
        for (outOff = 0, t = 0; outOff < size; outOff += len, t++) {
          const off = bitrev[t];
          this._singleTransform4(outOff, off, step2);
        }
      }
      var inv = this._inv ? -1 : 1;
      var table = this.table;
      for (step2 >>= 2; step2 >= 2; step2 >>= 2) {
        len = size / step2 << 1;
        var quarterLen = len >>> 2;
        for (outOff = 0; outOff < size; outOff += len) {
          var limit = outOff + quarterLen;
          for (var i = outOff, k = 0; i < limit; i += 2, k += step2) {
            const A = i;
            const B = A + quarterLen;
            const C = B + quarterLen;
            const D = C + quarterLen;
            const Ar = out[A];
            const Ai = out[A + 1];
            const Br = out[B];
            const Bi = out[B + 1];
            const Cr = out[C];
            const Ci = out[C + 1];
            const Dr = out[D];
            const Di = out[D + 1];
            const MAr = Ar;
            const MAi = Ai;
            const tableBr = table[k];
            const tableBi = inv * table[k + 1];
            const MBr = Br * tableBr - Bi * tableBi;
            const MBi = Br * tableBi + Bi * tableBr;
            const tableCr = table[2 * k];
            const tableCi = inv * table[2 * k + 1];
            const MCr = Cr * tableCr - Ci * tableCi;
            const MCi = Cr * tableCi + Ci * tableCr;
            const tableDr = table[3 * k];
            const tableDi = inv * table[3 * k + 1];
            const MDr = Dr * tableDr - Di * tableDi;
            const MDi = Dr * tableDi + Di * tableDr;
            const T0r = MAr + MCr;
            const T0i = MAi + MCi;
            const T1r = MAr - MCr;
            const T1i = MAi - MCi;
            const T2r = MBr + MDr;
            const T2i = MBi + MDi;
            const T3r = inv * (MBr - MDr);
            const T3i = inv * (MBi - MDi);
            const FAr = T0r + T2r;
            const FAi = T0i + T2i;
            const FCr = T0r - T2r;
            const FCi = T0i - T2i;
            const FBr = T1r + T3i;
            const FBi = T1i - T3r;
            const FDr = T1r - T3i;
            const FDi = T1i + T3r;
            out[A] = FAr;
            out[A + 1] = FAi;
            out[B] = FBr;
            out[B + 1] = FBi;
            out[C] = FCr;
            out[C + 1] = FCi;
            out[D] = FDr;
            out[D + 1] = FDi;
          }
        }
      }
    };
    FFT2.prototype._singleTransform2 = function _singleTransform2(outOff, off, step2) {
      const out = this._out;
      const data = this._data;
      const evenR = data[off];
      const evenI = data[off + 1];
      const oddR = data[off + step2];
      const oddI = data[off + step2 + 1];
      const leftR = evenR + oddR;
      const leftI = evenI + oddI;
      const rightR = evenR - oddR;
      const rightI = evenI - oddI;
      out[outOff] = leftR;
      out[outOff + 1] = leftI;
      out[outOff + 2] = rightR;
      out[outOff + 3] = rightI;
    };
    FFT2.prototype._singleTransform4 = function _singleTransform4(outOff, off, step2) {
      const out = this._out;
      const data = this._data;
      const inv = this._inv ? -1 : 1;
      const step22 = step2 * 2;
      const step3 = step2 * 3;
      const Ar = data[off];
      const Ai = data[off + 1];
      const Br = data[off + step2];
      const Bi = data[off + step2 + 1];
      const Cr = data[off + step22];
      const Ci = data[off + step22 + 1];
      const Dr = data[off + step3];
      const Di = data[off + step3 + 1];
      const T0r = Ar + Cr;
      const T0i = Ai + Ci;
      const T1r = Ar - Cr;
      const T1i = Ai - Ci;
      const T2r = Br + Dr;
      const T2i = Bi + Di;
      const T3r = inv * (Br - Dr);
      const T3i = inv * (Bi - Di);
      const FAr = T0r + T2r;
      const FAi = T0i + T2i;
      const FBr = T1r + T3i;
      const FBi = T1i - T3r;
      const FCr = T0r - T2r;
      const FCi = T0i - T2i;
      const FDr = T1r - T3i;
      const FDi = T1i + T3r;
      out[outOff] = FAr;
      out[outOff + 1] = FAi;
      out[outOff + 2] = FBr;
      out[outOff + 3] = FBi;
      out[outOff + 4] = FCr;
      out[outOff + 5] = FCi;
      out[outOff + 6] = FDr;
      out[outOff + 7] = FDi;
    };
    FFT2.prototype._realTransform4 = function _realTransform4() {
      var out = this._out;
      var size = this._csize;
      var width = this._width;
      var step2 = 1 << width;
      var len = size / step2 << 1;
      var outOff;
      var t;
      var bitrev = this._bitrev;
      if (len === 4) {
        for (outOff = 0, t = 0; outOff < size; outOff += len, t++) {
          const off = bitrev[t];
          this._singleRealTransform2(outOff, off >>> 1, step2 >>> 1);
        }
      } else {
        for (outOff = 0, t = 0; outOff < size; outOff += len, t++) {
          const off = bitrev[t];
          this._singleRealTransform4(outOff, off >>> 1, step2 >>> 1);
        }
      }
      var inv = this._inv ? -1 : 1;
      var table = this.table;
      for (step2 >>= 2; step2 >= 2; step2 >>= 2) {
        len = size / step2 << 1;
        var halfLen = len >>> 1;
        var quarterLen = halfLen >>> 1;
        var hquarterLen = quarterLen >>> 1;
        for (outOff = 0; outOff < size; outOff += len) {
          for (var i = 0, k = 0; i <= hquarterLen; i += 2, k += step2) {
            var A = outOff + i;
            var B = A + quarterLen;
            var C = B + quarterLen;
            var D = C + quarterLen;
            var Ar = out[A];
            var Ai = out[A + 1];
            var Br = out[B];
            var Bi = out[B + 1];
            var Cr = out[C];
            var Ci = out[C + 1];
            var Dr = out[D];
            var Di = out[D + 1];
            var MAr = Ar;
            var MAi = Ai;
            var tableBr = table[k];
            var tableBi = inv * table[k + 1];
            var MBr = Br * tableBr - Bi * tableBi;
            var MBi = Br * tableBi + Bi * tableBr;
            var tableCr = table[2 * k];
            var tableCi = inv * table[2 * k + 1];
            var MCr = Cr * tableCr - Ci * tableCi;
            var MCi = Cr * tableCi + Ci * tableCr;
            var tableDr = table[3 * k];
            var tableDi = inv * table[3 * k + 1];
            var MDr = Dr * tableDr - Di * tableDi;
            var MDi = Dr * tableDi + Di * tableDr;
            var T0r = MAr + MCr;
            var T0i = MAi + MCi;
            var T1r = MAr - MCr;
            var T1i = MAi - MCi;
            var T2r = MBr + MDr;
            var T2i = MBi + MDi;
            var T3r = inv * (MBr - MDr);
            var T3i = inv * (MBi - MDi);
            var FAr = T0r + T2r;
            var FAi = T0i + T2i;
            var FBr = T1r + T3i;
            var FBi = T1i - T3r;
            out[A] = FAr;
            out[A + 1] = FAi;
            out[B] = FBr;
            out[B + 1] = FBi;
            if (i === 0) {
              var FCr = T0r - T2r;
              var FCi = T0i - T2i;
              out[C] = FCr;
              out[C + 1] = FCi;
              continue;
            }
            if (i === hquarterLen)
              continue;
            var ST0r = T1r;
            var ST0i = -T1i;
            var ST1r = T0r;
            var ST1i = -T0i;
            var ST2r = -inv * T3i;
            var ST2i = -inv * T3r;
            var ST3r = -inv * T2i;
            var ST3i = -inv * T2r;
            var SFAr = ST0r + ST2r;
            var SFAi = ST0i + ST2i;
            var SFBr = ST1r + ST3i;
            var SFBi = ST1i - ST3r;
            var SA = outOff + quarterLen - i;
            var SB = outOff + halfLen - i;
            out[SA] = SFAr;
            out[SA + 1] = SFAi;
            out[SB] = SFBr;
            out[SB + 1] = SFBi;
          }
        }
      }
    };
    FFT2.prototype._singleRealTransform2 = function _singleRealTransform2(outOff, off, step2) {
      const out = this._out;
      const data = this._data;
      const evenR = data[off];
      const oddR = data[off + step2];
      const leftR = evenR + oddR;
      const rightR = evenR - oddR;
      out[outOff] = leftR;
      out[outOff + 1] = 0;
      out[outOff + 2] = rightR;
      out[outOff + 3] = 0;
    };
    FFT2.prototype._singleRealTransform4 = function _singleRealTransform4(outOff, off, step2) {
      const out = this._out;
      const data = this._data;
      const inv = this._inv ? -1 : 1;
      const step22 = step2 * 2;
      const step3 = step2 * 3;
      const Ar = data[off];
      const Br = data[off + step2];
      const Cr = data[off + step22];
      const Dr = data[off + step3];
      const T0r = Ar + Cr;
      const T1r = Ar - Cr;
      const T2r = Br + Dr;
      const T3r = inv * (Br - Dr);
      const FAr = T0r + T2r;
      const FBr = T1r;
      const FBi = -T3r;
      const FCr = T0r - T2r;
      const FDr = T1r;
      const FDi = T3r;
      out[outOff] = FAr;
      out[outOff + 1] = 0;
      out[outOff + 2] = FBr;
      out[outOff + 3] = FBi;
      out[outOff + 4] = FCr;
      out[outOff + 5] = 0;
      out[outOff + 6] = FDr;
      out[outOff + 7] = FDi;
    };
  }
});

// src/rhythm.ts
var frameRate = 200;
function similarity(envelope, start, end, lag) {
  let cross = 0;
  let left = 0;
  let right = 0;
  for (let i = start + lag; i < end; i++) {
    const a = envelope[i];
    const b = envelope[i - lag];
    cross += a * b;
    left += a * a;
    right += b * b;
  }
  return left && right ? cross / Math.sqrt(left * right) : 0;
}

// src/spectral-onsets.ts
var import_fft = __toESM(require_fft(), 1);
function spectralOnsets(samples, sampleRate) {
  const size = 1024;
  const fft = new import_fft.default(size);
  const spectrum = fft.createComplexArray();
  const input = new Float64Array(size);
  const window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (size - 1)));
  const previous = new Float64Array(size / 2);
  const average = new Float64Array(size / 2);
  const frames = Math.ceil(samples.length * frameRate / sampleRate);
  const bands = Array.from({ length: 5 }, () => new Float64Array(frames));
  const edges = [0, 160, 650, 2200, 5200, sampleRate / 2];
  for (let frame = 0; frame < frames; frame++) {
    const center = Math.round(frame * sampleRate / frameRate);
    for (let i = 0; i < size; i++) input[i] = (samples[center + i - size / 2] ?? 0) * window[i];
    fft.realTransform(spectrum, input);
    for (let bin = 1; bin < size / 2; bin++) {
      const magnitude = Math.hypot(spectrum[2 * bin], spectrum[2 * bin + 1]) / size;
      average[bin] += 0.01 * (magnitude - average[bin]);
      const whitened = magnitude / (average[bin] + 1e-4) ** 0.65;
      const flux = Math.max(0, whitened - previous[bin]);
      previous[bin] = whitened;
      const frequency = bin * sampleRate / size;
      const band = edges.findIndex((edge, index) => index < 5 && frequency >= edge && frequency < edges[index + 1]);
      if (band >= 0) bands[band][frame] += flux;
    }
  }
  return bands.map((band) => {
    const sums = new Float64Array(frames + 1);
    for (let i = 0; i < frames; i++) sums[i + 1] = sums[i] + band[i];
    const mean = (at, radius) => {
      const from = Math.max(0, at - radius);
      const to = Math.min(frames, at + radius + 1);
      return (sums[to] - sums[from]) / (to - from);
    };
    return band.map((_, i) => mean(i, 1) - mean(i, 12));
  });
}

// src/grid-validation.ts
function coherence(bands, section, bpm) {
  const from = Math.max(0, Math.ceil(section.start * frameRate));
  const to = Math.min(bands[0].length, Math.floor(section.end * frameRate));
  let best = 0;
  for (const harmonic of [1, 2, 4]) {
    let x = 0, y = 0, total = 0;
    for (let i = from; i < to; i++) {
      const weight = bands.reduce((sum, band) => sum + Math.max(0, band[i]), 0);
      const angle = 2 * Math.PI * (i / frameRate - section.start) * bpm / 60 * harmonic;
      x += weight * Math.cos(angle);
      y += weight * Math.sin(angle);
      total += weight;
    }
    if (total > 1e-8) best = Math.max(best, Math.hypot(x, y) / total);
  }
  return best;
}
function confirmTempoChanges(sections, bands) {
  if (sections.length < 2) return;
  const longest = sections.reduce((a, b) => a.end - a.start > b.end - b.start ? a : b);
  const trusted = sections.map((section, index) => ({ section, index })).filter(({ section }) => (section.end - section.start) * Math.min(section.bpm, longest.bpm) / 60 >= 8 && coherence(bands, section, section.bpm) >= 0.3);
  if (!trusted.length) return;
  const first = trusted[0], last = trusted.at(-1);
  for (let i = 0; i < first.index; i++) sections[i].bpm = first.section.bpm;
  for (let i = last.index + 1; i < sections.length; i++) sections[i].bpm = last.section.bpm;
  for (let i = 1; i < trusted.length; i++) {
    const before = trusted[i - 1], after = trusted[i];
    if (Math.abs(Math.log(before.section.bpm / after.section.bpm)) > 0.01) continue;
    for (let j = before.index + 1; j < after.index; j++) {
      const section = sections[j];
      const oldScore = coherence(bands, section, before.section.bpm);
      const newScore = coherence(bands, section, section.bpm);
      const beats = (section.end - section.start) * Math.min(section.bpm, before.section.bpm) / 60;
      if (beats < 4 || newScore < 0.3 || newScore - oldScore < 0.2) section.bpm = before.section.bpm;
    }
  }
  for (let i = sections.length - 1; i > 0; i--) {
    if (Math.abs(Math.log(sections[i].bpm / sections[i - 1].bpm)) < 0.01) {
      sections[i - 1].end = sections[i].end;
      sections.splice(i, 1);
    }
  }
}

// src/fast-grid.ts
var step = 20;
function correlationScores(bands, minimum, maximum) {
  const frames = bands[0].length;
  const count = Math.ceil(frames / step);
  const result = [120, 450].map(() => Array.from({ length: count }, () => new Float64Array(maximum - minimum + 1)));
  const maxLag2 = Math.ceil(3 * 60 * frameRate / minimum) + 2;
  const minLag2 = Math.max(1, Math.floor(60 * frameRate / maximum) - 1);
  const tables = result.map(() => Array.from({ length: count }, () => new Float64Array(maxLag2 + 1)));
  for (const band of bands) {
    for (let lag = minLag2; lag <= maxLag2; lag++) {
      const length = Math.max(0, frames - lag);
      const cross = new Float64Array(length + 1);
      const left = new Float64Array(length + 1);
      const right = new Float64Array(length + 1);
      for (let i = 0; i < length; i++) {
        const a = band[i + lag];
        const b = band[i];
        cross[i + 1] = cross[i] + a * b;
        left[i + 1] = left[i] + a * a;
        right[i + 1] = right[i] + b * b;
      }
      for (const [scale, halfWindow] of [120, 450].entries()) {
        for (let frame = 0; frame < count; frame++) {
          const center = frame * step;
          const from = Math.max(0, Math.min(length, center - halfWindow));
          const to = Math.max(from, Math.min(length, center + halfWindow - lag));
          const denominator = Math.sqrt(Math.max(0, left[to] - left[from]) * Math.max(0, right[to] - right[from]));
          const score = denominator > 1e-10 ? (cross[to] - cross[from]) / denominator : 0;
          tables[scale][frame][lag] += Math.max(-1, Math.min(1, score)) / bands.length;
        }
      }
    }
  }
  for (let scale = 0; scale < 2; scale++) {
    for (let frame = 0; frame < count; frame++) {
      const table = tables[scale][frame];
      for (let state = 0; state < result[scale][frame].length; state++) {
        const bpm = minimum + state;
        for (const [multiple, weight] of [[1, 0.5], [2, 0.3], [3, 0.2]]) {
          const lag = frameRate * 60 * multiple / bpm;
          const lower = Math.floor(lag);
          result[scale][frame][state] += weight * (table[lower] + (table[lower + 1] - table[lower]) * (lag - lower));
        }
      }
    }
  }
  return result;
}
function stableTempos(scores, minimum) {
  const strength = Float64Array.from(scores[0], (_, state) => {
    const values = scores.map((row) => row[state]).sort((a, b) => a - b);
    return values[Math.floor((values.length - 1) * 0.95)];
  });
  const peaks = Array.from(strength.keys()).filter(
    (i) => strength[i] >= (strength[i - 1] ?? -Infinity) && strength[i] >= (strength[i + 1] ?? -Infinity)
  ).sort((a, b) => strength[b] - strength[a]);
  const chosen = [];
  for (const state of peaks) {
    if (strength[state] < Math.max(0.12, strength[peaks[0]] * 0.35)) continue;
    const bpm = minimum + state;
    const alias = chosen.some((other) => Math.abs(Math.log(bpm / other)) < 0.045 || [0.5, 2, 0.75, 4 / 3, 2 / 3, 1.5].some((ratio) => Math.abs(bpm / other - ratio) < 0.025));
    if (!alias) chosen.push(bpm);
  }
  return chosen;
}
function trackFastGrid(samples, sampleRate, duration, minimum = 150, maximum = 320) {
  if (duration < 2) return [];
  const bands = spectralOnsets(samples, sampleRate);
  const [short, long] = correlationScores(bands, minimum, maximum);
  const anchors = stableTempos(long, minimum);
  const states = maximum - minimum + 1;
  let best = new Float64Array(states);
  const backtrack = [];
  let strongest = 0;
  for (let frame = 0; frame < short.length; frame++) {
    const raw = short[frame].map((value, state2) => 0.75 * value + 0.25 * long[frame][state2]);
    const choices = new Int16Array(states);
    const next = new Float64Array(states);
    for (let state2 = 0; state2 < states; state2++) {
      const bpm = minimum + state2;
      let evidence = raw[state2];
      const anchor = anchors.find((value2) => Math.abs(value2 - bpm) <= 2);
      if (anchor !== void 0) {
        for (const ratio of [0.75, 4 / 3, 2 / 3, 1.5]) {
          const alias = Math.round(bpm * ratio) - minimum;
          if (alias >= 0 && alias < states) evidence = Math.max(evidence, raw[alias] * 0.95);
        }
        evidence += 0.025 * Math.exp(-(((bpm - anchor) / 2) ** 2));
      }
      strongest = Math.max(strongest, evidence);
      let value = best[state2];
      let previous = state2;
      for (let other = 0; other < states; other++) {
        const transition = best[other] - 0.1 - 0.015 * Math.min(30, Math.abs(state2 - other));
        if (transition > value) {
          value = transition;
          previous = other;
        }
      }
      choices[state2] = previous;
      next[state2] = value + evidence;
    }
    best = next;
    backtrack.push(choices);
  }
  if (strongest < 0.15) return [];
  const path = new Int16Array(backtrack.length);
  let state = best.indexOf(Math.max(...best));
  for (let i = path.length - 1; i >= 0; i--) {
    path[i] = state;
    state = backtrack[i][state];
  }
  const sections = [];
  for (let i = 0; i < path.length; i++) {
    const bpm = path[i] + minimum;
    const previous = sections.at(-1);
    if (previous && Math.abs(previous.bpm - bpm) <= 2) continue;
    if (previous) previous.end = i * step / frameRate;
    sections.push({ start: i * step / frameRate, end: duration, bpm });
  }
  reconcileMetricalLevels(sections);
  const constant = consistentGrid(sections, bands, short, minimum, duration);
  if (constant) return [constant];
  for (let i = 1; i < sections.length; i++) {
    const previous = sections[i - 1];
    const section = sections[i];
    const estimate = section.start;
    const oldLag = Math.round(frameRate * 60 / previous.bpm);
    const newLag = Math.round(frameRate * 60 / section.bpm);
    const half = Math.round(Math.min(0.65, (section.end - estimate) / 2, (estimate - previous.start) / 2) * frameRate);
    if (half < Math.max(oldLag, newLag) + 2) continue;
    let bestBoundary = estimate;
    let bestScore = -Infinity;
    const from = Math.ceil(Math.max(previous.start + 0.1, estimate - 0.6) * frameRate);
    const to = Math.floor(Math.min(section.end - 0.1, estimate + 0.6) * frameRate);
    for (let boundary = from; boundary <= to; boundary++) {
      let score = -0.02 * Math.abs(boundary / frameRate - estimate);
      for (const band of bands) {
        const start = Math.max(0, boundary - half);
        const end = Math.min(band.length, boundary + half);
        score += similarity(band, start, boundary, oldLag) - similarity(band, start, boundary, newLag) + similarity(band, boundary, end, newLag) - similarity(band, boundary, end, oldLag);
      }
      if (score > bestScore) {
        bestScore = score;
        bestBoundary = boundary / frameRate;
      }
    }
    previous.end = bestBoundary;
    section.start = bestBoundary;
  }
  refineGrid(sections, bands);
  const count = sections.length;
  confirmTempoChanges(sections, bands);
  if (sections.length !== count) refineGrid(sections, bands);
  const confirmedConstant = consistentGrid(sections, bands, short, minimum, duration);
  if (confirmedConstant) return [confirmedConstant];
  alignBoundaries(sections);
  return sections;
}
function alignBoundaries(sections) {
  for (let i = 1; i < sections.length; i++) {
    const section = sections[i];
    const previous = sections[i - 1];
    const period = 60 / section.bpm;
    const phase = section.beatOffset ?? section.start;
    const boundary = phase + Math.round((section.start - phase) / period) * period;
    if (boundary > previous.start && boundary < section.end) {
      section.start = boundary;
      previous.end = boundary;
      section.beatOffset = boundary;
    } else {
      section.beatOffset = section.start;
    }
  }
}
function consistentGrid(sections, bands, scores, minimum, duration) {
  if (sections.length < 2) return;
  const longest = sections.reduce((a, b) => a.end - a.start > b.end - b.start ? a : b);
  const ratios = [0.5, 2 / 3, 0.75, 1, 4 / 3, 1.5, 2];
  const support = sections.filter((section) => ratios.some(
    (ratio) => Math.abs(section.bpm / (longest.bpm * ratio) - 1) < 0.03
  )).reduce((sum, section) => sum + section.end - section.start, 0);
  if (support < duration / 2) return;
  let grid = { start: 0, end: duration, bpm: longest.bpm };
  refineGrid([grid], bands);
  let evidence = phaseEvidence(grid, bands);
  if (evidence.coherent / Math.max(1e-8, evidence.magnitude) < 0.9) {
    const original = evidence.coherent;
    for (const ratio of [2 / 3, 0.75, 4 / 3, 1.5]) {
      const bpm = longest.bpm * ratio;
      if (bpm < minimum || bpm > minimum + scores[0].length - 1) continue;
      const candidate = { start: 0, end: duration, bpm };
      refineGrid([candidate], bands);
      const alternative = phaseEvidence(candidate, bands);
      if (alternative.coherent > Math.max(original * 1.5, evidence.coherent) && alternative.coherent / Math.max(1e-8, alternative.magnitude) >= 0.65) {
        grid = candidate;
        evidence = alternative;
      }
    }
    if (evidence.coherent <= original * 1.5) return;
  }
  const state = Math.round(grid.bpm) - minimum;
  if (state < 0 || state >= scores[0].length) return;
  let contrary = 0;
  for (const row of scores) {
    let nearby = -Infinity;
    for (const ratio of [0.5, 2 / 3, 0.75, 1, 4 / 3, 1.5, 2]) {
      const center = Math.round(grid.bpm * ratio) - minimum;
      const radius = Math.ceil(grid.bpm * ratio * 0.03);
      const from = Math.max(0, center - radius), to = Math.min(row.length, center + radius + 1);
      if (to > from) nearby = Math.max(nearby, ...row.subarray(from, to));
    }
    contrary = Math.max(...row) - nearby > 0.2 ? contrary + 1 : 0;
    if (contrary * step / frameRate >= 1) return;
  }
  return grid;
}
function phaseEvidence(grid, bands) {
  let coherent = 0;
  let magnitude = 0;
  for (let harmonic = 1; harmonic <= 4; harmonic++) {
    let totalX = 0, totalY = 0, localMagnitude = 0;
    for (let from = 1; from < bands[0].length - 1; from += 4 * frameRate) {
      let x = 0, y = 0;
      const to = Math.min(bands[0].length - 1, from + 4 * frameRate);
      for (let i = from; i < to; i++) {
        const value = (at) => bands.reduce((sum, band) => sum + Math.max(0, band[at]), 0);
        const weight = value(i);
        if (weight <= value(i - 1) || weight < value(i + 1)) continue;
        const angle = 2 * Math.PI * i / frameRate * grid.bpm / 60 * harmonic;
        x += weight * Math.cos(angle);
        y += weight * Math.sin(angle);
      }
      totalX += x;
      totalY += y;
      localMagnitude += Math.hypot(x, y);
    }
    coherent += Math.hypot(totalX, totalY) / harmonic;
    magnitude += localMagnitude / harmonic;
  }
  return { coherent, magnitude };
}
function reconcileMetricalLevels(sections) {
  const ratios = [0.5, 2, 2 / 3, 1.5, 0.75, 4 / 3];
  const stable = sections.map((section, index) => ({ section, index })).filter(({ section }) => section.end - section.start >= 8);
  for (let i = 1; i < stable.length; i++) {
    const before = stable[i - 1];
    const after = stable[i];
    const low = Math.min(before.section.bpm, after.section.bpm);
    const high = Math.max(before.section.bpm, after.section.bpm);
    if (high - low <= 2 && after.section.start - before.section.end < 2) {
      for (let index = before.index + 1; index < after.index; index++) sections[index].bpm = low;
      continue;
    }
    for (let index = before.index + 1; index < after.index; index++) {
      const section = sections[index];
      if (section.bpm >= low - 2 && section.bpm <= high + 2) continue;
      const alternatives = ratios.map((ratio) => section.bpm * ratio).filter((bpm) => bpm >= low - 2 && bpm <= high + 2);
      if (alternatives.length) section.bpm = alternatives.reduce(
        (best, bpm) => Math.abs(bpm - (low + high) / 2) < Math.abs(best - (low + high) / 2) ? bpm : best
      );
      else if (high - low <= 2 && section.end - section.start < 1) section.bpm = low;
    }
  }
  for (let i = sections.length - 1; i > 0; i--) {
    if (Math.abs(sections[i].bpm - sections[i - 1].bpm) <= 2) {
      sections[i - 1].end = sections[i].end;
      sections.splice(i, 1);
    }
  }
  if (sections.length >= 2) {
    const first = sections[0];
    const next = sections[1];
    if (next.end - next.start > 2 * (first.end - first.start) && ratios.some((ratio) => Math.abs(first.bpm * ratio / next.bpm - 1) < 0.015)) {
      first.bpm = next.bpm;
    }
  }
  for (let i = sections.length - 1; i > 0; i--) {
    if (Math.abs(sections[i].bpm - sections[i - 1].bpm) <= 2) {
      sections[i - 1].end = sections[i].end;
      sections.splice(i, 1);
    }
  }
}
function refineGrid(sections, bands) {
  for (const section of sections) {
    const from = Math.max(1, Math.ceil((section.start + 0.05) * frameRate));
    const to = Math.min(bands[0].length - 1, Math.floor((section.end - 0.05) * frameRate));
    const peaks = [];
    for (let frame = from; frame < to; frame++) {
      const value = bands.reduce((sum, band) => sum + Math.max(0, band[frame]), 0);
      const before = bands.reduce((sum, band) => sum + Math.max(0, band[frame - 1]), 0);
      const after = bands.reduce((sum, band) => sum + Math.max(0, band[frame + 1]), 0);
      if (value > before && value >= after) peaks.push({ time: frame / frameRate, weight: value });
    }
    let best = -Infinity;
    let bestBpm = section.bpm;
    let bestPhase = 0;
    const radius = section.end - section.start >= 4 ? 300 : 100;
    for (let offset = -radius; offset <= radius; offset++) {
      const bpm = section.bpm + offset / 100;
      let score = 0;
      let phase = 0;
      for (let harmonic = 1; harmonic <= 4; harmonic++) {
        let x = 0;
        let y = 0;
        for (const peak of peaks) {
          const angle = 2 * Math.PI * (peak.time - section.start) * bpm / 60 * harmonic;
          x += peak.weight * Math.cos(angle);
          y += peak.weight * Math.sin(angle);
        }
        score += Math.hypot(x, y) / harmonic;
        if (harmonic === 1) phase = Math.atan2(y, x);
      }
      if (score > best) {
        best = score;
        bestBpm = bpm;
        bestPhase = phase;
      }
    }
    if (section.end - section.start >= 4) section.bpm = bestBpm;
    const period = 60 / section.bpm;
    section.beatOffset = section.start + (bestPhase / (2 * Math.PI) + 1) % 1 * period;
  }
}

// src/analyzer.ts
var minLag = Math.floor(frameRate * 60 / 210);
var maxLag = Math.ceil(frameRate * 60 / 55);
function analyze(samples, sampleRate, fastGrid = false) {
  const duration = samples.length / sampleRate;
  const segments = fastGrid ? trackFastGrid(samples, sampleRate, duration, fastGrid === "lower" ? 75 : 150, fastGrid === "lower" ? 160 : 320) : trackStandardGrid(samples, sampleRate, duration);
  const onset = onsetEnvelope(samples, sampleRate);
  for (const segment of segments) {
    if (segment.beatOffset !== void 0) continue;
    const period = 60 / segment.bpm;
    const start = Math.max(0, Math.ceil(segment.start * frameRate));
    const end = Math.min(onset.length, Math.floor(segment.end * frameRate));
    const bins = Math.max(24, Math.round(period * frameRate));
    const phases = new Float64Array(bins);
    for (let frame = start; frame < end; frame++) {
      const phase = (frame / frameRate - segment.start) / period % 1;
      phases[Math.round(phase * bins) % bins] += onset[frame];
    }
    let best = 0;
    let bestScore = -Infinity;
    for (let bin = 0; bin < bins; bin++) {
      const score = phases[bin] + 0.5 * (phases[(bin + bins - 1) % bins] + phases[(bin + 1) % bins]);
      if (score > bestScore) {
        bestScore = score;
        best = bin;
      }
    }
    segment.beatOffset = segment.start + best / bins * period;
  }
  const longest = segments.reduce(
    (best, segment) => !best || segment.end - segment.start > best.end - best.start ? segment : best,
    void 0
  );
  if (fastGrid === "auto" && longest) {
    let factor = 1;
    while (longest.bpm * factor > 150) factor /= 2;
    while (longest.bpm * factor < 75) factor *= 2;
    for (const segment of segments) segment.bpm = Number((segment.bpm * factor).toFixed(2));
    return {
      duration,
      mainBpm: longest.bpm,
      segments,
      tempoAlternatives: [longest.bpm / 2, longest.bpm, longest.bpm * 2]
    };
  }
  for (const segment of segments) segment.bpm = Number(segment.bpm.toFixed(2));
  return { duration, mainBpm: longest?.bpm ?? null, segments };
}
function trackStandardGrid(samples, sampleRate, duration) {
  const novelty = onsetEnvelope(samples, sampleRate);
  return segmentPulses(estimatePulses(novelty), novelty, duration);
}
function onsetEnvelope(samples, sampleRate) {
  const hop = Math.max(1, Math.round(sampleRate / frameRate));
  const envelope = new Float64Array(Math.floor(samples.length / hop));
  const bassRate = 1 - Math.exp(-2 * Math.PI * 160 / sampleRate);
  const midRate = 1 - Math.exp(-2 * Math.PI * 1900 / sampleRate);
  let low = 0;
  let mid = 0;
  let previous = [0, 0, 0];
  for (let frame = 0; frame < envelope.length; frame++) {
    let bass = 0;
    let middle = 0;
    let treble = 0;
    for (let offset = 0; offset < hop; offset++) {
      const value = samples[frame * hop + offset];
      low += bassRate * (value - low);
      mid += midRate * (value - mid);
      bass += low * low;
      middle += (mid - low) ** 2;
      treble += (value - mid) ** 2;
    }
    const levels = [bass, middle, treble].map((power) => Math.log1p(100 * Math.sqrt(power / hop)));
    envelope[frame] = levels.reduce((sum, level, band) => sum + Math.max(0, level - previous[band]), 0);
    previous = levels;
  }
  return envelope;
}
function estimatePulses(envelope) {
  const window = 6 * frameRate;
  const step2 = frameRate / 2;
  const pulses = [];
  if (envelope.length < 2 * frameRate) return pulses;
  const lastStart = Math.max(0, envelope.length - window);
  for (let start = 0; ; start = Math.min(start + step2, lastStart)) {
    const end = Math.min(start + window, envelope.length);
    const scores = new Float64Array(maxLag + 2);
    let strongest = minLag;
    let bestScore = 0;
    for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
      scores[lag] = similarity(envelope, start, end, lag);
      if (lag < minLag || lag > maxLag) continue;
      const bpm = 60 * frameRate / lag;
      const weight = Math.exp(-0.25 * Math.log2(bpm / 120) ** 2);
      const score = scores[lag] * weight;
      if (score > bestScore) {
        bestScore = score;
        strongest = lag;
      }
    }
    if (bestScore >= 0.18) {
      const left = scores[strongest - 1];
      const center = scores[strongest];
      const right = scores[strongest + 1];
      const curvature = left - 2 * center + right;
      const offset = curvature < 0 ? Math.max(-0.5, Math.min(0.5, (left - right) / (2 * curvature))) : 0;
      pulses.push({ time: (start + end) / (2 * frameRate), bpm: 60 * frameRate / (strongest + offset), scores });
    }
    if (start === lastStart) return pulses;
  }
}
function median(values) {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return (values[middle] + values[Math.floor((values.length - 1) / 2)]) / 2;
}
function refineBoundary(envelope, estimate, before, after) {
  const span = Math.round(2 * frameRate);
  const oldLag = Math.round(60 * frameRate / before);
  const newLag = Math.round(60 * frameRate / after);
  let best = -Infinity;
  let result = estimate;
  const first = Math.max(span, Math.round((estimate - 2) * frameRate));
  const last = Math.min(envelope.length - span - 1, Math.round((estimate + 2) * frameRate));
  for (let frame = first; frame <= last; frame++) {
    const score = similarity(envelope, frame - span, frame + 1, oldLag) + similarity(envelope, frame, frame + span + 1, newLag) - Math.abs(frame / frameRate - estimate) * 2e-3;
    if (score > best) {
      best = score;
      result = frame / frameRate;
    }
  }
  return result;
}
function scoreAt(pulse, bpm) {
  const lag = 60 * frameRate / bpm;
  const radius = Math.max(1, Math.round(lag * 0.02));
  let score = 0;
  for (let offset = -radius; offset <= radius; offset++) {
    score = Math.max(score, pulse.scores[Math.round(lag) + offset] ?? 0);
  }
  return score;
}
function gridPhase(envelope, start, end, gridBpm) {
  const radiansPerFrame = 2 * Math.PI * gridBpm / (60 * frameRate);
  let x = 0;
  let y = 0;
  let weight = 0;
  for (let frame = Math.max(0, start); frame < Math.min(envelope.length, end); frame++) {
    const value = envelope[frame];
    x += value * Math.cos(frame * radiansPerFrame);
    y += value * Math.sin(frame * radiansPerFrame);
    weight += value;
  }
  return { angle: Math.atan2(y, x), coherence: weight ? Math.hypot(x, y) / weight : 0 };
}
function sharesGrid(envelope, time, before, after) {
  const subdivisions = [[1, 2], [1, 3], [1, 4], [2, 3], [3, 4]];
  const center = Math.round(time * frameRate);
  for (const [low, high] of subdivisions) {
    const [oldDivision, newDivision] = after > before ? [high, low] : [low, high];
    const oldGrid = before * oldDivision;
    const newGrid = after * newDivision;
    if (Math.abs(newGrid / oldGrid - 1) > 0.016) continue;
    const phaseBefore = gridPhase(envelope, center - 3 * frameRate, center, oldGrid);
    const phaseAfter = gridPhase(envelope, center, center + 3 * frameRate, oldGrid);
    const phaseDistance = Math.abs(Math.atan2(
      Math.sin(phaseAfter.angle - phaseBefore.angle),
      Math.cos(phaseAfter.angle - phaseBefore.angle)
    ));
    if (phaseBefore.coherence >= 0.48 && phaseAfter.coherence >= 0.48 && phaseDistance <= 1.1) {
      return true;
    }
  }
  return false;
}
function segmentPulses(pulses, envelope, duration) {
  if (!pulses.length) return [];
  const groups = [{ start: 0, readings: [pulses[0].bpm] }];
  for (let index = 1; index < pulses.length; index++) {
    const group = groups[groups.length - 1];
    const reference = median(group.readings.slice(-12));
    const reading = pulses[index];
    if (Math.abs(reading.bpm / reference - 1) < 0.042) {
      group.readings.push(reading.bpm);
      continue;
    }
    const next = pulses.slice(index, index + 6);
    if (next.length < 6 || next[5].time - reading.time > 2.65) continue;
    const candidate = median(next.map((pulse) => pulse.bpm));
    const matching = next.filter((pulse) => Math.abs(pulse.bpm / candidate - 1) < 0.026);
    if (matching.length < 5 || Math.abs(candidate / reference - 1) < 0.042) continue;
    const stronger = matching.filter(
      (pulse) => scoreAt(pulse, candidate) > Math.max(0.23, scoreAt(pulse, reference) * 1.22)
    );
    if (stronger.length < 4) continue;
    const estimate = (pulses[index - 1].time + reading.time) / 2;
    const boundary = refineBoundary(envelope, estimate, reference, candidate);
    if (boundary - group.start < 3 || duration - boundary < 2 || sharesGrid(envelope, boundary, reference, candidate)) continue;
    groups.push({ start: boundary, readings: [candidate] });
  }
  return groups.map((group, index) => ({
    start: group.start,
    end: groups[index + 1]?.start ?? duration,
    bpm: median(group.readings.slice())
  }));
}

// src/worker.ts
self.addEventListener("message", (event) => {
  try {
    const { samples, sampleRate, fastGrid } = event.data;
    self.postMessage({ result: analyze(samples, sampleRate, fastGrid) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
});
