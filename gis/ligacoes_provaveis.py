# Ligações que faltam no desenho (pedido do João, 02/12/2026: "tem pontos que a rede parece incompleta; desenhe esses
# pontos se realmente não tiverem no cadastro, pelo mais provável"). A topologia (gis/topologia.py) liga os vãos pelo
# vértice exato, pelos jumpers de MT, pela ponta solta da NA e pelas pontes de reserva (ponta solta a poucos metros, no mesmo
# poste); nesses três últimos casos a ponta de um vão não encosta na do outro e o mapa mostra um buraco. Aqui, para cada vão
# ligado à fonte, se a ponta dele do lado de montante não coincide com o nó (mais de 0,5 m), sai um traço da ponta até o nó.
# Grava site/dados/redes/ligacoes/<i>_<j>.json.gz (célula de 0,05 grau) e indice.json: {"gerado", "lig": [[lat1, lon1, lat2, lon2, alimentador, metros, tipo],
# ...]} (+ classe 1/2/3 do vão) com tipo 'j' (jumper/vértice no mesmo poste, até 5 m) ou 'p' (provável, mais longe: não está no cadastro).
# Uso: py -3 -X utf8 gis/ligacoes_provaveis.py
import collections
import json
import math
import os
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import gis_lib as G  # noqa: E402
import gera_faixa_gis as F  # noqa: E402

MIN_M = 0.5
SAIDA = os.path.join(AQUI, '..', 'site', 'dados', 'redes', 'ligacoes_provaveis.json')


def main():
    t0 = time.time()
    R = F.Rede(G.pasta_gpkg())
    N = len(R.vid)
    lig, dist = [], collections.Counter()
    vistos = set()
    for s in range(N):
        u = R.up[s]
        if u is None:
            continue
        pts = R.geo[s]
        if not pts:
            continue
        ux, uy = R.xy[u]
        a, b = pts[0], pts[-1]
        da, db = math.hypot(a[0] - ux, a[1] - uy), math.hypot(b[0] - ux, b[1] - uy)
        p, d = (a, da) if da <= db else (b, db)
        if d <= MIN_M:
            continue
        k = (round(p[0], 1), round(p[1], 1), round(ux, 1), round(uy, 1))
        if k in vistos:
            continue
        vistos.add(k)
        la, lo = G.para_ll(R.srs, *p)
        lb, lb2 = G.para_ll(R.srs, ux, uy)
        lig.append([round(la, 6), round(lo, 6), round(lb, 6), round(lb2, 6), R.al[s], round(d, 1), 'j' if d <= 5 else 'p',
                    int(R.tt[s]) if R.tt[s] in ('1', '2', '3') else 3])
        dist['<=5' if d <= 5 else '<=30' if d <= 30 else '<=150' if d <= 150 else '>150'] += 1
    # por célula de 0,05 grau (o mapa só baixa as da tela, do zoom 15 em diante), gzip
    import gzip
    import shutil
    pasta = os.path.join(os.path.dirname(SAIDA), 'ligacoes')
    shutil.rmtree(pasta, ignore_errors=True)
    os.makedirs(pasta)
    cel = collections.defaultdict(list)
    for r in lig:
        cel[(int((r[0] + 90) // 0.05), int((r[1] + 180) // 0.05))].append(r)
    tot = 0
    for (i, j), rs in cel.items():
        q = os.path.join(pasta, '%d_%d.json.gz' % (i, j))
        with gzip.open(q, 'wb', compresslevel=9) as f:
            f.write(json.dumps(rs, separators=(',', ':')).encode())
        tot += os.path.getsize(q)
    with open(os.path.join(pasta, 'indice.json'), 'w', encoding='utf-8') as f:
        json.dump({'gerado': time.strftime('%Y-%m-%d %H:%M'), 'cel': 0.05, 'n': len(lig),
                   'celulas': sorted('%d_%d' % k for k in cel)}, f, separators=(',', ':'))
    if os.path.exists(SAIDA):
        os.remove(SAIDA)
    print('ligações no desenho: %d em %d células, %d KB (gzip); distâncias: %s; %.0f s'
          % (len(lig), len(cel), tot // 1024, dict(dist), time.time() - t0))


if __name__ == '__main__':
    main()
