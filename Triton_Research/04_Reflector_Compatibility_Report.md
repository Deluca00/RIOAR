# Reflector Compatibility Report — Triton vs. HRBOX2

## Decision

**Overall classification: Insufficient evidence.**

The HRBOX2 reflector is *not demonstrated* as a drop-in replacement. It may be a promising candidate for a minor mechanical adapter because the reported HRBOX2 mirror outline (144 × 77 mm, unverified) is in the same scale as the Triton Lens Attacher envelope, but optical compatibility cannot be concluded without the physical HRBOX2 optic and a test fixture.

## Comparison

| Parameter | Original Triton | HRBOX2 | Difference | Compatibility |
|---|---|---|---|---|
| Reflector model | “Intelligent AR Glasses 3D” donor optic | HRBOX2 / ARBOX | Different named donor product | Not established. |
| Reflector mesh/drawing | Not supplied in Triton repo | Not found | Neither has engineering geometry | Cannot overlay CAD. |
| Printed retainer envelope | 71.590 × 163.817 × 14.872 mm, direct STL union | N/A | HR reflector must be physically compared to clamp contact regions | Conditional only. |
| Reported reflector outline | UNKNOWN | 144 × 77 mm (reseller claim) | Original reflector dimension unavailable | Not comparable as a verified pair. |
| Lens-attacher one clear through-feature | Ø5.469 mm, mesh section | Hole pattern UNKNOWN | Cannot establish fastener match | Adapter likely. |
| Original display | 6-inch, 1440×2560, 60 Hz, official guide | HRBOX2 marketed for 4.5–5.5-inch phone; UW kit uses 5.5-inch 2560×1440 LCD | Display size and optical geometry may differ | Unproven. |
| Reflector curvature | UNKNOWN | “double curvature,” radius UNKNOWN | No prescription | Optical redesign risk. |
| FOV | Creator estimate ~90° diagonal | Seller claim 90°+ | Different test conditions, no prescription | Not evidence of optical equivalence. |
| LCD-to-reflector distance | UNKNOWN | UNKNOWN | No datum | Must not preserve blindly. |
| Virtual image distance, eye relief, eyebox | UNKNOWN | UNKNOWN | Missing | Must measure/test. |
| Distortion correction | No prescription/shader published for original Triton reflector | No HRBOX2 calibration found | Similar “Smart AR” class is known to require empirical correction | Required test/software work. |

## A. Mechanical compatibility

### What is supported

- Triton deliberately separates the reflector subsystem from the display tray. The official guide tells the builder to join two Lens Attacher pieces through holes near the reflector top, then insert the assembled reflector into the Halo lens port and fasten it. [Assembly guide](https://gatlee21.github.io/TritonProject-Guide/mechanical.html)
- The two existing Lens Attachers occupy a 71.590 × 163.817 × 14.872 mm combined STL envelope; this gives a concrete starting datum for a replacement adapter.
- The reported HRBOX2 144 × 77 mm optic is similar in scale to a binocular combiner pair, but the claim is not verified and does not include mounting tab geometry.

### What is not supported

No file establishes that HRBOX2 has the same upper-hole positions, edge profile, thickness, clamp datum, or optical-surface location as the original donor. Direct installation into the unmodified Lens Attachers is therefore **not confirmed**.

### Mechanical conclusion

**Probable path: compatible with a small, reversible adapter, pending physical measurement.** Retain Halo and display subsystem. Replace only the two Lens Attacher contact interfaces with a two-piece adapter that is parameterized from the actual HRBOX2 optic.

## B. Optical compatibility

The answer is **not yet known**. Free-space combiners are governed by the actual reflective surface and its position, not by the enclosure outline or nominal FOV. Matching a 90° marketing claim cannot establish:

- LCD-to-combiner spacing;
- local combiner normal and double-curvature prescription;
- magnification/distortion;
- virtual-image distance;
- left/right registration and binocular fusion;
- eyebox and eye relief.

The Triton source confirms its original combiner is a purchased free-space reflector, while its 6-inch LCD was selected for brightness and wide-FOV coverage. It does not publish the optical prescription or distance. [Triton assembly guide](https://gatlee21.github.io/TritonProject-Guide/mechanical.html)

The [WisorXR optics documentation](https://wisorxr.com/docs/hardware/optics/) strengthens this caution: WisorXR disassembles a “Smart AR” donor combiner but reports measured lens distortion, requires shader correction, and reports active-area limitations caused by casing geometry. Its donor is a different AliExpress SKU, so it is evidence of the **risk class**, not proof of HRBOX2 equivalence.

The [Hackster Raspberry Pi HUD build](https://www.hackster.io/news/building-a-raspberry-pi-hud-headset-e5d0a521cfe1.amp) is a second, independent practical precedent for this optical architecture. It describes a low-cost AR donor with two clear curved reflective combiners, LCDs near the forehead, and a reflected optical path of roughly four inches. The author reports readable text but visible distortion. This supports the proposed **forehead-display → curved combiner → eye** architecture and reinforces the need for distortion calibration; it does not identify the donor as HRBOX2 and supplies no mount geometry or optical prescription.

A University of Washington project used an **HRBOX2** with a server-hosted JavaScript/WebGL stereo renderer and reported that its text/visuals were clear, readable and fused between both eyes. This establishes a useful software feasibility precedent for the browser-based Digital Twin HUD, but it is not a mechanical or optical prescription for the reflector. [AR HUD for Navigation](https://courses.cs.washington.edu/courses/cse493v/25wi/public/report_22.pdf)

The University of Washington course itself documents the broader build chain: HRBOX2 enclosure, Waveshare 5.5-inch 2560 × 1440 LCD, HDMI driver, IMU, stereo rendering, HMD assembly and lens-distortion correction. This confirms the donor's applicability to a custom-display prototype, while leaving the Triton-specific reflector adapter as an unmeasured mechanical interface. [CSE 493V hardware/workflow](https://courses.cs.washington.edu/courses/cse493v/25wi/)

## Direct Triton-to-donor precedent: WisorXR

WisorXR is the strongest documented precedent for this project architecture. Its documentation states that its **current headset mechanical design is based on Graham Atlee's Triton Project**, while its **optical combiners are disassembled from a proprietary AliExpress “Smart AR” headset** and integrated into that mechanical design. It also publishes images, assembly documentation, distortion shader code, and the source AliExpress product link. [Wisor licensing / Triton attribution](https://wisorxr.com/docs/licensing-third-parties/), [Wisor optics](https://wisorxr.com/docs/hardware/optics/)

This proves the engineering pattern “Triton-derived frame + salvaged AR-donor combiners” has been implemented, not merely proposed. The cited Wisor donor is AliExpress item `3256805692825631`; it is different from the candidate HRBOX2 listing `1005008248968988`. Therefore it validates the **method**, but cannot prove identical mount geometry or optical parameters for HRBOX2. Wisor explicitly warns that changing optics requires re-adjusting distortion-shader parameters and reports that its casing leaves insufficient room for the full active area.

## Provenance of Triton's original donor reflector

Graham Atlee's 2020 article documents the first Triton (“Gokyo”) prototype and shows the donor-derived headset with the 6-inch panel, driver board, Leap Motion and Intel RealSense attached. He states that he purchased an AR viewing headset from AliExpress specifically because its reflectors looked suitable. [Building The Triton Project Pt. 1](https://gatlee.medium.com/the-long-winding-road-of-building-an-ar-headset-pt-1-9d70656fe7ba)

The later official Triton assembly guide resolves the donor's product name as **“Intelligent AR Glasses 3D”** and retains its BOM purchase link, which resolves to AliExpress item **`1005001608365913`**. The guide provides four reflector-removal steps and then instructs builders to integrate the removed optics using the two Lens Attacher pieces. [Official Triton assembly guide](https://gatlee21.github.io/TritonProject-Guide/mechanical.html)

This is direct proof of the original Triton workflow: **purchase donor → remove optical bracket/reflectors → attach through the Lens Attachers → mount to Halo**. HRBOX2's product images and twin curved combiners are visually very similar to this donor, but no primary source found equates HRBOX2 with item `1005001608365913`; treat them as potentially related products, not confirmed identical SKUs.

**Optical conclusion:** retain the original LCD position only as the initial test datum. It is not validated as the final position for HRBOX2. Budget a distortion-calibration pass into the software plan even if the mechanical interface fits.

## C. Display compatibility

The Triton display is a 6-inch 1440×2560, 60 Hz panel plus matching driver board. The source requires the 60 Hz driver. [Triton assembly guide](https://gatlee21.github.io/TritonProject-Guide/mechanical.html)

HRBOX2 is marketed for a 4.5–5.5-inch smartphone; an academic kit demonstrates a 5.5-inch 2560×1440 LCD in an HRBOX2 enclosure. That is a useful feasibility signal but does **not** establish clearance for Triton's 6-inch panel or the correct optical ray geometry. [UW CSE 493V](https://courses.cs.washington.edu/courses/cse493v/25wi/)

**Display conclusion:** HDMI/electrical image generation is reasonable as a prototype source, but the original display tray position cannot be declared preserved until the optical bench test passes.

## Risks

1. The HRBOX2 reflector could physically fit but place each optical surface at a different height/tilt; this prevents comfortable fusion.
2. A different curvature can make the original Triton stereo render visibly distorted even when the image is bright.
3. A 6-inch panel may vignette against HRBOX2's physical aperture or enclosure.
4. Grinding/drilling coated PC optics risks scratches, coating damage and optical stress. Do not alter the optic; adapt the mount around it.

