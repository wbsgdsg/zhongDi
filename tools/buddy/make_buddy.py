"""Build the original farm companion, in Cocos coordinates, with Python 3.

All parts share one origin (ground level between the feet), +Z faces camera.
Colours are unlit sRGB bytes. Small gradients here are painted into the mesh.
No third party dependencies or source assets.
"""
from math import cos, sin, pi, radians, sqrt, exp
from pathlib import Path
import json
import subprocess
import sys


def add(a, b):
    return tuple(x+y for x, y in zip(a, b))


def sub(a, b):
    return tuple(x-y for x, y in zip(a, b))


def mul(a, s):
    return tuple(x*s for x in a)


def cross(a, b):
    return (a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0])


def unit(v):
    return mul(v, 1 / sqrt(sum(x*x for x in v)))


def rotate(p, x=0, y=0, z=0):
    a, b, c = p
    x, y, z = map(radians, (x, y, z))
    b, c = b*cos(x) - c*sin(x), b*sin(x) + c*cos(x)
    a, c = a*cos(y) + c*sin(y), c*cos(y) - a*sin(y)
    return a*cos(z) - b*sin(z), a*sin(z) + b*cos(z), c


def frame(center, x=0, y=0, z=0, parent=None):
    def transform(p):
        p = add(center, rotate(p, x, y, z))
        return parent(p) if parent else p
    return transform


def rgb(col):
    return bytes.fromhex(col) if isinstance(col, str) else col


def mix(a, b, f):
    return [round(x + (y-x)*min(1, max(0, f))) for x, y in zip(rgb(a), rgb(b))]


def power(t, exponent):
    return abs(t)**exponent * (1 if t >= 0 else -1)


def decimal(x):
    return round(x, 4) or 0


parts = {}


def surface(name, parent, size, sample):
    """Join a series of coloured rings, welding pole vertices for smooth normals."""
    nu, nv = size
    block = parts.setdefault(name, dict(p=[], n=[], c=[], i=[]))
    points, faces, colors, prev = [], [], [], []
    for j in range(nv+1):
        ring = []
        for k in range(nu):
            p, color = sample(k*(2*pi/nu), j/nv)
            p = parent(p)
            if k and sum(t*t for t in sub(points[ring[0]], p)) < 1e-14:
                ring.append(ring[0])
            else:
                ring.append(len(points))
                points.append(p)
                colors.extend(rgb(color))
        if j:
            for k in range(nu):
                a, b, c, d = prev[k-1], prev[k], ring[k], ring[k-1]
                if a != b:
                    faces.append((a, b, c))
                if c != d:
                    faces.append((c, d, a))
        prev = ring

    normals = [(0, 0, 0)]*len(points)
    offset = len(block["p"]) // 3
    for i, j, k in faces:
        n = cross(sub(points[j], points[i]), sub(points[k], points[i]))
        for v in (i, j, k):
            normals[v] = add(normals[v], n)
            block["i"].append(v + offset)
    for p, n in zip(points, normals):
        block["p"].extend(map(decimal, p))
        block["n"].extend(map(decimal, unit(n)))
    block["c"].extend(colors)


def bulb(name, parent, radius, base, top=None, size=(12, 7), e=1, taper=0):
    """An ellipsoid. Values of e below one give rounded, squarer silhouettes."""
    w, h, d = radius

    def sample(u, v):
        phi = (v-0.5)*pi
        y = power(sin(phi), e)
        ring = 0 if v in (0, 1) else power(cos(phi), e) * (1 - y*taper)
        p = (w*ring*power(sin(u), e), h*y, d*ring*power(cos(u), e))
        return p, mix(base, top or base, (y+1)/2)
    surface(name, parent, size, sample)

    def height(x, y, bias=0):
        t = 1-taper*y/h
        radicand = 1-abs(x/(w*t))**(2/e) - abs(y/h)**(2/e)
        assert radicand >= 0, (name, x, y, radicand)
        return d*t*radicand**(e/2) + bias
    return height


def paint(name, parent, xy, size, height, color, bias=.005):
    def sample(u, v):
        x, y = xy(u, v)
        return (x, y, height(x, y, bias)), color(x, y) if callable(color) else color
    surface(name, parent, size, sample)


def oval(name, parent, center, radius, height, color, bias=.005, size=(12, 2)):
    paint(name, parent,
          lambda u, v: (center[0]+radius[0]*v*sin(u), center[1]+radius[1]*v*cos(u)),
          size, height, color, bias)


def profile(name, parent, steps, rows, transform=None):
    def sample(u, v):
        x, y, z, radius, depth, color = rows[round(v*(len(rows)-1))]
        p = x+sin(u)*radius, y, z+cos(u)*depth
        return transform(p, u, v) if transform else p, color
    surface(name, parent, (steps, len(rows)-1), sample)


world = frame((0, 0, 0))
head = frame((0, .961, -.035), x=-19)
cream = "fff1ca"
white = "fffcef"
dark = "322339"

# Soft round head with a heart-shaped cream facial marking.
face = bulb("head", head, (.544, .444, .423), "079a96", "61efca",
            (32, 20), e=.925, taper=.085)


def mask(u, v):
    x = .455*v*sin(u)
    y = -.069 + .289*v*cos(u)
    return x, y - .044*exp(-(x/.125)**2)*max(0, cos(u)*v)**2


paint("head", head, mask, (48, 10), face,
      lambda x, y: mix("ffdda7", "fffbe1", (y+.37)*2.1), .0055)

for side, label in [(-1, "L"), (1, "R")]:
    # Large, softly cupped ears. The warm interior is recessed into the rim.
    ear = frame((side*.41, .304, -.029), x=-8, y=side*12, z=-side*36, parent=head)
    rings = [
        (0, .080, "ffa482"), (.32, .084, "ffad88"), (.56, .100, "ffd299"),
        (.62, .114, "ffe8ad"), (.68, .126, "6cefc8"), (.83, .115, "49e1c4"),
        (.96, .072, "1dc6b5"), (1, .020, "0caaa1"), (.94, -.060, "21c6ae"),
        (.65, -.112, "16b2a4"), (0, -.131, "0d9a94")
    ]

    def inner_ear(u, v):
        r, z, col = rings[round(v*(len(rings)-1))]
        return (.155*r*sin(u)*(1-.15*r*cos(u)), .232*r*cos(u), z), col

    surface("head", ear, (18, len(rings)-1), inner_ear)

    # Eyes keep their two highlights through the blink animation.
    eye = frame((side*.197, -.041, face(.197, -.041, .014)),
                x=4, y=side*17, parent=head)
    bulb("eyes", eye, (.075, .102, .036), "663c39", "21192f", (16, 9))
    bulb("eyes", frame((-.020, .039, .031), parent=eye),
         (.024, .025, .0095), white, size=(9, 5))
    bulb("eyes", frame((.022, -.035, .032), parent=eye),
         (.011, .010, .005), "ffc881", size=(8, 4))
    oval("head", head, (side*.332, -.126), (.072, .038), face, "ff8178",
         .012, (16, 3))
    for dx in (-.019, .015):
        oval("head", head, (side*.332+dx, -.124), (.005, .012),
             face, "ffd2a4", .0145, (6, 1))
    paint("head", head, lambda u,v: (side*(.128+v*(.023*sin(u)+.012*cos(u))),
                                  .276+v*.034*cos(u)), (12, 2), face, "a5f7c7")

oval("head", head, (0, .305), (.043, .058), face, "e1ffc3")
bulb("head", frame((0, -.081, face(0, -.081, .010)), parent=head),
     (.041, .025, .019), "542b2b", "804132", (12, 6), taper=-.30)


def mouth(u, v):
    x = v*sin(u)
    y = v*cos(u)
    return .088*x*(1+.18*y), -.172+.051*y+.031*x*x


paint("head", head, mouth, (20, 4), face, dark, .014)
oval("head", head, (0, -.195), (.043, .020), face, "ff7562", .017)

# A double leaf, with ridged faces, darker undersides and different silhouettes.
shoot = frame((0, .412, .01), parent=head)
profile("sprout", shoot, 8, [
    (0, 0, 0, .036, .036, "167e4a"),
    (0, .056, 0, .026, .025, "60ae2b"),
    (.012, .122, 0, .018, .020, "a3da26"),
])
for side in [-1, 1]:
    blade = frame((.008, .105, 0), z=52 if side < 0 else -72, parent=shoot)

    def leaf(u, v):
        w = sin(v*pi)**.75 if v < 1 else 0
        x = .103*w*sin(u)
        y = (.326 if side < 0 else .292)*v
        z = w*(.042*cos(u)+.034*(1-abs(sin(u))))+.025*v
        col = mix("369935", "dbf536", v**.7) if cos(u) > 0 else mix("237a42", "90d936", v)
        return (x, y, z), mix(col, "f8ff85", .56 if u == 0 else 0)

    surface("sprout", blade, (10, 8), leaf)

body = frame((0, .409, .033))
belly = bulb("torso", body, (.344, .332, .293),
             "089696", "50dfba", (20, 12), taper=.1)
oval("torso", body, (0, -.046), (.235, .236), belly,
     lambda x, y: mix("f4b777", "ffedb9", 3*(y+.25)), .006, (24, 6))

for side, label in [(-1, "L"), (1, "R")]:
    arm = "arm" + label
    hand = frame((side*.351, .369, .088), x=-25, z=side*24)
    profile(arm, hand, 16, [
        (0, -.206, 0, 0, 0, "f0a457"),
        (0, -.193, 0, .059, .059, "ffca83"),
        (0, -.159, 0, .102, .100, "ffde98"),
        (0, -.112, 0, .117, .115, "ffedba"),
        (0, -.073, 0, .117, .115, cream),
        (0, -.072, 0, .117, .115, "28c9b4"),
        (0, 0, 0, .110, .109, "25c0b4"),
        (0, .067, 0, .101, .096, "0eb4a5"),
        (0, .138, 0, .075, .072, "169589"),
        (0, .170, 0, .045, .045, "138b82"),
        (0, .19, 0, 0, 0, "168d83"),
    ])
    foot = "foot" + label
    paw = frame((side*.167, .105, .107), y=side*10)
    bulb(foot, paw, (.149, .105, .201), "0b696c", "36ceaf", (14, 8), e=.9)
    for dx in (-.051, 0, .051):
        bulb(foot, frame((dx, -.010, .179-abs(dx)*.25), parent=paw),
             (.031, .035, .037), "e5ad6c", cream, (8, 4), taper=.1)

# A small, upturned tail with a mint tip.
tail = frame((0, .193, -.231), x=-65)
profile("tail", tail, 12, [
    (0, -.05, 0, 0, 0, "037e74"),
    (0, 0, 0, .064, .069, "158c81"),
    (0, .119, -.036, .094, .103, "1eb4a6"),
    (.012, .191, -.070, .112, .118, "29d2ba"),
    (.033, .260, -.065, .105, .108, "86f0be"),
    (.059, .309, -.028, .063, .065, "c7ffd7"),
    (.087, .327, .037, 0, 0, "e6ffdf")
])

# Tanned satchel, side straps, lid, clasp and a rolled blanket.
pack = frame((0, .420, -.288), x=6)
bulb("torso", pack, (.276, .206, .122),
     "743421", "e38c48", (16, 10), e=.33)
bulb("torso", frame((0, .078, -.030), parent=pack),
     (.283, .119, .106), "a3432a", "ed9950", (16, 9), e=.4)
bulb("torso", frame((0, .006, -.131), parent=pack),
     (.045, .075, .018), "6c2b25", "a74c26", (10, 6), e=.45)
bulb("torso", frame((0, .011, -.143), parent=pack),
     (.032, .032, .015), "e1842a", "ffde4c", (8, 4))
bulb("torso", frame((0, .186, -.015), z=90, parent=pack),
     (.085, .322, .087), "d68735", "ffe282", (12, 8), e=.55)
for side in [-1, 1]:
    bulb("torso", frame((side*.186, .186, -.015), z=90, parent=pack),
         (.096, .037, .096), "833220", "ae5824", (12, 6), e=.48)
    bulb("torso", frame((side*.217, .452, .022), z=side*-9),
         (.043, .200, .271), "682a1d", "bc612b", (16, 10), e=.81)
    bulb("torso", frame((side*.215, .407, .286), y=side*29),
         (.034, .030, .014), "cb7320", "ffcf50", (8, 5), e=.6)

# Saffron red neckerchief and golden bell.
collar_start = len(parts["torso"]["i"])


def drape(p, u, v):
    if v in (0, 1):
        return p
    x, y, z = p
    return x, y - (.116*(1-v)+.013)*max(0, cos(u))**7, z


profile("torso", world, 28, [
    (0, .531, .033, 0, 0, "90251a"),
    (0, .498, .033, .29, .289, "a12c22"),
    (0, .492, .033, .336, .302, "e54325"),
    (0, .509, .033, .348, .312, "ff6e29"),
    (0, .545, .033, .353, .316, "ff5a21"),
    (0, .574, .033, .350, .309, "ee431b"),
    (0, .613, .033, .335, .298, "ff8221"),
    (0, .627, .033, .296, .255, "c8331b"),
    (0, .631, .033, .177, .170, "9b3020"),
    (0, .621, .033, 0, 0, "7e271a"),
], drape)
bulb("torso", frame((0, .449, .355)), (.074, .071, .048),
     "d3761a", "ffee63", (12, 7))
bulb("torso", frame((0, .445, .397)), (.018, .020, .008),
     "903525", "b0661f", (8, 4))
for sign in [-1, 1]:
    bulb("torso", frame((.439, .547+.059*sign, -.082), y=21, z=-85+sign*26),
         (.063, .170, .051), "d6371c", "ff8025", (12, 6), taper=-.17)
bulb("torso", frame((.347, .56, -.057)),
     (.093, .095, .09), "cf331a", "ff7b2c", (10, 6))

if __name__ == "__main__":
    destination = Path(__file__).resolve().parents[1] / "models" / "source" / "buddy.json"
    for name, block in parts.items():
        assert len(block["p"]) == len(block["n"]) == len(block["c"])
        assert max(block["i"]) < len(block["p"])//3
        # Validate the final rounded coordinates, including collapsed pole vertices.
        for j in range(0, len(block["i"]), 3):
            indices = [3*v for v in block["i"][j:j+3]]
            a, b, c = [block["p"][v:v+3] for v in indices]
            face_normal = cross(sub(b, a), sub(c, a))
            orientation = sum(sum(block["n"][v+k] for v in indices)*face_normal[k]
                              for k in range(3))
            assert orientation > 0, (name, j//3, "check winding and triangle area")
        # Contact shading beneath the head and where the feet meet the belly.
        for j in range(0, len(block["p"]), 3):
            x, y, z = block["p"][j:j+3]
            if name in {"torso", "armL", "armR"}:
                strength = .29*exp(-((y-.623)/.131)**2)
            elif name in {"footL", "footR"}:
                strength = .28*exp(-((y-.22)/.093)**2-((z-.06)/.17)**2)
            else:
                continue
            block["c"][j:j+3] = mix(block["c"][j:j+3], "552342", strength)
        print(name, len(block['i'])//3, 'triangles')
    print("Total", sum(len(m["i"])//3 for m in parts.values()), "triangles")
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(parts, separators=(",", ":")), encoding="utf8")
    if "--portrait" in sys.argv:
        subprocess.run(["node", str(Path(__file__).with_name("portrait.cjs")),
                        str(collar_start)], check=True)
