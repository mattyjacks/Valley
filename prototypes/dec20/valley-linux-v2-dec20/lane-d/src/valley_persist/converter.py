from dataclasses import dataclass
MIN_BYTES=32*1024**3
@dataclass
class Disk:
    path:str; model:str; serial:str; size_bytes:int
    removable:bool=False; mounted:bool=False; is_system:bool=False; smart_ok:bool=True
def evaluate_target(disk: Disk, *, mode="erase", backup_attested=False, typed_confirmation="",
                    installer_path=None, on_ac=True, battery_pct=100):
    """Return list of blocking reasons; empty = safe to proceed. Pure logic, no I/O."""
    r=[]
    if disk.is_system and mode=="erase": r.append("target is the system disk")
    if disk.mounted: r.append("target is mounted")
    if disk.size_bytes<MIN_BYTES: r.append("disk too small (<32 GiB)")
    if installer_path and installer_path==disk.path: r.append("target contains the installer")
    if mode=="usb" and not disk.removable: r.append("USB mode requires a removable disk")
    if not backup_attested: r.append("backup not attested")
    if typed_confirmation.strip()!=disk.serial[-6:]: r.append("typed confirmation does not match disk serial suffix")
    if not on_ac and battery_pct<50: r.append("battery too low and not on AC power")
    if not disk.smart_ok: r.append("SMART reports failing disk")
    return r
