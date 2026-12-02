// Os pinos da caixa 2 (placa ELEGOO "ESP32 DEVKIT V1 TYPEC", 30 pinos), junto ao motor.
// O módulo do barramento do motor (SN65HVD230, 3,3 V) liga-se assim:
//   3V3 -> 3V3     GND -> GND     CRX -> D4     CTX -> 3V3 do próprio módulo (preso em cima)
// O CTX do módulo NÃO vai à placa: fica preso aos 3,3 V, para o módulo não poder escrever na linha do
// motor nem por engano. A placa só ouve.
//
// Os dois relés dos botões do motor (placas de 1 relé de 3 V, com disparo em alto) ligam-se assim:
//   VCC -> 3V3     GND -> GND     IN -> D23 (o de LIGAR) ou D19 (o de PARAR)
// O D23 e o D19 foram escolhidos por ficarem sem corrente nem impulsos quando a placa arranca, e por os
// pinos ao lado deles (D22; D18 e D21) também ficarem: um fio posto um pino ao lado não fecha o relé.
// Não servem o D26 e o D33 (ao lado do D25, que o controlador da linha do motor mantém em alto) nem o
// D21 e o D22 (ao lado do RX0 e do TX0, que estão em alto em repouso).
#pragma once

const int PINO_MOTOR_LE = 4;        // D4: o que o módulo ouve na linha do motor (CRX)
const int PINO_MOTOR_ESCREVE = 25;  // D25: o controlador do chip exige um pino; não leva fio nenhum
const int PINO_LUZ = 2;             // D2: a luz azul da placa
const int PINO_RELE_LIGAR = 23;     // D23: o relé em paralelo com o botão de arranque (START)
const int PINO_RELE_PARAR = 19;     // D19: o relé em paralelo com o botão de parar (STOP)
