# Redesenha a rede do mapa do estado (site/dados/vizinhos/estado.txt: T1 e T2 de cada alimentador) a partir dos vãos de
# média tensão da base GIS (rede_gsa_blocos.gpkg, camada vaos_mt; TIPO_TRECHO 1 = T1, 2 = T2).
# Mesmo formato de antes (scripts/gera_trechos.py, estado_txt): "código<TAB>T1<TAB>T2", linhas separadas por espaço,
# polilinhas do Google em 1e-4 grau com a diferença acumulando pelo arquivo inteiro. Guarda uma cópia do arquivo antigo.
# As linhas seguem o grafo verdadeiro do GIS (gis/topologia.py: vértice exato + jumpers MT; chave NA solta só o vão que
# ela secciona; encaixe de reserva só para pontas soltas, até 3 m, registrado em auditoria_topologia/encaixes_reserva.csv).
# Antes havia um encaixe de 5 m entre pontas que fechava NA e criava junções falsas (auditoria de topologia, 27/11/2026).
# Coordenadas em 1e-5 grau (PREC) e simplificação de 1 m: de perto o T1/T2 cai nos postes e encaixa no T3 (antes 1e-4 e
# 15 m: deslocava até ~10 m e as pontas não batiam). Uso: py -3 gera_rede_gis.py [tolerância em metros, padrão 1] [--teste arquivo]
import collections
import hashlib
import json
import math
import os
import re
import shutil
import sqlite3
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gis_lib as G  # noqa: E402
import topologia  # noqa: E402

SITE = os.path.join(G.ARGOS, 'site')
VIZ = os.path.join(SITE, 'dados', 'vizinhos')
_num = [a for a in sys.argv[1:] if re.fullmatch(r'\d+(?:\.\d+)?', a)]
TOL = float(_num[0]) if _num else 1.0
# precisão das coordenadas (1e5 = 1e-5 grau, ~1,1 m): vai no indice.json ("estado": [hash, bytes, PREC]); os leitores
# usam a declarada (sem ela, 1e4, o formato antigo)
PREC = 100000
# --teste <arquivo>: grava o estado.txt só nesse arquivo (o site, o indice.json e o alimentadores_gis.json ficam como estão)
TESTE = sys.argv[sys.argv.index('--teste') + 1] if '--teste' in sys.argv else None


def cadeias(T, vaos):
    """Junta os vãos (índices da Topologia T) em linhas contínuas pelo grafo verdadeiro (vértice exato + jumpers; a NA
    solta a ponta do vão que ela secciona): segue só por nó com exatamente dois vãos do conjunto e quebra nas derivações,
    nas pontas e nas NA. Nada é encaixado por proximidade: o que não está ligado no GIS não é ligado aqui."""
    adj = collections.defaultdict(list)
    for s in vaos:
        adj[T.n1[s]].append(s)
        adj[T.n2[s]].append(s)
    usado = set()
    out = []

    def anda(no, s):
        linha = []
        while True:
            usado.add(s)
            pts = T.pts[s] if T.n1[s] == no else T.pts[s][::-1]
            linha.extend(pts if not linha else pts[1:])
            no = T.n2[s] if T.n1[s] == no else T.n1[s]
            prox = [t for t in adj[no] if t not in usado]
            if len(adj[no]) != 2 or not prox:
                return linha
            s = prox[0]

    for no in sorted(adj):                                 # começa nas pontas e derivações (ordem fixa: mesmo arquivo)
        l = adj[no]
        if len(l) != 2:
            for s in l:
                if s not in usado:
                    out.append(anda(no, s))
    for s in vaos:                                         # o que sobrou (anéis)
        if s not in usado:
            out.append(anda(T.n1[s], s))
    return out


def dp(pts, tol):
    """Douglas-Peucker (em metros, UTM)."""
    if len(pts) < 3:
        return pts
    manter = [False] * len(pts)
    manter[0] = manter[-1] = True
    pilha = [(0, len(pts) - 1)]
    t2 = tol * tol
    while pilha:
        a, b = pilha.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        L2 = dx * dx + dy * dy
        mx, mi = -1.0, -1
        for i in range(a + 1, b):
            x, y = pts[i]
            if L2 == 0:
                d = (x - x1) ** 2 + (y - y1) ** 2
            else:
                t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / L2))
                d = (x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2
            if d > mx:
                mx, mi = d, i
        if mx > t2:
            manter[mi] = True
            pilha += [(a, mi), (mi, b)]
    return [p for p, m in zip(pts, manter) if m]


def enc_num(v):
    v = ~(v << 1) if v < 0 else v << 1
    s = []
    while v >= 0x20:
        s.append(chr((0x20 | (v & 0x1f)) + 63))
        v >>= 5
    s.append(chr(v + 63))
    return ''.join(s)


def main():
    base = G.pasta_gpkg()
    if not base:
        raise SystemExit('Não achei a base GIS.')
    t0 = time.time()
    T = topologia.Topologia(base)                          # grafo verdadeiro (vértice exato + jumpers; NA solta o vão)
    srs = T.srs
    por = collections.defaultdict(lambda: {'1': [], '2': [], '3': []})
    todos = set()
    caixa = {}
    for s in range(len(T.vid)):
        al, tt = T.al[s], T.tt[s]
        todos.add(al)
        for x, y in (T.pts[s][0], T.pts[s][-1]):           # caixa do alimentador: a rede inteira (T1, T2, T3 e sem classe)
            lat, lon = G.para_ll(srs, x, y)
            b = caixa.setdefault(al, [lat, lon, lat, lon])
            b[0], b[1], b[2], b[3] = min(b[0], lat), min(b[1], lon), max(b[2], lat), max(b[3], lon)
        if tt in ('1', '2', '3'):
            por[al][tt].append(s)
    # alimentador quase todo em T3 (T1+T2 com menos de 200 m): o T3 entra como T2, para ele não sumir do mapa
    comp = lambda ss: sum(math.dist(a, b) for s in ss for a, b in zip(T.pts[s], T.pts[s][1:]))
    promovidos = []
    for al, d in por.items():
        if comp(d['1']) + comp(d['2']) < 200 and d['3']:
            d['2'] = d['2'] + d['3']
            promovidos.append(al)
    print('alimentadores com T3 desenhado como T2 (sem T1/T2 no cadastro):', ', '.join(sorted(promovidos)) or 'nenhum')

    # alimentadores sem rede MT desenhável (pedido do usuário): com rede BT de verdade (> 1 km), a BT entra no lugar do T2;
    # os outros viram um ponto (tracinho de ~11 m) no centro do que tiverem no GIS (vão MT, trafo)
    padrao = lambda a: bool(a) and (bool(re.fullmatch(r'[A-Z]{2}\d{8}', a)) or a in todos)
    com_mt = {a for a, d in por.items() if comp(d['1']) + comp(d['2']) >= 1}
    sem_mt = lambda a: a not in com_mt
    centro = collections.defaultdict(lambda: [0.0, 0.0, 0])
    bt = {}                                   # (a BT agora é camada própria, laranja: aqui todos viram ponto)
    eto = sqlite3.connect('file:%s?mode=ro' % os.path.join(base, 'rede_gsa_eto.gpkg').replace(os.sep, '/'), uri=True)
    for al, blob in eto.execute('select Alimentador, geom from transformadores'):
        if padrao(al) and sem_mt(al):
            for parte in G.geom(blob):
                for x, y in parte:
                    c_ = centro[al]; c_[0] += x; c_[1] += y; c_[2] += 1
    eto.close()
    for al, d in por.items():
        if sem_mt(al):
            for s_ in d['1'] + d['2'] + d['3']:
                for x, y in T.pts[s_]:
                    c_ = centro[al]; c_[0] += x; c_[1] += y; c_[2] += 1
    com_bt = []
    for al, segs in bt.items():
        if comp(segs) > 1000:
            por[al]['2'] = por[al]['2'] + segs
            todos.add(al)
            com_bt.append('%s (%.1f km de BT)' % (al, comp(segs) / 1000))
            for s_ in segs:
                for x, y in (s_[0], s_[-1]):
                    lat, lon = G.para_ll(srs, x, y)
                    b = caixa.setdefault(al, [lat, lon, lat, lon])
                    b[0], b[1], b[2], b[3] = min(b[0], lat), min(b[1], lon), max(b[2], lat), max(b[3], lon)
    print('sem rede MT, desenhados pela rede BT:', ', '.join(com_bt) or 'nenhum')
    pontos = {}
    for al, (sx, sy, n) in centro.items():
        if n and not (al in por and comp(por[al]['1']) + comp(por[al]['2']) >= 1):
            lat, lon = G.para_ll(srs, sx / n, sy / n)       # (EPSG:31982 nas duas camadas)
            pontos[al] = (lat, lon)
            todos.add(al)
            caixa.setdefault(al, [lat, lon, lat, lon])
    print('vãos lidos em %.0f s; %d alimentadores, %d com T1/T2' % (time.time() - t0, len(todos), len(por)))

    # no mapa: os alimentadores do ARGOS (com página em site/alimentadores) + os do GIS sem página que têm rede de verdade
    # (>= 1 km de T1/T2: PS01112193, LD01104052, LD01926241 em 30/11); os quase vazios ficam de fora. A lista vai em
    # dados/alimentadores_gis.json ("no_mapa") e o gera_faixa_gis.py usa a mesma.
    paginas = set(os.listdir(os.path.join(SITE, 'alimentadores')))
    no_mapa = set(a for a in todos if a in paginas or (a in por and comp(por[a]['1']) + comp(por[a]['2']) >= 1000))
    fora = sorted(a for a in todos if a not in no_mapa)
    por = {a: v for a, v in por.items() if a in no_mapa}
    pontos = {a: v for a, v in pontos.items() if a in no_mapa}
    print('no mapa: %d (%d com página + %s); fora: %s' % (len(no_mapa), len(no_mapa & paginas),
          ', '.join(sorted(no_mapa - paginas)) or 'nenhum sem página', ', '.join(fora) or 'nenhum'))

    linhas_txt = []
    la0 = lo0 = 0
    for al in sorted(por):
        cols = [al]
        for tt in ('1', '2'):
            partes = []
            for c in cadeias(T, por[al][tt]):
                c = dp(c, TOL)
                ll = []
                for x, y in c:
                    lat, lon = G.para_ll(srs, x, y)
                    p = (round(lat * PREC), round(lon * PREC))
                    if not ll or ll[-1] != p:
                        ll.append(p)
                if len(ll) < 2:
                    continue
                s = []
                for la, lo in ll:
                    s.append(enc_num(la - la0) + enc_num(lo - lo0))
                    la0, lo0 = la, lo
                partes.append(''.join(s))
            cols.append(' '.join(partes))
        if cols[1] or cols[2]:
            linhas_txt.append('\t'.join(cols))
            pontos.pop(al, None)
    for al, (lat, lon) in sorted(pontos.items()):      # ponto: tracinho de 1e-4 grau (~11 m), no T2
        s_ = ''
        for la, lo in ((round(lat * PREC), round(lon * PREC)), (round(lat * PREC), round(lon * PREC) + round(PREC / 1e4))):
            s_ += enc_num(la - la0) + enc_num(lo - lo0)
            la0, lo0 = la, lo
        linhas_txt.append('\t'.join([al, '', s_]))
    print('como ponto:', ', '.join(sorted(pontos)) or 'nenhum')
    txt = '\n'.join(linhas_txt) + '\n'
    if TESTE:
        with open(TESTE, 'w', encoding='utf-8', newline='\n') as f:
            f.write(txt)
        print('teste: %s (%d alimentadores, %.0f KB); o site não foi mexido' % (TESTE, len(linhas_txt), len(txt.encode('utf-8')) / 1024))
        return

    # guarda o arquivo antigo uma vez só
    est = os.path.join(VIZ, 'estado.txt')
    bkp = os.path.join(VIZ, 'estado.antes_gis.txt')
    if os.path.exists(est) and not os.path.exists(bkp):
        shutil.copy2(est, bkp)
    ind = os.path.join(VIZ, 'indice.json')
    if os.path.exists(ind) and not os.path.exists(ind + '.antes_gis'):
        shutil.copy2(ind, ind + '.antes_gis')
    with open(est + '.tmp', 'w', encoding='utf-8', newline='\n') as f:
        f.write(txt)
    os.replace(est + '.tmp', est)                          # (troca de uma vez: quem lê nunca pega o arquivo pela metade)
    with open(ind, encoding='utf-8') as f:
        j = json.load(f)
    dados = txt.encode('utf-8')
    j['estado'] = [hashlib.md5(dados).hexdigest()[:8], len(dados), PREC]
    with open(ind, 'w', encoding='utf-8') as f:
        json.dump(j, f, ensure_ascii=False, separators=(',', ':'))
    # alimentadores do GIS (para a busca e o mapa saberem quais existem): código, caixa e se tem página no site
    paginas = set(os.listdir(os.path.join(SITE, 'alimentadores')))
    novos = sorted(a for a in todos if a not in paginas)
    with open(os.path.join(SITE, 'dados', 'alimentadores_gis.json'), 'w', encoding='utf-8') as f:
        json.dump({'gerado': time.strftime('%Y-%m-%d %H:%M'), 'total': len(todos), 'sem_pagina': novos,
                   'no_mapa': sorted(no_mapa),
                   'caixa': {a: [round(v, 5) for v in b] for a, b in caixa.items()}}, f, ensure_ascii=False, separators=(',', ':'))
    print('estado.txt: %d alimentadores desenhados, %.0f KB (tolerância %.0f m)' % (len(linhas_txt), len(dados) / 1024, TOL))
    print('Alimentadores no GIS sem página no ARGOS:', ', '.join(novos) or 'nenhum')


if __name__ == '__main__':
    main()
