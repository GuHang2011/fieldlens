"""Local-only inference API. Images stay in memory and weights are supplied by the operator."""
import importlib.util
import io
import math
import os
import threading
import time
import warnings
from pathlib import Path

from flask import Flask, jsonify, request
from PIL import Image, ImageOps, UnidentifiedImageError
from werkzeug.exceptions import RequestEntityTooLarge
from urllib.parse import urlsplit
from .assistant import CompatibleAssistant, AssistantError, validate_context
from .auth import install_auth

Image.MAX_IMAGE_PIXELS = 25_000_000
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
PIXEL_LIMIT_ERROR = "图片分辨率不能超过 2500 万像素"
YOLO_DEPENDENCY_ERROR = "缺少 YOLO 依赖，请安装 server/requirements-yolo.txt"


class YoloDetector:
    def __init__(self):
        self.path = os.environ.get("FIELDLENS_MODEL", "")
        self.model = None
        self.lock = threading.Lock()

    @property
    def ready(self):
        # Do not import PyTorch or load the model during health checks.
        return self.name is not None and importlib.util.find_spec("ultralytics") is not None

    @property
    def name(self):
        return Path(self.path).name if self.path and Path(self.path).is_file() else None

    def predict(self, image, confidence):
        with self.lock:
            if self.model is None:
                from ultralytics import YOLO
                # Only a local, operator-configured weight path is accepted.
                self.model = YOLO(self.path, task="detect")
            if self.model.task != "detect":
                raise ValueError("FieldLens requires a YOLO object detection model")
            results = self.model.predict(source=image, conf=confidence, max_det=300, verbose=False)
            output = []
            for result in results:
                if result.boxes is None:
                    continue
                for box, score, category in zip(result.boxes.xyxyn.cpu().tolist(), result.boxes.conf.cpu().tolist(), result.boxes.cls.cpu().tolist()):
                    normalized = [max(0.0, min(1.0, float(v))) for v in box]
                    if normalized[0] >= normalized[2] or normalized[1] >= normalized[3]:
                        continue
                    output.append({"label": str(result.names[int(category)]), "confidence": float(score), "box": normalized})
            return output


def create_app(detector=None, assistant=None):
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 11 * 1024 * 1024
    engine = detector if detector is not None else YoloDetector()
    advisor = assistant if assistant is not None else CompatibleAssistant()
    assistant_lock = threading.Lock()
    install_auth(app)

    @app.get("/api/assistant/status")
    def assistant_status():
        return jsonify(advisor.status)

    @app.post("/api/assistant")
    def assist():
        origin = request.headers.get("Origin")
        if origin:
            try:
                parsed = urlsplit(origin)
            except ValueError:
                return jsonify(error="请从本地或同源界面发起请求"), 403
            if parsed.netloc != request.host and parsed.hostname not in ("localhost", "127.0.0.1", "::1"):
                return jsonify(error="请从本地或同源界面发起请求"), 403
        if not request.is_json:
            return jsonify(error="请求必须是 JSON"), 415
        if len(request.get_data()) > 128 * 1024:
            return jsonify(error="记录内容过大，请缩小范围"), 413
        try:
            context, question = validate_context(request.get_json(silent=True))
        except RecursionError:
            return jsonify(error="记录内容嵌套过深，请检查请求格式"), 400
        except ValueError as error:
            return jsonify(error=str(error)), 400
        if not assistant_lock.acquire(blocking=False):
            return jsonify(error="已有 AI 请求处理中，请稍后重试"), 429
        try:
            return jsonify(advisor.generate(context, question))
        except AssistantError as error:
            return jsonify(error=str(error)), error.status
        except Exception:
            # Do not log provider exceptions: they may contain credentials or input.
            return jsonify(error="AI 请求失败，请检查平台配置后重试"), 502
        finally:
            assistant_lock.release()

    @app.after_request
    def headers(response):
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.errorhandler(RequestEntityTooLarge)
    def too_large(_error):
        return jsonify(error="图片不能超过 10 MB"), 413

    def model_status():
        status = dict(service="fieldlens", ready=engine.ready, model=engine.name)
        if isinstance(engine, YoloDetector) and status["model"] and not status["ready"]:
            status["code"] = "missing_yolo"
        return status

    @app.get("/api/health")
    def health():
        return jsonify(model_status())

    @app.post("/api/detect")
    def detect():
        if "image" not in request.files:
            return jsonify(error="请选择图片"), 400
        try:
            confidence = float(request.form.get("confidence", "0.5"))
            if not math.isfinite(confidence) or not 0.1 <= confidence <= 0.99:
                raise ValueError()
        except (TypeError, ValueError):
            return jsonify(error="置信度必须在 0.10 到 0.99 之间"), 400
        payload = request.files["image"].read(10 * 1024 * 1024 + 1)
        if len(payload) > 10 * 1024 * 1024:
            return jsonify(error="图片不能超过 10 MB"), 413
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                with Image.open(io.BytesIO(payload)) as source:
                    if source.format not in ALLOWED_FORMATS:
                        return jsonify(error="仅支持 JPEG、PNG、WebP 图片"), 415
                    if source.width * source.height > Image.MAX_IMAGE_PIXELS:
                        return jsonify(error=PIXEL_LIMIT_ERROR), 413
                    source.load()
                    # Match browser orientation so normalized boxes align with the preview.
                    image = ImageOps.exif_transpose(source).convert("RGB")
        except (Image.DecompressionBombError, Image.DecompressionBombWarning):
            return jsonify(error=PIXEL_LIMIT_ERROR), 413
        except (UnidentifiedImageError, OSError, ValueError):
            return jsonify(error="图片无法读取，请检查文件是否完整"), 400
        status = model_status()
        if status.get("code") == "missing_yolo":
            return jsonify(error=YOLO_DEPENDENCY_ERROR), 503
        if not status["ready"]:
            return jsonify(error="尚未配置模型：请设置 FIELDLENS_MODEL 为经授权的本地权重路径，并重启服务"), 503
        started = time.perf_counter()
        try:
            detections = engine.predict(image, confidence)
        except ImportError:
            return jsonify(error=YOLO_DEPENDENCY_ERROR), 503
        except Exception:
            app.logger.exception("Inference failed")
            return jsonify(error="模型推理失败，请检查权重兼容性与服务日志"), 500
        return jsonify(detections=detections, model=engine.name, elapsed_ms=round((time.perf_counter() - started) * 1000), width=image.width, height=image.height)

    return app


if __name__ == "__main__":
    create_app().run(host="127.0.0.1", port=5050, debug=False)
