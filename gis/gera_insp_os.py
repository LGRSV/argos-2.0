"""OS de inspeção por alimentador (pedido do dono, 04/12/2026: "na visão Inspeção preciso ver o número da OS de inspeção").

Lê o OS_STATUS (gis/os_status.txt, a mais nova; só as colunas usadas, um arquivo por vez) e grava, por alimentador,
site/dados/inspos/<AL>.json com as OS das equipes de inspeção (04/12: o código da equipe com IN no meio, ETO-INAR01...,
qualquer esquema, sem as de subestação " - SE"), criadas ou executadas de 2022 em diante, sem as canceladas:

    {"al", "gerado", "fonte", "tipos": ["VISUAL - MT", "DETALHADA - RD", ...],
     "os": [[número "EQUIPE 000000/AAAA", tipo (índice em tipos), criada AAAA-MM-DD, executada AAAA-MM-DD ou "",
             situação (e executada, c criada, p programada, d despachada, r a reprogramar/reprogramada),
             ELEMENTO (o código do ativo da OS: chave, religador, trafo)], ...]}

e site/dados/inspos/indice.json ({al: [OS, executadas, abertas]}). Sem a descrição livre da OS nem nomes de pessoas.
O mapa (mapa-sat-to.js, alimentador-no-mapa.js) cruza pelo número com as OS da BASE INSPEÇÃO que já estão nos vãos
(dados/trechos/<AL>.js, "inspecao") e pelo ELEMENTO com o ativo que abre cada trecho.

Uso: python gis/gera_insp_os.py [--desde 2025-01-01]
"""
import collections
import datetime as dt
import glob
import json
import os
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.join(os.path.dirname(AQUI), 'site')
SAIDA = os.path.join(SITE, 'dados', 'inspos')
COLS = ['NUMERO_OS', 'ALIMENTADOR', 'DATA_CRIACAO', 'FIM_EXEC', 'INICIO_EXEC', 'DESCESQUEMA', 'SITUACAO', 'ELEMENTO']
SIT = {'EXECUTADA': 'e', 'CRIADA': 'c', 'PROGRAMADA': 'p', 'DESPACHADA': 'd', 'A REPROGRAMAR': 'r', 'REPROGRAMADA': 'r'}


def acha_os_dir():
    try:                                               # (04/12) a OS_STATUS mais nova que o robo_bases.py achou
        q = open(os.path.join(AQUI, 'os_status.txt'), encoding='utf-8').read().strip()
        if q and os.path.isdir(q):
            return q
    except OSError:
        pass
    d = AQUI
    for _ in range(10):
        p = os.path.join(d, 'Critica', 'OS_STATUS_parquet')
        if os.path.isdir(p):
            return p
        d = os.path.dirname(d)
    p = os.path.join(os.path.expanduser('~'), 'Critica', 'OS_STATUS_parquet')
    return p if os.path.isdir(p) else None


def dia(v):
    if v is None:
        return ''
    if isinstance(v, (dt.datetime, dt.date)):
        return v.isoformat()[:10]
    s = str(v)[:10]
    return s if re.match(r'^\d{4}-\d{2}-\d{2}$', s) else ''


def tipo_curto(e):
    t = re.sub(r'^INSP\s*-\s*', '', e.strip())
    t = re.sub(r'^INSPE[ÇC][ÃA]O\s+', '', t)
    return re.sub(r'\s+', ' ', t).strip() or e.strip()


def main():
    a = sys.argv[1:]
    desde = a[a.index('--desde') + 1] if '--desde' in a else '2022-01-01'
    import pyarrow.compute as pc
    import pyarrow.parquet as pq
    pasta = acha_os_dir()
    if not pasta:
        raise SystemExit('Não achei Critica/OS_STATUS_parquet.')
    arqs = sorted(glob.glob(os.path.join(pasta, '*.parquet')))
    tipos, ti = [], {}
    por_al = collections.defaultdict(dict)                 # al → número → registro (o número repetido: fica o mais novo)
    n_lidas = 0
    for f in arqs:
        t = pq.read_table(f, columns=COLS)
        # (04/12, pedido do dono) as OS das equipes de inspeção: o código da equipe com IN no meio (ETO-INAR01...), qualquer esquema
        t = t.filter(pc.match_substring_regex(pc.utf8_trim_whitespace(pc.fill_null(t['NUMERO_OS'], '')), r'^[A-Z]{2,4}-IN'))
        n_lidas += t.num_rows
        for r in t.to_pylist():
            e = r['DESCESQUEMA'] or ''
            s = SIT.get((r['SITUACAO'] or '').strip())
            al = (r['ALIMENTADOR'] or '').strip()
            if not s or not al or e.rstrip().endswith('- SE'):
                continue
            cri, exe = dia(r['DATA_CRIACAO']), (dia(r['FIM_EXEC']) or dia(r['INICIO_EXEC'])) if s == 'e' else ''
            if max(cri, exe) < desde:
                continue
            tc = tipo_curto(e)
            if tc not in ti:
                ti[tc] = len(tipos)
                tipos.append(tc)
            num = re.sub(r'\s+', ' ', (r['NUMERO_OS'] or '').strip())
            el = re.sub(r'\s+', '', str(r['ELEMENTO'] or ''))
            reg = [num, ti[tc], cri, exe, s, el]
            ant = por_al[al].get(num)
            if not ant or (reg[3] or reg[2]) >= (ant[3] or ant[2]):
                por_al[al][num] = reg
        del t
    os.makedirs(SAIDA, exist_ok=True)
    hoje = dt.date.today().isoformat()
    fonte = "OS_STATUS: OS das equipes de inspeção (ETO-IN..), criadas ou executadas desde %s, sem as canceladas" % desde
    indice = {}
    for al, d in sorted(por_al.items()):
        l = sorted(d.values(), key=lambda x: (x[3] or x[2], x[0]), reverse=True)
        out = {'al': al, 'gerado': hoje, 'fonte': fonte, 'tipos': tipos, 'os': l}
        tmp = os.path.join(SAIDA, al + '.json.tmp')
        with open(tmp, 'w', encoding='utf-8', newline='\n') as fh:
            json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
        os.replace(tmp, os.path.join(SAIDA, al + '.json'))
        ex = sum(1 for x in l if x[4] == 'e')
        indice[al] = [len(l), ex, len(l) - ex]
    with open(os.path.join(SAIDA, 'indice.json'), 'w', encoding='utf-8', newline='\n') as fh:
        json.dump({'gerado': hoje, 'fonte': fonte, 'gerador': 'gis/gera_insp_os.py', 'tipos': tipos, 'als': indice}, fh, ensure_ascii=False, separators=(',', ':'))
    tot = [sum(v[i] for v in indice.values()) for i in range(3)]
    print('lidas %d (equipes IN); %d alimentadores; %d OS (%d executadas, %d abertas); %d tipos' % (n_lidas, len(indice), tot[0], tot[1], tot[2], len(tipos)))


if __name__ == '__main__':
    main()
