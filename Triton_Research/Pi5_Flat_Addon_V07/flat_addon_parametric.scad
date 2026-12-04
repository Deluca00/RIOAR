// V07: plain top. New add-on only; existing Top Cover is unchanged.
// User selected 35 mm from original cover TOP face to plate UNDERSIDE.
// Actual driver/cable height still requires checking.
$fn=48;
H=35;
T=6;
foot_t=3;
foot_hole=2.4;
feet=[[3.6,4],[161.4,4],[3.6,45],[161.4,45]];
module cuboid(lo,hi) {translate(lo) cube(hi-lo);}
module xz_prism(points,y0,y1) {
    translate([0,y1,0]) rotate([90,0,0]) linear_extrude(height=y1-y0) polygon(points);
}
difference() {
    union() {
        cuboid([35,-6.5,H],[130,61.5,H+T]);
        for(y=[4,45]) {
            cuboid([-1.4,y-5,0],[16,y+5,foot_t]);
            cuboid([149,y-5,0],[166.4,y+5,foot_t]);
            xz_prism([[9,2],[16,2],[45,H+1],[35,H+1]],y-5,y+5);
            xz_prism([[149,2],[156,2],[130,H+1],[120,H+1]],y-5,y+5);
        }
    }
    for(p=feet) translate([p[0],p[1],-1]) cylinder(h=foot_t+2,d=foot_hole);
}
