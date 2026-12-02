# T1 entre alimentadores (pedido do João, 02/12/2026): o tronco entre duas cidades às vezes é T1 de um alimentador, um
# pedaço T2 do fim dele até a chave NA e T1 do alimentador vizinho do outro lado. Aqui o T2 que liga o T1 de um
# alimentador ao T1 de outro (no mesmo nó ou pela NA, até 15 m), sem passar por T3 (fusível), vira T1 nos dois lados.
# Lê a classificação atual (GIS + gis/classes_vao.json) e acrescenta os vãos que mudaram no próprio classes_vao.json.
# Uso: py -3 -X utf8 gis/t1_entre_alimentadores.py   (depois do classes_reclass_gis.py --original-t1)
import collections
import json
import os
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import gis_lib as G  # noqa: E402
import gera_faixa_gis as F  # noqa: E402

RAIO_NA = 15.0     # m entre a ponta solta pela NA e o nó do outro alimentador
MAX_T2_M = 60000   # caminho T2 até o T1 de no máximo 60 km (evita ligar ramais longos)


def prefixo_t2(R, n, al):
    """Vãos do nó n até o primeiro T1 do alimentador al, se forem todos T2 (sem T3); None se não chega num T1 assim."""
    out, m = [], 0.0
    for s in R.cadeia(n, al):
        t = R.tt[s]
        if t == '1':
            return out
        if t != '2':
            return None
        out.append(s)
        m += R.m[s]
        if m > MAX_T2_M:
            return None
    return None


OUTRO_M = 5000     # do outro lado da NA basta chegar no T1 em até 5 km, qualquer classe no meio (ex.: um T3 curto)


def chega_t1(R, n, al, lim=OUTRO_M):
    m = 0.0
    for s in R.cadeia(n, al):
        if R.tt[s] == '1':
            return True
        m += R.m[s]
        if m > lim:
            return False
    return False


def main():
    t0 = time.time()
    R = F.Rede(G.pasta_gpkg())
    N = len(R.vid)
    # pares de pontas que ligam alimentadores diferentes: nó comum e ponta solta pela NA perto de nó de outro alimentador
    pares = set()
    for n, vs in R.adj.items():
        als = sorted({R.al[s] for s in vs})
        for i in range(len(als)):
            for j in range(i + 1, len(als)):
                pares.add(((n, als[i]), (n, als[j])))
    for (s, lado) in R.T.na_ends:
        n = R.n1[s] if lado == 0 else R.n2[s]
        if n not in R.xy:
            continue
        x, y = R.xy[n]
        al = R.al[s]
        m, d = R.gnos.perto(x, y, RAIO_NA, filtro=lambda k: k != n and any(R.al[v] != al for v in R.adj.get(k, ())))
        if m is not None:
            for v in R.adj.get(m, ()):
                if R.al[v] != al:
                    pares.add(((n, al), (m, R.al[v])))
    muda, km = {}, collections.Counter()
    for (na, aa), (nb, ab) in pares:
        pa, pb = prefixo_t2(R, na, aa), prefixo_t2(R, nb, ab)
        sel = []
        if pa and (pb is not None or chega_t1(R, nb, ab)):
            sel += pa
        if pb and (pa is not None or chega_t1(R, na, aa)):
            sel += pb
        for s in sel:
            if R.vid[s] not in muda:
                muda[R.vid[s]] = 'T1'
                km[R.al[s]] += R.m[s]
    with open(G.CLASSES_VAO, encoding='utf-8') as f:
        d = json.load(f)
    d.setdefault('vaos', {}).update(muda)
    d['t1_entre_alimentadores'] = {'vaos': len(muda), 'km': round(sum(km.values()) / 1000, 1), 'gerado': time.strftime('%Y-%m-%d %H:%M')}
    with open(G.CLASSES_VAO, 'w', encoding='utf-8') as f:
        json.dump(d, f)
    print('ligações entre alimentadores: %d; vãos T2 -> T1: %d (%.1f km) em %d alimentadores; %.0f s'
          % (len(pares), len(muda), sum(km.values()) / 1000, len(km), time.time() - t0))
    for al, m in km.most_common(10):
        print('  %s %.1f km' % (al, m / 1000))


if __name__ == '__main__':
    main()
