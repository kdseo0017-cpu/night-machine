"""From the computed light to a picture: air over the layers, the glow of a lens, a film curve, grain."""
import ctypes
import glob

import cv2
import numpy as np

F = ctypes.POINTER(ctypes.c_float)


class Air:
    def __init__(self, lib):
        self.lib = ctypes.CDLL(lib)

    def __call__(self, depth, cam, spots, maps, glows, par, sky, steps=28):
        h, w = depth.shape
        arr = [np.ascontiguousarray(a, np.float32) for a in (depth, cam, spots, maps, glows, par, sky)]
        depth, cam, spots, maps, glows, par, sky = arr
        light, through = np.empty((h, w, 3), np.float32), np.empty((h, w), np.float32)
        p = lambda a: a.ctypes.data_as(F)
        size = maps.shape[-1] if maps.size else 1
        self.lib.march(w, h, p(depth), p(cam), len(spots), p(spots), size, p(maps), len(glows), p(glows), p(par), p(sky), steps, p(light), p(through))
        return light, through


def halve(a, to):
    return cv2.resize(a, to[::-1], interpolation=cv2.INTER_AREA)


def bloom(x, amount=0.10):
    """What a lens and its dust scatter: soft, round, without rays or ghosts."""
    h, w = x.shape[:2]
    out = np.zeros_like(x)
    for k, a in ((0.0035, 0.5), (0.012, 0.28), (0.04, 0.15), (0.12, 0.07)):
        f = max(1, int(k * w / 4))
        small = cv2.resize(x, (max(2, w // f), max(2, h // f)), interpolation=cv2.INTER_AREA)
        out += a * cv2.resize(cv2.GaussianBlur(small, (0, 0), k * w / f), (w, h), interpolation=cv2.INTER_LINEAR)
    return x * (1 - amount) + out * amount


def film(x):
    """AgX: strong light runs into white by itself instead of into flat colour."""
    M = np.array([[0.842479062253094, 0.0784335999999992, 0.0792237451477643], [0.0423282422610123, 0.878468636469772, 0.0791661274605434], [0.0423756549057051, 0.0784336, 0.879142973793104]])
    I = np.array([[1.19687900512017, -0.0980208811401368, -0.0990297440797205], [-0.0528968517574562, 1.15190312990417, -0.0989611768448433], [-0.0529716355144438, -0.0980434501171241, 1.15107367264116]])
    v = np.clip((np.log2(np.maximum(x @ M.T, 1e-10)) + 12.47393) / 16.5, 0, 1)
    v2 = v * v
    v4 = v2 * v2
    v = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + 0.4298 * v2 + 0.1191 * v - 0.00232
    return np.clip(v @ I.T, 0, 1) ** 2.2


def develop(x, exposure=1.0, seed=0, contrast=1.12, saturation=1.12, grain=0.008):
    h, w = x.shape[:2]
    x = bloom(np.nan_to_num(np.maximum(x, 0)).astype(np.float32) * exposure)
    yy, xx = np.mgrid[0:h, 0:w]
    r2 = ((xx / w - 0.5) ** 2 + ((yy / h - 0.5) * h / w) ** 2) / 0.33
    x = x * (1 - 0.38 * r2)[..., None]
    v = film(x) ** (1 / 2.2)
    grey = v @ np.array([0.2126, 0.7152, 0.0722])
    v = grey[..., None] + (v - grey[..., None]) * saturation
    v = np.clip(v, 0, 1)
    v = np.where(v < 0.5, 0.5 * (2 * v) ** contrast, 1 - 0.5 * (2 - 2 * v) ** contrast)
    rng = np.random.default_rng(seed)
    g = cv2.GaussianBlur(rng.normal(0, 1, (h, w)).astype(np.float32), (0, 0), 0.65) * 1.9
    v = v + (grain * (0.35 + 0.65 * np.sqrt(np.clip(grey, 0, 1))) * g)[..., None]
    return (np.clip(v, 0, 1) * 255 + 0.5).astype(np.uint8)


def save(path, rgb):
    cv2.imwrite(path, rgb[..., ::-1])


def gather(folder, i):
    """All that was computed of a frame."""
    start = f'{folder}/{i:04d}-'
    L = dict(np.load(start + 'facts.npz'))
    for f in glob.glob(start + '*.npy'):
        L[f[len(start):-4]] = np.load(f)
    L['maps'] = np.stack([L[f'lamp{k}'] for k in range(len(L['spots']))])
    return L


def compose(L, lib, seed, far=160.0, linear=False):
    """The layers of a frame with the air between them. bodies: how brightly the computed surfaces stand against the air."""
    air = Air(lib)
    spots, glows = L['spots'].copy(), L['glows'].copy()
    spots[:, 8:11] *= L['haze']

    def through(name, z):
        light, t = air(L[z], L['view'], spots, L['maps'], glows, L['par'], L['fog'])
        x = L[name].astype(np.float32)
        size = x.shape[:2]
        return x, halve(light, size), halve(t, size)[..., None]
    x, light, t = through('back', 'back_z')
    img = x[..., :3] * float(L['bodies']) * t + light
    if 'front' in L:
        x, light, t = through('front', 'front_z')
        # The air in front of a blurred edge is spread as the body behind it is.
        cover = x[..., 3:]
        solid = halve((L['front_z'] < far * 0.9).astype(np.float32), cover.shape[:2])[..., None]
        k = max(3, cover.shape[1] // 160)
        soft = cv2.GaussianBlur(solid, (0, 0), k)[..., None] + 1e-4
        light = np.where(solid > 0.98, light, cv2.GaussianBlur(light * solid, (0, 0), k) / soft)
        t = np.where(solid > 0.98, t, cv2.GaussianBlur(t * solid, (0, 0), k)[..., None] / soft)
        img = img * (1 - cover) + x[..., :3] * float(L['bodies']) * t + light * cover
    return img if linear else develop(img, float(L['exposure']), seed)
