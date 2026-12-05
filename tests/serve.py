# Server per la pagina di prove: mostra solo le cartelle app/ e tests/ (non la firma dell'app o altro).
# Avvio: python tests/serve.py  →  http://localhost:8766/tests/
import http.server
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_GET(self):
        path = self.path.split('?', 1)[0]
        if path in ('/', ''):
            self.send_response(302)
            self.send_header('Location', '/tests/')
            self.end_headers()
            return
        if not (path.startswith('/app/') or path.startswith('/tests/')) or '..' in path:
            self.send_error(404)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


if __name__ == '__main__':
    http.server.ThreadingHTTPServer(('127.0.0.1', 8766), Handler).serve_forever()
