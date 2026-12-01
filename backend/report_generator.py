"""
Report Generator Module
Exports audit logs and compliance incident reports in CSV and formatted PDF/HTML.
"""
import csv
import io
from datetime import datetime
from typing import List, Dict, Any
from backend.database import get_recent_logs, get_analytics_summary

def generate_csv_report(limit: int = 200) -> str:
    logs = get_recent_logs(limit=limit)
    output = io.StringIO()
    writer = csv.writer(output)

    # Header
    writer.writerow([
        "Log ID", "Timestamp", "Worker Code", "Worker Name",
        "Department", "Zone ID", "Compliance Score (%)",
        "Helmet Detected", "Shoes Detected", "Vest Detected",
        "Gate Decision", "Snapshot File", "Notes"
    ])

    for entry in logs:
        writer.writerow([
            entry["id"],
            entry["timestamp"],
            entry["worker_code"],
            entry["worker_name"],
            entry["department"],
            entry["zone_id"],
            entry["compliance_score"],
            "YES" if entry["helmet_detected"] else "NO",
            "YES" if entry["shoes_detected"] else "NO",
            "YES" if entry["vest_detected"] else "NO",
            entry["gate_decision"],
            entry["snapshot_filename"] or "N/A",
            entry["notes"]
        ])

    return output.getvalue()

def generate_summary_text_report() -> Dict[str, Any]:
    summary = get_analytics_summary()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    report_lines = [
        "=" * 60,
        "   AI PPE DETECTION & SMART ENTRY GATE AUDIT REPORT",
        "=" * 60,
        f"Generated At: {now_str}",
        f"Total Gate Screenings: {summary['total_entries']}",
        f"Access Approved: {summary['approved_count']}",
        f"Access Denied (Violations): {summary['denied_count']}",
        f"Manual Verification Needed: {summary['manual_verify_count']}",
        f"Overall Safety Compliance Rate: {summary['compliance_rate']}%",
        "-" * 60,
        "VIOLATIONS BY DEPARTMENT:",
    ]

    for d in summary["dept_violations"]:
        report_lines.append(f"  * {d['department']}: {d['violation_count']} violations")

    report_lines.extend([
        "-" * 60,
        "MISSING PPE BREAKDOWN:",
        f"  * Safety Helmets Missing: {summary['missing_ppe']['helmet']}",
        f"  * Safety Shoes Missing: {summary['missing_ppe']['shoes']}",
        f"  * High-Vis Vests Missing: {summary['missing_ppe']['vest']}",
        "=" * 60
    ])

    return {
        "title": "Industrial Safety Compliance Audit",
        "generated_at": now_str,
        "summary": summary,
        "formatted_text": "\n".join(report_lines)
    }
