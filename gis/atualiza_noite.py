# Atualização automática do ARGOS (pedido do João, 04/12/2026: "uma rotina de atualização dele sozinha").
# Roda de madrugada (tarefa "ARGOS - Atualizacao noturna", 01:30), só script, sem IA:
#   1. robo_bases.py procura as bases mais novas (OS_STATUS, Crítica, SS, inspeção) nas pastas do PC e do OneDrive.
#      As bases chegam do PC da Energisa pela pasta do OneDrive (kit em "OneDrive - Energisa\ARGOS - robô das bases").
#   2. Compara com a última atualização (%LOCALAPPDATA%/ARGOS/atualiza_noite.json). Nada novo: termina.
#   3. Refaz só o que depende do que mudou (os geradores de OS rodam DEPOIS do passo da faixa, que grava a cobertura):
#        base GIS (gpkg)  -> gera_indice_gis + reclassifica_tudo inteiro + OS (gera_os_gis, gera_os_faixa, gera_insp_os)
#        OS_STATUS        -> reclassifica_tudo --de 5 (faixa, NAE, T3, trechos, painel) + OS
#        Crítica (NAE)    -> reclassifica_tudo --de 5
#        inspeção         -> reclassifica_tudo --de 7
#        SS               -> robo_ss
#   4. CONGRUÊNCIA antes de publicar (revisada pela orquestra de 04/12): coerencia_classes --simula precisa dar 0 vãos;
#      arquivos do site existem, JSON válido e foram refeitos nesta rodada; quantidade de alimentadores >= 95% da anterior;
#      OS de faixa sem número repetido. Contagens fora de ±20% da rodada anterior: só avisa (por enquanto não bloqueia).
#   5. Publica: git add/commit só dos dados, pull --rebase, push e confere; publicado.json (texto) força o recarregamento.
# Uso: py -3 -X utf8 gis/atualiza_noite.py [--forcar] [--simular] [--sem-publicar] [--marcar]
import datetime as DT
import glob
import hashlib
import json
import os
import re
import subprocess
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
ARGOS = os.path.dirname(AQUI)
SITE = os.path.join(ARGOS, 'site', 'dados')
sys.path.insert(0, AQUI)
import gis_lib as G  # noqa: E402

LOCAL = os.path.join(os.environ.get('LOCALAPPDATA') or os.path.expanduser('~'), 'ARGOS')
ESTADO = os.path.join(LOCAL, 'atualiza_noite.json')
LOG = os.path.join(LOCAL, 'atualiza_noite.log')
TRAVA = os.path.join(LOCAL, 'atualiza_noite.lock')
PY = [sys.executable, '-X', 'utf8']
A = sys.argv[1:]
SIMULAR, FORCAR, SEM_PUB = '--simular' in A, '--forcar' in A, '--sem-publicar' in A
CAMINHOS_GIT = ['site/dados', 'site/publicado.json', 'gis/classes_vao.json', 'gis/bases_atuais.json', 'gis/os_status.txt']


def log(m):
    linha = f"{DT.datetime.now():%Y-%m-%d %H:%M:%S} {m}"
    print(linha, flush=True)
    os.makedirs(LOCAL, exist_ok=True)
    if os.path.exists(LOG) and os.path.getsize(LOG) > 2_000_000:   # rotação simples
        os.replace(LOG, LOG + '.1')
    with open(LOG, 'a', encoding='utf-8') as f:
        f.write(linha + '\n')


def avisar(texto):
    try:
        sys.path.insert(0, os.path.join(os.path.expanduser('~'), 'whatsapp-mcp'))
        from aviso import avisar as av
        av('ARGOS: ' + texto)
    except Exception as e:
        log(f'aviso falhou: {e}')


def roda(*args, node=False, timeout=4 * 3600):
    cmd = (['node'] if node else PY) + list(args)
    log('>> ' + ' '.join(os.path.basename(a) if i == 0 else a for i, a in enumerate(args)))
    if SIMULAR:
        return ''
    t0 = time.time()
    r = subprocess.run(cmd, cwd=ARGOS, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=timeout)
    saida = (r.stdout or '') + (r.stderr or '')
    if r.returncode:
        raise RuntimeError(f"falhou ({r.returncode}): {os.path.basename(args[0])}\n{saida[-800:]}")
    ult = [l for l in saida.strip().splitlines() if l.strip()][-1:] or ['']
    log(f'   ok em {time.time() - t0:.0f} s | {ult[0][:200]}')
    return saida


def impressoes():
    """O que identifica cada base: caminho escolhido + fim do período dos dados + data do arquivo, e o caminho USADO."""
    roda(os.path.join(AQUI, 'robo_bases.py'), '--nuvem-mb', '400')
    d = json.load(open(os.path.join(AQUI, 'bases_atuais.json'), encoding='utf-8'))
    imp = {}
    for k, v in d.get('bases', {}).items():
        e = v.get('escolhida') or {}
        imp[k] = f"{e.get('caminho')}|{(e.get('periodo') or {}).get('ate')}|{e.get('modificado')}"
    usado = G.os_status() or ''
    imp['os_status'] = imp.get('os_status', '') + '|usado=' + usado
    # (orquestra) se a OS_STATUS nova é xlsx/txt e a conversão falhou, o os_status.txt continua no parquet antigo
    e = (d.get('bases', {}).get('os_status') or {}).get('escolhida') or {}
    convertidas = os.path.normcase(os.path.join(LOCAL, 'os_status'))     # onde o robo_bases grava a conversão
    if e and e.get('formato') not in ('parquet', 'pasta') and not os.path.normcase(usado).startswith(convertidas):
        raise RuntimeError(f"a OS_STATUS mais nova ({e.get('caminho')}) não foi convertida; o gerador usaria a antiga ({usado})")
    g = G.pasta_gpkg()
    if g:
        h = hashlib.sha1()
        for p in sorted(glob.glob(os.path.join(g, '*.gpkg'))):
            st = os.stat(p)
            h.update(f'{os.path.basename(p)}{st.st_size}{int(st.st_mtime)}'.encode())
        imp['gis'] = h.hexdigest()
    return imp


def contagens():
    c = {'trechos': len(glob.glob(os.path.join(SITE, 'trechos', '*.js')))}
    try:
        p = json.load(open(os.path.join(SITE, 'redes', 'painel_al.json'), encoding='utf-8'))
        for i, cl in enumerate(('T1', 'T2', 'T3')):
            c['km_' + cl] = round(sum(v[i] for v in p['als'].values()) / 1000)
    except Exception:
        pass
    try:
        o = json.load(open(os.path.join(SITE, 'redes', 'osfaixa.json'), encoding='utf-8'))['os']
        c['os_faixa'], c['os_faixa_repetidas'] = len(o), len(o) - len({x['n'] for x in o})
    except Exception:
        pass
    return c


def confere_site(inicio, refeitos, antes):
    """Bloqueia a publicação se faltar arquivo, se um arquivo que devia ser refeito não foi, ou se sumiram alimentadores."""
    obrig = ['redes/faixa.txt', 'redes/nae.txt', 'redes/faixa_t3.json', 'redes/inspecao.txt', 'vizinhos/estado.txt',
             'redes/osfaixa.json', 'redes/painel_al.json']
    erros, avisos = [], []
    for rel in obrig:
        p = os.path.join(SITE, rel)
        if not os.path.isfile(p) or os.path.getsize(p) < 1000:
            erros.append(f'{rel} ausente ou vazio')
            continue
        if rel.endswith('.json'):
            try:
                json.load(open(p, encoding='utf-8'))
            except Exception as e:
                erros.append(f'{rel} inválido: {e}')
        if rel in refeitos and os.path.getmtime(p) < inicio:
            erros.append(f'{rel} não foi refeito nesta rodada')
    c = contagens()
    if antes.get('trechos') and c['trechos'] < 0.95 * antes['trechos']:
        erros.append(f"só {c['trechos']} alimentadores em trechos/ (antes {antes['trechos']})")
    if c.get('os_faixa_repetidas'):
        erros.append(f"osfaixa.json com {c['os_faixa_repetidas']} OS repetidas")
    for k, v in c.items():
        a = antes.get(k)
        if isinstance(a, (int, float)) and a and k != 'os_faixa_repetidas' and abs(v - a) > 0.2 * a:
            avisos.append(f'{k}: {a} -> {v}')
    return erros, avisos, c


def congruencia(inicio, refeitos, antes):
    out = roda(os.path.join(AQUI, 'coerencia_classes.py'), '--simula', timeout=1800)   # só confere; não regrava
    # 08/12: o coerencia_classes passou a escrever "vãos corrigidos: N (...)" além de "N vãos a corrigir"; aceita os dois
    m = re.search(r'(\d[\d.]*)\s+v[ãa]os?\s+a\s+corrigir', out) or re.search(r'v[ãa]os?\s+corrigidos:\s*(\d[\d.]*)', out)
    erros = []
    if not SIMULAR and (not m or int(m.group(1).replace('.', '')) != 0):
        erros.append('coerência das classes: ' + (m.group(0) if m else 'saída não reconhecida'))
    for diag in ('diag_t1.py', 'diag_t3.py'):          # demorados; só avisam se falharem
        try:
            roda(os.path.join(AQUI, diag), timeout=1800)
        except Exception as e:
            log(f'aviso: {diag} não terminou ({str(e)[:120]})')
    roda(os.path.join(AQUI, 'resumo_priorizador.js'), node=True, timeout=1800)
    if SIMULAR:
        return erros, [], {}
    e2, avisos, c = confere_site(inicio, refeitos, antes)
    return erros + e2, avisos, c


def git(*a):
    return subprocess.run(['git', '-C', ARGOS, *a], capture_output=True, text=True, encoding='utf-8', errors='replace')


def publicar(mudou):
    r = git('add', '--', *CAMINHOS_GIT)
    if r.returncode:
        raise RuntimeError('git add falhou: ' + r.stderr[-300:])
    if not git('diff', '--cached', '--quiet', '--', 'site/dados').returncode:
        git('reset', '-q', '--', *CAMINHOS_GIT)
        log('nada mudou nos dados do site; não publiquei')
        return False
    pub = os.path.join(ARGOS, 'site', 'publicado.json')
    json.dump({'v': time.strftime('%Y%m%d%H%M%S')}, open(pub, 'w', encoding='utf-8'))   # texto, como o site compara
    git('add', '--', 'site/publicado.json')
    msg = f"Atualização automática {DT.date.today():%d/%m}: {', '.join(mudou)}"
    r = git('commit', '-m', msg + '\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>', '--', *CAMINHOS_GIT)
    if r.returncode:
        raise RuntimeError('git commit falhou: ' + (r.stderr or r.stdout)[-300:])
    r = git('pull', '--rebase', '--autostash', 'origin', 'main')
    if r.returncode:
        git('rebase', '--abort')
        raise RuntimeError('git pull --rebase falhou: ' + r.stderr[-300:])
    r = git('push', 'origin', 'HEAD:main')
    if r.returncode:
        raise RuntimeError('push falhou: ' + r.stderr[-300:])
    git('fetch', '-q', 'origin')
    if git('rev-parse', 'HEAD').stdout.strip() != git('rev-parse', 'origin/main').stdout.strip():
        raise RuntimeError('o push não chegou ao origin/main')
    log('publicado: ' + msg)
    return True


def trava():
    if os.path.exists(TRAVA):
        try:
            pid = int(open(TRAVA).read().strip() or 0)
            vivo = pid and subprocess.run(['tasklist', '/FI', f'PID eq {pid}'], capture_output=True, text=True).stdout.count(str(pid))
        except Exception:
            vivo = False
        if vivo:
            return False
        os.remove(TRAVA)
    fd = os.open(TRAVA, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    os.write(fd, str(os.getpid()).encode())
    os.close(fd)
    return True


def main():
    os.makedirs(LOCAL, exist_ok=True)
    if not trava():
        log('outra atualização rodando; saio')
        return
    inicio = time.time()
    try:
        est = json.load(open(ESTADO, encoding='utf-8')) if os.path.exists(ESTADO) else {}
        antes, cont_antes = est.get('bases', est), est.get('contagens', {})
        agora = impressoes()
        if '--marcar' in A:   # grava o ponto de partida (o site já está com estas bases) sem refazer nada
            json.dump({'bases': agora, 'contagens': contagens()}, open(ESTADO, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            log('ponto de partida gravado: ' + ', '.join(agora))
            return
        mudou = [k for k in agora if agora[k] != antes.get(k)] if not FORCAR else list(agora)
        if not mudou:
            log('nenhuma base nova; nada a fazer')
            return
        log('bases novas: ' + ', '.join(mudou))
        hoje = ['--hoje', f'{DT.date.today():%Y-%m-%d}']
        refeitos = set()
        if 'gis' in mudou:
            roda(os.path.join(AQUI, 'gera_indice_gis.py'))
            roda(os.path.join(AQUI, 'reclassifica_tudo.py'), *hoje)
            refeitos |= {'redes/faixa.txt', 'redes/nae.txt', 'redes/faixa_t3.json', 'redes/inspecao.txt', 'vizinhos/estado.txt',
                         'redes/painel_al.json'}
        elif set(mudou) & {'os_status', 'critica'}:
            roda(os.path.join(AQUI, 'reclassifica_tudo.py'), '--de', '5', *hoje)
            refeitos |= {'redes/faixa.txt', 'redes/nae.txt', 'redes/faixa_t3.json', 'redes/inspecao.txt', 'redes/painel_al.json'}
        elif set(mudou) & {'inspecao', 'os_inspecao'}:
            roda(os.path.join(AQUI, 'reclassifica_tudo.py'), '--de', '7', *hoje)
            refeitos |= {'redes/inspecao.txt', 'redes/painel_al.json'}
        if set(mudou) & {'gis', 'os_status'}:                 # depois da faixa: gera_os_faixa usa a cobertura dela
            for s in ('gera_os_gis.py', 'gera_os_faixa.py', 'gera_insp_os.py'):
                roda(os.path.join(AQUI, s))
            refeitos.add('redes/osfaixa.json')
        if 'ss' in mudou:
            roda(os.path.join(AQUI, 'robo_ss.py'))
        erros, avisos, cont = congruencia(inicio, refeitos, cont_antes)
        if erros:
            log('NÃO PUBLIQUEI, congruência falhou: ' + '; '.join(erros))
            avisar('a atualização da madrugada NÃO foi publicada; falhou a conferência: ' + '; '.join(erros)[:300])
            return
        if avisos:
            log('avisos de contagem: ' + '; '.join(avisos))
        if SIMULAR or SEM_PUB:
            log('simulação/sem publicar: parei antes do git')
        elif publicar(mudou):
            extra = f" Atenção, mudanças grandes: {'; '.join(avisos)[:200]}" if avisos else ''
            avisar(f"atualizado sozinho de madrugada com as bases novas ({', '.join(mudou)}). Atualização forçada no site.{extra}")
        if not SIMULAR:
            json.dump({'bases': agora, 'contagens': cont}, open(ESTADO, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    except Exception as e:
        log(f'ERRO: {e}')
        avisar(f'a atualização da madrugada falhou: {str(e)[:250]}')
    finally:
        try:
            os.remove(TRAVA)
        except OSError:
            pass


if __name__ == '__main__':
    main()
