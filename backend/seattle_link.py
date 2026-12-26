"""Relay the existing Seattle controller API over the Olympia HTTPS origin."""

from base64 import b64decode, b64encode
from binascii import Error as Base64Error
from concurrent.futures import ThreadPoolExecutor
from hmac import compare_digest
import json
import logging
import os
from pathlib import Path
import re
from threading import Condition
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qsl, urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from uuid import uuid4

READ = {"test", "verify", "status", "layout", "frame", "run_script", "set_lights", "set_colors", "set_gradient", "gathering/collection"}
WRITE = {"studio", "paint", "palette", "gathering", "gathering/collection", "jurassic", "jurassic/audio"}
MEDIA = re.compile(r"private_advent/[a-zA-Z0-9_-]+\.(?:png|webp|mp3|wav|svg)")
KEY = re.compile(r"[0-9a-f]{64}")
MAX_BODY = 32000
MAX_STUDIO_BYTES = 1000 * 3 * 30 * 12
MAX_RESPONSE = 6 * 1024 * 1024


def link_key(root):
    try:
        value = os.environ.get("TREE_SEATTLE_LINK_KEY") or (root / ".seattle_link_key").read_text().strip()
    except FileNotFoundError:
        return None
    if not KEY.fullmatch(value):
        raise ValueError("The Seattle link key must contain 64 lowercase hexadecimal characters.")
    return value


def body_limits(path):
    if path == "studio":
        return MAX_STUDIO_BYTES, "application/octet-stream"
    return MAX_BODY, "application/json"


def allowed(method, path, query):
    return (isinstance(query, str) and len(query) <= 2048
            and all(name.lower() != "password" for name, _ in parse_qsl(query))
            and ((method == "GET" and (path in READ or MEDIA.fullmatch(path)))
                 or (method == "POST" and path in WRITE)))


class SeattleLink:
    def __init__(self):
        self.condition = Condition()
        self.jobs = {}
        self.seen = None

    def submit(self, request):
        with self.condition:
            if self.seen is None or monotonic() - self.seen > 22 or len(self.jobs) >= 20:
                return None
            job_id = uuid4().hex
            job = {"request": {**request, "id": job_id}, "sent": False, "result": None}
            self.jobs[job_id] = job
            self.condition.notify_all()
            try:
                self.condition.wait_for(lambda: job["result"] is not None, timeout=7.5)
                return job["result"]
            finally:
                del self.jobs[job_id]

    def poll(self):
        with self.condition:
            self.seen = monotonic()
            self.condition.wait_for(lambda: any(not item["sent"] for item in self.jobs.values()), timeout=15)
            batch = [item for item in self.jobs.values() if not item["sent"]][:8]
            self.seen = monotonic()
            for item in batch:
                item["sent"] = True
            return [item["request"] for item in batch]

    def reply(self, job_id, result):
        with self.condition:
            job = self.jobs.get(job_id)
            if job and job["sent"] and job["result"] is None:
                job["result"] = result
                self.condition.notify_all()


def install_seattle_link(app, root):
    from flask import Response, abort, jsonify, request

    key = link_key(root)
    link = SeattleLink()

    def authenticate():
        if not key:
            abort(503, "Seattle HTTPS link is disabled.")
        header = request.headers.get("Authorization", "")
        if not compare_digest(header.encode(), ("Bearer " + key).encode()):
            abort(401)

    @app.route("/seattle-link/poll", methods=["POST"])
    def poll():
        authenticate()
        return jsonify(link.poll())

    @app.route("/seattle-link/reply/<job_id>", methods=["POST"])
    def reply(job_id):
        authenticate()
        if not re.fullmatch(r"[0-9a-f]{32}", job_id) or request.content_length is None or request.content_length > MAX_RESPONSE * 2:
            abort(400)
        result = request.get_json()
        if not isinstance(result, dict) or type(result.get("status")) is not int or not 200 <= result["status"] <= 599:
            abort(400)
        try:
            body = b64decode(result.get("body", ""), validate=True)
        except (Base64Error, TypeError, ValueError):
            abort(400)
        if len(body) > MAX_RESPONSE:
            abort(413)
        mime = result.get("mime", "")
        if not isinstance(mime, str) or not re.fullmatch(r"(?:image|audio)/[a-z0-9.+-]+|application/(?:json|octet-stream)|text/plain", mime):
            mime = "text/plain"
        link.reply(job_id, (body, result["status"], mime))
        return "", 204

    @app.route("/seattle/<path:path>", methods=["GET", "POST"])
    def seattle(path):
        if not key:
            abort(503, "Seattle HTTPS link is disabled.")
        origin = request.headers.get("Origin")
        if origin and origin not in {"https://olsenbt.github.io", "https://api.bennettolsen.us"}:
            abort(403)
        query = request.query_string.decode("ascii", errors="replace")
        if not allowed(request.method, path, query):
            abort(404)
        credential = request.headers.get("Authorization", "")
        if (path not in {"test", "status"} or request.method != "GET") and not credential.startswith("Bearer "):
            abort(401)
        limit, mime = body_limits(path)
        if len(credential) > 1200 or (request.content_length or 0) > limit:
            abort(413)
        if request.method == "POST" and request.mimetype != mime:
            abort(415)
        body = request.stream.read(limit + 1)
        if len(body) > limit:
            abort(413)
        result = link.submit(dict(method=request.method, path=path, query=query, credential=credential,
                                  body=b64encode(body).decode("ascii")))
        if result is None:
            abort(503, "The Seattle controller is not connected to the HTTPS link.")
        payload, status, mime = result
        return Response(payload, status=status, mimetype=mime, headers={"X-Content-Type-Options": "nosniff"})


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def forward(job, local="http://127.0.0.1:8000"):
    method, path, query = (job[key] for key in ("method", "path", "query"))
    if not allowed(method, path, query):
        return dict(status=404, body="")
    headers = {"Authorization": job["credential"]} if job["credential"] else {}
    body = None
    if method == "POST":
        limit, mime = body_limits(path)
        body = b64decode(job["body"], validate=True)
        if len(body) > limit:
            return dict(status=413, body="")
        headers["Content-Type"] = mime
    request = Request(f"{local}/{path}?{query}", data=body, headers=headers, method=method)
    try:
        response = build_opener(ProxyHandler({}), NoRedirect).open(request, timeout=5)
    except HTTPError as error:
        response = error
    except (URLError, TimeoutError):
        return dict(status=502, body="")
    with response:
        data = response.read(MAX_RESPONSE + 1)
        if len(data) > MAX_RESPONSE:
            return dict(status=413, body="")
        return dict(status=response.status, mime=response.headers.get_content_type(), body=b64encode(data).decode("ascii"))


def main():
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", default="https://api.bennettolsen.us")
    parser.add_argument("--controller", default="http://127.0.0.1:8000")
    args = parser.parse_args()
    key = link_key(Path(__file__).resolve().parent)
    if not key:
        parser.error("Set the Seattle link key on both controllers.")
    origin, local = urlsplit(args.origin), urlsplit(args.controller)
    if origin.scheme != "https" or not origin.hostname or origin.username or origin.path not in ("", "/") or origin.query or origin.fragment:
        parser.error("The link origin must be an HTTPS origin.")
    if local.scheme != "http" or local.hostname != "127.0.0.1" or local.path or local.username or local.query or local.fragment:
        parser.error("The Seattle agent must connect to the local controller on loopback.")
    headers = {"Authorization": "Bearer " + key, "Content-Type": "application/json", "User-Agent": "TreeController-Seattle/2.0"}
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    def call(path, body, timeout):
        with build_opener(ProxyHandler({}), NoRedirect).open(Request(args.origin.rstrip("/") + path, json.dumps(body).encode(), headers), timeout=timeout) as response:
            return response.read()

    def send(job):
        try:
            result = forward(job, args.controller)
        except (KeyError, ValueError, OSError):
            result = dict(status=502, body="")
        try:
            call("/seattle-link/reply/" + job["id"], result, 8)
        except (URLError, TimeoutError):
            pass

    connected = False
    last_warning = -30
    with ThreadPoolExecutor(max_workers=8) as pool:
        while True:
            try:
                batch = json.loads(call("/seattle-link/poll", {}, 22))
                if not connected:
                    logging.info("Seattle HTTPS link connected")
                    connected = True
                for job in batch:
                    pool.submit(send, job)
            except (URLError, TimeoutError, ValueError) as error:
                connected = False
                if monotonic() - last_warning >= 30:
                    logging.warning("Seattle HTTPS link poll failed: %s", error)
                    last_warning = monotonic()
                sleep(2)


if __name__ == "__main__":
    main()
