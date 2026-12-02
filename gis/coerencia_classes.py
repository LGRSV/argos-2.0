# Coerência da classificação (pedido do João, 02/12/2026: "T3 no meio do T2 não era pra acontecer nunca"; "nem esse T1
# entre as duas"). Do DJ para a ponta a classe só pode subir (T1 -> T2 -> T3), nunca voltar: um vão com classe menor que a de
# algum vão a montante dele mostra que esse trecho a montante está errado (ex.: T3 entre dois T2, T3 entre dois T1). Aqui
# cada vão T1 e T2 "puxa" a montante dele para a mesma classe até encontrar vão de classe igual ou menor.
# Lê a classificação atual (GIS + gis/classes_vao.json) e grava os vãos que mudaram no classes_vao.json.
# Uso: py -3 -X utf8 gis/coerencia_classes.py [--simula]   (o último passo antes do reclassifica_tudo.py --de 2)
import collections
import json
import os
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import gis_lib as G  # noqa: E402
import gera_faixa_gis as F  # noqa: E402


def main():
    t0 = time.time()
    simula = '--simula' in sys.argv
    R = F.Rede(G.pasta_gpkg())
    N = len(R.vid)
    cls = [int(t) if t in ('1', '2', '3') else 3 for t in R.tt]
    muda, km, antes = {}, collections.Counter(), collections.Counter()
    for c in (1, 2):
        for s in range(N):
            if cls[s] != c:
                continue
            p = R.span_pai[s]
            vis = set()
            while p is not None and p not in vis and cls[p] > c:
                vis.add(p)
                antes[(cls[p], c)] += 1
                cls[p] = c
                muda[R.vid[p]] = 'T%d' % c
                km[R.al[p]] += R.m[p]
                p = R.span_pai[p]
    print('vãos corrigidos: %d (%.1f km) em %d alimentadores; %s; %.0f s'
          % (len(muda), sum(km.values()) / 1000, len(km),
             {'T%d->T%d' % k: v for k, v in sorted(antes.items())}, time.time() - t0))
    for al, m in km.most_common(8):
        print('  %s %.1f km' % (al, m / 1000))
    if simula:
        return
    with open(G.CLASSES_VAO, encoding='utf-8') as f:
        d = json.load(f)
    d.setdefault('vaos', {}).update(muda)
    d['coerencia'] = {'vaos': len(muda), 'km': round(sum(km.values()) / 1000, 1), 'gerado': time.strftime('%Y-%m-%d %H:%M')}
    with open(G.CLASSES_VAO, 'w', encoding='utf-8') as f:
        json.dump(d, f)


if __name__ == '__main__':
    main()
