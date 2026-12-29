"""mitmproxy add-on. Writes field names and matched identifier labels, never values."""
import base64, binascii, gzip, json, os, re, time, zlib
from urllib.parse import parse_qsl, urlsplit
from mitmproxy import http

CFG = json.load(open(os.environ["CE_CONFIG"], encoding="utf-8"))
NEEDLES = [(n["label"], n["form"], n["text"].encode() if n["form"].endswith("hash") else n["text"].lower().encode(), n["form"].endswith("hash")) for n in CFG["needles"]]
SECRET_HEADERS = {"authorization", "x-api-key", "cookie", "proxy-authorization"}
PATH_TEXTS = sorted({t for l, f, t, _ in NEEDLES if l == "currentFolder" and f == "plain"}, key=len, reverse=True)
B64 = re.compile(rb"^[A-Za-z0-9+/_-]{24,}={0,2}$")
PRIVATE = {p.lower() for p in CFG["private"]}
NAME = re.compile(r"^[@$_A-Za-z][A-Za-z0-9_.$:\[\]-]{0,59}$")  # what a field name looks like; paths, emails and sentences do not
OPAQUE = re.compile(r"^(?:sk|pk|sdk|key|tok|ghp|xox[a-z])[-_].{8,}$|^(?=.*\d)[A-Za-z0-9_%.=-]{16,}$|^[0-9a-f-]{12,}$|^\d{5,}$")


def safe(name):
    """Apps sometimes use private data as a field name or path part, so anything unusual is hidden."""
    low = name.lower()
    if not NAME.match(name) or OPAQUE.match(name) or low in PRIVATE or any(len(p) >= 5 and p in low for p in PRIVATE):
        return "{hidden}"
    return name


def unpack(raw, depth=0):
    """Yields every readable layer: the body, compressed bodies, and text hidden in base64."""
    yield raw
    if depth >= 3 or not raw:
        return
    for magic, fn in ((b"\x1f\x8b", gzip.decompress), (b"\x78", zlib.decompress)):
        if raw.startswith(magic):
            try:
                yield from unpack(fn(raw), depth + 1)
            except Exception:
                pass
    s = raw.strip()
    if B64.match(s):
        try:
            d = base64.urlsafe_b64decode(s.replace(b"+", b"-").replace(b"/", b"_") + b"=" * (-len(s) % 4))
            yield from unpack(d, depth + 1)
        except (binascii.Error, ValueError):
            pass


def walk(o, path, names, strings, depth=0):
    if depth > 12 or len(names) > 400:
        return
    if isinstance(o, dict):
        for k, v in o.items():
            k = safe(str(k))
            p = f"{path}.{k}" if path else k
            names.add(p)
            walk(v, p, names, strings, depth + 1)
    elif isinstance(o, list):
        for v in o[:50]:
            walk(v, path + "[]", names, strings, depth + 1)
    elif isinstance(o, str) and len(o) >= 24:
        strings.append((path, o))
        if o[:1] in "{[":
            try:
                walk(json.loads(o), path + ">", names, strings, depth + 1)
            except ValueError:
                pass


def parse(raw):
    try:
        return [json.loads(raw)]
    except ValueError:
        out = []
        for line in raw.splitlines()[:200]:
            try:
                out.append(json.loads(line))
            except ValueError:
                return []
        return out


def find(blob, where, hits):
    low = blob.lower()
    alone = low  # the home folder is part of the current folder: count it only where it appears by itself
    for t in PATH_TEXTS:
        alone = alone.replace(t, b"")
    for label, form, text, exact in NEEDLES:
        if text in (blob if exact else alone if label == "homeFolder" else low):
            hits.add((label, form, where))


def inspect(raw, where):
    names, hits = set(), set()
    readable = not raw
    for layer in unpack(raw):
        find(layer, where, hits)
        strings = []
        for doc in parse(layer):
            readable = True
            walk(doc, "", names, strings)
        for path, s in strings:
            for i, inner in enumerate(unpack(s.encode("utf-8", "replace"))):
                if i:
                    find(inner, where, hits)
                    for doc in parse(inner):
                        walk(doc, path + ">", names, [])
        try:
            layer.decode("utf-8")
            readable = True
        except UnicodeDecodeError:
            pass
    return sorted(names)[:200], hits, readable


def write(row):
    with open(CFG["out"], "a", encoding="utf-8") as f:
        f.write(json.dumps(row) + "\n")


def request(flow: http.HTTPFlow):
    r = flow.request
    u = urlsplit(r.path)
    path = "/".join(p and safe(p) for p in u.path.split("/"))[:200]
    try:
        body = r.get_content(strict=False) or b""
    except ValueError:
        body = r.raw_content or b""
    names, hits, readable = inspect(body, "body")
    find(r.path.encode(), "address", hits)
    head = b"\n".join(f"{k}: {v}".encode("utf-8", "replace") for k, v in r.headers.items() if k.lower() not in SECRET_HEADERS)
    find(head, "headers", hits)
    write({"host": r.pretty_host[:120], "method": r.method, "path": path, "query": sorted({safe(k) for k, _ in parse_qsl(u.query)})[:40], "bytes": len(body),
           "fields": names, "readable": readable, "found": [{"what": a, "form": b, "where": c} for a, b, c in sorted(hits)], "time": round(time.time(), 1)})
    if CFG["offline"]:
        # 404 for reads lets most apps carry on to the next step; 503 marks the service as unavailable for writes
        flow.response = http.Response.make(404 if r.method == "GET" else 503, b'{"error":"offline recording"}', {"content-type": "application/json"})


def websocket_message(flow: http.HTTPFlow):
    m = flow.websocket.messages[-1]
    if m.from_client:
        names, hits, readable = inspect(m.content, "message")
        write({"host": flow.request.pretty_host[:120], "method": "WEBSOCKET", "path": "", "query": [], "bytes": len(m.content), "fields": names, "readable": readable,
               "found": [{"what": a, "form": b, "where": c} for a, b, c in sorted(hits)], "time": round(time.time(), 1)})


def tls_failed_client(data):
    write({"refused": (data.conn.sni or "unknown")[:120]})
