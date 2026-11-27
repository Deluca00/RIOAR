# Triton Repository Analysis

## Scope and provenance

- Repository cloned locally from the official source: <https://github.com/gatlee21/TritonProject>
- Commit inspected: `8592d7aba692d2f3fb993d1fb2e43ba1d7233a43` (2020-06-25).
- The repository contains **15 binary STL files** and a ZIP duplicate (`Mechanical/TritonSTLs.zip`). It contains **no STEP, IGES, F3D, Fusion 360 archive, FreeCAD, drawing, reflector mesh, or optical prescription**.
- The official mechanical README names the Halo, Head Press, Display Tray, Top Cover, Lens Attacher, Display Brackets, Strap Holders, Peg/Bolt, Leap Motion Case, LCD Driver Mount, and Rosen Bridge. [Repository](https://github.com/gatlee21/TritonProject), [Mechanical README](https://github.com/gatlee21/TritonProject/tree/master/Mechanical)

## Repository layout

```text
TritonProject/
├── README.md
└── Mechanical/
    ├── README.md
    ├── LICENSE.txt
    ├── TritonSTLs.zip
    ├── TritonSTLs/              # 15 source STL meshes
    │   ├── Halo.stl
    │   ├── Lens attacher part 1.stl
    │   ├── Lens attacher part 2.stl
    │   ├── Display Trey.stl
    │   ├── Display Bracket Left.stl / Right.stl
    │   ├── LCD Driver Mount.stl
    │   ├── Head Press.stl / Top Cover.stl / Rosen Bridge .stl
    │   ├── Leap Motion Case.stl
    │   └── Strap Holder, Peg and Nut meshes
    └── imgs/
```

## Reflector-associated components

| Component | Source mesh | Role supported by source | CAD observation |
|---|---|---|---|
| Halo | `Halo.stl` | Central chassis; official instructions call its lower feature the lens port. | Outer bound: 184.511 × 114.471 × 21.029 mm. |
| Lens Attacher, left side | `Lens attacher part 1.stl` | One half of the two-piece retainer. | 16.245 × 159.331 × 9.000 mm. |
| Lens Attacher, right side | `Lens attacher part 2.stl` | Second retainer half. | 13.191 × 148.487 × 9.000 mm. |
| Purchased reflector | **Not present** | Free-space combiner taken from a purchased headset. | No mesh, drawing, optical surface or mounting-hole data supplied. |
| LCD carrier | `Display Trey.stl`; left/right brackets | Supports the listed 6-inch LCD and slides into Halo brackets. | Tray bound: 82.500 × 149.172 × 6.000 mm. |

The official assembly guide explicitly says to join the two Lens Attacher pieces through holes near the top of the reflector, insert the reflector in the Halo lens port, and screw it into the Halo. It also says removal requires two screws for the lens attacher after removing two upper optics-bracket screws. [Official assembly steps](https://gatlee21.github.io/TritonProject-Guide/mechanical.html)

## Mounting interpretation

Confirmed assembly sequence:

1. The purchased reflector is removed from its donor headset after opening its optics bracket.
2. The two printed Lens Attacher parts clamp/retain it through its upper mounting holes.
3. The retained reflector is inserted into the lower lens port of the Halo and fastened by screws.
4. The LCD is a separate subsystem: it slides into the Display Tray, then the tray clips into the display brackets on the Halo.

This establishes a **replaceable reflector module**, not a reflector integrated into the LCD tray. That is favorable for a minimal adapter, but the source does not expose the reflector's datum plane, curvature, hole locations or the LCD-to-reflector optical distance.

## Coordinate system and units

Binary STL has no mandatory unit metadata or named coordinate axes. The meshes appear to share one assembly coordinate frame because the Lens Attacher meshes occupy complementary global X ranges around the Halo. The working scale is **inferred to be millimetres**, not encoded: dimensions such as the 184.511 mm Halo width and the 149.172 mm display-tray length are physically plausible for the official 6-inch-display headset; the official guide also uses 6 mm screws. [BOM and assembly guide](https://gatlee21.github.io/TritonProject-Guide/mechanical.html)

For reporting, the mesh axes are called STL X/Y/Z. No claim is made that a specific axis is world-up or optical-axis without the original CAD assembly/orientation metadata.

## CAD-method limitations

- Measurements in `02_Triton_CAD_Dimensions.csv` are from the supplied triangulated meshes using `trimesh`; mesh bounds are repeatable to the output precision but inherit STL tessellation and print-tolerance uncertainty.
- The reflector itself is absent. Therefore reflector curvature, active aperture, mounting-hole pattern, reflector angle, eye point and LCD-to-reflector distance are **UNKNOWN from CAD**.
- The images are real source meshes. The exploded image translates real meshes only for explanation; it is not a recovered original assembly constraint.

## Generated visualizations

- `images/01_triton_original_assembly.png` — source STL partial assembly view.
- `images/02_reflector_mount_assembly.png` — Halo and Lens Attachers.
- `images/03_reflector_mount_front.png` and `04_reflector_mount_top.png` — orthographic views.
- `images/05_reflector_mount_exploded.png` — explanatory exploded view using translated source meshes.
- `images/06_lens_attacher_dimensions.png` — direct mesh-bound dimensions.

