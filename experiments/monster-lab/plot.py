"""Draw the monster-lab charts from results/*.json.

    python3 experiments/monster-lab/plot.py                         # English charts into charts/
    python3 experiments/monster-lab/plot.py --labels L.json --out D  # same charts with another label set

Needs matplotlib. Labels are looked up by key in LABELS; a --labels JSON file overrides any of them
(and may set "_font" to a font family that covers its script).
"""
import argparse
import json
import math
import os

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.lines import Line2D  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))

# Reference data-viz palette (light mode).
INK = "#191919"
INK2 = "#666666"
GRID = "#e7e7e7"
AXIS = "#c2c2c2"
SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"]
BLUE = {100: "#cce3fd", 150: "#b6d5f8", 200: "#9dc8f7", 250: "#84b9f3", 300: "#6aabf1", 350: "#519ced",
        400: "#338ced", 450: "#257de0", 500: "#2370cd", 550: "#1b64be", 600: "#1757ac", 650: "#0f4a96",
        700: "#0e3d7e"}
ORDINAL3 = [BLUE[250], BLUE[450], BLUE[650]]
ORDINAL4 = [BLUE[250], BLUE[400], BLUE[550], BLUE[700]]

LABELS = {
    "_font": "DejaVu Sans",
    "assumed": "All numbers are lab assumptions, not game rules.",
    # c1
    "c1_title": "1. Alarm to first contact, by speed ratio",
    "c1_sub": "Raid appears 90 tiles away (30 s if the machine stands still). Running starts anchored: 5 s fold first.",
    "c1_x": "Monster speed ÷ machine speed",
    "c1_y": "Seconds from alarm to contact",
    "c1_stand": "Stand still",
    "c1_behind": "Run · monsters from behind",
    "c1_side": "Run · monsters from the side",
    "c1_ahead": "Run · monsters from ahead",
    "c1_w30": "30 s",
    "c1_w60": "60 s (dark-era warning)",
    "c1_off": "{v} s at 1.1×",
    # c2
    "c2_title": "2a. Chase with repair: seconds from contact to the first wrecked wall",
    "c2_sub": "Behaviour 'nearest wall'; monsters hit at full rate while chasing; 3 otters, one otter per wall tile. ∞ = no breach in 10 min.",
    "c2_x": "Repair speed of one otter (HP/s)   ·   one monster hits for 10 HP/s",
    "c2_y": "Monsters in the raid",
    "c2_ref": "lab reference",
    "c2_old": "old game",
    # c3
    "c3_title": "2b. Repair speed one otter needs so a chase never breaks a wall",
    "c3_sub": "Lowest repair speed with no breach in 10 min in at least half the runs. 3 otters, one otter per wall tile.",
    "c3_a": "Monsters hit at full rate while chasing",
    "c3_b": "Monsters must stop to strike (1.5× speed)",
    "c3_x": "Monsters in the raid",
    "c3_y": "Repair per otter needed (HP/s)",
    "c3_over": "above 40",
    "c3_ref": "lab reference 10",
    "c3_old": "old game 40",
    # behaviours
    "b_nearest": "Nearest wall",
    "b_weakest": "Weakest wall",
    "b_turretFirst": "Turret walls first",
    "b_surround": "Spread out and surround",
    # c4
    "c4_title": "3a. Run-and-hold gamble: chance the generator survives until the dark",
    "c4_sub": "Raid alarm just before the warning; machine anchored at the alarm; monsters enter through a breach; generator 600 HP.",
    "c4_w30": "Warning 30 s",
    "c4_w60": "Warning 60 s (decided)",
    "c4_x": "Monsters in the raid",
    "c4_y": "Generator survives (%)",
    "c4_hp": "Wall {hp} HP",
    # c5
    "c5_title": "3b. Gamble or fight? Same raid, warning 60 s",
    "c5_sub": "Gamble = run until the dark swallows the monsters. Fight = stay anchored, lever down. Monsters enter through a breach.",
    "c5_x": "Monsters in the raid",
    "c5_y": "Generator survives (%)",
    "c5_gamble": "Gamble · generator 600",
    "c5_fight": "Fight at anchor · generator 600",
    "c5_gamble_s": "Gamble · sturdy generator 1500",
    "c5_fight_s": "Fight at anchor · sturdy generator 1500",
    # c6
    "c6_title": "3c. What else moves the gamble (warning 60 s, wall 300 HP)",
    "c6_a": "Raid started earlier than the warning",
    "c6_ax": "Seconds between the raid alarm and the warning",
    "c6_b": "Speed ratio",
    "c6_bx": "Monsters in the raid",
    "c6_y": "Generator survives (%)",
    "c6_n": "{n} monsters",
    "c6_r": "Monsters {r}× faster",
    # c7
    "c7_title": "4. Four monster behaviours in an anchored fight (lever down at the alarm)",
    "c7_sub": "4 corner turrets (10 tiles, 10 dmg/s each); monsters 100 HP; walls 300 HP; no entry through breaches. 300 runs per point.",
    "c7_fight": "Fight length after contact (s, median)",
    "c7_breach": "Chance of at least one wrecked wall (%)",
    "c7_wrecks": "Walls wrecked (average)",
    "c7_turrets": "Turrets lost (average, of 4)",
    "c7_x": "Monsters in the raid",
    "c7_collapse": "turret walls first, 10+ monsters:\nall turrets lost, defence collapses",
    "c7_allwalls": "all 32 walls (chart cut at 12)",
    # c8
    "c8_title": "5. A wall breaks while running: do monsters come inside?",
    "c8_sub": "Machine moving at the alarm; 3 otters repair at 10 HP/s each while running; up to 5 min; generator 600 HP.\n'Stay outside' monsters walk in only after every wall is gone.",
    "c8_a": "Generator survives (%)",
    "c8_b": "Walls wrecked (average)",
    "c8_x": "Monsters in the raid",
    "c8_noentry": "Stay outside · keep running",
    "c8_entry": "Come inside · keep running",
    "c8_entry_anchor": "Come inside · anchor at the breach",
    "c8_stand_entry": "Come inside · anchored fight from the start",
}


def setup(labels):
    plt.rcParams.update({
        "font.family": labels["_font"],
        "font.size": 9,
        "axes.edgecolor": AXIS,
        "axes.labelcolor": INK2,
        "axes.titlecolor": INK,
        "axes.titlesize": 10,
        "axes.titleweight": "bold",
        "axes.linewidth": 0.8,
        "axes.grid": True,
        "grid.color": GRID,
        "grid.linewidth": 0.6,
        "xtick.color": INK2,
        "ytick.color": INK2,
        "xtick.major.size": 0,
        "ytick.major.size": 0,
        "legend.frameon": False,
        "legend.labelcolor": INK2,
        "lines.linewidth": 1.6,
        "lines.markersize": 5.5,
        "savefig.facecolor": "white",
        "figure.facecolor": "white",
        "axes.unicode_minus": False,
    })


def clean(ax):
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    ax.set_axisbelow(True)


def heading(fig, labels, title, sub):
    fig.text(0.012, 0.985, labels[title], ha="left", va="top", fontsize=11.5, fontweight="bold", color=INK)
    fig.text(0.012, 0.935, labels[sub], ha="left", va="top", fontsize=8.5, color=INK2)
    fig.text(0.988, 0.006, labels["assumed"], ha="right", va="bottom", fontsize=7, color=INK2)


def line(ax, xs, ys, color, label, ls="-", marker="o"):
    pts = [(x, y) for x, y in zip(xs, ys) if y is not None and not (isinstance(y, float) and math.isnan(y))]
    if not pts:
        return
    ax.plot([p[0] for p in pts], [p[1] for p in pts], color=color, label=label, ls=ls, marker=marker,
            markeredgecolor="white", markeredgewidth=1.0, solid_capstyle="round")


def load(name):
    with open(os.path.join(HERE, "results", f"{name}.json"), encoding="utf-8") as f:
        return json.load(f)


def save(fig, out, name):
    os.makedirs(out, exist_ok=True)
    fig.savefig(os.path.join(out, name), dpi=200)
    plt.close(fig)
    print("wrote", os.path.join(out, name))


# ---------------------------------------------------------------- charts
def c1(L, out):
    e = load("e1")
    rows = [r for r in e["rows"] if r["distance"] == 90]
    xs = [r["ratio"] for r in rows]
    fig, ax = plt.subplots(figsize=(8, 4.6))
    fig.subplots_adjust(left=0.08, right=0.8, top=0.84, bottom=0.13)
    heading(fig, L, "c1_title", "c1_sub")
    ymax = 160
    ax.axhline(30, color=INK2, ls=(0, (6, 4)), lw=1.1)
    ax.axhline(60, color=INK2, ls=(0, (6, 4)), lw=1.1)
    ax.text(4.05, 30, L["c1_w30"], va="center", ha="left", color=INK2, fontsize=8)
    ax.text(4.05, 60, L["c1_w60"], va="center", ha="left", color=INK2, fontsize=8)
    series = [("stand", "c1_stand"), ("runBehind", "c1_behind"), ("runSide", "c1_side"), ("runAhead", "c1_ahead")]
    for i, (k, lab) in enumerate(series):
        ys = [r[k] if r[k] is not None and r[k] <= ymax else None for r in rows]
        line(ax, xs, ys, SERIES[i], L[lab])
    off = [r for r in rows if r["runBehind"] is not None and r["runBehind"] > ymax]
    if off:
        ax.annotate(L["c1_off"].format(v=round(off[0]["runBehind"])), xy=(1.2, 145), xytext=(1.35, 152),
                    color=INK2, fontsize=8, arrowprops=dict(arrowstyle="-", color=INK2, lw=0.8))
    ax.set_xlim(1.05, 4.05)
    ax.set_ylim(0, ymax)
    ax.set_xticks([1.2, 1.5, 2, 2.5, 3, 4])
    ax.set_xticklabels(["1.2", "1.5", "2", "2.5", "3", "4"])
    ax.set_xlabel(L["c1_x"])
    ax.set_ylabel(L["c1_y"])
    clean(ax)
    ax.legend(loc="upper right", fontsize=8.5)
    save(fig, out, "c1_contact_time.png")


def stall_matrix(e, behavior, strike, rp):
    cells = [c for c in e["cells"] if c["behavior"] == behavior and c["strike"] == strike and c["repairersPerWall"] == rp]
    rhos = sorted({c["repairPerOtter"] for c in cells})
    counts = sorted({c["monsters"] for c in cells})
    grid = {}
    for c in cells:
        grid[(c["monsters"], c["repairPerOtter"])] = c
    return rhos, counts, grid


def c2(L, out):
    e = load("e2")
    rhos, counts, grid = stall_matrix(e, "nearest", "onTheMove", 1)
    bins = [(15, BLUE[150]), (30, BLUE[250]), (60, BLUE[400]), (120, BLUE[550]), (1e9, BLUE[650])]
    fig, ax = plt.subplots(figsize=(9, 5.0))
    fig.subplots_adjust(left=0.08, right=0.98, top=0.84, bottom=0.13)
    heading(fig, L, "c2_title", "c2_sub")
    for yi, n in enumerate(counts):
        for xi, rho in enumerate(rhos):
            c = grid[(n, rho)]
            endless = c["noBreachRate"] >= 0.5
            v = c["firstWreckAfterContactMedian"]
            if endless:
                color, txt, tc = BLUE[700], "∞", "white"
            else:
                color = next(col for lim, col in bins if v < lim)
                txt = f"{round(v)}"
                tc = "white" if color in (BLUE[400], BLUE[550], BLUE[650]) else INK
            ax.add_patch(plt.Rectangle((xi - 0.48, yi - 0.46), 0.96, 0.92, color=color, lw=0))
            ax.text(xi, yi, txt, ha="center", va="center", fontsize=8 if not endless else 10, color=tc)
    ax.set_xlim(-0.6, len(rhos) - 0.4)
    ax.set_ylim(-0.6, len(counts) - 0.4)
    ax.set_xticks(range(len(rhos)))
    ax.set_xticklabels([f"{r:g}" for r in rhos])
    ax.set_yticks(range(len(counts)))
    ax.set_yticklabels([str(n) for n in counts])
    ax.grid(False)
    for s in ax.spines.values():
        s.set_visible(False)
    ax.set_xlabel(L["c2_x"])
    ax.set_ylabel(L["c2_y"])
    for rho, key in ((10, "c2_ref"), (40, "c2_old")):
        xi = rhos.index(rho)
        ax.text(xi, len(counts) - 0.42, L[key], ha="center", va="bottom", fontsize=7.5, color=INK2)
    save(fig, out, "c2_chase_repair_heatmap.png")


def boundary(e, behavior, strike, rp):
    rhos, counts, grid = stall_matrix(e, behavior, strike, rp)
    ys = []
    for n in counts:
        need = next((r for r in rhos if grid[(n, r)]["noBreachRate"] >= 0.5), None)
        ys.append(need)
    return counts, ys


def c3(L, out):
    e = load("e2")
    fig, axes = plt.subplots(1, 2, figsize=(9.5, 4.6), sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.78, bottom=0.24, wspace=0.08)
    heading(fig, L, "c3_title", "c3_sub")
    behaviors = ["nearest", "weakest", "turretFirst", "surround"]
    top = 46
    for ax, strike, key in ((axes[0], "onTheMove", "c3_a"), (axes[1], "stopToStrike", "c3_b")):
        ax.axhline(10, color=INK2, ls=(0, (6, 4)), lw=1.1)
        ax.axhline(40, color=INK2, ls=(0, (6, 4)), lw=1.1)
        ax.text(12.3, 10, L["c3_ref"], va="bottom", ha="right", color=INK2, fontsize=7.5)
        ax.text(0.6, 39, L["c3_old"], va="top", ha="left", color=INK2, fontsize=7.5)
        for i, b in enumerate(behaviors):
            xs, ys = boundary(e, b, strike, 1)
            jitter = (i - 1.5) * 0.16
            xs_j = [x + jitter for x in xs]
            line(ax, xs_j, ys, SERIES[i], L[f"b_{b}"])
            over = [x for x, y in zip(xs_j, ys) if y is None]
            if over:
                ax.plot(over, [top - 1.5] * len(over), ls="none", marker="^", color=SERIES[i], markeredgecolor="white")
        ax.text(0.6, top - 1.5, L["c3_over"], va="center", ha="left", color=INK2, fontsize=7.5)
        ax.set_title(L[key], loc="left", fontsize=9)
        ax.set_xticks([1, 2, 3, 4, 5, 6, 8, 10, 12])
        ax.set_xlim(0.5, 12.5)
        ax.set_ylim(0, top)
        ax.set_xlabel(L["c3_x"])
        clean(ax)
    axes[0].set_ylabel(L["c3_y"])
    handles = [Line2D([0], [0], color=SERIES[i], marker="o", markeredgecolor="white", label=L[f"b_{b}"])
               for i, b in enumerate(behaviors)]
    fig.legend(handles=handles, loc="lower center", ncol=4, fontsize=8.5, bbox_to_anchor=(0.5, 0.035))
    save(fig, out, "c3_endless_chase_boundary.png")


def c4(L, out):
    e = load("e3")
    fig, axes = plt.subplots(1, 2, figsize=(9.5, 4.4), sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.78, bottom=0.24, wspace=0.08)
    heading(fig, L, "c4_title", "c4_sub")
    for ax, w, key in ((axes[0], 30, "c4_w30"), (axes[1], 60, "c4_w60")):
        for i, hp in enumerate([150, 300, 600]):
            rows = [r for r in e["main"] if r["warning"] == w and r["lead"] == 0 and r["wallHp"] == hp]
            line(ax, [r["monsters"] for r in rows], [r["survivalRate"] * 100 for r in rows], ORDINAL3[i],
                 L["c4_hp"].format(hp=hp))
        ax.set_title(L[key], loc="left", fontsize=9)
        ax.set_ylim(0, 105)
        ax.set_xticks([2, 4, 6, 8, 10, 12])
        ax.set_xlabel(L["c4_x"])
        clean(ax)
    axes[0].set_ylabel(L["c4_y"])
    handles = [Line2D([0], [0], color=ORDINAL3[i], marker="o", markeredgecolor="white", label=L["c4_hp"].format(hp=hp))
               for i, hp in enumerate([150, 300, 600])]
    fig.legend(handles=handles, loc="lower center", ncol=3, fontsize=8.5, bbox_to_anchor=(0.5, 0.035))
    save(fig, out, "c4_gamble_survival.png")


def c5(L, out):
    e = load("e3")
    fig, ax = plt.subplots(figsize=(8, 4.4))
    fig.subplots_adjust(left=0.08, right=0.97, top=0.84, bottom=0.27)
    heading(fig, L, "c5_title", "c5_sub")
    defs = [("reference", "c5_gamble", SERIES[0], "-"), ("standAndFight", "c5_fight", SERIES[1], "-"),
            ("sturdyCore", "c5_gamble_s", SERIES[0], (0, (5, 3))),
            ("standAndFightSturdyCore", "c5_fight_s", SERIES[1], (0, (5, 3)))]
    for v, key, color, ls in defs:
        rows = [r for r in e["variants"] if r["variant"] == v]
        line(ax, [r["monsters"] for r in rows], [r["survivalRate"] * 100 for r in rows], color, L[key], ls=ls)
    ax.set_ylim(0, 105)
    ax.set_xticks([2, 4, 6, 8, 10, 12])
    ax.set_xlabel(L["c5_x"])
    ax.set_ylabel(L["c5_y"])
    clean(ax)
    fig.legend(*ax.get_legend_handles_labels(), loc="lower center", ncol=2, fontsize=8.5, handlelength=3, bbox_to_anchor=(0.5, 0.035))
    save(fig, out, "c5_gamble_or_fight.png")


def c6(L, out):
    e = load("e3")
    fig, axes = plt.subplots(1, 2, figsize=(9.5, 4.4), sharey=True)
    fig.subplots_adjust(left=0.07, right=0.98, top=0.84, bottom=0.32, wspace=0.08)
    fig.text(0.012, 0.985, L["c6_title"], ha="left", va="top", fontsize=11.5, fontweight="bold", color=INK)
    fig.text(0.988, 0.006, L["assumed"], ha="right", va="bottom", fontsize=7, color=INK2)
    ax = axes[0]
    for i, n in enumerate([4, 8, 12]):
        rows = sorted([r for r in e["main"] if r["warning"] == 60 and r["wallHp"] == 300 and r["monsters"] == n],
                      key=lambda r: r["lead"])
        line(ax, [r["lead"] for r in rows], [r["survivalRate"] * 100 for r in rows], ORDINAL3[i], L["c6_n"].format(n=n))
    ax.set_title(L["c6_a"], loc="left", fontsize=9)
    ax.set_xticks([0, 15, 30, 60])
    ax.set_xlabel(L["c6_ax"])
    ax.set_ylabel(L["c6_y"])
    ax.set_ylim(0, 105)
    clean(ax)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.2), ncol=3, fontsize=8)
    ax = axes[1]
    for i, r_ in enumerate([1.2, 1.5, 2, 3]):
        rows = [r for r in e["ratio"] if r["speedRatio"] == r_]
        line(ax, [r["monsters"] for r in rows], [r["survivalRate"] * 100 for r in rows], ORDINAL4[i],
             L["c6_r"].format(r=f"{r_:g}"))
    ax.set_title(L["c6_b"], loc="left", fontsize=9)
    ax.set_xticks([2, 4, 6, 8, 10, 12])
    ax.set_xlabel(L["c6_bx"])
    clean(ax)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.2), ncol=2, fontsize=8)
    save(fig, out, "c6_gamble_lead_and_ratio.png")


WRECK_CAP = 12


def c7(L, out):
    e = load("e4")
    behaviors = ["nearest", "weakest", "turretFirst", "surround"]
    fig, axes = plt.subplots(2, 2, figsize=(9.5, 6.6))
    fig.subplots_adjust(left=0.07, right=0.98, top=0.86, bottom=0.14, wspace=0.18, hspace=0.42)
    heading(fig, L, "c7_title", "c7_sub")
    panels = [("fightMedian", "c7_fight", 1), ("breachRate", "c7_breach", 100), ("wrecksMean", "c7_wrecks", 1),
              ("turretsLostMean", "c7_turrets", 1)]
    for ax, (k, key, mul) in zip(axes.flat, panels):
        for i, b in enumerate(behaviors):
            rows = [r for r in e["rows"] if r["behavior"] == b]
            ys = []
            for r in rows:
                collapsed = r["coreLostRate"] + r["unfinishedRate"] >= 0.5
                v = r[k]
                if k == "fightMedian" and (collapsed or v is None):
                    ys.append(None)
                elif k == "wrecksMean":
                    ys.append(min(v, WRECK_CAP))
                else:
                    ys.append(v * mul)
            line(ax, [r["monsters"] for r in rows], ys, SERIES[i], L[f"b_{b}"])
        ax.set_title(L[key], loc="left", fontsize=9)
        ax.set_xticks([2, 4, 6, 8, 10, 12])
        ax.set_xlabel(L["c7_x"])
        clean(ax)
    axes[0][0].annotate(L["c7_collapse"], xy=(8.15, 33.5), xytext=(9.2, 8), color=INK2, fontsize=7.5,
                        arrowprops=dict(arrowstyle="-", color=INK2, lw=0.8))
    axes[1][0].set_ylim(0, WRECK_CAP + 0.8)
    axes[1][0].annotate(L["c7_allwalls"], xy=(10, WRECK_CAP), xytext=(9.2, WRECK_CAP - 1.4), color=INK2, fontsize=7.5, ha="right",
                        arrowprops=dict(arrowstyle="-", color=INK2, lw=0.8))
    handles = [Line2D([0], [0], color=SERIES[i], marker="o", markeredgecolor="white", label=L[f"b_{b}"])
               for i, b in enumerate(behaviors)]
    fig.legend(handles=handles, loc="lower center", ncol=4, fontsize=8.5, bbox_to_anchor=(0.5, 0.035))
    save(fig, out, "c7_behaviours.png")


def c8(L, out):
    e = load("e5")
    fig, axes = plt.subplots(1, 2, figsize=(9.5, 4.6))
    fig.subplots_adjust(left=0.07, right=0.98, top=0.8, bottom=0.29, wspace=0.18)
    heading(fig, L, "c8_title", "c8_sub")
    defs = [("chase · no entry", "c8_noentry"), ("chase · entry", "c8_entry"),
            ("chase · entry · anchor on breach", "c8_entry_anchor"), ("stand · entry", "c8_stand_entry")]
    for i, (sc, key) in enumerate(defs):
        rows = [r for r in e["rows"] if r["scenario"] == sc]
        xs = [r["monsters"] for r in rows]
        line(axes[0], xs, [r["survivalRate"] * 100 for r in rows], SERIES[i], L[key])
        if sc in ("chase · no entry", "chase · entry"):
            line(axes[1], xs, [r["wrecksMean"] for r in rows], SERIES[i], L[key])
    for ax, key in ((axes[0], "c8_a"), (axes[1], "c8_b")):
        ax.set_title(L[key], loc="left", fontsize=9)
        ax.set_xticks([2, 4, 6, 8, 10, 12])
        ax.set_xlabel(L["c8_x"])
        clean(ax)
    axes[0].set_ylim(0, 105)
    handles = [Line2D([0], [0], color=SERIES[i], marker="o", markeredgecolor="white", label=L[k])
               for i, (_, k) in enumerate(defs)]
    fig.legend(handles=handles, loc="lower center", ncol=2, fontsize=8.5, bbox_to_anchor=(0.5, 0.035))
    save(fig, out, "c8_breach_entry.png")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--labels", help="JSON file that overrides label keys")
    ap.add_argument("--out", default=os.path.join(HERE, "charts"))
    args = ap.parse_args()
    labels = dict(LABELS)
    if args.labels:
        with open(args.labels, encoding="utf-8") as f:
            labels.update(json.load(f))
    setup(labels)
    for fn in (c1, c2, c3, c4, c5, c6, c7, c8):
        fn(labels, args.out)


if __name__ == "__main__":
    main()
