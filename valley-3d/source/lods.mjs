// Run with a Node.js prefix containing the pinned dependencies in README.md.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const source = path.dirname(fileURLToPath(import.meta.url));
const project = path.dirname(source);
const dependencyRoot = path.resolve(process.argv[2] ?? ".");
const dependencies = createRequire(path.join(dependencyRoot, "package.json"));
const { NodeIO } = dependencies("@gltf-transform/core");
const { simplifyPrimitive, prune } = dependencies("@gltf-transform/functions");
const { MeshoptSimplifier } = dependencies("meshoptimizer");
await MeshoptSimplifier.ready;

const io = new NodeIO();
const hero = path.join(project, "valley-3d.gltf");
const doc = JSON.parse(await readFile(hero, "utf8"));
// Skinned mesh node transforms are ignored by glTF. Lift their identity nodes
// out of the identity armature container without touching the joint hierarchy.
function rootSkins(json) {
  const moved = new Set();
  for (const scene of json.scenes) {
    for (const root of [...scene.nodes]) {
      const node = json.nodes[root];
      if (node.name !== "Valley Rig" || node.matrix || node.rotation || node.scale || node.translation) {
        continue;
      }
      const meshNodes = node.children.filter(index => json.nodes[index].skin !== undefined);
      scene.nodes.push(...meshNodes);
      for (const index of meshNodes) moved.add(index);
      node.children = node.children.filter(index => !moved.has(index));
    }
  }
}
rootSkins(doc);
await writeFile(hero, JSON.stringify(doc));

const glbPath = path.join(project, "valley-3d.glb");
const original = await readFile(glbPath);
const jsonLength = original.readUInt32LE(12);
const glbDoc = JSON.parse(original.subarray(20, 20 + jsonLength));
rootSkins(glbDoc);
const payload = Buffer.from(JSON.stringify(glbDoc));
const aligned = Buffer.alloc((payload.length + 3) & ~3, 0x20);
payload.copy(aligned);
const prefix = Buffer.from(original.subarray(0, 20));
prefix.writeUInt32LE(aligned.length, 12);
prefix.writeUInt32LE(original.length + aligned.length - jsonLength, 8);
await writeFile(glbPath, Buffer.concat([prefix, aligned, original.subarray(20 + jsonLength)]));

const profiles = [
  { id: 1, anatomy: .54, hair: .24, cloth: .28, hardware: .28, detail: .29, error: .06 },
  { id: 2, anatomy: .23, hair: .10, cloth: .115, hardware: .13, detail: .15, error: .13 },
];
const outDir = path.join(project,"lod");
await mkdir(outDir,{recursive:true});
for (const lod of profiles) {
  const document = await io.read(hero);
  for (const mesh of document.getRoot().listMeshes()) {
    const name = mesh.getName();
    let ratio = lod.detail;
    if (name.startsWith("Skin")) ratio = lod.anatomy;
    else if (name.startsWith("Hair")) ratio = lod.hair;
    else if (/Tank|Shorts|Fishnet|Jacket/.test(name)) ratio = lod.cloth;
    else if (/Headset|Collar/.test(name)) ratio = lod.hardware;
    for (const primitive of mesh.listPrimitives()) {
      if (primitive.getIndices().getCount() < 190) continue;
      simplifyPrimitive(primitive,{simplifier: MeshoptSimplifier, ratio, error: lod.error});
    }
  }
  await document.transform(prune({keepAttributes:true, keepLeaves:true}));
  for (const texture of document.getRoot().listTextures()) {
    const uri = texture.getURI();
    if (!uri.startsWith("textures/")) throw new Error("Unexpected image URI " + uri);
    // The glTF descriptors sit at the project root, sharing the hero PNG URLs.
    // Babylon rejects parent-relative `..` paths in glTF resource URIs.
    texture.setURI(uri);
  }
  const name = "valley-lod" + lod.id;
  for (const buffer of document.getRoot().listBuffers()) buffer.setURI("lod/" + name + ".bin");
  const exportData = await io.writeJSON(document,{basename:name,format:"GLTF"});
  for (const [uri, bytes] of Object.entries(exportData.resources)) {
    if (uri.endsWith(".bin")) await writeFile(path.join(project,uri),bytes);
  }
  await writeFile(path.join(project,name+".gltf"),JSON.stringify(exportData.json));
  const counts = { casual: 0, business: 0 };
  for (const mesh of document.getRoot().listMeshes()) {
    const triangles = mesh.listPrimitives().reduce((sum,p)=>sum+p.getIndices().getCount()/3,0);
    if (!mesh.getName().startsWith("business__")) counts.casual += triangles;
    if (!mesh.getName().startsWith("casual__")) counts.business += triangles;
  }
  console.log(name,counts);
}
