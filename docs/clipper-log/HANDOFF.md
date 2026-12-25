# NASA Marine Clipper Log: reparação (passagem de informação)

Este documento junta tudo o que já foi feito no diagnóstico e reparação de um odómetro náutico **NASA Marine Clipper Log**, para outra IA (Astra) poder continuar o trabalho. Está escrito para quem nunca viu esta conversa.

> **Atenção:** os nomes dos pontos (K1–K6, P1–P6, C+/C−, T1–T3, X1–X3) foram inventados durante o diagnóstico, a partir de fotos. Não estão impressos na placa. A localização de cada um está descrita mais abaixo.

---

## 1. O aparelho

- **Modelo:** NASA Marine **Clipper Log**, um odómetro náutico (velocidade e distância).
- **Botões:** `ILLUM`, `SPEED`, `TRIP`, `TOTAL`.
- **Transdutor:** roda de pás (*paddlewheel*) no casco. Liga-se por uma **ficha coaxial** (tipo antena de TV) a um conector redondo preto na placa de interface. **O dono confirmou que o transdutor funciona.**
- **Alimentação:** 12 V do barco, pelos fios vermelho e preto da placa de interface.
- **Manual oficial** (não conseguimos abri-lo a partir do ambiente da IA):
  https://www.nasamarine.com/wp-content/uploads/2015/12/Clipper-Log.pdf

## 2. As duas placas

### 2.1 Placa de interface: "CLIPLOG4" / "A.J. MULLEY"
É a placa que foi medida a fundo.

**Componentes principais:**

| Componente | Marcação | Função provável |
|---|---|---|
| CI de 8 pinos (DIP) | `7611 DCPA H036C46` | **ICL7611**, amplificador operacional CMOS que trata o sinal da roda de pás |
| Transístor TO-92 | ilegível | Por identificar. Uma perna (T3) está ligada à terra. |
| Díodo preto | ilegível | Proteção contra inversão de polaridade, à entrada dos 12 V |
| Condensador eletrolítico | — | Desacoplamento dos 12 V (C+/C−) |
| Condensador de filme | `.22K63` | 0,22 µF, 63 V |
| Condensador cerâmico | `222K` | 2,2 nF |
| 2 díodos de vidro + 2 resistências | — | Junto ao conector branco, nas linhas que descem para a ficha DIN |
| **Conector branco** | 6 pinos (K1–K6) | Ligação à **placa do ecrã** |
| **Ficha DIN** | 6 pinos (P1–P6) | Ligação externa, provavelmente NMEA ou repetidor. **A bordo há uma ficha DIN macho que estava isolada com fita.** |
| **Conector coaxial redondo preto** | 3 soldaduras (X1–X3) | Entrada do **transdutor de velocidade** |
| Fios vermelho e preto | — | Entrada de 12 V |

**Pinagem do ICL7611:** 1 offset, 2 IN−, 3 IN+, **4 V−**, 5 offset, **6 OUT**, **7 V+**, 8 IQ set.

### 2.2 Placa do ecrã
Tem o LCD, os botões e (supomos) o processador. **Ainda não foi fotografada.** É a próxima coisa a ver.

## 3. Onde fica cada ponto

**Lado de trás da placa de interface (lado das soldaduras):**
- **K1–K6:** coluna de 6 soldaduras **em cima à esquerda**. São as soldaduras do conector branco. K1 é a de cima e K6 a de baixo.
- **C+ / C−:** as duas pernas do condensador eletrolítico, **em baixo à esquerda**, junto à ficha DIN. **C− é a que apita com T3.** C+ é a outra.
- **T1–T3:** as 3 soldaduras do transístor TO-92, em triângulo, à esquerda das soldaduras do CI.
- **CI pino 7:** visto por trás, é a 2.ª soldadura de cima na coluna da esquerda do CI.

**Lado da frente da placa de interface (lado dos componentes):**
- **P1–P6:** as 6 soldaduras grandes **em baixo ao centro**. São os pinos da ficha DIN.
- **X1–X3:** as 3 soldaduras grandes **em cima à esquerda**. São o conector coaxial do transdutor. O **centro** é a que **não** apita com o fio preto.
- **Pinos do CI:** a meia-lua está no topo. O pino 1 é o de cima à esquerda, os pinos 1–4 descem pela esquerda e os pinos 5–8 sobem pela direita.
- **Fio preto:** soldadura ao lado do furo por onde passam os fios. É a terra.

## 4. Medições feitas (bateria de 12 V ligada aos fios vermelho e preto)

### Tensões, antes da reparação
| Ponto | Valor |
|---|---|
| Fio vermelho | 12,26 V |
| Díodo (lado da entrada) | 12,26 V |
| Díodo (lado da saída) | 11,93 V. Cai só 0,33 V, porque quase não passava corrente. |
| P1 (ficha DIN) | 11,93 V |
| C+ | 11,94 V |
| P2–P6 | 0 V |
| CI pino 4 | 0 V (terra) |
| CI pino 7 | **0 V** |
| T1, T2, T3 | 0 V. Houve uma leitura anterior de 11,6 V, provavelmente feita no ponto errado. |
| K3, K4, K5, K6 | 0 V |

### Continuidade e resistência (bateria desligada)
- **Terra:** C−, T3, K1 e K2 estão todos ligados entre si.
- **Os +12 V (C+)** só estão ligados a **P1** e ao díodo. Não há ligação direta a nenhum pino K, a T1, a T2 nem ao CI pino 7.
- **K5 está ligado ao CI pino 7**, a alimentação do ICL7611.
- **K3–K6 contra P2–P6:** nenhuma ligação, nem direta nem por resistência.
- **C+ contra K6** e **K6 contra C−:** o valor sobe até cerca de 200 kΩ e depois dá OL. Comporta-se como um **condensador**: não há ligação DC, mas o K6 tem um condensador para a terra.
- **Corrosão:** havia oxidação em várias soldaduras, em especial um pó branco na soldadura de saída do díodo.

## 5. Reparação feita

- **Causa encontrada:** o **K5** (alimentação do ecrã e do ICL7611) não recebia os +12 V. O caminho entre C+ e K5 estava **interrompido**, quase de certeza pela corrosão.
- **Teste:** com 12 V aplicados diretamente no K5, o ecrã acendeu.
- **Reparação:** foi soldado um **fio direto de C+ ao K5**, no lado de trás. Ligar ao C+ mantém a proteção do díodo contra inversão de polaridade.
- **Resultado:** o ecrã passou a acender. A placa foi fechada, isolada e montada no barco.

## 6. Problema que continua por resolver

![Ecrã preso com todos os segmentos acesos](fotos/ecra-preso-88-8.jpg)

- O ecrã fica **sempre com todos os segmentos acesos ao mesmo tempo**: `88.8`, `8000`, SPEED, TOTAL, TRIP, N.MILES, KNOTS, KPH, MPH e as setas. É o **teste de segmentos** do arranque, que devia durar 1 ou 2 segundos e depois desaparecer. Isto acontece na bancada e no barco.
- **ILLUM funciona:** muda o nível da luz de fundo, com LEDs vermelhos.
- **SPEED, TRIP e TOTAL não fazem nada.** Não aparece velocidade, mesmo com o transdutor a funcionar.
- **O reset de fábrica não resulta.** O procedimento que o dono encontrou é segurar TOTAL + ILLUM, ligar a energia e segurar 4 s; devia mostrar "ALL SET" e depois "LOG". Neste aparelho só acendem os LEDs.
- **Conclusão provisória:** o **processador do ecrã não está a arrancar** ou não sai do arranque. A luz (ILLUM) deve ser controlada por eletrónica simples, sem passar pelo processador.

## 7. Hipóteses, da mais à menos provável

1. **O K6 é um sinal de "energia OK" ou de reset que também ficou sem ligação.** O K6 tem um condensador para a terra e não está ligado a C+. Muitos odómetros usam um sinal destes para o processador arrancar e para guardar o TOTAL ao desligar.
   - **Nota:** já foi testada uma resistência de 680 Ω entre C+ e K6, mas **numa altura em que o K5 ainda não tinha energia**. Por isso esse teste não prova nada e tem de ser repetido.
2. **Há um botão a fazer contacto sozinho** por oxidação ou água no teclado de membrana. O processador pode ficar preso à espera que o botão seja solto.
3. **O K5 devia receber menos tensão**, por exemplo 5 V regulados, e não 12 V. Se a placa do ecrã não tiver regulador próprio, os 12 V podem ser demasiados para o processador. **Até se confirmar, evitar deixar o aparelho ligado muito tempo.**
4. **Falha na própria placa do ecrã:** cristal do processador, circuito de reset ou corrosão.

## 8. Próximos passos sugeridos

1. **Medir K3, K4 e K6** com a energia ligada e o fio C+→K5 colocado. Ponta preta no fio preto.
2. **Se o K6 der cerca de 0 V:** com a energia desligada, ligar **1,5 kΩ entre C+ e K6** (há resistências de 1,5 kΩ e 680 Ω à mão), ligar a energia e ver se o ecrã sai do `88.8`. Tentar também o reset TOTAL + ILLUM. **Se o K6 já tiver tensão, não fazer este teste.**
3. **Fotografar a placa do ecrã, dos dois lados**, e procurar:
   - um **regulador de 3 pernas** (por exemplo 78L05). As pernas devem dar cerca de 12 V, 0 V e 5 V. Se existir, a hipótese 3 fica afastada.
   - as marcações do processador, o cristal, o circuito de reset e qualquer corrosão;
   - a fita ou ficha do teclado. Medir cada botão em continuidade sem o carregar: se algum apitar, está preso.
4. **Contactar a NASA Marine** (nasamarine.com). Num fórum, um dono refere um "hard reset" que não vem no manual e que a NASA explica por telefone.
5. **Ler o manual** para saber o que se liga na **ficha DIN** e se a ficha que estava isolada a bordo tem de estar ligada.

## 9. Material disponível
- Multímetro automático (V, Ω, continuidade, díodo).
- Resistências de 680 Ω e 1,5 kΩ, num kit sem 1 kΩ.
- Cabos com pinças crocodilo.
- Ferro de soldar, solda, álcool.

## 10. Notas para quem continua
- O dono comunica em **português de Portugal** e prefere **instruções passo a passo com fotos marcadas** a mostrar onde medir.
- Pedir sempre os resultados num formato simples, por exemplo `K6 = 0,0 V`.
- Assinalar claramente o que é **dedução** e o que foi **medido**. Já houve um palpite errado (que o K6 era a entrada de energia, quando era o K5).
