# Classificação T1/T2/T3 direto da base GIS, pelas regras do João (02/12/2026):
#   1. T1: do DJ até o primeiro religador (RL), ou o caminho intermunicipal do DJ até a área urbana de outra cidade
#      (regra máxima: vale por cima de RL e de fusível).
#   2. T2: do RL até o próximo RL ou até a próxima chave fusível (dispositivo de manobra, em geral de lâmina "LAM", não
#      conta).
#   3. T3: depois de chave fusível (ou fusível religadora) ou de outro dispositivo de proteção.
# Uma derivação sem dispositivo continua com a classe de onde saiu. Chave aberta (NA) não muda a classe.
# Revisão dos trechos (03/12/2026): religador é o Style Subcode "RD" mesmo com "LAM" no campo do elo (62 religadores
# monofásicos eram ignorados e deixavam T3 depois deles); a chave do bloco que começa num vão também age quando está
# cadastrada a até CHAVE_PERTO_M do nó (religador na outra ponta do jumper/by-pass); elo H com ponto ("0.5H") também é
# elo de transformador. diag_t3.py usa a mesma leitura dos dispositivos (efeitos).
# Grava gis/classes_vao.json com a classe de TODOS os vãos de MT (os geradores leem dali: gis_lib.classe_vao).
# Uso: py -3 -X utf8 gis/classifica_regras.py [--simula]    e depois   py -3 -X utf8 gis/reclassifica_tudo.py --de 2
import collections
import re
import json
import math
import os
import sqlite3
import sys
import time
import unicodedata

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
os.environ['ARGOS_SEM_CLASSES'] = '1'
import gis_lib as G  # noqa: E402
import gera_faixa_gis as F  # noqa: E402

MAX_ENTRE_URB = 150000.0   # ligação entre duas áreas urbanas de no máximo 150 km de rede
ELO_H_MAX_M = 5000.0       # elo H (transformador) com mais que isso a jusante = erro de cadastro
URB_MIN_M = 200.0      # a área urbana de outra cidade conta com pelo menos 200 m de rede do alimentador dentro dela
RL = {'RD'}                        # religador de linha (Style Subcode "RD - Religador de Linha")
# Proteção (João, 02/12/2026): chave fusível, fusível religadora, interruptora sob carga e faca, todas COM elo cadastrado
# ("Cap. do dispositivo de Proteção E S" diferente de vazio/0/LAM). Sem elo e LAM = manobra (não muda a classe).
FUS = {'FU', 'FR', 'IS', 'CF'}
CHAVE_PERTO_M = 30.0   # chave do bloco a até isso do nó onde o bloco começa (mesmo poste/estrutura) também age nele


def sem_acento(s):
    return ''.join(c for c in unicodedata.normalize('NFKD', str(s or '').upper()) if not unicodedata.combining(c)).strip()


class Poligonos:
    """Polígonos (lat/lon) com nome, para saber em qual área um ponto está."""
    CEL = 0.05

    def __init__(self, con, tabela, filtro=None):
        srs = G.srs_da_camada(con, tabela)
        self.p, self.g = [], collections.defaultdict(list)
        for nome, tipo, blob in con.execute('select Name, %s, geom from "%s"' % ('Tipo' if filtro else "''", tabela)):
            if filtro and tipo != filtro:
                continue
            for anel in G.geom(blob):
                r = [G.para_ll(srs, x, y) for x, y in anel]
                la = [a for a, _ in r]
                lo = [b for _, b in r]
                bb = (min(la), max(la), min(lo), max(lo))
                k = len(self.p)
                self.p.append((sem_acento(nome), r, bb))
                for i in range(int(bb[0] // self.CEL), int(bb[1] // self.CEL) + 1):
                    for j in range(int(bb[2] // self.CEL), int(bb[3] // self.CEL) + 1):
                        self.g[(i, j)].append(k)

    @staticmethod
    def _dentro(la, lo, r):
        d, j = False, len(r) - 1
        for i in range(len(r)):
            yi, xi = r[i]
            yj, xj = r[j]
            if (xi > lo) != (xj > lo) and la < (yj - yi) * (lo - xi) / ((xj - xi) or 1e-12) + yi:
                d = not d
            j = i
        return d

    def onde(self, la, lo):
        for k in self.g.get((int(la // self.CEL), int(lo // self.CEL)), ()):
            nome, r, bb = self.p[k]
            if bb[0] <= la <= bb[1] and bb[2] <= lo <= bb[3] and self._dentro(la, lo, r):
                return nome
        return None


def le_caps(base):
    """Name -> "Cap. do dispositivo de Proteção E S" (o elo) de cada chave."""
    con = sqlite3.connect('file:%s?mode=ro' % os.path.join(base, 'rede_gsa_eto.gpkg').replace(os.sep, '/'), uri=True)
    cap = {r[0]: str(r[1] or '').strip() for r in con.execute('select Name, "Cap. do dispositivo de Proteção E S" from equipamentos_isolacao')}
    con.close()
    return cap


def le_areas(base):
    cc = sqlite3.connect('file:%s?mode=ro' % os.path.join(base, 'rede_gsa_complementares.gpkg').replace(os.sep, '/'), uri=True)
    URB = Poligonos(cc, 'urbano_rural', 'Urbano')
    MUN = Poligonos(cc, 'municipios_gsa')
    cc.close()
    return URB, MUN


def main():
    t0 = time.time()
    simula = '--simula' in sys.argv
    base = G.pasta_gpkg()
    cap = le_caps(base)
    URB, MUN = le_areas(base)
    R = F.Rede(base)
    cls = classifica(R, cap, URB, MUN)
    N = len(R.vid)
    print('%.0f s' % (time.time() - t0))
    if simula:
        return
    out = {R.vid[s]: 'T%d' % cls[s] for s in range(N)}
    with open(G.CLASSES_VAO, 'w', encoding='utf-8') as f:
        json.dump({'regra': 'classifica_regras.py: T1 DJ até o 1º RL ou intermunicipal até a área urbana; T2 RL até RL/fusível '
                            '(LAM não conta); T3 depois de fusível', 'gerado': time.strftime('%Y-%m-%d %H:%M'), 'vaos': out}, f)


# Regras do João (03/12/2026), pelo prefixo do número operativo da chave:
#   religador: Style Subcode RD com prefixo 79 (04/12: só o 79; os outros RD abrem T3) -> abre T2 (sempre, até dentro
#     de T3: não existe T3 com religador);
#   fusível: prefixos 03, 33, 02, 40 e 41 (40.. e 41.. incluem religadores de linha/ramal: abrem T3, mesmo sem elo) -> abre T3; LAM e sem elo = manobra
#     (o 40 religador conta mesmo sem elo); fusível depois de fusível continua T3;
#   não dividem trecho: prefixos 88, 80, 90, 31 e 68 (e os que não estão em nenhuma lista).
PREF_FUS = ('03', '33', '02', '40', '41')
PREF_RL = ('79',)      # (04/12, regra do João: "só abre [T2] se o prefixo for 79"); outro RD (40, 41, 42, 78...) abre T3
PREF_IGN = ('88', '80', '90', '31', '68')
TOCO_M = 400.0         # toco: derivação até a chave fusível, sem outra ramificação, vira T3 (até isso)
FTR_M = 300.0          # fusível no tronco: 1ª chave fusível depois do religador, na linha principal, a menos disso


def protecao(nome, tipo, cap):
    """Chave fusível que abre T3 (prefixo 03/33/02/40), sem LAM; com elo (o religador 40.. conta mesmo sem elo)."""
    n, c = str(nome), cap.get(nome, '')
    if n.startswith(PREF_IGN) or n.startswith(PREF_RL):
        return False
    if tipo in RL:                                     # religador de linha que não é 79: abre T3, com ou sem elo
        return True
    if not n.startswith(PREF_FUS) or c == 'LAM':
        return False
    return c not in ('', '0', '0,0')


def religador(nome, tipo):
    n = str(nome)
    return tipo in RL and n.startswith(PREF_RL)


def efeitos(R, cap):
    """Dispositivo na entrada de cada vão (no nó de montante dele): (ef, nome, elo), listas/dict por vão, com ef[s] =
    'RL' (religador), 'FU' (proteção com elo) ou None. Também usado pelo diag_t3.py."""
    lam = {k for k, v in cap.items() if v == 'LAM'}
    disp = {}                                  # nó -> [(nome, tipo, aberta)]
    for nome, (n, aberta, al, xy, tipo) in R.chave_info.items():
        disp.setdefault(n, []).append((nome, tipo, aberta))
    N = len(R.vid)
    ef, nome_s, elo_s = [None] * N, [None] * N, {}
    for s in range(N):
        u = R.up[s]
        if u is None:
            continue
        cands = disp.get(u, [])
        # (03/12/2026, revisão dos trechos) a chave do bloco que COMEÇA neste vão, cadastrada a poucos metros do nó (no
        # mesmo poste, na outra ponta do jumper/by-pass): ex. religador 7900618193 (PS01112193) a 2,6 m do nó onde o bloco
        # dele começa; no nó exato só há a faca de isolamento, e o religador nunca agia
        b, p = R.blo[s], R.span_pai[s]
        ci = R.chave_info.get(b)
        if ci is not None and ci[0] != u and (p is None or R.blo[p] != b) and \
                math.hypot(R.xy[ci[0]][0] - R.xy[u][0], R.xy[ci[0]][1] - R.xy[u][1]) <= CHAVE_PERTO_M:
            cands = list(cands) + [(b, ci[4], ci[1])]
        for nome, tipo, aberta in cands:
            if aberta or (nome in lam and tipo not in RL):
                continue                       # (religador é religador pelo Style Subcode, mesmo com "LAM" no elo)
            if R.head.get(nome) == u and R.blo[s] != nome:
                continue                       # o dispositivo encabeça outro ramo neste nó
            if religador(nome, tipo):
                ef[s], nome_s[s] = 'RL', nome
                break
            if protecao(nome, tipo, cap):
                ef[s], nome_s[s], elo_s[s] = 'FU', nome, cap.get(nome, '')
                break
    return ef, nome_s, elo_s


def classifica(R, cap, URB, MUN, log=print, etapas=None):
    """Classe (1, 2 ou 3) de cada vão da Rede R (índice do vão). etapas (dict): recebe a cópia das classes depois de
    cada passo ('protecao', 'intermunicipal', 'zonas_urbanas'), para os diagnósticos."""
    etapas = {} if etapas is None else etapas
    N = len(R.vid)
    log('tipos de chave:', collections.Counter(v[4] for v in R.chave_info.values()).most_common(12))
    ll = {}

    def pll(n):
        if n not in ll:
            ll[n] = G.para_ll(R.srs, *R.xy[n])
        return ll[n]

    # filhos de cada vão, por alimentador (árvore da fonte)
    filhos = collections.defaultdict(list)
    raizes = collections.defaultdict(list)
    for s in range(N):
        p = R.span_pai[s]
        if p is None:
            if R.up[s] is not None:
                raizes[R.al[s]].append(s)
        else:
            filhos[p].append(s)
    # fusível de tronco (João, 02/12/2026; caso LD01414027: chave fusível a 1,3 km do DJ antes do 1º RL): proteção com
    # religador a jusante está em série no tronco e não muda a classe; só vira T3 o que vem depois da proteção de derivação
    ef, nome_s, elo_s = efeitos(R, cap)
    tem_rl = [False] * N
    ordem, pil = [], [s for rs in raizes.values() for s in rs]
    while pil:
        s = pil.pop()
        ordem.append(s)
        pil.extend(filhos[s])
    sub = [0.0] * N                            # km a jusante de cada vão (ele incluído)
    for s in reversed(ordem):
        tem_rl[s] = any(ef[f] == 'RL' or tem_rl[f] for f in filhos[s])
        sub[s] = R.m[s] + sum(sub[f] for f in filhos[s])
    # regra 5 (FTR): de cada religador, desce pela linha principal (o filho com mais rede a jusante) até a 1ª chave fusível
    # que não seja seccionamento; se ela está a menos de FTR_M do religador (pela rede), não abre T3
    ftr = [False] * N
    for r in range(N):
        if ef[r] != 'RL':
            continue
        s, d = r, 0.0
        while True:
            fs = filhos[s]
            if not fs:
                break
            d += R.m[s]
            s = max(fs, key=lambda f: sub[f])
            if ef[s] == 'RL' or d >= FTR_M:
                break
            if ef[s] == 'FU' and not tem_rl[s]:
                ftr[s] = True
                break
    log('fusíveis no tronco (FTR, < %.0f m do religador): %d' % (FTR_M, sum(ftr)))
    n_tronco = [0]
    serie = []                                 # vãos com proteção ignorada (em série no tronco / elo H)
    cls = [3] * N
    cont = collections.Counter()
    for al, rs in raizes.items():
        z0 = sum(sub[s] for s in rs)
        pilha = [(s, 1, z0) for s in rs]       # (vão, classe, km da zona: a jusante do DJ ou do RL que abriu o T2)
        while pilha:
            s, c, z = pilha.pop()
            e = ef[s]
            # fusível de tronco: em série no caminho principal (com RL a jusante e carregando mais da metade da zona)
            # (03/12/2026, diag_t3.py) 1) proteção com religador a jusante está em série no caminho até ele: não abre T3
            # (antes só se levasse metade da zona; sobravam 559 religadores dentro de T3). 2) elo H (de transformador) com
            # mais de 5 km a jusante é erro de cadastro (elo de trafo não protege linha): não abre T3.
            # regra 4: fusível com religador depois dele é seccionamento (não abre trecho, não muda a zona)
            # regra 5: fusível no tronco (FTR), 1ª chave fusível depois do religador, na linha principal, a < 300 m dele
            if e == 'FU' and (tem_rl[s] or ftr[s]):
                e = None
                n_tronco[0] += 1
                serie.append(s)
            if e == 'RL':                       # regra 2: depois de qualquer religador é T2 (até dentro de ramal T3)
                c, z = 2, sub[s]
            elif e == 'FU':                     # regra 3: T3 (fusível depois de fusível continua T3)
                c = 3
            cls[s] = c
            for f in filhos[s]:
                pilha.append((f, c, z))
    log('fusíveis ignorados (seccionamento ou FTR): %d' % n_tronco[0])
    etapas['protecao'] = list(cls)
    etapas['efeito'], etapas['dispositivo'], etapas['elo'], etapas['serie'] = ef, nome_s, elo_s, serie
    # regra máxima: caminho do DJ até a área urbana de outra cidade vira T1
    km_t1 = collections.Counter()
    for al, rs in raizes.items():
        fonte = R.fonte.get(al)
        if not fonte:
            continue
        la, lo = pll(fonte[0])
        mun0 = MUN.onde(la, lo)
        urb0 = URB.onde(la, lo)
        # metros de rede do alimentador em cada área urbana e o primeiro vão (mais perto da fonte) que entra nela
        m_urb, entrada = collections.Counter(), {}
        fila = list(rs)
        while fila:
            s = fila.pop()
            n = R.n2[s] if R.up[s] == R.n1[s] else R.n1[s]
            u = URB.onde(*pll(n))
            if u and u != urb0 and u != mun0:
                m_urb[u] += R.m[s]
                if u not in entrada or R.dist[s] < R.dist[entrada[u]]:
                    entrada[u] = s
            fila.extend(filhos[s])
        for u, m in m_urb.items():
            if m < URB_MIN_M:
                continue
            s = entrada[u]
            vis = set()
            while s is not None and s not in vis:
                vis.add(s)
                if cls[s] != 1:
                    km_t1[al] += R.m[s]
                    cls[s] = 1
                s = R.span_pai[s]
    etapas['intermunicipal'] = list(cls)
    # T1 entre as zonas urbanas (pedido do João, 02/12/2026: os T1 têm que se interligar entre as zonas urbanas municipais):
    # na rede inteira (todos os alimentadores, ligados no mesmo nó ou pela chave NA até 15 m), o caminho mais curto entre
    # cada par de áreas urbanas vizinhas (Dijkstra a partir de todas as áreas ao mesmo tempo) vira T1, de borda a borda
    import heapq
    lab, dd, pred = {}, {}, {}
    for n in list(R.adj.keys()):
        u = URB.onde(*pll(n))
        if u:
            lab[n], dd[n] = u, 0.0
    extra = collections.defaultdict(list)
    for (s, lado) in R.T.na_ends:
        n = R.n1[s] if lado == 0 else R.n2[s]
        if n not in R.xy:
            continue
        alx = R.al[s]
        m, d = R.gnos.perto(*R.xy[n], 15.0, filtro=lambda k: k != n and any(R.al[v] != alx for v in R.adj.get(k, ())))
        if m is not None:
            extra[n].append(m)
            extra[m].append(n)
    hp = [(0.0, n) for n in lab]
    heapq.heapify(hp)
    while hp:
        d, n = heapq.heappop(hp)
        if d > dd.get(n, 1e18):
            continue
        viz = [(R.n2[s] if R.n1[s] == n else R.n1[s], R.m[s], s) for s in R.adj.get(n, ())]
        viz += [(m, 0.0, None) for m in extra.get(n, ())]
        for m, w, s in viz:
            nd = d + w
            if nd < dd.get(m, 1e18):
                dd[m], lab[m], pred[m] = nd, lab[n], (n, s)
                heapq.heappush(hp, (nd, m))
    par = {}
    arestas = [(R.n1[s], R.n2[s], R.m[s], s) for s in range(N)]
    arestas += [(x, y, 0.0, None) for x, ys in extra.items() for y in ys]
    for x, y, w, s in arestas:
        lx, ly = lab.get(x), lab.get(y)
        if not lx or not ly or lx == ly:
            continue
        k = tuple(sorted((lx, ly)))
        c = dd[x] + w + dd[y]
        if k not in par or c < par[k][0]:
            par[k] = (c, x, y, s)
    km_zu, n_par = 0.0, 0
    if os.environ.get('ARGOS_DIAG'):
        areas = {p[0] for p in URB.p}
        nos_area = collections.Counter(lab[n] for n in lab if dd.get(n) == 0)
        em_par = {x for k in par for x in k}
        longe = {x for k, v in par.items() if v[0] > MAX_ENTRE_URB for x in k}
        print('DIAG áreas', len(areas), 'com nó', len(nos_area), 'em algum par', len(em_par), 'pares', len(par),
              'pares longos', sum(1 for v in par.values() if v[0] > MAX_ENTRE_URB))
        print('DIAG sem par:', sorted(areas - em_par)[:30])
        print('DIAG ARAGUANA', [(k, round(v[0])) for k, v in par.items() if 'ARAGUANA' in k])
    for k, (c, x0, y0, s) in par.items():
        if c > MAX_ENTRE_URB:
            continue
        n_par += 1
        cam = [s] if s is not None else []
        for x in (x0, y0):
            vis = set()
            while x in pred and x not in vis:
                vis.add(x)
                x, sv = pred[x]
                if sv is not None:
                    cam.append(sv)
        for v in cam:
            if cls[v] != 1:
                km_zu += R.m[v]
                cls[v] = 1
    log('T1 entre zonas urbanas: %d ligações (até %.0f km), %.0f km viraram T1' % (n_par, MAX_ENTRE_URB / 1000, km_zu / 1000))
    etapas['zonas_urbanas'] = list(cls)
    # (05/12, pedido do João: "isso claramente seria um T3 direto, não teria esse T2 no meio") o TOCO: a derivação curta entre
    # a linha principal e a chave fusível (sem outra ramificação, até TOCO_M) vira T3 junto com o que vem depois da chave
    n_toco, km_toco, serie_set = 0, 0.0, set(serie)
    for s in range(N):
        if cls[s] != 3 or ef[s] != 'FU' or s in serie_set:
            continue
        p, d, cam = R.span_pai[s], 0.0, []
        while p is not None and cls[p] < 3 and len(filhos[p]) == 1 and ef[p] is None:
            d += R.m[p]
            if d > TOCO_M:
                cam = []
                break
            cam.append(p)
            p = R.span_pai[p]
        if cam and p is not None and len(filhos[p]) > 1:   # (chegou numa derivação: o toco é só o pedaço até ela)
            for v in cam:
                cls[v] = 3
                km_toco += R.m[v]
            n_toco += 1
    log('tocos antes da chave fusível que viraram T3: %d (%.1f km)' % (n_toco, km_toco / 1000))
    for s in range(N):
        cont[cls[s]] += R.m[s]
    log('km por classe:', {'T%d' % k: round(v / 1000) for k, v in sorted(cont.items())},
        '| intermunicipal virou T1: %.0f km em %d alimentadores' % (sum(km_t1.values()) / 1000, len(km_t1)))
    return cls


if __name__ == '__main__':
    main()
