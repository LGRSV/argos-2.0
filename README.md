# ARGOS 2.0

Mapa e painel da rede de distribuição (Tocantins): alimentadores, classificação T1/T2/T3, vãos, OS executadas e SS.

- **Site (só leitura):** https://lgrsv.github.io/argos-2.0/site/
- **Bases completas (busca de ativos, UC, OS, vãos, SS):** baixe `bases-argos-2.0.zip` em *Releases*, extraia na raiz
  do repositório (cria `dados_locais/ARGOS/`) e rode `py -3 servidor.py` → http://localhost:8766/central/

Versão pública:
- sem iluminação pública;
- ativos do GIS só com o essencial (tipo, código, descrição, alimentador e posição) e o histórico de OS de cada um;
- nomes, telefones e CPF tirados dos textos livres de OS e SS (filtro automático: avise se escapar algum);
- UC aparece só pelo número.
