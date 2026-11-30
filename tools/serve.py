#!/usr/bin/env python3
"""Serve the repository locally with caching turned off, so edits show on reload.
Usage (from the repo root):  python3 tools/serve.py [port]   then open http://localhost:8770/app/"""
import http.server, socketserver, sys, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8770
socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("127.0.0.1", port), H) as s:
    print(f"Serving on http://localhost:{port}/app/")
    s.serve_forever()
