# -*- coding: utf-8 -*-
"""引脉 查询层 HTTP 服务（本地原型）

启动：  python server.py [端口]
接口：
  GET /health
  GET /work?id=W...
  GET /refs?id=W...&limit=50
  GET /cites?id=W...&limit=50
  GET /sims?id=W...&limit=10
  GET /expand?id=W...
  GET /search?q=fusion&limit=20
"""
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import api


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        p = u.path
        try:
            if p == "/health":
                return self._send(200, {"ok": True, "n": api.con.execute("SELECT count(*) FROM works").fetchone()[0]})
            if p == "/work":
                r = api.work(q.get("id", [""])[0])
                return self._send(200 if r else 404, r or {"error": "not found"})
            if p == "/refs":
                return self._send(200, api.refs_of(q.get("id", [""])[0], int(q.get("limit", ["50"])[0])))
            if p == "/cites":
                return self._send(200, api.cites_of(q.get("id", [""])[0], int(q.get("limit", ["50"])[0])))
            if p == "/sims":
                return self._send(200, api.sims_of(q.get("id", [""])[0], int(q.get("limit", ["10"])[0])))
            if p == "/expand":
                return self._send(200, api.expand(q.get("id", [""])[0]))
            if p == "/rels":
                return self._send(200, api.rels(q.get("id", [""])[0], int(q.get("limit", ["30"])[0])))
            if p == "/search":
                return self._send(200, api.search(q.get("q", [""])[0], int(q.get("limit", ["20"])[0])))
            return self._send(404, {"error": "unknown endpoint"})
        except Exception as e:
            return self._send(500, {"error": str(e)})


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    print("引脉查询层 listening on http://127.0.0.1:%d" % port, flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
