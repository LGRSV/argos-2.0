# Diagnóstico do T3 (pedido do João, 03/12/2026: "a classificação do T3 parece incorreta algumas vezes").
# Lê a classificação final (gis/classes_vao.json) e a topologia da base GIS e lista os casos suspeitos:
#   A. religador fechado com o vão logo depois em T3 (religador dentro de zona T3);
#   B. proteção que leva para T3 mais da metade do alimentador (o tronco virou T3);
#   C. vão que vira T3 sem proteção no nó de entrada;
#   D. diferença com o TIPO_TRECHO original do GIS (GIS T1/T2 e agora T3), por alimentador.
# Grava gis/diag_t3.json com os casos (lat/lon) para conferir no mapa.
import collections
import json
import os
import sqlite3
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
os.environ['ARGOS_SEM_CLASSES'] = '1'
import gis_lib as G  # noqa: E402
import gera_faixa_gis as F  # noqa: E402

base = G.pasta_gpkg()
cv = json.load(open(G.CLASSES_VAO, encoding='utf-8'))['vaos']
con = sqlite3.connect('file:%s?mode=ro' % os.path.join(base, 'rede_gsa_eto.gpkg').replace(os.sep, '/'), uri=True)
cap = {r[0]: str(r[1] or '').strip() for r in con.execute('select Name, "Cap. do dispositivo de Proteção E S" from equipamentos_isolacao')}
R = F.Rede(base, log=lambda *a: None)
N = len(R.vid)
cls = [int(cv.get(R.vid[s], 'T' + (R.tt[s] if R.tt[s] in '123' else '3'))[1]) for s in range(N)]
filhos = collections.defaultdict(list)
for s in range(N):
    if R.span_pai[s] is not None:
        filhos[R.span_pai[s]].append(s)
ordem, pil = [], [s for s in range(N) if R.span_pai[s] is None and R.up[s] is not None]
while pil:
    s = pil.pop()
    ordem.append(s)
    pil.extend(filhos[s])
sub = [0.0] * N
for s in reversed(ordem):
    sub[s] = R.m[s] + sum(sub[f] for f in filhos[s])
km_al = collections.Counter()
for s in range(N):
    km_al[R.al[s]] += R.m[s]
saidas = collections.defaultdict(list)
for s in range(N):
    if R.up[s] is not None:
        saidas[R.up[s]].append(s)
ll = lambda n: [round(v, 6) for v in G.para_ll(R.srs, *R.xy[n])]


def prot(nome, tipo, ab):
    c = cap.get(nome, '')
    return not ab and c != 'LAM' and tipo in ('FU', 'FR', 'IS', 'CF') and c not in ('', '0', '0,0')


A, B = [], []
nos_prot = set()
for nome, (n, ab, al, xy, tipo) in R.chave_info.items():
    ss = [s for s in saidas.get(n, ()) if R.blo[s] == nome] or saidas.get(n, [])
    if not ss:
        continue
    if prot(nome, tipo, ab):
        nos_prot.add(n)
    if tipo == 'RD' and not ab and cap.get(nome, '') != 'LAM':
        if any(cls[s] == 3 for s in ss):
            A.append({'chave': nome, 'al': al, 'km_jusante': round(sum(sub[s] for s in ss) / 1000, 1), 'll': ll(n)})
    if prot(nome, tipo, ab) and any(cls[s] == 3 for s in ss):
        pai = R.span_pai[ss[0]]
        if pai is not None and cls[pai] < 3:
            fr = sum(sub[s] for s in ss) / max(km_al[al], 1)
            if fr >= 0.5:
                B.append({'chave': nome, 'tipo': tipo, 'elo': cap.get(nome, ''), 'al': al, 'pct_alimentador': round(fr * 100),
                          'km_jusante': round(sum(sub[s] for s in ss) / 1000, 1), 'll': ll(n)})
C = collections.Counter()
C_ex = []
for s in range(N):
    p = R.span_pai[s]
    if p is not None and cls[s] == 3 and cls[p] < 3 and R.up[s] not in nos_prot:
        C[R.al[s]] += sub[s]
        if len(C_ex) < 40:
            C_ex.append({'al': R.al[s], 'km_jusante': round(sub[s] / 1000, 1), 'll': ll(R.up[s])})
D = collections.Counter()
for s in range(N):
    if R.tt[s] in ('1', '2') and cls[s] == 3:
        D[R.al[s]] += R.m[s]
A.sort(key=lambda r: -r['km_jusante'])
B.sort(key=lambda r: -r['km_jusante'])
print('A. religador com T3 logo depois: %d (%.0f km a jusante)' % (len(A), sum(r['km_jusante'] for r in A)))
for r in A[:6]:
    print('   ', r)
print('B. proteção que leva >= 50%% do alimentador para T3: %d' % len(B))
for r in B[:8]:
    print('   ', r)
print('C. entra em T3 sem proteção no nó: %d pontos, %.0f km' % (sum(1 for _ in C_ex), sum(C.values()) / 1000))
for r in C_ex[:6]:
    print('   ', r)
print('D. GIS T1/T2 que agora é T3: %.0f km em %d alimentadores; maiores: %s'
      % (sum(D.values()) / 1000, len(D), [(a, round(v / 1000, 1)) for a, v in D.most_common(8)]))
json.dump({'A': A, 'B': B, 'C': C_ex, 'D': {a: round(v / 1000, 2) for a, v in D.most_common()}},
          open(os.path.join(AQUI, 'diag_t3.json'), 'w', encoding='utf-8'))
