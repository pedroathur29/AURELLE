"""
Close-up review renders of the exported packages, on a neutral backdrop.

    blender -b --factory-startup --python tools/blender/render_closeups.py [-- gel serum ...]

Imports src/assets/products/aurelle-products.glb (the file the site loads),
lights it like a packshot and writes tools/blender/renders/<name>.png.
"""

import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
GLB = os.path.join(ROOT, "src", "assets", "products", "aurelle-products.glb")
OUT = os.path.join(HERE, "renders")
NAMES = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["gel", "serum", "hidratante", "protetor"]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 160
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 12
scene.cycles.transmission_bounces = 12
scene.cycles.transparent_max_bounces = 16
# Khronos PBR Neutral keeps base colours true (cream stays cream) and is the
# same curve the site applies to the products.
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.view_settings.exposure = -0.15

# The exported glass is an alpha approximation for the browser. For the
# review renders the same shells get real frosted glass, so they show what
# the web shading is aiming at: thickness, refraction and light through it.
def to_glass(mat, color, rough, liquid=False):
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    for link in list(bsdf.inputs["Alpha"].links):
        nt.links.remove(link)
    bsdf.inputs["Alpha"].default_value = 1.0
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Transmission Weight"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["IOR"].default_value = 1.38 if liquid else 1.5
    bsdf.inputs["Coat Weight"].default_value = 0.0 if liquid else 0.35
    mat.surface_render_method = "DITHERED"


glass_look = {
    "gel_glass": ((0.98, 0.95, 0.89, 1), 0.2, False),
    "serum_glass": ((0.98, 0.94, 0.9, 1), 0.28, False),
    "gel_liquid": ((0.97, 0.96, 0.93, 1), 0.08, True),
    "serum_liquid": ((0.96, 0.74, 0.62, 1), 0.12, True),
    "gel_glass_inner": ((0.98, 0.95, 0.89, 1), 0.2, False),
    "gel_plastic": ((0.98, 0.98, 0.97, 1), 0.3, False),
    "serum_glass_inner": ((0.98, 0.94, 0.9, 1), 0.28, False),
    "serum_rod": ((0.98, 0.98, 0.97, 1), 0.02, False),
    "serum_bulb": ((0.98, 0.97, 0.95, 1), 0.03, False),
}
for mat in bpy.data.materials:
    if mat.name in glass_look:
        to_glass(mat, *glass_look[mat.name])

# Warm daylight studio in the colour of the reference photographs.
world = bpy.data.worlds.new("studio")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (1.0, 0.96, 0.91, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.32

mesh = bpy.data.meshes.new("cyc")
verts, faces = [], []
prof = [(-6, 0)] + [(1.6 + 1.2 * math.sin(math.radians(a)), 1.2 - 1.2 * math.cos(math.radians(a))) for a in range(0, 91, 10)] + [(2.8, 8)]
for x in (-20, 20):
    for y, z in prof:
        verts.append((x, y, z))
n = len(prof)
for j in range(n - 1):
    faces.append((j, j + 1, n + j + 1, n + j))
mesh.from_pydata(verts, [], faces)
cyc = bpy.data.objects.new("cyc", mesh)
scene.collection.objects.link(cyc)
mat = bpy.data.materials.new("cyc")
mat.use_nodes = True
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.86, 0.82, 0.76, 1)
mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
cyc.data.materials.append(mat)
for p in cyc.data.polygons:
    p.use_smooth = True


def area(name, loc, size, power, color, size_y=None):
    light = bpy.data.lights.new(name, "AREA")
    light.energy = power
    light.size = size
    light.shape = "RECTANGLE"
    light.size_y = size_y or size
    light.color = color
    obj = bpy.data.objects.new(name, light)
    scene.collection.objects.link(obj)
    obj["offset"] = loc
    return obj


# Window light from the right as in the photographs, warm bounce on the left,
# a strip behind for the glass edges, a soft panel overhead.
rig = [
    area("key", (3.0, -2.2, 2.4), 1.8, 330, (1.0, 0.965, 0.92), size_y=2.8),
    area("bounce", (-3.0, -2.0, 1.0), 2.4, 70, (1.0, 0.95, 0.89)),
    area("back", (-1.2, 2.6, 1.6), 0.6, 160, (1.0, 0.98, 0.95), size_y=2.6),
    area("top", (0.0, -0.4, 3.8), 2.4, 90, (1.0, 0.97, 0.93)),
]
cam_data = bpy.data.cameras.new("cam")
cam_data.lens = 85
cam_data.sensor_fit = "VERTICAL"
cam_data.sensor_height = 24
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam

# Framing of each reference photograph: image size, product top and bottom
# (pixels from the top), so the renders compare at the same scale and angle.
FRAMES = {
    "gel": (768, 1376, 315, 1130, 5),
    "serum": (848, 1264, 305, 1060, 4),
    "hidratante": (768, 1376, 520, 1005, 7),
    "protetor": (768, 1376, 330, 1130, 3),
}
roots = {o.name: o for o in scene.objects if o.name in ("gel", "serum", "hidratante", "protetor")}
os.makedirs(OUT, exist_ok=True)
for name in NAMES:
    root = roots[name]
    for other in roots.values():
        hide = other is not root
        for o in [other] + list(other.children_recursive):
            o.hide_render = hide
    x = root.location.x
    w, h, top, bottom, elev = FRAMES[name]
    scene.render.resolution_x = w * 3 // 4
    scene.render.resolution_y = h * 3 // 4
    frame = h / (bottom - top)  # frame height in product heights
    centre = (bottom / h) * frame - frame / 2  # z of the frame centre
    dist = frame / (2 * math.tan(math.atan(12 / cam_data.lens)))
    e = math.radians(elev)
    aim = Vector((x, 0, centre))
    cam.location = aim + Vector((0, -dist * math.cos(e), dist * math.sin(e)))
    cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()
    for light in rig:
        ox, oy, oz = light["offset"]
        light.location = (x + ox, oy, oz)
        light.rotation_euler = (Vector((x, 0, 0.45)) - light.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", scene.render.filepath)
