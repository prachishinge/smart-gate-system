"""
FastAPI Server for AI Vision-Based PPE Detection & Smart Entry Gate Automation
"""
import os
import io
import time
from typing import Optional
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend.config import (
    BASE_DIR, FRONTEND_DIR, VIOLATIONS_DIR, ZONES, DEFAULT_ZONE,
    STATUS_APPROVED, STATUS_DENIED, STATUS_MANUAL_VERIFY, CAMERA_SOURCE
)
from backend.compliance_engine import ComplianceEngine
from backend.detector import VisionDetectionPipeline
from backend.database import (
    get_recent_logs, get_workers, get_analytics_summary,
    log_compliance_event
)
from backend.report_generator import generate_csv_report, generate_summary_text_report

app = FastAPI(
    title="AI PPE Detection & Smart Entry Gate System",
    description="Intelligent Access Control, Multi-Worker Tracking & Compliance Analytics",
    version="2.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize engines
compliance_engine = ComplianceEngine(DEFAULT_ZONE)
detector_pipeline = VisionDetectionPipeline(compliance_engine)
current_camera_source = CAMERA_SOURCE

# Static file mounts
if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")

if VIOLATIONS_DIR.exists():
    app.mount("/violations", StaticFiles(directory=str(VIOLATIONS_DIR)), name="violations")

# Models for request bodies
class ZoneChangeRequest(BaseModel):
    zone_id: str

class ManualVerifyRequest(BaseModel):
    log_id: int
    decision: str
    officer_name: str
    remarks: Optional[str] = ""

class SimulationRequest(BaseModel):
    scenario: Optional[str] = "random"
    worker_code: Optional[str] = None

# Routes
@app.get("/", response_class=HTMLResponse)
async def serve_index():
    index_file = FRONTEND_DIR / "index.html"
    if index_file.exists():
        with open(index_file, "r", encoding="utf-8") as f:
            return HTMLResponse(content=f.read())
    return HTMLResponse("<h1>AI PPE Detection System</h1><p>Frontend file not found.</p>")

@app.get("/style.css")
async def serve_style_css():
    css_file = FRONTEND_DIR / "style.css"
    if not css_file.exists():
        css_file = FRONTEND_DIR / "css" / "style.css"
    if css_file.exists():
        return FileResponse(css_file, media_type="text/css")
    return Response("", status_code=404)

@app.get("/script.js")
async def serve_script_js():
    js_file = FRONTEND_DIR / "script.js"
    if not js_file.exists():
        js_file = FRONTEND_DIR / "js" / "app.js"
    if js_file.exists():
        return FileResponse(js_file, media_type="application/javascript")
    return Response("", status_code=404)

@app.get("/api/status")
async def get_system_status():
    return {
        "system": "AI PPE Detection & Smart Entry Gate Controller",
        "status": "ONLINE",
        "active_zone": compliance_engine.get_zone_info(),
        "model_status": detector_pipeline.model_status,
        "yolo_loaded": detector_pipeline.is_yolo_active()
    }

@app.get("/api/zones")
async def list_zones():
    return {
        "active_zone": compliance_engine.active_zone_id,
        "zones": list(ZONES.values())
    }

@app.post("/api/zone/select")
async def select_zone(req: ZoneChangeRequest):
    if req.zone_id not in ZONES:
        raise HTTPException(status_code=400, detail="Invalid Zone ID")
    compliance_engine.set_zone(req.zone_id)
    return {
        "success": True,
        "message": f"Active zone switched to {ZONES[req.zone_id]['name']}",
        "active_zone": compliance_engine.get_zone_info()
    }

@app.get("/api/workers")
async def fetch_workers():
    return {"workers": get_workers()}

@app.post("/api/screen/simulate")
async def simulate_screening(req: SimulationRequest):
    """
    Simulates a worker approaching the smart entry gate.
    Evaluates PPE, updates gate status, logs to database, and returns visual snapshot.
    """
    selected_worker = None
    if req.worker_code:
        all_workers = get_workers()
        for w in all_workers:
            if w["worker_code"] == req.worker_code:
                selected_worker = {"code": w["worker_code"], "name": w["name"], "dept": w["department"]}
                break

    # Run detection simulation
    result = detector_pipeline.simulate_entry_scenario(
        scenario_type=req.scenario or "random",
        worker_meta=selected_worker
    )

    worker = result["worker"]
    comp = result["compliance"]
    ppe_det = comp["ppe_details"]

    # Log event into SQLite DB
    log_id = log_compliance_event(
        worker_code=worker["code"],
        worker_name=worker["name"],
        department=worker["dept"],
        zone_id=comp["zone_id"],
        score=comp["compliance_score"],
        helmet=ppe_det.get("helmet", {}).get("detected", False),
        shoes=ppe_det.get("shoes", {}).get("detected", False),
        vest=ppe_det.get("vest", {}).get("detected", False),
        decision=comp["gate_decision"],
        snapshot_fn=result["snapshot_filename"],
        notes=f"Simulated {result['scenario']} screening"
    )

    result["log_id"] = log_id
    return result

@app.get("/api/video_feed")
async def live_cctv_video_feed():
    """
    Direct Live CCTV / IP Camera / USB Webcam MJPEG Video Stream.
    Streams continuous video frames with real-time YOLO bounding box overlays.
    """
    return StreamingResponse(
        detector_pipeline.generate_live_cctv_mjpeg(current_camera_source),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )

class CameraConfigRequest(BaseModel):
    source: str

@app.post("/api/camera/config")
async def update_camera_config(req: CameraConfigRequest):
    """
    Configures live camera source (0 for USB/webcam, or rtsp://... for company IP camera).
    """
    global current_camera_source
    src = req.source.strip()
    if src.isdigit():
        current_camera_source = int(src)
    else:
        current_camera_source = src
    return {"success": True, "camera_source": current_camera_source}

_last_webcam_log_time = 0.0
_last_webcam_decision = ""

@app.post("/api/screen/webcam-frame")
async def screen_webcam_frame(file: UploadFile = File(...)):
    """
    Processes real-time webcam frame sent from the browser video element.
    Provides instant auto-scan evaluations with debounced event logging.
    """
    global _last_webcam_log_time, _last_webcam_decision
    contents = await file.read()
    result = detector_pipeline.process_webcam_frame(contents)
    if "compliance" in result and "worker" in result:
        comp = result["compliance"]
        decision = comp.get("gate_decision", "")
        has_subject = result.get("has_subject", True)

        # Smart event logging: only log when an actual subject is present and status changes or every 6s
        curr_time = time.time()
        should_log = has_subject and decision != "GATE_READY" and (
            decision != _last_webcam_decision or (curr_time - _last_webcam_log_time) > 6.0
        )
        if should_log:
            _last_webcam_log_time = curr_time
            _last_webcam_decision = decision
            ppe_det = comp.get("ppe_details", {})
            worker = result["worker"]
            log_id = log_compliance_event(
                worker_code=worker["code"],
                worker_name=worker["name"],
                department=worker["dept"],
                zone_id=comp.get("zone_id", "zone_a"),
                score=comp.get("compliance_score", 0.0),
                helmet=ppe_det.get("helmet", {}).get("detected", False),
                shoes=ppe_det.get("shoes", {}).get("detected", False),
                vest=ppe_det.get("vest", {}).get("detected", False),
                decision=decision,
                snapshot_fn=result.get("snapshot_filename"),
                notes="Real-time instant AI screening"
            )
            result["log_id"] = log_id
    return result

@app.get("/api/logs")
async def fetch_logs(limit: int = 25):
    return {"logs": get_recent_logs(limit=limit)}

@app.get("/api/analytics")
async def fetch_analytics():
    return get_analytics_summary()

@app.get("/api/reports/csv")
async def download_csv_report():
    csv_data = generate_csv_report()
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=ppe_entry_gate_audit.csv"}
    )

@app.get("/api/reports/summary")
async def fetch_summary_report():
    return generate_summary_text_report()
