# VERA por cidade: km de rede T1/T2/T3 no perimetro urbano x km desses ja mapeados pelo app VERA.
#
# Perimetro urbano : poligonos "Urbano" da camada urbano_rural (rede_gsa_complementares.gpkg, a mesma que a classificacao
#                    do ARGOS usa). Cada vao de MT (vaos_np/mt.npz + vaos.sqlite, de gis/gera_vaos_idx.py) entra na cidade
#                    cujo poligono urbano contem o ponto medio do vao. Comprimento (m) = o da base GIS; classe T1/T2/T3 = a
#                    do ARGOS (TIPO_TRECHO reclassificado, gis/classes_vao.json).
# Ja mapeado (VERA): repositorio do app (LGRSV/vera-vegetacao). Vao do perimetro urbano conta como mapeado quando o ponto medio
#                    dele fica a ate DIST_M do tracado de uma rota CONCLUIDA do VERA (exportacoes/painel.json diz quais; o
#                    tracado e cabos/<polo>/<alimentador>.json). Assim T1/T2 mapeados saem na mesma classificacao do ARGOS.
#                    O VERA mapeia so T1/T2 (rotas "urbano T1T2"): T3 mapeado = "sem dado".
# Cidades          : Araguaina, Palmas e Gurupi (pedido do Sandro) + as cidades que o VERA ja tem como rota.
#
# Uso: py -3 -X utf8 gis\gera_vera_cidades.py [pasta do vera-vegetacao]      (~1 min; so le)
# Saida: site/dados/vera/cidades.json
import collections
import datetime
import json
import math
import os
import re
import sqlite3
import sys
import unicodedata

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import classifica_regras as CR  # noqa: E402  (liga ARGOS_SEM_CLASSES antes de gis_lib)
import gis_lib as G  # noqa: E402

RAIZ = os.path.dirname(AQUI)
SAIDA = os.path.join(RAIZ, 'site', 'dados', 'vera', 'cidades.json')
VERA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.expanduser('~'), 'vera-vegetacao')
PEDIDAS = ['Araguaína', 'Palmas', 'Gurupi']
DIST_M = 40.0          # vao a ate 40 m do tracado do VERA = mapeado
PASSO_M = 10.0         # o tracado do VERA e picotado a cada 10 m para a busca
# rotas de julho sem tracado no rotas.json (mesma tabela de scripts/gera_painel.py do VERA)
LEGADO = {
    'Porto Nacional': ('CENTRO', ['AL01072001', 'AL02072001', 'AL03072001', 'AL04072001', 'AL05072001',
                                  'AL06072001', 'LD01072001', 'LD02072001', 'LD03072001']),
    'SE Paraíso I': ('CENTRO', ['AL01062013', 'AL02062013', 'AL03062013', 'AL04062013', 'AL05062013',
                                'LD01062013', 'LD02062013', 'LD03062013', 'LD04062013', 'LD05062013']),
    'Rota Paraíso SE 2': ('CENTRO', ['LD01004013', 'LD02004013']),
    'Rota Guaraí': ('NORTE', ['AL01037009', 'AL02037009', 'AL03037009', 'AL01038009', 'LD01038009',
                              'LD02038009', 'LD03038009', 'LD04038009']),
}


def chave(t):
    s = ''.join(c for c in unicodedata.normalize('NFD', str(t or '')) if unicodedata.category(c) != 'Mn').upper()
    return ' '.join(w for w in re.split(r'\W+', s) if w and w not in ('DE', 'DA', 'DO', 'DOS', 'DAS'))


def ler(p, padrao=None):
    try:
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return padrao


def vaos_urbanos():
    """Vaos de MT dentro de perimetro urbano: lista de (cidade_chave, classe 1-3, metros, lat, lon)."""
    base = G.pasta_gpkg()
    cc = sqlite3.connect('file:%s?mode=ro' % os.path.join(base, 'rede_gsa_complementares.gpkg').replace(os.sep, '/'), uri=True)
    URB = CR.Poligonos(cc, 'urbano_rural', 'Urbano')
    cc.close()
    d_argos = os.path.dirname(G.arquivo_indice())
    z = np.load(os.path.join(d_argos, 'vaos_np', 'mt.npz'))
    cls, p0, pn, xy, ids = z['cls'], z['p0'], z['pn'], z['xy'], z['id']
    n = len(cls)
    ini = np.concatenate([[0], np.cumsum(pn)])
    a, b = ini[p0[:-1]], ini[p0[1:]]
    k = (b - a).astype(np.int64)
    vao_do_pt = np.repeat(np.arange(n), k)
    lon = np.bincount(vao_do_pt, xy[:, 0], n) / np.maximum(k, 1)    # ponto medio = media dos vertices
    lat = np.bincount(vao_do_pt, xy[:, 1], n) / np.maximum(k, 1)
    sq = sqlite3.connect('file:%s?mode=ro' % os.path.join(d_argos, 'vaos.sqlite').replace(os.sep, '/'), uri=True)
    m = dict(sq.execute('select id, m from v where cam=0'))
    sq.close()
    tot = [0.0, 0.0, 0.0]
    saida, nomes = [], {}
    for i in range(n):
        c = int(cls[i])
        if c not in (1, 2, 3):
            continue
        mm = m.get(int(ids[i]), 0.0)
        tot[c - 1] += mm
        nome = URB.onde(lat[i], lon[i])
        if nome:
            saida.append((chave(nome), c, mm, float(lat[i]), float(lon[i])))
            nomes[chave(nome)] = nome
    return saida, [x / 1000.0 for x in tot]


def tracados_vera():
    """Pontos (picotados a cada PASSO_M) dos tracados das rotas concluidas do VERA + o resumo por cidade."""
    painel = ler(os.path.join(VERA, 'exportacoes', 'painel.json'), {})
    rj = (ler(os.path.join(VERA, 'rotas.json'), {}) or {}).get('rotas', [])
    cat = {r['nomeProjeto']: (r.get('polo', ''), list(r.get('alimentadores') or [])) for r in rj}
    for nome, v in LEGADO.items():
        cat.setdefault(nome, v)
    pts, cid = [], collections.OrderedDict()
    for r in painel.get('rotas', []):
        mun = r['municipio']
        d = cid.setdefault(mun, {'rotas': [], 'fila': [], 'km_tracado': 0.0, 'km_mapeado': 0.0})
        d['km_tracado'] += r.get('km') or 0.0
        d['km_mapeado'] += r.get('km_mapeado') or 0.0
        if r['status'] != 'concluida':
            d['fila'].append(r['nome'])
            continue
        d['rotas'].append(r['nome'])
        polo, cods = cat.get(r['nome'], ('', []))
        for c in cods:
            cab = ler(os.path.join(VERA, 'cabos', polo, c + '.json'), {}) or {}
            for cl in ('t1', 't2'):
                for seg in cab.get(cl) or []:
                    for i in range(len(seg) - 1):
                        lo1, la1, lo2, la2 = seg[i][0], seg[i][1], seg[i + 1][0], seg[i + 1][1]
                        dm = math.hypot((la1 - la2) * 111320, (lo1 - lo2) * 111320 * math.cos(math.radians(la1)))
                        n = max(1, int(dm / PASSO_M))
                        for j in range(n + 1):
                            t = j / n
                            pts.append((la1 + (la2 - la1) * t, lo1 + (lo2 - lo1) * t))
    return pts, cid, painel.get('gerado')


def main():
    vaos, tot_rede = vaos_urbanos()
    pts, cid, gerado_painel = tracados_vera()
    # grade de ~0.0006 grau (~65 m) com os pontos do tracado
    G_ = 0.0006
    grade = collections.defaultdict(list)
    for la, lo in pts:
        grade[(int(la // G_), int(lo // G_))].append((la, lo))

    def perto(la, lo):
        gi, gj = int(la // G_), int(lo // G_)
        cos = math.cos(math.radians(la))
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for a, b in grade.get((gi + di, gj + dj), ()):
                    if math.hypot((la - a) * 111320, (lo - b) * 111320 * cos) <= DIST_M:
                        return True
        return False

    urb = collections.defaultdict(lambda: [0.0, 0.0, 0.0])
    mapa = collections.defaultdict(lambda: [0.0, 0.0])
    cidades_vera = {chave(m) for m in cid}
    for ch, c, mm, la, lo in vaos:
        urb[ch][c - 1] += mm / 1000.0
        if c <= 2 and ch in cidades_vera and pts and perto(la, lo):
            mapa[ch][c - 1] += mm / 1000.0

    # 08/12 (pedido do João): ordem por população (IBGE, Censo 2022), da maior para a menor
    pop_doc = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'populacao_to_2022.json'), encoding='utf-8'))
    pop = {chave(k): v for k, v in pop_doc['populacao'].items()}
    nomes = list(PEDIDAS) + [m for m in cid if chave(m) not in {chave(p) for p in PEDIDAS}]
    nomes.sort(key=lambda n: (-pop.get(chave(n), 0), chave(n)))
    cidades = []
    for nome in nomes:
        ch = chave(nome)
        u = urb.get(ch)
        mp = mapa.get(ch, [0.0, 0.0])
        info = cid.get(nome, {'rotas': [], 'fila': [], 'km_tracado': 0.0, 'km_mapeado': 0.0})
        c = {'cidade': nome, 'pedida': nome in PEDIDAS, 'populacao': pop.get(ch),
             'urbano_km': {'T1': round(u[0], 2), 'T2': round(u[1], 2), 'T3': round(u[2], 2)} if u else None,
             'mapeado_km': {'T1': round(mp[0], 2), 'T2': round(mp[1], 2), 'T3': None},
             'pct': {t: (round(100.0 * mp[i] / u[i], 1) if u and u[i] > 0 else None) for i, t in enumerate(('T1', 'T2'))},
             'rotas_concluidas': info['rotas'], 'rotas_na_fila': info['fila'],
             'vera_tracado_km': round(info['km_tracado'], 2)}
        cidades.append(c)

    def soma(campo, t):
        return round(sum(x[campo][t] for x in cidades if x[campo] and x[campo][t] is not None), 2)
    total = {'urbano_km': {t: soma('urbano_km', t) for t in ('T1', 'T2', 'T3')},
             'mapeado_km': {'T1': soma('mapeado_km', 'T1'), 'T2': soma('mapeado_km', 'T2'), 'T3': None},
             'vera_tracado_km': round(sum(x['vera_tracado_km'] for x in cidades), 2)}
    for t in ('T1', 'T2'):
        total.setdefault('pct', {})[t] = round(100.0 * total['mapeado_km'][t] / total['urbano_km'][t], 1) if total['urbano_km'][t] else None
    sem_pol = [c['cidade'] for c in cidades if not c['urbano_km']]
    doc = {
        'gerado': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'),
        'fontes': {
            'urbano': 'ARGOS/GIS: polígonos Urbano da camada urbano_rural (rede_gsa_complementares.gpkg) x vãos de MT da base GIS '
                      '(rede_gsa_blocos.gpkg, via gis/gera_vaos_idx.py) com classe T1/T2/T3 do ARGOS (gis/classes_vao.json); o '
                      'vão conta na cidade cujo perímetro urbano contém o ponto médio dele.',
            'mapeado': 'App VERA (LGRSV/vera-vegetacao, exportacoes/painel.json de %s + cabos/): vão urbano T1/T2 do ARGOS a até '
                       '%d m do traçado de uma rota concluída do VERA.' % (gerado_painel or '?', DIST_M),
            'observacoes': [
                'O VERA hoje mapeia só T1 e T2 (as rotas são "urbano T1T2"): T3 mapeado = sem dado.',
                'Araguaína, Palmas e Gurupi ainda não têm rota no VERA: mapeado = 0.',
                'Rota em fila (Alvorada, Formoso do Araguaia) ainda não foi percorrida: mapeado = 0.',
                'vera_tracado_km é o tamanho do traçado T1+T2 da rota no app (inclui trechos fora do perímetro urbano).',
            ]},
        'cidades': cidades, 'total': total,
        'rede_mt_toda_km': {'T1': round(tot_rede[0], 1), 'T2': round(tot_rede[1], 1), 'T3': round(tot_rede[2], 1)},
        'sem_poligono_urbano': sem_pol,
    }
    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    with open(SAIDA, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    print(SAIDA, len(cidades), 'cidades; sem poligono urbano:', sem_pol)
    for c in cidades:
        print(c['cidade'], c['urbano_km'], c['mapeado_km'], c['pct'], c['vera_tracado_km'])
    print('TOTAL', total)


if __name__ == '__main__':
    main()
