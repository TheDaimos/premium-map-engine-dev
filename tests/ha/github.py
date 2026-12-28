"""Nachgestelltes GitHub für Export2Git: nur im Speicher, nur auf diesem Rechner, nur künstliche Daten."""
import base64
import hashlib
import json

from aiohttp import web

REPO, GOOD, READONLY = "TheDaimos/Project-Log-And-Export", "kuenstlicher_schluessel_0001", "kuenstlicher_schluessel_nur_lesen"


class GitHub:
    def __init__(self):
        self.files, self.commits, self.calls = {}, {}, []
        self.private, self.full_name, self.archived = True, REPO, False
        self.fail = None  # "500", "abbruch" (vor dem Speichern) oder "danach" (gespeichert, Antwort verloren)
        self.app = web.Application(client_max_size=4_000_000)
        self.app.router.add_route("*", "/{path:.*}", self.handle)

    async def handle(self, request):
        path, token = request.path, request.headers.get("Authorization", "").removeprefix("Bearer ")
        self.calls.append((request.method, path, token))
        if token not in (GOOD, READONLY):
            return web.json_response({"message": "Bad credentials"}, status=401)
        base = f"/repos/{REPO}"
        if path == base:
            return web.json_response({"full_name": self.full_name, "private": self.private, "archived": self.archived, "default_branch": "main", "permissions": {"push": token == GOOD}})
        if path == f"{base}/commits":
            sha = self.commits.get(request.query["path"])
            return web.json_response([{"sha": sha}] if sha else [])
        name = path.removeprefix(f"{base}/contents/")
        if request.method == "GET":
            return web.json_response({"sha": self.sha(self.files[name]), "path": name}) if name in self.files else web.json_response({}, status=404)
        if self.fail == "500":
            return web.json_response({"message": "oops"}, status=500)
        if self.fail == "abbruch":
            request.transport.close()
            return web.Response()
        body = await request.json()
        if name in self.files:
            return web.json_response({"message": "sha wasn't supplied"}, status=422)
        self.files[name] = base64.b64decode(body["content"])
        self.commits[name] = hashlib.sha1(name.encode()).hexdigest()
        if self.fail == "danach":
            request.transport.close()
            return web.Response()
        return web.json_response({"content": {"sha": self.sha(self.files[name]), "path": name}, "commit": {"sha": self.commits[name]}}, status=201)

    @staticmethod
    def sha(data):
        return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()

    def documents(self):
        return {k: json.loads(v) for k, v in self.files.items()}
