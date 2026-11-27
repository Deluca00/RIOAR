# Minimum Modification Plan

## Design rule

Preserve the original Triton Halo, display tray, display brackets, LCD driver mount and LCD as the initial architecture. Treat the HRBOX2 reflector as a replaceable optical module. No original STL file is modified; use a new adapter project / copied mesh only.

## Phase 0 — measure before CAD

Disassemble only enough of HRBOX2 to expose the reflector and its native retainer. Photograph both faces before removal. With digital calipers and a depth gauge, record:

1. Each reflector's overall outline and thickness at three non-coated edge points.
2. All mounting-hole centers, hole diameters, tabs and edge offsets.
3. The left/right optical-surface positions relative to a rigid datum plane.
4. The distance and tilt from the original HRBOX2 display plane to each reflector datum.
5. The highest/lowest point of the curved surface relative to a straightedge; this does not replace an optical curvature measurement, but prevents gross clashes.

Do not touch the reflective faces except with approved optical cleaning materials. Do not use solvents or drill the coated optic.

## Phase 1 — fit-check adapter (Priority 2)

Create a two-piece **Lens Attacher Adapter** that uses the original Triton lens-port/Halo engagement but replaces only the face contacting the HRBOX2 optic.

Recommended degrees of freedom for the first revision:

| Adjustment | Range target | Purpose |
|---|---:|---|
| Pitch | ±5° | Align virtual image vertically and match combiner surface normal. |
| Yaw | ±3° | Correct left/right optical-axis convergence. |
| Vertical translation | ±4 mm | Align images to eye height. |
| Fore/aft translation | ±6 mm | Explore LCD-to-reflector spacing without moving LCD tray. |
| Lateral translation | ±3 mm per side | Match IPD and binocular overlap. |

These are **design ranges**, not derived dimensions. Lock each adjustment after test with clamping screws and printed serrated interfaces; do not leave an optical assembly friction-only.

## Proposed mechanical concept

1. Reuse the Halo lens port and its original fastening points.
2. Make two independent printed carrier plates that reproduce the original Lens Attacher-to-Halo interface.
3. Add slotted holes on the carrier side, not the optical side.
4. Use a soft, non-migrating clamp pad or printed compliant edge lip that grips the uncoated perimeter only.
5. Use an adjustable bridge between the two carriers only after measuring actual HRBOX2 inter-optic spacing.

### Fasteners and clearance

- The Triton BOM lists “6 mm Philips screws,” but does not state thread diameter. Verify original screw thread with a gauge; do not assume M6.
- Use washers/spacers only on printed interfaces. Keep metal hardware away from the optical clear aperture.
- Start with ≥1 mm radial clearance around the measured reflector outline and use a compliant retention feature for print variation. Confirm this clearance against the actual optic before printing.

## CAD plan

1. Copy `Lens attacher part 1.stl` and `Lens attacher part 2.stl` into a separate adapter workspace; retain originals untouched.
2. Import copies into a parametric CAD tool and define measured HRBOX2 datums as named parameters.
3. Preserve the Halo-facing geometry exactly; replace only the reflector-contacting section.
4. Export a low-infill fit-check pair first.
5. If it fits mechanically, add pitch/yaw and fore/aft adjustment features for the optical test.
6. Export a final, reinforced version only after the optical settings are locked.

## LCD position policy

Keep the Triton LCD and tray at their original position through initial mechanical fit and first optical test. Move the LCD only if the test proves that a small reflector adjustment cannot obtain simultaneous left/right clarity and fusion. Any LCD motion must be measured and recorded from the original tray datum.

## Verification procedure and pass/fail criteria

| Test | Procedure | Pass criterion | Failure response |
|---|---|---|---|
| Mechanical fit | Install with no optical-face contact. | No forced bending; optic retained under gentle shake. | Revise clamp profile, not the optic. |
| Per-eye clarity | Cover one eye, display high-contrast grid/text. Repeat both eyes. | Both eyes resolve comparable center text and grid. | Adjust pitch/fore-aft; record result. |
| Binocular fusion | Render stereo cross/box at center and corners. | One stable fused image; no sustained double image at normal posture. | Adjust yaw, lateral position and renderer IPD. |
| Distortion | Display rectilinear grid. | No severe asymmetric warp that prevents reading/registration. | Optical geometry incompatible or needs calibrated warp. |
| Virtual image | Translate a high-contrast target until focus/comfort stabilizes; repeat three times. | Repeatable apparent distance within test repeatability. | Change fore/aft distance; document. |
| LCD compatibility | Test Triton LCD and its 60 Hz driver after smartphone/5.5-inch benchmark. | No clipping/vignetting that removes required binocular overlap. | Evaluate smaller panel or LCD-tray motion. |
| Distortion calibration | Render checkerboard/grid separately for each eye; capture perceived bend and tune per-eye shader center, radial and cubic terms. | Straight lines near center/corners meet project readability requirement; both eyes use independently saved profiles. | Re-measure fixture; do not copy coefficients from another headset. |
| Thermal/comfort | 20-minute monitored use. | No fastener loosening, optical drift or unsafe heat near face. | Reinforce carrier or relocate electronics. |

## Stop conditions

Stop the “minor modification” path and move to optical redesign if any of these occur: required fore/aft displacement exceeds adapter envelope; both eyes cannot fuse after pitch/yaw/lateral adjustment; the 6-inch LCD vignettes materially; or grid distortion differs substantially between eyes without a tractable calibrated warp.

### Why calibration is a required phase

WisorXR documents the same donor-optics strategy and reports that it needed empirical distortion measurement plus barrel/cubic shader correction; it also reports casing-dependent active-area limitations. [WisorXR optics](https://wisorxr.com/docs/hardware/optics/). Treat that as a method precedent only: its donor AliExpress SKU differs from HRBOX2, so its coefficients are not valid inputs for this design.

