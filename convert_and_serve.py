import os
import sys
import http.server
import socketserver
import xml.etree.ElementTree as ET
import json
import argparse
import glob
import zipfile
import time

from server import ARDigitalTwinServer, DIRECTORY

PORT = 8000
PROJECT_DIR = os.path.dirname(os.path.abspath(__file__))

def parse_xml_and_convert(xml_path, source_dir, out_dir):
    from OCP.STEPControl import STEPControl_Reader
    from OCP.IFSelect import IFSelect_RetDone
    from OCP.BRepMesh import BRepMesh_IncrementalMesh
    from OCP.StlAPI import StlAPI_Writer

    print(f"Parsing XML: {xml_path}")
    tree = ET.parse(xml_path)
    root = tree.getroot()
    
    # Sometimes there is no namespace prefix if we strip it, let's just strip namespaces for easier search
    for elem in root.iter():
        if '}' in elem.tag:
            elem.tag = elem.tag.split('}', 1)[1]
            
    # 1. Parse Parts
    parts = {}
    for part_node in root.findall('.//Part'):
        uid = part_node.attrib.get('uid')
        name = part_node.attrib.get('name')
        geom_node = part_node.find('GeometryFile')
        
        # Parse Colors
        color = [0.58, 0.63, 0.72] # Default slate gray
        vis_node = part_node.find('VisualProperties')
        if vis_node is not None:
            diffuse_node = vis_node.find('Diffuse')
            if diffuse_node is not None:
                r = float(diffuse_node.attrib.get('r', 0.58))
                g = float(diffuse_node.attrib.get('g', 0.63))
                b = float(diffuse_node.attrib.get('b', 0.72))
                color = [r, g, b]

        # Parse Mass
        mass = 0.0
        mass_node = part_node.find('.//Mass')
        if mass_node is not None and mass_node.text:
            mass = float(mass_node.text)

        if geom_node is not None:
            step_file = geom_node.attrib.get('name')
            parts[uid] = {
                'name': name,
                'step_file': step_file,
                'stl_file': f"{name}.stl",
                'color': color,
                'mass': mass
            }
            
    # 2. Parse Instances
    instances = []
    for inst_node in root.findall('.//Instance'):
        name = inst_node.attrib.get('name')
        uid = inst_node.attrib.get('uid')
        entity_uid = inst_node.attrib.get('entityUid')
        
        transform_node = inst_node.find('Transform')
        translation = [0,0,0]
        rotation = [1,0,0, 0,1,0, 0,0,1]
        
        if transform_node is not None:
            trans_node = transform_node.find('Translation')
            rot_node = transform_node.find('Rotation')
            if trans_node is not None and trans_node.text:
                translation = [float(x) for x in trans_node.text.split()]
            if rot_node is not None and rot_node.text:
                rotation = [float(x) for x in rot_node.text.split()]
                
        part_info = parts.get(entity_uid, {})
        instances.append({
            'name': name,
            'uid': uid,
            'part_name': part_info.get('name', 'Unknown'),
            'stl_file': part_info.get('stl_file', ''),
            'color': part_info.get('color', [0.58, 0.63, 0.72]),
            'mass': part_info.get('mass', 0.0),
            'translation': translation,
            'rotation': rotation
        })
        
    # --- Parse Constraints for Joints ---
    grounded_uid = None
    for inst in root.findall('.//Instance'):
        if inst.attrib.get('grounded') == 'true':
            grounded_uid = inst.attrib.get('uid')
            break
            
    from collections import defaultdict
    graph = defaultdict(list)
    for conc in root.findall('.//Concentric'):
        geoms = conc.findall('ConstraintGeometry')
        if len(geoms) == 2:
            uid0 = geoms[0].find('.//Uid').text
            pos0 = [float(x) for x in geoms[0].find('Position').text.split()]
            axis0 = [float(x) for x in geoms[0].find('Axis').text.split()]
            
            uid1 = geoms[1].find('.//Uid').text
            pos1 = [float(x) for x in geoms[1].find('Position').text.split()]
            axis1 = [float(x) for x in geoms[1].find('Axis').text.split()]
            
            graph[uid0].append({'neighbor': uid1, 'pos': pos0, 'axis': axis0})
            graph[uid1].append({'neighbor': uid0, 'pos': pos1, 'axis': axis1})
            
    joints = []
    if grounded_uid:
        visited = set([grounded_uid])
        queue = [grounded_uid]
        while queue:
            current = queue.pop(0)
            for edge in graph[current]:
                nxt = edge['neighbor']
                if nxt not in visited:
                    visited.add(nxt)
                    queue.append(nxt)
                    joints.append({
                        'parent': current,
                        'child': nxt,
                        'pivot': edge['pos'],
                        'axis': edge['axis']
                    })
        
    # Write JSON
    json_path = os.path.join(out_dir, 'assembly.json')
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump({'instances': instances, 'joints': joints}, f, indent=2)
    print(f"Exported {len(instances)} instances and {len(joints)} joints to assembly.json")
    
    # 3. Convert STEP to STL for each unique part
    
    unique_parts = list(parts.values())
    for part in unique_parts:
        step_path = os.path.join(source_dir, part['step_file'])
        stl_path = os.path.join(out_dir, part['stl_file'])
        
        if not os.path.exists(step_path):
            print(f"Warning: Missing STEP file {step_path}")
            continue
            
        if os.path.exists(stl_path):
            print(f"STL already exists for {part['name']}")
            continue
            
        print(f"Converting {part['step_file']} to STL...")
        reader = STEPControl_Reader()
        status = reader.ReadFile(step_path)
        if status == IFSelect_RetDone:
            reader.TransferRoots()
            shape = reader.OneShape()
            mesh = BRepMesh_IncrementalMesh(shape, 0.5)
            mesh.Perform()
            writer = StlAPI_Writer()
            writer.Write(shape, stl_path)
            print(f"  -> Successfully converted {part['stl_file']}")
        else:
            print(f"  -> Failed to read {part['step_file']}")

class CustomHTTPRequestHandler(ARDigitalTwinServer):
    # Share the viewer's metadata and cache policy; retain conversion uploads.
    def do_GET(self):
        if self.path.startswith('/api/parts/') and self.path != '/api/parts/':
            part_name = self.path[len('/api/parts/'):].strip().lower()
            try:
                asm_path = os.path.join(DIRECTORY, 'assembly.json')
                with open(asm_path, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                    
                match = None
                for inst in data.get('instances', []):
                    pname = inst.get('part_name', '').lower()
                    uname = inst.get('name', '').lower()
                    if part_name in pname or part_name in uname:
                        match = inst
                        break
                        
                if match:
                    self.send_response(200)
                    self.send_header('Content-type', 'application/json; charset=utf-8')
                    self.end_headers()
                    self.wfile.write(json.dumps({"status": "success", "part": match}, ensure_ascii=False).encode('utf-8'))
                else:
                    self.send_response(404)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    self.wfile.write(json.dumps({"status": "error", "message": f"Part {part_name} not found"}).encode())
                return
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({"status": "error", "message": str(e)}).encode())
                return
                
        # Default static file handler
        return super().do_GET()

    def do_POST(self):
        if self.path == '/upload':
            try:
                from OCP.STEPControl import STEPControl_Reader
                from OCP.BRepMesh import BRepMesh_IncrementalMesh
                from OCP.StlAPI import StlAPI_Writer
                from OCP.TopExp import TopExp_Explorer
                from OCP.TopAbs import TopAbs_SOLID

                content_length = int(self.headers['Content-Length'])
                file_name = self.headers.get('X-File-Name', 'upload.zip').lower()
                upload_data = self.rfile.read(content_length)
                
                device_id = "device_" + str(int(time.time()))
                device_dir = os.path.join(PROJECT_DIR, "devices", device_id)
                os.makedirs(device_dir, exist_ok=True)
                
                if file_name.endswith('.step') or file_name.endswith('.stp'):
                    step_path = os.path.join(device_dir, file_name)
                    with open(step_path, 'wb') as f:
                        f.write(upload_data)
                    
                    print(f"\n[UPLOAD] Found STEP file: {file_name}. Extracting solids...")
                    
                    reader = STEPControl_Reader()
                    reader.ReadFile(step_path)
                    reader.TransferRoots()
                    shape = reader.OneShape()
                    
                    explorer = TopExp_Explorer(shape, TopAbs_SOLID)
                    instances = []
                    idx = 0
                    while explorer.More():
                        solid = explorer.Current()
                        stl_name = f"Part_{idx}.stl"
                        stl_path = os.path.join(DIRECTORY, stl_name)
                        
                        mesh = BRepMesh_IncrementalMesh(solid, 0.5)
                        mesh.Perform()
                        writer = StlAPI_Writer()
                        writer.Write(solid, stl_path)
                        
                        instances.append({
                            "uid": f"Part_{idx}",
                            "part_name": f"Part_{idx}",
                            "stl_file": stl_name,
                            "translation": [0, 0, 0],
                            "rotation": [1, 0, 0, 0, 1, 0, 0, 0, 1],
                            "mass": 1.0,
                            "color": [0.6, 0.6, 0.6]
                        })
                        idx += 1
                        explorer.Next()
                        
                    with open(os.path.join(DIRECTORY, 'assembly.json'), 'w') as f:
                        json.dump({"device_name": file_name.split('.')[0], "instances": instances, "joints": []}, f, indent=2)
                        
                    print(f"  -> Extracted {idx} parts to assembly.json")
                    
                    self.send_response(200)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    self.wfile.write(json.dumps({"status": "success", "device_id": device_id}).encode())
                    
                else:
                    zip_path = os.path.join(device_dir, file_name)
                    with open(zip_path, 'wb') as f:
                        f.write(upload_data)
                        
                    with zipfile.ZipFile(zip_path, 'r') as zip_ref:
                        zip_ref.extractall(device_dir)
                        
                    xml_files = glob.glob(os.path.join(device_dir, "**/*.xml"), recursive=True)
                    if xml_files:
                        xml_path = xml_files[0]
                        source_dir = os.path.dirname(xml_path)
                        print(f"\n[UPLOAD] Found XML: {xml_path}. Starting conversion...")
                        parse_xml_and_convert(xml_path, source_dir, DIRECTORY)
                        
                        # Overwrite assembly.json with device_name
                        with open(os.path.join(DIRECTORY, 'assembly.json'), 'r') as f:
                            asm_data = json.load(f)
                        asm_data["device_name"] = file_name.split('.')[0]
                        with open(os.path.join(DIRECTORY, 'assembly.json'), 'w') as f:
                            json.dump(asm_data, f, indent=2)
                        
                        self.send_response(200)
                        self.send_header('Content-type', 'application/json')
                        self.end_headers()
                        self.wfile.write(json.dumps({"status": "success", "device_id": device_id}).encode())
                    else:
                        self.send_response(400)
                        self.send_header('Content-type', 'application/json')
                        self.end_headers()
                        self.wfile.write(json.dumps({"status": "error", "message": "No XML found in ZIP"}).encode())
            except Exception as e:
                print(f'\n[ERROR] {e}')
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({"status": "error", "message": str(e)}).encode())
        else:
            self.send_response(404)
            self.end_headers()

def start_server():
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", PORT), CustomHTTPRequestHandler) as httpd:
        print(f"\n" + "="*50)
        print(f"Server running at http://localhost:{PORT}")
        print(f"Open this URL in your web browser to view the 3D model.")
        print(f"="*50 + "\n")
        httpd.serve_forever()

if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description="Convert CAD to STL and serve the digital twin")
    parser.add_argument("--source", default=os.path.join(PROJECT_DIR, "arm_robot"),
                        help="Folder containing CAD and Simscape XML files")
    parser.add_argument("--serve-only", action="store_true", help="Use existing STL files; no OCP required")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    PORT = args.port

    if not args.serve_only:
        source_dir = os.path.abspath(args.source)
        xml_files = sorted(glob.glob(os.path.join(source_dir, "*.xml")))
        if not xml_files:
            parser.error(f"No Simscape XML assembly found in {source_dir}")
        if len(xml_files) > 1:
            print(f"Warning: Multiple XML files found. Using {xml_files[0]}")
        os.makedirs(DIRECTORY, exist_ok=True)
        parse_xml_and_convert(xml_files[0], source_dir, DIRECTORY)

    try:
        start_server()
    except KeyboardInterrupt:
        print("\nShutting down server.")
