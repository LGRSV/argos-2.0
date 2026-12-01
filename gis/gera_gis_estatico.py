# Base GIS leve e estática para o site publicado (GitHub Pages, sem servidor.py): pedido do João, 01/12/2026.
# Lê o indice_gis.sqlite da versão pública (release "bases-argos-2.0.zip": sem iluminação pública, sem vãos, sem nomes,
# telefones, CPF e IPs nos textos) e grava em site/dados/gis/:
#   meta.json            tipos, camadas, tamanho da célula, totais
#   c/<i>_<j>.json       ativos de cada célula (CEL graus): [id, cam, tipo, rot, sub, al, lat, lon] com dicionários
#   k/<pref>.json        chaves de busca que começam com <pref> (3 primeiros caracteres): [chave, id, i, j] em ordem
#   o/<i>_<j>.json       OS de cada ativo da célula (número, esquema, situação, criada, fim, equipe; sem o texto livre)
# Fica de fora: ponto de entrega (pe: dado de consumidor). UC entra só pelo número, trafo, cidade e classe (o que o
# índice já tem). O site lê isto em assets/gis-estatico.js quando /api/gis não responde.
# Uso: py -3 gis/gera_gis_estatico.py caminho/indice_gis.sqlite [pasta_saida]   (padrão: site/dados/gis)
# Memória baixa: lê em ordem de célula/chave e grava um arquivo por vez (roda no Colab ou num PC com pouca RAM).
import gzip
import json
import os
import shutil
import sqlite3
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
CEL = 0.05                     # graus (~5,5 km): a caixa da tela no zoom dos ativos cobre poucas células
FORA = ('pe',)                 # camadas que não vão para o site público
OS_MAX = 40                    # OS por ativo (como o item() do servidor)


def cel(lat, lon):
    return int((lat + 90) // CEL), int((lon + 180) // CEL)


def grava(p, obj, gz=True):
    """JSON compacto; com gz, gravado em gzip (p + '.gz'): o Pages guarda 5 a 8 vezes menos e a página descompacta
    com DecompressionStream (assets/gis-estatico.js)."""
    b = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    if gz:
        with gzip.open(p + '.gz', 'wb', compresslevel=9) as f:
            f.write(b)
        return p + '.gz'
    with open(p, 'wb') as f:
        f.write(b)
    return p


def main(db_path, saida):
    t0 = time.time()
    db = sqlite3.connect('file:%s?mode=ro' % db_path.replace('\\', '/'), uri=True)
    if os.path.isdir(saida):
        shutil.rmtree(saida)
    for d in ('c', 'k', 'o'):
        os.makedirs(os.path.join(saida, d))
    q_fora = ','.join("'%s'" % c for c in FORA)
    tipos = [r[0] for r in db.execute('select distinct tipo from e where cam not in (%s) order by tipo' % q_fora)]
    cams = [r[0] for r in db.execute('select distinct cam from e where cam not in (%s) order by cam' % q_fora)]
    ti = {t: i for i, t in enumerate(tipos)}
    ci = {c: i for i, c in enumerate(cams)}
    # ---- ativos por célula ----
    cx = '(cast((lat + 90) / %r as integer))' % CEL
    cy = '(cast((lon + 180) / %r as integer))' % CEL
    q = ('select %s as i, %s as j, id, cam, tipo, rot, sub, al, lat, lon from e where cam not in (%s) and lat is not null '
         'order by i, j' % (cx, cy, q_fora))
    atual, linhas, subs, als, n_at, n_cel, bytes_c = None, [], {}, {}, 0, 0, 0
    contagem = {}

    def fecha():
        nonlocal n_cel, bytes_c
        if not atual or not linhas:
            return
        p = os.path.join(saida, 'c', '%d_%d.json' % atual)
        bytes_c += os.path.getsize(grava(p, {'s': list(subs), 'a': list(als), 'r': linhas}))
        n_cel += 1
    for i, j, id_, cam, tipo, rot, sub, al, lat, lon in db.execute(q):
        if (i, j) != atual:
            fecha()
            atual, linhas, subs, als = (i, j), [], {}, {}
        si = subs.setdefault(sub or '', len(subs))
        ai = als.setdefault(al or '', len(als))
        linhas.append([id_, ci[cam], ti[tipo], rot or '', si, ai, round(lat, 5), round(lon, 5)])
        contagem[cam] = contagem.get(cam, 0) + 1
        n_at += 1
    fecha()
    print('ativos: %d em %d células, %.1f MB (%.0f s)' % (n_at, n_cel, bytes_c / 1e6, time.time() - t0), flush=True)
    # ---- chaves de busca ----
    q = ('select k.k, e.id, e.lat, e.lon from k join e on e.id = k.e where e.cam not in (%s) and e.lat is not null '
         'order by k.k' % q_fora)
    pref, lista, n_k, n_kf, bytes_k = None, [], 0, 0, 0

    def fecha_k():
        nonlocal n_kf, bytes_k
        if pref is None or not lista:
            return
        p = os.path.join(saida, 'k', '_' + pref + '.json')   # ('_' na frente: CON, PRN, AUX, NUL são nomes proibidos no Windows)
        bytes_k += os.path.getsize(grava(p, lista))
        n_kf += 1
    for k, id_, lat, lon in db.execute(q):
        pk = (k or '')[:3]
        if not pk:
            continue
        if pk != pref:
            fecha_k()
            pref, lista = pk, []
        lista.append([k, id_] + list(cel(lat, lon)))
        n_k += 1
    fecha_k()
    print('chaves: %d em %d arquivos, %.1f MB (%.0f s)' % (n_k, n_kf, bytes_k / 1e6, time.time() - t0), flush=True)
    # ---- OS por ativo, agrupadas pela célula do ativo ----
    q = ('select %s as i, %s as j, e.id, os.num, os.esquema, os.situacao, os.criada, os.fim, os.equipe from os join e on e.id = os.e '
         'where e.cam not in (%s) and e.lat is not null order by i, j, e.id, os.criada desc'
         % (cx.replace('lat', 'e.lat'), cy.replace('lon', 'e.lon'), q_fora))
    atual, por, n_o, n_of, bytes_o = None, {}, 0, 0, 0

    def fecha_o():
        nonlocal n_of, bytes_o
        if not atual or not por:
            return
        p = os.path.join(saida, 'o', '%d_%d.json' % atual)
        bytes_o += os.path.getsize(grava(p, por))
        n_of += 1
    for i, j, id_, num, esq, sit, cri, fim, eq in db.execute(q):
        if (i, j) != atual:
            fecha_o()
            atual, por = (i, j), {}
        lst = por.setdefault(str(id_), [0, []])
        lst[0] += 1
        if len(lst[1]) < OS_MAX:
            lst[1].append([num, esq, sit, cri, fim, eq])
        n_o += 1
    fecha_o()
    print('OS: %d em %d arquivos, %.1f MB (%.0f s)' % (n_o, n_of, bytes_o / 1e6, time.time() - t0), flush=True)
    info = dict(db.execute('select k, v from info'))
    grava(os.path.join(saida, 'meta.json'), gz=False, obj={
        'v': 1, 'gerado': time.strftime('%Y-%m-%d %H:%M'), 'base_gerada': info.get('gerado'), 'cel': CEL,
        'tipos': tipos, 'cams': cams, 'ativos': n_at, 'por_camada': contagem, 'chaves': n_k, 'os': n_o,
        'fora': list(FORA), 'mb': round((bytes_c + bytes_k + bytes_o) / 1e6, 1)})
    print('total %.1f MB em %s (%.0f s)' % ((bytes_c + bytes_k + bytes_o) / 1e6, saida, time.time() - t0))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(AQUI, '..', 'site', 'dados', 'gis'))
