# Tira os trechos T3 de um faixa.txt gerado com --com-t3 (gera_faixa_gis.py) e grava site/dados/redes/faixa_t3.json:
# {"v": 3, "anos": {"2024": [[[lat, lon], ...], ...]}, "c": [linhas], "p": [linhas], "m": {"c": metros, "p": metros}}:
# as linhas de cada pedaço do T3 pelo ano da limpeza mais recente (trecho T3 sem pedaços: o ano da última limpeza do trecho)
# e, como no T1/T2, as linhas dos pedaços com OS criada ("c") e pendente ("p"), com os metros exatos de cada marca
# (a marca "cp" entra nas duas). O mapa (mapa-sat-to.js: faixaT3) desenha "c" tracejado e "p" pontilhado.
# "m_t3": metros de TODO o T3 do estado (com e sem limpeza: a soma da coluna de metros das linhas T dos trechos T3), para
# a legenda da Faixa mostrar o "Sem registro" do T3 (= m_t3 - o que tem ano de limpeza) (14/12/2026: aparecia "–" e a
# tabela somava ~36 mil km de uma rede de ~94 mil km).
# Uso: py -3 gis/faixa_t3_de_faixa.py caminho/faixa_com_t3.txt
import json
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, '..', 'site', 'dados', 'redes', 'faixa_t3.json')


def main(arq):
    st = {'esc': 1e4, 'la': 0, 'lo': 0}

    def pontos(s):
        out, i, n = [], 0, len(s)
        while i < n:
            vals = []
            for _ in range(2):
                v = sh = 0
                while True:
                    b = ord(s[i]) - 63
                    i += 1
                    v |= (b & 31) << sh
                    sh += 5
                    if b < 32:
                        break
                vals.append(~(v >> 1) if v & 1 else v >> 1)
            st['la'] += vals[0]
            st['lo'] += vals[1]
            out.append([round(st['la'] / st['esc'], 5), round(st['lo'] / st['esc'], 5)])
        return out

    def linhas(g):
        return [p for x in g.split(' ') if x for p in [pontos(x)] if len(p) > 1]

    anos, als, nt, m_t3 = {}, set(), 0, 0
    marcas, metros = {'c': [], 'p': []}, {'c': 0, 'p': 0}
    al, cls, pend = None, None, None   # pend: [linhas do trecho T3, ano da última limpeza, teve pedaço com ano]

    def fecha():
        if pend and not pend[2] and pend[1]:
            for l in pend[0]:
                anos.setdefault(str(pend[1]), []).append(l)

    for ln in open(arq, encoding='utf-8'):
        ln = ln.rstrip('\n')
        if not ln:
            continue
        if ln[0] == '#':
            try:
                st['esc'] = float(json.loads(ln[1:]).get('prec') or 1e4)
            except Exception:
                pass
            continue
        c = ln.split('\t')
        if c[0] == 'A':
            fecha()
            pend, al = None, c[1]
        elif c[0] == 'T':
            fecha()
            pend = None
            cls = c[2]
            g = c[7] if len(c) > 7 else ''
            ls = [] if g.startswith('!') else linhas(g)
            if g.startswith('!'):
                pontos(g[1:])
            if cls == 'T3':
                nt += 1
                als.add(al)
                m_t3 += int(c[5]) if len(c) > 5 and c[5].isdigit() else 0
                u = (c[4] or '')[:4]
                pend = [ls, int(u) if u.isdigit() else 0, False]
        elif c[0] == 'P':
            ls = linhas(c[4] if len(c) > 4 else '')
            if cls == 'T3':
                for x in ('c', 'p'):
                    if x in (c[2] if len(c) > 2 else ''):
                        marcas[x].extend(ls)
                        metros[x] += int(c[3]) if len(c) > 3 and c[3].isdigit() else 0
                a = c[1].split(',')[0] if c[1] else ''
                if a.isdigit():
                    if pend:
                        pend[2] = True
                    for l in ls:
                        anos.setdefault(a, []).append(l)
        elif c[0] == 'O':
            pass
    fecha()
    with open(SAIDA, 'w', encoding='utf-8') as f:
        json.dump({'v': 3, 'trechos_t3': nt, 'als': len(als), 'm_t3': m_t3, 'anos': anos, 'c': marcas['c'], 'p': marcas['p'], 'm': metros},
                  f, separators=(',', ':'))
    print('trechos T3', nt, 'alimentadores', len(als), 'km do T3 %.0f' % (m_t3 / 1000), {a: len(l) for a, l in sorted(anos.items())},
          os.path.getsize(SAIDA) // 1024, 'KB', 'criadas', len(marcas['c']), 'linhas', metros['c'] / 1000, 'km; pendentes',
          len(marcas['p']), 'linhas', metros['p'] / 1000, 'km')


if __name__ == '__main__':
    main(sys.argv[1])
