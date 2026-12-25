# Clipper Log · Diagnóstico da Astra após a ponte C+ → K5

## Ponto de partida

Li o [resumo da reparação](HANDOFF.md) e vi a [fotografia do LCD](fotos/ecra-preso-88-8.jpg). A fotografia mostra os segmentos acesos. Faltam imagens dos circuitos. Os nomes K1 a K6 são referências locais do diagnóstico. Não foram confirmados num esquema elétrico.

**Medições anteriores à ponte, transcritas do resumo.** C+ tinha 11,94 V. K3, K4, K5, K6 e o pino 7 do circuito integrado tinham 0 V. Foi registada continuidade entre K5 e o pino 7 e entre K1, K2 e C−. Falta medir as tensões com o circuito na configuração atual.

**Observações relatadas.** Depois da ponte o visor chegou a acender com segmentos fixos e só a iluminação respondia. Houve também relato de uma tentativa posterior sem imagem. É importante distinguir qual dos sintomas se apresenta na próxima medição.

**Interpretação.** O [manual da NASA Marine](https://www.nasamarine.com/wp-content/uploads/2015/12/Clipper-Log.pdf) descreve uma alimentação externa de 12 V com proteção por fusível e uma sequência de arranque que deve terminar na velocidade. Não identifica a tensão interna prevista para K5 nem a função de K6. O facto de o LCD acender não demonstra que o circuito de alimentação esteja correto. A ausência de continuidade direta entre C+ e K5 antes da ponte, por si só, não prova uma pista partida. Pode ter existido um componente entre os dois pontos. Ainda não há diagnóstico de avaria do processador, do teclado ou do circuito de reset.

## Antes de voltar a alimentar

1. Obter uma fotografia nítida do lado das soldaduras com a coluna de seis pontos e as duas extremidades da ponte visíveis. Fotografar, se acessível, a placa do ecrã de ambos os lados, sobretudo junto ao conector e às marcações dos componentes.
2. Com a alimentação desligada, confirmar a orientação pela extremidade da ponte em K5 e verificar se há solda a tocar nos pontos vizinhos. Rastrear para onde vai K5 na placa do ecrã e verificar a tensão admissível antes de voltar a aplicar alimentação. Não injetar tensão nos pontos K.
3. Não ligar resistências de C+ a K6. Uma leitura de 0 V não identifica por si só uma entrada de reset. Não repetir a reposição de fábrica nesta fase.

## Medição proposta após confirmar a alimentação

Usar uma fonte protegida, com a placa estável e as duas placas interligadas. Preparar o multímetro em tensão contínua, preta em COM presa ao negativo do fio preto e vermelha em V/Ω. Verificar K3, K4 e K6, um de cada vez, sem tocar em duas soldaduras. Registar também a tensão no vermelho e em K5 se o acesso for seguro. Desligar depois de ler. Nunca medir resistência ou continuidade com tensão aplicada.

| Ponto | Leitura atual relativamente ao fio preto |
|---|---|
| K3 | por medir |
| K4 | por medir |
| K6 | por medir |
| Entrada vermelha | por medir |
| K5 | por medir |

Anotar se o LCD fica com segmentos acesos, apagado ou a indicar velocidade. Se um valor oscilar, registar o intervalo. O multímetro pode mostrar uma média de um sinal variável. Nenhuma destas leituras isoladamente prova o estado do processador.