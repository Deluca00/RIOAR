# Triton Pi 5 mount — revision status

## V12 mirrored Left/Right orientation (-X HDMI side matches Photo 3 Right) — latest revision

`Pi5_Modular_V12/` corrects the Left ↔ Right mirror inversion caught in V11 by aligning CAD views, Part A cable clearances, and Part B Pi 5 port orientation strictly with the right-hand rule on `Top Cover.stl` and User Photo 3 (`Y=0` Forehead V-notch at TOP, `Y=55` FPC ribbon at BOTTOM):

- **Correct Left / Right side assignment**:
  - **`-X` (`X = -1.4..49.0`, RIGHT side in Photo 3)**: Fully open HDMI/USB exit bay (`Y = 16.0..50.0, Z = 3.5..41.0 mm`, unused hanging cable wall removed for unobstructed hand access and faster printing), low `3.5 mm` base runner (`X = -1.4..14.0, Z = 0..3.5`) under the driver plugs, and heavy `17 mm` Rear arch pillar (`Y = -1.0..16.0`).
  - **`+X` (`X = 82.4..166.4`, LEFT side in Photo 3)**: Matching full-length `3.5 mm` base runner (`X = 151.0..166.4, Y = -1.0..50.0`) linking both corner feet, paired with widened `14 mm` twin R4-filleted arched legs (`Y = -1.0..13.0` and `Y = 36.0..50.0`) and a symmetrical `17 mm` top longitudinal rail (`X = 116.0..133.0`).
- **Part B (`+90°` Z rotation, `65 × 96.5 × 27 mm`)**: Flush rear `Y = 0.0` (4× USB-A/LAN), USB-C power & 2× micro-HDMI facing **`-X`** (`X = 50.0`) directly above the open `-X` bay (flat `-X` M3 ears at `Z = 50.5`), solid `+X` wall (`3 mm` gusseted ears), and clean Front (`+Y = 96.5`) microSD slot (`13.7 × 7.6 mm` open all the way through the bottom floor at `Z_print = 0..7.6 mm`, `R0.6` top corners, `10.0 mm` deep) matching the original case's bottom finger access while keeping the circular Power button hole (`Ø4.5 mm`), LED hole, and diagonal cooling louvers completely intact (`power_button_separator_mm3: 4.48`).
- **Automated Manifold Checks & Exports (`Pi5_Modular_V12/`)**: All 11 collision, keepout, under-beam open-bay, SD through-bottom clearance, power-button separator, hole-clearance, and cavity checks passed (`0.00 mm³` clashes; cavity intrusion `6.46e-5 mm³`), generating watertight single-body STLs/3MFs (`Part A: 34.68 cm³`, `Part B: 42.43 cm³`), `V12_Full_Assembly_With_Driver_PCB.glb`, `V12_3D_assembly_and_exploded.png`, and `V12_dimensioned_blueprint.png`.

## V11 corrected orientation, M2.5 Ø2.9 mm holes, open HDMI bay & driver PCB assembly — superseded by V12

`Pi5_Modular_V11/` fixes the physical orientation and corner fastener sizing verified directly from `Top Cover.stl`, `LCD Driver Mount.stl`, and the user's assembled headset photos:

- **True Orientation (`Z=0` at `Top Cover` upper face):** `Y=0` (V-notch) is **Rear / Forehead** (`Head Press`, driver highest at `Z=23.5 mm + 3.5 mm tabs`), `Y=55` (flat edge) is **Front / LCD** (FPC ribbon exiting forward), and `+X` is **Right** where the LCD driver's HDMI (`Y=38..54 mm`) and micro-USB (`Y=26..36 mm`) plugs exit right over the Front-Right corner screw `(161.4, 45.0)`.
- **Part A (`V11_PartA_Bridge_Frame_PRINT_UPSIDEDOWN.3mf/.stl`):** Four outer corner holes enlarged from `Ø2.4` to **`Ø2.90 mm`** matching `Top Cover.stl` M2.5 holes (`Ø2.70 mm` through + `Ø5.23 mm` counterbore). Right side replaces any front-right vertical leg with a flat `3.5 mm` base runner (`X=151..166.4, Z=0..3.5`) under the HDMI plug + a heavy `17 mm` Rear-Right arch pillar (`Y=-1..16`), leaving a `34 mm` open bay (`Y=16..50`) and placing the `24 × 9.5 mm` (`R3`) cable pass-through wall slot strictly above HDMI keepout (`Z=31..40.5`, `H=41 mm` deck underside).
- **Part B (`V11_PartB_Pi5_Case_Plus2mm_PRINT_FLAT.3mf/.stl`):** Flush-aligned at `Y=0..96.5` (no overhang into forehead pad), `+2 mm` outer walls/floor, `24 × 11 × 10 mm` (`R2.5`) rear microSD cutout, and both right-side M3 ears kept flat at `Z=50.5 mm` below Pi 5 port clearance.
- **Driver Hardware Assembly & Collision Checks:** `V11_Full_Assembly_With_Driver_PCB.glb` includes `Top Cover.stl`, 3-hole aligned `LCD Driver Mount.stl`, and tilted PCB/FPC/HDMI/micro-USB plugs (`0.00 mm³` collision across all CAD checks).

## V10 modular 2-part mount (Bridge Frame + Detachable Retro Case) — superseded by V11

`Pi5_Modular_V10/` splits the mount into two 3D-printable parts connected by four external `M3×8` screws and captive hex nuts at a flat `Z=43 mm` mating plane, reusing the four unchanged outer corner holes (`157.8 × 41 mm`, `Ø2.4`) on `Top Cover.stl`:

- **Part A (`V10_PartA_Bridge_Frame_PRINT_UPSIDEDOWN.3mf/.stl`):** High-clearance arched legs keep a `122 mm` inner tunnel (`X=21.5..143.5 mm`) open below `Z=20 mm` so right-side LCD driver HDMI and micro-USB plugs clear without colliding (`H=38 mm` deck underside). Concave junctions use `R4` tangent blends and feet use `R2.5` plan fillets. Includes an integrated right-side (`+X`) cable pass-through wall at `X=128..133 mm` with a `28 × 11.5 mm` (`R3.5`) stadium slot at `Z=28.5..40 mm` for routing Pi cables down to the driver board.
- **Part B (`V10_PartB_Pi5_Case_Plus2mm_PRINT_FLAT.3mf/.stl`):** Longitudinal `-90°` `Retro Pi Case - Bottom (IO Pins).3mf` reinforced `+2 mm` on the exterior walls and underside (`65 × 96.5 × 27 mm`) with inner PCB cavity/posts preserved, a `24 × 11 × 10 mm` (`R2.5`) microSD service cutout, and 4 flush external `M3` bolt-down ears (front-right ear `(120, 4)` kept flat below `Z=50 mm` port clearance).
- Automated Manifold checks pass (`watertight`, single body each, `0.00 mm³` Part A/B overlap, `0.00 mm³` HDMI/driver keepout clash, unblocked SD & cable slots, STL roundtrip OK). Full guide in `Pi5_Modular_V10/README.vi.md`.

## V09 longitudinal case / rounded bridge / SD opening — superseded by V10

`Pi5_Longitudinal_Case_V09/` rotates the supplied case −90° about Z so its 96.5 mm length runs along the headset's fore/aft direction; footprint becomes 65 × 96.5 mm. The original four cover-hole centres and H35 backing underside are retained. The bridge remains wide below the case, with two 10 mm wide crossbeams, R2 foot-plan corners, R3 concave XZ blends and R1.2 convex XZ profile corners. The existing source SD notch is widened from 13.5 to 22 mm and cut through the added backing: 10 mm opening height from the new underside, 10 mm inward depth, R2 cutter corners. Source PCB posts are not cut.

Actual STL/3MF exports are closed, single-body, roundtrip checked. Window/hole probes are unblocked. Preview and dimensioned drawings use the actual CAD mesh. Full parameters and fit limits are in the V09 README and JSON. The rotated case overhangs the cover by 20.75 mm at each Y end. Full headset clashes, actual Pi5 socket/SD/cooler fit, LCD-driver plug envelope and old fastener threads still require physical checks. Original sources and prior revisions are unchanged.

## V08 supplied Retro Pi Case integrated

User supplied `Pi5_Flat_Addon_V07/Retro Pi Case - Bottom (IO Pins).3mf` and requested replacing the flat upper mounting surface with this case, adding 2 mm external material. `Pi5_Retro_Case_V08/` contains the prototype 3MF/STL, reference GLB, drawings and validation record. Original source case 92.5×61×25 mm; outer planar skin reinforcement makes envelope 96.5×65×25 mm. A 2 mm underside backing replaces the flat V07 plate and joins the existing four-foot pattern. Clearance underside remains 35 mm; original case floor datum is 37 mm, rim 62 mm above the old cover top.

This uses real source mesh, not generated image geometry. Read V08 README for limits: exact Pi5 I/O fit is not confirmed, exterior reinforcement is not a uniform curved offset, and the underside backing covers original bottom apertures/relief. Original 3MF and all earlier versions remain preserved.

## V07 flat blank platform — latest requested geometry

User requested a plain top plate for manual drilling/cutting and selected a 35 mm height. `Pi5_Flat_Addon_V07/` replaces the V06 upper features: no Pi mounting holes, standoffs, ventilation cutouts, cable notch/wall or underside ribs; only the original four-foot pattern remains. Plate size 95×68×6 mm; clear underside height 35 mm above the existing cover top face, top surface at 41 mm. Dmax+hardware projection+clearance must be <=35 mm. Dmax was not independently measured; see V07 README. This is a real prototype STL and assembly-reference GLB, not an image-generated CAD claim.

## V05 integrated drawing concept

`images/11_triton_integrated_pi5_M2_design_v05.png` shows the proposed saddle bracket ON the complete original Triton arrangement, plus an exploded local module and nominal Pi mounting pattern. This addresses the request to see the modification on the headset rather than only a standalone Pi interface drawing.

Created with the built-in image generation tool, using original `reference_BuiltView.jpg`, the V03 comparison, official `labeledDrawing.png`, and V04 interface drawing as references. Prompt: preserve the original inclined LCD, Halo, Head Press, straps, hanging reflectors and original driver location; add a cyan saddle above the driver, a Pi and short HDMI loop; show nominal 95×68 carrier, 58×49 mounting pattern, M2/Ø2.4 holes, provisional M2×16 and 6 mm spacers; do not assign final foot coordinates or overall installed height.

This is an AI-assisted installation illustration. Projection, board componentry and dimension-line endpoints are illustrative; it is NOT a CAD-validated or to-scale manufacturing drawing. V04 numeric calculations govern the proposed Pi interface. In particular the 8 mm clearance is measured from the highest driver component to the underside of the carrier, and must be checked with underside nut/screw hardware in place. Foot coordinates, foot screw lengths, print dimensions, collisions and hardware access remain unresolved.

## Current reference: V03 photo-based concept

The baseline is the author's assembled headset photograph `reference_BuiltView.jpg`, downloaded from:
https://gatlee21.github.io/TritonProject-Guide/Images/BuiltView.jpg

Additional assembly references:

- `TritonProject/Mechanical/imgs/labeledDrawing.png`: author's exploded drawing.
- `reference_screw_topcover.jpg`: actual top cover and LCD-driver installation.
- `reference_screw_driver.jpg`: driver PCB attachment to the original driver mount.
- Assembly instructions: https://gatlee21.github.io/TritonProject-Guide/mechanical.html

The original driver mount sits on the top cover, behind the inclined LCD/display tray. The original Halo, display brackets, Rosen Bridge, Head Press and optical assembly must be considered together when adding electronics.

`images/09_triton_original_vs_pi5_photo_concept_v03.png` compares the original assembly with a proposed compact saddle bracket above the driver. It was created with the built-in image-generation tool using the author's original photos as references. It is a photo-based concept, not a recovered CAD assembly or a manufacturing drawing. The left panel is a generated reproduction; the original photograph remains available separately for evidence.

Prompt specification: preserve the complete original headset and camera angle; show the original on the left and add only a cyan saddle bracket, Pi 5 and short HDMI cable on the right; keep the driver in its original location; support the bracket outside the PCB edges on structural printed parts; label the proposal as not dimensionally finalized.

Next CAD work must establish assembly transforms and check the inclined LCD tray, driver connectors/FPC, Head Press and straps before selecting bracket feet, fasteners and height. Dimensions and fastening points in the generated photo are illustrative.

## Superseded: V02 isolated top-cover proposal

The following files remain as historical drafts, not construction references:

- `images/07_pi5_mount_dimensioned_v02.png`
- `images/07_pi5_mount_dimensioned_v02.svg`
- `images/08_pi5_mount_assembled_v02.png`
- `tools/draw_pi5_top_mount.py`

V02 used the authentic top-cover mesh but did not reconstruct its position relative to the complete headset. Its tall perimeter bridges, fastening proposal and dimensional layout are not validated against the full original assembly. Do not manufacture from V02.

## Important correction about STL coordinates

The repository does not supply assembly mates or transformations. Some meshes occupy plausible paired positions, but this is not proof that all STL files share an assembled coordinate frame. In particular, placing Top Cover and Display Tray directly at their exported coordinates does not reproduce the assembled headset. Earlier partial-assembly renders must be treated as mesh previews, not a verified original assembly.
