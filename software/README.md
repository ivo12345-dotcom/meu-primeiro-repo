# ARLEQUIN · software

Código do sistema de navegação, energia e segurança do Arlequin (Jeanneau Melody 34).
O desenho está em `NAVEGACAO.md` (§11, "Software a bordo") e em `docs/superpowers/specs/`.
**A instalação no Pi, por ordem, está no `NAVEGACAO.md`, §11, "Instalar no Pi".** Aqui fica que
pasta é o quê, como se testa no portátil e o que cada plugin precisa no barco.

| Pasta | O que é | Vai para o Pi? |
|---|---|---|
| `arlequin-ecra/` | **Ecrã da roda**: painel web em `/arlequin-ecra/` (8 páginas + Noite) e o plugin que arruma as janelas OpenCPN/painel e leva o Diário ao `signalk-logbook`; `verificar-ecra/` mede o ecrã num Chromium | Sim |
| `signalk-arlequin-rota/` | **Melhor rota**: o cálculo (3a), o plano para terra pelo Telegram (3b-1) e o acompanhamento a navegar (3b-2); `dados/` tem a costa, as zonas e os destinos | Sim |
| `signalk-arlequin-porto/` | **Barco parado e Telegram**: fumo, porão, bomba, fuga de gasóleo, intrusão, deriva do ponto de amarração; comandos e alarmes pelo bot | Sim |
| `signalk-arlequin-caixanegra/` | **Caixa negra**: grava tudo desde o 1.º dia (bruto, tabela de 10 em 10 s, saídas) para a AI; avisa quando o portátil passa a bateria e enquanto o Windows estiver programado para o adormecer a bateria (só lê, nunca muda a definição) | Sim |
| `signalk-arlequin-ia/` + `arlequin-ia/` | **AI a bordo**: o plugin (previsões guardadas, treino, o cartão do Diário) e o pacote Python que treina os modelos | Sim |
| `signalk-arlequin-energia/` | Alarmes das baterias AGM (55 % / 85 % / 50 % / bateria do motor) e as cargas pelo motor | Sim |
| `signalk-arlequin-ais/` | Alarme de colisão AIS no servidor (o mesmo `cpa.js` do ecrã), com limites por tipo de alvo e zonas de porto (NAVEGACAO, "AIS: quando apita"; os números mudam-se na configuração do plugin) | Sim |
| `signalk-arlequin-gasoleo/` | Gasóleo pela sonda original (ADS1115): calibração, reserva ≤ 40 L, fuga, consumo anormal, abastecimentos | Sim |
| `signalk-arlequin-agua/` | Água doce pelas pedaladas das bombas de pé: Enchi, calibrar a bomba, aviso ≤ 20 %, dias que faltam | Sim |
| `signalk-arlequin-j1939/` | Motor D1-20B pelo J1939 do MDI: rotações, horas, temperaturas, tensão, consumo, alarmes, estado da ligação, descoberta da PGN 65417. Três fontes: `candump` (adaptador CAN no Pi), `caixa` (as caixas ESP32, no portátil) e `simulador` | Sim |
| `signalk-arlequin-caixas/` | **As caixas ESP32** (o sistema no portátil): lê o que a caixa 1 manda pelo cabo USB e põe no SignalK a velocidade na água (roda do log), o vento aparente, a proa, o adornamento e o caimento (sensor BNO085), o bloco do movimento para a caixa negra, o estado das duas caixas e as tramas do motor para o plugin do motor. Leva à caixa 2, assinadas e pelo rádio, as ordens de LIGAR e PARAR o motor que o ecrã pede (`lib/assinatura.js`, `lib/ordens.js`), e faz as contas do barómetro quando a caixa 1 o tiver ligado (`lib/barometro.js`; opção `barometro`, desligada por omissão). As calibrações estão na configuração do plugin. Também procura a porta USB do B330 (AIS e GPS) e passa as frases dele à entrada `b330` do servidor (`lib/b330.js`) | Sim (com as caixas) |
| `bordo/` | **O SignalK do portátil a bordo**, com as duas caixas e sem simulador: o modelo da configuração (`modelo/`), o `preparar.js` (que cria a pasta do barco e a do ensaio) e os comandos. Ver "No portátil a bordo, com as duas caixas" | **Não** (é o portátil) |
| `caixas/` | **O programa das duas placas ESP32** (caixa 1, instrumentos; caixa 2, motor: só escuta a linha de dados e tem os dois relés de LIGAR e PARAR) e os ensaios que correm com as placas ligadas ao portátil. Ver `caixas/README.md` | **Não** (grava-se nas placas) |
| `ferramentas/caixa-a-fingir/` | Faz de caixa 1, de caixa 2 e de GPS no próprio portátil (por TCP), para ensaiar tudo em casa sem as placas; aceita o LIGAR e o PARAR do ecrã, a seco, num motor a fingir; o que manda sai marcado como simulado | Não |
| `arlequin-simulador/` | Plugin que finge o barco (navegação, vento, AIS, motor, baterias, sol) | **Não** (só testes) |
| `dev/` | SignalK local no portátil, com tudo ligado, e os scripts de ensaio | **Não** |
| `ferramentas/costa/` | Gera as linhas de costa e valida os destinos (Python, no portátil); com `gerar.py --carta`, só a terra fina da página Carta (`carta-terra.geojson.gz`, pormenor de uns 8 m) | Não |
| `ferramentas/passagem/` | `simular.mjs`: a passagem de referência Algés → Peniche de 29/09 | Não |
| `ferramentas/ondas/` | O ensaio que sustenta o desenho do "sobe e desce da onda" (como a caixa 1 tem de ler o sensor e quanto ocupa na caixa negra); Python com numpy e Node | Não |
| `ferramentas/bancada/` | Programas de ensaio para as placas ESP32 das caixas, na bancada. `placa/`: a placa está viva e o sensor BNO085 responde? `bno085/` + `ensaio.py`: a ligação ao sensor aguenta o ritmo do desenho, horas a fio? (conta leituras em falta, erros nos fios e reinícios). `ler.py` mostra o que a placa manda pelo USB; `falar.py` abre a porta sem reiniciar a placa e manda-lhe comandos a horas marcadas (para estudar o sensor quando não colabora). O `bno085/` correu na placa verdadeira a 22/11/2026 (resultados no ponto 12 do desenho do sistema no portátil); o `placa/` foi reescrito nessa noite e a versão nova ainda não correu | Não |
| `ferramentas/caixas/` | As peças para imprimir das caixas ESP32. `caixa1_base.py` desenha a base da caixa 1 (versão 3: uma peça só, com espigões maciços para o ESP32 e o sensor, as placas de pinos para cima, e o sítio da plaquinha do vento e da roda) e a peça de ensaio (CadQuery), e verifica que nada bate em nada e que as placas têm onde pousar; `caixa1_imagens.py` tira as imagens (vtk) e `caixa1_base_folha.py` monta a folha com as legendas. As saídas ficam em `docs/caixas/` | Não |
| `ferramentas/sincronizar/` | Copia os dados do Pi para o portátil e põe no barco um modelo treinado no portátil | Não (corre no portátil) |
| `ferramentas/tempestade/` | Acompanhar um temporal: `charles.py` (as simulações "se fôssemos apanhados" e o boletim) e `vts_alges.py` (a estação da torre VTS de Algés em direto); as saídas e os dados descarregados ficam em `docs/tempestades/` | Não |
| `ferramentas/esquema-eletrico/` | Gera o esquema elétrico para o eletricista (`esquema-eletrico-arlequin.svg`), a tabela de cabos e a página partilhável | Não |
| `ferramentas/apresentacao/` | As capturas e o PDF da apresentação de 05/10 | Não |
| `ferramentas/video/` | Grava e monta o vídeo de demonstração do ecrã (`docs/video/`) | Não |
| `apps/vts-alges/` | App Android "VTS Algés": vento medido e previsto, maré e pressão em Algés; o APK fica em `docs/apps/` | Não (telemóvel) |

## Testar no portátil (Windows, Node 22 ou mais recente)

```bash
cd software/dev
npm run instalar
npm start
```

- **Ecrã da roda:** `http://localhost:3000/arlequin-ecra/?demo`. O `?demo` mostra onde fica a carta do
  OpenCPN. Sem ele fica só o painel, como no Pi, no telemóvel e no ecrã da cabine.
- **Administração do SignalK:** `http://localhost:3000`, em Server → Plugin Config.
- **Som:** se o browser do portátil não deixar tocar antes de um toque, a barra mostra "🔇 SEM SOM:
  toca no ecrã" até ao 1.º toque. No Pi o Chromium arranca com
  `--autoplay-policy=no-user-gesture-required` e toca logo.
- `npm run instalar` instala o SignalK 2.33.0, os plugins do Arlequin (por `file:`), o logbook, o
  `@signalk/resources-provider` e o `@signalk/course-provider`, e faz o `npm install` da pasta da rota
  (os testes da rota carregam a AI pelo nome do pacote).

**O simulador** arranca no cenário `navegar-demo`: em tempo real, de Peniche para a Nazaré. O vento
vem de 020°, por isso a última perna é à bolina. Há três navios AIS e um deles, o NORDIC STAR, aparece
uma vez em rota de colisão (a opção `colisaoRepeteMin` repete-o de N em N min). O motor trabalha 5 min
em cada 25. O simulador só fala J1939 com a ignição ligada (de 10 s antes de arrancar o motor até 10 s
depois de o parar), como o MDI.

Os outros cenários, acelerados (1 h simulada = 2 s), servem para os alarmes de energia:
`inverno-navegar`, `descarga-critica`, `motor-fraca` e `verao-navegar`. Já não é preciso desligar o
J1939 neles: a energia segue o relógio dos dados do SmartShunt (auditoria M-60).

**A configuração do dev** (`dev/config/plugin-config-data/*.json`) está no git, e o servidor
reescreve-a (e o `settings.json`) quando arranca ou quando se grava no Admin UI. **Corre o `npm test`
antes de cada commit:** o `dev/test/config-dev.test.js` falha se um token do Telegram ou um JWT do
SignalK verdadeiros forem lá parar. No dev, o plugin da rota tem o `modoTeste` ligado (é a marca de
dev que as guardas dos scripts pedem). **Esta pasta nunca se copia para o Pi**, onde o `modoTeste`
está sempre desligado.

**O plugin porto** vem desligado no dev. Para experimentar o "Enviar plano": `npm run telegram-falso`
(porta 8081; `GET http://localhost:8081/_enviados` mostra o que chegou) e ligar o porto em Plugin
Config. Já aponta para o Telegram falso, só com os chats falsos do dev.

**Scripts só do dev — nunca no Pi:**
- `npm run viagem-acelerada` — a viagem Algés → Peniche a 60× (faz de GPS, barómetro, depósito e
  relógio, manda planos e ativa rotas). Precisa do servidor e do Telegram falso a correr, do simulador
  desligado, do porto ligado ao Telegram falso e, no plugin da rota, de `modoTeste`,
  `horaSimulada: true` e `cicloSegundos: 1` (no fim, desligar a `horaSimulada` e o `cicloSegundos`
  volta a 60). Recusa-se a correr sem isso. Com `--hora 2026-10-07T16:00` parte a essa hora simulada (para
  planear "amanhã"; a previsão é a de agora, 48 h a partir da hora real); desde 06/10 injeta também o vento real
  previsto e o aparente, a velocidade na água, o fundo, o motor, as baterias e o solar coerentes com o plano, e um
  pesqueiro AIS que cruza a proa a meio da viagem (o alarme de colisão).
- **A carta ao vivo do portátil** (não há OpenCPN no dev): `carta-demo.html` nesta pasta, servido por HTTP
  (`python -m http.server 8090` em `software/dev`, depois `http://localhost:8090/carta-demo.html`): um mapa
  (OpenStreetMap + OpenSeaMap) com o barco, a rota ativa, o rasto e os navios AIS, e o painel do ecrã ao lado
  como no Pi (58 % / 42 %, com um botão para o painel inteiro). Lê a API do SignalK de 2 em 2 s.
- `npm run testar-rota` — põe o barco em Algés, calcula até Peniche e ativa; com `--em` ou `--ativar`
  tem a mesma guarda.
- Os dois marcam o que injetam como simulado (fonte `arlequin-simulador.…`): a caixa negra grava essas
  linhas com `simulado = 1` e a AI nunca aprende com elas. Pormenores no `NAVEGACAO.md`, "A navegar".

## Testes automáticos

```bash
cd software/dev
npm test
```

Corre os testes de todos os pacotes Node e os `pytest` do `arlequin-ia` e do `ferramentas/costa`.
Para os do Python: `pip install -r software/arlequin-ia/requirements.txt` e
`pip install -r software/ferramentas/costa/requirements.txt`.

**O ecrã a sério num Chromium** (não faz parte do `npm test`): `cd software/arlequin-ecra && npm run
verificar-ecra`. Desenha 74 estados a 1024×600 (o LAFVIN 7" da roda), de dia e de noite, e sai com 1
se um botão, uma lista ou a barra de cima ficar cortada (0 sem problemas, 2 sem browser). Opções:
`-- --so=texto`, `--letra=Verdana`, `--largura=430 --altura=600` (a janela da Carta), `--json=`,
`--capturas=pasta`, `--procurar="texto"`, `--rolagem`; `CHROME=…` para outro browser. No portátil usa o
Chrome ou o Edge; no Pi o `chromium`. Corre-se também no Pi, porque a letra de lá é mais larga.

## As páginas do ecrã

8 botões e a Noite: Carta, Instr., AIS, Motor, Viagem, Diário, Melhor rota, Velas e Noite (com − e +).

| Botão | O que mostra |
|---|---|
| Carta | painel ao lado do OpenCPN: vento, proa, COG/SOG, fundo, velocidade, % da polar, abatimento, próximo WP, os 2 alvos AIS mais perigosos, motor, gasóleo. Onde não há OpenCPN ao lado (portátil e telemóvel), desenha a nossa carta: a costa, os baixios e os separadores, os portos, a rota do plano ativo, o AIS e o barco, com norte para cima, grelha, escala e 9 níveis de zoom (pede tudo ao plugin da rota, `GET /plugins/signalk-arlequin-rota/carta`); não tem sondas e diz que não substitui a carta oficial |
| Instr. | vento grande com VMG, polar com o alvo e o real, desempenho, adorno, barómetro com a tendência de 3 h, corrente, cabine |
| AIS (o botão diz quantos, ⚠ com perigo) | todos os alvos por perigo (CPA/TCPA), "Em porto" quando é o caso; tocar num alvo mostra o detalhe e "Silenciar"/"Reconhecer" |
| Motor | rotações, temperatura, óleo, alternador, horas, consumo e o estado do motor (a trabalhar / motor desligado / sem leitura do motor); LIGAR e PARAR o motor (só valem segurados; a ordem vai assinada, pelo rádio, à caixa 2); gasóleo (Abasteci, Calibrar, Calibração completa); água (Enchi, Calibrar bomba); energia: serviço, painéis BB/EB, bateria do motor, últimas cargas; os alarmes |
| Viagem | próximo WP, chegada, XTE, VMG + resumo (distância, tempos à vela e a motor, gasóleo, vento máximo, pressão); "Nova viagem" |
| Diário | entradas do dia (hora de Lisboa) do signalk-logbook, pelo plugin do ecrã; 8 botões de um toque (com "Orcas"); notas; o cartão da AI |
| Melhor rota | Pedir (o destino e a tripulação: Só eu, Eu e mais 1, Eu e mais 2), A calcular, Resultado (3 cartões, veredicto, a maré em Cascais e na barra, avisos, precauções, desistência), Mapa, e o Leme a navegar (rumo, bordos, VIRA AGORA, a faixa do acompanhamento, "Contactos em terra") |
| Velas | primeiro o estado das velas (a AI precisa dele): a grande e a genoa em rizos e o botão Borboleta; ao lado, o Recolher velas sem piloto: liga o motor → aproa ao vento → recolhe → terminado, tudo no diário |
| Noite | as cores do dia muito escurecidas, sem vermelho, com − e + (5 níveis de brilho, o 2 por omissão); no Pi pede também o modo noite do OpenCPN |

As horas do ecrã são sempre as de Lisboa. A letra nunca fica abaixo de 14 px e os alvos de toque
têm 44 px no mínimo.

## Alarmes

A regra do apito vale para todos os plugins (decisão do Ivo n.º 2, contrato C1): o ecrã toca o
**apito contínuo** só no perigo imediato (colisão AIS, fumo, água no porão, bomba de porão, fuga de
gasóleo, motor a sobreaquecer) e o **apito curto** em tudo o resto com som. A lista completa está no
`NAVEGACAO.md`, "Alarmes e apito".

Os da energia (aprovados pelo Ivo a 29/09; o apito como ficou a 02/10):

| Situação | Ecrã / telemóvel | Som |
|---|---|---|
| Serviço a 55 % com o motor parado | "liga o motor para carregar" | bip; repete de 30 em 30 min |
| Serviço a 85 % com o motor ligado, se arrancou para carregar | "já podes desligar o motor" | bip |
| Serviço abaixo de 50 % | alarme vermelho | apito curto |
| Bateria do motor abaixo de 12,2 V (em repouso) | alarme vermelho | apito curto |
| Sem dados do SmartShunt há mais de 5 min | aviso | só no ecrã |

De noite, com o barco parado (menos de 1 nó durante 5 min), os avisos de 55 % e 85 % ficam só no
ecrã. A navegar, apitam também de noite. O besouro por GPIO é uma melhoria por decidir.

## No portátil a bordo, com as duas caixas

Enquanto não há computador de bordo, o sistema corre no portátil: a caixa 1 (roda do log, mostrador do
vento, sensor de movimento) liga-se por USB, a caixa 2 (motor) fala com a caixa 1 por rádio, e o B330
(AIS e GPS) liga-se por USB. O desenho está em
`docs/superpowers/specs/2026-11-20-sistema-no-portatil-design.md`. É o mesmo SignalK do `dev/` (usa o
servidor instalado lá), com outra pasta de configuração e **sem o simulador**.

```bash
cd software/dev   && npm run instalar   # uma vez: o servidor (se ainda não estiver instalado)
cd software/bordo && npm run instalar   # uma vez: os plugins de bordo
cd software/bordo && npm start          # a bordo: http://localhost:3000/arlequin-ecra/
```

O `dev` e o `bordo` usam os dois a porta 3000: **nunca os dois ao mesmo tempo.**

**O atalho do ambiente de trabalho** ("Arlequin", aponta para `software/bordo/abrir.cmd`): abre o ecrã do
barco no navegador. Se o programa do barco estiver parado, o `abrir.js` arranca-o primeiro (o mesmo que o
`npm start`, mas solto da janela: fica a correr depois de ela fechar), espera que responda e só então abre
o ecrã; se já estiver a correr, nunca arranca um segundo. O que o programa escreve quando é arrancado
assim fica em `~/arlequin-dados/programa-do-barco.log`. O atalho arranca **o código que estiver no disco**:
a pasta do barco só leva o que tem os ensaios todos verdes (o que está a meio faz-se noutra pasta).

**Ensaiar em casa, sem as placas** (dois terminais, na pasta `software/bordo`):

```bash
npm run caixa-a-fingir   # faz das duas caixas e de GPS: 5,2 nós, vento de 14 nós a 35°, motor 1 min sim, 1 min não até à primeira ordem
npm run ensaio           # o SignalK ligado à caixa a fingir
```

Opções da caixa a fingir: `-- --sem-caixa2` (a caixa do motor calada), `-- --sem-vento`, `-- --lixo`
(linhas estragadas no meio das boas), `-- --painel-desligado` (o painel do motor desligado: recusa o LIGAR),
`-- --nao-pega` (um motor que não pega: o arranque larga sozinho aos 8 s) e `-- --parar-aos 30` (o cabo
tirado aos 30 s). Os botões LIGAR e PARAR do ecrã valem aqui, a seco, num motor a fingir que pega e para
como o verdadeiro.

**Ensaiar em casa com a placa verdadeira** (a caixa 1 ligada por USB, com os sinais a fingir dela
ligados: ver `software/caixas/README.md`). É o ensaio de cima, mas a ler a caixa a sério pela porta que
o barco tiver escolhida; a caixa a fingir continua a ser precisa, só para dar o GPS:

```bash
npm run caixa-a-fingir   # só para o GPS a fingir
npm run ensaio-placa     # o SignalK ligado à caixa verdadeira, com tudo marcado como simulado
```

| | `npm start` (bordo) | `npm run ensaio` |
|---|---|---|
| A caixa 1 | pelo cabo USB (procura a porta sozinho) | a caixa a fingir (`tcp://localhost:8765`) |
| O GPS e o AIS | o B330, pelo cabo USB (procura a porta sozinho) | o GPS a fingir (porta 8766) |
| Os dados (caixa negra, AI, rota) | `~/arlequin-dados` | `software/bordo/arlequin-dados-ensaio/` (fora do git) |
| A pasta de configuração do servidor | `software/bordo/config/` | `software/bordo/config-ensaio/` |
| Marca de simulado | não | **sim, em tudo:** a AI não aprende com um ensaio |

**Três pastas de configuração, cada uma com o seu papel** (quem trata delas é o `preparar.js`, que os
comandos chamam antes de arrancar o servidor):

| Pasta | O que é | No git? |
|---|---|---|
| `bordo/modelo/` | a configuração de fábrica: sem calibrações, sem segredos, sem simulador | **sim** (é a única) |
| `bordo/config/` | a configuração **do barco**. Nasce do modelo à primeira vez e daí em diante é do barco: o servidor escreve lá o que se acerta no Admin UI (a porta, as calibrações, a tabela de desvios, as prioridades) e o que os plugins guardam (o diário, os consumos aprendidos, a saída em curso) | não |
| `bordo/config-ensaio/` | a do **ensaio em casa**. Cada `npm run ensaio` parte de uma cópia da configuração do barco, com os valores do ensaio por cima, e deixa aqui o diário e os consumos a fingir | não |

- **Um ensaio nunca escreve na pasta do barco** (revisão de 22/11/2026: antes havia uma pasta só, e um
  ensaio deixava lá diário e consumos a fingir). O que se mexer no Admin UI durante um ensaio fica só no
  ensaio e perde-se no ensaio seguinte. Para recomeçar o ensaio do zero, apaga-se a pasta `config-ensaio`.
- **O `npm start` não muda valor nenhum na pasta do barco**: o que o barco tem, fica. Só lhe acrescenta o
  que o modelo ganhar de novo (um ficheiro que falte; um plugin novo na lista, com a versão do modelo). A
  única exceção é a entrada antiga do B330, por porta série (ver "A porta do B330 procura-se sozinha").
- **As calibrações do barco já não estão no git.** Para não ficarem só numa pasta, cada `npm start` guarda
  uma cópia datada da configuração em `~/arlequin-dados/copias-da-configuracao/` quando ela mudou (ficam as
  últimas 10; a segurança do servidor e o que os plugins guardam não vão na cópia). Para repor uma, copia-se
  o conteúdo dela para `software/bordo/config/`.
- O teste `npm test` (na pasta `bordo`) confirma que o modelo é o de bordo, sem segredos, e que cada modo
  usa a sua pasta: corre-se antes de cada commit.

**O que se acerta no barco**, no Admin UI do SignalK (`http://localhost:3000`), plugin "Arlequin · caixas":

- `nosPorHz`: o fator da roda do log, contra o GPS em água parada;
- `eixoProa` e `eixoCima`: como a caixa ficou montada (com a base da caixa 1 como está, `-x` e `+z`:
  provado na bancada a 28/11, e já vem assim do modelo); `desvioProa`, `desvioAdorno` e `desvioCaimento`:
  o que o sensor marca com o barco direito e apontado; `tabelaDesvios`: a tabela de desvios da bússola;
- `desvioVento` e `fatorVento`, se o mostrador do vento não estiver certo;
- `erroMaxProa` (20° de fábrica): a proa só se publica quando o sensor confia na bússola dele e estima um
  erro abaixo deste limite. Enquanto não, o ecrã fica sem proa (o adornamento e o caimento continuam) e o
  estado do plugin diz porquê ("sem proa: o sensor ainda não confia na bússola dele"). Acerta-se a bússola
  do sensor rodando o barco; não se sobe o limite para "fazer aparecer" a proa;
- `porta`: fica em `auto`; só se escreve o nome (`COM7`) se a procura automática se enganar;
- `portaB330`: a porta do B330, também em `auto` (ver a seguir).

**A porta do B330 procura-se sozinha** (desde 30/11/2026), como a da caixa 1. Para o Windows, o B330 e as
duas caixas são o mesmo aparelho (o mesmo chip de USB, com o mesmo nome e o mesmo número de série), e o
número da porta de cada um muda com a tomada e com a ordem por que se ligam. Com a porta do B330 escrita
à mão na configuração do servidor, nesse dia o número calhou à caixa 1: o servidor abriu o cabo dela a
pensar que era o AIS, e ficou-se sem instrumentos e sem AIS. Agora:

- quem abre a porta do B330 é o plugin das caixas (`signalk-arlequin-caixas/lib/b330.js`). Reconhece-o
  pelo que ele diz: frases NMEA com a soma certa, a 38 400 (as do AIS, `!AIVDM` e `!AIVDO`, e as do GPS).
  As duas procuras, a da caixa 1 e a do B330, provam as portas uma de cada vez, e a que já está aberta
  por uma nunca é tirada pela outra;
- as frases seguem tal como chegaram para a entrada `b330` do servidor, por uma porta TCP só deste
  computador (`127.0.0.1:8767`). Daí em diante o caminho é o de sempre: as fontes `b330.GP` e `b330.AI`
  e as prioridades não mudaram. **O servidor já não abre portas série por conta dele**;
- o estado do plugin das caixas diz onde ele está: "… · AIS em COM5", ou porque não está ("AIS: nenhuma
  porta com o B330 (vistas: COM3, COM7)" quando o B330 está desligado ou sem cabo). Enquanto não o
  encontra, continua a procurar: pode ligar-se depois de o sistema arrancar;
- `portaB330` (configuração do plugin das caixas): `auto` (de fábrica), o nome de uma porta (`COM5`),
  `tcp://máquina:porta` ou `desligada` (é como fica nos ensaios, em que a posição vem do GPS a fingir);
- uma configuração do barco de antes desta mudança (com a entrada `b330` virada para uma porta série)
  corrige-se sozinha no `npm start`: a entrada passa a ser a do modelo e o ficheiro antigo fica guardado
  ao lado, em `config/settings.json.antes-do-b330-automatico`. É a única coisa que o `npm start` muda na
  pasta do barco.

**O B330 pelo USB só mandava as mensagens de AIS** (visto a bordo a 26/11/2026), com a posição do
próprio barco dentro delas (`!AIVDO`). Nesse dia ligaram-se no próprio aparelho as frases de GPS
(GGA e RMC), com o programa do fabricante (proAIS2), e desde então a posição, o rumo, a velocidade
e a hora vêm também do GPS (fonte `b330.GP`). O programa do fabricante e o servidor não podem ter a
porta ao mesmo tempo: para abrir um, fecha-se o outro.

Para o servidor tomar as mensagens `!AIVDO` como o próprio barco, a pasta de configuração do barco
tem de ter um `baseDeltas.json` com o número AIS (MMSI) dele:

```json
[{ "context": "vessels.self", "updates": [{ "values": [{ "path": "", "value": { "name": "Arlequin", "mmsi": "<os 9 algarismos>" } }] }] }]
```

Antes de haver as frases de GPS, sem este ficheiro o ecrã mostrava os alvos mas ficava sem posição,
rumo, velocidade e distâncias. O número não se escreve no repositório.

**A proa verdadeira** não é dos nossos plugins: faz-a o `signalk-derived-data` (o único plugin de fora que
este perfil acrescenta), ligado só para a declinação magnética pela posição e a proa verdadeira. **O vento
real** é do plugin das caixas desde 07/12/2026 (pela roda do log e, quando ela não dá sinal, pela velocidade
do GPS; o ecrã diz "pelo GPS"): o `preparar.js` desliga as contas do vento do `derived-data` e guarda o
ficheiro antigo ao lado. O ficheiro
`priorities.json` (na pasta de configuração) diz ao servidor que, para a declinação, essa conta vale mais do que a do GPS: o
GPS manda-a vazia de segundo a segundo e, sem a prioridade, a proa verdadeira só se atualizava de 10 em
10 s (visto no ensaio geral de 22/11/2026).

**O que diz se está tudo bem:** o estado do plugin das caixas no Admin UI ("COM7 · caixa 1 a receber ·
caixa 2 a receber · … linhas · 0 inválidas · 0 leituras em falta · AIS em COM5") e
`http://localhost:3000/plugins/signalk-arlequin-caixas/estado` (as últimas 20 linhas recebidas). Quando a
caixa 1 se cala, os valores passam a "sem dado" em 5 s e o ecrã apita uma vez; quando volta, voltam sozinhos.
Se for a caixa do motor a calar-se, o estado do motor passa logo a "sem leitura", mas o apito só vem ao fim
de 20 s seguidos: uns segundos sem ela são normais quando o plugin das caixas arranca ou se lhe grava uma
calibração. Se uma das duas caixas disser que está a fingir, tudo sai marcado como simulado, e continua
marcado 7 s depois de ela deixar de o dizer (os últimos valores a fingir ainda valem esse tempo).

**O sensor de movimento** tem estado próprio, que a caixa 1 diz de segundo a segundo: vê-se em
`arlequin.caixas.1.sensor` (a medir, a arrancar, calado, não volta, a fingir). Se o sensor não voltar, ou
ficar mais de 20 s seguidos sem medir, o ecrã apita uma vez com "O sensor de movimento não responde: sem
proa nem adornamento"; o resto (vento, velocidade, motor) continua. Ficam também gravados o motivo do
último arranque da placa e as vezes que a caixa mandou o sensor recomeçar, para se ver depois de uma viagem.

**As linhas do motor levam soma de controlo** desde 23/11/2026: uma linha que o cabo estrague é deitada
fora e conta nas inválidas, em vez de dar um valor errado do motor.

**A ponte USB das placas tem duas manias** (ver o desenho, "Das caixas para o portátil"): às vezes
entrega milhares de cópias da mesma linha ao abrir a porta, e às vezes mete um bocado de 64 bytes vazios
no meio dos dados. O plugin deita fora as cópias (o estado mostra "N cópias deitadas fora" quando as
houve) e as linhas estragadas caem pela soma de controlo. No `/estado`, `repetidas` conta as cópias e
`ultimasInvalidas` guarda as últimas 10 linhas que não se perceberam, com a hora: algumas inválidas por
hora são normais; muitas seguidas pedem primeiro que se mude o cabo USB de tomada no portátil (a
30/11/2026 o estrago ficou numa das tomadas, com dois cabos e com as duas caixas) e só depois que se
veja o cabo.

**Segurança (estado a 22/11/2026).** O aviso CVE-2026-123807 (GHSA-4xm8-rg9h-jhq2) diz que o servidor
SignalK e o plugin das rotas e pontos (`@signalk/resources-provider`) deixavam ler, escrever e apagar
ficheiros fora da pasta dos recursos, a quem chegasse à porta 3000. Confirmado no nosso servidor com a
versão 1.5.2 (entregou o `settings.json` e a configuração do Telegram) e fechado com a 1.5.3, que ficou nos
dois perfis (`dev` e `bordo`); a mesma prova deu "não encontrado" depois da troca. **Fica por fazer, antes
de o sistema andar em redes com mais gente (a de uma marina, por exemplo):** atualizar o servidor para a
2.34.0 ou mais nova, que é onde o aviso dá a falha por corrigida do lado do servidor, e ligar a segurança
do SignalK neste perfil (contas com palavra-passe), que hoje está desligada como no `dev`. Na rede de casa
e na do Fold, só com os aparelhos do barco, o risco é baixo.

**Fica por fazer à mão no Windows** (são definições do sistema, que só o dono do portátil muda):

- não deixar o portátil adormecer nem suspender as portas USB enquanto navega;
- abrir a porta 3000 na firewall para a rede do Fold, para o ecrã se ver no telemóvel e no tablet.

## No barco

A ordem completa está no `NAVEGACAO.md`, §11, "Instalar no Pi". O essencial de cada parte:

1. **Segurança do SignalK ligada.** O ecrã entra com uma conta "read/write" (nunca admin); todas as
   rotas dos plugins têm nível (`router.access`; o quadro "Permissões" do `NAVEGACAO.md`). O token de
   admin do `signalk-logbook` vai só para a configuração dos plugins no servidor (o do ecrã para o
   Diário; o da energia, do gasóleo e da água se ligares "Escrever no diário"), nunca para o browser.
2. **Plugins da comunidade:** `signalk-victron-ble` (o SmartShunt e os 2 MPPT), `signalk-derived-data`
   (dia/noite, vento real, corrente e a proa verdadeira), `@meri-imperiumi/signalk-logbook` (o diário),
   `@signalk/resources-provider` e `@signalk/course-provider` (a rota ativa e o rumo a seguir) e
   `@signalk/set-system-time` (a hora pelo GPS).
3. **Victron:** no SmartShunt, a entrada auxiliar em "starter battery". No `signalk-victron-ble`, os
   IDs **`servico`** (SmartShunt), **`motor`** (a bateria auxiliar), **`mppt1`** (MPPT de BB) e
   **`mppt2`** (MPPT de EB): o ecrã, o porto e a caixa negra leem estes nomes fixos.
4. **Os plugins do Arlequin:** o repositório clonado em `~/arlequin` e, na pasta `~/.signalk`, um
   `npm install <pasta>` por plugin (todos os da tabela com "Sim"). **Nunca o simulador.** Os plugins
   leem ficheiros uns dos outros por caminho relativo: ficam dentro do repositório.
5. **OpenCPN:** **não** o pôr a mandar a rota ao SignalK por NMEA 0183 (RMB/APB), como dizia uma
   versão antiga deste README. A rota ativa é a que a Melhor rota ativa no SignalK (API de rumo v2), e
   o `@signalk/course-provider` calcula o rumo a seguir; uma segunda fonte de rumo baralhava o Leme e o
   acompanhamento.
6. **Ecrã, Plugin Config → Arlequin · ecrã:** os comandos que arrumam as janelas (OpenCPN 58 % à
   esquerda e painel à direita, ou painel em ecrã inteiro) e o modo noite do OpenCPN (afinam-se na
   montagem); o `token` de admin do diário.
7. **O painel no Chromium em modo quiosque**, no arranque do ambiente gráfico:
   `chromium-browser --kiosk --autoplay-policy=no-user-gesture-required http://localhost:3000/arlequin-ecra/`
   (ou `chromium`). Sem a opção do som, depois de cada arranque o ecrã fica mudo até alguém lhe tocar.
   O Pi 5 não tem saída de 3,5 mm: o som sai pelo HDMI do ecrã (se tiver altifalante) ou por uma placa
   USB. Entrar uma vez com a conta "read/write" e marcar "Remember me".
8. **Melhor rota:** os telefones e o barco na configuração; o `modoTeste` sempre desligado.
9. **Fuso:** `sudo timedatectl set-timezone Europe/Lisbon`; a pilha do relógio (RTC) do Pi 5.

## Motor pelo J1939 (no barco)

1. Adaptador USB–CAN isolado (InnoMaker USB2CAN, gs_usb) junto ao motor, com uma derivação curta
   soldada nos fios CAN-H, CAN-L e massa da cablagem do MDI (procedimento no `NAVEGACAO.md`, "Motor
   J1939: compras"). **Nunca** na rede NMEA 2000 da MacArthur.
2. No Pi, o primeiro ensaio à mão:
   ```bash
   sudo apt install can-utils
   sudo ip link set can1 up type can bitrate 250000 listen-only on
   candump can1
   ```
   Primeiro só o `candump`, com a ignição ligada: ver que tramas chegam. Depois, dar ao adaptador o
   nome fixo `can1` e pô-lo a subir sozinho no arranque (`NAVEGACAO.md`, "Instalar no Pi", ponto 11).
3. Plugin `signalk-arlequin-j1939` com a fonte `candump` e a interface `can1`. O plugin religa o
   `candump` de 5 em 5 s e publica o estado da ligação (`propulsion.main.ligacao`): `a-receber`,
   `calado` (a ignição desligada: os valores a "—", conta como vela) ou `sem-ligacao` (o aviso "Sem
   leitura do motor", só no ecrã). **Um fio CAN solto parece a ignição desligada: ao arrancar o motor,
   confirmar que o ecrã passa a "a trabalhar".**
4. **Descoberta dos alarmes do MDI:** abrir `http://<pi>:3000/plugins/signalk-arlequin-j1939/pagina`,
   ligar a ignição com o motor parado (acendem os alarmes de óleo e de carga), ligar o motor e ver que
   bits da PGN 65417 mudam. Pôr esse mapa (byte, bit → alarme) na configuração do plugin.
5. **Consumo:** estimado pela curva da Volvo Penta (1800 rpm → 1,0 L/h; 2100 → 1,45; 2400 → 2,0;
   3200 → 4,6). Calibrar o fator com o depósito: litros metidos ÷ litros estimados.

No portátil, o simulador fala J1939 (`motorJ1939`) e o plugin usa a fonte `simulador`: a cadeia é a
mesma do barco.

## Gasóleo (no barco)

1. ADS1115 na I²C da MacArthur: **A0** = terminal "S" (sonda) do medidor, **A1** = terminal "+" do
   medidor, cada um com um divisor 47 kΩ / 10 kΩ. Não se corta nada: o medidor continua a funcionar.
2. App I2C do OpenPlotter: publicar A0 em `tanks.fuel.0.senderVoltage` e A1 em
   `tanks.fuel.0.supplyVoltage` (tensões reais, já com o divisor), **as duas pelo menos de 60 em 60 s**:
   mais velhas, o plugin conta a sonda como perdida (ao fim de 5 min, o aviso "Sonda do gasóleo sem
   leitura…", só no ecrã).
3. Plugin `signalk-arlequin-gasoleo`. Calibrar no ecrã, página **Motor → Calibrar**, com o barco
   direito e 3 min parado:
   - depósito cheio → "200";
   - as marcas do desenho do dono anterior, à medida que o gasóleo desce;
   - **mais pontos perto do vazio** (a boia é menos linear no fundo).
   Depois, cada abastecimento: **Abasteci** e os litros metidos. Pontos que não batem certo com a
   tabela são recusados (engano ou sonda ainda a mexer). Sem a sonda a ler, o Calibrar e o Abasteci
   são recusados logo ("não gravei nada"). Também há a **Calibração completa** (de 5 em 5 L, com o
   depósito vazio) e a folha do multímetro (`docs/folha-calibracao-gasoleo.html`).
4. Alarmes: reserva ≤ 40 L (apito curto); **fuga** > 5 L em 12 h com o motor parado (apito contínuo);
   **consumo anormal** quando uma saída a motor gasta mais do que o esperado (mais de 3 L **e** mais de
   30 % acima): possível fuga com o motor a trabalhar ou avaria. Cada saída dá também o **fator de
   calibração** do consumo (em `/estado`). Sem a sonda, o nível continua pelo consumo do motor enquanto
   se sabe o que o motor faz; sem leitura do motor deixa de se atualizar.
5. O Pi precisa de teclado no ecrã só para as notas do Diário; o Abasteci e o Calibrar têm teclado
   numérico próprio.

## Água doce (no barco)

1. As bombas de água doce são **de pé** (lavatório do WC e lava-loiça). Em cada **pedal de água doce**:
   um **reed switch** e um íman, que fecham uma vez por pedalada. A bomba de **água do mar** do
   lava-loiça **não** leva sensor.
2. Os reed switches vão a um contador (ESP32 com SensESP, `DigitalInputCounter`, ou GPIO do Pi) que
   publica o **contador acumulado** em `tanks.freshWater.0.pedaladas` (cozinha) e
   `tanks.freshWater.1.pedaladas` (WC), **pelo menos de 10 em 10 min, mesmo parado** (sem ele há
   10 min, o depósito fica "sem sensor"). Se o contador recomeçar do zero, o plugin percebe.
3. Plugin `signalk-arlequin-agua`: pôr as **capacidades reais**. Vêm a **80 L** cada por omissão, que
   está **por confirmar no barco** (a ficha de origem do Melody dá 180 L ao todo). No ecrã, **Motor →
   Calibrar bomba**: bombear para uma jarra de 1 L e Terminar. Ao encher o depósito: **Enchi**. Até ao
   1.º Enchi (ou um nível posto à mão) o ecrã diz "nível por confirmar: carrega Enchi": nunca aparece
   cheio por omissão.
4. Aviso de água a acabar a 20 % (limpa a 25 %). Mostra também os **dias que faltam** ao ritmo dos
   últimos dias.

## Barco parado e Telegram (no barco)

1. O Ivo cria o bot no @BotFather e cola o token em `telegramToken` (plugin `signalk-arlequin-porto`).
   Manda uma mensagem ao bot: o estado do plugin mostra o número do chat, que se junta em **Chats
   autorizados**. Quem só recebe os planos de navegação manda /start ao bot, recebe um código e o Ivo
   junta-o em **Contactos do plano** (ninguém entra sozinho).
2. Os sensores (0/1): `sensors.porao.agua`, `sensors.porao.bomba`, `sensors.fumo`,
   `sensors.gasoleo.liquido`, `sensors.gaiuta.aberta`, `sensors.movimento` (ESP32 ou GPIO do Pi).
3. O ponto de amarração grava-se sozinho só junto a um porto ou fundeadouro conhecido (os destinos da
   rota e a opção `lugares`); sem motor só se apaga com "Larguei" no ecrã ou `/largar`; armado, nunca
   sozinho. Comandos: `/estado`, `/foto`, `/posicao`, `/armar`, `/desarmar`, `/amarrar`, `/largar`,
   `/ajuda`. As regras todas: `NAVEGACAO.md`, "Barco parado e Telegram".
4. Opcionais: `batimentoUrl` (healthchecks.io) e `comandoFoto` (ex.: `rpicam-still -n -o {ficheiro}`).

## Caixa negra, AI e cópia para o portátil

- **Caixa negra:** grava em `~/arlequin-dados` (bruto, tabela, saídas, previsões). As saídas fecham
  nos destinos da rota e nos portos extra (a Ericeira). Aos 80 % do disco apaga do bruto só o que o
  portátil já confirmou.
- **AI:** um venv com o `requirements.txt` do `arlequin-ia` (versões fixas) e, no plugin, `python` =
  o Python do venv. No Pi treina sozinha (versões `vNNNN`); no portátil,
  `cd software/arlequin-ia && python -m arlequin_ia treinar --dados <pasta>` faz versões `pNNNN`.
- **Copiar:** `node software/ferramentas/sincronizar/sincronizar.mjs --host pi@arlequin` (pelo
  Tailscale) ou `--origem E:\arlequin-dados` (pela pen; só copia). Um modelo do portátil vai para o
  barco com `--por-no-barco velocidade/p0001` (pede confirmação; só pelo ssh).
