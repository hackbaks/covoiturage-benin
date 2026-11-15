"""Faux serveur HTTP pour smoke.sh : répond comme un déploiement sain (ou en panne selon BROKEN)."""
import os, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
BROKEN = set(filter(None, os.environ.get('BROKEN', '').split(',')))
GET = {'/api/v1/health/ready': 200, '/api/v1/health/live': 200, '/api/docs': 404, '/api/v1/admin/users': 401, '/login': 200,
       '/hors-ligne': 200, '/manifest.webmanifest': 200, '/sw.js': 200, '/app': 307, '/relais/admin/users': 403}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, extra=None):
        self.send_response(code)
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.send_header('Content-Length', '0'); self.end_headers()
    def do_GET(self):
        p = self.path.split('?')[0]
        if p in BROKEN: return self._send(503)
        if p == '/sw.js': return self._send(200, {'Cache-Control': 'public, max-age=3600' if 'swcache' in BROKEN else 'no-cache, no-store, must-revalidate'})
        if p == '/app': return self._send(307, {'Location': '/app/connexion'})
        self._send(GET.get(p, 404))
    def do_POST(self):
        p = self.path.split('?')[0]
        if p == '/api/v1/payments/webhooks/fedapay': return self._send(200 if 'webhookopen' in BROKEN else 400)
        self._send(403)
class Quick(HTTPServer):
    def server_bind(self):  # évite la résolution DNS inverse de getfqdn(), lente sans réseau
        import socketserver
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = 'localhost', self.server_address[1]
srv = Quick(('127.0.0.1', 0), H)
print(srv.server_address[1], flush=True)
srv.serve_forever()
