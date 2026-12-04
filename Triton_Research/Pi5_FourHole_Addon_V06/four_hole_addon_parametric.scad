// Triton V06 — new add-on only. Source Top Cover remains unmodified.
// Datum: lower face of new feet = upper face of existing Top Cover.
// PROTOTYPE: H, connector clearance, original fastener engagement and
// whole-headset fit must be checked before printing for final use.
$fn=48;
H=35;                    // feet datum to deck UNDERSIDE
deck_t=3;
foot_t=3;
foot_hole=2.4;           // for M2; verify printed fit
pi_hole=2.4;
spacer_h=6;
wall_h=8;
wall_t=2;
// Four existing through-hole centres, measured in Top Cover STL coordinates.
feet=[[3.6,4],[161.4,4],[3.6,45],[161.4,45]];
pi_holes=[[43.5,3],[101.5,3],[43.5,52],[101.5,52]];

module cuboid(lo,hi) { translate(lo) cube(hi-lo); }
// Extrude an x/z profile along +y; reversed x/z vertex order is immaterial
// for an OpenSCAD polygon region.
module xz_prism(points,y0,y1) {
    translate([0,y1,0]) rotate([90,0,0])
        linear_extrude(height=y1-y0) polygon(points);
}

difference() {
    union() {
        for(y=[4,45]) {
            cuboid([-1.4,y-5,0],[16,y+5,foot_t]);
            cuboid([149,y-5,0],[166.4,y+5,foot_t]);
            xz_prism([[9,2],[16,2],[42,H+.5],[35,H+.5]],y-4,y+4);
            xz_prism([[149,2],[156,2],[130,H+.5],[123,H+.5]],y-4,y+4);
            // Rail is 8 mm wide, 10 mm total depth with deck.
            cuboid([35,y-4,H-7],[130,y+4,H+.5]);
        }
        cuboid([35,-8,H],[130,70,H+deck_t]);
        for(p=pi_holes) translate([p[0],p[1],H+deck_t-.2])
            cylinder(h=spacer_h+.2,d=6);
        // Small U-shaped guide and open rear notch for cable insertion.
        cuboid([35,70-wall_t,H+deck_t-.1],[68,70,H+deck_t+wall_h]);
        cuboid([94,70-wall_t,H+deck_t-.1],[130,70,H+deck_t+wall_h]);
        cuboid([68-wall_t,56,H+deck_t-.1],[68,70,H+deck_t+wall_h]);
        cuboid([94,56,H+deck_t-.1],[94+wall_t,70,H+deck_t+wall_h]);
    }
    for(p=feet) translate([p[0],p[1],-1]) cylinder(h=foot_t+2,d=foot_hole);
    for(p=pi_holes) translate([p[0],p[1],H-9]) cylinder(h=20+spacer_h,d=pi_hole);
    cuboid([68,56,H-1],[94,71,H+deck_t+wall_h+2]);
    for(r=[[51,92],[109,122]]) cuboid([r[0],13,H-.1],[r[1],36,H+deck_t+.1]);
}
