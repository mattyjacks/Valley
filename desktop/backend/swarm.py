"""Valley Forever swarm registry. matt-pc node zero now, Ubuntu laptops later.
Stdlib only. Localhost/Tailscale only. Join tokens: hashed at rest, single use,
never logged or sent in chat. Jobs route by capability, least loaded, fallback matt-pc.
"""
import hashlib, hmac, json, os, secrets, time
GPU_KINDS={"gemma","hermes","qwen-vl","qwen-tts","wan","ace-step","comfyui"}
CPU_KINDS={"embed","rerank","qdrant","searxng","crawl4ai","docling","whisper-cpu","ffmpeg","kokoro-batch","llm-small","backup","search"}
LOCAL_ONLY={"kokoro-live","voice-loop"}
NODE_ZERO={"id":"matt-pc","name":"matt-pc","role":"node-zero","os":"windows","address":"127.0.0.1","cpu_cores":12,"ram_gb":16,"gpu":"RTX 3060 12GB","services":sorted(GPU_KINDS|CPU_KINDS),"load":0.0,"last_heartbeat":None,"healthy":True}
def _hash(t): return hashlib.sha256(t.encode()).hexdigest()
class Swarm:
    def __init__(self, nodes=None, heartbeat_ttl=45):
        self.nodes={"matt-pc":dict(NODE_ZERO)}
        for n in nodes or []:
            if n["id"]!="matt-pc": self.nodes[n["id"]]=dict(n)
        self.ttl=heartbeat_ttl; self._join={}  # hash -> expiry
    @classmethod
    def load(cls,path):
        if os.path.exists(path):
            d=json.load(open(path)); return cls(d.get("nodes",[]))
        return cls()
    def save(self,path):
        json.dump({"nodes":list(self.nodes.values())},open(path,"w"),indent=2)
    def make_join_token(self,ttl=900,now=None):
        now=time.time() if now is None else now; tok=secrets.token_urlsafe(32)
        self._join[_hash(tok)]=now+ttl; return tok  # show once on matt-pc screen only
    def register(self,token,node,now=None):
        now=time.time() if now is None else now; h=_hash(token or "")
        exp=self._join.pop(h,None)
        if not exp or exp<now: raise PermissionError("invalid or expired join token")
        addr=node.get("address","")
        if not (addr.startswith("100.") or addr in ("127.0.0.1","localhost")):
            raise ValueError("worker address must be Tailscale 100.x or localhost")
        n=dict(node); n.update(role="worker",healthy=True,last_heartbeat=now,load=float(node.get("load",0)))
        self.nodes[n["id"]]=n; return n
    def heartbeat(self,node_id,load=None,now=None):
        now=time.time() if now is None else now; n=self.nodes[node_id]
        n["last_heartbeat"]=now; n["healthy"]=True
        if load is not None: n["load"]=float(load)
        return n
    def alive(self,n,now=None):
        now=time.time() if now is None else now
        if n["id"]=="matt-pc": return True
        return bool(n.get("healthy")) and n.get("last_heartbeat") is not None and now-n["last_heartbeat"]<=self.ttl
    def candidates(self,kind,now=None):
        return [n for n in self.nodes.values() if self.alive(n,now) and kind in n.get("services",[])]
    def route(self,kind,now=None):
        """Return node id. GPU/local-only always matt-pc. CPU: least-loaded worker, else matt-pc."""
        if kind in GPU_KINDS or kind in LOCAL_ONLY: return "matt-pc"
        workers=[n for n in self.candidates(kind,now) if n["id"]!="matt-pc"]
        if not workers: return "matt-pc"
        return min(workers,key=lambda n:(n.get("load",0),n["id"]))["id"]
    def submit(self,kind,run,now=None):
        """run(node_id)->result. One fallback to matt-pc on worker failure."""
        target=self.route(kind,now)
        try: return (target,run(target))
        except Exception:
            if target=="matt-pc": raise
            self.nodes[target]["healthy"]=False
            return ("matt-pc-fallback",run("matt-pc"))
    def status(self,now=None):
        return {"node_zero":"matt-pc","nodes":[{**n,"alive":self.alive(n,now)} for n in self.nodes.values()],
                "workers_alive":sum(1 for n in self.nodes.values() if n["id"]!="matt-pc" and self.alive(n,now))}
