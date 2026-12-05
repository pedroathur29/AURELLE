"""Side-by-side sheet: each close-up render next to its reference photo, same size."""
import sys
from PIL import Image

REFS = {"gel": "Gel_limpeza.jpg", "serum": "Sérum.jpg", "hidratante": "Hidratante.jpg", "protetor": "Protetor_solar.jpg"}
out = sys.argv[1] if len(sys.argv) > 1 else "tools/blender/renders/comparacao-fotos.png"
cell_w, cell_h = 360, 620
sheet = Image.new("RGB", (cell_w * 8 + 7 * 6, cell_h), "white")
x = 0
for name, ref in REFS.items():
    for img in (Image.open(f"tools/blender/renders/{name}.png"), Image.open("img/" + ref)):
        img = img.convert("RGB").resize((cell_w, cell_h), Image.LANCZOS)
        sheet.paste(img, (x, 0))
        x += cell_w + 6
sheet.save(out)
