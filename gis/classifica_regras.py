# Classificação T1/T2/T3 direto da base GIS, PELA PROTEÇÃO E PELA FASE (pedido do João, 14/12/2026: "volta a classificação
# de T1, T2 e T3 pras definições de proteção mesmo", as do ARGOS 1.0, com a regra do elo; e "não existe T2 monofásico"):
#   1. T1: do DJ até o 1º religador 79. Derivação em poste sem dispositivo continua T1.
#   2. T2: depois de qualquer religador 79 (cada um abre um T2 novo). Religador 79 nunca cria T3.
#   3. T3: depois de chave de prefixo 03, 33, 02, 40, 41 ou 42 COM ELO cadastrado ("Cap. do dispositivo de Proteção E S"
#      diferente de vazio/0/LAM). Sem elo ou com lâmina (LAM) não muda a classe: continua a de onde veio. O religador/trip
#      saver (Style Subcode RD) de prefixo 40, 41 ou 42 abre T3 sempre, com ou sem elo (14/12, caso 4001156009 em
#      LD04038009). Fusível depois de fusível continua T3 (não existe T4).
#   4. Seccionamento: chave fusível com religador depois dela não abre T3 (não muda a classe).
#   5. Fusível no tronco (FTR): a 1ª chave fusível depois do religador, na linha principal, a menos de 300 m dele, não abre T3.
#   6. Não dividem trecho: prefixos 88, 80, 90, 31 e 68 (e os que não estão em nenhuma lista, ex. 78).
#   7. Fase (14/12: "não existe T2 monofásico, seria T3"): T1 e T2 só trifásico/bifásico; vão monofásico (fase do GIS com
#      uma letra só de A/B/C, a mesma leitura de gera_trechos_al.fase_de) que ficaria T1/T2 vira T3. Vão sem fase no GIS
#      acompanha o vão de cima. Coerência: se a jusante dele ainda há vão tri/bifásico T1/T2 (fase errada no GIS no meio
#      da linha), o monofásico volta para a classe de baixo (a classe só sobe do DJ para a ponta).
# Uma derivação sem dispositivo continua com a classe de onde saiu (o toco até a chave fusível também: 14/12 tirou a regra
# do toco de 04/12). Chave aberta (NA) não muda a classe. Saíram em 14/12: o T1 intermunicipal (DJ até a área urbana de
# outra cidade) e o T1 entre zonas urbanas (02/12).
# Leitura dos dispositivos (03/12/2026): religador é o Style Subcode "RD" mesmo com "LAM" no campo do elo; a chave do bloco
# que começa num vão também age quando está cadastrada a até CHAVE_PERTO_M do nó (religador na outra ponta do
# jumper/by-pass). diag_t3.py e gera_protecao.py usam a mesma leitura (efeitos, religador, protecao).
# Grava gis/classes_vao.json com a classe de TODOS os vãos de MT (os geradores leem dali: gis_lib.classe_vao).
# Uso: py -3 -X utf8 gis/reclassifica_tudo.py    (passo 1: este + coerencia_classes.py + gera_protecao.py; depois o resto)
#      py -3 -X utf8 gis/classifica_regras.py [--simula]    (só a classificação)
import collections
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

RL = {'RD'}                        # religador de linha (Style Subcode "RD - Religador de Linha")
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
    R = F.Rede(base)
    cls = classifica(R, cap)
    N = len(R.vid)
    print('%.0f s' % (time.time() - t0))
    if simula:
        return
    out = {R.vid[s]: 'T%d' % cls[s] for s in range(N)}
    with open(G.CLASSES_VAO, 'w', encoding='utf-8') as f:
        json.dump({'regra': 'classifica_regras.py (proteção + fase, 14/12/2026): T1 DJ até o 1º religador 79; T2 depois de religador 79; '
                            'T3 depois de chave 03/33/02/40/41/42 com elo (sem elo ou LAM não muda a classe) ou de religador/trip '
                            'saver 40/41/42 (sempre); T1 e T2 só tri/bifásico: vão monofásico vira T3',
                   'gerado': time.strftime('%Y-%m-%d %H:%M'), 'vaos': out}, f)


# Regras do João pelo prefixo do número operativo da chave (03/12/2026; 04/12: só o 79 é religador; 14/12: 42 entra, a
# regra do elo vale para as chaves e o religador/trip saver 40/41/42 abre T3 sempre):
#   religador: Style Subcode RD com prefixo 79 -> abre T2 (sempre, até dentro de T3), menos onde a rede é monofásica (T3);
#   proteção: prefixos 03, 33, 02, 40, 41 e 42 COM elo -> abre T3; sem elo ou LAM = manobra (não muda a classe);
#     RD (religador/trip saver) 40, 41 e 42 -> abre T3 com ou sem elo; fusível depois de fusível continua T3;
#   não dividem trecho: prefixos 88, 80, 90, 31 e 68 (e os que não estão em nenhuma lista, ex. 78, e o 79 que não é RD).
PREF_FUS = ('03', '33', '02', '40', '41', '42')
PREF_RL = ('79',)
PREF_IGN = ('88', '80', '90', '31', '68')
FTR_M = 300.0          # fusível no tronco: 1ª chave fusível depois do religador, na linha principal, a menos disso


def tem_elo(elo):
    """Elo cadastrado ("Cap. do dispositivo de Proteção E S"): nem vazio, nem 0, nem LAM (lâmina = sem elo)."""
    return str(elo or '').strip().upper() not in ('', '0', '0,0', '0.0', 'LAM')


PREF_TS = ('40', '41', '42')   # religador/trip saver (RD) com esses prefixos abre T3 mesmo sem elo (14/12/2026)


def abre_t3(nome, elo, tipo=None):
    """Proteção que abre T3: prefixo 03/33/02/40/41/42 com elo; o RD (religador/trip saver) 40/41/42 com ou sem elo."""
    n = str(nome)
    if not n.startswith(PREF_FUS) or n.startswith(PREF_IGN) or n.startswith(PREF_RL):
        return False
    return tem_elo(elo) or (tipo in RL and n.startswith(PREF_TS))


def protecao(nome, tipo, cap):
    """Dispositivo que abre T3 (abre_t3, com o elo de cap: Name -> elo, e o tipo do GIS)."""
    return abre_t3(nome, cap.get(nome, ''), tipo)


def monofasico(f):
    """Fase do vão no GIS com uma letra só de A/B/C (gera_trechos_al.fase_de == 'monofásico')."""
    return len(set(str(f or '').upper()) & set('ABC')) == 1


def religador(nome, tipo):
    n = str(nome)
    return tipo in RL and n.startswith(PREF_RL)


def efeitos(R, cap):
    """Dispositivo na entrada de cada vão (no nó de montante dele): (ef, nome, elo), listas/dict por vão, com ef[s] =
    'RL' (religador 79), 'FU' (proteção que abre T3: chave com elo ou RD 40/41/42) ou None. Também usado pelo diag_t3.py."""
    lam = {k for k, v in cap.items() if str(v or '').strip().upper() == 'LAM'}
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


def classifica(R, cap, URB=None, MUN=None, log=print, etapas=None):
    """Classe (1, 2 ou 3) de cada vão da Rede R (índice do vão), pela proteção e pela fase (14/12/2026). URB e MUN não
    são mais usados (ficam na assinatura). etapas (dict): recebe a cópia das classes ('protecao': só pela proteção;
    'fase': depois da regra de fase) e os dispositivos, para os diagnósticos."""
    etapas = {} if etapas is None else etapas
    N = len(R.vid)
    log('tipos de chave:', collections.Counter(v[4] for v in R.chave_info.values()).most_common(12))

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
    serie = []                                 # vãos com proteção ignorada (seccionamento ou FTR)
    cls = [3] * N
    cont = collections.Counter()
    for al, rs in raizes.items():
        z0 = sum(sub[s] for s in rs)
        pilha = [(s, 1, z0) for s in rs]       # (vão, classe, km da zona: a jusante do DJ ou do RL que abriu o T2)
        while pilha:
            s, c, z = pilha.pop()
            e = ef[s]
            # regra 4: fusível com religador depois dele é seccionamento (não abre trecho, não muda a zona; 03/12, diag_t3.py:
            # sobravam 559 religadores dentro de T3 quando só valia o fusível que levava metade da zona)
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
    # regra 7 (fase, 14/12/2026): T1 e T2 só tri/bifásico; o vão monofásico que ficaria T1/T2 vira T3
    # (vão sem fase no GIS acompanha o vão de cima, da mesma classe: não puxa o ramal monofásico de volta)
    km_f, por_fase = collections.Counter(), [False] * N
    for s in ordem:                            # do DJ para a ponta (o pai vem antes do filho)
        if cls[s] >= 3:
            continue
        p = R.span_pai[s]
        sem = not (set(str(R.fase[s] or '').upper()) & set('ABC'))
        if monofasico(R.fase[s]) or (sem and p is not None and por_fase[p] and etapas['protecao'][p] == cls[s]):
            km_f[cls[s]] += R.m[s]
            cls[s], por_fase[s] = 3, True
    # coerência (a mesma do coerencia_classes.py): vão T1/T2 a jusante puxa o de cima para a classe dele; aqui só pode
    # acontecer com monofásico no meio de linha tri/bifásica (fase errada no GIS), que volta para a classe de baixo
    km_v = collections.Counter()
    for c in (1, 2):
        for s in range(N):
            if cls[s] != c:
                continue
            p, vis = R.span_pai[s], set()
            while p is not None and p not in vis and cls[p] > c:
                vis.add(p)
                km_v[c] += R.m[p]
                cls[p] = c
                p = R.span_pai[p]
    log('fase: monofásico T1/T2 -> T3: %s km; voltaram (tri/bifásico T1/T2 a jusante): %s km'
        % ({'T%d' % k: round(v / 1000) for k, v in sorted(km_f.items())},
           {'T%d' % k: round(v / 1000, 1) for k, v in sorted(km_v.items())}))
    etapas['fase'] = list(cls)
    etapas['efeito'], etapas['dispositivo'], etapas['elo'], etapas['serie'] = ef, nome_s, elo_s, serie
    for s in range(N):
        cont[cls[s]] += R.m[s]
    log('km por classe:', {'T%d' % k: round(v / 1000) for k, v in sorted(cont.items())})
    return cls


if __name__ == '__main__':
    main()
