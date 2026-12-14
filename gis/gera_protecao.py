# Tipo de proteção de cada chave/religador para o mapa (pedido do dono, 02/12/2026: "a informação do tipo de proteção
# deveria aparecer no mapa"). Lê equipamentos_isolacao (rede_gsa_eto.gpkg) e grava site/dados/gis/protecao.json.gz:
#   { chave normalizada (gis_lib.chave(Name)): [tipo, capacidade do elo, 'NA'|'NF', papel] }
#   tipo     = 'RD' religador, 'FU' chave fusível, 'FR' fusível religadora, 'IS' interruptora sob carga, 'CF' faca, 'CT' tripolar
#   elo      = "Cap. do dispositivo de Proteção E S" ('' quando vazio/0; 'LAM' = lâmina, sem elo)
#   papel    = o da classificação T1/T2/T3, pelas MESMAS funções de gis/classifica_regras.py (14/12/2026):
#              'religador' (RD com prefixo 79) abre T2; 'protecao' (prefixo 03/33/02/40/41/42 com elo, ou RD 40/41/42 com
#              ou sem elo) abre T3; 'manobra' (sem elo, LAM, outros prefixos) não muda a classe. A regra de fase (rede
#              monofásica é T3) é da rede, não da chave: não entra no papel. Chave aberta (NA) nunca muda a classe: o papel guarda a
#              natureza do equipamento e o mapa avisa que a NA não conta. O seccionamento e o fusível no tronco (que o
#              classificador acha pela topologia) não são reproduzidos aqui. Só dados de equipamento (sem cliente).
# Uso: py -3 gis/gera_protecao.py   (o reclassifica_tudo.py roda no passo 1, depois da classificação)
import gzip
import json
import os
import sqlite3
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
os.environ.setdefault('ARGOS_SEM_CLASSES', '1')
import gis_lib as G  # noqa: E402
import classifica_regras as CR  # noqa: E402

SAIDA = os.path.join(os.path.dirname(AQUI), 'site', 'dados', 'gis', 'protecao.json.gz')
PROT = {'FU', 'FR', 'IS', 'CF'}
ORDEM = {'religador': 0, 'protecao': 1, 'manobra': 2}


def main():
    base = G.pasta_gpkg()
    if not base:
        raise SystemExit('Não achei a base GIS (gis/pasta_base.txt).')
    con = sqlite3.connect('file:%s?mode=ro' % os.path.join(base, 'rede_gsa_eto.gpkg').replace(os.sep, '/'), uri=True)
    out, n, cont = {}, 0, {}
    for nome, sub, cap, estn, rede in con.execute(
            'select Name, "Style Subcode", "Cap. do dispositivo de Proteção E S", "Estado Normal", "Tipo de Rede" from equipamentos_isolacao'):
        sub = sub or ''
        if rede != 'MV' or 'Removido' in sub:
            continue
        k = G.chave(nome)
        tipo = sub[:2].upper()
        if not k or tipo not in ('RD',) + tuple(PROT) + ('CT',):
            continue
        cap = str(cap or '').strip()
        if cap.upper() == 'LAM':
            cap = 'LAM'
        elif cap in ('0', '0,0', '0.0'):
            cap = ''
        na = 'NA' if (estn == 'Open' or ',NA' in sub.replace(' ', '') or sub.rstrip().endswith('Open')) else 'NF'
        if CR.religador(nome, tipo):
            papel = 'religador'
        elif CR.abre_t3(nome, cap, tipo):
            papel = 'protecao'
        else:
            papel = 'manobra'
        reg = [tipo, cap, na, papel]
        n += 1
        if k in out:
            cont[k] = cont.get(k, 1) + 1
            if ORDEM[papel] >= ORDEM[out[k][3]]:
                continue                       # nome repetido: vale o de papel mais forte
        out[k] = reg
    con.close()
    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    txt = json.dumps(out, ensure_ascii=False, separators=(',', ':'), sort_keys=True).encode('utf-8')
    with open(SAIDA, 'wb') as f:
        f.write(gzip.compress(txt, 9, mtime=0))
    pp = {}
    for v in out.values():
        pp[v[3]] = pp.get(v[3], 0) + 1
    print('registros:', n, '| chaves únicas:', len(out), '| nomes repetidos:', len(cont), '| papéis:', pp)
    print('gravado:', SAIDA, os.path.getsize(SAIDA) // 1024, 'KB')


if __name__ == '__main__':
    main()
