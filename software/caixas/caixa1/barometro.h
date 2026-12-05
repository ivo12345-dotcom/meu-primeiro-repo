// O barómetro da caixa 1: um BME280 (pressão, temperatura e humidade) ou um BMP280 (sem humidade), ligado
// por dois fios aos pinos D32 (dados) e D33 (relógio), mais o 3V3 e o GND.
//
// Como tudo na caixa, só lê e manda em bruto: de segundo a segundo sai uma linha com os números de
// fábrica do sensor e a leitura, tal como os registos os dão, em hexadecimal. As contas (pascais, graus,
// humidade) são do portátil: software/signalk-arlequin-caixas/lib/barometro.js.
//   $AQP,<n>,<chip>,<registos 0x88 a 0xA1>,<registos 0xE1 a 0xE7>,<registos 0xF7 a 0xFE>
//
// DORME até o portátil o mandar ligar (comando "barometro,1"): sem essa ordem a caixa não toca nos dois
// pinos nem abre a ligação de dois fios. Quem se lembra de que há barómetro é o portátil (a configuração
// do plugin das caixas), que volta a mandar ligar depois de a caixa perder a corrente.
//
// Cada conversa com o sensor leva 1 a 3 ms; pô-lo a medir, uns 12 ms (até 17); e a ligação nunca espera
// mais de 15 ms por um sensor calado. No pior caso (um endereço calado e o outro a falhar a meio) são
// uns 45 ms: fica dentro da regra do ciclo, nada espera mais de 50 ms.
//
// ESTADO (05/12/2026): compilado, com as contas do portátil provadas pelo exemplo do fabricante; a
// conversa com o sensor verdadeiro está POR ENSAIAR (o sensor ainda não chegou).
#pragma once

#include <Arduino.h>
#include <Wire.h>

#include <arlequin_linhas.h>

#include "pinos.h"

const uint32_t BARO_PASSO_MS = 1000;    // uma leitura por segundo
const uint8_t BARO_PROCURA_PASSOS = 5;  // sem sensor, volta a procurá-lo de 5 em 5 s
const uint8_t BARO_FALHAS_MAX = 3;      // leituras falhadas de seguida até o dar por perdido
const uint16_t BARO_LIMITE_MS = 15;     // quanto a ligação espera por um sensor calado (a conversa mais comprida leva 3 ms)

// Os registos do sensor (folha de dados da Bosch; iguais no BME280 e no BMP280, tirando a humidade)
const uint8_t BARO_REG_CHIP = 0xD0;      // o número que o sensor diz de si
const uint8_t BARO_REG_RECOMECO = 0xE0;  // escrever 0xB6 recomeça o sensor
const uint8_t BARO_REG_FABRICA1 = 0x88;  // 26 bytes: T1 a T3, P1 a P9, um sem uso e H1
const uint8_t BARO_REG_FABRICA2 = 0xE1;  // 7 bytes: H2 a H6 (só o BME280)
const uint8_t BARO_REG_HUMIDADE = 0xF2;  // quantas amostras da humidade (só o BME280)
const uint8_t BARO_REG_ESTADO = 0xF3;    // o bit 0 a 1: ainda a copiar os números de fábrica para os registos
const uint8_t BARO_REG_MEDIR = 0xF4;     // amostras da temperatura e da pressão, e o modo
const uint8_t BARO_REG_RITMO = 0xF5;     // o repouso entre medições e o filtro
const uint8_t BARO_REG_LEITURA = 0xF7;   // 8 bytes: pressão, temperatura e humidade
const uint8_t BARO_CHIP_BME280 = 0x60;

static bool baroLigado = false;      // o portátil mandou ligar
static bool baroBarramento = false;  // a ligação de dois fios já foi aberta
static uint8_t baroEndereco = 0;     // 0x77 ou 0x76; 0 enquanto não há sensor
static uint8_t baroChip = 0;         // 0x60 BME280, 0x58 BMP280 (0x56 e 0x57: amostras do BMP280)
static uint8_t baroFabrica1[26];
static uint8_t baroFabrica2[7];      // a zeros num BMP280
static uint32_t baroN = 0;           // o número de ordem das leituras mandadas
static uint32_t baroProxima = 0;
static uint8_t baroFalhas = 0;
static uint8_t baroEspera = 0;

// Lê `quantos` registos seguidos a partir de `registo`. false se o sensor não respondeu com todos.
static bool baroLe(uint8_t endereco, uint8_t registo, uint8_t *destino, uint8_t quantos) {
  Wire.beginTransmission(endereco);
  Wire.write(registo);
  if (Wire.endTransmission(false) != 0) return false;
  const uint8_t vieram = Wire.requestFrom(endereco, quantos);
  if (vieram != quantos) {
    while (Wire.available() > 0) Wire.read();
    return false;
  }
  for (uint8_t i = 0; i < quantos; i++) destino[i] = (uint8_t)Wire.read();
  return true;
}

static bool baroEscreve(uint8_t endereco, uint8_t registo, uint8_t valor) {
  Wire.beginTransmission(endereco);
  Wire.write(registo);
  Wire.write(valor);
  return Wire.endTransmission() == 0;
}

static void baroHex(const uint8_t *bytes, size_t quantos, char *texto) {
  static const char ALGARISMOS[] = "0123456789ABCDEF";
  for (size_t i = 0; i < quantos; i++) {
    texto[2 * i] = ALGARISMOS[bytes[i] >> 4];
    texto[2 * i + 1] = ALGARISMOS[bytes[i] & 0x0F];
  }
  texto[2 * quantos] = '\0';
}

// Põe a medir o sensor que respondeu neste endereço com este número: recomeça-o, lê-lhe os números de
// fábrica e deixa-o a medir sozinho, uma vez por segundo. false se alguma conversa falhou.
static bool baroPrepara(uint8_t e, uint8_t chip) {
  // Recomeça-o: com ele já a medir (a placa recomeçou e ele não), a configuração podia não pegar.
  if (!baroEscreve(e, BARO_REG_RECOMECO, 0xB6)) return false;
  // Depois de recomeçar leva até 2 ms a ficar pronto, e enquanto copia os números de fábrica para os
  // registos (o bit 0 do estado) não se leem: apanhados a meio davam pressões erradas sem ninguém dar por isso.
  uint8_t estado = 0x01;
  for (uint8_t vez = 0; vez < 2 && (estado & 0x01) != 0; vez++) {
    delay(5);
    if (!baroLe(e, BARO_REG_ESTADO, &estado, 1)) return false;
  }
  if ((estado & 0x01) != 0) return false;  // ainda a copiar ao fim de 10 ms: fica para a próxima procura
  if (!baroLe(e, BARO_REG_FABRICA1, baroFabrica1, sizeof(baroFabrica1))) return false;
  memset(baroFabrica2, 0, sizeof(baroFabrica2));
  if (chip == BARO_CHIP_BME280) {
    if (!baroLe(e, BARO_REG_FABRICA2, baroFabrica2, sizeof(baroFabrica2))) return false;
    if (!baroEscreve(e, BARO_REG_HUMIDADE, 0x01)) return false;  // uma amostra (só vale depois de escrito o 0xF4)
  }
  if (!baroEscreve(e, BARO_REG_RITMO, 0xA0)) return false;  // 1 s de repouso entre medições, sem filtro
  return baroEscreve(e, BARO_REG_MEDIR, 0x57);              // temperatura ×2, pressão ×16, a medir sempre
}

// Procura o sensor nos dois endereços que ele pode ter e põe-no a medir. Devolve true se ficou a medir.
// Um sensor que se apresenta e depois falha não se vai procurar ao outro endereço: fica para a próxima.
static bool baroProcura() {
  static const uint8_t ENDERECOS[] = {0x77, 0x76};
  baroEndereco = 0;
  baroChip = 0;
  for (uint8_t e : ENDERECOS) {
    uint8_t chip = 0;
    if (!baroLe(e, BARO_REG_CHIP, &chip, 1)) continue;
    if (chip != BARO_CHIP_BME280 && chip != 0x58 && chip != 0x57 && chip != 0x56) continue;
    if (!baroPrepara(e, chip)) return false;
    baroEndereco = e;
    baroChip = chip;
    baroFalhas = 0;
    return true;
  }
  return false;
}

// O comando "barometro" do portátil: 1 liga, 0 desliga. Devolve o que se lhe responde: "ok" (a medir, ou
// desligado), "sem-sensor" (ligado, mas o sensor não responde: continua a procurá-lo de 5 em 5 s) ou
// "sem-ligacao" (a placa não conseguiu abrir a ligação de dois fios).
static const char *baroManda(bool ligar, uint32_t agora) {
  if (!ligar) {
    baroLigado = false;
    baroEndereco = 0;
    return "ok";
  }
  if (!baroBarramento) {
    if (!Wire.begin(PINO_BARO_DADOS, PINO_BARO_RELOGIO, 100000UL)) return "sem-ligacao";
    Wire.setTimeOut(BARO_LIMITE_MS);
    baroBarramento = true;
  }
  baroLigado = true;
  if (baroEndereco != 0) return "ok";  // já está a medir: não se recomeça
  baroEspera = 0;
  baroProxima = agora + BARO_PASSO_MS;  // a primeira leitura sai um segundo depois, já com uma medição feita
  return baroProcura() ? "ok" : "sem-sensor";
}

// Chama-se em todas as voltas do ciclo. Dormente (o portátil não mandou ligar), não faz nada.
static void baroCorre(uint32_t agora) {
  if (!baroLigado || (int32_t)(agora - baroProxima) < 0) return;
  baroProxima = agora + BARO_PASSO_MS;
  if (baroEndereco == 0) {
    // sem sensor: volta a procurá-lo de 5 em 5 s; achado, a primeira leitura sai no passo seguinte
    if (++baroEspera >= BARO_PROCURA_PASSOS) {
      baroEspera = 0;
      baroProcura();
    }
    return;
  }
  uint8_t leitura[8];
  if (!baroLe(baroEndereco, BARO_REG_LEITURA, leitura, sizeof(leitura))) {
    if (++baroFalhas >= BARO_FALHAS_MAX) baroEndereco = 0;  // perdeu-se: volta a procurá-lo
    return;
  }
  baroFalhas = 0;
  char f1[2 * sizeof(baroFabrica1) + 1], f2[2 * sizeof(baroFabrica2) + 1], l[2 * sizeof(leitura) + 1];
  baroHex(baroFabrica1, sizeof(baroFabrica1), f1);
  baroHex(baroFabrica2, sizeof(baroFabrica2), f2);
  baroHex(leitura, sizeof(leitura), l);
  AqLinha("P").u(++baroN).i(baroChip).t(f1).t(f2).t(l).manda(Serial);
}
