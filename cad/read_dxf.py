"""Read a DXF drawing with ezdxf and write its curves as JSON.

read_dxf.py <ezdxf site-packages> <drawing.dxf> <curves.json>

Curves stay in drawing units and world coordinates, projected on the XY plane. Each one is
[layer, auxiliary, type, x0, y0, (control points), x1, y1] with the curve types of the 2D
sketch: line, arc (one point on the arc), ellipse (quarter, tangent intersection),
quadratic and cubic (Bezier control points).
"""
import json
import math
import re
import sys
from collections import Counter

sys.path.append(sys.argv[1])

import ezdxf  # noqa: E402
from ezdxf import path as dxfpath  # noqa: E402
from ezdxf import recover  # noqa: E402

MAX_CURVES = 20000
MAX_DEPTH = 16
AUXILIARY = re.compile(r"CENTER|DASHDOT|PHANTOM|DIVIDE|HIDDEN|DASHED|ACAD_ISO0[2-9]|ACAD_ISO1|中心|虚线|点划", re.I)
POLYLINES = {"LWPOLYLINE", "POLYLINE"}
BY_PATH = {"SPLINE", "ELLIPSE"}


class TooLarge(Exception):
    pass


class Reader:
    def __init__(self, doc):
        self.doc = doc
        self.curves = []
        self.skipped = Counter()
        self.layers = {}
        self.names = []
        self.failed = 0
        self.lifted = 0

    def layer(self, name):
        key = name.casefold()
        if key not in self.layers:
            visible, linetype = True, "Continuous"
            try:
                record = self.doc.layers.get(name)
                visible = not (record.is_off() or record.is_frozen())
                linetype = record.dxf.linetype
            except Exception:  # The layer table may lack a layer that entities use.
                pass
            self.layers[key] = len(self.names)
            self.names.append({"name": name, "visible": visible, "auxiliary": bool(AUXILIARY.search(linetype or "")), "count": 0})
        return self.layers[key]

    def add(self, layer, auxiliary, kind, points):
        flat = []
        for p in points:
            x, y = float(p[0]), float(p[1])
            if not (math.isfinite(x) and math.isfinite(y)):
                self.failed += 1
                return
            flat += [x, y]
        if len(self.curves) >= MAX_CURVES:
            raise TooLarge
        if any(abs(float(p[2])) > 1e-9 for p in points if len(p) > 2):
            self.lifted += 1
        self.names[layer]["count"] += 1
        self.curves.append([layer, 1 if auxiliary else 0, kind, *flat])

    def arc(self, e, layer, aux, start, sweep):
        parts = 4 if sweep > 359.9999 else 2 if sweep > 180.0001 else 1
        angles = [start + sweep * i / (2 * parts) for i in range(2 * parts + 1)]
        points = list(e.vertices(angles))
        if parts == 4:
            points[-1] = points[0]
        for i in range(parts):
            self.add(layer, aux, "arc", points[2 * i:2 * i + 3])

    def bezier(self, shape, layer, aux):
        here = shape.start
        for command in shape.commands():
            name = command.type.name
            if name == "LINE_TO":
                self.add(layer, aux, "line", [here, command.end])
            elif name == "CURVE3_TO":
                self.add(layer, aux, "quadratic", [here, command.ctrl, command.end])
            elif name == "CURVE4_TO":
                self.add(layer, aux, "cubic", [here, command.ctrl1, command.ctrl2, command.end])
            here = command.end

    def entity(self, e, inherited, depth):
        kind = e.dxftype()
        if e.dxf.hasattr("invisible") and e.dxf.invisible:
            return
        name = e.dxf.layer
        if name == "0" and inherited:
            name = inherited[0]
        linetype = (e.dxf.linetype or "BYLAYER").upper()
        if linetype == "BYBLOCK" and inherited:
            linetype = inherited[1]
        aux = linetype not in ("BYLAYER", "BYBLOCK") and bool(AUXILIARY.search(linetype))
        if kind == "INSERT":
            if depth >= MAX_DEPTH:
                self.skipped[kind] += 1
                return
            for block in (e.multi_insert() if e.mcount > 1 else [e]):
                for child in block.virtual_entities():
                    self.safe(child, (name, linetype), depth + 1)
            return
        if kind == "LINE":
            self.add(self.layer(name), aux, "line", [e.dxf.start, e.dxf.end])
        elif kind in ("CIRCLE", "ARC"):
            layer = self.layer(name)
            if abs(abs(e.dxf.extrusion.normalize().z) - 1) > 1e-9:
                self.bezier(dxfpath.make_path(e), layer, aux)  # Tilted: an ellipse in this view.
            elif kind == "CIRCLE":
                self.arc(e, layer, aux, 0.0, 360.0)
            else:
                start, end = e.dxf.start_angle, e.dxf.end_angle
                self.arc(e, layer, aux, start, (end - start) % 360 or 360.0)
        elif kind in POLYLINES:
            if kind == "POLYLINE" and not (e.is_2d_polyline or e.is_3d_polyline):
                self.skipped[kind] += 1
                return
            for part in e.virtual_entities():
                part.dxf.layer = name
                part.dxf.linetype = e.dxf.linetype
                self.entity(part, None, depth)
        elif kind == "ELLIPSE" and abs((e.dxf.end_param - e.dxf.start_param) % math.tau) < 1e-9:
            layer = self.layer(name)
            corners = list(e.vertices([i * math.pi / 2 for i in range(4)]))
            for i in range(4):
                a, b = corners[i], corners[(i + 1) % 4]
                self.add(layer, aux, "ellipse", [a, a + b - e.dxf.center, b])
        elif kind in BY_PATH:
            self.bezier(dxfpath.make_path(e), self.layer(name), aux)
        elif kind == "MLINE":
            for part in e.virtual_entities():
                if part.dxftype() in ("LINE", "ARC"):
                    part.dxf.layer = name
                    self.entity(part, None, depth)
        else:
            self.skipped[kind] += 1

    def safe(self, e, inherited=None, depth=0):
        try:
            self.entity(e, inherited, depth)
        except TooLarge:
            raise
        except Exception:
            self.failed += 1


def main():
    source, target = sys.argv[2], sys.argv[3]
    try:
        # The recovery reader only accepts ASCII. Normal I/O also understands
        # binary DXF, and preserves the file's native encoding and header.
        try:
            doc = ezdxf.readfile(source)
        except (ezdxf.DXFError, ValueError, UnicodeError):
            doc, _ = recover.readfile(source)
        reader = Reader(doc)
        for e in doc.modelspace():
            reader.safe(e)
        result = {
            "ok": True,
            "units": int(doc.header.get("$INSUNITS", 0) or 0),
            "metric": int(doc.header.get("$MEASUREMENT", 1) or 0) == 1,
            "version": doc.acad_release,
            "layers": reader.names,
            "curves": reader.curves,
            "skipped": dict(reader.skipped),
            "failed": reader.failed,
            "lifted": reader.lifted,
        }
    except TooLarge:
        result = {"ok": False, "code": "too-large", "limit": MAX_CURVES}
    except (ezdxf.DXFError, OSError, ValueError, UnicodeError) as error:
        result = {"ok": False, "code": "unreadable", "detail": str(error)[:300]}
    with open(target, "w", encoding="utf-8") as out:
        json.dump(result, out, separators=(",", ":"), ensure_ascii=False)


main()
