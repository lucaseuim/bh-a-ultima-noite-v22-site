from pathlib import Path
import sys
sys.path.insert(0,'qa')
from packlib import read,pack
import json,hashlib,zipfile
zipfile.ZipFile(".github/qa-jato-iphone/payload.zip").extractall("qa")
from packlib import read,pack
_,q,v=read(".github/qa-jato-iphone/visual.pck")
assert set(q)=={"qa_visual.gdc","qa_visual.gd.remap",".godot/global_script_class_cache.cfg",".godot/uid_cache.bin","project.binary"}
for p in ["antes.pck","depois.pck"]:
 h,b,v0=read(p)
 assert v==v0
 for k in ["qa_visual.gdc","qa_visual.gd.remap"]:
  assert k not in b and k in q
  b[k]=q[k]
 pack(h,b,"qa-"+p)
