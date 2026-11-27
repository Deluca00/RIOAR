function varargout = ui_control(varargin)
% UI_CONTROL MATLAB code for ui_control.fig
% Last Modified by GUIDE v2.5 27-Dec-2025

% Begin initialization code - DO NOT EDIT
gui_Singleton = 1;
gui_State = struct('gui_Name',       mfilename, ...
                   'gui_Singleton',  gui_Singleton, ...
                   'gui_OpeningFcn', @ui_control_OpeningFcn, ...
                   'gui_OutputFcn',  @ui_control_OutputFcn, ...
                   'gui_LayoutFcn',  [] , ...
                   'gui_Callback',   []);
if nargin && ischar(varargin{1})
    gui_State.gui_Callback = str2func(varargin{1});
end
if nargout
    [varargout{1:nargout}] = gui_mainfcn(gui_State, varargin{:});
else
    gui_mainfcn(gui_State, varargin{:});
end
% End initialization code - DO NOT EDIT


% --- Executes just before ui_control is made visible.
function ui_control_OpeningFcn(hObject, eventdata, handles, varargin)
handles.output = hObject;

% --- KHAI BÁO BIẾN TOÀN CỤC ---
global ModelName L1 L2 L3 L4
ModelName = 'ROBOT_KITHUAT_MO_HINH'; % Tên file Simulink
L1 = 495; 
L2 = 500; 
L3 = 455; 
L4 = 165;

% Load file Simulink để sẵn sàng chạy
if ~bdIsLoaded(ModelName)
    try
        load_system(ModelName);
    catch
        disp(['Chưa mở file ' ModelName '.slx']);
    end
end

% Đặt giá trị mặc định khi mở lên (Về 0 hết)
% Dùng try-catch để tránh lỗi nếu tên Tag trong GUI của bạn khác edit1...
try
    set(handles.slider1,'Value',0); set(handles.edit1,'String','0');
    set(handles.slider2,'Value',0); set(handles.edit2,'String','0');
    set(handles.slider3,'Value',0); set(handles.edit3,'String','0');
    set(handles.slider4,'Value',0); set(handles.edit4,'String','0');
catch
end

guidata(hObject, handles);

% --- Outputs from this function are returned to the command line.
function varargout = ui_control_OutputFcn(hObject, eventdata, handles) 
varargout{1} = handles.output;


% =========================================================================
%               PHẦN 1: FORWARD KINEMATICS (ĐIỀU KHIỂN KHỚP)
% =========================================================================

% --- SLIDER 1: BASE (Góc 1)
function slider1_Callback(hObject, eventdata, handles)
    global ModelName L1 L2 L3 L4
    % 1. Lấy giá trị góc
    t1 = get(handles.slider1,'Value'); set(handles.edit1,'String',num2str(t1));
    t2 = get(handles.slider2,'Value');
    t3 = get(handles.slider3,'Value');
    t4 = get(handles.slider4,'Value');
    
    % 2. Gửi sang Simulink
    gui_update_simulink(t1, t2, t3, t4);

    % 3. Tính toán vị trí đầu cuối (FK)
    [Px, Py, Pz] = calculate_FK(t1, t2, t3, t4, L1, L2, L3, L4);
    
    % 4. Hiển thị tọa độ ra màn hình
    set(handles.edit5,'String',num2str(Px)); set(handles.slider5,'Value',Px);
    set(handles.edit6,'String',num2str(Py)); set(handles.slider6,'Value',Py);
    set(handles.edit7,'String',num2str(Pz)); set(handles.slider7,'Value',Pz);

function slider1_CreateFcn(hObject, eventdata, handles)
if isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
    set(hObject,'BackgroundColor',[.9 .9 .9]);
end


% --- SLIDER 2: SHOULDER (Góc 2)
function slider2_Callback(hObject, eventdata, handles)
    global ModelName L1 L2 L3 L4
    t1 = get(handles.slider1,'Value');
    t2 = get(handles.slider2,'Value'); set(handles.edit2,'String',num2str(t2));
    t3 = get(handles.slider3,'Value');
    t4 = get(handles.slider4,'Value');
    
    gui_update_simulink(t1, t2, t3, t4);
    [Px, Py, Pz] = calculate_FK(t1, t2, t3, t4, L1, L2, L3, L4);
    
    set(handles.edit5,'String',num2str(Px)); set(handles.slider5,'Value',Px);
    set(handles.edit6,'String',num2str(Py)); set(handles.slider6,'Value',Py);
    set(handles.edit7,'String',num2str(Pz)); set(handles.slider7,'Value',Pz);

function slider2_CreateFcn(hObject, eventdata, handles)
if isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
    set(hObject,'BackgroundColor',[.9 .9 .9]);
end


% --- SLIDER 3: ELBOW (Góc 3)
function slider3_Callback(hObject, eventdata, handles)
    global ModelName L1 L2 L3 L4
    t1 = get(handles.slider1,'Value');
    t2 = get(handles.slider2,'Value');
    t3 = get(handles.slider3,'Value'); set(handles.edit3,'String',num2str(t3));
    t4 = get(handles.slider4,'Value');
    
    gui_update_simulink(t1, t2, t3, t4);
    [Px, Py, Pz] = calculate_FK(t1, t2, t3, t4, L1, L2, L3, L4);
    
    set(handles.edit5,'String',num2str(Px)); set(handles.slider5,'Value',Px);
    set(handles.edit6,'String',num2str(Py)); set(handles.slider6,'Value',Py);
    set(handles.edit7,'String',num2str(Pz)); set(handles.slider7,'Value',Pz);

function slider3_CreateFcn(hObject, eventdata, handles)
if isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
    set(hObject,'BackgroundColor',[.9 .9 .9]);
end


% --- SLIDER 4: WRIST (Góc 4)
function slider4_Callback(hObject, eventdata, handles)
    global ModelName L1 L2 L3 L4
    t1 = get(handles.slider1,'Value');
    t2 = get(handles.slider2,'Value');
    t3 = get(handles.slider3,'Value');
    t4 = get(handles.slider4,'Value'); set(handles.edit4,'String',num2str(t4));
    
    gui_update_simulink(t1, t2, t3, t4);
    [Px, Py, Pz] = calculate_FK(t1, t2, t3, t4, L1, L2, L3, L4);
    
    set(handles.edit5,'String',num2str(Px)); set(handles.slider5,'Value',Px);
    set(handles.edit6,'String',num2str(Py)); set(handles.slider6,'Value',Py);
    set(handles.edit7,'String',num2str(Pz)); set(handles.slider7,'Value',Pz);

function slider4_CreateFcn(hObject, eventdata, handles)
if isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
    set(hObject,'BackgroundColor',[.9 .9 .9]);
end


% =========================================================================
%               PHẦN 2: INVERSE KINEMATICS (ĐIỀU KHIỂN TỌA ĐỘ)
% =========================================================================

% --- SLIDER 5: Px
function slider5_Callback(hObject, eventdata, handles)
    global ModelName L1 L2 L3 L4
    % 1. Lấy tọa độ mong muốn
    Px_inv = get(handles.slider5,'Value'); set(handles.edit5,'String',num2str(Px_inv));
    Py_inv = get(handles.slider6,'Value');
    Pz_inv = get(handles.slider7,'Value');
    
    % 2. Tính toán & Cập nhật
    run_IK_and_Update(Px_inv, Py_inv, Pz_inv, handles);

function slider5_CreateFcn(hObject, eventdata, handles)
if isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
    set(hObject,'BackgroundColor',[.9 .9 .9]);
end


% --- SLIDER 6: Py
function slider6_Callback(hObject, eventdata, handles)
    global ModelName L1 L2 L3 L4
    Px_inv = get(handles.slider5,'Value');
    Py_inv = get(handles.slider6,'Value'); set(handles.edit6,'String',num2str(Py_inv));
    Pz_inv = get(handles.slider7,'Value');
    
    run_IK_and_Update(Px_inv, Py_inv, Pz_inv, handles);

function slider6_CreateFcn(hObject, eventdata, handles)
if isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
    set(hObject,'BackgroundColor',[.9 .9 .9]);
end


% --- SLIDER 7: Pz
function slider7_Callback(hObject, eventdata, handles)
    global ModelName L1 L2 L3 L4
    Px_inv = get(handles.slider5,'Value');
    Py_inv = get(handles.slider6,'Value');
    Pz_inv = get(handles.slider7,'Value'); set(handles.edit7,'String',num2str(Pz_inv));
    
    run_IK_and_Update(Px_inv, Py_inv, Pz_inv, handles);

function slider7_CreateFcn(hObject, eventdata, handles)
if isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
    set(hObject,'BackgroundColor',[.9 .9 .9]);
end


% =========================================================================
%               CÁC HÀM HỖ TRỢ (HELPER FUNCTIONS)
% =========================================================================

function [Px, Py, Pz] = calculate_FK(t1, t2, t3, t4, L1, L2, L3, L4)
    c1=cosd(t1); s1=sind(t1);
    c2=cosd(t2); s2=sind(t2);
    c23=cosd(t2+t3); s23=sind(t2+t3);
    c234=cosd(t2+t3+t4); s234=sind(t2+t3+t4);
    
    Px = c1 * (L2*c2 + L3*c23 + L4*c234);
    Py = s1 * (L2*c2 + L3*c23 + L4*c234);
    Pz = L1 + L2*s2 + L3*s23 + L4*s234;
end

function gui_update_simulink(t1, t2, t3, t4)
    global ModelName
    try
        set_param([ModelName '/Slider Gain'], 'Gain', num2str(t1));
        set_param([ModelName '/Slider Gain1'],'Gain', num2str(t2));
        set_param([ModelName '/Slider Gain2'],'Gain', num2str(t3));
        set_param([ModelName '/Slider Gain3'],'Gain', num2str(t4));
    catch
    end
end

function run_IK_and_Update(Px_inv, Py_inv, Pz_inv, handles)
    global ModelName L1 L2 L3 L4
    try
        t1_inv = atan2d(Py_inv, Px_inv);
        nx = Px_inv*cosd(t1_inv) + Py_inv*sind(t1_inv) - L4;
        ny = L1 - Pz_inv; 
        M = (nx*nx + ny*ny - L2*L2 - L3*L3) / (2*L2*L3);
        
        if abs(M) > 1
            % disp('Ngoài tầm với!'); 
            return; 
        end
        
        t3_inv = atan2d(sqrt(1-M*M), M);
        A = ny * (L3*cosd(t3_inv) + L2) - L3*sind(t3_inv)*nx;
        B = nx * (L3*cosd(t3_inv) + L2) + L3*sind(t3_inv)*ny;
        t2_inv = atan2d(A, B);
        t4_inv = -t2_inv - t3_inv;
        
        % Cập nhật giao diện FK
        set(handles.slider1,'Value',t1_inv); set(handles.edit1,'String',num2str(t1_inv));
        set(handles.slider2,'Value',t2_inv); set(handles.edit2,'String',num2str(t2_inv));
        set(handles.slider3,'Value',t3_inv); set(handles.edit3,'String',num2str(t3_inv));
        set(handles.slider4,'Value',t4_inv); set(handles.edit4,'String',num2str(t4_inv));
        
        % Gửi sang Simulink
        gui_update_simulink(t1_inv, t2_inv, t3_inv, t4_inv);
    catch
    end
end


% =========================================================================
%               CÁC Ô NHẬP LIỆU (EDIT TEXT)
% =========================================================================
function edit1_Callback(hObject, eventdata, handles)
    val = str2double(get(hObject,'String'));
    set(handles.slider1,'Value',val); slider1_Callback(handles.slider1, eventdata, handles);
function edit1_CreateFcn(hObject, eventdata, handles)
    if ispc && isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
        set(hObject,'BackgroundColor','white');
    end

function edit2_Callback(hObject, eventdata, handles)
    val = str2double(get(hObject,'String'));
    set(handles.slider2,'Value',val); slider2_Callback(handles.slider2, eventdata, handles);
function edit2_CreateFcn(hObject, eventdata, handles)
    if ispc && isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
        set(hObject,'BackgroundColor','white');
    end

function edit3_Callback(hObject, eventdata, handles)
    val = str2double(get(hObject,'String'));
    set(handles.slider3,'Value',val); slider3_Callback(handles.slider3, eventdata, handles);
function edit3_CreateFcn(hObject, eventdata, handles)
    if ispc && isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
        set(hObject,'BackgroundColor','white');
    end

function edit4_Callback(hObject, eventdata, handles)
    val = str2double(get(hObject,'String'));
    set(handles.slider4,'Value',val); slider4_Callback(handles.slider4, eventdata, handles);
function edit4_CreateFcn(hObject, eventdata, handles)
    if ispc && isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
        set(hObject,'BackgroundColor','white');
    end

function edit5_Callback(hObject, eventdata, handles); end
function edit5_CreateFcn(hObject, eventdata, handles)
    if ispc && isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
        set(hObject,'BackgroundColor','white');
    end

function edit6_Callback(hObject, eventdata, handles); end
function edit6_CreateFcn(hObject, eventdata, handles)
    if ispc && isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
        set(hObject,'BackgroundColor','white');
    end

function edit7_Callback(hObject, eventdata, handles); end
function edit7_CreateFcn(hObject, eventdata, handles)
    if ispc && isequal(get(hObject,'BackgroundColor'), get(0,'defaultUicontrolBackgroundColor'))
        set(hObject,'BackgroundColor','white');
    end


% =========================================================================
%               CÁC NÚT BẤM (BUTTONS)
% =========================================================================

% Nút DEFAULT (Về 0)
function default_Callback(hObject, eventdata, handles)
    global ModelName
    try
        set(handles.slider1,'Value',0); set(handles.edit1,'String','0');
        set(handles.slider2,'Value',0); set(handles.edit2,'String','0');
        set(handles.slider3,'Value',0); set(handles.edit3,'String','0');
        set(handles.slider4,'Value',0); set(handles.edit4,'String','0');
        
        gui_update_simulink(0, 0, 0, 0);
    catch
    end

% Nút CLOSE
function close_Callback(hObject, eventdata, handles)
    close;

% Nút Inverse (Gọi hàm như slider)
function Inverse_Callback(hObject, eventdata, handles)
    % Nút này có thể để trống nếu bạn dùng slider Px,Py,Pz để điều khiển trực tiếp
    % Hoặc code để lấy giá trị từ edit text rồi chạy IK
    global ModelName L1 L2 L3 L4
    Px = str2double(get(handles.edit5,'String'));
    Py = str2double(get(handles.edit6,'String'));
    Pz = str2double(get(handles.edit7,'String'));
    run_IK_and_Update(Px, Py, Pz, handles);

% Các hàm trống để giữ GUI không lỗi
function pushbutton1_Callback(hObject, eventdata, handles); end
function pushbutton2_Callback(hObject, eventdata, handles); end
function pushbutton3_Callback(~, eventdata, handles); end