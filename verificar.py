"""Confere a distribuição estática antes do envio ao Pages."""
import hashlib
import json
import re
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parent / "dist"
html = (root / "index.html").read_text()
worker = (root / "index.service.worker.js").read_text()
config = json.loads(re.search(r"const GODOT_CONFIG = (.*?);", html)[1])
pack = config["mainPack"]
manifest = root / (pack + ".parts.json")
if manifest.is_file():
    spec=json.loads(manifest.read_text())
    assert spec["name"]==pack
    h=hashlib.sha256();total=0
    for part in spec["parts"]:
        q=root/part["name"];ph=hashlib.sha256();n=0
        with q.open("rb") as stream:
            for block in iter(lambda:stream.read(2*1024*1024),b""):
                h.update(block);ph.update(block);n+=len(block)
        assert n==part["bytes"] and ph.hexdigest()==part["sha256"]
        total+=n
    assert total==spec["bytes"] and h.hexdigest()==spec["sha256"]
    digest=h.hexdigest()[:16];size=total
else:
    data=(root/pack).read_bytes()
    digest=hashlib.sha256(data).hexdigest()[:16];size=len(data)
if pack != f"bh-{digest}.pck" or size != config["fileSizes"][pack]:
    raise SystemExit("PCK divergente do nome ou do tamanho configurado")
if pack not in worker or len(list(root.glob("*.pck"))) != 1:
    raise SystemExit("Confira o cache e remova pacotes obsoletos")
for name in ["motor.bin", "index.js", "perfil.js", "radio.js", "apple-touch-icon.png"]:
    if not (root / name).is_file():
        raise SystemExit(f"Ausente {name}")
for path in root.rglob("*"):
    if path.is_symlink() or path.suffix.lower() in {".gd", ".tscn", ".blend", ".glb", ".zip", ".godot", ".pem"} or path.name.startswith(".env"):
        raise SystemExit(f"Arquivo indevido em dist {path}")
subprocess.run(['node', str(root.parent / 'testes/perfil_copias.cjs')], check=True)
subprocess.run(['node', str(root.parent / 'testes/preview_safari.cjs')], check=True)
print("Distribuição conferida", pack, size, "bytes")
