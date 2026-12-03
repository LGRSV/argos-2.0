# Diagnóstico do T1 (pedido do João, 03/12/2026: "verifica se no meio do T1 não tem nada bugado no meio do trecho").
#   1. trecho não-T1 encaixado entre T1 (vão com o pai T1 e algum filho T1);
#   2. ilhas de T1: pedaços de T1 (ligados por nó, ou pela NA até 15 m) que não chegam ao DJ de nenhum alimentador;
#   3. buraco no desenho: vão T1 da classificação que não aparece no T1 do mapa (site/dados/vizinhos/estado.txt).
# Grava gis/diag_t1.json com os casos (lat/lon).
import collections
import json
import math
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
os.environ['ARGOS_SEM_CLASSES'] = '1'
import gis_lib as G  # noqa: E402
import gera_faixa_gis as F  # noqa: E402

cv = json.load(open(G.CLASSES_VAO, encoding='utf-8'))['vaos']
R = F.Rede(G.pasta_gpkg(), log=lambda *a: None)
N = len(R.vid)
cls = [int(cv.get(R.vid[s], 'T' + (R.tt[s] if R.tt[s] in '123' else '3'))[1]) for s in range(N)]
ll = lambda xy: [round(v, 6) for v in G.para_ll(R.srs, *xy)]
filhos = collections.defaultdict(list)
for s in range(N):
    if R.span_pai[s] is not None:
        filhos[R.span_pai[s]].append(s)

# 1. encaixados
enc = []
for s in range(N):
    p = R.span_pai[s]
    if cls[s] != 1 and p is not None and cls[p] == 1 and any(cls[f] == 1 for f in filhos[s]):
        enc.append({'al': R.al[s], 'classe': 'T%d' % cls[s], 'm': round(R.m[s]), 'll': ll(R.xy[R.n1[s]])})

# 2. ilhas de T1
pai = {}


def acha(x):
    while pai.get(x, x) != x:
        pai[x] = pai.get(pai[x], pai[x])
        x = pai[x]
    return x


def une(a, b):
    a, b = acha(a), acha(b)
    if a != b:
        pai[a] = b


t1 = [s for s in range(N) if cls[s] == 1]
for s in t1:
    une(('n', R.n1[s]), ('n', R.n2[s]))
nos_t1 = {n for s in t1 for n in (R.n1[s], R.n2[s])}
for (s, lado) in R.T.na_ends:                      # ligações pela NA (até 15 m) entre pontas de T1
    n = R.n1[s] if lado == 0 else R.n2[s]
    if n not in nos_t1 or n not in R.xy:
        continue
    m, d = R.gnos.perto(*R.xy[n], 15.0, filtro=lambda k: k != n and k in nos_t1)
    if m is not None:
        une(('n', n), ('n', m))
fontes = set()
for al, f in R.fonte.items():
    if f and f[0] in nos_t1:
        fontes.add(acha(('n', f[0])))
comp_km, comp_ex = collections.Counter(), {}
for s in t1:
    r = acha(('n', R.n1[s]))
    comp_km[r] += R.m[s]
    comp_ex.setdefault(r, (R.al[s], R.xy[R.n1[s]]))
ilhas = [{'al': comp_ex[r][0], 'km': round(km / 1000, 2), 'll': ll(comp_ex[r][1])} for r, km in comp_km.items() if r not in fontes]
ilhas.sort(key=lambda r: -r['km'])

# 3. buraco no desenho: decodifica o T1 do estado.txt (delta global, 1e-5 grau) e confere o meio de cada vão T1
PREC = 1e5


def dec(s, st):
    i, out = 0, []
    while i < len(s):
        v = []
        for _ in range(2):
            r = sh = 0
            while True:
                b = ord(s[i]) - 63
                i += 1
                r |= (b & 0x1f) << sh
                sh += 5
                if b < 0x20:
                    break
            v.append(~(r >> 1) if r & 1 else r >> 1)
        st[0] += v[0]
        st[1] += v[1]
        out.append((st[0] / PREC, st[1] / PREC))
    return out


grade = collections.defaultdict(list)          # segmentos T1 desenhados, em grade de ~0,001 grau
st = [0, 0]
with open(os.path.join(AQUI, '..', 'site', 'dados', 'vizinhos', 'estado.txt'), encoding='utf-8') as f:
    for linha in f:
        cols = linha.rstrip('\n').split('\t')
        for k, col in enumerate(cols[1:3]):
            for parte in col.split(' '):
                if not parte:
                    continue
                pts = dec(parte, st)
                if k == 0:
                    for a, b in zip(pts, pts[1:]):         # o segmento entra em todas as células que a caixa dele cobre
                        for ci in range(int(min(a[0], b[0]) * 1000) - 1, int(max(a[0], b[0]) * 1000) + 1):
                            for cj in range(int(min(a[1], b[1]) * 1000) - 1, int(max(a[1], b[1]) * 1000) + 1):
                                grade[(ci, cj)].append((a, b))


def dist_m(p, a, b):
    ky, kx = 111320.0, 111320.0 * math.cos(math.radians(p[0]))
    ax, ay, bx, by, px, py = a[1] * kx, a[0] * ky, b[1] * kx, b[0] * ky, p[1] * kx, p[0] * ky
    dx, dy = bx - ax, by - ay
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy or 1)))
    return math.hypot(ax + t * dx - px, ay + t * dy - py)


buracos, km_bur = [], 0.0
for s in t1:
    pts = R.geo[s]
    if not pts or R.m[s] < 5:
        continue
    mx, my = pts[len(pts) // 2] if len(pts) > 2 else ((pts[0][0] + pts[-1][0]) / 2, (pts[0][1] + pts[-1][1]) / 2)
    p = G.para_ll(R.srs, mx, my)
    c0 = (int(p[0] * 1000), int(p[1] * 1000))
    best = 1e9
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for a, b in grade.get((c0[0] + i, c0[1] + j), ()):
                best = min(best, dist_m(p, a, b))
    if best > 15:
        km_bur += R.m[s]
        buracos.append({'al': R.al[s], 'm': round(R.m[s]), 'dist_m': round(best) if best < 1e8 else None, 'll': [round(p[0], 6), round(p[1], 6)]})
buracos.sort(key=lambda r: -r['m'])
print('T1 total: %.0f km em %d vãos' % (sum(R.m[s] for s in t1) / 1000, len(t1)))
print('1. não-T1 encaixado entre T1: %d' % len(enc), enc[:5])
print('2. ilhas de T1 sem chegar a um DJ: %d (%.1f km)' % (len(ilhas), sum(r['km'] for r in ilhas)), ilhas[:6])
print('3. vãos T1 fora do desenho do mapa (> 15 m): %d (%.1f km)' % (len(buracos), km_bur / 1000), buracos[:6])
json.dump({'encaixados': enc, 'ilhas': ilhas, 'buracos': buracos[:500]}, open(os.path.join(AQUI, 'diag_t1.json'), 'w', encoding='utf-8'))
