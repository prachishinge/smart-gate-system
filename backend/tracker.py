"""
Worker Tracking Module
Maintains identity and bounding boxes of multiple workers entering through the gate.
Tracks centroid movements, IoU matching, and gate dwell time.
"""
import math
import time
from typing import List, Dict, Any

class WorkerTracker:
    def __init__(self, max_disappeared: int = 25, distance_threshold: float = 85.0):
        self.next_worker_id = 1
        self.workers: Dict[int, Dict[str, Any]] = {}
        self.disappeared: Dict[int, int] = {}
        self.max_disappeared = max_disappeared
        self.distance_threshold = distance_threshold

    def register(self, centroid: tuple, bbox: list) -> int:
        worker_id = self.next_worker_id
        self.next_worker_id += 1
        self.workers[worker_id] = {
            "id": f"W-{worker_id:03d}",
            "numeric_id": worker_id,
            "centroid": centroid,
            "bbox": bbox,
            "first_seen": time.time(),
            "last_seen": time.time(),
            "status": "DETECTED",
            "compliance": None
        }
        self.disappeared[worker_id] = 0
        return worker_id

    def deregister(self, worker_id: int):
        if worker_id in self.workers:
            del self.workers[worker_id]
        if worker_id in self.disappeared:
            del self.disappeared[worker_id]

    def update(self, detected_bboxes: List[list]) -> List[Dict[str, Any]]:
        """
        Updates tracked workers with new person bounding boxes: [x1, y1, x2, y2].
        Returns tracked worker objects with assigned persistent worker IDs.
        """
        now = time.time()

        if len(detected_bboxes) == 0:
            for worker_id in list(self.disappeared.keys()):
                self.disappeared[worker_id] += 1
                if self.disappeared[worker_id] > self.max_disappeared:
                    self.deregister(worker_id)
            return list(self.workers.values())

        # Compute centroids for current detections
        input_centroids = []
        for bbox in detected_bboxes:
            x1, y1, x2, y2 = bbox
            cX = int((x1 + x2) / 2.0)
            cY = int((y1 + y2) / 2.0)
            input_centroids.append((cX, cY))

        # If no currently tracked workers, register all
        if len(self.workers) == 0:
            for i in range(len(input_centroids)):
                self.register(input_centroids[i], detected_bboxes[i])
            return list(self.workers.values())

        # Match existing centroids to new centroids by Euclidean distance
        worker_ids = list(self.workers.keys())
        existing_centroids = [self.workers[wid]["centroid"] for wid in worker_ids]

        used_rows = set()
        used_cols = set()

        # Compute distance matrix
        distances = []
        for i, existing in enumerate(existing_centroids):
            row = []
            for j, current in enumerate(input_centroids):
                dist = math.hypot(existing[0] - current[0], existing[1] - current[1])
                row.append((dist, i, j))
            distances.extend(row)

        # Sort by distance
        distances.sort(key=lambda x: x[0])

        for dist, r, c in distances:
            if r in used_rows or c in used_cols:
                continue

            if dist > self.distance_threshold:
                continue

            worker_id = worker_ids[r]
            self.workers[worker_id]["centroid"] = input_centroids[c]
            self.workers[worker_id]["bbox"] = detected_bboxes[c]
            self.workers[worker_id]["last_seen"] = now
            self.disappeared[worker_id] = 0

            used_rows.add(r)
            used_cols.add(c)

        # Mark disappeared
        unused_rows = set(range(len(existing_centroids))) - used_rows
        for r in unused_rows:
            worker_id = worker_ids[r]
            self.disappeared[worker_id] += 1
            if self.disappeared[worker_id] > self.max_disappeared:
                self.deregister(worker_id)

        # Register new workers
        unused_cols = set(range(len(input_centroids))) - used_cols
        for c in unused_cols:
            self.register(input_centroids[c], detected_bboxes[c])

        return list(self.workers.values())
