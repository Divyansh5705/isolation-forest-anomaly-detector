import os
import io
import pandas as pd
import numpy as np
from flask import Flask, render_template, request, jsonify
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024  # 16 MB upload limit

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SAMPLE_DIR = os.path.join(BASE_DIR, "sample_datasets")

SAMPLE_DATASETS = {
    "credit_card": {
        "filename": "credit_card_transactions.csv",
        "title": "Credit Card Transactions (Fraud Detection)",
        "description": "300 transactions with amount, distance from home, 24h velocity, and merchant risk score."
    },
    "industrial_sensor": {
        "filename": "industrial_sensor_telemetry.csv",
        "title": "Industrial Sensor Telemetry (Predictive Maintenance)",
        "description": "350 machine readings measuring temperature, vibration, pressure, and RPM."
    },
    "network_traffic": {
        "filename": "network_traffic_logs.csv",
        "title": "Network Traffic Logs (Intrusion Detection)",
        "description": "252 network flow records with packet rate, packet size, duration, and failed logins."
    }
}


def run_isolation_forest(df: pd.DataFrame, contamination: float, n_estimators: int, max_samples: str, random_state: int = 42):
    """Preprocess numeric features, fit Isolation Forest, and return structured anomaly metrics."""
    numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    if len(numeric_cols) < 2:
        raise ValueError("Dataset must contain at least two numeric columns for scatter visualization and modeling.")

    # Clean rows with missing numeric values
    clean_df = df.dropna(subset=numeric_cols).copy()
    if len(clean_df) < 10:
        raise ValueError("Dataset must have at least 10 valid numeric rows after removing missing values.")

    X = clean_df[numeric_cols].values
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    parsed_max_samples = "auto" if max_samples == "auto" else min(int(max_samples), len(clean_df))

    model = IsolationForest(
        n_estimators=n_estimators,
        contamination=contamination,
        max_samples=parsed_max_samples,
        random_state=random_state,
        n_jobs=-1
    )
    preds = model.fit_predict(X_scaled)          # -1 for anomaly, 1 for normal
    raw_scores = model.decision_function(X_scaled)  # Lower = more anomalous
    # Invert and normalize anomaly severity score to [0, 1] for intuitive interpretation
    inverted_scores = -raw_scores
    min_s, max_s = float(inverted_scores.min()), float(inverted_scores.max())
    if max_s - min_s > 1e-12:
        norm_scores = (inverted_scores - min_s) / (max_s - min_s)
    else:
        norm_scores = np.zeros_like(inverted_scores)

    clean_df["anomaly_label"] = np.where(preds == -1, "Anomaly", "Normal")
    clean_df["is_anomaly"] = (preds == -1).astype(int)
    clean_df["decision_score"] = np.round(raw_scores, 4)
    clean_df["severity_score"] = np.round(norm_scores, 4)

    total_rows = int(len(clean_df))
    anomaly_count = int((preds == -1).sum())
    normal_count = total_rows - anomaly_count

    records = clean_df.to_dict(orient="records")

    return {
        "numeric_columns": numeric_cols,
        "all_columns": df.columns.tolist(),
        "summary": {
            "total_points": total_rows,
            "anomalies_detected": anomaly_count,
            "normal_points": normal_count,
            "anomaly_percentage": round((anomaly_count / total_rows) * 100, 2),
            "contamination": contamination,
            "n_estimators": n_estimators
        },
        "data": records
    }


@app.route("/", methods=["GET"])
def index():
    return render_template("index.html", sample_datasets=SAMPLE_DATASETS)


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "service": "Isolation Forest Anomaly Detector"})


@app.route("/api/detect", methods=["POST"])
def detect_anomalies():
    try:
        contamination = float(request.form.get("contamination", 0.05))
        n_estimators = int(request.form.get("n_estimators", 100))
        max_samples = request.form.get("max_samples", "auto")

        if not (0.005 <= contamination <= 0.5):
            return jsonify({"error": "Contamination must be between 0.005 and 0.50."}), 400
        if not (10 <= n_estimators <= 1000):
            return jsonify({"error": "Number of estimators must be between 10 and 1000."}), 400

        sample_key = request.form.get("sample_dataset", "").strip()

        if "file" in request.files and request.files["file"].filename != "":
            uploaded_file = request.files["file"]
            if not uploaded_file.filename.lower().endswith(".csv"):
                return jsonify({"error": "Only .csv files are supported."}), 400
            stream = io.StringIO(uploaded_file.stream.read().decode("utf-8", errors="replace"))
            df = pd.read_csv(stream)
            dataset_name = uploaded_file.filename
        elif sample_key in SAMPLE_DATASETS:
            sample_path = os.path.join(SAMPLE_DIR, SAMPLE_DATASETS[sample_key]["filename"])
            df = pd.read_csv(sample_path)
            dataset_name = SAMPLE_DATASETS[sample_key]["title"]
        else:
            return jsonify({"error": "Please upload a CSV file or select an example dataset."}), 400

        result = run_isolation_forest(
            df=df,
            contamination=contamination,
            n_estimators=n_estimators,
            max_samples=max_samples
        )
        result["dataset_name"] = dataset_name
        return jsonify(result)

    except ValueError as ve:
        return jsonify({"error": str(ve)}), 400
    except Exception as exc:
        return jsonify({"error": f"Processing failed: {str(exc)}"}), 500


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
