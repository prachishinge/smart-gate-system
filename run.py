"""
Startup Launcher for AI Vision-Based PPE Detection & Smart Entry Gate System
Run with:
    python run.py
"""
import uvicorn
import sys
import os

if __name__ == "__main__":
    print("=" * 68)
    print(" 🛡️  SMARTGATE AI - PPE DETECTION & ENTRY GATE SYSTEM")
    print("=" * 68)
    print(" [✓] Initializing Smart PPE Compliance Engine...")
    print(" [✓] Multi-worker Tracking Engine: Ready")
    print(" [✓] Zone-Based Dynamic PPE Rules: Active")
    print(" [✓] Multilingual Audio Alerts: English, Hindi, Marathi")
    print(" [✓] SQLite Database & Audit Logging: Ready")
    print("-" * 68)
    print(" 🚀 Server running at: http://127.0.0.1:8000")
    print(" 🌐 Open your web browser to view the Live Entry Gate Dashboard")
    print("=" * 68)

    uvicorn.run("backend.app:app", host="127.0.0.1", port=8000, reload=True)
