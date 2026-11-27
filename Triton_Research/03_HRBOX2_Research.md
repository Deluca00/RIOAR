# HRBOX2 Reflector Research

## Identity and evidence quality

The candidate listing URL supplied in the task could not be opened by the research client; no claim is made that its seller listing is current. Independent third-party marketplace listings identify **HRBOX2 / ARBOX** as a smartphone AR headset sold under Shenzhen Haori Technology Co., Ltd. listings. A University of Washington VR-systems course lists an “HMD Enclosure — Shenzhen Haori AR Headset (HRBOX2)” with a Waveshare 5.5-inch 2560×1440 LCD in its student kit. [UW course hardware list](https://courses.cs.washington.edu/courses/cse493v/25wi/)

This is corroboration of product identity, **not an OEM optical datasheet**. “Shenzhen Haori Technology Co., Ltd.” is therefore recorded as the likely maker/listed manufacturer, with medium confidence.

## Reported specifications vs. engineering evidence

| Parameter | Reported value | Evidence status | Engineering treatment |
|---|---:|---|---|
| Product model | HRBOX2 / ARBOX | Multiple reseller/trade listings | Moderate confidence identity only. |
| Likely maker | Shenzhen Haori Technology Co., Ltd. | UW course naming + trade listing | Moderate confidence; no direct OEM datasheet found. |
| Headset overall dimensions | 140 × 184 × 110 mm | Reseller listing | **Unverified seller specification**; not reflector dimensions. |
| Headset mass | 150 g | Reseller/trade listing | Unverified seller specification. |
| Reflector / mirror outline | 144 × 77 mm | Reseller listing calls it a double-curvature arbitrary-shape mirror | **Unverified seller specification**; likely physical outline, not clear aperture. |
| Optical material | PC | Reseller listing | Unverified seller specification. |
| Frame material | ABS + PC | Reseller listing | Unverified seller specification. |
| Coating | “80% dielectric film” | Reseller listing | Ambiguous: no wavelength/angle/transmission data; do not use as verified reflectance. |
| FOV | 90° or 90°+ | Reseller listing | Unverified marketing figure; no test condition. |
| Smartphone support | 4.5–5.5 inch | Multiple reseller listings | Consistent listing claim; does not prove Triton LCD compatibility. |
| Display source in an academic kit | Waveshare 5.5-inch 2560×1440 LCD | UW course list | Confirms a 5.5-inch LCD has been used with HRBOX2 enclosure, not the Triton 6-inch panel. |
| Active optical area | UNKNOWN | No drawing/datasheet found | Must physically measure usable, unobstructed region. |
| Mirror thickness | UNKNOWN | No drawing/datasheet found | Must measure with calipers away from coated edge. |
| Radius/dual curvature | UNKNOWN | “double curvature” is not a prescription | Requires optical measurement; not inferred from product photos. |
| Reflectance/transmittance | UNKNOWN | “80% dielectric film” is ambiguous | Measure or obtain wavelength/angle datasheet. |
| Focal length / virtual image distance | UNKNOWN | No optical prescription found | Requires bench test. |
| Eye relief / eyebox | UNKNOWN | No optical prescription found | Requires eye-box mapping with test target. |
| Mounting holes / removable assembly | UNKNOWN | No verified drawing/disassembly guide found | Inspect purchased unit before CAD work. |
| Smartphone-display-to-reflector distance | UNKNOWN | Enclosure dimensions are insufficient | Measure the physical HRBOX2 fixture. |

## Sources

1. [China-Sells HRBOX2 listing](https://www.china-sells.com/en/item.php?id=3875) — 144 × 77 mm double-curvature mirror, claimed 90°+ visibility, claimed dielectric film; reseller data only.
2. [TradeWheel Haori HRBOX2 listing](https://www.tradewheel.com/p/high-quality-ar-google-glasses-3d-1015376/) — identifies model and Haori seller; marketplace data only.
3. [University of Washington CSE 493V](https://courses.cs.washington.edu/courses/cse493v/25wi/) — identifies the enclosure as Shenzhen Haori HRBOX2 and lists a 5.5-inch 2560×1440 LCD in a teaching kit.

## Implication for this project

The reported 144 × 77 mm reflector outline is promising but insufficient. It does not give the three quantities that decide whether the original Triton LCD position survives: optical-surface position, local surface normals/curvature, and virtual-image distance. Do not drill or print a final adapter until the physical unit is measured.

## Independent implementation precedent: University of Washington HUD

An independent University of Washington student report explicitly identifies the **HRBOX2** as its headset and implements a stereo HUD using an HTML/CSS/JavaScript WebGL renderer hosted on a server. The report says the stereoscopic text and visuals were clear, readable, and fused between both eyes. This is the strongest non-seller evidence found that the HRBOX2 optical layout can present a custom real-time visual interface rather than only the vendor's phone demo. [AR HUD for Navigation report](https://courses.cs.washington.edu/courses/cse493v/25wi/public/report_22.pdf)

Its scope is a navigation proof-of-concept, not an optical characterization. It does not provide reflector CAD, curvature, mounting dimensions, display-to-mirror distance or distortion coefficients. It validates the feasibility of a browser/WebGL-style display pipeline for the Digital Twin HUD, but leaves the mechanical-adapter and calibration measurements required.

## Re-verification — evidence confidence

The University of Washington's **CSE 493V: VR Systems** course independently specifies the HMD enclosure as “Shenzhen Haori AR Headset (HRBOX2)” and pairs it with a **Waveshare 5.5-inch 2560 × 1440 LCD**, HDMI driver, and MPU-9250 IMU. Its hardware/software curriculum explicitly includes stereoscopic rendering, building the HMD, orientation tracking, and real-time lens-distortion correction. This is high-confidence confirmation that HRBOX2 is a real, usable AR-donor enclosure for custom display experimentation. [CSE 493V course hardware and workflow](https://courses.cs.washington.edu/courses/cse493v/25wi/)

Confidence boundaries after re-check:

| Claim | Status |
|---|---|
| HRBOX2 is a Shenzhen Haori AR enclosure suitable for custom display experiments | **Confirmed** by UW course + supplier listing. |
| A custom stereo WebGL HUD can be rendered through HRBOX2 optics | **Confirmed** by UW project report. |
| Reported 144 × 77 mm PC, double-curvature reflector / 90° FOV | **Consistent reseller specification**, still not a controlled measurement. |
| HRBOX2 reflector fits original Triton Lens Attacher without an adapter | **Unconfirmed**; no compatible mounting drawing or reflector CAD was found. |
| The exact anonymous AliExpress donor used by Zoemaestra is HRBOX2 | **Unconfirmed**; the original author did not publish a product model or link. |

## Relation to Triton's original reflector donor

This must be distinguished from the separately documented **Triton** donor. Graham Atlee's 2020 Gokyo/Triton article shows the first prototype after attaching a 6-inch LCD, Leap Motion and RealSense to a donor AR headset, and states that the reflector headset was purchased from AliExpress. The subsequent official Triton build guide identifies the donor as “Intelligent AR Glasses 3D” and its BOM link resolves to AliExpress item `1005001608365913`. It documents disassembly of that donor's optics bracket and re-use of the removed reflectors in Triton's Lens Attachers. [Triton article](https://gatlee.medium.com/the-long-winding-road-of-building-an-ar-headset-pt-1-9d70656fe7ba), [Triton assembly guide](https://gatlee21.github.io/TritonProject-Guide/mechanical.html)

The visual family resemblance between product photographs of HRBOX2 and the Triton donor is strong, but the available primary sources do not show that `1005001608365913` is an HRBOX2 alias. It is therefore evidence of analogous optical architecture, not proof that an HRBOX2 reflector is a drop-in replacement.

## Added comparison: WisorXR “Smart AR” optics documentation

The [WisorXR optics documentation](https://wisorxr.com/docs/hardware/optics/) independently documents a very similar approach: it purchases a proprietary “Smart AR” headset from AliExpress, disassembles the semi-transparent combiner, and integrates it into a custom mechanical design. This confirms that reusing an off-the-shelf curved combiner is a realistic development method.

However, WisorXR also reports three constraints directly relevant to HRBOX2:

1. Their donor has no tracking, lens-distortion compensation or IPD adjustment by itself.
2. They had to **measure distortion** and create separate distortion shaders.
3. Their active area was limited by casing geometry even though sellers claimed 90° FOV.

The WisorXR linked AliExpress donor is item `3256805692825631`; the candidate supplied for this project is item `1005008248968988`. They are **not the same listing/SKU**, so the documentation cannot establish identical curvature, mounting pattern, active aperture or shader parameters. Wisor's published barrel/cubic-distortion values are useful as a calibration-method example only; they must not be copied as HRBOX2 optical constants.

Crucially, Wisor's licensing page states that its headset's current mechanical design is based on **Graham Atlee's Triton Project**. This makes it a direct, published precedent for combining a Triton-derived mechanical frame with salvage optics from an AliExpress donor. [Wisor licensing and third parties](https://wisorxr.com/docs/licensing-third-parties/)

## Added comparison: Raspberry Pi HUD practical precedent

The [Hackster Raspberry Pi HUD article](https://www.hackster.io/news/building-a-raspberry-pi-hud-headset-e5d0a521cfe1.amp) describes a separate DIY build that takes two curved reflective combiners from a cheap AR headset, places two LCDs near the forehead, and drives them from a Raspberry Pi 3 Model B. It reports a reflected photon path of about four inches and states that text was readable but distorted.

For this project, it is valuable evidence that the general optical layout can be made into a working low-cost prototype. It is **not** HRBOX2 documentation: it does not establish identical mirror curvature, coating, dimensions, reflector mounts, Triton panel clearance, or calibration values. Treat its main engineering lesson as: validate the image with a checkerboard/text target before finalizing the mount, and plan a software distortion-correction stage.

