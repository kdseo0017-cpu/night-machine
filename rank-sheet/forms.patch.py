"""Turns a copy of tools/range/forms.ts into the bare stage of the rank sheet: python3 forms.patch.py <forms.ts>"""
import sys
p = sys.argv[1]; s = open(p).read()
i = s.index("function spots(): Place[] {"); j = s.index("const field: Field = {")
s = s[:i] + """const up = -Math.PI / 2;
function spots(): Place[] { return (set.form === 'a' ? [7] : [1, 4, 7]).map((x) => ({ x, y: 2, angle: up })); }
function open(): Arena {
  const a = set.form === 'a';
  const xs = a ? [6, 7] : [0, 1, 3, 4, 6, 7];
  const blocks = xs.flatMap((x) => (!a && x >= 6 ? [1, 2, 3] : [1, 2]).map((y): [number, number] => [x, y]));
  const plan: Plan = { blocks, turrets: [], lamps: a ? [[0, 0]] : [], mortars: a ? [[4, 0]] : [], still: true, flames: [], idle: a ? [[2, 0]] : [], racks: [[4, 7], [5, 7]], shells: 0, steps: [], waves: [], crowd: 0, from: ['n'], first: [7, 20], later: [18, 23], wide: 4, without: (o) => o.y < 5 };
  const made = new Arena(plan, () => (set.sky === 'day' ? 12 : 22)); made.launching = false; return made;
}
""" + s[j:]
open(p, 'w').write(s)
