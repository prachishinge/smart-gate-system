/**
 * SmartGate AI - Node.js Application Server & API Proxy Gateway
 * 
 * Serves modern Frontend (HTML, CSS, JS) on Port 3000
 * Proxies API requests (/api/*, /video_feed, /violations/*) to Python FastAPI backend (Port 8000)
 * 
 * Usage:
 *   node server.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = process.env.PORT || 3000;
const PYTHON_BACKEND_PORT = process.env.PYTHON_PORT || 8000;
const PYTHON_HOST = '127.0.0.1';

const FRONTEND_DIR = path.join(__dirname, 'frontend');

// MIME types dictionary
const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.csv': 'text/csv; charset=UTF-8',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg'
};

// Start Python Backend if not running
let pythonProcess = null;

function checkPythonBackend(callback) {
  const req = http.get(`http://${PYTHON_HOST}:${PYTHON_BACKEND_PORT}/api/status`, (res) => {
    if (res.statusCode === 200) {
      callback(true);
    } else {
      callback(false);
    }
  });
  req.on('error', () => callback(false));
  req.setTimeout(1200, () => {
    req.destroy();
    callback(false);
  });
}

function autoLaunchPythonBackend() {
  checkPythonBackend((isRunning) => {
    if (isRunning) {
      console.log(`[Python AI] Connected: Python AI engine is active on http://${PYTHON_HOST}:${PYTHON_BACKEND_PORT}`);
    } else {
      console.log(`[Python AI] Launching Python FastAPI AI Engine on port ${PYTHON_BACKEND_PORT}...`);
      const isWin = process.platform === 'win32';
      const pyCmd = isWin ? 'python' : 'python3';
      
      pythonProcess = spawn(pyCmd, ['-m', 'uvicorn', 'backend.app:app', '--host', PYTHON_HOST, '--port', String(PYTHON_BACKEND_PORT)], {
        cwd: __dirname,
        stdio: 'inherit'
      });

      pythonProcess.on('error', (err) => {
        console.warn(`[Python AI Warning] Could not auto-launch python: ${err.message}. Please run "python run.py" in another terminal.`);
      });
    }
  });
}

// Proxy incoming request to Python FastAPI
function proxyToPython(clientReq, clientRes) {
  const options = {
    hostname: PYTHON_HOST,
    port: PYTHON_BACKEND_PORT,
    path: clientReq.url,
    method: clientReq.method,
    headers: { ...clientReq.headers, host: `${PYTHON_HOST}:${PYTHON_BACKEND_PORT}` }
  };

  const proxyReq = http.request(options, (proxyRes) => {
    clientRes.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(clientRes);
  });

  proxyReq.on('error', (err) => {
    console.error(`[Proxy Error] Unable to connect to Python backend (${err.message})`);
    if (!clientRes.headersSent) {
      clientRes.writeHead(502, { 'Content-Type': 'application/json' });
      clientRes.end(JSON.stringify({
        error: 'Python AI Engine is starting or offline',
        hint: 'Please ensure "python run.py" is running on port 8000',
        detail: err.message
      }));
    }
  });

  clientReq.pipe(proxyReq);
}

// Static File Server
function serveStaticFile(req, res, filePath) {
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
      res.end(`404 Not Found: ${req.url}`);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': 'no-cache, must-revalidate'
    });

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
}

// Main HTTP Server
const server = http.createServer((req, res) => {
  // CORS Headers for API requests
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let pathname = parsedUrl.pathname;

  // 1. Forward API & CCTV streaming routes to Python Backend
  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/violations/') ||
    pathname === '/video_feed' ||
    pathname === '/docs' ||
    pathname === '/openapi.json'
  ) {
    proxyToPython(req, res);
    return;
  }

  // 2. Resolve Static Frontend Files
  let targetFile;

  if (pathname === '/' || pathname === '/index.html' || pathname === '/react') {
    targetFile = path.join(FRONTEND_DIR, 'index.html');
  } else if (pathname === '/style.css') {
    targetFile = path.join(FRONTEND_DIR, 'style.css');
    if (!fs.existsSync(targetFile)) {
      targetFile = path.join(FRONTEND_DIR, 'css', 'style.css');
    }
  } else if (pathname === '/script.js') {
    targetFile = path.join(FRONTEND_DIR, 'script.js');
    if (!fs.existsSync(targetFile)) {
      targetFile = path.join(FRONTEND_DIR, 'js', 'app.js');
    }
  } else if (pathname.startsWith('/static/')) {
    const relPath = pathname.replace(/^\/static\//, '');
    targetFile = path.join(FRONTEND_DIR, relPath);
  } else {
    targetFile = path.join(FRONTEND_DIR, pathname);
  }

  // Safety check: ensure file is inside frontend directory
  if (!targetFile.startsWith(FRONTEND_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden');
    return;
  }

  serveStaticFile(req, res, targetFile);
});

// Launch Server
server.listen(PORT, '0.0.0.0', () => {
  console.log('\n===============================================================');
  console.log('🛡️   SmartGate AI - Node.js Server & React/Web Frontend');
  console.log('===============================================================');
  console.log(`🚀 Node.js Server:    http://localhost:${PORT} or http://127.0.0.1:${PORT}`);
  console.log(`🐍 Python AI Engine:  http://${PYTHON_HOST}:${PYTHON_BACKEND_PORT}`);
  console.log(`📁 Static Assets:     frontend/ (index.html, style.css, script.js)`);
  console.log(`📡 API Proxy:         http://localhost:${PORT}/api/* -> :${PYTHON_BACKEND_PORT}`);
  console.log('===============================================================\n');

  // Trigger Python backend healthcheck & auto-launch
  autoLaunchPythonBackend();
});

// Graceful cleanup
function cleanup() {
  if (pythonProcess) {
    console.log('\n[SmartGate AI] Stopping Python child process...');
    pythonProcess.kill();
  }
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
