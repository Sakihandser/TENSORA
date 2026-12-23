"""Fatigue life of every node with pyLife: equivalent stress, rainflow counting,
mean stress correction, S-N curve and Miner damage all come from the library.

Usage: python -I run_fatigue.py <site-packages> <request.json>
The stress file holds float32 blocks frame by frame: sxx, syy, szz, sxy, syz, sxz
for all nodes (Pa). Output: float32 blocks life (log10 repeats), damage, safety,
amplitude (Pa) for all nodes.
"""
import json
import sys

sys.path.insert(0, sys.argv[1])
import numpy as np
import pandas as pd
import pylife.materiallaws  # noqa: F401  registers the woehler accessor
import pylife.stress.equistress as equistress
import pylife.stress.rainflow as rainflow
from pylife.strength.meanstress import fkm_goodman

with open(sys.argv[2], encoding="utf-8") as source:
    request = json.load(source)
count, frames = request["nodes"], request["frames"]
stress = np.memmap(request["stress"], dtype="<f4", mode="r", shape=(frames, 6, count))
card_of = np.asarray(request["nodeMaterial"], dtype=np.int64)
EQUIVALENT = {
    "signed_mises": equistress.signed_mises_abs_max_principal,
    "signed_tresca": equistress.signed_tresca_abs_max_principal,
    "max_principal": equistress.abs_max_principal,
}[request["equivalent"]]
MAX_LIFE = 1e15


def closed_cycles(series):
    """Amplitude and mean of all cycles of an endlessly repeated history."""
    start = int(np.argmax(np.abs(series)))
    closed = np.concatenate((series[start:], series[: start + 1]))
    if np.ptp(closed) <= 0:
        return np.zeros(0), np.zeros(0)
    detector = rainflow.FourPointDetector(recorder=rainflow.LoopValueRecorder())
    detector.process(closed, flush=True)
    first, second = detector.recorder.values_from, detector.recorder.values_to
    # Starting at the extreme value leaves exactly the largest cycle in the residue.
    rest = detector.residuals
    first = np.append(first, rest.max())
    second = np.append(second, rest.min())
    return np.abs(first - second) / 2, (first + second) / 2


def curve(card):
    data = pd.Series({"SD": card["SD"] * 1e6, "ND": card["ND"], "k_1": card["k"], "TS": card["TS"], "failure_probability": card["Pf"]})
    data = getattr(data.woehler, "miner_" + request["miner"])()
    return data.transform_to_failure_probability(request["failureProbability"])


curves = [curve(card) for card in request["cards"]]


def corrected(amplitude, mean, sensitivity):
    if request["meanStress"] == "none" or not len(amplitude) or sensitivity <= 0:
        return amplitude
    out = np.asarray(amplitude, dtype=float).copy()
    use = out > 0
    out[use] = fkm_goodman(out[use], np.asarray(mean)[use], sensitivity, sensitivity / 3, -1.0)
    return out


def damages(card, amplitude, owner, size, scale=1.0):
    """Miner damage of one history repeat per node."""
    if not len(amplitude):
        return np.zeros(size)
    cycles = np.asarray(curves[card].cycles(np.maximum(amplitude * scale, 1e-3)), dtype=float)
    return np.bincount(owner, weights=1 / cycles, minlength=size)


life = np.full(count, np.nan)
damage = np.full(count, np.nan)
safety = np.full(count, np.nan)
largest = np.full(count, np.nan)
target = request["targetRepeats"]
unit = request.get("factors")
unit_cycles = closed_cycles(np.asarray(unit, dtype=float)) if unit else None
chunk = 4000
for card, data in enumerate(request["cards"]):
    members = np.flatnonzero(card_of == card)
    for begin in range(0, len(members), chunk):
        nodes = members[begin : begin + chunk]
        block = np.asarray(stress[:, :, nodes], dtype=float)
        valid = np.isfinite(block).all(axis=(0, 1))
        nodes, block = nodes[valid], block[:, :, valid]
        size = len(nodes)
        if not size:
            continue
        sxx, syy, szz, sxy, syz, sxz = (block[:, k].reshape(-1) for k in range(6))
        equivalent = np.asarray(EQUIVALENT(sxx, syy, szz, sxy, sxz, syz)).reshape(frames, size)
        if unit_cycles is not None:
            # Proportional loading: one count of the load factors scaled by each node's stress.
            per = len(unit_cycles[0])
            amplitude = np.outer(np.abs(equivalent[0]), unit_cycles[0]).reshape(-1)
            mean = np.outer(equivalent[0], unit_cycles[1]).reshape(-1)
            owner = np.repeat(np.arange(size), per)
        else:
            counted = [closed_cycles(equivalent[:, i]) for i in range(size)]
            amplitude = np.concatenate([c[0] for c in counted]) if counted else np.zeros(0)
            mean = np.concatenate([c[1] for c in counted]) if counted else np.zeros(0)
            owner = np.repeat(np.arange(size), [len(c[0]) for c in counted])
        amplitude = corrected(amplitude, mean, data["M"])
        once = damages(card, amplitude, owner, size)
        repeats = np.full(size, MAX_LIFE)
        np.divide(1.0, once, out=repeats, where=once > 1 / MAX_LIFE)
        life[nodes] = np.log10(repeats)
        damage[nodes] = once * target
        peak = np.zeros(size)
        np.maximum.at(peak, owner, amplitude)
        largest[nodes] = peak
        # Load multiplier at which the history lasts exactly the target number of repeats.
        low, high = np.full(size, -4.0), np.full(size, 4.0)
        for _ in range(34):
            middle = (low + high) / 2
            over = damages(card, amplitude * 10 ** middle[owner], owner, size) * target > 1
            high = np.where(over, middle, high)
            low = np.where(over, low, middle)
        safety[nodes] = np.minimum(10 ** ((low + high) / 2), 1000)
        print(f"progress {begin + len(nodes)} {count}", flush=True)
with open(request["output"], "wb") as sink:
    for values in (life, damage, safety, largest):
        sink.write(values.astype("<f4").tobytes())
