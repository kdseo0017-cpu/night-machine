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


QUESTIONS = {"q1": q1}


def main():
    setup(LABELS)
    want = sys.argv[1:] or list(QUESTIONS)
    for q in want:
        QUESTIONS[q]()


if __name__ == "__main__":
    main()
