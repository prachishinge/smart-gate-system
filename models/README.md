# YOLO Models Directory

Place your custom trained YOLO weights file here:
`best.pt`

### Training Classes for Custom YOLOv8
Ensure your trained model has the following classes:
0: `person`
1: `helmet`
2: `safety_shoes`
3: `vest` (optional)
4: `gloves` (optional)

### How the system loads the model
When `best.pt` is present in this directory and `ultralytics` is installed:
1. The backend automatically loads the model using `YOLO("models/best.pt")`.
2. Detections are spatially mapped:
   - Helmet $\rightarrow$ Head bounding box region
   - Safety Shoes $\rightarrow$ Foot bounding box region
   - Vest $\rightarrow$ Torso bounding box region
3. If no weights file is found, the system smoothly falls back to the high-fidelity simulator engine with zero crashes.
