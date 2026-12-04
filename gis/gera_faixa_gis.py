# Limpeza de faixa a partir da base GIS: gera site/dados/redes/faixa.txt (a camada Faixa do satélite e as faixas dos
# outros alimentadores no mapa do alimentador) com a rede de média tensão do GIS (rede_gsa_blocos.gpkg, vaos_mt) e as OS
# de limpeza de faixa do OS_STATUS (Critica/OS_STATUS_parquet). Só lê a base GIS e o OS_STATUS; grava o faixa.txt (com
# cópia do antigo) e um resumo da cobertura de cada OS em %LOCALAPPDATA%/ARGOS/faixa_gis_cobertura.json.
#
# Topologia (o grafo verdadeiro do GIS, gis/topologia.py, provado pela auditoria de topologia de 27/11/2026):
#   - nó = o VÉRTICE exato da ponta do vão (1 mm); os jumpers_mt unem as pontas que ligam no mesmo poste; o poste NÃO é nó
#     (a ponta fica na cruzeta; mesmo poste não quer dizer ligado); o poste só localiza o ativo/estrutura;
#   - chave NA: o conector dela (UTM_ROTA) aponta o vão que ela secciona: só a ponta desse vão se solta do nó;
#   - encaixe de reserva só para ponta solta (até 3 m, mesmo alimentador e poste, nunca em NA; relatório
#     auditoria_topologia/encaixes_reserva.csv);
#   - cada vão tem o bloco dele (Name_Bloco): o número operativo da chave FECHADA que alimenta o bloco;
#   - fonte de cada alimentador: o DJ do site (dados/ativos, "DJ <AL>"), no nó do alimentador mais perto dele; DJ num toco
#     (caso LD02003036) passa para o pedaço principal; sem DJ no site: a ponta mais perto da subestação dele;
#   - sentido da carga: menor caminho (m) a partir da fonte, só pelos vãos do alimentador (Dijkstra no grafo verdadeiro).
#     Pedaço que não se liga: "ponte" só até PONTE_M (5 m) e no mesmo poste (falta de jumper; nunca através de NA); acima
#     disso, ou atrás de uma NA do próprio alimentador, o pedaço fica "sem ligação no GIS": orientado a partir do nó mais
#     perto (só para ordenar) e a travessia NÃO entra nele (relatório: cobertura.json "sem_ligacao" e por OS);
#   => "a jusante do ativo X" = do nó de X para longe da fonte, por todos os ramos, até todas as pontas. Se X é a chave
#      que encabeça um bloco, só o ramo dela (o tronco que passa no mesmo nó não entra).
# REGRA do que é OS de faixa (a mesma do gis/gera_os_faixa.py, criterio): a descrição padrão de inspeção ("VEGETAÇÃO >
# ...") não é OS de limpeza de faixa e fica de fora; as que trazem km + ativo início/fim ("km") ou "até o final do ramal"
# ("ramal") entram; as outras entram pela premissa do esquema de faixa ("prem": quem criou não consta na OS_STATUS).
# As contagens vão no cabeçalho do faixa.txt (regra) e na cobertura.json. --sem-regra (só para comparar) mantém as "insp".
#
# Como cada OS vira vãos (regras, na ordem):
#   1. "pontual" (OS vinda de inspeção: "VEGETAÇÃO > LIMPEZA DE FAIXA > ..."): os vãos que tocam a ESTRUTURA (poste ou
#      ativo do GIS) da OS, só do alimentador da OS; sem ela, o ELEMENTO.
#   2. "até o final do ramal" / "até o fim da rede/linha": do(s) ATIVO(S) INÍCIO (a chave inicial da descrição; sem ela,
#      o ELEMENTO; depois a ESTRUTURA) até TODAS as pontas a jusante (pedido do usuário: "do ativo início até o final do
#      trecho todo mesmo, na ponta"). O km da descrição não corta nada (só vai para o relatório: km GIS ÷ km da OS).
#      - a chave citada é muitas vezes a by-pass NA (33xxxxxxxx) do religador (40/41xxxxxxxx, os mesmos 8 últimos
#        dígitos) que encabeça o bloco no mesmo poste: vale o bloco do religador (o ramo, não o tronco que passa ali);
#      - chave que no GIS encabeça só um toco (o ramal segue no bloco de cima pelo mesmo poste): o ramo do poste cujo km
#        mais se parece com o da OS; início que não é chave (poste/trafo) com a jusante > 2,5x o km: idem;
#      - início numa ponta (chave NA de fim de ramal, nada a jusante): NÃO sobe a rede; vai para "sem localização (revisar)";
#      - pedaço sem ligação no GIS (ver acima) não entra na jusante; o que encosta no trecho alcançado vai para o relatório;
#      - aproximada (relatório, cobertura.json): início numa chave NA, ou km do GIS fora de 0,5x a 2x o km da OS;
#      - "em toda rede trifásica": só os vãos trifásicos ligados ao início por vãos trifásicos.
#   3. "da chave X até a chave/trafo Y" (2+ ativos): o caminho na rede entre eles; se der menos de 2/3 do km da
#      descrição, completa com os vãos a jusante do início e do fim mais perto primeiro, até o km. Nunca sobe para montante
#      do início. Fim fora da rede do início (outro alimentador): o km a jusante do início.
#   4. 1 ativo + km: a jusante do ativo, os vãos mais perto primeiro, até o km da descrição.
#   5. 1 ativo sem km e sem texto de abrangência (OS sem descrição): a jusante do ativo até a próxima chave (o bloco).
#   Sem nenhum ativo achado no GIS: "sem localização" (relatório).
# Vãos repetidos no GIS (dois vãos entre os mesmos dois postes, como o by-pass ao lado do religador) e segmentos que caem
# em cima de outro já escrito no mesmo alimentador entram uma vez só (a mesma linha nunca é desenhada duas vezes).
# Data da limpeza: FIM_EXEC (INICIO_EXEC se o FIM vier mais de 60 dias depois: fechamento em lote). Só OS EXECUTADA das
# equipes de EQUIPES conta como limpeza; CRIADA (c) e A REPROGRAMAR/REPROGRAMADA (p) marcam os pedaços, de qualquer
# equipe (a regra de ferramentas/limpeza_faixa.py).
#
# Saída: o formato que decodificaFaixa (assets/mapa-sat-to.js) e decodificaCam (assets/visao-tocantins.js) leem:
#   #{cabeçalho}  M cod_ibge m_em_dia m_vence m_vencida m_sem  (pela situação de cada vão: a do satélite, pedaço a pedaço)
#   Y cod_ibge ano:m,...,c:m,p:m,sem:m  (pelo ano da limpeza mais recente de cada vão)
#   A alimentador / T nome classe sit ult m prazo linhas / P anos marcas m linhas [dia] / O lat lon data ano n datas trechos feito total
#   T sit: a situação de mais km no trecho (só resumo); P dia: o dia (AAAA-MM-DD) da limpeza mais recente dos vãos do pedaço
#   (os pedaços são cortados por anos, marcas e dia: a situação de cada pedaço é a exata = dia + prazo da classe).
#   Cada segmento da grade (1e-4 grau) sai em UMA linha P do arquivo inteiro: a de limpeza mais recente (circuito duplo).
# Trechos: T1 = os vãos TIPO_TRECHO 1 do alimentador; T2 = cada conjunto ligado de vãos TIPO_TRECHO 2, com o nome da chave
# que o alimenta ("T2-<chave>"). Cada vão entra em um trecho e em um pedaço só (sem linha repetida).
# Uso: py -3 -X utf8 gis/gera_faixa_gis.py [--sem-gravar] [--hoje AAAA-MM-DD] [--classes arq.json|arq.csv] [--com-t3]
#        [--saida outro/faixa.txt] [--limpeza-js pasta] [--sem-regra] [--sem-nae] [--nae-saida arq] [--sem-t3]
#   Grava também o dados/redes/nae.txt (gera_nae: a NAE nos mesmos trechos T1/T2 do GIS; --sem-nae pula) e, no fim, roda
#   gis/gera_t3.py --se-mudou (as marcas de cobertura do T3 dependem do estado.txt, faixa.txt e nae.txt; --sem-t3 pula).
#   --limpeza-js: refaz também o limpeza.js do mapa do alimentador (pasta/<AL>/limpeza.js, com a mesma cobertura do GIS,
#   casada nos vãos do dados.js); não mexe no site: quem cuida de site/alimentadores/<AL>/limpeza.js copia (com backup).
#   --classes: outra classificação T1/T2/T3 por Id de vão (ex.: a reclassificação do ARGOS); --com-t3: escreve também
#   os trechos T3 (o satélite só desenha T1 e T2; o mapa do alimentador lê T3 nos arquivos dos selecionados);
#   --saida: grava em outro arquivo (o faixa.txt do site fica como está).
import collections
import datetime as dt
import hashlib
import heapq
import json
import math
import os
import re
import shutil
import sqlite3
import sys
import time
import unicodedata

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import gis_lib as G  # noqa: E402
import gera_os_faixa as OSF  # noqa: E402  (a REGRA do que é OS de faixa: OSF.criterio)
import topologia  # noqa: E402
SEM_REGRA = False

SITE = os.path.join(G.ARGOS, 'site')
SAIDA = os.path.join(SITE, 'dados', 'redes', 'faixa.txt')
BACKUP = os.path.join(G.ARGOS, '_backup_20261127', 'site', 'dados', 'redes', 'faixa.txt')
NAE = os.path.join(SITE, 'dados', 'redes', 'nae.txt')
NAE_BACKUP = os.path.join(G.ARGOS, '_backup_20261127', 'site', 'dados', 'redes', 'nae.txt')
OS_DIR = os.path.join(os.path.dirname(os.path.dirname(G.ARGOS)), 'Critica', 'OS_STATUS_parquet')
if not os.path.isdir(OS_DIR):                         # (fora da pasta do ARGOS, ex.: worktree: vale o caminho de gis/os_status.txt)
    _cfg = os.path.join(AQUI, 'os_status.txt')
    if os.path.isfile(_cfg):
        with open(_cfg, encoding='utf-8-sig') as _f:
            OS_DIR = _f.read().strip().strip('"') or OS_DIR
ESQUEMAS = ('MC - LIMPEZA DE FAIXA RD', 'MC - LIMPEZA DE FAIXA LD')
EQUIPES = ('ETO-RD-PA', 'ETO-RD-PS', 'ETO-RD-PO', 'ETO-RD-GR', 'ETO-RD-AR', 'ETO-RD-AG', 'ETO-RD-GU', 'ETO-RD-DP')
REGRA = {'T1': 3, 'T2': 4, 'T3': 5}           # anos entre limpezas (a regra do mapa do alimentador)
SIT = ['dia', 'vence', 'vencida', 'sem']
GRAVE = {'vencida': 3, 'sem': 2, 'vence': 1, 'dia': 0}   # a mais grave primeiro (ordem da legenda)
TOL_DP = 1.0                                  # simplificação das linhas (m); a grade do arquivo é 1/PREC grau
PREC = 100000                                 # 1e-5 grau (~1,1 m): de perto a faixa cai nos postes (antes 1e-4 e 8 m);
#                                               vai no cabeçalho do faixa.txt e do nae.txt ("prec"; sem ele, 1e4)
PONTE_M = 5.0                                 # m: pedaço sem ligação no GIS só é ligado (ponte) até isso e no mesmo poste
SALTO_MAX = PONTE_M                           # m: "até o final do ramal" só passa por ponte até isso (as maiores não existem)


def sem_acento(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')


def uri(base, f):
    return 'file:%s?mode=ro' % os.path.join(base, f).replace(os.sep, '/')


class Grade:
    """Pontos (x, y) -> valor, numa grade de células de lado c (m), para achar o mais perto até um raio."""
    def __init__(self, c):
        self.c, self.d = c, collections.defaultdict(list)

    def poe(self, x, y, v):
        self.d[(int(x // self.c), int(y // self.c))].append((x, y, v))

    def perto(self, x, y, raio, filtro=None):
        n = int(math.ceil(raio / self.c))
        cx, cy = int(x // self.c), int(y // self.c)
        best, bd = None, raio
        for i in range(cx - n, cx + n + 1):
            for j in range(cy - n, cy + n + 1):
                for px, py, v in self.d.get((i, j), ()):
                    d = math.hypot(px - x, py - y)
                    if d <= bd and (filtro is None or filtro(v)):
                        best, bd = v, d
        return best, bd


# ---------------------------------------------------------------------------------------------------------------------
# rede
# ---------------------------------------------------------------------------------------------------------------------
class Rede:
    def __init__(self, base, log=print, orienta=True, topo=None):
        t0 = time.time()
        # grafo verdadeiro (gis/topologia.py): nó = vértice exato das pontas; jumpers MT unem pontas; a chave NA solta só a
        # ponta do vão que o conector dela aponta; encaixe de reserva só para pontas soltas (até 3 m, mesmo poste, relatório)
        T = topo or topologia.Topologia(base, log=log)
        self.T = T
        self.srs = T.srs
        self.P = T.P
        N = len(T.vid)
        self.vid, self.al, self.fase, self.blo, self.m = T.vid, T.al, T.fase, T.blo, T.m
        self.tt = [t if t in ('1', '2', '3') else '3' for t in T.tt]
        self.geo = T.pts
        self.mid = [p[len(p) // 2] for p in T.pts]
        self.pp = T.pp                                       # postes das pontas (Id_Poste na ordem da geometria)
        self.n1, self.n2 = T.n1, T.n2
        self.xy = T.xy
        self.idx = {v: k for k, v in enumerate(self.vid)}
        self.adj = collections.defaultdict(list)            # nó -> vãos
        for s in range(N):
            if self.n1[s] != self.n2[s]:
                self.adj[self.n1[s]].append(s)
                self.adj[self.n2[s]].append(s)
        # o poste não é nó (a ponta fica na cruzeta): poste -> nós das pontas de vão que o Id_Poste põe nele
        self.nos_poste = collections.defaultdict(set)
        self.postes_no = collections.defaultdict(set)
        for s in range(N):
            for lado, n in ((0, self.n1[s]), (1, self.n2[s])):
                p = self.pp[s][lado]
                if p:
                    self.nos_poste[p].add(n)
                    self.postes_no[n].add(p)
        self.gnos = Grade(10.0)
        for n, (x, y) in self.xy.items():
            self.gnos.poe(x, y, n)
        log('nós: %d (%.0f s)' % (len(self.xy), time.time() - t0))
        self._ativos(base, log)
        log('ativos (%.0f s)' % (time.time() - t0))
        if orienta:
            self._blocos(log)
        log('rede pronta (%.0f s)' % (time.time() - t0))

    def outro(self, s, n):
        return self.n2[s] if self.n1[s] == n else self.n1[s]

    def no_de_ponto(self, x, y, al=None, raio=30.0):
        """Nó da rede para um ativo pontual: o vértice exato onde ele está (a chave fica num vértice), senão o nó mais
        perto (do alimentador dele, se houver)."""
        n = self.T.no_de_vertice((x, y))
        if n is not None and n in self.adj and (al is None or any(self.al[s] == al for s in self.adj[n])):
            return n, 0.0
        f = (lambda n: any(self.al[s] == al for s in self.adj.get(n, ()))) if al else (lambda n: n in self.adj)
        n, d = self.gnos.perto(x, y, raio, f)
        if n is None and al:
            n, d = self.gnos.perto(x, y, raio, lambda n: n in self.adj)
        return n, d

    def no_da_estrutura(self, i, al=None):
        """ESTRUTURA 190-<Id>: o nó do ativo com esse Id; se for um poste, o nó dele (do alimentador) mais perto da fonte."""
        if i in self.por_id:
            return self.por_id[i]
        nos = [n for n in self.nos_poste.get(i, ()) if n in self.adj]
        if not nos:
            return None
        if al:
            nos = [n for n in nos if any(self.al[s] == al for s in self.adj[n])] or nos
        dist = getattr(self, 'dist', None)

        def d_no(n):
            if dist is None:
                return 0.0
            ps = self.pred.get((self.al[self.adj[n][0]], n))
            return dist[ps] if ps is not None else 0.0
        return min(sorted(nos), key=d_no)

    def vaos_da_estrutura(self, i, al=None):
        """Vãos que tocam a estrutura (os nós do ativo ou do poste)."""
        nos = {self.por_id[i]} if i in self.por_id else set(self.nos_poste.get(i, ()))
        ss = sorted({s for n in nos for s in self.adj.get(n, ())})
        if al and any(self.al[s] == al for s in ss):
            ss = [s for s in ss if self.al[s] == al]
        return ss

    def _ativos(self, base, log):
        """Chaves (isolação), transformadores e reguladores: número operativo -> [(tipo, nó, alimentador, NA?, Id)]."""
        self.ativo = collections.defaultdict(list)
        self.por_id = {}                                   # Id do GIS (ESTRUTURA 190-<Id>) -> nó (os postes: nos_poste)
        self.na = set()                                    # nós com chave NA
        self.chave_info = {}
        n_ok = n_sem = 0
        for (i, nome, estn, sub, al, xy) in self.T.chaves:   # (as chaves MT, lidas pela topologia)
            x, y = xy
            n, d = self.no_de_ponto(x, y, al, 30.0)
            if n is None:
                n_sem += 1
                continue
            n_ok += 1
            aberta = (estn == 'Open') or ',NA' in (sub or '').replace(' ', '')
            if aberta:
                self.na.add(n)
            tipo = (sub or '??')[:2]
            self.ativo[G.chave(nome)].append((tipo, n, al, aberta, i, nome))
            self.por_id[i] = n
            self.chave_info[nome] = (n, aberta, al, (x, y), tipo)
        e = sqlite3.connect(uri(base, 'rede_gsa_eto.gpkg'), uri=True)
        for (i, nome, al, blob) in e.execute('select Id, Name, Alimentador, geom from transformadores'):
            g = G.geom(blob)
            if not g:
                continue
            x, y = g[0][0]
            n, d = self.no_de_ponto(x, y, al, 30.0)
            if n is None:
                continue
            self.ativo[G.chave(nome)].append(('TR', n, al, False, i, nome))
            self.por_id[i] = n
        c = sqlite3.connect(uri(base, 'rede_gsa_complementares.gpkg'), uri=True)
        for (i, nome, al, blob) in c.execute('select Id, Name, Alimentador, geom from reguladores'):
            g = G.geom(blob)
            if not g:
                continue
            x, y = g[0][0]
            n, d = self.no_de_ponto(x, y, al, 30.0)
            if n is not None:
                self.ativo[G.chave(nome)].append(('RG', n, al, False, i, nome))
                self.por_id[i] = n
        # subestações (fonte de reserva do alimentador sem DJ no site)
        srs = G.srs_da_camada(c, 'subestacoes')
        self.se = []
        for (nome, sigla, blob) in c.execute('select Nome, "Sigla da Subestação", geom from subestacoes'):
            g = G.geom(blob)
            pts = [p for parte in g for p in parte]
            if pts:
                x = sum(p[0] for p in pts) / len(pts)
                y = sum(p[1] for p in pts) / len(pts)
                self.se.append(((sigla or nome or '').strip(), x, y, srs))
        # a subestação de cada alimentador: a do mapa do alimentador do site (dados.js, meta.se "SE-<sigla>")
        self.se_do_al = {}
        pasta = os.path.join(SITE, 'alimentadores')
        for al in (os.listdir(pasta) if os.path.isdir(pasta) else ()):
            f = os.path.join(pasta, al, 'dados.js')
            if not os.path.isfile(f):
                continue
            try:
                with open(f, encoding='utf-8') as fh:
                    s = fh.read()
                i = s.find('"meta"')
                m = re.search(r'"se"\s*:\s*"([^"]*)"', s[i:i + 2000]) if i >= 0 else None
                if m:
                    self.se_do_al[al] = m.group(1).replace('SE-', '').strip()
            except OSError:
                pass
        log('chaves no GIS: %d com nó, %d sem; ativos com número: %d' % (n_ok, n_sem, len(self.ativo)))

    def _blocos(self, log):
        """Blocos (Name_Bloco) e o sentido da carga: Dijkstra (m) no grafo verdadeiro a partir do DJ de cada alimentador.
        Pedaço que não se liga: "ponte" só até PONTE_M e no mesmo poste (falta o jumper no cadastro); atrás de uma NA do
        próprio alimentador, orientado a partir da NA sem ligação para a travessia; o resto fica "sem ligação no GIS"
        (orientado a partir do nó mais perto da parte já orientada, só para ordenar, e a travessia não entra nele)."""
        R = self
        T = R.T
        t0 = time.time()
        import numpy as np
        spans = collections.defaultdict(list)
        for s, b in enumerate(R.blo):
            spans[b].append(s)
        R.spans_do_bloco = spans
        # cabeça de cada bloco: o nó da chave de mesmo número operativo
        R.head = {}
        for b, ss in spans.items():
            info = R.chave_info.get(b)
            if not info:
                continue
            nos = {R.n1[s] for s in ss} | {R.n2[s] for s in ss}
            if info[0] in nos:
                R.head[b] = info[0]
                continue
            x, y = info[3]
            best = min(nos, key=lambda n: math.hypot(R.xy[n][0] - x, R.xy[n][1] - y))
            if math.hypot(R.xy[best][0] - x, R.xy[best][1] - y) <= 60:
                R.head[b] = best
        # subestações em UTM (a camada vem em grau)
        se_utm = []
        for nome, x, y, srs in R.se:
            if srs == 31982:
                se_utm.append((nome, x, y))
            else:
                ux, uy = ll_utm(y, x)
                se_utm.append((nome, ux, uy))
        R.se_utm = se_utm
        SX = np.array([s[1] for s in se_utm])
        SY = np.array([s[2] for s in se_utm])
        FT = T.fontes(log=log)                              # o DJ do site, no nó do alimentador (toco tratado)
        # NA: ponta solta (nó próprio) <-> nó de onde ela foi solta
        na_par = collections.defaultdict(list)
        for (s, lado), nome in T.na_ends.items():
            v = T.EA[s] if lado == 0 else T.EZ[s]
            p, o = T.NN + 2 * s + lado, T.no_de_vertice(T.pts[s][0] if lado == 0 else T.pts[s][-1])
            na_par[p].append((o, nome))
            na_par[o].append((p, nome))
        na_xy_al = collections.defaultdict(list)           # posições das chaves NA de cada alimentador (relatório das pontes)
        for (i, nome, estn, sub, a_, xy) in T.chaves:
            if (estn == 'Open') or ',NA' in (sub or '').replace(' ', ''):
                na_xy_al[a_].append(xy)
        R.pontes_info = []
        por_al = collections.defaultdict(list)
        for s, a in enumerate(R.al):
            por_al[a].append(s)
        N = len(R.vid)
        R.up = [None] * N                                   # nó de montante de cada vão
        R.dist = [0.0] * N                                  # m da fonte até a ponta de jusante do vão
        R.span_pai = [None] * N                             # vão de montante
        R.pred = {}                                         # (alimentador, nó) -> vão por onde a fonte chega nele
        R.fonte = {}                                        # alimentador -> (nó, origem, distância m)
        R.fonte_nota = {}
        R.saltos = collections.Counter()                    # alimentador -> pedaços ligados por ponte (<= PONTE_M, mesmo poste)
        R.salto_m = collections.Counter()                   # alimentador -> maior ponte (m)
        R.ponte = collections.defaultdict(list)             # (alimentador, nó) -> nós-raiz dos pedaços ligados nele por ponte
        R.salto_raiz = {}                                   # (alimentador, nó-raiz de pedaço ligado por ponte) -> ponte (m)
        R.salto_de = {}                                     # vão que sai da raiz de um pedaço ligado por ponte -> ponte (m)
        R.ilhas_m = collections.Counter()                   # km ligado por ponte
        R.sem_lig = collections.defaultdict(list)           # alimentador -> pedaços sem ligação na travessia (relatório)
        R.sem_lig_de = {}                                   # vão -> índice do pedaço sem ligação em R.sem_lig[al]
        R.encosta = collections.defaultdict(list)           # (al, nó já orientado) -> pedaços sem ligação que encostam nele
        for al, ss in por_al.items():
            meu = set(ss)
            nos = {R.n1[s] for s in ss} | {R.n2[s] for s in ss}
            f = FT.get(al)
            if f:
                src = f['no']
                R.fonte[al] = (src, 'DJ do site', f['dist_dj_m'])
                if f['nota']:
                    R.fonte_nota[al] = f['nota']
            else:
                # sem DJ no site: a ponta do alimentador mais perto da subestação dele (ou da mais perto)
                adj_al = lambda n: [s for s in R.adj.get(n, ()) if s in meu]
                pontas = [n for n in sorted(nos) if len(adj_al(n)) == 1] or sorted(nos)
                PX = np.array([R.xy[n][0] for n in pontas])
                PY = np.array([R.xy[n][1] for n in pontas])
                sig = R.se_do_al.get(al)
                js_ = [j for j, s in enumerate(se_utm) if s[0] == sig] if sig else []
                js_ = js_ or list(range(len(se_utm)))
                d2 = (PX[:, None] - SX[None, js_]) ** 2 + (PY[:, None] - SY[None, js_]) ** 2
                i, j = np.unravel_index(int(d2.argmin()), d2.shape)
                src = pontas[i]
                R.fonte[al] = (src, 'sem DJ no site: ponta mais perto da SE ' + se_utm[js_[j]][0], round(math.sqrt(float(d2[i, j]))))
            alcancado = set()

            def dijkstra(raiz, d_ini, pai_ini):
                heap = [(d_ini, 0, raiz, pai_ini)]
                cont = 1
                while heap:
                    d, _, n, ps = heapq.heappop(heap)
                    if n in alcancado:
                        continue
                    alcancado.add(n)
                    if ps is not None:
                        R.pred[(al, n)] = ps
                    for s in R.adj.get(n, ()):
                        if s not in meu or R.up[s] is not None:
                            continue
                        o = R.outro(s, n)
                        if o in alcancado:
                            continue
                        R.up[s] = n
                        R.span_pai[s] = ps
                        R.dist[s] = d + R.m[s]
                        heapq.heappush(heap, (d + R.m[s], cont, o, s))
                        cont += 1
            dijkstra(src, 0.0, None)
            resto = [s for s in ss if R.up[s] is None and R.n1[s] != R.n2[s]]
            if resto:
                sobra = set(resto)
                comps = []
                vistos = set()
                for s0 in resto:
                    if s0 in vistos:
                        continue
                    comp, nos_c, fila = [], set(), [s0]
                    vistos.add(s0)
                    while fila:
                        s = fila.pop()
                        comp.append(s)
                        for n in (R.n1[s], R.n2[s]):
                            nos_c.add(n)
                            for t in R.adj.get(n, ()):
                                if t in sobra and t not in vistos:
                                    vistos.add(t)
                                    fila.append(t)
                    comps.append([comp, nos_c])
                gr = Grade(PONTE_M)                          # nós já orientados (para a ponte)

                def poe_grade(ns):
                    for n in ns:
                        x, y = R.xy[n]
                        gr.poe(x, y, n)
                poe_grade(alcancado)
                while comps:
                    comps = [c for c in comps if any(R.up[s] is None for s in c[0])]
                    if not comps:
                        break
                    escolha = None
                    # 1) ponte: nó do pedaço a até PONTE_M de um nó já orientado, os dois com o mesmo poste
                    # (nunca através de NA: nem a ponta solta por ela nem o nó dela entram na ponte)
                    for k, (comp, nos_c) in enumerate(comps):
                        for n in sorted(nos_c):
                            ps_n = R.postes_no.get(n)
                            if not ps_n or n in na_par:
                                continue
                            x, y = R.xy[n]
                            v, d = gr.perto(x, y, PONTE_M, lambda v: v not in na_par and bool(R.postes_no.get(v, set()) & ps_n))
                            if v is not None and (escolha is None or d < escolha[1]):
                                escolha = ('ponte', d, k, n, v, None)
                    # 2) atrás de NA do próprio alimentador: a ponta solta pela NA (ou o nó dela) já orientada
                    if escolha is None:
                        for k, (comp, nos_c) in enumerate(comps):
                            for n in sorted(nos_c):
                                for o, nome in na_par.get(n, ()):
                                    if o in alcancado:
                                        escolha = ('na', 0.0, k, n, o, nome)
                                        break
                                if escolha:
                                    break
                            if escolha:
                                break
                    # 3) sem ligação no GIS: o nó do pedaço mais perto da parte já orientada (só para orientar e ordenar)
                    if escolha is None:
                        ja = sorted(alcancado)
                        JX = np.array([R.xy[n][0] for n in ja]) if ja else None
                        JY = np.array([R.xy[n][1] for n in ja]) if ja else None
                        for k, (comp, nos_c) in enumerate(comps):
                            cand = sorted(nos_c)[:2000]
                            if JX is None:
                                escolha = ('sem', 0.0, k, cand[0], None, None)
                                break
                            for n in cand:
                                x, y = R.xy[n]
                                d2 = (JX - x) ** 2 + (JY - y) ** 2
                                j = int(d2.argmin())
                                d = math.sqrt(float(d2[j]))
                                if escolha is None or d < escolha[1]:
                                    escolha = ('sem', d, k, n, ja[j], None)
                    tipo, d, k, raiz, v, nome = escolha
                    comp, nos_c = comps.pop(k)
                    antes = set(alcancado)
                    km_c = sum(R.m[s] for s in comp if R.up[s] is None)
                    if tipo == 'ponte':
                        pai = R.pred.get((al, v))
                        d_ini = (R.dist[pai] if pai is not None else 0.0) + d
                        R.ponte[(al, v)].append(raiz)
                        R.salto_raiz[(al, raiz)] = d
                        R.saltos[al] += 1
                        R.ilhas_m[al] += km_c
                        x, y = R.xy[raiz]
                        lat, lon = G.para_ll(R.srs, x, y)
                        R.pontes_info.append({'al': al, 'km': round(km_c / 1000, 3), 'dist_m': round(d, 2), 'lat': round(lat, 6),
                                              'lon': round(lon, 6), 'postes': sorted(R.postes_no.get(raiz, set()) & R.postes_no.get(v, set())),
                                              'vao': R.vid[next((s for s in R.adj.get(raiz, ()) if s in meu), comp[0])],
                                              'na_perto_m': round(min((math.dist(R.xy[raiz], q) for q in na_xy_al.get(al, ())),
                                                                      default=1e9), 1)})
                        R.salto_m[al] = max(R.salto_m[al], d)
                        dijkstra(raiz, d_ini, pai)
                        for s in R.adj.get(raiz, ()):
                            if s in meu and R.up[s] == raiz and R.span_pai[s] == pai:
                                R.salto_de[s] = d
                    else:
                        pai = R.pred.get((al, v)) if v is not None else None
                        d_ini = (R.dist[pai] if pai is not None else 0.0) + d
                        dijkstra(raiz, d_ini, None)             # (sem vão de cima: a travessia não entra nem sai dele)
                        x, y = R.xy[raiz]
                        lat, lon = G.para_ll(R.srs, x, y)
                        info = {'km': round(km_c / 1000, 3), 'dist_m': round(d, 2), 'lat': round(lat, 6), 'lon': round(lon, 6),
                                'tipo': ('atrás da NA %s do próprio alimentador' % nome) if tipo == 'na' else 'sem ligação no GIS',
                                'vao': R.vid[next((s for s in R.adj.get(raiz, ()) if s in meu), comp[0])], 'no_perto': v}
                        R.sem_lig[al].append(info)
                        for s in comp:
                            R.sem_lig_de.setdefault(s, len(R.sem_lig[al]) - 1)
                        if v is not None:
                            R.encosta[(al, v)].append(len(R.sem_lig[al]) - 1)
                    for s in comp:                          # (segurança: o que ainda sobrar fica pendurado no nó dele)
                        if R.up[s] is None:
                            R.up[s] = R.n1[s]
                            R.span_pai[s] = pai if tipo == 'ponte' else None
                            R.dist[s] = d_ini + R.m[s]
                    poe_grade(n for n in alcancado if n not in antes)
            for s in ss:                                    # vão de comprimento zero na topologia (as duas pontas no mesmo nó)
                if R.up[s] is None:
                    R.up[s] = R.n1[s]
                    R.span_pai[s] = R.pred.get((al, R.n1[s]))
                    R.dist[s] = R.dist[R.span_pai[s]] if R.span_pai[s] is not None else 0.0
        # filhos de cada nó (vãos que saem dele para jusante)
        R.sai = collections.defaultdict(list)
        for s in range(N):
            if R.n1[s] != R.n2[s]:
                R.sai[(R.al[s], R.up[s])].append(s)
        R.kids = collections.defaultdict(list)              # vão -> vãos logo a jusante (inclui as pontes)
        for s in range(N):
            if R.span_pai[s] is not None:
                R.kids[R.span_pai[s]].append(s)
        R.raiz_spans = [s for s in range(N) if R.span_pai[s] is None]
        sl = [x for v in R.sem_lig.values() for x in v]
        log('blocos: %d; fontes: %d alimentadores (%d pelo DJ do site); pontes (<= %.0f m, mesmo poste): %d em %d alimentadores '
            '(%.1f km, maior %.2f m); pedaços sem ligação na travessia: %d em %d alimentadores (%.0f km; atrás de NA do '
            'próprio alimentador: %d, %.0f km) (%.0f s)' % (
                len(spans), len(R.fonte), sum(1 for v in R.fonte.values() if v[1] == 'DJ do site'), PONTE_M,
                sum(R.saltos.values()), len(R.saltos), sum(R.ilhas_m.values()) / 1000, max(R.salto_m.values(), default=0),
                len(sl), len(R.sem_lig), sum(x['km'] for x in sl), sum(1 for x in sl if x['tipo'] != 'sem ligação no GIS'),
                sum(x['km'] for x in sl if x['tipo'] != 'sem ligação no GIS'), time.time() - t0))

    def dist_fonte(self, s):
        return self.dist[s]

    # ---------------- percursos ----------------
    def abaixo(self, iniciais, mesmo_bloco=False, max_salto=None):
        """Vãos iniciais e tudo abaixo deles (mesmo_bloco: só enquanto o bloco é o mesmo, até a próxima chave; max_salto:
        não entra em pedaço religado por proximidade com salto maior que esse, em m)."""
        out, pilha = set(), list(iniciais)
        while pilha:
            s = pilha.pop()
            if s in out:
                continue
            out.add(s)
            for t in self.kids.get(s, ()):
                if max_salto is not None and self.salto_de.get(t, 0.0) > max_salto:
                    continue
                if not mesmo_bloco or self.blo[t] == self.blo[s]:
                    pilha.append(t)
        return out

    def als_no(self, n):
        """Alimentadores dos vãos que tocam o nó n (o mais comum primeiro)."""
        return [a for a, _ in collections.Counter(self.al[s] for s in self.adj.get(n, ())).most_common()]

    def saidas(self, n, so_bloco=None, al=None, max_salto=None):
        """Vãos do alimentador al que saem do nó n para jusante (so_bloco: só os do bloco da chave que fica em n)."""
        ss = list(self.sai.get((al, n), []))
        for r in self.ponte.get((al, n), ()):                # pedaço religado neste nó (falha de topologia no GIS)
            if max_salto is not None and self.salto_raiz.get((al, r), 0.0) > max_salto:
                continue
            ss.extend(self.sai.get((al, r), []))
        if so_bloco is not None:
            b = [s for s in ss if self.blo[s] == so_bloco]
            if b:
                return b
        return list(ss)

    def jusante_no(self, n, so_bloco=None, al=None, max_salto=None):
        """Vãos a jusante do nó n, por todos os ramos até as pontas. so_bloco: n é a chave que encabeça esse bloco,
        então só o ramo dela (o tronco que passa no mesmo poste não entra). max_salto: ver abaixo()."""
        return list(self.abaixo(self.saidas(n, so_bloco, al, max_salto), max_salto=max_salto))

    def cadeia(self, n, al):
        """Vãos do nó n até a fonte do alimentador al."""
        out, vis = [], set()
        s = self.pred.get((al, n))
        while s is not None and s not in vis:
            vis.add(s)
            out.append(s)
            s = self.span_pai[s]
        return out

    def caminho(self, na, nb, al):
        """Vãos do caminho na rede do alimentador al entre os nós na e nb (pela árvore da fonte); None se não se ligam."""
        if al not in self.als_no(na) or al not in self.als_no(nb):
            return None
        ca, cb = self.cadeia(na, al), self.cadeia(nb, al)
        if ca and cb and self.raiz_de(ca[-1]) != self.raiz_de(cb[-1]):
            return None
        sa, sb = set(ca), set(cb)
        return sorted(sa ^ sb)

    def raiz_de(self, s):
        return self.up[s] if self.span_pai[s] is None else None

    def mais_perto(self, base_spans, metros, ja):
        """Dos vãos base (a jusante), os mais perto do início (pela distância à fonte) até somar metros."""
        out, soma = [], sum(self.m[s] for s in ja)
        for s in sorted(base_spans, key=lambda s: self.dist[s]):
            if soma >= metros:
                break
            if s in ja:
                continue
            out.append(s)
            soma += self.m[s]
        return out


def ll_utm(lat, lon, zona=22):
    """Latitude e longitude (SIRGAS 2000) -> UTM zona 22 sul (o inverso de gis_lib.utm_ll)."""
    a, f = 6378137.0, 1 / 298.257222101
    e2 = f * (2 - f)
    ep2 = e2 / (1 - e2)
    k0 = 0.9996
    lat_r = math.radians(lat)
    lon0 = math.radians(zona * 6 - 183)
    n = a / math.sqrt(1 - e2 * math.sin(lat_r) ** 2)
    t = math.tan(lat_r) ** 2
    c = ep2 * math.cos(lat_r) ** 2
    A = math.cos(lat_r) * (math.radians(lon) - lon0)
    m = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * lat_r - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * math.sin(2 * lat_r)
             + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * math.sin(4 * lat_r) - (35 * e2 ** 3 / 3072) * math.sin(6 * lat_r))
    x = k0 * n * (A + (1 - t + c) * A ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep2) * A ** 5 / 120) + 500000.0
    y = k0 * (m + n * math.tan(lat_r) * (A * A / 2 + (5 - t + 9 * c + 4 * c * c) * A ** 4 / 24
                                          + (61 - 58 * t + t * t + 600 * c - 330 * ep2) * A ** 6 / 720))
    return x, y + 10000000.0


# ---------------------------------------------------------------------------------------------------------------------
# OS
# ---------------------------------------------------------------------------------------------------------------------
def conta(sit, numero_os):
    eq = str(numero_os).split()[0] if str(numero_os).split() else ''
    return sit != 'EXECUTADA' or eq in EQUIPES


def km_da_descricao(u):
    m = re.search(r'(\d+(?:[.,]\d+)?)\s*(?:KM|QUIL[OÔ]METROS?)', u)
    if m:
        return float(m.group(1).replace(',', '.')) * 1000
    m = re.search(r'(\d+(?:[.,]\d+)?)\s*(?:M|MTS?|METROS)\b(?!\s+(?:DE|DA)\s+LARGURA)(?!\s+DA\s+LARGURA)', u)
    if m and 'LARGURA' not in u[m.end():m.end() + 25]:
        return float(m.group(1).replace(',', '.'))
    return None


RE_FINAL = re.compile(r'(?:FINAL|FIM)\s+D[OAE]S?\s+(?:RA[MN]+[AE]L|RAMAIS|REDE|LINHA|TRECHO|CIRCUITO|ALIMENTADOR)')
RE_FINAL2 = re.compile(r'ATE\s+(?:O|A)?\s*(?:FINAL|FIM)\b(?!\s+DA\s+CHAVE)(?!\s+DO\s+(?:RELIGADOR|TRAFO|TRANSFORMADOR))')
RE_COD = re.compile(r'(?<![\d/])(\d{6,10})(?![\d/])')


def tipo_texto(u):
    if u.startswith('VEGETACAO >') or 'PONTOS DA OS DE INSPE' in u or 'PONTOS DA OS DE INSPECAO' in u:
        return 'pontual'
    if RE_FINAL.search(u) or RE_FINAL2.search(u):
        return 'final'
    return 'texto'


def codigos(u, R):
    """Números de ativos do GIS citados no texto, na ordem, com a posição (sem nº de obra, OS, GPS, data)."""
    out = []
    for m in RE_COD.finditer(u):
        antes = u[max(0, m.start() - 12):m.start()]
        if re.search(r'(OBRA|O\.S\.?|OS|N[º°O]\.?|GPS:?|SS|PROTOCOLO|DESLIGAMENTO|PROGRAMADO)\s*[:\-]?\s*$', antes):
            continue
        k = G.chave(m.group(1))
        if k in R.ativo and k not in [c for c, _ in out]:
            out.append((k, m.start()))
    return out


def data_exec(ini, fim, criada=None):
    import pandas as pd
    if pd.isna(fim):
        return None
    if not pd.isna(ini) and criada is not None and not pd.isna(criada) and (criada - ini).days > 365:
        ini = None                                   # início digitado errado (anos antes da OS existir): vale o FIM
    if ini is not None and not pd.isna(ini) and (fim - ini).days > 60:
        return ini.date().isoformat()
    return fim.date().isoformat()


ANO_MIN_FAIXA = 2022


def le_os():
    import duckdb
    arq = os.path.join(OS_DIR, '*.parquet').replace(os.sep, '/')
    con = duckdb.connect()
    df = con.execute(
        "select NUMERO_OS, DESCRICAO_OS, ALIMENTADOR, ESTRUTURA, ELEMENTO, ABRANGENCIA, MONT_ABRANGENCIA, DESCESQUEMA, "
        "SITUACAO, DATA_CRIACAO, INICIO_EXEC, FIM_EXEC, NUM_OBRA from read_parquet(?) where DESCESQUEMA in (?, ?) and SITUACAO <> 'CANCELADA'",
        [arq, ESQUEMAS[0], ESQUEMAS[1]]).df()
    import pandas as pd
    for c in ('DATA_CRIACAO', 'INICIO_EXEC', 'FIM_EXEC'):
        df[c] = pd.to_datetime(df[c], errors='coerce')
    # (02/12/2026, pedido do João) registros de faixa de 2021 para trás saem (a data da OS: fim, início ou criação)
    dref = df['FIM_EXEC'].fillna(df['INICIO_EXEC']).fillna(df['DATA_CRIACAO'])
    df = df[dref.isna() | (dref.dt.year >= ANO_MIN_FAIXA)].copy()
    return df


def al_do_no(R, n, al):
    ali = R.als_no(n)
    return al if al in ali or not ali else ali[0]


def no_do_ativo(R, k, al=None):
    """Número operativo -> (nó, tipo, bloco que ele encabeça ou None). Prefere o do alimentador da OS."""
    cs = R.ativo.get(k) or []
    if not cs:
        return None
    if al:
        cs = sorted(cs, key=lambda c: c[2] != al)
    tipo, n, a, aberta, i, nome = cs[0]
    ali = R.als_no(n)
    meus = [x.strip() for x in (a or '').split(',')]
    al_rede = al if al in ali else next((x for x in meus if x in ali), ali[0] if ali else al)
    b = bloco_do_inicio(R, n, nome, al_rede) if tipo in CHAVES else None
    return n, tipo, b, aberta, al_rede


CHAVES = ('FU', 'CF', 'FR', 'RD', 'IS', 'CT')


def sufixo_comum(a, b):
    k = 0
    while k < min(len(a), len(b)) and a[-1 - k] == b[-1 - k]:
        k += 1
    return k


def bloco_do_inicio(R, n, nome, al):
    """O ramo que a chave alimenta no nó n: o bloco que ela encabeça; senão o bloco encabeçado no mesmo nó por outra chave
    da mesma instalação (ex.: a by-pass NA 33xxxxxxxx citada na OS e o religador 40xxxxxxxx que encabeça o bloco: os
    mesmos 8 últimos dígitos); senão None (todas as saídas do nó)."""
    sai = R.saidas(n, None, al)
    if R.head.get(nome) == n and any(R.blo[s] == nome for s in sai):
        return nome
    bs = {R.blo[s] for s in sai if R.head.get(R.blo[s]) == n}
    if not bs:
        return None
    return max(sorted(bs), key=lambda b: (sufixo_comum(b.zfill(10), nome.zfill(10)), len(R.spans_do_bloco[b])))


def ramo_pelo_km(R, n, metros, al, max_salto=None):
    """Início que não é chave (poste, trafo, estrutura) com mais de uma saída: o ramo de jusante cujo km mais se parece
    com o da descrição (só quando a jusante inteira passa de 2,5x o km dela). Devolve os vãos ou None."""
    ss = R.saidas(n, None, al, max_salto)
    if not metros or len(ss) < 2:
        return None
    ramos = [R.abaixo([s], max_salto=max_salto) for s in ss]
    tot = sum(sum(R.m[t] for t in r) for r in ramos)
    if tot <= 2.5 * metros:
        return None
    return min(ramos, key=lambda r: abs(math.log(max(sum(R.m[t] for t in r), 1.0) / metros)))


def localiza(R, r, u):
    """OS -> (vãos, método, detalhes)."""
    al = r.ALIMENTADOR if isinstance(r.ALIMENTADOR, str) else None
    tipo = tipo_texto(u)
    metros = km_da_descricao(u)
    det = {'tipo': tipo, 'km_desc': round(metros / 1000, 2) if metros else None}
    est = str(r.ESTRUTURA) if isinstance(r.ESTRUTURA, str) else ''
    est_no = est_id = None
    if est.startswith('190-'):
        est_id = est[4:]
        est_no = R.no_da_estrutura(est_id, al)
    elem = G.chave(r.ELEMENTO) if isinstance(r.ELEMENTO, str) and r.ELEMENTO.strip() else None
    elem_a = no_do_ativo(R, elem, al) if elem else None
    if tipo == 'pontual':
        n = est_no if est_no is not None else (elem_a[0] if elem_a else None)
        if n is None:
            return [], 'sem localização', det
        ss = R.vaos_da_estrutura(est_id, al) if est_no is not None else list(R.adj.get(n, ()))
        if al and any(R.al[s] == al for s in ss):          # poste com mais de um circuito: só o da OS
            ss = [s for s in ss if R.al[s] == al]
        det['inicio'] = est or elem
        return ss, 'pontual (vãos da estrutura)', det
    cods = codigos(u, R) if u else []
    tri = bool(re.search(r'TODA\s+(?:A\s+)?REDE\s+TRIF', u))
    if tipo == 'final':
        mf = RE_FINAL.search(u) or RE_FINAL2.search(u)
        ini = [c for c, p in cods if p < mf.start()] or ([cods[0][0]] if cods else [])
        marcas = [c for c, p in cods if p > mf.start()]
        inicios = []
        for c in ini:
            a = no_do_ativo(R, c, al)
            if a:
                inicios.append((c, a))
        if not inicios and elem_a:
            inicios.append((elem, elem_a))
        if not inicios and est_no is not None:
            inicios.append((est, (est_no, 'PO', None, False, al_do_no(R, est_no, al))))
        if not inicios:
            return [], 'sem localização', det
        out = set()
        aprox = False
        S = SALTO_MAX                                       # (ponte só até PONTE_M no mesmo poste; o resto não é ligado)
        for c, (n, tp, b, aberta, a) in inicios:
            js = None
            if b is None and len(inicios) == 1:
                js = ramo_pelo_km(R, n, metros, a, S)
                aprox = js is not None
            js = list(js) if js is not None else R.jusante_no(n, b, a, S)
            if b is not None and metros and sum(R.m[s] for s in js) < 0.5 * metros and len(R.saidas(n, None, a, S)) > 1:
                # a chave encabeça só um toco no GIS e o ramal segue no bloco de cima pelo mesmo poste: o ramo de jusante
                # do poste cujo km mais se parece com o da OS
                ramos = [list(R.abaixo([s], max_salto=S)) for s in R.saidas(n, None, a, S)]
                r = min(ramos, key=lambda r: abs(math.log(max(sum(R.m[t] for t in r), 1.0) / metros)))
                if abs(math.log(max(sum(R.m[t] for t in r), 1.0) / metros)) < abs(math.log(max(sum(R.m[t] for t in js), 1.0) / metros)):
                    js, aprox = r, True
            if not js and (aberta or not R.saidas(n, None, a)):
                # início numa ponta (a chave NA de fim de ramal, por ex.): não há nada a jusante dele. A regra é "do ativo
                # início até a ponta", então NÃO sobe a rede: a OS vai para a lista de revisão (sem localização)
                det['na_ponta'] = True
                continue
            if aberta and b is None:                          # (a by-pass NA do religador: vale o bloco dele, não é aproximação)
                det.setdefault('aproximada', []).append('início numa chave NA sem bloco no GIS (%s)' % c)
            if any(s in R.sem_lig_de for s in R.adj.get(n, ()) if R.al[s] == a):
                det.setdefault('aproximada', []).append('início num pedaço sem ligação no GIS (%s): sentido estimado' % c)
            if tri:
                js = trifasicos(R, n, b, js)
            out.update(js)
        det['inicio'] = ','.join(c for c, _ in inicios)
        det['marcas'] = marcas
        if not out and det.get('na_ponta'):
            return [], 'sem localização (início na ponta da rede: nada a jusante; revisar)', det
        # pedaços sem ligação no GIS que encostam no trecho alcançado (o ramal pode seguir neles): não entram, vão para o
        # relatório (a travessia só passa por ponte até PONTE_M no mesmo poste)
        nos_out = {R.n1[s] for s in out} | {R.n2[s] for s in out}
        als_out = {R.al[s] for s in out}
        sl = sorted({(a_, k) for a_ in als_out for v in nos_out for k in R.encosta.get((a_, v), ())})
        if sl:
            det['sem_ligacao'] = [dict(R.sem_lig[a_][k], al=a_) for a_, k in sl]
            det['sem_ligacao_km'] = round(sum(R.sem_lig[a_][k]['km'] for a_, k in sl), 2)
            det.setdefault('aproximada', []).append('o ramal encosta em %d pedaço(s) sem ligação no GIS (%.2f km fora)' % (
                len(sl), det['sem_ligacao_km']))
        if metros:
            rz = sum(R.m[s] for s in out) / metros
            det['razao_km'] = round(rz, 2)
            if rz > 2 or rz < 0.5:
                det.setdefault('aproximada', []).append('km do GIS %.2fx o da OS' % rz)
        # a marca do fim (o trafo ou a chave do fim citados) deve estar a jusante: conferência para o relatório
        if marcas:
            nos = {R.n1[s] for s in out} | {R.n2[s] for s in out}
            det['marca_ok'] = all((no_do_ativo(R, c, al) or (None,))[0] in nos for c in marcas)
        return sorted(out), 'até o final do ramal (jusante inteira)' + (' · ramo escolhido pelo km' if aprox else '') + (' · só trifásico' if tri else ''), det
    # entre ativos / km / abrangência
    pts = []
    for c, p in cods:
        a = no_do_ativo(R, c, al)
        if a:
            pts.append((c, a))
    if not pts and elem_a:
        pts.append((elem, elem_a))
    if not pts and est_no is not None:
        pts.append((est, (est_no, 'PO', None, False, al_do_no(R, est_no, al))))
    if not pts:
        return [], 'sem localização', det
    det['inicio'] = pts[0][0]
    n0, tp0, b0, ab0, a0 = pts[0][1]
    if len({p[1][0] for p in pts}) >= 2:
        out = set()
        falhou = 0
        for c, a in pts[1:]:
            cm = R.caminho(n0, a[0], a0)
            if cm is None and a[4] != a0:
                cm = R.caminho(n0, a[0], a[4])
            if cm is None:
                falhou += 1
                continue
            out.update(cm)
        det['fim'] = ','.join(c for c, _ in pts[1:])
        if not out and metros:                              # o fim em outra rede: o km a jusante do início
            sel = R.mais_perto(R.jusante_no(n0, b0, a0), metros, set())
            if sel:
                return sel, '%g km a jusante do ativo (fim citado fora da rede dele)' % (metros / 1000), det
        if not out:
            return [], 'sem localização (ativos em redes separadas)', det
        metodo = 'entre ativos'
        if metros and sum(R.m[s] for s in out) < 0.67 * metros:
            # completa a jusante do caminho (do ativo mais a jusante dele), os mais perto primeiro
            fundo = max([p[1] for p in pts], key=lambda a: R.dist[R.pred[(a[4], a[0])]] if (a[4], a[0]) in R.pred else -1)
            base = set(R.jusante_no(fundo[0], fundo[2], fundo[4])) | set(R.jusante_no(n0, b0, a0))
            extra = R.mais_perto(base, metros, out)
            out.update(extra)
            metodo += ' + continuação a jusante até %g km' % (metros / 1000)
        return sorted(out), metodo, det
    if metros:
        base = R.jusante_no(n0, b0, a0)
        sel = R.mais_perto(base, metros, set())
        return sel, '%g km a jusante do ativo' % (metros / 1000), det
    # sem km e sem texto de abrangência: o bloco do ativo a jusante dele (até a próxima chave)
    ss = list(R.abaixo(R.saidas(n0, b0, a0), mesmo_bloco=True))
    return ss, 'bloco da chave (até a próxima chave)' if b0 else 'bloco do ativo a jusante dele', det


def trifasicos(R, n, b, js):
    """Dos vãos js, os trifásicos ligados ao início n por vãos trifásicos."""
    ok = set(s for s in js if len(set(R.fase[s]) & set('ABC')) == 3)
    out, fila, vis = set(), [n], {n}
    while fila:
        x = fila.pop()
        for s in R.adj.get(x, ()):
            if s in ok and s not in out:
                out.add(s)
                o = R.outro(s, x)
                if o not in vis:
                    vis.add(o)
                    fila.append(o)
    return list(out)


# ---------------------------------------------------------------------------------------------------------------------
# municípios
# ---------------------------------------------------------------------------------------------------------------------
class Municipios:
    def __init__(self, base):
        c = sqlite3.connect(uri(base, 'rede_gsa_complementares.gpkg'), uri=True)
        self.pol = []
        for cod, blob in c.execute('select "Código do IBGE", geom from municipios_gsa'):
            aneis = G.geom(blob)
            if not aneis or not cod:
                continue
            xs = [p[0] for a in aneis for p in a]
            ys = [p[1] for a in aneis for p in a]
            faixas = collections.defaultdict(list)          # faixa de 1 km em y -> arestas que a cruzam
            for a in aneis:
                for i in range(len(a) - 1):
                    (x1, y1), (x2, y2) = a[i], a[i + 1]
                    if y1 == y2:
                        continue
                    for f in range(int(min(y1, y2) // 1000), int(max(y1, y2) // 1000) + 1):
                        faixas[f].append((x1, y1, x2, y2))
            self.pol.append((str(cod), min(xs), min(ys), max(xs), max(ys), faixas))
        self.cache = {}

    def de(self, x, y):
        k = (int(x // 100), int(y // 100))
        if k in self.cache:
            return self.cache[k]
        res = None
        for cod, x0, y0, x1, y1, faixas in self.pol:
            if not (x0 <= x <= x1 and y0 <= y <= y1):
                continue
            dentro = False
            for (ax, ay, bx, by) in faixas.get(int(y // 1000), ()):
                if (ay > y) != (by > y) and x < ax + (y - ay) * (bx - ax) / (by - ay):
                    dentro = not dentro
            if dentro:
                res = cod
                break
        self.cache[k] = res
        return res


# ---------------------------------------------------------------------------------------------------------------------
# linhas: cadeias, simplificação e codificação (as do gera_rede_gis.py)
# ---------------------------------------------------------------------------------------------------------------------
def cadeias(segs):
    qq = lambda p: (round(p[0] * 2), round(p[1] * 2))
    adj = collections.defaultdict(list)
    for i, s in enumerate(segs):
        adj[qq(s[0])].append(i)
        adj[qq(s[-1])].append(i)
    usado = [False] * len(segs)
    out = []

    def anda(no, i):
        linha = []
        while True:
            usado[i] = True
            s = segs[i]
            pts = s if qq(s[0]) == no else s[::-1]
            linha.extend(pts if not linha else pts[1:])
            no = qq(pts[-1])
            prox = [j for j in adj[no] if not usado[j]]
            if len(adj[no]) != 2 or not prox:
                return linha
            i = prox[0]
    for no, l in adj.items():
        if len(l) != 2:
            for i in l:
                if not usado[i]:
                    out.append(anda(no, i))
    for i in range(len(segs)):
        if not usado[i]:
            out.append(anda(qq(segs[i][0]), i))
    return out


def dp(pts, tol):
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


class Codificador:
    """Polilinha do Google em 1e-4 grau com a diferença acumulando pelo arquivo inteiro (a ordem de escrita importa)."""
    def __init__(self, srs):
        self.la = self.lo = 0
        self.srs = srs

    def grade(self, segs):
        """As cadeias dos vãos segs, simplificadas, em pontos da grade de 1e-4 grau (não mexe no acumulado)."""
        out = []
        for c in cadeias(segs):
            c = dp(c, TOL_DP)
            ll = []
            for x, y in c:
                lat, lon = G.para_ll(self.srs, x, y)
                p = (round(lat * PREC), round(lon * PREC))
                if not ll or ll[-1] != p:
                    ll.append(p)
            if len(ll) >= 2:
                out.append(ll)
        return out

    def linhas(self, segs, vistos=None):
        """Linhas dos vãos segs. vistos: segmentos (na grade de 1e-4 grau) já escritos nesta vista do alimentador; um
        segmento que cairia em cima de outro já escrito sai (a mesma linha nunca é desenhada duas vezes)."""
        if vistos is None:
            return self.escreve(self.grade(segs), None)

        def fica(k):
            if k in vistos:
                return False
            vistos.add(k)
            return True
        return self.escreve(self.grade(segs), fica)

    def escreve(self, chains, fica=None):
        """Codifica as cadeias (da grade); fica(segmento): False tira o segmento (ele é desenhado por outra linha)."""
        partes = []
        for ll in chains:
            runs, cur = [], [ll[0]]
            for p in ll[1:]:
                k = (cur[-1], p) if cur[-1] < p else (p, cur[-1])
                if fica is not None and not fica(k):
                    if len(cur) > 1:
                        runs.append(cur)
                    cur = [p]
                    continue
                cur.append(p)
            if len(cur) > 1:
                runs.append(cur)
            for run in runs:
                s = []
                for la, lo in run:
                    s.append(enc_num(la - self.la) + enc_num(lo - self.lo))
                    self.la, self.lo = la, lo
                partes.append(''.join(s))
        return ' '.join(partes)


# ---------------------------------------------------------------------------------------------------------------------
# principal
# ---------------------------------------------------------------------------------------------------------------------
def situacao(ult, cls, hoje):
    if not ult:
        return 'sem'
    a = REGRA[cls]
    d = dt.date.fromisoformat(ult)
    try:
        venc = d.replace(year=d.year + a)
    except ValueError:
        venc = d.replace(year=d.year + a, day=28)
    if venc < hoje:
        return 'vencida'
    try:
        lim = hoje.replace(year=hoje.year + 1)
    except ValueError:
        lim = hoje.replace(year=hoje.year + 1, day=28)
    return 'vence' if venc < lim else 'dia'


def classes_de(R, arq):
    """Classe de cada vão: TIPO_TRECHO do GIS (1/2/3 -> T1/T2/T3) ou, com --classes, a de um arquivo (JSON {"Id do vão":
    "T1"|"T2"|"T3"} ou {"vaos": {...}}, ou CSV/TXT "Id;classe"), para gerar a faixa com outra classificação (ex.: a
    reclassificação do ARGOS). Vão fora do arquivo fica com a do GIS."""
    cls = ['T' + t for t in R.tt]
    if not arq:
        return cls, 0
    if arq.lower().endswith('.json'):
        with open(arq, encoding='utf-8-sig') as f:
            d = json.load(f)
        d = d.get('vaos', d) if isinstance(d, dict) else {}
    else:
        d = {}
        with open(arq, encoding='utf-8-sig') as f:
            for ln in f:
                p = re.split(r'[;,\t]', ln.strip())
                if len(p) >= 2:
                    d[p[0].strip()] = p[1].strip()
    n = 0
    for s, i in enumerate(R.vid):
        c = str(d.get(i, '')).upper()
        c = c if c.startswith('T') else ('T' + c if c in ('1', '2', '3') else '')
        if c in ('T1', 'T2', 'T3'):
            cls[s] = c
            n += 1
    return cls, n


def trechos(R, cls_v, classes=('T1', 'T2')):
    """Por alimentador: [(nome, classe, [vãos])]. T1: todos os vãos T1 do alimentador; T2 (e T3): os conjuntos ligados de
    vãos da classe, agrupados pela chave do bloco mais a montante de cada conjunto ("T2-<chave>"). Vão repetido no GIS
    (outro vão entre os mesmos dois postes, como o by-pass ao lado do religador) entra uma vez só: devolve também
    {vão repetido: vão que fica}."""
    por = collections.defaultdict(lambda: collections.defaultdict(list))
    for s in range(len(R.vid)):
        if cls_v[s] in classes:
            por[R.al[s]][cls_v[s]].append(s)
    out, rep = {}, {}
    for al, d in por.items():
        par = {}
        for c in classes:
            fica = []
            for s in sorted(d[c], key=R.dist_fonte):
                # (o mesmo par de postes; sem poste numa ponta, o mesmo par de nós)
                a_, b_ = R.pp[s] if R.pp[s][0] and R.pp[s][1] else (R.n1[s], R.n2[s])
                k = (str(a_), str(b_)) if str(a_) < str(b_) else (str(b_), str(a_))
                if k in par:
                    rep[s] = par[k]
                    continue
                par[k] = s
                fica.append(s)
            d[c] = fica
        lst = []
        if d.get('T1'):
            lst.append(['T1', 'T1', d['T1']])
        for c in classes:
            if c != 'T1' and d.get(c):
                lst.extend(grupos_da_classe(R, d[c], c))
        out[al] = lst
    return out, rep


def grupos_da_classe(R, vaos, c):
    """Conjuntos ligados dos vãos da classe c, com o nome da chave do bloco mais a montante (mesmo nome: um trecho só)."""
    meus = set(vaos)
    vis = set()
    grupos = []
    for s0 in sorted(vaos, key=R.dist_fonte):
        if s0 in vis:
            continue
        comp, fila = [], [s0]
        vis.add(s0)
        while fila:
            s = fila.pop()
            comp.append(s)
            for n in (R.n1[s], R.n2[s]):
                for t in R.adj.get(n, ()):
                    if t in meus and t not in vis:
                        vis.add(t)
                        fila.append(t)
        grupos.append(comp)
    por_nome = collections.OrderedDict()
    for comp in grupos:
        topo = min(comp, key=R.dist_fonte)
        por_nome.setdefault(R.blo[topo] or 'sem chave', []).extend(comp)
    return [[c + '-' + nome, c, comp] for nome, comp in por_nome.items()]


def exporta_limpeza_js(R, regs, textos, pasta, hoje, als=None):
    """--limpeza-js <pasta>: o limpeza.js do mapa do alimentador (site/alimentadores/<AL>/limpeza.js, sobre a rede KML do
    dados.js) refeito com a cobertura do GIS (a mesma do faixa.txt: "até o final do ramal" = a jusante inteira). Grava
    <pasta>/<AL>/limpeza.js e NÃO mexe no site (quem cuida dos limpeza.js copia, com backup). Cada vão do dados.js vira o
    vão do GIS do mesmo alimentador: pelo par de postes (os Ids dos postes do dados.js são os do GIS); sem ele, o vão do GIS
    mais perto do meio dele (até 12 m). As OS que já estão no limpeza.js publicado ficam com os campos de lá (descrição,
    obra, ativos, parciais "mae"/"vaos_orig") e trocam situação, datas, método, km e vãos; as novas entram com os campos do
    OS_STATUS. Parcial (com "mae") não pinta vão, como antes."""
    pasta_site = os.path.join(SITE, 'alimentadores')
    par = collections.defaultdict(list)
    por_al = collections.defaultdict(list)
    for s in range(len(R.vid)):
        a, b = R.pp[s]                                   # (os postes das pontas: o nó agora é o vértice, não o poste)
        if not (a and b):
            continue
        par[(R.al[s],) + ((a, b) if a < b else (b, a))].append(s)
        por_al[R.al[s]].append(s)
    os_do_vao = collections.defaultdict(list)            # vão do GIS -> OS (índice em regs)
    for k, o in enumerate(regs):
        for s in o['vaos']:
            os_do_vao[s].append(k)
    idx = {o['os']: k for k, o in enumerate(regs)}
    resumo = collections.Counter()
    for al in sorted(als or os.listdir(pasta_site)):
        fd = os.path.join(pasta_site, al, 'dados.js')
        if not os.path.isfile(fd):
            continue
        with open(fd, encoding='utf-8') as fh:
            t = fh.read()
        D = json.loads(t[t.index('=') + 1:].strip().rstrip(';'))
        antigo = {}
        fl = os.path.join(pasta_site, al, 'limpeza.js')
        if os.path.isfile(fl):
            with open(fl, encoding='utf-8') as fh:
                t = fh.read()
            antigo = json.loads(t[t.index('=') + 1:].strip().rstrip(';'))
        # vão do dados.js -> vão do GIS
        gr = None
        mapa = {}
        for v in D['vaos']:
            p1, p2 = str(v[6]), str(v[7])
            k = (al,) + ((p1, p2) if p1 < p2 else (p2, p1))
            if k in par:
                mapa[str(v[5])] = par[k][0]
                resumo['par'] += v[8]
                continue
            if gr is None:                               # (o GIS do alimentador numa grade: um ponto a cada 10 m do vão)
                gr = Grade(25.0)
                for s in por_al.get(al, ()):
                    (x1, y1), (x2, y2) = R.xy[R.n1[s]], R.xy[R.n2[s]]
                    n = max(1, int(math.hypot(x2 - x1, y2 - y1) // 10))
                    for i in range(n + 1):
                        gr.poe(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n, s)
            x, y = ll_utm((v[0] + v[2]) / 2, (v[1] + v[3]) / 2)
            s, d = gr.perto(x, y, 12.0)
            if s is not None:
                mapa[str(v[5])] = s
                resumo['perto'] += v[8]
            else:
                resumo['fora'] += v[8]
        dj_do_gis = collections.defaultdict(list)
        for vid_dj, s in mapa.items():
            dj_do_gis[s].append(vid_dj)
        # as OS: as do publicado (na ordem de lá) e as novas que tocam este alimentador ou são dele
        # (OS do alimentador sem localização nenhuma também entram, na lista das sem localização; a que foi localizada só
        # em outro alimentador sai daqui e aparece lá)
        meus = {k for s in por_al.get(al, ()) for k in os_do_vao.get(s, ())} | {
            k for k, o in enumerate(regs) if o['al_os'] == al and not o['vaos']}
        lista, pos = [], {}
        for o in antigo.get('os', []):
            k = idx.get(o.get('os_completa'))
            if not o.get('mae') and (k is None or k not in meus):
                continue                                 # (saiu do OS_STATUS, deixou de contar ou caiu em outro alimentador)
            o = dict(o)
            if k is not None:
                g = regs[k]
                o.update({'sit': g['sit'], 'data': g['data'], 'criada': g['criada'], 'metodo': g['metodo'] + ' (GIS)',
                          'km_desc': g['km_desc'], 'm': g['m']})
                if k not in pos:
                    pos[k] = len(lista)
            lista.append(o)
        for k in sorted(meus - set(pos), key=lambda k: regs[k]['os']):
            g = regs[k]
            desc, obra = textos.get(g['os'], ('', ''))
            pos[k] = len(lista)
            lista.append({'os': g['os'].split(' ', 1)[-1], 'os_completa': g['os'], 'sit': g['sit'], 'data': g['data'],
                          'criada': g['criada'], 'al_os': g['al_os'], 'desc': desc,
                          'ativos': [c + ' (ativo início no GIS)' for c in (g.get('inicio') or '').split(',') if c],
                          'metodo': g['metodo'] + ' (GIS)', 'km_desc': g['km_desc'], 'm': g['m'], 'obra': obra})
        vaos = {}
        for s in por_al.get(al, ()):
            ks = sorted({pos[k] for k in os_do_vao.get(s, ()) if k in pos and not lista[pos[k]].get('mae')})
            if ks:
                for vid_dj in dj_do_gis.get(s, ()):
                    vaos[vid_dj] = ks
        com = {k for ks in vaos.values() for k in ks}
        sem_local = [i for i, o in enumerate(lista) if not o.get('mae') and i not in com]
        out = {'regra_anos': REGRA, 'fonte': 'OS_STATUS + GIS (gis/gera_faixa_gis.py)', 'gerado': hoje.isoformat(),
               'equipes': list(EQUIPES), 'os': lista, 'vaos': dict(sorted(vaos.items())), 'sem_local': sem_local}
        os.makedirs(os.path.join(pasta, al), exist_ok=True)
        with open(os.path.join(pasta, al, 'limpeza.js'), 'w', encoding='utf-8', newline='\n') as fh:
            fh.write('window.LIMPEZA = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
        resumo['als'] += 1
    print('limpeza.js refeitos em %s: %d alimentadores; vãos do dados.js casados pelo par de postes %.0f km, pelo vão do '
          'GIS mais perto %.0f km, sem vão do GIS a até 12 m %.0f km' % (pasta, resumo['als'], resumo['par'] / 1000,
                                                                       resumo['perto'] / 1000, resumo['fora'] / 1000))


def le_camada_antiga(txt):
    """nae.txt antigo -> (cabeçalho, {al: [[colunas sem a geometria], ('ls', [[(la, lo) na grade 1e-4]]) | ('pt', (la, lo))]})."""
    cab, out, al = {}, collections.OrderedDict(), None
    la = lo = 0
    f = 1                                                  # (o arquivo antigo pode estar em 1e4: passa para a grade PREC)

    def pontos(s):
        nonlocal la, lo
        pts, i, n = [], 0, len(s)
        while i < n:
            vals = []
            for _ in range(2):
                r = sh = 0
                while True:
                    b = ord(s[i]) - 63
                    i += 1
                    r |= (b & 0x1f) << sh
                    sh += 5
                    if b < 0x20:
                        break
                vals.append(~(r >> 1) if r & 1 else r >> 1)
            la += vals[0]
            lo += vals[1]
            pts.append((la * f, lo * f))
        return pts
    for ln in txt.split('\n'):
        if not ln:
            continue
        if ln[0] == '#':
            try:
                cab = json.loads(ln[1:])
                f = max(1, round(PREC / float(cab.get('prec') or 1e4)))
            except ValueError:
                pass
            continue
        c = ln.split('\t')
        if c[0] == 'A':
            al = c[1]
            out[al] = []
        elif c[0] == 'T' and al:
            g = c[6] if len(c) > 6 else ''
            if g.startswith('!'):
                p = pontos(g[1:])
                out[al].append([c[:6], ('pt', p[0] if p else None)])
            else:
                out[al].append([c[:6], ('ls', [pontos(x) for x in g.split(' ') if x])])
    return cab, out


def gera_nae(R, TR, rep, log=print):
    """dados/redes/nae.txt (a camada NAE do satélite) na MESMA geometria e classificação da Faixa e do estado.txt (os trechos
    T1/T2 do GIS: T1 = os vãos TIPO_TRECHO 1; T2-<chave> = cada conjunto ligado de vãos T2), com as ocorrências de NAE de
    cada alimentador (site/alimentadores/<AL>/dados.js, nae.oc: as mesmas que o nae.txt antigo contava) levadas para os vãos
    do GIS: pelo ativo da ocorrência (o vão que sai dele para jusante, no bloco dele) e, sem o ativo no GIS, pelo ponto da
    ocorrência (o nó do alimentador mais perto, até 150 m). Ocorrência num vão T1/T2: n do trecho dele; num vão T3: n3 do
    trecho T1/T2 de onde o T3 sai (subindo pelo sentido da carga). Sem vão: "sem" (cabeçalho). Formato do antigo
    (scripts/gera_trechos.py, nae_txt; leCamada em assets/mapa-sat-to.js): #{v, meses, oc, t12, t3, sem}; A al;
    T nome classe n n3 m linhas (ou "!" + ponto para alimentador sem linha T1/T2). Devolve (texto, resumo)."""
    nome_do_vao = {}
    for al, lst in TR.items():
        for nome, cls, ss in lst:
            for s in ss:
                nome_do_vao[s] = nome
    for d, k in rep.items():
        if k in nome_do_vao:
            nome_do_vao[d] = nome_do_vao[k]
    memo = {}

    def acima(s):
        """Trecho T1/T2 de onde sai o vão s (subindo pelo sentido da carga)."""
        cam, x = [], s
        while x is not None and x not in nome_do_vao and x not in memo and len(cam) < 200000:
            cam.append(x)
            x = R.span_pai[x]
        r = nome_do_vao.get(x) if x is not None else None
        if r is None and x is not None:
            r = memo.get(x)
        for y in cam:
            memo[y] = r
        return r
    pasta = os.path.join(SITE, 'alimentadores')
    p_ant = os.path.join(SITE, 'dados', 'redes', 'nae.txt')
    cab_ant, ant = ({}, {})
    if os.path.isfile(p_ant):
        with open(p_ant, encoding='utf-8') as f:
            cab_ant, ant = le_camada_antiga(f.read())
    n_tr = collections.defaultdict(collections.Counter)
    n3_tr = collections.defaultdict(collections.Counter)
    res = collections.Counter()
    meses = set()
    als = []
    nao_casou = []
    for al in sorted(os.listdir(pasta)) if os.path.isdir(pasta) else ():
        fd = os.path.join(pasta, al, 'dados.js')
        if not os.path.isfile(fd):
            continue
        with open(fd, encoding='utf-8') as fh:
            t = fh.read()
        try:
            D = json.loads(t[t.index('=') + 1:].strip().rstrip(';'))
        except ValueError:
            continue
        als.append(al)
        nae = D.get('nae') or {}
        meses.update(nae.get('meses') or [])
        for o in nae.get('oc') or []:
            res['oc'] += 1
            s, como = None, ''
            for campo in ('ativo', 'prob'):
                k = G.chave(o.get(campo))
                if not k or k not in R.ativo:
                    continue
                a = no_do_ativo(R, k, al)
                if not a:
                    continue
                n, tp, b, aberta, al_r = a
                ss = R.saidas(n, b, al_r) or [x for x in R.adj.get(n, ()) if R.al[x] == al_r]
                if ss:
                    s, como = min(ss, key=lambda x: (R.dist[x], x)), 'ativo'
                    break
            if s is None and o.get('lonlat') and o['lonlat'][0] is not None:
                x, y = ll_utm(o['lonlat'][1], o['lonlat'][0])
                n, d = R.gnos.perto(x, y, 150.0, lambda v: any(R.al[t] == al for t in R.adj.get(v, ())))
                if n is not None:
                    ss = [t for t in R.adj.get(n, ()) if R.al[t] == al]
                    s, como = min(ss, key=lambda x: (R.dist[x], x)), 'ponto'
            if s is None:
                res['sem'] += 1
                nao_casou.append({'al': al, 'mes': o.get('mes'), 'ativo': o.get('ativo'), 'trecho_antigo': o.get('trecho')})
                continue
            res['por_' + como] += 1
            alv = R.al[s]
            if s in nome_do_vao:
                n_tr[alv][nome_do_vao[s]] += 1
                res['t12'] += 1
            else:
                tr = acima(s)
                res['t3'] += 1
                if tr:
                    n3_tr[alv][tr] += 1
                else:
                    res['t3_sem_trecho_acima'] += 1
    cod = Codificador(R.srs)
    linhas = []
    km = collections.Counter()
    for al in als:
        linhas.append('A\t' + al)
        if TR.get(al):
            vistos = set()
            for nome, cls, ss in TR[al]:
                geo = cod.linhas([R.geo[s] for s in ss], vistos)
                m = sum(R.m[s] for s in ss)
                km[cls] += m
                linhas.append('\t'.join(['T', nome, cls, str(n_tr[al][nome]), str(n3_tr[al][nome]), str(round(m)), geo]))
        else:                                              # sem T1/T2 no GIS: as linhas antigas dele (ponto ou traço)
            for cols, (tipo, g) in ant.get(al, []):
                cols = list(cols) + [''] * (6 - len(cols))
                cols[3], cols[4] = str(sum(n_tr[al].values())), str(sum(n3_tr[al].values()))
                if tipo == 'pt' and g:
                    geo = '!' + enc_num(g[0] - cod.la) + enc_num(g[1] - cod.lo)
                    cod.la, cod.lo = g
                else:
                    geo = cod.escreve([l for l in g if len(l) >= 2])
                linhas.append('\t'.join(cols[:6] + [geo]))
                res['als_sem_t12'] += 1
                break
    cab = {'v': 1, 'meses': [min(meses), max(meses)] if meses else cab_ant.get('meses', []), 'oc': res['oc'], 't12': res['t12'],
           't3': res['t3'], 'sem': res['sem'], 'fonte': 'GIS vaos_mt (trechos da Faixa: TIPO_TRECHO) + NAE dos dados.js',
           'gerador': 'gis/gera_faixa_gis.py (gera_nae)', 'prec': PREC}
    txt = '#' + json.dumps(cab, ensure_ascii=False, separators=(',', ':')) + '\n' + '\n'.join(linhas) + '\n'
    km_ant = collections.Counter()
    for al, lst in ant.items():
        for cols, _ in lst:
            if len(cols) > 5 and cols[2] in ('T1', 'T2'):
                km_ant[cols[2]] += float(cols[5] or 0)
    resumo = {'antes': {'oc': cab_ant.get('oc'), 't12': cab_ant.get('t12'), 't3': cab_ant.get('t3'), 'sem': cab_ant.get('sem'),
                        'als': len(ant), 'km_T1': round(km_ant['T1'] / 1000, 1), 'km_T2': round(km_ant['T2'] / 1000, 1)},
              'depois': {'oc': res['oc'], 't12': res['t12'], 't3': res['t3'], 'sem': res['sem'], 'als': len(als),
                         'km_T1': round(km['T1'] / 1000, 1), 'km_T2': round(km['T2'] / 1000, 1),
                         'por_ativo': res['por_ativo'], 'por_ponto': res['por_ponto'],
                         't3_sem_trecho_acima': res['t3_sem_trecho_acima'], 'als_sem_t12': res['als_sem_t12']},
              'nao_casou': nao_casou}
    log('nae.txt: %s' % json.dumps({k: v for k, v in resumo.items() if k != 'nao_casou'}, ensure_ascii=False))
    return txt, resumo


def main(R=None):
    args = sys.argv[1:]
    grava = '--sem-gravar' not in args
    global SEM_REGRA
    SEM_REGRA = '--sem-regra' in args                    # (só para comparar: mantém as OS de descrição padrão de inspeção)
    arq_cls = args[args.index('--classes') + 1] if '--classes' in args else None
    saida = os.path.abspath(args[args.index('--saida') + 1]) if '--saida' in args else SAIDA
    com_t3 = '--com-t3' in args
    hoje = dt.date.today()
    if '--hoje' in args:
        hoje = dt.date.fromisoformat(args[args.index('--hoje') + 1])
    base = G.pasta_gpkg()
    if not base:
        raise SystemExit('Não achei a base GIS.')
    t0 = time.time()
    R = R or Rede(base)
    mun = Municipios(base)
    df = le_os()
    print('OS de limpeza (sem canceladas): %d (%.0f s)' % (len(df), time.time() - t0))
    import pandas as pd
    regs = []                                            # por OS: registro + vãos
    textos = {}                                          # OS -> (descrição, obra): só para o limpeza.js (--limpeza-js)
    regra = collections.Counter()                        # a REGRA do que é OS de faixa (gera_os_faixa.criterio)
    for r in df.itertuples(index=False):
        if not conta(r.SITUACAO, r.NUMERO_OS):
            continue
        desc = str(r.DESCRICAO_OS) if not pd.isna(r.DESCRICAO_OS) else ''
        u = sem_acento(re.sub(r'\s+', ' ', desc.upper()))
        crit, _ = OSF.criterio(desc, (km_da_descricao(u) or 0) / 1000 or None)
        regra[crit] += 1
        if crit == 'insp' and not SEM_REGRA:
            continue                                     # descrição padrão de inspeção: não é OS de limpeza de faixa
        ss, metodo, det = localiza(R, r, u)
        det['crit'] = crit
        data = data_exec(r.INICIO_EXEC, r.FIM_EXEC, r.DATA_CRIACAO) if r.SITUACAO == 'EXECUTADA' else None
        if r.SITUACAO == 'EXECUTADA' and not data:
            continue
        if data and int(str(data)[:4]) < ANO_MIN_FAIXA:   # (02/12/2026) limpeza de 2021 para trás sai
            continue
        textos[re.sub(r'\s+', ' ', str(r.NUMERO_OS))] = (desc.strip(), str(r.NUM_OBRA).strip() if isinstance(r.NUM_OBRA, str) else '')
        regs.append({
            'os': re.sub(r'\s+', ' ', str(r.NUMERO_OS)), 'sit': r.SITUACAO, 'data': data,
            'criada': r.DATA_CRIACAO.date().isoformat() if not pd.isna(r.DATA_CRIACAO) else None,
            'al_os': r.ALIMENTADOR, 'esquema': r.DESCESQUEMA[-2:], 'metodo': metodo, **det,
            'm': round(sum(R.m[s] for s in ss), 1), 'm_t12': round(sum(R.m[s] for s in ss if R.tt[s] in ('1', '2')), 1),
            'als': sorted({R.al[s] for s in ss}), 'vaos': ss})
    print('REGRA (OS de faixa): %s; "insp" (descrição padrão de inspeção) %s; "prem" = sem km + início/fim nem "final do '
          'ramal": vale a premissa do esquema de faixa (quem criou não consta na OS_STATUS)' % (
              dict(regra), 'mantidas (--sem-regra)' if SEM_REGRA else 'fora da faixa'))
    print('OS localizadas: %d de %d (%.0f s)' % (sum(1 for x in regs if x['vaos']), len(regs), time.time() - t0))
    # por vão: os anos das limpezas (mais recente primeiro), a data mais recente e as marcas
    anos_v = collections.defaultdict(set)
    ult_v = {}
    mk_v = collections.defaultdict(set)
    os_v = collections.defaultdict(list)
    for k, o in enumerate(regs):
        for s in o['vaos']:
            os_v[s].append(k)
            if o['data']:
                anos_v[s].add(int(o['data'][:4]))
                if o['data'] > ult_v.get(s, ''):
                    ult_v[s] = o['data']
            elif o['sit'] == 'CRIADA':
                mk_v[s].add('c')
            else:
                mk_v[s].add('p')
    cls_v, n_cls = classes_de(R, arq_cls)
    if arq_cls:
        print('classes do arquivo %s: %d vãos' % (arq_cls, n_cls))
    TR, rep = trechos(R, cls_v, ('T1', 'T2', 'T3') if com_t3 else ('T1', 'T2'))
    for d, k in rep.items():                             # o vão repetido passa a limpeza dele para o que fica
        anos_v[k] |= anos_v.get(d, set())
        if ult_v.get(d, '') > ult_v.get(k, ''):
            ult_v[k] = ult_v[d]
        mk_v[k] |= mk_v.get(d, set())
        os_v[k] = sorted(set(os_v.get(k, [])) | set(os_v.get(d, [])))
    print('vãos repetidos no GIS (mesmos dois postes) tirados do desenho: %d (%.1f km)' % (len(rep), sum(R.m[d] for d in rep) / 1000))
    cod = Codificador(R.srs)
    M = collections.defaultdict(lambda: [0.0, 0.0, 0.0, 0.0])
    Y = collections.defaultdict(collections.Counter)
    linhas = []
    anos_todos = set()
    resumo_tr = {}
    mun_v = {}

    def mun_de(s):
        if s not in mun_v:
            x, y = R.mid[s]
            mun_v[s] = mun.de(x, y)
        return mun_v[s]
    # 1ª passada: os pedaços de cada trecho (vãos com os mesmos anos, marcas e o mesmo DIA da limpeza mais recente) e os
    # segmentos de cada um na grade do arquivo. Cada segmento é desenhado por UM pedaço só, em todo o arquivo: o de limpeza
    # mais recente; empate, o primeiro na ordem (alimentador, trecho). Assim o vão de circuito duplo (dois alimentadores nos
    # mesmos postes) e as sobras de simplificação não saem duas vezes, nem com duas cores.
    # só os alimentadores do mapa: a lista "no_mapa" do gera_rede_gis.py (com página no ARGOS ou >= 1 km de T1/T2);
    # sem ela, os com página em site/alimentadores
    _pags = set(os.listdir(os.path.join(SITE, 'alimentadores')))
    try:
        with open(os.path.join(SITE, 'dados', 'alimentadores_gis.json'), encoding='utf-8') as _f:
            _pags = set(json.load(_f).get('no_mapa') or _pags)
    except (OSError, ValueError):
        pass
    TR = {a: v for a, v in TR.items() if a in _pags}
    PEC = {}
    dono = {}                                            # segmento -> (dia, -nº do pedaço) do pedaço que o desenha
    npc = 0
    for al in sorted(TR):
        PEC[al] = []
        for nome, cls, ss in TR[al]:
            pec = collections.defaultdict(list)
            for s in ss:
                anos = tuple(sorted(anos_v.get(s, ()), reverse=True))
                pec[(anos, ''.join(sorted(mk_v.get(s, ()))), ult_v.get(s, ''))].append(s)
            itens = []
            for key in sorted(pec, key=lambda k: (len(k[0]) > 0, k[0][:1], k[2], k[1])):
                ps = pec[key]
                ch = cod.grade([R.geo[s] for s in ps])
                npc += 1
                itens.append((key, ps, ch, npc))
                r = (key[2], -npc)
                for c in ch:
                    for i in range(1, len(c)):
                        k = (c[i - 1], c[i]) if c[i - 1] < c[i] else (c[i], c[i - 1])
                        if k not in dono or r > dono[k]:
                            dono[k] = r
            PEC[al].append(itens)
    escritos = set()
    n_tirados = collections.Counter()
    for al in sorted(TR):
        linhas.append('A\t' + al)
        os_al = collections.defaultdict(list)            # (ano, trechos) -> OS executadas (etiquetas)
        nome_do_vao = {}
        for nome, cls, ss in TR[al]:
            for s in ss:
                nome_do_vao[s] = nome
        for d, k in rep.items():
            if k in nome_do_vao:
                nome_do_vao[d] = nome_do_vao[k]
        vistos_t = set()
        for (nome, cls, ss), itens in zip(TR[al], PEC[al]):
            mt = sum(R.m[s] for s in ss)
            # situação de cada vão (a exata: o dia da limpeza mais recente dele + o prazo da classe) e a do trecho: a de
            # mais km. (O satélite pinta pedaço a pedaço pelo dia da linha P; a coluna do trecho é só um resumo, e a de
            # mais km é a que menos erra onde alguém ainda pinta o trecho inteiro de uma cor.)
            km_sit = collections.Counter()
            for s in ss:
                km_sit[situacao(ult_v.get(s), cls, hoje)] += R.m[s]
            sit_t = max(km_sit, key=lambda x: (km_sit[x], GRAVE[x]))
            ult = max((ult_v[s] for s in ss if s in ult_v), default='')
            geo = cod.linhas([R.geo[s] for s in ss], vistos_t)
            linhas.append('\t'.join(['T', nome, cls, str(SIT.index(sit_t)), ult, str(round(mt)), str(REGRA[cls]), geo]))
            # pedaços: vãos com os mesmos anos, marcas e dia; 6ª coluna = o dia (AAAA-MM-DD) da limpeza mais recente
            for (anos, mk, dia), ps, ch, pid in itens:
                anos_todos.update(anos)

                def fica(k, pid=pid):
                    if k in escritos or dono.get(k, (None, -pid))[1] != -pid:
                        n_tirados[al] += 1
                        return False
                    escritos.add(k)
                    return True
                cols = ['P', ','.join(map(str, anos)), mk, str(round(sum(R.m[s] for s in ps))), cod.escreve(ch, fica)]
                if dia:
                    cols.append(dia)
                linhas.append('\t'.join(cols))
            for s in ss:
                c = mun_de(s)
                if not c:
                    continue
                M[c][SIT.index(situacao(ult_v.get(s), cls, hoje))] += R.m[s]
                if s in ult_v:
                    Y[c][ult_v[s][:4]] += R.m[s]
                else:
                    Y[c]['sem'] += R.m[s]
                for x in mk_v.get(s, ()):
                    Y[c][x] += R.m[s]
            resumo_tr[(al, nome)] = (cls, mt, sit_t, ult)
        # etiquetas das OS executadas: por ano e trechos tocados (T1/T2 deste alimentador)
        ks = set()
        for nome, cls, ss in TR[al]:
            for s in ss:
                ks.update(os_v.get(s, ()))
        for k in ks:
            o = regs[k]
            if not o['data']:
                continue
            vs = sorted({rep.get(s, s) for s in o['vaos'] if s in nome_do_vao})
            if not vs:
                continue
            nomes = tuple(sorted({nome_do_vao[s] for s in vs}, key=lambda n: (n != 'T1', n)))
            os_al[(int(o['data'][:4]), nomes)].append((o, vs))
        for (ano, nomes), lst in sorted(os_al.items(), key=lambda kv: kv[0][0], reverse=True):
            vs = sorted({s for _, v in lst for s in v}, key=R.dist_fonte)
            feito = sum(R.m[s] for s in vs)
            total = sum(resumo_tr[(al, n)][1] for n in nomes)
            # etiqueta no meio do pedaço feito (o vão do meio pela distância à fonte)
            x, y = R.mid[vs[len(vs) // 2]]
            lat, lon = G.para_ll(R.srs, x, y)
            datas = sorted({o['data'] for o, _ in lst}, reverse=True)
            linhas.append('\t'.join(['O', '%.6f' % lat, '%.6f' % lon, datas[0], str(ano), str(len(lst)), ','.join(datas),
                                     ' / '.join(nomes), str(round(feito)), str(round(total))]))
    print('segmentos desenhados por outro pedaço (circuito duplo / sobreposição): %d em %d alimentadores' % (
        sum(n_tirados.values()), len(n_tirados)))
    cab = {'v': 2, 'hoje': hoje.isoformat(), 'sit': SIT, 'anos': sorted(anos_todos, reverse=True),
           'fonte': 'GIS vaos_mt (grafo verdadeiro: vértice exato + jumpers_mt; NA pelo conector; fonte no DJ) + OS_STATUS',
           'gerador': 'gis/gera_faixa_gis.py', 'regra': dict(regra), 'prec': PREC,
           'nota': 'OS de faixa: sem a descrição padrão de inspeção; km + ativo início/fim ou "até o final do ramal"; as '
                   'outras (prem) seguem a premissa do esquema de faixa (quem criou não consta na OS_STATUS)'}
    txt = ['#' + json.dumps(cab, ensure_ascii=False, separators=(',', ':'))]
    for c in sorted(M):
        txt.append('\t'.join(['M', c] + [str(round(v)) for v in M[c]]))
    for c in sorted(Y):
        y = Y[c]
        ks = sorted(k for k in y if k.isdigit()) + [k for k in ('c', 'p') if k in y] + (['sem'] if 'sem' in y else [])
        txt.append('Y\t%s\t%s' % (c, ','.join('%s:%d' % (k, round(y[k])) for k in ks)))
    corpo = '\n'.join(txt + linhas) + '\n'
    print('faixa.txt: %d alimentadores, %.0f KB (%.0f s)' % (len(TR), len(corpo.encode('utf-8')) / 1024, time.time() - t0))
    # cobertura de cada OS (para conferência e para outras frentes): sem dado pessoal
    cob = {'gerado': hoje.isoformat(), 'regra': dict(regra), 'fontes': {a: {'origem': f[1], 'dist_m': f[2], 'nota': R.fonte_nota.get(a, '')}
                                                                        for a, f in R.fonte.items()},
           'sem_ligacao': R.sem_lig, 'pontes': R.pontes_info,
           'os': [{k: v for k, v in o.items() if k != 'vaos'} | {'vaos_gis': [R.vid[s] for s in o['vaos']]} for o in regs]}
    if grava:
        if saida == SAIDA and os.path.exists(SAIDA) and not os.path.exists(BACKUP):
            os.makedirs(os.path.dirname(BACKUP), exist_ok=True)
            shutil.copy2(SAIDA, BACKUP)
        os.makedirs(os.path.dirname(saida), exist_ok=True)
        tmp = saida + '.tmp'
        with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
            f.write(corpo)
        os.replace(tmp, saida)                           # (troca de uma vez: quem lê nunca pega o arquivo pela metade)
        d = os.path.dirname(G.arquivo_indice())
        with open(os.path.join(d, 'faixa_gis_cobertura.json'), 'w', encoding='utf-8') as f:
            json.dump(cob, f, ensure_ascii=False, separators=(',', ':'))
        print('gravado:', saida, 'versão', hashlib.md5(corpo.encode('utf-8')).hexdigest()[:8])
    # NAE na mesma geometria e classificação (gera_nae); --sem-nae pula; --nae-saida grava noutro arquivo (teste)
    if '--sem-nae' not in args and (grava or '--nae-saida' in args):
        txt_nae, res_nae = gera_nae(R, TR, rep)
        p_nae = os.path.abspath(args[args.index('--nae-saida') + 1]) if '--nae-saida' in args else NAE
        if p_nae == NAE and os.path.exists(NAE):
            if not os.path.exists(NAE_BACKUP):
                os.makedirs(os.path.dirname(NAE_BACKUP), exist_ok=True)
                shutil.copy2(NAE, NAE_BACKUP)
            if not os.path.exists(NAE + '.antes_topologia'):
                shutil.copy2(NAE, NAE + '.antes_topologia')
        with open(p_nae + '.tmp', 'w', encoding='utf-8', newline='\n') as f:
            f.write(txt_nae)
        os.replace(p_nae + '.tmp', p_nae)
        with open(os.path.join(os.path.dirname(G.arquivo_indice()), 'nae_gis_resumo.json'), 'w', encoding='utf-8') as f:
            json.dump(res_nae, f, ensure_ascii=False, indent=1)
        print('gravado:', p_nae, 'versão', hashlib.md5(txt_nae.encode('utf-8')).hexdigest()[:8])
    # o T3 do satélite depende do estado.txt, do faixa.txt e do nae.txt (marcas de cobertura): regera se algo mudou
    if grava and saida == SAIDA and '--sem-t3' not in args:
        import subprocess
        subprocess.run([sys.executable, '-X', 'utf8', os.path.join(AQUI, 'gera_t3.py'), '--se-mudou'], check=False)
    if '--limpeza-js' in args:
        exporta_limpeza_js(R, regs, textos, os.path.abspath(args[args.index('--limpeza-js') + 1]), hoje)
    return R, regs, TR, corpo


if __name__ == '__main__':
    main()
