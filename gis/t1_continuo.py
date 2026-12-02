# T1 contínuo (pedido do João, 02/12/2026): na classificação original do GIS (TIPO_TRECHO), o caminho do DJ até um vão T1
# às vezes tem pedaços T2 no meio ("entre um trecho e outro ainda tá a classificação do T2"). Aqui todo vão T2 que fica no
# caminho da fonte (DJ) até algum vão T1 do mesmo alimentador vira T1. O resto fica como no GIS.
# Grava gis/classes_vao.json só com os vãos que mudaram ({"vaos": {Id: "T1"}}); os geradores leem dali (gis_lib.classe_vao).
# Uso: py -3 -X utf8 gis/t1_continuo.py   e depois   py -3 -X utf8 gis/reclassifica_tudo.py --de 2
import collections
import json
import os
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
os.environ['ARGOS_SEM_CLASSES'] = '1'          # a classificação de partida é a do GIS, sem o classes_vao.json antigo
import gis_lib as G  # noqa: E402
import gera_faixa_gis as F  # noqa: E402


def main():
    t0 = time.time()
    R = F.Rede(G.pasta_gpkg())
    N = len(R.vid)
    muda, km = {}, collections.Counter()
    vistos = set()
    for s in range(N):
        if R.tt[s] != '1':
            continue
        al = R.al[s]
        for n in (R.n1[s], R.n2[s]):
            if (al, n) in vistos:
                continue
            vistos.add((al, n))
            cad = R.cadeia(n, al) or []
            for v in cad:
                if R.tt[v] == '2' and R.vid[v] not in muda:
                    muda[R.vid[v]] = 'T1'
                    km[al] += R.m[v]
    with open(G.CLASSES_VAO, 'w', encoding='utf-8') as f:
        json.dump({'regra': 'T1 contínuo: T2 no caminho DJ -> T1 vira T1 (t1_continuo.py)', 'gerado': time.strftime('%Y-%m-%d %H:%M'),
                   'vaos': muda}, f)
    print('vãos T2 -> T1: %d (%.1f km) em %d alimentadores; %.0f s' % (len(muda), sum(km.values()) / 1000, len(km), time.time() - t0))
    for al, m in km.most_common(8):
        print('  %s %.1f km' % (al, m / 1000))


if __name__ == '__main__':
    main()
