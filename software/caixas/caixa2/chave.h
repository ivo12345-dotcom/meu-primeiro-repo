// A chave das ordens do motor: 16 bytes que só existem nesta caixa e no portátil do barco.
//
//   - nunca está no código nem no repositório (que é público): dá-se à caixa pelo cabo USB, com o comando
//     "chave" (ensaio/chave.js), e fica guardada na memória da placa, que sobrevive a desligar e a gravar
//     um programa novo;
//   - pelo rádio nunca passa: pelo rádio só passam as assinaturas feitas com ela;
//   - sem chave (ou com ela toda a zeros) a caixa não obedece a ordem nenhuma pelo rádio.
//
// A assinatura de uma ordem são os 8 primeiros bytes do HMAC-SHA256, com a chave, do texto
//   AQ-ORDEM,1,<qual>,<vez>
// (os dois números em decimal, sem sinal). A mesma conta do portátil:
// software/signalk-arlequin-caixas/lib/assinatura.js.
#pragma once

#include <Arduino.h>
#include <Preferences.h>
#include <mbedtls/md.h>

const size_t CHAVE_BYTES = 16;

static uint8_t chaveDaCaixa[CHAVE_BYTES];
static bool chaveHa = false;

static bool chaveVazia(const uint8_t *c) {
  uint8_t tudo = 0;
  for (size_t i = 0; i < CHAVE_BYTES; i++) tudo |= c[i];
  return tudo == 0;
}

// Chama-se ao arrancar: lê a chave guardada, se houver.
inline void chaveIniciar() {
  chaveHa = false;
  Preferences guardado;
  if (!guardado.begin("arlequin", false)) return;
  if (guardado.getBytesLength("chave") == CHAVE_BYTES && guardado.getBytes("chave", chaveDaCaixa, CHAVE_BYTES) == CHAVE_BYTES) {
    chaveHa = !chaveVazia(chaveDaCaixa);
  }
  guardado.end();
}

// Guarda a chave que veio pelo USB em quatro números de 32 bits (o primeiro byte de cada um é o de cima).
// Quatro zeros apagam-na. false se a memória da placa não a quis guardar (e aí fica a que estava).
inline bool chaveGuarda(const long v[4]) {
  uint8_t nova[CHAVE_BYTES];
  for (int i = 0; i < 4; i++) {
    const uint32_t u = (uint32_t)v[i];
    nova[4 * i] = (uint8_t)(u >> 24);
    nova[4 * i + 1] = (uint8_t)(u >> 16);
    nova[4 * i + 2] = (uint8_t)(u >> 8);
    nova[4 * i + 3] = (uint8_t)u;
  }
  Preferences guardado;
  if (!guardado.begin("arlequin", false)) return false;
  const bool ficou = guardado.putBytes("chave", nova, CHAVE_BYTES) == CHAVE_BYTES;
  guardado.end();
  if (!ficou) return false;
  memcpy(chaveDaCaixa, nova, CHAVE_BYTES);
  chaveHa = !chaveVazia(chaveDaCaixa);
  return true;
}

// A assinatura que uma ordem tem de trazer. false se não há chave ou se a conta falhou.
static bool chaveAssina(uint8_t qual, uint32_t vez, uint32_t *a, uint32_t *b) {
  if (!chaveHa) return false;
  char texto[40];
  const int n = snprintf(texto, sizeof(texto), "AQ-ORDEM,1,%u,%lu", (unsigned)qual, (unsigned long)vez);
  if (n <= 0 || n >= (int)sizeof(texto)) return false;
  const mbedtls_md_info_t *sha256 = mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
  uint8_t m[32];
  if (!sha256 || mbedtls_md_hmac(sha256, chaveDaCaixa, CHAVE_BYTES, (const unsigned char *)texto, (size_t)n, m) != 0) return false;
  *a = ((uint32_t)m[0] << 24) | ((uint32_t)m[1] << 16) | ((uint32_t)m[2] << 8) | (uint32_t)m[3];
  *b = ((uint32_t)m[4] << 24) | ((uint32_t)m[5] << 16) | ((uint32_t)m[6] << 8) | (uint32_t)m[7];
  return true;
}

// A assinatura que veio é a certa? A comparação faz-se inteira, sem atalhos: o tempo que leva não diz a
// ninguém em que byte falhou.
inline bool chaveConfere(uint8_t qual, uint32_t vez, uint32_t a, uint32_t b) {
  uint32_t ca = 0, cb = 0;
  if (!chaveAssina(qual, vez, &ca, &cb)) return false;
  return ((ca ^ a) | (cb ^ b)) == 0;
}
