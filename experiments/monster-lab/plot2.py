"""Draw the round-2 monster-lab charts and scene pictures from results/r2_*.json.

    python3 experiments/monster-lab/plot2.py                         # English charts into charts/
    python3 experiments/monster-lab/plot2.py --labels L.json --out D  # same charts with another label set

Needs matplotlib. Shares the look of plot.py (round 1).
"""
import argparse
import json
import math
import os
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.lines import Line2D  # noqa: E402
from matplotlib.patches import Patch, Rectangle, FancyArrowPatch  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from plot import AXIS, BLUE, GRID, INK, INK2, SERIES, clean, setup  # noqa: E402

PUSH_COLORS = {"P0": SERIES[0], "P1": SERIES[1], "P2": SERIES[2]}
CREW_SERIES = [("repair", None, SERIES[0]), ("shoot", 0.5, SERIES[1]), ("shoot", 0.25, SERIES[2]), ("shoot", 0.1, SERIES[3])]
SWARM = [6, 12, 24, 48]

LABELS = {
    "_font": "DejaVu Sans",
    "assumed": "All numbers are lab assumptions, not game rules.",
    "x_swarm": "Monsters in the raid (same total HP 600)",
    "P0": "P0 · no push (old reading)",
    "P1": "P1 · push, square root, max 3×",
    "P2": "P2 · push, linear +0.25 each, max 3×",
    "D1": "D1 · every monster hits for 10",
    "D2": "D2 · wall damage shrinks with HP",
    "band": "shaded: 10th–90th percentile",
    # r2_1
    "r1_title": "R2-1. Anchored fight: share of raids that wreck at least one wall",
    "r1_sub": "Lever down at the alarm; 4 corner turrets + 3 otters on firing steps; same total monster HP (600); 100 runs per point.",
    "r1_y": "Raids with a wrecked wall (%)",
    "r1_zero": "0% for all three variants",
    "hpcol": "Wall {hp} HP",
    # r2_2
    "r2_title": "R2-2. Anchored fight, D1: when a wall does fall, how soon after first contact?",
    "r2_sub": "Only runs that wrecked a wall (their share is in R2-1; points with fewer than 10 such runs are left out). Median and 10th–90th percentile.",
    "r2_y": "Seconds from first contact to the first wreck",
    # r2_3
    "r4_title": "R2-3. Crowds: how hard strikers hit, and did the lines disappear?",
    "r4_sub": "Anchored fight, D1, wall 300 HP, 100 runs per point.",
    "r4_mult": "Mean push multiplier per wall hit",
    "r4_crowd": "Largest crowd, median run\n(striker + pushers)",
    "r4_wait": "Monsters waiting outside any place\n(largest at one time, mean of runs)",
    "r4_zero": "0 in every run\n(all three variants)",
    "r4_same": "P1 and P2 crowds are the same\n(the curve does not change movement)",
    "r4_walk": "Monsters walking after contact\n(mean per moment)",
    # r2_4
    "r5_title": "R2-4. Raid length, walls lost and who kills (push P1, wall 300 HP)",
    "r5_sub": "Anchored fight, 100 runs per point. Otters cannot be hurt in this lab, so raids that breach still end.",
    "r5_raid": "Raid length after contact (s, median)",
    "r5_walls": "Walls wrecked (mean)",
    "r5_otter": "Kills made by otters (%)",
    # r2_5
    "r6_title": "R2-5. Chase: seconds from first contact to the first wrecked wall",
    "r6_sub": "Machine folds 5 s, then runs at 1.5 tiles/s; turrets cannot fire; alarm from a random direction; 100 runs per point. "
              "Every run wrecked a wall (no stall). The three shooting lines lie almost on top of each other.",
    "r6_on": "Crowds push clinging strikers",
    "r6_off": "Crowds do not push while moving",
    "r6_y": "Seconds after first contact",
    "repair": "3 otters repair (work clothes)",
    "shoot": "3 otters shoot · moving shots ×{m}",
    # r2_6
    "r7_title": "R2-6. Chase: what the shooting crew achieves before the first wreck",
    "r7_sub": "Same chases as R2-5 (D1, push on). Left: kills by otters. Right: seconds bought over the repairing crew (median).",
    "r7_kills": "Monsters killed by otters before the wreck (mean)",
    "r7_gain": "Shoot minus repair, median seconds to the wreck",
    # r2_7
    "r8_title": "R2-7. Two lab-only choices that move the results (push P1, D1)",
    "r8_sub": "Left: the first hit comes 1 s after a monster takes a strike spot (base) or at once. Wall 300 HP. "
              "Right: after a straight wall falls, monsters keep going to the nearest place (base) or all head for the otters. Wall 150 HP.",
    "r8_a": "Raids with a wrecked wall (%), wall 300 HP",
    "r8_b": "Raids where a monster reaches an otter (%), wall 150 HP",
    "fh30": "First hit after 1 s (base)",
    "fh1": "First hit at once",
    "np": "After a breach: nearest place (base)",
    "gi": "After a breach: everyone goes inside",
    # scenes
    "sc_title": "Scene: {n} monsters, push P1, {t:g} s after first contact",
    "sc_sub": "Seed 1000; D1 (each monster {hp:g} HP, hits for 10); wall 300 HP. Numbers on strikers: crowd size → multiplier.",
    "sc_wall": "Wall (darker = more damage)",
    "sc_wreck": "Wrecked wall",
    "sc_turret": "Turret (corner wall)",
    "sc_otter": "Otter on a firing step",
    "sc_strike": "Striker",
    "sc_push": "Pusher (line to its striker)",
    "sc_walk": "Walking",
    "sc_wait": "Waiting, no place",
    "sc_alarm": "alarm\ndirection",
}


def heading(fig, L, title, sub, **fmt):
    fig.text(0.012, 0.985, L[title].format(**fmt), ha="left", va="top", fontsize=11.5, fontweight="bold", color=INK)
    fig.text(0.012, 0.938, L[sub].format(**fmt), ha="left", va="top", fontsize=8.3, color=INK2, wrap=True)
    fig.text(0.988, 0.006, L["assumed"], ha="right", va="bottom", fontsize=7, color=INK2)


def load(name):
    with open(os.path.join(HERE, "results", f"{name}.json"), encoding="utf-8") as f:
        return json.load(f)


def save(fig, out, name):
    os.makedirs(out, exist_ok=True)
    fig.savefig(os.path.join(out, name), dpi=200)
    plt.close(fig)
    print("wrote", os.path.join(out, name))


def xs_pos():
    return list(range(len(SWARM)))


def swarm_axis(ax, L, label=True):
    ax.set_xticks(xs_pos())
    ax.set_xticklabels([f"{n}\n({600 // n if 600 % n == 0 else 600 / n:g} HP)" for n in SWARM], fontsize=8)
    ax.set_xlim(-0.3, len(SWARM) - 0.7)
    if label:
        ax.set_xlabel(L["x_swarm"])


def plot_line(ax, ys, color, label, ls="-", marker="o"):
    pts = [(i, y) for i, y in enumerate(ys) if y is not None]
    if not pts:
        return
    ax.plot([p[0] for p in pts], [p[1] for p in pts], color=color, label=label, ls=ls, marker=marker,
            markeredgecolor="white", markeredgewidth=1.0, solid_capstyle="round")


def band(ax, lo, hi, color):
    pts = [(i, a, b) for i, (a, b) in enumerate(zip(lo, hi)) if a is not None]
    if len(pts) < 1:
        return
    top = []
    for i, a, b in pts:
        top.append(b if b is not None else ax.get_ylim()[1] * 10)
    ax.fill_between([p[0] for p in pts], [p[1] for p in pts], top, color=color, alpha=0.14, lw=0)


def rows_a(e, **f):
    out = []
    for n in SWARM:
        r = next(r for r in e["rows"] if r["N"] == n and all(r[k] == v for k, v in f.items()))
        out.append(r)
    return out


# ---------------------------------------------------------------- charts
def r1(L, out):
    e = load("r2_a")
    fig, axes = plt.subplots(2, 3, figsize=(11, 6.6), sharex=True, sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.85, bottom=0.17, wspace=0.08, hspace=0.22)
    heading(fig, L, "r1_title", "r1_sub")
    for row, dmg in enumerate(["D1", "D2"]):
        for col, hp in enumerate([150, 300, 600]):
            ax = axes[row][col]
            for p in ["P0", "P1", "P2"]:
                rs = rows_a(e, damage=dmg, push=p, wallHp=hp)
                plot_line(ax, [100 * r["breachShare"] for r in rs], PUSH_COLORS[p], L[p])
            ax.set_ylim(-4, 104)
            if all(r["breachShare"] == 0 for p in ["P0", "P1", "P2"] for r in rows_a(e, damage=dmg, push=p, wallHp=hp)):
                ax.text(1.5, 12, L["r1_zero"], ha="center", va="bottom", fontsize=8, color=INK2)
            ax.set_title(f'{L["hpcol"].format(hp=hp)} · {dmg}', loc="left", fontsize=9)
            swarm_axis(ax, L, label=False)
            clean(ax)
        axes[row][0].set_ylabel(L["r1_y"], fontsize=8.5)
        axes[row][0].text(-0.27, 0.5, L[dmg], transform=axes[row][0].transAxes, rotation=90, va="center", ha="center",
                          fontsize=8.5, color=INK, fontweight="bold")
    fig.text(0.5, 0.075, L["x_swarm"], ha="center", color=INK2, fontsize=9)
    fig.legend(*axes[0][0].get_legend_handles_labels(), loc="lower center", ncol=3, fontsize=8, bbox_to_anchor=(0.5, 0.005))
    save(fig, out, "r2_1_anchored_breach_share.png")


def r2(L, out):
    e = load("r2_a")
    fig, axes = plt.subplots(1, 2, figsize=(10, 4.8), sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.8, bottom=0.25, wspace=0.08)
    heading(fig, L, "r2_title", "r2_sub")
    for ax, hp in zip(axes, [150, 300]):
        for p in ["P0", "P1", "P2"]:
            rs = rows_a(e, damage="D1", push=p, wallHp=hp)
            ok = [r["breachShare"] * r["n"] >= 10 for r in rs]
            med = [r["wreckIfAnyMedian"] if k else None for r, k in zip(rs, ok)]
            lo_ = [r["wreckIfAnyP10"] if k else None for r, k in zip(rs, ok)]
            hi_ = [r["wreckIfAnyP90"] if k else None for r, k in zip(rs, ok)]
            ax.set_ylim(0, 40)
            band(ax, lo_, hi_, PUSH_COLORS[p])
            plot_line(ax, med, PUSH_COLORS[p], L[p])
        ax.set_ylim(0, 40)
        ax.set_title(L["hpcol"].format(hp=hp), loc="left")
        swarm_axis(ax, L)
        clean(ax)
    axes[0].set_ylabel(L["r2_y"])
    handles = [Line2D([], [], color=PUSH_COLORS[p], marker="o", markeredgecolor="white", label=L[p]) for p in ["P0", "P1", "P2"]]
    handles.append(Patch(color=INK2, alpha=0.18, label=L["band"]))
    fig.legend(handles=handles, loc="lower center", ncol=4, fontsize=8, bbox_to_anchor=(0.5, 0.01))
    save(fig, out, "r2_2_anchored_wreck_time.png")


def r4(L, out):
    e = load("r2_a")
    fig, axes = plt.subplots(1, 4, figsize=(12, 4.4))
    fig.subplots_adjust(left=0.05, right=0.99, top=0.76, bottom=0.25, wspace=0.32)
    heading(fig, L, "r4_title", "r4_sub")
    keys = [("meanMult", "r4_mult", (0.9, 3.1)), ("maxCrowdMedian", "r4_crowd", (0, 9.5)),
            ("waitMaxMean", "r4_wait", None), ("walkMeanMean", "r4_walk", None)]
    for ax, (k, lab, yl) in zip(axes, keys):
        for p in ["P0", "P1", "P2"]:
            rs = rows_a(e, damage="D1", push=p, wallHp=300)
            plot_line(ax, [r[k] for r in rs], PUSH_COLORS[p], L[p])
        if yl:
            ax.set_ylim(*yl)
        else:
            ax.set_ylim(bottom=0)
        ax.set_title(L[lab], loc="left", fontsize=8.5)
        swarm_axis(ax, L, label=False)
        clean(ax)
    axes[2].set_ylim(-0.05, 1)
    axes[2].text(1.5, 0.5, L["r4_zero"], ha="center", va="center", fontsize=8, color=INK2)
    axes[1].text(1.5, 2.3, L["r4_same"], ha="center", va="center", fontsize=7.5, color=INK2)
    axes[0].axhline(3, color=INK2, ls=(0, (4, 3)), lw=0.9)
    axes[0].text(len(SWARM) - 0.75, 3.0, "cap 3×", ha="right", va="bottom", fontsize=7.5, color=INK2)
    fig.text(0.5, 0.135, L["x_swarm"], ha="center", color=INK2, fontsize=9)
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=3, fontsize=8, bbox_to_anchor=(0.5, 0.005))
    save(fig, out, "r2_3_crowds.png")


def r5(L, out):
    e = load("r2_a")
    fig, axes = plt.subplots(1, 3, figsize=(11, 4.4))
    fig.subplots_adjust(left=0.06, right=0.99, top=0.78, bottom=0.25, wspace=0.25)
    heading(fig, L, "r5_title", "r5_sub")
    styles = {"D1": ("-", SERIES[1]), "D2": ("--", SERIES[1])}
    for dmg in ["D1", "D2"]:
        rs = rows_a(e, damage=dmg, push="P1", wallHp=300)
        ls, col = styles[dmg]
        plot_line(axes[0], [r["raidAfterContactMedian"] for r in rs], col, L[dmg], ls=ls)
        plot_line(axes[1], [r["wallsLostMean"] for r in rs], col, L[dmg], ls=ls)
        share = [100 * r["killsOtterMean"] / max(1e-9, r["killsOtterMean"] + r["killsTurretMean"]) for r in rs]
        plot_line(axes[2], share, col, L[dmg], ls=ls)
    for ax, lab in zip(axes, ["r5_raid", "r5_walls", "r5_otter"]):
        ax.set_title(L[lab], loc="left", fontsize=8.5)
        ax.set_ylim(bottom=0)
        swarm_axis(ax, L, label=False)
        clean(ax)
    axes[2].set_ylim(0, 50)
    fig.text(0.5, 0.135, L["x_swarm"], ha="center", color=INK2, fontsize=9)
    handles = [Line2D([], [], color=SERIES[1], ls=styles[d][0], marker="o", markeredgecolor="white", label=L[d]) for d in ["D1", "D2"]]
    fig.legend(handles=handles, loc="lower center", ncol=2, fontsize=8, handlelength=3, bbox_to_anchor=(0.5, 0.005))
    save(fig, out, "r2_4_raid_kills.png")


def rows_b(e, crew, mult, push_on, dmg="D1"):
    out = []
    for n in SWARM:
        r = next(r for r in e["rows"] if r["N"] == n and r["crew"] == crew and r["movingShotMult"] == mult
                 and r["pushWhileMoving"] == push_on and r["damage"] == dmg)
        out.append(r)
    return out


def crew_label(L, crew, mult):
    return L["repair"] if crew == "repair" else L["shoot"].format(m=mult)


def r6(L, out):
    e = load("r2_b")
    fig, axes = plt.subplots(2, 2, figsize=(10, 7.4), sharex=True)
    fig.subplots_adjust(left=0.08, right=0.98, top=0.86, bottom=0.17, wspace=0.12, hspace=0.25)
    heading(fig, L, "r6_title", "r6_sub")
    for row, (dmg, ymax) in enumerate([("D1", 70), ("D2", 500)]):
        for col, (push_on, lab) in enumerate([(True, "r6_on"), (False, "r6_off")]):
            ax = axes[row][col]
            ax.set_ylim(0, ymax)
            for crew, mult, c in CREW_SERIES:
                rs = rows_b(e, crew, mult, push_on, dmg)
                band(ax, [r["wreckAfterContactP10"] for r in rs], [r["wreckAfterContactP90"] for r in rs], c)
                plot_line(ax, [r["wreckAfterContactMedian"] for r in rs], c, crew_label(L, crew, mult))
            ax.set_ylim(0, ymax)
            ax.set_title(f"{L[lab]} · {dmg}", loc="left", fontsize=9)
            swarm_axis(ax, L, label=row == 1)
            clean(ax)
        axes[row][0].set_ylabel(L["r6_y"], fontsize=8.5)
    handles = [Line2D([], [], color=c, marker="o", markeredgecolor="white", label=crew_label(L, cr, m)) for cr, m, c in CREW_SERIES]
    handles.append(Patch(color=INK2, alpha=0.18, label=L["band"]))
    fig.legend(handles=handles, loc="lower center", ncol=3, fontsize=8, bbox_to_anchor=(0.5, 0.005))
    save(fig, out, "r2_5_chase_wreck_time.png")


def r7(L, out):
    e = load("r2_b")
    fig, axes = plt.subplots(1, 2, figsize=(10, 4.5))
    fig.subplots_adjust(left=0.07, right=0.98, top=0.79, bottom=0.25, wspace=0.22)
    heading(fig, L, "r7_title", "r7_sub")
    rep = rows_b(e, "repair", None, True)
    for crew, mult, col in CREW_SERIES[1:]:
        rs = rows_b(e, crew, mult, True)
        plot_line(axes[0], [r["killsOtterMean"] for r in rs], col, crew_label(L, crew, mult))
        gain = [None if (a["wreckAfterContactMedian"] is None or b["wreckAfterContactMedian"] is None)
                else a["wreckAfterContactMedian"] - b["wreckAfterContactMedian"] for a, b in zip(rs, rep)]
        plot_line(axes[1], gain, col, crew_label(L, crew, mult))
    axes[1].axhline(0, color=INK2, lw=0.9)
    for ax, lab in zip(axes, ["r7_kills", "r7_gain"]):
        ax.set_title(L[lab], loc="left", fontsize=8.5)
        swarm_axis(ax, L)
        clean(ax)
    axes[0].set_ylim(bottom=0)
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=3, fontsize=8, bbox_to_anchor=(0.5, 0.005))
    save(fig, out, "r2_6_chase_shooting.png")


def r8(L, out):
    e = load("r2_sens")
    fig, axes = plt.subplots(1, 2, figsize=(10, 4.8), sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.78, bottom=0.3, wspace=0.08)
    heading(fig, L, "r8_title", "r8_sub")
    for fh, key, ls in [(1.0, "fh30", "-"), (1 / 30, "fh1", "--")]:
        rs = [next(r for r in e["firstHit"] if r["N"] == n and r["damage"] == "D1" and abs(r["firstHitSeconds"] - fh) < 1e-9) for n in SWARM]
        plot_line(axes[0], [100 * r["breachShare"] for r in rs], SERIES[1], L[key], ls=ls)
    for ab, key, ls in [("nearestPlace", "np", "-"), ("goInside", "gi", "--")]:
        rs = [next(r for r in e["breach"] if r["N"] == n and r["wallHp"] == 150 and r["afterBreach"] == ab) for n in SWARM]
        plot_line(axes[1], [100 * r["otterReachShare"] for r in rs], SERIES[1], L[key], ls=ls)
    for ax, lab in zip(axes, ["r8_a", "r8_b"]):
        ax.set_ylim(-4, 104)
        ax.set_title(L[lab], loc="left", fontsize=8.5)
        swarm_axis(ax, L)
        clean(ax)
        ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.28), fontsize=8, handlelength=3, ncol=2)
    save(fig, out, "r2_7_sensitivity.png")


# ---------------------------------------------------------------- scenes
def scene(L, out, sc):
    s = sc["snapshot"]
    n = sc["N"]
    D = s["deck"]
    mons = s["monsters"]
    xs = [m["x"] for m in mons] + [0, D - 1]
    ys = [m["y"] for m in mons] + [0, D - 1]
    x0, x1 = max(min(xs) - 1, -9), min(max(xs) + 1, D + 8)
    y0, y1 = max(min(ys) - 1, -9), min(max(ys) + 1, D + 8)
    span = max(x1 - x0, y1 - y0)
    x1, y1 = x0 + span, y0 + span
    fig, ax = plt.subplots(figsize=(7.2, 7.9))
    fig.subplots_adjust(left=0.03, right=0.97, top=0.86, bottom=0.13)
    heading(fig, L, "sc_title", "sc_sub", n=n, t=sc["afterContact"], hp=600 / n)
    ax.set_aspect("equal")
    ax.set_xlim(x0 - 0.5, x1 + 0.5)
    ax.set_ylim(y0 - 0.5, y1 + 0.5)
    ax.grid(False)
    for side in ax.spines.values():
        side.set_visible(False)
    ax.set_xticks([])
    ax.set_yticks([])
    # ground grid
    for v in range(x0, x1 + 2):
        ax.plot([v - 0.5, v - 0.5], [y0 - 0.5, y1 + 0.5], color=GRID, lw=0.5, zorder=0)
    for v in range(y0, y1 + 2):
        ax.plot([x0 - 0.5, x1 + 0.5], [v - 0.5, v - 0.5], color=GRID, lw=0.5, zorder=0)
    # interior
    ax.add_patch(Rectangle((0.5, 0.5), D - 2, D - 2, color="#f4f1ea", lw=0, zorder=1))
    for w in s["walls"]:
        if w["intact"]:
            frac = w["hp"] / 300
            shade = "#8a8a8a" if frac > 0.66 else ("#5f5f5f" if frac > 0.33 else "#333333")
            ax.add_patch(Rectangle((w["x"] - 0.5, w["y"] - 0.5), 1, 1, color=shade, lw=0, zorder=2))
        else:
            ax.add_patch(Rectangle((w["x"] - 0.45, w["y"] - 0.45), 0.9, 0.9, fill=False, ec="#b04020", hatch="////", lw=0.8, zorder=2))
        if w["turret"]:
            ax.plot(w["x"], w["y"], marker="o", ms=11, color=INK, markeredgecolor="white", markeredgewidth=1.5, zorder=5)
    for o in s["otters"]:
        ax.add_patch(Rectangle((o["x"] - 0.5, o["y"] - 0.5), 1, 1, color="#e9ddc4", lw=0, zorder=2))
        ax.plot(o["x"], o["y"], marker="o", ms=10, color=SERIES[0], markeredgecolor="white", markeredgewidth=1.2, zorder=5)
    spots = s["spots"]
    strike_col = "#c4471d"
    push_col = "#f2a37a"
    for m in mons:
        if m["role"] == "push":
            sp = spots[m["spot"]]
            ax.plot([m["x"], sp["x"]], [m["y"], sp["y"]], color=push_col, lw=0.9, zorder=3)
    for m in mons:
        r = m["role"]
        if r in ("strike", "stepUp"):
            ax.add_patch(Rectangle((m["x"] - 0.38, m["y"] - 0.38), 0.76, 0.76, color=strike_col, lw=0, zorder=4))
        elif r == "push":
            ax.add_patch(Rectangle((m["x"] - 0.33, m["y"] - 0.33), 0.66, 0.66, color=push_col, lw=0, zorder=4))
        elif r == "walk":
            ax.plot(m["x"], m["y"], marker="o", ms=5, color=INK2, zorder=4)
        elif r == "wait":
            ax.plot(m["x"], m["y"], marker="x", ms=6, color=INK, zorder=4)
        else:
            ax.plot(m["x"], m["y"], marker="D", ms=6, color=strike_col, zorder=4)
    for sp in spots:
        if sp["crowd"] > 0:
            c = sp["crowd"]
            mult = min(3, math.sqrt(c))
            # Label on the wall side of the striker would cover the wall: put it on the striker.
            ax.text(sp["x"], sp["y"], f"{c}\n×{mult:.1f}", ha="center", va="center", fontsize=5.6, color="white", zorder=6,
                    linespacing=0.9)
    # alarm arrow: from outside the deck toward its centre, along the alarm direction
    a = math.radians(s["alarmAngleDeg"])
    cx = cy = (D - 1) / 2
    ax.add_patch(FancyArrowPatch((cx + math.cos(a) * 3.2, cy + math.sin(a) * 3.2), (cx + math.cos(a) * 1.2, cy + math.sin(a) * 1.2),
                                 arrowstyle="-|>", mutation_scale=12, color=INK2, lw=1.2, zorder=6))
    ax.text(cx - math.cos(a) * 0.4, cy - math.sin(a) * 0.4, L["sc_alarm"], ha="center", va="center", fontsize=7, color=INK2, zorder=6)
    handles = [
        Patch(color="#8a8a8a", label=L["sc_wall"]),
        Patch(fill=False, ec="#b04020", hatch="////", label=L["sc_wreck"]),
        Line2D([], [], marker="o", ls="", ms=9, color=INK, markeredgecolor="white", label=L["sc_turret"]),
        Line2D([], [], marker="o", ls="", ms=9, color=SERIES[0], markeredgecolor="white", label=L["sc_otter"]),
        Patch(color=strike_col, label=L["sc_strike"]),
        Patch(color=push_col, label=L["sc_push"]),
        Line2D([], [], marker="o", ls="", ms=5, color=INK2, label=L["sc_walk"]),
        Line2D([], [], marker="x", ls="", ms=6, color=INK, label=L["sc_wait"]),
    ]
    fig.legend(handles=handles, loc="lower center", ncol=4, fontsize=7.5, bbox_to_anchor=(0.5, 0.025))
    save(fig, out, f"r2_scene_n{n}.png")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--labels")
    ap.add_argument("--out", default=os.path.join(HERE, "charts"))
    args = ap.parse_args()
    L = dict(LABELS)
    if args.labels:
        with open(args.labels, encoding="utf-8") as f:
            L.update(json.load(f))
    setup(L)
    for fn in (r1, r2, r4, r5, r6, r7, r8):
        fn(L, args.out)
    for sc in load("r2_scenes")["scenes"]:
        scene(L, args.out, sc)


if __name__ == "__main__":
    main()
