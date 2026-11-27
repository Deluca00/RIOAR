import sys
import os
from OCP.STEPControl import STEPControl_Reader
from OCP.IFSelect import IFSelect_RetDone

def main():
    if len(sys.argv) < 2:
        print("Usage: python read_step_assembly.py <path_to_step_file>")
        sys.exit(1)

    step_file = sys.argv[1]
    
    if not os.path.exists(step_file):
        print(f"Error: File '{step_file}' does not exist.")
        sys.exit(1)

    print(f"Loading STEP file: {step_file} ...")
    
    reader = STEPControl_Reader()
    status = reader.ReadFile(step_file)
    
    if status == IFSelect_RetDone:
        print("File read successfully.")
        
        # Transfer all roots
        reader.TransferRoots()
        
        # Get the number of shapes
        num_shapes = reader.NbShapes()
        print(f"Number of shapes: {num_shapes}")
        
        shape = reader.OneShape()
        if not shape.IsNull():
            print(f"Main shape type loaded: {shape.ShapeType()}")
        else:
            print("Failed to load shape geometry.")
    else:
        print("Failed to read the STEP file.")

if __name__ == '__main__':
    main()
