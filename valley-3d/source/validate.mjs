import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fromPrefix = createRequire(path.join(path.resolve(process.argv[2] ?? "."), "package.json"));
const validator = fromPrefix("gltf-validator");
const files = [
  "valley-3d.glb", "valley-3d.gltf", "valley-lod1.gltf", "valley-lod2.gltf",
];
const reports = {};
for (const name of files) {
  const input = path.join(root,name);
  const data = await readFile(input);
  const options = {
    uri:name,
    maxIssues:10000,
    externalResourceFunction: uri => readFile(path.join(path.dirname(input), decodeURIComponent(uri))),
  };
  const result = await validator.validateBytes(data,options);
  reports[name] = result;
  console.log(name,result.issues.numErrors + " errors",result.issues.numWarnings + " warnings");
  if (result.issues.numErrors) process.exitCode = 1;
}
await writeFile(path.join(root,"qc","khronos-validator.json"),JSON.stringify(reports,null,2)+"\n");
