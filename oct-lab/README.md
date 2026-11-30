# OCT Lab

A browser practical in optical CT imaging and reconstruction for 3D radiochromic gel dosimetry. It is part of the MicroHD-OCT educational module and pairs with the hands-on sessions on the MicroHD-OCT scanner.

**Open it:** https://hafizmz.github.io/beam-on/oct-lab/ (add `?level=ug`, `msc`, `rad` or `onc` to open at a programme level)

## Programme levels

Students choose their programme at the top of the page. The choice sets the depth of each practical, the syllabus tags, the worksheet (aim, method and report questions) and the coverage table. It follows the syllabus mapping in *Optical CT Educational Module: Syllabus Content by Level and Programme*.

| Level | Programmes | Depth by practical (1–6) |
|---|---|---|
| Diploma / Degree (`ug`) | Diploma and Bachelor in Medical Imaging; Diagnostic Imaging and Radiotherapy | Show · Show · Show · Do · Show · Do |
| MSc (`msc`) | MSc Medical Physics; MSc Medical Imaging | Derive · Derive · Derive · Derive · Derive · Do |
| Radiology trainee (`rad`) | Master of Radiology Part I; First FRCR (Clinical Radiology) | Show · Do · Do · Do · Show · Do |
| Oncology trainee (`onc`) | Master of Clinical Oncology Part I; First FRCR (Clinical Oncology) | Do · optional · optional · optional · Do · Do |

Show = observe and describe; Do = perform and interpret; Derive = work through the mathematics or design the measurement. Oncology trainees start from a reconstructed dose volume, so Practicals 2–4 are optional background and selecting that level opens Practical 5. Quick-start buttons in Practicals 3–5 run a default scan and reconstruction, and Practical 5 can calibrate and load the proton sample in one step.

## Practicals

| # | Practical | What students do | Syllabus (examples) |
|---|---|---|---|
| 1 | Sample | Relate attenuation to dose, μ = μ_base + k·D | MQA7005; Part I T5–T6; FRCR CO 4.4 |
| 2 | Scan | Projections, angular range, bit depth, frame averaging, stray light, refraction mismatch and detector defects; sinogram and transmission profiles | MIT310 2.2–2.3; MIT311 T2–T3; Part I T10; FRCR 6.1, 2.3 |
| 3 | Reconstruct | Back projection with and without filters (Ram-Lak, Shepp-Logan, cosine, Hann), animation, undersampling and limited-angle streaks, pre-scan subtraction | MIT310 2.4; TCS-56; Part I T10; FRCR 6.4 |
| 4 | Image quality | Noise, SNR and uniformity from ROIs; MTF from an edge; ring and edge artefacts | MIT311 T5, T8; MMI761; Part I T8; FRCR 2.2, 2.4 |
| 5 | Dosimetry | Calibration, dose conversion, lateral FWHM and penumbra, range and distal fall-off, 2D gamma | MQA7008; FRCR CO 4.3–4.5, 4.9 |
| 6 | Your scan | Load a CSV or PNG slice exported from the MicroHD-OCT software and measure it | MQA7009/7011; Part I T15; FRCR CO 4.9 |

Results can be logged with the programme level and downloaded as CSV for the practical report.

## Model

- One 2D slice, parallel beam (a 3D volume is a stack of slices). Field of view 80 mm, sample diameter 60 mm.
- Attenuation is relative to the matching liquid, as measured against a liquid-only flood image.
- Camera: shot noise, read noise, bit depth and frame averaging; optional stray light, a refraction band at the sample edge and a detector defect.
- Reconstruction: filtered back projection with linear interpolation; filters applied in frequency space from the band-limited ramp.
- Proton depth dose: Bragg–Kleeman range rule (p = 1.77) with range straggling and a 1.2 mm range spread; SOBP weights iterated for a flat plateau.
- Gamma: global, low-dose threshold 10%.

Run `node -e "require('./core.js')"` to load the core in Node for tests. No build step and no server: plain HTML and JavaScript.
