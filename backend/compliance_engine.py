"""
Smart PPE Compliance Engine
Computes weighted compliance scores, zone-based rule validation, and gate entry decisions.
"""
from typing import Dict, List, Any
from backend.config import (
    ZONES, DEFAULT_ZONE, STATUS_APPROVED, STATUS_DENIED, STATUS_MANUAL_VERIFY,
    CONFIDENCE_THRESHOLD, UNCERTAINTY_MIN, UNCERTAINTY_MAX, VOICE_MESSAGES
)

class ComplianceEngine:
    def __init__(self, active_zone_id: str = DEFAULT_ZONE):
        self.set_zone(active_zone_id)

    def set_zone(self, zone_id: str):
        if zone_id not in ZONES:
            zone_id = DEFAULT_ZONE
        self.active_zone_id = zone_id
        self.zone_config = ZONES[zone_id]

    def get_zone_info(self) -> Dict[str, Any]:
        return {
            "id": self.active_zone_id,
            "name": self.zone_config["name"],
            "description": self.zone_config["description"],
            "required_ppe": self.zone_config["required_ppe"],
            "weights": self.zone_config["weights"]
        }

    def evaluate_worker(self, ppe_detections: Dict[str, Any]) -> Dict[str, Any]:
        """
        Evaluate PPE items for a specific worker.
        ppe_detections format:
        {
            "helmet": {"detected": True, "confidence": 0.92, "uncertain": False},
            "shoes": {"detected": False, "confidence": 0.0, "uncertain": False},
            "vest": {"detected": True, "confidence": 0.88, "uncertain": False}
        }
        """
        required_items = self.zone_config["required_ppe"]
        weights = self.zone_config["weights"]

        total_weight = sum(weights.get(item, 0.0) for item in required_items)
        earned_score = 0.0
        missing_items = []
        uncertain_items = []
        ppe_status_detail = {}

        for item in required_items:
            det = ppe_detections.get(item, {"detected": False, "confidence": 0.0, "uncertain": False})
            is_detected = det.get("detected", False)
            conf = det.get("confidence", 0.0)
            is_uncertain = det.get("uncertain", False)

            # Check if confidence lies in the uncertainty margin
            if UNCERTAINTY_MIN <= conf <= UNCERTAINTY_MAX:
                is_uncertain = True

            ppe_status_detail[item] = {
                "required": True,
                "detected": is_detected,
                "confidence": round(conf * 100, 1),
                "uncertain": is_uncertain,
                "weight": weights.get(item, 0.0)
            }

            if is_detected and not is_uncertain:
                earned_score += weights.get(item, 0.0)
            elif is_uncertain:
                uncertain_items.append(item)
            else:
                missing_items.append(item)

        # Normalize score to 0-100%
        final_score = round((earned_score / total_weight) * 100, 1) if total_weight > 0 else 0.0

        # Determine Gate Access Decision
        if final_score >= 100.0 and not uncertain_items:
            decision = STATUS_APPROVED
            message_key = "approved"
        elif uncertain_items and not missing_items:
            decision = STATUS_MANUAL_VERIFY
            message_key = "verify"
        elif "helmet" in missing_items and "shoes" not in missing_items:
            decision = STATUS_DENIED
            message_key = "helmet_missing"
        elif "shoes" in missing_items and "helmet" not in missing_items:
            decision = STATUS_DENIED
            message_key = "shoes_missing"
        else:
            decision = STATUS_DENIED
            message_key = "all_missing"

        # Multi-lingual audio messages
        voice_alerts = {
            "en": VOICE_MESSAGES["en"].get(message_key, ""),
            "hi": VOICE_MESSAGES["hi"].get(message_key, ""),
            "mr": VOICE_MESSAGES["mr"].get(message_key, "")
        }

        return {
            "zone_id": self.active_zone_id,
            "zone_name": self.zone_config["name"],
            "compliance_score": final_score,
            "gate_decision": decision,
            "missing_ppe": missing_items,
            "uncertain_ppe": uncertain_items,
            "ppe_details": ppe_status_detail,
            "voice_alerts": voice_alerts,
            "all_compliant": (decision == STATUS_APPROVED)
        }
