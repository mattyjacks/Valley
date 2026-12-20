"""Shared geometry helpers. Blender coordinates are X right, -Y forward, +Z up."""
from collections import defaultdict
from math import cos, sin, pi
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

HERE = Path(__file__).resolve().parent
DIST = HERE.parent
BASE = HERE / "base"


def load_obj(path):
    xyz, uv, groups = [], [], defaultdict(list)
    group = ""
    for line in path.read_text(encoding="utf-8").splitlines():
        fields = line.split()
        if not fields:
            continue
        match fields[0]:
            case "v":
                x, y, z = map(float, fields[1:])
                xyz.append((x / 10, -z / 10, y / 10))
            case "vt":
                uv.append(tuple(map(float, fields[1:3])))
            case "g":
                group = fields[1]
            case "f":
                groups[group].append([tuple(int(v) - 1 for v in p.split("/")[:2]) for p in fields[1:]])
    return np.array(xyz), np.array(uv), groups


def delta(path, size):
    result = np.zeros((size, 3))
    for line in path.read_text().splitlines():
        if line.strip() and not line.startswith("#"):
            vertex, x, y, z = line.split()
            result[int(vertex)] = (float(x) / 10, -float(z) / 10, float(y) / 10)
    return result


class Surface:
    def __init__(self):
        self.points, self.faces, self.uvs, self.weights, self.material = [], [], [], [], []

    def quad(self, face, uv, material=0):
        self.faces.append(face)
        self.uvs.append(uv)
        self.material.append(material)

    def point(self, location, weight):
        self.points.append(tuple(location))
        self.weights.append({weight: 1} if isinstance(weight, str) else weight)
        return len(self.points) - 1

    def rings(self, rows, bone, material=0, caps=True, uv_offset=0, uv_span=1):
        width = len(rows[0])
        table = [[self.point(p, bone(p, i) if callable(bone) else bone) for p in row]
                 for i, row in enumerate(rows)]
        steps = len(rows) - 1
        for i in range(steps):
            for j in range(width):
                k = (j + 1) % width
                a, b = uv_offset + uv_span*j/width, uv_offset + uv_span*(j+1)/width
                self.quad([table[i][j], table[i][k], table[i+1][k], table[i+1][j]],
                          [(a,i/steps),(b,i/steps),(b,(i+1)/steps),(a,(i+1)/steps)], material)
        if caps:
            self.quad(table[0][::-1], [(0.5,0.01)] * width, material)
            self.quad(table[-1], [(0.5,0.99)] * width, material)

    def ellipsoid(self, center, radii, bone, material=0, sides=24, levels=14):
        x, y, z = center
        a, b, c = radii
        rows = []
        for i in range(levels + 1):
            angle = pi * (0.006 + 0.988*i/levels)
            rows.append([(x+a*sin(angle)*cos(j*2*pi/sides),
                          y+b*sin(angle)*sin(j*2*pi/sides), z-c*cos(angle))
                         for j in range(sides)])
        self.rings(rows, bone, material)

    def tube(self, path, radii, bone, material=0, sides=8, axis=(0, 1, 0),
             uv_offset=0, uv_span=1):
        points = [Vector(x) for x in path]
        rows = []
        for i, point in enumerate(points):
            along = (points[min(i+1,len(points)-1)]-points[max(i-1,0)]).normalized()
            side = Vector(axis).cross(along)
            if side.length < 0.01:
                side = Vector((1, 0, 0)).cross(along)
            side.normalize()
            normal = along.cross(side).normalized()
            radius = radii[i] if isinstance(radii, list) else radii
            a, b = radius if isinstance(radius, tuple) else (radius, radius)
            rows.append([point + a*cos(j*2*pi/sides)*side + b*sin(j*2*pi/sides)*normal
                         for j in range(sides)])
        self.rings(rows, bone, material, uv_offset=uv_offset, uv_span=uv_span)

    def build(self, name, materials, collection, rig=None):
        data = bpy.data.meshes.new(name)
        faces, uvs, slots = [], [], []
        for f, tex, slot in zip(self.faces, self.uvs, self.material):
            if len(f) <= 4:
                faces.append(f)
                uvs.append(tex)
                slots.append(slot)
                continue
            for triangle in tessellate_polygon([[Vector(self.points[i]) for i in f]]):
                faces.append([f[j] for j in triangle])
                uvs.append([tex[j] for j in triangle])
                slots.append(slot)
        data.from_pydata(self.points, [], faces)
        data.update()
        obj = bpy.data.objects.new(name, data)
        collection.objects.link(obj)
        for material in materials:
            data.materials.append(material)
        uv = data.uv_layers.new(name="UVMap")
        for face, coordinates, slot in zip(data.polygons, uvs, slots):
            face.use_smooth = True
            face.material_index = slot
            for index, coordinate in zip(face.loop_indices, coordinates):
                uv.data[index].uv = coordinate
        if rig:
            groups = {}
            for index, influences in enumerate(self.weights):
                top = sorted(influences.items(), key=lambda pair: -pair[1])[:4]
                total = sum(weight for _, weight in top)
                for bone, weight in top:
                    if bone not in groups:
                        groups[bone] = obj.vertex_groups.new(name=bone)
                    groups[bone].add([index], weight / total, "REPLACE")
            obj.parent = rig
            modifier = obj.modifiers.new("Valley skin", "ARMATURE")
            modifier.object = rig
        return obj


def catmull(points, steps):
    points = np.array(points)
    u = np.linspace(0, len(points)-1, steps)
    result = []
    for t in u:
        i = min(int(t), len(points)-2)
        a, b, c, d = points[max(i-1,0)], points[i], points[i+1], points[min(i+2,len(points)-1)]
        x = t-i
        result.append(0.5*(2*b+(-a+c)*x+(2*a-5*b+4*c-d)*x*x+(-a+3*b-3*c+d)*x*x*x))
    return result


def polygon_normals(verts, faces):
    normals = np.zeros_like(verts)
    for f in faces:
        idx = [i for i, _ in f]
        p = verts[idx]
        n = np.cross(p, np.roll(p, -1, axis=0)).sum(axis=0)
        normals[idx] += n
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)
    return normals
