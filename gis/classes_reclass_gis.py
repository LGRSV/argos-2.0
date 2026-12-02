# Classe da reclassificação do ARGOS 2.0 (gis/reclass_v2/gera_reclass_v2.py: reclassifica) em cada vão da base GIS, para
# gerar a faixa com a classificação certa: py -3 -X utf8 gis/gera_faixa_gis.py --com-t3 --classes <saida deste script>.
# Casa cada vão do GIS com o vão do ARGOS 2.0 do mesmo alimentador pelo ponto do meio (até TOL m). Vão sem par fica com
# a classe do GIS (o gerador da faixa já faz isso).
# Uso: py -3 -X utf8 gis/classes_reclass_gis.py saida.json
import collections
import json
import math
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.join(AQUI, 'reclass_v2'))
import gis_lib as G  # noqa: E402
import gera_reclass_v2 as RC  # noqa: E402
import topologia  # noqa: E402

TOL = 15.0   # m


MODO = 'reclass'


def main(saida):
    global MODO
    if '--original-t1' in sys.argv:
        # Pedido do João (02/12/2026): a classificação original do ARGOS 2.0 é a mais certa; só o T1 "furado" entre as
        # cidades (o tronco que segue como T2 depois do religador) vira T1 até a área urbana de outra cidade, sem passar
        # fusível, sem a regra da LAM e sem contar a divisa.
        MODO = 'original_t1'
        RC.T1_PASSA_FUSIVEL, RC.DIVISA_FAZ_T1, RC.LAM_CONTINUA_T2 = False, False, False
    urb = RC.Urbano()
    ref = {}   # al -> grade {(i, j): [(lat, lon, classe)]}
    CEL = 0.0005
    n_ref = 0
    for f in sorted(os.listdir(RC.DA)):
        if not f.endswith('.json'):
            continue
        with open(os.path.join(RC.DA, f), encoding='utf-8') as fh:
            d = json.load(fh)
        try:
            _, _, ctx = RC.reclassifica(d, urb)
        except Exception as e:
            print('falhou', f, e)
            continue
        g = ref.setdefault(d['alimentador'], collections.defaultdict(list))
        cls = ctx['classe']
        if MODO == 'original_t1':                       # original do ARGOS 2.0 + T2 no caminho até a área urbana vira T1
            cls = ['T1' if (a == 'T2' and c == 'T1') else a for a, c in zip(ctx['cls_ant'], ctx['classe'])]
        for v, c in zip(ctx['V'], cls):
            la, lo = (v[1] + v[3]) / 2, (v[0] + v[2]) / 2
            g[(int(la // CEL), int(lo // CEL))].append((la, lo, c))
            n_ref += 1
    print('vãos do ARGOS 2.0 reclassificados:', n_ref, 'em', len(ref), 'alimentadores', flush=True)
    T = topologia.Topologia(G.pasta_gpkg(), log=lambda *a: None)
    out, cont = {}, collections.Counter()
    for s, vid in enumerate(T.vid):
        g = ref.get(T.al[s])
        if not g:
            cont['sem_al'] += 1
            continue
        p = T.pts[s][len(T.pts[s]) // 2]
        if len(T.pts[s]) >= 2 and len(T.pts[s]) % 2 == 0:
            a, b = T.pts[s][len(T.pts[s]) // 2 - 1], T.pts[s][len(T.pts[s]) // 2]
            p = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        la, lo = G.para_ll(T.srs, p[0], p[1])
        i, j = int(la // CEL), int(lo // CEL)
        best, bd = None, TOL
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for (ra, ro, c) in g.get((i + di, j + dj), ()):
                    dd = math.hypot((ra - la) * 111320, (ro - lo) * 111320 * math.cos(math.radians(la)))
                    if dd < bd:
                        best, bd = c, dd
        if best:
            out[vid] = best
            cont['casado'] += 1
            cont[best] += 1
        else:
            cont['sem_par'] += 1
    with open(saida, 'w', encoding='utf-8') as fh:
        json.dump({'vaos': out}, fh)
    print(dict(cont))


if __name__ == '__main__':
    main([a for a in sys.argv[1:] if not a.startswith('--')][0])
