% Simscape(TM) Multibody(TM) version: 7.7

% This is a model data file derived from a Simscape Multibody Import XML file using the smimport function.
% The data in this file sets the block parameter values in an imported Simscape Multibody model.
% For more information on this file, see the smimport function help page in the Simscape Multibody documentation.
% You can modify numerical values, but avoid any other changes to this file.
% Do not add code to this file. Do not edit the physical units shown in comments.

%%%VariableName:smiData


%============= RigidTransform =============%

%Initialize the RigidTransform structure array by filling in null values.
smiData.RigidTransform(11).translation = [0.0 0.0 0.0];
smiData.RigidTransform(11).angle = 0.0;
smiData.RigidTransform(11).axis = [0.0 0.0 0.0];
smiData.RigidTransform(11).ID = "";

%Translation Method - Cartesian
%Rotation Method - Arbitrary Axis
smiData.RigidTransform(1).translation = [0 -1.2212453270876722e-12 -89.999999999997527];  % mm
smiData.RigidTransform(1).angle = 6.9496608984007045e-15;  % rad
smiData.RigidTransform(1).axis = [-0.99971285046855018 0.023962817197612778 -8.3242816845287291e-17];
smiData.RigidTransform(1).ID = "B[Base1-2:-:Base2-2]";

%Translation Method - Cartesian
%Rotation Method - Arbitrary Axis
smiData.RigidTransform(2).translation = [-500.00000000000637 2.1742607714259066e-12 -90.000000000003809];  % mm
smiData.RigidTransform(2).angle = 7.0511273425309612e-15;  % rad
smiData.RigidTransform(2).axis = [-0.5293183784280503 0.84842327541051066 -1.5832814009643664e-15];
smiData.RigidTransform(2).ID = "F[Base1-2:-:Base2-2]";

%Translation Method - Cartesian
%Rotation Method - Arbitrary Axis
smiData.RigidTransform(3).translation = [0 0 80.000000000000014];  % mm
smiData.RigidTransform(3).angle = 0;  % rad
smiData.RigidTransform(3).axis = [0 0 0];
smiData.RigidTransform(3).ID = "B[Base-1:-:Base1-2]";

%Translation Method - Cartesian
%Rotation Method - Arbitrary Axis
smiData.RigidTransform(4).translation = [-6.0226317086664123 414.99999999999943 -1.2438938767900254e-12];  % mm
smiData.RigidTransform(4).angle = 2.0943951023931917;  % rad
smiData.RigidTransform(4).axis = [0.57735026918962451 -0.57735026918962462 0.57735026918962817];
smiData.RigidTransform(4).ID = "F[Base-1:-:Base1-2]";

%Translation Method - Cartesian
%Rotation Method - Arbitrary Axis
smiData.RigidTransform(5).translation = [1.1102230246251565e-13 -1.5543122344752192e-12 -89.999999999999972];  % mm
smiData.RigidTransform(5).angle = 6.9536580408270101e-15;  % rad
smiData.RigidTransform(5).axis = [-0.99987253484327776 -0.015966028500491461 5.5504075493666303e-17];
smiData.RigidTransform(5).ID = "B[Base2-2:-:Base3-2]";

%Translation Method - Cartesian
%Rotation Method - Arbitrary Axis
smiData.RigidTransform(6).translation = [-455.00000000000767 0.44228568948065572 -90.000000000008924];  % mm
smiData.RigidTransform(6).angle = 1.2680205422552492e-14;  % rad
smiData.RigidTransform(6).axis = [0.33545608640945768 0.94205584446509871 2.0035889039298424e-15];
smiData.RigidTransform(6).ID = "F[Base2-2:-:Base3-2]";

%Translation Method - Cartesian
%Rotation Method - Arbitrary Axis
smiData.RigidTransform(7).translation = [0 -2.2204460492503131e-13 90.002000000000024];  % mm
smiData.RigidTransform(7).angle = 3.1415926535897931;  % rad
smiData.RigidTransform(7).axis = [1 0 -8.3266726846886741e-17];
smiData.RigidTransform(7).ID = "B[Base3-2:-:Base4-2]";

%Translation Method - Cartesian
%Rotation Method - Arbitrary Axis
smiData.RigidTransform(8).translation = [-165.14432804217222 -3.0127011996228248e-12 90.002000000008536];  % mm
smiData.RigidTransform(8).angle = 3.141592653589786;  % rad
smiData.RigidTransform(8).axis = [1 -2.8706214213810131e-30 -7.8210512968992776e-16];
smiData.RigidTransform(8).ID = "F[Base3-2:-:Base4-2]";

%Translation Method - Cartesian
%Rotation Method - Arbitrary Axis
smiData.RigidTransform(9).translation = [0 0 0];  % mm
smiData.RigidTransform(9).angle = 2.0943951023931953;  % rad
smiData.RigidTransform(9).axis = [-0.57735026918962584 -0.57735026918962584 -0.57735026918962584];
smiData.RigidTransform(9).ID = "B[Base-1:-:]";

%Translation Method - Cartesian
%Rotation Method - Arbitrary Axis
smiData.RigidTransform(10).translation = [344.85854685726315 286.30282400895067 540.95033862934667];  % mm
smiData.RigidTransform(10).angle = 1.5707963267949034;  % rad
smiData.RigidTransform(10).axis = [1.8056063274863354e-15 1.6392775991832514e-15 1];
smiData.RigidTransform(10).ID = "F[Base-1:-:]";

%Translation Method - Cartesian
%Rotation Method - Arbitrary Axis
smiData.RigidTransform(11).translation = [344.85854685726315 286.30282400895067 540.95033862934667];  % mm
smiData.RigidTransform(11).angle = 3.141592653589786;  % rad
smiData.RigidTransform(11).axis = [1.2344250655411327e-15 -0.70710678118654746 -0.70710678118654757];
smiData.RigidTransform(11).ID = "RootGround[Base-1]";


%============= Solid =============%
%Center of Mass (CoM) %Moments of Inertia (MoI) %Product of Inertia (PoI)

%Initialize the Solid structure array by filling in null values.
smiData.Solid(5).mass = 0.0;
smiData.Solid(5).CoM = [0.0 0.0 0.0];
smiData.Solid(5).MoI = [0.0 0.0 0.0];
smiData.Solid(5).PoI = [0.0 0.0 0.0];
smiData.Solid(5).color = [0.0 0.0 0.0];
smiData.Solid(5).opacity = 0.0;
smiData.Solid(5).ID = "";

%Inertia Type - Custom
%Visual Properties - Simple
smiData.Solid(1).mass = 16.86509575243609;  % kg
smiData.Solid(1).CoM = [0 0 77.292466454067409];  % mm
smiData.Solid(1).MoI = [322945.52984078211 322945.52984078211 423197.42861717718];  % kg*mm^2
smiData.Solid(1).PoI = [0 0 0];  % kg*mm^2
smiData.Solid(1).color = [0.25098039215686274 0.25098039215686274 0.25098039215686274];
smiData.Solid(1).opacity = 1;
smiData.Solid(1).ID = "Base*:*Default";

%Inertia Type - Custom
%Visual Properties - Simple
smiData.Solid(2).mass = 16.500610111924143;  % kg
smiData.Solid(2).CoM = [-3.6137928022165684 124.00779589363178 1.0890433361691344e-06];  % mm
smiData.Solid(2).MoI = [370170.91460374143 128729.93784520731 405866.47688701167];  % kg*mm^2
smiData.Solid(2).PoI = [0.00040781317902930178 -0.0059515276748186947 5778.0193305045223];  % kg*mm^2
smiData.Solid(2).color = [0.50196078431372548 0.50196078431372548 1];
smiData.Solid(2).opacity = 1;
smiData.Solid(2).ID = "Base1*:*Default";

%Inertia Type - Custom
%Visual Properties - Simple
smiData.Solid(3).mass = 14.205717115144944;  % kg
smiData.Solid(3).CoM = [-314.87605467588293 -9.1564349680320066e-05 -2.5039971647210958e-07];  % mm
smiData.Solid(3).MoI = [144525.79513396864 675047.16853809881 586185.68391458073];  % kg*mm^2
smiData.Solid(3).PoI = [-0.0040769666336242655 -0.00034114436511163205 -0.18013820391481999];  % kg*mm^2
smiData.Solid(3).color = [1 0.75294117647058822 1];
smiData.Solid(3).opacity = 1;
smiData.Solid(3).ID = "Base2*:*Default";

%Inertia Type - Custom
%Visual Properties - Simple
smiData.Solid(4).mass = 9.6861748826245506;  % kg
smiData.Solid(4).CoM = [-254.30246600199985 0.26699946100703642 7.4110342962208427e-08];  % mm
smiData.Solid(4).MoI = [37667.939716037603 269572.19683734415 264577.29514650989];  % kg*mm^2
smiData.Solid(4).PoI = [0.0012934760526097189 0.0001578139051761697 284.15816333177736];  % kg*mm^2
smiData.Solid(4).color = [0.50196078431372548 1 0.50196078431372548];
smiData.Solid(4).opacity = 1;
smiData.Solid(4).ID = "Base3*:*Default";

%Inertia Type - Custom
%Visual Properties - Simple
smiData.Solid(5).mass = 1.163655787586342;  % kg
smiData.Solid(5).CoM = [-158.45639740029412 -3.6003513410231999e-05 4.0521143574390536e-05];  % mm
smiData.Solid(5).MoI = [2176.0889603301944 5990.2589920675218 6511.3910451961465];  % kg*mm^2
smiData.Solid(5).PoI = [-0.0040674298747073344 -0.0027513908554254833 0.0040032003477778848];  % kg*mm^2
smiData.Solid(5).color = [0.50196078431372548 1 1];
smiData.Solid(5).opacity = 1;
smiData.Solid(5).ID = "Base4*:*Default";


%============= Joint =============%
%X Revolute Primitive (Rx) %Y Revolute Primitive (Ry) %Z Revolute Primitive (Rz)
%X Prismatic Primitive (Px) %Y Prismatic Primitive (Py) %Z Prismatic Primitive (Pz) %Spherical Primitive (S)
%Constant Velocity Primitive (CV) %Lead Screw Primitive (LS)
%Position Target (Pos)

%Initialize the RevoluteJoint structure array by filling in null values.
smiData.RevoluteJoint(4).Rz.Pos = 0.0;
smiData.RevoluteJoint(4).ID = "";

smiData.RevoluteJoint(1).Rz.Pos = -7.624359986968873;  % deg
smiData.RevoluteJoint(1).ID = "[Base1-2:-:Base2-2]";

smiData.RevoluteJoint(2).Rz.Pos = -59.004772161419183;  % deg
smiData.RevoluteJoint(2).ID = "[Base-1:-:Base1-2]";

smiData.RevoluteJoint(3).Rz.Pos = 16.60528019835866;  % deg
smiData.RevoluteJoint(3).ID = "[Base2-2:-:Base3-2]";

smiData.RevoluteJoint(4).Rz.Pos = -30.417669950645841;  % deg
smiData.RevoluteJoint(4).ID = "[Base3-2:-:Base4-2]";

