"""Data for the landing page's 1-D widget: one neuron, scalar stimulus x ~ uniform(-3, 3), response r = f(x) + noise.

The three toy neurons of the NeurIPS 2026 talk and of the paper's Fig. 1 (definitions and parameters copied from the talk's
NeurIPS2026_Oral/theme/figs/toy_neurons.py, v12 of 13 Nov 2026):
  bell-shaped   f(x) = b(x) = exp(-x^2 / (2 S^2)), S = 0.55        smooth bell, rate 0 -> 1 -> 0, peak at x = 0
  monotonic     f(x) = m(x) = int_{-inf}^x |b'(u)| du               = b(x) for x < 0, 2 - b(x) for x >= 0 (0 -> 1 -> 2)
  low-gain      f(x) = 0.5 m(x)                                      rate 0 .. 1
The monotonic and bell-shaped curves have the same slope magnitude |f'(x)| = |x| b(x) / S^2 everywhere, so the same Fisher
information. Gaussian response noise, sd SIGMA = 0.175. Distances are measured from the left end of the axis, x0 = -3.
For each: Fisher information J(x) = f'(x)^2 / sigma^2; blurred-stimulus Fisher J_t(x_t) of
p_t(r | x_t) = int N(r; f(x), sigma^2) p(x | x_t) dx, computed on grids; multi-scale metric
G(x) = int_0^inf E_{x_t ~ N(x, t)}[J_t(x_t)] dt; distances from x0; and the mutual information,
computed directly and as 1/2 <G>_{p(x)} (the identity of the paper), as a check (printed with their relative difference).
Output: static/data/tuning.json
"""
import json
import os

import numpy as np

L, S, SIGMA, CLOW = 3.0, 0.55, 0.175, 0.5            # stimulus range [-L, L], bell width, noise sd, low gain (toy_neurons.py)
X = np.linspace(-L, L, 1201)                         # stimulus grid; spacing 0.005 resolves the blur sqrt(t) >= 0.01
XT = np.linspace(-L - 8, L + 8, 4401)                # x_t grid (same spacing)
SUB = slice(None, None, 5)                           # the file keeps every 5th stimulus (spacing 0.025)
R = np.linspace(-1.0, 3.0, 801)                      # response grid: rates 0 .. 2 plus more than 5 noise sd on each side
TS = np.logspace(-4, 3, 64)                          # blur t, up to 1000 (toy_neurons.py integrates to t = 1000)
prior = np.ones_like(X); prior /= prior.sum()          # uniform stimulus prior on [-L, L]
dx, dr = X[1] - X[0], R[1] - R[0]

bell = lambda x: np.exp(-x ** 2 / (2 * S ** 2))
mono = lambda x: np.where(x < 0, bell(x), 2 - bell(x))  # int_{-inf}^x |b'(u)| du, exactly
SLOPES = {                                           # exact f'(x)
    "monotonic": lambda x: np.abs(x) / S ** 2 * bell(x),
    "low-gain": lambda x: CLOW * np.abs(x) / S ** 2 * bell(x),
    "bell-shaped": lambda x: -x / S ** 2 * bell(x),
}
CURVES = {
    "monotonic": mono,
    "low-gain": lambda x: CLOW * mono(x),
    "bell-shaped": bell,
}


def mi_direct(f):
    lik = np.exp(-(R[:, None] - f[None, :]) ** 2 / (2 * SIGMA ** 2)) / np.sqrt(2 * np.pi * SIGMA ** 2)
    pr = lik @ prior
    h_r = -np.sum(pr * np.log(pr + 1e-300)) * dr
    return h_r - 0.5 * np.log(2 * np.pi * np.e * SIGMA ** 2)


def J_t_curve(f, t):
    """J_t on the XT grid."""
    lw = -(XT[:, None] - X[None, :]) ** 2 / (2 * t) + np.log(prior)[None, :]              # [xt, x], log weights
    post = np.exp(lw - lw.max(1, keepdims=True))
    post /= post.sum(1, keepdims=True)
    m = post @ X
    lik = np.exp(-(R[:, None] - f[None, :]) ** 2 / (2 * SIGMA ** 2))                    # [r, x] (unnormalised)
    lik /= np.sqrt(2 * np.pi * SIGMA ** 2)
    p = post @ lik.T                                                                       # [xt, r]
    dp = (post * (X[None, :] - m[:, None]) / t) @ lik.T
    return np.sum(dp ** 2 / (p + 1e-300), 1) * dr


def smooth(Jt, t):
    """E_{x_t ~ N(x, t)}[J_t(x_t)] on the X grid."""
    lk = -(X[:, None] - XT[None, :]) ** 2 / (2 * t)
    k = np.exp(lk - lk.max(1, keepdims=True)); k /= k.sum(1, keepdims=True)
    return k @ Jt


J_all, dF_all = {}, {}
out = {"x": X[SUB].round(4).tolist(), "prior": (prior / dx)[SUB].round(5).tolist(), "t": TS.tolist(), "curves": {}}
for name, fn in CURVES.items():
    f = fn(X)
    fp = SLOPES[name](X)
    J = fp ** 2 / SIGMA ** 2
    contrib = []                                      # t * E[J_t] (per unit log t), on X
    for t in TS:
        contrib.append(t * smooth(J_t_curve(f, t), t))
    contrib = np.array(contrib)                       # [nt, nx]
    lt = np.log(TS)
    # G integrated up to each scale t_i: cum[i] = int_0^{t_i} E[J_s] ds (trapezoid rule over log s). Below TS[0],
    # J_s ~ J, which adds J * TS[0]. cum[-1] is G(x); at small t, cum[i] ~ t_i J(x).
    steps = 0.5 * (contrib[1:] + contrib[:-1]) * np.diff(lt)[:, None]
    cum = TS[0] * J[None, :] + np.vstack([np.zeros((1, len(X))), np.cumsum(steps, axis=0)])   # [nt, nx]
    G = cum[-1]
    mi = mi_direct(f)
    mi_G = 0.5 * np.sum(prior * G)
    x0 = np.argmin(np.abs(X + L))                     # reference stimulus x0 = -3 (left end of the axis)
    dFR = np.abs(np.cumsum(np.sqrt(J)) * dx - (np.cumsum(np.sqrt(J)) * dx)[x0])
    dG = np.abs(np.cumsum(np.sqrt(G)) * dx - (np.cumsum(np.sqrt(G)) * dx)[x0])
    out["curves"][name] = dict(f=f[SUB].round(5).tolist(), J=J[SUB].round(4).tolist(), G=G[SUB].round(4).tolist(),
                               cum=[[float(f"{v:.3g}") for v in row[SUB]] for row in cum],
                               integrand=[[float(f"{v:.3g}") for v in (row / t)[SUB]] for row, t in zip(contrib, TS)],
                               dFR=dFR[SUB].round(4).tolist(), dG=dG[SUB].round(4).tolist(),
                               mi_bits=mi / np.log(2), mi_from_G_bits=mi_G / np.log(2))
    print(f"{name:12s} MI direct {mi:.4f} nats ({mi / np.log(2):.3f} bits), 1/2<G> {mi_G:.4f} nats ({mi_G / np.log(2):.3f} bits), "
          f"rel. diff {100 * (mi_G / mi - 1):+.2f}% | distance from -3 to 3: Fisher {dFR[-1]:.3f}, multi-scale {dG[-1]:.3f}")
    J_all[name], dF_all[name] = J, dFR
print(f"check: max |J_bell - J_mono| = {np.abs(J_all['bell-shaped'] - J_all['monotonic']).max():.3g}, "
      f"max |dF_bell - dF_mono| = {np.abs(dF_all['bell-shaped'] - dF_all['monotonic']).max():.3g}")
out.update(sigma=SIGMA, x0=-L)
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "static", "data", "tuning.json")
os.makedirs(os.path.dirname(p), exist_ok=True)
json.dump(out, open(p, "w"), separators=(",", ":"))
print("wrote", os.path.relpath(p), os.path.getsize(p) // 1024, "kB")
