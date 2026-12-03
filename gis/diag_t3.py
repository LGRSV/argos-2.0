# Diagnóstico do T3 (pedido do João, 03/12/2026: "a classificação do T3 parece incorreta algumas vezes").
# Lê a classificação final (gis/classes_vao.json) e a topologia da base GIS e lista os casos suspeitos:
#   A. religador fechado com o vão logo depois em T3 (religador dentro de zona T3; RD com "LAM" no elo também conta);
#   B. proteção que leva para T3 mais da metade do alimentador (o tronco virou T3); em_serie = sem ramo irmão no nó;
#   C. vão que vira T3 sem proteção na entrada (nem no nó, nem a chave do bloco a poucos metros), separado em
#      corredor_t1 (o vão de cima é T1: corredor intermunicipal/entre zonas urbanas atravessando zona T3) e outro;
#   D. diferença com o TIPO_TRECHO original do GIS (GIS T1/T2 e agora T3), por alimentador;
#   E. religador/proteção fechados que não agem em nenhum vão (classifica_regras.efeitos não os reconhece);
#   F. alimentadores sem T1 ou sem T2 (com o número de religadores fechados);
#   G. alimentador sem DJ no site (fonte chutada) e pedaços sem ligação no GIS (começam como se fossem a saída do DJ);
#   H. elos fora do padrão (nem nK/nH/nT/LAM/0) que contam como proteção.
# Grava gis/diag_t3.json com os casos (lat/lon) para conferir no mapa.
# Uso: py -3 -X utf8 gis/diag_t3.py
import collections
import json
import math
import os
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
os.environ['ARGOS_SEM_CLASSES'] = '1'
import gis_lib as G  # noqa: E402
import gera_faixa_gis as F  # noqa: E402
import classifica_regras as CR  # noqa: E402

ELO_PADRAO = re.compile(r'^\d+([.,]\d+)?[KHT]$')


def diagnostico(R, cls, cap):
    """Casos suspeitos da classificação cls (lista de 1/2/3 por vão) na Rede R. Devolve o dict gravado no diag_t3.json."""
    N = len(R.vid)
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
    ef, nome_s, elo_s = CR.efeitos(R, cap)
    agiu = collections.Counter(n for n in nome_s if n)

    A, B = [], []
    for nome, (n, ab, al, xy, tipo) in R.chave_info.items():
        ss = [s for s in saidas.get(n, ()) if R.blo[s] == nome] or saidas.get(n, [])
        if not ss or ab:
            continue
        if tipo in CR.RL and any(cls[s] == 3 for s in ss):
            A.append({'chave': nome, 'al': al, 'elo': cap.get(nome, ''), 'km_jusante': round(sum(sub[s] for s in ss) / 1000, 1),
                      'll': ll(n)})
        if CR.protecao(nome, tipo, cap) and any(cls[s] == 3 for s in ss):
            pai = R.span_pai[ss[0]]
            if pai is not None and cls[pai] < 3:
                fr = sum(sub[s] for s in ss) / max(km_al[al], 1)
                if fr >= 0.5:
                    B.append({'chave': nome, 'tipo': tipo, 'elo': cap.get(nome, ''), 'al': al, 'pct_alimentador': round(fr * 100),
                              'km_jusante': round(sum(sub[s] for s in ss) / 1000, 1), 'em_serie': len(filhos[pai]) == 1,
                              'dist_dj_km': round(R.dist[pai] / 1000, 2), 'll': ll(n)})
    C = collections.Counter()
    C_ex = []
    for s in range(N):
        p = R.span_pai[s]
        if p is not None and cls[s] == 3 and cls[p] < 3 and ef[s] != 'FU':
            k = 'corredor_t1' if cls[p] == 1 else 'outro'
            C[k] += sub[s]
            if len(C_ex) < 60:
                C_ex.append({'al': R.al[s], 'tipo': k, 'km_jusante': round(sub[s] / 1000, 1), 'll': ll(R.up[s])})
    D = collections.Counter()
    for s in range(N):
        if R.tt[s] in ('1', '2') and cls[s] == 3:
            D[R.al[s]] += R.m[s]
    E = []
    for nome, (n, ab, al, xy, tipo) in R.chave_info.items():
        if ab or not (tipo in CR.RL or CR.protecao(nome, tipo, cap)) or agiu[nome]:
            continue
        sai = saidas.get(n, [])
        if not sai:
            mot = 'nenhum vão sai do nó da chave (ponta ou sentido invertido)'
        elif all(R.blo[s] != nome for s in sai) and R.head.get(nome) == n:
            mot = 'o bloco da chave chega no nó por baixo (sentido da Rede contra o bloco do GIS)'
        else:
            mot = 'outra chave do mesmo nó age antes'
        E.append({'chave': nome, 'tipo': tipo, 'elo': cap.get(nome, ''), 'al': al, 'motivo': mot, 'll': ll(n)})
    n_rd = collections.Counter(al for nome, (n, ab, al, xy, tipo) in R.chave_info.items() if tipo in CR.RL and not ab)
    kc = collections.defaultdict(collections.Counter)
    for s in range(N):
        kc[R.al[s]][cls[s]] += R.m[s]
    Fs = {'sem_t1': {a: {'km': round(sum(c.values()) / 1000, 1), 'religadores': n_rd[a]} for a, c in kc.items() if c[1] < 1},
          'sem_t2': {a: {'km': round(sum(c.values()) / 1000, 1), 'religadores': n_rd[a]} for a, c in kc.items() if c[2] < 1}}
    Gs = {'fonte_sem_dj': {a: {'nota': f[1], 'dist_m': f[2]} for a, f in R.fonte.items() if f[1] != 'DJ do site'},
          'pedaco_sem_ligacao': {}}
    for s in range(N):
        if R.span_pai[s] is None and R.up[s] is not None and R.up[s] != R.fonte.get(R.al[s], (None,))[0] and sub[s] > 1000:
            Gs['pedaco_sem_ligacao'].setdefault(R.al[s], []).append({'km': round(sub[s] / 1000, 1), 'classe': 'T%d' % cls[s], 'll': ll(R.up[s])})
    H = collections.Counter()
    for nome, (n, ab, al, xy, tipo) in R.chave_info.items():
        e = cap.get(nome, '').replace(' ', '').upper()
        if CR.protecao(nome, tipo, cap) and not ELO_PADRAO.match(e):
            H[e] += 1
    A.sort(key=lambda r: -r['km_jusante'])
    B.sort(key=lambda r: -r['km_jusante'])
    return {'A': A, 'B': B, 'C': C_ex, 'C_km': {k: round(v / 1000, 1) for k, v in C.items()},
            'D': {a: round(v / 1000, 2) for a, v in D.most_common()}, 'E': E, 'F': Fs, 'G': Gs, 'H': dict(H)}


def resumo(d, log=print):
    log('A. religador com T3 logo depois: %d (%.0f km a jusante)' % (len(d['A']), sum(r['km_jusante'] for r in d['A'])))
    for r in d['A'][:6]:
        log('   ', r)
    log('B. proteção que leva >= 50%% do alimentador para T3: %d (%d em série no tronco)' % (len(d['B']), sum(1 for r in d['B'] if r['em_serie'])))
    for r in d['B'][:8]:
        log('   ', r)
    log('C. entra em T3 sem proteção na entrada: %s km (jusante)' % d['C_km'])
    for r in d['C'][:6]:
        log('   ', r)
    log('D. GIS T1/T2 que agora é T3: %.0f km em %d alimentadores; maiores: %s'
        % (sum(d['D'].values()), len(d['D']), list(d['D'].items())[:8]))
    log('E. religador/proteção que não age: %d %s' % (len(d['E']), dict(collections.Counter(r['motivo'] for r in d['E']))))
    for r in d['E'][:6]:
        log('   ', r)
    log('F. alimentadores sem T1: %d; sem T2: %d (%d sem religador)' % (
        len(d['F']['sem_t1']), len(d['F']['sem_t2']), sum(1 for v in d['F']['sem_t2'].values() if not v['religadores'])))
    log('G. fonte sem DJ no site: %s; pedaços sem ligação: %s' % (
        sorted(d['G']['fonte_sem_dj']), {a: sum(x['km'] for x in v) for a, v in d['G']['pedaco_sem_ligacao'].items()}))
    log('H. elos fora do padrão que contam como proteção: %s' % d['H'])


def main():
    base = G.pasta_gpkg()
    cv = json.load(open(G.CLASSES_VAO, encoding='utf-8'))['vaos']
    cap = CR.le_caps(base)
    R = F.Rede(base, log=lambda *a: None)
    cls = [int(cv.get(R.vid[s], 'T' + (R.tt[s] if R.tt[s] in '123' else '3'))[1]) for s in range(len(R.vid))]
    d = diagnostico(R, cls, cap)
    resumo(d)
    with open(os.path.join(AQUI, 'diag_t3.json'), 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False)


if __name__ == '__main__':
    main()
