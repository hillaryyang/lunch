# makes the intro's pictures from Hillary's bowl photo:
#   public/intro/bowl.webp        the bowl, cut out along its rim (no countertop)
#   public/intro/mask-<food>.png  the exact shape of each food in the photo, with a crisp edge
#
# run from the project folder:  python3 scripts/make-highlights.py <path to the bowl photo>
# needs: pip install pillow numpy scipy opencv-python
#
# the page shows the bowl dimmed, with the full-color bowl on top cut to one food's shape,
# so only that food lights up.
import sys
import json
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

src = Image.open(sys.argv[1]).convert("RGB")
W, H = src.size
rgb = np.asarray(src)
hsv = np.asarray(src.convert("HSV")).astype(float)
hue, sat, val = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2] / 255
out = "public/intro/"

# =====================================================================================
# part 1: the bowl itself, cut out along its rim
# =====================================================================================

# roughly: everything that isn't dark granite, as one blob (blurred first so granite specks don't count)
blur = np.asarray(src.filter(ImageFilter.GaussianBlur(4)).convert("HSV")).astype(float)
b_hue, b_sat, b_val = blur[..., 0] * 360 / 255, blur[..., 1] / 255, blur[..., 2] / 255
rim_teal = (b_hue > 130) & (b_hue < 210) & (b_sat > 0.12)
blob = ndi.binary_fill_holes(ndi.binary_closing((b_val > 0.42) | (rim_teal & (b_val > 0.2)), iterations=6))
labels, n = ndi.label(blob)
blob = labels == (np.argmax(ndi.sum(blob, labels, range(1, n + 1))) + 1)
blob = ndi.binary_opening(blob, iterations=25)

# measure how far the edge is from the center in every direction (one number per degree)
ys, xs = np.nonzero(blob)
cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
angle = np.floor(np.degrees(np.arctan2(ys - cy, xs - cx))).astype(int) % 360
dist = np.hypot(xs - cx, ys - cy)
radius = np.array([dist[angle == d].max() for d in range(360)])

# a bowl's edge is smooth, so anything that sticks out or dips in (the napkin, a shadow) is a mistake:
# compare each direction to its neighbors, and replace the odd ones with what the neighbors say
def around(values, width):   # median of the values `width` degrees either side, wrapping around the circle
    padded = np.r_[values[-width:], values, values[:width]]
    return np.array([np.median(padded[i:i + 2 * width + 1]) for i in range(360)])
typical = around(radius, 25)
radius = np.where(np.abs(radius - typical) > 6, typical, radius)
radius = ndi.gaussian_filter1d(radius, 4, mode="wrap") - 3   # smooth, and 3px in so no countertop shows

# draw that outline as the bowl's shape (3x too big, then shrunk, for a smooth edge)
theta = np.radians(np.arange(360))
big = 3
shape = Image.new("L", (W * big, H * big), 0)
ImageDraw.Draw(shape).polygon([((cx + r * np.cos(t)) * big, (cy + r * np.sin(t)) * big) for r, t in zip(radius, theta)], fill=255)
shape = shape.resize((W, H), Image.LANCZOS)

box = shape.getbbox()   # the smallest rectangle that holds the whole bowl
size = (1200, round(1200 * (box[3] - box[1]) / (box[2] - box[0])))
# (the box always comes from the rim found here, so the picture keeps the same size and position
# and the hand-traced outlines in src/outlines.json line up with it)

# the same view with nothing cut away, for the tracing page, so the bowl's real edge can be traced
src.crop(box).resize(size, Image.LANCZOS).save("src/bowl-photo.webp", quality=90)

# the cut itself: along the bowl's edge as traced on the tracing page ("bowl" in src/outlines.json),
# which goes around the tomato hanging over the rim. without a traced edge, along the rim found above
def traced_curve(dots, steps=16):
    # the same smooth curve the page draws through the dots (dotsPath in src/outline.ts), as many points
    n, points = len(dots), []
    for i in range(n):
        before, a, b, after = dots[i - 1], dots[i], dots[(i + 1) % n], dots[(i + 2) % n]
        gap = np.hypot(b["x"] - a["x"], b["y"] - a["y"])
        def handle(dx, dy):
            h = np.array([dx, dy]) / 6
            length = np.hypot(*h)
            return h * (gap * 0.4 / length) if length > gap * 0.4 else h
        h1 = np.zeros(2) if a.get("corner") else handle(b["x"] - before["x"], b["y"] - before["y"])
        h2 = np.zeros(2) if b.get("corner") else handle(after["x"] - a["x"], after["y"] - a["y"])
        p0, p3 = np.array([a["x"], a["y"]]), np.array([b["x"], b["y"]])
        p1, p2 = p0 + h1, p3 - h2
        for t in np.linspace(0, 1, steps, endpoint=False):
            u = 1 - t
            points.append(u ** 3 * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t ** 3 * p3)
    return points

bowl = src.crop(box).resize(size, Image.LANCZOS).convert("RGBA")
traced = json.load(open("src/outlines.json")).get("bowl")
if traced:
    cut = Image.new("L", (size[0] * big, size[1] * big), 0)
    for piece in traced:
        ImageDraw.Draw(cut).polygon([(x * big, y * big) for x, y in traced_curve(piece["dots"])], fill=255)
    bowl.putalpha(cut.resize(size, Image.LANCZOS))
else:
    bowl.putalpha(shape.crop(box).resize(size, Image.LANCZOS))

# see-through everywhere outside the cut (webp is like jpeg, but allows see-through)
bowl.save(out + "bowl.webp", quality=86)
print("bowl ok")

# =====================================================================================
# part 2: each food's exact shape
# =====================================================================================
# three steps:
#   a. a rough guess of where each food is (hand-traced outlines + color rules)
#   b. the middle of each rough guess is "definitely this food", everything far from all food is
#      "definitely not food", and the strip in between is undecided
#   c. "watershed" settles the undecided strip by growing each sure area outward until it hits
#      a real edge in the photo. that's what makes the outlines follow the food exactly

FOODS = ["tofu", "chickpeas", "squash", "brussels", "cauliflower", "tomatoes", "cucumber", "pickles"]

# colors that help tell neighbors apart
bowl_white = (sat < 0.14) & (val > 0.72)
granite = val < 0.18
pickle_green = (hue > 45) & (hue < 115) & (sat > 0.3)
squash_orange = (hue > 24) & (hue < 42) & (sat > 0.8) & (val > 0.8)

# a. rough outlines, traced by hand on the original photo (x, y in its pixels).
#    "keep" = only pixels of this color count; "drop" = pixels of these colors don't
ROUGH = {
    "tofu": dict(
        polys=[[(515,125),(655,45),(760,110),(830,72),(960,135),(1100,205),(1095,320),(1000,330),(990,470),(900,500),(800,495),(760,450),(705,440),(700,300),(690,270),(560,262),(520,200)]],
        drop=bowl_white | granite | pickle_green),
    "chickpeas": dict(
        polys=[[(500,135),(545,160),(520,205),(560,262),(690,270),(700,300),(705,440),(690,490),(640,505),(590,490),(560,430),(520,400),(450,390),(400,380),(375,330),(380,290),(420,250),(470,210),(490,170)]],
        drop=bowl_white | granite | pickle_green | squash_orange),
    "squash": dict(
        polys=[[(105,640),(150,450),(260,430),(330,400),(385,350),(440,352),(440,400),(400,420),(430,470),(470,560),(470,690),(380,705),(300,740),(240,790),(210,830),(150,830),(110,760)]],
        keep=(hue > 15) & (hue < 45) & (sat > 0.45) & (val > 0.5)),   # any orange, pale edges included
    "brussels": dict(
        polys=[[(1000,880),(1100,860),(1180,900),(1210,960),(1210,1040),(1150,1080),(1110,1100),(1100,1150),(1060,1200),(1040,1250),(980,1260),(930,1240),(890,1200),(870,1120),(880,1040),(900,990),(960,960),(990,920)]],
        drop=bowl_white | granite | ((hue > 55) & (hue < 110) & (sat > 0.45) & (val > 0.55))),
    "cauliflower": dict(
        polys=[[(1060,330),(1110,300),(1180,300),(1240,330),(1260,400),(1240,450),(1220,480),(1290,500),(1350,540),(1350,600),(1310,640),(1260,660),(1250,700),(1270,760),(1250,820),(1200,860),(1140,850),(1090,830),(1040,820),(1000,800),(980,760),(960,700),(980,620),(1000,560),(1000,500),(1040,460),(1060,400)]],
        drop=granite | pickle_green | ((hue > 190) & (hue < 260) & (sat > 0.25))),
    "tomatoes": dict(
        polys=[[(228,840),(300,815),(360,780),(430,745),(455,715),(450,650),(500,615),(560,620),(620,650),(620,700),(640,770),(680,860),(695,960),(740,980),(800,970),(855,1000),(860,1080),(820,1130),(790,1200),(800,1270),(760,1320),(680,1335),(600,1310),(560,1270),(530,1330),(480,1352),(425,1335),(400,1240),(330,1190),(250,1180),(220,1130),(220,1070),(260,1020),(300,1000),(250,980),(230,920)]],
        drop=bowl_white | granite | ((hue > 50) & (hue < 110) & (sat > 0.42))),
    "cucumber": dict(
        polys=[[(140,840),(235,825),(262,880),(240,930),(255,990),(215,1015),(165,990),(140,930)],
               [(390,930),(470,920),(545,955),(525,1020),(425,1015)]],
        drop=bowl_white | granite | (((hue < 36) | (hue > 300)) & (sat > 0.5))),
    "pickles": dict(
        polys=[[(330,420),(420,390),(470,410),(560,470),(640,480),(720,450),(790,470),(830,520),(900,520),(950,560),(980,650),(990,760),(960,880),(900,960),(820,980),(740,970),(690,940),(640,860),(600,770),(560,720),(500,610),(450,560),(340,540)]],
        keep=(hue > 45) & (hue < 115) & (sat > 0.2) & (val > 0.28)),
}

# corrections, found by checking the outlines up close: a short line that says
# "this bit is definitely <food>" (or "none" = not food). (what, points, line thickness)
FIXES = [
    ("none", [(420,235),(450,215),(485,198)], 10),      # painted leaf on the bowl, not chickpeas
    ("none", [(400,265),(430,255)], 8),
    ("pickles", [(430,470),(520,455)], 10),             # the two pickle slices up by the squash
    ("pickles", [(445,565),(545,545)], 8),
    ("tofu", [(1222,345),(1240,400),(1248,445)], 14),   # the tofu cube behind the cauliflower
    ("none", [(1255,455),(1285,500),(1305,545),(1312,580)], 9),         # bowl in the cauliflower's shadow
    ("none", [(135,885),(140,925),(185,975),(235,1000),(275,1003)], 6), # bowl next to the cucumber
    ("none", [(135,860),(160,850)], 5),
    ("squash", [(260,760),(330,740),(390,725)], 8),     # the squash chunk above the yellow tomato
    ("tomatoes", [(450,1300),(500,1330)], 8),           # the red tomato hanging over the rim
    ("none", [(565,1300),(585,1305)], 5),               # shadow between the two bottom tomatoes
    ("none", [(1150,1080),(1097,1122),(1086,1190),(1062,1246)], 7),     # bowl next to the sprouts
    ("brussels", [(832,1150),(852,1200)], 8),           # charred leaves beside the red tomato
    ("brussels", [(930,832),(980,850)], 7),
]

def rough_mask(f):
    m = Image.new("L", (W, H), 0)
    for poly in f["polys"]:
        ImageDraw.Draw(m).polygon(poly, fill=255)
    m = np.asarray(m) > 0
    if "keep" in f: m &= f["keep"]
    if "drop" in f: m &= ~f["drop"]
    return ndi.binary_fill_holes(ndi.binary_closing(ndi.binary_opening(m, iterations=2), iterations=7))

roughs = {name: rough_mask(ROUGH[name]) for name in FOODS}
any_food = np.zeros((H, W), bool)
for name in FOODS:
    any_food |= roughs[name]

# b. the sure areas. 0 = undecided, 1 = not food, 2 and up = the foods in order
sure = np.zeros((H, W), np.int32)
sure[~ndi.binary_dilation(any_food, iterations=20)] = 1
plain_bowl = ndi.binary_erosion(ndi.binary_opening(bowl_white, iterations=3), iterations=4)
sure[plain_bowl & ~ndi.binary_dilation(any_food, iterations=6)] = 1
for i, name in enumerate(FOODS):
    shrink = 8 if name == "cucumber" else 16   # the cucumber bits are small: shrink them less
    sure[ndi.binary_erosion(roughs[name], iterations=shrink)] = i + 2
for what, points, thickness in FIXES:
    line = np.zeros((H, W), np.uint8)
    cv2.polylines(line, [np.array(points, np.int32)], False, 255, thickness)
    sure[line > 0] = 1 if what == "none" else FOODS.index(what) + 2

# c. watershed, on a slightly smoothed copy so food texture doesn't count as an edge
smooth = cv2.bilateralFilter(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), 9, 60, 9)
result = cv2.watershed(smooth, sure.copy())

for i, name in enumerate(FOODS):
    m = result == i + 2
    m = ndi.binary_fill_holes(ndi.binary_closing(m, iterations=2))
    # drop stray specks
    labels, n = ndi.label(m)
    if n:
        sizes = ndi.sum(m, labels, range(1, n + 1))
        m = np.isin(labels, [k + 1 for k, s in enumerate(sizes) if s > 500])
    # round off the pixel-by-pixel jaggedness, but keep the edge sharp
    edge = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2)).point(lambda v: 255 if v > 128 else 0)
    edge = edge.filter(ImageFilter.GaussianBlur(0.7)).crop(box).resize(size, Image.LANCZOS)
    # the page reads the mask's see-through-ness, so the shape goes in the alpha channel
    mask = Image.new("RGBA", size, (0, 0, 0, 0))
    mask.putalpha(edge)
    mask.save(out + "mask-" + name + ".png", optimize=True)
    print(name, "ok")
