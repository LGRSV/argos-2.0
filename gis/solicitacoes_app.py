"""Solicitações de limpeza de faixa do app (planilha do dono, aba "SOLICITAÇÕES APP") no mapa do ARGOS 2.0.

Pedido do dono (02/12/2026): na visão Faixa do satélite, as solicitações com o lugar de cada uma (o trecho entre o
Ativo Inicial e o Ativo final), filtro por prioridade e classe, e as improcedentes à parte com CSV para conferência.

Uso:
    python gis/solicitacoes_app.py <planilha.xlsx> [site/dados/solicitacoes-app.json]

O que faz:
- Lê a aba "SOLICITAÇÕES APP" (DataCriacao, Prioridade, Ativo Inicial, Ativo final, Código do Alimentador,
  Informações complementares, Departamento Solicitante, Polo, Qtd Km previsto, Qual a classificação do Trecho,
  Contratada, Num_OS, Criado...).
- Resolve cada código de ativo pela base de ativos estática do site (site/dados/gis/k/_<3 primeiros>.json.gz →
  [chave, id, i, j] → site/dados/gis/c/<i>_<j>.json.gz → lat/lon), com a mesma chave do site (gis-estatico.js: maiúsculas,
  só letras e números, número puro sem zeros à esquerda). Vários ativos com a mesma chave: o do alimentador da
  solicitação; senão o mais perto do outro ponto. Campos com mais de um código ("A; B", "A e B", "[A]") viram vários.
- O trecho: o caminho pela rede do alimentador (os vãos do dados.js da página dele, site/alimentadores/<COD>/dados.js:
  postes como nós, o menor caminho em metros) entre o poste mais perto do ativo inicial e o mais perto de cada ativo
  final (até 120 m), simplificado a 8 m e gravado como polilinha do Google (1e-5 grau, campo t); sem isso, só os pontos (o mapa liga com uma reta tracejada). loc: "trecho", "pontos", "inicio",
  "fim" ou "sem".
- Improcedente: a planilha não tem coluna própria; vale Contratada = NÃO/Não/NAO (a decisão de não contratar a
  limpeza; inclui as 9 com Num_OS "NÃO FAZER"). Ficam no arquivo com imp = 1 (o mapa as mostra à parte).
- Privacidade: o campo "Criado por" NÃO é publicado; as "Informações complementares" passam pela limpeza de
  nomes, telefones e CPF (limpa(), a mesma do scrub.py do projeto) e os nomes de quem criou as solicitações, se
  aparecerem no texto, saem também.
"""
import gzip
import heapq
import json
import math
import os
import re
import sys
import unicodedata
from datetime import datetime

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(RAIZ, 'site')
GIS = os.path.join(SITE, 'dados', 'gis')

# ---------- limpeza de dados pessoais (a função limpa do scrub.py do projeto) ----------
FONE = re.compile(r'(?<![\w/.,\-"])(?:\(?0?[1-9]{2}\)?[ -]?)?9\d{4}[ -]?\d{4}(?![\w.,"])')
FONE8 = re.compile(r'(?<![\w/.,\-"])\(?(?:63|61|62|98|99|94|11)\)?[ -]?[2-5]\d{3}-\d{4}(?![\w.,"])')
CPF = re.compile(r'(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)')
GATILHO = r'(?:SR\.?|SRA\.?|SENHOR(?:A)?|DONA|DONO|CLIENTE|PROPRIET[AÁ]RI[OA]|MORADOR(?:A)?|FALAR COM|CONTATO(?: COM)?|PROCURAR|RESPONS[AÁ]VEL|SOLICITANTE|NOME)'
NOMEP = re.compile(GATILHO + r'[\s:.\-]+((?:[A-ZÀ-Ú][A-Za-zÀ-ú]+)(?:\s+(?:D[AEO]S?\s+)?[A-ZÀ-Ú][A-Za-zÀ-ú]+){0,3})', re.I)
NAO = {'DA', 'DE', 'DO', 'REDE', 'POSTE', 'TRAFO', 'CHAVE', 'MT', 'BT', 'NA', 'NO', 'EM', 'RUA', 'AV', 'QUADRA', 'LOTE',
       'FAZENDA', 'SITIO', 'CHACARA', 'PROXIMO', 'INFORMOU', 'SOLICITA', 'RECLAMA', 'RELATA', 'ENERGIA', 'SEM', 'COM', 'OS',
       'SS', 'UC', 'JA', 'NAO', 'AGUARDANDO', 'LIGOU', 'ATENDIDO', 'PEDE', 'APOS', 'LOCAL', 'INFORMA'}


def nome_sub(m):
    g = m.group(1)
    prim = g.split()[0].upper().strip('.,')
    if prim in NAO or len(prim) < 3:
        return m.group(0)
    return m.group(0)[:m.start(1) - m.start(0)] + '[nome removido]'


def limpa(t):
    t = CPF.sub('[cpf removido]', t)
    t = FONE.sub('[tel removido]', t)
    t = FONE8.sub('[tel removido]', t)
    return NOMEP.sub(nome_sub, t)


# ---------- base de ativos estática ----------
def chave(s):
    k = unicodedata.normalize('NFKD', str(s or ''))
    k = ''.join(c for c in k if not unicodedata.combining(c)).upper()
    k = re.sub(r'[^0-9A-Z]', '', k)
    if k.isdigit():
        k = k.lstrip('0') or '0'
    return k


_K, _C = {}, {}


def gz(caminho):
    try:
        with gzip.open(caminho, 'rt', encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def candidatos(k):
    """[(lat, lon, al, tipo)] dos ativos com a chave k."""
    if len(k) < 3:
        return []
    pre = k[:3]
    if pre not in _K:
        _K[pre] = gz(os.path.join(GIS, 'k', '_%s.json.gz' % pre)) or []
    lst = _K[pre]
    a, b = 0, len(lst)
    while a < b:
        m = (a + b) // 2
        if lst[m][0] < k:
            a = m + 1
        else:
            b = m
    out = []
    while a < len(lst) and lst[a][0] == k:
        _, ident, i, j = lst[a]
        cel = '%s_%s' % (i, j)
        if cel not in _C:
            c = gz(os.path.join(GIS, 'c', cel + '.json.gz'))
            if c:
                c['ix'] = {r[0]: r for r in c['r']}
            _C[cel] = c
        c = _C[cel]
        r = c and c['ix'].get(ident)
        if r:
            out.append((r[6], r[7], c['a'][r[5]] if r[5] < len(c['a']) else '', r[1]))
        a += 1
    return out


def codigos(txt):
    """Os códigos de ativo de um campo ("[3300578081]\xa0", "A; B", "A e B", "A/ B")."""
    s = str(txt or '').replace('\xa0', ' ')
    partes = re.split(r'[;,/|\[\]()]+|\s+e\s+|\s+', s)
    return [p for p in (x.strip() for x in partes) if p and re.search(r'\d', p) and len(chave(p)) >= 3]


def dist(a, b):
    k = math.cos(math.radians((a[0] + b[0]) / 2))
    return math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 111320 * k)


def resolve(cods, al, perto=None):
    """O melhor ponto para a lista de códigos: o do alimentador; senão o mais perto de 'perto'; senão o 1º."""
    for cod in cods:
        cs = candidatos(chave(cod))
        if not cs:
            continue
        doal = [c for c in cs if c[2] == al]
        if doal:
            cs = doal
        if perto and len(cs) > 1:
            cs.sort(key=lambda c: dist((c[0], c[1]), perto))
        return [round(cs[0][0], 6), round(cs[0][1], 6)], cod
    return None, None


# ---------- a rede do alimentador (dados.js da página dele) ----------
_REDE = {}


def rede(al):
    if al in _REDE:
        return _REDE[al]
    p = os.path.join(SITE, 'alimentadores', al, 'dados.js')
    g = None
    if os.path.isfile(p):
        try:
            t = open(p, encoding='utf-8').read()
            D = json.loads(t[t.index('{'):t.rindex('}') + 1])
            pos, viz = {}, {}
            for v in D.get('vaos') or []:
                a, b, m = str(v[6]), str(v[7]), float(v[8] or 0)
                pos[a] = (v[0], v[1])
                pos[b] = (v[2], v[3])
                viz.setdefault(a, []).append((b, m))
                viz.setdefault(b, []).append((a, m))
            g = (pos, viz)
        except (OSError, ValueError):
            g = None
    _REDE[al] = g
    return g


def no_perto(g, pt, lim=120.0):
    pos = g[0]
    melhor, dm = None, lim
    for n, q in pos.items():
        if abs(q[0] - pt[0]) > 0.0015 or abs(q[1] - pt[1]) > 0.0015:
            continue
        d = dist(q, pt)
        if d < dm:
            melhor, dm = n, d
    return melhor


def caminho(g, a, b):
    pos, viz = g
    dists, de, fila = {a: 0.0}, {a: None}, [(0.0, a)]
    while fila:
        d, n = heapq.heappop(fila)
        if n == b:
            break
        if d > dists.get(n, 1e18):
            continue
        for q, m in viz.get(n, ()):
            nd = d + m
            if nd < dists.get(q, 1e18):
                dists[q] = nd
                de[q] = n
                heapq.heappush(fila, (nd, q))
    if b not in de:
        return None, 0
    out, n = [], b
    while n is not None:
        out.append(pos[n])
        n = de[n]
    return out[::-1], dists[b]


# ---------- (05/12, pedido do dono: "por que traçou uma reta e não o trecho todo?") o caminho pela REDE DO GIS ----------
# A rede antiga (dados.js das páginas velhas) não liga muitos ativos e caía na reta. Agora o caminho sai da mesma rede do
# GIS que o mapa desenha (gera_faixa_gis.Rede, grafo verdadeiro): do ativo inicial ao final pela árvore do alimentador; se
# o texto pede o ramal ("ramal da chave", "a partir de", "até o final") ou o final não liga, o ramal inteiro a jusante.
RX_RAMAL = re.compile(r'at[eé] o final|fim do ramal|final do ramal|ramal da chave|todo o ramal|ramal todo|ramal inteiro', re.I)
_GR = {}


def rede_gis():
    if 'R' not in _GR:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        try:
            import gis_lib as G
            import gera_faixa_gis as GF
            base = G.pasta_gpkg()
            _GR['R'] = GF.Rede(base, log=lambda *a: None) if base else None
            _GR['G'], _GR['GF'] = G, GF
        except Exception as e:
            print('rede do GIS indisponível:', e)
            _GR['R'] = None
    return _GR['R']


def tracado_gis(al, a, bs, info, km_prev=None):
    """[(polilinhas, metros)] pelo GIS, ou None. a e bs em [lat, lon]. O alimentador da planilha às vezes está velho
    (ex.: #254 diz LD04062013 e os ativos estão no LD03414149): vale o alimentador onde os ativos estão no GIS."""
    R = rede_gis()
    if R is None or not a:
        return None
    G, GF = _GR['G'], _GR['GF']
    na = R.no_de_ponto(*GF.ll_utm(a[0], a[1]), al=al, raio=150.0)[0]
    if na is None:
        return None
    als = [al] + [x for x in R.als_no(na) if x != al]
    vaos, al_ok = set(), al
    for b in bs:
        nb = R.no_de_ponto(*GF.ll_utm(b[0], b[1]), raio=150.0)[0]
        for x in als:
            cam = R.caminho(na, nb, x) if nb is not None else None
            if cam:
                vaos.update(cam)
                al_ok = x
                break
    if RX_RAMAL.search(info or ''):                       # só quando o texto pede o ramal
        for x in ([al_ok] if vaos else als):
            try:
                ram = R.jusante_no(na, al=x, max_salto=GF.SALTO_MAX)
            except Exception:
                ram = []
            limite = max(3 * (km_prev or 0), 30.0) * 1000     # trava: nada de desenhar o alimentador inteiro
            if ram and sum(R.m[s] for s in ram) <= limite:
                vaos.update(ram)
                al_ok = x
                break
    vaos = [s for s in vaos if R.al[s] == al_ok] or list(vaos)
    if not vaos:
        return None
    trs = []
    for c in GF.cadeias([R.geo[s] for s in vaos]):
        ll = [G.para_ll(R.srs, x, y) for x, y in GF.dp(c, 8.0)]
        if len(ll) > 1:
            trs.append(polilinha(ll))
    return trs, sum(R.m[s] for s in vaos)


def polilinha(pts, esc=1e5):
    """A linha no formato das polilinhas do Google (1e-5 grau), como os .txt do site: um texto curto por trecho."""
    out, la0, lo0 = [], 0, 0
    for la, lo in pts:
        a, b = int(round(la * esc)), int(round(lo * esc))
        for v in (a - la0, b - lo0):
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 0x20:
                out.append(chr((0x20 | (v & 0x1f)) + 63))
                v >>= 5
            out.append(chr(v + 63))
        la0, lo0 = a, b
    return ''.join(out)


def simplifica(pts, tol=8.0):
    """Douglas-Peucker em metros (as linhas ficam leves no arquivo)."""
    if len(pts) < 3:
        return pts
    k = math.cos(math.radians(pts[0][0]))
    xy = [(p[1] * 111320 * k, p[0] * 111320) for p in pts]
    manter = [False] * len(pts)
    manter[0] = manter[-1] = True
    pilha = [(0, len(pts) - 1)]
    while pilha:
        i, j = pilha.pop()
        ax, ay = xy[i]
        bx, by = xy[j]
        dx, dy = bx - ax, by - ay
        l2 = dx * dx + dy * dy or 1e-9
        mx, md = -1, tol
        for m in range(i + 1, j):
            px, py = xy[m]
            t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / l2))
            d = math.hypot(px - ax - t * dx, py - ay - t * dy)
            if d > md:
                mx, md = m, d
        if mx >= 0:
            manter[mx] = True
            pilha += [(i, mx), (mx, j)]
    return [p for p, f in zip(pts, manter) if f]


# ---------- planilha ----------
def sem_acento(s):
    return ''.join(c for c in unicodedata.normalize('NFKD', str(s)) if not unicodedata.combining(c))


def col(df, nome):
    alvo = sem_acento(nome).lower()
    for c in df.columns:
        if sem_acento(c).lower().strip() == alvo:
            return c
    raise KeyError(nome)


def texto(v):
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return ''
    return str(v).replace('\xa0', ' ').strip()


def prioridade(v):
    s = sem_acento(texto(v)).lower()
    if s.startswith('emerg'):
        return 'Emergencial'
    if s.startswith('alta'):
        return 'Alta'
    if s.startswith('program'):
        return 'Programável'
    if s.startswith('baixa'):
        return 'Baixa'
    return texto(v)


def data(v1, v2):
    for v in (v1, v2):
        s = texto(v)
        m = re.match(r'(\d{2})/(\d{2})/(\d{4})', s)
        if m:
            return '%s-%s-%s' % (m.group(3), m.group(2), m.group(1))
        m = re.match(r'(\d{4})-(\d{2})-(\d{2})', s)
        if m:
            return m.group(0)
    return ''


def km(v):
    s = texto(v).replace(',', '.')
    try:
        x = float(re.findall(r'\d+(?:\.\d+)?', s)[0])
        return round(x, 1)
    except (IndexError, ValueError):
        return None


def main():
    import pandas as pd
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    xlsx = sys.argv[1]
    saida = sys.argv[2] if len(sys.argv) > 2 else os.path.join(SITE, 'dados', 'solicitacoes-app.json')
    xl = pd.ExcelFile(xlsx)
    aba = next((s for s in xl.sheet_names if sem_acento(s).upper().startswith('SOLICITA')), xl.sheet_names[0])
    df = pd.read_excel(xlsx, sheet_name=aba, dtype=str)
    C = {k: col(df, n) for k, n in {
        'dc': 'DataCriacao', 'reg': 'Regional', 'pri': 'Prioridade', 'ai': 'Ativo Inicial', 'af': 'Ativo final',
        'al': 'Código do Alimentador', 'inf': 'Informações complementares', 'dep': 'Departamento Solicitante',
        'polo': 'Polo', 'km': 'Qtd Km previsto', 'cls': 'Qual a classificação do Trecho', 'ctr': 'Contratada',
        'cri': 'Criado', 'os': 'Num_OS', 'por': 'Criado por'}.items()}
    # os nomes de quem criou (nunca publicados): saem também do texto livre, se aparecerem
    nomes = set()
    for v in df[C['por']].dropna():
        n = texto(v)
        if len(n) >= 5:
            nomes.add(n)
            partes = n.split()
            if len(partes) >= 2:
                nomes.add(partes[0] + ' ' + partes[-1])
    re_nomes = re.compile('|'.join(re.escape(n) for n in sorted(nomes, key=len, reverse=True)), re.I) if nomes else None

    out, cont = [], {'trecho': 0, 'pontos': 0, 'inicio': 0, 'fim': 0, 'sem': 0}
    for i, r in df.iterrows():
        al = texto(r[C['al']]).upper().replace(' ', '')
        ctr = sem_acento(texto(r[C['ctr']])).upper()
        ctr = 'SIM' if ctr == 'SIM' else 'NÃO' if ctr in ('NAO', 'NÃO') else texto(r[C['ctr']])
        info = texto(r[C['inf']])
        if re_nomes:
            info = re_nomes.sub('[nome removido]', info)
        info = limpa(info)
        if len(info) > 700:
            info = info[:700].rstrip() + '…'
        ci, cf = codigos(r[C['ai']]), codigos(r[C['af']])
        a, ca = resolve(ci, al)
        bs, cbs = [], []
        for c in cf:
            b, cb = resolve([c], al, a)
            if b and b not in bs:
                bs.append(b)
                cbs.append(cb)
        if not a and bs:                                   # (o inicial sem lugar: o mais perto do final)
            a, ca = resolve(ci, al, bs[0])
        trs, tm = [], 0.0
        tg = tracado_gis(al, a, bs, info, km(r[C['km']])) if a else None
        if tg:
            trs, tm = tg
        g = rede(al) if a and bs and not trs else None        # a rede antiga só se o GIS não ligou
        if g:
            na = no_perto(g, a)
            for b in bs:
                nb = no_perto(g, b)
                if na and nb:
                    pts, m = caminho(g, na, nb)
                    if pts and len(pts) > 1:
                        trs.append(polilinha(simplifica(pts)))
                        tm += m
        loc = 'trecho' if trs else 'pontos' if a and bs else 'inicio' if a else 'fim' if bs else 'sem'
        cont[loc] += 1
        o = {'i': int(i) + 1, 'd': data(r[C['dc']], r[C['cri']]), 'p': prioridade(r[C['pri']]), 'c': texto(r[C['cls']]).upper(),
             'km': km(r[C['km']]), 'dep': texto(r[C['dep']]), 'os': texto(r[C['os']]), 'ctr': ctr, 'al': al,
             'reg': texto(r[C['reg']]), 'polo': texto(r[C['polo']]), 'info': info,
             'ai': ' '.join(ci) or texto(r[C['ai']]), 'af': ' '.join(cf) or texto(r[C['af']]),
             'a': a, 'b': bs, 'loc': loc}
        if trs:
            o['t'] = trs
            o['tm'] = round(tm / 1000, 2)
        if ctr == 'NÃO':
            o['imp'] = 1
        out.append(o)
    doc = {
        'fonte': re.sub(r'^[0-9a-f]{8}-', '', os.path.basename(xlsx)) + ' · aba ' + aba,
        'gerado': datetime.now().strftime('%Y-%m-%d %H:%M'),
        'regra_improcedente': 'Contratada = NÃO (a planilha não tem coluna de procedência; inclui as de Num_OS "NÃO FAZER")',
        'privacidade': '"Criado por" não é publicado; nomes, telefones e CPF tirados das Informações complementares',
        'loc': cont, 'total': len(out), 'improcedentes': sum(1 for o in out if o.get('imp')),
        's': out,
    }
    os.makedirs(os.path.dirname(saida), exist_ok=True)
    with open(saida, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    print('ok', saida, os.path.getsize(saida), 'bytes', json.dumps({k: v for k, v in doc.items() if k != 's'}, ensure_ascii=False))


if __name__ == '__main__':
    main()
