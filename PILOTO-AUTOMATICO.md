# Projeto: Piloto Automático — Veleiro Jeanneau Melody 34

Notas de trabalho. Continuação de uma conversa anterior — lê este ficheiro
todo antes de responder para recuperares o contexto.

> **Decidido a 02/10/2026: Raymarine EV-100 de roda (Wheel), ref. T70152 — comprado a 14/10/2026, chega até 20/11/2026; por instalar.** Palavras do Ivo: "Já decidi, é este que vou comprar." **Enquanto não estiver montado
> e montado, continua a não haver piloto automático:** o ST4000+ que está a bordo **não governa**
> (falta a unidade de roda, §4) e só dá a proa (bússola fluxgate). A única reserva de governo é a
> **cana de emergência** (`LEME-EMERGENCIA.md`, Camada A). A decisão está no §3; as outras opções
> ficam como histórico (§3b). Os outros documentos remetem para esta página.

## 1. O barco

Os dados do barco (projeto, comprimento, deslocamento) estão no quadro "Dados do barco" do
`NAVEGACAO.md` (§0b), que é a referência. Para o piloto, conta isto:

- **Jeanneau Melody 34**, com **~6 t** de deslocamento leve (6000 kg na ficha técnica, 6 046 kg no
  sailboatdata) e **~7,2 t carregado** (6 046 kg + 20 %: gasóleo, água, equipamento, mantimentos).
  As primeiras notas desta página (07/09) diziam "projeto Briand, anos 80, ~10,4 m, 4,5–5 t"; o
  `LEME-EMERGENCIA.md` (27/09) corrigiu-as.
- **Governo por roda de leme**, sistema mecânico, **com travão** (Ivo, 29/09). O barco nasceu
  com cana; a cana de inox de emergência encaixa no topo da madre (`LEME-EMERGENCIA.md`, Camada A).
- Já comprado. É do proprietário.
- **Navegação prevista: muito a solo.** Isto é o fator dominante em todas as
  decisões abaixo — o piloto automático é tripulação, não conforto.

## 2. Estado do piloto existente

**MODELO CONFIRMADO POR FOTO (2026-09-10): Raytheon ST4000+, série
Autohelm.** Piloto de roda (*wheel pilot*): uma unidade fechada entre a consola e a roda, com uma
correia interna, e não uma cinta à volta da roda (ver o §4).

**O que fica dele com a decisão de 02/10:** o painel e a bússola fluxgate continuam a dar a **proa**
ao Pi pelo SeaTalk1 (`NAVEGACAO.md` §2). Quando o EV-100 estiver montado, a bússola EV-1 dele passa
a ser a fonte de proa principal e o ST4000+ fica de reserva. A unidade de roda do ST4000+ já não se
compra (era a opção A, agora histórico: §3b).

É a versão boa da família: tem **SeaTalk** e aceita entrada de GPS, o que
lhe dá **modo track** (segue rota, não só rumo de bússola). Bastante mais
capaz que o ST4000 simples.

**O que existe:**
- O **motor** da unidade de roda (com a engrenagem de latão, que é o pinhão da correia: §4) —
  solto dentro do porta-copos, perto da roda, um pouco acima do eixo.
- O **painel** e a **bússola fluxgate**, que funcionam (testados a 10/09), e a cablagem SeaTalk.

**O que falta** (§4): praticamente a unidade de roda toda — a chapa traseira, os roletes, o
*drive ring* (aro de acionamento) com o dentado interior, o manípulo da embraiagem, os grampos dos
raios e a tampa.

**A correia interna PODE já existir.** Foi encontrada a bordo uma correia dentada
âmbar, de dentes trapezoidais finos (poliuretano com cabos de aço, o tipo
certo). Só interessa se um dia se completar o ST4000+ (histórico, §3b): o teste era encostá-la ao
pinhão do motor e medir o passo (10 dentes a dividir por 10), o comprimento, a largura e o número de
dentes.

## ✅ TESTE PRINCIPAL: PASSOU (2026-09-10)

**O painel responde e o motor aciona nos dois sentidos.** Testado com
+1/-1 e +10/-10, ambos os lados. O sistema está vivo.

Na altura isto mudava a economia: um ST4000+ com painel e motor a funcionar vale uns €300–400 em
2.ª mão, e comprar a unidade de roda que falta (£100–250 em 2.ª mão) podia valer a pena. Foi a
opção A até 02/10 (histórico, §3b).

### Os outros dois testes

**A bússola fluxgate: feita a 10/09, lê bem** (o `NAVEGACAO.md` usa-a como fonte de proa, §2). O
teste era: em `auto` o visor mostra um rumo; **rodar a bússola devagar com as mãos** e o número
tem de acompanhar. Parado ou errático seria bússola morta.

**A embraiagem: só com a unidade de roda.** Segundo o §4, a embraiagem é o manípulo que aperta a
correia interna contra o pinhão, e faz parte da mecânica que falta. Com a decisão de 02/10 este
teste deixa de ser preciso.

### Nota histórica sobre o painel

Nas fotos está com o visor **muito riscado** e com dano nos bordos da
etiqueta — mas **funciona**. Painéis ST4000+ falham por entrada de água e
membrana rachada, e não há novos, só 2.ª mão. Vale a pena tratá-lo com
cuidado e protegê-lo da água: continua a ser a fonte de proa até haver o EV-1.

### A engrenagem de latão (o pinhão da correia, §4)

Está com **corrosão verde e massa ressequida**. Só interessa se um dia se completar o ST4000+
(histórico): limpar com pincel e desengordurante, ver se os dentes estão inteiros e meter massa
náutica nova.

**Nota de segurança** (escrita a 07/09, quando se julgava que era um sistema de cinta à volta da
roda): um piloto de roda fica por fora do governo — se falhar, perde-se o piloto mas não o governo
do barco. **Vale também para o EV-100:** depois de montado, confirmar que, com o piloto desengatado
(a tecla "standby" do p70s), a roda roda livre e o travão da roda funciona como antes.

## 3. Piloto automático: decidido a 02/10 — Raymarine EV-100 Wheel (T70152)

**Decisão do Ivo (02/10/2026):** "Já decidi, é este que vou comprar." O piloto do Arlequin é o
**Raymarine EV-100 de roda (Wheel), ref. T70152**. **Estado: comprado a 14/10/2026, chega até 20/11/2026; por instalar (o Ivo comprou-o a 14/10; chega até 20/11/2026).**

**O que vem no pack T70152:** o comando **p70s**, o sensor de rumo **EV-1**, a unidade de controlo
**ACU-100**, a **unidade de roda** (o motor que vai na roda) e os **cabos SeaTalkNG**.

**Porquê este:** mantém-se a regra do Ivo de 27/09 — **o piloto tem de ser de roda**. Um atuador
abaixo do convés (o EV-200 com o Type 1, opção C) fica **excluído**: passa a histórico (§3b).

**Limitação (escrever e não esquecer):** a Raymarine dá o EV-100 Wheel para barcos até
**7 500 kg carregados**. O Melody anda pelos **~7,2 t carregado** (6 046 kg + 20 %, §1): fica
**perto do limite**. Na prática:
- **rizar cedo**: com pano reduzido e o barco equilibrado (pouco leme), o piloto trabalha
  folgado;
- com vento forte, mar de popa ou o barco desequilibrado, contar com o leme à mão;
- não carregar o barco mais do que o necessário (o gasóleo cheio, 200 L, já são ~170 kg a ré:
  `NAVEGACAO.md`, "Nível do gasóleo").

**Até estar comprado e montado:** **não há piloto.** Governa-se à mão, e a melhor rota conta as
horas ao leme assim (a regra das 8 h, `NAVEGACAO.md` §11). A única reserva de governo é a cana de
emergência (`LEME-EMERGENCIA.md`, Camada A).

**A seguir (fora da auditoria de 02/10, só depois de montado):**
- ligar o EV-100 à rede NMEA 2000 do Pi (o SeaTalkNG é NMEA 2000; `NAVEGACAO.md`, "Fase 2b"): o Pi
  passa a ler o estado do piloto e a proa do EV-1, e a mandar-lhe a rota ativa (modo *track*);
- rever a regra das 8 h ao leme da melhor rota, quando houver piloto montado e testado;
- o Recolher velas automático (`NAVEGACAO.md`, "Função Recolher velas"), que precisa de um piloto
  que aceite rumo do Pi.

**Energia:** um piloto de roda gasta em média 2–4 A; o balanço do `NAVEGACAO.md` (§5b e §5c, as
linhas "com EV-100") já conta com isso. Conferido a 01/12 nas fichas da Raymarine: ligado e sem
governar são ~0,46 A (ACU-100 0,30 A em espera, p70s 0,13 A, EV-1 0,03 A) e o teto do ACU-100 são
7 A contínuos. A Raymarine não publica o consumo do EV-100 a governar; o manual do ST4000+, que usa
a mesma unidade de roda Mk II, dá 10 W com o motor a trabalhar 25 % do tempo. Com esse motor
(~3,1 A enquanto roda) dá ~1,2 A com o barco equilibrado, ~2 A com o motor metade do tempo e ~3,5 A
com ele quase sempre a trabalhar: os 2–4 A do balanço ficam do lado pessimista.

**O ACU-100 não alimenta a espinha SeaTalkng** (nem o ACU-150 nem o SPX-5; Raymarine, documento
81394, "SeaTalk NG power supply"): a rede leva uma só alimentação de 12 V, própria, pelo cabo de
alimentação do kit R70160, num circuito do quadro com disjuntor de 3 A, do banco de serviço. O
caderno do eletricista dizia o contrário até 01/12 (corrigido na versão 1.1).

### Chegada e montagem (07/12/2026: entrega prevista para esse dia)

**Pedido do Ivo (07/12):** preparar as ligações para a montagem ser rápida, e ter o piloto a **manter o
ângulo ao vento** ("escolher o melhor ângulo de vento, mesmo que afete um bocadinho a rota, para não estar
sempre a ajustar as velas").

**O modo vento vem de fábrica** (no p70s: *Wind Vane*). Mantém o ângulo ao vento que houver ao ligar; se o
vento roda, o barco roda com ele. Vira de bordo sozinho para o mesmo ângulo do outro lado (*AutoTack*) e tem
um alarme de mudança de vento. Por omissão usa o vento aparente (muda-se para o real em Menu > Set-up >
Autopilot Calibration > Sail Boat Settings > Wind Type). **Só se pode escolher com o vento a chegar à rede do
piloto** (SeaTalkng / NMEA 2000); 32 s sem vento e dá "NO WIND DATA". O nosso vento vai hoje do mostrador
antigo para a caixa 1 e daí para o portátil: o piloto não o vê. Duas maneiras de lho dar, **por decidir pelo
Ivo**:

| | Como | Custo | Notas |
|---|---|---|---|
| A (recomendada por mim) | Ponte comprada entre a saída do mostrador do vento (NMEA 0183) e a rede do piloto: a que a Raymarine aconselha é a Actisense NGW-1-ISO-STNG | cerca de 200 € (por confirmar) | Não depende do portátil nem das caixas |
| B | Uma caixa nossa (ESP32 com um dos módulos de linha de dados que sobraram) a escrever o vento na rede do piloto | 0 € | Peça feita por nós a escrever na rede de quem governa o barco; programa por fazer |

A velocidade não é obrigatória (o piloto governa sem ela; com ela governa melhor): pode vir do GPS do B330
quando ele estiver na mesma rede.

**O "melhor ângulo":** o piloto mantém o ângulo que se lhe der; quem sabe qual rende mais para o destino é o
nosso programa (a polar). **Feito a 09/12:** nos Instrumentos, por baixo da polar, "melhor bolina 42° ao
vento real · 28° no mostrador" e o mesmo para a popa. O número "no mostrador" é o ângulo aparente à velocidade
da polar: é o que o mostrador do vento mostra e o que o piloto segura (por omissão usa o aparente). Com menos
de 6 nós de vento real a polar não chega lá e o ecrã diz isso em vez de dar um número. Quando virar já estava
no Leme (com uma rota ativa e o ponto contra o vento: os dois bordos e "VIRA AGORA"); passou a dizer também
o ângulo do mostrador. De popa a polar (estimada) dá menos de 5 % de ganho em andar aos bordos: não se
aconselha cambar. A polar é estimada: os ângulos acertam-se quando houver polar medida.

### Montado e configurado no cais (09/12/2026)

O Ivo montou o EV-100 nesse dia e fez o assistente de cais no comando (menus em português).

**Fios do painel velho (ST4000+), pela foto das costas dele:** só o par do **12V** passou para a caixa
nova (POWER + e −; os dois fios são cinzentos: marcar o + antes de desapertar). O par *Drive* (castanho
e azul), os cinco do *Compass* e os do *SeaTalk* velho ficam soltos e isolados: o SeaTalk antigo e o
SeaTalk ng têm o mesmo nome e não ligam um ao outro. O *NMEA IN* tinha um fio cinzento e um verde fino
que vem do cabo preto do SeaTalk: traz dados de outro aparelho para o piloto velho, **não se sabe de
qual**; fica passado, pode servir para a ponte do vento. *Rudder* e *Clutch* estavam vazios. Na caixa
nova: MOTOR A e B = cabo do motor novo da roda; RUDDER vazio; o terceiro buraco do POWER (terra) vazio
por agora (ver a página da alimentação no manual de papel).

**O que ficou no comando:**

| Definição (como aparece no ecrã) | Valor |
|---|---|
| Tipo de Barco | Vela (a normal, não a de giro lento) |
| Tipo de condução | Transmissão roda |
| Limite leme | 30° (de fábrica; sem sensor de leme) |
| Tempo viragem completa | 18 s: medido 8,9 s de cada batente ao centro (roda a um batente, Auto, ±1 e ±10 juntos, cronómetro). O assistente repõe 6,0 s de fábrica: voltar a pôr 18 se se repetir |
| Direção do leme (verificação do motor) | rodou para bombordo e depois para estibordo: certo |
| Nível de resposta | Cruzeiro |
| Tipo de vento | Aparente (em "Configuração de barco a vela") |

Esta versão do comando **não tem "velocidade de cruzeiro"** nas Definições da embarcação (contei com
ela e não existe). O leme vira mais para bombordo do que para estibordo (dito pelo Ivo).

**Por fazer no mar:** as duas voltas devagar até sair o "Detecting Magnetics" e aparecer o desvio
(menos de 15° é bom); acertar a proa pela bússola da roda ("Desvio bússola": o alinhamento pelo GPS não
dá, o piloto não vê o GPS); experimentar o Auto a motor em mar aberto. O modo de vento diz "No Wind
Data" até haver ponte do vento.

### Primeira saída com o piloto (09/12/2026, fim da tarde, no Tejo)

- **Bússola do piloto:** acertou-se sozinha com as voltas (apitou e deu o acerto por feito), mesmo sem
  receber GPS. Contra a bússola da roda: 107 no comando, 110 na roda, num rumo; a oeste a diferença é
  outra (dito pelo Ivo). Como muda com o rumo, **não se mexe no "Desvio bússola"**. Repetir com calma
  noutra saída, em três ou quatro rumos.
- **A nossa bússola (caixa 1):** ficou em confiança 0 ao fim de umas cinco voltas. Provado: a caixa
  recebe e o sensor mede o movimento. Por provar: se precisa de ser rodada à mão para todos os lados.
- **Roda do log:** zero com o GPS a dar 3,4 nós (o problema que já se conhecia).

### Ligar o nosso sistema ao piloto (decidido pelo Ivo a 09/12; programa feito a 10/12)

**Decisão do Ivo:** a ponte é feita por nós, com o módulo de linha que sobrou da caixa 2 (a plaquinha
azul B) metido na caixa 1. E o nosso sistema **também manda**: do telemóvel à roda ou do portátil à mesa
muda-se o rumo (−10, −1, +1, +10) e larga-se o piloto (Standby), e a rota ativa segue para ele. Desde
10/12 também os modos e virar de bordo (abaixo). Escusa
comprar o comando remoto do piloto. O comando do piloto (p70s) fica sempre a funcionar: se o nosso
sistema falhar, governa-se por lá.

**Mudou a 10/12, a pedido do Ivo:** os **modos** (Auto, Vento, Rota) e **virar de bordo** também saem do
nosso ecrã (antes, ligar o Auto ficava só no comando do piloto). O que muda: qualquer aparelho na rede
Wi-Fi do barco com o ecrã aberto pode engatar o piloto ou virar o barco de bordo. Por isso esses botões
só valem **segurados 1 segundo** (as teclas de rumo e o Standby continuam de um toque). A alavanca do
motor da roda continua a engatar-se à mão, à roda.

- **Teclas de rumo em modo de vento:** −1, +1, −10, +10 mudam o ângulo ao vento que o piloto mantém, de
  1° ou de 10°. Não viram de bordo.
- **Virar de bordo:** no comando do piloto é −1 e −10 juntas (para bombordo) ou +1 e +10 juntas (para
  estibordo). Os nossos dois botões mandam essas mesmas teclas duplas. Em modo de vento o piloto fica com
  o mesmo ângulo ao vento no outro bordo.
- **Trava de cambar (a nossa):** do ecrã só se vira para o lado de onde vem o vento (a proa passa pelo
  vento) e com o vento aparente a menos de 120° da proa. Para o outro lado, com o vento pela popa, ou sem
  leitura do vento do mostrador, o botão fica travado e o programa das caixas recusa a ordem: daqui não
  se camba. Cambar faz-se à mão ou no comando do piloto.
- **Trava de cambar (a do piloto):** é uma regulação dele, no comando (p70s): Menu > Set-up > Autopilot
  Calibration > Sail Boat Settings > Gybe Inhibit, em "Prevent". O nosso sistema não a muda nem a lê:
  **confirmar no comando, no barco**, que está em "Prevent".
- **Modo de vento:** só se pede com leitura do vento do mostrador (sem ela o piloto dava "NO WIND DATA").
- **Modo de rota:** só se pede com rota ativa. A cada ponto da rota o piloto apita e pede para aceitar a
  viragem **no comando dele**: isso não sai do nosso ecrã.
- Um modo ou uma viragem de cada vez (2 s entre dois); o Standby passa sempre.

**O que passa na ponte:**
- **Vai para o piloto:** vento aparente (para o modo de vento), posição e rumo do GPS, o desvio e o
  próximo ponto da rota ativa (para o modo de rota), declinação e hora. A proa nunca: quem a mede para o
  piloto é a bússola dele.
- **Vem do piloto:** a proa da bússola dele (passa a ser a proa do sistema; a da caixa 1 fica de reserva
  e só volta a valer se a do piloto se calar), o adornamento, o estado (em espera, Auto, Vento, Rota), o
  rumo ou o ângulo ao vento que ele tem fixado, e os alarmes.

**Seguranças no programa:**
- A caixa 1 arranca sempre com a rede do piloto desligada. Liga-se pela configuração do programa das
  caixas (opção "redePiloto": desligada, escuta, escreve). De fábrica: desligada.
- Nem a caixa nem o portátil escrevem na rede sem ouvir alguém nela há menos de 2 s. Com o piloto
  desligado, uma ordem perde-se: nunca fica guardada para sair mais tarde.
- O ecrã mostra o que o **piloto** diz (o rumo fixado), não o que nós pedimos. Sem leitura do piloto, ou
  sem o portátil a falar, as teclas ficam travadas e o ecrã diz porquê.
- Uma tecla de cada vez (um dedo preso não enche a rede); o Standby passa sempre.
- Qualquer aparelho na rede Wi-Fi do barco com o ecrã aberto pode carregar nas teclas.

**Onde está cada coisa:** caixa 1, `software/caixas/caixa1/rede.h` (programa 0.5.0; pinos D4 a ler e
D25 a escrever); portátil, `software/signalk-arlequin-caixas/lib/rede.js` (a porta 8769 desta máquina,
por onde o servidor lê e escreve a rede como se a caixa fosse um adaptador comprado) e as teclas em
`index.js` (POST `/piloto/tecla`); servidor, a entrada "piloto" e o `sk-to-nmea2000` em
`software/bordo/modelo`; ecrã, a página **Piloto** (`arlequin-ecra/public/paginas/piloto.js`).

**Por fazer no barco (peças e fios):**
1. Plaquinha azul B: tirar a resistência **R2** (a que diz "121"), como se fez na A.
2. Quatro fios da plaquinha à placa da caixa 1: 3V3, GND, CTX ao **D25**, CRX ao **D4** (marcar na foto
   do Ivo, incluindo de onde sai o 3V3: a placa só tem um pino desses e já está ocupado).
3. Três fios da plaquinha à rede do piloto: **branco ao CANH, azul ao CANL, preto ao GND**; vermelho e
   fio nu isolados. Melhor maneira: o T e o cabo que sobraram do kit (o T na linha principal, junto ao
   terminador; o cabo na ficha branca do T, com a outra ponta cortada). O cabo tem de ter a ponta de
   anel **branco**; se o que sobra for azul, vai-se aos parafusos da rede na caixa do piloto (ACU-100).
4. Gravar a caixa 1 com o programa 0.5.0.
5. Primeiro arranque com "redePiloto" em **escuta** e o piloto em espera: ver no ecrã o estado e a proa
   do piloto. Só depois **escreve**: ver o vento chegar ao comando do piloto e experimentar as teclas,
   com o barco amarrado só até onde for seguro (nunca o Auto com o leme preso).
6. Com a proa do piloto no sistema: rever a regra das horas ao leme na melhor rota.

O que isto ainda **não** tem prova: a conversa com o piloto verdadeiro. Os ensaios provam as mensagens
(iguais às do programa público `signalk-autopilot` para pilotos Raymarine) e a ponte com a peça
verdadeira do servidor; a primeira tecla a sério é no barco, com o Ivo ao leme.

**O que se prepara antes de a caixa chegar** (do caderno do eletricista e do manual do EV-1, documento 87472):
- No quadro, dois circuitos das baterias de serviço: **10 A** para a caixa de controlo (ACU-100), cabo de
  2,5 mm², e **3 A** só para a rede (o ACU-100 não a alimenta; a Raymarine pede no máximo 5 A nesse fio).
- **Sensor de rumo (EV-1):** superfície horizontal, nivelado até 5° (ou numa antepara com o suporte que traz);
  a seta para a proa e paralela à linha de centro do barco; a **1 m ou mais** de bússolas, cabos elétricos e
  ferro; sem vibração nem calor; com a luz dele à vista.
- **Caixa de controlo (ACU-100):** sítio seco, ao alcance do cabo do motor da roda e do quadro.
- **Comando (p70s)** junto à roda; a espinha da rede liga o EV-1, o p70s, o ACU-100 e a alimentação de 3 A.
- Depois de montado: verificar as versões do programa das peças, o assistente do p70s no cais (tipo de barco:
  veleiro; tipo de motor: de roda) e, a navegar, as voltas lentas para a bússola dele se acertar (servem ao
  mesmo tempo para a bússola da caixa 1).
- As ligações mostram-se ao Ivo marcadas na foto dele: falta a foto do que vem na caixa e dos sítios.

Fontes: Raymarine, manuais 81402 (p70s) e 87472 (EV-1), docs.raymarine.com; fórum da Raymarine (ponte para o
vento; alimentação do ACU-100).

## 3b. Histórico: as opções que estavam lado a lado (até 02/10)

Ficam como registo. A 02/10 a F8a da auditoria juntou aqui os três planos que andavam em três
documentos — o `NAVEGACAO.md` comprava um EV-100 Wheel (28/09), esta página tinha um "plano
decidido" com o EV-200 (07/09) e o `LEME-EMERGENCIA.md` previa um EV-100 Tiller na cana de
emergência (27/09). No mesmo dia o Ivo decidiu: **a opção B** (§3).

| Opção | O que é | Custo | De onde vem | Notas |
|---|---|---|---|---|
| A. Completar o ST4000+ | Comprar a unidade de roda completa em 2.ª mão; o motor que está a bordo ficava de sobressalente (§4) | £100–250 (eBay UK) | Esta página, 10/09 | Aproveitava o que já funciona (painel, bússola, cablagem SeaTalk). **Marginal para ~6 t**: um remendo para o verão ("Nota de honestidade", a seguir ao §4). **Não escolhida** |
| **B. Raymarine EV-100 Wheel** | Piloto de roda novo, com a bússola EV-1 e o comando p70s, em SeaTalkNG (NMEA 2000) | a cotar no dia da compra | `NAVEGACAO.md`, "Ordem das compras" de 28/09 | **A escolhida a 02/10** (§3) |
| C. Raymarine EV-200 Sail + atuador Type 1 | Piloto abaixo do convés: o pack EV-200 Sail (p70s + EV-1 + ACU-200 + cablagem) e um atuador linear Type 1 de 12 V na mecha do leme | ~€3 450 s/IVA (pack €2 050,38 s/IVA no SVB + atuador ~€1 400–1 700 s/IVA) | Esta página, "plano decidido" de 07/09 | **Excluída** pela regra de 27/09 (tem de ser de roda) |
| D. Piloto de cana na cana de emergência (ex.: EV-100 Tiller) | Um piloto de cana que governa a cana de inox (Camada A) ou a do leme de painel (Camada B) | €250–700, usado a novo (`LEME-EMERGENCIA.md` §3.5) | `LEME-EMERGENCIA.md`, 27/09 | Não é o piloto do barco. Para governar sozinho o leme de emergência continua a ser a única maneira (o EV-100 Wheel governa a roda): fica como ideia do `LEME-EMERGENCIA.md`, não decidida |
| E. NKE Gyropilot 3 | O computador de piloto de topo, com modos polar, roll e rajada | ~€2 535 s/IVA só o computador; €6 000–9 000 o sistema completo | Esta página, 07/09 | A parte mecânica é abaixo do convés, como a C: **excluída** pela mesma regra |
| F. Piloto de vento (Hydrovane, Windpilot, Aries usado) | Governo pelo vento, sem energia; o Hydrovane tem leme próprio e serve também de leme de emergência (`LEME-EMERGENCIA.md` §3.6) | €1 500–4 500 | Esta página, 07/09 ("para o ano ou mais tarde") | Não funciona a motor nem com vento fraco: completa um piloto elétrico, não o substitui (§6). Fica para mais tarde |

**Fora do piloto, da mesma lista de 07/09:** o **AIS MOB pessoal**, antes da 1.ª saída a solo
(€250–350), e o **comando remoto sem fios** (€250–350), que só serve com um piloto.

**Como estava antes:** a 07/09, a ordem acordada com o proprietário era reparar já o Autohelm
(aro impresso + correia comprada, €60–250), o EV-200 com o Type 1 no inverno e o piloto de vento
para o ano — "elétrico primeiro, piloto de vento depois". A reparação com o aro impresso caiu a
10/09 (§4); a 27/09 o Ivo pôs a regra "tem de ser de roda"; a 02/10 decidiu o EV-100 Wheel.

### Notas de 07/09 sobre o EV-200 (opção C, excluída)

- O pack EV-200 Sail (p70s + EV-1 + ACU-200 + cablagem) **NÃO inclui o
  atuador**. Preço verificado a 07/09: €2 050,38 s/IVA no SVB.
- Atuador **Type 1** linear 12 V: ~€1 400–1 700 s/IVA (a confirmar por
  cotação — era o número menos firme).
- O Type 1 está especificado até 11 000 kg; com ~6 t a margem era de ~1,8×. (Esta nota dizia "o
  barco anda pelas 5 t, margem de mais do dobro", com o deslocamento errado de 07/09.)
- A parte mecânica (braço na mecha do leme, chumaceira, fundação do
  atuador) era agnóstica à marca; a NKE usava a mesma.

## 4. ⚠️ CORREÇÃO IMPORTANTE: como o ST4000 Wheel Drive funciona

**O mecanismo foi mal percebido durante boa parte deste projeto.** A ideia
de uma correia à volta da roda de leme, com um aro aparafusado aos raios,
está ERRADA. Confirmado pelo manual de serviço Raymarine.

**A arquitetura real** — é uma **unidade fechada** entre a consola e a roda:

- **Chapa de suporte traseira** fixa à consola, com **roletes**
- **Drive ring** (aro de acionamento) que **roda sobre esses roletes**
- **Correia dentada INTERNA** que liga o **pinhão do motor** ao aro — a
  correia não passa pela roda de leme
- **Manípulo da embraiagem aperta a correia contra o pinhão** para agarrar
- **A roda de leme aparafusa-se ao aro**, através de grampos nos raios

A engrenagem de latão vista na unidade **é o pinhão da correia**. A correia
âmbar encontrada a bordo (perfil tipo distribuição de automóvel) é quase de
certeza a correia interna.

Fontes: [lista de peças](https://www.manualslib.com/manual/1199211/Raymarine-St4000Plus.html?page=17),
[manual de serviço](https://www.manualslib.com/manual/2496479/Autohelm-St4000Plus.html)

## ⚠️ A IMPRESSÃO 3D SAI DO PLANO

**O proprietário tem só o motor.** Falta a chapa traseira, os roletes, o
drive ring com dentado interior, o manípulo de embraiagem, os grampos dos
raios e a tampa — praticamente o produto todo.

Fabricar isso em plástico impresso, com o binário do governo a passar por lá
e a roda de leme montada em cima, seria um projeto de engenharia com
resultado incerto. **Não é o fim de semana tranquilo descrito antes.**

Toda a estratégia de impressão anterior (ASA, PA-CF, segmentação, arco de
teste, medidas da polia e da roda) fica **obsoleta** e foi removida.

## Opção A (histórico): comprar a unidade de roda (*wheel drive*) completa em 2.ª mão

Não escolhida a 02/10 (§3). Fica o que se tinha apurado: no eBay UK, **"Autohelm ST4000 wheel
drive"** ou **"Raymarine ST4000 wheel drive unit"** aparecem com regularidade, **£100–250**. Muita
gente moderniza para EV-100 e vende o ST4000 antigo. As perguntas ao vendedor eram: o *drive ring*
roda suave nos roletes? o manípulo da embraiagem aperta e solta? vêm os grampos dos raios? foto da
correia interna.

## Nota de honestidade (sobre a opção A)

Mesmo completo, o ST4000+ continua a ser um piloto **marginal para ~6 toneladas** (§1): um
remendo para o verão, a motor e em navegação calma, não o piloto para travessias a solo. O EV-100
Wheel decidido vai até 7 500 kg carregado, mas também fica perto do limite (§3).

## 5. MEDIDAS AINDA ÚTEIS

1. ~~Etiqueta da unidade~~ — **RESOLVIDO: Raytheon ST4000+**
2. **Diâmetro da roda de leme**, **número de raios** e o **pedestal** (fotos de frente e de lado)
   — para confirmar, antes de comprar, que a unidade de roda do EV-100 se monta nesta roda.
3. **Onde ficam o p70s e o ACU-100** e por onde passa o cabo SeaTalkNG até à rede NMEA 2000 do Pi
   (`NAVEGACAO.md` §2b, "Portas da MacArthur").
4. ~~Passo da correia interna~~ e ~~fotos do paiol da popa~~ — eram para a opção A e para um
   atuador abaixo do convés (opções C e E): histórico.

## 6. Considerações a solo (não esquecer)

- **Orçamento elétrico:** um piloto de roda gasta em média 2–4 A: numa travessia de 24 h são
  50–100 Ah só de piloto. O solar decidido, 2 × 625 W (06/10; `NAVEGACAO.md` §5c), já conta com isto: com
  o EV-100 fica autónomo da primavera ao outono; no inverno fica no equilíbrio (um dia escuro pede ~1 h
  de motor).
- **Comando remoto sem fios** é dos acessórios com melhor retorno para quem
  navega sozinho — corrige rumo a partir da proa.
- **Segurança:** com o piloto ligado, se cair à água o barco continua sem
  ele. Linha de vida e arnês ao sair do poço, corda de paragem do motor ao
  pulso na manobra, AIS MOB pessoal no colete.
- **Redundância** a prazo: piloto elétrico + piloto de vento. O de vento não
  consome energia mas **não funciona a motor nem com vento fraco** — os dois
  cobrem situações diferentes, não competem.

## 7. Próximo passo

1. Medidas do §5 (roda, raios, pedestal) e confirmar a compatibilidade da unidade de roda.
2. **Comprar o EV-100 Wheel (T70152)** e instalá-lo; testá-lo sozinho, primeiro no porto e
   depois em águas calmas, antes de contar com ele.
3. Só depois: a integração com o Pi e a revisão da regra das 8 h (§3, "A seguir").

### Envio para a impressora (ficou do plano de impressão)

**O envio de gcode para a K2 já está montado no PC do proprietário e
funciona.** Numa sessão local (com shell na máquina dele) o fluxo completo
é possível: desenhar -> gerar STL -> fatiar -> enviar para a impressora.
Ao abrir no PC, procurar o método já em uso — envio pela API do
Moonraker, Creality Print, ou pasta vigiada pela impressora — e usar esse,
em vez de assumir que não há acesso.

A limitação existe apenas em sessões remotas (Claude Code na web), que
não alcançam a rede local. Não confundir as duas situações.

### 10/12, à noite: a ponte montada no barco e a funcionar

- **Fios, como ficaram.** Plaquinha azul B (sem a R2) à placa da caixa 1: 3V3 emendado ao fio 8 (o verde
  com fita) no pino 3V3; GND no segundo GND da placa (o da outra fila); CTX no D25; CRX no D4. Da plaquinha
  à rede do piloto: sem cabo azul de sobra o T não entrava na linha, por isso foi direto aos parafusos
  SeaTalk ng da ACU-100: CANH com o branco, CANL com o azul, e a massa com o preto. No vermelho e no fio nu
  não se tocou.
- **Programa.** Caixa 1 gravada com a 0.5.0 (17:30). Ligação ao piloto posta em escuta (18:27: piloto
  encontrado, proa e inclinação dele a chegar) e depois em escrita (18:31). O sistema manda-lhe vento,
  posição, rumo e velocidade no fundo, hora, declinação e dados da rota.
- **Provado na doca pelo Ivo:** ±1, ±10, Standby, Auto, modo de vento e virar de bordo chegam ao piloto.
  **Por provar:** o modo de rota (só a navegar) e tudo o resto com o barco a andar.
- **Pedido dele depois de experimentar:** Auto, Vento e Rota de um toque (virar de bordo fica de segurar), o
  botão a acender ao toque e a resposta do piloto no ecrã sem esperar pelo segundo. O atraso que ele sentia
  não era da ligação (o programa despacha uma tecla em menos de 1 ms): era o segundo de segurar e o ecrã a
  atualizar de segundo a segundo.
- **"Sem ligação" no telemóvel:** o portátil e o Wi-Fi do barco mediram bem (0 perdas). O mais provável é o
  telemóvel cortar a ligação ao mudar de aplicação; o ecrã passou a religar na hora ao voltar. Por confirmar
  em viagem.
- **Nome do barco:** escreve-se ARLEKIN. Mudado no ecrã; falta nos textos dos planos, nas mensagens e nos
  documentos.
- **Horas ao leme:** com piloto, o limite de 8 h a solo deixou de fazer sentido; na configuração da rota
  passou a 48 h (só neste portátil). O piloto governa, não faz vigia.

## 12–13/12/2026: primeira viagem com o piloto (Oeiras → Figueira da Foz, 109 MN)

- O piloto governou 17 h 56 min em Auto, sem falhas. A ligação calou-se 1 s (13:47) e voltou sozinha.
- **Modo de rota: usado uma vez, 75 s (14:04:53).** A linha tinha sido recomeçada no barco às 13:06; uma hora depois o barco estava 330 m ao lado dela (do lado do mar). Ao aceitar no comando do piloto, ele passou de 009° para 040–045° em 15 s para ir apanhar a linha: para norte e do lado do mar, isso é virar para terra. O dono voltou a Auto. O sinal do desvio estava certo (o desvio desceu de 333 para 256 m durante a guinada).
- Lição: o EV-100 em rota vai primeiro buscar a linha, com ângulo grande; não aponta ao ponto. Antes de pedir Rota a linha tem de começar no barco.
- Remédio preparado (ramo `instrumentos-vento-bussola`, por pôr no barco, à espera do sim do dono): ao tocar em ROTA o ecrã pede primeiro `PUT …/navigation/course/restart` (a linha recomeça no barco) e só depois manda a tecla; se o recomeço falhar, a tecla não vai. Experimentado no cais: o desvio passou a 0.
- Armadilha da API de rumo: ativar a rota com `pointIndex` > 0 põe o ponto anterior da ROTA como início da linha, não a posição do barco. Para começar no barco é o `restart`.
- O piloto pede aceitação (alerta `PilotWayPointAdvance`) ao entrar em rota: apitou 31 s até ser aceite.

