# T3 do satélite: os vãos de média tensão TIPO_TRECHO 3 da base GIS (rede_gsa_blocos.gpkg, camada vaos_mt), em células
# pequenas para o mapa desenhar só o que está na tela (site/assets/rede-t3.js, em quadros de canvas).
#
# O que faz
#   1. Lê os vãos (Estado diferente de Removed, com alimentador). A classe é a TIPO_TRECHO do GIS; com --cls <arquivo>
#      a classe do arquivo vale no lugar da do GIS para os Ids listados (para uma reclassificação feita fora daqui):
#      um .csv (colunas Id;classe, classe 1/2/3 ou T1/T2/T3, separador ; ou ,) ou um .sqlite com a tabela vao(id, classe)
#      (o reclass.sqlite de gis/reclass/; o os_reclass.sqlite de gis/reclass_v2 ainda não serve: não tem o Id do vão, e o
#      gerador para com o aviso em vez de adivinhar). Com --site <pasta> o T3 sai na pasta dados/t3 daquele site (uma cópia do
#      ARGOS) e a cobertura usa os estado.txt, faixa.txt e nae.txt dela.
#   2. Sem duplicação (pedido do usuário: "não repetir o erro antigo de duplicação"):
#      - vão T3 com as mesmas pontas (0,1 m) de outro T3 entra uma vez só;
#      - vão T3 com as mesmas pontas de um vão T1/T2 fica de fora (o T1/T2 já desenha aquele lugar);
#      - cobertura: cada vão T3 é conferido contra as linhas que o satélite desenha no lugar do T1/T2 em cada modo:
#        a rede (dados/vizinhos/estado.txt, sem camada, Inspeção e só pontos), a Faixa (dados/redes/faixa.txt) e a NAE
#        (dados/redes/nae.txt). Vão com as duas pontas e o meio a até COB metros de uma linha de um conjunto é marcado
#        com o bit do conjunto e da classe da linha (rede T1 1, T2 2; faixa T1 4, T2 8; nae T1 16, T2 32); a página não
#        desenha o vão marcado quando aquele conjunto está na tela com aquela classe ligada.
#        COB = 12 m: esses arquivos estão em 1e-4 grau (cerca de 11 m) e simplificados.
#   3. Junta os vãos em cadeias por alimentador e marca (o cadeias() de gera_rede_gis.py: quebra nas derivações).
#   4. Três níveis de detalhe (pelo zoom do quadro): a (zoom até 10), b (11 a 13) e c (14 em diante), cada um com a sua
#      tolerância de Douglas-Peucker (em metros, no UTM), a sua precisão e o seu tamanho de célula. As cadeias são cortadas
#      exatamente na divisa das células (o ponto de corte interpolado): cada pedaço fica numa célula só, e um quadro que
#      pega duas células não desenha o mesmo pedaço duas vezes.
#   5. Grava site/dados/t3/<nível>/<i>_<j>.txt (i = floor(lon / célula), j = floor(lat / célula)) e site/dados/t3/indice.json.
#
# Formato da célula (texto, uma linha por alimentador e marca):  <índice do alimentador>\t<marca>\t<polilinha> <polilinha>…
#   as polilinhas no formato do Google (como o estado.txt), na precisão do nível (esc), com a diferença acumulando pelo
#   arquivo inteiro a partir do canto sudoeste da célula (j·cel·esc, i·cel·esc).
# indice.json: v (hash de tudo), gerado, als (códigos), niveis [{id, z: [de, até], cel, esc, tol, cels: {"i_j": [hash, bytes,
#   pontos]}}], caixa [s, o, n, l], km, vaos, e as contagens (duplicados, cobertos) e os hashes dos arquivos conferidos.
#
# Uso: py -3 -X utf8 gis\gera_t3.py [--cls arquivo.csv|reclass.sqlite] [--site pasta-do-site] [--se-mudou]
# Depois de regerar o estado.txt (gera_rede_gis.py), o faixa.txt ou o nae.txt, rode de novo (as marcas de cobertura
# dependem deles; o indice.json guarda o hash de cada um e a página avisa no console se mudaram).
#   --se-mudou: só regera se algo de que o T3 depende mudou desde o último indice.json (o hash do estado.txt, do
#      faixa.txt e do nae.txt, a data e o tamanho do rede_gsa_blocos.gpkg, o --cls); senão sai na hora (menos de 1 s).
#      É o modo para encadear no fim de quem regera essas linhas (gera_faixa_gis.py, gera_rede_gis.py, o
#      "Atualizar base GIS.bat"): o T3 nunca fica com as marcas de cobertura velhas e não custa nada quando nada mudou.
# Vãos sem TIPO_TRECHO (vazio no GIS, falha de cadastro) não entram em nenhuma classe; o indice.json conta quantos são
# (sem_classe: vãos e km) para a correção no GIS.
import collections
import csv
import hashlib
import json
import math
import os
import sqlite3
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gis_lib as G  # noqa: E402

SITE = os.path.join(G.ARGOS, 'site')
SAIDA = os.path.join(SITE, 'dados', 't3')
COB = 12.0                                              # metros (ver acima)
NIVEIS = [                                              # id, zoom do quadro (de, até), célula (grau), precisão, tolerância (m)
    {'id': 'a', 'z': [0, 10], 'cel': 1.0, 'esc': 10 ** 4, 'tol': 20.0},
    {'id': 'b', 'z': [11, 13], 'cel': 0.25, 'esc': 10 ** 5, 'tol': 2.5},
    {'id': 'c', 'z': [14, 30], 'cel': 0.125, 'esc': 10 ** 6, 'tol': 0.25},
]
BIT = {'rede': {'T1': 1, 'T2': 2}, 'faixa': {'T1': 4, 'T2': 8}, 'nae': {'T1': 16, 'T2': 32}}


# ---------- polilinhas do Google ----------
def enc_num(v):
    v = ~(v << 1) if v < 0 else v << 1
    s = []
    while v >= 0x20:
        s.append(chr((0x20 | (v & 0x1f)) + 63))
        v >>= 5
    s.append(chr(v + 63))
    return ''.join(s)


def dec(s, st, esc):
    """Uma polilinha; st = [lat, lon] acumulados (inteiros), atualizado."""
    out, i, n = [], 0, len(s)
    while i < n:
        for k in (0, 1):
            v = sh = 0
            while True:
                b = ord(s[i]) - 63
                i += 1
                v |= (b & 31) << sh
                sh += 5
                if b < 32:
                    break
            st[k] += ~(v >> 1) if v & 1 else v >> 1
        out.append((st[0] / esc, st[1] / esc))
    return out


# ---------- as linhas que o satélite desenha no lugar do T1/T2 (para a cobertura) ----------
def le_linhas(arq, tipo):
    """estado.txt (código, T1, T2), faixa.txt (T: col 7, P: col 4) ou nae.txt (T: col 6) → {'T1': [linhas], 'T2': [...]}.
    Diferença acumulando pelo arquivo inteiro; a classe do trecho na col 2 (o P é pedaço do T de cima)."""
    st, por = [0, 0], {'T1': [], 'T2': []}
    if not os.path.isfile(arq):
        return por
    cls = 'T1'
    esc = 1e4                                             # precisão declarada (faixa/nae: "prec" no cabeçalho; estado: indice.json)
    if tipo == 'rede':
        try:
            with open(os.path.join(os.path.dirname(arq), 'indice.json'), encoding='utf-8') as f:
                e_ = json.load(f).get('estado') or []
            esc = float(e_[2]) if len(e_) > 2 and e_[2] else 1e4
        except (OSError, ValueError):
            pass
    with open(arq, encoding='utf-8') as f:
        for ln in f:
            ln = ln.rstrip('\n')
            if ln[:1] == '#':
                try:
                    esc = float(json.loads(ln[1:]).get('prec') or esc)
                except ValueError:
                    pass
                continue
            if not ln:
                continue
            c = ln.split('\t')
            gs = []
            if tipo == 'rede':
                gs = c[1:3]
            elif c[0] == 'T':
                cls = 'T2' if len(c) > 2 and c[2] == 'T2' else 'T1'
                g = c[7 if tipo == 'faixa' else 6] if len(c) > (7 if tipo == 'faixa' else 6) else ''
                if g.startswith('!'):                     # só um ponto: passa (a diferença acumula)
                    dec(g[1:], st, esc)
                    continue
                gs = [g]
            elif c[0] == 'P' and tipo == 'faixa':
                gs = [c[4] if len(c) > 4 else '']
            for k, g in enumerate(gs):
                cc = ('T1', 'T2')[k] if tipo == 'rede' else cls
                for x in (g or '').split(' '):
                    if x:
                        p = dec(x, st, esc)
                        if len(p) > 1:
                            por[cc].append(p)
    return por


def md5_arq(arq):
    if not os.path.isfile(arq):
        return None
    with open(arq, 'rb') as f:
        return hashlib.md5(f.read()).hexdigest()[:8]


# metros locais (equiretangular pelo cosseno da latitude de cada ponto: para distâncias de dezenas de metros, de sobra)
def local_xy(lat, lon):
    lat = np.asarray(lat, dtype=np.float64)
    lon = np.asarray(lon, dtype=np.float64)
    return lon * (111320.0 * np.cos(np.radians(lat))), lat * 110574.0


def cobertos(ls, qla, qlo, D):
    """Para cada ponto (qla, qlo): está a até D metros de algum segmento das linhas ls? (numpy, sem laços por ponto)."""
    if not ls:
        return np.zeros(len(qla), dtype=bool)
    a_la, a_lo, b_la, b_lo = [], [], [], []
    for l in ls:
        for p, q in zip(l, l[1:]):
            a_la.append(p[0]); a_lo.append(p[1]); b_la.append(q[0]); b_lo.append(q[1])
    ax, ay = local_xy(a_la, a_lo)
    bx, by = local_xy(b_la, b_lo)
    C = 2 * D                                             # célula do índice: amostras a cada C, vizinhas 3x3
    L = np.hypot(bx - ax, by - ay)
    n = np.maximum(1, np.ceil(L / C).astype(np.int64))
    seg = np.repeat(np.arange(len(ax)), n + 1)
    k = np.arange(len(seg)) - np.repeat(np.cumsum(n + 1) - (n + 1), n + 1)
    t = k / np.repeat(n, n + 1)
    sx = ax[seg] + (bx[seg] - ax[seg]) * t
    sy = ay[seg] + (by[seg] - ay[seg]) * t
    cx = np.floor(sx / C).astype(np.int64)
    cy = np.floor(sy / C).astype(np.int64)
    ks, ss = [], []
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            ks.append((cx + dx) * 4000003 + (cy + dy))
            ss.append(seg)
    kk = np.concatenate(ks)
    sg = np.concatenate(ss)
    par = np.unique(np.stack([kk, sg], axis=1), axis=0)   # (célula, segmento) sem repetição
    kk, sg = par[:, 0], par[:, 1]
    qx, qy = local_xy(qla, qlo)
    qk = np.floor(qx / C).astype(np.int64) * 4000003 + np.floor(qy / C).astype(np.int64)
    ini = np.searchsorted(kk, qk, 'left')
    fim = np.searchsorted(kk, qk, 'right')
    out = np.zeros(len(qla), dtype=bool)
    LOTE = 200000
    for a in range(0, len(qla), LOTE):
        b = min(len(qla), a + LOTE)
        cnt = fim[a:b] - ini[a:b]
        tot = int(cnt.sum())
        if not tot:
            continue
        qi = np.repeat(np.arange(a, b), cnt)
        j = np.repeat(ini[a:b], cnt) + (np.arange(tot) - np.repeat(np.cumsum(cnt) - cnt, cnt))
        s = sg[j]
        dx, dy = bx[s] - ax[s], by[s] - ay[s]
        LL = dx * dx + dy * dy
        tt = np.where(LL > 0, ((qx[qi] - ax[s]) * dx + (qy[qi] - ay[s]) * dy) / np.where(LL > 0, LL, 1), 0)
        tt = np.clip(tt, 0, 1)
        d2 = (qx[qi] - ax[s] - tt * dx) ** 2 + (qy[qi] - ay[s] - tt * dy) ** 2
        perto = d2 <= D * D
        out[np.unique(qi[perto])] = True
    return out


# ---------- cadeias (o cadeias() de gera_rede_gis.py, com os pontos levando junto a latitude e a longitude) ----------
def cadeias(segs):
    """Junta os vãos (listas de pontos (x, y, lat, lon)) em linhas contínuas, quebrando nas derivações."""
    q = lambda p: (round(p[0] * 2), round(p[1] * 2))      # nó: meio metro
    adj = collections.defaultdict(list)
    for i, s in enumerate(segs):
        adj[q(s[0])].append(i)
        adj[q(s[-1])].append(i)
    usado = [False] * len(segs)
    out = []

    def anda(no, i):
        linha = []
        while True:
            usado[i] = True
            s = segs[i]
            pts = s if q(s[0]) == no else s[::-1]
            linha.extend(pts if not linha else pts[1:])
            no = q(pts[-1])
            prox = [j for j in adj[no] if not usado[j]]
            if len(adj[no]) != 2 or not prox:
                return linha
            i = prox[0]

    for no, l in adj.items():                              # começa nas pontas e derivações
        if len(l) != 2:
            for i in l:
                if not usado[i]:
                    out.append(anda(no, i))
    for i in range(len(segs)):                             # o que sobrou (anéis)
        if not usado[i]:
            out.append(anda(q(segs[i][0]), i))
    return out


def dp(pts, tol):
    """Douglas-Peucker em metros (UTM: p[0], p[1]); devolve os pontos mantidos."""
    if len(pts) < 3 or tol <= 0:
        return pts
    manter = [False] * len(pts)
    manter[0] = manter[-1] = True
    pilha = [(0, len(pts) - 1)]
    t2 = tol * tol
    while pilha:
        a, b = pilha.pop()
        x1, y1 = pts[a][0], pts[a][1]
        dx, dy = pts[b][0] - x1, pts[b][1] - y1
        L2 = dx * dx + dy * dy
        mx, mi = -1.0, -1
        for i in range(a + 1, b):
            x, y = pts[i][0], pts[i][1]
            if L2 == 0:
                d = (x - x1) ** 2 + (y - y1) ** 2
            else:
                t = max(0.0, min(1.0, ((x - x1) * dx + (y - y1) * dy) / L2))
                d = (x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2
            if d > mx:
                mx, mi = d, i
        if mx > t2:
            manter[mi] = True
            pilha += [(a, mi), (mi, b)]
    return [p for p, m in zip(pts, manter) if m]


def corta(ll, cel):
    """Linha [(lat, lon)] → pedaços por célula [((i, j), [(lat, lon)…])], cortados exatamente na divisa."""
    cell = lambda la, lo: (math.floor(lo / cel), math.floor(la / cel))
    out = []
    atual = [ll[0]]
    c0 = cell(*ll[0])
    for (la0, lo0), (la1, lo1) in zip(ll, ll[1:]):
        c1 = cell(la1, lo1)
        if c1 == c0:
            atual.append((la1, lo1))
            continue
        ts = []
        for v0, v1 in ((lo0, lo1), (la0, la1)):
            if v1 != v0:
                k0, k1 = math.floor(v0 / cel), math.floor(v1 / cel)
                for k in range(min(k0, k1) + 1, max(k0, k1) + 1):
                    t = (k * cel - v0) / (v1 - v0)
                    if 0 < t < 1:
                        ts.append(t)
        ts = sorted(set(ts)) + [1.0]
        tp = 0.0
        for t in ts:
            p = (la0 + (la1 - la0) * t, lo0 + (lo1 - lo0) * t)
            tm = (tp + t) / 2                             # a célula deste trecho: a do meio dele
            cm = cell(la0 + (la1 - la0) * tm, lo0 + (lo1 - lo0) * tm)
            if cm != c0:
                if len(atual) > 1:
                    out.append((c0, atual))
                atual = [atual[-1]]
                c0 = cm
            atual.append(p)
            tp = t
    if len(atual) > 1:
        out.append((c0, atual))
    return out


def le_cls(arq):
    m = {}
    if arq.lower().endswith(('.sqlite', '.db')):
        con = sqlite3.connect('file:%s?mode=ro' % os.path.abspath(arq).replace(os.sep, '/'), uri=True, timeout=30)
        cols = [r[1].lower() for r in con.execute('pragma table_info(vao)')]
        if 'id' not in cols or 'classe' not in cols:
            # (o os_reclass.sqlite de gis/reclass_v2 numera os vãos dentro do alimentador e guarda os postes pelo nome:
            # sem o Id do vaos_mt não há como casar com segurança; precisa da coluna id = vaos_mt.Id)
            raise SystemExit('--cls %s: a tabela vao precisa das colunas id (o Id do vaos_mt) e classe; tem %s' % (arq, cols))
        for i, c in con.execute('select id, classe from vao'):
            c = str(c or '').strip().upper().lstrip('T')
            if i is not None and c in ('1', '2', '3'):
                m[str(i).strip()] = c
        con.close()
        return m
    with open(arq, encoding='utf-8-sig', newline='') as f:
        amostra = f.read(4096)
        f.seek(0)
        sep = ';' if amostra.count(';') >= amostra.count(',') else ','
        for r in csv.reader(f, delimiter=sep):
            if len(r) < 2 or not r[0].strip():
                continue
            c = r[1].strip().upper().lstrip('T')
            if c in ('1', '2', '3'):
                m[r[0].strip()] = c
    return m


def main():
    global SITE, SAIDA
    t0 = time.time()
    if '--site' in sys.argv:
        SITE = os.path.abspath(sys.argv[sys.argv.index('--site') + 1])
        SAIDA = os.path.join(SITE, 'dados', 't3')
        print('site:', SITE)
    cls, cls_md5 = {}, None
    if '--cls' in sys.argv:
        arq_cls = sys.argv[sys.argv.index('--cls') + 1]
        cls_md5 = md5_arq(arq_cls)
        cls = le_cls(arq_cls)
        print('classes de fora: %d Ids' % len(cls))
    base = G.pasta_gpkg()
    if not base:
        raise SystemExit('Não achei a base GIS.')
    gpkg = os.path.join(base, 'rede_gsa_blocos.gpkg')
    fontes = {'rede': os.path.join(SITE, 'dados', 'vizinhos', 'estado.txt'), 'faixa': os.path.join(SITE, 'dados', 'redes', 'faixa.txt'),
              'nae': os.path.join(SITE, 'dados', 'redes', 'nae.txt')}
    entrada = {'conferidos': {k: md5_arq(a) for k, a in fontes.items()},
               'base': [int(os.path.getmtime(gpkg)), os.path.getsize(gpkg)], 'cls': cls_md5}
    if '--se-mudou' in sys.argv:
        try:
            with open(os.path.join(SAIDA, 'indice.json'), encoding='utf-8') as f:
                velho = json.load(f)
        except (OSError, ValueError):
            velho = {}
        mudou = [k for k in entrada if velho.get(k) != entrada[k]]
        if not mudou:
            print('T3: nada mudou (estado.txt, faixa.txt, nae.txt, base GIS e --cls iguais aos do indice.json %s); nada a fazer.' % velho.get('v'))
            return
        print('T3: mudou %s; regerando.' % ', '.join(mudou))
    con = sqlite3.connect('file:%s?mode=ro' % gpkg.replace('\\', '/'), uri=True)
    srs = G.srs_da_camada(con, 'vaos_mt')
    ch = lambda p: ((round(p[0][0], 1), round(p[0][1], 1)), (round(p[-1][0], 1), round(p[-1][1], 1)))
    chave = lambda p: min(ch(p), ch(p)[::-1])
    t3, k12, vistos = [], set(), set()
    n_dup = n_lidos = n_sem = 0
    km_sem = 0.0
    for vid, al, tt, est, blob in con.execute('select Id, Alimentador, TIPO_TRECHO, Estado, geom from vaos_mt'):
        if est == 'Removed':
            continue
        tt = cls.get(str(vid), G.classe_vao(vid, tt))
        if tt not in ('1', '2', '3'):
            if al and not str(tt or '').strip():          # (sem classe no GIS: conta, para a correção no cadastro)
                n_sem += 1
                km_sem += sum(math.hypot(b[0] - a[0], b[1] - a[1]) for parte in G.geom(blob) for a, b in zip(parte, parte[1:])) / 1000
            continue
        for parte in G.geom(blob):
            if len(parte) < 2:
                continue
            if tt != '3':
                k12.add(chave(parte))
                continue
            if not al:
                continue
            n_lidos += 1
            k = chave(parte)
            if k in vistos:
                n_dup += 1
                continue
            vistos.add(k)
            t3.append((al, parte, k))
    con.close()
    n_t12 = sum(1 for v in t3 if v[2] in k12)
    t3 = [v for v in t3 if v[2] not in k12]
    t_le = time.time() - t0
    print('vãos T3: %d lidos, %d duplicados, %d iguais a um T1/T2; %d ficam (%.0f s)' % (n_lidos, n_dup, n_t12, len(t3), t_le))
    print('vãos sem TIPO_TRECHO no GIS (fora de todas as classes): %d, %.1f km' % (n_sem, km_sem))

    # latitude e longitude de cada ponto
    segs = []
    for al, parte, k in t3:
        segs.append([(x, y) + G.para_ll(srs, x, y) for x, y in parte])
    km = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for s in segs for a, b in zip(s, s[1:])) / 1000
    print('latitude/longitude: %.0f s; %.0f km de T3' % (time.time() - t0, km))

    # cobertura: as duas pontas e o meio de cada vão contra cada conjunto de linhas do satélite (fontes: lá em cima)
    qla, qlo = [], []
    for s in segs:
        a, b = s[0], s[-1]
        m = s[len(s) // 2] if len(s) > 2 else ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) + G.para_ll(srs, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        qla += [a[2], b[2], m[2]]
        qlo += [a[3], b[3], m[3]]
    qla, qlo = np.array(qla), np.array(qlo)
    marca = np.zeros(len(segs), dtype=np.int64)
    cob_km = {}
    compr = np.array([sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(s, s[1:])) for s in segs])
    for nome, arq in fontes.items():
        por = le_linhas(arq, nome)
        for cl, ls in por.items():
            c = cobertos(ls, qla, qlo, COB).reshape(-1, 3).all(axis=1)
            marca |= c.astype(np.int64) * BIT[nome][cl]
            cob_km[nome + '_' + cl] = [int(c.sum()), round(float(compr[c].sum()) / 1000, 1)]
            print('  cobertos pela %s %s (%d linhas): %d vãos, %.1f km (%.0f s)' % (nome, cl, len(ls), c.sum(), compr[c].sum() / 1000, time.time() - t0))
    t_cob = time.time() - t0

    # cadeias por alimentador e marca
    grupos = collections.defaultdict(list)
    for (al, parte, k), s, m in zip(t3, segs, marca):
        grupos[(al, int(m))].append(s)
    als = sorted({g[0] for g in grupos})
    ia = {a: i for i, a in enumerate(als)}
    cads = []
    for (al, m), ss in sorted(grupos.items()):
        for c in cadeias(ss):
            cads.append((ia[al], m, c))
    print('cadeias: %d (%.0f s)' % (len(cads), time.time() - t0))

    # níveis: simplifica, corta nas células, codifica
    os.makedirs(SAIDA, exist_ok=True)
    caixa = [90, 180, -90, -180]
    for c in cads:
        for p in c[2]:
            caixa = [min(caixa[0], p[2]), min(caixa[1], p[3]), max(caixa[2], p[2]), max(caixa[3], p[3])]
    ind_niveis, tot_bytes, tot_arqs, guardar = [], 0, 0, set()
    for N in NIVEIS:
        tn = time.time()
        cel, esc = N['cel'], N['esc']
        porcel = collections.defaultdict(lambda: collections.defaultdict(list))   # (i, j) → (al, marca) → [pedaços]
        npts = 0
        for a, m, c in cads:
            s = dp(c, N['tol'])
            ll = [(p[2], p[3]) for p in s]
            for cc, pts in corta(ll, cel):
                porcel[cc][(a, m)].append(pts)
        pasta = os.path.join(SAIDA, N['id'])
        os.makedirs(pasta, exist_ok=True)
        cels = {}
        for (i, j), grp in sorted(porcel.items()):
            la0, lo0 = round(j * cel * esc), round(i * cel * esc)
            linhas, n = [], 0
            for (a, m), pcs in sorted(grp.items()):
                polis = []
                for pts in pcs:
                    q = []
                    for la, lo in pts:
                        p = (round(la * esc), round(lo * esc))
                        if not q or q[-1] != p:
                            q.append(p)
                    if len(q) < 2:
                        continue
                    s = []
                    for la, lo in q:
                        s.append(enc_num(la - la0) + enc_num(lo - lo0))
                        la0, lo0 = la, lo
                    polis.append(''.join(s))
                    n += len(q)
                if polis:
                    linhas.append('%d\t%d\t%s' % (a, m, ' '.join(polis)))
            if not linhas:
                continue
            txt = ('\n'.join(linhas) + '\n').encode('utf-8')
            nome = '%d_%d' % (i, j)
            arq = os.path.join(pasta, nome + '.txt')
            guardar.add(os.path.normcase(arq))
            antigo = None
            if os.path.isfile(arq):
                with open(arq, 'rb') as f:
                    antigo = f.read()
            if antigo != txt:                               # (o OneDrive não sobe de novo o que não mudou)
                with open(arq, 'wb') as f:
                    f.write(txt)
            cels[nome] = [hashlib.md5(txt).hexdigest()[:8], len(txt), n]
            npts += n
            tot_bytes += len(txt)
            tot_arqs += 1
        nb = sum(v[1] for v in cels.values())
        print('nível %s: %d células, %.2f MB, %d pontos (tolerância %.2f m, %.1f s)' % (N['id'], len(cels), nb / 2 ** 20, npts, N['tol'], time.time() - tn))
        ind_niveis.append(dict(N, cels=cels, pontos=npts, bytes=nb))
    # tira as células velhas (só dentro de site/dados/t3)
    for N in NIVEIS:
        pasta = os.path.join(SAIDA, N['id'])
        for f in os.listdir(pasta):
            arq = os.path.join(pasta, f)
            if f.endswith('.txt') and os.path.normcase(arq) not in guardar:
                os.remove(arq)
    v = hashlib.md5(json.dumps([[N['id'], sorted(N['cels'].items())] for N in ind_niveis]).encode()).hexdigest()[:10]
    ind = {'v': v, 'gerado': time.strftime('%Y-%m-%d %H:%M'), 'fonte': 'vaos_mt TIPO_TRECHO 3' + (' (com --cls)' if cls else ''),
           'formato': 'linha: alimentador<TAB>marca<TAB>polilinhas (Google, esc do nível, diferença acumulando a partir do canto sudoeste)',
           'marcas': BIT, 'cob_m': COB, 'als': als, 'caixa': [round(x, 5) for x in caixa], 'km': round(km, 1), 'vaos': len(t3),
           'duplicados': n_dup, 'iguais_t12': n_t12, 'sem_classe': {'vaos': n_sem, 'km': round(km_sem, 1)}, 'cobertos': cob_km,
           'conferidos': entrada['conferidos'], 'base': entrada['base'], 'cls': entrada['cls'],
           'conferidos_bytes': {k: (os.path.getsize(a) if os.path.isfile(a) else None) for k, a in fontes.items()},
           'niveis': ind_niveis, 'bytes': tot_bytes, 'arquivos': tot_arqs,
           'tempo_s': {'leitura': round(t_le, 1), 'cobertura': round(t_cob - t_le, 1), 'total': round(time.time() - t0, 1)}}
    tmp = os.path.join(SAIDA, 'indice.json.tmp')
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(ind, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, os.path.join(SAIDA, 'indice.json'))
    print('T3: %d arquivos, %.2f MB, %.0f km, versão %s, %.0f s' % (tot_arqs, tot_bytes / 2 ** 20, km, v, time.time() - t0))


if __name__ == '__main__':
    main()
