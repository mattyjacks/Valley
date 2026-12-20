BASELINE={"kernel.kptr_restrict":"2","kernel.dmesg_restrict":"1","kernel.yama.ptrace_scope":"1",
 "kernel.unprivileged_bpf_disabled":"1","kernel.randomize_va_space":"2",
 "net.ipv4.conf.all.rp_filter":"1","net.ipv4.conf.all.accept_redirects":"0",
 "net.ipv6.conf.all.accept_redirects":"0","fs.protected_hardlinks":"1","fs.protected_symlinks":"1"}
def parse_sysctl(text):
    out={}
    for line in text.splitlines():
        line=line.strip()
        if line and not line.startswith("#") and "=" in line:
            k,v=line.split("=",1); out[k.strip()]=v.strip()
    return out
def audit(text, baseline=BASELINE):
    cfg=parse_sysctl(text)
    return {k:{"expected":v,"actual":cfg.get(k)} for k,v in baseline.items() if cfg.get(k)!=v}
