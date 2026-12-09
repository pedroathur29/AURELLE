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
# The protector's finger notch: a matte recess in the cap, not a mirror.
gold_inset = material("gold_inset", "#c8b08a", 0.55, metal=0.3)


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
    # Rings shrinking to the middle: a single fan would cut across the curve
    # of the cylinder and sink under it.
    steps = (1.0, 0.75, 0.5, 0.25)
    n = len(outline)
    pts = [(cx, cz)] + [(cx + (x - cx) * k, cz + (z - cz) * k) for k in steps for x, z in outline]
    verts = [(r * math.sin(x / r), -r * math.cos(x / r), z) for x, z in pts]
    faces = []
    for k in range(len(steps)):
        for i in range(n):
            a, b = 1 + k * n + i, 1 + k * n + (i + 1) % n
            inner_a, inner_b = (a + n, b + n) if k < len(steps) - 1 else (0, 0)
            faces.append((inner_a, inner_b, b, a) if k < len(steps) - 1 else (0, b, a))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.uv_layers.new(name="UVMap")
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return finish(obj, mat, parent)


# Proportions below are measured from the approved photographs (img/),
# every package normalised to a height of 1.

# ---- Gel de Limpeza: thick clear glass, paper label, satin champagne pump ----
# Measured on the photograph: 817 px tall, axis at x = 385, base at y = 1130.
p = root("gel", 0.0)
R, WALL, FLOOR = 0.156, 0.014, 0.07

# The glass as two real surfaces, so the wall and the heavy base have a
# thickness: outside (base, wall, tight shoulder, short neck under the collar)
# and inside (the cavity the gel fills).
outer = [(0.0, 0.004), (0.09, 0.0025), (0.128, 0.0)] + fillet(R - 0.02, 0.02, 0.02, -90, 0, 8)
outer += fillet(R - 0.018, 0.7, 0.018, 0, 90, 8)
outer += [(0.095, 0.719)] + fillet(0.084, 0.725, 0.006, -90, -180, 4)[1:] + [(0.078, 0.74)]
lathe("gel_glass", outer, material("gel_glass", "#f4f1ea", 0.08, alpha=0.3), p, seg=96)

ri = R - WALL
inner = [(0.062, 0.74), (0.062, 0.718), (0.068, 0.709)] + fillet(ri - 0.016, 0.69, 0.016, 90, 0, 6)
inner += fillet(ri - 0.034, FLOOR + 0.034, 0.034, 0, -90, 8) + [(0.06, FLOOR - 0.004), (0.0, FLOOR - 0.006)]
lathe("gel_glass_inner", inner, material("gel_glass_inner", "#f4f1ea", 0.08, alpha=0.3), p, seg=72)

# The gel itself, just inside the glass, filled to under the shoulder, its
# surface climbing the wall a little.
rl, level = ri - 0.0012, 0.668
gel_body = [(0.0, FLOOR - 0.004), (0.06, FLOOR - 0.002)] + fillet(rl - 0.033, FLOOR + 0.034, 0.033, -90, 0, 8)
gel_body += [(rl, level + 0.006), (rl - 0.004, level + 0.0016), (rl - 0.014, level), (0.0, level)]
lathe("gel_liquid", gel_body, material("gel_liquid", "#eee7d4", 0.1, alpha=0.2), p, seg=72)

# The pump inside: its housing under the neck and the dip tube, which leans to
# the side of the base as in the photograph.
plastic = material("gel_plastic", "#f3efe6", 0.35, alpha=0.5)
housing = [(0.0, 0.598), (0.012, 0.598), (0.018, 0.604), (0.019, 0.622), (0.03, 0.628), (0.032, 0.636),
           (0.032, 0.7), (0.037, 0.704), (0.037, 0.73), (0.0, 0.73)]
lathe("gel_pump", housing, plastic, p, seg=32)
dip_steps = 14
dip_path = []
for i in range(dip_steps + 1):
    s = i / dip_steps
    dip_path.append((-0.078 * s ** 1.8, -0.02 * s ** 2, 0.6 - 0.515 * s))


def tube_along(name, path, radius, mat, parent, ring=10):
    """A round tube along a path running downwards."""
    verts, faces = [], []
    for x, y, z in path:
        for i in range(ring):
            t = 2 * math.pi * i / ring
            verts.append((x + radius * math.cos(t), y + radius * math.sin(t), z))
    for j in range(len(path) - 1):
        for i in range(ring):
            a0, b0 = j * ring + i, j * ring + (i + 1) % ring
            faces.append((a0, a0 + ring, b0 + ring, b0))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.uv_layers.new(name="UVMap")
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return finish(obj, mat, parent, recalc=True)


tube_along("gel_dip", dip_path, 0.0078, plastic, p)


def label_sheet(name, r, z0, z1, arc, corner, mat, parent, cols=64):
    """The paper label: lies on the glass round the front, corners rounded."""
    half = r * arc / 2
    # columns bunch up at the two ends, where the corners turn
    xs = [-half + corner * (1 - math.cos(math.radians(a))) for a in range(0, 90, 15)]
    flat = cols - 12
    xs += [-half + corner + (2 * half - 2 * corner) * k / flat for k in range(flat + 1)]
    xs += [half - corner * (1 - math.cos(math.radians(a))) for a in range(75, -1, -15)]
    verts, faces, uvs = [], [], []
    for x in xs:
        d = half - abs(x)
        cut = corner - math.sqrt(max(0.0, corner * corner - (corner - d) ** 2)) if d < corner else 0.0
        ang = x / r
        for z in (z0 + cut, z1 - cut):
            verts.append((r * math.sin(ang), -r * math.cos(ang), z))
            uvs.append((x / (2 * half) + 0.5, (z - z0) / (z1 - z0)))
    for i in range(len(xs) - 1):
        a0 = i * 2
        faces.append((a0, a0 + 2, a0 + 3, a0 + 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    layer = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li, vi in zip(poly.loop_indices, poly.vertices):
            layer.data[li].uv = uvs[vi]
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return finish(obj, mat, parent)


label_sheet("gel_label", R + 0.0007, 0.165, 0.562, 1.81, 0.006,
            material("gel_paper", "#f4f0e8", 0.78, image="gel.png"), p)

# Satin champagne: soft, wide reflections, never a mirror.
champagne = material("gel_metal", "#e2d8c8", 0.48, metal=0.8)
collar = [(0.0, 0.729), (0.088, 0.729)] + fillet(0.088, 0.734, 0.005, -90, 0, 5)[1:]
collar += fillet(0.085, 0.856, 0.008, 0, 90, 8) + [(0.064, 0.864), (0.0, 0.864)]
lathe("gel_collar", collar, champagne, p, seg=80)
ring = [(0.0, 0.862), (0.0625, 0.862)] + fillet(0.0585, 0.868, 0.004, 0, 90, 5) + [(0.0, 0.872)]
lathe("gel_ring", ring, champagne, p, seg=48)
# The actuator stem and, over it, the head that runs out into the spout.
head = [(0.0, 0.87), (0.0495, 0.87), (0.0514, 0.873), (0.0514, 0.968), (0.0495, 0.974), (0.0, 0.976)]
lathe("gel_head", head, champagne, p, seg=48)
# (x, top, underside, half depth) read off the photograph: a rounded heel, the
# saddle where the finger rests, then the spout thinning and bending down to a
# tip cut at an angle.
SPOUT = [
    (0.0732, 0.9885, 0.9825, 0.014), (0.0712, 0.9945, 0.9785, 0.030), (0.066, 0.998, 0.976, 0.042),
    (0.056, 0.9992, 0.9745, 0.049), (0.04, 0.997, 0.973, 0.052), (0.02, 0.9927, 0.972, 0.052),
    (0.004, 0.9915, 0.9715, 0.051), (-0.018, 0.9935, 0.9712, 0.045), (-0.04, 0.9962, 0.971, 0.035),
    (-0.07, 0.9976, 0.9706, 0.027), (-0.111, 0.9952, 0.9682, 0.0235), (-0.151, 0.989, 0.9633, 0.0215),
    (-0.172, 0.9855, 0.9575, 0.0205), (-0.189, 0.981, 0.9515, 0.0195), (-0.2, 0.977, 0.961, 0.018),
    (-0.2095, 0.9735, 0.9695, 0.014),
]
sweep("gel_nozzle", [(x, 0.0, (t + u) / 2) for x, t, u, _ in SPOUT],
      [(w, (t - u) / 2) for _, t, u, w in SPOUT], champagne, p, ring=28, n=2.7)
# The outlet, on the slanted face under the tip.
tip = lathe("gel_nozzle_tip", [(0.0, 0.0), (0.0052, 0.0), (0.0052, 0.0016), (0.0, 0.0016)],
            material("gel_tip", "#4a3d2c", 0.5), p, seg=16)
tip.rotation_euler = (0, math.radians(-137), 0)
tip.location = (-0.1966, 0.0, 0.9585)

# ---- Sérum: frosted Boston round, taupe label, champagne dropper -----------
# Measured on the photograph: 754 px tall, axis at x = 424, base at y = 1060.
p = root("serum", 1.5)
R = 0.161


def arc(rc, a, zc, b, angles):
    """Points on a quarter ellipse: the bottle's round shoulder."""
    return [(rc + a * math.cos(math.radians(t)), zc + b * math.sin(math.radians(t))) for t in angles]


outer = [(0.0, 0.006), (0.1, 0.002)] + fillet(R - 0.027, 0.027, 0.027, -90, 0, 10)
outer += arc(0.07, 0.091, 0.51, 0.12, range(0, 81, 8))
outer += [(0.0858, 0.638), (0.0858, 0.646), (0.0935, 0.65), (0.0935, 0.664), (0.089, 0.668), (0.07, 0.67)]
lathe("serum_glass", outer, material("serum_glass", "#ece6dd", 0.4, alpha=0.4), p, seg=96)

inner = [(0.062, 0.67), (0.062, 0.634)] + arc(0.056, 0.092, 0.508, 0.11, range(80, -1, -10))
inner += fillet(0.118, 0.09, 0.03, 0, -90, 8) + [(0.0, 0.056)]
lathe("serum_glass_inner", inner, material("serum_glass_inner", "#ece6dd", 0.4, alpha=0.4), p, seg=72)

# The serum, filled to the turn of the shoulder.
rl = 0.1468
fill = [(0.0, 0.058)] + fillet(rl - 0.029, 0.088, 0.029, -90, 0, 8) + arc(0.056, 0.0908, 0.508, 0.109, (0, 7, 14, 19))
top_r, top_z = fill[-1]
fill += [(top_r - 0.004, top_z - 0.0022), (top_r - 0.014, top_z - 0.0035), (0.0, top_z - 0.0035)]
lathe("serum_liquid", fill, material("serum_liquid", "#efc4ac", 0.2, alpha=0.88), p, seg=72)

lathe("serum_rod_inner", [(0.0, 0.2), (0.0045, 0.2), (0.0095, 0.235), (0.0095, 0.84), (0.0, 0.84)],
      clear_glass("serum_rod", 0.3), p, seg=16)

label_sheet("serum_label", R + 0.0007, 0.113, 0.498, 2.45, 0.006,
            material("serum_paper", "#a69482", 0.76, image="serum.png"), p, cols=80)

satin = material("serum_metal", "#e4d4c0", 0.44, metal=0.82)
collar = [(0.0, 0.666), (0.0945, 0.666)] + fillet(0.0945, 0.67, 0.0041, -90, 0, 5)[1:]
collar += fillet(0.0916, 0.808, 0.007, 0, 90, 8) + [(0.06, 0.815), (0.0, 0.815)]
lathe("serum_collar", collar, satin, p, seg=80)

# The dropper's clear top: a grooved flange on the collar and the bulb over it.
clear = clear_glass("serum_bulb", 0.3)
flange = [(0.0, 0.815), (0.057, 0.815), (0.0585, 0.819), (0.0545, 0.823), (0.057, 0.828),
          (0.0525, 0.833), (0.055, 0.838), (0.0497, 0.848), (0.0, 0.848)]
lathe("serum_flange", flange, clear, p, seg=56)
bulb = [(0.0, 0.846), (0.047, 0.846), (0.0488, 0.852), (0.049, 0.95)] + fillet(0.0, 0.951, 0.049, 0, 90, 14)[1:]
lathe("serum_pipette", bulb, clear, p, seg=56)

# ---- Hidratante: frosted cream jar, printed wordmark, brushed lid -------
p = root("hidratante", 3.0)
# The photograph shows the thick glass foot below the cream: its own glossier,
# cooler material.
foot = [(0.0, 0.0), (0.412, 0.0)] + fillet(0.412, 0.1, 0.1, -90, 0, 12)[1:]  # the photographed round heel
lathe("hidratante_foot", foot, material("hidratante_foot", "#e9dfcc", 0.4, coat=0.5, coat_rough=0.2), p, seg=96)
jar = [(0.512, 0.1), (0.512, 0.644)] + fillet(0.484, 0.644, 0.028, 0, 90, 8)[1:] + [(0.466, 0.676), (0.462, 0.7), (0.0, 0.7)]
lathe("hidratante_jar", jar, material("hidratante_glass", "#f2ebde", 0.42, coat=0.5, coat_rough=0.25,
      image="hidratante.png", rough_map="matte.png"), p, seg=96, v_of=lambda z: min(1.0, (z - 0.022) / 0.66))
# A hair narrower than the jar, as photographed.
lid = [(0.0, 0.69), (0.49, 0.69)] + fillet(0.49, 0.702, 0.012, -90, 0, 5)[1:]
lid += fillet(0.478, 0.976, 0.024, 0, 90, 8)
# A fine groove inside the rim and a slight crown, so the top catches light.
lid += [(0.452, 1.0), (0.447, 0.996), (0.436, 0.996), (0.431, 1.0), (0.3, 1.004), (0.15, 1.0065), (0.0, 1.0072)]
lathe("hidratante_lid", lid, gold_brushed, p, u_scale=10.0, seg=96)

# ---- Protetor: soft tube standing on its gold flip cap -------------------
p = root("protetor", 4.5)
# Measured on the photograph: 758 px tall, the cap 125 px of it, a ring at its
# foot and the finger notch (a dome) cut into the lid above the seam.
CAP_R, CAP_H = 0.12, 0.164
cap = [(0.0, 0.0), (0.106, 0.0)] + fillet(0.106, 0.014, 0.014, -90, 0, 6)[1:]
cap += [(CAP_R, 0.045), (CAP_R - 0.0025, 0.0475), (CAP_R - 0.0025, 0.0505), (CAP_R, 0.053)]  # lid seam
cap += [(CAP_R, CAP_H - 0.014)] + fillet(CAP_R - 0.014, CAP_H - 0.014, 0.014, 0, 90, 6)[1:] + [(0.0, CAP_H)]
lathe("protetor_cap", cap, gold, p)
hw, nb = 0.049, 0.037
d_shape = [(-hw, nb), (-hw, nb + 0.02)]
d_shape += [(hw * math.cos(math.radians(a)), nb + 0.02 + 0.037 * math.sin(math.radians(a))) for a in range(165, 0, -15)]
d_shape += [(hw, nb + 0.02), (hw, nb)]
# the flat foot of the notch needs points too, or it cuts across the curve
d_shape += [(hw * k / 6, nb) for k in range(5, -6, -1)]
patch("protetor_notch", CAP_R + 0.002, d_shape, gold_inset, p)

tube_mat = material("protetor_tube", "#ece6dc", 0.5, coat=0.25, coat_rough=0.3, image="protetor.png", rough_map="matte.png")
z0, z1, w_max, rows = CAP_H - 0.004, 0.966, 0.193, 44
verts, faces = [], []
for j in range(rows + 1):
    z = z0 + (z1 - z0) * j / rows
    if z < z0 + 0.03:  # rolled shoulder into the cap
        t = (z - z0) / 0.03
        w = d = CAP_R - 0.013 + 0.013 * math.sin(t * math.pi / 2)
        n = 2.0
    else:
        s = (z - z0 - 0.03) / (z1 - z0 - 0.03)
        w = CAP_R + (w_max - CAP_R) * s ** 0.9
        d = CAP_R * (1 - s) ** 1.2 + 0.0105 * s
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
    return 0.0108 + 0.0003 * abs(math.sin(math.pi * ribs * (x + cw) / (2 * cw)))  # the photographed band is smooth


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
