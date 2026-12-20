import hashlib, hmac, json
# TEST DOUBLE: HMAC-SHA256 stands in for production Ed25519 (minisign). Same interface.
def canonical(manifest: dict) -> bytes:
    body={k:v for k,v in manifest.items() if k!="signature"}
    return json.dumps(body,sort_keys=True,separators=(",",":")).encode()
def sign(manifest: dict, key: bytes) -> dict:
    m=dict(manifest); m["signature"]=hmac.new(key,canonical(m),hashlib.sha256).hexdigest(); return m
def verify_manifest(manifest: dict, key: bytes) -> bool:
    sig=manifest.get("signature","")
    return bool(sig) and hmac.compare_digest(sig,hmac.new(key,canonical(manifest),hashlib.sha256).hexdigest())
def sha256_hex(data: bytes) -> str: return hashlib.sha256(data).hexdigest()
def check_update(manifest, key, current_version, floor, image_bytes, recovery=False):
    """Return (ok, reason). Versions are int tuples."""
    if not verify_manifest(manifest,key): return False,"bad signature"
    if sha256_hex(image_bytes)!=manifest.get("slot_image_sha256"): return False,"image hash mismatch"
    v=tuple(manifest["version"])
    if v<=tuple(current_version) and not recovery: return False,"not newer than current"
    if v<tuple(floor) and not recovery: return False,"below anti-rollback floor"
    return True,"ok"
