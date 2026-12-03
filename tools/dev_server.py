import http.server,socketserver,os,sys
class H(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        n=int(self.headers.get('content-length',0));d=self.rfile.read(n)
        q=self.path.split('n=')[-1];open('/tmp/up_'+os.path.basename(q),'wb').write(d);self.send_response(200);self.end_headers()
    def log_message(self,*a):pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store');super().end_headers()
    def guess_type(self,p):
        if p.endswith('.mjs'):return 'text/javascript'
        if p.endswith('.wasm'):return 'application/wasm'
        return super().guess_type(p)
os.chdir(sys.argv[2]);socketserver.ThreadingTCPServer.allow_reuse_address=True
socketserver.ThreadingTCPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()
