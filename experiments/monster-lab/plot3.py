"""Draw the round-3 monster-lab charts and scene pictures from results/r3_*.json.

    python3 experiments/monster-lab/plot3.py            # every chart whose JSON exists, into charts/
    python3 experiments/monster-lab/plot3.py q1 q2      # some questions

Needs matplotlib. Shares the look of plot.py (round 1) and plot2.py (round 2).
"""
import json
import math
import os
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.lines import Line2D  # noqa: E402
from matplotlib.patches import FancyArrowPatch, Patch, Rectangle  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from plot import GRID, INK, INK2, SERIES, clean, setup  # noqa: E402

OUT = os.path.join(HERE, "charts")
SWARM = [6, 12, 24, 48]
MARKERS = ["o", "s", "^", "D", "v"]
ASSUMED = "All numbers are lab assumptions, not game rules."
LABELS = {"_font": "DejaVu Sans"}


def heading(fig, title, sub):
    fig.text(0.012, 0.985, title, ha="left", va="top", fontsize=11.5, fontweight="bold", color=INK)
    fig.text(0.012, 0.94, sub, ha="left", va="top", fontsize=8.2, color=INK2, wrap=True)
    fig.text(0.988, 0.006, ASSUMED, ha="right", va="bottom", fontsize=7, color=INK2)


def load(name):
    with open(os.path.join(HERE, "results", f"{name}.json"), encoding="utf-8") as f:
        return json.load(f)


def save(fig, name):
    os.makedirs(OUT, exist_ok=True)
    fig.savefig(os.path.join(OUT, name), dpi=200)
    plt.close(fig)
    print("wrote", os.path.join(OUT, name))


def swarm_axis(ax, ns=SWARM, label=None):
    ax.set_xticks(range(len(ns)))
    ax.set_xticklabels([f"{n}\n({600 / n:g} HP)" for n in ns], fontsize=7.5)
    ax.set_xlim(-0.3, len(ns) - 0.7)
    if label:
        ax.set_xlabel(label, fontsize=8)


def plot_line(ax, ys, k, label, ls="-"):
    pts = [(i, y) for i, y in enumerate(ys) if y is not None]
    if not pts:
        return
    ax.plot([p[0] for p in pts], [p[1] for p in pts], color=SERIES[k % len(SERIES)], label=label, ls=ls,
            marker=MARKERS[k % len(MARKERS)], markeredgecolor="white", markeredgewidth=1.0, solid_capstyle="round")


def band(ax, lo, hi, k):
    pts = [(i, a, b) for i, (a, b) in enumerate(zip(lo, hi)) if a is not None and b is not None]
    if pts:
        ax.fill_between([p[0] for p in pts], [p[1] for p in pts], [p[2] for p in pts], color=SERIES[k % len(SERIES)], alpha=0.13, lw=0)


def find(rows, **f):
    for r in rows:
        if all(r.get(k) == v for k, v in f.items()):
            return r
    return None


# ---------------------------------------------------------------- Q1
Q1V = [("r2-1s", "round 2 base: first hit 1 s after a spot (restarts at step-up)"),
       ("r2-now", "round 2 sensitivity: first hit at once"),
       ("new-a", "decided (a): 0.3-s wind-up; step-up takes over the clock"),
       ("new-b", "rejected (b): never sooner than 0.3 s after arriving")]


def q1_breach(d):
    fig, axes = plt.subplots(2, 2, figsize=(10.5, 7.0), sharex=True, sharey=True)
    fig.subplots_adjust(left=0.08, right=0.98, top=0.86, bottom=0.17, wspace=0.08, hspace=0.25)
    heading(fig, "R3-Q1a. First strike: share of raids that wreck at least one wall",
            "Anchored fight, 4 corner turrets + 3 otters, same total monster HP 600, push P1 (square root), 100 runs per point. "
            "Round 2's after-breach rule for every variant.")
    for row, hp in enumerate([300, 150]):
        for col, dmg in enumerate(["D1", "D2"]):
            ax = axes[row][col]
            for k, (v, lab) in enumerate(Q1V):
                ys = [100 * find(d["rows"], variant=v, N=n, damage=dmg, wallHp=hp)["breachShare"] for n in SWARM]
                plot_line(ax, ys, k, lab, ls="--" if v.startswith("r2") else "-")
            ax.set_ylim(-4, 104)
            ax.set_title(f"Wall {hp} HP · {dmg} ({'every monster hits for 10' if dmg == 'D1' else 'damage scales with HP'})", loc="left", fontsize=9)
            swarm_axis(ax)
            clean(ax)
        axes[row][0].set_ylabel("Raids with a wrecked wall (%)", fontsize=8.5)
    fig.text(0.5, 0.105, "Monsters in the raid (each monster's HP)", ha="center", color=INK2, fontsize=8.5)
    fig.legend(*axes[0][0].get_legend_handles_labels(), loc="lower center", ncol=2, fontsize=7.8, bbox_to_anchor=(0.5, 0.01))
    save(fig, "r3_q1_breach_share.png")


def q1_wreck_time(d):
    fig, axes = plt.subplots(1, 2, figsize=(10.5, 4.9), sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.8, bottom=0.27, wspace=0.08)
    heading(fig, "R3-Q1b. First strike, D1: seconds from first contact to the first wrecked wall",
            "Only runs that wrecked a wall (points with fewer than 10 such runs left out). Line = median, shaded = 10th–90th percentile.")
    for ax, hp in zip(axes, [300, 150]):
        for k, (v, lab) in enumerate(Q1V):
            rs = [find(d["rows"], variant=v, N=n, damage="D1", wallHp=hp) for n in SWARM]
            ok = [r["breachShare"] * r["n"] >= 10 for r in rs]
            band(ax, [r["wreckIfAnyP10"] if o else None for r, o in zip(rs, ok)], [r["wreckIfAnyP90"] if o else None for r, o in zip(rs, ok)], k)
            plot_line(ax, [r["wreckIfAnyMedian"] if o else None for r, o in zip(rs, ok)], k, lab, ls="--" if v.startswith("r2") else "-")
        ax.set_ylim(0, 26)
        ax.set_title(f"Wall {hp} HP", loc="left", fontsize=9)
        swarm_axis(ax, label="Monsters in the raid (each monster's HP)")
        clean(ax)
    axes[0].set_ylabel("Seconds after first contact", fontsize=8.5)
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=2, fontsize=7.8, bbox_to_anchor=(0.5, 0.005))
    save(fig, "r3_q1_wreck_time.png")


def q1_stepups(d):
    bins = ["0", "0-0.1", "0.1-0.2", "0.2-0.3", "0.3-0.5", "0.5-1"]
    names = ["on arrival", "0–0.1 s", "0.1–0.2 s", "0.2–0.3 s (incl. 0.3)", "0.3–0.5 s", "0.5–1 s"]
    cols = ["#14467e", "#2c6fbf", "#5f97d8", "#93bce9", "#f2a37a", "#c4471d"]
    fig, axes = plt.subplots(1, 3, figsize=(11.5, 4.8), gridspec_kw={"width_ratios": [1.25, 1.25, 1]})
    fig.subplots_adjust(left=0.06, right=0.98, top=0.79, bottom=0.27, wspace=0.28)
    heading(fig, "R3-Q1c. Step-ups: how long after arriving does the new striker hit?",
            "D1, wall 300 HP, 100 runs per point; all step-ups of all runs pooled. A step-up = a pusher walking into the spot of a striker that died.")
    for ax, v, title in [(axes[0], "new-a", "Decided (a): takes over the clock"), (axes[1], "new-b", "Rejected (b): at least 0.3 s after arriving")]:
        for i, n in enumerate(SWARM):
            r = find(d["rows"], variant=v, N=n, damage="D1", wallHp=300)
            left = 0.0
            for b, c in zip(bins, cols):
                w = 100 * (r["stepUpDelayBins"][b] or 0)
                ax.barh(i, w, left=left, color=c, height=0.62, edgecolor="white", linewidth=1.5)
                if w >= 7:
                    ax.text(left + w / 2, i, f"{w:.0f}", ha="center", va="center", fontsize=7, color=INK if c in ("#93bce9", "#f2a37a") else "white")
                left += w
        ax.set_yticks(range(len(SWARM)))
        ax.set_yticklabels([f"N = {n}" for n in SWARM], fontsize=8)
        ax.invert_yaxis()
        ax.set_xlim(0, 100)
        ax.set_xlabel("Share of step-ups (%)", fontsize=8)
        ax.set_title(title, loc="left", fontsize=9)
        ax.grid(axis="y", visible=False)
        clean(ax)
    ax = axes[2]
    for k, hp in enumerate([300, 150]):
        rs = [find(d["paired"], N=n, damage="D1", wallHp=hp) for n in SWARM]
        plot_line(ax, [r["diffMedian"] for r in rs], k, f"wall {hp} HP · median")
        plot_line(ax, [r["diffMean"] for r in rs], k, f"wall {hp} HP · mean", ls=":")
    ax.set_ylim(0, 1.2)
    ax.set_title("First wreck: (b) later than (a) by", loc="left", fontsize=9)
    ax.set_ylabel("Seconds, same seed, both wrecked", fontsize=8)
    swarm_axis(ax)
    clean(ax)
    ax.legend(fontsize=7, loc="upper left")
    fig.legend([Patch(color=c) for c in cols], names, loc="lower center", ncol=6, fontsize=7.8, bbox_to_anchor=(0.36, 0.005),
               title="Delay from arrival to first hit", title_fontsize=7.8)
    save(fig, "r3_q1_stepup_delay.png")


def q1():
    d = load("r3_q1")
    q1_breach(d)
    q1_wreck_time(d)
    q1_stepups(d)

# ---------------------------------------------------------------- scenes (any layout)
STRIKE = "#c4471d"
PUSH = "#f2a37a"
INSIDE = "#7b3fa0"


def draw_scene(ax, sn, pad=6, frame=None):
    rows = sn["rows"]
    W, H = sn["w"], sn["h"]
    mons = sn["monsters"]
    if frame is None:
        xs = [m["x"] for m in mons] + [0, W - 1]
        ys = [m["y"] for m in mons] + [0, H - 1]
        x0, x1 = max(min(xs) - 1, -pad), min(max(xs) + 1, W - 1 + pad)
        y0, y1 = max(min(ys) - 1, -pad), min(max(ys) + 1, H - 1 + pad)
    else:
        x0, x1, y0, y1 = frame
    ax.set_aspect("equal")
    ax.set_xlim(x0 - 0.5, x1 + 0.5)
    ax.set_ylim(y1 + 0.5, y0 - 0.5)  # y down: the top of the picture is the machine's front
    ax.grid(False)
    for side in ax.spines.values():
        side.set_visible(False)
    ax.set_xticks([])
    ax.set_yticks([])
    for v in range(x0, x1 + 2):
        ax.plot([v - 0.5, v - 0.5], [y0 - 0.5, y1 + 0.5], color=GRID, lw=0.4, zorder=0)
    for v in range(y0, y1 + 2):
        ax.plot([x0 - 0.5, x1 + 0.5], [v - 0.5, v - 0.5], color=GRID, lw=0.4, zorder=0)
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c == " ":
                continue
            if c in "GR":
                ax.add_patch(Rectangle((x - 0.5, y - 0.5), 1, 1, color="#b9b2a3", lw=0, zorder=1))
            elif c not in "#TMD":
                ax.add_patch(Rectangle((x - 0.5, y - 0.5), 1, 1, color="#f4f1ea", lw=0, zorder=1))
                if c == "s":
                    ax.add_patch(Rectangle((x - 0.42, y - 0.42), 0.84, 0.84, fill=False, ec="#b9a37a", lw=0.8, zorder=1))
    for w in sn["walls"]:
        if w["intact"]:
            if w["door"]:
                col = "#d9c08a" if w["open"] else "#9c7a3c"
                ax.add_patch(Rectangle((w["x"] - 0.5, w["y"] - 0.5), 1, 1, color=col, lw=0, zorder=2))
            else:
                frac = w["hp"] / max(1, max(ww["hp"] for ww in sn["walls"]) or 1)
                shade = "#8a8a8a" if frac > 0.66 else ("#5f5f5f" if frac > 0.33 else "#333333")
                ax.add_patch(Rectangle((w["x"] - 0.5, w["y"] - 0.5), 1, 1, color=shade, lw=0, zorder=2))
        else:
            ax.add_patch(Rectangle((w["x"] - 0.45, w["y"] - 0.45), 0.9, 0.9, fill=False, ec="#b04020", hatch="////", lw=0.8, zorder=2))
        if w["turret"]:
            mk = "o" if w["turret"] == "basic" else "P"
            ax.plot(w["x"], w["y"], marker=mk, ms=9, color=INK, markeredgecolor="white", markeredgewidth=1.3, zorder=5)
    for o in sn["otters"]:
        ax.plot(o["x"], o["y"], marker="o", ms=9, color=SERIES[0] if not o["down"] else "#bbbbbb", markeredgecolor="white",
                markeredgewidth=1.2, zorder=5)
    for m in mons:
        r = m["role"]
        if m["inside"]:
            if r == "otter":
                ax.plot(m["x"], m["y"], marker="D", ms=6.5, color=INSIDE, markeredgecolor="white", markeredgewidth=0.8, zorder=4)
            elif r in ("strike", "push", "toFan", "stepUp"):
                ax.add_patch(Rectangle((m["x"] - 0.33, m["y"] - 0.33), 0.66, 0.66, color=INSIDE, lw=0, zorder=4))
            else:
                ax.plot(m["x"], m["y"], marker="o", ms=5.5, color=INSIDE, zorder=4)
        elif r in ("strike", "stepUp"):
            ax.add_patch(Rectangle((m["x"] - 0.38, m["y"] - 0.38), 0.76, 0.76, color=STRIKE, lw=0, zorder=4))
        elif r == "push":
            ax.add_patch(Rectangle((m["x"] - 0.3, m["y"] - 0.3), 0.6, 0.6, color=PUSH, lw=0, zorder=4))
        elif r == "wait":
            ax.plot(m["x"], m["y"], marker="x", ms=6, color=INK, zorder=4)
        else:
            ax.plot(m["x"], m["y"], marker="o", ms=4.5, color=INK2, zorder=4)
    a = math.radians(sn["alarmAngleDeg"])
    cx, cy = (W - 1) / 2, (H - 1) / 2
    R = max(W, H) / 2 + 2.5
    ax.add_patch(FancyArrowPatch((cx + math.cos(a) * (R + 2), cy + math.sin(a) * (R + 2)), (cx + math.cos(a) * R, cy + math.sin(a) * R),
                                 arrowstyle="-|>", mutation_scale=12, color=INK2, lw=1.2, zorder=6))


def scene_legend(fig, extra=()):
    handles = [
        Patch(color="#8a8a8a", label="Wall (darker = more damage)"),
        Patch(fill=False, ec="#b04020", hatch="////", label="Wrecked wall"),
        Line2D([], [], marker="o", ls="", ms=8, color=INK, markeredgecolor="white", label="Basic turret"),
        Line2D([], [], marker="o", ls="", ms=8, color=SERIES[0], markeredgecolor="white", label="Otter"),
        Patch(color=STRIKE, label="Striker at a wall (stayed outside)"),
        Patch(color=PUSH, label="Pusher (stayed outside)"),
        Line2D([], [], marker="o", ls="", ms=4.5, color=INK2, label="Walking outside"),
        Line2D([], [], marker="o", ls="", ms=5.5, color=INSIDE, label="Went in: heading for an otter"),
        Line2D([], [], marker="D", ls="", ms=6, color=INSIDE, markeredgecolor="white", label="Went in: striking an otter"),
        *extra,
    ]
    fig.legend(handles=handles, loc="lower center", ncol=3, fontsize=7.3, bbox_to_anchor=(0.5, 0.022))


# ---------------------------------------------------------------- Q2
ENTRY_LINES = [("none-in", "nobody goes in"), ("p0.5-D4", "pNear 0.5 · D 4 tiles"), ("p0.7-D7", "pNear 0.7 · D 7 (middle)"),
               ("p0.9-D10", "pNear 0.9 · D 10"), ("all-in", "everyone goes in (round 2's goInside)")]


def q2_entry(d):
    fig, axes = plt.subplots(1, 3, figsize=(11, 4.6), sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.79, bottom=0.27, wspace=0.08)
    heading(fig, "R3-Q2a. Who goes in through a hole: share of the live monsters outside that go in, per hole",
            "Chance p(d) = pNear × max(0, 1 − d/D), d = walking distance to the hole in tiles; one roll per monster per hole. "
            "D1, wall 150 HP, decided first strike; 100 runs per point; all holes of all raids.")
    for ax, pn in zip(axes, [0.5, 0.7, 0.9]):
        for k, D in enumerate([4, 7, 10]):
            ys = [find(d["rows"], entry=f"p{pn}-D{D}", N=n, damage="D1", wallHp=150)["wentInShareOfOutside"] for n in SWARM]
            plot_line(ax, [100 * y for y in ys], k, f"D = {D} tiles")
        if pn == 0.7:
            ys = [find(d["rows"], entry="halving-p0.7-D7", N=n, damage="D1", wallHp=150)["wentInShareOfOutside"] for n in SWARM]
            plot_line(ax, [100 * y for y in ys], 3, "halving every 3.5 tiles (smooth)", ls=":")
        ax.set_ylim(0, 80)
        ax.set_title(f"pNear = {pn}", loc="left", fontsize=9)
        swarm_axis(ax, label="Monsters in the raid")
        clean(ax)
    axes[0].set_ylabel("Went in (% of live monsters outside)", fontsize=8.5)
    h, l = axes[1].get_legend_handles_labels()
    fig.legend(h, l, loc="lower center", ncol=4, fontsize=7.8, bbox_to_anchor=(0.5, 0.005))
    save(fig, "r3_q2_entry_share.png")


def q2_danger(d):
    fig, axes = plt.subplots(2, 3, figsize=(11.5, 7.2), sharex=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.86, bottom=0.17, wspace=0.25, hspace=0.3)
    heading(fig, "R3-Q2b. After the first hole: danger inside and pressure on the walls (D1)",
            "Only raids with a hole (a wreck that opens a way inside; a fallen corner alone does not). Otters cannot be hurt here: "
            "'reaches an otter' is the danger signal. 100 runs per point.")
    metrics = [("reachShareOfBreached", "A monster reaches an otter\n(% of raids with a hole)", 100, (0, 105)),
               ("wrecksAfterFirstHoleMean", "Walls that fall after\nthe first hole (mean)", 1, (0, 5.5)),
               ("atWallsShareOfOutside5s", "Monsters outside still at the walls\n5 s after the hole (% of outside)", 100, (0, 105))]
    for row, hp in enumerate([150, 300]):
        for col, (key, lab, f, lim) in enumerate(metrics):
            ax = axes[row][col]
            for k, (e, name) in enumerate(ENTRY_LINES):
                ys = []
                for n in SWARM:
                    r = find(d["rows"], entry=e, N=n, damage="D1", wallHp=hp)
                    ok = r["breachedRuns"] >= 10 and r[key] is not None
                    ys.append(f * r[key] if ok else None)
                plot_line(ax, ys, k, name, ls="--" if e in ("none-in", "all-in") else "-")
            ax.set_ylim(*lim)
            ax.set_title(f"Wall {hp} HP", loc="left", fontsize=9)
            ax.set_ylabel(lab, fontsize=8)
            swarm_axis(ax)
            clean(ax)
    fig.text(0.5, 0.105, "Monsters in the raid (points with fewer than 10 raids with a hole left out)", ha="center", color=INK2, fontsize=8.3)
    h, l = axes[0][0].get_legend_handles_labels()
    fig.legend(h, l, loc="lower center", ncol=3, fontsize=7.8, bbox_to_anchor=(0.5, 0.005))
    save(fig, "r3_q2_after_hole.png")


def q2_scenes():
    d = load("r3_q2scenes")
    for sc in d["scenes"][:2]:
        sn = sc["snapshot"]
        fig, ax = plt.subplots(figsize=(7.2, 8.2))
        fig.subplots_adjust(left=0.02, right=0.98, top=0.86, bottom=0.17)
        h = sc["holes"]
        holes = "; ".join(f"{x['wentIn']} of {x['outsideLive']}" for x in h)
        heading(fig, f"Scene: {sc['N']} monsters, {sc['afterHole']} s after the first hole (wall {sc['wallHp']} HP)",
                f"Entry pNear 0.7, D 7 tiles; D1; seed {sc['seed']} (the most mixed of 100 seeds). Arrow = alarm direction.\n"
                f"Went in at each hole so far (of the live monsters outside): {holes}. Purple = went in; orange/red = stayed at the walls.")
        draw_scene(ax, sn, pad=7)
        scene_legend(fig)
        save(fig, f"r3_q2_scene_n{sc['N']}.png")


def q2():
    d = load("r3_q2")
    q2_entry(d)
    q2_danger(d)
    q2_scenes()


# ---------------------------------------------------------------- Q3
def mk(m):
    return None if m is None else (m["range"], m["minRange"], m["blastR"], m["damage"], m["intervalS"])


REF_M = (12, 3, 1, 30, 3)


def q3_rows(d, lo, m, dmg, key="rows"):
    return [next(r for r in d[key] if r["loadout"] == lo and r["N"] == n and r["damage"] == dmg and mk(r["mortar"]) == m) for n in SWARM]


def q3_breach(d):
    fig, axes = plt.subplots(1, 2, figsize=(11, 5.0), sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.8, bottom=0.3, wspace=0.08)
    heading(fig, "R3-Q3a. Mortar: share of raids that wreck a wall, against the baseline and a fifth basic turret",
            "D1, wall 300 HP, decided first strike, breach entry pNear 0.7 / D 7; 100 runs per point. Mortar settings: range / minimum range / "
            "blast radius r (r = 1 is 3×3) / damage per shell / interval; shell flight 1 s.")
    lines = [((12, 3, 1, 30, 3), "mortar 12 / 3 / r1 / 30 / 3 s (reference)"), ((12, 3, 1, 15, 4), "mortar 12 / 3 / r1 / 15 / 4 s"),
             ((12, 3, 1, 10, 5), "mortar 12 / 3 / r1 / 10 / 5 s (weakest)"), ((8, 3, 1, 30, 3), "mortar 8 / 3 / r1 / 30 / 3 s (short range)")]
    for ax, lo, title in [(axes[0], "pillar", "Mortar on a lone pillar at the deck centre (4,4)"), (axes[1], "face", "Mortar on the north face wall (4,0)")]:
        plot_line(ax, [100 * r["breachShare"] for r in q3_rows(d, "base", None, "D1")], 0, "4 basic turrets (baseline)", ls="--")
        plot_line(ax, [100 * r["breachShare"] for r in q3_rows(d, "fifth", None, "D1")], 1, "+ a fifth basic turret on (4,0)", ls="--")
        for k, (m, lab) in enumerate(lines[:3]):
            plot_line(ax, [100 * r["breachShare"] for r in q3_rows(d, lo, m, "D1")], k + 2, "4 basic + " + lab)
        m, lab = lines[3]
        ys = [100 * r["breachShare"] for r in q3_rows(d, lo, m, "D1")]
        ax.plot(range(len(ys)), ys, color=INK2, ls="-.", marker="X", markeredgecolor="white", markeredgewidth=1.0,
                label="4 basic + " + lab)
        ax.set_ylim(-4, 104)
        ax.set_title(title, loc="left", fontsize=9)
        swarm_axis(ax, label="Monsters in the raid (each monster's HP)")
        clean(ax)
    axes[0].set_ylabel("Raids with a wrecked wall (%)", fontsize=8.5)
    fig.legend(*axes[1].get_legend_handles_labels(), loc="lower center", ncol=2, fontsize=7.8, bbox_to_anchor=(0.5, 0.005))
    save(fig, "r3_q3_breach_share.png")


def q3_stats(d):
    fig, axes = plt.subplots(1, 3, figsize=(11.5, 4.7))
    fig.subplots_adjust(left=0.06, right=0.98, top=0.79, bottom=0.3, wspace=0.3)
    heading(fig, "R3-Q3b. Mortar: monsters hit per shell, share of kills, and idle time",
            "D1, wall 300 HP, 100 runs per point. Idle = ready to fire but no target, as a share of the time after first contact.")
    ax = axes[0]
    for k, (m, lab) in enumerate([((12, 3, 1, 30, 3), "r = 1 (3×3)"), ((12, 3, 2, 30, 3), "r = 2 (5×5)")]):
        plot_line(ax, [r["hitsPerShell"] for r in q3_rows(d, "pillar", m, "D1")], k, f"pillar · {lab}")
        plot_line(ax, [r["hitsPerShell"] for r in q3_rows(d, "face", m, "D1")], k, f"face · {lab}", ls=":")
    ax.set_title("Monsters hit per shell", loc="left", fontsize=9)
    ax.set_ylim(0, 10)
    ax.legend(fontsize=7, loc="upper left")
    ax = axes[1]
    for k, (m, lab) in enumerate([((12, 3, 1, 30, 3), "30 / 3 s"), ((12, 3, 1, 15, 4), "15 / 4 s"), ((12, 3, 1, 10, 5), "10 / 5 s")]):
        plot_line(ax, [100 * r["mortarKillShare"] for r in q3_rows(d, "pillar", m, "D1")], k, f"pillar · {lab}")
    ax.set_title("Mortar's share of kills (%)", loc="left", fontsize=9)
    ax.set_ylim(0, 80)
    ax.legend(fontsize=7, loc="upper left")
    ax = axes[2]
    for k, rg in enumerate([8, 10, 12, 14]):
        plot_line(ax, [100 * (r["idleShare"] or 0) for r in q3_rows(d, "face", (rg, 3, 1, 30, 3), "D1")], k, f"face wall · range {rg}")
    ax.set_title("Face-wall mortar idle (% of time)", loc="left", fontsize=9)
    ax.set_ylim(0, 80)
    ax.legend(fontsize=7, loc="center right")
    for ax in axes:
        swarm_axis(ax, label="Monsters in the raid")
        clean(ax)
    save(fig, "r3_q3_mortar_stats.png")


def q3_coarse():
    d = load("r3_q3coarse")
    combos = [(dm, iv) for dm in [15, 30, 45] for iv in [2, 3, 4]]
    fig, axes = plt.subplots(2, 4, figsize=(12, 6.4), sharex=True, sharey=True)
    fig.subplots_adjust(left=0.07, right=0.9, top=0.84, bottom=0.14, wspace=0.08, hspace=0.32)
    heading(fig, "R3-Q3c. Mortar coarse sweep: share of raids that wreck a wall (30 runs per cell, D1, wall 300 HP)",
            "Minimum range 3 (2 and 4 change little; see the JSON). Baseline without a mortar: 97% (N = 12) and 100% (N = 48); "
            "with a fifth basic turret: 57% and 70%.")
    im = None
    for row, r_ in enumerate([1, 2]):
        col = 0
        for lo in ["pillar", "face"]:
            for n in [12, 48]:
                ax = axes[row][col]
                grid = []
                for rg in [8, 10, 12, 14]:
                    line = []
                    for dm, iv in combos:
                        rr = next(x for x in d["rows"] if x["loadout"] == lo and x["N"] == n and mk(x["mortar"]) == (rg, 3, r_, dm, iv))
                        line.append(100 * rr["breachShare"])
                    grid.append(line)
                im = ax.imshow(grid, cmap="Blues", vmin=0, vmax=100, aspect="auto")
                for i, line in enumerate(grid):
                    for j, v in enumerate(line):
                        ax.text(j, i, f"{v:.0f}", ha="center", va="center", fontsize=6.3, color="white" if v > 55 else INK)
                ax.set_title(f"{lo} · N = {n} · r = {r_}", loc="left", fontsize=8.5)
                ax.set_yticks(range(4))
                ax.set_yticklabels([8, 10, 12, 14], fontsize=7.5)
                ax.set_xticks(range(len(combos)))
                ax.set_xticklabels([f"{dm}\n{iv}s" for dm, iv in combos], fontsize=6.5)
                ax.grid(False)
                col += 1
        axes[row][0].set_ylabel("Range (tiles)", fontsize=8)
    fig.text(0.48, 0.05, "Damage per shell / interval", ha="center", color=INK2, fontsize=8.5)
    cax = fig.add_axes([0.92, 0.2, 0.015, 0.6])
    cb = fig.colorbar(im, cax=cax)
    cb.set_label("Raids with a wrecked wall (%)", fontsize=8)
    save(fig, "r3_q3_coarse.png")


def q3():
    d = load("r3_q3")
    q3_breach(d)
    q3_stats(d)
    q3_coarse()


# ---------------------------------------------------------------- Q4
Q4N = [12, 24, 48]
SET_LINES = [("corners", "4 corner turrets"), ("mortar", "+ mortar at (11,13)"), ("inside", "+ 2 inside turrets (8,11), (17,11)")]


def q4_find(d, **f):
    out = [r for r in d["rows"] if all(r[k] == v for k, v in f.items())]
    assert len(out) == 1, (f, len(out))
    return out[0]


def q4_series(d, key, scale=1.0, **f):
    return [None if q4_find(d, N=n, **f)[key] is None else scale * q4_find(d, N=n, **f)[key] for n in Q4N]


def q4_axis(ax, label="Monsters in the raid"):
    ax.set_xticks(range(len(Q4N)))
    ax.set_xticklabels([f"{n}\n({600 / n:g} HP)" for n in Q4N], fontsize=7.5)
    ax.set_xlim(-0.3, len(Q4N) - 0.7)
    ax.set_xlabel(label, fontsize=8)


def q4_grid(d, key, title, sub, ylabel, fname, scale=1.0, ylim=None, entry="mid", wall=150):
    fig, axes = plt.subplots(2, 2, figsize=(10.5, 7.6), sharey=True)
    fig.subplots_adjust(left=0.08, right=0.98, top=0.86, bottom=0.17, wspace=0.08, hspace=0.42)
    heading(fig, title, sub)
    for i, alarm in enumerate(["east", "random"]):
        for j, orders in enumerate(["hold", "retreat"]):
            ax = axes[i][j]
            for k, (st, lab) in enumerate(SET_LINES):
                plot_line(ax, q4_series(d, key, scale, layout="rooms", wallHp=wall, alarm=alarm, entry=entry, orders=orders, turrets=st), k,
                          "rooms · " + lab)
            for k, (st, lab) in enumerate(SET_LINES[:2]):
                plot_line(ax, q4_series(d, key, scale, layout="empty", wallHp=wall, alarm=alarm, entry=entry, orders=orders, turrets=st), k,
                          "empty interior · " + lab, ls=":")
            ax.set_title(f"{'Hold the steps' if orders == 'hold' else 'Retreat to the hall'} · alarm "
                         f"{'from the east' if alarm == 'east' else 'at random'}", loc="left", fontsize=9)
            if ylim:
                ax.set_ylim(*ylim)
            q4_axis(ax)
            clean(ax)
        axes[i][0].set_ylabel(ylabel, fontsize=8.5)
    fig.legend(*axes[0][0].get_legend_handles_labels(), loc="lower center", ncol=3, fontsize=7.6, bbox_to_anchor=(0.5, 0.01))
    save(fig, fname)


def q4_kills(d):
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.9), sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.8, bottom=0.27, wspace=0.08)
    heading(fig, "R3-Q4c. Kills inside the machine, by who made them (rooms layout)",
            "Mean per raid, 100 runs per bar. N = 24 (25 HP each), D1, wall 150 HP, breach entry pNear 0.7 / D 7.")
    who = [("killsInsideOtterMean", "otters", 0), ("killsInsideTurretMean", "basic turrets", 1), ("killsInsideMortarMean", "mortar", 2)]
    for ax, alarm in zip(axes, ["east", "random"]):
        labels = []
        x = 0
        for orders in ["hold", "retreat"]:
            for st, lab in SET_LINES:
                r = q4_find(d, layout="rooms", N=24, wallHp=150, alarm=alarm, entry="mid", orders=orders, turrets=st)
                bottom = 0
                for key, name, k in who:
                    v = r[key]
                    ax.bar(x, v, bottom=bottom, width=0.62, color=SERIES[k], edgecolor="white", linewidth=1.5,
                           label=name if x == 0 else None)
                    bottom += v
                ax.text(x, bottom + 0.1, f"{bottom:.1f}", ha="center", va="bottom", fontsize=7.2, color=INK2)
                labels.append(f"{orders}\n{st}")
                x += 1
        ax.set_xticks(range(len(labels)))
        ax.set_xticklabels(labels, fontsize=7.4)
        ax.set_title(f"Alarm {'from the east' if alarm == 'east' else 'at random'}", loc="left", fontsize=9)
        clean(ax)
    axes[0].set_ylabel("Monsters killed inside (mean per raid)", fontsize=8.5)
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=3, fontsize=8, bbox_to_anchor=(0.5, 0.01))
    save(fig, "r3_q4_kills_inside.png")


def q4_scenes(d):
    fig, axes = plt.subplots(1, 2, figsize=(12, 6.6))
    fig.subplots_adjust(left=0.01, right=0.99, top=0.84, bottom=0.2, wspace=0.03)
    sc = d["scenes"]
    s0 = sc[0]
    heading(fig, f"R3-Q4d. The rooms layout {s0['afterHole']} s after the first hole: hold against retreat (one raid, seed {s0['seed']})",
            f"N = {s0['N']}, D1, wall {s0['wallHp']} HP, alarm from the east (arrow), breach entry pNear 0.7 / D 7, corner turrets + mortar. "
            "Light brown = open door, dark brown = closed door. Grey otter = down.")
    for ax, s in zip(axes, sc):
        sn = s["snapshot"]
        draw_scene(ax, sn, pad=3, frame=(-2, sn["w"] + 5, -2, sn["h"] + 1))
        ax.set_title(f"{'Hold the steps' if s['orders'] == 'hold' else 'Retreat to the hall'} · t = {sn['t']:.1f} s", loc="left", fontsize=9)
    scene_legend(fig, extra=(Line2D([], [], marker="P", ls="", ms=8, color=INK, markeredgecolor="white", label="Mortar"),
                             Patch(color="#9c7a3c", label="Closed door"), Patch(color="#d9c08a", label="Open door"),
                             Patch(color=INSIDE, label="Went in: striking a door or wall")))
    save(fig, "r3_q4_scenes.png")


def q4():
    d = load("r3_q4")
    q4_grid(d, "ottersDownMean", "R3-Q4a. Otters down per raid (of 4), rooms layout against an empty interior",
            "Mean of 100 runs. D1, wall 150 HP, breach entry pNear 0.7 / D 7, decided first strike. "
            "Retreat = all otters walk to the central hall 2 s after the first hole.", "Otters down (mean per raid)",
            "r3_q4_otters_down.png", ylim=(-0.1, 4.1))
    q4_grid(d, "hallReachedMean", "R3-Q4b. Monsters that reach the central hall, per raid",
            "Mean of 100 runs. D1, wall 150 HP, breach entry pNear 0.7 / D 7. The hall is the rooms layout's central hall in both layouts.",
            "Monsters reaching the hall (mean)", "r3_q4_hall.png")
    q4_kills(d)
    q4_scenes(d)



QUESTIONS = {"q1": q1, "q2": q2, "q3": q3, "q4": q4}


def main():
    setup(LABELS)
    want = sys.argv[1:] or list(QUESTIONS)
    for q in want:
        QUESTIONS[q]()


if __name__ == "__main__":
    main()
