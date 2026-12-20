"""Draw the round-4 monster-lab charts and scene pictures from results/r4_*.json.

    python3 experiments/monster-lab/plot4.py            # every chart whose JSON exists, into charts/
    python3 experiments/monster-lab/plot4.py q1 q2      # some questions

Needs matplotlib. Shares the look of plot.py / plot2.py / plot3.py (and reuses plot3's scene drawing).
"""
import os
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.lines import Line2D  # noqa: E402
from matplotlib.patches import Patch  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from plot import INK, INK2, SERIES, clean, setup  # noqa: E402
from plot3 import INSIDE, LABELS, draw_scene, find, heading, scene_legend, swarm_axis  # noqa: E402
import plot3  # noqa: E402

OUT = os.path.join(HERE, "charts")
SWARM = [6, 12, 24, 48]
ROOM_N = [12, 24, 48]
MARKERS = ["o", "s", "^", "D", "v", "P", "X", "*"]
COLORS = SERIES + ["#7b5cc4", "#7a7a7a", "#b8b8b8"]


def load(name):
    return plot3.load(name)


def save(fig, name):
    os.makedirs(OUT, exist_ok=True)
    fig.savefig(os.path.join(OUT, name), dpi=200)
    plt.close(fig)
    print("wrote", os.path.join(OUT, name))


def line(ax, xs, ys, k, label, ls="-"):
    pts = [(x, y) for x, y in zip(xs, ys) if y is not None]
    if not pts:
        return
    ax.plot([p[0] for p in pts], [p[1] for p in pts], color=COLORS[k % len(COLORS)], label=label, ls=ls,
            marker=MARKERS[k % len(MARKERS)], markeredgecolor="white", markeredgewidth=1.0, ms=5.5, solid_capstyle="round")


def rows_where(rows, **f):
    out = [r for r in rows if all(r.get(k) == v for k, v in f.items())]
    assert len(out) == 1, (f, len(out))
    return out[0]


def room_axis(ax, label="Monsters in the raid"):
    ax.set_xticks(range(len(ROOM_N)))
    ax.set_xticklabels([f"{n}\n({600 / n:g} HP)" for n in ROOM_N], fontsize=7.5)
    ax.set_xlim(-0.3, len(ROOM_N) - 0.7)
    if label:
        ax.set_xlabel(label, fontsize=8)


# ---------------------------------------------------------------- Q1
Q1E = [("p0.7-D7", "p0.7-D7 (round 3 middle, rejected)", "--"),
       ("p0.9-D10", "p0.9-D10: 0.9 next to the hole, 0 at 10 tiles", "-"),
       ("core1-D8", "core1-D8: certain within 1 tile, 0 at 8", "-"),
       ("core1-D10", "core1-D10: certain within 1 tile, 0 at 10", "-"),
       ("core2-D8", "core2-D8: certain within 2 tiles, 0 at 8", "-"),
       ("core2-D10", "core2-D10: certain within 2 tiles, 0 at 10 (reference)", "-"),
       ("all-in", "everyone goes in", ":"),
       ("none-in", "nobody goes in", ":")]
Q1COL = {"p0.7-D7": 6, "p0.9-D10": 1, "core1-D8": 4, "core1-D10": 3, "core2-D8": 2, "core2-D10": 0, "all-in": 7, "none-in": 5}


def nominal(entry, d):
    if entry == "p0.9-D10":
        return 0.9 * max(0.0, 1 - d / 10)
    if entry == "p0.7-D7":
        return 0.7 * max(0.0, 1 - d / 7)
    if entry.startswith("core"):
        R = int(entry[4])
        X = int(entry.split("-D")[1])
        return 1.0 if d <= R else (0.0 if d >= X else (X - d) / (X - R))
    return 1.0 if entry == "all-in" else 0.0


def q1_curve(d):
    fig, axes = plt.subplots(1, 2, figsize=(11.5, 4.9), sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.8, bottom=0.3, wspace=0.08)
    heading(fig, "R4-Q1a. Who goes in through a hole, by walking distance to it (9×9 deck)",
            "Left: the chance each curve gives (d = walking distance in tiles; a monster right next to the hole has d = 1). "
            "Right: the share that actually went in, by distance band, pooled over N = 6 / 12 / 24 / 48, all holes, wall 150 HP, D1, 100 runs per N.")
    ds = [i / 20 for i in range(0, 241)]
    for name, lab, ls in Q1E[:6]:
        axes[0].plot(ds, [100 * nominal(name, x) for x in ds], color=COLORS[Q1COL[name]], ls=ls, lw=1.6, label=lab)
    axes[0].axvline(1, color=INK2, lw=0.7, ls=":")
    axes[0].text(1.1, 3, "next to\nthe hole", fontsize=7, color=INK2)
    axes[0].set_xlim(0, 12)
    axes[0].set_xlabel("Walking distance to the hole (tiles)", fontsize=8)
    axes[0].set_ylabel("Goes in (%)", fontsize=8.5)
    axes[0].set_title("Chance per monster (the rule)", loc="left", fontsize=9)
    clean(axes[0])
    pooled = d["pooled"]
    bands = pooled[0]["bands"]
    for name, lab, ls in Q1E[:6]:
        p = rows_where(pooled, entry=name, wallHp=150)
        line(axes[1], range(len(bands)), [None if s is None else 100 * s for s in p["share"]], Q1COL[name], lab, ls)
    axes[1].set_xticks(range(len(bands)))
    axes[1].set_xticklabels([f"{b}\n(n≈{n})" for b, n in zip(bands, rows_where(pooled, entry="core2-D10", wallHp=150)["rolled"])], fontsize=7.3)
    axes[1].set_xlabel("Distance band (tiles; n = monsters rolled under core2-D10)", fontsize=8)
    axes[1].set_title("Went in, as measured", loc="left", fontsize=9)
    axes[1].set_ylim(-3, 103)
    clean(axes[1])
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=2, fontsize=7.6, bbox_to_anchor=(0.5, 0.005))
    save(fig, "r4_q1_entry_curve.png")


def q1_deck(d):
    fig, axes = plt.subplots(1, 4, figsize=(13.5, 4.6))
    fig.subplots_adjust(left=0.05, right=0.99, top=0.8, bottom=0.32, wspace=0.32)
    heading(fig, "R4-Q1b. After the first hole on the 9×9 deck (wall 150 HP, D1)",
            "Raids with a hole (100% of raids at wall 150). Otters cannot be hurt here: 'reaches an otter' is the danger signal. 100 runs per point.")
    metrics = [("wentInFirstHoleShare", "Went in at the first hole\n(% of live monsters outside)", 100, (-3, 103)),
               ("near2WentInShare", "Went in, monsters within 2 tiles\nof a hole (%)", 100, (-3, 103)),
               ("wrecksAfterFirstHoleMean", "Walls that fall after\nthe first hole (mean)", 1, (0, 4.8)),
               ("reachShareOfBreached", "A monster reaches an otter\n(% of raids with a hole)", 100, (-3, 103))]
    for ax, (key, lab, f, lim) in zip(axes, metrics):
        for name, elab, ls in Q1E:
            ys = []
            for n in SWARM:
                r = find(d["rows"], entry=name, N=n, wallHp=150)
                ys.append(None if r[key] is None else f * r[key])
            line(ax, range(len(SWARM)), ys, Q1COL[name], elab, ls)
        ax.set_ylim(*lim)
        ax.set_ylabel(lab, fontsize=8)
        swarm_axis(ax, label="Monsters in the raid")
        clean(ax)
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=3, fontsize=7.4, bbox_to_anchor=(0.5, 0.005))
    save(fig, "r4_q1_deck.png")


def q1_rooms(d):
    ents = [("p0.7-D7", "--"), ("p0.9-D10", "-"), ("core2-D10", "-")]
    fig, axes = plt.subplots(2, 4, figsize=(13.5, 7.4), sharey=True)
    fig.subplots_adjust(left=0.06, right=0.99, top=0.86, bottom=0.17, wspace=0.08, hspace=0.42)
    heading(fig, "R4-Q1c. Otters down per raid (of 4) on the 24×20 rooms map, by entry shape",
            "Mean of 100 runs. Wall 150 HP, D1, decided mortar (15 per shell every 4 s, range 12, minimum 3, 3×3) at (11,13) where named; "
            "power not capped. Retreat = all four otters to the hall 2 s after the first hole.")
    for i, alarm in enumerate(["east", "random"]):
        j = 0
        for orders in ["hold", "retreat-2s"]:
            for st in ["corners", "mortar"]:
                ax = axes[i][j]
                for name, ls in ents:
                    ys = [rows_where(d["rows"], entry=name, N=n, alarm=alarm, orders=orders, turrets=st)["ottersDownMean"] for n in ROOM_N]
                    line(ax, range(len(ROOM_N)), ys, Q1COL[name], name, ls)
                ax.set_title(f"{'hold' if orders == 'hold' else 'retreat 2 s'} · {'corners' if st == 'corners' else 'corners + mortar'}\n"
                             f"alarm {'east' if alarm == 'east' else 'random'}", loc="left", fontsize=8.5)
                ax.set_ylim(-0.1, 4.1)
                room_axis(ax)
                clean(ax)
                j += 1
        axes[i][0].set_ylabel("Otters down (mean per raid)", fontsize=8.5)
    fig.legend(*axes[0][0].get_legend_handles_labels(), loc="lower center", ncol=3, fontsize=8, bbox_to_anchor=(0.5, 0.01))
    save(fig, "r4_q1_rooms_otters_down.png")


EXTRA_ROOM = (Line2D([], [], marker="P", ls="", ms=8, color=INK, markeredgecolor="white", label="Mortar"),
              Patch(color="#9c7a3c", label="Closed door"), Patch(color="#d9c08a", label="Open door"),
              Patch(color=INSIDE, label="Went in: striking a door or wall"))


def q1_scenes():
    d = load("r4_q1scenes")
    for sc in d["scenes"]:
        sn = sc["snapshot"]
        holes = "; ".join(f"{x['wentIn']} of {x['outsideLive']}" for x in sc["holes"])
        if sc["map"] == "deck9":
            fig, ax = plt.subplots(figsize=(7.2, 8.2))
            fig.subplots_adjust(left=0.02, right=0.98, top=0.86, bottom=0.17)
            heading(fig, f"R4-Q1d. {sc['N']} monsters, {sc['afterHole']} s after the first hole (9×9 deck, wall {sc['wallHp']} HP)",
                    f"Entry core2-D10; D1; seed {sc['seed']}: its first-hole share ({100 * sc['firstHoleShare']:.0f}%) is the median of 100 seeds. "
                    f"Arrow = alarm direction.\nWent in at each hole so far (of the live monsters outside): {holes}. Purple = went in; orange/red = stayed at the walls.")
            draw_scene(ax, sn, pad=7)
            scene_legend(fig)
            save(fig, f"r4_q1_scene_deck_n{sc['N']}.png")
        else:
            fig, ax = plt.subplots(figsize=(8.6, 8.0))
            fig.subplots_adjust(left=0.02, right=0.98, top=0.86, bottom=0.2)
            heading(fig, f"R4-Q1e. The rooms map {sc['afterHole']} s after the first hole: hold, corners + mortar, alarm at random",
                    f"N = {sc['N']}, D1, wall {sc['wallHp']} HP, entry core2-D10, decided mortar, power not capped; seed {sc['seed']} "
                    f"(the first seed with a hole). Went in at each hole so far: {holes}. Grey otter = down (this raid: {sc['ottersDown']} of 4 by its end).")
            draw_scene(ax, sn, pad=3, frame=(-3, sn["w"] + 2, -3, sn["h"] + 2))
            ax.set_title(f"t = {sn['t']:.1f} s", loc="left", fontsize=9)
            scene_legend(fig, extra=EXTRA_ROOM)
            save(fig, "r4_q1_scene_rooms.png")


def q1():
    if os.path.exists(os.path.join(HERE, "results", "r4_q1a.json")):
        d = load("r4_q1a")
        q1_curve(d)
        q1_deck(d)
    if os.path.exists(os.path.join(HERE, "results", "r4_q1b.json")):
        q1_rooms(load("r4_q1b"))
    if os.path.exists(os.path.join(HERE, "results", "r4_q1scenes.json")):
        q1_scenes()


# ---------------------------------------------------------------- Q2
def q2_fair(d):
    fig, axes = plt.subplots(1, 4, figsize=(13.5, 4.6), sharey=True)
    fig.subplots_adjust(left=0.06, right=0.99, top=0.8, bottom=0.3, wspace=0.08)
    heading(fig, "R4-Q2a. What the mortar's power draw does: share of raids with a wrecked wall (9×9 deck, supply 5 units)",
            "A = 5 basic turrets (draw 5). B = 4 corner basic turrets + decided mortar on the centre pillar drawing m. "
            "C = 3 corner basic turrets (south-east empty) + the same mortar. Ratio = min(1, 5 ÷ draw of the live turrets). Wall 300 HP, D1, core2-D10, 100 runs per point.")
    ms = [1, 1.5, 2, 3, 4]
    for ax, n in zip(axes, SWARM):
        a = rows_where(d["rows"], loadout="A", N=n)["breachShare"]
        ax.axhline(100 * a, color=COLORS[1], lw=1.4, ls="--", label="A: 5 basic turrets")
        for k, lo, lab in [(0, "B", "B: 4 basic + mortar"), (2, "C", "C: 3 basic + mortar")]:
            ys = [100 * rows_where(d["rows"], loadout=lo, N=n, mortarDraw=m)["breachShare"] for m in ms]
            line(ax, ms, ys, k, lab)
        f = rows_where(d["fair"], N=n)["fairDraw"]
        if f is not None:
            ax.axvline(f, color=INK2, lw=0.8, ls=":")
            ax.text(f + 0.05 if f < 3 else f - 0.05, 4, f"B = A at m ≈ {f:.2f}", fontsize=7.2, color=INK2, ha="left" if f < 3 else "right")
        ax.set_title(f"N = {n} ({600 / n:g} HP each)", loc="left", fontsize=9)
        ax.set_xticks(ms)
        ax.set_xlabel("Mortar draw m (basic-turret units)", fontsize=8)
        ax.set_ylim(-3, 103)
        clean(ax)
    axes[0].set_ylabel("Raids with a wrecked wall (%)", fontsize=8.5)
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=3, fontsize=8, bbox_to_anchor=(0.5, 0.01))
    save(fig, "r4_q2_fair_draw.png")


def q2_shortage(d):
    fig, axes = plt.subplots(2, 2, figsize=(10.5, 7.4), sharex=True)
    fig.subplots_adjust(left=0.08, right=0.98, top=0.86, bottom=0.15, wspace=0.22, hspace=0.3)
    heading(fig, "R4-Q2b. Power shortage: 4 corner basic turrets + the mortar on the pillar (draw 2, provisional)",
            "Supply as a share of the full draw (6 units). Every turret fires at ratio = min(1, supply ÷ draw of the live turrets); "
            "wrecked turrets draw nothing. 9×9 deck, D1, core2-D10, 100 runs per point.")
    fr = [1, 0.8, 0.6, 0.4]
    for col, hp in enumerate([300, 150]):
        for row, (key, lab) in enumerate([("breachShare", "Raids with a wrecked wall (%)"), ("otterKillShare", "Otters' share of the kills (%)")]):
            ax = axes[row][col]
            for k, n in enumerate(SWARM):
                ys = [100 * rows_where(d["rows"], wallHp=hp, supplyShare=f, N=n)[key] for f in fr]
                line(ax, [100 * f for f in fr], ys, k, f"N = {n} ({600 / n:g} HP)")
            ax.set_title(f"Wall {hp} HP", loc="left", fontsize=9)
            ax.set_ylabel(lab, fontsize=8.5)
            ax.set_xticks([100 * f for f in fr])
            ax.invert_xaxis()
            if row == 0:
                ax.set_ylim(-3, 103)
            else:
                ax.set_xlabel("Supply (% of the full draw)", fontsize=8)
            clean(ax)
    fig.legend(*axes[0][0].get_legend_handles_labels(), loc="lower center", ncol=4, fontsize=8, bbox_to_anchor=(0.5, 0.01))
    save(fig, "r4_q2_shortage.png")


def q2_range(d):
    fig, axes = plt.subplots(1, 3, figsize=(12.5, 4.6))
    fig.subplots_adjust(left=0.06, right=0.955, top=0.78, bottom=0.2, wspace=0.3)
    st = d["static"]
    cd = st["cornerTurretDistance"]
    heading(fig, "R4-Q2c. Mortar range on the 24×20 rooms map (mortar at (11,13))",
            f"Distance to the corner turrets: (0,1) {cd['0,1']}, (23,1) {cd['23,1']}, (0,19) {cd['0,19']}, (23,19) {cd['23,19']} tiles. "
            "Hold, corners + mortar (15 per shell every 4 s, 3×3), alarm random, wall 150 HP, D1, core2-D10, power not capped; 100 runs per point.")
    ranges = [12, 14, 16, 18]
    ax = axes[0]
    ax.bar(range(4), [100 * c["shareTouch4"] for c in st["coverage"]], color=COLORS[0], width=0.6)
    for i, c in enumerate(st["coverage"]):
        ax.text(i, 100 * c["shareTouch4"] + 1.5, f"{100 * c['shareTouch4']:.0f}%", ha="center", fontsize=7.5, color=INK2)
    ax.set_xticks(range(4))
    ax.set_xticklabels([str(r) for r in ranges])
    ax.set_xlabel("Range (tiles; minimum range 3)", fontsize=8)
    ax.set_ylabel(f"Outside tiles next to an outer wall\nwithin range (% of {st['outsideTilesTouching4']})", fontsize=8)
    ax.set_ylim(0, 110)
    ax.set_title("Coverage of the hull", loc="left", fontsize=9)
    clean(ax)
    ax = axes[1]
    bottoms = [0] * 4
    for k, key, lab in [(5, "idleOutOfRangeShare", "idle: out of range"), (3, "idleUnseenShare", "idle: unseen"), (1, "idleTooCloseShare", "idle: too close")]:
        vs = [100 * rows_where(d["rows"], range=r, minRange=3, N=24)[key] for r in ranges]
        ax.bar(range(4), vs, bottom=bottoms, color=COLORS[k], width=0.6, label=lab, edgecolor="white", linewidth=1.2)
        bottoms = [b + v for b, v in zip(bottoms, vs)]
    ax.set_xticks(range(4))
    ax.set_xticklabels([str(r) for r in ranges])
    ax.set_xlabel("Range (tiles; minimum range 3; N = 24)", fontsize=8)
    ax.set_ylabel("Mortar idle (% of its time after contact)", fontsize=8)
    ax.set_ylim(0, 100)
    ax.set_title("Why the mortar is idle", loc="left", fontsize=9)
    ax.legend(fontsize=7.3, frameon=False)
    clean(ax)
    ax = axes[2]
    for k, mr in enumerate([2, 3, 4]):
        line(ax, range(4), [rows_where(d["rows"], range=r, minRange=mr, N=24)["ottersDownMean"] for r in ranges], k, f"otters down, minimum range {mr}",
             ls="-" if mr == 3 else ":")
    ax2 = ax.twinx()
    ax2.plot(range(4), [rows_where(d["rows"], range=r, minRange=3, N=24)["killsMortarMean"] for r in ranges], color=COLORS[6], ls="--", marker="s",
             ms=5, label="mortar kills (min 3)")
    ax2.set_ylabel("Mortar kills per raid", fontsize=8, color=COLORS[6])
    ax2.set_ylim(0, 14)
    ax.set_xticks(range(4))
    ax.set_xticklabels([str(r) for r in ranges])
    ax.set_xlabel("Range (tiles; N = 24)", fontsize=8)
    ax.set_ylabel("Otters down per raid (of 4)", fontsize=8)
    ax.set_ylim(0, 2)
    ax.set_title("Otters down and mortar kills", loc="left", fontsize=9)
    h1, l1 = ax.get_legend_handles_labels()
    h2, l2 = ax2.get_legend_handles_labels()
    ax.legend(h1 + h2, l1 + l2, fontsize=7, frameon=False, loc="upper center")
    clean(ax)
    save(fig, "r4_q2_range.png")


def q2():
    if os.path.exists(os.path.join(HERE, "results", "r4_q2a.json")):
        q2_fair(load("r4_q2a"))
    if os.path.exists(os.path.join(HERE, "results", "r4_q2b.json")):
        q2_shortage(load("r4_q2b"))
    if os.path.exists(os.path.join(HERE, "results", "r4_q2c.json")):
        q2_range(load("r4_q2c"))


# ---------------------------------------------------------------- Q3
Q3O = [("hold", "hold the steps", "--"), ("retreat-2s", "all four to the hall 2 s after the first hole (round 3)", "-"),
       ("retreat-0s", "all four at the first hole", "-"), ("retreat-hit", "all four when the first otter is hit", "-"),
       ("retreat-part", "2 s after the hole, the 2 otters nearest it", "-")]


def q3_grid(d, key, title, sub, ylabel, fname, ylim=None):
    fig, axes = plt.subplots(2, 2, figsize=(10.5, 7.6), sharey=True)
    fig.subplots_adjust(left=0.08, right=0.98, top=0.86, bottom=0.17, wspace=0.08, hspace=0.42)
    heading(fig, title, sub)
    for i, alarm in enumerate(["east", "random"]):
        for j, st in enumerate(["corners", "mortar"]):
            ax = axes[i][j]
            for k, (o, lab, ls) in enumerate(Q3O):
                ys = [rows_where(d["rows"], layout="rooms", orders=o, turrets=st, alarm=alarm, N=n)[key] for n in ROOM_N]
                line(ax, range(len(ROOM_N)), ys, [5, 0, 1, 3, 2][k], lab, ls)
            ax.set_title(f"{'4 corner turrets' if st == 'corners' else 'corners + mortar at (11,13)'} · alarm "
                         f"{'from the east' if alarm == 'east' else 'at random'}", loc="left", fontsize=9)
            if ylim:
                ax.set_ylim(*ylim)
            room_axis(ax)
            clean(ax)
        axes[i][0].set_ylabel(ylabel, fontsize=8.5)
    fig.legend(*axes[0][0].get_legend_handles_labels(), loc="lower center", ncol=2, fontsize=7.8, bbox_to_anchor=(0.5, 0.01))
    save(fig, fname)


def q3_exit(d):
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.8), sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.8, bottom=0.3, wspace=0.08)
    heading(fig, "R4-Q3c. A second exit from the east corridor (door at (21,4)): otters down per raid, N = 24",
            "Solid = rooms map; hatched = rooms+exit; r- = retreat order. Wall 150 HP, D1, core2-D10, decided mortar, power not capped; 100 runs per bar.")
    for ax, alarm in zip(axes, ["east", "random"]):
        labels = []
        x = 0
        for st in ["corners", "mortar"]:
            for o, lab, ls in Q3O:
                for dx, lay in [(-0.2, "rooms"), (0.2, "rooms+exit")]:
                    v = rows_where(d["rows"], layout=lay, orders=o, turrets=st, alarm=alarm, N=24)["ottersDownMean"]
                    ax.bar(x + dx, v, width=0.38, color=COLORS[0 if st == "corners" else 2], hatch="///" if lay != "rooms" else None,
                           edgecolor="white", linewidth=0.8, label=(f"{lay} · {st}" if o == "hold" else None))
                labels.append(f"{o.replace('retreat-', 'r-')}\n{'corners' if st == 'corners' else '+mortar'}")
                x += 1
        ax.set_xticks(range(len(labels)))
        ax.set_xticklabels(labels, fontsize=6.6, rotation=0)
        ax.set_title(f"Alarm {'from the east' if alarm == 'east' else 'at random'}", loc="left", fontsize=9)
        ax.set_ylim(0, 4.1)
        clean(ax)
    axes[0].set_ylabel("Otters down (mean per raid, of 4)", fontsize=8.5)
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=4, fontsize=7.8, bbox_to_anchor=(0.5, 0.01))
    save(fig, "r4_q3_exit.png")


def q3():
    if not os.path.exists(os.path.join(HERE, "results", "r4_q3.json")):
        return
    d = load("r4_q3")
    sub = ("Mean of 100 runs. Rooms map, wall 150 HP, D1, entry core2-D10, decided mortar (15 per shell every 4 s, range 12), power not capped. "
           "Every retreat goes to the hall tiles (11,10), (15,10), (13,8), (13,12).")
    q3_grid(d, "ottersDownMean", "R4-Q3a. Retreat orders: otters down per raid (of 4)", sub, "Otters down (mean per raid)",
            "r4_q3_otters_down.png", ylim=(-0.1, 4.1))
    q3_grid(d, "hallReachedMean", "R4-Q3b. Retreat orders: monsters that reach the central hall, per raid", sub,
            "Monsters reaching the hall (mean)", "r4_q3_hall.png")
    q3_exit(d)


QUESTIONS = {"q1": q1, "q2": q2, "q3": q3}


def main():
    setup(LABELS)
    want = sys.argv[1:] or list(QUESTIONS)
    for q in want:
        QUESTIONS[q]()


if __name__ == "__main__":
    main()
