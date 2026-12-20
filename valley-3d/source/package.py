"""Inspect, inventory, hash, package, and verify the delivered files."""
import hashlib
import json
from pathlib import Path
import struct
from zipfile import ZipFile, ZIP_DEFLATED

DIST=Path(__file__).resolve().parents[1]
ZIP=DIST.with_suffix(".zip")
UTF8={"encoding":"utf-8"}


def model(path):
    data=path.read_bytes()
    if path.suffix==".glb":
        magic,version,size=struct.unpack_from("<4sII",data)
        assert magic==b"glTF" and version==2 and size==len(data)
        length,kind=struct.unpack_from("<I4s",data,12)
        assert kind==b"JSON"
        return json.loads(data[20:20+length]),data[28+length:]
    return json.loads(data),None


def counts(doc):
    wardrobe={"casual":{"triangles":0,"primitives":0},"business":{"triangles":0,"primitives":0}}
    per_mesh={}
    for mesh in doc["meshes"]:
        n=sum(doc["accessors"][p["indices"]]["count"]//3 for p in mesh["primitives"])
        per_mesh[mesh["name"]]=n
        for outfit in wardrobe:
            if mesh["name"].startswith(("casual__","business__")) and not mesh["name"].startswith(outfit+"__"):
                continue
            wardrobe[outfit]["triangles"]+=n
            wardrobe[outfit]["primitives"]+=len(mesh["primitives"])
    return {"wardrobe":wardrobe,"allTriangles":sum(per_mesh.values()),"meshes":per_mesh}


def png_size(blob):
    if blob[:8]==b"\x89PNG\r\n\x1a\n":
        return struct.unpack_from(">II",blob,16)
    return None


def inspect():
    doc,buffer=model(DIST/"valley-3d.glb")
    info=json.loads((DIST/"source/build-info.json").read_text(**UTF8))
    assert len(doc["skins"])==1
    skin=doc["skins"][0]
    info["rig"]=[doc["nodes"][i]["name"] for i in skin["joints"]]
    morphs=sorted({name for mesh in doc["meshes"] for name in mesh.get("extras",{}).get("targetNames",[])})
    assert set(info["morphs"])==set(morphs)
    assert set(a["name"] for a in doc["animations"])==set(a["name"] for a in info["clips"])
    info["morphs"]=morphs
    info["lods"]={}
    for i,filename in enumerate(("valley-3d.glb","valley-lod1.gltf","valley-lod2.gltf")):
        scene,_=model(DIST/filename)
        info["lods"][f"LOD{i}"]={"file":filename,**counts(scene)}
    originals=[]
    for path in sorted((DIST/"textures").glob("*.png")):
        size=png_size(path.read_bytes())
        originals.append({"file":"textures/"+path.name,"resolution":size,
             "colorSpace":"sRGB" if path.stem.endswith("-base") else "linear"})
    info["authoringTextureFiles"]=originals
    info["embeddedImages"]=[]
    for index,image in enumerate(doc["images"]):
        view=doc["bufferViews"][image["bufferView"]]
        start=view.get("byteOffset",0)
        blob=memoryview(buffer)[start:start+view["byteLength"]]
        info["embeddedImages"].append({"name":image.get("name",str(index)),"bytes":len(blob),
                                       "resolution":png_size(blob)})
    info["materialSlots"]=[{
        "name":mat["name"],"alphaMode":mat.get("alphaMode","OPAQUE"),
        "doubleSided":mat.get("doubleSided",False),"textured":bool(mat.get("normalTexture")),
        "emissive":mat.get("emissiveFactor",[0,0,0])
    } for mat in doc["materials"]]
    positions=[doc["accessors"][p["attributes"]["POSITION"]]
               for mesh in doc["meshes"] for p in mesh["primitives"]]
    dims=info["dimensionsMeters"]
    dims["cropHeightWithHeadset"]=round(max(a["max"][1] for a in positions)-min(a["min"][1] for a in positions),4)
    dims["topAboveVirtualGround"]=round(max(a["max"][1] for a in positions),4)
    assert .80<dims["cropHeightWithHeadset"]<.90, "Unexpected geometry below the cropped torso"
    info["knownLimits"]=[
        "Semi-realistic game interpretation. Reference likeness and fabric fit still need a final character-art pass.",
        "Extreme pose shoulder, wrist, hair and collar clearance has residual clipping.",
        "Heart pose and other poses involving finger contact need manual matching and corrective skin shapes.",
        "Fishnet scale shifts with the source UVs. Thin alpha threads can alias at some camera distances.",
        "Shared textures remain loaded across outfit and LOD changes. No KTX2 or Basis variant supplied.",
        "CPU-only Ubuntu operation and realtime FPS were untested. Browser performance was measured on Windows SwiftShader.",
    ]
    return info


def hash_file(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream,"sha256").hexdigest()


def delivered():
    return sorted((p for p in DIST.rglob("*") if p.is_file() and "__pycache__" not in p.parts
                   and p.name not in ("manifest.json","FILE-TREE.txt",".DS_Store")),
                  key=lambda p:p.relative_to(DIST).as_posix())


def main():
    info=inspect()
    browser=json.loads((DIST/"qc/browser-report.json").read_text(**UTF8))
    validator=json.loads((DIST/"qc/khronos-validator.json").read_text(**UTF8))
    assert not any(result["issues"]["numErrors"] for result in validator.values())
    assert browser["texturesReady"] and browser["handDisplacement"]>.04 and browser["vertexDelta"]>.04
    assert browser["repeatSeekDistance"] < 1e-5
    assert not browser["browserErrors"] and all(lod["texturesReady"] for lod in browser["lods"].values())
    info["babylonEvidence"]={
        "report":"qc/browser-report.json","renderer":browser["renderer"],
        "fps":browser["desktop"]["stats"]["fps"],"testedResolution":[browser["desktop"]["width"],browser["desktop"]["height"]],
        "documentedServerCommand":browser["documentedServerCommand"],
        "lod2LowQuality":browser["lod2LowQuality"],
    }
    info["licenses"]={"sourceBase":"CC0 1.0","vendor":"Apache 2.0"}
    files=delivered()
    info["files"]={p.relative_to(DIST).as_posix():{"bytes":p.stat().st_size,"sha256":hash_file(p)} for p in files}
    info["inventoryScope"]="Every payload file is hashed. The manifest and file tree are verified for byte size, with no self-referential hash."
    manifest=DIST/"manifest.json"
    manifest.write_text(json.dumps(info,ensure_ascii=False,indent=2)+"\n",**UTF8)
    tree=DIST/"FILE-TREE.txt"
    size=0
    while True:
        entries={p.relative_to(DIST).as_posix():p.stat().st_size for p in [*files,manifest]}
        entries["FILE-TREE.txt"]=size
        inventory="Valley 3D package\nExact sizes in bytes\n\n"+"".join(f"{n:>10}  {name}\n" for name,n in sorted(entries.items()))
        tree.write_text(inventory,**UTF8)
        if tree.stat().st_size==size:
            break
        size=tree.stat().st_size
    with ZipFile(ZIP,"w",ZIP_DEFLATED,compresslevel=4) as package:
        for path in sorted([*files,manifest,tree]):
            package.write(path,path.relative_to(DIST).as_posix())
    with ZipFile(ZIP) as package:
        assert package.testzip() is None
        assert {i.filename:i.file_size for i in package.infolist()}==entries
        for filename,entry in info["files"].items():
            with package.open(filename) as stream:
                assert hashlib.file_digest(stream,"sha256").hexdigest()==entry["sha256"],filename
    print(json.dumps({"zipBytes":ZIP.stat().st_size,"archiveFiles":len(entries),"zipSha256":hash_file(ZIP),
        "glbBytes":(DIST/"valley-3d.glb").stat().st_size,"lods":{k:v["wardrobe"] for k,v in info["lods"].items()},
        "bones":len(info["rig"]),"morphs":len(info["morphs"]),"clips":len(info["clips"]),
        "materials":len(info["materialSlots"]),"images":len(info["embeddedImages"]),
        "dimensionsMeters":info["dimensionsMeters"],"fps":info["babylonEvidence"]["fps"]},indent=2))


if __name__=="__main__":
    main()
