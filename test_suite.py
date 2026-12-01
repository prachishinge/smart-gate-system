"""
Automated Test Suite for AI PPE Detection & Smart Entry Gate System
Run with:
    python test_suite.py
"""
import sys
from datetime import datetime

print("=" * 65)
print(" 🧪 SMARTGATE AI - AUTOMATED SYSTEM VERIFICATION SUITE")
print("=" * 65)

# 1. Test Database & Storage
print("\n[TEST 1/5] Verifying SQLite Database & Seed Records...")
try:
    from backend.database import get_recent_logs, get_analytics_summary, get_workers
    workers = get_workers()
    logs = get_recent_logs(5)
    stats = get_analytics_summary()
    assert len(workers) > 0, "No workers found"
    assert len(logs) > 0, "No logs found"
    print(f"  ✓ Database Connected: {len(workers)} Registered Workers")
    print(f"  ✓ Historical Compliance Rate: {stats['compliance_rate']}% ({stats['total_entries']} screenings)")
except Exception as e:
    print(f"  ✗ Database Test Failed: {e}")
    sys.exit(1)

# 2. Test Smart Compliance Engine
print("\n[TEST 2/5] Testing Compliance Engine Rule Evaluation...")
try:
    from backend.compliance_engine import ComplianceEngine
    engine = ComplianceEngine("zone_a")
    
    # Fully Compliant
    det_pass = {
        "helmet": {"detected": True, "confidence": 0.95, "uncertain": False},
        "shoes": {"detected": True, "confidence": 0.92, "uncertain": False}
    }
    res_pass = engine.evaluate_worker(det_pass)
    assert res_pass["gate_decision"] == "ACCESS_APPROVED", "Should approve"
    assert res_pass["compliance_score"] == 100.0, "Score should be 100%"
    print(f"  ✓ Compliant Case: Decision = {res_pass['gate_decision']}, Score = {res_pass['compliance_score']}%")

    # Missing Helmet
    det_no_helmet = {
        "helmet": {"detected": False, "confidence": 0.0, "uncertain": False},
        "shoes": {"detected": True, "confidence": 0.90, "uncertain": False}
    }
    res_no_helmet = engine.evaluate_worker(det_no_helmet)
    assert res_no_helmet["gate_decision"] == "ACCESS_DENIED", "Should deny"
    assert res_no_helmet["compliance_score"] == 50.0, "Score should be 50%"
    print(f"  ✓ Missing Helmet Case: Decision = {res_no_helmet['gate_decision']}, Missing = {res_no_helmet['missing_ppe']}")

    # Uncertain / Partial Footwear
    det_uncertain = {
        "helmet": {"detected": True, "confidence": 0.94, "uncertain": False},
        "shoes": {"detected": False, "confidence": 0.42, "uncertain": True}
    }
    res_uncertain = engine.evaluate_worker(det_uncertain)
    assert res_uncertain["gate_decision"] == "MANUAL_VERIFY", "Should verify"
    print(f"  ✓ Uncertain Detection Case: Decision = {res_uncertain['gate_decision']}")
except Exception as e:
    print(f"  ✗ Compliance Engine Test Failed: {e}")
    sys.exit(1)

# 3. Test Vision Pipeline & Image Generator
print("\n[TEST 3/5] Testing Vision Pipeline & Snapshot Rendering...")
try:
    from backend.detector import VisionDetectionPipeline
    pipeline = VisionDetectionPipeline(engine)
    sim_result = pipeline.simulate_entry_scenario("compliant")
    assert "image_data" in sim_result and sim_result["image_data"].startswith("data:image/jpeg;base64,")
    print(f"  ✓ CCTV Frame Rendered: Worker {sim_result['worker']['name']} ({sim_result['worker']['code']})")
    print(f"  ✓ Base64 Image Payload Generated: {len(sim_result['image_data'])} bytes")
except Exception as e:
    print(f"  ✗ Vision Pipeline Test Failed: {e}")
    sys.exit(1)

# 4. Test Multi-worker Centroid Tracker
print("\n[TEST 4/5] Testing Multi-Worker Centroid Tracker...")
try:
    from backend.tracker import WorkerTracker
    tracker = WorkerTracker()
    frame1_boxes = [[100, 50, 200, 300], [300, 60, 400, 310]]
    tracked1 = tracker.update(frame1_boxes)
    assert len(tracked1) == 2, "Should track 2 workers"
    id1, id2 = tracked1[0]["id"], tracked1[1]["id"]
    
    # Frame 2 with small movement
    frame2_boxes = [[105, 52, 205, 302], [305, 62, 405, 312]]
    tracked2 = tracker.update(frame2_boxes)
    assert tracked2[0]["id"] == id1 and tracked2[1]["id"] == id2, "Worker IDs must stay persistent"
    print(f"  ✓ Tracking Persistence Verified: Assigned IDs = {id1}, {id2}")
except Exception as e:
    print(f"  ✗ Tracker Test Failed: {e}")
    sys.exit(1)

# 5. Test Audit Log & Report Export
print("\n[TEST 5/5] Testing CSV Audit Log Export...")
try:
    from backend.report_generator import generate_csv_report
    csv_text = generate_csv_report(limit=10)
    assert "Worker Code" in csv_text and "Timestamp" in csv_text
    print(f"  ✓ CSV Incident Report Exported: {len(csv_text.splitlines())} lines")
except Exception as e:
    print(f"  ✗ Report Generator Test Failed: {e}")
    sys.exit(1)

print("\n" + "=" * 65)
print(" 🎉 ALL 5 VERIFICATION TESTS PASSED SUCCESSFULLY!")
print("=" * 65)
