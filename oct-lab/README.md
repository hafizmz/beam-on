# OCT Lab

A browser practical in optical CT imaging and reconstruction for 3D radiochromic gel dosimetry. It is part of the PRGS MicroHD-OCT educational module (Objective 4) and pairs with the hands-on sessions on the MicroHD-OCT scanner.

**Open it:** https://hafizmz.github.io/beam-on/oct-lab/

## Practicals

| # | Practical | What students do | Syllabus links |
|---|---|---|---|
| 1 | Sample | Pick a sample and relate attenuation to dose, μ = μ_base + k·D | CO1 4.4, CR1 2.1 |
| 2 | Scan | Set projections, angular range, bit depth, frame averaging, stray light, refraction mismatch and detector defects; read the sinogram and transmission profiles | CR1 2.2, 6.1–6.3 |
| 3 | Reconstruct | Back projection with and without filters (Ram-Lak, Shepp-Logan, cosine, Hann), animation, undersampling and limited-angle streaks, pre-scan subtraction | CR1 2.3, 6.4 |
| 4 | Image quality | Noise, SNR and uniformity from ROIs; MTF from an edge; ring and edge artefacts | CR1 2.2, 2.4 |
| 5 | Dosimetry | Fit a calibration, convert to dose, lateral FWHM and penumbra, range and distal fall-off, 2D gamma | CO1 4.3, 4.4 |
| 6 | Your scan | Load a CSV or PNG slice exported from the MicroHD-OCT software and measure it | CR1 2.2, CO1 4.4 |

CO1 and CR1 are the physics syllabi of the First FRCR examinations in clinical oncology and clinical radiology. Results can be logged and downloaded as CSV for the practical report.

## Model

- One 2D slice, parallel beam (a 3D volume is a stack of slices). Field of view 80 mm, sample diameter 60 mm.
- Attenuation is relative to the matching liquid, as measured against a liquid-only flood image.
- Camera: shot noise, read noise, bit depth and frame averaging; optional stray light, a refraction band at the sample edge and a detector defect.
- Reconstruction: filtered back projection with linear interpolation; filters applied in frequency space from the band-limited ramp.
- Proton depth dose: Bragg–Kleeman range rule (p = 1.77) with range straggling and a 1.2 mm range spread; SOBP weights iterated for a flat plateau.
- Gamma: global, low-dose threshold 10%.

Run `node -e "require('./core.js')"` to load the core in Node for tests. No build step and no server: plain HTML and JavaScript.
