# (11/12, pedido do João: a busca de OS em lote não achava algumas OS) Completa o índice de OS do site (site/dados/os/<fatia>.json)
# com as OS do índice GIS local (tabela os do indice_gis.sqlite, de gera_os_gis.py) que ainda não estão nele.
# Só acrescenta: as que já estão (faixa, inspeção, manutenção, executada) ficam como estão. Canceladas ficam de fora.
# Base: EXECUTADA -> 'e'; as outras situações (criada, programada, a reprogramar...) -> 'a' (em aberto).
# Uso: py -3 gis/completa_os_site.py
import json, sqlite3, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import gis_lib as G

PASTA = Path(__file__).resolve().parent.parent / 'site' / 'dados' / 'os'

def fatia(k):                     # o mesmo hash de busca-ativo.js (fatiaOS)
    h = 0
    for c in k: h = (h * 31 + ord(c)) & 0xFFFFFFFF
    return format(h % 64, '02x')

fat = {}
for f in PASTA.glob('*.json'): fat[f.stem] = json.loads(f.read_text(encoding='utf-8'))
tem = {h[0] for d in fat.values() for v in d.values() for h in v}
db = sqlite3.connect(G.arquivo_indice())
novas = 0
for num, k, sit, al, criada, fim, lat, lon in db.execute(
        "select num, k, situacao, al, criada, fim, lat, lon from os where situacao <> 'CANCELADA' order by num"):
    if not k or num in tem: continue
    tem.add(num); novas += 1
    r = lambda x: None if x is None else round(x, 4)
    fat.setdefault(fatia(k), {}).setdefault(k, []).append(
        [num, al or '', 'e' if sit == 'EXECUTADA' else 'a', (fim if sit == 'EXECUTADA' else criada) or '', r(lat), r(lon)])
for f, d in fat.items():
    (PASTA / f'{f}.json').write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('novas', novas, 'total', len(tem))
