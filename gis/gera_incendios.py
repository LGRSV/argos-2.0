# Ocorrências de incêndio da Energisa (as planilhas Incendios_x_Trechos_Argos_<ano>.xlsx, aba "Incêndios") para a camada
# Queimadas do satélite (site/assets/incendios.js): grava site/dados/redes/incendios.json com cada ocorrência, os campos do
# cartão e o ponto no mapa. Só LÊ as planilhas e o índice GIS (%LOCALAPPDATA%/ARGOS/indice_gis.sqlite).
#
# Posição (nada inventado):
#   1. o código do Trafo na base GIS (tabela k → e, cam 'tr')          loc = 'trafo'
#   2. sem trafo achado: a UC (tabela uc: o ponto dela; sem ponto, o trafo dela)   loc = 'uc'
#   3. sem nenhum: fica na lista sem ponto                              loc = ''
# A UC só serve para achar o ponto: não vai para o JSON (dado de cliente).
#
# Uso: py -3 gis\gera_incendios.py [planilha.xlsx ...] [--saida caminho.json]
#      (sem planilhas: Downloads\Incendios_x_Trechos_Argos_2025.xlsx e _2026.xlsx)
import datetime
import json
import os
import sqlite3
import sys

import openpyxl

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, '..', 'site', 'dados', 'redes', 'incendios.json')
DB = os.path.join(os.environ.get('LOCALAPPDATA', ''), 'ARGOS', 'indice_gis.sqlite')
DL = os.path.join(os.path.expanduser('~'), 'Downloads')
PADRAO = [os.path.join(DL, 'Incendios_x_Trechos_Argos_%d.xlsx' % a) for a in (2025, 2026)]

# coluna da planilha → campo do JSON
COLS = {
    'Nº Ocorrência': 'n', 'Data': 'data', 'Município (base)': 'mun', 'Tamanho': 'tam',
    'Clientes interrompidos': 'cli', 'Cabo rompido': 'cabo', 'UC': 'uc', 'Trafo': 'tr', 'Alimentador': 'al',
    'Trecho': 'trecho', 'Descrição dos danos': 'danos',
}


def txt(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def data_iso(v):
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime('%Y-%m-%d')
    s = txt(v)
    for f in ('%d/%m/%Y', '%Y-%m-%d', '%d/%m/%y'):
        try:
            return datetime.datetime.strptime(s[:10], f).strftime('%Y-%m-%d')
        except ValueError:
            pass
    return ''


def le_planilha(arq):
    wb = openpyxl.load_workbook(arq, read_only=True, data_only=True)
    ws = wb['Incêndios'] if 'Incêndios' in wb.sheetnames else wb.worksheets[0]
    linhas = ws.iter_rows(values_only=True)
    cab = [txt(c) for c in next(linhas)]
    idx = {COLS[c]: i for i, c in enumerate(cab) if c in COLS}
    falta = [c for c, k in COLS.items() if k not in idx]
    if falta:
        print('  aviso: colunas não achadas em %s: %s' % (os.path.basename(arq), ', '.join(falta)))
    out = []
    for r in linhas:
        if not r or all(v is None for v in r):
            continue
        o = {k: (r[i] if i < len(r) else None) for k, i in idx.items()}
        n = txt(o.get('n'))
        if not n:
            continue
        cli = o.get('cli')
        try:
            cli = int(cli) if cli not in (None, '') else None
        except (TypeError, ValueError):
            cli = None
        out.append({'n': n, 'data': data_iso(o.get('data')), 'mun': txt(o.get('mun')), 'tam': txt(o.get('tam')),
                    'cli': cli, 'cabo': txt(o.get('cabo')), 'uc': txt(o.get('uc')), 'tr': txt(o.get('tr')),
                    'al': txt(o.get('al')), 'trecho': txt(o.get('trecho')), 'danos': txt(o.get('danos'))})
    wb.close()
    return out


def localiza(db, o):
    tr = o['tr']
    if tr and tr != '0':
        q = db.execute("SELECT e.lat, e.lon, e.al FROM k JOIN e ON e.id = k.e WHERE k.k = ? AND e.cam = 'tr' "
                       "AND e.lat IS NOT NULL LIMIT 1", (tr,)).fetchone()
        if q:
            return q[0], q[1], 'trafo', q[2]
    uc = o['uc']
    if uc and uc.strip('0'):
        for c in dict.fromkeys((uc, uc.lstrip('0'))):
            u = db.execute('SELECT tr, e FROM uc WHERE cdc = ?', (c,)).fetchone()
            if not u:
                continue
            if u[1]:
                q = db.execute('SELECT lat, lon, al FROM e WHERE id = ? AND lat IS NOT NULL', (u[1],)).fetchone()
                if q:
                    return q[0], q[1], 'uc', q[2]
            if u[0]:
                q = db.execute("SELECT e.lat, e.lon, e.al FROM k JOIN e ON e.id = k.e WHERE k.k = ? AND e.cam = 'tr' "
                               "AND e.lat IS NOT NULL LIMIT 1", (u[0],)).fetchone()
                if q:
                    return q[0], q[1], 'uc', q[2]
    return None, None, '', ''


def main(argv):
    saida, arqs, i = SAIDA, [], 0
    while i < len(argv):
        if argv[i] == '--saida':
            saida = argv[i + 1]
            i += 2
            continue
        arqs.append(argv[i])
        i += 1
    arqs = arqs or PADRAO
    db = sqlite3.connect('file:%s?mode=ro' % DB.replace('\\', '/'), uri=True)
    vistos, ocs, fontes = set(), [], []
    for a in arqs:
        if not os.path.exists(a):
            print('não achei: %s' % a)
            continue
        lidas = le_planilha(a)
        fontes.append({'arquivo': os.path.basename(a), 'linhas': len(lidas)})
        for o in lidas:
            if o['n'] in vistos:
                continue
            vistos.add(o['n'])
            la, lo, loc, al_gis = localiza(db, o)
            uc = o.pop('uc')  # noqa: F841  (só para localizar)
            o['ano'] = int(o['data'][:4]) if o['data'] else None
            o['la'] = round(la, 6) if la is not None else None
            o['lo'] = round(lo, 6) if lo is not None else None
            o['loc'] = loc
            if not o['al'] and al_gis:
                o['al'] = al_gis
            ocs.append(o)
    ocs.sort(key=lambda o: (o['data'], o['n']))
    res = {}
    for o in ocs:
        r = res.setdefault(str(o['ano']), {'total': 0, 'trafo': 0, 'uc': 0, 'sem': 0})
        r['total'] += 1
        r[o['loc'] or 'sem'] += 1
    os.makedirs(os.path.dirname(os.path.abspath(saida)), exist_ok=True)
    tmp = saida + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump({'gerado': datetime.datetime.now().strftime('%Y-%m-%dT%H:%M'), 'fontes': fontes, 'resumo': res,
                   'ocorrencias': ocs}, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, saida)
    print('gravado: %s (%d ocorrências)' % (os.path.abspath(saida), len(ocs)))
    for a, r in sorted(res.items()):
        print('  %s: %d · pelo trafo %d · pela UC %d · sem localização %d' % (a, r['total'], r['trafo'], r['uc'], r['sem']))


if __name__ == '__main__':
    main(sys.argv[1:])
