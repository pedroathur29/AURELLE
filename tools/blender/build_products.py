"""
Builds the four AURELLE packages for the web story and exports one GLB.

    blender -b --python tools/blender/build_products.py

Profiles were measured from the approved product photographs (img/): every
package is 1 unit tall here, the scene rescales them by their real relative
heights. Labels come from tools/blender/labels/ (drawn in the site's own
Montserrat). Ambient occlusion is baked into vertex colours with Cycles, so
the browser gets soft contact shading without extra lights or textures.

Front of every package faces -Y in Blender (+Z in glTF/three.js).
"""

import math
import os

import bmesh
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
LABELS = os.path.join(HERE, "labels")
OUT = os.path.join(ROOT, "src", "assets", "products", "aurelle-products.glb")
SEG = 64


# ---------------------------------------------------------------- helpers

def srgb(hex_color, alpha=1.0):
    h = hex_color.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, alpha)


def fillet(cx, cz, r, a0, a1, steps=5):
    """Points on an arc around (cx, cz), angles in degrees (0 = +r, 90 = +z)."""
    pts = []
    for i in range(steps + 1):
        a = math.radians(a0 + (a1 - a0) * i / steps)
        pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def material(name, color, rough, metal=0.0, alpha=1.0, coat=0.0, image=None, rough_map=None, coat_rough=0.12, cull=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = srgb(color)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Alpha"].default_value = alpha
    if coat:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if image:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(os.path.join(LABELS, image))
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if rough_map:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(os.path.join(LABELS, rough_map))
        tex.image.colorspace_settings.name = "Non-Color"
        sep = nodes.new("ShaderNodeSeparateColor")
        links.new(tex.outputs["Color"], sep.inputs["Color"])
        links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    m.use_backface_culling = cull
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    m["ao"] = alpha >= 1  # glass and liquid stay clear of baked shading
    return m


def finish(obj, mat, parent, recalc=False):
    obj.data.materials.append(mat)
    obj.parent = parent
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    for p in obj.data.polygons:
        p.use_smooth = True
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    obj.select_set(False)
    return obj


def lathe(name, profile, mat, parent, a0=-math.pi, a1=math.pi, u_scale=1.0, v_of=None, seg=SEG):
    """Revolve (r, z) points about Z. u follows the angle (0.5 = front),
    v follows the length along the profile unless v_of(z) is given."""
    lengths = [0.0]
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        lengths.append(lengths[-1] + math.hypot(r1 - r0, z1 - z0))
    total = lengths[-1] or 1
    verts, faces, uvs = [], [], []
    cols = seg + 1
    for i in range(cols):
        a = a0 + (a1 - a0) * i / seg
        for r, z in profile:
            verts.append((r * math.sin(a), -r * math.cos(a), z))
    rows = len(profile)
    for i in range(seg):
        for j in range(rows - 1):
            a, b = i * rows + j, (i + 1) * rows + j
            faces.append((a, b, b + 1, a + 1))
            u0, u1 = i / seg * u_scale, (i + 1) / seg * u_scale
            v = (lambda k: v_of(profile[k][1])) if v_of else (lambda k: lengths[k] / total)
            uvs.append(((u0, v(j)), (u1, v(j)), (u1, v(j + 1)), (u0, v(j + 1))))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    layer = me.uv_layers.new(name="UVMap")
    for poly, quad in zip(me.polygons, uvs):
        for li, uv in zip(poly.loop_indices, quad):
            layer.data[li].uv = uv
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return finish(obj, mat, parent)


def band(name, r, z0, z1, arc, mat, parent):
    """A label: a strip of cylinder wrapped round the front."""
    return lathe(name, [(r, z0), (r, z1)], mat, parent, -arc / 2, arc / 2, v_of=lambda z: (z - z0) / (z1 - z0), seg=28)


def root(name, x):
    empty = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(empty)
    empty.location.x = x
    return empty


# ---------------------------------------------------------------- scene

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Satin champagne metal: the photographed collars are smooth, not mirror.
gold = material("gold", "#e4d6c3", 0.32, metal=1.0)
gold_brushed = material("gold_brushed", "#e4d6c3", 0.3, metal=1.0, rough_map="brushed.png")
gold_inset = material("gold_inset", "#f1e5d2", 0.16, metal=1.0)


def frosted(name, color, alpha, rough=0.42):
    """Frosted glass: a solid shell (outer and inner wall, thick base) drawn
    with back faces culled, so walls and base read as glass thickness."""
    return material(name, color, rough, alpha=alpha, coat=0.7, coat_rough=0.08, cull=True)


def clear_glass(name, alpha=0.24):
    return material(name, "#f7f3ee", 0.06, alpha=alpha, coat=1.0, coat_rough=0.02, cull=True)


def shell(outer, inner):
    """A closed glass wall: up the outside, over the lip, down the inside."""
    return outer + inner


def sweep(name, path, sizes, mat, parent, ring=20, n=3.0):
    """A rounded bar along a path running in -x: cross-section is a
    superellipse in (y, z) with half sizes (w, h) per path point; ends capped."""
    verts, faces = [], []
    for (x, y, z), (w, h) in zip(path, sizes):
        for i in range(ring):
            t = 2 * math.pi * i / ring
            st, ct = math.sin(t), math.cos(t)
            verts.append((x, y + w * math.copysign(abs(ct) ** (2 / n), ct), z + h * math.copysign(abs(st) ** (2 / n), st)))
    rows = len(path)
    for j in range(rows - 1):
        for i in range(ring):
            a, b = j * ring + i, j * ring + (i + 1) % ring
            faces.append((a, a + ring, b + ring, b))
    for end, k in ((0, 0), (rows - 1, 1)):
        c = len(verts)
        verts.append(path[end])
        for i in range(ring):
            a, b = end * ring + i, end * ring + (i + 1) % ring
            faces.append((c, b, a) if k == 0 else (c, a, b))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.uv_layers.new(name="UVMap")
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return finish(obj, mat, parent, recalc=True)


def patch(name, r, outline, mat, parent):
    """A flat convex shape (x, z) laid onto a cylinder of radius r at the front."""
    cx = sum(x for x, _ in outline) / len(outline)
    cz = sum(z for _, z in outline) / len(outline)
    pts = [(cx, cz)] + outline
    verts = [(r * math.sin(x / r), -r * math.cos(x / r), z) for x, z in pts]
    faces = [(0, i % len(outline) + 1, i) for i in range(1, len(outline) + 1)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.uv_layers.new(name="UVMap")
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return finish(obj, mat, parent)


# Proportions below are measured from the approved photographs (img/),
# every package normalised to a height of 1.

# ---- Gel de Limpeza: straight frosted bottle, paper label, gold pump ----
p = root("gel", 0.0)
outer = [(0.0, 0.0), (0.141, 0.0)] + fillet(0.141, 0.014, 0.014, -90, 0)[1:]
outer += fillet(0.125, 0.694, 0.03, 0, 90) + [(0.064, 0.724), (0.062, 0.728), (0.062, 0.748)]
inner = [(0.051, 0.748), (0.051, 0.712), (0.118, 0.712)] + fillet(0.118, 0.69, 0.022, 90, 0)[1:]
inner += [(0.14, 0.06)] + fillet(0.12, 0.06, 0.02, 0, -90)[1:] + [(0.0, 0.04)]
lathe("gel_glass", shell(outer, inner), frosted("gel_glass", "#dcd4c7", 0.36, rough=0.36), p)
liquid = material("gel_liquid", "#eee9df", 0.3, alpha=0.34)
lathe("gel_liquid", [(0.0, 0.042), (0.12, 0.042)] + fillet(0.12, 0.062, 0.02, -90, 0)[1:] + [(0.139, 0.6), (0.0, 0.6)], liquid, p)
lathe("gel_tube_inner", [(0.0, 0.045), (0.0055, 0.045), (0.0055, 0.75), (0.0, 0.75)], clear_glass("gel_dip", 0.32), p, seg=12)
band("gel_label", 0.1556, 0.162, 0.564, 1.585, material("gel_paper", "#f6f3ec", 0.82, image="gel.png"), p)
collar = [(0.0, 0.722), (0.088, 0.722)] + fillet(0.088, 0.728, 0.006, -90, 0)[1:]
collar += [(0.094, 0.741), (0.0918, 0.744), (0.0918, 0.748), (0.094, 0.751)]  # crimp groove
collar += fillet(0.083, 0.853, 0.011, 0, 90) + [(0.052, 0.864), (0.0, 0.864)]
lathe("gel_collar", collar, gold, p)
head = [(0.0, 0.858), (0.046, 0.858)] + fillet(0.046, 0.864, 0.006, -90, 0)[1:]
head += fillet(0.04, 0.973, 0.012, 0, 90) + [(0.0, 0.985)]
lathe("gel_head", head, gold, p, seg=40)
spout_x = [0.0, -0.04, -0.07, -0.1, -0.13, -0.16, -0.185, -0.205, -0.218]
spout_top = [0.985, 0.986, 0.988, 0.989, 0.989, 0.987, 0.983, 0.978, 0.973]
spout_h = [0.021, 0.021, 0.0205, 0.0195, 0.0185, 0.0175, 0.017, 0.0168, 0.017]
spout_w = [0.028, 0.027, 0.025, 0.023, 0.022, 0.021, 0.0205, 0.0205, 0.021]
sweep("gel_nozzle", [(x, 0.0, t - h) for x, t, h in zip(spout_x, spout_top, spout_h)],
      list(zip(spout_w, spout_h)), gold, p)
lathe("gel_nozzle_tip", [(0.0, 0.0), (0.008, 0.0), (0.008, 0.004), (0.0, 0.004)],
      material("gel_tip", "#3a3129", 0.6), p, seg=12).rotation_euler = (0, math.radians(-90), 0)
bpy.data.objects["gel_nozzle_tip"].location = (-0.2195, 0.0, spout_top[-1] - spout_h[-1])

# ---- Sérum: Boston round, taupe label, gold collar, glass pipette -------
p = root("serum", 1.5)
shoulder = [(0.068 + 0.094 * math.cos(math.radians(a)), 0.555 + 0.101 * math.sin(math.radians(a))) for a in range(0, 91, 10)]
outer = [(0.0, 0.0), (0.146, 0.0)] + fillet(0.146, 0.016, 0.016, -90, 0)[1:] + shoulder + [(0.064, 0.66), (0.064, 0.682)]
ishoulder = [(0.056 + 0.093 * math.cos(math.radians(a)), 0.55 + 0.09 * math.sin(math.radians(a))) for a in range(90, -1, -10)]
inner = [(0.054, 0.682), (0.054, 0.64)] + ishoulder + [(0.149, 0.075)] + fillet(0.129, 0.075, 0.02, 0, -90)[1:] + [(0.0, 0.055)]
lathe("serum_glass", shell(outer, inner), frosted("serum_glass", "#e9ddd3", 0.32, rough=0.4), p)
liquid = material("serum_liquid", "#efc4ac", 0.3, alpha=0.88)
lshoulder = [(0.054 + 0.092 * math.cos(math.radians(a)), 0.548 + 0.087 * math.sin(math.radians(a))) for a in (0, 15, 30, 42)]
lathe("serum_liquid", [(0.0, 0.057), (0.127, 0.057)] + fillet(0.127, 0.077, 0.02, -90, 0)[1:] + lshoulder + [(0.0, lshoulder[-1][1])], liquid, p)
lathe("serum_rod_inner", [(0.0, 0.2), (0.004, 0.2), (0.008, 0.23), (0.008, 0.84), (0.0, 0.84)], clear_glass("serum_rod", 0.3), p, seg=12)
band("serum_label", 0.1636, 0.12, 0.497, 2.6, material("serum_paper", "#a69482", 0.78, image="serum.png"), p)
collar = [(0.0, 0.652), (0.089, 0.652), (0.093, 0.655), (0.093, 0.667), (0.0955, 0.669), (0.097, 0.672)]  # seam step
collar += fillet(0.084, 0.828, 0.013, 0, 90) + [(0.05, 0.841), (0.0, 0.841)]
lathe("serum_collar", collar, gold, p)
bulb = [(0.0, 0.836), (0.051, 0.836)] + fillet(0.048, 0.848, 0.003, -60, 90)[1:]
bulb += [(0.044, 0.858), (0.046, 0.88), (0.049, 0.91), (0.049, 0.955)]
bulb += fillet(0.0, 0.955, 0.049, 0, 75)[1:] + [(0.012, 0.995), (0.007, 1.0), (0.0, 1.0)]
lathe("serum_pipette", bulb, clear_glass("serum_bulb", 0.34), p, seg=36)

# ---- Hidratante: frosted cream jar, printed wordmark, brushed lid -------
p = root("hidratante", 3.0)
# The photograph shows the thick glass foot below the cream: its own glossier,
# cooler material.
foot = [(0.0, 0.0), (0.44, 0.0)] + fillet(0.44, 0.058, 0.058, -90, 0)[1:] + [(0.498, 0.098)]
lathe("hidratante_foot", foot, material("hidratante_foot", "#dcd8cb", 0.16, coat=1.0, coat_rough=0.04), p)
jar = [(0.498, 0.098), (0.4965, 0.103), (0.498, 0.108), (0.498, 0.662)] + fillet(0.49, 0.662, 0.008, 0, 90)[1:] + [(0.478, 0.672), (0.474, 0.7), (0.0, 0.7)]
lathe("hidratante_jar", jar, material("hidratante_glass", "#f2ebde", 0.42, coat=0.5, coat_rough=0.25,
      image="hidratante.png", rough_map="matte.png"), p, v_of=lambda z: min(1.0, z / 0.66))
lid = [(0.0, 0.69), (0.497, 0.69), (0.504, 0.694), (0.507, 0.702)]
lid += fillet(0.487, 0.98, 0.02, 0, 90)
# A fine groove inside the rim and a slight crown, so the top catches light.
lid += [(0.452, 1.0), (0.447, 0.996), (0.436, 0.996), (0.431, 1.0), (0.3, 1.004), (0.15, 1.0065), (0.0, 1.0072)]
lathe("hidratante_lid", lid, gold_brushed, p, u_scale=10.0, seg=64)

# ---- Protetor: soft tube standing on its gold flip cap -------------------
p = root("protetor", 4.5)
cap = [(0.0, 0.0), (0.104, 0.0)] + fillet(0.104, 0.01, 0.01, -90, 0)[1:]
cap += [(0.114, 0.085), (0.112, 0.088), (0.11, 0.089), (0.11, 0.092)]  # lid seam
cap += fillet(0.1, 0.092, 0.01, 0, 90) + [(0.0, 0.102)]
lathe("protetor_cap", cap, gold, p)
hw = 0.034
d_shape = [(-hw, 0.08), (hw, 0.08), (hw, 0.052)]
d_shape += [(hw * math.cos(math.radians(a)), 0.052 + hw * 0.8 * math.sin(math.radians(a))) for a in range(-15, -180, -15)]
d_shape += [(-hw, 0.052)]
patch("protetor_notch", 0.1146, d_shape, gold_inset, p)

tube_mat = material("protetor_tube", "#ece6dc", 0.5, coat=0.25, coat_rough=0.3, image="protetor.png", rough_map="matte.png")
z0, z1, w_max, rows = 0.1, 0.966, 0.183, 30
verts, faces = [], []
for j in range(rows + 1):
    z = z0 + (z1 - z0) * j / rows
    if z < 0.13:  # rolled shoulder into the cap
        t = (z - z0) / 0.03
        w = d = 0.099 + 0.013 * math.sin(t * math.pi / 2)
        n = 2.0
    else:
        s = (z - 0.13) / (z1 - 0.13)
        w = 0.112 + (w_max - 0.112) * s ** 0.9
        d = 0.112 * (1 - s) ** 1.2 + 0.0105 * s
        n = 2.0 + 1.6 * s
    for i in range(SEG + 1):
        t = -math.pi + 2 * math.pi * i / SEG
        st, ct = math.sin(t), math.cos(t)
        verts.append((w * math.copysign(abs(st) ** (2 / n), st), -d * math.copysign(abs(ct) ** (2 / n), ct), z))
for j in range(rows):
    for i in range(SEG):
        a, b = j * (SEG + 1) + i, j * (SEG + 1) + i + 1
        faces.append((a, b, b + SEG + 1, a + SEG + 1))


def tube_uv(v):
    x, y, z = v
    u = 0.25 + 0.25 * x / w_max if y <= 0 else 0.75 - 0.25 * x / w_max
    return (u, (z - z0) / (z1 - z0))


me = bpy.data.meshes.new("protetor_tube")
me.from_pydata(verts, [], faces)
layer = me.uv_layers.new(name="UVMap")
for poly in me.polygons:
    for li, vi in zip(poly.loop_indices, poly.vertices):
        layer.data[li].uv = tube_uv(verts[vi])
tube = bpy.data.objects.new("protetor_tube", me)
bpy.context.collection.objects.link(tube)
finish(tube, tube_mat, p)

# Sealed crimp: a flat band with fine vertical ribs pressed into both faces.
cw, cz0, cz1, ribs = w_max + 0.003, z1 - 0.004, 1.0, 46
xs = [-cw + 2 * cw * k / (ribs * 4) for k in range(ribs * 4 + 1)]


def rib(x):
    return 0.0108 + 0.0016 * abs(math.sin(math.pi * ribs * (x + cw) / (2 * cw)))


section = [(x, -rib(x)) for x in xs] + [(cw + 0.004 * math.cos(math.radians(a)), 0.011 * math.sin(math.radians(a))) for a in range(-60, 61, 30)]
section += [(x, rib(x)) for x in reversed(xs)] + [(-cw - 0.004 * math.cos(math.radians(a)), -0.011 * math.sin(math.radians(a))) for a in range(-60, 61, 30)]
levels = [(cz0, 0.92), (cz0 + 0.003, 1.0), (cz1 - 0.003, 1.0), (cz1, 0.6)]
verts, faces, ns = [], [], len(section)
for z, k in levels:
    verts += [(x, y * k, z) for x, y in section]
for j in range(len(levels) - 1):
    for i in range(ns):
        a, b = j * ns + i, j * ns + (i + 1) % ns
        faces.append((a, b, b + ns, a + ns))
top = (len(levels) - 1) * ns
half = len(xs)
for i in range(half - 1):  # close the top between matching front and back points
    f0, f1 = top + i, top + i + 1
    b0, b1 = top + ns - 1 - i - 5, top + ns - 2 - i - 5
    faces.append((f0, f1, b1, b0))
faces.append(tuple(top + k for k in range(half - 1, half + 6)))  # rounded ends
faces.append(tuple(top + k for k in list(range(2 * half + 4, ns)) + [0]))
me = bpy.data.meshes.new("protetor_crimp")
me.from_pydata(verts, [], faces)
me.uv_layers.new(name="UVMap")
crimp = bpy.data.objects.new("protetor_crimp", me)
bpy.context.collection.objects.link(crimp)
finish(crimp, material("protetor_crimp", "#ebe4d8", 0.55, rough_map="matte.png"), p, recalc=True)

# ---------------------------------------------------------------- AO bake

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 48
world = bpy.data.worlds.new("w")
scene.world = world
world.light_settings.distance = 0.12

# Only opaque parts carry baked shading; glass and liquid get no colour data.
meshes = [o for o in scene.objects if o.type == "MESH" and o.data.materials[0].get("ao")]
for o in meshes:
    attr = o.data.color_attributes.new("AO", "BYTE_COLOR", "POINT")
    o.data.color_attributes.active_color = attr
    o.data.color_attributes.render_color_index = o.data.color_attributes.active_color_index

for o in meshes:
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")

# Soften: AO darkens creases, never the whole object.
for o in meshes:
    attr = o.data.color_attributes["AO"]
    for c in attr.data:
        k = 1 - (1 - c.color[0]) * 0.65
        c.color = (k, k, k, 1.0)

# ---------------------------------------------------------------- export

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_image_format="WEBP",
    export_image_quality=92,
    export_vertex_color="ACTIVE",
    export_apply=True,
    export_yup=True,
    # Draco: the page loads three.js's own decoder from public/draco/.
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=7,
    export_draco_position_quantization=14,
    export_draco_normal_quantization=10,
    export_draco_texcoord_quantization=12,
    export_draco_color_quantization=8,
)
print("EXPORTED", OUT, os.path.getsize(OUT))
