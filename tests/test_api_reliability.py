import io
import os
from pathlib import Path
import tempfile
import unittest
import urllib.error
from unittest.mock import patch

from PIL import Image

from server.app import create_app
from server.assistant import AssistantError, CompatibleAssistant


def sample(size):
    stream = io.BytesIO()
    with Image.new("1", size) as image:
        image.save(stream, format="PNG")
    stream.seek(0)
    return stream, "sample.png"


class ApiReliabilityTest(unittest.TestCase):
    def test_missing_yolo_is_distinct_from_missing_weights(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "example.pt"
            with patch.dict(os.environ, {"FIELDLENS_MODEL": str(path)}, clear=True):
                client = create_app().test_client()
            with patch.dict("sys.modules", {"ultralytics": None}):
                self.assertFalse(client.get("/api/health").json["ready"])
                path.touch()
                status = client.get("/api/health").json
                self.assertFalse(status["ready"])
                self.assertEqual(status["code"], "missing_yolo")
                response = client.post("/api/detect", data={"image": sample((40, 20))})
                self.assertEqual(response.status_code, 503)
                self.assertIn("requirements-yolo.txt", response.json["error"])
            with patch("importlib.util.find_spec", return_value=object()):
                status = client.get("/api/health").json
                self.assertTrue(status["ready"])
                self.assertEqual(status["model"], path.name)

    def test_large_image_dimensions_report_the_pixel_limit(self):
        with patch.dict(os.environ, {}, clear=True):
            client = create_app().test_client()
        for size in [(5001, 5000), (10001, 5000)]:
            with self.subTest(size=size):
                response = client.post("/api/detect", data={"image": sample(size)})
                self.assertEqual(response.status_code, 413)
                self.assertIn("2500 万像素", response.json["error"])

    def test_invalid_ai_base_is_reported_before_sending(self):
        for url in ("https://example invalid/v1", "https://example.invalid/my path", "https://example.invalid/v1/chat/completions/"):
            with self.subTest(url=url), patch.dict(os.environ, {
                "FIELDLENS_AI_BASE_URL": url, "FIELDLENS_AI_MODEL": "test", "FIELDLENS_AI_API_KEY": "test"
            }, clear=True):
                self.assertFalse(CompatibleAssistant().status["configured"])

    def test_provider_error_response_is_closed(self):
        with patch.dict(os.environ, {"FIELDLENS_AI_BASE_URL": "http://localhost", "FIELDLENS_AI_MODEL": "test"}, clear=True):
            advisor = CompatibleAssistant()
        with patch("urllib.request.build_opener") as opener, io.BytesIO(b"rate limited") as body:
            opener.return_value.open.side_effect = urllib.error.HTTPError("url", 429, "rate limited", {}, body)
            with self.assertRaises(AssistantError) as caught:
                advisor.generate({}, "整理记录")
            self.assertEqual(caught.exception.status, 429)
            self.assertTrue(body.closed)
