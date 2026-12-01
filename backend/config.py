"""
Configuration module for AI Vision-Based PPE Detection & Smart Entry Gate System
"""
import os
import tempfile
from pathlib import Path

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"
FRONTEND_DIR = BASE_DIR / "frontend"

def _resolve_writable_data_dir() -> Path:
    """Use local data/ when writable; fall back to system temp (/tmp on Vercel) in serverless."""
    temp_data = Path(tempfile.gettempdir()) / "smartgate_data"
    if os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"):
        return temp_data
    local_data = BASE_DIR / "data"
    try:
        local_data.mkdir(parents=True, exist_ok=True)
        probe = local_data / ".write_probe"
        probe.touch()
        probe.unlink()
        return local_data
    except OSError:
        return temp_data

DATA_DIR = _resolve_writable_data_dir()
VIOLATIONS_DIR = DATA_DIR / "violations"
REPORTS_DIR = DATA_DIR / "reports"

# Ensure writable directories exist
for p in [DATA_DIR, VIOLATIONS_DIR, REPORTS_DIR]:
    p.mkdir(parents=True, exist_ok=True)
try:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
except OSError:
    pass

# Database
DB_PATH = DATA_DIR / "ppe_gate_system.db"

# Model configuration
YOLO_MODEL_PATH = MODELS_DIR / "best.pt"
CONFIDENCE_THRESHOLD = 0.50
UNCERTAINTY_MIN = 0.35
UNCERTAINTY_MAX = 0.52

# Camera Configuration (0 for Default USB/Laptop Camera, or RTSP URL for Company CCTV)
# Examples:
#   CAMERA_SOURCE = 0                                       # Default Laptop / USB Webcam
#   CAMERA_SOURCE = 1                                       # External Company USB Camera
#   CAMERA_SOURCE = "rtsp://admin:pass@192.168.1.100:554/live" # Company Industrial IP Camera
CAMERA_SOURCE = 0

# Zone-Based PPE Rules & Weights
ZONES = {
    "zone_a": {
        "id": "zone_a",
        "name": "Zone A - General Industrial Plant",
        "description": "Standard entry checkpoint requiring Helmet and Safety Shoes.",
        "required_ppe": ["helmet", "shoes"],
        "weights": {
            "helmet": 50.0,
            "shoes": 50.0
        }
    },
    "zone_b": {
        "id": "zone_b",
        "name": "Zone B - Heavy Construction & Civil Works",
        "description": "High-hazard area requiring Helmet, Safety Shoes, and High-Vis Vest.",
        "required_ppe": ["helmet", "shoes", "vest"],
        "weights": {
            "helmet": 40.0,
            "shoes": 40.0,
            "vest": 20.0
        }
    },
    "zone_c": {
        "id": "zone_c",
        "name": "Zone C - Fabrication, Welding & Electrical Bay",
        "description": "Specialized sector requiring Helmet, Safety Shoes, and Gloves.",
        "required_ppe": ["helmet", "shoes", "gloves"],
        "weights": {
            "helmet": 40.0,
            "shoes": 40.0,
            "gloves": 20.0
        }
    }
}

DEFAULT_ZONE = "zone_a"

# Gate Status Constants
STATUS_APPROVED = "ACCESS_APPROVED"
STATUS_DENIED = "ACCESS_DENIED"
STATUS_MANUAL_VERIFY = "MANUAL_VERIFY"

# Voice alert message templates
VOICE_MESSAGES = {
    "en": {
        "approved": "Access approved. Please proceed through the gate.",
        "helmet_missing": "Access denied. Safety helmet is missing. Please wear your helmet.",
        "shoes_missing": "Access denied. Safety shoes missing. Please wear safety footwear.",
        "all_missing": "Access denied. Required safety gear is missing.",
        "verify": "Detection uncertain. Security officer manual verification requested."
    },
    "hi": {
        "approved": "प्रवेश स्वीकृत। कृपया गेट से आगे बढ़ें।",
        "helmet_missing": "प्रवेश अस्वीकृत। कृपया सुरक्षा हेलमेट पहनें।",
        "shoes_missing": "प्रवेश अस्वीकृत। कृपया सुरक्षा जूते पहनें।",
        "all_missing": "प्रवेश अस्वीकृत। आवश्यक सुरक्षा उपकरण नहीं मिला।",
        "verify": "जांच अनिश्चित है। कृपया सुरक्षा अधिकारी से सत्यापन कराएं।"
    },
    "mr": {
        "approved": "प्रवेश मंजूर. कृपया आत जा.",
        "helmet_missing": "प्रवेश नाकारला. कृपया सुरक्षा हेल्मेट परिधान करा.",
        "shoes_missing": "प्रवेश नाकारला. कृपया सुरक्षा बूट परिधान करा.",
        "all_missing": "प्रवेश नाकारला. आवश्यक सुरक्षा साधने आढळली नाहीत.",
        "verify": "पडताळणी अनिर्णित. कृपया सुरक्षा रक्षकाशी संपर्क साधा."
    }
}
