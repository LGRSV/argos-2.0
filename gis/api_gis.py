# API da base GIS para a busca do mapa do ARGOS (servidor.py):
#   /api/gis/busca?q=…          sugestões enquanto digita (ID do GIS, código, nº do poste, UC, tombamento…)
#   /api/gis/item?id=…          o ativo com todos os campos da camada no QGIS (e, na UC, os dados do consumidor)
#   /api/gis/perto?lat=&lon=&r= os ativos em volta de um ponto (para plotar no mapa)
#   /api/gis/status             se o índice existe e de quando é
import csv
import math
import os
import re
import sqlite3
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gis_lib as G  # noqa: E402
try:                                                   # SS (solicitação de serviço): índice próprio, gis/robo_ss.py
    import api_ss as SS  # noqa: E402
except Exception:                                      # noqa: BLE001 (sem o módulo: a busca segue sem SS)
    SS = None


def _equipe(txt):
    """Equipe digitada antes do nº/ano, sem separadores e sem o "OS"/"SS" do começo."""
    if SS:
        return SS.equipe_de(txt)
    t = re.sub(r'^\s*(?:S\.?\s?S|O\.?\s?S)(?:\b|(?=\d))\.?', '', re.sub(r'\d{1,7}\s*/\s*\d{4}.*$', '', txt.upper()), flags=re.I)
    return re.sub(r'[^0-9A-Z]', '', t)


def _bate_equipe(txt, numero):
    """A equipe digitada é a do número (por segmentos: 'RD-AR' casa com 'ETO-RD-AR', 'OS' não casa com 'ETO-SE-AR')?"""
    if SS:
        return SS.bate_equipe(txt, numero)
    eq = _equipe(txt)
    return not eq or re.sub(r'[^0-9A-Z]', '', re.sub(r'\d{1,7}\s*/\s*\d{4}.*$', '', numero.upper())).endswith(eq)

IND = G.arquivo_indice()

# palavras que dizem o tipo (em qualquer lugar do texto): "poste 91557", "trafo 5701…", "uc 278848", "religador 12…"
TIPOS = [
    (('uc', 'unidade', 'consumidora', 'cliente', 'cdc', 'conta'), ('UC',)),
    (('poste', 'postes'), ('Poste',)),
    (('trafo', 'transformador', 'tr', 'et'), ('Transformador',)),
    (('religador', 'religadores', 'rl', 'rd'), ('Religador', 'Religador (NA)')),
    (('regulador', 'rt', 'rg'), ('Regulador de tensão',)),
    (('capacitor', 'banco', 'bc'), ('Banco de capacitor',)),
    (('fusivel', 'fusiveis', 'fu'), ('Chave fusível', 'Chave fusível (NA)', 'Chave fusível religadora', 'Chave fusível religadora (NA)')),
    (('chave', 'chaves', 'cf', 'faca', 'seccionadora'), ('Chave faca', 'Chave faca (NA)', 'Chave fusível', 'Chave fusível (NA)',
                                                         'Chave fusível religadora', 'Chave fusível religadora (NA)', 'Chave tripolar',
                                                         'Chave tripolar (NA)', 'Chave interruptora sob carga',
                                                         'Chave interruptora sob carga (NA)')),
    (('ip', 'iluminacao', 'luminaria', 'lampada'), ('Iluminação pública',)),
    (('torre', 'torres'), ('Torre',)),
    (('se', 'subestacao', 'subestacoes'), ('Subestação',)),
    (('pe', 'ponto', 'entrega'), ('Ponto de entrega',)),
    (('pararaio', 'pararaios', 'pr'), ('Para-raios',)),
]
HIST = {'Event Type', 'Timestamp', 'User', 'Event Description', 'Job Design Name'}
OCULTOS = {'fid', 'geom'}


def _sem_acento(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn').lower()


def _db():
    if not os.path.isfile(IND):
        return None
    return sqlite3.connect('file:%s?mode=ro' % IND.replace('\\', '/'), uri=True)


def status(_):
    db = _db()
    if not db:
        return 200, {'ok': False, 'msg': 'Índice da base GIS ainda não foi gerado (gis/gera_indice_gis.py).'}
    info = dict(db.execute('select k, v from info'))
    n = db.execute('select count(*) from e').fetchone()[0]
    return 200, {'ok': True, 'gerado': info.get('gerado'), 'base': info.get('base'), 'ativos': n}


def _linha(r, como, chave):
    i, cam, fid, tipo, rot, sub, al, lat, lon = r
    return {'id': i, 'cam': cam, 'tipo': tipo, 'rot': rot, 'sub': sub, 'al': al, 'lat': lat, 'lon': lon, 'como': como, 'chave': chave}


# ---------- OS (tabela os do índice, gis/gera_os_gis.py) ----------
_RX_OS_PRE = re.compile(r'^\s*o\.?\s?s\b\.?|^\s*os(?=\d)', re.I)
ABERTA = re.compile(r'CRIADA|DESPACHADA|PROGRAMADA|REPROGRAMAR|REPROGRAMADA', re.I)
_COMO_OS = {'id': 'pelo ID de instalação', 'codigo': 'pelo código do equipamento', 'abrangencia': 'pelo equipamento da abrangência',
            'sem': 'sem localização (só o cartão)'}
_SEL_OS = ('select os.num, os.metodo, os.dist, os.esquema, os.situacao, os.al, os.criada, e.id, e.cam, e.fid, e.tipo, e.rot, e.sub, e.al, '
           'coalesce(e.lat, os.lat), coalesce(e.lon, os.lon), os.local, os.fim, os.equipe, os.descr, os.estrutura, os.elemento, os.k '
           'from os left join e on e.id = os.e ')


def pede_os(txt):
    """O texto é de uma OS? → (chave 'n/aaaa' ou 'n/' para só o número, só_número, texto para a equipe) ou None.
    nnn/aaaa em qualquer lugar; nnn/aa com 3+ dígitos ou "OS" na frente; com "OS" na frente também "nnn aaaa", "nnn-aaaa" e "nnn"."""
    t = str(txt or '')
    m = re.search(r'(\d{1,7})\s*/\s*(\d{4})(?!\d)', t)
    if m:
        return '%d/%s' % (int(m.group(1)), m.group(2)), False, t
    pre = bool(_RX_OS_PRE.match(t))
    m = re.search(r'(\d{1,7})\s*/\s*(\d{2})(?!\d)', t)
    if m and (pre or len(m.group(1).lstrip('0')) >= 3):
        k = '%d/20%s' % (int(m.group(1)), m.group(2))
        return k, False, t[:m.start()] + k + t[m.end():]           # (o texto com o ano inteiro: a equipe digitada continua valendo)
    if pre:
        resto = _RX_OS_PRE.sub('', t)
        m = re.search(r'(\d{1,7})\s*[-\s]\s*(20\d{2})\s*$', resto)
        if m:
            k = '%d/%s' % (int(m.group(1)), m.group(2))
            return k, False, resto[:m.start()] + ' ' + k
        m = re.search(r'(\d{1,7})\s*$', resto)
        if m and int(m.group(1)):
            return '%d/' % int(m.group(1)), True, ''
    return None


def _data_br(s):
    m = re.match(r'(\d{4})-(\d{2})-(\d{2})', str(s or ''))
    return '%s/%s/%s' % (m.group(3), m.group(2), m.group(1)) if m else (s or '')


_OSFX = {'mt': None, 'd': {}}


def _osfaixa():
    """Nº da OS de limpeza de faixa -> método do trecho (site/dados/redes/osfaixa.json, gis/gera_os_faixa.py), só as que têm
    o trecho desenhado; relido quando o arquivo muda. A busca usa para não chamar de "sem localização" uma OS de faixa."""
    arq = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site', 'dados', 'redes', 'osfaixa.json')
    try:
        mt = os.path.getmtime(arq)
        if mt != _OSFX['mt']:
            import json
            with open(arq, encoding='utf-8') as f:
                j = json.load(f)
            _OSFX['d'] = {o['n']: (o.get('met') or 'trecho da faixa') for o in j.get('os', []) if o.get('g') is not None}
            _OSFX['mt'] = mt
    except (OSError, ValueError, KeyError):
        pass
    return _OSFX['d']


def _item_os(r):
    (num, metodo, dist, esq, sit, al_os, criada, eid, cam, _fid, etipo, erot, _esub, eal, lat, lon, local, fim, equipe, descr,
     estrutura, elemento, kos) = r
    como = _COMO_OS.get(metodo) or ('pela coordenada (~%s m)' % (int(dist) if dist is not None else '?') if metodo == 'coord' else
                                    'área aproximada (%s)' % (local or 'alimentador/município') if metodo == 'area' else metodo or '')
    aberta = bool(ABERTA.search(sit or ''))
    sub = ' · '.join(x for x in (esq, sit, _data_br(criada)) if x)
    return {'id': eid, 'cam': cam, 'tipo': 'OS', 'rot': num, 'sub': sub, 'al': al_os or eal or '', 'lat': lat, 'lon': lon, 'como': 'exato',
            'chave': kos,
            'os': {'num': num, 'ligacao': como, 'metodo': metodo, 'ativo': ('%s %s' % (etipo, erot)) if etipo else '',
                   'ativo_tipo': etipo or '', 'ativo_rot': erot or '', 'esquema': esq or '',
                   'situacao': sit or '', 'aberta': aberta, 'criada': criada or '', 'fim': fim or '', 'equipe': equipe or '',
                   'descr': (descr or '').strip(), 'local': local or '', 'estrutura': estrutura or '', 'elemento': elemento or '',
                   'aprox': metodo == 'area', 'sem_local': lat is None, 'faixa': _osfaixa().get(num, '')}}


def busca_os(db, txt, kos, so_num, lim):
    """As OS do número (equipe digitada primeiro, depois as abertas, depois a mais recente)."""
    try:
        if so_num:
            rows = db.execute(_SEL_OS + 'where os.k > ? and os.k < ? limit 400', (kos, kos + '~')).fetchall()
        else:
            rows = db.execute(_SEL_OS + 'where os.k = ? limit 400', (kos,)).fetchall()
    except sqlite3.Error:
        return []
    equipe = _equipe(txt) if txt else ''
    if equipe:
        so = [r for r in rows if _bate_equipe(txt, r[0])]
        rows = so or rows
    # abertas primeiro; dentro de cada grupo, a mais recente (sort estável: data decrescente e depois aberta/fechada)
    rows.sort(key=lambda r: r[6] or '', reverse=True)
    rows.sort(key=lambda r: not bool(ABERTA.search(r[4] or '')))
    return [_item_os(r) for r in rows[:lim]]


def _sem_acento_up(s):
    return ''.join(c for c in unicodedata.normalize('NFD', str(s or '').upper()) if unicodedata.category(c) != 'Mn').strip()


def _casco(pts):
    """Envoltória convexa (cadeia monótona) de [(lat, lon)]."""
    p = sorted(set(pts))
    if len(p) < 3:
        return p

    def cruz(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, hi = [], []
    for q in p:
        while len(lo) >= 2 and cruz(lo[-2], lo[-1], q) <= 0:
            lo.pop()
        lo.append(q)
    for q in reversed(p):
        while len(hi) >= 2 and cruz(hi[-2], hi[-1], q) <= 0:
            hi.pop()
        hi.append(q)
    return lo[:-1] + hi[:-1]


def os_area(qs):
    """/api/gis/os_area?n=<nº da OS>: a área aproximada de uma OS ligada por área (os trafos do alimentador no município,
    do município ou do alimentador, a mesma regra do gera_os_gis.py) como polígono, em vez de um ponto falso."""
    n = re.sub(r'\s+', ' ', ((qs.get('n') or [''])[0]).strip().upper())
    db = _db()
    if not db or not n:
        return 200, {'ok': False}
    r = db.execute('select num, al, local, lat, lon, metodo from os where num = ? limit 1', (n,)).fetchone()
    if not r:
        return 404, {'ok': False, 'msg': 'OS não encontrada'}
    num, al, local, lat, lon, metodo = r
    loc = ''
    if local and ' em ' in local and local.split(' em ', 1)[0] == al:
        modo, loc = 'al+loc', local.split(' em ', 1)[1]
    elif local and local.lower().startswith('alimentador '):
        modo = 'al'
    else:
        modo, loc = 'loc', local or ''
    locn = _sem_acento_up(loc)
    if modo == 'al+loc':
        rows = db.execute("select lat, lon, sub from e where cam = 'tr' and al = ?", (al,)).fetchall()
        pts = [(a, b) for a, b, s in rows if _sem_acento_up(str(s or '').rsplit('·', 1)[-1]) == locn]
    elif modo == 'al':
        pts = [(a, b) for a, b in db.execute("select lat, lon from e where cam = 'tr' and al = ?", (al,))]
    else:
        pts = [(a, b) for a, b, s in db.execute("select lat, lon, sub from e where cam = 'tr' and sub like ?", ('%' + locn,))
               if _sem_acento_up(str(s or '').rsplit('·', 1)[-1]) == locn] if locn else []
    pts = [p for p in pts if p[0] is not None and p[1] is not None]
    if not pts and lat is not None:
        pts = [(lat, lon)]
    if not pts:
        return 200, {'ok': False, 'msg': 'sem área'}
    hull = _casco(pts)
    las, los = [p[0] for p in pts], [p[1] for p in pts]
    return 200, {'ok': True, 'num': num, 'metodo': metodo, 'modo': modo, 'local': local, 'al': al, 'n': len(pts),
                 'centro': [lat, lon], 'bbox': [min(las), min(los), max(las), max(los)], 'casco': [[round(a, 6), round(b, 6)] for a, b in hull]}


def busca(qs):
    txt = (qs.get('q') or [''])[0].strip()
    try:
        lim = max(1, min(int(float((qs.get('n') or ['25'])[0] or 25)), 200))
    except (ValueError, OverflowError):
        lim = 25
    txt = unicodedata.normalize('NFKC', txt)[:200]      # (dígitos "largos" １２３ viram 123; texto enorme é cortado)
    db = _db()
    if not db:
        return 200, {'ok': False, 'itens': [], 'msg': 'Índice da base GIS não gerado.'}
    # palavras de tipo saem do texto e viram filtro; "UC123" (junto) também
    pal = re.findall(r'[a-z0-9]+', _sem_acento(txt))
    filtro = set()
    resto = []
    for p in pal:
        m = re.fullmatch(r'(uc|cdc)(\d{3,})', p)
        if m:
            filtro.update(('UC', 'Ponto de entrega'))
            resto.append(m.group(2))
            continue
        hit = [t for ws, t in TIPOS if p in ws]
        if hit and (len(pal) > 1 or not p.isdigit()):
            for t in hit:
                filtro.update(t)
            if 'UC' in filtro:
                filtro.add('Ponto de entrega')
        else:
            resto.append(p)
    # SS (número/ano, "SS" e a equipe opcionais): índice de SS (gis/robo_ss.py, api_ss.py); "SS …" no começo = só SS
    ss_itens, so_ss = [], False
    if SS:
        try:
            ss_itens, so_ss = SS.busca(txt, lim)
        except Exception:                              # noqa: BLE001 (índice de SS sendo refeito: segue sem)
            ss_itens = []
    # OS (número/ano, com ou sem a equipe na frente): o ativo ligado a ela (gera_os_gis.py). Reconhece também "OS 542/22"
    # (ano com 2 dígitos), "OS 542 2022" / "OS 542-2022" e "OS 542" (só o número: as OS de todos os anos, a mais nova antes)
    if so_ss:
        return 200, {'ok': True, 'q': txt, 'chave': SS.chave_ss(txt, ano2=True), 'filtro': ['SS'], 'itens': ss_itens}
    pos = pede_os(txt)
    if pos:
        kos, so_num, teq = pos
        itens = busca_os(db, teq, kos, so_num, lim)
        equipe = _equipe(teq) if teq else ''
        if so_num:                                    # "OS 542": as OS desse número (sem SS; o ano diz qual)
            return 200, {'ok': True, 'q': txt, 'chave': kos, 'filtro': ['OS'], 'itens': itens}
        if ss_itens:                                   # mesmo número/ano: as OS e depois as SS (a equipe digitada já filtrou as duas)
            eq_ss = [s for s in ss_itens if equipe and _bate_equipe(teq, s['ss']['n'])]
            os_eq = equipe and any(_bate_equipe(teq, it['rot']) for it in itens)
            if eq_ss and not os_eq:
                itens = eq_ss                          # número completo de uma SS (equipe + nº/ano) que não é de OS: só ela
            elif os_eq and not eq_ss:
                pass                                   # número completo de uma OS: as SS de outras equipes não interessam
            else:
                itens = itens[:max(lim - len(ss_itens), lim // 2)] + ss_itens
            itens = itens[:lim]
        if itens:
            return 200, {'ok': True, 'q': txt, 'chave': kos, 'filtro': sorted({'SS' if it.get('ss') else 'OS' for it in itens}), 'itens': itens}
        if pos and re.match(r'^\s*o\.?\s?s\b|^\s*os(?=\d)', txt, re.I):   # "OS …" que não existe: não cai nos ativos
            return 200, {'ok': True, 'q': txt, 'chave': kos, 'filtro': ['OS'], 'itens': []}
    k = G.chave(''.join(resto))
    if not k:
        return 200, {'ok': True, 'itens': [], 'q': txt}
    tf = ''
    args_tf = []
    if filtro:
        tf = ' and e.tipo in (%s)' % ','.join('?' * len(filtro))
        args_tf = sorted(filtro)
    sel = 'select e.id, e.cam, e.fid, e.tipo, e.rot, e.sub, e.al, e.lat, e.lon, k.k from k join e on e.id = k.e where '
    vistos, itens = set(), []

    def poe(rows, como):
        for r in rows:
            if r[0] in vistos or len(itens) >= lim:
                continue
            vistos.add(r[0])
            itens.append(_linha(r[:9], como, r[9]))

    # (sem "order by": o índice já entrega em ordem de chave — "570" antes de "5700…" — e para no limite; ordenar a faixa
    #  inteira de um prefixo de 2 dígitos levava segundos). Metade das vagas fica para "termina com" (só o fim do número).
    poe(db.execute(sel + 'k.k = ?' + tf + ' limit ?', [k] + args_tf + [lim]), 'exato')
    vagas_ini = lim if len(re.sub(r'[^0-9A-Z]', '', ''.join(resto).upper())) < 4 else max(lim // 2, lim - len(itens) - lim // 2)
    if len(k) >= 2 and len(itens) < lim:
        antes = len(itens)
        poe(db.execute(sel + 'k.k > ? and k.k < ?' + tf + ' limit ?', [k, k + '['] + args_tf + [vagas_ini * 3]), 'começa')
        del itens[antes + vagas_ini:]
    kraw = re.sub(r'[^0-9A-Z]', '', ''.join(resto).upper())   # "termina com" usa os zeros digitados (0052 = termina em 0052)
    if len(kraw) >= 4 and len(itens) < lim:
        r = kraw[::-1]
        poe(db.execute(sel + 'k.r > ? and k.r < ?' + tf + ' limit ?', [r, r + '['] + args_tf + [lim * 3]), 'termina')
    # texto com letras (nome de subestação, localidade): contém no rótulo, só nas camadas pequenas
    if len(itens) < lim and re.search(r'[A-Z]{3}', k):
        like = '%' + ' '.join(resto).upper() + '%'
        for r in db.execute("select id, cam, fid, tipo, rot, sub, al, lat, lon from e where cam in ('se','rg','bc','re','to') and upper(rot || ' ' || sub) like ? limit ?", (like, lim)):
            if r[0] not in vistos and len(itens) < lim:
                vistos.add(r[0])
                itens.append(_linha(r, 'nome', ''))
    # mais de um do mesmo código (ex.: UC e o ponto de entrega dela): UC primeiro
    ordem = {'exato': 0, 'começa': 1, 'nome': 2, 'termina': 3}
    itens.sort(key=lambda x: (ordem[x['como']], x['tipo'] != 'UC', len(x['chave'] or '')))
    return 200, {'ok': True, 'q': txt, 'chave': k, 'filtro': sorted(filtro), 'itens': itens}


def _registro(arq, tab, fid):
    base = G.pasta_gpkg()
    con = sqlite3.connect('file:%s?mode=ro' % os.path.join(base, arq).replace('\\', '/'), uri=True)
    con.row_factory = sqlite3.Row
    r = con.execute('select * from "%s" where fid = ?' % tab, (fid,)).fetchone()
    con.close()
    return dict(r) if r else None


def _campos(d):
    attrs, hist = [], []
    for c, v in d.items():
        if c in OCULTOS or v is None or (isinstance(v, str) and not v.strip()):
            continue
        v = str(v).replace('\r', '')
        (hist if c in HIST else attrs).append([c, v.replace('¬ ', ' | ').replace('¬', ',') if c in HIST else v])
    return attrs, hist


def item(qs):
    try:
        i = int((qs.get('id') or ['0'])[0])
        if not 0 < i < 2 ** 62:
            raise ValueError
    except (ValueError, OverflowError):
        return 400, {'ok': False}
    db = _db()
    if not db:
        return 200, {'ok': False}
    r = db.execute('select id, cam, fid, tipo, rot, sub, al, lat, lon from e where id = ?', (i,)).fetchone()
    if not r:
        return 404, {'ok': False}
    out = _linha(r, '', '')
    out['ok'] = True
    out['grupos'] = []
    if r[1] == 'uc':
        info = dict(db.execute('select k, v from info'))
        csvp = info.get('csv')
        if csvp and os.path.isfile(csvp):
            with open(csvp, 'rb') as f:
                cab = next(csv.reader([f.readline().decode('utf-8-sig')], delimiter=';'))
                f.seek(r[2])
                v = next(csv.reader([f.readline().decode('utf-8', 'replace')], delimiter=';'))
            d = dict(zip(cab, v))
            out['grupos'].append({'t': 'Consumidor (00_eo_consumidor.csv)', 'c': [[c, d[c]] for c in G.UC_CAMPOS if d.get(c, '').strip()]})
            pe = G.chave(d.get('Id Ponto Entrega'))
            if pe:
                p = db.execute("select e.fid from k join e on e.id = k.e where k.k = ? and e.cam = 'pe' limit 1", (pe,)).fetchone()
                if p:
                    reg = _registro('rede_gsa_blocos.gpkg', 'pontos_entrega', p[0])
                    if reg:
                        a, h = _campos(reg)
                        out['grupos'].append({'t': 'Ponto de entrega (QGIS · pontos_entrega)', 'c': a})
            tr = (d.get('Cod Transformador') or '').strip()
            if tr:
                t = db.execute("select e.id, e.lat, e.lon from k join e on e.id = k.e where k.k = ? and e.cam = 'tr' limit 1", (G.chave(tr),)).fetchone()
                if t:
                    out['trafo'] = {'id': t[0], 'cod': tr, 'lat': t[1], 'lon': t[2]}
        return 200, out
    cam = G.CAM.get(r[1])
    reg = _registro(cam[1], cam[2], r[2]) if cam else None
    if reg:
        a, h = _campos(reg)
        out['grupos'].append({'t': 'Atributos (QGIS · %s)' % cam[2], 'c': a})
        if h:
            out['grupos'].append({'t': 'Histórico de edição', 'c': h, 'fechado': True})
    try:                                               # OS ligadas a este ativo (gera_os_gis.py)
        oss = db.execute('select num, metodo, dist, esquema, situacao, criada, fim, equipe from os where e = ? '
                         'order by criada desc limit 40', (i,)).fetchall()
        if oss:
            out['os'] = [{'num': o[0], 'ligacao': o[1], 'dist': o[2], 'esquema': o[3], 'situacao': o[4], 'criada': o[5], 'fim': o[6],
                          'equipe': o[7]} for o in oss]
            out['os_total'] = db.execute('select count(*) from os where e = ?', (i,)).fetchone()[0]
    except sqlite3.Error:
        pass
    if r[1] == 'tr':
        try:
            n = db.execute('select count(*) from uc where tr = ?', (r[4],)).fetchone()[0]
            out['ucs'] = n
        except sqlite3.Error:
            pass
    return 200, out


def perto(qs):
    if 'bbox' in qs:                                   # retângulo da tela: s,w,n,e (índice espacial; amostra por tipo)
        return perto_caixa(qs)
    try:
        lat, lon = float(qs['lat'][0]), float(qs['lon'][0])
        raio = min(float((qs.get('r') or ['80'])[0]), 400)
        if not all(map(math.isfinite, (lat, lon, raio))) or abs(lat) > 90 or abs(lon) > 180 or raio <= 0:
            raise ValueError
    except (KeyError, ValueError, OverflowError):
        return 400, {'ok': False}
    db = _db()
    if not db:
        return 200, {'ok': False, 'itens': []}
    dl = raio / 111320.0
    dn = dl / max(math.cos(math.radians(lat)), 0.2)
    rows = db.execute("select id, cam, fid, tipo, rot, sub, al, lat, lon from e where lat between ? and ? and lon between ? and ? and cam <> 'uc' limit 1500",
                      (lat - dl, lat + dl, lon - dn, lon + dn)).fetchall()
    return 200, {'ok': True, 'itens': [_linha(r, '', '') for r in rows]}


# ordem de importância no mapa: equipamentos primeiro; postes, IP e pontos de entrega por último (são a maioria)
_IMP = "case e.cam when 'se' then 0 when 'rg' then 1 when 'bc' then 1 when 'is' then 2 when 'tr' then 3 when 're' then 3 when 'cv' then 3 "        "when 'to' then 4 when 'pr' then 5 when 'ec' then 5 when 'po' then 6 when 'ip' then 7 else 8 end"


def perto_caixa(qs):
    try:
        s, w, n, e = (float(x) for x in qs['bbox'][0].split(','))
        lim = max(100, min(int(float((qs.get('n') or ['4000'])[0])), 6000))
        if not all(map(math.isfinite, (s, w, n, e))) or n <= s or e <= w or (n - s) * (e - w) > 0.05:
            raise ValueError
    except (KeyError, ValueError, OverflowError):
        return 400, {'ok': False}
    db = _db()
    if not db:
        return 200, {'ok': False, 'itens': []}
    tem_rt = db.execute("select 1 from sqlite_master where name = 'rt'").fetchone()
    so_equip = (qs.get('so') or [''])[0] == 'equip'
    filtro = " and e.cam not in ('po','ip','pe','pr','ec')" if so_equip else " and e.cam <> 'pe'"
    tem_eq = db.execute("select 1 from sqlite_master where name = 'rt_eq'").fetchone()
    sel = 'select e.id, e.cam, e.fid, e.tipo, e.rot, e.sub, e.al, e.lat, e.lon from %s r join e on e.id = r.id ' \
          'where r.la0 >= ? and r.la1 <= ? and r.lo0 >= ? and r.lo1 <= ?'
    if tem_eq:
        rows = db.execute(sel % 'rt_eq' + ' limit ?', (s, n, w, e, lim)).fetchall()
        if not so_equip and len(rows) < lim:
            rows += db.execute(sel % 'rt' + " and e.cam in ('po','ip','pr','ec') limit ?", (s, n, w, e, lim - len(rows))).fetchall()
    elif tem_rt:
        rows = db.execute('select e.id, e.cam, e.fid, e.tipo, e.rot, e.sub, e.al, e.lat, e.lon from rt join e on e.id = rt.id '
                          'where rt.la0 >= ? and rt.la1 <= ? and rt.lo0 >= ? and rt.lo1 <= ?' + filtro + ' order by ' + _IMP + ' limit ?',
                          (s, n, w, e, lim)).fetchall()
    else:
        rows = db.execute("select id, cam, fid, tipo, rot, sub, al, lat, lon from e where lat between ? and ? and lon between ? and ? "
                          "and cam <> 'uc' limit ?", (s, n, w, e, lim)).fetchall()
    total = None
    if tem_rt and len(rows) >= lim and not so_equip:
        total = db.execute('select count(*) from rt where la0 >= ? and la1 <= ? and lo0 >= ? and lo1 <= ?', (s, n, w, e)).fetchone()[0]
    return 200, {'ok': True, 'itens': [_linha(r, '', '') for r in rows], 'total': total or len(rows)}


# ---------- busca de vários ativos de uma vez (/api/gis/lote) ----------
# Pedido do usuário: "uma opção mais inteligente caso eu queira buscar mais de um ativo no mapa". O texto colado (coluna do
# Excel, vírgula, ponto e vírgula, espaço ou quebra de linha; IDs do GIS, postes, UCs, códigos, OS e SS misturados) é
# separado aqui e cada código é resolvido no índice de uma vez só (POST do servidor.py ou GET ?q=…).
LOTE_MAX = 500
_RX_LOTE_OSSS = re.compile(r'(?:\b(?:O\.?\s?S|S\.?\s?S)\b\.?\s*)?(?:[A-Z]{2,6}(?:-[A-Z0-9]{1,6}){1,3}\s*)?\d{1,7}\s*/\s*\d{2,4}(?!\d)', re.I)
_RX_LOTE_PRE = re.compile(r'\b(?:O\.?\s?S|S\.?\s?S)\b\.?\s*\d{1,7}(?:\s*[-\s]\s*20\d{2})?(?!\d)', re.I)   # "OS 542", "OS 542 2022"
_RX_LOTE_UC = re.compile(r'\b(?:U\.?\s?C|CDC)\b\.?\s*[:#nº°]?\s*\d[\d.\-]*', re.I)
_PAL_TIPO = {w for ws, _t in TIPOS for w in ws} - {'conta', 'ponto', 'banco', 'cliente', 'unidade', 'consumidora'}


def separa_lote(texto):
    """Texto colado → lista de códigos (na ordem, sem repetidos). Palavra de tipo ("poste 123") fica junto do código."""
    t = unicodedata.normalize('NFKC', str(texto or ''))[:200000]
    out, vistos, ignorados = [], set(), 0
    for parte in re.split(r'[\r\n\t;,|]+', t):
        parte = parte.strip()
        if not parte:
            continue
        achados = []
        for rx in (_RX_LOTE_OSSS, _RX_LOTE_PRE, _RX_LOTE_UC):
            def guarda(m):
                achados.append((m.start(), re.sub(r'\s+', ' ', m.group(0).strip())))
                return ' ' * len(m.group(0))
            parte = rx.sub(guarda, parte)
        pal = [(m.start(), m.group(0).strip('.:()[]"\'')) for m in re.finditer(r'\S+', parte)]
        i = 0
        while i < len(pal):
            ini, p = pal[i]
            if _sem_acento(p) in _PAL_TIPO and i + 1 < len(pal) and re.search(r'\d', pal[i + 1][1]):
                achados.append((ini, p + ' ' + pal[i + 1][1]))
                i += 2
                continue
            if re.search(r'\d', p) and len(re.sub(r'[^0-9A-Za-z]', '', p)) >= 2:
                achados.append((ini, p))
            elif p:
                ignorados += 1
            i += 1
        for _pos, a in sorted(achados, key=lambda x: x[0]):
            k = a.upper()
            if k not in vistos:
                vistos.add(k)
                out.append(a)
    return out, ignorados


def _resolve_codigo(db, q):
    """Um código do lote → (situação 'ok'|'amb'|'nao', candidatos)."""
    if SS and SS.pede_ss(q):
        try:
            its, _so = SS.busca(q, 10)
        except Exception:                              # noqa: BLE001
            its = []
        eq = _equipe(q)
        if eq:
            its = [s for s in its if _bate_equipe(q, s['ss']['n'])] or its
        return ('ok' if len(its) == 1 else 'amb' if its else 'nao'), its
    pos = pede_os(q)
    if pos:
        kos, so_num, teq = pos
        its = busca_os(db, teq, kos, so_num, 10)
        eq = _equipe(teq) if teq else ''
        if eq:
            exatas = [i for i in its if _bate_equipe(teq, i['rot'])]
            if exatas:
                its = exatas
        if not its and not so_num and SS:              # nº/ano que não é de OS: pode ser SS
            try:
                its, _so = SS.busca(q, 10)
            except Exception:                          # noqa: BLE001
                its = []
        return ('ok' if len(its) == 1 else 'amb' if its else 'nao'), its
    pal = re.findall(r'[a-z0-9]+', _sem_acento(q))
    filtro, resto = set(), []
    for p in pal:
        m = re.fullmatch(r'(uc|cdc)(\d{3,})', p)
        if m:
            filtro.add('UC')
            resto.append(m.group(2))
            continue
        hit = [t for ws, t in TIPOS if p in ws]
        if hit and len(pal) > 1 and not p.isdigit():
            for t in hit:
                filtro.update(t)
        else:
            resto.append(p)
    k = G.chave(''.join(resto))
    if not k:
        return 'nao', []
    tf, args = '', []
    if filtro:
        tf = ' and e.tipo in (%s)' % ','.join('?' * len(filtro))
        args = sorted(filtro)
    rows = db.execute('select e.id, e.cam, e.fid, e.tipo, e.rot, e.sub, e.al, e.lat, e.lon, k.k from k join e on e.id = k.e where k.k = ?' + tf +
                      ' limit 30', [k] + args).fetchall()
    vistos, its = set(), []
    for r in rows:
        if r[0] not in vistos:
            vistos.add(r[0])
            its.append(_linha(r[:9], 'exato', r[9]))
    if any(i['tipo'] == 'UC' for i in its):            # UC e o ponto de entrega dela: a UC
        its = [i for i in its if i['tipo'] != 'Ponto de entrega']
    # mesmo código em mais de um ativo: equipamento antes de poste/IP; o que tem rótulo igual ao digitado antes
    peso = {'se': 0, 'rg': 1, 'bc': 1, 'is': 2, 'tr': 3, 're': 3, 'cv': 3, 'uc': 4, 'to': 5, 'pr': 6, 'ec': 6, 'po': 7, 'ip': 8, 'pe': 9}
    its.sort(key=lambda i: (G.chave(i['rot']) != k, peso.get(i['cam'], 9)))
    if len(its) > 1 and G.chave(its[0]['rot']) == k and G.chave(its[1]['rot']) != k:
        return 'ok', its                               # (o 1º é o código exato; os outros acharam pela chave secundária)
    return ('ok' if len(its) == 1 else 'amb' if its else 'nao'), its


def lote(qs):
    import time
    t0 = time.time()
    texto = '\n'.join(qs.get('q') or [])
    cods, ignorados = separa_lote(texto)
    cortados = max(0, len(cods) - LOTE_MAX)
    cods = cods[:LOTE_MAX]
    db = _db()
    if not db:
        return 200, {'ok': False, 'itens': [], 'msg': 'Índice da base GIS não gerado.'}
    out = []
    for q in cods:
        try:
            sit, its = _resolve_codigo(db, q)
        except sqlite3.Error as e:
            sit, its = 'nao', []
            out.append({'q': q, 'sit': 'nao', 'msg': str(e)})
            continue
        out.append({'q': q, 'sit': sit, 'item': its[0] if its else None, 'cands': its[:10] if sit == 'amb' else [], 'n': len(its)})
    db.close()
    # código ambíguo (ex.: o mesmo número é poste e UC): se a lista é quase toda de um tipo (≥ 60% dos achados, 3 ou mais),
    # fica o candidato desse tipo (os outros continuam na lista para trocar)
    tipos = {}
    for o in out:
        if o['sit'] == 'ok' and o.get('item'):
            tipos[o['item']['tipo']] = tipos.get(o['item']['tipo'], 0) + 1
    if tipos:
        dom, nd = max(tipos.items(), key=lambda x: x[1])
        if nd >= 3 and nd >= 0.6 * sum(tipos.values()):
            for o in out:
                if o['sit'] == 'amb':
                    c = [x for x in o['cands'] if x['tipo'] == dom]
                    if len(c) == 1:
                        o['sit'], o['item'], o['auto'] = 'ok', c[0], 'pelo tipo da maioria da lista (%s)' % dom
    cont = {s: sum(1 for o in out if o['sit'] == s) for s in ('ok', 'amb', 'nao')}
    return 200, {'ok': True, 'itens': out, 'cont': cont, 'ignorados': ignorados, 'cortados': cortados,
                 'ms': int((time.time() - t0) * 1000)}


ROTAS = {'busca': busca, 'item': item, 'perto': perto, 'status': status, 'os_area': os_area, 'lote': lote}
if SS:                                                 # /api/gis/ss?n=… (dados da SS) · ?e=… (SS do ativo) · /api/gis/ss_status
    ROTAS.update({'ss': SS.rota_ss, 'ss_status': SS.status})


def trata(caminho, qs):
    nome = caminho.rstrip('/').rsplit('/', 1)[-1]
    f = ROTAS.get(nome)
    if not f:
        return 404, {'ok': False, 'msg': 'rota desconhecida'}
    try:
        return f(qs)
    except Exception as e:                       # noqa: BLE001 (a página mostra o erro em vez de travar)
        return 500, {'ok': False, 'msg': '%s: %s' % (type(e).__name__, e)}


# grupos por poste, grupo de um ativo e histórico (OS + SS) dos ativos (gis/api_grupos.py: busca-gis.js, símbolos oficiais)
#   /api/gis/grupos?bbox=s,w,n,e[&so=equip] · /api/gis/grupo?id=… · /api/gis/historico?ids=1,2,3
try:
    import api_grupos as _GR  # noqa: E402
    ROTAS.update(_GR.ROTAS)
except Exception:                                      # noqa: BLE001 (sem o módulo: o mapa usa /perto como antes)
    _GR = None
