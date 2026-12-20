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


QUESTIONS = {"q1": q1}


def main():
    setup(LABELS)
    want = sys.argv[1:] or list(QUESTIONS)
    for q in want:
        QUESTIONS[q]()


if __name__ == "__main__":
    main()
