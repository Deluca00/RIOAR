"""Read source meshes and compute preliminary M2 interface/load sizing.

Outputs are a calculation record, not manufacturing data. All loads, material
moduli and geometry not derived from a source mesh are labelled assumptions.
"""
from pathlib import Path
import itertools
import json
import numpy as np
import trimesh

ROOT = Path(__file__).resolve().parents[2]
STL = ROOT / 'TritonProject/Mechanical/TritonSTLs'

def section_features(filename, z):
    mesh = trimesh.load_mesh(STL / filename)
    section = mesh.section(plane_origin=[0, 0, z], plane_normal=[0, 0, 1])
    results = []
    for loop in section.discrete:
        lo, hi = loop.min(0), loop.max(0)
        extent = hi - lo
        # Closed, near-circular sections. These are geometric candidates;
        # source meshes do not name their function or screw thread.
        if .5 < extent[0] < 8 and abs(extent[0] - extent[1]) < .08:
            results.append({'centre_xyz_mm': ((lo+hi)/2).tolist(),
                            'diameter_bounds_xy_mm': extent[:2].tolist()})
    return results

cover_features = section_features('Top Cover.stl', 3)
cover_through_features = section_features('Top Cover.stl', 1.2)
mount_features = section_features('LCD Driver Mount.stl', -14)
cover_triangle = [f for f in cover_features if 60 < f['centre_xyz_mm'][0] < 120]
a = np.array([f['centre_xyz_mm'][:2] for f in mount_features])
b = np.array([f['centre_xyz_mm'][:2] for f in cover_triangle])
fits = []
for order in itertools.permutations(range(3)):
    p = a[list(order)]
    u, _, vt = np.linalg.svd((p-p.mean(0)).T @ (b-b.mean(0)))
    r = u @ vt
    t = b.mean(0) - p.mean(0) @ r
    residuals = np.linalg.norm(p @ r + t - b, axis=1)
    fits.append({'rms_mm': float(np.sqrt(np.mean(residuals**2))),
                 'residuals_mm': residuals.tolist(), 'permutation': order,
                 'rotation_or_reflection_2d': r.tolist(), 'translation_mm': t.tolist()})

mass_kg, g, dynamic_factor, cable_N, load_factor = .15, 9.80665, 3, 5, 2
service_N = mass_kg*g*dynamic_factor + cable_N
design_N = service_N*load_factor
lever_mm, row_spacing_mm, screw_count = 35, 35, 4
moment_Nmm = design_N*lever_mm
direct_per_screw_N = design_N/screw_count
moment_row_screw_N = moment_Nmm/(2*row_spacing_mm)
screen_force_N = direct_per_screw_N+moment_row_screw_N
beam_rows = []
for thickness in (3, 4, 5, 6, 8):
    for modulus in (600, 1000, 1500):
        length, width, P = 70., 8., design_N/2
        I = width*thickness**3/12
        beam_rows.append({'thickness_mm': thickness, 'assumed_E_MPa': modulus,
                          'deflection_mm': P*length**3/(48*modulus*I),
                          'bending_stress_MPa': 3*P*length/(2*width*thickness**2)})

stack = {'insulating_washer_above_pcb': .5, 'PCB_assumed': 1.6,
         'unthreaded_spacer': 6., 'mounting_pad_local_thickness': 3.,
         'washer_under_pad': .3, 'M2_nyloc_total_height': 2.8}
grip = sum(stack.values())
screw_length = 16.
tip = screw_length-grip
below_plate = stack['washer_under_pad']+stack['M2_nyloc_total_height']+tip
report = {
    'status': 'PRELIMINARY_CALCULATION_NOT_FOR_MANUFACTURE',
    'source_geometry_mm': {'cover_section_z3_features': cover_features,
                           'cover_section_z1_2_through_features': cover_through_features,
                           'driver_mount_section_zminus14_features': mount_features,
                           'best_unconstrained_planar_hole_fit': min(fits, key=lambda f:f['rms_mm'])},
    'M2_new_joint_proposal': {'thread_pitch_mm': .4, 'target_finished_clearance_hole_mm': 2.4,
                              'PCB_hole_pattern_mm': [58,49],
                              'PCB_hole_centres_from_board_lower_left_mm': [[3.5,3.5],[61.5,3.5],[3.5,52.5],[61.5,52.5]],
                              'nut_pocket_AF_trial_mm': 4.3, 'nut_pocket_depth_trial_mm': 3.1},
    'assumptions_not_measured': {'payload_mass_kg': mass_kg, 'dynamic_multiplier': dynamic_factor,
                                'cable_force_N': cable_N, 'load_factor': load_factor,
                                'lever_arm_mm': lever_mm, 'anchor_row_spacing_mm': row_spacing_mm,
                                'beam_span_mm':70, 'two_beams_width_each_mm':8,
                                'screw_tensile_area_assumed_mm2':2.07,
                                'beam_is_simply_supported_central_point_load':True},
    'load_screen': {'service_force_N': service_N, 'design_force_N': design_N,
                   'design_moment_Nmm':moment_Nmm,'conservative_combined_force_per_screw_N':screen_force_N,
                   'nominal_tensile_stress_MPa':screen_force_N/2.07,
                   'nominal_projected_pad_bearing_MPa':screen_force_N/(2*3)},
    'beam_sensitivity': beam_rows,
    'Pi_fastener_stack_mm': {'parts':stack,'total_under_head_to_nut_end':grip,
                            'candidate_M2_length':screw_length,'tip_beyond_nut':tip,
                            'minimum_two_pitch_tip':.8,'hardware_below_plate':below_plate,
                            'target_driver_peak_clearance_below_plate':below_plate+3.},
    'unresolved': ['actual driver PCB and cable connector envelopes',
                   'complete assembly transforms and access to underside nuts',
                   'actual cooler / board installed heights',
                   'actual payload mass, anchor spacing and material stiffness',
                   'Pi underside component and washer keepout verification',
                   'printed hole and nut pocket fit coupon',
                   'creep, vibration, thermal and complete assembly physical checks']
}
target=ROOT/'Triton_Research/pi5_m2_calculations_v04.json'
target.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
print(json.dumps({'output':str(target),'best_hole_fit':report['source_geometry_mm']['best_unconstrained_planar_hole_fit'],
                  'load':report['load_screen'],'stack':report['Pi_fastener_stack_mm']},indent=2))
