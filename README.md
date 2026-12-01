# AI Vision-Based PPE Detection & Smart Entry Gate Automation System

An industrial-grade, AI-powered Safety Helmet and Footwear Compliance Monitoring and Smart Turnstile Controller.

---

## 📌 Project Overview

This project implements an automated AI screening system for industrial entry gates to verify that every worker is wearing mandatory Personal Protective Equipment (Safety Helmet and Safety Shoes) before entering the facility.

### Key Innovations (Unique Features)
1. **Dynamic Zone-Based PPE Rules**: Switch required safety gear per sector (e.g. *Zone A: Helmet + Shoes*, *Zone B: Helmet + Shoes + Vest*, *Zone C: Welding Bay*).
2. **Smart Compliance Score (0–100%)**: Computes weighted compliance per worker (e.g., Helmet 50% + Shoes 50% = 100%).
3. **Simulated Smart Turnstile Hardware**: Interactive barrier animation indicating `ACCESS APPROVED (GREEN)`, `ACCESS DENIED (RED)`, or `MANUAL VERIFICATION (YELLOW)`.
4. **Multilingual Voice Announcements**: Audio speech output in **English**, **Hindi (हिन्दी)**, and **Marathi (मराठी)**.
5. **Multi-Worker Identity Tracking**: Tracks individual workers entering the gate using centroid tracking IDs.
6. **Automatic Violation Snapshot Logging**: Captures timestamped visual evidence when safety gear is missing.
7. **Predictive Safety Analytics & CSV Export**: Interactive charts breaking down compliance rates, high-risk departments, and violation trends.

---

## 📁 Project Structure

```
AI Based helmet and safety detection/
├── backend/
│   ├── __init__.py
│   ├── config.py              # Zone rules, PPE weights, audio alerts & thresholds
│   ├── database.py            # SQLite database for workers, logs & analytics
│   ├── compliance_engine.py   # Smart compliance score & gate decision engine
│   ├── tracker.py             # Multi-worker tracking ID manager
│   ├── detector.py            # YOLO vision pipeline & fallback simulator
│   ├── report_generator.py    # CSV & audit summary generator
│   └── app.py                 # FastAPI REST and static file server
├── frontend/
│   ├── index.html             # Industrial dark-theme dashboard UI
│   ├── css/
│   │   └── style.css          # Modern animations, turnstile graphics & layout
│   └── js/
│       ├── app.js             # Gate controller, speech synthesis & live stream
│       └── charts.js          # Chart.js analytics visualizations
├── models/
│   └── README.md              # Instructions for custom best.pt YOLO weights
├── data/
│   ├── ppe_gate_system.db     # SQLite database
│   └── violations/            # Saved violation snapshot evidence images
├── requirements.txt           # Python package requirements
├── run.py                     # Single-command launcher
└── README.md                  # Project documentation
```

---

## 🚀 How to Run the Project

### 1. Install Dependencies
```bash
pip install fastapi uvicorn pillow numpy
```

*(Optional - to use live custom YOLO deep learning model)*:
```bash
pip install ultralytics opencv-python torch torchvision
```

### 2. Start the Application
```bash
python run.py
```

### 3. Open the Dashboard in Browser
Navigate to:
```
http://127.0.0.1:8000
```

---

## 🎯 How Prediction & Verification Works

```
   [ Entry Gate Camera / Video Stream ]
                    │
                    ▼
           [ OpenCV / Video Ingestion ]
                    │
                    ▼
         [ YOLO Object Detection ]
     (Person, Safety Helmet, Safety Shoes)
                    │
                    ▼
         [ Worker Tracking (ByteTrack/Centroid) ]
                    │
                    ▼
     [ Spatial Person-to-PPE Association ]
       - Head region  -> Helmet detected?
       - Feet region  -> Safety shoes detected?
                    │
                    ▼
       [ Smart Compliance Engine ]
     Weighted score: e.g., 50% + 50% = 100%
                    │
       ┌────────────┼────────────┐
       ▼            ▼            ▼
[ACCESS APPROVED] [ACCESS DENIED] [MANUAL VERIFY]
 Gate opens       Gate locks       Security guard check
 Audio prompt     Audio alarm      Evidence logged
 Evidence logged  Evidence logged
```
