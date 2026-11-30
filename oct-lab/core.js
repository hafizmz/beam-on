/* OCT Lab core: phantoms, parallel-beam optical CT acquisition, filtered back projection and analysis.
   Units: lengths in mm, attenuation coefficients in mm^-1 internally (shown as cm^-1), dose in Gy.
   Works in the browser (window.OCT) and in Node (module.exports) for testing. */
(function (root) {
'use strict';
const OCT = {};

/* ---------- geometry ---------- */
OCT.makeGrid = (N, fov) => ({ N, fov, px: fov / N, c: (N - 1) / 2 });

/* Error function (Abramowitz–Stegun 7.1.26, |err| < 1.5e-7). */
function erf(x) {
  const s = x < 0 ? -1 : 1; x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
OCT.erf = erf;

/* Proton depth dose in water (mm), Bragg–Kleeman R = a E^p with range straggling and beam energy spread.
   Pristine curve ~ (R - z)^(1/p - 1), convolved with a Gaussian: straggling sigma = 0.012 R^0.935 (R in cm),
   added in quadrature to a range spread from the beam's energy spread (about 1.2 mm), so the distal fall-off looks clinical. */
OCT.braggCurve = (rangeMm, zMax, dz, spreadMm = 1.2) => {
  const p = 1.77, n = Math.round(zMax / dz) + 1;
  const sig = Math.hypot(10 * 0.012 * Math.pow(rangeMm / 10, 0.935), spreadMm);
  const raw = new Float64Array(n), out = new Float64Array(n);
  for (let i = 0; i < n; i++) { const z = i * dz; raw[i] = z < rangeMm ? Math.pow(Math.max(rangeMm - z, dz / 2), 1 / p - 1) : 0; }
  const k = Math.ceil(4 * sig / dz);
  for (let i = 0; i < n; i++) {
    let s = 0, w = 0;
    for (let j = -k; j <= k; j++) { const ii = i + j; if (ii < 0 || ii >= n) continue; const g = Math.exp(-0.5 * (j * dz / sig) ** 2); s += raw[ii] * g; w += g; }
    out[i] = s / w;
  }
  return out;
};

/* Spread-out Bragg peak between proximal and distal depths: weights iterated so the plateau is flat. */
OCT.sobp = (prox, dist, zMax, dz) => {
  const ranges = []; for (let r = prox; r <= dist + 1e-9; r += 2) ranges.push(r);
  const curves = ranges.map(r => OCT.braggCurve(r, zMax, dz));
  const n = curves[0].length, w = ranges.map(() => 1);
  const idx = ranges.map(r => Math.min(n - 1, Math.round(r / dz) - 1));
  for (let it = 0; it < 200; it++) {
    const tot = new Float64Array(n);
    curves.forEach((c, k) => { for (let i = 0; i < n; i++) tot[i] += w[k] * c[i]; });
    let mean = 0; idx.forEach(i => { mean += tot[i]; }); mean /= idx.length;
    idx.forEach((i, k) => { w[k] = Math.max(0, w[k] * Math.pow(mean / tot[i], 0.8)); });
  }
  const tot = new Float64Array(n);
  curves.forEach((c, k) => { for (let i = 0; i < n; i++) tot[i] += w[k] * c[i]; });
  return tot;
};

/* Phantoms return a dose map (Gy) inside a cylindrical sample of radius R, plus metadata. */
OCT.PHANTOMS = {
  calibration: { name: 'Calibration phantom', note: 'Five inserts of known dose (1, 2, 4, 6 and 8 Gy) in an unirradiated sample.' },
  resolution: { name: 'Resolution phantom', note: 'A 5 Gy disc for edge (MTF) analysis and bar groups from 0.4 to 1.2 line pairs per mm.' },
  proton: { name: 'Proton sample (SOBP)', note: 'A 20 mm wide proton field entering from the top, spread-out Bragg peak from 25 to 40 mm depth, 4 Gy plateau.' },
  pristine: { name: 'Proton sample (pristine peak)', note: 'A 20 mm wide single-energy proton field entering from the top, range 40 mm, 6 Gy at the peak.' },
  uniform: { name: 'Uniform sample', note: 'A sample irradiated to a uniform 4 Gy: use it for noise, uniformity and ring artefacts.' }
};
OCT.SAMPLE_R = 30;

OCT.phantom = (key, g) => {
  const { N, px, c } = g, R = OCT.SAMPLE_R, D = new Float64Array(N * N), inside = new Uint8Array(N * N);
  const X = i => (i - c) * px, Y = j => (j - c) * px; // y grows downwards (beam enters from the top)
  let depthDose = null, dz = 0.1;
  if (key === 'proton' || key === 'pristine') {
    depthDose = key === 'proton' ? OCT.sobp(25, 40, 2 * R + 5, dz) : OCT.braggCurve(40, 2 * R + 5, dz);
    let norm = 0;
    if (key === 'proton') { let s = 0, n = 0; for (let z = 28; z <= 37; z += dz) { s += depthDose[Math.round(z / dz)]; n++; } norm = 4 / (s / n); }
    else { let m = 0; for (const v of depthDose) m = Math.max(m, v); norm = 6 / m; }
    depthDose = depthDose.map(v => v * norm);
  }
  const bars = [0.4, 0.6, 0.8, 1.0, 1.2];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = X(i), y = Y(j), k = j * N + i;
    if (x * x + y * y > R * R) continue;
    inside[k] = 1;
    let d = 0;
    if (key === 'calibration') {
      const doses = [1, 2, 4, 6, 8];
      doses.forEach((dv, m) => { const a = -Math.PI / 2 + m * 2 * Math.PI / 5, cx = 16 * Math.cos(a), cy = 16 * Math.sin(a); if ((x - cx) ** 2 + (y - cy) ** 2 <= 5.5 * 5.5) d = dv; });
    } else if (key === 'resolution') {
      if (x * x + (y - 11) ** 2 <= 12 * 12) d = 5;
      // bar groups: 3 bars each, centred along y = -14 mm
      let x0 = -24;
      for (const f of bars) {
        const w = 1 / (2 * f), len = 6 * w;
        if (x >= x0 && x < x0 + len && Math.abs(y + 14) <= 4) { const m = Math.floor((x - x0) / w); if (m % 2 === 0) d = 5; }
        x0 += len + 2.5;
      }
    } else if (key === 'proton' || key === 'pristine') {
      const depth = y + R, w = 20, sig = 1.5;
      const lat = 0.5 * (erf((x + w / 2) / (Math.SQRT2 * sig)) - erf((x - w / 2) / (Math.SQRT2 * sig)));
      const di = Math.round(depth / dz);
      d = lat * (di >= 0 && di < depthDose.length ? depthDose[di] : 0);
    } else if (key === 'uniform') d = 4;
    D[k] = d;
  }
  return { D, inside, depthDose, dz };
};

/* Attenuation map (mm^-1) relative to the matching liquid, because the flood (reference) scan is taken through the liquid.
   muBase is how much more the unirradiated gel attenuates than the liquid; dose adds kDose * D inside the sample. */
OCT.muMap = (ph, muBase, kDose) => {
  const mu = new Float64Array(ph.D.length);
  for (let i = 0; i < mu.length; i++) mu[i] = ph.inside[i] ? muBase + kDose * ph.D[i] : 0;
  return mu;
};

function bilinear(img, N, fx, fy) {
  if (fx < 0 || fy < 0 || fx > N - 1 || fy > N - 1) return 0;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(x0 + 1, N - 1), y1 = Math.min(y0 + 1, N - 1);
  const ax = fx - x0, ay = fy - y0;
  return (img[y0 * N + x0] * (1 - ax) + img[y0 * N + x1] * ax) * (1 - ay) + (img[y1 * N + x0] * (1 - ax) + img[y1 * N + x1] * ax) * ay;
}
OCT.bilinear = bilinear;

/* Angles in radians over the chosen range. */
OCT.angles = (nProj, rangeDeg) => { const a = []; const r = rangeDeg * Math.PI / 180; for (let k = 0; k < nProj; k++) a.push(k * r / nProj); return a; };

/* Line integrals p(theta, t) = sum mu ds, parallel beam, one detector bin per pixel, ray step of half a pixel. */
OCT.project = (mu, g, angles) => {
  const { N, px, c } = g, nA = angles.length, P = new Float64Array(nA * N), step = 0.5;
  for (let a = 0; a < nA; a++) {
    const cs = Math.cos(angles[a]), sn = Math.sin(angles[a]);
    for (let t = 0; t < N; t++) {
      const tt = t - c; let s = 0;
      for (let u = -c - 1; u <= c + 1; u += step) {
        // ray direction is (-sin, cos); detector axis is (cos, sin)
        s += bilinear(mu, N, c + tt * cs - u * sn, c + tt * sn + u * cs);
      }
      P[a * N + t] = s * step * px;
    }
  }
  return P;
};

/* Deterministic PRNG so a scan can be repeated exactly. */
OCT.rng = seed => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

/* Camera model: I = I0*exp(-p) (+ stray light), shot noise, read noise, bit depth, optional uncorrected defect and refraction loss.
   Returns measured projections p = ln(I0/I) and the raw intensities for display. */
OCT.acquire = (P, g, nA, o) => {
  const { N, px, c } = g, r = OCT.rng(o.seed || 7);
  const full = Math.pow(2, o.bits) - 1, I0 = 0.9 * full; // flood at 90% of full scale
  const gainE = o.electronsPerCount || 4;                 // electrons per grey level
  const Pm = new Float64Array(nA * N), I = new Float64Array(nA * N);
  // o.defect: true puts a slightly dead detector pixel pair at 18 mm and -7 mm from the axis (flat-field does not correct it)
  const defect = o.defect ? [Math.round(c + 18 / px), Math.round(c - 7 / px)] : [];
  for (let a = 0; a < nA; a++) for (let t = 0; t < N; t++) {
    const k = a * N + t, tmm = (t - c) * px;
    let trans = Math.exp(-P[k]);
    if (o.refraction > 0) { const edge = Math.abs(Math.abs(tmm) - OCT.SAMPLE_R); if (Math.abs(tmm) < OCT.SAMPLE_R + 0.5 && edge < o.refraction) trans *= 0.15 + 0.85 * (edge / o.refraction); }
    let signal = I0 * (trans + o.stray);
    if (defect.includes(t)) signal *= 0.94;
    const e = signal * gainE * o.frames;                    // electrons summed over averaged frames
    let meas = (e + gauss(r) * Math.sqrt(e + o.frames * o.read * o.read)) / (gainE * o.frames);
    meas = Math.round(Math.min(full, Math.max(0, meas)));
    I[k] = meas;
    const flood = I0 * (1 + o.stray);  // flood (liquid-only) image, also lifted by stray light
    Pm[k] = Math.log(flood / Math.max(meas, 0.5));
  }
  return { Pm, I, I0, full };
};

/* ---------- FFT (radix-2, in place) ---------- */
function fft(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = 2 * Math.PI / len * (inv ? 1 : -1), wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ur = re[i + j], ui = im[i + j], k = i + j + len / 2;
        const vr = re[k] * cr - im[k] * ci, vi = re[k] * ci + im[k] * cr;
        re[i + j] = ur + vr; im[i + j] = ui + vi; re[k] = ur - vr; im[k] = ui - vi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
OCT.fft = fft;

/* Frequency response of the reconstruction filter: FFT of the band-limited spatial ramp (Ram-Lak) times a window. */
OCT.filterResponse = (M, tau, kind, cutoff) => {
  const re = new Float64Array(M), im = new Float64Array(M);
  for (let n = -M / 2; n < M / 2; n++) {
    const i = (n + M) % M;
    re[i] = n === 0 ? 1 / (4 * tau * tau) : (n % 2 ? -1 / (n * n * Math.PI * Math.PI * tau * tau) : 0);
  }
  fft(re, im, false);
  const H = new Float64Array(M);
  for (let i = 0; i < M; i++) {
    const f = Math.min(i, M - i) / M * 2; // 0..1 of Nyquist
    let w = 1;
    if (kind === 'shepp') w = f === 0 ? 1 : Math.sin(Math.PI * f / 2) / (Math.PI * f / 2);
    else if (kind === 'hann') w = 0.5 + 0.5 * Math.cos(Math.PI * f);
    else if (kind === 'cosine') w = Math.cos(Math.PI * f / 2);
    if (f > cutoff) w = 0;
    H[i] = re[i] * tau * w; // tau: convolution sum to integral
  }
  return H;
};

/* Filter every projection; kind 'none' gives plain (unfiltered) back projection. */
OCT.filterSino = (Pm, g, nA, kind, cutoff) => {
  const { N, px } = g;
  if (kind === 'none') return Float64Array.from(Pm);
  let M = 1; while (M < 2 * N) M <<= 1;
  const H = OCT.filterResponse(M, px, kind, cutoff), Q = new Float64Array(nA * N);
  const re = new Float64Array(M), im = new Float64Array(M);
  for (let a = 0; a < nA; a++) {
    re.fill(0); im.fill(0);
    for (let t = 0; t < N; t++) re[t] = Pm[a * N + t];
    fft(re, im, false);
    for (let i = 0; i < M; i++) { re[i] *= H[i]; im[i] *= H[i]; }
    fft(re, im, true);
    for (let t = 0; t < N; t++) Q[a * N + t] = re[t];
  }
  return Q;
};

/* Back projection over the first nUse angles (nUse lets the lab animate it). Result in mm^-1. */
OCT.backproject = (Q, g, angles, rangeDeg, nUse, filtered) => {
  const { N, px, c } = g, nA = angles.length, out = new Float64Array(N * N);
  const use = nUse == null ? nA : nUse;
  const dTheta = rangeDeg * Math.PI / 180 / nA, scale = dTheta * Math.PI / (rangeDeg * Math.PI / 180);
  for (let a = 0; a < use; a++) {
    const cs = Math.cos(angles[a]), sn = Math.sin(angles[a]), row = a * N;
    for (let j = 0; j < N; j++) {
      const y = j - c;
      for (let i = 0; i < N; i++) {
        const t = (i - c) * cs + y * sn + c;
        const t0 = Math.floor(t);
        if (t0 < 0 || t0 >= N - 1) continue;
        const f = t - t0;
        out[j * N + i] += Q[row + t0] * (1 - f) + Q[row + t0 + 1] * f;
      }
    }
  }
  // Filtered: proper FBP scaling. Unfiltered: normalise by path length so values stay on a readable scale.
  const s = filtered ? scale : 1 / (use * N * px);
  for (let i = 0; i < out.length; i++) out[i] *= s;
  return out;
};

OCT.reconstruct = (Pm, g, angles, rangeDeg, kind, cutoff) => {
  const Q = OCT.filterSino(Pm, g, angles.length, kind, cutoff);
  return OCT.backproject(Q, g, angles, rangeDeg, null, kind !== 'none');
};

/* ---------- analysis ---------- */
OCT.roiStats = (img, g, cxmm, cymm, rmm) => {
  const { N, px, c } = g; let n = 0, s = 0, s2 = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i - c) * px - cxmm, y = (j - c) * px - cymm;
    if (x * x + y * y <= rmm * rmm) { const v = img[j * N + i]; n++; s += v; s2 += v * v; }
  }
  const mean = n ? s / n : NaN, sd = n > 1 ? Math.sqrt(Math.max(0, (s2 - n * mean * mean) / (n - 1))) : NaN;
  return { n, mean, sd };
};

OCT.profile = (img, g, x0, y0, x1, y1) => {
  const { N, px, c } = g, len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / (px / 2)));
  const d = [], v = [];
  for (let k = 0; k <= n; k++) { const f = k / n, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f; d.push(f * len); v.push(bilinear(img, N, x / px + c, y / px + c)); }
  return { d, v };
};

/* Least-squares straight line. */
OCT.linfit = (xs, ys) => {
  const n = xs.length; let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]; syy += ys[i] * ys[i]; }
  const m = (n * sxy - sx * sy) / (n * sxx - sx * sx), b = (sy - m * sx) / n;
  const r2 = Math.pow(n * sxy - sx * sy, 2) / ((n * sxx - sx * sx) * (n * syy - sy * sy));
  return { m, b, r2 };
};

/* Calibration from the five inserts of the calibration phantom: mean delta-mu in each insert against dose. */
OCT.CAL_INSERTS = [1, 2, 4, 6, 8].map((d, m) => { const a = -Math.PI / 2 + m * 2 * Math.PI / 5; return { dose: d, x: 16 * Math.cos(a), y: 16 * Math.sin(a) }; });
OCT.fitCalibration = (dmu, g) => {
  const pts = OCT.CAL_INSERTS.map(p => ({ dose: p.dose, ...OCT.roiStats(dmu, g, p.x, p.y, 3.5) }));
  const bg = OCT.roiStats(dmu, g, 0, 0, 5);
  const xs = [0, ...pts.map(p => p.dose)], ys = [bg.mean, ...pts.map(p => p.mean)];
  return { pts: [{ dose: 0, ...bg }, ...pts], fit: OCT.linfit(xs, ys) };
};

/* Edge-based MTF from a disc of radius rDisc centred at (cx, cy): oversampled radial ESF, LSF, then DFT. */
OCT.mtfFromDisc = (img, g, cx, cy, rDisc) => {
  const { N, px, c } = g, bin = px / 8, half = 3; // +-3 mm around the edge
  const nb = Math.round(2 * half / bin), s = new Float64Array(nb), w = new Float64Array(nb);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i - c) * px - cx, y = (j - c) * px - cy, r = Math.hypot(x, y) - rDisc;
    if (Math.abs(r) >= half) continue;
    // keep the lower half of the disc only, away from the bar groups
    if (y < -rDisc * 0.2) continue;
    const b = Math.floor((r + half) / bin); s[b] += img[j * N + i]; w[b]++;
  }
  const esf = [], rr = [];
  for (let b = 0; b < nb; b++) if (w[b] > 0) { esf.push(s[b] / w[b]); rr.push(-half + (b + 0.5) * bin); }
  // smooth slightly over one pixel to tame bin noise, then differentiate
  const sm = esf.map((v, i) => { let a = 0, n = 0; for (let k = -4; k <= 4; k++) { const q = esf[i + k]; if (q != null) { a += q; n++; } } return a / n; });
  const lsf = []; for (let i = 1; i < sm.length - 1; i++) lsf.push(-(sm[i + 1] - sm[i - 1]) / 2);
  const L = lsf.length, han = lsf.map((v, i) => v * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (L - 1))));
  const fNy = 1 / (2 * px), fs = [], mtf = [];
  const df = 0.02, dx = rr[1] - rr[0];
  let m0 = 0; for (const v of han) m0 += v;
  for (let f = 0; f <= fNy * 1.0001; f += df) {
    let re = 0, im = 0; for (let i = 0; i < L; i++) { const ph = 2 * Math.PI * f * i * dx; re += han[i] * Math.cos(ph); im -= han[i] * Math.sin(ph); }
    fs.push(f); mtf.push(Math.hypot(re, im) / Math.abs(m0));
  }
  const cross = lvl => { for (let i = 1; i < mtf.length; i++) if (mtf[i] < lvl) { const f0 = fs[i - 1], f1 = fs[i]; return f0 + (f1 - f0) * (mtf[i - 1] - lvl) / (mtf[i - 1] - mtf[i]); } return null; };
  return { fs, mtf, mtf50: cross(0.5), mtf10: cross(0.1), fNy, esf: { r: rr, v: esf } };
};

/* Global 2D gamma (Low et al. 1998): dose criterion as % of reference maximum, low-dose threshold on the reference. */
OCT.gamma = (ref, ev, g, ddPct, dtaMm, thrPct, mask) => {
  const { N, px } = g; let max = 0; for (let i = 0; i < ref.length; i++) if (!mask || mask[i]) max = Math.max(max, ref[i]);
  const dd = ddPct / 100 * max, thr = thrPct / 100 * max, rpx = Math.ceil(2 * dtaMm / px);
  const G = new Float64Array(N * N).fill(NaN); let n = 0, pass = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i; if ((mask && !mask[k]) || ref[k] < thr) continue;
    let best = Infinity;
    for (let dj = -rpx; dj <= rpx; dj++) { const jj = j + dj; if (jj < 0 || jj >= N) continue;
      for (let di = -rpx; di <= rpx; di++) { const ii = i + di; if (ii < 0 || ii >= N) continue;
        const r2 = ((di * px) ** 2 + (dj * px) ** 2) / (dtaMm * dtaMm); if (r2 >= best) continue;
        const dv = (ev[jj * N + ii] - ref[k]) / dd; const gg = r2 + dv * dv; if (gg < best) best = gg; } }
    G[k] = Math.sqrt(best); n++; if (G[k] <= 1) pass++;
  }
  return { G, n, pass, rate: n ? 100 * pass / n : NaN };
};

OCT.erfLateral = erf;
if (typeof module !== 'undefined' && module.exports) module.exports = OCT; else root.OCT = OCT;
})(typeof window !== 'undefined' ? window : globalThis);
