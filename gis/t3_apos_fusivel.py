# T3 depois de chave fusível (pedido do João, 02/12/2026: "depois da chave fusível vira T3 direto"; caso do ramal com chave
# fusível no meio que continuava T2 até o trafo). Pela base GIS: para cada chave fusível fechada (Style Subcode FU) que
# não é LAM (lâmina), o bloco que ela encabeça e tudo a jusante dele que estava T1/T2 vira T3.
# Lê a classificação atual (GIS + gis/classes_vao.json) e grava os vãos que mudaram no próprio classes_vao.json.
# Uso: py -3 -X utf8 gis/t3_apos_fusivel.py [--simula]   (depois do classes_reclass_gis.py e do t1_entre_alimentadores.py)
import collections
import json
import os
import sqlite3
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import gis_lib as G  # noqa: E402
import gera_faixa_gis as F  # noqa: E402

# Só derivação: o fusível de tronco (o 1.0 chamava de FTR) não vira T3. Fica de fora a chave com religador a jusante ou com
# mais de MAX_KM de T1/T2 a jusante (ex.: 0352757015 do LD02424015 levaria 770 km de tronco).
MAX_KM = 5.0
# Toco antes do fusível (pedido do João, 02/12/2026: "aqui já seria um T3 direto, não teria T2"): da derivação no tronco
# até a chave fusível, se tiver até TOCO_M e nenhuma outra chave no meio, vira T3 também.
TOCO_M = 400.0


def main():
    t0 = time.time()
    simula = '--simula' in sys.argv
    base = G.pasta_gpkg()
    con = sqlite3.connect('file:%s?mode=ro' % os.path.join(base, 'rede_gsa_eto.gpkg').replace(os.sep, '/'), uri=True)
    lam = {r[0] for r in con.execute("select Name from equipamentos_isolacao where \"Cap. do dispositivo de Proteção E S\" = 'LAM'")}
    con.close()
    R = F.Rede(base)
    muda, km, por_chave = {}, collections.Counter(), []
    rl_nos = {v[0] for v in R.chave_info.values() if v[4] == 'RL' and not v[1]}
    chv = {v[0] for v in R.chave_info.values()}
    n_fu = n_sem_bloco = 0
    for nome, (n, aberta, al, xy, tipo) in R.chave_info.items():
        if tipo != 'FU' or aberta or nome in lam:
            continue
        n_fu += 1
        if R.head.get(nome) != n:
            n_sem_bloco += 1
            continue
        js = R.jusante_no(n, nome, al)
        alvo = [s for s in js if R.tt[s] in ('1', '2')]
        if sum(R.m[s] for s in alvo) > MAX_KM * 1000:
            continue
        nos = {R.n1[s] for s in js} | {R.n2[s] for s in js}
        if nos & rl_nos:
            continue
        toco, mt = [], 0.0
        for s in R.cadeia(n, al):                       # do fusível para montante até o nó da derivação
            if R.tt[s] not in ('1', '2'):
                toco = []
                break
            toco.append(s)
            mt += R.m[s]
            u = R.up[s]
            if mt > TOCO_M:
                toco = []
                break
            if u is None or len(R.saidas(u, None, al)) > 1:   # chegou na derivação (nó com mais de uma saída)
                break
            if u in chv:                                       # outra chave no caminho: não é toco
                toco = []
                break
        js = list(js) + toco
        m = 0.0
        for s in js:
            if R.tt[s] in ('1', '2') and R.vid[s] not in muda:
                muda[R.vid[s]] = 'T3'
                km[R.al[s]] += R.m[s]
                m += R.m[s]
        if m:
            por_chave.append((m, nome, al))
    print('chaves fusível fechadas (sem LAM): %d (%d sem bloco próprio); vãos T1/T2 -> T3: %d (%.1f km) em %d alimentadores; %.0f s'
          % (n_fu, n_sem_bloco, len(muda), sum(km.values()) / 1000, len(km), time.time() - t0))
    for m, nome, al in sorted(por_chave, reverse=True)[:10]:
        print('  %s %s %.1f km' % (al, nome, m / 1000))
    if simula:
        return
    with open(G.CLASSES_VAO, encoding='utf-8') as f:
        d = json.load(f)
    d.setdefault('vaos', {}).update(muda)
    d['t3_apos_fusivel'] = {'vaos': len(muda), 'km': round(sum(km.values()) / 1000, 1), 'gerado': time.strftime('%Y-%m-%d %H:%M')}
    with open(G.CLASSES_VAO, 'w', encoding='utf-8') as f:
        json.dump(d, f)


if __name__ == '__main__':
    main()
