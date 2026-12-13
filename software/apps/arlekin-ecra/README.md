# Arlekin — o ecrã do barco numa aplicação Android

Uma aplicação pequena que abre o ecrã do barco (a página que o portátil serve na rede do barco, em
`/arlequin-ecra/`). Feita a 13/12/2026, a pedido do dono, depois da viagem Oeiras → Figueira da Foz.

O que dá a mais do que abrir a página no browser:

- **o ecrã do telemóvel nunca se apaga** enquanto a aplicação estiver à vista;
- **funciona em ecrã dividido**, ao lado de outra aplicação (a carta, por exemplo), sem recarregar ao dividir ou rodar;
- **os apitos dos alarmes tocam** sem ser preciso tocar primeiro na página;
- **se a rede falhar, tenta outra vez sozinha** de 5 em 5 segundos e diz porquê;
- a tecla Voltar abre um menu: recarregar, mudar o endereço do barco, sair.

O endereço do portátil guarda-se só no telemóvel. O APK construído leva o endereço com que foi construído
(`ENDERECO=…`), por isso **o APK não se grava neste repositório** (a pasta `out/` fica de fora).

## Construir

Os mesmos requisitos da `vts-alges` (JDK 17, SDK com `platforms;android-34` e `build-tools;34.0.0`), sem Gradle:

```bash
ENDERECO=<endereço do portátil na rede do barco>:3000 bash software/apps/arlekin-ecra/build.sh
```

Sem `ENDERECO`, a aplicação pergunta o endereço ao abrir pela primeira vez.

## Por provar

Construída e conferida (manifesto, assinatura), mas ainda não corrida num telemóvel: falta ver no barco o
ecrã dividido, o ecrã sempre ligado e os apitos.
