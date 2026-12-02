import base64
import unittest
from unittest.mock import MagicMock, patch

import app as flask_app
import charts
import db
import llm


class AppRoutesTests(unittest.TestCase):
    def setUp(self):
        self.client = flask_app.app.test_client()

    def test_index_serves_html_and_security_headers(self):
        with self.client.get("/") as resp:
            self.assertEqual(resp.status_code, 200)
            self.assertIn(b"Dataset Doctor", resp.data)
            self.assertEqual(resp.headers.get("X-Content-Type-Options"), "nosniff")
            self.assertEqual(resp.headers.get("Referrer-Policy"), "no-referrer")
            self.assertIn("default-src 'none'", resp.headers.get("Content-Security-Policy", ""))

    def test_static_asset_served(self):
        with self.client.get("/static/js/config.js") as resp:
            self.assertEqual(resp.status_code, 200)
            self.assertIn(b"Dataset Doctor", resp.data)

    def test_status_endpoint_reflects_groq_key(self):
        with patch.object(flask_app, "GROQ_KEY", ""):
            resp = self.client.get("/api/status")
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp.get_json(), {"groq": False})

        with patch.object(flask_app, "GROQ_KEY", "dummy-key"):
            resp = self.client.get("/api/status")
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp.get_json(), {"groq": True})

    def test_suggest_returns_503_when_groq_unconfigured(self):
        with patch.object(flask_app, "limited", return_value=False), patch.object(llm, "GROQ_KEY", ""):
            resp = self.client.post("/api/suggest", json={"question": "Next step?", "context": {}})
            self.assertEqual(resp.status_code, 503)
            self.assertIn("error", resp.get_json())

    def test_suggest_returns_429_when_rate_limited(self):
        with patch.object(flask_app, "limited", return_value=True):
            resp = self.client.post("/api/suggest", json={"question": "Next step?", "context": {}})
            self.assertEqual(resp.status_code, 429)


class ChartEngineTests(unittest.TestCase):
    def setUp(self):
        self.client = flask_app.app.test_client()

    def _assert_valid_chart_response(self, spec):
        resp = self.client.post("/api/chart", json=spec)
        self.assertEqual(resp.status_code, 200, msg=f"Failed for {spec.get('chart_type')}: {resp.get_json()}")
        data = resp.get_json()
        self.assertIn("image", data)
        self.assertIn("code", data)
        png = base64.b64decode(data["image"])
        self.assertTrue(png.startswith(b"\x89PNG"), "Output image is not a valid PNG")
        return data

    def test_all_chart_types_render(self):
        specs = [
            {"chart_type": "scatter", "x": [1, 2, 3, 4], "y": [10, 20, 15, 25], "trendline": True},
            {"chart_type": "hexbin", "x": [1, 2, 3, 4, 5], "y": [2, 4, 6, 8, 10]},
            {"chart_type": "bar", "x": ["A", "B", "C"], "y": [12, 5, 8], "aggregation": "mean"},
            {"chart_type": "line", "y": [1, 3, 2, 5, 4], "fill_below": True},
            {"chart_type": "histogram", "y": [1, 2, 2, 3, 3, 3, 4, 5], "bins": 5, "kde": True},
            {"chart_type": "box", "y": [1, 2, 3, 4, 5, 20], "labels": ["Metric"]},
            {"chart_type": "violin", "y": [1, 2, 3, 4, 5, 6], "labels": ["Metric"]},
            {"chart_type": "pie", "x": ["Cat", "Dog", "Bird"], "y": [10, 20, 30], "donut_hole": 0.4},
            {
                "chart_type": "heatmap",
                "labels": ["a", "b"],
                "all_data": {"a": [1, 2, 3, 4, 5], "b": [2, 4, 6, 8, 10]},
            },
        ]
        for spec in specs:
            self._assert_valid_chart_response(spec)

    def test_unknown_chart_type_returns_400(self):
        resp = self.client.post("/api/chart", json={"chart_type": "radar", "y": [1, 2, 3]})
        self.assertEqual(resp.status_code, 400)

    def test_empty_histogram_returns_400(self):
        resp = self.client.post("/api/chart", json={"chart_type": "histogram", "y": []})
        self.assertEqual(resp.status_code, 400)

    def test_extreme_dimensions_clamped_and_quotes_escaped(self):
        data = self._assert_valid_chart_response({
            "chart_type": "scatter",
            "x": [1, 2, 3],
            "y": [4, 5, 6],
            "title": "Customer's Revenue",
            "dpi": 99999,
            "fig_width": 500,
            "fig_height": 500,
        })
        compile(data["code"], "<generated_chart_code>", "exec")


class LlmAndHelpersTests(unittest.TestCase):
    def test_clean_allowlist_strips_unexpected_fields(self):
        cleaned = llm.clean({
            "mode": "ml",
            "target": "Churn",
            "rows": 300,
            "raw_rows": [["secret@example.com", 42]],
            "cols": [{"name": "Age", "type": "numeric", "missing_pct": 1.5, "unique": 40, "sample": "secret"}],
            "history": [{"step": 0, "action": "Upload", "rows": 300, "missing": 5, "lift": 0.12}],
            "findings": ["Missing values"],
            "candidates": [{"id": "c0", "title": "Impute Age", "why": "Preserve rows"}],
        })
        self.assertNotIn("raw_rows", cleaned)
        self.assertNotIn("sample", cleaned["columns"][0])
        self.assertEqual(cleaned["target"], "Churn")

    def test_clean_rejects_non_dict(self):
        with self.assertRaises(ValueError):
            llm.clean("not-a-dict")

    def test_suggest_validates_pick_against_candidates(self):
        mock_resp = MagicMock()
        mock_resp.json.return_value = {
            "choices": [{
                "message": {
                    "content": '{"answer": "Impute Age next.", "pick": "c0", "caveat": "Check skew."}'
                }
            }]
        }
        mock_resp.raise_for_status.return_value = None

        with patch.object(llm, "GROQ_KEY", "test-key"), patch.object(llm.requests, "post", return_value=mock_resp):
            payload, code = llm.suggest({
                "question": "What next?",
                "context": {"candidates": [{"id": "c0", "title": "Impute", "why": "Missing"}]},
            })
            self.assertEqual(code, 200)
            self.assertEqual(payload["pick"], "c0")

        mock_resp.json.return_value = {
            "choices": [{
                "message": {
                    "content": '{"answer": "Try unknown.", "pick": "c999", "caveat": ""}'
                }
            }]
        }
        with patch.object(llm, "GROQ_KEY", "test-key"), patch.object(llm.requests, "post", return_value=mock_resp):
            payload, code = llm.suggest({
                "question": "What next?",
                "context": {"candidates": [{"id": "c0", "title": "Impute", "why": "Missing"}]},
            })
            self.assertEqual(code, 200)
            self.assertIsNone(payload["pick"])

    def test_db_helpers_and_rate_limiter(self):
        self.assertEqual(db.s(None), "")
        self.assertEqual(db.s("abcdef", 3), "abc")
        self.assertIsNone(db.num(True))
        self.assertEqual(db.num(42.5), 42.5)

        db._hits.clear()
        db._day["n"] = 0
        with patch.object(db, "PER_IP", 2), patch.object(db, "DAILY", 10):
            self.assertFalse(db.limited("1.2.3.4"))
            self.assertFalse(db.limited("1.2.3.4"))
            self.assertTrue(db.limited("1.2.3.4"))


if __name__ == "__main__":
    unittest.main()
