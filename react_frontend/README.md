# SmartGate AI - React.js Frontend

This is the full **React.js (Vite)** frontend implementation of the **SmartGate AI** entry gate compliance system.

---

### 🚀 How to Run the React.js Application:

1. **Ensure the Python Backend is running:**
   ```bash
   # In the root folder:
   python run.py
   ```
   *(Backend runs on `http://127.0.0.1:8000`)*

2. **Open a new terminal and navigate to the `react_frontend` folder:**
   ```bash
   cd react_frontend
   ```

3. **Install Dependencies:**
   ```bash
   npm install
   ```

4. **Start the React Dev Server:**
   ```bash
   npm run dev
   ```

5. Open your browser at:
   👉 **`http://localhost:3000`**

---

### Features in this React App:
- Full React Component State (`useState`, `useEffect`, `useRef`).
- Live CCTV / RTSP Streaming via `/api/video_feed` endpoint.
- Web Audio API oscillating emergency siren for violations.
- Multilingual voice announcements (English, Hindi, Marathi).
- Real-time PPE checklist & Access Decision updates.
