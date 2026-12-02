# Diagnóstico: quais áreas urbanas têm T1 chegando nelas (com a classificação atual) e quais não.
import collections
import os
import sqlite3
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import classifica_regras as _cr  # noqa: E402  (importa antes: ele liga ARGOS_SEM_CLASSES)
import gis_lib as G  # noqa: E402
import gera_faixa_gis as F  # noqa: E402
CR = _cr
Poligonos = CR.Poligonos
os.environ.pop('ARGOS_SEM_CLASSES', None)
G._CV = None

base = G.pasta_gpkg()
cc = sqlite3.connect('file:%s?mode=ro' % os.path.join(base, 'rede_gsa_complementares.gpkg').replace(os.sep, '/'), uri=True)
URB = Poligonos(cc, 'urbano_rural', 'Urbano')
R = F.Rede(base, log=lambda *a: None)
todas = sorted({p[0] for p in URB.p})
com_t1, com_rede = collections.Counter(), collections.Counter()
for s in range(len(R.vid)):
    for n in (R.n1[s], R.n2[s]):
        u = URB.onde(*G.para_ll(R.srs, *R.xy[n]))
        if u:
            com_rede[u] += 1
            if R.tt[s] == '1':
                com_t1[u] += 1
sem = [u for u in todas if com_rede[u] and not com_t1[u]]
print('áreas urbanas:', len(todas), '| com rede MT:', sum(1 for u in todas if com_rede[u]), '| sem T1:', len(sem))
print('sem T1:', sem)
print('sem rede MT dentro:', [u for u in todas if not com_rede[u]])
