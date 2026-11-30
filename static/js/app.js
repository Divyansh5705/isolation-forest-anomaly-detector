document.addEventListener("DOMContentLoaded", () => {
  const sampleSelect = document.getElementById("sampleSelect");
  const sampleDesc = document.getElementById("sampleDesc");
  const csvFileInput = document.getElementById("csvFileInput");
  const dropzone = document.getElementById("dropzone");
  const fileLabel = document.getElementById("fileLabel");

  const contaminationSlider = document.getElementById("contaminationSlider");
  const contaminationVal = document.getElementById("contaminationVal");
  const estimatorsSlider = document.getElementById("estimatorsSlider");
  const estimatorsVal = document.getElementById("estimatorsVal");
  const maxSamplesSelect = document.getElementById("maxSamplesSelect");

  const xAxisSelect = document.getElementById("xAxisSelect");
  const yAxisSelect = document.getElementById("yAxisSelect");

  const runBtn = document.getElementById("runBtn");
  const exportBtn = document.getElementById("exportBtn");
  const toggleGuideBtn = document.getElementById("toggleGuideBtn");
  const guidePanel = document.getElementById("guidePanel");
  const errorBanner = document.getElementById("errorBanner");
  const loadingIndicator = document.getElementById("loadingIndicator");

  let currentResult = null;
  let uploadedFile = null;
  let debounceTimer = null;

  function updateSampleDescription() {
    const key = sampleSelect.value;
    if (window.SAMPLE_METADATA && window.SAMPLE_METADATA[key]) {
      sampleDesc.textContent = window.SAMPLE_METADATA[key].description;
    } else {
      sampleDesc.textContent = uploadedFile
        ? `Using uploaded file: ${uploadedFile.name}`
        : "Upload a CSV file above to analyze custom data.";
    }
  }

  function showError(msg) {
    errorBanner.textContent = msg;
    errorBanner.classList.remove("hidden");
  }

  function clearError() {
    errorBanner.classList.add("hidden");
    errorBanner.textContent = "";
  }

  function scheduleDetection() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      executeDetection();
    }, 220);
  }

  async function executeDetection() {
    clearError();
    loadingIndicator.classList.remove("hidden");

    const formData = new FormData();
    formData.append("contamination", contaminationSlider.value);
    formData.append("n_estimators", estimatorsSlider.value);
    formData.append("max_samples", maxSamplesSelect.value);

    if (sampleSelect.value === "custom" && uploadedFile) {
      formData.append("file", uploadedFile);
    } else if (sampleSelect.value !== "custom") {
      formData.append("sample_dataset", sampleSelect.value);
    } else {
      loadingIndicator.classList.add("hidden");
      showError("Please upload a CSV file or choose one of the built-in datasets.");
      return;
    }

    try {
      const response = await fetch("/api/detect", {
        method: "POST",
        body: formData
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Failed to run anomaly detection.");
      }

      const prevX = xAxisSelect.value;
      const prevY = yAxisSelect.value;
      currentResult = payload;

      populateAxisSelectors(payload.numeric_columns, prevX, prevY);
      updateKPIs(payload);
      renderPlots();
      renderAnomalyTable(payload);
      exportBtn.disabled = false;
    } catch (err) {
      showError(err.message);
    } finally {
      loadingIndicator.classList.add("hidden");
    }
  }

  function populateAxisSelectors(numericCols, prevX, prevY) {
    xAxisSelect.innerHTML = "";
    yAxisSelect.innerHTML = "";

    numericCols.forEach((col) => {
      const optX = document.createElement("option");
      optX.value = col;
      optX.textContent = col;
      xAxisSelect.appendChild(optX);

      const optY = document.createElement("option");
      optY.value = col;
      optY.textContent = col;
      yAxisSelect.appendChild(optY);
    });

    if (prevX && numericCols.includes(prevX)) {
      xAxisSelect.value = prevX;
    } else {
      xAxisSelect.value = numericCols[0];
    }

    if (prevY && numericCols.includes(prevY)) {
      yAxisSelect.value = prevY;
    } else {
      yAxisSelect.value = numericCols.length > 1 ? numericCols[1] : numericCols[0];
    }
  }

  function updateKPIs(payload) {
    document.getElementById("kpiDataset").textContent = payload.dataset_name;
    document.getElementById("kpiTotal").textContent = payload.summary.total_points.toLocaleString();
    document.getElementById("kpiAnomalies").textContent = payload.summary.anomalies_detected.toLocaleString();
    document.getElementById("kpiRate").textContent = `${payload.summary.anomaly_percentage}%`;
  }

  function renderPlots() {
    if (!currentResult) return;

    const xCol = xAxisSelect.value;
    const yCol = yAxisSelect.value;
    const rows = currentResult.data;

    const normalRows = rows.filter((r) => r.is_anomaly === 0);
    const anomalyRows = rows.filter((r) => r.is_anomaly === 1);

    const buildHoverText = (r) =>
      `<b>Status:</b> ${r.anomaly_label}<br>` +
      `<b>${xCol}:</b> ${r[xCol]}<br>` +
      `<b>${yCol}:</b> ${r[yCol]}<br>` +
      `<b>Severity Score:</b> ${r.severity_score}<br>` +
      `<b>Decision Score:</b> ${r.decision_score}`;

    const normalTrace = {
      x: normalRows.map((r) => r[xCol]),
      y: normalRows.map((r) => r[yCol]),
      text: normalRows.map(buildHoverText),
      hoverinfo: "text",
      mode: "markers",
      type: "scatter",
      name: `Normal (${normalRows.length})`,
      marker: {
        color: "#06b6d4",
        size: 8,
        opacity: 0.72,
        line: { color: "#0e7490", width: 1 }
      }
    };

    const anomalyTrace = {
      x: anomalyRows.map((r) => r[xCol]),
      y: anomalyRows.map((r) => r[yCol]),
      text: anomalyRows.map(buildHoverText),
      hoverinfo: "text",
      mode: "markers",
      type: "scatter",
      name: `Anomaly (${anomalyRows.length})`,
      marker: {
        color: "#ef4444",
        size: 12,
        symbol: "diamond",
        opacity: 0.95,
        line: { color: "#fecaca", width: 1.5 }
      }
    };

    const scatterLayout = {
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "#0f172a",
      font: { color: "#e2e8f0" },
      margin: { t: 20, r: 20, b: 50, l: 60 },
      xaxis: { title: xCol, gridcolor: "#1e293b", zerolinecolor: "#334155" },
      yaxis: { title: yCol, gridcolor: "#1e293b", zerolinecolor: "#334155" },
      legend: { orientation: "h", y: 1.12, x: 0 },
      hovermode: "closest"
    };

    Plotly.react("scatterPlot", [normalTrace, anomalyTrace], scatterLayout, { responsive: true });

    // Score Distribution Histogram
    const histNormal = {
      x: normalRows.map((r) => r.severity_score),
      type: "histogram",
      name: "Normal",
      opacity: 0.75,
      marker: { color: "#06b6d4" },
      nbinsx: 20
    };

    const histAnomaly = {
      x: anomalyRows.map((r) => r.severity_score),
      type: "histogram",
      name: "Anomaly",
      opacity: 0.85,
      marker: { color: "#ef4444" },
      nbinsx: 20
    };

    const histLayout = {
      barmode: "overlay",
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "#0f172a",
      font: { color: "#e2e8f0" },
      margin: { t: 20, r: 20, b: 50, l: 50 },
      xaxis: { title: "Normalized Severity Score (0 = Normal, 1 = Extreme)", gridcolor: "#1e293b" },
      yaxis: { title: "Count", gridcolor: "#1e293b" },
      legend: { orientation: "h", y: 1.12, x: 0 }
    };

    Plotly.react("scoreHistogram", [histNormal, histAnomaly], histLayout, { responsive: true });
  }

  function renderAnomalyTable(payload) {
    const thead = document.querySelector("#anomalyTable thead");
    const tbody = document.querySelector("#anomalyTable tbody");
    thead.innerHTML = "";
    tbody.innerHTML = "";

    const anomalies = payload.data
      .filter((r) => r.is_anomaly === 1)
      .sort((a, b) => b.severity_score - a.severity_score)
      .slice(0, 15);

    const displayCols = ["anomaly_label", "severity_score", "decision_score", ...payload.all_columns];

    const headerRow = document.createElement("tr");
    displayCols.forEach((col) => {
      const th = document.createElement("th");
      th.textContent = col;
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);

    if (anomalies.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = displayCols.length;
      td.textContent = "No anomalies detected at current parameter settings.";
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    anomalies.forEach((row) => {
      const tr = document.createElement("tr");
      displayCols.forEach((col) => {
        const td = document.createElement("td");
        if (col === "anomaly_label") {
          td.innerHTML = `<span class="pill-anomaly">${row[col]}</span>`;
        } else {
          td.textContent = row[col];
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  function exportLabeledCSV() {
    if (!currentResult || !currentResult.data.length) return;
    const cols = [...currentResult.all_columns, "anomaly_label", "severity_score", "decision_score"];
    const csvLines = [cols.join(",")];

    currentResult.data.forEach((row) => {
      const vals = cols.map((c) => {
        const val = row[c] !== undefined && row[c] !== null ? String(row[c]) : "";
        return val.includes(",") ? `"${val.replace(/"/g, '""')}"` : val;
      });
      csvLines.push(vals.join(","));
    });

    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "isolation_forest_labeled_results.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Event Listeners
  toggleGuideBtn.addEventListener("click", () => {
    guidePanel.classList.toggle("hidden");
  });

  sampleSelect.addEventListener("change", () => {
    updateSampleDescription();
    if (sampleSelect.value !== "custom") {
      executeDetection();
    }
  });

  csvFileInput.addEventListener("change", (e) => {
    if (e.target.files.length > 0) {
      uploadedFile = e.target.files[0];
      fileLabel.innerHTML = `Selected: <strong>${uploadedFile.name}</strong>`;
      sampleSelect.value = "custom";
      updateSampleDescription();
      executeDetection();
    }
  });

  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });

  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragover");
  });

  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    if (e.dataTransfer.files.length > 0) {
      uploadedFile = e.dataTransfer.files[0];
      fileLabel.innerHTML = `Selected: <strong>${uploadedFile.name}</strong>`;
      sampleSelect.value = "custom";
      updateSampleDescription();
      executeDetection();
    }
  });

  contaminationSlider.addEventListener("input", () => {
    const val = parseFloat(contaminationSlider.value);
    contaminationVal.textContent = `${val.toFixed(3)} (${(val * 100).toFixed(1)}%)`;
    scheduleDetection();
  });

  estimatorsSlider.addEventListener("input", () => {
    estimatorsVal.textContent = `${estimatorsSlider.value} trees`;
    scheduleDetection();
  });

  maxSamplesSelect.addEventListener("change", executeDetection);
  xAxisSelect.addEventListener("change", renderPlots);
  yAxisSelect.addEventListener("change", renderPlots);
  runBtn.addEventListener("click", executeDetection);
  exportBtn.addEventListener("click", exportLabeledCSV);

  // Initial Boot
  updateSampleDescription();
  executeDetection();
});
