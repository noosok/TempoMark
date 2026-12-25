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

// src/open-ramp.ts
function rises(samples, rate, from, to) {
  const size = Math.floor(to - from);
  const energy = new Float32Array(size), bass = energy.slice(), high = energy.slice(), score = energy.slice();
  let low = 0;
  const alpha = 1 - Math.exp(-2 * Math.PI * 125 / rate);
  for (let i = 0; i < size; i++) {
    let v = 0, e = 0, h = 0;
    const end = Math.round((from + i + 1) * rate / 1e3);
    for (let j = Math.round((from + i) * rate / 1e3); j < end; j++) {
      low += alpha * (samples[j] - low);
      v += samples[j] ** 2;
      e += low ** 2;
      h += (samples[j] - (samples[j - 1] ?? 0)) ** 2;
    }
    energy[i] = Math.sqrt(v);
    bass[i] = Math.sqrt(e);
    high[i] = Math.sqrt(h);
    if (i >= 6) score[i] = Math.max(0, high[i] - high[i - 6]) + 0.5 * (Math.max(0, energy[i] - energy[i - 6]) + Math.max(0, bass[i] - bass[i - 6]));
  }
  return score;
}
function follow(signal, initial, interval) {
  const points = [initial];
  let step2 = interval, slope = 0;
  for (let k = 1; k <= 192; k++) {
    const expected = points[k - 1] + step2 + slope;
    const radius = Math.max(6, Math.min(20, step2 * 0.05));
    if (expected + radius >= signal.length) break;
    let best = 0, at = 0;
    for (let j = Math.ceil(expected - radius); j <= expected + radius; j++) {
      const weight = signal[j] * (1 - 0.4 * ((j - expected) / radius) ** 2);
      if (weight > best) {
        best = weight;
        at = j;
      }
    }
    if (best <= 0) break;
    let higher = 0;
    for (let j = Math.round(at - step2 * 0.24); j <= at + step2 * 0.24; j++) {
      if (signal[j] > signal[at]) higher++;
    }
    if (higher > 2 || Math.abs(at - expected) > radius * 0.92) break;
    points.push(at);
    const n = Math.min(k, 4);
    const recent = (at - points[k - n]) / n;
    if (k >= 2 * n) {
      const previous = (points[k - n] - points[k - 2 * n]) / n;
      slope = (recent - previous) / n;
    }
    step2 = recent + slope * (n - 1) / 2;
    if (step2 < interval * 0.5 || step2 > interval * 2.5) break;
  }
  return points;
}
function refineOpenRamp(samples, rate, sections) {
  const anchor = sections.findLastIndex((s, i) => s.end - s.start >= 16 && i + 6 < sections.length);
  if (anchor < 0 || sections.length - anchor < 7) return;
  const left = sections[anchor];
  const direction = Math.sign(sections[anchor + 1].bpm - left.bpm);
  if (!direction || sections.slice(anchor + 1, anchor + 6).some((s, j) => (s.bpm - sections[anchor + j].bpm) * direction <= 0)) return;
  const period = 6e4 / left.bpm;
  const origin = (left.beatOffset ?? left.start) * 1e3;
  const start = origin + Math.round((left.end * 1e3 - origin) / period) * period;
  const from = Math.max(0, Math.floor(start - 1e3));
  const end = sections.at(-1).end * 1e3;
  if (end - start < 8 * period || end - start > 9e4) return;
  const signal = rises(samples, rate, from, end);
  let best;
  for (const division of [1, 2, 4]) {
    if (period / division < 90) continue;
    const points = follow(signal, start - from, period / division);
    const times2 = [start];
    let last = period;
    for (let k = division; k < points.length; k += division) {
      const t = from + points[k];
      const step2 = t - times2.at(-1);
      const change = (last - step2) * direction / last;
      if (change < -5e-3 || change > 0.1) break;
      times2.push(t);
      last = step2;
      if (times2.length < 11 || Math.abs(step2 / period - 1) < 0.1) continue;
      const join2 = sections.findIndex((s, j) => j > anchor + 4 && Math.abs(s.start * 1e3 - t) <= 25);
      const reachesEnd = end - t < 30;
      if (!reachesEnd && (join2 < 0 || sections[join2].end * 1e3 - t < 100)) continue;
      if (!best || times2.length > best.times.length) best = { times: times2.slice(), join: reachesEnd ? sections.length : join2 };
    }
  }
  if (!best) return;
  const { times, join } = best;
  const ramp = [];
  if (join === sections.length) times[times.length - 1] = end;
  else sections[join].start = sections[join].beatOffset = times.at(-1) / 1e3;
  for (let i = 1; i < times.length; i++) {
    const start2 = times[i - 1] / 1e3;
    ramp.push({
      start: start2,
      beatOffset: start2,
      end: times[i] / 1e3,
      bpm: Number((6e4 / (times[i] - times[i - 1])).toFixed(2))
    });
  }
  left.end = start / 1e3;
  sections.splice(anchor + 1, join - anchor - 1, ...ramp);
}

// src/pulse-check.ts
function attacks(samples, rate) {
  const energy = new Float32Array(Math.ceil(samples.length * 1e3 / rate));
  let maximum = 0;
  for (let ms = 0; ms < energy.length; ms++) {
    const end = Math.min(samples.length, Math.round((ms + 1) * rate / 1e3));
    let power = 0;
    for (let j = Math.round(ms * rate / 1e3); j < end; j++) power += samples[j] ** 2;
    energy[ms] = Math.sqrt(power);
    maximum = Math.max(maximum, energy[ms]);
  }
  const result = [];
  for (let ms = 0; ms < energy.length; ms++) {
    if (energy[ms] < maximum * 0.035 || energy[ms] <= (energy[ms + 1] ?? 0)) continue;
    let floor = 0;
    for (let j = Math.max(0, ms - 9); j < ms - 1; j++) floor = Math.max(floor, energy[j]);
    const strength = energy[ms] - floor;
    if (strength < maximum * 0.03 || strength <= 0) continue;
    const last = result.at(-1);
    if (last && ms - last.ms < 16) {
      if (last.strength >= strength) continue;
      result.pop();
    }
    result.push({ ms, strength });
  }
  return result;
}
function continuousPulse(events, duration) {
  if (events.length < 12) return;
  const counts = new Int32Array(1003);
  for (let i = 1; i < events.length; i++) {
    const gap = events[i].ms - events[i - 1].ms;
    if (gap >= 149 && gap <= 1001) counts[gap]++;
  }
  let mode = 0, support = 0;
  for (let i = 150; i <= 1e3; i++) {
    const n = counts[i - 1] + counts[i] + counts[i + 1];
    if (n > support) {
      support = n;
      mode = i;
    }
  }
  if (support < 8 || support < events.length * 0.12) return;
  let start = 0, beats = 0, elapsed2 = 0;
  for (let i = 1; i <= events.length; i++) {
    if (i < events.length && Math.abs(events[i].ms - events[i - 1].ms - mode) <= 3) continue;
    const length = i - 1 - start;
    if (length >= 4) {
      beats += length * length;
      elapsed2 += length * (events[i - 1].ms - events[start].ms);
    }
    start = i;
  }
  if (!beats) return;
  let period = elapsed2 / beats;
  let origin = events[0].ms;
  const span = events.at(-1).ms - origin;
  if (span < duration * 750 || support < 0.45 * span / period) return;
  for (let pass = 0; pass < 2; pass++) {
    let n = 0, x = 0, y = 0, xx = 0, xy = 0, last = -1;
    for (const { ms } of events) {
      const k = Math.round((ms - origin) / period);
      if (Math.abs(ms - origin - k * period) > (pass ? 6 : 14)) continue;
      if (k - last > 2) return;
      last = k;
      n++;
      x += k;
      y += ms;
      xx += k * k;
      xy += k * ms;
    }
    if (n < 12 || n < 0.96 * (1 + span / period)) return;
    period = (n * xy - x * y) / (n * xx - x * x);
    origin = (y - period * x) / n;
  }
  const bpm = Math.round(6e6 / period) / 100;
  if (bpm < 60 || bpm > 400) return;
  return { start: 0, end: duration, bpm, beatOffset: Math.max(0, origin / 1e3) };
}
function bassPhase(samples, rate, bpm) {
  const period = 6e4 / bpm;
  const bins = new Float64Array(Math.round(period));
  const levels = new Float64Array(Math.floor(samples.length * 200 / rate));
  const alpha = 1 - Math.exp(-2 * Math.PI * 150 / rate);
  let low = 0, smooth = 0;
  for (let i = 0; i < levels.length; i++) {
    const end = Math.round((i + 1) * rate / 200);
    for (let j = Math.round(i * rate / 200); j < end; j++) {
      low += alpha * (samples[j] - low);
      smooth += alpha * (low - smooth);
      levels[i] += smooth * smooth;
    }
    levels[i] = Math.sqrt(levels[i]);
    const weight = Math.max(0, levels[i] - (levels[i - 4] ?? 0));
    bins[Math.round(i * 5 % period) % bins.length] += weight;
  }
  const scores = bins.map((_, i) => {
    let score = 0;
    for (let j = -16; j <= 16; j++) score += bins[(i + j + bins.length) % bins.length];
    return score;
  });
  const peak = scores.indexOf(Math.max(...scores));
  const average = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  return {
    phase: peak - 12,
    strength: scores[peak],
    average,
    opposite: scores[Math.round((peak + period / 2) % period) % scores.length]
  };
}
function validateOutro(events, sections) {
  if (sections.length < 2) return;
  const last = sections.at(-1);
  const previous = sections.at(-2);
  const length = last.end - last.start;
  if (length > last.end * 0.2) return;
  const period = 60 / last.bpm;
  const silence = last.end - (events.at(-1)?.ms ?? 0) / 1e3;
  if (silence < Math.max(2 * period, length / 4)) return;
  const tail = events.filter((event) => event.ms >= last.start * 1e3);
  function support(bpm) {
    let best = 0;
    for (const harmonic of [1, 2, 4]) {
      let x = 0, y = 0, total = 0;
      for (const { ms, strength } of tail) {
        const angle = 2 * Math.PI * ms * bpm * harmonic / 6e4;
        x += strength * Math.cos(angle);
        y += strength * Math.sin(angle);
        total += strength;
      }
      best = Math.max(best, Math.hypot(x, y) / Math.max(1e-10, total));
    }
    return best;
  }
  if (length - silence >= 2 * period && tail.length >= 3 && (support(last.bpm) >= 0.15 || support(last.bpm) > support(previous.bpm))) return;
  previous.end = last.end;
  sections.pop();
}
function localRise(samples, rate, section) {
  const period = 6e4 / section.bpm;
  const anchor = (section.beatOffset ?? 0) * 1e3;
  const radius = Math.min(65, Math.floor(period / 8));
  const scores = Array.from({ length: 4 }, () => new Float64Array(2 * radius + 1));
  const lowScores = scores.map((row) => new Float64Array(row.length));
  const alpha = 1 - Math.exp(-2 * Math.PI * 145 / rate);
  let low = 0, smooth = 0;
  const history = new Float64Array(10), bass = new Float64Array(10);
  const length = Math.floor(samples.length * 1e3 / rate);
  for (let ms = 0; ms < length; ms++) {
    let power = 0, sub = 0;
    const end = Math.round((ms + 1) * rate / 1e3);
    for (let j = Math.round(ms * rate / 1e3); j < end; j++) {
      low += alpha * (samples[j] - low);
      smooth += alpha * (low - smooth);
      power += samples[j] ** 2;
      sub += smooth ** 2;
    }
    const delta = ms - anchor;
    const index = Math.round(delta - Math.round(delta / period) * period) + radius;
    const part = Math.floor(4 * ms / length);
    if (index >= 0 && index <= 2 * radius) {
      scores[part][index] += Math.max(0, Math.sqrt(power) - history[ms % 10]);
      lowScores[part][index] += Math.max(0, Math.sqrt(sub) - bass[ms % 10]);
    }
    history[ms % 10] = Math.sqrt(power);
    bass[ms % 10] = Math.sqrt(sub);
  }
  function consensus(rows, limit) {
    const votes = rows.map((row) => {
      const values = row.map((_, i) => {
        if (Math.abs(i - radius) > limit) return 0;
        let sum = 0;
        for (let j = i - 5; j <= i + 5; j++) sum += row[j] ?? 0;
        return sum;
      });
      const peak = values.indexOf(Math.max(...values));
      return values[peak] > 1.4 * values[radius] ? peak - radius : NaN;
    });
    for (const center of votes) {
      const group = votes.filter((x) => Math.abs(x - center) <= 5).sort((a, b) => a - b);
      if (group.length >= 3) return group[Math.floor(group.length / 2)];
    }
  }
  const shift = consensus(scores, 45);
  if (shift !== void 0 && Math.abs(shift) >= 8 && anchor + shift >= 0) {
    section.beatOffset = (anchor + shift) / 1e3;
  } else {
    const bassShift = consensus(lowScores, 60);
    if (bassShift !== void 0 && bassShift > 25) section.previewDelayMs = bassShift - 10;
  }
}
function checkPulse(samples, rate, sections, duration) {
  const events = attacks(samples, rate);
  const pulse = continuousPulse(events, duration);
  if (pulse) {
    sections.splice(0, sections.length, pulse);
    return;
  }
  if (sections.length > 1) {
    validateOutro(events, sections);
    return;
  }
  if (sections.length !== 1 || duration < 12 || events.length < 12) return;
  const section = sections[0];
  let bass = bassPhase(samples, rate, section.bpm);
  const integer = Math.round(section.bpm);
  if (integer !== section.bpm && Math.abs(integer - section.bpm) <= 0.02) {
    const rounded = bassPhase(samples, rate, integer);
    if (rounded.strength > bass.strength * 1.08 && rounded.strength > rounded.average * 1.6) {
      section.bpm = integer;
      bass = rounded;
    }
  }
  alignBass(section, bass, events[0].ms, duration);
  if (duration >= 30 && events.length > duration * 8) localRise(samples, rate, section);
}
function alignBass(section, bass, first, duration) {
  if (bass.strength <= 2 * bass.average || bass.strength < 1.1 * bass.opposite) return;
  const period = 6e4 / section.bpm;
  const phase = (section.beatOffset ?? 0) * 1e3;
  const delta = bass.phase - phase;
  const error = delta - Math.round(2 * delta / period) * period / 2;
  if (Math.abs(error) > period / 8) return;
  const anchor = bass.phase + Math.ceil((first - 25 - bass.phase) / period) * period;
  if (anchor < duration * 1e3) section.beatOffset = Math.max(0, anchor / 1e3);
}

// src/phase-break.ts
function repeatedHits(samples, rate, section) {
  const size = Math.floor((section.end - section.start) * 4e3);
  const audio = new Float32Array(size);
  const energy = new Float64Array(size + 1);
  for (let i = 0; i < size; i++) {
    audio[i] = samples[Math.round((section.start + i / 4e3) * rate)] ?? 0;
    energy[i + 1] = energy[i] + audio[i] ** 2;
  }
  const length = 240;
  const meanPower = energy[size] / size;
  if (meanPower < 1e-10) return [];
  const seeds = [];
  for (let i = 140; i + length < size; i += 4) {
    const before = energy[i] - energy[i - 140];
    const after = energy[i + 140] - energy[i];
    const score = after / (before + 20 * meanPower);
    if (score < 2) continue;
    const last = seeds.at(-1);
    if (last && i - last.index < 520) {
      if (score <= last.score) continue;
      seeds.pop();
    }
    seeds.push({ index: i, score });
  }
  function correlation(i, j) {
    const norm = (energy[i + length] - energy[i]) * (energy[j + length] - energy[j]);
    if (norm < 1e-12) return 0;
    let dot = 0;
    for (let k = 0; k < length; k++) dot += audio[i + k] * audio[j + k];
    return dot / Math.sqrt(norm);
  }
  const beat = 24e4 / section.bpm;
  let seed = -1;
  for (const { index } of seeds.sort((a, b) => b.score - a.score).slice(0, 40)) {
    let count = 0;
    for (let multiple = -8; multiple <= 8; multiple++) {
      if (!multiple) continue;
      const at = index + Math.round(beat * multiple);
      if (at < 10 || at + length + 10 >= size) continue;
      for (let j = at - 10; j <= at + 10; j++) {
        if (correlation(index, j) >= 0.72) {
          count++;
          break;
        }
      }
    }
    if (count >= 4) {
      seed = index;
      break;
    }
  }
  if (seed < 0) return [];
  const hits = [];
  let strength = 0;
  for (let i = 0; i + length <= size; i++) {
    const score = correlation(seed, i);
    if (score < 0.72) continue;
    if (hits.length && i / 4 - hits.at(-1) < 100) {
      if (score <= strength) continue;
      hits.pop();
    }
    hits.push(i / 4);
    strength = score;
  }
  return hits;
}
function residual(value, period) {
  return value - Math.round(value / period) * period;
}
function cluster(hits, period) {
  const bins = new Int32Array(Math.round(period));
  for (const t of hits) bins[Math.round(t % period) % bins.length]++;
  const votes = bins.map((_, i) => {
    let n = 0;
    for (let j = -2; j <= 2; j++) n += bins[(i + j + bins.length) % bins.length];
    return n;
  });
  const center = votes.indexOf(Math.max(...votes));
  const aligned = hits.filter((t) => Math.abs(residual(t - center, period)) < 3);
  const start = aligned.findIndex((t, i) => aligned[i + 3] - t <= 5 * period);
  if (start < 0) return { phase: center, aligned: [] };
  aligned.splice(0, start);
  const mean = aligned.reduce((sum, t) => sum + residual(t - center, period), 0) / aligned.length;
  return { phase: center + mean, aligned };
}
function reset(hits, bpm, duration) {
  const period = 6e4 / bpm;
  const one = cluster(hits, period);
  if (one.aligned.length < 16) return;
  const remaining = hits.filter((t) => Math.abs(residual(t - one.phase, period / 2)) > 8);
  if (remaining.length < 16) return;
  const two = cluster(remaining, period);
  if (two.aligned.length < 16) return;
  const shift = Math.abs(residual(two.phase - one.phase, period / 2));
  if (shift < 30 || [3, 4, 6, 8, 12].some((div) => Math.abs(residual(shift, period / div)) < 6)) return;
  const [before, after] = one.aligned[0] < two.aligned[0] ? [one, two] : [two, one];
  const boundary = after.aligned[0];
  if (boundary - before.aligned.at(-1) < 3 * period) return;
  for (const group of [before, after]) {
    const first = group.aligned[0], last = group.aligned.at(-1);
    if (last - first < 20 * period) return;
    const local = hits.filter((t) => t >= first && t <= last);
    const consistent = local.filter((t) => Math.abs(residual(t - group.phase, period / 2)) < 4);
    if (consistent.length < local.length * 0.75) return;
    const delta = last - first;
    if (Math.abs(residual(delta, period)) > 3) return;
    const third = Math.floor(group.aligned.length / 3);
    const error = (times) => times.reduce((sum, t) => sum + residual(t - group.phase, period), 0) / times.length;
    if (Math.abs(error(group.aligned.slice(0, third)) - error(group.aligned.slice(-third))) > 2) return;
  }
  if (before.aligned[0] > duration * 0.3 || after.aligned.at(-1) < duration * 0.7) return;
  if (before.aligned.length + after.aligned.length < hits.length * 0.5) return;
  return { bpm, phase: before.phase, boundary };
}
function refinePhaseBreaks(samples, rate, sections) {
  for (let i = sections.length - 1; i >= 0; i--) {
    const s = sections[i];
    const duration = (s.end - s.start) * 1e3;
    if (duration < 5e4 || s.bpm < 60 || s.bpm > 240) continue;
    const hits = repeatedHits(samples, rate, s);
    if (hits.length < 32) continue;
    let result = reset(hits, s.bpm, duration);
    const integer = Math.round(s.bpm);
    if (!result && Math.abs(integer - s.bpm) < 0.05 && integer !== s.bpm) {
      result = reset(hits, integer, duration);
    }
    if (!result) continue;
    const { bpm, phase, boundary } = result;
    if (i > 0 && Math.abs(residual(phase, 6e4 / bpm)) > 4) continue;
    const start = s.start + boundary / 1e3;
    sections.splice(i + 1, 0, { start, beatOffset: start, end: s.end, bpm });
    s.bpm = bpm;
    s.end = start;
    if (!i) {
      const period = 6e4 / bpm;
      const offset = phase > period - 1 ? 0 : Math.max(0, phase);
      s.beatOffset = s.start + offset / 1e3;
    }
    delete s.previewDelayMs;
  }
}

// src/tempo-ramp.ts
function attackContrast(samples, rate) {
  const size = Math.floor(samples.length * 1e3 / rate);
  const sub = new Float64Array(size + 1);
  const broadband = new Float64Array(size + 1);
  let low = 0, bass = 0;
  const alpha = 1 - Math.exp(-2 * Math.PI * 160 / rate);
  for (let i = 0; i < size; i++) {
    const end = Math.round((i + 1) * rate / 1e3);
    let power = 0, full = 0;
    for (let j = Math.round(i * rate / 1e3); j < end; j++) {
      low += alpha * (samples[j] - low);
      bass += alpha * (low - bass);
      power += bass ** 2;
      full += samples[j] ** 2;
    }
    broadband[i + 1] = broadband[i] + Math.sqrt(full);
    sub[i + 1] = sub[i] + Math.sqrt(power);
  }
  const scores = new Float64Array(size);
  for (let i = 70; i < size - 110; i++) {
    const u = broadband[i] - broadband[i - 70], v = broadband[i + 70] - broadband[i];
    if (u < 0.1 * v) {
      const prior = broadband[i] - broadband[i - 5];
      const next = broadband[i + 5] - broadband[i];
      scores[i] = 2 * (next - prior) / (next + prior + 0.1);
      continue;
    }
    const left = (sub[i + 20] - sub[i]) * 3, right = sub[i + 100] - sub[i + 40];
    scores[i] = Math.max(-1, Math.min(1, 5 * (v - u) / (v + u + 0.1))) + Math.max(-1, Math.min(1, (right - left) / (right + left + 0.1)));
  }
  return scores;
}
function elapsed(k, n, a, b, byTime) {
  if (byTime) {
    const instantaneous = Math.sqrt(a * a + (b * b - a * a) * k / n);
    return 12e4 * k / (a + instantaneous);
  }
  const slope = (b - a) / n;
  return 6e4 * Math.log1p(k * slope / a) / slope;
}
function fit(scores, a, b, first, last, byTime) {
  let best = -Infinity, start = 0, count = 0;
  const before = 6e4 / a, after = 6e4 / b;
  const estimate = (last - first) / elapsed(1, 1, a, b, byTime);
  for (let n = 16; n <= 160; n += 4) {
    if (Math.abs(n - estimate) > 28) continue;
    const span2 = elapsed(n, n, a, b, byTime);
    const offsets = Array.from({ length: n + 32 }, (_, i) => {
      const k = i - 16;
      return Math.round(k < 0 ? k * before : k > n ? span2 + (k - n) * after : elapsed(k, n, a, b, byTime));
    });
    const from = Math.ceil(Math.max(16 * before, first - 6e3, last - span2 - 3e3));
    const to = Math.min(first + 2e3, last - span2 + 6e3, scores.length - span2 - 16 * after);
    for (let t = from; t <= to; t++) {
      let total = 0;
      for (const offset of offsets) total += scores[t + offset];
      const score = total / offsets.length;
      if (score > best) {
        best = score;
        start = t;
        count = n;
      }
    }
  }
  let adjustment = 0;
  if (best < 0.48) return;
  const span = elapsed(count, count, a, b, byTime);
  const seed = start;
  for (let drift = -20; drift <= 20; drift++) {
    for (let t = seed - 15; t <= seed + 15; t++) {
      let total = 0;
      for (let k = -16; k < count + 16; k++) {
        const ms = k < 0 ? k * before : k > count ? span + drift + (k - count) * after : elapsed(k, count, a, b, byTime) + drift * k / count;
        total += scores[Math.round(t + ms)] ?? 0;
      }
      const score = total / (count + 32);
      if (score > best) {
        best = score;
        start = t;
        adjustment = drift;
      }
    }
  }
  return { start, count, best, adjustment, byTime };
}
function beatScore(scores, sections, from, to) {
  let total = 0, beats = 0;
  for (const section of sections) {
    const step2 = 6e4 / section.bpm;
    const origin = (section.beatOffset ?? section.start) * 1e3;
    const first = Math.max(0, Math.ceil((from - origin) / step2 - 1e-6));
    for (let t = origin + first * step2; t < Math.min(to, section.end * 1e3) - 0.1; t += step2) {
      total += scores[Math.round(t)] ?? 0;
      beats++;
    }
  }
  return total / Math.max(1, beats);
}
function plateauBpm(bpm) {
  return Math.abs(Math.round(bpm) - bpm) <= 0.1 ? Math.round(bpm) : bpm;
}
function refineRamps(samples, rate, sections) {
  const anchors = sections.filter((s) => s.end - s.start >= 12);
  let scores;
  for (let i = 1; i < anchors.length; i++) {
    const left = anchors[i - 1], right = anchors[i];
    const lo = sections.indexOf(left), hi = sections.indexOf(right);
    if (hi - lo < 4 || right.start - left.end > 90) continue;
    const a = plateauBpm(left.bpm), b = plateauBpm(right.bpm);
    const direction = Math.sign(b - a);
    const middle = sections.slice(lo + 1, hi + 1);
    const reversals = middle.filter((s, j) => (s.bpm - sections[lo + j].bpm) * direction <= 0);
    if (Math.abs(b - a) < 10 || reversals.length > Math.floor(middle.length / 5) || middle.some((s) => s.bpm < Math.min(a, b) - 2 || s.bpm > Math.max(a, b) + 2)) continue;
    scores ??= attackContrast(samples, rate);
    const beatFit = fit(scores, a, b, left.end * 1e3, right.start * 1e3, false);
    const timeFit = fit(scores, a, b, left.end * 1e3, right.start * 1e3, true);
    const result = timeFit && (!beatFit || timeFit.best > beatFit.best + 0.02) ? timeFit : beatFit;
    if (!result) continue;
    const { start, count, adjustment, byTime } = result;
    const at = (beat) => start + elapsed(beat, count, a, b, byTime) + adjustment * beat / count;
    const end = at(count);
    if (start < left.start * 1e3 + 8 * 6e4 / a || end > right.end * 1e3 - 8 * 6e4 / b) continue;
    const ramp = [];
    for (let k = 0; k < count; k += 4) {
      const t = at(k), next = at(k + 4);
      ramp.push({
        start: t / 1e3,
        beatOffset: t / 1e3,
        end: next / 1e3,
        bpm: Number((24e4 / (next - t)).toFixed(2))
      });
    }
    const mid = at(count / 2);
    const supported = [[start, mid], [mid, end]].every(([from, to]) => {
      const measured = beatScore(scores, ramp, from, to);
      return measured > 0.35 && measured > beatScore(scores, sections, from, to) + 0.12;
    });
    if (!supported) continue;
    const period = 6e4 / a;
    const origin = (left.beatOffset ?? left.start) * 1e3;
    const aligned = start - Math.round((start - origin) / period) * period;
    if (Math.abs(aligned - origin) > Math.min(75, period / 5)) continue;
    if (lo === 0) left.beatOffset = (aligned < 0 ? aligned + period : aligned) / 1e3;
    else if (Math.abs(aligned - origin) > 10) continue;
    left.bpm = a;
    left.end = start / 1e3;
    right.bpm = b;
    right.start = right.beatOffset = end / 1e3;
    sections.splice(lo + 1, hi - lo - 1, ...ramp);
  }
}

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
    checkPulse(samples, sampleRate, segments, duration);
    refineRamps(samples, sampleRate, segments);
    const main = segments.reduce((best, s) => s.end - s.start > best.end - best.start ? s : best);
    refinePhaseBreaks(samples, sampleRate, segments);
    refineOpenRamp(samples, sampleRate, segments);
    const mainBpm = main.bpm;
    return {
      duration,
      mainBpm,
      segments,
      tempoAlternatives: [mainBpm / 2, mainBpm, mainBpm * 2]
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
    self.postMessage({
      result: analyze(samples, sampleRate, fastGrid),
      events: attacks(samples, sampleRate),
      signal: rises(samples, sampleRate, 0, samples.length * 1e3 / sampleRate)
    });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
});
