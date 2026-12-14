# Reclassifica TUDO de uma vez (pedido do João, 01/12/2026: "deixar mudável: quando mudar, já muda todos os outros
# valores, NAE por trecho e as outras visões").
#
# A classe de cada vão (T1/T2/T3) sai das regras de gis/classifica_regras.py (desde 14/12/2026 pela proteção e pela fase; as regras
# estão no topo dele) e vai para gis/classes_vao.json, que todos os geradores leem (gis_lib.classe_vao).
# Depois refaz, um de cada vez (pouca memória):
#   1. gis/classes_vao.json                 (classifica_regras.py + coerencia_classes.py) e o papel de cada chave no mapa
#                                            (gera_protecao.py -> site/dados/gis/protecao.json.gz, as mesmas regras)
#   2. %LOCALAPPDATA%/ARGOS/vaos_np          (gera_vaos_idx.py: índice dos vãos com a classe nova)
#   3. imagens da rede t1, t2, t3, mt        (gera_tiles.py) -> copiadas para site/dados/tiles
#   4. site/dados/vizinhos/estado.txt        (gera_rede_gis.py: as linhas T1/T2 do estado)
#   5. site/dados/redes/faixa.txt e nae.txt  (gera_faixa_gis.py: Faixa e NAE por trecho; no fim ele refaz o T3, gera_t3.py)
#   6. site/dados/redes/faixa_t3.json        (gera_faixa_gis.py --com-t3 + faixa_t3_de_faixa.py: a Faixa do T3)
#   7. site/dados/trechos/<AL>.js            (gera_trechos_al.py: os trechos de cada alimentador na mesma classificação,
#                                            com faixa, NAE, inspeção e manutenção religadas; o alimentador aberto no mapa)
# Uso: py -3 -X utf8 gis/reclassifica_tudo.py [--de N] [--hoje AAAA-MM-DD]   (--de: recomeça do passo N)
import os
import shutil
import subprocess
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
ARGOS = os.path.dirname(AQUI)
SITE = os.path.join(ARGOS, 'site')
sys.path.insert(0, AQUI)
import gis_lib as G  # noqa: E402

PY = [sys.executable, '-X', 'utf8']


def roda(*args):
    t0 = time.time()
    print('\n>>', ' '.join(args), flush=True)
    r = subprocess.run(PY + list(args), cwd=ARGOS)
    if r.returncode:
        raise SystemExit('falhou (%d): %s' % (r.returncode, ' '.join(args)))
    print('   ok em %.0f s' % (time.time() - t0), flush=True)


def main():
    a = sys.argv[1:]
    de = int(a[a.index('--de') + 1]) if '--de' in a else 1
    hoje = ['--hoje', a[a.index('--hoje') + 1]] if '--hoje' in a else []
    tmp = os.path.join(os.path.dirname(G.arquivo_indice()), 'reclass_tmp')
    os.makedirs(tmp, exist_ok=True)
    if de <= 1:
        roda(os.path.join(AQUI, 'classifica_regras.py'))      # (14/12/2026: proteção + fase, direto da base GIS)
        roda(os.path.join(AQUI, 'coerencia_classes.py'))      # a classe nunca volta do DJ para a ponta
        roda(os.path.join(AQUI, 'gera_protecao.py'))          # o papel de cada chave no cartão do mapa (mesmas regras)
    if de <= 2:
        roda(os.path.join(AQUI, 'gera_vaos_idx.py'))
    if de <= 3:
        roda(os.path.join(AQUI, 'gera_tiles.py'), 't1', 't2', 't3', 'mt', '--proc', '2')
        origem = os.path.join(os.path.dirname(G.arquivo_indice()), 'tiles')
        with open(os.path.join(ARGOS, 'pasta_tiles.txt'), encoding='utf-8') as f:
            p = os.path.expandvars(f.read().strip().strip('"'))
        origem = p if os.path.isdir(p) else origem
        destino = os.path.join(SITE, 'dados', 'tiles')
        for cam in ('t1', 't2', 't3', 'mt'):
            if os.path.isdir(os.path.join(origem, cam)):
                shutil.rmtree(os.path.join(destino, cam), ignore_errors=True)
                shutil.copytree(os.path.join(origem, cam), os.path.join(destino, cam))
        if os.path.isfile(os.path.join(origem, 'indice.json')):   # junta com o do site (mantém a bt e as outras)
            import json
            n = json.load(open(os.path.join(origem, 'indice.json'), encoding='utf-8'))
            pi = os.path.join(destino, 'indice.json')
            v = json.load(open(pi, encoding='utf-8')) if os.path.isfile(pi) else {'camadas': {}}
            v['camadas'].update({c: n['camadas'][c] for c in ('t1', 't2', 't3', 'mt') if c in n.get('camadas', {})})
            v.update({k: x for k, x in n.items() if k != 'camadas'})
            json.dump(v, open(pi, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    if de <= 4:
        roda(os.path.join(AQUI, 'gera_rede_gis.py'))
    if de <= 5:
        roda(os.path.join(AQUI, 'gera_faixa_gis.py'), *hoje)
    if de <= 6:
        saida = os.path.join(tmp, 'faixa_com_t3.txt')
        roda(os.path.join(AQUI, 'gera_faixa_gis.py'), '--com-t3', '--saida', saida, '--sem-nae', '--sem-t3', *hoje)
        roda(os.path.join(AQUI, 'faixa_t3_de_faixa.py'), saida)
    if de <= 7:
        roda(os.path.join(AQUI, 'gera_trechos_al.py'))
    if de <= 8:                                               # (04/12, orquestra) o painel do cartão do alimentador
        roda(os.path.join(AQUI, 'gera_os_faixa.py'), '--painel')
    print('\nPronto: confira o site e publique (git add site/dados && git commit && git push).')


if __name__ == '__main__':
    main()
