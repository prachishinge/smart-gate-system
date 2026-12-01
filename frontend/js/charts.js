/**
 * Analytics Charts Module for AI PPE Detection & Entry Gate System
 * Renders Shift Trends, Department Violations, and Missing PPE breakdown
 */

let deptChart = null;
let trendChart = null;
let ppePieChart = null;

async function initAnalyticsCharts() {
  try {
    const res = await fetch("/api/analytics");
    if (!res.ok) return;
    const data = await res.json();

    renderKPICards(data);
    renderDepartmentChart(data.dept_violations);
    renderTrendsChart(data.daily_trends);
    renderPPEPieChart(data.missing_ppe);
  } catch (err) {
    console.error("Failed to load analytics:", err);
  }
}

function renderKPICards(data) {
  const elTotal = document.getElementById("kpiTotalEntries");
  const elApproved = document.getElementById("kpiApproved");
  const elDenied = document.getElementById("kpiDenied");
  const elRate = document.getElementById("kpiComplianceRate");

  if (elTotal) elTotal.textContent = data.total_entries || 0;
  if (elApproved) elApproved.textContent = data.approved_count || 0;
  if (elDenied) elDenied.textContent = data.denied_count || 0;
  if (elRate) elRate.textContent = (data.compliance_rate || 100) + "%";
}

function renderDepartmentChart(deptData) {
  const ctx = document.getElementById("deptViolationChart");
  if (!ctx) return;

  const labels = deptData.map(d => d.department.split("&")[0].trim());
  const values = deptData.map(d => d.violation_count);

  if (window.Chart) {
    if (deptChart) deptChart.destroy();
    deptChart = new Chart(ctx, {
      type: "bar",
      data: {
        labels: labels,
        datasets: [{
          label: "Safety Violations",
          data: values,
          backgroundColor: "rgba(239, 68, 68, 0.7)",
          borderColor: "#ef4444",
          borderWidth: 1,
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: { ticks: { color: "#94a3b8" }, grid: { display: false } },
          y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.05)" } }
        }
      }
    });
  } else {
    // Canvas fallback
    drawFallbackBar(ctx, labels, values);
  }
}

function renderTrendsChart(trendsData) {
  const ctx = document.getElementById("dailyTrendsChart");
  if (!ctx) return;

  const labels = trendsData.map(d => d.entry_date ? d.entry_date.slice(5) : "");
  const approved = trendsData.map(d => d.approved || 0);
  const violations = trendsData.map(d => d.violations || 0);

  if (window.Chart) {
    if (trendChart) trendChart.destroy();
    trendChart = new Chart(ctx, {
      type: "line",
      data: {
        labels: labels,
        datasets: [
          {
            label: "Approved Entries",
            data: approved,
            borderColor: "#10b981",
            backgroundColor: "rgba(16, 185, 129, 0.15)",
            fill: true,
            tension: 0.3
          },
          {
            label: "Violations (Denied)",
            data: violations,
            borderColor: "#ef4444",
            backgroundColor: "rgba(239, 68, 68, 0.15)",
            fill: true,
            tension: 0.3
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: "#94a3b8" } }
        },
        scales: {
          x: { ticks: { color: "#94a3b8" }, grid: { display: false } },
          y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255,255,255,0.05)" } }
        }
      }
    });
  }
}

function renderPPEPieChart(ppeData) {
  const ctx = document.getElementById("ppeMissingChart");
  if (!ctx) return;

  const labels = ["Helmet Missing", "Shoes Missing", "Vest Missing"];
  const values = [ppeData.helmet || 0, ppeData.shoes || 0, ppeData.vest || 0];

  if (window.Chart) {
    if (ppePieChart) ppePieChart.destroy();
    ppePieChart = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: ["#f59e0b", "#ef4444", "#3b82f6"],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "right", labels: { color: "#94a3b8" } }
        }
      }
    });
  }
}

function drawFallbackBar(canvas, labels, values) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "12px sans-serif";
  ctx.fillText("Violations by Department (Live)", 20, 20);

  const maxVal = Math.max(...values, 1);
  const barWidth = 45;
  const startX = 30;

  values.forEach((val, idx) => {
    const x = startX + idx * 75;
    const barHeight = (val / maxVal) * 120;
    const y = 160 - barHeight;

    ctx.fillStyle = "#ef4444";
    ctx.fillRect(x, y, barWidth, barHeight);

    ctx.fillStyle = "#ffffff";
    ctx.fillText(val, x + 15, y - 5);

    ctx.fillStyle = "#94a3b8";
    ctx.fillText(labels[idx] ? labels[idx].substring(0, 6) : "", x, 175);
  });
}
