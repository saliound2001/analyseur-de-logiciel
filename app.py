from flask import Flask, render_template, request, jsonify
import os
from parser import analyze

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 25 * 1024 * 1024  # 25 Mo max

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SAMPLE_LOG_PATH = os.path.join(BASE_DIR, "sample_logs", "sample_access.log")


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/analyze", methods=["POST"])
def api_analyze():
    text = None

    if "logfile" in request.files and request.files["logfile"].filename:
        file = request.files["logfile"]
        try:
            text = file.read().decode("utf-8", errors="replace")
        except Exception as e:
            return jsonify({"error": f"Impossible de lire le fichier : {e}"}), 400
    elif request.is_json and request.json.get("text"):
        text = request.json["text"]
    elif request.json and request.json.get("use_sample"):
        with open(SAMPLE_LOG_PATH, "r", encoding="utf-8") as f:
            text = f.read()

    if not text:
        return jsonify({"error": "Aucun contenu de log fourni."}), 400

    result = analyze(text)
    return jsonify(result)


@app.route("/api/sample")
def api_sample():
    with open(SAMPLE_LOG_PATH, "r", encoding="utf-8") as f:
        text = f.read()
    result = analyze(text)
    return jsonify(result)


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
