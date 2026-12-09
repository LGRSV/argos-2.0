# Trechos de cada alimentador na MESMA classificação do mapa (pedido do dono, 03/12/2026: "unificar a visão dos
# alimentadores com a página inicial do mapa"; a rede do modo "no mapa" vinha do dados.js do ARGOS 1.0, com trechos que
# não batiam com as cores do mapa).
#
# De onde vem:
#   - a rede: o grafo verdadeiro do GIS (gera_faixa_gis.Rede: vão, alimentador, nó de montante up, vão de cima span_pai,
#     chaves chave_info, metros m), o mesmo que a Faixa, a NAE e a classificação usam;
#   - a classe de cada vão: gis/classes_vao.json (gis_lib.classe_vao, as regras do classifica_regras.py), a mesma das
#     imagens T1/T2/T3 (gera_tiles.py), do estado.txt e da faixa.txt;
#   - o dispositivo na entrada de cada vão: classifica_regras.efeitos (religador 'RL', proteção com elo 'FU').
# Como os trechos são cortados (descendo do DJ pela árvore da fonte):
#   - T1: todos os vãos T1 do alimentador, um trecho só ("T1");
#   - um trecho novo começa em cada mudança de classe e em cada dispositivo que a classificação usou: T2 depois de cada
#     religador (T2-A, T2-B...), T3 depois de cada chave fusível (T3-A, T3-B...); fusível que a classificação ignorou (em
#     série no tronco) não corta, como não muda a cor;
#   - nomes na ordem da rede (distância do DJ até o começo do trecho), letras como no ARGOS 1.0 (A..Z, AA, AB...);
#   - "ordem": a sequência da rede (árvore, de cima para baixo), a ordem "Sequência" do painel.
# O que vai junto, religado aos trechos novos (o mesmo casamento dos geradores atuais):
#   - limpeza de faixa: as OS do OS_STATUS localizadas nos vãos do GIS (gera_faixa_gis.localiza: a mesma cobertura do
#     faixa.txt), por vão;
#   - NAE: as ocorrências da Crítica (nae.oc / nae.ext do dados.js da página do alimentador), no vão pelo ativo (o vão que
#     sai dele para jusante) ou pelo ponto (o nó mais perto, até 150 m): o casamento de gera_faixa_gis.gera_nae;
#   - inspeção: os vãos do inspecao.js da página (vãos do dados.js) levados ao vão do GIS pelo par de postes (os Ids são os
#     do GIS) ou, sem ele, o vão do GIS mais perto do meio (até 12 m): o casamento de gera_faixa_gis.exporta_limpeza_js;
#   - manutenção gerada pela inspeção: o poste da OS (o vão que chega nele vindo do DJ), senão o ponto (até 100 m).
# Para a nota do Priorizador (a do priorizacao/, assets/priorizacao-motor.js; pedido do dono, 03/12/2026: ranking por
# ATIVO DE PROTEÇÃO, a zona dele = o trecho novo que ele abre):
#   - DEC e FEC de cada ocorrência da NAE ("df": [h de DEC, interrupções de FEC] do conjunto, "xp": 1 se expurgada como
#     situação de emergência, que vale [0, 0]): a fonte é POR OCORRÊNCIA (dados/decfec-trechos.js, de
#     scripts/decfec_trechos.py: cada ocorrência de assets/priorizacao-dados.js casada com a Crítica pela abertura e pelo
#     ativo). Aqui cada ocorrência da NAE casa com a do priorizacao-dados.js do mesmo alimentador pelo dia, consumidores,
#     duração e marca coletiva, preferindo a do mesmo trecho antigo (trecho_antigo; 03/12: as 6.982 casaram todas assim).
#     Como a ocorrência já está no trecho novo pelo ativo (ou ponto), o DEC/FEC vai junto, sem rateio por km. Sem "df": a
#     ocorrência não estava no priorizador antigo (sem trecho em 07/10) ou a Crítica não a achou (conta 0, "sem dado");
#   - Lente de imagem (dados/lente-imagem.js): a fonte é por ALIMENTADOR (1 a 4), vai em meta.lente;
#   - (03/12/2026, pedido do dono) lentes POR ATIVO ("li": [Lente de imagem, Lente de Meio Ambiente, Lente de Segurança,
#     origem]): a planilha base do dono (lentes_por_ativo: RANKING FAIXA APP.xlsx, a aba com "Lente de IMG" e "Lente de MA";
#     só as linhas de 2025 e 2026 pela data), casadas pelo código do ativo que abre o trecho (G.chave do "Ativo inicial" e da
#     "Chave"); sem casamento, o valor do alimentador na planilha (a maior lente das linhas dele); sem ele, a Lente de imagem
#     do alimentador de dados/lente-imagem.js; senão 0 ("s", sem dado). origem: "a" ativo, "al" alimentador, "s" sem.
#     Nomes de pessoas (Criado por, solicitante) não são lidos;
#   - (03/12/2026) solicitações do app de faixa de 2025 e 2026 ("sol": os números i de dados/solicitacoes-app.json): o
#     Ativo Inicial no vão (pelo ativo, como a NAE; sem ele, o ponto "a" até 150 m) e daí o trecho novo;
#   - de cada trecho, o ativo que o abre: tipo do GIS ("sub": FU chave fusível, FR fusível religadora, CF faca, IS
#     interruptora, RD religador), elo, ponto ("ll") e localidade ("loc": Localidade de equipamentos_isolacao; o DJ e a
#     derivação sem chave, o município do ponto).
# Saída: site/dados/trechos/<AL>.js (window.ALREDE, lido por assets/alimentador-no-mapa.js) e site/dados/trechos/indice.json.
# Sem dado de cliente (nome, telefone, CPF, IP): só números operativos, postes, datas, km e a situação das OS (sem a
# descrição das OS de faixa nem a obra).
# Uso: py -3 -X utf8 gis/gera_trechos_al.py [--als COD,COD] [--sem-os] [--saida pasta] [--lentes planilha.xlsx]
#   (a Rede do GIS leva 2-4 min e bastante memória: tudo sai no mesmo processo, um alimentador por vez)
import collections
import datetime as dt
import gc
import json
import math
import os
import re
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import gis_lib as G  # noqa: E402
import gera_faixa_gis as GF  # noqa: E402

SITE = os.path.join(G.ARGOS, 'site')
SAIDA = os.path.join(SITE, 'dados', 'trechos')
PREC = 100000                                  # 1e-5 grau (~1,1 m), a grade da faixa.txt


def acha_os_dir():
    """A OS_STATUS (arquivo ou pasta) da fonte única gis_lib.os_status: faixa e inspeção leem a MESMA base (04/12)."""
    return G.os_status() or GF.OS_DIR


def letras(i):
    s = ''
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


def enc(vals):
    """Polilinha do Google (inteiros já multiplicados), em deltas."""
    out, ant = [], [0] * 2
    for par in vals:
        for k in range(2):
            v = par[k] - ant[k]
            ant[k] = par[k]
            v = ~(v << 1) if v < 0 else v << 1
            while v >= 0x20:
                out.append(chr((0x20 | (v & 0x1f)) + 63))
                v >>= 5
            out.append(chr(v + 63))
    return ''.join(out)


def rle(xs):
    out = []
    for x in xs:
        if out and out[-2] == x:
            out[-1] += 1
        else:
            out += [x, 1]
    return out


def le_js(p):
    if not os.path.isfile(p):
        return None
    with open(p, encoding='utf-8') as f:
        t = f.read()
    try:
        return json.loads(t[t.index('=') + 1:].strip().rstrip(';'))
    except ValueError:
        return None


def le_window(p, var):
    """O JSON de um window.VAR = {...}; do arquivo do site (o comentário de cima pode ter '=')."""
    if not os.path.isfile(p):
        return None
    with open(p, encoding='utf-8') as f:
        t = f.read()
    try:
        return json.loads(t[t.index('=', t.index('window.' + var)) + 1:].strip().rstrip(';'))
    except ValueError:
        return None


def dia_nae(o, d0):
    """Dias de d0 até a abertura da ocorrência da NAE ('mes' AAAA-MM, 'dia' 'dd/mm hh:mm'), como o oc do priorizacao-dados."""
    try:
        return (dt.date(int(o['mes'][:4]), int(o['dia'][3:5]), int(o['dia'][:2])) - d0).days
    except (KeyError, TypeError, ValueError):
        return None


def decfec_por_ocorrencia(log=print):
    """O DEC/FEC de cada ocorrência do priorizador antigo: {al: {(d, cons, dur, col): [{n, ants, df, xp}]}} e o resumo."""
    D = le_window(os.path.join(SITE, 'assets', 'priorizacao-dados.js'), 'DADOS')
    DF = le_window(os.path.join(SITE, 'dados', 'decfec-trechos.js'), 'DECFEC_TRECHOS')
    if not D or not DF:
        log('sem priorizacao-dados.js ou decfec-trechos.js: trechos sem DEC/FEC')
        return {}, None
    pool = collections.defaultdict(lambda: collections.defaultdict(list))
    for t in D['trechos']:
        al = D['alims'][t['a']][0]
        lst = (DF['al'].get(al) or {}).get(t['n'])
        lst = lst if lst and len(lst) == len(t['oc']) else None
        ex = set(((DF.get('expurgo') or {}).get(al) or {}).get(t['n']) or [])
        for j, o in enumerate(t['oc']):
            pool[al][(o[0], o[1], o[2], 1 if o[3] else 0)].append(
                {'n': t['n'], 'ants': set(t.get('ants') or [t['n']]), 'df': lst[j] if lst else None, 'xp': j in ex})
    info = {'fonte': 'dados/decfec-trechos.js (%s) + assets/priorizacao-dados.js' % DF.get('gerado'), 'crit': DF.get('fonte'),
            'oc_ate': DF.get('oc_ate') or D.get('oc_ate'), 'd0': D['d0'], 'nivel': DF.get('nivel')}
    log('DEC/FEC por ocorrência: %d ocorrências do priorizador antigo' % sum(len(v) for p in pool.values() for v in p.values()))
    return pool, info


# a planilha base do dono com as lentes por linha (ativo). A 1ª que abrir (OneDrive pode estar só na nuvem)
_PLAN = os.path.join(os.path.expanduser('~'), 'OneDrive - Energisa', 'Departamento de Construção e Manutenção - DCMD ETO - COEP',
                     '0. Gestão de Qualidade', 'POP´S e IT´S', 'POP´S', '2026', 'POP Faixa e Poda', '2 - LIMPEZA DE FAIXA 2026',
                     '2 - Planejamento')
LENTES_XLSX = [os.path.join(_PLAN, 'RANKING FAIXA APP.xlsx'), os.path.join(_PLAN, 'Priorizador de Faixa.xlsx')]


def _norm(t):
    import unicodedata
    t = unicodedata.normalize('NFD', str(t or '')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', t).strip()


def _data(v):
    if isinstance(v, dt.datetime):
        return v.date()
    if isinstance(v, dt.date):
        return v
    if isinstance(v, (int, float)) and 20000 < v < 80000:            # número de série do Excel
        return dt.date(1899, 12, 30) + dt.timedelta(days=int(v))
    t = str(v or '')
    for rx, ordem in ((r'\s*(\d{1,2})/(\d{1,2})/(\d{4})', (3, 2, 1)), (r'\s*(\d{4})-(\d{2})-(\d{2})', (1, 2, 3))):
        m = re.match(rx, t)
        if m:
            try:
                return dt.date(int(m.group(ordem[0])), int(m.group(ordem[1])), int(m.group(ordem[2])))
            except ValueError:
                return None
    return None


def _lente(v):
    try:
        x = float(str(v).replace(',', '.'))
    except (TypeError, ValueError):
        return None
    return int(round(x)) if 0 < x <= 10 else None


def lentes_por_ativo(caminhos, log=print):
    """As lentes da planilha base do dono: {chave do ativo: [img, ma, seg]}, {alimentador: [img, ma, seg]} e o resumo.
    Só leitura (openpyxl read_only); a aba é a que tem "Lente de IMG" e "Lente de MA" no cabeçalho (até a 10ª linha). Só as
    linhas de 2025 e 2026 (coluna Data/Criado/DataCriacao); a mais recente vale por ativo; o alimentador fica com a maior
    lente das linhas dele. Colunas de nome (Criado por, solicitante) não são lidas."""
    import openpyxl
    for p in caminhos:
        if not p or not os.path.isfile(p):
            continue
        try:
            wb = openpyxl.load_workbook(p, read_only=True, data_only=True)
        except Exception as e:  # noqa: BLE001 (arquivo só na nuvem, aberto no Excel...)
            log('lentes: não abriu %s (%s)' % (os.path.basename(p), str(e)[:80]))
            continue
        try:
            for ws in wb.worksheets:
                cab, col, res, por_at, por_al = None, {}, None, {}, {}
                for i, r in enumerate(ws.iter_rows(values_only=True)):
                    if cab is None:
                        if i >= 10:
                            break
                        ns = [_norm(x) for x in r]
                        if any(n.startswith('lente de im') for n in ns) and any(n.startswith('lente de ma') or n.startswith('lente de meio') for n in ns):
                            cab = ns
                            for j, n in enumerate(ns):
                                if n.startswith('lente de im'):
                                    col.setdefault('img', j)
                                elif n.startswith('lente de ma') or n.startswith('lente de meio'):
                                    col.setdefault('ma', j)
                                elif n.startswith('lente de seg'):
                                    col.setdefault('seg', j)
                                elif n == 'chave':
                                    col.setdefault('chave', j)
                                elif n == 'ativo inicial':
                                    col.setdefault('ai', j)
                                elif n in ('alimentador', 'codigo do alimentador'):
                                    col.setdefault('al', j)
                                elif n in ('data', 'datacriacao', 'data criacao', 'criado', 'data de criacao'):
                                    col.setdefault('data', j)
                            res = {'arquivo': os.path.basename(p), 'aba': ws.title, 'colunas': {k: r[j] for k, j in col.items()},
                                   'linhas': 0, 'fora_do_periodo': 0, 'sem_data': 0}
                        continue
                    g = lambda k: r[col[k]] if k in col and col[k] < len(r) else None  # noqa: E731
                    d = _data(g('data'))
                    if d is None:
                        res['sem_data'] += 1
                        continue
                    if d.year not in (2025, 2026):
                        res['fora_do_periodo'] += 1
                        continue
                    v = [_lente(g('img')), _lente(g('ma')), _lente(g('seg'))]
                    if not any(v):
                        continue
                    res['linhas'] += 1
                    for k in ('ai', 'chave'):
                        kk = G.chave(g(k))
                        if kk and kk != '0' and (kk not in por_at or por_at[kk][0] <= d):
                            por_at[kk] = (d, v)
                    al = str(g('al') or '').strip().upper()
                    if re.match(r'^[A-Z]{2}\d{8}$', al):
                        a_ = por_al.setdefault(al, [None, None, None])
                        for q in range(3):
                            if v[q] and (a_[q] is None or v[q] > a_[q]):
                                a_[q] = v[q]
                if cab is not None:
                    res['ativos'] = len(por_at)
                    res['alimentadores'] = len(por_al)
                    log('lentes: %s' % json.dumps(res, ensure_ascii=False, default=str))
                    return {k: x[1] for k, x in por_at.items()}, por_al, res
        except Exception as e:  # noqa: BLE001
            log('lentes: erro lendo %s (%s)' % (os.path.basename(p), str(e)[:80]))
        finally:
            wb.close()
        log('lentes: %s sem aba com "Lente de IMG" e "Lente de MA"' % os.path.basename(p))
    log('lentes: nenhuma planilha base aberta; fica a Lente de imagem por alimentador (dados/lente-imagem.js)')
    return {}, {}, None


def solicitacoes_2526(R, log=print):
    """As solicitações do app de 2025 e 2026 (dados/solicitacoes-app.json) pelo alimentador onde o Ativo Inicial está no
    GIS: {al: [(i, nó ou None, bloco, ponto)]}."""
    try:
        with open(os.path.join(SITE, 'dados', 'solicitacoes-app.json'), encoding='utf-8') as f:
            S = json.load(f)
    except (OSError, ValueError):
        log('sem dados/solicitacoes-app.json: trechos sem solicitação')
        return {}, None
    por = collections.defaultdict(list)
    sel = [x for x in S.get('s') or [] if str(x.get('d') or '')[:4] in ('2025', '2026')]
    for x in sel:
        kk, r_ = G.chave(x.get('ai')), None
        if kk and kk in R.ativo:
            r_ = GF.no_do_ativo(R, kk, x.get('al'))
        if r_:
            por[r_[4]].append((x['i'], r_[0], r_[2], None))
        elif x.get('al'):
            por[x['al']].append((x['i'], None, None, x.get('a')))
    info = {'fonte': S.get('fonte'), 'gerado': S.get('gerado'), 'n_2526': len(sel), 'ultima': max((x['d'] for x in sel), default=None)}
    log('solicitações 2025-26: %d (%d alimentadores)' % (len(sel), len(por)))
    return por, info


def os_de_faixa(R, log=print):
    """As OS de limpeza de faixa localizadas nos vãos do GIS (o laço do gera_faixa_gis.main: a mesma regra e cobertura
    do faixa.txt). Devolve as OS com os vãos."""
    import pandas as pd
    GF.OS_DIR = acha_os_dir()
    df = GF.le_os()
    regs = []
    for r in df.itertuples(index=False):
        if not GF.conta(r.SITUACAO, r.NUMERO_OS):
            continue
        desc = str(r.DESCRICAO_OS) if not pd.isna(r.DESCRICAO_OS) else ''
        u = GF.sem_acento(re.sub(r'\s+', ' ', desc.upper()))
        crit, _ = GF.OSF.criterio(desc, (GF.km_da_descricao(u) or 0) / 1000 or None)
        if crit == 'insp':
            continue
        ss, metodo, det = GF.localiza(R, r, u)
        data = GF.data_exec(r.INICIO_EXEC, r.FIM_EXEC, r.DATA_CRIACAO) if r.SITUACAO == 'EXECUTADA' else None
        if r.SITUACAO == 'EXECUTADA' and not data:
            continue
        if data and int(str(data)[:4]) < GF.ANO_MIN_FAIXA:
            continue
        n = re.sub(r'\s+', ' ', str(r.NUMERO_OS))
        regs.append({'os': n, 'sit': r.SITUACAO, 'data': data,
                     'criada': r.DATA_CRIACAO.date().isoformat() if not pd.isna(r.DATA_CRIACAO) else None,
                     'al_os': r.ALIMENTADOR, 'metodo': metodo, 'km_desc': det.get('km_desc') if isinstance(det, dict) else None,
                     'm': round(sum(R.m[s] for s in ss), 1), 'vaos': ss})
    log('OS de faixa: %d (localizadas %d)' % (len(regs), sum(1 for x in regs if x['vaos'])))
    return regs


RX_EQ_IN = r'^[A-Z]{2,4}-IN'       # equipes de inspeção: o "IN" no meio do código (ETO-INAR01, ETO-INPA02...)


def os_status_dir():
    """A OS_STATUS mais nova que o robo_bases.py achou (gis/os_status.txt); senão a de sempre."""
    return acha_os_dir()


def insp_equipes(R, log=print):
    """(04/12/2026, pedido do dono: "use para inspeção todas as OS executadas da base OS Status das equipes que têm IN
    no meio, ex. ETO INAR") as OS EXECUTADAS das equipes ETO-IN.. (qualquer esquema) de 2022 em diante, localizadas nos
    vãos do GIS: a de inspeção (INSP - ...) cobre o bloco do ELEMENTO (do ativo até a próxima chave; ELEMENTO = o próprio
    alimentador: ele inteiro); as outras (corretivas que a equipe fez), os vãos da estrutura. Devolve
    {al: {'os': [{os, os_completa, eq, data, crit}], 'por_s': {vão: [índices em os]}}}."""
    import duckdb
    import pandas as pd
    d = os_status_dir()
    arq = (os.path.join(d, '*.parquet') if os.path.isdir(d) else d).replace(os.sep, '/')
    df = duckdb.connect().execute(
        "select NUMERO_OS, DESCRICAO_OS, ALIMENTADOR, ESTRUTURA, ELEMENTO, ABRANGENCIA, MONT_ABRANGENCIA, DESCESQUEMA, "
        "SITUACAO, DATA_CRIACAO, INICIO_EXEC, FIM_EXEC from " + G.os_status_sql() + " where SITUACAO = 'EXECUTADA' "
        "and regexp_matches(trim(NUMERO_OS), ?)", [arq, RX_EQ_IN]).df()
    for c in ('DATA_CRIACAO', 'INICIO_EXEC', 'FIM_EXEC'):
        df[c] = pd.to_datetime(df[c], errors='coerce')
    por_al_s = collections.defaultdict(lambda: collections.defaultdict(set))
    lst = collections.defaultdict(list)
    vistos, n_loc, n_tot, ate = {}, 0, 0, ''
    vaos_do_al = collections.defaultdict(list)          # (revisão 04/12) uma vez só, não a cada OS (era lento)
    for s, a_ in enumerate(R.al):
        vaos_do_al[a_].append(s)
    for r in df.itertuples(index=False):
        if str(r.DESCESQUEMA or '').rstrip().upper().endswith('- SE'):   # OS de subestação não é inspeção de rede
            continue
        data = GF.data_exec(r.INICIO_EXEC, r.FIM_EXEC, r.DATA_CRIACAO)
        if not data or int(data[:4]) < GF.ANO_MIN_FAIXA:
            continue
        al = str(r.ALIMENTADOR or '').strip()
        num = re.sub(r'\s+', ' ', str(r.NUMERO_OS).strip())
        if not al or (al, num) in vistos:
            continue
        n_tot += 1
        ate = max(ate, data)
        esq = str(r.DESCESQUEMA or '')
        elem = str(r.ELEMENTO or '').strip()
        if elem == al and esq.startswith('INSP'):          # só a INSPEÇÃO do alimentador cobre ele inteiro
            ss = list(vaos_do_al.get(al, ()))
        elif elem == al:                                   # corretiva da equipe IN com ELEMENTO = alimentador: sem ponto, fica fora
            ss = []
        else:
            try:
                ss, _, _ = GF.localiza(R, r, '' if esq.startswith('INSP') else 'PONTOS DA OS DE INSPECAO')
            except Exception:
                ss = []
        ss = [s for s in ss if R.al[s] == al] or list(ss)
        tipo = re.sub(r'^INSP\s*-\s*(INSPE[CÇ][AÃ]O\s+)?', '', GF.sem_acento(esq).strip()) or esq
        k = len(lst[al])
        vistos[(al, num)] = k
        lst[al].append({'os': num.split(' ', 1)[-1], 'os_completa': num, 'eq': num.split(' ')[0], 'data': data, 'crit': tipo[:40]})
        for s in ss:
            por_al_s[R.al[s]][s].add((al, k))
        n_loc += bool(ss)
    out = {}
    for al in set(lst) | set(por_al_s):
        out[al] = {'os': lst.get(al, []), 'por_s': {}, 'ate': ate}
    # um vão de outro alimentador (a OS citou um ativo vizinho) leva as OS para a lista daquele alimentador
    for al_v, m in por_al_s.items():
        dst = out[al_v]
        for s, ks in m.items():
            idx = []
            for (al_o, k) in ks:
                if al_o == al_v:
                    idx.append(k)
                else:
                    o = lst[al_o][k]
                    key = ('_x', o['os_completa'])
                    j = dst.setdefault('_x', {}).get(o['os_completa'])
                    if j is None:
                        j = len(dst['os'])
                        dst['os'].append(o)
                        dst['_x'][o['os_completa']] = j
                    idx.append(j)
            dst['por_s'][s] = sorted(set(idx))
    for v in out.values():
        v.pop('_x', None)
    log('inspeção (equipes IN, OS_STATUS %s): %d OS executadas desde %d, %d localizadas nos vãos; base até %s'
        % (os.path.basename(d.rstrip('/\\')), n_tot, GF.ANO_MIN_FAIXA, n_loc, ate))
    return out


def escreve_insp_txt(R, INSP, log=print):
    """site/dados/redes/inspecao.txt (a camada Inspeção do estado) pelas OS das equipes IN: por alimentador, os vãos T1, T2 e
    T3 agrupados pela classe e pelos anos das inspeções (o mais recente primeiro), como o leitor do mapa-sat-to.js (leCamada)
    espera. (09/12, pedido do João: "na inspeção não tá filtrando T3") a 5ª coluna da linha I é a classe (T1/T2/T3), a mesma
    dos arquivos dos selecionados (dados/redes/sel/): os botões de classe do mapa geral e do alimentador filtram por ela."""
    cod = GF.Codificador(R.srs)
    anos_tot, linhas = set(), []
    for al in sorted(INSP):
        Q = INSP[al]
        grupos = collections.defaultdict(list)
        for s, ks in Q['por_s'].items():
            if R.al[s] != al or R.tt[s] not in ('1', '2', '3'):
                continue
            an = tuple(sorted({int(Q['os'][k]['data'][:4]) for k in ks}, reverse=True))
            grupos[(an, 'T' + R.tt[s])].append(s)
        if not grupos:
            continue
        linhas.append('A\t' + al)
        for (an, cl), ss in sorted(grupos.items(), reverse=True):
            g = cod.linhas([R.geo[s] for s in ss])
            if g:
                anos_tot.update(an)
                linhas.append('I\t%s\t%d\t%s\t%s' % (','.join(map(str, an)), round(sum(R.m[s] for s in ss)), g, cl))
    arq = os.path.join(SITE, 'dados', 'redes', 'inspecao.txt')
    with open(arq + '.tmp', 'w', encoding='utf-8', newline='\n') as f:
        f.write('#' + json.dumps({'v': 1, 'anos': sorted(anos_tot, reverse=True), 'prec': GF.PREC, 'classe': True,
                                   'fonte': 'OS_STATUS: OS executadas das equipes ETO-IN (gis/gera_trechos_al.py); classe do vão na 5ª coluna'}) + '\n')
        f.write('\n'.join(linhas) + '\n')
    os.replace(arq + '.tmp', arq)
    log('inspecao.txt: %d alimentadores, %.0f KB' % (sum(1 for l in linhas if l[0] == 'A'), os.path.getsize(arq) / 1024))


class Trechos:
    """Os trechos de um alimentador (índices dos vãos do GIS)."""

    def __init__(self, R, al, ss, cls, ef):
        self.R, self.al = R, al
        meus = set(ss)
        # vão repetido no GIS (outro vão entre os mesmos dois postes, como o by-pass do religador): entra uma vez só
        par, fica = {}, []
        for s in sorted(ss, key=lambda s: (R.dist[s], s)):
            if R.n1[s] == R.n2[s]:
                continue
            a_, b_ = R.pp[s] if R.pp[s][0] and R.pp[s][1] else (R.n1[s], R.n2[s])
            k = (str(a_), str(b_)) if str(a_) < str(b_) else (str(b_), str(a_))
            if k in par:
                continue
            par[k] = s
            fica.append(s)
        meus = set(fica)
        self.n_rep = len(ss) - len(fica)
        # árvore só dos vãos que ficam: o pai é o 1º de cima que ficou
        def pai_de(s):
            p, k = R.span_pai[s], 0
            while p is not None and p not in meus and k < 50:
                p, k = R.span_pai[p], k + 1
            return p if p in meus else None
        filhos = collections.defaultdict(list)
        raizes = []
        self.pai = {}
        for s in fica:
            p = pai_de(s)
            self.pai[s] = p
            if p is None:
                raizes.append(s)
            else:
                filhos[p].append(s)
        for p in filhos:
            filhos[p].sort(key=lambda s: (R.dist[s], s))
        raizes.sort(key=lambda s: (R.dist[s], s))
        # trecho de cada vão: a ZONA do dispositivo que abriu a classe dele (descendo do DJ, o último religador e a última
        # chave fusível que valeram): T1 um só; T2 = a zona de cada religador (as partes dela que o caminho T1 intermunicipal
        # separa continuam o mesmo trecho, como a cor); T3 = a zona de cada chave fusível. Sem dispositivo acima (pedaço
        # sem ligação no GIS, ou a classe mudou sem chave), a zona é a do pedaço
        tr = {}                                     # vão -> índice do trecho
        T = []                                      # [classe, vão de começo, trecho pai, dispositivo, tipo]
        chave_z = {}                                # (classe, vão do dispositivo ou do começo) -> índice do trecho
        ordem = []                                  # vãos na ordem da árvore (de cima para baixo)
        pilha = [(s, None, None) for s in reversed(raizes)]
        while pilha:
            s, d2, d3 = pilha.pop()
            ordem.append(s)
            c = cls[s]
            p = self.pai[s]
            e = ef[0][s]
            if e == 'RL':
                d2 = s                              # (o religador abre T2 mesmo dentro de T3, e no caminho T1 a zona dele começa)
                d3 = None
            if e == 'FU' and c == 'T3':
                d3 = s
            if c == 'T1':
                z = ('T1', None)
            elif c == 'T2':
                if d2 is None:
                    d2 = ('raiz', s)
                z = ('T2', d2)
            else:
                if d3 is None:
                    d3 = ('raiz', s)
                z = ('T3', d3)
            k = chave_z.get(z)
            if k is None:
                dv = z[1] if isinstance(z[1], int) else None
                s0 = dv if dv is not None else s
                if c == 'T1':
                    tipo, nome = 'DJ', None
                elif dv is not None:
                    tipo, nome = ef[0][dv], ef[1][dv]
                else:
                    tipo, nome = ('classe' if p is not None else 'raiz'), None
                pz = self.pai.get(s0, p) if dv is not None else p
                k = chave_z[z] = len(T)
                T.append([c, s0, tr.get(pz) if pz is not None else None, nome, tipo])
            tr[s] = k
            for f in reversed(filhos[s]):
                pilha.append((f, d2, d3))
        for t in T:                                 # (o trecho de cima do dispositivo que fica no próprio trecho)
            if t[2] is not None and T[t[2]] is t:
                t[2] = None
        self.tr, self.T, self.ordem = tr, T, ordem
        # nomes: na ordem da distância do DJ até o começo de cada trecho
        nomes = [None] * len(T)
        for c in ('T2', 'T3'):
            ks = sorted((k for k, t in enumerate(T) if t[0] == c), key=lambda k: (R.dist[T[k][1]] - R.m[T[k][1]], T[k][1]))
            # (o vão do dispositivo pode ficar fora do alimentador ou da árvore: a distância é a dele no GIS)
            for i, k in enumerate(ks):
                nomes[k] = '%s-%s' % (c, letras(i))
        for k, t in enumerate(T):
            if t[0] == 'T1':
                nomes[k] = 'T1'
        self.nomes = nomes
        # sequência da rede: a ordem em que cada trecho aparece descendo a árvore (o tronco antes)
        seq, vis = [], set()
        for s in ordem:
            k = tr[s]
            if k not in vis:
                vis.add(k)
                seq.append(k)
        self.seq = {k: i for i, k in enumerate(seq)}


def fase_de(f):
    f = re.sub(r'[^ABC]', '', str(f or '').upper())
    return 'trifásico' if len(set(f)) >= 3 else 'bifásico' if len(set(f)) == 2 else 'monofásico' if f else ''


# (08/12, pedido do dono: "quero ver essas informações no ativo ou trecho") a fase de cada vão vai para o site em corridas
# (vf: 3 trifásico, 2 bifásico, 1 monofásico, 0 sem dado), com os metros de cada fase por trecho e a fase do vão que sai
# de cada chave (o que ela alimenta)
FASE_COD = {'trifásico': 3, 'bifásico': 2, 'monofásico': 1}


def main():
    a = sys.argv[1:]
    so = set(a[a.index('--als') + 1].split(',')) if '--als' in a else None
    saida = os.path.abspath(a[a.index('--saida') + 1]) if '--saida' in a else SAIDA
    t0 = time.time()
    log = lambda *x: print('[%4.0fs]' % (time.time() - t0), *x, flush=True)
    base = G.pasta_gpkg()
    if not base:
        raise SystemExit('Não achei a base GIS.')
    # (antes da Rede, para não somar no pico de memória) DEC/FEC por ocorrência, Lente por alimentador, localidade das chaves
    dfpool, dfinfo = decfec_por_ocorrencia(log)
    df_d0 = dt.date.fromisoformat(dfinfo['d0']) if dfinfo else None
    LI = le_window(os.path.join(SITE, 'dados', 'lente-imagem.js'), 'LENTE_IMAGEM') or {}
    lente = LI.get('al') or {}
    cam_l = [a[a.index('--lentes') + 1]] if '--lentes' in a else LENTES_XLSX
    lt_at, lt_al, lt_info = lentes_por_ativo(cam_l, log)
    import sqlite3
    con = sqlite3.connect('file:%s?mode=ro' % os.path.join(base, 'rede_gsa_eto.gpkg').replace(os.sep, '/'), uri=True)
    local = {r[0]: str(r[1] or '').strip() for r in con.execute('select Name, Localidade from equipamentos_isolacao')}
    con.close()
    R = GF.Rede(base)
    log('rede pronta')
    # a classe de cada vão (a do classes_vao.json, já aplicada na topologia; conferida aqui)
    cls = ['T' + (t if t in ('1', '2', '3') else '3') for t in R.tt]
    with open(G.CLASSES_VAO, encoding='utf-8') as f:
        cv = json.load(f)
    cv_ger, cvv = cv.get('gerado', ''), cv.get('vaos', {})
    dif = sum(1 for s in range(len(R.vid)) if str(R.vid[s]) in cvv and cvv[str(R.vid[s])] != cls[s])
    log('classes_vao.json (%s): %d vãos; diferentes da topologia: %d' % (cv_ger, len(cvv), dif))
    del cv, cvv
    import classifica_regras as CR                    # (depois da Rede: ele liga ARGOS_SEM_CLASSES ao ser importado)
    os.environ.pop('ARGOS_SEM_CLASSES', None)
    caps = CR.le_caps(base)
    ef = CR.efeitos(R, caps)
    cc = sqlite3.connect('file:%s?mode=ro' % os.path.join(base, 'rede_gsa_complementares.gpkg').replace(os.sep, '/'), uri=True)
    MUN = CR.Poligonos(cc, 'municipios_gsa')
    cc.close()
    log('dispositivos: RL %d, FU %d' % (sum(1 for e in ef[0] if e == 'RL'), sum(1 for e in ef[0] if e == 'FU')))
    sol_al, sol_info = solicitacoes_2526(R, log)
    regs = [] if '--sem-os' in a else os_de_faixa(R, log)
    INSP = {} if '--sem-os' in a else insp_equipes(R, log)
    os_do_vao = collections.defaultdict(list)
    for k, o in enumerate(regs):
        for s in o['vaos']:
            os_do_vao[s].append(k)
    hoje = dt.date.today().isoformat()
    lt_usados = set()
    try:
        with open(os.path.join(SITE, 'dados', 'alimentadores_gis.json'), encoding='utf-8') as f:
            no_mapa = set(json.load(f).get('no_mapa') or [])
    except (OSError, ValueError):
        no_mapa = set()
    pags = set(os.listdir(os.path.join(SITE, 'alimentadores')))
    por_al = collections.defaultdict(list)
    for s, al in enumerate(R.al):
        por_al[al].append(s)
    als = sorted((no_mapa | pags) & set(por_al)) if not so else sorted(so & set(por_al))
    # chaves por alimentador (para o nome, o poste e o ponto do começo de cada trecho)
    os.makedirs(saida, exist_ok=True)
    indice = {}
    tot = collections.Counter()
    ll_no = {}

    def ll(n):
        if n not in ll_no:
            ll_no[n] = G.para_ll(R.srs, *R.xy[n])
        return ll_no[n]
    for al in als:
        TT = Trechos(R, al, por_al[al], cls, ef)
        if not TT.T:
            continue
        pasta = os.path.join(SITE, 'alimentadores', al)
        D0 = le_js(os.path.join(pasta, 'dados.js')) or {}
        # vãos na ordem da árvore, cada um da ponta de cima para a de baixo
        js = TT.ordem
        J = {s: j for j, s in enumerate(js)}
        nos, nidx, postes = [], {}, []

        def no(n, s, lado):
            if n not in nidx:
                nidx[n] = len(nos)
                nos.append(n)
                postes.append(R.pp[s][lado] or '')
            return nidx[n]
        va, vb, vt, vid, vm, vf = [], [], [], [], [], []
        for s in js:
            up = R.up[s]
            ladoA = 0 if up == R.n1[s] else 1
            na, nb = (R.n1[s], R.n2[s]) if ladoA == 0 else (R.n2[s], R.n1[s])
            va.append(no(na, s, ladoA))
            vb.append(no(nb, s, 1 - ladoA))
            vt.append(TT.tr[s])
            vf.append(FASE_COD.get(fase_de(R.fase[s]), 0))
            vid.append(int(R.vid[s]) if str(R.vid[s]).isdigit() else R.vid[s])
            vm.append(round(R.m[s] * 10))
        pts = [(round(ll(n)[0] * PREC), round(ll(n)[1] * PREC)) for n in nos]
        # trechos
        ext = collections.Counter()
        qtd = collections.Counter()
        fases = collections.defaultdict(collections.Counter)
        vs_tr = collections.defaultdict(list)
        for j, s in enumerate(js):
            k = TT.tr[s]
            ext[k] += R.m[s]
            qtd[k] += 1
            fases[k][fase_de(R.fase[s])] += R.m[s]
            vs_tr[k].append(j)
        filhos = collections.defaultdict(list)
        for k, t in enumerate(TT.T):
            if t[2] is not None and t[2] != k:
                filhos[t[2]].append(k)
        trechos = []
        principais, fusiveis = [], []
        for k, (c, s0, kp, disp, tipo) in enumerate(TT.T):
            n0 = R.up[s0]
            la, lo = ll(n0)
            pz = R.pp[s0][0 if R.up[s0] == R.n1[s0] else 1] or ''
            if c == 'T1':
                ini, itp = 'DJ ' + al, 'DJ'
            elif disp:
                ini, itp = disp, tipo
            else:
                ini, itp = ('derivação (muda a classe)' if tipo == 'classe' else 'início sem ligação no GIS'), tipo
            vj = vs_tr[k]
            meio = js[vj[len(vj) // 2]] if vj else s0
            ml = ll(R.n2[meio] if R.up[meio] == R.n1[meio] else R.n1[meio])
            fz = max(fases[k], key=lambda x: fases[k][x]) if fases[k] else ''
            ci = R.chave_info.get(disp) if disp and c != 'T1' else None
            loc = (local.get(disp) if ci else '') or MUN.onde(la, lo) or ''
            tr_ = {'nome': TT.nomes[k], 'inicio': ini, 'inicio_tipo': itp, 'inicio_poste': pz,
                   'pai': TT.nomes[kp] if kp is not None else None, 'ext': round(ext[k], 1),
                   'ordem': TT.seq.get(k, k), 'fase': fz, 'rotulo': [round(ml[0], 5), round(ml[1], 5)],
                   'll': [round(la, 6), round(lo, 6)], 'loc': loc,
                   'fases': {f: round(m) for f, m in sorted(fases[k].items(), key=lambda x: -x[1]) if f and m >= 0.5}}
            if ci:
                tr_['sub'] = ci[4]
                if caps.get(disp):
                    tr_['elo'] = caps[disp]
            # lentes do ativo que abre o trecho (o DJ do T1: pelo código do alimentador), senão as do alimentador
            ka = G.chave(al if c == 'T1' else disp) if (c == 'T1' or disp) else ''
            if ka and ka in lt_at:
                v_, o_ = lt_at[ka], 'a'
            elif al in lt_al:
                v_, o_ = lt_al[al], 'al'
            elif isinstance(lente.get(al), int):
                v_, o_ = [lente[al], None, None], 'al'
            else:
                v_, o_ = [None, None, None], 's'
            tr_['li'] = [v_[0] or 0, v_[1] or 0, v_[2] or 0, o_]
            tot['li_' + o_] += 1
            if o_ == 'a':
                lt_usados.add(ka)
            trechos.append(tr_)
            if itp == 'RL' or c == 'T1':
                principais.append({'nome': ini, 't': 'DJ' if c == 'T1' else 'RL', 'lat': round(la, 6), 'lon': round(lo, 6), 'poste': pz, 'trecho': TT.nomes[k],
                                   'fase': fase_de(R.fase[s0])})
            elif itp == 'FU':
                fusiveis.append([round(la, 6), round(lo, 6), ini, TT.nomes[k], fase_de(R.fase[s0])])
        # ---- limpeza de faixa (OS do OS_STATUS nos vãos do GIS) ----
        ks = sorted({k for s in js for k in os_do_vao.get(s, ())} | {k for k, o in enumerate(regs) if o['al_os'] == al and not o['vaos']},
                    key=lambda k: (regs[k]['data'] or regs[k]['criada'] or '', regs[k]['os']))
        pos = {k: i for i, k in enumerate(ks)}
        lp_os = []
        for k in ks:
            o = regs[k]
            lp_os.append({'os': o['os'].split(' ', 1)[-1], 'os_completa': o['os'], 'sit': o['sit'], 'data': o['data'], 'criada': o['criada'],
                          'al_os': o['al_os'], 'metodo': (o['metodo'] or '') + ' (GIS)', 'km_desc': o['km_desc'], 'm': o['m']})
            # (sem a descrição da OS nem a obra: o painel não usa, e a descrição pode trazer nome de fazenda/pessoa)
        lp_v = {}
        for j, s in enumerate(js):
            kk = sorted({pos[k] for k in os_do_vao.get(s, ()) if k in pos})
            if kk:
                lp_v[str(vid[j])] = kk
        com = {k for v in lp_v.values() for k in v}
        lp = {'regra_anos': GF.REGRA, 'fonte': 'OS_STATUS + GIS (gis/gera_faixa_gis.py: a cobertura do faixa.txt)', 'gerado': hoje,
              'equipes': list(GF.EQUIPES), 'os': lp_os, 'vaos': lp_v, 'sem_local': [i for i in range(len(lp_os)) if i not in com]}
        # ---- NAE (a Crítica do dados.js, no vão pelo ativo ou pelo ponto: o casamento do gera_nae) ----
        N0 = D0.get('nae') or {}
        nae = {'meses': N0.get('meses') or [], 'oc': [], 'ext': []}
        res_nae = collections.Counter()
        res_df = collections.Counter()
        for campo_l in ('oc', 'ext'):
            for o in N0.get(campo_l) or []:
                s, como = None, ''
                for campo in ('ativo', 'prob'):
                    kk = G.chave(o.get(campo))
                    if not kk or kk not in R.ativo:
                        continue
                    r_ = GF.no_do_ativo(R, kk, al)
                    if not r_:
                        continue
                    n, tp, b, aberta, al_r = r_
                    if al_r != al:
                        continue
                    sx = R.saidas(n, b, al) or [x for x in R.adj.get(n, ()) if R.al[x] == al]
                    sx = [x for x in sx if x in TT.tr] or sx
                    if sx:
                        s, como = min(sx, key=lambda x: (R.dist[x], x)), 'ativo'
                        break
                if s is None and o.get('lonlat') and o['lonlat'][0] is not None:
                    x, y = GF.ll_utm(o['lonlat'][1], o['lonlat'][0])
                    n, d = R.gnos.perto(x, y, 150.0, lambda v: any(R.al[t] == al for t in R.adj.get(v, ())))
                    if n is not None:
                        sx = [t for t in R.adj.get(n, ()) if R.al[t] == al]
                        sx = [t for t in sx if t in TT.tr] or sx
                        s, como = min(sx, key=lambda x: (R.dist[x], x)), 'ponto'
                while s is not None and s not in TT.tr:       # (vão repetido: o de cima que ficou)
                    s = R.span_pai[s]
                q = {k2: o.get(k2) for k2 in ('mes', 'dia', 'col', 'abr', 'ativo', 'causa', 'sub', 'prog', 'cons', 'dur', 'lonlat', 'de') if o.get(k2) is not None}
                q['trecho'] = TT.nomes[TT.tr[s]] if s is not None else None
                q['trecho_antigo'] = o.get('trecho')
                q['casou'] = como or 'sem'
                res_nae[como or 'sem'] += 1
                # DEC/FEC da ocorrência (a do priorizador antigo com o mesmo dia, consumidores, duração e marca coletiva;
                # primeiro a do mesmo trecho antigo), sem usar a mesma duas vezes
                d_ = dia_nae(o, df_d0) if df_d0 else None
                cs = dfpool.get(al, {}).get((d_, o.get('cons'), o.get('dur'), 1 if o.get('col') else 0)) if d_ is not None else None
                if cs:
                    ta = o.get('trecho')
                    i_ = next((i for i, x in enumerate(cs) if x['n'] == ta), None)
                    if i_ is None:
                        i_ = next((i for i, x in enumerate(cs) if ta in x['ants']), 0)
                    x = cs.pop(i_)
                    if x['df'] is not None:
                        q['df'] = [round(x['df'][0], 6), round(x['df'][1], 6)]
                        if x['xp']:
                            q['xp'] = 1
                        res_df['com'] += 1
                    else:
                        res_df['critica_sem'] += 1
                else:
                    res_df['fora_do_antigo'] += 1
                nae[campo_l].append(q)
        # ---- solicitações do app de 2025-26: o Ativo Inicial no vão (como a NAE: o vão que sai dele), senão o ponto ----
        sol_tr = collections.defaultdict(list)
        for (i_s, n_s, b_s, pt) in sol_al.get(al, ()):
            s = None
            if n_s is not None:
                sx = R.saidas(n_s, b_s, al) or [x for x in R.adj.get(n_s, ()) if R.al[x] == al]
                sx = [x for x in sx if x in TT.tr] or sx
                if sx:
                    s = min(sx, key=lambda x: (R.dist[x], x))
            if s is None and pt and pt[0] is not None:
                x, y = GF.ll_utm(pt[0], pt[1])
                n, d = R.gnos.perto(x, y, 150.0, lambda v: any(R.al[t] == al for t in R.adj.get(v, ())))
                if n is not None:
                    sx = [t for t in R.adj.get(n, ()) if R.al[t] == al]
                    sx = [t for t in sx if t in TT.tr] or sx
                    if sx:
                        s = min(sx, key=lambda x: (R.dist[x], x))
            while s is not None and s not in TT.tr:
                s = R.span_pai[s]
            if s is None:
                tot['sol_sem'] += 1
                continue
            sol_tr[TT.tr[s]].append(i_s)
            tot['sol_casadas'] += 1
        for k_, l_ in sol_tr.items():
            trechos[k_]['sol'] = sorted(set(l_))
        # ---- inspeção (vãos do inspecao.js, do dados.js para o GIS) e manutenção (poste da OS) ----
        I0 = le_js(os.path.join(pasta, 'inspecao.js'))
        M0 = le_js(os.path.join(pasta, 'manutencao.js'))
        ins = None
        Q = INSP.get(al)
        if Q is None and INSP:                              # (revisão 04/12) sem OS das equipes IN: 0 km, não 'sem dados'
            Q = {'os': [], 'por_s': {}, 'ate': max((q['ate'] for q in INSP.values()), default='')}
        if Q is not None:                                   # (04/12) as OS das equipes IN do OS_STATUS (insp_equipes)
            iv = {}
            for j, s in enumerate(js):
                kk = Q['por_s'].get(s)
                if kk:
                    iv[str(vid[j])] = kk
            ins = {'fonte': 'OS_STATUS: OS executadas das equipes de inspeção (ETO-IN..) desde %d, nos vãos do GIS' % GF.ANO_MIN_FAIXA,
                   'gerado': hoje, 'base_ate': Q['ate'], 'os': Q['os'], 'vaos': iv}
            tot['insp_vaos_casados'] += len(iv)
        elif I0 and D0.get('vaos') and not INSP:
            pp_j = {}
            for j, s in enumerate(js):
                a_, b_ = R.pp[s]
                if a_ and b_:
                    pp_j.setdefault((a_, b_) if a_ < b_ else (b_, a_), j)
            gr = None
            velho = {}
            for v in D0['vaos']:
                p1, p2 = str(v[6]), str(v[7])
                k2 = (p1, p2) if p1 < p2 else (p2, p1)
                if k2 in pp_j:
                    velho[str(v[5])] = pp_j[k2]
                    continue
                if str(v[5]) not in (I0.get('vaos') or {}):
                    continue
                if gr is None:
                    gr = GF.Grade(25.0)
                    for j, s in enumerate(js):
                        (x1, y1), (x2, y2) = R.xy[R.n1[s]], R.xy[R.n2[s]]
                        nn = max(1, int(math.hypot(x2 - x1, y2 - y1) // 10))
                        for i in range(nn + 1):
                            gr.poe(x1 + (x2 - x1) * i / nn, y1 + (y2 - y1) * i / nn, j)
                x, y = GF.ll_utm((v[0] + v[2]) / 2, (v[1] + v[3]) / 2)
                j, d = gr.perto(x, y, 12.0)
                if j is not None:
                    velho[str(v[5])] = j
            iv = {}
            for vid0, kk in (I0.get('vaos') or {}).items():
                j = velho.get(vid0)
                if j is not None:
                    iv.setdefault(str(vid[j]), set()).update(kk)
            ins = {'fonte': I0.get('fonte'), 'gerado': I0.get('gerado'), 'base_ate': I0.get('base_ate'),
                   'os': [{k2: o.get(k2) for k2 in ('os', 'os_completa', 'eq', 'data', 'crit')} for o in I0.get('os') or []],
                   'vaos': {k2: sorted(v) for k2, v in iv.items()}}
            tot['insp_vaos_antes'] += len(I0.get('vaos') or {})
            tot['insp_vaos_casados'] += sum(1 for k2 in (I0.get('vaos') or {}) if k2 in velho)
        man = None
        if M0 and isinstance(M0.get('os'), list):
            nos_al = None
            lst = []
            for o in M0['os']:
                j = None
                p = str(o.get('poste') or '')
                for n in R.nos_poste.get(p, ()):
                    sp = R.pred.get((al, n))
                    if sp is not None and sp in J:
                        j = J[sp]
                        break
                    sx = [x for x in R.sai.get((al, n), []) if x in J]
                    if sx:
                        j = J[sx[0]]
                        break
                if j is None and o.get('ll') and o['ll'][0] is not None:
                    x, y = GF.ll_utm(o['ll'][0], o['ll'][1])
                    n, d = R.gnos.perto(x, y, 100.0, lambda v: any(R.al[t] == al and t in J for t in R.adj.get(v, ())))
                    if n is not None:
                        sx = [t for t in R.adj.get(n, ()) if R.al[t] == al and t in J]
                        if sx:
                            j = J[min(sx, key=lambda x: (R.dist[x], x))]
                q = {k2: o.get(k2) for k2 in ('os', 'os_completa', 'sit', 'tipo', 'crit', 'criada', 'limite', 'exec', 'eq', 'poste', 'll') if o.get(k2) is not None}
                q['tr_argos'] = TT.nomes[vt[j]] if j is not None else None    # (o trecho novo; o leitor filtra por ele)
                q['tr_antigo'] = o.get('tr_argos')
                q['vao'] = vid[j] if j is not None else None
                tot['manut'] += 1
                tot['manut_casada'] += j is not None
                lst.append(q)
            man = {'fonte': M0.get('fonte'), 'gerado': M0.get('gerado'), 'base_ate': M0.get('base_ate'),
                   'situacao_ate': M0.get('situacao_ate'), 'os': lst}
        meta0 = D0.get('meta') or {}
        km = collections.Counter()
        nT = collections.Counter()
        for k, t in enumerate(TT.T):
            km[t[0]] += ext[k]
            nT[t[0]] += 1
        out = {'v': 2, 'al': al, 'gerado': hoje, 'classes': cv_ger, 'prec': PREC,
               'fonte': 'GIS vaos_mt (gis/gera_faixa_gis.Rede) + gis/classes_vao.json (classifica_regras.py)',
               'gerador': 'gis/gera_trechos_al.py',
               'meta': {'al': al, 'se': meta0.get('se'), 'se_nome': meta0.get('se_nome'), 'polo': meta0.get('polo'),
                        'resumo': {'extensao_m': round(sum(ext.values()), 1), 'trechos': len(TT.T),
                                   **{c: {'n': nT[c], 'm': round(km[c], 1)} for c in ('T1', 'T2', 'T3')},
                                   'repetidos_fora': TT.n_rep},
                        'lente': lente.get(al) if isinstance(lente.get(al), int) else None},
               'nota': {'decfec': dfinfo, 'lente': LI.get('fonte'), 'df': dict(res_df),
                        'lentes': {'fonte': ('%s · aba %s' % (lt_info['arquivo'], lt_info['aba'])) if lt_info else None,
                                   'filtro': 'linhas de 2025 e 2026', 'alimentador': LI.get('fonte')},
                        'sol': sol_info},
               'trechos': trechos, 'principais': principais, 'fusiveis': fusiveis,
               # vãos (na ordem da árvore): vb = nó de baixo (em delta do anterior; quase sempre 1), va = nó de cima (o nó de
               # baixo do vão anterior menos ele: 0 quando a linha continua), vt = trecho em corridas [trecho, quantos, ...],
               # vid = Id do vão no GIS (delta), vm = metros x10
               'nos': enc(pts), 'postes': [int(x) if str(x).isdigit() and not str(x).startswith('0') else x for x in postes],
               'vb': [vb[0]] + [vb[i] - vb[i - 1] for i in range(1, len(vb))],
               'va': [va[0]] + [vb[i - 1] - va[i] for i in range(1, len(va))],
               'vt': rle(vt), 'vf': rle(vf), 'vid': [vid[0]] + [vid[i] - vid[i - 1] for i in range(1, len(vid))], 'vm': vm,
               'nae': nae, 'limpeza': lp, 'inspecao': ins, 'manutencao': man}
        txt = 'window.ALREDE = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n'
        tmp = os.path.join(saida, al + '.js.tmp')
        with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
            f.write(txt)
        os.replace(tmp, os.path.join(saida, al + '.js'))
        indice[al] = {'n': len(TT.T), 'm': round(sum(ext.values())), 'km': {c: round(km[c]) for c in ('T1', 'T2', 'T3')},
                      'nae': dict(res_nae), 'df': dict(res_df), 'kb': round(len(txt.encode('utf-8')) / 1024)}
        tot['als'] += 1
        tot['vaos'] += len(js)
        tot['bytes'] += len(txt.encode('utf-8'))
        for c in ('T1', 'T2', 'T3'):
            tot['m_' + c] += km[c]
        for k2, v in res_nae.items():
            tot['nae_' + k2] += v
        for k2, v in res_df.items():
            tot['df_' + k2] += v
        if tot['als'] % 25 == 0:
            log('%d alimentadores (%s)' % (tot['als'], al))
            gc.collect()
    with open(os.path.join(saida, 'indice.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump({'gerado': hoje, 'classes': cv_ger, 'gerador': 'gis/gera_trechos_al.py', 'als': indice}, f, ensure_ascii=False, separators=(',', ':'))
    if INSP and so is None:
        escreve_insp_txt(R, INSP, log)
    log('lentes por ativo casadas: %d ativos distintos de %d da planilha' % (len(lt_usados), len(lt_at)))
    log('pronto: %s' % json.dumps({k: (round(v / 1000) if k.startswith('m_') else round(v / 1048576, 1) if k == 'bytes' else v) for k, v in tot.items()}, ensure_ascii=False))


if __name__ == '__main__':
    main()
