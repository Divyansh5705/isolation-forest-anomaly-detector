# Interactive Anomaly Detection System Using Isolation Forest

An interactive full-stack web application for unsupervised outlier detection powered by **scikit-learn's Isolation Forest**, **Flask**, and **Plotly.js**. Users can upload custom CSV datasets or test built-in real-world datasets, dynamically tune model hyperparameters without page reloads, explore 2D feature scatter plots and severity distributions, and export labeled predictions.

---

## Features

- **Real-Time Hyperparameter Tuning**: Dynamically adjust `contamination` (0.01 to 0.35), `n_estimators` (10 to 500 trees), and `max_samples` with instant AJAX updates and zero page reloads.
- **Interactive Plotly.js Visualizations**:
  - **2D Feature Scatter Plot**: Distinguishes normal points (cyan) from detected anomalies (red diamonds) with interactive hover tooltips displaying feature values, normalized severity score, and raw decision function score.
  - **Anomaly Severity Score Distribution**: Overlaid histogram comparing normal vs. anomalous score distributions.
  - **Dynamic Axis Switching**: Switch X and Y axes across any numeric features in your dataset on the fly.
- **Built-in Example Datasets**:
  1. `credit_card_transactions.csv` — Fraud detection scenario (amount, distance from home, 24h velocity, merchant risk score).
  2. `industrial_sensor_telemetry.csv` — Predictive maintenance telemetry (temperature, vibration, pressure, RPM).
  3. `network_traffic_logs.csv` — Cybersecurity intrusion logs (packet rate, packet size, connection duration, failed logins).
- **Custom CSV Upload & Export**: Drag-and-drop any CSV containing at least two numeric columns and export the anomaly-labeled dataset back to CSV.
- **Cloud-Ready Deployment**: Includes `Procfile`, `Dockerfile`, and `gunicorn` production configuration for Render, Railway, Heroku, or Google Cloud Run.

---

## Project Structure

```text
isolation-forest-anomaly-detector/
├── app.py                     # Flask backend & Isolation Forest REST API
├── requirements.txt           # Python dependencies
├── Procfile                   # Gunicorn process configuration for PaaS deployment
├── Dockerfile                 # Containerized deployment setup
├── .gitignore
├── README.md
├── sample_datasets/
│   ├── credit_card_transactions.csv
│   ├── industrial_sensor_telemetry.csv
│   └── network_traffic_logs.csv
├── static/
│   ├── css/
│   │   └── style.css          # Responsive dark-mode dashboard styling
│   └── js/
│       └── app.js             # Asynchronous API client & Plotly.js visualizations
└── templates/
    └── index.html             # Single-page interactive web interface
```

---

## Local Setup & Installation

### 1. Clone the Repository
```bash
git clone https://github.com/<your-username>/isolation-forest-anomaly-detector.git
cd isolation-forest-anomaly-detector
```

### 2. Create a Virtual Environment & Install Dependencies
```bash
python -m venv venv
source venv/bin/activate        # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Run the Application
```bash
python app.py
```
Open your browser and navigate to `http://127.0.0.1:5000`.

---

## Cloud Deployment Guide

### Option A: Render / Railway / Heroku (via `Procfile`)
1. Push this repository to GitHub.
2. Create a new **Web Service** on [Render](https://render.com) or [Railway](https://railway.app) connected to your repository.
3. Set the **Build Command** to:
   ```bash
   pip install -r requirements.txt
   ```
4. Set the **Start Command** to:
   ```bash
   gunicorn app:app --bind 0.0.0.0:$PORT --workers 2 --threads 4
   ```

### Option B: Docker / Google Cloud Run
1. Build the Docker image:
   ```bash
   docker build -t isolation-forest-detector .
   ```
2. Run locally or push to a container registry:
   ```bash
   docker run -p 8080:8080 isolation-forest-detector
   ```

---

## How Isolation Forest Works

Unlike distance- or density-based methods, **Isolation Forest** explicitly isolates anomalies rather than profiling normal points:
1. It constructs an ensemble of random binary trees (**Isolation Trees**) by recursively selecting a random feature and a random split value between the feature's minimum and maximum.
2. Because anomalies are few and have attribute values far from normal observations, they require **significantly fewer splits (shorter path lengths)** to be isolated at a leaf node.
3. The average path length across all trees is converted into an anomaly score, and points exceeding the threshold determined by the `contamination` parameter are flagged as anomalies (`-1`).
