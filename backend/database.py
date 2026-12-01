"""
SQLite Database Module for AI PPE Detection & Smart Entry Gate System
"""
import sqlite3
import json
from datetime import datetime, timedelta
import random
from pathlib import Path
from backend.config import DB_PATH

def get_connection():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), timeout=10.0)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_connection()
    cursor = conn.cursor()

    # Workers Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS workers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        worker_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        department TEXT NOT NULL,
        shift TEXT NOT NULL,
        role TEXT NOT NULL,
        photo_url TEXT
    )
    """)

    # Entry Gate Compliance Logs Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS compliance_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TEXT NOT NULL,
        worker_code TEXT NOT NULL,
        worker_name TEXT NOT NULL,
        department TEXT NOT NULL,
        zone_id TEXT NOT NULL,
        compliance_score REAL NOT NULL,
        helmet_detected INTEGER NOT NULL,
        shoes_detected INTEGER NOT NULL,
        vest_detected INTEGER NOT NULL,
        gate_decision TEXT NOT NULL,
        snapshot_filename TEXT,
        notes TEXT
    )
    """)

    # Seed workers if empty
    cursor.execute("SELECT COUNT(*) FROM workers")
    if cursor.fetchone()[0] == 0:
        seed_workers = [
            ("WRK-101", "Rahul Sharma", "Fabrication & Welding", "Morning Shift (07:00 - 15:30)", "Welder", ""),
            ("WRK-102", "Amit Patel", "Civil & Construction", "Morning Shift (07:00 - 15:30)", "Site Engineer", ""),
            ("WRK-103", "Priya Singh", "Electrical Engineering", "General Shift (09:00 - 17:30)", "Safety Inspector", ""),
            ("WRK-104", "Suresh Kumar", "General Operations", "Evening Shift (15:30 - 23:30)", "Assembly Technician", ""),
            ("WRK-105", "Vikram Jadhav", "Mechanical Maintenance", "Night Shift (23:30 - 07:00)", "Heavy Equipment Operator", ""),
            ("WRK-106", "Anand Kulkarni", "Civil & Construction", "Morning Shift (07:00 - 15:30)", "Mason", ""),
            ("WRK-107", "Rohan Mehta", "Fabrication & Welding", "Evening Shift (15:30 - 23:30)", "Fitter", ""),
            ("WRK-108", "Deepak Verma", "Logistics & Warehouse", "Morning Shift (07:00 - 15:30)", "Forklift Driver", "")
        ]
        cursor.executemany(
            "INSERT INTO workers (worker_code, name, department, shift, role, photo_url) VALUES (?, ?, ?, ?, ?, ?)",
            seed_workers
        )

        # Seed realistic historical compliance logs for analytics
        departments = ["Civil & Construction", "Fabrication & Welding", "Mechanical Maintenance", "Logistics & Warehouse"]
        now = datetime.now()
        historical_entries = []

        for i in range(45):
            days_ago = random.randint(0, 6)
            hour = random.randint(6, 21)
            minute = random.randint(0, 59)
            entry_time = (now - timedelta(days=days_ago)).replace(hour=hour, minute=minute, second=random.randint(0, 59))
            worker = random.choice(seed_workers)
            
            # 70% compliant, 20% violation, 10% manual verify
            rand_val = random.random()
            if rand_val > 0.30:
                helmet = 1
                shoes = 1
                vest = 1
                score = 100.0
                decision = "ACCESS_APPROVED"
                notes = "All required PPE verified"
            elif rand_val > 0.10:
                missing = random.choice(["helmet", "shoes", "both"])
                if missing == "helmet":
                    helmet = 0
                    shoes = 1
                    vest = 1
                    score = 50.0
                    notes = "Violation: Safety helmet missing"
                elif missing == "shoes":
                    helmet = 1
                    shoes = 0
                    vest = 1
                    score = 50.0
                    notes = "Violation: Safety footwear missing"
                else:
                    helmet = 0
                    shoes = 0
                    vest = 1
                    score = 0.0
                    notes = "Violation: Helmet and Shoes missing"
                decision = "ACCESS_DENIED"
            else:
                helmet = 1
                shoes = 0
                vest = 1
                score = 65.0
                decision = "MANUAL_VERIFY"
                notes = "Uncertain footwear detection - guard inspection"

            historical_entries.append((
                entry_time.strftime("%Y-%m-%d %H:%M:%S"),
                worker[0],
                worker[1],
                worker[2],
                random.choice(["zone_a", "zone_b"]),
                score,
                helmet,
                shoes,
                vest,
                decision,
                None,
                notes
            ))

        cursor.executemany("""
        INSERT INTO compliance_logs (
            timestamp, worker_code, worker_name, department, zone_id,
            compliance_score, helmet_detected, shoes_detected, vest_detected,
            gate_decision, snapshot_filename, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, historical_entries)

    conn.commit()
    conn.close()

def log_compliance_event(worker_code, worker_name, department, zone_id,
                         score, helmet, shoes, vest, decision, snapshot_fn=None, notes=""):
    conn = get_connection()
    cursor = conn.cursor()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    cursor.execute("""
    INSERT INTO compliance_logs (
        timestamp, worker_code, worker_name, department, zone_id,
        compliance_score, helmet_detected, shoes_detected, vest_detected,
        gate_decision, snapshot_filename, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (now_str, worker_code, worker_name, department, zone_id,
          score, 1 if helmet else 0, 1 if shoes else 0, 1 if vest else 0,
          decision, snapshot_fn, notes))
    conn.commit()
    inserted_id = cursor.lastrowid
    conn.close()
    return inserted_id

def get_recent_logs(limit=25):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT * FROM compliance_logs ORDER BY id DESC LIMIT ?
    """, (limit,))
    rows = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return rows

def get_workers():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM workers ORDER BY worker_code ASC")
    rows = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return rows

def get_analytics_summary():
    conn = get_connection()
    cursor = conn.cursor()

    # Total counts
    cursor.execute("SELECT COUNT(*) FROM compliance_logs")
    total_entries = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM compliance_logs WHERE gate_decision = 'ACCESS_APPROVED'")
    approved_count = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM compliance_logs WHERE gate_decision = 'ACCESS_DENIED'")
    denied_count = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM compliance_logs WHERE gate_decision = 'MANUAL_VERIFY'")
    manual_verify_count = cursor.fetchone()[0]

    compliance_rate = round((approved_count / total_entries * 100), 1) if total_entries > 0 else 100.0

    # Violations by Department
    cursor.execute("""
    SELECT department, COUNT(*) as violation_count
    FROM compliance_logs
    WHERE gate_decision = 'ACCESS_DENIED'
    GROUP BY department
    ORDER BY violation_count DESC
    """)
    dept_violations = [dict(row) for row in cursor.fetchall()]

    # Missing PPE breakdown
    cursor.execute("SELECT COUNT(*) FROM compliance_logs WHERE helmet_detected = 0")
    helmet_missing = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM compliance_logs WHERE shoes_detected = 0")
    shoes_missing = cursor.fetchone()[0]

    cursor.execute("SELECT COUNT(*) FROM compliance_logs WHERE vest_detected = 0")
    vest_missing = cursor.fetchone()[0]

    # Daily trend (last 7 days)
    cursor.execute("""
    SELECT date(timestamp) as entry_date,
           SUM(CASE WHEN gate_decision = 'ACCESS_APPROVED' THEN 1 ELSE 0 END) as approved,
           SUM(CASE WHEN gate_decision = 'ACCESS_DENIED' THEN 1 ELSE 0 END) as violations
    FROM compliance_logs
    GROUP BY entry_date
    ORDER BY entry_date ASC
    LIMIT 7
    """)
    daily_trends = [dict(row) for row in cursor.fetchall()]

    conn.close()
    return {
        "total_entries": total_entries,
        "approved_count": approved_count,
        "denied_count": denied_count,
        "manual_verify_count": manual_verify_count,
        "compliance_rate": compliance_rate,
        "dept_violations": dept_violations,
        "missing_ppe": {
            "helmet": helmet_missing,
            "shoes": shoes_missing,
            "vest": vest_missing
        },
        "daily_trends": daily_trends
    }

# Initialize on module import
init_db()
