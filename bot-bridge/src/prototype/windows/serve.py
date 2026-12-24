"""Serve a prototype folder with no caching, so the shell always shows the current files.

    python serve.py [port]    # default 5180, bound to 127.0.0.1 only
"""
import http.server
import socketserver
import sys


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 5180), Handler) as httpd:
    httpd.serve_forever()
